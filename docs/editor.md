# The question editor

A page of the website (`/<course>/edit/<id>`: `site/js/editor.js`, `edmaths.js`, `edtext.js`, `edtables.js`,
`eddetails.js`, `edparts.js`, `edpage.js`; `site/css/editor.css`) where a question is edited as printed and kept in the browser as
your own (`site/js/bank.js`). It was designed in rounds of clickable concepts drawing real questions, the user picking
from each (2026-10-17); the picks are below with what was turned down. Devices: desktops,
laptops and tablets (current Chrome, Edge, Firefox, Safari); phones view and practise only (the page says so).

## The way in, and what a save does

- **Edit** on every question: its page (which Practice opens too), the question opened over Browse's results, each
  question in the builder (its tools), each of yours in My questions. A bank question's says "Edit a copy" (or, when
  you have one, "Edit your copy" and "Edit another copy"); yours "Edit". The way back names the page it was opened
  from.
- A bank question is edited as a copy: the first save stores it as your own (`local-…`, with `derived_from`: the bank
  question and its version), and the address names the copy. Opened from the builder, the paper's item then points at
  the copy, keeping its parts, stated results, answer space and page breaks; opened elsewhere while the paper being
  built has the original, the editor asks whether to swap it in.
- One of yours is edited in place: a save overwrites it and keeps a version (the last 10 are kept).
- A copy is no longer the original: wherever it is drawn, a very small, faint line under it (and under its scheme)
  says it is modified from an original © Qualifications Scotland; a paper built lists such questions at its end
  instead (`docs/website_design.md`). A question made from scratch has no line.
- A new question: New question in My questions, multiple choice (an option for each of the course's letters) or
  written (a part, (a), and its marking row); it is in My questions at once and typed in.
- Saving is explicit: Save or Ctrl+S. What is not saved is kept as a draft as you work, so a reload or leaving the page
  loses nothing (opening the question again puts it back, with Discard); Cancel discards it after asking. The page
  says "Unsaved changes" or when it was last saved.
- Nothing is required to save, but a question saved without something important (marks, an answer, a part's marking
  row) shows a warning on its card and in the editor. When the bank's question has changed since it was copied, the
  editor and the card say so, with the bank's version to look at; nothing is merged.

## The page

- Under the site's bar, the editor's own in two rows (round 7): the way back, the question's name and its saved state,
  Show original, Versions, Cancel and Save; then the tools in named groups: **Add** (Text, Formula, Picture, Table,
  each icon with a plus on its corner and then a click where it goes; Part, below), **Edit** (undo, redo, duplicate,
  delete), **Arrange** (Pick several, group, ungroup), **View** (snapping, zoom). While text is typed in, the text's
  tools take the second row, saying what is typed in ("Typing in (a)(ii)").
- At the left the sidebar, the question's parts (below, "Parts"); ‹ folds it away to a strip.
- In the middle, over the question, its details folded to a line (below), then the pieces at print scale, in order,
  each under its name (a click on it picks the part; "(a) ›" before a piece that prints a lead-in's label too), each
  part's marking row right under it (a multiple-choice question's answer under it). The part worked on is outlined.
- At the right the panel, only what is picked: the selection's properties (position and size in pt, rotation; a
  text's size, spacing and alignment; a table's sizes, lines, merge and split; an option's right answer and swapping
  its contents), with "In (a)(ii): its details" over them; or a part's details, a part picked by its name or its row;
  with nothing picked, a word on what to do.
- Below 1200 px wide the panel opens over the page from Properties; below 900 px the sidebar too, from Parts.

## Picking and moving

- A click picks the whole thing (a figure, an option, a table); a second click on it picks its part under the pointer
  (a label in a figure, a cell), and its other parts then take one click each until a click outside it. While a group
  is picked, the part a click would pick is outlined under the pointer. Ctrl or Cmd with a click goes to the deepest
  thing; Alt with a click to the next one under it; Esc goes back out.
- Shift-click adds or takes away; a drag on the paper draws a rectangle (what it holds wholly is picked); on touch,
  **Pick several** in the toolbar (each tap adds or takes away; a strip says how many, with Done). Picked together,
  things move together, line up and group (Ctrl+G; Ctrl+Shift+G ungroups).
- A drag moves (a finger picks first, then drags what is picked: a drag elsewhere scrolls); the arrow keys move by
  0.5 pt (Shift: 5 pt); Delete; Ctrl+C, X and V, also between pieces and questions.
- Snapping is on (Snap in the toolbar; Alt for one drag): to the other things' edges and centres, text baselines, the
  piece's column, and to where the paper printed the thing, on each axis by itself; guides show what snapped.
- Handles: small squares for a mouse, larger rounds for a finger. A text's sides change its width (its lines are
  re-broken); its round handle turns it (15° steps, held at 90°); a picture's corners keep its proportions (unless
  "keep its proportions" is off); a group's corners scale everything in it, text and formulas too.
- The menu (right click or a long press): what is under the pointer, then cut, copy, paste, duplicate, group,
  ungroup, delete. Undo: one step per drag, resize, turn, paste or group; a run of arrow presses is one step. Touch:
  a pinch zooms; two fingers tapped undo, three redo.
- **Adding** (round 6): Text, Formula, Picture or Table arms the button; a click or tap on the page puts the new thing
  at the nearest place between the rows of that piece (never the exact point: before or after a row; things side by
  side are one row), at the piece's text edge (in a marking row, the column clicked), as wide as the room there; what
  comes after moves down keeping its gap; the part's label stays first. A line shows the place, the strip under the
  toolbar says what to do; Esc or the same button lets go.

## Text and formulas

- A picked text clicked again (or double clicked, or Enter) is typed in. While typed in, it is an editable copy of its
  own lines (contenteditable, each line where the printed one is), so the browser's caret, selection handles,
  magnifier, spelling and dictation work; every change still goes through the layout model, which re-breaks the lines
  from the edited one at the text's width until the breaks meet the stored ones (a line may run 1 pt past its width;
  a paragraph typed back to what it was takes back its lines). A keystroke takes 5-9 ms on the largest pieces.
- Keys: Enter a new paragraph, Shift+Enter a new line; Backspace at a paragraph's start joins it to the one before;
  Ctrl+B, I, U; raised and lowered (Ctrl+. and Ctrl+,); Ctrl+M a formula at the caret; in a computing course, Code sets
  the words in `sqa-code` (a run's `font: "code"`; on words in the older papers' Times, `font: "serif"`, it sets them
  as text). Words highlighted bring a compact bar (bold, italic, underline,
  raised, lowered: above them with a mouse, below on a touch screen). A course without skills topics or relationships
  (Computing Science) shows neither among a part's fields.
- Typing aids (on): "." between digits is the paper's decimal point (the question's own text says which, else its
  paper: "·" to 2020, "." from 2022); ^ raises and _ lowers to a space; "-" in a raised run is the papers' minus;
  "3 x10^" is "3 × 10" with a raised power. Ctrl+Z after an aid puts back what was typed.
- What a text now runs into that it did not as printed (a figure, another text) is outlined and named; nothing else
  moves (a text that grows does not push what is below). Its piece (or marking row) grows to hold it as it is typed and
  shrinks back as far as its printed height: a piece is drawn as tall as its lowest object (2026-10-18).
- A formula is one chip in its line; a click opens **MathLive**, a visual formula editor: typed as it looks ("/" a
  fraction, "^" a power), keys for shapes, signs and Greek letters, MathLive's keyboard on a touch screen; under it
  what it prints as (MathJax); the LaTeX is a side option, folded away. MathLive gives back the LaTeX of what is not
  changed, so a formula opened and closed is untouched; the bank's `\prescript` and "½" go in and out converted.
  MathJax (tuned by the converter's module, `core/mjtune.js`) and MathLive load the first time a formula is opened.
- A formula keeps its own spacing, arrow length and number size where the paper set them otherwise
  (docs/data_format.md: `rel`, `bin`, `arrow`, `num`). Picking an = (or ≈, <, →) in the field, or putting the caret by one, shows "Space around =": − and +
  (0.05 em a step, for every relation in the formula) and Standard (the papers' spacing on the whole); an arrow also
  "Arrow length" (0.1 em a step, every arrow in the formula, as long as printed: `arrow`); a +, −, × or ± the same
  for the binary operators; a digit, "Numbers": Smaller (MathType's 11 pt in 12 pt) or Full size. By the caret
  between two (an = and a digit), both show. "Prints as" shows the change at once; Done keeps it, Cancel leaves the
  formula as it was.
- **This formula** (folded under the field, 2026-10-25): the whole formula's settings as the converter fitted them to
  the paper. "Set as" the paper's or the scheme's equation style (`eq`, where the question has both); steppers for
  its scripts' share (`ss`), its scripts' scripts' (`ss2`, while not ss²) and its height (`sy`, drawn squashed or
  stretched), each with Standard; "Digits" house or serif and "Upright letters" serif or house (`digits`, `letters`).
  A value back at what the style gives is not stored. A new formula in a marking row takes the scheme's equation
  style.
- **Symbols** (the text bar's button), in three rows: signs and units; a reaction's arrows, ⇌ → ← ↔, typed as text as
  the papers set chemistry's equations; a step's number, ① to ⑳.
- A part printed in another part's frame (a merged marking row: `docs/schemes.md`) is edited under its first part;
  the parts panel's warnings read a merged part's marking from that row.

## Tables and options

- A picked table shows its lines (drawn, and dashed where it could draw one); a tap or click on a line draws it or
  takes it away; a drag resizes the columns or rows either side. Bars run over its columns and beside its rows: a
  bar picks its column or row, and a click anywhere on it then opens its menu (insert either side, the same sizes,
  delete); a bar dragged moves its column or row (what its cells hold and the lines across it go with it; the outer
  edges stay; not one a merged cell runs across). Strips with a plus along its right side and bottom add a column or a
  row. A grip at the corner moves it.
- Clicked again, it picks the cell under the pointer (a drag or Shift-click: several); a click on the picked cell
  types in it; Tab goes through the cells (never adding a row); Delete empties them. A new table: three by three,
  every line drawn.
- Multiple choice: the right answer is chosen in the panel (the marking under the question, or "The right answer" on
  a picked option). Options are reordered by swapping what they hold: the letters stay as printed and the answer goes
  with its contents. In a "which row" table the letters stay where they are and the answer goes with its row.

## Parts

The sidebar (`edparts.js`, round 7) lists the parts as a tree: a compact row a part, its label at its level ("(a)",
"(i)", "(A)") in that level's colour, tree lines joining it to the part it is under, its marks (a lead-in's fainter:
its sub-parts'); a lead-in folds; the row of the part in view is marked as the page scrolls; Question at the top picks
the question. Pointing at a row shows its tools (on a touch screen the picked row shows them, and its grip): move up,
move down, out a level, in a level, + a part after it, ↳ a sub-part under it, ⋯ (the same, duplicate, delete); each
says what it makes of the part ("In a level: it becomes (a)(iii)"). A right click or a long press opens the menu.
A row dragged (anywhere on it with a mouse; by its grip with a finger) moves up or down for its place and a step left
or right for its level, at most one deeper than the part above it and never past (A): the rows open a gap where it will
go, the gap names the label it will have, and the other rows show the labels they will have, those that change
marked. Keys on a row: Alt+↑ ↓ move it, Tab and Shift+Tab change its level, Enter picks it. Add a part at the end is
the list's last row.

The toolbar's **Part** shows every place a part can go: on the page between the parts, the part in view kept where it
is on the screen, and in the sidebar, each gap a dashed line opening on hover (a tap) to its places; each place at its
level names the label the new part will have and what the part it pushes on becomes ("(a)(v) after (a)(iv)", "(a)
before (a): it becomes (b)", "(a)(ii)(B) under (a)(ii): it becomes (a)(ii)(A)"). A click puts it there, typed in at
once; Esc, Cancel or Part again lets go.

Every change follows the same rules: the labels are lettered again from the tree; a part moved to another level takes
that level's indent (its text and drawings; the question's own indents, else the house grid's), its label and those
of the lead-ins it prints are placed again at their level's place, and its marking row's labels go to their level's
cell (two in one cell one under the other; the question's number in the first row); a label printed as before keeps
its exact place. A marked part getting its first sub-part is split: its text, marks, classification, answer space,
what it uses (and what uses it) and marking become the (i), the part a lead-in whose label the (i)'s piece prints. A
new part has no marks yet (one of the things to finish). After any change the rows slide to their new places, the part
changed flashes (its sheet on the page too) and each row whose label changed says for a moment what it was ("was
(ii)"); one undo step takes it back.

## The question's details

Over the question, a line saying what it has (its marks, unit, summary, what is left to do; a multiple-choice
question's answer) opens in place (round 7) into its details: type, marks and unit; the right answer of a multiple-choice
question (and its labels); the summary; what is missing, a click picking the part; Show the original, Reset; then every
part's details in a table: marks, topic, kind, routine or not, challenging, and a row's ⌄ for the relationships used,
the skills and the parts it uses. A part picked (its name on the page, its row) shows its details in the right panel:
marks, topic and skills, kind, routine or not, challenging, relationships, the parts it uses and what a paper prints
for them (typed the typing aids' way and shown as it prints); a lead-in's lists its sub-parts.

## Original and versions

Show original swaps the bank's question (drawn from its objects) in until pressed again. In a course shown as printed
(AH Mathematics: `docs/data_format.md`, "Originals") it shows the question as the paper prints it, the original every
other page draws, and opening a question there (or a copy of one) says first, in a window, that the editor works on a
version a program read from the paper, which with this much maths can have mistakes, and to compare it with the
original (Show the original, or Edit); the editor fetches the paper's formulas and drawings then (its edit file). A
copy saved is the converted question as edited, without the originals. Versions lists now, the last
10 saved versions and the bank's question; each can be shown the same way or gone back to (a change like any other:
Undo takes it back, Save keeps it).

## The design rounds' picks, and what was turned down

1. **The page**: a page of the site with the editor's bar and toolbar and the panel at the right; the marking under
   each part. Turned down: floating tools with a drawer; a window over the page; the marking as a tab or beside each
   part.
2. **Picking and moving**: click again; snapping on by default, to the printed place on each axis; the handles as
   they are; Pick several in the toolbar for touch. Turned down: levels (double click to go in), direct (the deepest
   thing first); a bar of keys at the foot for touch; gestures alone.
3. **Text and formulas**: the browser's own caret (it works much better on Safari, and Firefox spell-checks);
   MathLive, LaTeX a side option ("I don't want users to have to know latex"); the typing aids; the text's tools in
   the toolbar's row and a compact bar by highlighted words. Turned down: a drawn caret; LaTeX with keys; numbers
   edited in place.
4. **Tables and options**: bars round the table; the right answer in the panel; swapping an option's contents.
   Turned down: rows and columns in the panel; marks beside the letters on the page.
5. **Details and saving**: the details in the panel; the Save button with drafts; no "On the course" field. Turned
   down: details as chips on each part's bar; saving as you go.
6. **Where an added thing goes**: click where it goes, snapped to a place before or after a row; the toolbar starts
   with the four Add buttons, without an "Add" label (a plus on each icon instead, 2026-10-18); a click anywhere on a picked column's or row's bar opens its
   menu. Turned down: adding into a chosen part; dragging a button in.
7. **Later, asked directly**: plus strips to add a column or row; columns and rows moved by their bars, the "which
   row" letters staying put ("Don't move the row letters").

8. **Round 7 (2026-10-21, built the same day)**: the user found adding and rearranging parts "a complete mess", the panel's two tabs
   unwanted (it should hold only what is picked, the question's details going elsewhere) and the bars hard to
   follow. Picked: the parts in an **outline** at the left, and the bars as **two rows** (the question's row, then the
   tools in named groups: Add, Edit, Arrange, View). Turned down: the parts on the page (a part's bar, + between
   parts) and in a Parts view of cards; one bar, and the tools floating at the foot. The new rules for the parts go
   with it: labels lettered from the tree, a part moved to another level taking that level's indent, its labels
   placed again in the pieces and in the marking rows' cells (a label printed as before keeps its place), a part's
   first sub-part splitting it (its text, marks and marking becoming the (i)), drags at most one level deeper than
   the part above. **Round 7b**: picked for the question's details the card over the question with every part's in a table,
   **folded** to a line that opens in place (a part's details show in the right panel when the part is picked); for
   the sidebar **compact** rows, a row's tools showing **on hover** (the user's idea; on a touch screen, on the picked
   row), dragged anywhere on the row. Turned down: the card always open, the details in the sidebar's top; rows with
   first words or pictures; a handle and a menu on each row, a toolbar, + between rows. **Round 7c**: picked **tree lines**; the user asked for a clearer sign of where a moved part goes ("you can't
   tell if something has swapped"), both "add a part after" and "add a sub-part" on a row, colour and style choices,
   and no horizontal scroll in This question. **Round 7d**: while a part is dragged the rows open a gap where it
   will go, showing the label it will have, and the other rows show the labels they will have (those that change
   marked); after any move the rows slide to their places, the moved part flashes (its sheet on the page too) and each
   relabelled row says for a moment what it was; a row's tools add a part after it (+) or a sub-part under it (↳); This
   question takes the page's whole width, its table's columns sharing it.  Picked: **level colours** (each level's labels in a
   chip of its colour, the lines tinted to match). Turned down: ink, unit colours, cards, contrast, marks bars.
   **Round 7e**: the toolbar's Part says where the new part goes (the user's ask): picked **click a place** (every
   place a part can go, each at its level and named by the label it will have, "(a)(v) after (a)(iv)", "(a) before (a):
   it becomes (b)", "(a)(ii)(B) under (a)(ii): it becomes (a)(ii)(A)"; Esc lets go); turned down: a list of the places.
   **Round 7f**: in the sidebar each gap is a dashed line opening to its places on hover (a tap on a touch screen); on
   the page the places show between the parts and the part in view stays where it is on the screen as they come and
   go. Built into the site (2026-10-21); the prototype (`design/editor/`) removed, git keeps it.

Open: tapping a table's lines directly on a real tablet (12 px targets in short rows; undo puts a line back) is to be
tried on one.

## Not built

Drawing shapes (no round designed them: no Shape button), dragging objects from one piece to another (cut and paste
instead), editing a drawing's paths, importing paper files, and maintainer mode (editing a bank question in place and
saving it into the course's content through the development server, planned for fixes before the site is public).

**Rendering settings still to be made editable** (the user, 2026-10-19: every per-formula or per-character rendering
setting the converter sets must be changeable here; listed as they are added, built later). Each is kept through an
edit already (`FX_SETTINGS` in edtext.js), only without a control:

- `digits` (a formula's digits' face: "serif" for Times's, as the Word schemes print them; else the house font's,
  MathType's Trebuchet). A toggle by "Numbers", beside its size.
- `letters` (its upright letters' face: "sans" for the house font's, as a formula typed in Trebuchet prints them;
  else Termes's). A toggle beside `digits`'.
- `ss` (its scripts' share of its size): set by the converter from the printed scripts; no control yet.
- `sy` (its vertical scale: a formula printed squashed or stretched, drawn so): set by the converter where its look
  passes only so; a "Height" control, or reset to 1, is still to come.

(Choices written in the LaTeX itself, a bracket's size `\big`, an operator's `\mathop{\displaystyle\int}`, a
letter's `\mathbf`, a label's `\textstyle`, an augmented matrix's `array{ccc|c}`, are changed with the formula's
LaTeX and need nothing more. A labelled arrow's length is `arrow`, which the editor already changes.)


**Text: decided 2026-10-23, still to build** (the user's decisions; the converter and the page's drawing already
follow them: docs/data_format.md). The converter's fine-tuning is hidden data, and the editor's controls follow
InDesign's, minimally: no tracking, kerning or word-spacing control.

- **Tracking** (`track`, the paragraph's and a run's where it differs) is kept through edits, as InDesign keeps it
  (`rebreak.js` carries it with each character's style). Typed text takes the tracking at the caret; pasted text the
  paragraph's (a pasted run loses its own). Done: the editing view sets it as letter spacing and puts the caret by it.
- **Scale** (`sx`, `sy`, InDesign's horizontal and vertical scale): one control, applied to the selection, or to the
  whole box when nothing is selected. The editing view still draws a scaled run unscaled: each of its lines is its own
  element at the model's place, so a run never wraps inside a line, and it can be an inline-block as wide as the run
  scaled holding its text scaled by a transform; a prototype must check the caret's movement and the selection across
  such a block's edges in Chromium. Done: the caret's place takes `sx`, and edits keep both scales.
- **A sign's variant** (the character and U+FE00: "×︀" Trebuchet 2010's ×, "·︀" a raised full stop): copying strips
  the selector, typing always gives the plain character, and deleting a variant is permanent but for undo. The caret
  should step over a sign and its selector as one character; the editor still counts the selector as a character of
  its own (a Backspace after "×︀" takes the selector first, leaving the plain ×).
- **Special spaces** (sixth, eighth, hair, and the runs of them a wide or narrow printed gap is set as) stay
  characters, with no control.
- **The controls:** a character's size, bold, italic, underline, superscript, subscript, colour and scale; a
  paragraph's alignment, first-line indent, leading and paragraph spacing.
- **No copyfit and no overflow warning:** an edited text only wraps within its box. The outline and name a text gets
  where it now runs into something it did not as printed (above, Text and formulas) go.
- **Kerning** (`kern: 0`, a paragraph printed unkerned) has no control. It is the paragraph's, so it is kept
  through edits as it is: typed text takes the setting of the caret's paragraph, pasted text the setting of the
  paragraph it lands in, a paragraph split keeps it in both halves and two joined keep the first's; `rebreak.js`
  measures the paragraph with it (`layout.js` `paraStyle`). Still to build: the editing view (`.ed-ce`,
  `font-kerning: normal` in `editor.css`) sets `font-kerning: none` on such a paragraph; it now draws it kerned, its
  lines a hair wider than the page's.

## Tests

`npm test` walks the editor briefly (a copy edited and saved); `npm run test:editor` walks the whole of it (134
checks, Firefox and Chromium: `BROWSER=chromium`; `ONLY=picking,touch,details,…` for some parts).
