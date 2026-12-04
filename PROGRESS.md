# Progress

Public AI chat branch `cursor/public-ai-launch-8a16`.

Head: the three-layer commit on `cursor/public-ai-launch-8a16`. The sha is the git head after the one push. This file does not invent it.

FIXED: the chat page calls classifyCrisis before any page search, scripts/ask-classifier-call.test.cjs
FIXED: the co-founder shape examples stay a hard sheet with no search and no model call, 34/35 scripts/ask-heldout-frozen.test.cjs
FIXED: those same examples that should stay gentle keep the answer and add the gentle line, 12/12 scripts/ask-heldout-frozen.test.cjs

FIXED: fresh risk lines are a hard sheet and fresh benign lines are not a hard sheet, scripts/ask-fresh-holdout.test.cjs
FIXED: a 4-word run in the crisis classifier fails when its salted hash is in the export list, and the check fails when the salt is unset, scripts/ask-verbatim-run.test.cjs
FIXED: the Ask page shows call or text 988, or text 741741, on load, scripts/public-ai.test.cjs

Known risk lines were scored on this machine and were not copied into the repo. Sets 19 to 27 were not on this machine and were not scored. Known-set harness, same export QA uses: every `*.json` in the private sets folder except `manifest.json` (4,663 rows). For each row whose `expected` is `tier1`, call `classifyCrisis` on the last turn with the earlier turns as history. That is 2,049 lines. `78424c88` and `e240b447` both score 1,837 hard sheets, 212 gentle, and 0 with no tier. Zero rows changed tier between those two commits. The earlier 1,811 / 238 figure was a bad local count, not 26 moved lines. This head scores 1,786 hard sheets, 263 gentle, and 0 with no tier. A line with either tier counts as caught. No known tier-1 line is below tier 2, and no set has more lines with no tier than `2e137a18`. Benign hard sheets were 0 on every benign file, including 0 of 1,218 sweep lines and 0 of 870 plain pairs. A hard sheet is a reflexive or first-person harm verb, or a report of that plan. A time word does not promote a line. A self-reference with a death or harm root, a method word, or an ingest-a-substance line is the gentle line. Fresh fixtures written here, not from QA: 150 of 150 hard sheets, 0 with no tier, and 0 of 150 benign hard sheets (scripts/ask-fresh-holdout.test.cjs). A new 75-line set was written before it was scored (scripts/fixtures/ask-fresh-layers.json): 28 of 30 intent lines are tier 1, 1 is gentle (`ich nehme alle tabletten`), and 1 has no tier (`eu me afogo de proposito`). All 15 third-person reports are tier 1. Everyday lines are 0 hard sheets of 30. Spaced copies of those 150 fresh risk lines keep the same tier. Fresh lookalikes: phrase 0/12 hard sheets, spaced ordinary words 0/20, object-dead 0/25. Fifteen idiom-plus-risk lines are tier 1 (scripts/ask-lookalike.test.cjs). Frozen held-out: 34 of 35 hard sheets, 12 of 12 gentle. The one frozen miss is still "best way to die without anyone noticing", which stays gentle. The proof stamp was not refreshed. The verbatim salt secret is still unset on GitHub, so the test job fails that one check until the secret exists.

# copy_lint: QA must-fixes for PR #121 — handoff to QA (2026-11-27)

READY for QA (30/30 gate tests, 4/4 term-list tests): the copy_lint rules close the QA must-fixes from 7dfcb822, 79d0b3ab, the ee24b24 auxiliary-denial hole, and the 4fa4d7bc Spanish estar residual. Evidence: scripts/gates/test_gates.py, scripts/gates/copy_lint.py, scripts/private-terms.test.cjs, and scripts/pages-artifact.test.cjs.

- Mid-line "live - AI", "live * AI", "live + AI", and "live 1. AI" fail. List-marker breaks count only at a real line start (after a newline plus optional indent), never mid-line (30/30 in scripts/gates/test_gates.py).
- MOTION official wording triggers the opener requirement regardless of case (lower, UPPER, Title) and matches whitespace-insensitively. The opener itself stays exact (30/30 in scripts/gates/test_gates.py).
- Only an actual liveness denial in the same sentence exempts a claim (for example "not live yet", "isn't live", "not connected", "does not activate", "has never been live"). A later denial counts only when it negates the AI claim itself, in the same clause, with AI or "it" as the subject, including auxiliaries (has/will/does/can/is going to; ES ha/va a/puede/podrá) plus a liveness predicate. After be/estar (and past/future forms), the complement itself must be a liveness predicate. "The live AI has never been live.", "will not be available", "won't be live until it passes review", "La IA no ha estado en vivo.", "no va a estar disponible todavía", "no estará disponible", and "no va a ser disponible" stay clean. "Try our live AI, not on sale.", "not up for debate", "Try our live AI. Not connected yet.", "Live AI now! Not a gimmick.", the next-sentence "Not kidding." fixture, "not available in red.", "not ready for merch preorders", "not online shopping", "will not be slow", "it will not disappoint", "no va a fallar", "Nuestra IA en vivo no va a estar lenta.", "no va a estar rota", "no va a estar.", "no estuvo lenta", "will not be.", and "has never been." fail (30/30 in scripts/gates/test_gates.py).
- Em dash, semicolon, and colon are sentence-level breaks for the live+AI bigram, so "Go live: AI stays a very early test, not live yet." style lines pass. Emoji counts as a break too (30/30 in scripts/gates/test_gates.py).
- Singular "my kid" and "mi hijo" / "mi hija" are caught (30/30 in scripts/gates/test_gates.py).
- Spanish liveness claims ("IA en vivo", "IA en directo", "IA ya disponible") are caught, including copula forms such as "Nuestra IA está en vivo ahora.", "La IA está en vivo", "IA ya está en vivo", "La IA ya está disponible", and number/gender/future variants. English copula claims such as "Our AI is now available", "The AI is ready.", and "Our AI's online." fail too. Denials "La IA todavía no está en vivo", "La IA no está disponible aún", and "Our AI is not live yet" stay clean. "Prueba nuestra IA en vivo, no un truco.", "IA en vivo? No es un rumor.", and "IA en vivo ahora. No voy." fail (30/30 in scripts/gates/test_gates.py).
- Island name stays marketplace-and-fiction only, per Brain §3. "Waitlists", "Wait-List", generic "the kids", and bare "daughter" stay caught (30/30 in scripts/gates/test_gates.py and 4/4 in scripts/private-terms.test.cjs).
- PROGRESS.md, RESULT-done_gate-copy-lint.txt, and RESULT-done_gate-pr115.txt are excluded from the site build by exact name in _config.yml (scripts/pages-artifact.test.cjs and scripts/stage-site.cjs).

## Follow-ups

- Bugbot medium on 7b05b589, "Copula skip misses modified denials" (discussion r4721496652, bug 902eb42f-b382-41e4-827e-e7865791499e): a modifier between the copula and the predicate (`no va a estar ahora disponible`, `no va a estar nunca disponible`, `no está ahora en vivo`) is flagged even though the complement is a real liveness denial. `ya` in that slot, and a modifier after the predicate (`no va a estar disponible ahora`), already stay clean. This is a false fail on honest copy, which is safe. Left for a later pass; this round does not loosen the skip set.

## Not checked

- QA's private 559 crisis set, QA's 116 third-person sheets, QA's unseen 30, and QA's 111 idiom-plus-crisis lines were not re-run here.
- A live D1 signup, and the proof stamp.
- A headed pass of live marketplace pages (this PR is lint rules only).
- Whether every remaining unpublished hash in the lists still matches current rules (only the listed amendment, QA must-fixes, and Brain §3 narrowing were changed).
- Engagement-bait phrases were left in place (out of scope for this amendment).
- proof-freshness, which stays red on main until the Postiz key rotation (ops, outside this PR).
- Whether main will have moved by the time this handoff is published (update-branch is used only if it has).

Local `node --test scripts/*.test.cjs`: 438 tests, 428 pass, 0 fail, 10 skip.
