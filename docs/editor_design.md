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
questions with their drawings), `editor.js` (the editing basics every concept shares), `frames.js` (the round's
concepts), `proto.js` and `proto.css` (the prototype's own bar: concept, options, question, light or dark),
`editor.css`. Run: `.venv/bin/python design/editor/build.py --serve`, then http://localhost:8101 (a tablet on the same
network: this computer's address, port 8101; the firewall must let 8101 in). They are removed once the editor is
built.

**What every concept shares** (the editing basics, kept simple until their own rounds): a question opened as your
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

Questions for the user: which frame (or which parts of each), where the marking goes, whether the site's bar stays,
where the properties belong on a tablet, and whether Save should close the editor (C) or keep it open (A, B).

**Picks**: (waiting for the user)
