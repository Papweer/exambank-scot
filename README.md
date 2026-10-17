# SQA question bank

Past-paper questions from SQA exams, converted from the original PDFs into editable questions (text, maths and
drawings placed as the paper prints them) with their marking schemes, classified, and served by a static website to
browse, practise and build papers from. Higher Physics is in: every question from 2007 to 2026 (old Higher, Revised
Higher, CfE Higher and the current Higher). More subjects come next (`docs/adding_a_course.md`; what each SQA subject
needs of the site: `docs/subjects.md`).

## Quick start

```
python -m venv .venv && .venv/bin/pip install pymupdf fonttools numpy pytest   # the pipeline (pyflakes, vulture: lint)
npm install && npx playwright install firefox chromium   # MathJax, MathLive and the browsers (pinned)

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
  reports/              the course reports; course_reports.json what they say part by part
  review.json           the maintainer's verdicts from the review page
  *_overrides.json, glyph_names.json, maths_*.json, testset.json     fixes by hand, named glyphs and formulas, the test set
  cache/, review/       made again by the tools (words, the converter's caches, reports, development export)
shared/               what serves every course: classification/ (the fields, the families' kinds of task), mathjax/
                      (MathJax tuned to MathType), font_sources/ (sqa-font's extra sources), booklet_reference/ (the
                      2025 National 5 papers the generated papers copy)
tools/                the pipeline (Python, with the venv) and its development pages (devsite/: the review page)
site/                 the website: js/ (the app; core/ the rendering core), css/, page.html, data/ (the dataset),
                      fonts/ (sqa-font); build.py, serve.py, publish.py
tests/                the website's browser tests; the layout model's twins against each other
docs/                 how it all works (below)
```

## The pipeline

```
.venv/bin/python tools/words.py && .venv/bin/python tools/questions.py     # 1-2 words, questions' regions
.venv/bin/python tools/marking.py && .venv/bin/python tools/parts.py       # 3-4 schemes, parts
.venv/bin/python tools/convert.py --all --stage all       # 5 the converter, every question (a few minutes)
.venv/bin/python tools/classify.py run --papers P         # the labels, by a model (paid: only with the go-ahead), then merge
.venv/bin/python tools/check.py                           # the classification's consistency
.venv/bin/python tools/export_site.py                     # 6 the site's dataset
.venv/bin/python tools/serve.py                           # the review page: http://127.0.0.1:8770/tools/devsite/review.html
.venv/bin/python tools/sqa_font.py                        # sqa-font and its metrics (only when its sources change)
```

Steps 1-4 are needed only when papers are added. The converter's options (`--sample`, `--testset`, `--failed`, ids,
`--stage`), its checks, the comparison and the review page: `docs/converter.md`.

## Tests

```
.venv/bin/python -m pytest tools/tests      # converter units, seconds (--slow adds the whole test set)
npm run test:layout                         # the JavaScript layout model against the Python one, under a second
npm test                                    # the website (its build), about 20 s
npm run test:editor                         # the whole question editor, a few minutes
.venv/bin/python tools/regress.py save|diff NAME --sample    # a converter change before and after
```

## Docs

- `docs/data_format.md`: the question format, the rules it serves, the site's dataset, what the browser keeps.
- `docs/converter.md`: the converter's stages, checks, comparison, review page, running and checking it; what is known
  about the PDFs.
- `docs/classification.md`: the labels, their definitions, the model pass, its checks and review.
- `docs/site.md`: the website: building, serving, addresses, how it is put together, hosting, what is not built yet.
- `docs/website_design.md`: each page as its design rounds decided.
- `docs/editor.md`: the question editor as built, and its design rounds' picks.
- `docs/adding_a_course.md`: a new subject, step by step, and where its papers are.
- `docs/subjects.md`: every SQA subject's exams, what the site must handle for them and what to build.
- `docs/known_issues.md`: what is wrong and left for later.

## Working on it

- Questions must look as printed and an edit must change nothing else; formulas are LaTeX drawn by MathJax, never
  the printed glyphs; the printed layout is kept, structure added around it.
- Converter fixes are general rules about the documents, never code for one question; a refactor's output must be
  identical (`tools/regress.py`).
- Page designs are decided by the user from rounds of clickable concepts before anything is built or restyled.
- Paid model runs (the classification, the maths fallback) only with the maintainer's go-ahead and a token estimate.
- The site is not public yet: no migrations or compatibility code. Printed papers must suit prelims: nothing says
  "practice", and the exam body is Qualifications Scotland.
- `.env` holds the Anthropic API key: never print or commit it.
