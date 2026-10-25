# The converter

How every question of a course's past papers becomes the format of `docs/data_format.md`: text, maths, drawings and
tables placed where the paper prints them, checked against the original. `tools/convert.py` is its command line,
`tools/converter/` the package.

This is the Python converter, whose export the site serves today. It is frozen (tag `python-final`) as the oracle for
its TypeScript replacement in `pipeline/` (`docs/typescript_rewrite.md`; the design in `docs/rewrite/design/`), which
converts and compares the nine courses without formulas already. This file is rewritten for the new pipeline at the
cut-over (stage 5).

## Goals and limits

- **Output**: a development export, `courses/<course>/review/site/q/<id>.json` with its drawing files, for each of
  the course's distinct questions (the catalogue after `merge_identical`), laid out so the site's renderer reproduces
  the original: positions exact; within a line, kerning only for pairs seen in the papers; maths in MathJax's
  Times-style font. `tools/export_site.py` turns it into the site's dataset.
- **Proof**: automatic checks and a comparison with the original clear whatever is certainly right; the review page
  (`tools/devsite/review.html`) shows the rest.
- **General rules only**: no code for one question. A wrong object no rule can fix is a fix by hand, not code.
- **Deterministic**: the same inputs give byte-identical output, so a re-run shows only real changes.
- **Fast enough to iterate**: the 1/10 sample in under a minute warm, every question of Higher Physics in about four
  minutes from cold caches, any question on its own.
- **Course-independent**: what is true of SQA documents in general is a rule; what is true of one course comes from
  its folder (`course.json`: series, multiple-choice letters) or is measured per document (the profile).

## Inputs

- The papers and schemes: `courses/<course>/papers/<folder>/<year>_{paper,ms}.pdf`.
- The indexes (`tools/questions.py`, `marking.py`, `parts.py`): each question's number box and regions; each part's
  regions and printed label box; each scheme's multiple-choice answers and each written question's marking rows. A
  part's regions include its trailing blank answer space; marking rows split over pages are rare and their
  continuation regions are blank strips.
- The classification (`classification/<paper>.json`, through `tools/catalogue.py`), for each question's marks and
  parts.
- `sqa-font`, `sqa-code` (the code family, on sqa-font's baselines) and their metrics (`site/fonts/metrics.json`),
  written by `tools/sqa_font.py` from the traced fonts (`docs/fonts.md`).
- The MathJax tuning (`shared/mathjax/`: `style.json` from `tools/fit_mathjax.py`, `glyphs.json` from
  `tools/mathjax_glyphs.py`).

## Code layout

```
tools/convert.py           python tools/convert.py [ids…|--testset|--sample|--all|--failed] [--stage S|S,T|all]
                           [--limit s] [--force]; --stage names, compare or maths-model (paid: a batch) alone
tools/regress.py           snapshots of a run's output and the differences from one (below, "Checking a change")
tools/explain.py           one question as the converter reads it, in text: pieces, texts with their formulas, each
                           formula's reading, size, glyphs and verdict, the marking pieces' tables (below, "Running")
tools/vocabulary.py        what the papers print that is structure, not content: part labels' ranges, tables' column
                           titles, the margin note (read by the index tools and the converter alike)
tools/converter/
  spec.py        a question's pieces and frames, label boxes, number box, scheme rows (from the indexes)
  page.py        a page's raw material, read once and cached: glyphs, drawings, pictures; `kept`, the per-document
                 measures kept on disk
  names.py       naming glyphs the PDF cannot name (U+FFFD, control and private-use codes), from their outlines
  profile.py     a document's measured typography (body face and size, number edge, marks columns)
  textprofile.py a document's measured text spacing (word space, widest space, line and paragraph steps, scripts,
                 kerning, the column's right edge)
  furniture.py   page furniture, fixed phrases, answer space, totals
  slots.py       printed numbers, labels and marks -> slots
  geometry.py    the box tests the stages share
  symbols.py     the Symbol encoding, bracket pieces, the canonical forms the checks compare
  faces.py       what each font is for (text, maths, Symbol, dingbats), by family; HOUSE, the house font
  lines.py       glyphs -> baseline rows (scripts attached, rotated text by its own direction) -> chunks -> words
  maths.py       formulas: which glyphs and rules form one (fractions, roots drawn or set as √, tall brackets)
  tex.py         a formula's LaTeX, and where each of its glyphs must land in MathJax's structure
  maths_model.py the maths fallback (answers by hand and by the model) and the one choice of a formula's LaTeX
  mathjax.py     MathJax for the converter: one node process per run, results kept on disk at size 1
  spacing.py     a formula's own spacing: the space about its relations and binary operators fitted to the print
  runs.py        chunks -> runs (style, scripts, sizes, colour, symbols, decimal points, ligatures)
  tables.py      ruled grids -> table objects (the schemes' included)
  answers.py     ruled answer space (answer lines, empty boxes) and working space -> a part's space and its style
  options.py     multiple-choice options -> option groups; "which row" tables
  figures.py     drawings and pictures -> figure groups with their labels
  sections.py    lines -> text sections, paragraphs, soft and hard breaks, alignment
  layout.py      the layout model: the Python twin of site/js/core/layout.js
  reset.py       re-setting documents not in the house font, as a transform checked by invariants
  scheme.py      marking pieces -> the scheme as printed (each piece's max mark, old totals left out, the header)
  assemble.py    objects -> the question file: pieces, ids, `from` boxes, style, metadata, givens as runs
  drawings.py    a figure's drawing file (SVG, or PNG for a heavy figure) and its check, kept on disk
  originals.py   a course shown as printed: each frame's original (its ink as an SVG, its slots where printed)
  store.py       results kept on disk between runs (SQLite), each stamped by the code and files that make it
  checks.py      the automatic checks
  compare.py     the comparison with the original
  export.py      a question -> the development export (maths cache, drawing files, originals)
  review.py      the review page's list and the originals it shows
tools/mathcheck.mjs        MathJax 4 under Node: LaTeX -> SVG, box and glyph list (--serve: one process for a run),
                           tuned by site/js/core/mjtune.js (the editor's MathJax is tuned by the same module)
tools/shoot.mjs            the comparison's screenshots: pieces.html in Playwright's Chromium, one PNG per piece
tools/serve.py             the development server (localhost): the review page, its originals and verdicts
tools/devsite/pieces.html  draws development-export pieces (the comparison's page)
tools/devsite/review.html  the review page
tools/tests/               pytest units and the layout fixtures shared with Node
```

## Data inside the converter

- **Glyph**: character, font, role (`body`, `maths`, `symbol`, `furniture`), bold and italic (from the font
  descriptor flags, `flags & 2` for italic, never from the name alone: MathType's `F1` is upright in one paper and
  italic in another), size, colour, direction, origin, advance end, box, content-stream order, page. Invisible text
  is skipped; white text over pictures is content. Characters the PDF cannot name are named by `names.py`; Symbol
  encodings and private-use codes mapped (MT Extra's in its own encoding: its 0x26 is the dot accent, not Symbol's
  "&"; its 0x6F the ring old 2007 sets a degree sign with; the Royal Society of Chemistry's font, Higher Chemistry's
  equation arrows from 2015, its "Ý" and "∏" the equilibrium arrow ⇌ and its "↓" the arrow →: `symbols._RSC`); a
  ligature split into its letters sharing its width (where MuPDF gives a ligature's later letters no width at its
  start, as in the Imprint papers' "fl" and "fi", they are placed at its end: no gap opens before the next letter);
  a ligature with no character of its own, named by hand as Adobe names one ("t_i", Calibri's: `shared/glyph_names.json`),
  set apart into its letters, their shares of its width as sqa-font's widths have them (Higher Computing Science 2023's
  wireframe notes). A tab character (U+0009) stays a tab, from the text layer where the trace gives it as a space (a
  code listing's "Line 24" before its statement: N5 Computing Science 2025 Q12).
  Characters are kept as printed (· and ∙ both stay); the checks compare canonical forms. A few glyphs are read for
  what they print: an en dash half as large again as the text either side is a minus at the text's size (the 2015
  papers' "X – Y"; between digits, a range, an en dash at that size); Symbol's arrow extender "⏐" standing alone is a bar "|" on its neighbours' baseline (old AH
  Chemistry's cell notation, old AH Mathematics' "⏐f(x + h)⏐"); a superior sign named by hand ("⁻", "⁺") is the sign
  as a superscript (Higher Chemistry 2016's "F⁻" in a table: `page.SUPERIOR`); an equilibrium arrow drawn in two rows
  of MT Extra's pieces ("⎯⎯⇀" over "↽⎯⎯") is one ⇌ in the text beside it (old AH Chemistry 2009 Q14); one or two
  digits centred in a circle drawn round them (0.9-1.75 em across: a step's number, AH Chemistry's "bring about step
  ③" and its reaction schemes) are one circled number ① to ⑳, which `sqa-font` draws circle and all, centred where
  the circle printed, the circle its drawing (`ring`: the text claims it, never a figure, and a formula holding the
  number takes it); one printed as a character (ZapfDingbats, Wingdings: larger than its text and lower) is set at
  the size and on the baseline of the text beside it, or alone at the size that keeps its width (`page._circled`,
  `page._printed_circled`). A Greek capital drawn as a Latin one (Η, Ο, Μ…) in a word of Latin letters or digits is
  the Latin letter it was typed for (Higher Chemistry 2022's "7Η₂Ο", "Μg(s)"; a Symbol "Ε" for an energy E).
- **Glyph names** (`names.py`): a table from glyph outline key to character, built per course from every subset's
  traced glyphs and cached. Fallbacks in order: the glyph name in the font program; an installed copy of the font
  (Symbol, Wingdings, MT Extra, Times, Arial, Trebuchet, Calibri, Cambria) by outline key, then by drawn shape; then
  `shared/glyph_names.json` (every course's: an outline key is a font's glyph wherever it is used), named by hand by
  outline key. A glyph whose outline is one of MT Extra's (the installed copy, by its glyph names) is that character
  whatever its code says: MathType's anonymous subsets ("CIDFont+F2") code MT Extra's glyphs as Symbol's, so AH
  Mathematics 2024 P2 Q14's vector arrow over "AB", MT Extra's extender and head, read "υυρ", and its ℝ "ϒ". A
  Wingdings code (1, 2 or 3) its table in `symbols.py` lacks is unnamed, never read as Symbol's (Higher Graphic
  Communication 2025's ★ had read "↔", Symbol's 0xAB, its ⬟ "À"), and an installed Wingdings names only the outlines
  its table knows. A document's pages are read again when those tables change (`page._stamp`). A glyph
  still unnamed fails coverage. A glyph with ink that the PDF codes as what prints nothing (a
  space, a format or other default-ignorable code: the 2018 and 2020 AH papers' decimal points coded U+200B, a
  zero-width space, so "1·31" showed as "131") is unnamed too, and nothing is named so: a font program's glyph name
  or an installed font's code for an outline never names a glyph with a code that prints nothing
  (`symbols.blank_code`). Those points' outlines cannot be read (their subset is not found: every such glyph gets
  the same empty outline key, which an installed font's zero-width glyphs match), so `shared/glyph_names.json` names
  them by place ("positions"), as it does Higher 2018 Q11's "7" (option C's ⁹⁷₄₀Zr, read "⁹₄₀Zr" before).
- **Drawing items**: rules (straight horizontal or vertical lines, thin boxes), shapes (curves, diagonals, filled
  paths), pictures. White boxes dropped.
- **Row**: the glyphs on one baseline along their direction (origins within 0.5 pt), scripts attached. Rotated
  glyphs are grouped along their own direction first.
- **Chunk**: a run of a row's glyphs with no gap wider than the document's widest word space and no vertical rule
  between them, nor a slanted stroke in a gap of a third of an em or more (a structural formula's bond: Higher
  Chemistry 2016 Q6's "CH₂" and "CH" either side of one; never a slash read as a character, a stroke inside a formula
  or a root sign drawn in text, found by its stroke rising to a vinculum's start). InDesign writes a tab as a space followed by a jump, so a jump after a space also cuts a chunk, and a
  printed tab character always does, however short its jump (a code listing's "Line 24", its statement 0.36 em on); after
  a label ("•", "I", "1.") any jump beyond a word space does, and the label, a `tab` run and the text become one
  hanging paragraph. A line whose spaces are all alike is justified and keeps them up to 1 em; a code face's spaces
  (0.6 em, Courier's) never count, nor make a line of code a justified one. In a multiple-choice
  question, an option's letter at a line's start is its own chunk after a jump with no space glyph where the line's
  words have theirs, or before text starting where another line of the region starts: the old papers' options are
  justified lines whose word spaces stretch as wide as the tab after their letter (old Higher Chemistry 2010 Q4's "D
  the minimum kinetic energy …"; old Higher Physics 2007 Q12 and 2009 Q3, whose letters were lost before).
- **Spaces**: InDesign's fixed spaces narrower than a word space (sixth, thin, hair: "m s⁻¹" has a sixth space) are
  kept as those characters; `sqa-font` has them at InDesign's widths. So are an en or em space after an equation's
  arrow or its plus on the line (never a raised charge's): Higher Chemistry sets its equations so, "2AlCl₃(aq) +
  3K₂CO₃(aq) → Al₂(CO₃)₃(s)". Words placed apart with no space glyph between them get a space back, after a script too
  (at its base's size: "cm³ of", "1s² 2s² 2p⁶"). In a formula, a sign opening it and set apart from what follows keeps
  that gap (`+\ \tfrac{7}{2}`: MathJax spaces a leading sign by nothing; Higher Chemistry 2016 Q16's "+ ⁷⁄₂O₂").
  In a paper printed in the house font, MathType's padding beside an inline formula (a word space and 0.08-0.6 em
  more, or a gap against a stop) is kept as the fixed spaces that fit (`runs.PADDING`: AH Mathematics' "Find dy/dx in
  terms of t.", 0.24 em before its fraction), so its lines keep their printed width; a re-set paper's are not. The
  padding is what the gap holds past the line's own word space where a justified line stretched it (the space glyph's
  width else, and where the line's other spaces are narrower, a unit's "m s⁻¹"): measured past the glyph's width, a
  justified line's stretch went into the fixed spaces, which the browser does not stretch, and the line's words drifted
  left of their print by a third of a point a space (Higher Physics' word findings 262 -> 133, AH Mathematics' 313 ->
  256, the layout check unchanged). A
  space takes its own glyph's face: one in a code face is one space (sqa-code's is Courier's), a word space after a
  name set in code is the text's ("the `Order` class": AH Computing Science 2025 Q3).
- **Code**: text in a monospaced face (Courier New, Consolas: `faces.CODE`) is code, a run `{"font": "code"}` the
  site sets in `sqa-code` (Computing Science's programs, SQL, HTML and CSS, its "Line n" listings, names in a
  sentence). A course's older papers may print code in another face (course.json `code_faces`: Computing Science
  2014-2017's Times): where a document prints at least `profile.OLD_CODE_MIN` letters of it at one size, more than it
  prints in Courier, that face at that size is code (`profile`'s `code_size`: its listings, their "Line n", names in a
  sentence, a quicksort's steps), at other sizes text (a form drawn as a browser shows it: AH 2017 Q2's, N5 2017-19's
  mock pages beside their Courier listings). Code printed in Times is a run `{"font": "serif"}` the site sets in
  `sqa-serif` (Times New Roman's design, traced: docs/fonts.md), at the widths it printed at (`faces.code_font`; the
  user's choice over sqa-code, whose wider lines had to be set smaller), so these papers are not re-set. Such a face
  is never maths.
- **Hidden content**: glyphs the text layer drops (clipped away), drawings their clips hide and white text on white
  paper are not content.
- **Object**: the format's objects in the piece's frame, each with `from`, its box before re-setting. Coordinates are
  rounded to 0.01 pt.

## Stages

### Spec (`spec.py`)

- **Pieces**: multiple choice -> one piece (`stem`) from the question's segments. Written -> `stem` plus one piece
  per part that prints text; a written question without parts -> one `stem` and `parts: []`.
- **Marking pieces**: one per scheme row with regions, keyed by its part (which may be a parent: old Higher 2015 Q26's
  row belongs to (b)(ii)); a question without parts takes its row from the scheme index (`q`).
- **Frames**: x = 0 at the document's question-number edge (marking pieces: the table's left rule); `w` to the
  column's right edge (or the table's right rule); y = 0 at the top of the first line's box as the layout model
  computes it. A second region (a page break) is stacked under the first at the paragraph step, its offset kept in
  `source` as `dy`.
- **Bands no index region covers**: on a page a piece runs on to, the band under a "(continued)" heading goes to that
  piece, joined to its region below when the piece has one there (a figure set beside the heading reaches into the
  band: AH 2020 Q16's graph); a band under 10 pt above a scheme's first row is the top of that row's line (the old AH
  schemes rule no rows: a fraction's numerator over the label's line).
- **A part's boundary over what the next part prints**: an item just above a boundary between two parts (within 14 pt;
  a glyph, or a drawing no taller than one), alone on its line in the part above and touching the ink of the part
  below, takes the boundary up above it (AH 2019's formulas drawn as outlines: the "2" of Q5 (b)'s d²y/dx², set higher
  than the index's boundary, went with (a) and stood alone between the parts once drawn apart; Q1 and Q4 too, nothing
  in the other courses).

### Pages, names and profile (`page.py`, `names.py`, `profile.py`, `textprofile.py`)

`page.py` reads each page once and caches it; a document's derived measures (profile, text profile, furniture) are
kept on disk too, made again when the PDF, its words or the code they import change. The profile measures each
document from all its pages, so no later stage carries a fixed size or gap: body face and size and the faces in the
maths role; the line step (InDesign leads each line by 1.2 × the largest size on it: 13.2 pt for 11 pt lines, 14.4
for lines holding a 12 pt variable; Word schemes step 12.7-12.9), hence `lf` and `ps`; word gap and widest word
space; script size and offset; the symbol-to-body size ratio (Symbol × at 12 pt in 11 pt text); per page the
column's text edges, its right edge, the marks column and the totals beside it; the decimal point it prints; whether
its text is justified. A picture's box is what its clip shows (the tightest clip window in force between the drawings
painted before and after it, when it shows a quarter of it or more: AH 2023 P1 Q2's photograph is placed whole and
clipped to a band, its box starting above the page); a window is the picture's own when it is no other picture's
frame: a window lying mostly (`OWN`) on another picture, more than on this one, is that
one's (Higher Graphic Communication 2024 Q2's tonearm, painted over a record's photograph, was cut to its frame); a
window reaching past the picture onto nothing else is still its own (a formula's line clipping MathType's masked
bracket images, AH Mathematics 2019's schemes). A glyph printed twice at one origin at sizes within 15% (`OVERPRINT`: a "66" in
a drawn circle, bold made by overprinting) is one glyph. A Symbol font's characters read as accented Latin letters are
its own (Symbol has none: "ê" is the bracket piece ⎢, revised AH 2014's scheme).

### Furniture and slots (`furniture.py`, `slots.py`)

- **Removed**: text repeated at the same place on many pages (headers, page numbers, "[Turn over", barcodes, "DO NOT
  WRITE IN THIS MARGIN", "MARKS"), the sciences' "Space for working and answer" (reason "working note", read again
  for the answer space), fixed phrases ("Turn over" alone, unbracketed: Higher Chemistry 2026 P2 Q7, "(continued)",
  "[BLANK PAGE]",
  "[END OF …]", "(An additional diagram, if required, can be found on page 38.)", a section's heading and the bold
  instructions under it, the heading's second line "— 55 marks" too (Computing Science's long section names), never a
  marking table's column titles), the blank answer space and question totals (the old
  papers' bold "(8)" right of the part marks; National 5 2014's "Total marks 8" under a question's last part; the old
  schemes' total in the outer margin), each total checked to equal its parts' marks. A scheme's column titles (a row
  of header words) are its header where they stand side by side, at a page's top, or as a title's second line under
  them; a lone one lower down is a row's heading and stays (old AH Mathematics 2019 Q17 (c)(iii)'s "Notes", printed
  without its colon). Also Word's object mark (U+FFFC, an "OBJ" box printed in Higher Chemistry 2024's scheme), old
  Higher Chemistry's "Candidates are reminded that the answer sheet MUST be returned INSIDE / the front cover of this
  answer book." to its full stop, and a question paper's margin-column rules (long upright rules in a side margin at
  one place across the page on three pages or more, however far each runs: old Higher Chemistry's marks column) with
  the short rules from one to another that box its marks. A scheme's column titles repeated at a page's top ("Question
  | Expected Answer(s) | Max Mark | Additional Guidance", Computing Science 2016-2017) are its header: their words are
  `vocabulary.HEADER_WORDS`. A paper's acknowledgements, from "Acknowledgement(s) (of copyright)" on its last page to
  the footer, are furniture (`acknowledgements`); headings and totals set with a horizontal bar (U+2015: "SECTION 1 ―
  60 marks", Design and Manufacture) are read as with a dash. A sentence (six words or more) printed lower on a page too
  is never repeated furniture though it heads several pages (AH D&M's "An answer which falls into these categories …"
  over its band tables); a bold "OR" just over a question's number is a choice between questions (`choice`).
- **`space`**: each part's blank answer space (pt); about 0 where the paper had none (the old papers were answered in
  a separate booklet).
- **Ruled answer space** (`answers.py`, course.json `"answer_space": "ruled"`: Computing Science; the sciences leave
  theirs blank and their diagrams have long black lines): blank black rules reaching the writing area's right edge
  (three quarters of the page and more), one under another, none written on, labelled ("Mantissa ____") or framed (a
  mock web page's rules are grey and inside its frame), and empty boxes as wide (a stroked rectangle, or four rules
  joined at their ends; one holding anything, a CSS rule to complete, is a template) are answer space, never a
  figure: the part's own where nothing of its piece follows (its `space` ends 24.85 pt under its last line or its
  box, and a next page's sliver adds nothing; `space_style` says how it is ruled), else a space inside the piece
  (`spaces`: from a line's gap, the text's size, under the content above to the content below). So is the blank
  under a working note where more of the part follows: Computing Science's "Space for working" (Higher's
  floating-point questions, the answer's template under it), set apart as a text of its own where it is its text's
  last paragraph (2019 Q4, 2022 Q2) and going with its space (`note`: where it starts), and the sciences' "Space for
  working and answer" (furniture: the space from a line's gap under the content above). A space inside a piece is
  only made where nothing stands beside its blank (a figure beside it would be cut in two). A "[BLANK PAGE]" between
  two questions is neither's (`questions.py`).
- **Slots**: the question number (`num`), each printed part label (`label`), each part mark in the marks column
  (`marks`), the option letters (`key`); in a scheme the number and labels where printed (their cells) and a `marks`
  slot fed by the Max mark column (modern) or the inner margin (old and revised). A multiple-choice question prints no marks,
  and a digit smaller than the text is a script, never a mark (N5 2014 Q3's "A₂?" at the marks column's edge). A part
  mark stands at least 1.5 em from the text before it on its row; one set closer (National 5 2014 Q3(b)(ii)'s "3", as
  close as that paper's question totals) is named in the course's `parts_overrides.json` (`"marks": [[page, y]]`).
  A part's mark printed at the foot of its answer space, over 20 pt under everything else in its region (old and
  Revised Higher Chemistry), is set beside the part's last content, so the blank between is its answer space
  (`space`), not its content (`assemble._marks_up`).
  A label printed for several parts at once ("(b)(i)" over a scheme's row b.i, "(b)(ii)" over b.ii) is a slot per
  part, each on its own glyphs (the parts from the row's key).
  A question with parts prints no mark for its stem: a mark at the stem's last line is the part's starting just below
  it, when that part prints none (old AH 2013 Q7's "1" set a line above "(a)"). A part mark may print its steps'
  marks ("2,2": old AH Mathematics 2008 Q15 (a)), summed for the part; the site shows them as printed while they add
  up to the part's marks. A mark printed on a parent's line is its first sub-part's when that prints none (Higher
  Graphic Communication 2026 Q1 (h): "State the name of the crop … 2" over "(i) Image 1 / Image 2", then "(ii) Describe
  … 2"), as the facts read it.

### Lines, runs and maths (`lines.py`, `runs.py`, `maths.py`, `tex.py`)

- **Rows and scripts**: a smaller glyph on another baseline whose box overlaps a base glyph's is its superscript or
  subscript (a sign or bracket piece is never a base; a script is smaller than its base). Nuclear prescripts are
  written `\prescript{208}{82}{\mathrm{Pb}}` (mathtools: the numbers flush right against the symbol, as printed).
  MathType writes a line's scripts in one run, so glyphs are ordered by x, never merged by content order across a gap.
  Small letters or digits on a letter's own baseline right after it, not lowered, are its subscript too (the 2016 AH
  scheme's "T_kelvin = b/λ_peak", the words at 0.58 of the letters); they never set the formula's size. A big operator
  (∫ ∑ ∏ ∮) on a baseline of its own, 1.2 times its row's size or more and up to 0.45 em lower (MathType centres its
  1.5 em ∫ on the axis), with nothing of its own row beside it, joins the row it stands against, on its baseline (old
  2007 scheme Q1's "∫ds = ∫(u + at)·dt", the modern schemes' "s = ∫ v.dt"): left on its own line it was an object of
  its own, which the re-set text ran over. Brackets alone on a baseline of their own, up to 0.25 em off a row and
  beside it (MathType sets them larger and lower: 0.2 em round 2026's "(∫ v.dt)"), join that row the same way.
- **What is maths**: real formulas only (a cluster of glyphs in maths fonts with what binds them: fraction bars,
  roots, tall brackets, stacked indices, and the body-font digits and operators inside it) and variables. Text set as
  text stays text, Symbol characters included; a Symbol glyph joins a formula only between maths glyphs or inside a
  construct. A course whose papers set no formulas (course.json `"formulas": false`: Computing Science, whose text over
  a rule over text is a box of a UML class, an entity or a structure diagram, never a fraction) has none.
- **MathType's glyphs**: two or more glyphs of a maths face together are a formula ("3.00 × 10⁸"); one alone (a
  unit's Ω, a ½) is text. A formula never starts or ends inside a number, nor leaves a bracket it opened, and a bold
  digit or bracket is never a formula's (a scheme's mark "(1)" set just after its working: AH 2020 Q7 (b)(i)).
- **Italic**: a run is maths when it is a single letter (with its scripts) inside upright text, or a formula; longer
  italic words are emphasis (the old schemes' "0 marks", "deduct ½ mark").
- **Sizes**: a formula's size is its maths glyphs' on its line (an arrow a scheme prints large does not count: N5
  2014's "88 → 44 → 22"), else its fractions' and roots' full-size glyphs' (never a fraction's own median: 1/36's is
  its digits'); maths and symbol runs keep their printed size (inline variables are Times italic at 12 pt in 11 pt
  text); the old schemes' scaled MathType working keeps its scale. Numbers nearer its letters' size than MathType's
  11 pt in 12 pt (most schemes': the 2025 scheme's θ, = and digits all at 11.81 pt) give the formula `num`: 1.0.
- **LaTeX**: glyphs in x order with their script levels; fractions from the bars (solid rules: a dashed line is a
  diagram's, N5 2025 P2 Q14's layer lines between its labels; numerator on the bar, denominator under it; narrower bars
  first; each part ends within its bar, a quarter em past it at most (a part typed with spaces: old 2007 Q10's "λℓ" over
  "2d"), its run along its row ending at a relation or operator sign and never taking a mark: so an old scheme's
  underlined numerator over a line of its own is a fraction, "= λ" over "2", "E = -GMm" over "r", and the "(½)" on a
  denominator's line under a long bar is not the denominator's; each part holds a letter or digit (a bracket's piece
  over the next line's d̄ is no numerator: Higher 2024 scheme Q8; nor is a step's circled number over or under a line: a
  reaction's arrow and its conditions, AH Chemistry 2016 Q8's "Step ①" over "AlCl₃"); a rule with another at its height
  an em or less from an end, the line above it running on over the gap, is an underline broken at its spaces, no bar:
  old Higher 2013 Q30's "1·00 × 10⁻⁴" over "3·142 × 10⁻¹⁹" stays as printed rather than become a fraction of its first
  pieces, while fractions side by side, "a/3 + b/2", "1/2π √(k/m)", have nothing on their numerators' line between them;
  a denominator is its first line under the bar, found by its full-size letters and digits, with what is set into that
  line or reaches well into it (a tall bracket and the lines it holds: N5 2023 Q10's "1/((2.0 × 10⁻⁴)/9)"): the line
  under it is never the denominator's, though within DEN of the body size (2026 AH scheme Q13's working set at 7 pt, its
  "W = QV" under a denominator); a part's own row is the one nearest the bar not set as scripts after a larger glyph,
  and a row further off joins it only within 0.75 em of the last joined (`maths.LINKED`: a script, what stands beside a
  fraction in it) or with another bar between it and the own row (a fraction in the part): a line of working above a
  numerator or an evaluation's limit under a denominator stays out (old AH 2010 scheme Q12's "x = p/q − 2" over "= (p −
  2q)/q", 0.88 em apart; 2017 AH scheme Q6's ½ over its 0); a glyph hanging from another bar is never a part's script
  (old AH 2011 scheme Q3's small "dy/dx" over the next line's "2x")); constructs that share a glyph or drawing, or whose
  boxes overlap by a quarter of the lower's height, are one formula (a fraction in a bracket), never two lines of
  working whose glyphs' em boxes touch; roots from a bar with a stroke, or a "√" glyph over what follows; tall brackets
  as `\left( … \right)` (pieces stacked at one x, a new bracket starting at a top piece under a finished one: brackets
  set one under the other), one with no partner in its formula (an evaluation's "[" whose "]" ends the next line's, a
  brace by two lines: old AH 2011 scheme Q2) and a drawn bar at TeX's fixed size nearest its printed height (`\Bigl[`,
  `\Biggr\}`, `\bigl|`: the heights MathJax draws them, `tex.DRAWN`), else plain; a letter printed bold as `\mathbf{}`,
  `\boldsymbol{}` where italic (vectors' i, j, k: 2016 AH scheme Q14); MathType's accents (MT Extra's dot, hat, tilde,
  arrow) set over a glyph as `\dot{H}`, the glyph maths however it is set; Greek and symbols by their Unicode names;
  italic letters as variables, upright multi-letter runs as `\mathrm{}`; a drawn inline arrow as `\rightarrow`, one
  printed long (its head after Symbol's shaft pieces "⎯") as `\longrightarrow`; function names as `\sin` and the like. A
  full-size bracket is never a script, however low it sits (N5 2026 scheme Q12's "(" 0.16 em under its "E"). A ∫ or ∑
  larger than its line's text is a big operator, its limits the small glyphs set over and under it
  (`\mathop{\displaystyle\int}\limits_{0}^{8.0}`: the AH schemes' "s = ∫₀⁸ v dt"; taken out of the line first, as a
  glyph it would have set the line's size and made its text scripts). MathType sets ∑ and ∫ at 1.5 em of their line
  (every one in Symbol, all four courses); in display style, the rest of the formula as it was, MathJax draws Symbol's
  own shape at that size (`mathjax_glyphs.py`'s "largeop"), where its text style's were 0.65 of the height. A straight
  quote is `\text{"}` (in maths " is a double prime: AH 2019's "Δy" in quotes).
- **Drawn characters**: the strokes at a vinculum's left end are its √, with the strokes chained to its foot (the
  old AH schemes draw a tick, a down-stroke and the up-stroke with the vinculum apart; a level line one of those paths
  holds besides is a bar of its own: the fraction under the vinculum) and the strokes inside a sign also filled as one
  outline (AH 2025-2026: one sign, not a root of a root); a narrow curved shape beside a formula is a bracket; an
upright stroke a character tall (0.8 to 3 em of the glyphs beside it) beside a letter or digit, meeting no other
drawing (a graph's grid lines stand by its labels: N5 2024 P2 Q1) and paired with another on its line, is a
modulus's bar (2016 AH scheme Q13's "ln|x + 4|"; MathType draws them), seeding a formula, sized by its printed height
(below); upright strokes a line tall with nothing across them are no table's rules (2016 scheme Q14's "|d₁| = √74,
|d₂| = √14" made a four-column table); a stroke
  along a rising diagonal is a slash, one through a single letter's or digit's middle (2 em long at most) cancels it,
  `\cancel{m}` (old 2007 scheme Q3's "½ m̸v² = GMm̸/r"; a struck letter is always maths); a short rule just above
  a letter is an overline (`\bar`), unless something stands on it: text sitting on it (an underlined word), or a row
  just over it (its font's box within half an em) and within its length (a numerator); a line above running on past
  it stands on nothing of its (N5 2018 scheme Q2's "s = v̄t" under the working's last line; 2023 Q1's v̄ under another
  line's v̄), never a rule running on
  into another at its height (graph paper drawn a square at a time over a label) nor one over glyphs a gap apart (an
  axis under "(0)" and "f"). A filled or curved path inside a formula's box is a character drawn as an outline,
  missing from the text layer (a rectangle never is: a grid square, a shaded box): the formula fails ("outline
  character") and goes to the maths fallback. A formula drawn wholly as outlines (AH Mathematics' 2018 and 2019
  papers set some of their MathType as paths, no text) is found as three filled character shapes or more within half
  an em of one another (its "=" and "−", drawn as short rules, linking them) beside a word of its line, of one colour,
  detailed (10 path segments a shape on average: a font's outlines have 14-53, a diagram's parts beside a label 4-7)
  and with no text among them; a piece beside a formula found is its, however small ("x" before "= ln(2t + 7)"; the
  "(2x² −" half before "d/x³)⁷"), and a cluster turned down leaves its shapes for one found later. It goes to the
  fallback the same way. A display formula on a line of its own has no word to be found by and stays a picture.
- **Matrices and column vectors**: a tall bracket facing its pair round items on two lines or more is
  `\begin{pmatrix}` (`bmatrix` for [ ]): items are its fractions (bar, the nearest line over and under, narrowest
  first), roots (on their radicand's line: a fraction's, √(GM/R³)), bracket pairs inside it (each one item on its
  line, and a fraction's part: "[2·99×10⁸]²/[3·0×10⁸]²") and other glyphs by baseline, full-size by the largest
  letters inside (a raised minus is a script); rows are baselines more than half an em apart, columns where a gap of
  0.45 em runs down every row, each cell read as a formula. Never a matrix: a pair under the bracket rather than
  inside it (a fraction's denominator), or a bar or rule between its lines that no item holds (a fraction the reading
  left out: Higher 2017 scheme Q1's "fₛ(v/(v − vₛ))"). The sizes are the bracket's own content's, not the formula's
  smallest (AH Physics 2026 scheme Q4). An upright rule down between two of its columns, over half its height in all
  (one stroke, or one a row), makes it an augmented matrix, `\left(\begin{array}{ccc|c} … \end{array}\right)`
  (2016 AH scheme Q4's Gaussian elimination; the rule taken with the brackets' construct).
- **Tall bracket glyphs**: the old AH Mathematics schemes (2007-2012) print a column vector's or a matrix's brackets
  in RO_MathPhys under the plain bracket's code, its glyph three rows tall in a box one line tall; page extraction
  measures such a bracket's ink (the page drawn once at 4 px a point, the rows of ink in the middle of its width
  followed up and down from its middle) and gives it its ink's box where that is a third taller or more. A bracket
  glyph 1.3 times its size or taller is a tall bracket: it starts a formula, stacks as pieces do (a matrix, `\left(
  … \right)`) or takes TeX's fixed size alone (old AH 2010 scheme Q14's "AB = (…)(…) = (…)", text before).
- **MathType's pieces**: a tall integral printed as ⌠ over ⎮ over ⌡ (Symbol F3-F5, Adobe's private-use extension) is
  one construct with the limits set against its top and foot, read as ∫ at the size switch nearest its printed height
  (`\mathop{\huge\displaystyle\int}\limits_{3}^{4}`: 2016 AH scheme Q13's, 2.9 em; `tex._large`); prime-only rows (′ ″ ‴ raised 0.15 em) join the row whose glyphs span them ("l′", "t′").
  A numerator's box may reach a font's descent under its bar (old AH Mathematics 2015 Q1's "2/x") where its baseline
  stands clear of the bar, 0.05 em (old 2011 scheme Q2's ½ set tight on its 4 pt bar): a graph's line through a
  label's "1" is no bar (Higher 2024 Q14's "1/I (A⁻¹)"); a denominator's box may reach over it by 0.3 em of its size.
  A numerator's reach is measured by the fraction's own full-size glyphs, not the text's (MathType's 12 pt in an
  11 pt scheme), and takes the scripts of its scripts (2017 AH scheme Q3's e^{x²−1}, its ² raised past the reach:
  it was a formula of its own, drawn apart from its e).
- **MathType's extent**: MathType writes no space glyphs, so digits, operators and brackets set against a formula
  with no space between are the formula's; text typed with spaces stays text. A bracket a formula cannot close is the
  text's.
- **A formula's size** is that of its largest glyphs, not the median of all: never what MathType scales to what it
  holds (brackets, ∑ and ∫, a radical sign: "∑(r² + ⅓r)"'s 18 pt ∑, "(−3x)⁴"'s 10.9 pt brackets round 8.3 pt letters),
  nor letters set smaller on its line ("Imax"'s "max", lowered too little to be a script), and a construct's letters
  count with the line's ("[u⁵]₁/₂", its limit "1/2" on the line). Its base is its largest glyph's level (levels are its
  line's: "e^{∫P(x)dx}" stands in a line of text set as the formula's script). A row of three words or more is never
  another row's script (text beside a formula MathType set larger and 0.7 pt lower). Its script share (`ss`) is its
  letters' and digits' first-level scripts', not their scripts' ("E_k before"). A line's baseline is set by its
  glyphs within 0.9 of its largest (Word's equations set a script's script at 0.86 of the script: "x³/3").
- **Function names**: upright runs of letters spelling sin, cos, cosec, ln… are operators with their scripts
  (`\cos^{3}θ`, `\tan^{-1}`, `\operatorname{cosec}^{2}`), run together as MathType sets them ("lnsin": `\ln\sin`;
  "isin": `\mathrm{i}\sin`), in scripts too (`e^{\cot x\ln x}`); a name with letters after it is a word ("sine").
- **Scripts of scripts**: a script holding smaller glyphs raised or lowered in it is read as a line of its own
  (`x^{5x^{2}}`, `Δp_{x_{min}}`). A fraction set as an exponent or a limit is `\tfrac` where its digits are a script's
  size (MathType's 0.61 of the formula: `e^{\tfrac{1}{2}x}`), `\frac` where smaller. A small fraction set under the
  baseline after a closing bracket is its subscript (an evaluation's lower limit).
- **Big operators**: limits on lines of their own, smaller than the operator's line, join its formula (a construct:
  2017 AH paper Q10's ∑ from r = 1 to n, each limit a formula of its own before); one with a fraction among its
  limits takes them before any fraction is read
  (`\int\limits_{\tfrac{π}{6}}^{\tfrac{π}{2}}`: the bar under ∫ would take it for a numerator; 2018 AH paper Q8), and
  keeps them in its formula (a construct). A limit is centred on it and set against its top or foot (within 0.3
  em): the row nearest it and, where a bar stands against that row, the bar and the row beyond (the next line's
  "π/8" under its "0" is the next ∫'s; limits beside its top and foot are its scripts). A big operator never sets a
  line's baseline nor its formula's size (but where it has nothing else), nor makes a matrix's row (2016 scheme Q9's
  ∫, set 0.24 em low inside a tall bracket), and stands at its operand's level (`e^{\int P(x)dx}`); alone with its limits it sizes its formula,
  as does an evaluation's "]" with "t" over "0" after it. A construct with no text beside it (MathType's ∫ in pieces before a
  fraction) is on the line of the construct it is set against; one with nothing beside it at all (a whole formula in
  tall brackets, "(m = (y₂ − y₁)/(x₂ − x₁))", a radical alone) on its own full-size line inside it, by its axis (within
  0.45 em under a bar: `maths.OWN_ROW`) and reaching beside its bars (a small "½" alone is no line of its own: its
  denominator is within that reach), not 0.3 em under its axis, which set such formulas 0.15 em low on the page (and
  in the look: their bars marked).
- **Stacked fractions**: fractions of one width set one over the other, two lines between their bars, are two
  (an evaluation's limits, "[sin⁵θ]" from π/6 to π/2): each part ends halfway to the other's bar; one line between them
  is a fraction inside a fraction (1/((30 × 60)/500)), and a root's bar holds what is under it.
- **Bars drawn in steps**: rules end to end at two heights 0.3 to 1.5 pt apart, one of them as long as a bar (2 pt),
  are one bar judged whole (Word's fraction bar under "R_f", an underline stepping down under a subscript). Rules end
  to end at one height are a rule drawn in pieces and short strokes climbing through many heights a curve: each piece
  is judged alone (graph paper drawn a square at a time: Higher 2023 P2 Q9's page holds 106,407 drawings).
- **Case fractions**: "½" set as a smaller digit raised at a slash's upper left and one lowered at its lower right
  (the slash a glyph or drawn) is `{}^{1}/_{2}`. A fraction of numbers alone, set at 0.75 of the text's size or
  smaller ("½N₂(g)": Higher Chemistry's equations), is the line's: a text-style `\frac` at the text's size, its
  digits its scripts, as the "½" of "1½" is.
- **Scripts**: a script belongs to the base nearest it in height, a tie (within 0.1 em) to the nearer across. A
  letter's scripts are its own unless the letters before it spell a function (in "m s⁻¹" the s's alone,
  `\mathrm{s}^{-1}`; "cos²θ" is `\cos^{2}θ`). A full-size bracket or relation is never a script (old AH Physics 2011
  scheme Q6's "=", printed at its "f_obs"'s subscript's baseline).
- **Arrows**: a label set over an arrow (or under it) within its length is `\xrightarrow{β}` (a decay's β, a
  reaction's conditions; a label printed at about its arrow's size, 0.8 or more, `\textstyle`, else a script's:
  2022 Higher P1 Q13's α and β; the arrow keeps its printed length, `arrow`, MathJax stretching it to that at least; a row nearer than 0.8 em is a label whatever else is on
  it, a further one only if it stands alone over the line's arrows, and never another formula's scripts); arrows
  over glyphs are `\overrightarrow{AB}`: MathType's (MT Extra's extenders and head end to end over "AB") and one
  arrow scaled to the two or three italic letters under it (old AH Mathematics 2008 Q14's "AC").
- **Runs**: style from the flags, underline from a solid rule under the text (a dashed one is a diagram's line), scripts from the row model, size where it
  differs from the body, colour where not black, letter spacing (`ls`) where a line was printed condensed or spread,
  the decimal point as printed (a raised full stop between digits becomes "·"), bullets told from decimal points by
  position.

### Tables (`tables.py`)

Long horizontal and vertical rules forming a grid become a `table` when text sits in its cells, or when it is an
answer table to complete (text in its header row or first column, other cells empty). A grid under a curve, or with
text only outside it, is a graph's and stays in its figure; a dashed line is no table rule, nor a white one (it
prints nothing; the site would draw it black: AH Computing Science 2016 Q2's queue, dotted rules over white). Rules that meet or
continue each other form a grid; a grid needs two filled cells and rules that end at its frame. `cols` and `rows`
come from the rule positions, cells span where an inner rule is missing, `rules` lists exactly the segments drawn.
A vertical rule under a quarter of its grid's longest piece is a neighbouring row's stub; pieces end to end at one
place are one rule, measured together (a column rule drawn line by line in 12.7 pt pieces: revised 2012 scheme Q22
(c)(ii); a heading's rule ending against one: revised AH 2014 Q15's table), unless a row rule passes through where
they meet or they meet on the grid's top or bottom border. A technical drawing is no table: rules lighter than
`LIGHT` (grey projection lines) or coloured beyond `HUE` (red dimension lines) make no grid, nor a rule ending at
both ends in an arrowhead pointing away from it (a small filled triangle, `HEAD`, whole or in halves: a dimension
line) or the extension lines its arrowheads stand between (Graphic Communication's orthographic views). An arrow
with one head, or a head pointing at a rule from outside, is a diagram's (a UML class diagram's inheritance, AH
Computing Science 2023 Q4: still a table).
A table printed inside another's cell is that cell's child (AH 2025 scheme Q5 (c)'s
results table): the cell holds it, and its row grows with it when re-set.
A table's rules are claimed before formulas are looked for, so a ruled grid of values never becomes a fraction. The
rule finder buckets rules on a 6 pt grid and ignores rules under 2 pt, so heavy pages stay near linear. In a marking
row, the scheme's own rules are its borders (horizontal rules across all but a tenth of its width, or a line where
vertical rules across it start or end) and the vertical rules that reach two of them (a rule a figure interrupts
reaches one in each piece). A group of meeting rules holding both those and columns drawn inside a cell is made two
grids, the scheme's and the rest, when the scheme's make a table by themselves: a table set on the row's top border
(N5 2014 Q5(b)) or a values table in a cell (Revised 2014 Q30) keeps its own rows and rules, a graph whose axis runs
on to a column rule (N5 2015 Q3(b)) is a figure. Groups without such columns stay whole.

### Options (`options.py`)

In a multiple-choice piece the option letters (the course's: A-E in Higher Physics) split the options area: each
option becomes a `group` (`role: option`, its `key`, a `key` slot where the letter was, its content); a "which row"
table gets `rowkeys`. The letters are single capitals set in one column or two (an ammeter's A is not one); an object
belongs to the nearest row of letters above its middle, then the nearest letter to its left; one set on a row's line
(covering most of a letter's height) and on no other to that row (a structural formula's "C" on option B's line, its
"O" over the "=" reaching up beside A: old Higher Chemistry 2009 Q22, 2011 Q24), and so do drawings that touch (4 pt),
as one, set on one row as a whole (a structural formula drawn in pieces, its "O" and double bond above the option's
line: old Higher Chemistry 2007 Q19), each with the letter on its left.

### Figures (`figures.py`)

Body text is found first: a section of two lines or more, or a wide one (120 pt) starting at such a section's edge or
the region's left text edge. The remaining rules, shapes and pictures cluster by proximity (gaps under about 8 pt),
excluding what tables, formulas, outline characters, underlines and circled numbers claimed. Each cluster's band
runs up and down to the nearest body text, and all text in the band that is not body text is the figure's: labels,
values, tick numbers, rotated axis titles, legends, "not to scale", white labels on pictures. A text that reads as a
sentence is body text.
The figure becomes a `group` (`role: figure`) of an `img` (its drawing file's box: its drawings' with a 1 pt margin,
and with half a stroke where that is wider, so no line on its edge is cut in two: AH Computing Science 2018 Q1's
maze) and its text objects. A label far from its drawings (beyond 40 pt) is flagged for review. Text a Computing
Science paper prints in a face the site has nothing like (course.json `"unknown_faces": "drawn"`: furniture's "drawn
text", a logo's script, a mock page's Myriad or Comic Sans) is drawn by the figure it falls in, or a figure of its own:
its glyphs join the figure's drawings and the drawing file draws them over the figure as outlines, from the paper's
own text (`drawings._page_glyphs`: the page's text with every other character redacted, written as SVG with its text
as paths, of which only the glyphs are kept; the check counts them). AH 2022 Q11's "Hair by Harvey" was set in
sqa-font over its own outlined shadow.

### Text sections (`sections.py`)

The body lines left form text sections: a line joins the paragraph above when it shares its left edge (or a hanging
indent), sits at the predicted step below and has nothing beside it (in a multiple-choice question, never a line that
is one option letter alone, nor one joining such lines: old Higher Chemistry 2008 Q19's A-D under their stem); the
paragraph step starts a new paragraph; any
other gap, an object in between or a line split by a wide gap ends the section. A break is soft when the next line's
first word would not have fitted before the column edge, hard when it would, hard when unsure. A paragraph whose
lines end at the column edge is justified (`j`), as is one whose last line was squeezed to the edge; one whose last
line is stretched to the edge carries on elsewhere (`ja`); a line centred in the column is `c`. Each section's `w`
reaches the column edge or whatever sits beside it.

### The layout model (`layout.py`, and `site/js/core/layout.js`)

One model in two languages, so the converter predicts exactly what the site draws: a line's width is its characters'
advances at their sizes (a run of code, `font: "code"`, in sqa-code's; `font: "serif"` in sqa-serif's) plus kerning
pairs within a run (the browser shapes each span on its own), formulas at their typeset width, word spaces as the
font's; the step to a line is `lf` × the largest size on it, more where a formula is taller, plus `ps` at a
paragraph's start; the first baseline at the frame's top + half-leading + ascent; a justified line's word spacing
whatever fits it to `w`. Shared fixtures
(`tools/tests/layout_fixtures.json`) run in pytest and in Node (`npm run test:layout`), so the two cannot drift. The
browser draws to the model: `piece.js` sets every run with `text-rendering: geometricPrecision` (the font's own
advances: Chromium on Linux otherwise rounds each to whole pixels, an 11 pt line 4.5% wider than the model, so a re-set
line met the brace printed beside it: old Higher 2007 scheme Q28; Firefox draws the model's widths either way) and
measures each face and size's baseline once, the same way (browsers round a font's ascent and descent and snap the
baseline), placing every run where the model puts it.

### Re-setting (`reset.py`)

For documents not set in the house font (the Imprint papers; Trebuchet MS papers and the Word schemes in Trebuchet
MS or Times), and those printing their code in a face sqa-code is not (Computing Science 2014-2017's Times): checked
first under their own profile, then re-set deterministically:

1. text in `sqa-font` at 11 pt (other sizes scaled with it); figure labels at the size that keeps their printed width,
   anchored on the side they line up with;
2. each paragraph keeps its printed breaks; a line that no longer fits its room (to the nearest object right of it,
   a rule beside it, or its cell's or frame's edge, never less than its printed width; a text's box running on past a
   rule counts only what it printed) is re-broken until the breaks meet the printed ones again, unless it is at most a
   tenth too wide (a fifth where an object or a rule beside it ends its room: an old scheme header's "Inner Margin"),
   when it is set that much smaller with its breaks kept; justified paragraphs become ragged right (re-set lines come
   out about 9% shorter; the user's choice); a one-line text of three words or fewer is a label, set smaller to its
   room rather than wrapped; a multiple-choice option's texts have the room their option has in the piece (to what
   stands beside it, not only their printed width), and one re-broken all the same is reported and pushes what is
   under it in the option, and the options under it, down (old AH Chemistry 2007 Q23's option B ran into option C);
   code (a text printing only code: a listing's lines, its "Line n") is never re-broken nor set smaller alone: all
   of a side's code takes one size, the largest at which each code text fits its room on its printed lines (a code
   label in a figure: to the figure's strokes or the label beside it, a listing's box), no smaller than `CODE_MIN`
   (0.7) of its printed size (a scheme's code in a face narrower than sqa-code: the report's `code`); a name in code
   within a sentence keeps its size;
3. the Imprint papers take the modern spacing (`lf`, `ps`, scripts) from the newest paper in the house font;
4. compaction: each object keeps its printed gap to the nearest object above it that overlaps it horizontally, so
   everything below shortened text moves up and nothing moves into a figure beside it; slots move with their line,
   and so does a text printed beside a line of another (an old scheme's "(1)" by the short last line of its working,
   judged by where that line ended, not by the text's widest line); table rows grow or shrink with their text (and a
   table in a cell with its own);
5. the Imprint papers move onto the modern grid: text after a number at 25 pt, after a part label 50, a sub-part label
   79, a sub-sub-part label 101 (the modern papers' indents), each question's own columns shifted to them.

Formulas are measured as the site draws them (typeset before re-setting); what a text printed is still measured with
its printed widths. Invariants check the result (the `reset` stage); where they fail, the printed spacing stays and
the piece is flagged.

### Marking schemes (`scheme.py`, docs/schemes.md)

A scheme is drawn as printed. Each marking piece is a frame like a question's piece, of everything its part's
region prints at its printed place, the label columns included: the scheme's tables with their rules as drawn
(`tables.py`), its texts and figures, its number, labels and max mark as slots in their cells, and the rules no
table draws as line shapes (a rule a table claimed but does not draw, a box round Commonly Observed Responses the
grid left out, the rule between an old scheme's questions), cut to the region (a column's rule running on into the
next part is drawn by each). Nothing is moved into columns or given roles: every subject's columns and titles are
its data. A piece's `marks` is its marks slot's; a piece holding several marks slots marks its lines of working (old
AH Mathematics' "1" by each line, a question's part marks printed beside its text), and those show as printed text,
its max mark its part's from the paper (a question without parts: its total); marks printed on one line each but
set as one text ("1" over "1") are a slot each. An old scheme's outer margin, the question's total, is left out with
its column from every piece and the header (each frame cut at the margin's left rule, as soon as one piece's table
shows it: the user, 2026-10-14). The header row printed over the question's first piece (furniture's header drawings
above it, grown to the rules and shading they overlap) is a frame of its own, `ms_head`: its shading as rects, its
rules as lines, its titles as texts, each with its printed box, re-set like a piece; its drawings join when one is
set under another within 4 pt, and it takes the pieces' origin (their leftmost rule). A rule printed on the line
between two parts' regions is the upper part's (its bottom border); stacked, it is the lower part's top border. A
column rule running into a region from another part's is drawn by each region for its own length (old AH 2010 Q8's
"Marks awarded for" rule). x = 0 is a frame's leftmost rule, and a frame reaches left of it (`x0`) for what is printed
there (the old AH schemes' working, left of their marks column). Column rules starting under all a region prints,
or in a region printing nothing else, are the next question's (under its header, a page's repeated header) and are
left out. The scheme's labels and number keep their printed look (`ms_style.label`: bold in the old physics
schemes, bare in the revised ones' label columns; `ms_style.num`: regular, or without its stop).

Which part a piece is: a row the scheme labels below a part the paper prints without parts of its own is that
part's ("9 (a)(i)" for the paper's 9(a): `parts.py`); where that part has its row already, the label was no label (a
line's first letter, old AH 2008 Q10 (b)'s "i_pviolet"; a graph's axis, old AH 2013 Q10's "Current (A)") and its row
runs on: never a row the paper has no part for, sorted after the others. A row cut at its (A), (B) sub-items inside
one table row (old 2007 Q10 (a)(i)) keeps to its region: a table whose rules run on a line or more past it begins and
ends with it, a rule across the table on its edge is its border (never a figure), and without a table of its own
its leftmost text, the question's number, is the number slot. A piece holds what its texts' formulas print above
their first line and below their last (`_reach`: 2008 Q8 (a)(i)'s fraction set level with the row's label, its
numerator over the row's top).

### Assembly (`assemble.py`)

The question file: `format`, `course`, `id`, `origin`, `source`, `type`, `answer`, `marks`, `meta` and `parts` from
the classification (givens as runs, the decimal point made the paper's), `style` from the profile, `pieces` and `ms`.
Object ids are `o1`, `o2`… in reading order (pieces in order, then top to bottom, left to right, groups before their
children). A piece's frame holds what its texts' formulas print above and below their lines (a fraction's numerator
over a text's first line, its denominator under its last: 2016 AH Q8's stem ending "Δx Δp ≥ h/4π" lost its "4π" to
the crop), so the original's crop and the site's piece both show it.

### Drawing files (`drawings.py`)

A figure's `img` names its file (`fig-<n>`), made from the PDF whenever needed: the page copied into a scratch
document; one whole-page redaction removing text only (drawings and pictures kept exactly); line art outside the
figure's box removed, and pictures wholly outside it (a picture reaching past the box stays: 2016 AH scheme Q10's ℕ,
a mask clipped to its letter, went with the cropping); the cropbox set to the box; SVG written; other objects' line
art in the box (an underline, a formula's bar or radical: they draw it themselves) taken out of the SVG: each part
of a path (its subpaths within 10 pt of each other, as `page.py` parts the page's paths) whose box is one of theirs,
each edge within 0.1 pt (a fill and its stroke both go). MuPDF's redaction could not: it keeps a path unless its box
with the stroke is covered, and a mitred stroke's box grows by its width times the miter limit, so the old AH
Mathematics schemes' hairline radicals, filled and stroked, stayed in the figure the scheme's working was cut from
and were drawn twice (thick, doubled roots; a stray black bar). A figure of more than 5,000 drawings is a PNG
instead (2023 P2 Q9's vending machine is 74,000 stroked dots; its other lines go by the redaction). Checked: the
drawings and pictures inside the box are the same before and after the cropping, none of the figure's own went with
another object's lines ("lost"), none of the others is left in it ("kept"), no text remains. A file and its check
are kept on disk by everything they are made from, and so is the text-free page (`drawings.layer`: MuPDF's
whole-page redaction, 40 s on 2023 P2 Q9's page, made once; the comparison and `faces.py` take its text-only twin
from there too). A picture in a CMYK JPEG (Adobe's inverted CMYK: Design and Manufacture's photographs, some of the
sciences') is re-encoded as an RGB JPEG as MuPDF draws it before the SVG is written (`_rgb_pictures`): browsers draw
the CMYK stream inverted or black; the check fails a file still holding one (`cmyk`).

### Originals (`originals.py`)

A course whose questions no conversion gets right everywhere is shown as printed: `"originals": true` in its
`course.json` (AH Mathematics: its formulas and its schemes' working). The site then draws every frame (a piece, a
marking row, the scheme's header row) from its original, and only the question editor uses the converted frame
(`docs/data_format.md`, "Originals"). The original is exactly what the converted frame was made from, nothing of the
frames round it even where their ink reaches into its box: the glyphs, drawings and pictures `sections.piece_items`
gives the frame (furniture and the paper's slots left out; the header row: what its band holds). The page is written as
SVG once (MuPDF, text as outlines) and each region keeps the elements that print its ink: a glyph by its origin (a
fake bold's second copy beside it), a path's parts (its subpaths grouped as `page.py` groups a path's) by their
points' box (clipped on the page, a hatching's lines all have one box: the points tell them apart) or else their box,
a picture by its box (one painted again is a `<use>` of the first). The file is cut to the ink's box, a drawing's part
of it to the region's rectangle (a rule running on into the next row), and made small: a run of glyphs of one size
and colour in one group of that scale, each glyph at its x and y; clips that cut nothing left out; numbers to
hundredths of a point (a glyph's outline to thousandths of an em); short names. AH Mathematics' 346 questions take
about 50 MB of SVG, a paper's file about 300 KB over the wire with brotli (the glyph outlines each file repeats
compress away). The slots' printed glyphs (the paper's are left out already; a scheme's number and marks, an option's
letter, printed as text, are found where the slot was printed, `_at`, spelling its printed text) are taken out of the
ink, and each slot is kept where it printed, on its printed baseline in the house font's leading, so the site fills
it as it fills the converted frame's (a built paper's numbers and labels, the marks it shows). Kept on disk by the
PDF, the page, what the region keeps, its rectangle and the code.

## Checks (`checks.py`)

Each stage writes its report per question (`courses/<course>/review/<id>.<stage>.json`):

- **Coverage**: every glyph, drawing item and picture of the question's regions is accounted for exactly once (an
  object, a slot, or removed furniture); anything missing, doubled or unnamed is listed. The question totals printed
  in an old paper's margin must equal its marks (a total inside another question's region is that one's: the question
  before's, printed just over this one's top). A written question's scheme must show some text (one showing none had
  its row taken by the question beside it; a scheme labelling none of the paper's parts is one piece, the question's:
  old AH Mathematics 2009 Q13's had shown nothing).
- **Layout** (before re-setting, under the document's own profile): the layout model's line starts, baselines and
  widths against the original glyphs; beyond 0.5 pt flagged. Documents in the house font are measured with
  `sqa-font`; the others word by word with their own advances. A line holding a circled number keeps its start and
  baseline checked, not its width (sqa-font's ① is wider than the digit the circle was drawn round, by design).
- **Maths**: every `tex` run compiles, and its glyphs match the original formula's: the same characters in the same
  order in each place (base, script, numerator, denominator, radicand, a big operator's limits under and over), each
  at the original's height within its place (0.4 em), and at its size: a glyph printed 1.3 times larger or smaller
  than MathJax sets it is in the wrong place of the structure (a script's script read as its base's, a numerator read
  as a prescript, a limit read as a fraction's part) or the formula's size is wrong (taken from its scripts or its
  brackets); correct readings stay within 1.12. Big operators, arrows and the signs of scripts are left out of the
  size test (MathType sizes them as it will). The places come from the rules' own reading, so a test of positions
  alone passed misreads whose glyphs kept their order: the size test is what catches a wrong structure. A tall
  bracket's pieces are one bracket (within 2 pt, or 0.15 em of a larger formula: MathJax sets its extender that far
  from the bracket's top and foot; a "{" and a "}" at one place are one brace: Termes extends a right brace with a
  left one's piece), and so are a tall radical's and a sized bar's. A bold letter is compared with its weight (each
  side's as its mathematical bold character: printed bold, set bold). Then every formula, however it was read (a hand
  fix, the model's, the rules'), is drawn as the export draws it and looked at (`look.py`): MathJax's SVG rasterised
  by MuPDF at its printed size (nested viewports, MathJax's stretched pieces, flattened to clip paths: MuPDF draws
  them unclipped), its ink against the printed formula's (its glyphs' and its drawings' ink within their boxes, at the
  same scale), columns aligned elastically (each printed column matched to a drawn one, stretching and squeezing paid
  by the ink they leave unmatched): ink of either side the other cannot explain within 0.15 em, 0.025 em² of it in one
  place (a script or limit out of place, a bracket's missing length, a letter missing or extra; nearer, a face's own
  shapes, Termes against Times), or drawn 1.3 times taller or shorter, fails it ("looks: …"). No weight: at 3 px a
  point a stroke is a pixel or two. A formula failing the look drawn taller or shorter than printed (1.05 or more) but
  as wide (within 1.1) is tried at the height printed (`repair.py`: a MathType picture resized unevenly, as the
  schemes' formulas often are, read at its horizontal scale, its glyphs squashed: Higher 2026 scheme Q10's "v = fλ" at
  0.74 of its height), its vertical scale (`sy`, 0.6 to 1.5) kept where it then passes and drawn so by the export
  (MathJax's result squashed to that height, `mathjax._sized`; the SVG drawn to its box); width as well as height off
  is a wrong size, not a squash (a single letter passed stretched twice as tall before the width condition). In the
  four courses 0.8 to 0.9 mostly; 199 formulas pass so (N5 5, Higher 26, AH Physics 80, AH Mathematics 88). The look
  sees only the formula's own ink, so a line inside its printed box that no formula takes and that underlines nothing
  fails it too ("a line inside it not read": a bar the reading missed, old AH 2011 scheme Q2's ½ read as a bracket's
  scripts; an augmented matrix's rule). Maths no formula took has no look at all, so a bracket or bar MathType drew
  (a shape, a tall bracket's glyph) left in a section's text is reported too ("maths left as text": old AH 2010
  scheme Q14's column vectors read as text, their brackets a line tall; none now).
- **Re-setting**: every object keeps its characters; no objects overlap that did not (by their boxes, two texts by
  their words alone, and each text's words against the others' words, slots and the figures' lines); re-broken
  paragraphs and labels set smaller are listed.
- **Structure**: options (one for each of the course's letters, the answer among them), tables (each cell's content
  inside its cell), slots (a number, a label for every printed part label, marks for every leaf part the
  classification gives marks of its own, matching it: one marked with another prints none, old AH 2007's (A) and (B)
  under one mark; totals equal to their parts'), parts (a piece for every part with text, a marking piece for every
  leaf or an ancestor), the figures' drawing-file checks. A course shown as printed: each frame's original whole
  (every glyph, drawing and picture the frame was made from found in the page's SVG, every slot's printed glyphs
  found, ink for every frame with content: "original of …"), and no glyph that prints nothing read as a character
  ("glyphs that print nothing read as 'dd'": old AH 2012 Q13's "½t²", read "½ ddt 2", the only one).

## The comparison (`compare.py`)

What clears items without anyone looking, and what tells the reviewer where to look. Python's comparison does not run
any more: its page, `tools/devsite/pieces.html`, is the TypeScript comparison's since stage 2 (task 7.6;
`docs/rewrite/design/stage2-output.md` 5.5-5.7), and its last reports are in the `py-final-compare` snapshot.

- **Renders**: `tools/devsite/pieces.html` (through `tools/serve.py`) draws each piece and scheme frame with the
  rendering core, slots filled with the printed numbers, labels and marks; `tools/shoot.mjs` drives Chromium (hinting
  off: `sqa-font` is unhinted; ten pages at once) and captures each at 3 px per pt three times: whole, its text alone
  and its drawings alone (the layers hidden by class), with each object's and formula's box. The original: the
  piece's regions rendered by PyMuPDF at the same scale, furniture and answer space painted white, as a whole and as
  its text and its line art apart (`drawings.layer`'s pages, kept on disk); pages rendered once a process.
- **Words** (a paper side in the house font): compared word by word at the positions the layout model predicts, each
  on its own ink; a word ends at a space, a formula, a tab, or where a script starts or ends. Ink matches within 2 px;
  a word is aligned up to 2 px down and 6 px across; a short word ("." ",") needs 75% of its ink to match rather than
  93%. A word may drift by the width differences of the formulas before it on its line; baselines and breaks must be
  exact.
- **What the eye sees** (`look.py`, every side, re-set or not): each **formula** as the browser drew it against its
  printed ink, as the maths check judges it (the browser's glyph edges are darker than MuPDF's: no weight is judged);
  each **picture** drawn as printed (a quarter of its printed ink drawn at least, and four fifths of either side's
  ink matching the other's: an empty drawing file, a picture lost); **collisions**, a text's or slot's ink over a
  drawing's, by more than 0.02 em² beyond what the original has there (a re-set word running into a brace; a mid-grey
  fill under a label is no line: Higher 2022 P2 Q1's pitch), its formulas' by more than 0.005 em² through the line
  (a fraction's bar read as a line of its own, the formula set through it; a hairline counts though drawn grey); a
  scheme's **slots**, each number, label and mark showing what was printed. Each difference is marked where it is on the review page.
- **Figures**: cleared when their drawing files passed their check, no label is far off, and their ink matches the
  original's.
- A report keeps the digest of both sides it compared (`export.digest`) and the stamp of the comparison's own code
  and the rendering core (`compare.checker`); a run compares only questions whose export or that stamp changed
  (`--force`: all), a paper's questions at a time in parallel. The review page takes a report's verdict only while
  both match. So editing `compare.py`, `look.py`, `converter/layout.py`, `tools/shoot.mjs`,
  `tools/devsite/pieces.html` or the rendering core's `fontmetrics.js`, `layout.js`, `maths.js` or `piece.js` means
  `--stage compare --all` again.

## Review (`tools/devsite/review.html`)

One page for a course's questions before they go on the site (`tools/serve.py`, then
`http://127.0.0.1:8770/tools/devsite/review.html`, `?course=<course>`). Each question has three sides:

- **Paper** and **Scheme**: the original (the server's render of the question's regions, framed as the converted
  question is) beside the converted question drawn by the rendering core. Every reason a check left is marked where
  it is drawn (hover says what was found): what the comparison did not clear, a line measured off, a failing formula,
  an object a check names, a re-broken paragraph, a figure with labels far off. A paper side in the house font that the
  comparison cleared whole needs no look; a re-set side is always looked at.
- **Labels**: the question's metadata beside its original: unit, on the course or not, and for each marked part its
  topic and skills, kind, relationships, routine or not and challenging or not with the model's reasons and doubts
  and the course reports' results, and what it uses.

Each side takes OK or Wrong with a note (`review.json`, "question": `<id>:paper|ms|labels`). Filters: series,
re-set, verdict, a check failing, the labels' doubts. The Checks filter's **malformed** shows only the sides a reader
would call broken (the user, 2026-10-25: not spacing or sizes): a formula that does not compile, is set otherwise than
read, holds a glyph half an em off its printed level or brackets round nothing; a text or formula drawn across a line
its print does not touch (a fraction's bar read apart); an item lost or doubled; a formula not drawn, a picture drawn
empty; the export's and structure's failures. Each such side shows its malformations in bold. A wrong side is
fixed by a general rule where one can be found; wrong labels are fixed in the classification file
(`docs/classification.md`).

## The development export (`export.py`)

`--stage all` (or `questions`) writes each question's file and drawing files under `courses/<course>/review/site/q/`
(a course shown as printed: its frames' originals too, `orig-<side>-<frame>-<region>.svg`, and each frame's `orig`),
all formulas typeset in one MathJax batch into each file's `maths`, and the list the review page shows
(`review/site/questions.json`). The working keys (`_…`) a later tool reads stay in it (`export.READ`); the site's
export leaves them all out. Words a printed paper lost, of which nothing is in the PDF (a cell's text cut off at its
foot: Higher 2019's marking instructions, Q3), are put back by hand from the course's `text_overrides.json` (the
format in `export.py`: the words a run ends with, the runs to put in after them, why), the piece growing a line for
each line put in (in a table's cell, its row); an override whose words are no longer found is said and left out. The comparison
then shows that question differing from its PDF there, as it should.

## MathJax (`tools/mathcheck.mjs`, `site/js/core/mjtune.js`, `converter/mathjax.py`)

MathJax 4.1.3 with `@mathjax/mathjax-termes-font` 4.1.3 (pinned), the `mathtools` and `cancel` packages (a scheme's
working struck through: `\cancel{m}`, given by hand), SVG output, inline maths never split across lines,
run in batches (JSON in, JSON out; one process for a run). Each result: whether it compiled, the SVG, width, height
and depth in pt, and the glyphs with their places for the maths check. Results are kept on disk at size 1 and scaled
exactly as `mathcheck.mjs` scales them; the cache empties itself when `mathcheck.mjs`, the tuning (`mjtune.js`, the
files it reads) or MathJax change. The tuning below is one module, `site/js/core/mjtune.js`, which `mathcheck.mjs`
imports under Node and the editor takes from the site's core: a formula typed in the editor is drawn exactly as the
bank's (checked formula for formula when the module was made: all 16,948 then cached, and the editor's against the
bank's).

**Looking like MathType.** The papers set variables and upright letters in Times New Roman (Termes, MathJax's own, is a
clone of Linotype's Times, on its widths: replaced by Times New Roman's, traced, since 2026-10-24),
numbers in Trebuchet MS and = + − × ⋅ ± ( ) [ ] in Symbol, with scripts at 58-67% (TeX: 71%), tighter spaces round
relations and operators and no null delimiter space beside a fraction. So:

- `tools/mathjax_glyphs.py` writes `shared/mathjax/glyphs.json`: the letters (italic, bold and bold italic Latin and
  Greek at MathJax's mathematical codes, upright Latin) from Times New Roman, traced, an italic letter's italic
  correction its ink past its advance; upright Greek from Symbol; the digits and the circled numbers ① to ⑳ (Termes has
  none) from `sqa-font`, the operators, brackets and arrows from Symbol, traced (its arrow 0.99 em, as printed;
  Termes's is 0.85), in MathJax's font format; tall brackets are built from Symbol's pieces, long arrows
  (`\longrightarrow`) are Symbol's lengthened to TeX's 1.6 em. The arrows replace the plain glyphs alone: a labelled
  arrow (`\xrightarrow`) is stretched from Termes's own pieces (Symbol's whole arrows as pieces drew a head at its
  tail).
- `tools/fit_mathjax.py` fits `shared/mathjax/style.json` (script size, operator spaces, font parameters) to the
  printed glyph positions by coordinate search; MathType sets numbers at 11 pt in 12 pt maths (`number`: 0.9167).
  The space after a script is TeX's own 0.05 em: the fitted 0.11 matched the steps between glyphs no better (mean
  0.051-0.052 em off either way, both courses) and set every formula ending in a script too wide. The thin space (a
  function name's: "sin θ") is 0.08 em, not TeX's 0.167: Higher's formulas with sin, cos or log came out 3% too wide
  (median; within 5% of their printed width: 79% then, 87% now).
- A formula whose printed scripts differ from the fitted share carries its own (`ss`).
- A tall bracket reaches 0.08 em over and under what it holds (`style.json` "fence"; TeX's meets it): fitted by the
  brackets' printed height, median printed over drawn 1.0 in AH Mathematics and AH Physics (0.95 and 0.92 with TeX's;
  formulas with tall brackets passing the maths check's look 176 to 197 of 300 in AH Physics).
- A radical as MathType sets it (`style.json` "surd", each document's own measured): its vinculum's top 0.955 em over
  its line at the least (MathType's sign at its normal size holds x-height letters, digits and capitals under one bar
  height, where TeX's bar stands by its radicand's top), 0.247 em over a taller radicand's top; the sign from the bar
  down to 0.085 em under the radicand's foot or its line, as asked (not a bracket's reach round its content), in steps
  of 0.04 em up to 6 em (Termes's size below each, its upper half lengthened). The 2010-12 schemes' floor is 0.83-0.84
  em. A power in a denominator or under a radical stands as high as on a line (sup3 as sup2: TeX's cramped style sets
  it 0.13 em lower, the 2007 scheme as TeX; each document's own).
- A power on a closing bracket rises 0.56 em at least (`style.json` "close_sup": MathType's 0.59-0.72 at the median
  after ")" or "]", where TeX sets it as on a letter, 0.42; formulas with one passing the look 27 to 40 of 55 in
  Higher, 64 to 77 of 121 in AH Physics), set as MathML's `superscriptshift` on it.
- Big operators in display style are Symbol's ∫ ∑ ∏ at 1.5 em (`glyphs.json` "largeop", MathJax's `-largeop`
  variant): MathType's, every one in all four courses.
- A table's rules (an augmented matrix's separator) are stroked in the SVG itself, a fraction bar's thickness:
  MathJax leaves them to its stylesheet, which the site does not load.
- **Faces**: a formula's digits are Trebuchet's (`sqa-font`'s, MathType's numbers) unless printed in a serif face
  (`digits`: "serif", Times New Roman's: the Word schemes), its upright letters Times New Roman's unless printed in a sans face
  (`letters`: "sans", `sqa-font`'s Latin and Greek: the units, nuclides and decay series typed in Trebuchet, Higher
  2022 P1 Q13). The face by the font's family where its name says it; else (MathType's anonymous exports, "CIDFont+F1",
  Times in one formula and Trebuchet in the next though the text trace names them alike) by the formula's own printed
  glyphs, each drawn from the page's text alone at 8 px a point against Times's and Trebuchet's at its size, their
  inks overlapped at their centres (upright or italic as fits best), the mean overlaps 0.04 apart (`faces.py`; about
  50 ms a formula).

The tuning serves every course; it was fitted on Higher Physics' MathType formulas.

**Each formula as printed.** The papers space and size their formulas one way here and another there (MathType's
spacing, a typed space or none about "="; numbers at 11 pt in 12 pt maths or as big as the letters), so with one
style a formula's width differed from its printed one by up to a tenth (10th-90th percentile 0.90-1.09 of it; no
part of that was the papers' stretched formulas: a MathType picture resized unevenly, half the schemes' formulas,
is read at its horizontal scale, its width kept). A formula keeps its own settings where they differ (its run's
`rel`, `bin`, `num`, `arrow`: docs/data_format.md), which `mathcheck.mjs` and the editor's MathJax apply to it alone
and the editor changes: `num` from its glyphs' sizes (above); `arrow` its arrows' printed length (a head with the
extenders set against it or under it; the median), where 0.05 em or more from Symbol's (a long one's 1.6 em), a
labelled arrow's too (stretched to it at least: its label may ask more): each of its arrows drawn that long, every point right of the glyph's middle
moved on, so the shaft grows and the head stays (N5's 2014 and 2026 schemes' "88 → 44 → 22", "½ → ¼ → ⅛" at
1.33-1.36 em; Higher's long arrows up to 2.6 em); `rel` and `bin` by `spacing.py`, which typesets it with the
style, pairs its glyphs with the printed ones place by place and finds the two spaces that best line them all up
(least squares on each glyph's drift from where it was printed, held towards the style's), so the spaces also take
up what MathJax sets wider elsewhere, a fraction with a subscripted denominator; 0.03 em or more from the style's,
the formula keeps its own (0 to 0.6 em). On both courses a formula's width is now within 5% of its printed one for
91% (N5) and 83% (Higher) of formulas, against 64% and 59% with the style alone. The decimal point `{\cdot}` is drawn
0.35 em wide (Symbol's dot with 0.05 em either side: `mathjax_glyphs.py`), halfway between MathType's Symbol dot with
0.1 em either side and Times' or Trebuchet's dot 0.33-0.37 em wide; a full stop stays Termes's 0.25 em (printed in
Times, 0.25 em, as often as in Trebuchet, 0.34-0.37).

## Maths fallback (`maths_model.py`; paid: a batch, within the maintainer's budget)

Formulas failing the maths check where the rules may have misread them go, one image each, to a model (image ->
LaTeX), all of them in one batch (the Message Batches API, `tools/batches.py`: half the price; a second batch for the
answers that failed, with the reason): a failure of the reading itself, or a look differing by 0.05 em² in one place
or more, or drawn 1.25 times taller or shorter (a look's smaller differences are MathType's spacing, which an answer
would only repeat). An answer is kept only if it compiles, holds the text layer's characters and, drawn with the
formula's own settings, looks like the printed formula as the maths check judges every formula; the stored answers
are judged that way again (free) each time the stage runs, and one that no longer passes is not used. Each answer
keeps its try; a run stopped while a batch ran (a timeout) is resumed by the next, which asks the same requests and
so collects that batch rather than paying again, a second try's included. Answers are stored in
`courses/<course>/maths_model.json` (kept: paid for) and reused; what neither the rules nor the model read is written
by hand in `courses/<course>/maths_hand.json` (LaTeX, or "not a formula"), which wins. Stored answers are keyed by
the formula's page and box and go with the formula whose box overlaps theirs by half or more. An answer ending in the
stop or comma the text prints straight after the formula loses it (the image can hold it: AH Mathematics 2019 Q5's
"y = t², t > 0, find"). The run of 2026-10-20 (all four courses, after the rules' fixes): 625 formulas asked, 222
answers kept (AH Mathematics 122, AH Physics 59, Higher 32, N5 9), 25 clusters not formulas; most answers turned down
repeat the rules' reading and its MathType spacing.

## Running

- `convert.py --stage all` runs every stage on each question in turn, each question built once and each document
  loaded once, then one MathJax batch and the question list. A stage list (`layout,maths`) runs just those.
- `--sample` (every tenth question), `--testset` (`courses/<course>/testset.json`: every hard case), `--all`,
  `--failed` (the questions whose last report for that stage failed), or ids.
- Kept on disk (`courses/<course>/cache/convert/`), each stamped by what makes it so nothing kept is stale: a
  document's pages, its measures, MathJax's results, figure files and their checks, the distinct questions, the names
  table and each PDF's glyph traces for it (a name given by hand reads no PDF again), and each figure page's text-free
  copy (by its PDF alone: MuPDF's redaction of a page of 100,000 drawings, Higher 2023 P2 Q9's, took 40 s, and the
  figures' store empties with every change to `drawings.py` or `page.py`).
- **Time limit**: each question has `--limit` seconds (60); past it the run fails, naming the question.
- Measured 2026-10-19: every stage of a course warm in 41 s (N5), 61 s (AH), 78 s (Higher); after a change that
  empties the measures' and figures' caches 72, 105 and 160 s; the sample sweep of all three about a minute warm, 3
  cold; the comparison about 2 s a question. Give runs timeouts to match (600 s a course, 300 a sweep).
- **Pages of thousands of drawings** (Higher 2023 P2 Q9: 107,773 drawings and 20,972 pictures on one page, 3 s
  warm): every loop over a page's items finds what it needs through an index, never by testing every pair: drawings
  cluster through a grid of GAP-wide cells (`figures.clusters`), a bar, stroke or curve finds its glyphs through a
  height index after a size test that rules most out (`maths._Near`), a region's items come from `page.by_height`,
  coverage tests all of a page's drawings at once (numpy), the page reader takes one-stroke drawings by a short path
  and asks MuPDF for a picture's place only on pages with pictures.
- Progress goes to stderr and `courses/<course>/review/progress.txt` (`watch -n 5 cat …`).
- Each stage's summary counts its failures by cause ("sized differently 68, crop 28"): fix the commonest first.
- `tools/explain.py <id>` shows a question as the converter reads it (`--formulas`, `--glyphs`, `--match`, `--rows`):
  look there before writing a script that reaches into the converter, and add to it what it lacks.

## Checking a change

- `python tools/regress.py save NAME --sample --every-course` before, the change, then
  `python tools/regress.py sweep NAME`: every course's sample (every tenth question and the ten heaviest,
  `review/heavy.json`) converted and compared, stage reports, exported files and figure digests, with each question's
  time (a question over twice as slow and 5 s more is listed: code made slow shows here, not in a full run). About a
  minute for all the courses. `diff` reads as a change log: each check a question now passes or fails, its text
  paragraph by paragraph where it changed (changes in spaces alone counted apart), the stage reports' first differing
  paths, and per check how many questions pass now and fail now (`--paths` adds the question file's raw paths). While fixing, `convert.py --failed --stage S` reruns only what failed. A refactor must
  come out identical; a fix that changes output goes in a commit of its own, its differences read one by one, each an
  improvement; then one full run per block of fixes (`--all`, in the background, with a timeout: a minute or two a
  course from the caches, far longer when a change makes them be rebuilt), the full diff, and the snapshot saved
  again.
- `--stage compare` after anything that changes what the paper sides draw.
- `pytest tools/tests` and `npm run test:layout` (seconds).
- Every run has a timeout; a question that runs far past the others is a bug to find.

## Tests

- **Units** (`.venv/bin/python -m pytest tools/tests`; `--slow` adds the whole test set): rows and scripts, chunking
  and tab jumps, the italic rule, soft and hard breaks, the layout model, LaTeX from synthetic glyphs and rules,
  outline characters, table grids, option splitting, totals, scheme rows, the review list's marks.
- **Layout fixtures** shared with Node (`npm run test:layout`).
- **Determinism**: the code sorts wherever order matters; pymupdf, fonttools, MathJax and Playwright's Chromium are
  pinned.

## What is kept with the code

The site's dataset (`site/data/`), the maintainer's verdicts (`courses/<course>/review.json`), the hand-named glyphs
(`shared/glyph_names.json`), the maths answers (`maths_model.json`, `maths_hand.json`) and the classification. Made again and
not kept: the page cache, the names table, the stores, reports, the development export and comparison renders
(`courses/*/cache/`, `courses/*/review/`).

## Facts about the papers

Learnt the hard way, and still true of SQA PDFs.

**Reading glyphs**
- `page.get_texttrace()` gives every glyph with origin, box, font, size and content-stream order. Skip invisible
  text (`type == 3`, opacity 0).
- Symbol-font text arrives either as Unicode or as private-use codes F020-F0FF in the Adobe Symbol encoding; tall
  bracket pieces ⎛⎜⎝⎞⎟⎠ come as F8EB-F8FE (`symbols.py`).
- Ligatures arrive as one glyph with zero-width followers.
- The papers use ·, ∙, ⋅, • and ● for decimal points and bullets alike: a dot between two digits is a decimal point,
  one starting a line or item with a space after it a bullet. Old papers print the decimal point as a raised full stop
  that is its own chunk between two digits.

**Fonts and documents**
- Body face per document: Trebuchet 2010 (question papers from 2016), Trebuchet MS (2015 and the Word schemes),
  Imprint (old and revised papers), Times New Roman (old schemes). Measure it (the most used family). Times is the
  maths face everywhere; where it is also the body face, only its italics and the maths faces are maths.
- Word gaps differ per document (some PDFs have no space glyphs at all): measure the word gap and widest word space.

**What is not content**
- Page furniture (text repeated at the same place on many pages), fixed phrases, the marks column (lone numbers at a
  common right edge; some papers set marks ragged within about an em), question numbers and part labels (the index
  has their boxes; some old schemes print the number without its full stop).

**Lines, scripts and maths**
- Glyphs on one baseline share their origin y to float precision; a script or numerator is shifted by at least a
  tenth of the size.
- Fraction bars, root vinculums, overlines and underlines are drawn rules: split a merged line's glyphs by which side
  of a bar their baseline is; build inner fractions (narrower bars) first. An overline over a letter (a mean) sits
  where a fraction bar would.
- Some characters in MathType formulas are drawn as filled outlines, not text (the ρ of L = ½ρv²AC_L).
- Tall brackets come as stacked pieces at one x: one bracket.

**Drawings and tables**
- Labels sit up to about 30 pt outside their drawing, so a drawing's outline alone does not find them; "not to scale"
  is always its figure's.
- Braces beside the schemes' working are sometimes filled outlines. Arrows inside text ("Pu → U") are a short shaft
  with a head.
- A "which row" table has its letters in a first column under an open top-left corner.
- Marking schemes' columns are cut by vertical rules running the row's full height; the old schemes have answer,
  notes, inner and outer margins, marks inside the answer column.

**Models**
- Models were unreliable at reconstructing a whole question's structure; they are useful for small, image-grounded
  tasks with a check (one formula's image -> LaTeX).
