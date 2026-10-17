# The question editor: how comparable tools do it (research, 2026-10-17)

The study the editor's design rounds start from (`docs/editor_plan.md`, "Editor"): how slide, design, PDF, maths and
assessment tools handle the jobs the editor has, by round topic, with the choices each round's concepts can offer
and what they mean for this project. Web research only (help pages, release notes, forums and, for tldraw,
Excalidraw and Inkscape, their source); "unverified" marks what no source confirmed. The rounds' picks go in
`docs/editor_design.md` as they are made.

What makes this project unlike the tools studied: the page is a printed page at print scale that must not re-flow
(a piece is 480 pt wide, 640 CSS px at 100%); most edits are tiny (a number, a word); figures are dense (pieces have
a median of 4 objects, a tenth of them 26 or more, up to about 100, labels a few points apart); every object stays
where the paper printed it; maths must look as MathJax draws it from LaTeX, before and while it is edited.

## Round 1: the page layout

**Patterns in use**

- **A. A fixed ribbon with contextual tabs, docked task panes** (PowerPoint desktop and web; its touch mode makes
  the ribbon taller and holds fewer buttons). Very findable, never covers the page, but 100 px or more of chrome
  for changing one number. Poor fit.
- **B. One toolbar and a right inspector that shows the document's own settings when nothing is selected** (Google
  Slides' Format options, Keynote's Format and Document inspectors, Figma's and Penpot's right panel, Figma Slides).
  Maps directly onto the plan's "the selection's properties, or the question's details with nothing selected".
  Costs 240-320 px of width.
- **C. Three columns: a list of pages or layers at the left, the canvas, the inspector** (Figma, Penpot, Affinity,
  Acrobat, PDF Expert). A question is one stack of pieces, so the page is its own list; a layers list helps in dense
  figures, but is not worth a permanent column below about 1200 px. Figma tried floating panels in its 2024 redesign
  and went back to fixed ones: they "cramped the canvas on smaller screens, obscured designs" and "slowed people
  down" (figma.com/blog/our-approach-to-designing-ui3). Excalidraw's users complain its panel covers what they move.
- **D. A floating bar at the selection, opening popovers** (Canva's element toolbar, Freeform, tldraw's text bar,
  PowerPoint for iPad's object menu, Acrobat's quick actions, Keynote for iPad's Format popover). No chrome at rest,
  the actions where the tap was; room for few actions, and it can cover printed lines (placed in the margin beside
  the column, it need not). The site's builder already does this (a bar of a question's tools just above it).
- **E. An inspector that adapts**: a column on wide screens, a popover or sheet on narrow ones (SwiftUI's inspector,
  tldraw's style panel, Excalidraw's three layouts, Canva on iPad). Google went the other way on Android tablets in
  2024, giving formatting a fixed right sidebar to save taps. A bottom sheet competes with the on-screen keyboard.
- **F. Formatting in a bar above the on-screen keyboard** (PDF Expert, Keynote's shortcut bar, Canva, Freeform).
  Round 3's business, but the layout must leave room for it.

**Where editing happens**: a page of its own (Slides, Canva, Figma: the document is the editor) or a mode of the
viewer, entered and left with Done (Acrobat's Edit PDF, PDF Expert's mode tabs, Google Forms' answer key). The site
already has the second for the covers (one window filling the screen, its head holding the title, Reset and Done).

**The marking scheme as a second view.** In use: a bottom pane resized by a divider (speaker notes in PowerPoint,
Slides, Keynote, Figma Slides), tabs (Exampro's Question / Mark scheme / Examiner remarks), an in-place mode
(Google Forms), side by side (Learnosity's edit and preview), each part's answer written right after it (LaTeX's
`exam` class, one source for paper and key). No positioned editor found shows a printed question and its scheme side
by side for editing.

**Widths that decide it** (CSS px): the page at print scale 640 (an A4 page 794); 11-inch iPad 820-834 portrait,
1180-1210 landscape; 13-inch 1024-1032 portrait, 1366-1376 landscape. A docked 300 px panel beside the page fits from
about 1000 px (13-inch portrait, landscape tablets, laptops), not on an 11-inch iPad in portrait at 100% (at 75%,
12 pt type is about 12 px). Touch targets: 44 pt (Apple), 48 dp (Material).

## Round 2: selecting, moving, snapping, handles, touch

- **Depth.** Figma: a click selects the top-level object, double click or Enter goes in, Shift+Enter or Esc goes
  out, Cmd/Ctrl-click selects the deepest object, Cmd/Ctrl+right-click lists every layer under the pointer.
  Illustrator's isolation mode dims everything else and shows a breadcrumb; the breadcrumb is also the "go up" a
  tablet lacks (no Esc). Inside a figure only its children are candidates, which removes most ambiguity.
- **Crowded labels.** At a tablet's fit-width zoom labels a few points apart are 4-8 px apart and a fingertip covers
  about 34 pt: zoom alone does not separate them, the editor must resolve ambiguous taps. In use: the topmost hit
  (Figma); a click on the selected object selects the next one under it (Excalidraw's Alt-click since October 2026,
  Inkscape's Alt+click); a list of everything under the pointer (Figma); Tab to the next object (Figma, Keynote,
  Slides); a crosshair offset from the finger (Concepts). Hit slop: 3-4 px (tldraw, Illustrator), 8 px (Inkscape,
  Excalidraw).
- **Rubber band.** Contain (Inkscape, Excalidraw: suits dense labels) or intersect (tldraw, Illustrator). On touch,
  one finger on empty space scrolls and a long press starts the band (Freeform, FigJam, Canva), or one finger draws
  the band in the select tool (tldraw).
- **Moving.** Drag thresholds 4 px for a mouse, 6-10 px for a finger. On touch, select first and then drag
  (PowerPoint, Keynote), so a scroll never moves anything. Nudges: 1 and 10 (Figma, tldraw, Keynote in pt), 1 and 5
  (Excalidraw); Keynote for iPad nudges by holding the object and swiping a second finger (1 pt; two to five fingers
  10-40 pt). Shift locks the axis, Alt-drag duplicates (Figma, Keynote).
- **Snapping.** Edges, centres, equal gaps (Keynote, tldraw, Excalidraw, PowerPoint, Figma's red spacing guides),
  only to what is on screen (Excalidraw); within 8 screen px (tldraw, Excalidraw; Inkscape 10). Off for one drag
  with Alt (Slides, PowerPoint), Ctrl (Figma) or Cmd (Keynote); tldraw ships with snapping off and turns it on with
  Cmd. No tool snaps to text baselines; the plan does, and could also snap back to an object's printed position.
- **Handles.** Sized by pointer: 8 px for a mouse, 16 for a pen, 28 for touch (Excalidraw). Small objects lose
  handles: below 40 px a side gets none (Excalidraw), below 16 px only two corners or one handle remain and touch
  hides edge handles (tldraw). Rotation: a handle outside the box, or invisible zones off the corners on desktop and
  one round handle on touch (tldraw); steps of 15° (Figma, Slides, Excalidraw, Inkscape) or 45° (Keynote).
- **Modifiers on touch.** Affinity's Command Controller (on-screen Shift, Ctrl, Alt, Cmd: held while touched, locked
  by a second tap) and finger holds; Illustrator for iPad's puck; Keynote's second finger. Two-finger tap undoes and
  three-finger tap redoes (Procreate, FigJam, Affinity, Notability). The Pencil arrives as `pointerType: "pen"`
  (fine pointer, hover on newer iPads).
- **Undo.** One step per gesture; held arrow keys one step (tldraw); selection and zoom kept out of history.

## Round 3: text and maths

- **Entering and leaving.** Double click or Enter starts editing, Esc stops and leaves the box selected (Figma). On
  iPad a double tap in a box with text selects a word (Keynote). Acrobat's classic Edit PDF is this project's model:
  each box is independent, text re-flows inside its box and never pushes the next one. Its line-by-line boxes break
  paragraphs (the complaint), PDF Expert offers paragraph or line display.
- **Width.** Figma's text boxes are auto width (no wrapping), auto height or fixed; PowerPoint and Slides' "resize
  shape to fit text" pushes other objects out of line. None shows the wrap edge apart from the box outline.
- **Scripts.** Office: Ctrl+Shift+= superscript, Ctrl+= subscript. Google Docs and Slides: Ctrl+. and Ctrl+, (the
  plan's), which change what is typed next. Keynote: Ctrl+Cmd+Plus and Minus. Canva and Figma: menus only.
- **Drawing our own text.** The plan's hidden textarea (the code editors' way) has a record on tablets. CodeMirror 5
  used one on desktop but contenteditable on mobile, "the only way we can get the native selection interface to
  show up"; CodeMirror 6 is contenteditable only; Monaco does not support mobile browsers; Flutter on the web, which
  draws its own text over an invisible input as planned here, lists the problems: no native selection handles or
  menu, no spellcheck, double selections in iOS Safari, garbled Korean and Chinese input, undo lost on blur
  (github.com/flutter/flutter/issues/120613). The EditContext API that fixes this is Chrome and Edge only, and every
  iPad browser is WebKit. On iOS `focus()` raises the keyboard only inside the tap's own handler; a focused field
  under 16 px zooms the page; Smart Punctuation cannot be turned off; autocorrect and dictation need the real words
  around the caret in the field. On Android, read `beforeinput`, not key codes (Gboard sends 229).
  **The alternative**: a contenteditable overlay while editing, holding our own lines (no browser wrapping), which
  gets the native caret, handles, loupe, autocorrect and dictation; the risk is the look jumping as editing starts.
  This choice decides the most about how text editing feels on a tablet.
- **Maths, shown when not edited**: one chip in the line (Notion, Google Docs). **Edited**:
  - structurally in place (MathLive, Desmos/MathQuill: `/` a fraction, `^` a power, a maths keypad on touch).
    MathLive rewrites the LaTeX it is given, has its own macros and no `\prescript` (the bank's nuclear notation),
    and draws differently from MathJax, so a formula would change look as editing starts;
  - as LaTeX in a popover with a live preview (Notion, Obsidian, Overleaf): the source survives exactly and errors
    are easy to show (the last good render kept, the source marked), but `\ { } ^ _` cost extra taps on an iPad and
    LaTeX is foreign to many teachers, so it needs a symbol strip;
  - Word's linear format (UnicodeMath or LaTeX, built up on Space; Alt+=).
  The bank's typeset formulas carry their LaTeX on every node (`data-latex="236"` on the 236 of ²³⁶₉₂U), so a tap on
  a number inside a formula can find that number in the source: changing it needs no LaTeX at all, the commonest edit.
- **Typing aids.** Google Docs' substitutions (`->` to →), Word's `\alpha` on Space, MathLive's `xx` to ×. Here: "."
  between digits to "·", `^` and `_` starting a script, "x10^" to "× 10" with a raised power, each undone by one
  Ctrl+Z, alongside iOS's own replacements.

## Round 4: tables and multiple-choice options

- **Tables.** A click selects the table, the next a cell, a double click edits it (Keynote, Figma Slides). Selected,
  the table shows row and column header bars (Keynote for iPad's letters and numbers, Google Slides on iPad): the
  only pattern proven on desktop and touch, giving fingers something to select, resize and open a menu on. Lines are
  dragged on desktop; on touch, handles on the header bars (Keynote, Slides on iPad). Rows and columns are added by
  "+" on hover (FigJam, Notion, Word: nothing on touch), buttons shown while the table is selected (Keynote), or a
  header menu (Slides on iPad, Canva). Borders: presets for the selected cells (all, outer, inner, each side:
  PowerPoint, Canva, Keynote) or a click on one line (PowerPoint's pen, Slides' Ctrl-click, Keynote). Here every rule
  is listed exactly, so the undrawn ones can show as faint dashes, tapped on and off, beside the presets. Tab moves
  between cells and must never add a row (PowerPoint's does).
- **"Which row" tables.** No tool treats a table's row as an option (Forms' grids and Learnosity's choice matrix ask
  a question per row): ours to design.
- **The answer.** A tick on the option, always visible (Microsoft Forms, Kahoot), or a separate answer-key mode
  (Google Forms), or a field (Moodle's grades, Learnosity's validation area). Letters are printed and fixed here:
  no shuffling (nearly every tool shuffles); a reorder swaps contents, never letters.

## Round 5: the details panel, saving and My questions

- **Metadata.** A side panel (Kahoot, Learnosity's settings tab), inline chips on each item (Microsoft Forms' points),
  or a long form (Moodle, "at the expense of expedient editing").
- **Saving.** Autosave with a status by the title (Docs, Canva, Figma), Apple's autosave with "Revert to" (last
  opened, last saved, every version), explicit Save with a draft kept (Wayground, Educake, draw.io with autosave
  off; Word's recovery pane). The plan's explicit Save with drafts is the second kind.
- **Copies.** An explicit button (Google's Make a copy, Wayground's Copy & Edit, Canva's Use this template), a copy
  made by the first change (macOS's locked documents offer Duplicate), or a confirmation each time (Google's `/copy`
  links; best avoided).
- **Versions and the original.** Named versions and restore (Docs, Figma, Canva, Notion); Moodle versions every save
  of a question and lets each quiz pin one. The original changed: Slides' "Update" on linked objects, Figma's library
  review (side by side or overlaid), GitHub's "N commits behind".
- **Browser storage.** Safari deletes everything a page stores, IndexedDB included, after 7 days without a visit;
  Home Screen web apps are exempt (webkit.org/tracking-prevention); whether `navigator.storage.persist()` lifts the
  rule is not documented. Excalidraw tells its users its browser storage is not permanent and to save to a file.
  For the local bank: say where questions are kept, and offer the export file as the backup, prominently.

## What it means for the plan

- Round 1's concepts: the plan's layout (B, the details when nothing is selected), a floating bar at the selection
  with an adaptive inspector (D + E), and editing as a mode over the page it was opened from (the cover editor's
  window), each with the scheme shown its own way (a tab, a pane, beside or under each part).
- Round 2 must answer the crowded-labels tap on touch, and choose between snapping on (Alt off) or off by default.
- Round 3 should put the hidden textarea against a contenteditable overlay on a real iPad before anything is built,
  and try tapping a number inside a formula against LaTeX in a popover. MathLive is ruled out in place by "editing
  changes nothing": its rendering is not MathJax's.
- The local bank needs Safari's 7-day rule in mind (the export as the backup).
