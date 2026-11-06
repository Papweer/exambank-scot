# The rendering core

The rendering core (`site/js/core/`) draws every question and marking scheme from its objects, the same way on every
page and in the editor. The converter imports the same modules to place, measure, re-set and check text, to typeset
formulas and to fill a scheme's slots, so what it predicts is what the site draws. This file covers the layout model,
the metrics, pieces at print scale, formulas and the glyph sheet, MathJax's tuning, re-breaking, compaction and
closing spaces, marking schemes drawn as printed, scaling, and the tests. The data it draws is
[../format.md](../format.md).

Contents:

- [The modules](#the-modules)
- [The layout model (layout.js)](#the-layout-model-layoutjs)
- [Metrics (fontmetrics.js)](#metrics-fontmetricsjs)
- [A piece at print scale (piece.js)](#a-piece-at-print-scale-piecejs)
- [Formulas and the glyph sheet (maths.js)](#formulas-and-the-glyph-sheet-mathsjs)
- [MathJax tuned to MathType (mjtune.js)](#mathjax-tuned-to-mathtype-mjtunejs)
- [Re-breaking (rebreak.js)](#re-breaking-rebreakjs)
- [Compaction (compact.js)](#compaction-compactjs)
- [Frames and closing spaces (frame.js)](#frames-and-closing-spaces-framejs)
- [Marking schemes drawn as printed (scheme.js)](#marking-schemes-drawn-as-printed-schemejs)
- [Scaling](#scaling)
- [Tests](#tests)
- [Decisions](#decisions)

## The modules

The modules are ES modules. `site/build.py` bundles them into `app.js` as `CORE` (`bundle_core`, in the order of its
`CORE` list, which is their dependency order); development pages (`tools/devsite/`) and the converter import them as
they are. The `.d.ts` files beside them give the converter's TypeScript their types.

| Module | What it does | Used by the site | Used by the converter |
|---|---|---|---|
| `fontmetrics.js` | sqa-font's, sqa-scheme's, sqa-code's and sqa-serif's metrics, compiled per face; a run's face and family | every drawing | `pipeline/core/site.ts` (loads `site/fonts/metrics.json` with `setMetrics`) |
| `layout.js` | The layout model: where a text's lines and runs go | every drawing, the editor | `pipeline/core/site.ts` (re-exported as `layout`), `checks/layout.ts`, `compare/frame.ts`, `compare/words.ts`, `run/review.ts` |
| `maths.js` | The formulas' cache and keys; the course's glyph sheet in the page | every drawing | `maths/run.ts` (its entries and the miss hook), `compare/report.ts`, `run/worker.ts` |
| `mjtune.js` | MathJax set up and tuned to MathType's look | the editor (`edmaths.js`) | `maths/mathjax.ts` |
| `rebreak.js` | A paragraph as atoms; its lines broken again after an edit | the editor | `reset/fit.ts` |
| `frame.js` | Walking a frame's objects, their boxes, a frame's drawn height, answer spaces closed up | every drawing, the editor | `checks/structure.ts`, `compare/frame.ts`, `run/review.ts` |
| `compact.js` | What lies under a thing that grew moves down with it | the editor (`edPlace`) | `assemble/question.ts` (text overrides), `reset/reset.ts` |
| `piece.js` | A piece drawn: text, formulas, tables, groups, drawings, slots, answer spaces | every drawing | the comparison's page, `tools/devsite/pieces.html`, drawn in Chromium |
| `scheme.js` | A question's marking rows stacked as printed, their slots filled | every scheme | `compare/frame.ts` (`filled`) |
| `speech.js` | What a screen reader is told: a formula said from its structure (`texSpeak`: a decimal point for a middle dot between digits, nothing for markup that draws nothing (a kern's length, in a name too: `\operatorname{cos\kern0.13em ec}` is "cosec"), an environment row by row, commands it does not know left out and counted by `tests/core.test.mjs` over the bank), a figure named with the words printed in it (`figureWords`). piece.js asks it through `setSpeech` (ui.js sets it) and says nothing without it | every drawing | none: no core module imports it, so its wording is outside the converter's stamps |

## The layout model (layout.js)

Lines are data: a text stores every printed line end, and the browser never wraps. The model places each line and run
from the stored breaks with the house fonts' metrics, so the converter can predict every line's position and width and
the site draws what it predicted.

**Units.** Points, origin at the text's top-left, y down. A text is drawn at 1 CSS px per pt ([Scaling](#scaling)).

**The style** a text is set in (`Style`): `size`, `lf` (leading factor), `ps` (paragraph step, pt), `sup: {size, up}`,
`sub: {size, down}`, from the question's `style` or `ms_style`, with the text's own `size`, `lf` and `ps` over it
(`sectionStyle`), and a paragraph's `track` and `kern` over that (`paraStyle`).

| Measure | Rule | Function |
|---|---|---|
| A run's size | its own `size`; else for a formula the body size, for a raised run the body size × `sup.size`, for a lowered one × `sub.size`, for any other the body size | `size` |
| A script's shift | `up` (or `down`) × the size the script was set at before scaling (its size ÷ its share) | `scriptShift` |
| A line's size | the largest of its runs' sizes, a script counted at its size before scaling, a formula at its run's size | `lineSize` |
| Line pitch | `lf` × the line's size; a paragraph's first line `ps` more | `step` |
| First baseline | half the leading plus the ascent: `(lf × s − (a + d) × s) / 2 + a × s`, `a` and `d` sqa-font Regular's ascent and descent per em | `first` |
| A text run's width | its advances, plus sqa-font's kerning pairs between its own characters (none where its paragraph has `kern: 0`), plus its tracking after every character (`track / 1000 × size`, a sign and its selector one character), all × its `sx` | `textWidth`, `runWidth` |
| A formula's width | its typeset width from the maths cache; before one exists, its printed box (`_ph.w`) | `runWidth`, `mathsBox` |
| A line's width | its runs' widths; with a `tab`, the runs before it reach at least the hanging indent | `lineWidth` |

Kerning applies only within a run, because the browser shapes each run's span by itself. A sign's variant (a character
and its variation selector) takes its own advance and is kerned with nothing. A character the font lacks takes the
advance of "?".

**Alignment** (`place`): left by default; `c` centred and `r` right in the text's width `w`; `j` stretches every line
but the last to `w` by its word spaces, and the last only when it would run over; `ja` stretches every line. A
paragraph's lines after its first start at `hang`, and a `tab` run jumps to it.

**Outputs:**

- `place(section, style, measure?)` → for each line `{x, baseline, width, runs: [{run, x, width, spacing}], track,
  kern}`. `measure(run, style)` replaces the run width: the converter's layout check passes the printed fonts' widths.
- `wordsOf(section, style, measure?)` → each line's words with each character's extent, face, size, baseline and
  scales; a formula is one word. The comparison and the overlap check pair them with the printed words.
- `textBox(section, style)` → the text's height: its last baseline plus the deepest of the line's descent, a formula's
  depth and a lowered run's descent.
- `textRise(section, style)` → how far above its top the text draws: a text's top is its first line's (half its
  leading over its ascent), so a formula taller than that reaches above it, by its drawn height less the baseline (a
  matrix or a built-up fraction, up to 30 pt: old AH Mathematics 2012 P1 Q16 (b)). A superscript is not counted: its
  ink stays under its line's top. 0 where nothing rises.

A formula never makes a line taller: its line is led by its run's size like any other run's, whatever its height.

## Metrics (fontmetrics.js)

`site/fonts/metrics.json`, written by `tools/sqa_font.py` ([../fonts.md](../fonts.md)), holds per face its `upem`,
`ascent`, `descent`, every character's advance (`adv`) and the kerning pairs (`kern`), in font units. The faces are
sqa-font's `Regular`, `Bold`, `Italic`, `BoldItalic`, sqa-scheme's `Scheme…`, sqa-code's `Code…` and sqa-serif's
`Serif…`. A sign printed at two widths has its variant's advance under the character and its selector (`"×︀"`, `"−︀"`, `"·︀"`, `"°︀"`).

- `setMetrics(m)` compiles each face once into numeric tables: code point → advance; a pair's code points (`a ×
  0x110000 + b`) → kern; a variant's base code point × 0x10000 + its selector's offset from U+FE00 → advance. The site
  calls `setMetrics(SITE.metrics)` at start (app.js: the build puts the file in `app.js`); the review page fetches it
  with `loadMetrics(url)`; in Node `setMetrics` takes it read from disk (`pipeline/core/site.ts`), since `fetch` cannot
  read `file:` URLs.
- `face(run)` → the face's name: `Regular`, `Bold`, `Italic` or `BoldItalic`, after `Scheme` for a run with `font:
  "scheme"`, `Code` for `font: "code"` and `Serif` for `font: "serif"`. `family(run)` → `sqa-font`, `sqa-scheme`,
  `sqa-code` or `sqa-serif`.
- `isSelector(cp)`: U+FE00 to U+FE0F, which has no width of its own and picks its base's glyph.

## A piece at print scale (piece.js)

`renderPiece(piece, style, opts)` → an element holding the piece's objects, absolutely placed at 1 CSS px per pt.
`opts.fill` draws slots with their `_fill` text (the pages fill them first: `fillSlots` in ui.js, `filled` in
scheme.js); `opts.base` prefixes image paths.

- **The frame.** The element is `w − x0` wide, where `x0` (0 or less) reaches left of the number edge for something
  printed there; the objects go in a layer whose origin is x = 0 (`el.frame`). It is as tall as `frameHeight`: its `h`,
  or its lowest object if that is lower ([frame.js](#frames-and-closing-spaces-framejs)).
- **Text** (`renderText`): one absolutely placed span per run at the model's position, so the browser never wraps or
  shapes across runs. The span's top is the baseline less the browser's own baseline offset in a box of that face and
  size (`baselineOffset`), measured once per face, size and line height with a probe, because browsers round the
  font's ascent and descent and snap the baseline. Each span sets: its family, weight and style; `white-space: pre`;
  `font-kerning: none` in a `kern: 0` paragraph, else `normal`; no ligatures; `text-rendering: geometricPrecision` (else
  Chromium on Linux rounds each advance to a whole pixel, a line 4.5 % wider than the model's); `letter-spacing` for
  its tracking; `word-spacing` for a justified line's spacing (divided by `sx`); a `scale(sx, sy)` transform about its
  baseline; underline and colour. A turned text is rotated about its top-left corner.
- **Formulas**: the cached SVG, placed with its top at the baseline less its height (`.maths`; `data-h` its height for
  the comparison). A formula with no cache entry is drawn as its printed box, marked `.missing`.
- **Tables** (`renderTable`): the rules as one SVG path per width, of exactly the drawn segments (`rules`; a full grid
  without them), `stroke` thick (0.5 pt by default) or a line's own `width`, thinnest first so a thick border lies over
  the rules it meets, with square caps, so rules meeting at a corner close it; each cell's children placed in the cell.
  Paths, not boxes, because a box this thin is snapped to whole pixels and drawn 1 px thick, heavier or lighter by
  where it falls.
- **Shapes** (`renderShape`): a `rect` is a box filled with its `fill`; a `line` is an SVG path from (x, y) to (x + w,
  y + h), `stroke` thick (0.5 pt by default), its `color`, square caps unless `cap`, dashed 3-2 where `dash`. A line 2 pt
  or thicker (`BAND`) is shading (an old scheme header's grey title band) and is drawn under the text.
- **Groups** (figures, options): their children placed in them. **Images**: an `<img>` at its box. **Slots**: drawn
  only when filling, as one run at the slot's place.
- **Answer spaces** inside a piece (`spaces`, ruled or boxed): drawn as the paper rules them, lines from `first` every
  `pitch` from `x0` to `x1`, or a box from `top` to `pad` above its foot (only where it is over 4 pt tall). A blank space
  draws nothing.
- **Layers.** Text, slots and rules are a layer above drawings (`z-index: 1`), because the papers print text over a
  figure's white shapes. Groups, tables and cells get no z-index, so they make no layer of their own and their contents
  share the piece's.
- Every drawn object carries `data-id`, which the review page outlines and the editor picks by.

## Formulas and the glyph sheet (maths.js)

Formulas are typeset ahead of time. Each question carries a maths cache, `maths: {key: {w, h, d, svg}}` (pt at that
size, `h` above the baseline, `d` below), so the site draws formulas without MathJax; only the editor loads MathJax, to
typeset what is changed ([editor.md](editor.md#formulas)).

- **The key** (`mathsKey(tex, size, own)`): the size to two places, then the formula's own settings (`mathsOwn`), then
  `|` and the LaTeX: `12.00e1b0.21n1.00t|1\times10^{25}`. The settings, in order: `/<ss>`, `e<eq>`, `s<ss2>`, `f<fs>`,
  `r<rel>`, `b<bin>`, `n<num>`, `a<arrow>`, `v<vec>` (each number to two places but `eq`), `t` for serif digits, `l`
  for house upright letters, `w` for Word's widths, `y<sy>`. The converter keys what it typesets the same way (`pipeline/maths/run.ts`).
- `addMaths(entries)` adds a question's entries (`drawQuestion` and `drawScheme` do, in ui.js); `mathsBox(run, size)`
  finds a run's. A miss returns nothing on the site. In the converter, `onMathsMiss(fn)` typesets the formula as the
  layout first measures it (`mathsMisses`, maths/run.ts), at whatever size its text is set.
- **The glyph sheet.** MathJax writes each glyph's outline into every formula that draws it; the site's copy draws each
  glyph by `<use href="#g…">` from one hidden SVG per course, `site/data/<course>/glyphs.svg` (`GlyphSheet`,
  `pipeline/tools/glyphsheet.ts`, at the site export). An id is `g` and the first 12 hex digits of the SHA-1 of the
  glyph's path data, so equal outlines share an id across formulas, papers, courses and runs, and two outlines meeting
  one id stop the export. MathJax's working attributes (`data-*`, `role`, `focusable`) go too. The page puts the sheet
  in once before any formula is drawn (`useGlyphs`, in a hidden zero-size holder, not `display: none`, since `<use>`
  draws from it); sheets of several courses side by side agree.
- **Formulas kept apart from the bank** (a question of yours) draw their own glyphs: `inlineGlyphs(svg)` turns each
  `<use>` back into its path from the sheet in the page, when a question is kept (`bkPortable`, bank.js). The
  development export and a formula typeset by the editor have their outlines inline too.

## MathJax tuned to MathType (mjtune.js)

The papers' formulas are set in MathType; the site draws them with MathJax 4 (TeX in, SVG out, the Termes font), tuned
until it looks like MathType's. One module tunes both the converter's MathJax (`pipeline/maths/mathjax.ts`, under
Node) and the editor's (`edmaths.js`), so a formula typeset in either draws the same.

- `mathjaxConfig(paths)` → MathJax's configuration: the TeX input with `mathtools` (`\prescript`: a nuclide's numbers
  set right, as printed), `cancel` (a scheme's working struck through) and `boldsymbol` loaded up front; `noundefined`,
  `autoload` and `require` taken out, so nothing loads on demand (the converter typesets synchronously) and an undefined
  command is an error (MathJax 4 would draw it as red text, which passed for typeset); the SVG output with
  `mathjax-termes`, `fontCache: "none"`, no inline line breaks.
- `install(MathJax, glyphs, tuning)` → `{setStyle, settings, typesetOne, typesetAsync}`. Hooks read the current style
  when they run, so `setStyle(style)` changes the style without installing again. `settings(own)` sets a formula's own
  settings MathJax-wide, so formulas are typeset one at a time. `typesetOne` needs every font range loaded (the
  converter preloads them); `typesetAsync` loads what it needs (the editor). Both give `{ok, error, w, h, d, svg, node}`
  in em.
- `sized(t, size, sy)` → the typeset at a size in pt, `sy` drawing it squashed or stretched to its box.
- `strokedRules(svg)` strokes a table's rules (an augmented matrix's bar) at the fraction bar's thickness, so the SVG
  needs no MathJax stylesheet.

**The data.**

| File | What it holds | Made by |
|---|---|---|
| `shared/mathjax/glyphs.json` | The papers' glyphs over Termes's: letters, digits (house and `serif`), circled numbers, operators, brackets and their pieces (`delimiters`), `arrows`, the large ∫ ∑ ∏ (`largeop`), the house font's upright `letters`; `number`, the digits' share of the size (11/12: MathType's 11 pt digits in 12 pt maths) | `tools/mathjax_glyphs.py` ([../fonts.md](../fonts.md)) |
| `shared/mathjax/style.json` | The shared style: MathType's spacing and sizes, fitted to the printed formulas (its `_` says what each field is and where it was measured) | fitted by hand and by the tools below |
| `shared/mathjax/advances.json` | `advances`, each character's advance correction; `sub` and `sup`, a script's shift by its base's last character; `fence`, `fence_l` and `fence_glyph`, a bracket of pieces' side spaces | `tools/fit-mathjax.ts`, `tools/fit-fences.ts` |

The site has the style, the tuning (`advances.json`) and the arrows' lengths in `SITE.mathjax`; the glyphs load with
MathJax, from `mathjax/glyphs.json` in the build.

**The tuning**, each rule MathType's setting:

| Rule | What MathType does | Where it is set |
|---|---|---|
| No italic correction | Letters carry none (TeX's: f 0.15 em, V and T 0.08, I 0.05), so a formula is as wide as printed | `uncorrected` |
| Scripts | A subscript starts at its base's advance; a superscript after the letter's italic correction; each shifted as the papers set it on that base | `sub`, `sup` in advances.json |
| Script sizes | The first level at `script` (0.6621) or the formula's `ss`; the second at `ss2` where its own; a fraction set in the line, its parts at `fs` where its own | `script`; `ss`, `ss2`, `fs` |
| Digits | Both digit faces drawn at `number` of the size; `num` resizes numbers; `digits: "serif"` swaps in Times's digits, `letters: "sans"` the house font's upright letters | `number`; `num`, `digits`, `letters` |
| Radicals | The sign as tall as the radicand needs, in 0.04 em steps up to 6 em (`SURD_STEP`, `SURD_MAX`), drawn as the papers print it (`surdGlyph`), not Termes's; its bar `over` the radicand's top, never below `floor` over the line; its foot `foot` under the radicand; an operand `left` from its sign's ink, the radicand's ink `inside` from it, its bar `end` past that ink (`spaceRoots`) | `surd` |
| Tall brackets | Up to `stretch` (2.2 em) the normal glyph stretched upright about the axis; taller, pieces. They reach `fence` (0.08 em) past what they hold, at least a line's height and depth (`strut`) | `stretch`, `fence`, `strut`, `stretch_pad` |
| Bracket pairs | `\left…\right` is an ordinary atom (MathType's fence), not TeX's inner atom with thin spaces | always |
| Brackets by ink | The gap from a neighbour's ink to a bracket's, and from a bracket's to what it holds, by side and by neighbour (a letter or other) | `bracket` |
| Operators by ink | A relation's or binary operator's gaps from its operands' ink, with the formula's own `rel` or `bin` on both; its place in its gap (`op_shift`); a sign ending a formula spaced before | `op_ink`, `op_shift` |
| Function names | `fn` em from the ink either side of a function's name | `fn` |
| Fractions | The bar `over` its parts by 0.05 em (TeX's 0.1); more space beside it by its neighbour's class (`ord`, `rel`, `bin`) | `frac` |
| Dots and points | MathType's operator dot (`\cdot`) set by its ink (`ink["⋅"]`); a text face's point between digits on its box with `point` more, or by its ink (`ink.point`); Word's Cambria Math "·" with `cdot` either side | `ink`, `point`, `cdot` |
| Point variants | A point followed by a variation selector is drawn from its own glyph: `.`+U+FE00 Times New Roman's full stop, `.`+U+FE01 Trebuchet MS's (0.367 em), `·`+U+FE00 a middle dot on its face's full stop's advance (`VARIANTS`); a script on it follows the point, the selector having no width | always |
| Matrices | Columns `matrix_gap` em apart, rows `matrix_row` between struts; an augmented matrix's ends unpadded | `matrix_gap`, `matrix_row` |
| A power on a closing bracket | Raised at least `close_sup` em | `close_sup` |
| Limits beside a tall ∫ | Their baselines `tall_limits` em within its top and foot, at any height | `tall_limits` |
| Arrows | Each arrow `arrow` em long, its head as it is; a labelled one stretched to it at least | `arrow` |
| Font parameters and spaces | The positions of numerators, denominators and scripts (`params`); TeX's thin, medium and thick spaces (`space`) | `params`, `space` |

**Three layers of style.** The shared style (`style.json`); then each document's own, measured from all its formulas
(the question's `maths_styles`, the paper's then the scheme's: [../format.md](../format.md#maths-and-maths_styles),
made by `pipeline/maths/styles.ts`); then a formula's own settings on its run (`ss`, `ss2`, `fs`, `rel`, `bin`, `num`,
`arrow`, `digits`, `letters`, `sy`, `eq`: made by `pipeline/maths/settings.ts`). A run's `eq` names its document's style
(absent the paper's, 1 the scheme's). The editor typesets with the shared style and the document's over it
(`{...style, ...doc, params: {...style.params, ...doc.params}}`). How the converter reads formulas and fits these is
[../converter/4_formulas.md](../converter/4_formulas.md).

## Re-breaking (rebreak.js)

A paragraph is a row of atoms: a character with its style (`TX_STYLE`: `b`, `i`, `u`, `sup`, `sub`, `size`, `color`,
`track`, `font`, `sx`, `sy`; a sign with its variant selector one character, `txChars`), a formula, a forced break, a tab; with its soft breaks, where a printed line wrapped
(`txAtoms`). `txRuns(atoms, soft, bare)` writes them back as runs, joining characters of one style.

- **Virtual spaces.** A line that wrapped with no space stored before the break (the data often has none: the break is
  the space) gets a virtual space there, so the words stay apart if the lines are joined; written back, a virtual space
  still at a break goes again. None after "-", "/", "–" or "−": a word split across the line.
- **Bare breaks.** A text stores a wrapped line's end with its space before the break ("metal " | "plates") or without
  ("one" | "of"), as each document printed it; a line re-broken is written the same way (`txBareBreaks`).
- **The rule** (`txRebreak`): the lines are broken again from the one holding the edit, at the text's width, until a
  break falls where a stored one was past the edit, or at a forced break or the paragraph's end; from there the stored
  breaks stay. Words never cross a forced break. Where the paragraph's other lines are broken as filling the width
  would break them (a paper set in its own font), each line takes the words that fit, pushing and pulling. Where they
  are not (a paper re-set in sqa-font keeps its printed breaks, its lines shorter than the width), a line keeps its
  stored break while it fits, and only a line that no longer fits pushes words on, so a small change moves no other
  line. A word too long for a line has one to itself.
- **Tolerance.** A line may run 1 pt past its width (`TX_OVER`): the browser's widths and the PDF's differ by a
  fraction, and a digit changed should move nothing. The converter's re-setting passes the width less 1 pt for that
  reason (`reset/fit.ts`).
- `txReflow(o, style)` breaks all of a text's lines again at its width (its width changed), forced breaks staying.

The editor re-breaks as a text is typed in ([editor.md](editor.md#text)); the converter re-breaks a re-set body
paragraph that no longer fits ([../converter/5_assembly.md](../converter/5_assembly.md)).

## Compaction (compact.js)

`compact(container, measure)` → the container's new height. What lies under a thing that grew moves down with it,
keeping the gap it had, and what holds them grows; a thing grown shorter pulls up what is under it. One function serves
the converter's re-setting and text overrides and the editor's adding.

- **Containers**: a frame (`{objects, h, spaces}`: a piece or a marking row) and an option group keep the space under
  their lowest content, growing or shrinking with it. A table's row grows to hold the cells ending in it, keeping the
  row's own space under them, top to bottom, a spanning cell's growth going to its last row. A figure is rigid. It
  recurses through tables and option groups.
- **Over and under.** A thing is over another when it starts more than 2 pt above the other's top, ends no more than
  2 pt below it (`ABOVE`: lines printed a little into each other still count) and their boxes overlap across or come
  within 0.5 pt (`SIDE`). Each thing goes below each thing over it by the gap it had to that thing, the lowest of these
  places; a thing with nothing over it stays.
- **Shapes stretch.** A drawn upright (a column's rule, a box's side) keeps what lies inside it inside, so its foot
  moves with them; placing runs again until no shape changes (at most 3 passes, `PASSES`).
- **Joints go with their rule.** A short shape (no taller than 4 pt) whose foot stands on a flat one, within 0.5 pt of
  its top (`STANDS`) and within its span, moves with it when nothing over it moved it: a cell's joint drawn at a row's
  foot, its column's rule printed only there (revised Higher Chemistry 2012 MS Q3 (b)'s label columns, left above the
  rule when a hand fix grew the row).
- **Answer spaces** go with what is above them, their note too.
- **The measure** (each optional): `height(o)`, a thing's height now (a text's as the layout sets it); `was(o)`, its top
  and bottom before (a thing added is given `[f, f]`, `f` the foot of the place it went in, so what is under it keeps
  its gap to that place); `anchors`, a map of things riding a line of a text beside them (a slot, a mark) to `{to,
  line, dy}`, placed with that line after the text; `lineTop(t, n)`, where a text's line starts now.
- Values written are rounded to 0.01 pt; nothing that did not move is written.

## Frames and closing spaces (frame.js)

- `walk(objects, ox, oy)` yields every object with its offset from the frame, a table cell's children placed in their
  cell and a group's children in the group.
- `frameHeight(frame, style)` → how tall a piece or marking row is drawn: its `h`, or as far down as its lowest object
  reaches if that is lower. A text reaches its last line's descent (a turned one counts from its top only), a group its
  `h` and its children, a table its rows, a slot nothing. So a text typed longer in the editor stays inside its question
  everywhere it is drawn. No question as converted reaches below its `h`.
- `rise(o, style)` → how far an object draws above its `y`: a text's `textRise`, a group's children's (each from its
  place in the group: old N5 Mathematics 2019 P1 Q10's vectors, labels in a figure at the frame's top). A table's
  cells count nothing, as its rows and rules are printed; a turned object nothing. The converter tops a frame by it.
- `frameCuts(frame, style)` → where a frame could be cut between pages, top down: each object's top that no object
  above it reaches past (its top less its `rise`, so no cut goes through a formula; a turned object taken to reach
  its width both ways; a slot nothing). The paper builder cuts
  only questions of your own there: a bank question's part is cut only where its paper's page broke
  ([pages.md](pages.md#placing-the-questions-place-in-bdbooklets)).
- `closeSpaces(piece)` → the piece with the answer spaces inside it closed up: what is under each space moves up to
  where it starts (its note's top, where it has one) and the objects inside it go, bottom space first. Every page but
  the paper builder draws pieces so, as it leaves out a part's own answer space (`drawQuestion`, ui.js). The builder
  sizes each space instead and draws the piece in slices round it ([pages.md](pages.md)); the editor shows the spaces
  as printed.

## Marking schemes drawn as printed (scheme.js)

Each subject's marking instructions look like its originals: the scheme is drawn as printed, and every subject's
columns, titles and lines are data, so a new subject needs no renderer code.

**What the subjects print** (the 2025 marking instructions of 33 courses, and the older schemes the site has):

- **One Word table in many shapes** (every current course but Accounting): a grey header row ("Question" over narrow
  label columns, bold "1.", "(a)", "(i)", "(A)" stacked), then the subject's own columns: Expected response | Max mark |
  Additional guidance (sciences, technologies); Generic scheme | Illustrative scheme | Max mark (mathematics); General
  marking instructions | Max mark | Specific marking instructions (social subjects); Question | Answer | Mark (multiple
  choice). Portrait (510 pt) or landscape (757 pt); widths drift by a few points between pages and questions.
- **Inside the cells**: bullets with mark numbers (•¹), "OR" lines, right-aligned "(1)" tags, level descriptors,
  "Any 3 from" lists, images and graphs (some wider than their cell, the column rules stopping above them), maths, code,
  nested ruled tables (trace tables, query grids, "whereas" tables with turned text), guidance set level with the line
  it qualifies.
- **Rows across the table**: Mathematics' "Notes:" and "Commonly Observed Responses:", banners, bands across the content
  columns, "(continued)" strips. Continuations repeat the header; long rows split over pages.
- **Older formats**: pre-2013 physics (a title box, "Sample Answer and Mark Allocation | Notes | Inner Margin | Outer
  Margin", marks ½ at the right of each line, a double rule under the header); 2013-15 (Times, the question's text in
  the answer cell); old AH Mathematics 2007-12 (no table: the number at the left margin, working line by line, marks at
  the right margin, a rule between questions; 2010-12 a "Marks awarded for" column); old AH Mathematics 2013 (the
  question printed again over its answers).
- **Accounting**, the exception: printed spreadsheet ranges with no table header, hairline grids, red marks and ticks,
  double rules under totals, and a scale of its own on each page. Not taken (the maintainer, 2026-10-30: its answers
  are ledger accounts on templates, its schemes spreadsheet grids; [../courses/subjects.md](../courses/subjects.md)).

**The model** ([../format.md](../format.md#marking-schemes)):

1. **A marking row is a frame of the full printed width** (the converter's scheme frame), like a question's piece:
   everything printed in the part's
   region at its printed place, the label columns included. Its lines are data (a table's `rules`, or `shape` lines for
   rules no table draws: borders, rules between a row and its notes, short rules between alternatives, double rules;
   their width, colour and dash), and so is its shading (`shape` rects, or lines 2 pt or thicker).
2. **The question number, labels and max mark are slots** at their printed places, filled when drawn, so a built paper
   renumbers and relabels them. Note numbers, bullets' mark numbers and the rest stay text.
3. **The header** printed over the question's first piece is a frame of its own (`ms_head`), drawn once over the rows;
   a scheme without one (old AH Mathematics) has none. Headers repeated on later pages are page furniture.
4. **Rows stack** in part order, each frame's page regions joined.
5. **Frames line up**: each frame's x = 0 is the leftmost upright rule of its own region (its table's left rule), the
   header's too, and `renderScheme` places every frame's x = 0 on one line. Frames whose tables share that rule line up
   as printed; nothing else forces them to ([../converter/5_assembly.md](../converter/5_assembly.md)). A frame reaches
   left of it (`x0`) for working printed there.
6. **Merged parts**: parts whose printed content crosses their border (one cell spanning their rows, a figure across
   two parts) are one frame under the first part's key, the others `{"same": "<first>"}`. It is drawn wherever any of
   its parts is shown (a part kept alone in Practice or a built paper keeps the whole frame) and edited under its first
   part. Nothing else merges. In the dataset 184 parts in 135 questions are merged, almost all old and revised chemistry
   and physics scheme rows.

**Drawing** (`renderScheme(q, opts)` → an element, or null when nothing prints):

- `schemeRows(q, keep)` gives the frames that print (something in them, or a mark) in part order (`q` first), a merged
  part giving its first part's frame once. `keep(key)` chooses the parts (a built paper's, a practice set's).
- Each frame is drawn by `renderPiece` with its slots filled, placed so all their x = 0 line up (the left edge is the
  least `x0`), stacked by their drawn heights, on white. Each frame's element carries `data-piece` (the review page
  marks by it). `opts.header` (default on) draws `ms_head`.
- `filled(frame, marks, labels, state, style, parts)` fills the slots: the number in the first number slot only, in
  bold, as `opts.num` gives it (default the paper's own, "4."; "" for none: a scheme repeats it on a continuation page),
  in the slot's printed `form` where it has one (`numberIn`: "#" the number, "Question 14", as the paper's number; a
  run of "#" the number padded with zeros to its length, old Higher Mathematics 2007-09's paper.question codes, "1.##"
  "1.06"; a built paper's question 5 is "1.05", the paper's own "1." kept as printed), and in its printed weight, face
  and size where the slot carries them (`numberRun`: `b: 0` where the print was not bold, `font`, `size` as a run's);
  each label "(x)" from its part (or the built paper's relabelling, `opts.labels`); the max mark in bold from the frame's
  `marks`, or, in a frame with none (a merged one), each marks slot its own part's. The comparison fills the frames the
  same way (`schemeFills`, `pipeline/compare/frame.ts`).

**Decided by the user**: the older schemes are drawn as printed too, with their own column titles, title boxes and
margins, except that the old schemes' outer-margin question totals stay out with their column: the frames end at that
column's left rule (2026-10-14, confirmed 2026-10-26). Old and revised Higher Physics schemes' frames and header band
end at the Inner Margin column's right rule, and the header prints no "Outer Margin" (the series' `scheme_columns` in
`course.json`: [../converter/2_index.md](../converter/2_index.md#a-schemes-columns)). Old schemes' labels are shown in the house form ("8.", "(c)", "(i)") and their narrow
label columns widen into the answer column's spare room (2026-10-24, `pipeline/reset/labelcols.ts`). How the converter
builds the frames (the scheme grid, the Max mark column, the header band, the label columns, re-setting within the
rules) is [../converter/5_assembly.md](../converter/5_assembly.md).

## Scaling

Inside a drawing 1 CSS px is 1 pt. Pages show a question at `z` px per pt with a CSS transform (`scaleBox`, ui.js:
`transform: scale(z)` with the margins the scaled size needs); `PRINT` (4/3 px per pt) is the printed size. Never CSS
`zoom` on screen: WebKit (Safari, and every browser on an iPad) draws no zoomed text below 9 px, so a question drawn small had
text too large for its lines. The editor scales its sheets the same way ([editor.md](editor.md#the-page)). The one
exception is the browser's print of a page (structure.css): there a sheet is zoomed to its printed size
(at most 4/3), as a transform scales only what is painted and the page breaks would fall on the unscaled layout. In
WebKit text under 6.75 pt (scripts) may then print at 9 px, a little large: not measured (WebKit does not run on the
laptop), and to be seen in the print check on a real iPad (audit README, Before launch).

## Tests

| Command | What it checks |
|---|---|
| `npm test` (first, `tests/core.test.mjs`, under a second) | The layout model against its golden placements; `wordsOf` and `textBox` against `place`; `textRise` on a made-up matrix; compaction and re-breaking on small made-up frames and texts |
| `npm run test:pipeline` | Among the pipeline's unit tests, MathJax's tuning (`pipeline/test/maths/mathjax.test.ts`: radicals, function names, matrices, italic correction, digit faces, `ss2`, points and dots, tall brackets, brackets and operators by ink, fractions, errors and sizes) and the glyph sheet (`pipeline/test/tools/glyphsheet.test.ts`) |

**The golden placements**, `tests/layout_golden.json`: 531 texts from the papers' frames, each with its style and the
placement every line must keep (x, baseline and width, each run's x and width, to 0.001 pt), and the 117 formula
entries they measure. A change to the layout model, the metrics or a font's widths that moves any of them fails the
test. The file has no generator: a deliberate change to the model must rewrite its placements, and its `about`.

The compaction cases: a grown text pushes what is under it and not what is beside it; nothing grown changes nothing; a
shorter text pulls up; boxes printed up to 2 pt into each other still stack; a slot rides its text's line; a thing
added keeps what follows at its gap; a table's row grows only past its room, a spanning cell growing its last row; an
option group grows and a figure is rigid; a column's rule runs on to a moved foot; an answer space and its note move.
The re-breaking cases: atoms and back as stored; a text re-broken at a narrower width with every line fitting and its
forced break kept, and made wide again.

## Decisions

- **Positioned objects, lines as data.** Nothing re-flows across objects and the browser never wraps, so a question
  looks as printed and an edit changes nothing else.
- **One core for the site and the converter.** The converter measures with the site's own model and metrics, never a
  model of its own, so its checks see what the site draws.
- **Formulas are LaTeX drawn by MathJax**, tuned to MathType; never drawn from the printed glyphs. The bar is the same
  content as printed and a close look; numeric targets are floors, and anything about MathJax that brings it closer to the print may change.
- **Schemes as printed, per subject**: structure is added round the printed content (header, rules, label slots), never
  content moved to fit a design. `scheme.js` builds no columns, titles or rules of its own: no column model fits every
  subject's schemes, and the one tried (a body right of made-up label columns, columns given roles, only vertical rules
  kept, label-like text dropped) broke AH Mathematics' notes, numbers and lines.
- **Transforms, never CSS zoom**, for every drawn question.
