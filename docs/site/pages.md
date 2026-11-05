# The website's pages

Each page of the site as built: what it offers, where its code is, and the decisions that constrain it. The parts every
page shares come first: the bar, the course picker, the menus and the colour schemes. The question editor has its own
file ([editor.md](editor.md)). Routing, data loading and storage are in [overview.md](overview.md), and how questions
and schemes are drawn is in [rendering.md](rendering.md).

Contents:

- [Every page](#every-page): the bar, the course picker, settings, colours and the theme menu, the foot, pop-ups and
  windows
- [The start page](#the-start-page)
- [About](#about)
- [Browse](#browse)
- [A question's page](#a-questions-page)
- [Practice](#practice): the setup, one at a time, as a paper, marking, the results, the sheets panel, sharing
- [The paper builder](#the-paper-builder)
- [Booklets and marking instructions](#booklets-and-marking-instructions)
- [Covers and the cover editor](#covers-and-the-cover-editor)
- [My library](#my-library)
- [Decisions](#decisions)
- [Known problems](#known-problems)

## Every page

### The bar (`nav.js`, `nav.css`)

`navbar()` draws the bar, and it stays in view. From left to right it holds:

- **The logo and site name.** The logo is `LOGO` from build.py, in the scheme's accent: a sheet with its corner turned
  and an italic e cut out of it. It leads to the start page.
- **The course, as one menu.** The full name shows, or the short form ("H Physics", "N5 Graphic Comm", "AH D&M") where
  the full one would be cut (`fitCourse`). Where even that is cut, the site's name is hidden.
- **The page links, in two groups:** Browse and Practice, then Paper builder and My library. The Paper builder link
  carries a badge with the number of questions in the paper (it pulses when one is added). The current page's link is
  solid. A question's page counts as Browse.
- **On the right:** the theme menu (a palette icon) and the settings gear.

The bar has three modes, set by the app's width (`MODES`): desktop from 1024 px, tablet from 720 px (short labels:
Browse, Practice, Paper, Library), and phone. On a phone the page links become tabs at the bottom (`#bottomnav`). The
bar has no search box: search is on Browse. `measureNav()` sets `--nav-h` and `--bottom-h` for the pages'
layout. It runs again once the site's font has loaded. Toasts rise from the foot, over the phone's tabs, and stand clear
of a bar a page floats there (`FOOT_BARS`: the builder's tools, a selection's bar, Practice's Start and marks on a
phone), measured as each toast comes (`toastsClear`).

### The course picker (`coursePop`, `cpBody`)

The picker is a window in the middle of the page, as tall as what is in it. On phones it is a sheet rising from the foot.
It holds, from the top:

- **Level cards:** N5, H and AH, each with its count of courses.
- **Starred courses**, at any level. Choose starred turns every subject's pill into a star toggle, with the star on the
  pill's corner, so nothing moves.
- **Nested boxes of subjects** by curriculum area and group, with the short names timetables use (`SHORT_NAMES`), in
  three columns, the same on every level (`CP_COLUMNS`: STEM; Social studies and Business; Expressive arts and Health
  and wellbeing); two, then one, on narrower screens. Every level's boxes are drawn in the one place, the others
  hidden, so the window is as tall as the tallest level's and nothing moves as the level changes (the lab's rounds 15
  and 16: the maintainer, 2026-11-05).

The picker lists the courses on the site (`SITE.courses`, 69 in all; see [../courses/subjects.md](../courses/subjects.md)),
arranged by `CATALOGUE`. Picking a course loads it and stays on the same page (`pickCourse`); a question's page or the
editor goes to Browse instead. A first visit (no course named or chosen before) opens a page holding only a Choose a subject button,
the picker open over it and no course loaded, and the start page's foot (`landing`; the bar's pages and settings
greyed, its course button Choose a subject; About at `/about`); the course
picked then loads at its start page ([overview.md](overview.md#addresses-and-routing); the maintainer, 2026-10-27). No
course is starred at first.

### Settings (`settingsPop`)

The settings menu holds:

- **Question size**, as a percentage of the printed size: 75 % to 200 % in the steps of `ZOOMS`. It applies to every
  question drawn at its own size (the question page, Practice, Browse's preview) and is kept in this browser
  (`qb-zoom`). A question is never drawn wider than its column (`fit`), so Larger is greyed where no question on the
  page could be drawn larger (`zoomRoom`; on a page without one, a page's width in the main column): on a phone,
  always. A pinch over a question or a sheet's page zooms it in place ([Zoom](#zoom-and-full-screen-zoomjs)); elsewhere it is the
  browser's own.
- **Clear my practice record**, the course's tries and marks forgotten, with Undo (`clearRecord`).
- **About and privacy**, which opens [About](#about).

### Colours and the theme menu

Code: `themes.js`, `themes.css`, and the colour roles at the top of `structure.css`. Every scheme is a palette, made
Catppuccin's way:

- twelve neutrals: Base, Mantle, Crust, Surface 0–2, Overlay 0–2, Subtext 0–1 and Text;
- an accent and the colour of text on it;
- the status colours: ok, bad, warn;
- six colours for a course's units in order, and a grey for a unit off the course;
- a text cursor.

The stylesheets name the palette entries, never colours. The role each entry plays (Base the page and what is raised,
Mantle the bar, panels and cards, Surface 0 the controls, and so on) is listed at the top of `structure.css`.

| Light schemes | Dark schemes |
|---|---|
| Default (white, grey panels, a black accent), Catppuccin Latte, Sage, Sand, Rose, Nord light, Rosé Pine Dawn | Default (cool dark greys, indigo), Catppuccin Mocha, Midnight, Espresso, Nord, Tokyo Night, Rosé Pine |

How the palettes are made (`thPalette`):

- **Latte and Mocha** are Catppuccin's own palettes. Their secondary text is held to 4.5:1 on Mantle and Surface 0,
  their faint marks a step stronger where they read too faint on Mantle.
- **Every other scheme** gives its page, text and accent (a light one its Mantle too). The rest is worked out as
  Catppuccin's are:
  - Mantle and Crust sit a step and two below the page;
  - the Surfaces, Overlays and Subtexts are the text mixed into the page at Mocha's shares (dark) or Latte's (light);
  - secondary text reaches 4.5:1 on Mantle and Surface 0, and faint marks (borders, icons) 3:1;
  - every accent and the text on it reach 4.5:1.
- **Text in a faint or a status colour** (`thInks`: `--faint`, `--ok-ink`, `--bad-ink`, `--warn-ink`) is that colour
  mixed towards the text until it reads at 4.5:1 on the page, Mantle and Surface 0: the credit lines,
  the foot, captions, scores, "Unsaved". Fills, borders and icons keep the colours themselves.
- **Every dark scheme is flipped** (`flip`, `TH_FLIPPED`): on each Mantle background but the bar, Mantle and Surface 0
  trade places.
- **In a light scheme**, Surface 0 is Mantle where it sits on Base and Base where it sits on Mantle
  (`--surface0-page`, `--surface0-mantle`).

The theme menu offers Light, Dark or Match this device (the default). Under these, the light and dark schemes are listed
side by side, then the font. The fonts are IBM Plex Sans (the default), Noto Sans, Red Hat Text and Literata, served
with the site ([overview.md](overview.md#the-build), `ui-fonts/`), each name set in its own face. The menu stays open while fonts are tried. Once a font is in, the bar and the page are measured
again. Questions always keep sqa-font. Last come the corners: Rounded (the default) or Square, which takes the rounding
off everything of the site's own, circles included (`data-corners`, themes.css), but not the builder's printed pages,
which keep the papers' look. The browser tab's icon follows the scheme as the bar's logo does, the accent its ground
(`thTabIcon`, over build.py's favicon.svg; a browser that takes no SVG icon, Safari, keeps favicon-32.png), square with
square corners. The two Defaults are what a browser starts with. Only what is chosen in the menu is kept
(`qb-scheme`), so a new default reaches everyone who has not chosen.

### The foot, pop-ups and windows

- **The foot** (`pageFoot`, `setFoot` in app.js, drawn with each page) is small, faint and centred. Its first line is
  Qualifications Scotland's wording where the page shows questions (Browse, a question's page, Practice's set and its
  marking, My library listing questions of yours, the editor); the start page's own line about the site's past-paper
  content; or nothing, where no question is shown (Practice's setup and results, About, an empty My library). Under it
  are links, underlined, to About and the contact address. The builder has no foot: its paper carries the wording.
  Browse's is under its results, so the filters' column runs to the page's end and is never pushed under the bar. A
  page shorter than the screen keeps its foot at the screen's foot (`.app` at least `100dvh` tall), so a page that fits
  never scrolls.
- **Pop-ups** (`openPop`, `placePop`) open under their button, or above it where there is more room above. A page
  scroll, a click outside or Escape closes them. On phones they are sheets from the foot.
- **Dialogs** (`dialog()`) and **toasts** (`toast()`, with an optional Undo) are in ui.js. Tab stays inside the window
  open (any element with `aria-modal`), from its last control to its first. Leaving the page, Back included, closes
  its windows: those in `#layer` with every page, and the builder's covers and parts windows with the builder.
- **Zoom and full screen** (see below).
- **No bounce.** Nothing bounces past its top or foot, and a box scrolled to its end leaves the page still
  (`overscroll-behavior-y: none`). A panel that scrolls keeps its scrollbar to the straight part of its edge
  (`.panel.scrolls`), and a column of panels (the builder's) keeps it in the gap beside them.

### Zoom and full screen (`zoom.js`)

The maintainer, 2026-10-28: a question zooms in place (tried beside a window opened from a corner button, and kept
alone), a sheet zooms as a PDF reader does, and a view of questions goes full screen.

- **A question** (every question and marking scheme drawn on Browse's and Practice's pages) zooms inside its own box: a
  pinch, Ctrl and the wheel, or a trackpad's pinch over it, about the fingers or the pointer, from its size to six times
  it; the page stays still. Its box grows wider with the zoom into the room beside it, to its container's width
  (Practice's one column, a question's page: the maintainer, 2026-10-29), centred while it grows, as a PDF reader's
  page is, then about the pointer. Zoomed, it is dragged about (by a finger or the mouse), and its zoom shows in its
  corner as Back to its size. A double click or tap zooms in there, or back. At its size a finger on it still scrolls the page and
  the mouse selects words; zoomed, a finger on it moves it, not the page. A zoom goes when it is drawn again (a resize,
  a change of filters). The content keeps its own transform (`scaleBox`) and is moved by its CSS `translate` and
  `scale`, which act outside it, so nothing is drawn again and questions, drawn as text and vector figures, stay sharp.
  An option to click in Practice is part of the question: a pinch or a drag may start on it (the pointer held only
  once it moves, or its click would go to the question), and a double click over one zooms as anywhere, though one at
  a time its first click has answered. Its words are not selected by the mouse while it can be clicked.
- **A sheet** (the course's, a supplementary sheet: `sheetPages`' `.sp-doc`) zooms all its pages together, the doc's
  width its zoom (one to five times; a large picture, a map, until one of its pixels is two CSS pixels across, 17 to
  27 times in a column 540 px wide: `docMax`, the page's `px`; the maintainer, 2026-10-29): the same pinch, Ctrl and
  the wheel, or a double click. It scrolls across in its own box (`.sp-scroll`) and down with its panel or the page, a
  finger scrolling it as ever; the point under the fingers or the pointer stays where it is. Its zoom shows at its top
  left as Back to its size, outside the pages (`.sp-frame`), in view as it scrolls. As a PDF reader does, while a
  pinch or the wheel goes on the doc is only stretched (`docLive`: a transform, its pages drawn once and scaled,
  blurred a moment; its zoom shown as it goes), and the zoom is made once it rests, 200 ms after the wheel's last step
  or as a finger lifts (`docSettle`: its width, its pages in view drawn sharp, its words fitted, the view where it was;
  the maintainer, 2026-10-29). A page is the PDF page's own vectors (the export's SVG: sharp at any zoom; a few
  photograph pages kept as pictures). Zoomed, a supplementary sheet or a map (`.sp-drag`) is dragged about by the
  mouse too, as a question is, its words then not selected (and a double click on them zooms back); the course's
  sheets (data sheet, relationships sheet, data booklet) keep the mouse for their words, as a PDF reader does (the
  maintainer, 2026-10-29).
- **A large picture** (Geography's Ordnance Survey maps: 6,000-7,400 px, 5-8 MB each) is drawn from a copy 2,048 px
  across (`view_copy` in build.py: 0.6-0.8 MB), and the picture itself is fetched and swapped in only once the page is
  drawn wider than the copy's pixels, zoomed or full screen (`fullCheck`, a ResizeObserver on each such page): a map's
  weight only for those who look closer (the maintainer's decision, docs/courses/subjects.md#decisions).
- **A sheet's text** (the maintainer, 2026-10-28): over each page, its words, unseen (`fillText`: the export's runs of
  text, each at its baseline and printed size, laid out once at the page's own size and scaled to the page by a
  transform as it zooms (`textFit`: laid out again at each step, the data booklet's 4,109 words held a zoom to a few
  frames a second; and a page out of view is not laid out or drawn as it zooms, `content-visibility: auto`), stretched
  to its printed width; a space between runs, nothing where they touch, as a superscript does, a line break between lines), so they
  are selected, copied, found by the browser's Find and read aloud. A sheet's layers fill once one of its pages is near
  the screen, all of them at once. A double click on its words chooses a word, not the zoom. Nothing of the papers'
  fonts: the pages' letters are unnamed shapes, the layer only their words.
- **The browser's own pinch** is kept off a question and a sheet (`touch-action: pan-x pan-y`; Safari's gesture events
  stopped there), so the page is zoomed by a pinch elsewhere, or the browser's zoom.
- **Full screen.** One button on each view of questions (Practice's run bar, one at a time, as a paper and its marking;
  beside a question's page's Question and Marking scheme; in Browse's window by its close) fills the screen with the
  question and its sheets: the bar, the phone's tabs, the foot and the page's head go (`.full` on the root), with the
  browser's own full screen where it has one (not an iPhone's: there the page alone). A question's page keeps its tabs
  over the question and its sheets beside it, each scrolling on its own; Browse's window takes the whole screen without
  its tags, edits and foot; Practice keeps Previous, Next, the sheets and the button in its bar (the progress, Share and
  End go), and the marking scheme's button in the question's head. It ends with the button, Esc, the browser's own
  leaving, a move to another page, or Browse's window closing.

## The start page

Code: `home.js`, `home.css`. Address: `/<course>/home`. The logo and `/` open it.

The page has two parts:

- **The course.** The course's name is on a panel with Change course. Below it are figures: the questions on the
  course, past papers, the years, and each section's questions where the exam has more than one section (`hmCourse`):
  "multiple choice", or a named section as "Section 1: Your research". They are words on the panel, without tiles of
  their own: a tile looks like a button.
- **Four cards, one per page**, in the bar's order: Find a question (Browse), Practise questions (Practice), Make a paper
  (Paper builder), Your papers and questions (My library). The cards are alike: each names its page as the bar does,
  says what it does in a line or two, and has an accent button to go there (`HM_PAGES`).

The cards sit two to a row. Where two rows would run past the screen's foot, they go into one row (`hmFit`), unless the
app is narrower than 960 px. Below 560 px there is one card to a row. The site's foot follows, with the start page's
own line (`SITE_WORDS`).

## About

Code: `renderAbout` in home.js, `home.css` (classes `ab-`). Address: `/<course>/about`, from the pages' foot and
Settings. One column of prose:

- **What it is**: a bank of past exam questions for N5, Higher and AH, shown as printed, run independently of
  Qualifications Scotland.
- **Where the questions come from**: Qualifications Scotland's past papers, with its wording; third parties' material
  credited as the papers credit it; modified questions saying so.
- **Contact**: the contact address, for mistakes and takedowns.
- **Privacy**: no accounts, cookies, adverts or tracking; what this browser keeps and how to clear it
  ([overview.md](overview.md#what-the-browser-keeps)); Cloudflare as the host; nothing fetched from another site.
- **Fonts**: the pages' fonts, each with a link to its licence.

Decisions: no description of the site or of the course, and no figures per unit, since the figures and the pages say
enough. No page is put first.

## Browse

Code: `browse.js` (`renderBrowse`, `updateResults`, `FILTERS`), `browse.css`. Address: `/<course>/browse`. Its state is
`B`, kept for each course.

Browse finds questions to practise or to put in a paper. It has no heading, since the search box says how many
questions there are.

### Filters

`browseFilters()` builds the filters for each course from its data. Practice uses the same filters with its own choices
(`PR`). Choice filters are chips with counts: each count is what that choice would give, with the other filters as they
are (`counts`).

| Filter | Control | Group | Shown when |
|---|---|---|---|
| Unit and topic | A tree: a unit's box picks all its topics, its name opens or closes them. A unit counts the questions picking it lists (any of its topics among theirs), and a unit no question on the course has a topic of is grey. The unit off the current course (`OFF`, "Old course topics", always grey) filters as any: it counts 0 until one of its topics is chosen, its topics what choosing them lists (`offChosen`); a course with no question off it, wholly or in part, has no such unit at all (`readCourse`: the maintainer, 2026-11-04, Higher Photography's) | What it covers | Always (sidebar) |
| Question type / Section / Calculator (`sectionHead`) | Chips | The question | The exam has more than one section (sidebar) |
| Difficulty (Challenging, Normal) | Chips, with an info tip | The question | The course labels challenging parts (sidebar) |
| Routine or non-routine | Chips, with an info tip | The question | The course labels routine parts (sidebar) |
| Kind of question | Chips | The question | Always (last in the sidebar), the kinds the course's questions are |
| Marks | A bar with two handles | The question | Always |
| Years | A bar with two handles, plus quick chips: the current course version, the two newest, all years. A question printed in several papers is found by each one's year (`copiesOf`) | Where it comes from | Always |
| Relationships used (or "From the formulae list") | Chips with the relationships typeset as their sheet prints them, a column per unit, and a box to find one | Along the bottom of All filters | The course has relationships |
| Command words | Chips | What it covers | Always (each family has its own) |
| Course version | Chips | Where it comes from | The course has more than one series |
| Your paper | Chips | Your paper and practice | Always |
| Your practice (Not tried, Full marks, Lost marks, Tried, no mark) | Chips | Your paper and practice | Always |
| Starred | Chip | Your questions | Always (first in the sidebar once a question of the course is starred: the maintainer's bug list, 2026-10-27) |
| Your own questions | Chip | Your questions | Always (in the sidebar once you have some) |

The page shows the filters in three places:

- **The sidebar** holds the main ones, kept few. It ends at the screen's foot and scrolls inside (`fitSidebar`). Below
  1024 px it becomes a sheet rising from the foot, opened by Filters, with "Show N questions" at its foot.
- **All filters** is a window with every filter, in fixed columns by group (`MW_COLUMNS`). The columns are about as tall
  as each other, so the relationships, along the bottom, sit high. Nothing moves as the counts change.
- **The filters in use** are chips above the results, each one removing itself. A unit with every topic chosen is one
  chip.

Routine, challenging, kind, topic and relationships belong to a part, so they find a question by its parts. While such
a part filter is on, each result lists its marked parts with the matching ones marked (`partsLine`).

A course whose profile names a label `unlabelled` has no filter for it, no line for it in a question's details, no group
for it in the builder's breakdown and no field for it in the editor (`labelled`, app.js). History names both routine and
challenging, Geography, Design and Manufacture and Graphic Communication routine alone
([../courses/classification.md](../courses/classification.md#decisions)).

### Results

- **Search.** The search box sits above the results. It looks in the question's words, its supplementary sheets'
  words, its topics' names, its label (and the labels of the other papers it was printed in) and its relationships
  (`hayOf`). While searching, a card shows the words around the first match, with the matches marked. A search matches
  the text as printed (`searchNorm`): a point finds a middle dot, a hyphen a minus, spaces round a sign do not count
  ("m s-1" finds "m s − 1"), and a phrase in quotes is one word. The box says how many questions it searches, those on
  the course ("Search 433 questions"). When the filters hide some matches, the count offers "N more outside your
  filters: search all", and when questions off the course match, "N in questions not on the current course: show
  them", which chooses the unit off the course. The question words come in a file of their own, fetched as the search box is first used
  (focused, or a search typed or restored: `searchReady`); until they are in, a search finds by topics and labels, and
  what is typed meanwhile is searched again as they arrive.
- **Sort.** Newest first (the default; a year's papers one after another), Oldest first, Most marks, Fewest marks, By
  topic, Shuffled, and Best match while searching.
- **The tools** under the search box: the count, then Filters (below 1024 px), the sort, the switch and Select. On a
  phone Select is at the count's right, as a phone's own lists have it, and the rest one row under it.
- **Cards or a table**, on a switch, in pages of 24. A card's picture is the whole question, drawn small, with its marks
  and a star on its corner, the picture starting under them. Its units and topics take a line each: as many as fit, with
  "+N" for the rest (`fitTags`). A table's row opens its question wherever it is clicked. The question's reference is a
  link to its page: a click opens it over the results, Ctrl-click or a middle click in a new tab.
- **A question opened over the results** (`modalHtml`), its backdrop under the bars, which stay in use (Paper builder
  goes back to the paper while adding questions: the maintainer's bug list, 2026-10-27):
  - under its long label, the other papers it was printed in ("Also in 2023 Paper 1 · Question 8": `alsoIn`, from the
    index's `also_in`; only one copy of an identical question is kept);
  - as much height for the question as can be (the maintainer, 2026-10-28): its head one band over a rule, holding the
    title, the papers it was also in, and its tags in one row under them, as many as fit and "+N" for the rest
    (`tagRow`, `fitTags`, fitted again as the window's width changes: `pvTags`), named on hover, which opens the row out
    with Less to close it; at its right Edit a copy (Edit your copy and Edit another copy once you have one; Edit for
    one of yours; where the window is under 900 px, their icons, named on hover), Previous and Next (also on the left and right arrow keys: through every result, across the
    pages of 24, closing the window showing the page holding the question last open), full screen and Close;
  - floating at the foot of what scrolls, and under it at its end (`.b-pv-float`, sticky in the window or a column, at
    its foot where it is short; shadows small enough to end inside it): the Question and Marking scheme switch, one
    unit, at the question's foot's left (Answer for multiple choice, which boxes the answer
    in green where it is printed: its option group or its row of a "which row" table with the letter beside it, the
    letter alone where its option's box runs into another option's, and the letter under the question where the data
    marks out no options: `optionBoxes`, `answeredInto` in ui.js), and at the window's foot's right Open in new tab (the question's page in
    another tab) and Add to paper (`pvActs`; on a phone, their icons);
  - a question's supplementary sheets beside it (`pvSheetsHtml`): the window widens (to 1400 px), the sheet in a column
    of its own, each column scrolling inside the window, and at its foot, floating as the question's do, a switch like
    the question's where there are several ("Sheet 1", or a sheet's own name, "Honeybees") at its left and Open in new tab and Add to paper at its
    right, the window's foot's right (the maintainer, 2026-10-28). Below 1100 px the sheet is under the question, the
    window scrolls as one, and the actions float with the question's switch. A sheet's page has a question's edge (its
    faint outline and shadow, `--shadow-paper`; a spread's round both pages).
  - a question's sources (History's) in the same column, before any sheets, a tab each ("Source B", "Source C"):
    see [Sources](#sources).
- **Add.** Each result has its own Add only while adding to a paper (`state.adding`, from the builder's Add questions).
  Then a bar at the top leads back to the paper (`bdAddingBar`). Otherwise Add is only in the question opened, so a
  student browsing to practise is not pointed at the builder.
- **Select mode** (`pickItem`, `paintTo`):
  - a click anywhere on a result picks it, and shift-click picks a run;
  - a press dragged across the results picks the run it crosses, as in Photos. With a mouse, any drag starts it. On
    touch, a sideways swipe starts it and an up or down one scrolls. Near the screen's edge the page scrolls on;
  - Ctrl+A picks every result;
  - the selection's bar floats at the screen's foot: Select this page, Clear, Practise these, and Add N to the paper
    while adding.
- **Stars.** A star on a result marks it for the Starred filter. Stars are kept in this browser, for each course
  (`qb-starred`). None is starred at first.
- **The practice record.** Each result shows your last try ("Tried", or "2/4").

### Parts hidden

Parts are hidden where they are off the current course, unless a topic of the unit off the course is chosen, or
where a part filter leaves them out (`partsShown`, `browseKeep`). Wherever parts are kept alone (these filters, Choose
parts, the builder's `bdKeeps`, the editor's marked parts `dtLeaves`) one rule says what a kept part brings (`keptParts`,
app.js): the lead-ins it sits under, and every unmarked part its mark covers, the parts under it (a mark
printed over them) and the unmarked parts just before it at its level (a mark printed once over a run, on its last
part). A question none of whose parts carries a mark is marked as a whole (`dtMarkedWhole`). Questions wholly off the course (`in_spec: "no"`) are
listed only when such a topic is chosen; the off-course parts it matches then show, the others cut by the filters (the
maintainer's decision, 2026-10-26):

- **A card's picture** leaves the hidden parts out and gives the marks of what it shows ("9 of 14 marks").
- **The question opened, and its page,** cut the hidden parts where they were, with a dashed line naming them and why
  ("Part (a) hidden by your filters", "… not on the current course"). Show draws them; Hide, on a like line over them,
  cuts them again (`revealed`, for the visit). The marking scheme (its tab, and Practice's) cuts their rows the same
  way, and a Show on either tab shows the part on both (`drawScheme`'s `cut`, `shown`). A label printed
  in a part left out goes on the first part drawn under it, on that part's label's line ("(b)" with "(ii)" where "(b)
  (i)" shared a line), as does the question's number where its first part is left out: in the question as in its
  scheme, and in a built paper and its marking instructions (`carrySlots`, ui.js). One printed in a scheme table's
  column of its own goes in that column of the row ("(b)" before "(iii)", not over it). Before 2026-10-29 the question drew
  such a part whole for its lead-in's label, so a part cut from the scheme still showed (the maintainer's bug list).
- **A kept part that builds on a hidden one** has the hidden part's result stated before it (its `given`, drawn by
  `drawQuestion` with `givenFrame`: a text of the paper's broken at its width, its formulas drawn from the question's `maths`, its lines spaced for them). A part that another needs stays only where its result cannot be stated.
- **A question matched only by its overall labels** shows its parts on the course.

Practice and the builder show the same parts.

**Marking principles.** A social subject's scheme prints, before its questions, its general principles and what each
type of question is marked for ("Questions that ask candidates to Explain … (4–6 marks)"). The course's
`principles.json` holds them once for each course revision (a set: its general principles and its types, each a frame
as a scheme's row, from the newest paper printing it), and each question names its set and the types its parts take
(`q.principles`); the file comes with the course's first question (`loadPrinciples`), and `rulesOf` finds a question's.
Wherever a scheme is shown (its tab in Browse's window and on the question's page, Practice's) its types are folded
into a like dashed line over it, "Marking principles for “Explain” questions" (or "this type of question" where the
data names none), with Show; Show draws them there, each under a gap, and Hide folds them again (`drawScheme`,
`principlesShown`, for the visit: the maintainer, 2026-10-29). The general principles are the builder's alone.

Decisions:

- **Few main filters.** They were kept few on purpose, and these filters were dropped: used before, place in the paper,
  data sheet, reading, number of parts, context, kind of drawing, contains, maths needed, and how candidates did (the
  course reports' results are not shown).
- **No description of a question anywhere**, and no Practise button on each question.
- **The current course only**, unless a topic off it is chosen: the unit off the course stands for the old Current
  course box (dropped 2026-10-26).
- **No list or large previews.** They were dropped for cards and the table.

## A question's page

Code: `renderQuestion` in browse.js. Address: `/<course>/question/<id>`.

- **The head.** The question's long label ("2026 Paper 1 · Question 20"), under it the other papers it was printed in
  ("Also in 2023 Paper 1 · Question 8", as Browse's window says it), Edit a copy (or Edit), and Add to paper.
  Opened from Browse, ‹ and › go to the previous and next of Browse's results. A link leads back to where the page was opened from (`state.back`: Browse, Practice, Results, My
  library…) by going back in history, or to Browse when it was opened from its address.
- **The tabs.** Question and Marking scheme (Answer for multiple choice).
- **Supplementary sheets** are beside the question, first in the side column, which widens for them; a tab for each
  where there are several (`suppColHtml`). Each shows its own printed title, and a page zooms ([Zoom](#zoom-and-full-screen-zoomjs)).
  Below 1100 px they are under the question.
- **The side panels:**
  - Details: unit, topic, marks, type (where the exam has sections), kind, and routine and challenging for a question
    without parts (where the course has them);
  - Parts: each part's label, topic, non-routine and challenging tags, and marks, with the total;
  - the relationships it uses, typeset as Browse's filter shows them.
- **Hidden parts.** Parts off the current course are cut, with Show, as in Browse.
- **Credits.** The question's credits are under its sheet, and a supplementary sheet's under its pages (its booklet's
  acknowledgements, "Source B – …", but those a page of it the site shows already prints: `unprinted`, build.py; audit
  ), here, in Browse's window and in Practice's panel.
- **A dated question** (`dated_note`) says what has changed over its sheet and its scheme's (`.q-dated`): here, in
  Browse's window and in Practice, wherever `sheetInto` draws it. A built paper does not print it.
- **Printed** (the browser's print, Ctrl+P): the head's label, the tab's sheet at its printed size (narrowed to the page
  where it is wider), its credits, its sources or sheet as shown beside it, and the foot's wording, on A4 with a margin
  and in the default light scheme. Its frames and scheme rows are kept whole on a page, but for one taller than a page
  (structure.css's print, ui.js's `PRINT_ROOM`). Every other page prints as shown, without the bar and
  the app's controls; the builder's print view prints alone.

Settings has the question size; the question zooms in place ([Zoom](#zoom-and-full-screen-zoomjs)). An unknown id goes to Browse in place of its
address, saying the question is not on the site ([overview.md](overview.md#addresses-and-routing)).

## Practice

Code: `practice.js`, `practice.css`. Its state is `PR`, kept for each course. Addresses: `/<course>/practice` (the
setup), `/practice/do`, `/practice/mark`, `/practice/results`. With no set in hand, the last three become the setup's
address.

### The setup (`renderSetup`)

- **Two columns, centred.** At the left is What: the filters (`PR_MAIN`: unit and topic, type, your practice,
  starred), with All filters (Browse's window, holding Practice's own choices). Questions
  sent from Browse (Practise these), the paper (Practise this paper), the results (Similar) or a shared link take the
  place of the filters, with Back and "Choose with filters instead". At the right is How. A paper is practised as it
  was made, with the parts it keeps (`BD.keep`: those Browse left out when they were added, or the parts chosen;
  `prParts`).
- **Mode**, as two cards: One at a time, or As a paper.
- **How many:** 5, 10 (the default), 20, All N, or Custom. Custom sets each section's questions or marks; written marks
  go in fives. It starts at about 40% of each section's marks in the exam, or ten multiple-choice and four written
  questions (`prCustom`, for each course). With marks, "A full exam" chips give the exam's own (Computing Science's with Database or with Web);
  where the course's exam follows a later year's format (`exam_format`), the tooltip names it: "2027 exam format".
  A set of 20 or fewer sent here offers All and Custom only. A shared set is practised whole.
- **The timer**, as a paper only: No timer (the default), Less time (−20 %), Exam pace, Extra time (+25 %). The pace is
  the exam's minutes per mark (course.json's `exam`).
- **The order**, behind More options, with an (i) saying what it is (the maintainer's orders, 2026-10-26): As sent
  (only for questions sent here, and their default), Shuffled (the default for the filters; a set mixes the papers as
  a true shuffle does, and another seed every visit gives another set: `hashOf`, `newSeed`), or Newest paper first
  (newest year, then paper, section and question: `newestFirst`). With Shuffled or Newest paper first, one at a time, a set
  holding both types offers "Multiple choice first", which puts the multiple-choice questions ahead once the questions
  are chosen, so the mix is the same. As a paper, sections already put multiple choice first.
- **The start bar,** in the right column under How: the set in a line (questions, marks with each section's share,
  and the time), Share and Start. In one column (below 1024 px) it is last, held at the screen's foot.
- **Carry on.** A set left part-way, even of one question, offers "Carry on with your set" beside the heading. Each course's set is kept in this browser
  (`qb-practice`), written after every click, key or change on Practice and when the page is hidden, so a reload or a
  tab the browser dropped finds it again (`prKept`, `prKeep`). A timed paper comes back with its clock stopped where it
  was last kept, until its Carry on.

The site's own steppers are used; number boxes show no browser arrows.

### One at a time (`renderOne`)

- **The question** is drawn with only the parts that match (`partsShown`), parts left out are cut with Show, and its
  credits are under it.
- **Its head** is one line: where it is from and its marks (`qHeadHtml`).
- **The answer:**
  - multiple choice is a column of letters beside the question, and each option a button where it is printed (the
    maintainer, 2026-10-30): the whole of it, or its row of a "which row" table with the letter beside it (`optionBoxes`,
    `drawQuestion`'s `pick`, `.q-opt`), seen as it is pointed at or focused, a faint line on a touch screen. A click on
    either marks it (a letter key works too), and the answer is then boxed in green on the question, a wrong choice in
    red. An option whose box runs into another's is its letter alone; the 31 questions whose data marks out no options
    have the letters only;
  - a tick-box question (its `ticks`: Higher Photography's) keeps its printed boxes: no letters, a line in their place,
    "Tick a box on the question" (`TICK_LINE`), and each option a button as above, the box with its words or photograph
    (the piece's `ticks`, `box`), taken by Tab then Space, no letter key. A click draws a ✓ in the printed box (`at`,
    `.q-tick`) and marks it as a letter is marked: green, or red with the right box shown. The result says "The right
    box is shown on the question", and marking says "You ticked the right box" with "On the question" for the answer,
    Question showing it. Several ticks in one part (Philosophy's) stay printed boxes for now, self-marked;
  - a written question takes the whole width, with Show the marking scheme in its head. The scheme then opens in a
    column beside it (46%, `oneCols`), in its own panel scrolling on its own, with Your marks (optional) under it.
    Hide puts both away, keeping the marks, and the question takes the whole width again. On a phone the scheme comes
    under the question and Your marks is one line held at the foot, its total and Full marks: ⌃ opens the bars over the
    scheme and ⌄ folds them, kept as left (`PR.marksOpen`; the maintainer, 2026-11-04).
- **Marks** are entered part by part, as one joined bar of numbers filled from the left up to the mark, coloured by it
  (`numsHtml`), with Full marks in one go. A scheme with half marks (the old and Revised schemes: a series'
  `halves`) goes in halves (0, ½, 1, 1½…).
- **An either/or question** ("Attempt either A or B": its `alternatives`, Biology's extended responses) is worth one
  alternative's marks, never both (`partsMarks`, app.js: Browse's parts kept, the builder's, Practice's and the editor's
  totals). Every alternative has its bars, and the question takes the higher's marks (`prAlt`, `prCounted`): once one
  is marked the others' bars grey, and once more than one is marked the lower's do, still there to mark. Full marks
  fills the alternative counted, or the first. The maintainer, 2026-10-28.
- **The bar at the top**, which stays in view, is the page's top: it has no heading of its own, so the question has as
  much of the screen's height as it can (an iPad's under its browser's bars). It holds Previous, the progress bar,
  "Question 1 of 10 · 0 marked" (the set's name as its tooltip) and Next, then the course's sheets, the question's
  supplementary sheet, Share and End. Below 1100 px the sheets and Share show their icons only. On a phone it is a
  strip under the site's bar, as that bar is: End (×), the progress bar, "3 of 10" and Share, with Previous, Sheets
  and Next at the foot over the phone's tabs, in reach of a thumb (`.pr-onefoot`; the maintainer, 2026-11-04). Sheets
  opens the sheets panel at the question's own sheet, else the course's first, its tabs choosing, and shuts it
  (`sheetsBtn`); the full-screen button is not on a phone. The left and right arrow keys move too. The progress bar
  has a step per question, coloured by its mark. A question skipped without a mark is striped, and one with parts not
  marked is dashed.
- **Loading ahead.** The next and previous questions are loaded ahead.
- **Wide screens.** From 1024 px the page fits the screen and never scrolls. The question is in a panel of its own,
  scrolling inside, with Qualifications Scotland's wording at the foot of its scroll in place of the page's foot.
- **Finishing.** Finish (or End) goes to the results. With questions not done, it asks first ("End with 4 questions not
  done?"). The results lead back to the questions (Back to the questions; Back to the marking for a paper), and so
  does the browser's Back.

### As a paper (`renderPaper`, `renderMarking`)

- **The paper.** One long page, a section after another: Section 1 then Section 2, or Mathematics' Paper 1 then Paper
  2. A multiple-choice answer can be given on screen, by its letter or the option where it is printed (a tick-box
  question's by its option alone, a ✓ in the box), and is marked at the end: a click again clears it. The clock in the
  corner counts down from the marks at the pace chosen, with Pause. The sheet buttons and Finish and mark sit in a bar
  that stays in view. On a phone the bar is a strip under the site's bar with the clock in it, Sheets and Finish
  (Finish and mark does not fit beside the clock).
- **Marking** (`/practice/mark`) sets out the marking scheme as the papers do. Section 1's answers are one table,
  with a tick box for "Got it right" (or the answer given on screen, marked). Each written question's scheme has each
  part's mark bar beside the row that draws it (`placeGutter`, `rowOf`: its own, the row it is printed in, a part's
  over it, one under it, or the question's), bars sharing a row one under another, each with a button that shows the
  part's question in a window. A part no row draws has its bar under the one before: no bar is hidden.
- **The rail.** A rail of numbered dots at the left follows the question being marked (`spy`), and a click goes to a
  question. A bar that stays in view counts the parts left and has See the results (a strip on a phone, as the
  paper's).

### The results (`renderResults`)

- **With marks:**
  - Your marks and Marks lost, with Practise similar questions;
  - By topic, the most lost first, with each topic's lost parts and Practise this topic;
  - Each question, with its unit, topic, mark and Similar. A question with parts not marked is shown in grey, out of
    its whole marks.
- **Similar** questions (`similarTo`) are those on the same topics and not in the set: untried ones first, then those
  lost before. They are shuffled, at most 10.
- **Without marks:** "Set done": "No marks entered. Enter them to see where you lost marks."
- **Actions:** Do them again, and New set.

Each try goes into the practice record (`noteTry`): the mark entered, or "tried" without one. Browse's Your practice
filter and its cards read it.

### The sheets panel (`renderSheets`)

The course's sheets (data sheet, relationships sheet, data booklet, formulae list) and a question's supplementary sheets
open in a side panel under the run bar, which keeps its width; the panel's top follows the bar as it sticks
(`sheetsTop`), and what is under the bar moves over for it (the maintainer, 2026-10-26: the bar is not to shrink):

- **Pages.** Each page is shown with most of its margin cut away (build.py's crop), all of a sheet's pages at one size.
- **Tabs.** The panel has a tab for each sheet, and for each supplementary sheet of the question in hand (or of the
  set, as a paper): "Sheet 1", or its own name where it has one, as its questions call it (Higher Applications of
  Mathematics' "Honeybees"). A supplementary sheet's title is the one it prints at its head, inside its crop (every
  sheet's, checked 2026-10-26), so the panel does not repeat it.
- **Supplementary sheets.** One at a time, a question's supplementary sheet opens by itself (`suppFollow`). Once closed
  by hand it stays closed for the set. The panel is open only on the set's own pages, where its buttons are: ending the
  set, or going to the setup, closes it, so it never covers the results' or the setup's buttons.
- **Sources** (History's) are tabs of the same panel, before the sheets ("Source B"), opening with their question as a
  supplementary sheet does; the bar's button is called by what it opens (Sources, Supplementary sheet: `sidesName`).

### Sources

History's sources (the extracts and documents a question names: "How much do Sources B and C reveal …") are pieces of
the question naming them (`source:B`; at Higher and AH each source is named by one question). The maintainer,
2026-10-28: "a sources panel", beside the question, not inside it.

- **Beside the question.** Wherever a question's supplementary sheets go (Browse's window, the question's page,
  Practice's panel), its sources go first, a tab each (`sidesOf`: `sourcesOf`, then `suppsOf`; the index entry's
  `sources`, the letters, from build.py). Sources together no taller than a printed page's text (the index's
  `sources_h` at most `SRC_STACK`, 700 pt: every History question's two to four, 226 to 516 pt) are one tab, "Sources
  B and C", shown one after another, each under its own printed name (the maintainer's bug list, 2026-10-29). A
  question's drawing leaves them out (`drawQuestion`).
- **Their names.** "Source A" and "Source 1" as printed (`sourcesName`); `n: "case"`, a case study, article, or shared
  passage or table, exhibits included, is "Case study". Several questions may hold the same one: Practice's panel, as a
  paper, shows it once (`ctxSupps`).
- **Open or closed** (`materialOf`, the maintainer, 2026-10-31): each marked part's `material` says what it does with
  the material printed for it, sources and supplementary sheets alike, and the parts drawn decide. `uses` and `helps`
  open it beside them; `context` keeps it a closed tab, a button in the question's bar with the book icon and its name
  ("Case study"; `sideTab`), which opens the panel; a part with no `material` asks for nothing, so a question whose
  drawn parts all have none shows nothing. Where they differ the most open wins, the panel being shared. So a topic
  drill showing only a `context` part has the tab, and Show bringing back a `uses` part opens it. A question none of
  whose parts have `material` (a course not labelled for it: History's) has its material open. Practice's bar has its
  button anyway: closed, a question's material just does not open with it (`suppFollow`). `helps` is no reading part: the
  kind `read` alone is, and the Kind filter finds it.
- **Drawn as printed.** A source is drawn as a question is, its piece alone on a sheet (`drawSource`), at the
  questions' size within the column, and zooms in place as a question does (`fillSource`, as its desk is added).
- **In a built paper** each question's sources print above it, as N5's papers print them (`place` in `bdBooklets`):
  Higher's and AH's papers print a part's four sources before its questions, but a built paper mixes parts. A source a
  part names (its piece's `part`: N5 2022-23's alternatives, Source E with (b)) prints above that part, and goes with
  it when the part is left out.
- **The editor** draws them after the parts, as any piece it does not know (`orderedPieces`); not looked at yet.
- **Older editions.** Over a sheet the question was sat with an older edition of, a tinted note with an info icon says
  so (`sheetNote`, the sheet's `older`).

### Sharing (`shareLink`, `openLink`, `share`)

A set goes as a link: `/<course>/practice#s-<questions>!<what the parts match>!<mode>`.

- **The questions** are share codes, three characters each (`codeOf`). A code packs the id's folder (its place in the
  profile's `share_codes`), year, paper and number into 18 bits. A course whose ids do not fit goes as `~id`s.
- **What the parts match** is a character per topic, kind, relationship, routine or not and challenging or not (their
  places in the taxonomy; two characters past 64 values).

The share window has the link in a box with a copy button, a QR code, and the device's own share sheet where it has one
(`navigator.share`). Anyone opening the link gets the same questions in Practice's setup, in the same mode, and is
told how many it names that the site does not have. Your own questions are left out of the link, and the window says
so: they are kept in your browser only.

Decisions: Practice has no list of its own and no spaced repetition. Marks are optional throughout.

## The paper builder

Code: `builder.js`, `booklet.js`, `cover.js`, `builder.css`. Address: `/<course>/build`. Its state is `BD` (with
`state.basket`, the paper's questions), kept for each course.

The builder has the pages, the marking scheme, export and sharing; there is no separate paper view. The question
editor is not part of it. The page has no heading: the paper's title and subtitle are its cover's.

### The frame (`renderBuild`)

- **At the left: the contents** (`bdContents`, `bdRow`), Add questions first. Each question takes two lines: its
  number, where it is from, its marks and its topic, with the unit's colour. A question whose words name a question or
  a page by its number, as printed, has a note on its row to check them against this paper (`bdRefs`). The marks
  breakdown sits under it (`bdBalance`): by unit and topic as a bar and a list, by kind, and routine or non-routine
  (where the course has it), each part's own: what the paper covers, so both choices of a choice section count in full
  while the paper's total takes one. An either/or question's alternatives share its marks equally (half each of two,
  each half over its own parts' topics and kinds: the maintainer, 2026-10-28), so the breakdown adds up to its marks;
  a share shows as ½, or to a tenth.
- **In the middle: the pages** as they will print. They open as wide as fits, never past the printed size. A dashed Add
  questions stands right under the paper's last end marker, on the screen's page only (`bdPlaceAddSlot`), or after the last
  page where that page has no room for it. Their grey canvas reaches the screen's foot, as the side panels do, so a paper
  with few pages or none never scrolls (the builder has no site foot: its paper carries Qualifications Scotland's
  wording).
- **At the right: the paper's panel** (`bdPaperPanel`):
  - the paper's name, which opens the recent papers, Rename, Start a new paper and All saved papers (`bdRename`; a saved
    paper's ⋯ in My library has Rename too);
  - whether it is saved, with Save (Ctrl+S);
  - its summary: questions, marks (of two sections a candidate chooses between, the larger, with both said: "55 marks
    (69 with both choices)", `bdSummaryMarks`) and pages;
  - Print…, Share, Start a new paper, and ⋯ (Practise this paper, Save a copy);
  - the layout settings under it.
- **What the pages show** is one switch floating over them, centred, always in words (`bdShows`; the maintainer,
  2026-11-04: Marking scheme is never an icon): each of the paper's booklets, named as its recipe names it (Question
  paper, Answer booklet, Supplementary sheets, Mathematics' Paper 1 and Paper 2: `bdBookName`; one booklet is The
  paper), then Answer booklet for a course answered in separate booklets, then Marking scheme. A booklet's jumps to it,
  the booklet in view lit as the pages scroll; the answer booklets and the marking scheme take the papers' place, and
  a booklet chosen from them goes back to the papers with the question in view kept. The contents' section headings and
  the Print window use the same names. Four of them on a phone scroll inside the switch.
- **The zoom and pages across** float at the pages' foot, in the right corner, or rest at the canvas's foot when the
  pages are short:
  - zoom (50 % to 150 %, or click the value to fit), and as a question or a sheet zooms: Ctrl and the wheel or a
    trackpad's pinch over the pages, a pinch on a touch screen, Safari's gesture, 30 % to 300 %, the point under the
    pointer or the fingers kept where it is (`bdZoomAt`; the maintainer's bug list, 2026-10-29); a page out of view is
    not drawn again as they zoom (`content-visibility: auto`: a frame a step). A gesture keeps the pages' point it
    started on and puts it back under the fingers or the pointer (`bdPointAt`). A touch screen's pinch only stretches
    the pages while the fingers move (`bdPinchLive`: a transform over their scale, nothing laid out or scrolled, the
    browser's pan held off), and the zoom is made as a finger lifts (`bdPinchSettle`), as the editor's and a sheet's
    pinch are: on an iPhone the page scrolled by the script under the fingers fought Safari's own scrolling and jumped
    about. Safari's gesture zooms on a Mac's trackpad only: on an iPad or iPhone the pointers do it, and the gesture,
    which has no point there, is only kept from zooming the page (both at once threw the page to its top at every step);
  - one page (the default) or two pages across, in pairs 1–2, 3–4… (a two-column grid: `.bd-sheets[data-view="spread"]`;
    kept in `qb-bdview`). Switching fits the pages to the width again.
- **Narrower screens.** Below 1280 px the paper's panel and the layout settings open from Paper, at the switch's right
  (gone while the panel is open beside the pages: its × closes it). Below 1024 px the contents and the paper's panel
  open over the pages from Contents and Paper, and Add questions (Add on a phone) is beside Contents: the buttons a
  strip under the site's bar, the switch under them. With no questions, the middle says so, and the contents and the
  summary are empty.
- **Scrolling.** Both sides stay in view as the page scrolls. The question in view is marked in the contents
  (`bdSpy`).

### The contents

- **Reordering.** A row dragged anywhere reorders its section, with the rows sliding aside. On touch, press and hold
  first. The list scrolls near its edges. Alt with the arrows moves a row.
- **Finding a question.** A row's click finds and outlines its question on the pages. A row pointed at shows a preview
  of the question beside the contents (from 1024 px).
- **A row's ⋯** (shown on hover, on the picked row on touch, and while the row has the keyboard's focus) holds the
  question's actions (`bdActs`): Choose parts (a written question with more than one part), Start on a new page, Open
  the question, Edit a copy (or Edit), Remove from the paper (with Undo), and Answer space…, a window with each of its
  spaces, a line less, a line more and the exam's size (`bdSpacesHtml`).
- **The title's ⋯** arranges each section by topic, year or marks, shuffles each section, or removes every question.

### Working on the pages (`bdTools`, `bdSpaceHtml`)

A part pointed at on a page has an × beside it (`bdPartHover`), which takes that part out, a lead-in with the parts under
it, and says so with Undo (`bdDropPart`). A question's last part has none. Where a part kept used the one taken out, Choose
parts opens, for what to state instead. Choose parts brings a part back later.

**Undo.** Ctrl+Z undoes the last change to the paper, whatever made it, and Ctrl+Y or Ctrl+Shift+Z does it again (`bdStep`, `bdUndo`): a
step is every change the pages are drawn again for, up to 100 back. A paper opened starts afresh, and typing in a field keeps its own.
Undo and Redo are in the site's bar too while the builder is open, on a tablet or a desktop, greyed with nothing to take back or
bring back; a phone has no room for them (`bdBarTools` in the bar's `#nb-tools`, filled again as the bar is made again:
`onBar`; the maintainer, 2026-11-03).

- **A question's tools.** Pointing at a question (its margins too) outlines it dashed and shows a bar of its tools just
  above it, icons with words. The bar holds Q and its number, then the same actions as the ⋯, New page shown pressed
  while the question starts a new page (the maintainer's bug list, 2026-10-29). A click picks the question. The bar
  stays on the question's page as the canvas shows it, at the question's right; a page narrower than its words (a phone,
  1024 px with Layout open) shows its icons alone, named still.
- **Answer spaces.** The space under a part shows dashed, in the builder only. Pointed at or tapped, it shows:
  - a handle on its bottom edge, dragged by half lines (`BD_SNAP`, 10.5 pt);
  - − and + buttons, which change a ruled space by its lines (the paper's pitch) and any other by 21 pt (`BD_LINE`);
  - its size in lines, a way back to the exam's size, and a new page after the part.
- **Space limits.** A space grows to the foot of its page. Grown past the room under its question there, a new page
  after its part is set, so the parts after it go to the next page and the question stays (`bdOverflows`; the
  maintainer's bug list, 2026-10-29); a working space inside a part grows only to the rest of its question. More than
  the page needs the question on a new page. A space dragged
  to nothing stays as a dashed line, to be pulled open again. A part the exam gave no space, or too little for a line,
  has none and nothing to pull open (`bdNoSpace`): its answer goes in the question itself. A page break set by hand shows
  as a dashed line.
- **Spaces inside a piece.** The exam's working space inside a part (`a@1`) is a space of its own. The piece is drawn in
  slices with the space between them (`bdSlices`). A ruled space draws its lines and a boxed one its box
  (`bdSpaceInk`). A space's note ("Space for working") is drawn over it only while it has height. Every other page
  closes a piece's inner spaces up (`closeSpaces`); the editor shows them as printed.

### The layout settings (`bdLayout`)

The settings are one list, compact enough to sit beside the pages without scrolling on most screens. A setting with one
control is a row, its name at the left and the control at the right.

A new paper is a test: the exam's pages and the sheets are off, so it opens on its first question (the maintainer,
2026-11-03). **Exam pages** is a tick box over the exam's pages the paper has room for (Covers, the
answer grid and its instructions, blank pages, grey edges, extra answer pages: `bdExamPieces`): ticked with all of
them, − with some, a click ticking them all (all ticked: none, `bdExamAll`, `BD_EXAM`). Its count ("5 of 6") folds and
opens their tick boxes, folded at first and kept as left (`bdexam`). The sheets and the graph paper stay switches of
their own under For the questions, off in a new paper.

| Setting | Values | Notes |
|---|---|---|
| Time allowed | A stepper in 5 minutes | Worked out from the marks at the exam's pace (`bdMarksTime`), until changed: "Set by hand · Use the marks" says so, and stepping back to the marks' time goes back to the marks. Time typed on the cover says "Set by hand on the cover", the stepper off until Use the marks clears it. Of two sections the candidate chooses between, the longer counts. |
| Booklets | Two or One | Not shown for a family printed as one booklet (`single`: the technologies, Computing Science). |
| Answer space | As in the exam, or None | Changing it, or choosing the exam's again, with spaces changed by hand asks first. Keeping them changes nothing. |
| Exam pages: Covers | On/off, with Edit | Edit opens the cover editor. |
| Exam pages: Blank pages for booklet printing | On/off | Pads each booklet to a multiple of 4 pages. |
| Exam pages: Grey edges | On/off | The grey band on an answer booklet's outer edge, as the papers print it (the maintainer, 2026-10-26: an option). Only where the course has answer booklets. |
| Exam pages: Multiple choice answer grid | On/off | Section 1's answer grid (and its blank back). Off, the covers say nothing of where Section 1's answers go, and the booklet is named as one without it ("Section 2"): the teacher says (the maintainer, 2026-10-27). Only where the paper has answer space and multiple-choice questions a grid can take: a course's with a section of it, not a tick-box question's (answered on its printed box), nor Higher Mathematics' old papers', which have no such section and are answered on the question as any other. |
| Exam pages: Answer grid instructions | On/off | Section 1's instructions, with the sample question; off, the covers leave out the line pointing to it. Only with the answer grid. |
| Exam pages: Extra answer pages | On/off, then 1–6 | A tick box like the others (people trying the builder missed a stepper's −), its count under it while on. Only with answer space, the only time they are made. |
| For the questions: each of the course's sheets | On/off (off) | |
| For the questions: Additional graph paper and diagrams | On/off (on) | What questions bring to their booklet's back (`bdBackOf`): off, those pages go, and the line in the question saying where they are, what stood under it closing up. A question's own graph paper is not one of them. Only where the paper has any, with answer space. |
| Questions: Numbering | Per section, or Throughout | Not shown where the family fixes it (`numbering: "throughout"`). |
| Questions: Relabel parts | On/off | The parts kept relabelled (a), (b)… at each level (`bdLabels`). |
| Questions: Show where each question is from | On/off | |

### Adding questions and choosing parts

- **Adding.** Add questions (first in the contents, a solid button its width: the builder's main step; the dashed slot
  where the paper ends; or the tools) goes to Browse with a bar at its top back to the paper. A new question goes at
  the end of its section, with the parts the page showed (`bdKeepShown`): parts Browse's filters or the current course
  left out stay out, and parts brought back with Show stay in.
- **Choosing parts.** Parts are chosen in a window, as a list (`bdPartsWindow`). A part left out is not drawn. With
  Relabel parts on, each kept part's new label shows. A question keeps at least one part. A part's row pointed at shows
  the question drawn small beside the window, over its scrim, that part outlined and in view (`bdRowPreview`, as the
  contents' rows; a part printed in its lead-in's piece outlines that piece: the maintainer, 2026-11-03).
- **Stated results.** A kept part that uses one left out gets that part's result stated before it: the bank's `given`,
  editable in the window ("(b) uses the answer to (a), which is left out. Printed before (b) instead:") or on the page
  ("Printed before (b) in place of (a)", with Original wording), and marked on screen (`bdGivenPop`). It is typed the
  typing aids' way ("^" raises, "$…$" a formula where the course has formulas) and drawn as the pages draw it
  (`givenFrame`); a formula typed in it is typeset when the paper is drawn (`edTypesetRuns`, which loads MathJax), and
  shown as a marked box until then, or for good if its LaTeX has a mistake. "Keep (a)" brings
  the part back.

### The marking scheme view

Marking scheme, in the switch over the pages, puts the marking scheme in place of the pages, as pages of their own as
they will print ([below](#booklets-and-marking-instructions)). They show only the parts kept, numbered and labelled as
in the paper. A question's outline and its bar show there as on the paper's pages, New page starting that question's
marking on a page of its own (`BD.msbreaks`, kept with the paper). Changing between the paper, its answer booklet and
its scheme keeps the question at the top of the view where it was on the screen (`bdSwapView`).

### Export, keeping and sharing

- **Print…** opens a window listing the paper's documents (each booklet, the answer booklets, the marking
  instructions) with their page counts, ticked, and any page that still runs past its foot (`bdPrintWindow`, `bdDocs`,
  drawn afresh for it). Under them, a paper's maps (Geography's Ordnance Survey maps, `bdMaps`), each with its printed
  size and the questions using it, and a PDF button: the map a PDF of its own, one page at its printed size (about
  60 × 40 cm), the site's picture of it over the whole page (`pdfMap`; never the paper's own PDF page, whose cover
  carries the papers' fonts), never printed with the A4 documents (the maintainer's decision,
  docs/courses/subjects.md#decisions). Print draws the ticked documents into the print view (`bdPrintView`) and calls the browser's
  print once their pictures and fonts are in (`bdPrint`):
  - each page on its own A4 sheet, scaled from pt to CSS px (`.pv-sheet`, `@page { size: A4; margin: 0 }`), the app
    hidden in print media;
  - what marks a page on screen only left out: the cover's pencil, page-break and overflow marks, the spaces' outlines,
    the stated results' tag;
  - a booklet's covers and instructions refer to the pages of its own set (`bdDocPages`);
  - a drawing through a mask (Graphic Communication's drawings carry soft masks: `MASKED`, noted as a question loads)
    printed as a picture at 4 px a point, as Download PDF draws it, since Chromium's print framed it faintly
    (`bdFlatten`);
  - Ctrl+P on the builder prints the documents in view as Print does (`bdInView`); the browser's menu print does too
    (`beforeprint`), but gives no time to make the masked drawings pictures. The view, and the pictures made for it,
    go after printing (`afterprint`).

  **Download PDF** in the same window writes the ticked documents as PDFs (`bdDownloadPdf`, `pdf.js`'s `pdfOf`): a
  file for each (named "<paper> – <document>.pdf") or one ("<paper>.pdf"), chosen under Download as (`BD.pdfFiles`).
  With a PDF for each, Print opens a menu of the ticked documents ("Print the marking scheme"), each its own print
  job, the window staying open for the next (`bdPrintName`; the maintainer's bug list, 2026-10-27).
  pdf-lib loads the first time. The button shows how far it has got, and closing the window stops it. Each page is
  the print view's ([overview.md](overview.md#decisions)): what Print would print, in the site's own fonts, its text
  selectable. Print fidelity outside Chromium (sheet size, the browser's own
  headers and footers) is to be checked by hand in Firefox, Safari and on a Chromebook (the window says to print at
  100% without headers and footers).
- **Keeping.** Save (or Ctrl+S) keeps the paper among the saved papers. The panel says, close under the paper's name
  (the maintainer, 2026-11-05: its gaps took too much height), "Saved" and when, or "Unsaved"
  by a red dot (the maintainer, 2026-11-05): a paper is as saved only when it was opened from the saved papers, and any
  other (new, or from a shared link) is unsaved (`bdLoad`, `bdDirty`). Leaving the page with a paper of questions
  unsaved makes the browser ask first (`beforeunload`). Opening another paper, or a shared link, with changes
  not saved asks first (`bdAskToSave`). A question no longer on the site drops out of a paper opened.
- **Kept in this browser.** Each course's saved papers and the paper in hand are kept in IndexedDB, one record a
  course ([../format.md](../format.md#what-the-browser-keeps-the-bank-format)): read when the site starts, written at
  once when the saved papers change (Save, a copy, a delete and its Undo), soon after any change to the paper in hand
  (half a second after a page is drawn or a question added, `bdKeepSoon`), and when the page is hidden. The paper in
  hand comes back with its changes, saying "Unsaved" where it has any. A save asks the browser to keep the site's
  storage (`bkKeep`), the only place the paper builder asks.
- **Share** opens a window (`bdShareWindow`):
  - a paper of bank questions only goes as a link with its QR code (`bdLink`). The link holds the whole paper as
    base64url JSON: its questions as share codes, the parts kept, stated results as edited, answer space set by hand,
    page breaks, the layout, the title and the cover as changed. Opening it puts a copy in the builder, not yet saved,
    saying how many of its questions the site no longer has, its contents checked
    as a file's are (`bdOpenLink`, `bdCleanSnap`: [../format.md](../format.md#what-the-browser-keeps-the-bank-format));
  - a paper holding questions of your own goes as a paper file, which carries them (`bdFileOf`); any paper can go as
    one too ("Or as a file");
  - the device's share sheet is offered where there is one.

## Booklets and marking instructions

Code: `booklet.js` (`bdBooklets`, `bdPage`, `bdSchemePages`), with each course's recipes in `profiles.js`.

The booklets follow the SQA's 2025 National 5 booklets, which the 2027 single-sitting papers follow. They were measured
in pt from `shared/booklet_reference/`. Subjects whose exams keep their own format bring their own recipes. Pages are
drawn in pt (1 px = 1 pt) and scaled as a whole.

### Recipes

A booklet is a recipe: a list of steps (`booklet.two` with two booklets, `booklet.one` with one).

| Step | What it puts in |
|---|---|
| `cover` | The cover ([below](#covers-and-the-cover-editor)), when Covers is on. |
| `sheets` | The course's sheets that are on, page images. A sheet the SQA issues as a booklet of its own (course.json `separate`: Chemistry's data booklets) is off until switched on, and the cover names it ("Reference may be made to the Data booklet"). |
| `section:<k>` | A section's heading ("SECTION 1 — 25 marks / Attempt ALL questions", or "Total marks — N marks" for one section) and its questions. A paper numbers its own sections; a section's name follows the number unless it only is one (`exam` name "Section 1": `ownNameOf`, Higher Fashion and Textile Technology). |
| `sections` | Every section the booklet holds, in order: the recipe's `of`, or all of the course's. |
| `spaces` | A separate answer booklet's spaces, in the sections it holds: each kept part's, under its number in the QUESTION NUMBER margin ("3.(a)"); a question marked as a whole (no part with marks of its own), one space under "3.". |
| `mcqHow`, `grid`, `gridBack` | Section 1's instructions with the sample question and bubble bands, the answer grid with its pink rows (27 a page, `BD_GRID_ROWS`, carried on with the numbering continued), and a blank back where the grid's pages are odd in number. Only with multiple choice and answer space. |
| `startEven` | A "[Turn over for SECTION 2" page, so the written section starts on a left-hand page. |
| `end:<key>` | The end marker ("[END OF QUESTION PAPER]"…): 34 pt under the last question, nearer on a short page (at least 8 pt under its ink), and at the last in the foot's "[Turn over" spot, so it takes a page of its own only where even that is filled (`BD_END`). |
| `graph`, `additional` | Pages a question's lines name, only with answer space and a part kept that asks for them. Graph paper, as the papers' (16 by 24 cm in 2 mm squares, heavier each centimetre): a question's own ("Using the square-ruled paper on page 43", `BD_OWN_LINE`) straight after the question, as the papers print it, on the page after what ends there, whatever Layout's switch; additional paper ("Additional graph paper, if required, can be found on page 47.", `BD_MORE_LINE`) at the booklet's back, ahead of `extra`, with the switch. A copy of the question's own diagram, table or map where the paper offers one again: its `additional` in the data, set by hand, at the back with the switch, drawn at its size and smaller only where it must be (`bdAdditional`). The question prints this paper's page (`bdRepaged`, `BD.backAt`), and its row in the contents does not flag it. Only a built paper says where these pages are: everywhere else the additional graph paper's line is taken out of the question (`noMoreLines`), and a diagram's line ("(An additional diagram, if required, can be found on page 48.)"), which the bank's text does not hold, is written by the builder (`bdLineOf`), under the words over the diagram, or with an entry's `line: "below"` under the diagram and any words under that, a total's mark aside (the line's own part holding no diagram: at the end of its words). Many of the papers' PDFs stop before these pages, so none comes from the print. Each is headed "GRAPH PAPER FOR QUESTION 7 (a)(i)", "ADDITIONAL GRAPH PAPER …" or "ADDITIONAL DIAGRAM …", in the order of its parts. |
| `extra` | Additional space pages (Extra answer pages), only with answer space. With none, a booklet's cover names it without "Answer grid" (its recipe's `plain` name, `bdNameOf`). |
| `marker` | The marker's grid (a separate answer booklet). |
| `supps` | The supplementary sheets the paper's questions use, each with its printed heading covered by the paper's own ("Supplementary sheet 2 for use with questions 3 and 5"). A map is never one of them: it is a PDF of its own (Print…). |
| `pad` | Blank pages ("[BLANK PAGE] / DO NOT WRITE ON THIS PAGE") to a multiple of 4 pages, then the booklet's acknowledgements of copyright. |

| Family (`profiles.js`) | Booklets |
|---|---|
| `BASE` (the sciences) | Two: a question paper (cover, sheets, Section 1, end) and a question and answer booklet (cover, Section 1's instructions, grid and back, turn-over page, Section 2, end, additional space). One: all of it in a question and answer booklet. Either way, a supplementary sheets booklet with its own cover when the paper has a question using one (`SUPPS_BOOK`: AH Biology's passage question). |
| `SCIENCE_PAPERS` (a science of two papers, Higher Environmental Science: `paper1` in its exam, no family's recipes) | Paper 1 and Paper 2, each a question and answer booklet, or one for both, its sections by number only. Plus a supplementary sheets booklet when the paper has any. |
| `technologies` | One question and answer booklet, numbered throughout, sections printed by number only (`sectionNames: false`), with the course's sheets after the cover where it has any (its data booklet named on the cover, `separate`). Plus a supplementary sheets booklet with its own cover, when the paper has any. |
| `technologies.bookletAnswers` (H and AH Design and Manufacture, AH Engineering Science: `answers: "booklet"`) | A question paper without space, and an answer booklet of spaces, additional space and the marker's grid. A worksheet ("Worksheet for question 2 (a)", answered on) prints in that booklet in place of the spaces of the parts it serves, its heading covered by the paper's own number, and the question paper's cover names them (`bdWorksheets`). A part left out takes its sheet with it. A page two worksheets share (AH Engineering Science 2021's 7 (a) and (b)) prints once, with both numbers, or a blank over the heading of one not in the paper (`bdOnPage`). With no answer space, worksheets print as supplementary sheets. |
| `computing` | One question and answer booklet, numbered throughout: Section 1, then Database and Web. |
| `mathematics` (N5 Mathematics, N5 and Higher Applications of Mathematics) | Answered in the paper: Paper 1 (non-calculator) and Paper 2, each a question and answer booklet, or one for both. Plus a supplementary sheets booklet when the paper has any. |
| `mathematics.bookletAnswers` (Higher and AH Mathematics, AH Statistics, AH Mathematics of Mechanics: `answers: "booklet"`) | Paper 1 and Paper 2, or one question paper (Mechanics has only one), each with its own answer booklet, shown in place of the papers by the builder's Answer booklet button. Statistics' two papers both allow a calculator, and in one booklet are Section 1 and 2 without names (`sectionNames: false`). Old Higher Mathematics' multiple choice is answered on the question, no grid or instructions, and its scheme gives the answers in a table at their 2 marks. |
| `geography`, `history` (`SOCIAL_BOOKLET`) | A question paper without space, numbered throughout, each section headed with its name as printed ("SECTION 1 — PHYSICAL ENVIRONMENTS — 30 marks / Attempt ALL questions": the choices a paper gives are not modelled), and an answer booklet of spaces, additional space and the marker's grid, as Design and Manufacture's. Each family has its own command words and kinds' names (the converter's). |

Each family also gives the page geometry (`booklet.page`): where a question's number sits and the text's top, foot and
right edge, for question pages and answer pages. `BASE`'s, measured from the 2025 National 5 booklets: a question's
number at 67 pt, the text from 54 to 778 pt with "[Turn over" ending at 538 pt on a question page, and from 74 to 758
pt ending at 499 pt on an answer page.

### Placing the questions (`place` in `bdBooklets`)

- **Placed, then drawn**. A block is placed by its frame's height (`frameHeight`, as `renderPiece`
  will draw it: `bdFrameH`) and drawn only when its page is (`bdBlockEl`; a block drawn smaller keeps its `scale` till
  then). Every change draws the pages again, and drawing the questions was most of that (a full exam, 68 pages: 57 of
  71 ms placing them, on the laptop). So `renderBuild` makes the pages whole but for their questions' drawings, each
  block its box at its place and size; once the page is back where it was scrolled (a microtask), the blocks in view
  and a screen round them are drawn, and the rest a few at a time after, in the background (`bdDrawLater`, 8 ms a
  turn), a newer drawing of the pages ending an older's. `bdDrawAll` draws what is left at once; printing draws its
  own pages whole. A change reached the screen in 95 ms against 138 ms drawn at once (that exam, 2026-11-03).
  `BD.eager` draws everything as the pages are made: `site.test.mjs` checks the pages come out the same either way.
- **Units.** A question is laid out in units. Each unit is a part with its answer space, plus what comes before the part
  (its sources, above it; the stem, a lead-in, a stated result).
- **Whole questions stay whole** (the user, 2026-10-26: the SQA's way). A question that fits on a page is never split:
  when it does not fit in what is left, it moves whole to the next page. A longer one breaks between units, a unit
  that fits a page moving whole to the next one.
- **A unit no page holds** (or one under a section's heading that does not fit there) breaks between its pieces: what
  comes before the part one piece at a time, then the part with its space, together where a page holds them.
- **A space is never cut.** It is the exam's size (or as set, at most a page less 40 pt: `bdMaxSpace`), and it moves to
  the next page where it does not fit.
- **A part is cut only where its paper's page broke** (the user, 2026-10-26: "a single part should not be cut"). A
  part, or a marking row, the SQA printed over two or more pages is one frame of the converter's, a region a page
  ([../format.md](../format.md): `source`, `dy`). Where it is taller than the room left, it is cut at the lowest of
  those lines that fits (`bdCutsOf`, `bdCutAt`), the rest carried on; what starts within `BD_CUT_TOL` (2 pt) above
  the line goes with the part below it, as a figure file is drawn with a point of margin. A question of your own may
  also be cut wherever no object crosses (`frameCuts` in frame.js), since it may be made taller than a page.
- **A single printed page taller than the builder's page** opens its page. The builder's pages copy the latest papers'
  layout (`bdFormat().page`: a question paper's text from 54 to 778 pt, a question and answer booklet's from 74 to
  758 pt inside its MARKS column). Some older papers, and some single pages of the technologies', printed a part or a
  marking row on one page taller than that: a multiple-choice question whose five options are drawings, a stem with a
  large drawing. Where no cut of such a frame fits a page, its page (only that one) opens as far as it needs, at
  most to the room the papers printed in (the user, 2026-10-27; `bdTall`, `BD_TALL`):
  - first its foot, down to 805 pt, just over the page number (811 pt);
  - then its top, up to 28 pt (the older papers' first line). What is printed over the text moves up with it (a
    question paper's MARKS heading, an answer booklet's margin and its MARKS: `BD_OVER`, the CSS's `--lift`), no
    nearer the sheet's edge than 18 pt, about 6 mm, inside most printers' margin;
  - an answer booklet's page opened so has no crop marks, and a booklet whose last page opened down has a blank page
    after it, for the wording over the last page's number.

  What even an opened page is too short for is drawn as much smaller as it must be (`bdShrunk`). Anything else that
  runs past its page's foot is marked "Runs past the page" on screen (`pg.over`, `bdDocOver`). Across every past
  exam (2026-10-27, `node tests/builder-sweep.mjs`): 67 question pages and 11 marking-instruction pages open, nothing
  runs past, and two parts are drawn smaller, revised Higher Chemistry 2015 Paper 2 Q4's page of chromatograms (98%)
  and old Higher Physics 2010 Q10 (99.7%). A marking row's first printed page under the marking instructions'
  headings (its question first in a paper) may be drawn smaller still, as the row is cut only where its page broke.
- **Breaks set by hand.** "Start on a new page" (`BD.breaks`) and a new page after a part (`BD.pbreaks`) are
  followed. A question with a new page after a part is kept whole only up to that part: what comes after it is on the
  next page anyway.
- **Numbers.** Each question's number is the paper's. A number other than the printed one keeps the printed one's right
  edge (`fillSlots`). Labels are relabelled when parts are left out and Relabel parts is on.
- **Page furniture:**
  - "page NN" in italics at each foot;
  - "[Turn over" after the content of a right-hand page that goes on, "[Turn over for next question" where the page
    ends more than 260 pt short and the next page starts another question (a question going on overleaf is only turned
    over: Higher Engineering Science 2022 Q10's circuit page, as the paper's);
  - in an answer booklet, the corner marks, the grey outer edge, and the MARKS column with its "DO NOT WRITE IN THIS
    MARGIN" margin;
  - a written question paper's MARKS over its marks, where the print has it (530.5 to 562.2 pt).

  A question's number stands where the print has it, a two-digit one hanging into the margin, and its marks go in the page's
  column, right-aligned (`bdInColumn`, the page's `marks`): a paper's own column differs by year, and a built paper mixes years.
  Marks printed far past the page's column stay (a wider year's on a narrower page).

### The notice and modified questions

The papers are fit for a prelim, so nothing on them says practice. Qualifications Scotland's wording sits small and
centred at the foot of each cover, where other pages have their number, and above the number on each booklet's last
page. Above it, that page lists the booklet's questions modified from the originals (your copies), as the paper
numbers them: "Section 1 Q3 and Q5, and Section 2 Q2, have been modified from the Qualifications Scotland originals."
(`bdAdaptedLine`; a section is named only where each section counts from 1). This replaces the line under each such
question elsewhere on the site.

### The acknowledgements of copyright (`bdCreditPages`)

On each booklet's last pages, as the papers print them, there is a row for each question and part a credit names,
labelled as the paper labels it ("Question 3 (b)", "Section 2 Question 3"), then a row for each supplementary sheet or
worksheet the booklet prints whose acknowledgements its pages do not, by the name the paper gives it ("Supplementary
sheet 1 Source A"). Only the kept parts' credits are listed. A short list sits low on a blank page; a long one runs from
the top over as many pages as it takes.

### The marking instructions (`bdSchemePages`)

These follow the SQA's 2025 National 5 instructions:

- **The cover:** the level's block, the line beside it, the title, the course and "Marking Instructions" centred, with
  Qualifications Scotland's wording where the real ones have their copyright paragraphs (`msCover`, `msNote`).
- **"Marking instructions for each question",** then Section 1's answers in a table (Question / Answer / Mark; a
  tick-box question's answer its option's words, or "Box 3 of 4" where the option is a picture: `tickAnswer`),
  carried over as many pages as it takes, its header repeated.
- **Each written question** goes under its header row (measured as drawn: each subject's is its own height), repeated
  when a question carries on: where the last one ended when the whole of it fits there (its section's heading, its
  header, all its rows), its rows then joining the question's above as one table under one header, else on a new page
  (the maintainer, 2026-10-27: as Computing Science's schemes print, and a short question no longer has a page to
  itself). Its rows are split between pages between rows; a row taller than a page is cut
  where its paper's page broke, and a single printed page taller than the builder's opens its page, as a question's
  part does ([above](#placing-the-questions-place-in-bdbooklets)). Only the kept parts' rows are drawn, numbered and labelled
  as in the paper (`renderScheme`'s `num`, `keep`, `labels`, `header`). A row's maximum mark is filled in.
- **No heading is left alone** at a page's foot: it goes on to the next page with what follows it (`onward`). A page
  holding only headings keeps what follows, cut where its paper's page broke where it is taller than the room, a row
  no taller than a whole page too (the headings take room a page of its own has not: N5 History 2014's rows had
  been drawn at 64%).
- **Page numbers** count the cover. The wording and the modified-questions line go above the last page's number.
- **Marking principles** (a social subject's: `rulesOf`) are printed once, before the questions' instructions, as the
  papers print them: for each set the paper's questions take (a course revision's, in the paper's order) its general
  principles under their own printed heading ("General marking principles for National 5 History"), then each type its
  questions take, in the set's printed order, each at its printed place across the page and cut where its paper's page
  broke (`bdRules`, `bdRuleRow`, drawn in its own scheme style: `ruleEl`).
- **Headings as the course's papers print them** (the maintainer's bug list, 2026-10-29). History's (`HISTORY_MS` in
  profiles.js) name a section ("Section 1 — Scottish Contexts": `msSection`) and head each part's questions with its
  unit, lettered in the paper's order ("PART A — The Wars of Independence, 1286–1328"; Advanced Higher's fields as its
  sections, "Section 2 — Scotland: independence and kingship, 1249–1334": `msPart`). Geography's (`GEOGRAPHY_MS`):
  Higher's sections named ("Section 1 — Physical Environments"), National 5's one table under no section's heading, its
  questions joining across sections. Other courses keep "Section 1".
- **Pages turned.** A question whose scheme was printed across pages turned (its rows' source pages wider than an
  upright page: Higher History's, both Geographies') goes on pages turned (`bdWide`, `BD_MSGL`, `.bd-land`), as do the headings over it;
  the builder fits them across, print puts them on A4 turned (`@page land`) and the PDF writes them so (`pdfPage`).

## Covers and the cover editor

Code: `cover.js` (`cvCover`, `cvOpen`, `cvSections`, `cvFit`), `cover.css`. Its state is `CV`, saved with the paper
(`cvSaved`).

### The covers

The covers are drawn as the SQA's, without its logo, barcodes or "National Qualifications":

- the level's block (N5 and AH set as the SQA's, AH's the wider, its letters at their printed places), in sqa-font Bold, so no device's own font prints;
- the line beside it, empty until the school types its own, "National Qualifications 2027" as its placeholder, as the papers print there;
- the paper's title, where the SQA prints its code;
- the subject and the booklet's name;
- the date, and the time (the time allowed while it is empty);
- the question paper's directions, or the answer booklet's FOR OFFICIAL USE and Mark boxes, the details to fill in,
  the total marks, the sections and the instructions, with the paper's own page numbers (`cvFacts`).

The details the SQA's covers ask for are centre, town, forename, surname, seat, date of birth and Scottish candidate
number (`booklet.fields`). Class, teacher, date and candidate number can be added (`CV_FIELDS`), and so can custom ones.
A detail's box starts at its width and grows with the others in its line to fill it, in proportion to their widths.
The date of birth and the numbers keep their cells.

A cover that is too full is squeezed to fit above its foot (796 pt, clear of the corner marks), a small step at a time
and only as far as it must (`CV_SQUEEZE`): first its spacing, then its type (11 pt down to 9.5), then its boxes'
height. Past that, the editor says in red over the foot that the cover is too full.

### Opening the editor

A cover in the booklets lights up on hover with a pencil in its centre. On touch screens the pencil always shows, and
Enter or Space opens the editor from the keyboard. A click on a cover, or Edit beside Covers in the layout, opens one window with
the covers of the booklets in view:

- **The window.** It fills the screen. Its head holds the title, a hint, Reset to the exam (with Undo) and Done.
- **The covers** fill the space beside the list at whatever size that is (`cvSize`), larger than printed on a big
  screen, and are fitted again whenever that space changes: side by side, or one under another where that draws them
  larger (a portrait tablet); where either would draw them under 45% of print (a phone), one at a time, as wide as the
  window, with a switch over it. Below 720 px the head's hint goes under its title and buttons.
- **Nothing in it scrolls** on laptops, landscape tablets and desktops. On a phone the list sits above the covers and
  scrolls.
- **The editor's marks** on the covers (a detail's ×, Add a field, a grip) stay screen-sized.

### In it

- **Words** are typed where they print: the title, the line beside the level, the date, the time, a booklet's name.
- **The list** is in tabs beside the covers, one column: Details, then each cover (Question paper, Answer booklet, or
  "Cover" with one booklet). In it you can:
  - add details (+ Custom for one of your own);
  - leave out the boxes or any paragraph;
  - add custom paragraphs (+ Custom text), typed on the cover and moved by a grip. One left empty goes when the window
    closes.

  The FOR OFFICIAL USE and Mark boxes have a tick of their own above the tabs.
- **Tabs and the covers.** Each part of a cover belongs to a tab: the details' boxes to Details, a cover's paragraphs to
  its own. Only the open tab's part is worked on.
  - Any other part lights up on hover with a "Click to edit · <tab>" pill, and a click opens its tab.
  - The details light up as one box. A cover's paragraphs light up as a box over each run of them (`cvSecBoxes`).
  - "Fill in these boxes and read what is printed below." is fixed to the boxes.
  - In a cover's tab, the boxes' row has no tick box: the boxes go with their last detail. Its words open Details.
- **Changing words.** Every row has a pencil that opens its words under it, at a size to read, with the covers
  following as you type:
  - a paragraph's words, with Bold, Italic and Reset. Where the paragraph has numbers, the pencil warns that once
    changed, its marks and page numbers no longer follow the paper;
  - the boxes' "Fill in…" line;
  - a detail's label and, for a box, its least width: a slider in mm, from 15 to a full line;
  - a custom paragraph's words.

  Done, Enter (for a label) or Escape closes it.
- **Order.** Details and paragraphs are dragged into a new order, on a cover or in the list. The dragged one follows the
  pointer while the rest slide to where they would be, on the cover and in the list at once. Escape puts everything
  back. A detail turned on goes to its place in the order: every detail keeps one, on or off (`cvFieldOrder`).

Decision: the list is one column in tabs. Columns side by side, menus over each cover, and editing on the covers alone
were tried and turned down.

## My library

Code: `library.js`, `library.css`. Address: `/<course>/library`; the editor's way back from one of yours scrolls it
to My questions (`LB.toMine`). Its state is `LB`, kept for each course.

My library is one page with both lists, each course's own.

- **Saved papers**, as rows: title, questions, marks and when changed, with "In the builder" on the paper in hand.
  - A click opens a paper in the builder.
  - Its ⋯ holds Open in the builder, Duplicate, Download as a file (a paper file) and Delete. Select's Download gives a
    paper file for each paper ticked, and one bank file of the questions ticked.
  - The list also has New paper.
- **My questions**, as cards with their pictures (`lbQuestion`). Each is tagged "your copy" or "your own", with its
  topic, marks and when changed.
  - A click opens the question's page.
  - Edit is on the card. Its ⋯ holds Open, Edit, Rename (a window, as a paper's: the question's name, `meta.summary`,
    empty for its name as made; the maintainer, 2026-11-05), Add to the paper (or Take it out of the paper), Duplicate,
    Download as a file and Delete. A question is called by its name where it has one (`bkLabel`), else a copy by the
    question it came from and yours by its first words (`bkDefaultLabel`).
  - A badge on the picture marks a question still lacking something important: marks, a part's marking, an answer
    (`dtWarnings`, bank.js). "The bank's question has changed" shows where the bank question a copy came from has
    changed since (`bkBankChanged`: the copy's `derived_from.hash` against the index entry's `v`).
  - A search box, the type as tabs and the units as chips find them.
  - The list also has New question.
- **Select**, in each list. A click ticks an item, and shift-click ticks a run. A bar offers Select all (or none), Add
  to the paper (questions), Download, Delete, and Done (or Escape).
- **Delete** comes with Undo, which stays until its toast is closed and brings back drafts too (`bkDelete`). Deleting
  more than one asks first ("Delete 2 questions?"), and so does deleting a question a paper uses, which takes it out of
  those papers too.
- **Where your questions are kept.** A line says your questions are stored on this device, with Download backup (all
  courses): every course's questions with their versions, and every course's saved papers, in one file
  (`bkBackup`, "My questions (date).json"), and that a
  backup and Import move them to another device. On Safari, the line says that Safari deletes them after 7 days of not
  visiting. Where the
  browser keeps nothing (blocked site data, some private windows), it says so: download them before you leave.
- **Import** takes files from Import, in the page's head, or dropped anywhere on the page. Questions and bank files
  come into My questions, each under a new id, one here already as it is not kept twice; each goes to its own course,
  and the toast names the courses other than this one ("2 questions to H Physics's"). A backup's versions come with its
  questions, and its papers go back as paper files do. A paper file goes into its course's saved papers with the questions of your own
  it holds, every field naming one of them renamed to its new id (`bdRenamed`, `BD_ID_FIELDS`), one here already as it
  is not kept twice, and the toast offers Open. Everything a file brings is checked first,
  and a question that fails is left out and counted ([../format.md](../format.md#what-the-browser-keeps-the-bank-format)).

Your questions are the editor's ([editor.md](editor.md)) and the saved papers the builder's, both kept in IndexedDB
(`bank.js`).

## Decisions

Site-wide:

- **Look.** A top bar, pages opening with a title, tonal buttons, rounded corners, tinted panels, compact density,
  segmented tabs, filled inputs, icons with labels, and touch from the start. Each page was chosen from clickable
  concepts drawing real questions.
- **Language.** British English throughout. N5, H and AH may stand for the levels anywhere space is short.
- **Not taken.** These were tried and turned down:
  - a list shared between Practice and the builder;
  - spaced repetition;
  - Practise on each question;
  - descriptions of questions;
  - families of near-identical questions (variants);
  - a separate paper view;
  - palette-only and "by the guide" Catppuccin schemes.
- **Modified questions.** A question of yours copied from the bank's carries a very small, faint line in the lower corner
  of its sheet and of its scheme's, 9 pt from its side and 8 pt from its foot (`.q-adapted`): "Modified from an original question © Qualifications
  Scotland. This version is not the original." A built paper lists such questions at its end instead.
- **Built papers are fit for a prelim.** Nothing on them says practice, and their layout copies the exam's.
- **Each page keeps its own state for each course.** Changing course and coming back finds a page as it was left.

## Known problems

The open ones are in [the audit list](../../#website): the paper builder redesign's (PB) and the site's
own; the editor's are in [editor.md](editor.md).
