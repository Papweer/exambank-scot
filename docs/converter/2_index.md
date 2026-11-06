# The index

`cli.ts index` reads each paper's question paper, marking instructions and supplementary sheets, through the page
model and measures of [1_reading.md](1_reading.md), and writes one committed file a paper,
`courses/<c>/index/<paper>.json`: its questions and the page regions each occupies, the multiple-choice key, each
written question's scheme area and rows, its part tree with labels and printed marks, the sheets and the credits. The
converter converts exactly those regions, with no repairs afterwards (`index/spec.ts`). Part labels key the paid
classification, so a run that would change a part tree writes nothing for that paper without `--accept-parts`.

Contents:

- [The command](#the-command)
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
- [Credits](#credits)
- [Removed for copyright](#removed-for-copyright)
- [Questions on software](#questions-on-software)
- [Overrides](#overrides)
- [The spec reader](#the-spec-reader)
- [Checking an index change](#checking-an-index-change)
- [Tests](#tests)
- [Pitfalls](#pitfalls)
- [Decisions](#decisions)

## The command

```
node pipeline/run/cli.ts index --course C [papers…] [--check] [--accept-parts] [--workers N] [--verbose]
node pipeline/run/cli.ts index --all-courses [--check]
```

| Option | Effect |
|---|---|
| `--course C` (repeatable) or `--all-courses` | the courses; one course a call is the rule ([run_and_tools.md](run_and_tools.md)) |
| `papers…` | paper keys (`modern_2023`); default every paper with both a question paper and a scheme (`course.papers()`) |
| `--check` | writes nothing (no index file, no classification file) and exits 1 on any change |
| `--accept-parts` | writes papers whose part trees or marked labels changed |
| `--workers N`, `--verbose` | the pool's size; one line a task |

Each paper is one task on the pool. The task loads the paper's documents (tracing a PDF on a cache miss), measures
them, builds the index (`indexPaper()`, `index/run.ts`) and returns the file's canonical text, its part-tree changes,
its facts and its problems. The main thread then, paper by paper:
1. prints the paper's problems (marks that do not agree, missed labels, credits naming nothing, a number missing from
   a part's run of questions, a multiple-choice question the scheme's key has no letter for, a picture's copyright
   notice reaching no question);
2. compares the facts with `courses/<c>/classification/<paper>_paper.json` where it exists (a question whose marks
   differ while its labels agree is reported as "facts differing"), or, where it does not and the paper has no
   problems, writes that file with the facts (`[{part, q, type, marks, parts: [{label, marks}]}]`, the start of the
   classification's file: [../courses/classification.md](../courses/classification.md));
3. compares the text with the committed file; when it differs and the part trees changed (`treeChanges()`), lists the
   changes and refuses the paper unless `--accept-parts`; otherwise writes it (unless `--check`), only when its bytes
   change, so mtimes move only on change.

The run ends with counts: changed, written, refused, problems, facts differing. It exits 1 when a task failed, when
`--check` found a change, or when a paper was refused; problems and differing facts alone do not fail it.

**The gate.** `treeChanges()` compares each question's tree (labels and parents, in order) with the committed index
file's, and each question's marked labels (the facts' parts) with the classification file's. Any difference is a
change of the paid classification's keys: look at each before passing `--accept-parts`. A few changed parts are then
classified by hand in the classification file; a number that would need a batch run waits for the maintainer.

## Files

| File | What it does |
|---|---|
| `index/run.ts` | `indexPaper(course, paper, names)`: one paper's index and facts; `treeChanges()`: the gate |
| `index/doc.ts` | `ixDoc(doc, measures)`: the document view (words, content area, row rules, marks columns); `empty()`, `linesOf()`, `inkTop()`, `rowRuleAbove()`, `divider()`, `alone()`, `wordsIn()` |
| `index/questions.ts` | `findQuestions(ix)`: a paper's questions, from all of the below |
| `index/numbers.ts` | `candidates()`, `twoColumn()`, `numberedBand()`: question numbers on a page |
| `index/questionregions.ts` | `regionsFor()`, `setUp()`, `widened()`, `endsPaper()`: each question's regions |
| `index/headings.ts` | `sections()`, `headings()`: section and part headings |
| `index/sources.ts` | `readSources()`: History's sources |
| `index/studies.ts` | `caseStudies()`, `giveStudies()`, `sectionLeads()`, `leadIns()` |
| `index/choices.ts` | `choices()`: the choices a paper gives |
| `index/scheme.ts` | `readScheme(ms, questions)`: the key and each written question's scheme area |
| `index/labels.ts` | `classifyLabel()`, `labelsIn()`, the label filters, `buildTree()`; `LETTERS`, `ROMANS` |
| `index/parts.ts` | `readParts()`: a question's tree, its parts' regions, its scheme rows |
| `index/regions.ts` | `settlePaper()`, `settleSchemes()`, `settleRows()`, `settleHead()`, `reach()`: the regions as converted |
| `index/schemegrid.ts` | `schemeGrid(pg, words)`: a scheme page's column rules and borders; `titledColumn()`: a column by its printed title (the Max mark column, a column left out); the assembly's too |
| `index/columns.ts` | `leftOut()`, `cutRegions()`: a scheme's columns left out by `course.json`'s `scheme_columns` |
| `index/marks.ts` | `marksColumn()`, `paperMarks()`/`paperNumbers()`, `schemeMarks()`/`schemeNumbers()`: the one marks reader, shared with the converter's slots |
| `index/facts.ts` | `readFacts()`: each question's marked parts and marks, the printed totals checked |
| `index/supplements.ts` | `readSupplements()`, `refs()`, `paintText()` |
| `index/credits.ts` | `readCredits()` |
| `index/removed.ts` | `removals()`: what a paper lost for copyright, from its notices |
| `index/overrides.ts` | `indexOverrides(course)`, `labelsAt()`, `marksFixes()`, `questionsAt()` |
| `index/write.ts` | `indexFile()`, `indexText()`, `readIndex()`, `indexPath()`, `FORMAT` |
| `index/spec.ts` | `questionSpec(course, id)`, `specOf()`: the converter's input; `paperIndex(course, paper)`: a paper's index file, read once a process |
| `structure/answers.ts` | `runs()`, `clearRun()`: ruled answer space, which the parts' boundary pass needs ([3_structure.md](3_structure.md)) |

Inputs: the paper's `<paper>_paper`, `_ms` and `_supp` sources, `course.json` (each series' `layout`, `parts`, `mcq`,
`sections`, `marks`, `scheme_columns`; `options`; `answer_space`), `shared/vocabulary.json` (`labels`, `index`), `index_overrides.json`,
`credit_overrides.json`, the classification files (for the gate) and the committed index files.

## The index file

`courses/<c>/index/<paper>.json`, one a paper key (`modern_2023`), committed. Every coordinate is in PDF points
rounded to 0.01, pages are 0-based, and keys come in the order below (`indexText()`: two-space indent, boxes on one
line). A file of another `format` reads as none.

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
| `sources` | the paper's source names; `ms` and `supp` null where the course has none |
| `numbers` | the question numbers' style (`face`: the family's look as text, "sans" or "serif", else the family; `bold`) and their column's x per page parity ("0" even pages, "1" odd), the median of the numbers' left edges. A record only: assembly takes each question's number edge from its own number (`assemble/frame.ts` `numberEdge()`) |
| `key` | the multiple-choice key, `[number, letter]` pairs by number |
| `questions[]` | `part` (1, or 2 for a series' Paper 2), `q`, `type` (`mcq` or `written`), `marks` (the facts' total), `page` and `box` (the number), `regions` (the question's area, page by page), `text` (its words in reading order, furniture left out, regions joined by " \| ": for search and `explain`), `section` (its section number where the series has sections, numbered on through the papers, else null), `title` (a "Question n" heading's title after its dash or colon, "Climate change"; G13), `context` (in a paper with part headings: the titles of the section and part it is printed under, `{section, part}`; G15), `sources` (the sources it names, each `{n, regions}`: G16), `removed` (`true`: printed without its picture, left out: [below](#removed-for-copyright)), `part_totals` (its part's or section's printed totals in its regions, each `{page, box, value}`: [Totals](#marks-and-facts)) |
| `stem`, `parts[]` | a question with parts: the stem's regions and each part's `label` (joined by ".": "c.i", "b.ii.A"), `parent`, `regions`, `lab` (its printed label: page, box, text) and `marks` (the facts', null for a part marked with others or printing none). Stem and parts partition the question's area. |
| `scheme` | a written question with a scheme: its area `regions`, `head` (the header row printed over its first row, where there is one), `rows` (one entry a marked row, keyed by label; none where the question is marked whole) and `labs` (each row's printed label); a part's marks are its `parts` entry's (the facts', [Marks and facts](#marks-and-facts)) |
| `choices[]` | the choices the paper gives (G14, only where it gives some): `k` of the groups `of` (each a list of question numbers of `part`) are answered; the totals check and the export's exam check leave the rest's marks out (`unanswered()`, `facts.ts`) |
| `supplements[]` | the sheets ([below](#supplementary-sheets)) |
| `maps[]` | a Geography paper's Ordnance Survey maps and the questions using them ([below](#maps)), only where it has some |
| `principles[]` | the scheme's marking principles by question type, each `{n, title, regions}` ([below](#marking-principles)); a question's `principles` the types it takes |
| `credits` | `{question id: [{text, parts?, what?}]}` ([below](#credits)) |

Parts whose printed content crosses their border are not merged here: the index keeps every part's own regions, and
the converter merges them ([3_structure.md](3_structure.md)).

## Rules and their tags

The code's comments tag the index's general rules; each is a rule about how the papers are laid out:

| Tag | Rule | Where |
|---|---|---|
| G1 | a question number: where it stands and what follows it | `numbers.ts` `candidates()` |
| G2 | the numbers' style: the face the paper's first three consecutive numbers share | `findQuestions()` |
| G3 | where a series' Paper 2 starts | `findQuestions()` |
| G4 | a region holding nothing printed outside furniture is no region | `empty()`, its callers |
| G5 | row rules: level rules spanning 100 pt, 80% drawn | `doc.ts` `buildPage()`, `rowRuleAbove()` |
| G8 | set-up lines naming several questions go with the first | `setUp()` |
| G9 | the marks: the marks column and what counts as a mark | `doc.ts`, `marks.ts` |
| G10 | each page's content area: under its furniture, above its footer | `buildPage()` |
| G11 | two-column pages: the divider and its bands | `divider()`, `twoColumn()` |
| G12 | a line's ink top: what its first line reaches up to | `inkTop()` |
| G13 | a "Question n" heading as a question's number (the scheme's too) | `heading()`, `scheme.ts` |
| G14 | the choices a paper gives, for the totals | `sections()`, `choices()` |
| G15 | section and part headings: a question's context, History's choices | `headings()`, `choices()` |
| G16 | History's sources: cut out of the questions, given to the question naming them | `readSources()` |
| Rule A | a region on a continuation page starts under the page's furniture (G10's top) | `regionsFor()`, `writtenRows()` |
| Rule B | a boundary never cuts an item; B4: a drawing or picture printed past its region widens it | `clear()`, `regions.ts`, `reach()` |

## The document view

`ixDoc(doc, measures)` (`index/doc.ts`) is the index's view of a document, built once a document and each page on
first use.

**Words.** A page's words come from its lines (not its rows): split at spaces, at gaps over `WORD_GAP` (0.2 em), and at
a glyph stacked on the one before (starting before the previous glyph's middle, half an em off its baseline: a
fraction's 8 over 3 is no "83"). So a raised decimal point joins its digits ("0·60" is no stray "0" mark) and scripts
stay with their base. Each `IxWord` has its text, box, glyph ids, family, `bold` (every glyph bold), size, `furn` (its
first glyph's furniture reason), `row` (its line) and `level`. `ix.text(p)` is a page's words in order;
`ix.furnitureText(p)` its furniture words in capitals (end phrases in small capitals, "[EnD oF QUESTion PAPER]", match
as printed).

**The content area (G10).** `top` starts 2 pt above the paper's "MARKS" header (a word "MARKS" in the top tenth,
right of 0.7 W), else above the document's usual one (the median over the pages that have one), else at 3% of the
height; it goes down to the bottom of any furniture printed above the page's first content (a running heading,
"(continued)", a scheme's header band), counted only in the page's top 30% and left of 0.7 W (the margin column's
furniture stands beside the content), a header band's foot counting up to 2.5 pt under the first content's top (a
table's side rules start inside the band); it never passes the first content (1 pt above it at most). The first
content is the first word, drawing or picture outside furniture; a word in a header band on a header title's row is no
content ("Worth ½ | Worth 0" beside "Mark Scheme"). A scheme's "(continued)" line of cells carried over is a band of
furniture (`continued`, from its table's top border to its foot: 1_reading.md, "A continued row's rules"): a drawing
starting in it, a column's rule running on down, starts at its foot, and the band's foot counts as a header band's, so
the page's content starts under the line (N5 History 2014 MS's "3. (Continued)", 12.7 pt on 35 questions; old Higher
Mathematics 2012 MS's boxed "3 continued"). `bottom`: the footer line with a "[Turn over" above it left out
(`footerLine(page, v, false)`).

**Row rules (G5).** `page.rules`: the rule levels spanning `ROW_RULE` (100 pt) with `ROW_DRAWN` (80%) drawn
(`rules().rowRules(100, 0.8)`), top down. `rowRuleAbove(page, y, reach = 16, x?)` is the lowest one within reach above
y (and 1 pt below), crossing x when given (a label's column: an answer column's inner rule is no row's border); its
bottom edge.

**Ink tops (G12).** `inkTop(ix, page, top, x0, x1)` climbs from a line's top through the page's ink over [x0, x1]: glyph
boxes joined with their ink (a tall bracket's ink reaches past its em box), never furniture's (the margin note, a header
row of titles); drawings outside furniture no larger than `TALL` (20 pt) either way (a fraction bar, a root's tick, an
outline character), and larger drawn shapes, never rules, across the line only (a drawing beside a number rising over
its line: old AH Biology 2009 Q21's Hydra and its label "mouth"; old AH Mathematics 2012 MS Q7 (a)'s graph). A box counts when it overlaps the top by more than half a point, starting within `REACH` (30 pt)
above; a loose box (a glyph under 0.8 of the page's text size alone on a line of such glyphs, or a drawn shape) counts
when it touches within `TOUCH` (1 pt): vector arrows, a matrix's top row. A stacked script fraction is one box: its bar
(a level drawing no wider than `TALL`) with the small glyphs centred over and under it whose ink lies within `STACK` (0.5
em of their size, the formula reader's `DEN_GAP`) of it, so a line its denominator stands on climbs to its numerator
(MathType sets them 0.29 to 0.39 em off the bar, more than `TOUCH`: N5 Mathematics 2015 Q14's 8^(5/3) and 2021 Q15's
16^(3/2), Higher Mathematics 2021 Q6's x^(3/2), 2024 Q5's and 2026 Q10's limits π/7 and π/3, AH Mathematics of
Mechanics 2016 Q13's e^(x/12): each numerator had been the question before's, a region of its own on the next page or
the foot of its last). It repeats from the new top until nothing rises.

A part's start climbs over its label's line only as far as that line's text runs (`textEnd` in `index/parts.ts`): the
words within a line's height of the label, and character-sized drawn shapes (`OUTLINE`, 1.5 of the label's height: a
formula printed as outlines, AH Mathematics 2019 P1 Q1 (c), Q4 (a)), on to the first gutter wider than `TEXT_GUTTER` (30 pt). What stands past the
gutter is no part of the line: a figure beside the text, reaching up, had given (a) and (b) one start and (a) no
region (old Higher Mathematics 2009 Q5, Q7), and (c) (b)'s last line and mark (2008 Q2).

**Marks columns (G9).** Each document's are measured once with its measures (`measureColumns(doc, furniture)`, kept
in `DocMeasures.columns` and the measures cache), from its words and furniture, with its usual "MARKS" header top:
every worker meeting the document reads them there instead of reading every page's words again.

| Layout | Column |
|---|---|
| Current (`layout: "current"`) | `marksEdges()`: per page parity, the right edge lone 1-2 digit words past 0.75 W share on most pages, then the most of them (each rounded edge votes for itself and the point either side): a column runs through the paper, and a graph's axis numbers on one page (N5 Geography 2024 Q8's fourteen) never outnumber it |
| Old | `marksCentres()`: per page, the centre most lone 1-2 digit words past 0.85 W, or under its "Marks" heading in its column (within `HEADED`, 6 pt, of its middle), share; else the centre of its "Marks" heading (past 0.75 W, anywhere on the page). `marksTops()`: a heading part way down (below 15%) tops its column: nothing over it there is a mark (old Higher Biology 2007 Q6, 2012 Q10: a column starting under the page's graphs) |
| Schemes | `maxColumns()`: per page, the "Max mark" column ("Max" over "mark" within 20 pt, or beside it within 12 pt; old Higher Physics' "Inner Margin"), 6 pt either side of the title; a page without one takes the page before's where a mark ("2", "(6)", "1,1") stands alone in it, else has none (old Higher Biology's extended-response pages print theirs at the page's edge, Section B's column running through their text) |

A number is lone (`alone()`) when no word on its line ends within 1.5 of its heights before it.

**Two-column pages (G11).** `divider(page)`: the vertical strokes in the page's middle fifth (0.4-0.6 W, longer than
20 pt) at one x (within a point), joined where under 6 pt apart, a sixth of the page tall in all and crossed by no word;
the longest wins, and its stretches are the page's bands. With none, the widest gutter of 10 pt or more no word
crosses, nearest the middle, without bands.

## Questions

`findQuestions(ix)` (`index/questions.ts`) finds a question paper's numbers in reading order and gives each its regions.

**Candidates (G1).** A word starting in the number zone, left of 0.16 W, or 0.45-0.58 W on a two-column page (its right
column), that is one or two digits and "." or "," (a stop set apart within 3 pt on its baseline joins it: "17 ."; a
raised decimal point is no stop), or digits and "." glued to the question's first word ("31.The"). Nothing may stand
to its left on its line (in the right column, nothing within 5 pt of a bold number, 20 pt of another), and a word must
follow within 45 pt, or nothing within 100 pt (not in the right column), or the number is bold. "1. (continued)" is no
candidate (a paper of few questions would read it as Paper 2's restart at 1: AH Statistics' Paper 1). A `question`
override puts a candidate at its place instead.

**Headings (G13).** The social subjects head each question "Question 3" on its own line (Geography, History). The
vocabulary's `questionWord` ("Question", any case: N5 Geography 2014 prints "QUESTION 10") at a line's start in the
number zone, followed within 12 pt by one or two digits (a colon glued, "1:", or a stray "Q", "Q18": N5 Geography
2018), is a number when nothing follows on its line but a mark in the marks column, or a title after a dash or colon ("Question 12 — Climate change",
"Question 1: Lithosphere"), kept as the question's `title`; never a line saying "(continued)", a contents line ending
in a page reference ("page 14", "(Page 20)", "page 16–17"), an acknowledgement's "Question 9 Tom Young
Wildlife/shutterstock.com" (text after the number with no dash or colon), a rubric's list of choices ("Question 3 —
depression" with an OR on the next line or the line before: Psychology's "Attempt ONE Question"), the column's "MARKS" header set on the
heading's line (N5 Geography 2023), or any line of a cover (a page printing the paper's "Total marks —", whose list of
options would number Paper 2 again, unless it also prints the marks column: N5 Sociology opens on its Question 1). The number's box is the heading's two words; the converter's number slot keeps
the printed form ([../format.md](../format.md#slot), `form`).

**Two-column pages.** `twoColumn()`: a page of an old-layout series with multiple choice where some candidate in the
right column (past 0.42 W) is a multiple-choice number and no candidate is past them. Elsewhere only the left zone
counts (a table's "4." at 0.55 W is no question). A page with no drawn divider tells a band of columns by its numbers
(`numberedBand()`): a right-column number between two left ones, printed above the lower, reads across, so the columns
end over the lower, which is printed across the page, as where a drawn divider ends (revised Higher Biology 2013 P1's
Q8 and Q9 side by side over Q10; read down the columns, Q9 came after Q10 and was lost).

**Style (G2) and sequence.** The paper's first three consecutive numbers in one face (`lookOf(family)`, else the
family: the house face and Trebuchet's other cuts are one) and of one kind (headings or numbers) set the style, and a
number of the other kind is never one (a "1." of a list on a paper numbered by headings); with none, the first number's face. A number
in another face is accepted only when it is the expected one and a part label follows it on its line; one in another
weight only when it is the expected one (N5 Physics 2014 prints "2." regular, the rest bold; a list's regular "4."
inside AH Biology 2019 Q2 is no question 4). Accepted numbers run from the expected one to
3 past it. A number more than `INDENT` (12 pt) right of the last one is a numbered step inside a question (not on
two-column pages).

**Paper 2 (G3).** A series with `parts: 2` starts its Paper 2, numbering from 1 again, at a page (the fifth or later)
whose text holds the vocabulary's `paperTwo` and `paperTwoWith` ("Paper 2", "Total marks") once Paper 1's `mcq`
questions are seen (one question, for a series without multiple choice), or at a restart at "1." on a later page than
the last number once half of `mcq` are seen. A series with `parts: 3` or more starts each further part at the next
restart at "1." on a later page, once two of the part before's questions are seen (old and Revised Higher Biology's
Section C; old AH Biology's `parts: 5`, Section C's three units each numbered from 1). A number placed by hand
(`index_overrides.json` `question`) stands where it is placed, never taken for a step inside the question before. `mcq` is the series' count from `course.json`; `course.isMcq()` says a
series with `parts: 2` and `mcq` over 0 has a Paper 1 all multiple choice, otherwise the first `mcq` numbers are.

**Covers.** Before the first number, a page whose text matches `cover` ("Read carefully") is skipped: an old cover
numbers its instructions too. So is an answer grid's page of instructions wherever it is bound (`grid`: its "Sample
Question" and "The correct answer is"), whose numbered instructions would read as questions 1-3 (scotpapers' AH
Biology 2016-2019, the answer booklet bound after Section 1).

**Regions.** Each question runs from its number to the next question's number, page by page:
- **The top** on its first page is the ink top (G12) of its number's line. On a continuation page it is the content
  area's top (rule A).
- **The bottom** is the next question's top when it starts on the same page (in the same column), moved clear of any
  item it would cut (rule B: `clear()`: a glyph, drawing or picture outside furniture, shorter than half the page,
  moves the line to its top when its centre is below the line, else to its bottom, until clear); else the content
  area's foot. A "[Turn over" or "[END OF …" printed inside the region ends it 3 pt above.
- **Columns.** On a two-column page a region spans its column (`[0.04 W, divider − 3]` or `[divider + 3, 0.97 W]`)
  within its band; a question in the left column runs on into the right one. On a current-layout page the region spans
  from 24 pt to the "MARKS" header's right edge (or the body text's, if further), from another page's header where the
  page has none; a multiple-choice question on a page without one spans `[24, W − 24]`. An old-layout page's region is
  the whole width.
- **Pages.** A page whose furniture says "BLANK PAGE" is skipped (unless the next question starts on it). The last
  question of a part ends where the page before matched `ends` ("[END", "END OF"), the page matches `pageEnds` ("Total
  marks —" of a cover, "BLANK PAGE", "ADDITIONAL SPACE"), or the page has fewer than 8 words; it
  never runs onto the page the next part's first question starts on (that page's heading and instructions are the
  next part's: old Higher Biology's Section C).
- **Sections and parts.** A question ends at the next section's or part's heading (`sections()`, `headings()`; a part named alone, "Part B", the margin column's "MARKS" left off its line, only at the margin or centred: else it labels something, a drawing's "Part A") where that comes before the next
  question: what a section prints before its first question, its rubric or its list of questions with their pages, is
  no question's (Higher Geography 2015-18's and N5 Geography's Section 3 page, "Attempt TWO questions" over "Question 7
  River Basin Management Page 9 …"; N5 History 2015-17's "Answer the following questions using recalled knowledge …"
  under each section's heading). It had been the last question's before the section, drawn under it (the maintainer's
  review, 2026-10-29).
- **Empty regions (G4).** A continuation region holding no glyph, drawing or picture outside furniture is dropped,
  however tall; one with content is kept, however short.
- **Widened.** On a two-column page a region at the outer edge reaches out to glyphs printed up to 30 pt past it
  within its height (a diagram's labels in the margin).
- **Reach (B4).** A drawing or picture outside furniture whose centre is in the region but prints past its sides or
  foot widens the region to it (graph paper into the marks column, a mock web page wider than its column).
- A question of more than 16 regions warns.

**Set-up lines (G8).** A line "Questions 24 and 25 refer …" (`setupHead`, numbers joined by "and", "to" or commas,
then a `setupVerbs` word: "refer", "relate") printed above the first named question, on the page it starts on and
within its column, goes with that question, whose region then starts 4 pt above the line; the other questions named
take a region from there to the first one's number line as their first; the question before ends 4 pt above the line
(its regions under 6 pt dropped). On a two-column page a block with a line running over the gutter (`overGutter()`: a word
across the divider, or two a word space apart either side) is printed across the page: from the line to the first one's
number line (or the top of a drawn band, the rule its divider hangs from being the page's) it is the page's whole
width, a first region of each question named, and the first one's column goes on under it (revised Higher Biology 2013 Q8 and Q9's two graphs).
An instruction ("Answer questions 1-20 on the answer sheet") names no set-up verb,
so is never one. And a line above a part's question 1 matching `ahead` ("For questions 1 (a) to (f) …", "Refer to
supplementary sheet … question 1") starts that question's region.

**Sections.** Where the series has `sections`, "SECTION n" headings (`section`: `^SECTION (\d)\b`) after the cover, in
order, give each question the latest at or above it (at least 1). A cover (a page printing "Total marks —") is
passed over, and after a later one the numbering may start at 1 again: Higher Geography's Paper 2 has its own
Sections 1 and 2, numbered on as the paper's third and fourth (`sections` in `course.json` names them all). Each
heading keeps the lines under it on its page before the next question or heading, its rubric.

**Headings and contexts (G15).** "SECTION 1 — SCOTTISH CONTEXTS — 29 marks" and "Part A — The Wars of Independence,
1286–1328" / "PART B ― HISTORICAL SOURCES ― 40 marks" / "SPECIAL TOPIC 1: THE WARS OF INDEPENDENCE, 1286–1328" (old
Higher History's, a part's) / "(1)  Northern Britain from the Romans to AD 1000" over "Part 2" (old AH History's field,
a section's, and its part) lines at the left half or centred (never on a cover, a contents page listing
the paper's sections, a line ending in a page reference, a "(continued)" running head), each with its title (its marks
and the margin's and header's words left off) and its rubric (the lines under it before the next question or
heading); a running head repeating the last heading's number is the same heading (AH History's "1249−1334" against
"1249–1334"). In a paper with part headings (History's), each question records the titles of the section and the part
it is printed under, its `context`: the classification's unit by rule, and `left_out.headings`. A question its
section's rubric puts in neither part ("Attempt EITHER Part A AND Question 7 OR Part B AND Question 7", N5 Modern
Studies 2018 on) has its section only, though printed after the last part. A paper without part headings records none (a science's "SECTION 1 — Answer grid" would title nothing). Lines are a page's words whose
middles lie within 3 pt (a dash set taller than its words is on its line: N5 History 2014).

**Choices (G14).** Where a candidate answers some of the questions, the totals read the choice. A rubric naming its
questions counts anywhere in the paper, its covers too, each list once: "EITHER Question a OR Question b" (or each way a run of its parts, "either questions 3(a) – 3(c) or 4(a) – 4(c)", N5 Philosophy's), titles after
the numbers and as many ORs as it prints (Higher Psychology's list), is `k` 1 of `[[a], [b], …]`; "Attempt ONE question
from Q2, Q3, Q4, Q5 or Q6" and "Attempt Question 1 and ONE other from Questions 2, 3 or 4" that many of those named;
"Attempt questions 1 and 2 and any THREE from the following FOUR questions" that many of the paper's others. A section's
rubric "Attempt (any) TWO …" (ONE to FOUR, never "… parts") is that many of the section's questions not in such a list
(N5 Geography's six global issues, any two), and "Attempt Question 1 and ONE other question" that many of the rest.
"Attempt EITHER Section 2 OR Section 3" (Computing Science's cover, Art and Design's) is one of those two sections, and
"Attempt ALL questions on DESCARTES or ALL questions on HUME" one of the section's two groups, split at the line printing
the second name, which with an "or" over it is furniture and ends the question before. The index file keeps them (`choices`). Nothing on the site models a choice:
a learner picks by filtering (the maintainer, 2026-10-28). History's (G15): a part heading's rubric "Attempt TWO
questions" (AH's essays) is that many of the part's questions; "Attempt ONE part", on a cover (N5 History prints it
only there, under each section) or under a section heading, is one of the parts of the section named on the line
above it or printed before it, else of the paper (so "Attempt EITHER Part A OR Part B"); "Attempt one question from the
Part you have chosen" is one part of its section and one question of the part; "Attempt ONE Section", or "Choose ONE
section" (a cover's too), one of the paper's sections. Choices
nest: a group's marks are its own answered ones (AH: two essays of five in each of ten sections, one section
answered). "[Now attempt either question 29(a) OR 29(b)]" makes the question's lettered parts alternatives, its marks
one alternative's (N5 History 2022-23's modified papers); alternatives of different marks are a problem.
"Questions 9 and 10 each contain a choice", at a line's start, gives the questions it names their alternatives: bare
"A" and "B", or lettered parts where an "OR" parts them (Environmental Science). Both are phrases of the fixed list,
furniture, marked `choice` ("lettered", "named"): `choiceNamed()` gives the numbers their #s matched.

**Case studies.** A case study, article or scenario several questions share (`caseStudies()`), printed before them: from
a rubric ("Read ALL the following information and attempt ALL the questions that follow") or its section's start, to the
line handing over to its questions ("The following questions are based on the case study", "Questions"), else to the
next question. N5 Business Management's second one, after a question, starts under that question's last mark. Numbers
inside one are no question's (an exhibit's numbered list). Its block, exhibits and all, is cut out of the questions round
it and given as a source, `n: "case"`, to the questions after it up to the next study or section; the hand-over line
goes to its first question, and leaves the question before. What a section prints between its rubric and its first question, words no fixed phrase
explains, is a study too (`sectionLeads()`: Higher Philosophy's "Read the following passage.", Higher Physical Education's
table), from the frame or picture over its first words (`leadTop()`: its 2017 scenario, the photograph first; a rubric naming an excerpt or extract "below" is no furniture and starts it, 2016's "Read the sports magazine excerpt below …", where "the scenario below" stays out), never reaching a question that has its own study (Higher Economics 2019 Q2), unless its first question names it
("the diagram above", N5 Business Management 2021 Q3): that question's own, as printed. The lead may fill the
heading's page, its question starting on a later one (N5 Environmental Science 2018-19's Section 2 introduction, its
series printing SECTION headings: `sections` names them), unless its lines name the pages of the
section's questions (N5 Geography 2014-17's Section 3 list). A study after a question starts
under its last mark, or, that question removed, on the page after the hand-over before it (2021's Q1). Its rubrics count
as furniture too, a section with no `sections` heading starting from its opening line (old Higher Business Management's
Section One, the study closed by "QUESTIONS"); a study stays in its part, and one whose passage or case study is itself
removed goes to nobody (2013's). A passage for one question ("Read the following case study and answer the question below", "… and answer question 1",
Care) stays in that question, as printed, and leaves the question before it (`leadIns()`), one naming a part of the
question it stands in staying between that question's parts ("… and answer question 5(b)", Higher Care 2019); so does a picture's line over
the number it serves ("Image for Q2", Art and Design's, the picture between it and the number), a line under its picture
("Refer to this image …", Higher Photography's: the lead starts at the picture) and a rubric's list of options ("Select ONE
of the following media texts:", N5 Media's, in its capitals: a question's own "Select one of the following" stays in it).
And a line of words furniture left, past the question before's last mark, naming the next question of the same part
by its number alone (singular, no list or part after it), is that question's lead: "In question 2, ONE mark is
available for coherence and ONE mark is available for relevance." (old and revised Higher Biology and Human Biology),
since it says how that question is marked (audit decision 4); never the question's own number row ("Question 8 —
Tourism") nor a list's entry naming its page. The paper's other directions are fixed phrases, furniture (decision 4:
"Attempt EITHER question 3(a) OR 3(b)", "[Now go on to Section 2 …", the fold-out pointers).
Then a check: a line a question still holds past its last mark that names another question by number is an index
problem (`strayNames()`), a paper's new wording to read.

**Sources (G16).** A source's block starts at its label at a line's start, left of 0.13 W ("Source A", "Source B is
from …", "Source A from Michael Brown, …", old AH's "SOURCE A"), at a numbered label centred over it (N5 Modern Studies' "SOURCE 1", "Source 1", "SOURCE 2: Food poverty in the UK": its middle within 5% of the width of the page's, the line's own words, never "MARKS" beside it), or a lead-in naming it ("Sources A and B are about …", "Source C describes
…": the first named's; a question's own lines are indented past its number), and runs to the next block, a question's
number or a part's label, a heading (never a running one's "(continued)"), a fixed rubric ("Attempt ALL of the following
questions", "[Now attempt either …]"), the question's task printed under its sources ("Using Sources 1, 2 and 3, …", "You
must decide which option to recommend", N5 Modern Studies') or an "OR" line, on over a page's foot to the next page's content. Every block is cut out of every question's
regions (N5's sources sit between the question before and the one naming them; Higher's and AH's four come together
before a part's questions), and goes to the question whose words name it ("How fully does Source D …", "Sources B and
C"), in its section and part, and in the numbering's part of the next question after the block (or of the paper's
last: N5 2022's Source D after its Q95's number; or of the one before where a heading stands between them: N5 Modern
Studies 2014's Q3, its sources under its number and each part numbered afresh), the question's own (old AH History
2014's eleven fields, each with Sources A-D under no heading the index reads): the question's `sources`, converted as pieces of their own (`source:A`: index/spec.ts),
each with the part naming it where one of its parts does (`part`: N5 2022-23's "(b) How fully does Source E …"; the
export puts it on the piece). A paper with no source labels has none.

**Text.** Each region's words outside furniture in order, regions joined by " | ".

## The scheme

`readScheme(ms, questions)` (`index/scheme.ts`).

**The key.** On each page, a number "N." (1 to `mcq`), or "1.03" (a paper and its question, old Higher Mathematics
2007-09 MS), followed on its line (middles within 5 pt, within 160 pt to the right) by a lone letter of the course's
`options`. The key is the page holding most of it and the pages either side of it
while the key is incomplete and they hold five or more (its first page can hold the fewer: revised Higher Biology 2013
MS's 14 over 16); pairs sorted by number.

**Where written rows begin.** After the key's last page in a two-part series with multiple choice (the written answers
start on the page after it); from the key's first page in a one-part series (the written numbers follow the key's). A
series with `written_after_mcq` (old Higher Mathematics: Paper 1 runs on past its multiple choice) reads part 1's rows
from `mcq` + 1 there, and part 2's from the first page saying "Paper 2" after them, its last question's notes before
that heading being none of its.
Without multiple choice: the first page whose opening fifteen words match "Instruction(s) for each question" (AH
History 2016 MS: "Detailed Marking Instruction for each question") or "Sample answer and mark allocation", else after the last page opening "General Marking Principles", else page 0; a two-part
series without multiple choice starts its Paper 2 rows at the first such heading after the page printing "Paper 2" and
"Marking", else at the first such heading after the page following one printing the first paper's END phrase (Higher
Geography's Paper 2 scheme cover names the paper, "Global Issues and Geographical Skills"), else at the first table
after that cover (or on it, where a "Section 2" heading stands over its first question: old Higher Business Management's has no cover): a page with "Question" in the number column and the Max mark title on its line, past the principles
printed again (Higher Mathematics 2015 MS's Paper 2; `tableAfter()`). A question's number may
be a heading's, "Question 6" (AH History's schemes repeat the question after it: G13), its number with a stop ("Question
16.", AH History 2026), joined to the word ("Question79", 2016), or with a part's letters ("Questions 73ab", AH History
2018); a heading far under the page's text size is none (N5 Applications of Mathematics 2026 MS heads each table
"Question 1" at 2 pt, hidden text, its own row numbering it). A scheme heading three of its questions or more so
(as many as the part has, if fewer) has no question by a number alone, but where it heads the first row under its own heading on that page, "1. (a)", the row starting there and the table's header its own (N5 Psychology 2019-23, old Higher Geography 2014-15; AH History 2016-18 MS number their general
principles "1." to "6." before them, the first question's heading not on a page's opening words). A series of three parts or more
without multiple choice starts each further part's rows on the first page whose running head names another part
("Section 1, Context B", "Section 2, Part A": N5 History 2014's twenty contexts, each numbered from 1) or whose
heading does ("SPECIAL TOPIC 2": old Higher History's five, each numbered from 1, after Paper 1's essays); the part
before's last question ends over that line, or over the part's first row where the line is lower (it once ran on to
the page's foot, under the next part's first rows). A scheme naming no part (old AH History 2014) starts each further
part at its restart at 1 after the part before's last question, in the order `scheme_parts` gives where the scheme
prints the parts otherwise than the paper (each field's Part 1 then its Part 2; the paper every Part 1 first). Each further part (`parts: 3` or more: old Higher Biology's Section C, old AH Biology's three units) starts its
rows after the part before's last question, which ends there, and after its own "Section" heading at a line's start
where one follows ("Section C: Animal Behaviour"; the numbered points of the essay before it are no questions); a
sliver of 3 pt or less left of the last question on the next section's page is dropped.

**Written areas** (`writtenRows()`): numbers (one or two digits, with or without a stop, alone or before "(", or with an
alternative's letter, "1A" or "1b", or "1.03" for a paper and its question) in the left 16% of the page, at the page's
text size (a bullet's raised "•³" stands in that column: at most 0.75 of it is no number, Higher Mathematics 2015 MS),
under no notes' heading (`inNotes()`), nothing to their left on their line, from the expected one to 2 past it (never past the paper's
last question of that part). A scheme coding its questions has no others: old Higher Mathematics 2007 MS's "1.01" to
"1.11" over the instructions to markers' own "1." to "7.", which otherwise took every question; a code counts at any
size (2009's are 6 pt). A number jumping past the expected one is no question where the expected one stands later in
the column (old Higher 2011 MS's "7" in Q4's working, which took Q5 and Q6's schemes). A glyph under `HIDDEN` (1.5 pt)
is in no word (`readWords`: N5 Mathematics 2024 MS's 1 pt "2" before its "11."). A written question left with no area
is a problem the index reports (`unschemed`). Once a section heads a question by its alternative's letter ("1A"), a later question whose
paper names alternatives is found only so ("2A"), never by a point's "2." in the same column (old Human Biology 2013). The first number found sets the column (later ones at most 15 pt right of it, unless under
the page's "Question" title) and the weight (a number of the other weight is taken only when it is the expected one and
"(a)" follows within 30 pt, it is the first row under a "Question" title, or no number of the first one's weight with
its number comes before that weight's next question, one or two past it: Higher History 2015-16 MS set "3.", "6.",
"12." regular among bold numbers, AH Mathematics 2016 MS's regular points "1." to "4." under each bold question are
none). A question's area runs from its number
to the next question's:
- **The top** is the row rule within 16 pt above its number that crosses the number's column (G5: an answer table's
  top rule in another column is no row's border, Higher CS 2019 MS Q6), else its number's ink top (G12) across the
  page.
- **A header row** (words "Question", "Sample", "Answers", "Answer" or header furniture, left of half the page, from 50
  pt above the next number) printed just above the next question's number ends this area above it: from the row rule
  over it, its top border, else 4 pt over its words.
- **Pages**: continuation pages from the content area's top; a continuation holding nothing but furniture and rules is
  dropped (G4: a scheme table's borders alone are not content). The last question stops after a page printing an END
  phrase, before a page of fewer than 10 words or a page printing "Paper 2" and "Marking". A page printing "PAGE
  INTENTIONALLY BLANK" stops nothing and is no region (N5 Mathematics 2026 MS's Q13, its part (c) after one).
- **"Total marks."** A closing "Total marks" row ends the last region at the row rule above it, or, where that rule
  lies within 15 pt of the region's top and the region is not the only one, drops it.
- Landscape pages are read at their own width.

**Notes (`inNotes()`).** A word under a scheme's "Notes:" or "Commonly Observed Responses:" heading (standing alone on
its line, left of 0.16 W), no row rule or table head since, is a note's: its numbers are no questions (N5 Mathematics
2026 MS sets question 5's notes in the questions' own weight and column), and a label there is a worked response's
unless a mark stands on its line past 0.8 W (a part's row can follow notes with no rule: Higher Applications 2025
Q4 (b)). The rule closing the heading's own shaded band, within 4 pt of it, is no row's (Higher Mathematics 2015 MS).

The areas and their rows are settled afterwards ([below](#settling-the-regions)).

## Part labels

`labelsIn(page, rect, scheme, alts)` (`index/labels.ts`) finds the label tokens of a region: words in the rect (2 pt either
way), "(a" and ")" printed apart joined (AH Chemistry 2014's "(a )"), a turned word none where most of them are upright (a
graph's axis title, "Average dry mass (g)": old Higher Biology 2007 Q6), each read by `classifyLabel()`:

| Form | Reads as |
|---|---|
| "(a)" … "(h)", "(j)" | a letter (`labels.letter`) |
| "(i)" … "(ix)" | a roman (`labels.roman`) |
| "(a)(ii)" | a letter and its roman at one place |
| "(A)" … "(F)", "(I)" … "(IV)" | a sub-item (`capital`) and a sub-sub-item (`subroman`) |
| bare "a", "ii" (schemes only) | where the scheme's labels stand: left of 0.13 W (letters) or 0.17 W (romans), or under the "Question" title |
| bare "A", "B" ("A.") in a question whose text says "Attempt either A or B" (`alternatives`, `alternativesOf()`) or a rubric names (a "named" choice phrase), or a scheme's "1A" or "1b" | an alternative, read as a top-level letter ("A", "A.i"): on the paper where its letters stand, on the scheme where its labels do (with its number, also where the scheme's numbers stand) |

A question's alternatives are answered one of the two: its marks are one alternative's (`isAlternative()`: a part whose
top-level label is a capital, which no other part has; [Marks and facts](#marks-and-facts)). A scheme lettering the
alternatives "(a)" and "(b)" where the paper prints "A" and "B" names them in order (Higher Human Biology 2015 Q14),
each only where its capital is not printed; a printed "9. A (b)" is A's. An alternative's own lettered parts are its
text, its mark one figure at its end (Higher Environmental Science 2016 Q10).

Control codes printed for the brackets (U+000B, U+000C) are brackets; a scheme's "Ii" is "ii". A token is dropped when:
it stands right of 0.24 W (0.23 W on a scheme; a capital may stand to 0.3 W); it is bare and stands where the scheme's
numbers stand (within 5 pt); it is a bare single letter (not i, v or x) set within 4 pt of a word that is no label (a
formula's: AH Mathematics' "c = −28"); other text stands to its left on its line (a number, a stray backtick or quote,
or a scheme's "(3,4)" totals aside); the first word after it and any labels beside it is "(continued)" (a sentence's
"continued" is no marker: N5 Biology 2023 Q9 (a)(ii)).

Then, in order (`readParts()`):

| Filter | Rule |
|---|---|
| `figureLettersDropped` | a letter more than 12 pt right of the question's leftmost letter on its page labels a figure |
| `calloutsDropped` | romans before the first letter, where letters follow, are a figure's callouts |
| `ninthLetter` | "(i)" after "(h)" in the letters' column (within `LETTER_X`, 4 pt), or followed by another "(i)", is the ninth letter |
| `itemsDropped` (current layout) | a part's sub-labels are items of its answer when the part prints its own mark and none of them does |

`buildTree()` makes the tree: a letter is a top-level part; a roman goes under the current letter (or is top-level
without one); "(a)(ii)" is the letter (a parent with no region of its own) and its roman; a capital goes under the
latest leaf, a sub-roman under the latest capital. Labels are joined by "." ("b.ii.A"); a label repeated on a
continuation page keeps its first. Each label's line starts its part's region: at its ink top less 2 pt, or 3 pt above
the label where that is higher; a label printed in a box of its own from just over the box's top (`boxTop()`: the row
rule within `SNAP` above it, uprights from it down past the label on both sides, no upright ending on it from above,
which would make it the row above's foot as well: AH GC 2025 Q3 (a)(ii)'s "Stage 2" box).

## Parts and scheme rows

`readParts(paper, ms, question, scheme, overrides)` (`index/parts.ts`), for each written question:

1. **Labels** read in its regions, with the overrides' labels in place of any read where they stand; filtered and made
   a tree ([above](#part-labels)).
2. **Regions**: each part from its label's line to the next label's (any level), a region more than 3 pt tall; the
   stem from the question's top to the first label. A parent printed on its first child's line has none.
3. **Boundaries in the current layout**, in order:
   - **Lead-ins** (`leadIns()`): a paragraph in a part's regions, under its label, that sets up the next part moves to
     it: a line at the label's column or left of it (within `LETTER_X`), of `LEAD_WORDS` (4) words or more, starting
     with a capital, set in the label's face, whose paragraph ends a sentence within `PARA_LINES` (4) lines; cut 2 pt
     over its ink; never when the cut would leave the part above without its own mark. The part's rows on a later page
     count as its own (one line at a page's foot, the next part's set-up over the page: ).
   - **Headed sub-parts** (`headed()`): a short heading printed over a sub-part's label with its mark ("Figure 1  1"
     over "(i)") moves to that sub-part.
   - **After a space** (`afterSpaces()`, courses with `answer_space: "ruled"`): what prints after a part's last ruled or
     boxed answer space (`structure/answers.ts` `runs()`, clear of other drawings, with the region's ruled tables'
     rules taken first as structure takes them: an empty cell is no answer box, Higher CS 2023 Q5) belongs to the next
     part, unless a mark or more answer space follows (a line with a label before it counts: Higher Biology 2015 Q6
     (a)(ii)'s "RuBP ____").
   - **After a mark** (`afterMarks()`, and `afterLastMarks()` between questions of a section; a course answered in a
     booklet, no `answer_space: "ruled"`, `formulas: false`: `byMarks()`): such a paper has no space to end a part, so
     material printed past a part's last mark goes to the next part or question: N5 Economics 2018's chart over Q2,
     Higher Psychology 2018 Q3's scenario box, N5 Geography's "Diagram Q14B". Material is a drawing or picture in a band
     at least 24 pt tall, or a block whose first words name it (`NAMED`). Lines running on from the mark stay (under 6 pt
     below the line before, the mark set against a text's first line), and so do instructions ("You should …", "(Compare
     the sources …)", "Choose …": `TOLD`), and all of it stays where the part or its parent sends the reader there
     ("the following", "below", a closing colon). Bullets alone are no material: "Define the following terms", its
     terms under its mark. Maths courses are left out: a formula's bars and its working under a mark read as a block. A
     section's lead stops at a question printing its own over its number (N5 Economics 2018 Q2). A block whose title
     numbers the question it follows ("Map Q1A" past Q1's last mark) stays with that question (Higher Geography 2016,
     ).
4. **The scheme's rows**: labels read in the question's settled scheme area (`labelsIn(…, true)`), each row starting at
   the row rule within `SNAP` (18 pt) above its label, or touching its top (rowRuleAbove's 1 pt below: a rule over a
   page-top label by 0.5 pt), that crosses the label's column (+0.5), else over its line's ink.
   A rule over the line of labels before is that row's, not this one's (one-line rows with no rule between them:
   Higher Human Biology 2019 Q9 (a)-(d)), unless that line reaches down to this label (a label set lower on its line,
   N5 Physics 2017 Q7's "(E)").
   Then:
   - `reprinted`: a scheme that reprints the question before its answers keeps the answers' labels: bracketed labels,
     then their bare twins (old AH Mathematics 2013); or, where no label is bare, region by region, the labels before the
     first one headed by the question's number (the number straight before it) that repeats a label before it, each
     with a number-headed twin (a page restating the parts it marks over its own blocks, 2010 Q22's (c) and (d) atop page
     10: on a page after the first, the restatement opens its first part's row, that part's block heading out instead,
     never the row before it): each marking block's "22 (a)" (old Higher Mathematics 2010-12, the question restated
     over its blocks: its own "(a)" had started each row, so (a)'s marking fell in (b)'s row). Where no sub-part's label
     follows, a restated sub-part's label needs no twin, its letter's does: a block marks a part's sub-parts together, its
     row the part's (the paper's mark stays on the sub-part that prints it, by `marks` overrides, as the classification
     keys it). A part carried over a page prints "9. (a)" again atop the next (AH Mechanics 2018 Q9): another region,
     kept; one going on "(iii)" keeps its (i) and (ii) rows;
   - `ranged`: "(i)" over "to" over "(iv)" is one label, the range's parent's;
   - the ninth letter;
   - a letter naming no part of the paper's tree is no label (Higher Chemistry 2024 Q1's "(g)");
   - `dropStrayRomans`: a bare "v" or later counts only after its predecessor (velocity);
   - `stacked`: a sub-item's label on the line under its part's, in one cell, starts where that label's row does.

   The tree of scheme labels gives one row per label; a row's continuation regions under 20 pt tall holding no word
   are dropped. After that:
   - a part's first sub-row labelled with the part's own label is the first sub-part's;
   - a row labelled below a part the paper prints without parts is that part's;
   - sub-items (A)-(D) inside their parent's single row are cut at their printed letters at the left of its answer
     column (`subRowCuts()`), each at the row rule within 18 pt above it crossing its column, else 3 pt above;
   - a scheme labelling none of the paper's parts gives the question one row, "q" (old AH Mathematics 2009 Q13).

## Settling the regions

`index/regions.ts` settles each question's pieces once, where they are made, so the file holds the regions as
converted (rules A and B):

**The paper side** (`settlePaper()`):
- A band of the question's area no part covers (thicker than `GAP`, 2 pt, holding something outside furniture; a
  paper's rules count) goes, on the first page, to the first piece when it holds words (old AH Mathematics 2011 Q4's
  matrix row); on a later page, to the piece running on from the page before, or to the page's first piece when that is
  the same piece or a drawing or picture crosses the band's foot.
- A boundary between two parts moves up above a lone item just over it (within `LONE`, 14 pt; no taller than `TALL`,
  20 pt; alone on its line) whose ink the part below touches within `TOUCH` (6 pt): AH Mathematics 2019's outlined
  powers.
- A part's continuation holding only furniture ("4. (continued)") is none (G4).
- Each region reaches its drawings and pictures sideways (B4, not past its foot: what lies below is another part's).

**The scheme areas** (`settleSchemes()`):
- A question's first region starts at the row rule over its number (within `SNAP`, 40 pt, never above the page's
  content top) when ink lies between the rule and its number line (notes printed above the number in the row's other
  columns: old AH Physics 2007 Q1); a continuation of the question before with no rule closing it gives way, as does one a rule closes unless it opens with a part's label: that is the question before's last row, atop the page the next one starts on (N5 Economics 2019 Q5 (d)(ii)), where a note or a table's header is the next one's (old Higher Mathematics 2014 Q4's).
- Where two questions meet on a page, the boundary moves up to the row rule (`rowRuleYs()`: levels spanning
  `ROW_RULE`, 0.4 of the page width, `JOINTS` 80% drawn) above the later one's first line when that line stands above
  its number and the earlier question has text above the rule.

**The scheme rows** (`settleRows()`), read in the settled area:
- A band above the first row on the first page is a row of its own for the whole question, "q", unless it is thinner
  than `LEAD_MIN` (10 pt) and holds words (the first row's own line: old AH schemes' "1 a v = ds/dt"), when the first
  row takes it.
- A band at the top of a later page goes to the row running on, less a repeated table header at its top
  (`pastHeader()`).
- A boundary between two rows moves up to the table's rule above it when text starts between them (a row's first lines
  set above its label), or with no rule, above a line it would cut (`CUT`: a glyph reaching 1.5 pt across it both
  ways). A continuation run on to a ruled page with no rule between its top and the next row is the next row's (old AH
  Chemistry 2013 Q13 (b)).
- A region of 0.5 pt or less, and a continuation holding only furniture and rules, are dropped.

**The head** (`settleHead()`): the header drawings (furniture HEADER) nearest above the question's first row (ending
within `HEAD_GAP`, 3 pt, of its top), clustered one under another within `HEAD_JOIN` (4 pt), grown to the rules and
shading they overlap; null where the scheme prints none (old AH Mathematics, AH History's prose schemes). Where no
header is marked, a shaded band with no words in it is one where it ends within `HEAD_GAP` of the first row's top: Higher History's grey band over
every landscape page's table (furniture REPEATED, not HEADER, having no titles; under a section's heading, lower and a
little wider, no furniture at all). This is the file's `scheme.head`.

**No row runs on into the next question's head** (`clearHeads()`, once every head is settled): a question's scheme
regions, its area's and its rows', end where another question's head begins inside them, and one left holding only
furniture and rules (G4) is dropped, never a list's first. Higher History 2026 Q2's last region was page 5's grey band
over Q3's table, drawn as a stray band at the foot of its row and printed alone on a page of a built paper; the old
Biology papers' last questions had a 14 pt strip of the next question's header row.

### A scheme's columns

A series may leave a printed column of its schemes out, named by its title in `course.json`
(`"scheme_columns": {"leave_out": ["Outer Margin"]}`: old and revised Higher Physics, whose last column holds each
question's total on one row; the maintainer, 2026-10-14 and 2026-10-26). After the settling above, `leftOut()` finds the
column on each scheme page (`titledColumn()`: the cell between two column rules holding the title's words, compact, on
one line or stacked; a page printing no titles takes the nearest page above's where its grid has the same two rules),
and `cutRegions()` ends every scheme region, row and head on that page at the column's left rule (a last column) or
starts it at its right rule (a first), at the rule's centre: the rule stays the scheme's border. Every later stage
reads a scheme that ends there: nothing in the column is claimed, the frames, the header band, the comparison's
planes and the review page's originals end at the rule. The column runs only down its table (between the grid's first
and last borders): a region wholly over or under it keeps its width (old Higher Physics 2007 MS Q30's last "(½)",
printed over the next page's table across the rule's place). The facts read no totals there (the old layout's come from
the paper). **Problems** (the index fails): a middle column (none known: it would need an assembly step), a scheme page
with regions and no column found, a word crossing the cut, a title printed on no page of the scheme.

## Marks and facts

`index/marks.ts` is the one marks reader, for the parts, the facts and the converter's slots.

**On the paper** (`paperMarks(ix, regions, column)`): words whose middle is in the regions, a number or steps
("2,2", summed) in the marks column (`inMarksColumn()`: the right edge within 2.5 pt of the parity's edge, or the centre
within 4.5 pt of the page's old-layout centre), with no "Total marks" on its line (a "Total Cost" among a question's words is no total: N5 Economics 2021 Q5), no step of an axis's scale (`scaled()`: never a number ending a line of three words or more) and not set against another digit group
within 0.3 of its height ("11 600") or following a list's "5," (old AH Biology 2013 MS's family tree). A region whose
words repeat an earlier one's word for word is counted once. With `total`, the old layout's question totals "(9)": their
middle in the region (in a region ending at the page's foot, their top in it or 10 pt under it; never the next
question's on its first line), past 0.85 W or at the page's centre; not a total alone on its line printed on the next
line under another with nothing between in the column, its section's ("(4)" over "(20)", old AH Biology's units).

**In the scheme** (`schemeMarks(ms, regions)`): 1-2 digit words centred in the page's "Max mark" column, their middle in
the regions, and none of: set against another digit group; stacked over or under another word of its line (a fraction's
part); beside "×" or "÷" within half its height (a product's term: old Higher Chemistry 2013 Q3); with a fraction's bar
just over or under it (no thicker than `BAR_MAX`, 1.5 pt; spanning its middle; no longer than 6 of its heights; its ends
free of vertical rules within 1.5 pt). Where the column prints a cap under its points' marks ("(Max 4)" under a 1 for
each point, Higher Biology 2016; alone on its line, never guidance's "ie max 4 out of 6" crossing the column), the
caps are the part's numbers (`schemeNumbers()`).

**The facts** (`readFacts()`), per question:
- **Multiple choice**: one part "q", 1 mark.
- **Written**: the marked parts are the tree's parts with scheme rows, and in the old layout a part the paper marks whose
  row was missed, a sibling's found (its label inside a reprinted line, "Find (a)", old Higher Mathematics 2007 MS's Q3;
  without this it lost its marks silently) (a row the paper prints no label for goes to its
  nearest printed ancestor), else "q". In the old layout, a row over parts the paper marks one by one, none with a row
  of its own (old Higher 2015 Q26 (b)(ii): (A) 1 and (B) 2), marks those parts. A stem printing marks of its own makes
  the question whole, "q" (old AH Mathematics 2010 Q16), unless the question has `marks` overrides; a stem printing one
  mark before parts starting past (a) or (i) is reported as a missed label.
- **Each part's marks**, read twice: on the paper (the part's own regions and its unmarked descendants'; a first
  sub-part printing none takes its unmarked parent's) and in the scheme (its row's, or the area's for "q"). A single
  paper mark is the part's when it equals the scheme's first number or their sum, or when the scheme prints none (an
  empty Max mark cell; the totals below check it); several paper marks are summed when the sum equals the scheme's sum, or, in the old layout, its
  first number or when it prints none; a single paper mark is a first sub-part's when the scheme prints there its
  parent's total, all its sub-parts' paper marks together (Higher Biology 2023 Q15's alternative A (i) and (ii), one
  "9"), or the total of it and the sub-parts after it whose rows print none (N5 Philosophy 2024 Q1 (d), a "3" at every third row); in the old layout, a parent the paper marks only at its last sub-part (none above, none on its own lines) is
  marked whole when the scheme's marks over its sub-parts sum to it (old Human Biology 2013 Q3 (a)), in either layout,
and the question itself is, where every marked part is so joined (Higher Geography 2026 Q10, "(a) describe …, and (b)
comment …" with 10 at (b), its scheme's row "(a) and (b)"); otherwise the
  part's marks are null and a problem is listed. "q" with no mark
  printed takes the question's printed total, else what its part's rubric says each question is worth ("Answer ONE
  question. Each question is worth 20 marks.": old Higher History's Paper 1 essays, the rubric's line before it in its
  own part, `worthEach()`). A part with neither is marked with another and left out. A `marks` override wins.
- **The question's marks**: its parts' sum, or, where its parts are alternatives ("A", "B": [Part labels](#part-labels)),
  one alternative's (`answered()`); alternatives of different marks are a problem, and so is a written question of no
  marks.
- **Totals**: in the old layout, the totals printed under each question must equal its marks (old AH Mathematics,
  printing none, from the scheme's "(7)" or "(3,4)" under its number), in each part that prints any (old Higher
  Biology prints them in Section C only, a total under a part's last question alone being the part's: old Higher
  Business Management's "(50)"); a question's alternatives print one each, each its marks. A part's printed total is
  read once (`marks.ts`, audit group H): a total right under another, nothing between, is its section's
  (`underTotal`: "(4)" over "(20)", old AH Biology's units), and the one total a part's last question prints is its
  part's when it is the part's marks, or more than the question's own where a question has gone from the part for
  copyright (`partTotal`: old Higher History's "(30)" and old AH History's "(40)" closing each part, whose questions
  print none; old Higher Business Management 2013's "(50)", its Q1 gone). The facts record them in the question,
  `part_totals` (page, box, value): the slots never take one as the question's mark, so it stays the page's, as
  furniture, and the coverage check expects it. An alternative
  with no marks of its own takes the total printed in its own region (revised AH Biology 2013 Q11). Each part's sum must equal what the paper prints:
  its cover's "Total marks — N" (plus what the cover leaves out where a candidate attempts either of two: a section
  whose heading says "attempt EITHER" without naming questions, the second of "Attempt EITHER Section 2 OR Section 3";
  both are read, `either()`), else its sections' "SECTION n — N marks", else the series' `marks`; the questions a
  choice leaves unanswered (G14: of each choice's groups, all but the `k` with most marks) are left out of the sum, and
  a choice whose groups differ in marks is a problem.

`readFacts()` returns the facts and the problems; the file's `marks` fields come from them.

## Supplementary sheets

`readSupplements(supp, paper, questions)` (`index/supplements.ts`) reads a `_supp` source (Graphic Communication's
colour layouts, renders and larger drawings):

- **Booklets.** A "Supplementary source booklet" is named by a question's words like a sheet; "Paper 1 — Supplementary
  source booklet" on its cover gives it to every question of that paper (Higher Environmental Science, its case study
  page filed first in the booklet). "Worksheet for question 2 (a)" is a heading as "Supplementary sheet …" is.
- **Pages.** A cover (page 0 printing a paper code "X123/45/11"), a blank page ("BLANK PAGE", "DO NOT WRITE ON THIS
  PAGE", or nothing printed) and the acknowledgements are no sheet's: read from the page's text in paint order
  (`paintText()`, as MuPDF's plain text: a cover's "N5" and paper code share a baseline).
- **Turn**: the direction most of a page's letters run, if over half of them (90: up the page, 270: down it, 180).
- **Headings** ("Supplementary sheet 1 for use with question 1 (a) (i), (ii) and (iv)"), in the order the turned page
  reads, start sheets: the number from the heading (else the count), the title, and the parts it serves from
  `refs()` ("3 (b) and 3 (d)", "1 (a) to (f)", "6 (f)–(j)", "3 (f) (i) to (v)", "2" the whole question; a part named
  with its sub-parts gives the sub-parts). A page printing two headings is two sheets (AH 2024's 3 and 4); a heading
  saying "(continued)" or repeating the last title, and a page with no heading, belong to the sheet before.
- **Spreads**: a sheet of two consecutive pages is one picture across the fold when an image crosses the first page's
  right edge and the second's left (by `OVER`, 5 pt each way), or `CROSSING` (5) drawings do (by their paths' own boxes:
  the clip cuts the drawn box at the edge), or ink stands in the inner `EDGE` (1.5%) strips of both at the same heights
  (2 pt rows, darker than a pale tint: more than 15% of the rows and half the smaller count).
- **Questions naming sheets**: a question's own words ("Refer to supplementary sheet 2", "sheets 1 to 3", "4a and
  4b"), the marks column's numbers left out, add it to those sheets; one naming an unnumbered sheet goes to the sheets
  already for it, or to the paper's only sheet. In a paper of more than one part the entry names its part too (AH
  Biology's passage sheet is Section 2 Q1's, never Section 1 Q1's). A sheet named that the paper lacks (a number no sheet has, an
  unnumbered one with none for it, or a paper with no supplement; none where the question's own page prints "this image on the supplementary sheet", Higher Photography 2021's) is the question's `sheets_missing` ("?" for an
  unnumbered one) and an index problem; the structure check fails the question on it (`sheets`: AH Graphic
  Communication 2021 Q4's sheet 4 had once been lost whole, with no reason given).
- **Text**: the sheet's words, for search.
- **Pre-release documents** (Higher Applications of Mathematics' data booklet): a cover saying "… a set of four
  documents:" lists them, "1. Deductions from salaries"; the same line heads each document, one sheet each (two may share
  a page), its number and title from it. A question's "refer to the information on ‘Lifetime ISA’ given in the
  pre-release material" adds it to the sheet of that title, else to the one printing those words (2023's "Scottish Tax
  Bands 2022/23", a heading inside its "Deductions from salaries"); case aside.

A sheet: `{n, title, pages: [{page, turn, head?}], for: [{part?, q, parts}], spread, text}`. The export writes the sheets
a kept question uses (a left-out question's are none) and gives each index entry its paper's sheets for its part and
number (a sheet with no part: any part's question of that number).

## Maps

`readMaps(course, paper, questions)` (`index/maps.ts`) reads a Geography paper's Ordnance Survey map extracts, printed
apart from the paper: `papers/<folder>/<year>_map.pdf`, or `_map_a.pdf` and `_map_b.pdf` where the paper has two (N5's
Item A for Section 1, Item B for Section 2). They are no source of the pipeline's (nothing traces or converts them): the
index records each, `{n, title, file, page, for}` in the index file's `maps` ("Map A", "Ordnance Survey map extract
(Item A)", its file, its largest page, the cover being A4), and the questions using it. A question uses a map when its
words name one ("Ordnance Survey map", "OS map", "map extract", "map evidence", "grid reference"): the map its "Item A"
names, else the paper's one map, else its section's (Item A the first section's). The export renders each map used as
one of the paper's sheets ([5_assembly.md](5_assembly.md)). A question naming a map extract ("OS Map Extract number
1659/Exp–OL15: Swanage (separate item)") in a paper with no map file is `unmapped` in the index file
(`unmapped()`): left out (`Course.leftOut`), as no learner can answer it (old Higher Geography's maps but 2011's and
2012's are not kept: 11 questions of 2008-10 and 2013-15).

## Marking principles

`readPrinciples(ms, start, questions, parts, ix)` (`index/principles.ts`) reads the social subjects' marking principles by
question type, printed before the schemes' questions (need 5 of `subjects.md`, *criteria*): a table "Question type —"
over the type's name (its command the title where none is printed), its command under them ("Questions that begin ‘In
what ways . . .’": AH Classical Studies; those tables end at the essays' section), or a
type's heading at the left, lettered or roman, a line ending ":" no heading ("A  Questions that ask candidates to
Describe . . . (4–6 marks)", "i. Questions that ask …", "D  For questions that ask candidates to Explain
the reasons . . .", "Describe questions", "'How fully . . .' question (12 marks)", "The “how fully” question (12 marks)":
four words at most before "question" or an old scheme's "items", "Source Evaluation items", or a name in quotes), its
block to the next type's heading, to a general
section's heading ("General marking advice", AH History 2016-18), or to where the questions' instructions begin: their
heading's line ("Marking instructions for each question", "Detailed …", "Specific …", "Part Two: …", the line itself, not a sentence naming them, though it print in
a page's header band over the first question's table: N5 Geography's), else the first question's number (scheme.ts' `start`); a block's region holding only furniture (the strip between a page's top and the
next type's heading) is none. The index file keeps them (`principles: [{n, title, regions}]`, n the printed letter or the order's),
and each question the types its parts open with (`principles`, `typesUsed`: the type whose title's first two words, or
an alternative's its heading lists, "To what extent or How important or How successful", open a sentence of the part's
text earliest, follow a lead-in's comma, "For a named area you have studied, explain …", or stand capitalised after no
letter, as after Geography's "Question 6" or a mark read before its line, "8 Explain"; a type named by its kind takes
its command too, from a line of its first `ASK_LINES` (3) under its heading ending with its marks, "How useful is Source A
as evidence of… 5 marks", a slash's words each, "How fully/far": "how fully", "how far"; a question none of whose parts
opens with one takes its whole text's, its stem's "… from the sources, discuss: (a) …; and (b) …"). The spec
makes each a scheme piece of the question, `principle:A`, converted as the scheme is; the site export keeps each
type once for the course revision (`principles.json`) and links the question to it. A type no question opens with (its heading names it otherwise: AH History's "Interpretation of
two-sources questions" against "How much do Sources … reveal about differing interpretations") goes to the questions
linked to none whose text holds its title's longest word's stem, of six letters or more ("interpret"; 2016-19's
"two-source": "source"). AH History 2022 prints no source-handling principles: the site export links its questions
to its revision's set's types by the same rules (`typesUsed`). Not read in a series with
multiple choice. Where the scheme's start finds no type and its first questions are its series' left out
(`left_out` parts or questions: old Higher History's Paper 1 essays before Paper 2), they are read between the last
left-out question's scheme and the first kept one's.

**The general principles.** A scheme that marks by type prints its general principles first ("General marking
principles for Higher History", (a)-(h); an old scheme's "Part One: General Marking Principles for …", its "GENERAL
MARKING ADVICE: …" after them one block; a heading, its first letter a capital, never a sentence's "general marking
principles and …" wrapped): their block runs from that heading, before any type's, to the first type's
heading, the types' own heading ("Marking principles for each question type"), another section's ("Marking principles:
25 mark essay questions", AH History from 2021, on the same page) or its page's foot (AH History's essays' mark-range
grids follow on the pages after). It is one more principle, `n` `general` (`GENERAL_N`), listed first and taken by
every question, so each has a `principle:general` scheme piece; the site export keeps its printed heading as its title
and keeps it once for the course revision, in `principles.json` ([5_assembly.md](5_assembly.md#the-site-export)), and
the builder prints it once, at the front (the website session's request, 2026-10-29). A scheme with no types gets none.

**Types named in bold.** A scheme with the types' heading but no type ASK or NAMED reads (Higher Geography 2015-18:
"Explain", "Analyse", "Evaluate", "Account for", "Discuss", "To what extent", each alone on its line) is read again: a
line under that heading of `BOLD_WORDS` (4) words at most, every word bold, not ending in a stop, names a type. Only as
a second pass: History's types hold bold sub-headings of their own ("Historical context").

## Credits

`readCredits(paper, supp, questions, parts, overrides, cut, sheets)` (`index/credits.ts`) reads the "Acknowledgement of
copyright" pages of the paper and its sheets. Every line is placed or listed as a problem.

- **Lines**: the page's rows, level ones only, joined where their middles lie within 3 pt, each split into pieces where
  glyphs stand more than `GAP` (20 pt) apart (a credit beside its reference), each character with its x; control
  characters dropped, unbreakable hyphens made hyphens, a stray backtick standing alone dropped; the footer's furniture
  and the right margin's left out.
- **References**: from the heading on, a line starting left of 0.2 W with a reference starts an entry. A reference is
  read by one grammar (`reference()`), never across a tab:
  - locators, in any order with spaces, commas or "and": "Paper 1", "Section 2" (a number, One to Five, or a letter
    counted from A), "Part D";
  - then what it names: a question ("Question 9B", "Q4B", "Question 10.A", "Question 17b"); material named by its
    question's number ("Diagram Q5", "Diagram 10B", "Table Question 6", "Reference Photograph Q8A": Geography's);
    material of its own label ("Source A", "Document 2", "Exhibit 3", "Text A"; a "Case Study", "Graphic" or "image"
    with a separator after it); or a supplementary sheet ("Supplementary sheet 2", "… for use with question 2 (d)");
  - then the parts it names ("(b) and (c)"), a picture's place ("(Top image)"), and a label before a tab, dash or
    colon ("Backpack A –"). The text after them is the credit.

  A reference whose next word is "Question", "Section", "Part" or "Paper" without a number (N5 Art and Design 2018's
  "Section 1 Question –") is a problem. A line of locators only ("Section 1") heads the credits under it.
- **Labels**: a label the reference column wraps, before the tab its line's credit stands after ("(Bottom left" /
  "image)", N5 Art and Design 2019), is its line's credit's (or the line's above, where the note stands beside it); a line opening with a picture's place, where the reference's did,
  is the next picture's credit ("(Image top right) …", N5 Art and Design 2023).
- **The setter's note** ("SQA has made every effort …", "We are happy to …") is known by its first sentence wherever it
  falls on a line, and left out to the end of its address, or of its last sentence where no address follows (Higher
  Geography 2021); a line opening with a reference ends it.
- **Credits**: an entry's lines are one credit where a line wrapped (the next line's first word would not have
  fitted before the column's right edge, the furthest the page's lines reach: the setter's note and the references run
  to it) or ends in a hyphen, comma, colon, semicolon or dash, an address's scheme alone ("https://"), or inside a
  quotation it opened; any other line ends a
  credit (a photograph a line), and so do a line after the setter's note, a line after a stock library's name
  ("/shutterstock.com"), and a line opening with a label of its own where the entry's first did ("Pay icon: …"); a
  broken address joins without a space.
- **Where it goes**: a question's number names it, in the paper, section and part named (a section by the questions'
  section, or by the paper's part where each part is numbered afresh; a part by the letter of the part heading over
  it). Material of its own label names the questions holding it: a source by its letter (History's, Classical
  Studies'), anything else the section's questions holding a case study, else the section's one question (N5 Media's
  "Section 2 Text A"; a section of several, none holding it, is a problem: Higher Economics 2019's "Section 2" article
  is Q2's, in Section 1). In a supplementary booklet, or where no question holds it, material is the sheet's: the sheet
  of its number ("Document 2"), else the booklet's one sheet (Environmental Science's sources). A supplementary
  sheet named by number is that sheet's. Nothing found is a problem, but for a question a paper lost for copyright.
- **Which question, where several**: in a paper numbering its sections apart with the section not said, the question
  whose words the credit shares most; of those alike, the one printing a picture for a picture's credit, then the one
  in the section the acknowledgements page closes (the section of the last question before the page: AH Biology
  2016's booklet ends with Section 2's credits); a tie left is a problem, the last taken. Parts named ("(a)", "(b) and
  (c)", or a letter after the number that is a part, "10.A") must be the question's; a letter that is not a part is
  named with the credit ("Question 9B"). A credit for a picture (shutterstock, image, photo, logo…) on a question
  printing no picture (`pictured()`: an image over 20 pt wide, a coloured fill, a path of 12+ curves, or 24 curves over
  the region's drawings together, an icon drawn as many small grey paths: N5 Geography 2026 Q11's tractor) is a
  problem.
- `credit_overrides.json` moves a credit the paper numbers wrongly: `{"modern_2021_paper": {"Q14 (a)": {"to": "Q13",
  "why": "…"}}}`, the key as the page names it; it also places one the paper prints without its number (`"Section 1
  Question"`), names wrongly by section or part (`"Section 3 Part A, Source A"`: `"to": "Paper 2 Q1"`, the paper named
  where each numbers afresh), or prints without a reference (the key the line itself). The question it names is taken
  wherever the page put it. An entry without its why stops the index; one that moves no credit is a problem it lists.

A credit: `{text, parts?, what?}` (`what`: "Supplementary sheet" where the sheets print it, the material, the picture's
place, the label), under the question's id. One printed on both the paper and its sheets is the paper's. A sheet's
credits are its `credits` in the index file's `supplements` and in the site's `res/<paper>-supp.json`.

## Removed for copyright

A published paper can have lost material for copyright, a notice printed in its place ("This image has been removed
due to copyright restrictions.", "… removed for copyright purposes but can be accessed by following this link",
"Questions removed due to copyright issues", "SECTION 2 has been removed."). What the notice takes is not in the bank, even with a link
([../courses/subjects.md](../courses/subjects.md#what-the-site-leaves-out)). `removals()` (`index/removed.ts`) reads a
line saying "removed due to copyright" or "removed for copyright" (never "removed for clarity" on a drawing), by what it
names:

| It names | It takes | Then |
|---|---|---|
| a picture (image, picture, photograph, poster) | The question the nearest "Image for Q9" above it on its page names (Art and Design's heading over each picture, above the question's number), else the question whose regions hold it (Higher Photography 2025 Q4's, among its options; N5 Media 2026 Q6's poster, on the page after it) | The question keeps its index entry and its marks in the totals, and is marked `removed`: left out (`Course.leftOut`, `left_out()` in `tools/common.py`), never converted, classified or exported. A notice reaching no question is a problem |
| questions ("This question", "The information and questions") | Nothing: no number is printed (N5 Business Management 2016's and 2021's Q1, Higher 2017's and 2024's Section 1; old Higher 2013's Q1 and Section One's numbering from 2) | Its part, the part of the next number, has no printed total to check and no fault in a gap in its numbers, and a credit naming a question it lacks is none (N5 2021's two for Q1), so the paper's first facts are written. The notice belongs to no region: one it opens starts under it, and one left with nothing goes (`startUnder()`: N5 2016's, alone on Q1's page, opened Q2's case study) |
| neither (a passage, a case study) | Nothing: its questions stand alone (old Higher Business Management 2013's Section One) | |

A scheme that keeps the gone question's rows (N5 Business Management 2016's, marked "THIS MARKING INSTRUCTION HAS BEEN
REMOVED"; Higher 2024's all) reads them as a scheme area for no question of the paper: nothing takes them. The phrases
are constants beside the rule, as `COVER_TOTAL` is, not vocabulary, whose every edit measures every document again.

## Questions on software

Higher Applications of Mathematics' covers name the questions answered on a computer: "Questions 5, 8 and 12 must be
completed on software and then be printed." `onSoftware()` (`index/software.ts`) reads that sentence from the paper's
first page and marks them `software`: in the index and its totals, left out (`Course.leftOut`, as subjects.md has it:
the site has no spreadsheet). A question leaves whole, its few written parts with it.

## Overrides

`courses/<c>/index_overrides.json` holds what reading the pages cannot settle, by paper and question (`"part_q"`), each
entry with its `why` (an entry without one, or of another kind, is a `BAD_INPUT` error):

```json
{"old_ah_2015": {"2_1": [{"kind": "label", "side": "scheme", "page": 6, "at": [593.8, 79.8], "label": "ii",
                          "why": "the scheme misprints (b)(ii) as a second 'b i'"}]},
 "old_higher_2013": {"2_16": [{"kind": "marks", "part": "b.ii", "marks": 2,
                               "why": "the scheme's Max mark column gives no mark for it: the paper's, checked by its total"}]}}
```

| Kind | Fields | Effect |
|---|---|---|
| `label` | `side` (`paper` or `scheme`), `page`, `at` [y, x], `label` ("a", "ii", "a.ii", "A", or null), `as?` ("letter" for a ninth part's "i") | a label at a place, in place of any read within 4 pt and 8 pt of it; its box from the short words printed there (4 pt in height, 8 pt left to 14 pt right), none where nothing prints. null: no label there, the one read taken away (an essay scheme listing its parts' titles over their points, old AH Biology 2007-11 Q8, old Higher Biology 2009-10 Paper 3 Q1: the parts' rows start at their points, or at their titles printed again over them) |
| `marks` | `part` (a label or "q"), `marks` (a number, or null: marked with another) | the part's marks, over the reading; the question's stem marks then no longer make it whole |
| `key` | `answer` | a multiple-choice answer the scheme prints as the option's picture, no words to match (Higher Photography's) |
| `question` | `side?` (`paper`, the default, or `scheme`), `page`, `at` [y, x] | a question's number at a place (its candidate replaced; in the scheme, the number printed there, taken whatever its weight or kind: AH History 2016 MS heads question 8 "Question 7") |
| `content` | `side?`, `page`, `at` [y, x], `text` | a phrase furniture took that is the question's content: the structure stage hands its glyphs (from `at`, spelling `text`) back to the question (revised AH Biology 2015 Q7's graph label "Section X", read as a heading); one found nowhere fails the question |
| `top` | `part`, `page`, `y` | where the part's region starts on that page, after the regions are settled; the region over it (the stem's or the part before's) ends there. A part whose label and mark print level with the middle of its diagram, the diagram's top over the label and its foot past the mark (Higher Philosophy 2026 Q3's argument diagrams). A `y` not between the region over it and the part's foot is a `BAD_INPUT` error |
| `box` | `page`, `at` [y, x] | the empty box whose top left corner lies within 3 pt of `at` is answer space, though it stops short of `EDGE` (the structure stage's `answers.ts`; the index's own boundary pass does not take it): N5 Engineering Science 2015 Q11's working boxes and Higher Computing Science 2015 Q3's answer box, drawn to 0.72-0.74 of the page's width |
| `mark` | `page`, `at` [y, x] | the paper's mark printed off its marks column: the word on its line within 3 pt of `at` is the mark (the structure stage's mark slots, `paperMarks`' `given`; the index's facts read their marks as before). Higher Geography 2017 Q12's "10", set with its page's own grid 12.7 pt right of every other page's marks edge |

Entries are for misprints and layouts no general rule reads: a scheme's misprinted labels, bare item letters, marks a
scheme's column does not print. A new override is a last resort after a general rule has been tried on every course.

## The spec reader

`questionSpec(course, id)` (`index/spec.ts`) gives the converter a question from its committed index file, a format
conversion with no geometry. The file is read once a process (`paperIndex`), and every stage that reads more of it (a
paper's one-digit numbers for the number edge, its credits, the other questions' regions for coverage, its missing
sheets) takes it there:

| Field | What |
|---|---|
| `id`, `paper`, `type`, `answer` | the site id (`modern_2023_p2_q3`), its paper, its type, the key's letter for multiple choice |
| `marks`, `parts` | the question's total and its parts' labels, parents and marks |
| `number` | the number's page and box |
| `pieces` | the paper side: "stem" (when it has regions) and each part with regions, keyed by label; a question without parts is one piece, "stem", its whole area |
| `msPieces` | the scheme side: a piece a row, in the paper's part order; "q" for a question marked whole; none for multiple choice |
| `head` | the scheme's header row |

Each piece's region names its document (`doc`), page and rect. A label goes with its own part's piece, else with the
piece holding its middle (a parent printed on its first child's line), else its first child's. Identical questions are
merged by the run (`classification/identical.json`), not here.

## Checking an index change

| Command | What it shows |
|---|---|
| `node pipeline/run/cli.ts index --course C --check` | every paper's file against its committed one: changed, refused, problems; writes nothing |
| `node pipeline/run/cli.ts index --all-courses --check` | the same for every course: a rule changed for one course must show no change elsewhere but improvements |
| `node pipeline/tools/explain.ts --course C index PAPER` | a paper's index made in-process: each question's type, marks, number, pages, parts, facts and rows, and the problems |
| `node pipeline/tools/explain.ts --course C ID` | a question's pieces and regions as the converter reads them, with each piece's lines |
| `git diff courses/C/index/` | after writing: what moved, region by region |

Region changes are free (the diff is the review); part tree changes go through the gate. A changed region moves the
question's conversion: convert and compare the questions whose files changed.

## Tests

| Test | What it asserts |
|---|---|
| `pipeline/test/index/questions.test.ts` | N5 Physics 2023 P: 25 + 14 questions, Paper 2 found, each first region from its number's ink top; revised Higher Biology 2013 P: two questions side by side over one across the page, their set-up across it, no rule between them |
| `pipeline/test/index/labels.test.ts` | label forms; a tree with letters, romans and capitals, "(a)(i)" one token; callouts, the ninth letter, a stray bare "v" |
| `pipeline/test/index/marks.test.ts` | a fraction in the notes across the Max mark column is no mark; old Higher Physics' Inner Margin by part; a stem with marks makes the question whole; a parent's-line mark goes to its first sub-part; "(a )" read as (a); a key over two pages, the first holding the fewer |
| `pipeline/test/index/supplements.test.ts` | `refs()` on headings; AH Graphic Communication 2024's two sheets on one turned page |
| `pipeline/test/index/removed.test.ts` | a picture's notice by the line naming its question and by the question printing it; one reaching no question a problem; a whole question's notice marks its part and takes nothing; a passage's takes nothing; "removed for clarity" is none |
| `pipeline/test/index/credits.test.ts` | Higher D&M 2016's credits a line, recased; N5 Computing Science 2021's credits moved by `credit_overrides.json`; the reference grammar and its placing on four layouts (N5 Art and Design 2019, N5 Media 2018, N5 Classical Studies 2019, AH Graphic Communication 2023's sheets) |
| `pipeline/test/index/write.test.ts` | canonical bytes; an unchanged file not rewritten; the gate against the index and the classification; the spec reader; a number or a key's letter missing is a problem |

## Pitfalls

- **Rules were tuned on the courses already in.** Where Paper 2 starts, the MARKS column, two-column multiple choice,
  the label ranges and the scheme's headings meet a new subject's first papers: adjust them as general rules, and run
  `--all-courses --check` after.
- **A label nothing names is lost.** A label in a garbled font shows as a part whose marks do not add up: name its
  glyphs ([1_reading.md](1_reading.md#the-naming-tool)) before injecting the label by hand.
- **Merged papers.** Paper 1 and Paper 2 joined into one PDF can lack a page: compare the paper's and the scheme's
  question counts.
- **Furniture decides content.** The content area, empty regions and ink tops leave furniture out, so a furniture
  change (a new fixed phrase, a title) can move regions on every course.
- **Hard-coded scheme headings.** Where a scheme's written rows begin ("Instructions for each question", "Sample answer
  and mark allocation", "General Marking Principles") and its table header words are in `scheme.ts`, not the
  vocabulary: a subject printing other headings needs them there.
- **Facts differing do not fail the run**: read the report's "facts differing" lines after any change.
- **The classification's Python reads the index file too.** `tools/common.py`'s loaders (`load_paper_index`,
  `load_index`, `load_parts_index`, `load_supplements`, `catalogue`) read `questions`, `regions`, `parts`, `scheme`
  (`rows`, `labs`) and `supplements`, and `tools/check.py` checks the classification files against them. A field
  renamed or reshaped here must change there in the same commit; `index --check` does not see them. Check with
  `COURSE=C .venv/bin/python tools/check.py`.
- **A new paper's facts are written once.** The first index run of a paper writes its classification file's facts;
  later runs only compare with it. A paper indexed with problems writes none: fix the problems (or add an override)
  and index it again.

## Decisions

- **One file a paper, regions as converted.** Every boundary adjustment is made here once, so the reviewed index is
  exactly what the converter converts.
- **Part trees are gated** (`--accept-parts`): their labels key the paid classification. A few changed parts are
  re-classified by hand; a batch's worth waits for the maintainer. Regions and boxes may change freely.
- **Labels by filters, no sequence parser**: the label filters give every committed tree, and part trees are the paid
  classification's keys, so a general sequence parser (labels accepted only as the successor of the last at their
  level) was turned down.
- **Overrides need a why**, and are kept to misprints and what no rule reads; a garbled label is named through its
  glyphs, not injected, where the naming can be done.
- **Marks read twice, one condition**: the paper's marks column and the scheme's Max mark column must agree (a lone
  paper mark stands alone where the scheme prints none, checked by the printed totals; several only in the old
  layout), or the part is a problem to settle by an override.
- **Two row-rule spans stay apart**: the document view's 100 pt (a scheme question's or label's top) and the settling
  pass's 0.4 of the page width (the boundaries between questions and rows) answer different questions, and unifying
  them would put part trees at stake.
- **Content shared by two parts is the converter's**: the index keeps each part's own regions, and the converter merges
  parts only where printed content crosses their border.
