# Editable questions: plan

The question bank's questions and marking rows are to become **editable objects**: text, maths, drawings and tables
placed where the original paper prints them, edited in the site with an editor that works like a simple SVG editor.
This replaces the earlier plan to convert questions into reflowing text blocks, which was dropped in October 2026
(too inconsistent, too much manual review). That attempt's code and data are kept at the git tag
`conversion-archive`; see "What the conversion attempt taught" below for what is worth knowing from it.

## Decisions (made with the user)

- **Positioned objects, not reflowing text.** Each object keeps the position it has on the original page. Nothing
  reflows across objects: an edit changes only the object edited.
- **Editing.** Single click selects an object; drag moves it; handles resize it. Double click edits a text or maths
  object in place. Most edits are expected to be small (changing a number or a word), so layout changes are left to
  the user.
- **Text blocks.** A text block is one piece of text on one printed line. A line splits into separate blocks only
  where the original leaves a gap wider than a word space: a mark set at the right edge, values set apart along a
  line, "where:" followed by an aligned variable. By default a block's width runs to the next block on the same line,
  or to the right edge of the piece. The user can resize it. Text longer than the width wraps inside the block; text
  below is **not** moved (the user moves it if needed).
- **Maths inside text.** A block's content is a sequence of runs: plain text runs (bold, italic, underline,
  superscript, subscript) and maths runs (LaTeX, typeset in a Times-style maths font). A line mixing words and maths is one block. A
  display equation is a block holding one maths run.
- **What counts as maths.** Everything set in a maths font is LaTeX: italic variables, Greek letters, Symbol-font
  operators, MathType constructs (fractions, roots, stacked indices, tall brackets). A maths run takes the whole
  formula (the body-font digits and operators inside it too), so one formula is one run, not alternating text and
  maths. Units with powers set in the body font ("m s⁻¹") stay text runs with `sup`.
- **Converted up front.** Every question is converted before it reaches the site. The site renders the objects the
  same way for display and for editing, so nothing shifts when a user starts editing.
- **Close, not exact.** The browser's text layout with the papers' own fonts will be close to the PDF but not
  identical (justified lines, explicit kerning, script offsets). That is acceptable. A line of text is just a line of
  text: no stored per-block spacing or script metrics (they would make editing a nightmare). Gaps between blocks are
  only their `x`/`y` positions, so they can be changed by moving blocks.
- **Block widths.** Every block has a width, set by default and changed by dragging; text wraps at it. Blocks on the
  same line get default widths that stop short of the next block, so they never overlap.
- **Marking schemes stay manual.** A marking row is a table object (columns as the scheme prints them), its cells
  holding text blocks. Users resize columns and move blocks by hand. No automatic restructuring.
- **Groups.** A figure is a group: its drawing plus the text and numbers inside it, which are text objects (whited
  out of the drawing). Moving the group moves its contents; a child can be selected and edited and stays in the
  group, positioned relative to it. Table cells and multiple-choice options are groups in the same way: children
  are positioned relative to their cell or option, and the user sizes the cell and places children in it by hand.
  Classifying figures correctly in the initial conversion is important.
- **Adding objects.** Users can add objects, not only change existing ones. Snapping (to other objects' edges,
  centres and baselines) is important.
- **No original in the way.** The editor shows only what is being edited; a button shows the original and resets to
  it.
- **Paper chrome is not question content.** Question numbers, part labels, the marks column and answer space are
  never edited in the question editor; they are options when a paper is built.
- **Look like the original.** Questions should look as close to an official question as possible, maths font
  included (Times-style maths, as MathType set it, not KaTeX's default Computer Modern).
- **No server.** The site stays static. The official bank is the repository and is never changed by a user. Editing
  an official question saves a new question in the user's local bank (browser storage), which can be exported and
  imported as a file. A server may come later, not now.
- **Papers.** A paper stores references (ids) for official questions and the full data of the user's own questions,
  so a shared paper is self-contained.
- **Ids.** An official question's id comes from its paper and question number (e.g. `modern_2015_p1_q20`).
- **Local questions.** The usual way to make one is to edit an official question; starting a blank question is also
  possible but secondary. A local question's metadata is editable: marks per part, topic, answer letter, and its
  parts (added or removed). Local questions appear in Browse when a filter option selects them, and from there act
  as normal questions.
- **Rotated text.** Text objects can be rotated (sideways axis labels in graphs).
- **Fonts.** The site uses the fonts extracted from the papers for now.
- **Data on demand.** A question's JSON and drawings are fetched from the site when it is displayed.
- **No crop fallback.** The site is not public yet; every question is converted and every issue fixed before it is.
  The crop paths are removed once the object renderer works, not kept alongside it.
- **All eras together.** One converter for every paper, with per-document parameters (measured fonts, word gap,
  marks column edge) and general rules for era differences, not separate systems per era.
- **Extremely low failure rate.** Automatic checks first, then review pages (maths, figures) for a fast manual pass.
- **Other subjects and levels later.** The workflow must carry over to other subjects and levels without a great
  deal of work. Physics goes first because it covers most of the hard cases.

## Data format

One JSON file per question. Positions and sizes are in **PDF points**, relative to the top-left of the piece they
belong to, so pieces can be placed anywhere on a page at print scale.

```json
{
  "format": 1,
  "id": "modern_2015_p1_q20",
  "type": "mcq",
  "answer": "C",
  "source": {"paper": "modern_2015_paper", "ms": "modern_2015_ms"},
  "pieces": {
    "q": {
      "w": 482.0, "h": 365.1,
      "source": [{"page": 10, "rect": [24.0, 320.6, 532.1, 685.7]}],
      "objects": [
        {"id": "q1", "t": "text", "x": 49.6, "y": 9.2, "w": 432.4, "size": 11,
         "runs": [{"s": "The upward lift force "}, {"tex": "L"},
                  {"s": " on the wings of an aircraft is calculated using the relationship"}]},
        {"id": "q2", "t": "text", "x": 241.0, "y": 31.8, "w": 120.0, "size": 12.5,
         "runs": [{"tex": "L=\\frac{1}{2}\\rho v^{2}AC_{L}"}]},
        {"id": "q3", "t": "fig", "x": 112.0, "y": 140.3, "w": 290.0, "h": 96.0, "file": "q-0.svgz"},
        {"id": "q4", "t": "text", "x": 49.7, "y": 233.1, "w": 400.0, "size": 11,
         "runs": [{"s": "2·5 m s"}, {"s": "−1", "sup": 1}]}
      ]
    }
  },
  "ms": {
    "a": {
      "mark": 3,
      "w": 528.0, "h": 120.0,
      "source": [{"page": 5, "rect": [0, 140.2, 595.3, 275.1]}],
      "objects": [
        {"id": "m1", "t": "table", "x": 0, "y": 0, "colw": [85, 192, 40, 193], "rowh": [120],
         "cells": [[[], [{"id": "m2", "t": "text", "x": 4, "y": 4, "w": 184, "size": 11, "runs": [{"s": "…"}]}], [], []]]}
      ]
    }
  }
}
```

- `text`: `x`, `y` (top-left), `w` (wrap width), `size` (base font size), `runs`. A run is `{"s": "…"}` with optional
  `b`, `i`, `u`, `sup`, `sub`, or `{"tex": "…"}`. The body font is the paper's own (known per document), not repeated
  per object.
- `fig`: a drawing as an SVG crop file (`file`), with its box. Drawings are not edited as paths, only moved and resized.
- `table`: `colw`, `rowh`, `cells` (rows of cells, each a list of objects positioned relative to the cell).
- `id`: stable per object, so edits can be tracked and merged.
- `edited`: set on an object a user has changed. Re-running the extraction (after a fix) replaces only unedited
  objects.
- Beside the layout: `type`, `answer` (multiple choice), `mark` per marking row, `source` per piece (paper, page and
  rectangle it came from: used to show the original beside the editor and to re-extract), `format` (a version for
  migrations). Plain text for search is derived from the runs when the site data is built, never stored.

The run format, including `tex` runs, is the one the dropped conversion used, so its renderer (archived
`site/js/content.js`, `runsHtml`) is a reference for drawing a text block's contents with KaTeX and the papers' fonts.

## What the repository has to build on

- **The question index** (`tools/`): `words.py` → `questions.py` → `marking.py` → `parts.py` → `catalogue.py`
  (README "Running the pipeline"). It knows every question, its parts with label boxes, and its marking rows.
  `common.py` loads the indexes (`load_parts_index`, `load_ms_index`, `question_entry`). The regions of each piece
  (stem, parts, sub-parts, marking rows) come from the parts index and the ms index; `export_site.py` `record()`
  shows how the site's crops are cut from them, and the archived `convert_common.item_spec` assembled exactly the
  per-piece regions and label boxes the extraction needs.
- **`tools/parts_meta/`**: per-part marks, topics, dependencies. The generator for split (A)-(D) sub-parts
  (`parts_meta_split.py`) was removed with the conversion; its output is complete for every current paper. A new
  paper's split sub-parts will need annotating again once the new extraction exists.
- **`tools/crops.py`** (`SvgRenderer`): renders a page region to SVG with real text in the merged web fonts, with
  whiteouts. Use it for `fig` objects (and for a reference image of each piece in the editor).
- **`tools/fonts.py`**: merges the ~1,350 embedded font subsets into one web font per face (`site/fonts/`,
  `site/data/fonts.json`), so edited text can use any character of its face.
- **The site** (`site/`): browse, practice, the paper builder (`blocks.js`, `pages.js`) and the PDF export
  (`pdf.js`) all work from page crops. Its text mode was removed with the conversion and the site is expected to
  be broken until the object renderer exists. `tex.js` (relationships as KaTeX) and `svg.js` (inline `.svgz`) stay.
- **`.env`** holds the Anthropic API key. Never print or commit it, and never start a paid model run without the
  user's explicit go-ahead and a token estimate.

## What the conversion attempt taught

These are facts about the PDFs, learnt the hard way. The code that handled them is at tag `conversion-archive`
(`tools/typeset/`, `tools/convert_common.py`); read it for reference, do not resurrect it.

**Reading glyphs**
- `page.get_texttrace()` (PyMuPDF) gives every glyph with origin, bbox, font, size and content-stream order. Skip
  invisible text (`type == 3`, opacity 0) and white text.
- Glyphs the PDF cannot name (control codes, U+FFFD, private-use codes) can be named from the merged fonts: render the
  page to SVG with `fonts.py` and look the glyph up by position (archived `glyphs.svg_names`).
- Symbol-font text arrives either as Unicode or as private-use codes F020–F0FF in the Adobe Symbol encoding
  (0x71 = θ, 0x6C = λ, 0xB4 = ×, 0xB7 = •, …); tall bracket pieces ⎛⎜⎝⎞⎟⎠ come as F8EB–F8FE. The tables are in
  archived `convert_common.py` (`_SYMBOL`, `_PUA_PIECES`, `symbol_char`).
- Ligatures arrive as one glyph with zero-width followers: share the width.
- The papers use ·, ∙, ⋅, • and ● for both decimal points and bullets: a dot between two digits is a decimal point,
  one starting a line or item with a space after it is a bullet. Old papers also print the decimal point as a raised
  full stop that is its own chunk between two digits.

**Fonts and documents**
- Body face per document: Trebuchet (modern papers), Imprint (old papers), Times New Roman (old marking schemes).
  Measure it (the most used family). Times is the maths face everywhere; where Times is also the body face (old
  schemes), only its italics and the Symbol/MT Extra/Cambria Math faces are maths.
- Word gaps differ per document (some PDFs have no space glyphs at all, words placed by position). Measure the
  document's word gap and widest word space from the gaps between glyphs; a gap wider than the widest word space
  separates blocks.

**What is not content**
- Page furniture: text repeated at the same place on many pages (headers, "DO NOT WRITE IN THIS MARGIN", page numbers,
  "[Turn over", barcodes). Find it by repetition.
- Fixed phrases: "Space for working and answer", "[BLANK PAGE]", "[END OF …]", "(continued)", "MARKS".
- The marks column of question papers: lone numbers at a common right edge (measure it; some papers set marks ragged,
  within about an em).
- Question numbers and part labels: the index records their boxes. Some old schemes print the question number without
  its full stop ("26"); labels may sit on the same line as the first line of working.

**Lines and scripts**
- Glyphs on one baseline share their origin y to float precision; a script or numerator is shifted by at least a tenth
  of the size. Half a point separates the two.
- A smaller glyph on another baseline whose box overlaps a glyph's box is its superscript or subscript; nuclear
  notation uses prescripts (mass and atomic number before the symbol). A sign (+, =, ×) or a tall-bracket piece is
  never the base of a script. A drawn bar between two pieces of text makes them a fraction, not a script.
- MathType writes all the scripts of a line as one text run, so glyphs adjacent in the content stream can be far
  apart on the page: never merge by content order alone across a wide gap.
- A vertical rule between glyphs (a table column) always separates them.

**Maths in two dimensions**
- Fraction bars, root vinculums, overlines and underlines are drawn horizontal rules, not glyphs. A fraction's
  numerator sits on the bar (baseline above it), its denominator hangs below; split a merged line's glyphs by which
  side of the bar their baseline is. Build inner fractions (narrower bars) first.
- A root sign is a horizontal bar with a slanted stroke down from its left end. Old papers instead set a "√" glyph
  before the radicand: write it `\sqrt{…}` over the following number, letter or bracket group.
- An overline over a letter (d̄, a mean) sits between two lines of text exactly as a fraction bar would; geometry
  alone cannot always tell them apart.
- Some characters inside MathType formulas are drawn as filled outlines, not text (e.g. the ρ of L = ½ρv²AC_L): they
  are missing from the text layer and must be read from the image.
- Tall brackets come as stacked pieces at one x; a stack is one bracket (`\left( … \right)` when the line has both
  sides).

**Drawings and tables**
- Figures: connected drawn shapes plus the text labels near them; "not to scale" is always its figure's caption.
  Braces beside working in the schemes are sometimes drawn as filled outlines. Arrows inside a line of text ("Pu → U")
  are drawn as a short shaft with a head.
- Tables: grids of horizontal and vertical rules. A "which row" table has its option letters A–E in a first column
  under an open top-left corner (no rules on its top or left).
- Marking schemes: columns are cut by vertical rules running the row's full height; the header row names them
  ("Expected response", "Max mark", "Additional guidance"; old schemes: answer, notes, inner and outer margins with
  marks inside the answer column).

**Models**
- Models were unreliable at reconstructing structure across a whole question, and a model judge needed a long list of
  expected differences to avoid false alarms. They are useful for small, image-grounded tasks with a human check:
  e.g. one equation's image → LaTeX, shown with a preview for confirmation.
- The archived truth set (`tools/convert/truth/*.json` at the tag: 80 hand-checked questions, including the LaTeX of
  their maths) is ready-made test data for a maths converter.

## Plan

1. **Extraction** (`tools/`, offline): for each question, each piece's region → glyphs → remove furniture, fixed
   phrases, marks column and labels → baseline rows → blocks (split at wide gaps and vertical rules) → runs (style,
   scripts) → maths runs (whole formulas, 2D constructs from the drawn rules) as LaTeX → `fig` objects for drawings
   (SVG crops via `crops.py`) → `table` objects for scheme rows and ruled tables. Marks, answers and types from the
   existing indexes. Output one JSON per question (location to decide, e.g. `site/data/questions/<id>.json`).
2. **Checks** (offline, automatic first): every `tex` run compiles in KaTeX; every letter and digit of a piece's text
   layer appears in its objects (minus furniture and labels); a render of each piece overlaid on the original image to
   spot misplaced or missing objects; a maths review page listing every maths run's render beside its original crop,
   for a quick manual pass.
3. **Site renderer**: draw a piece's objects (absolutely positioned HTML; text blocks with the papers' fonts and
   KaTeX; `.svgz` drawings; tables) in browse, practice, the paper builder and the PDF export, replacing the page
   crops.
4. **Editor**: selection, move and resize handles; double click to edit a text block (rich text with maths runs as
   atomic chips; double click a chip to edit its LaTeX with a live preview); table column and row resizing; `edited`
   flags; saving.
5. **Clean-up**: remove the crop-based paths from the site once the object renderer covers every view.

## Open questions to settle early

- Maths typesetting: KaTeX restyled to Times, or MathJax 4 with a Times-style font (TeX Gyre Termes or STIX Two)
  and SVG output, which would also simplify the PDF export.
- Fonts for a public site (not now): the papers' faces (Trebuchet MS, Times New Roman, Imprint) are licensed fonts;
  serving them (extracted subsets included) needs web licences or look-alike replacements before the site goes
  public. Until then the site uses the fonts extracted from the papers.
- Maths conversion: rules first, with each result checked by rendering it and comparing against the original's
  glyphs; a per-equation model pass (image → LaTeX) only for what fails the check; then the review page.

## Working with this user

- Keep the user in control of paid model runs: ask, with a token estimate, before every run.
- Don't verify site or UI changes with screenshots or headless renders; say what changed and where to look.
- For small changes, a syntax check or a targeted check is enough; run full test suites only for large reworks.
- Sub-agents run on Opus (`model: "opus"`).
- Python: the README's `.venv` does not exist in the checkout; create it (`python -m venv .venv && .venv/bin/pip
  install pymupdf fonttools`) before running the tools.
- Fixes must be general rules about the documents, never code written for one question.
