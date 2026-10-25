# Stage 3 design: formulas

Part of the rewrite's detailed design (`README.md` in this folder). It builds on every stage 1 and 2 design. The
analysis behind it is in appendices b (part B, and C1's eight ideas) and
c. The plan's 4.5 and 14.2 hold the agreed decisions.

## 1. Scope

**Covers** formulas from the page model to the export, for the seven formula courses: N5, Higher and AH Physics; N5,
Higher and AH Chemistry; AH Mathematics. In order:
- **reading:** rule classification, drawn characters, the formula extent, the tree (constructs bottom-up);
- **printing:** LaTeX with each glyph's expected place;
- **settings:** measured, `sy` from the text matrix, `ss2`, the per-document vertical style and equation styles;
- **drawing:** the width fix at the root, in-process MathJax, the formula look;
- **checking:** the maths check, hand answers;
- **AH Mathematics:** originals by replay (built in stage 2).

**Replaces:**

| Python | Lines |
|---|---|
| `maths.py` | 1,724 |
| `tex.py` | 1,095 |
| `mathjax.py` | 136 |
| `spacing.py` | 70 |
| `repair.py` | 33 |
| `maths_model.py` | 330 |
| `look.py`'s formula part | about 180 |
| the maths check of `checks.py` | about 150 |
| `mathcheck.mjs` | 135 |
| `fit_mathjax.py` | 138 |

About 4,000 lines. The estimate is about 2,700 lines of TypeScript, plus `mjtune.js`'s growth.

**The claim order is unchanged.** Formulas are step 5 of `stage2-structure.md` 5.2: after tables, before decorations
and text.

## 2. What the code and the papers showed

- **Every formula is read twice.** `maths.py` finds constructs only to choose glyphs; `tex.py` re-derives the
  structure from the unsnapped page glyphs with a second rule set. About 15 rules exist twice with different
  constants:
  - the integral gap: −0.6 to 0.5 em against under 0.5 em;
  - the tall-bracket threshold: 1.3 against 1.6 em;
  - arrow runs: four builders;
  - narrowest bar first against widest first.

  `tex.latex` runs three times per formula; `formula_run` and `spacing.fit` twice.
- **About 460 float literals** sit in `lines.py`, `maths.py` and `tex.py`. About 50 question-citing rules come down to
  eight ideas (appendix b C1).
- **`sy`.** The text matrix gives each glyph's vertical scale exactly (`hypot(c, d) / hypot(a, b)`; stage 1 stores it
  per glyph).
  - Of 245 live `sy` values, 179 sit on formulas whose matrix is unscaled. The look-driven retry was hiding TeX's
    taller fraction stacking and deeper script drops.
  - Meanwhile 1,708 formulas printed scaled by 5% or more carry none: clusters near 0.9 (930), 1.1 (546), 1.2 (108),
    1.3 (42).
  - Stage 1's census found 93,822 glyphs in vertically scaled matrices, most in the AH and Higher Physics schemes.
- **Programs.** 200 of 256 question papers were made in InDesign with MathType; 200 of 226 schemes in Word. 28
  schemes hold formulas in Word's equation font, 21 of them beside MathType's or the older Equation Editor's in the
  same document.
- **Settings are partly real, partly patch.**
  - **Script shares** take a few values (0.58, 0.63, 0.69-0.73): the editors' presets. The global 0.66 falls between
    them, so nearly every formula overrides it.
  - **`num` 1** is Word's.
  - **`rel` and `bin`** spread continuously: the fit soaks up other differences.
- **Widths** (plan 14.2):
  - 24% of formulas are drawn more than 5% wider than printed, 12% more than 10%, and 9% more than 5% narrower;
  - a lone italic letter matches except where TeX adds italic correction (f 0.15 em, V and T 0.08, I 0.05);
  - longer formulas are a median 0.03 em wider.
- **The serif-digit bug.** `mjtune.js` scales every digit by `num / number`, but only the house face's digits are
  pre-scaled. 2,478 formula jobs draw serif digits 9% too large (AH Mathematics 1,677).
- **MathJax in-process:** about 2.6-2.8 ms a formula (sync `tex2svg` 2.55 ms), start-up 0.2-0.7 s, about 230 MB an
  instance. The corpus is about 13.4k distinct typesets, about 55 CPU-s cold.
- **Outline characters:** 34 "outline character" failures in Python's last run (stage 1's trial, `stage1-pdf.md`
  5.11).
- **Look and comparison** (Python): 1,071 browser formula flags, of which 555 pass the maths check's look. The maths
  check fails 533 formulas on the look, 48 sized differently, 34 outlines, 20 lines unread, 4 that differ, 4 that don't
  compile and 1 placed differently.

## 3. Files

```
pipeline/maths/
  tree.ts        MathNode, Atom, FormulaIR types; tree walkers                                              ~80
  rules.ts       rule classification: each horizontal rule's features once; the decision list               ~220
  drawn.ts       drawn characters: brackets, moduli, slashes, cancels, radical signs (the table + one isolation test) ~300
  axis.ts        each row's maths axis; homes of axis-centred items                                           ~90
  constructs.ts  bottom-up: fences and matrices, radicals, fractions, overlines, big operators, arrows, vectors, accents ~560
  formulas.ts    the extent automaton (seeds, kinds, span, back to the opening bracket); FormulaIR per formula ~300
  latex.ts       print(tree) -> {tex, expect}; the role table; symbols, functions, bold forms; prescripts from atoms ~380
  settings.ts    measure (size, sy, ss, ss2, num, arrow, digits, letters); fitSpacing (rel, bin); formulaRun() ~220
  styles.ts      per document: the vertical style and the equation styles; a formula's style; residual numbers ~200
  mathjax.ts     MathJax in the worker: install once, typeset, the glyph-place walk, memo + store, sized()     ~200
  answers.ts     hand answers: load once, match one-to-one, verify                                          ~80
pipeline/look/formula.ts   the formula look: MathJax's paths filled by mupdf; register; DTW; unexplained ink ~220
pipeline/checks/maths.ts   the maths check: reads the formula runs' verdicts                                        ~100
pipeline/tools/fit-mathjax.ts   the style and advance fit, in-process                                             ~150
site/js/core/mjtune.js     install(MathJax, glyphs) -> {setStyle, settings, typesetOne}; no italic correction;
                           advances; both digit faces alike; ss2; eq styles                                   ~200 (from 133)
site/js/core/maths.js      mathsKey with eq and ss2                                                             ~40 (from 26)
```

## 4. Data

### 4.1 The tree (`maths/tree.ts`)

```ts
export type GlyphRef = number;                       // a page glyph id (synthetic drawn characters included)
export type MathNode =
  | { k: "row"; items: Atom[] }
  | { k: "glyph"; g: GlyphRef }
  | { k: "frac"; bar: number /*drawing*/; num: MathNode; den: MathNode; small?: boolean }           // small: \tfrac
  | { k: "case"; num: MathNode; den: MathNode; slash: GlyphRef | number }                             // ½ set with a slash
  | { k: "sqrt"; sign: number[]; bar?: number; body: MathNode; index?: MathNode }
  | { k: "over"; bar: number; body: MathNode }                                                        // overline
  | { k: "fence"; open: Delim | null; close: Delim | null; body: MathNode; rows?: MathNode[] }        // rows: a pile of working
  | { k: "matrix"; open: Delim | null; close: Delim | null; cells: MathNode[][]; seps: number[] }     // seps: column rules
  | { k: "bigop"; op: GlyphRef; lower?: MathNode; upper?: MathNode; size: number }
  | { k: "arrow"; head: GlyphRef; shaft: (GlyphRef | number)[]; over?: MathNode; under?: MathNode; length: number }
  | { k: "accent" | "vec" | "cancel"; mark: (GlyphRef | number)[]; body: MathNode }
  | { k: "text"; glyphs: GlyphRef[] };                                                                // a word set as text
export interface Atom { base: MathNode | null; sup?: MathNode; sub?: MathNode; presup?: MathNode; presub?: MathNode }
export interface Delim { glyphs: GlyphRef[] | null; drawings: number[]; height: number; char: string }
export interface FormulaIR {
  id: number; side: "paper" | "ms"; page: number; doc: SourceName;
  glyphs: Int32Array; drawings: Int32Array; box: Box; baseline: number; size: number;
  tree: MathNode; tex: string; expect: Expect[];
  how: "rules" | "hand";
  own: FormulaSettings; style: number | null;        // the document's equation style it takes (5.8)
  verdict?: { ok: boolean; why?: string };
}
export interface Expect { c: string; place: string; glyph: GlyphRef; x: number; dy: number; share: number }
```

- A drawn character (a bracket drawn as a path, a slash in strokes) is a synthetic glyph appended to the page's glyph
  table with `raw = −1`. Claiming it claims its drawing (`stage2-structure.md` 4.1).
- **Places** use today's vocabulary:
  - `""`, `sup`, `sub`, `num`, `den`, `rad`, `idx`, `under`, `over`;
  - `row<i>/col<j>` for matrices;
  - joined by `/`.

  One role table (`latex.ts`) serves both the printer and the MathJax walk (`mathjax.ts`).

### 4.2 Settings (`FormulaSettings`)

```ts
export interface FormulaSettings {
  size: number;                 // pt: the formula's full size
  sy?: number;                  // vertical scale from the matrix, kept when |sy − 1| ≥ 0.05
  ss?: number; ss2?: number;    // first- and second-level script shares, where they differ from the style's
  num?: number;                 // numbers' share of the size (1: Word's)
  arrow?: number;               // em: printed arrow length
  rel?: number; bin?: number;   // em: spaces round relations and binary operators (fitted)
  digits?: "serif"; letters?: "sans";
}
```

**In the export**, a formula run is `{tex, size?, eq?, ss?, ss2?, sy?, num?, arrow?, rel?, bin?, digits?, letters?}`:
- `eq` is the index of the document's equation style the formula takes (`style.eq` on the question side, `ms_style.eq`
  on the scheme side);
- every other setting appears only where it still differs from that style beyond its tolerance (5.9).

`maths.js`'s `mathsKey` gains `e<eq>` and `s<ss2>` parts.

### 4.3 Styles (in `style` and `ms_style`)

```json
"style": {"size": 11, "lf": 1.2, "ps": 5.65, "sup": {…}, "sub": {…},
  "maths": {"num1": 0.676, "denom1": 0.686, "sup1": 0.363, "sub1": 0.15, "rule": 0.04},
  "eq": [{"name": "MathType", "ss": 0.63, "ss2": 0.5, "num": 0.917, "rel": 0.23, "bin": 0.15, "digits": null, "letters": null},
         {"name": "Word", "ss": 0.73, "ss2": 0.6, "num": 1, "rel": 0.28, "bin": 0.22, "digits": "serif", "letters": null}]}
```

- **`maths`** is the document's vertical style (plan 14.2, agreed): fraction shifts, script drops, the radical's gap
  and rule thickness, in em. These are MathJax's font parameters for that document's formulas.
- **`eq`** is the document's equation styles: one per editor found in the document, at most `EQ_MAX` (3). A formula
  typed in the editor in that document takes its first style (the editor shows them as a choice; stage 4).
- **Names** are role names ("MathType", "Word", "Equation Editor"): the editors' names are programs, not fonts, so
  they may appear.

### 4.4 The MathJax result (`maths/mathjax.ts`)

```ts
export interface Typeset {      // size-free (em), memoised per (tex, settings, style) and stored by content
  ok: boolean; error?: string; w: number; h: number; d: number;
  glyphs: { c: string[]; x: Float32Array; y: Float32Array; s: Float32Array; place: string[] };
  rules: { x: Float32Array; y: Float32Array; w: Float32Array; h: Float32Array; place: string[] };
  svg: string;                  // at size 1; the site's maths entries scale it
  tree: unknown;                // the LiteDOM node, kept in memory only (for the formula look's paths)
}
export function sized(t: Typeset, size: number, sy = 1): SizedTypeset;   // the one place sy and size apply
```

**The store** is `cache/mathjax.sqlite`:
- **key:** sha256 of (the MathJax stamp, tex, canonical settings, style);
- **value:** canonical JSON of the size-free result without `tree`;
- **the stamp:** `mjtune.js`, `shared/mathjax/*.json`, the MathJax version and `maths/mathjax.ts`.

## 5. Algorithms

The eight ideas of appendix b C1 are the structure of this section. The constants keep their Python values unless
stated.

### 5.1 Rows, scripts and size levels (ideas 1, 2, 8)

- **Rows once (idea 1)** is `stage1-text.md` 5.1. Every `round(y, 1)` row key and `abs(Δy) < 0.5` test of maths.py and
  tex.py becomes a row id comparison.
- **One script relation (idea 2)** is `stage1-text.md` 5.2's `home`/`lv`, extended here:
  - **Level scripts.** Small letters on a letter's own baseline at most `LEVEL_SUB` (0.75) of its size are its
    subscript (`level_subscripts`: "T_kelvin", "R(LDR)").
  - **Constructs count as bases.** A finished construct (a fraction, a bracketed group, a root) is an atom that takes
    scripts. So "(2x + 7)^{1/2}" binds its exponent fraction to the bracket.
  - **Script runs split where a candidate base stands between** (`_between_bases`).
  - It replaces `_raised`, `with_scripts`, `_on_bars`' `scripts`, `_labelled_arrows.scripted`, tex's `_levels`, `_main`
    and `_atoms`, and `_joined.scripts`.
- **Size levels (idea 8).** In a formula, sizes group into full, script and scriptscript by the document's measured
  script share `s` (its text profile's `sup.size`, or the formula style's `ss`):
  - **Full** is nearer, in log ratio, to the largest size than to that size × `s`.
  - Big operators and brackets are left out unless nothing else is there.
  - It replaces `SCRIPT_SIZE` 0.88 (where judging levels), `FULL` 0.85 (both modules), `MAIN` 0.9, `_merge`'s 0.7,
    `FULL_LABEL`, about ten bare 0.8s, and the `sized`/`scaled` exceptions.
  - Done 2026-10-25 for script against base: `rows.ts`' `scriptShare(ss)`, √ss (0.76-0.85 for the papers' measured
    0.58-0.73), in place of `SMALL` 0.8, `FULL` 0.85 and the bare 0.8s and 0.85s in `rows.ts`, `constructs.ts`,
    `formulas.ts` and `drawn.ts`; `scripted()` takes `text/rows`' `SCRIPT_SIZE`, `SUP`, `SUB` and `NEAR`. Kept apart:
    `MAIN` 0.9 (a script of a script, 0.86 of the script in Word's equations), `LEVEL_SUB` 0.75 (a subscript on its
    letter's baseline, with no rise to tell it), `sized()`'s 0.8 (text against what MathType scales), the printer's
    `SMALL_PARTS` 0.85 (a fraction's parts against the formula: Word sets a text fraction's parts at 0.73, larger than
    its scripts' 0.63, so at √ss the 2013 scheme's ¾ printed as \dfrac). Every course measured: only AH Maths 2010
    Q14's column vector B now reads (it was "B" and an empty bracket overlapping its entries).

### 5.2 Rule classification (idea 5, `maths/rules.ts`)

For each horizontal rule chain the region has not claimed (tables took theirs at step 4), compute once:

| Feature | How |
|---|---|
| `solid` | not dashed (M5) |
| `chain` | from rule lines: stepped (STEP 1.5 pt, RISE 0.3 pt, two levels: M6), pieced (pieces whose gaps the text above bridges, up to 1 em: M24), runs on into another rule (`runs_on` 0.5 pt / 1 pt: M14) |
| `head` | an arrowhead at an end: a small filled shape at least twice the rule's thickness tall, within `AT_HEAD` (1.5 pt). Shared with `tables.ts`' `HEAD` (M19) |
| `on` | text sitting on it: glyphs whose baseline lies `UNDER` (0.3 pt to 0.35 em) above it, over its extent (shared with decorations) |
| `above`, `below` | rows over and under it within reach: `NUM`/`DEN` from ink, not font boxes (M13), the nearest above within 1.5 em, below within 1.5 em |
| `sign` | a radical sign's stroke meeting its left end (drawn radicals, 5.3) |
| `length` | in em of the size beside it; `BAR_LENGTH` limits as today |

**The decision list,** first match:
1. **head** at one end → an arrow shaft;
2. **sign** at the left end → a vinculum;
3. rows above and below, a bar no longer than its parts plus `OVERHANG` (0.25 em) each side and the M20 slack, each
   part holding a letter or digit (M18) → a **fraction bar**;
4. a row directly under it within 0.35-0.5 em, with nothing on it → an **overline** (M14's `over_it`);
5. text **on** it, solid → an **underline** (left to step 6's decorations);
6. otherwise a **figure line** (left to figures).

A table of values ruled under its heading is a table, not a fraction: tables claimed it at step 4, by its columns
(revised Higher 2013 Q30).

This replaces `_bars`, `segments`, `stepped`, `_pieced`, `runs_on`, `over_it`, the circled-number exclusion (an
arrowhead now), `runs.underline_rules`' second definition, `checks._unread`'s underline test and `sections._strokes`'
root test.

### 5.3 Drawn characters (idea 6, `maths/drawn.ts`)

**One table** of classes, each with a size and aspect window relative to the median size `m` of the glyphs beside it,
and one isolation test through the page index (nothing printed within its box but itself):

| Class | Window (Python's constants) | Becomes |
|---|---|---|
| bracket ( ) | width ≤ 0.45 m, height ≥ 0.8 m, height ≥ 2 × width, paired (M26) | a glyph "(" or ")" with its ink height |
| modulus \| | a vertical stroke 0.8-3 m tall, paired, isolated, not touching a fraction bar | "\|" |
| slash / | 0.5-2 m tall, up to 1.3 m wide, leaning; within 0.4 m of glyphs; ends 15% inside a glyph's box; bonds over 1.5 m excluded (M28) | "/" (a case fraction when it stands between two digits stacked: 5.4) |
| cancel | a stroke through one glyph's middle, at most `CANCEL_LONG` (2 em), within `CANCEL_OFF` (0.2 em) of its centre (M31) | a `cancel` mark on that glyph |
| radical sign | up to 4 strokes chained within 0.8 pt, ending in a vinculum at least 3 pt long, at most `SURD_WIDE` (1 em) wide (M2, M29) | a √ glyph (the vinculum is the rule's) |
| outline glyph | stage 1's outline characters (`glyphs.outline ≥ 0`) | already glyphs: nothing to do here |

Each synthetic glyph claims its drawings together. Python's `drawn` copies, `_drawn_n` numbering and `segs`
bookkeeping go (appendix b B4).

### 5.4 The maths axis (idea 3, `maths/axis.ts`)

- **Each row's axis** is `axis = baseline − AXIS × size`. `AXIS` is measured per document: the median height of
  fraction bars above the baseline of the text beside them, in em (Python's own measurements: 0.22-0.31 em). The
  default is 0.25.
- **Homes.** An axis-centred item (fraction bar, bracket, big operator, tall delimiter, matrix) belongs to the row
  whose axis is nearest its own centre, within `AXIS_TOL` (0.3 em of the row's size, scaled by the item's size for a
  big one).
- **One rule** covers a 1.2× bracket and a 1.5 em ∫. It replaces `_construct_glyphs`' window (−0.1/+0.7, nearest to
  0.3 em), `OWN_ROW`, `_loose_brackets`' `BRACKET_DRIFT`, `_loose_operators`' `DROP`, and tex's "baseline 0.3 em under
  the bar" and `RAISED`/`LOWERED`.
- **The two line normalisations** of `stage1-text.md` 5.3 (loose brackets, loose operators) are switched off for
  formula courses once this lands: one change, one diff.

### 5.5 Constructs, bottom-up (ideas 4, 7; `maths/constructs.ts`)

**One pass per region,** narrowest first. Each finished construct becomes an atom (a pseudo-glyph with a box, a
baseline and an axis) for the levels above it:
1. **Tall delimiters:**
   - stacks of bracket pieces (⎛⎜⎝, ⌠⎮⌡: one piece table, `stacks` and `_tall_integrals` merged: gap −0.6 to 0.5 em);
   - scaled bracket glyphs (`sy` ≥ 1.3, or ink 1.3 em or more: stage 1's ink boxes);
   - drawn brackets (5.3).

   Each is one delimiter with its height.
2. **Fences and matrices.** A pair of delimiters within 0.3 em of the same rows becomes:
   - a **matrix** when the inside holds two or more rows (by baseline) with columns by gaps (`MATRIX_ROW` 0.5,
     `COLUMN_GAP` 0.45), sized by its letters, column rules at least half its height as separators;
   - else a **fence**. A fence of several rows is a pile of working (`rows`): MathType's piles, 5 AH Physics formulas
     by hand today.

   A bar between rows that no item holds means no matrix (an invariant).
3. **Radicals:** a √ (printed, or drawn: 5.3) with its vinculum. The body is what lies under the vinculum; an index is
   a script-size glyph at the sign's upper left.
4. **Fractions and overlines,** from 5.2's bars:
   - **parts:** the numerator is the rows above whose ink ends above the bar; the denominator the rows below whose ink
     starts below it (M13, ink boxes);
   - **reach:** a part's further rows join while they are scripts of joined glyphs, or a bar lies between them and the
     own row (M21: `LINKED`'s distance clause goes);
   - **marks:** "(½)" in brackets is never a part (M22: one mark-token recogniser, `index/marks.ts`);
   - a root under a bar is the denominator; same-width bars stacked are one decision with limits (M30);
   - **small:** a fraction whose parts are at script level is `small` (`\tfrac`). `TFRAC` is derived: (script +
     script²)/2 of the style's script share.
5. **Big operators.** ∫∑∏∮ at least `BIG` (1.2) × the row size, with limits:
   - over and under within `LIMIT_REACH` (0.3 em), centred within 0.1 em (M9);
   - limits standing apart, after a closing bracket, are that bracket's scripts (an evaluation's limits).
6. **Arrows** (one arrow-run builder, idea 7). A head (→←↔⇌…) with its shaft extenders (⎯, the shaft rules of 5.2) is
   one arrow with its length; labels over and under are the nearest rows within `ARROW_LABEL` (1.5 em), never another
   formula's scripts (M7, M8). `ARROW_KEEP` (0.05 em): an arrow printed this much longer or shorter keeps its length.
7. **Vectors and accents.** An arrow over two or three italic maths-face letters within 1.2 em is a vector (M10): a
   maths face by its family, Times too on an old scheme where it is the text's face (Python's test; by the document's
   role the old AH Maths schemes' PQ→ was read as `\xrightarrow` with PQ under it and the "hod" of "Method" over it,
   2012 Q5, 2008 Q14's AC→ too). An extender "⎯" alone (no arrowhead or extender beside it), as wide as the one letter
   under it, is its bar, `\bar` (2012 Q3's w̄, an empty prescript before).
   MathType's accents fold into their base (`accents`).

**Anchors by cost (idea 4).** Where a satellite (a row, a script run, a limit run, a label, an accent) could attach to
several anchors (base atoms, bars, big operators, arrows, tall-bracket pairs):
- each anchor kind defines its admissible regions in em of its size (above, below, after, before, inside);
- the satellite takes the admissible anchor with the smallest normalised distance, ties broken by `TIE` (0.1 em);
- this replaces `LINKED`, `_first_line`, `hangs`, `TEXT_APART`, `scripted` and `stacked`.

**Grow (idea 7).** `core/spatial.ts`'s `grow` and `UnionFind` replace the ten hand-written loops.

### 5.6 The extent (`maths/formulas.ts`)

The automaton of `maths._kinds` and `_span` (seeds, maths, between, none) is kept, with character-class bits:
- **Seeds:** maths-only faces, operators between letters, constructs, scripts, italic single letters in a maths face.
- **The span** grows over maths and between kinds and stops at text. Words of three or more letters in the text face
  end it (`maths.FORMULA`, with `\p{L}` for Python's `\w`).
- **New:** the extent reaches back to the bracket a span closes ("(2x + 7)^{1/2}" is one formula: AH Mathematics 2022
  Q4), and gives back a bracket opened before the seed that it does not close (M33).
- **Not maths:**
  - quotation marks (M4);
  - bold digits and brackets (M27);
  - courses' text-set chemistry equations, which stay text runs (the user: "chemistry equations as text"). That is the
    chemistry courses' `course.json` flag, as today.

Each formula becomes a `FormulaIR` with its glyphs, drawings, box, baseline and size (the full size of 5.1). Hand
answers that say "not a formula" (`answers.ts`) are consulted here.

### 5.7 LaTeX (`maths/latex.ts`)

`print(tree, page): {tex, expect}` is a pure walk:
- **Glyphs:**
  - characters map through `SYMBOL_TEX`;
  - function names run together ("lnsin", one table with maths' `FUNCTIONS`);
  - bold → `\mathbf`/`\boldsymbol`, with bold forms by code-point arithmetic;
  - `"` → `\text{"}`;
  - harpoons.
- **Spaces:** a typed space wider than `SPACE` (0.22 em; one constant, where Python used 0.22 and 0.25) becomes `\ `.
  A leading sign keeps its printed gap (`\,`).
- **Nodes:**
  - `frac` → `\dfrac` or `\tfrac`;
  - `case` → `{}^{1}/_{2}` as written. No `\prescript` rewrite: the 11 rewritten case fractions are fixed;
  - `sqrt` → `\sqrt[idx]{…}`;
  - `over` → `\overline`;
  - `fence` → `\left( … \right)` or a sized pair, from the measured height against the derived `DRAWN` heights (read
    from the tuned MathJax at start-up, not hard-coded);
  - a pile → `\begin{gathered}` rows inside the fence;
  - `matrix` → `\begin{pmatrix}`… with `|` separators;
  - `bigop` → `\int_{…}^{…}` in the style whose drawn height is nearest its printed one (by ratio): `\textstyle`
    (∫ 1.19 em, ∑ 0.95, measured), `\displaystyle` (glyphs.json's: ∫ 1.526, ∑ 1.26) or a size switch on it (2026-10-25:
    always `\displaystyle`, an old scheme's em-high ∫ beside its limits was drawn half again as tall, its upper limit
    into the line above: 2011 Q11, 2012 Q8). A formula whose only full-size glyph is a big operator is set at the text's
    size it implies, its size over 1.5 (2007 Q4's 18 pt ∫ over its own text: at 18 pt its limits ran into the next
    text). A big operator with its limits stands at its operand's level, as its glyph does: never a prescript of what
    it integrates (2012 Q8's small ∫, printed a little raised, was `\prescript{∫…}{}{\sqrt{…}}`);
  - `arrow` → `\xrightarrow[under]{over}` or a lengthened arrow;
  - `vec`, `accent`, `cancel` → `\vec`, `\hat`…, `\cancel`;
  - atoms with prescripts → `\prescript{sup}{sub}{base}`, from the atom (nuclides).
- **Expect.** Every glyph emitted adds `{c, place, glyph, x, dy, share}`, its place being the node path through the
  role table, so the check pairs by place without parsing the LaTeX.
- **One run.** `print` runs once per formula, memoised in the question context; the maths check and the export share
  it.

### 5.8 Styles per document (`maths/styles.ts`)

Computed once per document from its pages, in the document's measures record (`stage1-text.md` 4.4, its `maths`
field). It needs no question: it reads page-level structure only (lines with their scripts, rule chains with the rows
above and below them, faces), so no claim order runs first and nothing is circular.

1. **The editor of each formula-like line** (a line with a glyph in a maths face), by its faces:
   - Word's equation font → Word;
   - the maths-extra face or MathType's anonymous fonts present, or a MathType font run → MathType;
   - serif with the symbol face and none of those → Equation Editor.

   A formula's faces come from its glyphs' font families (stage 1).
2. **Measured per line:** script shares (scripts' size over their base's, by `lv`), the number share, digit and
   letter faces. Fractions are measured where 5.2's features find a bar with rows above and below on the page.
3. **Clustering.** Per document and editor, the measured `ss` values cluster at the presets (0.58, 0.63, 0.69-0.73,
   within 0.02).
   - Each editor's style takes its cluster medians for `ss`, `ss2` and `num`, its faces, and its `rel`/`bin` medians
     (fitted on its formulas).
   - At most `EQ_MAX` (3) styles a document; a cluster of under 3 formulas joins the nearest.
4. **The vertical style** (`maths`), per document, from formulas with fractions and scripts:
   - numerator and denominator shifts: printed baselines of parts against the bar, in em;
   - script drops: script baselines against their bases;
   - the radical's gap over its radicand's ink;
   - the rule thickness.

   These are medians over the document, used only where at least 5 measurements exist; otherwise `style.json`'s
   values. They settle the Word-equation schemes' stacking and the old AH Mathematics schemes' tight radicals.
5. **A formula's style** is the style of its editor in its document, decided when the formula is read (5.9) from its
   own glyphs' faces.

### 5.9 Settings (`maths/settings.ts`): one function, memoised

`formulaRun(f: FormulaIR, ctx): FormulaRun`, once per formula per question:
1. **Choose the LaTeX:** a hand answer (exact key, else one-to-one IoU of at least 0.5 on the same document and page),
   else the rules' reading (5.7). No model answer is ever used (5.13).
2. **Measure:**
   - `size`: the formula's full size;
   - `sy`: the median of the formula's glyphs' `sy` (stage 1), kept when |sy − 1| ≥ 0.05;
   - `ss`, `ss2`: first- and second-level script shares, from glyphs by their tree places;
   - `num`: numbers' size share, measured for **both** digit faces, the bug fixed with 5.11;
   - `arrow`: printed length in em;
   - `digits` and `letters`: from the glyphs' faces; MathType's unnamed fonts (family `mathtype`, `other`) by their
     look against installed Times New Roman and Trebuchet MS (the user, 2026-10-23: the run may open installed copies,
     each checked at start-up by `core/fonts.ts`), once per (document, font).
3. **Typeset at the style** (`mathjax.typeset`) with the measured settings, `rel` and `bin` at the style's.
4. **Fit `rel` and `bin`** by ridge least squares on the printed against typeset x drift of glyphs after each
   relation or binary operator on the baseline (`spacing.fit`: `KEEP` 0.03, `MOST` 0.6, `RIDGE` 1.0), paired by place.
5. **Residuals.** Keep a setting on the formula only where it differs from its style's by more than its tolerance:
   - `ss`: 0.02;
   - `num`: 0.03;
   - `rel` and `bin`: `KEEP` (0.03);
   - `arrow`: `ARROW_KEEP`;
   - faces: any difference;
   - `sy`: always (it is the print's own).

   The plan expects a few percent of formulas to carry numbers.
6. **The final typeset** with the residual settings and the style, cached. The run is
   `{tex, expect, own, style, typeset, sized}`.

`repair.py`, its store, the look-driven `sy` retry and the "maths stage before export" dependency go.

### 5.10 MathJax in the worker (`maths/mathjax.ts`, `site/js/core/mjtune.js`)

- **`install(MathJax, glyphs)`** runs once per worker and returns `{setStyle, settings, typesetOne}`. Hooks read the
  current style at call time, so a style can be set without reinstalling. This makes in-process fitting possible.
- **Start-up:** MathJax 4.1.3 with the Termes font, `mathtools` and `cancel`, via `mathjax/node-main.mjs` and the
  LiteDOM adaptor. The Termes font's dynamic ranges are preloaded, so the synchronous `tex2svg` never needs a load.
- **`typesetOne(tex, own)`:**
  - `settings(own)`, then `tex2svg`;
  - error detection (`data-mjx-error`, `merror`);
  - w, h and d from the viewBox;
  - `sy` with `preserveAspectRatio="none"`;
  - `strokedRules`.

  It replaces `mathcheck.mjs:105-127` and `edmaths.js:31-46`, which differ today.
- **The walk** (glyph places), converter-only, runs on the LiteDOM tree right after typesetting, with no serialisation:
  `ROLE` as today, `msqrt` → `rad`, `msubsup` by height, `mtable`/`mtr` → `row`/`col`, `mmultiscripts` → sup/sub.
- **Memo:** in memory per worker by (tex, settings, style), then the SQLite store (4.4).

**The width fix at the root** (plan 14.2, agreed), in `mjtune.js`:
- **No italic correction** where MathType adds none. The tuned italic letters' `ic` is set to 0, so f, V, T and I
  stop gaining 0.15, 0.08 and 0.05 em.
- **Advances corrected from the print.** `tools/fit-mathjax.ts` pairs every printed glyph with MathJax's (by place,
  over every formula of the seven courses) and measures each character's printed advance against MathJax's: the next
  glyph's x minus this one's, adjacent at one level, in em.
  - Per (character, face), the median difference with at least 20 pairs, beyond 0.01 em, goes into
    `shared/mathjax/advances.json` (em). It is a file of its own: `glyphs.json` is regenerated by
    `mathjax_glyphs.py`, which would drop it.
  - `install` applies it to the variants' widths.
  - At least 90% of formulas within 5% of their printed width. This is a floor, not the aim: the aim is every
    formula as wide as printed, the drawing refined until it is (the user, 2026-10-23).
- **Both digit faces** are scaled alike (`num / number` applied only to pre-scaled faces, or every face pre-scaled).
  `mathjax_glyphs.py` stays Python (fontTools) and writes both. This is the serif-digit bug fix.
- **`ss2`:** the second-level script multiplier (MathJax's `scriptscriptminsize` and `scriptsizemultiplier` at level 2)
  is set from `own.ss2`.
- **Equation styles:** `setStyle(style.maths)` sets the vertical font parameters (`num1`, `denom1`, `sup1`, `sub1`)
  and the radical's (`surd`) before typesetting that document's formulas.

### 5.11 The formula look (`look/formula.ts`)

`look(f: FormulaRun, planes): {ok, why?, measured}`:
1. **The printed ink:** the formula plane (`stage2-output.md` 4.4), replayed from the formula's own glyphs and
   drawings only, so neighbours' ink is never in the crop.
2. **The drawn ink.** MathJax's LiteDOM tree is walked and each `path` (with its transforms) is filled into a mupdf
   `Path` drawn by a draw device onto a grey pixmap at `SCALE`, `sy` included. That puts both sides on one rasteriser.
   mupdf.js has no SVG input; this replaces `look.svg_ink`'s regex flattening.
3. **Register** both on common baseline rows (`_register`).
4. **DTW** over bit-packed columns: popcount costs, `Float32Array` D, ties in numpy's argmin order (diagonal, up,
   left). About 0.3 ms a formula.
5. **Unexplained ink** near (`TOL_Y` × `TOL_X`, `TOL_X` 0.03 em, scale-free) and far (`FAR` 0.15 em) of matched
   columns.
6. **Judge:** blobs of `BLOB` (0.025 em²) or more fail; a height ratio beyond `SIZE` fails ("sized differently").

This is the one formula look (agreed). The comparison's browser check only confirms the browser drew this same SVG
(`stage2-output.md` 5.7).

### 5.12 The maths check (`checks/maths.ts`)

It reads each formula run; it never typesets or looks itself, and writes nothing back. A formula fails when:
- it does not compile;
- its printed glyphs are left out of the LaTeX (`expect` against the page glyphs);
- a rule inside its box was left unclaimed (`_unread`, now a claims lookup);
- its places differ (`by_place` with `PLACE_TOL` 0.5 em, re-measured against `close_sup`), or its sizes (`SIZE_TOL`
  1.3, `SIZED_APART`, `SCRIPT_SIGNS`);
- the look fails;
- maths was left as text (a reason lookup).

**Failing formulas** are also written to `pipeline/maths_failing.json` (key, doc, page, box, tex, why, characters,
size, own), for the rules' work. No model is asked (5.13).

### 5.13 Hand answers (`maths/answers.ts`)

**No model runs** (the user, 2026-10-23): the new conversion reads every formula by its rules, with hand answers for
what the rules cannot read. `courses/<c>/maths_model.json`, the old fallback's 686 paid answers, is set aside: kept
untouched in the repository, never read by the run and never added to. It may serve validation only (8: the rules'
reading against the answers that passed). Python's `maths_model.py`, its asker and `batches.py`'s formula part are not
ported.

- `courses/<c>/maths_hand.json` is read once per course and indexed by (doc, page). It is not rewritten.
- **Matching:** exact key (`<doc>:<page>:<x0>,<y0>,<x1>,<y1>`, today's rounding), else greedy one-to-one by IoU of at
  least `MATCH` (0.5) per page. Today two overlapping formulas can both take one answer.
- **`verify`:** an answer is used only when it compiles, its characters match the printed ones as a multiset
  (containment for outline formulas) and the look passes with its settings.

## 6. Interfaces

- **Reads:**
  - the page model (`sy`, ink boxes, faces, outline glyphs);
  - rows and scripts (`stage1-text.md`), claims and rule chains (stage 2);
  - the document measures, adding `maths` styles;
  - `shared/mathjax/*.json`, the answers files.
- **Provides:**
  - formula claims (step 5 of the claim order), formula runs (`ph`) in sections;
  - the export's `maths` entries (svg, w, h, d per key) and `style.eq`/`style.maths`;
  - the maths check's report;
  - the formula look for the comparison.

## 7. Tests (`pipeline/test/maths/`)

| Test | What it asserts |
|---|---|
| `rules.test.ts` | The decision list on synthetic rules: a shaft with a head; a vinculum; a fraction bar; an overline; a stepped underline (left to decorations). |
| `drawn.test.ts` | Each drawn class on a synthetic drawing; isolation. |
| `constructs.test.ts` | Python's synthetic LaTeX cases (`test_text.py`), ported: fractions (a root as denominator), limits standing apart after a bracket, a matrix with a separator, a pile in one bracket, an exponent fraction after a bracketed group, a case fraction, nuclide prescripts. |
| `latex.test.ts` | Printing each node; `expect` places by role; `\prescript` only from atoms. |
| `settings.test.ts` | `sy` kept from 5%; residuals against a style; the spacing fit on a synthetic drift. |
| `mathjax.test.ts` | Install once, `setStyle` twice, typeset identical to a fresh install; italic correction zero for f; both digit faces equal for `num` 1; `ss2` changes level-2 scripts only. |
| `look.test.ts` | DTW against a reference implementation on random bit columns; a missing glyph fails; a 1 px shift passes. |

## 8. Validation

- **Formula by formula** against Python's (py-final work keys `_ph` and `_src`: doc, page, box, tex), matched by IoU
  ≥ 0.5 on (doc, page):
  - same LaTeX up to canonical form;
  - changed LaTeX, listed by class: tree construct, extent, case fraction, prescript, sized bracket;
  - new and lost formulas.
- **The set-aside model answers** (`maths_model.json`, those that passed): the rules' reading against each, as a
  further oracle; a difference is a case for the rules, never an answer to take.
- **The maths check's counts** against `formula-quality-status` (memory) and Python's last run: failures by reason.
- **Widths:** each formula's typeset width against its printed width; the share within 5% (at least 90%, aiming at
  all), before and
  after the advance fit.
- **Settings:** the share of formulas carrying per-formula numbers (expected: a few percent); `sy` on the 1,708 scaled
  formulas.
- **Contact sheets** of every changed formula: printed over drawn.
- **The rule census** over the seven courses: rules firing for three formulas or fewer listed.
- **Then** `regress diff py-final` and the comparison for each course.

## 9. Tasks

The order follows the plan: N5 Physics first, then Higher and AH Physics, the Chemistry courses, AH Mathematics.

| # | Task | Files | Depends | Check |
|---|---|---|---|---|
| 8.1 | `mjtune.js` install split, `typesetOne`, both digit faces, no italic correction, `ss2`; the editor uses it | `site/js/core/mjtune.js`, `maths.js`, `edmaths.js` | — | `mathjax.test.ts`; `npm run test:editor`. |
| 8.2 | MathJax in the worker, the walk, memo and store | `maths/mathjax.ts` | 8.1, 4.3 | 2,000 corpus formulas typeset with the same w, h, d as `mathcheck.mjs` (bugs aside); time per formula recorded. |
| 8.3 | The tree types, rule classification, drawn characters | `maths/tree.ts`, `rules.ts`, `drawn.ts` | 5.6 | tests; on N5 Physics, bars, vincula, shafts and underlines against Python's classification. |
| 8.4 | Axis, constructs | `maths/axis.ts`, `constructs.ts` | 8.3 | `constructs.test.ts`. |
| 8.5 | Extent and formula records; claims at step 5 | `maths/formulas.ts`, `structure/region.ts` | 8.4 | N5 Physics: formulas matched to Python's by IoU, new and lost listed. |
| 8.6 | LaTeX | `maths/latex.ts` | 8.5 | `latex.test.ts`; N5 Physics LaTeX diffs by class. |
| 8.7 | Settings, the formula run, answers | `maths/settings.ts`, `answers.ts` | 8.2, 8.6 | `settings.test.ts`; hand answers matched one-to-one on AH Physics. |
| 8.8 | The formula look and the maths check | `look/formula.ts`, `checks/maths.ts` | 8.7, 7.3, 7.5 | `look.test.ts`; maths check counts on N5 Physics against Python's. |
| 8.9 | Styles per document | `maths/styles.ts` | 8.7 | Each document's styles printed; residual share measured. |
| 8.10 | The advance fit and the width target | `tools/fit-mathjax.ts`, `shared/mathjax/advances.json` | 8.8 | The width share within 5% before and after; the look's counts not worse. |
| 8.11 | Physics courses end to end | — | 8.10 | `regress diff` classes accepted; the comparison run. |
| 8.12 | Chemistry courses (text-set equations stay text) | — | 8.11 | As 8.11. |
| 8.13 | AH Mathematics: formulas, originals, outline characters | `pdf/outlines.ts` | 8.12, 7.2, 1.11 | As 8.11; originals by replay for every frame. Outline characters (stage1-pdf 5.11) retried against installed Times New Roman, Symbol and MT Extra (the user, 2026-10-23), judged on the 34 formulas and AH Mathematics 2018-2019. |

## 10. Risks

- **The largest change in the rewrite.** Readings change wherever Python's two rule sets disagreed. The maths check,
  the look, the census and contact sheets read every change by class. Hand answers stay matched by IoU.
- **The advance fit** could worsen some formulas while improving most. The fit's acceptance is the share within 5% and
  the look's counts, both measured before committing the table.
- **Equation styles** need enough formulas per document. Small documents fall back to the course's styles for the
  same editor, then to `style.json`.
- **Memory:** MathJax adds about 230 MB a worker. The pool's size was measured with MathJax loaded (task 4.3).

## 11. Changes to the architecture

`maths/` gains `axis.ts` and `styles.ts`, and `FormulaIR` gains `doc`, `side` and `how`. The export's formula runs
gain `eq` and `ss2`; `style` gains `maths` and `eq`.

## 12. Found while building

**8.1-8.2, MathJax** (2026-10-23):
- **Undefined commands passed as typeset.** MathJax 4 loads `noundefined` by default, which draws an unknown command
  as red text, not an error; Python's check looked for `merror` only, so `\foo` counted as compiled (no formula of
  the corpus has one). `mjtune.js`'s one configuration (`mathjaxConfig`, the converter's and the editor's) drops
  `noundefined`, `autoload` and `require` and loads `boldsymbol` up front, which `\boldsymbol` (190 formulas) had
  autoloaded: a synchronous typeset never waits for an extension. The error is TeX's message.
- **A root's radicand under an index had no place.** The walk gave `mroot`'s children roles by position (the surd
  "rad", the index "idx") and the radicand, in an unnamed group, none. Everything under a radical is now "rad" but its
  index.
- **Scripts sit `extra_ic` (0.033 em) after any base.** It is MathJax's gap, not italic correction, so it stays; the
  advance fit (8.10) measures what is left.
- **The store is left out** until a measurement shows it pays: in-process, a typeset costs 1.4 ms (the corpus's 18,933
  formula runs in 26 s on one core), memoised per worker.
- **The check.** Every formula run of Python's final export (18,933, seven courses) typeset in-process with Python's
  settings: with the two fixes switched off, every width, height and depth equal to Python's (0.005 pt); with them,
  7,446 narrower by their letters' italic correction alone, and the 5,094 with serif digits drawn at the digits'
  share (`num` 1 sets them full size; Python's own settings were tuned with the bug, and 8.7 measures them again).
  Two `\overrightarrow{AC}` with an arrow length change height (0.26 em): over a base narrower than the arrow, the
  lengthened arrow glyph is drawn instead of a stretched one. The reading makes these vectors (5.5), so they are
  judged there.

**The font rule revised** (the user, 2026-10-23): the run may open installed copies of the original fonts to compare
against. `core/fonts.ts` checks the ones it needs at start-up (`shared/vocabulary.json` `references`: Times New Roman
in four styles, Symbol, Trebuchet MS regular and italic, MT Extra, each with its hash) for every formula course's run,
stopping with an error that names what is missing or another version. They serve MathType's unnamed faces (5.9) and
outline characters (8.13), in place of outline-key votes and the traced fonts.

**8.3-8.6, the reader and the LaTeX** (2026-10-24). Checked formula by formula against Python's final readings
(`_src`, `_ph`), matched by box (IoU 0.5), then by containment: a reading that takes in Python's and more is *wider*,
judged by the faces of what it took in (a maths face: an equation editor's object read whole; the text's: a fault); one
holding several of Python's is *joined*. Every formula's glyphs are checked against what the LaTeX places (`expect`):
a glyph the printer drops is a fault whatever the other side says. Accepted classes: tall brackets as `\left…\right`,
case fractions, Ω's code point, piles as `gathered` for `pmatrix`. Seven courses' last counts:

| Course | Same | Accepted | Wider (maths faces) | Joined | Differs | Lost | New |
|---|---|---|---|---|---|---|---|
| N5 Physics | 1,298 | 13 | 73 | 1 | 1 (+8 Python's model/hand) | 1 | 5 |
| Higher Physics | 3,980 | 42 | 111 | 24 | 22 (+28) | 10 | 18 |
| AH Physics | 3,338 | 94 | 250 | 36 | 62 (+45) | 14 | 23 |
| N5 Chemistry | 205 | 9 | 5 | 3 | 3 | 4 | 3 |
| Higher Chemistry | 505 | 0 | 14 | 9 | 2 | 7 | 2 |
| AH Chemistry | 554 | 3 | 13 | 6 | 3 | 17 | 7 |

Every difference listed was read; what is left is better than Python's, an accepted class, or named here.

- **Wider is mostly right.** MathType objects read whole where Python cut them at their sans digits ("9·8 =
  (v − 0)/0·40", "67 = v̄ × 31") or before a sized bracket ("0·40 + (6·25/0·25) × t"). MathType's number style is a
  sans face, or the house face at the numbers' share (AH 2016 Q3's "2 × (−1·4 × 10⁻⁴) × s", digits 11 pt beside 12 pt
  letters), so a construct reaches back over a MathType sign, never the text face's "=" (Word's schemes).
- **Fixed against Python:** primes on a line of their own (`l′ = l√…`, Python read `l = l√…`); subscripts the page set
  on another column's row ("E₂ − E₁ = hf"); Word's en dash as a minus ("V₂ – V₁"); stacked prescripts (¹₀n, ⁰₋₁e⁻, the
  lower one deeper under the upper); a big operator alone on a line joined to its row ("∫ dv/dt"), never the
  formula's size or baseline; integral limits wider than their sign ("20·0" over ∫); a small bracket pair as a
  script ("t₍½₎"); a denominator pushed down by tall brackets, found by the gap under the bar, its exponent's row with
  it ("2(R² + x²)^{3/2}"); a fraction inside a numerator by its ink, not its glyph boxes; two fractions side by side;
  marks in stretched brackets kept as text; piles printed in their printed alignment (a choice of words centred,
  working left); a lone "}" closing.
- **No fraction:** text underlined in a scheme's cell (a rule cutting the line's descenders, or spanning its line
  exactly with the next flush left and short, unless a row beside the bar stands at its axis: Word's "d = 0·945/1·38"),
  a ruled table (a column gap of 1.5 em in a part), Word's underlined fraction in a line set in its numerator's row
  ("R_f/R_i"). Python read 30-odd tables and underlined lines as fractions.
- **Elsewhere:** a scheme's marks reader took a denominator's "2" and a numerator's "× 1" for marks (old Higher
  Chemistry 2013 Q3 and Q16: a number with × or ÷ set against it is no mark); a band's bar inside a content line is the
  content's only when it is a short bar (a table's column rules down a header band stay the band's). Three index files
  change, each to the paper's own marks or a header band that had collapsed to a bar.
- **Left:** fractions drawn as outlines (N5 Chemistry 2019 Q10, 8.13); a formula whose first letter MathType set 0.28 em
  above the rest (old AH 2011 scheme Q6's "f_obs = f_s(…)"); a tall brace alone (`\Biggr\}` is far shorter than the
  printed 75 pt pile: the look, 8.8); a rotated diagram label.

**8.7-8.8, settings, the look and the maths check** (2026-10-24):
- **Settings where the formula is read.** `maths/settings.ts` measures a formula's own settings from its glyphs by
  their places (expect): its numbers' share, its scripts' shares, its digits' and letters' faces, its vertical scale;
  then its spacing is fitted (spacing.py's ridge fit) on MathJax's first typeset. `structure/region.ts` settles them
  on the run as it is made (`maths/run.ts` `settle`), so every copy of the run carries them; without MathJax (a tool)
  the run stays as read.
- **The layout measures formulas as MathJax draws them.** The site's maths cache (`site/js/core/maths.js`) takes a miss
  handler; the converter's typesets a formula the first time the layout asks, at whatever size the text is set (a
  re-set document's too), and the cache is emptied each question. The export's `maths` is built from the final runs,
  each at its text's size: every formula run has its entry (checked over N5 Physics: 0 of 61 missing in the questions
  tried, where entries made ahead at the style's sizes had missed 59). `_ph` stays in the export: the site's
  placeholder for a formula that does not compile.
- **The maths check** (`checks/maths.ts`, the `maths` stage) names, per formula: `maths-compile`; `maths-structure`
  (`maths/places.ts`: a place's characters differ); `maths-place` (drawn over 5% wider or narrower, a glyph over
  0.25 em along or 0.1 em up or down from where printed, or 15% larger or smaller); `maths-look` (`look/formula.ts`:
  ink of one side the other cannot explain within 0.15 em, 0.025 em² in one place; within the tight tolerance, 0.02
  em²; drawn 1.3 times taller or shorter). The look draws MathJax's own paths (with the nested viewports of stretched
  brackets, clipped) through mupdf, and the printed formula by replay of its own glyphs and drawings. The column
  alignment lets a glyph's neighbours explain it from afar ("a + c" for "a + b + c" left only the b's ascender), so a
  missing glyph is the places' to name; the look judges shape, place and size.
- **What the check finds first** (neo, the whole courses): N5 Physics 45 questions of 429 failing (81 formulas by
  place, 7 by look), Higher Physics 180 of 724 (356 by place, 44 by look, 1 by structure). Most are spacing and the
  vertical metrics: MathType's numbers set 0.45 em apart where Trebuchet's advance is 0.52 (N5 2020 scheme Q7),
  denominators set lower and subscripts dropped further than the style's (N5 2024 Q10's p₁/T₁ = p₂/T₂), the choice
  piles' rows set apart twice as far as `gathered`'s, prescripts stacked further apart. The styles per document
  (8.9) and the advance fit (8.10) are for these.

**8.9, styles per document** (2026-10-24). One style per document, not per editor: every formula of the document
read from its pages (all but furniture), typeset with the shared style and paired glyph by glyph; each place kind's
median shift (numerators, denominators, first-level sub- and superscripts; 5 at least, beyond 0.01 em) moves the font
parameter that sets it, twice over. Per document the shifts are consistent where the shared style's medians are near
zero: Higher Physics' old schemes set their subscripts 0.11-0.125 em higher (now 0.000), modern schemes their
superscripts 0.03 em lower, papers 0.01-0.06 em higher. Runs carry `eq` (the scheme's 1) so the two documents' styles
never share a maths key; the question's `maths_styles` lists them. Measured over N5, Higher and AH Physics the
flagged formulas hardly change (128 → 124, 510 → 501, 808 → 812): what the maths check flags is mostly along the
line (closing brackets drifting 0.3-0.8 em after MathJax's wider tall brackets and fraction spacing; decimal points
printed 0.1 em further from the digit before them; MathType's numbers set 0.45 em apart where Trebuchet's are 0.52)
and fine shapes (a radical's sign, scripts a pixel or two off), now `maths-fine` apart from `maths-look`. A formula's
limits and a root's index no longer count in its number and script shares (an integral's limits had made a run
`ss` 1, `num` 0.578). Measuring a document takes 2-6 s alone and up to 45 s with every worker of a run measuring the
same one at once (questions timed out on neo), so a style is kept in the course's cache (`maths-styles/<doc>.json`,
stamped by `styles.ts`, MathJax's tables and the PDF), and a convert measures each formula document once, in a `style`
task, before its questions (44 documents in 27 s for N5 Physics on neo's 24 workers).

**8.10, the advance fit and MathType's script rules** (2026-10-24). `tools/fit-mathjax.ts` pairs every glyph of the
seven courses' formulas with MathJax's and writes `shared/mathjax/advances.json`, which `mjtune.js` applies (the
converter, the site's editor and its build read it):
- **Advances** (neighbours in one place, nothing between, no spaced operator; drawn strokes left out, a typed space
  over half an em left out): kept where 20 pairs or more from 3 documents or more have median and both quartiles 0.01
  em or more on one side (a function name's last letter carries the space after it; italic letters MathType corrects
  before a bracket: neither is the glyph's width). Nine characters: "/" −0.18, Δ −0.15, π −0.15 and italic π −0.25, Ω
  −0.10, ∈ −0.07, θ +0.08, ∫ +0.05, "(" +0.03. The house digits and Termes's Latin letters match the print within
  0.01 em.
- **Scripts on a character:** MathType sets a subscript right at its base's advance (MathJax's 0.033 em `extra_ic` gap
  only before a superscript) and a superscript after the base's italic correction, which the letters' advances no
  longer hold (`uncorrected` keeps it aside for this). What is left per base character is fitted too (`sub`, `sup`:
  Greek bases and A, Q, R pull their subscripts in, d, T, y, r push their superscripts out).
- **A tall bracket built of pieces** takes its correction as the space after it (`fence`: content 0.12 em nearer an
  opening one, what follows 0.21 em nearer a closing one), on MathJax's stretched delimiter alone; narrowing its
  pieces instead sets them out of line with its extender, and narrowing its width re-centres the curved pieces only.
- **Found on the way:** MathJax's variants inherit their glyphs from the normal one, so a correction is made on a
  variant's own glyphs only (else twice over); `settings()` swaps the upright letters' tables on each typeset, so the
  corrections go into the swapped tables too; and the glyph table's own overrides (the papers' brackets and pieces)
  come before the corrections, not after. A fit round after each change measures what is left; two rounds settle it.
- **Piles** are printed with their rows as far apart as printed (`\\[x em]` past MathJax's 1.3 em pitch, or the
  rows' ink with 0.3 em between): a choice of words in tall brackets is set 2.4 em apart.
- **Measured** (the maths check's limits over N5, Higher and AH Physics): formulas flagged 124 → 114, 501 → 443,
  812 → 735; formulas over 2 em within 5% of their printed width p95 1.022-1.024, p99 1.041-1.060; drift along the
  line ("along") 46 → 35, 264 → 223, 436 → 346. Of the look's failures, most are now the tight marks alone
  (`maths-fine`: 42, 140, 277 against 10, 75, 207 gross).

**8.11, MathType's layout rules** (2026-10-24). What the maths check still flagged, grouped by where the drift starts
and measured over the three Physics courses, came down to rules MathType sets by and MathJax does not:
- **Decimal points** (2026-10-24; a run's own `dot` before): a point's spacing is set by its character, its face and
  how its program spaces it. MathType sets its operator dot (Symbol's ⋅, `\cdot`) by its ink, a gap from its digits'
  ink (0.218 and 0.217 em at the median of 42 documents, 0.06-0.27 by the document, its spacing preferences: a
  document's own in its style, `ink["⋅"]`); one set tight (`{\cdot}`, typed as text) is a point. A text face's point
  stands on its face's box (Times New Roman's full stop 0.25 em and middle dot 0.333, Trebuchet MS's 0.367 and 0.367,
  Trebuchet 2010's 0.302 and 0.367; Termes's middle dot is 0.25, drawn on Times New Roman's): the printer writes the
  character whose advance the point's printed step to the next digit is nearest (`.`, `.` + U+FE00 Times New Roman's
  among house digits, `.` + U+FE01 Trebuchet MS's, `·`, `·` + U+FE00 on its face's full stop's advance; mjtune draws
  each variant from a private code). The 2019-20 schemes set their Trebuchet MS middle dot by its ink too (its ink
  gaps spreading 0.01 em in a document where its boxes' spread 0.03-0.10: `ink.point`), two schemes condense their
  Times middle dot 0.09 em into its digits (`point`, the document's); Word's Cambria Math dot is a binary operator
  0.218 em either side of its box (`cdot["·"]`). A text point is drawn at its numbers' size. Flagged formulas over
  the seven formula courses: 3,072 with each formula's own `dot` → 3,055. MathType spaces its other operators by
  their ink as well (×, + and = keep their ink gaps within 0.01-0.03 em in a document while their boxes' gaps vary
  0.03-0.10 with the digit beside them).
- **Stretched brackets:** MathType's fence template draws its normal bracket glyph stretched upright (Symbol's "(",
  1.24-1.33 round a line in Higher Physics' 223 pairs) from 0.33-0.35 em under the baseline to 0.78-0.84 over it
  whatever the line holds, and builds brackets of pieces only from 2.2 em (stretched glyphs 0.7-2.5 em tall, median
  1.3; pieces median 2.7). The reader takes a bracket in a maths face printed stretched 5% more than what it stands
  among as a tall bracket (a line printed scaled as a whole is not); MathJax's fences hold at least `strut` and are
  drawn as the normal glyph stretched about the axis up to `stretch` (a vertical scale on the mo's group; the walk
  takes a glyph's size from its scale across). A formula of digits in stretched brackets ("(1)", a mark in a
  MathType object) takes its size from the brackets', its digits then full size. What a stretched bracket holds stands
  0.036 em further from the opening one and 0.072 from the closing one than MathJax sets it, what follows 0.048
  further (`stretch_pad`).
- **Fences spaced as ordinary atoms:** TeX's `\left...\right` is an inner atom with a thin space either side;
  MathType's fence has none (the fit's correction after a closing bracket of pieces had held it: −0.21 → −0.14 em).
- **Fractions:** MathType's bar runs 0.05 em past its parts (TeX's 0.1) and the fraction has more space beside it
  than TeX gives its neighbour: 0.14-0.17 em against an ordinary atom or a unary sign, 0.015-0.03 against a relation,
  0.04-0.06 against a binary operator (1,635 one-fraction formulas); `style.frac`, put in as spaces beside each
  fraction by its neighbour's class (none at a row's ends).
- **The advance fit** takes a correction from 10 pairs in 5 documents too (Termes's italic λ is 0.23 em wider than
  the papers', 19 pairs in 13 documents); λ, ω, ∴, …, ° and more script shifts on Greek and italic letters.
- **The editor** kept neither `ss2` nor `eq` through an edit, and typeset every formula in the shared style: it keeps
  them and typesets with the question's `maths_styles[eq]`.
- **Found on the way** (stage 2's): the line spacing check measured a space before a formula, a Times sign or code
  to the glyph after it (setting "the wavelength, λ." 7.5 pt too wide); a superscript's own space at the text's size
  ("10⁻¹⁹ J"'s word space made a sixth); a label's first line with wide spaces made its paragraph justified, the frame
  as wide as that line and narrower than the next ("1 mm thick / lead window"); a figure's path numbers were rounded
  in quadratic time (a question 34 s on neo); a document's equation style was measured by every worker at once
  (questions timed out): it is kept in the course's cache, measured once a run before the questions.
- **The old schemes' Times body in sqa-serif** (stage2-assembly 5.6's policy, left for the courses that print it): a
  document whose body is Times sets its Times text in sqa-serif where the font has the character (not ⇒ ∴ ∘ ⇌ yet, nor
  the special spaces: a sixth space in a serif run had sent its line's letters 3.5 pt off the model in the browser; a
  character sqa-serif lacks stays in the house face). The comparison now judges these words in their own design: the
  2013 schemes print their =, ×, + heavier than Times New Roman's own (1.5-1.7× the ink; 890 "drawn lighter" in Higher
  Physics), a difference of those prints the site does not draw.
- **Measured** (flagged formulas, N5 / Higher / AH Physics): 114 / 443 / 735 at 8.10 → 123 / 396 / 674 (N5 reads 26
  more formulas: MathType's stretched brackets round marks and units). Left for review, by kind: Word's fractions
  (the numerator typed on the line and underlined, the bar under it, the denominator close: 30 of the old 2007 AH
  scheme's 43 fractions, 7 in three Higher schemes; no MathJax fraction sets so); maths letters printed in Imprint
  (the 2007-08 papers: italic V 0.19 em wider than Termes's, R 0.13, H 0.14; two to five documents each, too few to
  fit); Word-set nuclides (2017 Higher paper Q8: the element in plain Times, its prescripts further off).

**8.13, outline characters retried** (2026-10-24): stage 1's trial (`pdf/outlines.ts`, `tools/outlines.ts`, back from
history) against the installed Times New Roman (four faces), Symbol and MT Extra (their private codes read through the
encodings) as well as the document's glyphs and the project's fonts. Four fixes made it read: the references' bitmap
flipped about its exact top (it sat a row low), cells inked by their area (not one sample), the score the share of
both shapes' ink the other explains within a cell (a pixel's offset or stroke no difference), and the references the
papers' characters only (Latin, Greek, maths signs; a Latin letter before its Greek twin); a shape holding a word split
by its contours ("cot"), a numerator kept apart from its denominator, a script matched at a script's size and a
fraction's letter off the line. AH Mathematics 2019 P1: 26 clusters, 14 read whole, 85 of 112 characters, none wrong
on the contact sheet (before: 0 whole, 6 of 81). The other outline formulas (AH and N5 Chemistry, the three Physics
schemes, AH Mathematics 2018) are not MathType text drawn as outlines: few clusters, none read. Wired in through the
review (the user, 2026-10-24: "the formulas are put in the review with the result from reading the outlines, and I
decide"): `pdf/outlinereads.ts` reads each document's clusters once (cached by its trace's key), the review page's
Outlines tab shows each over its print with a field per shape, and what the user accepts (corrected or as read) goes
to `courses/<course>/outlines.json`; the naming table carries it (in its digest only where there is any) and the page
model appends each accepted character as a glyph on the drawings it was read from (claimed with it), its face by what
it is (a letter MathType's italic, a sign Symbol's, ℝ MT Extra's), its box its ink and 0.05 em either side. A convert
after reads its formula as any other: AH Mathematics 2019 Q10's "x = k, k ∈ ℝ" was "x=k,", is "x=k,\ k∈ℝ" with the
cluster accepted. AH Mathematics: 32 clusters in 4 documents (2019's paper 26, 85 of 112 shapes read).

**8.14, brackets and operators by document** (2026-10-24). The maths check's commonest flag was a closing bracket
along from where printed. Paired glyph by glyph, gap by gap: a closing bracket's inside space grows with its height
in every course (printed less drawn, median, em: 0 under 1.1 em tall, 0.005-0.036 at 1.1-1.5, about 0.04 at 1.5-2,
0.09-0.15 at 2-2.6, 0.16-0.2 taller; AH Mathematics, AH and Higher Physics alike), an opening one's not; the Physics
papers' stretched brackets keep 0.036 em more inside an opening one and 0.072 inside a closing one (`stretch_pad`, 8.11)
and AH Mathematics' less (0.03-0.047 before a closing one); and MathType sets an operator off its gaps' middle, by
document ("=" and "×" 0.02-0.03 em right in the Physics schemes, AH Mathematics 2016's "=" 0.027 left), which each
formula's fit of its operator spaces cannot take (one space either side). Now: a closing bracket's inside space grows
by `close_grow` (0.11 em an em of height past 1.2 em, shared; each document's own from its brackets 0.4 em taller
than that or more); and a document's style measures its brackets' inside spaces (`stretch_pad`'s inner sides, beside
what no fit moves: no operator or relation) and its operators' places (`op_shift`, by character, MIN_PLACES and KEEP
as the other measures; mjtune moves the operator's left space by it and its right space against it, a unary one not).
The question carries both in `maths_styles`. Flagged formulas: Higher Physics 383 → 359, AH Physics 649 → 633, AH
Mathematics 1,653 → 1,631. Left: AH Mathematics' "1" set closer to a bracket than other digits (−0.12 em before a
closing one, 90 in half the course; the Physics papers not); a minus after an integral sign spaced as a binary
operator by MathType, unary by TeX (0.15 em); a "+" printed in another face than MathType's, each side 0.05 em short
of its fit.

**8.15, brackets by their ink** (2026-10-24). The formula look's commonest jump (the gap where a formula's drift
steps most) was "f(" (94 in AH Mathematics, printed 0.31 em wider), then "1)" (−0.14), "′(" and the like: MathType
sets a bracket by its ink. In AH Mathematics' 2,500 bracket neighbours the gap from an ordinary's ink to a bracket's
holds at 0.17-0.18 em outside one (letters, digits, primes, another bracket alike) and 0.10-0.11 inside (an italic
letter's box 0.03 nearer), while the box gaps run from −0.04 to 0.3 em with the glyphs' side bearings (f's ink
overhangs its box, "1" stands in a wide one). mjtune's `spaceBrackets` now puts a space beside each bracket and an
ordinary in a row (not a script's) that makes its drawn ink gap the document's (`style.bracket`: open [before,
inside], close [inside, after], by a letter or other neighbour; after a function's name or a big operator, less TeX's
thin space there); an operator or relation keeps its fitted space; a sign just inside an opening bracket is unary. A
bracket's side the ink cannot set (a fraction or script beside it) keeps the stretched bracket's `stretch_pad`. A
document's style measures its gaps (MIN_PLACES and KEEP), and keeps them only where that sets what stands beside its
brackets nearer the print than their boxes do (both typeset, the misses summed): the old AH Mathematics schemes'
brackets stand on their boxes. Flagged formulas: AH Mathematics 1,631 → 1,562, AH Physics 633 → 626, Higher Physics
359 → 359.

**8.16, operators by their ink, with each formula's fit** (2026-10-24). Around MathType's relations and binary
operators the ink gaps hold within 0.01-0.03 em in a document ("=" 0.26-0.28 before, 0.25-0.26 after; "×" and "+"
0.19-0.21 either side) where the box gaps spread 0.03-0.10 with the glyphs beside them. Spaced by their ink alone
(this morning's experiment, again) the formulas came out worse (AH Mathematics 1,562 → 1,720 flagged): each formula's
fit of its operator spaces cancels what else is set wider or narrower than printed, and the flags are drift and
width. Now mjtune's `spaceOperators` sets a spaced operator as an ordinary atom with spaces that make its ink gaps its
document's (`style.op_ink`, by character) plus the formula's fit (its rel or bin less the style's), a side with no ink
to measure (a fraction, a script) its fitted space; a sign TeX takes as unary as it was. A document keeps it where its
formulas, each with its fit, come out nearer the print than on their boxes (each glyph's step from the one before,
summed; drift from the first instead left AH Mathematics 34 formulas worse). Flagged formulas: AH Mathematics 1,562 →
1,543, AH Physics 626 → 602, Higher Physics 359 → 364; the comparison's words and formulas fewer in all three.

**8.17, matrices, primes and a trailing sign** (2026-10-24). MathType sets a matrix's columns 0.9 em apart where TeX
sets 1 em (`style.matrix_gap`, measured per document; a pile of working, aligned otherwise, keeps its own), and an
augmented matrix as close to its brackets as any matrix: mjtune takes the array's 0.5 em end padding off its frame
(`framespacing`; `@{}` in its column spec gave MathJax empty columns, which shifted every cell's place). A prime is its
letter's: no typed space before it however far its ink stands past a narrow box (f‴). MathJax draws ″ and ‴ as one
glyph each, its primes 0.24 em of its size apart; the places split it so, where they stood all three at its first
prime (113 steps of 0.12 em in AH Mathematics, none real). A binary sign ending a formula (a formula run to a line's
end: "uv −", "A(x − 3) +") is set as MathType sets it, spaced from what it follows (its document's ink gap, else the
fitted medium space) and nothing after it, where TeX sets it as an ordinary atom, unspaced (printed 0.16-0.19 em
further than drawn); one set against what it follows is a hyphen ("x-axis": `\text{-}` or `{-}`, unspaced; the
comparison's words after such formulas, set where printed, fewer: AH Mathematics 1,900 → 1,811, AH Physics 622 → 612,
Higher Physics 522 → 510). Flagged formulas: AH Mathematics 1,485 → 1,436, AH Physics 600 → 598, Higher Physics 363 → 360.
An opening bracket after a script is spaced from the script's ink, at its size and past TeX's script space, as after
a letter (mjtune's spaceBrackets read only a base's edge: "kaⁿ(", "2⁷⁻ʳ(", "⁴C₀(" printed 0.13 em further than drawn,
now 0.03); a prime is its letter's there too (f′(x)'s bracket as after f). Flagged formulas: AH Mathematics 1,436 →
1,416, AH Physics 598 → 596, Higher Physics 360 → 359; AH Mathematics' compared words 1,892 → 1,904, two scheme lines
whose house face already filled their room (2019 Q15 (b)'s notes) now squeezed by 1.5 pt more formula.

**8.18, radicals and cramped powers** (2026-10-24). MathType's sign at its normal size holds its bar 0.955 em over the
line whatever it holds (√3's and √y's alike, where TeX's stands by its radicand's top: 0.15 em too high over a digit,
0.04 too low over x-height letters), and 0.247 em over a taller radicand's top; its foot 0.065-0.09 em under the
radicand's or its line (AH Mathematics, AH and Higher Physics' 382 radicals). mjtune's radical sets its bar so
(`style.surd`: floor, over, foot) and its sign as asked from there down (it went through a bracket's reach, symmetric
round the axis with the fence's margin: 0.42 em under the line where MathType's is 0.09). Each document's own measured
from its print (the 2010-12 schemes' floor 0.83-0.84 em). A power in a denominator or under a radical: TeX's cramped
style sets it 0.13 em lower (sup3), MathType as on a line (printed 0.105 em higher than drawn at the median of 1,020 in
denominators); the shared style's sup3 is sup2's, each document's measured against what holds it (the 2007 scheme
cramps). Flagged formulas: AH Mathematics 1,416 → 1,320, AH Physics 596 → 567, Higher Physics 359 → 338; the
comparison's formulas 1,513 → 1,426, 562 → 537, 331 → 314.

**8.19, function names' spaces** (2026-10-24). Measured step by step, the space after a function's name looked like
each document's own (-0.08 to +0.2 em from TeX's); a per-document value (commit c84686329) cut AH Mathematics' flags
by 30 but explained nothing. Raw from the pages there are two causes. MathType sets a name by its ink: 0.183 em from
it to its argument's ink at the median of 532 (a digit's or a letter's, old and modern schemes alike, where their
boxes stand 0.118 and 0.163 apart), 0.174-0.196 from a letter's, a digit's or a bracket's before it, 0.258 from a
script's (as a bracket after one, 0.256). And some formulas are typed text (Word's "mg sin θ" in Higher Physics' 2015
paper: a Trebuchet MS space before the name, none after it): its name set against what follows (closer than TYPED,
0.03 em; MathType's least 0.06) is a word, `\mathrm{sin}`, unspaced, and a typed space beside it is kept (the printer
dropped any space beside a name: MathJax spaces one). mjtune's `spaceFunctions` sets the name by its ink both sides
(`style.fn`: [0.183, 0.258], shared), a bracket beside it by its own ink, an operator's or a relation's by theirs.
Flagged formulas: AH Mathematics 1,290 → 1,293, AH Physics 566 → 565, Higher Physics 337 → 337 against the
per-document values; the comparison's words in AH Mathematics 1,811 → 1,841 (lines after formulas still narrow: an
integral's gap to its integrand, the space before dx, which the per-document value had padded).

**8.20, the papers' letters** (2026-10-24, the user: formula glyphs traced closer to the papers' fonts). The papers'
formulas print their italic letters in Times New Roman Italic (90% of Latin, 80% of Greek), upright Latin in Times
New Roman (69%; Trebuchet 20%), upright Greek, operators and brackets in Symbol (81%, 80%) over the seven formula
courses. MathJax drew its letters from Termes, a clone of Linotype's Times on its widths, not Monotype's Times New
Roman: the advance fit needed 16 letter corrections (italic φ −0.23 em, q +0.078). `tools/mathjax_glyphs.py` now
writes Times New Roman's letters, traced (italic, bold, bold italic Latin and Greek at MathJax's mathematical codes,
upright Latin; an italic letter's correction its ink past its advance), upright Greek from Symbol, a formula's serif
digits from Times New Roman. The advance fit from an empty table then keeps 7 (no letter: the slash, ∫, ∈, ∴, …, °
and upright θ) and the script shifts MathType's placement holds. Flagged formulas: AH Mathematics 1,293 → 1,298, AH
Physics 565 → 563, Higher Physics 337 → 322; the comparison's formulas 1,593 → 1,514, 583 → 545, 341 → 307. The relations, signs and braces the papers print in Symbol (∈ < > ≥ ≤ ≠ ≈ ° ∴ ∝ ∞ • ÷ { } and the brace pieces:
52-100% Symbol's), MT Extra's ℓ … ∘ (82-100%) and Times New Roman's slash, !, %, ;, :, the comma and ½ replace Termes's
too; braces are built from Symbol's pieces as the other brackets are. The advance fit from empty again keeps °, upright
θ and ∫ (the slash's −0.183 and the ellipsis's +0.115 were Termes's glyphs). ∈ and ∴ came out −0.11 and −0.15 em:
relations, their error a relation's spacing (MathType's by ink, TeX's thick space), not an advance; left to the
spacing rules (the Converter Issue Map's step 3), not corrected.

**8.21, MathType's spacing by ink, raw from the print** (2026-10-24). Measured from the printed glyphs alone (not
against the drawing), MathType keeps one ink gap round each operator whatever stands beside it: + 0.211-0.218 em before
(after a letter, a digit, ")" or a fraction) and 0.206-0.214 after, × 0.197-0.204 and 0.202-0.213, = 0.275-0.283 and
0.254-0.266 (quartiles within 0.015). After a script every gap is wider by about 0.09 em (+ 0.091, = 0.094, × 0.094,
another relation 0.084, a bracket 0.086, a function's name 0.075): one rule, `style.script_gap` (0.088), in mjtune's
`before` for operators, brackets, names and a trailing sign alike (a script's box runs past its ink by its bearing at
its size and TeX's script space, less that gap). Word's Cambria formulas (0.33-0.39 em), the old schemes' (0.25-0.36,
spread) and a third editor's (RO_MathPhys, 0.5-0.68) space otherwise: the per-document spread was the editor's.
Two bugs found on the way: `"([{".includes(edge ?? "")` is true for no edge, so every operator after a script or
beside a fraction skipped its ink spacing (set on boxes); and the printer took f's box gap before "(" (its ink 0.19 em
past its narrow box) for a typed space, "f\ (x)", which the formula's fit then made up for at the "=" (62 of AH
Mathematics' biggest steps). A gap is now measured from where a glyph's ink or box reaches, and a space character
printed in it (Word's typed text: "v = f λ", Higher Physics 2019; MathType prints none) is a typed space whatever its
width. Flagged formulas: AH Mathematics 1,306 → 1,331, AH Physics 564 → 556, Higher Physics 321 → 309 (AH Mathematics
1,306 → 1,335 with the operator fix alone, as formulas fitted round the box spacing lost their fit; 7 of AH Physics'
are InDesign's tracked text, "2πf", no space printed, read whole now).

**8.22, one style per document, not per editor** (2026-10-24). Each formula's editor told by its faces (Word's Cambria
Math, the old schemes' Type 1 Times, Imprint, RO_MathPhys) or a printed space (typed text), and those set on boxes in
a boxed copy of their document's style (`eq` 2 and 3), made AH Mathematics 1,331 → 1,389 (every old scheme's
formulas boxed) and, kept to Word's and typed text, 1,331 → 1,342, AH Physics 556 → 559, Higher Physics 309 → 315:
undone. A document's style measures its own formulas' ink gaps, which are its editor's spacing preferences (MathType's
constant over the modern papers; the old schemes' authors' own, Word's 0.33-0.39 em), so it already holds its
editor's spacing: the per-document values have that cause, not none.

**8.23, matrix rows** (2026-10-24). MathType sets a matrix's rows 1.499 em apart (baseline to baseline, the median of
AH Mathematics' 235 row steps, quartiles 1.467-1.524); MathJax's stand on struts 4 pt apart, 1.4 em. mjtune sets a
centred matrix's `rowspacing` to `style.matrix_row` (0.5 em past the struts: 1.5). Flagged formulas: AH Mathematics
1,331 → 1,324. MathType keeps a matrix's brackets 0.098 em from its first column's ink and 0.096 from its last's (168 matrices) and
its columns 0.916 em apart by box (matrix_gap holds it); spacing a matrix's brackets from its edge cells' ink (the cell
glyph reaching furthest out) made AH Mathematics 1,324 → 1,333 (its closing side moved out where print has it nearer):
undone, the matrix's edges left as TeX sets them.

**8.24, a tall integral's extender** (2026-10-24). MathType builds a tall ∫ from Symbol's ⌠ ⎮ ⌡; their font boxes
overlap far more than the stacking rule allowed (2025 AH scheme Q16: the ⎮ 8.3 pt into its ⌠, past 0.6 em), so the
stack went ⌠ to ⌡ and left the ⎮ a glyph of its own ("⎮\mathop{\large\displaystyle\int}", drawn as an "I" before the
∫). An extender at the stack's x within its span is now its own. AH Mathematics 1,324 → 1,319 flagged, the
comparison's formulas 1,514 → 1,494.

**8.25, tall brackets by their ink** (2026-10-25). The user, reviewing AH Mathematics: what a tall bracket holds
stands left, against its opening bracket, wide of its closing one. Printed, MathType keeps it 0.11-0.14 em from
either bracket's ink at every height (formulas with one bracket pair and nothing else as tall: parentheses up to 1.4
em 0.138 and 0.138; stretched glyphs 1.4-2.2 em 0.131 and 0.139; pieces 0.115 and 0.112; matrices 0.128 and 0.135);
drawn, the stretched ones stood at 0.089 and 0.188, those of pieces at −0.057 and 0.244, matrices −0.056 and 0.306.
Two causes. Glyph places were read past nested SVG viewports, where MathJax draws a stretched bracket's extender: its
place came out 0.12 em left of its hooks, so the advance fit (8.10) read a tall bracket of pieces 0.12 em off, and
fitted the space after an opening one at −0.177 em (fence) and a closing one's inside space growing with its height
(close_grow, 8.14); MathType's taller brackets, bigger glyphs where MathJax stretches its normal one, are not placed
as MathJax's anyway. The places are read through nested viewports now (mathjax.ts); close_grow is gone, the shared
and each document's; and tools/fit-fences.ts fits a tall bracket's spaces to the printed ink: a side beside a
fraction, a matrix or a script into style.json's stretch_pad (a stretched glyph) or advances.json's fence and fence_l
(pieces, right and left, by character); a side of pieces beside a glyph, set by the ink rule (8.15) for its normal
glyph, keeps what stands by it as far from the stem as the normal glyph does (its hooks reach further in), what is
left into fence_glyph (square brackets' 0.056 em). Inside gaps, printed less drawn, now within 0.03 em for both
kinds of parenthesis and both sides. The advance fit no longer fits brackets of pieces.


**8.26, malformed apart** (2026-10-25). The user, after reviewing 41 AH Mathematics sides: only two were broken
(2016 Q16's scheme, a fraction lost; 2017 Q6, an integral's limit √10 drawn through its bar), the rest spacing and
sizes ("the oversized f(x) or overlapping 2 does not count as a big issue"); a check for actual malformations only.
The maths check names `maths-malformed` apart from its worst reason: a formula that does not compile, is set
otherwise than read, holds a glyph half an em or more off its printed level (`MALFORMED.dy`: a power read as a
denominator, limits as a subscript) or brackets round nothing (`\left[\right]`: what they held read as text beside
them; three formulas in all the courses, all AH Maths). Of the two the user found only 2016's is (its "T" 0.76 em
off): each was a part read apart (a fraction's bar a line of its own, its numerator a text) and the formula set
through it, which only the page shows; the comparison's collisions find both (stage2-output, 7.8), by ink. What did not work:
a measure of ink drawn and not printed (an integral's limits, an arrow, an old scheme's spacing set otherwise
are as large), glyphs lost by the places (a bracket of pieces holds one of its pieces by design), the re-setting's
overlaps (boxes meeting: AH Maths 28 sides by them alone, most of them looking right), a size ratio (big integrals
and tall brackets differ from their print's 1.5-2.9 times, past the √10's 1.73). The review list carries each side's
malformations, and the review page's Checks filter "malformed" shows those sides alone: AH Maths 32 of 692 sides
(collisions 37 texts, formulas 14), both of the user's two among them and none of the 34 sides they passed.

**8.27, the malformations read again** (2026-10-25). The user: "Can you work on fixing these big issues." Each of AH
Mathematics' 32 malformed sides traced to its rule, fixed where it is general:
- *A construct's row.* A construct takes as its row one it is set small against (its script) by the row's size, its
  text's (`sized()`, never a big ∫ of the row: old 2011 Q11's root under a bar homed on "Find ∫"), and only a row whose
  text's band it overlaps (not the line over it: 2017 Q6's limit). A construct right on a bar or under one (0.5 em) is
  that fraction's part, no script (old 2010 Q4's −√3/2 by a matrix's minus); and where its row is one of scripts, its
  own row is its home (a mark's "•¹" left of a bracket pair: 2025 Q2). Text on a formula's baseline, where the page's
  line took a denominator's, is level with the formula (2021 P2 Q4's "state dy/dt", its "state" a superscript).
- *A fraction's part runs on only over its side of the bar* (never the line beside a small fraction: 2012 Q11's
  "x . [x over √(1 − x²)] dx"), along its own glyphs' baseline (not the line a root homes to: 2017 Q6), stops at a
  product's dot and a big operator (2013 Q6's ⅓ beside its ∫), never into another bar's parts ("1/y · dy/dx" side by
  side, which read as two overlines: 2017 Q3); it fits its bar by its full-size glyphs (scripts may run past: 2026
  Q6's "3ⁿ over 2") and is as wide as its scripts make it (2014 Q2's "2¹⁰⁻³ʳ over x¹⁰⁺ʳ"). Full size there is by
  what stands right under the bar (`UNDER_BAR`, 0.5 em of it): a small fraction's "dx" was a script of the next
  line's 12 pt "2x" under it, the part the "2", and no fraction (2011 Q3's "⇒ dy/dx (x² − y + 1)").
- *Bars that are no fraction's:* a vertical rule meeting an end or crossing it (a short division's "7⌊276", a table's
  rules: 2019 Q12), a shape hanging from an end (a long division's bracket: 2015 Q17); never a drawing a construct took
  or a root's sign drawn as line art (an arrowhead: 2017 Q6's 1/√10, the root's sign under the bar's end; a joint: old
  AH Physics 2008 Q2's sign in three strokes, one holding the fraction's bar; a root or bracket round a fraction holds
  its bar's end lower down than a hanging shape).
- *Big operators' limits beside them* (MathType's tall ∫, its limits at its top right and foot): script-size and
  typed, on the sign's half, after it with nothing of the integrand between, never a bracket's pieces or a fraction's
  part (`sideLimits`, printed `\nolimits`); centred limits of full-size type are the next line's, by the text's size,
  not the sign's (2026 Q6's "− 1/30" 2.8 pt under its foot; old 2013 Q9's ∑ set barely larger than its text). A tall
  bracket's scripts reach its top and foot (an evaluation's "0" under its "]"; a fraction's never: the small line
  under it, old AH Physics 2013 Q3); a row of constructs alone is leveled by its full ones (2018 Q8's
  "[…]^{π/2}_{π/6}").
- *Drawn characters:* a drawing a glyph was read from is that glyph (2019 Q1's outlined 5 read as a √); a drawing on a
  glyph is one on its ink, not its font box (a modulus's bar in the 1's bearing: 2013 Q10); a modulus's bar stands on
  the full-size text's baseline beside it (not a power's); a determinant's bars (up to 6 em) are delimiters, paired as
  "|…|" and printed `vmatrix` (2014 Q5); bars nested in a fence's fractions are held by them (2010 Q4's matrix of
  halves and √3/2); a matrix of small fractions is one by them.
- *Function names* in the text face a formula runs through ("ln|1 + tan 3x|"), and a function name a scripted letter
  ends or its scripts follow ("sin⁻¹x", "sin⁻¹ x"), are the formula's; but min and max, words and units too ("l⁻¹
  min⁻¹": old Higher Chemistry 2014 Q7).
- *Scheme marks:* a number with a free fraction bar just over or under it is a fraction's part, never a mark (2018
  Q11's "−½" in the "Max mark" column); the index's scheme marks it corrected now equal the papers' (seven parts in
  five papers, AH Mathematics 2018, 2025, 2026, old 2015 and revised Higher Chemistry 2013).

Every course converted and compared against the code before (neo, both trees): malformed sides AH Mathematics 32 → 5
(formula malformations 14 → 0, collisions 37 → 2, the comparison's formula findings 1,144 → 1,091), AH Physics 12 → 11,
Higher Physics 10 → 8, the rest as they were but AH Chemistry's old 2008 paper Q7 (its ½'s 2 now touching the energy
level under it: the document's style no longer counts a table of answers read as a fraction, so its denominators sit
0.056 em lower, by its ½s alone). Left in AH Mathematics: two parts' marks the index reads otherwise (old 2009 Q13, old
2010 Q16: index overrides to look at), a degree sign printed as a bitmap no reading matched (2026 P2 Q14), the 2013
scheme's furniture hairline drawn faint (Q16).

**8.28, the simple ones of what was left** (2026-10-25, the user: "implement the simple and logical ones and leave the
rest alone"). Of the 56 malformed sides over all courses after 8.27:
- *An arrow over a label is no overline* (its head checked before the overline: Higher Chemistry 2015 Q3's "steam
  out", read "s\overline{tea}m").
- *Only bars side by side bar a part's run-on* (0.5 em apart in height; the next line's underline under a line of
  underlined notes is its line: old Higher Physics 2013 scheme Q31's "deduct ½ / “Li” with" no fraction).
- *A ½ stacked between brackets is a mark* ("(½)" after "dθ/dt", old AH Physics 2010 scheme Q1, its ½ read into the
  formula).
- *Text, not formulas* (the structure step): a mirrored text, set leftwards with its ink over its baseline, is set
  upright where it printed, letters in the page's order (31 of the 37 texts read as half turns, the chemistry
  diagrams' "H" and "+": a half turn about the corner had put them a line off; a flowchart's "START" printed upside
  down stays turned); a text all raised or lowered on its page line is set where it printed,
  its levels from its own lowest and on its own baseline (a figure's "(b)" no superscript: N5 Chemistry 2014 Q8; a 4 pt
  "Cut" on its own: AH Computing Science 2022 Q11); an item wholly off the page is nobody's (old AH Mathematics 2013
  scheme Q16's hairline under its foot).

Against the code before 8.27 (every course, neo): malformed sides AH Mathematics 32 → 4, AH Physics 12 → 10, Higher
Physics 10 → 8, Higher Chemistry 5 → 3, N5 Chemistry 8 → 4 (its word findings 68 → 56), N5 Physics 1 → 0, AH
Chemistry 13 → 12 (8.27's old 2008 Q7 among them), the rest as they were.

Left alone: labels and texts in another face placed a few points off their marks (hand-lettered notes on ruled lines,
burette numbers, "north"/"south" on a map, "C" in a box: the layout of text in other faces), re-set old papers'
structural formulae and fractions set as text over a line (bonds through letters, ½'s bars), formulas drawn taller
than their cells (AH Physics 2025 Q16), split fractions whose parts are separate texts, a printed fraction missing its
denominator (old AH Physics 2011 Q7), schemes whose marks slots are not found for some parts and two AH Mathematics
parts' marks (index work), texts whose font box but not ink leaves its cell, a bitmap degree sign no reading matched.

**Found at stage 4** (2026-10-25): the arrow length (5.9, `arrow`, `ARROW_KEEP`) was never measured: a printed arrow
was drawn at the tuned font's length (Higher 2026 P2 Q6's nuclear equations print theirs 1.08 em, the font's is 0.987).
`settingsOf` now measures each plain arrow (its head and the extenders run on from it, by their font boxes) and keeps
the median where it differs by more than `ARROW_KEEP`; a labelled arrow (`\xrightarrow`) MathJax sizes to its labels
(set to a length it drew old Higher 2016 P1 Q10's decay chain out of order). On the 96 questions with arrows: two
AH Mathematics formulas and one Higher Physics line no longer flagged, nothing flagged anew.
