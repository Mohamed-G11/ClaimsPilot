"""Building the RAGAS samples: no LLM, no network, no ragas import."""
import pytest

from agents.policy.generation import build_prompt
from agents.policy.settings import CONFIG
from mlops.evaluate_ragas import build_samples, check_source

CASES = [
    {"claim_id": "E01", "policy_id": "AXA-TR", "language": "fr",
     "text": "Collision au carrefour", "damages": "front_bumper:dent",
     "expected_clauses": "AXA-015|AXA-013"},
    {"claim_id": "E02", "policy_id": "AXA-TR", "language": "fr",
     "text": "Ma voiture est abîmée", "damages": "", "expected_clauses": ""},
    {"claim_id": "E03", "policy_id": "AXA-TIERS", "language": "fr",
     "text": "Collision au feu rouge", "damages": "rear_bumper:dent",
     "expected_clauses": "AXA-015"},
]
CLAUSES = [
    {"clause_id": "AXA-013", "title": "Dommage tous accidents", "text": "a" * 800},
    {"clause_id": "AXA-015", "title": "Dommages collision", "text": "Nous garantissons."},
]


def results(*rows):
    return {"rows": [{"claim_id": claim_id, "generator": generator, "answer": answer,
                      "returned_clauses": ids} for claim_id, generator, answer, ids in rows]}


def llm_sample(claim_id="E01", ids=("AXA-015", "AXA-013")):
    [built] = build_samples(results((claim_id, "llm", "Décision", list(ids))), CASES, CLAUSES)
    return built["sample"]


def test_ids_and_answer_are_joined_with_the_claim():
    sample = llm_sample()
    assert sample["retrieved_context_ids"] == ["AXA-015", "AXA-013"]
    assert sample["reference_context_ids"] == ["AXA-015", "AXA-013"]
    assert sample["response"] == "Décision"


def test_user_input_is_a_question_with_the_contract_and_the_declaration():
    assert llm_sample()["user_input"] == (
        "Ce sinistre est-il couvert par mon contrat AXA-TR ? Déclaration : Collision au carrefour")


def test_first_context_is_the_facts_block():
    facts = llm_sample()["retrieved_contexts"][0]
    assert "« Décision : COUVERT »" in facts
    assert "Déclaration du client : Collision au carrefour" in facts
    assert "Dommages vus sur les photos : enfoncement choc pare-chocs avant" in facts
    assert "Cause du sinistre : collision / accident" in facts
    assert "Contrat : AXA, formule TR. Garanties incluses dans la formule : " in facts
    assert "Garanties pouvant couvrir ce sinistre : collision, tous risques." in facts
    assert "Nous garantissons." not in facts


def test_facts_block_carries_a_negative_decision():
    facts = llm_sample("E03", ["AXA-015"])["retrieved_contexts"][0]
    assert "« Décision : NON COUVERT »" in facts
    assert "formule TIERS" in facts


def test_one_context_per_clause_with_id_title_and_indexed_text_cut_at_700():
    document = "Dommage tous accidents. " + "a" * 800
    assert llm_sample()["retrieved_contexts"][1:] == [
        "[AXA-015] Dommages collision : Dommages collision. Nous garantissons.",
        "[AXA-013] Dommage tous accidents : " + document[:700],
    ]


def test_contexts_put_back_together_are_the_prompt():
    clauses = [{**c, "text": f"{c['title']}. {c['text']}"} for c in reversed(CLAUSES)]
    prompt = build_prompt("Collision au carrefour", "AXA", "TR", CONFIG["formulas"]["TR"],
                          "collision", ["enfoncement choc pare-chocs avant"],
                          ["collision", "tous_risques"], clauses, covered=True,
                          variant="explain_rule")
    facts, *items = llm_sample()["retrieved_contexts"]
    assert "\n".join([facts, "", "Clauses du contrat :", *items, "", "Réponse :"]) == prompt


def test_answer_not_written_by_the_llm_has_no_contexts():
    [built] = build_samples(results(("E02", "rules", "Vérification manuelle", [])), CASES, CLAUSES)
    assert built["generator"] == "rules"
    assert built["sample"]["reference_context_ids"] == []
    assert built["sample"]["retrieved_contexts"] == []


def test_one_sample_per_claim_in_the_order_of_the_results():
    report = results(("E02", "template", "b", []), ("E01", "llm", "a", ["AXA-015"]))
    assert [s["claim_id"] for s in build_samples(report, CASES, CLAUSES)] == ["E02", "E01"]


def test_unknown_clause_id_is_an_error():
    with pytest.raises(ValueError, match="AXA-999"):
        build_samples(results(("E01", "llm", "a", ["AXA-999"])), CASES, CLAUSES)


def test_claim_missing_from_the_csv_is_an_error():
    with pytest.raises(ValueError, match="E99"):
        build_samples(results(("E99", "llm", "a", [])), CASES, CLAUSES)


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
