# The question format and the site's dataset

Every question in the bank and every question a user makes or edits uses one shape, the same for every SQA course:
format 1. A question holds its content, positioned objects drawn as the paper prints them, and its
metadata. This file covers the rules the format serves, files and ids, the question and its pieces, the originals,
every object type and field, marking schemes in the format, the development export, the site's dataset, and what the
browser keeps (the bank format). How it is drawn is [site/rendering.md](site/rendering.md); how the converter makes it
is [converter/5_assembly.md](converter/5_assembly.md).

Contents:

- [The rules the format serves](#the-rules-the-format-serves)
- [Files and ids](#files-and-ids)
- [A question](#a-question)
- [A piece](#a-piece)
- [Originals](#originals)
- [Objects](#objects)
- [Characters](#characters)
- [Marking schemes](#marking-schemes)
- [The development export](#the-development-export)
- [The site's dataset](#the-sites-dataset)
- [What the browser keeps: the bank format](#what-the-browser-keeps-the-bank-format)
- [Decisions](#decisions)

## The rules the format serves

- **Near-identical, and an edit changes nothing else.** A converted question looks as the paper printed it: the same
  lines, breaks and positions; small differences in how text or maths is set are fine where the content is the same.
  The site draws every question from its objects, the same way for display and for editing, so starting to edit
  changes nothing: change a 1 to a 2 and save, and nothing else moves.
- **Positioned objects, not reflowing text.** Anything with its own place is an object with its own `x` and `y`.
  Inside an object only simple, visible rules apply (line spacing, paragraph spacing, alignment); anything they do not
  place where the paper has it is its own object. Nothing re-flows across objects.
- **Lines are data.** A text stores every printed line end, soft (the line wrapped there) or forced. The browser never
  wraps text, so unedited text matches the paper line for line; an edit breaks lines again from the edited one only
  ([site/rendering.md](site/rendering.md#re-breaking-rebreakjs)).
- **The paper's chrome is never content.** The question number, part labels, marks and option letters are slots,
  filled when drawn, so a built paper renumbers and relabels them; the answer space is a part's measure, not a drawing.
- **Maths is LaTeX, drawn by MathJax.** A formula is a formula run inside its text (or a text holding only it, for a
  display equation), drawn by MathJax tuned to look like MathType. Text the papers set as text stays text, symbols
  included ("8.5500 × 10⁻¹³ J"; chemistry's equations with their → and ⇌). Variables are maths everywhere. Formulas are
  never drawn from the printed glyphs, except in a course shown as printed ([Originals](#originals)).
- **The house fonts.** All text is in sqa-font, what a document prints in Trebuchet MS in sqa-scheme (sqa-font's
  drawings on Trebuchet MS's printed widths), code in sqa-code, and what a house-font paper prints in Times (the older
  Computing Science papers' code, a flowchart, a mock web page) in sqa-serif ([fonts.md](fonts.md)). Papers in other
  fonts are re-set in sqa-font ([converter/5_assembly.md](converter/5_assembly.md)). Text in a face none of these draws
  (a mock-up in Calibri, a display face) is drawn into its figure, not set as text.
- **Marking schemes are drawn as printed**, each subject's look being data ([Marking schemes](#marking-schemes)).
- **Groups.** A figure is a group of its drawing and the text on it; a multiple-choice option a group of its letter
  slot and what it holds; a table's cells place their children. Moving a group moves its children; resizing it scales
  everything in it.
- **No backwards compatibility** until the site is public: the format changes and old data is not migrated.

## Files and ids

| Thing | Form | Example |
|---|---|---|
| Course | `<level>-<subject>`, the level `n5`, `higher` or `ah` | `higher-physics` |
| Paper key | `<folder>_<year>`, the folder the series' folder under `courses/<course>/papers/` | `modern_2015` |
| Document | `<paper key>_paper`, `_ms` (the marking instructions), `_supp` (supplementary sheets): `papers/<folder>/<year>_paper.pdf` | `modern_2015_ms` |
| Question id | `<paper key>_p<part>_q<n>` (`Course.questionId`), the part the paper or section; unique within its course | `modern_2015_p2_q4` |
| Your question's id | `local-` and the time in base 36 | `local-mvogi7no` |
| Object id | `o1`, `o2` …, unique within the question; the converter numbers them in reading order (frames in order, each container's children by y then x); a new object takes the next free number | `o37` |
| Part label | a path of the printed labels, `.`-joined | `a`, `a.ii`, `b.ii.A` |
| Frame key | `stem` (the text before the first part, or the whole of a multiple-choice question) or a part's label; in a scheme a part's label, or `q` for a question marked whole | `a.i` |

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

| Field | What it is |
|---|---|
| `format` | 1 |
| `course` | The course's id |
| `id` | The question's id |
| `origin` | `official` (the bank's) or `local` (yours) |
| `source` | Where it was printed: `paper` and `ms` (the documents; `ms` absent for multiple choice), `section` (`p<part>`), `q` (the printed number), `label` (as the course's series names it, from `course.json`: "Higher 2026 Paper 1 Q1") |
| `type` | `mcq` or `written` |
| `answer` | A multiple-choice question's right letter: its whole marking |
| `marks` | The question's marks; a question with `alternatives`, one alternative's |
| `ms_grid` | A question of your own: where its marking rows print the number and each level's label, `{num, ms}`, each `{c (the column), x, y}`, from the scheme it was ruled from, for rows that do not have them yet |
| `additional` | Added by `site/build.py` from `courses/<course>/additional.json`, the course's hand list: what the paper offers again, a copy at the back of a built paper. Each `{part, from, object, kind}`: `part`, the part it belongs to (`"q"`: the whole question); `from`, the piece holding it where that is not `part`; `object`, which of that piece's figure groups, tables and pictures, in order, counted from 1 (left out where it has one), or a list of them, drawn at their places in the piece; `kind`, what the paper calls it: `diagram`, `grid`, `table`, `map`; `line`: `"below"` where the paper prints its "(An additional diagram…)" line under the diagram and any words under that, not over it (the bank's text does not hold these lines: the builder writes them) |
| `alternatives` | A question a candidate answers one way of several ("Attempt either A or B"; N5 History 2022-23's "[Now attempt either question 29(a) OR 29(b)]"): its alternatives' top-level labels, `["A", "B"]` or `["a", "b"]`, each of whose parts add up to `marks`; absent elsewhere |
| `meta` | Its classification as the site uses it (below) |
| `parts` | Its parts in printed order (below); empty for multiple choice and for a written question that is one part |
| `space`, `space_style` | A written question that is one part: its answer space (pt) and how the paper rules it, as a part's; in a course answered in a booklet, also one whose printed parts are marked together (its classification's one part "q": Higher Geography's "(a) …, and (b) …") |
| `credits` | Where its paper printed any: the acknowledgements of others' material in it, `[{text, parts?, what?}]`: `text` the credit ("Rob Byron/shutterstock.com"), `parts` the parts it names (none: the whole question), `what` the rest of its reference ("Fig 4A", "Supplementary sheet"). The site shows a part's only where the part is drawn; a copy keeps them. |
| `style`, `ms_style` | The measured typography of the paper and of its scheme (below) |
| `pieces` | The question's frames, by key ([A piece](#a-piece)): `stem`, each part's label, and `source:A`, `source:B` … for the sources a History question names (converted as its content is, printed apart from it, shown in the panel beside the question: the maintainer's decision), a source a part names carrying `part` |
| `ms`, `ms_head` | The scheme's frames, by key, and its header row ([Marking schemes](#marking-schemes)); `ms` is `{}` for multiple choice |
| `principles` | Where its scheme marks by type of question (the social subjects): `{set, types}`, its course revision's set of marking principles in the course's `principles.json` and the keys of its types there (`["explain", "discuss"]`; the set's general principles go with every question of it) ([Marking schemes](#marking-schemes)) |
| `maths` | Every formula typeset (below) |
| `maths_styles` | Where it has formulas: each document's equation style (below) |
| `created`, `modified`, `derived_from` | Yours only ([the bank format](#what-the-browser-keeps-the-bank-format)) |

### Parts

| Field | What it is |
|---|---|
| `label` | Its label path (`a`, `a.i`, `b.ii.A`) |
| `parent` | The part it is under; absent at the top level |
| `marks` | Its marks; `null` on a lead-in, a part that only groups others |
| `meta.material` | What it does with the material printed for it (a `source:` piece, or a supplementary sheet): `uses` (its answer needs it), `helps` (it can be answered alone, but the material makes it easier) or `context` (it only sets the scene). `uses` and `helps` open the material beside it; `context` a closed tab |
| `space` | The answer space it had on its paper (pt). A course answered in a separate answer booklet (`"answers": "booklet"` in `course.json`: AH Mathematics, Higher and AH Design and Manufacture): its space in that booklet, the SQA's booklet's where published (`answer_space.json`), else its marks × the booklets' space a mark, at most 690 pt (a page) |
| `space_style` | How the paper rules the space, where it does (Computing Science): `{k: "lines", first, pitch, x0, x1}`, lines from `first` under its top every `pitch` while the space holds them, from `x0` to `x1` in the piece's frame; or `{k: "box", top, pad, x0, x1}`, a box from `top` to `pad` above its foot. Absent in a booklet course. |
| `meta` | Its labels: `topic`, `skills`, `kind`, `formulas` (the relationships it uses), `routine`, `challenging`, `commands` (the command words its own text asks with, else its nearest ancestor's). Every part has it; a lead-in's are null and empty. |
| `depends_on` | The earlier parts it uses |
| `given` | What a paper prints for them when they are left out: runs, so powers show as printed (`[{"s": "a = 2.5 m s"}, {"s": "−2", "sup": 1}]`), a formula a formula run (`{"tex": "y=2e^{5x}"}`) drawn from the question's `maths` at the question's text size |

### meta

The classification ([courses/classification.md](courses/classification.md)) as the site uses it, added by the site
export from the course's classification files (`pipeline/tools/sitequestion.ts`):

| Field | What it is |
|---|---|
| `unit` | The content unit with most marks among its parts (skills only where it has no content unit) |
| `topics` | Its parts' topics and skills |
| `kind` | The kind with most marks |
| `routine`, `challenging`, `material` | Only on a question that is one part: its part's. Elsewhere they belong to the marked parts. |
| `in_spec`, `spec_notes` | The classification's `on_course` and `course_note` |
| `formulas` | Every relationship its parts use (the classification's `relationships`) |
| `commands` | The command words it asks with, in the course family's order |
| `dated_note` | A question whose answers rest on law, advice or current affairs that have changed: one short sentence, shown on the question |
| `summary` | Yours only: what it asks, in a line (the editor's details) |

A question of yours keeps its `meta` derived from its parts as the editor sets them: routine when every marked part
is, challenging when any is ([site/editor.md](site/editor.md#the-questions-details)).

### style and ms_style

The measured typography of the question's paper (`style`) and its scheme (`ms_style`, written questions only): `size`
(the body size, pt), `lf` (a line's pitch is `lf` × the largest size on it), `ps` (the space more before a paragraph,
pt), `sup: {size, up}` and `sub: {size, down}` (a script's share of the size, and its shift as a share of the size it
was set at), and on a course shown as printed `face: "serif"` where the paper prints its text in a serif (old AH
Mathematics' Times: the site sets a part's given in it, any of its runs without a `font`). A re-set document carries its re-set style. A copy
keeps both, so it renders exactly as the bank's.

### maths and maths_styles

`maths` maps each formula, as drawn, to its typeset: `{"<key>": {w, h, d, svg}}`, `w` its width, `h` its height over
the baseline and `d` its depth under it, in pt at that size. The key is the size to two places, the formula's own
settings, then `|` and its LaTeX: `/<ss>`, `e<eq>`, `s<ss2>`, `r<rel>`, `b<bin>`, `n<num>`, `a<arrow>`, `v<vec>`
(numbers to two places but `eq`), `t` (serif digits), `l` (house upright letters), `w` (Word's widths), `y<sy>`, as in
`12.00e1b0.21n1.00t|…` (`mathsKey`, `site/js/core/maths.js`). On the site the SVG draws each glyph by
`<use href="#g…">` from the course's glyph sheet; in the development export and in a question of yours the outlines
are in the SVG itself
([site/rendering.md](site/rendering.md#formulas-and-the-glyph-sheet-mathsjs)). A question of yours keeps the entry of
every formula it draws, and of every one its saved versions draw, and none other ([site/editor.md](site/editor.md#undo-drafts-and-saving));
its draft carries its own. A file's `maths` keys are taken only in this form.

`maths_styles` holds each document's equation style, the paper's first and the scheme's second, measured from all of
that document's formulas (`pipeline/maths/styles.ts`, `styleEntry`). A formula run's `eq` names its own (absent the
paper's, 1 the scheme's). The site draws from `maths`; the editor typesets with these.

| Field | What it is |
|---|---|
| `params` | MathJax's font parameters for the formulas' parts, where the document's differ from the shared style: `num1`, `denom1`, `sub1`, `sub2`, `sup1`-`sup3`, `sup_drop`, `scriptspace`, `nulldelimiterspace` (em) |
| `ink` | Where its own: the gaps from a dot's neighbours' ink to its own, before and after (em). `{"⋅": [0.19, 0.19]}`: MathType's operator dot, `\cdot`, as its spacing preferences set it; `"point"`: its text points between digits, where it sets them by their ink |
| `cdot` | Where its own: the space either side of Word's Cambria Math dot (`{"·": [0.19, 0.19]}`, em) |
| `point` | Where its own: the space more before and after each text point between two digits (`[-0.04, 0]`: a Word scheme's middle dot condensed into its digits) |
| `op_ink`, `op_shift` | Where its own: an operator's ink gaps by character, and its place in its gap (em) |
| `bracket` | Where its own: brackets' ink gaps to what stands beside and inside them, by side and by neighbour (a letter or other); `null`: the document sets no brackets by ink |
| `stretch_pad` | Where its own: a stretched bracket's inside spaces |
| `matrix_gap` | Where its own: a matrix's column spacing |
| `surd` | Where its own: a radical as MathType sets it: its bar's `floor` over the line, its height `over` its radicand, its sign's `foot` under it, an operand `left` of its sign's ink, its radicand's ink `inside` from it, its bar `end` past that ink |

## A piece

A piece is a frame of objects: a question's stem, a part's piece, a marking row, the scheme's header.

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

| Field | What it is |
|---|---|
| `w` | The width of the column it was set in (a paper's text edge; a scheme's rightmost rule) |
| `ticks` | A tick-box question's options, where the paper prints boxes and no letters (the question's `ticks: true`): each `{key, at, box}`, `key` a letter never shown (`answer` is one), `at` the printed box `[x, y, w, h]` where a tick is drawn, `box` what a click takes, the box with the words or picture it labels |
| `h` | Its least height: it is drawn as tall as its lowest object where that is lower (`frameHeight`) |
| `x0` | Where something is printed left of x = 0 (a figure's labels in the margin, a two-digit number, old AH Mathematics' working): the frame's left edge, 0 or less |
| `source` | The page regions it came from: `doc`, `page`, `rect` (the region on the page) and `at` (where the frame's origin sits on the page); a part printed over page breaks has one a page (up to five in the old AH Mathematics schemes), `dy` being where each starts in the frame (the paper builder cuts it only there) |
| `objects` | Its objects ([Objects](#objects)) |
| `spaces` | Answer space inside the piece with more of it after (below) |
| `marks` | A marking row's max mark ([Marking schemes](#marking-schemes)) |
| `same` | In place of all the above: `{"same": "<first part>"}`, a part printed in another part's frame (below) |
| `orig` | A course shown as printed: the frame as printed ([Originals](#originals)) |

**Coordinates** are PDF points, origin top-left, y down; every object is placed in its parent's frame (the piece, a
group or a table cell). On a paper x = 0 is the question-number edge (a block printed across the page over a
right-column question: its own left, the region's `at`); in a marking row or the header row it is the
leftmost upright rule of that frame's own region (its table's left rule). The site draws a question's marking rows and
header row with their x = 0 in line, so frames whose tables share that rule line up as printed.

**What a piece holds.** Content printed inside the answer area (a grid to draw on, a table to complete) is part of the
piece; the blank answer space is not, nor the lines or the empty box a paper rules it with. A part's own space is its
`space`.

**`spaces`**: answer space inside a piece with more of the piece after it ("Space for working" before an answer's
template, the sciences' "Space for working and answer" with more of the part under it, the lines under "Reason 1"
before "Reason 2", lines before the next part's lead-in): `[{y, h, k, note?, …}]`, `k` `blank`, `lines` or `box` with
the fields `space_style` has. `note`, where a note heads it ("Space for working", a text of its own), is the note's top:
from there to `y` the note, drawn only with the space. Every page but the paper builder closes these spaces up
(`closeSpaces`), as it leaves out a part's own space; the builder sizes each as a part's own (named `a@1`: the first in
part a's piece) and drops its note when it is closed; the editor shows them as printed.

### Merged parts

A part printed in another part's frame (their printed content crosses their border: a scheme cell spanning two parts'
rows, a figure across two parts) has `{"same": "<the first part>"}` in place of a frame of its own, in `pieces` or
`ms`. That frame holds both parts' slots, each with its `part`; its marks slots show their own parts' marks. The site
draws it wherever either part is shown, and the editor edits it under its first part.

## Originals

A course whose questions no conversion gets right everywhere (AH Mathematics: its formulas and its schemes' working)
has `"originals": true` in its `course.json`. Its converted question is kept for the editor, and each frame (a piece, a
marking row, the header) also gets `orig`, the frame as printed, which every other page draws in place of the frame's
own `h`, `x0` and `objects` (`printed` in `site/js/ui.js`).

`orig` is `{h, x0?, objects}`:

- an `img` per page region (no id), `q/<id>/orig-<side>-<frame>-<region>.svg`, `<side>` `q`, `ms` or `head` and
  `<frame>` the frame's key (`row` for the header): exactly the ink the converted frame was made from, its glyphs as
  outlines, placed where the page printed it, the printed slots' glyphs left out (`pipeline/render/originals.ts`);
- then each of the converted frame's slots copied (its `id`, `k`, `part`, `steps`) at its printed place, so a page
  fills them as it fills the converted frame's: renumbered, relabelled, marks shown or not.

`h` is the frame's printed height. A frame without `orig` is drawn converted. The editor drops every `orig` from its
working copy and shows the printed version with Show original; a copy saved has no originals.

## Objects

Every object has `id`, `t` (its type), `x` and `y` (its top-left in its parent's frame), and optionally `rot` (degrees
clockwise about its top-left; only texts are turned in the data).

### text

A section of paragraphs in the house fonts.

| Field | What it is |
|---|---|
| `w` | Its width: what it is aligned and justified in, and what an edit breaks lines at |
| `paras` | Its paragraphs |
| `size`, `lf`, `ps` | Its own body size, leading factor and paragraph step, where they differ from its frame's style |

A paragraph:

| Field | What it is |
|---|---|
| `runs` | Its runs; lines end only at a `lb` run, a `br` run or the paragraph's end |
| `align` | Absent: left. `c` centred, `r` right, `j` justified (the last line only when it would run over), `ja` every line justified, the last too. The converter writes `j` and `ja`; the editor also `c` and `r`. |
| `hang` | A hanging indent (pt): lines after the first start there, and a `tab` run jumps to it |
| `track` | Its tracking, InDesign's: thousandths of an em added after every character, negative to tighten |
| `kern` | `0`: printed unkerned, set without sqa-font's kerning pairs (InDesign's kerning "0": drawings' titles and labels; every paragraph of a Word document, which sets Trebuchet MS unkerned) |

`track` and `kern` are hidden data: no control shows them, and every edit keeps them as InDesign keeps them
([site/editor.md](site/editor.md#text)).

**A text run** `{"s": "…"}`:

| Field | What it is |
|---|---|
| `s` | Its characters ([Characters](#characters)) |
| `b`, `i`, `u` | Bold, italic, underlined (1) |
| `sup`, `sub` | Raised or lowered (1): set at the style's script share, shifted by its `up` or `down` |
| `size` | Its own size (pt) |
| `color` | Its colour, where not black |
| `track` | Its own tracking, only where it differs from its paragraph's (code in prose: Higher CS 2021's −36); 0 where the paragraph's is not |
| `sx`, `sy` | InDesign's horizontal and vertical scale, where printed scaled: its size is the text's, its width drawn `sx` times that and its height `sy` times |
| `font` | `"scheme"`: set in sqa-scheme, what a document prints in Trebuchet MS (nearly every scheme, the 2014-2015 papers); `"code"`: in sqa-code, a program's listing; `"serif"`: in sqa-serif, what a house-font paper prints in Times (Computing Science's 2014-2017 code, flowcharts, mock web pages) |

<a id="formula-run"></a>**A formula run** `{"tex": "…"}`: its LaTeX, with its own settings where they differ from the
papers' on the whole (`shared/mathjax/style.json`), as printed:

| Field | What it is |
|---|---|
| `tex` | Its LaTeX ([Decimal points in formulas](#decimal-points-in-formulas)) |
| `size` | Its own size (pt), where not its text's |
| `eq` | Its document's equation style, `maths_styles[eq]`: absent the paper's, 1 the scheme's |
| `ss` | Its scripts' share of its size |
| `ss2` | Its second-level scripts' share, where it is not `ss`² |
| `rel`, `bin` | The space either side of its relations (= ≈ < →) and of its binary operators (+ − × ±), em, 0 to 1 |
| `num` | Its numbers' share of its size: 1 where they are as big as its letters; absent, MathType's 11 pt in 12 pt |
| `vec` | Its vectors' arrows' height (em): `\\overrightarrow`'s head drawn that tall, on a thin shaft (MathType's 0.14); absent, the font's (0.5) |
| `arrow` | Its arrows' length (em): each drawn that long, its head as it is, a labelled one stretched to it at least; absent, the glyph's own (→ 0.987 em, ↔ 1.042, ⟶ 1.6) |
| `digits` | `"serif"`: its digits in Times's face, where printed in a serif face; absent, the house font's |
| `letters` | `"sans"`: its upright Latin and Greek letters in the house font's face, where printed in a sans face; absent, serif |
| `word` | `1`: its digits and italic letters on Cambria Math's printed widths, where Word set it; absent, their own |
| `sy` | Its vertical scale, where printed squashed or stretched: drawn to that height at its width |
| `dy` | How far under its line's baseline it is drawn from where its LaTeX sets it (pt), where printed so: Word's fraction, its line through the numerator |
| `_ph` | Its printed box, `{w, h, d}` (pt): where it is placed and drawn (as a box marked missing) before or without a typeset |

The editor changes every setting but `_ph` ([site/editor.md](site/editor.md#formulas)).

**Breaks and tabs**: `{"lb": 1}` a soft break (the printed line wrapped there), `{"br": 1}` a forced one, `{"tab": 1}`
a jump to the paragraph's `hang`.

### img

| Field | What it is |
|---|---|
| `src` | A drawing from the paper or a picture: a path in the course's data (`q/<id>/fig-<n>.svg`), or a data URL in a question of yours |
| `w`, `h` | Its size (pt) |

A figure's drawing is an SVG, its text drawn as outlines and its pictures at the site's density; a PNG where the SVG
would be over 2 MB (`SVG_MAX`) or the drawing uses blend modes (`pipeline/render/svg.ts`).

### shape

| Field | What it is |
|---|---|
| `k` | `line` (from `x`, `y` to `x` + `w`, `y` + `h`) or `rect` |
| `w`, `h` | Its extent |
| `stroke` | A line's width (pt; 0.5 by default). A line 2 pt or thicker is drawn as shading, under the text. |
| `color` | A line's colour, where not black |
| `fill` | A rect's fill (a header's shading) |
| `dash` | A dashed line (1) |
| `cap` | A line's ends where not square: `butt` or `round` (a thick line printed so, a header's band) |

Shapes are a scheme's rules no table draws and its header's shading. The editor cannot add one.

### group

| Field | What it is |
|---|---|
| `w`, `h` | Its box |
| `children` | Its objects, in its frame |
| `role` | `figure` or `option` (absent: a group the user made) |
| `key` | An option's letter |

### table

| Field | What it is |
|---|---|
| `cols`, `rows` | The columns' widths and rows' heights (pt) |
| `cells` | `[{r, c, rs?, cs?, children}]`: the cell at row `r`, column `c`, spanning `rs` rows and `cs` columns, its children placed in it (any objects, a table printed inside a cell too) |
| `rules` | The lines drawn: `{h: [[edge, c0, c1, width?]], v: [[edge, r0, r1, width?]]}`, a horizontal line along row edge `edge` from column `c0` to `c1`, a vertical one along column edge `edge` from row `r0` to `r1`; `width` (pt) where the line is not `stroke` wide (a 2 pt border round the cells to fill); absent, a full grid |
| `stroke` | The rules' width (pt), each line's without a `width` of its own |
| `rowkeys` | A "which row" multiple-choice table: the option each row is (`""` for a row that is none) |

### slot

Where a paper puts its chrome. The editor shows a slot as a chip that moves but is never typed, deleted or copied.

| `k` | What it shows | Fields |
|---|---|---|
| `num` | The question's number ("4.", bold); a number other than the printed one keeps the printed one's right edge | `form`, where words stand with the number: its printed form with `#` for the number ("Question #": the social subjects' "Question 3" headings) |
| `label` | A part's label, "(a)" | `part`; `i` where its letter printed italic |
| `marks` | A part's marks, bold (a question without parts: the question's; one whose printed parts are marked together, `part` "q": the question's, Higher Geography's "(a) describe …, and (b) comment …"), on a paper at the piece's right edge, in a scheme where the scheme prints it | `part`; `steps`, the marks it prints by steps or paragraphs ("2,2" as `[2, 2]`), shown so while its part's slots add up to the part's marks |
| `key` | The letter of the enclosing option or table row | `key` where it has one |

The pages fill slots when they draw (`fillSlots`, `site/js/ui.js`; `filled`, `site/js/core/scheme.js`).

## Characters

- **A sign printed at two widths** is the character, and U+FE00 (a variation selector) where it was printed at its
  other width: "×" and "−" in Trebuchet 2010 (the plain ones Symbol's, sqa-font's design for them), "°", and "·" for a
  raised full stop (the middle dot it stands for, on a full stop's advance); in a `serif` run "=", "+" and "×" in the
  heavier design the 2012-2015 schemes' Times New Roman prints. sqa-font and sqa-serif draw each variant from its own
  glyph ([fonts.md](fonts.md)); the layout gives it its own advance.
- **A mark printed in another design**: "✓" and "✗" are Wingdings' design, with U+FE00 Wingdings 2's and with U+FE01
  Zapf Dingbats'. Which one is told by the printed face, as the codes do not tell them apart.
- **Special spaces** (sixth, eighth, hair, en, em, and runs of them where a gap was printed wider or narrower than a
  word space) are characters.
- **A step's number** is a circled number, ① to ⑳, and a step's letter a circled capital, Ⓐ to Ⓩ.

### Decimal points in formulas

A formula's decimal points are the characters printed: `\cdot` MathType's operator dot (Symbol's, spaced as its
document spaces it), `·` Word's Cambria Math dot, and a text face's `.` or `{·}` on its digits' face's advance
(Trebuchet 2010's 0.302 and 0.367 em, Times New Roman's 0.25 and 0.333), with a variation selector where printed on
another: `.` and U+FE00 Times New Roman's full stop, `.` and U+FE01 Trebuchet MS's (0.367 em), `·` and U+FE00 a middle
dot on its face's full stop's advance (the old papers' raised full stop, as the text's). MathJax's tuning draws each
variant from its own glyph.

## Marking schemes

A written question's scheme is frames like its pieces, drawn as printed: every subject's columns, titles and lines are
data ([site/rendering.md](site/rendering.md#marking-schemes-drawn-as-printed-schemejs)).

- **`ms`**: one marking row per marked part (`q` for a question marked whole), a frame (the converter's scheme frame)
  from the scheme's left rule as printed: everything its part's region prints, the label columns included (the
  scheme's tables with their rules, the rules no table draws, texts, figures), the question number, its labels and its
  max mark as slots. A merged part has `{"same": …}`.
- **`marks`** on each frame: its max mark as a string ("3"), its marks slot's; else its part's from the classification
  or the paper ("2,2" summed). A scheme marking each line of working (old AH Mathematics) shows those marks as printed
  text and takes its max mark so. `null` where the frame has no mark of its own: almost always a merged frame, whose
  marks slots each show their own part's mark.
- **`ms_head`**: the header row printed over the question's first frame (its titles, shading and rules), a frame of its
  own; absent where the scheme prints none.
- Multiple choice has no marking rows; its `answer` is its marking.
- **Marking principles**: a social subject's scheme prints, before its questions, its general marking principles and
  what each type of question is marked for. They are not the question's frames but kept once for each course
  revision, in `principles.json` (below), the question linking to them by `principles`.
- The old schemes' labels are set in the house form ("8.", "(c)", "(i)"). Their outer-margin question totals are left
  out with their column (the user's decision; `scheme_columns`,
  [converter/2_index.md](converter/2_index.md#a-schemes-columns)).

## The development export

The converter writes each question to `courses/<course>/pipeline/export/q/` (not in git; every course's on the machine heavy runs go to):

| File | What it is |
|---|---|
| `<id>.json` | The question in this format without its classification (no `meta`; the index's marks), keys sorted |
| `<id>/` | Its figure files (`fig-<n>.svg` or `.png`) and, in a course shown as printed, its originals (`orig-…svg`) |
| `<id>.work.json` | The work file: what it was made from (each object's printed place, letters and faces, the planes each region replays, each side's body face, the re-set report, corrections that match nothing, columns moved, options found), which the checks, the comparison and the review page read and the site never sees. Its fields: [converter/5_assembly.md](converter/5_assembly.md#the-work-file); how they are read: [converter/6_checks.md](converter/6_checks.md) |

## The site's dataset

`node pipeline/run/cli.ts export-site --course C` (`pipeline/tools/export-site.ts`) writes a course's dataset from the
development export, the index files, the classification and `course.json`. It is in git. Each file is written only when
its bytes change, any other file under the course's folder is removed, and a sheet's page image is rendered again only
when its PDF changes (the course's `cache/site-res.json`). Questions, keys and index entries are in canonical order.

| File | What it is |
|---|---|
| `site/data/courses.json` | `[{id, name, level, subject}]`: every course exported and fully classified, by level (N5, Higher, AH) then subject; the first is what a first visit opens. A course with a question not classified stays out. |
| `site/data/<course>/index.json` | One entry per question: what Browse, Practice and the builder filter by (below) |
| `site/data/<course>/search.json` | `{id: its words}` for free-text search: its text runs and formulas' characters, and the words of the supplementary sheets it uses (variation selectors removed, so "90°" is found as typed) |
| `site/data/<course>/taxonomy.json` | `units` (with `course.json`'s `unit_names` over them), `topics`, `kinds` (the family's kinds of task), `formulas` (the relationships by group, from `taxonomy.md`), `relationships` (each `{svg}`, typeset as the relationships sheet prints it from `relationships.json`, or `{text}`) |
| `site/data/<course>/profile.json` | What the site shows of the course: `course.json`'s `family`, `series`, `share_codes`, `options`, `units_short`, `exam`, `exam_format` (the later year whose format `exam` follows: 2027 in the six sciences), `sample`, `answers`, `formulas` (`false`: the papers set no formulas, so a given's `$…$` is text: the computing and technologies courses) where it has them, and `sheets` (the sheets' ids) ([courses/adding_a_course.md](courses/adding_a_course.md)) |
| `site/data/<course>/principles.json` | A course marking by type of question: its marking principles, `{sets: [{id, papers, ms_style, general, types}]}`, a set per course revision: `id` the series' (or the series its `course.json` `principles` names: N5 History 2014's are 2015-17's), `papers` its papers, oldest first, `general` its general principles and `types` each type's (`key` its name as a slug, `"evaluate-the-usefulness"`, the newest paper's in printed order first), each a piece ([A piece](#a-piece)) with its `title` (the general principles' heading as printed, a type's name: "Evaluate the usefulness") and `from` (its paper: the newest printing it); `ms_style` the scheme style its pieces were converted in, each piece's own where their papers' differ. No formula in them. |
| `site/data/<course>/glyphs.svg` | Every glyph its formulas draw, once, by id (a course with formulas) |
| `site/data/<course>/q/<id>.json` | The full question, with its classification and given its credits |
| `site/data/<course>/q/<id>/` | Its figure files (and originals) |
| `site/data/<course>/res/<sheet>.json` and `res/<sheet>/` | A sheet (data sheet, relationships sheet): `{format, course, id, title, pages: [{w, h, text, objects: [an img]}], edition?, older?}`, each page without the paper's page number as an SVG of its own vectors, `text` its text layer's file (as a supplementary sheet's) |
| `site/data/<course>/res/<paper>-supp.json` and `res/<paper>-supp/` | A paper's supplementary sheets (its index file's): `{format, course, paper, title, sheets: [{n, title, for: [{q, parts}], spread, pages: [{src, w, h, turn, head?}]}]}`, each page without its footer as an SVG of its own vectors ([converter/5_assembly.md](converter/5_assembly.md)), `turn` 90 or 270 for a page printed turned, `head` its heading's box, `text` its text layer's file (`{format, w, h, runs: [{s, x, y, size, w, a?}]}`, the page's text in reading order) |

Identical questions printed in two papers are merged into the one kept (`identical.json`): the others are left out and
the kept one's entry lists their sources in `also_in`: each `{paper, section, q}` as a question's `source` without its
label (the site names a source from its paper), in the catalogue's order (the newest series and year first); `[]` for
a question with no copies.

**An index entry**: `id`, `source`, `also_in`, `type`, `section` (its section of the exam: `mcq` or `written`, `calc` or
`noncalc` in Mathematics, a named section where the course names them), `marks`, the question's `meta` fields (`unit`,
`topics`, `kind`, `routine`, `challenging`, `in_spec`, `spec_notes`, `formulas`, `commands`), `answer`, `alternatives`
(where it has them), `parts` (each
`label`, `parent`, `marks`, `space`, its `meta` fields, `depends_on`, `given`), and `supp` (the numbers of its paper's
supplementary sheets it uses) where it has any.

**What the build makes of it.** `site/build.py` turns each course's dataset into what the site fetches: a
`course.json` (the index, search text, taxonomy, relationships, profile, sheets, supplementary sheets and every question
file's version), a file per question in full with its drawings, and for a question shown as printed an edit file with
what only the editor needs. Its index entries keep fewer fields and gain `v`, the hash of the
question's file, which a copy's `derived_from` compares. Details: [site/overview.md](site/overview.md#the-build).

## What the browser keeps: the bank format

Your questions, and the builder's papers, live in IndexedDB, database `question-bank`, version 2 (`site/js/bank.js`).
They are read once when the site starts and kept in memory. Each change to a question is written at once; how the
papers are written is in [site/pages.md](site/pages.md#export-keeping-and-sharing). Without IndexedDB (some private
windows) they last for the visit. Opening the database creates any store it lacks. The settings and records in
localStorage are listed in [site/overview.md](site/overview.md#what-the-browser-keeps).

| Store | Key | Record |
|---|---|---|
| `questions` | `q.id` | `{q, versions}`: the question, and its last 10 saved versions, newest first, each `{at, snap}` |
| `drafts` | the question's id (the bank's for a copy not saved yet, or yours) | `{at, snap}`: what the editor has not saved |
| `papers` | `course` | `{course, papers, hand}`: the course's saved papers, each `{id, title, at, snap}`, and the paper in hand, `{snap, current, at, changed}` (`current` the saved paper it was opened from, `changed` whether it has changes not saved) |

`snap` is a JSON string of what a save changes: `{pieces, ms, parts, answer, meta, marks}` (`bkSnapOf`). A version is
kept only when it differs from the newest.

**A question of yours** is a question in this format with `origin: "local"`, `created` and `modified` (ISO times), and,
when copied from the bank's, `derived_from: {id, hash}` (the bank question and its index entry's `v` when copied, so the
site can say when the bank's has changed). It holds its drawings and pictures itself, as data URLs, and its formulas
draw their own glyphs (`bkPortable`), so it stays as it is whatever happens to the bank's. While on the page its
pictures are object URLs (`bkShort`). For the course shown, each of yours is given an index entry like the bank's
(`bkEntry`), so every page takes it as it takes the bank's; one made from scratch has no `source` and is given
`{paper: "local_<year>", section: "", q: 1, label: ""}` there.

**A question made from scratch** (`bkNew`): `format`, `course`, `id`, `origin`, `created`, `modified`, `type`, `marks`,
`meta` (`unit`, `topics`, `kind`, `formulas`, `commands`, `in_spec: "yes"`, `summary`), `parts`, `style` (and a written
one's `ms_style`) copied from the course's newest written question, `pieces`, `ms` and an empty `maths`.

**A bank file** downloads yours, to share: `{"format": 1, "kind": "bank", "course", "questions": […], "assets": {}}`
(`bkFile`). **A backup** is a bank file of every course's questions of yours, with their saved versions,
`"versions": {id: [{at, snap}]}` (`bkBackup`, "My questions (date).json"). Importing takes a bank file, a single question
(any object with `pieces`) or a paper file: each question goes to its own `course` where the site has it (else the
file's, else the course shown), and a backup's versions come with it, each checked as the question is
(`bkTake`, `bkVersionsOf`).

**A paper file** carries a paper, to share or keep: `{"format": 1, "kind": "paper", "course", "paper": {title, basket,
keep, given, space, breaks, pbreaks, L, cover}, "questions": […], "assets": {}}` (`bdFileOf`, named `<title>.paper.json`).
`paper` is the paper as kept (`bdSnap`); `questions` holds the questions of your own it uses, as a bank file does. My
library's Import puts it in its course's saved papers (another course's into that course's record, read when it is
next shown), never in place of the paper in hand (`bdImportPaper`).

**What a file brings is checked**, since a file can be anyone's and nothing in it may run on
the site:

- each question (`bkClean`): its type, marks, section, answer, unit, topics, kind, part labels and every object's ids
  and keys of the format's kind (`BK_KEY`; a relationship's name, a formula, without `< > " &` and backticks:
  `BK_REL`), a frame's objects of the format's types with numbers where numbers go, a picture a `data:image/` URL;
  each formula's SVG cut down to what MathJax draws (`bkSvg`: `svg`, `g`, `use`, `rect`, `line`, `path`, their
  drawing attributes, `href` only to `#…`). A question failing is left out, and Import says how many;
- every question kept gets a new id (`local-…`, `bkTake`); one here already as it is is not kept twice, and a paper
  using it points at the one here;
- a paper, from a file or a share link (`bdCleanSnap`): ids and part labels of the format's kind, stated results as
  text, the layout's own settings only, each of its kind and clamped to its range (`bdCleanLayout`: Extra answer pages
  0 to 6, the time 5 to 600 minutes); the cover's keys plain, its words text, its changed paragraphs cleaned to bold,
  italic and line breaks as the cover editor keeps them (`cvFromFile`).

A paper holding only bank questions also goes as a link (`/<course>/build#p-…`, base64url JSON in the fragment:
[site/pages.md](site/pages.md#export-keeping-and-sharing)).

## Decisions

- **Positioned objects** (the user, 2026-10-11): converting questions to reflowing text was too inconsistent and needed
  too much manual work; positioned objects make every edit local.
- **One format everywhere**: the bank's questions, yours and copies share it, so a copy renders exactly as the bank's.
- **The converter's output goes to the site as extracted.** Hand changes to a question's content are kept to two
  files per course: its corrections (a visible problem's one-off value, such as a word's tracking) and
  `text_overrides.json` (words a PDF itself lost or misprinted) ([converter/5_assembly.md](converter/5_assembly.md)).
- **Every per-item setting is editable** in the editor, except the text fine-tuning (`track`, `kern: 0`), which is
  hidden data kept through edits. A per-item setting the editor cannot show is left out of the format
  ([site/editor.md](site/editor.md#decisions)).
- **Scale only where printed**: the converter sets `sx` and `sy` only where the paper printed text scaled, never to
  make text fit.
- **Chemistry's equations are text** where the papers set them as text (subscripts as small text, → and ⇌ in sqa-font),
  not LaTeX with mhchem; LaTeX only where a paper set an equation as a formula.
- **Originals only where conversion cannot be made reliable** (AH Mathematics so far); other courses stay converted
  everywhere, improved through the converter and the MathJax tuning.
- **No compatibility** before launch: no migrations, no old formats read.
