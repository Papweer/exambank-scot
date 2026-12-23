# The question format and the site's dataset

Every question in the bank and every user-created or edited question uses format 1. A question stores its content as positioned objects that render as printed on the exam paper, along with its classification and layout metadata. For rendering details, see [site/rendering.md](site/rendering.md); for how the converter builds questions, see [converter/5_assembly.md](converter/5_assembly.md).

## Contents

- [The rules the format serves](#the-rules-the-format-serves)
- [Files and IDs](#files-and-ids)
- [A question](#a-question)
- [A piece](#a-piece)
- [Objects](#objects)
- [Characters](#characters)
- [Marking schemes](#marking-schemes)
- [The development export](#the-development-export)
- [The site's dataset](#the-sites-dataset)
- [Browser storage and the bank format](#browser-storage-and-the-bank-format)

## The rules the format serves

- Edits never affect surrounding layout. A converted question preserves the printed lines, breaks, and positions, and the site renders objects identically for both display and editing.
- Content uses positioned objects rather than reflowing text. Each object has its own `x` and `y` coordinates, and only line spacing, paragraph spacing, and alignment apply inside it.
- Line breaks are stored in the data. Every printed soft or forced line end is explicit, so the browser never wraps text automatically; when you edit text, only lines from the edited line onward re-break ([site/rendering.md](site/rendering.md#re-breaking-rebreakjs)).
- Paper chrome is stored as slots rather than text content. Question numbers, part labels, marks, and option letters fill those slots at render time, and answer space is stored as a numeric measurement on the part.
- Mathematical expressions are stored as LaTeX runs inside text and rendered by MathJax tuned to match MathType. Text that the original paper sets as regular text (such as chemistry equations) stays text, and formulas are never drawn from raw PDF glyphs.
- Text uses the house fonts: `sqa-font` for body text, `sqa-scheme` for Trebuchet MS text, `sqa-code` for code, and `sqa-serif` for house Times text ([fonts.md](fonts.md)). Text in other fonts is re-set or, if none of the house fonts can draw it, rendered into the figure's image.
- Marking schemes render as printed, with each subject's column layout, headings, and rules stored as data ([Marking schemes](#marking-schemes)).
- Groups bind related objects together. A figure groups its drawing with overlaid labels, and an option groups its letter slot with its content, so resizing a group scales all of its children together.
- Legacy data remains readable. Saved questions, papers, and backups use this format, so any format change must still read older data or report what it dropped.

## Files and IDs

| Item | Format | Example |
|---|---|---|
| Course | `<level>-<subject>`, where level is `n5`, `higher`, or `ah`. | `higher-physics` |
| Paper key | `<folder>_<year>`, using the series folder name under `courses/<course>/papers/`. | `modern_2015` |
| Document | `<paper key>_paper`, `_ms` for marking instructions, or `_supp` for supplementary sheets, matching `papers/<folder>/<year>_paper.pdf`. | `modern_2015_ms` |
| Question ID | `<paper key>_p<part>_q<n>` (`Course.questionId`), where `<part>` identifies the paper or section; unique within its course. | `modern_2015_p2_q4` |
| User question ID | `local-` followed by a timestamp in base 36. | `local-mvogi7no` |
| Object ID | `o1`, `o2`, and so on, unique within the question. The converter numbers objects in reading order (frames in order, then children by `y` then `x`), and new objects take the next free number. | `o37` |
| Part label | Dot-joined path of printed labels. | `a`, `a.ii`, `b.ii.A` |
| Frame key | `stem` (for text before the first part, or an entire multiple-choice question) or a part label. In marking schemes, a frame key is a part label or `q` for a question marked as a whole. | `a.i` |

## A question

```json
{
  "format": 1, "course": "higher-physics", "id": "modern_2015_p2_q4", "origin": "official",
  "source": {"paper": "modern_2015_paper", "ms": "modern_2015_ms", "section": "p2", "q": 4,
             "label": "Higher (CfE) 2015 Section 2 Q4"},
  "type": "written", "marks": 11,
  "meta": {"unit": "ODU", "topics": ["PW.spectra", "ODU.universe"], "kind": "calculation", "in_spec": "yes",
           "spec_notes": "", "formulas": ["z=v/c", "v=H0d"], "commands": ["calculate", "explain", "show"]},
  "parts": [
    {"label": "a", "marks": 2, "space": 86.43, "meta": {"topic": "PW.spectra", "skills": [], "kind": "explanation",
     "formulas": [], "routine": true, "challenging": true, "commands": ["explain"]}},
    {"label": "b", "marks": null, "space": 14.38, "meta": {"topic": null, "…": "…"}},
    {"label": "b.i", "parent": "b", "marks": 2, "space": 186.92, "meta": {"…": "…"}}
  ],
  "style": {"size": 11, "lf": 1.2, "ps": 5.65, "sup": {"size": 0.6664, "up": 0.4}, "sub": {"size": 0.6664, "down": 0.25}},
  "ms_style": {"size": 11, "lf": 1.15, "ps": 3.14, "sup": {"size": 0.67, "up": 0.46}, "sub": {"size": 0.5779, "down": 0.2504}},
  "pieces": {"stem": {"…": "a piece"}, "a": {"…": "a piece"}, "b": {"…": "a piece"}, "b.i": {"…": "a piece"}},
  "ms": {"a": {"w": 483.36, "h": 166.1, "marks": "2", "source": ["…"], "objects": ["…"]}, "b.i": {"…": "…"}},
  "ms_head": {"w": 483.36, "h": 29.28, "source": ["…"], "objects": ["…"]},
  "maths": {"12.00e1b0.21n1.00t|1\\times10^{25}": {"w": 0, "h": 0, "d": 0, "svg": "<svg …>"}},
  "maths_styles": [{"params": {"…": 0}}, {"params": {"…": 0}, "op_shift": {"−": 0.01}}]
}
```

| Field | Description |
|---|---|
| `format` | Always `1`. |
| `course` | Course ID. |
| `id` | Question ID. |
| `origin` | Either `official` (from the bank) or `local` (user-created or copied). |
| `source` | Origin metadata from the printed paper: `paper` and `ms` document keys (`ms` is omitted for multiple choice), `section` (`p<part>`), `q` (printed question number), and `label` (formatted from the series name in `course.json`, such as `"Higher 2026 Paper 1 Q1"`). |
| `type` | Either `mcq` or `written`. |
| `answer` | Correct letter for a multiple-choice question (its complete marking). |
| `marks` | Total marks for the question, or the marks for one alternative when `alternatives` is present. |
| `ms_grid` | For user questions, `{num, ms}` giving `{c, x, y}` column positions for the question number and each level's label, inherited from the template scheme for rows that do not yet define them. |
| `additional` | Extra materials printed at the back of a built paper, populated from `additional.json` by `site/build.py`. Each entry is `{part, from, object, kind, line}`, where `part` is `"q"` or a part label, `from` names the source piece when it differs from `part`, `object` is a 1-based index (or list of indices) into that piece's figures, tables, and pictures, `kind` is `diagram`, `grid`, `table`, or `map`, and `line` is `"below"` when a response line prints beneath the diagram. |
| `alternatives` | Top-level labels such as `["A", "B"]` or `["a", "b"]` for questions where the candidate chooses one option, with each alternative summing to `marks`. |
| `answer_pages` | Share of shared answer pages at the end of a paper (used in Environmental Science and old Higher Biology Section C when instructions group multiple questions onto following pages). Questions using `answer_pages` have no answer space on their own pages, and the paper builder appends these pages afterward. |
| `meta` | Question-level classification metadata used by the site (see [`meta`](#meta)). |
| `parts` | Array of part objects in printed order (see [`parts`](#parts)); empty for multiple-choice questions and single-part written questions. |
| `space`, `space_style` | Answer space height and ruling for a single-part written question (using the same structure as on a part), or for a booklet-course question whose printed parts are marked together. |
| `credits` | Acknowledgements formatted as `[{text, parts?, what?}]`, storing the credit text, affected part labels, and reference details such as `"Source A"` or `"(Top image)"`. Part-specific credits appear only when that part is drawn, and copies preserve them. |
| `style`, `ms_style` | Measured typography for the question paper and its marking scheme (see [`style` and `ms_style`](#style-and-ms_style)). |
| `pieces` | Map of frame keys to piece objects (see [A piece](#a-piece)), including `stem`, each part label, and `source:A`, `source:B`, and so on for named sources (carrying a `part` field when linked to a specific part). |
| `ms`, `ms_head` | Map of marking scheme frame keys to pieces, plus the optional header row piece (see [Marking schemes](#marking-schemes)); `ms` is `{}` for multiple choice. |
| `principles` | Reference `{set, types}` linking to general marking principles and type keys in `principles.json` for schemes that mark by question type (see [Marking schemes](#marking-schemes)). |
| `lines` | The lines of its passage it names: `[{from, to, part?, boxes}]`, `part` the part printing it, each box `{piece: "source:case", rect}` on its extract (pt) or `{sheet, page, rect}` on a page of that supplementary sheet (its place in the sheet's pages; `rect` fractions of the page). |
| `criteria` | For an essay, what its scheme's general grid marks it by: `[{name?, marks, bands?}]`, the marks adding up to `marks`, `bands` the grid's mark ranges `[low, high]` from 0 to the criterion's marks. One criterion without a name is one mark for the whole essay. From `course.json`'s `essays`; also in the question's `index.json` entry. |
| `pegs` | The only marks its scheme's grid gives the whole question, rising from 0 to its marks: `[0, 4, 8, …, 40]` for AH French's discursive writing. From `course.json`'s `essays`; also in its `index.json` entry. |
| `units` | How many units of equal marks its scheme marks it in, such as a translation's 10 sense units of 2 marks. From `course.json`'s `essays`; also in its `index.json` entry. |
| `maths` | Map of rendered formulas used in the question (see [`maths` and `maths_styles`](#maths-and-maths_styles)). |
| `maths_styles` | Equation styling parameters for each document when the question contains formulas (see [`maths` and `maths_styles`](#maths-and-maths_styles)). |
| `created`, `modified`, `derived_from` | Timestamps and provenance metadata present only on user questions (see [Browser storage and the bank format](#browser-storage-and-the-bank-format)). |

### Parts

| Field | Description |
|---|---|
| `label` | Dot-joined part label (`a`, `a.i`, `b.ii.A`). |
| `parent` | Parent part label; omitted on top-level parts. |
| `marks` | Mark allocation, or `null` for a lead-in part that only groups subparts. |
| `meta.material` | Relationship between the part and its `source:` piece or supplementary sheet: `uses` (required to answer), `helps` (optional but helpful), or `context` (background only). The interface opens `uses` and `helps` materials alongside the question, and displays `context` in a closed tab. |
| `space` | Answer space in points on the paper. In booklet courses or series, this comes from `answer_space.json` or falls back to `marks` multiplied by the per-mark allowance, capped at `690` pt. None in a course answered on lined paper. |
| `space_style` | Ruling definition: `{k: "lines", first, pitch, x0, x1}`, `{k: "box", top, pad, x0, x1}`, or `{k: "grid", first, pitch, cols, rowH, x0, x1}`. Omitted in booklet courses and series (except questions with a printed character grid). |
| `meta` | Classification labels for the part: `topic`, `secondary_topics` (omitted when empty), `skills`, `kind`, `formulas` (relationships used), `routine`, `challenging`, and `commands` (taken from the part's own text, or inherited from its nearest ancestor). Lead-in parts have `null` or empty values. |
| `depends_on` | Labels of earlier parts that this part relies on. |
| `given` | Given values printed for omitted earlier parts, stored as text runs (such as `[{"s": "a = 2.5 m s"}, {"s": "−2", "sup": 1}]`) or formula runs (`{"tex": "y=2e^{5x}"}`) drawn from `maths` at the question's text size. |

### meta

The export script (`pipeline/tools/sitequestion.ts`) computes question-level `meta` fields from the part classifications.

| Field | Description |
|---|---|
| `unit` | Content unit with the most marks across parts (falling back to skills only when no content unit exists). |
| `topics` | All main topics, secondary topics and skills across parts. |
| `kind` | Task kind with the most marks. |
| `routine`, `challenging`, `material` | Present only on single-part questions, mirroring the single part's values; on multi-part questions, these live on the marked parts. |
| `in_spec`, `spec_notes` | Copied from the classification's `on_course` and `course_note` fields. The site build leaves `spec_notes` out. |
| `formulas` | All relationships used across parts (the classification's `relationships`). |
| `commands` | Command words used across the question, ordered by the course family's list. |
| `dated_note` | Short single-sentence note displayed on questions whose answers depend on outdated law, guidance, or current affairs. |
| `summary` | Custom title on user questions (set via the editor title or Rename in My library). When empty or absent, the site falls back to `"Your copy of …"` or the question's opening words. |

For details on how user questions derive `meta` from their parts, see [site/editor.md](site/editor.md#the-questions-details).

### style and ms_style

Both `style` (for the paper) and `ms_style` (for the marking scheme) store measured typography: `size`, `lf` (line pitch divided by the largest font size on the line), `ps` (space before a paragraph), `sup: {size, up}`, and `sub: {size, down}`. When a document is re-set, it carries the re-set typography instead of the original print values.

### maths and maths_styles

`maths` maps each rendered formula key to its typeset metrics and SVG (`{"<key>": {w, h, d, svg}}`), where `w` is width, `h` is height above the baseline, and `d` is depth below the baseline in points. The key encodes the point size to two decimal places, the formula's overrides, a `|` separator, and its LaTeX string (`mathsKey` in `site/js/core/maths.js`). Settings in the key use short prefixes—`/<ss>`, `e<eq>`, `s<ss2>`, `f<fs>`, `r<rel>`, `b<bin>`, `n<num>`, `u<n1>`, `d<d1>`, `a<arrow>`, `v<vec>`, `t` (serif digits), `l` (house upright letters), `w` (Word widths), and `y<sy>`—producing keys like `12.00e1b0.21n1.00t|…`, with all numbers formatted to two decimal places except `eq`.

On the published site, each formula SVG references glyphs with `<use href="#g…">` from the course's glyph sheet (or the question's subset during the build). In the development export and in user questions, glyph outlines are embedded directly in the SVG ([site/rendering.md](site/rendering.md#formulas-and-the-glyph-sheet-mathsjs)). User questions and their drafts retain only the `maths` entries for formulas they actively render ([site/editor.md](site/editor.md#undo-drafts-and-saving)), and importers only accept keys in this canonical format.

`maths_styles` stores per-document equation styling measured from each document's formulas (`styleEntry` in `pipeline/maths/styles.ts`), with the paper at index `0` and the marking scheme at index `1`. A formula run's `eq` field selects which entry to use (defaulting to the paper's style). The published site renders pre-typeset SVGs from `maths`, while the editor typesets live edits using `maths_styles`.

| Field | Description |
|---|---|
| `params` | MathJax font parameters (`num1`, `denom1`, `sub1`, `sub2`, `sup1`–`sup3`, `sup_drop`, `scriptspace`, and `nulldelimiterspace`, in em) where the document differs from the shared style. |
| `ink` | Ink-to-ink gaps before and after dots (in em) when customized by the document: `"⋅"` sets MathType's operator dot (`\cdot`) spacing, and `"point"` sets text-point spacing between digits. |
| `cdot` | Space on either side of Word's Cambria Math dot (`{"·": [0.19, 0.19]}`, in em). |
| `point` | Extra space before and after text points between two digits (for example, `[-0.04, 0]` to tighten a Word scheme's middle dot). |
| `op_ink`, `op_shift` | Custom ink gaps by operator character and the operator's horizontal shift within its gap (in em). |
| `bracket` | Ink gaps around brackets by side and neighbor category (letter or other), or `null` when the document does not space brackets by ink. |
| `stretch_pad` | Internal padding for stretched brackets. |
| `matrix_gap` | Column spacing in matrices. |
| `script_frac` | Stacked fractions inside powers as MathType sets them, keyed by base type (`sup` for letters or digits, `close` for closing brackets, specifying numerator, bar, and denominator raises in em) plus bar thickness `rule` (in em). |
| `surd` | Radical geometry as MathType sets it: bar `floor` above the line, height `over` the radicand, sign `foot` below the line, operand gap `left` of the sign's ink, `inside` gap before the radicand's ink, and bar `end` overhang past the radicand. |

## A piece

A piece represents a framed container of objects, such as a question stem, a part, a marking scheme row, or a marking scheme header.

```json
{"w": 426.41, "h": 13.3,
 "source": [{"doc": "modern_2015_paper", "page": 19, "rect": [24, 208.47, 505.61, 309.55], "at": [63.22, 209.82], "dy": 0}],
 "objects": [
   {"id": "o10", "t": "slot", "k": "label", "part": "a", "x": 24.65, "y": 0},
   {"id": "o11", "t": "text", "x": 47.33, "y": 0, "w": 360,
    "paras": [{"runs": [{"s": "Explain how these dark lines in the spectrum of sunlight are produced."}]}]},
   {"id": "o12", "t": "slot", "k": "marks", "part": "a", "x": 426.41, "y": 0.01}
 ]}
```

| Field | Description |
|---|---|
| `w` | Column width (the paper's text margin, or the scheme's rightmost vertical rule). |
| `ticks` | Options for tick-box questions as `{key, at, box}`, where `key` is an internal letter that is never shown, `at` is the printed box position, and `box` is the clickable hit area. |
| `h` | Minimum frame height; if an object extends lower, the rendered frame expands to fit (`frameHeight`). |
| `x0` | Left edge when content extends left of `x = 0` (`0` or negative). |
| `source` | Source page regions (`doc`, `page`, `rect`, page origin `at`, and vertical frame offset `dy`, which marks where the builder may split across pages). |
| `objects` | Array of objects inside the frame (see [Objects](#objects)). |
| `spaces` | Intermediate answer spaces inside the piece (see below); the editor can resize, rule, move, and add these. |
| `marks` | Maximum mark for a marking row (see [Marking schemes](#marking-schemes)). |
| `same` | Replaces all other frame fields with `{"same": "<first part>"}` when a part shares another part's printed frame. |

Coordinates are measured in PDF points with the origin at the top-left and `y` increasing downward. Every object is positioned relative to its parent frame (a piece, group, or table cell). On question papers, `x = 0` aligns with the question-number margin (or the region's `at` origin for a wide block printed above a right-column question). In marking schemes, `x = 0` aligns with the table's leftmost vertical rule so rows and headers stack cleanly.

A piece includes content printed inside the answer area (such as grids or tables to complete), while blank answer space, ruled lines, empty answer boxes, and character-box writing grids are omitted and stored in `space` instead. Intermediate answer spaces inside a piece appear in `spaces` as `[{y, h, k, note?, …}]`, where `k` is `blank`, `lines`, `box`, or `grid` with `space_style` fields, and `note` marks the top of a heading shown only when the space is visible. All pages except the paper builder collapse `spaces` (`closeSpaces`); the builder sizes each one independently (named `a@1`), and the editor displays them as printed.

### Merged parts

When two parts print in the same frame, the second part stores `{"same": "<first part>"}` in `pieces` or `ms` instead of its own frame. The shared frame holds the label and mark slots for both parts, each tagged with its own `part` ID. The site renders the shared frame whenever either part is shown, and the editor edits it under the first part.

## Objects

Every object carries `id`, `t` (type), `x`, and `y` (top-left coordinates in its parent frame). Text objects also support `rot` for clockwise rotation in degrees about their top-left corner as printed, while images and non-option groups support `rot` when rotated in the editor.

### text

A `text` object holds a block of paragraphs set in the house fonts.

| Field | Description |
|---|---|
| `w` | Block width used for alignment, justification, and line wrapping during edits. |
| `paras` | Array of paragraph objects. |
| `size`, `lf`, `ps` | Overrides for body font size, leading factor, and paragraph spacing when they differ from the frame's style. |

Paragraph objects use these fields:

| Field | Description |
|---|---|
| `runs` | Array of text, formula, break, and tab runs; lines break only at `lb` runs, `br` runs, or the end of the paragraph. |
| `align` | Alignment: omitted for the side the paragraph starts from (left, or right for Urdu, Arabic and Hebrew), `l` for left in one that starts from the right, `c` for centered, `r` for right, `j` for justified (justifying the last line only if it would overflow), and `ja` for all lines justified (never justifying a line ended by `br`). The converter writes `j` and `ja`; the editor also writes `l`, `c` and `r`. |
| `hang` | Hanging indent in points; subsequent lines start at this offset, and `tab` runs jump to it. |
| `track` | InDesign-style tracking in thousandths of an em added after each character (negative values tighten spacing). |
| `kern` | Set to `0` when printed without kerning pairs. |

The `track` and `kern` fields are hidden data: the editor provides no controls for them and preserves them on edits just as InDesign does ([site/editor.md](site/editor.md#text)).

Text runs (`{"s": "…"}`) support these fields:

| Field | Description |
|---|---|
| `s` | Character string (see [Characters](#characters)). |
| `b`, `i`, `u` | Set to `1` for bold, italic, or underline. |
| `sup`, `sub` | Set to `1` for superscript or subscript, scaled and shifted by the style's `sup` or `sub` metrics. |
| `size` | Font size override in points. |
| `color` | Text color when not black. |
| `track` | Tracking override when it differs from the paragraph's tracking. |
| `sx`, `sy` | InDesign horizontal and vertical scale factors when printed stretched or condensed. |
| `font` | Font override: `"scheme"` for `sqa-scheme`, `"code"` for `sqa-code`, or `"serif"` for `sqa-serif`. |

<a id="formula-run"></a>A formula run (`{"tex": "…"}`) stores LaTeX plus any per-formula overrides that differ from the shared defaults (`shared/mathjax/style.json`). The editor can modify every field below except `_ph` ([site/editor.md](site/editor.md#formulas)).

| Field | Description |
|---|---|
| `tex` | LaTeX source (see [Decimal points in formulas](#decimal-points-in-formulas)). |
| `size` | Font size override in points when it differs from the surrounding text. |
| `eq` | Index into `maths_styles` (omitted for the paper's style, `1` for the marking scheme's style). |
| `ss` | First-level script scale relative to the formula size. |
| `ss2` | Second-level script scale when it differs from `ss`². |
| `fs` | Inline fraction (`\frac` in text style) scale when it differs from `ss`. |
| `rel`, `bin` | Spacing on either side of relations (`= ≈ < →`) and binary operators (`+ − × ±`) in em, from `0` to `1`. |
| `num` | Number scale relative to the formula size (`1` when digits match letter size; omitted for MathType's 11 pt in 12 pt default). |
| `n1`, `d1` | Display fraction numerator and denominator shifts (TeX `num1` and `denom1` in em) when they differ from the document style. |
| `vec` | Vector arrowhead height in em for `\overrightarrow` drawn on a thin shaft (MathType uses `0.14`; omitted uses the font default of `0.5`). |
| `arrow` | Minimum arrow length in em, stretching labelled arrows as needed without scaling the arrowhead (omitted uses glyph widths: `→` `0.987`, `↔` `1.042`, `⟶` `1.6`). |
| `digits` | `"serif"` when digits print in Times; omitted for the house font. |
| `letters` | `"sans"` when upright Latin and Greek letters print in the house sans font; omitted for serif. |
| `word` | `1` when digits and italic letters use Word's Cambria Math widths; omitted otherwise. |
| `sy` | Vertical scale factor when the formula was printed stretched or squashed. |
| `dy` | Vertical offset in points below the line's baseline. |
| `_ph` | Printed bounding box `{w, h, d}` in points, used to place the formula or draw a placeholder box before typesetting. |

Special inline runs represent layout controls: `{"lb": 1}` for a soft line break where the printed line wrapped, `{"br": 1}` for a forced line break, and `{"tab": 1}` for a tab stop jumping to the paragraph's `hang` offset.

### img

| Field | Description |
|---|---|
| `src` | Path to a figure file in the course dataset (`q/<id>/fig-<n>.svg`), or a data URL in user questions. |
| `w`, `h` | Dimensions in points. |
| `rot` | Clockwise rotation in degrees about the image center when rotated in the editor. |

Figures export as SVGs with text converted to outlines and embedded bitmaps sampled at site resolution. If an SVG exceeds 2 MB (`SVG_MAX`) or uses blend modes, the converter exports a PNG instead (`pipeline/render/svg.ts`).

### shape

| Field | Description |
|---|---|
| `k` | Either `line` (drawn from `(x, y)` to `(x + w, y + h)`) or `rect`. |
| `w`, `h` | Width and height (or delta for lines). |
| `stroke` | Line width in points (`0.5` by default); lines `2` pt or thicker render as shading beneath text. |
| `color` | Line color when not black. |
| `fill` | Fill color for rectangles, such as header shading. |
| `dash` | `1` for dashed lines. |
| `cap` | Line cap style when not square: `butt` or `round` (used on thick header bands). |

Shapes represent marking scheme rules that are not part of a table, plus header shading. You cannot add shapes in the editor.

### group

| Field | Description |
|---|---|
| `w`, `h` | Bounding box dimensions. |
| `children` | Child objects positioned in the group's coordinate frame. |
| `role` | Either `figure` or `option` (omitted for user-created groups). |
| `key` | Option letter when `role` is `option`. |
| `rot` | Clockwise rotation in degrees about the group center when rotated in the editor (never set on options). |

### table

| Field | Description |
|---|---|
| `cols`, `rows` | Arrays of column widths and row heights in points. |
| `cells` | Array of `{r, c, rs?, cs?, children}`, placing child objects inside the cell at row `r` and column `c` with optional row or column spans (cells may contain nested tables). |
| `rules` | Rule segments `{h: [[edge, c0, c1, width?]], v: [[edge, r0, r1, width?]]}` specifying horizontal rules along row `edge` from column `c0` to `c1`, and vertical rules along column `edge` from row `r0` to `r1`, with optional `width` overrides (such as a `2` pt border around fillable cells). Omitting `rules` draws a full grid. |
| `stroke` | Default rule width in points. |
| `rowkeys` | Option letter for each row in a "which row" multiple-choice table (using `""` for non-option rows). |

### slot

Slots mark where printed paper chrome appears. In the editor, slots behave as movable chips that you cannot type into, delete, or copy.

| `k` | Content | Fields |
|---|---|---|
| `num` | Question number (such as `"4."` in bold), aligned to the printed number's right edge. | `form` with `#` as the number placeholder (`"Question #"`, `"#"`, `"1.##"`), plus `font`, `size`, and `b` in schemes when styled differently. |
| `label` | Part label (such as `"(a)"`). | `part`, and `i` when italicized. |
| `marks` | Part or question marks in bold (`part` is `"q"` or omitted for whole-question marks), positioned at the right edge on papers or where printed in schemes. | `part`, and optional `steps` (such as `[2, 2]` for `"2,2"`) shown while they sum to the part's marks. |
| `key` | Option letter for the enclosing option group or table row. | `key` when present. |

The site populates slots at render time (`fillSlots` in `site/js/ui.js`; `filled` in `site/js/core/scheme.js`).

## Characters

- Signs printed in two widths append `U+FE00` (a variation selector) for the alternate width. This applies to `"×"` and `"−"` in Trebuchet 2010 (where plain codepoints use the Symbol design in `sqa-font`), `"°"`, `"·"` for a raised full stop on a full stop's advance, and `"="`, `"+"`, and `"×"` in the heavier Times New Roman design used in 2012–2015 `serif` schemes. `sqa-font` and `sqa-serif` supply dedicated glyphs for each variant ([fonts.md](fonts.md)), and the layout engine assigns each its own advance width.
- Tick and cross marks distinguish font designs by variation selector because Unicode shares their codepoints: `"✓"` and `"✗"` use Wingdings by default, `U+FE00` selects Wingdings 2, and `U+FE01` selects Zapf Dingbats.
- Special space characters (sixth, eighth, hair, en, and em spaces, or runs of them) represent gaps that were printed wider or narrower than a normal word space.
- Step numbers use circled numerals (`①`–`⑳`), and step letters use circled capitals (`Ⓐ`–`Ⓩ`).

### Decimal points in formulas

Formulas preserve the exact dot character and advance width from print: `\cdot` represents MathType's Symbol operator dot spaced per document preferences, `·` represents Word's Cambria Math dot, and `.` or `{·}` uses the digit font's advance width (`0.302` and `0.367` em in Trebuchet 2010; `0.25` and `0.333` em in Times New Roman). Variation selectors mark cross-font substitutions: `.` + `U+FE00` selects Times New Roman's full stop, `.` + `U+FE01` selects Trebuchet MS's (`0.367` em), and `·` + `U+FE00` selects a middle dot on a full stop's advance (used for raised full stops in older papers). MathJax tuning draws each variant from its corresponding glyph.

## Marking schemes

A written question's marking scheme consists of frames structured just like question pieces, storing each subject's columns, titles, and rules as data ([site/rendering.md](site/rendering.md#marking-schemes-drawn-as-printed-schemejs)).

- `ms` maps each marked part label (or `q` for a question marked as a whole) to a frame anchored at the scheme's left vertical rule. Each frame contains everything in that part's printed region—label columns, tables, standalone rules, text, and figures—with question numbers, labels, and maximum marks represented as slots. Merged parts use `{"same": …}` as described in [Merged parts](#merged-parts).
- Each frame's `marks` field holds its maximum mark as a string (such as `"3"`), taken from its marks slot or summed from the classification or paper (for example, `"2,2"`). Schemes that award marks per line of working (such as old AH Mathematics) keep those line marks as text and sum them for `marks`. A frame has `marks: null` when it has no single mark of its own, typically on merged frames where individual slots display each part's marks.
- `ms_head` holds the header row frame printed above the question's first marking frame (including titles, shading, and rules), or is omitted if the scheme has no header.
- Multiple-choice questions have no marking rows (`ms` is `{}`), relying solely on `answer`.
- Social-subject schemes print general marking principles and per-question-type criteria before the questions. Instead of duplicating these into question frames, the exporter stores them once per course revision in `principles.json` and links questions via `principles`.
- Older schemes convert labels to house format (`"8."`, `"(c)"`, `"(i)"`) and strip outer-margin question-total columns (`scheme_columns` in [converter/2_index.md](converter/2_index.md#a-schemes-columns)).

## The development export

The converter writes each question to `courses/<course>/pipeline/export/q/`, which is excluded from git. These files use sorted keys and omit classification metadata (`meta`), keeping marks from the paper index.

| File | Description |
|---|---|
| `<id>.json` | Question JSON in format 1 without `meta`. |
| `<id>/` | Figure assets (`fig-<n>.svg` or `.png`). |
| `<id>.work.json` | Intermediate work file read by automated checks and omitted from the site export ([converter/5_assembly.md](converter/5_assembly.md#the-work-file)). |

## The site's dataset

Running `node pipeline/run/cli.ts export-site --course C` (`pipeline/tools/export-site.ts`) generates a course's git-tracked site dataset from the development export, index files, classification, and `course.json`. The exporter writes files only when their byte content changes, deletes stale files under the course folder, and re-renders sheet page images only when the source PDF changes (tracked in `cache/site-res.json`). Questions, keys, and index entries are written in canonical order, with identical questions merged via `identical.json` into one primary entry whose `also_in` field lists `{paper, section, q}` for the duplicates.

| File | Description |
|---|---|
| `site/data/courses.json` | Array of `{id, name, level, subject}` for every exported course, sorted by level then subject. |
| `site/data/manifest.json` | Provenance record `{course: {runs, stamps}}`; not published to the live site. |
| `site/data/<course>/index.json` | Per-question index entries used for filtering in Browse, Practice, and the paper builder (detailed below). |
| `site/data/<course>/search.json` | Map of `{id: words}` containing the text runs and formula characters of the question and its marking scheme rows (not `ms_head`), for full-text search (with variation selectors stripped so queries like `"90°"` match), and in Chinese courses the Chinese they print. |
| `site/data/<course>/search_texts.json` | The texts questions are asked about, each once, for search: `{texts: [{k, s}], of: {id: [places in texts]}}`, where `k` is `supp:<n>` for a supplementary sheet or the piece's key (`source:case`) for a source that several questions share, and `s` its words. Absent when there are none. |
| `site/data/<course>/taxonomy.json` | Course taxonomy containing `units` (overridden by `unit_names` in `course.json`), `topics`, `kinds`, `formulas` (grouped relationships from `taxonomy.md`), and `relationships` (rendered as `{svg}` from `relationships.json` or `{text}`). `moved` maps each code that has left these lists to those that replaced it (`{old: [new, …]}`, from the course's `moved.json`), absent when there are none. |
| `site/data/<course>/profile.json` | Course configuration copied from `course.json` (`family`, `series`, `share_codes`, `options`, `units_short`, `exam`, `exam_format`, `sample`, `answers`, `formulas` where `false` treats `$…$` in `given` as plain text) plus sheet IDs. |
| `site/data/<course>/principles.json` | Marking principles `{sets: [{id, papers, ms_style, general, types}]}` grouped by course revision, where `general` and each entry in `types` (keyed by slug) are formula-free pieces carrying `title`, `from` (newest source paper), and `ms_style`. |
| `site/data/<course>/glyphs.svg` | Deduplicated glyph sheet containing every glyph used by the course's formulas (present on courses with formulas). |
| `site/data/<course>/q/<id>.json` | Complete question JSON with classification metadata and credits applied. |
| `site/data/<course>/q/<id>/` | Question figure files. |
| `site/data/<course>/res/<sheet>.json` and `res/<sheet>/` | Reference sheets (such as data or relationships sheets) structured as `{format, course, id, title, pages: [{w, h, text, objects: [img]}], edition?, older?}`, where each page is a vector SVG without page numbers alongside its text layer file. |
| `site/data/<course>/res/<paper>-supp.json` and `res/<paper>-supp/` | Paper supplementary sheets structured as `{format, course, paper, title, sheets: [{n, title, for: [{q, parts}], spread, credits?, pages: [{src, w, h, turn, head?}]}]}`, where `turn` is `90` or `270` for rotated pages, `head` locates the heading box, `credits` holds booklet acknowledgements (`[{text, what?}]`), each page SVG omits footers ([converter/5_assembly.md](converter/5_assembly.md)), and `text` points to a reading-order text layer (`{format, w, h, runs: [{s, x, y, size, w, a?}]}`). |

Each entry in `index.json` includes `id`, `source`, `also_in`, `type`, `section` (`mcq`, `written`, `calc`, `noncalc`, or a course-named section), `marks`, question `meta` fields (`unit`, `topics`, `kind`, `routine`, `challenging`, `in_spec`, `spec_notes`, `formulas`, `commands`), `answer`, optional `alternatives` and `criteria`, `parts` (with `label`, `parent`, `marks`, `space`, `meta`, `depends_on`, and `given`), and `supp` (numbers of linked supplementary sheets).

During the site build, `site/build.py` bundles each course into a `course.json` (containing the index, taxonomy, relationships, profile, sheets, supplementary sheets, and question hashes), a `search.<v>.json` of its search text fetched when Browse's search is first used, plus individual full question files and figures. The bundled index trims unused fields and adds `v`, a hash of the question file ([site/overview.md](site/overview.md#the-build)).

<a id="what-the-browser-keeps-the-bank-format"></a>
## Browser storage and the bank format

User questions and paper-builder state live in the `question-bank` IndexedDB database, version 2 (`site/js/bank.js`). The site loads all records into memory on startup, writes question edits immediately, and saves papers as described in [site/pages.md](site/pages.md#export-keeping-and-sharing). In environments without IndexedDB (such as some private browsing windows), data persists only for the current visit; opening the database creates any missing object stores, while `localStorage` holds separate settings and state ([site/overview.md](site/overview.md#what-the-browser-keeps)).

| Store | Key | Record |
|---|---|---|
| `questions` | `q.id` | `{q}` holding the full question (legacy records that retain a `versions` property keep it unread). |
| `drafts` | Question ID (bank ID for unsaved copies) | `{at, snap}` holding unsaved editor state, where `snap` is a JSON string of `{pieces, ms, parts, answer, meta, marks}` (`bkSnapOf`). |
| `papers` | `course` | `{course, papers, hand}` holding saved papers (`{id, title, at, snap}`) and the active paper (`{snap, current, at, changed}`, where `current` links to the opened saved paper and `changed` tracks unsaved edits). |

Practice sets and drawings live in separate databases, `practice-sets` and `drawings` (version 1 each). Each tab closes its connection to these automatically if another tab requests a newer database version.

| Database | Store | Key | Record |
|---|---|---|---|
| `practice-sets` | `sets` | `"<course>/<id>"` | `{key, course, id, run}` for any finished or partially marked practice set. `run` stores `{id, items, match, mode, timer, name, chosen, done, pgot, mcOk, start, used, limit, finished}` (`PR_SET_FIELDS`), capturing each item (`{id, parts}`), chosen answers, part marks, ticked multiple-choice rows, and elapsed or allowed seconds. |
| `drawings` | `ink` | `"<course>/<id>"`, or `"p/<course>/<run>/<id>"` for the practice set in hand; either with `#ms` for the marking scheme's | `{key, course, id, run, ms, format: 1, strokes}` (`run` only on a practice set's, `ms: true` only on a scheme's). Each stroke is `{tool, c, w, key, pts}`: `tool` is `pen`, `hl` or `text`, `c` a hex colour, `w` the width or text size in points, `key` the frame it belongs to (a scheme's row on a scheme's; Practice's slice of a piece cut at its spaces, `a@1`), and `pts` its points `[x, y]` in that frame's points, rounded to 0.1. A text adds `text`, with one point. |

A user question follows format 1 with `origin: "local"`, ISO `created` and `modified` timestamps, and `derived_from: {id}` when copied from the bank (the source question's ID). User questions embed drawings and pictures as data URLs and inline all formula glyph outlines (`bkPortable`), isolating them from changes to the bank; while loaded in the browser, pictures convert to object URLs (`bkShort`). On the active course, each user question receives a synthetic index entry (`bkEntry`) so all pages handle it like a bank question, with from-scratch questions using `{paper: "local_<year>", section: "", q: 1, label: ""}` for `source`.

When you create a question from scratch (`edBlank` in `edpage.js`), the editor populates `format`, `course`, `id`, `origin`, `created`, `modified`, `type`, `marks`, `meta` (`unit`, `topics`, `kind`, `formulas`, `commands`, `in_spec: "yes"`, `summary`), `parts`, `pieces`, `ms`, and an empty `maths` map. It copies `style` (and `ms_style` for written questions) from the course's newest written bank question.

Bank files export a course's user questions for sharing as `{"format": 1, "kind": "bank", "course", "questions": […], "assets": {}}` (`bkFile`). Full backups (`bkBackup`, saved as `My questions (date).json`) extend that structure across all courses and add `"papers": [{course, title, snap}]`, `"sets": [{course, id, run}]` and `"ink": [{course, id, ms, strokes}]` (the drawings on questions and schemes, `ms: true` on a scheme's, not a practice set's). Importing (`bkTake`) accepts bank files, single question objects (any object with `pieces`), or paper files, routing each question to its own `course` if known to the site (or falling back to the file's course or active course) while ignoring legacy `versions` fields. Restored practice sets are skipped if a matching course and ID already exist, remap user question IDs to new local IDs, validate every field, and drop `match` (`prSetsTake`, `prSetClean`).

Paper files package a built paper and any user questions it references as `{"format": 1, "kind": "paper", "course", "paper": {title, basket, keep, given, space, breaks, pbreaks, L, cover}, "questions": […], "assets": {}}` (`bdFileOf`, saved as `<title>.paper.json`). Importing a paper file from My library adds it to that course's saved papers without overwriting the active paper in hand (`bdImportPaper`). Papers containing only bank questions can also be shared via URL as base64url-encoded JSON in the fragment at `/<course>/build#p-…` ([site/pages.md](site/pages.md#export-keeping-and-sharing)).

Because imported files and share links are untrusted, the importer validates and sanitizes every structure before saving:

- Each question (`bkClean`) must use valid identifiers and keys for `type`, `marks`, `section`, `answer`, `unit`, `topics`, `kind`, `parts`, and objects (`BK_KEY`), strip `<`, `>`, `"`, `&`, and backticks from relationship names (`BK_REL`), match allowed frame keys and `same` pointers (`BK_FRAME`), restrict object types and numeric fields, allow only `data:image/` URLs for images, and sanitize formula SVGs down to safe MathJax elements (`svg`, `g`, `use`, `rect`, `line`, `path`, drawing attributes, and local `#…` `href` values via `bkSvg`). Invalid questions are skipped and counted in the import summary.
- Every imported user question receives a fresh `local-…` ID (`bkTake`), unless an identical copy already exists locally, in which case imported papers re-point to the existing ID.
- Drawings (`inkTake`, `inkClean`) keep only strokes of a known tool with a hex colour, finite numbers, a valid frame key and plain text, follow their user question to its new ID, and replace the drawing already on that question.
- Papers from files or share links (`bdCleanSnap`) retain only valid question IDs and part labels, coerce stated results to plain text, keep and clamp known layout settings (`bdCleanLayout`: extra answer pages `0`–`6`, time `5`–`600` minutes), and sanitize cover fields so custom paragraphs preserve only bold, italic, and line breaks (`cvFromFile`).
