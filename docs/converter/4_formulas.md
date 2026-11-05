# Formulas

How the converter reads a formula from a page's glyphs and drawings, writes it as LaTeX, measures how the paper set it,
and draws it with MathJax tuned to look like MathType; and how each formula is checked against its print. The code is
`pipeline/maths/`, `pipeline/look/formula.ts`, `site/js/core/mjtune.js` and `maths.js`, the tuning in
`shared/mathjax/`, and the tools that fit it. A region's formulas are claimed right after its tables
([3_structure.md](3_structure.md#the-claim-order)); their runs go into texts and the export
([5_assembly.md](5_assembly.md)); the maths check and the comparison's formula check report in
[6_checks.md](6_checks.md).

Contents:

- [At a glance](#at-a-glance)
- [Where it lives](#where-it-lives)
- [What the reader takes in](#what-the-reader-takes-in)
- [The tree](#the-tree)
- [Reading a region](#reading-a-region): glyphs, drawn characters, bars, constructs, rows and scripts, lines, which
  glyphs are maths, the extent, the record
- [LaTeX](#latex)
- [A formula's own settings](#a-formulas-own-settings)
- [A document's equation style](#a-documents-equation-style)
- [MathJax](#mathjax): starting it, the walk, the tuning, the hooks
- [The export's maths entries](#the-exports-maths-entries)
- [Checking formulas](#checking-formulas)
- [Fitting the tuning](#fitting-the-tuning)
- [Tests](#tests)
- [Pitfalls](#pitfalls)
- [Decisions](#decisions)

## At a glance

Every course reads formulas unless its `course.json` says `"formulas": false`: 23 of the 40 do. AH Mathematics belongs in every
formula measurement: its formulas are the hardest in the bank.

For each piece region of a question, after its tables:

1. `claimFormulas` (`structure/steps.ts`) gives the glyphs and drawings nobody has claimed to `readFormulas`
   (`maths/formulas.ts`), which reads level glyphs only: a turned line stays text, its scripts read on its own
   baseline, and keeps its turn (a formula is set level: AH Physics revised 2014 Q4's turned axis label "L/L_sun",
   made a formula, lay flat 354 pt left of the question). A bracket set with its x axis reversed, not turned (its ink
   over its baseline: the document's directions, `dirs`), is read as its mirror, level, its box across its ink's
   height (a mirrored glyph's box is one em, its matrix's y stretch not in it): old Higher Biology 2009 Q15's and 2010
   Q1's choices of words close their brace with a mirrored "{" (`MIRRORED`, `core/chars.ts`, which the text step
   takes too), each now a `\left\{\begin{aligned} … \right\}` choice, not its words' letters set as each other's
   scripts.
2. The reader finds characters drawn as shapes, accents and struck-through glyphs (`drawn.ts`) and the candidate bars
   (`rules.ts`), builds the two-dimensional constructs bottom-up (fractions, roots, tall brackets, matrices, big
   operators, arrows, vectors: `constructs.ts`, `axis.ts`, `rows.ts`), lays out what is left in lines, and cuts each
   line into formulas and text. Each formula is a `FormulaRead`: its glyphs and drawings, box, baseline, size and tree.
3. `print` (`latex.ts`) writes the tree as LaTeX, and lists for each printed glyph the place MathJax must set it in
   (its `expect`).
4. `settle` (`run.ts`) measures the formula's own settings (`settings.ts`), fits its operator spacing on a first
   typeset, and writes both on the formula's run. The run goes into the text that holds the formula; the formula's
   glyphs, drawings and the spaces inside it are claimed for that text.
5. Each document has one equation style (`styles.ts`): where its formulas' parts stand and how its editor spaced them,
   measured from all its formulas once a run and kept in the course's cache.
6. The export draws each formula run at its text's size in its document's style (`mathsOf`), into the question's
   `maths` entries, and writes the styles as `maths_styles` ([../format.md](../format.md)).
7. The maths stage (`checks/maths.ts`) pairs each formula's printed glyphs with MathJax's by place and compares the
   two inks (`look/formula.ts`).

Nothing is read by a model and nothing is answered by hand: a formula the rules cannot read is flagged for review
(see [Decisions](#decisions)).

## Where it lives

| File | What it holds |
|---|---|
| `pipeline/maths/tree.ts` | The reader's data: `MG` (a glyph), `Con` (a finished construct), `Row`/`Atom`/`MathNode` (the tree), `Expect`; `glyphsOf`, `faceOf`, `digitsFace`; `FUNCTIONS`, `SIGNS_SPACED` |
| `pipeline/maths/drawn.ts` | `Shapes` (a region's drawings, indexed); `drawnCharacters` (brackets, modulus bars and slashes drawn as shapes), `cancels`, `accents`, `overArrows`, `radicals` (roots drawn as line art), `drawnSurd` |
| `pipeline/maths/rules.ts` | `bars` (the candidate bars), `runsOn`, `raisedUnderline`, `joined`, `headed` |
| `pipeline/maths/axis.ts` | `homeOf`: the row a construct sits in; `rowsOf` |
| `pipeline/maths/items.ts` | What the passes along a line share: `ch`, `sp`, `lvOf`, `along`, `touch`, `byRows`, `examinerMark` |
| `pipeline/maths/brackets.ts` | `tallGlyph`, `stretchedGlyph`, `stacks` (bracket pieces), `delim`, `pairs` |
| `pipeline/maths/marks.ts` | `marks`: a scheme's marks |
| `pipeline/maths/constructs.ts` | `Builder`: constructs bottom-up |
| `pipeline/maths/rows.ts` | `rowOf`: a line as atoms with scripts and prescripts; `scriptShare`, `sized`, `levelSubscripts`, `caseFractions`, `limitsOf`, `sideLimits`, `markSpaces` |
| `pipeline/maths/lines.ts` | `linesOf`, `homeless`: a region's lines for the formula pass |
| `pipeline/maths/kinds.ts` | `kindsOf`: which of a line's items are maths; `stepBullet`, `stepNumber` |
| `pipeline/maths/spans.ts` | `formulasOn`: each formula's extent along its line |
| `pipeline/maths/formulas.ts` | `readFormulas`, the region's pass over all of these; the record; `mathsContext` |
| `pipeline/maths/latex.ts` | `print(tree, baseline, {size})` → `{tex, expect}`; `SYMBOL_TEX`, the spacing and size constants |
| `pipeline/maths/canon.ts` | `canon`: a character as reading and drawing are compared |
| `pipeline/maths/settings.ts` | `settingsOf` (a formula's own settings), `spacingFit` (its operator spaces), `levelOf` |
| `pipeline/maths/styles.ts` | `documentStyle(ctx, doc)` (a document's equation style, cached), `styleEntry` (as the question carries it) |
| `pipeline/maths/mathjax.ts` | `startMathJax`, `typeset` (memoised), `sized`, `fills`, the place walk, `STYLE`, `numberShare`, `ROLE` |
| `pipeline/maths/run.ts` | `settle`, `ownOf`, `useStyles`, `entryOf`, `mathsMisses`, `formulaRuns`, `mathsOf` |
| `pipeline/maths/places.ts` | `byPlace`, `places`: printed against drawn glyphs, place by place |
| `pipeline/look/formula.ts` | `drawnInk`, `printedInk`, `printedInks`, `lookAt`: the formula look |
| `pipeline/look/ink.ts` | The comparison's ink primitives (masks, dilation, blobs): [6_checks.md](6_checks.md) |
| `pipeline/checks/maths.ts` | `mathsCheck`: the maths stage |
| `site/js/core/mjtune.js` | MathJax's configuration and tuning, shared by the converter and the editor: `mathjaxConfig`, `install`, `sized`, `strokedRules`, `VARIANTS` |
| `site/js/core/maths.js` | The site's maths cache: `mathsKey`, `mathsOwn`, `mathsBox`, `addMaths`, `clearMaths`, `onMathsMiss`, the glyph sheet (`useGlyphs`, `inlineGlyphs`) |
| `shared/mathjax/style.json` | The shared style: MathType's sizes, spacing and font parameters |
| `shared/mathjax/glyphs.json` | The papers' glyphs in MathJax's font format (`tools/mathjax_glyphs.py`) |
| `shared/mathjax/advances.json` | Advance corrections, script shifts and tall brackets' spaces (`tools/fit-mathjax.ts`, `tools/fit-fences.ts`) |
| `tools/fit-mathjax.ts`, `tools/fit-fences.ts`, `tools/mathjax_glyphs.py` | The fits and the glyph table ([Fitting the tuning](#fitting-the-tuning)) |

## What the reader takes in

`readFormulas(input)` reads one piece region. `ReadInput` holds:

| Field | Where it comes from | Used for |
|---|---|---|
| `pg` | the page model ([1_reading.md](1_reading.md)) | glyphs (character, size, font, bold, italic, font box, ink box, vertical scale `sy`, page line and level), drawings with their items, the rule lines, outline and picture readings |
| `glyphs`, `drawings` | the region's items nobody has claimed (spaces too) | what can be maths |
| `fonts` | the document's fonts | each glyph's family |
| `body` | the document's body face | Times is text where it is the body (the old schemes) |
| `codeFaces` | `course.json` `code_faces` | faces never read as maths |
| `size` | the document's body size | the text's em |
| `widest` | the document's widest word space, em | how far a formula reaches over a gap |
| `ss` | the document's superscripts' share of their base's size (`text.sup.size`, else 0.67) | what counts as a script |
| `number` | `glyphs.json` `number` (0.9167) | MathType's numbers' share of the maths size |
| `hasChar` | `core/site.ts` | a Symbol character sqa-font lacks is maths |

`mathsContext` builds all but `pg`, `glyphs` and `drawings` from the document measures. A
character the reading stage read from an outline or a bitmap and the maintainer accepted is a glyph like any other
([1_reading.md](1_reading.md)); the reader leaves out the drawings it was read from, and a picture's bars read with it
(`pg.rulesRead`) are candidate bars.

A glyph's **role** comes from its family (`pdf/faces.ts` `FAMILIES`): `maths` for Times and its kin, Word's equation
font, MathType's anonymous fonts, MT Extra and Greek faces; `symbol` for Symbol; `text` for the house face, other sans
faces and the chemistry society's arrows. `roleIn` makes a maths family `text` where it is the document's body face or
a course's code face.

## The tree

`tree.ts` defines what the reader builds and the printer walks.

- **`MG`**, a glyph as the reader sees it: its page glyph id `k` (−1 − n for the n-th character drawn as a shape), the
  character as its line reads it, size, origin and baseline, font box and ink box, bold and italic, family and role,
  page line and script level, and where they apply the drawings it was read from (`drawn`), MathType's accent over it
  (`acc`), the stroke struck through it (`cancel`), a circled number's ring, its upright scale (`sy`, where printed
  stretched) and `spaced` (a space character printed before it: marked on every page line before the Builder, which
  holds no spaces, so a fraction's or root's part keeps its word spaces, Higher Chemistry 2019 Q4's "mass of alcohol").
- **`Con`**, a finished construct: its node, the items it holds, its own drawings (bars, signs, separators), box and ink,
  the baseline of the row it sits in, its axis (a bar's height, a bracket pair's middle), its size, whether it is set
  at a script's size (`small`), whether it holds a letter or digit, its bars' extents and its page line. A construct
  is one atom to the levels above it: a fraction inside a numerator, a bracketed group taking an exponent.
- **`Row`** is a line of **atoms**; an atom is a base (a glyph or a construct, or none) with `sup`, `sub`, `presup` and
  `presub` rows.

| Node | Holds | Printed as |
|---|---|---|
| `row` | atoms | a line |
| `frac` | bar drawings, `num`, `den`, `small` | `\dfrac`, `\frac` or `\tfrac` |
| `case` | `num`, `den`, the slash; `inline` | `{}^{1}/_{2}` (a fraction set with a slash); `s/\sqrt{n}` (`inline`: full-size parts round a drawn slash) |
| `sqrt` | the sign (a glyph, or line art as a glyph), bar drawings, `body`, `index` | `\sqrt[index]{body}` |
| `over` | bar drawings, `body` | `\overline{}`: a drawn bar spans what it stands on, one letter or more (`\bar` is for an accent's glyph, one width) |
| `fence` | `open`, `close` (`Delim`s), `body`, and `rows` for a pile of working | `\left( … \right)`, a pile as `gathered` or `aligned` |
| `matrix` | `open`, `close`, `cells`, `seps` (column separators) | `pmatrix`, `bmatrix`, `Bmatrix`, `vmatrix`, or `\left(\begin{array}{c\|c}…` |
| `delim` | one tall bracket with no partner | a fixed size, `\bigl(` … `\Biggr\}` |
| `bigop` | the operator, `upper`, `lower`, its printed `height`, `side` (limits beside it), `pieces` (a tall ∫ printed in pieces) | `\mathop{\displaystyle\int}\limits_{…}^{…}` (or `\nolimits`; of pieces `\mathop{\tallint{3.00}}`) |
| `arrow` | head, shaft extenders, `over`, `under` labels, `length` | `\xrightarrow[under]{over}` |
| `vec` | the arrow's pieces, `body` | `\overrightarrow{}` and its kin |

A `Delim` is a tall bracket: its glyphs (a stack of pieces or one glyph), drawings, character, height and box.

**Places** name where a glyph stands in the structure, in MathJax's vocabulary, joined by `/`: `""` (the baseline),
`sup`, `sub`, `num`, `den`, `rad`, `idx`, `over`, `under`, and `row<i>/col<j>` in a matrix or pile. A prescript's place
is `sup` or `sub`; a big operator's centred limits `over` and `under`, its limits beside it `sup` and `sub`; an
accent `over`.

An **`Expect`** is one printed glyph as the printer emits it: `{c, place, k, x, dy, share}` — its character as both
sides compare it (`canon`: maths italic letters as letters, minus signs, dots and spaces alike, a bold letter as
MathJax names it), its place, its glyph id, its box's left edge (pt), its baseline below the formula's (pt) and its
size as a share of the formula's. `dy` and `share` are `null` where MathJax sizes or places the glyph its own way:
brackets, radical signs, big operators, arrows and their labels, a case fraction's slash, drawn bars; an accent keeps
`dy` but not `share`.

## Reading a region

`readFormulas` runs in this order:

1. glyphs made (`glyphOf`), Latin twins, accents folded in;
2. drawings a glyph was read from left out; cancels found;
3. drawn characters made from the drawings left;
4. candidate bars found; the `Builder` builds the constructs;
5. constructs with no row given one, or, a small one, a new one where a wider construct took the row it homed on
   (`homeless`);
6. the region laid out in lines (`linesOf`);
7. each line cut into formulas (`extent`), each formula recorded (`record`).

### Glyphs

- **`glyphOf`** takes each glyph's character as its line reads it (a raised full stop is "·"), its baseline from its
  page line, and keeps `sy` where its vertical scale differs from 1 by more than 0.01.
- **Latin twins** (`latinTwins`): a Greek capital that looks Latin (Symbol's N in "Np"), within `TWIN_GAP` (0.1 em) of a
  Latin letter on its line at about its size, is the Latin letter.
- **Accents** (`accents`): MathType sets an accent (˙ ^ ~ → and the extender ⎯) as a glyph of its own in MT Extra or
  one of its anonymous fonts; ˆ and ˜ count in any face, no text printing them (AH Statistics' p̂, Times). One centred over a glyph's width and less than an em above its baseline is folded into
  that glyph (`acc`); two dots over one letter are one ¨, both glyphs held (`also`: ẍ, AH Mathematics of Mechanics).
  One arrow over two or three capitals is a vector though shorter than they are, so long as it is no longer and they
  are no word's. A vector is tried before any bar over or under it: a drawn arrow's shaft is a bar too.
  An extender ⎯ in any face, alone (no head or extender beside it) and as wide as the one letter
  under it (within 0.3 em each end), is that letter's bar (`\bar`). An arrow over several glyphs is a vector, built
  later. Word sets a Unicode combining mark instead (U+0305 or U+0304 a bar, U+0307 a dot, U+0302 a hat, U+0303 a
  tilde, U+20D7 an arrow) after its letter, on its baseline with no advance: it is folded into the glyph its ink stands
  over (N5 Physics 2016 MS Q10's v̄), and the comparison takes it as MathType's accent.
- **Cancels** (`cancels`): working struck through by hand is one straight slanting stroke across one letter or digit,
  at most `CANCEL_LONG` (2 em) long, passing within `CANCEL_OFF` (0.2 em) of its middle, joined to no other drawing (a
  diagram's line meets one). The glyph keeps the stroke (`\cancel`). A "/" printed inside a letter's box strikes it too
  (`accents`, `STRUCK`: N5 Mathematics' working).

### Drawn characters (`drawn.ts`)

Word and MathType draw some characters as paths. `drawnCharacters` reads them, each window relative to the median size
`m` of the glyphs beside the shape. A shape lying on a glyph's ink (`ON_GLYPH`: 0.8 of its width and half its height)
is that glyph's shadow or outline, never a character.

| Character | Shape | Becomes |
|---|---|---|
| bracket ( ) | a curve, width ≤ 0.45 m, height ≥ 0.8 m and ≥ twice its width, beside a letter, digit or sign (a brace, `BRACE_ITEMS` pieces or more and its stem at its middle a quarter of the way out: "{" or "}"); paired with a facing one on its line | a glyph "(" or ")" by the way it bows |
| modulus bar \| | one upright stroke, no dashed one, 0.8 m to `MODULUS_TALL` (6 em) tall, a letter, digit or bracket within half an em along most of its height (old AH 2013 Q13's \|f(x + h)\|, only its ")" beside the closing bar), touching no other drawing of the page, by their paths within `JOIN` (0.75 pt; whoever has it: a circuit's wire meeting its junctions, Higher Physics 2017 Q12's labels read as a determinant between two; a box drawn round a formula holds its bars and touches none, old Higher Mathematics 2007 P2 Q1's \|u\|\|v\|); paired with another bar on its line | "\|" on the baseline of the full-size text beside it |
| arrow → | a level stroke and an open head of two strokes ending at its right end, a path each, or one filled outline of seven lines, a flat end at its left and one point at its right, with letters under it (a graph's axis has none): a vector's, the Higher Mathematics papers' | → |
| slash / | a slanted stroke (or several in one shape, each a slash) half the smallest to twice the largest size beside it tall, at most 1.3 em wide, leaning at least a fifth as far across as it rises; beside a letter or digit along its height; no end inside a glyph's box (15% in), no end joined to another drawing, no stroke leaning the other way within 1.5 em (a structural formula's bonds) | "/" |

A stroke through a glyph's middle is no slash, however long: it strikes the glyph out and stays a drawing. A stroke
taller than a slash is one only where a fraction is set on it: full-size letters or digits at its upper left and lower
right, on neither other corner (`fractionStroke`), up to 3 em tall. A bar and a bar only pair with no longer upright
between them, a table's; a bar with no partner is `lone`: inside a bracket pair it is a conditional's, P(L | CB) (the
fence takes it), elsewhere it stays a stroke.

Each drawn character is a synthetic glyph that takes its drawing with it. A drawn modulus bar 2 em tall or more
(`TALL_BAR`) is a delimiter round rows (a determinant's).

**Roots drawn as line art** (`radicals`, `drawnSurd`): Word draws a radical sign and its vinculum as one shape; some
schemes draw the sign in up to four strokes chained end to end (within 0.8 pt), the last holding the vinculum; some
draw it both ways at once. `radicals` finds a shape whose highest stroke is level and at least 3 pt long with slanted
strokes ending where it starts, and takes its duplicates (the same box stroked and filled, the vinculum drawn again as
a rule) and the strokes chained to its foot. `drawnSurd` takes the shapes that meet a bar's left end and reach down
from it.

### Bars (`rules.ts`)

`bars` lists every candidate bar of the region once: each solid, level rule chain (dashed rules are a diagram's) no
thicker than `BAR_MAX` (1.5 pt) and 2 to 250 pt long (`BAR_LENGTH`), a rule drawn in steps counting as one; the
vinculum of each root drawn as line art, with its sign; level lines a root's strokes hold besides (one path can hold
the tick and a fraction's bar); and the bars read from a picture whose characters were read. A rule in a colour
(channels `COLOURED`, 0x40, apart) most glyphs over and under it are not is an examiner's and nothing here
(`examiner`: old Higher Mathematics 2011 MS's red underlines). What a bar is, the `Builder` decides (below), with
three tests from here:

- `headed`: an arrowhead holds an end (a small filled shape within `AT_HEAD`, 1.5 pt, at least twice the bar's
  thickness tall, under `HEAD` 8 pt, no narrower than `HEAD_ASPECT` 0.6 of its height): the bar is an arrow's shaft.
- `runsOn`: another rule at its height runs on from an end within a point (graph paper drawn a square at a time).
- `raisedUnderline`: Word's underline of a raised run, a rule shorter and thinner than a bar it starts where that ends
  (within `JOIN`), over it by no more than a numerator's `NUM` (1.1 em): old Higher Chemistry 2009 scheme Q14's
  1×10⁻¹⁴ over 1×10⁻¹, the −14's underline 5.4 pt over the fraction's bar, 0.36 pt thick to its 0.54, read as a
  fraction of its own. Neither a fraction nor an overline: the fraction it continues takes it with its bar, which MathJax
  draws whole.
- `joined`: an upright rule meets an end or crosses it within `JOIN` (0.5 pt), a shape hangs from an end (a short or
  long division's bracket, a table's rules), or a line drawn with no fill, wider than it is tall, hangs from anywhere along it (a ribosome's
  outline on an mRNA strand, the letters over and under the strand no fraction: Higher Biology 2024 P2 Q1; a
  denominator's drawn bracket is narrow); never a drawing a construct took or a root's sign.

### Constructs (`constructs.ts`)

The `Builder` holds a pool: the region's level glyphs (spaces and an examiner's marks left out: a tick or a cross, a
wavy line of coloured slashes, no construct's parts wherever they fall) and, as they are made, its constructs. Its
candidates are taken **narrowest first**, so an inner construct is finished, and becomes one atom, before the one round
it:

| Candidate | Width key | Built by |
|---|---|---|
| each bar | its length | `onBar` |
| each tall-bracket pair, or a lone one | its span | `fence` |
| each big operator glyph ∫ ∑ ∏ ∮ | its width + 1.5 em | `limited` |
| each stack of integral pieces starting ⌠ | 3 em | `tallIntegral` |
| each arrow over letters | one arrow, the narrower of it and its letters; pieces, their length | `vector` |
| each arrowhead → ← ⟶ ⟵ | 3 em | `labelled` |

A candidate whose glyphs another construct has taken is skipped. A **scheme's marks** ("(½)", "(1)", "(1½)", a ½
stacked between brackets, set against nothing after them: `marks`, a binomial's (4 over 3)(1/x) none) are never a construct's part. A bracketed number is no mark with a power on it
("(1)⁴"), set under the text's size (N5 Applications 2015 scheme Q5's "(120)²/6" in a numerator, its exponent Word's, as
large as it), or set against what is before it (2026 Higher scheme Q8's "(−1)(½)" in a denominator), measured to the ink's
end: an italic f's runs past its advance (f(0) = 1). A script before it is none of this where the mark is typed (a real
"v²  (1)"), but an editor's stretched brackets hold an argument (s_Q(3), g⁻¹(7), at 0.35 em at most) unless they stand
`EDITOR_CLEAR` (1 em) off whatever is before them (a mark in the object of its working, at 1.6 em at least). A fraction takes **no
piece of a tall bracket** unless the whole stack lies in that part: a bar narrower than the bracket is tried first, and
old Higher 2008 scheme Q7's ⅓ took the foot of the "[…]³₂" on the line over it. A bracket's **extenders alone** (⎜ ⎢ ⎟ ⎥ ⎪,
no top or foot) are a bar: old AH Mathematics' |z − 1|, Symbol's ⎜ at one line's height. A small fraction with no full-size
row at its height is a **row** of its brackets (old Higher 2009 scheme Q7's vector, 3√3/2 over 0). Throughout, **the script share** is `scriptShare(ss)` =
√ss: a glyph smaller than that share of another's size is set as its script (0.76 to 0.85 for the papers' measured 0.58
to 0.73, nearer the script's size than the full size in log ratio).

**A bar** (`onBar`) is tried, in order, as:

1. **a root drawn as line art**, where `bars` found its sign: what lies under the vinculum down to the sign's foot,
   snug (its first baseline within 1.6 em under the bar, the sign no wider than 1.5 em);
2. **a root with a drawn sign at its start** (`drawnSurd`), the sign no wider than `SURD_WIDE` (1 em) of its radicand,
   its up-stroke rising to the bar (`rises`: a small fraction's bar can start beside the stroke falling to the foot), the
   radicand's ink under the bar but `THROUGH` 0.15 em (a bond through a structural formula's C holds nothing). A root's
   size is its radicand's, not its index's and powers'; set small, it is a script only of what it is small against
   (`[…]^{√6}`, no `5√2` in a small fraction);
3. **an overline**: glyphs right under it (baselines 0.3 to 1 em down, their ink clear of it, at least `OVER_SIZE` 0.5
   of the text's size, 60% of each under it, no gap over an em), the bar no longer than they are plus 0.3 em, with
   nothing standing on the bar, no √ before it, and no arrowhead or rule running on (an arrow over a label is none);
4. **a fraction** (`fraction`), below, its parts never reaching over another bar ("y" over x^{½}: no numerator of the ½);
5. **a radical** of a √ glyph ending within `SURD_GAP` (0.4 em) of its start: what lies under the vinculum down to the
   sign's foot, its index the script-size glyphs at the sign's upper left, on a glyph sign or one drawn as line art
   alike, never a step's number ("•² √27").

A bar that is none of these is left for the later claims (an underline is claimed as a decoration, a figure's line by
the figure).

**A fraction's parts** (`barParts`, `firstLine`, `joinedRows`):

- the **numerator** is what stands above the bar with its baseline within `NUM` (1.1 em) and its ink ending above the
  bar (a script's descender may cross it, `DESCENDER` 0.3 em: "[I₂]_cyclohexane"), with what is on the row of a tall numerator and the scripts on the page line of a base in reach however high (`onBaseLine`: e^{3x}'s x); of several rows, those going up from its own row each within `LINKED` (0.75 em) of the last, or with another bar
  between (a root's fraction), and within the bar but `OVERHANG`; a line of text over it running on past the bar is
  not its;
- the **denominator** is what stands below with its baseline within `DEN` (1.5 em), or its row's ink starting within
  `DEN_GAP` (0.5 em) under the bar, its row's scripts by their page line with it (tall brackets and a power push its baseline down, R₁'s 1 lies past the reach of its own size); only its first line (full size by what stands
  right under the bar, `UNDER_BAR` 0.5 em) and what reaches into it, no bracket of the next line, larger and not tall;
- a glyph as large as the parts printed through the bar (`crossed`: `CROSSING` 0.3 of its height clear each side) means
  no fraction: a scale's tick through its number, the numbers over and under it no parts;
- a construct within `HUG` (0.5 em) over or under the bar is its part however far its baseline (a root under a bar),
  and brings its row;
- each part takes the scripts of its glyphs (`raised`, `withScripts`), a digit as large as its letter `FULL_POWER` (0.5 em) up too, though they run past the bar ("× 10³" ending a
  numerator), but never a glyph hanging from another bar, a stop or comma, or the middle of another's run (a word's next letter, e^{sin x} under dy/dx);
- the row under the bar running on past its end over a sign on its own baseline, `RUN_PAST` (0.5 em) on at most, means no fraction (`runsPast`): working under a rule, a long division's;
- so does a line under it that stops inside a word (`cutsWord`: the next letter within `WORD_SPACE`, 0.06 em, on its baseline: "nucl" of "nucleotides" under an underlined word);
- a part `OFF_CENTRE` (0.3 em) or more off the bar's middle was typed there, and keeps its place by a kern (`offCentre`, latex.ts), while that stays within the bar;
- a `?` is a part as a letter is;
- a part runs on along its row only over what lies on its side of the bar, stopping at a relation, an operator sign,
  a product's dot, a bracket piece, a big operator or a mark (`extent`), over gaps of a word space at most: 0.4 em, or
  its line's own word spaces (between letters, `WORD_GAP` 0.15-2 em: their median and 0.1 em), so a justified line runs
  on past an underlined word (AH Physics 2017 MS Q9's "interfere (to create", 0.67 em apart, was a numerator over
  "minima)."); another bar beside it within `SIDE_BY_SIDE` (0.5 em) of height keeps its own parts.

**The bar is no fraction** when: either part is empty or holds no letter or digit; it is an arrow's shaft (`headed`),
runs on into another rule (`runsOn`), is Word's underline of a raised run (`raisedUnderline`, as `underline`) or meets
an upright rule or hanging shape (`joined`); it is a piece of an underline broken at its spaces (`pieced`: another rule
at its height within an em, the underlined line running on over the gap); it underlines text or rules a table (`ruled`:
it cuts through the descenders of the line on it, or spans that line exactly within `EXACT` 0.03 em while the next line
starts flush with it and stops `SHORT` 0.3 em of its end, with no row standing at its axis beside it; or a part holds a
gap of `COLUMN` 1.5 em, a table's columns); a level rule lies between it and a part, running past both its ends, a
table's rule between two cells (`celled`: N5 Applications 2026 MS Q6's bold 29·9, underlined in its cell, had read as
the numerator over the next row's 24·4; a nested fraction's bar or an overline stands within the bar's ends); a part stands past the bar by more than `OVERHANG` (0.25 em, at least a
point); or the bar is longer than its widest part by more than its slack (1.5 em; for a fraction of small type, between
0.6 em and 1.5 em by 1.5 times its widest part: two labels over and under a long line are a structural formula's
numbers). A fraction whose largest glyph is under the script share of the text's size is `small`.

**Tall brackets** (`delims`, `pairs`, `fence`, `fenced`):

- a pile's brackets go where they printed, ink to ink (`inRoom`): the pile is typeset in its own faces (`facesOwn`, house
  letters wider than MathJax's serif), drawn, and each bracket kerned by what its ink stands off from the print's, from
  `PILE_ROOM` (0.1 em); a pile alone in its formula takes the printed bearing outside its brackets too, so what follows stays;
- a tall bracket is a stack of bracket pieces ⎛⎜⎝ ⎡⎢⎣ ⎧⎨⎩ (`stacks`: a piece continues the stack at its x within 1.5
  pt whose foot it starts at, from 1.5 em above to 0.5 em below; a foot continues its bracket's top with no foot yet
  however far below, nothing of the bracket between: Higher Mathematics 2023 scheme Q8's ")", its top and foot 14.1 pt
  apart, read as two, drew a ")" under −2), a bracket glyph whose box is `TALL_GLYPH` (1.3) times
  its size, a bracket glyph in a maths or Symbol face printed stretched upright `STRETCHED` (1.05) times more than the
  median of the glyphs it stands among (MathType's fence template draws its normal glyph stretched; a line printed
  scaled as a whole is not), or a drawn modulus bar `TALL_BAR` (2 em) tall; a mark's brackets are the text's;
- brackets pair as they nest: each closing one with the nearest open one sharing half its height (a bar closes the
  open bar it faces, else opens);
- what a pair holds is a **matrix** where its full-size items fall in two or more rows (baselines more than
  `MATRIX_ROW` 0.5 em apart) and a gap of `COLUMN_GAP` (0.4 em) runs down every row, not a binary sign's in a cell (`joinsCells`: as much room after the sign as `BINARY`, 0.7, of the room before it; a unary one hugs its digit, "0 −1 −1"), or upright rules half its height
  separate columns (an augmented matrix); a **pile of working** (`rows`) where its rows have no such columns, or a bar
  between rows belongs to no item; else one line (a **fence**). A bracket with no partner is a `delim`.

**Big operators** (`limited`, `tallIntegral`, `rows.ts` `limitsOf`, `sideLimits`):

- MathType sets a big operator at `DISPLAY` (1.5) times its line's text, so the operator's em for its limits is its
  size over 1.5.
- **Centred limits** are the nearest rows over and under the sign within `LIMIT_REACH` (0.3 em) of its top or foot,
  centred on it within 0.1 em; a limit wider than its sign runs on (`LIMIT_RUN` 0.3 em, `NAME_RUN` 0.4 after an upright
  letter: "ln 3/2") while it stays centred within `LIMIT_CENTRED` (0.3 em). A side holding full-size type is the next line, not a limit.
- Type at the line's size (`besideSign`, `FULL`) or the text's, running wider than `LINE_RUN` (2) times the sign, is a
  line's (`linesRun`), over or under it or beside it: the next line's "−4cos" under a ∫ set at twice its text, a
  denominator at its foot. One no wider is a limit at any size (a typed 0).
- With no centred limits, **limits beside the sign** (MathType's tall ∫ with its limits at its top right and foot) are
  script-size items starting within `SIDE_LIMIT` (0.5 em) after its ink, with nothing of the integrand before them, the
  upper one's middle in the sign's top third (`SIDE_THIRD`) and no more than `SIDE_PAST` (0.5 em) above it, the lower
  one's in its foot's, each short of the sign's other third; never a bracket's pieces or a free bar's part. Full-size type on a
  side is no limit: a fraction's denominator at the sign's foot (`∫6/(x+5)^{3/2}`). They print as
  `\nolimits`.
- A **tall integral of pieces** ⌠ ⎮ ⌡ stacked at one x (1.5 pt), each starting −0.6 to 0.5 em from the last one's
  foot, is one ∫ at 1.5 times the pieces' size, marked `pieces`; an extender ⎮ at the stack's x within its span is its
  own, however far its box overlaps the top's.
  A thing over an unbuilt bar's span, its nearer edge within `BAR_PART` (0.7) of an em of the bar, is the bar's and no limit
  beside it: a tall numerator's middle stands far off its bar (2026 Mechanics scheme Q12's "x²/2 − 3x").
- A big operator larger than its line's text by `BIG` (1.2) that no construct took takes its small limits in `rowOf`
  (`bigOps`), so its limits never set the line's size.

**Arrows** (`labelled`): a head with the extenders ⎯ set end to end with it (`growRun`) takes a label over and under:
the nearest row whose baseline lies 0.3 to `ARROW_LABEL` (1.5 em) from the arrow's, centred within the arrow's span,
nearer than `TEXT_APART` (0.8 em) or wholly within an em of its ends, and never another formula's scripts: what stands
over or under the arrow is no row of powers, its line's powers beside it aside (old AH Mathematics 2015 scheme Q10's
"goes to" over its arrow between e⁴ˣ and 2e⁸, refused for them and lost). A head with no label is an
ordinary glyph.

**Vectors** (`overArrows`, `vector`): MathType's head and extenders end to end, in any face (an unnamed subset's too), or Word's stretched arrow, its head and U+20D7s overlapping along it (old Higher 2013 scheme's AT→), over glyphs less than 1.2 em under them;
or one arrow in another face, or drawn, as wide as two or three capitals or italic maths-face letters under it and their subscripts (within 0.3 em each end, a stop or a
modulus's bar beside them no letter, and a stop over the gap parts them from the letter before: `OB.OD`; a maths face by its family, so the old schemes' Times counts). A vector, like an overline, stands on its body's baseline,
its mark only over it (`onBody`): the middle of arrow and letters is no axis a row can be found from.

**Homes** (`axis.ts` `homeOf`): a construct is centred on its axis, and the text beside it stands on a baseline under
that axis. Its row is the one beside it (within the widest word space and half an em) whose baseline lies `HOME` (−0.1
to 0.7 em) under its axis, preferring a row not all brackets, then one not at a script's size, then the one nearest
`AXIS` (0.3 em) under the axis. A fraction whose numerator stands on a row's baseline (within `WORD_NUMERATOR` 0.1
em, its bar within `UNDERLINED` 0.25 em under the numerator) is Word's (its numerator typed in the line and
underlined) and set in that row. A construct set small against a row beside it, in that row's band, is its script,
unless it is a bar's part (within `PART` 0.5 em of it). With no such row, its own rows inside it (within `OWN_ROW`, 0.45
em under a bar) or a line `AXIS` under its axis. `homeless` gives a construct with no row the row of a construct set
against it, measured to what stands on that row: a power between them is no gap ((3x)^{8−r}(−2/x²)^r). A construct whose
row a wider one took after it is homed again; a vector or an overline, standing on its body's row, which it took itself,
stays on it where that finds no row (letters printed on a line of their own: N5 Mathematics 2025 scheme Q15's GF, homed
by its middle half an em high; Higher Mathematics 2021 Q13's QD finds its sentence's).

### Rows and scripts (`rows.ts`)

`rowOf(items)` turns a line (or a construct's part) into atoms:

- **Its size and baseline** come from its largest glyphs (those `MAIN`, 0.9, of the largest), never from what MathType
  scales to what it holds (brackets, big operators, radical signs, pieces: `sized`) unless the line has nothing else;
  where its largest glyphs stand on two baselines with none above another, its first one's (a script's script MathType
  set as large as the script).
- **Levels**: a glyph under the script share of the line's size is raised (1) or lowered (−1) by where it stands; a
  full-size glyph off the baseline by `RISE_FULL` (0.15 em) is too, but a bracket, a "·", a relation, a big operator, or a sign
  less than `RISE_SIGN` (0.3 em) off and on no script's baseline (Symbol's + set high among a Word face's: old AH 2015 Q2). A full-size glyph nearer
  the line than the smaller script before it is back on the line (`log_e 6`, its 6 0.18 em low), and so is a sign leading
  what stands on the line (Word's `e^{−0·2t}`, its − smaller and high), and dots within `RISE_FULL` of it.
  Small letters and digits right after a letter on its own baseline, no larger than `LEVEL_SUB` (0.75) of it, are its
  subscript ("T_kelvin": `levelSubscripts`). A small construct whose axis stands `RAISED` (0.45 em) over the baseline is
  an exponent, `LOWERED` (0.1 em) under it a subscript; so is a fraction its size leaves in doubt, its digits under
  `MAIN` of the line, that stands `RAISED` over it after a base (old Higher 2014 scheme Q5's (3t+4)^{1/2}, its digits
  10.02 pt on a 12.3 pt line). A big operator stands at its operand's level (`e^{∫…}`), but before a prescript, whose letter is on the line (∑ ¹³C_r). A drawn bar across the line's baseline is on it, whatever the size of what it stands beside (`|ᵥ r_P|²`).
- **Scripts attach** to the base just before them when it ends within `NEAR_BASE` (0.6 em); a sign MathJax spaces, an
  arrow, a slash or a comma takes none, so scripts there wait for the next base as its **prescripts** (a nuclide's
  ²³⁸₉₂U). A prescript running on under its base continues the stack ("⁰₋₁e"). One with no letter to stand on, a
  bracket, a digit or the row's end, is the base's before it, however far.
- **Fractions on a drawn slash** (`slashed`, a candidate like any other, sized by its parts and any root in them, so a
  root is built first and a bar over the whole after): `caseParts`' full-size parts, constructs too, each with what runs
  on from it along its line on its side of the slash. A root's radicand of lines of one size is a pile (`radicand`:
  "crop / yield"), a smaller line being scripts.
- **Case fractions** (`caseFractions`): a small digit raised at a slash's upper left and one lowered at its lower right
  ("½"), or full-size letters raised and lowered `CASE_APART` (0.4 em) apart round it, are one `case` atom.

### Lines for the formula pass (`lines.ts`)

`linesOf` puts the glyphs no construct took on their page lines, each construct on the line of the row it sits in, and
each drawn character on the line whose glyphs share its baseline. Then:

- `reattached`: a line of scripts alone (the page attached them elsewhere: a numerator over them, a label's row in
  the next column), small constructs among them (an exponent or a limit holding a fraction, e^{−⅔x}, a raised fraction
  measured from its foot, what stands on its axis beside it too; none with words on the line, none a big operator stands against), joins the nearest base by the script relation of the text stage (`text/rows.ts` `SUP`, `SUB`,
  `NEAR`); a tall bracket's scripts follow it, may reach its top and foot, and are smaller than the glyphs of its line, whatever its own (a bracket is tall to span lines, not set larger: the label at the text's size beside a brace,
  AH Biology 2019 Q4 (b)'s "both required / for channel / opening", is none of its scripts; (dy/dx)² is one, its bracket's glyphs a fraction's). A line's lower half of a stack (`STACKED_SUB`) is a prescript's, `PRESCRIPT` glyphs at most: the small line under a step's number is none.
- `operatorsJoined`: a big operator alone on a line, with its limits or without, joins the line whose items start
  within `OP_NEAR` (0.5 em) after it, on a baseline its height spans.
- `bridged`: lines on one baseline (within `SAME_BASE`, 0.1 em: MathType sets its object a little off the text's)
  where a construct leaves no gap of `APART` (3 em), or where a line of brackets runs through the other, are one line (old AH 2013 scheme Q10's |(x − 1) + iy|², its brackets a third of a point off its letters).

### Which glyphs are maths (`kindsOf`)

Each item of a line gets a kind:

| Kind | Items |
|---|---|
| seed (makes a formula) | constructs; glyphs with an accent or a cancel; drawn brackets and bars; tall bracket glyphs; big operators (one with nothing of its own stays text: a column's ∑); a maths-role glyph that is italic or in a face only formulas use (Word's equation font, a Greek face, MathType's anonymous fonts); a Symbol or MT Extra bracket piece or character sqa-font lacks; italic seeds; stacked scripts |
| maths (joins at either end) | other maths-role glyphs (upright Times letters and digits) |
| between (joins only between two formula glyphs) | spaces and . , ; :; other Symbol and MT Extra characters (MT Extra a symbol face as Symbol is: Word inserts from both into text, N5 Chemistry 2015 Q5's equation's ⇋, AH Chemistry's state "(ℓ)"); digits and the signs `= + − - – × ÷ / ( ) [ ] · ∙ ⋅ . , : < > ≤ ≥ ≈ ± ∝ → ← ⇒`; a function name of the text face just before maths ("name": spaced as an operator) |
| object (joins at either end, makes no formula) | on a line of an equation object that holds a formula: what would be between, a name or none, a word, a mark, a stop or a quotation mark aside |
| none (text) | everything else; quotation marks; a scheme's marks; upright maths-face words of two letters or more set apart by spaces that are no function names (MathType's text style); a word set letter-spaced, `PITCH_LETTERS` (4) letters or more at one level and size a pitch apart, its gaps alike within `PITCH_ALIKE` (0.05 em) (`pitchWords`: Higher Environmental Science 2019 Q7's map label "M e d i t e r r a n e a n") |

- **Equation objects** (`inObjects`): what was printed as one thing ([1_reading.md](1_reading.md#equation-objects)) is one
  formula on its line, in whatever faces: a formula's line of an object takes its digits and signs, a letter, a function's
  name and a name in capitals (`BC`, `SIQR`) as `object`, so `80 000 ÷ 0·85³`, `61 = 40 + 23 cos x` and `tan²x cos²x = sin²x`
  are not cut where their faces change. A word (`wordsOf`: two letters or more, no function's name, set against its letter or not, `cosB`, no name of two or three capitals
  but `AND` and `OR`, an abbreviation's stops with it, not two letters with a script on the last, `Be⁻ˣ`) still parts two
  formulas, as in a line of text ("(sin x)² and (cos x)²"), and a word's script stays with it (`Midpoint_AB`), and the gap a formula reaches over is the same, so an
  object's columns stay formulas of their own at their places. An object only widens: nothing of it starts a formula with
  no seed on its line (a line of its digits stays text), and a formula still runs on past its edge as read.
- **A script word** (`scriptWord`): three letters or more at a script's level, no function's name, is no script of a construct it
  follows: a line of text, not the fraction's subscript.
- **Italic products** (`italicProducts`): an italic word of the text face, `PRODUCT` (3) letters at most, set within
  `PRODUCT_ROOM` (0.45 em) after a formula's item, a digit, a closing bracket, a sign or (two letters) a slash, is a product of letters, a seed:
  `∫ … dx`, `V = IR`, `+ Cxe³ˣ` (old schemes, Word's italics, no equation editor), its scripts with it; never one of `SMALL_WORDS`
  or `UNITS`, nor a word's shape (`SAID`: "tie", "lac", "pos") but a power's base after a sign (`= ka^x`), and "at" only after a
  sign (`v = u + at`).
- **A mark after a formula** (`markAfter`): a digit in the text's face closing a line, after a construct, a closing bracket or
  a script in another face, no sign at the construct's end and no function's name under the script, is a scheme's mark, the
  text's, whatever object the page's clip puts it in (AH Physics 2017 scheme Q6's `… / 4πr²  1`; not `(p =) 4`, nor `log_a 9`).
- **Italic seeds** (`italicSeeds`): an italic run of the text face is maths where it is one letter inside upright text,
  or a formula of letters and digits joined by `= + − - × /` (no word of three letters). A part referred to by its
  question's number is no maths: a letter between brackets right after a number on the line ("QUESTION 14(b)", the
  old papers' labels in italic).
- **A construct among scripts** (`homeOf`): with only a row of scripts in reach (its neighbour's own row gone into that
  construct), it takes the line those scripts stand on: the construct beside it, or the row they start from
  (`(2x²)^{16−r}(−1/x³)^r`, `e^{5x² ln x}(…)`).
- **A space set back**, its middle on the next glyph (`markSpaces`: Word's `3·08`, `× 100`, the space box on the 8), stops no formula, and
  spaces what follows only across a word's gap, `THIN_GAP` 0.15 to `WORD_GAP` 1 em (`26 000`), and no sign, which has its own.
- **Runs of scripts** (`scriptRuns`): scripts on a line more than `RUNS_APART` (3 em of their size) from all else on it are
  a line each, so each finds its own base: powers on a step bullet's line, of brackets that different formulas end in.
- **Stacked scripts** (`stacked`): a superscript over a subscript (text cannot stack) and the base touching them,
  before or after (²³⁸₉₂U, ⁴₂He), within `STACK_TOUCH` (0.25 em), an element's second letter too.
- **Function names** (`functionWords`): a word of `FUNCTIONS` (sin, cos, tan, sec, cot, csc, cosec, sinh, cosh,
  tanh, arcsin, arccos, arctan, log, ln, lg, exp, lim, max, min, det, arg) in the text face, no letter set against it
  (`TOUCH`: "i sin θ"'s i 0.37 em off is no letter of it), followed within `FUNCTION_ROOM` (0.3 em) by maths, is a
  "name": "between", taken only inside a formula, with an operator's room before it. min and max never are: they are
  words and units in the text ("l⁻¹ min⁻¹").

A formula needs a seed, or two maths glyphs (MathType's "3.00 × 10⁸" in upright Times). So one Times glyph alone (a
unit's Ω) is text, and "where v = 3·0 m s⁻¹" makes only v maths. Chemistry equations typed as text (letters in the
text face, subscripts as small text, the chemistry society's arrows) hold no seed and stay text runs.

### The extent (`span`)

From each seed or maths item, a formula's span:

- **grows right** while the gap to the next item is at most the document's widest word space (plus `OPERATOR_ROOM`,
  0.35 em, beside a sign MathJax spaces or before a function name, which TeX and MathType space as an operator: old AH
  Mathematics' schemes leave 0.37 em in "i sin θ"; plus the width of one space glyph of a maths face, MathType's own) in the
  larger size: seeds, maths items and a script right after the last join; a "between" item joins only where no space
  came since the last formula glyph, or where the formula has ended on a sign and this is what the sign acts on (`awaited`: a
  number, no word's start, "+ 3CO₂"; a minus): "x = 41", its "=" taken, not "v = 3·0" in a text face, its "=" left; anything
  else ends it, but that a function's name it has ended on takes its argument in the text's face (`argumentEnd`: `sin A`, `cos DEF`, a
  Greek letter). Signs in the text's face it ends on (`ACTS`: those MathJax spaces and the product dots; a formula face's sign is the
  formula's, "x=" before a word), where it stops at what they act on
  (a letter, digit or opening bracket the text keeps; never a word's start, two letters set together: "x-axis" keeps
  its hyphen), are the text's with it: N5 Engineering Science 2024 Q12's
  "(Ā + C)", its "+" set against the barred A with no space and the C a text's letter, was a formula "Ā+" beside the
  text's C; at a line's end or before a wide gap a sign stays (a formula broken over lines). A sentence's stop at its end is left out, after a number a sign took past a space too ("x < 2."). **Weight:** a bold
  digit or bracket on the line joins a formula only where the formula's letters and digits (not Symbol's signs) are
  all bold too: the schemes print their marks in bold beside formulas set in regular weight ("(1)", "(1),(1)", old AH
  Mathematics 2011's "1M"), and old schemes reprint a question in bold, its formulas bold throughout ("y = −2, x = 3.");
  a formula of signs alone has no weight and takes none, but a number is never split ("5∙4", its point Cambria
  Math's).
- **reaches back left** over what is set against its first item: the digits of a number, a script's base, a prescript
  (a script nothing before it claims: its base, the scripts between them its too), a
  stacked script, a "between" item touching it (`TOUCH`, 0.15 em: "−9.8", "(2×"; a bold mark by the weight rule only), or a sign in a formula face within
  reach of a construct or a formula-face glyph (MathType's "γ = [fraction]"; never a text face's "=" before Word's
  formula); and over a function name before it within `FUNCTION_ROOM` as one inside a formula is taken ("cos θ" at
  0.16 em, "sinθ", "sin⁻¹ x": `functionBefore`; min and max only set against it); and over the letter, or closing
  bracket, a prime at its start is set against (`primeOn`: old Higher 2008 scheme Q6's A′(t) and old AH 2007 scheme
  Q6's italic xf′(0), left in the text): a letter of its own, a maths or an italic one, never an
  upright word's last letter, whose quote opens a formula (AH 2024 scheme Q4's "of 'y = …'").
- **leaves a step out**: a scheme's step, a bullet with its number after it in small digits ("•⁴"), is the text's in
  any face (2015 Higher's numbers are Times); a bullet alone is a sign ("a • b"). A bullet off the formula's line counts
  too (`stepByBullet`: the number's first digit within half a bullet of its right, within a bullet's height, as the
  constructs' and axis' page-pool tests take it), the number's digits smaller than the line's text, never the bullet:
  Higher Mathematics 2015 scheme Q5's •⁸ under a formula set 5 pt up, Q8's •⁶ the bullet's own size; 2017 scheme
  Q10's full-size "0" by its bullet stays the formula's.
- **closes its brackets**, round or square: it runs on to close a bracket it opened; a bracket it cannot close is the text's
  ("563×10⁻⁹(m)"); a bracket it closes, with only the text's digits, signs and spaces between ("(16)^{3/2}", "[(3 – 2x)"), is taken; the text's brackets round a whole formula
  ("(s–t)") are left out; it never ends inside a number.
- **never ends at a drawn modulus's opening bar**: a line's drawn bars pair in order (`drawnCharacters` keeps only bars
  with a partner on their line), and a span ending at an opening one runs on to its partner over maths or a lone
  letter, never a word (a cell diagram's bars, old AH Chemistry 2010 Q23's Ni | Ni²⁺(aq) || Cu²⁺(aq) | Cu), then grows
  on from there (`partnerOf`); one holding more than its bar stops where it does (Higher Chemistry 2016 Q12's bonds
  beside its carbons' ① and ②, read as bars): old Higher Mathematics 2010 scheme Q4's |k| > 1, its upright k a text's letter, and old AH
  2013 Q13's |f(x + 2)|, its bar 5.6 pt off the f, were each two formulas.

### The record (`record`, `formulaSize`)

A formula's glyphs are its items' and its constructs' (accents too); its drawings its constructs' and its glyphs'
(drawn characters, cancels, rings); its box all of them; its typed spaces are marked (`markSpaces`). A function's name
read in two faces (an outline reading guesses each letter's) is set upright unless every letter of it reads italic
(`functionFaces`: the name starts a run of letters touching at one level, the longest wins): AH Mathematics 2023
scheme's s\mathrm{in}, l\mathrm{n}y, ta\mathrm{n}^{-1}. Its **baseline** is
the median baseline of its items at its lead item's level (its largest full-size glyph's, or its first construct's),
big operators left out. Its **size**, the size its LaTeX is set at:

- the median size of its maths-face letters on its line (never a scaled glyph, a level subscript or a big operator),
  those within the script share of the largest; with none on its line, its constructs' full-size glyphs';
- a line of brackets and dots alone whose constructs are small, a power's: its brackets' size ("(...)^{½}", Higher
  Mathematics 2015 scheme Q8, never its power's digits; a lone point is no measure: N5 Applications 2018 scheme Q8's
  15 pt ⋅ among 11 pt digits);
- else its stretched brackets' size (a mark's digits in MathType's stretched brackets: "(1)");
- else its numbers' size over `number` (MathType sets numbers at 11 pt in 12 pt maths);
- a big operator alone at full size: its size over `DISPLAY`;
- a case fraction of small text-face numbers no larger than `CASE` (0.85) of the text's size, in a line of text: the
  text's size over `number`. Text-face is the glyph's role: the document's body face is text, so an old paper's Times
  digits are (old AH Chemistry 2015's ½N₂, read from outlines), MathType's Times digits in a modern paper not.

## LaTeX

`print(tree, baseline, {size})` (`latex.ts`) is one walk of the tree giving `{tex, expect}`. It runs once per formula
where the formula is claimed; the run, the maths check and the export share it.

**A line** (`Printer.line`):

| What | Printed |
|---|---|
| an italic letter | the letter (a variable) |
| upright letters | one word: a function name `\sin` (MathJax's own) or `\operatorname{cosec}` (`min`, `max` and `det` so too: TeX's would set a script over them in a display); names run together as MathType sets them ("lnsin"); a name printed with a gap in it, the letters on both sides spelling it, one name, its gap a kern (`\operatorname{cos\kern0.13em ec}`, typed against its argument `\mathrm{t\kern0.08em an}`: no pitch parts it from "rad s"); a word of three letters or more `\text{}`, else `\mathrm{}`, an apostrophe between its letters, within `APOSTROPHE` (0.15 em) of the next, its own ("candidate's"); a letter with scripts `\mathrm{m}`; a name set against what follows (within `TYPED`, 0.03 em: typed text, Word's "mg sinθ") `\mathrm{sin}`, unspaced |
| a quote | one opening the formula and the next closing it (set against no prime, before no bracket or letter): `\text{'}` each ('5x', 'f(3)' = …); any other ' a prime |
| upright Greek | `\mathrm{λ}` (lower case); italic or capitals as the letter |
| bold | `\boldsymbol{}` (italic) or `\mathbf{}` |
| a symbol | `SYMBOL_TEX` (× `\times`, → `\rightarrow`, ° `^{\circ}`, √ `\surd`, " `\text{"}`, an orbital box's harpoons…), else the character |
| a long arrow | an arrowhead after a shaft of extenders ⎯ (Symbol draws long arrows in pieces): `\longrightarrow`, its extenders left out |
| a dot between operands | MathType's Symbol ⋅: `\cdot` (its operator dot), `{\cdot}` where set tight against both neighbours (a point); Word's Cambria Math ·: `·`; a text face's point between digits: `{·}` |
| a point | "." or "·" with a variation selector chosen by its printed step to the next digit: the one whose advance is nearest (`STOP`: the house 0.302, Times New Roman 0.25, Trebuchet MS 0.367 em; `MIDDLE_DOT`: 0.367, 0.333); none where it is its face's own |
| a dash | a minus, but a dash within `TIGHT` (0.08 em) of both neighbours, or ending the formula against what it follows, joins names: `\text{–}` or `{-}`, unspaced ("s–t", "x-axis") |
| a gap | wider than `QUAD` (1 em): `\quad`; wider than `SPACE` (0.22 em), or `WORD_SPACE` (0.06 em) wider than the row's upright letters' pitch, the median gap between them, or, in a row whose letters run over each other's boxes (`FLUSH`, 0.02 em: its boxes are not their advances), that letter's own where it recurs (a word's letters set apart alike stay one; every t of "reflectivity" too), or a space character printed (typed text), between two operands, a construct among them (a gap before a fraction is a space, as before a glyph): `\ `; none beside a sign MathJax spaces, before a prime, or beside a function name (MathJax spaces it); a sign opening the formula keeps its printed gap (`spaceOf`, one rule for lines and scripts) |
| prescripts | `\prescript{sup}{sub}{base}` (mathtools: set flush right against the base, as the papers print nuclides); before nothing `{}_{sub}^{sup}` |
| a construct | its node (table above); a bracket pair's scripts on the bracket (`\right)^{2}`) |
| a bracket pair | `\left( … \right)`, printed empty with a `\kern` as wide as its gap; printed taller than it holds (`TALLER`, 1.25 times its ink, and `STRUT_MIN`, 1.5 em) with a strut of its height, MathJax stretching only to what it holds: Word sets a fraction low of the axis and reaches its foot both ways, and a pair's scripts stand on its height |
| a lone tall bracket | the fixed size nearest its height; past `PAST_BIGG` (1.25) times TeX's largest, `\left\{` with a strut (a brace down three lines of working) |
| a fraction in a pile | `\tfrac`: `gathered` and `aligned` set their rows in display style, a `\frac` would draw full size |
| a caret | `\caret` (`mjtune.js`): TeX's `^` is a script's sign ("^3 → +7") |
| a modulus bar | a printed one `\vert`; a drawn one `\|`, or the fixed size nearest its printed height (`\bigl\|` …); a double one, two strokes under 0.3 em apart, `\|` so (`doubled`: a closing bar double only if its opening was, so \|u\|\|v\|'s middle two stay two) |

A gap is measured from where the glyph before reaches: its ink where that runs past its box (an italic f's 0.19 em
overhang is no typed space before a bracket).

**A script's row** (`chars`) prints its letters as words (`\mathrm{max}`, `\mathit{eff}`), a function name an operator
only with an operand after it; its gaps by the line's rule (`spaceOf`), except that a sign's printed gaps are kept
(TeX spaces no sign in a script's style: "r = 1" under a Σ, "k + 1" as an exponent); a row with scripts of its own is
printed as a line.

**Constructs**:

- **Fractions.** `\dfrac` where both parts' largest glyphs are at least `SMALL_PARTS` (0.85) of the formula's size
  (digits counted at their size over `number`; a fraction inside counted a script level up), `\tfrac` such a fraction
  set as a script (a power, ); else `\tfrac` where it is
  set as a script with letters or digits at least `TFRAC` of the size (TFRAC is (s + s²)/2 of `style.json` `script` s,
  0.55); else `\frac`. Word sets a text fraction's parts larger than its scripts (0.73 against 0.63), so the cut is not
  the script share.
- **Piles.** Rows aligned as printed: left ends alike (lines of working, and a tie) → `aligned`, each row after `&`;
  middles alike → `gathered` (a choice of words in tall brackets, centred); right ends alike → `aligned` without `&`.
  A row printed further apart than MathJax's `PILE_PITCH` (1.3 em) or its ink with `PILE_GAP` (0.3 em) between, by
  `PITCH_KEEP` (0.05 em) or more, gets its own `\\[x em]`.
- **A bracket with no partner, a drawn bar**: the fixed size whose drawn height is nearest the printed one: plain,
  `\bigl`, `\Bigl`, `\biggl`, `\Biggl`. The heights are MathJax's own, measured once from the tuned font
  (`mathjax.ts` `drawn()`: "[" 0.875, 1.2, 1.623, 2.047, 2.47 em, the plain one its traced glyph's, the rest built from
  its pieces; "|" 0.8, 1.199, 1.621, 2.044, 2.47), so a regenerated `glyphs.json` cannot leave them stale.
- **Big operators.** `\mathop{<style>\int}` in the style whose drawn height is nearest its printed one by log ratio:
  `\textstyle` (measured: ∫ and ∮ 1.188 em, ∑ and ∏ 0.954), `\displaystyle` (measured: the `glyphs.json` large
  operators', ∫ 1.526, ∑ 1.26, and Termes's ∮ 1.694), or `\large` to `\Huge` on `\displaystyle`. `\limits` for centred limits, `\nolimits` for limits beside it.
  A ∫ printed in pieces is drawn in pieces, `\tallint{em}` at its printed height (a macro of `mjtune.js`: a stretchy `mo`,
  as a tall bracket). Scaling the 18 pt sign to that height scaled its stroke too: 2.4 pt at the middle, tapering, against the
  print's even 1 pt stem. Its box is its pieces' (0.686 em, not Termes's 0.8). What follows stands 0.2 em from that box
  (92 of the modern papers' 105 stacks), whatever it is: `{}` makes TeX's space after an operator the same for every atom,
  and the `\kern`s make up the rest, a fraction's own gap counted; centred limits stand 0.04 em right of the box's middle;
  limits beside it start at its right edge (`tallGap`, `TALL_GAP`, `latex.ts`). A ∫ printed in Symbol under the display size is
  Symbol's own at its printed size, `\symint{size}`; Termes's text-style one is left to the old schemes' Times-like ∫.
- **Arrows with labels.** `\xrightarrow[under]{over}` (`\xleftarrow` for ←); a label printed at least `FULL_LABEL`
  (0.8) of the arrow's size gets `\textstyle`. Its labels' sizes are not checked (MathType sizes them its own way).
- **Matrices.** `pmatrix`, `bmatrix`, `Bmatrix` or `vmatrix` where the two brackets are a pair; with separators, or sides no
  environment draws, `\left(\begin{array}{c|c}…\end{array}\right)`, braces as `\{` `\}` and a missing side ".".

## A formula's own settings

`settle(f, page, style)` (`run.ts`) runs where the formula is claimed, while MathJax runs in the worker (without it, as
in a tool that does not start MathJax, the run stays as read). It measures `settingsOf` (`settings.ts`), typesets the
formula once in its document's style with them, fits its spacing on that typeset (`spacingFit`), and writes what
differs from the style on the formula's run. Every copy of the run carries them.

`settingsOf` pairs each printed glyph with its `expect` (its place and share) and measures (each to two places, the
maths cache key's precision: runs alike to it are one drawing):

| Setting | Measured from | Kept on the run when | MathJax draws |
|---|---|---|---|
| `ss` | the median share of its first-level scripts' letters and digits (a digit's over `num`), a big operator's limits and a root's index left out | it differs from `style.json` `script` (0.6621) by more than `SS_KEEP` (0.02) | its scripts at that share |
| `ss2` | its second-level scripts' share of the formula's size (a fraction's part under a script is a level deeper, as MathJax sets it: `levelOf`) | it differs from what MathJax draws without it, `ss`² but no smaller than `SCRIPT_MIN` (its scriptminsize, 0.4), by more than 0.02 | its second-level scripts at that share |
| `num` | the median share of its digits on its own level, outside fractions, limits and indexes; with none there, of a display fraction's (`PART_SHARE`, 0.8 of its size at least) | it differs from `number` (0.9167) by more than `NUM_KEEP` (0.03) | its numbers at that share (1: as large as its letters, Word's) |
| `digits` | `"serif"` where most of its digits print in a serif face (Times, Word's equation font) | so | Times New Roman's digits (`glyphs.json` `serif`), else the house font's |
| `letters` | `"sans"` where most of its upright Latin letters print in a sans face | so | the house font's upright letters (`glyphs.json` `letters`), else Times New Roman's |
| `word` | `1` where most of its letters and digits print in Cambria Math (Word's) | so | its digits and italic letters on Cambria Math's printed widths (`advances.json` `word`, `tools/word_widths.py`), the drawings as they are: a far wider face than Times (x 0.532 em against 0.444, every digit 0.554), and the digit and the letter after it stand flush in print, so a width and no spacing fits it. Signs and brackets keep their own spaces. MathType needs none: its letter stands flush after its digit, on Times's widths |
| `vec` | the median printed height of its vectors' arrows' ink, em (none where it has a labelled arrow): MathType's 0.14 (510 of 750 measured, in pictures and fonts, top 1.03 em over the baseline), Word's 0.24, a drawn or Symbol arrow's 0.55 (top 1.4) | it differs from MathJax's 0.5 by more than `ARROW_KEEP` (0.05) | `\overrightarrow`'s head that tall on a shaft of `VEC_SHAFT` (0.04 em), always of the stretched pieces, its foot `VEC_RISE` (0.115 em) over MathJax's place: 0.88 em over the baseline, as printed |
| `arrow` | the median printed length of its plain arrows, no vector's, head and extenders by their font boxes, em (none where it has a labelled arrow: MathJax sizes those to their labels) | it differs from the tuned font's (an arrow's advance in `glyphs.json`, 1.6 with a shaft) by more than `ARROW_KEEP` (0.05 em) | its arrows that long; a labelled one at least that long |
| `sy` | the median vertical scale of its glyphs (their text matrix), not those MathType stretches to their content (brackets, bars, √, big operators and their pieces: N5 Physics 2018 MS Q8's "(W)" was drawn 1.3 times too tall) | it differs from 1 by `SY_KEEP` (0.05) or more | the drawing stretched to that height at its width |
| `dy` | the median of how far its glyphs print under (over: negative) where MathJax sets them against its baseline, what is stretched left out (tall brackets, big operators, what stands over a letter), so what moves apart cancels, its printed box's top and foot gone that way too (`offLine`, `maths/places.ts`): Word's fraction, its numerator typed on the line | `OFF_LINE` (2 pt) or more | drawn that far lower, its line's baseline where it was for the comparison |
| `rel`, `bin` | `spacingFit` | below | the space either side of its relations, and of its binary operators, em |

MathType's anonymous fonts count as neither serif nor sans (`pdf/faces.ts` gives them no look).

**The spacing fit** (`spacingFit`) works on the first typeset, without what stands over a letter (a vector's arrow is no
sign's neighbour, and is drawn in pieces, placed by its head). Where every place holds the same characters printed and
drawn, it takes each glyph's drift from the formula's first glyph (printed less drawn, em). Each relation or binary
operator on the baseline that TeX spaces moves what follows it by its space either side: a relation not set against
another, a binary operator between two operands. The least-squares change of the relation and binary spaces, held
towards the style's by a ridge (`RIDGE`, 1.0: as one glyph more where they are right), is kept where it is `KEEP` (0.03
em) or more, the space clamped to 0 to `MOST` (0.6 em). As TeX does, a sign after or before a comma is no operator. Each
full-size part (`FULL_SHARE`, 0.9: a display fraction's numerator and denominator) can be fitted too, each fraction's
part on its own, as the places' names are shared: a formula with signs on its baseline fits them alone, and with its
parts as well, and `nearest` (`maths/run.ts`) keeps the fit that draws it nearer its printed width, as a part's drift
runs through its glyphs' own widths. With none on the baseline the parts are all it has. A formula whose places differ
gets no fit (the maths check names it).

The run then holds, besides `tex`: `_f` (its formula's index on the side), `_ph` (its printed width, height and depth,
pt: the site's placeholder where a formula does not compile), `size` where it differs from its text's by more than
`SIZE_TOL` (0.05 pt), `eq` 1 on the scheme's side, and the settings above. A re-set text keeps its formulas at their
printed size ([5_assembly.md](5_assembly.md)).

## A document's equation style

The shared style (`shared/mathjax/style.json`) sets MathType's sizes, spacing and font parameters for every formula.
Each document's own style (`documentStyle`, `styles.ts`) is that style with what its formulas show it set otherwise:
where its parts stand and how its editor spaced its signs. Its cause is a real per-document setting: the equation
editor and its spacing preferences (MathType's are constant over the modern papers; the old schemes' authors set their
own; Word spaces otherwise).

**Measuring** (`measured`): every formula of the document is read from its pages (all but furniture) and printed; each
is typeset with its own settings in the style so far, and paired glyph by glyph by place (`places.ts`). A measure moves
the style only with at least `MIN_PLACES` (5) measurements and a median of at least `KEEP` (0.01 em); otherwise the
shared value stands. In order:

| Field | What is measured | Moves |
|---|---|---|
| `params` | each place kind's median vertical shift, printed less drawn: a display fraction's (`\dfrac`) numerators and denominators (a fraction in the line, `\frac`, is placed by num2 and denom2: pooled, old Higher Mathematics 2013's scheme's 75 had moved num1 to 1.0, its 27 display fractions' parts drawn 0.27 em further out than printed), first-level subscripts and superscripts, and a power in a denominator or under a radical against what holds it (TeX's cramped style sets it lower; MathType as on a line) | `num1`; `denom1`; `sub1` and `sub2`; `sup1` and `sup2`; `sup3`. Twice over (`ROUNDS`): MathJax takes the larger of several rules, so one step can fall short |
| `ink["⋅"]` | MathType's operator dot (Symbol's ⋅, not set tight) between digits: the gaps from its digits' ink to its own, before and after | set where it differs from the shared value by `DOT_KEEP` (0.02 em) |
| `ink.point` | a text face's point between digits, set by its ink where its ink gaps spread less than `INK_SHARE` (0.5) of its boxes' (and its boxes' spread `SPREAD`, 0.03 em, or more) | set so |
| `cdot["·"]`, `point` | what is left on boxes: Word's Cambria Math dot, and a text point's steps against the drawn | set where `DOT_KEEP` or more |
| `bracket` | the gap from each bracket's ink to an ordinary's beside it, by side and by neighbour (a letter or other); an operator or relation beside it is the fit's | moved where `KEEP` or more; then dropped (`null`: the brackets stand on their boxes) unless it sets what stands beside the brackets nearer the print than their boxes do |
| `op_ink` | each relation and binary operator between two operands on its line: the gaps from their ink to its, by character | kept where its formulas, each with its own spacing fit, come out nearer the print (every glyph's step from the one before, summed) |
| `op_shift` | each spaced operator's place in its gap: half its printed step before less the drawn, less the same after | by character, added to the shared value |
| `matrix_gap` | the step from a matrix row's column to the next, printed less drawn | added |
| `script_frac` | fractions in powers, by the power's base (`sup` a letter's or digit's, `close` a closing bracket's or a fence's): each part's median shift up, numerator and denominator by their glyphs' places (`sup/num`, `sup/den`), the bar by its printed axis against the drawn rule (paired along where a formula prints and draws as many), from formulas whose fractions in powers are all of one kind; and the bars' printed thickness (`rule`). A subscript's and a limit's are measured but not moved: TeX places them by their boxes, which the shift grows, so each round moved them further (AH Mathematics 2018 MS's lower limits fitted 0.48 em down) | a kind's three together where each has `MIN_PLACES`, added to the shared value; `rule` set |
| `surd` | radicals on the formula's line: the bar's top over the line where the radicand is short (under `SURD_TALL` 0.78 em), its gap over a taller radicand's top, the sign's foot under the radicand's or its line | `floor`, `over`, `foot` |

**Kept**: in `courses/<course>/pipeline/cache/maths-styles/<doc>.json`, stamped by `styles.ts` and every module it
imports (`core/stamp.ts` `moduleStamp`: the formula reader, `mjtune.js` and the structure stage it reads through),
`glyphs.json`, `advances.json`, `style.json` and the document stamp (the PDF's trace, the names, the page model's
code). `convert` measures each formula
document of the run once, in a `style` task, before its questions ([run_and_tools.md](run_and_tools.md)); the questions
find it in the cache. A course with `"formulas": false`, or a process without MathJax, uses the shared style.

**Carried**: a question's `maths_styles` lists its paper's document's style, then its scheme's (`styleEntry`: `params`
always; `ink`, `cdot`, `bracket`, `matrix_gap`, `surd`, `script_frac` where they differ from the shared style; `point`, `op_ink`,
`op_shift` where present). A run's `eq` names its style: absent the paper's, 1 the scheme's. `useStyles` gives the
export the question's styles, so each formula is drawn in its own document's; the editor typesets with them too
([../site/editor.md](../site/editor.md)).

## MathJax

### Starting it and typesetting (`maths/mathjax.ts`)

- **`startMathJax()`** loads MathJax 4.1.3 (the `mathjax` package, LiteDOM under Node) with the Termes font, configured
  by `mathjaxConfig`: TeX input with `mathtools` (`\prescript`), `cancel` and `boldsymbol` loaded up front, and
  `noundefined`, `autoload` and `require` dropped, so an undefined command is TeX's error (MathJax 4 otherwise draws it
  as red text) and a typeset never waits for an extension; SVG output, no font cache (each glyph a path), no line
  breaking. Every range of the font is loaded first, so `tex2svg` is synchronous. Then `install` tunes it with
  `glyphs.json` and `advances.json`. A worker of a formula course starts it before its first question
  (`run/worker.ts`).
- **`typeset(tex, own, style)`** sets the style where it changed (`setStyle`), applies the formula's own settings
  (`settings(own)`) and typesets. The result is size-free (em): `ok`, `error` (TeX's message, from `data-mjx-error`),
  width, height above the baseline, depth below it, each glyph with its place, each rule with its place, the SVG
  (with table rules stroked: `strokedRules`) and its node. Results are memoised per worker by (style, settings, LaTeX),
  the last `MEMO` (4,000) kept.
- **`sized(t, size, sy)`** scales a typeset to pt, the one place `size` and `sy` apply; with `sy` the SVG is drawn to its
  box (`preserveAspectRatio="none"`).
- **`fills(t)`** lists every path, rule and table line MathJax draws, with its matrix and the clips of the nested
  viewports it is drawn in (a stretched bracket's extender): the formula look draws them.

**The walk** gives each glyph and rule its place through MathJax's SVG, by the MathML node each group draws (`ROLE`):
`mfrac` num, den; `msub`, `msup`; `msubsup` by height (the higher script is the superscript); `msqrt` and `mroot`
everything under the sign `rad` but a root's index `idx`; `mover`, `munder`, `munderover`; `mtable` and `mtr` `row<i>`
and `col<j>`; `mmultiscripts` (prescripts) `sup` or `sub` by their shift. Nested `svg` viewports are followed, so a
stretched bracket's extender is placed where it is drawn. A glyph's scale is its scale across (a stretched bracket's
upright scale is its height's). A point's variant is reported as the point it draws.

### The tuning

The tuning is one module, `site/js/core/mjtune.js`, used by the converter and the editor alike, so a formula typed in
the editor is drawn as the bank's are. Its three files:

- **`shared/mathjax/glyphs.json`** (`tools/mathjax_glyphs.py`): the papers' glyphs in MathJax's font format, traced from
  the designs the papers print ([../fonts.md](../fonts.md)): Times New Roman's letters (italic, bold and bold italic
  Latin and Greek at MathJax's mathematical codes, upright Latin; an italic letter's italic correction its ink past its
  advance), upright Greek and the relations, signs, brackets, braces and bracket pieces from Symbol, MT Extra's ℓ … ∘
  and kin, Times New Roman's slash, !, %, ;, :, comma and ½; digits and points from sqa-font at `number` (0.9167) and
  circled numbers at full size; `serif`, Times New Roman's digits and points at `number`; `letters`, the house font's
  upright letters; `largeop`, Symbol's ∫ ∑ ∏ at 1.5 em; `arrows`, Symbol's → ← ↔ ⇒ ⇐ ⇔ (0.99 em) and their long forms
  at 1.6 em; `delimiters`, each bracket taller than its glyph built of pieces, and the tall ∫ of Symbol's ⌠ ⎮ ⌡.
- **`shared/mathjax/advances.json`**: `advances`, each character's advance correction (em); `sub` and `sup`, the shift
  of a subscript or superscript set on a character, by the base's last character; `fence` and `fence_l`, the right and
  left spaces of a tall bracket of pieces beside a construct, by character; `fence_glyph`, what a side of pieces beside
  a glyph keeps past its stem's distance ([Fitting the tuning](#fitting-the-tuning)).
- **`shared/mathjax/style.json`**: the shared style (each field's evidence is in its `"_"` note):

| Field | Value | What it sets |
|---|---|---|
| `script` | 0.6621 | scripts' share of their base's size |
| `number` | 0.9167 | numbers' share of the maths size (MathType's 11 pt in 12 pt) |
| `fence` | 0.08 em | a tall bracket's reach over and under its content |
| `strut` | [0.76, 0.26] em | the least height and depth a tall bracket holds (MathType's fences reach as far round a line of letters as round "y") |
| `stretch` | 2.2 em | the tallest bracket drawn as its normal glyph stretched; taller ones are pieces |
| `stretch_pad` | open [0, 0.036], close [0.072, 0.048] em | the space more beside a stretched bracket, where the ink rule does not set it |
| `matrix_gap`, `matrix_row` | 0.9 em, 0.5 em | a matrix's column spacing; its rows' spacing past their struts (1.5 em baseline to baseline) |
| `bracket` | open [before, inside], close [inside, after], by letter or other | the ink gap between a bracket and an ordinary beside it |
| `frac` | over 0.05; ord 0.155, rel 0.02, bin 0.05 em | a fraction's bar past its parts; the space more beside a fraction by its neighbour's class |
| `ink` | ⋅ [0.218, 0.217] em | MathType's operator dot by its ink |
| `cdot` | · [0.19, 0.19] em | Word's Cambria Math dot, on its box |
| `close_sup` | 0.56 em | a power on a closing bracket raised at least so far |
| `script_frac` | sup [0.254, 0.193, 0.186], close [0, −0.047, −0.049] em; rule 0.023 em | a fraction in a power, by the power's base: its numerator, bar and denominator raised over where TeX's rules set them; its bar's thickness. TeX sets a power's `\tfrac` as a fraction in the line, its parts at a script's size hugging a bar 0.06 em thick, and raises it only until its foot clears a quarter of an x-height; MathType leaves its parts 0.3-0.4 of their size from a 0.023 em bar and sets the whole higher (over the 351 power fractions, a median 3.4 pt short on a letter, 0.4 on a bracket, before). The medians of the documents' own fits: 23 documents' powers on letters, 17 on brackets |
| `tall_limits` | 0.33, 0.09 em | limits beside a tall ∫: their baselines under its top and over its foot, as the print, at any height |
| `surd` | floor 0.955, over 0.247, foot 0.085, left 0.078, inside 0.667, end 0.09 em; index [0.321 em, 0.446, 0.579] | a radical's bar over its line at least, over a tall radicand's top; its sign's foot; an operand's ink before its sign's, its radicand's ink from its sign's left ink, its bar past that ink's end; its index: its ink's end from the sign's left ink, its foot over the sign's as a share of the sign's height, its size's share |
| `fn` | 0.183 em | a function's name from an operand's ink before it and to its argument's ink after it |
| `script_gap` | 0.088 em | how much wider MathType's ink gap is after a script than after a letter |
| `space` | medium 0.1472, thick 0.2328, thin 0.08 em | TeX's binary, relation and thin spaces |
| `params` | sup2, sup3 0.423; sub1 0.255; sub2 0.262; num1 0.616; denom1 0.776; sup_drop 0.431; scriptspace 0.05; nulldelimiterspace 0 | MathJax's font parameters |

A document's style adds `point`, `op_ink` and `op_shift` and may change the fields its measures move (above).

### What `install` does

Set once per MathJax; its hooks read the current style when they run, so `setStyle` changes the style without
reinstalling.

- **Glyphs**: `glyphs.json`'s glyphs over Termes's in the normal variant and the stretchy ones; its delimiters;
  its arrows (the normal variant only: a labelled arrow is stretched from Termes's own pieces); its large operators.
  Each `advances.json` advance is added to the character's width in every variant that holds its own glyph.
- **No italic correction**: TeX's (f 0.15 em, V and T 0.08, I 0.05) is taken off every letter (`uncorrected`), as
  MathType sets letters. A subscript starts at its base's advance (MathJax's `extra_ic` gap only before a superscript),
  a superscript after the letter's italic correction, and each takes the `sub` and `sup` shift for its base's
  character.
- **Radical signs** in steps of 0.04 em up to 6 em (`surdSizes`), each drawn as the papers print it, not Termes's heavy
  check (`surdGlyph`): one filled outline at every height, a tick, a thick stroke falling 0.31 of its height and a thin
  one up to the bar, 0.63 em of ink 0.02 em into its box, its widths in ems and its heights a share of its own. The same
  in 1,982 outlines from 0.9 em tall to 4; 243 of the 2,809 roots in seven courses are old schemes' strokes or another
  outline, near enough that one glyph serves. The vinculum's top `surd.floor` over the line at least, `surd.over` over a taller
  radicand, the sign down to `surd.foot` under the radicand's foot or its line.
- **Roots by their ink** (`spaceRoots`): what a root holds stands `surd.inside` from its sign's left ink, whatever it
  starts with (its ink 0.659-0.675 em at the quartiles, its first glyph's box from 0.62 to 0.67), its bar `surd.end` past
  that ink's end (0.083-0.098 em after a digit, a letter, a fraction or a bracket; after a script `script_gap` more, 0.186),
  and an operand before it `surd.left` from the sign's ink; an operator's and a fraction's gaps beside it are theirs. A
  root's index stands by `surd.index`, clear of the tick, at its own share of the size (MathJax's goes by the sign's box
  and draws it a level deeper). These hold in every document alike, so none is measured by document.
- **Tall brackets** (`Mo`): a bracket up to `stretch` tall is its normal glyph stretched upright about the axis, with
  `stretch_pad` on a side the ink rule does not set; taller, pieces, spaced by `fence`, `fence_l` and `fence_glyph`. A
  fence reaches `fence` over and under what it holds, and holds `strut` at least. An operator moves by its document's
  `op_shift`.
- **Fractions**: the bar `frac.over` past its parts.
- **Each formula's tree** before layout (`postFilters`), in order: a bracket pair spaced as an ordinary atom (MathType's
  fence has no thin space either side); variation selectors taken into their points (`selectors`); points and dots
  spaced (`spacePoints`: by `ink`, else `point` or `cdot`); brackets by ink (`spaceBrackets`, `style.bracket`, not in
  scripts); relations and binary operators by ink plus the formula's fit (`spaceOperators`, `style.op_ink`); a sign
  ending the formula spaced before it and not after (`spaceTrailing`); function names by ink (`spaceFunctions`,
  `style.fn`); space beside fractions (`spaceFractions`, `style.frac`); then the formula's `num`, `arrow` and `ss2`, a
  centred matrix's `matrix_gap` and `matrix_row` (an augmented one without TeX's end padding; a pile, aligned or
  `gathered`, keeps the pitches it was written with, as printed), and `close_sup`. A fraction in a power
  (`makeFraction`, `getFractionBBox`) takes `script_frac` by the power's base (its nearest script's: a letter's or
  digit's `sup`, a closing bracket's or a fence's `close`, another's none, an integral's beside it; a subscript's or a
  limit's none):
  its parts and bar moved by it in its own em (its scale against the formula's), its bar drawn `rule` thick, its box
  grown by what its parts move out (never shrunk: a power's rise is TeX's from its foot as set). A gap
  after a script is measured from the script's ink: its bearing at its size and TeX's script space, less `script_gap`.

**`settings(own)`** applies a formula's own settings: the script multiplier (`ss`, else the style's `script`), the
second level's (`√ss2`), the relation and binary spaces (`rel`, `bin`, else the style's; 0 is set as 0.0001 em, since
MathJax reads 0 as no setting), the numbers' size (`num` over `number`), the arrows' length (a labelled arrow's least
length), and the digit and upright letter faces.

**Points.** A formula's point is the character printed, with a variation selector where it was printed on another
face's advance: "." + U+FE00 Times New Roman's full stop, "." + U+FE01 Trebuchet MS's, "·" + U+FE00 a middle dot on its
face's full stop's advance. `VARIANTS` draws each from a private code (U+F0000 to U+F0002).

## The export's maths entries

`assembleQuestion` ([5_assembly.md](5_assembly.md)) calls `useStyles` with the question's two styles and, for each text
object, `mathsOf(runs, size)`: each formula run drawn at its own `size` or its text's, in its document's style, sized
(`entryOf`), keyed by `mathsKey` (`site/js/core/maths.js`):

```
<size to 2 places>[/<ss>][e<eq>][s<ss2>][r<rel>][b<bin>][n<num>][a<arrow>][t][l][y<sy>]|<LaTeX>
```

(`t` serif digits, `l` sans letters; numbers to two places.) Each entry is `{w, h, d, svg}` in pt. A formula that does
not compile has no entry; the site draws its placeholder box (`_ph`).

**The layout measures formulas as MathJax draws them.** The site's maths cache (`mathsBox`) takes a miss handler; in
the converter's workers `mathsMisses` makes it `entryOf`, so the first time the layout asks for a formula at a size (a
re-set document's too), it is typeset there. The cache is emptied before each question. In the site export,
`pipeline/tools/export-site.ts` draws each glyph of the SVG from the course's glyph sheet (`glyphsheet.ts`,
[5_assembly.md](5_assembly.md)).

## Checking formulas

### Places (`places.ts`)

`places(expect, typeset, size, num)` pairs the printed and drawn glyphs place by place, in order along. Both sides are
normalised first (`byPlace`): a tall bracket's pieces count as one bracket, a prime or degree sign stands on the
baseline wherever set (MathJax raises them; its ″ and ‴ count as their primes, `PRIME` 0.24 em apart), a bold letter
as the letter, a long arrow by its ends. It gives the places whose characters differ (a reading MathJax sets
otherwise), and for each pair: how far along it stands from where printed (against each side's first glyph), how far up
or down within its place after the place's own shift, and its size printed over drawn (a drawn digit at the numbers'
share). Each place's shift is what the vertical style measures.

### The formula look (`look/formula.ts`)

`lookAt(printed, drawn, size)` compares two inks at `SCALE` (3 px/pt), a pixel being ink under grey `INK` (170):

- **the printed ink** (`printedInk`): the formula's own glyphs and drawings replayed from its page, `PAD` (0.3 em) round
  its box, so nothing beside it is in the crop; a formula read from a picture takes the picture's ink round its
  characters and bars; `printedInks` makes several, each page run once for them all (the maths check: a side's
  formulas: AH Mathematics' inks in two fifths of the time a run each took);
- **the drawn ink** (`drawnInk`): MathJax's paths and rules filled through mupdf (both sides on one rasteriser), clipped
  to their viewports, `sy` applied, `SVG_PAD` (300 units) round its box;
- both on one baseline row; their columns aligned by dynamic time warping (a column matched to one or more of the other's;
  the cost the ink the other's matched column, grown `TOL_Y` 0.08 em and `TOL_X` 1 px, cannot explain; `STRETCH` 0.5 px
  a step);
- **fails** where either side's ink unexplained within `FAR` (0.15 em) forms a mark of `BLOB` (0.025 em²) or more; where
  ink unexplained within the tight tolerance forms a mark of `CLOSE_BLOB` (0.02 em²) or more (a glyph missing, extra or
  off its place, its neighbours explaining it from afar); or where the drawing is `SIZE` (1.3) times taller or shorter
  than the print, by more than the tolerance's rows. Failing by the tight marks alone is `fine`.

### The maths stage (`checks/maths.ts`)

`mathsCheck` reads each formula run of the question (`formulaRuns`: typeset with its run's settings in its document's
style) and names each failing formula by its worst reason: `maths-compile` (TeX's error); `maths-structure` (its places'
characters differ); `maths-place` (drawn more than `WIDTH` 5% wider or narrower than printed, for a formula over 2 em; a
glyph more than `ACROSS` 0.25 em along or `HEIGHT` 0.1 em up or down from where printed; or `SIZE` 1.15 times larger or
smaller); `maths-look` (the look fails); `maths-fine` (only the look's tight marks). Apart from these it names
`maths-malformed`, what a reader sees broken, by each of the reasons in [6_checks.md](6_checks.md): the print against
the drawing, and the tree and the page alone (`unsound`: a script with no base, brackets unpaired; `strays`: a glyph
inside its ink it does not hold; `apart`: a formula set against it on another level), which see a misreading the
glyph-by-glyph test cannot, a wrong reading MathJax sets just as it was read. One unpaired bracket is `maths-split`,
counted apart: the rest of the formula read as text. Spacing, sizes and small ink differences are never malformed. The
review list and the review page's "malformed" filter carry them.

The comparison checks each formula again as the browser drew it, by the same look, and its place on the line
([6_checks.md](6_checks.md)).

### Seeing what the reader did

- `node pipeline/tools/explain.ts --course C ID glyphs [--in p3:x0,y0,x1,y1]` lists each glyph's character, family,
  size, `sy`, box, baseline, line and level.
- `node pipeline/tools/explain.ts --course C ID claims` shows every item's owner and reason, and what nobody took (a
  formula's glyphs left out of it show there).
- `node pipeline/tools/explain.ts --course C ID why SELECTOR` shows the rule decisions that touched a glyph, drawing or
  area: the trace points `constructs.bar` (each bar's parts), `constructs.bar.<test>` (the test that refused it: `partless`,
  `crossed`, `headed`, `runsOn`, `underline`, `joined`, `pieced`, `wordless`, `ruled`, `celled`, `runsPast`, `cutsWord`,
  `pastBar`), `constructs.fraction` (its length, widest part and slack) and `formulas.formula` (each formula and its
  size).

See [run_and_tools.md](run_and_tools.md) for these and the rule census.

## Fitting the tuning

| Tool | Writes | What it fits |
|---|---|---|
| `.venv/bin/python tools/mathjax_glyphs.py` | `shared/mathjax/glyphs.json` | the papers' glyphs from the traced fonts in `shared/fonts/traced/` and sqa-font |
| `node tools/fit-mathjax.ts [--course C]… [--write]` | `advances.json` `advances`, `sub`, `sup` | each character's advance, and the shift a script on a character takes |
| `node tools/fit-fences.ts [--course C]… [--write]` | `advances.json` `fence`, `fence_l`, `fence_glyph`, `sup` (a power on a closing bracket); `style.json` `stretch_pad` | a tall bracket's spaces, by ink |

Without `--write`, each fit prints the table it would write with its evidence (median, quartiles, pairs, documents).
Each reads every question of the formula courses (`formulaCourses()`) or those named, typesets every formula
with its run's settings, and adds the measured median to what the table holds, so a run after a change measures what
is left: run it again until nothing moves. They read every question of a course: run them where heavy runs go
([overview.md](overview.md), a machine with memory to spare).

**The advance fit** (`fit-mathjax.ts`) takes two neighbours in one place of a formula read and typeset alike, nothing
drawn between them, neither a spaced operator nor a relation, the first no drawn character; their printed step less
their drawn one, in the first's em, is its advance error (more than `TYPED` 0.5 em is a typed space). A character is
corrected where it has `MIN_PAIRS` (20) pairs from `MIN_DOCS` (3) documents, or `FEW_PAIRS` (10) from `MANY_DOCS` (5),
and its median and both quartiles lie `KEEP` (0.01 em) or more on one side of zero: an error the papers share
wherever the character stands. Digits are never corrected (their faces are the house font's and Times New Roman's
own), and bracket pieces are the fence fit's. A script's first glyph against the glyph before it in its base's place
gives the `sub` and `sup` shifts by the same rules.

**The fence fit** (`fit-fences.ts`): MathType draws a bracket taller than a line as a bigger glyph or in pieces, placed
otherwise than MathJax's, so no glyph's place gives its spaces. For each formula with one bracket pair (`\left` or a
`pmatrix`) and nothing else as tall (a third ink blob at most 0.8 of the tallest), it compares the printed and drawn
ink: the gap from each bracket's ink to what it holds, to what stands beside it, and from a closing bracket to a power
on it. With `MIN_SIDES` (15) measures and median and quartiles `KEEP` (0.01 em) one side of zero, a stretched glyph's
side beside a construct goes into `stretch_pad`, a side of pieces beside a construct into `fence` or `fence_l`, a side
of pieces beside a glyph into `fence_glyph`, a power on a closing bracket into `sup`.

**After a change** to `glyphs.json`, `advances.json`, `style.json` or `mjtune.js`: every document's style is measured
again on the next `convert` (its stamp names these files), every formula's settings are fitted again, and the maths
stage and comparison show the effect; compare the course's flags before and after
([overview.md](overview.md#checking-a-change)). The site build copies `glyphs.json` and reads `style.json` and
`advances.json` for the editor, so rebuild the site too.

## Tests

| Test | What it asserts |
|---|---|
| `pipeline/test/maths/reader.test.ts` | The reader on synthetic pages (`page.ts`): prescripts stacking, italic letters in text, one Times glyph text and two maths, numbers never cut, level subscripts, a MathType sign taken before a construct but never the text's, Word's en dash, scripts on another column's row, case fractions and slashes, underlines, ruled tables and broken underlines as no fractions, Word's underlined fraction, cancels, marks' brackets, Latin twins, stretched brackets, tall brackets of pieces, piles' alignment and pitch, nuclides |
| `pipeline/test/maths/mathjax.test.ts` | The tuning: a style set again typesets alike; radicals; function names, brackets and operators by ink; matrices' rows and columns; no italic correction and the script offsets; both digit faces at `num`; `ss2`; points and their variants; stretched brackets and pieces; `op_shift`; fractions' bars and spaces; places, TeX's errors and sizes |
| `pipeline/test/maths/look.test.ts` | Places pairing, a script on the wrong side set otherwise, the spacing fit, the look passing a pixel's shift and failing a missing glyph or another size |
| `pipeline/test/look/printed.test.ts` | A side's printed inks made together (`printedInks`) are each formula's made alone |
| `pipeline/test/checks/maths.test.ts` | The maths check on a real question, MathJax started: every formula checked, each failure placed ([6_checks.md](6_checks.md#tests)) |

Run them with `node --test pipeline/test/maths/*.test.ts` (or `npm run test:pipeline` for every stage's).

## Pitfalls

- **Formulas are on by default.** A new course reads formulas unless its `course.json` says `"formulas": false`; a
  course whose papers print none should say so. The fits take the formula courses from it (`formulaCourses()`), so a
  new one is fitted with the rest.
- **`code_faces` reach the reader unconverted.** `structure/region.ts` and `styles.ts` pass `course.json`'s `code_faces` names
  ("times") as families, which never match one ("times" is the family `serif`; `measures/profile.ts` maps it with
  `familyOf`). No formula course has code faces today, so nothing shows; a course with both would read its Times code
  as maths.
- **Stacked scripts make a formula even in text-set chemistry.** A superscript over a subscript seeds one: N5 Chemistry
  2024 P2 Q4's scheme prints "K₂⁺Cr₂O₇²⁻", and "K₂⁺Cr₂" is read as a formula while "O₇²⁻" stays text.
- **One misread glyph moves the others' pairing.** Places pair glyphs in order within a place; a glyph missing or extra
  makes the place's characters differ (`maths-structure`), and the spacing fit then fits nothing.
- **A change anywhere in the reader re-measures every document's style** (the cache's stamp is the module graph of
  `styles.ts` and the document stamp, which holds the page model's), which the next `convert` does first, one `style`
  task a document.
- **A data change re-measures the styles.** The style cache's stamp holds the data the formulas are read through as
  well as the code: the name table's digest (glyph names, votes, accepted outline readings, the face table), the
  vocabulary, sqa-font's metrics, `course.json` and MathJax's version. Any of them changing re-measures every
  document's style on the next `convert`.
- **Without MathJax a formula is its printed box.** A tool that does not start MathJax leaves runs as read and writes no
  maths entries.
- **`mjtune.js` is the editor's too.** A change there changes how the editor typesets; run `npm run test:editor` and
  rebuild the site.
- **The look sees only the formula's own ink.** A neighbour's glyph or line that the formula runs into is the
  comparison's to find (its collisions), not the look's.
- **Thresholds are tight on purpose.** A single look mark of 0.03 to 0.05 em² can be real (a minus is that size); the
  thresholds are not loosened without the maintainer.

## Decisions

- **No model and no hand answers.** The rules read every formula; one they cannot read is flagged for review and
  converted later by a person. `courses/<course>/maths_model.json` (paid readings from an earlier converter) is kept
  untouched and never read by the run; it may serve to validate a rule, checked against the page first.
- **Formulas are LaTeX drawn by MathJax**, never the printed glyphs. The bar is the printed content exactly and a close look.
- **Chemistry equations typed as text stay text runs** (their arrows in sqa-font), not mhchem; a formula only where the
  paper set one as a formula.
- **The formula glyphs are traced from the papers' designs** (Times New Roman, Symbol, MT Extra, Trebuchet MS), not left
  as Termes's (a clone of Linotype's Times on its own widths); never a font file's outlines.
- **Fix a formula's width, never anchor the text after it.** Text after an inline formula flows after its drawn width.
- **MathType's spacing by ink.** MathType keeps one ink gap round each sign whatever stands beside it, so brackets,
  operators, dots and function names are spaced by ink, one rule for every document. A per-document value is kept only
  where its cause is the document's equation editor and its spacing preferences (the measures of
  [A document's equation style](#a-documents-equation-style)).
- **One style per document, not per editor.** A style for each formula's editor (told by its faces, set on boxes) was
  tried and flagged more formulas: a document's style already holds its editor's spacing.
- **An equation object only widens a formula** (2026-11-01). Reading each object alone, cut at its edge, was tried: it read
  fragments whole, but a formula can run on past an object (`sin 40 =` typed in the text, the fraction an object), and cutting
  there breaks a formula read right today. So page lines, constructs and scripts stay as they are, and the object only says
  what joins. Nor does it reach further: joining an object's columns moved them off the rows above and below.
- **Turned down:** a per-document space after function names (it explained nothing; the shared ink rule `fn` and
  `script_gap` do); operators spaced by ink alone (each formula's fit cancels what else is set wider or narrower, so
  ink and fit together); a matrix's edges spaced by its cells' ink (worse than TeX's).
- **No store of typesets on disk.** A typeset costs about a millisecond in the worker (Higher Physics' formulas on
  the run machine: 1.1 ms each, MathJax started in an eighth of a second); each worker memoises them.
- **Every per-formula setting can be changed in the editor**: `rel`, `bin`, `num` and `arrow` on the sign picked in the
  formula, `eq` ("Set as" the paper's or the scheme's), `ss`, `ss2`, `sy`, `digits` and `letters` for the whole formula
  ([../site/editor.md](../site/editor.md)). A setting the editor could not show is not stored; global tuning needs no
  control.
- **Formulas keep their printed size** when a document is re-set.
- **Targets are floors.** The aim is every formula as printed: as wide, its glyphs where printed, its look; the
  thresholds stay tight. What counts as malformed is what a reader sees broken, not spacing or size.
- **AH Mathematics is in every measurement** and comparison.
