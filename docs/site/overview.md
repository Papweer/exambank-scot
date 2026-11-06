# The website

The website (`site/`) is a static site: one page and its scripts, the fonts, and each course's data. Visitors use it to
browse, practise and build papers from the questions, and to edit their own copies of them. It draws every question
from the dataset (`site/data/`), using the rendering core it shares with the converter. This file covers running and
building the site, its addresses, how the code fits together, how data loads, what the browser keeps, hosting and
going live, credits, taking something down, and the tests. Each page has its own section in [pages.md](pages.md). The
question editor is in [editor.md](editor.md), the rendering core in [rendering.md](rendering.md), and the data the site
reads in [../format.md](../format.md).

Contents:

- [Running it](#running-it)
- [The build](#the-build)
- [Addresses and routing](#addresses-and-routing)
- [How the code is put together](#how-the-code-is-put-together)
- [A course on the site](#a-course-on-the-site)
- [How data loads](#how-data-loads)
- [What the browser keeps](#what-the-browser-keeps)
- [Hosting](#hosting)
- [Going live](#going-live)
- [Qualifications Scotland's wording and credits](#qualifications-scotlands-wording-and-credits)
- [Taking something down](#taking-something-down)
- [Tests](#tests)
- [Stand-ins and gaps](#stand-ins-and-gaps)
- [Decisions](#decisions)

## Running it

| Command | What it does |
|---|---|
| `.venv/bin/python site/build.py` | Builds the site into `site/build/` (needs `npm install` first: MathJax, MathLive, the QR code maker). |
| `python3 site/serve.py [--port 8100] [--bind ADDR] [--dir site/build]` | Serves the build at `http://localhost:8100`. It listens on every address by default, so a tablet on the same network can open it at this computer's address. |
| `npm test` | Runs the core's tests, the site test and the fonts check ([Tests](#tests)). |
| `npm run test:editor` | Runs the whole question editor test. `ONLY=tables,details` runs some of its parts. |
| `.venv/bin/python site/publish.py [--dry-run]` | Builds the site into a temporary folder and deploys it to Cloudflare Workers ([Hosting](#hosting)). |
| `.venv/bin/python site/hide.py …` | Takes a question, its pictures or a sheet's pages off the site ([Taking something down](#taking-something-down)). |

After a change, build again and reload. Questions only change when the dataset does: that is `cli.ts export-site
--course C` ([../converter/run_and_tools.md](../converter/run_and_tools.md)), then a build.

`site/serve.py` behaves as Workers does. It serves a file where one exists, an address's own page where there is one
(`/higher-physics/home` from `higher-physics/home.html`), and the site's page at any other address (`Handler.send_head`), so a reload on `/higher-physics/practice` works, and a missing data file answers as it will
there. It sends the build's `_headers` with each answer (`headers_for`), so the Content-Security-Policy and the rest are
the same here as there, and the tests run under them. `python3 -m http.server` does neither. The server logs only failed
requests. (Restart it after this changes: a running one keeps its own code.)

## The build

`site/build.py` (`main(out)`) empties its output folder, then writes everything again from `site/data/`, `site/js/`,
`site/css/`, `site/fonts/`, `site/licences/`, `site/page.html`, `site/hidden.json` and `node_modules/`. `site/data/` is kept in git;
`site/build/` is not.

| Output (in `site/build/`) | What it is | Made by |
|---|---|---|
| `index.html` | The page, from `site/page.html`: `<base href="/">`, the start's title and description for search results and shared links (`DESCRIPTION`, as `description` and `og:description`), `app.css?v=`, `app.js?v=`, a line for a browser with JavaScript off, and the courses by level, linked. Its first script (in the head, its comments and lines taken out, each scheme's page and text colours written in from `themes.js`: `scheme_grounds`) colours the page in the scheme last chosen, or the default for how the device is set, from the first frame, and marks it `.js`, so the words for search engines are hidden where the app will draw over them (shown after 5 s if it has not started). The app's theme takes over as it starts. About 1 kB. Every address of the app without a page of its own opens it, so it names no canonical address. Written last: `tests/serve.mjs` waits for it. | `start_page` |
| `<course>/home.html`, `browse.html`, `practice.html` | The pages search engines read, each course's start page, Browse and Practice (served at `/<course>/home` and the rest, as Workers serves `x.html` at `/x`): `site/page.html` with the page's own title and description in the words people search for ("Higher Physics Question Bank – Past Paper Questions by Topic", "AH Maths …"), its canonical address and its words (the start page its topics; Browse every question by topic, linked), which the app takes over as it starts and titles the same (`pageTitle`). A question's address has no page of its own (the maintainer, 2026-10-27: files for little): it opens `index.html`, the app titling it "Higher Physics 2026 Paper 2 Question 7 – Wave-particle duality" (`titleOf`), with its own description (its title and opening words, 160 characters at most), its canonical address and,
while the question is shown, its marking scheme's words in a closed panel (`pageHead`, `schemeWords`; the maintainer's
choice, 2026-11-04: what Google reads once it has run the app). Another page reached in the app keeps the description it
was opened with and names no canonical address. A static page for each question would be some 15,500 files more, past the free plan's 20,000. | `write_pages` |
| `_headers` | Every answer's headers (`SECURITY`): a Content-Security-Policy (only the site's own scripts, and the page's first script by its hash; its inline styles and data and blob pictures allowed), `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `X-Robots-Tag: noindex` until `LAUNCHED` is true. Then caching: `app.js`, `app.css`, `fonts/*` and `data/*` kept a year as immutable (`HASHED`); everything else is checked again on each visit. | `main` |
| `robots.txt` | Every address open to search engines. Without it, the host would answer `/robots.txt` with the page. | `main` |
| `app.js` | `const SITE = {…}`, then the rendering core bundled as `CORE`, then the app's scripts in `SCRIPTS` order, all with their comments removed. | `write_app`, `bundle_core`, `without_comments` |
| `edit.js` | The question editor's scripts in `EDITOR` order, their comments removed: about a third of the scripts, which only the editor runs (`SITE.editor`). | `write_app` |
| `app.css` | The `@font-face` rules for sqa-font, sqa-scheme, sqa-code and sqa-serif (four faces each) and for the pages' fonts, then the stylesheets in `STYLES` order. | `write_app` |
| `fonts/*.woff2` | The 16 WOFF2 files of sqa-font, sqa-scheme, sqa-code and sqa-serif ([../fonts.md](../fonts.md)). | `write_app` |
| `ui-fonts/` | The pages' own fonts (`UI_FONTS`: IBM Plex Sans, Noto Sans, Red Hat Text, Literata, Comic Neue (for Comic Sans, which is Microsoft's) and IBM Plex Mono) from their `@fontsource` packages as published: Regular, Medium, SemiBold, Bold and Italic (`UI_FACES`, those the family has: the browser takes the nearest weight, or slants it), Latin and Latin Extended only (`UI_SUBSETS`), each `@font-face` on the package's `unicode-range`, and each family's licence (the SIL Open Font License), which About links to. A browser fetches a face only when text uses it. | `ui_fonts` |
| `licences/` | The licence of each library and font the site serves (`write_licences`): MathJax and its Termes font's code (Apache 2.0), MathLive, pdf-lib, @pdf-lib/fontkit and the QR code maker (MIT), the KaTeX fonts MathLive brings (SIL OFL 1.1, as their own name record says), and the Termes font's glyphs, TeX Gyre Termes Math (the GUST Font License, as their own name record says, with the LPPL 1.3c it is an instance of: `site/licences/`). About lists them. | `main` |
| `favicon.svg`, `favicon-32.png`, `apple-touch-icon.png` | The logo (`LOGO`), white on black: the tab's icon, and a phone's home-screen icon (180 px, square and opaque, since the phone rounds it). | `write_icons` |
| `data/<course>/course.<v>.json` | The course's index, taxonomy, typeset relationships, profile, sheets, supplementary sheets, and the version of each question's file (`files`) and of its search text (`search`). | `build_course` |
| `data/<course>/search.<v>.json` | Its questions' search text, each question's words. A file of its own, fetched when Browse's search is first used (`loadSearch`): three quarters of what the course's file was, which every page of the course waited for (Lighthouse, 2026-11-04). | `write_search` |
| `data/<course>/q/<id>.<v>.json` | A question in full, with its drawings: `{q, figs: {src: drawing}}`. One file a question, so a page fetches only the questions it draws. | `write_questions` |
| `data/<course>/glyphs.svg` | The course's glyph sheet: every glyph its formulas draw, once. | `build_course` (copied from the dataset) |
| `data/<course>/principles.json` | The social subjects' marking principles: a set for each course revision, its general principles and its types (docs/format.md). | `build_course` (copied from the dataset) |
| `data/<course>/res/*` | The pages of the course's sheets (`<sheet>-<n>.svg`) and of its supplementary sheets (`<paper>-supp-…`): each the PDF page's own vectors as the export writes them (a few photograph pages kept as pictures), and its text layer (`….text.json`). | `write_sheets`, `write_supps`, `copy_text` |
| `mathjax/`, `mathlive/`, `qrcode/`, `pdf-lib/` | MathJax 4 (TeX in, SVG out, the Termes font, no menu or speech) with `mathjax/glyphs.json`, MathLive with its fonts, qrcode-generator, and pdf-lib with @pdf-lib/fontkit (Download PDF). Copied from `node_modules/` (`MATHJAX`, `MATHLIVE`, `QRCODE`, `PDFLIB`). | `copy_scripts`, `write_app` |

What the build does on the way:

- **Versions.** Every file the page fetches carries a hash of its contents (`?v=`, `version()`: the first 10 hex digits of
  its SHA-256), so a browser never mixes files from two builds. `SITE.courses[].v` versions each course file;
  that versions each question file, sheet page and the glyph sheet. The course and question files are
  also named by it (`course.<v>.json`, `<id>.<v>.json`), so a tab opened before a deploy asks for a file the host no longer
  has instead of getting the new build's under the old address; it gets the page, and says the site was updated, with
  Reload (`jsonOf`). MathJax, MathLive and the QR code
  maker load their own files without `?v=`, so they are checked again on each visit.
- **The index.** Each course's index entries keep only `INDEX_KEYS`. Each entry's parts lose `space` and `commands`,
  which only the full question needs. Each entry gets `v`, the hash of its question file: a copy in someone's bank
  compares it to see whether the bank's question has changed. A question with sources (History's pieces `source:A`
  …) gets their letters, `sources`, so the panel beside it is laid out before the question loads.
- **Drawings.** An SVG drawing goes in as its text. A PNG goes in as a data URI (`drawing()`). The converter decides
  which format each figure takes.
- **Sheets.** Each sheet page is copied with its text layer, and given a crop: the box of what is printed (`ink_box`:
  MuPDF draws the page, SVG or picture alike, at a pixel a point; grey below 200) plus a 2.5 % margin. The boxes are
  kept by each page's contents in `cache/site/ink.json` (`save_inks`), since drawing every page took ten seconds a
  build. All pages of a sheet share one width, so they show at one size in Practice's panel. A supplementary
  sheet's two-page spread keeps its edge at the fold. Its printed heading is recorded as `head`, so the builder can
  print its own heading over it. A page that is a picture of more than a MiB (Geography's maps) also gets a copy
  2,048 px across, `<page>-view.jpg`, which the site shows until the page is zoomed past it (`view_copy`, kept in
  `cache/site/views/` by the picture's contents) and its pixels across as shown (`px`, read from the picture's header:
  how far it zooms); a map's record carries its printed size (`size`, pt) and `map`.
- **Hidden things.** Anything listed in `site/hidden.json` is left out or replaced ([Taking something
  down](#taking-something-down)).
- **The site's facts.** `SITE` holds `name` (`NAME`, "ExamBank Scot"), `contact` (`CONTACT`, contact@exambank.scot),
  `logo`, the `courses` (id, name, level, subject, v), the pages' `fonts` (each family with its licence's address), the
  `software` served (each library and the KaTeX fonts with its licence's name and file: `write_licences`),
  sqa-font's `metrics` (`site/fonts/metrics.json`) and the MathJax tuning (`shared/mathjax/style.json`,
  `advances.json`, the arrows of `glyphs.json`).

Pitfalls:

- `bundle_core` understands only `import { … } from "./x.js";` and `export function|const|let`. A core module must use
  those forms, and its name must be in `CORE`, in dependency order.
- `without_comments` is a small hand-written lexer. It tells a regular expression from a division by the character
  before the `/`. A new syntax it misreads breaks `app.js`, and `npm test` catches that as a page error. Comments are
  removed because some modules' notes name the papers' fonts, and the published site must not
  (`pipeline/tools/fontcheck.ts`).
- A course is built only when `site/data/courses.json` lists it and its `index.json` exists. `export-site` lists a
  course only once every question in it is classified.

## Addresses and routing

An address is `/<course>/<page>[/<arg>]`. The page's `<base href>` is the site's root, so every relative address (data,
MathJax, links) resolves against `/`.

| Address | Page |
|---|---|
| `/<course>/home` | The start page |
| `/<course>/browse` | Browse |
| `/<course>/question/<id>` | A question's own page |
| `/<course>/practice` | Practice's setup |
| `/<course>/practice/do`, `/practice/mark`, `/practice/results` | The set being done, marking a paper, the results |
| `/<course>/build` | The paper builder |
| `/<course>/library` | My library |
| `/<course>/edit/<id>` | The question editor |
| `/<course>/practice#s-…` | A shared practice set: the questions as share codes, what the parts match, and the mode |
| `/<course>/build#p-…` | A shared paper: the whole paper as base64url JSON |

A question's id is the last part of its address, for example `modern_2026_p1_q1` (`<folder>_<year>_p<part>_q<n>`). The
fragment never reaches the server. The page reads it once (`renderPractice`, `renderBuild`) and then removes it from the
address.

How it works (`app.js`):

- `start()` applies the theme, then fetches the course's file (the one the address names, else the one last chosen,
  `qb-course`) at once, beside your own questions (`bkLoad`); then it loads that course. sqa-font's four faces are
  fetched when a page first draws a question (`faces`: `need`, and `render` for the question, builder and editor
  pages), so a page with none draws at once; a face that fails stops nothing, the questions drawn in the
  browser's fallback with a toast saying so, and a failure of `start()` itself says so in the page. On a first visit, when no course was named or chosen before, no course is
  loaded (`C` stays null): the landing page at `/` holds only a Choose a subject button, with the course picker open
  over it, and the start page's foot (`landing`, `landingRoute`); the bar's pages and settings are greyed, its course
  button Choose a subject. The foot's About opens at `/about` (with a course, the course's About), Back returning to the
  landing page. The first pick loads its course at its start page, taking the landing's place in the history
  (`replaceState`), so Back does not return to it. A course whose data fails to load says so in the page, with Try again (`courseFailed`;
  on the first load, Try again reloads the page).
- `route()` reads the address (`here()`) and draws the page (`render()`). It rewrites the address in place
  (`history.replaceState`) when that differs from how the site writes it:
  - no page, or an unknown page, becomes the start page; an unknown one says so in a toast;
  - an unknown course becomes the course shown, with the page kept, and a toast says so;
  - a malformed escape is read as it is (`decoded`).

  A page that cannot draw what its address names sends elsewhere in place (`redirect`), with a toast saying why, so Back
  leaves it: an unknown question (a wrong id, one taken down, or someone's own question opened in another browser) goes
  to Browse, and in the editor to My library; Practice's `do`, `mark` or `results` with no set becomes the setup's
  address.
- An address naming another course with data (Back or Forward across a change of course) loads that course first.
- `go(page, arg)` moves to a page of the course shown (`history.pushState`, then `moved()`). Back and Forward arrive at
  `moved()` through `popstate`. `moved()` runs each page's `onRoute` hooks with the address it is going to, so a page
  can close its windows when it is left. It then closes any pop-up and any window in `#layer`, and draws the page
  again.
- `render()` first loads the questions the page needs (`pageNeeds`: the question for its page, the paper's questions
  for the builder, the question for the editor and, for a copy, the bank question it came from). Then it calls the page's render function
  (`renderHome`, `renderBrowse`, `renderQuestion`, `renderPractice`, `renderBuild`, `renderLibrary`, `renderEdit`),
  marks the current page in the bar, fits the drawn questions to their width and sets the tab's title (`pageTitle`:
  "2026 P2 Q3 · H Physics · ExamBank Scot", "Practice · H Physics · ExamBank Scot").
- Clicks are handled by delegation. An element with `data-go` goes to a page. `data-act` names an action, which the
  page's own handler takes. `data-add` adds a question to the paper. A link with `data-go` keeps its `href`, and the
  browser opens it where it is asked to: in a new tab with Ctrl or Cmd, a new window with Shift, and where its own
  `target` says (Browse's Open in new tab). A plain click stays in the tab.
- Each page keeps its state for each course (`perCourse(state, make)`). The fields `make()` returns are put aside when
  another course is chosen, and come back with it. Course-derived data is rebuilt by `onCourse` hooks.

## How the code is put together

The app is plain scripts sharing one scope, in `SCRIPTS` order, then the editor's in `EDITOR` order. A file's top
level may use only what the files before it define. The editor's are a second script, `edit.js`, which app.js loads
when the editor is first opened (`loadEditor`, `withEditor`): nothing outside it may call into it before then, and
what My library and the editor share (`dtWarnings`) is in `bank.js`. The rendering core (`site/js/core/`) is ES modules. The build bundles them into `CORE`, while the converter
and the development pages import them as they are ([rendering.md](rendering.md)).

| Script | What it holds |
|---|---|
| `ui.js` | Helpers (`$`, `esc`, `store`), the icons, buttons and tabs, toasts and dialogs. Also the drawing of questions as the site shows them: `drawQuestion`, `drawScheme`, `fillSlots`, `sheet`, `scaleBox`. And Qualifications Scotland's wording (`QS_WORDS`), the line for modified questions (`ADAPTED`) and credits (`creditsOf`). |
| `app.js` | The course (`loadCourse`, `readCourse`, `C`), loading (`loadQuestion`, `loadGlyphs`, `need`, the editor's scripts: `loadEditor`), labels (`shortLabel`, `longLabel`), the exam's sections, the practice record, sheets and thumbnails, share codes (`packIds`, `unpackIds`), routing and `start()`. |
| `zoom.js` | Looking closer: a question zoomed in place (`zmPlace`, `zmWrite`, `zmAt`), a sheet's pages zoomed together (`docAt`), the pointers, the wheel and Safari's gestures, and full screen (`setFull`, `fullBtn`) ([pages.md](pages.md#zoom-and-full-screen-zoomjs)). |
| `edmaths.js` | MathJax (and MathLive) loaded when first needed, and typesetting: `edTypeset`, and `edTypesetRuns` for a given's formula typed in the builder or the editor ([editor.md](editor.md#formulas)). |
| `profiles.js` | What a course is beyond its data: `BASE`, `FAMILIES`, `profileOf`, the cover details `CV_FIELDS`, the kinds' names. |
| `bank.js` | Your own questions and the builder's papers in IndexedDB, and bank files. |
| `nav.js` | The bar, the pop-ups (`openPop`, `placePop`), the settings menu, the course picker (`CATALOGUE`, `CP_COLUMNS`), About. |
| `themes.js` | The colour schemes, the theme menu and the site's font. |
| `browse.js` | Browse and a question's own page. Also the filters, which Practice shares, and `partsShown`. |
| `practice.js` | Practice. |
| `booklet.js` | A built paper's pages as printed, and its marking instructions. |
| `builder.js` | The paper builder. |
| `cover.js` | The covers and the cover editor. |
| `library.js` | My library. |
| `home.js` | The start page. |
| `editor.js`, `edtext.js`, `edtables.js`, `eddetails.js`, `edparts.js`, `edpage.js` | The question editor ([editor.md](editor.md)), in `edit.js`. |

The stylesheets are listed in `STYLES`: `structure.css`, `nav.css`, `themes.css`, `browse.css`, `practice.css`,
`builder.css`, `cover.css`, `library.css`, `home.css`, `editor.css`. `structure.css` holds the shared components, and at
its top the colour role of each palette entry ([pages.md](pages.md#colours-and-the-theme-menu)).

Conventions:

- Class names carry their page's prefix: `b-` Browse, `pr-` Practice, `bd-` the builder, `cv-` covers, `lb-` My
  library, `hm-` the start page, `cp-` the course picker, `th-` the theme menu, and the editor's `ed-`, `ea-` and
  `dt-`. They never reuse the names the renderer gives its parts (piece, text, run, maths, slot, rules, table, cell,
  group, figure, option, img, scheme): a page rule would restyle the questions.
- Drawn questions are in pt (1 CSS px = 1 pt). They are scaled by a transform (`scaleBox`), never by CSS `zoom`. WebKit
  (Safari, and every browser on an iPad) draws no zoomed text below its 9 px minimum, so a question drawn small would
  get text too large for its lines.
- The layout follows the app's width, not the window's. `MODES` in `nav.js` sets the bar's mode: desktop from 1024 px,
  tablet from 720 px, phone below that. The stylesheets use `@container app` queries at 1280, 1024 and 720 px (and a few
  others), with `(pointer: coarse)` for larger controls on touch screens.
- A height taken from the screen's is in `dvh`, never `vh`: Safari's bars take part of an iPad's screen and shrink or
  grow as the page scrolls, and `vh` is the height without them, so a window, a menu or a sticky panel sized by it ran
  under the bars. A least height that should not move as they do is in `svh` (the editor's desk).
- A button's arrow is on the side it goes: `btn` puts a right arrow after its word (Next ›, Start ›, Carry on ›), any
  other icon before it (‹ Previous).
- Each page's state is one object: `state` (app.js), `B` (Browse), `PR` (Practice), `BD` (the builder), `CV` (covers),
  `LB` (My library), `ED` (the editor).
- The keyboard's focus is kept: a page drawn again finds the control that had it by what it does (its id, or its
  `data-act`, `data-v`, `data-id`…) and focuses it again (`keepingFocus`, ui.js); a window or a menu takes the focus as
  it opens, keeps Tab inside it, and gives it back to what opened it as it closes (`dialog`, Browse's question window and
  All filters); a menu is named by the button that opened it. "Skip to the page", the first stop, jumps past the bar.

## A course on the site

The site knows a course through its data and its profile. `profileOf(own)` builds the profile in three layers, each
over the one below:

1. **The course's own** (`profile.json` in the dataset, written by `export-site` from `courses/<c>/course.json`):
   `family`, `series`, `share_codes`, `options` (the multiple-choice letters), `units_short`, `exam` (its sections, with
   marks and minutes, `name`/`short` for named sections, and `or` for a choice between two), `sample` (Section 1's sample
   question), `answers` (`"booklet"` when answers go in a separate answer booklet), `unlabelled` (the part labels the
   course has not: History's `["routine", "challenging"]`, Geography's and the technologies' `["routine"]`, their
   filters and fields left out, `labelled`), and `sheets`.
2. **Its family's** (`FAMILIES`: `technologies`, `computing`, `mathematics`, `geography`, `history`, `business`,
   `social`, `food_textiles`, `expressive`): the command words, the kinds' names, and the booklets as page recipes. A
   family answered in the paper by some courses and in an answer booklet by others holds the second kind as
   `bookletAnswers`, which `answers: "booklet"` picks.
3. **`BASE`**, what the SQA sciences share: their command words, the booklets after the 2025 National 5 papers,
   the covers' paragraphs, the notice, and the end markers.

From the exam's sections (`app.js`):

| Function | What it decides |
|---|---|
| `courseSections()` | The exam's sections in order. Without `exam`, it is multiple choice then written. |
| `sectioned()` | An exam of one written section (AH Physics, the Graphic Communication courses) has no type to choose anywhere. Its built papers print "Total marks" and no "SECTION 1", and its schemes have no section headings. |
| `namedSections()` | Sections with their own names (Computing Science's, Design and Manufacture's). "Section" is then the question type, named shortly on cards and in filters. |
| `calcCourse()` | Mathematics: Paper 1 without a calculator and Paper 2 with one. |
| `paperCourse()` | Two papers of the course's own naming (sections `paper1` and `paper2`): AH Statistics, a calculator in both, and Higher Environmental Science. They are called papers everywhere, never sections, and nothing tells a candidate not to use a calculator. |
| `twoPapers()` | Either of those: a built paper prints each section as a paper of its own. |
| `examSections(pick)`, `choiceSections()` | A full exam with one section of each choice (Computing Science: Database or Web). |
| `seriesOf(e)`, `halves(e)` | The series a question belongs to (from its id's folder and year), and whether its scheme gives half marks. |

Each unit takes a colour in the taxonomy's order, six in turn. A unit with no question on the course takes the grey
(`readCourse`). The course picker lists the courses on the site, 69 of them, by level and arranged by `CATALOGUE`
(see [../courses/subjects.md](../courses/subjects.md)). A course's `level` and `subject` in course.json must match
`CATALOGUE`'s names exactly, or the picker never lists it (`courseWithData`). `site/data/courses.json` lists the courses with data by level, then by subject.

Supplementary sheets (Graphic Communication's colour layouts and renders, AH Biology's passage) are page images.
`suppsOf(id)` gives a question's sheets (its index entry's `supp`); `sidesOf(id)`, its sources (`sourcesOf`) and then
its sheets, what is shown beside it. `sheetPages(s)` draws a sheet (a source: a desk `fillSource` draws it on): a page
printed turned is set upright, a spread is shown side by side, and each page links to its full-size image. A
question's search text holds its sheets' words, so Browse's search finds a word printed on a sheet.

## How data loads

| What | When | Code |
|---|---|---|
| `app.js`, `app.css`, the fonts | On the first page load: sqa-font's four faces, and the faces of the pages' font the page uses. | `page.html`, `start` |
| `data/<course>/course.json` | When the course is chosen. Each course is kept once loaded (`courses`). | `readCourse` |
| `data/<course>/q/<id>.<v>.json` | As pages need questions: a question at a time, those a page draws (a thumbnail as it comes into view). Its SVG drawings become object URLs (`figUrls`, `pointAt`). | `loadQuestion`, `need` |
| `data/<course>/glyphs.svg` | With the course's first question, or the first relationship shown (Browse's filter, a question's page, the editor). It is put in the page (`CORE.maths.useGlyphs`) before any formula is drawn, since formulas and relationships `<use>` its glyphs. | `loadGlyphs`, `relHtml` |
| `data/<course>/principles.json` | With the course's first question, so a scheme drawn has its question's principles at hand. | `loadPrinciples`, `rulesOf` |
| `data/<course>/res/*` | When a sheet is shown. The images load lazily. | `sheetPages` |
| `edit.js` | The first time the editor is opened (its page, Edit, New question). | `loadEditor` |
| `mathjax/…`, `mathlive/…` | The first time the editor opens a formula (MathJax: or a given's formula is typed). | `edmaths.js` |
| `qrcode/qrcode.js` | The first time a share window shows a QR code. | `qrInto`, `loadScript` |
| `pdf-lib/…`, the sqa fonts' TTFs (`SITE.faces`) | The first time Download PDF is pressed; a face's TTF when a page first sets text in it. | `pdfLoad`, `pdfFont` |
| The pages' other fonts (`ui-fonts/`) | When the theme menu opens: each name is shown in its own face. | `fontsHtml` |

Thumbnails (Browse's cards, My library's) are drawn when they come within 400 px of the screen (`thumbObserver`). The
last 120 used are kept (`THUMBS`, five pages of Browse's results, `keepThumb`), keyed by course, question and parts
shown, for the next render, and only the course shown's: kept without a limit, a long session held every one it had
drawn (a Physics question's drawing is about 1,100 DOM nodes; 2026-11-04's long-session check). Nothing is fetched from
another site: About says so, and the site test fails on any request that is.

## What the browser keeps

| Where | Key | What |
|---|---|---|
| IndexedDB `question-bank` | store `questions` (key `q.id`) | Your questions, each with its last 10 saved versions (`BK_VERSIONS`). Their drawings are data URLs inside them, so they stay as they are whatever happens to the bank's. |
| | store `drafts` | What the editor has not saved yet. |
| | store `papers` (key the course) | Each course's saved papers and the paper in hand ([../format.md](../format.md#what-the-browser-keeps-the-bank-format)). |
| localStorage (every key has the prefix `qb-`) | `course` | The course last shown. |
| | `starred-courses` | The starred courses, as `level|subject`. |
| | `starred` | The starred questions: `{course: [id]}`. |
| | `zoom` | The question size, a step of `ZOOMS`. |
| | `practice` | Each course's practice set: `{course: run}` (`prKeep`, [pages.md](pages.md#practice)). |
| | `record` | The practice record: `{course: {id: {got, of, at}}}`, each question's last try. |
| | `scheme` | The theme mode, the scheme chosen for light and for dark, and the font. Only what was chosen in the menu is kept, so a new default reaches everyone who has not chosen. |
| | `bdview` | The builder's one page or two pages across. |
| | `bdexam` | Whether Layout's Exam pages list is open or folded. |
| | `ed-snap`, `ed-parts`, `ed-layout`, `ed-fxtab` | The editor's own settings ([editor.md](editor.md)). |

Kept for the visit only, in memory: every page's filters and choices.

`store` (ui.js) wraps localStorage and says nothing when storage is refused. A value every tab shares (the practice
record, the starred questions and courses, the sets in hand, the theme's choices) is changed where it stands, not as
the tab last read it (`store.change`: one course's entry, one question's), and each tab hears the others' writes
(`store.watch`, the storage event), so two tabs never wipe each other's. Without IndexedDB (some private windows,
blocked site data), your questions last for the visit (`bkLoad`), and My library and the editor say so. A write that
fails says so once a visit (`bkWrite`), and a save that fails is "Not saved", its changes still to save (`edSave`).
Tabs of the site hear each other (a `BroadcastChannel`): a question or a course's papers kept in one is read again in
the others, and a save merges in the versions another tab kept (`bkSave`). Where the browser has the API, the site asks
the browser to keep its storage only from a Save button, a question's or a paper's, and on restoring a backup
(`navigator.storage.persist()`, `bkKeep`; the browser asks once): never on making a question (the maintainer,
2026-11-05). Till
then the work says Unsaved, by a red dot, and leaving the page with it asks first (the editor's and the paper builder's
`beforeunload`). Safari clears a site's storage after 7 days without a visit. On Safari,
My library says so and offers a backup (a bank file).

## Hosting

The site is hosted on Cloudflare Workers as static assets only. There is no Worker script, so every request is for a
file, and Cloudflare serves such requests free and without limit. The free plan takes up to 20,000 files per version,
each up to 25 MiB (Cloudflare's limits page). The build has about 16,750 files and 1.3 GB, a file a question, for its 69 courses
(2026-11-03: , `check_limits` its guard); the largest, a Geography map, is 8 MB. `_headers` is Workers' own
format, and takes up to 100 rules.

`site/wrangler.jsonc`:

| Field | Value | Why |
|---|---|---|
| `name` | `scot` | The Worker. It shows only in its workers.dev address, `<name>.<account's subdomain>.workers.dev`: https://scot.exambank.workers.dev (the maintainer renamed it from `exambank` and the account's subdomain from `sqa-question-bank-tools` in the dashboard, 2026-10-28, for a short address). A new name here deploys a new Worker; a rename is done in the dashboard first, then here. |
| `assets.directory` | `build` | `site/build/`, for `npx wrangler deploy` or `dev` by hand. `publish.py` passes its own folder instead. |
| `assets.not_found_handling` | `single-page-application` | The page, with a 200, at every address without a file: the app's addresses. |
| `workers_dev` | `true` | The workers.dev address serves the site as well as the domain, for networks whose filter blocks exambank.scot (the maintainer, 2026-10-28; off from the domain's switch-on until then). `npx wrangler triggers deploy -c site/wrangler.jsonc` applies a change to it or the routes without a new version. |
| `routes` | `exambank.scot`, `custom_domain: true` | The domain, its zone active in the same account. |
| `observability.logs` | `enabled`, `invocation_logs`, `persist`: `true` | Workers Logs, turned on in the dashboard by the maintainer (2026-11-03) and kept in the config so a deploy does not turn them off. |

| Command | What it does |
|---|---|
| `.venv/bin/python site/publish.py` | Builds into a temporary folder (leaving `site/build/` and any build under way there alone) and runs `npx wrangler deploy -c site/wrangler.jsonc --assets <folder>`. The new version takes over at once, never half uploaded. It publishes nothing the checks stop: site/data with changes not committed, a course the export manifest (`site/data/manifest.json`) does not record or records as made by more than one converter, and the review's gate (`node pipeline/tools/verdicts.ts --all-courses --gate --strict`: a Wrong verdict, a malformed side no holding OK verdict clears); `--unchecked` publishes past them, saying so. Where `/tmp` is held in memory (the maintainer's laptop), give it a folder on disk: `TMPDIR=~/.cache/exambank-publish`. |
| `… publish.py --dry-run` | Builds and checks, uploading nothing; what the checks found is said, and it goes on. |
| `npx wrangler login` (once) | Signs Wrangler in. Alternatively, put an API token in `CLOUDFLARE_API_TOKEN`. |
| `npx wrangler deployments list -c site/wrangler.jsonc` | Lists the versions. |
| `npx wrangler rollback -c site/wrangler.jsonc` | Goes back a version. |
| `npx wrangler dev -c site/wrangler.jsonc` | Serves `site/build/` as Workers does, `_headers` and all. |

Wrangler is pinned in `package.json`. Its local state, `site/.wrangler/`, is ignored by git.

## Going live

The steps to do by hand, in order. Nothing is deployed until step 2.

1. **Cloudflare and Wrangler.** Set up a free Cloudflare account. Then run `npx wrangler login` once, or make an API token
   from the "Edit Cloudflare Workers" template and set it as `CLOUDFLARE_API_TOKEN`.
2. **The first deploy.** Run `site/publish.py --dry-run`, then `site/publish.py`. The site is then at
   `<the Worker>.<the account's subdomain>.workers.dev` (Wrangler asks for the subdomain the first time): now
   scot.exambank.workers.dev (the Worker renamed scot and the subdomain exambank by the maintainer, 2026-10-28). Done
   2026-10-27, then at https://exambank.sqa-question-bank-tools.workers.dev, checked as below (the headers, a page's address
   reloaded, a missing data file answered with the page, versioned files kept a year and compressed, a Version URL
   answering 404). Anyone with
   the address can open it, but every answer says noindex (`LAUNCHED = False` in `site/build.py`), so search engines
   leave it out until launch (the maintainer, 2026-10-26). Version URLs are off (`preview_urls: false` in
   `wrangler.jsonc`), so an old version never keeps serving what a takedown removed; check in the dashboard, after the
   first deploy, that they are. Check the
   start page, a reload on a page's address (`/higher-physics/practice`), a paper's questions, and a formula changed in
   the editor (MathJax).
3. **The name.** ExamBank Scot at exambank.scot. It is already set: `NAME` in `site/build.py` (the bar, the start page,
   the tab) and the Worker `scot` in `site/wrangler.jsonc`.
4. **The domain.** Cloudflare's registrar does not sell `.scot`, so it is registered elsewhere (Dynadot, at one price
   every year; pay in pounds, from the currency menu at the page's foot, and take no extras).
   - At registration, give the registry's statement of intended use ("an educational site of past exam questions for
     Scottish N5, Higher and Advanced Higher students and teachers").
   - Afterwards, confirm the contact email: ICANN rules suspend a domain whose contact is not confirmed within about 15
     days.
   - Turn on two-factor login (with Dynadot's Secret Key), the domain lock, WHOIS privacy (free) and auto-renew: an
     expired `.scot` renews at the normal price for 30 days, can then only be restored, at a much higher fee, for 30
     more, and is then deleted.
   - In Cloudflare, add the domain (free plan) and put its two nameservers in place of the registrar's. Wait until
     Cloudflare shows the domain as active.
   - DNSSEC: turn it on in Cloudflare and paste its DS record into the registrar. Before moving nameservers ever again,
     take the DS record off first, or the domain stops resolving.
   - A new domain cannot move to another registrar for 60 days.
5. **The domain on the site.** Uncomment the `routes` line in `site/wrangler.jsonc`, set `workers_dev` to false, and
   publish again. Workers makes the domain's DNS record and certificate. Done 2026-10-27: exambank.scot serves the site,
   still noindex (the maintainer: not launched yet). workers.dev answered 404 until 2026-10-28, when it was turned on
   again (`workers_dev`). www.exambank.scot (an A record to
   192.0.2.1, proxied) redirects with a 301 to the same path on exambank.scot, http to https first; DNSSEC is on and
   validates (the DS record at the registry). For `www.`, add a Redirect Rule from the
   dashboard's "Redirect from WWW to root" template, with the proxied `www` record it asks for. A second domain goes in
   the same account, with a Redirect Rule sending every address to the same path on the main one.
6. **A contact address.** Done: every address at exambank.scot is forwarded to the maintainer's inbox, and `CONTACT`
   in `site/build.py` is contact@exambank.scot; the pages' foot and About show it. The foot ends "Made by Papweer",
   linked to https://github.com/Papweer (`MAKER`).
7. **Qualifications Scotland's form.** Done: the maintainer sent Qualifications Scotland's self-certification form to
   permissions@qualifications.gov.scot when the site was first published ([../courses/subjects.md](../courses/subjects.md),
   "Permission"). Qualifications Scotland asks only for the form: the site does not wait for a reply. The site already
   carries the wording and the credits (below). The fonts need no licence beyond their own ([../fonts.md](../fonts.md);
   the pages' fonts' licences ship in `ui-fonts/`, the libraries', the KaTeX fonts' and the Termes glyphs' in `licences/`, all listed in
   About).
8. **Launch.** Set `LAUNCHED = True` in `site/build.py` and publish: the noindex goes, and the build writes
   `sitemap.xml` (each course's start page, Browse, Practice and every question's page at `DOMAIN`), named in
   `robots.txt`. (`Strict-Transport-Security` is in `SECURITY` since the site moved to exambank.scot, 2026-10-27: a
   year, with its subdomains, not preloaded.)
9. **Publishing again.** Run `site/publish.py` after any change. Roll back with `npx wrangler rollback`.

## Qualifications Scotland's wording and credits

The wording is `QS_WORDS` in ui.js: "This content is an original creation of Qualifications Scotland. Qualifications
Scotland does not promote or endorse the use of any content associated with its reproduction. Copyright ©
Qualifications Scotland." It appears in these places:

- at the foot of every page that shows questions (`pageFoot` in app.js), and under Browse's results;
- at the foot of the scroll on Practice's one-screen page, in place of the page's foot, and under the question
  Practice's results open in a window;
- at the foot of each built paper's cover, and above the number on each booklet's last page (`bdEndnote`);
- on the marking instructions' cover and last page;
- in About.

Pages that show no question do not carry it (the maintainer, 2026-10-26: "the wording is required by qs but the places
I want to change it dont have questions"). The start page has its own line, the same sentences said of the site's
past-paper content (`SITE_WORDS`): "The past-paper questions and marking instructions on this website are an original
creation of Qualifications Scotland. …" Practice's setup and results, About's foot and an empty My library have none.

A question of yours copied from the bank's is marked as modified. It has a faint line in the lower corner of its sheet
and of its scheme's (`ADAPTED`, `isAdapted`). A built paper lists such questions at the end of each booklet instead
(`bdAdaptedLine`, [pages.md](pages.md#booklets-and-marking-instructions)).

The papers credit others' photographs, logos, designs and extracts on a last page, "Acknowledgement of copyright", by
question and part. The index carries each credit to its question (`pipeline/index/credits.ts`, the question's
`credits`). It leaves out the setter's general "every effort to trace the owners" note. The site shows credits as
follows:

- Wherever a question is drawn in full (Practice, Browse's preview, a question's page), the credits of the parts drawn
  are under its sheet, off the paper (`creditsOf`, `sheetInto`). Thumbnails leave them out.
- A built paper prints them on each booklet's last pages, as the papers do: by the paper's numbers, with the parts
  relabelled. A short list goes low on a blank page; a long one runs from the top over as many pages as it takes
  (`bdCreditPages`, in the recipes' `pad` step).

## Taking something down

When an owner asks, `site/hide.py` takes a question, only its pictures, or pages of a sheet (a data booklet's, a
supplementary sheet's, a map's) off the site. Publish again afterwards.

| Command | What it does |
|---|---|
| `.venv/bin/python site/hide.py COURSE ID [--why WORDS]` | Takes the question off every page. |
| `… hide.py COURSE ID --pictures [fig-1 …] [--why WORDS]` | Takes off the pictures named, or all of them when none is named. |
| `… hide.py COURSE ID --show` | Puts back the question and its pictures. |
| `… hide.py COURSE --pages [NAME …] [--why WORDS \| --show]` | Takes off (or puts back) the sheet pages named, as the build names them (`data-3`, `modern_2025-supp-3-1`: `sheet_pages`); none named lists the course's. |
| `… hide.py` | Lists what is hidden, with the date and why. |

The id is the last part of the question's address. Each command lists the question's pictures (`fig-0`, `fig-1`…: its
drawings under `site/data/<course>/q/<id>/`). The list is kept in `site/hidden.json`, `{course: {questions: {id: why},
pictures: {src: why}, pages: {name: why}}}`. The file exists only once something is hidden; commit it with the change. `site/build.py` reads
it:

- A hidden question is left out of the course's index, search and papers, as if it had never been in the data. A share
  link or a paper holding it skips it.
- A hidden picture is drawn as a dashed grey box of its size, saying "Picture removed at its owner's request"
  (`removed()`).
- A hidden sheet page is that box in its place (`copy_page`), with no text layer and no zoom copy; a supplementary sheet
  or map that only hidden questions use is left out with them. `tests/hide.test.py` builds AH
  Engineering Science with each hidden.
- The dataset is left as it is, so putting something back is one command. Copies in people's own banks stay in their
  browsers.

## Tests

| Command | What it runs |
|---|---|
| `npm test` | `tests/core.test.mjs` (the core in Node: layout against `tests/layout_golden.json`, compaction, re-breaking, formulas said, the built app's notes), then `tests/hide.test.py` (the takedown route), then `tests/site.test.mjs`, then `pipeline/tools/fontcheck.ts` (no font of the papers' named on the site). It takes about a minute and a half on the laptop. |
| `npm run test:editor` | `tests/editor.test.mjs`, the whole editor ([editor.md](editor.md)). It takes a few minutes. `ONLY=…` runs some of its sections. |
| `BROWSER=chromium npm test` | The browser tests in Chromium. Firefox is the default where Playwright has it; the run machine has only Playwright's Chromium, which the suites then take by themselves (`useChromium`, tests/serve.mjs). Both pass in either; the comparison draws in Chromium. |
| `node tests/builder-sweep.mjs [course,…]` | Every past exam of the courses named (default: all) built whole in the builder, with answer space and marking instructions. It fails on a space cut short, a grid row past its page, or anything running past a page's foot, and lists the pages opened for a single printed page taller than the builder's and what is drawn smaller even so ([pages.md](pages.md#placing-the-questions-place-in-bdbooklets)). A few minutes for every course: opt-in, not in `npm test`. |
| `node tests/page-states.mjs TAG [BASE]` | What the pages draw, kept to compare: 116 states' DOM and screenshots from seven courses, a phone, a tablet and a dark theme, in `tests/out/states/`. A change meant to alter nothing is run with the state before it as `BASE`, and every state that differs is named. About 2.5 minutes, and a run repeats exactly. |
| `.venv/bin/python tests/scheme-lines.py [course …]` | Every line a marking scheme prints against the site's text for that question (default: all courses, about 160,000 lines, some minutes). It sees what no comparison of objects can: a line simply absent, as Higher History's 53 lines of marking instructions were. A formula's letters are those it draws: a named operator's (`\sin`), `\operatorname`'s, never a kern's length. Run it after an export; it fails on lines certainly lost. |

The browser tests need a build. They serve their own copy of it (`tests/serve.mjs`): `tests/out/build-<pid>/`, its files
hard-linked to the build's, taken when no build is under way. A build run meanwhile cannot pull files from under a
test. The copy is served by `site/serve.py` on a free port.

`site.test.mjs` walks every page in a fresh browser. It fails on any failed check, page error, console error, failed
request, request to another site, or data file fetched without its `?v=`. It covers:

- the first visit (the landing page, with the picker over it and no course loaded, its levels and courses,
  Choose starred moving nothing, nothing starred or saved, then a course chosen), the foot's link to About, and About;
- Browse's filters, search and preview;
- a question's page, by its address and with Back and Forward;
- the editor, briefly;
- Practice in both modes and a shared set;
- the builder: covers, marking instructions, export and a share link;
- My library;
- courses of one section (AH Physics), of two calculator papers (AH Mathematics) and with a choice of sections (N5
  Computing Science);
- a working space inside a part, merged frames, a supplementary sheet's words in search, and credits;
- the theme menu.

## Stand-ins and gaps

What the site does not do yet, as the code stands:

- **No help pages.** The settings menu has no Help until there are some (the maintainer, 2026-10-26).

## Decisions

- **Static assets only.** No server code: every request is for a file, free and unlimited on Cloudflare Workers. Anything a visitor makes stays in their browser.
- **No compatibility code before launch.** The site is not public, so formats, addresses and storage change without
  migrations or support for old data.
- **One page, history routing.** Every address opens `index.html`, and the app draws the page. A reload or a link opens
  the same page. Shared sets and papers ride in the fragment, so they never reach the server.
- **Files versioned by content.** Every fetched file carries `?v=<hash>` and is kept a year, so a new build never
  mixes with an old one, and nothing need be fetched twice.
- **Comments stripped from published scripts.** Some code notes name the papers' fonts, and the published site names
  none of them ([../fonts.md](../fonts.md)).
- **Transforms, never CSS zoom**, for drawn questions (WebKit's 9 px floor, above).
- **The PDF is written from the print view as laid out** (the user, 2026-10-26), not rebuilt from the models: the
  booklets' covers, instructions and grid are HTML the browser lays out, so walking what Print would print gives the
  same pages by construction, and a new piece of furniture reaches the PDF without code of its own. Each glyph goes
  where the browser set it (a Range round each character), so kerning, tracking and justified spacing come with it.
  The sqa fonts are embedded whole from their TTFs (a PDF embeds TrueType, not WOFF2; pdf-lib's subsets lost glyphs).
  Figures and formulas are vector paths from the SVG the pages draw, a figure with a mask or a pattern a picture at
  `PDF_RASTER` px a point. Anything the writer cannot draw is named (`pdfOf`'s `missing`), and the site test fails on
  it. Checked against Chromium's print of eight whole exams (N5 Physics 2023, Higher Chemistry 2024, AH Mathematics
  2025, N5 GC 2017 and 2024, AH GC 2025, Higher Computing Science 2026, Higher D&M 2025): every page within 20 px at
  100 dpi but for hairlines Chromium draws and the screen does not ([../known-issues/site.md](../known-issues/site.md)). A PDF
  made in Firefox follows Firefox's layout, as its print does: its furniture's baselines sit up to 1.5 pt from
  Chromium's (82 of N5 Physics 2023's 92 pages within 20 px).
- **Qualifications Scotland's wording, not a notice of the site's own**, wherever its questions appear. Third parties'
  material stays as the papers publish it, with their credits, and comes down on request.
