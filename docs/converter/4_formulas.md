# Formulas

How the converter reads a formula from a page's glyphs and drawings, writes it as LaTeX, measures how the paper set it,
draws it with MathJax tuned to look like MathType, and checks it against its print. The code is `pipeline/maths/`,
`pipeline/look/formula.ts`, `site/js/core/mjtune.js` and `maths.js`, the tuning in `shared/mathjax/`, and the tools that
fit it.

Contents:

- [At a glance](#at-a-glance)
- [Where it lives](#where-it-lives)
- [What the reader takes in](#what-the-reader-takes-in)
- [The tree](#the-tree)
- [Reading a region](#reading-a-region)
- [LaTeX](#latex)
- [A formula's own settings](#a-formulas-own-settings)
- [A document's equation style](#a-documents-equation-style)
- [MathJax](#mathjax)
- [The export's maths entries](#the-exports-maths-entries)
- [Checking formulas](#checking-formulas)
- [Fitting the tuning](#fitting-the-tuning)
- [Pitfalls](#pitfalls)
- [Decisions](#decisions)

## At a glance

Every course reads formulas unless its `course.json` says `"formulas": false`. AH Mathematics belongs in every formula
measurement: its formulas are the hardest.

For each piece region, after its tables:

1. `claimFormulas` gives the unclaimed glyphs and drawings to `readFormulas`, which reads level glyphs only. A turned
   line stays text. A bracket set with its x axis reversed is read as its mirror (`MIRRORED`).
2. The reader finds characters drawn as shapes, accents and struck glyphs (`drawn.ts`) and candidate bars (`rules.ts`),
   builds the constructs bottom-up (`constructs.ts`, `axis.ts`, `rows.ts`), lays out what is left in lines, and cuts
   each line into formulas and text. Each formula is a `FormulaRead`: glyphs, drawings, box, baseline, size, tree.
3. `print` writes the tree as LaTeX and lists each glyph's expected place (`expect`).
4. `settle` measures the formula's own settings, fits its operator spacing on a first typeset, and writes both on its
   run.
5. Each document has one equation style (`styles.ts`), measured from all its formulas once and cached.
6. The export draws each formula at its text's size in its document's style (`mathsOf`), and writes the styles as
   `maths_styles`.
7. The maths stage pairs printed glyphs with MathJax's by place and compares the inks.

No model and no hand answers: a formula the rules cannot read is flagged.

## Where it lives

| File | What it holds |
|---|---|
| `pipeline/maths/tree.ts` | The reader's data: `MG`, `Con`, `Row`/`Atom`/`MathNode`, `Expect` |
| `pipeline/maths/drawn.ts` | Characters, cancels, accents, arrows and roots drawn as shapes |
| `pipeline/maths/rules.ts` | Candidate bars and their tests |
| `pipeline/maths/axis.ts` | `homeOf`: the row a construct sits in |
| `pipeline/maths/items.ts` | What passes along a line share |
| `pipeline/maths/brackets.ts`, `marks.ts` | Tall brackets and pairing; a scheme's marks |
| `pipeline/maths/constructs.ts` | `Builder`: constructs bottom-up |
| `pipeline/maths/rows.ts` | `rowOf`: a line as atoms with scripts |
| `pipeline/maths/lines.ts`, `kinds.ts`, `spans.ts` | A region's lines; which items are maths; each formula's extent |
| `pipeline/maths/formulas.ts` | `readFormulas`, the record, `mathsContext` |
| `pipeline/maths/latex.ts`, `canon.ts` | `print`; a character as reading and drawing compare it |
| `pipeline/maths/settings.ts`, `styles.ts` | A formula's settings and spacing fit; a document's style |
| `pipeline/maths/mathjax.ts`, `run.ts` | Typesetting and the place walk; `settle`, `mathsOf` |
| `pipeline/maths/places.ts`, `look/formula.ts`, `checks/maths.ts` | Pairing; the look; the maths stage |
| `site/js/core/mjtune.js`, `maths.js` | MathJax's tuning, shared with the editor; the site's maths cache and glyph sheet |
| `shared/mathjax/style.json`, `glyphs.json`, `advances.json` | The shared style; the papers' glyphs; advance corrections and bracket spaces |
| `tools/fit-mathjax.ts`, `fit-fences.ts`, `mathjax_glyphs.py` | [Fitting the tuning](#fitting-the-tuning) |

## What the reader takes in

`readFormulas(input)` reads one region. `ReadInput`: `pg`, `glyphs` and `drawings` (unclaimed, spaces too), `fonts`,
`body` (Times is text where it is the body), `codeFaces`, `size`, `widest` (how far a formula reaches over a gap), `ss`
(the document's script share), `number` (MathType's numbers' share), `hasChar` (a Symbol character sqa-font lacks is
maths). `mathsContext` builds the rest from the document measures.

An accepted outline or picture character is a glyph like any other; its drawings are left out, and a picture's bars
(`pg.rulesRead`) are candidates.

A glyph's **role** comes from its family: `maths` for Times and kin, Word's equation font, MathType's fonts, MT Extra
and Greek; `symbol`; `text` for the rest. `roleIn` makes a maths family `text` where it is the body or a code face.

## The tree

- **`MG`**, a glyph: page id `k` (negative for a drawn character), character, size, origin, boxes, bold, italic, family,
  role, line, level, and `drawn`, `acc`, `cancel`, ring, `sy`, `spaced`.
- **`Con`**, a finished construct: node, items, drawings, box, ink, baseline, axis, size, `small`, bars' extents, page
  line. It is one atom to levels above.
- **`Row`** is a line of **atoms**: a base with `sup`, `sub`, `presup`, `presub` rows.

| Node | Holds | Printed as |
|---|---|---|
| `row` | atoms | a line |
| `frac` | bars, `num`, `den`, `small` | `\dfrac`, `\frac` or `\tfrac` |
| `case` | `num`, `den`, slash; `inline` | `{}^{1}/_{2}`; `s/\sqrt{n}` |
| `sqrt` | sign, bars, `body`, `index` | `\sqrt[index]{body}` |
| `over` | bars, `body` | `\overline{}` |
| `fence` | `open`, `close`, `body`, `rows` | `\left( … \right)`, a pile as `gathered` or `aligned` |
| `matrix` | `open`, `close`, `cells`, `seps` | `pmatrix` and kin, or `\left(\begin{array}{c\|c}…` |
| `delim` | one tall bracket with no partner | a fixed size, `\bigl(` … `\Biggr\}` |
| `bigop` | operator, `upper`, `lower`, `height`, `side`, `pieces` | `\mathop{\displaystyle\int}\limits_{…}^{…}` |
| `arrow` | head, shaft, `over`, `under`, `length` | `\xrightarrow[under]{over}` |
| `vec` | the arrow's pieces, `body` | `\overrightarrow{}` and kin |

**Places** name where a glyph stands, in MathJax's vocabulary, joined by `/`: `""`, `sup`, `sub`, `num`, `den`, `rad`,
`idx`, `over`, `under`, `row<i>/col<j>`.

An **`Expect`** is one printed glyph: `{c, place, k, x, dy, share}`. `c` is canonical (`canon`). `dy` and `share` are
null where MathJax sizes or places the glyph its own way: brackets, radicals, big operators, arrows, drawn bars.

## Reading a region

`readFormulas` in order:

1. glyphs made, Latin twins, accents folded in;
2. drawings a glyph was read from left out; cancels found;
3. drawn characters made;
4. candidate bars found; the `Builder` builds constructs;
5. homeless constructs given a row (`homeless`);
6. the region laid out in lines (`linesOf`);
7. each line cut into formulas (`extent`) and recorded (`record`).

### Glyphs

- **`glyphOf`** takes the character as its line reads it, its baseline from its line, and `sy` where off 1.
- **Latin twins**: a Greek capital that looks Latin, close to a Latin letter on its line, is the letter.
- **Accents**: MathType's accent glyph (˙ ^ ~ → ⎯) centred over a glyph is folded in (`acc`); ˆ and ˜ count in any face;
  two dots are one ¨. One arrow over two or three capitals is a vector. A lone ⎯ as wide as the letter under it is
  `\bar`. Word's combining marks are folded into the glyph their ink stands over.
- **Cancels**: one straight slanting stroke across one letter or digit, near its middle, joined to nothing (`\cancel`).
  A "/" inside a letter's box strikes it too.

### Drawn characters (`drawn.ts`)

Word and MathType draw some characters as paths. `drawnCharacters` reads them relative to the median size `m` beside the
shape. A shape on a glyph's ink is its shadow, never a character.

| Character | Shape | Becomes |
|---|---|---|
| bracket ( ) | a curve, narrow and tall, beside a letter, digit or sign (`BRACE_ITEMS` pieces: a brace); paired with a facing one | a glyph by the way it bows |
| modulus bar \| | one upright stroke, from 0.8 m to `MODULUS_TALL`, beside a letter, digit or bracket, touching no other drawing; paired on its line | "\|" on the baseline beside it |
| arrow → | a level stroke and an open head at its right, or one filled outline, with letters under it | → |
| slash / | a slanted stroke beside a letter or digit, no end inside a glyph or joined to a drawing, none leaning the other way nearby | "/" |

A stroke through a glyph's middle strikes it out. A taller stroke is a slash only where a fraction is set on it
(`fractionStroke`). A bar with no partner is `lone`: inside brackets a conditional's, else a stroke. A bar `TALL_BAR`
tall is a delimiter (a determinant's).

**Roots drawn as line art** (`radicals`, `drawnSurd`): one shape, or up to four strokes chained, the highest level with
slanted strokes ending where it starts. `drawnSurd` takes shapes meeting a bar's left end and reaching down.

### Bars (`rules.ts`)

`bars` lists every candidate once: each solid level chain under `BAR_MAX`, `BAR_LENGTH` long, a stepped rule as one; a
line-art root's vinculum; level lines a root's strokes hold; a read picture's bars. A rule in a colour unlike the glyphs
round it is an examiner's. Tests:

- `headed`: an arrowhead holds an end: an arrow's shaft.
- `runsOn`: another rule at its height runs on (graph paper).
- `raisedUnderline`: Word's underline of a raised run, shorter and thinner than a bar it starts where that ends. The
  fraction takes it.
- `joined`: an upright or hanging shape meets an end (a division's bracket, a table), or an unfilled outline hangs along
  it.

### Constructs (`constructs.ts`)

The `Builder` holds a pool of level glyphs (spaces and examiner's marks out) and its constructs. Candidates go
**narrowest first**, so an inner construct is one atom to the one round it:

| Candidate | Width key | Built by |
|---|---|---|
| each bar | its length | `onBar` |
| each tall-bracket pair or lone one | its span | `fence` |
| each big operator | its width + 1.5 em | `limited` |
| each stack of integral pieces | 3 em | `tallIntegral` |
| each arrow over letters | its or its letters' width | `vector` |
| each arrowhead | 3 em | `labelled` |

A candidate whose glyphs are taken is skipped. A **scheme's mark** ("(½)", "(1)", set against nothing after) is never a
part, unless it has a power, is set under text size, or against what is before it. A fraction takes **no piece of a tall
bracket** unless the whole stack is in that part. **Extenders alone** (⎜ ⎢ ⎟ ⎥ ⎪) are a bar. A small fraction with no
full-size row at its height is a **row** of its brackets. **The script share** is `scriptShare(ss)` = √ss.

**A bar** (`onBar`) is tried as:

1. **a root drawn as line art**, snug under the vinculum;
2. **a root with a drawn sign** (`drawnSurd`), the sign under `SURD_WIDE`, its stroke rising to the bar (`rises`), the
   radicand under the bar. A root's size is its radicand's;
3. **an overline**: glyphs right under it, the bar no longer than they plus 0.3 em, nothing on the bar, no √ before, no
   arrowhead or rule running on;
4. **a fraction** (`fraction`), its parts never reaching over another bar;
5. **a radical** of a √ glyph within `SURD_GAP`, its index the script-size glyphs at the sign's upper left.

A bar that is none is left for later claims.

**A fraction's parts** (`barParts`, `firstLine`, `joinedRows`):

- the **numerator**: baseline within `NUM` above, ink above the bar, with its base's scripts (`onBaseLine`); rows linked
  within `LINKED`, inside the bar by `OVERHANG`;
- the **denominator**: baseline within `DEN` below, or ink within `DEN_GAP`, its scripts with it; its first line only;
- a large glyph through the bar (`crossed`) means none: a scale's tick;
- a construct within `HUG` is a part however far its baseline;
- each part takes its glyphs' scripts (`raised`, `withScripts`), never a glyph hanging from another bar;
- no fraction where the row under runs past the end over a sign (`runsPast`), or stops inside a word (`cutsWord`);
- a part `OFF_CENTRE` keeps its place by a kern (`offCentre`);
- a part runs along its row on its side of the bar, stopping at a relation, sign, product dot, bracket piece, big
  operator or mark (`extent`), over gaps of a word space.

**The bar is no fraction** when: a part is empty or has no letter or digit; `headed`, `runsOn`, `raisedUnderline`,
`joined`; a piece of a broken underline (`pieced`); it underlines text or rules a table (`ruled`); a level rule lies
between it and a part (`celled`); a part overhangs by `OVERHANG`; or it is longer than its widest part by its slack. A
fraction under the script share of the text's size is `small`.

**Tall brackets** (`delims`, `pairs`, `fence`, `fenced`):

- a pile's brackets go where printed, ink to ink (`inRoom`, `PILE_ROOM`);
- a tall bracket is a stack of pieces (`stacks`), a glyph whose box is `TALL_GLYPH` times its size, a glyph stretched
  `STRETCHED` more than its neighbours, or a `TALL_BAR` bar;
- brackets pair as they nest;
- a pair holds a **matrix** where items fall in rows with a gap down every row (`COLUMN_GAP`, not a binary sign's:
  `joinsCells`), or uprights separate columns; a **pile** (`rows`) where rows have no columns; else a **fence**. One
  with no partner is a `delim`.

**Big operators** (`limited`, `tallIntegral`, `limitsOf`, `sideLimits`):

- MathType sets one at `DISPLAY` times its line's text.
- **Centred limits**: nearest rows over and under, centred, within `LIMIT_REACH`; a wider one runs on while centred.
- Full-size type wider than `LINE_RUN` times the sign is a line's (`linesRun`).
- **Limits beside** (`\nolimits`): script-size items just after its ink, in its top and foot thirds. Full-size type on a
  side is no limit.
- A **tall integral of pieces** ⌠ ⎮ ⌡ is one ∫, marked `pieces`.
- An untaken operator larger by `BIG` takes its small limits in `rowOf`.

**Arrows** (`labelled`): a head with extenders end to end takes a label over and under: the nearest centred row near it.
No label: an ordinary glyph.

**Vectors** (`overArrows`, `vector`): MathType's head and extenders, or Word's stretched arrow, over glyphs; or one
arrow as wide as two or three capitals or italic letters. A vector stands on its body's baseline (`onBody`).

**Homes** (`homeOf`): a construct is centred on its axis; its row is the one beside it whose baseline lies `HOME` under
the axis, preferring non-brackets, non-script, then nearest `AXIS`. A fraction whose numerator stands on a row's
baseline is Word's, set in that row. A small construct in a row's band is its script, unless a bar's part. Else its own
rows, or a line `AXIS` under. `homeless` gives one the row of a construct set against it, in passes until none takes one: a chain of them takes the row whatever order they are met in.

### Rows and scripts (`rows.ts`)

`rowOf(items)` turns a line into atoms:

- **Size and baseline** come from its largest glyphs (`MAIN`), never what MathType scales to its content (`sized`).
- **Levels**: a glyph under the script share is raised or lowered by position; a full-size glyph off by `RISE_FULL` is
  too, except a bracket, "·", relation, big operator, or a near sign. A glyph nearer the line than the script before it
  is back on the line. Small letters after a letter on its baseline are its subscript (`levelSubscripts`). A small
  construct `RAISED` over is an exponent, `LOWERED` a subscript. A big operator stands at its operand's level.
- **Scripts attach** to the base just before within `NEAR_BASE`. A sign MathJax spaces, an arrow, a slash or a comma
  takes none, so they wait as the next base's **prescripts**. One with nothing to stand on is the base's before it.
- **Fractions on a drawn slash** (`slashed`): `caseParts`' full-size parts, a candidate like any other. A root's
  radicand of lines of one size is a pile (`radicand`).
- **Case fractions** (`caseFractions`): a small digit raised at a slash's upper left and one lowered at its lower right,
  or full-size letters raised and lowered round it.

### Lines for the formula pass (`lines.ts`)

`linesOf` puts unused glyphs on their page lines, each construct on its row's line, and each drawn character on its
baseline's line. Then:

- `reattached`: a line of scripts alone joins the nearest base by the text stage's script relation; a tall bracket's
  scripts follow it. A lower half of a stack (`STACKED_SUB`) is a prescript's.
- `operatorsJoined`: a big operator alone joins the line starting within `OP_NEAR` after it.
- `bridged`: lines on one baseline where a construct leaves no gap of `APART`, or a line of brackets runs through the
  other, are one.
- `acrossRules` (`formulas.ts`): a line is cut where a drawn table rule stands between one item's middle and the next
  item's start, crossing the line (the region's tables are claimed first, their rules passed as `rules`). No formula
  runs across a rule between its items; a cell side with no rule cuts nothing (Advanced Higher Mathematics of Mechanics 2016 Q12's
  formula spans one), nor a rule through the middle half of an item on the line's own level: the line was printed over
  it (N5 Chemistry 2022 scheme Q3's "× 100", the × on its cell's rule). From the middle, not the right, and a script
  never holds the line: a superscript may run over its cell's rule. What is maths is read on the whole line first
  (`kindsOf`): the rules cut only formulas (AH Statistics 2017 scheme Q2's heading "x" maths beside its neighbours). Higher Mathematics 2023
  scheme Q10's grid method had read "−10x²" and "+15x" as one formula over two cells.

### Which glyphs are maths (`kindsOf`)

| Kind | Items |
|---|---|
| seed (makes a formula) | constructs; accented or cancelled glyphs; drawn brackets and bars; tall brackets; big operators; a maths-role glyph that is italic or in a face only formulas use; a Symbol or MT Extra character sqa-font lacks; italic seeds; stacked scripts |
| maths (joins at either end) | other maths-role glyphs |
| between (joins only between formula glyphs) | spaces and punctuation; other Symbol and MT Extra characters; digits and common signs; a function name just before maths |
| object (joins at either end, makes none) | on an equation object's line holding a formula: what would be between, a name or none, not a word, mark, stop or quote |
| none (text) | everything else; quotes; a scheme's marks; upright maths-face words set apart that are no function names; a letter-spaced word (`pitchWords`) |

- **Equation objects** (`inObjects`): what was printed as one thing is one formula on its line, in whatever faces. A
  word (`wordsOf`) still parts formulas. An object only widens: nothing of it starts a formula with no seed.
- **A script word** (`scriptWord`): three letters at script level is no script of a construct before it.
- **Italic products** (`italicProducts`): an italic word of up to `PRODUCT` letters just after a formula's item is a
  seed (`V = IR`), never `SMALL_WORDS` or `UNITS`, nor a word's shape (`SAID`).
- **A mark after a formula** (`markAfter`): a text-face digit closing a line after a construct or bracket is a scheme's
  mark.
- **Italic seeds** (`italicSeeds`): one italic letter in upright text, or a formula of letters and digits joined by
  signs. A letter between brackets after a number is a reference, not maths.
- **A construct among scripts**: with only scripts in reach, it takes the line those scripts stand on.
- **A space set back** (`markSpaces`) stops no formula.
- **Runs of scripts** (`scriptRuns`): scripts `RUNS_APART` from all else are a line each.
- **Stacked scripts** (`stacked`): a superscript over a subscript and the base touching them.
- **Function names** (`functionWords`): a `FUNCTIONS` word in the text face, followed within `FUNCTION_ROOM` by maths.
  Not min and max, which are text units.

A formula needs a seed, or two maths glyphs. So one Times glyph alone is text. Chemistry equations typed as text hold no
seed and stay text runs.

### The extent (`span`)

From each seed or maths item, a formula's span:

- **grows right** while the gap is at most the widest word space (plus `OPERATOR_ROOM` beside a sign or before a
  function name): seeds, maths items and scripts join; a "between" item only where no space came since, or where the
  formula ended on a sign and this is what it acts on (`awaited`). A function name takes its argument (`argumentEnd`).
  Text-face signs it ends on go back to the text (`ACTS`), unless at a line's end. A sentence's stop is left out.
  **Weight:** a bold digit or bracket joins only an all-bold formula, but a number is never split.
- **reaches back left** over what is set against its first item: digits, a script's base, a prescript, a stacked script,
  a touching "between" item, or a formula-face sign; over a function name (`functionBefore`); and over the letter a
  prime stands on (`primeOn`).
- **leaves a step out**: a scheme's bullet with its number is the text's (`stepByBullet`); a bullet alone is a sign.
- **closes its brackets**: it runs on to close one it opened; one it cannot close is the text's; the text's brackets
  round a whole formula are left out. It never ends inside a number.
- **never ends at a drawn modulus's opening bar**: it runs on to its partner (`partnerOf`).

### The record (`record`, `formulaSize`)

Glyphs, drawings and box from its items and constructs. A function's name read in two faces is upright unless all italic
(`functionFaces`). **Baseline**: the median at its lead item's level. **Size**:

- the median of its maths-face letters on its line, within the script share of the largest; else its constructs'
  full-size glyphs;
- brackets and dots alone with small constructs: its brackets';
- else its stretched brackets';
- else its numbers' over `number`;
- a big operator alone: its size over `DISPLAY`;
- a small case fraction in text (`CASE`): the text's size over `number`.

## LaTeX

`print(tree, baseline, {size})` is one walk giving `{tex, expect}`, run once where the formula is claimed.

**A line** (`Printer.line`):

| What | Printed |
|---|---|
| an italic letter | the letter |
| upright letters | a function `\sin` or `\operatorname{cosec}`; a name with a gap in it, with a kern; three letters or more `\text{}`, else `\mathrm{}`; set against what follows (`TYPED`) `\mathrm{sin}` |
| a quote | opening and closing: `\text{'}`; any other ' a prime |
| upright Greek | `\mathrm{λ}` (lower case) |
| bold | `\boldsymbol{}` or `\mathbf{}` |
| a symbol | `SYMBOL_TEX`, else the character |
| a long arrow | head after extenders: `\longrightarrow` |
| a dot between operands | Symbol's ⋅: `\cdot`, or `{\cdot}` set tight; Word's ·: `·`; a text point: `{·}` |
| a point | "." or "·" with a variation selector by its printed step |
| a dash | a minus, but within `TIGHT` of both neighbours or ending the formula: `\text{–}` or `{-}` |
| a gap | over `QUAD`: `\quad`; over `SPACE`, or `WORD_SPACE` past the row's pitch, or a printed space, between operands: `\ `; none beside a sign, prime or function name (`spaceOf`) |
| prescripts | `\prescript{sup}{sub}{base}`; before nothing `{}_{sub}^{sup}` |
| a bracket pair | `\left( … \right)`; empty with a `\kern`; taller than it holds (`TALLER`, `STRUT_MIN`) with a strut |
| a lone tall bracket | the fixed size nearest; past `PAST_BIGG`, `\left\{` with a strut |
| a fraction in a pile | `\tfrac` |
| a caret | `\caret` |
| a modulus bar | printed `\vert`; drawn `\|` or the nearest fixed size; double (`doubled`) |

A gap is measured from where the glyph before reaches: its ink where past its box.

**A script's row** (`chars`) prints letters as words, a function an operator only with an operand; its gaps by
`spaceOf`, a sign's printed gaps kept.

**Constructs**:

- **Fractions.** `\dfrac` where both parts' largest glyphs are `SMALL_PARTS` of the size; `\tfrac` such a fraction set
  as a script, or where set as a script with letters or digits at `TFRAC`; else `\frac`.
- **Piles.** By alignment: left ends → `aligned` with `&`; middles → `gathered`; right ends → `aligned` without. A row
  off MathJax's pitch by `PITCH_KEEP` gets `\\[x em]`.
- **A lone bracket, a drawn bar**: the fixed size nearest in height, MathJax's own heights measured from the tuned font
  (`mathjax.ts` `drawn()`).
- **Big operators.** `\mathop{<style>\int}` in the style nearest by log ratio; `\limits` or `\nolimits`. A ∫ in pieces
  is `\tallint{em}`, a stretchy `mo`, spaced by `tallGap`, `TALL_GAP`. A ∫ in Symbol under display size is
  `\symint{size}`.
- **Arrows with labels.** `\xrightarrow[under]{over}`; a label at `FULL_LABEL` gets `\textstyle`.
- **Matrices.** `pmatrix` and kin where a pair; with separators or odd sides, `array`.

## A formula's own settings

`settle(f, page, style)` runs where the formula is claimed: `settingsOf`, one typeset, `spacingFit`, its display
fraction's parts (`fractionParts`, typeset again where they move), `dy`, and what differs from the style goes on its run.

| Setting | Measured from | Kept when | MathJax draws |
|---|---|---|---|
| `ss` | median share of first-level scripts | off `script` by `SS_KEEP` | its scripts at that share |
| `ss2` | second-level scripts' share (`levelOf`) | off what MathJax draws by 0.02 | them at that share |
| `num` | median share of its level's digits; else a display fraction's | off `number` by `NUM_KEEP` | its numbers at that share |
| `digits` | `"serif"` where most digits are serif | so | Times New Roman's digits, else the house font's |
| `letters` | `"sans"` where most upright letters are sans | so | the house font's upright letters, else Times New Roman's |
| `word` | `1` where most print in Cambria Math | so | digits and italic letters on Cambria Math's widths (`advances.json` `word`, `tools/word_widths.py`) |
| `vec` | median height of its vectors' arrows' ink | off 0.5 by `ARROW_KEEP` | `\overrightarrow`'s head that tall |
| `arrow` | median length of plain arrows | off the tuned font's by `ARROW_KEEP` | arrows that long |
| `sy` | median vertical scale, not stretched glyphs | off 1 by `SY_KEEP` | the drawing stretched to that height |
| `n1`, `d1` | its display fraction's numerator and denominator, how far each prints off where the style sets it (`fractionParts`) | `PART_KEEP` or more | its parts by those shifts (`num1`, `denom1`) |
| `dy` | median of how far glyphs print under MathJax's place, without stretched ones (`offLine`) | `OFF_LINE` or more | drawn that far lower |
| `rel`, `bin` | `spacingFit` | below | the space either side of relations and binary operators |

**The spacing fit** (`spacingFit`): where every place holds the same characters, it takes each glyph's drift from the
first. Each relation or binary operator moves what follows by its space. The least-squares change, held towards the
style's by `RIDGE`, is kept where `KEEP` or more, clamped to `MOST`. Full-size parts (`FULL_SHARE`) can be fitted too,
and `nearest` keeps the fit nearer the printed width. A formula whose places differ gets no fit.

The run also holds `_f`, `_ph` (printed size: the placeholder where it does not compile), `size` where off the text's,
and `eq` 1 on a scheme. A re-set text keeps formulas at their printed size.

## A document's equation style

`style.json` sets MathType's values for every formula. `documentStyle` is that with what the document's formulas show
otherwise, its cause the editor and its spacing preferences.

**Measuring** (`measured`): every formula is read, typeset with its settings, and paired by place. A measure moves the
style only with `MIN_PLACES` measurements and a median of `KEEP`. In order:

| Field | What is measured | Moves |
|---|---|---|
| `params` | each place kind's vertical shift: display fractions' parts, first-level scripts, a power in a denominator or under a radical | `num1`; `denom1`; `sub1`, `sub2`; `sup1`, `sup2`; `sup3` (`ROUNDS`, twice) |
| `ink["⋅"]` | MathType's dot between digits, ink gaps | where off by `DOT_KEEP` |
| `ink.point` | a text point, by ink where its ink gaps spread less than its boxes' | so |
| `cdot["·"]`, `point` | Word's dot and text points, on boxes | where `DOT_KEEP` |
| `bracket` | ink gap from a bracket to an ordinary beside it | where `KEEP`; dropped unless nearer the print than boxes |
| `op_ink` | ink gaps of operators between operands | where its formulas come out nearer |
| `op_shift` | an operator's place in its gap | by character |
| `matrix_gap` | a matrix's column step | added |
| `script_frac` | fractions in powers, by the power's base (`sup`, `close`): parts and bar shifted; `rule` the bar's thickness | a kind's three together |
| `surd` | radicals on the line | `floor`, `over`, `foot` |

**Kept**: in `courses/<course>/pipeline/cache/maths-styles/<doc>.json`, stamped by `styles.ts`'s module graph,
`glyphs.json`, `advances.json`, `style.json` and the document stamp. `convert` measures each document once, in a `style`
task, before its questions. A process without MathJax uses the shared style.

**Carried**: `maths_styles` lists the paper's document's style, then the scheme's (`styleEntry`). A run's `eq` names its
style: absent the paper's, 1 the scheme's. The editor typesets with them too ([../site/editor.md](../site/editor.md)).

## MathJax

### Starting it and typesetting (`maths/mathjax.ts`)

- **`startMathJax()`** loads MathJax 4.1.3 with the Termes font, configured by `mathjaxConfig`: TeX with `mathtools`,
  `cancel` and `boldsymbol` up front, and `noundefined`, `autoload` and `require` dropped, so an undefined command is
  TeX's error and a typeset never waits; SVG, no font cache, no line breaking. Every range is loaded first, so `tex2svg`
  is synchronous. `install` then tunes it.
- **`typeset(tex, own, style)`** gives a size-free result: `ok`, `error`, width, height, depth, each glyph and rule with
  its place, the SVG. Memoised per worker (`MEMO`).
- **`sized(t, size, sy)`** scales to pt.
- **`fills(t)`** lists every path, rule and table line with matrix and clips, for the look.

**The walk** gives each glyph and rule its place, by the MathML node each group draws (`ROLE`). Nested viewports are
followed. A point's variant is reported as the point it draws.

### The tuning

One module, `site/js/core/mjtune.js`, used by the converter and editor alike. Its files:

- **`glyphs.json`** (`tools/mathjax_glyphs.py`): the papers' glyphs in MathJax's format, traced from the designs printed
  ([../fonts.md](../fonts.md)): Times New Roman's letters, Symbol's upright Greek and signs, MT Extra, digits from
  sqa-font at `number`; `serif`, `letters`, `largeop`, `arrows`, `delimiters`.
- **`advances.json`**: `advances`; `sub` and `sup` shifts by base; `fence`, `fence_l`, `fence_glyph`.
- **`style.json`**, the shared style (each field's evidence in its `"_"` note):

| Field | What it sets |
|---|---|
| `script`, `number` | scripts' and numbers' shares |
| `fence`, `strut` | a tall bracket's reach and least height |
| `stretch`, `stretch_pad` | the tallest bracket stretched rather than in pieces; its side space |
| `matrix_gap`, `matrix_row` | a matrix's spacing |
| `bracket` | the ink gap between a bracket and an ordinary |
| `frac` | a bar past its parts; the space beside a fraction by neighbour's class |
| `ink`, `cdot` | MathType's dot by ink; Word's on its box |
| `close_sup` | a power on a closing bracket raised at least so far |
| `script_frac` | a fraction in a power: parts and bar raised by base; its bar's thickness |
| `tall_limits` | limits beside a tall ∫ |
| `surd` | a radical's bar, foot, side gaps and index |
| `fn`, `script_gap` | a function name's ink gaps; the extra after a script |
| `space`, `params` | TeX's spaces; MathJax's font parameters |

A document's style adds `point`, `op_ink`, `op_shift` and may change what its measures move.

### What `install` does

Once per MathJax; hooks read the current style, so `setStyle` changes it without reinstalling.

- **Glyphs**: `glyphs.json`'s over Termes's; each advance added to the width.
- **No italic correction** (`uncorrected`), as MathType sets letters. Scripts take their `sub` and `sup` shifts.
- **Radical signs** in steps up to 6 em (`surdSizes`), each drawn as printed (`surdGlyph`), not Termes's heavy check.
- **Roots by their ink** (`spaceRoots`): `surd.inside`, `surd.end`, `surd.left`, `surd.index`, the same in every
  document.
- **Tall brackets** (`Mo`): up to `stretch` a stretched glyph with `stretch_pad`; taller, pieces, spaced by `fence` and
  kin. An operator moves by `op_shift`.
- **Fractions**: the bar `frac.over` past its parts.
- **Each formula's tree** (`postFilters`), in order: a bracket pair spaced as ordinary; `selectors`; `spacePoints`;
  `spaceBrackets`; `spaceOperators`; `spaceTrailing`; `spaceFunctions`; `spaceFractions`; then `num`, `arrow`, `ss2`, a
  centred matrix's spacing, `close_sup`. A fraction in a power takes `script_frac` by its base (`makeFraction`,
  `getFractionBBox`). A gap after a script is measured from its ink.

**`settings(own)`** applies a formula's own settings; a space of 0 is set as 0.0001 em, since MathJax reads 0 as none.

**Points.** A formula's point is the character with a variation selector where printed on another face's advance.
`VARIANTS` draws each from a private code.

## The export's maths entries

`assembleQuestion` calls `useStyles` and, per text, `mathsOf(runs, size)`: each formula drawn in its document's style,
keyed by `mathsKey`:

```
<size to 2 places>[/<ss>][e<eq>][s<ss2>][r<rel>][b<bin>][n<num>][a<arrow>][t][l][y<sy>]|<LaTeX>
```

(`t` serif digits, `l` sans letters.) Each entry is `{w, h, d, svg}` in pt. A formula that does not compile has none;
the site draws `_ph`.

**The layout measures formulas as MathJax draws them.** `mathsMisses` makes the cache's miss handler `entryOf`, so a new
size is typeset on the spot. The cache is emptied per question. The site export draws each glyph from the course's sheet
(`glyphsheet.ts`).

## Checking formulas

### Places (`places.ts`)

`places(expect, typeset, size, num)` pairs printed and drawn glyphs place by place. `byPlace` normalises first: a
bracket's pieces are one bracket, a prime stands on the baseline, a bold letter as the letter, a long arrow by its ends.
It gives the places whose characters differ, and per pair its offset along and across and its size ratio.

### The formula look (`look/formula.ts`)

`lookAt(printed, drawn, size)` compares two inks at `SCALE`:

- **printed** (`printedInk`, `printedInks`): the formula's own glyphs and drawings replayed, `PAD` round its box;
- **drawn** (`drawnInk`): MathJax's paths filled through mupdf, one rasteriser for both;
- on one baseline row, columns aligned by dynamic time warping;
- **fails** where ink unexplained within `FAR` forms a mark of `BLOB`; within the tight tolerance, a mark of
  `CLOSE_BLOB`; or the drawing is `SIZE` taller or shorter. Failing by tight marks alone is `fine`.

### The maths stage (`checks/maths.ts`)

`mathsCheck` names each failing formula by its worst reason: `maths-compile`; `maths-structure` (places' characters
differ); `maths-place` (`WIDTH`, `ACROSS`, `HEIGHT`, `SIZE`); `maths-look`; `maths-fine`. Apart, `maths-malformed`, what
a reader sees broken ([6_checks.md](6_checks.md)): the print against the drawing, and the tree and page alone
(`unsound`, `strays`, `apart`). One unpaired bracket is `maths-split`. Spacing, sizes and small ink differences are
never malformed.

The comparison checks each formula again as the browser drew it.

### Seeing what the reader did

`node pipeline/tools/explain.ts --course C ID glyphs`, `claims` and `why SELECTOR`. Trace points: `constructs.bar`,
`constructs.bar.<test>`, `constructs.fraction`, `formulas.formula`. See [run_and_tools.md](run_and_tools.md).

## Fitting the tuning

| Tool | Writes | What it fits |
|---|---|---|
| `.venv/bin/python tools/mathjax_glyphs.py` | `glyphs.json` | the glyphs from `shared/fonts/traced/` and sqa-font |
| `node tools/fit-mathjax.ts [--course C]… [--write]` | `advances.json` `advances`, `sub`, `sup` | each character's advance and script shift |
| `node tools/fit-fences.ts [--course C]… [--write]` | `advances.json` `fence`, `fence_l`, `fence_glyph`, `sup`; `style.json` `stretch_pad` | a tall bracket's spaces, by ink |

Without `--write` each prints its table. Each reads every question of the formula courses and adds the median to what
the table holds, so run again until nothing moves. Run them on a machine with memory to spare.

**The advance fit**: two neighbours in one place read and typeset alike; printed step less drawn is the first's advance
error. Corrected with `MIN_PAIRS` from `MIN_DOCS`, or `FEW_PAIRS` from `MANY_DOCS`, median and quartiles `KEEP` one side
of zero. Digits are never corrected; bracket pieces are the fence fit's.

**The fence fit**: for formulas with one bracket pair and nothing else as tall, it compares ink gaps round each bracket.
With `MIN_SIDES` and `KEEP`, a stretched side goes in `stretch_pad`, a side of pieces in `fence`, `fence_l` or
`fence_glyph`, a power on a bracket in `sup`.

**After a change** to these files or `mjtune.js`: every document's style is re-measured on the next `convert`, and
settings refitted. Compare flags before and after, and rebuild the site.

## Pitfalls

- **Formulas are on by default.** A course printing none should say `"formulas": false`.
- **`code_faces` reach the reader unconverted.** `structure/region.ts` and `styles.ts` pass names ("times") as families,
  which never match. No formula course has code faces today; one with both would read its Times code as maths.
- **Stacked scripts make a formula even in text-set chemistry.**
- **One misread glyph moves the others' pairing**: the place differs (`maths-structure`) and the fit fits nothing.
- **A change in the reader, or the data it reads through, re-measures every document's style** (names, vocabulary,
  sqa-font's metrics, `course.json`, MathJax's version).
- **Without MathJax a formula is its printed box**, with no maths entries.
- **`mjtune.js` is the editor's too**: run `node tests/run.mjs editor` and rebuild.
- **The look sees only the formula's own ink.** Collisions are the comparison's.
- **Thresholds are tight on purpose.** Do not loosen them to clear flags.

## Decisions

- **No model and no hand answers.**
- **Formulas are LaTeX drawn by MathJax**, never the printed glyphs.
- **Chemistry equations typed as text stay text runs**, not mhchem.
- **The formula glyphs are traced from the papers' designs**, never a font file's outlines.
- **Fix a formula's width, never anchor the text after it.**
- **MathType's spacing by ink.** One rule for every document; a per-document value only where its cause is the
  document's editor.
- **One style per document, not per editor.** A style per editor flagged more formulas.
- **An equation object only widens a formula.** A formula can run on past an object, so cutting there breaks what reads
  right today.
- **Turned down:** a per-document space after function names; operators by ink alone; a matrix's edges by its cells'
  ink.
- **No store of typesets on disk.** A typeset costs about a millisecond.
- **Every per-formula setting can be changed in the editor** ([../site/editor.md](../site/editor.md)). A setting it
  could not show is not stored.
- **Formulas keep their printed size** when a document is re-set.
- **Malformed is what a reader sees broken**, not spacing or size.
