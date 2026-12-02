# The question editor

The page `/<course>/edit/<id>` changes a question as the paper prints it: pieces drawn by the rendering core at print
scale, each part's marking row under its piece, and what is picked moved, typed in or changed in place. A bank question
is edited as a copy kept in the browser; one of yours in place. The format is [../format.md](../format.md); the drawing
[rendering.md](rendering.md).

Contents:

- [The way in, and what a save does](#the-way-in-and-what-a-save-does)
- [The page](#the-page)
- [Picking and moving](#picking-and-moving)
- [Adding a text, formula, picture, table or answer space](#adding-a-text-formula-picture-table-or-answer-space)
- [Answer spaces](#answer-spaces)
- [Text](#text)
- [Formulas](#formulas)
- [Tables and options](#tables-and-options)
- [Parts](#parts)
- [The question's details](#the-questions-details)
- [Original and versions](#original-and-versions)
- [Undo, drafts and saving](#undo-drafts-and-saving)
- [How it keeps the format's rules](#how-it-keeps-the-formats-rules)
- [The code](#the-code)
- [Tests](#tests)
- [Decisions](#decisions)
- [Known problems and gaps](#known-problems-and-gaps)

## The way in, and what a save does

| Where | Button | Code |
|---|---|---|
| A question's page, and Browse's window | "Edit a copy"; "Edit your copy" and "Edit another copy" once you have one; "Edit" on yours | `editBtns` |
| The paper builder's tools | "Edit a copy", or "Edit" | builder.js |
| My questions | "Edit" | library.js |
| My questions › New question | Multiple choice or written | `edNewQuestion`, `edStartNew` |

Every button runs `editQuestion(id)`, noting where it was opened from (`ED.back`, `BACK_NAMES`) and going to
`/<course>/edit/<id>`. Opening fetches the bank's drawings once as data URLs (`bkLink`), so a copy shows the bank's own
pictures.

What a save does (`edSave`, `bkSave`):

- **A bank question**: the first save makes it yours: id `local-` and the time in base 36, `origin: "local"`, `created`,
  `derived_from: {id, hash}` (the index entry's `v`). The address is replaced with the copy's.
- **One of yours** is overwritten. Each save keeps a version, the last 10 (`BK_VERSIONS`), unless nothing changed.
- **A copy and the paper being built.** From the builder, it takes the original's place (`bdSwapQuestion`). Elsewhere,
  with the original in the paper, a window asks (`edIntoPaper`).
- **What is missing** is said in the toast, listed over the question and badged on the card. Nothing is required to
  save.

Each of yours gets an index entry like the bank's (`bkEntry`), with `meta.material`, `alternatives`, sources and
`sources_h`, and a copy's supplementary sheets.

A copy shows a small faint line in the sheet's lower corner saying it is modified from an original © Qualifications
Scotland (`isAdapted`, `ADAPTED`). A question made from scratch has none.

**A new question** (`edBlank`, edpage.js) is kept at once and opened with its first text typed in, with the course's
newest written question's `style`. Its stem holds the number slot and a text. Multiple choice has an option group per letter
(`optionKeys()`) and `marks: 1`. Written has no parts: a marks slot, `space: 150` and a marking row (`ms.q`) ruled from
a recent question's scheme (`ptModelRow`, `ED_WORDS_COL`), keeping its `ms_head` and `ms_grid`. **Add parts** makes (a)
and (b) (`PT_OPS.addParts`).

**Devices.** Desktops, laptops and tablets, in current browsers. Narrower than 720 px there is no way in: Edit, Edit a
copy, the ⋯ menu's Edit and New question are hidden (structure.css, by the app's width, so they return as it widens),
and an editor's address says editing needs a bigger screen. While open it sets `maximum-scale=1`, so iOS does not zoom into a text (`edViewport`).

## The page

```
the site's bar (none on a touch screen)
┌ way back · the question's name ─────────────────────────────────── ↶ ↷ │ Versions ⋯  saved state  Save ┐
│ Text Formula Picture Table Answer space Part ─────── Several Group Ungroup Duplicate Delete │ Snap − Fit + │
│ what is picked: Text in (a)(ii) · Size · ≡ ≡ ≡ ≡ ── Layout ▾ Duplicate Delete │ ┌ This question ▾ ──────┐
│   typing, in its place: B I U x² x₂ │ √ Ω │ Aa ≡▾ ─────── Esc ends            │ │ Part (b)(i)    − 2 +  │
└───────────────────────────────────────────────────────────────────────────────┘ │ Topic [Selecting … ▾] │
┌ the sheets ───────────────────────────────────────────────────────┐            │ Kind  [Analysis    ▾] │
│ Question text   [the stem's sheet]                                │            │ ☐ Non-routine ☐ Chall.│
│ (a) ↑ ↓ + ↳ ⋯   [(a)'s sheet]                                     │            │ More ⌄ Relationships  │
│ Marking (a)     [the header and (a)'s marking row]                │            └───────────────────────┘
│ (b) …                                                             │            ┌ Parts  8 marks ───────┐
└───────────────────────────────────────────────────────────────────┘            │ Question text         │
                                                                                 │ (a)      3 marks ↑ ↓ ⋯│
                                                                                 └───────────────────────┘
```

- **The bar** (`edPageHtml`). First row: the way back and title; a click renames (`edRename`, `meta.summary`); Undo and
  Redo, Versions, ⋯ (Show the original, Discard changes: `edMoreHtml`), the saved state (`edStatus`), Save.
  Second, the toolbar: things to add, tools for what is picked, Snap and zoom. Third, as far as the panels, what is
  picked ([below](#what-is-picked)), or the text's tools while typing. The panels come up beside it: the bar is painted
  and takes clicks everywhere but there (`--ea-top-h`, `--ea-side`). On a touch screen the site's bar is not shown
  (`setBare`), and the editor keeps a computer's sizes except handles and 16 px field text (an iPad zooms into smaller).
- **Floating at the lower right:** Marking (shows or hides each part's marking, `ed-hidems`, `.ed-floatms`) and Trim
  Answer Space (`ED.trimSp`, `ed-trimsp`, on by default).
- **The middle** holds a sheet per piece, each under its name; a click on the name picks the part. A part's name has
  its tools beside it, always shown: up, down, a part after, a sub-part, ⋯ (`ptCaption`). Each part's marking
  row is under its piece, the header over the first, unless Marking is off. A later row shows the line the scheme prints
  as the row above's bottom (`edTopRuled`). Multiple choice has its answer under the stem as buttons.
- **The panels**, one over the other. The details: the question's line, then the part worked on (or last,
  `ED.lastPart`). Under it, the parts' list, as tall as the details leave room for and never under half the column;
  past that the details' panel scrolls first (their height kept by `edSideObs`). So a long part's details never push
  the list away, and the list never scrolls with room under it.
- **Narrow screens.** Below 1250 px the panel narrows and the text's tools show only while typing, so the toolbar is one
  row on a sideways iPad. Below 1000 px the panels open from Details.

**Sheets and zoom** (`edCanvas`). Each piece is drawn by `renderPiece` with its slots filled and each marking row by
`renderScheme`, on a sheet with `ED_PAD` of paper round it. The content is 1 px per pt, scaled by a transform. Fit is
the default, at most 125 % of print (`PRINT`). Steps are 50-300 % (`ED_ZOOMS`); a gesture sets any zoom, the page
stretched as it goes and redrawn when it stops (`edZoomTo`, `edZoomAnchor`). The page stays in its pane (`.ed-desk`).
Outlines, handles and guides are in screen pixels (`.ed-over`). Sheets are built aside and swapped in, keeping the
scroll.

**Drawn again after a change** (`edCanvas`, `ED.drawn`). Only blocks whose inputs changed are remade. Each keeps a
signature of its frames, formula drawings (`edMathsDrawn`) and name; another covers what all sheets share (styles,
parts, scale). A sheet changed on screen (a drag, a resize, a text typed in: `sf.touched`) is always remade.

### What is picked

Its settings (`edPropsHtml`), the room kept whether or not something is picked, so nothing moves under a click. What it
is and where, its main settings, then Layout ▾ (`ed-layout`), Reset to the original, Duplicate, Delete. A double click
or Enter types in a text, opens a formula or goes into a group (`edOpenObj`).

| Picked | Fields |
|---|---|
| Anything | X and Y, Move by, Reset, Duplicate, Delete |
| A text | Width, Turned, Size, Lines (`lf`), Paragraphs (`ps`), Alignment |
| A picture or drawing | Width, Height, Turned, Keep its proportions |
| A group | Width, Height (scaling what it holds), Turned; an option has no Turned, and has The right answer and Swap |
| A table | Size, cells' width and height, Lines of, Walls ▾ (each side drawn or not, and its width), Merge, Split, Same widths (`tbGrids`, `tbSetGrids`) |
| A slot | A note: the paper fills it in |
| Several things | Line them up, Move by, Group, Duplicate, Delete |

A picked thing inside groups shows its path ("Table › Text").

## Picking and moving

| Action | Mouse or pen | Finger |
|---|---|---|
| Pick | Click: the whole thing at the current level | Tap, on lifting |
| Pick its part | Click again on a picked group | Tap again |
| Deepest thing | Ctrl or Cmd with a click | |
| The next thing under it | Alt with a click | |
| Several | Shift-click; a drag on the paper draws a rectangle | **Pick several** in the toolbar; a long press starts a rectangle |
| Up a level | Esc | |
| Move | Drag what is picked | The same; elsewhere it scrolls. A second finger makes it straight |
| Straight | Shift while dragging | |
| Nudge | Arrows: 0.5 pt, Shift 5 pt | The Move by pad |
| Menu | Right click | Long press |
| Zoom | Ctrl and the wheel, a pinch, or − and + | Pinch |
| Undo, redo | Ctrl+Z, Ctrl+Shift+Z or Ctrl+Y | Two fingers tapped undo, three redo |

Keys (`edKey`): Ctrl+S; Ctrl+C, X, V, D; Ctrl+G, Ctrl+Shift+G; Ctrl+A; Tab and Shift+Tab; Delete; Enter (open); Esc.

- **A picked thing's box** is what it draws (`edBoxes`). A run of words counts as its layout line box (`edRect`,
  `_low`), not the browser's, which differs by browser. A marking row's table has no box.
- **Never wholly off its page**: 8 pt stays on (`edRoom`, `ED_ON`); down it goes freely, the page growing.
- **Snapping** is on (`ed-snap`; Alt turns it off for a drag), within `ED_SNAP`, to few places (`edTargets`,
  `edSnapMove`). Across: the left edge of what moves onto where text starts after the part's letter or the question's
  number (`edAfterLabel`, the strongest), the piece's text edge, its other texts' left edges and the frame's left; a
  picture's, group's or table's middle onto the column's. Down: the first line of a text (the topmost, of several) onto
  a letter's or number's line or another text's (`edSlotBase`); what has no line, its top onto others' tops. For one
  thing, its printed place too, which wins a near tie. Never a mark, a right edge or a box's middle. Each axis snaps
  alone. Guides show what snapped. A mark moved alone snaps across only onto its column, from `ED_PULL` times as far
  (`edMarksCol`): a piece's at its right edge, one in a table's cell where the other marks in that column stand.
- **Handles** (`edHandles`): squares for a mouse, rounds on a coarse pointer. A text has its sides and a turning handle,
  a picture or group its corners and a turning handle (an option no turning handle). A turned thing has only the turning
  handle, its size set from Layout. A table and a slot have none.
- **Resizing**: a text's sides re-break its lines (`txReflow`). A picture's corners keep proportions. A group's or
  table's corners scale everything (`edScaleBody`).
- **Turning**: any angle, to 0.1°, held within `ED_TURN_HOLD` of each 15°. Shift goes by 15° and holds near 90°. Alt or
  Snap off takes away the hold. A text turns about its corner; a picture or group about its centre.
- **Into another sheet**: dragged over another sheet or its heading (another part's, or its own part's question or
  marking), a thing goes into that frame where it is let go (`edDropUnder`, `edDropInto`): in a marking row, into the
  cell under the pointer (or the nearest); in a piece, into the cell of its table under the pointer, else onto the piece.
  There it goes as a paste does: as one block at the place between the rows nearest the pointer (`edDropAt`, shown as an
  add's line while it is dragged), fitted to the room, what is under it moved down and the frame grown round it. The
  sheet it goes into is lit. Things from several cells keep their places to each other: each goes into the cell as many
  rows and columns from the one under the pointer as its own was from the one pressed, a block for each cell
  (`edCellShift`, `edDropCells`), so a marking row's whole goes into another column by column, each text as wide as it
  was. Slots and options stay in their part, and what is inside a group is taken out first: picked with what goes, they
  go back where they were.
- **Through a table** (`edSecUnder`, `edDragEnd`): within its frame, a thing let go over another cell of a table goes
  into that cell, inside it and fitted to it, lit and named as it goes (several from several cells: each to the cell
  `edCellShift` gives, as above); a piece's thing over its table's cell goes in, and
  one of a piece's table let go off every cell goes onto the piece. A marking row's stays in its cells. A piece's table's
  rows fit what they hold after (`edFitRows`).
- **Scrolling in a gesture** (`edEdgeWatch`, `edEdgeScrolled`, `edScrolled`): moving, resizing, a rectangle, a table's
  lines and bars and an answer space stay with the pointer as the page scrolls. Within `ED_EDGE` of the screen's foot, or
  under the bar at its top, the page scrolls by itself, up to `ED_EDGE_SPEED`.
- **The menu** (`edMenu`): what is under the pointer, a table's actions, Cut, Copy, Paste, Duplicate, Group, Ungroup, Go
  inside, Delete.
- **Copy and paste** work between pieces, marking rows and questions, and with other apps, by the browser's copy, cut
  and paste events (`edCopy`, `edPasteFrom`). Copy keeps the things (`ED.clip`) and writes their words to the system's
  clipboard, a formula as `$…$`, marked with its id (`edClipOut`); a paste holding that id is Copy's things, any other
  comes from elsewhere: a picture a new picture, words a new text. What is pasted goes where a thing added would
  (`edPasteAt`, `edAddAt`): under what is picked while it is in view (in its cell; under its group), else at the menu's
  point or the pointer over a sheet, else the middle of the screen. It is fitted to the room there (`edFitTo`: a text
  narrowed, or set in another kind of piece, has its lines broken again; a picture made smaller), what grew pushing
  down what is under it among the things pasted (`edFitBlock`), and what comes after moves down, beside it too
  (`edPlace`). The menu's Paste reads the system's clipboard only when Copy holds nothing.
  Answer spaces copy and paste as their own ([Answer spaces](#answer-spaces)).
  Pasted things get fresh ids. Duplicate puts a copy 8 pt down and right, at its level.
- **Group** wraps things at one level; **Ungroup** undoes it. An option stays a group.
- **A frame keeps the room under its lowest thing** (`edKeepRoom`, after every change, gesture and run of typing, beside
  `edFitRows`): whatever moves that thing (dragged, nudged, typed longer or shorter, deleted, dragged away), the frame's
  foot, and a part's own answer space under it, moves as far, up or down. A change that sets the frame's height itself
  (a paste's push-down, a row's fitting, an answer space's) is left as it set it. A mark or a letter at the foot is a
  thing there too. What lies under a thing that moved stays where it is.
- **Slots** move but are never typed, deleted or copied ([../format.md](../format.md#slot)). Picked with other things,
  Delete, Cut, Copy and Duplicate take the others and leave them.

Constants: `ED_SLOP`, `ED_DRAG`, `ED_NUDGE`, `ED_SNAP`, `ED_PULL`, `ED_LONG`, `ED_DBL`.

## Adding a text, formula, picture, table or answer space

An Add button arms; the next click or tap places the new thing, and a strip says so (Esc, Cancel or the button lets go).
A finger places on lifting.

Where it goes (`edAddAt`): into the piece under the press, at the nearest place between rows (`edRows`), never the exact
point:

- **x**: in the question, where text goes after the part's letter (`edAfterLabel`); in a marking row, its texts' edge
  (`edTextEdge`).
- **y**: under the row above, by the gap to the next or `ED_GAP`.
- **Width**: the room to the column's right edge.
- **In a marking row's table**: into the clicked or nearest cell, its row growing (`edAddInCell`).

What comes after moves down, keeping its gap (`edPlace`, `compact`). The number and a part's label stay at the start
(`edPinned`); a marks slot rides its line (`edAnchors`).

| Added | What it is |
|---|---|
| Text | "New text", typed in at once |
| Formula | The formula editor opens; Done places a text holding it |
| Picture | A PNG, JPEG or SVG, at most 240 pt wide; over 2000 px is reduced (`edPictureData`). Kept as a data URL |
| Table | Three columns by three rows, every line drawn, a text in each cell (`tbNew`, `tbFillLine`) |
| Answer space | Three ruled lines, or the part's own, picked |

## Answer spaces

A part's own space (`space`, `space_style`) and those inside a piece (`spaces`) are each drawn as printed and are things
on the page (`edspace.js`). A part's own is under the frame, the sheet made taller (`spSheet`); one inside by
`renderPiece`.

**Trim Answer Space** shows a part's own space over 98 pt trimmed to about 68 (`spPaint`, `spKeeps`): top and foot with
a torn fold between, "Answer space · 6 lines" on it. A click on the fold shows it whole (`ED.spOpen`). Spaces inside a
piece stay whole, as what is under them would move.

- **Where it is**: light stripes in a dashed outline, always, starting 8 px under its top so nothing touches the text
  over it (`.ed-sp`).
- **A click picks it** (`ED.space`): its outline, name and a grip; settings: Blank, Lines or Box, size in lines, Delete.
  Only a picked space drags.
- **Shift** adds to what is picked; a rectangle takes in spaces wholly inside (`ED.spaces`).
- **Its grip** sizes it: a ruled space by whole lines, others by half a line (`BD_SNAP`). One inside moves what is
  under its foot with it, never itself (`spShift`): at no lines its top is its foot, and it stays where it is as it
  grows again.
- **Dragged, it moves** between its piece's rows (`edRows`, `spShift`), closed up and put in before the row. Under the
  last row it is the part's own. ↑ and ↓ move a place. Over another part's question it goes among that piece's rows
  (`spPlacesFor`), its own place only where that part has none and the space has no note.
- **Copied, pasted, duplicated** (`spCopy`, `spPaste`, `spDuplicate`): Copy with only spaces picked keeps them; a paste
  puts them in at the place nearest where it goes (as things paste), in their order; Duplicate (Ctrl+D, or in its
  settings) puts a copy under it. Not in a course answered in a booklet.
- **Lines or Box** rules it as the papers do: lines every 27.37 pt from 24.87 pt under its top; a box 11.67 pt under its
  top and 24.85 over its foot; from the text edge to 19.3 pt short of the piece's width.
- **A course answered in a booklet**: a part's own is never ruled, and only a part's own is added.

The builder prints each as set; other pages close them up. Multiple choice has none.

## Text

A picked text clicked again, double-clicked, or Enter, is typed in (`txBegin`), as an editable copy of its lines
(`.ed-ce`), each line placed where drawn, so the browser's caret, selection, spelling and dictation work. The editor
makes every change: `beforeinput` edits the paragraph's atoms (`txCeBefore`), lines re-break, the copy redraws
(`txCeRender`); an input method's text is read back (`txCeReconcile`).

**Re-breaking.** A paragraph is a row of atoms with soft breaks (`txAtoms`). An edit re-breaks from the edited line and
stops where breaks meet the stored ones (`txRebreak`). A line may run `TX_OVER` past. A paragraph typed back to what it
was takes back its stored lines (`ET.startParas`). See [rendering.md](rendering.md#re-breaking-rebreakjs).

| Key | Does |
|---|---|
| Enter | A new paragraph |
| Shift+Enter | A forced break |
| Backspace at a paragraph's start | Joins it to the one before |
| ↑ and ↓ | The line above or below at the same place (`txVertical`) |
| ← and →, with Shift to select | A formula counts as one character (`txOverFormula`), and is lit when selected (`txCeMarks`) |
| Ctrl+B, I, U | Bold, italic, underline |
| Ctrl+. and Ctrl+, | Superscript and subscript |
| Ctrl+M | A formula at the caret |
| Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y | Undo and redo |
| Esc | Stop typing |
| Tab | In a cell: the next |

**The text tools** (`edTextTools`), in the third row: B, I, U, superscript, subscript, Code (computing courses), Inline
formula, Symbols, Aa (size and colour), alignment (`txAlignHtml`). No Done: a click away or Esc ends typing. Highlighted
words bring a compact bar of B, I, U, superscript, subscript and Code (`txSelBar`). A style toggled with nothing highlighted applies to what is typed next.

- **Code** sets words in sqa-code (`font: "code"`). On `font: "serif"` words it sets plain text. `font: "scheme"` is
  plain text to the editor (`txFaced`).
- **Typing aids**, always on: "." between digits becomes "·" where the question prints points so; "^" starts a superscript and "_" a
  subscript until a space (twice gives the character); "-" in a superscript run is "−"; "3x10^" becomes "3 × 10" with a power to
  come. Ctrl+Z undoes an aid.
- **Symbols** (`TX_SYMBOLS`): signs and units; reaction arrows, as text; step numbers ① to ⑳.
- **Size and colour**: size, scale (`sx`, `sy`), colour, `hang` (`txSetChar`, `txCharPop`). A value as the text's own is
  no setting.
- **Copy and paste in a text** (`txRich`, `txPaste`): Copy's words paste as copied, styles and formulas kept; words from
  elsewhere come in the style at the caret, a paragraph a line, a `$…$` a formula (`txParse`; "$5 and $6" stays words).

**The hidden settings stay.** A typed character takes the style before the caret, carried by each atom (`TX_STYLE`). A
paragraph's tracking and `kern: 0` stay through any edit. A sign's variant is one character with its sign (`txChars`).
The text typed in is drawn as the page draws it.

**Growth.** A text typed longer makes its frame taller and shorter again as far as its stored height (`frameHeight`).
Nothing else moves. In a cell it moves what is under its foot in the cell, and its row fits (`txGrowCell`).

**An empty text** is removed when typing ends, except an option's and a piece's only text (`txKeepEmpty`,
`edEmptyHints`).

## Formulas

A formula is one chip in its line. A click, Ctrl+M, or Formula opens the editor (`txFormula`). On a side with no words
beside it on its line, its edge, 4 pt into it and 5 past it, puts the caret there instead (`txCeEdge`, `txOnFormulaEdge`),
a zero-width character holding the caret (`txCeGuard`), as Firefox draws none beside a formula otherwise.

The editor:

- **MathLive**: typed as it looks, with keys in three tabs (`TX_PAL`, `ed-fxtab`) and its keyboard on touch.
- **Prints as**: drawn by MathJax, tuned as the converter's, in its document's style (`edTypeset`), 100 ms after each
  change.
- **LaTeX**, folded: its source, in step.
- **This formula**, folded: its settings.
- **Remove**, **Cancel** (Esc), **Done** (Enter).

**Where it stands** (`txFxPlace`). With a mouse clear of the formula, never past the screen's foot, scrolling inside if
taller. On touch it fills the room from the bar to the keyboard.

**A new one's size** (`txFxShare`). Its text's size times the median share the question's other formulas in its
document have over theirs, or 12/11 where it has none. That is MathType's 12 pt maths in 11 pt text, as the papers
print it. The share is 1.09 in the papers and 1.07-1.10 at the median in the schemes. It is stored on the run, so it
scales with its text.

**Live.** Each change that compiles goes in at once (`txFxApply`); a session is one undo step (`txFxEnd`). Done, a click
outside and leaving keep it; Cancel puts it back. Done with a gap or mistake says so and stays.

MathJax and MathLive load on first use (`edMathJax`, `edMathLive`). TeX extensions load in dependency order
(`edLoadInOrder`), since a browser loader could run one before what it needs. Formulas typeset one at a time, as
settings are MathJax-wide (`edTypesetting`).

MathLive gives back the LaTeX of what is unchanged (`FX.shown`). "½" and `\prescript` go in and out converted (`fxInto`,
`fxOutOf`).

**Its own settings** ([../format.md](../format.md#text)). Picking a sign or digit, or the caret by one, shows its
controls (`txFxOwn`):

| Picked | Control | Setting | Step and range | Standard |
|---|---|---|---|---|
| A relation | Space around = | `rel` | 0.05 em, 0 to 1 | the style's thick space |
| An arrow | Arrow length | `arrow` | 0.1 em, 0.5 to 4 | the glyph's own |
| A binary operator | Space around + | `bin` | 0.05 em, 0 to 1 | the style's medium space |
| A digit | Numbers: Smaller or Full size | `num` | | Smaller |

**This formula** (`txFxAll`):

| Control | Setting | Step and range | Standard |
|---|---|---|---|
| Set as: The paper or The scheme | `eq` | | the paper's |
| Scripts | `ss` | 0.02, 0.4 to 1 | `script` |
| Scripts on scripts | `ss2` | 0.02, 0.16 to 1 | `ss`² |
| Fractions | `fs` | 0.02, 0.4 to 1 | `ss` |
| Height | `sy` | 0.05, 0.5 to 2 | 1 |
| Digits: House or Serif | `digits` | | house |
| Upright letters: Serif or House | `letters` | | serif |

A value back at the style's is not stored. A new formula in a marking row takes `eq: 1` where there are two styles.
Settings are listed in `FX_SETTINGS`.

## Tables and options

**A marking row is a box, not a table.** Its table draws its lines but is no thing to pick: what its cells hold is at
the row's level (`edBoxes`). Its height follows what it holds: its least height, or what its cells need plus a margin
(`edFitRows`, `ED_CELL_FOOT`, `edRowSpace`), so an unchanged row keeps its printed height. Where what it holds ends
higher than it did, it is what its cells need plus the margin, below its least; emptied, no taller than a new row. It is
never under a line's height, a text's line with a cell's room over and under it (`edLineRow`), unless printed so.

**A marking row's sections.** The mathematics courses' schemes print Notes and Commonly observed responses under a
part's main row: full-width rows of its table, each headed by its name and running to the next heading or the table's
foot (the family's `sections`, `ptSections`). Older headings count as the same section (`head`: Higher's 2013
"Regularly occurring responses", Advanced Higher's singular "Commonly observed response" and "Note"). Higher Mathematics prints the heading as a shaded row of its own; the
others print it over what the section holds, in one cell, or on the frame over that row. A row without one has a dashed
line per section on the marking's paper under its rows, stacked in the order they go in (`ptSectionLines`, drawn by
`edSchemeSheet`). A click copies the heading as the course prints it now (`now`), from this question's
scheme, else the course's newest (`ptSectionModel`): an older heading folded away comes back in today's name. It puts the rows in, Notes before the responses, with the lines and
height its model prints, and starts the typing in a text where the model's content starts (`ptPutSection`). A section
left empty stays under its heading, as one printed with only its heading does, so the other can go in beside it. Its
heading deleted, or typed away, with nothing else left in it, it folds away (`ptHeadedSections`, `ptFoldSections`), and
its line comes back. The rows' least heights are kept for each count of rows
(`edRowKey`), each row's by the first thing in it (`edRowsFollow`), so Undo and Redo find each row as it was, a row
moved too.

**A marking row's cells.** Its table is no thing of its own, but any of its cells is picked by a double click in it where
nothing but empty texts is (`ptCellAt`, `ED.cellSel`), outlined and named as a dragged thing's cell is (`ptCellMark`).
A click on it again, Enter or the panel's Type in it types in it (`ptTypeInCell`). ↑ and ↓ move its row past the next,
under the main row, what is on the frame over the two rows going with them; ← and → swap what it holds with the cell
beside it (`ptMoveCell`). Delete takes it out: the cell beside it widened over its place, or, alone in its row, the
row (`ptDeleteCell`, `ptTakeRows`). The main row's cells are typed in only. A cell is never taken out but so: emptied,
it stays, at most a new row's height. Printed rows are found by
table id (`edPrinted`). A row resized takes what else its frame holds below it (`edFollowRows`). A thing dragged joins
the cell under the pointer (`edSecLight`, `edSecName`). A table in a question's piece is a table, as below.

| Action | How |
|---|---|
| Draw or take away a line | Tap or click it |
| Resize columns or rows | Drag a line (`tbResize`) |
| Pick a column or row | Its bar; a click on a picked bar opens its menu |
| Move a column or row | Drag its bar; not one a merged cell crosses (`tbMovable`) |
| Add at the end | The plus strips |
| Move the table | The grip |
| Pick cells | Click again; a drag or Shift-click for several |
| Type in a cell | Click the picked cell, or Enter |
| Next cell | Tab, Shift+Tab |
| Empty cells | Delete |
| Merge, split, lines | The panel or menu |

A deleted row's line between its neighbours stays drawn if either had one (`tbDelete`); an inserted one copies its
neighbour (`tbInsert`). One row and column stay.

**Options:**

- **The right answer**: a button per letter under the question, or on a picked option.
- **Reordering** swaps what two options hold (`optSwap`): letters stay, the right answer goes with its contents.
- **A "which row" table** (`rowkeys`): a row moved keeps its letters in place (`tbMoveRow`).

## Parts

**The parts' panel** (`ptSideHtml`) lists Question text, then a row a part, whole name, marks, the part worked on
filled with the accent. The rows of the parts on the screen are in a band of it as the page scrolls, and the list
scrolls to keep them in sight (`ptSeen`): a part whose text or marking row is on the screen, not just the paper round it. A move a row cannot make has no button, its place kept. A click picks it. Add a part is its last row. A click on a part's bare paper makes it the part worked on
(`ptPartAt`).

- **A row's tools**: move up, down and ⋯ (a part after, a sub-part, in or out a level, Duplicate, Delete, each saying
  what it makes). A right click opens the same. A part's bar on the page has them too, with a part after and a
  sub-part (`ptCaption`).
- **Keys on a row**: Alt+↑↓ move, Alt+←→ change level, Enter picks.
- **Part** in the toolbar shows every place a part can go, naming its label and what it pushes on. A click puts it
  there, typed in at once.

**The rules every change follows** (`ptApply`), one undo step each (`ptOp`):

- **Three levels at most** (`PT_MAX`). One level deeper than the part above at most; refusals are toasted.
- **Labels from the tree.** Every part is lettered from its place, each level as the question letters it (`ptLabels`,
  `partNamer`), else a, i, A. Pieces and rows go with their part. `depends_on` and `alternatives` follow.
- **Only the parts' frames are written.** The stem, a source and a whole question's row stay. A part in another's frame
  (`same`) points at it by its new key.
- **A part moved to another level** takes that level's indent (`ptGrid`, from the question, else the house grid: 48.6,
  78.6, 99.6 pt).
- **Labels placed again.** On the piece's first line; a lead-in with no piece on the first piece under it. In marking
  rows, in their level's cell. Unchanged labels keep their place.
- **A marked part getting its first sub-part is split** (`ptSplit`): its content becomes the (i), it a lead-in. A
  lead-in left with nothing goes.
- **A new part** has a piece, a marking row (`ptNewRow`), `space: 150` and 0 marks, shown, as one of the things to
  finish.
- **A lead-in's text.** A dashed "Text for (a)" line makes its piece (`ptAddLead`); left empty it folds (`ptFoldLead`).
- **A question of no parts** is its text alone, with its own marks, row, space and details. Deleting its last part makes
  one, as does **Make it the question itself** (`PT_OPS.whole`, `ptToWhole`), offered for a part alone in its ⋯, in its heading
  ("A single part does not need a letter"), and on the toast of a change that leaves one part. A part added takes them over (`ptToParts`).
- **The question's text is optional where it has parts.** Left empty it folds (`ptFoldStem`), its number going on the
  first part's line, there through moves and deletes (`ptApply`); a dashed line adds it again (`ptAddStem`). Save
  folds only a text changed since opening.

After any change rows slide, the part flashes, and changed labels say what they were (`ptSettle`).

A part merged into another's frame is edited under its first part.

## The question's details

The panel's top line says marks, unit and what is left (`dtTopHtml`). It, or Question text in Parts, opens a window
(`dtWindow`):

- **The question**: section, marks, unit; Reset the whole question; multiple choice's answer; what is missing, each a
  click from its part.
- **Every part** in a table: marks, topic, kind, non-routine, challenging, and ⌄ for skills, relationships and parts it
  uses. A label the course lacks (`unlabelled`) has no column.

A part picked shows its details in the panel: its name with its marks, − n + (the number alone); topic; kind;
Non-routine and Challenging, two ticks on a line (unticked Non-routine is routine). Under More, folded (`ed-dtmore`) and
naming those set: skills, relationships, the parts it uses and what a paper prints when they are left out (`given`,
`dtGivens`, `givenFrame`). Skills and relationships show as tags with a menu (`dtSkillsPop`, `dtRelsPop`).

**Derived labels** (`dtDerive`): marks the marked parts' sum; topics their topics and skills; unit the content unit with
most marks; kind the kind with most; relationships all; routine when every part is; challenging when any is. A part's
marks set its row's max mark (`dtSetMarks`).

**Marks where they print** (`dtMarksAt`): a click on printed marks opens − n + over them; one undo step.

**What is missing** (`dtWarnings`): no right answer; a marked part with no marks, or whose row holds nothing to read.

## Original and versions

- **Show original** draws the bank's question until pressed again; nothing can change meanwhile.
- **Versions** lists Now, saved versions and the bank's. Each can be shown (`edShowVersion`) or gone back to
  (`edGoBackTo`), a change like any other.
- **The bank's question changed** (`bkBankChanged`): a note says so. Nothing is merged.

## Undo, drafts and saving

- **Undo** keeps snapshots of what a save keeps (`bkSnapOf`). Each change is one step (`edChange`); a gesture one at its
  end (`edBegin`, `edCommit`). A change that throws leaves the copy as it was. Same-key changes within 1.2 s join;
  typing within 1.5 s (`txEdit`). 200 steps. An undo or redo off the screen scrolls to what it changed (`edShowChange`).
  While typing, Ctrl+Z and Ctrl+Y work with the focus off the text. A text an undo left empty goes when typing ends, and
  its words can still be redone (`keepRedo`).
- **Drafts.** Written 500 ms after each change (`edDraftSoon`) and on leaving (`edDraftFlush`, `pagehide`, through
  `bkLeave`), keyed by course and id (`bkQuestionKey`), pictures as data URLs (`bkPortable`). Opening again restores
  it, with Discard.
- **The saved state**: "No changes yet", "Unsaved", "Saving…", "Saved". Leaving unsaved asks (`beforeunload`). A Save
  asks to keep storage (`bkKeep`).
- **The way back** leaves as any link does: unsaved work stays a draft.
- **Discard changes** asks, then drops changes and draft. An unchanged new question is not kept.
- **A toast's Undo** takes back its step while last (`edUndoThis`).
- **Save** ends typing, writes (`bkSave`) and drops the draft. A failure says "Not saved" and keeps both.
- **Formulas kept with it** (`bkMathsOf`, `bkFormulaKeys`): each drawing the question or its versions need, in `maths`.
  One with none is typeset when opened (`edTypesetMissing`), a marked box meanwhile (`mathsStandIn`). A changed formula
  loses `_ph`.
- **A formula at another size**: its nearest drawing, scaled (`edEnsureMaths`, `edAddMaths`), else typeset. A text's
  Size scales what its runs carry (`edSetTextSize`).

## How it keeps the format's rules

- **Opening changes nothing.** It draws with the same core, from the same objects.
- **Lines are data.** No line breaks except from the one edited; resizing re-breaks all (`txReflow`), forced breaks
  staying.
- **Nothing re-flows across objects.** A text that grows pushes nothing at its level; only adding moves what follows
  (`compact`). In a cell, what is under it moves and its row fits.
- **The paper's chrome stays slots.**
- **Hidden settings stay.**
- **Ids.** New objects take the next free `oN` (`edMaxId`).
- **Your questions keep their own pictures and glyphs** (`bkPortable`), so a copy stays as it is.

## The code

| File | What it holds |
|---|---|
| `site/js/editor.js` | State (`ED`), opening, sheets, picking, overlay, snapping, pointer and touch, resizing, keys, actions, adding, the panel, zoom, undo |
| `site/js/edtext.js` | Typing (`ET`), aids, the editable copy, text tools, the formula editor (`FX`) |
| `site/js/edmaths.js` | Loading MathJax and MathLive; `edTypeset`, `edTypesetRuns` |
| `site/js/edtables.js` | Tables and options |
| `site/js/edparts.js` | Parts: tree, rules, list, places, animation |
| `site/js/edspace.js` | Answer spaces |
| `site/js/eddetails.js` | Details (`DT`), `dtDerive`; `dtWarnings` is in bank.js |
| `site/js/edpage.js` | The page, the way in, saving, drafts, versions |
| `site/js/bank.js` | Your questions in IndexedDB (`BK`) ([../format.md](../format.md#what-the-browser-keeps-the-bank-format)) |
| `site/css/editor.css` | Classes `ed-`, `ea-`, `dt-` |

The scripts are plain scripts in the shared scope, bundled as `edit.js` (`EDITOR` in build.py) and loaded on first open
(`loadEditor`, `loadPart`). They use the core through `CORE` and the pages' helpers. localStorage: `ed-snap`, `ed-parts`,
`ed-layout`, `ed-fxtab`, `ed-hidems`, `ed-trimsp`.

## Tests

| Command | What it runs |
|---|---|
| `npm test` | Every test, the editor's among them |
| `node tests/run.mjs editor` | The editor's alone: `editor-picking`, `-adding`, `-text`, `-formulas`, `-tables`, `-parts`, `-saving`, `-marking` (`node tests/run.mjs editor-tables` one of them) |

It fails on any failed check, page error or console error. Both need a build; they serve their own copy
([overview.md](overview.md#tests)).

## Decisions

- **The page**: an app bar over one toolbar, a third row for what is picked; each part's block; at the right the
  part's details and, under them, the parts. Turned down: cards per part, a Question/Marking switch per part, floating text tools, word-processor
  menus, the parts as a sidebar.
- **Picking**: the whole thing first, then a click again for its part; snapping on; Pick several for touch. Turned down:
  levels by double click, deepest first, gestures alone.
- **Typing**: the browser's own caret, not a drawn one; formulas in MathLive so users need not know LaTeX; the typing
  aids.
- **Tables and options**: bars round the table, plus strips, moved by bars; options reordered by swapping contents.
- **Adding**: click where it goes, snapped to a place between rows.
- **Parts**: a panel of their own under the details, ↑ ↓ ⋯ always in view (before, a list under Parts ▾ in the bar);
  Part shows every place on the page.
- **Details**: the panel's top line opening a window with every part's table; a part's in the panel.
- **Saving is explicit**, with drafts.
- **Every per-item setting the converter stores must be changeable here**, so the bank stays editable by people. Before
  adding one to the converter, decide how the editor shows it; if too hard, leave it out. A choice written into the
  LaTeX is changed with the LaTeX.
- **Text fine-tuning is hidden data**, the exception: tracking and `kern: 0` have no control and are kept. Controls
  follow InDesign's, minimally. No tracking, kerning or word-spacing controls, no copyfit and no overflow warning: an
  edited text only wraps within its box.

## Known problems and gaps

- **Not built**: drawing shapes, editing a drawing's paths, Edit on
  Practice's views, and a way to save a bank question's fixes into the course's content.
- **Untried**: tapping a table's lines on a real tablet.
