# Starting the website work (brief, 2026-10-14)

The question bank's content is done for now; the next stage is the website: its design first, then building it on
the converted dataset. This is where to find what that work needs.

## Where things stand

- **The dataset.** Every distinct SQA Higher Physics past-paper question (724, 2007–2026) is converted into editable
  questions, format 1: per piece (the stem, each part, each marking row) positioned objects — text sections (runs:
  bold, italic, scripts, inline LaTeX), figures (an `img` drawing file with its text labels as text objects), tables,
  multiple-choice option groups, and slots where the builder puts the question number, part labels, marks and option
  letters. Written by `tools/export_site.py` from the converter: `site/data/courses.json` and
  `site/data/higher-physics/` — `index.json` (what Browse, Practice and the builder filter by), `search.json`,
  `families.json` (variant families), `taxonomy.json`, `q/<id>.json` (the full question with its typeset formulas,
  `maths`) and `q/<id>/` (its drawing files), `res/` (the data sheet and the relationships sheet). It is the
  converter's output as extracted: no maintainer fixes yet; what is still wrong is in `docs/known_issues.md`.
- **The rendering core** draws it, in `site/js/core/`: `fontmetrics.js`, `layout.js` (the layout model: lines are
  data, the browser never wraps; its Python twin must agree, `node tests/layout.test.mjs`), `maths.js` (formulas from
  a question's `maths` cache: no MathJax in the browser), `piece.js` (a piece's objects at print scale, in pt; from
  its left edge `x0` when something is printed left of the number edge), `scheme.js` (a question's marking rows as one
  SQA table). Every question is set in `sqa-font` (`site/fonts/sqa-font-*`, its metrics in
  `sqa-font-metrics.json`). `tools/devsite/review/questions.html` (served by `tools/serve.py`, port 8770) shows how
  questions are loaded and drawn.
- **Design rounds** (step 4): the clickable prototype is `design/lab/` (`.venv/bin/python design/lab/build.py` writes
  the page, `build/index.html`, and one file per paper with its questions and drawings, `build/data/`; not
  committed). It runs locally, no longer as a published link (the user, 2026-10-15): `python3 -m http.server 8100 -d
  design/lab/build`, then http://localhost:8100 (a tablet on the same network uses this computer's address); after a
  rebuild a reload shows the change. It draws real questions with the
  rendering core. Round 1 decided the structure (`structure.css`: top bar, pages opening with a title, tonal
  buttons, rounded corners, tinted panels on a white page, compact, segmented tabs, filled inputs, icons with
  labels; themes come later, the user wants a choice of a few). Round 2 decided the navigation bar (`nav.js`,
  `nav.css`): the logo, the course as one menu (a full-screen picker: level cards N5 / H / AH, starred courses,
  nested boxes of subjects by curriculum area and group, short subject names), the page links in two groups
  (Browse, Practice | Paper builder with its count, My library: Saved papers and My questions) as grey buttons with
  the current one solid, a theme menu and settings on the right, no search box (search is on Browse). Round 3 is
  Browse (`browse.js`, `browse.css`): the filters (the ones whose metadata does not exist yet run on sample data,
  marked so); decided: a sidebar with the main filters (unit and topic, type, kind, the grade aimed at in place of
  difficulty, marks, years; chips, and a bar with two handles for marks and years) and an All filters window with
  every one (fixed columns by group, each filter on a grey panel, the relationships typeset along the bottom), counts,
  the search above the results as cards (a list, a table and large previews on a switch) with the whole question as
  each picture (the marks and a star on its corner; no description of the question anywhere on the site), a
  question opening over the results, Add on each result and a Select mode, pages, off-course questions hidden until
  asked for, the filters in use as chips, Practise these (the results or a selection to Practice), the practice
  record as a filter and on each result; no Practise on each question; Select mode picks a question by a click
  anywhere on it, a run by shift-click or by a drag across the results (mouse or touch, as in Photos). Round 4 is
  Practice (`practice.js`, `practice.css`); decided by the user: a
  setup with a few filters (unit and topic, type, which questions: not tried, lost marks, starred; current course)
  and More filters on Browse, or the questions Browse, the paper or a shared link sent; two modes, one at a time
  (each question with only its parts that match the filters, its scheme once the whole question is done, a
  multiple-choice answer marked on the click) and as a paper (an optional timer from the marks at the exam's pace;
  marked at the end against marking instructions set out as printed, each part's mark and a way to see its
  question beside its row; multiple choice answered on screen or ticked when marking); marks are optional, entered
  part by part in both modes; with marks, the results show where marks were lost and offer similar questions; the
  data and relationships sheets beside the questions; sets shared as links; no spaced repetition; no practice list
  of its own (Practice works on what is sent to it). Its layout: the setup in two columns across the page, the modes
  as cards; one at a time with a progress bar and a narrow answer column beside the question (multiple choice as a
  column of letters) that widens when the scheme shows; marks as number buttons; a paper as one long page with a
  clock in the corner; the sheets in a side panel the page moves over for; a part's question in a window; results
  starting with where marks were lost. Round 4c: timers at exam pace, +25% or −20%; a custom number of
  multiple-choice and written marks; a QR code with each shared link; the sheet buttons in the paper's bar that stays
  in view; the progress bar a step per question, skipped ones striped; fewer explanatory lines. The practice record
  (each question's last try) is kept in the browser. Round 4d: the setup side by side and centred; marks coloured by
  the mark; a custom set by questions or by marks; the site's own steppers (no browser arrows on number boxes); how
  many parts are left beside See the results; shared links 3 characters a question. British English throughout.
  Round 4e: marks as one joined bar of numbers, filled from the left up to the mark; the progress bar dashed over a
  question with parts not marked, and never wider than the page. Round 4f: one at a time, the scheme in its own
  panel scrolling on its own with the marks in a panel under it; marking a paper, a rail of numbered dots at the left
  that follows the question being marked, and the count of parts left and See the results in a bar that stays in
  view. Round 4g: the mark bar solid with a light line between the marks; Previous and Next at the top in a bar
  that stays in view with the progress (and the arrow keys); Full marks in one go; the next question loaded ahead;
  the results list with each question's unit, a question's page leading back to where it was opened from. Practice is
  decided. Round 5 is the paper builder (`builder.js`, `builder.css`), a step at a time with the rest as tagged
  placeholders (the user, 2026-10-15: the builder is hard to get right, so slowly, one section at a time; the
  question editor is not part of it). Step 1, the frame (decided): Contents at the left, the layout settings in a
  column at the right (below 1280 px a panel opened from the tools; below 1024 px both open over the pages), the title
  and the paper's actions at the top as on every page (Add questions, a ⋯ menu with Practise this paper, Export
  PDF), the view tools floating at the foot of the pages (the Paper 1 / Paper 2 jump, one page or two pages across as
  the booklet opens, the user's to switch, one by default; zoom; the marking scheme). Step 2, the contents list
  (decided): two lines a question (number, where it is from, marks; its topic with the unit's colour); dragging a row
  anywhere reorders its section, the rows sliding aside (on touch after a press and hold; the list scrolls near its
  edges; Alt with the arrows); the question in view on the pages is marked in the list; a row's click finds and
  outlines its question; a ⋯ menu shown over the marks on hover (on touch, on the picked row): choose parts, start
  on a new page, open, edit a copy, remove with Undo (no move up or down); the ⋯ on the Contents title arranges by
  topic, year or marks, shuffles or removes all; the marks breakdown (by unit and topic, kind, grade aimed at) in its
  own panel under the list. The navigation bar no longer hides on the way down (the user, 2026-10-15, site-wide).
  Step 3, working on the pages (decided): pointing anywhere at a question (margins too) outlines it and shows a bar
  of its tools just above it (Q and its number, choose parts, start on a new page, open, edit a copy, remove);
  clicking picks it; the space under a part shows dashed (in the builder only) and, pointed at or tapped, a handle on
  its bottom edge and − and + buttons, its size in lines, the exam's size again and a new page after the part; page
  breaks set by hand show as a dashed line. Pagination: a part never parts from its answer space; a question that
  fits on a page is never split (when it no longer fits in what is left, it moves whole to the next page); a longer
  one breaks between parts; a space grows only to the foot of its page (more needs the question on a new page, which
  the full page offers). Step 4 is the layout settings: details (subtitle; time allowed from the marks at the exam's
  pace, changeable), booklets, answer space (changing it, or choosing the exam's again, with spaces changed by hand
  asks first; keeping them changes nothing), pages (covers, data sheet, relationships sheet), extra answer pages,
  numbering, relabelling parts, showing sources; decided as one list with no starting points; the booklets are
  "2 separate papers" or "One paper". Two pages across shows page 1 on the left (pairs 1–2, 3–4). A space dragged to
  nothing stays as a dashed line, to be pulled open again (so a part the exam gave no space can have some). Step 5 is
  adding questions and choosing parts: a part left out is not drawn; the parts left are relabelled when Relabel parts
  is on; a kept part that uses one left out gets its result stated before it (the bank's `given`, editable on the
  page); a question keeps at least one part; decided: Add questions goes to Browse (a bar there leads back to the
  paper), parts are chosen in a window. Round 5f (the user asked for options on everything so far, and for Add
  questions to be always in reach): where Add questions sits (the floating tools, the Contents title, under the list,
  a round button), the pages' size when opened, where the floating tools sit, a row's preview on hover, the
  breakdown's look, how a pointed-at question shows, words on its tools, page break marks, answer space in lines or
  centimetres and its snapping, the subtitle and time in the Layout column or under the title, where an added
  question goes, Browse's bar, the parts window as a list or the question drawn with ticks, stated results marked on
  screen or not. Decided: Add on the Contents title (in the floating tools below 1024 px); pages as wide as fits;
  tools at the foot, centred; a preview of the question beside a row pointed at; the breakdown as a bar and a list; a
  dashed outline on a question pointed at; its tools as icons with words; page breaks as a dashed line; answer space
  in lines, dragged by half lines; a new question at the end of its section; Browse's bar at its top; the parts
  window a list; stated results marked on screen. The builder has no heading: the paper's title and subtitle go to
  the cover editor (later; for now there are no fields for them), and the summary, Export PDF and the ⋯ menu sit
  above the layout settings in the right column. Answer space dragged to nothing: fixed (its state class had taken
  the site's `.empty` style). Step 6 is the marking scheme, toggled from the floating tools: the scheme renderer
  (`site/js/core/scheme.js`) now takes `num`, `keep`, `labels` and `header`, so a built paper's scheme shows only the
  parts kept, numbered and labelled as in the paper. Decided: in place of the pages (Marking scheme in the floating
  tools shows the marking instructions as pages of their own, as they will print), a header over every question,
  Section 1's answers in one table, a long scheme split between rows. Step 7 is export, from Export PDF in the right
  column (the prototype makes no PDF): decided as a window (tick each booklet and the marking instructions, with
  their page counts; a PDF for each by default, or one PDF; Print). Step 8, keeping and sharing the paper (decided),
  at the top of the right column: saved when you choose (Save, Ctrl+S; "Changes not saved", "Not saved yet");
  Export PDF, then Share and Start a new paper as buttons, with
  Practise this paper and Save a copy in ⋯; the paper's name opens the recent papers (opening one with changes not
  saved asks first), Start a new paper and All saved papers. Share opens a window: a paper of bank questions only goes
  as a link with its QR code (the whole paper in it: questions as Practice's three-character codes, parts kept,
  stated results, answer space, page breaks, layout, title, as base64url JSON; it opens a copy in the builder, not
  yet saved) or as a file; one with questions of the user's own only as a file, which carries them. The builder is
  decided apart from the covers (with the
  paper's title and subtitle, for the cover editor, later) and the answer grid. The paper view (today's site's
  `#/paper`, the built paper read-only) is dropped (the user, 2026-10-15): the builder has the pages, the marking
  scheme, export and sharing. Round 6 is My library (`library.js`, `library.css`), a step at a time. Step 1, its frame
  (decided): one page with both lists, Saved papers above as rows, My questions below as cards with their pictures,
  everything on an item in its ⋯ (a click opens it: a paper in the builder, a question on its page), and Select in
  each list (a click ticks, shift-click a run; a bar with Select all, Download, Delete, Add to the paper for
  questions; Done or Esc). Step 2 (decided): finding your questions by a search box with type tabs and unit chips;
  importing by a button or a file dropped anywhere on the page; a question saved without something important (no
  marking for a part, say) carries a badge on its picture. Its saved papers are the builder's; the user's questions are
  samples until the editor exists. Round 7 is colours (`themes.js`, `themes.css`): 19 light and 19 dark schemes,
  generic ones and borrowed palettes (Solarized, Catppuccin, Gruvbox, Nord, Rosé Pine, Dracula, Tokyo Night, One Dark),
  to narrow down to the site's defaults. A scheme gives a few colours (page, surface, panels, ink, the accent and its
  text, status and unit colours where it has its own) and `thRule()` works out every token from them, so all schemes
  set the same tokens. A scheme can also give any token outright (`set`). The panel colour is split by role: `--pane` (boxes of
  controls: `.panel`, the All filters window's boxes, the builder's floating columns), `--card` (things in a list:
  cards, rows, large previews, My questions, notices), `--behind` (behind a question); `--pill` is a chosen chip or
  subject; `--selection`, `--selection-ink` and `--caret` are optional. Every other scheme sets the first three to its
  panel colour and the pill to its accent. Round 7c, a test (the user found palette-only Catppuccin ugly and asked for
  the whole site redone by the Catppuccin style guide): "Catppuccin Latte / Mocha, by the guide" (`ctp-latte`,
  `ctp-mocha`, beside the originals): page Base; navigation bar and pop-ups Mantle (secondary panes); panels and cards
  Surface 0 (surface elements); behind a question Crust; text Text, Subtext 1 (Latte) / Subtext 0 (Mocha), Overlay 1
  (subtle); lines Surface 1 and Overlay 0 (inactive border); fills Overlay 2 at 12/20/30%; accent Mauve on Base; focus
  Lavender (active border); chosen chips Blue (pills); Green / Yellow / Red; selection Overlay 2 at 30%; cursor
  Rosewater. The white question sheets stay white. The user still found it ugly and asked to set the colours by hand:
  round 7d is a colour editor at the top of the Options panel (`themes.js`, "the colour editor"; styles in `proto.css`):
  every token by what it colours (backgrounds, text, lines, buttons and choices, marks, units, other; pop-ups now
  have their own `--pop`), each with a swatch, an eye that flashes where it is, a picker (Catppuccin's 26 colours by
  name in its schemes, the scheme's own colours elsewhere, any colour) and an opacity; edits are per scheme in this
  browser (`STORE-edits`), drawn as a rule over the scheme's; Copy my colours gives the list to build the scheme from.
  Worked-out tokens follow the ones they come from (`var()`), so an edit to the ink or the page carries through.
  The user's Mocha backgrounds are built in (panels, cards, behind a question and the builder's desk Mantle, the
  picker's areas Base). Then, at the user's request, many parts got a colour of their own, to be merged again once
  chosen: the CSS reads `var(--part, var(--shared))`, so an unset part keeps its shared colour (the nav bar's course
  button, links and current page; the course picker, its groups, subjects, current subject, level cards and chosen
  level; each page's panels, via `#main[data-page]`; Browse's cards, card pictures, the line under them, their badges,
  rows, large previews, table, the Adding bar; My questions' cards; what lies behind a question in each place; mode
  cards; windows, buttons, main buttons, inputs, tabs, the chosen tab, tick boxes, chosen chips, notices, toasts). The
  editor lists each under its area with "as …" while it follows its shared colour (groups fold). The user's second
  Mocha (fills Surface 0 / 1, menus Base, the picker Mantle with Mantle groups and Surface 0 subjects, Mauve for the
  current subject, chosen chips and focus, windows Mantle, toasts Surface 0 with Text) is built in (`CTP_GUIDE`, Mocha
  entries); then more parts got their own colour: chips (fill, outline, outline pointed at, text, filters in use),
  tags and their text, badges, tick boxes' outline and tick, switches (track, on, knob), sliders (rail, range), answer
  letters' outline and choice, Practice's progress steps and mark buttons' outline, the star, the picked outline, the
  line under the bar, pop-ups' edge (103 parts; a part may follow nothing, "clear", or a fixed colour). Every scheme meets WCAG AA: body text 4.5:1 or more (7:1 for all but Rosé Pine Dawn, Solarized
  dark and One Dark), secondary text 4.5:1 on the panels, faint text 3:1, buttons 4.5:1 (the secondary and faint greys
  are mixed to reach those; four borrowed accents moved a shade). The site shows the light scheme chosen or the dark
  one, as the theme menu says (Light, Dark, Match this device); the Colours page draws every scheme as a small piece
  of the site, to star, try (Use as light / dark) and copy the starred. Round 7b (decided): a question card
  (Browse, My questions) is the panel colour behind the question and below it, with a line under the picture; behind a
  question everywhere else (the `.desk`: its window and page, Practice and its marking, the large previews, the sheets
  panel, the builder's row preview; not the builder's pages) is the panel colour too; Practice's mode cards and the
  course picker's level cards (alike, at the user's request) sit on the surface without an outline, the chosen one in
  solid accent; the navigation bar and every pop-up (`.pop`: the course picker, every menu; windows unchanged) share
  `--bar`, a little below the surface: the panel colour in light schemes, the page with 20% black in dark ones (as
  Catppuccin Mocha's own bar), the course picker's area boxes half-way between the surface and the panel colour. What the designs need from the bank's metadata is in
  `docs/metadata_needed.md`. The pages not yet designed are placeholders.
- **No variants** (the user, 2026-10-14): the site has no families of near-identical questions (no grouping, versions
  filter or "other versions"); `families.json` and the index's `family` can go from the export when the site is built.
- **Page classes never reuse the renderer's names** (piece, text, run, maths, slot, rules, table, cell, group, figure,
  option, img, scheme): a page rule would restyle the questions (a `.option` rule once broke every multiple-choice
  option). A page's own classes, state classes too, carry its prefix (`bd-`, `pr-`, `b-`) so they never meet a
  site-wide one (an `empty` state class on an answer space once took the site's `.empty` empty-state style).
- **The current site** (`site/index.html`, `site/js/*.js`, `site/style.css`) still runs on the old page crops
  (`site/data/questions.json`, `site/img/`, the crop fonts `site/fonts/f_*`, `fonts.css`). It is to be replaced: the
  user dislikes much of it, the paper builder above all. Nothing is kept for compatibility (the site is not public):
  no migration of saved papers or browser storage; the crop files and old code are deleted once the new site draws
  the dataset.

## Read first

- `docs/editor_plan.md`: "Decisions" (the rules every view must keep: questions look as printed, an edit changes
  nothing else), "Data format (format 1)", "Renderer and PDF", "Site data migration" (the data layout, loading,
  IndexedDB, `paper.json` version 3, URLs with the course), "Editor" (the UX approach and the editor's plan), "Order
  of work" (now at step 4, design).
- `docs/paper_builder_design.md`: what today's builder does and why; generated papers follow the 2025 N5
  single-sitting booklet (`shared/booklet_reference/`).
- `README.md`, "Website": today's features (Browse, Practice, the paper builder, the paper view, PDF export); the
  paper view is dropped from the new site.
- `courses/higher-physics/taxonomy.md`: the classification behind the filters.

## How the user wants it done

- **Design before building, in rounds.** Study how comparable tools handle the job, then show 2–3 concepts per round
  as clickable HTML prototypes in the lab, run locally (a tablet reaches it over the network); the user picks, and the
  next round builds on the picks. Order: a style for the whole site first; then the pages being redone (Browse,
  Practice, the builder, My library with My questions); then the editor's rounds. Touch support from the first
  concept. Never build or restyle a page without an agreed concept.
- Prototypes draw real questions from the dataset with the rendering core, so they look as the site will.
- Commit finished work without asking and report it; stop at
  review points and real decisions. Never start a paid model run without explicit permission and a token estimate.
- The site will carry other courses later: data paths and URLs carry the course (`site/data/courses.json`).
- Re-export after converter changes: `python tools/convert.py --all --stage all`, then `python tools/export_site.py`.
