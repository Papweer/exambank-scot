# ExamBank Scot

Past-paper questions from Qualifications Scotland's (formerly the SQA's) exams, converted from the original PDFs into
editable questions (text, formulas and drawings placed as the paper prints them) with their marking schemes, labelled
by topic and kind, and served by a static website where students and teachers browse, practise, build papers and edit
their own copies.

All 69 courses are in the bank, in the sciences, mathematics, the technologies, the social subjects, business and
food and textiles
([docs/courses/subjects.md](docs/courses/subjects.md#the-courses-in-the-bank) has them and their years). The converter is TypeScript (`pipeline/`); the
classification, the fonts and the site's build are Python (`tools/`, `site/`). How it all works: [docs/README.md](docs/README.md).

## Quick start

```
npm install && npx playwright install chromium firefox     # MathJax, MathLive, mupdf, the QR code maker, pdf-lib, Wrangler, test browsers (pinned)
python -m venv .venv && .venv/bin/pip install -r requirements.txt

.venv/bin/python site/build.py      # the website, from site/data/ into site/build/
python3 site/serve.py               # http://localhost:8100 (a tablet on the same network: this computer's address)
npm test                            # the core, the website and the fonts check, in Firefox (BROWSER=chromium for Chromium)
```

Node 26 runs the TypeScript directly (type stripping, no build step). Tracing the fonts also needs `potrace` and
`cabextract` ([docs/fonts.md](docs/fonts.md#tracing)). Converting a course with formulas, and the review server, need
installed copies of a few of the papers' fonts at the versions `shared/vocabulary.json` hashes
([docs/converter/1_reading.md](docs/converter/1_reading.md#installed-fonts-the-run-checks)). The converter's outputs
(`courses/<course>/pipeline/`) are not in git: a fresh checkout converts a course before comparing or exporting it.

## Layout

```
courses/<course>/     everything one course owns (docs/courses/adding_a_course.md, "What a course owns"):
  papers/               its question papers, marking instructions, supplementary sheets and answer booklets, a folder per series
  course.json           what the course is: name, level, family, series, multiple-choice letters, sheets, exam
  index/                one file per paper: questions, regions, parts, marks, scheme rows, sheets, credits (cli.ts index)
  classification/       a file per paper of facts and labels; runs.json, the model's answers; identical.json
  taxonomy.md           its classification vocabulary; relationships.json, each relationship as its sheet prints it
  reports/              the course reports (prose.json, intended.json: what was read from them by hand)
  course_reports.json, item_stats.json      the reports and the schemes' item statistics, part by part
  *_overrides.json, patches.json, outlines.json   hand fixes and readings
  review.json           the review page's verdicts (written by the review server while someone reviews)
  pipeline/             made by the converter, not in git: reports.sqlite, export/ (the development export), cache/, snapshots/
shared/               what serves every course: vocabulary.json (the face table, phrases, the fonts the run checks),
                      glyph_keys.json, chars.json, classification/ (the fields, the families' kinds of task),
                      mathjax/ (MathJax tuned to MathType), fonts/ (the traced fonts, sqa-font's sources),
                      font_sources/ (reference PDFs), booklet_reference/ (the 2025 National 5 booklets built papers copy)
pipeline/             the converter: pdf/, text/, measures/ (reading), index/, structure/, maths/, look/, assemble/, reset/,
                      render/, checks/, compare/, run/ (the command line and the pool), tools/, test/
tools/                the Python: classification, course reports, item statistics, answer spaces, fonts; the MathJax
                      fits (fit-mathjax.ts, fit-fences.ts); devsite/ (the review page)
site/                 the website: js/ (the app; core/ the rendering core the converter shares), css/, page.html,
                      data/ (the dataset, in git), fonts/ (sqa-font, sqa-scheme, sqa-code, sqa-serif); build.py, serve.py,
                      publish.py and wrangler.jsonc (Cloudflare Workers), hide.py and hidden.json (made once something is hidden)
tests/                the website's and the editor's browser tests, the core's layout cases (layout_golden.json)
docs/                 how it all works (docs/README.md)
cache/                made again, not in git: the pipeline's shared caches, the font builder's harvests and sources
```

## The pipeline

One course per call (`--all-courses` runs every course; keep it to light commands such as `index --check`). The steps
in order, with each step's checks: [docs/courses/adding_a_course.md](docs/courses/adding_a_course.md).

```
node pipeline/run/cli.ts trace --course C                # the PDFs into the raw cache (optional: any stage traces on first use)
node pipeline/run/cli.ts index --course C [--check]      # each paper's index file; a part tree change needs --accept-parts
node pipeline/run/cli.ts convert --course C [ids…]       # every question converted and checked (--failed, --sample)
node pipeline/run/cli.ts compare --course C [ids…]       # each question drawn by the site's core and compared with its print
node pipeline/run/cli.ts serve                           # the review page: http://127.0.0.1:8770/
node pipeline/run/cli.ts export-site --course C          # the site's dataset, site/data/<course>/
node pipeline/tools/explain.ts --course C ID [glyphs | rows | claims | reset | why SELECTOR]   # what was read, which rule decided

COURSE=C .venv/bin/python tools/classify.py run --papers P   # the labels by a model: paid, a batch, needs approval first
COURSE=C .venv/bin/python tools/classify.py merge             # the answers into the classification files
COURSE=C .venv/bin/python tools/classify.py challenging       # the labels against the statistics and the course reports
COURSE=C .venv/bin/python tools/check.py                      # the classification files' consistency
COURSE=C .venv/bin/python tools/reports.py --show             # the course reports read part by part
COURSE=C .venv/bin/python tools/itemstats.py                  # the schemes' item statistics
COURSE=C .venv/bin/python tools/answer_space.py               # a booklet course's answer spaces
.venv/bin/python tools/sqa_font.py                            # sqa-font, sqa-scheme, sqa-code, sqa-serif and their metrics
.venv/bin/python tools/trace_font.py                          # the traced fonts they are built from (rarely)
```

The Python tools take the course from `COURSE`, required (no default). Every command and option:
[docs/converter/run_and_tools.md](docs/converter/run_and_tools.md) and
[docs/courses/classification.md](docs/courses/classification.md).

## Tests

```
npm run check                                     # the pipeline type-checked
npm run test:pipeline                             # the pipeline's unit tests, about two minutes
npm run test:slow                                 # the slow checks: determinism (N5 D&M with one worker and four; writes its export), the
                                                  # seeded faults, the multiple-choice keys and the review page
npm test                                          # the website's tests: the core, the build, the pages in a browser (not the pipeline's or
                                                  # the fonts', above and below)
node tests/run.mjs editor                         # the question editor's tests alone (any file's name, or words of a test's)
.venv/bin/python -m pytest tools/tests            # sqa-font, sqa-code and sqa-serif as built
node pipeline/tools/regress.ts save NAME --course C --questions         # before a change (--pages --measures for reading); `diff NAME --course C` after
```

The browser tests need a build (`site/build.py`) and run in Firefox by default; `BROWSER=chromium` runs them in
Chromium. How to check a converter change, before and after: [docs/converter/overview.md](docs/converter/overview.md#checking-a-change).

## Docs

[docs/README.md](docs/README.md) is the map: where to start for fixing the site, fixing a conversion, adding a subject
or releasing the site, and what each file covers. [docs/glossary.md](docs/glossary.md) defines the project's terms, and
[docs/known-issues/](docs/known-issues/README.md) lists what is known to be wrong.

## The public copy

This repository holds the SQA's papers, reports and specifications and the data made from them, so it stays private.
The public repository is made from it by `tools/public_copy.sh <new folder>`: a fresh clone of `main` with every path
`tools/public_exclude.txt` names taken out of the whole history (the SQA's files, generated data such as `site/data/`
and the paper indexes, and working notes), then checked. It never pushes: read its report, then push the copy.

## Working rules

The full list, with reasons: [docs/README.md](docs/README.md#working-rules).

- Questions must look as printed, and an edit must change nothing else. The printed layout is kept and structure
  added round it; formulas are LaTeX drawn by MathJax.
- Converter fixes are general rules about the documents, never code for one question. Find a varying measure's cause
  in the raw data before fitting a value to it; a per-document value only for a real per-document setting, named.
- The classification is the only paid model run: once per question, every request through the Batch API, and a batch
  run needs approval first. The conversion uses no model.
- `courses/<course>/review.json` is written by the review page while someone reviews: never stash, reset or check it
  out, and commit it on its own.
- The site is live (since 2026-11-13): a change to what a browser keeps (practice, saved papers, questions) or to a
  file or address it opens reads the old form, or says what it dropped.
- `.env` holds the Anthropic API key: never print or commit it.

## Licence

Copyright (C) 2026 Ruslan Tylychko.

- **The code, and everything else made here:** the GNU Affero General Public License, version 3 or later
  ([LICENSE](LICENSE)).
- **The labels** (`courses/*/classification/`: each question's topics, kinds and other labels): Creative Commons
  Attribution 4.0 ([LICENSE-DATA](LICENSE-DATA)). Credit "ExamBank Scot" when you use them.
- **Not ours to license:** the exam papers, marking instructions, reports and specifications belong to Qualifications
  Scotland and other rights holders, and neither licence covers them or what is quoted or derived from them, such as
  the courses' topic lists in `taxonomy.md`. Packages and fonts from elsewhere keep their own licences
  ([site/licences/](site/licences/) and their packages).
