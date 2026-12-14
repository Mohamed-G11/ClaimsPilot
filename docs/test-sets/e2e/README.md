# End-to-end demo claims (final decision)

**Writers:** the team, several writers; each signs the rows they wrote (`written_by`). **How many:** 20 to 30.

**Where the files go:**
- the CSV: `data/e2e/demo_claims.csv` (git-ignored);
- the photos: `data/e2e/photos/` (git-ignored). You can also use dataset test photos (`data/vision/car_dent_scratch_split/test/images/...`, after `dvc pull`).

**Run** (the Docker stack must be running: `docker compose up -d`):

```
python -m mlops.evaluate_e2e --claims data/e2e/demo_claims.csv
```

The script reads the photos from disk and sends each claim to `POST /claims/upload`, like the web app. The API gives the claim its own `WEB-` id and saves it in `data/uploads/<WEB- id>/claim.json`, so evaluated claims also feed the monitoring report (`python -m mlops.monitoring`). With Docker, the API image must be recent enough to save claims (`docker compose build api`). All photos are checked first: if one is missing, nothing is sent.

It records both ids, the decision, the decision status, the seconds, the Langfuse trace id and whether the decision matches `expected_decision`. Results go to `data/e2e/e2e_results.json` and to MLflow (`claimspilot-decision`, tag `eval=e2e`). Add `--no-mlflow` for a quick try.

## Columns

| Column | Content |
|---|---|
| `claim_id` | unique id of the row, e.g. `DEMO-01`. The results keep it next to the API's `WEB-` id (which names the Langfuse trace) |
| `photo_paths` | 1 to 5 JPEG or PNG files, paths **relative to the repo root** with `/`, separated by `\|` |
| `text` | the customer's description |
| `policy_id` | `AXA-TR`, `AXA-TIERS`, `SANLAM-TR`, `SANLAM-TIERS` |
| `language` | `fr`, `en` or `ar` |
| `expected_decision` | what a claims handler should decide: `approve`, `reject` or `human_review`. **Leave it empty** if you are not sure: the claim is run but not scored |
| `written_by` | your name |

**Delete the two `EXAMPLE` rows:** the script refuses any row whose `claim_id` starts with `EXAMPLE`.

**Rule:** decide `expected_decision` as a claims handler would, from the contract, the photo and common sense. Do **not** use the agents' rules, configs or prompts. A good set mixes clear approvals, clear rejections (third-party contracts, exclusions) and cases that should go to a human.
