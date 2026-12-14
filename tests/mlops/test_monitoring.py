"""mlops/monitoring.py on small fake claim.json files: no model, no network, no MLflow."""
import json
from datetime import UTC, datetime, timedelta

import pytest

from mlops import monitoring

START = datetime(2026, 12, 1, tzinfo=UTC)


def record(number: int, decision: str = "approve", confidence: float = 0.8,
           damages: tuple = (0.9, 0.7), covered: bool | None = True, text: str = "Choc avant",
           nlp_version: str = "nlp-llm-qwen2.5:7b", policy_version: str = "policy-v1+qwen2.5:7b",
           agents: dict | None = None) -> dict:
    return {
        "claim_id": f"WEB-{number:03d}",
        "created_at": (START + timedelta(days=number)).isoformat(),
        "policy_id": "AXA-TR", "text": text, "language": "fr",
        "analysis": {
            "vision": {"damages": [{"confidence": c} for c in damages], "severity": "minor"},
            "nlp": {"consistency": "consistent", "score": 1.0, "model_version": nlp_version},
            "policy": {"covered": covered, "model_version": policy_version},
            "decision": {"decision": decision, "confidence": confidence},
            "agents": agents or {"vision": "real", "nlp": "real", "policy": "real",
                                 "decision": "langgraph"},
        },
    }


def save(root, records) -> None:
    for item in records:
        folder = root / item["claim_id"]
        folder.mkdir(parents=True)
        (folder / "claim.json").write_text(json.dumps(item), encoding="utf-8")


def test_to_row():
    row = monitoring.to_row(record(1))
    assert row["n_damages"] == 2
    assert row["mean_vision_confidence"] == pytest.approx(0.8)
    assert (row["nlp_method"], row["policy_generator"], row["policy_covered"]) == (
        "llm", "llm", "yes")
    assert row["text_length"] == len("Choc avant")
    assert row["stub_used"] is False
    assert "text" not in row   # derived features only


@pytest.mark.parametrize(("version", "expected"), [
    ("policy-v1+template", "template"), ("policy-v1+rules", "rules"),
    ("policy-v1+qwen2.5:7b", "llm"), ("stub", "stub")])
def test_policy_generator(version, expected):
    assert monitoring.policy_generator(version) == expected


@pytest.mark.parametrize(("version", "expected"), [
    ("nlp-llm-qwen2.5:7b", "llm"), ("nlp-keywords-v3", "keywords"), ("stub", "stub")])
def test_nlp_method(version, expected):
    assert monitoring.nlp_method(version) == expected


def test_no_damage_and_stub():
    agents = {"vision": "stub (FileNotFoundError)", "nlp": "real", "policy": "real",
              "decision": "safety: stub used"}
    row = monitoring.to_row(record(1, damages=(), covered=None, agents=agents))
    assert row["n_damages"] == 0
    assert row["mean_vision_confidence"] is None
    assert row["policy_covered"] == "unknown"
    assert row["stub_used"] is True


def test_load_table_sorts_and_skips_bad_files(tmp_path, capsys):
    save(tmp_path, [record(2), record(1), {"claim_id": "WEB-BAD"}])
    (tmp_path / "WEB-PHOTOS-ONLY").mkdir()
    table = monitoring.load_table(tmp_path)
    assert list(table["claim_id"]) == ["WEB-001", "WEB-002"]
    assert "skipped WEB-BAD" in capsys.readouterr().out


def test_load_table_empty(tmp_path):
    table = monitoring.load_table(tmp_path / "nothing")
    assert table.empty
    assert list(table.columns) == monitoring.COLUMNS


def test_split_by_share_and_date(tmp_path):
    save(tmp_path, [record(n) for n in range(20)])
    table = monitoring.load_table(tmp_path)
    reference, current = monitoring.split_table(table, "0.7")
    assert (len(reference), len(current)) == (14, 6)
    reference, current = monitoring.split_table(table, "2026-12-11")
    assert (len(reference), len(current)) == (10, 10)
    assert reference["created_at"].max() < current["created_at"].min()


@pytest.mark.parametrize("split", ["1.5", "2027-01-01", "0.1", "tomorrow"])
def test_split_refused(tmp_path, split):
    save(tmp_path, [record(n) for n in range(12)])
    with pytest.raises(ValueError):
        monitoring.split_table(monitoring.load_table(tmp_path), split)


def test_set_numbers(tmp_path):
    save(tmp_path, [
        record(1, "approve", 0.8),
        record(2, "reject", 0.6, policy_version="policy-v1+template"),
        record(3, "human_review", 0.0, damages=(), nlp_version="nlp-keywords-v3",
               policy_version="policy-v1+rules"),
        record(4, "human_review", 0.0),
    ])
    numbers = monitoring.set_numbers(monitoring.load_table(tmp_path))
    assert numbers["n_claims"] == 4
    assert numbers["human_review_rate"] == 0.5
    assert numbers["mean_decision_confidence"] == pytest.approx(0.35)
    assert numbers["mean_vision_confidence"] == pytest.approx(0.8)
    assert numbers["nlp_keywords_rate"] == 0.25
    # 1 template out of the 3 claims that wanted an LLM answer
    assert numbers["policy_template_rate"] == pytest.approx(0.3333)


def test_report_detects_drift(tmp_path, capsys):
    pytest.importorskip("evidently")
    save(tmp_path / "uploads", [record(n, text="Choc avant") for n in range(30)] + [
        record(n, "human_review", 0.0, damages=(0.35,), covered=None, text="x" * 200,
               nlp_version="nlp-keywords-v3", policy_version="policy-v1+template")
        for n in range(30, 60)])
    output = tmp_path / "reports"
    summary = monitoring.main(["--root", str(tmp_path / "uploads"),
                               "--output-dir", str(output), "--no-mlflow"])
    drift = summary["drift"]
    assert drift["drift_detected"] is True
    assert drift["columns"]["decision"]["drifted"] is True
    assert drift["columns"]["text_length"]["drifted"] is True
    assert drift["columns"]["language"]["drifted"] is False
    assert (output / "drift_report.html").stat().st_size > 1000
    assert json.loads((output / "summary.json").read_text(encoding="utf-8")) == summary
    assert monitoring.mlflow_metrics(summary)["drift_detected"] == 1
    assert "drift detected: YES" in capsys.readouterr().out


def test_report_skips_columns_without_values(tmp_path):
    pytest.importorskip("evidently")
    save(tmp_path / "uploads", [record(n) for n in range(10)]
         + [record(n, damages=()) for n in range(10, 20)])
    summary = monitoring.main(["--root", str(tmp_path / "uploads"),
                               "--output-dir", str(tmp_path / "out"), "--no-mlflow"])
    assert summary["drift"]["not_tested"] == ["mean_vision_confidence"]
