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
.venv/bin/python site/publish.py         # builds it and deploys it on Cloudflare Workers (below, "Hosting")
```

After a change, build again and reload. `site/serve.py` serves the site's page at every address without a file, as a
host does (`python3 -m http.server` cannot: a reload on `/higher-physics/practice` would fail there).

The browser tests serve a copy of the build of their own (`tests/serve.mjs`: `tests/out/build-<pid>/`, its files
linked to the build's, taken when no build is under way), so a build run meanwhile, by another session working in the
same folder, cannot pull files from under a test.

## Addresses

An address is `/<course>/<page>[/<arg>]`: `/higher-physics/home` (the start page), `/higher-physics/browse`,
`/higher-physics/question/<id>`, `/higher-physics/practice`, `/higher-physics/practice/results`,
`/higher-physics/build`, `/higher-physics/library`, `/higher-physics/edit/<id>`. The page's `<base href>` is the site's
root, `/`; every relative address (data, MathJax, links) resolves against it. `/` (or an unknown page) opens the course
last chosen on its start page; on a first visit (no course chosen before, none in the address) the course picker opens
over it. Moving between pages changes the address in place (`go(page, arg)`, `history.pushState`); Back and Forward
redraw (a different course's address loads that course); a link opened in a new tab or a reload opens the same page. A
shared set or paper rides in the fragment, which never goes to the server: `/higher-physics/practice#s-…` (the questions
as share codes, the filters, the mode) and `/higher-physics/build#p-…` (the whole paper as base64url JSON). Pages hook a
change of address with `onRoute(fn)` (their windows close when left).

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
- `build.py` writes `build/index.html` (a small page), `build/_headers` (how long browsers keep the files: a year for
  those fetched with `?v=`, the rest checked again on every visit; Cloudflare Workers reads it), `build/app.js` (the
  list of courses with sqa-font's metrics and the MathJax tuning as `SITE`, the rendering core as `CORE`, the scripts),
  `build/app.css` and `build/fonts/` (sqa-font), each course's data (`build/data/<course>/`) and MathJax and MathLive
  (for the editor, loaded the first time a formula is changed). Every file the page fetches carries a hash of its
  contents (`?v=`), so a browser never mixes files from two builds (MathJax's and MathLive's own loads do not, and are
  checked again).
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

The site is on Cloudflare Workers as static assets only (decided 2026-10-19): no Worker script, so every request is
a file's, free and unlimited, with no charge for bandwidth. The free plan takes at most 20,000 files of up to 25 MiB
each a version (the build: under 200 files, about 60 a course, the largest paper 4.2 MB). `site/wrangler.jsonc` says
what Workers does with it: the Worker's name (its address, `question-bank.<account>.workers.dev`), the page at every
address without a file (`not_found_handling`: the app's addresses), and the site's domain once it is chosen (a custom
domain, its zone in the same Cloudflare account). `site/publish.py` builds the site into a temporary folder (site/build
and a build under way there left alone) and deploys it with Wrangler (`npm install` brings it, pinned); the new
version takes over at once, never half uploaded. `--dry-run` builds and checks, uploading nothing. Once, before the
first: `npx wrangler login` (or `CLOUDFLARE_API_TOKEN` in the environment). `npx wrangler rollback -c
site/wrangler.jsonc` goes back a version; `npx wrangler dev -c site/wrangler.jsonc` serves site/build as Workers does,
`_headers` and all. Before the site goes public
(`docs/subjects.md`, "Permission"): the maintainer sends Qualifications Scotland's self-certification (a free licence
while the revenue is under £1,000 a year); the site prints its wording in place of the notice ("This content is an
original creation of Qualifications Scotland…") on every page showing questions, the printed papers' covers and last
pages and the marking instructions; it gives a contact address and a quick way to hide a question's picture, or the
question, if an owner asks.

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
