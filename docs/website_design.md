# The website's pages as designed

What the design rounds decided (2026-10-14 to 2026-10-17), page by page, as the site does it (`docs/site.md`). Each
page was chosen by the user from clickable concepts drawing real questions; the dates are the user's decisions. Any
change to how a page works goes through a round of concepts first. Turned down along the way, not to be offered
again: a list shared between Practice and the builder; spaced repetition; Practise on each question; descriptions of
questions anywhere; families of near-identical questions (variants); the paper view (the builder has it all); colour
or style concepts while structure was being judged; palette-only and "by the guide" Catppuccin schemes.

## The whole site

- **Structure** (`structure.css`): a top bar, pages opening with a title, tonal buttons, rounded corners, tinted
  panels, compact density, segmented tabs, filled inputs, icons with labels; touch from the start. British English
  throughout; N5 / H / AH wherever space is short. Pop-ups open above their button where there is more room above.
  A scrollbar never runs over a panel's rounded corners: a panel that scrolls keeps it to the straight part of its
  edge (`.panel.scrolls`), and a column of panels (the builder's) keeps it in the gap beside them. Nothing bounces
  past its top or foot, and a box scrolled to its end leaves the page still (2026-10-17).
  Page classes carry their page's prefix (`b-`, `pr-`, `bd-`, `cv-`, `lb-`) and never reuse the renderer's names.
- **The foot of every page** (`app.js`, 2026-10-19, asked for by the user for going public): Qualifications
  Scotland's wording ("This content is an original creation of Qualifications Scotland…", `docs/subjects.md`,
  "Permission"), small, faint and centred, and the contact address once there is one; Practice's one-screen page
  makes room for it. A question of yours copied from the bank's has a very small, faint line under it, and under its
  scheme, wherever it is drawn, in the sheet's lower corner, 9 pt from its side and its foot (the user, 2026-10-19:
  smaller margins than the question's): "Modified from an original question © Qualifications Scotland. This version is
  not the original." (a paper built lists such questions at its end instead: below; "modified", not "changed").
- **The navigation bar** (`nav.js`, `nav.css`): the logo (to the start page; 2026-10-19: a solid sheet, its corner
  turned, with an italic e cut out of it, Playfair Display's, in the scheme's accent; `LOGO` in `build.py`, which also
  makes the tab's icon and a phone's home-screen icon from it, white on black) and the site's name, a line, the course
  as one menu (in full, or short, "AH Physics", where it would be cut, and then without the site's name beside the
  logo, 2026-10-19), the page links in two groups (Browse, Practice | Paper builder with its count, My library, a
  plain link since 2026-10-18) as grey buttons with the current one solid, the theme menu and settings on the right;
  no search box (search is on Browse); short labels on tablets, tabs at the bottom on phones; it stays in view (no
  hiding on the way down, 2026-10-15). The course picker covers the page (a sheet from the foot on phones): level
  cards (N5 / H / AH), starred courses (Choose starred puts a star on each subject's corner, so nothing moves), nested
  boxes of subjects by curriculum area and group with the short names timetables use, laid out evenly (2026-10-18):
  the area with the most subjects (STEM) across the whole width, its groups side by side each as wide as its subjects,
  the other areas in one row under it, as wide as each other, each as tall as its own groups (two columns, then one,
  on narrower screens). Only the courses the site takes are listed, one without questions yet greyed out (2026-10-18);
  a first visit opens the picker to choose a course (2026-10-18).
- **Colours** (`themes.js`, `themes.css`; settled 2026-10-16). Every scheme is a palette, Catppuccin's way: twelve
  neutrals (Base, Mantle, Crust, Surface 0-2, Overlay 0-2, Subtext 0-1, Text), an accent and the text on it, the
  status colours, six colours for a course's units in order and a grey for one off the course, a text cursor. The
  stylesheets name the palette, and which part takes which colour is what the user set by hand in Catppuccin Mocha
  (after palette-only and "by the guide" Catppuccin schemes looked wrong): Base the page, menus and what is raised
  (mode and level cards, tick boxes, the chosen tab, answer letters, the course picker's subject areas, All filters'
  boxes) and the text on green, red and yellow; Mantle the bar, panels, cards, windows, what lies behind a question,
  the course picker and its subject groups; Crust the dimming behind a window; Surface 0 buttons, inputs, chips,
  filters in use, tags, tabs, toasts, outlines of controls, a card's marks, menu items and rows pointed at (in a light
  scheme Mantle where it sits on Base and Base where it sits on Mantle, the user's rule: the page and every Base and
  Mantle background in `structure.css` set which, a chosen tab on a track turned Base takes the scheme's Surface 0,
  and what is filled Surface 0 there turns Mantle when pointed at); Surface 1 lines and edges (windows, menus,
  floating bars), buttons and links pointed at, progress steps; Overlay 1 faint text and outlines pointed at; Overlay
  2 the selection (30%); Subtext 0 secondary text; Text text (also a toast's, a chip's, a tag's); the accent the main
  buttons, the current page, what is chosen, focus, badges, the star, with its own text colour. The list is at the top
  of `structure.css`. The schemes are the ones the user starred: light Default (white, grey panels, a black accent;
  once Paper), Catppuccin Latte, Sage, Sand, Rose, Nord light, Rosé Pine Dawn; dark Default (cool dark greys, indigo;
  once Slate dark), Catppuccin Mocha (flipped: its panels and cards in Surface 0), Midnight, Espresso, Nord, Tokyo
  Night, Rosé Pine. The two Defaults are what a browser starts with (2026-10-17); only a scheme chosen in the menu is
  kept, so a new default reaches everyone who has not chosen. Every dark one is flipped (`flip`; 2026-10-19: Mocha
  unflipped, Mist and Daylight dropped): on every Mantle background but the bar, Mantle and Surface 0 trade places,
  what takes Surface 0 there takes Base (a chosen tab Surface 0) and turns Mantle when pointed at. Latte and Mocha are
  their own palettes (Latte's secondary and faint text a step stronger, as its own read too faint on Mantle); the
  others give page, text and accent (light ones their panels as Mantle) and the rest is worked out as Catppuccin's:
  Mantle and Crust a step and two below the page (a dark page's Mantle at least as visible as Mocha's), the rest the
  text in the page at Mocha's shares (dark) or Latte's (light), secondary text at 4.5:1 and faint at 3:1 on Mantle at
  least. The theme menu (the palette in the bar) offers Light, Dark or Match this device (the default), then every
  scheme, light and dark side by side, then the font (2026-10-19): IBM Plex Sans, the default, or the three others the
  user kept from 26 tried (Noto Sans, Red Hat Text, Literata), each name in itself, the menu staying open, the bar and
  the page measured again once the font is in; the questions keep sqa-font.

## The start page (`home.js`, `home.css`; 2026-10-18)

What `/` and the logo open, for the course shown (a first visit opens the course picker over it), all on one screen, a
short one too (2026-10-19: 600 px tall on a laptop): the course shown on a panel with Change course, in figures (the
questions on the course, papers, years and each type; no description of the site or of the course, the figures and the
pages say enough, and no figures per unit), then its pages as four cards alike, two to a row (2026-10-19: in one row
where two rows would run past the screen's foot and it is wide enough, measured; one to a row on a phone; 2026-10-19:
no page put first, every button the accent's, each said in a line or two), in the bar's order: Find a question
(Browse), Practise questions (Practice), Make a paper (Paper builder), Your papers and questions (My library), each
named as the bar names it with the way in; the site's foot under them (2026-10-19: its own notice gone).

## Browse (`browse.js`, `browse.css`)

No heading (2026-10-19: the search box says how many questions). A sidebar with the main filters, kept few (2026-10-18):
unit and topic as a tree (a unit's box picks its topics, its name opens or closes them, some picked or not), type,
routine or non-routine and difficulty (challenging or normal; each with an info icon on its heading explaining it on
hover or a tap, and each choice its own tip), kind of question last (the panel a little wider, its chips two or three to
a line) but for your own questions once you have some (2026-10-19); chips with counts. An All filters window with every
one, marks and years too (a bar with two handles each): fixed columns by group, about as tall as each other so the
relationships, typeset along the bottom by unit (each unit's group as wide as its widest, 2026-10-19), sit high
(2026-10-17): What it covers with Your paper and practice, The question, Where it comes from with Your questions; each
filter on a grey panel. Routine and challenging are a part's: they find a question by its parts, and while a part filter
is on each result lists its parts with those that match marked. The search above the results; the results as cards or a
table on a switch (2026-10-18: the list and large previews dropped; a click anywhere on a table's row opens its
question), each card with the whole question as its picture (the marks and a star on its corner; no description of a
question anywhere on the site) and its units and topics a line each, as many as fit and +N for the rest (2026-10-19; a
question's every topic, its parts' too, but those off the course); a question opening over the results (Edit a copy at
its top right, Open in new page at its foot's left, Add to paper at its right, 2026-10-18; a multiple-choice question's
Answer: the question with its answer boxed in green where it is printed, 2026-10-18; its letter alone where its
option's bounds run into another option's, 2026-10-21); Add on each result only while
adding to a paper (the builder's Add questions, its bar back to the paper; 2026-10-18: a student browsing to practise is
not pointed at the builder), else only in the question opened; a Select (a click anywhere on a question picks it,
shift-click a run, a drag across the results a run, mouse or touch, as in Photos; Ctrl+A every result; the selection's
bar floats at the screen's foot, 2026-10-18); pages of 24; the current course only unless asked for (2026-10-19: a box
under the main filters, and in All filters, clicked round: questions not on the course added, only they, left out again;
shown only where some questions are not on it); the filters in use as chips (a unit with every topic chosen as one,
2026-10-19); Practise these in Select mode (a selection to Practice; 2026-10-19: none for all the results, Practice has
the filters itself); the practice record as a filter and on each result; no Practise on each question. Parts are hidden
(2026-10-18) where they are off the current course (unless questions not on it are asked for) or left out by a part
filter (topic, kind, relationships, routine, difficulty): a card's picture leaves them out and gives the marks of what
it shows ("9 of 14 marks"); the question opened, and its page (off-course parts only), cut them where they were with a
dashed line naming them and why, and Show to draw them (2026-10-19: those drawn so under a like line with Hide, which
cuts them again); a part kept that builds on one left out has that one's result stated before it (its `given`, as the
builder states it); a part another needs stays only where its result cannot be stated. Practice shows the same
(`partsShown`, browse.js). A question's own page leads back to where it was opened from (no zoom of its own: Settings
has the question size, 2026-10-18). Filters dropped from the designs (2026-10-17): used before, your practice, place in
the paper, data sheet, reading, number of parts, context, kind of drawing, contains, maths needed, and how candidates
did (the course reports' results are not shown).

## Practice (`practice.js`, `practice.css`)

- **The setup**: Browse's filters with Practice's own choices (2026-10-19): a few on the setup (unit and topic, type,
  your practice, starred; the current course's box) and the rest in All filters, the same window as Browse's; or the
  questions Browse, the paper or a shared link sent; in two columns side by side and centred, the modes as cards; how
  many (a shared set: all of it, 2026-10-18; else a number, all, or a custom set by questions or by marks of each
  type; the site's own steppers, no browser arrows on number boxes), a timer (exam pace, +25% or −20%), the order
  behind More options (2026-10-18). No practice list of its own and no spaced repetition.
- **One at a time**: each question with only its parts that match the filters and a narrow answer column beside it
  (multiple choice as a column of letters, marked on the click, and the answer then boxed in green on the question;
  boxed on the questions shown when a paper is marked too) that widens when the scheme shows; the scheme once the
  whole question is done, in its own panel scrolling on its own with the marks in a panel under it (Hide on its head
  puts both away again, the column narrow again and the marks kept, 2026-10-21); on wider sites the page fits the
  screen and never scrolls: the question in a panel of its own (its source and marks in its head),
  scrolling inside it as the scheme does, its top and foot in line with the answer column's (2026-10-17),
  Qualifications Scotland's words at the foot of its scroll in place of the page's foot (2026-10-19); Previous and
  Next at the top in a bar that stays in view with the progress bar (a step per question, skipped ones striped, dashed
  over a question with parts not marked, never wider than the page; the arrow keys too); the next question loaded
  ahead.
- **As a paper**: one long page with an optional clock in the corner (from the marks at the exam's pace) and the
  sheet buttons in a bar that stays in view; marked at the end against marking instructions set out as printed, each
  part's mark and a way to see its question in a window, a rail of numbered dots at the left following the question
  being marked, the count of parts left and See the results in a bar that stays in view; multiple choice answered on
  screen or ticked when marking.
- **Marks** are optional, entered part by part in both modes as one joined bar of numbers (solid, a light line between
  the marks) filled from the left up to the mark (Full marks in one go), coloured by the mark; in halves (0, ½, 1,
  1½…) for a question whose scheme gives half marks (the old and Revised schemes: course.json `halves`, 2026-10-21).
  With marks, the results
  start with where marks were lost and offer similar questions; the results list each question's unit.
- The course's sheets open in a side panel the page moves over for, each page with most of its margin cut away (to what
  is printed, a sheet's pages at one size; `build.py` finds it, 2026-10-17); over a sheet the question was sat with an
  older edition of, a tinted note with an info icon says so (the user's pick, 2026-10-21, over a line with the
  question or a mark on the sheet's button). A set is shared as a link (three characters
  a question) with a QR code, the link in a box with a copy button beside it, and the device's own share sheet where it
  has one (2026-10-19). The practice record (each question's last try) is kept in the browser, each course its own.

## The paper builder (`builder.js`, `booklet.js`, `builder.css`)

The builder is hard to get right, so it was designed slowly, a section at a time (the user, 2026-10-15); the question
editor is not part of it, and there is no separate paper view: the builder has the pages, the
marking scheme, export and sharing.

- **The frame**: a course's first visit opens an empty paper (2026-10-18; no sample paper). Contents at the left with
  the marks breakdown under it; at the right the paper's name (its recent papers), whether it is saved, its summary,
  Export PDF, Share and Start a new paper, with Practise this paper and Save a copy in ⋯, then the layout settings
  (below 1280 px a panel opened from the tools; below 1024 px both sides open over the pages, which then take the
  whole width). Both sides stay in view as the page scrolls, held where they start. No heading: the title and subtitle
  are the cover's. The view tools float at the foot of the pages, centred: the Paper 1 / Paper 2 jump, one page or two
  pages across (page 1 on the left, pairs 1–2, 3–4; one by default, the user's to switch; switching fits the pages to
  the width again, 2026-10-18), zoom, the marking scheme. The pages open as wide as fits (never past the printed
  size).
- **The contents**: two lines a question (number, where it is from, marks; its topic with the unit's colour); a row
  dragged anywhere reorders its section, the rows sliding aside (on touch after a press and hold; the list scrolls
  near its edges; Alt with the arrows); the question in view on the pages marked in the list; a row's click finds and
  outlines its question; a preview of the question beside a row pointed at; a ⋯ menu over the marks on hover (on
  touch, on the picked row): choose parts, start on a new page, open, edit a copy, remove with Undo; Add on the
  Contents title (in the floating tools below 1024 px); the ⋯ on the title arranges by topic, year or marks, shuffles
  or removes all. The marks breakdown (by unit and topic, kind, routine or non-routine) as a bar and a list.
- **Working on the pages**: pointing anywhere at a question (margins too) outlines it dashed and shows a bar of its
  tools just above it, icons with words (Q and its number, choose parts, start on a new page, open, edit a copy,
  remove); clicking picks it. The space under a part shows dashed (in the builder only) and, pointed at or tapped, a
  handle on its bottom edge (dragged by half lines) and − and + buttons, its size in lines, the exam's size again and
  a new page after the part; a space dragged to nothing stays as a dashed line, to be pulled open again (so a part the
  exam gave no space can have some); page breaks set by hand show as a dashed line. Pagination: a part never parts
  from its answer space; a question that fits on a page is never split (when it no longer fits in what is left, it
  moves whole to the next page); a longer one breaks between parts; a space grows only to the foot of its page (more
  needs the question on a new page, which the full page offers).
- **The layout settings**, one list with no starting points, compact so it fits beside the pages without scrolling on
  most screens (2026-10-17: a setting with one control is a row, its name and the control at the right): time allowed
  (from the marks at the exam's pace, changeable), booklets (two or one), answer space (as in the exam or none;
  changing it, or choosing the exam's again, with spaces changed by hand asks first; keeping them changes nothing);
  then Pages: covers (Edit beside them opens the cover editor), each of the course's sheets, blank pages for booklet
  printing (each booklet made up to a multiple of 4 pages), extra answer pages; then Questions: numbering, relabelling
  parts, showing sources.
- **Adding questions and choosing parts**: Add questions (Contents' Add, or a dashed Add questions after the last page,
  2026-10-19) goes to Browse, with a bar at its top back to the paper; a new question goes at the end of its section,
  with the parts the page showed (2026-10-19: those Browse's filters or the current course left out stay out, those
  brought back with Show stay in). Parts are chosen in a window (a list): a part left out is not drawn; the parts left
  are relabelled when Relabel parts is on; a kept part that uses one left out gets its result stated before it (the
  bank's `given`, editable on the page, marked on screen); a question keeps at least one part.
- **The marking scheme**, from the floating tools: the marking instructions in place of the pages, as pages of their
  own as they will print (a header over every question, Section 1's answers in one table, a long scheme split
  between rows), showing only the parts kept, numbered and labelled as in the paper (`site/js/core/scheme.js` takes
  `num`, `keep`, `labels` and `header`). A scheme row's max mark (a slot in the data) is filled in.
- **Export**, from Export PDF: a window to tick each booklet and the marking instructions, with their page counts; a
  PDF for each by default, or one PDF; Print. No PDF is made yet.
- **Keeping and sharing**: saved when you choose (Save, Ctrl+S; "Changes not saved", "Not saved yet"); the paper's
  name opens the recent papers (opening one with changes not saved asks first), Start a new paper and All saved
  papers. Share opens a window: a paper of bank questions only goes as a link with its QR code (the whole paper in
  it: questions as share codes, parts kept, stated results, answer space, page breaks, layout, title, as base64url
  JSON; it opens a copy in the builder, not yet saved) or as a file; one with questions of the user's own only as a
  file, which carries them. Each course keeps its own papers and the one being built.

## The booklets and marking instructions as printed (`booklet.js`, `profiles.js`)

They follow the SQA's 2025 National 5 booklets (the 2027 single sitting; measured in pt from
`shared/booklet_reference/`): a question paper (cover, the course's sheets, Section 1 headed "SECTION 1 — n marks /
Attempt ALL questions", its end marker) and a question and answer booklet (cover, Section 1's instructions with the
sample question and bubble bands, the answer grid with pink rows, its blank back, a "[Turn over for SECTION 2" page so
Section 2 starts on a left-hand page, Section 2 with the MARKS column and its "DO NOT WRITE IN THIS MARGIN" margin,
"[END OF QUESTION PAPER]", additional space), each filled with "[BLANK PAGE] / DO NOT WRITE ON THIS PAGE" to whole
folded sheets (a Layout switch); the answer booklet's corner marks and grey outer edge; "page NN" in italics; "[Turn
over" (or "for next question") after the content of a right-hand page; questions placed where the SQA's are (number at
67 pt, marks at 526; a number other than the printed one keeps the printed one's right edge, 2026-10-19). Papers are fit
for a prelim, so nothing on them says practice (the user, 2026-10-17): Qualifications Scotland's wording (2026-10-19, in
place of the paper's own notice), small and centred, sits at the foot of each cover, where other pages have their
number, and above the number on each booklet's last page; there, above it, the questions of the booklet modified from
the originals (your copies), as the paper numbers them: "Section 1 Q3 and Q5, and Section 2 Q2, have been modified from
the Qualifications Scotland originals." (a section named only where each counts from 1), in place of the line under each
such question elsewhere on the site (the user, 2026-10-19). A course's layout is data (`profiles.js`, `booklet`:
booklets as page recipes, where text sits, the covers' paragraphs, the details to fill in, the instructions' words), so
other subjects bring their own.

The marking instructions follow the SQA's 2025 National 5 ones: a cover (the level's block, the line beside it, a rule,
the title, the course, "Marking Instructions" centred, and a note that the questions and instructions are SQA past
papers'), Qualifications Scotland's wording where the real ones have their copyright paragraphs (2026-10-19), "Marking
instructions for each question", Section 1's answers in one table (Question / Answer / Mark, bold numbers and marks, a
grey header), then Section 2, each question starting a page under its header row (repeated when a question carries on),
"page NN" with the cover counted, the wording (and the questions modified from the originals) above the last page's
number. Their general marking principles are not reproduced.

## The covers and the cover editor (`cover.js`, `cover.css`)

- **The covers**, drawn as the SQA's (without its logo, barcodes or "National Qualifications"): the level's block (N5
  set as the SQA's, its letters drawn together and the 5 cut by the edge; AH smaller to fit, 2026-10-19), the line
  beside it (empty until the school types its own, "e.g. Prelim examination"), the paper's title where the SQA prints
  its code, the subject and booklet's name, the date and the time (the time allowed while empty); the question paper's
  directions; the answer booklet's FOR OFFICIAL USE and Mark boxes, the details to fill in (the SQA's: centre, town,
  forename, surname, seat, date of birth, candidate number), total marks, sections and instructions. A detail's box
  starts at its width and grows with the others in its line to fill it, in proportion to their widths; the date of birth
  and the numbers keep their cells. A cover too full is squeezed to fit above its foot (796 pt, clear of the corner
  marks), a small step at a time and only as far as it must: its spacing (three steps), then its type (11 pt to 9.5,
  three steps), then its boxes' height.
- **Opening the editor**: a cover in the booklets lights up on hover with a pencil in its centre (always shown on
  touch screens; Enter opens it from the keyboard); clicking it (or Edit beside Covers under Pages) opens one window with
  both covers. Nothing in it scrolls on laptops, landscape tablets and desktops (portrait tablets may); it fills the
  screen, its head holds the title, a hint, Reset to Exam and Done (no foot, no captions; a cover too full says so in
  red over its foot), and the covers fill the space beside the list at whatever size that is (larger than printed on
  a big screen), fitted again whenever that space changes; the editor's marks on them (a detail's ×, Add a field, a
  grip) stay screen-sized.
- **In it**: the covers' words typed where they print; a detail's × takes it away; the list, in tabs beside the
  covers, one column (decided after trying columns beside, menus over each cover and editing on the covers alone):
  Details / Question paper / Answer booklet ("Cover" with one booklet), to add details (class, teacher, date,
  candidate number, a custom one: "+ Custom"), leave out the boxes or any paragraph, and add custom paragraphs ("+
  Custom text", typed on the cover, moved by a grip in its margin; one left empty goes when the window closes). The
  FOR OFFICIAL USE and Mark boxes are a tick of their own above the tabs.
- **Tabs and the cover**: each part of a cover belongs to a tab (the details' boxes to Details, a cover's paragraphs
  to its own) and only the open tab's part is worked on there: any other lights up on hover with a "Click to edit ·
  <tab>" pill over it, and a click opens its tab, the light gone (a custom paragraph clicked gets the cursor). The
  details light up as one box; a cover's paragraphs as a box over each run of them, the details among them left out
  (one box under them as printed, two if they are moved between paragraphs; the pill on the larger); each box reaches
  only half way into the space beside its neighbours. With the Answer booklet tab open, the details' block still drags
  as one of its paragraphs, grabbed anywhere. "Fill in these boxes and read what is printed below." is fixed to the
  boxes: printed right above them, moving and going with them. In the Answer booklet tab the boxes' row ("The boxes to
  fill in") has no box to tick (the boxes go with their last detail, taken away in Details); hovering it lights it and
  the details on the cover up, and its words open Details. "Data & Relationships Sheets" (named from the course's
  sheets) is the sheets' paragraph.
- **Changing words**: every row has a pencil: its words open under it in the page's type at a size to read, the
  covers following as typed: a paragraph's (Bold, Italic, Reset to the exam's; "once changed, its marks and page
  numbers no longer follow the paper" where it has any), the boxes' row's "Fill in…" line, a detail's label (and, for
  a box to write in, its min width: a slider in mm, 15 to a full line, the box still growing to fill its line), a
  custom paragraph's words; Reset shows once something is changed; Done, Enter (a label) or Escape closes it.
- **Order**: details and paragraphs are dragged into a new order, on a cover or in the list: the dragged one follows
  the pointer while the rest slide to where they would be if it were let go, on the cover and in the list at once
  (the cover tightening as it would), and Escape puts it all back. A detail turned on goes to its place in the order
  (every detail keeps one, on or off; one added to the format's goes after the one before it in `CV_FIELDS`: class,
  teacher and date after the name, candidate number last). The covers are saved with the paper.

## My library (`library.js`, `library.css`)

One page with both lists: Saved papers above as rows, My questions below as cards with their pictures; everything on
an item in its ⋯ (a click opens it: a paper in the builder, a question on its page); Select in each list (a click
ticks, shift-click a run; a bar with Select all, Download, Delete, Add to the paper for questions; Done or Esc). Your
questions are found by a search box with type tabs and unit chips; Import by a button or a file dropped anywhere on the
page; a question still lacking something important (marks, a part's marking, an answer) carries a badge on its
picture, and one whose bank question has changed since it was copied says so. A line says where your questions are
kept (this browser only; Safari clears them after 7 days without a visit), with a backup to download. Your questions
are the editor's (`docs/editor.md`), kept in the browser; the saved papers are the builder's. Each course keeps
its own.
