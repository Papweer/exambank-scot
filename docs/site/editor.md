# The question editor

The editor is the website's page `/<course>/edit/<id>`. It changes a question as the paper prints it: the pieces are
drawn by the rendering core at print scale, each part's marking row under its piece, and what is picked is moved,
typed in or changed in place. A bank question is edited as a copy kept in the browser; one of yours is edited in
place. This file covers the way in and what a save does, the page, picking and moving, adding, text, formulas, tables
and options, parts, details, originals and versions, undo and drafts, how the format's rules are kept, the code, the
tests, the standing decisions and the known problems. The format it edits is [../format.md](../format.md); the
drawing is [rendering.md](rendering.md).

Contents:

- [The way in, and what a save does](#the-way-in-and-what-a-save-does)
- [The page](#the-page)
- [Picking and moving](#picking-and-moving)
- [Adding a text, formula, picture or table](#adding-a-text-formula-picture-or-table)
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
| A question's page, and the question opened over Browse's results | "Edit a copy" on a bank question; "Edit your copy" and "Edit another copy" when you have a copy; "Edit" on one of yours | `editBtns` (browse.js) |
| The paper builder, each question's tools | "Edit a copy", or "Edit" on one of yours | builder.js |
| My questions (My library) | "Edit" on each card and in its menu | library.js |
| My questions › New question | Multiple choice or written | `edNewQuestion`, `edStartNew` (edpage.js) |

Every button runs `editQuestion(id)` (edpage.js), which notes where the editor was opened from (`ED.back`, named from
`BACK_NAMES`: "Browse", "Paper builder", "My questions" and so on) and goes to `/<course>/edit/<id>`. The way back names
that page. A reload of an edit address opens the editor again, its way back the question's page (a bank question) or
My questions (yours).

What opening does (`renderEdit`, `edOpen`):

- **The bank's drawings.** The bank question's drawings are fetched once as data URLs (`bkLink`, bank.js), so a copy
  and its draft show the bank's own pictures, not new ones.

What a save does (`edSave`, `bkSave`):

- **A bank question**: the first save makes it yours. It gets the id `local-` and the time in base 36, `origin:
  "local"`, `created`, and `derived_from: {id, hash}`, the bank question's id and its index entry's version `v` (the
  hash `site/build.py` gives each question file). The address is replaced with the copy's (`history.replaceState`), so
  a reload opens the copy.
- **One of yours** is overwritten in place. Each save keeps a version, the last 10 (`BK_VERSIONS`), unless nothing
  changed since the last one.
- **A copy and the paper being built.** Opened from the builder, the copy takes the original's place in the paper with
  its parts, answer space and page breaks (`bdSwapQuestion`). Opened elsewhere while the paper being built has the
  original, a window asks whether to swap it in (`edIntoPaper`).
- **What is missing** is said in the save's toast ("with 2 things to finish"), listed over the question and badged on
  the card in My questions ([details](#the-questions-details)). Nothing is required to save.

Each of yours is given an index entry like the bank's (`bkEntry`), with what its pages need: its
material's use (`meta.material`), its either/or (`alternatives`, its marks one alternative's: `dtDerive` through
`partsMarks`), its sources and their height together (`sources_h`, as the build stacks short ones), and a copy's
supplementary sheets, those of the bank question it was copied from (`derived_from`), its paper's.

A copy is no longer the original: wherever it is drawn, a small faint line in the sheet's lower corner says it is
modified from an original © Qualifications Scotland (`isAdapted`, `ADAPTED`, ui.js). A built paper lists such
questions at its end instead ([pages.md](pages.md)). A question made from scratch has no line.

**A new question** (`bkNew`, bank.js) is kept at once and opened with its first text typed in. It takes the course's
newest written question's `style` (and `ms_style`, for a written one). Its stem holds the number slot and a text. A
multiple-choice question has an option group for each of the course's letters (`optionKeys()`), each its letter slot
and an empty text, and `marks: 1`. A written one has no parts: its stem gains a marks slot, and `space: 150` and its marking row
(`ms.q`) are its own. The row is ruled from one row of a recent question's scheme, the one printing most of the number, a label and the
marks (`ptModelRow`), as a course's tables differ from row to row: its number and marks where that row has them, an empty text in each
column of words (`ED_WORDS_COL`). It keeps that scheme's header (`ms_head`), and where the rows print their number and labels (`ms_grid`)
for the parts it may get. **Add parts**, the dashed line under it and
the parts' list's last row, makes (a) and (b) at a click (`PT_OPS.addParts`), its marking going to (a): one part alone would
be no parts.

**Devices.** Desktops, laptops and tablets, in current Chrome, Edge, Firefox and Safari. Where the site is narrower
than 720 px (`state.mode === "phone"`, nav.js `MODES`), the page says editing needs a bigger screen; phones view and
practise only. While the editor is open the page
sets `maximum-scale=1` on its viewport, so iOS does not zoom into a text being typed in (`edViewport`).

## The page

Laid out by the maintainer round by round in a lab of the real editor, 2026-11-04 ([Decisions](#decisions)).

```
the site's bar (none on a touch screen)
┌ way back · the question's name ──────────────── Parts ▾ │ ↶ ↷ │ Versions ⋯  saved state  Save ┐
│ Text Formula Picture Table Answer space Part ─────── Several Group Ungroup Duplicate Delete │ Snap − Fit + │
│ what is picked: Text in (a)(ii) · Size · ≡ ≡ ≡ ≡ ──────────────────── Layout ▾ Duplicate Delete │
│   typing, in its place: B I U x² x₂ │ √ Inline formula Ω Symbols │ Aa ≡▾  an aid's word ── Esc ends│
└────────────────────────────────────────────────────────────────────────────────────────────────────┘
┌ the sheets ─────────────────────────────────────────────┐ ┌ This question: 8 marks · unit ▾ ┐
│ Question text   [the stem's sheet]                       │ │ Part (b)(i)                      │
│ (a)             [(a)'s sheet]                            │ │ Marks        − 2 marks +         │
│ Marking (a)     [the header and (a)'s marking row]       │ │ Topic                            │
│ (b) …                                                    │ │ [Selecting and presenting …   ▾] │
└──────────────────────────────────────────────────────────┘ └──────────────────────────────────┘
```

- **The bar** (`edPageHtml`, edpage.js). Its first row: the way back and the title ("… · a copy" for a bank question;
  the question's name where it has one). A click on the title renames the question (`edRename`: Enter or a click away
  keeps the name, Esc not, an empty one gives its name as made); the name is the question's `meta.summary`, an edit like
  any, undone and saved with it (the maintainer, 2026-11-05);
  at the right Parts ▾ (the parts' list: [Parts](#parts)), Undo and Redo (while a text is typed in, the text's own in
  their place), Versions, ⋯ (Show the original, not on a question made from scratch; Discard changes, only with some:
  `edMoreHtml`), the saved state (`edStatus`) and Save. The second, the toolbar: the things to add, by name, each icon
  with a plus on its corner; at the right the tools for what is picked (Pick several, Group, Ungroup, Duplicate,
  Delete, as icons), out of the way while typing; Snap and the zoom. While a text is typed in, the third row holds the
  text's tools in place of what is picked, a typing aid's word beside them ("Raised (a space ends it…)") and "A click
  away or Esc ends typing" at its right (the maintainer, 2026-11-05: not the toolbar). Marking (the marking under each
  part shown or hidden, kept as `ed-hidems`) is a floating button at the page's lower right corner, held above the
  window's foot as the page scrolls (`.ed-floatms`; the maintainer, 2026-11-05); while a part is placed it shows the
  marking hidden, as it is then, and waits (the maintainer). Right of it, Trim Answer Space (its hover text; jagged lines,
  the icon alone, struck through when off as Marking's eye: the maintainer, 2026-11-06; `ED.trimSp`, kept as
  `ed-trimsp`, on by default; none in a multiple-choice question) shows long answer spaces trimmed
  ([Answer spaces](#answer-spaces)). On a touch screen the editor is drawn at a computer's sizes (controls 30 px, the
  tools as icons, the Parts rows a computer's: the lab's round 12, A, the maintainer, 2026-11-04, in place of 40 px
  controls and names under the icons), keeping only what a finger needs: the handles on the page and the fields' 16 px
  text (an iPad zooms into smaller). A third row holds the
  picked thing's settings ([What is picked](#what-is-picked)). On a touch screen the site's bar is not
  shown over the editor (`setBare`, nav.js: the maintainer, 2026-11-03): the way back is the editor's
  own, and a tablet gets back the height the bar took. The bar sticks a pixel under the site's bar's border
  (`--under-nav`, structure.css), so no seam opens between them as Firefox scrolls (the maintainer, 2026-11-04).
- **The middle** holds a sheet per piece in order, each under its name: "Question text" (the stem), "(a)", and "(a) ›"
  before a piece that prints a lead-in's label too. A click on the name picks the part. Each part's marking row is
  under its piece, the scheme's header over the first one, unless Marking is off; while Part's places are shown the
  marking is out of the way (`edCanvas`: the maintainer, 2026-11-04). A later row shows the line along its top that the
  scheme prints as the row above's bottom (`edTopRuled`: drawn on its table, never kept); a multiple-choice question has
  its answer under the stem as buttons. Rows of parts with no piece of their own come last. The part worked on is
  outlined.
- **The panel** at the right: the question's line at its top ([details](#the-questions-details)), then the details of
  the part worked on, and nothing else: the part picked by its name or its row, or the part of what is picked; with
  nothing picked, the part last picked or typed in (`ED.lastPart`), and before any a word on what to do.
  A field a line, its name at the left and its control at the right; the topic's long names under its name at the
  panel's whole width; Routine and Non-routine name themselves.
- **Narrow screens.** Below 1250 px of the app's width the panel is narrower, the bars' buttons closer, and the text's
  tools show only while typing, in the room the tools for picked things leave then, so the toolbar is one row on an
  iPad held sideways (1180 px); below 1000 px the panel opens over the page from Details (container queries in
  `editor.css`).

**Sheets and zoom** (`edCanvas`). Each piece is drawn by `renderPiece` with its slots filled (`fillSlots`, ui.js) and each
marking row by `renderScheme` ([rendering.md](rendering.md)), on a sheet with 16 pt of paper round it (`ED_PAD`). The
content is at 1 px per pt, scaled by a CSS transform. "Fit" is the default: the widest sheet fitted to the space, at
most 125 % of the printed size (`PRINT`, 4/3 px per pt, is 100 %). The zoom steps are 50 % to 300 % of the printed size
(`ED_ZOOMS`); a gesture sets any zoom between them, as the site's other pages zoom (zoom.js; the maintainer,
2026-11-05): Ctrl and the wheel or a trackpad's pinch over the page (Safari's gesture events on a Mac), two fingers on a
touch screen. The page is stretched as it goes (a transform about the point under it) and drawn again at its new size
once it stops (`edZoomTo`), the place under that point (in the sheet under it: `edZoomAnchor`) put back under it; the
toolbar's − and + zoom about the middle of the page in view. The page stays in its pane, the lighter ground: what is
wider (zoomed in, a picture past the paper) scrolls across in it, from its left, and nothing is drawn over the bars,
the panel or the page's foot (`.ed-desk`, the maintainer). The outlines, handles and guides are drawn over the sheets in screen
pixels (`.ed-over`), so they keep their size at any zoom. The sheets are built aside and swapped in at once, so the page
keeps its scroll.

**Drawn again after a change** (`edCanvas`, `ED.drawn`). Only the blocks whose inputs changed are made again. Each block
(a piece's sheet, a marking block's, the answer card, Part's places) keeps a signature of what it is drawn from: its
frames, the drawings of their formulas (`edMathsDrawn`, so a formula typeset later draws its sheet again) and its name.
One more signature covers what every sheet is drawn from: the styles, the parts, the scale, the note and the marks'
steps. If that one changed, or the blocks are not the same ones in the same order, everything is drawn again. A sheet
changed on the screen as it was is always made again: a drag moves its things, a resize draws it as it goes, and a text
typed in holds its editable copy (`sf.touched`). A panel whose HTML is unchanged is left as it is. An arrow nudge on a
17-sheet question takes about 20 ms instead of 70-100 ms. The "Type here" hints measure a sheet's boxes only where it
has an empty text.

### What is picked

Its settings, the bars' third row (`edPropsHtml`, the panel `props`), its room kept whether or not something is picked,
so the page under the bars never moves as something is picked and a click again, a Shift-click or a drag lands where
it was aimed (empty, it says what it is for; while typing, how typing ends). What it is and where
("Text in (a)(ii)"), what it is and says (a text's size, its alignment as four icons); at the row's right
Layout ▾, a dropdown of where it stands, its size and its spacing (kept open or folded as last left: `ed-layout`), then
Reset to the original (where it differs from the bank's), Duplicate and Delete. Nothing there opens what is picked: a
double click or tap, or Enter, types in a text, opens a formula or goes into a group (`edOpenObj`), as the page's menu's
Go inside does.

| Picked | Fields |
|---|---|
| Anything | X and Y (pt), Move by (arrows, 0.5 or 5 pt), Reset to the original (where it differs from the bank's), Duplicate, Delete |
| A text | Width, Turned (°), Size, Lines (`lf`, ×), Paragraphs (`ps`, pt), Alignment (left, centre, right, justify) |
| A picture or drawing | Width, Height, Keep its proportions |
| A group (a figure, an option) | Width, Height (scaling what it holds); an option also The right answer and Swap what it holds with |
| A table | Its size, the picked cells' width and height, Lines of (all, outside, inside, none), the picked cells' Walls ▾ (a menu, open while they are changed, so the four do not stack in the bars' row: top, bottom, left, right, each drawn or not, and its thickness in pt, a rule's own `width` where it differs from the table's `stroke`), Merge, Split, Same widths. Every edit keeps each rule's width (`tbGrids`, `tbSetGrids`). |
| A slot | A note: the paper fills it in; it moves, it is not typed |
| Several things | Line them up (left, centre, right, top, middle, bottom), Move by, Group, Duplicate, Delete |

A picked thing inside groups shows its path over the fields ("Table › Text"), each step a way back up.

## Picking and moving

| Action | Mouse or pen | Finger |
|---|---|---|
| Pick | Click: the whole thing at the current level (a figure, an option, a table). Picks on press. | Tap, on lifting (a press may become a scroll). |
| Pick its part | Click again on a picked group: its part under the pointer. While a group is picked, the part a click would pick is outlined. | Tap again. |
| Deepest thing | Ctrl or Cmd with a click (a figure's drawing stands for the figure, an option's letter for the option) | |
| The next thing under it | Alt with a click | |
| Several | Shift-click adds or takes away (one level only); a drag on the paper draws a rectangle (what it holds wholly is picked) | **Pick several** in the toolbar: each tap adds or takes away; a strip says how many, with Done. A long press on the paper starts a rectangle. |
| Up a level | Esc | |
| Move | Drag what is picked | Drag what is picked; a drag elsewhere scrolls. A second finger held makes the drag straight. |
| Straight | Shift while dragging | |
| Nudge | Arrow keys: 0.5 pt, Shift 5 pt; a run of presses is one undo step | The panel's Move by pad |
| Menu | Right click | Long press (500 ms) |
| Zoom | Ctrl and the wheel, a trackpad's pinch, or − and + | Pinch |
| Undo, redo | Ctrl+Z, Ctrl+Shift+Z or Ctrl+Y | Two fingers tapped undo, three redo |

Keys on the page (`edKey`, in the capture phase): Ctrl+S save, Ctrl+C, X, V and D (copy, cut, paste, duplicate),
Ctrl+G and Ctrl+Shift+G (group, ungroup), Ctrl+A (everything at the level), Tab and Shift+Tab (the next or previous
thing at the level, while something is picked; with nothing picked, Tab leaves the page for the bars), Delete or Backspace, Enter (open what is picked: type in a text, open a formula, go into a group,
type in a table's cell), Esc (let go of a popover, the thing being added or Pick several, else up a level).

- **A picked thing's box** is what it draws (`edBoxes`), but a text's reaches its last line as laid out, so empty lines
  at its end, which draw nothing, are inside it, as while it is typed in. A run of words counts as its line box in the
  layout model, the font's ascent and descent about its baseline (`edRect`, the run's `_low` from piece.js), not the
  browser's box of it: Chromium puts that 1.3 pt lower at 11 pt, so things added under a text or a mark, and snaps to
  them, came lower there than in Firefox. A marking row's table has no box: what it holds is picked at the row's level
  ([Tables and options](#tables-and-options)).
- **Never wholly off its page**: a drag or a nudge may take what is picked partly past its page's top, left or right
  edge, but 8 pt of it (all of it, where it is smaller) stays on the page (`edRoom`, `ED_ON`); down it goes as far as
  it likes, the page growing (the maintainer, 2026-11-05, in place of no higher than its frame's top). A picked table's
  lines and bars go with it as it is dragged, as its outline does.
- **Snapping** is on by default (Snap in the toolbar, kept as `ed-snap`; Alt turns it off for one drag). A moving box
  snaps within 8 px (`ED_SNAP`) to the other things at its level (their edges, centres and a text's or a mark's
  baseline; a part's letter and the question's number give only their line, `edSlotBase`, and the place after them; a
  text's line onto a line in reach before any edge), to the
  piece's column (the number edge, the text edge, the right edge, and where text goes after the part's letter:
  `edAfterLabel`, its label's right edge and the gap the question's parts leave after theirs; the maintainer,
  2026-11-05) and, for one thing, to where the paper printed it.
  Each axis snaps by itself, so a thing moved straight down stays in line with its printed place, and the printed
  place wins a near tie. Guides show what snapped; "As printed" shows when both axes are on the printed place.
- **Handles** (`edHandles`): small squares for a mouse, larger rounds on a coarse pointer (a small thing on a touch
  screen gets one corner). A text has its two sides and a turning handle; a turned text only the turning handle. A
  text's sides are thin bars on its outline, as the corners are, their targets reaching outward from the outline only
  (26 px wide on a touch screen), so every point of a short text is the text's. A table and a slot have none.
- **Resizing**: a text's sides change its width and its lines are broken again to it (`txReflow`). A picture's corners
  keep its proportions while "Keep its proportions" is on (Shift the other way). A group's or a table's corners scale
  everything in it, positions, sizes and text sizes, proportions kept (`edScaleBody`). The size shows by the outline.
- **Turning**: in 15° steps, held at a multiple of 90° within 8°; Alt turns freely.
- **The menu** (`edMenu`): what is under the pointer (when more than one thing is), then a table's row and column
  actions, then Cut, Copy, Paste, Duplicate, Group, Ungroup, Go inside, Delete.
- **Copy and paste** work between pieces, marking rows and questions (`ED.clip`, in memory). A paste into the frame
  it was copied from lands 8 pt down and right; into another, at the copied place. Pasted things get fresh ids.
- **Group** wraps the picked things (two or more at one level) in a group the size of their boxes. **Ungroup** puts a
  group's children back at its level. An option stays a group: its letter goes with what it holds.
- **Slots** (the number, labels, marks, option letters) move but are never typed, deleted or copied: the paper fills
  them in ([../format.md](../format.md#slot)).
- **Align** lines up several picked things by their boxes.

The constants are in editor.js: `ED_SLOP` (px a click may miss by: mouse 3, pen 4, touch 10), `ED_DRAG` (px before a
press is a drag: mouse and pen 4, touch 8), `ED_NUDGE` (0.5 and 5 pt), `ED_SNAP` (8 px), `ED_LONG` (500 ms), `ED_DBL`
(400 ms, a double click or tap).

## Adding a text, formula, picture, table or answer space

Text, Formula, Picture, Table or Answer space in the Add group arms the button; the next click or tap on the page places the new
thing, and a strip under the toolbar says so (Esc, Cancel or the same button lets go). With a mouse a line shows the
place as the pointer moves. A finger places on lifting, so a scroll can still follow.

Where it goes (`edAddAt`): into the piece under the press, or the nearest up or down. The piece's top-level things are
grouped into rows (things side by side are one row, `edRows`), and the new thing goes at the nearest place between
rows, never at the exact point:

- **x**: in the question, where text goes after the part's letter (`edAfterLabel`, the snap's place: never left of
  the letter; the maintainer, 2026-11-05); in a marking row, the text edge its texts share (`edTextEdge`), else 3 pt.
- **y**: under the row above, by that row's gap to the next or 8 pt, whichever is less (`ED_GAP`).
- **Width**: the room from there to the column's right edge, less 4 pt, at least 30 pt.
- **In a marking row's table** the new thing goes into the clicked cell, at its texts' left edge (else 4 pt in),
  under what the cell holds above the press, and the cell's row grows (`edAddInCell`). A press outside the table goes into
  the nearest cell: nothing is added outside a marking row's lines.

What comes after it moves down, keeping its gap (`edPlace` runs `compact` with the new thing given `was: [f, f]`, `f`
the foot of the place: [rendering.md](rendering.md#compaction-compactjs)). The question's number and a part's label
stay at the piece's start (`edPinned`); a marks slot rides the line of the text beside it (`edAnchors`).

| Added | What it is |
|---|---|
| Text | "New text", one line high, typed in at once with its words picked |
| Formula | The formula editor opens; Done places a text holding the formula, as wide as it is drawn |
| Picture | A PNG, JPEG or SVG file, at most 240 pt wide (or the room, or its pixels × 0.75). A picture over 2000 px across is made 2000 px across: a JPEG as a JPEG at quality 0.85, any other as a PNG, its transparency kept (`edPictureData`). It is kept as a data URL. |
| Table | Three columns of 80 pt by three rows of 22 pt, every line drawn, a text in each cell, as a row or column added has (`tbNew`, `tbFillLine`) |
| Answer space | Three ruled lines between the rows clicked, or the part's own under its last row where it has none, picked ([Answer spaces](#answer-spaces)) |

Drawing shapes has no button ([gaps](#known-problems-and-gaps)).

## Answer spaces

A part's own answer space, under its piece (the part's `space` and `space_style`; the question's own where it has no
parts), and those inside a piece with more of it after them (the piece's `spaces`, some under a note such as "Space
for working": [../format.md](../format.md#a-piece)) are each drawn as the paper prints them, blank, ruled or boxed, and
are things on the page as any other (`edspace.js`; the lab's round 13, B, with the maintainer's notes of 2026-11-05).
A part's own is drawn under the piece's frame, the sheet made as much taller (`spSheet`); one inside, by the piece
(`renderPiece`). Trim Answer Space (the floating button right of Marking, on by default: the maintainer, 2026-11-06)
shows a part's own space taller than 98 pt trimmed to about 68 (`spPaint`, `spKeeps`): its top and its foot, ruling
and all, as much of the ruling on each side of the fold past its own printed margin (a box's sides as long over the
fold as under it, though it is printed 11.67 pt under the top and 24.85 over the foot: the maintainer; a ruling's first
and last lines), and a fold of 16 pt between, the ruling running into it, torn by jagged lines with the paper between
them, "Answer space · 6 lines" on it; its size, the paper and the page keep it whole. A click on the fold shows that space whole (`ED.spOpen`, its piece's key), its name and size kept at
its middle, where a click trims it again (the maintainer); the button off and on trims every one. Its grip dragged
changes its size, shown on the grip and the fold, while it stays as drawn, trimmed or whole: nothing jumps as it goes
or when it is let go (the maintainer). Spaces inside a piece stay whole (trimmed, what is under them would move: 56
of the bank's are over 120 pt, against 17,358 parts' own). Over each, unscaled, is its target (`.ed-sp`):

- **Where it is**, light diagonal stripes inside a faint dashed outline, always, picked or not (the lab's round 19, D:
  the maintainer, 2026-11-05); pointed at, the darker outline the other
  things get; nothing else shows until it is picked. The outline and the place a click takes it start 8 px under the
  space's top, its name inside it once picked, so neither touches the text over it (the maintainer: it touched and got
  in the way); the ruling inside stays where it prints. A multiple-choice question has no Answer space to add.
- **A click picks it** (`ED.space`: its piece and `"own"` or its place among the piece's spaces): its outline, its
  name and a grip on its foot, its settings in the settings row: Blank, Lines or Box, its size in lines with − and +,
  Delete. Only a picked space is dragged: a press on one not picked picks it and moves nothing. Picked, it is drawn
  over the page's other marks (its name never under a "Type here").
- **Shift** (or Pick several) adds a space to what is picked, things or other spaces, or takes it away, and a rectangle
  drawn on the page takes in the spaces wholly inside it (`ED.spaces`, beside `ED.sels`; the maintainer, 2026-11-05).
  Several picked, the settings row says how many, with Delete, which takes them all away in one step; a click on one of
  them picks it alone, and a drag moves or sizes it alone.
- **Its grip** makes it taller or shorter: a ruled space by whole lines (its pitch, with as much under the last line as
  over the first), any other by the paper builder's half line (`BD_SNAP`, 10.5 pt). One inside moves what is under it
  as it goes (one undo step: `edBegin`, `edCommit`).
- **Dragged, the space moves** up or down between the rows of its piece (`edRows`; a line shows the place): it is
  taken out (closed up, as `closeSpaces` does, its note's objects going with it) and put in before the row (what is
  under it moved down by it, `spShift`: the objects, the later spaces and notes, where later page regions start, a tick
  box's boxes, the piece's height). Under the last row it is the part's own where the part has none (or it is that
  one); one with a note stays one inside. ↑ and ↓ move it a place, Delete takes it away (a part's own: none).
- **Lines or Box** given to a space rules it as the SQA's papers rule theirs (measured on Computing Science's 1,055
  ruled spaces): lines every 27.37 pt from 24.87 pt under its top, as far from the last line to its foot; a box 11.67
  pt under its top and 24.85 pt over its foot; from the part's text edge to 19.3 pt short of its piece's width. A
  space given Lines or Box with none yet gets four lines' worth.
- **A course answered in a booklet** (`answers: "booklet"`): a part's own is its space there, never ruled (no
  switch), and a space is added only as a part's own.

The paper builder prints each as set (`bdExamSpace`, `bdSpaceInk`, `bdSlices`); every other page closes them up, as
before. A multiple-choice question has none.

## Text

A picked text clicked again (or double-clicked, or Enter) is typed in (`txBegin`). The text is then an editable copy
of its own lines (`.ed-ce`, `contenteditable`), each line placed where the drawn one is, so the browser's caret,
selection handles, magnifier, spelling, autocorrect and dictation work. The editor makes every change itself: each
`beforeinput` is turned into an edit of the paragraph's atoms (`txCeBefore`), the lines are broken again and the copy
is drawn again (`txCeRender`); an input method's text is read back when its composition ends (`txCeReconcile`).

**Re-breaking.** A paragraph is a row of atoms (a character with its style, a formula, a forced break, a tab) with its
soft breaks, where a printed line wrapped (`txAtoms`, core/rebreak.js). An edit breaks the lines again from the edited
line at the text's width, and stops where the breaks meet the stored ones again (`txRebreak`): lines before the edited
one never change, and a line may run 1 pt past its width (`TX_OVER`). A paragraph typed back to what it was when the
typing began takes back its stored lines exactly (`ET.startParas`). The rules are in
[rendering.md](rendering.md#re-breaking-rebreakjs).

| Key | Does |
|---|---|
| Enter | A new paragraph (both halves keep the paragraph's settings) |
| Shift+Enter | A forced line break |
| Backspace at a paragraph's start | Joins it to the one before (the first one's settings stay) |
| ↑ and ↓ (with Shift: extending the highlight) | The line above or below at the same place across, wrapped or not, a paragraph's first or last line too; the place kept while pressed again; on the first line the text's start, on the last its end, as Kate does (`txVertical`: the browser's own move, Firefox's, went to the text's start) |
| Ctrl+B, I, U | Bold, italic, underline |
| Ctrl+. and Ctrl+, | Raised and lowered |
| Ctrl+M | A formula at the caret |
| Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y | Undo and redo (a run of typing is one step) |
| Ctrl+S | Save |
| Esc | Stop typing; the text stays picked |
| Tab | In a table's cell: the next cell |

**The text tools** (`edTextTools`, edpage.js), in the bars' third row while a text is typed in: B, I, U, x² (raised), x₂ (lowered), Code (a computing
course only: `C.profile.family === "computing"`), Inline formula and Symbols (`edInsBtn`: √ and Ω with a plus, as the
toolbar's Add buttons, and their names, the names hidden on a narrow screen; the lab's round 18, C, the maintainer
2026-11-05), a line, Aa (size and colour, named by its tooltip), and the alignment, one button whose menu holds the
four (`txAlignHtml`); the text's Undo and Redo stand where the page's do. There is no Done:
a click away or Esc ends typing (the maintainer, 2026-11-04). Highlighted
words bring a compact bar of B, I, U, raised and lowered (above them with a mouse, below them on a touch screen,
where the system's own menu is above: `txSelBar`). A style toggled with nothing highlighted applies to what is typed
next.

- **Code** sets the words in sqa-code (`font: "code"`). On words already in a face of their own (`font: "serif"`) it
  sets them as plain text. `font: "scheme"` is no such face: sqa-font's drawings on the widths the document printed, it
  is plain text to the editor (`txFaced`), Code off, typing in it keeping it. Code taken off words gives plain sqa-font.
- **Typing aids**, always on (their switch went 2026-11-03, the maintainer's choice): "." between two digits becomes "·" where the question prints decimal
  points so (its own text: more `d·d` than `d.d`; with neither, its paper's year, 2020 or earlier); "^" raises and "_"
  lowers what follows until a space ("^" or "_" typed twice gives the character); "-" in a raised or lowered run is
  "−"; "3x10^", "3 x 10^" or "3*10^" becomes "3 × 10" with a raised power to come. Ctrl+Z after an aid puts back what
  was typed.
- **Symbols** opens three rows (`TX_SYMBOLS`): signs and units (× · − ± ° Ω μ λ θ Δ π ρ ≈ and ⁻¹ ² ³, which go in as
  raised digits, as the papers set a unit's power); a reaction's arrows ⇌ → ← ↔, as text, as the papers set chemistry's
  equations; a step's number, ① to ⑳.
- **Size and colour** opens the character's size (pt), scale (%, `sx` and `sy` together) and colour, for the words
  highlighted or what is typed next, and where the lines after the first start in the paragraphs they are in (`hang`).
  A value as the text's own (its size, 100%, black) is no setting (`txSetChar`, `txCharPop`).
- **Pasted text** comes in as plain text, line by line (each line a paragraph), in the style at the caret, as typed.
  Copy and cut give plain text, a formula as `$…$`.

**The hidden settings stay** ([Decisions](#decisions)). A typed character takes the style of the character before the
caret (else after it): its bold, italic, size, colour, font, its run's own tracking (`track`) and its scale (`sx`,
`sy`), all carried by each atom (`TX_STYLE`). A paragraph's tracking and `kern: 0` belong to the paragraph and stay
through any edit of it. A sign's variant (the character and U+FE00, [../format.md](../format.md#characters)) is one character with
its sign: the caret steps over both, and Backspace takes both (`txChars`). The special spaces are characters like any
other. The text typed in is drawn as the page draws it: a paragraph printed unkerned (`kern: 0`) without kerning, a
scaled run scaled about its baseline, a run's colour in its colour.

**Growth.** A text typed longer makes its piece (or marking row) taller and shorter again as far as its stored height:
a frame is drawn as tall as its lowest object (`frameHeight`, [rendering.md](rendering.md#frames-and-closing-spaces-framejs)).
Nothing else moves, and nothing is said of what it now runs into: an edited text only wraps within its box
([Decisions](#decisions)). A text in a table's cell (every marking row is a table) moves what starts under its foot in
the cell with the foot, down or back up, and its row fits what it holds as a marking row's does
([Tables and options](#tables-and-options)): `txGrowCell`. The table, and the marking row or piece holding it, grow and shrink back with it, as a
piece does (the maintainer's bug list, 2026-10-26). `compact` only pushes down (what is under keeps its gap to all
above it), so it is not used here.

**An empty text** is removed when typing ends, except an option's text and a piece's only text, which wait with "Type
here" or "Option C" on them (`txKeepEmpty`, `edEmptyHints`).

## Formulas

A formula is one chip in its line. A click on it (in a text being typed in or not), a double click on a formula on its
own, Ctrl+M, or Formula in the Add group or the text tools opens the formula editor (`txFormula`):

- **MathLive**, a visual formula editor: typed as it looks ("/" a fraction, "^" a power), with keys in three tabs
  (Shapes, Signs, Greek: `TX_PAL`, the last tab kept as `ed-fxtab`) and MathLive's own keyboard on a touch screen.
- **Prints as**: the formula drawn by MathJax, tuned as the converter's ([rendering.md](rendering.md#mathjax-tuned-to-mathtype-mjtunejs)),
  in its document's equation style (`maths_styles[eq]` over the shared style: `edTypeset`, edmaths.js). It is drawn
  again 100 ms after each change. A formula that does not compile says "Not finished yet".
- **LaTeX**, folded away: the formula's source, kept in step with the field.
- **This formula**, folded away: the whole formula's settings (below).
- **Remove**, **Cancel** (or Esc) and **Done** (or Enter).

**Where it stands** (`txFxPlace`; the maintainer, 2026-11-03). With a mouse it stays clear of the
formula: under it where it fits, else over it; where neither holds it, the page scrolls the formula up under the
editor's bar and it opens under it; beside it only where no height does. It never reaches past the screen's foot:
taller than the room under the bar (a laptop's 720 px), it scrolls, its Remove, Cancel and Done kept at its foot. On a touch screen it fills the page's room,
from the editor's bar to the keyboard (the system's, by `visualViewport`, or MathLive's formula keyboard, by its
`geometrychange`), as wide as the screen, the formula left under it. It is placed again as it grows (MathLive loaded,
a fold opened) and as a keyboard comes or goes.

**Live** (the maintainer's bug list, 2026-10-26). Each change that compiles goes into the question at once, as "Prints
as" is drawn (`txFxApply`): a new formula is placed, or put in at the caret, with its first, then changed in place; one
left with a gap or a mistake keeps its last good form. The session is one undo step (`txFxEnd`: the question and its
undo list as it opened). Done, Enter, a click outside, another popover, the site's mode changing (`closePop`'s
`popHooks`) and leaving the page keep it, and end the formula editor, so the page's keys work again; Cancel and Esc put
the question back as it was. Done on an emptied formula removes it (one step, from the formula as it opened); Done
with a gap or a mistake says so and stays open.

MathJax and MathLive load the first time a formula is opened (`edMathJax`, `edMathLive`, from `mathjax/` and
`mathlive/` in the build). The papers' glyphs (`mathjax/glyphs.json`) load with MathJax. Its TeX extensions (`\cancel`,
`mathtools`, `\boldsymbol`) are loaded one after another, each after those MathJax's dependency map says it needs
(`edLoadInOrder`). MathJax's loader in a browser fetches an extension together with the ones it needs and runs whichever
arrives first, so `\cancel` could run before `enclose` and fail. Formulas are typeset one at a time, since a formula's
own settings are set MathJax-wide (`edTypesetting`).

MathLive gives back the LaTeX of whatever is not changed, so a formula opened and closed is untouched (nothing changed
stores nothing: `FX.shown`, set from the field as it opens). Two forms go in and out converted (`fxInto`, `fxOutOf`): "½" (one character, as
printed) is MathLive's macro `\half`, and a nuclide's `\prescript{A}{Z}{X}`, which MathLive does not know, is
`{}^{A}_{Z}X` while edited.

**Its own settings.** A formula keeps the settings the converter fitted to the paper
([../format.md](../format.md#formula-run)). Picking a sign or a digit in the field, or putting the caret by one, shows
the controls for it (`txFxOwn`); by the caret between two (an = and a digit) both show. "Prints as" shows each change at
once.

| Picked | Control | Setting | Step and range | Standard |
|---|---|---|---|---|
| A relation: = ≈ ≠ < > ≤ ≥ → ⟶ ← ⇒ ∝ ≡ ∼ | Space around = | `rel`, for every relation in the formula | 0.05 em, 0 to 1 | the style's thick space (`space.thickmathspace`, 0.2328 em) |
| An arrow (→ ⟶ ← ⇒) | Arrow length, as well | `arrow`, every arrow | 0.1 em, 0.5 to 4 | the glyph's own length (`SITE.mathjax.arrows`) |
| A binary operator: + − × ± ∓ ÷ | Space around + | `bin`, every binary operator | 0.05 em, 0 to 1 | the style's medium space (0.1472 em) |
| A digit | Numbers: Smaller or Full size | `num`: absent, MathType's 11 pt in 12 pt; 1, as big as the letters | | Smaller |

**This formula** (`txFxAll`), for the whole formula:

| Control | Setting | Step and range | Standard |
|---|---|---|---|
| Set as: The paper or The scheme (only where the question has both styles) | `eq` | | the paper's (absent) |
| Scripts | `ss`, the scripts' share of the size | 0.02, 0.4 to 1 | the style's `script` (0.6621) |
| Scripts on scripts | `ss2` | 0.02, 0.16 to 1 | `ss`² |
| Fractions | `fs`, a fraction set in the line: its parts' share | 0.02, 0.4 to 1 | `ss` |
| Height | `sy`, drawn squashed or stretched at its width | 0.05, 0.5 to 2 | 1 |
| Digits: House or Serif | `digits` | | the house font's |
| Upright letters: Serif or House | `letters` | | serif |

A value set back to what the style gives is not stored. A new formula in a marking row takes the scheme's equation
style (`eq: 1`) where the question has two. A formula's settings are listed in `FX_SETTINGS` (edtext.js), so every
edit keeps them.

## Tables and options

**A marking row is a box, not a table** (the maintainer's bug list, 2026-10-26). Its table draws its lines, but is no
thing to pick or edit: what its cells hold is at the row's level (`edBoxes`), so a text, a mark or a formula in it is
picked, typed in, moved and deleted as any text is, can sit over the lines anywhere, and a text added to it is picked
again by a click. The row's height follows what it holds: after every change each row of its table is its least height
(as printed; a question of your own: as it opened), or, where what its cells hold needs more, that and the cells'
bottom margin under it (`edFitRows`, `ED_CELL_FOOT`: 4.3 pt, the space the papers' rows leave under the text that fills
them), or the row's own printed margin where that is tighter (`edRowSpace`, measured as the question opens, its formulas
drawn), so a row nothing changed in keeps its printed height. A row printed with room keeps its height while typed lines fit in it. Its printed rows are found by the table's id in whichever frame of the bank's question
holds it (`edPrinted`): the question's own row made (a)'s by Add parts keeps them, where it had been taken for a row of
your own and cut to a new one's 40 pt (the maintainer, 2026-11-05). A row grown or shrunk takes along what else its
frame holds from the line it stands on down, the rules the papers print as lines of their own and a box's foot, and the
frame's foot (`edFollowRows`). Its sections are its table's cells: the main row's columns and the full-width rows under
it (Notes, Commonly observed responses). A thing dragged in one joins the cell under the pointer when let go, where it
was let go, the cell lit as it goes and named where it is another (`edSecLight`, `edSecName`: a row's first words, or
the header's over a column); nothing else moves, the rows resizing to what they hold as after any change (the lab's
round 14, A, the maintainer, 2026-11-05: by the pointer, not the thing's corner). Things in two columns are each in their cell's list, so they are not
grouped together. A table in a question's piece is a table, as below.

A table is picked whole by a click; then:

| Action | How |
|---|---|
| Draw or take away a line | Tap or click it. Drawn lines show solid, the lines it could draw dashed and faint. |
| Resize columns or rows | Drag a line: the columns or rows either side change, 6 pt at least (`tbResize`) |
| Pick a column or row | Its bar over the columns or beside the rows; a click anywhere on a picked bar opens its menu: insert either side, Same widths (or heights), delete |
| Move a column or row | Drag its bar: what its cells hold and the lines across it go with it, the outer edges stay. Not one a merged cell runs across (`tbMovable`). |
| Add a column or row at the end | The strips with a plus along its right side and its bottom |
| Move the table | The grip at its corner |
| Pick cells | Click again: the cell under the pointer; a drag or Shift-click: several |
| Type in a cell | Click the picked cell, or Enter. A cell with no text gets one, centred, 4 pt in. |
| Next cell | Tab, Shift+Tab (never adding a row) |
| Empty cells | Delete or Backspace |
| Merge, split, lines | The panel, or the menu: merge the picked cells (what they hold kept where it is), split merged cells (their lines drawn), lines of the picked cells or the whole table: all, outside, inside, none |

A deleted row's or column's line between its neighbours stays drawn if either side had one (`tbDelete`); an inserted
one copies its neighbour's size and lines (`tbInsert`). A table keeps one row and one column.

**Options** (a multiple-choice question):

- **The right answer** is chosen in the marking under the question (a button per letter) or with "The right answer"
  on a picked option.
- **Reordering** swaps what two options hold (`optSwap`): the letters stay as printed, the contents and their boxes
  swap, and the right answer goes with its contents.
- **A "which row" table** (`rowkeys`): a row moved by its bar keeps the letters where they are, in their cells or
  beside the table by their row, and the right answer goes with its row (`tbMoveRow`).

## Parts

**Parts ▾** (`ptSideHtml`, edparts.js; `edPartsMenu`, edpage.js) opens the parts' list under its button at the top bar's
right (the maintainer's pick, 2026-11-04): Question text first, then a row a part, its whole name ("(a)(i)") under its
lead-in, its marks (a lead-in's its sub-parts' total, fainter), the part worked on lit. A click on a row picks its part
and shuts the list; it stays open while its tools are used, and shuts on a click elsewhere or Esc. Add a part at the end
is its last row, Add parts on a question of none.

- **A row's tools** are always in view at its right: move up, move down and ⋯, each saying what it makes, drawn whole
  with the list (`ptActsHtml`; the list is drawn while Parts ▾ is open). ⋯ holds the rest: a part after it, a sub-part under it, move up or down, in or out a level,
  Duplicate, Delete, each saying what it makes of the part ("In a level → (a)(iii)"). A right click or a long press
  opens the same menu. A menu opened from the bars stays open as the page scrolls (a part moved scrolls the page to
  it), where one opened on the page shuts, its place gone (`edPop`'s keep). A part's bar over its piece on the page has the same tools at its right edge, with Add a part
  and Add a sub-part beside them as there is room, on hover (on a touch screen, on the part worked on): `ptCaption`,
  `ptActs` (the maintainer's bug list, 2026-10-27).
- **Keys on a row**: Alt+↑ and Alt+↓ move it, Alt+← and Alt+→ change its level, Enter picks it; Tab moves on.
- **Part** in the toolbar shows every place a part can go, on the page between the parts (the part in view kept where
  it is on the screen; the marking out of the way meanwhile). Each place names
  the label the new part will have and what the part it pushes on becomes ("(a)(v) after (a)(iv)", "(a) before (a): it
  becomes (b)", "(a)(ii)(B) under (a)(ii): it becomes (a)(ii)(A)"). A click puts it there, typed in at once; Esc,
  Cancel or Part again lets go. A multiple-choice question has no parts.

**The rules every change follows** (`ptApply`), one undo step each (`ptOp`):

- **Three levels at most**: (a), (i), (A) (`PT_MAX = 2`). A part goes at most one level deeper than the part above it
  and never inside itself; a refusal is said in a toast.
- **Labels from the tree.** Every part is lettered again from its place, each level as the question letters it (its
  first label there: an either/or's A and B, Higher Philosophy's (i) at the top, Chemistry's (I) at the fourth level;
  `ptLabels`, `partNamer`), else the house's: a, b … at the top; i, ii … under it; A, B … under that. Pieces and
  marking rows go with their part, so a part keeps its content wherever it goes. A part's `depends_on` and an
  either/or's `alternatives` follow the relabelling (a reference to a part that is gone is dropped, with its `given`;
  an either/or left with one alternative is none).
- **Only the parts' frames are written**. Every other frame stays as it was: the stem, a source
  (`source:A`, its `part` following the relabelling, dropped with its part) and the row of a question marked whole. A
  part printed in another's frame (`same`: merged marking rows, a part printed in the stem) points at that frame by its
  new key, and that frame prints its label too; when the part whose frame it is goes, the frame goes to the first part
  printed in it. A duplicate of such a part copies the frame it is printed in, with its own slots only.
- **A part moved to another level** takes that level's indent: its text and drawings move by the difference (its marks
  stay at the column's edge). The indents are the question's own, learnt from its pieces (`ptGrid`: each level's median
  text edge and label place), else the house grid: (a)'s text 48.6 pt from the number edge, (i)'s 78.6 pt and (A)'s
  99.6 pt (each level 30 and 51 pt past the top level's text edge, taken from whichever level the question prints); a
  top-level label starting 22.7 pt before its text, deeper ones right-aligned 11.3 pt before theirs.
- **Labels placed again.** A part's label slot goes on its piece's first line; a lead-in with no piece of its own has
  its label on the first line of the first piece under it ("(b) (i) …"). In the marking rows each label goes in its
  level's cell (two in one cell, one under the other) and the question's number in the first row. A label printed as
  before (same text, same level) keeps its exact place.
- **A marked part getting its first sub-part is split** (`ptSplit`): its text, marks, details, answer space, what it
  uses and what uses it, and its marking become the (i); the part becomes a lead-in with no text of its own, whose
  label the (i)'s piece prints. A lead-in left with nothing under it and no piece of its own goes.
- **A new part** has a piece (a text at its level's indent, its marks slot), a marking row (an empty row of the
  scheme's grid with a text in each column of words: `ptNewRow`), `space: 150` and 0 marks, a 0 shown on the page,
  which is one of the things to finish (the maintainer, 2026-11-05; the marks' − at 1 makes 0, never none).
- **A lead-in's text.** A lead-in with no piece of its own has a dashed "Text for (a)" line over the part printing its label.
  It makes the piece, moves the label to it and types in it (`ptAddLead`). Left empty, it is folded away and the label goes
  back to that part's line (`ptFoldLead`).
- **A question of no parts** (the maintainer, 2026-10-29) is its text alone, its marks, marking row (`ms.q`), answer
  space and details its own, as the bank's whole questions are. Deleting its last part makes one (the part's content
  goes; the question keeps its text, gets a marks slot and an empty marking row, and its marks are to give), and so
  does **Make it the question itself** in a lone part's menu (`PT_OPS.whole`, `ptToWhole`): the part's text goes under
  the question's at its indent, its label gone, its marks, marking, space and details the question's. A part added to
  a question of none takes them over (`ptToParts`). Its marks are set in its details (the window, and the panel when
  the Question row is picked: `dtWholeHtml`); what it lacks is its marks and its marking (`dtWarnings`).
- **The question's text is optional where it has parts.** Left empty when typing in it ends, when Add parts first gives it parts, or on Save, it is folded
  away (`ptFoldStem`), its number put on its first part's line, "1. (a) …", as Higher Computing Science 2026's Q1
  prints; a dashed "Question text" line over the parts adds it again, its number with it, and types in it
  (`ptAddStem`). A new question still starts typed in its text; left untouched but for that, it is not kept. Save folds
  only a text changed since the question was opened: one printed with only its number keeps its line ("Question 2"
  over "(a)", Health and Food Technology's).

After any change the rows slide to their new places, the part changed flashes (its sheet on the page too) and each row
whose label changed says for a moment what it was ("was (ii)"): `ptSettle`.

A part printed in another part's frame (merged: [../format.md](../format.md#merged-parts)) is edited under its first
part; the warnings read a merged part's marking from that frame.

## The question's details

At the right panel's top, a line says what the question has: its marks, unit and what is left to do; a
multiple-choice question's answer (`dtTopHtml`, eddetails.js). It, or Question text picked in Parts, opens the
details in a window over the editor (`dtWindow`), 1100 px wide so every part's table fits, the page under it left where
it was (in place, they pushed the question down: the maintainer's bug list, 2026-10-26). ✕, Esc or a click outside
closes it; while it is open Ctrl+S saves and, out of a field, Ctrl+Z and Ctrl+Y undo and redo, and no other key reaches
what is picked on the page:

- **The question**: its facts in the window's title line (its section, marks and unit), and Reset the whole question
  there once anything changed (back to the bank's question, a change Undo takes back); a multiple-choice question's
  right answer and its labels; what is missing, each a click away from its part. No summary is typed here (the
  maintainer, 2026-11-04: no need for one); a bank question's own (`meta.summary`) is kept for its card and search.
  Show the original is in the bar's ⋯.
- **Every part** in a table: marks (a stepper), topic, kind, routine or not, challenging, and a row's ⌄ for the skills
  (across the row, first: the maintainer), the relationships used and the earlier parts it uses. A label the course does not have (its profile's
  `unlabelled`: History's routine and challenging, Geography's and the technologies' routine) has no column, topic and
  kind taking its width.

A part picked (its name on the page, its row in Parts), or something in it, shows its details in the right panel: marks, topic and
skills, kind, routine or not, challenging, relationships, the parts it uses and what a paper prints for them when they
are left out (`given`, typed the typing aids' way, "$…$" a formula where the course has formulas, and drawn under its
field as it prints: `dtGivens`, ui.js's `givenFrame`; a formula typed in it is typeset by `edTypesetMissing` and kept
with the copy, `bkFormulaKeys`). The skills it also tests and the relationships used each show those chosen as tags,
with Add or Change opening a menu of the course's to tick (`dtSkillsPop`, `dtRelsPop`; the skills a menu since the
maintainer's note of 2026-11-06: AH Chemistry's ten as chips ran long). A lead-in's lists its sub-parts. A course
without skills topics or relationships (Computing Science) shows neither, and one without a label (its `unlabelled`) has no
field for it. The fields are the classification's
([../courses/classification.md](../courses/classification.md)).

**Derived labels** (`dtDerive`): the question's marks are its marked parts' sum (a multiple-choice question's 1); its
topics their topics and skills; its unit the content unit with most marks; its kind the kind with most marks; its
relationships all its parts'; routine when every marked part is; challenging when any is. A part's marks set its
marking row's max mark (`dtSetMarks`).

**Marks where they print** (`dtMarksAt`): a click or a tap on a part's printed marks (its piece's marks slot, or a
question of no parts' own) opens − n + over them; a drag still moves them. Each step is the part's marks, its marking
row's max mark following, and the whole is one undo step (`edBegin`, `edCommit`); Enter or a click elsewhere keeps
them, Esc puts them back, the arrow keys step (the popover takes its own keys, `ed-ownkeys`). The maintainer,
2026-11-03, .

**What is missing** (`dtWarnings`): a multiple-choice question with no right answer; a marked part with no marks; a
marked part whose marking row (or the row it is merged into) holds nothing to read (no text, picture or figure, in its
table's cells either). Shown over the question, in the save's toast and on the card in My questions.

## Original and versions

- **Show original** shows the bank's question, drawn from its objects, until pressed again; nothing can be changed
  meanwhile. A note over the sheets says what is shown, with the way back; the panel offers Reset my copy.
- **Versions** lists Now, the saved versions (each "Saved today at 14:02"), and the bank's question. Each can be shown
  (`edShowVersion`) or gone back to (`edGoBackTo`): going back is a change like any other, which Undo takes back and Save
  keeps.
- **The bank's question changed** since the copy was made (`derived_from.hash` is not the index entry's `v`:
  `bkBankChanged`): a note over the sheets and on the card says so, with the bank's question to look at. Nothing is
  merged.

## Undo, drafts and saving

- **Undo** keeps snapshots of what a save keeps (`bkSnapOf`: the pieces, marking rows, parts, answer, meta and marks).
  Each change is one step (`edChange`); a gesture (a resize, a turn) is one step at its end (`edBegin`, `edCommit`).
  A change is made whole or not at all: one that throws leaves the copy as it was and says so.
  Changes with the same key within 1.2 s join one step (a run of nudges, a field typed), a run of typing within 1.5 s
  (`txEdit`). 200 steps are kept.
- **Drafts.** What is not saved is written as a draft 500 ms after each change (`edDraftSoon`), and at once when the
  page is left or the tab closed (`edDraftFlush`, `pagehide`). A draft is keyed by the question's course and id
  (`bkQuestionKey`: a bank question's id is only its course's own, `modern_2026_p1_q2` in each, so by the id alone one
  course's draft came back in another's question), with its pictures as data URLs (`bkPortable`). The question open is
  known by its course and id too (`ED.course`): Edit on another course's question of the same id opens that one. Opening the question again puts the draft back (Undo takes it
  out again) and a toast says so, with Discard them.
- **The saved state**, beside Save, says "No changes yet", "Unsaved" (a red dot: changes not saved, or a question New
  question made never saved), "Saving…" or "Saved" (a green dot). Leaving the page with changes not saved makes the
  browser ask first (`beforeunload`); a Save asks the browser to keep the site's storage, the only time the editor does
  (`bkKeep`; the maintainer, 2026-11-05).
- **The way back** leaves as every other link does: what is not saved stays a draft (the maintainer, 2026-10-26).
- **Discard changes**, there only while something is not saved, asks, then throws the changes and the draft away and
  leaves. A question New question made and left as it was made is not kept.
- **A toast's Undo** takes back the step it names, only while that step is the last (`edUndoThis`). Two fingers tapped
  undo, three redo, each said in a toast with the way back.
- **Save** (or Ctrl+S) ends any typing, writes the question (`bkSave`) and drops the draft. A write that fails says
  "Not saved" and keeps the changes and the draft; where the browser keeps nothing, the save lasts the visit and says
  so. After a copy's first save, the way back leads to the copy's page, not the bank question's.
- **Formulas kept with it**. A save and a draft keep each formula's drawing in the question's `maths`,
  under its key (`bkMathsOf`, `bkFormulaKeys`): every formula the question draws and every one its versions draw, from
  its own `maths`, the last save's, or the page's (a formula typeset, scaled or pasted here); none it no longer draws.
  A draft put back brings its drawings with it. A formula with none kept (a copy saved before this, or a file without
  them) is typeset again when the editor opens it (`edTypesetMissing`); every page meanwhile draws it as a box about
  its LaTeX's length, marked missing (`mathsStandIn`), so one formula never stops its question drawing. A changed
  formula loses its printed box (`_ph`).
- **A formula at another size** (its text's Size, the text tools' size, a group scaled): its drawing at the nearest
  size it has, scaled (`edEnsureMaths`), from the question's drawings and every one typeset here (`edAddMaths`: a
  formula typed or changed, a draft's); one with none at any size is typeset at its size, once each, then drawn
  (`edTypesetMissing`). A text's Size scales the sizes its runs carry with it (a formula printed bigger than its words
  keeps its share), and a formula's text its width (`edSetTextSize`); its field shows the formula's own size. A
  formula changed in the formula editor takes its new width, as one placed does.

## How it keeps the format's rules

- **Opening changes nothing.** The editor draws a question with the same core every page uses, from the same objects,
  so picking and typing start from exactly what is shown.
- **Lines are data.** No line is broken except from the one edited, until the breaks meet the stored ones again;
  resizing a text's width breaks all its lines at the new width (`txReflow`), forced breaks staying.
- **Nothing re-flows across objects.** A text that grows pushes nothing at its piece's level; only adding a thing moves
  what comes after it in its piece, keeping their gaps (`compact`). Inside a table's cell a text typed longer or
  shorter moves what is under it in the cell, and its row grows or shrinks back (the maintainer's bug list,
  2026-10-26).
- **The paper's chrome stays slots.** Numbers, labels, marks and letters are filled when drawn, never typed; parts'
  labels are placed by the rules above.
- **Hidden settings stay.** A paragraph's tracking and `kern: 0`, a run's own tracking and scale, a sign's variant and a
  formula's settings are kept through every edit, though no control shows them ([Decisions](#decisions)).
- **Ids.** New objects take the next free `oN` (`edMaxId`); pasted ones and duplicated parts get fresh ones.
- **Your questions keep their own pictures** as data URLs, and their formulas draw their own glyphs, not the course's
  glyph sheet (`bkPortable`), so a copy stays as it is whatever happens to the bank's.

## The code

| File | What it holds |
|---|---|
| `site/js/editor.js` | The editor's state (`ED`), opening (`edOpen`), the sheets (`edCanvas`, `edPieceSheet`, `edSchemeSheet`), boxes and picking (`edBoxes`, `edPick`), the overlay (`edOverlay`), snapping (`edSnapMove`, `edGuides`), the pointer and touch (`edPointerDown`, `edPointerUp`, the pinch), resizing and turning, keys (`edKey`), the actions (copy, paste, group, align), adding (`edAdd`, `edAddAt`, `edPlace`), the panel (`edPropsHtml`), zoom, popovers, undo (`edChange`, `edUndo`) |
| `site/js/edtext.js` | Typing (`ET`: `txBegin`, `txEnd`, `txEdit`, `txInsertText`), the typing aids (`txAid`), the editable copy (`txCeMount`, `txCeRender`, `txCeBefore`), the text tools and symbols, the formula editor (`FX`: `txFormula`, `txFxDone`, `txFxOwn`, `txFxAll`) |
| `site/js/edmaths.js` | Loading MathJax (tuned by `CORE.mjtune`) and MathLive; `edTypeset(tex, size, own, doc)`, `edTypesetRuns` (in app.js: the builder typesets a given's formula with it) |
| `site/js/edtables.js` | Tables (`tbInsert`, `tbDelete`, `tbMove`, `tbMerge`, `tbSplit`, `tbLines`, the bars and lines on screen, typing in cells) and options (`optSwap`) |
| `site/js/edparts.js` | The parts: the tree, the rules (`ptGrid`, `ptApply`, `PT_OPS`), the list in Parts ▾, Part's places, the settle animation |
| `site/js/edspace.js` | Answer spaces: drawn (`spSheet`, `spPaint`), picked (`spPress`, `spMark`), sized, ruled, moved (`spPlaces`, `spMove`, `spShift`) and added (`spAdd`); their settings (`spPropsHtml`) |
| `site/js/eddetails.js` | The details (`DT`): the fields, derived labels (`dtDerive`); what is missing (`dtWarnings`) is in bank.js, which My library badges with too |
| `site/js/edpage.js` | The page (`renderEdit`, `edPageHtml`), the way in (`editQuestion`, `edNewQuestion`), saving (`edSave`), drafts, Cancel, versions, the original, the notes |
| `site/js/bank.js` | Your questions in IndexedDB (`BK`): records, versions, drafts, pictures as data or object URLs, index entries for yours, the bank file ([../format.md](../format.md#what-the-browser-keeps-the-bank-format)) |
| `site/css/editor.css` | The page's styles; classes `ed-`, `ea-`, `dt-` |

The editor's scripts are plain scripts in the site's shared scope, bundled apart as `edit.js` (`EDITOR` in
`site/build.py`) and loaded when the editor is first opened (`loadEditor`, app.js); they use the core through `CORE` and the pages' helpers (`renderPiece`, `fillSlots`, `orderedPieces`
in ui.js). Its own settings in localStorage are `ed-snap`, `ed-parts`, `ed-layout` and `ed-fxtab`.

## Tests

| Command | What it runs |
|---|---|
| `npm test` | Among the site's pages (`tests/site.test.mjs`), a brief walk of the editor: a copy edited and saved. |
| `npm run test:editor` | `tests/editor.test.mjs`: the whole editor in Higher Physics, a few minutes. Firefox where Playwright has it, else Chromium (the run machine has only Playwright's Chromium); `BROWSER=chromium` or `firefox` to choose. `ONLY=picking,tables` runs some sections. |

`editor.test.mjs`'s sections: `picking` (clicks, a click again, Shift, a rectangle, Pick several, moving with snapping,
resizing, grouping, the menu), `touch`, `adding`, `typing` (the typing aids, the compact bar), `formulas` (MathLive,
MathJax, the settings), `tables`, `tablerows`, `options`, `details` (and the parts), `saving` (a copy, a draft over a
reload, versions, Cancel, My questions, a new question, the bank's question changed, Browse's filter for your own, the
builder taking your copy), `copies` (a copy with a drawing reopened after a reload), `storage`, `fixes`, `rulewidths`
`redraw` (a change drawing again only its own sheet, its undo, a drag given up, new marks), `mathjax` (`\cancel` with
`enclose.js` arriving last) and `spaces` (an answer space picked, sized, ruled, moved with ↑ and ↓, added, deleted). It fails on any failed check,
page error or console error. Both need a build (`site/build.py`); they serve their own copy of it
([overview.md](overview.md#tests)).

## Decisions

The editor was chosen from clickable concepts drawing real questions; what was picked and turned down:

- **The page** (2026-11-04, laid out round by round in a lab of the real editor, `../editor-lab`, outside the repo):
  an app bar (the way back and the name; Parts ▾, Undo and Redo, Versions, ⋯, the saved state and Save at its right)
  over one toolbar (the things to add by name, the text's tools greyed until typing, the tools for what is picked and
  the view at its right), a third row for what is picked; each part's block as before; the panel at the right the
  part's details alone, one a line, the question's line at its top. Turned down: cards for each part, one page with a
  gutter, a Question/Marking switch on each part; one bar for everything, the text's tools floating over the text,
  word-processor menus; the parts as a sidebar, a strip or a tab beside the panel; the picked thing's settings in a bar
  over it, in a card under the details or behind a switch; the details in groups or folded. Earlier (2026-10-25): a
  page of the site with the tools in named groups, which this replaces.
- **Picking**: the whole thing first, then a click again for its part; snapping on, to the printed place on each axis;
  Pick several for touch. Turned down: levels by double click, the deepest thing first, a bar of keys for touch,
  gestures alone.
- **Typing**: the browser's own caret (it works far better on Safari, and Firefox spell-checks), not a drawn one;
  formulas in MathLive with LaTeX a side option ("I don't want users to have to know latex"); the typing aids; the
  text's tools in the toolbar and a compact bar by highlighted words. Turned down: LaTeX with keys, numbers edited in
  place.
- **Tables and options**: bars round the table, plus strips to add, columns and rows moved by their bars, the "which
  row" letters staying put; the right answer in the panel; options reordered by swapping contents. Turned down: rows
  and columns in the panel, marks beside the letters.
- **Adding**: click where it goes, snapped to a place before or after a row; the four Add buttons with a plus on each
  icon. Turned down: adding into a chosen part, dragging a button in.
- **Parts** (2026-11-04): a list under Parts ▾, each part by its whole name with its marks and its ↑ ↓ ⋯ always in
  view; Part shows every place a part can go on the page. Turned down then: today's tree in the menu, the first words
  of each part, sub-parts side by side. Earlier (2026-10-26): an outline at the left with tree lines, rows dragged,
  which this replaces.
- **Details**: the question's line at the right panel's top opening a window (2026-11-04; over the question before,
  and a card opening in place before that), the window its facts in its title line and every part's in a table, no
  summary box; a part's in the right panel; no "On the course" field. Turned down: chips on each part's bar, the card
  always open, the question's details in the panel, a Question details button in the top bar.
- **Saving is explicit**, with drafts; saving as you go was turned down.
- **Every per-item setting the converter stores must be changeable here**, so the bank stays editable by people (a
  formula's `rel`, `bin`, `num`, `arrow`, `ss`, `ss2`, `fs`, `sy`, `digits`, `letters`, `eq`). Before adding a per-item
  setting to the converter, decide how the editor shows it; if that is too hard, leave the setting out. A choice the
  converter writes into the LaTeX itself (a bracket's size `\big`, an operator's `\mathop{\displaystyle\int}`, a
  letter's `\mathbf`, a label's `\textstyle`, an augmented matrix's `array{ccc|c}`) is changed with the formula's LaTeX
  and needs no control of its own.
- **Text fine-tuning is hidden data** (the user, 2026-10-23), the exception to the rule above: tracking (a paragraph's
  and a run's) and a paragraph's `kern: 0` have no control and are kept through edits as InDesign keeps them. The text
  controls follow InDesign's, minimally: a character's size, bold, italic, underline, raised, lowered, colour and scale
  (one control for `sx` and `sy`); a paragraph's alignment, first-line indent, leading and spacing. No tracking, kerning
  or word-spacing controls, no copyfit and no overflow warning: an edited text only wraps within its box. Special
  spaces stay characters with no control.

## Known problems and gaps

Known problems:

- **Not built**: drawing shapes (lines and boxes: no Shape button), dragging a thing from one piece to another (cut
  and paste instead), editing a drawing's paths, Edit on
  Practice's own views, and a maintainer mode that saves a bank question's fixes into the course's content.
- **Untried**: tapping a table's lines on a real tablet (12 px targets in short rows; undo puts a line back).
