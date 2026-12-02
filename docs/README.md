# ExamBank Scot: the docs

How the code works: the website, the question format, the converter that makes the questions from the SQA's PDFs, the
courses' labels, and the fonts.

**The public repository leaves out** the exam papers and everything made from them: every PDF, `site/data/` (the
questions), `site/fonts/` and `shared/fonts/` (traced from the papers), each course's `papers/`, `reports/`,
`reference/` and `index/`, its course reports, item statistics and models, and the review verdicts. So in a public
clone the site can't be built, the converter can't run, and the tests that need those files skip, saying which.

## The files

| File | What it covers |
|---|---|
| [format.md](format.md) | The question format, the development export, the site's dataset, the bank format the browser keeps |
| [fonts.md](fonts.md) | sqa-font, sqa-code and sqa-serif: sources, tracing, building, checking |
| [site/overview.md](site/overview.md) | The website: running, building, routing, how the scripts fit together, data loading, storage, hosting, takedowns, tests |
| [site/pages.md](site/pages.md) | Each page: the bar, picker, settings, start pages, Browse, a question's page, Practice, the paper builder, booklets, covers, My library |
| [site/editor.md](site/editor.md) | The question editor |
| [site/rendering.md](site/rendering.md) | The rendering core the site and the converter share |
| [converter/overview.md](converter/overview.md) | The converter: inputs, outputs, stages, commands, the review page, code conventions |
| [converter/run_and_tools.md](converter/run_and_tools.md) | The command line, workers, caches and stamps, the reports database, the tools, diagnosing a failure, tests |
| [converter/1_reading.md](converter/1_reading.md) | Stage 1: the raw trace, fonts, naming glyphs, the page model, rows, lines, rule lines, document measures |
| [converter/2_index.md](converter/2_index.md) | Stage 2: the index: questions, the scheme, part labels, marks, sheets, credits, overrides |
| [converter/3_structure.md](converter/3_structure.md) | Stage 3: the claim order, tables, answer space, text sections and runs, figures, option letters |
| [converter/4_formulas.md](converter/4_formulas.md) | Stage 4: the formula reader, LaTeX, equation styles, MathJax's tuning, the maths check |
| [converter/5_assembly.md](converter/5_assembly.md) | Stage 5: frames, patches, options, re-setting, the question and work files, the site export |
| [converter/6_checks.md](converter/6_checks.md) | Stage 6: the checks, the comparison, the review list and page, verdicts |
| [courses/subjects.md](courses/subjects.md) | Which questions and courses the site leaves out |
| [courses/adding_a_course.md](courses/adding_a_course.md) | A course's files and `course.json`, and the steps from PDFs to the site |
| [courses/classification.md](courses/classification.md) | The labels: fields, definitions, reports and statistics, the model pass, checks, fixes by hand |
| [known-issues/](known-issues/README.md) | What is known to be wrong, a file for each area |

## From a symptom to the file

| What looks wrong | Decided in |
|---|---|
| A question cut in the wrong place, a part missing, wrong marks or labels | [converter/2_index.md](converter/2_index.md) |
| A wrong or missing character, "�", a header or footer taken as content (or the reverse) | [converter/1_reading.md](converter/1_reading.md) |
| Lost or doubled items, a table or figure split wrongly, wrong line breaks, spacing or tracking | [converter/3_structure.md](converter/3_structure.md) |
| A formula misread, or drawn unlike its print | [converter/4_formulas.md](converter/4_formulas.md) |
| Something placed off its print, re-set text over its room, a scheme row's columns, options not boxed | [converter/5_assembly.md](converter/5_assembly.md) |
| Topic, kind, routine or challenging wrong | [courses/classification.md](courses/classification.md#review-and-fixes-by-hand) |
| The data is right but the page draws it wrongly | [site/rendering.md](site/rendering.md) |
| A flag on the review page | [converter/6_checks.md](converter/6_checks.md) |

## Rules the code keeps

- **Questions look as printed.** Structure is added round the printed content, which is never re-flowed. Formulas are
  LaTeX drawn by MathJax tuned to MathType.
- **No code for one question.** A converter rule is about the documents (faces, layouts, editors). A one-off of one
  paper goes in its course's `patches.json` ([converter/5_assembly.md](converter/5_assembly.md#patches)).
- **Saved data keeps working.** A change to what a browser keeps, a file or an address reads the old form, or says what
  it dropped.
- **The classification is the only model run**, through the Batch API with the key from `.env` (git ignores it). The
  conversion uses no model: a formula the rules cannot read is flagged.
- **Part trees are guarded.** Part labels key the paid labels, so `cli.ts index` writes no changed part tree without
  `--accept-parts`.
- **Every per-item setting the converter stores is kept through the editor's edits.** A formula's own settings, tracking
  and `kern: 0` are hidden data; the rest can be changed in the editor.
- **The site holds nothing of the papers' fonts** ([fonts.md](fonts.md)); `npm test` fails where the build or the
  dataset names one.
- **One course per heavy call**: a worker keeps every course's documents it has seen.
