"""Drift monitoring of the decided claims with Evidently.

Reads every data/uploads/<claim_id>/claim.json saved by POST /claims/upload, builds
one row per claim (derived features only, never the claim text or the photos) and
compares a reference set (older claims) with a current set (newer claims).

Usage (pip install -r requirements-monitoring.txt first):
    python -m mlops.monitoring                                   # older half vs newer half
    python -m mlops.monitoring --split 0.7                       # oldest 70% = reference
    python -m mlops.monitoring --split 2026-12-10                # before that date = reference
    python -m mlops.monitoring --split 2026-12-10T14:30:00+00:00 --no-mlflow

Outputs: reports/monitoring/drift_report.html and summary.json (git-ignored), plus
an MLflow run (experiment claimspilot-decision, tag eval=monitoring) when
credentials exist. Evidently says whether the traffic changed, not whether the
decisions are right.
"""
import argparse
import json
from datetime import UTC, datetime
from pathlib import Path

import pandas as pd

from api import claims_store
from api.upload import uploads_dir
from mlops import tracking

EXPERIMENT = "claimspilot-decision"
OUTPUT_DIR = tracking.REPO_ROOT / "reports/monitoring"
MIN_PER_SET = 5       # below this a comparison means nothing: refuse
ADVISED_PER_SET = 30  # below this the tests are weak: warn
DECISIONS = ("approve", "reject", "human_review")

NUMERICAL = ["confidence", "n_damages", "mean_vision_confidence", "nlp_score", "text_length"]
CATEGORICAL = ["policy_id", "decision", "severity", "nlp_consistency", "nlp_method",
               "policy_covered", "policy_generator", "language"]
COLUMNS = ["claim_id", "created_at", *CATEGORICAL, *NUMERICAL, "stub_used"]


def nlp_method(model_version: str) -> str:
    """"llm", "keywords" (chosen, or Ollama did not answer) or "stub"."""
    for method in ("llm", "keywords"):
        if model_version.startswith(f"nlp-{method}"):
            return method
    return "stub"


def policy_generator(model_version: str) -> str:
    """"template" (LLM unavailable), "rules" (no LLM needed), "llm" or "stub"."""
    _, separator, suffix = model_version.partition("+")
    if not separator:
        return "stub"
    return suffix if suffix in ("template", "rules") else "llm"


def to_row(record: dict) -> dict:
    """One claim.json -> one table row."""
    analysis = record["analysis"]
    vision, nlp = analysis["vision"], analysis["nlp"]
    policy, decision = analysis["policy"], analysis["decision"]
    confidences = [damage["confidence"] for damage in vision["damages"]]
    return {
        "claim_id": record["claim_id"],
        "created_at": datetime.fromisoformat(record["created_at"]),
        "policy_id": record["policy_id"],
        "decision": decision["decision"],
        "confidence": decision["confidence"],
        "n_damages": len(confidences),
        "mean_vision_confidence": sum(confidences) / len(confidences) if confidences else None,
        "severity": vision["severity"],
        "nlp_consistency": nlp["consistency"],
        "nlp_score": nlp["score"],
        "nlp_method": nlp_method(nlp["model_version"]),
        "policy_covered": {True: "yes", False: "no", None: "unknown"}[policy["covered"]],
        "policy_generator": policy_generator(policy["model_version"]),
        "text_length": len(record["text"]),
        "language": record["language"],
        "stub_used": any(state.startswith("stub") for name, state in analysis["agents"].items()
                         if name != "decision"),
    }


def load_table(root: Path) -> pd.DataFrame:
    """Every saved claim, oldest first. Incomplete files are skipped and reported."""
    rows = []
    for record in claims_store.list_claims(root):
        try:
            rows.append(to_row(record))
        except (KeyError, TypeError, ValueError, AttributeError) as error:
            print(f"skipped {record.get('claim_id', '?')}: {type(error).__name__}: {error}")
    table = pd.DataFrame(rows, columns=COLUMNS)
    return table.sort_values(["created_at", "claim_id"], ignore_index=True)


def split_table(table: pd.DataFrame, split: str) -> tuple[pd.DataFrame, pd.DataFrame]:
    """(reference, current). `split` is a share of the oldest claims (0 < x < 1)
    or an ISO date / datetime (UTC when no offset): created before it = reference."""
    try:
        share = float(split)
    except ValueError:
        moment = datetime.fromisoformat(split)
        if moment.tzinfo is None:
            moment = moment.replace(tzinfo=UTC)
        older = table["created_at"] < moment
        reference, current = table[older], table[~older]
    else:
        if not 0 < share < 1:
            raise ValueError("--split as a share must be between 0 and 1")
        cut = round(len(table) * share)
        reference, current = table.iloc[:cut], table.iloc[cut:]
    if min(len(reference), len(current)) < MIN_PER_SET:
        raise ValueError(f"need at least {MIN_PER_SET} claims on each side, got "
                         f"{len(reference)} reference and {len(current)} current")
    return reference, current


def set_numbers(table: pd.DataFrame) -> dict:
    """Decision rates, mean confidences and fallback rates of one set.

    A rate with nothing to divide by is None. policy_template_rate only counts the
    claims where the policy agent wanted an LLM answer.
    """
    def mean(series: pd.Series) -> float | None:
        value = series.astype(float).mean()
        return None if pd.isna(value) else round(float(value), 4)

    wanted_llm = table[table["policy_generator"].isin(["llm", "template"])]
    numbers = {"n_claims": len(table)}
    numbers |= {f"{name}_rate": mean(table["decision"] == name) for name in DECISIONS}
    numbers |= {
        "mean_decision_confidence": mean(table["confidence"]),
        "mean_vision_confidence": mean(table["mean_vision_confidence"]),
        "mean_nlp_score": mean(table["nlp_score"]),
        "nlp_keywords_rate": mean(table["nlp_method"] == "keywords"),
        "policy_template_rate": mean(wanted_llm["policy_generator"] == "template"),
        "stub_rate": mean(table["stub_used"]),
    }
    return numbers


def drift_report(reference: pd.DataFrame, current: pd.DataFrame, html: Path) -> dict:
    """Run Evidently's data drift preset, write the HTML report, return the results."""
    from evidently import DataDefinition, Dataset, Report
    from evidently.presets import DataDriftPreset

    # a column with no value at all on one side cannot be tested
    columns = [c for c in NUMERICAL + CATEGORICAL
               if reference[c].notna().any() and current[c].notna().any()]
    definition = DataDefinition(numerical_columns=[c for c in columns if c in NUMERICAL],
                                categorical_columns=[c for c in columns if c in CATEGORICAL])

    def dataset(table: pd.DataFrame) -> Dataset:
        return Dataset.from_pandas(table[columns].reset_index(drop=True),
                                   data_definition=definition)

    snapshot = Report([DataDriftPreset(columns=columns)]).run(current_data=dataset(current),
                                                              reference_data=dataset(reference))
    html.parent.mkdir(parents=True, exist_ok=True)
    snapshot.save_html(str(html))

    result = {"columns": {}, "not_tested": [c for c in NUMERICAL + CATEGORICAL
                                            if c not in columns]}
    for metric in snapshot.dict()["metrics"]:
        config, value = metric["config"], metric["value"]
        if config["type"].endswith(":DriftedColumnsCount"):
            result["drifted_columns"] = int(value["count"])
            result["drifted_share"] = round(float(value["share"]), 4)
            result["drift_detected"] = bool(value["share"] >= config["drift_share"])
        elif config["type"].endswith(":ValueDrift"):
            method, threshold, score = config["method"], config["threshold"], float(value)
            # p-value tests: drift below the threshold; distances: drift above it
            drifted = score < threshold if "p_value" in method else score >= threshold
            result["columns"][config["column"]] = {
                "method": method, "score": round(score, 6), "drifted": bool(drifted)}
    return result


def mlflow_metrics(summary: dict) -> dict:
    """Flat numbers for MLflow (None values left out)."""
    metrics = {f"{side}_{name}": value for side in ("reference", "current")
               for name, value in summary[side].items() if value is not None}
    drift = summary["drift"]
    metrics |= {"drifted_columns": drift["drifted_columns"],
                "drifted_share": drift["drifted_share"],
                "drift_detected": int(drift["drift_detected"])}
    return metrics


def log_to_mlflow(summary: dict, html: Path, root: Path) -> str:
    import mlflow

    with tracking.start_run(EXPERIMENT, run_name="monitoring-drift", owner="mohamed",
                            sprint=4, data=[root]) as run:
        mlflow.set_tag("eval", "monitoring")
        mlflow.log_params({"split": summary["split"], "evidently": summary["evidently"]})
        mlflow.log_metrics(mlflow_metrics(summary))
        mlflow.log_dict(summary, "monitoring_summary.json")
        mlflow.log_artifact(str(html))
        return run.info.run_id


def print_summary(summary: dict) -> None:
    print(f"\n{'':28}{'reference':>12}{'current':>12}")
    for name in summary["reference"]:
        values = [summary[side][name] for side in ("reference", "current")]
        print(f"{name:28}" + "".join(f"{'-' if v is None else v:>12}" for v in values))
    drift = summary["drift"]
    print(f"\ndrift detected: {'YES' if drift['drift_detected'] else 'no'} "
          f"({drift['drifted_columns']} of {len(drift['columns'])} columns drifted)")
    for name, column in drift["columns"].items():
        if column["drifted"]:
            print(f"  {name}: {column['method']} = {column['score']}")
    if drift["not_tested"]:
        print("not tested (no value on one side): " + ", ".join(drift["not_tested"]))


def main(argv: list[str] | None = None) -> dict:
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--root", type=Path, default=uploads_dir(),
                        help="folder of saved claims (default data/uploads/)")
    parser.add_argument("--split", default="0.5",
                        help="share of oldest claims (0-1) or ISO date/datetime (default 0.5)")
    parser.add_argument("--output-dir", type=Path, default=OUTPUT_DIR)
    parser.add_argument("--no-mlflow", action="store_true", help="do not log to MLflow")
    args = parser.parse_args(argv)
    tracking.safe_console()

    table = load_table(args.root)
    print(f"{len(table)} saved claims in {args.root}")
    try:
        reference, current = split_table(table, args.split)
    except ValueError as error:
        raise SystemExit(f"error: {error}") from None
    if min(len(reference), len(current)) < ADVISED_PER_SET:
        print(f"warning: fewer than {ADVISED_PER_SET} claims in a set, "
              "drift tests are weak on so few")

    from importlib.metadata import version

    html = args.output_dir / "drift_report.html"
    summary = {"created_at": claims_store.now(), "split": args.split,
               "evidently": version("evidently"), "reference": set_numbers(reference),
               "current": set_numbers(current), "drift": drift_report(reference, current, html)}
    (args.output_dir / "summary.json").write_text(json.dumps(summary, indent=2),
                                                  encoding="utf-8")
    print_summary(summary)
    print(f"\nreport: {html}")

    if args.no_mlflow:
        print("MLflow: skipped (--no-mlflow)")
    elif not tracking.has_credentials():
        print("MLflow: skipped (no credentials in .env)")
    else:
        print(f"MLflow run: {log_to_mlflow(summary, html, args.root)}")
    return summary


if __name__ == "__main__":
    main()
