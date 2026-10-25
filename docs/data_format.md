# The question format (format 1) and the site's data

Every question in the bank, every question a user makes or edits, and every shared paper uses one shape, the same
for every SQA course. A question holds its content and its metadata. The paper's chrome (question number, part
labels, marks column, answer space) is never content: the content only marks the places where a paper puts it.

## The rules the format serves

These were decided with the user and every part of the project keeps them.

- **Near-identical, and an edit changes nothing else.** A converted question looks as the paper printed it: the
  same lines, breaks and positions. Small differences in how text or maths is set are fine as long as the content is
  the same. The site draws every question from its objects, the same way for display and for editing, so starting
  to edit changes nothing: change a 1 to a 2 and save, and nothing else moves.
- **Positioned objects, not reflowing text.** Anything with its own place is an object with its own `x`/`y`. Inside
  an object only simple, visible rules apply (line spacing, paragraph spacing, alignment); anything those rules do
  not place where the paper has it becomes its own object. Nothing reflows across objects.
- **Lines are data.** A text section stores every printed line end: a soft break (the line wrapped there) or a hard
  one. The browser never wraps text, so unedited text matches the paper line for line. An edit re-breaks lines from
  the edited one at the section's width until the breaks meet the stored ones again.
- **Maths is LaTeX, drawn by MathJax.** A formula is a maths run inside its text (or a section holding one maths
  run, for a display equation), typeset in a Times-style font tuned to look like MathType. Text the papers set as
  text stays text, symbols included ("8.5500 × 10⁻¹³ J"). Variables are maths everywhere (in the old papers' Imprint
  too). Formulas are never drawn from the printed glyphs.
- **One font, `sqa-font`.** All text in every question and marking scheme is in `sqa-font`: Trebuchet MS's design,
  traced, on the widths and kerning of the papers' Trebuchet 2010 (the papers since 2016), with the papers' symbols
  and the circled numbers ① to ⑳ (a step's number); code in `sqa-code`, what a paper in it prints in Times (the
  older papers' code, a flowchart, a mock web page) in `sqa-serif` (`docs/fonts.md`). Papers in other fonts are
  re-set in it (`docs/converter.md`). On a paper in the house font, text in a face none of these draws
  (a mock-up in Calibri, a display face) is drawn into its figure as printed, not set as text (the user,
  2026-10-23).
- **Marking schemes are drawn as printed.** A marking piece is a frame like a question's: everything its part's
  region prints, the label columns included, at its printed place (the scheme's tables with their rules, the rules
  no table draws, texts, figures), its labels and max mark as slots; the header printed over the question's first
  piece is a frame of its own. Every subject's columns, titles and lines are data, the old schemes' too (their
  outer-margin question totals left out: docs/schemes.md).
- **Shown as printed where conversion falls short.** A course whose questions no conversion gets right everywhere
  (AH Mathematics: its formulas and its schemes' working; `"originals": true` in its `course.json`) keeps the
  converted question for the editor and gives each frame its original, which every other page draws: the frame's
  ink as printed, its slots filled as the converted frame's ("Originals", below). Opening one in the editor says so
  and points to Show original, which shows the printed version.
- **Groups.** A figure is a group of its drawing and the text on it; a multiple-choice option is a group of its
  letter slot and what it holds; a table's cells place their children. Moving a group moves its children; resizing
  it scales everything in it.
- **No backwards compatibility** until the site is public: formats change and old data is not migrated.

## Files and ids

- **Course**: `<level>-<subject>`, e.g. `higher-physics`, `n5-chemistry`.
- **Question id**: `<folder>_<year>_p<part>_q<n>` from its paper (`modern_2015_p1_q20`; the folder is the paper's
  series folder, the part the paper or section). Unique within its course. Your own questions: `local-` and a
  base-36 time.
- **Object id**: `o1`, `o2`… unique within the question; a new object takes the next free number.

## Question

```json
{
  "format": 1, "course": "higher-physics", "id": "modern_2015_p2_q4", "origin": "official",
  "source": {"paper": "modern_2015_paper", "ms": "modern_2015_ms", "section": "p2", "q": 4, "label": "Higher (CfE) 2015 Section 2 Q4"},
  "type": "written", "marks": 6,
  "meta": {"unit": "ODU", "topics": ["ODU.forces"], "kind": "calculation", "in_spec": "yes", "spec_notes": "",
           "formulas": ["F=ma"], "commands": ["calculate"]},
  "parts": [
    {"label": "a", "marks": null},
    {"label": "a.i", "parent": "a", "marks": 3, "space": 180.0,
     "meta": {"topic": "ODU.forces", "skills": [], "kind": "calculation", "formulas": ["F=ma"], "routine": true,
              "challenging": false, "commands": ["calculate"]}},
    {"label": "a.ii", "parent": "a", "marks": 3, "space": 150.0, "depends_on": ["a.i"],
     "given": [{"s": "a = 2.5 m s"}, {"s": "−2", "sup": 1}], "meta": {"…": "…"}}
  ],
  "style": {"size": 11, "lf": 1.2, "ps": 5.65, "sup": {"size": 0.6664, "up": 0.4}, "sub": {"size": 0.6664, "down": 0.25}},
  "ms_style": {"…": "the scheme's"},
  "pieces": {"stem": {"…": "Piece"}, "a.i": {"…": "Piece"}, "a.ii": {"…": "Piece"}},
  "ms": {"a.i": {"w": 510.8, "h": 96.0, "marks": "3", "objects": [{"…": "a table, texts, slots, shapes"}]}},
  "ms_head": {"w": 510.8, "h": 38.5, "objects": [{"…": "the header row as printed"}]},
  "maths": {"<size>|<LaTeX>": {"w": 0, "h": 0, "d": 0, "svg": "…"}}
}
```

- `type`: `mcq` (with `answer`: the right option's letter) or `written`.
- `meta`: the classification (`docs/classification.md`) as the site uses it. A question's unit, topics, kind and
  relationships (`formulas`) follow from its parts'; routine and challenging belong to marked parts (a question
  carries them only when it is one part). `in_spec`, `spec_notes` and `formulas` are the classification's
  `on_course`, `course_note` and `relationships`.
- `parts`: labels as paths (`a`, `a.i`, `b.ii.A`) in printed order; `marks` null on a part that only groups others;
  `space` the answer space the part had on its paper (pt; a course answered in a separate answer booklet, AH
  Mathematics: the part's space in that booklet, the SQA's where published, else from its marks), and `space_style`
  how the paper rules it, where it does (Computing Science): `{"k": "lines", "first", "pitch", "x0", "x1"}`, lines
  from `first` under its top every `pitch` while the space holds them, from `x0` to `x1` in the piece's frame, or
  `{"k": "box", "top", "pad", "x0", "x1"}`, a box from `top` to `pad` above its foot; `depends_on` the earlier parts
  it uses and `given` what a paper prints for them when they are left out (runs, so powers and maths show as
  printed). A written question that is one part has its `space` and `space_style` on the question.
- `style`: the measured typography of the question's document (body size, leading `lf`: a line's pitch is `lf` × the
  largest size on it; paragraph spacing `ps`; scripts' size and offset); `ms_style` its scheme's (with `label: {"b":
  1, "bare": 1}` where its part labels print bold, as the old physics schemes', or without brackets, as the revised
  schemes' "e" | "ii"; `num: {"bare": 1, "b": 0}` where its number prints without a stop, or regular). A copy keeps both, so it renders exactly as the
  bank's.
- `pieces`: `stem` (the text before the first part, or the whole of a multiple-choice question) and one per part
  that prints text, in part order. `ms`: one marking piece per marked part (`q` for a whole question), a frame from
  the scheme's left rule as printed, with `marks`, its max mark (its marks slot's, or else its part's from the paper:
  a scheme marking each line of working shows those marks as printed text); `ms_head`, the header row printed over
  the first piece (its titles, shading and rules), absent where the scheme prints none; multiple choice has none,
  its `answer` is the scheme. A part printed in another part's frame (their printed content crosses their border: a
  scheme cell spanning two parts' rows, a figure across two parts) has `{"same": "<the first part>"}` in place of a
  frame of its own, in `pieces` or `ms`; that frame holds both parts' slots (each with its `part`), its marks slots
  showing their own parts' marks, and the site draws it wherever either part is shown.
- `maths`: every formula typeset, keyed by size, its own settings and LaTeX (`<size>|<LaTeX>`, with what it has of
  its own between: `/<script share>`, `r<rel>`, `b<bin>`, `n<num>`, `a<arrow>`, each to two places, then `t` for
  serif digits, `l` for sans upright letters and `y<sy>` for its vertical scale: `12.04/0.61r0.09|…`), so the site
  draws them without MathJax. On the site, an SVG draws each glyph by `<use href="#g…">` from its course's glyph sheet
  (`glyphs.svg`, below: the ids the hash of the outline, one sheet for every formula of the course); in the development
  export and in a copy in your library the outlines are in the SVG itself.
- `maths_styles` (where it has formulas): each document's equation style, the paper's then the scheme's, measured
  from all of that document's formulas: `params`, the font parameters MathJax sets its formulas' parts by where the
  document's differ from the shared style (`num1`, `denom1`, `sub1`, `sub2`, `sup1`-`sup3`, em); `ink`, where its
  own, the gaps from a dot's neighbours' ink to its own, before and after (`{"⋅": [0.19, 0.19]}`: MathType's operator
  dot, `\cdot`, as its spacing preferences set it; `"point"` its text points between digits, where it sets them by
  their ink, em); `cdot`, where its own, the space either side of Word's Cambria Math dot (`{"·": [0.19, 0.19]}`, em);
  `point`, where its own, the space more before and after each of its text points between two digits (`[-0.04, 0]`:
  a Word scheme's middle dot condensed into its digits); and where its own, as fitted to the print
  (`pipeline/maths/styles.ts`): `op_ink` and `op_shift` (an operator's ink gaps, a × set by its ink, and its place in
  its gap, em), `bracket` (a stretched bracket's ink gaps to what stands inside it, by side and by its neighbour, a
  letter or other), `stretch_pad` (a stretched bracket's inside spaces), `matrix_gap` (a matrix's column spacing) and
  `surd` (a radical as MathType sets it: its bar's `floor` over the line, its height `over` its radicand, its sign's
  `foot` under it). A formula run's `eq` names its own. The site draws from `maths`; the editor typesets with these.
- `credits` (where its paper printed any): the acknowledgements of others' material in it, as the paper's
  "Acknowledgement of copyright" page prints them (read by the index): `[{"text", "parts"?, "what"?}]`, `text` the
  credit ("Rob Byron/shutterstock.com"), `parts` the parts it names (none: the whole question), `what` the rest of
  its reference ("Fig 4A", "Supplementary sheet"). The site shows a part's only where the part is drawn; a copy keeps
  them.
- Your own questions add `"origin": "local"`, `created`, `modified` and, when copied, `"derived_from": {"id", "hash"}`
  (the bank question and its version when copied, so the site can say when the bank's has changed).

## Piece

```json
{"w": 482.0, "h": 120.0,
 "source": [{"doc": "modern_2015_paper", "page": 10, "rect": [24.0, 320.6, 532.1, 400.2], "at": [63.2, 323.4], "dy": 0}],
 "objects": [
   {"id": "o1", "t": "slot", "k": "label", "part": "b", "x": 0, "y": 0},
   {"id": "o2", "t": "text", "x": 22.7, "y": 0, "w": 388.3,
    "paras": [{"runs": [{"s": "A positively charged particle is accelerated by an electric field between metal "}, {"lb": 1},
                        {"s": "plates A and B, in a vacuum."}]},
              {"runs": [{"s": "Part of the apparatus used is shown."}]}]},
   {"id": "o3", "t": "group", "role": "figure", "x": 40.0, "y": 50.0, "w": 300.0, "h": 160.0, "children": []}
 ]}
```

- Coordinates in PDF points, origin top-left, y down; every object is placed in its parent's frame (the piece, a
  group or a table cell). x = 0 is the question-number edge (a scheme frame's: its leftmost rule, the same in all
  of a question's scheme frames); `x0` (0 or less) is the frame's left edge where something is printed left of it.
- `w` is the width of the column it was set in, `h` the piece's least height (it is as tall as its lowest object if
  that is lower).
- `source`: the page regions the piece came from (`rect`) and where its frame's origin sits on the page (`at`); a
  piece split by a page break has two, `dy` being where the second starts in the piece. Content printed inside the answer area (a grid to draw on, a table to complete) is part of
  the piece; the blank answer space is not, nor the lines or the empty box a paper rules it with.
- `spaces`: answer space inside the piece, with more of it after (a "Space for working" before an answer's template,
  the sciences' "Space for working and answer" with more of the part under it, the lines under "Reason 1" before
  "Reason 2", lines before the next part's lead-in): `[{"y", "h", "k", "note"?}]`, `k` `blank`, `lines` or `box` with
  the fields `space_style` has; `note`, where a note heads it ("Space for working", a text of its own), the note's
  top: from there to `y` the note, drawn only with the space. Every page but the builder closes it up (`closeSpaces`:
  what is under it moves up to its `note` or `y`), as a part's own space is left out; the builder sizes it as a
  part's own (`a@1`: the first in part a's piece), its note going when it is closed; the editor shows it as printed.
- `orig` (a course shown as printed; on a marking row and the header row too): the frame as printed, `{"h", "x0"?,
  "objects"}`, drawn in place of the frame's own `h`, `x0` and `objects`.

### Originals

A frame's `orig` holds an `img` per page region, `q/<id>/orig-<side>-<frame>-<region>.svg` (`q`, `ms` or `head`):
exactly the ink the converted frame was made from, its glyphs as outlines, placed in the frame where the page
printed it (`pipeline/render/originals.ts`); then the frame's slots, each a copy of the converted slot (its `id`,
`k`, `part`, `steps`; an option's letter its `key`) at its printed place, the printed glyphs left out of the ink, so
a page fills them as it fills the converted frame's (renumbered, relabelled, marks shown or not); then the options,
as empty `option` groups at their printed boxes (where a page boxes the answer). The pages draw a bank question so
(`ui.js` `printed`); the editor edits the converted frames and shows these with Show original. A frame with no
original (one showing a picture taken off the site: its grey box) is drawn converted.

## Objects

Every object has `id`, `t`, `x`, `y` (top-left) and optionally `rot` (degrees clockwise about `x`, `y`).

- **`text`**: a section in `sqa-font`: `w` (wrap width), `paras`, optional `size`, `lf`, `ps` (defaults from
  `style`). A paragraph: `runs`, optional `align` (`l`, `c`, `r`, `j`; `ja`: every line justified, the last too),
  `hang` (a hanging first line: a `tab` run jumps to the others' edge), `track` (its tracking, InDesign's:
  thousandths of an em added after every character, negative to tighten) and `kern` (`0`: printed unkerned, set
  without sqa-font's kerning pairs: InDesign's kerning "0", drawings' titles and labels; every paragraph of a Word
  document, which sets Trebuchet MS unkerned). A run: `{"s"}` with optional `b`, `i`,
  `u`, `sup`, `sub`, `size`, `color`, `track` (its own tracking, only where it differs from its paragraph's: code in
  prose, Higher CS 2021's −36; 0 where the paragraph's is not), `sx` and `sy` (InDesign's horizontal and vertical
  scale, where printed scaled: the run's size is the text's around it, its width drawn `sx` times that, its height
  `sy` times), `font` (`"code"`: set in `sqa-code`, the code
  family, a program's listing; `"serif"`: in `sqa-serif`, what a paper in the house font prints in Times: Computing
  Science's 2014-2017 code, flowcharts, mock web pages). Tracking, kerning and scale are hidden data, kept through
  edits as InDesign keeps them. A sign the papers print at two widths is the character and U+FE00 (a variation selector) where
  printed at its other one: "×" and "−" in Trebuchet 2010 (the plain ones Symbol's, sqa-font's design for them), "·"
  for a raised full stop (the middle dot it stands for on a full stop's advance), and in a `serif` run "=", "+" and "×"
  in the heavier design the 2012-2015 schemes' Times New Roman prints; sqa-font and sqa-serif draw each variant from
  its own glyph (docs/fonts.md). Special spaces (sixth, eighth, hair, en, em, and runs of them where a gap was printed
  wider or narrower than a word space) are characters too. `{"tex"}` with optional `size` and its own
  settings where they differ from the papers' on the whole (`shared/mathjax/style.json`), as printed: `ss` (its
  scripts' share of its size; `ss2`, its second-level scripts' share where it differs from `ss`²), `rel` and `bin` (the space either side of its relations, = ≈ < →, and of its binary
  operators, + − × ±: em, 0 to 1), `num` (its numbers' share of its size: 1 where they are as big as its letters, else
  MathType's 11 pt in 12 pt), `arrow` (its arrows' length, em: each drawn that long, its head as it is, a labelled
  one stretched to it at least; else Symbol's arrow, 0.99 em, a long one 1.6), `digits` ("serif": its digits in
  Termes's face, Times's clone, where printed in a serif face; else the house font's) and `letters` ("sans": its
  upright Latin and Greek letters in the house font's face, where printed in a sans one; else Termes's) and `sy`
  (its vertical scale, where printed squashed or stretched: drawn to that height at its width) and `eq` (its
  document's equation style, the question's `maths_styles[eq]`: absent the paper's, 1 the scheme's); the editor changes
  `rel`, `bin`, `num` and `arrow`. Its decimal points are the characters printed: `\cdot` MathType's operator dot
  (Symbol's, spaced as its document spaces it), `·` Word's Cambria Math dot, and a text face's `.` or `{·}` on its
  digits' face's advance (Trebuchet 2010's 0.302 and 0.367 em, Times New Roman's 0.25 and 0.333), with a variation
  selector where printed on another: `.` and U+FE00 Times New Roman's full stop, `.` and U+FE01 Trebuchet MS's
  (0.367), `·` and U+FE00 a middle dot on its face's full stop's advance (the old papers' raised full stop, as the
  text's); mjtune draws each variant from its own glyph. `{"lb": 1}` (a soft break), `{"br": 1}` (a forced one),
  `{"tab": 1}`. Lines end only at `lb`, `br` or the paragraph's end.
- **`img`**: `src`, `w`, `h`: a drawing from the paper (an SVG, its text drawn as outlines, its pictures at the site's
  density; a PNG for one over 2 MB as SVG or using blend modes) or a picture. `src` is a path in the course's data,
  or a data URL in your own questions.
- **`shape`**: `k` (`line`: from `x`, `y` to `x` + `w`, `y` + `h`; `rect`), `w`, `h`, optional `stroke` (a line's
  width, pt), `color` (a line's, where not black), `fill` (a rect's), `dash` and `cap` (a line's ends where not
  square, `butt` or `round`: a thick line printed so, a header's band, ends at its points). The scheme's rules no
  table draws and its header's shading; the editor cannot add one yet.
- **`group`**: `w`, `h`, `children`, optional `role` (`figure`, `option`) and `key` (an option's letter).
- **`table`**: `cols` and `rows` (sizes), `cells` (`{"r", "c", "rs", "cs", "children"}`: any objects, a table
  printed inside a cell too), `rules` (the lines drawn: `{"h": [[edge, c0, c1]], "v": [[edge, r0, r1]]}`; absent: a
  full grid), optional `stroke` and `rowkeys` (the option each row is, for a "which row" multiple-choice table).
- **`slot`**: where a paper puts its chrome: `k` is `num` (the question number), `label` (`part`), `marks` (`part`,
  none in a question without parts: the question's mark; only `y` counts; optional `steps`, the marks it prints by
  steps or paragraphs, "2,2" as `[2, 2]`, shown so while its part's slots add up to the part's marks) or `key` (the
  letter of the enclosing option or table row). The editor shows a slot as a chip that moves but is never edited.

## How it is drawn

The site's rendering core (`site/js/core/`) places every line, and the converter places and measures text with the
same module (`pipeline/core/site.ts`): a section's first baseline at its `y` + half-leading +
ascent; a line's pitch `lf` × the largest size on it, more where a formula is taller; a line's width the sum of its
advances plus `sqa-font`'s kerning pairs within a run (none in a paragraph of `kern` 0); a justified line's word spacing fitted to `w` (a paragraph's
last line only when it would run over). So the converter can predict every line's position and width exactly, and
the site draws what it predicted.

## The development export

The converter writes each question to `courses/<course>/pipeline/export/q/` (not in git; `docs/converter.md`): `<id>.json`
the question in this format (keys sorted), `<id>/` its figure files and originals, and `<id>.work.json` what it was
made from, which the checks, the comparison and the review page read and the site never sees: `objects`, by object
id, where each printed (`page`, `box`, `region`, `at`; a slot's printed text, `fill`; a text's letters' boxes and
faces, a formula's glyphs and drawings, a figure drawn as a raster); `planes`, what each frame's regions replay for
the comparison; `face`, each side's body face and size; `reset`, each re-set text's decision; `corrections` that match
nothing, the scheme's moved `columns` and a multiple-choice question's `options`.

## The site's dataset

The site export (`node pipeline/run/cli.ts export-site`, `pipeline/tools/export-site.ts`) writes it from the
development export, the index and the classification (in git):

```
site/data/courses.json               [{id, name, level, subject}]: every course exported
site/data/<course>/index.json        one entry per question: what Browse, Practice and the builder filter by (its
                                     section of the exam, `section`: mcq or written; noncalc or calc in Mathematics;
                                     `supp`: the numbers of its paper's supplementary sheets it uses)
site/data/<course>/search.json       {id: its words, its supplementary sheets' with them} for free-text search
site/data/<course>/taxonomy.json     units, topics, kinds, relationships (each typeset as its sheet prints it)
site/data/<course>/profile.json      the course's facts the site shows (from course.json: docs/adding_a_course.md;
                                     its family's, profiles.js FAMILIES, under them)
site/data/<course>/glyphs.svg        every glyph its formulas draw, once, by id (a course with formulas)
site/data/<course>/q/<id>.json       the full question
site/data/<course>/q/<id>/           its drawing files (and its originals' SVGs, a course shown as printed)
site/data/<course>/res/<id>.json     its sheets (data sheet, relationships sheet), a page image each
site/data/<course>/res/<paper>-supp.json   a paper's supplementary sheets (its index file's supplements):
                                     [{n, title, for: [{q, parts}], spread, pages: [{src, turn, head}]}], each page an
                                     image beside it (JPEG for photographs, PNG for line art, 150 dpi, the footer cut;
                                     `turn` 90 or 270 for a page printed turned, `head` the heading's box)
```

`site/build.py` turns each course's into what the site fetches (`docs/site.md`): `data/<course>/course.json` (the
profile, index, search text, taxonomy, typeset relationships, sheets, supplementary sheets (`supps`: by paper, each
sheet's pages with their crops, aspect, turn and heading as fractions of the page), every paper's version and the
glyph sheet's, `glyphs`, which the app fetches with the course's first paper and puts in the page once before any
formula is drawn), one file per paper
with its questions in full and their drawings (`data/<course>/papers/<paper>.json`), and the sheets' pages. A course
shown as printed puts what only the editor needs, its questions' formulas (`maths`) and the converted frames'
drawings, in a file of its own (`papers/<paper>.edit.json`, `{maths: {id: …}, figs}`; course.json's `edits` its
versions), fetched when the editor first opens one of the paper's questions (`app.js` `loadEdit`): the pages draw the
originals and never need them.

## What the browser keeps

- **Your questions** (IndexedDB `question-bank`, `site/js/bank.js`): each with its last 10 saved versions, and the
  editor's drafts. A question of yours holds its drawings itself, as data URLs, so it stays as it is whatever happens
  to the bank's. A bank file, `{"format": 1, "kind": "bank", "course", "questions": […], "assets": {}}`, downloads
  them (a backup, or to share) and imports them (a question whose id is taken by a different one comes in as new).
- **Settings and records** (localStorage): the colour scheme, starred courses, the course last shown, zoom, the
  practice record (each question's last try, per course).
- **Not kept yet**: saved papers and the paper being built live in memory (the builder starts from sample papers,
  `site/js/sample.js`). A paper goes out as a link (`/<course>/build#p-…`: its questions as share codes, parts kept,
  stated results, answer space, page breaks, layout and title, as base64url JSON) when it holds only bank questions;
  the paper file that would carry your own questions is not built yet.
