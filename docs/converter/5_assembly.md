# Assembly, re-setting, writers and the site export

Assembly places a question's structure objects ([3_structure.md](3_structure.md)) in **frames**: one per paper piece,
one per marking row, and one for the scheme's header row. It re-sets a document printed in another face in the site's
fonts, replays the PDF into figure files, and writes the question file and its work file (the development export).
The site export then turns the development export, the index and the classification into the site's dataset. The
code is `pipeline/assemble/`, `pipeline/reset/`, `pipeline/render/` and `pipeline/tools/export-site.ts`. The format
itself, field by field, is [../format.md](../format.md)'s.

Contents:

- [Where it runs](#where-it-runs)
- [Files](#files)
- [The question writer, step by step](#the-question-writer-step-by-step)
- [Frames](#frames)
- [Answer space](#answer-space)
- [Scheme frames](#scheme-frames)
- [Merged frames](#merged-frames)
- [Corrections and text overrides](#corrections-and-text-overrides)
- [Multiple-choice options](#multiple-choice-options)
- [Re-setting](#re-setting)
- [Ids and the question file](#ids-and-the-question-file)
- [The work file](#the-work-file)
- [Writers: figure files, pictures, printed planes](#writers-figure-files-pictures-printed-planes)
- [The site export](#the-site-export)
- [Seeing what it decided](#seeing-what-it-decided)
- [Tests](#tests)
- [Pitfalls](#pitfalls)
- [Decisions](#decisions)

## Where it runs

- **The `export` stage** (`run/stages.ts`) calls `assembleQuestion(ctx)` (`assemble/question.ts`) once per question,
  as the context node `question`, which the `structure` and `reset` checks and the review list read too (the
  `layout`, `spacing` and `maths` checks read the structure's sides). The stage puts `q/<id>.json` (canonical JSON,
  keys sorted, no indent) and `q/<id>.work.json` (indented one space) into the context's files, after the figure files
  the writer added. Its digest, the first 16 hex digits of the sha256 of the question file's text and
  each figure file's sha256, goes into the reports database: `compare` tells by it which questions changed since they
  were compared ([run_and_tools.md](run_and_tools.md)). A correction that matches nothing fails the stage.
- **The run** (`cli.ts convert`) writes each question's files under `courses/<c>/pipeline/export/` (only those whose
  bytes changed), removes the files of `q/<id>/` it no longer writes (`run/files.ts` `writeQuestion`), and stores the reports and the
  digest in `reports.sqlite` ([run_and_tools.md](run_and_tools.md)).
- **The site export** (`cli.ts export-site --course C | --all-courses`) runs after `convert` and the classification,
  and writes `site/data/<c>/` ([The site export](#the-site-export)).

## Files

| File | What it does |
|---|---|
| `assemble/question.ts` | `assembleQuestion`: the order of work; `assembleSides` (the frames, corrections and text overrides, re-setting, options); `QuestionWriter` (ids, the question and work files, figure files as written) |
| `assemble/ir.ts` | The frame IR: `FrameIR`, `RegionIR`, the object kinds (`TextIR`, `SlotIR`, `TableIR`, `GroupIR`, `OptionIR`, `ImgIR`, `ShapeIR`), `objectsOf`, `placed` |
| `assemble/frame.ts` | `buildFrame`: a piece's objects placed region by region; the number edge (`numberEdge`); answer spaces (`answerSpaces`, `spaceStyle`); `textHeight` |
| `assemble/scheme.ts` | `schemeFrames`: each marking row's frame and max mark, the header row (`headFrame`, `headSections`) |
| `index/schemegrid.ts` | `schemeGrid`: a scheme page's column rules, borders and Max mark column, `titledColumn` ([2_index.md](2_index.md#a-schemes-columns)) |
| `assemble/options.ts` | `planOptions`, `applyOptions`: a multiple-choice piece's option groups, or a table's row keys |
| `reset/reset.ts` | `needed`, `target`, `resetFrames`: re-setting a side, and its report |
| `reset/rooms.ts` | `regionObstacles`, `limit`: how far a re-set line may run |
| `reset/fit.ts` | `fitText`, `fitGroup`: the fit, in its agreed order |
| `reset/overlaps.ts` | `overlaps`, `printedLetters`: what re-setting made run into something |
| `reset/strokes.ts` | `atStrokes`: a figure's label kept where its strokes end at it |
| `reset/grid.ts` | `courseGrid`, `gridMove`: an old paper's label columns onto the newest paper's grid |
| `reset/labelcols.ts` | `widenLabels`: an old scheme's label columns widened for the house labels |
| `render/svg.ts` | `selectionOf`, `figureFile`, `paintsIn`, `round`, `slim`, `prune`: figure files by replay |
| `render/pictures.ts` | `pictureHook`: pictures drawn down to the site's density, CMYK converted |
| `render/layers.ts` | `planeSelections`, `framePlanes`, `framesPlanes`: the comparison's printed planes ([6_checks.md](6_checks.md)), several frames' from one run of each page |
| `tools/export-site.ts` | `exportSite`: the site's dataset for a course |
| `tools/sitequestion.ts` | `siteQuestion`, `indexEntry`, `labelsOf`, `commandWords`, `plainText`: a question as the site gets it |
| `tools/glyphsheet.ts` | `GlyphSheet`: a course's formula glyphs, once |
| `tools/sheets.ts` | `sheetPage`: a sheet's page as the site gets it, its SVG (`sheetSvg`) and its text layer (`sheetText`) |
| `site/js/core/compact.js`, `rebreak.js`, `layout.js`, `frame.js` | The site's core, which re-setting uses: compaction, re-breaking, line placing ([../site/rendering.md](../site/rendering.md)) |

## The question writer, step by step

`assembleQuestion(ctx)`: steps 1-9 are `assembleSides`, step 10 the `QuestionWriter`.

1. **The sides.** The paper's `Side` and, where the question has scheme pieces or a header, the scheme's
   ([3_structure.md](3_structure.md)). Each side's style is its document's measured typography (`styleOf`: size,
   leading `lf`, paragraph step `ps`, the scripts' size and shift, the word space).
2. **The equation styles.** Each document's maths style (`maths/styles.ts` `documentStyle`), so each formula is set
   in its document's ([4_formulas.md](4_formulas.md)).
3. **Frames.** `buildFrame` for each paper piece; `schemeFrames` for the marking rows and the header row.
4. **As printed.** Each object's box in its frame (the work file's `at`) and each frame's height are noted before
   anything moves. Each text's letters are paired with their glyphs (`printedLetters`), with each letter's box about
   its baseline, its face (`faceCode`) and whether it printed bold (`lw`: its face's weight or Word's fake bold), for
   the comparison.
5. **Corrections and text overrides** ([below](#corrections-and-text-overrides)).
6. **Multiple choice:** what each option holds is planned on the frames as printed (`planOptions`).
7. **Re-setting the paper** where its document needs it: an old paper's label columns moved onto the newest paper's
   grid first (`gridMove`), then `resetFrames`.
8. **The scheme:** its label columns widened where the house labels overrun them (`widenLabels`, every scheme), then
   `resetFrames` where its document needs it.
9. **Options made:** the groups or row keys, from the objects as set (`applyOptions`).
10. **Writing** (`QuestionWriter`): every frame in order, each object given its id in reading order, figure files
    made by replay as they are written, the formulas' entries (`maths/run.ts` `mathsOf`), the printed planes' selections, the
    parts with their answer space, the re-set reports named by id.

## Frames

`buildFrame(ctx, side, piece, style)` (`assemble/frame.ts`) places a piece's objects region by region. Every object
keeps its printed box (`printed`: region, page, box in page coordinates), set once and never moved; its `x` and `y`
are in its frame, or in its cell or group.

- **The x origin.** On a paper, x = 0 is the question-number edge: where a one-digit number starts beside the
  question's own, its number's right edge less the paper's one-digit width (`numberEdge`, from the index file; a
  paper with no one-digit number, its number's left). Numbers end in line ("10." starts a digit left of "4.": 222 of
  the 251 parts that print both), so this is one place in every question whatever its digits, and one origin for all
  its pieces on whatever page or column; but a region starting more than `ACROSS` (120 pt) left of it, a block printed
  across the page over a right-column question (the set-up revised Higher Biology 2013 Q8 and Q9 share), starts at its
  own left, its `at`, and does not hang a column left of the frame. A median of the paper's numbers moved with their mix: by page parity, Higher
  Chemistry 2022's 63.67 on odd pages and 60.28 on even, a question's marks 3.4 pt apart across its pages; over a part,
  a two-column page's numbers far from it (revised Higher Chemistry 2014 P1's "26." 14.7 pt left) and the grid an old
  paper is moved onto with them. On a scheme, x = 0 is the leftmost upright line drawn in the region
  (its table's left rule), else the region's left.
- **The y origin** of each region is its first object's top, the highest it draws: a formula on a text's first
  line rising past the line's top (the core's `rise`: a text's `layout.textRise`, the drawn formula's height over its
  line's half leading and ascent; a group's children's, each from its place in the group, old N5 Mathematics 2019 P1
  Q10's vectors labelling its figure, 7.3 pt, old AH Mathematics 2007 Q15's root, 1 pt; a table's nothing, its rows
  and rules printed) raises it (old AH Mathematics 2011 Q4 (b)'s matrix had run into (a)'s, N5 Mathematics 2021 Q15's
  16^(3/2) cut at the frame's top in the comparison's captures: 401 pieces and 8 marking rows in nine courses, the
  website session's scan). Each region records where its origin sits on the page (`at`) and where it starts in the
  frame (`dy`).
- **Regions stack** in their printed order. A region after the first starts a paragraph step below the frame so far
  (`bottom + ps + lf × size − size`). On a scheme, a region whose first object is a table or a rule at its top, after
  a region ending on its table's rule, joins with no gap: a row run on over a page. Where the row runs on, the region's
  top within `RUN_ON` (2 pt) of its page's "(continued)" band left out (`runOnTables`), the table over the join loses
  its foot rule, the page's, and its last row runs down to the table under it, their uprights meeting (N5 History 2014
  P2 Q3's scheme: a rule across the row at the join, its uprights 0.9 pt apart). The rule stays over a column whose
  content ends on it, within `RUN_ON`: printed as one with a nested table's own foot (2014 P6 Q2's sources table). The work file marks the table
  (`runOn`): the comparison leaves the print's page-foot rule over it out ([6_checks.md](6_checks.md#lines)).
- **The width** `w` is the widest of its regions' columns less the origin: on a paper the text profile's right edge
  (or the region's, where nearer), on a scheme its rightmost upright; wider where an object of any region reaches
  further (a shared stem's first region may hold only narrow content: N5 Chemistry 2020 Q10's later text was cut). **The height**
  `h` is the lowest object's foot. `x0` is set where something prints left of the origin (by more than `X0_MIN`,
  0.1 pt).
- **What each object becomes:**

| Structure object | Frame object |
|---|---|
| text | `text`: its section's `x`, `y`, `w`, paragraphs, `rot`, `ps`; its height as the layout sets it (`layout.textBox`: its last baseline and the deepest it draws); its printed lines kept in `src` (not exported) |
| slot | `slot`: `k` (`num`, `label`, `marks`), `part`, `steps`, and `fill`, the run it printed (bold where every glyph is, `size` where it differs by more than `SIZE_TOL`, 0.05 pt); its `y` from its printed baseline, as the layout would set that run |
| table | `table`: `cols` and `rows` (sizes), `cells` with their children placed in the cell, `rules`, `stroke` |
| figure | `group` with `role: "figure"`: its picture (`img`, its cluster's box with 1 pt round it) then its labels, placed in the group |
| line shape | `shape` with `k: "line"`: its width, colour, dash and ends |
| answer space, working note | taken by the answer spaces ([below](#answer-space)) |

A slot goes into the region whose piece its first glyph belongs to and whose rectangle (within 1.5 pt) holds its
centre, unless a table cell already holds it. Table children and figure labels are placed by their holders, not at
frame level.

## Answer space

A paper's answer space is the room left for writing. It is not part of the piece: the site draws it with the part,
and the builder sizes it ([../format.md](../format.md)). `buildFrame` finds it region by region, from the `space` runs
and `note` objects of [3_structure.md](3_structure.md#answer-space-and-working-notes) and every text that ends with
"Space for working" (`WORKING`):

- **The part's own space** (`space`, on the part in the question file): the blank under the region's lowest object
  to the region's foot, summed over its regions. Under a ruled run with nothing after it in the piece, the space runs
  to `TAIL` (24.85 pt) below its last line, and that run gives the part's `space_style`. On a ruled paper (course.json
  `"answer_space": "ruled"`), a blank with no lines or box in it that is shorter than `BLANK_MIN` (two answer lines,
  54.7 pt) is no space: the part is answered inline, in its own table, code or boxes, and the blank is only the gap
  before the next part (the maintainer, 2026-10-29: "any small answer space that is too small to be a real one, that
  has no lines"; N5 Computing Science's "complete" parts had 7-45 pt). A larger blank stays: a drawing area.
  An old-layout paper prints a part's mark at the foot of its blank, lines or none (Higher Chemistry's old and revised
  papers, none); the mark moves to the foot of the text above it, as the current layout prints it, where `WORKING_MIN` or
  more stands between them and nothing beside or under it, so the blank is the part's space.
- **Spaces inside the piece** (`spaces`): a run, or the blank under a working note, with more of the part after it. It
  starts a lead below the content above it (a body size, or half the gap where that is less; none under a note
  printed as a text of its own) and runs to the content below. Where the part's text goes on only in a later region,
  it runs to the region's foot (a run: to `TAIL` under its last line). Nothing may be printed beside it, and a blank
  under a note must be at least `WORKING_MIN` (20 pt) tall. Each is `{y, h, k, note?}` with the style's fields (`k`:
  `lines`, `box` or `blank`). `note` is where a note printed as a text of its own ("Space for working") starts: drawn
  only with the space.
- **The style** (`spaceStyle`): lines are `{k: "lines", first, pitch, x0, x1}`, the first line's place, the mean step
  between lines (`PITCH`, 27.35 pt, for a single line) and their ends from the frame's origin; a box is `{k: "box",
  top, pad, x0, x1}`.
- **A run no space takes** (something printed beside it: answer cells beside their drawings) is drawn as printed: its
  rules become line shapes in the frame. Inside the piece, anything printed across a run's own rows, however little, is beside it, never
  above or below it, and the run is no space (N5 Engineering Science 2018 Q17's "energy out" line, level with the
  "energy in" line: the space ran from the heading above down to that line, and the line was lost). A part's last run
  keeps its space, a unit printed after it too ("____ kDa", Higher Biology 2018 Q10 (b)(ii)): taken at a part's end as
  well, it took 26 parts' spaces and grew 16 others to the blank under boxes drawn beside a drawing (full run 3).

A course answered in a separate booklet takes the booklet's spaces instead, in the site export
([The site export](#the-site-export)).

## Scheme frames

A frame's origin is its leftmost upright rule, where nothing is printed left of it (`OUTSIDE`, 3 pt), else the region's
edge; a region with no uprights, its row running on to a page that rules nothing, has the row's nearest ruled region's
edges (AH History's schemes rule a row's first page only); the rows printed on one page then take that page's leftmost origin (`sharedOrigin`), so a row with a rule of its
own stands as printed against its neighbour with none. Principles stand apart.

`schemeFrames(ctx, side, style)` (`assemble/scheme.ts`) builds a frame per marking row with `buildFrame`, gives each
its max mark, and builds the header row. A scheme is drawn as printed: every rule its row prints is in its frame (by
its tables or as line shapes, [3_structure.md](3_structure.md#tables)), with its fills, at its printed place, so a
new subject's scheme needs no renderer code ([../site/rendering.md](../site/rendering.md)).

**The Max mark column** (`schemeGrid`, once per page): the page's column rules (vertical chains 20 pt or longer,
`COLUMN_MIN`, solid, thin and not pale, reaching two borders or more) and borders (horizontal chains across the
uprights' span, or drawing `BORDER`, 90%, of it); the Max mark column is the cell titled "Max mark" (`titledColumn`:
on one line, or "Max" over "Mark"; "Maximum" too; each next word beside the one before or under it, overlapping it;
the topmost such title, a note's "maximum mark" lower down never). A page with no title (a row run on) uses the header
page's. The index finds a column left out the same way ([2_index.md](2_index.md#a-schemes-columns)).

**The frame's mark** (`marks`), in this order:

1. **Its own max mark:** the first marks slot in the Max mark column, else its first marks slot, its text without a
   trailing "•" or "+".
   - Several marks in the column that add up to the part's marks are marks by line: the sum is the frame's mark
     (old AH Mathematics' working, marked line by line).
   - A part the index gives no marks, with several marks slots, is marked by its parts one by one: it has no own
     mark.
2. **The part's marks** from the index (`spec.parts`), or for a row marking the whole question (`q`), the question's
   total.
3. **The paper's:** the paper's marks slots for the part, summed ("2,2" is 4), else the question's total (the total
   first where the frame has several marks slots).

Where a frame ends with no mark and its slots match its leaf parts' marks in order, each slot is given its leaf
part.

A merged frame has no mark of its own ([Merged frames](#merged-frames)). The site shows a frame's mark in its max mark
slot, or a part's own marks where the frame has none (`scheme.js` `filled()`). So every marks slot that printed
something else (a line's mark, a part's mark in a frame marked line by line) becomes a text of its printed run, with
`mark: true` in the work file, which the structure check counts as marked. A mark printed with its marking point's
bullet after it, "2•" in the "Inner Margin" of old Higher Physics 2007-14 schemes ("2●" in 2015's), is no slot (the
index reads a mark's digits alone) and stays the text it printed, each glyph's face, size and weight kept (2013's bold 2
and regular bullet, 2008's the other way round), `mark: true` where it stands in the index's marks column
(`maxColumns`). The paper's marks slots follow the same rule
(`paperMarks`): the site fills one with its part's marks (a question without parts: its own), by its steps where they
add up to them, else the mark (`fillSlots`), so a slot whose part has none, or whose steps do not add up and whose
printed number ("(3)" prints 3) is not the mark, is its printed text (old AH Mathematics 2009 Q13 and 2010 Q16, one
part marked by step: their marks had shown empty). Old Higher Chemistry prints a question's mark twice,
"(2)" at its line's end and "2" in the margin: both slots show it.

**The header row** (`headFrame`): the index's head region ([2_index.md](2_index.md)) as a frame of its own, `ms_head`.
Its drawings inside the region (1 pt across, 0.5 pt down) become shapes: fills (not white) as `rect`s with their
colour, rules as `line`s with their colour and ends. Its titles are built from the glyphs in it with the text step
(`headSections`): parted by its vertical rules, no special spaces, every character as printed. They are furniture in
the ledger, and the layout check measures them too. Its origin is its leftmost upright rule and its top the region's.

**Label columns** (`reset/labelcols.ts` `widenLabels`, on every scheme, re-set or not). The site sets a scheme's
labels in the house form: the number bold with its stop ("8."), labels bracketed ("(c)", "(i)"). An old scheme prints
them bare ("8 c i") in columns as narrow as they are, which the house labels can overrun. Where they do:

- a label column's labels first move left in it, as far as `CLEAR` (1.5 pt) from its rule;
- what is still over is widened into the answer column's spare room (the first column with text right of the last
  holding a label or number): what its content and anything over it (the header's titles and shading) leave on its
  left, then on its right, the content moved along only by what the left could not give;
- one change for the whole scheme, the frames grouped by their tables' columns (the header with the first group):
  each table's `cols`, and every other object at or past a moved boundary (the header's rules, shading and titles, a
  frame's own rules) moved with it. The boundaries moved go into the work file's `columns`, by frame, for the
  comparison. Tables may differ from the answer column's right on (old Higher Geography 2013's marks rule); its room
  is then the narrowest's;
- a label printed outside the tables, between a frame's own uprights, moves left between them (`clearUprights`).

**Not made.** The converter writes `ms_style` with the scheme's measured size, leading, paragraph step and scripts
only. It writes no label or number looks: every scheme's labels and numbers are drawn in the house form (`filled` in
`scheme.js`). An old scheme's outer margin (its question totals) is left out with its column: its regions end at the
column's left rule ([2_index.md](2_index.md#a-schemes-columns)), and the header band takes its rules and shading cut
there (`headDrawn`: a drawing running on past the head region's side is cut at it).

## Merged frames

A merged piece ([3_structure.md](3_structure.md#merged-parts)) is one frame under its first part's key. Every other
part of it is written as `{"same": "<first key>"}`, in `pieces` or `ms`. The frame holds every grouped part's slots,
each with its own `part`, and a merged scheme frame has no mark of its own, so each marks slot shows its own part's.
No rule is drawn where the paper prints none, and no highlight. The site draws the holding frame wherever any of its
parts is shown, and the editor edits it under its first part ([../site/rendering.md](../site/rendering.md)).

## Corrections and text overrides

Both are applied to the frames as printed, before re-setting.

- **`courses/<c>/corrections.json`** (`core/corrections.ts`): one-off hand changes of one paper, `{"corrections":
  [{q, doc, page, text, at, show?, track?, upright?, why}]}`. Each entry is pinned to its glyphs: the text along one line from
  the glyph at `at` (within `PIN`, 1 pt). `show` replaces the printed characters letter for letter (in a text) or what
  a slot shows (a misprinted label). `upright` sets a pinned glyph read turned upright where its ink prints, when the
  text step places it (`structure/sections.ts`: AH Biology 2016 Q9's "2"s and "D", a vertical-writing font's turned
  forms turned back by their matrix). `track` gives the pinned word a tracking of its own, as a run of its own (a word
  printed so tight that sqa-font's spacing runs it into a line). An entry that matches nothing is stale and fails the
  question's `export` stage.
- **`courses/<c>/text_overrides.json`**: words a printed paper lost or misprinted, put right by hand, `{id: [{piece,
  after | was, runs, why}]}`. `piece` is a paper piece's key or `ms.<key>` for a marking row; the runs (text runs and
  breaks) go in after the run ending with `after`, or in place of the run whose whole text, or a formula run whose
  whole LaTeX, is `was` (a formula put right keeps its printed box and settings: N5 Applications 2022 MS Q7's
  denominator printed as an empty box, N5 Mathematics 2018 MS Q4's lone vector components in their rows; a misprint longer
  or shorter than its correction, which `show` cannot give letter for letter), or of a paragraph whose runs spell `was`
  (a label printed twice and read letter by letter, revised AH Biology 2014 Q1's "11000"), and that run must be found
  exactly once in the piece. An entry's `w` sets the text's width too, where its runs join a printed line's words that
  were set as texts apart (old Higher Biology 2012 MS Q5 (a)(i)'s first line, its spaces stretched wide in print: one text
  at the first's place, the others emptied). The text grows and its frame with
  it (`compact.js`). An entry found 0 or 2+ times is stale and fails the stage. `assemble/textfixes.ts` reads the file
  for both: the maths check leaves out a formula an entry replaced.

### Moves

**`courses/<c>/moves.json`** (`assemble/moves.ts`): what a question prints inside a box drawn moved, by hand, where
re-setting left it out of place and no rule can say where it goes: `{id: [{side, page, box: [x0, y0, x1, y1], dx, dy,
why}]}`, the box in page coordinates of the side's document (pages from 0), dx and dy in pt. An object printed wholly
inside the box moves in its frame, from where the conversion set it; a figure's ink inside it moves within the figure's
file: each op every item of which lies inside (its drawings, pictures and glyphs), and a clip whose window does, so an
image's clip goes with it, the file's box grown to hold what moved (`opsIn`, `shifts`, replay's `shift` hook). The work
file's selections carry the moved ops (`shift`), so the comparison replays the print with them moved: a move opens no
review side. A move that moves nothing is stale and fails the stage. Old Higher Business Management 2012 P1 Q8's Peter
Scott logo, a picture in the case study's figure beside the four lines its text wraps round, centred on them as
printed: re-set tighter, those lines' middle stands 15.3 pt higher, so the logo moves up 15.3.

A **drop** (`{side, page, box, drop: true, why}`, no dx or dy) leaves out what prints inside its box instead: an
object printed wholly inside it is taken out of its frame before re-setting (nothing is set round it), a figure's ink
inside it out of the figure's file, and its ops out of the work file's selections, so the comparison replays the print
without them. It is for print a hand-set text takes over: revised Higher Biology 2013 P1 Q30's "①–⑩", its dash drawn
as a 6.5 pt line over ten spaces, which re-set wider than printed and left the dash behind; `text_overrides.json` sets
the text's own en dash and the drop takes the line out.

Only a one-off with no good general handling goes into either: never a pattern of the papers, never a converter
weakness, and spacing only where leaving it makes something visibly wrong. AH Biology has a `corrections.json` (2016
Q9's upright glyphs), Higher Biology one (old 2007 Q5's misprinted label); AH History has a `text_overrides.json` (2016 Q8's scheme headed with question 7's number and
words).

## Multiple-choice options

`assemble/options.ts`, on each paper piece of a multiple-choice question (`type: "mcq"`). What each option holds is
decided on the frame as printed (`planOptions`, before re-setting moves anything); the groups are made of the objects
as set (`applyOptions`, after, so re-setting never treats an option as a figure).

- **The letters** are the frame's texts that are one of the course's letters alone, one of each, set in line
  (`structure/options.ts` `chooseLetters`, [3_structure.md](3_structure.md#option-letters)).
- **Row keys.** Where the letters label a table's rows (beside its rows within `TOL`, 3 pt, left of its first
  column's end; or one per row in its first column), the table gets `rowkeys` ("which row is correct?") and each
  letter becomes a `key` slot where it printed.
- **Groups.** Otherwise each object goes to an option whose letter is above its middle and to its left (within
  `TOL`): of those, the lowest row of letters, then the rightmost letter on it. An object set on one row of letters'
  line (covering `REACH`, 0.6, of a letter's height) goes with that row. Drawings and the one-word atoms they touch
  (within `JOIN`, 4 pt), set on one row as a whole, go together (a structural formula drawn in pieces, glycerol's
  CH₂OH above its letter). Text never joins text. Each option becomes a `group` with `role: "option"` and its `key`,
  its letter a `key` slot on the baseline the text set it on, its members placed in it. The stem stays the frame's.
- **Labels:** no list, each letter alone among the frame's words: a diagram's labels or a key's (`kind: "labels"`).
- **None found:** the work file's `options` says so (`kind: null`), and the structure check flags the question.

## Re-setting

A document printed in another face than the house sans is set in the site's fonts at its printed size, each text
fitted to the room it printed in (`reset/`).

### Which documents, and the target

- `needed(measures)`: the document's body family is not `house`. That is the old and Revised papers, the 2014-2015
  papers set in Trebuchet MS, and nearly every scheme (Word's, in Trebuchet MS; some old ones in Times). Modern house
  papers are compared with their print, never re-set. House goes by how the document was set as well as its font's name
  (`placedByFont`, `measures/profile.ts`): InDesign sets a line's pairs on the font's own advances past that line's one
  tracking, Word places each glyph itself. Of all pairs in a line, within 0.002 em of its commonest step: 0.30 for Word's,
  0.94 or more for every other house-face document, a quarter of them without metadata. So the 2025 schemes of AH and N5
  Classical Studies and N5 Geography, Word's in the papers' Trebuchet 2010, are re-set as their neighbours are.
- `target(ctx, doc, style)`: every size times `min(1, HOUSE_SIZE / body)` (`HOUSE_SIZE` 11 pt): a 12 pt paper comes down
  to 11 pt, a 10 pt one stays at 10. The paragraph step scales with it. A body within `SIZE_GRID` (0.12 pt) over 11 is
  11 printed rounded: Word's PDFs print a size rounded to a 600 dpi grid but lay it out at its own, 11 pt printed at
  11.04 with 11 pt's advances and line steps. It is drawn at 11 (at 11.04 its lines ran over print) and keeps its steps
  in points, `lf` over the scale and `ps` as measured (scaled with it, a re-set text's lines stepped 0.05 pt short each,
  and a long text's last lines fell a point off the rest of their row: ). A document whose body is the old papers' serif
  (`text-serif`) takes its leading, paragraph step and scripts from the course's newest paper in the current layout
  (`Course.newest()`).
- What keeps its printed size: code (sqa-code), Times runs (sqa-serif, as printed) and every formula (at MathType's
  size, as on the modern papers). A slot's own size, where it has one, scales.

### An old paper's grid move

`reset/grid.ts`, on a paper whose body is `text-serif`, before the fit. An old paper starts the text after each label
level a little apart from where the newest paper does. Each level's text column moves onto the newest paper's grid.

- **The grid** (`courseGrid`): for each level (`num`, a multiple-choice stem's `mcq`, `part`, `sub`, `subsub`), the
  median x, from the number's edge, of the text next on each label's line in the newest paper (not one set more than
  `DISPLAYED`, 40 pt, past its label: a displayed line, old Higher Chemistry 2008 P1 Q19's equation, which had moved
  that question's stem 40 pt left as its column's start) (on its line: its top
  within `LINE` of the label's, or its box across the label's line, a text a tall formula lifts: old AH Mathematics
  2012 and 2013 P1 Q8's "∫ x² cos 3x dx", its top 4.3 pt over the number's, had left the line's tail 207.9 pt in its
  column and thrown the stem off its frame). It is kept in
  `courses/<c>/pipeline/cache/grid.json`, stamped by `grid.ts` and the newest paper's document stamp
  ([run_and_tools.md](run_and_tools.md#caches-and-stamps)).
- **The move** (`gridMove`): each level's shift is the grid's start less the question's own (its median start). A label moves with its
  level's text; every other object with the last column starting at or before it (within `EDGE`, 1 pt), one starting
  before every column with the first column (old Higher Physics' options set 1.5 pt left of their stem's text; old AH
  Chemistry's stem in line with its part labels), but one at the number's edge (within `EDGE`) with the number: old
  Higher Geography sets its body text there, under its heading, as its newest paper does (it had moved with its parts'
  column, 28.35 pt: the maintainer's review, 2026-10-29); the number and the marks stay, and so does a heading's title on its number's line ("Question 3:  Population Geography", old
  Higher Geography's: at the newest paper's 56.89 pt it would run into "Question 3:", 63 pt wide). A heading's title is
  no text column: the grid takes no `num` start from it (Higher Geography's newest paper's "Question 4 — Energy"). A figure or table moves right at most to the frame's edge (past it, it would be cut), and the figures level with it are held back by as much, so what is drawn side by side stays as printed (old Higher Human Biology 2010 Q30's pyramid, its right half at the edge, the bars closing over the age labels between the halves); a text
  re-breaks instead. Whatever stands inside a figure's or table's box as printed (within `HELD`, 1 pt) moves as that
  does: old Higher Geography's framed newspaper extracts, the frame held at the edge, had their justified text moved
  its column's full 15-24 pt through the frame's right side. The re-set takes the move off each text's room to its
  column's edge.

### Rooms

`reset/rooms.ts`. Each line of a re-set text may run up to what stands beside it in print.

- **Obstacles**, per region of a frame: other texts by their printed lines (a long paragraph's short last line leaves
  room beside it), slots, line shapes, tables by their box and their rules as drawn (segments), figures by their
  strokes as segments (a bracket's arm over the text it closes stops it at its upright) and their pictures by box.
- **`limit(obstacles, line, self, edge)`:** the first obstacle in the line's band (reaching `BAND`, 1 pt, into it)
  that starts beyond its printed end (or up to `STOP_TOL`, 4 pt, inside it, a brace beside), less `CLEAR` (1.5 pt);
  else the edge. Never short of the line's printed end.
- **The edge:** in a table cell, the frame's right edge, so its room is what is drawn beside it (its rule, the next
  cell's text); elsewhere the section's first line's edge (its cell's or its column's), else the frame's.

### The fit

`fitText(f, style)` (`reset/fit.ts`) tries, per text, in this order. A line may run `TOL` (0.25 pt) past its limit.
Every step measures a line as the site draws it (`lines()`, one record per line from `paraLines`): its natural width in
its paragraph's style (`layout.paraStyle`: its tracking, and its kerning, a paragraph printed unkerned measured
unkerned: 38,761 lines had been measured kerned), and where `layout.place()` draws its end (a justified
line at the text's width).

| Step | When | What happens |
|---|---|---|
| `fits` | Every line within its limit | Nothing |
| `track` | No overlong line over by more than `TRACK_MAX` (5%) of its width | The least negative tracking that fits every line, in thousandths of an em (rounded up), on every run of the text |
| `stands` | No tracking fits, but it is over by `SLACK` (1 pt) at most | Left at its size: a font's wider advance by a fraction of a point is no reason to set a whole table smaller |
| `overflow` | A text all code (or Times) | Listed; code is never re-broken or set smaller |
| `group` | In a table or a figure | Its group decides, below |
| `rebroken` | A paragraph with soft breaks | Flowed at the room of its lines over theirs (`flow` in `fit.ts`): each line takes the words that fit, those pushed off it lead the next printed line, and where the two fit together that line's break and all after it stay; words never cross a forced break. Its `w` is set to that room. Where a line then misses its own room (a label beside a short last line), it is flowed at its narrowest room instead; `overflow` where it still runs over |
| `shrunk` | One line of `LABEL_WORDS` (3) words or fewer | Set to its room, never smaller than `GROUP_MIN` (0.85); `overflow` where that is not enough |
| `overflow` | Anything else | Listed for review |

**One size per figure or table** (`fitGroup`). The texts of a table or figure still over give one scale, the least
that fits them, which every text of it takes (but code), so sizes never mix inside a figure or table. It stops at
`GROUP_MIN` (0.85). A text no scale down to `GROUP_MIN` fits sizes nothing and is listed `overflow`. A text the fit
had tracked drops that tracking where the size alone fits it (never the tracking it printed with).

A text's `w` afterwards holds its lines and never crosses its narrowest room: it is where the editor re-wraps it. A
justified text's spread lines may stand up to `SLACK` over it, drawn there with their spaces squeezed that little (old
Higher Biology 2008 Q17's line, 0.4 pt over once measured unkerned, had widened its text and drawn "behavioural" off its
print).

**A line fitted by its spaces** (`ja`, [3_structure.md](3_structure.md)) keeps them, on every question, re-set or not (`holdSpaces`): where its
letters printed narrower than the site sets them, a graph's label in Times or Calibri, or where tracking measured from a line with no
words is more than its width bears (an equation typed in text, its gaps by hand), its spaces would have to take all the difference and
close. They close by `SHRINK` (a third of a word space, TeX's: each space its own run's face's, untracked, sqa-scheme's 0.30 em, audit
) at most; tracking takes the rest, undoing what it measured and `TRACK_MAX` more at most.

### Baselines, riders and compaction

- **Each text stays on its printed first baseline.** Its sizes change its first line's height (a text scaled, a
  formula kept), and its top moves by that, not its line, where the move is `BASE_MOVE` (0.05 pt) or more.
- **Riders** (`anchorsOf`): a slot rides the nearest text whose lines hold its middle, starting at or above it within
  `LEVEL` (2 pt); a text level (within `LEVEL`) with a printed line of a text on its left that ended before it rides
  that line (a marks column, an old scheme's "(1)"). A text beside a table (`rowAnchors`: wholly left or right of it,
  within `BESIDE_ROW`, 2 em, its middle in one of the rows) rides that row, so a row key's letter stays level with its
  row whatever moves the text above it (old Higher Physics 2011 Q13's A to E had gone 10 pt up off their rows with the
  re-set paragraph over them, the table held by the formula beside it; revised 2014 Q18's 2 pt: every one of Higher
  Physics' 195 row keys now within 2 pt of print, measured on the export against the printed boxes).
- **Set with a line** (`alongLines`): a rider printed within `SET_WITH` (1 em of the text's size: a space or two) after
  its line's end, the first thing printed beside it (`nextBeside`: nothing drawn between, as a structure's bond is),
  and no drawing meeting it (`drawnAt`: an atom on its bond, a label on its leader, stands where the drawing puts it),
  was set with it, and keeps that gap to the line's re-set end as the site draws it (a justified line's stretched end,
  not its natural width: 24 collisions, "radius SR.how"), moving along as the line is set narrower or wider; a
  chain link by link, left to right (old AH Chemistry 2011 Q12's equation "C₆H₅CHO + CH₃CHO", its arrow and its
  product three texts: the arrow had stood 21.5 pt off the equation re-set in the house face, 2.6 pt in print, audit
  ). Not after a line the comparison holds to its printed place (`heldAlong`, text/design.ts: the frame within
  `KEEPS` of its printed size, the text untracked, no Trebuchet MS letter, `SAME_SHARE` of its letters in their printed
  design): such a line ends where it printed, and what follows keeps its place too. Further off, a rider stood at a tab or in a column and keeps its place; a text
  set on other lines than printed leaves what follows it.
- **Compaction** (`site/js/core/compact.js`, shared with the editor): what lies under a text that grew moves down by
  the growth, keeping its gap; riders move with their line; a table's row grows with its cells, a frame or option
  group with its content; a figure is rigid; a drawn shape keeps what is inside it inside; an answer space moves
  with what is above it.

### Labels at their strokes

A figure's label that its strokes end at keeps where they meet it (`atStrokes`, `reset/strokes.ts`), after the
baselines and before compaction: a structure's atom on its bonds, a scale's number at its tick, a label at its leader.
Each stroke end (`Ink`'s `ends`, `strokeEnds()`) at one of the label's letters as printed (`endsAt`: within
`END_REACH`, 0.45 em, and running away from it, [1_reading.md](1_reading.md#chunks); the nearest such letter; none of a
pattern's, `unpatternedEnds`: a label over a hatch) is kept at the same place across that letter: a bond from the left
at the letter's left edge, one from the right at its right edge, one from above or below where it meets it. The label
moves along its line by the mean of those moves, so an atom with bonds on both sides keeps its middle, and a bond
meeting a carbon inside "CH₃CH₂CHCH₃" keeps that carbon over it. A label meets the strokes of every figure in its
region, a neighbouring figure's too (revised Higher Chemistry 2015 Q14's "HOOC−CH₂−COOH": each dash a figure of its
own, "CH₂" the label of one). Only one-line labels whose letters pair with their glyphs, traced as `reset.strokes`
with the move.

Left at its printed left, a re-set atom narrower than its print stood off the bond on its right and left of the
bonds above and below it: Imprint MT's H is 8.7 pt wide at 10 pt, the house face's 6.6 (revised Higher Chemistry 2015
Q8, 2014 Q10's formulas in a table). An atom between two bonds now has about a point to each side where print had
less: the house letters are narrower, and the bonds are a picture. Atoms printed on one line are labels of their own
first (the chunks' `bonded` cut, [1_reading.md](1_reading.md#chunks)). The move is along the line only: a stroke
touching a letter's top in print can dip into the house face's taller capitals (old Higher Biology 2010 Q2's arrow
at "NADP").

**The bonds follow their atoms** (`bendsOf`): a narrower atom centred between two bonds can meet neither, so each end
the label used moves along its own line by what the label's move left between that end's letter and its print, and
keeps its printed gap to the letter. Only a straight stroke's end (a line's, a bar's corners) running within 60° of
level, free (`loose`: no other stroke of the figure within `JOIN` of it, so an arrow's shaft stays on its head),
moved at most `END_REACH` em and shortened by at most half its length; a bond from above or below stays as printed (the
atom moves only along its line). An end two labels reach follows the nearer. The moves are its own figure's `bends`
(page coordinates), drawn by the figure file's replay ([Writers](#writers-figure-files-pictures-printed-planes));
the overlap check still measures the strokes as printed.

### Overlaps

`overlaps(frame, before, letters, glyph, ink, style)` (`reset/overlaps.ts`), on every level of a frame (its objects,
its cells', its figures'), swept by x. The items, each as printed and as now in frame coordinates: a text's words
(now from `layout.wordsOf`; as printed from the glyphs of the same letters, paired in order, since re-breaking moves no
letter), slots, a table's rules and a figure's strokes (as segments), pictures, line shapes and rects. A finding is two
items of different objects that now reach into each other `WORD_HIT` (1 pt) deeper than in print. Two rigid things
are never paired: they cannot meet anew unless a text moved one. One finding per pair of objects, with where they
meet.

### The report

`resetFrames` returns per side `{rebroken, track, scaled: [{group, scale}], shrunk, overflow, overlaps, grid?}`. The
writer names each object by its id into the work file's `reset`. The `reset` check fails a question on `overflow` and
`overlaps`, and counts the rest for the review list ([6_checks.md](6_checks.md)).

## Ids and the question file

The writer walks the frames in order (the paper's pieces, the scheme's rows, the header row) and gives every object
its id, `o1`, `o2`…, in reading order: each frame's objects and each cell's children by (y, x), texts on one printed line left to right (`readingOrder`: baselines within 0.25 em); a group's children in
their own order (a figure's picture, then its labels; an option's key slot, then its members).

- **Text:** `id, t, x, y, w, paras, rot?, size?, lf?, ps?`. Each paragraph's `track` is the value covering most of its
  characters in the text face (else in all its runs; ties to the smaller); a run carries `track` only where it differs
  (0 where the paragraph has one and the run none). `kern: 0`, `hang` and `align` as structure found them. The private
  fields go (`_g`, `_t`, `_ts`, `_tk`, `_ms`, `_f`); a formula run keeps `_ph` (its printed width, height and depth),
  which the site's layout falls back on where a formula has no entry.
- **Slot:** `k`, `part` (labels and marks), `key` (a row's option letter), `steps`.
- **Table:** `cols, rows, cells, rules, stroke, rowkeys?`. **Group:** `role, key?, w, h, children`. **Img:** `src, w,
  h`. **Shape:** `k, w, h, stroke?, color?, fill?, dash?, cap?`.
- **A frame:** `w, h, x0?, source` (its regions: `doc, page, rect, at, dy`), `objects`, `spaces?`; a scheme frame's
  `marks`.

The question file:

| Field | From |
|---|---|
| `format` 1, `course`, `id`, `origin: "official"` | |
| `source` | `{paper, ms?, section: "p<part>", q, label}`, the label from the series' template (`Course.sourceLabel`) |
| `type`, `answer` | The index: `mcq` or `written`; a multiple-choice question's key letter |
| `marks` | The question's total, from the index |
| `parts` | `{label, parent?, marks, space?, space_style?}`: labels, parents and marks from the index, space from the paper's pieces |
| `space`, `space_style` | A question without parts: its own space |
| `credits` | The index file's credits for the question |
| `style`, `ms_style` | Each side's style as set: `size, lf, ps, sup, sub` (the re-set one where re-set) |
| `pieces`, `ms`, `ms_head` | The frames; merged parts as `{same}` |
| `maths`, `maths_styles` | The formulas' entries and each document's equation style ([4_formulas.md](4_formulas.md)) |

Keys are sorted (`core/json.ts` `canonical`), so `pieces` and `ms` are not in reading order: the site orders them by
the parts.

## The work file

`q/<id>.work.json` holds what the checks, the comparison, the review page and the tools read, and the site never
sees.

| Field | What it holds |
|---|---|
| `objects` | By export id: `at` (its box in its frame as printed, before re-setting), `region`, `page`, `box` (page coordinates); a text's `origin` (its model's origin as printed), `letters` (each letter's glyph), `lb` (each letter's box about its baseline), `lh` (each letter's face: `1` house, `b` its Black, `m` Trebuchet MS, `t` Times New Roman, `c` Courier New, `y` Symbol, `d` a dingbat face, `0` another), `raised` (letters printed as a raised full stop), `formulas` (each formula's page, box, baseline, size, glyphs and drawings); a slot's `fill` (what it printed); `mark` (a mark set as text); a figure's `far`, `long`; an image's `raster` (a picture in it) |
| `planes` | By frame (`paper/<key>`, `ms/<key>`, `ms/head`): what each region replays for the comparison's printed planes |
| `face` | Each side's body: `{house, size}` |
| `reset` | Each re-set side's report, by id; `grid`, an old paper's shift per level |
| `columns` | By frame: an old scheme's column boundaries moved, `[x, dx]` |
| `options` | A multiple-choice question's options: `{kind: "groups" \| "rowkeys" \| "labels" \| null, keys}` |
| `corrections` | `{stale: [{side, what}]}`: corrections and text overrides that match nothing |

## Writers: figure files, pictures, printed planes

Every file is made by **replay**: the PDF's own drawing operations for exactly the items an object owns, sent to one
of MuPDF's devices (`pdf/replay.ts`, [1_reading.md](1_reading.md)).

**A selection** (`selectionOf(raw, pg, items)`) marks the operations that draw the items: whole, or partial (a text
operation's glyph rows, a path's commands, a rectangle with its moves), and the paint-outs over them (white painted
over ink, which the page model keeps apart from drawings: `paintsIn`, those whose middle is in the figure's box, and the
covers over some of its ink painted after it, a label's white backing cutting a line its own figure holds, old AH
Physics 2014 Q7's "105 mm" across its arrow). A
tile picture (a tiling pattern's fill) takes its cell whole, every operation to its END_TILE: the cell's operations are
never page items, and without them the pattern is written empty (AH CS 2026 Q4's snakes lost their spots).

**Figure files** (`figureFile(doc, page, sel, box, hooks)`, `render/svg.ts`):

- The selection is replayed into MuPDF's SVG writer with its text as paths (`text=path`), on a page of the figure's
  cluster box with `PAD` (1 pt) round it. Numbers are rounded token by token (path data to 2 places, matrices to 4
  significant digits, positions and sizes to 2: `round`, `roundPath`), and empty groups, unused clip paths and every
  definition nothing drawn uses, directly or through another kept one, are pruned (`prune`: a page's soft masks go to
  every figure on it whole, N5 Biology 2024 Q7's 3,000 masks 1.5 MB in each of its eight figures, drawn in none),
  after what draws nothing goes (`slim`: stroke attributes at their default, a miter limit on a join that is no miter,
  the Inkscape namespace, a clip path written twice; a tenth of the raw bytes, which a browser parses, and under 1% of
  what is sent compressed; 600 figures drawn alike by rsvg before and after). MuPDF's y-flips stay: baked into the
  paths' data they took another 5% raw off but made the compressed files 2-3% larger.
- A PNG at `RASTER` (4 px/pt) instead where the SVG is over `SVG_MAX` (2 MB), or where something the figure paints
  lies in a group with a blend mode: a browser isolates each clipped group of MuPDF's SVG, so a blend would mix with
  nothing (N5 D&M 2022 Q9's parasol). A blended figure's PNG is drawn on white, as printed.
- A re-set figure's bends (its bonds' ends moved with their atoms: [Labels at their strokes](#labels-at-their-strokes))
  go to the replay as its `points` hook: each path point drawn at a bend's old place is drawn at its new one. The file's
  box, and its picture in the question, grow to hold them (a dash between two atoms, a figure of its own, lengthened
  past its 1 pt pad had been cut off).
- Files are named `q/<id>/fig-<n>.svg` (or `.png`), in the order written. A figure holding a picture is marked
  `raster` in the work file.

**Pictures** (`pictureHook`, `render/pictures.ts`), the replay's image hook. Each image at each size drawn is made
once (a question's figure files share one hook):

- a picture embedded denser than the site draws it is drawn down to `SITE_PX` (8/3 px/pt: a question at its printed
  size, 4/3 CSS px a point, on a 2× screen), where that at least halves its pixels;
- a CMYK picture is converted to RGB;
- the replacement is a JPEG (quality `JPEG_QUALITY`, 85) where that is at most half its PNG (a photograph), else a PNG
  (line art kept lossless). It carries no soft mask: the PDF interpreter draws a picture's mask before it as a clip,
  which the replay forwards as printed. No PDF object is edited.

**Printed planes.** For each frame, the writer stores in the work file's `planes` what each region replays for the
comparison's printed text and lines planes (`render/selections.ts` `frameSelections`, `render/layers.ts`
`planeSelections`), so the comparison needs neither the structure nor the page model ([6_checks.md](6_checks.md)).

## The site export

`node pipeline/run/cli.ts export-site --course C` (`tools/export-site.ts` `exportSite`) writes `site/data/<c>/` from
the development export, the index files, the classification files (`classification/<paper>_paper.json`,
`identical.json`) and `course.json`. Every question kept must have a development export from its last conversion (its
export stage in the reports database ok, with a digest: a crash or a timeout leaves the export before it, which is not
the question's now), no convert stopped before reaching it (`pending`: `convert --failed` resumes it), and every kept
question must come from one converter (its export run's `stamp`), unless `--mixed`, so that a course half converted by
new code never goes public; every file it draws must be in its folder (`sources`), or it stops and names them; and `course.json`'s `exam` must give each section the marks the newest paper of the current series files under
it (`examMismatches`, by `sectionOf`; an alternative section its own), unless `exam_format` names a later year's
format (the 2027 sciences), or it stops and names the sections. `site/data/manifest.json` records each course's
convert runs and how many of its questions each converter stamp made (a stamp names the code: the run machine's tree is
synced, not checked out, so no commit is known there; the site build reads only `courses.json`'s courses, so the manifest
is not published). Then `.venv/bin/python site/build.py` builds the site from it ([../site/overview.md](../site/overview.md)).

**The catalogue** (`catalogue`): every question of the classification files, ordered as the site lists them (by the
series' order in `course.json`, newest year first). Identical copies (`identical.json` `merged`) are left out, and the
question kept lists their sources (`also_in`: each `{paper, section, q}`, as its own `source` without the label).

**Each question** (`siteQuestion`, `tools/sitequestion.ts`), from its export file:

- `meta`: the question's labels from its parts' (`labelsOf`: its topics and skills, the content unit and the kind with
  most marks, every relationship; routine and challenging only for a question that is one part), `in_spec`,
  `spec_notes`, `formulas` (relationships) and `commands`.
- each part: `marks` from the classification, `meta` (`topic`, `skills`, `kind`, `formulas`, `routine`,
  `challenging`, `commands`), `depends_on`, and `given` as runs (powers as superscripts outside formulas; a `$…$`
  span a formula run, `{tex}`, in a course that sets formulas: AH Computing Science's `$result` is PHP's: `givenRuns`;
  the site sets its text in the frame's face), each given's formulas typeset into the question's `maths` at its text
  size in its paper's equation style, as the site draws a given (`givenMaths`; AH Mathematics' 108 and AH Physics'
  13 givens in LaTeX).
- **Command words** (`commandWords`, the vocabulary's `commands`): the task verbs a part's own text asks with, at a
  sentence's start or after a lead-in ("Use … to calculate"), in the family's order; a part with none takes its
  nearest ancestor's (the stem's last).
- **A booklet course** (`course.json` `"answers": "booklet"`): each part's space is the booklet's
  (`answer_space.json`: the published booklet's, else its marks at `per_mark`, at most a page's writing area, 690 pt),
  with no `space_style`; a question that is one part takes its own (`q`).
- **Marking principles** (`principleSets`, `linkPrinciples`): a scheme marking by type of question converts its
  general principles and its types' into each question as `principle:general`, `principle:A` … pieces; the export takes
  them out and keeps them once in `principles.json`, a set per course revision (the series', or the one its
  `course.json` `principles` names: N5 History 2014's are 2015-17's), each principle keyed `general` or by its type's
  site title as a slug (`typeTitle`), the newest paper's piece kept (within a revision only the wording changes, the
  maintainer's decision of 2026-10-29), and the question gets `principles: {set, types}`. A paper printing no types
  (AH History 2022) links its questions to its set's types by the index's rules (`typesUsed`). A piece holding a
  formula stops the export (the file has no `maths`).
- `credits`: its index file's credits and its identical copies', each once.
- `maths`: each formula's SVG drawing its glyphs from the course's glyph sheet.

| File | What it holds |
|---|---|
| `site/data/courses.json` | `[{id, name, level, subject}]`, by level then subject: every course exported whose questions are all classified (one with unclassified questions stays out, with a note) |
| `index.json` | An entry per question: `id, source, also_in, type, section, marks`, its `meta`, `answer`, its parts' `label, parent, marks, space`, meta, `depends_on`, `given`; `supp`, its paper's supplementary sheets it uses |
| `search.json` | `{id: its words}` (`plainText`: text runs and formulas as words and signs, `texWords`: a fraction a/b, a side bracketed unless one word so `\dfrac{dy}{dx}` is dy/dx, a root √, a power ^, a command its character, no environment name or alignment mark; a run holds its own spaces, so runs meet as printed and only a line's end or a tab adds one, "CO2", "cm3", while a number raised on a number is a power, "10^8"; stem and parts in order, a sign's second width left out so "90°" is found as typed), with its supplementary sheets' words (without the copy's stamp and the page footer) |
| `taxonomy.json` | `units` (with `course.json` `unit_names`), `topics`, `kinds` (the family's, `shared/classification/kinds/<family>.md`), `formulas` (relationship codes by group), `relationships` (each typeset by MathJax as its sheet prints it, `relationships.json`, else its text) |
| `profile.json` | `course.json`'s `family, series, share_codes, options, units_short, exam, exam_format` (where given), `sample, answers, formulas` (false where the papers set none), and the sheets' ids |
| `principles.json` | A course marking by type of question: `{sets: [{id, papers, ms_style, general, types: [{key, …}]}]}`, each piece with its `title` and `from` (the paper it was taken from); `ms_style` the set's, else each piece's ([../format.md](../format.md#the-sites-dataset)) |
| `q/<id>.json`, `q/<id>/` | The site's question (canonical JSON), its figure files copied as they are |
| `glyphs.svg` | Every glyph the course's formulas and typeset relationships draw, once (a course with formulas) |
| `res/<id>.json`, `res/<id>/` | The course's sheets (`course.json` `sheets`: its `pages` of the newest paper or of its `file` in the papers folder, else every page of `file` with text, the cover left out), a page each cut above its printed "page" footer (a `file` booklet keeps it), `page-N.svg` and its text layer `page-N.text.json` (the page's `text`); with its `edition`, `older` and `separate` (issued apart: the builder leaves it out until switched on) where given |
| `res/<paper>-supp.json`, `res/<paper>-supp/` | A paper's supplementary sheets (the index file's), each page cut above its footer and the copy's stamp, `<n>-<k>.svg` and its text layer `<n>-<k>.text.json` (the page's `text`); and its Ordnance Survey maps (the index file's `maps`), each a sheet of one page marked `map: true`, the map's page whole as one JPEG at `MAP_PPI` (250: spot heights and six-figure work; 5-8 MB a map), `map-a-1.jpg`, with no text layer |

A sheet's page is cut 6 pt (`ABOVE`) over its footer, its barcode (it names a real SQA paper, so it is never shown or
printed here) and a supplementary sheet's copy stamp, but down to the foot of anything of the page's own that starts
above the footer, a word, a drawing or a picture (a turned page's heading up its edge, AH Graphic Communication 2026's
sheet 1; its 2024 sheets' pictures 13.7 pt below; a data booklet's table, Chemistry's page 8: ); the
footer's words (its "page" and the number after it on its row, its barcode, a copy's stamp) then go by their own
boxes (`HOLE`, 0.5 pt round them), clipped out of the SVG and its text layer. A booklet (a `file` sheet, its pages
cited by number in the questions) keeps its printed "page NN" (61 pages had lost them: ). It is (the maintainer's choice, 2026-10-28) MuPDF's SVG of the page's own vectors, as a figure's, every
page so, photographs and all (the maintainer: no page an image): its glyphs as plain paths, each defined once and
`<use>`d where it prints, MuPDF's glyph ids renamed (`font_1_83` to `g1_83`), its `data-text` and Inkscape namespace
dropped, glyph outlines rounded to a thousandth of an em and the rest to a hundredth of a point. Its pictures are
taken as the page draws them, not from MuPDF's data in the SVG: each picture the page paints (in order, matched to
the SVG's `<image>` elements by its pixel size) in its colours as the PDF decodes them (a CMYK JPEG's Adobe
inversion, a Decode array; MuPDF's writer passes a CMYK JPEG through, which read on its own comes out negative: AH
Graphic Communication 2026's sheet 1), in RGB, without its soft mask (the SVG keeps that apart, a `<mask>`, whose
own picture is left as written), at most `PICTURE_PPI` (200) at its printed size, a JPEG (`JPEG_QUALITY`); MuPDF's
own data kept where it is no larger and is a PNG without transparency or a JPEG of 1 or 3 components. No font is
named anywhere in it (no `<text>`, no font-family, no font file; `fontcheck.ts` checks every SVG, and a sheet's for
MuPDF's ids too): the glyph shapes are there as outlines, as in the page images before.

A page's text layer, `{format, w, h, runs: [{s, x, y, size, w, a?}]}` in the page's own unturned points (its `w` and
`h` the cut page's), is for the site to select, copy, find and read aloud: each line of the page model (the
pipeline's characters, named glyphs and all) a run per stretch of one script level and size, a word gap a space;
`x`, `y` its first glyph's origin on its baseline, `w` its length along its line, `size` its glyphs' size, `a` its turn
in degrees clockwise where not 0, rounded to 0.1 pt; glyphs stacked one over another top first (a fraction's 1 over
2). Runs in reading order: a region parted down its height by a gap of `GUTTER` (6 pt) is columns, read in turn, unless
most lines either side share a baseline (a table, read by rows); else parted across by a paragraph's gap (`BAND`, 0.8
of its lines' height), bands top to bottom; else rows (baselines within `SAME_ROW`, 2 pt), each left to right. A
sheet that is a file of its own (a data booklet) is traced as a source would be (`loadDoc` with its file).

- **The section** an index entry is in (`sectionOf`): a calculator paper's `calc` or `noncalc` where the exam names
  them; the series' named section it is printed in (Computing Science's); the section that takes its unit; else its
  type's (`mcq`, `written`).
- **The glyph sheet** (`GlyphSheet`): MathJax writes each glyph's outline into every formula that draws it (a
  `<path data-c d>` per glyph). The site's copy draws each by `<use href="#g…"/>` from one hidden sheet per course,
  the ids being `g` and the first 12 hex digits of the sha1 of the path data, so equal outlines share an id across
  formulas, papers and runs. MathJax's working attributes (`data-*`, `role`, `focusable`) go too. The taxonomy's
  typeset relationships draw theirs from the same sheet (written after them).
- **Written only when changed.** Every file is written only when its bytes change, and every other file under the
  course's folder is removed. Sheet page images are rendered again only when their PDF or the rendering settings
  change (`courses/<c>/pipeline/cache/site-res.json`).

## Seeing what it decided

| Command | What it shows |
|---|---|
| `node pipeline/tools/explain.ts --course C ID reset` | Each re-set text's decision: tracking, scaled with its group, re-broken, shrunk, still over (on a formula course it runs without MathJax and can differ: [run_and_tools.md](run_and_tools.md#explain)) |
| `node pipeline/tools/explain.ts --course C ID why SELECTOR` | The rule decisions on an item or area, with what they measured ([3_structure.md](3_structure.md#seeing-what-it-decided)) |
| `node pipeline/tools/resetsheet.ts --course C [ids…] [--kinds track,scaled,rebroken,shrunk,overflow,overlaps] --out sheet.png` | A contact sheet: each changed text drawn by the site's core in red over its printed crop, overlaps outlined in blue |
| `courses/<c>/pipeline/export/q/<id>.json`, `.work.json` | The export and its work file, readable as they are |

Traced rules: `scheme.marks-by-line`, `scheme.leaf-marks`, `scheme.marks-by-part` (a frame's mark),
`reset.track`, `reset.stands`, `reset.group`, `reset.rebroken`, `reset.shrunk`, `reset.overflow` (a text's fit, with
how far over it was) and `reset.scaled` (a group's size).

## Tests

| Test | What it holds to |
|---|---|
| `pipeline/test/assemble/frame.test.ts` | A paper piece's origin at the number edge and its first object; a scheme row's at its leftmost column rule, its cells' objects in their cells |
| `pipeline/test/index/schemegrid.test.ts` | A page's column rules and Max mark column by its title; a frame's max mark; the header row with its titles |
| `pipeline/test/assemble/options.test.ts` | One letter of each key in line; a list's options; a structural formula's atom with its letter; row keys; a key slot on the text's baseline |
| `pipeline/test/reset/fit.test.ts` | Each step of the fit; one size for a figure's labels; a group's size undoing the fit's tracking; rooms |
| `pipeline/test/reset/grid.test.ts` | Levels, the move, a second column's number, figures to the edge at most |
| `pipeline/test/reset/labelcols.test.ts` | A label column widened into the answer column's room; moved left first; nothing where the labels fit |
| `pipeline/test/reset/overlaps.test.ts` | An overlap inside a cell found; letters paired with glyphs, a ligature's two with its one |
| `pipeline/test/reset/strokes.test.ts` | An atom keeps the edge a bond meets, its middle between two bonds or under one; a carbon inside a formula over its bond; its level bonds' ends follow it, a bond from above, a curve and an arrow's shaft stay |
| `pipeline/test/render/svg.test.ts`, `pictures.test.ts`, `layers.test.ts` | Rounding keeps separators; a figure's file holds its own drawings; pruning; pictures drawn down; planes in frame coordinates |
| `pipeline/test/tools/sitequestion.test.ts`, `glyphsheet.test.ts` | Command words, labels, givens, booklet spaces, search words; glyphs by content |
| `tests/core.test.mjs` (`npm test`) | `compact.js` and `rebreak.js`, and the core's golden layout cases |

## Pitfalls

- **`at` is where an object printed**, in its frame, before re-setting moved it; the question file's `x`, `y` are where
  it is set. Tools comparing with print read `at`, `box` and `origin`.
- **Export ids follow reading order** and change when an object is added above. Never key anything lasting on them.
- **Piece keys are sorted** in the question file. Order frames by `parts`, as the site does (`scheme.js`,
  `sitequestion.ts` `pieceOrder`).
- **The part marks in the question file are the index's**; the site's dataset carries the classification's, and so
  do the site's pages and Practice.
- **A re-set document's style is the target's.** `style.size` is 11 for a 12 pt old paper; the work file's `face`
  keeps the printed size.
- **Label columns move on every scheme**, re-set or not: a modern scheme's labels normally fit and nothing moves.
- **A frame's origin is per region.** Nothing forces a question's scheme frames to share their x origin; they do
  where one column rule runs down all their rows.
- **Options are made after re-setting**, so the re-set report names texts that later sit inside option groups.
- **The site export needs the classification.** A question missing from the development export stops it; an
  unclassified one keeps the course out of `courses.json`.
- **Booklet courses lose `space_style`** in the site's dataset: their space is the booklet's, not the paper's. A course
  with `"answers": "booklet"` and no `answer_space.json` stops the site export.
- **The core is shared with the site and the editor.** Re-setting and the layout check use `site/js/core`
  (`layout.js`, `rebreak.js`, `compact.js`, `frame.js`, `maths.js`, `mjtune.js`): a change there changes what the site
  draws and what the editor does. One to a module the comparison draws with (`fontmetrics.js`, `layout.js`,
  `maths.js`, `frame.js`, `piece.js`, `scheme.js`) also changes its drawer stamp, so the next `compare` draws every
  question again. Run `npm test` (the core's golden layout cases among them) and `npm run test:editor`
  ([../site/rendering.md](../site/rendering.md)).
- **The classification reads the development export.** `tools/classify.py` builds each request's text from
  `export/q/<id>.json` (`question_text`: the pieces' objects, paragraphs and runs, `tex`, `sup` and `sub`, `ms`,
  `ms_head`, `parts`, `source.label`), and `tools/answer_space.py` reads another course's export. A field renamed or
  reshaped in the question file must change there too. A converter change does not reclassify anything: the paid
  labels stay as they are.

## Decisions

- **Re-set at the printed size, never above 11 pt** (the maintainer): AH Chemistry's 10 pt old papers stay at 10 and are
  drawn a tenth smaller than modern ones in a built paper.
- **The fit's order: tracking up to 5%, room, one size per figure or table, re-breaking, then a flag** (the agreed
  policy). Text set smaller than 0.85 looks wrong, so `GROUP_MIN` stops there and the rest is flagged.
  Looked at again and kept (the maintainer, 2026-11-02), after physics-2c's recheck found tables set up to 15% under print for one
  line over its room. Measured on the seven courses most affected: the rule now, 168 tables scaled, 1,105 texts small, 55 overlaps;
  a 2 pt allowance, 79, 592, 82; only the line over shrunk, 0, 110, 56; never shrunk, 0, 0, 115.
- **Formulas keep their printed size when re-set** (the maintainer, 2026-10-25), at MathType's size as on the modern
  papers; set at the body's scale they came out smaller than the text beside them.
- **Each re-set text stays on its printed first baseline** (2026-10-25): kept by its top, an old paper's sentence sat
  above the formula-led text after it on its line.
- **A re-set structure's atoms stay on their bonds** (the maintainer, 2026-10-29, option 1 of three): its letters in the
  house face where its bonds end at them. Not chosen: drawing the structure's letters as printed in its picture
  (Imprint MT in a house-face question, and no editing).
- **The bonds follow their atoms** (the maintainer, 2026-10-29): centred between two bonds, a narrower atom left a
  point's gap at each; their ends move with it, the only place the converter changes a printed drawing. Not chosen:
  stretching the atoms to their printed width (letters a third too wide).
- **Trebuchet MS schemes stay re-set.** Treating them as the house face was tried (2026-10-24): no gain, and they
  would lose the re-set's overlap check.
- **Old schemes' labels in the house form** ("8.", "(c)"), their narrow label columns widened into the answer
  column's room (the maintainer, 2026-10-24), rather than the labels printed bare.
- **Old schemes' outer-margin totals stay out** (the maintainer, 2026-10-14, confirmed 2026-10-26): the index's
  scheme regions end at the column's left rule, set per series in `course.json` by the column's title
  ([2_index.md](2_index.md#a-schemes-columns)).
- **Merged parts are one frame, drawn whole, with no highlight** (the maintainer, 2026-10-22).
- **Corrections only for one-offs** with no general handling and a visible fault (the maintainer, 2026-10-23): patterns
  and converter weaknesses are fixed where they are made, and spacing the site does not follow is flagged, not
  corrected.
- **Pictures at the site's density** (`SITE_PX`), the rest of a figure kept as vectors. Pictures embedded at the
  print's 300 dpi made the photograph courses heavy, and rasterising whole heavy figures instead lost their vector
  text.
- **No compatibility code.** The site is not public: the format changes without migrations, and the first export of a
  change may rewrite every file.
