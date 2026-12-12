"""Handler space (human-in-the-loop) for the mobile app (ui/mobile/).

    GET  /claims                          saved claims, newest first (summaries)
                                          filters: ?decision=human_review&reviewed=false
    GET  /claims/{claim_id}               one saved claim (ClaimAnalysis + review)
    GET  /claims/{claim_id}/photos/{n}    photo n (1-based), so a handler on another
                                          device can see it
    POST /claims/{claim_id}/review        the handler's decision on a human_review claim:
                                          {"decision": "approve" | "reject", "note": "..."}

Claims are saved by POST /claims/upload (see api/claims_store.py). The agent's
Decision is never changed: the human decision is stored next to it in "review".
Errors use the same JSON format as api/upload.py. No authentication (demo).
"""
from typing import Literal

from fastapi import APIRouter
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from api import claims_store
from api.upload import error, uploads_dir

router = APIRouter()


class Review(BaseModel):
    decision: Literal["approve", "reject"]
    note: str = Field(default="", max_length=1000)


def summary(record: dict) -> dict:
    """What a claims list needs, without the full agent outputs."""
    decision = record["analysis"]["decision"]
    review = record.get("review")
    return {
        "claim_id": record["claim_id"],
        "created_at": record["created_at"],
        "policy_id": record["policy_id"],
        "photo_count": len(record["photos"]),
        "decision": decision["decision"],
        "confidence": decision.get("confidence"),
        "reviewed": review is not None,
        "final_decision": review["decision"] if review else decision["decision"],
    }


def get_record(claim_id: str) -> dict:
    record = claims_store.load(uploads_dir(), claim_id)
    if record is None:
        raise error(404, "unknown_claim", f"Unknown claim_id {claim_id!r}.")
    return record


@router.get("/claims")
def list_claims(decision: str | None = None, reviewed: bool | None = None) -> list[dict]:
    items = [summary(record) for record in claims_store.list_claims(uploads_dir())]
    if decision is not None:
        items = [item for item in items if item["decision"] == decision]
    if reviewed is not None:
        items = [item for item in items if item["reviewed"] == reviewed]
    return items


@router.get("/claims/{claim_id}")
def get_claim(claim_id: str) -> dict:
    return get_record(claim_id)


@router.get("/claims/{claim_id}/photos/{number}")
def get_photo(claim_id: str, number: int) -> FileResponse:
    record = get_record(claim_id)
    if not 1 <= number <= len(record["photos"]):
        raise error(404, "unknown_photo", f"Claim {claim_id} has {len(record['photos'])} photo(s).")
    path = uploads_dir() / claim_id / record["photos"][number - 1]
    if not path.is_file():
        raise error(404, "unknown_photo", f"Photo {number} of {claim_id} is missing.")
    return FileResponse(path)


@router.post("/claims/{claim_id}/review")
def review_claim(claim_id: str, review: Review) -> dict:
    record = get_record(claim_id)
    if record["analysis"]["decision"]["decision"] != "human_review":
        raise error(409, "not_for_review", "Only human_review claims can be reviewed.")
    if record.get("review"):
        raise error(409, "already_reviewed", "This claim was already reviewed.",
                    review=record["review"])
    return claims_store.add_review(uploads_dir(), claim_id, review.decision,
                                   review.note.strip())
