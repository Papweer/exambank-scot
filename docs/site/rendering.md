# The rendering core

The rendering core (`site/js/core/`) draws every question and scheme from its objects, the same way on every page and in
the editor. The converter imports the same modules to place, measure, re-set and check text, so what it predicts is what
the site draws. The data is [../format.md](../format.md).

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

## The modules

ES modules. `site/build.py` bundles them as `CORE` (`bundle_core`, in dependency order); development pages and the
converter import them as they are. `.d.ts` files give the converter their types.

| Module | What it does | The site | The converter |
|---|---|---|---|
| `fontmetrics.js` | The fonts' metrics per face; a run's face and family | every drawing | `core/site.ts` |
| `layout.js` | Where a text's lines and runs go | every drawing, editor | `core/site.ts`, `checks/layout.ts`, `compare/*`, `run/review.ts` |
| `maths.js` | Formulas' cache and keys; the glyph sheet | every drawing | `maths/run.ts`, `compare/report.ts`, `run/worker.ts` |
| `mjtune.js` | MathJax tuned to MathType | editor | `maths/mathjax.ts` |
| `rebreak.js` | A paragraph as atoms; lines re-broken | editor | `reset/fit.ts` |
| `frame.js` | Walking objects, boxes, drawn height, spaces closed up | every drawing, editor | `checks/structure.ts`, `compare/frame.ts`, `run/review.ts` |
| `compact.js` | What lies under a thing that grew moves down | editor | `assemble/question.ts`, `reset/reset.ts` |
| `piece.js` | A piece drawn | every drawing | `pieces.html`, in Chromium |
| `scheme.js` | Marking rows stacked, slots filled | every scheme | `compare/frame.ts` |
| `speech.js` | What a screen reader is told: a formula said from its structure (`texSpeak`), a figure named by its words (`figureWords`). `piece.js` asks through `setSpeech`. No core module imports it, so it is outside the converter's stamps | every drawing | none |

## The layout model (layout.js)

Lines are data: a text stores every printed line end, and the browser never wraps. The model places each line and run
from the stored breaks with the fonts' metrics.

**Units.** Points, origin at the text's top-left, y down.

**The style** (`Style`): `size`, `lf`, `ps`, `sup: {size, up}`, `sub: {size, down}`, with the text's own over it
(`sectionStyle`) and a paragraph's `track` and `kern` over that (`paraStyle`).

| Measure | Rule | Function |
|---|---|---|
| A run's size | its own; a formula or plain run the body size; raised × `sup.size`, lowered × `sub.size` | `size` |
| A script's shift | `up` or `down` × the size before scaling | `scriptShift` |
| A line's size | the largest of its runs', a script counted before scaling | `lineSize` |
| Line pitch | `lf` × the line's size; a paragraph's first line `ps` more | `step` |
| First baseline | `(lf × s − (a + d) × s) / 2 + a × s` | `first` |
| A text run's width | advances, kerning between its own characters (none with `kern: 0`), tracking after each, all × `sx` | `textWidth`, `runWidth` |
| A formula's width | its typeset width; before one exists, `_ph.w` | `runWidth`, `mathsBox` |
| A line's width | its runs'; with a `tab`, those before reach at least the hang | `lineWidth` |

Kerning applies only within a run, as the browser shapes each span alone. A sign's variant takes its own advance and is
kerned with nothing. A missing character takes "?"'s advance. On the site, text with Chinese, Japanese, Korean, Arabic
or Hebrew letters takes the browser's own width (`setOtherWidth`, set in `ui.js`), since the house fonts don't hold it.

**Typed Urdu and Chinese** are drawn in fonts of the site's own, made faces of all four house families on their
`unicode-range` ([../fonts.md](../fonts.md#typed-urdu-and-chinese)), so nothing names them. `typedFaces` (`ui.js`) lists
them the first time such text is drawn or measured, and the browser fetches the files it needs. Text measured before its
font is in is broken again once it is (`otherLoad`, `otherAgain`). A line of Urdu is led by `ARABIC_LF` times a line of
English (`step`).

**Alignment** (`place`): left; `c`, `r` in `w`; `j` stretches all but the last, unless it would run over; `ja` every
line. Lines after the first start at `hang`; a `tab` jumps to it.

**Direction** (`isRtl`): a paragraph whose first letter is Arabic or Hebrew runs from the right, so it's set right unless
`align` says otherwise (`alignOf`, `setAlign`). Neighbouring runs of the other direction keep their own order
(`turnRuns`).

**Outputs:**

- `place(section, style, measure?)` → per line `{x, baseline, width, runs, track, kern, rtl?}`. `measure` replaces the run
  width (the layout check passes printed widths).
- `wordsOf(section, style, measure?)` → each line's words with each character's extent, face, size, baseline, scales.
- `textBox(section, style)` → the height: last baseline plus the deepest descent.
- `textRise(section, style)` → how far above its top a tall formula reaches; 0 otherwise.

A formula never makes a line taller.

## Metrics (fontmetrics.js)

`site/fonts/metrics.json` (`tools/sqa_font.py`) holds per face `upem`, `ascent`, `descent`, `adv` and `kern`. A
two-width sign has its variant's advance under the character and selector.

- `setMetrics(m)` compiles each face into numeric tables. The site passes `SITE.metrics`; the review page uses
  `loadMetrics(url)`; Node reads from disk, as `fetch` cannot read `file:`.
- `face(run)`: `Regular`, `Bold`, `Italic`, `BoldItalic`, after `Scheme`, `Code` or `Serif`. `family(run)`: `sqa-font`,
  `sqa-scheme`, `sqa-code`, `sqa-serif`.
- `isSelector(cp)`: U+FE00 to U+FE0F.

## A piece at print scale (piece.js)

`renderPiece(piece, style, opts)` → an element at 1 CSS px per pt. `opts.fill` draws slots' `_fill` (`fillSlots`,
`filled`); `opts.base` prefixes images.

- **The frame** is `w − x0` wide, objects in a layer whose origin is x = 0 (`el.frame`), as tall as `frameHeight`.
- **Text** (`renderText`): one absolute span per run, so the browser never wraps or shapes across runs. Its top is the
  baseline less the browser's baseline offset for that size (`baselineOffset`, measured once by a probe, as browsers
  round the ascent; in sqa-font's Regular, since every face of every family shares its ascent and descent, so a face
  loading later moves nothing). Each sets family, weight, style, `white-space: pre`, kerning, no ligatures,
  `text-rendering: geometricPrecision` (else Chromium on Linux rounds advances), `letter-spacing`, `word-spacing`, a
  `scale(sx, sy)` about its baseline. A turned text rotates about its top-left.
- **Formulas**: the cached SVG, its top at the baseline less its height (`.maths`, `data-h`). No entry: its printed box,
  `.missing`.
- **Tables** (`renderTable`): rules as one SVG path per width, of the drawn segments, thinnest first, square caps.
  Paths, as a thin box snaps to whole pixels. Children placed in cells.
- **Shapes** (`renderShape`): a `rect` a filled box; a `line` an SVG path, dashed 3-2 where `dash`. A line of `BAND` or
  thicker is shading, under the text.
- **Groups**: children placed in them. **Images**: an `<img>`. **Slots**: only when filling.
- **Answer spaces** inside a piece: drawn as ruled; a blank draws nothing.
- **Layers.** Text, slots and rules are above drawings (`z-index: 1`), as papers print text over a figure's white
  shapes. Groups, tables and cells make no layer of their own.
- Every object carries `data-id`.

## Formulas and the glyph sheet (maths.js)

Each question carries `maths: {key: {w, h, d, svg}}`, so the site draws without MathJax; only the editor loads it.

- **The key** (`mathsKey`): size to two places, own settings (`mathsOwn`), `|`, LaTeX
  ([../format.md](../format.md#maths-and-maths_styles)). The converter keys the same way.
- `addMaths(entries)` adds them; `mathsBox(run, size)` finds one. On the site a miss returns nothing; in the converter
  `onMathsMiss(fn)` typesets it.
- **The glyph sheet.** The site's copy draws each glyph by `<use href="#g…">` from one hidden SVG per course
  (`GlyphSheet`), ids by a hash of the path data, so equal outlines share an id. The build splits it: each question's
  file carries the glyphs it draws (a few of the sheet's hundreds), the relationships' a sheet of their own
  (`build.py glyphs_of`). The page puts them in before a formula draws (`useGlyphs`, a zero-size holder, not
  `display: none`, since `<use>` draws from it; `addGlyphs` each id once).
- **Formulas kept apart from the bank** draw their own glyphs: `inlineGlyphs(svg)`, when kept (`bkPortable`).

## MathJax tuned to MathType (mjtune.js)

One module tunes the converter's MathJax and the editor's, so a formula draws the same.

- `mathjaxConfig(paths)`: TeX with `mathtools`, `cancel` and `boldsymbol` up front; `noundefined`, `autoload` and
  `require` out, so nothing loads on demand and an undefined command is an error; SVG with `mathjax-termes`, `fontCache:
  "none"`, no line breaks.
- `install(MathJax, glyphs, tuning)` → `{setStyle, settings, typesetOne, typesetAsync}`. Hooks read the current style.
  `settings(own)` is MathJax-wide, so formulas typeset one at a time. `typesetOne` needs every range loaded;
  `typesetAsync` loads what it needs.
- `sized(t, size, sy)` → the typeset in pt.
- `strokedRules(svg)` strokes a table's rules at the bar's thickness.

**The data:** `shared/mathjax/glyphs.json`, `style.json` (its `_` says what each field is) and `advances.json`; made and
fitted per [../converter/4_formulas.md](../converter/4_formulas.md#fitting-the-tuning). The site has the style, tuning
and arrow lengths in `SITE.mathjax`; glyphs load with MathJax.

**The tuning:**

| Rule | What MathType does | Where |
|---|---|---|
| No italic correction | Letters carry none | `uncorrected` |
| Scripts | A subscript at its base's advance, a superscript after the correction, shifted by base | `sub`, `sup` |
| Script sizes | `script` or `ss`; `ss2`; `fs` | |
| Digits | At `number`; `num`; `digits`, `letters` | |
| Radicals | The sign as tall as needed, in `SURD_STEP` to `SURD_MAX`, drawn as printed (`surdGlyph`); spaced by ink (`spaceRoots`) | `surd` |
| Tall brackets | To `stretch` the glyph stretched; taller, pieces; reach `fence`, hold `strut` | `stretch`, `fence`, `strut`, `stretch_pad` |
| Bracket pairs | An ordinary atom, not TeX's inner | always |
| Brackets by ink | Gaps by side and neighbour | `bracket` |
| Operators by ink | Gaps from operands, with `rel` or `bin`; `op_shift`; a trailing sign spaced before | `op_ink`, `op_shift` |
| Function names | `fn` from the ink either side | `fn` |
| Fractions | Bar past parts by `over`; space by neighbour | `frac` |
| Dots and points | By ink or box | `ink`, `point`, `cdot` |
| Point variants | A point with a selector draws its own glyph | `VARIANTS` |
| Matrices | `matrix_gap`, `matrix_row` | |
| A power on a closing bracket | Raised at least `close_sup` | |
| Limits beside a tall ∫ | Within its top and foot | `tall_limits` |
| Arrows | `arrow` long; a labelled one at least | |
| Parameters and spaces | | `params`, `space` |

**Three layers of style.** `style.json`; each document's own (`maths_styles`, `pipeline/maths/styles.ts`); a formula's
settings on its run (`pipeline/maths/settings.ts`). The editor typesets with `{...style, ...doc, params:
{...style.params, ...doc.params}}`.

## Re-breaking (rebreak.js)

A paragraph is a row of atoms (a character with its style `TX_STYLE`, a formula, a forced break, a tab) with its soft
breaks (`txAtoms`). `txRuns` writes them back, ending a run where its letters change direction.

- **Virtual spaces.** A line wrapped with no space stored gets one, so words stay apart if joined; none after "-", "/",
  "–" or "−".
- **Chinese and Japanese.** A line may break between two characters, but not before a closing mark or after an opening
  one. Such a break stands for no space (`txUnspaced`).
- **Bare breaks.** A re-broken line is written as its document stored them (`txBareBreaks`).
- **The rule** (`txRebreak`): lines break again from the one holding the edit until a break falls where a stored one
  was, or at a forced break or the end. Where the other lines fill the width, each takes what fits. Where they do not (a
  re-set paper keeps its printed breaks), a line keeps its break while it fits, so a small change moves no other line. A
  too-long word has a line to itself.
- **Tolerance.** A line may run `TX_OVER` past, so a changed digit moves nothing. Re-setting passes the width less 1 pt.
- `txReflow(o, style)` breaks all lines at a new width, forced breaks staying.
- **Tabs.** `txMeasure` and `txFurthest` count a tab's gap only when given `hang`, as the editor does. Re-setting
  (`reset/fit.ts`) doesn't pass it.

## Compaction (compact.js)

`compact(container, measure)` → the new height. What lies under a grown thing moves down, keeping its gap, and what
holds them grows; a shorter one pulls up.

- **Containers**: a frame and an option group keep the space under their lowest content. A table's row grows to hold its
  cells, a span's growth to its last row. A figure is rigid.
- **Over and under.** A thing is over another when it starts `ABOVE` higher, ends no more than `ABOVE` below its top,
  and they overlap across or come within `SIDE`. Each goes below all over it, by the gap it had.
- **Shapes stretch.** An upright keeps what is inside it inside; placing repeats (`PASSES`).
- **Joints go with their rule** (`STANDS`).
- **Answer spaces** go with what is above them.
- **The measure**: `height(o)`; `was(o)` (an added thing `[f, f]`); `anchors` (riders to `{to, line, dy}`: a slot, or a
  thing left of its text, placed after the text); `lineTop(t, n)`.
- Values round to 0.01 pt; what did not move is not written.

## Frames and closing spaces (frame.js)

- `walk(objects, ox, oy)` yields every object with its offset.
- `frameHeight(frame, style)`: its `h`, or as far as its lowest object reaches. So a text typed longer stays inside its
  question everywhere.
- `rise(o, style)`: how far an object draws above its `y`. A table's cells count nothing. The converter tops a frame by
  it.
- `frameCuts(frame, style)`: where a frame could be cut, each top no object above reaches past. The builder cuts only
  questions of yours so.
- `closeSpaces(piece)`: spaces inside closed up, bottom first. `drawQuestion` uses it only for answered multiple-choice
  questions; otherwise it slices pieces with `bdSlices` and keeps ruled one-line spaces open (`bdAlwaysSpace`).

## Marking schemes drawn as printed (scheme.js)

Every subject's columns, titles and lines are data, so a new subject needs no renderer code.

**The model** ([../format.md](../format.md#marking-schemes)):

1. **A marking row is a frame of the full printed width**, everything in its region at its printed place, lines and
   shading as data.
2. **Number, labels and max mark are slots**, so a built paper renumbers them. Note numbers and bullets stay text.
3. **The header** is a frame of its own (`ms_head`), drawn once; those repeated on later pages are furniture.
4. **Rows stack** in part order.
5. **Frames line up**: each x = 0 is its region's leftmost upright, and `renderScheme` puts them on one line. `x0`
   reaches left of it.
6. **Merged parts** are one frame, drawn wherever any part shows.

**Drawing** (`renderScheme(q, opts)` → an element, or null):

- `schemeRows(q, keep)` gives the frames that print, in part order, a merged part once.
- Each is drawn by `renderPiece` with slots filled, aligned, stacked by drawn height, on white, carrying `data-piece`.
  `opts.header` draws `ms_head`.
- `filled(frame, marks, labels, state, style, parts)` fills slots: the number in the first number slot only, bold, as
  `opts.num` gives it, in its printed `form` (`numberIn`) and weight, face and size (`numberRun`); each label from its
  part or `opts.labels`; the max mark from `marks`, or in a frame with none, each slot its own part's. The comparison
  fills the same way (`schemeFills`).

The older schemes draw as printed too, except outer-margin totals, left out with their column (`scheme_columns`). Their
labels take the house form and their columns widen
([../converter/5_assembly.md](../converter/5_assembly.md#scheme-frames)).

## Scaling

Inside a drawing 1 CSS px is 1 pt. Pages show a question at `z` with a transform (`scaleBox`); `PRINT` (4/3) is the
printed size. Never CSS `zoom`: WebKit draws no zoomed text below 9 px. The one exception is the browser's print
(structure.css), since a transform scales only what is painted and page breaks would fall on the unscaled layout.

## Tests

| Command | What it checks |
|---|---|
| `node tests/run.mjs core` (`tests/core.test.mjs`) | Each word of four printed pieces (options, a figure, a marking scheme's table, justified lines) is within 0.7 pt of where its paper's PDF has it |
| `npm run test:pipeline` | MathJax's tuning and the glyph sheet |

Compaction and re-breaking are tested where they're used: the builder's answer spaces and the editor's texts
([testing.md](testing.md)).
