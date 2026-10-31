# Glossary

The project's terms in alphabetical order, each with a link to where it is explained. Some words have two senses (a
scheme, a family, a lead-in, a trace); both are given. Code names (`same`, `_ph`) are listed under their first letter.

[A](#a) · [B](#b) · [C](#c) · [D](#d) · [E](#e) · [F](#f) · [G](#g) · [H](#h) · [I](#i) · [J](#j) · [K](#k) ·
[L](#l) · [M](#m) · [N](#n) · [O](#o) · [P](#p) · [Q](#q) · [R](#r) · [S](#s) · [T](#t) · [U](#u) · [V](#v) ·
[W](#w)

## A

- **`a@1`**: see Inner space.
- **Advance fit**: `tools/fit-mathjax.ts`, which measures each character's advance and each script's shift in the
  papers' formulas against MathJax's drawing and writes the corrections into `shared/mathjax/advances.json`.
  [converter/4_formulas.md](converter/4_formulas.md#fitting-the-tuning)
- **AH, H, N5**: Advanced Higher, Higher and National 5, the three levels; the site may use the short forms anywhere.
  [courses/subjects.md](courses/subjects.md)
- **`alsoDrawn`**: an item a second object draws too (a border two rows' tables share), recorded instead of being
  claimed twice. [converter/3_structure.md](converter/3_structure.md#the-ledger)
- **`also_in`**: see Identical copy.
- **Answer booklet**: the separate booklet a course is answered in (`"answers": "booklet"` in `course.json`: AH
  Mathematics, Higher and AH Design and Manufacture); each part's answer space then comes from `answer_space.json`.
  [courses/adding_a_course.md](courses/adding_a_course.md#2-coursejson)
- **Answer run**: ruled answer lines or an empty answer box found on a paper whose course rules its answer space
  (`"answer_space": "ruled"`). [converter/3_structure.md](converter/3_structure.md#answer-space-and-working-notes)
- **Answer space**: the room a paper leaves for a part's answer: the part's `space` (pt) and `space_style` (how it is
  ruled). It is not part of the piece; the paper builder sizes it. [format.md](format.md#parts),
  [converter/5_assembly.md](converter/5_assembly.md#answer-space)
- **Area rule**: the comparison's test of a house word: it fails where ink neither side explains forms a blob of
  `AREA` (0.004 em²). [converter/6_checks.md](converter/6_checks.md#words)
- **Assembly**: the converter's fifth stage: a question's objects placed in frames, re-set where needed, and written
  with its work file and figure files. [converter/5_assembly.md](converter/5_assembly.md)

## B

- **Band** (course reports): how many candidates a report says managed a part: most (over 70%), many (50-69%), some
  (25-49%), a few (under 25%).
  [courses/classification.md](courses/classification.md#how-candidates-did-reports-and-statistics)
- **Bands** (furniture): a page's top 12%, bottom 10% and side margins, where repeated furniture is looked for.
  [converter/1_reading.md](converter/1_reading.md#furniture)
- **Bank file**: a JSON download of your questions (`"kind": "bank"`), as a backup or to share; it can be imported.
  [format.md](format.md#what-the-browser-keeps-the-bank-format)
- **Bank question**: a question of the site's dataset, as opposed to a question of yours.
  [format.md](format.md#what-the-browser-keeps-the-bank-format)
- **`BASE`**: the site's default course profile, what the SQA sciences share (command words, booklets, covers); a
  family's profile and the course's own lie over it. [site/overview.md](site/overview.md#a-course-on-the-site)
- **Batch API**: Anthropic's Message Batches API, at half price; every classification request goes through it.
  [courses/classification.md](courses/classification.md#the-model-pass)
- **Booklet**: a built paper's printed booklet (question paper, question and answer booklet, answer booklet), made
  from its family's recipe and modelled on the 2025 National 5 booklets in `shared/booklet_reference/`.
  [site/pages.md](site/pages.md#booklets-and-marking-instructions)
- **Build**: `site/build/`, the published site, made from the dataset by `site/build.py`; not in git.
  [site/overview.md](site/overview.md#the-build)

## C

- **Capture**: the comparison's screenshot of a question's frames as the site's core draws them in Chromium, one PNG
  per column, cached. [converter/6_checks.md](converter/6_checks.md#how-it-runs)
- **Carry**: words pushed along their line by a formula drawn wider or narrower than printed; reported as the
  formula's finding. [converter/6_checks.md](converter/6_checks.md#words)
- **Case fraction**: a fraction set with a slash, its numerator raised and its denominator lowered (½).
  [converter/4_formulas.md](converter/4_formulas.md#the-tree)
- **`CATALOGUE`, `NOT_TAKEN`**: the course picker's list of courses by curriculum area, less those the site leaves
  out or does not take: 69 courses. [site/pages.md](site/pages.md#the-course-picker-coursepop-cpbody)
- **Census**: a `convert` run that counts every traced rule's decisions and lists the rules deciding something in
  three questions or fewer: candidates for a general rule, or hand fixes in disguise.
  [converter/run_and_tools.md](converter/run_and_tools.md#the-census)
- **CfE, Revised, old**: the earlier versions of a course (the first Curriculum for Excellence papers, the Revised
  Higher and AH, the old Higher and AH), each a series. [courses/subjects.md](courses/subjects.md#the-courses-in-the-bank)
- **Challenging**: a part fewer than half of candidates get right: from the item statistics where printed, else the
  course reports, else the model.
  [courses/classification.md](courses/classification.md#challenging-from-the-statistics-and-the-reports)
- **Checker stamp**: a hash of the comparison's checking code and what it depends on; a change compares every question
  again. [converter/run_and_tools.md](converter/run_and_tools.md#caches-and-stamps)
- **Checks**: the per-question stages coverage, layout, spacing, structure, reset and maths, each reporting failures
  with cause codes. [converter/6_checks.md](converter/6_checks.md#the-checks)
- **Chunk**: a stretch of one printed line set as one piece, cut at wide gaps, tabs, labels, rules and crossing
  lines (a structural formula's bonds among them). [converter/1_reading.md](converter/1_reading.md#chunks)
- **Circled number**: a step's number, ① to ⑳, printed as a character or drawn as a ring round digits, and set as
  sqa-font's. [converter/1_reading.md](converter/1_reading.md#the-readings)
- **Claim, claims ledger**: structure's record that one object owns an item, with its reason; the ledger keeps one
  owner per item. [converter/3_structure.md](converter/3_structure.md#the-ledger)
- **Claim order**: the fixed order structure claims a region's items in: furniture, slots, tables, formulas,
  underlines, answer space, text, figures. [converter/3_structure.md](converter/3_structure.md#the-claim-order)
- **Classification**: every question's and part's labels (topic, kind, relationships, routine, challenging, on the
  course), from one paid model pass checked against the reports and statistics.
  [courses/classification.md](courses/classification.md)
- **Classification file**: `courses/<c>/classification/<paper>_paper.json`, a paper's facts and labels.
  [courses/classification.md](courses/classification.md#the-classification-files)
- **Cleared**: a side every check and the comparison found clean, so it needs no look: in the house face, or re-set
  where re-setting re-broke, shrank and overlapped nothing. [converter/6_checks.md](converter/6_checks.md#how-a-flag-is-cleared)
- **Closing spaces**: taking a piece's inner answer spaces out, moving what is under each up; done on every page but
  the paper builder. [site/rendering.md](site/rendering.md#frames-and-closing-spaces-framejs)
- **Cluster** (figure): drawings and pictures within 8 pt of each other, made one figure.
  [converter/3_structure.md](converter/3_structure.md#figures)
- **Code face**: the face a paper prints program code in (Courier New or Consolas; Times in Computing Science
  2014-2017, named in `course.json` `code_faces`), set in sqa-code or sqa-serif.
  [converter/3_structure.md](converter/3_structure.md#attributes)
- **Command word**: the verb a part asks with ("calculate", "explain"), found by rule from the vocabulary's
  `commands`, not by the model. [converter/5_assembly.md](converter/5_assembly.md#the-site-export)
- **Compaction**: moving what lies under a thing that grew down by its growth, keeping each gap (`compact.js`, shared
  by re-setting, text overrides and the editor). [site/rendering.md](site/rendering.md#compaction-compactjs)
- **Compare key**: a question's export digest plus its work file's hash; `compare` draws again only questions whose key
  changed. [converter/run_and_tools.md](converter/run_and_tools.md#caches-and-stamps)
- **Comparison**: `cli.ts compare`: each question drawn by the site's core in Chromium and compared, plane by plane,
  with its print replayed from the PDF. [converter/6_checks.md](converter/6_checks.md#the-comparison)
- **Conflict**: a step trying to claim an item another object owns; always a bug, counted by coverage as `doubled`.
  [converter/3_structure.md](converter/3_structure.md#the-ledger)
- **Construct**: a two-dimensional structure the formula reader builds (fraction, root, overline, bracket pair,
  matrix, big operator with limits, labelled arrow, vector), one atom to what is round it.
  [converter/4_formulas.md](converter/4_formulas.md#the-tree)
- **Content area**: a page's area under its top furniture and above its footer line, where the index looks for
  questions. [converter/2_index.md](converter/2_index.md#the-document-view)
- **Copy** (your copy): a question of yours made by editing a bank question; it carries `derived_from` and is marked
  as modified wherever it is drawn. [site/editor.md](site/editor.md#the-way-in-and-what-a-save-does)
- **Core fonts for the Web**: Microsoft's freely given 1998 fonts (Trebuchet MS, Courier New, Times New Roman), whose
  designs the site's fonts are traced from. [fonts.md](fonts.md#the-sources)
- **Correction**: a `corrections.json` entry: a one-off hand change of one paper (`show` the text to read, `track` a
  word's own tracking), pinned to its glyphs; one that matches nothing fails the question's export.
  [converter/5_assembly.md](converter/5_assembly.md#corrections-and-text-overrides)
- **Course**: one SQA course in the bank, `<level>-<subject>` (`higher-physics`), everything it owns in
  `courses/<course>/`. [courses/adding_a_course.md](courses/adding_a_course.md#what-a-course-owns)
- **`course.json`**: what a course is: its name, family, series, multiple-choice letters, sheets, exam and options.
  [courses/adding_a_course.md](courses/adding_a_course.md#2-coursejson)
- **Course picker**: the site's window for choosing a course, by level and curriculum area.
  [site/pages.md](site/pages.md#the-course-picker-coursepop-cpbody)
- **Course profile**: what the site knows of a course beyond its questions: its own `profile.json` over its family's
  `FAMILIES` entry over `BASE` (`profileOf`). [site/overview.md](site/overview.md#a-course-on-the-site)
- **Course report**: Qualifications Scotland's examiners' report on a year's exam; part-by-part ones are read by
  `tools/reports.py`, older prose ones by hand. Only their facts are used.
  [courses/classification.md](courses/classification.md#how-candidates-did-reports-and-statistics)
- **Course shown as printed** (`"originals": true`): a course whose frames are drawn from their printed originals
  everywhere but the editor (AH Mathematics). [format.md](format.md#originals)
- **Cover** (booklet): a built booklet's first page, drawn as the SQA's and changed in the cover editor.
  [site/pages.md](site/pages.md#covers-and-the-cover-editor)
- **Cover** (page model): see Paint-out.
- **Coverage**: the check that every item of a question's regions is held by exactly one object (`lost`, `doubled`,
  `unnamed`…). [converter/6_checks.md](converter/6_checks.md#coverage)
- **Credits**: the papers' acknowledgements of others' material, carried by the index to the question and parts they
  name, and shown under the question and at the end of built booklets.
  [site/overview.md](site/overview.md#qualifications-scotlands-wording-and-credits),
  [converter/2_index.md](converter/2_index.md#credits)

## D

- **Dataset** (the site's): `site/data/<course>/`, written by `export-site` and kept in git; the build reads it.
  [format.md](format.md#the-sites-dataset)
- **`depends_on`**: the earlier parts a part uses; see Given. [format.md](format.md#parts)
- **Development export**: `courses/<c>/pipeline/export/q/`, each question as the converter writes it, with its figure
  files and work file; read by the checks, the classification and the site export. Not in git.
  [format.md](format.md#the-development-export)
- **Development server**: `cli.ts serve`, on 127.0.0.1:8770: the review page and its APIs, never part of the public
  site. [converter/run_and_tools.md](converter/run_and_tools.md#the-development-server)
- **Digest**: see Export digest, Side digest.
- **`digits`, `letters`**: a formula's own faces: `digits: "serif"` draws its digits as Times New Roman's, `letters:
  "sans"` its upright letters as the house font's. [format.md](format.md#formula-run)
- **Divider**: the vertical rule or gutter between the two columns of an old paper's multiple-choice page.
  [converter/2_index.md](converter/2_index.md#the-document-view)
- **Document**: one PDF (a paper, its marking instructions or its supplementary sheets), named by its source.
  [format.md](format.md#files-and-ids)
- **Document view** (`IxDoc`): the index's view of a document: its words, content area, row rules and marks columns.
  [converter/2_index.md](converter/2_index.md#the-document-view)
- **Draft**: what the editor has not saved yet, written to the browser half a second after each change.
  [site/editor.md](site/editor.md#undo-drafts-and-saving)
- **Drawer stamp**: a hash of the code, fonts and Chromium that draw a question for the comparison; a change draws
  every question again. [converter/run_and_tools.md](converter/run_and_tools.md#caches-and-stamps)
- **Drawing kind**: `H` (a horizontal rule), `V` (a vertical rule) or `SHAPE` (anything else).
  [converter/1_reading.md](converter/1_reading.md#drawings-paint-outs-and-pictures)
- **Drawn character**: a character printed as a path (a bracket, a modulus bar, a slash, a radical sign), which the
  formula reader reads as a glyph. [converter/4_formulas.md](converter/4_formulas.md#drawn-characters-drawnts)
- **Drawn text**: text in a face the site has nothing like (a display face, a sans other than the body's and
  Trebuchet MS, a Black cut), drawn into its figure's file instead of set as text, in a course with `"unknown_faces":
  "drawn"`. [converter/1_reading.md](converter/1_reading.md#furniture)
- **DTW** (dynamic time warping): the elastic column alignment the formula look uses.
  [converter/4_formulas.md](converter/4_formulas.md#the-formula-look-lookformulats)

## E

- **Edit file**: a question's `q/<id>.edit.<v>.json` in the build: the converted formulas and drawings only the editor
  needs, for a question shown as printed. [site/overview.md](site/overview.md#the-build)
- **`eq`**: which equation style a formula run is drawn in: absent, the paper's; 1, the scheme's.
  [format.md](format.md#formula-run)
- **Equation style** (`maths_styles`): a document's MathJax style: the shared style with what its own formulas show its
  equation editor set otherwise (font parameters, ink gaps, operators' places, the radical).
  [converter/4_formulas.md](converter/4_formulas.md#a-documents-equation-style)
- **`exam`**: a course's full exam in `course.json` (its sections with marks and minutes), which Practice and the
  builder follow. [courses/adding_a_course.md](courses/adding_a_course.md#2-coursejson)
- **Expect**: the formula printer's list of each printed glyph with its place, position and size share, which the
  checks pair with MathJax's drawing. [converter/4_formulas.md](converter/4_formulas.md#the-tree)
- **explain**: `node pipeline/tools/explain.ts`: what the pipeline read of a question or page, and which rules decided
  it. [converter/run_and_tools.md](converter/run_and_tools.md#explain)
- **Export digest**: a hash of a question's JSON and its figure files, stored with its reports.
  [converter/run_and_tools.md](converter/run_and_tools.md#caches-and-stamps)
- **Extent**: how far along its line a formula reaches. [converter/4_formulas.md](converter/4_formulas.md#the-extent-span)

## F

- **Face code**: the work file's note of the face each printed letter was in (`1` the house face, `m` Trebuchet MS,
  `t` Times New Roman…), which decides how the comparison judges the letter.
  [converter/6_checks.md](converter/6_checks.md#words)
- **Face table**: `shared/vocabulary.json` `faces`, regular expressions mapping the papers' font names to families:
  the one place that names the papers' fonts. [converter/1_reading.md](converter/1_reading.md#fonts-and-faces)
- **Facts**: a question's type and marks and its marked parts' labels and marks, as the index reads them from the
  paper and the scheme; written to the classification file once.
  [converter/2_index.md](converter/2_index.md#marks-and-facts)
- **Fake bold** (twin): a glyph printed twice a hair apart to look bold, read as one bold glyph.
  [converter/1_reading.md](converter/1_reading.md#the-readings)
- **Family**: (1) a **subject family**, sciences, mathematics, computing, technologies, geography or history, which
  fixes the kinds, the command words and the booklets ([site/overview.md](site/overview.md#a-course-on-the-site)); (2) a **font family**,
  sqa-font, sqa-code or sqa-serif ([fonts.md](fonts.md#the-families)); (3) a **face family**, what the face table makes
  of a PDF's font: house, sans, serif, symbol… ([converter/1_reading.md](converter/1_reading.md#fonts-and-faces)).
- **Figure**: a group of a cluster's drawings and pictures with the short texts that label it.
  [converter/3_structure.md](converter/3_structure.md#figures)
- **Figure file**: a figure's drawing as an SVG (a PNG when it is large or uses blend modes), made by replaying the
  PDF: `q/<id>/fig-<n>.svg`.
  [converter/5_assembly.md](converter/5_assembly.md#writers-figure-files-pictures-originals-printed-planes)
- **Fit** (re-setting): the order a re-set text is made to fit its room: tracking up to 5%, left standing, one size per
  figure or table, re-breaking, shrinking to 0.85, else flagged. [converter/5_assembly.md](converter/5_assembly.md#the-fit)
- **`fixed`**: the fields of a question or part in a classification file set by hand, which `merge` never overwrites.
  [courses/classification.md](courses/classification.md#the-classification-files)
- **Flip**: in a dark colour scheme, Mantle and Surface 0 trading places on panels.
  [site/pages.md](site/pages.md#colours-and-the-theme-menu)
- **Footer line**: the top of a page's footer, less 4 pt; content stops above it.
  [converter/1_reading.md](converter/1_reading.md#the-footer-line)
- **Formula look**: the comparison of a formula's printed ink with MathJax's drawing, their columns aligned by DTW,
  failing on marks neither side explains. [converter/4_formulas.md](converter/4_formulas.md#the-formula-look-lookformulats)
- **Formula run**: a text run holding a formula's LaTeX (`tex`) and its own settings, drawn from the maths cache.
  [format.md](format.md#formula-run)
- **Frame**: a set of positioned objects with its own origin, width and height: a paper piece, a marking row or the
  header row. [format.md](format.md#a-piece), [converter/5_assembly.md](converter/5_assembly.md#frames)
- **Frame IR**: assembly's in-memory frame, each object keeping its printed box.
  [converter/5_assembly.md](converter/5_assembly.md#files)
- **Furniture**: what a page prints that is not content (headers, footers, barcodes, margin notes, fixed phrases,
  repeated rules, column titles, hidden or drawn text), each with a reason.
  [converter/1_reading.md](converter/1_reading.md#furniture)

## G

- **G1-G12, rule A, rule B**: the tags of the index's general layout rules in the code's comments.
  [converter/2_index.md](converter/2_index.md#rules-and-their-tags)
- **Gate** (`--accept-parts`): the index refuses to write a paper whose part trees or marked labels changed unless told
  to, because they key the paid labels. [converter/2_index.md](converter/2_index.md#the-command)
- **Given** (stated result): what a paper prints for an earlier part that a kept part uses, when that part is left out;
  stored as runs on the part (`given`). [format.md](format.md#parts),
  [site/pages.md](site/pages.md#parts-hidden)
- **`glyph_keys.json`**: glyph names given as data: by outline key (hand keys), frozen names, and names by place.
  [converter/1_reading.md](converter/1_reading.md#the-names-table)
- **Glyph kind**: one distinct (font object, glyph id) of a document, outlined once.
  [converter/1_reading.md](converter/1_reading.md#the-raw-trace)
- **Glyph sheet**: a course's `glyphs.svg`, every glyph its formulas draw, once; put in the page so formulas draw
  their glyphs by `<use>`. [site/rendering.md](site/rendering.md#formulas-and-the-glyph-sheet-mathsjs)
- **Golden placements**: `tests/layout_golden.json`, 531 texts whose placements the layout model must keep to
  0.001 pt. [site/rendering.md](site/rendering.md#tests)
- **Grid move**: an old paper's label columns moved onto the newest paper's measured grid before re-setting.
  [converter/5_assembly.md](converter/5_assembly.md#an-old-papers-grid-move)
- **`GROUP_MIN`**: 0.85, the smallest share of its size a re-set text is set at.
  [converter/5_assembly.md](converter/5_assembly.md#the-fit)

## H

- **Halo**: a white copy of a letter printed under it for contrast; dropped.
  [converter/1_reading.md](converter/1_reading.md#the-readings)
- **Hand files**: the files of hand fixes, each entry with its reason: a course's `index_overrides.json`,
  `credit_overrides.json`, `corrections.json`, `text_overrides.json` and `outlines.json`, and the shared
  `glyph_keys.json`. [courses/adding_a_course.md](courses/adding_a_course.md#rules-throughout)
- **Hang**: a paragraph's hanging indent (`hang`): lines after its first start there, and a `tab` jumps to it.
  [format.md](format.md#text)
- **Harvest**: one paper's measured letter widths, gaps and spaces, read by the font builder.
  [fonts.md](fonts.md#building)
- **Header band**: a page's band of column-title rows, grown to their shading and rules: furniture.
  [converter/1_reading.md](converter/1_reading.md#furniture)
- **Header row** (`ms_head`): the scheme's titles, shading and rules printed over a question's first marking row, as a
  frame of its own. [format.md](format.md#marking-schemes)
- **`hidden.json`**: `site/hidden.json`, the questions and pictures taken off the site at their owners' request
  (`site/hide.py`). [site/overview.md](site/overview.md#taking-something-down)
- **House face**: Trebuchet 2010, the papers' sans since 2016, which sqa-font draws on its widths and kerning. A side
  printed in it is compared in place, never re-set. [converter/1_reading.md](converter/1_reading.md#fonts-and-faces)
- **House fonts**: sqa-font, sqa-code and sqa-serif. [fonts.md](fonts.md#the-families)
- **House form**: labels as the site sets them, whatever the paper printed: "8.", "(c)", "(i)".
  [site/rendering.md](site/rendering.md#marking-schemes-drawn-as-printed-schemejs)
- **House word**: a word of a side in place whose every letter was printed in the house face; the comparison judges it
  whole. [converter/6_checks.md](converter/6_checks.md#words)

## I

- **Identical copy** (`also_in`): a question set again in a later year, listed by hand in
  `classification/identical.json` and left out; the copy kept lists its sources in `also_in`.
  [courses/classification.md](courses/classification.md#the-classification-files)
- **Index**: the converter's second stage, `cli.ts index`, which writes each paper's index file.
  [converter/2_index.md](converter/2_index.md)
- **Index file**: `courses/<c>/index/<paper>.json`, committed: a paper's questions, regions, parts, marks, scheme rows,
  sheets and credits. [converter/2_index.md](converter/2_index.md#the-index-file)
- **Index override**: an `index_overrides.json` entry (a label, marks or a question's number at a place) with its
  required `why`. [converter/2_index.md](converter/2_index.md#overrides)
- **Ink box**: a glyph's exact painted extent from its outline, as opposed to its em box.
  [converter/1_reading.md](converter/1_reading.md#outlines-ink-boxes-and-outline-keys)
- **Ink gap**: the space between two glyphs' ink rather than their boxes; MathType spaces signs, brackets and dots by
  it, and the tuning does too. [site/rendering.md](site/rendering.md#mathjax-tuned-to-mathtype-mjtunejs)
- **Ink top**: the top of the ink a line reaches up to (scripts, fraction bars, tall brackets), where a region starts.
  [converter/2_index.md](converter/2_index.md#the-document-view)
- **Inner space** (`spaces`, `a@1`): answer space inside a piece with more of the piece after it; the builder names
  each `<part>@<n>`. [format.md](format.md#a-piece)
- **In place**: a side printed in the house face, drawn where it printed and compared word by word; the other sides
  are re-set. [converter/6_checks.md](converter/6_checks.md)
- **`in_spec`, on the course**: whether a question fits the current course (yes, partial or no: the classification's
  `on_course`); questions off it are hidden unless asked for.
  [courses/classification.md](courses/classification.md#the-fields), [site/pages.md](site/pages.md#parts-hidden)
- **Item**: a glyph, drawing or picture of the page model.
  [converter/3_structure.md](converter/3_structure.md#inputs-and-outputs)
- **Item statistics**: the shares of candidates right, or of marks gained, that the SQA prints after its schemes;
  they decide challenging where present.
  [courses/classification.md](courses/classification.md#how-candidates-did-reports-and-statistics)

## J

- **`j`, `ja`**: a justified paragraph (its last line only when it would run over) / one with every line justified.
  [format.md](format.md#text)

## K

- **Keeper**: a cut-down request `classify.py` sends every 45 minutes while a batch waits, so the instructions stay
  cached. [courses/classification.md](courses/classification.md#the-model-pass)
- **`kern: 0`**: a paragraph printed without kerning, so set without sqa-font's kerning pairs; hidden data.
  [format.md](format.md#text), [converter/3_structure.md](converter/3_structure.md#kerning)
- **Kind**: a family's type of task a part is (calculation, explanation…), labelled by the model.
  [courses/classification.md](courses/classification.md#the-definitions)

## L

- **Label** (part label): a part's path of printed labels joined by "." (`a`, `a.ii`, `b.ii.A`); labels key the paid
  classification. [format.md](format.md#files-and-ids)
- **Label columns**: an old scheme's narrow columns of bare labels, widened into the answer column for the house
  labels. [converter/5_assembly.md](converter/5_assembly.md#scheme-frames)
- **Layout** (series): `current` (a MARKS column) or `old` (marks in a margin, each question's total under it).
  [courses/adding_a_course.md](courses/adding_a_course.md#2-coursejson)
- **Layout model**: `site/js/core/layout.js`, which places every line and run from its stored breaks with the house
  fonts' metrics, for the site and the converter alike. [site/rendering.md](site/rendering.md#the-layout-model-layoutjs)
- **`lb`, `br`**: see Soft break.
- **Lead-in**: (1) in the format, a part that only groups sub-parts, its marks null ([format.md](format.md#parts));
  (2) in the index, a paragraph under one part's label that sets up the next part, moved to it
  ([converter/2_index.md](converter/2_index.md#parts-and-scheme-rows)).
- **Line** (reading): a row's segments with their scripts attached.
  [converter/1_reading.md](converter/1_reading.md#lines-and-scripts)
- **Line move**: a re-set line's offset from its print, against which its words and formulas are judged.
  [converter/6_checks.md](converter/6_checks.md#words)
- **Lines are data**: every printed line end is stored and the browser never wraps, so unedited text matches the paper
  line for line. [format.md](format.md#the-rules-the-format-serves)

## M

- **Malformed**: what a reader would see broken (lost or doubled content, misread formulas, collisions, structure
  failures), as opposed to spacing or sizes; the review page lists it first.
  [converter/6_checks.md](converter/6_checks.md#the-review-list)
- **Marked part**: what a scheme gives marks to; a question marked whole is the part `q`.
  [courses/classification.md](courses/classification.md#parts-and-questions)
- **Marking row** (`ms[key]`): one marked part's region of the marking instructions as a frame drawn as printed. The
  converter calls it a scheme frame, and the index's region of it a scheme row. [format.md](format.md#marking-schemes)
- **Marks by line**: a scheme marking each line of working (old AH Mathematics); the row's max mark is their sum.
  [converter/5_assembly.md](converter/5_assembly.md#scheme-frames)
- **Marks column**: where a paper prints each part's marks; a scheme's is its Max mark column.
  [converter/2_index.md](converter/2_index.md#the-document-view)
- **MathJax**: the TeX-to-SVG typesetter that draws every formula, tuned to look like MathType.
  [site/rendering.md](site/rendering.md#mathjax-tuned-to-mathtype-mjtunejs)
- **MathLive**: the editor's visual formula field. [site/editor.md](site/editor.md#formulas)
- **Maths cache** (`maths`): a question's typeset formulas, `{key: {w, h, d, svg}}`, keyed by size, own settings and
  LaTeX (`mathsKey`). [format.md](format.md#maths-and-maths_styles)
- **`maths-fine`, `maths-malformed`**: the maths check's codes for a formula failing only by the look's tight marks /
  one a reader would see broken. [converter/6_checks.md](converter/6_checks.md#maths)
- **`maths_model.json`**: paid formula readings kept from an earlier converter, read by nothing.
  [converter/overview.md](converter/overview.md#goals-and-limits)
- **MathType**: the equation editor most of the papers' formulas were set in.
  [converter/4_formulas.md](converter/4_formulas.md#a-documents-equation-style)
- **Max mark column**: the scheme column holding each row's maximum mark, found by its title.
  [converter/5_assembly.md](converter/5_assembly.md#scheme-frames)
- **Measures** (`DocMeasures`): a document's profile, text profile, furniture, totals and footer lines, measured once
  and cached. [converter/1_reading.md](converter/1_reading.md#document-measures)
- **Membership**: each item's piece, by its centre, one piece per item.
  [converter/3_structure.md](converter/3_structure.md#membership)
- **Merged part** (`same`): a part printed in another part's frame because their printed content crosses their
  border; written `{"same": "<first>"}`, drawn and edited with that frame. [format.md](format.md#merged-parts)
- **mjtune**: `site/js/core/mjtune.js`, MathJax's configuration and tuning, shared by the converter and the editor.
  [site/rendering.md](site/rendering.md#mathjax-tuned-to-mathtype-mjtunejs)
- **Mode**: the bar's desktop, tablet or phone layout, set by the app's width (`MODES`).
  [site/pages.md](site/pages.md#the-bar-navjs-navcss)
- **Modified question**: a copy of a bank question, marked by a faint line on its sheet (`ADAPTED`) and listed at the
  end of a built paper's booklets.
  [site/overview.md](site/overview.md#qualifications-scotlands-wording-and-credits)

## N

- **N5**: see AH, H, N5.
- **Names table** (`NameTable`): a course's glyph names from its votes and `glyph_keys.json`; its digest is part of
  the measures' stamp. [converter/1_reading.md](converter/1_reading.md#the-names-table)
- **Naming tool**: `pipeline/tools/names.ts`, which proposes characters for unnamed glyphs by their shape.
  [converter/1_reading.md](converter/1_reading.md#the-naming-tool)
- **Node**: one lazily made, memoised, timed value of the question context.
  [converter/run_and_tools.md](converter/run_and_tools.md#the-question-context)
- **`num`**: a formula's numbers' share of its size: 1 where they are as big as its letters; absent, MathType's 11 pt
  in 12 pt. [format.md](format.md#formula-run)
- **Number edge**: x = 0 of a paper's frames: where a one-digit number starts beside the question's own.
  [converter/5_assembly.md](converter/5_assembly.md#frames)

## O

- **Object id**: `o1`, `o2`…, an object's id within its question, given in reading order by the writer.
  [format.md](format.md#files-and-ids)
- **Off the course** (unit `OFF`): content an older version of a course had that the current one no longer covers.
  [site/pages.md](site/pages.md#parts-hidden), [courses/classification.md](courses/classification.md#the-definitions)
- **`on_course`**: see `in_spec`.
- **`op_ink`, `op_shift`, `bracket`, `surd`**: equation-style fields: operators' ink gaps, operators' place in their
  gap, brackets' ink gaps, and the radical's bar and foot. [format.md](format.md#maths-and-maths_styles)
- **Op, paint number** (`seq`): an op is one device callback in a page's run, numbered in order; a paint op also takes
  the next paint number, which decides what is painted over what.
  [converter/1_reading.md](converter/1_reading.md#the-trace-device)
- **Option group, row keys** (`rowkeys`): a multiple-choice option as a group of its letter slot and what it holds /
  a "which row" table whose rows are the options.
  [converter/5_assembly.md](converter/5_assembly.md#multiple-choice-options)
- **Originals** (`orig`): a frame's printed ink as images, with its slots, drawn in place of the frame in a course
  shown as printed. [format.md](format.md#originals)
- **Outline character**: a character printed as filled paths or a bitmap, read by its shape and accepted on the
  review page's Outlines tab into `outlines.json`.
  [converter/1_reading.md](converter/1_reading.md#outline-characters-and-characters-printed-as-bitmaps)
- **Outline key**: 8 bytes of sha1 over a glyph's outline and advance, the same in every subset of a font.
  [converter/1_reading.md](converter/1_reading.md#outlines-ink-boxes-and-outline-keys)
- **Overlap** (re-setting): two things that reach into each other more than 1 pt deeper after re-setting than in
  print; the reset check's `overlap`. [converter/5_assembly.md](converter/5_assembly.md#overlaps)
- **Owner** (`PAGE`, `PENDING`, `NOBODY`): in the ledger, furniture or outside the question / claimed for an object a
  later step makes / not claimed. [converter/3_structure.md](converter/3_structure.md#the-ledger)
- **Own settings**: a formula's settings fitted to its print and carried on its run: `ss`, `ss2`, `rel`, `bin`,
  `num`, `arrow`, `digits`, `letters`, `sy`, `eq`. [format.md](format.md#formula-run),
  [converter/4_formulas.md](converter/4_formulas.md#a-formulas-own-settings)

## P

- **Page model** (`PageModel`, `DocModel`): a page's named glyphs, drawings, pictures and paint-outs after the
  readings, with lazy rows, lines and rules; built on load, never cached.
  [converter/1_reading.md](converter/1_reading.md#the-page-and-document-model)
- **Paint-out**: an opaque white fill with no stroke, kept apart from drawings; a cover is a rectangular one that hides
  what it is painted over. [converter/1_reading.md](converter/1_reading.md#drawings-paint-outs-and-pictures)
- **Palette roles**: the named colours every colour scheme fills (Base, Mantle, Crust, Surface 0-2…); the stylesheets
  name roles, never colours. [site/pages.md](site/pages.md#colours-and-the-theme-menu)
- **Paper builder**: the site's page for building a paper from bank questions and your own, printed as booklets.
  [site/pages.md](site/pages.md#the-paper-builder)
- **Paper file**: a file carrying a whole paper and the questions of yours it uses (`<title>.paper.json`), kept, shared
  and imported in My library. [format.md](format.md#what-the-browser-keeps-the-bank-format),
  [site/pages.md](site/pages.md#export-keeping-and-sharing)
- **Paper, paper key**: a year's question paper and its marking instructions, named `<folder>_<year>`
  (`modern_2015`): the unit of the index. [format.md](format.md#files-and-ids)
- **Part filter**: a filter on a part's labels (topic, kind, relationships, routine, challenging) that finds questions
  by their parts and hides the parts that do not match. [site/pages.md](site/pages.md#filters)
- **Part tree**: a question's parts and sub-parts with their labels and parents, from the index.
  [converter/2_index.md](converter/2_index.md#part-labels)
- **`perCourse`**: a page's state kept separately for each course.
  [site/overview.md](site/overview.md#addresses-and-routing)
- **`_ph`**: a formula run's printed box, `{w, h, d}` in pt: where the formula is placed, and drawn as a box marked
  missing, before or without a typeset. [format.md](format.md#formula-run)
- **Piece**: one part of a side as printed, made into one frame: on the paper the stem and each part with printed
  content; on the scheme each marking row (`q` for a question marked whole) and the header (`head`).
  [format.md](format.md#a-piece), [converter/3_structure.md](converter/3_structure.md#inputs-and-outputs)
- **Pile**: rows of working, or a choice of words, inside one pair of tall brackets.
  [converter/4_formulas.md](converter/4_formulas.md#the-tree)
- **Place**: where a glyph stands in a formula's structure (`num/sup`, `row0/col1`); it pairs printed and drawn
  glyphs. [converter/4_formulas.md](converter/4_formulas.md#the-tree)
- **Plane**: one grey image of one kind of ink in the comparison: drawn graphics, text and formulas; printed text,
  lines and head. [converter/6_checks.md](converter/6_checks.md#the-planes)
- **Point variant**: a point followed by a variation selector, drawn on another face's advance.
  [converter/4_formulas.md](converter/4_formulas.md#what-install-does)
- **Pool, worker, watchdog**: the converter's worker threads, their recycling, and the per-task time limits.
  [converter/run_and_tools.md](converter/run_and_tools.md#workers-scheduling-and-limits)
- **Practice record**: each question's last try, kept per course in localStorage (`qb-record`).
  [site/overview.md](site/overview.md#what-the-browser-keeps)
- **Prescript**: a script set before its base (a nuclide's ²³⁸₉₂U), printed with `\prescript`.
  [converter/4_formulas.md](converter/4_formulas.md#the-tree)
- **Printed planes**: a frame's print as text and lines, rendered by replay for the comparison, their selections kept
  in the work file. [converter/5_assembly.md](converter/5_assembly.md#writers-figure-files-pictures-originals-printed-planes)
- **Print scale** (`PRINT`): drawings are made at 1 CSS px per pt; 4/3 px per pt shows a question at its printed size.
  [site/rendering.md](site/rendering.md#scaling)
- **Profile**: (1) a document's body face and size, marks and totals columns and code faces
  ([converter/1_reading.md](converter/1_reading.md#profile)); (2) see Course profile.

## Q

- **`q`**: the part label of a question marked whole, and of every multiple-choice question.
  [courses/classification.md](courses/classification.md#parts-and-questions)
- **QS wording** (`QS_WORDS`): Qualifications Scotland's required wording, carried wherever its questions appear.
  [site/overview.md](site/overview.md#qualifications-scotlands-wording-and-credits)
- **Qualifications Scotland**: the body that sets the exams, which replaced the SQA on 1 February 2026; the docs still
  say "the SQA" for the papers and their layout. [courses/subjects.md](courses/subjects.md#permission)
- **Question context** (`QuestionContext`): one question's work as lazy, memoised, timed nodes, shared by every stage.
  [converter/run_and_tools.md](converter/run_and_tools.md#the-question-context)
- **Question id**: `<folder>_<year>_p<part>_q<n>` (`modern_2015_p2_q4`), unique within its course.
  [format.md](format.md#files-and-ids)
- **Question of yours**: a question kept in your browser, a copy or one made from scratch, its id `local-…`.
  [format.md](format.md#what-the-browser-keeps-the-bank-format)
- **QuestionSpec** (spec): the converter's view of a question from its committed index file: its pieces, scheme
  pieces and labels. [converter/2_index.md](converter/2_index.md#the-spec-reader)

## R

- **Raw trace** (`RawDoc`): a PDF's ops, glyphs, paths and pictures as MuPDF reports them, cached once per PDF with
  nothing derived. [converter/1_reading.md](converter/1_reading.md#the-raw-trace)
- **Reading** (glyph reading): a rule that rewrites a page's glyphs after naming them (halos, fake bolds, circled
  numbers, minus signs, harpoons…). [converter/1_reading.md](converter/1_reading.md#the-readings)
- **Re-breaking**: breaking a paragraph's lines again only from the edited line until the breaks meet the stored ones.
  [site/rendering.md](site/rendering.md#re-breaking-rebreakjs)
- **Recipe**: a booklet's pages as a list of steps (`cover`, `sheets`, `section:<k>`, `grid`, `pad`…).
  [site/pages.md](site/pages.md#recipes)
- **Region**: a page and a rectangle on it; a piece is a list of regions.
  [converter/3_structure.md](converter/3_structure.md#inputs-and-outputs)
- **regress**: `pipeline/tools/regress.ts`: snapshots of page models and measures or of a run's results, and their
  differences by value.
  [converter/run_and_tools.md](converter/run_and_tools.md#regress)
- **Relabel parts**: the builder's setting that letters the kept parts again, (a), (b)…, when some are left out.
  [site/pages.md](site/pages.md#the-layout-settings-bdlayout)
- **Relationship**: a line of a course's relationships sheet, data booklet or formulae list that a part uses.
  [courses/classification.md](courses/classification.md#the-definitions)
- **`rel`, `bin`**: a formula's own space either side of its relations / its binary operators, in em.
  [format.md](format.md#formula-run)
- **`replay-drift`** (`REPLAY_DRIFT`): the error when a replayed page's ops differ from its raw trace: the trace is
  stale. [converter/run_and_tools.md](converter/run_and_tools.md#diagnosing-a-failure)
- **Replay, selection**: running a page again through a filter device that sends chosen ops (a selection) on to another
  device: figure files, originals, the comparison's planes. [converter/1_reading.md](converter/1_reading.md#replay)
- **Report, failure code**: a stage's result for a question in the reports database; each failure carries a cause
  code. [converter/6_checks.md](converter/6_checks.md#the-checks)
- **Reports database**: `courses/<c>/pipeline/reports.sqlite`: each question's stage reports, times, comparison and
  review list entry. [converter/run_and_tools.md](converter/run_and_tools.md#the-reports-database)
- **Removed for copyright**: material a published paper has lost, a notice printed in its place; a question without its
  picture is marked `removed` and left out. [converter/2_index.md](converter/2_index.md#removed-for-copyright)
- **Re-set, re-setting**: a side printed in another face than the house face (the old papers, nearly every scheme),
  set again in the house fonts at its printed size (at most 11 pt), each text fitted to its room.
  [converter/5_assembly.md](converter/5_assembly.md#re-setting)
- **`review.json`**: a course's verdicts and outline rejections, written only by the development server; live while
  someone reviews. [converter/6_checks.md](converter/6_checks.md#verdicts-and-digests)
- **Review list** (`todo`): each question's entry per side: the reasons it needs a look (`why`), where they are, its
  malformed list and its digest. [converter/6_checks.md](converter/6_checks.md#the-review-list)
- **Review page**: `tools/devsite/review.html`: each question's print beside its conversion, every flag marked, where
  verdicts are given. [converter/6_checks.md](converter/6_checks.md#the-review-page)
- **Rider**: a slot or text that moves with a line of the text beside it when re-setting moves that line.
  [converter/5_assembly.md](converter/5_assembly.md#baselines-riders-and-compaction)
- **Room**: how far a re-set line may run before something printed beside it.
  [converter/5_assembly.md](converter/5_assembly.md#rooms)
- **Routine**: a part within a grade C candidate's reach; a non-routine one needs what marks out grade A.
  [courses/classification.md](courses/classification.md#the-fields)
- **Row** (reading): a page's glyphs on one baseline (within 0.5 pt) along one direction.
  [converter/1_reading.md](converter/1_reading.md#rows-and-words)
- **Row rule**: a level of horizontal rules spanning a minimum width, mostly drawn: a table's or scheme's row border.
  [converter/2_index.md](converter/2_index.md#the-document-view)
- **RUAE**: English's Reading for Understanding, Analysis and Evaluation, left out of the site.
  [courses/subjects.md](courses/subjects.md#what-the-site-leaves-out)
- **Rule lines**: a page's rule pieces, their chains end to end, and their levels (horizontal rules at one height).
  [converter/1_reading.md](converter/1_reading.md#rule-lines)
- **Run**: a stretch of one style in a paragraph: text (`s`), a formula (`tex`), or a break or a tab.
  [format.md](format.md#text)

## S

- **`--sample`**: `convert`'s every tenth question plus the costliest tenth; `compare`'s every tenth.
  [converter/run_and_tools.md](converter/run_and_tools.md#the-command-line)
- **Scheme**: (1) a marking scheme, the marking instructions ([format.md](format.md#marking-schemes)); (2) on the
  site, a colour scheme, a palette ([site/pages.md](site/pages.md#colours-and-the-theme-menu)).
- **Scheme frame**: see Marking row.
- **Scheme row, scheme area**: in the index, a marked part's region of the scheme / a question's whole area in it.
  [converter/2_index.md](converter/2_index.md#the-scheme)
- **Script level** (`lv`): 0 the base line, +1 a superscript, −1 a subscript, summed along chains.
  [converter/1_reading.md](converter/1_reading.md#lines-and-scripts)
- **Section** (exam): a question's part of the exam: multiple choice or written, Mathematics' calculator or not, or a
  section a course names (Computing Science's Database and Web).
  [site/overview.md](site/overview.md#a-course-on-the-site)
- **Seed**: an item that starts a formula (a construct, an italic maths glyph, stacked scripts…); "maths" items join
  a formula at either end, "between" items only inside one.
  [converter/4_formulas.md](converter/4_formulas.md#which-glyphs-are-maths-kindsof)
- **Series**: one version of a course in `course.json`: a folder and years, with its layout, parts and multiple
  choice. [courses/adding_a_course.md](courses/adding_a_course.md#2-coursejson)
- **Set-up line**: a line naming several questions ("Questions 24 and 25 refer…"), given to the first of them.
  [converter/2_index.md](converter/2_index.md#questions)
- **Share code**: three characters packing a question's folder, year, paper and number, used in share links.
  [site/pages.md](site/pages.md#sharing-sharelink-openlink-share)
- **Shared style**: `shared/mathjax/style.json`, MathType's spacing and sizes for every formula; each document's style
  lies over it. [site/rendering.md](site/rendering.md#mathjax-tuned-to-mathtype-mjtunejs)
- **Sheets** (course sheets): a course's reference pages (data sheet, relationships sheet, data booklet, formulae
  list), shown as vector pages beside Practice and printed in built papers.
  [site/pages.md](site/pages.md#the-sheets-panel-rendersheets)
- **Side**: a question's paper side or its marking-scheme side (`ms`).
  [converter/overview.md](converter/overview.md#what-it-does)
- **Side digest**: a hash of what one side visibly shows, to which a verdict is bound.
  [converter/6_checks.md](converter/6_checks.md#verdicts-and-digests)
- **Side limits**: a big operator's limits set beside it (`\nolimits`) rather than over and under it.
  [converter/4_formulas.md](converter/4_formulas.md#the-tree)
- **Site export** (`export-site`): `cli.ts export-site`, which writes the dataset from the development export, the
  index and the classification. [converter/5_assembly.md](converter/5_assembly.md#the-site-export)
- **Slot**: an object marking where the paper's chrome goes (`num` the question's number, `label`, `marks`, `key` an
  option letter), filled when drawn so built papers renumber and relabel. [format.md](format.md#slot)
- **Snapshot**: a `regress` file of page models and measures, or of a run's results, compared by value.
  [converter/run_and_tools.md](converter/run_and_tools.md#regress)
- **Soft break, forced break** (`lb`, `br`): where a printed line wrapped / a line break by force.
  [format.md](format.md#text)
- **Source**: one PDF, `<folder>_<year>_<paper|ms|supp>` (`modern_2015_ms`). [format.md](format.md#files-and-ids)
- **Special spaces**: sixth, eighth, hair, en and em spaces kept as characters where a gap printed unlike a word
  space. [format.md](format.md#characters)
- **sqa-font, sqa-scheme, sqa-code, sqa-serif**: the site's four font families: text (Trebuchet MS's shapes on Trebuchet
  2010's widths), text printed in Trebuchet MS (the same shapes on its own widths), program code (Courier New's), and what a
  house paper prints in Times. [fonts.md](fonts.md#the-families)
- **`ss`, `ss2`**: a formula's scripts' share of its size / its second-level scripts' share.
  [format.md](format.md#formula-run)
- **Stage**: one of the per-question steps `convert` runs (`spec`, `claims`, `export`, `coverage`, `layout`,
  `spacing`, `structure`, `reset`, `maths`); also each of the converter's six parts, reading to checks.
  [converter/overview.md](converter/overview.md#the-stages-at-a-glance)
- **Stale**: a cached result or comparison whose stamp or key no longer matches what made it; it is made again.
  [converter/run_and_tools.md](converter/run_and_tools.md#caches-and-stamps)
- **Stamp**: a hash of the inputs and code that made a cached record.
  [converter/run_and_tools.md](converter/run_and_tools.md#caches-and-stamps)
- **Stated result**: see Given.
- **Stem**: the text before a question's first part, or the whole of a question without parts or of a multiple-choice
  question. [format.md](format.md#files-and-ids)
- **Steps** (marks): marks printed in parts ("2,2"), kept on a marks slot as `[2, 2]`. [format.md](format.md#slot)
- **Supplementary sheet, spread**: a separate PDF of colour layouts or drawings that a paper's questions use (Graphic
  Communication), shown as vector pages / two of its pages that are one picture across the fold.
  [converter/2_index.md](converter/2_index.md#supplementary-sheets)
- **`sx`, `sy`**: a text run printed scaled horizontally or vertically (InDesign's scale); on a formula, `sy` draws it
  squashed or stretched. [format.md](format.md#text)

## T

- **Taxonomy** (`taxonomy.md`): a course's own classification vocabulary: units and topics, relationships, and what
  routine and challenging look like in it. [courses/classification.md](courses/classification.md#the-definitions)
- **Termes**: MathJax's Times-like font, over which the papers' traced glyphs are laid.
  [site/rendering.md](site/rendering.md#mathjax-tuned-to-mathtype-mjtunejs)
- **Test run, full run**: the paid classification batch over two or three papers first, then the rest.
  [courses/adding_a_course.md](courses/adding_a_course.md#5-the-classification)
- **Test set** (`testset.json`): a course's list of hard questions for `convert --testset`.
  [converter/run_and_tools.md](converter/run_and_tools.md#the-command-line)
- **Text override**: a `text_overrides.json` entry putting back words a printed paper lost, after a named run of a
  piece, or putting right a misprinted run in its place. [converter/5_assembly.md](converter/5_assembly.md#corrections-and-text-overrides)
- **Text profile**: a document's word space, widest space, line step, paragraph step, script share and offset, right
  edge and kerning. [converter/1_reading.md](converter/1_reading.md#text-profile)
- **Theme menu**: the site's palette menu: light, dark or the device's, the colour schemes and the site's font.
  [site/pages.md](site/pages.md#colours-and-the-theme-menu)
- **Topic, unit, skills**: a part's content code from the course's taxonomy (`UNIT.topic`), the unit it belongs to, and
  the `SKILLS` topics it also tests. [courses/classification.md](courses/classification.md#the-definitions)
- **Trace**: (1) a PDF's raw trace ([converter/1_reading.md](converter/1_reading.md#the-raw-trace)); (2) a font made
  by tracing images of a design, `tools/trace_font.py` ([fonts.md](fonts.md#tracing)); (3) rule tracing, the
  `trace(rule, …)` calls that `explain … why` and the census read
  ([converter/overview.md](converter/overview.md#working-on-the-code)).
- **Tracking** (`track`): how much further apart or closer a paragraph's letters printed than the face sets them, in
  thousandths of an em, as InDesign sets it; per paragraph, and a run's own where it differs. Hidden data.
  [format.md](format.md#text), [converter/3_structure.md](converter/3_structure.md#tracking)
- **Trebuchet 2010, Trebuchet MS**: the papers' face since 2016, never traced since its design is protected / the 1998
  design sqa-font traces. [fonts.md](fonts.md#why-traced)
- **Two-column page**: an old paper's page of multiple choice set in two columns.
  [converter/2_index.md](converter/2_index.md#questions)
- **Typing aids**: the editor's conveniences for decimal points, powers, subscripts, minus signs and "× 10".
  [site/editor.md](site/editor.md#text)

## U

- **Unit colour**: each unit's colour on the site, six in turn, grey for a unit with no question on the course.
  [site/overview.md](site/overview.md#a-course-on-the-site)
- **`unknown_faces`**: see Drawn text.
- **Unnamed glyph**: a glyph the PDF's text layer gives no character, named from votes or by hand.
  [converter/1_reading.md](converter/1_reading.md#naming-glyphs)

## V

- **Variant** (variation selector): a sign printed at its second width, stored as the character and U+FE00 (U+FE01
  for a point on Trebuchet MS's advance) and drawn from a glyph of its own. [format.md](format.md#characters),
  [fonts.md](fonts.md#signs-printed-at-two-widths)
- **Verdict**: a reviewer's OK or Wrong on one side; it holds while the side's digest is unchanged.
  [converter/6_checks.md](converter/6_checks.md#verdicts-and-digests)
- **Version** (editor): one of the last 10 saves of a question of yours.
  [site/editor.md](site/editor.md#original-and-versions)
- **Versioned fetch** (`?v=`): a hash of its content on every file the page fetches, so it can be cached for a year.
  [site/overview.md](site/overview.md#the-build)
- **Vinculum**: a radical's bar. [converter/4_formulas.md](converter/4_formulas.md#what-install-does)
- **Vocabulary**: `shared/vocabulary.json`, the papers' structural words, phrases and patterns and the face table, as
  data. [converter/1_reading.md](converter/1_reading.md#the-vocabulary)
- **Votes, voters**: the characters a course's documents name each outline key with / the reference PDFs in
  `shared/font_sources/` that vote too. [converter/1_reading.md](converter/1_reading.md#votes)

## W

- **Widest word space**: a document's measured limit for prose spaces; a wider gap cuts a chunk.
  [converter/1_reading.md](converter/1_reading.md#text-profile)
- **Word**: a run of a row's glyphs between spaces, or gaps over 0.2 em.
  [converter/1_reading.md](converter/1_reading.md#rows-and-words)
- **Work file**: `q/<id>.work.json`, what each question was made from (printed boxes, letters and faces, replay
  selections, the re-set report), read by the checks and tools, never by the site.
  [converter/5_assembly.md](converter/5_assembly.md#the-work-file)
- **Working note**: "Space for working (and answer)" printed over an answer space, claimed as a note, not text.
  [converter/3_structure.md](converter/3_structure.md#answer-space-and-working-notes)
