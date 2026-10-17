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
    course.json         the course: name, level, subject, family
    taxonomy.md         the classification vocabulary          classification/  a file per paper (every question's
    *_overrides.json    manual fixes                                         parts, marks, labels); runs.json the
    index/              question / scheme / parts indexes                    model's answers
    cache/              word boxes per page (not in git)       reports/      the course reports
    testset.json        the converter's test set (docs/editor_plan.md, "Test set and pilot")
shared/             material for every course: booklet_reference/ (the 2025 N5 papers the generated papers are
                    modelled on), font_sources/ (other subjects' 2025 papers from scotpapers.com, only for sqa-font)
tools/              the pipeline (Python; needs the venv below); writes into the course folder
  common.py           paths, naming conventions, cached loaders
  words.py            1 word boxes per page           -> cache/
  questions.py        2 question regions          -> index/
  marking.py          3 marking-scheme rows/answers   -> index/
  parts.py            4 parts of written questions    -> index/parts_*
  convert.py          5 the converter: every question as objects, checked -> review/ (docs/converter_plan.md)
  export_site.py      6 the site's dataset (format 1) -> site/data/<course>/
  classify.py         the classification: the model pass, its checks, merge -> classification/
  reports.py          the course reports' results, part by part -> course_reports.json
  check.py            consistency checks of the classification
  catalogue.py, fonts.py, taxonomy.py   libraries used by the steps above
  sqa_font.py         sqa-font, the one text font of the converted questions -> site/fonts/
  converter/          the converter's stages (docs/converter_plan.md, "Code layout")
  regress.py, serve.py, devsite/   before/after snapshots, the development server and its review pages
  mathcheck.mjs, fit_mathjax.py, mathjax_glyphs.py   MathJax under Node, and its fit to the papers' maths
site/               the website: js/ (the app; core/ the rendering core), css/, page.html, data/ (the dataset),
                    fonts/ (sqa-font); build.py writes build/ (not in git), publish.py puts it online
tests/              headless-browser test of the site; the layout model's twins against each other
docs/               the plans (converter, editable questions and the site), the site's design, known issues
```

## Website
```
.venv/bin/python site/build.py                  # builds site/build/ (about a minute)
python3 -m http.server 8100 -d site/build       # then open http://localhost:8100 (a tablet: this computer's address)
.venv/bin/python site/publish.py REMOTE         # builds it and puts it online (below)
```
Browse (filters, search, a question opened over the results), Practice (one question at a time, or a timed paper
marked against the marking instructions), the paper builder (the paper as printed booklets: covers and their editor,
answer space, parts chosen, marking instructions, export and sharing), My library and the question editor (a copy of
any question, or a new one, edited as printed and kept in the browser as your own: `docs/editor_plan.md`, "Editor";
its design `docs/editor_design.md`); how each page works is
`docs/website_design.md`, how the site is put together and how a course is added `docs/website_start.md`. The app is
plain scripts sharing one scope (`site/js/`, in the order `build.py` lists them; `app.js` says what each holds) and
stylesheets (`site/css/`); it draws the questions with the rendering core (`site/js/core/`) in sqa-font, from the
dataset (`site/data/`). `build.py` puts it all into one page (`build/index.html`) and writes each course's data as
files fetched when the course is chosen, and copies MathJax and MathLive (from `node_modules`: `npm install` first)
for the editor, which loads them the first time a formula is changed. Your own questions are kept in the browser
(IndexedDB); not built yet: saved papers kept in the browser (sample ones live in memory), the PDF export. The old
site, on page crops, is at the git tag `old-site`. Tests: `npm test` walks every page in about 20 s, `npm run
test:editor` the whole editor in a few minutes.

**Online.** `site/build/` is a static site that any static host serves as it is. For GitHub Pages, `publish.py`
pushes the build to a branch as that branch's only commit: `gh-pages` of this repository's remote (`publish.py
origin`), or of a repository kept only for the site (`publish.py <its URL>`), so this one can stay private (Pages on
GitHub's free plan serves public repositories only). Once, on GitHub: Settings > Pages > Deploy from a branch, that
branch, / (root); the site is then at `https://<user>.github.io/<repository>/`. The build carries a `.nojekyll` (files
served as they are) and fetches each data file by a hash of its contents, so Pages' ten-minute cache never mixes an
old build with a new one; addresses are relative, so the site works under the repository's path.

## Classification
Each marked part has a topic (and the skills it tests), a kind of task, the relationships it needs, the earlier parts
it depends on (and what is given when they are left out), whether it is routine and whether it is challenging; each
question whether it is on the current course, and labels that follow from its parts'. The fields are defined for
every course in `shared/classification/`, each course's vocabulary in its `taxonomy.md`; one model pass
(`tools/classify.py`) makes them, checked against the marking instructions and the course reports, and `merge` puts
them in `classification/<paper>.json`, which the converter and the export read. How it works and how a course is
added: `docs/classification_plan.md`.

## Running the pipeline
```
python -m venv .venv && .venv/bin/pip install pymupdf fonttools numpy pytest   # (pyflakes, vulture: optional lint)
.venv/bin/python tools/words.py && .venv/bin/python tools/questions.py && .venv/bin/python tools/marking.py
.venv/bin/python tools/parts.py
.venv/bin/python tools/check.py                 # validates the classification files
.venv/bin/python tools/convert.py --all --stage all     # the converter, every question (a few minutes)
.venv/bin/python tools/export_site.py           # the site's dataset from the converter and the classification
.venv/bin/python tools/classify.py run --papers P  # the judged fields, by a model (paid: with the go-ahead); then merge
.venv/bin/python tools/sqa_font.py              # sqa-font and its metrics (only when its sources change)
```
Steps 1-4 are only needed when papers are added; `check.py` checks the classification's consistency.

## Editable questions
Every question is converted into objects (text with inline LaTeX, display maths, drawings, tables, slots for the
builder's numbers, labels and marks) placed where the original prints them, checked against the original
(`docs/converter_plan.md`; what is still wrong: `docs/known_issues.md`). The dataset holds the converter's output as
extracted; maintainer fixes (`courses/<course>/content/`), the site switch and the editor are planned in
`docs/editor_plan.md`. An earlier attempt at reflowing text blocks was dropped; it is kept at the git tag
`conversion-archive`.

## Tests
```
npm install && npx playwright install firefox chromium   # once: the Node tools (pinned) and the browsers
.venv/bin/python -m pytest tools/tests           # converter units, a few seconds (--slow adds the whole test set)
npm run test:layout                              # the JavaScript layout model against the Python one, under a second
npm test                                         # the website (its build) in headless Firefox, about 15 s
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
The site test (`tests/site.test.mjs`) builds nothing: it serves `site/build/` and walks every page (Browse, a
question's page, Practice in both modes, the builder with its booklets, covers, marking instructions, export and a share
link, My library, the theme menu), failing on any error, failed request or data file fetched without its version.
