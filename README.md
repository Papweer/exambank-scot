# ExamBank Scot

ExamBank Scot turns Qualifications Scotland (formerly SQA) past-paper PDFs into editable questions, pairs them with
their marking instructions, tags them by topic and question type, and serves them as a static site where students and
teachers can browse, practise, assemble papers, and edit their own copies. The converter preserves the printed layout:
text, formulas, and drawings stay where the exam paper puts them.

The bank covers 69 courses across the sciences, maths, technologies, social subjects, business, and food and textiles
([excluded questions](docs/courses/subjects.md)). The PDF converter is TypeScript (`pipeline/`), while classification,
font tooling, and the site build are Python (`tools/`, `site/`).

This repository is mainly a public code archive and a place to report issues, though pull requests are welcome if you
spot something to fix. Qualifications Scotland's exam PDFs and course reports, anything extracted from them (paper
indexes, report statistics, and answer spaces), the fonts traced from the papers, generated site data (`site/data/`),
and working files such as the model's raw answers are excluded from the public copy. See
[docs/README.md](docs/README.md) for how everything fits together.

## Quick start

```
npm install && npx playwright install chromium firefox
python -m venv .venv && .venv/bin/pip install -r requirements.txt

.venv/bin/python site/build.py      # build the website from site/data/ into site/build/
python3 site/serve.py               # serve locally on http://localhost:8100
```

Node 26 runs the TypeScript files directly using type stripping, with no separate build step. Because `site/data/` and
`site/fonts/` are not included in this public repository, building the full site requires your own exported dataset
and the fonts `tools/sqa_font.py` builds from the papers.

## Layout

```
courses/    per-course metadata, classification labels, and manual overrides (PDFs, reports, and indexes excluded)
shared/     glyph/character mappings, MathJax config, and classification schemas (font files excluded)
pipeline/   TypeScript PDF-to-question converter and layout comparison tools
tools/      Python scripts for classification, course reports, item stats, answer spaces, fonts, and the review UI
site/       static website source, shared rendering core (js/core/), and build/deploy scripts (fonts and data excluded)
tests/      browser tests for the site and question editor, plus layout regression cases
docs/       architecture, converter internals, and workflow documentation
```

## The pipeline

Whenever a new year's papers are released or a course is added, the TypeScript pipeline (`pipeline/`) traces the PDFs,
indexes papers, converts questions, compares the rendered output against the originals, and exports the site dataset.
The Python scripts in `tools/` handle topic classification, item statistics, course reports, and custom fonts.

Running the converter requires the original exam PDFs (omitted from this repository) along with local copies of several
exam-paper fonts. See [docs/courses/adding_a_course.md](docs/courses/adding_a_course.md),
[docs/converter/run_and_tools.md](docs/converter/run_and_tools.md), and
[docs/courses/classification.md](docs/courses/classification.md) for the full command reference and prerequisites.

## Tests

```
npm run check               # type-check the TypeScript pipeline
npm run test:pipeline       # run the pipeline unit tests (~2 minutes)
npm test                    # run the website core, build, and browser tests
```

The browser tests require a built site (`site/build.py`) and run in Firefox by default (set `BROWSER=chromium` to use
Chromium instead).

## Docs

[docs/README.md](docs/README.md) indexes the documentation, and [docs/known-issues/](docs/known-issues/README.md)
lists known bugs and limitations.

## Licence

Copyright (C) 2026 Ruslan Tylychko.

- **Code and original assets:** GNU Affero General Public License, version 3 or later ([LICENSE](LICENSE)).
- **Question labels** (`courses/*/classification/`: topics, question kinds, and other metadata): Creative Commons
  Attribution 4.0 ([LICENSE-DATA](LICENSE-DATA)). Please credit "ExamBank Scot" when you reuse them.
- **Third-party and exam board material:** The exam papers, marking instructions, course reports, and specifications
  belong to Qualifications Scotland and other rights holders. Neither licence above covers those files or anything
  quoted or derived from them, such as the course topic lists in `taxonomy.md`. Bundled packages and fonts keep their
  own licences ([site/licences/](site/licences/) and their respective packages).
