"""Building the RAGAS samples: no LLM, no network, no ragas import."""
import pytest

from mlops.evaluate_ragas import build_samples, check_source

CASES = [
    {"claim_id": "E01", "text": "Collision au carrefour", "expected_clauses": "AXA-015|AXA-013"},
    {"claim_id": "E02", "text": "Ma voiture est abîmée", "expected_clauses": ""},
]
CLAUSES = [
    {"clause_id": "AXA-013", "text": "a" * 700},
    {"clause_id": "AXA-015", "text": "Dommages collision."},
]


def results(*rows):
    return {"rows": [{"claim_id": claim_id, "generator": generator, "answer": answer,
                      "returned_clauses": ids} for claim_id, generator, answer, ids in rows]}


def test_sample_joins_results_claims_and_clause_texts():
    report = results(("E01", "llm", "Décision : COUVERT [AXA-015]", ["AXA-015", "AXA-013"]))
    assert build_samples(report, CASES, CLAUSES, clause_chars=600) == [{
        "claim_id": "E01",
        "generator": "llm",
        "sample": {
            "user_input": "Collision au carrefour",
            "retrieved_contexts": ["Dommages collision.", "a" * 600],
            "retrieved_context_ids": ["AXA-015", "AXA-013"],
            "reference_context_ids": ["AXA-015", "AXA-013"],
            "response": "Décision : COUVERT [AXA-015]",
        },
    }]


def test_claim_without_expected_clauses_or_retrieval():
    report = results(("E02", "rules", "Vérification manuelle", []))
    [built] = build_samples(report, CASES, CLAUSES, clause_chars=600)
    assert built["generator"] == "rules"
    assert built["sample"]["reference_context_ids"] == []
    assert built["sample"]["retrieved_contexts"] == []


def test_one_sample_per_claim_in_the_order_of_the_results():
    report = results(("E02", "template", "b", []), ("E01", "llm", "a", ["AXA-015"]))
    built = build_samples(report, CASES, CLAUSES, clause_chars=600)
    assert [s["claim_id"] for s in built] == ["E02", "E01"]


def test_unknown_clause_id_is_an_error():
    report = results(("E01", "llm", "a", ["AXA-999"]))
    with pytest.raises(ValueError, match="AXA-999"):
        build_samples(report, CASES, CLAUSES, clause_chars=600)


def test_claim_missing_from_the_csv_is_an_error():
    report = results(("E99", "llm", "a", []))
    with pytest.raises(ValueError, match="E99"):
        build_samples(report, CASES, CLAUSES, clause_chars=600)


def test_results_from_the_expected_run_are_accepted():
    check_source({"llm_settings": {"model": "qwen2.5:7b", "prompt_variant": "explain_rule"}})


@pytest.mark.parametrize("settings", [
    {"model": "qwen2.5:3b", "prompt_variant": "explain_rule"},
    {"model": "qwen2.5:7b", "prompt_variant": "current"},
    None,
])
def test_results_from_another_run_are_refused(settings):
    with pytest.raises(ValueError, match="Re-run the policy evaluation"):
        check_source({"llm_settings": settings})
