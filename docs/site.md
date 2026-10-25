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
  `edtables.js`, `eddetails.js`, `edparts.js`, `edpage.js`.
- `site/css/*.css` in the order `build.py` lists them (`STYLES`); `structure.css` holds the site's components and the
  colour roles every scheme fills (`docs/website_design.md`, "Colours").
- Page classes carry their page's prefix (`b-`, `pr-`, `bd-`, `cv-`, `lb-`, `hm-`, the editor's `ed-`, `ea-`, `dt-`) and never reuse
  the renderer's class names (piece, text, run, maths, slot, rules, table, cell, group, figure, option, img, scheme): a
  page rule would restyle the questions.
- `build.py` writes `build/index.html` (a small page), `build/_headers` (how long browsers keep the files: a year for
  those fetched with `?v=`, the rest checked again on every visit; Cloudflare Workers reads it), `build/app.js` (the
  list of courses with the fonts' metrics and the MathJax tuning's data as `SITE`, the rendering core as `CORE`, the
  scripts, all without their comments: `without_comments`),
  `build/app.css` and `build/fonts/` (sqa-font), each course's data (`build/data/<course>/`), MathJax and MathLive
  (for the editor, loaded the first time a formula is changed) and the QR code maker (qrcode-generator, loaded the
  first time a share window shows a code; the site fetches nothing from elsewhere but Google Fonts). Every file the
  page fetches carries a hash of its contents (`?v=`), so a browser never mixes files from two builds (MathJax's,
  MathLive's and the QR code maker's own loads do not, and are checked again).
- A course's data is fetched when it is chosen (`data/<course>/course.json`: its profile, index, search text,
  taxonomy, typeset relationships, sheets and papers' versions) and its questions a paper at a time
  (`data/<course>/papers/<paper>.json`, with their drawings), as the pages need them; a course with formulas also has
  its glyph sheet (`data/<course>/glyphs.svg`, every glyph its formulas draw, once), fetched with its first paper and
  put in the page before a formula is drawn (`maths.js` `useGlyphs`). A course shown as printed
  (`docs/data_format.md`, "Originals") has its questions' originals there, which every page draws (`ui.js`
  `printed`), and what only the editor needs, their formulas and converted drawings, in the paper's edit file,
  fetched when the editor first opens one of its questions.

## The rendering core (`site/js/core/`)

ES modules, bundled by `build.py` and imported as they are by the development pages:

- `fontmetrics.js`: sqa-font's metrics (advances, kerning, ascent, descent per style).
- `layout.js`: the layout model (lines are data, the browser never wraps); the converter places and measures text with
  it too (`pipeline/core/site.ts`).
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
units' short names, the exam's sections, Section 1's sample question, sheets: a sheet sat in editions names its own
and the papers sat with an older one, `older`, which Practice's sheets panel notes beside them). Units take their colours in the
taxonomy's order (a unit with no question on the course is grey). Each page keeps its state for each course
(`perCourse`). The course picker lists the courses the site takes (`nav.js`, `CATALOGUE`: those whose questions can
be practised one at a time, `docs/subjects.md`), each by level; one without questions yet is greyed out and cannot be
picked. `site/data/courses.json` lists the courses with questions by level, then subject (N5, Higher, AH): the first
is the one a first visit opens; a course not classified yet stays out of it (`pipeline/tools/export-site.ts`).

The exam's sections decide what the pages offer (`app.js`: `courseTypes()`, the kinds of question the exam has;
`sectioned()`, more than one): a course whose exam is one written section (Advanced Higher Physics) has no question
type to choose (Browse, Practice, My library), a full exam of its one section ("A full exam: 130 marks"), papers that
print "Total marks" and no "SECTION 1", schemes without section headings, and a new question that starts written.
A course may name its own sections (course.json's exam, each with `name` and `short`: Computing Science's Section 1,
then Database or Web, two the candidate chooses between naming each other with `or`; `namedSections()`): Section is
then its question type, named shortly on cards and in filters; Practice offers a full exam with either choice
(`examSections(pick)`), the builder one question and answer booklet numbered throughout (the family's `single` and
`numbering`), its cover giving the choice and counting one of the two in its total and its time.
Answer space in the builder: each part's (a question that is one part: the question's, `q`), and each space inside a
piece (`a@1`: the piece drawn in slices with the space between them, `bdSlices`), sized as set or as the exam's; a
ruled one draws its lines, a boxed one its box (`bdSpaceInk`), and changes by its lines (the paper's pitch), any
other by 21 pt; a space's note ("Space for working") is drawn over it only while it has height. Every other page
closes a piece's inner spaces up, as it leaves out a part's own (`closeSpaces`, `piece.js`); the editor shows them as
printed.
Supplementary sheets (Graphic Communication's colour layouts and renders: course.json's `supps`, by paper) are shown
as printed, page images: `app.js`'s `suppsOf(id)` gives a question's, `sheetPages` draws a sheet (a page printed
turned set upright, a two-page sheet side by side, each page a link to its full-size image). Practice's sheets panel
has a tab for each sheet of the question in hand and opens the first by itself, one at a time (closed, it stays
closed for the set: `suppFollow`); the question page has a "Supplementary sheet(s)" tab; a built paper puts the
sheets its questions use after the question paper, with a cover of their own, each sheet's heading re-set with the
built paper's numbers in a white box over the printed one (`booklet.js`'s `bdSupps`, the recipe's `supps` step).
Browse's search finds a word printed on a sheet: a question's search text holds its sheets' words.
The technologies family (`FAMILIES.technologies`) numbers a booklet throughout and prints sections by number only
(`sectionNames: false`); a course answered in an answer booklet (`answers: "booklet"`) takes its `bookletAnswers`
recipes: the question paper and an answer booklet whose parts take `answer_space.json`'s space.
Adding a course: `docs/adding_a_course.md`.

## What the browser keeps

Your questions in IndexedDB (`bank.js`: each with its last 10 versions, and the editor's drafts); settings, starred
courses and the practice record in localStorage; details in `docs/data_format.md`. Safari clears a site's storage
after 7 days without a visit: My library says so and offers the backup (a bank file).

## Hosting

The site is on Cloudflare Workers as static assets only (decided 2026-10-19): no Worker script, so every request is
a file's, free and unlimited, with no charge for bandwidth. The free plan takes at most 20,000 files of up to 25 MiB
each a version (the build: under 200 files, about 60 a course, the largest paper 4.2 MB). `site/wrangler.jsonc` says
what Workers does with it: the Worker's name (its address, `exambank.<account>.workers.dev`), the page at every
address without a file (`not_found_handling`: the app's addresses), and the site's domain, exambank.scot (a custom
domain, its zone in the same Cloudflare account). `site/publish.py` builds the site into a temporary folder (site/build
and a build under way there left alone) and deploys it with Wrangler (`npm install` brings it, pinned); the new
version takes over at once, never half uploaded. `--dry-run` builds and checks, uploading nothing. Once, before the
first: `npx wrangler login` (or `CLOUDFLARE_API_TOKEN` in the environment). `npx wrangler rollback -c
site/wrangler.jsonc` goes back a version; `npx wrangler dev -c site/wrangler.jsonc` serves site/build as Workers does,
`_headers` and all. Going live, step by step: below.

## Going live

What is left to do by hand, in order. Nothing is deployed until step 2; nothing is public until step 7's are done.

1. **Cloudflare and Wrangler.** A free Cloudflare account; then `npx wrangler login` once (it opens the browser), or
   an API token from the dashboard (the "Edit Cloudflare Workers" template) as `CLOUDFLARE_API_TOKEN`.
2. **The first deploy.** `.venv/bin/python site/publish.py` (`--dry-run` first to check): the site is then at
   `exambank.<account>.workers.dev` (Wrangler asks for the account's workers.dev subdomain the first time). Check
   there: the start page, a reload on a page's address (`/higher-physics/practice`), a paper's questions, a formula
   changed in the editor (MathJax).
3. **The name.** ExamBank Scot, at exambank.scot (both decided 2026-10-19): `NAME` in `site/build.py` (the bar, the
   start page, the tab), the Worker `exambank` in `site/wrangler.jsonc` (its name shows only in its workers.dev address; a new
   one deploys a new Worker, the old one deleted in the dashboard).
4. **The domain**, exambank.scot. Cloudflare does not sell a `.scot`; Dynadot does, at one price every year (£22.96
   in 2026-10). At registration: the registry's statement of intended use ("an educational site of past exam
   questions for Scottish N5, Higher and Advanced Higher students and teachers"); pay in pounds (the currency menu at
   the page's foot); no extras. Then: confirm the contact email (ICANN rules suspend a domain not confirmed within
   about 15 days); two-factor login, the Secret Key and the domain lock; WHOIS privacy (free); auto-renew on (an
   expired `.scot` renews at the normal price for 30 days, can only be restored for £331.62 for 30 more, then is
   deleted). On Cloudflare: add the domain (the free plan), then put the two nameservers it gives in place of
   Dynadot's, and wait until Cloudflare says it is active. DNSSEC: on in Cloudflare, then its DS record pasted into
   Dynadot's DNSSEC section (before ever moving nameservers again, the DS record comes off first, or the domain stops
   resolving). A new domain cannot move to another registrar for 60 days.
5. **The domain on the site.** In `site/wrangler.jsonc`, the `routes` line (exambank.scot) uncommented and
   `workers_dev` false; publish again. Workers makes the domain's DNS record and certificate. `www.` to the domain: a
   Redirect Rule from the dashboard's "Redirect from WWW to root" template (with the proxied `www` DNS record it asks
   for). A second domain (a `.co.uk` beside a
   `.scot`): in the same account, a Redirect Rule sending every address to the same path on the main one.
6. **A contact address.** Cloudflare Email Routing on the domain: `contact@exambank.scot` forwarded to the maintainer's
   own inbox (the inbox confirmed once); then `CONTACT` in `site/build.py`, which every page's foot and About show
   (`site/publish.py` says while it is empty).
7. **Before going public** (`docs/subjects.md`, "Permission"). The maintainer sends Qualifications Scotland's
   self-certification form to permissions@qualifications.gov.scot (a free licence while the revenue is under £1,000 a
   year; the form names the editor's modified copies, marked as modified wherever they are shown, and the builder's
   rearranged papers). The site already carries the wording ("This content is an original creation of Qualifications
   Scotland…") at the foot of every page, on the printed papers' covers and last pages and on the marking
   instructions; a question or a picture comes off it as below ("Taking something down"). The third parties'
   credits (photographs and the like), which the form promises, go with their questions (below, "Credits"). The
   fonts need no licence: they are traced from designs first sold before 2001, with no font program of anyone
   else's in them (`docs/fonts.md`).
8. **Publishing again.** `.venv/bin/python site/publish.py` after any change; `npx wrangler deployments list -c
   site/wrangler.jsonc` lists the versions, `npx wrangler rollback -c site/wrangler.jsonc` goes back one.

## Credits

The papers credit others' photographs, logos, designs and extracts on a last page, "Acknowledgement of copyright",
by question and part. The index carries each credit to its question (`pipeline/index/credits.ts`) (the question's `credits`:
`docs/data_format.md`), leaving out the setter's "SQA has made every effort to trace the owners…" note (its address
theirs). Wherever a question is drawn in full (Practice, Browse's previews and a question's page), its credits are
under its sheet, off the paper, those of the parts drawn (`ui.js`'s `creditsOf`, `sheetInto`); thumbnails leave them
out. A built
paper prints them on each booklet's last page, as the papers do (`booklet.js`'s `bdCreditPages`, in the recipes'
`pad` step): the booklet's questions by their numbers in the paper, the parts kept as relabelled, low on a blank page
when short, from the top over as many pages as it takes when long.

## Taking something down

When an owner asks (a photograph's, a source's), `site/hide.py` takes the question, or only its pictures, off the
site, and `site/publish.py` then publishes it:

```
.venv/bin/python site/hide.py COURSE ID --why "who asked"        # the question, off every page
.venv/bin/python site/hide.py COURSE ID --pictures fig-1         # a picture of it (all of them with none named)
.venv/bin/python site/hide.py COURSE ID --show                   # back: the question and its pictures
.venv/bin/python site/hide.py                                    # what is hidden, when and why
```

The id is the last part of the question's address (`/higher-physics/question/<id>`); each command lists the
question's pictures. The list is `site/hidden.json` (`{course: {questions: {id: why}, pictures: {src: why}}}`, kept
in git), which `site/build.py` reads: a hidden question is left out of the course's index, search and papers as if it
had never been in the data (a link or a paper holding it skips it); a hidden picture is drawn as a dashed grey box its
size saying "Picture removed at its owner's request" (in a course shown as printed, the frame holding it is drawn
converted, not from its original). The dataset (`site/data/`) is left as it is, so putting it back
is one command. Copies of the question in people's own banks stay in their browsers.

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
