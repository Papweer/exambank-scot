# Converting the whole bank to text (phase 4): the full run

Everything below writes under `tools/convert/` (not part of the site). `.venv/bin/python` is the project venv
(`python -m venv .venv && .venv/bin/pip install pymupdf fonttools`, see the README); `tools/js` needs `npm install`
(KaTeX for the checks) and the renderer uses the Playwright in `tests/`.
A target is a bank name from `tools/convert_banks.json` (`truth_dev`, `truth_held`: the truth set's two halves),
`full` (every question of every paper, 815 of them) or one question id such as `old_higher_2009_p1_q30`.

## 0. The truth set and the measures (docs/draft_redesign.md)
80 questions drawn with a fixed seed (`convert_truth.py select`), each with a hand-checked conversion in
`tools/convert/truth/<id>.json` (procedure: `tools/convert_truth.md`). The review page
(`python tools/convert_review.py`, then http://localhost:8790/site/review.html) shows each original beside its
truth; a piece or row can be edited in place, and approving marks the truth "confirmed". The page reads only the
question index, the truth files and the PDFs, so drafting never disturbs a review.
```
.venv/bin/python tools/convert_score.py                    # the drafts against the truth: both halves, per family
.venv/bin/python tools/convert_score.py --per-question     # a line per development question
.venv/bin/python tools/convert_score.py --show <id>        # the differences for one development question
.venv/bin/python tools/convert_score.py --store draft-old  # the old draft (kept as the baseline) for comparison
.venv/bin/python tools/convert_invariants.py               # checks over all 815 drafts that need no truth
```
Work on the draft looks only at `truth_dev`; `truth_held` is reported as totals only (the scorer refuses to show
its differences). A change is kept when the held-out totals do not fall and no catalogue check gets worse.

## 1. Draft (no model, minutes)
```
.venv/bin/python tools/convert_draft.py truth_dev        # a bank; -j N processes (default: all cores)
.venv/bin/python tools/convert_draft.py full             # tools/convert/draft/<id>.json, png/<id>/, fig/<id>/
.venv/bin/python tools/convert_draft.py <id> --show      # one draft as readable text
```
The draft is the `tools/typeset/` package: a measured profile of each PDF (`profile.py`, cached in
`tools/cache/profile/`; delete the cache after changing how it is measured), the page model (`glyphs.py`,
`lines.py`), the question piece (`piece.py`), its layout (`layout.py`), text (`text.py`) and maths (`maths.py`),
assembled by `draft.py`. It is deterministic; re-run it after any change to those modules or to the parts index
(`tools/parts.py`, `tools/parts_overrides.json`).

## 2. Model pass (one call per question)
```
.venv/bin/python tools/convert_model.py bundle full     # tools/convert/items/<id>.json: draft + text layer + image paths, hashed
```
Then one of:

**API** (cheapest; the key from `ANTHROPIC_API_KEY` or `.env` in the project root as `ANTHROPIC_API_KEY=...`,
git-ignored; model from `CONVERT_MODEL`, default `claude-opus-5-5`):
```
.venv/bin/python tools/convert_model.py run dev          # synchronous, one call per question; skips questions whose
                                                         #   stored answer has the bundle's hash; prints tokens used
.venv/bin/python tools/convert_model.py batch-submit full   # the Message Batches API: half price, results within a day
.venv/bin/python tools/convert_model.py batch-collect       # store the answers of every finished batch (re-run until done)
```
The model answers `"ok"` for a piece or row it leaves as drafted, so a correct draft costs a few output tokens;
`store` fills those in from the draft. Every stored answer lists under `changed` the pieces and rows whose content
differs from the draft (whitespace moved between runs does not count); the review page marks them "changed by
model", its `diff` box shows the draft's JSON against the shown source's, and `convert_status.py` prints the count.
Another model's answers go to their own store: `CONVERT_MODEL=claude-sonnet-5 … run paper` writes
`tools/convert/model-claude-sonnet-5/`, and the review page offers that model as a further source (`s` cycles
model, draft, the others). The site export and the checks use the main store (`tools/convert/model/`) only; to
run another model as *the* model, add `CONVERT_STORE=model` (each answer records which model made it). The full
run of October 2026 was `CONVERT_MODEL=claude-sonnet-5 CONVERT_STORE=model … batch-submit full`.

To review what a run changed: the review page's "changed only" box lists just the questions whose answers differ
from the draft (the list shows the count as `3Δ`) and folds every piece and row the model left alone, so a bank's
worth of changes reads top to bottom; `diff` shows each change as JSON. Measured on the dev bank (10 October 2026): about 17k input tokens a
question (3k of them the cached prompt, the rest mostly the PNGs) and 1–2k output; the whole bank is therefore
of the order of 14M input and 1M output tokens. Every stored answer records its `usage`.

**Agents** (Claude Code sub-agents, Opus; about 50k tokens per question):
```
.venv/bin/python tools/convert_model.py agent-prompt full /path/to/answers > prompts.txt
```
prints one prompt per question (the template is `tools/convert_agent_model.md`; it tells the agent to read
`tools/convert_prompt.md`, the bundle and the PNGs, and to write `/path/to/answers/<id>.json`). Launch one agent per
prompt, ten or so at a time, then store what they wrote:
```
.venv/bin/python tools/convert_model.py ingest-dir full /path/to/answers
```
Storing re-applies the draft's layout to every block the model did not mark `"keep": 1` (`sync`), so a model answer
never has to be edited for alignment; re-run `convert_model.py sync <target>` after a draft change instead of
re-running the model, unless the check below says the content changed.

## 3. Checks
```
.venv/bin/python tools/convert_check.py full            # tools/convert/checks/<id>.json
```
Text-layer multiset per piece and row, KaTeX compilation, numbers shared with the scheme, structure. A failure
names the piece and the characters that are extra or missing; the usual causes are a figure label the model
repeated as text, a working line that exists only as an image (expected, see the model's `review` note), or a
word the text layer lacks.

## 4. Renders and the judge
```
.venv/bin/python tools/convert_review.py &              # the review server on :8790 (the renderer needs it)
node tools/js/render_items.mjs <id> <id> ...            # tools/convert/render/<id>/<piece>.png, marking-<row>.png
```
(`node tools/js/render_items.mjs $(.venv/bin/python -c "import sys; sys.path.insert(0,'tools'); from convert_common import bank_ids; print(' '.join(bank_ids('full')))")`
renders everything; about four seconds a question.) Then either
```
.venv/bin/python tools/convert_model.py judge full      # API, one call per piece and row
```
`judge <target> --changed` judges only the pieces and rows the model changed (the `changed` bank in
`tools/convert_banks.json` is the list of questions the October 2026 run changed); the calls run four at a time.
Both use the judge's instructions in `tools/convert_judge_prompt.md`: what to ignore, and a checklist of the
problems conversions most often have (each difference is tagged with its code: `text`, `breaks`, `fraction`, `marks`,
`figure-crop`, `invented`, `review` ...), gathered from the reviews; add a problem there when a review finds a new kind.
Or the judge agents (`tools/convert_agent_judge.md`, about 45k tokens per question):
```
.venv/bin/python tools/convert_model.py agent-prompt full /path/to/verdicts --judge > judge_prompts.txt
.venv/bin/python tools/convert_model.py judge-ingest-dir full /path/to/verdicts
```

`docs/conversion_issues.md` lists what the draft is known to get wrong or approximate, for the model pass and the
reviewer; add to it rather than bending the heuristics for one question. After a model run,
`convert_diff.py <bank> [--model <name>]` prints every change the model made as a draft-versus-answer diff: read
it for faults the draft should fix itself (a changed piece on many questions is a draft fault, not a model whim).

## 5. Review
```
.venv/bin/python tools/convert_status.py full           # one line per question: checks, judge verdict, the model's review notes
```
and `http://localhost:8790/site/review.html` (bank buttons dev / old / test / full; `j`/`k` move, `a` approve,
`r` reject, `n` note, `s` draft/model). Items whose checks pass and whose judge says identical can be skimmed; read
the rest, and every item with a red `review:` note (the model flagging something the block model cannot show,
such as a brace across several lines of working or a working line it had to read from the image).
Decisions go to `tools/convert/review.json`. A rejected item goes back through step 2 with the note added to the
prompt by hand (`agent-prompt <id>` and append the note).

## Costs
A question costs about 50k tokens as a model agent and 45k as a judge agent (Opus), so the whole bank is of the
order of 80M tokens through agents; the API path costs about 17k input and 1–2k output tokens a question (see
above) and is the one to use for the full run, through `batch-submit` for the half-price batch rate.

## What is where, and what to delete
- `tools/convert/draft/`, `png/`, `fig/`: regenerated by step 1; safe to delete.
- `tools/convert/items/`: bundles, regenerated by step 2.
- `tools/convert/model/`: the model answers (each records the bundle hash it answered and its token usage). Keep.
- `tools/convert/batches/`: the batches submitted and whether they were collected. Keep until collected.
- `tools/convert/checks/`, `judge/`, `render/`: regenerated by steps 3 and 4.
- `tools/convert/review.json`: the human decisions. Keep.
- `tools/convert/truth/`: the truth set; `tools/convert/draft-old/`: the old draft, kept (git-ignored) as a scoring baseline.
