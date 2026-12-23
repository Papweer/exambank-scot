# The website's pages

Each page: what it offers and where its code is. The question editor is in
[editor.md](editor.md); routing, data loading and storage in [overview.md](overview.md); drawing in
[rendering.md](rendering.md).

Contents:

- [Every page](#every-page)
- [The start page](#the-start-page)
- [About](#about)
- [Browse](#browse)
- [A question's page](#a-questions-page)
- [Practice](#practice)
- [The paper builder](#the-paper-builder)
- [Booklets and marking instructions](#booklets-and-marking-instructions)
- [Covers and the cover editor](#covers-and-the-cover-editor)
- [My library](#my-library)

## Every page

### The bar (`nav.js`, `nav.css`)

`navbar()` draws the bar, always in view. Left to right:

- **The logo and site name**, leading to the site's start page (`/`). `LOGO` from settings.py, in the scheme's accent.
- **The course, as one menu.** The full name, or the short form ("H Physics") where it would be cut (`fitBar`).
- **The page links:** Browse and Practice, then Paper builder (with a badge counting the paper's questions) and My
  library. The current one is solid. A question's page counts as Browse.
- **On the right:** Support, a link to `DONATE` in settings.py (none when it is empty), then the theme menu and
  settings. Where the course's short form is still cut, Support shows only its heart (`fitBar`).

Three modes by width (`MODES`): desktop from 1024 px, tablet from 720 px (short labels), phone (links become tabs at the
bottom, `#bottomnav`). `measureNav()` sets `--nav-h` and `--bottom-h`. Toasts rise from the foot, clear of any bar a
page floats there (`FOOT_BARS`, `toastsClear`).

### The course picker (`coursePop`, `cpBody`)

A window in the middle of the page (`coursePop`); on phones a sheet from the foot. The site's start page draws the same
picker as the page (`cpPicker`). Each keeps its own level, and both have the same colours, a card's (`.pop.cp` and
`.cp-page` in `TH_FLIPPED`). From the top:

- **Level cards:** N5, H and AH, with counts.
- **Starred courses**, in one card with the level cards (Starred, its pills and Choose starred on one line; two in a
  sheet). Choose starred turns each subject's pill into a star toggle.
- **Nested boxes of subjects** by curriculum area, each box tinted with one of the scheme's unit colours
  (`CATALOGUE`), with timetable short names (`SHORT_NAMES`), in three columns the same on every level (`CP_COLUMNS`),
  but for Health and wellbeing (`CP_LAST`), which goes under the first column with the fewest areas at the level. Every
  level's boxes are drawn and the others hidden, so the window keeps its size as the level changes.

It lists `SITE.courses`, arranged by `CATALOGUE`. Each course's pill is a link to its start page, so a search engine
reading the site's start page finds every course; a click loads it and stays on the same page (`pickCourse`); a
question's page or the editor goes to Browse; the site's start page goes to the course's. Ctrl, Cmd or Shift opens the
link as the browser does.

### Settings (`settingsPop`)

- **Question size**, 75 % to 200 % (`ZOOMS`), for every question drawn at its own size, kept in `qb-zoom`. Never wider
  than its column (`fit`), so Larger greys where nothing could grow (`zoomRoom`).
- **Keyboard shortcuts**, on unless turned off, kept in `qb-keys`. One key with no Ctrl, Alt or Cmd, typed outside a
  box with no menu open and no window but the one they act in (`keysOn`): Practice's letters, M, F, S and numbers;
  Browse's / for the search; M and S on a question opened from Browse and on its page; P, H, T and R for drawing
  wherever a question can be drawn on; ? anywhere, over a menu too (closing it), listing them all in a window
  (`shortcutsHtml`), without multiple choice in a course that has none.
- **Clear my practice record**, with Undo (`clearRecord`).
- **About and privacy.**

### Colours and the theme menu

Code: `themes.js`, `themes.css`, and the colour roles at the top of `structure.css`. Every scheme is a palette,
Catppuccin's way: twelve neutrals, an accent and its text, status colours, six unit colours and a grey, a cursor.
Stylesheets name the palette entries, never colours.

| Light schemes | Dark schemes |
|---|---|
| Default, Catppuccin Latte, Sage, Sand, Rose, Nord light, Rosé Pine Dawn | Default, Catppuccin Mocha, Midnight, Espresso, Nord, Tokyo Night, Rosé Pine |

How the palettes are made (`thPalette`):

- **Latte and Mocha** are Catppuccin's, with secondary text held to 4.5:1 on Mantle and Surface 0.
- **Every other scheme** gives its page, text and accent. Mantle and Crust sit below the page; the rest is text mixed
  into the page at Mocha's or Latte's shares. Secondary text reaches 4.5:1, faint marks 3:1, accents 4.5:1.
- **Text in a faint or status colour** (`thInks`) is mixed towards the text until 4.5:1. Fills, borders and icons keep
  the colours.
- **Every dark scheme is flipped** (`flip`, `TH_FLIPPED`): on each Mantle background but the bar, Mantle and Surface 0
  trade places. The rule is only as strong as the scheme's attribute, so a page's own rule wins where a ground changes
  with the width (Browse's filters, a sheet on Base below 1024 px).
- **In a light scheme**, Surface 0 is Mantle on Base and Base on Mantle. An element's list (structure.css's two) follows
  its background: one that changes it at some width sets the page's or Mantle's values itself there.

The menu offers Light, Dark or Match this device (default), the schemes side by side, the font (IBM Plex Sans by
default, Noto Sans, Red Hat Text, Literata, Comic Neue, IBM Plex Mono, served with the site, each given the default's
ascent, descent and line gap so its lines are as tall: build.py's `ui_line`; questions keep sqa-font), and corners: Rounded or
Square (`data-corners`; not the builder's printed pages). The menu stays open as each is chosen (`thRefill`). The tab's icon follows the scheme (`thTabIcon`). Only what is
chosen is kept (`qb-scheme`), so a new default reaches everyone else.

### The foot, pop-ups and windows

- **The foot** (`pageFoot`, `setFoot`) is small, faint and centred: Qualifications Scotland's wording where the page
  shows questions; the start page's own line; or nothing. Under it, links to About and the contact address. The builder
  has none: its paper carries the wording. A short page keeps it at the screen's foot.
- **Pop-ups** (`openPop`, `placePop`) open under or above their button; a scroll, outside click or Escape closes them.
  Sheets on phones.
- **Dialogs** (`dialog()`) and **toasts** (`toast()`, with optional Undo) are in ui.js. Tab stays inside an open window.
  A change of course closes each toast that has an Undo.
  Leaving the page closes its windows.
- **No bounce** (`overscroll-behavior-y: none`). A panel that scrolls keeps its scrollbar to the straight part of its
  edge (`.panel.scrolls`).

### Zoom and full screen (`zoom.js`, `zoomview.js`)

- **One zoom for every surface** (a question, a sheet, the builder's pages, the editor's): Ctrl and the wheel (a
  trackpad's pinch), Safari's gesture events (a Mac's trackpad) and two fingers on a touch screen, each by the factor
  since the gesture began, about the pointer or the fingers' middle (`zg`), zoom the frame under them (`frAreaAt`):
  `frBegin`, `frStep` at each step, and `frEnd` as a finger lifts, Safari's gesture ends, or 200 ms after the wheel's
  last step. A pinch starts again as a finger is added or lifts; while two
  fingers are down the browser's own pan is held off. On a touch screen Safari's gesture events only stop the page's
  zoom: the pointers do it.
- **A finger's lift Safari never sends** (for a touch its text editing takes, or one whose element is removed) comes
  as a `pointercancel`: zoom.js keeps the touch pointers down (`touchesDown`) and cancels each still held once a
  `touchend` leaves no finger on the screen, or a first finger (`isPrimary`) comes down (`touchesLost`). Every
  surface's cancel then ends its press, so a lost finger never leaves a pinch or a drag held.
- **The frame** (`.zm-view`, zoomview.js) is what a question, its marking scheme, a source's extracts (all in one), a
  sheet's pages in its window (`.sp-scroll`, made a frame as it is first zoomed: `frSheet`), the builder's pages
  (`.bd-scroll`) and the editor's sheets (`.ed-desk`) zoom in. It fills the room the
  screen gives it (structure.css), never sized by what it holds, and is the question's only scroller: the page never
  scrolls a question. At its size it scrolls down (`overflow: hidden auto`); zoomed, both ways over a box as large as
  the zoomed content and its margins (`.zm-on`, `.zm-extent`). So a zoom changes only how far the frame scrolls, with
  one scroll bar and the browser's own scrolling. ↑ ↓ and Page Up and Down scroll the question's frame (or the
  builder's or the editor's) while the focus is in no frame and nothing that takes those keys (the `keydown` listener
  in zoomview.js).
- **Each surface sets its range** (`frNew`'s options): a question and a sheet from their size up (`zmax`); the
  builder's pages 30 % to 300 % of print and the editor's 50 % to 300 % (`zmin`, `zmax`, `frRange`), so they also
  zoom out below their size.
- **A question** (`frameInto`, from `sheetInto`) zooms from its size to six times printed (`ZMAX`), about the point
  under the pointer or the fingers; a pinch never changes Question size. A pinch round the question zooms it too, never
  the page: in what holds it (`data-zarea`, `frAreaAt`; the browser's pinch is off there), not over sheets beside it
  nor while a tab covers it. A gesture stays with what it began on, a surface or the page (`pageZoomTill`), so the page
  zooming never moves a question under the pointer into the same gesture. A Practice option is part of the question: a
  gesture may start on it.
- **A gesture** (`frBegin`, `frStep`) only writes the content's transform, `translate` and `scale` about its top left,
  the point under the fingers kept: nothing is laid out or scrolled, as Safari fights a scroll made while the fingers
  are down. Its end (`frEnd`, `frSettle`) sizes the box, sets the frame's scroll and rewrites the transform to match.
  `zmPlace` places it on each axis: larger than the frame, it covers it to the frame's padding; smaller, it stays
  inside, nearer its place at its size the nearer it is to that size, so a zoom out ends with no jump; smaller than at
  its size, it stays at its place, centred across. Zoomed out, the content's box is shortened by a negative
  `margin-bottom`, since a browser sizes the scroll from the box as laid out. A gesture ending within 6 % of its size,
  either side, eases back to it (150 ms; none with reduced motion).
- **The editor's sheets are laid out again at a gesture's end** (`frLay`, the frame's `lay` option) rather than left
  transformed: the editor sizes them at the new zoom (`edLay`), and the frame's scroll puts the place under the
  fingers back where it was (`edPin` finds it again). During the gesture the content stays where that layout will
  put it: narrower than the frame, centred across and at its top; wider, within the frame's edges. A gesture ending
  within 6 % of fit eases back to it, as a transformed surface does. Its frame has no `.zm-extent`: the content as laid
  out sets how far it scrolls, and nothing typed in is under the frame's transform.
- **Browse's window grows with its question's zoom** (`pvGrows` in browse.js, browse.css), up to the screen's size.
  As a gesture starts, an empty stand-in (`.zm-stand`) takes the question's size on screen. The frame leaves the
  desk's flow and takes the largest size the desk can reach (`.zm-grow`), centred on the desk, which clips it. At each
  step the stand-in takes the question's new size, capped at the frame's room, and CSS sizes the window round it: never
  narrower than at rest, and the head and parts line widening nothing (`contain: inline-size`). The window stays
  centred on the screen, so the desk's centre never moves, and the question stays centred in the still frame (the
  frame's `mid` option, `frPlace`): while it fits in a direction it's centred; larger, it fills the frame and zooms about
  the point under the pointer at that step. Back at its size, the frame returns to the desk's flow, its scroll bar at
  the desk's edge. At rest the frame centres a question shorter than it vertically too. Not where sheets are beside the
  question, or where its desk has something under the frame (a multiple-choice answer's box).
- **Back to its size** (`.zm-reset`, `frLabel`) shows the zoom as a % of printed size, over the frame's top right (in
  Browse's window and on a sheet, its top left). The builder and the editor show it in their own button instead (the
  `lab` option), which goes back to the size. Their − and + step through one list (`ZSTEPS`, `frNudge`), about the
  frame's middle. Back at its size (`frRest`), the point at the frame's middle stays where it is by the frame's scroll
  down, and the question is not scrolled across.
- **Kept through a redraw** (`frFit`, from `fit`; `frKeep`): a frame drawn again in the same desk with the same
  question (its `key`), such as Practice's question once an option is clicked, keeps its zoom and the point shown, or
  at its size the line at its top. The builder's pages, drawn again at each change, are kept the same way by the page
  (`#main`), their key the course and the paper loaded. Fitted to a new width (the marking scheme shown, the window resized), a zoomed frame keeps its zoom
  and its middle point (`frRefit`, also from a `ResizeObserver`), and one at its size the line at its top (`frTop`).
  Other content in the desk starts at its size.
- **The mouse** drags a zoomed question or supplementary sheet or map (`.sp-drag`) to scroll it, holding the pointer
  only once it moves, so an option's click still chooses; the course's sheets keep the mouse for their words. A double
  click zooms in to 2.5 times its size, or back, but on words or a formula selects them, unless the frame is zoomed and
  drags. A double tap zooms nothing.
- **The content keeps its own transform** (`scaleBox`) inside the zoom's, so nothing is redrawn and it stays sharp.
- **A sheet** (`sheetPages`' `.sp-doc`) zooms all its pages together, its size from its printed width (`data-pw`), up
  to six times printed; a large picture until one of its pixels is two CSS pixels (`data-px`). A page is the PDF's own
  vectors.
- **Under the sheets**, in the frame and zooming with it (`.zm-doc`): a question's credits, and Practice's
  Qualifications Scotland wording, at the size of the question's words (`--qz`, set by `fit`), 11.5 px at most. `fit`
  sizes the sheets to the frame's room (`sheetRoom`).
- **A large picture** (maps) is drawn from a 2,048 px copy (`view_copy`), the full picture fetched only once drawn wider
  (`fullCheck`).
- **A sheet's text** (`fillText`): the words over each page, unseen, for selecting, Find and reading aloud, laid out
  once and scaled by a transform (`textFit`, `content-visibility: auto`). Layers fill once a page is near the screen.
  Nothing of the papers' fonts.
- **The browser's own pinch** is kept off a question and a sheet (`touch-action: pan-x pan-y`).
- **A quick second tap** on a control is its own click, not half of a double tap (`touch-action: manipulation`).
- **Full screen.** One button on each view of questions fills the screen with the question and its sheets (`.full` on
  the root), with the browser's full screen where it has one, but not on an iPad or an iPhone (`fsApple`): Safari's,
  left, leaves a strip at the screen's top and foot, and an upward scroll leaves it. It ends with the button, Esc, or
  leaving the page.

### Drawing on a question (`ink.js`, `ink.css`)

- **The Draw button** floats in a corner of the question's area (`INK_AREAS`): at the foot's right in Practice (over
  the clock on a timed paper) and on a question's page, at the top right in Browse's window. It sits over that area's corner, taking no room. While
  drawing is open (`.ink-open` on the root), the area is at least as tall as the bar (`--ink-h`, set on the area).
- **The bar:** Pen, Highlighter, Text, Rubber, More, Undo, Redo, and Stop drawing. A second tap on a tool opens its
  card: five colours and five sizes; the rubber's has Line rubber, Partial rubber (which splits strokes) and three
  sizes. More holds Clear all (on a Practice paper, every question's, undone as one step), Draw with finger once a
  pencil has been seen, and in Practice Expand answer spaces (kept in the browser, `ink-spaces`).
- **Keys:** P, H, T and R choose the pen, highlighter, text and rubber, opening Draw if it's closed (`INK_KEYS`, under
  `keysOn`). Esc closes the open card, then Draw, before the page's own Esc. Ctrl+Z undoes; Ctrl+Shift+Z and Ctrl+Y
  redo.
- **Input:** a finger and the mouse draw on any question or marking scheme sheet of the page (`.sheet[data-q]`, set
  by `sheetInto`; a scheme's also has `data-ms`; on Practice's paper, a question's blocks on a page, `.pr-qsheet`). A
  pencil's first touch (`pointerType` `pen`, `inkPencil`) makes fingers scroll and zoom, and removes a finger's stroke
  begun in the last second (a palm). Safari's scroll under the pencil is stopped by cancelling its `touchstart`. Taps
  on the bar while the pencil draws are ignored. The Text tool places a text with a tap; a tap edits it and a drag
  moves it. A text wraps at the sheet's right edge. The sheet (on Practice's paper, its page) clips without scrolling
  (`overflow: clip`), so lines typed past its foot are cut off, as a stroke is.
- **The ink** is an SVG (`.ink`) and the texts (`.ink-tx`) inside the question's scaled box, so it zooms with the
  question. A stroke or a text belongs to the part it starts on (on a scheme, the row), in that part's own points, so
  showing or hiding parts doesn't move it. The card pictures in Browse and My library show it (`data-ink`, app.js).
- **Answer spaces in Practice.** Practice draws a question's pieces in slices at the spaces inside them (`bdSlices`),
  each slice a frame of its own (`a`, `a@1`…), so a stroke moves with what it's drawn on. While drawing is open, every
  answer space is open as printed (`drawQuestion`'s `spaces`): a part's own, a question's of one part, and those inside
  a piece, with their ruling (`bdSpaceInk`) and note. Closed, a space stays open while the frame above it has ink
  reaching below the frame's foot (`inkBelow`). With Expand answer spaces off (`INK.spaces`), drawing shows the spaces
  as closed does, and a space closes as its drawing is erased (the `inkchange` event). Opening or closing drawing (the `inkopen` event) draws the questions
  with spaces again and keeps the part at the top of the view where it is on the screen. A course answered on lined
  paper (`bdLined`) has no printed spaces, so each marked part gets 3 ruled lines a mark, a page at most
  (`bdLinedSpace`). An essay gets none: a question marked by criteria, or a part worth more than 12 marks. A
  multiple-choice question gets a blank space for working under it, about a 3-mark Physics part's, in any course
  (`bdPracticeSpace`). Wherever a question is drawn (including Browse, card thumbnails and Practice with Draw closed), a
  ruled answer space of one line (`bdAlwaysSpace`) stays shown, with tall outliers capped to one line's room
  (`bdAlwaysH`).
- **Kept** in IndexedDB (`drawings`), a record for each question's ink and one for its scheme's (`inkWhere`), each
  with its own undo: Browse, a question's page and the card pictures share them; Practice's is the set's, apart from it, and lasts until another set starts (`inkSetsLeft`). A
  change is written as it's made (`inkSave`), a finished stroke's points thinned (`inkThin`) and rounded to 0.1 pt.
  Undo's steps last the visit. A question changed under its ink keeps the ink as it is. Deleting a question of yours
  deletes its ink and its scheme's, and Undo brings them back.
- **The icons** of the drawing tools are Phosphor's (`phosphor()` in ui.js), drawn as heavy as the site's Tabler icons.

## The site's start page

Code: `renderRoot` in home.js, `home.css` (classes `rt-`). Address: `/`, what a first visit opens, no course loaded
([overview.md](overview.md#addresses-and-routing)).

- **A heading, a line and three figures**: questions, courses and years (`SITE.start`, and each course's `questions`
  and `years`). build.py's page for search engines says the same (`start_page`).
- **The course picker as the page**: no window, no Choose a course; Starred on two lines below 720 px. It opens on the
  level of the course last shown.
- Nothing below it: the foot comes within 10 px, and stays at the screen's foot on a tall screen.

## The start page

Code: `home.js`, `home.css`. Address: `/<course>`. Every gap is `--gap`.

- **The course**: its name with Change course, and figures: questions, papers, years, each section's questions
  (`hmCourse`).
- **Three cards** in the bar's order (`HM_PAGES`): Browse, Practice and the Paper builder. One column below 720 px. **My library** is a line under them.
- **The topics** (`hmTopics`): a card per unit on the course, its head tinted with the unit's colour, packed in columns
  (`columns`, so a short unit leaves no hole). Each topic with a question on the course, as its short name, with how many,
  links to Browse with that topic alone (`?topic=`): what it lists is the count. The link names it as Browse's address
  does (`topicsAddress`), so a unit's only topic is the unit (`?topic=SCIENCE`) and Browse keeps the address it was sent.
  A unit of one topic (`soloUnit`) is its head alone, which is the link. Units grouped by section ([Filters](#filters))
  are under their sections' names.
- The foot has its own line (`SITE_WORDS`).

The cards and units take a card's ground in every scheme (`TH_FLIPPED`, structure.css's `--surface0` list).

## About

Code: `renderAbout` in home.js (classes `ab-`). Address: `/<course>/about`. One column: what it is; where the questions
come from; contact; support (`DONATE`, when set); privacy (no accounts, cookies, adverts or tracking; what the browser keeps; Cloudflare; nothing
fetched from another site); fonts with licences.

## Browse

Code: `browse.js`, `browse.css`. Address: `/<course>/browse`. State `B`, per course. No heading: the search box says how
many. The choices are in the address too, so a link or a reload shows them (`choicesAddress`):

- each filter on the questions themselves by its id (`demand` as `routine`, `series` as `version`), a list
  comma-separated (`topic=ODU.motion,ODU.forces`), a unit whose every topic is chosen by its id (`topic=ODU`), a
  range as `lo-hi` (`marks=4-8`), open where it reaches the course's highest (`year=2018-`), a relationship by a code
  made from it (`relCodes`: `Ek=½mv²` as `Ek-half-mv2`); then the search (`q`) and the order (`sort`, not the
  newest). A unit and an open end keep a link's meaning as topics and papers are added;
- not the filters on what the browser keeps (Your paper, Your practice, Starred, Your own questions: `dynamic`).

An address asking for choices other than those made has them in their place, the rest cleared
(`choicesFromAddress`): a start page's topic links there. One asking none keeps what was chosen (the bar's Browse).
As they change the address follows in place: the first 20 changes at once, then one every 400 ms, the last written when
its time comes (`choicesToAddress`: Safari refuses more than 100 changes in 30 seconds). Its names and values are kept: shared links use them.
A code that the course has replaced is read as its new ones (`codesNow`, from `moved.json`:
[../courses/adding_a_course.md](../courses/adding_a_course.md)).

### Filters

`browseFilters()` builds them per course. Practice uses the same, and the same choices: one chosen on either page is chosen on both (`PR.sel` is `B.sel`); Browse's search and order are its own. Each chip's count is what
it would give with the other filters as they are (`counts`).
The choices are kept in the browser for each course, so a reload finds them (`keepFilters`); an address with choices of its own still has them in their place.

| Filter | Control | Group | Shown when |
|---|---|---|---|
| Unit and topic | A tree. A unit counts questions picking it; a topic with none, in the bank or your own, is left out (`topicsOfUnit`). The off-course unit (`OFF`) exists only where a question is off the course (`readCourse`), and its count is what choosing it lists. Nine units or more (`UNITS_GROUPED`), each in one section of the exam, are under their sections' names (`unitSections`, `unitGroups`) | What it covers | Always (sidebar) |
| Question type / Section / Calculator (`sectionHead`) | Chips | The question | Several sections, unless they find the same questions as the units (sidebar) |
| Difficulty | Chips, info tip | The question | The course labels challenging (sidebar) |
| Routine or non-routine | Chips, info tip | The question | The course labels routine (sidebar) |
| Kind of question | Chips | The question | Several kinds, unless they find the same questions as the sections (last in sidebar) |
| Marks | Lowest and highest, two lists of the marks questions are worth. By the whole question, not its parts | The question | Always |
| Years | Lowest and highest, two lists of the years there are papers for, quick chips. A question in several papers is found by each year (`copiesOf`) | Where it comes from | Always |
| Relationships used | Typeset chips, a column per unit, a find box | Along All filters' bottom | The course has relationships |
| Command words | Chips | What it covers | The family offers them (`commandFilter`) |
| Course version | Chips | Where it comes from | Several series |
| Your paper | Chips | Your paper and practice | Always |
| Your practice | Chips | Your paper and practice | Always |
| Starred | Chip | Your questions | Always (sidebar once something is starred) |
| Your own questions | Chip | Your questions | Always (sidebar once you have some) |

- **The sidebar** holds the main ones, sticky, ending at the screen's foot once stuck. Below 1024 px, a sheet opened by
  Filters.
- **All filters** is a window with every filter in fixed columns (`MW_COLUMNS`).
- **The filters in use** are chips above the results, each removing itself.
- **A filter not offered** (`hidden`) still works from an address or a kept choice, and is under Other filters in use.

Routine, challenging, kind, topic and relationships belong to a part, so they find a question by its parts, each result
listing its matching ones (`partsLine`; the question opened lists every part, the matching ones marked). With several of them chosen, one part must match them all (`PART_FILTERS`,
`partFits`), and their counts count only such parts. A part with no topic takes its question's topics.

A label a profile names `unlabelled` has no filter, details line, breakdown group or editor field (`labelled`).

### Results

- **Search.** In the question's words, its label (and other papers'), topic names, relationships, and the words of its
  sheets and shared sources (`hayOf`). It offers matches outside your filters and off the course. The words come in
  their own file, fetched on first use (`searchReady`).
- **What matches.** What a keyboard types finds what the papers print (`searchNorm`, `PRINTED` in `app.js`): "ecole"
  finds "école", "coeur" "cœur", a straight quote a curly one, a point a middle dot, a hyphen a minus. Spaces round a
  sign don't count, and quotes make a phrase. `asPrinted` turns a word into the pattern that marks it on a card, from
  the same table. Chinese passages are found by their words. Printed Urdu isn't, as the papers hold it as pictures.
- **Best match** (`rankOf`): a word typed in capitals and printed so, then a whole word, the start of a longer word,
  inside a word, only the topics or relationships, only the sheet or shared source. Equal matches are newest first.
- **A card's words** are those round the best match (`snippet`), after the sheet's or source's name where only that has it.
- **Sort.** Newest first, Oldest, Most marks, Fewest marks, By topic, Shuffled, Best match while searching. With none
  chosen (`B.sort` null, no `sort` in the address) it's Best match while searching, else Newest first.
- **Cards or a table**, in pages of 24. A card's picture is the whole question, drawn small, its units and topics a line
  each, those that fit (`tagRow`), all named on hover. Topics chosen in the filters come first, and a unit's only topic
  is left out (`resultTopics`). The reference is a link: a click opens it over the results, Ctrl-click in a new tab.
- **A question opened over the results** (`modalHtml`), the bars staying in use:
  - its head one row: title (naming other papers it was printed in on hover: `alsoIn`), marks, your last try, Edit a
    copy, Previous and Next (arrow keys too, through every result),
    full screen, Close; S stars it, saying so (`starShown`);
  - over its frame's foot (`.b-pv-float`), the frame keeping room under the question to clear them at its end: the Question and Marking scheme switch (Answer for multiple choice, boxing the
    answer in green: `optionBoxes`, `answeredInto`; M too), Open in new tab and Add to paper (`pvActs`);
  - supplementary sheets beside it (`pvSheetsHtml`), the window widening, a switch where several, Open in new tab and
    Add to paper over their frame's foot. Below 1100 px under the question, each in half the window. On a phone, a
    tab beside Question and Marking scheme, shown in the question's place (`showPane`);
  - sources first in that column ([Sources](#sources)).
- **Add.** Each result has its own Add only while adding to a paper (`state.adding`, `bdAddingBar`); otherwise only the
  question opened has one.
- **Select mode** (`pickItem`, `paintTo`): click, shift-click, a drag across results (with a mouse, any; on touch,
  sideways), Ctrl+A. A bar floats at the foot: Select this page, Clear, Practise these, Add N.
- **Stars** are per course (`qb-starred`). **The practice record** shows your last try.

### Parts hidden

Parts are hidden where off the course, unless a topic off it is chosen, or where a part filter leaves them out
(`partsShown`, `browseKeep`). Wherever parts are kept alone, one rule says what a kept part brings (`keptParts`): the
lead-ins it sits under, and every unmarked part its mark covers. A question with no part marked is marked whole
(`dtMarkedWhole`). Questions wholly off the course are listed only when such a topic is chosen.

- **A card's picture** leaves them out and gives the marks shown ("9 of 14 marks").
- **The question opened, and its page,** cut them with a dashed line naming why; Show draws them, Hide cuts them
  (`revealed`). The scheme cuts their rows the same way, and Show on either tab shows both. A label printed in a part
  left out goes on the first part drawn under it, as does the number (`carrySlots`).
- **A kept part that builds on a hidden one** has the hidden part's result stated before it (`given`, `givenFrame`).

Practice and the builder show the same parts.

**Marking principles.** `principles.json` holds a social subject's general principles and question types once per
revision; each question names its set and types (`q.principles`, `loadPrinciples`, `rulesOf`). Its types are a sheet of
their own (`ownRules`, `drawPrinciples`): in Practice a tab beside the marking scheme
([The windows](#the-windows-beside-the-questions-renderwins)), in Browse's window and on a question's page a switch
beside the question's tabs (`schemeOrRules`; on a row of its own where there's no room), each question opening on its
scheme. A question with no rows of its own (an essay marked by
its grid alone, Higher English's) has them as its scheme, with no tab or switch. The general principles are the builder's
alone.

## A question's page

Code: `renderQuestion` in browse.js. Address: `/<course>/question/<id>`.

- **The head.** Its long label, other papers, Edit a copy, Add to paper. Opened from Browse, ‹ and › go through its
  results (`state.fromBrowse`). Beside them, "‹ Q1" and "Q3 ›" go to the question before and after it in the papers,
  oldest paper first (`paperSteps`, Browse's Oldest first: `oldestFirst`), through its paper, then into the next. A
  question in another part or paper is named by its short label ("CfE 2015 S2 Q1"). The page's words for search
  engines link the same two (`build.py question_page`). Above it, where it sits: Home › the course › Browse, its title the last step (`pagehead`'s
  `trail`, as its breadcrumbs for search engines say). Home is `/`, the site's start page. The browser's Back returns to wherever it was opened from.
- **The page never scrolls.** The question's frame fills the room down to the screen's foot and scrolls it.
- **The tabs.** Question and Marking scheme (Answer for multiple choice); M switches. Below 1100 px, Details too, and
  on a phone the supplementary sheets. Each is shown in the question's place, the question kept under it with its zoom
  (`questionTab`, `showPane`). At a width with room for it, the question's tab is shown again.
- **Supplementary sheets** beside the question, a tab each (`suppColHtml`). Below 1100 px, under it, each in half the
  room; on a phone, a tab.
- **The side panels:** Details; Parts; the relationships it uses; the site's wording under them. Below 1100 px, the
  Details tab.
- **On a phone,** the head is one line: the title, and its buttons as icons. There's no full screen.
- **Credits** under its sheet, a supplementary sheet's under its pages (except those a page already prints:
  `unprinted`).
- **A dated question** (`dated_note`) says what has changed (`.q-dated`). A built paper does not.
- **Printed** (Ctrl+P): the head's label, the tab's sheet at printed size, credits, sources or sheet, and the foot's
  wording, on A4 in the default light scheme. Frames are kept whole on a page unless taller (`PRINT_ROOM`).

An unknown id goes to Browse, saying so ([overview.md](overview.md#addresses-and-routing)).

## Practice

Code: `practice.js`, `practice.css`. State `PR`, per course. Addresses: `/<course>/practice`, `/practice/do`,
`/practice/mark`, `/practice/results`, `/practice/past-<id>`. With no set in hand, `do`, `mark` and `results` become
the setup's, as does a past set not kept.

### The setup (`renderSetup`)

- **Two columns.** What: unit and topic, section, type, difficulty, your practice and starred (`PR_MAIN`), with All filters; questions sent here take their place, with Back and
  "Choose with filters instead". How: the rest. A paper is practised with the parts it keeps (`BD.keep`, `prParts`).
- **Mode:** One at a time, or As a paper.
- **How many:** three or four numbers of questions, the course's own (`prSizes`: the default takes about an hour or less
  at the exam's pace, 10 in Higher Physics and 1 in Higher History), All N, or Custom, by each section's questions or
  marks (`prCustom`, `runsToMarks`), with "A full exam" chips. A shared set is practised whole. The questions that share
  a case study or booklet are chosen together and in printed order (`runsOf`), cut where the number asked for ends: a
  case study by where it is printed (the index entry's `case_at`, build.py).
- **The timer**, as a paper: No timer (default), Less time (−20 %), Exam pace, Extra time (+25 %), from the exam's
  minutes per mark.
- **The order**, behind More options: As sent, Shuffled (`hashOf`, `newSeed`) or Newest paper first (`newestFirst`).
  Shuffled, those that share a case study or booklet stay together. One at a time, a mixed set offers "Multiple choice first".
- **The start bar:** the set in a line, Share and Start; held at the foot below 1024 px.
- **Carry on.** A set left part-way is kept in `qb-practice`, written after every change and when the page is hidden
  (`prKept`, `prKeep`). A timed paper returns with its clock stopped.

### Your practice (`pastHtml`)

Under the setup, once a set is kept.

- **Past sets.** A set is kept once it is finished or has a mark, as it stood when last changed: `prKeep` writes it
  whenever it changed (`prSetNote`), so a paper marked after Finish is kept marked. A set whose write a closing page cut
  short is kept at the next visit, from `qb-practice`. The newest 200 of each course (`PR_SETS_MAX`) are kept, in IndexedDB
  ([../format.md](../format.md#what-the-browser-keeps-the-bank-format)).
- **The period.** Today, 3 days, Week, 2 weeks, Month (default), 3 months or All (`PR_PERIODS`), from the start of a day,
  one choice for every course (`qb-period`). Only its sets count.
- **The figures:** Your marks over its sets; Full marks and Lost marks, as questions, each by its latest try in the
  period, and how many were not marked.
- **By topic**, most lost first, four of them and All topics, each with Practise this topic (`topicHtml`, `byTopic`, as
  the results'). A topic sharing another's name has its unit after it, as in the filters' chips (`topicAlone`).
- **Past sets**, newest first, eight and Show all: name and when, mode, questions, the time a paper took, marks. Those
  outside the period are faded, "not counted". One opens its results.
- **Marks are coloured by grade** (`prGrade`): A from 85% and from 70% greens, B and C oranges, D and below red. They
  are scheme colours (`--g-*`, themes.js's `thGrades`), each an ink, so the light schemes' oranges are browner than the
  dark schemes'. The results colour the same way.

### A past set (`renderResults` with its record)

Its results as when it was done, a set's questions no longer on the site left out, its date in the line under the
heading, with Practice as the way back, Try again (the same questions and parts) and Delete, with Undo. A set deleted
while it is the one in hand is not kept again (`dropped`). Practise similar from here comes back to it.

Settings' Clear my practice record clears the course's past sets with its record, and Undo brings both back. A backup
carries them ([My library](#my-library)).

### One at a time (`renderOne`)

- **The question**, only the parts that match, with Show for the rest, and credits.
- **Its head**: where it is from, Star (`prStar`: Browse's stars, `toggleStar`; S too) and its marks (`qHeadHtml`). On a
  phone it's one line, with the short label and Marking for Show the marking scheme; in Mathematics the marks and
  Calculator or Non-calculator (`calcNote`) go under the label.
- **The answer:**
  - multiple choice: a column of letters, and each option a button where printed (`optionBoxes`, `.q-opt`). A click or
    letter or number key marks it (1 is A), and the answer is boxed in green, a wrong choice in red. An option whose box runs into
    another's is its letter alone.
  - a tick-box question (`ticks`) keeps its printed boxes: each option a button, drawing a ✓ in the box (`at`,
    `.q-tick`), marked as a letter is. Several ticks in one part stay self-marked.
  - a written question takes the whole width, with Show the marking scheme in its head (M shows and hides it): a window
    beside it ([The windows](#the-windows-beside-the-questions-renderwins)), with Your marks at its foot. A button folds
    them to one line, their total and Full marks, on a phone folded to start with (`marksOpen`).
- **Marks** go part by part, a joined bar of numbers (`numsHtml`), with Full marks (F while the scheme is shown). The
  parts go down as many columns as fit, each as wide as the question's longest bar, with the total under them
  (`partsMarkHtml`). A series' `halves` goes in halves. A bar too long for the panel goes in rows of ten, 11 under 1
  (`practice.css`, the `marks` container).
- **An essay** with `criteria` has a bar per criterion (`markParts`: parts `c1`…; one criterion is the question's own
  `q`), each name over its bar, as many side by side as fit (`.named`), with the total in the panel's heading. A
  criterion's `bands` split its bar into a short bar per band (`bandsOf`).
- **Languages' marks.** A question with `pegs` has only those marks on its bar (`markSteps`). One with `units`, a
  translation, has a bar per unit ("Unit 1"…), in the parts' columns.
- **An either/or question** is worth one alternative's marks (`partsMarks`). Every alternative has its bars, and the
  question takes the higher's (`prAlt`, `prCounted`).
- **The top bar** stays in view, with no heading above it: Previous, progress, "1 of 10", Next, sheets,
  supplementary sheet, the calculator, Share, End. On a phone a strip, with Previous, Sheets, the calculator and Next at the foot (`.pr-onefoot`). Arrow
  keys move too; ↑ ↓ and Page Up and Down scroll the question's panel while nothing that scrolls or
  moves by them has the focus. The progress bar has a step per question, coloured by its mark; striped if skipped, dashed if partly
  marked.
- **The page never scrolls.** The question scrolls in its own panel, down to the screen's foot, less a phone's bars.
- **Finishing.** End goes to the results, asking first if questions are not done. Next and previous are loaded ahead.

### As a paper (`renderPaper`)

- **The paper.** The set laid out on pages as the builder lays out a paper (`prLay`, through `bdAs`): one booklet, its
  questions numbered throughout as the marking numbers them, where each is from on a rule over it (`source`), Star at the rule's end (`prDrew`) and the acknowledgements on the last pages. The recipe's supplementary
  sheets, "[Turn over for SECTION 2" page and marker's grid are left out (`PR_SKIP`): the sheets open in the panel. A
  part left out is marked where it was, with Show (`q-show`).
- **One frame.** The pages scroll and zoom in one frame filling the room under the bar (`.pr-pages`), as wide as it
  allows up to Question size (`prFit`), from 30 % of print to six times; the page never scrolls. The pages are drawn as
  the builder's are, those in view first (`BD.later`, `bdDrawLater`).
- **Multiple choice** is answered on the question's options (`prDrew`, `optionsOn`, `pr-pick`), a click again clearing
  it, and marked at the end.
- **The margin** printed beside the marks, "DO NOT WRITE IN THIS MARGIN", is hidden.
- **Answer spaces** are closed (except ruled one-line spaces, `bdAlwaysSpace`, capped to `bdAlwaysH`): the paper is
  answered on paper. While drawing is open each opens as printed
  (`prSpace`, `BD.practice`), or with Expand answer spaces off only one drawn in; a course answered on lined paper gets
  ruled lines (`bdLinedSpace`), and a multiple-choice question a blank space (`bdPracticeSpace`). Drawing opened or closed, or a stroke opening or closing a space (`prAsked`), lays the
  pages out again, the part at the top of the view kept where it is on the screen (`prRelay`).
- **The bar:** the paper's name and size (not on a phone), the clock at the pace chosen, with Pause, the sheets, Full
  screen, Share and Finish.
- **Marking** (`/practice/mark`) is the one-at-a-time page (`renderOne`, `marking`). Each written question has its scheme
  shown and Your marks under it. A section's multiple choice is one step (`prSteps`): the question shown, with the
  answer grid beside it (`mcGridHtml`), a row of letters for each question, your answer red where it's wrong and the
  answer green. A question's number shows it. One not answered on screen has its letters, to give the answer written;
  a tick-box question has its line, or Correct (`markedState`, `mcOk`). See the results is in place of End and Finish.
  The question's own sources and sheets have their button, closed at first; opened or closed, they stay so for the next
  question (`suppClosed`), its scheme in front. On a phone they close with each question. The course's sheets and the
  calculator are not offered.

### The results (`renderResults`)

- **With marks:** Your marks and Marks lost, with Practise similar questions; By topic, most lost first; each question,
  with Similar. A partly marked question is grey.
- **Similar** (`pr-similar`): the setup with its own filters set: the topics marks were lost on, and Not tried (so none of the set). A line under What says so while any filter is on, and Back to results is in the head, until a set starts (`PR.similar`).
- **Without marks:** "Set done".
- **Actions:** Do them again, New set.

Each try goes in the practice record (`noteTry`).

### The windows beside the questions (`renderWins`)

The marking scheme and the sheets (the course's, a question's supplementary sheets and its sources) open as windows
on either side of the question or the paper, under the run bar.

- **What is open.** `PR.wins` holds the open sheets' ids, in the order they were opened; the scheme (`ms`) is open where
  the question's is shown (`schemeOpen`), and its marking principles (`mp`) with it where it has both (`rulesOpen`). Your
  marks is at the foot of the scheme, or of the principles while they're in front of it. Each run bar button opens and closes its own sheet (`winsToggle`), the
  questions' own together; a phone's one button opens and closes them all, named after the question's own (`paneName`)
  where the course has no sheets.
- **Where each goes** (`winAt`, kept in the browser for every course, `qb-windows`): the sections in order, each its tabs
  in order, by kind of window (`winKind`): the scheme, a sheet of the course by its id, a question's sheets by their
  number (`side:0`), so that the next question's open where the last one's were put. A closed window keeps its place.
  The question (`q`) is a section among them, never shared: those before it are on its left. An order kept without it has
  it first. Until one is dragged, all are on its right, the scheme has a section of its own, and a sheet not opened before
  joins the sheets open, the principles the scheme (`winPlace`). The principles don't widen a section they share.
- **Sections** (`winGroups`). From 1024 px there are as many as fit (`winFold`): the question and every window at its
  least width or more, the last two sections joined as tabs until they are, and parted again when there is room. With one
  on each side of the question, they join on its left. Narrower, all share one, under the question, or on a phone in its
  place.
- **Tabs** (`winTab`). Every window has a tab, on its own or not, with its own close button (the principles close with the scheme). Only the one in front has
  room for it; on another it shows over the end of the name, under the pointer or focused. A tab has a grip where it can
  be dragged. The one in front is the last brought there (`PR.recent`). Esc closes the sheets. On a phone the tabs have
  no close buttons: one Close shuts every window and shows the question.
- **One grid.** Every window is an item of `.pr-work`, its place set by the styles (`--col`; the columns are `--pr-left`,
  the question's, its answer's, then `--pr-wins`). The question stays first in the document, whatever is on its left, as
  the arrow keys, a pinch and the Draw button go to the first question they find. A window's element is kept while
  it is open (`winEls`), so a new question, another tab or a change of width keeps its scroll and its zoom. One behind a
  tab is hidden, not removed, and is drawn once it has been in front. A sheet is drawn again when its note or its marked
  lines change, the scheme with each question.
- **The slide** (`winsSlide`, `WINS_MS`). From 1024 px a new section slides in from the screen's edge on its side of the
  question, or from behind the section nearer that edge, and a closed one slides out the same way, its
  elements put back over the page until it is gone. The question and the other sections go with them, from their old
  places and widths to their new (`winsMorph`).
  - The new layout is made at once and only what is drawn moves: a panel is laid out at the wider of its two widths, with
    its right edge moved by a clip.
  - Its animations stay paused and are set to one time in each frame, at most `WINS_FRAME` ms on, so a slow frame holds
    the slide back and skips none of it.
  - A tab joining a section, the window dragged, a change of the page's width and a new question are in place at once, as
    is everything where the device asks for less motion.
  - Narrower than 1024 px a new section fades in (`fades`).
- **Widths** (`winsWidths`). A page's least is `WIN_LEAST` px per pt of its printed width, the question's `Q_LEAST` px
  too; its most is the question's size. Room over the least goes to the question first beside sheets alone, and to all
  in proportion beside the scheme. A sheet larger than A4 (a map) counts as A4, and takes what is left over. The widths
  come from the pages' printed widths (`winPt`), not from the room they have, so a fold never undoes itself.
- **Dragging** (`winDrag`). Where the page is wide, a window is dragged by its tab.
  The calculator's tab has a drag of its own (below).
  The tab follows the pointer, and the windows and the question slide at once to where they would be with it let go
  there, with an outline round its section or its tab. Letting go changes nothing more; elsewhere, all goes back.
  - Where the pointer is counts against the places as the drag began (`places`), not as shown, so that a place moving
    under the pointer never flickers.
  - On a section's tabs, or the middle of its page: a tab there. On the left or right third of its page: a
    section of its own on that side. On the left or right half of the question (with its answer's column): a section of
    its own next to it.
  - With no room for another section it goes among the tabs; beside the question, those on that side, or with none there
    its own section goes across whole. Where nothing would change there is no outline.
  - Sections joined for want of room when a window is let go stay joined.
  - Esc, or letting go off the windows, leaves all as it was.
  - Tabs with more than fit (`.over`) scroll sideways under a finger; one is dragged from them up or down.
- **Pages.** Most of the margin cropped, all of a sheet's pages at one size.
- **Keys.** Away from a multiple-choice question, a number opens its sheet or brings it to the front, and closes it when
  it is there already.
- **A question's own sheets** open with it, one at a time (`suppFollow`); closed by hand they stay closed for the set.
  On a phone, where a window takes the question's place, each question opens with every window closed.
  Their names are "Sheet 1", or the sheet's own. The windows close on leaving the set's pages.
- **A sheet closed** below 1024 px keeps its element in `winEls`, so it opens again at the same place and zoom.
- **Sources** are windows too; the button is called by what it opens (`sideKind`, `sidesName`): "Passage", "Map",
  "Worksheet", "Prescribed text", "Sources and sheets".

### The calculator (`calcEl`)

A scientific calculator for the courses whose papers' covers say "You may use a calculator.", and for the sciences and
engineering, whose questions need one (`CALCULATOR` in `profiles.js`). It's opened and closed by its own button. It works
as Casio's fx-991CW+ UK does in its Calculate app, with that calculator's settings and defaults.

- **Its face** (`calculator.js`, `calculator.css`) is drawn in units of its width (`--u`; `CALC_W` by `CALC_H`), so it has
  one shape at every size and fills what holds it. Its colours are mixed from the scheme's (`--calc-*`, themes.js).
  `CALC_ICONS` are Phosphor's bold icons.
- **Floating**, it lies over the page with nothing behind it, and nothing on the page moves. It's moved by its handle and
  resized by its bottom left corner, which is marked, or with a mouse by any corner. It keeps within `calcRoom`, no
  narrower than `CALC_LEAST`. It first opens clear of the Draw button (`calcFirst`), and then where it was left (`calcAt`,
  `qb-calculator`).
- **Docked**, it's a window as the others are, of the kind `calc`, at first in a section of its own. It has a tab only
  while it shares its section (`calcAlone`), and its handle always. The section is as
  wide as the calculator's height makes it (`calcWide`), up to `CALC_MOST`. Sharing one with a sheet, it's as wide as the
  sheet needs whichever is in front, with the calculator in the middle.
- **From one to the other.** A click on the handle docks or floats it. Dragged by the handle or the tab (`calcDrag`), it comes
  loose, and where it's let go decides:
  - Over a section's tabs, it docks as one of them. At either end of their strip (`CALC_END`), it has a section of its
    own on that side. The question has no tabs, so its head doesn't take it.
  - A floating one stops at the screen's edge. Pushed on past it by `CALC_PUSH` px, it docks on that side.
  - Anywhere else, it floats there.
  - With no room for another section, it goes where a sheet would (`winDropped`).
  - The windows make room before it's let go, round a place held for it (`CALC_PLACE`), which shows through it. Esc puts all back.
- **One element.** It's the same element floating and docked, and it's never moved in the document during a drag, as that
  ends a finger's drag.
- **Narrower than 1024 px** it always floats. On a phone it has one place, at the screen's foot and over the bars, as
  large as the screen allows. Its handle only drags down: let go past `CALC_SHUT` px, or flicked, it slides off and closes, and otherwise it goes back
  (`calcDropped`). A tap on the handle closes it too, as does the button on its top
  right corner (`.calc-close`), which only a phone has. Opening the sheets closes it there, as the next question does.
- **On a non-calculator question** (`noncalc`) it's disabled where it is (`calcOff`): its keys fade and its screen says why. What's typed, its
  menus and its history are kept for the next calculator question. It can still be moved, docked, opened and closed, and the page's own
  keys work though it has the focus. The marking scheme doesn't enable it. As a paper, it's disabled only if every question is non-calculator.

What's typed and worked out:

- **A calculation** is a row: a list of digits, signs and functions' names as strings, and of what has places to fill in as
  `{t, s: [its rows]}` (`calcmaths.js`, at its top). `CALC` holds the row, the cursor in it and its answer.
- **The working-out** (`CM.work`) follows the manual's order: 6 ÷ 2π is 6 ÷ (2π), and ×10□ holds its number together. It puts
  in the brackets those two take. A mistake is thrown with the row and place it's at, and the cursor goes there.
- **An answer** is kept exactly while it's a fraction, a sum of up to four roots, or one of these times a power of π, in whole
  numbers up to 10¹¹⁰, beside an ordinary number (about 15 digits). A number within rounding of a simple fraction becomes it (`near`).
- **Shown** (`CM.show`), it's exact within the manual's limits (a fraction's ten digits, a root's 99√999), and otherwise a
  decimal of ten digits. `FORMAT` changes from one to the other, and SHIFT then `EXE` gives the decimal. SHIFT then `FORMAT` lists
  the ways it can be written (`CM.ways`), prime factors and recurring decimals among them; FORMAT Key swaps the two.
- **Of x** (`OF_X`): differentiation (Ridders' method), integration (Gauss-Kronrod, halving the worst part) and sums work a stretch of
  the row out again for each *x* (`along`). The first two are right to about 11 digits. Past `MOST` goes, or 300 halvings, it's "Time Out".
- **In one line** (Input/Output's `LineI` settings, `calcInLine`), a row has signs only: `⌟` for a fraction, `√(`, `ˣ√(`, `^(` and `⏨`
  for ×10□. `log□` types nothing. The calculation goes on to more lines, with its answer under it. The answer is a fraction only when
  fractions and no decimals were typed (a value's `typed`), and never has a root or π. The catalog leaves out what can only be drawn. SHIFT then `DEL` types over what's there.
- **On the screen** (`calcRow`), what is tall in a power moves the line down to make room. A calculation taller than the screen is
  drawn smaller, and a long one moves sideways with the cursor. It keeps its size once its answer is shown, unless the answer would lie over it (`calcScroll`).
- **SHIFT** lasts for one key. Each key's two labels change places (`.shifted`); a key with nothing under SHIFT does its own job.
  The keyboard's Shift does the same for as long as it's held (`calcHold`), whether or not the calculator is selected, for clicks and for typing (`calcGold`): Shift and S is sin⁻¹.
  A character that Shift types, such as "(", "+" or "A", stays that character.
- **Up, down and `HISTORY`** go through the calculations done since the page opened, and back to what was being typed. `HOME`
  forgets them. The last answer, `Ans`, is kept in the browser.
- **The keyboard** types into it while it has the focus, which a click gives it (`CALC_TYPED`). "/" is the fraction key; ÷ has only its own key. None of the page's own keys work then, except Esc and "?".
- **A menu** (`CALC.menu`, `calcMenuHtml`) fills the screen, over the calculation. It's worked by the arrows and `OK`, a row's number or a tap;
  `BACK`, left or Esc goes up a list, and `AC` closes it. The other keys do nothing in it.
- **Settings** (`CALC_SETTINGS`, `calcSettingsMenu`) take effect at once, on the answer shown too. A change of Input/Output clears the history, and
  what's typed if it goes to or from one line. Complex Result, contrast, power off and QR Code are left out.
- **Catalog** (`CALC_CATALOG`) types what's chosen. Its constants are CODATA 2022's and its conversions NIST SP 811's (`CONSTANTS` and `UNITS`
  in `calcmaths.js`). A list in two columns (`two`) is worked by all four arrows.
- **Letters** (`calcLetters`): `VARIABLE` lists what A to F, *x*, *y* and *z* are, 0 at first. One is recalled, edited or given the answer shown;
  typing a number changes the one the bar is on. They're kept in the browser with `Ans`. `Pol(` and `Rec(` put their two answers in *x* and *y*.
- **_f(x)_ and _g(x)_** (`CALC.fns`) are kept until the page closes, the settings are reset or the typing goes to or from one line.
- **Typing a letter's value or a function** (`calcFill`) sets the calculation aside; `EXE` or `BACK` brings it back.
- **Undo**, in `TOOLS`, puts back what the last key changed (`calcDo` keeps it), and again undoes that. `HOME` forgets it.
- `i` does nothing: complex numbers aren't built.

### Sources

History's sources are pieces of the question naming them (`source:B`), shown beside it, not inside.

- **Beside the question.** Wherever sheets go, sources go first (`sidesOf`). Sources together no taller than `SRC_STACK`
  are one tab, "Sources B and C". A question's drawing leaves them out.
- **Their names.** "Source A" as printed (`sourcesName`). A text several questions share (`n: "case"`) is called what
  the course's exam has there (`sharedName`): "Passage", "Text", "Case study", "Scenario"…, from `SHARED_NAMES` in
  `site/settings.py`, by course, subject or family and exam section. Practice's panel, as a paper, shows a shared one
  once (`ctxSupps`), and each tab starts with its questions' numbers: "Q1–3 Passage", "Q4 Source C".
- **Open or closed** (`materialOf`): each marked part's `material` says what it does. `uses` and `helps` open it;
  `context` keeps a closed tab (`sideTab`); none asks for nothing. Where they differ the most open wins. A question none
  of whose parts has `material` has it open.
- **The lines a question names** (its `lines`, the parts drawn's) are marked on its passage with a highlighter band,
  on a sheet's pages or its extract, once the question is in (`lineBoxes`, `fillLines`, `fillSource`), and what scrolls
  the passage brings the first a quarter of the way down (`toLines`): Practice's panel (one at a time and marking, never
  a paper being answered), Browse's window and the question's page in full screen.
- **Drawn as printed** (`drawSource`), zooming as a question does.
- **In a built paper** each question's sources print above it; one a part names (`part`) prints above that part and goes
  with it.
- **The editor** draws them after the parts.
- **Older editions.** A note over a sheet the question was sat with an older edition of (`sheetNote`).

### Sharing (`shareLink`, `openLink`, `share`)

A set goes as a link: `/<course>/practice#s-<questions>!<what the parts match>!<mode>`.

- **The questions** are three-character share codes (`codeOf`), packing folder, year, paper and number; a course whose
  ids do not fit goes as `~id`s.
- **What the parts match** is written and read as Browse's address is (`choicesAddress`, `choicesOf`):
  `topic=ODU.motion&hard=yes`. Empty where every part is shown. A name that the course doesn't have is ignored, and so is
  what older links hold there (places in the course's lists), so those open with every part.

The window has the link, a copy button, a QR code and the device's share sheet. The opener gets the same questions and
mode, and is told how many the site lacks. Your own questions are left out, and it says so.

## The paper builder

Code: `builder.js`, `booklet.js`, `cover.js`, `pdf.js` (loaded with the page, or Practice's paper: `build.js`), `paper.js` (the paper in hand,
its saving and files), `builder.css`. Address: `/<course>/build`. State `BD` (with `state.basket`), per course. No heading: the title is the cover's.

### The frame (`renderBuild`)

- **Left: the contents** (`bdContents`, `bdRow`), Add questions first. Each question two lines: number, source, marks,
  topic. A question whose words name a page, or a question the paper can't renumber, has a note to
  check them (`bdRefs`). One whose passage is printed again, because others stand between it and the question before
  that shares it, has a warning (`bdPassagesApart`). The marks
  breakdown under it (`bdBalance`), in view while the contents scroll, folded to its title and bar as last chosen
  (`bdbalance`): by unit and topic, by kind, routine (each part's own, so both choices of a section count). An either/or question's alternatives share its marks.
- **Middle: the pages** as they will print, opening as wide as fits. A dashed Add questions stands under the last end
  marker, on screen only (`bdPlaceAddSlot`).
- **Right: the paper's panel** (`bdPaperPanel`): its name, which renames it; saved state and Save (Ctrl+S); summary (`bdSummaryMarks`: of two chosen sections, the larger, with both
  said); Print…, Share, New paper, ⋯ (Practise this paper, Save a copy, All saved papers); the layout settings.
- **What the pages show**: one switch over them, in words (`bdShows`): each booklet (`bdBookName`), Answer booklet,
  Marking scheme. A booklet's jumps to it, lit as the pages scroll.
- **Zoom and pages across** float over the frame's foot:
  - − and + step from 30 % to 300 % of print, and the % (the zoom) goes back to fit; Ctrl and the wheel or a pinch
    too, the point held. The pages zoom in their frame (`bdFrameNew`, [Zoom](#zoom-and-full-screen-zoomjs-zoomviewjs)),
    fit being as wide as the room allows (`bdFit`). A redraw keeps the zoom and the place; another paper loaded starts
    at fit. Hit tests on the pages use the zoom shown (`bdPx`);
  - one page or two across (`.bd-sheets[data-view="spread"]`, `qb-bdview`), which goes back to fit.
- **Narrower screens.** Below 1280 px the panel opens from Paper. Below 1024 px the contents too, from Contents, with
  Add beside it.
- **Scrolling.** The page never scrolls: the pages scroll in their frame, filling the room to the screen's foot, and
  the contents and the panel each in their own column. The booklets' switch and the zoom are over the frame. The
  question in view is marked (`bdSpy`).

### The contents

- **Reordering.** A row drags within its section; on touch, hold first. Alt with arrows moves it.
- **Finding a question.** A click finds it on the pages; a hover previews it (from 1024 px).
- **A row's ⋯** (`bdActs`): Choose parts, Start on a new page, Open, Edit a copy, Remove (with Undo), Answer space…
  (`bdSpacesHtml`).
- **The title's ⋯** arranges each section by topic, year or marks, shuffles, or removes all.
- **Removing a question**, here, on its page or by deleting it, takes its settings with it: its parts, stated results,
  answer spaces and page breaks (`bdTakeOut`, `BD_ID_FIELDS`). Undo puts it back in its place with them.

### Working on the pages (`bdTools`, `bdSpaceHtml`)

A question picked has a tick box in the margin beside each part kept (`bdTicksHtml`): unticked, the part goes, with Undo
(`bdDropPart`), the message saying where a kept part that used it has its result stated instead. A question's last part
cannot be unticked.

**Undo.** Ctrl+Z and Ctrl+Y (`bdStep`, `bdUndo`), a step for each redraw, up to 100; also in the bar on tablet and
desktop (`bdBarTools`).

- **A question's tools.** Pointing outlines it and shows its tools above it. A click picks it.
- **Answer spaces.** Shown dashed, in the builder only. A handle drags and − and + step as the editor's do: a ruled space
  by whole lines, any other by half lines (`spaceSnap`, `spaceStep`, paper.js); its size, a way back to the exam's, a new page after the part.
- **Space limits.** A space grows to its page's foot; grown past the room under its question, a new page after its part
  is set (`bdOverflows`). Dragged to nothing, a dashed line stays. A part the exam gave no space has none (`bdNoSpace`).
  An answer booklet's space carries on over the page's foot (`BD_CARRY`, its number again over "(cont)" on the next
  page): − and + have no limit, a drag goes to the foot of its last page, and its size is all of it (`bdSpaceH`).
- **Lined paper.** A course answered on lined paper (`bdLined`) has no Answer space setting and never a space; the
  editor offers none. Only Practice gives its parts spaces, while drawing.
- **Alternatives' space.** A question answered by one of its alternatives, the last of which alone has a space under
  it ("Attempt either A or B. Write your answer in the space below", Biology's), has it after whichever is kept last
  (`bdSharedSpace`).
- **Spaces inside a piece** (`a@1`): the piece is drawn in slices round it (`bdSlices`, `bdSpaceInk`). `drawQuestion`
  closes them unless Draw opens them or the space is one ruled line (`bdAlwaysSpace`); the editor shows them as printed.

### The layout settings (`bdLayout`)

A new paper is a test: the exam's pages and sheets are off. **Exam pages** is a tick box over those the paper has room
for (`bdExamPieces`, `bdExamAll`, `BD_EXAM`). Its name and count fold them, as last chosen (`bdexam`), open at first.

| Setting | Values | Notes |
|---|---|---|
| Time allowed | Hours and minutes typed, or stepped by 5 min, from 5 min to 24 h (`BD_TIMES`) | From the marks at the exam's pace (`bdMarksTime`) until changed. Of two chosen sections, the longer |
| Booklets | Two or One | Not for a family printed as one (`single`), nor a paper of one section |
| Answer space | As in the exam, or None | Asks first with spaces changed by hand. Not for a course answered on lined paper |
| Exam pages: Covers | On/off, Edit | Opens the cover editor |
| Exam pages: Blank pages for booklet printing | On/off | Pads to a multiple of 4 |
| Exam pages: Grey edges | On/off | On answer booklets |
| Exam pages: Multiple choice answer grid | On/off | Only with space and questions a grid can take. Off, the covers say to circle the answers |
| Exam pages: Answer grid instructions | On/off | Only with the grid |
| Exam pages: Extra answer pages | On/off, 1–6 | Only with space |
| For the questions: each sheet printed in the paper | On/off | Off |
| For the questions: Additional graph paper and diagrams | On/off | What questions bring to the back (`bdBackOf`); off, those pages and the line naming them go |
| Questions: Numbering | Per section, Throughout | Not where the family fixes it |
| Questions: Relabel parts | On/off | (`bdLabels`) |
| Questions: Show where each question is from | On/off | Its long label on a rule over each question (`.bd-src`) |

### Adding questions and choosing parts

- **Adding.** Add questions goes to Browse with a bar back. A new question goes at its section's end, with the parts the
  page showed (`bdKeepShown`).
- **Choosing parts, on the pages.** Choose parts (a row's ⋯, a question's tools) picks the question, so its parts' tick
  boxes show (above). The parts left out are marked where they were, on the screen only: a dashed line naming them as
  the paper labels them ("Original (a)(i)" where relabelling has changed the labels kept), their marks, and Add back
  (`bdLeftOut`, from `place`'s runs; `bdKeepParts`). At least one part stays.
- **Stated results.** A kept part using one left out gets its result stated: the bank's `given`, or an empty one to type
  where the bank has none. Marked on the screen with Edit, which opens it where it is printed (`bdGivenPop`), with Add
  back for the part it stands for. Typed the typing aids' way, drawn by `givenFrame`, formulas typeset when the paper
  is drawn (`edTypesetRuns`).

### The marking scheme view

Marking scheme puts the instructions in place of the pages, showing only the kept parts, numbered as in the paper. New
page starts a question's marking on its own page (`BD.msbreaks`). Switching keeps the question in view (`bdSwapView`).

### Export, keeping and sharing

- **Print…** lists the paper's documents with page counts, ticked, and any page running past its foot (`bdPrintWindow`,
  `bdDocs`). A sheet issued as its own booklet (`separate`) is listed too, unticked. A paper's maps (`bdMaps`) each have a PDF button, one page at printed size (`pdfMap`), never printed with
  the A4 documents. Print draws into the print view (`bdPrintView`, `bdPrint`):
  - each page on its own A4 sheet (`.pv-sheet`, `@page`);
  - screen marks left out;
  - covers refer to pages of their own set (`bdDocPages`);
  - a drawing through a mask (`MASKED`) printed as a picture at 4 px a point (`bdFlatten`; Chromium prints a faint frame
    round it otherwise);
  - Ctrl+P prints the documents in view (`bdInView`, `beforeprint`, `afterprint`).

  **Download PDF** writes the ticked documents (`bdDownloadPdf`, `pdf.js`'s `pdfOf`): a file each, or one
  (`BD.pdfFiles`). With a file each, Print offers each its own job (`bdPrintName`). Each page is written from the print
  view as laid out, each glyph where the browser set it (a Range round each character), in the sqa fonts embedded whole
  from TTFs (pdf-lib's subsets lost glyphs), or, where they lack a character (typed Urdu and Chinese), as the browser
  draws it, a picture at `PDF_WORDS` (`pdfWords`); figures and formulas as vector paths, one with a mask or pattern as a picture
  at `PDF_RASTER`. What the writer cannot draw is named (`missing`), and the builder's test fails on it.
- **Keeping.** Save keeps the paper. The panel says "Saved" and when, or "Unsaved" by a red dot (`bdLoad`, `bdDirty`).
  Leaving with an unsaved paper asks (`beforeunload`); opening another too (`bdAskToSave`). A question no longer on the
  site drops out.
- **Kept in this browser.** Each course's saved papers and paper in hand, in IndexedDB
  ([../format.md](../format.md#what-the-browser-keeps-the-bank-format)): written at once when saved papers change, soon
  after any change (`bdKeepSoon`), when hidden, and as the page is left (`bkLeave`). A save asks to keep storage (`bkKeep`).
- **Share** (`bdShareWindow`):
  - a paper of bank questions goes as a link with a QR code (`bdLink`), holding the whole paper as base64url JSON.
    Opening puts an unsaved copy in the builder, checked as a file is (`bdOpenLink`, `bdCleanSnap`);
  - one with questions of your own goes as a paper file (`bdFileOf`); any can;
  - the device's share sheet where there is one.

## Booklets and marking instructions

Code: `booklet.js` (`bdBooklets`, `bdPage`, `bdSchemePages`), with recipes in `profiles.js`.

`bdAs` lays out another paper the same way, Practice's set: its questions and its fields of `BD` stand in for the
builder's paper while it runs. That paper's `BD.practice` gives its answer spaces (`space`), the recipe's steps it
leaves out (`skip`) and what is added to each frame drawn (`drew`).

The booklets follow the SQA's 2025 National 5 booklets, measured in pt from `shared/booklet_reference/`. Pages are drawn
in pt (1 px = 1 pt) and scaled whole.

### Recipes

A booklet is a list of steps (`booklet.two`, `booklet.one`).

| Step | What it puts in |
|---|---|
| `cover` | The cover, when Covers is on |
| `sheets` | The course's sheets that are on. One issued as its own booklet (`separate`) is never in the paper: the cover names it, and the Print window offers it |
| `section:<k>` | A section's heading and questions (`sectionTitle`). A paper of one section (`severalSections`) has its total in place of the section's number and name, here and on its covers, grid and marking scheme |
| `sections` | Every section the booklet holds: `of`, or all |
| `spaces` | A separate answer booklet's spaces, under each number in the margin, carried on over a page's foot |
| `mcqHow`, `grid`, `gridBack` | Section 1's instructions, the grid (`BD_GRID_ROWS` a page), a blank back |
| `startEven` | A "[Turn over for SECTION 2" page, so the written section starts on the left |
| `end:<key>` | The end marker, 34 pt under the last question, nearer on a short page, at last in the foot's "[Turn over" spot (`BD_END`) |
| `answers` | A question's answer pages, blank and headed "SPACE FOR ANSWER FOR QUESTION 9", "(continued)" after, straight after it with space on: as many as its words name ("in the space below and on pages 26 and 27", `BD_ANSWERS_LINE`, the line renumbered as graph paper's), else its `answer_pages` (`bdOwnAnswers`) |
| `graph`, `additional` | Pages a question's lines name, with space and a part asking. A question's own graph paper (`BD_OWN_LINE`) right after it; additional paper (`BD_MORE_LINE`) at the back. A copy of a question's diagram where the paper offers one again: its hand-set `additional` (`bdAdditional`). The question prints this paper's page (`bdRepaged`, `BD.backAt`). Elsewhere the additional paper's line is taken out (`noMoreLines`), and a diagram's line is written by the builder (`bdLineOf`). Many PDFs stop before these pages, so none comes from print |
| `extra` | Additional space pages (`plain` name, `bdNameOf`) |
| `marker` | The marker's grid |
| `supps` | Supplementary sheets, each headed by the paper's own line (over the text where the sheet prints no heading, `.bd-suppown`), and worksheets, each "Worksheet for question 3 (a)" (`bdWorksheets`; a page two share once, both headings on it, `bdOnPage`). A map is never one |
| `pad` | Blank pages to a multiple of 4, then the acknowledgements |

| Family (`profiles.js`) | Booklets |
|---|---|
| `BASE` (sciences) | Two: Section 1 — Questions, and Section 1 — Answer grid and Section 2 (Section 2 without the grid), the builder calling them so (`named`, `bdBookName`). One: all together. A supplementary sheets booklet when used (`SUPPS_BOOK`) |
| `SCIENCE_PAPERS` (`paper1` in its exam) | Paper 1 and Paper 2, each a question and answer booklet, or one |
| `technologies` | One booklet, numbered throughout, sections by number (`sectionNames: false`) |
| `technologies.lined` | A question paper, the cover naming its worksheets. The supplementary sheets' cover has the candidate's boxes when the paper has worksheets |
| `computing` | One booklet: Section 1, then Database and Web |
| `computing.lined` | A question paper |
| `mathematics` | Paper 1 and Paper 2, answered in the paper, or one |
| `mathematics.bookletAnswers` | Paper 1 and Paper 2, or one, each with its own answer booklet |
| `geography`, `history` (`SOCIAL_BOOKLET`) | A question paper, numbered throughout, sections named as printed |
| the written families' `lined` (`WRITTEN_BOOKLETS`) | A question paper |

The sheets' booklet is called what its sheets are (`bdSuppsName`): "Passages", "Prescribed texts", "Case study", "Source
booklet" or "Worksheets", else "Supplementary sheets". Where the questions' own words don't mention it, the question
paper's cover does (`APART_SHEETS`).

Each family gives the page geometry (`booklet.page`). `BASE`'s: a number at 67 pt; text 54-778 pt on a question page,
74-758 on an answer page. A separate answer booklet's (`APART`): spaces 70-760 pt, each number 6 pt under its
space's top, as the SQA's are measured, so the SQA's spaces fill its pages as they did.

### Placing the questions (`place` in `bdBooklets`)

- **Placed, then drawn.** A block is placed by its frame's height (`frameHeight`, `bdFrameH`) and drawn when its page is
  (`bdBlockEl`). `renderBuild` makes the pages but for drawings; blocks in view are drawn first, the rest a few at a
  time (`bdDrawLater`). Each frame's block has its key as `drawQuestion` names its frame (`a`, `a@1`; the rest of one cut
  between pages `a~`), which ink.js draws on. `bdDrawAll` draws the rest at once. `BD.eager` draws everything, and `builder.test.mjs` checks
  both come out the same.
- **Units.** Each unit is a part with its space, plus what comes before it.
- **Whole questions stay whole.** A question fitting a page is never split. A longer one breaks between units.
- **A unit no page holds** breaks between its pieces.
- **A space is never cut.** It moves to the next page (`bdMaxSpace`).
- **A part is cut only where its paper's page broke**, at the lowest such line that fits (`bdCutsOf`, `bdCutAt`,
  `BD_CUT_TOL`). A question of your own may be cut wherever no object crosses (`frameCuts`).
- **A single printed page taller than the builder's** opens its page, only that one (`bdTall`, `BD_TALL`): its foot to
  805 pt, then its top to 28 pt, what prints over the text moving up (`BD_OVER`, `--lift`). An answer booklet's opened
  page has no crop marks, and a booklet whose last page opened has a blank after it for the wording.
- **What even an opened page is too short for** is drawn just smaller (`bdShrunk`). Anything else past its foot is
  marked on screen (`pg.over`, `bdDocOver`). `pages.test.mjs` builds a whole exam and fails on anything past a
  foot.
- **A section's heading is never alone on its page.** Where its first question is too tall for what the heading
  leaves, the page opens as a taller page does (`bdTall`), the heading and what prints over the text moving up with
  it, when that holds the question whole or, failing that, its first block. A first block (or its piece to its first
  cut) that the page opened as far as it goes still cannot hold under the heading is drawn there, just smaller.
- **Breaks set by hand** (`BD.breaks`, `BD.pbreaks`) are followed.
- **A passage questions share** (`source:case`, the same `case_at`) is printed over the first of those next to each other
  (`bdSharesPassage`), and again where another question comes between. A copy of yours with its passage changed prints
  its own.
- **Numbers.** Each is the paper's, keeping the printed one's right edge (`fillSlots`).
- **Numbers in a question's words** ("Diagram Q4B", "answer question 11", "Questions 5 and 6 refer to…") are the paper's
  too (`qnRenumbered`, paper.js), and in Practice the set's. A list names those of its questions that are in the paper.
  A question that isn't in the paper keeps its printed number, and the contents say to check it (`qnLeft`). A lone number
  after an ordinary verb ("create question 3 for the app") is never changed. A marking
  scheme's words are numbered the same way (`qnScheme`), and its "Optional question — candidates select one from
  questions 2, 3, 4, 5, 6" is cut to "Optional question". Pictures keep their numbers.
- **Page furniture:** "page NN" at each foot; "[Turn over" on a right-hand page that goes on, "[Turn over for next
  question" where it ends 260 pt short before another question; in an answer booklet the corner marks, grey edge and
  MARKS column; a paper's MARKS over its marks. A number stands where printed; marks go in the page's column
  (`bdInColumn`), since a built paper mixes years.

### The notice and modified questions

Nothing says practice. Qualifications Scotland's wording sits at the foot of each
cover and above the number on each booklet's last page. Above it, that page lists questions modified from the originals
(`bdAdaptedLine`), replacing the line under each elsewhere on the site.

### The acknowledgements of copyright (`bdCreditPages`)

On each booklet's last pages, a row per question and part a credit names, labelled as the paper labels it (a shared passage's once, "Questions 1 to 9"), then per
supplementary sheet whose acknowledgements its pages do not print. Only kept parts'.

### The marking instructions (`bdSchemePages`)

- **The cover:** the level's block, title, course and "Marking Instructions", with the wording (`msCover`, `msNote`).
- **"Marking instructions for each question",** then Section 1's answers in a table (`tickAnswer`), carried over.
- **Each written question** goes under its header row: where the last ended if the whole fits, its rows joining as one
  table; else on a new page. Rows split between pages; a row taller than a page is cut where its paper broke. Only kept
  rows, numbered as in the paper.
- **A question with no rows of its own**, marked by the principles alone, has one naming them (`bdByRules`).
- **No heading is left alone** at a foot (`onward`).
- **Page numbers** count the cover. Wording and the modified line go on the last page.
- **Marking principles** print once, before the instructions: per set the general principles, then each type taken
  (`bdRules`, `bdRuleRow`, `ruleEl`). Each page of one is upright or turned as its paper's was, and as far across
  (`bdRuleTurn`): a language's rules are upright and its grid of marks turned.
- **Headings as the course's papers print them.** History's (`HISTORY_MS`, `msSection`, `msPart`) and Geography's
  (`GEOGRAPHY_MS`); others "Section 1", or the section's name (`SECTION_NAMES_ONLY`).
- **Pages turned.** A question whose scheme printed on wide pages goes on turned pages (`bdWide`, `BD_MSGL`, `.bd-land`,
  `@page land`, `pdfPage`).

## Covers and the cover editor

Code: `cover.js` (`cvCover`, `cvOpen`, `cvSections`, `cvFit`), `cover.css`. State `CV`, saved with the paper
(`cvSaved`, `paper.js`).

### The covers

Drawn as the SQA's, without its logo, barcodes or "National Qualifications":

- the level's block, in sqa-font Bold;
- the line beside it, a school's own, with a placeholder;
- the title, where the SQA prints its code;
- the subject and booklet's name;
- the date and time;
- directions, or FOR OFFICIAL USE and Mark boxes, details, total marks, sections and instructions, with the paper's own
  page numbers (`cvFacts`).

Where to answer and what to hand in follow the layout. Multiple choice is circled where it's printed (or its box
ticked), or answered on the grid when that's on (`circle`, `onPage`). The rest (`apart`) goes in the spaces, or on
separate paper with no answer space. A booklet with answers in it is handed in.

Details: `booklet.fields`; class, teacher, date and candidate number can be added (`CV_FIELDS`), and custom ones. A
too-full cover is squeezed (`CV_SQUEEZE`): spacing, then type (11 to 9.5 pt), then box height. Past that the editor says
so in red. A title of more than three lines moves the date and time down, and is set smaller where they'd reach the rule.
The print view's covers are fitted the same way. The boxes' lines are drawn in SVG (`cvBoxRules`), since Firefox leaves
out some thin borders on a scaled page.

### Opening the editor

A cover lights up with a pencil on hover (on touch, a small one is always in its top margin). A click, or Edit in the layout, opens one window with the
covers of the booklets in view:

- **The window** fills the screen: title, hint, Reset to the exam (with Undo), Done.
- **The covers** fit the space beside the list (`cvSize`): side by side, stacked, or under 45 % of print one at a time
  with a switch.
- **Nothing scrolls** on laptops and landscape tablets. On a phone the list scrolls above.

### In it

- **Words** are typed where they print.
- **The list** is in tabs: Details, then each cover. Add details, leave out boxes or paragraphs, add custom paragraphs
  moved by a grip. An empty one goes when the window closes.
- **Tabs and the covers.** Only the open tab's part is worked on; any other lights up with "Click to edit · <tab>"
  (`cvSecBoxes`).
- **Changing words.** Every row's pencil opens its words: a paragraph with Bold, Italic and Reset (warning where numbers
  stop following the paper); the boxes' line; a detail's label and least width.
- **Order.** Details and paragraphs drag on the cover or in the list; Escape puts them back (`cvFieldOrder`).

## My library

Code: `library.js`, `library.css`. Address: `/<course>/library`. State `LB`, per course. One page with both lists, each
course's own.

- **Saved papers:** title, questions, marks and when changed. A click opens it in the builder. ⋯: Open, Duplicate,
  Download, Delete. Also New paper.
- **My questions** (`lbQuestion`), tagged "your copy" or "your own".
  - A click opens its page. Edit is on the card; ⋯: Open, Edit, Rename (`meta.summary`), Add to the paper, Duplicate,
    Download, Delete. Named by `bkLabel`, else `bkDefaultLabel`.
  - A badge marks one still lacking marks, marking or an answer (`dtWarnings`).
  - Search, type tabs and unit chips. Also New question.
- **Select**, in each list: click, shift-click; Select all, Add to the paper, Download, Delete, Done.
- **Delete** comes with Undo (`lbDeleteNow`, `bkDelete`), which puts back only what was deleted and stays until it's
  closed or the course changes. Several, or a question a paper uses, asks first.
- **Where your questions are kept.** A line says this device, with Download backup (`bkBackup`: every course's
  questions, papers, past sets and drawings), on when you have any of them. On Safari, that it deletes after
  7 days away. Where the browser keeps nothing, it says so.
- **Import** from the head or by dropping. Questions and bank files come into My questions under new ids, one here
  already not kept twice, each to its own course. A backup's papers, past sets and drawings come too, a drawing in
  place of this browser's on its question. A paper file goes into saved
  papers with its questions, ids renamed (`bdRenamed`, `BD_ID_FIELDS`). Everything is checked first
  ([../format.md](../format.md#what-the-browser-keeps-the-bank-format)).
