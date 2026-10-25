# Stages 4 and 5 design: the site and the cut-over

Part of the rewrite's detailed design (`README.md` in this folder). It builds on every earlier design. The analysis
behind it is in appendices h1 (`export_site.py`, `site/build.py`, the tests) and
c §2-3 (the glyph sheet, the editor's settings). The plan's sections 9 (stages 4-5), 11
and 14.5 hold the agreed decisions.

## 1. Scope

**Stage 4** brings the site and the Python that stays onto the new pipeline:
- `export-site.ts`, which replaces `export_site.py`;
- classification reading the development export;
- the site and editor following the format: no `from`, merged frames, equation styles, the formula settings editable;
- the shared glyph sheet for formula SVGs;
- the ⇌/→ palette, and supplementary sheets searchable;
- the site clean of the original fonts, with a published-files check;
- `npm test` and `npm run test:editor` on the new format;
- every course exported again.

**Stage 5** is the cut-over: deletions, the docs rewritten, one full run, the user's review of what stays flagged.

**Replaces:** `tools/export_site.py` (397 lines) with about 300 lines of TypeScript, plus site and editor changes of
about 400 lines.

## 2. What exists today

- **`export_site.py`:**
  - it reads the catalogue (with merges) and the development export;
  - it builds the site question: it drops private keys, adds the source label, lifts each part's `_space` and
    `_space_style`, adds command words (`FAMILY_COMMANDS`), `depends_on` and givens as runs, and credits;
  - it writes `site/data/<course>/{index.json, search.json, taxonomy.json, profile.json, q/<id>.json, q/<id>/,
    res/…}` and `site/data/courses.json`;
  - taxonomy relationships are typeset through `converter.mathjax`;
  - sheets are written as PNGs at 130 dpi, and supplementary sheets as PNG or JPEG at 150 dpi;
  - it runs twice, before and after classification, because `classify.py` reads `site/data/<course>/q/`.
- **`site/build.py`** re-rasterises every SVG over 150 KB (`HEAVY`) to JPEG on every build: 751 files, 288 MB.
- **Formula SVGs** are 79.5 MB of `site/data`. 57.4 MB of that is glyph path data repeated for about 452 distinct
  glyph shapes.
- **Font names in tracked files** (2026-10-22): 173 files under `site/data` (figure SVGs with live text, and question
  content), 14 converter modules, 13 traced font files, and the docs. In the site's CSS:
  - "Segoe UI" and Consolas in `structure.css`;
  - "Times New Roman" and Georgia on two editor buttons;
  - Arial and Helvetica on the booklet cover's number.
- **The editor** edits `rel`, `bin`, `arrow` and `num` (`edtext.js:847-871`). It carries `ss`, `digits`, `letters` and
  `sy` untouched as "the converter's".

## 3. Files

```
pipeline/tools/export-site.ts   the site's dataset from the development export, the index and the classification      ~300
pipeline/tools/glyphsheet.ts    a course's shared formula glyph sheet; formula SVGs rewritten to <use>                ~90
pipeline/tools/fontcheck.ts     published files searched for the papers' font names (the face table's patterns)      ~60
site/js/core/maths.js           + the glyph sheet loaded once per course; eq in mathsKey                               +20
site/js/editor parts            the formula popover: ss, ss2, sy, digits, letters, the equation style; the ⇌/→ palette ~120
site/js/browse.js, practice.js, builder.js   merged frames (through scheme.js), search over sheets                    ~40
tools/classify.py, check.py, common.py, answer_space.py   read the development export and the new index files       ~60 changed
site/build.py                   HEAVY re-raster removed; comment-free bundle                                        −30
```

## 4. The site export (`export-site.ts`)

`node pipeline/run/cli.ts export-site --course C | --all-courses` writes, per course, from:
- `courses/<c>/pipeline/export/q/*` (the development export);
- `courses/<c>/index/*.json`;
- `classification/*.json` and `identical.json`;
- `course.json`.

**The outputs:**

| File | What changes from today |
|---|---|
| `q/<id>.json` | The export file as is, plus `meta` (the classification: unit, topics, kind, in_spec, spec_notes, formulas, commands), each part's `meta` and `depends_on`/`given`, `credits`. `parts[].space` and `space_style` are already the converter's (no lifting). No private keys exist to drop (the work file is separate). |
| `q/<id>/` | Figure files and originals copied by hash (`writeIfChanged`): unchanged files keep their mtime. |
| `index.json`, `search.json` | As today. **`search.json` gains each question's supplementary sheets' words** (the index's `supplements[].text`), so a word printed on a sheet finds the questions using it (agreed). |
| `taxonomy.json` | Relationships typeset in-process (`maths/mathjax.ts`). |
| `profile.json`, `courses.json` | As today. |
| `res/<id>.json`, `res/<paper>-supp.json` | Sheet and supplementary-sheet page images rendered by mupdf.js (`toPixmap`: PNG for line art, JPEG for photographs, the footer cut), written only when the PDF's hash changes. |
| `glyphs.svg` | The course's formula glyph sheet (section 6). |

- **Commands:** command words per family move to data (`shared/vocabulary.json` `commands`, with the old Higher
  Physics and AH Physics exclusions).
- **Ordering:** questions and keys are written in canonical order (`core/json.ts`). The first export changes every
  file's bytes once: accepted, since there is no compatibility before launch.
- **One run.** Classification reads the development export, so `export-site` runs once, after classification.

## 5. Python that stays

- **`classify.py`** reads questions from `courses/<c>/pipeline/export/q/` instead of `site/data/<c>/q/`. Its texts,
  parts, marks, source labels and supplementary-sheet lists are all in the development export and the index.
- **`check.py` and `common.py`'s loaders** read the new index file (`stage1-index.md` task 3.9 already changed them).
  `common.py` keeps only what classification uses: the course, series, naming and loaders. Its index-tool geometry
  goes.
- **`answer_space.py`** reads another course's development export, not `site/data`.
- **`site/build.py`:**
  - `HEAVY` and its re-raster go (the converter decides PNG by payload);
  - the regex bundler strips comments from `app.js`, so no core module's comment is published;
  - the glyph sheet is copied with the course.
- **The font pipeline** (`sqa_font.py`, `trace_font.py`, `glyph_compare.py`, `mathjax_glyphs.py`, `fonts.py`) stays
  as it is (section 8). `mathjax_glyphs.py` writes both digit faces scaled alike (`stage3-formulas.md` 5.10); the
  advance corrections live apart, in `shared/mathjax/advances.json`.

## 6. The glyph sheet

**A sheet built from the formulas' own paths, by content.**
- **Typesetting** is unchanged: MathJax writes each formula's glyph paths inside its SVG (`fontCache: "local"`), as
  today. The converter's formula look reads them there.
- **The sheet.** `export-site.ts` (`tools/glyphsheet.ts`) reads every formula SVG of a course:
  - each distinct glyph path (`<path d="…">` inside a formula's `<defs>`) is keyed by the sha1 of its path data;
  - every key goes once into `site/data/<course>/glyphs.svg`, a hidden `<svg><defs>…</defs></svg>`, as
    `<path id="g<12 hex>">`;
  - each formula's own `<defs>` paths are replaced by the sheet's ids, and its `<use>`s point at them.
- **Ids are content.** They depend on no MathJax id scheme and no tuning version: equal paths share an id across
  formulas, papers and runs.
- **The site.** `maths.js` loads the course's sheet once into the page, before drawing a formula. The pages draw the
  cached SVGs as today.
- **The editor** typesets in the browser with paths inline, as today. Its own formulas need no sheet, so a question of
  your own stays whole outside the course.

**Expected:** about 57 of 79.5 MB of formula SVG saved (appendix c §9).

**Check:** every formula draws identically with the sheet (`npm test` takes a screenshot sample before and after).

## 7. The site and editor following the format

- **`from`:** nothing reads it; nothing to change but the tests' fixtures.
- **Merged frames:**
  - `scheme.js` draws a frame named by `same` wherever any of its parts is shown (`stage2-assembly.md` 5.9);
  - Browse, Practice and the builder go through `renderScheme`, so they need no change beyond `partsShown`, which
    keeps a merged frame's parts together;
  - the editor edits the merged frame under its first part.
- **The document's maths style and equation styles:**
  - the pages draw cached SVGs, so nothing changes there;
  - the editor typesets a new formula with its document's `style.maths` and first `eq` style (`setStyle` then
    `settings`).
- **The formula popover:**
  - an **equation style** choice (the document's `eq` names);
  - steppers for `ss`, `ss2` and `sy`, and switches for `digits` (serif) and `letters` (sans), beside `rel`, `bin`,
    `arrow` and `num` (about 20 lines on the existing controls);
  - a setting equal to the style's is not stored.
- **The ⇌/→ palette:** a row of characters in the text toolbar (⇌ → ← ↔ ⟶ and the circled numbers ① to ⑳), inserted
  as text. Chemistry's equations are text runs (the user).
- **Supplementary sheets searchable:** Browse's search finds a word on a sheet through `search.json` (section 4). The
  result shows the question; the sheet opens from it as today.

## 8. The original fonts: the site clean, the repository minimal (plan 14.5)

**The rule (the user, 2026-10-22):**
- **The site** must hold nothing of the original fonts: no font file, no outline, and no name except in question
  content.
- **The repository** may refer to them, but minimally. The face table and the naming tool's file list in
  `shared/vocabulary.json`, and the font pipeline (`tools/sqa_font.py` and its tools, which build the site's fonts from
  the designs the papers print), are where they appear.
- **No renaming work.** The traced sources and the font tools keep their names. New code names faces by role only
  where that is clearer, never as a translation layer.

**What changes for the site:**

| What | Today | After |
|---|---|---|
| CSS families | "Segoe UI", Consolas, "Times New Roman", Georgia, Arial, Helvetica | generic families (`system-ui`, `ui-monospace`, `serif`, `sans-serif`) after the site's own faces |
| `app.js` | carries core modules' comments, two of which name originals | the bundler strips comments |
| figure files with live text | the subset's name (`font-family="AAAAAC+…"`: N5 Chemistry 2016 P2 Q3, one in N5 GC) | none: replay writes text as paths (checked: no `font-family` in a `text=path` SVG) |

**`fontcheck.ts`** searches `site/build/` and `site/data/` for the face table's patterns:
- **Allowed:** question content (text runs and figure labels of questions about fonts, CSS questions).
- **Everything else** is an error.

`npm test` runs it.

## 9. Stage 5: the cut-over

**Delete:**
- `tools/converter/` (all);
- the index tools and the run: `tools/{questions,marking,parts,facts,supplements,credits,words,catalogue,convert,
  regress,explain,serve,export_site,fit_mathjax}.py`, `tools/mathcheck.mjs`, `tools/shoot.mjs`;
- the converter's Python tests in `tools/tests/` (those of the classification stay);
- the layout twin and its fixtures: `make_layout_fixtures.py`, `layout_fixtures.json`, `tests/layout.test.mjs` (its
  531 cases kept as the core's golden file in `tests/core.test.mjs`);
- the oracle tools left: `objectsdiff.ts` (stage 1's, with `tools/oracle.py`, `gen_chars.py`, `pages_json.py` and
  `rows_json.py`, went on 2026-10-23);
- **Python's caches and outputs:**
  - `courses/*/cache/` (page caches, words caches, stores, the oracle snapshots);
  - `courses/*/review/` (reports, development export, renders);
  - `cache/oracle/`.

  These are deleted after the last diff is accepted. The tag `python-final` keeps the code.
- the `.gitignore` lines for those folders.

**Keep:**
- **Python:** classification (`classify`, `batches`, `reports`, `itemstats`, `check`, `taxonomy`); the font pipeline;
  `site/build.py`, `hide.py`, `publish.py`; `derotate.py`, `to_a4.py`, `answer_space.py`.
- **`courses/*/review.json`,** the user's verdicts: never touched.

**Rewrite the docs** (fonts named only where a doc needs to, plan 14.5):

| Doc | What it becomes |
|---|---|
| `docs/converter.md` | written 2026-10-25 (the overview and commands); reviewed against the code: the pipeline as built: reading, the index, claims, structure, formulas, assembly, re-setting, writers, checks, comparison, the run, the tools; each with its general rules and parameters |
| `docs/adding_a_course.md` | the course guide on the new commands (`trace`, `index`, `convert`, `compare`, `explain`, `export-site`), its checks and pitfalls kept current (memory: a guide, not a script) |
| `README.md` | the pipeline section and the tools list |
| `docs/data_format.md` | format 1 as exported: no `from`, `same`, `eq`, `ss2`, `style.maths`, the work file, the glyph sheet |
| `docs/schemes.md` | the scheme grid, frames, merged parts |
| `docs/fonts.md` | as today, its pipeline unchanged |
| `docs/known_issues.md` | what remains after the rewrite |
| `docs/typescript_rewrite.md` and `docs/rewrite/` | marked done, kept as the record |

**Finish:**
1. One full run of every course (`--all-courses`, convert and compare), in the background with its timeout.
2. The user reviews what stays flagged on the review page.
3. The site is ready for its other launch steps (`docs/site.md`).

## 10. Tests

| Test | What it asserts |
|---|---|
| `npm test` (`tests/site.test.mjs`) | The site walks every course on the new data in about 20 s (memory: quick tests); merged frames drawn whole; the glyph sheet loaded; `fontcheck.ts` clean. |
| `npm run test:editor` | Editing on the new format: the popover's new settings round-trip; a merged frame edits under its first part; the palette inserts ⇌. |
| `tests/core.test.mjs` | The core's golden layout cases; `rebreak.js`; `compact.js`. |
| `pipeline/test/tools/export-site.test.ts` | One course's export: files byte-stable across two runs; search includes sheet words; the glyph sheet holds every id its formulas use. |

## 11. Tasks

| # | Task | Depends | Check |
|---|---|---|---|
| 9.1 | `export-site.ts` (without the glyph sheet); `classify.py`, `check.py`, `answer_space.py` on the development export | stage 3 | A course exported; classification runs on it unchanged in output; `npm test`. Done (`tools/export-site.ts`, `sitequestion.ts`, `sheets.ts`; common.py's `catalogue()`): N5 D&M exported in 1.2 s, a second run writing nothing; against Python's export every site-owned field equal (meta, labels, command words, sections, credits, profile, taxonomy) but the converter's accepted answer spaces (stage2-assembly 6.6); all 102 questions and schemes drawn on the built site without an error; `npm test` passes. Classification offline over all 16 courses, Python's dataset against the development export (no API call): `merge` (the classification files) and `challenging` identical everywhere; `report` and `compare` identical but for the free checks' counts, which read the converted marking text (Higher Physics 241 → 246 of 517), and three questions whose classification files label parts the stale Python export did not have (AH Chemistry 2014 Q8/Q9, AH GC 2019 Q1); `check.py` and `reports.py` unchanged. |
| 9.2 | The glyph sheet: global cache, sheet per course, `maths.js` loads it | 9.1 | Screenshot sample identical; `site/data` size before and after. Done (`tools/glyphsheet.ts`; `maths.js` `useGlyphs`, `inlineGlyphs`; the app fetches a course's sheet with its first paper; a copy kept in My library draws its own glyphs; `build.py` copies the sheet with its version): formulas draw by `<use>` from one sheet a course (142-372 KB; 459 glyphs over the seven formula courses), MathJax's working attributes left out; `site/data` 733 MB (Python's) → 694 MB (every course on the new export, glyphs inline) → 548 MB; 102 screenshots of the formula courses' questions, schemes and AH Mathematics' editor pixel-identical before and after; every `<use>` of every question found in its course's sheet. |
| 9.3 | The site and editor for merged frames, the popover's settings, equation styles, the palette | 9.1 | `npm run test:editor`; the five merged cases drawn whole. Done (`ui.js`'s `orderedPieces` and `framesKept`, Practice's `trimmed`, the builder's booklets, `edtext.js`): a part printed in another's frame is drawn with that frame wherever it is kept (a question's page, Practice, the builder); the five cases are now 184 merged parts in 135 questions over 11 courses (one paper-side piece, Higher Computing Science 2021 Q8's (b); the rest marking rows), each drawn kept alone as its holder is; the editor reads a merged part's marking from its holder's row. The formula popover's "This formula": the equation style (the paper's or the scheme's, where a question has both), steppers for `ss`, `ss2` and `sy`, switches for `digits` and `letters`, a value equal to the style's not stored; a new formula in the scheme takes the scheme's equation style. The palette in rows: signs, a reaction's arrows (⇌ → ← ↔; ⟶ left out, sqa-font has no glyph for it), the steps ① to ⑳. `npm run test:editor` passes (the settings round-trip, ⇌ inserted, a merged row edited under its first part); `npm test` checks a merged piece and a merged row kept alone. |
| 9.4 | Search over supplementary sheets | 9.1 | A sheet's word finds its question. Done (`export-site.ts`'s `sheetWords`): a question's search text takes the words of the sheets it uses (their index text, without the copy's stamp in the margin and the page footer); 58 questions over the three Graphic Communication courses. `npm test`: "fillets", printed only on N5 Graphic Communication 2024 Q4's sheet, finds that question alone. |
| 9.5 | `fontcheck.ts`; CSS families; `site/build.py` (HEAVY, comments) | — | `fontcheck.ts` clean on the build. Done (`tools/fontcheck.ts`, `npm test` runs it, 2.8 s over `site/build/` and `site/data/`): the face table's names (`shared/vocabulary.json` faces that name a face) wherever a font is named: stylesheets' and pages' font declarations, scripts' font stacks (a string naming a generic family), SVG's `font-family` anywhere (figure files, formulas, the glyph sheet), question data but its text runs, LaTeX and search text (content); font files only the site's own, their name records naming none. Found and fixed: the CSS stacks (Segoe UI, Roboto, Consolas, Menlo, Georgia, Times New Roman, Arial, Helvetica) now the site's faces then generic families (`system-ui`, `ui-monospace`, `serif`, `sans-serif`), `themes.js`'s stack too; `app.js` without comments (`build.py`'s `without_comments`: strings, template literals and regular expressions kept; 0.9 → 0.7 MB); the popover's titles name no face. `HEAVY` gone with its re-raster: the converter decides by payload (12, pictures). No figure file has live text (replay writes text as paths). |
| 9.6 | Every course exported; `npm test` | 9.1-9.5 | All courses on the site from the new pipeline. Done: the 16 courses' `site/data` from the development export (neo's full run with every later change's questions run again: options, arrows, pictures), 454 MB against Python's 733; the build's data 407 MB against 476. Every question of every course opened on its page with its marking (4,902 questions, a walk on neo): no page error, console error or failed request. `npm test`, `npm run test:editor`, `npm run test:pipeline` (264) and `fontcheck.ts` pass. |
| 10.1 | Deletions and `.gitignore` | 9.6, every diff accepted | The repository has no reference to the deleted files (`git grep`); classification and the site still run. Done (the user's yes, 2026-10-25): `tools/converter/` but `symbols.py`, which the font pipeline reads (now `tools/symbols.py`, its tables only); the 14 index tools, `mathcheck.mjs`, `shoot.mjs`; the converter's Python tests and `make_layout_fixtures.py`, its 531 cases now `tests/layout_golden.json`, checked by `tests/core.test.mjs` (`tests/layout.test.mjs` and `test:layout` gone); `objectsdiff.ts`, `regress.ts`'s import of Python's run (the 16 py-final snapshots stay: `verdicts.ts`); the review server's and page's fallbacks to Python's files (the export served at `/export/<c>/q/`); `common.py`'s helpers only the index tools used, `list_papers` from the index files; `tools/vocabulary.py`, left with one reader (`answer_space.py` reads `shared/vocabulary.json`'s pattern); the `.gitignore` lines. Untracked: `courses/*/cache/` (9.0 GB), `courses/*/review/` (3.0 GB), `cache/{csrun,fullrun,specs}`. Every code note naming a removed file reworded (the docs are 10.2's). Checked: `classify.py merge` and `challenging`, `check.py`, `itemstats.py`, `answer_space.py` on every course reproduce their committed files (no API call); `npm test`, `test:pipeline` (262), `tsc`, `pytest tools/tests` (33, with the font test's fix) pass. |
| 10.2 | The docs rewritten | 10.1 | Each doc reviewed against the code; font names only in the face table (`fontcheck.ts` over `docs/` too). Done: `README.md` (the layout without Python's caches, the commands with `export-site` and `answer_space.py`, the tests with the fonts check and pytest); `docs/converter.md` (the inputs it reads, the site export as stage 10, the pictures' density, how to check a change by the reports database: `regress.ts` saves only pages and measures); `docs/adding_a_course.md` (export-site, the checks and pitfalls stage 4 taught: options not found, photographs' weight, merged frames); `docs/data_format.md` (merged frames, the development export and its work file, the glyph sheet, every `maths_styles` field, the dataset as exported); `docs/schemes.md` (merged parts); `docs/editor.md` (This formula, Symbols); `docs/site.md`, `classification.md`, `subjects.md`, `fonts.md` (what they named of the Python); `docs/known_issues.md` (9.3 and 9.4's entries gone; the set-aside readings, the heavy GC files, the five questions without options); `docs/typescript_rewrite.md` and `docs/rewrite/design/README.md` marked done, kept as the record. No living doc names a removed file; no font declaration in the docs names a paper's font (fontcheck's CSS and SVG patterns over `docs/` and `README.md`: prose names the papers' fonts where it describes them). |
| 10.3 | The final full run and the review | 10.2 | The user's review of what stays flagged. Run (2026-10-25, neo, every course converted and compared): against each course's reports before it, every check unchanged but two AH Mathematics questions improved (2021 P2 Q12's overflow, overlaps and overrun, old 2012 P1 Q5's formula finding: reports older than the code), nothing new; the site export byte for byte the same but those questions' files; `npm test` passes. Flagged for the review: 7,568 paper and scheme sides, 2,395 cleared by the comparison, 2,174 failing a check, 46 malformed, 4,761 without a verdict and not cleared (`docs/known_issues.md` per course). The review is the user's. |

## 12. Found while building

- **`text_overrides.json` was not applied** by the TypeScript assembly (stage2-assembly 5.7 meant it to be): HP 2019 P2
  Q3's scheme lost its put-back line. Applied in `assemble/question.ts` before re-setting, the frame growing under the
  text (`compact.js`); a fix matching nothing fails the export as a stale correction does. The comparison flags the
  question (its table's foot drawn a line lower than printed, as the override means): a verdict on the review page.
- **Booklet spaces** (`answer_space.json`) were not applied by assembly either (stage2-assembly 5.5). They are the site's,
  not the print's, so `export-site` applies them, as `export_site.py` did; and a question that is one part now takes its
  own booklet space ("q"), which Python never gave it (AH Mathematics' answer booklet drew such a question with none).
- **Signs at their second width** (U+FE00 after the sign, format 1) are dropped from search text and from
  classification's text (`classify.py` `VS`), so "E=V+Ir" and "90°" are found as typed.
- **The export's keys are sorted** (`core/json.ts`): `pieces` and `ms` are no longer in reading order. The site orders
  scheme frames by its parts (`scheme.js`); search text and `classify.py`'s request text follow the parts too.
- **`answer_space.py`** on the development export: the D&M booklets' space a mark 65.9 → 67.4 pt (the converter's
  part spaces, stage2-assembly 6.6).
- **N5 GC's committed `course_reports.json`** predates 2024 Q4 (d)'s part tree (`reports.py`, old or new, now keys its
  bands to d.i-d.iii): left as committed, a classification data refresh for the maintainer.
- **Multiple-choice options were never built** (stage2-structure 5.6 deferred them to stage 3's sciences; the structure
  check said "options come with stage 3"): no multiple-choice question had option groups, so the site boxed no answer.
  Built (`structure/options.ts` the letters, `assemble/options.ts` the groups and row keys), ported from `options.py`
  rather than by cells (5.9): a letter set at a graph's middle splits it between two cells. What each option holds is
  decided on the frame as printed and the groups made of the objects as set (re-setting would scale a group's texts as a
  figure's labels). Rules the papers asked for: an option's value starts a section on its letter's line (revised AH
  Chemistry 2013 Q10's equations had been one text); an option's letter is no figure's label, its value only one on its
  line (a structural formula's bonds), a figure above the options takes none of their texts but by touch (old Higher
  Chemistry 2008 Q7's graph took options A-C's second lines); bonds and the one-word atoms they touch are kept on one row
  (glycerol's CH₂OH above its letter); Symbol's Α, Β, Ε read as A, B, E (old AH Chemistry 2010 Q22's table); a key slot
  keeps its letter's printed baseline; an option over a page break keeps each member's region. Checked against Python's
  option groups on all 2,236 multiple-choice questions: 2,175 hold the same content, 44 fill options Python left empty,
  2 more find their options (5 Python did not), 15 differ and were judged on sheets (13 better or neutral); the
  comparison of every one unchanged but two Higher Physics lines measured differently now the letter is a slot (no
  drawing moved). Left: 5 questions with no options found (Python none either: two whose first letter is read into its
  line, AH Chemistry 2017 Q28 and N5 2016 Q1; letters labelling a graph's curves, revised Higher 2014 Q22; options in a
  table among carbon atoms' C, N5 2019 Q16 and AH 2024 Q25), flagged by the structure check; N5 Chemistry 2019 Q10's four
  fractions one drawing across the options (Python read them as empty formulas); revised AH Chemistry 2014 Q22's
  drawn bond taking a line of B as its label (as Python).
- **HEAVY's removal (9.5) made the photograph courses 2.4 times heavier**, compressed as a host serves them (N5 D&M's
  papers 10.6 → 25.5 MB gzip): the converter's PNG by payload (`SVG_MAX`, 2 MB) never caught them, and their weight was
  not paths but pictures embedded at the print's 300 dpi (about 4 px/pt; N5 GC's large figures 31.4 of 33.5 MB images).
  The converter now draws a picture down to the site's density (`render/pictures.ts`, the CMYK hook's successor, given
  the image's matrix by the replay): `SITE_PX` 8/3 px/pt, a question at its printed size on a 2x screen, where that at
  least halves its pixels; a JPEG where that is at most half its PNG, else a PNG (line art kept lossless). The text stays
  vector, which HEAVY's JPEG of the whole figure lost. On the 1,018 questions whose figures embed a picture, convert and
  compare unchanged in every check; their files 312.7 → 176.6 MB; `site/data` 548 → 454 MB, the build's 476 (Python's)
  → 407. N5 D&M is now lighter than under HEAVY (9.8 against 10.6 MB gzip); the three GC courses stay 20-40% heavier
  (Higher GC 14.9 against 11.1 MB), their renders drawn at 8/3 px/pt where HEAVY drew 2: one constant to lower.
- **A picture's soft mask is the interpreter's, not the image's:** MuPDF's PDF interpreter draws it before the picture
  as a clip (`clipImageMask`), which the replay forwards as printed, and the SVG writer embeds no mask of an image's
  own. The CMYK hook's masked branch (the replacement made from a pixmap with the mask, its PNG swapped for a JPEG after
  writing) bought nothing; drawing such a mask down failed (N5 D&M 2024's photographs' masks are alpha with no colour
  space: "argument to fill image must be a color image", a replay drift). A replacement carries no mask.

## 13. Risks

- **The glyph sheet** rewrites every formula SVG of the site. `npm test`'s screenshot sample before and after
  catches a glyph drawn wrongly.
- **Deleting the oracle** ends the ability to diff against Python. It is deleted only after every course's differences
  are accepted; the tag keeps the code, and the caches could be rebuilt from it.
