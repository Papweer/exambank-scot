# ExamBank Scot documentation

These docs explain how ExamBank Scot works. They cover the website, the question format, the converter that turns SQA PDFs into questions, course classification, and custom fonts.

The public repository omits the exam papers and all files generated from them. Specifically, it excludes all PDFs, `site/data/`, `site/fonts/`, `shared/fonts/`, each course's `papers/`, `reports/`, `reference/`, and `index/` directories, course reports, item statistics, model outputs, and review verdicts. In a public clone, you cannot build the site or run the converter, and tests that require those files skip with a message naming what is missing.

## Documentation files

| File | Contents |
|---|---|
| [format.md](format.md) | Defines the question format, the development export, the site dataset, and the browser bank format. |
| [fonts.md](fonts.md) | Explains how `sqa-font`, `sqa-code`, and `sqa-serif` are sourced, traced, built, and checked. |
| [site/overview.md](site/overview.md) | Covers running, building, hosting, and testing the website, along with routing, script layout, data loading, storage, and takedowns. |
| [site/pages.md](site/pages.md) | Documents each page and interface component, including the navigation bar, picker, settings, start pages, Browse, question pages, Practice, the paper builder, booklets, covers, and My library. |
| [site/editor.md](site/editor.md) | Covers the question editor. |
| [site/rendering.md](site/rendering.md) | Explains the rendering core shared by the website and the converter. |
| [converter/overview.md](converter/overview.md) | Introduces the converter's inputs, outputs, stages, commands, review page, and code conventions. |
| [converter/run_and_tools.md](converter/run_and_tools.md) | Details the command-line interface, workers, caches, stamps, the reports database, helper tools, failure diagnosis, and tests. |
| [converter/1_reading.md](converter/1_reading.md) | Covers Stage 1, which handles raw traces, fonts, glyph naming, the page model, rows, lines, rule lines, and document measures. |
| [converter/2_index.md](converter/2_index.md) | Covers Stage 2, which builds the index of questions, marking schemes, part labels, marks, sheets, credits, and overrides. |
| [converter/3_structure.md](converter/3_structure.md) | Covers Stage 3, which resolves claim order, tables, answer spaces, text sections and runs, figures, and option letters. |
| [converter/4_formulas.md](converter/4_formulas.md) | Covers Stage 4, which reads formulas into LaTeX, applies equation styles, tunes MathJax, and runs maths checks. |
| [converter/5_assembly.md](converter/5_assembly.md) | Covers Stage 5, which handles frames, patches, options, text re-setting, question and work files, and the site export. |
| [converter/6_checks.md](converter/6_checks.md) | Covers Stage 6, which runs automated checks, comparisons, the review list and page, and verdicts. |
| [courses/subjects.md](courses/subjects.md) | Lists which questions and courses the site excludes. |
| [courses/adding_a_course.md](courses/adding_a_course.md) | Explains a course's file layout, `course.json`, and the steps from raw PDFs to the published site. |
| [courses/classification.md](courses/classification.md) | Documents question labels, including fields, definitions, reports and statistics, the model pass, checks, and manual fixes. |
| [known-issues/README.md](known-issues/README.md) | Indexes known issues by area. |

## Troubleshooting by symptom

| Symptom | Where to look |
|---|---|
| A question is split in the wrong place, a part is missing, or marks and labels are wrong. | [converter/2_index.md](converter/2_index.md) |
| A character is wrong, missing, or rendered as ``, or a header or footer is confused with body content. | [converter/1_reading.md](converter/1_reading.md) |
| Items are lost or duplicated, a table or figure is split incorrectly, or line breaks, spacing, and tracking are wrong. | [converter/3_structure.md](converter/3_structure.md) |
| A formula is misread or renders differently from the printed paper. | [converter/4_formulas.md](converter/4_formulas.md) |
| An element is misaligned relative to the print, re-set text overflows its space, marking scheme columns are wrong, or options are not boxed. | [converter/5_assembly.md](converter/5_assembly.md) |
| A question's topic, kind, routine, or challenging classification is wrong. | [courses/classification.md](courses/classification.md#review-and-fixes-by-hand) |
| The underlying data is correct, but the page renders it incorrectly. | [site/rendering.md](site/rendering.md) |
| An item is flagged on the review page. | [converter/6_checks.md](converter/6_checks.md) |

## Core rules

- Questions match the printed exam papers. The converter wraps structure around the original content without re-flowing text, and MathJax renders formulas from LaTeX using settings tuned to match MathType.
- Converter code targets general document patterns such as typefaces, layouts, and editor conventions rather than single questions. Fixes for individual papers belong in that course's `patches.json` ([converter/5_assembly.md](converter/5_assembly.md#patches)).
- Saved data stays backward-compatible. When you change browser storage formats, file schemas, or URLs, the code must continue to read older formats or report what it dropped.
- Only question classification runs an AI model, using the Batch API with a key read from the git-ignored `.env` file. The converter uses no models and flags any formula that its rules cannot parse.
- Part trees are protected because paid labels are keyed by part label. Running `cli.ts index` will not write a changed part tree unless you pass `--accept-parts`.
- The question editor preserves every per-item setting stored by the converter. Formula settings, tracking, and `kern: 0` remain hidden data, while all other settings can be edited.
- The website never includes fonts traced from the exam papers ([fonts.md](fonts.md)), and `npm test` fails if the build or dataset references one.
- Run heavy operations on one course per call, because a worker retains the documents for every course it processes.
