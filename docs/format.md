# The question format and the site's dataset

Every question in the bank and every question a user makes or edits has one shape: format 1. A question holds its
content, positioned objects drawn as the paper prints them, and its metadata. Drawing:
[site/rendering.md](site/rendering.md). Making it: [converter/5_assembly.md](converter/5_assembly.md).

Contents:

- [The rules the format serves](#the-rules-the-format-serves)
- [Files and ids](#files-and-ids)
- [A question](#a-question)
- [A piece](#a-piece)
- [Objects](#objects)
- [Characters](#characters)
- [Marking schemes](#marking-schemes)
- [The development export](#the-development-export)
- [The site's dataset](#the-sites-dataset)
- [What the browser keeps: the bank format](#what-the-browser-keeps-the-bank-format)
- [Decisions](#decisions)

## The rules the format serves

- **Near-identical, and an edit changes nothing else.** A converted question has the print's lines, breaks and
  positions. The site draws it from its objects the same way for display and editing, so change a 1 to a 2 and nothing
  else moves.
- **Positioned objects, not reflowing text.** Anything with its own place is an object with `x` and `y`. Inside one only
  line spacing, paragraph spacing and alignment apply. Nothing re-flows across objects.
- **Lines are data.** A text stores every printed line end, soft or forced. The browser never wraps; an edit breaks
  lines from the edited one only ([site/rendering.md](site/rendering.md#re-breaking-rebreakjs)).
- **The paper's chrome is never content.** The number, labels, marks and option letters are slots, filled when drawn;
  the answer space is a part's measure.
- **Maths is LaTeX, drawn by MathJax** tuned to MathType, as a run inside its text. Text the papers set as text stays
  text, symbols included (chemistry's equations). Formulas are never drawn from the printed glyphs.
- **The house fonts.** Text in sqa-font, what prints in Trebuchet MS in sqa-scheme, code in sqa-code, and a house
  paper's Times in sqa-serif ([fonts.md](fonts.md)). Other fonts are re-set. Text in a face none of these draws is drawn
  into its figure.
- **Marking schemes are drawn as printed**, each subject's look being data ([Marking schemes](#marking-schemes)).
- **Groups.** A figure is its drawing and the text on it; an option its letter slot and what it holds. Resizing a group
  scales everything in it.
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
| `additional` | From `additional.json`, by `site/build.py`: what the paper offers again, at the back of a built paper. Each `{part, from, object, kind, line}`: `part` (`"q"`: the whole question); `from`, the piece holding it where not `part`; `object`, which of that piece's figures, tables and pictures, from 1, or a list; `kind`: `diagram`, `grid`, `table`, `map`; `line`: `"below"` where its line prints under the diagram |
| `alternatives` | A question answered one way of several: top-level labels, `["A", "B"]` or `["a", "b"]`, each adding up to `marks` |
| `answer_pages` | The answer pages after its paper's questions it is answered on, its share where a direction sends several there ("Write your answers to questions 9 and 10 on the following pages": Environmental Science's, old Higher Biology's Section C). It has no space on its own pages; a built paper draws the pages after it |
| `meta` | Its classification as the site uses it (below) |
| `parts` | Its parts in printed order (below); empty for multiple choice and for a written question that is one part |
| `space`, `space_style` | A written question that is one part: its answer space and ruling, as a part's; in a booklet course, also one whose printed parts are marked together |
| `credits` | Acknowledgements, `[{text, parts?, what?}]`: the credit, the parts it names, and the rest of its reference ("Source A", "(Top image)"). A part's show only where it is drawn; a copy keeps them |
| `style`, `ms_style` | The measured typography of the paper and of its scheme (below) |
| `pieces` | The question's frames, by key ([A piece](#a-piece)): `stem`, each part's label, and `source:A`, `source:B` … for the sources a History question names, a source a part names carrying `part` |
| `ms`, `ms_head` | The scheme's frames, by key, and its header row ([Marking schemes](#marking-schemes)); `ms` is `{}` for multiple choice |
| `principles` | Where its scheme marks by type: `{set, types}`, its set in `principles.json` and its types' keys ([Marking schemes](#marking-schemes)) |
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
| `space` | The answer space on its paper (pt). A booklet course or series: its space in the booklet (`answer_space.json`), else marks × a mark's space, at most 690 pt |
| `space_style` | How it is ruled: `{k: "lines", first, pitch, x0, x1}` or `{k: "box", top, pad, x0, x1}`. Absent in a booklet course or series |
| `meta` | Its labels: `topic`, `skills`, `kind`, `formulas` (the relationships it uses), `routine`, `challenging`, `commands` (the command words its own text asks with, else its nearest ancestor's). Every part has it; a lead-in's are null and empty. |
| `depends_on` | The earlier parts it uses |
| `given` | What a paper prints for them when they are left out: runs, so powers show as printed (`[{"s": "a = 2.5 m s"}, {"s": "−2", "sup": 1}]`), a formula a formula run (`{"tex": "y=2e^{5x}"}`) drawn from the question's `maths` at the question's text size |

### meta

The classification as the site uses it, added by the export (`pipeline/tools/sitequestion.ts`):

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
| `summary` | Yours only: its name, as you gave it (the editor's title, My library's Rename), in place of what it is called as made ("Your copy of …", its first words); empty or absent: that |

A question of yours keeps its `meta` derived from its parts ([site/editor.md](site/editor.md#the-questions-details)).

### style and ms_style

The measured typography of the paper (`style`) and scheme (`ms_style`): `size`, `lf` (a line's pitch over its largest
size), `ps` (space before a paragraph), `sup: {size, up}` and `sub: {size, down}`. A re-set document carries its re-set
style.

### maths and maths_styles

`maths` maps each formula, as drawn, to its typeset: `{"<key>": {w, h, d, svg}}`, `w` its width, `h` its height over
the baseline and `d` its depth under it, in pt at that size. The key is the size to two places, the formula's own
settings, then `|` and its LaTeX: `/<ss>`, `e<eq>`, `s<ss2>`, `f<fs>`, `r<rel>`, `b<bin>`, `n<num>`, `u<n1>`, `d<d1>`, `a<arrow>`,
`v<vec>` (numbers to two places but `eq`), `t` (serif digits), `l` (house upright letters), `w` (Word's widths),
`y<sy>`, as in `12.00e1b0.21n1.00t|…` (`mathsKey`, `site/js/core/maths.js`). On the site the SVG draws each glyph by
`<use href="#g…">` from the course's glyph sheet (the site's build: the question's own of it); in the development export and in a question of yours the outlines are
in the SVG itself ([site/rendering.md](site/rendering.md#formulas-and-the-glyph-sheet-mathsjs)). A question of yours
keeps the entry of every formula it draws, and of every one its saved versions draw, and none other
([site/editor.md](site/editor.md#undo-drafts-and-saving)); its draft carries its own. A file's `maths` keys are taken
only in this form.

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
| `script_frac` | Where its own: a fraction in a power as MathType stacks it, by the power's base (`sup` a letter's or digit's, `close` a closing bracket's: its numerator, bar and denominator raised, em) and `rule` (its bar's thickness, em) |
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
| `ticks` | A tick-box question's options: each `{key, at, box}`, `key` a letter never shown, `at` the printed box, `box` what a click takes |
| `h` | Its least height: it is drawn as tall as its lowest object where that is lower (`frameHeight`) |
| `x0` | The frame's left edge where something prints left of x = 0, 0 or less |
| `source` | The page regions it came from: `doc`, `page`, `rect`, `at` (the origin on the page), `dy` (where each starts in the frame; the builder cuts only there) |
| `objects` | Its objects ([Objects](#objects)) |
| `spaces` | Answer space inside the piece with more of it after (below); the editor sizes, rules, moves and adds them |
| `marks` | A marking row's max mark ([Marking schemes](#marking-schemes)) |
| `same` | In place of all the above: `{"same": "<first part>"}`, a part printed in another part's frame (below) |

**Coordinates** are PDF points, origin top-left, y down; every object is placed in its parent's frame (the piece, a
group or a table cell). On a paper x = 0 is the question-number edge (a block printed across the page over a
right-column question: its own left, the region's `at`); in a marking row or the header row it is the
leftmost upright rule of that frame's own region (its table's left rule). The site draws a question's marking rows and
header row with their x = 0 in line, so frames whose tables share that rule line up as printed.

**What a piece holds.** Content printed inside the answer area (a grid to draw on, a table to complete) is part of the
piece; the blank answer space is not, nor the lines or the empty box a paper rules it with. A part's own space is its
`space`.

**`spaces`**: answer space inside a piece with more after it: `[{y, h, k, note?, …}]`, `k` `blank`, `lines` or `box`
with `space_style`'s fields. `note` is the top of a note heading it, drawn only with the space. Every page but the
builder closes these up (`closeSpaces`); the builder sizes each (named `a@1`); the editor shows them as printed.

### Merged parts

A part printed in another's frame has `{"same": "<the first part>"}` in place of a frame of its own, in `pieces` or
`ms`. That frame holds both parts' slots, each with its `part`; its marks slots show their own parts' marks. The site
draws it wherever either part is shown, and the editor edits it under its first part.

## Objects

Every object has `id`, `t` (its type), `x` and `y` (its top-left in its parent's frame), and optionally `rot` (a text's: degrees
clockwise about its top-left, as printed. A picture or group: only where turned in the editor, below).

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
| `align` | Absent: left. `c` centred, `r` right, `j` justified (the last line only when it would run over), `ja` every line justified, the last too; never a line a `br` ends. The converter writes `j` and `ja`; the editor also `c` and `r`. |
| `hang` | A hanging indent (pt): lines after the first start there, and a `tab` run jumps to it |
| `track` | Its tracking, InDesign's: thousandths of an em added after every character, negative to tighten |
| `kern` | `0`: printed unkerned, set without kerning pairs |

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
| `track` | Its own tracking, where it differs from its paragraph's |
| `sx`, `sy` | InDesign's horizontal and vertical scale, where printed scaled: its size is the text's, its width drawn `sx` times that and its height `sy` times |
| `font` | `"scheme"` sqa-scheme, `"code"` sqa-code, `"serif"` sqa-serif |

<a id="formula-run"></a>**A formula run** `{"tex": "…"}`: its LaTeX, with its own settings where they differ from the
papers' on the whole (`shared/mathjax/style.json`), as printed:

| Field | What it is |
|---|---|
| `tex` | Its LaTeX ([Decimal points in formulas](#decimal-points-in-formulas)) |
| `size` | Its own size (pt), where not its text's |
| `eq` | Its document's equation style, `maths_styles[eq]`: absent the paper's, 1 the scheme's |
| `ss` | Its scripts' share of its size |
| `ss2` | Its second-level scripts' share, where it is not `ss`² |
| `fs` | A fraction set in the line (`\frac` in text style): its parts' share, where it is not `ss` |
| `rel`, `bin` | The space either side of its relations (= ≈ < →) and of its binary operators (+ − × ±), em, 0 to 1 |
| `num` | Its numbers' share of its size: 1 where they are as big as its letters; absent, MathType's 11 pt in 12 pt |
| `n1`, `d1` | Its display fraction's numerator and denominator shifts (em, TeX's `num1` and `denom1`), where printed off its document's style's |
| `vec` | Its vectors' arrows' height (em): `\\overrightarrow`'s head drawn that tall, on a thin shaft (MathType's 0.14); absent, the font's (0.5) |
| `arrow` | Its arrows' length (em): each drawn that long, its head as it is, a labelled one stretched to it at least; absent, the glyph's own (→ 0.987 em, ↔ 1.042, ⟶ 1.6) |
| `digits` | `"serif"`: its digits in Times's face, where printed in a serif face; absent, the house font's |
| `letters` | `"sans"`: its upright Latin and Greek letters in the house font's face, where printed in a sans face; absent, serif |
| `word` | `1`: its digits and italic letters on Cambria Math's printed widths, where Word set it; absent, their own |
| `sy` | Its vertical scale, where printed squashed or stretched: drawn to that height at its width |
| `dy` | How far under its line's baseline it is drawn from where its LaTeX sets it (pt) |
| `_ph` | Its printed box, `{w, h, d}` (pt): where it is placed and drawn (as a box marked missing) before or without a typeset |

The editor changes every setting but `_ph` ([site/editor.md](site/editor.md#formulas)).

**Breaks and tabs**: `{"lb": 1}` a soft break (the printed line wrapped there), `{"br": 1}` a forced one, `{"tab": 1}`
a jump to the paragraph's `hang`.

### img

| Field | What it is |
|---|---|
| `src` | A drawing from the paper or a picture: a path in the course's data (`q/<id>/fig-<n>.svg`), or a data URL in a question of yours |
| `w`, `h` | Its size (pt) |
| `rot` | Degrees clockwise, about its centre, where turned in the editor |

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
| `rot` | Degrees clockwise, about its centre, where turned in the editor; never an option's |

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
| `num` | The question's number ("4.", bold), keeping the printed one's right edge | `form`, its printed form with `#` for the number ("Question #", "#", "1.##" padded with zeros); on a scheme, `font`, `size` and `b` where it printed otherwise |
| `label` | A part's label, "(a)" | `part`; `i` where its letter printed italic |
| `marks` | A part's marks, bold (`part` "q" or none: the question's), on a paper at the right edge, in a scheme where printed | `part`; `steps`, marks printed by steps ("2,2" as `[2, 2]`), shown so while they add up |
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
  out with their column (`scheme_columns`,
  [converter/2_index.md](converter/2_index.md#a-schemes-columns)).

## The development export

The converter writes each question to `courses/<course>/pipeline/export/q/` (not in git):

| File | What it is |
|---|---|
| `<id>.json` | The question in this format without its classification (no `meta`; the index's marks), keys sorted |
| `<id>/` | Its figure files (`fig-<n>.svg` or `.png`) |
| `<id>.work.json` | The work file, which the checks read and the site never sees ([converter/5_assembly.md](converter/5_assembly.md#the-work-file)) |

## The site's dataset

`node pipeline/run/cli.ts export-site --course C` (`pipeline/tools/export-site.ts`) writes a course's dataset from the
development export, the index files, the classification and `course.json`. It is in git. Each file is written only when
its bytes change, any other file under the course's folder is removed, and a sheet's page image is rendered again only
when its PDF changes (the course's `cache/site-res.json`). Questions, keys and index entries are in canonical order.

| File | What it is |
|---|---|
| `site/data/courses.json` | `[{id, name, level, subject}]`: every course exported and fully classified, by level then subject |
| `site/data/manifest.json` | `{course: {runs, stamps}}`: provenance, not published |
| `site/data/<course>/index.json` | One entry per question: what Browse, Practice and the builder filter by (below) |
| `site/data/<course>/search.json` | `{id: its words}` for free-text search: its text runs and formulas' characters, and the words of the supplementary sheets it uses (variation selectors removed, so "90°" is found as typed) |
| `site/data/<course>/taxonomy.json` | `units` (with `course.json`'s `unit_names` over them), `topics`, `kinds` (the family's kinds of task), `formulas` (the relationships by group, from `taxonomy.md`), `relationships` (each `{svg}`, typeset as the relationships sheet prints it from `relationships.json`, or `{text}`) |
| `site/data/<course>/profile.json` | `course.json`'s `family`, `series`, `share_codes`, `options`, `units_short`, `exam`, `exam_format`, `sample`, `answers`, `formulas` (`false`: a given's `$…$` is text), and the sheets' ids |
| `site/data/<course>/principles.json` | `{sets: [{id, papers, ms_style, general, types}]}`, a set per revision: `general` its general principles, `types` each type's (`key` a slug); each a piece with `title` and `from` (the newest paper printing it), `ms_style` the set's or each piece's. No formula in them |
| `site/data/<course>/glyphs.svg` | Every glyph its formulas draw, once, by id (a course with formulas) |
| `site/data/<course>/q/<id>.json` | The full question, with its classification and given its credits |
| `site/data/<course>/q/<id>/` | Its figure files |
| `site/data/<course>/res/<sheet>.json` and `res/<sheet>/` | A sheet (data sheet, relationships sheet): `{format, course, id, title, pages: [{w, h, text, objects: [an img]}], edition?, older?}`, each page without the paper's page number as an SVG of its own vectors, `text` its text layer's file (as a supplementary sheet's) |
| `site/data/<course>/res/<paper>-supp.json` and `res/<paper>-supp/` | A paper's supplementary sheets (its index file's): `{format, course, paper, title, sheets: [{n, title, for: [{q, parts}], spread, credits?, pages: [{src, w, h, turn, head?}]}]}` (`credits`: those its booklet's acknowledgements give the sheet or a source on it, `[{text, what?}]` as a question's), each page without its footer as an SVG of its own vectors ([converter/5_assembly.md](converter/5_assembly.md)), `turn` 90 or 270 for a page printed turned, `head` its heading's box, `text` its text layer's file (`{format, w, h, runs: [{s, x, y, size, w, a?}]}`, the page's text in reading order) |

Identical questions are merged into the one kept (`identical.json`), whose entry lists the others in `also_in`, each
`{paper, section, q}`.

**An index entry**: `id`, `source`, `also_in`, `type`, `section` (its section of the exam: `mcq` or `written`, `calc` or
`noncalc` in Mathematics, a named section where the course names them), `marks`, the question's `meta` fields (`unit`,
`topics`, `kind`, `routine`, `challenging`, `in_spec`, `spec_notes`, `formulas`, `commands`), `answer`, `alternatives`
(where it has them), `parts` (each
`label`, `parent`, `marks`, `space`, its `meta` fields, `depends_on`, `given`), and `supp` (the numbers of its paper's
supplementary sheets it uses) where it has any.

**What the build makes of it.** `site/build.py` turns each course's dataset into what the site fetches: a
`course.json` (the index, search text, taxonomy, relationships, profile, sheets, supplementary sheets and every question
file's version) and a file per question in full with its drawings. Its index entries keep fewer fields and gain `v`,
the hash of the question's file, which a copy's `derived_from` compares. Details:
[site/overview.md](site/overview.md#the-build).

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

Practice's past sets are a database of their own, `practice-sets`, version 1, so adding them asked no upgrade of
`question-bank`: an upgrade waits until every tab open on the old version is closed. Each tab closes it when another
asks for a newer version.

| Store | Key | Record |
|---|---|---|
| `sets` | `key`, `"<course>/<id>"` | `{key, course, id, run}`: a set finished or with a mark, as it stood when last changed. `run` is `{id, items, match, mode, timer, name, chosen, done, pgot, mcOk, start, used, limit, finished}` (`PR_SET_FIELDS`): each item `{id, parts}` (its parts, or null for all), the letters chosen, each part's mark by its label, the multiple-choice rows ticked while marking a paper, and the seconds taken and allowed |

`snap` is a JSON string of what a save changes: `{pieces, ms, parts, answer, meta, marks}` (`bkSnapOf`). A version is
kept only when it differs from the newest.

**A question of yours** is a question in this format with `origin: "local"`, `created` and `modified` (ISO times), and,
when copied from the bank's, `derived_from: {id, hash}` (the bank question and its index entry's `v` when copied, so the
site can say when the bank's has changed). It holds its drawings and pictures itself, as data URLs, and its formulas
draw their own glyphs (`bkPortable`), so it stays as it is whatever happens to the bank's. While on the page its
pictures are object URLs (`bkShort`). For the course shown, each of yours is given an index entry like the bank's
(`bkEntry`), so every page takes it as it takes the bank's; one made from scratch has no `source` and is given
`{paper: "local_<year>", section: "", q: 1, label: ""}` there.

**A question made from scratch** (`edBlank`, edpage.js): `format`, `course`, `id`, `origin`, `created`, `modified`, `type`,
`marks`, `meta` (`unit`, `topics`, `kind`, `formulas`, `commands`, `in_spec: "yes"`, `summary`), `parts`, `style` (and a written
one's `ms_style`) copied from the course's newest written question, `pieces`, `ms` and an empty `maths`.

**A bank file** downloads yours, to share: `{"format": 1, "kind": "bank", "course", "questions": […], "assets": {}}`
(`bkFile`). **A backup** is a bank file of every course's questions of yours, with their saved versions,
`"versions": {id: [{at, snap}]}`, every course's saved papers, `"papers": [{course, title, snap}]`, restored as
paper files are, and every course's past sets, `"sets": [{course, id, run}]` (`bkBackup`, "My questions (date).json").
A past set comes back unless one with its course and id is kept, its questions of yours under their new ids, each field
checked and its `match` dropped (`prSetsTake`, `prSetClean`). Importing takes a bank file, a single question (any object
with `pieces`) or a paper file: each question goes to its own `course` where the site has it (else the file's, else the
course shown), and a backup's versions come with it, each checked as the question is (`bkTake`, `bkVersionsOf`).

**A paper file** carries a paper, to share or keep: `{"format": 1, "kind": "paper", "course", "paper": {title, basket,
keep, given, space, breaks, pbreaks, L, cover}, "questions": […], "assets": {}}` (`bdFileOf`, named
`<title>.paper.json`). `paper` is the paper as kept (`bdSnap`); `questions` holds the questions of your own it uses, as
a bank file does. My library's Import puts it in its course's saved papers (another course's into that course's record,
read when it is next shown), never in place of the paper in hand (`bdImportPaper`).

**What a file brings is checked**, since a file can be anyone's and nothing in it may run on
the site:

- each question (`bkClean`): its type, marks, section, answer, unit, topics, kind, part labels and every object's ids
  and keys of the format's kind (`BK_KEY`; a relationship's name, a formula, without `< > " &` and backticks:
  `BK_REL`), its frames' keys and `same` pointers of the frame keys' forms, a source's `source:A` among them
  (`BK_FRAME`), a frame's objects of the format's types with numbers where numbers go, a picture a `data:image/` URL;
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

- **Positioned objects**: reflowing text was too inconsistent and needed too much manual work.
- **One format everywhere**: the bank's questions, yours and copies share it, so a copy renders exactly as the bank's.
- **The converter's output goes to the site as extracted.** Hand changes are kept to a course's hand files
  ([converter/5_assembly.md](converter/5_assembly.md#patches)).
- **Every per-item setting is editable** in the editor, except the text fine-tuning (`track`, `kern: 0`), which is
  hidden data kept through edits. A per-item setting the editor cannot show is left out of the format
  ([site/editor.md](site/editor.md#decisions)).
- **Scale only where printed**: the converter sets `sx` and `sy` only where the paper printed text scaled, never to
  make text fit.
- **Chemistry's equations are text** where the papers set them so, not mhchem.
- **Every course is drawn converted**: no page shows a printed frame in place of its own.
- **Old forms read since launch** (2026-11-13): questions, papers and backups kept in browsers and files are in this
  format, so a change to it reads the old form, or says what it dropped.
