# The website

A static site (`site/`): Browse, Practice, the paper builder (booklets, covers, marking instructions, sharing) and My
library, with the question editor (`docs/editor.md`), drawing every question from the dataset with the rendering core.
How each page works, as the design rounds decided: `docs/website_design.md`. The data it reads:
`docs/data_format.md`.

## Running it

```
.venv/bin/python site/build.py            # builds site/build/ (about a minute; npm install first: MathJax, MathLive)
python3 site/serve.py                     # serves it at http://localhost:8100 (a tablet: this computer's address)
npm test                                  # the site test: every page in headless Firefox, about 20 s
npm run test:editor                       # the whole editor, a few minutes (ONLY=tables,details for some parts)
.venv/bin/python site/publish.py REMOTE   # builds it for GitHub Pages and pushes it (below, "Hosting")
```

After a change, build again and reload. `site/serve.py` serves the site's page at every address without a file, as a
host does (`python3 -m http.server` cannot: a reload on `/higher-physics/practice` would fail there).

The browser tests serve a copy of the build of their own (`tests/serve.mjs`: `tests/out/build-<pid>/`, its files
linked to the build's, taken when no build is under way), so a build run meanwhile, by another session working in the
same folder, cannot pull files from under a test.

## Addresses

An address is `<base><course>/<page>[/<arg>]`: `/higher-physics/home` (the start page), `/higher-physics/browse`, `/higher-physics/question/<id>`,
`/higher-physics/practice`, `/higher-physics/practice/results`, `/higher-physics/build`, `/higher-physics/library`,
`/higher-physics/edit/<id>`. The base is where the site is served (`/`, or `/<repository>/` on GitHub Pages), the
page's `<base href>`; every relative address (data, MathJax, links) resolves against it. `/` (or an unknown page)
opens the course last chosen on its start page; on a first visit (no course chosen before, none in the address) the course picker opens over it.
Moving between pages changes the address in place (`go(page, arg)`, `history.pushState`); Back and Forward redraw (a different course's address loads that course); a link opened in a new
tab or a reload opens the same page. A shared set or paper rides in the fragment, which never goes to the server:
`/higher-physics/practice#s-…` (the questions as share codes, the filters, the mode) and `/higher-physics/build#p-…`
(the whole paper as base64url JSON). Pages hook a change of address with `onRoute(fn)` (their windows close when
left).

## How it is put together

- `site/js/*.js` are plain scripts sharing one scope, in the order `build.py` lists them (`SCRIPTS`); a file's top
  level may use only those before it. `app.js`'s header says what each holds: `ui.js` (helpers, icons, page parts,
  drawing questions), `app.js` (the course, loading, routing, share codes), `profiles.js` (what a course is beyond its
  data), `bank.js` (your questions), `sample.js` (stand-ins), `nav.js`, `themes.js`, `browse.js`, `practice.js`,
  `booklet.js`, `builder.js`, `cover.js`, `library.js`, `home.js` (the start page), and the editor's `editor.js`, `edmaths.js`, `edtext.js`,
  `edtables.js`, `eddetails.js`, `edpage.js`.
- `site/css/*.css` in the order `build.py` lists them (`STYLES`); `structure.css` holds the site's components and the
  colour roles every scheme fills (`docs/website_design.md`, "Colours").
- Page classes carry their page's prefix (`b-`, `pr-`, `bd-`, `cv-`, `lb-`, `hm-`, the editor's `ed-`, `ea-`, `dt-`) and never reuse
  the renderer's class names (piece, text, run, maths, slot, rules, table, cell, group, figure, option, img, scheme): a
  page rule would restyle the questions.
- `build.py` writes `build/index.html` and `build/404.html` (the same small page), `build/app.js` (the list of courses
  with sqa-font's metrics and the MathJax tuning as `SITE`, the rendering core as `CORE`, the scripts), `build/app.css`
  and `build/fonts/` (sqa-font), each course's data (`build/data/<course>/`) and MathJax and MathLive (for the editor,
  loaded the first time a formula is changed). Every file the page fetches carries a hash of its contents (`?v=`), so
  a browser never mixes files from two builds.
- A course's data is fetched when it is chosen (`data/<course>/course.json`: its profile, index, search text,
  taxonomy, typeset relationships, sheets and papers' versions) and its questions a paper at a time
  (`data/<course>/papers/<paper>.json`, with their drawings), as the pages need them.

## The rendering core (`site/js/core/`)

ES modules, bundled by `build.py` and imported as they are by the development pages:

- `fontmetrics.js`: sqa-font's metrics (advances, kerning, ascent, descent per style).
- `layout.js`: the layout model (lines are data, the browser never wraps), the twin of `tools/converter/layout.py`.
- `maths.js`: a formula's SVG from the question's maths cache (no MathJax in the browser to display).
- `piece.js`: a piece's objects at print scale (1 CSS px = 1 pt), every run placed at the model's position; the
  browser's baseline in a run's box is measured once per face and size (browsers round ascent and descent). A piece
  (and a marking row's body) is drawn as tall as its `h` or its lowest object, if lower (`frameHeight`): a text typed
  longer in the editor stays inside its question everywhere it is drawn.
- `scheme.js`: a question's marking rows as one SQA table (header, label columns, rules), the rows kept and labelled
  as a paper prints them.

Pages scale drawn questions with a transform (`scaleBox`), never CSS zoom: WebKit (Safari, every browser on an iPad)
draws no zoomed text below 9 px.

## A course on the site

What the site knows of a course: its data, and its profile, `profiles.js`'s `BASE` (what the SQA sciences share:
command words, kinds' names, the booklets as page recipes with the covers' paragraphs and the notice) with the
course's own over it (its data's `profile.json`, from `course.json`: series, share codes, multiple-choice letters,
units' short names, the exam's sections, Section 1's sample question, sheets). Units take their colours in the
taxonomy's order (a unit with no question on the course is grey). Each page keeps its state for each course
(`perCourse`). The course picker lists the courses the site takes (`nav.js`, `CATALOGUE`: those whose questions can
be practised one at a time, `docs/subjects.md`), each by level; one without questions yet is greyed out and cannot be
picked. `site/data/courses.json` lists the courses with questions by level, then subject (N5, Higher, AH): the first
is the one a first visit opens; a course not classified yet stays out of it (`tools/export_site.py`).

The exam's sections decide what the pages offer (`app.js`: `courseTypes()`, the kinds of question the exam has;
`sectioned()`, more than one): a course whose exam is one written section (Advanced Higher Physics) has no question
type to choose (Browse, Practice, My library), a full exam of its one section ("A full exam: 130 marks"), papers that
print "Total marks" and no "SECTION 1", schemes without section headings, and a new question that starts written.
Adding a course: `docs/adding_a_course.md`.

## What the browser keeps

Your questions in IndexedDB (`bank.js`: each with its last 10 versions, and the editor's drafts); settings, starred
courses and the practice record in localStorage; details in `docs/data_format.md`. Safari clears a site's storage
after 7 days without a visit: My library says so and offers the backup (a bank file).

## Hosting

`site/build/` is a static site any static host serves as it is. GitHub Pages: `site/publish.py REMOTE` builds the
site into a temporary folder for the path Pages serves it at (`/<repository>/`, or `/` for a repository named
`<user>.github.io`; `--base` for a domain of its own) and pushes it to a branch (`gh-pages` by default) as that
branch's only commit. `REMOTE` is a remote of this repository or the URL of a public repository kept only for the
site (Pages on the free plan serves public repositories only). Once, on GitHub: Settings > Pages > Deploy from a
branch, that branch, / (root). The build has a `.nojekyll`, `404.html` (Pages serves it at every address without a
file: the app's addresses) and hashed fetches (Pages caches for ten minutes). Before the site goes public
(`docs/subjects.md`, "Permission"): the maintainer sends Qualifications Scotland's self-certification (a free licence
while the revenue is under £1,000 a year); the site prints its wording in place of the notice ("This content is an
original creation of Qualifications Scotland…") on every page showing questions, the printed papers' covers and last
pages and the marking instructions; it gives a contact address and a quick way to hide a question's picture, or the
question, if an owner asks. GitHub Pages serves at most 1 GB a site, and Higher Physics' data is about 40 MB
(`docs/subjects.md`, "Decisions to make").

## Not built yet

- Saved papers kept in the browser: the builder starts from sample papers (`sample.js`) kept in memory; the paper file
  (a paper with your own questions inside) and opening one.
- The PDF export (Export lists what it would make). Planned: pages drawn from the same models rather than scraped from
  the DOM, with pdf-lib; text placed at the layout model's glyph positions (TJ arrays carrying the kerning, sqa-font
  embedded: pdf-lib ignores a font's kerning); formulas as their SVG paths; drawings as vector snippets cut from the
  original PDFs at build time (the same region and text removal as their SVG); table rules as lines; the booklets'
  own pages (covers, instructions, answer grid) from their recipes; the marking instructions as their pages.
- Asking the browser to keep the site's storage (`navigator.storage.persist()`, planned for the first save).
- Help pages, and drawing shapes in the editor.
