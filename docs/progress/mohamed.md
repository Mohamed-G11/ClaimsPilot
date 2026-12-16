# Progress — Mohamed (MLOps & platform, policy agent)

Detailed log, file by file: `docs/build-log/mohamed.md`.

## 2026-11-16 — Sprint 3

Done:
- Merged main into `feat/policy-agent`; `decide()` never approves on uncertain text, unknown coverage or a stub result (the reasons name the stubbed agents).
- Pipeline cleaned (uses Hend's `run()`, no private vision function), policy config loaded once, whole-word guarantee matching, clear error on an empty index, pinned dependencies, `AGENTS.md` / `CLAUDE.md` added.
- `mlops/tracking.py`: shared helper for the 4 required MLflow tags — teammates can use `from mlops.tracking import start_run`.
- Policy agent v2 (RAG, text and photos must agree): cause and exclusions from the text (rules, FR + EN), photo compatibility table, formula check, clauses of the guarantee + its exclusions as evidence, Phi-3.5 (Ollama) answer with template fallback.
- `data/policy/` (PDFs, clauses, 30-claim evaluation set) tracked with DVC and pushed.
- API runs the three real agents end to end with stub fallback (`feat/api-real-agents`); Dockerfile with a light image (CI) and a full image (real agents).

Metrics (MLflow run `06cb6db73c2e4132931a439b87a68a76`, experiment `claimspilot-policy`, template answers):
- coverage accuracy 96.7 % (29 / 30) · right clause in top-4 80 % (20 / 25) · answers citing a correct clause 80 %.
- Small evaluation set written by the same author as the rules: optimistic numbers.
- Tests: 148 passed, 1 skipped.

Blocked by:
- GitHub sign-in needed to push the two branches (nothing pushed yet); `gh` CLI not installed (no PR).
- `ollama pull phi3.5` not done: LLM answers not measured.
- Docker Desktop not running: the new Dockerfile has not been built.

Next:
- Push, open the PRs, build the Docker images, run the evaluation with Phi-3.5.
- Answer the open questions at the end of the build log (flood and vandalism guarantees, theft claims always going to human review).
- Langfuse tracing, Evidently.

## 2026-11-24 — Sprint 4
Done: the API now uses the NLP LLM method, selectable with `NLP_METHOD` (`llm` by default, `keywords`); NLP model set to qwen2.5:7b with a 30 s timeout (`agents/nlp/config.yaml`, Hend's file).
Metrics: 282 tests passed, ruff clean; one real claim on Docker approved with all agents real (build log entry 25, no MLflow run).
Blocked by: nothing.
Next: re-run Hend's NLP tests and evaluation with qwen2.5:7b.

## 2026-11-30 — Sprint 4
Done: new look for the customer web app (laptop layout with stepper, phone unchanged in structure); fixed the send-error screen that lost its retry button; new phone and laptop screenshots.
Metrics: 277 tests passed, ruff clean (no model run, no MLflow run).
Blocked by: nothing.
Next: test on a real phone, open the PR.

## 2026-12-14 — Sprint 4
Done: drift monitoring script (Evidently) on the saved claims, with tests (`python -m mlops.monitoring`); the end-to-end evaluation now goes through `/claims/upload`, so evaluated claims are saved.
Metrics: none yet, no report run (no saved claim; no MLflow run).
Blocked by: no saved claims.
Next: send the end-to-end claims through `/claims/upload`, then run the first report.

## 2026-12-16 — Sprint 4
Done: RAGAS evaluation of the policy agent with local models (`python -m mlops.evaluate_ragas`), run on a fresh policy evaluation with the current prompt.
Metrics: context precision 0.36 (23 claims), context recall 0.69 (25), faithfulness 0.75 (18), answer relevancy 0.43 (18). MLflow `6aeb1f8fa4eb4b93820f370477e8b8c0` (policy run `c4248e855e93483e9e2012d930f0743a`). Details: build log entry 29.
Blocked by: nothing.
Next: open the PR for `feat/ragas-eval`; decide whether to fix the TIERS explanations (faithfulness 0.28 against 0.92 for TR).
