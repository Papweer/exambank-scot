# The question editor's design rounds

The editor is designed before it is built (`docs/editor_plan.md`, "Editor"): rounds of 2-3 clickable concepts, one
topic a round, drawing real questions with the rendering core; the user picks, and each round builds on the picks.
What comparable tools do is in `docs/editor_research.md`. This file records each round: what its concepts offered
and what was picked.

**Rounds**: (1) the page: where the question, the tools, the properties and the marking go; (2) selecting, moving,
snapping, handles and touch gestures; (3) text and maths; (4) tables and multiple-choice options; (5) the details
panel and My questions.

**The prototypes** live in `design/editor/`, never in `site/` (the final website): `build.py` (the page with the
site's styles, `site/js/ui.js`, `themes.js`, the rendering core bundled as the site bundles it, and the test set's 30
questions with their drawings), `editor.js` (the editing basics every concept shares), `frames.js` (the page as
decided, and the pages the editor is opened from), `proto.js` and `proto.css` (the prototype's own bar: the round's
concepts, options, question, light or dark), `editor.css`. Each round builds on the last, so what was not picked is
removed (git keeps it). Run: `.venv/bin/python design/editor/build.py --serve`, then http://localhost:8101 (a tablet
on the same network: this computer's address, port 8101; the firewall must let 8101 in). They are removed once the
editor is built.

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

**Still open**: what stands in for the keys on a touch screen. The user found the key bar's names unclear and asked
for better ways; two to compare (the prototype bar's "Touch"):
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
