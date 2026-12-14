"""Contract checks using synthetic vision results; no model downloads."""

import pytest

from agents.decision.rules import decide
from agents.nlp.agent import run
from claimspilot.schemas import ClaimInput, Damage, PolicyResult, VisionResult


@pytest.mark.parametrize(
    ("text", "parts", "confidence", "expected_parts", "status", "score"),
    [
        ("My rear bumper is dented", ["rear_bumper"], 0.9, ["rear_bumper"], "consistent", 1),
        ("My door is damaged", ["hood"], 0.9, ["door"], "inconsistent", 0),
        ("My rear bumper and headlight are damaged", ["rear_bumper"], 0.9,
         ["rear_bumper", "headlight"], "uncertain", 0.5),
        ("My door and hood are damaged", ["door", "hood"], 0.9,
         ["door", "hood"], "consistent", 1),
        ("", ["door"], 0.9, [], "uncertain", 0),
        ("My door is damaged", [], 0.9, ["door"], "uncertain", 0),
        ("Le pare-chocs arrière est cabossé", ["rear_bumper"], 0.9,
         ["rear_bumper"], "consistent", 1),
        ("My windshield is broken", ["windshield"], 0.9, ["windshield"], "consistent", 1),
        ("My headlight is broken", ["headlight"], 0.1, ["headlight"], "consistent", 1),
    ],
)
def test_vision_nlp_contract(text, parts, confidence, expected_parts, status, score):
    claim = ClaimInput(claim_id="synthetic", photo_paths=[], text=text, policy_id="TEST")
    vision = VisionResult(
        claim_id=claim.claim_id,
        damages=[Damage(part=p, damage_type="dent", bbox=[0, 0, 1, 1],
                        confidence=confidence) for p in parts],
        severity="minor", model_version="synthetic-test",
    )
    result = run(claim, vision)
    assert result.described_parts == expected_parts
    assert result.consistency == status
    assert result.score == score
    assert result.model_version == "nlp-keywords-v3"
    policy = PolicyResult(claim_id=claim.claim_id, covered=True, answer="test",
                          clauses=[], model_version="synthetic-test")
    decision = decide(claim, vision, result, policy)
    if status != "consistent" or confidence < 0.3 or not parts:
        assert decision.decision == "human_review"


def test_claim_vision_id_mismatch_rejected():
    claim = ClaimInput(claim_id="one", photo_paths=[], text="", policy_id="TEST")
    vision = VisionResult(claim_id="two", damages=[], severity="minor", model_version="test")
    with pytest.raises(ValueError, match="IDs do not match"):
        run(claim, vision)
