# The website

The website (`site/`) is a static site: one page and its scripts, the fonts, and each course's data. Visitors browse,
practise and build papers from the questions, and edit their own copies. It draws every question from the dataset
(`site/data/`) with the rendering core it shares with the converter. Pages: [pages.md](pages.md). Editor:
[editor.md](editor.md). Core: [rendering.md](rendering.md). Data: [../format.md](../format.md).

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
| `.venv/bin/python site/build.py` | Builds into `site/build/` (needs `npm install`) |
| `python3 site/serve.py [--port 8100] [--bind ADDR] [--dir site/build]` | Serves the build; listens on every address by default, so a tablet can reach it |
| `npm test` | Every test ([below](#tests)) |
| `.venv/bin/python site/publish.py [--dry-run]` | Builds into a temporary folder and deploys ([Hosting](#hosting)) |
| `.venv/bin/python site/hide.py …` | Takes something off the site ([below](#taking-something-down)) |

Questions change only when the dataset does: `cli.ts export-site --course C`, then a build.

`site/serve.py` behaves as Workers does: the build's `_redirects` (`redirect_for`), an address's own page (`x.html`, even
beside a folder `x/`), a file where one exists, else the site's page (`Handler.send_head`), and it sends the build's
`_headers` (`headers_for`), so tests run under the same policy. `python3
-m http.server` does neither. Restart it after changing it.

## The build

`site/build.py` empties its output folder and writes everything from `site/data/`, `js/`, `css/`, `fonts/`, `licences/`,
`page.html`, `hidden.json` and `node_modules/`. `site/data/` is in git; `site/build/` is not.

| Output | What it is | Made by |
|---|---|---|
| `index.html` | The page: `<base href="/">`, title and description, its canonical address `/` (so an address that is no page, such as one a search engine guessed from a question's text, counts as the start page's copy; the app keeps it only at `/`), its card (`og:image`), the site's `WebSite` and `Organization` (JSON-LD), `app.<v>.css`, `app.<v>.js`, a no-JavaScript line, the start page's heading, line and figures (`ROOT_HEADING`, `ROOT_TEXT`), the courses linked. Its first script colours the page in the chosen scheme from the first frame (`scheme_grounds`) and hides the search words the app will draw over; its second preloads the course's file. Both are allowed by their hashes (`page_template`). Written last: the tests' `serve.mjs` waits for it | `start_page` |
| `<course>.html`, `<course>/browse.html`, `<course>/practice.html` | The pages search engines read, each with its title, description, canonical address, the course's card, words and breadcrumbs (`crumbs`: a `BreadcrumbList` from Home, `ld-crumbs`) | `write_pages` |
| `<course>/question/<id>.html` | A question's page, which is also its data file: the title, description, canonical address and breadcrumbs the app gives it (`titleOf`, `pageTitle`, `pageHead`; `question_name`, `words_of` and `powers` are the same in Python), its words and its scheme's, and `{q, figs, glyphs}` in a `q-data` block (`data-v`, its version: of the data alone). It loads `app.js`, `app.css` and `<course>/course.json` by their fixed names, and names its card without `?v=`, so it changes only when its question, the questions before and after it in the papers (it links them), its course's names or the colour schemes do: a deploy uploads only those pages | `question_page`, `write_questions`, `glyphs_of` |
| `_headers` | `SECURITY`: a Content-Security-Policy, `nosniff`, `Referrer-Policy`, `Strict-Transport-Security`, `X-Robots-Tag: noindex` until `LAUNCHED`, always on the app's own addresses (`APP_ONLY`) and the workers.dev copy (`WORKERS_HOST`). `HASHED` files kept a year; others checked each visit | `write_headers` |
| `_redirects` | The addresses moved since the launch, sent on for good (`REDIRECTS`): `/<course>/home` to `/<course>` | `write_headers` |
| `robots.txt` | Every address open, and the sitemap. The app's own (`APP_ONLY`: the builder, My library, the editor, Practice's set, marking and results, About) are kept out of search results by `X-Robots-Tag: noindex` in `_headers`, not by robots.txt: a search engine must crawl a page to read its noindex, and a blocked page it already found stays in its results | `write_headers` |
| `sitemap.xml`, `sitemaps/<course>.xml`, `sitemaps/start.xml` | An index of a sitemap per course: its pages and every question, each dated by the last commit changing the question's files (`question_dates`) | `write_sitemap` |
| `app.<v>.js`, `app.js` | `SITE`, the core bundled as `CORE`, the scripts in `SCRIPTS` order, comments removed. The same file twice: `app.js`, checked each visit, for question pages | `write_app`, `bundle_core`, `minified` |
| `build.<v>.js`, `.css`; `edit.<v>.js`, `.css` | The builder's scripts in `BUILDER` order and the editor's in `EDITOR` order, each with its stylesheets (`builder.css` and `cover.css`; `editor.css`): `PARTS`, `SITE.parts` | `write_app` |
| `app.<v>.css`, `app.css` | `@font-face` rules, then `STYLES`; twice, as `app.js` | `write_app` |
| `fonts/*.woff2` | sqa-font, sqa-scheme, sqa-code and sqa-serif ([../fonts.md](../fonts.md)), each face two files on their `unicode-range`: `FONT_CORE`'s characters (Latin, punctuation, the two-width signs and the commonest others) and `-more`, the rest, fetched only for text that draws one. No kerning pair may span the two (the build stops) | `paper_fonts`, `font_part` |
| `ui-fonts/` | The pages' fonts (`UI_FONTS`) from `@fontsource`, `UI_FACES`, `UI_SUBSETS`, with licences | `ui_fonts` |
| `licences/` | Each library's and font's licence (`write_licences`), listed in About | `main` |
| `favicon.svg`, `favicon-32.png`, `apple-touch-icon.png`, `logo-512.png` | The logo; `logo-512.png` is the start page's `Organization` logo | `write_icons` |
| `og/<course>.png`, `og/start.png` | The cards a shared link shows (1200×630): the course's name, its questions, topics and years, a stack of papers: the course's for its pages and its questions', the start's for every address without a page (link previews run no script). Drawn as SVG with IBM Plex Sans as outlines (`CardFace`), `CARD_TEXT` and `CARD_PAPER` their sizes; a name too long for two lines stops the build | `write_cards` |
| `data/<course>/course.<v>.json` | Index, taxonomy, relationships, profile, sheets, and each question's and the search file's version | `build_course` |
| `<course>/course.json` | The same by a fixed name, checked each visit (`data/*` is kept a year): what a question page preloads | `build_course` |
| `data/<course>/search.<v>.json` | Search text, fetched on first search (`loadSearch`) | `write_search` |
| `data/<course>/glyphs.<v>.json` | The glyphs the relationships draw, of the dataset's sheet: `{id: path}` | `build_course`, `glyphs_of` |
| `data/<course>/principles.json` | Copied from the dataset | `build_course` |
| `data/<course>/res/*` | Sheet and supplementary pages, with text layers | `write_sheets`, `write_supps`, `copy_text` |
| `mathjax/`, `mathlive/`, `qrcode/`, `pdf-lib/` | From `node_modules/` | `copy_scripts`, `write_app` |

On the way:

- **Versions.** Every fetched file carries a hash (`?v=`, `version()`). Course files, `app.<v>.js` and the parts'
  (`build.<v>.js`, `edit.<v>.css`…) are named by it, so a tab from before a deploy asks for a file the host lacks and
  gets the page (`replaced`, `siteUpdated`). A question is fetched by its page with `?v=` and `cache: "force-cache"`,
  so a browser that has that version never asks again; a page of another version, or the start page (the question
  taken down), is asked once more without the cache, then is the site updated (`questionData`, `dataOf`). Where a navigation asked for it (`arriving`: the address it goes to, until a key, click or wheel on
  the page) and nothing is unsaved (`unsavedChecks`), that address loads anew in the new version; otherwise a toast
  says the site was updated, with Reload. It reloads at most once a minute (`qb-reloaded` in sessionStorage), so a
  build missing a file cannot loop. MathJax, MathLive and the QR maker load without `?v=`.
- **The index.** Entries keep `INDEX_KEYS`, and get `v`, the question's hash (a copy compares it), and `sources`.
- **Drawings.** An SVG as text; a PNG as a data URI (`drawing()`).
- **Sheets.** Each page gets a crop: its ink box plus 2.5 % (`ink_box`, cached in `cache/site/ink.json`). All pages of a
  sheet share one width. A spread keeps its edge at the fold. A printed heading is `head`. A picture over a MiB gets a
  2,048 px view (`view_copy`), and `px`; a map `size` and `map`.
- **Hidden things** are left out or replaced.
- **`SITE`** holds `name` (`NAME`), `contact` (`CONTACT`), `logo`, `courses` (each with its questions and years, the
  site's start page's figures), `start` (that page's words, `ROOT_HEADING` and `ROOT_TEXT`), `fonts`, `software`,
  sqa-font's `metrics` and the MathJax tuning.

Pitfalls:

- `bundle_core` understands only `import { … } from "./x.js";` and `export function|const|let`. A module's name must be
  in `CORE`, in dependency order.
- esbuild's minifying (`minified`) takes out every comment, the page's inline scripts' too. Comments go because some
  name the papers' fonts (`fontcheck.ts`).
- A course is built only when `courses.json` lists it and its `index.json` exists.

## Addresses and routing

`/<course>/<page>[/<arg>]`, with `<base href>` at the root.

| Address | Page |
|---|---|
| `/` | The site's start page, the course picker as the page |
| `/<course>` | The course's start page (`/<course>/home` sent on there) |
| `/<course>/browse` | Browse |
| `/<course>/browse?topic=<id>,…&marks=4-8&q=…` | Browse, those choices made ([pages.md](pages.md#browse)) |
| `/<course>/question/<id>` | A question's page |
| `/<course>/practice` | Practice's setup |
| `/<course>/practice/do`, `/practice/mark`, `/practice/results` | The set, marking, results |
| `/<course>/practice/past-<id>` | A past set's results (`<id>`: its start time in base 36) |
| `/<course>/build` | The builder |
| `/<course>/library` | My library |
| `/<course>/edit/<id>` | The editor |
| `/<course>/practice#s-…` | A shared set |
| `/<course>/build#p-…` | A shared paper |

An id is `<folder>_<year>_p<part>_q<n>`. The fragment is read once and removed.

`app.js`:

- `start()` applies the theme and fetches the course (named, else `qb-course`) beside your questions (`bkLoad`).
  The faces a question's page draws load when a page first draws it, and it waits for them (`need`, `faces`): its index
  entry's `faces` (`build.py faces_of`: family and style, with the characters it draws from a face's second file;
  yours read off them, `bkFaces`, with every character they draw), sqa-font's Regular always. A scheme's faces load as it shows. A failed face stops
  nothing. A first visit loads
  no course. `/` is the site's start page (`rootRoute`), with the course last shown, if any, in the bar; with no course
  yet, `/about` is About from its foot. A course failing to load says so with Try again (`courseFailed`).
- `route()` reads the address (`here()`) and draws (`render()`), rewriting it in place where it differs: an unknown page
  becomes the start page, an unknown course the one shown. A page that cannot draw what its address names redirects in
  place with a toast (`redirect`): an unknown question to Browse, in the editor to My library; Practice's `do`, `mark`
  or `results` with no set to the setup.
- An address naming another course loads it first.
- `go(page, arg, search)` pushes state and calls `moved()`, as does `popstate`. `moved()` runs `onRoute` hooks, closes pop-ups
  and `#layer` windows, and redraws.
- `render()` loads what the page needs (`pageNeeds`), calls its render function, marks the bar, fits questions and sets
  the title (`pageTitle`).
- Clicks are delegated: `data-go`, `data-act`, `data-add`. A `data-go` link keeps its `href`, so Ctrl-click opens a tab; its
  query goes with it.
- Each page keeps state per course (`perCourse`); course-derived data is rebuilt by `onCourse` hooks.

## How the code is put together

Plain scripts in one scope, in `SCRIPTS` order, then `BUILDER` and `EDITOR` as they load. A file's top level may use
only what comes before. Two parts load when their page first opens (`PARTS`, `loadPart`; `render` fetches a page's part
beside its questions): `build.js`, the builder, and `edit.js`, the editor (`loadEditor`, `withEditor`). Nothing may call
into a part before it loads: what other pages share with the builder (the paper in hand, saved papers, paper files) is in
`paper.js`, and what My library shares with the editor is in `bank.js`. The core (`site/js/core/`) is ES modules,
bundled as `CORE`.

| Script | What it holds |
|---|---|
| `ui.js` | Helpers, icons, buttons, toasts and dialogs; `drawQuestion`, `drawScheme`, `fillSlots`, `sheet`, `scaleBox`; `QS_WORDS`, `ADAPTED`, `creditsOf` |
| `app.js` | The course, loading, labels, sections, the practice record, sheets, thumbnails, share codes, routing |
| `zoom.js` | [Zoom and full screen](pages.md#zoom-and-full-screen-zoomjs) |
| `edmaths.js` | MathJax and MathLive; typesetting |
| `profiles.js` | `BASE`, `FAMILIES`, `profileOf`, `CV_FIELDS`, kinds' names |
| `bank.js` | Your questions and papers in IndexedDB; bank files |
| `nav.js` | The bar, pop-ups, settings, picker |
| `themes.js` | Schemes, theme menu, font |
| `browse.js` | Browse, a question's page, the filters, `partsShown` |
| `practice.js`, `library.js`, `home.js` | Their pages |
| `paper.js` | The paper in hand (`BD`, `CV`, `state.basket`), Add to paper, each course's saved papers kept, paper files; a question's lines about its paper's pages (`noMoreLines`) |
| `booklet.js`, `builder.js`, `pdf.js`, `cover.js` (`build.js`) | The builder's pages as printed, its page, Download PDF, the covers |
| `editor.js`, `edtext.js`, `edtables.js`, `eddetails.js`, `edparts.js`, `edspace.js`, `edpage.js` (`edit.js`) | The editor |

Stylesheets are in `STYLES`, a part's in `PARTS` (a rule another page draws with stays in `STYLES`: the ruling of an answer space is in `structure.css`); `structure.css` holds shared components and each palette entry's role.

Conventions:

- Class names carry their page's prefix (`b-`, `pr-`, `bd-`, `cv-`, `lb-`, `hm-`, `cp-`, `th-`, `ed-`, `ea-`, `dt-`),
  never the renderer's names (piece, text, run, maths, slot, rules, table, cell, group, figure, option, img, scheme).
- Drawn questions are in pt (1 CSS px = 1 pt), scaled by a transform (`scaleBox`), never CSS `zoom`: WebKit draws no
  zoomed text below 9 px.
- The layout follows the app's width: `MODES` and `@container app` at 1280, 1024 and 720 px, with `(pointer: coarse)`.
- A height from the screen's is in `dvh`, never `vh` (Safari's bars); a fixed least height in `svh`.
- A button's arrow is on the side it goes.
- Each page's state is one object: `state`, `B`, `PR`, `BD`, `CV`, `LB`, `ED`.
- Focus is kept: a redrawn page finds its control again (`keepingFocus`); a window takes focus, keeps Tab inside and
  gives it back. "Skip to the page" is the first stop.

## A course on the site

`profileOf(own)` builds the profile in three layers:

1. **The course's own** (`profile.json`): `family`, `series`, `share_codes`, `options`, `units_short`, `exam`, `sample`,
   `answers`, `unlabelled`, `sheets`.
2. **Its family's** (`FAMILIES`): command words, kinds' names, booklets, and the sections its schemes print under a
   part's marking (`sections`, the mathematics courses': [editor.md](editor.md#tables-and-options)). `bookletAnswers` is picked by `answers:
   "booklet"`.
3. **`BASE`**: the sciences' command words, booklets, covers, notice, end markers.

| Function | What it decides |
|---|---|
| `courseSections()` | The exam's sections; without `exam`, multiple choice then written |
| `sectioned()` | One written section: no type to choose, "Total marks" and no "SECTION 1" |
| `namedSections()` | Sections with their own names |
| `calcCourse()` | Paper 1 without a calculator, Paper 2 with |
| `paperCourse()` | Two papers of the course's naming (`paper1`, `paper2`) |
| `twoPapers()` | Either: a built paper prints each section as a paper |
| `examSections(pick)`, `choiceSections()` | A full exam with one of each choice |
| `seriesOf(e)`, `halves(e)` | A question's series; half marks |

Each unit takes a colour in order, a unit with no question the grey (`readCourse`). `level` and `subject` must match
`CATALOGUE`, or the picker never lists it.

Supplementary sheets: `suppsOf(id)`; `sidesOf(id)` gives sources then sheets. `sheetPages(s)` draws one: turned pages
upright, spreads side by side.

## How data loads

| What | When | Code |
|---|---|---|
| `app.js`, `app.css`, fonts | First load | `page.html`, `start` |
| `course.json` | When chosen; kept. On a first load beside `app.js`: `page.html`'s second script preloads the address's course, or on `/` the last chosen (build.py writes each course's version into it); a question's page links `<course>/course.json` | `readCourse` |
| `<course>/question/<id>?v=` | As pages need; the page opened at a question reads its own block. SVGs become object URLs (`figUrls`, `pointAt`), its glyphs go in the page (`addGlyphs`) | `loadQuestion`, `questionData`, `need` |
| `glyphs.<v>.json` | The first relationship drawn (Browse's filters, a question's Formulas) | `loadGlyphs`, `relHtml`, `addGlyphs` |
| `principles.json` | With the first question | `loadPrinciples`, `rulesOf` |
| `res/*` | When a sheet is shown | `sheetPages` |
| `build.js` and `.css`, `edit.js` and `.css` | The builder, the editor first opened; its page drawn once both are in | `loadPart`, `loadScript`, `loadStyle` |
| `mathjax/…`, `mathlive/…` | The first formula opened | `edmaths.js` |
| `qrcode/qrcode.js` | The first QR code | `qrInto`, `loadScript` |
| `pdf-lib/…`, the sqa TTFs (`SITE.faces`) | Download PDF | `pdfLoad`, `pdfFont` |
| `ui-fonts/` | When the theme menu opens | `fontsHtml` |

Thumbnails draw within 400 px of the screen (`thumbObserver`); the last 120 are kept (`THUMBS`, `keepThumb`). Nothing is
fetched from another site, and the tests fail if so.

## What the browser keeps

| Where | Key | What |
|---|---|---|
| IndexedDB `question-bank` | store `questions` | Your questions, each with its last 10 versions; drawings as data URLs |
| | store `drafts` | Unsaved editor work |
| | store `papers` | Each course's saved papers and paper in hand ([../format.md](../format.md#what-the-browser-keeps-the-bank-format)) |
| IndexedDB `practice-sets` | store `sets` | Each course's past sets, the newest 200 ([../format.md](../format.md#what-the-browser-keeps-the-bank-format)) |
| localStorage (prefix `qb-`) | `course` | The course last shown |
| | `starred-courses`, `starred` | Stars |
| | `zoom` | Question size |
| | `practice` | Each course's set (`prKeep`) |
| | `record` | Each question's last try |
| | `period` | The period whose sets Your practice counts |
| | `scheme` | Theme mode, schemes, font |
| | `bdview`, `bdexam` | The builder's view; Exam pages open or folded |
| | `ed-*` | The editor's settings |
| | `left` | Drafts and papers kept as a page was left, till IndexedDB has them (`bkLeave`) |
| sessionStorage | `qb-reloaded` | When the tab last loaded itself anew after a deploy ([The build](#the-build)) |

Filters are kept for the visit, in memory, the same for Browse and Practice.

`store` says nothing when storage is refused. A shared value is changed where it stands (`store.change`), and tabs hear
each other (`store.watch`), so two never wipe each other's. Without IndexedDB your questions last the visit and the
pages say so. A failed write says so once (`bkWrite`). A write begun as the page is left (`pagehide`) never ends, in
Firefox or Chromium, so what is kept then also goes to `localStorage` (`qb-left`, written at once) and into IndexedDB at
the next start; a later write of the same record, from any tab, takes its place (`bkLeave`). Tabs also share a `BroadcastChannel`, and a save merges another
tab's versions. The site asks to keep storage only from a Save or a restored backup (`navigator.storage.persist()`,
`bkKeep`). Unsaved work says so by a red dot, and leaving asks first. Safari clears storage after 7 days away; My
library says so and offers a backup.

## Hosting

Cloudflare Workers, static assets only: no Worker script, so every request is a file, free and unlimited. The free plan
takes 20,000 files per version, each up to 25 MiB (`check_limits` guards). `_headers` takes up to 100 rules.

`site/wrangler.jsonc`:

| Field | Value | Why |
|---|---|---|
| `name` | `scot` | The Worker, shown in its address https://scot.exambank.workers.dev. A rename is done in the dashboard first |
| `assets.directory` | `build` | For `wrangler deploy` or `dev` by hand; `publish.py` passes its own |
| `assets.not_found_handling` | `single-page-application` | The page, with a 200, at every address without a file |
| `workers_dev` | `true` | Also serves on workers.dev, for networks blocking exambank.scot |
| `preview_urls` | `false` | So an old version never serves what a takedown removed |
| `routes` | `exambank.scot`, `custom_domain: true` | The domain |
| `observability.logs` | enabled | Kept so a deploy does not turn them off |

| Command | What it does |
|---|---|
| `.venv/bin/python site/publish.py` | Builds apart and runs `npx wrangler deploy -c site/wrangler.jsonc --assets <folder>`. It stops on uncommitted `site/data`, a course the manifest does not record or records as mixed, and the review's gate (`verdicts.ts --all-courses --gate --strict`); `--unchecked` goes past them. Where `/tmp` is in memory: `TMPDIR=~/.cache/exambank-publish` |
| `… publish.py --dry-run` | Builds and checks, uploading nothing |
| `npx wrangler login` (once) | Or an API token in `CLOUDFLARE_API_TOKEN` |
| `npx wrangler deployments list -c site/wrangler.jsonc` | The versions |
| `npx wrangler rollback -c site/wrangler.jsonc` | Back a version |
| `npx wrangler dev -c site/wrangler.jsonc` | Serves `site/build/` as Workers does |
| `npx wrangler triggers deploy -c site/wrangler.jsonc` | Applies `workers_dev` or routes without a new version |

Wrangler is pinned in `package.json`; `site/.wrangler/` is ignored.

## Going live

Launched 2026-11-13 (`LAUNCHED = True` in `site/build.py`): no noindex, and the build writes `sitemap.xml` (an index of a
sitemap per course, each course's pages and every question at `DOMAIN`), named in `robots.txt`. `site/publish.py` after
any change; a question taken down leaves the sitemap with it. Google Search Console has the sitemap index (`sitemap.xml`),
and reads the courses' sitemaps from it.

The domain, should it ever move:

- `.scot` is registered at Dynadot, as Cloudflare's registrar does not sell it, with two-factor login, domain lock,
  WHOIS privacy and auto-renew. An expired `.scot` renews normally for 30 days, is then restorable at a high fee for 30,
  then deleted. A new domain cannot move for 60 days.
- Cloudflare holds the zone on its free plan. DNSSEC is on: before moving nameservers, take the DS record off first, or
  the domain stops resolving.
- `www.exambank.scot` (a proxied A record to 192.0.2.1) redirects with a 301 by the dashboard's "Redirect from WWW to
  root" template. A second domain goes in the same account with a Redirect Rule.
- Every address at the domain forwards to one inbox; `CONTACT` is contact@exambank.scot. The foot ends with `MAKER`.

## Qualifications Scotland's wording and credits

The wording is `QS_WORDS` in ui.js. It appears:

- at the foot of every page showing questions (`pageFoot`), and under Browse's results;
- at the foot of Practice's one-screen scroll, and under the question its results open;
- at the foot of each built paper's cover, and above the number on each booklet's last page (`bdEndnote`);
- on the marking instructions' cover and last page;
- in About.

Pages showing no question do not carry it. The start page has its own line (`SITE_WORDS`).

A copy is marked as modified (`ADAPTED`, `isAdapted`); a built paper lists them instead (`bdAdaptedLine`).

Credits: the index carries each to its question (`pipeline/index/credits.ts`), leaving out the setter's note. Wherever a
question is drawn in full, the credits of parts drawn are under its sheet (`creditsOf`, `sheetInto`): a line for each
part or sheet they name, named once, its credits running on after it (`creditsHtml`). Thumbnails leave them out. A built paper prints them on each booklet's last pages (`bdCreditPages`).

## Taking something down

When an owner asks, `site/hide.py` takes things off; publish afterwards.

| Command | What it does |
|---|---|
| `.venv/bin/python site/hide.py COURSE ID [--why WORDS]` | The question, off every page |
| `… hide.py COURSE ID --pictures [fig-1 …] [--why WORDS]` | The pictures named, or all |
| `… hide.py COURSE ID --show` | Puts them back |
| `… hide.py COURSE --pages [NAME …] [--why WORDS \| --show]` | Sheet pages (`sheet_pages`); none named lists them |
| `… hide.py` | Lists what is hidden |

The list is `site/hidden.json`, `{course: {questions: {id: why}, pictures: {src: why}, pages: {name: why}}}`, existing
only once something is hidden; commit it. `build.py` reads it:

- A hidden question is left out of index, search and papers; a link or paper holding it skips it.
- A hidden picture is a dashed grey box, "Picture removed at its owner's request" (`removed()`).
- A hidden sheet page is that box (`copy_page`), no text layer or zoom copy; a sheet only hidden questions use goes with
  them.
- The dataset is untouched, so putting back is one command. Copies in people's banks stay there.

## Tests

| Command | What it runs |
|---|---|
| `npm test` | `tests/run.mjs`: every `tests/*.test.mjs` |
| `node tests/run.mjs [WORD…]` | A word naming a file (`builder`, `pages`…) runs that file, any other the tests whose names hold it |
| `BROWSER=chromium npm test` | In Chromium; Firefox by default where Playwright has it |
| `JOBS=2 node tests/run.mjs` | Two tests at a time; by default a quarter of the cores, at most four, and no more than the free memory holds at 1.5 GB each (`GB_PER_JOB`) |
| `node tests/page-states.mjs TAG [BASE]` | 116 states' DOM and screenshots, in `tests/out/states/`; with `BASE`, every state that differs is named |

Every test file runs in one process (`tests/run.mjs`, node's test runner), so the build is served once and the tests
share it, `JOBS` at a time. Each browser test has a browser context of its own, and each test running at once a
browser of its own (Firefox's windows side by side in one browser lose clicks). A test waits on what the page says
(`until`, `idle`: nothing drawn as Loading, the builder's later blocks drawn, the fonts in), never a fixed time; a test
of the app's timers moves the page's clock on (`clock: true`, then `page.clock`). A test timing out stops the whole run
there, with the failures so far, since one timing out mostly means all will.

| File | What it covers |
|---|---|
| `site.mjs` | The helpers: `web(name, options, fn)`, a test in a fresh context that fails on any page or console error, failed request, request to another site, or data file without `?v=`; `visit`, `go`, `until`, `idle` |
| `serve.mjs` | The build served from a hard-linked copy, so a build meanwhile cannot pull files from under the tests; it waits for `index.html`, the build's last file |
| `core`, `build`, `logic` | The core's layout cases; what the build publishes (no notes, every licence, MCQ keys, `fontcheck.ts`, `hide.test.py`); the app's small functions and the fonts as drawn |
| `start`, `browse`, `question`, `practice`, `library` | The first visit, Browse, a question's page and its sheets, Practice, My library and paper files |
| `builder`, `pages`, `courses` | The builder's tools and views, its pages as printed (a whole exam with nothing cut or past a foot among them), and each exam shape's papers and schemes |
| `editor-*` | The question editor, by area ([editor.md](editor.md#tests)) |

Expectations come from the data and the app's constants, never from where something happens to be: a test wanting any
question of a kind finds one by what it is (a written question of three parts), and only one about a printed question's
own case names it, so adding a question or a course leaves the tests right. A failed browser test's screen is in `tests/out/fail/`. A test that fails on purpose names a fault still to fix.

## Stand-ins and gaps

- **No help pages.** Settings has no Help until there are some.

## Decisions

- **Static assets only.** Anything a visitor makes stays in their browser.
- **Saved data keeps working since launch** (2026-11-13): a change to storage, a file or an address reads the old form,
  or says what it dropped.
- **One page, history routing.** Shared sets and papers ride in the fragment, so they never reach the server.
- **Files versioned by content**, kept a year.
- **Comments stripped from published scripts.**
- **Transforms, never CSS zoom.**
- **The PDF is written from the print view as laid out**, not rebuilt from the models, so what Print prints it gets by
  construction, and new furniture needs no code. Each glyph goes where the browser set it (a Range round each
  character). The sqa fonts are embedded whole from TTFs, since pdf-lib's subsets lost glyphs. Figures and formulas are
  vector paths, one with a mask or pattern a picture at `PDF_RASTER`. What the writer cannot draw is named (`missing`),
  and the builder's test fails on it. A PDF made in Firefox follows Firefox's layout.
- **Qualifications Scotland's wording, not a notice of the site's own.** Third parties' material stays as published,
  with credits, and comes down on request.
