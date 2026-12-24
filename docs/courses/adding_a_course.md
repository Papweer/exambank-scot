# Adding a course

A course's files, its `course.json`, and the commands from its PDFs to the site. Labels:
[classification.md](classification.md). The converter: [../converter/overview.md](../converter/overview.md).

Contents:

- [What a course owns](#what-a-course-owns)
- [1. The papers](#1-the-papers)
- [2. course.json](#2-coursejson)
- [3. The index](#3-the-index)
- [4. Conversion](#4-conversion)
- [5. The classification](#5-the-classification)
- [6. Export and the site](#6-export-and-the-site)
- [What the pipeline takes for granted about a paper](#what-the-pipeline-takes-for-granted-about-a-paper)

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
| `classification/runs.json` | A model's answers, where a course has them | none | yes |
| `classification/identical.json` | Questions set again: `{"merged": {dropped id: kept id}}` | hand | yes |
| `additional.json` | Diagrams a paper offers again: `{question id: [{part, from, object, kind, line}]}`. `site/build.py` checks each | hand | yes |
| `taxonomy.md`, `relationships.json` | The classification vocabulary; relationships as printed | hand | yes |
| `decision.md` | Gemini Decision 2's instructions for the course ([decision.md](decision.md#the-prompt)) | hand | yes |
| `moved.json` | Codes that have left the vocabulary, each with those that replaced it: `{"ODU.old": ["ODU.new"], "vectors": []}` | hand | yes |
| `reports/prose.json` | Prose reports read by hand | hand | yes |
| `course_reports.json`, `item_stats.json` | What the reports and item statistics say | `tools/reports.py`, `tools/itemstats.py` | yes |
| `answer_space.json` | A booklet course's space per part, where the booklet is not lined paper | `tools/answer_space.py` | yes |
| `index_overrides.json`, `credit_overrides.json` | What the index cannot read | hand | yes |
| `patches.json`, `outlines.json` | One-off fixes and accepted readings | hand, the review page | yes |
| `review.json` | Verdicts | the review server | yes, on its own |
| `pipeline/` | Caches, export, reports, snapshots | the pipeline | no |

## 1. The papers

A year counts only when both `<year>_paper.pdf` and `<year>_ms.pdf` are there (`Course.papers()`). Two papers a year go
in one file, Paper 1 first; supplementary sheets in `<year>_supp.pdf`; an answer booklet printing question content
(worksheets) in `<year>_supp.pdf` too, the booklet otherwise lined paper (`answer_booklet`). Scans have no text layer and
cannot be read.

| Tool | Use |
|---|---|
| `.venv/bin/python tools/derotate.py PDF…` | Writes a `/Rotate`d page upright, in place |
| `.venv/bin/python tools/to_a4.py PDF…` | Brings odd page sizes to A4, in place: enlargements scaled back, US Letter centred, landscape A4 kept |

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
| `unlabelled` | Part labels left out: `["challenging"]` |
| `series` | The versions, newest first |
| `share_codes` | Folders in the order share links pack them. Add a new one at the end: the export stops if the order changes |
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
| `answers` | `"booklet"`: answered apart; the export needs `answer_space.json`, unless the booklet is lined paper |
| `answer_booklet` | `"lined"`: the answer booklet is lined paper, its pages giving no part a space: no part gets one, and the builder makes a question paper only |
| `materials` | `true`: the model says what each part does with shared material. Set before the batch |
| `vocabulary` | Additions to the shared vocabulary |
| `essays` | `[{"series"?, "years"?: [from, to], "sections"?, "marks", "criteria": [{"name"?, "marks", "bands"?: [[low, high], …]}]}]`: how a whole question of `marks` is marked, typed from the scheme's general grid. A single bar is one criterion without a name. In place of `criteria`, `"pegs": [0, 4, 8, …]` lists the only marks a grid gives (modern languages' writing), and `"units": 10` splits the marks equally (a translation's sense units). Only `criteria` makes the question an essay, with no answer space in Practice. `"grid": {"title", "opens": [words, …]}` names the scheme's general grid, a marking principle each of these essays takes: `opens` lists the words its page starts with, in any of the years ([../converter/2_index.md](../converter/2_index.md#marking-principles)). Two grids of one course revision need two titles. The export gives the entry to each question it matches and stops where an entry has none or several of the three, pegs do not rise from 0 to `marks`, units do not share `marks` evenly, criteria do not add up to `marks`, bands do not run from 0 to their criterion's marks, two entries match a question, a matched question has parts, or an entry matches none |

A series:

| Field | What it is |
|---|---|
| `id` | Its name; Browse's Course version |
| `folder`, `from`, `to` | Its folder and years. Two series can share a folder |
| `layout` | `"current"` or `"old"` |
| `frozen` | `true`: `cli.ts index` leaves its papers out, and their index files are corrected by hand ([../converter/2_index.md](../converter/2_index.md#frozen-papers)) |
| `parts` | 2 when numbering restarts in part 2, 3+ when in each further one, else 1 |
| `mcq` | With `parts: 2`, over 0 makes part 1 multiple choice; with `parts: 1`, the first `mcq` questions are (`Course.isMcq`) |
| `written_after_mcq`, `mcq_marks` | Part 1 runs on past its `mcq`; a question's worth where not 1 |
| `ticks` | `true`: ticks printed boxes; the key is matched by words, a picture by a `key` override |
| `label`, `name`, `short`, `tag`, `long` | Where a question is from; its name in filters; its label words |
| `part_name`, `part_names` | What parts are called (one name, or each part's); each part's name. A `label` may name it, `{part_name}` |
| `scheme_parts` | The order the scheme prints parts in, where not the paper's |
| `halves` | Half marks |
| `calculator` | One value or one per part; absent, allowed |
| `scheme_columns` | `{"leave_out": [titles]}` ([../converter/2_index.md](../converter/2_index.md#a-schemes-columns)) |
| `left_out` | `{"q": [[part, q], …], "parts"?, "sections"?, "ids"?, "why"}`: indexed and totalled, never converted (`Course.leftOut`). `unmapped`, `removed` and markless questions are left out too |
| `marks` | The paper's total where it prints none |
| `paper_numbers` | The printed paper each part is, where they differ |
| `sections`, `paper_sections` | Sections printed as headings; the section each part is |
| `heading_sections` | `{"words in a heading's title": "exam section"}`: the section of a question printed under that heading, where the exam's sections are parts of one printed section (AH History's issues and sources) |
| `principles` | The series whose marking principles its papers share |
| `answers` | `"booklet"`: this series is answered apart, where the course is not (the old and revised answer books of AH Biology, Higher and AH Physics and AH Chemistry) |

`exam` has three shapes (`courseSections()`):

- `mcq` and `written`, each `{marks, minutes}`, with `name` and `short` where printed;
- `noncalc` and `calc`, a question taking its section from `calculator`;
- named sections `{name, short, marks, minutes}`, with `or` for a choice and `units` for a paper printing no headings,
  and the `OFF` topics a section does not take.

A new family also needs kinds (`shared/classification/kinds/<family>.md`), command words (`vocabulary.json`
`commands.families`) and a profile (`FAMILIES` in `site/js/profiles.js`).

- `level` and `subject` must match the picker's `CATALOGUE`, or the data is never found.
- A family with no `commands` or profile gets the sciences' silently; one with no kinds file stops the tools. A kind's
  code is lower-case letters and underscores: anything else never reaches the model.
- Share links pack only 16 folders, years 2000-2031, parts 1-2 and questions up to 63; others go as `~id`.

## 3. The index

```
node pipeline/run/cli.ts trace --course C                 # optional: stages trace on first use
node pipeline/run/cli.ts index --course C [papers…]
node pipeline/tools/explain.ts --course C index PAPER
```

See [../converter/2_index.md](../converter/2_index.md). A paper's classification facts are written once, when it has no
file and no problems. Hand files, each entry with its reason: `index_overrides.json`
([kinds](../converter/2_index.md#overrides)) and `credit_overrides.json` ([credits](../converter/2_index.md#credits)).

- `index` traces every PDF in a course's folders: one that fails stops every paper.
- An either/or has parts "A" and "B", its marks one's.
- A course's phrases (`vocabulary`) are appended to the shared ones, so a shared phrase that matches first wins.
- `left_out` by `q` or `parts` is every year's; a section with no title takes `sections`; `ids` lists individual question IDs (`old_ah_2005_p2_q2`).

## 4. Conversion

```
node pipeline/run/cli.ts convert --course C [--failed [stage]]
node pipeline/run/cli.ts compare --course C
node pipeline/run/cli.ts serve
node pipeline/tools/acceptreadings.ts C
```

Formulas printed as pictures are gaps until `acceptreadings.ts` has accepted their readings and the course is converted
again. A question merged in `identical.json` stops converting and keeps its old rows.

| Hand fix | File | When |
|---|---|---|
| A glyph's name | `shared/glyph_keys.json` | A glyph nothing names; `names.ts` proposes |
| A one-off that looks wrong | `patches.json` | Words lost or misprinted, a misprinted label, a face, something out of place, print to leave out, a drawing read as a table, a rule not drawn ([5_assembly.md](../converter/5_assembly.md#patches)) |
| Outline characters | `outlines.json` | The Outlines tab; `acceptreadings.ts C` accepts those read surely |

## 5. The classification

The Python tools take `COURSE=<course>`, required. Tools, files and checks: [classification.md](classification.md).

1. `taxonomy.md` from the specification: units (`### CODE — Name`), topics (``- `UNIT.topic` — Name``), `OFF`,
   `SKILLS`; relationships, a code a line, with LaTeX or words in `relationships.json`. `decision.md`: what each topic teaches and where one ends and
   another begins.
2. Course reports: `tools/reports.py`, prose reports by hand, `tools/itemstats.py`.
3. `identical.json`, the newest kept.
4. Each part's judged fields by hand in the classification files, each listed in `fixed` (`review_run.py read` prints
   a question with its labels and what `check.py` finds). `classify.py prompt` writes the prompts for a model.
5. `challenging --apply --stats` (`--set`, `--keep`), `check.py`.

## 6. Export and the site

```
COURSE=C .venv/bin/python tools/answer_space.py   # a booklet course
node pipeline/run/cli.ts export-site --course C
.venv/bin/python site/build.py
npm test
```

The profile: the course's facts over its family's over `BASE`
([../site/overview.md](../site/overview.md#a-course-on-the-site)). A question set again is one only when
`identical.json` lists it.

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
