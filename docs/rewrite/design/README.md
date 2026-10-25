# The rewrite's detailed design

The detailed design of the TypeScript rewrite planned in `docs/typescript_rewrite.md`, written 2026-10-22 from the
code, nine analysis appendices of the Python modules (deleted 2026-10-25 with stages 1-3 built; `git show
53bf00a29:docs/rewrite/` has them; "appendix d §3" and the like refer to them) and new measurements on the papers.
Implementation followed these files task by task. **Done 2026-10-25, every stage built**: these files are kept as the
record, each task's row saying what was built and checked, each file's "Found while building" what the papers taught
along the way. Files and tools they name that the cut-over deleted (the Python converter, its index tools and caches)
are at the tag `python-final`; the pipeline as built is `docs/converter.md`.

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
| [stage4-5-site.md](stage4-5-site.md) | The site export, classification on the development export, the glyph sheet, the editor, the site clean of the original fonts, the cut-over | 4-5 |

**Read in this order:**
1. `architecture.md`;
2. the file for the stage at hand;
3. the Python module itself, for exact behaviour (until stage 5 deletes it; tag `python-final` keeps it).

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
  - mupdf.js's text bounds are the font's box, not ink, so ink and keys come from each glyph's outline, written by
    MuPDF's SVG writer (860 glyphs in 140 ms);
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
| 9 | 1.11, 1.12 | The outline-character trial, kept or dropped on its contact sheet; the naming tool |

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
| 4 | 8.10 | The advance fit and the width target (at least 90% within 5%, aiming at all) |
| 5 | 8.11-8.13 | Physics; Chemistry; AH Mathematics with its originals and outline characters |

**Exit:** every course converted and compared, every formula difference class accepted, and the maths check's counts
at least as good as Python's.

### Stage 4: the site (about 1,000 lines, plus site and editor changes)

`stage4-5-site.md`, tasks 9.1-9.6: the site export, classification on the development export, the glyph sheet,
merged frames and the popover's settings in the site and editor, search over supplementary sheets, the site clean of the original fonts
with `fontcheck.ts`, every course exported.

### Stage 5: the cut-over

`stage4-5-site.md`, tasks 10.1-10.3: deletions, the docs rewritten by role, one full run, the user's review of what
stays flagged.

## Effort

Most tasks are ports with an oracle to diff against, and suit a lower effort. A few need judgement the diffs cannot
supply, and go better at a higher one:
- the index's label parser and scheme alignment (3.4, 3.5), where a wrong rule moves paid part trees;
- the formula reading (8.3-8.6), the largest rewrite of rules;
- re-setting's fit (6.7) and the area fit (7.9), where the result is judged by eye;
- accepting difference classes at each stage's end (`architecture.md` section 7).

## Decisions that still go to the user

None are open. During implementation, three things come back to the user by design:
- **part tree changes too many to classify by hand**, so that a batch run would be needed (the index refuses to write
  any change without `--accept-parts`; a few changed parts are re-classified by hand, the user 2026-10-25);
- **findings that contradict a design** (each file's "Found while building");
- **what stays flagged** on the review page at the end of each stage, sides whose content changed since a verdict
  first.

## The review (2026-10-22)

A full review of the plan and these designs, after the user's two corrections. Each finding was fixed in the files
named.

**The user's corrections:**
1. **Original fonts.** The site holds nothing of them; the repository refers to them minimally, with no renaming work;
   installed copies may be used by tools. The plan's 14.5, `architecture.md` section 1, `stage4-5-site.md` section 8.
   - A naming tool (task 1.12) uses installed copies to propose names for a new course's glyphs, written as data.
   - Revised by the user 2026-10-23: the run may open installed copies too (outline characters, MathType's unnamed
     faces), each one it needs listed with its hash and checked at start-up, so a missing or different font stops
     it rather than changing its output.
2. **Neutral dingbat ids** (`dingbats-a` to `-d`) were a needless translation layer: the families are `wingdings`,
   `wingdings2`, `wingdings3`, `zapf-dingbats` (`stage1-pdf.md` 4.3, `stage1-text.md` 4.5).

**Checked on the papers during the review:**
3. **Glyph keys from outlines.** MuPDF's SVG writer gives every glyph's outline: 860 glyphs of AH Mathematics 2017 P
   in 140 ms, merging into 249 outlines as Python's keys did. The outline is the key, and gives exact ink boxes,
   replacing 64 px/em renders tied to the rasteriser (`stage1-pdf.md` 4.4).
4. **Structured text's clip option** is on by default in MuPDF 1.28 and follows clip paths: revised Higher 2014 P page
   12 drops 73 characters (`clip=no` keeps them). Task 1.3 found `clip` is its current name and `mediabox-clip` the
   deprecated one, not the other way round (`stage1-pdf.md` 5.1).
5. **Replay through tiling patterns** must pass tile id 0 and return 0, or a cached tile would skip ops and shift the
   numbering. Checked: rasters identical on three pages with tiles (`stage1-pdf.md` 5.10).
6. **CMYK pictures** are converted as replay forwards them (472 in 216 ms on AH Physics 2019 P, embedded as JPEG),
   with no PDF object editing (`stage2-output.md` 5.1).
7. **No annotations** in any paper; one scheme (AH GC 2024 MS) has empty form fields that print nothing.

**Conflicts and gaps between the designs:**
8. **Rule B against merged parts.** The index's "never cut an item" would have moved every boundary that shared
   content crosses, so the five merged cases of plan 4.7 could never be found. Rule B now leaves crossings of 6 pt or
   more into both parts of one question, and printed row rules, for the converter to merge (`stage1-index.md` 5.4,
   `stage2-structure.md` 5.11).
9. **Originals depended on formula claims,** yet were due in stage 2. They now come from region membership: the ink
   as printed (`stage2-output.md` 4.3).
10. **Rule chains** were joined at 2.0 pt, where tables join at 1.6. Chains keep their gaps, and tables split at their
    own tolerance (`stage1-text.md` 5.4, `stage2-structure.md` 5.4).
11. **Equation styles** were to be measured from formulas, which need a question's claims: circular. They are measured
    from page-level lines and rules (`stage3-formulas.md` 5.8).
12. **Task order:** `explain`'s skeleton needs the index, and the checks need re-setting's report. Both are moved
    (this file).
13. **The fill-and-stroke merge** also needs the same ctm (`stage1-pdf.md` 5.2). Voters' PDFs get a cache outside the
    courses (4.1).

**Problems the plan would have met:**
14. **Stale verdicts.** Verdicts record nothing of what they judged, and the rewrite changes most sides a little. So
    an old "ok" would have cleared a changed side. Each side now has a digest of its visible content. A verdict holds
    only while its side's digest is unchanged (Python's are computed from its last export); a changed side comes back
    first (`run-and-tools.md` 4.7, 6.4). The area rule is fitted only on verdicts that still hold
    (`stage2-output.md` 5.8).
15. **Chromium's capture limit** (16,384 px): a tall question packed in one column would have failed. Frames pack into
    columns, slicing what is taller (`stage2-output.md` 5.6).
16. **Worker memory:** a document cache counted in documents could hold several heavy papers at once. It is bounded by
    bytes (`run-and-tools.md` 5.2).
17. **Text set too small:** re-setting's last resort could still reach 0.6 of the printed size, the look the user
    rejected. It stops at 0.85 and flags beyond (`stage2-assembly.md` 5.6).
18. **The glyph sheet** relied on MathJax's internal ids matching between the converter and the editor. It is built
    from the formulas' own path data, by content hash (`stage4-5-site.md` 6).
19. **Number style from a cover's list:** the first "1." on an instructions page could set the paper's question
    number style. A run of three numbers now sets it (`stage1-index.md` 5.1).
20. **Accepting classes** needed evidence and a limit: a sample sheet per class, regressions never accepted, visible
    classes over 20 questions listed for the user (`architecture.md` section 7).
21. **Scheme text** had no right edge for its soft breaks. The text profile's right edge is measured on schemes too;
    without one, breaks stay hard as today (`stage1-text.md` 5.10, `stage2-structure.md` 5.7).
22. **mupdf upgrades** would move outline keys and colours. mupdf stays pinned, and an upgrade is a task with a
    re-keying by place (`stage1-pdf.md` section 10).
23. **The advance table** was to live in `glyphs.json`, which `mathjax_glyphs.py` regenerates and would wipe. It has a
    file of its own (`stage3-formulas.md` 5.10).
