# Starting the website work (brief, 2026-10-14)

The question bank's content is done for now; the next stage is the website: its design first, then building it on
the converted dataset. This is where to find what that work needs.

## Where things stand

- **The dataset.** Every distinct SQA Higher Physics past-paper question (724, 2007–2026) is converted into editable
  questions, format 1: per piece (the stem, each part, each marking row) positioned objects — text sections (runs:
  bold, italic, scripts, inline LaTeX), figures (an `img` drawing file with its text labels as text objects), tables,
  multiple-choice option groups, and slots where the builder puts the question number, part labels, marks and option
  letters. Written by `tools/export_site.py` from the converter: `site/data/courses.json` and
  `site/data/higher-physics/` — `index.json` (what Browse, Practice and the builder filter by), `search.json`,
  `taxonomy.json`, `q/<id>.json` (the full question with its typeset formulas,
  `maths`) and `q/<id>/` (its drawing files), `res/` (the data sheet and the relationships sheet). It is the
  converter's output as extracted: no maintainer fixes yet; what is still wrong is in `docs/known_issues.md`.
- **The rendering core** draws it, in `site/js/core/`: `fontmetrics.js`, `layout.js` (the layout model: lines are
  data, the browser never wraps; its Python twin must agree, `node tests/layout.test.mjs`), `maths.js` (formulas from
  a question's `maths` cache: no MathJax in the browser), `piece.js` (a piece's objects at print scale, in pt, from
  its left edge `x0` when something is printed left of the number edge), `scheme.js` (a question's marking rows as one
  SQA table). Every question is set in `sqa-font` (`site/fonts/sqa-font-*`, its metrics in
  `sqa-font-metrics.json`). Drawn questions and pages are scaled by a transform (`scaleBox` in `site/js/app.js`), never
  CSS zoom: WebKit (Safari, every browser on an iPad) draws no zoomed text below 9 px, so small questions overlapped.
  `tools/devsite/review/questions.html` (served by `tools/serve.py`, port 8770) shows how questions are loaded and
  drawn.
- **The website** (`site/`; the design rounds' pages, consolidated 2026-10-16 and made the site 2026-10-17; how each
  page works: `docs/website_design.md`). `.venv/bin/python site/build.py` writes `site/build/` (not committed):
  `index.html` (the scripts from `site/js/` and stylesheets from `site/css/`, the rendering core, `sqa-font`, the list
  of courses) and a data folder for each course in `site/data/courses.json` that has questions:
  `data/<course>/course.json` (the index, search text, taxonomy, typeset relationships, sheets), a file per paper with
  its questions and drawings, the sheets' pages, each fetched with a hash of its contents (`?v=`). It runs locally:
  `python3 -m http.server 8100 -d site/build`, then http://localhost:8100 (a tablet on the same network uses this
  computer's address); after a rebuild a reload shows the change. `npm test` walks every page in headless Firefox
  (`tests/site.test.mjs`, about 15 s, on the build). `site/publish.py REMOTE` builds and pushes the build to a branch
  for a static host (GitHub Pages; README, "Website"). The scripts share one scope, in the order `build.py` lists them
  (`app.js` says what each holds). A course's data is fetched when it is chosen and kept; the address names the course
  (`?c=<course>`), so links, bookmarks and reloads open on it. What the app knows of a course beyond its data is in
  `site/js/profiles.js`: `BASE` fits the SQA's National 5 and Higher sciences (exam timings, Section 1's sample
  question, the command words, the booklets as page recipes with the covers' paragraphs and the notice), and a
  course's profile gives only what differs (Higher Physics: its four course versions, the share codes' prefixes, its
  units' short names); units take their colours in the taxonomy's order, the sheets come from the data. Each page
  keeps its state for each course (`perCourse`; the builder its papers). What the bank does not have yet runs on
  sample data in `site/js/sample.js` (marked "sample" where it shows). To add a course: export it to
  `site/data/<course>/` and list it in `courses.json`, give it a profile in `profiles.js` where it differs from `BASE`
  (and `courses/<course>/relationships.json` for its relationships' LaTeX), rebuild. Your own questions are kept in
  the browser (IndexedDB, `bank.js`) and edited with the question editor (`#edit.<id>`). Before the site goes public:
  saved papers kept in the browser (they live in memory now, with sample ones), the PDF export (Export says what it
  would make), real metadata for the sample filters (`docs/metadata_needed.md`).
- **No variants** (the user, 2026-10-14): the site has no families of near-identical questions (no grouping, versions
  filter or "other versions"); the export writes none.
- **Page classes never reuse the renderer's names** (piece, text, run, maths, slot, rules, table, cell, group, figure,
  option, img, scheme): a page rule would restyle the questions (a `.option` rule once broke every multiple-choice
  option). A page's own classes, state classes too, carry its prefix (`bd-`, `pr-`, `b-`) so they never meet a
  site-wide one (an `empty` state class on an answer space once took the site's `.empty` empty-state style).
- **The old site** (page crops, crop fonts, `pdf.js`) was removed on 2026-10-17; it is kept at the git tag
  `old-site`. Nothing is kept for compatibility (the site is not public): no migration of saved papers or browser
  storage.

## Read first

- `docs/editor_plan.md`: "Decisions" (the rules every view must keep: questions look as printed, an edit changes
  nothing else), "Data format (format 1)", "Renderer and PDF", "Site data migration" (the data layout, loading,
  IndexedDB, `paper.json` version 3, URLs with the course), "Editor" (the editor as built), "Order of work".
- `docs/editor_design.md`: the editor's five design rounds, what each picked, and what building it settled.
- `docs/website_design.md`: how each page works, as the design rounds decided.
- `README.md`, "Website": building, testing and publishing the site; generated papers follow the 2025 N5
  single-sitting booklet (`shared/booklet_reference/`).
- `courses/higher-physics/taxonomy.md`: the classification behind the filters.

## How the user wants it done

- **Design before building, in rounds.** Study how comparable tools handle the job, then show 2–3 concepts per round
  as clickable HTML prototypes, run locally (a tablet reaches them over the network); the user picks, and the next
  round builds on the picks. Order: a style for the whole site first; then the pages being redone (Browse, Practice,
  the builder, My library with My questions; both done, 2026-10-16); then the editor's rounds (five, done and built,
  2026-10-17). Touch support from the first concept. Never build or restyle a page without an agreed concept.
- Prototypes draw real questions from the dataset with the rendering core, so they look as the site will.
- Commit finished work without asking and report it; stop at
  review points and real decisions. Never start a paid model run without explicit permission and a token estimate.
- The site will carry other courses later: data paths and URLs carry the course (`site/data/courses.json`).
- Re-export after converter changes: `python tools/convert.py --all --stage all`, then `python tools/export_site.py`.
