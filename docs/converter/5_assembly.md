# Assembly, re-setting, writers and the site export

Assembly places a question's structure objects ([3_structure.md](3_structure.md)) in **frames**: one per paper piece,
one per marking row, one for the scheme's header row. It re-sets a document printed in another face in the site's fonts,
replays the PDF into figure files, and writes the question file and its work file (the development export). The site
export then turns these, the index and the classification into the site's dataset. The code is `pipeline/assemble/`,
`pipeline/reset/`, `pipeline/render/` and `pipeline/tools/export-site.ts`. The format is [../format.md](../format.md)'s.

Contents:

- [Where it runs](#where-it-runs)
- [Files](#files)
- [The question writer, step by step](#the-question-writer-step-by-step)
- [Frames](#frames)
- [Answer space](#answer-space)
- [Scheme frames](#scheme-frames)
- [Merged frames](#merged-frames)
- [Patches](#patches)
- [Multiple-choice options](#multiple-choice-options)
- [Re-setting](#re-setting)
- [Ids and the question file](#ids-and-the-question-file)
- [The work file](#the-work-file)
- [Writers: figure files, pictures, printed planes](#writers-figure-files-pictures-printed-planes)
- [The site export](#the-site-export)
- [Seeing what it decided](#seeing-what-it-decided)
- [Pitfalls](#pitfalls)

## Where it runs

- **The `export` stage** calls `assembleQuestion(ctx)` once per question, as the context node `question`. It puts
  `q/<id>.json` (canonical JSON) and `q/<id>.work.json` into the context's files. Its digest, over the question file and
  figure files, goes in the reports database, so `compare` knows what changed. A correction matching nothing fails the
  stage.
- **The run** writes files under `courses/<c>/pipeline/export/`, only where bytes changed, and removes stale ones
  (`writeQuestion`).
- **The site export** (`cli.ts export-site --course C | --all-courses`) runs after `convert` and the classification.

## Files

| File | What it does |
|---|---|
| `assemble/question.ts` | `assembleQuestion`, `assembleSides`, `QuestionWriter` |
| `assemble/ir.ts` | The frame IR |
| `assemble/frame.ts` | `buildFrame`, `numberEdge`, `answerSpaces` |
| `assemble/scheme.ts` | `schemeFrames`, `headFrame` |
| `index/schemegrid.ts` | A scheme page's columns ([2_index.md](2_index.md#a-schemes-columns)) |
| `assemble/options.ts`, `patches.ts`, `moves.ts` | Options; patches; the ink a patch moves |
| `reset/reset.ts`, `rooms.ts`, `fit.ts` | Re-setting a side; how far a line may run; the fit |
| `reset/overlaps.ts`, `strokes.ts`, `grid.ts`, `labelcols.ts` | New collisions; labels at strokes; an old paper's grid; scheme label columns |
| `render/svg.ts`, `pictures.ts`, `layers.ts`, `selections.ts` | Figure files by replay; pictures; printed planes |
| `tools/export-site.ts`, `sitequestion.ts`, `glyphsheet.ts`, `sheets.ts` | The dataset; a question as the site gets it; glyph sheet; sheet pages |
| `site/js/core/compact.js`, `rebreak.js`, `layout.js`, `frame.js` | The core re-setting uses ([../site/rendering.md](../site/rendering.md)) |

## The question writer, step by step

Steps 1-9 are `assembleSides`, step 10 the `QuestionWriter`.

1. **The sides.** Paper and scheme; each side's measured typography (`styleOf`).
2. **The equation styles** ([4_formulas.md](4_formulas.md)).
3. **Frames.** `buildFrame` per paper piece; `schemeFrames`.
4. **As printed.** Each object's box and frame height are noted before anything moves. Each text's letters are paired
   with their glyphs (`printedLetters`), with box, face (`faceCode`) and whether bold (`lw`), for the comparison.
5. **Patches** before re-setting: found runs, `set`, `show`, `remove`.
6. **Multiple choice:** what each option holds is planned (`planOptions`).
7. **Re-setting the paper** where needed: `gridMove`, then `resetFrames`.
8. **The scheme:** `widenLabels` on every scheme, then `resetFrames` where needed.
9. **Options made** (`applyOptions`).
10. **Writing**: every frame in order, ids in reading order, figure files by replay, maths entries, planes, parts with
    their space, reports by id.

## Frames

`buildFrame(ctx, side, piece, style)` places a piece's objects region by region. Every object keeps its printed box
(`printed`), set once; its `x` and `y` are in its frame, cell or group.

- **The x origin.** On a paper, the question-number edge: the number's right edge less the paper's one-digit width
  (`numberEdge`), since numbers end in line. One origin for all its pieces. A region starting `ACROSS` left of it (a
  block across the page over a right column) starts at its own left. On a scheme, the leftmost upright in the region,
  else its left.
- **The y origin** of each region is its first object's top, the highest it draws, including a formula rising past its
  line (`layout.textRise`). Each region records `at` and `dy`.
- **Regions stack** printed order, a paragraph step apart. On a scheme, a region starting with a table or rule after one
  ending on its table's rule joins with no gap. Where the row runs on within `RUN_ON` of a "(continued)" band
  (`runOnTables`), the table over the join loses its foot rule and the work file marks it `runOn`, unless a column's
  content ends on it.
- **The width** `w` is the widest column less the origin, wider where an object reaches further. **The height** `h` is
  the lowest foot. `x0` is set where something prints left of the origin (`X0_MIN`).

| Structure object | Frame object |
|---|---|
| text | `text`: `x`, `y`, `w`, paragraphs, `rot`, `ps`; height by `layout.textBox`; `src` (not exported) |
| slot | `slot`: `k`, `part`, `steps`, `fill`; its `y` from its printed baseline |
| table | `table`: `cols`, `rows`, `cells`, `rules`, `stroke` |
| figure | `group` with `role: "figure"`: its `img`, then labels |
| line shape | `shape` with `k: "line"` |
| answer space, working note | taken by the answer spaces |

A slot goes into the region of its first glyph's piece holding its centre, unless a cell holds it.

## Answer space

A paper's answer space is room for writing, drawn with the part and sized by the builder. `buildFrame` finds it from
`space` runs, `note` objects and texts ending in a working note (`WORKING`: "Space for working", "Space for
calculation", "… if required", "Space for rough working"; split off as a text of their own, `workingApart`):

- **The part's own space** (`space`): the blank under the region's lowest object to its foot, summed over regions from
  the one holding the question's number: none is under lines shared above it. Under a ruled run with nothing after it,
  to `TAIL` below its last line, and that run gives `space_style`. On a ruled paper, a blank with no lines or box under
  `BLANK_MIN` is no space: the part is answered inline. An old-layout paper's mark at the foot of its blank moves to
  the foot of the text above, so the blank is the part's space.
- **Answer pages** (`areaSpace`): a question with an `answer_area` takes its space from those pages: every page's rows of
  a writing grid, or one page of lines.
- **A page's foot** (`pageTurn`): on a ruled paper, a blank with no lines or box running down to the page's foot (the
  index's `bottom`) is the page ending, not answer space. The part is answered in its own table, diagram, short lines,
  tick boxes or code, or on the page opposite, or goes on overleaf. It stays answer space under a working note, where
  `index_overrides.json` gives it (`blank`: room to draw in, Engineering Science's flowcharts drawn on from their
  "start"), under words above it on its page that name it ("in the space below": AH Biology's essays), and in a
  course whose papers leave their writing space unruled (`course.json` `blank_answers`).
- **Spaces inside the piece** (`spaces`): a run, or the blank under a working note, with more of the part after it. It
  starts a lead below the content above and runs to the content below. Nothing may print beside it; a blank under a note
  must be `WORKING_MIN`. Each is `{y, h, k, note?}` with the style's fields.
- **The style** (`spaceStyle`): lines `{k: "lines", first, pitch, x0, x1}`; a box `{k: "box", top, pad, x0, x1}`; a
  character-box grid `{k: "grid", first, pitch, cols, rowH, x0, x1}` (a trailing grid running onto empty continuation
  pages sums all its rows into `space`).
- **A run no space takes** (something printed beside it) is drawn as printed: line shapes. A part's last run keeps its
  space, even with a unit after it.

A course or series answered in a booklet takes the booklet's spaces in the site export.

## Scheme frames

A frame's origin is its leftmost upright where nothing prints left of it (`OUTSIDE`), else the region's edge; a region
with no uprights takes the row's nearest ruled region's edges. Rows on one page then share the leftmost origin
(`sharedOrigin`).

`schemeFrames(ctx, side, style)` builds a frame per row, gives each its max mark, and builds the header. A scheme is
drawn as printed: every rule is in its frame, so a new subject needs no renderer code.

**The Max mark column** (`schemeGrid`, once per page): column rules and borders; the cell titled "Max mark"
(`titledColumn`). A page with no title uses the header page's.

**The frame's mark** (`marks`), in order:

1. **Its own max mark:** the first marks slot in the column, else its first slot. Several in the column adding to the
   part's marks are marks by line: the sum is the mark. A part with no index marks and several slots is marked by its
   parts: no own mark.
2. **The part's marks** from the index, or the question's total for `q`.
3. **The paper's:** its slots for the part, summed, else the total.

Where a frame ends with no mark and its slots match its leaf parts' marks in order, each slot gets its leaf part.

A merged frame has no mark. The site shows a frame's mark in its slot, or a part's marks (`scheme.js` `filled()`). So
every marks slot that printed something else becomes a text of its printed run, with `mark: true`. A mark with its
point's bullet ("2•") is no slot and stays text, `mark: true` in the marks column. The paper's slots follow the same
rule (`fillSlots`): one whose printed number is not the mark is its printed text.

**The header row** (`headFrame`): the index's head region as `ms_head`. Its drawings become shapes; its titles are built
by the text step (`headSections`), as printed.

**Label columns** (`widenLabels`, every scheme). The site sets labels in the house form ("8.", "(c)"). An old scheme's
bare labels sit in narrow columns they can overrun. Where they do:

- labels first move left, as far as `CLEAR` from the rule;
- what is still over is widened into the answer column's spare room;
- one change for the whole scheme, each table's `cols` and every object at or past a moved boundary moving with it,
  recorded in `columns`;
- a label outside tables moves between its frame's uprights (`clearUprights`).

**Not made.** `ms_style` holds only measured size, leading, paragraph step and scripts: no label looks. An old scheme's
outer margin is left out with its column; the header band is cut there (`headDrawn`).

## Merged frames

A merged piece is one frame under its first part's key; the others are `{"same": "<first key>"}`. It holds every part's
slots, has no mark of its own, and shows no rule or highlight. The site draws it wherever any part is shown; the editor
edits it under its first part.

## Patches

**`courses/<c>/patches.json`** (`assemble/patches.ts`): every hand fix of what a question shows, one entry each:
`{id: [{side, piece, text, nth? | page, box, runs?, w?, set?, show?, move? | remove?, table? | add?, why}]}`.

What it changes, one of:
- **`piece`, `text`**: the run of a text in that frame spelling `text` (a formula run's LaTeX, or a paragraph's runs
  together), found once; `nth` picks one of several alike, in the frame's order, from 1,
  among those that the question's earlier patches left: give several from the last to the first. `piece` is a paper piece's key
  or a scheme row's.
- **`page`, `box`**: what prints wholly inside the box, on that page of the side's document (pages from 0, page
  coordinates): objects, and a figure's ink.

How:
- **`runs`** (a found run): replaced by these, a formula's keeping its printed box; a text left with none goes. **`w`**:
  the text's width. The text and its frame grow (`compact.js`).
- **`set`**: run properties every run of the found text, or of each text in the box, takes (`{"font": "serif"}`,
  `{"track": -20}`); `null` takes one off (`{"font": null}`: the house face).
- **`show`** (a box): what a slot inside shows, or a text's letters, letter for letter (a misprinted label).
- **`move`** (a box): `[dx, dy]` pt, after re-setting. An object wholly inside moves where it stands, in its frame, a
  table's cell or a figure; a figure's ink inside moves within its file, by op and clip (`opsIn`, `shifts`, replay's
  `shift`). The work file's selections carry them, and its printed boxes and letters stand where they moved to, so a
  move opens no review side.
- **`remove`** (a box): what prints inside is left out before re-setting: objects, figure ink, and the ops from the
  selections. It is for print a hand-set text takes over.
- **`table: false`** (a box): the rules inside make no table, so the figure takes them (stage 3's `claimTables`): a
  drawing ruled like a table, such as revised Higher Human Biology 2014 Q5's pedigree, whose line between two boxes the
  table lost.
- **`add`** (a box): each level or upright rule printed across the box is drawn in it, cut to it, as a line shape of the
  piece whose region holds the box's centre (stage 3's `addRules`); `"upright"` or `"level"` takes those only, `true`
  both. The comparison replays the rules a frame's shapes draw, so an added rule is checked against its print. It is for
  a rule a reading drops: old AH Mathematics 2011 and 2012 schemes' marks column, one drawing down two rows, drawn in the
  first only; a column's rule printed beside a row's first lines only, a figure across the row under it (AH Physics
  revised 2013 MS Q14), dropped as a stub.

Found runs, `set` and `show` apply to the frames as printed, before re-setting. A patch that finds nothing (a `table`
box no grid lies in, an `add` box no rule crosses) fails
`export` (`correction`); one of the wrong form fails the course. Only a one-off with no good general handling goes here:
never a pattern or converter weakness, and only where the page looks wrong.

## Multiple-choice options

`assemble/options.ts`. What each option holds is decided as printed (`planOptions`); groups are made of the objects as
set (`applyOptions`), so re-setting never treats an option as a figure.

- **The letters**: the frame's lone course letters, one of each, in line
  ([3_structure.md](3_structure.md#option-letters)).
- **Row keys.** Where they label a table's rows, the table gets `rowkeys` and each letter becomes a `key` slot.
- **Groups.** Otherwise each object goes to an option whose letter is above its middle and left: the lowest row, then
  the rightmost. One on a letter row's line (`REACH`) goes with it. Drawings and the one-word atoms they touch (`JOIN`)
  go together. Text never joins text. Each option is a `group` with `role: "option"`, its `key`, its letter a `key`
  slot.
- **Labels:** each letter alone among the frame's words (`kind: "labels"`).
- **None found:** `kind: null`, and the structure check flags it.

## Re-setting

A document printed in another face than the house sans is set in the site's fonts at its printed size, each text fitted
to its room (`reset/`).

### Which documents, and the target

- `needed(measures)`: the body family is not `house`: old and Revised papers, the 2014-2015 papers in Trebuchet MS, and
  nearly every scheme. House goes by how the document was set as well as its font's name (`placedByFont`): InDesign sets
  a line's pairs on the font's advances, Word places each glyph.
- `target(ctx, doc, style)`: every size times `min(1, HOUSE_SIZE / body)`: a 12 pt paper comes to 11, a 10 pt stays 10.
  A body within `SIZE_GRID` over 11 is 11 printed rounded: drawn at 11, its steps kept in points. A `text-serif` body
  takes its leading, paragraph step and scripts from the course's newest paper (`Course.newest()`).
- Keeping printed size: code, Times runs and every formula.

### An old paper's grid move

`reset/grid.ts`, on a `text-serif` paper, before the fit. Each label level's text column moves onto the newest paper's
grid.

- **The grid** (`courseGrid`): per level (`num`, `mcq`, `part`, `sub`, `subsub`), the median x of the text next on each
  label's line in the newest paper, skipping displayed lines (`DISPLAYED`). Cached in `pipeline/cache/grid.json`.
- **The move** (`gridMove`): each level's shift is the grid's less the question's. A label moves with its level's text;
  other objects with the last column at or before them, or the first; one at the number's edge with the number; a
  figure or shape set on a text's printed line after it with that text (`lineBefore`: an answer line drawn as a bar
  after "Explanation", old Higher Biology 2012 Q15, had moved 13 pt into the word). The
  number, marks and a heading's title stay. A figure or table moves right at most to the frame's edge, with those level
  with it held back as much; a text re-breaks instead. What stands inside a figure's or table's box (`HELD`) moves with
  it.

### Rooms

`reset/rooms.ts`. A re-set line may run up to what stands beside it in print.

- **Obstacles**, per region: other texts by printed lines, slots, shapes, tables by box and rules, figures by stroke
  segments and picture boxes.
- **`limit(obstacles, line, self, edge)`:** the first obstacle in the line's band beyond its printed end, less `CLEAR`;
  else the edge. Never short of the printed end.
- **Past a rider** (`past`, reset.ts): where that first obstacle is the line's rider as printed (`anchorsOf`, within
  `SET_WITH` of its end, no drawing meeting it), the line's room runs on to the rider's own room, less what the rider
  takes from the line's printed end, link by link: `alongLines` moves it with the line after the fit (old Higher
  Mathematics 2012 MS Q1's "64 − 208 = −144", then "✓ •6").
- **The edge:** in a cell, the frame's right; elsewhere the farthest of the section's lines' edges, shared by all its
  lines, else the frame's: a short first line's column edge never narrows the rest (old Higher Mathematics 2008 MS Q1's
  "Cave" note, its heading its first line, its lines running on to its box's side). In a frame
  printed in one of a page's two columns (`column`: its regions under `COLUMN` of the page's width), a text outside a
  figure or table runs on past the column's edge, as far as one more column: its lines stay as printed, never wrapped,
  and the frame widens to the furthest it reaches (`reset.widened`). A two-column
  question is shown alone or in a built paper's one wide column, where the room is.

### The fit

`fitText(f, style)` tries, per text, in order. A line may run `TOL` past its limit. Lines are measured as the site draws
them (`lines()`, `layout.paraStyle`, `layout.place()`).

| Step | When | What happens |
|---|---|---|
| `fits` | Every line within its limit | Nothing |
| `track` | No line over by more than `TRACK_MAX` | The least negative tracking that fits |
| `stands` | Over by `SLACK` at most | Left at its size |
| `overflow` | All code or Times | Listed; never re-broken or smaller |
| `group` | In a table or figure | Its group decides |
| `rebroken` | A paragraph with soft breaks; on a paper, one printed on a line of its own (over `LABEL_WORDS` words) whose line runs into what stands beside it, past the frame's edge where a mark is level with it, or past the marks' room (`MARKS_ROOM`), and no printed line of it set apart under it | Flowed at its room (`flow`), new breaks stored bare; words never cross a forced break; `overflow` if still over |
| `shrunk` | One line of `LABEL_WORDS` or fewer | Set to its room, no smaller than `GROUP_MIN`; else `overflow` |
| `overflow` | Anything else | Listed for review |

**One size per figure or table** (`fitGroup`). Texts still over give one scale, the least that fits, down to
`GROUP_MIN`. A text no scale fits sizes nothing and is `overflow`. A text drops fit tracking where the size alone fits
it.

A text's `w` afterwards holds its lines and never crosses its narrowest room. A justified text's lines may stand `SLACK`
over it, squeezed.

**A line fitted by its spaces** (`ja`) keeps them (`holdSpaces`). Spaces close by at most `SHRINK`; tracking takes the
rest.

### Baselines, riders and compaction

- **Each text stays on its printed first baseline.** Its top moves instead, past `BASE_MOVE`.
- **Riders** (`anchorsOf`): a slot rides the nearest text whose lines hold its middle; a text whose first baseline is
  level (`LEVEL`) with a printed line's on its left rides that line (by baselines, not tops: a scheme's bold 11 pt tick
  stands 1.7 pt over the 10 pt line it follows). A text beside a table (`rowAnchors`) rides that row. An option's letter rides its
  option's first line (`optionLines`), not that line the letter, and goes down with it where the option above grew.
- **Set with a line** (`alongLines`): a rider within `SET_WITH` after its line's end, the next thing beside it and no
  drawing meeting it, keeps that gap to the re-set end, link by link. Not after a line the comparison holds to its
  printed place (`heldAlong`).
- **Compaction** (`compact.js`, shared with the editor): what lies under a grown text moves down; riders move with their
  line; a row grows with its cells, a frame or group with its content; a figure is rigid.

### Labels at their strokes

A figure's label its strokes end at keeps where they meet it (`atStrokes`, `reset.strokes`), after baselines and before
compaction: an atom on its bonds, a scale's number at its tick. Each stroke end at a letter (`endsAt`, none of a
pattern's) is kept at the same place across that letter. The label moves along its line by the mean of those moves. It
meets every figure's strokes in its region. Only one-line labels whose letters pair with glyphs. Atoms on one line are
labels first (the chunks' `bonded` cut, [1_reading.md](1_reading.md#chunks)).

**The bonds follow their atoms** (`bendsOf`): each used end moves along its line by what the label's move left, keeping
its printed gap. Only a straight, free end (`loose`) within 60° of level, moved at most `END_REACH` and shortened at
most half. The moves are the figure's `bends`, drawn by replay.

### Overlaps

`overlaps(frame, before, letters, glyph, ink, style)`, on every level of a frame: a finding is two items of different
objects reaching into each other `WORD_HIT` deeper than in print. Two rigid things are never paired. One finding per
pair of objects.

### The report

`resetFrames` returns `{rebroken, track, scaled, shrunk, overflow, overlaps, grid?}`, named by id in the work file's
`reset`. The `reset` check fails on `overflow` and `overlaps`, and counts the rest.

## Ids and the question file

The writer gives every object `o1`, `o2`… in reading order: by (y, x), texts on one line left to right (`readingOrder`),
a group's children in their own order.

- **Text:** `id, t, x, y, w, paras, rot?, size?, lf?, ps?`. A paragraph's `track` is the value covering most of its
  characters; a run's only where it differs. Private fields go, except a formula's `_ph`.
- **Slot:** `k`, `part`, `key`, `steps`. **Table:** `cols, rows, cells, rules, stroke, rowkeys?`. **Group:** `role,
  key?, w, h, children`. **Img:** `src, w, h`. **Shape:** `k, w, h, stroke?, color?, fill?, dash?, cap?`.
- **A frame:** `w, h, x0?, source`, `objects`, `spaces?`; a scheme frame's `marks`.

| Field | From |
|---|---|
| `format` 1, `course`, `id`, `origin: "official"` | |
| `source` | `{paper, ms?, section, q, label}` (`Course.sourceLabel`) |
| `type`, `answer`, `marks` | The index |
| `parts` | `{label, parent?, marks, space?, space_style?}` |
| `space`, `space_style` | A question without parts |
| `credits` | The index file |
| `style`, `ms_style` | Each side's style as set |
| `pieces`, `ms`, `ms_head` | The frames; merged parts as `{same}` |
| `maths`, `maths_styles` | [4_formulas.md](4_formulas.md) |

Keys are sorted (`canonical`), so `pieces` and `ms` are not in reading order: the site orders them by parts.

## The work file

`q/<id>.work.json` holds what the checks, comparison, review page and tools read, and the site never sees.

| Field | What it holds |
|---|---|
| `objects` | By id: `at` (box as printed), `region`, `page`, `box`; a text's `origin`, `letters`, `lb`, `lh` (each letter's face: `1` house, `b` its Black, `m` Trebuchet MS, `t` Times New Roman, `c` Courier New, `y` Symbol, `d` dingbat, `0` other), `raised`, `formulas`; a slot's `fill`; `mark`; a figure's `far`, `long`; an image's `raster` |
| `planes` | By frame: what each region replays |
| `face` | Each side's body: `{house, size}` |
| `reset` | Each re-set side's report; `grid` |
| `columns` | An old scheme's moved column boundaries |
| `options` | `{kind, keys}` |
| `corrections` | `{stale: [{side, what}]}` |

## Writers: figure files, pictures, printed planes

Every file is made by **replay** of the PDF's own drawing operations ([1_reading.md](1_reading.md#replay)).

**A selection** (`selectionOf(raw, pg, items)`) marks the operations drawing the items, whole or partial, and paint-outs
over them (`paintsIn`). A tile takes its cell whole.

**Figure files** (`figureFile(doc, page, sel, box, hooks)`):

- Replayed into MuPDF's SVG writer as paths, on a page of the cluster box with `PAD`. Numbers rounded (`round`), unused
  definitions pruned (`prune`), what draws nothing removed (`slim`, which also sets `stroke-width="0"` on `<use>` glyphs
  with a stroke and no `stroke-width`, since MuPDF omits it for `0 w` PDF text strokes).
- A PNG at `RASTER` where the SVG is over `SVG_MAX`, or where something lies in a blend group (a browser isolates each
  clipped group, so a blend would mix with nothing).
- A re-set figure's bends go as the `points` hook; the box grows to hold them.
- Named `q/<id>/fig-<n>.svg` or `.png`, in order written.

**Pictures** (`pictureHook`), each made once per size drawn:

- drawn down to `SITE_PX` where that at least halves its pixels;
- CMYK converted to RGB;
- a JPEG where at most half its PNG, else a PNG. No soft mask: the interpreter draws it as a clip.

**Printed planes.** The writer stores what each region replays for the comparison (`frameSelections`,
`planeSelections`), so it needs neither structure nor page model ([6_checks.md](6_checks.md)).

## The site export

`node pipeline/run/cli.ts export-site --course C` writes `site/data/<c>/`. It stops and names what is wrong unless:

- every kept question has a development export from its last conversion, with no convert stopped before it (`pending`);
- all come from one converter stamp (unless `--mixed`);
- every file drawn is in its folder (`sources`);
- `course.json`'s `exam` gives each section the marks of the newest paper (`examMismatches`), unless `exam_format` names
  a later format. Each choice counts within each section as it falls there: AH History's one field of ten leaves one
  field's issues and one field's sources;
- every unit, topic, kind and relationship code of the last export is still in the course's lists or in `moved.json`,
  which sends a code only to current ones, and `share_codes` keeps its order (`linkCodes`): shared links hold them.

`site/data/manifest.json` records each course's runs and stamps; it is not published. Then `.venv/bin/python
site/build.py` builds the site.

**The catalogue** (`catalogue`): every classified question, by series order then newest year. Identical copies are left
out, and the kept one lists them (`also_in`).

**Each question** (`siteQuestion`):

- `meta`: labels from its parts (`labelsOf`), `in_spec`, `formulas`, `commands`.
- each part: `marks` from the classification, `meta`, `depends_on`, `given` as runs (`givenRuns`, a `$…$` span a
  formula), typeset into `maths` (`givenMaths`).
- **Command words** (`commandWords`): task verbs a part asks with; else its nearest ancestor's.
- **A booklet course** (`"answers": "booklet"`, or a series' own: the old and revised answer books of AH Biology, Higher
  and AH Physics and AH Chemistry): each part's space is the booklet's (`answer_space.json`, else marks at `per_mark`,
  up to a page), no `space_style`; a booklet of lined paper (`"answer_booklet": "lined"`) gives none.
- **Marking principles** (`principleSets`, `linkPrinciples`): `principle:*` pieces are taken out and kept once in
  `principles.json`, a set per revision, keyed `general` or a slug (`typeTitle`), the newest paper's piece kept; the
  question gets `principles: {set, types}`. A paper printing no types a command names takes the set's (AH History 2022),
  its essays their own grid. A set can hold general principles alone, and its questions then have empty `types`. A
  piece holding a formula stops the export.
- **Line references** (`lineBoxes`): the index's `lines` as boxes on the passage the site draws: on its extract
  (`source:case`, the piece's pt through its `source`) or on a page of its sheet (fractions of the page). One on neither
  stops the export.
- **Essays** (`essays`): a whole question matching a `course.json` `essays` entry by marks, series and years gets its
  `criteria`, as does its index entry ([../courses/adding_a_course.md](../courses/adding_a_course.md#2-coursejson)).
- `credits`: its and its copies', each once. `maths`: SVG drawing from the glyph sheet.

| File | What it holds |
|---|---|
| `site/data/courses.json` | `[{id, name, level, subject}]`: every course exported |
| `index.json` | An entry per question: `id, source, also_in, type, section, marks`, `meta`, `answer`, `alternatives`, `criteria`, parts, `supp` |
| `search.json` | `{id: its words}` (`pieceWords`, `texWords`): the question's, then its marking scheme's rows' (not its header), then the Chinese they print (`drawnWords`, read from the page models in the Mandarin and Cantonese courses, as the site draws it as pictures) |
| `search_texts.json` | `{texts, of}` (`searchWords`): the words of its sheets and of the sources several questions share, each once ([../format.md](../format.md#the-sites-dataset)) |
| `taxonomy.json` | `units`, `topics`, `kinds`, `formulas`, `relationships`; `moved` where the course has a `moved.json` |
| `profile.json` | `course.json`'s `family, series, share_codes, options, units_short, exam, exam_format, sample, answers, formulas`, and the sheets' ids |
| `principles.json` | `{sets: [{id, papers, ms_style, general, types}]}` ([../format.md](../format.md#the-sites-dataset)) |
| `q/<id>.json`, `q/<id>/` | The site's question, and the figure files it or `principles.json` draws |
| `glyphs.svg` | Every glyph the course's formulas draw, once |
| `res/<id>.json`, `res/<id>/` | The course's sheets: `page-N.svg` and `page-N.text.json`; `edition`, `older`, `separate` where given |
| `res/<paper>-supp.json`, `res/<paper>-supp/` | A paper's supplementary sheets, and its maps, each one JPEG at `MAP_PPI`, `map: true`, no text layer |

**A sheet's page** is cut `ABOVE` its footer, barcode and copy stamp, but down to the foot of anything of the page's own
that starts above the footer; the footer's words then go by their own boxes (`HOLE`). A booklet keeps its printed "page
NN". A supplementary sheet printed as a page of an answer booklet loses that page's frame (`bookletFrame()`): its margin
column, grey edge, corner marks and the directions over its first words. Their shapes and glyphs are left out of the
SVG, not clipped, because the build measures a sheet's ink with MuPDF, which ignores clip paths. The page is MuPDF's SVG of its own vectors, photographs and all: glyphs as paths, defined once and `<use>`d, ids
renamed. Pictures are taken as the page draws them, decoded, in RGB, without soft mask, at most `PICTURE_PPI`. No font
is named in it (`fontcheck.ts`).

**A text layer**, `{format, w, h, runs: [{s, x, y, size, w, a?}]}`, in the page's unturned points, for selecting,
finding and reading aloud: each line a run per script level and size. Reading order: columns by `GUTTER` unless most
lines share a baseline (a table); else bands (`BAND`); else rows (`SAME_ROW`).

- **The section** (`sectionOf`): `calc` or `noncalc` where the exam names them; the series' named section; the section
  taking its unit; else its type's.
- **The glyph sheet** (`GlyphSheet`): each formula's glyph outlines become `<use href="#g…"/>` from one hidden sheet per
  course, ids by a hash of the path data.
- **Written only when changed.** Every other file under the folder is removed. Sheet pages are re-rendered only when
  their PDF or settings change (`cache/site-res.json`).

## Seeing what it decided

| Command | What it shows |
|---|---|
| `node pipeline/tools/explain.ts --course C ID reset` | Each re-set text's decision ([run_and_tools.md](run_and_tools.md#explain)) |
| `node pipeline/tools/explain.ts --course C ID why SELECTOR` | The rule decisions on an item or area |
| `node pipeline/tools/resetsheet.ts --course C [ids…] [--kinds track,scaled,rebroken,shrunk,overflow,overlaps] --out sheet.png` | A contact sheet: each changed text in red over its print |
| `courses/<c>/pipeline/export/q/<id>.json`, `.work.json` | The files, readable as they are |

Traced: `scheme.marks-by-line`, `scheme.leaf-marks`, `scheme.marks-by-part`, `reset.*`. Tests:
`pipeline/test/assemble/`, `reset/`, `render/`, `tools/`, and `tests/core.test.mjs`.

## Pitfalls

- **`at` is where an object printed**; `x`, `y` where it is set. Tools comparing with print read `at`, `box`, `origin`.
- **Export ids follow reading order** and change when an object is added above. Key nothing lasting on them.
- **Piece keys are sorted.** Order frames by `parts` (`pieceOrder`).
- **The part marks in the question file are the index's**; the dataset's are the classification's.
- **A re-set document's style is the target's.** The work file's `face` keeps the printed size.
- **Options are made after re-setting**, so the report names texts later in groups.
- **The site export needs the classification.** A missing question stops it; an unclassified one goes out with no unit,
  topics or kind.
- **A course with `"answers": "booklet"`, its own or a series', and no `answer_space.json`** stops the site export,
  unless its booklet is lined paper.
- **The core is shared with the site and editor.** A change to a module the comparison draws with also changes its
  drawer stamp, so the next `compare` redraws everything, and `npm test` covers it.
- **The classification reads the development export** (`tools/classify.py` `question_text`, `tools/review_run.py`, `tools/answer_space.py`). A
  renamed field changes there too. A converter change reclassifies nothing.
