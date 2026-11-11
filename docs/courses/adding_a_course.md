# Adding a course

From a course's PDFs to its pages on the site, step by step. Each step ends with what to check by hand and its pitfalls.
No script chains the steps: each one's output is looked at first. Which courses the site takes:
[subjects.md](subjects.md). Labels: [classification.md](classification.md). The converter:
[../converter/overview.md](../converter/overview.md).

Contents:

- [What a course owns](#what-a-course-owns)
- [The order of work](#the-order-of-work)
- [Rules throughout](#rules-throughout)
- [1. The papers](#1-the-papers)
- [2. course.json](#2-coursejson)
- [3. The index](#3-the-index)
- [4. Conversion](#4-conversion)
- [5. The classification](#5-the-classification)
- [6. Export and the site](#6-export-and-the-site)
- [Finishing](#finishing)
- [What the pipeline takes for granted about a paper](#what-the-pipeline-takes-for-granted-about-a-paper)
- [Decisions](#decisions)

## What a course owns

`courses/<course>/`, named `<level>-<subject>` (`n5-physics`, `higher-chemistry`, `ah-mathematics`). What serves every
course is in `shared/`. `pipeline/core/course.ts` is the pipeline's view; `tools/common.py` the Python tools'.

| Path | What it is | Written by | In git |
|---|---|---|---|
| `papers/<folder>/<year>_paper.pdf`, `<year>_ms.pdf` | A year's paper and marking instructions, a folder per series | hand | yes |
| `papers/<folder>/<year>_supp.pdf` | Supplementary sheets | hand | yes |
| `papers/<folder>/<year>_map.pdf`, `_map_a`, `_map_b` | Geography's OS map extracts ([../converter/2_index.md](../converter/2_index.md#maps)) | hand | yes |
| `papers/<folder>/<year>_booklet.pdf` | A published answer booklet, read for answer spaces | hand | yes |
| `papers/<file>.pdf` | A course sheet named by `sheets` | hand | yes |
| `reference/` | The specification and specimen papers | hand | yes |
| `reports/<folder>_<year>.pdf` | Course reports | hand | yes |
| `course.json` | What the course is | hand | yes |
| `index/<folder>_<year>.json` | A paper's index file | `cli.ts index` | yes |
| `classification/<folder>_<year>_paper.json` | Each question's facts and labels | `cli.ts index` (facts, once), `classify.py merge`, hand (`fixed`) | yes |
| `classification/runs.json` | Every model answer, paid for | `classify.py` | yes |
| `classification/identical.json` | Questions set again: `{"merged": {dropped id: kept id}}` | hand | yes |
| `additional.json` | Diagrams a paper offers again: `{question id: [{part, from, object, kind, line}]}`. `site/build.py` checks each | hand | yes |
| `taxonomy.md`, `relationships.json` | The classification vocabulary; relationships as printed | hand | yes |
| `reports/prose.json`, `reports/intended.json`, `reports/dynamicmaths.json` | Prose reports read by hand; what parts were meant to be; a check of routine labels | hand | yes |
| `course_reports.json`, `item_stats.json` | What the reports and item statistics say | `tools/reports.py`, `tools/itemstats.py` | yes |
| `answer_space.json` | A booklet course's space per part | `tools/answer_space.py` | yes |
| `index_overrides.json`, `credit_overrides.json` | What the index cannot read | hand | yes |
| `corrections.json`, `text_overrides.json`, `moves.json`, `outlines.json` | One-off fixes and accepted readings | hand, the review page | yes |
| `review.json` | Verdicts | the review server | yes, on its own |
| `pipeline/` | Caches, export, reports, snapshots | the pipeline | no |

## The order of work

1. The papers, reports and specification, `course.json`, the index.
2. While the index is done, draft the classification vocabulary (step 5, items 1-4).
3. Conversion: the longest part, a loop of general fixes checked on every course.
4. The classification's test batch, then the full batch. Read prose reports while they run.
5. Answer spaces where needed, the export and the site, then [Finishing](#finishing).

## Rules throughout

- A fix is a general rule about the documents, never code for one question. Find a varying measure's cause in the raw
  data before fitting a value.
- What no rule can do goes in a hand file or stays flagged, and is listed in
  [../known-issues/](../known-issues/README.md).
- No model reads formulas, and none is read by hand.
- The only paid run is the classification, once per question, through the Batch API. A batch waits for approval.
- Heavy runs go on a machine with memory to spare, one course per call.
- `review.json` is live: never stash, reset or check it out, and commit it on its own.

## 1. The papers

A year counts only when both `<year>_paper.pdf` and `<year>_ms.pdf` are there (`Course.papers()`). Where to find them:
[subjects.md](subjects.md#where-the-papers-are).

| Tool | Use |
|---|---|
| `.venv/bin/python tools/derotate.py PDF…` | Writes a `/Rotate`d page upright, in place |
| `.venv/bin/python tools/to_a4.py PDF…` | Brings odd page sizes to A4, in place: enlargements scaled back, US Letter centred, landscape A4 kept |

Check: every year sat has a paper and scheme (no exam in 2020; 2021 resource papers only), each with a text layer;
reports cover the years claimed.

Pitfalls:

- Take the cleanest copy; the SQA's own can be the broken one. scotpapers.com stamps a footer on every page, which the
  pipeline leaves out, but prefer the SQA's.
- Two papers a year go in one file, Paper 1 first.
- A paper published twice comes in once, under the later year.
- Supplementary sheets go in `<year>_supp.pdf`, split off where bound in.
- Before about 2007 most papers are scans, which the pipeline cannot read.
- A mirror's merged file can lack pages or reorder a scheme's. Read printed page numbers for gaps and check each against
  the index's totals.
- scotpapers' merged papers bind answer booklet pages in; older schemes can be scans.
- A paper can have lost material for copyright. The index reads the notice
  ([../converter/2_index.md](../converter/2_index.md#removed-for-copyright)); search for "removed" in case it is worded
  otherwise.
- A course sheet can be one year's supplement filed twice: compare the text.
- An answer booklet can print question content (worksheets): those go in `<year>_supp.pdf`, and the course takes its
  space from a like course (`answer_space_like`).
- A year with half its scheme is no year: it stays filed, outside `Course.papers()`, listed as a gap.
- A missing year is listed in [../known-issues/sources.md](../known-issues/sources.md).

## 2. course.json

Read through `pipeline/core/course.ts` (`CourseConfig`, `Series`) and `tools/common.py`; `export-site` passes part of it
as `profile.json`.

```json
{
 "id": "higher-physics", "name": "Higher Physics", "level": "Higher", "subject": "Physics", "family": "sciences",
 "series": [
  {"id": "current", "folder": "modern", "from": 2019, "layout": "current", "parts": 2, "mcq": 25,
   "label": "Higher {year} Paper {part} Q{q}", "name": "Higher (2019 on)", "short": "H 2019–"},
  {"id": "old", "folder": "old_higher", "layout": "old", "parts": 1, "mcq": 20, "label": "Higher (old) {year} Q{q}",
   "name": "Old Higher (2007–15)", "short": "Old H", "tag": "Old", "long": "Old Higher", "halves": true}
 ],
 "share_codes": ["modern", "old_higher", "revised_higher"],
 "options": "ABCDE",
 "units_short": {"ODU": "Dynamic Universe", "PW": "Particles & Waves", "ELEC": "Electricity", "SKILLS": "Skills"},
 "sheets": [{"id": "datasheet", "title": "Data sheet", "pages": [2]},
            {"id": "relationships", "title": "Relationships sheet", "file": "relationships_sheet.pdf"}],
 "exam": {"mcq": {"marks": 20, "minutes": 36}, "written": {"marks": 110, "minutes": 114}},
 "sample": {"q": "The energy unit measured by the electricity meter in your home is the",
            "options": ["ampere", "kilowatt-hour", "watt", "coulomb", "volt."], "answer": "B", "changed": "D"},
 "reports_by_part": ["modern_2019", "modern_2022", "modern_2023", "modern_2024", "modern_2025"]
}
```

| Field | What it is |
|---|---|
| `id`, `name` | The folder's name; the full name |
| `level`, `subject` | "National 5", "Higher" or "Advanced Higher"; the subject as the picker names it |
| `family` | `sciences`, `mathematics`, `computing`, `technologies`, `geography`, `history`, `business`, `social`, `food_textiles` or `expressive` |
| `unlabelled` | Part labels left out: `["routine", "challenging"]` or `["routine"]` ([classification.md](classification.md#decisions)) |
| `series` | The versions, newest first |
| `share_codes` | Folders in the order share links pack them |
| `options` | The letters, `"ABCD"` or `"ABCDE"`: required with multiple choice, with no default |
| `exam` | A full exam in the current format |
| `exam_format` | The year `exam` follows where later than the newest paper; without it the export checks marks against that paper (`examMismatches`) |
| `sample` | Section 1's sample for a built paper's instructions |
| `sheets` | Each `{id, title}` with `file` or `pages`; `edition`, `older`; `separate` |
| `units_short`, `unit_names` | A unit's short name; a name in place of the taxonomy's |
| `reports_by_part` | Reports commenting part by part |
| `formulas` | `false`: no formula read, MathJax not started |
| `code_faces` | Families an older series prints code in |
| `answer_space` | `"ruled"`: what follows a part's ruled space is the next part's |
| `blank_answers` | `true`: a ruled course whose papers leave the writing space itself unruled (Higher Environmental Science): a blank to a page's foot is answer space |
| `unknown_faces` | `"drawn"`: every course sets it |
| `answers` | `"booklet"`: answered apart; the export needs `answer_space.json` |
| `materials` | `true`: the model says what each part does with shared material. Set before the batch |
| `dates` | `true`: the model flags answers that date. Set before the batch |
| `answer_space_like` | The course whose answer spaces a mark it takes (its own, where only some series are answered in a booklet) |
| `vocabulary` | Additions to the shared vocabulary |

A series:

| Field | What it is |
|---|---|
| `id` | Its name; Browse's Course version |
| `folder`, `from`, `to` | Its folder and years. Two series can share a folder |
| `layout` | `"current"` or `"old"` |
| `parts` | 2 when numbering restarts in part 2, 3+ when in each further one, else 1 |
| `mcq` | With `parts: 2`, over 0 makes part 1 multiple choice; with `parts: 1`, the first `mcq` questions are (`Course.isMcq`) |
| `written_after_mcq`, `mcq_marks` | Part 1 runs on past its `mcq`; a question's worth where not 1 |
| `ticks` | `true`: ticks printed boxes; the key is matched by words, a picture by a `key` override |
| `label`, `name`, `short`, `tag`, `long` | Where a question is from; its name in filters; its label words |
| `part_name`, `part_names` | What parts are called; each part's name |
| `scheme_parts` | The order the scheme prints parts in, where not the paper's |
| `halves` | Half marks |
| `calculator` | One value or one per part; absent, allowed |
| `scheme_columns` | `{"leave_out": [titles]}` ([../converter/2_index.md](../converter/2_index.md#a-schemes-columns)) |
| `left_out` | `{"q": [[part, q], …], "parts"?, "headings"?, "marks"?, "sections"?, "why"}`: indexed and totalled, never converted (`Course.leftOut`). `unmapped`, `removed` and markless questions are left out too |
| `marks` | The paper's total where it prints none |
| `paper_numbers` | The printed paper each part is, where they differ |
| `sections`, `paper_sections` | Sections printed as headings; the section each part is |
| `principles` | The series whose marking principles its papers share |
| `answers` | `"booklet"`: this series is answered apart, where the course is not (old and revised AH Biology's answer book) |

`exam` has three shapes (`courseSections()`):

- `mcq` and `written`, each `{marks, minutes}`, with `name` and `short` where printed;
- `noncalc` and `calc`, a question taking its section from `calculator`;
- named sections `{name, short, marks, minutes}`, with `or` for a choice and `units` for a paper printing no headings,
  and the `OFF` topics a section does not take.

A new family also needs kinds (`shared/classification/kinds/<family>.md`), command words (`vocabulary.json`
`commands.families`) and a profile (`FAMILIES` in `site/js/profiles.js`).

Check: every PDF's folder and year falls in exactly one series; `exam` from the specification, not the last paper; the
letters as `options`; `answer_space: "ruled"` where papers rule lines or boxes, else every answer line is a figure.

Pitfalls:

- `level` and `subject` must match the picker (`CATALOGUE`), or the data is never found.
- A family with no `commands` or profile gets the sciences' silently. A family with no kinds file stops the tools. A
  kind's code is lower-case letters and underscores: anything else never reaches the model, unwarned.
- A year the index cannot read yet can be left out of the series.
- Share links pack only 16 folders, years 2000-2031, parts 1-2 and questions up to 63; others go as `~id`.
- `answers: "booklet"` needs `tools/answer_space.py` before `export-site`.

## 3. The index

```
node pipeline/run/cli.ts trace --course C                 # optional: stages trace on first use
node pipeline/run/cli.ts index --course C [papers…]
node pipeline/tools/explain.ts --course C index PAPER
```

See [../converter/2_index.md](../converter/2_index.md). A paper's classification facts are written once, when it has no
file and no problems.

Hand files, each entry with its reason: `index_overrides.json` ([kinds](../converter/2_index.md#overrides)) and
`credit_overrides.json` ([credits](../converter/2_index.md#credits)).

Check, per paper: numbered without gaps, keys given, every written part with a scheme row, totals as printed, no
problems; a few papers opened beside their index. Then every kept question's scheme span: none, or several times the
usual pages, is a number misread, and no other check sees it.

Pitfalls:

- Layout rules were tuned on the courses in: expect to adjust them, as general rules. `index --all-courses --check` must
  show only improvements.
- An either/or has parts "A" and "B", its marks one's.
- Part labels key the paid classification ([the gate](../converter/2_index.md#the-command)).
- A garbled label shows as marks that do not add up: name its glyphs, or override.
- `index` traces every PDF in a course's folders: one that fails stops every paper. Look for the source with no raw
  cache file.
- A trial index on another machine goes before the next sync, which deletes what the laptop lacks. Before a clean index,
  delete `classification/`: facts are written once.
- Schemes differ by year inside a course: check numbering forms first.
- A rubric can say what the question's words do not: read a new paper's first page by eye.
- A scheme with no question types must read no principles, or they fill every request: look at `principles` before the
  batch, and at `classify.py run --dry`.
- Questions sharing a part's title need that part's section too (`context_unit`).
- A PDF can carry hidden text: look at a misplaced word's size first.
- A paper numbering each part afresh is its own series, with `parts` set. It shows as few questions and a low total.
- An unknown rubric shows as `outside`, or as a case study of the section (`sectionLeads()`). Before a first `convert`,
  read each paper's `n: "case"` sources; a rubric goes in `fixed`, or the course's `vocabulary`.
- A course's phrases are appended, so a shared phrase that matches first wins. Never name a line that hands over to a
  case study's questions.
- Where paper and scheme differ on marks, the section's printed total decides: a `marks` override.
- A scheme's first row can drop its label: a `label` override at the number.
- `left_out` by `q` is every year's. An essay that moves takes `marks`; a section with no title takes `sections`.
- A question printed with no marks takes an override; a removed one goes in `left_out`.

## 4. Conversion

```
node pipeline/run/cli.ts convert --course C
node pipeline/run/cli.ts convert --course C --failed [stage]
node pipeline/run/cli.ts compare --course C
node pipeline/run/cli.ts serve
node pipeline/tools/explain.ts --course C ID [glyphs | rows | claims | reset | why SELECTOR]
node pipeline/tools/regress.ts save pre-C --all-courses --pages --measures
```

The loop: group failures by stage and cause; take the commonest, look at one with `explain.ts`, write the rule, convert
the failures again. When a block is done, run every course and read each difference: each must be an improvement
([../converter/overview.md](../converter/overview.md#checking-a-change)).

| Hand fix | File | When |
|---|---|---|
| A glyph's name | `shared/glyph_keys.json` | A glyph nothing names; `names.ts` proposes |
| A one-off | `corrections.json` | A visible problem with no general handling ([5_assembly.md](../converter/5_assembly.md#corrections-and-text-overrides)) |
| Printed out of place | `moves.json` | [Moves](../converter/5_assembly.md#moves) |
| Words lost or misprinted | `text_overrides.json` | Text cut off in print, or a misprint `show` cannot give |
| Outline characters | `outlines.json` | The Outlines tab; `acceptreadings.ts C` accepts those read surely |

What costs time:

- **`acceptreadings.ts` is a step, not a clean-up.** Formulas printed as pictures are gaps until it has run, then a
  convert; run it again after any reader change.
- **Diff the LaTeX, not only counts.** A rule can raise every count and eat a formula's first digit.
- **A merged question stops converting**, keeping old rows; a failure there may be stale (`report.run`).

Check: coverage and structure pass everywhere; maths, layout and re-setting on all but a few, named in known issues;
other courses no worse; the comparison run and read on the review page.

Pitfalls:

- A check can pass a misreading: read a sample of LaTeX.
- A rule over every drawing meets pages of thousands of strokes: use an index and rule out by size.
- A word list for one course can swallow another's content: words meaning something together go as a pair.
- A face the table does not name is `other`: add it.
- New papers bring new kerning and widths: rebuild sqa-font, then `mathjax_glyphs.py` and the tests
  ([../fonts.md](../fonts.md#after-a-rebuild)).
- Stage reports pass what only the comparison sees: compare in the first full run.
- Count figure files by paper after the first convert: a year far above its neighbours is ruled lines kept as figures.
- A scheme set in Word in the house face prints unkerned: decided once (`unkerned()`, `houseKern`).
- A long column title wraps its middle words: the titles take them.
- A run printing nothing on one core is stuck on one document: look at threads, then time its pages.
- Options not found fail structure: letters where the reader does not look need a general rule.
- `corrections.json` is for one-offs only, never a pattern or weakness.

## 5. The classification

The Python tools take `COURSE=<course>`, required. Tools, files and checks: [classification.md](classification.md).

1. **Topics** in `taxonomy.md` from the specification: units (`### CODE — Name`), topics (``- `UNIT.topic` — Name``),
   `OFF`, `SKILLS`.
2. **Relationships**: a code a line, and LaTeX or words in `relationships.json`.
3. **Course reports:** `tools/reports.py` (check `--show`); prose reports by hand; `tools/itemstats.py`.
4. **Routine and Challenging** sections, from the reports. A mathematics course aims at Dynamic Maths' share.
5. **Identical questions** in `identical.json`, the newest kept. By hand.
6. **A test run** (paid) of two or three papers, after `classify.py run --dry`; then `report` and the Labels side,
   adjusting definitions by general rules.
7. **The full run**, `merge`, `itemstats.py`, `challenging --apply --stats` (doubtful ones decided with `--set` or
   `--keep`), `check.py`.

Check: agreement with reports and statistics; each paper's non-routine share against other courses; `challenging` empty
but for those kept; `check.py` clean.

Pitfalls:

- The wording decides the labels. Compare non-routine shares at once; give a course its set tasks by name, say what
  marks grade A, state the share to expect. Test again on papers not yet asked; those asked under old wording are
  corrected by hand.
- Topics must be the specification's content: a missing term reads as off the course. Check every `partial` and `no`
  against its text.
- Check each part's unit against its printed section.
- `dated` on current affairs flags examples unless told otherwise: say what dates a question there, and give what last
  changed by name and year. Read every test note: the site shows them.
- Read the request a sheet course sends (`run --dry`).
- A report's coursework can pass as the paper's: read `--show`.
- Count parts read for year by year before `challenging --apply`: a report's form can read no band, saying only
  "comments read no band".
- `--set` and `--keep` take keys after one flag: repeated, only the last counts.
- An answer can lack a part: label it by hand.
- Compare stems with their sources before calling questions identical: stems repeat over different sources.
- Batches can wait an hour: `run` and `collect` wait. Cancelling a queued batch is free.
- Wrong labels are fixed by hand (`fixed`), never another run.
- The model reads the export: convert first, classify after trees are settled.

## 6. Export and the site

```
COURSE=C .venv/bin/python tools/answer_space.py   # a booklet course
node pipeline/run/cli.ts export-site --course C
.venv/bin/python site/build.py
npm test
```

The profile: the course's facts over its family's over `BASE`
([../site/overview.md](../site/overview.md#a-course-on-the-site)).

Check: tests pass; Browse, a question's page, Practice and the builder looked at; a supplementary sheet in each, and a
word only on a sheet found by search; every question and scheme opened once, watching for page errors.

Pitfalls:

- A new exam shape meets assumptions about sections and booklets: walk every page.
- New command words change other courses' labels: list what they match first.
- A question set again is one only when `identical.json` lists it.
- Photographs weigh most: compare build sizes with a like course.
- A part printed in another's frame: look at one kept alone.

## Finishing

- Docs: the course's line in [subjects.md](subjects.md#the-courses-in-the-bank), what is left failing and missing in
  [../known-issues/](../known-issues/README.md), and this guide when it taught something new.
- The review, before it is published. A cleared side needs no look.
- Commits, one per block, each saying the checks' numbers, the classification's agreement and cost, and what is open.

## What the pipeline takes for granted about a paper

- **Fonts:** a maths face that is not the body is maths; Times beside a sans body reads as formulas unless a code face.
  A face the table does not name is a display face.
- **Labels:** (a)-(h), (i)-(viii), (A)-(F), (I)-(IV); questions "1." or "1," at a line's start, or "Question 1" on its
  own.
- **Page layout:** numbers in the left sixth (or 0.45-0.58 in a right column); current marks right of three quarters;
  old marks right of 0.85; Paper 2 by "Paper 2" and "Total marks", or a restart at 1; sections by "SECTION n".
- **Answer space** (ruled): lines and boxes reach `EDGE`; a portrait, one-column page.
- **Marking instructions:** a table per question, a row per part, drawn as printed.
- **Multiple choice:** one letter per option, in one or two columns or beside a table's rows; the key "N." lines each
  with a lone letter.

## Decisions

- **No script chains the steps.**
- **Only questions practised one at a time come in** ([subjects.md](subjects.md#what-the-site-leaves-out)).
- **One rule for every document.** Hand files hold one-offs, never patterns.
- **The classification is the only paid run.**
- **No model reads formulas.**
