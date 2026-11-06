# Adding a course

How a new course comes into the bank, from its PDFs to its pages on the site, step by step. Each step ends with what to
check by hand before the next and the pitfalls the courses already in have shown. The steps are not chained by a
script: each one's output is looked at before the next starts. When a course teaches something new, add it here as a
pitfall, naming the paper that showed it.

Which courses the site takes, and what each subject needs beyond what the site handles now, is in
[subjects.md](subjects.md). The labels are in [classification.md](classification.md), the converter in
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

Everything one course owns lives in `courses/<course>/`, named `<level>-<subject>` (`n5-physics`,
`higher-chemistry`, `ah-mathematics`: levels `n5`, `higher`, `ah`). What serves every course lives in `shared/`.
`pipeline/core/course.ts` (`loadCourse`, `allCourses`) is the pipeline's view of a course; `tools/common.py` is the
Python tools'.

| Path | What it is | Written by | In git |
|---|---|---|---|
| `papers/<folder>/<year>_paper.pdf`, `<year>_ms.pdf` | A year's question paper and its marking instructions, a folder per series | hand | yes |
| `papers/<folder>/<year>_supp.pdf` | The year's supplementary sheets (Graphic Communication's colour layouts) | hand | yes |
| `papers/<folder>/<year>_map.pdf`, `<year>_map_a.pdf`, `<year>_map_b.pdf` | The year's Ordnance Survey map extract, or Items A and B where it has two (Geography): an A4 cover, then the map on one page; read by the index ([../converter/2_index.md](../converter/2_index.md#maps)) | hand | yes |
| `reference/` | The course specification and specimen papers, read by hand for the taxonomy and `exam` | hand | yes |
| `papers/<folder>/<year>_booklet.pdf` | The year's published answer booklet (AH Mathematics), read for answer spaces | hand | yes |
| `papers/<file>.pdf` | A course sheet named by `course.json` `sheets` (`relationships_sheet.pdf`, `data_booklet.pdf`) | hand | yes |
| `reports/<folder>_<year>.pdf` | The course reports (Qualifications Scotland's examiners' reports), named after the paper they report on | hand | yes |
| `course.json` | What the course is ([step 2](#2-coursejson)) | hand | yes |
| `index/<folder>_<year>.json` | A paper's index file: questions, regions, parts, marks, scheme rows, sheets, credits | `cli.ts index` | yes |
| `classification/<folder>_<year>_paper.json` | Each question's facts and labels | `cli.ts index` (facts, the first time), `classify.py merge` (labels), hand (`fixed`) | yes |
| `classification/runs.json` | Every model answer, paid for | `classify.py run`, `collect` | yes |
| `classification/identical.json` | Questions set again in a later year: `{"merged": {dropped id: kept id}}` | hand | yes |
| `additional.json` | The diagrams a paper offers again ("An additional diagram, if required, can be found on page 48"): `{question id: [{part, from, object, kind, line}]}` ([../format.md](../format.md)). `site/build.py` checks each against the question and stops on one that does not match. Find the lines by paper, not file name (old and revised Higher share `2013_paper.pdf`); a line of a merged paper belongs to its twin (`also_in`) | hand | yes |
| `taxonomy.md`, `relationships.json` | The course's classification vocabulary, and each relationship as its sheet prints it | hand | yes |
| `reports/prose.json`, `reports/intended.json` | The older prose reports read by hand; what the reports say parts were meant to be | hand | yes |
| `reports/dynamicmaths.json` | A mathematics course's routine labels from Dynamic Maths, kept as a check by hand (read by no tool) | hand | yes |
| `course_reports.json` | What the part-by-part reports say of each part | `tools/reports.py` | yes |
| `item_stats.json` | The item statistics printed after the schemes | `tools/itemstats.py` | yes |
| `answer_space.json` | A booklet course's answer space per part | `tools/answer_space.py` | yes |
| `index_overrides.json`, `credit_overrides.json` | What the index cannot read ([step 3](#3-the-index)) | hand | yes |
| `corrections.json`, `text_overrides.json`, `outlines.json` | One-off fixes and accepted outline readings ([step 4](#4-conversion)) | hand, the review page | yes |
| `testset.json` | A test set of hard cases (`cli.ts convert --testset`; Higher Physics has one) | hand | yes |
| `review.json` | The maintainer's verdicts from the review page | the review server | yes, on its own |
| `maths_model.json` | Paid formula readings from an older converter, set aside: read by nothing | none | yes |
| `pipeline/` | The pipeline's raw cache, development export, `reports.sqlite`, snapshots | the pipeline | no |

## The order of work

1. The papers, the course reports and the specification ([step 1](#1-the-papers)), `course.json` (step 2), the index
   (step 3).
2. While the index is being done, draft the classification vocabulary ([step 5](#5-the-classification), items 1-4).
3. Conversion (step 4): the longest part, a loop of general fixes checked on every course.
4. The classification's test batch, then the full batch (step 5). Read the prose reports by hand while they run.
5. The answer spaces where the course needs them, the export and the site (step 6), then [Finishing](#finishing).

## Rules throughout

- A fix is a general rule about the documents, never code for one question (`CLAUDE.md`). Before fitting a value to a
  measure that varies, find its cause in the raw data (the glyphs, faces, spaces, ink).
- What no rule can do goes in a hand file (`index_overrides.json`, `credit_overrides.json`, `corrections.json`,
  `text_overrides.json`) or stays flagged for review, and is listed in [../known_issues.md](../known_issues.md).
- Formulas the rules cannot read stay flagged for review: no model reads formulas, and none is read by hand.
- The only paid run is the classification, once per question, through the Batch API on Sonnet 5.5 (step 5). A batch
  run waits for the maintainer's go-ahead.
- Heavy runs (a whole course's `convert` or `compare`) go on the second machine, one course per call.
- `courses/<course>/review.json` is written by the review page while it is in use: never stash, reset or check it
  out, and commit it on its own.

## 1. The papers

Question papers and marking instructions go in `courses/<course>/papers/<folder>/<year>_paper.pdf` and
`<year>_ms.pdf`, a folder per series (`modern` for the current layout, `old_higher`, `revised_higher`, `old_ah`…). A
year counts only when both files are there (`Course.papers()`). Course sheets (a relationships sheet, a data booklet)
go in `papers/` itself, under the file name `course.json` gives them. Course reports go in `reports/`, named after
their paper (`modern_2024.pdf`, `old_higher_2007.pdf`). Where to find them: [subjects.md](subjects.md#where-the-papers-are).

| Tool | Use |
|---|---|
| `.venv/bin/python tools/derotate.py PDF…` | Writes a page that the PDF turns for display (`/Rotate`) upright, in place (old Higher Chemistry's 2007-2010 schemes). The pages look as before. |
| `.venv/bin/python tools/to_a4.py PDF…` | Brings odd page sizes to A4, in place: a paper kept only as an enlargement scaled back (AH Computing Science 2018's A3, old Higher Mathematics 2007-08's schemes at 105%), US Letter centred at its own size (AH Mathematics of Mechanics 2017's scheme), landscape A4 kept. Every size the pipeline uses is in A4 points. |

Check: every year the course was sat has a paper and a scheme (no exam was sat in 2020; 2021 had resource papers
only), each with a text layer; the reports cover the years claimed.

Pitfalls:

- Take the cleanest copy. One copy can be garbled where another is clean, and the SQA's own file can be the broken
  one. scotpapers.com stamps a footer on every page ("Looking for more resources? …", in the bottom margin). The
  pipeline leaves it out (a question's regions end above the page's footer; the sheets' images cut it and their search
  text drops it: `pipeline/tools/sheets.ts`, `sheetWords` in `export-site.ts`), but prefer the SQA's copy.
- Two papers a year (Paper 1 and Paper 2) are joined into one `<year>_paper.pdf` and one `<year>_ms.pdf`, Paper 1
  first. A merged file can lack a page: compare the index's question counts of paper and scheme.
- A paper published twice (2020's papers as 2021's resource papers) comes in once, under the later year.
- Supplementary sheets go in `<year>_supp.pdf`, split off the paper where they are bound into it. Published answer
  booklets are kept as `<year>_booklet.pdf` (`tools/answer_space.py` reads each part's space from them).
- Before about 2007 most papers are scans without text, which the pipeline cannot read.
- A mirror's merged file can lack pages: jabchem.org.uk's drop blank pages, but also, now and then, a page of questions
  (AH Biology 2016 and 2018 pages 18-19, Higher Human Biology 2019 page 25, the 2020 papers never sat) and reorder a
  scheme's (N5 Biology 2025's lacked page 6). Read every paper's printed page numbers for gaps and check each gap against
  the index's totals; take a whole copy from another source (the SQA's last five years, scotpapers.com), keeping the
  item statistics a merged scheme carries at its end.
- scotpapers.com's merged papers bind the answer booklet's pages in (the cover, the answer grid's instructions); its
  older schemes and supplementary sheets can be scans without text.
- A paper can have lost material for copyright, a notice in its place ("This image has been removed for copyright
  purposes", "Case study removed due to copyright issues"). The index reads the notice: a question without its picture
  is marked `removed` and left out, even where the notice links to the picture, and a question removed whole leaves the
  paper numbering from question 2, its part's total unchecked, while its scheme may still list it
  ([../converter/2_index.md](../converter/2_index.md#removed-for-copyright)). Look at what it took: a notice worded
  otherwise is not read (search the papers for "removed"), and a picture's notice reaching no question is a problem.
- A course sheet can be one year's supplement filed twice (Higher Applications of Mathematics' `data_booklet.pdf` was
  2026's `2026_supp.pdf` word for word): compare the text, and keep one.
- An answer booklet can print question content: AH Engineering Science's worksheets (a beam's graph grid, a transistor's
  characteristics with its curves, a precedence table) are all its booklet prints but blank pages, each headed "Worksheet
  for question 2". They are the question's, so they go in `<year>_supp.pdf`, split off the booklet (`qpdf`), and the
  course takes its answer space from a like course (`answer_space_like`): a booklet with no QUESTION NUMBER margin gives
  no part a space.
- A year with half its scheme is no year: AH Statistics 2026 has Paper 2's scheme and no Paper 1's. Its paper stays filed,
  outside `Course.papers()`, and the gap is listed.
- A missing year is listed in [../known_issues.md](../known_issues.md) ("Sources"), not waited for.

## 2. course.json

`course.json` says what the course is. The pipeline reads it through `pipeline/core/course.ts` (`CourseConfig`,
`Series`), the Python tools through `tools/common.py` (`CONFIG`, `SERIES`), and `cli.ts export-site` passes part of it
to the site as the course's `profile.json` (`profile()` in `pipeline/tools/export-site.ts`: `family`, `unlabelled`,
`series`, `share_codes`, `options`, `units_short`, `exam`, `sample`, `answers`, and the sheets).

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

The course's fields:

| Field | What it is | Read by |
|---|---|---|
| `id`, `name` | The folder's name; the course's full name ("Higher Physics") | everything; the model's instructions |
| `level`, `subject` | "National 5", "Higher" or "Advanced Higher"; the subject as the course picker names it | `site/data/courses.json`, the picker (`courseWithData`) |
| `family` | The subject family: `sciences`, `mathematics`, `computing`, `technologies`, `geography`, `history`, `business`, `social`, `food_textiles` or `expressive` (those to come: [../../](../../#course-by-course)) | the kinds file, the command words, the site's profile |
| `unlabelled` | The part labels the course leaves out: `["routine", "challenging"]` (History's: every question a set type, its difficulty each candidate's own) or `["routine"]` (Geography, Design and Manufacture, Graphic Communication; [classification.md](classification.md#decisions)) | `tools/classify.py`, the site's profile |
| `series` | The course's versions, newest first (below) | everything |
| `share_codes` | The folders in the order share links pack them | the site (`codePrefixes`) |
| `options` | The multiple-choice letters as the papers print them, `"ABCD"` or `"ABCDE"`: required where a series has multiple choice (`mcq` over 0), with no default anywhere (such a course without it does not load); left out where none has (Geography, History) | the index, the structure, the site |
| `exam` | A full exam as the current format sets it (below) | the export (`sectionOf`), Practice, the builder |
| `exam_format` | The year whose exam format `exam` follows where that is later than the newest paper (2027 for the six sciences: one sitting, fewer marks); without it, the export checks each section's marks against the newest paper's (`examMismatches`) | the export |
| `sample` | Section 1's sample question for a built paper's instructions: `q`, `options`, `answer`, `changed` (the answer changed to, as the instructions show it) | `booklet.js` |
| `sheets` | The course's sheets, each `{id, title}` with `file` (a PDF in `papers/`) or `pages` (page numbers of the newest current-layout paper); `edition` and `older` (`{"to": year}`: papers up to then were sat with an earlier edition, noted beside them in Practice); `separate`: issued apart from the paper (Chemistry's data booklets), so a built paper leaves it out until switched on. A booklet's `pages` leave out its cover, publication notice and contents | the export (`sheets()`), Practice, the builder |
| `units_short` | A unit's short name on the site, by its taxonomy code | the site |
| `unit_names` | A unit's name in place of the taxonomy's | the export (`taxonomy.json`) |
| `reports_by_part` | The reports (`reports/<name>.pdf`) that comment part by part | `tools/reports.py` |
| `formulas` | `false`: the papers set no formulas. No formula is read, MathJax is not started and the maths check is skipped | the converter |
| `code_faces` | The families an older series prints code in (`["times"]`: Computing Science 2014-2017's code set in Times) | the converter's profile |
| `answer_space` | `"ruled"`: the papers rule their answer space (lines and boxes); what follows a part's ruled space belongs to the next part | the index (`afterSpaces`) |
| `unknown_faces` | `"drawn"`: text in a face the site has nothing like (a display face, a sans that is neither the body nor Trebuchet MS) is its figure's, drawn as printed; every course sets it since 2026-11-05 (the maintainer), so a new one does too | furniture (`DRAWN_TEXT`) |
| `answers` | `"booklet"`: answered in a separate answer booklet; the export needs `answer_space.json` | the export, the builder |
| `materials` | `true`: its questions draw on case studies, articles or booklets, so the model says what each marked part does with them (`uses`, `helps`, `context`). Set it before the course's batch: each question is asked once | `tools/classify.py` |
| `dates` | `true`: its answers rest on law, advice or current affairs that change (Modern Studies, Care, Health and Food Technology), so the model flags a question to rely on no longer, with a short note. Set it before the course's batch | `tools/classify.py` |
| `answer_space_like` | For a booklet course whose booklets are not published: the course whose answer spaces a mark it takes (Higher and AH Design and Manufacture take N5's) | `tools/answer_space.py` |

A series' fields:

| Field | What it is |
|---|---|
| `id` | The series' name ("current", "cfe", "old"); Browse's "Course version" filter |
| `folder`, `from`, `to` | Its papers' folder and years (either end open). Two series can share a folder by years |
| `layout` | `"current"` (the question and answer booklet with its MARKS column) or `"old"` (marks in a margin, each question's total under it) |
| `parts` | 2 when the numbering starts again in part 2 (Paper 2 or Section 2), 3 or more when it starts again in each further one (old Higher Biology's Section C; old AH Biology's 5: Sections A and B and Section C's three units), else 1 |
| `mcq` | With `parts: 2`, more than 0 makes all of part 1 multiple choice (0: two written papers, AH Mathematics); with `parts: 1`, the first `mcq` questions are multiple choice (`Course.isMcq`) |
| `written_after_mcq` | With `parts: 2`: part 1 runs on past its `mcq` questions, written (old Higher Mathematics' Paper 1: Section A's 20, Section B from 21) |
| `mcq_marks` | What a multiple-choice question is worth, where not 1 (old Higher Mathematics' 2) |
| `ticks` | `true`: its multiple choice ticks printed boxes, no letters (Photography, with `mcq` and `options: "ABCD"`): the scheme's key is read in words and matched to the options' words; an answer the scheme prints as a picture is set by hand, a `key` override in `index_overrides.json` |
| `label` | Where a question is from, `{year}`, `{part}`, `{q}` filled in ("Higher 2024 Paper 2 Q3"): the site's and the model's |
| `name` | Its name in Browse's filter and in the model's instructions |
| `short` | A short name (read by nothing) |
| `tag`, `long` | A word before the year in a question's short and long labels ("Old 2010 Q4", "Old Higher 2010") |
| `part_name` | What its parts are called ("Section": "CfE 2018 S2 Q3"; default "Paper") |
| `part_names` | Each part's name in its label in place of its number (old AH Biology: `["A", "B", "C Biotechnology", …]`, "AH (old) 2012 Section C Biotechnology Q1") |
| `scheme_parts` | The order the scheme prints the parts in, part 1 first, where it is not the paper's (old AH History 2014: `[1, 12, 2, 13, …]`, each field's Part 1 then its Part 2, the paper every field's Part 1 first) |
| `halves` | Its schemes give half marks: self-marking steps in halves |
| `calculator` | A calculator allowed: one value, or one per part (`[false, true]`); absent, allowed |
| `scheme_columns` | `{"leave_out": [titles]}`: its schemes' printed columns left out, by their titles (a first or last column: old Higher Physics' "Outer Margin", each question's total); the index fails a title it does not find ([../converter/2_index.md](../converter/2_index.md#a-schemes-columns)) |
| `left_out` | `{"q": [[part, q], …], "parts"?: [part, …], "headings"?: [titles], "marks"?: n, "sections"?: [n, …], "why": …}`: its questions the site leaves out, each paper's, every question of `parts` (old Higher History's Paper 1, essays, bound in one file with Paper 2), those printed under a section or part heading whose title says one of `headings` (the index's `context`: AH History's "HISTORICAL ISSUES", its essays), those worth `marks` or more (Higher Sociology's essay, whose number and section move by year: no number or heading names it, so check that nothing else on any paper reaches it), or those of `sections`, the index's `section` (AH Business Management's Section 1, ending at a different question by year under a heading with no title; the series needs `sections` for the index to record it): indexed and counted in the paper's totals, never converted, classified or exported (`Course.leftOut`, `left_out()` in `tools/common.py`); a question the index marks `unmapped` (it names a map extract its paper has no file of) or `removed` (printed without its picture: [2_index.md](../converter/2_index.md#removed-for-copyright)), or finds no marks for (its parts lost with a page: AH Biology 2020's Section 2 question 10), is left out so too |
| `marks` | The paper's total where the paper prints none, for the facts' check |
| `paper_numbers` | The printed paper each of its parts is, where they differ (`[2]`: Higher History's part 1 is its Paper 2, Paper 1 being essays): the course reports' "Question paper 2" comments go to part 1, Paper 1's to none (`tools/reports.py`) |
| `sections` | The exam sections its papers print as "SECTION n" headings, in order (`["core", "database", "web"]`) |
| `paper_sections` | The exam section each of its parts is, where the course's papers are its sections and no calculator tells them apart (AH Statistics: `["paper1", "paper2"]`, its older one-paper series `["paper2"]`) |
| `principles` | The series whose marking principles its papers share, where its own papers' are the same set (N5 History 2014's series `first2014`, `"first"`: 2015-17's): one set in the site's `principles.json` ([../converter/5_assembly.md](../converter/5_assembly.md#the-site-export)) |

`exam` has one of three shapes, which the site recognises by their keys (`courseSections()` in `site/js/app.js`):

- `mcq` and `written`, each `{marks, minutes}`: Section 1 multiple choice, Section 2 written (the sciences), each with a
  `name` and `short` where the papers print their own (Higher Photography's Analysis);
- `noncalc` and `calc`: Paper 1 without a calculator, Paper 2 with one (mathematics); a question takes its section
  from its series' `calculator`;
- named sections, each `{name, short, marks, minutes}`, with `or` naming the section a candidate may take instead and
  `units` naming the units whose questions belong to it on a paper that prints no section headings (Computing
  Science, Design and Manufacture), and the off-the-course topics that are not the section `OFF` is listed under (a
  question off the course takes the section naming its main off-the-course topic: Higher Geography's
  `OFF.limestone` and `OFF.succession`, physical, its other old topics human).

A new subject family also needs its kinds of task (`shared/classification/kinds/<family>.md`), its command words
(`shared/vocabulary.json` `commands.families`) and its site profile (`FAMILIES` in `site/js/profiles.js`: the command
words' and kinds' names, its booklets).

Check: every PDF's folder and year falls in exactly one series (a year no series takes is no paper of the course's:
`Course.papers()` leaves it out, as N5 History's 2014-17 until their series is read); `exam` from the course specification, not the last
paper (`exam_format` where it is a later year's: else export-site refuses an exam the newest paper's marks do not match); the papers' multiple-choice letters as `options`; `answer_space: "ruled"` where the papers rule lines or boxes to write in (Biology does, Chemistry and Physics do not: a course copied from one that does not leaves every answer line a figure of its own).

Pitfalls:

- `level` and `subject` must match the course picker's names exactly (`CATALOGUE` in `site/js/nav.js`), or the
  course's data is never found.
- A family with no `commands` entry gets the sciences' command words silently, and one with no `FAMILIES` profile gets
  the sciences' (`BASE`); a family with no kinds file stops the classification tools. A kind's code is lower-case
  letters and underscores: `case-study` never reached the model's choices (Geography, 2026-10-28), and nothing warned.
- A year whose layout the index cannot read yet can be left out of `course.json`'s series: `Course.papers()` takes only
  the years a series takes (N5 History 2014-17 for a while, old Higher Geography).
- Share links pack a question as three characters only for at most 16 folders, years 2000-2031, parts 1 and 2 and
  question numbers up to 63; any other id goes in the long `~id` form (`codeOf` in `site/js/app.js`).
- `answers: "booklet"` makes the export read `answer_space.json`: run `tools/answer_space.py` before `export-site`. A
  course answered apart needs it for the built paper's recipe too: `answer_space_like` alone gives the in-paper booklet.

## 3. The index

```
node pipeline/run/cli.ts trace --course C                 # the PDFs into the raw cache (optional: stages trace on first use)
node pipeline/run/cli.ts index --course C [papers…]       # index/<paper>.json per paper; classification/<paper>_paper.json facts the first time
node pipeline/tools/explain.ts --course C index PAPER     # a paper's questions, parts, marks, rows and problems (PAPER: modern_2024)
```

The index finds each question's number and regions, its parts and labels, the scheme's key and rows, the marks (read
from the paper and from the scheme, and checked against the printed totals), the supplementary sheets and the
credits ([../converter/2_index.md](../converter/2_index.md)). A paper's classification facts (each question's type and
marks, its marked parts with their marks) are written the first time only, when the paper has no classification file
yet and its index lists no problems; afterwards facts that differ from the classification are listed, never written.

What reading cannot settle goes in a hand file, each entry with its reason:

| File | Entries |
|---|---|
| `index_overrides.json` | `{paper: {"<part>_<q>": [override…]}}`, each override with its `why` (`pipeline/index/overrides.ts`): `{"kind": "label", "side": "paper" \| "scheme", "page", "at": [y, x], "label": "a" \| "ii" \| "a.ii" \| "A", "as"?}` a label at a place, snapped to the words printed there ("a.ii": two labels at one place; `"as": "letter"` for a ninth part's "i"); `{"kind": "marks", "part": "d.ii" \| "q", "marks": n \| null}` a part's marks (null: marked with another); `{"kind": "question", "side"?: "paper" \| "scheme", "page", "at": [y, x]}` a question's number at a place (in the scheme: a misprinted heading's). `{"kind": "top", "part", "page", "y"}` where a part's region starts on a page (its label printed level with the middle of its diagram); `{"kind": "box", "page", "at": [y, x]}` an empty box short of the answer edge that is answer space; `{"kind": "mark", "page", "at": [y, x]}` the paper's mark printed at a place off its marks column (Higher Geography 2017 Q12's "10"). An override without its `why` stops the index |
| `credit_overrides.json` | `{"<paper>_paper": {"Q14 (a)": {"to": "Q13", "why": "…"}}}`: a credit the paper numbers wrongly, moved to its question, with its why (missing: an error; one that moves no credit: an index problem; `pipeline/index/credits.ts`) |

Check, per paper: every question numbered without gaps and every multiple-choice question given its key letter (the
index lists either as a problem), every written part with a scheme row, the totals as printed,
no problems listed; a few papers opened beside their index. Then every kept question's scheme span: one with no scheme,
or several times the course's usual pages, is a scheme number misread, and no other check sees it (Higher History's
numbers in either weight, AH History's general principles "1." to "6." read as questions, 2026-10-29; found only by a
classification request's size). For a course whose questions have no parts, a question with no scheme still exports.

Pitfalls:

- The index's layout rules (where Paper 2 starts, the MARKS column, two-column multiple choice, label ranges) were
  tuned on the courses already in: expect to adjust them on another subject's first papers, as general rules.
- A question a candidate answers one of two ways ("Attempt either A or B", Biology's extended responses) has parts "A"
  and "B" (and "A.i"…), its marks one alternative's; its scheme prints the alternative's total once or a cap under each
  point's 1 ([../converter/2_index.md](../converter/2_index.md#marks-and-facts)).
- A rule changed for the new course runs on every course: `cli.ts index --all-courses --check` must show no change
  but improvements (`--check` writes nothing and fails on any change).
- Part labels key the paid classification. A paper whose part trees or marked labels differ from the committed
  index's or the classification's is listed and not written without `--accept-parts`. A few changed parts are labelled
  by hand in the classification files; a number that would need a batch run waits for the maintainer.
- A label in a garbled font nothing names is lost: it shows as a part whose marks do not add up. Name its glyphs
  ([step 4](#4-conversion)), or put the label in `index_overrides.json`.
- `index` traces every PDF in a course's folders, a series' or not: one that fails stops every paper's task at `names`
  (Higher Mathematics' 2010 scheme, a Type 3 font, failed all twelve modern papers). Look for the source with no raw
  cache file.
- A trial `index` on the run machine goes before the next sync: the sync mirrors the laptop, and the index files it does
  not find there are deleted. Before a clean index, delete the course's `classification/` too: its facts are written
  once, and those of an early, wrong index stay.
- Schemes differ by year inside one course: check the numbering forms before reading failures one by one. Old Higher
  Mathematics has "1.03" (a paper and its question) in 2007-09 and plain numbers from 2010, and 2007 has no Section A at
  all; Higher Mathematics 2015 glues a label to its number ("1(a)", "5(a).").
- A rubric can say what the question's own words do not. Environmental Science prints "Questions 9 and 10 each contain a
  choice" above "9. A … OR B …", and its case study (Higher's Paper 1) fills the page before question 1, which reads as
  no question's. Read the first page of a new paper by eye, against what the index keeps.
- A scheme with no question types must read no principles: a general principle's "… questions that ask candidates to:"
  read as a type (Environmental Science, Electronics) puts all the general principles in every question's request. Look
  at each new course's `principles` before its batch, and at one `classify.py run --dry`: a failure here is silent.
- Questions that share a part's title need that part's section too: Higher Classical Studies prints "Power and freedom"
  under Greece and under Rome, so its units name both (`context_unit`, `tools/classify.py`). A unit named as the part
  comes first (N5 Modern Studies' "Democracy in Scotland" under "Democracy in Scotland and the United Kingdom"); a unit is
  needed for a question outside the parts (its source questions: units named as the section), and one word of a part
  is too few (N5 RMPS' "Buddhism" is "World religion: Buddhism").
- A PDF can carry hidden text: N5 Applications of Mathematics 2026 MS heads each table "Question 1" at 2 pt, an
  accessibility layer. A failure that reads as a misplaced word: look at the word's size first.
- A paper numbering each part afresh is its own series: N5 Modern Studies 2014 and N5 RMPS 2014 print Question 1 under
  each part, so that year wants `parts` set as N5 History 2014-17's has it. Its index shows it as a few questions and a
  total far under the printed one.
- A rubric the vocabulary does not know shows two ways: `outside` if no question holds it, or, printed between a section's
  rubric and its first question, a case study of the section's (`sectionLeads()`, for a passage or table its questions
  share). Before a course's first `convert`, read each paper's `sources` of `n: "case"`: a rubric there goes in the
  vocabulary's `fixed`, as a phrase of the papers' (a course's own in course.json's `vocabulary`).
- A course's `vocabulary` phrases are appended, so a shared phrase that matches a row first wins, with no `until` of
  yours: N5 RMPS 2014-15's "Answer all the questions in this part …" is shared, its wrapped last line ("unit.", "Morality
  and Belief unit.") stayed content and read as a case study on every question. Name the last lines, each `whole`. Never
  name a line that hands over to a case study's questions ("The following questions are based on the case study"): N5
  Business Management's has no opening rubric, so in furniture it closed nothing and the course lost every case study.
- Where a paper and its scheme differ on a part's marks, the section's printed total decides: a `marks` override with the
  sum in its `why` (N5 Modern Studies 2015 Q17's scheme says 8, N5 RMPS 2022 Q22's 4; only the paper's add up).
- A scheme's first row can drop its part's label ("1." for "1(a)", N5 Psychology 2015): a `label` override on the scheme at
  the number, as AH Mathematics' 2015 Q15.
- `left_out` by `q` is the series', every year's. An essay that moves between sections takes `marks` (Higher Sociology's,
  20 or more); a section with no title takes `sections` (AH Business Management's Section 1).
- A question printed with no marks (Higher Philosophy 2016's essays, under "SECTION 3 — 20 marks") takes them in
  `index_overrides.json`; a removed question ("This question has been removed due to copyright issues", old Higher
  Business Management 2013) goes in `left_out`.

## 4. Conversion

```
node pipeline/run/cli.ts convert --course C                   # every question, once, to see what fails
node pipeline/run/cli.ts convert --course C --failed [stage]  # after each fix: only what failed (and what never ran)
node pipeline/run/cli.ts compare --course C                   # drawn by the site's core and compared with the print
node pipeline/run/cli.ts serve                                # the review page, http://127.0.0.1:8770/
node pipeline/tools/explain.ts --course C ID [glyphs | rows | claims | reset | why SELECTOR]
node pipeline/tools/regress.ts save pre-C --all-courses --pages --measures   # a reading change's baseline; diff pre-C after
```

The loop: group what fails by stage (`spec`, `claims`, `export`, `coverage`, `layout`, `spacing`, `structure`,
`reset`, `maths`) and cause; take the commonest, look at one example with `explain.ts`, write the rule, convert the
failures again. When a block of fixes is done, run every course and read each difference in the other courses: each
must be an improvement. The baseline is every course's `pipeline/reports.sqlite` copied before the first change, its
stage reports and comparison read against the run's after, question by question
([../converter/overview.md](../converter/overview.md#checking-a-change)).

| Hand fix | File | When |
|---|---|---|
| A glyph's name | `shared/glyph_keys.json` | A glyph nothing names fails coverage ("unnamed"). `node pipeline/tools/names.ts --course C` proposes names by shape (`--write` puts them in `glyph_keys.json` for review in git) |
| A one-off of the SQA's | `corrections.json`, `{"corrections": [{q, doc, page, text, at, show \| track, why}]}` | A difference made by hand in that one place, with a visible problem and no general handling: `show` a misprint's text to read, `track` a word printed tighter than sqa-font sets it that otherwise runs into a line (`pipeline/core/corrections.ts`). Pinned to its glyphs; one that matches nothing fails its question's export |
| Something printed left out of place | `moves.json`, `{id: [{side, page, box, dx, dy, why}]}` | What a question prints inside a box (page coordinates, pages from 0) drawn moved by dx, dy pt: whole objects inside it in their frame, a figure's ink inside it within the figure's file; the comparison replays the print moved too (`pipeline/assemble/moves.ts`). With `drop: true` in place of dx and dy, what prints there is left out: print a hand-set text takes over (a dash drawn as a line where `text_overrides.json` sets the text's own) |
| Words the print lost or misprinted | `text_overrides.json`, `{id: [{piece, after \| was, nth?, runs, w?, why}]}` | Text a printed paper cut off, so nothing of it is in the PDF, after the run ending `after`; or a misprinted run's words (`was`, the run's whole text or a formula's LaTeX; `nth`, which of several alike, from 1 in the frame's order) in its place, where `show` cannot give them letter for letter; `w` its text's width, where a line printed stretched word by word is joined (`applyOverrides` in `pipeline/assemble/question.ts`) |
| Outline characters | `outlines.json` | Characters printed as outlines or pictures, accepted on the review page's Outlines tab; `node pipeline/tools/acceptreadings.ts C` accepts the readings read surely (whole, well, in a line of text), unreviewed |

Three things that cost time on the mathematics courses:

- **`acceptreadings.ts` is a step, not a clean-up.** A paper's formulas printed as pictures or outlines come out as gaps
  until it has run, then a convert; run it again after any change to the reader (an `auto` reading follows it).
- **Diff the LaTeX, not only the counts.** A rule can raise every count and still eat a formula's first digit. Compare
  each question's formulas with the baseline's and read the changes, in the courses you did not mean to touch first.
- **A merged question stops converting.** What `identical.json` drops keeps its old rows in `reports.sqlite`, so a
  failure there may be stale: a run's own rows carry its number (`report.run`).

Check: coverage and structure pass on every question; maths, layout and re-setting on all but a few, each named in
[../known_issues.md](../known_issues.md) with its cause; every other course no worse than at the baseline; the
comparison run and its flags read on the review page.

Pitfalls:

- A check can pass a misreading: read a sample of the new course's LaTeX, and every formula a change adds or alters,
  not only the checks' totals.
- A rule right for the new course can move another course's output.
- A rule over every drawing of a page meets pages of thousands of strokes (graph paper): look items up through an
  index, rule out by size first, and time the partial runs.
- A word list grown for one course can swallow another's content: words that only mean something together go in as a
  pair.
- A face the face table (`shared/vocabulary.json` `faces`) does not name is read as `other`, a display face: add the
  new subject's fonts to it.
- New papers bring new kerning pairs and widths: rebuild sqa-font (`tools/sqa_font.py`; look at every changed width
  and lost pair), then `tools/mathjax_glyphs.py` and the tests ([../fonts.md](../fonts.md#after-a-rebuild)).
- A new subject brings what the pipeline takes for granted ([below](#what-the-pipeline-takes-for-granted-about-a-paper)):
  read its first full run with that list in mind.
- The stage reports pass what only the comparison sees: compare the new course in its first full run, not after its
  review. History's and Geography's first comparison (2026-10-29, after their export) found three defects across whole
  courses: schemes showing "14." where "Question 14" is printed (322 AH History questions), two-digit marks past the
  sheet's room for a digit (357 overruns), and scheme tables' sides lost on continuation pages (68 schemes).
- Count a course's figure files by paper after its first convert: a year of many more than its neighbours is ruled lines
  kept as figures. N5 Sociology's and N5 Psychology's papers to 2017 rule answer lines the later ones, in an answer booklet,
  do not: 337 figures in one course until `answer_space: "ruled"`, which harms the years with no lines.
- A scheme set in Word in the house face prints unkerned: as a font source it would cost sqa-font its kerning pairs
  (N5 Geography 2025's 73 "Award" unkerned against nine kerned "Aw"), and its lines sit off the layout. The font build
  and the converter decide such a document once (`unkerned()`, `houseKern`).
- A long column title wraps its middle words onto a line of their own ("General Marking / Instructions for this type
  / of question"): the titles take a long title's middle words (N5 Geography 2016).
- A run that prints nothing and uses one core is stuck in one worker, usually on one document: a timed-out worker keeps
  nothing, so every question of that document repeats the wait, each "over 60 s in measures:…", the label only the last
  one set. Look at the threads (`top -H`), then time the document's pages (AH Mathematics of Mechanics 2024 MS's page 21 looped for
  ever in `extent()`). `--verbose` shows progress; `--sample` prints only at its end.
- A multiple-choice question whose options are not found fails the structure check. Letters set where the reader
  does not look for them (inside a table among chemical symbols, labelling a graph's curves) need a general rule.
- `corrections.json` is for one-offs only: never a pattern of the papers (a tracked paragraph, a raised full stop, a
  figure's labels set on another kerning table) and never a converter weakness. Spacing the site does not follow that
  runs into nothing is left as the site sets it, and flagged.

## 5. The classification

The Python tools take the course from `COURSE=<course>` in the environment, required: without it they stop with a
usage line. The tools, files and checks are in [classification.md](classification.md).

1. **Topics** in `taxonomy.md` from the course specification: its units (`### CODE — Name`) and topics
   (``- `UNIT.topic` — Name``), an `OFF` unit for an older course's content no longer on it, a `SKILLS` unit for the
   skills a part tests beside its content.
2. **Relationships** (where the course has a relationships sheet, data booklet or formulae list): a code for each
   line, and its LaTeX or words in `relationships.json`.
3. **Course reports:** `tools/reports.py` reads those named in `reports_by_part` (check `--show` line by line); prose
   reports are read by hand into `reports/prose.json`, what parts were meant to be into `reports/intended.json`;
   `tools/itemstats.py` reads the schemes' item statistics.
4. **Routine and Challenging** sections of `taxonomy.md`, from the reports. A mathematics course aims its non-routine
   share at Dynamic Maths', counted by parts.
5. **Identical questions:** a question set again in a later year is listed in `classification/identical.json`, the
   newest series' copy kept. No tool finds them: compare the papers by hand.
6. **A test run** (paid, Batch API, Sonnet 5.5) of two or three papers (a recent one, a prose-report year, an old
   series), after `classify.py run --dry`; then `classify.py report` and the review page's Labels side, and the
   definitions adjusted by general rules. The test papers keep their answers.
7. **The full run** on the rest, `classify.py merge`, `tools/itemstats.py` and `classify.py challenging --apply
   --stats` (the doubtful parts it lists decided with `--set` or `--keep`), then `tools/check.py`.

Check: the test's agreement with the part-by-part reports and the item statistics; each paper's non-routine share
against the other courses'; after the full run, `classify.py challenging` empty but for parts kept by hand,
`check.py` clean.

Pitfalls:

- The test run tests the wording, and the wording decides the labels. Compare each paper's non-routine share with its
  neighbours' at once: Higher Engineering Science's first test came back 36-55% (Higher Physics 12%) because its Routine
  section called any chain "not broken down" non-routine, and the rewrite overshot to 0% at N5 by calling a set task
  routine "however few manage it", against `fields.md`'s own rule for the borderline. Give a course its set tasks by
  name, say what marks out grade A, and state the share to expect. Test again on papers not yet asked, never the same
  ones; the papers asked under a wording later changed are corrected by hand.
- Topics must be the specification's content, not a summary of it. A term missing from the list reads as off the course:
  Higher Environmental Science's first test put carrying capacity and population growth off the course, both in the
  specification a dozen times over. Check every `partial` and `no` against the specification's text (`grep`) before it
  is merged; the same check found obsolescence and sustainable development wrongly off, and CAP and tides rightly so.
- Check each part's unit against the section it is printed in. Higher Sociology's questions naming theories went to
  `HUMAN.theories` wherever they were printed (four of its 60, under Culture and identity and Social issues); a course
  with `context` is held to its unit by rule, one without is not.
- `dated` on a course of current affairs flags the scheme's examples unless told otherwise: N5 Modern Studies' first test
  flagged 11 of 41 questions, 2025's among them, for a past Prime Minister or a source's figures, some notes guessing at
  what changed. Say in the course's Topics what dates a question there: its premise or the answer asked for, not an
  example. Read every note of the test before the full run: the site shows them.
- Tell a `dated` course what last changed, by name and year, and read every note against the scheme: Health and Food
  Technology's first test flagged 2024 and 2025 papers for advice "since revised", a guess at a change that never came, and a
  note can be half right (Higher Childcare 2019's calls a real Act unreal). The Topics now give the change (the Eatwell Guide
  and the Scottish Dietary Goals of 2016), and a note must name what changed and to what.
- Read the request a sheet course sends: `SUPP_TEXT` once cut a sheet at 1,500 characters, less than Higher Environmental
  Science's case study alone, and its sources behind it were lost to the model. `classify.py run --dry` shows it.
- A report's coursework can pass as the paper's: N5 Health and Food Technology's "1(b) Generating ideas" is the assignment's,
  under "Assignment" or "Component 2: assignment". Read the `--show` of any course with coursework for a comment that is no
  question's.
- Count the parts the reports were read for, year by year, before `challenging --apply`: a report that opens each comment
  with its task ("Stating a role of Scottish Forestry. Few candidates …") read no band at all, three years of Higher
  Environmental Science's, and nothing said so but "comments read no band". A change to `reports.py` is checked on the
  courses in the bank by running the unchanged code beside it: their `course_reports.json` can be behind their index
  already, and a diff against git alone blames the change for that.
- `challenging`'s `--set` and `--keep` take their keys after one flag: repeated, only the last counts. Check the list ends
  empty.
- An answer can come back without one of a question's parts ("answered in part"): label that part by hand, as its
  sibling's are, rather than asking again.
- Compare question stems with their sources before listing an identical question: Classical Studies' stems repeat word
  for word from year to year ("Compare this modern view of heroism …") over different sources; of the courses of
  2026-10-30 one question in about 900 was truly set twice (N5 Electronics' soldering question).
- Batches can wait an hour or more: `run` and `collect` wait (an hour by default, `--wait S`) and keep the
  instructions' cache warm meanwhile. Cancelling a queued batch is free.
- Wrong labels are fixed by hand in the classification files, the field named in the part's or question's `fixed`,
  never by another run.
- The model reads the development export: convert the course before classifying it, and classify after the part
  trees are settled.

## 6. Export and the site

```
COURSE=C .venv/bin/python tools/answer_space.py   # a booklet course's answer spaces (answers: "booklet")
node pipeline/run/cli.ts export-site --course C   # site/data/<course>/, the course listed in site/data/courses.json
.venv/bin/python site/build.py                    # the site, into site/build/ (each course's size printed)
npm test                                          # the core, the site walked, the fonts check
npm run test:editor                               # the whole question editor
```

- The export reads the development export, the index files, the classification and `course.json`
  ([../converter/5_assembly.md](../converter/5_assembly.md)). A course stays out of `site/data/courses.json` while any
  of its kept questions is unclassified.
- The site's profile (`site/js/profiles.js`): the course's own facts over its family's over `BASE`
  ([../site/overview.md](../site/overview.md#a-course-on-the-site)).

Check: `npm test` and `npm run test:editor` pass; the course's Browse, a question's page, Practice (a custom set, a
full exam) and the paper builder's booklet and scheme looked at in the browser; for a course with supplementary
sheets, one in Practice, on its question page and in a built paper, and a word printed only on a sheet found by
search; every question and scheme of the course opened once, watching for page errors (`npm test` walks the site's
pages, not every question).

Pitfalls:

- A course whose exam has a new shape (no multiple choice, sections to choose between, two written papers) meets the
  site's assumptions about sections, full exams and booklets: walk every page with it.
- New command words change the other courses' labels too: list the sentences they match on every course first.
- A question set again in a later year is one question on the site, the copy kept with the others' sources in its
  `also_in`, but only when `identical.json` lists it.
- Photographs and renders weigh most. The converter draws a picture down to the site's density (`SITE_PX`, 8/3 px a
  point, `pipeline/render/pictures.ts`), but a course of many (Graphic Communication's) still has the heaviest paper
  files: compare its build sizes with a like course's.
- A part printed in another's frame (its content crossing their border) is drawn with that frame: look at one kept
  alone in Practice and in a built paper.

## Finishing

- Docs: the course's line in [subjects.md](subjects.md#the-courses-in-the-bank), every question left failing with its
  cause and every missing paper or report in [../known_issues.md](../known_issues.md), and this guide when the course
  taught something new.
- The review: each course goes over the review page before it is published. A side the comparison cleared whole
  needs no look; the review does not hold up the next course.
- Commits, one per block (index rules with the course's data, converter rules, the classification, the site, the
  docs), each saying the checks' numbers, the classification's agreement and cost, and what is open.

## What the pipeline takes for granted about a paper

Where a subject unlike those in the bank would break it first:

- **Fonts:** a maths face that is not the document's body face is maths; text set in Times beside a sans body is read
  as formulas unless the course names Times as a code face. MathType's anonymous subsets are told apart only by their
  glyphs. A face the face table does not name is a display face.
- **Labels** (`shared/vocabulary.json` `labels`): parts (a)-(h), sub-parts (i)-(viii), items (A)-(F) and (I)-(IV);
  questions numbered "1." or "1," at the start of a line, or headed "Question 1" on a line of their own (G13: the
  social subjects').
- **Page layout:** question numbers in the left sixth of the page (left of 0.16 of its width, or 0.45-0.58 in a
  two-column page's right column); the current layout's marks standing alone right of three quarters of the page's
  width (its "MARKS" header in the page's top tenth); the old layout's marks right of 0.85 of it; Paper 2 found by a
  page saying "Paper 2" and "Total marks" once Paper 1's questions are seen, or by the numbering starting again at 1;
  the paper's sections by their "SECTION n" headings.
- **Answer space** (ruled courses): answer lines and boxes reach `EDGE`, 0.75 of the page's width
  (`structure/answers.ts`); a portrait, one-column page. A landscape page or a ruled left column never does: measure
  them against their own column first.
- **Marking instructions:** a table per question, a row per part, drawn as printed
  ([../site/rendering.md](../site/rendering.md)). Schemes written as prose (the social subjects') need a new row
  model.
- **Multiple choice:** one letter per option from `options`, in one or two columns or beside a table's rows; the key
  a page of "N." lines each followed by a lone letter.

## Decisions

- **No script chains the steps.** Every step needs looking at by hand, so a script launching them would save little;
  the guide's checks and pitfalls are kept current instead.
- **Only questions practised one at a time come in** ([subjects.md](subjects.md#what-the-site-leaves-out)).
- **One rule for every document.** A per-document value only where the cause is a real per-document setting, named.
  Hand files hold one-offs with a visible problem, never patterns.
- **The classification is the only paid run**, once per question, every request through the Batch API however long
  it takes; a few changed parts are labelled by hand, a batch's worth waits for the maintainer.
- **No model reads formulas.** `maths_model.json` stays set aside, read by nothing, and may only serve as a check,
  each answer checked against its print first.
