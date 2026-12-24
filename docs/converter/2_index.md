# The index

`cli.ts index` reads each paper's question paper, marking instructions and supplementary sheets, through the page model
and measures of [1_reading.md](1_reading.md), and writes one committed file a paper, `courses/<c>/index/<paper>.json`:
its questions and their regions, the multiple-choice key, each written question's scheme area and rows, its part tree
with labels and marks, the sheets and the credits. The converter converts exactly those regions. Part labels key the
classification, so a run that would change a part tree writes nothing for that paper without `--accept-parts`.

Contents:

- [The command](#the-command)
- [Frozen papers](#frozen-papers)
- [What a run changes](#what-a-run-changes)
- [Files](#files)
- [The index file](#the-index-file)
- [Rules and their tags](#rules-and-their-tags)
- [The document view](#the-document-view)
- [Questions](#questions)
- [The scheme](#the-scheme)
- [Part labels](#part-labels)
- [Parts and scheme rows](#parts-and-scheme-rows)
- [Settling the regions](#settling-the-regions)
- [Marks and facts](#marks-and-facts)
- [Supplementary sheets](#supplementary-sheets)
- [Maps](#maps)
- [Marking principles](#marking-principles)
- [Credits](#credits)
- [Removed for copyright](#removed-for-copyright)
- [Questions on software](#questions-on-software)
- [Overrides](#overrides)
- [The spec reader](#the-spec-reader)
- [Layout definitions](#layout-definitions)
- [The layout reader](#the-layout-reader)
- [Checking the regions](#checking-the-regions)
- [Pitfalls](#pitfalls)

## The command

```
node pipeline/run/cli.ts index --course C [papers…] [--check] [--accept-parts] [--workers N] [--verbose]
node pipeline/run/cli.ts index --all-courses [--check]
```

| Option | Effect |
|---|---|
| `papers…` | paper keys (`modern_2023`); default every paper with a question paper and a scheme that isn't [frozen](#frozen-papers) |
| `--check` | writes nothing, and exits 1 when any paper's index would change |
| `--accept-parts` | writes papers whose part trees or marked labels changed |

Each paper is one task on the pool (`indexPaper()`, `index/run.ts`). A series marked `"ready": true` in the course's
`layout.json` is read by its [layout definition](#layout-definitions); the rules read every other series. The main
thread then, paper by paper:

1. prints its problems (marks that disagree, missed labels, credits naming nothing, a number missing from a run, a
   question the key has no letter for, a picture's notice reaching no question);
2. compares the facts with `classification/<paper>_paper.json`, reporting "facts differing"; where that file does not
   exist and the paper has no problems, writes it (`[{part, q, type, marks, parts: [{label, marks}]}]`,
   [../courses/classification.md](../courses/classification.md));
3. compares the text with the committed file and lists [what changes](#what-a-run-changes);
4. refuses a paper that isn't as its layout definition says, whatever the options;
5. where the part trees changed (`treeChanges()`), lists the changes and refuses the paper without `--accept-parts`;
   otherwise writes it if its bytes change.

It exits 1 when a task failed, `--check` found a change, or a paper was refused. Problems and differing facts alone do
not fail it.

It counts the [frozen papers](#frozen-papers) it leaves out. When one is named, it names it, does nothing and exits 1.

**The gate.** `treeChanges()` compares each question's tree with the committed index, and its marked labels with the
classification file's. Any difference changes the classification's keys.

## Frozen papers

A paper is frozen when it has an index file, its series' id in `course.json` isn't `current` and its layout definition
isn't `ready`. The index file is then data: no command writes it, and a change to the rules never reaches it. The convert
and `export-site` read it like any other. Its entries in `index_overrides.json` stay, since later stages read the `content`,
`box`, `mark` and `blank` kinds.

To correct one:

1. Edit `courses/<c>/index/<paper>.json`. `page` counts from 0, and a `rect` is [left, top, right, bottom] in points from
   the page's top left. A scheme row's area is in both `scheme.regions` and `scheme.rows`.
2. Run `node pipeline/tools/regions.ts COURSE --paper PAPER`, and check that it no longer lists the lines you added.
3. Convert the course.

A changed part label or a new question changes the classification's keys too
([../courses/classification.md](../courses/classification.md#when-the-index-changes-a-part)).

## What a run changes

`indexChanges()` in `index/changes.ts` compares the new index file with the committed one, and gives a line for each
difference, by question:

- the words, drawings and pictures that a region gains or loses, furniture apart
- a region added, dropped or moved to another page
- any other value that differs, such as a part's marks
- how far the edges of a question's regions move, on one line

```
2_3 scheme rows a.i: loses "(a) (i) (Chemical) energy …" (24 words)
2_3: edges move by up to 5.09 pt (scheme regions), 42.36 pt (scheme head)
```

## Files

| File | What it does |
|---|---|
| `index/run.ts` | `indexPaper()`: one paper's index and facts; `treeChanges()` |
| `index/changes.ts` | `indexChanges()`: what a run changes in an index file |
| `index/open.ts` | `openDoc()`: a source opened as a document view |
| `index/doc.ts` | `ixDoc()`: the document view |
| `index/questions.ts`, `numbers.ts`, `questionregions.ts` | a paper's questions, numbers and regions |
| `index/headings.ts`, `sources.ts`, `studies.ts`, `choices.ts` | headings, History's sources, case studies and lead-ins, choices |
| `index/scheme.ts` | the key and each written question's scheme area |
| `index/labels.ts`, `parts.ts` | label tokens and the tree; a question's parts and scheme rows |
| `index/regions.ts` | the regions as converted |
| `index/schemegrid.ts`, `columns.ts` | a scheme page's columns; columns left out |
| `index/marks.ts`, `facts.ts` | the one marks reader; each question's marked parts, totals checked |
| `index/supplements.ts`, `maps.ts`, `principles.ts`, `credits.ts`, `removed.ts`, `software.ts` | sheets; maps; marking principles; credits; copyright removals; software questions |
| `index/overrides.ts`, `write.ts`, `spec.ts` | hand fixes; the file; the converter's input |
| `index/held.ts` | what the file holds of the printed pages |
| `structure/answers.ts` | ruled answer space, which the parts' boundary pass needs |

Inputs: the paper's `_paper`, `_ms` and `_supp` sources, `course.json`, `shared/vocabulary.json` (`labels`, `index`),
`index_overrides.json`, `credit_overrides.json`, the classification files and the committed index files.

## The index file

`courses/<c>/index/<paper>.json`, committed. Coordinates are PDF points rounded to 0.01, pages 0-based, keys in
canonical order (`indexText()`). A file of another `format` reads as none.

```json
{
  "format": 1,
  "paper": "modern_2023",
  "sources": {"paper": "modern_2023_paper", "ms": "modern_2023_ms", "supp": null},
  "numbers": {"style": {"face": "sans", "bold": true}, "x": {"0": 61.98, "1": 60.28}},
  "key": [["1", "D"], ["2", "D"]],
  "questions": [
    {"part": 1, "q": 1, "type": "mcq", "marks": 1, "page": 2, "box": [63.67, 116.45, 73.7, 127.45],
     "regions": [{"page": 2, "rect": [24, 116.45, 571.28, 416.2]}], "text": "1. The letters X, Y, and Z …", "section": null},
    {"part": 2, "q": 3, "type": "written", "marks": 6, "page": 25, "box": [66.5, 75.75, 76.54, 86.75],
     "regions": [{"page": 25, "rect": [24, 75.75, 534.17, 779.7]}, {"page": 26, "rect": [24, 86.75, 534.17, 584.9]}],
     "text": "3. Information about some satellites … | (b) UKube-1 has …", "section": null,
     "stem": [{"page": 25, "rect": [24, 75.75, 534.17, 287.99]}],
     "parts": [{"label": "a", "parent": null, "regions": [{"page": 25, "rect": [24, 287.99, 534.17, 779.7]}],
                "lab": {"page": 25, "box": [87.87, 290.99, 100.95, 301.99], "text": "(a)"}, "marks": 2}, …],
     "scheme": {"regions": [{"page": 8, "rect": [0, 80.02, 595.32, 808.35]}],
                "head": {"page": 8, "rect": [42.6, 44.88, 553.44, 79.92]},
                "rows": {"a": [{"page": 8, "rect": [0, 80.42, 595.32, 269.18]}], …},
                "labs": {"a": {"page": 8, "box": [78.36, 85.63, 92.25, 96.67], "text": "(a)"}, …}}}
  ],
  "choices": [{"part": 1, "k": 1, "of": [[1], [2]]}],
  "supplements": [],
  "credits": {}
}
```

| Field | What |
|---|---|
| `sources` | the paper's source names; `ms` and `supp` null where none |
| `numbers` | the numbers' style and column per page parity. A record only: assembly takes each question's number edge from its own number |
| `key` | the multiple-choice key |
| `questions[]` | `part`, `q`, `type` (`mcq` or `written`), `marks`, `page` and `box` (the number), `regions`, `text` (for search and `explain`), `section`, `title` (a heading's title), `context` (`{section, part}` titles, G15), `sources` (`{n, regions}`, G16), `lines` ([Line references](#line-references)), `removed`, `part_totals`, `marks_apart` (its mark printed only in a rubric or heading), `answer_pages` and `answer_area` (G17), `whole` (a passage translated whole), `unnumbered` (a piece of writing numbered by none) |
| `stem`, `parts[]` | the stem's regions and each part's `label` (joined by ".": "b.ii.A"), `parent`, `regions`, `lab`, `marks` (null: marked with others or printing none). Stem and parts partition the question's area |
| `scheme` | its area `regions`, `head` (the header row), `rows` (keyed by label), `labs` |
| `choices[]` | `k` of the groups `of` are answered (G14); the totals and the exam check leave the rest out (`unanswered()`) |
| `supplements[]`, `maps[]`, `principles[]`, `credits` | [Supplementary sheets](#supplementary-sheets), [Maps](#maps), [Marking principles](#marking-principles), [Credits](#credits) |

Parts whose content crosses their border are merged by the converter ([3_structure.md](3_structure.md)), not here.

## Rules and their tags

The code's comments tag the index's general rules:

| Tag | Rule | Where |
|---|---|---|
| G1 | a question number: where it stands and what follows it | `numbers.ts` `candidates()` |
| G2 | the numbers' style: the face the first three consecutive numbers share | `findQuestions()` |
| G3 | where a series' Paper 2 starts | `findQuestions()` |
| G4 | a region holding nothing outside furniture is no region | `empty()` |
| G5 | row rules: level rules spanning 100 pt, 80% drawn | `doc.ts` |
| G8 | set-up lines naming several questions go with the first | `setUp()` |
| G9 | the marks column and what counts as a mark | `doc.ts`, `marks.ts` |
| G10 | each page's content area | `buildPage()` |
| G11 | two-column pages | `divider()`, `twoColumn()` |
| G12 | a line's ink top | `inkTop()` |
| G13 | a "Question n" heading as a number | `heading()`, `scheme.ts` |
| G14 | the choices a paper gives | `sections()`, `choices()` |
| G15 | section and part headings | `headings()`, `choices()` |
| G16 | History's sources | `readSources()` |
| G17 | the answer pages after the questions, and the questions sent to them | `answerPages()` |
| Rule A | a continuation region starts under the page's furniture | `regionsFor()`, `writtenRows()` |
| Rule B | a boundary never cuts an item; B4: a drawing past its region widens it | `clear()`, `regions.ts`, `reach()` |

## The document view

`ixDoc(doc, measures)` is the index's view of a document, each page built on first use.

**Words.** A page's words come from its lines, split at spaces, gaps of `WORD_GAP`, and a glyph stacked on the one
before. So a raised point joins its digits and scripts stay with their base. `IxWord` has text, box, glyph ids, family,
`bold`, size, `furn`, `row`, `level`.

**The content area (G10).** `top` starts 2 pt above the paper's "MARKS" header, else the document's usual one, else at
3% of the height, and goes down to the bottom of any furniture over the page's first content, in the top 30% and left of
0.7 W. It never passes the first content. A scheme's "(continued)" line of cells is a band of furniture
([1_reading.md](1_reading.md#furniture)), so content starts under it. `bottom`: the footer line with a "[Turn over" left
out.

**Row rules (G5).** `page.rules` from `rules().rowRules(100, 0.8)`. `rowRuleAbove(page, y, reach = 16, x?)` is the
lowest within reach above y, crossing x when given.

**Ink tops (G12).** `inkTop(ix, page, top, x0, x1)` climbs from a line's top through the page's ink: glyphs (with ink)
outside furniture, small drawings (`TALL`), and larger shapes across the line only. A box counts when it overlaps the
top, within `REACH`; a loose box (a small glyph alone, a drawn shape) when it touches within `TOUCH`. A stacked script
fraction counts as one box (`STACK`), so a line climbs to its numerator. It repeats until nothing rises.

A part's start climbs over its label's line only as far as that line's text runs (`textEnd`), to the first gutter wider
than `TEXT_GUTTER`: a figure past it is no part of the line.

**Marks columns (G9).** Measured once with the document's measures (`measureColumns()`, `DocMeasures.columns`).

| Layout | Column |
|---|---|
| Current | `marksEdges()`: per parity, the right edge lone 1-2 digit words past 0.75 W share on most pages |
| Old | `marksCentres()`: per page, the centre lone digits past 0.85 W share, or under its "Marks" heading; else that heading's centre. `marksTops()`: a heading part way down tops its column |
| Schemes | `maxColumns()`: per page, the "Max mark" column ("Max" over "mark"; old Higher Physics' "Inner Margin"); a page without one takes the page before's where a mark stands alone in it |

A number is lone (`alone()`) when no word on its line ends close before it.

**Two-column pages (G11).** `divider(page)`: vertical strokes in the middle fifth at one x, a sixth of the page tall and
crossed by no word; the longest wins, and its stretches are the page's bands. With none, the widest uncrossed gutter
nearest the middle.

## Questions

`findQuestions(ix)` finds a paper's numbers in reading order and gives each its regions.

**Candidates (G1).** A word in the number zone (left of 0.16 W, or 0.45-0.58 W in a right column) that is one or two
digits and "." or ",", or digits and "." glued to the first word. Nothing to its left; a word must follow within 45 pt,
or nothing within 100 pt, or the number is bold. "1. (continued)" is none. A `question` override puts one at its place.

**Headings (G13).** "Question 3" at a line's start in the zone is a number when nothing follows but a mark, or a title
after a dash or colon, kept as `title`. Never a "(continued)" line, a contents line ending in a page reference, an
acknowledgement, a rubric's list of choices, or a titled line of a cover (one alone on its line counts: N5 French 2023's
"Text 1" under its paper's total). No number or heading under an "ACKNOWLEDGEMENTS" title is one. The word is the
course's `questionWord` (N5 French's "Text"). The number's box is the two words; the slot keeps the
printed form ([../format.md](../format.md#slot), `form`). "Question" alone at the margin after a "PART X —" heading is
that part's one question, numbered by its letter (AH English's Textual Analysis). A rubric telling the candidate to
translate the passage under it (`translate`: "Read the following passage carefully, … then translate all the Latin
sections into English"), on any page, even one repeating its cover's total, is a question of its own, `whole`: numbered
by the "SECTION n" heading above it in its paper, else 1, with no number box. Its parts are the scheme's blocks
([Parts and scheme rows](#parts-and-scheme-rows)).

A piece of writing with no number, where none has been printed since the last cover and none follows on its page, is a
question of its own: its length (`writeTask`, "approximately 120–150 words", "150–200 characters", "Ecris 120–150 mots"; an em dash counts as
the en dash)
ends it, and it starts at the first line after a cover's "Total marks — N", a "SECTION n" heading, a paper's heading in
capitals with its marks ("WRITING — 30 marks"), a "Choose one of the following" rubric, an "OR" line or the task before.
A task never runs on from a cover to the next page: a cover's rubric ("Attempt Part 1 and Part 2.") starts none, while a
task page printing the total over the task and no "MARKS" (N5 French's Writing) counts as a cover and keeps its task. A
length in the rubric under "Attempt ONE task only", before the next line in bold, is that rubric's ("… for the task you
choose": Higher ESOL's Part 2). It is numbered by its place after the last cover or section heading (N5 French's
Writing; Higher French's two scenarios, one chosen), and recorded `unnumbered`.

**Two-column pages.** `twoColumn()`: a page of an old-layout series with multiple choice where a right-column candidate
is a multiple- choice number and none is past them. Elsewhere only the left zone counts. With no drawn divider,
`numberedBand()` tells a band of columns by its numbers.

**Style (G2) and sequence.** The first three consecutive numbers in one face and kind set the style; a number of the
other kind is never one, unless it is a heading of the expected number that no other number on its page repeats (Higher
ESOL 2023's "Question 17: Match each person …"). A number in another face counts only when it is the expected one and a
part label follows; in another weight only when expected. Accepted numbers run from the expected one to 3 past it. A
number `INDENT` right of the last is a step inside a question, unless it is the expected one, first on a later page,
with the next number under it at its x and none counting up to it (a page set right round a passage's line numbers, N5
English 2016).

**Paper 2 (G3).** A series with `parts: 2` starts Paper 2 at a page (fifth or later) whose text matches `paperTwo` and
`paperTwoWith` once Paper 1's `mcq` questions are seen, or at a restart at "1." once half of `mcq` are seen. A file
binding its printed Paper 1 second names that cover's words in the course's vocabulary, `paperTwo` (Higher Philosophy's
"Paper 1", Higher History's "British, European and"), for the paper and the scheme alike; its `paper_numbers` and
`part_names` say which printed paper each part is. `parts: 3` or more starts each part at the next restart. `course.isMcq()` says which numbers are multiple choice.

**Covers.** Before the first number, a page matching `cover` is skipped, and so is an answer grid's page of instructions
(`grid`).

**Regions.** Each question runs from its number to the next's, page by page:

- **The top**: the ink top (G12) of its number's line; on a continuation page the content area's top (rule A).
- **The bottom**: the next question's top on the same page and column, moved clear of any item it would cut (rule B,
  `clear()`); else the content foot. A "[Turn over" or "[END OF …" inside ends it.
- **Columns.** On a two-column page a region spans its column within its band. On a current-layout page, 24 pt to the
  "MARKS" header's right edge or the body's; on an old-layout page the whole width.
- **Pages.** "BLANK PAGE" is skipped. A part's last question ends where a line of a page's furniture matches `ends` or
  `pageEnds`, or a page has fewer than 8 words, and never runs onto the page the next part starts on.
- **Sections and parts.** A question ends at the next section's or part's heading: what a section prints before its
  first question is no question's. A mark in the marks column on the heading's line is the question's before it, a
  region of its own (Higher History 2021 Paper 1 Q32's "22").
- **Empty regions (G4).** A continuation region with nothing outside furniture is dropped.
- **Widened.** On a two-column page a region at the outer edge reaches glyphs up to 30 pt past it.
- **Reach (B4).** A drawing or picture centred in the region but printing past its sides or foot widens it.

**Set-up lines (G8).** "Questions 24 and 25 refer …" (`setupHead`, numbers joined by "and", "to", a dash or commas,
then a `setupVerbs` word, a colon, or the first named numbered on the next line: ESOL's "Questions 5–7: Choose …")
above the first named question goes with it; the others named take a first region from there to its number line, and
the question before ends above the line, keeping no empty strip of a page it runs on to. On a two-column page a block
running over the gutter (`overGutter()`) spans the page. A line above a part's question 1 matching `ahead` starts that
question. A lead-in (`leadIn`) on the line over a question's number, or wrapped over the two, starts that question, and
the question before ends above it, keeping no empty strip of a page. It is a line sending the reader to the material:
"Consider Letter 6 by Cicero (Prescribed Text, page 05).", "Re-read lines 12–18.", "Now consider the article as a
whole." or "Turn to PAGE SIX of the Prescribed Text."

**Sections.** Where the series has `sections`, "SECTION n" headings give each question the latest at or above it. After
a later cover the numbering may restart (`sections` in `course.json` names them all). Each heading keeps its rubric.

**Headings and contexts (G15).** Section and part headings, at the left half or centred, with a title and rubric. Never
on a cover (a page printing its paper's "Total marks — N" with no "MARKS" column heading: a paper's first page repeating
its cover's total is no cover) or contents page, ending in a page reference, or a "(continued)" head. A section heading repeating the last's number is a running head
when its title's letters and digits are the same, else the next paper's (AH French's "SECTION 2 — DISCURSIVE WRITING",
its paper's cover cut, after Paper 1's "SECTION 2 — TRANSLATION"). A section heading is "SECTION n — …" (its dash may
read as a minus sign: old Higher French 2015),
"(n) …", "HISTORICAL STUDY: …" or a title in capitals with its marks alone, printed once in its paper (AH English's
"LITERARY STUDY — 20 marks"; Higher History's "SCOTTISH HISTORY — 36 marks" over each part is a running head); a part
heading is "PART A — …", "SPECIAL TOPIC n: …" or a part's name alone. Under a
section heading whose parts print no heading, or before any heading in its paper, a bold line alone at the margin over
a question's number, ending in no stop, is its part's title (old Higher History's Paper 1, Higher English's "Passage 1"
and "Question on both passages"). So is a line in bold capitals centred, ending in no stop, whose first word the rubric of
its section names (N5 English's "DRAMA" under "Attempt ONE question from the following genres — Drama, Prose, …").
A mark in the marks column on a heading's line is no part
of its title. In a paper with part headings, each question records the
titles it is printed under in its own printed paper, its `context`: the classification's unit by rule. The
printed paper is the part's in `paper_numbers`, else the cover the page follows. A question its section's rubric puts
in neither part has its section only.

**Choices (G14).** Where a candidate answers some of the questions, the totals read the choice:

- Named lists anywhere in the paper: "EITHER Question a OR Question b", "Attempt ONE question from Q2, Q3…", "Attempt
  Question 1 and ONE other from…", "any THREE from the following FOUR".
- A section's "Attempt (any) TWO …", or "Attempt ONE question from the following …", is that many of the section's
  questions. "Attempt EITHER Section 2 OR Section 3" is
  one of those sections, of the paper printing it.
- "Choose ONE of the following" before any of its part's questions: that many of the part's questions (Higher French's
  scenarios). "Attempt ONE task only", inside an unnumbered task: that many of it and its part's tasks after it (ESOL's
  Part 2, its Task 1 and Task 2).
- "Choose ONE text", a cover's too: the part's questions on each extract (their `case` source) are a group, one
  answered (the English Scottish texts). On a cover, the part is the one its first question is in.
- History's (G15): a part's "Attempt TWO questions"; a section heading's "Answer ONE question" (old Higher's Paper 1),
  one of its questions; "Attempt ONE part", "Attempt ONLY Part A OR Part B OR …"; "Attempt ONE Section", "Choose TWO
  sections" (a cover's too: Latin's), that many of its paper's sections. Choices nest: a group's
  marks are its answered ones, a choice as wide as the group inside it.
- "[Now attempt either question 29(a) OR 29(b)]" and "Questions 9 and 10 each contain a choice" make alternatives, fixed
  phrases marked `choice` (`choiceNamed()`). Alternatives of different marks are a problem.

The index file keeps them (`choices`). Nothing on the site models a choice: a learner picks by filtering.

**Answer pages (G17).** Pages headed "SPACE FOR ANSWERS" (`answerPage`; not "ADDITIONAL SPACE FOR ANSWERS") end the
questions, as additional space does (`pageEnds`), and the heading is furniture. Where a paper has such pages right after
its questions and a direction marked `pages` names questions ("Write your answers to questions 9 and 10 on the
following pages", anywhere in its row; "For questions 10 and 11 choose to …", whose next sentence says so; "Questions 1
and 2 should be attempted on the blank pages which follow"), each named question takes its share, rounded up:
`answer_pages`. Environmental Science's four pages are two each, old Higher Biology's six three each. Assembly gives
such a question no space on its own pages. A paper printed without the pages gives none (revised Higher Human Biology
2012's). Biology's "in the space below and on pages 26 and 27", in the question's own words, is the site's to read.

Pages headed "ANSWER SPACE" (`answerArea`), straight after a paper's last question, end it too. They are the
`answer_area` of that question, or of every task in the choice it ends (`answerAreas()`): Higher languages' two
scenarios share one set of pages, and National 5's writing task has its own. Assembly measures the question's space and
its ruling from them, whatever the course's `answer_space`. What heads them ("Scenario number") is in no question.

**Case studies.** A case study, article or scenario several questions share (`caseStudies()`), from a rubric or section
start to the line handing over to its questions (ignoring furniture on the same line, such as `MARKS` beside
`Questions`), else the next question. The rubric is "Read the following …", "Read the
article below" (or text), or "Read the whole article" (or passage, or text), which a cover may print too (Higher
French's, under its paper's total). A study a rubric opened also ends at a set-up line with a colon ("Questions 12–15:
Choose …", "Question 21: …": ESOL's, whose articles print numbered paragraphs and glossaries) or a `"Text N questions"`
heading (N5 ESOL's `Text 1 questions`–`Text 3 questions`, left off both the passage and the question). Numbers inside are no
question's. Its block is cut out and given as a source, `n: "case"`, to the questions after it up to the next study or
section.

- What a section or part prints between its heading (and rubric) and first question, up to the next heading, words no
  fixed phrase explains, is a study too, its questions those up to the next heading (`sectionLeads()`), from the frame or picture over its first words (`leadTop()`), unless its first question names it
  ("the diagram above"): then it is that question's. A section heading counts so where the series records no sections
  and it starts its page's questions, none numbered above it (AH French's "Write an essay in French … discussing one of
  the following statements", over the titles; never an answer grid's heading, nor a question's numbered statement).
- A lead saying how its section's questions are answered (`howTo`: "Write an essay in French …", "Answers to questions on
  drama should refer to …", "You may use diagrams where appropriate.") is no study: it is the first region of each
  question it covers. A lead saying which questions to attempt ("Attempt the question if you have studied Miracles.")
  is a fixed phrase. A study of `FEW_LINES` lines or fewer that speaks to the candidate is a problem
  (`shortStudies()`): a wording neither has.
- A paper printing no heading before its first question, which starts past the page after its cover: the pages between
  are a study too, where they hold a passage numbering at least `PASSAGE_LINES` lines in its margin (`paperLeads()`; N5
  English's reading passage, never a data sheet).
- A study after a question starts under its last mark, but never before its own paper's cover: past a cover it starts on
  the page after (Higher English's first Scottish text, after Paper 1's last question). The span's slice of a page with
  nothing but furniture on it is cut from the questions but kept out of the study. One whose passage is removed goes to
  nobody, and so does one opened by no rubric that holds a question's number, or whose question before prints no mark
  before the hand-over line: the passage is that question's own (N5 French's "Text 2" heading over its article and its
  "Questions" line, N5 Cantonese 2025's "Text 1 (continued)" page).
- A passage for one question stays in it (`leadIns()`), as does a picture's line over its number, a line under its
  picture, and a list of options.
- A line past the question before's last mark, naming the next question by number alone, is that question's lead ("In
  question 2, ONE mark is available for coherence…").
- The paper's other directions are fixed phrases, furniture. A line a question still holds past its last mark naming
  another question is a problem (`strayNames()`).

**Sources (G16).** A block starts at its label at a line's start ("Source A"), a numbered or bold centred label
("Source A Title …"), or a lead-in naming it ("Sources A and B are about …"), and runs to the next block, a question's
number or part label (never a numbered list inside the source or a `(continued)` heading), a heading, a fixed rubric,
the task printed under the sources, `[END OF …]`, a blank or acknowledgements page, or an "OR" line, over page feet.
Ranges ("Sources A—F", "Sources A−E", "Sources A to F") expand when matching named sources. Every block is cut out of
every question's regions and goes to the question whose words name it, in its section and part (and to its owning
question when labels repeat inside one scope, such as Modern Studies' and Politics' Paper 2): its `sources`, converted
as pieces of their own (`source:A`), with the `part` naming it where one does.

**Text.** Each region's words outside furniture, regions joined by " | ".

## The scheme

`readScheme(ms, questions)`.

**The key.** "N." or "1.03" followed on its line by a lone option letter. The key is the page holding most of it and
neighbours holding five or more.

**Where written rows begin.**

- Multiple choice, two parts: after the key's last page. One part: from its first page. `written_after_mcq`: part 1 from
  `mcq` + 1, part 2 from the first page saying "Paper 2".
- No multiple choice: the scheme is cut into the printed papers it binds, the parts' `paper_numbers` (a series of two
  parts is two papers). Each paper after the first starts at its own cover, the next page opening "National
  Qualifications" and its year with "Marking Instructions" under it, else at the next page printing the course's
  `paperTwo` words and "Marking", else after the paper before's END phrase. A paper's rows begin at its first question table ("Question" in
  the number column, "Max" on its line, `tableAfter()`), else the first page whose opening words match "Instruction(s)
  for each question" (or "for all questions") or "Sample answer and mark allocation", else after its last "General Marking Principles", else its
  first page. The part before a paper's first ends at its cover.
- A number may be a heading's, "Question 6", "Question 16.", "Question79", "Questions 73ab"; one far under the page's
  text size is none. A scheme heading three questions so has no question by a number alone, except where it heads the
  first row under its own heading. A number under a "Mark" column's title, and no "Question" title, is a grid's band, no
  question's (Higher French's 10, 8 … 2, 0).
- A further part of the same paper: on the first page whose running head or heading names another part, or at its
  restart at 1 in the order `scheme_parts` gives, or after its own "Section" heading. At a restart, a page opening with
  a "Part n" line among its first `HEAD_LINES` over the part's first question is none of the part before's (old AH
  History 2014's field titles).
- A further part with no rows: the block under its own heading, its printed name opening a line ("Section 2 – CRITICAL
  ESSAY", `ownHeading()`) or the title its paper prints over each of its questions alone ("Critical Essay", else the
  part's name in `part_names`: Higher French's "Directed writing"), to its
  paper's end, is one scheme for all its questions (`shared`). It ends the part before
  A paper's first part with no rows skips its scheme cover page where present; when its questions span multiple
  numbered sections and each section has `Section N — Title` headings in the scheme, every span of each section merges
  into one `shared` principle for that section (Higher Drama 2026). Otherwise it takes its paper's pages from where rows
  would begin as that scheme (AH English's grid, Higher Media's Paper 2).

**Written areas** (`writtenRows()`): numbers in the left 16%, at the page's text size, under no notes' heading
(`inNotes()`), nothing to their left, from the expected one to 2 past it, never past the part's last question.

- A scheme coding its questions ("1.01") has no others.
- A number jumping past the expected one is none where the expected one stands later.
- A glyph under `HIDDEN` is in no word.
- Once a section heads a question by its alternative's letter, later ones are found only so.
- The first number sets the column and weight; another weight counts only when it is the expected one with "(a)" after,
  the first row under a "Question" title, or no other number precedes that weight's next question.
- A question left with no area is a problem (`unschemed`).

An area runs from its number to the next:

- **The top**: the row rule within 16 pt above crossing its column (G5), else its ink top.
- **A header row** just above the next number ends the area above it.
- **Pages**: continuations from the content top, dropped if only furniture and rules. The last question stops after an
  END phrase, before a page of fewer than 10 words or one printing "Paper 2" and "Marking". "PAGE INTENTIONALLY BLANK"
  stops nothing and is no region.
- **"Total marks."** A closing row ends the last region at the rule above it.

**Notes (`inNotes()`).** A word under a "Notes:" or "Commonly Observed Responses:" heading, no rule or table head since,
is a note's: its numbers are no questions, and a label is a worked response's unless a mark stands on its line. The rule
closing the heading's own band is no row's.

## Part labels

`labelsIn(page, rect, scheme, alts)` finds label tokens: words in the rect, "(a" and ")" apart joined, a turned word
none where most are upright, each read by `classifyLabel()`:

| Form | Reads as |
|---|---|
| "(a)" … "(h)", "(j)" | a letter |
| "(i)" … "(ix)" | a roman |
| "(a)(ii)" | a letter and its roman at one place |
| "(A)" … "(F)", "(I)" … "(IV)" | a sub-item and a sub-sub-item |
| bare "a", "ii" (schemes) | where the scheme's labels stand |
| bare "A", "B", or a scheme's "1A" or "8.A", in a question naming them as alternatives (`alternativesOf()`) | an alternative, a top-level letter |

A question's alternatives are answered one of the two (`isAlternative()`). A scheme lettering them "(a)" and "(b)" where
the paper prints "A" and "B" names them in order. An alternative's own lettered parts are its text.

Control codes printed for brackets are brackets. A token is dropped when: it stands right of 0.24 W; it is bare where
the scheme's numbers stand; a bare letter (not i, v, x) is set beside a word that is no label; other text stands to its
left; or "(continued)" follows.

Then, in order:

| Filter | Rule |
|---|---|
| `figureLettersDropped` | a letter 12 pt right of the question's leftmost on its page labels a figure |
| `calloutsDropped` | romans before the first letter, where letters follow, are callouts |
| `ninthLetter` | "(i)" after "(h)" in the letters' column, or followed by another "(i)", is the ninth letter |
| `itemsDropped` (current layout) | sub-labels are items of an answer when the part prints its own mark and none of them does |

`buildTree()`: a letter is top-level; a roman goes under the current letter; "(a)(ii)" is the letter (a parent with no
region) and its roman; a capital under the latest leaf, a sub-roman under the latest capital. Each label's line starts
its part's region at its ink top less 2 pt, or 3 pt above the label; a label in its own box from just over the box's top
(`boxTop()`).

## Parts and scheme rows

`readParts(paper, ms, question, scheme, overrides)`, for each written question:

A passage translated whole (`whole`) has the scheme's blocks for parts (`blocks()`): numbers in the number column
("1.", "12"), in order from 1, each a part labelled by its number, its row from the rule over its number to the next
one's. The paper prints none of them: the passage is the stem. A part of such passages has its scheme cut at the
scheme's own section headings ("Section 2 - Verse"), one a passage (`passages()`); a single passage's starts at its first
row.

1. **Labels** read, with overrides in place; filtered and made a tree.
2. **Regions**: each part from its label's line to the next's; the stem from the top to the first label. A parent on its
   first child's line has none.
3. **Boundaries**, in order. All but the first are the current layout's:
   - **Set-ups** (`leadIns()`): what stands over the next label moves to it, from the first line under the part's last
     mark that starts at that label's column (within `AT`) or left of it, with `LEAD_WORDS` or more before any gutter, two
     of them ordinary words (`WORD`, never a formula's), a capital start and the label's face, outside any drawn frame
     (`inFrame()`). Not when more answer space follows, nor into the part's own sub-part. A set-up over a part and its
     first sub-part is the part's.
   - **Headed sub-parts** (`headed()`): a short heading over a sub-part's label with its mark moves to it.
   - **After a space** (`afterSpaces()`, `answer_space: "ruled"`): what prints after a part's last answer space belongs
     to the next part, unless a mark or more space follows.
   - **After a mark** (`afterMarks()`, `afterLastMarks()` between questions; `byMarks()`: a course answered in a
     booklet, no ruled space, no formulas): material past a part's last mark goes to the next part or question. Material
     is a drawing or picture in a band at least 24 pt tall, or a block whose first words name it (`NAMED`). Lines
     running on from the mark stay, instructions stay (`TOLD`), and all stays where the part sends the reader there.
     Bullets alone are no material. A block whose title numbers the question it follows stays.
4. **The scheme's rows**: labels read in the settled area, each row starting at the row rule within `SNAP` above it
   crossing its column, else over its line's ink. A rule over the line of labels before is that row's. Then:
   - `reprinted`: a scheme reprinting the question before its answers keeps the answers' labels: bracketed then their
     bare twins, or the labels before the first number-headed repeat. A part carried over a page prints "9. (a)" again:
     another region, kept;
   - `ranged`: "(i)" over "to" over "(iv)" is one label, the range's parent's;
   - the ninth letter;
   - a letter naming no part of the paper's tree is no label;
   - `dropStrayRomans`: a bare "v" or later counts only after its predecessor;
   - `stacked`: a sub-item's label on the line under its part's, in one cell, starts where that row does.

   One row per label; continuations under 20 pt with no word are dropped. After that:
   - a part's first sub-row labelled with the part's own label is the first sub-part's;
   - a row labelled below a part the paper prints without parts is that part's;
   - sub-items (A)-(D) inside a single row are cut at their letters (`subRowCuts()`);
   - a scheme labelling none of the paper's parts gives one row, "q".

## Settling the regions

`index/regions.ts` settles each question's pieces once, so the file holds the regions as converted.

**The paper side** (`settlePaper()`):

- A band no part covers (thicker than `GAP`, holding something) goes on the first page to the first piece when it holds
  words; on a later page to the piece running on.
- A boundary moves above a lone item just over it whose ink the part below touches.
- A continuation holding only furniture is none (G4).
- Each region reaches its drawings sideways (B4), not past its foot.

**The scheme areas** (`settleSchemes()`):

- A question's first region starts at the row rule over its number when ink lies between; a continuation of the question
  before gives way, unless a rule closes it and it opens with a part's label.
- Where two questions meet, the boundary moves up to the row rule (`rowRuleYs()`) above the later one's first line when
  that stands above its number.

**The scheme rows** (`settleRows()`):

- A band above the first row is a row of its own, "q", unless thinner than `LEAD_MIN` and holding words: then the first
  row takes it.
- A band at the top of a later page goes to the row running on, less a repeated header (`pastHeader()`).
- A row's region on a later page, with no rule between its top and the next row, is the next row's when a rule opens the
  page's table over it.
- A boundary moves up to the table's rule when text starts between rows. The boundary before the first part moves on up
  over any line of text it would then cut (`CUT`).
- A region of 0.5 pt or less, and a continuation of only furniture and rules, are dropped.

**The head** (`settleHead()`): the header drawings nearest above the first row, clustered, grown to their rules and
shading; null where none. With no header marked, a wordless shaded band ending at the first row's top is one. This is
`scheme.head`.

**No row runs on into the next question's head** (`clearHeads()`): regions end where another question's head begins
inside them. A scheme also ends at a section heading (`sectionHeads()`) printed over the next question's header, so
the introduction between the two is in no question's scheme (Higher Drama's "Section 3 — Performance analysis").

### A scheme's columns

A series may leave a printed column out (`"scheme_columns": {"leave_out": ["Outer Margin"]}`). `leftOut()` finds it on
each page (`titledColumn()`), and `cutRegions()` ends every region at the column's left rule (a last column) or starts
it at its right rule (a first). Every later stage reads a scheme that ends there. The column runs only down its table.
**Problems** (the index fails): a middle column, a page with regions and no column found, a word crossing the cut, a
title printed on no page.

## Marks and facts

`index/marks.ts` is the one marks reader, for the parts, the facts and the converter's slots.

**On the paper** (`paperMarks(ix, regions, column)`): a number or steps ("2,2", summed) in the marks column
(`inMarksColumn()`), with no "Total marks" on its line, no step of an axis (`scaled()`), not set against another digit
group or a list's "5,". A region repeating an earlier one word for word counts once. With `total`, the old layout's
totals "(9)"; a total right under another is its section's.

**In the scheme** (`schemeMarks(ms, regions)`): 1-2 digit words centred in the "Max mark" column, none set against
another digit group or a dash (a range's end, "15 - 13"), stacked (a fraction's part), beside "×" or "÷", or with a fraction's bar on it. A cap under points'
marks ("(Max 4)") gives the part's number (`schemeNumbers()`).

**The facts** (`readFacts()`), per question:

- **Multiple choice**: one part "q", 1 mark.
- **Written**: the marked parts are the tree's parts with scheme rows; in the old layout, also a part the paper marks
  whose row was missed, and parts the paper marks under one row. A row with no printed label goes to its nearest
  ancestor; else "q". A stem printing marks makes the question whole, unless `marks` overrides exist.
- **Each part's marks**, read twice, on the paper and in the scheme. A single paper mark is the part's when it equals
  the scheme's first number or sum, or the scheme prints none; several are summed when they equal its sum. A paper mark
  is a first sub-part's when the scheme prints there its parent's total, or the total with later unprinted rows. A
  parent marked only at its last sub-part is marked whole when the scheme's marks sum to it. A passage's block, the
  paper printing no mark, takes the scheme's one number. Otherwise the part is null with a problem. "q" with no mark
  takes the printed total, else its rubric's worth, else its section heading's marks (`worthEach()`): a section of one
  question, or each question of a section a choice of k spans, its marks over k; in a paper none of whose questions
  prints a mark, its cover's total over the questions its choices leave answered; an unnumbered task of a choice, the
  one mark its other tasks print (ESOL's Task 2 under Part 2's "15"). It is recorded `marks_apart`. A `marks` override
  wins.
- **The question's marks**: its parts' sum, or one alternative's (`answered()`). Alternatives of different marks, and a
  written question of no marks, are problems.
- **Totals**: in the old layout, totals printed under each question must equal its marks, in each part printing any. A
  total right under another is its section's (`underTotal`), and the one a part's last question prints is its part's
  when it is the part's marks or more than the question's own (`partTotal`). They are recorded as `part_totals`:
  furniture the coverage check expects. Each part's sum must equal its cover's "Total marks — N" (`either()` for what
  the cover leaves out; its total printed again with no question between is no other cover), else its sections'; with
  fewer covers than parts, each cover's is that of the one part in its paper whose section heading prints no marks over
  its first question (old Higher French's Directed Writing, its Writing heading its own; none of Higher English's Paper
  2, both its sections heading theirs); else the series' `marks`, leaving out what a choice leaves unanswered. A
  choice whose groups differ in marks is a problem.

## Supplementary sheets

`readSupplements(supp, paper, questions)` reads a `_supp` source:

- **Booklets.** A "Supplementary source booklet" is named like a sheet; "Paper 1 — Supplementary source booklet" on its
  cover gives it to every question of that paper. A booklet titled "Case Study" on its cover goes to every question of
  each section whose rubric says to read "the information in the case study". A booklet whose cover title ends "— Text"
  goes to every question of the paper whose cover prints the same title (Higher English's reading booklet, "Reading for
  Understanding, Analysis and Evaluation — Text"): the longest run of the words before "— Text" that a paper's cover also
  prints, since the order of a cover's words varies. Any of these, printing no sheet headings, is one sheet with the
  booklet's name ("Text" for the last).
- **Set texts.** A booklet whose cover says "Prescribed Text" is a sheet for each of its sections ("Text Section 1: The
  Poems of Catullus", "Section 2: Ovid and Latin Love-poetry"), numbered and titled by it, its cover and contents no
  sheet's. Each question of the paper takes the sheet whose title holds the first word of its section heading's title
  ("SECTION 1 — CATULLUS"); a section no sheet's title names takes none (AH's prose translation).
- **Pages.** A cover (a paper code on page 0), a blank page and the acknowledgements are no sheet's (`paintText()`).
- **Turn**: the direction most of a page's letters run.
- **Headings** start sheets ("Supplementary sheet 2 …", "Worksheet for question 2 (a)", Higher Photography's "Image for use
  with question 11."): number, title and parts from `refs()`. A page with two headings is two sheets; a
  "(continued)", a repeated title and a page with none belong to the sheet before.
- **Spreads**: two consecutive pages are one picture across the fold when an image or drawings cross the edge, or ink
  stands in both inner strips at the same heights.
- **Questions naming sheets** add themselves. In a paper of several parts the entry names its part. A sheet named that
  the paper lacks is `sheets_missing` and a problem; the structure check fails the question on it.
- **Text**: the sheet's words, for search.
- **Pre-release documents**: a cover's "a set of four documents:" lists them; each heads its own sheet. A question
  naming one by title joins it.

A sheet: `{n, title, pages: [{page, turn, head?}], for: [{part?, q, parts}], spread, text}`.

## Line references

`readLines()` reads a question's references to lines of its passage ("Read lines 6–23", "(a) By referring to lines
6—15", "(line 12)") from its stem and each of its parts, else from its own text. The passage is the question's own
extract (its `case` source) where it numbers lines, else its sheet (Higher Latin's section lead, "Turn to PAGE 10", over
its prescribed text's sheet). A question left out as `removed` has none.

`numbered()` numbers the passage's lines from the numbers printed in its margin, every fifth line:

- **A margin number** is a line's first word, all digits, ending left of where most of the passage's lines start. One
  alone on its line is the nearest line's.
- **Lines** are the passage's words grouped by baseline (`linesOf()`), with these exceptions:
  - lines a brace joins are one ("Lily and } Maggie: (together)");
  - a line of asterisks, a break between scenes, is none, as is a number alone outside the margin, a poem's section;
  - ". . ." is a line.
- **Runs.** Each restart of the numbering begins a run, as each passage in a booklet starts again from 1. A line is
  numbered from the margin number above it. The lines above a run's first number are counted back from it, down to 1.
- **Which run.** A reference naming a text ("Refer to Poem 6, lines 15−19", "lines 19–22 of Letter 2": "Poem", "Extract"
  or "Letter" and its number, after the reference, else the last named before it in the question) takes the run headed
  by it: its head is every word printed over its first line from the run before's last number, furniture too (a
  booklet's headings repeat at its pages' tops). Else a booklet's run goes to the questions its lead names ("Read the
  passage below and attempt questions 1 to 8"). The lead is the words between the run before and its first number. A
  sheet with a single run gives it to every
  question.

A reference becomes `{from?, to?, part?, sheet?, regions}`:
- `from` and `to` are the printed line numbers; they are omitted for a whole-section highlight (a question naming a
  `Poem`, `Extract` or `Letter` with no lines on it, or `"the whole of"` one alongside line references for another,
  matched from its heading line to the next heading or `[END OF ...]`, including short unnumbered texts).
- `part` is the part printing it.
- `sheet` is the sheet whose pages the regions are on; without one, they are on the paper's pages.
- `regions` run on each page from the first line's top to the last line's foot, as wide as the run (or section).

These are problems:
- a reference its passage does not number;
- a reference starting or ending between two margin numbers whose lines do not count up to them.

## Maps

`readMaps(course, paper, questions)` reads a Geography paper's Ordnance Survey extracts (`<year>_map.pdf`, or `_map_a`
and `_map_b`), which nothing traces. The index records each, `{n, title, file, page, for}`. A question uses a map when
its words name one: the map its "Item A" names, else the paper's one, else its section's. The export renders each map as
a sheet. A question naming a map in a paper with no map file is `unmapped` and left out (`Course.leftOut`), since no
learner can answer it.

## Marking principles

`readPrinciples(ms, start, questions, parts, ix)` reads the social subjects' marking principles by question type,
printed before the schemes' questions.

- **A type** is a "Question type —" table, or a heading at the left, lettered or roman ("A  Questions that ask
  candidates to Describe…", "'How fully…' question (12 marks)"). Its block runs to the next type, a general section's
  heading, or where the questions' instructions begin. A block of only furniture is none.
- **The file**: `principles: [{n, title, regions}]`, and each question's `principles` (`typesUsed`): the type whose
  title's first words open its part's text earliest, or its command from under the heading (`ASK_LINES`). A question
  with none takes its whole text's. A type no question opens with goes to unlinked questions holding its title's longest
  word's stem.
- **Conversion**: a scheme piece `principle:A`, also for a question with no scheme of its own (an essay marked by its
  grid). The export keeps each type once for the course revision (`principles.json`).
- Not read in a series with multiple choice. Where the first questions are left out, they are read between the last
  left-out scheme and the first kept one.

**The general principles.** Their block runs from their heading to the first type's or another section's heading, or its
page's foot. It is one more principle, `n` `general` (`GENERAL_N`), taken by every question (`principle:general`), kept
once for the revision ([5_assembly.md](5_assembly.md#the-site-export)), and printed once at the front of a built paper.

**Essays' grids.** `readGrid()` finds the page whose first line starts with an `opens` of a `course.json` `essays`
entry's `grid`, and takes it and the pages after it turned the same way, to the questions. It is one more principle, of
the entry's title. Each question the entry marks (`essaysFor()`) takes it, with the general principles and in place of
any type its command names. A type printed before it ends at its first page. A paper with such essays and no such page is
a problem.

**Types named in bold.** A scheme with the types' heading but none read is read again: a line of `BOLD_WORDS` or fewer,
all bold, no stop, names a type. Only as a second pass, as History's types hold bold sub-headings.

## Credits

`readCredits(paper, supp, questions, parts, overrides, cut, sheets)` reads the "Acknowledgement of copyright" pages.
Every line is placed or listed as a problem.

- **Lines**: level rows split where glyphs stand `GAP` apart; footer and margin left out.
- **References**: a line starting left of 0.2 W with a reference starts an entry, read by one grammar (`reference()`):
  - locators: "Paper 1", "Section 2", "Part D";
  - what it names: a question ("Question 9B", "Q4B"); material by its question's number ("Diagram Q5"); material of its
    own label ("Source A", "Document 2", "Passage 1", "Article" alone before a dash); a sheet;
  - parts ("(b) and (c)"), a picture's place ("(Top image)"), and a label before a tab, dash or colon. The rest is the
    credit.

  A reference word without its number is a problem. A locator printed without its number before another ("Section
  Part C Text 1") is read past, and so are a picture's place in its material ("Image in Text 1", "Image for Text 2")
  and the paper's name before its text ("Reading, Text 1", "Reading Text 1"). "Image" after material is its picture's
  place ("Text 1 Image"). A line of locators heads the credits under it.
- **Labels**: a wrapped label belongs to its line's credit. A line opening with a picture's place is the next picture's
  credit.
- **The setter's note** is known by its first sentence and left out to the end of its address or last sentence.
- **Credits**: an entry's lines are one credit where a line wrapped or ends in a hyphen, comma, colon, semicolon or
  dash, a bare scheme, or inside a quotation. Any other line ends a credit, as does a line after the note or a stock
  library's name, or one opening with its own label. A broken address joins without a space.
- **Where it goes**: a question's number names it, in the paper, section and part named. Material names the questions
  holding it: a source by its letter, else the section's case-study holders, else for a numbered text or passage the
  question it heads ("Text 2", N5 French), else its one question. A section the index does not record places nothing
  unless the material does (AH French 2016's "Section 1 Reading – Article"). In a booklet, or where
  no question holds it, material is the sheet's. Nothing found is a problem, except a question lost for copyright.
  Material crediting a work ("‘Title’ by Author", a title in capitals after "from") goes to those of its questions
  whose passage prints the author's name; none printing it, those printing the title; none, all of them.
- **Which question, where several**: the one whose words the credit shares most; then the one printing a picture for a
  picture's credit; then the section the page closes. A tie is a problem. Named parts must be the question's. A picture
  credit (one naming an image or photo outside a quoted title) on a question with no picture (`pictured()`) is a
  problem.
- **A booklet's own.** On a supplementary booklet, the lines no reference names credit each of its sheets (Latin's
  prescribed text, "Acknowledgement is made to Oxford University Press …").
- `credit_overrides.json` moves a credit the paper numbers wrongly, or places one printed without its number or
  reference: `{"modern_2021_paper": {"Q14 (a)": {"to": "Q13", "why": "…"}}}`. One with `prints` in place of `to`
  gives the credit to the questions whose passage prints those words. An entry without its why stops the index;
  one moving nothing is a problem.

A credit: `{text, parts?, what?}`, under the question's id. One on both paper and sheets is the paper's. A sheet's are
its `credits`.

## Removed for copyright

A paper can have lost material, a notice in its place. What the notice takes is not in the bank, even with a link
([../courses/subjects.md](../courses/subjects.md#what-the-site-leaves-out)). `removals()` reads a line saying "removed
due to copyright" or "removed for copyright":

| It names | It takes | Then |
|---|---|---|
| a picture | The question an "Image for Q9" above names, else the question holding it | Keeps its index entry and marks in the totals, marked `removed`: left out, never converted, classified or exported. A notice reaching no question is a problem |
| questions | Nothing: no number is printed | Its part has no printed total to check and no fault in a gap in its numbers. A credit naming the gone question is none. The notice belongs to no region (`startUnder()`) |
| neither (a passage, a case study) | Nothing: its questions stand alone | |
| a case study, filling a supplementary booklet's sheet | The questions given the sheet | Marked `removed`, as a picture's |

A scheme keeping a gone question's rows reads them as an area for no question. The phrases are constants beside the
rule, not vocabulary, whose edits re-measure everything.

## Questions on software

Higher Applications of Mathematics' covers name questions answered on a computer. `onSoftware()` reads the sentence and
marks them `software`: in the index and totals, left out (`Course.leftOut`), since the site has no spreadsheet.

## Overrides

`courses/<c>/index_overrides.json` holds what reading cannot settle, by paper and question (`"part_q"`), each entry with
its `why` (without one, or of another kind: `BAD_INPUT`):

```json
{"old_ah_2015": {"2_1": [{"kind": "label", "side": "scheme", "page": 6, "at": [593.8, 79.8], "label": "ii",
                          "why": "the scheme misprints (b)(ii) as a second 'b i'"}]},
 "old_higher_2013": {"2_16": [{"kind": "marks", "part": "b.ii", "marks": 2,
                               "why": "the scheme's Max mark column gives no mark for it: the paper's, checked by its total"}]}}
```

| Kind | Fields | Effect |
|---|---|---|
| `label` | `side`, `page`, `at` [y, x], `label` (or null), `as?` | a label at a place, in place of any read near it; null takes the read one away |
| `marks` | `part`, `marks` (or null: marked with another) | the part's marks, over the reading |
| `key` | `answer` | a multiple-choice answer the scheme prints as a picture |
| `question` | `side?`, `page`, `at` | a question's number at a place |
| `content` | `side?`, `page`, `at`, `text` | a phrase furniture took that is content; structure hands its glyphs back. One found nowhere fails the question |
| `top` | `side?`, `part`, `page`, `y` | where the part's region starts on that page, or its scheme row (`"side": "scheme"`), after settling; the region over it ends there |
| `box` | `page`, `at` | an empty box at `at` is answer space though it stops short of `EDGE` |
| `mark` | `page`, `at` | the word at `at` is the paper's mark, printed off its column |
| `blank` | `page` | the question's blank down to that page's foot is answer space, though unruled: room to draw in |
| `merge` | `questions` | later questions in the same part merged into this one, combining their regions, text and scheme areas |

Overrides are a last resort, for misprints and layouts no general rule reads, after a general rule has been tried on
every course.

## The spec reader

`questionSpec(course, id)` gives the converter a question from its committed index file, with no geometry. The file is
read once a process (`paperIndex`).

| Field | What |
|---|---|
| `id`, `paper`, `type`, `answer` | the site id (`modern_2023_p2_q3`), paper, type, key's letter |
| `marks`, `parts` | the total and parts' labels, parents and marks |
| `number` | the number's page and box |
| `pieces` | the paper side: "stem" and each part with regions; a question without parts is one piece, "stem" |
| `msPieces` | the scheme side: a piece a row; "q" for a question marked whole |
| `head` | the scheme's header row |

Each region names its document, page and rect. A label goes with its own part's piece, else the piece holding its
middle, else its first child's. Identical questions are merged by the run, not here.

## Layout definitions

`courses/<c>/layout.json` says how each series of a course is laid out, for the layout reader. It has one entry per
series, by the series' id in `course.json`, and an optional `all` entry for what every series shares. An entry holds only
what differs from the shared layout it names, a file in `pipeline/layouts/`:

```json
{"current": {"ready": true, "layout": "current", "papers": [{"mcq": 25}, {"either": ["A", "B"]}]}}
```

`"ready": true` makes `cli.ts index` read the series by its definition. Leave it out while you try a definition with
`readlayout`.

A paper laid out differently has an entry of its own, by its name. Its settings go over its series' entry, and its
`papers` replaces the series' list whole:

```json
{"current": {"layout": "current", "papers": [{}, {}]},
 "modern_2021": {"papers": [{}, {"sections": "SECTION 1", "groups": "Part A", "choose": 1}]}}
```

`papers` has one entry per paper in the question paper's PDF, in order. A setting that names a label gives the first
one as printed, such as `"(a)"`, `"SECTION 1"` or `"Part A"`; the reader counts on from it.

| Paper setting | What it says |
|---|---|
| `cover` | the words before a cover's total marks |
| `question` | the first question's number |
| `parts` | the first part's label, then the first of each deeper level's: `["(a)", "(i)", "(A)", "(I)"]` |
| `marks` | the heading over the marks column |
| `end` | the paper's last line; a paper that doesn't print it runs to the next cover, or to its last page with words |
| `mcq` | every question is multiple choice, and there are this many |
| `shared` | the words that start lines some multiple-choice questions share, naming them ("Questions 1 and 2 refer to") |
| `missing` | the numbers of questions the published paper leaves out |
| `cut` | the numbers of questions whose parts it leaves out, so they print no marks |
| `either` | the bold labels of alternatives, read in a question that says "either A or B" |
| `spare` | the headings of pages before and after the questions that hold none, such as a formulae list |
| `passage_to` | the pages before this line are a passage that every question reads |
| `sections`, `groups` | the first section's heading, which prints its marks, and the first heading inside a section |
| `choose` | how many groups of each section are answered, or how many questions where there are no groups |
| `questions` | how many questions there are to choose from; `choose` needs it where there are no groups |
| `sources` | the first source's heading, printed over the question that uses it |
| `answers` | the heading of the answer pages after the questions |
| `answers_to` | the words that send questions to those pages, naming them; without them, every question has a share |
| `scheme` | `"none"`: the scheme has no rows for this paper's questions |

| Scheme setting | What it says |
|---|---|
| `key` | the multiple-choice key's first title, and its marks column's |
| `header` | the header row's first title, and its marks column's |
| `subheader` | the text of a second header row |
| `end` | the scheme's last line |

`sheets` describes the paper's booklet (its `_supp` source):

| Sheet setting | What it says |
|---|---|
| `title` | the booklet's title, on its cover |
| `said` | the words by which a question names a sheet; without them, the title |
| `each` | the first sheet's number, where the booklet holds several |
| `part` | the paper whose every question uses the booklet |

`layoutOf()` fills an entry in and stops on an unknown setting, a value of the wrong kind or a missing one
(`BAD_INPUT`). It also stops when the number of papers or multiple-choice questions isn't the series' `parts` or `mcq` in
`course.json`, which later stages go by. `node pipeline/tools/readlayout.ts COURSE --show SERIES` prints the result.

## The layout reader

`readByLayout()` in `pipeline/reader/` reads a paper by its definition. It gives an index file, the paper's facts and a
list of problems. A file with problems isn't to be used. `cli.ts index` runs it on a ready series, and
`pipeline/tools/readlayout.ts` on any series with a definition ([run_and_tools.md](run_and_tools.md#readlayout)).

| File | What it does |
|---|---|
| `reader/layout.ts` | the definition, filled in and checked; labels counted on from the first |
| `reader/paper.ts` | the questions, parts, marks, sources and groups, and their regions |
| `reader/scheme.ts` | the key, and each written question's header and rows |
| `reader/cut.ts` | a document cut at its starts |
| `reader/sheets.ts` | the booklet's sheets, their words and the questions that use them |
| `reader/credits.ts` | the credits of the paper and its booklet |
| `reader/read.ts` | the documents read, as an index file |

- **Labels in order.** A question's number or part's label is taken only where the definition puts it, and only when it's
  the next one.
- **Starts.** The reader lists where each piece starts and whose it is. Each region runs from its start to the next
  owner's, moved off any glyph, drawing or picture it would cut.
- **Lines that lead in.** Lines after a part's mark that stand further left than its text wait for the next label, and
  start its region (Higher Biology 2024 Q2(b)'s "The diagrams show…"). A line further left than the question's text
  goes to the next question (Higher French's "Re-read lines 6–13."). A line "OR" stays with the part above it. In a
  question with no parts and no `either`, it's text (Higher Environmental Science 2019 Paper 1 Q3).
- **An introduction** between a paper's cover and its first question is a source, `case`, of every question of the paper
  (Higher Environmental Science 2022's Paper 1).
- **The marks column** is the one under the page's own heading. A page without the heading uses that of another page on
  its side of the sheet.
- **Scheme rows** start at the full-width rule between their label and the row above's. Where the scheme prints no rule,
  a `top` override ([Overrides](#overrides)) places the row. When a row placed that way prints no mark, the mark above
  it is for both (Higher Biology 2023 Q15's one mark of 9 for (i) and (ii)).
- **The header ends where the first row starts**, just under the rule, so the rule's corners are the header's.
- **A row carried on to the next page** goes on under the page's "Continued" line.
- **A letter that starts the answer's text** names its row but isn't kept as its label (Higher Environmental Science 2019
  Paper 1 Q1's "A – increased habitat").
- **A label printed again** in a question's scheme starts no row unless the row above is its own: an alternative method
  goes with the row it follows (AH Mathematics of Mechanics 2024 Q19 (a)).
- **Marks in one row.** Where the paper marks sub-parts one by one and the scheme answers them in one row, the marks are
  their part's (Higher Mathematics 2023 Q4 (a)).
- **Sheets.** The pages after a booklet's cover are one sheet, or with `each`, a sheet from each numbered heading. A
  question uses a sheet when it says `said` and names the sheet's title, or a title inside it. `part` gives the booklet
  to every question of that paper.
- **Credits.** An entry under "Acknowledgement of copyright" starts "Question 5 (d)". A line whose first word would have
  fitted on the line above starts another credit. `credit_overrides.json` moves an entry the paper misprints.

The reader reports these as problems:

- a paper where no line starts with a question's number
- a number or label out of order, or an "OR" or a lead-in line that no label follows
- a count of covers, multiple-choice questions, questions to choose from or key answers that isn't the definition's
- a question with no marks, marks that don't add up to a section's or a cover's total, and a question to choose that
  isn't worth its share of the cover's total
- a scheme row with no region, a part with no row, and a question whose rows print no mark
- a scheme row's mark that differs from the paper's, or a row that prints two; a row that prints none is accepted when
  another of its question's rows does
- a printed line in no region, on the pages that hold questions or scheme rows, and a printed page after a paper's end
  line
- a [line reference](#line-references) that `readLines()` can't place
- a booklet the definition has no `sheets` for, one a question names that the paper lacks, and one no question uses
- a booklet's cover without its title, a list of sheets that isn't its headings', and a sheet named that it doesn't hold
- a credit for a question, part or sheet that isn't there, or for a picture its question doesn't print
- a scheme's `top` override that places no row, a `marks` override that isn't what the paper prints, and any `question`,
  `key`, `merge` or paper's `label` override, which it doesn't apply

It doesn't read maps or marking principles, and doesn't report them: a file with no problems can still lack them.

## Checking the regions

`index/held.ts` compares an index file with the printed pages. It works from the spec reader's pieces, so it sees what
the converter takes, and it changes nothing. `pipeline/tools/regions.ts` and the review page's Pages tab show what it
finds ([run_and_tools.md](run_and_tools.md#regions)).

| Function | What it gives |
|---|---|
| `heldBoxes(file, side)` | every region of the paper or scheme, with its question and part |
| `unheld(ix, boxes)` | each printed line with words in no region; furniture and a scheme's left-out columns don't count |
| `headerRows(ms, file)` | a line that opens the table under the column titles on two or more pages, and at least a third of those with titles, with the questions that lack it |

A question that starts partway down a page lacks a header row such as "Do not accept:" when only the page's first
question holds it. `lacking` lists the questions that hold it nowhere. `late` lists those that hold it only on a page
they run on to.

## Pitfalls

- **A label nothing names is lost.** A garbled label shows as marks that do not add up
  ([1_reading.md](1_reading.md#the-naming-tool)).
- **Furniture decides content.** A furniture change can move regions on every course.
- **Hard-coded scheme headings** are in `scheme.ts`, not the vocabulary.
- **Facts differing do not fail the run**; they only print.
- **The classification's Python reads the index file too** (`tools/common.py`, `tools/check.py`). A renamed field
  changes there too; `index --check` does not see it, `COURSE=C .venv/bin/python tools/check.py` does.
- **A new paper's facts are written once.** A paper indexed with problems writes none.
