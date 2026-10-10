# Paper builder — design and plan

What the builder is now, the decisions behind it, and what is still to build (phase 4: questions as text; phase 5:
text editing and the cover editor; phase 6: self-marking). The README describes how to use it; this is the why and the
how.

## 1. What exists

**One paper, one renderer.** `papermodel.js` holds the paper (title, subtitle, layout, items) and the rules that
derive from it: which leaf parts an item shows, its marks, the relabelling of parts when some are left out, the
answer space of a part. `blocks.js` turns a paper into a flat list of blocks: booklet markers, covers, sheets, the
Section 1 instructions page and answer grid, section headings and, per question, a header (the editor's control
anchor), stem, given results, parts, answer space and page breaks. `pages.js` measures the blocks and fills A4 pages
(595.28 × 841.89 pt, 36 pt margins) at print scale, restarting numbering per booklet, then resolves page references,
adds "[Turn over" and the MARKS header, and places each marking-scheme section level with its question.

The same blocks feed the builder (with edit controls), the paper view (read-only) and the PDF: `pdf.js` copies the
rendered pages position for position (crops, text runs, boxes, bubbles), and the browser's print prints the page
boxes, so screen, print and PDF agree. The marking scheme PDF is laid out separately in the SQA marking-instructions
table style, using the original marking rows with their number and label cells redrawn.

**Item state.** `{id, parts, given, space, breaks, note}`: `parts` is null (whole question) or the leaf labels kept;
`given` overrides the stated result of a dropped part; `space` is answer space set by hand per part (lines of
21 pt); `breaks` holds page breaks before the question (`*`), after it (`$`) or before a part label. Papers travel as
`paper.json` (Share → download; Saved papers → import).

**Layout.** `answerSpace` (1 = each part's exam spacing from the pipeline's `space`, 0 = none, answers on separate
paper and no answer grid), `numbering`, `booklets` (Paper 1 + Paper 2 by default), `cover`, `marksTable`,
`dataSheet`, `relationshipsSheet`, `extraPages`, `relabel`, `showSource`, `instructions` (custom cover text; no UI
until the cover editor).

**Pipeline support.** `tools/parts.py` records the printed part labels (`lab`, `plab`) for the question and the
marking rows (`ms_lab`); `tools/crops.py` records the question number's box on whichever crop carries it (`num`),
each part's original answer space (`space`), and trims crops to ink while ignoring isolated specks; `export_site.py`
records the number's face and size (`num_font`), the sheets (`sheets.json`) and merges the embedded font subsets
into one web font per face (`fonts.py merge_faces`).

**Model of the layout**: the SQA question-and-answer booklet (`past_papers/reference/`, the 2025 N5 papers), which
the merged single-sitting Higher is expected to follow from 2027. Decisions taken along the way: compact layout only
(the original pages are never reproduced whole), blank answer space, crops left-aligned at the paper's margin,
question numbers in the paper's own face, variants chosen when a question is added (no seed), sharing by file only.

## 2. Editor interactions

- Hover anywhere on a question → its control bar (parts, variant, page break, remove); the bar belongs to the
  question's blocks and survives the gap between them.
- Contents list (left, sticky): drag a row anywhere to reorder within its section (rows slide live), click to jump,
  ⋯ menu for the question's options; the Paper 1 / Paper 2 buttons jump to a booklet.
- On the page: the ⋮⋮ grip drags a question past others of its section (blocks slide; pages re-flow on release);
  the bar under an answer space resizes it (double-click resets); "+ space" and "⤓ page break" on part hover.
- Dragging near the top or bottom edge scrolls the window.
- Changing the answer-space option asks before discarding hand-set spaces.

## 3. Phase 4 — questions as text

**Why.** Every question and marking row is a vector crop: real glyphs with per-glyph positions, in the paper's own
font. That reproduces the page exactly but makes everything else hard: editing a value means patching `<tspan>`s,
numbering and part labels are overlays measured from the original page, the answer space is measured from the
original page, the PDF copies positions, and old papers keep their old two-column look. Converting the bank once
into structured text plus figures removes all of that: editing becomes text editing, numbering and labels are plain
text, the PDF is ordinary text and images, old questions get the modern look, search is exact, and the files shrink
from ~35 KB per crop to a few hundred bytes. The marking scheme is converted with the questions, because an edited
value must be reflected in its scheme.

**Not gradual.** The site is not live, so there is no fallback path: the whole bank is converted, reviewed, and then
the renderer switches over. The original crops stay in the repository as the source of figures and for the review
tool; the site stops shipping whole-question SVGs.

**What the crops contain** (checked on the current export): 973 question crops for 734 questions and 367 marking
crops; 905 question crops have vector paths, 615 have more than 20 (diagrams, tables), 130 embed a raster photo.
Modern papers (2015 onwards) have clean per-line text runs with font, size and per-glyph positions, bold and italic
as separate faces, Greek and operators in Symbol fonts mapped to Unicode. The old Higher PDFs glue words together in
the SVG export ("ofthe", options run into one string) but PyMuPDF's word extraction, which `tools/cache/` already
holds, splits them correctly, so the words cache is the source for text, not the SVGs. Display maths is the hard part:
a nuclear equation comes out of the text layer as the runs "2231", "1120", "HHHen", "+ → +"; fractions are a bar
path with stacked runs; vectors are arrows drawn over letters. Tables are a grid of ruled paths with text cells.

**Block model.** A question is a stem and parts (as now); a stem, a part and a marking row each hold a list of
blocks:

- `p` paragraph: runs `{s, b, i, u, sup, sub}` (text, bold, italic, underlined, superscript, subscript); inline maths
  as a run `{tex}`; `align` (center / right) or `indent` (pt) where the paper sets the line away from the margin. A
  variable is an italic single-letter run followed by its sub/superscript runs: the renderer typesets those with
  KaTeX in the paper's own maths faces (Times italic for variables, the body sans for digits and words).
- `math` display maths: `{tex}`, rendered by the KaTeX already in `tex.js`.
- `fig` figure: `{file, w, h, align}`, an SVG crop of a bounding box of the original page including the labels
  inside it (prose the box overlaps is painted out). Nothing is ever redrawn; a figure is always a crop.
- `table`: `{rows: [[cell blocks]], colw, rowh}` from the ruled grid, with the original column widths and row
  heights in points and each column's alignment on its cells.
- `opts` MCQ options: `[[letter, blocks]]`.

House rules for the text: the SQA decimal point (middle dot), `×10⁻²⁷`, units with negative powers (`m s⁻¹`),
normalised once (the papers use two different middle-dot code points).

One text face for the whole bank (the merged Trebuchet 2010, so old questions take the modern look), with the
PDF embedding that face and either the KaTeX fonts or a rasterised image per maths block.

**Pipeline, in order.**

1. **Automatic draft.** From the words cache and `page.get_drawings()`: paragraphs with bold/italic from the face and
   sub/superscripts from the 6–8 pt runs displaced ~4 pt; option lists; tables from the ruled grid; figures by
   clustering paths with the short runs inside the cluster's box; maths left as positioned glyphs. Every block carries
   flags naming the reason it needs a closer look: stacked runs, fraction bar under text, text inside a path cluster,
   unknown glyph code, rotated text, hyphen at line end, prose beside a figure. The draft is complete for every item;
   nothing is left to the model that a rule can do.
2. **Model pass.** One item = one question part with its marking row, as a PNG rendered from the original PDF plus
   the draft blocks plus the raw text layer. The model corrects the draft and transcribes the maths to LaTeX, under a
   fixed JSON schema and a grounding rule: every digit and word in the output must exist in the text layer. One item
   per call with no shared context, through the API in batch, cached per item so a re-run only redoes items whose
   input changed. The model may adjust or split a figure's box; it never draws. Flagged blocks get the effort;
   unflagged blocks are confirmed. (The earlier model-assisted classification passes worked from the text dumps alone
   and were unreliable in places; the image, the schema and the grounding rule are what this pass adds.)
3. **Checks**, each failure sending the item to review:
   - character multiset of letters and digits against the text layer, after the symbol-font and middle-dot
     normalisation;
   - every LaTeX fragment compiles in KaTeX (Node, during the pipeline);
   - numbers in the marking row that also appear in the question match it;
   - a second, independent model call acts as judge with only the original PNG and a render of the converted item,
     and must answer "identical content" or name the difference.
4. **Review.** A side-by-side page (original crop, converted render) with keyboard approve / reject / note; items that
   passed every check are green and skimmed, the rest read properly. Rejects go back through step 2 with the note.

**Development subset.** About twenty parts with their marking rows chosen to cover the hard cases, kept as golden-file
tests (expected JSON) so a heuristic change that breaks one is caught: an old Higher Paper 1 page (glued words, two
columns, options without spaces), a Revised Higher question, a nuclear equation and a table, a graph with rotated
axis labels, a question with a photo, a fraction, a vector arrow, a marking row with long working and one with a
diagram. Then one complete paper with its scheme as the rehearsal, then the full run.

**Site changes.** `render.js`, `blocks.js` and the marking column render blocks instead of crops; `pdf.js` writes
text and images rather than copying positions; `svg.js` keeps inlining figures. `lab`, `plab`, `num`, `num_font`,
`partOverlays`, `numOverlay`, the `space` measured from the original page and the per-face web fonts other than the
chosen one are removed. Answer space becomes a per-part default by marks, hand-adjustable as now. Filters gain exact
full text.

**Estimates.** About 1,400 parts plus marking rows; model cost low (a few million tokens in batch); pipeline, review
tool, renderer and PDF changes two to three weeks; human review with the checks in place one to two days. Remaining
risks all surface as flags or check failures rather than silent errors: the long tail of maths, private-use glyph
codes in the oldest papers' Symbol fonts, text wrapped beside figures in old papers.

(A)-(D) sub-items printed inside a part are split into parts of their own (`tools/parts.py`, labels such as
`c.ii.A`) when the scheme marks each of them separately; otherwise they stay one part.

**Steps.** 1 block model, renderer for blocks and the golden subset; 2 automatic draft with flags, golden tests;
3 model pass and checks on the subset; 4 review tool; 5 rehearsal on one paper, then the full run and review;
6 switch the site over, delete the crop-era machinery, PDF with maths; 7 Playwright coverage.

**Status (October 2026).** Steps 1–4 are built and exercised on three banks (`tools/convert_banks.json`: five
maths-and-diagram-heavy questions for development, seven old Higher questions whose schemes use the pre-2015
format, thirty covering every paper format for testing):

- `tools/convert_draft.py` is the automatic draft (`tools/convert/draft/<id>.json`, the originals as PNG, the figure
  crops), layered as `draft_spans.py` (spans and drawings), `draft_lines.py` (lines and runs), `draft_math.py`,
  `draft_figures.py` and `draft_blocks.py`, with one piece pipeline shared by question pieces and scheme columns.
  It works from PyMuPDF's character-level text with the Symbol-font encodings mapped and glyphs the PDF
  cannot name recovered through the merged web fonts (the same outline is named in another paper's subset), groups lines with
  scripts attached to the line they index, resolves fraction bars into `\frac`, stacks nuclear indices, reads tables
  from ruled grids (option letters beside a grid become its first column), clusters drawings into figures and takes
  the labels in and beside them, strips numbers, labels, marks columns and furniture, and splits marking rows into
  their columns by the rules that run the height of the table. It also records layout: paragraph breaks where the
  paper starts a sentence on a new line, centred / right-set / indented lines, each table column's alignment and
  geometry, where a figure sits in the column, underlines in the schemes, and marks at the ends of lines. Layout is
  the draft's domain: `convert_model.py sync` re-applies it to a stored answer, except to blocks the model marked
  `"keep": 1` after correcting the layout against the image. In the schemes the column whose first line starts level
  with a later line of the other column keeps that offset as a gap. Every uncertainty is a flag on the block; the
  model answers with a `review` note on any piece or row the block model cannot represent faithfully (a brace
  across several lines, a figure cut in two), shown on the review page and in the status.
- `tools/convert_model.py` bundles the draft, text layer and images per question and runs the model (API, or
  answers produced by hand and stored with `ingest`); the prompt is `tools/convert_prompt.md`. The judge
  (`judge`, or `judge-ingest`) compares the original pages with the renders made by `tools/js/render_items.mjs`.
- `tools/convert_check.py`: text-layer multiset per piece and row (figure labels and ½ marks excluded, unknown
  glyphs as wildcards), KaTeX compilation, numbers shared by a part and its row, structure (every piece and row
  present, figures only the draft's own).
- `tools/convert_review.py` + `site/review.html`: originals beside the rendered blocks (`site/js/content.js`), flags,
  check results, judge verdict, keyboard approve / reject / note into `tools/convert/review.json`.
- `tools/convert_test.py`: golden-file tests of the draft on the dev, old, braces and review banks (the last holds
  the questions whose review found draft faults), drafted in memory in parallel (about two seconds), so they run
  after every change to the draft. `docs/conversion_issues.md` records what is left to the model pass.

What the two banks taught: the text layer is reliable for letters and digits but not for structure; the old
papers' Symbol fonts arrive as ASCII; 2015–2020 papers have a few hundred glyphs with no Unicode at all (recovered
from the web fonts, the rest read by the model from the image); the model is prone to splitting paragraphs at
printed line breaks and to adding structure labels, both harmless but caught by the checks; PyMuPDF marks some
horizontal lines with a direction of (1, 1e-6), which must still count as horizontal. The test bank also found
three faults in the parts index (`tools/parts.py`): a bare `v` in an old scheme's label column read as roman five,
`(A)` and `(iii)` on one printed line sorted by their slightly different baselines, and labels whose brackets a
garbled font turned into control codes (now `tools/parts_overrides.json` injections). Old-format schemes (before 2015)
print their marks at the right of the response column: the draft sets them as bold "(½)" / "(1)" runs that end
their line, and a row rule drawn in pieces no longer becomes a figure; the "(nA)" note beside a max mark is not a
mark. Tall brackets are set in the PDFs as glyph pieces (top, extension, bottom) on successive lines, or as one
oversized glyph on a denominator's baseline: the draft merges each stack into one bracket on the equation's own
line and writes `\left( ... \right)`; nested fractions are built inner-first; a scheme column's own text size
drives its line grouping (the maths is often a point smaller than the labels). A brace drawn beside several lines (grouping alternatives, or working that earns one mark) becomes a
`brace` block: `{t: "brace", side, lines: [blocks], label: [blocks]}`, the grouped lines with the brace's labels on
its outer side; the site stretches a brace glyph to the group's height and the PDF draws it as a path. The `braces`
bank (eight questions chosen for these layouts) is the regression test for it. Result on the banks (9 October 2026):
41 of the 42 questions pass every check; the one that does not is a review item (an image-embedded working line). The judge's remaining differences are old-format scheme limitations: a brace that
spans several lines of working is cropped as a figure and loses its place, a sketch graph that straddles two
scheme columns is cropped per column, a figure split in two, and figure crops whose own glyphs are wrong in the
source font. Step 6 is in: the site renders every question from `site/data/content.json` (the model's answer where
there is one, else the draft, exported by `export_site.py`; figures in `site/img/fig/`): `site/js/qtext.js`
lays out the stem and parts on the SQA grid (number, label columns, body, marks) for the question views, the part
picker and the paper pages, the marking scheme is the SQA table, and `pdf.js` copies the pages with the papers'
own faces embedded (KaTeX maths as positioned text with its rules; figures rasterised as before). The crop
machinery stays as the fallback for a question without content and for the thumbnails; it goes once the full
model pass has been reviewed. Steps 5 (the full model pass and review, see `docs/conversion_run.md`) and 7 remain.

## 4. Phase 5 — text editing and the cover editor

With questions as text, editing is ordinary text editing. "Edit" in a question's control bar makes its blocks
editable in place (paragraph runs, option text, table cells; a maths block opens its LaTeX in an input with a live
render). An item stores `edits` as the changed blocks keyed by stem/part and block index, with the original kept so
Contents and the page can show an "edited" badge and a reset. Figures are not editable beyond removal.

**Marking scheme after an edit.** An edited part's marking row no longer matches; the row's blocks are editable the
same way, and the item carries a teacher-written note per part (shown under the row in the marking column and PDF).
A row whose question was edited but whose own blocks were not is marked "values changed".

**Cover editor.** A dialog that edits the cover's text fields (title and subtitle are already on the bar; the
instruction paragraphs, the section notes, whether the candidate boxes are shown and which) with a live preview of
the cover block. `layout.instructions` already exists; the other fields join the layout.

**Steps.** 1 in-place block editing with the edits model and badge; 2 marking-row editing and notes; 3 cover editor;
4 Playwright coverage.

## 5. Phase 6 — self-marking

Paper view "Mark" mode: a letter picker per MCQ checked against the key, a marks box per written part beside the
marking row, totals per section and topic, stored per paper in the browser.
