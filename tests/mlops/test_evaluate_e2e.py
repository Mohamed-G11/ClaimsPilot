"""End-to-end evaluation script with a FAKE API (httpx.MockTransport): no server, no model."""
import json
from email import message_from_bytes
from email.policy import default

import httpx
import pytest
from fastapi.testclient import TestClient

from api import claims_store, pipeline, upload
from api.main import app
from claimspilot.schemas import ClaimInput
from mlops import evaluate_e2e, monitoring

JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64          # JPEG signature, content not decoded

HEADER = "claim_id,photo_paths,text,policy_id,language,expected_decision,written_by\n"


def write_csv(tmp_path, rows: str):
    path = tmp_path / "claims.csv"
    path.write_text(HEADER + rows, encoding="utf-8")
    return path


@pytest.fixture(autouse=True)
def photos(tmp_path, monkeypatch):
    """Small fake photos; the temporary folder plays the repo root."""
    monkeypatch.setattr(evaluate_e2e, "REPO_ROOT", tmp_path)
    for name in ("a.jpg", "b.jpg", "c.jpg", "d.jpg"):
        (tmp_path / name).write_bytes(JPEG)


def form(request: httpx.Request) -> dict:
    """The multipart body as {field: value, "photos": [file names]}."""
    message = message_from_bytes(b"Content-Type: " + request.headers["content-type"].encode()
                                 + b"\r\n\r\n" + request.read(), policy=default)
    fields = {"photos": []}
    for part in message.iter_parts():
        name = part.get_param("name", header="content-disposition")
        if name == "photos":
            assert part.get_payload(decode=True) == JPEG
            fields["photos"].append(part.get_filename())
        else:
            fields[name] = part.get_payload(decode=True).decode("utf-8")
    return fields


def fake_api(decisions: list, fail: set = frozenset(), not_ready: int = 0):
    """/health ok; /ready 503 `not_ready` times then 200; the n-th call of
    /claims/upload answers decisions[n] (500 when n is in `fail`)."""
    sent = []
    ready_calls = []

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/health":
            return httpx.Response(200, json={"status": "ok"})
        if request.url.path == "/ready":
            ready_calls.append(1)
            if len(ready_calls) <= not_ready:
                return httpx.Response(503, json={"ready": False, "warmup": {"llm": "running"}})
            return httpx.Response(200, json={"ready": True, "warmup": {}, "failed": []})
        assert request.url.path == "/claims/upload"
        number = len(sent)
        sent.append(form(request))
        if number in fail:
            return httpx.Response(500, json={"detail": "boom"})
        return httpx.Response(200, json={
            "decision": {"claim_id": f"WEB-{number}", "decision": decisions[number],
                         "confidence": 0.8,
                         "reasons": [], "trace_id": "t" * 32},
            "agents": {"vision": "real", "nlp": "real", "policy": "real",
                       "decision": "langgraph"},
        })

    return httpx.MockTransport(handler), sent


ROWS = ("D1,a.jpg|b.jpg,Collision,AXA-TR,fr,approve,Wiem\n"
        "D2,c.jpg,Vol,AXA-TIERS,fr,reject,Hend\n"
        "D3,d.jpg,Pare-brise,SANLAM-TR,fr,,Mohamed\n")


def test_scores_only_claims_with_an_expected_decision(tmp_path):
    transport, sent = fake_api(["approve", "human_review", "approve"])
    out = tmp_path / "results.json"
    report = evaluate_e2e.main(["--claims", str(write_csv(tmp_path, ROWS)), "--output", str(out),
                                "--no-mlflow"], transport=transport)
    m = report["metrics"]
    assert (m["n_claims"], m["n_scored"], m["accuracy"]) == (3, 2, 0.5)
    assert m["accuracy_expected_approve"] == 1.0 and m["accuracy_expected_reject"] == 0.0
    assert m["human_review_rate"] == round(1 / 3, 4)
    rows = {r["claim_id"]: r for r in report["rows"]}
    assert rows["D3"]["match"] is None                       # run, not scored
    assert rows["D1"]["decision_status"] == "langgraph" and rows["D1"]["trace_id"] == "t" * 32
    assert sent[0] == {"photos": ["a.jpg", "b.jpg"], "policy_id": "AXA-TR",   # "|" separates
                       "text": "Collision", "language": "fr"}
    assert rows["D1"]["claim_id"] == "D1" and rows["D1"]["api_claim_id"] == "WEB-0"
    assert json.loads(out.read_text(encoding="utf-8"))["metrics"]["n_scored"] == 2


def test_an_api_error_is_recorded_and_counts_as_wrong(tmp_path):
    transport, _ = fake_api([None, "reject", "approve"], fail={0})
    report = evaluate_e2e.main(["--claims", str(write_csv(tmp_path, ROWS)), "--output",
                                str(tmp_path / "r.json"), "--no-mlflow"], transport=transport)
    d1 = report["rows"][0]
    assert d1["decision"] is None and d1["match"] is False and "HTTP 500" in d1["error"] and "boom" in d1["error"]
    assert report["metrics"]["n_errors"] == 1


@pytest.mark.parametrize(("rows", "message"), [
    ("D1,a.jpg,t,AXA-TR,fr,maybe,W\n", "expected_decision must be one of"),
    ("D1,a.jpg,t,AXA-TR,fr,,W\nD1,b.jpg,t,AXA-TR,fr,,W\n", "duplicate claim_id"),
    ("D1,,t,AXA-TR,fr,,W\n", "photo_paths, text and policy_id are required"),
    ("EXAMPLE-1,a.jpg,t,AXA-TR,fr,approve,EXAMPLE\n", "delete the EXAMPLE rows"),
])
def test_bad_rows_are_refused_with_their_row_number(tmp_path, rows, message):
    with pytest.raises(ValueError, match=message):
        evaluate_e2e.load_claims(write_csv(tmp_path, rows))


def test_missing_column_is_refused(tmp_path):
    path = tmp_path / "bad.csv"
    path.write_text("claim_id,text\nD1,t\n", encoding="utf-8")
    with pytest.raises(ValueError, match="missing columns"):
        evaluate_e2e.load_claims(path)


def test_api_down_stops_with_a_clear_message(tmp_path):
    def down(request):
        raise httpx.ConnectError("refused")

    with pytest.raises(SystemExit, match="not reachable"):
        evaluate_e2e.main(["--claims", str(write_csv(tmp_path, ROWS)), "--no-mlflow"],
                          transport=httpx.MockTransport(down))


def test_waits_for_ready_before_the_first_claim(tmp_path, monkeypatch):
    monkeypatch.setattr(evaluate_e2e.time, "sleep", lambda seconds: None)
    transport, sent = fake_api(["approve", "reject", "approve"], not_ready=2)
    report = evaluate_e2e.main(["--claims", str(write_csv(tmp_path, ROWS)), "--output",
                                str(tmp_path / "r.json"), "--no-mlflow"], transport=transport)
    assert report["metrics"]["n_claims"] == 3 and len(sent) == 3


def test_not_ready_in_time_stops_without_sending_claims(tmp_path, monkeypatch):
    monkeypatch.setattr(evaluate_e2e.time, "sleep", lambda seconds: None)
    transport, sent = fake_api([], not_ready=10**6)
    with pytest.raises(SystemExit, match="not ready after 0 s"):
        evaluate_e2e.main(["--claims", str(write_csv(tmp_path, ROWS)), "--ready-timeout", "0",
                           "--no-mlflow"], transport=transport)
    assert sent == []


def test_api_without_ready_endpoint_falls_back_to_health(tmp_path):
    def handler(request):
        if request.url.path == "/ready":
            return httpx.Response(404, json={"detail": "Not Found"})
        if request.url.path == "/health":
            return httpx.Response(200, json={"status": "ok"})
        return httpx.Response(200, json={
            "decision": {"claim_id": "WEB-1", "decision": "approve", "confidence": 0.9,
                         "reasons": [], "trace_id": None},
            "agents": {"decision": "langgraph"}})

    report = evaluate_e2e.main(["--claims", str(write_csv(tmp_path, ROWS)), "--output",
                                str(tmp_path / "r.json"), "--no-mlflow"],
                               transport=httpx.MockTransport(handler))
    assert report["metrics"]["n_claims"] == 3


@pytest.mark.parametrize(("path", "message"), [
    ("missing.jpg", "D2: photo not found"),
    ("/app/data/x.jpg", "D2: /app/data/x.jpg is not relative to the repo root"),
])
def test_a_bad_photo_path_stops_before_anything_is_sent(tmp_path, path, message):
    transport, sent = fake_api(["approve", "approve"])
    rows = f"D1,a.jpg,t,AXA-TR,fr,,W\nD2,b.jpg|{path},t,AXA-TR,fr,,W\n"
    with pytest.raises(SystemExit, match=message):
        evaluate_e2e.main(["--claims", str(write_csv(tmp_path, rows)), "--no-mlflow"],
                          transport=transport)
    assert sent == []


def test_evaluated_claims_are_saved_for_monitoring(tmp_path, monkeypatch):
    """Against the real API routes, with the pipeline replaced by stubs."""
    def fake_analyze(claim: ClaimInput):
        vision = pipeline.vision_stub(claim)
        nlp, policy = pipeline.nlp_stub(claim, vision), pipeline.policy_stub(claim, vision)
        decision, how = pipeline.make_decision(claim, vision, nlp, policy, stubs=[])
        return pipeline.ClaimAnalysis(vision=vision, nlp=nlp, policy=policy, decision=decision,
                                      agents={"decision": how})

    monkeypatch.setattr(upload, "analyze_claim", fake_analyze)
    monkeypatch.setenv("CLAIMSPILOT_UPLOADS_DIR", str(tmp_path / "uploads"))
    claims = evaluate_e2e.load_claims(write_csv(tmp_path, ROWS))
    rows = evaluate_e2e.evaluate(claims, TestClient(app))["rows"]

    assert [row["error"] for row in rows] == [None] * 3
    saved = claims_store.load(tmp_path / "uploads", rows[0]["api_claim_id"])
    assert saved["claim_id"].startswith("WEB-") and saved["photos"] == ["photo_1.jpg",
                                                                        "photo_2.jpg"]
    assert len(monitoring.load_table(tmp_path / "uploads")) == 3
