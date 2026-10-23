# ExamBank Scot

Past-paper questions from SQA exams, converted from the original PDFs into editable questions (text, maths and
drawings placed as the paper prints them) with their marking schemes, classified, and served by a static website to
browse, practise and build papers from. Sixteen courses are in: Physics (National 5 2014-2026; Higher and Advanced
Higher 2007-2026: old, Revised, CfE and current), Advanced Higher Mathematics (2007-2026), Chemistry (National 5
2014-2026; Higher and Advanced Higher 2007-2026), and from 2014-2016 to 2026 Computing Science, Graphic Communication
and Design and Manufacture at National 5, Higher and Advanced Higher (AH Design and Manufacture from 2022). The
conversion is moving to TypeScript first (`pipeline/`, `docs/typescript_rewrite.md`); more subjects come after it
(`docs/adding_a_course.md`, step by step with each step's checks and pitfalls; what each SQA subject needs of the
site, and the order of work: `docs/subjects.md`).

## Quick start

```
python -m venv .venv && .venv/bin/pip install pymupdf fonttools brotli numpy pytest   # the pipeline (pyflakes, vulture: lint)
npm install && npx playwright install firefox chromium   # MathJax, MathLive, the QR code maker, Wrangler, browsers (pinned)

.venv/bin/python site/build.py      # the website, into site/build/ (about a minute)
python3 site/serve.py               # http://localhost:8100 (a tablet on the same network: this computer's address)
npm test                            # the website in headless Firefox, about 20 s
```

## Layout

```
courses/<course>/     everything one course owns (the tools take COURSE from the environment, default higher-physics):
  papers/               its question papers and marking instructions, a folder per series
  course.json           what the course is: name, level, family, series, multiple-choice letters, sheets, exam…
  taxonomy.md           its classification vocabulary (units, topics, relationships, routine, challenging)
  relationships.json    each relationship as its sheet prints it
  classification/       a file per paper: every question's parts, marks and labels; runs.json the model's answers
  index/                the questions', schemes' and parts' regions on the pages (tools/questions.py, …)
  reports/              the course reports; prose.json the older ones read by hand, intended.json what they meant
  course_reports.json   what the part-by-part reports say of each part (tools/reports.py)
  review.json           the maintainer's verdicts from the review page (written by it while you work)
  *_overrides.json, maths_*.json, testset.json     fixes by hand, formulas by hand and by the model, the test set
  cache/, review/       made again by the tools (words, the converter's caches, reports, development export)
  pipeline/             the same for the TypeScript pipeline (raw traces, reports.sqlite, export/, snapshots/)
shared/               what serves every course: classification/ (the fields, the families' kinds of task), mathjax/
                      (MathJax tuned to MathType), fonts/traced/ (the traced fonts sqa-font is built from),
                      font_sources/ (more papers for sqa-font's widths and kerning), booklet_reference/ (the
                      2025 National 5 papers the generated papers copy), glyph_names.json (glyphs named by hand)
tools/                the Python pipeline (with the venv) and its development pages (devsite/: the review page)
pipeline/             the TypeScript pipeline replacing tools/' converter (docs/typescript_rewrite.md); its output in
                      courses/<course>/pipeline/
site/                 the website: js/ (the app; core/ the rendering core), css/, page.html, data/ (the dataset),
                      fonts/ (sqa-font, sqa-code, sqa-serif); build.py, serve.py, publish.py and wrangler.jsonc (Cloudflare Workers),
                      hide.py and hidden.json (what is taken off the site at its owners' request)
tests/                the website's browser tests; the layout model's twins against each other
docs/                 how it all works (below)
```

## The pipeline

```
COURSE=<course> before each (default higher-physics):
.venv/bin/python tools/words.py && .venv/bin/python tools/questions.py     # 1-2 words, questions' regions
.venv/bin/python tools/marking.py && .venv/bin/python tools/parts.py       # 3-4 schemes, parts
.venv/bin/python tools/facts.py                           # each question's parts and marks (classification/)
.venv/bin/python tools/convert.py --all --stage all       # 5 the converter, every question (a minute or two cached)
.venv/bin/python tools/reports.py --show                  # the course reports read part by part
.venv/bin/python tools/itemstats.py                       # the schemes' item statistics, part by part
.venv/bin/python tools/export_site.py                     # the site's dataset (the classification reads it)
.venv/bin/python tools/classify.py run --papers P         # the labels, by a model (paid: a batch), then merge
.venv/bin/python tools/classify.py challenging            # the labels against what the reports say of each part
.venv/bin/python tools/check.py                           # the classification's consistency
.venv/bin/python tools/export_site.py                     # 6 again, with the labels: the course joins the site
.venv/bin/python tools/serve.py                           # the review page: http://127.0.0.1:8770/tools/devsite/review.html
.venv/bin/python tools/sqa_font.py                        # sqa-font and its metrics, what changed (new papers: kerning)
.venv/bin/python tools/trace_font.py                      # the traced fonts sqa-font is built from (rarely: docs/fonts.md)
.venv/bin/python tools/glyph_compare.py                   # traces against their sources (the review page's Glyphs tab)
```

Steps 1-4 are needed only when papers are added. The converter's options (`--sample`, `--testset`, `--failed`, ids,
`--stage`), its checks, the comparison and the review page: `docs/converter.md`. Every paid request (the
classification, the maths fallback) goes through the Message Batches API (`tools/batches.py`).

## Tests

```
.venv/bin/python -m pytest tools/tests      # converter units, seconds (--slow adds the whole test set)
npm run test:layout                         # the JavaScript layout model against the Python one, under a second
npm test                                    # the website (its build, served from its own copy), about 20 s
npm run test:editor                         # the whole question editor, a few minutes
.venv/bin/python tools/regress.py save NAME --sample --every-course    # before a converter change
.venv/bin/python tools/regress.py sweep NAME                           # after: every course's sample, about a minute
```

## Docs

- `docs/data_format.md`: the question format, the rules it serves, the site's dataset, what the browser keeps.
- `docs/converter.md`: the converter's stages, checks, comparison, review page, running and checking it; what is known
  about the PDFs.
- `docs/classification.md`: the labels, their definitions, the model pass, its checks and review.
- `docs/site.md`: the website: building, serving, addresses, how it is put together, hosting, going live step by
  step, what is not built yet.
- `docs/website_design.md`: each page as its design rounds decided.
- `docs/editor.md`: the question editor as built, and its design rounds' picks.
- `docs/adding_a_course.md`: a new subject, step by step, and where its papers are.
- `docs/subjects.md`: every SQA subject's exams, what the site must handle for them and what to build.
- `docs/fonts.md`: sqa-font, sqa-code and sqa-serif: traced from the designs the papers print, built, checked.
- `docs/known_issues.md`: what is wrong and left for later.
- `docs/typescript_rewrite.md`: the conversion and comparison moving to TypeScript (simpler and faster; stages 0-2
  done), with the module-by-module analysis it rests on in `docs/rewrite/` and the detailed design, task by task, in
  `docs/rewrite/design/` (its commands: `docs/rewrite/design/run-and-tools.md`).

## Working on it

- Questions must look as printed and an edit must change nothing else; formulas are LaTeX drawn by MathJax, never
  the printed glyphs; the printed layout is kept, structure added around it.
- Converter fixes are general rules about the documents, never code for one question; a refactor's output must be
  identical (`tools/regress.py`).
- Page designs are decided by the user from rounds of clickable concepts before anything is built or restyled.
- Paid model runs (the classification, the maths fallback) go ahead within the maintainer's budget once everything
  they depend on is checked, always through the Batch API, never repeated (`docs/classification.md`).
- `courses/<course>/review.json` is written by the review page while you work: never stash, reset or commit it.
- The site is not public yet: no migrations or compatibility code. Printed papers must suit prelims: nothing says
  "practice", and the exam body is Qualifications Scotland.
- `.env` holds the Anthropic API key: never print or commit it.
