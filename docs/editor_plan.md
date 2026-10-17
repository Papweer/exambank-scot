# Editable questions: plan

The question bank's questions and marking rows are to become **editable objects**: text, maths, drawings and tables
placed where the original paper prints them, edited in the site with an editor that works like a simple SVG editor.
This replaces the earlier plan to convert questions into reflowing text blocks, which was dropped in October 2026
(too inconsistent, too much manual review). That attempt's code and data are kept at the git tag
`conversion-archive`; see "What the conversion attempt taught" below for what is worth knowing from it.

## Decisions (made with the user)

- **Near-identical, and editing changes nothing else (the most important rule).** A converted question's layout
  must match the original; small differences in how maths or text is typeset are fine as long as the content is the
  same. The site draws every question from its objects, the same way in display and in the editor, and an edit
  changes only what was edited: change a 1 to a 2 and save, and nothing tells you that question was edited.
- **Positions are x/y.** Anything with a specific position is an object with its own `x`/`y` (easy for the user to
  change, and enough to recreate the original). Inside an object only simple, visible rules apply (line spacing,
  paragraph spacing, alignment); anything the rules do not place where the original has it becomes its own object.
  No hidden metrics, nothing the editor drops or recomputes behind the user's back.
- **Positioned objects, not reflowing text.** Each object keeps the position it has on the original page. Nothing
  reflows across objects: an edit changes only the object edited.
- **Editing.** Single click selects an object; drag moves it; handles resize it. Double click edits a text or maths
  object in place. Most edits are expected to be small (changing a number or a word), so layout changes are left to
  the user.
- **Text sections.** A text object is a section of one or more paragraphs. Within a paragraph each printed line end is
  stored, as a soft break (the line wrapped there) or a hard break (a forced new line): lines are data, the browser
  never wraps text, so unedited text matches the original line for line and grouping mistakes in conversion stay
  invisible until someone edits. The editor re-breaks lines from the edited line at the section's width and stops
  where the breaks meet the stored ones again; Enter starts a paragraph, Shift+Enter forces a line break; paragraphs
  below in the section move down, objects outside it do **not** (the user moves them if needed). Conversion joins
  lines that share a left edge, sit one line pitch apart and have nothing beside them; the section's paragraph spacing
  starts a new paragraph; any other gap, a figure, a table or a line split by a wide gap ends the section (what
  follows is its own object with its own `x`/`y`); a break it is unsure of is stored as hard. Only an edited line is
  re-broken (with whatever it pushes or pulls): a line that renders a little wider than the section in the browser
  stays as it is until someone edits it. A line still splits into separate blocks where the original leaves a gap
  wider than a word space (a value set apart, "where:" followed by an aligned variable, "(1)" beside scheme working).
  Why: the question papers are InDesign (modern ragged, 13.2 pt lines and 18.9 pt between paragraphs; old justified,
  14.4 / 20.0), the schemes Word (little paragraph spacing); the column's right edge moves between left- and
  right-hand pages; most but not all breaks are "the next word did not fit", so letting the browser wrap would not
  always reproduce the original.
- **Maths inside text.** A paragraph's content is a sequence of runs: plain text runs (bold, italic, underline,
  superscript, subscript) and maths runs (LaTeX, typeset in a Times-style maths font). A line mixing words and maths
  is one paragraph line. A display equation is usually its own text object holding one maths run, since it sits apart
  from the paragraphs around it.
- **What counts as maths.** Real formulas are LaTeX: MathType equations, anything with fractions, roots, stacked
  indices or tall brackets, and variables set in a maths font (Times italic; in the Imprint papers a single italic
  letter). A maths run takes the whole formula (the body-font digits and operators inside it too), so one formula is
  one run. Text the papers set as text stays text, symbols included: "8.5500 × 10⁻¹³ J" is one piece of text (its
  power a `sup` run, as in "m s⁻¹"), its × and − drawn by `sqa-font` with the papers' own Symbol-font glyphs at their
  printed size (12 pt in 11 pt text), so it looks and is spaced as printed and its numbers are edited as plain text.
  In "where v = 3·0 m s⁻¹" the italic v is maths and the rest is text.
- **No backwards compatibility.** The site is not public: nothing existing (saved papers, old `paper.json` files,
  browser storage, the crop data) is migrated or kept readable, and there is no period where old and new data
  coexist on the site.
- **Converted up front.** Every question is converted before it reaches the site. The site renders the objects the
  same way for display and for editing, so nothing shifts when a user starts editing.
- **Close, not exact, within a line.** The browser's text is close to the PDF but not identical (kerning only for
  pairs seen in the papers; script offsets from per-document style values); that is acceptable. Line positions, line
  breaks and object positions match.
- **Widths.** Every text section has a width, by default running to the column's edge or to whatever sits beside
  it (blocks on one line never overlap), changed by dragging; edited text wraps at it.
- **Marking schemes are rows; the table is drawn.** (The user, 2026-10-12.) A marking piece is a row: its `body`
  (everything right of the question column, exactly as printed, crossing columns where the paper does), its columns'
  printed widths and roles, and its max mark. The renderer draws each question's scheme as one table: the grey header
  row (Question | the modern titles over the row's own columns: Expected response, Max mark, Additional guidance),
  then one row per marking piece in part order, the column rules drawn under the body where the paper draws them; the
  question column (three narrow columns) shows the number on the question's first row, a part label on its part's
  first row and a sub-part label on each of its rows, with a sub-sub-part label under it ("(i)" over "(A)"). Labels,
  rules and the header are never in the data. The printed layout is kept: the old schemes keep their own columns
  (answer, notes, marks) under the modern titles (the user's choice), less the question's total in their outer margin,
  which the modern schemes do not have (the user, 2026-10-14); nothing is re-arranged to fit the modern papers'
  widths. (The header repeated on each new page matters only for the PDF export, later.)
- **Groups.** A figure is a group: its drawing plus the text and numbers inside it, which are text objects (left
  out of the drawing). Moving the group moves its contents; a child can be selected and edited and stays in the
  group, positioned relative to it. Table cells and multiple-choice options are groups in the same way: children
  are positioned relative to their cell or option, and the user sizes the cell and places children in it by hand.
  Classifying figures correctly in the initial conversion is important.
- **Resizing a group** scales everything in it, text sizes included (otherwise its layout breaks).
- **Saved papers** in the browser follow later edits of their local questions; an exported paper holds a snapshot.
- **Adding objects.** Users can add objects, not only change existing ones. Snapping (to other objects' edges,
  centres and baselines) is important.
- **No original in the way.** The editor shows only what is being edited; a button shows the original and resets to
  it.
- **Paper chrome is not question content.** Question numbers, part labels, the marks column and answer space are
  never edited in the question editor; they are options when a paper is built.
- **Look like the original.** Questions should look as close to an official question as possible, maths font
  included (Times-style maths, as MathType set it, not KaTeX's default Computer Modern).
- **No server (on the final website).** The site stays static; development tools may run a local server. The official
  bank is the repository and is never changed by a user. Editing an official question saves a new question in the
  user's local bank (browser storage), which can be exported and imported as a file. A server may come later, not now.
- **Papers.** A paper stores references (ids) for official questions and the full data of the user's own questions,
  so a shared paper is self-contained.
- **Ids.** An official question's id comes from its paper and question number (e.g. `modern_2015_p1_q20`).
- **Local questions.** The usual way to make one is to edit an official question; starting a blank question is also
  possible but secondary. A local question's metadata is editable: marks per part, topic, answer letter, and its
  parts (added or removed). Local questions appear in Browse when a filter option selects them, and from there act
  as normal questions.
- **Rotated text.** Text objects can be rotated (sideways axis labels in graphs).
- **One font: `sqa-font`.** All text in every paper and marking scheme is set in one font, SQA's current one (the
  Trebuchet 2010 design of the newer papers), named `sqa-font` everywhere: the font files (`sqa-font-Regular`,
  `-Bold`, `-Italic`, `-BoldItalic`), the names inside them, CSS, the data and the PDF export. Built by
  `tools/sqa_font.py` (also run by the full export) from every subset of that design in the papers: a character takes
  the glyph most subsets give it; characters no 2010 subset has come from Trebuchet MS, the installed copy when there
  is one (version 5.15, the same font the marking schemes use: identical widths, 699 characters per style; WPS
  Office's on this machine), else the papers' own Trebuchet MS subsets. Each style ends up with about 700 characters,
  46-134 of them Trebuchet 2010. Only question papers from 2016 on use Trebuchet 2010 (InDesign); every marking scheme
  (Word) and the 2015 paper (InDesign CS5) use Trebuchet MS. 14 Higher 2025 question papers of other subjects
  (`shared/font_sources/`, from scotpapers.com: English, History, Modern Studies, French, Spanish, Geography, Biology,
  Chemistry, Administration, Accounting, Computing, Business) are extra sources: all use the same Trebuchet 2010
  (identical widths, matching kerning), and with them the 2010 glyphs cover 134 characters in regular (physics alone:
  102), bold 94 (70), italic 81 (63), bold italic 45 (6). The symbols the papers take from the Symbol font in text
  (non-ASCII ones: ×, −, ±, Ω, Greek letters, arrows and the like) are drawn with that font's own glyphs, built into
  `sqa-font` from the papers' Symbol subsets, so text shows them exactly as printed (at their printed size, which runs
  keep). Maths keeps its own font: MathJax's Times-style one. What changes: the modern papers keep their look, apart
  from their Trebuchet MS text (8% of the papers, most of the schemes), which shifts slightly (the two versions'
  widths differ, "t" is 8% narrower in 2010, "M" 13% wider); the revised and old papers (Imprint, 317 questions) and
  their schemes (Times New Roman) are re-set in `sqa-font` at the modern 11 pt in their original positions; the
  converter re-breaks only the lines the new font no longer fits (it can compute this exactly) and sets figure labels
  at a size that keeps their original width.
- **Re-set papers lose their justification and move onto the modern grid.** Their justified paragraphs become ragged
  right, keeping their breaks (the lines come out shorter, which is fine), and their numbers, labels and text move to
  the modern papers' indents so a built paper lines up. The move is delicate: the converter reports the problems it
  causes, and the user may reverse it.
- **Re-set papers take the modern spacing.** Text re-set in `sqa-font` takes the modern line and paragraph spacing,
  and everything below a section that got shorter moves up by what it lost: each object keeps its original gap to
  whatever is above it and overlaps it horizontally, so nothing moves into a figure beside the text; part labels,
  numbers and marks move with the line they belong to; table rows shrink with their text. Where that cannot be done
  cleanly the printed spacing stays (acceptable).
- **Variables are maths everywhere.** The Imprint papers set variables in Imprint italic; the converter makes them
  maths (a single italic letter, with any scripts) so variables look the same in every question. Longer italic words
  are emphasis and stay italic text.
- **Kerning.** `sqa-font` carries the kerning measured from the 2010 papers (pairs seen at least twice whose
  occurrences agree, as a GPOS `kern` feature: 134 pairs in regular, 71 bold, 44 italic, 6 bold italic; "To" −100/1000
  em, "re" −20); the site turns it on (`font-kerning: normal`) and the converter uses the same pairs. The PDF export
  must honour it: pdf-lib ignores a font's kerning, so it places letters itself or another library is used. Checked
  against the papers: predicting each run of text's width from `sqa-font` matches the 2020-2026 papers to within 0.03
  pt in 99% of runs (without kerning a run is 0.44 pt off on median, 1.5 pt at the 90th percentile); in 2016-2019 a
  tenth of the runs are justified text whose spaces InDesign stretched, which the renderer reproduces by fitting
  justified lines. The older Trebuchet MS papers and the revised papers barely kern; the old papers' kerning is mixed
  with justification spacing; the Word schemes do not kern.
- **Data on demand.** A question's JSON and drawings are fetched from the site when it is displayed.
- **No crop fallback.** The site is not public yet; every question is converted and every issue fixed before it is.
  The crop paths are removed once the object renderer works, not kept alongside it.
- **All eras together.** One converter for every paper, with per-document parameters (measured fonts, word gap,
  marks column edge) and general rules for era differences, not separate systems per era.
- **Maths.** Typeset with MathJax 4 in a Times-style font (TeX Gyre Termes; to be confirmed on a few equations),
  SVG output for the PDF export. Converted by rules first; every result is checked by rendering it against the
  original's glyphs; only what fails goes to a per-equation model pass (image → LaTeX), then the review page.
- **Extremely low failure rate.** Automatic checks first, then review pages (maths, figures) for a fast manual pass.
- **Quality without long reviews.** When the site goes public the bank must have no issues, or as close to none as
  feasible, but the user's review time must stay small (more so with more subjects): automatic checks clear whatever
  is certainly right, review items are quick to judge, and fixes are general converter rules wherever possible.
- **The website is redesigned.** Its style is chosen from concepts before the editor work starts, and the pages the
  user dislikes (the builder above all) are redone, each from concepts.
- **Other subjects and levels later.** The workflow must carry over to other subjects and levels without a great
  deal of work. Physics goes first because it covers most of the hard cases.

## Data format (format 1)

One shape for every SQA course, and for official questions, local questions and shared papers alike. A question
holds its content and its metadata; the paper's chrome (question number, part labels, marks column, answer space)
is never content, only places where the builder puts it.

### Files and ids

- **Course**: `<level>-<subject>`, e.g. `higher-physics`, `n5-chemistry`. Every question and paper names its course.
- **Question id**: from its paper, section and number, as now: `modern_2015_p1_q20` (`<paper>_<section>_q<n>`; the
  section is `p1`, `p2` for papers, or a letter key such as `sA` where a course numbers by section). Unique within its
  course; `higher-physics/modern_2015_p1_q20` globally. Local questions: `local-` and 8 random base-36 characters.
- **Object id**: short, unique within its question (`o12`); new objects take the next free number.
- **Repository** (source of truth): `courses/<course>/content/<id>.json` holds the extracted content, with any objects
  the maintainer fixed by hand marked `edited` (re-extraction replaces only unedited objects). Classification stays
  where it is (the course's `classification/<paper>.json`, `docs/classification_plan.md`).
- **Site** (built by `export_site.py`): `site/data/<course>/index.json` (metadata, summaries and search text of
  every question, what Browse filters), `site/data/<course>/q/<id>.json` (the full question, fetched when shown),
  `site/data/<course>/q/<id>/` (its drawing files), `site/data/<course>/res/<id>.json` (shared resources, below).
  Search text is derived from the runs at build time, never stored in a question.

### Question

```json
{
  "format": 1,
  "course": "higher-physics",
  "id": "modern_2015_p2_q4",
  "origin": "official",
  "source": {"paper": "modern_2015_paper", "ms": "modern_2015_ms", "section": "p2", "q": 4,
             "label": "Higher 2015 Paper 2 Q4"},
  "type": "written",
  "marks": 6,
  "meta": {"unit": "ODU", "topics": ["ODU.forces"], "kind": "calculation", "routine": true, "challenging": false,
           "in_spec": "yes", "formulas": ["F=ma"]},
  "parts": [
    {"label": "a", "marks": null},
    {"label": "a.i", "parent": "a", "marks": 3, "space": 180.0, "meta": {"topic": "ODU.forces", "kind": "calculation"}},
    {"label": "a.ii", "parent": "a", "marks": 3, "space": 150.0, "depends_on": ["a.i"],
     "given": [{"s": "a = 2.5 m s"}, {"s": "−2", "sup": 1}]}
  ],
  "style": {"size": 11, "lf": 1.2, "ps": 5.7, "num": {"b": 1}},
  "resources": ["datasheet"],
  "pieces": {"stem": {"…": "Piece"}, "a.i": {"…": "Piece"}, "a.ii": {"…": "Piece"}},
  "ms": {"a.i": {"…": "Piece"}, "a.ii": {"…": "Piece"}}
}
```

- `type`: `mcq` (with `answer`: the key of the right option) or `written`. Other types can be added per course.
- `meta`: the course's classification (its fields and values come from the course's taxonomy,
  `courses/<course>/taxonomy.md` for Physics); `parts[].meta` the same per part. Official metadata is copied in from
  the classification files at build time; a local question's is edited in the site.
- `parts`: labels as paths (`a`, `a.i`, `b.ii.A`), in printed order; `marks` null on a part that only groups
  others; `space` the blank answer space the part had on its paper (pt); `depends_on` as now; `given` is rich text
  (runs, as in a paragraph), so units with powers and maths show as in the paper.
- `style`: the measured typography of the question's document (all text is `sqa-font`): base size, leading (`lf`: a
  line's pitch is `lf` × the largest size on it, 1.2 being InDesign's auto leading; measured per document) and
  paragraph spacing (`ps`), the size and offset of scripts, and the look of the builder's question number, part labels
  and option keys (`num`, `label`, `key`: bold or not). A copy keeps it, so a local question renders exactly like the
  official one. Maths is typeset in the site's maths font (MathJax 4 with a Times-style font), not per question.
- `resources`: shared material the question needs (data sheet, relationships sheet; later a passage, a source
  booklet, a map extract). A resource is `{"format": 1, "course", "id", "title", "pages": [Piece, …]}`; the builder
  includes each one a paper needs once.
- `pieces`: `stem` (the text before the first part, or the whole of a multiple-choice question) and one per part
  that prints text of its own, in `parts` order. `ms`: one marking piece per leaf part (`q` for a whole-question
  row), each `{"row": {"body": Frame, "cols": [{"role", "w"}], "marks": "2"}}` (a Frame is `{"w", "h", "objects"}`, the
  body's also `rules`: its inner column rules as printed, `[x, y0, y1]` per stretch);
  multiple-choice questions have none, their `answer` is the scheme.

**Local questions** add `"origin": "local"`, `created`, `modified` (ISO times) and, when copied from an official
question, `"derived_from": {"id": "modern_2015_p2_q4", "hash": "…"}` (the hash of the official file at copy time, so
the site can say when the official question has changed since). A copy keeps `source` and the pieces' `source`, so
"show original" and "reset" work.

### Piece

```json
{"w": 482.0, "h": 120.0,
 "source": [{"doc": "modern_2015_paper", "page": 10, "rect": [24.0, 320.6, 532.1, 400.2], "dy": 0}],
 "objects": [
   {"id": "o1", "t": "slot", "k": "label", "part": "b", "x": 0, "y": 0},
   {"id": "o2", "t": "text", "x": 22.7, "y": 0, "w": 388.3,
    "paras": [
      {"runs": [{"s": "A positively charged particle is accelerated by an electric field between metal "}, {"lb": 1},
                {"s": "plates A and B, in a vacuum."}]},
      {"runs": [{"s": "Part of the apparatus used is shown."}]}]},
   {"id": "o3", "t": "group", "role": "figure", "x": 40.0, "y": 50.0, "w": 300.0, "h": 160.0, "children": []}
 ]}
```

- Coordinates in **PDF points**, origin top-left, y down. Every object is placed in its parent's frame: the piece, a
  group or a table cell.
- `h` is the piece's minimum height; it is drawn as tall as its lowest object if that is lower. `w` is the width of
  the column it was set in.
- `source`: the page regions the piece came from (a piece split by a page break has two, `dy` being where the second
  starts in the piece). Absent on a question started from scratch.
- Content printed inside the original's answer area (a grid to draw on, a table to complete, a diagram to label) is
  part of the piece; the fixed "Space for working and answer" and the blank space are not.

### Objects

Every object has `id`, `t`, `x`, `y` (top-left of its box) and optionally `rot` (degrees clockwise about `x`, `y`),
`edited` (maintainer fixes in the course's `content/`) and `from` (extracted objects: the box `[x0, y0, x1, y1]` it
came from, in the piece's original frame; how re-extraction recognises the objects a maintainer fixed).

- **`text`**: a text section, in `sqa-font`. `w` (wrap width: the column's width), `paras`, optional `size`, `lf`,
  `ps` (defaults from `style`), `pre` (code: spaces kept, never re-broken; a code font can be added for Computing).
  Its height comes from its lines.
  - A paragraph: `runs`, optional `align` (`l` default, `c`, `r`, `j`; `ja`, every line justified, its last too: a
    paragraph that carries on in another object) and `hang` (the first line starts this far left of the others; a
    `tab` run jumps to the others' edge: bullets, numbered items).
  - A run: `{"s": "…"}` with optional `b`, `i`, `u`, `sup`, `sub`, `size`, `color` (black when absent); `{"tex": "…"}`
    with optional `size` and `ss` (its scripts' share of its size, where the paper printed them at other than
    MathJax's own; maths, LaTeX; chemistry can use mhchem's `\ce{}`); `{"lb": 1}` (a soft break: the line
    wrapped here, no character); `{"br": 1}` (a forced line break); `{"tab": 1}`; `{"ref": "<object id>"}` or `{"ref":
    "graph-paper"}` (a page reference the builder fills in: the page that object lands on, or a page of graph paper it
    adds to the paper).
  - Lines end only at `lb`, `br` or the paragraph's end; the browser never wraps. Each line's pitch follows `lf`, and
    a line holding something taller (a fraction) gets the height it needs. Justified lines are fitted to `w` by
    adjusting their word spacing, either way; a justified paragraph's last line only when it would run over `w`
    (squeezed, as InDesign does), unless the paragraph is `ja`.
- **`img`**: `src`, `w`, `h`. A drawing from the paper (SVG, with the text that became text objects left out, not
  painted over) or a picture (PNG, JPEG). `src` is a path in the course's data (`q/<id>/fig-0.svg`, so a copy points
  at the same file; official drawing files are regenerated from the PDFs by the export, see `docs/converter_plan.md`)
  or `asset:<sha1>` for a file a user added (local bank asset store; embedded in exported files). Moved and resized
  only.
- **`shape`**: `k` (`line`, `arrow`, `rect`, `ellipse`), `w`, `h` (a line runs from `x`, `y` to `x + w`, `y + h`),
  optional `stroke` (width, default 0.75), `fill`, `dash`. For things users draw; extraction keeps drawings as `img`.
- **`group`**: `w`, `h`, `children`, optional `role` (`figure`, `option`) and `key` (an option's letter, `A`–`E`).
  Moving a group moves its children; a child is selected, edited and moved inside it. A figure is a group of its
  `img` and the text objects on it; a multiple-choice option is a group of its key slot and its content (text, maths,
  a graph), placed wherever the paper placed it (a list, two columns, a row of graphs).
- **`table`**: `cols` (widths), `rows` (heights; fixed, sized by the user), `cells` (`{"r", "c", "rs", "cs",
  "children"}`; spans optional, empty cells left out; children placed relative to the cell), `rules` (the drawn
  lines: `{"h": [[edge, c0, c1], …], "v": [[edge, r0, r1], …]}`, edge counted from the top or left, spans in cells;
  absent means a full grid), optional `stroke`, and `rowkeys` (`["", "A", "B", …]`: the option each row is, for
  "which row" multiple-choice tables). Marking rows are tables.
- **`slot`**: a place for chrome the builder fills in: `k` is `num` (question number), `label` (`part`: whose label),
  `marks` (`part`; only `y` counts, the marks column's `x` is the page's) or `key` (the letter of the enclosing
  option group or table row). Shown in the editor as a chip that can be moved but not edited. Marking rows use
  `num`, `label` and `marks` slots in their cells.

### Local bank and papers

- **Local bank** (IndexedDB, as built: `site/js/bank.js`): `questions` (each local question with its last 10 saved
  versions) and `drafts`; a local question holds its pictures and drawings itself (data URLs), so a copy stays as it is
  whatever happens to the bank's question. Exported and imported as `{"format": 1, "kind": "bank", "course",
  "questions": […], "assets": {}}`; on import a question whose id exists with different content is kept as a new
  copy. (Saved papers are not in it yet.)
- **Paper** (`paper.json` version 3): as now (`title`, `subtitle`, `layout`, `items` of `{id, parts, given, space,
  breaks, note}`) plus `course`, `questions` (the full data of every local question it uses, by id) and `assets`
  (the files those questions add). Official questions are references only. Saved papers in the browser point at
  the local bank; exporting a paper snapshots its local questions into it.

### Rendering notes

- Pieces are laid out at print scale; papers with a different body size are scaled to a common one as now (`size`
  replaces `fs`).
- The builder breaks pages between pieces; a piece taller than a page is split at a horizontal gap between objects,
  or between two lines of a text section, never through anything else.
- Text is drawn line by line from the stored breaks (absolutely placed lines, `white-space: nowrap`).
- Conversion picks each object's `x`/`y` so the renderer puts it where the original has it: a section's first
  baseline sits at `y` + half-leading + ascent (the face's own metrics), the same model the renderer uses. A line's
  rendered width is the sum of its glyph advances plus `sqa-font`'s kerning pairs, so the converter can compute every
  line's position and width exactly and compare them with the original without a browser.
- Today's PDF export rasterises the crops to PNG (`pdf.js` `fetchPng`); the object renderer should give a vector PDF
  (text in the embedded faces, drawings as paths).
- The run format is the one the dropped conversion used, so its renderer (archived `site/js/content.js`,
  `runsHtml`) is a reference for drawing a paragraph's runs.

## What the repository has to build on

- **The question index** (`tools/`): `words.py` → `questions.py` → `marking.py` → `parts.py` → `catalogue.py`
  (README "Running the pipeline"). It knows every question, its parts with label boxes, and its marking rows.
  `common.py` loads the indexes (`load_parts_index`, `load_ms_index`, `question_entry`). The regions of each piece
  (stem, parts, sub-parts, marking rows) come from the parts index and the ms index (`tools/converter/spec.py`).
- **`courses/higher-physics/classification/`**: each question's marked parts with their marks and labels, one file
  per paper (`docs/classification_plan.md`). A new paper's parts and marks will need setting down once the new
  extraction exists; its labels come from the model pass.
- **The converter** (`tools/convert.py`, `tools/converter/`, `docs/converter_plan.md`): every question as objects in
  format 1, checked against the original; `tools/export_site.py` writes the site's dataset from it and the
  classification (`site/data/courses.json`, `site/data/<course>/`). The crop export (`crops.py`, the merged web fonts)
  is gone; **`tools/fonts.py`** keeps the font extraction `tools/sqa_font.py` builds `sqa-font` from (see Decisions).
- **The rendering core** (`site/js/core/`): `fontmetrics.js`, `layout.js` (the layout model, the Python twin's
  fixtures in `tools/tests/layout_fixtures.json`), `maths.js`, `piece.js` (a piece's objects), `scheme.js` (a
  question's marking rows as one SQA table). The development pages (`tools/devsite/`) draw the dataset with it.
- **The site** (`site/`): Browse, Practice, the paper builder and My library on the dataset and the rendering core
  (`docs/website_start.md`, `docs/website_design.md`; no PDF export yet). The old site, on page crops, was removed on
  2026-10-17 (git tag `old-site`).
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
- The archived truth set (`tools/convert/truth/` at the tag) is not used: its quality was inconsistent. The new test
  set is `courses/higher-physics/testset.json` (see "Test set and pilot").

## Order of work

1. **The converter, on the test set** (`tools/`, offline): extraction (each piece's region → glyphs → furniture,
   fixed phrases, marks column and labels removed → baseline rows → blocks, split at wide gaps and vertical rules →
   text sections, lines grouped into paragraphs with soft and hard breaks → runs, style and scripts → maths runs as
   LaTeX → `table` objects for scheme rows and ruled tables → option groups → figure groups → slots; marks, answers
   and types from the existing indexes; output `courses/<course>/content/<id>.json`), the checks and the automatic
   comparison, the review pages, and the rendering core they need (font metrics, layout engine, piece renderer; see
   "Renderer and PDF").
2. **The user reviews the test set** (only what the comparison did not clear); fixes.
3. **The known issues fixed** (`docs/known_issues.md`), then **the full conversion** and its review.
   *Done 2026-10-14*: every question converted and reviewed by the user, fixes as general rules, the dataset exported
   (`site/data/<course>/`, as extracted; what is left: `docs/known_issues.md`). Golden files were not needed: the
   comparison and the regression snapshots (`tools/regress.py`) took their place. Next: step 4
   (`docs/website_start.md`).
4. **Design**: a style for the whole website first, chosen from concepts; then concepts for the pages being redone
   (the user wants much of the site redone, the builder above all: Browse, Practice, the builder (the paper view is
   dropped, 2026-10-15), My
   questions); then the editor's rounds (see "Editor"). *Pages done 2026-10-16*: the style and the pages decided and
   consolidated into one app (`site/`, `docs/website_design.md`). *The editor's five rounds done 2026-10-17*
   (`docs/editor_design.md`).
5. **Build the new site** in the chosen style on the rendering core: the data migration, the pages, the PDF export,
   then the editor. *Pages built 2026-10-17*: the design app is the site (`site/`), on the dataset, with URLs naming
   the course. *The editor built 2026-10-17*, with your own questions kept in the browser (the local bank's questions
   and drafts). Left: saved papers kept in the browser, the PDF export, drawing shapes in the editor.
6. **Clean-up**: the old site code, crops and crop fonts deleted. *Done 2026-10-17* (git tag `old-site`).

## Test set and pilot

- **The test set** (`courses/higher-physics/testset.json`): 30 questions, 16 modern (two from the 2015 paper, set in
  Trebuchet MS), 6 revised and 8 old, chosen so every hard case appears in every era: text-only options, graphs and
  circuits as the options, "which row" tables, display equations with "where:" lists, nuclear notation, labelled
  figures, pictures with labels over them, photographs, ruled tables, tables and graphs to complete in the answer
  area, rotated text, (A)-(D) sub-parts, questions over several pages, the old papers' "√" and raised decimal points,
  justified text, and the schemes' MathType working and old layout.
- **Expected output is reviewed, not typed.** The converter's output for each test question is checked against one
  checklist (an automatic comparison clears what is certainly identical, the user reviews the rest; see "Review and
  fixes"), fixed where wrong (a general rule in the converter, or a maintainer edit where no rule can), and frozen
  as a golden file (`courses/<course>/testset/<id>.json`) once every item passes:
  1. Layout: every line and object on its original (the layout check within 0.5 pt; re-set papers on the overlay).
  2. Text: every character of the original's text layer appears exactly once (automatic), in the right style.
  3. Maths: every formula's render says the same as the original (maths review).
  4. Figures: each group holds exactly its drawing and its labels (figure review).
  5. Structure: options and their keys, tables (cells, spans, drawn lines), slots for numbers, labels and marks.
  6. Schemes: each marking row's columns and cells.
  7. Edit test: changing one digit moves nothing else.
  A later converter change is run against the golden files; every difference is reviewed as a fix or a regression
  before a golden file changes.
- **The pilot**: the test set taken through the whole chain (extract → checks → review → render in the site → edit
  test → PDF) before the converter runs on all 724 questions.

## Figures

Survey of the bank: drawings in 60% of questions (44% of multiple choice, 85% of written), pictures in about 10%
(photographs, picture strips, illustrations with vector labels over them), rotated text in 4%, ruled tables in 3%.
Labels sit up to about 30 pt outside their drawing's outline (2026 Paper 2 Q6(b): "A" and "B" below the plates,
"2.40 kV" and the field symbol above), so a drawing's outline alone does not find its labels. Per piece:

1. Collect the region's drawings (`page.get_drawings()`) and pictures (`page.get_image_info()`); drop white boxes and
   furniture.
2. Sort the drawings into rules (straight horizontal or vertical lines, thin boxes) and shapes (curves, diagonals,
   filled shapes).
3. Maths first: a short rule with maths glyphs just above and below it (a fraction bar), root signs and tall brackets
   belong to their formula.
4. Tables: long horizontal and vertical rules forming a grid with text in most cells and no curves inside become
   `table` objects (cells, spans, exactly the lines drawn). A grid under a curve, or with text only outside it, is a
   graph's grid and stays in the figure.
5. Options (multiple choice): the option letters (in the paper's option style at matching positions, or a table's
   first column) split the options area into option groups; figures inside an option nest in its group.
6. Figures: the remaining rules, shapes and pictures cluster by proximity (gaps under about 8 pt; overlapping or
   nested clusters merge).
7. The figure band: a cluster's height, extended up and down to the nearest body text (a line of a text section:
   starting at the column's text edge, or part of a paragraph of several lines). All text in the band that is not
   body text belongs to the figure: labels, values, tick numbers, axis titles (rotated), legends, "not to scale".
   Body text inside the band (text beside a figure) stays body text, and the figure stops short of it.
8. The figure's drawing (its `img`): the region rendered to SVG with every glyph that became a text object removed
   (PyMuPDF redaction removing text only, keeping line art and pictures), and the line art of maths and tables inside
   it removed the same way, so nothing is painted over and nothing is drawn twice.
9. Its labels: text objects in `sqa-font` at the size that keeps their original width; maths in a label is a maths
   run.

The figure review page shows each piece with every group outlined and its children marked, beside the original.
Flagged first: text in a band that starts at the column edge, labels that would overlap line art after re-setting,
clusters that touch, bands without text, graphs with many labels.

## Maths

- **Converter**: rules (glyphs in maths fonts and the drawn rules → structure → LaTeX), following "What the conversion
  attempt taught".
- **Check** (decided): `tools/mathcheck.mjs` (Node, as the tests already use) typesets each formula with MathJax 4
  (SVG output, the site's maths font) and returns its glyphs with their positions; the converter compares them with
  the original's: the same characters in the same order (maths italic letters matched to their plain letters) and the
  same structure within a tolerance (scripts above or below their base, numerator above its bar, radicand under its
  root).
- **Model fallback**: a formula that fails goes, as one image, to a model (image → LaTeX), whose answer must pass the
  same check. Never without the user's go-ahead, given the count of failures and a token estimate.
- **Review**: everything else, and whatever still fails, on the maths review page (failures first).
- **Scale**: maths in about half the questions' text and about 15,600 maths glyphs of working in the modern schemes;
  the number of formulas comes from the first converter run.

## Review and fixes

- **Automatic comparison first; the user reviews the rest.** Every converted piece is compared with its original,
  and what is certainly identical is cleared without being shown:
  - Pixels: the piece rendered from its objects (headless Chromium, the site's own renderer) against the original
    region rendered by PyMuPDF at the same scale, maths regions masked. A piece whose difference stays under a small
    threshold is cleared for layout, text and figures' look. Applies where the font is unchanged (Trebuchet 2010).
  - Text: the characters of the original's text layer against the objects' text, in order, exactly (styles too).
  - Maths: a formula whose MathJax render matches the original glyph for glyph (the maths check) is cleared.
  - Re-set papers (Imprint, Trebuchet MS): pixels cannot match, so the structure is compared instead (the same
    characters, line breaks and line starts); only re-broken lines and flagged objects go to review.
  - Figures: a group is cleared when its band was unambiguous (none of the figure flags below).
  Everything not cleared goes to the review pages; cleared items stay browsable there.
- **Review pages** in the site, shown only in maintainer mode: layout (each piece over its original), maths, figures,
  and the test set's checklist, each listing what the comparison did not clear.
- **Approvals** in `courses/<course>/review.json`: object or run id → hash of its content, so any change re-opens it.
- **Fixing official content**: the same editor, in maintainer mode, edits official content directly and saves
  `courses/<course>/content/<id>.json`, marking changed objects `edited`. The final website stays static; in
  development, `tools/serve.py` serves the site and accepts saves of content files from localhost (replacing
  `python -m http.server` for that work).
- **Re-extraction**: a re-run replaces unedited objects, keeps edited ones, and drops new objects whose `from`
  overlaps an edited one's; an edited object whose source now yields nothing is flagged.
- Converter fixes stay general rules about the documents; a single wrong object is a maintainer edit, not code.

## Courses

- **Moved (decided)**: everything one course owns lives in `courses/<course>/`: its `papers/`, `taxonomy.md`, the
  classification (`classification/`, `course.json`, `reports/`), the
  `*_overrides.json` fixes, the generated `index/` and `cache/` (not in git),
  `testset.json`, and later `content/` and `review.json`. What serves every
  course lives in `shared/`: `font_sources/` (sqa-font's extra sources) and `booklet_reference/` (the 2025 N5 papers
  the booklet layout copies). `tools/` holds only code; `common.py` takes the course from `COURSE` (default
  `higher-physics`). Site data gets the course in its paths (`site/data/<course>/`) with the site data migration.
- **One config per course**, `courses/<course>/course.json` (to write when the tools are generalised): name, level,
  subject; its series (id, label, years, body font, scheme layout); its paper and scheme files and where they come
  from; sections and numbering; resources (data sheet, relationships sheet); pipeline parameters (`MIN_YEAR`, the
  marks column…).

## Renderer and PDF

One renderer draws every piece, the same way in Browse, Practice, the builder, the paper view, the editor and the PDF,
from the objects alone. The converter's layout check uses the same layout model, so what it predicts is what the
site draws.

1. **Font metrics as data.** `sqa_font.py` also writes `site/fonts/sqa-font-metrics.json`: per style the units per
   em, ascent, descent, each character's advance and the kerning pairs (27 KB, 9 KB gzipped).
2. **A layout engine of our own** (`site/js/core/layout.js`, pure functions, no measuring in the DOM): text section →
   lines → runs with their x positions and baselines, from the metrics. A line's width is its advances plus kerning
   (scripts at their size); its pitch is `lf` × the largest size on it, more where a maths run is taller; a justified
   line gets the word spacing that fits it to `w` (a paragraph's last line only when it would run over). The renderer,
   the editor's line breaker and the PDF writer all use it; it is tested in Node without a browser, and its results
   are checked against the converter's Python model on the test set.
3. **Maths typeset at build time.** `export_site.py` (through MathJax 4 under Node, as `tools/mathcheck.mjs`) writes
   each question's formulas as SVG with their width, height and depth into the site question file (`maths`: one
   entry per LaTeX and size, glyph shapes shared in one `defs` per question). The site shows them without loading
   MathJax; the editor loads MathJax only to typeset LaTeX the user changes and stores the result the same way in the
   local question. The content in the repository stays LaTeX only.
4. **Piece HTML** (`site/js/core/piece.js`): a piece is a box of its width and height in `pt`, at print scale, every
   object absolutely placed (`left`/`top` in pt, `rotate` about its top-left):
   - text sections as one absolutely placed line per line (`white-space: pre`, `font-kerning: normal`, no ligatures,
     word spacing set on justified lines); runs as spans (bold, italic, underline, scripts at the style's size and
     offset); maths runs as inline SVG;
   - `img` as lazily inlined SVG (as `svg.js` does now) or `<img>`; shapes as SVG;
   - groups as boxes whose children use the group's frame; tables as cells placed from `cols`/`rows`, with one SVG
     drawing exactly the rules listed;
   - slots filled by the caller (number, label, marks, option letter) in `sqa-font`.
   Screen size is one CSS zoom on the container (the A−/A+ setting). Every question is `sqa-font` at 11 pt, so the
   per-paper text-height scaling (`fs`) goes.
5. **Browse and Practice**: question files are fetched as cards and questions come into view (cached, neighbours
   prefetched); a card's thumbnail is its first piece at small zoom, so local and edited questions show as they are
   and no thumbnails are stored. A whole question is its stem and parts stacked without answer space (as the compact
   view now); the marking scheme is its marking pieces.
6. **Builder and paper view**: `blocks.js` makes one block per piece (stem, each part) instead of crops; numbers,
   relabelled labels and marks come from slots, not from overlays painted over crops, and the page places the marks
   column at its own `x`. `pages.js` paginates as now; a piece taller than the space left is split at a safe line (a
   gap between objects, or between two lines of a text section). The marking-scheme column uses the marking pieces.
7. **PDF** (pdf-lib stays): pages are drawn from the same models rather than scraped from the DOM. Text goes in with
   the glyph positions the layout engine computed (TJ arrays carrying the kerning, the `sqa-font` files embedded).
   Maths goes in as its SVG paths (a small converter for MathJax's SVG: paths, `use`, transforms, rectangles).
   Drawings go in as vector PDF snippets cut from the original PDFs at build time (the same region and text removal
   as their SVG, through `embedPdf`/`drawPage`), so figures print exactly as the papers printed them. Table rules
   are lines. The builder's own pages (covers, instructions, answer grid) are copied from the DOM as now, in
   `sqa-font`. The marking-scheme PDF lays the marking pieces out in the SQA table. The result is a vector PDF
   (today's crops are rasterised).
8. **Order of work**: the metrics file → the layout engine with its Node tests → the piece renderer on the test set
   (a development page listing them) → Browse and Practice → the builder and pages → the PDF → the marking schemes →
   the crop paths removed once every view draws pieces.

## Site data migration

*The pages switched on 2026-10-17*: the site draws the dataset (built per course by `site/build.py`), the address names
the course, and the crop files are gone. What follows is the plan as written; the local bank and `paper.json` version
3 are still to do.

**Layout** (written by `export_site.py`, per course):

```
site/data/courses.json               [{id, name, level, subject}] (one course for now)
site/data/<course>/index.json        one entry per question: what Browse, Practice and the builder need
site/data/<course>/search.json       {id: plain text} for free-text search, fetched on the first search
site/data/<course>/taxonomy.json     the course's vocabulary for the filters (as now)
site/data/<course>/q/<id>.json       the full question (see "Data format"), fetched when shown
site/data/<course>/q/<id>/           its drawings (.svg, or .png for a vast one; .pdf snippets for the PDF later)
site/data/<course>/res/<id>.json     resources (data sheet, relationships sheet)
site/fonts/                          sqa-font and its metrics, for every course
```

- **Review images** (development only, not on the public site): each piece's original page region, rendered as the
  crops are today, for the maintainer's review pages (`courses/<course>/review/`, served by `tools/serve.py`).
- **Index entry**: today's question record without its crops and geometry (`q_img`, `ms_img`, `stem_img`, `fs`,
  `fs_ms`, `num_font`, parts' `imgs`, `ms_imgs` and label boxes) and without `text` (moved to `search.json`): `{id,
  source, also_in, type, marks, unit, topics, kind, difficulty, simple, in_spec, spec_notes, formulas, answer, parts:
  [{label, parent, marks, space, topic, kind, formulas, depends_on, given}]}` (no variant families, no descriptions:
  dropped 2026-10-17)
  (`given` as runs). Measured on the first export (2026-10-14): `index.json` 676 KB, `search.json` 428 KB, the 724
  question files 17 MB with their typeset formulas, their 1,213 drawing files 50 MB. A local question gets the same
  entry, computed in the browser from its own data (`indexEntry(question)`), so Browse, filters and the builder treat
  it like an official one.
- **Loading**: at start, `courses.json`, then the course's index and taxonomy (as `loadData` does now) and
  the local bank. `S.byId` holds index entries; a full question comes from `await question(id)` (fetched and
  cached; local questions from the bank). A view makes sure what it draws is loaded: Browse cards load as they come
  into view, the builder and the paper view load every item before paginating (a short "loading" state, then the
  render), Practice and the question modal load the one they show. Free-text search fetches `search.json` the first
  time it is used.
- **No transition**: the new layout carries converted questions only. The converter has run on every question and
  `export_site.py` has written the dataset (2026-10-14, as extracted: no maintainer fixes yet); the site switches to
  the new layout and renderer in one go, and the crop records (`questions.json`, `fonts.json`, `sheets.json`),
  `site/img/` and the crop fonts (`site/fonts/f_*`, `fonts.css`) go then.
- **Browser storage**: one IndexedDB database, `question-bank`, with the stores `questions` (local questions by id,
  each with its versions) and `drafts` (the editor's unsaved changes, by question id), as built; to come, `papers`
  (saved papers by id; the paper being built the record `basket`). Settings (zoom, the builder's numbers) stay in
  localStorage, the variant seed in sessionStorage. The first time the user saves something (a question, a paper), the
  site asks for persistent storage (`navigator.storage.persist()`), so the browser does not clear the bank when space
  runs low; the bank's export file is the backup.
- **paper.json version 3**: `{version: 3, course, title, subtitle, layout, items, questions: {local id: question},
  assets: {sha1: data URI}}`, the only version read. A saved paper points at its local questions by id, so it follows
  later edits; exporting a paper snapshots its local questions and their files into it; importing one puts them into
  the bank (a question whose id is taken by different content becomes a new copy, and the paper's items are pointed at
  it).
- **URLs** carry the course: as built, a page is `#<page>.<arg>` (`#browse`, `#question.<id>`, `#build`) with the
  course in `?c=<course>`; without one the site opens the last course used. The course picker is in the bar.
- **Order of work**: `export_site.py` writes the new layout for the converted questions (done) → the site's loading,
  storage (IndexedDB, `paper.json` version 3) and URLs switch over together with the renderer → the old `site/data`
  files, crops and crop fonts are deleted. The site test follows each step.

## Editor

**UX first.** The editor's UX mattered most, so it was designed before it was built: a study of how existing tools
handle the same jobs (Google Slides, PowerPoint and its equation editor, Canva, Figma, Acrobat's Edit PDF, MathLive and
Desmos for maths input, GoodNotes or Notability for touch; `docs/editor_research.md`), then five rounds of clickable
concepts the user picked from, one topic each: (1) the page, (2) selecting, moving, snapping, handles and touch, (3)
text and maths, (4) tables and multiple-choice options, (5) the details panel, saving and My questions (each round and
its picks: `docs/editor_design.md`). Built into the website on 2026-10-17 as they decided: `#edit.<id>`, the scripts
`site/js/editor.js`, `edmaths.js`, `edtext.js`, `edtables.js`, `eddetails.js`, `edpage.js`, your questions in
`site/js/bank.js`; `npm run test:editor` walks it. Devices: editing on desktops, laptops and tablets (current Chrome,
Edge, Firefox, Safari); phones view and practise only (the page says so).

**Where editing starts, and what a save does**
- An Edit button on every question (its page, which Practice also opens; the question opened over Browse's results;
  each question in the builder; each of yours in My questions) opens `#edit.<id>` (the course in `?c=`), a page of its
  own: a bank question's says "Edit a copy" (or, when you have one, "Edit your copy" and "Edit another copy"), yours
  "Edit". The way back names the page it was opened from.
- An official question is edited as a copy: the first save stores it in the bank as a new local question (`local-…`,
  with `derived_from`: the official question's id and version), and the address names the copy. Opened from the
  builder, that paper's item then points at the copy, keeping its parts, givens, answer space and page breaks (a copy
  keeps its part labels).
- A local question is edited in place; a save overwrites it (`modified` updated) and the saved papers using it
  follow.
- A new question from scratch: "New question" on the My questions page, choosing multiple choice or written; it starts
  in the course's newest style with a stem to type in (five options, A to E, or one part (a) with its marking row) and
  is kept in My questions at once.
- Saving is explicit (Save, Ctrl+S; round 5's pick); unsaved changes are kept in a `drafts` store in the bank as the
  user works, so a reload or leaving the page loses nothing (opening the question again puts them back, with Discard),
  and the page always says "Unsaved changes" or when it was last saved. Cancel discards the draft, after asking. The
  first save asks for persistent storage.
- A copy saved from Browse while the original is in the paper being built: the editor asks whether to swap it in.
- Each local question keeps its last 10 saved versions, so an earlier one can be restored.
- Deleting a local question that saved papers use is allowed after a warning naming them; their items are removed.
- Nothing is required to save, but a question saved without something important (marks, an answer, a part's marking
  row) shows a warning on its card and in its view.
- When the official question has changed since it was copied (`derived_from.hash`), the editor and the question's card
  say so, with a link to the official version; nothing is merged. ("Replace my copy with the official version" comes
  later, when official questions start being fixed after the site is public.)

**My questions** (`#mine`, on My library's page): your questions as cards (the picture, the question each came from or
its summary or first words, topic, marks, last change; a badge when something important is missing, a word when the
bank's question has changed), found by a search box, the type and the units; on each Open, Edit, Add to the paper,
Duplicate, Download as a file and Delete; Select for several (add, download, delete); Import (question and bank
files); a line saying where they are kept, with a backup to download (Safari clears a site's storage after 7 days
without a visit). Your questions are the course's questions as the bank's are: their pages, Practice and the builder
take them, and Browse shows them (in place of the bank's) with its "Your own questions" filter.

**The page**
- Under the site's bar, the editor's own: the way back, the question's name and whether it is saved; Show original,
  Versions, Cancel and Save; under it the toolbar (add a text, a formula, a picture or a table, then a click where it
  goes; Pick several; group,
  ungroup, duplicate, delete; undo and redo; snapping; zoom), or while a text is typed in, the text's tools.
- Centre: the question's pieces at print scale (zoomable, a pinch on touch), in order, each under a bar naming it
  (stem, (a), (a)(i)…), each part's marking under it (round 1's pick).
- Right panel (a drawer on narrower screens): Picked, the selection's properties (position and size in pt, rotation;
  for text its size, line spacing, paragraph spacing and alignment; for tables sizes, lines, merge and split; for an
  option the right answer and swapping its contents), and Question, the question's details (round 5: the summary, a
  multiple-choice question's answer, then a card for each part: marks, topic and skills, kind, routine or not,
  challenging, relationships, what it depends on and what a paper prints for it; moving, adding and removing parts).

**Selecting, moving, snapping**
- Click selects the topmost object; Shift-click adds to the selection; dragging on empty space selects by rectangle.
- A group (figure, option) or a table is selected whole; clicked again (round 2's "click again"), the part under the
  pointer is selected (a table's: the cell), its children edited in place; Esc comes back out.
- Drag moves; the arrow keys move by 0.5 pt (with Shift 5 pt); Delete removes; Ctrl+C, X and V copy, cut and paste,
  also between pieces and between questions (how an object moves to another piece).
- Handles: a text section's change its width (its lines are re-broken); pictures and shapes resize (pictures keep
  their proportions unless Shift is held); a group scales everything in it, text included, keeping its proportions; a
  rotation handle snaps to 90° steps.
- While moving or resizing, objects snap to the edges and centres of the others and to text baselines in the same
  piece or group, and to the piece's column edges; guides show what snapped; Alt turns snapping off.
- Slots (number, label, marks, option letter) show as chips: moved like objects, never edited.
- Adding (round 6): Add › Text, Formula, Picture or Table, then a click or tap on the page. It goes to the nearest
  place between what that piece holds (before or after a row of it), at the piece's text edge (in a marking row, the
  column clicked), and what comes after it moves down, keeping its gap; the part's label stays. A line shows the place
  and the strip under the toolbar says what to do; Esc or the same button again lets go.
- Every action (a move, a resize, a run of typing, a property change) is one undo step; the stack holds snapshots of
  the question (questions are small). Ctrl+Z and Ctrl+Shift+Z.

**Text**
- A picked text clicked again (or double clicked, or Enter) is typed in. Decided in the design rounds (round 3,
  `docs/editor_design.md`, in place of the hidden textarea this plan began with): while it is typed in, the section is
  an editable copy of its own lines (`contenteditable`, each line where the printed one is), so the browser's caret,
  selection handles, magnifier, spelling, autocorrect and dictation work; every change still goes through the model
  (the editor takes each input before the browser applies it, re-breaks the lines from the edited line until the
  breaks meet the stored ones, and draws the copy again; an input method's text is read back when it is done). It
  must feel exactly as responsive as typing anywhere else: each keystroke is laid out and drawn within one frame (only
  the edited section is laid out again), on tablets as well as desktops. The text's tools take the toolbar's row; words
  highlighted bring a compact bar of bold, italic, underline, raised and lowered by them.
- Keys: typing; Backspace and Delete (across runs; a maths run counts as one character; at a paragraph's start they
  join paragraphs); Enter (new paragraph); Shift+Enter (forced line break); the arrows, Home and End, Ctrl with the
  arrows by word, Shift to select; Ctrl+A (the section); Ctrl+B, I and U; superscript and subscript (toolbar,
  Ctrl+. and Ctrl+,); Ctrl+M inserts a maths run.
- Mouse: click places the caret, drag selects, double click selects a word, triple click a paragraph.
- Copy and paste: plain text to and from other programs; within the site, runs keep their styles and maths.
- Typing aids: "." typed between digits becomes the paper's decimal point ("·" in the papers to 2020, "." from 2022);
  ^ and _ start a superscript or subscript (to a space); "-" in a superscript is the papers' minus; "x10^" is "× 10"
  with a raised power. Spelling is the browser's own.

**Maths**
- A maths run is one chip in its line. A click on it (or Enter when it is selected) opens a visual formula editor
  (decided in round 3: MathLive): the formula typed as it looks, "/" a fraction, "^" a power, keys for shapes, signs
  and Greek letters, MathLive's keyboard on a touch screen, so no LaTeX is needed; under it, what it prints as (MathJax);
  the LaTeX is a side option, folded away. MathLive keeps the LaTeX of what is not changed, so a formula opened and
  closed is untouched; the bank's \prescript and "½" go in and out converted (MathLive knows neither). A display
  equation (a text section holding one maths run) is edited the same way.
- MathJax (and MathLive) load with the editor only; a changed formula's SVG goes into the question's maths cache when
  it is saved.

**Tables and options**
- A table (decided in round 4, `docs/editor_design.md`): picked, it shows its lines, the drawn ones and, dashed and
  faint, where it could draw one; a tap or click on a line draws it or takes it away, a drag resizes the columns or
  rows either side. Bars run over its columns and beside its rows: a bar picks its column or row, and a click anywhere
  on it then opens its menu (insert either side, the same sizes, delete); a bar dragged moves its column or row (a
  copy of it with the pointer, a line where it goes; what its cells hold and the lines across it go with it, the outer
  edges stay; not one a merged cell runs across; in a "which row" table the letters stay and the answer goes with its
  row). Strips with a plus along its right side and its bottom add a column or a row at the end. A grip at the corner moves the table. Clicked again, it picks the cell under the pointer (a drag or Shift-click: several); a click on the picked cell types in it; Tab goes through
  the cells (never adding a row), Esc back to the cell, then the table; Delete empties the picked cells. The panel:
  sizes in pt, the lines of the picked cells (all, outside, inside, none), merge and split, the same widths; the
  right-click (or long-press) menu: insert, delete, merge, split. A new table: three by three, every line drawn.
- Multiple choice: the options are groups with their letter slots; the answer is chosen in the panel (the marking
  under the question, or "The right answer" on a picked option; decided in round 4). Options are reordered by swapping
  what they hold: the letters stay as printed and the answer goes with its contents. A new multiple-choice question
  starts from a template with five options, A-E. A question's type never changes.
- Parts: labels are always automatic ((a), (b), (i)…, following the parts' order); adding a part adds an empty marking
  row in the course's scheme layout.

**Original, versions and reset**: "Show original" swaps the official question (drawn from its objects, never the PDF
crop) in for the edited version until it is pressed again; no half-transparent overlay. "Versions" lists the last 10
saved versions and the bank's question, each to show the same way or go back to (a change like any other). "Reset"
puts the selected object, or the whole question, back as the official version has it (for copies of official
questions). The original PDF crops appear only on the maintainer's review pages.

**Maintainer mode** (development only): the same editor, opened on an official question, saves it through
`tools/serve.py` into `courses/<course>/content/<id>.json` (changed objects marked `edited`) instead of copying it.

**Touch from the start**: every interaction works with fingers as well as a mouse and keyboard, designed in from the
first concept: hit targets and handles sized for fingers, long press for the menu (cut, copy, paste, delete, group),
pinch to zoom and two fingers to pan, one finger dragging the object it lands on (and scrolling elsewhere), the
on-screen keyboard, selection handles and magnifier the browser's own (round 3), and MathLive's keyboard for formulas.

**Not in the first version**: drawing shapes (lines, arrows, boxes: no design round covered them, so the toolbar has
none yet), dragging objects from one piece to another (cut and paste instead), editing the paths of a drawing. Cover
and instruction pages stay builder options, not edited with the editor. Pictures added are PNG, JPEG or SVG; photos
over 2000 px are scaled down.

## Open decisions

None now (all answered on 2026-10-12 and moved into the plan). Later, once there is data: the model for formulas the
rules cannot convert (count and cost first), the comparison thresholds (after the pilot), hosting the public site (at
launch).

## Still to plan

Smaller, along the way: the converter turning page references into `ref` runs, and the builder adding graph-paper
pages; the data and relationships sheets converted to resources (optional, low priority: their images are fine).

## Working with this user

- Keep the user in control of paid model runs: ask, with a token estimate, before every run.
- Don't verify site or UI changes with screenshots or headless renders; say what changed and where to look.
- For small changes, a syntax check or a targeted check is enough; run full test suites only for large reworks.
- Sub-agents run on Opus (`model: "opus"`).
- Python: the README's `.venv` does not exist in the checkout; create it (`python -m venv .venv && .venv/bin/pip
  install pymupdf fonttools`) before running the tools.
- Fixes must be general rules about the documents, never code written for one question.
