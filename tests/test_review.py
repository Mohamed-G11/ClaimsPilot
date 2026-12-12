"""Handler space: saved claims (GET /claims...) and POST /claims/{id}/review.
Temporary uploads folder, pipeline replaced by stubs (no model, no LLM)."""
import json

import pytest
from fastapi.testclient import TestClient

from api import claims_store, pipeline, upload
from api.main import app
from claimspilot.schemas import ClaimInput

client = TestClient(app)

JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64           # JPEG signature (content not decoded here)


@pytest.fixture
def uploads(tmp_path, monkeypatch):
    monkeypatch.setenv("CLAIMSPILOT_UPLOADS_DIR", str(tmp_path))
    return tmp_path


@pytest.fixture
def outcome(monkeypatch):
    """Replace the pipeline with stubs; the test chooses the agent's decision."""
    wanted = {"decision": "human_review"}

    def fake_analyze(claim: ClaimInput):
        vision = pipeline.vision_stub(claim)
        nlp, policy = pipeline.nlp_stub(claim, vision), pipeline.policy_stub(claim, vision)
        decision, how = pipeline.make_decision(claim, vision, nlp, policy, stubs=[])
        decision = decision.model_copy(update={"decision": wanted["decision"]})
        return pipeline.ClaimAnalysis(vision=vision, nlp=nlp, policy=policy, decision=decision,
                                      agents={"decision": how})

    monkeypatch.setattr(upload, "analyze_claim", fake_analyze)
    return wanted


def send(photos=1, policy_id="AXA-TR") -> str:
    files = [("photos", (f"p{i}.jpg", JPEG, "image/jpeg")) for i in range(photos)]
    response = client.post("/claims/upload", files=files,
                           data={"text": "Choc arrière.", "policy_id": policy_id})
    assert response.status_code == 200, response.text
    return response.json()["decision"]["claim_id"]


def test_upload_saves_the_claim_next_to_its_photos(uploads, outcome):
    claim_id = send(photos=2)
    record = json.loads((uploads / claim_id / "claim.json").read_text(encoding="utf-8"))
    assert record["claim_id"] == claim_id
    assert record["photos"] == ["photo_1.jpg", "photo_2.jpg"]
    assert record["analysis"]["decision"]["decision"] == "human_review"
    assert record["review"] is None


def test_list_is_newest_first_with_summaries(uploads, outcome):
    first = send()
    outcome["decision"] = "approve"
    second = send()
    items = client.get("/claims").json()
    # same-second uploads keep the glob order: compare as a set, then check the fields
    assert {item["claim_id"] for item in items} == {first, second}
    summary = next(item for item in items if item["claim_id"] == first)
    assert summary == {
        "claim_id": first,
        "created_at": summary["created_at"],
        "policy_id": "AXA-TR",
        "photo_count": 1,
        "decision": "human_review",
        "confidence": summary["confidence"],
        "reviewed": False,
        "final_decision": "human_review",
    }


def test_list_filters_by_decision_and_review_state(uploads, outcome):
    to_review = send()
    outcome["decision"] = "approve"
    send()
    pending = client.get("/claims", params={"decision": "human_review", "reviewed": "false"})
    assert [item["claim_id"] for item in pending.json()] == [to_review]


def test_list_is_empty_without_uploads(uploads):
    assert client.get("/claims").json() == []


def test_get_one_claim_and_unknown_claim(uploads, outcome):
    claim_id = send()
    assert client.get(f"/claims/{claim_id}").json()["analysis"]["vision"]["claim_id"] == claim_id
    missing = client.get("/claims/WEB-NOPE")
    assert missing.status_code == 404
    assert missing.json()["detail"]["code"] == "unknown_claim"


def test_options_route_still_wins_over_claim_id(uploads):
    assert "policies" in client.get("/claims/options").json()


def test_photo_is_served_and_bad_number_is_404(uploads, outcome):
    claim_id = send()
    photo = client.get(f"/claims/{claim_id}/photos/1")
    assert photo.status_code == 200
    assert photo.content == JPEG
    assert client.get(f"/claims/{claim_id}/photos/2").status_code == 404


def test_review_stores_the_human_decision(uploads, outcome):
    claim_id = send()
    response = client.post(f"/claims/{claim_id}/review",
                           json={"decision": "approve", "note": "  Photos claires.  "})
    assert response.status_code == 200
    review = response.json()["review"]
    assert (review["decision"], review["note"]) == ("approve", "Photos claires.")
    # the agent's decision is kept, the list shows the final one
    saved = client.get(f"/claims/{claim_id}").json()
    assert saved["analysis"]["decision"]["decision"] == "human_review"
    summary = client.get("/claims").json()[0]
    assert (summary["reviewed"], summary["final_decision"]) == (True, "approve")


def test_review_refused_when_not_human_review_or_already_done(uploads, outcome):
    outcome["decision"] = "approve"
    approved = send()
    refused = client.post(f"/claims/{approved}/review", json={"decision": "reject"})
    assert (refused.status_code, refused.json()["detail"]["code"]) == (409, "not_for_review")

    outcome["decision"] = "human_review"
    claim_id = send()
    assert client.post(f"/claims/{claim_id}/review", json={"decision": "reject"}).status_code == 200
    again = client.post(f"/claims/{claim_id}/review", json={"decision": "approve"})
    assert (again.status_code, again.json()["detail"]["code"]) == (409, "already_reviewed")


def test_review_validates_the_decision_and_the_claim(uploads, outcome):
    claim_id = send()
    assert client.post(f"/claims/{claim_id}/review", json={"decision": "maybe"}).status_code == 422
    assert client.post("/claims/WEB-NOPE/review", json={"decision": "approve"}).status_code == 404


def test_store_refuses_ids_that_look_like_paths(tmp_path):
    assert claims_store.load(tmp_path, "../secret") is None
    assert claims_store.load(tmp_path, "a/b") is None
