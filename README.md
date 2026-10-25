# ExamBank Scot

Past-paper questions from SQA exams, converted from the original PDFs into editable questions (text, maths and
drawings placed as the paper prints them) with their marking schemes, classified, and served by a static website to
browse, practise and build papers from. Sixteen courses are in: Physics (National 5 2014-2026; Higher and Advanced
Higher 2007-2026: old, Revised, CfE and current), Advanced Higher Mathematics (2007-2026), Chemistry (National 5
2014-2026; Higher and Advanced Higher 2007-2026), and from 2014-2016 to 2026 Computing Science, Graphic Communication
and Design and Manufacture at National 5, Higher and Advanced Higher (AH Design and Manufacture from 2022). The
conversion, from the PDFs to the site's dataset, is in TypeScript (`pipeline/`, `docs/converter.md`); it replaced a
Python converter in 2026 (`docs/typescript_rewrite.md`, the record). Adding a course: `docs/adding_a_course.md`; what
each SQA subject needs of the site: `docs/subjects.md`.

## Quick start

```
npm install && npx playwright install chromium firefox   # MathJax, MathLive, mupdf, the QR code maker, Wrangler, browsers (pinned)
python -m venv .venv && .venv/bin/pip install pymupdf fonttools brotli numpy pytest   # the Python that stays: classification, fonts, the site build

.venv/bin/python site/build.py      # the website, into site/build/ (about a minute)
python3 site/serve.py               # http://localhost:8100 (a tablet on the same network: this computer's address)
npm test                            # the website in headless Firefox, about 20 s
```

## Layout

```
courses/<course>/     everything one course owns:
  papers/               its question papers and marking instructions, a folder per series
  course.json           what the course is: name, level, family, series, multiple-choice letters, sheets, exam…
  index/                one file per paper: its questions, parts, regions, marks, sheets and credits (`cli.ts index`)
  classification/       a file per paper: every question's parts, marks and labels; runs.json the model's answers
  taxonomy.md           its classification vocabulary (units, topics, relationships, routine, challenging)
  relationships.json    each relationship as its sheet prints it
  reports/              the course reports; prose.json the older ones read by hand, intended.json what they meant
  course_reports.json   what the part-by-part reports say of each part (tools/reports.py)
  review.json           the maintainer's verdicts from the review page (written by it while you work)
  *_overrides.json, corrections.json, outlines.json, testset.json     fixes and readings by hand, the test set
  maths_model.json, maths_hand.json     the Python converter's formula readings (paid, by hand), set aside: never read
  pipeline/             made by the pipeline: reports.sqlite, export/ (the development export), cache/, snapshots/
shared/               what serves every course: vocabulary.json (the face table, phrases, fonts the run checks),
                      glyph_keys.json (glyphs named by hand), chars.json, classification/ (the fields, the families'
                      kinds of task), mathjax/ (MathJax tuned to MathType), fonts/traced/ and font_sources/ (sqa-font's
                      sources), booklet_reference/ (the 2025 National 5 papers the generated papers copy)
pipeline/             the TypeScript pipeline: reading, the index, structure, formulas, assembly, re-setting, writers,
                      checks, the comparison, the run, tools (docs/converter.md)
tools/                the Python: classification, course reports, item statistics, answer spaces, fonts; the MathJax
                      fits (fit-mathjax.ts, fit-fences.ts); devsite/ the review page
site/                 the website: js/ (the app; core/ the rendering core), css/, page.html, data/ (the dataset),
                      fonts/ (sqa-font, sqa-code, sqa-serif); build.py, serve.py, publish.py and wrangler.jsonc (Cloudflare Workers),
                      hide.py and hidden.json (what is taken off the site at its owners' request)
tests/                the website's and the editor's browser tests, the core's layout cases
docs/                 how it all works (below)
```

## The pipeline

```
node pipeline/run/cli.ts trace --course C                # the PDFs into the raw cache (once per new paper)
node pipeline/run/cli.ts index --course C [--check]      # each paper's index file; a part tree change needs --accept-parts
node pipeline/run/cli.ts convert --course C [ids…]       # every question converted and checked (--failed, --sample)
node pipeline/run/cli.ts compare --course C [ids…]       # each question drawn by the site's core and compared with its print
node pipeline/run/cli.ts serve                           # the review page: http://127.0.0.1:8770/tools/devsite/review.html
node pipeline/run/cli.ts export-site --course C          # the site's dataset, site/data/<course>/, from the export
node pipeline/tools/explain.ts …                         # why a rule decided what it did (glyphs, rows, objects, formulas)
.venv/bin/python tools/reports.py --show                 # the course reports read part by part
.venv/bin/python tools/itemstats.py                      # the schemes' item statistics, part by part
.venv/bin/python tools/answer_space.py                   # a booklet course's answer spaces, from its answer booklets
.venv/bin/python tools/classify.py run --papers P        # the labels, by a model (paid: a batch), then merge
.venv/bin/python tools/classify.py challenging           # the labels against what the reports say of each part
.venv/bin/python tools/check.py                          # the classification's consistency
.venv/bin/python tools/sqa_font.py                       # sqa-font and its metrics (new papers: kerning)
.venv/bin/python tools/trace_font.py                     # the traced fonts sqa-font is built from (rarely: docs/fonts.md)
```

One course per call; `--all-courses` runs every course. Options, checks, the comparison and the review page:
`docs/converter.md`. The classification is the only paid request, through the Message Batches API
(`tools/batches.py`).

## Tests

```
npm run check                                # the pipeline type-checked
npm run test:pipeline                        # the pipeline's unit tests, about 15 s (test:slow: the slow ones)
npm test                                     # the core, the website (its build, served from its own copy) and the
                                             # fonts check (no font of the papers' named on the site), about 25 s
npm run test:editor                          # the whole question editor, a few minutes
.venv/bin/python -m pytest tools/tests       # sqa-font, sqa-code and sqa-serif as built
node pipeline/tools/regress.ts save NAME --course C     # before a change; `diff NAME` after, by value
```

## Docs

- `docs/converter.md`: the TypeScript pipeline: its stages, commands, outputs, checks and comparison, and how to check
  a change.
- `docs/data_format.md`: the question format, the rules it serves, the site's dataset, what the browser keeps.
- `docs/schemes.md`: marking schemes drawn as printed.
- `docs/classification.md`: the labels, their definitions, the model pass, its checks and review.
- `docs/site.md`: the website: building, serving, addresses, how it is put together, hosting, going live step by
  step, what is not built yet.
- `docs/website_design.md`: each page as its design rounds decided.
- `docs/editor.md`: the question editor as built, and its design rounds' picks.
- `docs/adding_a_course.md`: a new subject, step by step, with each step's checks and pitfalls.
- `docs/subjects.md`: every SQA subject's exams, what the site must handle for them and what to build.
- `docs/fonts.md`: sqa-font, sqa-code and sqa-serif: traced from the designs the papers print, built, checked.
- `docs/known_issues.md`: what is wrong and left for later.
- `docs/typescript_rewrite.md`: the rewrite's plan and decisions (done, 2026-10-25), with the detailed design, task by
  task, in `docs/rewrite/design/`: the record.

## Working on it

- Questions must look as printed and an edit must change nothing else; formulas are LaTeX drawn by MathJax; the
  printed layout is kept, structure added around it.
- Converter fixes are general rules about the documents, never code for one question; find a varying measure's cause
  in the raw data before fitting a value to it (`CLAUDE.md`).
- The classification is the only paid model run: once per question, checked first, always through the Batch API; a
  batch run waits for the maintainer, a few changed parts are labelled by hand (`docs/classification.md`).
- `courses/<course>/review.json` is written by the review page while you work: never stash, reset or check it out;
  commit it on its own.
- The site is not public yet: no migrations or compatibility code.
- `.env` holds the Anthropic API key: never print or commit it.
