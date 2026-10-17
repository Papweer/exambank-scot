# The question editor's design rounds

The editor is designed before it is built (`docs/editor_plan.md`, "Editor"): rounds of 2-3 clickable concepts, one
topic a round, drawing real questions with the rendering core; the user picks, and each round builds on the picks.
What comparable tools do is in `docs/editor_research.md`. This file records each round: what its concepts offered
and what was picked.

**Rounds**: (1) the page: where the question, the tools, the properties and the marking go; (2) selecting, moving,
snapping, handles and touch gestures; (3) text and maths; (4) tables and multiple-choice options; (5) the details
panel and My questions.

**The prototypes** lived in `design/editor/`, never in `site/`: a page with the site's styles and helpers, the
rendering core, the test set's questions, and a bar of its own switching each round's concepts; each round built on the
last, so what was not picked was removed. With round 5 picked the design was complete: the editor was built into the
website (2026-10-17; below, "Built") and the prototypes removed (git keeps them, up to the commit that removed them).
Later rounds on the built editor (round 6) had a prototype of their own, the website with the bar on top, removed once
picked in the same way.

**What round 1's concepts shared** (the editing basics, kept simple until their own rounds; round 2 replaced the
picking and moving): a question opened as your
copy; its pieces each on a sheet of paper under a bar naming it (stem, (a), (a)(i) with its marks), at a zoom fitted
to the space (at most 125%) or chosen; a click or tap picks the smallest thing under it at the top level (a drawing
loses to the labels on it), a double click or double tap goes into a figure, an option or a table, Esc comes back
out; the picked thing outlined with its name; a mouse drags at once, a finger picks first and then drags what is
picked (a drag anywhere else scrolls the page); the arrow keys move by 0.5 pt (Shift: 5 pt); Delete; undo and redo
(one step per drag, a run of arrow presses one step); Save (the first save makes your copy in My questions), the
page saying "Unsaved changes", "No changes yet" or when it was saved; leaving with changes asks first; Show original
swaps the original in, read-only; a picked thing changed from the original can be reset; adding a text or a picture
(formulas, shapes and tables are later rounds). The properties: position, a text's width, size, line and paragraph
spacing, alignment and turn; a picture's size; a group's "go inside"; an option's "the right answer"; a slot says the
paper fills it in. The question's details (with nothing picked): type, marks, unit, the answer, parts with their
marks, topic and kind (the details' own round is 5). Phones get a notice: editing needs a tablet or larger.

## Round 1: the page (2026-10-17)

Three concepts, and where the marking goes as a separate choice, so any concept can be tried with any of the three.

- **A. A page with a panel** (the plan as written): a page of the site, its bar kept; the editor's bar under it (back
  to where it was opened from, the question, its saved state, Show original, Cancel, Save) with a toolbar (add: text,
  formula, picture, shape, table; group, ungroup, delete; undo, redo; zoom; the marking tab); the question in the
  middle; a panel at the right with tabs, Picked and Question, switching to Picked when something is picked. Below
  about 1000 px the panel opens over the page from a Properties button.
- **B. Floating tools**: the page given to the question; a slim head (close, the question and its state, Show
  original, Save) in place of the site's bar; the picked thing's tools float just above it (its name, Properties in a
  popover, go inside, edit, reset, delete); adding, undo, zoom, the marking tab and Details float at the foot, as the
  paper builder's view tools; the question's details in a drawer from the left.
- **C. A window over the page** it was opened from, as the cover editor: one window filling the screen (the page
  dimmed behind it), its head with the question, a hint and its state, Show original, undo, Cancel and Save (both
  close it, back to the page); a column at the left with tabs (Picked, Question, Add: the things to add as tiles); the
  question beside it on a desk of its own, the zoom at its foot. Below about 1000 px the column opens over the window
  from tabs under the head.
- **The marking**: in a tab (Question / Marking: the scheme as one table, a multiple-choice question its answer);
  under each part (the part's marking row right below it, the answer under a multiple-choice question); or beside
  each part (each row at the side of its piece, when the space is at least 900 px wide; under it otherwise).
- The prototype bar also sets where the editor was opened from (Browse's question page or the paper builder: where
  leaving goes, and what C shows behind its window).

**Picks** (the user, 2026-10-17): **A**, a page of the site: its bar stays, the editor's bar with the toolbar under
it, the question in the middle, the panel at the right (over the page from Properties on narrower screens), Save
keeping the editor open; **the marking under each part** (each part's marking row right below it, a multiple-choice
question's answer under it); and the page opened from Browse, the paper builder and My questions (saved questions),
its back link naming where it was opened from. B, C, the marking as a tab and beside each part are dropped.

## Round 2: picking and moving (2026-10-17)

On round 1's page. The concepts are three ways a click (or tap) picks, switched in the prototype's bar:

- **Levels** (Figma, Keynote, Illustrator): a click picks a whole thing at the top (a figure, an option, a text);
  double click or double tap goes in (a label in a figure, the text of an option), Esc or the path in the panel comes
  back out; Ctrl or Cmd with a click goes straight to the deepest thing; Alt with a click on the picked thing picks the
  next one under it.
- **Direct** (Excalidraw, Inkscape): a click picks the deepest thing under it (a label, a formula, an option's text);
  a figure's drawing picks the whole figure and an option's letter the whole option; a click again on the picked thing
  picks the next one under it (a label, then its figure); Esc goes up to the group.
- **Click again** (Google Slides, PowerPoint, Canva): a click picks the whole thing; a second click on it (not a
  double click) picks its part under the pointer, and its other parts then take one click each, until a click outside
  it.

The same in all three (what the round also shows, to be judged with them):
- **Several things**: Shift-click adds or takes away (one level at a time); a mouse dragged on the paper draws a
  rectangle (what it holds wholly is picked); on touch a long press on the paper starts the rectangle. Picked
  together they move together, line up (left, centre, right, top, middle, bottom) and group (Ctrl+G; Ctrl+Shift+G
  ungroups a group made so, or a figure; an option stays a group). Tab picks the next thing at the level, Ctrl+A all.
- **The menu** (a right click, or a long press on a thing): what is under the pointer, to pick any of it (the answer
  to labels a few points apart), then cut, copy, paste, duplicate, group, ungroup, go inside, delete.
- **Snapping**, on by default (Snap in the toolbar; Alt, or Free on touch, for one drag): to the other things' edges
  and centres at the level, text baselines, the piece's column (the number edge, the text edge most of its text
  starts at, the right edge), and to where the paper printed the thing (a dashed "As printed" outline); guides show
  what snapped (pink; dashed for a baseline or the column). Shift (or Straight) moves in a straight line. The arrow
  keys move by 0.5 pt (Shift 5), as do the arrows in the panel (0.5 or 5 pt).
- **Handles**, by pointer: small squares for a mouse, larger rounds with a larger reach for a finger (fewer on a small
  thing on touch). A text's sides change its width (the lines stay as they are until round 3's re-breaking); its
  round handle turns it (15° steps, held at 90°); a picture's corners keep its proportions (Shift, or the panel's
  "keep its proportions" off, stretches it); a figure's or a group's corners scale everything in it, text and
  formulas too (an option's letter is the paper's and keeps its size). A label under the box gives the size or the
  angle as it changes.
- **Touch**: a tap picks, a drag moves what is picked (anywhere else it scrolls); a pinch zooms the question; two
  fingers tapped undo, three redo; a bar at the foot gives the keys a finger lacks (Shift, Free for Alt, Straight).
- **Undo**: one step per drag, resize, turn, paste or group; a run of arrow presses is one step.

**Picks** (the user, 2026-10-17): **click again**, with one addition: while a group is picked, the part of it a click
would now pick is outlined under the pointer; **snapping on by default**; **snapping to the printed place** (since
then on each axis by itself, so a thing moved straight down stays in line with where it was printed, "In line with
where it was printed"; both at once, "As printed"); **the handles as they are**. Levels and Direct are dropped (Ctrl
or Cmd with a click still goes to the deepest thing, Alt with a click to the next one under it). A move no longer
puts the page back at its top (the sheets are drawn again aside and put in at once).

**The touch keys** (picked by the user, 2026-10-17: **Pick several in the toolbar**; the key bar removed). The user
found the key bar's names unclear and asked for better ways; the two compared:
- **Pick several in the toolbar** (recommended): one button, for mouse and finger alike, as the site's Select modes in
  Browse and My library: on, each tap or click adds a thing or takes it away, a strip over the question says how
  many and has Done (Esc too). No key for snapping off (the toolbar's Snap) or for straight lines: the snapping holds
  a straight move (in line with the printed place, the column, the other things), and a second finger held on the
  screen while dragging keeps it straight (Keynote's way); a picture's stretching is the panel's "keep its
  proportions". Nothing floats over the question.
- **A bar of keys** at the foot (Affinity's Command Controller), named for what they do: Pick several, No snapping,
  Straight line.
Others looked at and not offered: Illustrator's puck (one control held by the other hand: least discoverable),
gestures alone (Affinity's finger holds, Procreate's taps: invisible).

## Round 3: text and formulas (2026-10-17)

On the page and the picking chosen. A picked text clicked again is typed in where it was clicked (a double click: the
word picked); Done, Esc or a click anywhere else ends it; Add › Text makes a text and types in it at once, Add › Formula
makes a formula. The concepts, two choices switched in the prototype's bar:

- **Typing**:
  - **Drawn caret** (the plan's way): a hidden field takes the keys and the on-screen keyboard; the editor draws the
    caret, the selection and, on touch, its own handles (a long press takes a word) from the layout engine's positions,
    so what shows while typing is exactly what prints. No autocorrect, word suggestions or dictation.
  - **Browser's own**: while typed in, the text is an editable copy of its own lines, each where the printed one is,
    so the browser's caret, selection handles, magnifier, spelling, autocorrect and dictation work; every change is
    still the editor's (it re-breaks the lines and draws the copy again). The copy is the browser's drawing of the same
    lines, so it may sit a fraction differently while typed in. (The research's question: which feels right on an iPad.)
- **Formulas**, first two concepts (LaTeX and keys; numbers in place, a number in a formula changed where it is),
  then, at the user's word (2026-10-17: "I don't want users to have to know latex and editing the raw latex should be
  a side option... If the latex editor is easy enough to use there is no need for the numbers in place editor"), one:
  **a visual editor, MathLive**. The visual editors looked at: MathLive (MIT, maintained, 0.110 in June 2026, its own
  touch keyboard), MathQuill (Desmos's, MPL, less of LaTeX), MathType Web (Wiris: needs Wiris's services and a
  licence; out for a free static site). A formula is typed as it looks ("/" a fraction, "^" a power, "_" below; the
  keys under it for shapes, signs and Greek letters, drawn by MathJax; MathLive's keyboard on a touch screen); "Prints
  as" under it is MathJax's drawing; the LaTeX is folded away at the foot. Checked on the test set's 198 formulas:
  MathLive gives back the LaTeX of what is not changed as it was (192 the same string, all 198 drawn the same), so a
  formula opened and closed is untouched; a digit typed over changes only that digit's glyph in 118 of 119 (the other:
  the digit's own numerator centred again). MathLive does not know \prescript (the bank's 13 nuclide formulas) or the
  bank's "½" (one character, as printed; MathLive would make a full fraction of it): a nuclide goes into the field as
  scripts on an empty base ({}^{A}_{Z}X, its numbers editable) and back as \prescript, and ½ as a macro. MathLive is
  865 KB with its fonts, loaded with MathJax the first time a formula is opened.

The same in both, what the round also shows:
- **The text's tools** take the toolbar's row while typing: Done; bold, italic, underline; raised (Ctrl+.) and lowered
  (Ctrl+,); a formula at the caret (Ctrl+M); symbols as the papers print them (× · − ± ° Ω μ λ θ Δ π ρ ≈ →, and ⁻¹ ² ³ as
  raised digits); alignment; typing aids; undo and redo; and a note (an aid's hint, or what the text now runs into).
- **Typing aids** (on by default): "." between digits is the paper's decimal point (each question's own text says
  which; else its paper: every paper to 2020 prints "·", from 2022 "."); ^ starts a raised run and _ a lowered one, to
  a space (typed twice: the character); "-" in a raised run is the papers' minus; "3 x10^" is "3 × 10" with a raised
  power. Ctrl+Z after an aid puts back what was typed.
- **Lines**: re-broken from the one typed on, at the text's width (its right edge dashed), stopping where they meet the
  stored breaks; lines before it never change. Where the paragraph's lines fill the width as printed (the papers in
  their own font), the edited line pushes and pulls words; where they do not (the papers re-set in sqa-font keep their
  printed breaks), a line keeps its break while it fits and only one that no longer fits pushes words on. A line may
  run 1 pt past its width (stored lines are up to a few tenths over: the browser's widths and the PDF's), and a
  paragraph typed back to what it was takes back its lines. Checked on the test set: a digit changed moves nothing in
  87 of 87 paragraphs; a word typed and taken out again leaves all 12 several-line paragraphs as stored. A printed line
  that wrapped without a space before its break (the data often has none) keeps the words apart when lines join; a
  re-broken line is written the way the text stores them (with or without that space).
- **Enter** starts a paragraph, Shift+Enter a new line; Backspace at a paragraph's start joins it to the one before.
- **What the text runs into** that it did not as printed (a figure, another text) is outlined and named in the toolbar;
  nothing else moves.
- **MathJax** loads the first time a formula is opened (MathJax 4's TeX input and SVG output with the Termes font, 3
  MB, no menu or speech), tuned as the converter tunes it: a formula typeset in the editor is drawn as the bank's are
  (34 of the test set's formulas typeset again: the same sizes, the same drawing).
- **Speed**: a keystroke takes 5-9 ms on the test set's largest piece (Chromium and Firefox on a laptop), only the
  edited text drawn again.

**Picks** (the user, 2026-10-17): **the browser's own caret** ("works much better on safari and on Firefox supports
spell check"; the drawn caret removed); **the visual formula editor** (its hint line removed); **the typing aids** as
they are; **the text's tools in the toolbar's row**, and, at the user's word, **a compact bar of them by words
highlighted** (bold, italic, underline, raised, lowered: above the words with a mouse, below them on a touch screen,
where the system's own menu is above; its keys act on the press, so the highlight stays).

## Round 4: tables and options (2026-10-17)

On the page, picking and typing chosen. The test set has 7 tables (5 in the stem of a "which row" or written
question, 2 in parts; 3 to 7 rows, 2 columns, every one with its lines as segments) and 14 multiple-choice
questions (10 with options as groups of a letter and what it holds, two of them "which row" tables set row by row;
4 with a "which row" table and its letters beside it). The concepts, two choices switched in the prototype's bar:

- **A table's tools**:
  - **Bars round it**: a bar over each column and beside each row of the picked table; a bar picks its column or row
    and then holds its menu (insert left or right, above or below; the same widths or heights; delete); a grip at the
    corner moves the table (the header bars of Keynote and Google Slides on an iPad: docs/editor_research.md).
  - **In the panel**: the page as it is; the rows and columns among the panel's buttons (above, below, delete; left,
    right, delete).
- **The right answer**:
  - **On the page**: a mark beside each option's letter (a "which row" table's letters too), the answer's filled; a
    click on one makes it the answer.
  - **In the panel**: the marking under the question and the picked option's panel ("The right answer"), as round 1.

The same in both, what the round also shows:
- **A table picked** shows its lines: the drawn ones and, dashed and faint, the places it could draw one (a line
  inside a merged cell is not one). A tap or click on a line draws it or takes it away (the papers' tables draw some
  lines and not others); a drag on a line resizes the columns either side (the outer one: the table), its size shown
  as it moves.
- **Cells**: the picked table clicked again picks the cell under the pointer; a drag across cells, or Shift and a
  click, several (a merged cell cut by the range takes the range out to its edges). A click on the picked cell types
  in it (its text, or a new centred one); Tab goes to the next cell (while typing too: it types in the next), Esc goes
  back to the cell and then the table (Tab never adds a row: after the last cell, the first); Delete empties the
  picked cells.
- **The panel** for a table: its size in rows and columns, the picked column's width and row's height in points, the
  lines of the picked cells (or the whole table): all, outside, inside, none; merge (what the cells held kept where it
  is) and split (the lines drawn again), the same widths. The right-click (or long-press) menu has insert, delete,
  merge and split.
- **Add › Table** makes three columns and three rows, every line drawn.
- **Swap**: an option picked can swap what it holds with another option's ("Swap what it holds with" B, C...): the
  letters stay as printed, the right answer goes with its contents (undo on the toast).
- Esc after typing in any text leaves it picked (it went up a level too, a round 3 slip).

**Picks** (the user, 2026-10-17): **bars round the table** (the panel's rows and columns removed); **the right answer
in the panel** (the marking under the question and the option's panel; the marks on the page removed); **swapping
an option's contents** is the way to reorder options (the letters as printed). Still to try on a real tablet: lines
tapped directly (their target is 12 px, so in a short row a tap meant for a cell can take a line away; undo puts it
back).

## Round 5: the details and My questions (2026-10-17)

On the editor rounds 1 to 4 chose. The prototype now keeps your questions in the browser (localStorage; the site
will use IndexedDB): copies of the bank's questions and new ones, each with its last 10 versions. The details' fields
are the bank's classification's (`shared/classification/fields.md`): for each marked part (a multiple-choice
question is one) its marks, topic, the skills it also tests, kind, routine or non-routine, challenging, the
relationships used, the parts it depends on and what a paper prints for them when they are left out; for the
question its summary (its card, and what search finds), whether it is on the course and (multiple choice) the
answer. The question's own topics, unit, kind, relationships, marks and demand follow from its parts' (as the
classification makes them). The concepts, two choices switched in the prototype's bar:

- **The details**:
  - **In the panel**: the Question tab holds what is the question's, then a card for each part, the one last worked
    on open (a line under each closed one says its marks, topic, kind and demand); in the open card the fields, then
    moving the part, adding a part after it, removing it. (Kahoot's and Learnosity's side panels; the plan's.)
  - **On the page**: each part's bar over its sheet holds its details as chips: the marks as a stepper, topic, kind
    and demand as small selects (the device's own picker on a touch screen), the relationships and what it uses as
    buttons opening a small editor, and "more" (skills, challenging, moving, adding, removing); "Add a part" under
    the last part. The panel keeps what is the question's. (Microsoft Forms' points on each item.)
- **Saving**:
  - **Save button** (the plan's): nothing is kept until Save, which makes your copy the first time; what is not saved
    is kept as a draft, so a reload or a closed tab puts it back (said, with Discard; Undo takes it out too); Cancel
    discards it after asking. Each save keeps a version.
  - **As you go** (Docs, Canva, Figma): every change is kept a moment after it is made ("Saving…", then "Saved in My
    questions"); the first change of a bank question makes your copy; Done leaves; how it was each time you came back
    to change it is kept as a version; a copy made this time and left as the bank has it is not kept.

The same in both, what the round also shows:
- **Parts**: added (after a part, at its level; typed in at once, with an empty marking row in the course's columns),
  moved up or down, removed (Undo on the toast). Labels are always as printed ((a), (i), (A)) and follow the order:
  the others are lettered again, and their pieces, marking rows, slots and what depends on what follow; a part's
  label goes with the first piece it heads ((a)'s with (a)(i)'s). Checked: (c) moved up is (b) with its marking, and
  the old (b) with what it uses is (c); (a)(i) removed, (a)(ii) is (a)(i) and carries (a)'s label.
- **What is missing** (the plan's: marks, a part's marking, an answer) is listed at the top of the Question tab (a
  click shows the part), said when saving, and badged on the question's card.
- **Given**: what a paper prints for the parts a part depends on is typed the typing aids' way ("^" raised to a
  space, "x10^" a power of ten, "." the paper's decimal point) and shown as it prints.
- **Versions** (in the editor's bar): now, the last 10 versions, and the bank's question; each can be shown
  (read-only, as Show original) or gone back to (a change like any other: undone by Undo, kept by saving).
- **The bank's question changed** since your copy was made (the prototype pretends, from its bar): said over your
  copy in the editor and on its card, with "Show the bank's question"; nothing is merged.
- **Browse and the builder**: a question you have a copy of offers "Edit your copy" and "Edit another copy"; from the
  builder, a copy saved is the paper's (deleting it asks first, naming the paper).
- **My questions** (From: My questions, or leaving the editor): yours as My library lists them (cards with the
  picture, "your copy" or "your own", the topic, marks and when changed; Edit; Duplicate, Download as a file,
  Delete with Undo), New question (multiple choice: five options A to E; written: a part (a) and its marking; in My
  questions at once and typed in), and a line saying they are kept in this browser only (on Safari: cleared after 7
  days without a visit, unless on the Home Screen) with **Download a backup** (the plan's bank file, every question
  with where it came from). The first save asks the browser to keep the site's storage.
- An empty text shows where its words go ("Type here", "Option C") and stays when left empty if it is an option's or
  a piece's only text; a text made by Add › Text and left empty still goes.

**Picks** (the user, 2026-10-17): **the details in the panel** (the chips on the page removed), **the Save button**
(saving as you go removed), and no "On the course" field (the user: not needed). With that the design was complete.

## Built (2026-10-17)

The editor is a page of the website, `#edit.<id>` (`site/js/editor.js`, `edmaths.js`, `edtext.js`, `edtables.js`,
`eddetails.js`, `edpage.js`; `site/css/editor.css`), as the five rounds picked, and your own questions are kept in the
browser (`site/js/bank.js`, IndexedDB). What building it settled:
- **The way in**: a question's page and the question opened over Browse's results (Edit a copy, or Edit your copy and
  Edit another copy when you have one), each question in the builder (its tools), My questions (Edit on each card, New
  question); the way back names where it was opened from. A phone gets a word: editing needs a bigger screen.
- **Your questions** are the course's questions as the bank's are: a question's page, Browse (its "Your own questions"
  filter, in Yours: shown in place of the bank's), Practice and the builder take them. A copy holds its drawings itself
  (data URLs), so it stays as it is whatever happens to the bank's question; each index entry carries its question's
  version (`v`, site/build.py), from which a copy knows when the bank's question has changed.
- **Saving**: the first save of a bank question makes the copy and the address names it (a reload opens it); a draft is
  written as changes are made (leaving the page by any way keeps it; opening the question again puts it back, with a
  word and Discard); Cancel discards it after asking. Opened from the builder, a copy saved takes the original's place
  in the paper (its parts, space and page breaks); opened elsewhere while the paper has the original, the editor asks.
- **My questions**: cards from the bank (a badge when something important is missing, a word when the bank's question
  changed), with Open, Edit, Add to the paper, Duplicate, Download as a file, Delete (a question a paper uses: asked
  first, then out of the paper too; Undo); Select for several; Import (questions and bank files); a backup to download.
- **Not built**: drawing shapes (lines, arrows, boxes: no round designed them; the toolbar has no Shape), importing
  paper files, saved papers kept in the browser (still the builder's samples).
- **Tests**: `npm test` walks the editor briefly (a copy edited and saved); `npm run test:editor` walks the whole of it
  (92 checks, Firefox and Chromium).


## Round 6: where an added thing goes (2026-10-17)

The user, on the built editor: "When you add something using the toolbar buttons, there should be an option for where
you want to add it." Until then, Add put it at the end of the piece the user last picked something in (or the stem),
which nothing on the page named. The prototype was the website itself with a bar of its own on top
(`design/editor/build.py --serve`, port 8101), switching three concepts:

- **Click where it goes**: Add › Text (or Formula, Picture, Table) waits for a click or tap on the page; it goes
  there, in whichever part or marking row that is. A strip under the toolbar says so (Esc or Cancel lets go; the same
  button again too), the button stays pressed, and with a mouse an outline follows the pointer where it would go
  ("Text here"), snapping to the part's text edge as a move does. (PowerPoint and Google Slides: a text box, then a
  click on the slide.)
- **Into a part**: the toolbar's Add group starts "Add into [part]": the part last picked in, or any other chosen there
  (every part and marking row is listed, in order). It goes at the end of that part, at its text edge, and the page
  scrolls to it. (Google Forms: a new item goes after the one picked.)
- **Drag it in**: the toolbar names the part a click adds to ("Add to (a)(i)", at its end), and a button dragged onto
  the page (a mouse or a finger) puts it where it is let go: a chip with the pointer, the outline where it would go.
  (Canva: a click adds an element, a drag puts it where it is let go.)

The same in all three: a new text is as wide as the room left in its column (a marking row's: in its cell) and is typed
in at once; a new formula opens its editor first, then goes where it was put; a picture asks for its file.

**Picked** (the user): "Click where it goes but instead of clicking exact position, it should snap to after or before
text (in logical positions). Also in tables when you select a table row or column clicking you should be able to click
anywhere in the row to open options instead of just in the centre where the 3 dots are." Built so (2026-10-17):
- A click or tap goes to the nearest place between what the piece holds, never the exact point: before or after a row
  of it (things side by side, such as a text and a figure beside it, are one row). The new thing goes at the piece's
  text edge (in a marking row, the text edge of the column clicked) and is as wide as the room there. What comes after
  it moves down to make room and keeps its gap (the gap above the new thing is the gap that was there, 8 pt at most);
  a question's number and a part's label stay at the start. With a mouse, a line on the page shows the place; the
  strip under the toolbar says what to do (it named the place at first, "Text after “…is shown.”": not needed, the
  user said). One undo takes it away and puts the rest back.
- A picked column's or row's bar: a click anywhere on it opens its menu (the ⋯ stays as a hint).
- Into a part and Drag it in were removed, and the prototype with them.
- The toolbar starts with the four Add buttons, without the "Add" before them (it looked odd, the user said): their
  icons and names say what they add, as Keynote's toolbar does; each button's tip says "Add a text, then click where
  it goes".

## Later: tables (2026-10-17)

The user: "You should be able to click a plus button on the side of tables to add a row or column. Also should be
able to drag columns to rearrange them." Built without a round (what and where were said):
- A picked table has a strip with a plus along its right side and one along its bottom (beside the bars round it,
  as Notion's tables have): a click adds a column at the right end, or a row at the bottom, as wide or high as the
  last, and picks it.
- A column's bar dragged sideways moves the column: a copy of the column as it prints goes with the pointer and a
  line shows the boundary it goes to (the one nearest the copy's middle). What its cells hold and the lines across it
  go with it; the outer edges stay; between two columns the move puts side by side, a line is drawn where either had
  one. A column a merged cell runs across says to split it first; a boundary inside a merged cell is not a place.
- Rows too ("Yes add row dragging too"), a row's bar dragged up or down, the same way. In a "which row" table the
  letters stay where they are ("Don't move the row letters": 26 tables have them in their first column, 37 beside
  the table) and the right answer goes with its row, as when options swap what they hold; the copy that moves shows
  no letter.
