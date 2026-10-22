# The rewrite's detailed design

The detailed design of the TypeScript rewrite planned in `docs/typescript_rewrite.md`, written 2026-10-22 from the
code, the nine analysis appendices in `docs/rewrite/` and new measurements on the papers. Implementation follows these
files task by task.

## The files

| File | Covers | Stage |
|---|---|---|
| [architecture.md](architecture.md) | The contract: conventions, the code layout, core types, files and caches, the run model, validation | all |
| [stage1-pdf.md](stage1-pdf.md) | A PDF to the page model: raw trace, colours, glyph keys and ink, faces, names, the readings, paths, replay, the outline trial | 1 |
| [stage1-text.md](stage1-text.md) | Rows, words, lines with scripts, chunks, rule lines, the spatial index, document measures, furniture, the vocabulary file | 1 |
| [stage1-index.md](stage1-index.md) | The index command: one file per paper, rules G1-G12, A and B, scheme alignment, marks, facts, supplementary sheets, credits | 1 |
| [run-and-tools.md](run-and-tools.md) | Course, store, stamps, the pool, scheduler, watchdog, question context, reports database, regress, explain, the dev server | 1-2 |
| [stage2-structure.md](stage2-structure.md) | The claims ledger and the claim order, slots, tables, answer space, sections, runs, options, figures, merged parts | 2 |
| [stage2-assembly.md](stage2-assembly.md) | Frames, the scheme grid, spaces, the export and work files, re-setting by the agreed policy, the shared site core | 2 |
| [stage2-output.md](stage2-output.md) | Figure files, originals and planes by replay, the checks, the one-capture comparison and the area rule | 2 |
| [stage3-formulas.md](stage3-formulas.md) | One formula tree, LaTeX with expected places, settings, styles per document, the width fix, in-process MathJax, the formula look | 3 |
| [stage4-5-site.md](stage4-5-site.md) | The site export, classification on the development export, the glyph sheet, the editor, renaming by role, the cut-over | 4-5 |

**Read in this order:**
1. `architecture.md`;
2. the file for the stage at hand;
3. the appendix it names, for the old rules;
4. the Python module itself, for exact behaviour.

**Gaps.** Where a design is silent, the Python module's behaviour is the default. Where it contradicts the papers, the
finding goes into the file's "Found while building" list (a section added with the first finding) and to the user.
No code is ever written for one question.

## What the designs measured

- **The census:** every course PDF through one mupdf.js pass (488 PDFs, 11,650 pages, 8.84 M glyphs) in 72 s on one
  core, with fonts, matrices, colour spaces, clips, groups, masks, tiles and tabs counted (`stage1-pdf.md` 2.1).
- **Two ways to match Python exactly, confirmed:**
  - glyph boxes from structured text's ascender share: 692 of 692 fonts agree;
  - colours through MuPDF's SVG writer: 13,314 of 13,314 identical.
- **Three pitfalls found and designed round:**
  - mupdf.js's text bounds are the font's box, not ink, so ink comes from one 64 px/em render per distinct glyph
    (0.154 ms);
  - callback wrappers must be destroyed inside callbacks, or a display list's paths are freed twice;
  - `fill_shade` wraps without a reference.
- **The general "placed by ink" rule** touches about 300 glyphs beyond today's two special cases (mostly MathType's
  stretched brackets).
- **The oracle for regions.** Python's converted regions sit in its last run's export (`pieces[].source`), so the
  index's rules A and B can be checked against what was actually converted.
- **Python's maths failures** in its last run, by reason: 533 look, 48 sized, 34 outline characters, 20 unread lines,
  4 different, 4 not compiling, 1 misplaced.

## The order of work

Task numbers are the area files' own. Each task is one commit, done when `npm run check`, `npm run test:pipeline` and
its own check pass. A full run is backgrounded with a timeout (memory: runs have timeouts), and `--all-courses` runs
only once the pool's memory has been measured (task 4.3).

### Stage 1: foundations (about 4,500 lines)

| Order | Tasks | What |
|---|---|---|
| 1 | 4.1, 4.2 | Course, JSON, errors, stamps, the store |
| 2 | 1.1-1.4 | Character classes; mupdf helpers, colours, glyph keys; the trace; the raw cache |
| 3 | 4.3 | The pool, scheduler, watchdog and CLI; every course traced; a worker's memory measured |
| 4 | 1.5-1.10 | Faces, symbols, names and the re-keying; paths; the readings and the page model; the page diff over every course; the picture-clip cases; replay |
| 5 | 2.1-2.8 | Geometry, statistics, the spatial index; the vocabulary; rows, lines, chunks; rule lines; profile, furniture, footer; the text profile and its record |
| 6 | 4.4, 4.5 | Trace hooks; `regress import` and `diff` |
| 7 | 3.1-3.9 | The index: document view, questions, scheme, labels, parts, marks and facts, supplementary sheets and credits, writing, overrides migrated, the old files deleted |
| 8 | 4.6 | The `explain` skeleton (glyphs, rows, pages, the index) |
| 9 | 1.11 | The outline-character trial: kept or dropped on its contact sheet |

**Exit:**
- every page diff and measures diff in accepted classes;
- every part tree identical, with the accepted fixes (AH Chemistry 2014 Q8/Q9 gain part (a), labels by hand);
- the new index files committed.

### Stage 2: the nine courses without formulas (about 7,500 lines)

Built on N5 Design and Manufacture first, then Computing Science, Graphic Communication, and the other D&M courses.

| Order | Tasks | What |
|---|---|---|
| 1 | 6.1-6.3 | The shared core: layout hooks, `rebreak.js`, `frame.js`, `compact.js`; the site and editor tests still pass |
| 2 | 4.7 | The question context, the reports database, progress |
| 3 | 5.1-5.6 | The ledger and membership; slots; tables; decorations and answer space; runs and sections; figures, options, the objects step |
| 4 | 6.4-6.6 | Frames, the scheme grid and scheme frames, spaces and the question writer: N5 D&M exported |
| 5 | 7.1, 7.3, 7.5 | Figure files and CMYK; planes; ink primitives |
| 6 | 6.7, 6.8 | Re-setting by the agreed policy; overlaps at every level |
| 7 | 7.4 | The checks: coverage, layout, structure, reset |
| 8 | 4.8, 4.9 | The review list in workers; the development server and the review page's two paths |
| 9 | 7.6-7.8 | `pieces.html` with planes; the browser pool; frame checks and reports |
| 10 | 5.7, 6.9 | Merged parts, in the structure and in the core |
| 11 | 7.9 | The area rule fitted on the review verdicts |
| 12 | 4.10, 7.2 | `explain` in full, the census, the determinism test; originals (for AH Mathematics in stage 3) |
| 13 | 5.8 | The other eight courses |

**Exit:**
- the nine courses converted and compared;
- every difference class accepted;
- every check's counts at least as good as Python's;
- timings against the plan's targets.

### Stage 3: formulas and the seven formula courses (about 2,700 lines)

| Order | Tasks | What |
|---|---|---|
| 1 | 8.1, 8.2 | `mjtune.js` split (install, `typesetOne`, both digit faces, no italic correction, `ss2`); MathJax in the worker |
| 2 | 8.3-8.6 | Tree types, rule classification, drawn characters; the axis and constructs; the extent; LaTeX |
| 3 | 8.7-8.9 | Settings and the formula run; the formula look and the maths check; styles per document |
| 4 | 8.10 | The advance fit and the width target (90% within 5%) |
| 5 | 8.11-8.13 | Physics; Chemistry; AH Mathematics with its originals and outline characters |

**Exit:** every course converted and compared, every formula difference class accepted, and the maths check's counts
at least as good as Python's.

### Stage 4: the site (about 1,000 lines, plus site and editor changes)

`stage4-5-site.md`, tasks 9.1-9.6: the site export, classification on the development export, the glyph sheet,
merged frames and the popover's settings in the site and editor, search over supplementary sheets, renaming by role
with `fontcheck.ts`, every course exported.

### Stage 5: the cut-over

`stage4-5-site.md`, tasks 10.1-10.3: deletions, the docs rewritten by role, one full run, the user's review of what
stays flagged.

## Decisions that still go to the user

None are open. During implementation, three things come back to the user by design:
- **any change to a part tree** (the index refuses to write it without `--accept-parts`);
- **findings that contradict a design** (each file's "Found while building");
- **what stays flagged** on the review page at the end of each stage.
