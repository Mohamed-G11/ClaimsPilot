# Wiem — Vision agent progress

## 2026-11-08 — Sprint 1
Done: Roboflow car damage dataset (sindhu/car_dent_scratch_detection-sekha v1, CC BY 4.0, 18 classes) with class → Damage(part, damage_type) mapping; leak-free split by source photo (1674 / 366 / 366 images, seed 42); dataset + baseline weights versioned with DVC and pushed to DagsHub; EDA notebook (0 leakage, 26% of boxes with part=unknown, 2 rare door classes, backlight = tail light); YOLOv8n baseline (CPU, 15 epochs, imgsz 640) logged to MLflow on DagsHub with required tags; agents/vision/agent.py run(claim) -> VisionResult (provisional severity rule, robust to missing/unreadable photos) + 9 tests in tests/vision/ (incl. one on the real weights).
Metrics: YOLOv8n baseline — test mAP50 = 0.183 (mAP50-95 0.089, P 0.290, R 0.248). MLflow run id 1978f3ebb19543b19d628bc34c0f9ef0 (experiment claimspilot-vision, DagsHub), data_version dvc:545b9cafe8c0be15216b8cbf7674f32e.dir.
Blocked by: claimspilot/schemas.py not on main yet (vision tests are skipped in CI until it exists); vision deps (pyyaml, ultralytics, torch CPU) missing in CI.
Next (sprint 2): merge severity variants into (part, damage_type) classes + separate severity rule to improve mAP50; retrain and register the model in the MLflow Model Registry; serve VisionResult through the API.

## 2026-11-08 — Sprint 2
Done: parts mapped to the shared vocabulary (unknown → other, tail_light → taillight); train.py loads .env (shared DagsHub MLflow); requirements-vision.txt; severity rule based on number, type and size of damages (+ Minor/Medium/Major hint as a floor), fully configurable in config.yaml; edge cases handled and tested (missing photo, unreadable photo, unmapped class, no damage).
Metrics: 12 vision tests passing (fake model in CI + 1 integration test on the real weights). Baseline unchanged: test mAP50 = 0.183, MLflow run 1978f3ebb19543b19d628bc34c0f9ef0.
Blocked by: PR #9 review (vocabulary + requirements); claimspilot/schemas.py on main (vision tests skipped in CI until then).
Next: register the model in the MLflow Model Registry; second training to compare (more epochs or YOLOv8s); run the agent on 3 sample claim photos.

## 2026-11-09 — Sprint 2
Done: second training to compare (stretch 8): YOLOv8n 30 epochs, logged directly to the shared DagsHub MLflow; train.py gets --name / --model options so comparison runs never overwrite the baseline; yolov8n_e30.pt versioned with DVC and used by the agent (config.yaml).
Metrics: yolov8n-e30 — test mAP50 = 0.199 (vs 0.183 baseline), mAP50-95 0.092, P 0.313, R 0.251. MLflow run id 7c062edcdbf94027b6484f220433c831. Longer training helps only slightly → the 18 severity-split classes are the main limit.
Blocked by: review of PR #9 and #10 (this PR is built on top of them); claimspilot/schemas.py on main.
Next: register yolov8n-e30 in the MLflow Model Registry (stretch 7); run the agent on 3 sample claim photos and share example VisionResult outputs with Hend and Mohamed.

## 2026-11-09 (2) — Sprint 2
Done: yolov8n-e30 registered in the MLflow Model Registry as `claimspilot-vision-yolo` v1 (stretch 7); demo script runs the agent on 3 test photos and saves real VisionResult JSON examples in agents/vision/examples/ for the NLP / policy / decision agents; missing weights now fail loudly instead of returning "no damage" (+ test).
Metrics: demo on 3 photos → 2 correct detections (headlight/crack 0.28, rear_bumper/dent 0.40), 1 missed damage (taillight, empty result) — consistent with recall 0.25. 13 vision tests passing.
Blocked by: review of PRs #9 → #10 → #11 (this PR is built on top of them).
Next: share the example VisionResults with Hend and Mohamed; if time allows, one more training with merged classes (part + damage type) to improve recall.

## 2026-11-09 (3) — Sprint 2
Done: classes merged from 18 to 8 (one per part + damage type) with merge_classes.py, since Minor/Medium/Major variants of the same damage were the main source of confusion and severity is computed by the rule anyway; merged dataset versioned with DVC; train.py --merged option; YOLOv8n retrained on merged classes (30 epochs, CPU) and used by the agent (config: weights + class_mapping); registered as `claimspilot-vision-yolo` v2; tests made independent of the configured model.
Metrics: yolov8n-merged-e30 — test mAP50 = 0.337 (vs 0.199 with 18 classes, +69%), mAP50-95 0.171, P 0.550, R 0.301. MLflow run id 5934a282b9ee484d8860ffd14349d674, data_version dvc:1c1798c74763dece81ee8a5cc6a2d8ee.dir. Note: 8-class mAP is an easier task than 18-class mAP, but it is exactly what the agent needs (part + damage type).
Blocked by: claimspilot/schemas.py on main; GPU access for YOLOv8s.
Next: YOLOv8s on merged classes on a GPU (Colab), as advised by our supervisor; propose the human-in-the-loop design at the Sunday checkpoint.

## 2026-11-10 — Sprint 2
Done: YOLOv8s trained on the 8 merged classes (stretch 8, advised by our supervisor) on a Colab T4 GPU with the same script and tracking (new --device option, CPU stays the default); weights versioned with DVC and used by the agent; registered as `claimspilot-vision-yolo` v3 (recall improved).
Metrics: yolov8s-merged-e30 — test mAP50 = 0.385 (vs 0.337 for yolov8n-merged-e30), mAP50-95 0.184, P 0.627, R 0.364. MLflow run id cca12ea8faa14ca296938b96ee276c84, data_version dvc:1c1798c74763dece81ee8a5cc6a2d8ee.dir. Overall: mAP50 0.183 (baseline) → 0.385.
Blocked by: none.
Next: regenerate the example VisionResults with YOLOv8s; measure CPU inference time for the API; decision agent (LangGraph) in sprint 3.

 
## 2026-11-13 — Sprint 2 (decision agent, started early)
Done: decision agent in agents/decision/: LangGraph graph vision → nlp → policy → decide with a shared state; run(claim, vision, nlp, policy) -> Decision (AGENTS.md contract) + process_claim() for the full chain (real agents or stubs); rules from api/pipeline.py decide() extended and configurable in config.yaml (reject if not covered; human_review if coverage unknown, inconsistent text, low NLP score, severe damage, no damage detected or low vision confidence; else approve), with clear Decision.reasons; stubs for NLP / policy + the vision examples; requirements-decision.txt (langgraph). Also measured vision CPU inference: ≈ 13 s at startup (load + warm-up), then 0.28 s per photo.
Metrics: 16 decision tests (13 rule tests run in CI without LangGraph; 3 graph tests skipped when langgraph is not installed); 49 tests passing in the repo. Demo on the 3 vision examples: 001 → human_review (no damage), 002 → human_review (vision confidence 0.28), 003 → approve.
Blocked by: real policy agent (stub used meanwhile); Mohamed to plug run() into api/pipeline.py.
Next: sprint 2 checkpoint (Sunday); Langfuse trace_id and human-in-the-loop with the Streamlit page in sprint 3.

## 2026-11-13 — Sprint 3 (started early)
Done: Streamlit claims page in ui/app.py (AGENTS.md stretch): form with claim text, policy number, language and photos (upload or test photos from the dataset); sends the claim to POST /claims and shows the decision badge, confidence, reasons, Langfuse trace id (when present) and photos; API health check; API URL and upload folder configurable by env vars; requirements-ui.txt (streamlit, httpx). Tested end to end with the API (stub agents).
Metrics: n/a (UI).
Blocked by: real agents plugged into api/pipeline.py (Mohamed); the API takes photo paths, so uploads must be saved on the same machine or a shared docker volume (an upload endpoint could be added later).
Next: sprint 2 checkpoint (Sunday); human-in-the-loop view for human_review claims if the team agrees.

## 2026-12-12 — Sprint 3 (mobile app)
Done: native mobile app (React Native + Expo SDK 58) in ui/mobile/, tested on Android with Expo Go against the real API on the local network. Client space: welcome screen; home (stats, recent claims); 3-step claim wizard (photos from camera or gallery → description with suggestions and language → policy from GET /claims/options); animated analysis screen; result screen (decision, detected damages with confidence, detection boxes drawn from Damage.bbox, overall severity, policy coverage and clauses, reasons, technical details with real/stub status per agent and vision model version); history with search and filters. Handler space (human-in-the-loop): list of human_review claims, approve or reject with a comment, final decision shown to the client. Agents screen: live /health warm-up status and the 4-agent pipeline. FR/EN switch for the whole UI (Decision reasons translated in the app in FR mode). Uses the existing POST /claims/upload (multipart, sent with XMLHttpRequest because Expo's fetch rejects React Native file parts); no change to api/ or to the data contracts.
Metrics: end-to-end test on a real photo: rear_bumper/dent detected at 0.83 with a correct box, text vs photos consistent (1.00), covered by art-4 → human_review only because the policy agent ran as a stub (Ollama not started). Vision model unchanged: yolov8s-merged-e30, test mAP50 = 0.385, MLflow run id cca12ea8faa14ca296938b96ee276c84.
Blocked by: no API endpoints to list claims and store the handler's decision → history and handler decisions are kept on the phone only (AsyncStorage); Damage has no photo index → boxes are drawn only for single-photo claims.
Next: ask Mohamed for a claims list endpoint and a review endpoint (store the human decision); run the demo with Ollama for real policy results; close the Streamlit PR (feat/ui-streamlit), now superseded by the web app and the mobile app.

## 2026-12-14 — Sprint 3 (handler endpoints, real-agent demo)
Done: handler-space endpoints in the API (PR #37, reviewed by Mohamed): every POST /claims/upload is saved as data/uploads/<claim_id>/claim.json next to its photos (api/claims_store.py); new routes in api/review.py: GET /claims (filters decision / reviewed), GET /claims/{id}, GET /claims/{id}/photos/{n}, POST /claims/{id}/review (approve / reject + note, only for human_review claims, once); the agent's Decision is never modified, the human decision is stored next to it; 11 new tests with the pipeline stubbed. Mobile app merged (PR #36): handler space now uses these endpoints (local fallback when they are missing); client side picks up the handler's decision. API address now follows the Expo host (no IP edit when the Wi-Fi changes); Expo template files ignored. Full stack run locally with all agents real: qwen2.5:7b on Ollama, policy index built (dvc pull data/policy/processed.dvc + python -m agents.policy.index), /health all done; Windows firewall rule for ports 8000/8081; phone hotspot as the demo network.
Metrics: 293 tests passing, ruff clean. Real end-to-end demo on the phone (all agents "real", decision by LangGraph): same rear_bumper/dent photo (0.83) and text, consistent (1.00) → approve (0.83) on AXA-TR (clause AXA-015), reject (0.80) on AXA-TIERS (clause AXA-016-2). About 1–2 min per claim on CPU (two LLM calls). Vision model unchanged: yolov8s-merged-e30, test mAP50 = 0.385, MLflow run id cca12ea8faa14ca296938b96ee276c84.
Blocked by: nothing.
Next: demo video (plan B), slides for Vision / Decision / mobile app, rehearsal on Wednesday; answer the open questions on Decision rules (theft, flood, vandalism) with Mohamed if time allows.