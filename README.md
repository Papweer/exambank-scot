# Higher Physics question bank

Every SQA Higher Physics past-paper question from 2007 to 2026 (old Higher, Revised Higher, CfE Higher and the current
Higher), converted from the original PDFs into editable questions (text, maths and drawings placed as the paper prints
them) with their marking schemes, classified, and served by a static website for practising and building papers.

## Layout
```
courses/            one folder per course; the tools work on one at a time (COURSE, default higher-physics)
  higher-physics/
    papers/             the PDFs (from https://jabchem.org.uk/physics/higher/): modern/, revised_higher/,
                        old_higher/; relationships_sheet.pdf is the SQA Higher relationships sheet
    taxonomy.md         the classification vocabulary          catalogue/    per-question classification
    *_overrides.json    manual fixes                           formulas/     relationships + spoiler-free summaries
    index/              question / scheme / parts indexes      parts_meta/   per-part marks, topic, dependencies
    dumps/              text dumps for classification         variants/     variant families per unit
    cache/              word boxes per page (not in git)       variants_input/  what the families were judged from
    question_catalogue.csv   the classification as one table
    testset.json        the converter's test set (docs/editor_plan.md, "Test set and pilot")
shared/             material for every course: booklet_reference/ (the 2025 N5 papers the generated papers are
                    modelled on), font_sources/ (other subjects' 2025 papers from scotpapers.com, only for sqa-font)
tools/              the pipeline (Python; needs the venv below); writes into the course folder
  common.py           paths, naming conventions, cached loaders
  words.py            1 word boxes per page           -> cache/
  questions.py        2 question regions          -> index/
  marking.py          3 marking-scheme rows/answers   -> index/
  parts.py            4 parts of written questions    -> index/parts_*
  dump.py             5 text dumps for classification -> dumps/
  convert.py          6 the converter: every question as objects, checked -> review/ (docs/converter_plan.md)
  export_site.py      7 the site's dataset (format 1) -> site/data/<course>/
  check.py            consistency checks of the classification
  catalogue.py, fonts.py, taxonomy.py   libraries used by the steps above
  sqa_font.py         sqa-font, the one text font of the converted questions -> site/fonts/
  converter/          the converter's stages (docs/converter_plan.md, "Code layout")
  regress.py, serve.py, devsite/   before/after snapshots, the development server and its review pages
  mathcheck.mjs, fit_mathjax.py, mathjax_glyphs.py   MathJax under Node, and its fit to the papers' maths
site/               the website (static; no build step)
tests/              headless-browser test of the site; the layout model's twins against each other
docs/               the plans (converter, editable questions and the site, paper builder), known issues
```

## Website
```
cd site && python -m http.server 8000      # then open http://localhost:8000
```
- **Browse**: filter by topic, type, kind, difficulty, marks, series, year, spec status, skills, relationships needed
  and free text; one question per variant family by default. Descriptions are spoiler-free. "Auto-fill a paper from
  these questions" fills the builder from the current filters.
- **Practice**: choose filters, then work through questions one at a time with the marking scheme hidden. Written
  questions are trimmed to the parts that match the filters; the results of omitted earlier parts are given.
- **Paper builder**: the paper as live A4 pages (`blocks.js` + `pages.js`), with the Contents list and marks breakdown
  on the left and the paper options across the top. Add whole questions or a selection of their parts ("Choose
  parts…" on a question, or the ⋯ menu in Contents); a question with variants asks which one to use; dropped parts
  are relabelled (a), (b)… and the results a kept part needs are stated (editable). Reorder by dragging in Contents
  (or a question's ⋮⋮ grip on the page); drag the bar under an answer space to resize it; add page breaks; "Show
  marking scheme" puts every question's scheme in a column beside the pages, level with its question.
- **Paper view**: the same pages read-only, with the marking scheme beside them on request; Share (`paper.json`,
  importable on the Saved papers page) and Export (PDFs per booklet, SQA-style marking instructions, print). The PDF
  and the print copy the rendered pages position for position (`pdf.js`), so all three agree.
- **Layout**: the pages follow the SQA question-and-answer booklet (the single-sitting format Higher adopts from
  2027; the 2025 N5 papers in `shared/booklet_reference/` are the model). By default Paper 1 (generic cover, data and
  relationships sheets, Section 1 questions) and Paper 2 (candidate-box cover, Section 1 instructions and bubble
  answer grid, Section 2 with the parts' original answer space, extra answer pages) are separate booklets, each
  numbered from page 01 with "[Turn over" and a MARKS header. Question numbers are redrawn in each paper's own face
  where the paper printed them; crops keep the paper's left margin. Options: exam answer space or none (hand-adjusted
  per part on the page), numbering per section or throughout, one booklet, cover, marks table, sheets.

Today's pages still show questions as page crops (`site/data/questions.json`, `site/img/`, the crop fonts in
`site/fonts/f_*`, `fonts.css`). The converted dataset (`site/data/courses.json`, `site/data/higher-physics/`: format 1,
`docs/editor_plan.md` "Data format" and "Site data migration") replaces them when the site switches to the rendering
core (`site/js/core/`: `piece.js`, `scheme.js`, `layout.js`, `maths.js`, `fontmetrics.js`); the crop files go then.

`site/js/` is plain ES modules: `main.js` (router + action dispatch), `state.js` (data, basket, saved papers,
settings), `papermodel.js` (paper/item shape, relabelling, paper.json), `blocks.js` (a paper as blocks: covers,
sheets, grid, questions, marking rows), `pages.js` (pagination into A4 pages and booklets), `filters.js` (filter state
in the URL, matching, part selection), `render.js` (question HTML for Browse/Practice, part picker), `svg.js` (inline crops and figures), `tex.js` (relationships as maths), `modal.js`, `filters_ui.js`, `views/*.js` (one per page), `pdf.js`
(PDFs copied from the rendered pages with the papers' faces embedded; the marking scheme laid out from its crops). `site/vendor/` holds fontkit for
the PDF fonts. Each view exports `actions` keyed by `data-act` name; add a feature by adding an action.

## Classification
See `courses/higher-physics/taxonomy.md`. Each question has a `unit`, `topics`, a `kind` (recall, one-step formula, basic graph,
multi-step calculation, explanation, experimental, open), `difficulty` 1-3, `in_spec` (yes/partial/no against the
current course), the `formulas` (relationships) it needs and a spoiler-free `summary_clean`. Written questions are split
into parts, each with its own marks, topic, kind, relationships and dependencies on earlier parts (`courses/higher-physics/parts_meta/`).
Variant families (`courses/higher-physics/variants/`) group questions that give the same inputs and ask the same output, or test the
same knowledge point.

## Running the pipeline
```
python -m venv .venv && .venv/bin/pip install pymupdf fonttools numpy pytest   # (pyflakes, vulture: optional lint)
.venv/bin/python tools/words.py && .venv/bin/python tools/questions.py && .venv/bin/python tools/marking.py
.venv/bin/python tools/parts.py && .venv/bin/python tools/dump.py
.venv/bin/python tools/check.py                 # validates catalogue / formulas / parts_meta / variants
.venv/bin/python tools/convert.py --all --stage all     # the converter, every question (a few minutes)
.venv/bin/python tools/export_site.py           # the site's dataset from the converter and the classification
.venv/bin/python tools/sqa_font.py              # sqa-font and its metrics (only when its sources change)
```
Steps 1-5 are only needed when papers are added. The classification files were produced by model-assisted passes over
the course's `dumps/` and are edited by hand; `check.py` catches inconsistencies.

## Editable questions
Every question is converted into objects (text with inline LaTeX, display maths, drawings, tables, slots for the
builder's numbers, labels and marks) placed where the original prints them, checked against the original
(`docs/converter_plan.md`; what is still wrong: `docs/known_issues.md`). The dataset holds the converter's output as
extracted; maintainer fixes (`courses/<course>/content/`), the site switch and the editor are planned in
`docs/editor_plan.md`. An earlier attempt at reflowing text blocks was dropped; it is kept at the git tag
`conversion-archive`.

## Tests
```
npm install && npx playwright install chromium   # once: the Node tools (pinned) and the browser
.venv/bin/python -m pytest tools/tests           # converter units, a few seconds (--slow adds the whole test set)
npm run test:layout                              # the JavaScript layout model against the Python one, under a second
npm test                                         # the current site in a headless browser, about a minute
```
The converter (`docs/converter_plan.md`, "Running"): `.venv/bin/python tools/convert.py --sample --stage all` runs
every stage (coverage, layout, maths, reset, structure, questions) on every tenth question in seconds; `--testset`,
`--all`, `--failed` or ids choose others, and `--stage` takes one stage or a list. Before and after a change,
`tools/regress.py save|diff NAME --sample` shows what it changed. `tools/serve.py` serves the development pages
(`http://127.0.0.1:8770/tools/devsite/review/questions.html`, `…/review/maths.html` after `--stage maths-review`).
`--stage compare` then draws the 2016+ papers' pieces in Chromium and compares them with the originals word by word
(only questions whose paper side changed since their last comparison; `--force` all); the review page marks a paper
side it clears whole and outlines what it does not clear. `--stage maths-model` sends failing formulas to a paid
model: only with the maintainer's go-ahead.
The site test walks every
view (filters, practice, part selection, the builder's drags and options, booklets, PDF exports)
and fails on any error or failed request; use it for larger changes, not every edit.
