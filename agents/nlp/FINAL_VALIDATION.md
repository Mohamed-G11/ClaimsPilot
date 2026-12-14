# NLP final validation — 2026-12-14

## Vision integration

`tests/nlp/test_agent.py::test_run_with_vision_examples` reads the three
Vision-owned JSON examples as integration artifacts, including example 002,
the headlight/crack detection (confidence 0.2773), and example 003, the
rear-bumper/dent detection (confidence 0.4017). They identify the older
`yolov8n-e30` model, not the current production weights. They are preserved.
The remaining unit tests use explicit inputs and do not depend on these files.

`tests/nlp/test_final_integration.py` uses synthetic VisionResult objects and
the actual keyword NLP agent and decision rules. On this machine all cases
passed, together with the existing example tests: 20 tests in 0.82 seconds;
individual calls were under 0.01 seconds at pytest's displayed precision.

| Case | Expected and actual NLP parts / consistency / score |
| --- | --- |
| English matching rear bumper | rear_bumper / consistent / 1 |
| Door text, hood detection | door / inconsistent / 0 |
| Rear bumper and headlight text, rear bumper detection | rear_bumper, headlight / uncertain / 0.5 |
| Door and hood | door, hood / consistent / 1 |
| Empty text | none / uncertain / 0 |
| Empty detections | door / uncertain / 0 |
| French rear bumper | rear_bumper / consistent / 1 |
| English windshield | windshield / consistent / 1 |
| Matching headlight, detection confidence 0.1 | headlight / consistent / 1; decision human review |

Claim/vision ID mismatch raises ValueError. All synthetic cases exercise the
actual decision rules with a synthetic covered policy; this is not an end-to-end
policy or Vision inference. Example 003 exercises the rear-bumper dent artifact;
the mobile demo's 0.83 detection is documented in Wiem's progress but its JSON
artifact was not found here. The Vision examples test passes through the actual
keyword agent; no NLP stub is used.

Ollama lists qwen2.5:7b locally. One actual `method="llm"` call for example
003 returned rear_bumper / consistent / 1 in 32.58 seconds with model version
`nlp-keywords-v3`: keyword fallback, not successful Qwen inference. The
configured timeout is 30 seconds; the extractor suppresses the underlying
failure, so its precise cause is unknown. Live Qwen validation remains open.

## Partial overlap proposal — pending team approval

After normalization, compare sets of reliable, observable damaged parts:
equal nonempty sets are consistent; partial nonempty overlap is uncertain;
disjoint sets with reliable evidence on both sides are inconsistent; missing
or low-confidence evidence is insufficient and should be uncertain. Agree on
the confidence definition with the Vision and Decision owners first. Jaccard
intersection/union can support explanation but should not be interpreted as a
fraud probability: a photograph may omit real damage, a detector can miss a
part, and sets discard damage type and location. No production rule changed.

Current behavior differs: described parts that are a subset of vision parts
are consistent with score 1; the opposite partial overlap uses Jaccard and
thresholds 0.2/0.8. NLP ignores vision confidence. Decision rules send uncertain,
inconsistent, score below 0.5, no damage, or mean vision confidence below 0.30
to human review (unless uncovered policy takes precedence). Those values are
existing rules, not proposed threshold changes.

## Evaluation and held-out readiness

The local development CSV contains 220 synthetic cases; sprint2_test.csv has
15 cases. Running the existing evaluator on the 220 with keyword-v3 yielded
accuracy 0.9864, macro F1 0.9380, and part extraction micro precision, recall,
and F1 all 1.0000. Consistency precision / recall / F1: consistent
0.9912 / 1.0000 / 0.9956 (112); inconsistent 1.0000 / 0.9709 / 0.9852
(103); uncertain 0.7143 / 1.0000 / 0.8333 (5). These are synthetic
development results, not independent generalization estimates. Local temporary
MLflow run `a29f4d59b3184a628ae038c0626a418a` is not a DagsHub run; the
existing evaluator logs dataset SHA-256 as `dataset_version`, rather than the
required DVC `data_version` tag. It also does not load dotenv itself. The
historical DagsHub run is `afc683d7c4864f2faf234dab1d62b627`; it was not
independently queried here. No new LLM dataset metrics are claimed.

The two teammate CSVs have zero rows; independent_claims.csv has five. The
validator reports NOT READY, counts only the first two files, and requires 60
total / 20 per class; the shared held-out README says three files and 120 /
40 per class. Resolve this team discrepancy, collect independent labels, review
and freeze the dataset before reporting held-out performance. The direct
`python data/nlp/validate_heldout.py` invocation fails imports in this environment;
`python -m data.nlp.validate_heldout` runs and reports the missing claims.
