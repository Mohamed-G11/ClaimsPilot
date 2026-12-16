"""RAGAS evaluation of the policy agent's RAG, with local models only.

Usage (Ollama must answer on http://localhost:11434 with qwen2.5:7b):
    pip install -r requirements-ragas.txt
    python -m mlops.evaluate_ragas --limit 3     # try on the first 3 claims
    python -m mlops.evaluate_ragas               # all claims, logged to MLflow

The policy agent is not run again: its clause ids and answers are read from
data/policy/eval_results.json, written by `python -m agents.policy.evaluate`.

For an answer written by the LLM, `retrieved_contexts` is what the LLM received,
rebuilt with agents.policy.generation.build_prompt():
- first item: the prompt up to the clauses (instructions with the rules' decision,
  claim text, damages, cause, contract, formula, included guarantees, guarantees
  that can cover the claim);
- then one item per clause, as written in the prompt: "[clause_id] title : text[:700]",
  where text is the indexed document ("title. text").
The rebuild uses the current code and config: it is only exact if they have not
changed since the policy evaluation was run.

Metrics
- id_based_context_precision / id_based_context_recall: returned clause ids against
  `expected_clauses`, on every claim that has expected clauses (no LLM).
- faithfulness: share of the statements of the answer that the judge can infer from
  what the LLM received. Only on answers written by the LLM.
- answer_relevancy (RAGAS ResponseRelevancy): similarity between the question ("Ce
  sinistre est-il couvert par mon contrat ... ?" + the claim text) and a question the
  judge writes back from the answer. Only on answers written by the LLM.

Results go to data/policy/ragas_results.json and to MLflow (experiment
claimspilot-policy, tag eval=ragas) when credentials exist. With --limit they go to
ragas_results_limit.json and nothing is logged: a trial is not an evaluation.

ragas and langchain are imported lazily: building the samples (and its tests) does
not need them.
"""
import argparse
import csv
import json
import math
import os
import statistics
import time
from pathlib import Path

from agents.policy import agent, generation, rules
from agents.policy.evaluate import to_inputs
from agents.policy.settings import CONFIG, REPO_ROOT, data_path
from mlops import tracking

RESULTS_FILE = REPO_ROOT / "data/policy/eval_results.json"
CASES_FILE = REPO_ROOT / "data/policy/eval_claims.csv"
OUTPUT_FILE = REPO_ROOT / "data/policy/ragas_results.json"
LIMIT_OUTPUT_FILE = REPO_ROOT / "data/policy/ragas_results_limit.json"
EXPERIMENT = "claimspilot-policy"
DATA = ["data/policy/processed", "data/policy/eval_claims.csv"]

# The policy evaluation run this script accepts as input.
EXPECTED_SETTINGS = {"model": "qwen2.5:7b", "prompt_variant": "explain_rule"}

JUDGE_MODEL = "qwen2.5:7b"
JUDGE_HOST = "http://localhost:11434"
TIMEOUT_SECONDS = 300
ID_METRICS = ["id_based_context_precision", "id_based_context_recall"]
LLM_METRICS = ["faithfulness", "answer_relevancy"]


def check_source(report: dict) -> None:
    """Refuse results that come from another model or prompt."""
    settings = report.get("llm_settings") or {}
    wrong = {key: settings.get(key) for key, value in EXPECTED_SETTINGS.items()
             if settings.get(key) != value}
    if wrong:
        raise ValueError(f"eval_results.json comes from a run with {wrong}, expected "
                         f"{EXPECTED_SETTINGS}. Re-run the policy evaluation first.")


def question(case: dict) -> str:
    return (f"Ce sinistre est-il couvert par mon contrat {case['policy_id']} ? "
            f"Déclaration : {case['text']}")


def prompt_contexts(case: dict, clauses: list[dict]) -> list[str]:
    """What the LLM received for this claim: the facts block, then one item per clause.

    Every string comes out of generation.build_prompt(); nothing is formatted here.
    """
    claim, vision = to_inputs(case)
    insurer, formula = agent.parse_policy_id(claim.policy_id)
    bought = CONFIG["formulas"][formula]
    cause = rules.detect_cause(claim.text)
    needed = (rules.guarantees_for_cause(cause) if cause
              else rules.guarantees_from_damages(vision.damages))

    def prompt(used: list[dict]) -> str:
        return generation.build_prompt(
            claim.text, insurer, formula, bought, cause, agent.damages_in_french(vision),
            needed, used, covered=any(g in bought for g in needed),
            variant=EXPECTED_SETTINGS["prompt_variant"])

    marker = "\n\nClauses du contrat :"
    facts = prompt(clauses).split(marker)[0]
    items = [prompt([clause]).split(marker + "\n")[1].removesuffix("\n\nRéponse :")
             for clause in clauses]
    return [facts, *items]


def build_samples(report: dict, cases: list[dict], clauses: list[dict]) -> list[dict]:
    """One entry per evaluated claim: the RAGAS sample fields, plus who wrote the answer.

    The claim and the expected clauses come from the CSV, the returned ids and the
    answer from the policy evaluation, the clause titles and texts from clauses.jsonl.
    Answers not written by the LLM had no prompt: they get no contexts (only the
    id-based metrics are computed on them).
    """
    cases_by_id = {case["claim_id"]: case for case in cases}
    # the index stores "title. text" (agents/policy/index.py): that is the agent's `text`
    indexed = {c["clause_id"]: {**c, "text": f"{c['title']}. {c['text']}"} for c in clauses}
    samples = []
    for row in report["rows"]:
        claim_id = row["claim_id"]
        if claim_id not in cases_by_id:
            raise ValueError(f"{claim_id} is in the results but not in the claims CSV")
        case = cases_by_id[claim_id]
        ids = list(row["returned_clauses"])
        unknown = [clause_id for clause_id in ids if clause_id not in indexed]
        if unknown:
            raise ValueError(f"{claim_id}: clause ids not in clauses.jsonl: {unknown}")
        written = row["generator"] == "llm"
        samples.append({
            "claim_id": claim_id,
            "generator": row["generator"],
            "sample": {
                "user_input": question(case),
                "retrieved_contexts": (prompt_contexts(case, [indexed[i] for i in ids])
                                       if written else []),
                "retrieved_context_ids": ids,
                "reference_context_ids": [i for i in case["expected_clauses"].split("|") if i],
                "response": row["answer"],
            },
        })
    return samples


def load_samples() -> tuple[dict, list[dict]]:
    report = json.loads(RESULTS_FILE.read_text(encoding="utf-8"))
    check_source(report)
    with CASES_FILE.open(encoding="utf-8", newline="") as f:
        cases = list(csv.DictReader(f))
    with data_path("clauses_file").open(encoding="utf-8") as f:
        clauses = [json.loads(line) for line in f if line.strip()]
    return report, build_samples(report, cases, clauses)


def score(samples: list[dict]) -> list[dict]:
    """Run RAGAS. Returns one row per claim; a metric that does not apply is absent,
    a metric that failed is None."""
    os.environ["RAGAS_DO_NOT_TRACK"] = "true"      # no telemetry: everything stays local
    from langchain_huggingface import HuggingFaceEmbeddings
    from langchain_ollama import ChatOllama
    from ragas import EvaluationDataset, RunConfig, SingleTurnSample, evaluate
    from ragas.embeddings import LangchainEmbeddingsWrapper
    from ragas.llms import LangchainLLMWrapper
    from ragas.metrics import (
        Faithfulness,
        IDBasedContextPrecision,
        IDBasedContextRecall,
        ResponseRelevancy,
    )

    verdicts_by_answer = {}

    class RecordingFaithfulness(Faithfulness):
        """Keeps the judge's verdict on each statement: evaluate() only returns the score."""

        async def _create_verdicts(self, row, statements, callbacks):
            output = await super()._create_verdicts(row, statements, callbacks)
            verdicts_by_answer[row["response"]] = [
                {"statement": s.statement, "supported": bool(s.verdict), "reason": s.reason}
                for s in output.statements]
            return output

    run_config = RunConfig(max_workers=1, timeout=TIMEOUT_SECONDS)

    def run(subset: list[dict], metrics: list, **models) -> list[dict]:
        if not subset:
            return []
        dataset = EvaluationDataset(samples=[SingleTurnSample(**s["sample"]) for s in subset])
        result = evaluate(dataset, metrics=metrics, run_config=run_config,
                          raise_exceptions=False, **models)
        return result.scores

    rows = {s["claim_id"]: {"claim_id": s["claim_id"], "generator": s["generator"]}
            for s in samples}

    def store(subset: list[dict], scores: list[dict]) -> None:
        for sample, values in zip(subset, scores, strict=True):
            for name, value in values.items():
                value = float(value)
                rows[sample["claim_id"]][name] = None if math.isnan(value) else round(value, 4)

    labelled = [s for s in samples if s["sample"]["reference_context_ids"]]
    store(labelled, run(labelled, [IDBasedContextPrecision(), IDBasedContextRecall()]))

    written = [s for s in samples if s["generator"] == "llm"]
    if written:
        # bypass_temperature: otherwise the wrapper replaces temperature=0 by its own value
        judge = LangchainLLMWrapper(
            ChatOllama(model=JUDGE_MODEL, base_url=JUDGE_HOST, temperature=0, num_ctx=8192,
                       client_kwargs={"timeout": TIMEOUT_SECONDS}),
            run_config=run_config, bypass_temperature=True)
        embeddings = LangchainEmbeddingsWrapper(
            HuggingFaceEmbeddings(model_name=CONFIG["embedding_model"],
                                  model_kwargs={"device": "cpu"}))
        # strictness=1: at temperature 0, asking for 3 questions gives 3 times the same one
        scores = run(written, [RecordingFaithfulness(), ResponseRelevancy(strictness=1)],
                     llm=judge, embeddings=embeddings)
        store(written, scores)
        for sample in written:
            rows[sample["claim_id"]]["statements"] = verdicts_by_answer.get(
                sample["sample"]["response"])
    return list(rows.values())


def summarize(rows: list[dict]) -> dict:
    """Mean of each metric over the claims that got a score."""
    summary = {}
    for name in ID_METRICS + LLM_METRICS:
        values = [row[name] for row in rows if row.get(name) is not None]
        summary[name] = {
            "mean": round(statistics.mean(values), 4) if values else None,
            "n_claims": len(values),
            "n_failed": sum(name in row and row[name] is None for row in rows),
        }
    return summary


def print_report(report: dict) -> None:
    def cell(row: dict, name: str) -> str:
        if name not in row:
            return "-"
        return "failed" if row[name] is None else f"{row[name]:.2f}"

    print(f"\n{'claim':6} {'answer by':10} {'precision':>9} {'recall':>7} "
          f"{'faithful':>9} {'relevancy':>9}")
    for row in report["claims"]:
        precision, recall, faithful, relevancy = (cell(row, n) for n in ID_METRICS + LLM_METRICS)
        print(f"{row['claim_id']:6} {row['generator']:10} {precision:>9} {recall:>7} "
              f"{faithful:>9} {relevancy:>9}")
    print()
    for name, values in report["summary"].items():
        mean = "-" if values["mean"] is None else f"{values['mean']:.4f}"
        failed = f", {values['n_failed']} failed" if values["n_failed"] else ""
        print(f"{name:28} mean={mean}  ({values['n_claims']} claims{failed})")
    skipped = report["skipped_for_llm_metrics"]
    print(f"Skipped for faithfulness and relevancy: {skipped['template']} template answers, "
          f"{skipped['other']} answers written by the rules (no LLM call).")
    print(f"Time: {report['seconds']:.0f} s")


def log_to_mlflow(report: dict) -> str | None:
    if not tracking.has_credentials():
        return None
    import mlflow

    with tracking.start_run(EXPERIMENT, run_name=f"ragas-{JUDGE_MODEL}", owner="mohamed",
                            sprint=4, data=DATA) as run:
        mlflow.set_tags({"eval": "ragas", "judge": JUDGE_MODEL})
        mlflow.log_params({"judge": JUDGE_MODEL, "judge_temperature": 0,
                           "embedding_model": CONFIG["embedding_model"],
                           "contexts": "generator prompt",
                           "source_run_id": report["source"]["mlflow_run_id"],
                           "n_claims": len(report["claims"])})
        metrics = {"seconds": report["seconds"]}
        for name, values in report["summary"].items():
            if values["mean"] is not None:
                metrics[name] = values["mean"]
            metrics[f"{name}_n"] = values["n_claims"]
            metrics[f"{name}_failed"] = values["n_failed"]
        mlflow.log_metrics(metrics)
        mlflow.log_dict(report, "ragas_eval.json")
        return run.info.run_id


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--limit", type=int, help="only the first N claims, not logged to MLflow")
    parser.add_argument("--no-mlflow", action="store_true", help="do not log to MLflow")
    args = parser.parse_args(argv)
    if args.limit is not None and args.limit < 1:
        parser.error("--limit must be at least 1")

    tracking.safe_console()
    try:
        source, samples = load_samples()
    except ValueError as error:
        raise SystemExit(str(error)) from None
    samples = samples[:args.limit]

    start = time.perf_counter()
    rows = score(samples)
    generators = [s["generator"] for s in samples]
    report = {
        "judge": {"model": JUDGE_MODEL, "temperature": 0},
        "embedding_model": CONFIG["embedding_model"],
        "source": {"mlflow_run_id": source.get("mlflow_run_id"),
                   "llm_settings": source["llm_settings"]},
        "summary": summarize(rows),
        "skipped_for_llm_metrics": {
            "template": generators.count("template"),
            "other": sum(g not in ("llm", "template") for g in generators),
        },
        "seconds": round(time.perf_counter() - start, 1),
        "claims": rows,
    }
    print_report(report)

    run_id = None
    if not (args.no_mlflow or args.limit):
        try:
            run_id = log_to_mlflow(report)
        except Exception as error:  # noqa: BLE001 - network, credentials: keep the local file
            print(f"MLflow logging failed ({type(error).__name__}: {error}).")
    report["mlflow_run_id"] = run_id
    output: Path = LIMIT_OUTPUT_FILE if args.limit else OUTPUT_FILE
    output.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"MLflow run: {run_id or 'not logged'} | details saved to {output}")


if __name__ == "__main__":
    main()
