# NLP — four presentation slides

## 1. Role in ClaimsPilot

- Input: the customer's French or English description and the Vision agent's
  detected vehicle parts.
- Output: normalized damaged parts, a consistency label and score, using the
  shared `NLPResult` contract.
- Pipeline: Vision → NLP → Policy → Decision. The NLP agent does not analyze
  photos itself; the decision agent combines its result with other evidence.

**À dire (tounsi):** « El NLP yaakhou wasf el client w les pièces elli
talqa-hom Vision. Ykharej les pièces bel même vocabulaire w yqaren bin el
texte wel photo. Baad, Decision tajmaa les résultats mtaa les agents. »

## 2. Extraction and consistency

- Keyword-v3 recognizes French and English part names and common negations.
- Optional Ollama Qwen extraction validates a strict JSON response and falls
  back to keywords if the request or validation fails.
- Current consistency rule compares sets of parts; missing evidence is
  uncertain. Low vision confidence is handled by the decision rules.
- A more conservative treatment of partial overlap is proposed, pending team
  approval; it has not replaced the current rule.

**À dire:** « Najmou nestaamlou keywords wala Qwen local. Ken Qwen ma
yerjaach réponse valide, narjaou lel keywords. W ken fama naqs fel maȃloumet,
el résultat uncertain w najmou naamlou révision humaine. »

## 3. Tests and measured results

- Keyword-v3 on **220 synthetic development claims**: consistency accuracy
  98.64%, macro F1 0.9380; damaged-part extraction micro F1 1.0000.
- The uncertain class has only five examples; these numbers do not measure
  performance on independent real claims.
- Vision–NLP contract checks include real saved Vision outputs and synthetic
  edge cases. Full repository check: 301 passed, 3 skipped at PR #38.

**À dire:** « Aal données synthétiques de développement, macro F1 houwa
0.938. Ama hedha moch test indépendant, surtout classe uncertain fiha kan
khams exemples. Testina zeda les contrats bin Vision, NLP w Decision. »

## 4. Limits and next steps

- Collect independently authored and reviewed claims; agree on the conflicting
  60 versus 120 held-out requirements before freezing the dataset.
- Complete live Qwen validation on hardware with enough memory; distinguish
  successful model output from keyword fallback.
- Agree with the team on partial-overlap and confidence semantics; evaluate
  the full pipeline on representative real claims.

**À dire:** « El étape el jeya hiya données indépendantes, validation Qwen
réelle w accord aal partial overlap. Ma najjmouch naamlou conclusion aal
performance réelle men les données synthétiques bark. »
