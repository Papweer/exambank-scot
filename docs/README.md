# ExamBank Scot: the docs

How the project works as it is now: the website, the question format, the converter that makes the questions from the
SQA's PDFs, the courses and their labels, and the fonts. Start with the task you have below; the table after it says
what each file covers, and [glossary.md](glossary.md) defines the project's terms.

Contents:

- [Where to start](#where-to-start)
- [The files](#the-files)
- [From a symptom to the file](#from-a-symptom-to-the-file)
- [Working rules](#working-rules)
- [Keeping the docs](#keeping-the-docs)

## Where to start

**Fixing something on the site.**

1. [site/overview.md](site/overview.md): running and building the site, its addresses, how its scripts fit
   together, how data loads and what the browser keeps.
2. The page's own section in [site/pages.md](site/pages.md), or [site/editor.md](site/editor.md) for the question
   editor.
3. Where a question or scheme is drawn wrongly from data that is right: [site/rendering.md](site/rendering.md), the
   core the converter shares. Where the data is wrong: [From a symptom to the file](#from-a-symptom-to-the-file).
4. The tests: `npm test` and `npm run test:editor` ([site/overview.md](site/overview.md#tests)).

**Fixing a conversion.**

1. [converter/overview.md](converter/overview.md): what the converter does, the commands in order, and
   [Checking a change](converter/overview.md#checking-a-change), the before-and-after routine every change follows.
2. Find the stage that decided it ([below](#from-a-symptom-to-the-file)); `node pipeline/tools/explain.ts` shows what
   each stage read and which rule decided ([converter/run_and_tools.md](converter/run_and_tools.md#explain)).
3. The review page and how a flag is cleared: [converter/6_checks.md](converter/6_checks.md#how-a-flag-is-cleared).
   A run that fails rather than flags: [Diagnosing a failure](converter/run_and_tools.md#diagnosing-a-failure).

**Adding a subject.**

1. [courses/subjects.md](courses/subjects.md): which courses the site takes, and what a new subject needs that the
   site does not do yet.
2. [courses/adding_a_course.md](courses/adding_a_course.md): the steps from the PDFs to the site, each with its checks
   and pitfalls.
3. [courses/classification.md](courses/classification.md) for the labels (the only paid step), and
   [fonts.md](fonts.md#after-a-rebuild) when the new papers change sqa-font.

**Releasing the site.**

1. [site/overview.md](site/overview.md#going-live): going live step by step (Cloudflare Workers, the domain, the
   contact address), then [Hosting](site/overview.md#hosting) for publishing again and rolling back.
2. The self-certification form for Qualifications Scotland, sent when the site is published, and the wording the site
   carries:
   [courses/subjects.md](courses/subjects.md#permission) and
   [site/overview.md](site/overview.md#qualifications-scotlands-wording-and-credits).
3. Taking a question or picture down when its owner asks:
   [site/overview.md](site/overview.md#taking-something-down).
4. What is still wrong: [known_issues.md](known_issues.md), and every open item of the review and the plans in
   [../](../).

## The files

| File | What it covers |
|---|---|
| [README.md](README.md) | This map, and the working rules |
| [glossary.md](glossary.md) | Every project term, each with a link to where it is explained |
| [known_issues.md](known_issues.md) | What is known to be wrong or missing and left for later |
| [format.md](format.md) | The question format: files and ids, a question, pieces, objects, characters, marking schemes; the development export; the site's dataset; what the browser keeps (the bank format) |
| [site/overview.md](site/overview.md) | The website: running and building it, addresses and routing, how the code is put together, a course's profile, how data loads, browser storage, hosting, going live, the wording and credits, taking something down, tests, what is not built |
| [site/pages.md](site/pages.md) | Each page as built: the bar, course picker, settings and themes, the start page, Browse, a question's page, Practice and its results, the paper builder, booklets and marking instructions, covers, My library |
| [site/editor.md](site/editor.md) | The question editor: the way in and saving, picking and moving, adding, text, formulas, tables and options, parts, details, versions, drafts |
| [site/rendering.md](site/rendering.md) | The rendering core the site and the converter share: the layout model, metrics, pieces, formulas and the glyph sheet, MathJax's tuning, re-breaking, compaction, frames, marking schemes drawn as printed, scaling |
| [converter/overview.md](converter/overview.md) | The converter: what it does, goals and limits, inputs and outputs, the stages, the commands in order, checking a change, the review page, how its code is written |
| [converter/run_and_tools.md](converter/run_and_tools.md) | The command line and its options, workers and limits, the question context, caches and stamps, the reports database, the tools (explain, regress, census, verdicts, the development server, contact sheets), diagnosing a failure, tests |
| [converter/1_reading.md](converter/1_reading.md) | Stage 1: the raw trace, fonts and faces, naming glyphs, the readings, drawings and pictures, outline characters, the page model, replay, rows, lines, chunks, rule lines, document measures and furniture, the vocabulary |
| [converter/2_index.md](converter/2_index.md) | Stage 2: the index: questions and their regions, the scheme, part labels and trees, marks and facts, supplementary sheets, credits, overrides, the gate |
| [converter/3_structure.md](converter/3_structure.md) | Stage 3: structure: the claim order and ledger, merged parts, slots, tables, underlines, answer space, text sections and runs (tracking, kerning, spaces), figures, option letters |
| [converter/4_formulas.md](converter/4_formulas.md) | Stage 4: formulas: the reader, LaTeX, each formula's own settings, a document's equation style, MathJax and its tuning, the maths check, the fits |
| [converter/5_assembly.md](converter/5_assembly.md) | Stage 5: frames, answer space, scheme frames, corrections and text overrides, options, re-setting, the question and work files, figure files and originals, the site export |
| [converter/6_checks.md](converter/6_checks.md) | Stage 6: the checks and their codes, the comparison, the review list, the review page, verdicts and digests, how a flag is cleared |
| [courses/adding_a_course.md](courses/adding_a_course.md) | Adding a course step by step: what a course owns, `course.json`, the index, conversion, the classification, the export and the site |
| [courses/subjects.md](courses/subjects.md) | The SQA subjects: what the site leaves out, the courses in the bank, what other subjects need, the order of work, where the papers are, permission |
| [courses/classification.md](courses/classification.md) | The labels: the fields, the definitions, the course reports and item statistics, the model pass, the classification files, the checks, fixes by hand, cost |
| [fonts.md](fonts.md) | sqa-font, sqa-code and sqa-serif: why traced, the sources, tracing, building, signs at two widths, checking |

Also in `docs/`, and not about the code: `bugs-and-issues.md` (the maintainer's own list of site bugs, which the docs'
Known problems sections answer), the self-certification copyright forms and `signature.png`.

## From a symptom to the file

Where a wrong question on the site is decided, by what looks wrong:

| What looks wrong | Decided in |
|---|---|
| A question cut in the wrong place, a part missing, wrong marks or labels, a question's number not found | The index: [converter/2_index.md](converter/2_index.md) |
| A wrong or missing character, "�", a header or footer taken as content (or content taken as one) | Reading: [converter/1_reading.md](converter/1_reading.md) (naming, the readings, furniture) |
| Lost or doubled items, a table or figure split wrongly, text joined across a rule, wrong line breaks, spacing or tracking | Structure: [converter/3_structure.md](converter/3_structure.md) |
| A formula misread, drawn unlike its print, or text taken into a formula | Formulas: [converter/4_formulas.md](converter/4_formulas.md) |
| Something placed off its print, a re-set text over its room or set smaller, a scheme row's mark or columns, a figure's drawing, multiple-choice options not boxed | Assembly: [converter/5_assembly.md](converter/5_assembly.md) |
| Topic, kind, routine or challenging wrong | The classification file: [courses/classification.md](courses/classification.md#review-and-fixes-by-hand) |
| The data is right but the page draws it wrongly | The rendering core: [site/rendering.md](site/rendering.md) |
| A flag on the review page you do not understand | [converter/6_checks.md](converter/6_checks.md) |

## Working rules

The standing rules a change to the project keeps. Each file's Decisions section holds the decisions of its own area.

- **Questions look as printed, and an edit changes nothing else.** The printed layout is kept: structure (headers,
  rules, label slots) is added round the printed content, which is never re-flowed or rearranged to fit a design.
  Formulas are LaTeX drawn by MathJax tuned to MathType; only a course flagged `originals` (AH Mathematics) shows its
  printed originals, and only outside the editor.
- **General rules, never code for one question.** A converter rule is about the documents: their faces, layouts and
  editors. When a measure varies for no visible reason, find its cause in the raw data (glyphs, faces, spaces, ink)
  before fitting a value to it. A per-document value is used only for a real per-document setting, and its cause is
  named. A one-off of one paper with a visible problem goes in that course's `corrections.json` or
  `text_overrides.json`, pinned to its glyphs; patterns of the papers and weaknesses of the converter never do
  ([converter/5_assembly.md](converter/5_assembly.md#corrections-and-text-overrides)). The census
  ([converter/run_and_tools.md](converter/run_and_tools.md#the-census)) finds rules that fire in three questions or
  fewer.
- **Targets are floors.** Thresholds stay tight and are not loosened to clear flags. The checks clear only what they
  can vouch for, and every other side waits for a person's verdict.
- **`courses/<course>/review.json` is live.** The review server writes it while someone reviews: never stash, reset or
  check it out, and commit it on its own, never with code.
- **No compatibility code before launch.** The site is not public: formats, addresses and storage change everywhere at
  once, with no migrations and no reading of old data.
- **The classification is the only paid run.** Each question is classified once, every request through the Batch API,
  and a batch run waits for the maintainer's go-ahead. A few changed parts are labelled by hand; wrong labels are fixed
  by hand, never by running again. The conversion uses no model: a formula the rules cannot read is flagged.
  `courses/<course>/maths_model.json` (paid readings from an earlier converter) is read by nothing.
- **Part trees are guarded.** Part labels key the paid labels, so `cli.ts index` writes no changed part tree without
  `--accept-parts` ([converter/2_index.md](converter/2_index.md#the-command)).
- **Every per-item setting the converter stores must be changeable in the editor**, except text fine-tuning
  (tracking and `kern: 0`), which is hidden data kept through edits. A setting the editor cannot show is left out of
  the format. The controls still to build are in [site/editor.md](site/editor.md#known-problems-and-gaps).
- **The site holds nothing of the papers' fonts.** Its fonts are traced from designs first sold before 2001
  ([fonts.md](fonts.md#why-traced)); `npm test` fails where the build or the dataset names one of the papers' fonts.
- **Heavy runs one course per call**, on a machine with memory to spare: a worker keeps every course's documents it has
  seen. Check a change on the questions it touches first, and run whole courses when those are right.
- **Cost and clean code.** Every loop is written knowing its size (a page can hold 100,000 drawings), but never at the
  cost of maintainability. Dead code, superseded scripts and stale files are removed: git keeps them.
- **`.env` holds the Anthropic API key.** Never print or commit it.

## Keeping the docs

- The docs describe the project as it is, in the present tense: no history, plans or validation records. Git keeps the
  history. A standing decision that constrains a future change goes in its file's Decisions section, with its reason.
- A change to the code changes its doc in the same commit. A new command, option, file, field or constant that someone
  would look up goes in the file of its area.
- Code comments cite a doc by its path and heading (`docs/converter/3_structure.md`, "Tables"), never a section number.
- Each problem has one home: a doc's Known problems or Pitfalls section for its detail, and a line in
  [known_issues.md](known_issues.md) pointing to it.
