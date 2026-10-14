# Converter refactor (2026-10-13, done) and how changes are verified

The converter (`tools/convert.py`, `tools/converter/`, `tools/mathcheck.mjs`, the rendering core in `site/js/core/`)
was refactored in five phases on 2026-10-13: one run building each question once for every stage, hot loops and
caches (the page caches pickled and read when first asked for, MathJax kept in one process at size 1, figure files
written only when they change, measures stamped by the code they import), dead code and unread export keys cut, the
long modules split (`geometry.py`, `textprofile.py`, `slots.py`; `reset.py`'s `Setting`), one rule where there were
several (script levels, overlines, brackets, operators, rules, underlines), and latent bugs fixed. A full run of every
stage on the 724 questions went from 11 min 25 s to under 2 min warm; the 1/10 sample runs in seconds. The step by
step record is in git history (`git log -- docs/refactor_plan.md`).

## How each change is verified

- `python tools/convert.py --sample --stage all` (every tenth question), then `python tools/regress.py diff full22
  --sample`: stage reports, exported question files and figure-file digests compared with the latest snapshot
  (`full22`, all 724 questions after drawings became shapes, frames took `x0` and runs their letter spacing; older
  snapshots deleted). A refactor must come out **identical**. A fix that changes output goes in a commit of its own,
  its differences read one by one, each an improvement; then a full run (`--all`, in the background, with a timeout,
  never stopped once started), the full diff, and the snapshot saved again (`regress.py save fullNN --all`, this
  pointer updated).
- `--stage compare` after anything that changes what the paper sides draw (it compares only what changed since).
- `pytest tools/tests` and `node tests/layout.test.mjs` (seconds); `npm test` (the site, a minute) for larger changes.
- Every run has a timeout; each question has `--limit` seconds (60): a stuck question is a bug.

## Decisions taken

1. Formulas are typeset before re-setting, so re-set lines use MathJax's widths, as the site does.
2. The comparison stage was repaired and is how review time stays small: it clears items without review on the
   documents in their own font.
3. `courses/higher-physics/built_papers/` was deleted.
