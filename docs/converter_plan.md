# The converter: implementation plan

How the converter is built: stage 1 of "Order of work" in `docs/editor_plan.md` (the converter on the test set, with
the checks, the automatic comparison, the review pages and the rendering core they need). That document decides
what the output is (its "Data format") and how it must look; this one decides how the code produces and checks it.
Where the two disagree, `editor_plan.md` wins unless this document says it changes it (and it is changed there too).
Reviewed on 2026-10-12 against the real PDFs (about 30 probes); the facts below marked *measured* come from that.

## Goals and limits

- **Output**: `courses/<course>/content/<id>.json` (format 1) for each of the course's 724 distinct questions (the
  catalogue after `merge_identical`), laid out so the site's renderer reproduces the original page: positions exact;
  within a line, kerning only for pairs seen in the papers; maths in MathJax's Times-style font.
- **Proof**: automatic checks and a comparison against the original that clear whatever is certainly right; review
  pages for the rest; the 30-question test set (`courses/higher-physics/testset.json`) frozen as golden files once
  reviewed. Measured targets, not hopes: the share of items cleared per era, the review items per question, and the
  false clears found by auditing a sample of cleared items.
- **General rules only**: no code for one question. A wrong object that no rule can fix is a maintainer edit
  (`edited` in the content), not code.
- **Deterministic**: the same inputs give byte-identical output, so a re-run shows only real changes in git.
- **Fast enough to iterate**: the test set in under a minute, the whole course in minutes, any single question on its
  own; it will run on many courses. (*Measured*, 2026-10-13: every stage of all 724 questions in 4 min from cold
  caches, the 1/10 sample in 8 s warm; see "Running".)
- **Not in this stage**: the site's pages, the editor, the maths model fallback (planned here, run only with the
  user's go-ahead), other courses (but nothing Physics-specific is hard-coded: per-document facts come from the
  profile, per-course ones from the course folder).

## Inputs

- The papers and schemes: `courses/<course>/papers/<series>/<year>_{paper,ms}.pdf`.
- The question index (`index/<paper>.json`: number box, segments), the parts index (`index/parts_<group>_<year>.json`:
  stem regions, each part's regions and printed label box, the marking rows' regions and label boxes) and the scheme
  index (`index/<group>_<year>_ms.json`: multiple-choice answers, written questions' segments). *Measured*: regions
  contain each part's trailing blank answer space (all 299 "Space for working and answer" captions are trailing),
  never a "(continued)" header; every written question has an entry, 27 with no parts (`parts: []`, `ms: {}`); marking
  rows split over pages are rare (33 of 1,097) and their continuation regions are blank strips; 15 split sub-part
  rows have no label box.
- The classification (`catalogue/`, `formulas/`, `parts_meta/`), for each question's metadata and parts.
- `sqa-font` and its metrics: `site/fonts/sqa-font-*.ttf` and `sqa-font-metrics.json`, which `tools/sqa_font.py` will
  also write (per style the units per em, ascent, descent, every character's advance and the kerning pairs).
  `sqa_font.py` also gains the papers' Symbol glyphs for the non-ASCII symbols the papers take from the Symbol font
  in text (×, −, ±, Ω, Greek letters, arrows, ⋅, ∝…; ASCII stays Trebuchet's), with their own widths (*measured*:
  today's `sqa-font` lacks →, ⋅, ∝, ←, ↑, ↓, ⊗, ⊙, ∴, ∼ and its × and − are narrower than the printed ones).

## Code layout

```
tools/convert.py                 command line: python tools/convert.py [ids…|--testset|--sample|--all|--failed]
                                 [--stage S|S,T|all] [--limit s] [--force]; also the commands names, images, compare,
                                 maths-model (paid: only with the user's go-ahead) and maths-review
tools/regress.py                 snapshots of a run's output (reports, question files, figure digests) and the
                                 differences from one: python tools/regress.py save|diff NAME [ids…|--sample|--all]
tools/converter/                 the converter (a package; convert.py is only its command line)
  spec.py        a question's pieces and frames, label boxes, number box, scheme rows (from the indexes)
  page.py        a page's raw material, read once and cached: glyphs, drawings, pictures; a page's items by height;
                 `kept`, the per-document measures kept on disk
  names.py       naming glyphs the PDF cannot name (U+FFFD, control and private-use codes), from their outlines
  profile.py     a document's measured typography (body face and size, number edge, marks columns)
  textprofile.py a document's measured text spacing (word space, widest space, line and paragraph steps, scripts,
                 kerning, the column's right edge)
  furniture.py   page furniture, fixed phrases, answer space, totals
  slots.py       printed numbers, labels and marks → slots
  geometry.py    the box tests the stages share
  symbols.py     the Symbol encoding, bracket pieces, the canonical forms the checks compare
  lines.py       glyphs → baseline rows (scripts attached, rotated text by its own direction) → chunks → words
  faces.py       what each font is for (text, maths, Symbol, dingbats), by family
  maths.py       formulas: which glyphs and rules form one (fractions, roots drawn or set as √, tall brackets)
  tex.py         a formula's LaTeX, and where each of its glyphs must land in MathJax's structure
  maths_model.py the maths fallback (stored answers, by hand and by the model) and the one choice of a formula's LaTeX
  mathjax.py     MathJax for the converter: one node process per run, results kept on disk at size 1
  runs.py        chunks → runs (style, scripts, sizes, colour, symbols, decimal points, ligatures)
  tables.py      ruled grids → table objects (marking rows included)
  options.py     multiple-choice options → option groups; "which row" tables
  figures.py     drawings and pictures → figure groups with their labels
  sections.py    lines → text sections, paragraphs, soft and hard breaks, alignment
  layout.py      the layout model: the Python twin of site/js/core/layout.js
  reset.py       re-setting documents not set in Trebuchet 2010, as a transform checked by invariants
  scheme.py      marking pieces → scheme rows
  assemble.py    objects → the question file: pieces, ids, `from` boxes, style, metadata, givens as runs
  drawings.py    a figure's drawing file (SVG, or PNG for a heavy figure) and its check, kept on disk
  store.py       results kept on disk between runs (SQLite), each table stamped by the code and files that make it
  checks.py      the automatic checks
  compare.py     the comparison with the original
  export.py      a question → the development export (maths cache, drawing files), which tools/export_site.py
                 turns into the site's dataset
  review.py      review data: review images, the questions and maths lists, stage reports
tools/mathcheck.mjs              MathJax 4 under Node: LaTeX → SVG, box and glyph list (JSON in, JSON out; --serve
                                 keeps one process answering batch after batch)
tools/shoot.mjs                  the comparison's screenshots: pieces.html in Playwright's Chromium, one PNG per piece
tools/serve.py                   development server (localhost): the site, the dev pages, approvals and fixes
tools/devsite/pieces.html        renders content questions piece by piece (the comparison's page)
tools/devsite/review/            the review pages (maintainer mode); served beside site/, never part of it
tools/tests/                     pytest units and the layout fixtures shared with Node
site/js/core/                    the rendering core: fontmetrics.js, layout.js, piece.js, maths.js
package.json (repository root)   Node tooling: playwright, mathjax, @mathjax/mathjax-termes-font, pinned in the
                                 lock file (moved from tests/package.json; the README's test steps follow);
                                 Chromium installed with `npx playwright install chromium` (only Firefox is now)
```

The archived second draft (`tools/typeset/` at the tag `conversion-archive`) went through similar stages (profile,
lines, layout, text, maths) to produce reflowing blocks; stages below name the archived file whose rules they can
consult. Rules are re-derived and tested here, not copied.

## Data inside the converter

- **Glyph**: character, font name, role (`body`, `maths`, `symbol`, `furniture`), bold and italic (from the font
  descriptor flags, `flags & 2` for italic, never from the name alone: *measured*, MathType's `F1` is upright in one
  paper and italic in another), size, colour, direction, origin, advance end, box, content-stream order, page. From
  `page.get_texttrace()`: invisible text (`type == 3`, opacity 0) skipped; white text kept (*measured*: white labels
  over dark pictures in 2017 p27, 2019 p48 and the 2014 papers are content). Characters the PDF cannot name are named
  by `names.py`; Symbol encodings and private-use codes mapped (the tables in archived `convert_common.py`); a
  ligature split into its letters sharing its width. Characters are kept as printed (· and ∙ both stay); the checks
  compare canonical forms (archived `convert_common.canon`).
- **Glyph names** (`names.py`): a table from glyph outline key (as `fonts.py` computes it) to character, built per
  course from every subset's traced glyphs and cached. A glyph the PDF calls a space but draws (Word's Cambria
  Math writes a formula's digits as U+0020) is named too, and one nothing names shows as U+FFFD. *Measured*: 305 unnamed digits in the 2017 paper ("�∙60"), 201
  in 2020, 90 in 2018. Fallbacks, in order: the glyph name in the font program (Adobe Glyph List); an installed
  copy of the font (Symbol, Wingdings, MT Extra, Times, Arial, Trebuchet, Calibri, Cambria) by outline key, then
  by drawn shape (Latin, Greek and symbols only; same height and place in the em; a capital and a small letter drawn
  alike are settled by their neighbours); then `courses/<course>/glyph_names.json`, named by hand by outline key (the
  2007-08 diagrams' Imprint MT). A glyph that still cannot be named fails coverage. White text on white paper is
  hidden text and goes to furniture.
- **Drawing items**: rules (straight horizontal or vertical lines and thin boxes: position, length, width), shapes
  (curves, diagonals, filled paths: box, items, fill), pictures (box, image xref and digest). From
  `page.get_drawings()` and `page.get_image_info()`; white boxes dropped.
- **Row**: the glyphs on one baseline along their direction (origins within 0.5 pt), with their scripts attached.
  Rotated glyphs (*measured*: 16°, 23°, 30°, 31°, 39°, 90°, 180°) are grouped along their own direction first.
- **Chunk**: a run of a row's glyphs with no gap wider than the document's widest word space and no vertical rule
  between them. *Measured*: every document has real space glyphs; InDesign writes a tab as a space followed by a
  jump (8.3 pt after "6."), so a jump after a space also cuts a chunk; after a label ("•", "I", "1.") any jump beyond a
  word space does, and the label, a `tab` run and the text become one hanging paragraph (`hang`). A line whose spaces
  are all alike is justified and keeps them up to 1 em. The widest word space is measured on prose lines only (table
  rows of spaced values are not prose).
- **Spaces**: InDesign's fixed spaces narrower than a word space (sixth, thin, hair: "m s⁻¹" is set with a sixth
  space) are recognised from the gap they leave and kept as those characters; `sqa-font` has them at InDesign's
  widths. Wider fixed spaces cannot be told from stretched word spaces and are word spaces.
- **Hidden text**: glyphs the text layer drops (clipped away: a formula left under a sentence in revised 2013),
  drawings their clips hide entirely (a root sign of that formula; clipped artwork, 20,000 drawings course-wide) and
  white text on white paper are not content.
- **Object**: the format's objects, in the piece's frame. Each extracted object carries `from`, its box in that frame
  before any re-setting (for re-extraction, review and approvals). Coordinates are rounded to 0.01 pt.

Stages write nothing to disk except through `page.py`'s cache (`courses/<course>/cache/convert/`, keyed by the PDF's
hash and a cache version, not in git) and the final files; a stage's result can be dumped (`--stage S --dump`).

## Stages

### 1. Spec (`spec.py`; archived `convert_common.item_spec`)

- **Pieces**: multiple choice → one piece (`stem`) from the question's segments. Written → `stem` plus one piece per
  part that prints text (a part's regions; a parent without regions has only a label); a written question without
  parts (27) → one piece `stem` and `parts: []`.
- **Marking pieces**: one per scheme row that has regions (keyed by its part, which may be a parent: *measured*, old
  Higher 2015 Q26's row belongs to (b)(ii), its (A) and (B) have none); a question without parts takes its row from
  the scheme index's segments (`q`). The checks accept a leaf covered by an ancestor's row.
- **Frames**: x = 0 at a measured reference, the document's question-number edge (marking pieces: the table's left
  rule), not the region's x0 (*measured*: regions start at 24 pt in modern papers and 0 in old, revised and every
  marking row). `w` = the column's right edge (or the table's right rule) minus that reference. y = 0 at the top of
  the first line's box as the layout model computes it (not the region's top, which carries 3-6 pt of index
  padding). A second region (a page break) is stacked under the first at the document's paragraph step, its offset
  kept as `dy` in `source`.

### 2. Page, names and profile (`page.py`, `names.py`, `profile.py`; archived `typeset/glyphs.py`, `typeset/profile.py`)

`page.py` reads each page once and caches it. A document's derived measures (its profile, text profile and
furniture: seconds each) are kept on disk beside its pages too (`page.kept`), made again whenever the PDF, its words or
any converter source file changes: every stage runs in its own process, and a sample of the bank touches every
document. `profile.py` measures each document from all its pages, so no later stage carries a fixed size or gap:
- body face and size, and which faces are in the maths role (Times, Symbol, MT Extra, Cambria Math, MathType's
  `F<n>`, "TimesNewRoman,Italic"),
- the line step: *measured*, InDesign leads each line by 1.2 × the largest size on it (13.2 pt for 11 pt lines,
  14.4 for lines holding a 12 pt variable or ×, a superscript counted at its size before scaling: a 12 pt Symbol −
  set as a superscript leads at 14.4; paragraph starts 18.9 and 20.1); Word schemes step 12.7-12.9 (by the fonts on
  the line, which `lf` approximates; a line the model does not place within 0.4 pt starts a new section); hence `lf`
  and `ps` (a section of list items one line apart has `ps` 0),
- word gap and widest word space, script size and offset, the symbol-to-body size ratio (*measured*: Symbol × at 12
  pt in 11 pt text; the superscript − at 7.99 pt),
- per page: the column's left text edges, its right edge (lines that end where the next word would not fit), the
  marks column (part marks at a common right edge) and the totals column next to it,
- the decimal point the document prints, and whether its text is justified.

### 3. Furniture and slots (`furniture.py`, `slots.py`)

- **Removed** and remembered (so coverage and the comparison know them): text repeated at the same place on many pages
  (headers, page numbers, "[Turn over", barcodes, "DO NOT WRITE IN THIS MARGIN", "MARKS"), fixed phrases ("Space for
  working and answer", "(continued)", "[BLANK PAGE]", "[END OF …]"), the blank answer space, and question totals:
  *measured*, the old and revised papers print "(8)", "(9)" in bold 12 pt about 4 pt right of the part marks (535 vs
  539 pt in old 2008), and old schemes print the question total in the "Outer Margin". Each total is checked to equal
  the sum of its parts' marks.
- **`space`**: each part's blank answer space height (pt): the blank its regions leave under what they print (assembly's
  `_space`; the site's export puts it on the part); about 0 where the paper had none (the old papers were answered in
  a separate booklet).
- **Slots**: the question number (the index's box: `num`), each printed part label (`label`), each part mark in the
  marks column (`marks`, with its part; a question without parts has one with no part), and the option letters
  (stage 6). In marking rows: number and labels in their cells, and a `marks` slot fed by the "Max mark" column
  (modern) or the "Inner Margin" (old and revised); the old schemes' "½" per working line stays text.

### 4. Lines, runs and maths (`lines.py`, `runs.py`, `maths.py`; archived `typeset/lines.py`, `text.py`, `maths.py`)

- **Rows and scripts**: glyphs grouped by baseline; a smaller glyph on another baseline whose box overlaps a base
  glyph's becomes its superscript or subscript (a sign or a bracket piece is never a base; a script is smaller than
  the glyph it touches: 2007 Q21's ")" as small as its "(" is no script); nuclear prescripts recognised and written
  `\prescript{208}{82}{\mathrm{Pb}}` (mathtools, loaded in tools/mathcheck.mjs: the numbers flush right against the
  symbol, as printed; `{}^{208}_{82}` sets them flush left). MathType writes a line's scripts in one run, so glyphs are ordered by x, never merged by content order
  across a gap.
- **What is maths** (`editor_plan.md`, "What counts as maths"): real formulas only: a cluster of glyphs in maths fonts
  with the constructs that bind them (fraction bars, roots and vinculums, tall brackets, stacked indices) and the
  body-font digits and operators inside it; and variables. Text the papers set as text stays text, the symbols they
  took from the Symbol font included: "8.5500 × 10⁻¹³ J" stays text, its power a `sup` run, its × and − text
  characters at their printed size, drawn by `sqa-font` with the papers' own Symbol glyphs. A Symbol glyph joins a
  formula only between maths glyphs or inside a construct; a symbol `sqa-font` does not have becomes maths.
- **MathType's upright glyphs**: two or more glyphs of a maths face together are a formula ("3.00 × 10⁸" set by
  MathType in Times); one alone (a unit's Ω, a ½) is text. Scripts stacked one over the other (nuclear notation)
  are maths with their base. A formula never starts or ends inside a number, nor leaves a bracket it opened.
- **When italic is maths** (one rule for every document, style from the flags): an italic run is maths when it is a
  single letter (with its scripts) inside upright text, or a formula (letters and digits joined by = + − × / ( ));
  otherwise it is prose in italic. *Measured*: the old schemes set prose in italic ("0 marks", "deduct ½ mark",
  "Impulse": 69 multi-letter italic words in old 2011) and whole formulas in italic ("v = u + at"); the Imprint papers
  put a few single letters inside italic phrases ("release speed v /m s –1"), which stay prose.
- **Sizes**: maths and symbol runs keep their printed size (*measured*: inline variables are Times italic at 12 pt in
  11 pt text, which is what makes their lines step 14.4); the old schemes' MathType working, scaled to 4.4-7.2 pt,
  keeps its scale.
- **LaTeX** (`maths.py`): glyphs in x order with their script levels; fractions from the bars (numerator on the bar,
  denominator under it; narrower bars first); roots from a bar with a stroke, or a "√" glyph over what follows; tall
  brackets as `\left( … \right)`; Greek and symbols by their Unicode names; italic letters as variables, upright
  multi-letter runs as `\mathrm{}`; a drawn inline arrow (a shaft with a head) as `\rightarrow`. An overline that looks
  like a fraction bar is told apart by what sits under it (one letter: an overline) and flagged when unsure.
- **Roots drawn as line art** (Word, some MathType): the strokes and outline at a vinculum's left end are its √; a
  shape whose highest stroke is a horizontal one with slanted strokes to its left is a √ with its vinculum.
- **Other characters drawn as line art**: a narrow, tall curved shape beside a formula's letters or digits is a
  bracket (by which way it bows); a stroke along a rising diagonal is a slash (Word's ½, V²/R); a short rule just
  above a letter, no longer than it and with nothing set on it, is an overline (v̄, the mean: `\bar`).
- **MathType's extent**: MathType writes no space glyphs, so the digits, operators, signs and brackets set against a
  formula with no space glyph between are the formula's ("u = 11 cos 34", "(2 × −9.8 × s)"); a sentence's full stop
  is not. Text typed with spaces ("8.5500 × 10⁻¹³ J") stays text. Beside an operator a formula may leave up to 0.35 em
  more than the widest word space (MathType's room round "=" in display); MathType's own space glyphs (in its faces)
  are inside the formula ("²₁H + ²₁H → ³₂He + ¹₀n" is one). A formula reaches back only over what is set against it
  (a sign, a bracket, a number touching it): "1.2      t (s)" on a graph's axis is a number and a variable apart. A
  bracket it cannot close is the text's ("563×10⁻⁹(m)"); body-font brackets round a whole formula stay text ("(s–t)").
  A bracket MathType sets larger, a little off the baseline (one or a pair), belongs to the line it encloses; a
  raised full-size − is a superscript. Punctuation never starts a formula (the italic full stop after "h").
- **Function names**: sin, cos, tan, log, ln, exp and the rest (`maths.FUNCTIONS`) are maths when set against a
  formula ("sinθ") and never MathType text style; LaTeX `\sin`, which MathJax spaces itself. A dash set against
  both its neighbours joins two names ("s–t"): `\text{–}`, no binary spacing.
- **Tables first**: a table's rules are claimed before formulas are looked for, so a ruled grid of options or values
  never becomes a fraction.
- **MathType's text style**: upright words of two letters or more in a maths face, set apart by spaces ("to produce
  nucleus"), are text; an element symbol touching its scripts ("⁴₂He") stays maths. The base of a stack of scripts
  touches it: "particle ⁴₂He" does not make the e of "particle" a prescript's base.
- **Outline characters**: a filled or curved path inside or touching a formula's box is a character drawn as an
  outline, missing from the text layer and so from the LaTeX (*measured*: the ρ of L = ½ρv²AC_L in 2015 P1 Q20 is a
  38-segment path at [292.7, 360.0, 298.9, 368.3]); the formula fails with reason "outline character" and goes to the
  model fallback or review. Such a path is never made a figure.
- **Runs** (`runs.py`): style from the flags, underline from a rule under the text, scripts from the row model, size
  when it differs from the body size, colour when it is not black (white labels over pictures: the run's optional
  `color`), letter spacing where a line was printed condensed or spread (`ls`, em: InDesign's tracking, measured
  against sqa-font's advances where the papers' own font set it), the decimal point as printed (a raised full stop between digits
  becomes "·"), bullets told from decimal points by position.

### 5. Tables (`tables.py`; archived `typeset/layout.py`, `draft_figures.py`)

Long horizontal and vertical rules forming a grid become a `table` when text sits in its cells or the grid is an
answer table to complete (text in its header row or first column, other cells empty: *measured*, revised 2012 Q33,
modern 2024 P2 Q6); a grid under a curve, or with text only outside it, is a graph's and stays in its figure. `cols`
and `rows` from the rule positions, cells with spans where an inner rule is missing, `rules` listing exactly the
segments drawn, each cell's contents placed in its frame. A marking row is a table whose columns come from its vertical
rules (modern: Question, Expected response, Max mark, Additional guidance; old and revised: the answer, notes, inner
and outer margins). Working lines ending in "(1)" set apart keep the "(1)" as its own block. *Built* (milestone 5):
rules that meet or continue each other form a grid (column rules over one height belong together: a marking row's
borders fall in its neighbours' regions; a neighbouring row's stubs are dropped); a grid needs two filled cells and
rules that end at its frame (a diagram's lines run on past it); a section in a cell wraps at the cell's inner edge and
its breaks are judged again; the scheme's question number in the first column is the `num` slot; a narrow column of
whole numbers ("2", "2•", "3+"), or numbers at the scheme's inner margin (the profile measures the margin columns of
schemes set out without rules), are `marks` slots.

### 6. Options (`options.py`)

In a multiple-choice piece the option letters A-E (in the option style, at matching x or in a row, or in a table's
first column under an open top-left corner) split the options area: each option becomes a `group` (`role: option`,
its `key`, a `key` slot where the letter was, its content: text, maths, a figure); a "which row" table gets
`rowkeys`. A question that does not yield five options is flagged. *Built*: the letters are the single capitals A-E set
in one column or two (an ammeter's A in a diagram is not one); an object belongs to the nearest row of letters above
it, then the nearest letter to its left.

### 7. Figures (`figures.py`; archived `draft_figures.py`)

Body text is found first: stage 8's paragraph rules applied provisionally to all lines (a line starting at a column
text edge, or one line of a paragraph of several, is body text); stage 8 later builds sections from the lines left.
Then, as `editor_plan.md` "Figures" describes: the remaining rules, shapes and pictures cluster by proximity (gaps
under about 8 pt; overlapping or nested clusters merge), excluding what tables, maths constructs, outline characters
and underlines claimed; each cluster's band runs up and down to the nearest body text; all text in the band that is
not body text belongs to the figure (labels, values, tick numbers, rotated axis titles, legends, "not to scale",
white labels on pictures); body text beside a figure stays body text. The figure becomes a `group` (`role: figure`)
of an `img` and its text objects (rotated text gets `rot`). Flags: text in a band starting at the column edge,
clusters that touch, bands without text, graphs with many labels.

*Built*: body text is a section of two lines or more, or a wide one (120 pt) starting at such a section's edge or at
the region's left text edge (a stem of one-line paragraphs); option letters are never labels; each label goes to the
nearest figure whose band holds it; the `img` is the drawing file's box (the drawings' box and its 1 pt margin), so
the SVG is drawn at its own scale.

### 8. Text sections (`sections.py`)

The body lines left form text sections, as `editor_plan.md` "Text sections" decides: a line joins the paragraph above
when it shares its left edge (or a hanging indent: a bullet or number with the text aligned after it), sits at the
predicted step below (the layout model's step for that line: `lf` × the largest size on it) and has nothing beside
it; the predicted paragraph step starts a new paragraph in the same section; any other gap, an object in between, or
a line split by a wide gap ends the section. A break is soft when the next line's first word (or an unbreakable
number and unit) would not have fitted before the page's column edge, hard when it would, hard when unsure. A
paragraph whose lines end at the column edge is justified (`align: j`), and so is one whose last line was squeezed to
the edge (InDesign squeezes a justified paragraph's last line when it would run over, and never stretches it); one
whose last line is stretched to the edge carries on in a line set apart from it (a tall formula leads that line
further than the model's step) and has every line justified (`align: ja`); a line centred in the column is `align: c`.
Display equations are their own objects. Each section's `w` is the column edge, or the left edge of whatever sits
beside it, minus its x.

### 9. Layout model (`layout.py`, and `site/js/core/layout.js`)

One model in two languages, so the converter predicts exactly what the site draws:
- a line's width: its characters' advances at their sizes, plus kerning pairs within a run only (the browser shapes
  each span on its own), maths runs at their typeset width (from `mathcheck.mjs`), word spaces as the font's space;
- the step to line n: `lf` × the largest size on line n (InDesign's rule), more where a maths run is taller, plus `ps`
  at a paragraph's start;
- the first baseline at the frame's top + half-leading + ascent (ascent, descent from the metrics);
- a justified line's word spacing: whatever fits it to `w`; a paragraph's last line keeps the font's spaces unless it
  would run over `w` (then squeezed to it), or unless every line is justified (`ja`).
Shared fixtures (`tools/tests/layout_fixtures.json`: runs in, positions out, 12 pt runs in 11 pt lines included) run
in pytest and in Node, so the two cannot drift.

### 10. Re-setting (`reset.py`)

For documents whose body is not Trebuchet 2010 (the Imprint papers, the Word schemes in Trebuchet MS or Times, the
2015 paper, which is InDesign CS5 in Trebuchet MS). Their extraction is verified first, by the layout check under
their own profile (see "Checks"); re-setting is then a deterministic transform:
1. text in `sqa-font` at 11 pt (other sizes scaled with the body); figure labels at the size that keeps their
   original width (no larger than the scaled size), anchored at the side their text was aligned to (left, centre or
   right of the original box);
2. each paragraph's lines measured with the layout model; a line that no longer fits is re-broken (soft breaks only)
   from that line until the breaks meet the stored ones again. Justified paragraphs become ragged right (`align: l`)
   with their stored breaks (*measured*: re-set lines come out about 9% shorter, median width ratio 0.90-0.92, none
   overflow);
3. the modern spacing: the modern papers' `lf` and `ps` for the Imprint papers; the 2015 paper and the modern schemes
   already have their modern spacing and keep it;
4. compaction: each object keeps its original gap to whatever is above it and overlaps it horizontally, so everything
   below a shortened section moves up and nothing moves into a figure beside it; slots move with their line; table
   rows shrink with their text;
5. Imprint variables made maths (stage 4 marks them), raised decimal points made "·".
6. the Imprint papers moved onto the modern grid: question numbers, part labels and text columns at the modern
   papers' indents (measured by the profile), every object shifted with the column it belongs to.
The transform is checked by invariants (see "The comparison"); where they fail, the printed spacing is kept and the
piece flagged.

*Built* (`reset.py`, run at the end of assembly; `checks.reset`, stage `reset`):
- Room: a line may grow to the nearest object right of it on its lines, measured in the piece's frame across table
  cells and figures (a brace drawn beside a scheme's text stops it), else to its cell's or the frame's edge; never
  less than its printed width. Each printed line also has its own room, to what stands beside that line alone (2007
  Q24 (c): a brace by two lines of a paragraph whose longest line runs on under it); a text with a line past its room
  is set smaller, its lines kept and kept as far apart as printed (its own `lf`; the old schemes' Times is ~10%
  narrower than the site's face). A line's printed ends are where its words were printed (assembly keeps them:
  `_words`). A figure stops lines, and counts for the overlap invariant, by its strokes (`_ink`: one box per run of
  joined path items), not its box (2007 Q23 (c): two braces in one drawing).
- Re-breaking keeps every printed break that still fits; once a line is broken early, words flow on until a break
  falls exactly where a printed one was. A one-line text of three words or fewer is a label: set smaller to its room,
  never wrapped.
- Compaction: an object level (within 2 pt) with a line of a text to its left goes with that line (a scheme's marks
  and notes columns), a slot with the line of the text it stands beside, the last line staying the last; everything
  else keeps its printed gap to the nearest object above it that overlaps it horizontally. The gap is the layout
  model's in the printed style (an object pushes only by moving or growing, never by the model's leading against the
  printed box: 2007 Q21's superscript bracket pushed the diagram's text 0.8 pt off its arrows).
- The modern grid (Imprint papers only): text after a number at 25 pt, after a part label 50, a sub-part label 79,
  a sub-sub-part label 101 (*measured* on the modern papers' frames); each question's own columns are measured the
  same way and shifted (2-5 pt in practice), labels with their level.
- Formulas are measured as the site draws them: a side's formulas are typeset (MathJax, at size 1, kept on disk)
  before it is re-set, and the re-set style measures each at its typeset width for its size; what a text printed is
  still measured with the printed widths (decided with the user, 2026-10-13: before, re-set lines used the printed
  widths, and 149 texts with formulas ran past their boxes once MathJax drew them; none do now). Drawing files sit
  under text in the rendering core (the papers print text over a figure's white shapes: the 2008 scheme's graph
  labels).
- Test set: 30/30 keep the invariants; 19 paragraphs re-broken, 15 labels set smaller.

### 10b. Marking rows (`scheme.py`)

Every marking piece becomes a row (editor_plan.md, "Marking schemes are rows; the table is drawn"), its layout as
printed: the body is everything right of the table's label columns at its printed place (crossing columns where the
paper does: 2015 P2 Q2 (b)(iii)'s graph across all three); label slots are taken out wherever printed, label texts in
the label columns. The table's columns get roles from what its cells hold (labels; the first column with a marks
slot: Max mark, a second: the old outer margin's total, left out with its number; the first text column: Expected
response; the next:
Additional guidance), which name the header's columns. A table's own rules (vertical rules running past the row,
or three or more of one height spread across the page, and the horizontal rules ending on them) are claimed before
figures are found. The response column's empty left margin (an old scheme printed its labels inside it) is taken
off, down to the modern 6 pt from the leftmost content, every row of the question alike. A figure drawn only from straight rules is the table's own
rules, dropped. Re-setting keeps the body's printed width; a line keeps to its column's rule.

*The first attempt* split rows into response and guidance cells at the modern widths and re-fitted them; it broke
everything that spans columns and was undone (the user: preserving the original layout is very important).

### 11. Assembly (`assemble.py`)

The question file: `format`, `course`, `id`, `origin: official`, `source`, `type`, `answer`, `marks`, `meta` and
`parts` from the classification (givens turned into runs: Unicode superscripts and subscripts become script runs,
maths into maths runs, the decimal point made the paper's), `style` from the profile (`size`, `lf`, `ps`, script size
and offset, the symbol ratio, the number, label and key looks), `resources` (none for Physics: the data and
relationships sheets are the builder's options), `pieces` and `ms`. Object ids are `o1`, `o2`… in reading order
(pieces in order, then top to bottom, left to right, groups before their children). On re-extraction, objects marked
`edited` are kept and new objects whose `from` overlaps theirs are dropped; an edited object whose source yields
nothing now is flagged.

### Drawing files (`drawings.py`)

A figure's `img` names its file (`fig-<n>`); the files are regenerated from the PDF whenever needed (development
export, site export) rather than kept in git, since they follow from the PDF and the figure's box alone:
- the page copied into a scratch document; one whole-page redaction removing text only (*measured*: drawings and
  pictures, Form XObjects included, are kept exactly, and one rectangle takes 0.02-0.11 s where per-glyph redaction
  took 1-4 s and removed a neighbouring glyph in 1 test of 120);
- line art outside the figure's box removed (redactions of the four rectangles around it with
  `PDF_REDACT_LINE_ART_REMOVE_IF_COVERED`: *measured*, keeps every drawing touching the box) and pictures lying wholly
  outside it removed (*measured*: without this, the SVG of a cropped page carries the whole page's remaining content,
  185 KB against 7 KB); other objects' line art crossing the box removed too (an underline, a formula's bar: 2007
  Q23's two braces, one drawing, spanned the bullets' underlines and fraction bars, which were drawn twice);
- the cropbox set to the box; SVG written with `get_svg_image`. (A PDF snippet for the site's PDF export, with
  `show_pdf_page(clip=box)` saved with `tobytes(garbage=4, deflate=True, no_new_id=True)` so its bytes do not change
  between runs, is left until that export is built.)
- checked: the drawings and pictures inside the box are the same before and after, none of the figure's own drawings
  went with another object's lines ("lost"), none of the other objects' lines is left in it ("kept"), and no text
  remains (so the files never depend on the crop fonts). White text over a picture becomes text objects like any
  label. PyMuPDF cannot redact some stroked curves: a formula's curve left in a figure fails the check and is listed
  in `docs/known_issues.md`.
- *Built*: a file and its check are kept on disk (`store.py`) by everything they are made from (the PDF's size and
  time, the page, the box, the kind, the other objects' lines, `drawings.py`'s code, PyMuPDF's version); the export
  writes a file only when its bytes change and removes files of figures a question no longer has.
- *Built*: the text-free page is made once per page and reused by its figures. A figure of more than 5,000 drawings
  is a picture instead (`.png`, the text-free page rendered within the box at 4 px per pt): *measured*, 2023 P2 Q9's
  vending machine is 74,000 stroked dots on a page of 106,419 drawings, and its SVG was 30 MB and took 89 s.

**Speed on heavy pages.** Everything that compares drawings with drawings or glyphs with rules must stay near linear:
the table finder buckets rules on a 6 pt grid (only rules sharing a cell are compared; vertical rules of one height
are joined through a lookup by top and bottom) and ignores rules shorter than 2 pt, and so does underline detection
(the vending machine's dots had made one question take over 8 minutes, now under a minute).

## Checks (`checks.py`)

Each stage writes its report per question (`courses/<course>/review/<id>.<stage>.json`; stages coverage, layout,
maths, reset, structure):
- **Coverage**: every glyph and every drawing item and picture of the question's regions is accounted for exactly
  once: glyphs in an object, a slot or the removed furniture; drawing items in a figure, a table's rules, a maths
  construct, an underline or the furniture. Anything missing, doubled or unnamed is listed.
- **Layout** (every document, before re-setting, under its own profile): the layout model's line starts, baselines
  and widths against the original glyphs; beyond 0.5 pt flagged. Formulas count at their printed width. Documents set in Trebuchet 2010 are measured with `sqa-font` (what the site draws) and compared line by
  line; the others (re-set later) are compared word by word, with their own glyph advances, kerning and each line's
  tracking, since their word spacing varies within a line (old justification, Word's equation spacing). Accepted and
  counted, not flagged: lines InDesign set without kerning (some figure labels), and words whose letters overlap
  (MathType sets numbers in the text font at its own, tighter widths). *Measured* (milestone 2): the 30 test questions
  pass on every line (2,139); the whole course on 35,568 of 35,630.
- **Maths**: every `tex` run compiles, and its glyphs match the original formula's (`mathcheck.mjs` returns the
  typeset glyphs with positions and their place in the structure): the same characters in the same order in each
  place (base, script, numerator, denominator, radicand; maths italic letters, the Symbol encodings, primes and
  bracket pieces normalised), every glyph of the formula present in the LaTeX, and each glyph at the original's
  height within its part (0.4 em, measured from the part's own baseline: MathType stacks fractions taller than
  TeX); outline characters fail (stage 4). *Measured* (milestone 4): 4,495 of the course's 4,517 formulas pass; of
  the 22 that fail, 4 are table headers read as fractions (milestone 5 claims table rules first), 6 hold characters
  drawn as outlines, the rest are nested MathType fractions and brackets read wrongly.
- **Font coverage** (not built yet): every character in a text run exists in `sqa-font`.
- **Overlaps**: no object overlaps another, or a drawing's ink, unless it did in the original (built as part of the
  re-setting check, for the re-set documents): objects by their boxes, and each text's words by theirs against the
  other objects' words, slots and the figures' lines (`_segs`: a curve by its control polygon), a pair whose overlap
  grows by more than a point flagged with both objects named (the user, 2026-10-14: the brace over "constant", a
  prescript left beside its formula). *Measured*: 21 such overlaps in 12 schemes, 14 kept off by the line rooms
  now measured from the printed words; 7 remain flagged.
- **Structure**: options (five, keys A-E, the answer among them), tables (each cell's content inside its cell),
  slots (a number on the first piece, a label for every part, marks for every leaf part matching the classification,
  totals equal to the sum of their parts), parts (a piece for every part with text, a marking row for every leaf or
  an ancestor of it).
- **Format** (not built yet): the file validates against `tools/converter/format.schema.json`.

## The comparison (`compare.py`)

What clears items without the user:
- **Renders**: `tools/devsite/pieces.html?course=…&ids=…` (through `tools/serve.py`) draws each piece with the
  rendering core, slots filled with the original numbers, labels and marks; Playwright's Chromium (with
  `--font-render-hinting=none`, `sqa-font` being unhinted) screenshots each piece at 3 px per pt, every piece's box
  a whole number of pixels so it starts on the pixel grid. The original: the piece's regions rendered by PyMuPDF at
  the same scale, stacked as in the frame, the removed furniture and blank answer space painted white. The
  original's line art (its text removed, grown by 2 px) is left out of the words' ink, so a label beside a line is
  compared alone and its best shift is not spoilt by the line.
- **Baselines in the browser**: browsers round a font's ascent and descent to whole pixels and snap the baseline
  (a 12 px run's baseline lands 10 px below its top, not 11.27), so `piece.js` measures each face and size's
  baseline once and places every run so its baseline is exactly where the layout model puts it.
- **Words** (pieces whose text is Trebuchet 2010; a word runs across runs, "−0.871", and ends at a space, a fixed
  space, a formula, a tab, or where a superscript or subscript starts or ends: "s⁻¹" is "s" and "⁻¹", each aligned on
  its own, since a script sits a third of a point off its base where the eye sees nothing, the user's verdicts on
  2016 P2 Q3 and Q4): compared word by word at the positions the layout model predicts, not as whole lines, each
  word on its own ink (the edge of the glyph against it, or a formula's overhang, is not its). A line pushed on by a
  wider formula may run DRIFT (2.25 pt) past its box; text moved back by a narrower one is no difference (2016 P2
  Q2's "kg", 9 pt back, judged right). Tolerances set on the user's review (2026-10-13: units flagged where no
  difference shows): ink matches within 2 px (two thirds of a point), a word is aligned up to 2 px down and 6 px
  (2 pt) across, a word of under 30 px of ink (".", ",") needs 75% of it to match rather than 93%, and white text is
  compared on its light pixels. Each word may drift in x by the known width differences before it on its line (maths runs, plus
  0.5 pt), since the text after a formula moves by the difference between MathJax's width and the printed one
  (*measured* over 886 inline variables: median +0.22 pt, 26% above 0.33 pt, f +1.75, θ +1.03; nuclear notation
  ⁴₂He 0.5 pt narrower); baselines and breaks must be exact. Pixels within a word are compared with a 1.5 px tolerance
  for position. Maths boxes are masked on both sides. A text object is cleared when all its words are.
- **Ink in formulas**: each maths box is compared by its ink instead: the number of separate marks (connected
  components, thin horizontal rules left out, only marks centred in the box) in the original and in the MathJax
  render, within one (antialiasing splits thin italic strokes, MathJax's digits touch, a printed hyphen against
  MathJax's minus); a backstop, since the maths check compares characters exactly and outline characters are found
  as shapes inside the formula. Rotated formulas rely on the maths check alone.
- **Pictures**: compared by image digest, not pixels.
- **Figures**: a group is cleared when its drawing files passed their check, no label is far from its drawings, and
  its drawing's ink matches the original's over the img box (ink at grey < 220: hairlines and a graph's grid come
  out lighter or darker in each renderer).
- **Re-set pieces**: the extraction was verified by the layout check; the re-setting is cleared when its invariants
  hold: every object's characters in the same order, line breaks kept except the re-broken lines, no new overlap,
  each object's gap to what is above it kept, slots moved with their lines, nothing moved into a figure. Only
  invariant failures and re-broken lines (when they change more than one line of a paragraph) go to review. Where
  the spacing did not change (the 2015 paper, the modern schemes), baselines are compared too.
- **Maths**: a formula that passed the maths check and the ink comparison is cleared.
- Thresholds start strict and are set from the pilot (an open decision in `editor_plan.md`). The result goes into
  `courses/<course>/review/<id>.compare.json`: per object, cleared or not, why, and its score.
- *Built* (repaired 2026-10-13, the user's decision): `convert.py --stage compare` compares the development export
  as it stands (what the review page shows), so it runs after `--stage all`; a report keeps the digest of the paper
  side it compared (`export.paper_digest`: pieces, style, their formulas' cache entries, their figure files), a
  rerun compares only questions whose digest changed (`--force`: all), and the review list takes a report's verdict
  only while its digest matches. Re-set documents (the Imprint and 2015 papers, every scheme) are not compared: the
  re-setting's invariants check them.
- *Built*: the review list gives each side a question has (a multiple-choice question has no scheme side) the
  reasons it still needs a look (`review.todo`): coverage, maths and structure (each problem names its side), the
  layout check's lines where nothing compares them, then the comparison (2016+ papers) or the re-setting's
  invariants and no re-broken paragraph (re-set sides), and any figure with labels far off. A 2016+ paper side's
  lines are the comparison's to judge: it compares those very words with the original, so a line the layout check
  measures half a point off (a word the paper set with tighter letters) does not hold a side the comparison cleared
  (the user, 2026-10-13: flag only what the eye can see). Only a 2016+ paper side with no reason is cleared (a ring;
  not "to look at"): a re-set side cannot be compared with its original, and the checks alone do not verify it (a
  slip only the eye sees, a bracket a little high, passes them), so every re-set side is looked at (the user,
  2026-10-13); the page still says what the checks found. Every reason with a place is marked where the page draws
  it (the user, 2026-10-13: a side held with nothing marked shows no difference): the comparison's words, formulas
  and figures, and `todo`'s marks (a layout-check line found by its text, a failing formula, the objects a structure
  or re-setting problem names, a re-broken paragraph, a figure with labels far off; boxes in the piece's frame).
  *Measured* (2026-10-13): 332 of the 375 2016+ paper sides cleared.

## Targets and audit

Each milestone reports, per era (2016+ papers, 2015 paper, Imprint papers, modern schemes, old schemes): the share
of pieces and of items cleared, the review items per question, and the reasons items were not cleared. Before the
test set goes to the user, a sample of cleared items (all maths and figure memberships in five questions, chosen
across eras) is checked by hand against the original to count false clears; any false clear is a bug in a check, fixed
before going on. Provisional aims, set properly on the pilot: no false clears, most 2016+ pieces cleared, a handful of
review items per question at most.

## What goes in git

In git: the site's dataset (`site/data/courses.json`, `site/data/<course>/`, written by `tools/export_site.py`), the
review verdicts (`courses/<course>/review.json`), the hand-named glyphs (`glyph_names.json`) and the classification.
Regenerated and ignored: the page cache, the glyph-name table, the stores, review images, check and comparison reports
and the development export (`courses/*/cache/`, `courses/*/review/`). Maintainer fixes will live in
`courses/<course>/content/<id>.json` (`docs/editor_plan.md`, "Files and ids"; not started).

## Review pages and the development server

- `tools/serve.py` (development only, bound to localhost): serves `site/` and `tools/devsite/`, and, under
  `/courses/`, the development export and review data; draws a question's original framed as its converted pieces
  (`/api/original/<course>/<id>/<side>`: `review.question_png`); takes verdicts (`POST /api/review/<course>`).
- `tools/devsite/review/questions.html`: every question's original beside its converted side (paper or scheme), with
  every reason a check left marked where it is drawn, the comparison's misses outlined, filters (paper, re-set,
  verdict, a check failing; filtered by side, the list shows sides) and keys for ok / wrong with a note.
  `tools/devsite/review/maths.html`: every formula's render beside its original.
  `tools/devsite/review/routine.html`: each question the classification pass labelled (`tools/classify.py`), its original
  beside every run's label and reason per part, and the label the maintainer gives each part.
- Verdicts in `courses/<course>/review.json` (`question`: `<id>:<side>` → status, note, when; `maths`: by formula
  key; `routine`: `<id>:<part>` → routine or non-routine). A wrong verdict is fixed as a general rule, then cleared through the server; a paper side the comparison
  clears whole needs none.

## The rendering core

What the comparison, the review pages and the new site draw with:
`site/js/core/fontmetrics.js` (loads the metrics file), `layout.js` (the layout model), `maths.js` (a formula's SVG
from the question's maths cache), `piece.js` (a piece as absolutely placed HTML: text lines, maths, drawings, groups,
tables with their rules, slots; from its left edge `x0` when content stands left of the number edge), `scheme.js` (a
question's marking rows as one SQA table, the modern columns); and `tools/devsite/pieces.html`, which imports them and loads the development export
(`courses/<course>/review/site/`, written by `export.py`), so the comparison sees exactly what the site will.

## MathJax (`tools/mathcheck.mjs`)

MathJax 4.1.3 with `@mathjax/mathjax-termes-font` 4.1.3 (pinned), SVG output, run in batches (JSON on stdin, JSON on
stdout). *Measured*: by default MathJax 4 splits inline maths into several `<svg>` elements (r = 2GM/c² gave 2), so
`output.linebreaks.inline` is set to false; sizes are read from the viewBox (thousandths of an em) times the run's
size, not from the ex-based width attribute. Each result: whether it compiled, the error, the SVG, width, height and
depth in pt, and the glyphs (character and position) for the maths check.

**Looking like MathType** (the user, 2026-10-12: the renders differed most in spacing and sizing). *Measured* on the
papers' formulas: the 2016+ papers set variables and upright letters in Times New Roman (Termes is its clone: kept),
numbers in Trebuchet MS (428 digits against 118 in Times in the 2017+ formulas) and = + − × ⋅ ± ( ) [ ] in Symbol;
scripts at 58-67% (TeX: 71%), subscripts lower, tighter spaces round relations and operators (TeX's 5/18 and 4/18 em),
and no null delimiter space beside a fraction (TeX puts 0.12 em each side). So:
- `tools/mathjax_glyphs.py` writes `tools/mathjax_glyphs.json`: the digits from `sqa-font`, the operators and
  brackets from the installed Symbol, in MathJax's own font format; `mathcheck.mjs` puts them over Termes's in the
  normal variant.
- `tools/mathjax_style.json`: the script size multiplier, the operator spaces and the font parameters (sub1, sub2,
  sup2, num1, denom1, denom2, sup_drop, scriptspace, nulldelimiterspace), fitted to the printed glyph positions (each
  glyph's origin and size against MathJax's, by place in the structure) by coordinate search on the test set's
  formulas; `MATHJAX_TUNE` replaces it while fitting. Per glyph pair the remaining error is mostly under 0.03 em; over
  the whole course the mean error per glyph fell from 0.193 to 0.129 (x 0.086 to 0.060 em, y 0.028 to 0.019 em).
  MathType's small fractions (66% parts) keep the full stacking: the denominator's baseline 0.82 em down (TeX's
  `denom2` 0.345), fitted on the course's 52 formulas with one (a small fraction beside a full one failed the maths
  check until then).
- **Two sizes in one formula** (*measured*, 2026 scheme Q6 (a)(ii): Times *m* and Symbol = × ( at 7.27 pt, Trebuchet
  digits at 6.66, scripts 4.82 and 4.43): MathType sets numbers at 11 pt in 12 pt maths (`number` 0.9167 in
  mathjax_style.json). A formula's size is its maths faces' (variables, operators; numbers' size / 0.9167 when it has
  nothing else), the papers' digits are in the MathJax font at 0.9167, and the script share is measured the same way.
  Typesetting everything at the median size (the digits') had made variables, operators and brackets 9% small and
  fractions of scaled working `\frac` instead of `\dfrac` (the choice now uses the formula's own size).
- **Tall brackets** are built from Symbol's pieces ⎛⎜⎝ (curved ends, a straight middle) as soon as they are taller than
  the plain bracket; MathJax's own larger sizes are curved all the way. The pieces go into the stretch variants
  (`-lf-tp`, `-ex-md`, `-rt-bt`) too, which is where MathJax takes them from.
- `tools/fit_mathjax.py` fits the style (`--fit`, `--only`, `--all`); after the size fix the test set's error is
  0.112 (x 0.060 em, y 0.018 em, script size 0.034), every glyph pair's median within 0.045 em.
- *Measured* stroke weight: rendered alike (PyMuPDF, 3 px per pt), MathJax's formulas carry as much ink as the
  originals (median 1.16x); the review page's 3 px per pt crops looked heavier only through the browser's scaling, so
  they are 8 px per pt.
- A product's dot is `\cdot` (spaced as MathType spaces it); a raised decimal point set tight is `{\cdot}`.
- One style for every document: the re-set ones take the modern papers' look with the rest of their text.
- Script sizes differ by paper (58% in 2015, 2017 and 2025, 61-67% elsewhere, more in old schemes' scaled working), so
  a formula whose printed scripts are at least 0.015 off the fitted share carries its own (`ss`, `tex.script_scale`):
  MathJax sets it for that formula, and the maths cache key holds it (`<size>/<ss>|<LaTeX>`). Text already keeps its
  printed sizes (a run's `size`, the document's script share), so nothing changes there.

## Maths fallback (only with the user's go-ahead)

After milestone 4, the formulas failing the maths check (questions and scheme working together) are counted; the user
gets the count and a token estimate (one image per formula, a short prompt, the LaTeX back) and decides. If approved,
`tools/converter/maths_model.py` sends each failing formula's image to the chosen model, runs the maths check and the
ink comparison on the answer, and keeps it only if both pass; what still fails goes to review. Never run without that
go-ahead, reruns included. The model may also answer that the picture is not a formula (a table, a diagram's labels);
those glyphs then stay text. Answers are stored in `courses/<course>/maths_model.json` (in git: paid for) and reused.
What neither the rules nor the model read is read by hand in `courses/<course>/maths_hand.json` (LaTeX, or "not a
formula"), which wins over the model. Stored answers are keyed by the formula's page and box, and go with the formula
whose box overlaps theirs by half or more (the rules' boxes move a little as they improve). *Done* (2026-10-12): 17 formulas sent to Opus 5.5 (about 29k tokens), 13
answers kept; 2 read by hand; 5 clusters marked as not formulas (four tables, a meter's scale labels). Every one of
the course's 4,518 formulas now passes.

## Running

- **One process, one build**: `convert.py --stage all` runs every stage on each question in turn: the spec once, the
  sections once (the checks that read them run before assembly, which changes them), one assembly, the re-setting
  check on the assembled question, the structure check and the export on the same question, then one MathJax batch
  for every formula and the question list. Every document loads once per run. A stage list (`layout,maths`) runs
  just those.
- **Kept on disk** (`courses/<course>/cache/convert/`, not in git), each stamped by what makes it so nothing kept is
  ever stale: a document's pages, one file per page read when first asked for (stamped by the PDF, its own glyph
  names and `page.VERSION`); its measures (profile, text profile, furniture, totals: stamped by the code they import,
  found by reading the imports, and the files they read); MathJax's results at size 1, scaled exactly as
  `mathcheck.mjs` scales them; figure files and their checks; the catalogue's distinct questions; the names table.
- **Time limit**: each question has `--limit` seconds (60); past it the run fails, naming the question.
- **Measured** (2026-10-13): the full run of all six stages from cold caches 4 min 3 s (11 min 25 s before the
  refactor, 37 min before the first speed fixes); the 1/10 sample 8 s warm, 40 s after a change to code the measures
  import.
- **Checking a change**: `python tools/regress.py save NAME --sample` before, the change, the sample run, then
  `python tools/regress.py diff NAME --sample`: a refactor must come out identical; a fix's differences are read one
  by one.

## Tests

- **Units** (pytest in `tools/tests/`; pytest added to the virtual environment): rows and scripts (rotated text
  included), chunking and tab jumps, the italic rule, soft and hard breaks, the layout model, LaTeX from synthetic
  glyph and rule sets (fractions, roots, brackets, nuclear notation, arrows), outline characters, table grids and
  answer tables, option splitting, totals, re-setting invariants.
- **Layout fixtures** shared with Node (`tests/layout.test.mjs`).
- **The test set**: every check on all 30 questions and their marking rows; the golden files once they exist.
- **Runs**: after fixes, a 1/10 sample of the bank (every tenth question, `--sample`) through every stage, compared
  with a snapshot (`tools/regress.py`), before any full run. Each question has `--limit` seconds (60): past it the run fails, naming the
  question (2023 P2 Q9's 74,000 strokes once took ten minutes in a quadratic loop, unnoticed in a full run).
- **Determinism**: the test set converted in two separate processes (Python's set order changes between processes),
  then the bytes compared; the code sorts wherever order matters. pymupdf, fonttools, MathJax and Playwright's
  Chromium are pinned, since the golden files depend on them.

## Milestones

Each ends with its tests passing, a commit and a short report (what passes, what fails, the numbers of "Targets and
audit"); the user is asked only at the end (stage 2 of the order of work) or when a decision is theirs.

1. **Foundations**: the command line, `spec.py`, the page cache, glyph names, the profile, furniture and slots,
   review images. (Frames moved to milestone 3, where pieces are first assembled and drawn: their y needs the layout
   model.) Done when every glyph, drawing item and picture of the 30 questions and their
   marking rows is assigned to a piece or to removed furniture, no glyph is unnamed, and every total equals its
   parts' marks.
2. **Text**: rows, chunks, runs (sizes and colour), sections for every era, maths held as placeholders carrying their
   printed width, height and size; `sqa_font.py`'s Symbol glyphs and metrics file; the layout model in Python. Done
   when the layout check passes on every text line of the 30 questions and their marking rows under each document's
   own profile.
3. **Rendering core and comparison**: `fontmetrics.js`, `layout.js` (fixtures shared), `piece.js` for text, the
   development page, the word comparison. Done when the clear rates are reported for every 2016+ piece, lines with
   symbols and maths placeholders included, and the uncleared lines have been looked at for checker bugs.
4. **Maths**: formulas in the questions and the scheme working, LaTeX, `mathcheck.mjs`, the maths check, outline
   characters, the ink comparison, the maths cache. Done when every formula passes or is listed with its reason; the
   count goes to the user with the model estimate.
5. **Tables, options, slots**: tables (marking rows and answer tables included), option groups, "which row" tables,
   all slots. Done when the structure checks pass on the 30 questions.
6. **Figures and drawing files**: clustering, bands, labels, white text, the drawing files and their check. Done when
   coverage assigns every drawing item exactly once and the drawing files pass their check on all 30.
7. **Re-setting**: `reset.py` for the Imprint papers, the 2015 paper and the schemes. Done when the invariants hold on
   every re-set piece, or each failure names its cause; the report lists every problem the move onto the modern grid
   causes.
8. **Review and audit**: the review pages, approvals, golden files; the audit of cleared items. Done when the audit
   finds no false clears; then the test set goes to the user (order of work, stage 2).

## Risks

- MathType's constructs vary more than the rules expect: the maths check and the ink comparison catch failures, the
  review page shows them, the model fallback is the escape (with the user's go-ahead).
- Labels far from their drawing, or text beside figures: the band rule and its flags; review decides.
- Chromium's rendering against PyMuPDF's: word-level comparison, a 1.5 px tolerance, thresholds set on the pilot;
  milestone 3 shows early how much pixels can clear.
- Word schemes' irregular tables (rows over pages, merged cells): flagged rather than guessed.
- Re-setting moving things wrongly: invariants, the printed spacing kept and the piece flagged when they fail.

## Decided with the user (2026-10-12)

1. **Justified Imprint text after re-setting** becomes ragged right (`align: l`) and keeps its stored breaks; its
   lines come out shorter than printed (about 9%), which is fine.
2. **Text colour**: runs gain an optional `color`, black when absent; white labels over pictures carry it.
3. **Text after inline maths** may sit slightly right of where it was printed (median 0.22 pt, at most about 1.75 pt);
   accepted, and the comparison allows for it.
4. **The re-set papers move onto the modern grid** (number, label and text indents of the modern papers). A delicate
   change: milestone 7 reports every problem it causes (overlaps, labels or figures pushed out of place, pieces
   flagged) so the user can reverse it.
