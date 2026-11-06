# Checks, the comparison and the review

How the converter judges its own output, and how a person reviews what it cannot clear. Every question goes through
the per-question checks (`pipeline/checks/`, run by `convert`) and the comparison (`pipeline/compare/`, run by
`compare`), which draws the question with the site's own core in Chromium and compares the drawing with the print.
Their findings become each side's review list entry (`pipeline/run/review.ts`), which the review page shows beside
the print. This file covers every check with its failure codes and thresholds, the comparison plane by plane, the
review list, the review page, verdicts and digests, and what is flagged and how a flag is cleared.

Contents:

- [The checks](#the-checks)
  - [spec, claims, export](#spec-claims-export), [coverage](#coverage), [layout](#layout), [spacing](#spacing),
    [structure](#structure), [reset](#reset), [maths](#maths)
- [The comparison](#the-comparison)
  - [How it runs](#how-it-runs), [The planes](#the-planes), [Words](#words), [Formulas](#formulas),
    [Rows of a re-set frame](#rows-of-a-re-set-frame), [Pictures](#pictures), [Lines](#lines),
    [Collisions](#collisions), [Slots](#slots), [Overrun](#overrun), [The report](#the-report)
- [The review list](#the-review-list)
- [The review page](#the-review-page)
- [Verdicts and digests](#verdicts-and-digests)
- [How a flag is cleared](#how-a-flag-is-cleared)
- [Checking a landing](#checking-a-landing)
- [Tests](#tests)
- [Pitfalls](#pitfalls)
- [Decisions](#decisions)

Terms: a **side** is a question's paper side or scheme side; a **frame** is what the site draws for a piece, a marking
row or the scheme's header row (`ms_head`); a side **in place** is one printed in the house face, drawn where it
printed; a **re-set** side is one printed in another face, set again in the site's fonts
([5_assembly.md](5_assembly.md)). The **house face** is the papers' own sans (Trebuchet 2010), which sqa-font draws.

## The checks

Each check is a stage of `convert` (`run/stages.ts`), a function of the question's context giving
`{failures, counts}`; a report is `ok` when it has no failures. Every failure has a `code` and a `message`, and where
it can a `side`, a `piece`, `ids` (objects), `text` (a line's) or `box` (in the frame), so the review list can mark it
where it was found. Any stage can also fail with `thrown` (an error, `at` the node it came from), `timeout`, or
`bad-input`.

| Stage | Codes | Counts |
|---|---|---|
| `spec` | `bad-input` | `pieces`, `msPieces`, `regions` |
| `claims` | none | per side: `members`, `furniture`, `outside`, `slots`, `conflicts`, `lost` |
| `export` | `correction`, `figure` | `bytes`, `pieces`, `objects` |
| `coverage` | `lost`, `ink`, `doubled`, `unnamed`, `furniture`, `ms_empty`, `outside`, `border`, `totals`, `foreign`, `overprinted` | per side: `furniture`, `slot`, `glyph`, `drawing`, `picture`; `totals` |
| `layout` | `layout` | `lines`, `condensed`, `bad` |
| `spacing` | `spacing`, `kerning` | `pairs`, `off` |
| `structure` | `cell`, `origin`, `slots`, `options`, `marks`, `parts`, `sheets` | `far`, `long` |
| `reset` | `overflow`, `squeezed`, `overlap` | `rebroken`, `scaled`, `track`, `shrunk` |
| `maths` | `maths-compile`, `maths-structure`, `maths-place`, `maths-look`, `maths-fine`, `maths-malformed`, `maths-split` | `formulas`, `failing`, `malformed` |

### spec, claims, export

- **`spec`** reads the question's entry in the committed index (`index/spec.ts`) and fails (`bad-input`) a region on a
  page its document does not have.
- **`claims`** claims each side's items (`structure/region.ts`) and only counts: the items of its pieces, furniture,
  what lies outside the question, slots, the ledger's conflicts and the items no step claimed. The coverage check
  turns these into failures.
- **`export`** assembles the question and its work file (`assemble/question.ts`) and computes the export digest. A
  `corrections.json` entry or a `text_overrides.json` entry that matches nothing (the paper or its reading changed) is
  a `correction` failure, "a correction matches nothing (stale)". A figure file a browser would draw wrong is a `figure`
  failure (`svgFaults()`, `render/svg.ts`): a reference to an id the file lacks, or a pattern whose tile paints nothing
  (a hatching drawn as nothing; : its first finds, 36 files, were the page's other figures' tiles, which
  the replay no longer writes into a figure). A material number of another question in the question's paper words
  ("Map Q1A" in question 2) is a `foreign` failure, the coverage stage's, as review reasons are (the export stage's own
  failures stop export-site: a reason a verdict clears must not), malformed: a region given to the wrong question (`foreignMaterial`,
  `checks/coverage.ts`; , Higher Geography 2016's maps passed as ok). It keys on how the numbering prints,
  never on the word before it: the papers print a material number as plain text ("Diagram Q13A", "Photograph Q8B",
  "Image for Q8"), so a Q whose number is set as a script is an index (a charge's Q₁, a quartile's Q₃: AH Physics, AH
  Statistics 2025 P2 Q2), one in the code face a program's output (AH Statistics 2021-22 Q1's quartiles), and numbers
  running three on end with the question's own among them number something of its own (N5 Economics 2021 Q2's quarters
  Q1 to Q4): a question's material is numbered for it alone (Q8A, Q8B), so no misplaced region runs so. Those ten false
  alarms are none. A text
  whose letters or digits stand one over another by `OVERPRINT` (0.75) of the narrower's width, on one baseline, is
  `overprinted` (coverage's too), malformed: a label printed
  twice and read as two ("11000" for 100: revised AH Biology 2014 Q1). The drawn text's characters pair
  with the printed letters in order; 0.75 stands in the empty gap of the bank's 10.8 million such pairs (that label's
  0.85-0.94, the next a condensed "mi" at 0.59).

### coverage

`checks/coverage.ts`: every item in the question's regions accounted for, from the claims ledger. Per side, over the
glyphs (spaces aside), drawings and pictures of its pieces:

| Code | Fails when |
|---|---|
| `lost` | An item of a piece that is not furniture and that no object holds (unclaimed, or claimed for an object that never came). One failure per side, listing up to six |
| `ink` | Ink the piece's region prints that the page model lost before any step saw it (Lost ink, below): each blob, where it is, the characters the reading left out there. Malformed |
| `doubled` | Each conflict of the ledger: a step tried to claim an item already owned. A bug by construction |
| `unnamed` | A glyph set as text whose character is U+FFFD (nothing named it); a figure draws one as printed |
| `furniture` | A drawing wholly inside a figure's printed box (`INSET`, 1 pt, all round) taken as the page's own furniture (a header's, repeated, a margin's or column rule: `PAGE_FURNITURE`; not a figure's piece hidden under its later fills, unseen in print too), so left out of the figure: the page's furniture runs across a figure, never inside it (a graph's upright taken for a gutter rule). A reason and malformed |
| `ms_empty` | A scheme side with pieces that shows nothing but its slots: no text glyph, no figure (a row taken by the next question's) |
| `outside` | Paper side: on a page of the question, text in no question's regions at all (an index error), but for a part's own heading, which a question's `context` names; one failure per row of it |
| `border` | Paper side: two of the question's pieces whose regions meet across a printed upright that is not furniture (`UPRIGHT`, 1.5 pt wide at most, running `SHARE`, 6 pt, past the border either way): a ruled table or a figure cut between two parts. A reason and malformed |
| `totals` | Paper side: a printed total (the document's measured totals) within `TOTALS_NEAR` (20 pt) of the question's regions, not inside another question's, differs from the question's marks (1 for multiple choice); a part's or section's total the index records in the question (`part_totals`: [2_index.md](2_index.md), "Totals") is not counted |

`outside` is found on every question of the page, as the text belongs to none of them.

**Lost ink** (`checks/ink.ts`, ; a ringed number's box counts as read, its second digit in its one
character). Coverage counts what the page model holds, and the comparison
replays the page model's items: both agree on what the reading lost. So each page is also drawn by replay at `SCALE`
(2 px/pt): every op, the print; and the page model's items, those furniture finds hidden left out (as a cover hides
them), its drawings, pictures and paint-outs as printed and its glyphs laid over them (a content glyph shows: one
printed twice, before and after a white box, is held by its first copy, old Higher Physics 2010 Q9's "6 Ω"), a
character assembled from pieces (no one glyph of the trace's) as its box. Grey under `INK` (160) in the print with
none under `KNOWN` (230) in the model's drawing a pixel round is lost; blobs of it (`JOIN`, 2 px) of `MIN` (6 px) or
more, each in the piece whose region holds its middle, fail. Once per document, cached in the course's
`pipeline/cache/ink.sqlite` by the document stamp (the trace, the names, the page model's code), this code and the data the furniture reads. It
found, on the first pass over the bank (2026-10-27), 34 sides losing ink, every one a reading or furniture fault
since fixed: filled rings, frames of two rectangles drawn opposite ways and photographs clipped round their subject
taken as covers of what shows through them, clipped curves and fills whose ends lie outside their window taken as
unprinted, a band crossing digits hiding them, and masked gradients replayed without their masks.

### layout

`checks/layout.ts`: every text line as the site's layout model places it, in the printed face, against where it
printed. For each text object of each side, and the scheme header's titles, the model places the text with a measure
of each run's printed width (`printedWidth`):

- a glyph of a run the site draws in sqa-font, sqa-code or sqa-serif is measured by those fonts' advances and
  kerning (`drawnAs`: a code face's printed spacing is its run's tracking); any other glyph by its printed advance and
  the document's own kerning;
- a space put back by the reading takes the document's word space; a run's tracking (or a `track` correction's on the
  glyphs it pins) and horizontal scale `sx` count; a paragraph printed unkerned (`kern` 0) is measured without
  sqa-font's pairs; a sign's variant is measured with its selector;
- a formula takes its printed width (its placeholder's): its drawn width is the comparison's to judge.

Each line's start (`dx`) and baseline (`dy`) are compared with its print; a turned line is measured as its own line, by
width only. Its width (`dw`):

- **on a house document** the line is measured whole, ending at its last letter (the tracking the model counts after
  it draws nothing);
- **on a document to be re-set** word by word with the line's own tracking (the median gap between its letters past
  their kerning, letters within the rows' `WORD_GAP` of each other, from five pairs or more; a word parts where a gap
  passes the tracking by `WORD_BREAK`, so a line set letter-spaced is measured word by word), since such lines' spacing varies (old justification, Word's equation
  spacing): `dw` is the largest word's difference. A word whose letters overlap by more than `OVERLAP` (0.03 em: set
  at another program's widths) or whose own spacing (three pairs or more) is `CONDENSED` (0.007 em) tighter than the
  line's (Word's condensed character spacing) is set aside (`condensed` counts the lines where such a word is off);
- a line holding a circled number or capital is not width-checked (sqa-font's rings are wider by design).

| Constant | Value | Meaning |
|---|---|---|
| `POS_TOL` | 0.5 pt | start and baseline |
| `WIDTH_TOL` | 0.5 pt | a house line's width |
| `WORD_TOL` + `DRIFT` | 0.5 pt + 0.002 × the line's printed width | a re-set line's words (Word rounds its positions) |
| `WORD_BREAK` | 0.03 em | a gap between two glyphs, past the line's tracking, that parts words |

A failure (`layout`) names the page, the line's text and `dx`, `dy`, `dw`. On a paper side kept in place that has
been compared, the review list leaves layout failures out: the comparison's words judge it there.

### spacing

`checks/spacing.ts`: a house document's letter pairs printed apart unlike the site sets them. For each pair of
house-face letters in a run drawn in sqa-font (same font, size and direction, neither a character a reading made),
the printed gap is compared with what sqa-font's advance, its kerning (none in a paragraph of `kern` 0), the run's
tracking and its horizontal scale give:

| Code | Fails when |
|---|---|
| `spacing` | A pair is `PAIR_TOL` (0.03 em) or more off, or `PAIR_PT` (0.3 pt) at a large size. The failure carries `entry`: what a `track` correction of its word would pin (question, document, page, word, first glyph's origin) |
| `kerning` | A paragraph printed partly kerned and partly not (kept kerned); on a re-set document, once per side, a document whose kerning is mixed (`structure/runs.ts` `docKern`) |

The site sets each pair as sqa-font does: a spacing finding is a flag, not a change. Where it is a pattern (a pair the
font kerns, a paragraph printed unkerned) the converter or sqa-font is fixed; where it is a one-off that, set the
site's way, runs into a line or a drawing, it takes a `corrections.json` entry ([How a flag is
cleared](#how-a-flag-is-cleared)). The scheme's header row is not checked.

### structure

`checks/structure.ts`, on the assembled question:

| Code | Fails when |
|---|---|
| `cell` | A table cell's child reaches past its cell by more than `CELL_OUT` (2 pt left or right, 3 pt above); a turned text by its turned box |
| `origin` | Two rows of a scheme, from one page, start more than `ORIGIN` (2 pt) apart: each frame is compared alone, so nothing else sees one row set off from the next |
| `slots` | The paper side has no question number slot |
| `options` | A multiple-choice question whose options were not found (option groups, a table's row keys or a diagram's labels: `assemble/options.ts`) |
| `marks` | A written question's leaf part with no marks on the paper, or in the scheme where the scheme has a Max mark column (a marks slot, or marks printed as text). A part the classification gives no marks (marked with another) needs none; a question without parts, or whose parts are marked together (the facts' "q"), needs marks somewhere |
| `parts` | A leaf part with no marking row: its own, an ancestor's, or a whole question's (`q`) |
| `sheets` | The question names a supplementary sheet its paper lacks (the index's `sheets_missing`) |

Figures whose labels lie far from them (`far`) or run to five words or more (`long`) are counted, not failed; the
review list gives them reasons only on a side something else holds open (: 30 sides open for labels alone,
judged against the print on 2026-11-01, were all right).

### reset

`checks/reset.ts`, from each re-set side's report in the work file:

| Code | Fails when |
|---|---|
| `overflow` | A text still runs past its room after the fit |
| `squeezed` | A justified line runs `SQUEEZED` (12 pt) past its text's width: its words are drawn over each other (malformed) |
| `overlap` | Two objects overlap after re-setting that did not in print (the failure says how deep, in pt, and where) |

What was re-broken, scaled with its figure or table, tracked or shrunk is counted. The review list lists re-broken
paragraphs and shrunk labels as reasons (a re-set side with none is cleared); overlaps are a reason but not "malformed" (boxes meeting, a power beside its letter, often
look right). A word with no printed letters to pair, a formula's among them, counts as printed where it is drawn less
its frame's move, so only what the re-set moved reads as a new overlap.

### maths

`checks/maths.ts`, on a course with formulas: each formula of each side as MathJax sets it against its print, but one
a `text_overrides.json` entry replaced (`assemble/textfixes.ts` `replacedFormulas`: its piece and its LaTeX as read),
whose drawing is the hand fix's (old Higher Mathematics 2014 MS Q21's dy/dx row stayed "Malformed" once fixed). A
formula fails with its worst reason's code, in this order:

| Code | Fails when |
|---|---|
| `maths-compile` | MathJax cannot typeset its LaTeX |
| `maths-structure` | A glyph is set in another place of the formula than it was read in (`maths/places.ts`: base, superscript, numerator…) |
| `maths-place` | A formula over 2 em wide drawn more than `WIDTH` (5%) wider or narrower; a glyph more than `ACROSS` (0.25 em) along or `HEIGHT` (0.1 em) up or down from where printed; or a glyph's drawn size off its printed by more than `SIZE` (1.15 times) either way |
| `maths-look` | Its ink is unlike the print by the formula look: ink of one side the other cannot explain within `FAR` (0.15 em), `BLOB` (0.025 em²) of it in one place; or drawn more than 1.3 times taller or shorter (and more than the rows' tolerance) |
| `maths-split` | One bracket with no partner: the rest of the formula read as text (below) |
| `maths-fine` | Only the look's tight marks: `CLOSE_BLOB` (0.02 em²) of ink unexplained within `TOL_Y` (0.08 em) and `TOL_X` (1 px): shapes and places a little off |

Besides, a formula a reader would see broken also fails `maths-malformed`:

| Reason | What it finds |
|---|---|
| does not compile; set otherwise than read | as above |
| a glyph `MALFORMED.dy` (0.5 em) or more off its printed level | a power read as a denominator, limits as a subscript |
| brackets round nothing | `\left( \right)` with no gap: what they held read as text beside them (printed empty, they keep their gap, `\kern`) |
| a script with no base | a prescript on anything but a letter, a script on nothing (`unsound`): the formula cut before its base, a vector's rows read as a script |
| two or more brackets unpaired | a bar read as a bracket, a formula cut at both ends |
| "…" printed inside it | a glyph it does not hold, and no hidden one nor an examiner's mark, whose ink's middle lies inside its ink, with something of the formula after it on its line, `strays`: a lost exponent, a sign on a row of its own, the limit of an integral; past a shorter part's end it stands beside the formula, a mark by a denominator |
| "…" printed as a script, set on its line | a glyph printed at `SCRIPT_SIZE` (0.8) of its drawn size or less and `SCRIPT_OFF` (0.1 em) or more off its line, where MathJax sets it on the line (in no script's place): a subscript or power read as text (E step 1: AH Physics 2008 Q8's F(E) and F(G), old Higher Physics 2008 Q24's R(T), Mechanics 2024 Q19's Q^{r}P, old Higher Mathematics 2014 P2 Q5's power read as a fraction). Both limits stand in the empty gap of the pairs drawn on their lines in the ten courses with size flags (shares 0.58-0.75, then 0.85 up; offsets 0.089, then 0.126 up). A glyph in a script's place printed smaller still (a minus in a power) is no case: its LaTeX sets it as printed |
| "…" printed but not set | a letter or digit the formula read (`f.glyphs`) that the printer's expected places (`f.expect`) hold no entry for: the printer dropped it, so both sides' places, made from the printer, lack it (: old AH Mathematics 2015 Q10's arrows lost "goes to"; signs are left out, 41 folded into constructs) |
| read apart | another formula set against it (0.4 em along or less, half the smaller's height shared) with its baseline `OFF.levels` (0.3 em) or more off: `apart`, a construct homed on the wrong row; a brace down several lines stands beside them all and counts for neither, nor does a lone full-size letter (`LABEL` 0.85), a graph's axis by a label |
| part N em off | a part `OFF.part` (0.75 em) or more from what holds it (a fraction's denominator from its fraction): each place's own shift, which the glyph test cannot see, a part measured against itself; not a root's radicand, which moves with its root |
| N em from its neighbours | a glyph `OFF.along` (1 em) or more from the median of the `NEIGHBOURS` either side, drift along the formula aside; not an arrow, MathJax's measured from its other end |
| drawn N times as tall | `OFF.tall` (2) times taller or shorter: a brace stretched to no height, an integral's size lost in a script |

Each limit was set on the Mathematics courses and AH Physics, against the print by eye (2026-10-31). Ink lost alone is
no reason: the largest marks the formula look finds are spacing as often as a lost glyph, so that stays with
`maths-look`. A lone tall bracket is no formula's box: a brace down three lines of working holds them, and they are its
neighbours, so it takes no part in the stray or read-apart tests.

`maths-split`, no malformation: one bracket with no partner, the rest of its formula read as text ("(1 +" in the text,
"a)ⁿ ≥ 1" a formula). The line reads right, in two faces; counted, so that a change that cuts formulas shows, and not in
the review's malformed queue.

The formula look (`look/formula.ts`: both inks at 3 px/pt, aligned column by column by dynamic time warping, `INK` 170)
is in [4_formulas.md](4_formulas.md); the comparison runs it again on the browser's drawing.

## The comparison

`node pipeline/run/cli.ts compare --course C` ([run_and_tools.md](run_and_tools.md#compare)). Each exported
question is drawn by the site's core as the site draws it, captured, and compared frame by frame with what it was
converted from, replayed from the PDF. Everything is at `SCALE` 3 px/pt (`render/layers.ts`), boxes in the frame's
points.

### How it runs

1. **What is stale.** A question is compared again when its compare key (export digest and work file hash) or the
   checker stamp differs from its stored comparison's ([run_and_tools.md](run_and_tools.md#caches-and-stamps)).
2. **The browsers.** The main thread launches up to `BROWSERS` (3) Chromiums (Playwright), no more than the stale
   questions fill at `PAGES` (2) pages each, with `--force-device-scale-factor=3`, `--disable-gpu-vsync`,
   `--disable-frame-rate-limit` and `--disable-checker-imaging` (no picture decoded after its tiles are rastered).
   Each page holds `tools/devsite/pieces.html`; the files it asks for are served from the repository and the
   course's export by Playwright's routing, nothing listening.
3. **Drawing** (`compare/browser.ts`). The question, with each slot's printed text from its work file, goes to
   `window.pack(q, opts)`: the paper's pieces, then the scheme's frames (filled as the scheme shows them, `scheme.js`
   `filled()`), then its header, each at whole CSS pixels (1 px = 1 pt), 8 px apart, down a column until the next would
   pass `MAX_PX` (8,000 device pixels), then the next column (Chromium captures at most 16,384 px a side, and a tall
   question in one column would pass it). For each column the window is sized to it
   (`Browser.setWindowBounds`), `window.show(k)` shows it (the first call adds the frames and waits for every face and
   picture), and CDP's `Page.captureScreenshot` takes the whole window; its size is checked against the column's.
   `show` returns each frame's meta: its clip, origin, objects' drawn boxes, slots' shown texts and each text's formula
   boxes with their heights over the baseline.
4. **Comparing.** The capture is saved (`cache/captures/<id>.json` and `<id>-<k>.png`) and the question goes to a
   worker as a `compare` task at once, so drawing and comparing overlap. The worker decodes the planes, makes the
   printed planes by replay when a check first wants them, runs the frame checks (`compare/frame.ts`, each check a file beside it), and returns the
   report with the question's new review entry. On a course with formulas the worker starts MathJax and empties the
   site's maths cache before each question, as a convert worker does, so the entry's marks are laid out as a
   conversion lays them out, never with another question's formula boxes.

A capture of the same export by the same drawer stamp is reused: a change to the checks alone compares again without
drawing. The comparison needs no structure and no page model: what it replays (each region's selections for the
planes, each letter's box and face, each formula's glyphs) is in the work file.

### The planes

The capture's three colour channels are three grey planes (`compare/planes.ts` undoes all five PNG filters in one
pass). `pieces.html` draws each kind of ink in its own channel:

| Drawn plane | Channel | What `pieces.html` puts there |
|---|---|---|
| graphics | red | Pictures through the `#lumR` filter (their luminance in red, green and blue white), multiplied; rules, shapes and answer lines recoloured to their luminance; underlines drawn cyan, so they are graphics, as printed |
| text | green | Runs and slots drawn magenta, so green alone carries their ink; each text and slot lifted over every graphic (`z-index` 2) and multiplied whole, so a line under text stays in red |
| formulas | blue | `.maths` through `#lumB` |

All twelve faces (sqa-font, sqa-code, sqa-serif in four styles) are loaded before the first capture.

The printed planes are made by replaying the PDF's own drawing operations into a grey pixmap, each region in its band
of the frame (`render/layers.ts`, `compare/original.ts`): the page run at `SCALE`, each region's draw device moving it
to its place, so several frames' regions on one page take one run (`framesPlanes`), the ops a hand move moves drawn
moved (the selection's `shift`, [5_assembly.md](5_assembly.md#moves)):

| Printed plane | What it holds |
|---|---|
| text | The frame's text: its texts', cells', options' and slots' glyphs, a circled number's ring with its digit, in black |
| lines | Its drawings (underlines among them), pictures and shadings, in colour turned to luminance (`LUMA` 0.2126, 0.7152, 0.0722, as `#lumR`); the rules of the question's tables, frames and shapes running `RUN` (2 pt) or more down through the region, whatever piece holds them; the furniture's pieces of a rule those run on into (within `JOIN`, 0.5 pt); a figure's drawn text and the white it paints over its ink |
| head | Horizontal rules printed in the `HEAD` (1 pt) above the frame's top, whoever's: they only explain a rule drawn there |
| a formula's ink | Each formula's own glyphs and drawings, replayed where it printed (`look/formula.ts` `printedInk`), made together, each page run once for them all (`printedInks`): the maths check's a side's, the comparison's a frame's when it first asks for one (kept: the look and the rows ask for each) |

Left out of the printed planes: furniture, working notes, other questions' items, answer space (the site draws it with
the part's space; but rules the frame draws as its shapes are kept), and formulas' glyphs and drawings (each formula
is judged on its own). The scheme's header row takes every item in its region. The last region is drawn `FOOT` (1 pt)
past the frame's foot, the drawn side cut so too, so a rule printed across the foot is on both sides; a re-set frame
shorter than its print is drawn to its print's depth.

Ink thresholds (grey levels, 255 white): `INK` 140 for text and dark lines and `LIGHT_INK` 220 for light drawings
(`look/ink.ts`); `LINES_INK` 180 for the lines check; `LINE_INK` 110 for the lines a text may collide with and for
overrun; the formula look's `INK` 170.

### Words

`compare/words.ts`, for every word of every text on every frame. Each printed letter's box about its baseline and its
face code (`lh` in the work file) are known. Face codes: `1` the house face, `b` its Black, `m` Trebuchet MS, `t`
Times New Roman, `c` Courier New, `y` Symbol, `d` a dingbat face, `0` another (among them a face the document does
not embed, which prints in the builtin drawing it: [1_reading.md](1_reading.md#fonts-a-document-does-not-embed)). A
letter is **in its own design** (`sameDesign`) where the site draws it from that face's traced design: Times in
sqa-serif, Courier in sqa-code, and the house face, Trebuchet MS, Symbol and the dingbats in sqa-font, or in sqa-scheme
(sqa-font's drawings on Trebuchet MS's widths, looked up by its style without the family's prefix), where
`shared/fonts/sqa-font-sources.json` says its glyph was traced from that face.

**A house word** (the frame in place, every letter printed in the house face and in its own design at one size, none
drawn as another character) is compared whole: its drawn ink placed on its printed within `SHIFT` (±0.18 em across,
±0.061 em down, of its size), ink within `TOL` (0.061 em: 0.67 pt at 11 pt, a pixel at least, `TOL_PX`) of the other
side's explaining it. A word with a letter printed under `SCRIPT` (0.85) of its largest letter's size, a script's, is
compared letter by letter (below): whole, at its largest letter's em, one digit's ink explained another's (;
`SCRIPT` stands in the empty gap of the house letters' sizes, 0.78 to 0.90 of their text's tallest). Each side's ink counts only in its own box and
where both crops look, and each side's line art (grown by 2 px) is no word's ink. It fails:

- **unlike its print** where what neither side explains holds a blob of `AREA` (0.004) of the word's em², the em its
  letters' printed size, at least `MIN_EM` (9 pt);
- **off its place** where it is drawn `POS` (0.75 pt) or more from its print, less what the formulas before it on its
  line moved it;
- **regular or bold against its print** where most of its letters printed bold (the work file's `lw`) and it is
  drawn regular, or the other way (any word, house or not; a work file made before `lw` is not weighed so). By ink
  alone a word losing its bold was missed half the time;
- **heavier or lighter** where its summed darkness (a stroke's weight, wherever its edge falls between pixels) is
  more than `WEIGHT` (1.3) times the print's, or the print's more than 1.3 times its (words with under 0.02 em² of
  ink are not weighed).

**Every letter at both ends.** The drawn letters are paired with the printed ones in order, so a text whose drawn
letters run out before its printed ones ("N printed letters not drawn after …": a last word lost) or past them ("N drawn
letters not printed") fails, but a text the course's `text_overrides.json` changed (`edited` in the work file). Paired
from the drawn side only, a last word deleted was flagged 0 times in 111.

A word in place only because a formula before it is drawn wider or narrower than printed is the formula's finding:
its line's formulas get one "formula drawn N pt wider than printed, carrying M words of the line along".

**Any other word** is compared letter by letter, each at its printed size (sampled at the printed scale where the
frame is re-set), placed by the ink in its own box within `LETTER_SHIFT` (0.15 em), ink within `TOL` of its size (a
pixel at least) explaining ink, its neighbours' overlapping boxes left out:

- a letter in its own design fails at `AREA_LETTER` (0.006 em²) or, in place, by its place: `POS`, or `POS_MS`
  (2 pt) along its line for a letter drawn in sqa-scheme (`spacedAsSet`: its letters on their printed advances, its
  line's spaces as the fit sets them, not as Word stretched them); the word's letters in their own design are weighed
  together, as a house word is;
- a letter in another design (the Black, a face the site has not, a raised full stop drawn as a middle dot) is judged
  at the formula look's tolerance, `FAR` (0.15 em), and `AREA_OTHER` (0.025 em²).

**A re-set word** is judged by its place against its line, not the page: re-setting moves whole blocks by design (an
old paper's lines on the newest paper's leading, its label column on the newest grid, what lies under a text that
grew). Each line's move is its letters' median offset down (by their baselines, brackets aside where it holds anything else: a stretched one's ink is no measure) and its first word's along. A word in
its own design fails `POS_DOWN` (1 pt) off its line's move down, `POS_DOWN_OTHER` (1.5 pt) on a line mostly in
another design than printed, or `POS_ALONG` (2 pt) along off the word before it (a jump, not the drift of widths a
little apart). Along is judged only on a line with `SAME_SHARE` (0.8) of its letters in their own design, not
tracked, with nothing drawn in sqa-scheme. Judged along like the rest (2026-11-04), N5 and Higher
Mathematics and Higher History's misses of 2 pt or more went about 60 to 1,400, with no gap in their sizes to set a
tolerance in: a justified line's words a few points off word by word, its spaces stretched in print and not in the
re-set (the fit's), and documents whose Trebuchet MS advances differ from the face's. The
re-set holds the same lines (`heldAlong`), so the two never pull a line two ways. A re-broken text's places are not
judged.

A turned text is compared in its own frame: both sides' planes sampled along its line from its corner, an em round.
Words with a circled number or capital (`CIRCLED`, ① to ⑳, Ⓐ to Ⓩ) are not checked: sqa-font's rings are another
size by design.

### Formulas

Each formula of a text, as the page drew it, against its print:

- **not drawn**: the page drew no box for it ("formula not drawn": malformed);
- **its look**: the blue plane in its drawn box and `FORMULA_PAD` (0.3 em) round it, another formula drawn within the
  pad whited out (the next line's in a scheme's cell), sampled at its printed size where it is drawn at another (a
  fitted group's), cut to the rows the capture shows where it reaches past the frame, against its printed ink, by the
  formula look ("formula drawn unlike its print: …");
- **its place**: in place, its drawn start and baseline within `FORMULA_POS` (1 pt, as a distance) of where
  printed. On a re-set frame, its baseline within `FORMULA_POS` of its line's move (`POS_DOWN_OTHER` on a line mostly
  in another design), and along, where the line's along is judged, within `POS_MS`: from its line's start for one
  starting a line of its text, else by its gap from the ink before it (within `FORMULA_BACK`, 1.5 em) against the
  printed gap. A formula alone on its printed line is judged with the rows. Re-broken texts are not judged.

### Rows of a re-set frame

Each re-set line and each formula alone on its line, by its printed baseline, against the other objects printed on
the same line (baselines `ROW`, 1 pt, apart): its move down against the median of theirs (those in their printed
design first; one in its printed design against its likes only), within `FORMULA_POS` for a formula, `POS_DOWN` where
all are in their own design, else `POS_DOWN_OTHER` (a line starting with a tick or a cross in a design the site has
not, `TICK_DROP`, 0.25 em: old Higher 2010-11's prints that much lower than sqa-font's); and along, where the frame keeps its printed sizes (its letters'
median scale within `KEEPS`, 0.02, of 1: an old scheme's Times), its start against theirs in the same container (a
table's cell) within `POS_ALONG`. It finds a line of working drawn off the "=" beside it, a text started a few points
left of its print, a raised reference drawn on the line. And where the line before is not judged along so (in another
design than printed, or the frame at another size: where re-setting moves what follows it), each against what is printed just before it on its line in its
container, where the two were set together (printed within `SET_WITH`, 1 em of its size, of each other,
nothing printed between, no drawing meeting the second: an equation's arrow its own text, not a structure's atoms
with a bond between or under them): their gap as
drawn against as printed, within `POS_ALONG` and the gap's own share of the frame's re-set scale (: old AH
Chemistry 2011 Q12's arrow had been drawn 21.5 pt off its equation, 2.6 pt in print, with nothing reported).

### Pictures

Each `img` object (a picture, a figure's file) with a printed box: the lines plane in its printed box against the
graphics plane in its drawn box, ink at `LIGHT_INK`, a run-on table's foot band left out of both, as of the lines
([Lines](#lines): the print's page-foot rule there, which a nested table's foot shares, the site's a little lower). A
picture printing under `MIN_INK` (20 px) of ink is not compared.

| Fails | When |
|---|---|
| "picture drawn empty or faint" (malformed) | The drawing has under `PICTURE` (0.25) of the print's ink |
| "picture drawn unlike its print" | Placed within ±3 px (ink within 2 px explaining ink), under `SHAPE` (0.8) of both sides' ink explained |
| "a piece of the picture not drawn as printed" | An unexplained piece of `PIECE` (2 pt²) or more: an arrowhead, a leader; or, in a vector figure, dark ink only a lighter shape explains, `DARK_PIECE` (20 pt²) of it |

In a figure holding a raster picture (`raster` in the work file), a pixel counts as unexplained only where its print
and the drawn pixel nearest in tone within one of it differ by more than `TONE` (40 grey levels), and pieces are taken
after a pixel's erosion at half `PIECE`: a resampled, re-encoded picture's soft edges and mid-tones cross the threshold
apart. In a vector figure, dark ink (under `INK`, 140) is explained only by the other side's ink nearly as dark (under
`INK` + `TONE`, 180) within the 2 px: by place alone a grey band's edge (188) explained a black outline lost beside it
(Higher Computing Science 2026 Q16's fig-2). Such pieces count from `DARK_PIECE` (20 pt²), in the gap
measured on five courses' stored compares: the print and the site draw a thin line's ends a little apart, 19 to 86 px;
that outline is 2,208 px. Not every pixel is judged by its tone: the print draws a thin line darker than the site, and
998 of 2,478 clean sides opened that way.

### Lines

Per frame, its rules, shapes and underlines: the printed lines plane against the drawn graphics plane, at
`LINES_INK` (180: a light fill is no line). Left out of both: pictures (their own check) and answer space (the site
rules it its own way), a table run on over a page's foot band (`runOn` in the work file: the `RUN_ON` over its foot,
where the print's page-foot rule is left out), and on a re-set frame its texts' boxes (their underlines go where they
are re-set), each grown by `LINE_TOL`. On a re-set frame the print is moved first where the export moved something: a scheme column rule its
label column widened (`columns` in the work file, a `COLUMN_BAND` of 1.5 pt either side), a table or shape placed
`MOVED` (1 pt) or more from its print. A rule in the head plane explains a rule drawn on the frame's top.

A line printed and not drawn, or drawn and not printed, `LINE_TOL` (1.5 pt) from the other side's, in a piece of `LINE_PIECE` (2 pt²) or more, fails: "a line printed here is not
drawn", "a line drawn here is not printed". Only what lies outside the left-out boxes is judged, but any of the other
side's ink explains it, a left-out box's too: a box's edge running along a rule cuts it where it is printed and where
it is drawn a pixel apart differently (old AH Chemistry 2015 P2 Q1's orbital boxes, their arrows' texts grown over
their cells' rules).

A line drawn at another weight fails too: what of one side's lines is left after eroding `RULE_THICK` (0.6 pt) from
either side (a rule of some 1.5 pt or more), within `LINE_TOL` of the other side's line, where eroding that line by
`RULE_THIN` (0.3 pt) leaves nothing (some 0.7 pt or less), in a piece of `LINE_PIECE`: "a line printed thick is drawn
thin", "a line drawn thick is printed thin" (a ruled table's thick borders all drawn thin: ).

### Collisions

A text or slot drawn over a line or drawing its print does not touch. The drawn lines are the graphics plane below
`LINE_INK`, plus hairlines (below `LINES_INK` with paper two pixels off on both sides, across or along: a quarter-point
fraction bar is grey at 3 px a point; a shading's speckled edge is not one), grown by a pixel and split into connected
pieces in a window an em round the text's drawn and printed boxes (the em is the frame's text size).

- A text's own ink counts: its glyphs in its drawn box, and its formulas' ink in their drawn boxes (the print's
  formulas replayed where they printed).
- A piece fails where `CROSS` (0.02 em²) of the text's ink lies over it, or `CROSS_FORMULA` (0.005 em²) of its
  formulas' ink does, and that ink runs through it (ink on the line and past both its edges, in a row or column across
  it, a pixel for a text, two for a formula: a line of a table's cell flush with its rule, a power touching a bar,
  text standing on a ruled line are spacing, not collisions), unless the print's text over its lines, grown by
  `TOL` (0.67 pt), touches the same piece within an em of where the drawing does. So a text set on a shape's fill as
  printed passes wherever in the fill it is drawn, and a text pushed onto a rule fails however much the print touches
  other lines.
- A text with a circled number is not checked (its ring is drawing in print, text on the site).

A collision is malformed: it finds a formula part read apart from its formula (a fraction's bar or a modulus bar left
as a line of its own) with the formula set through it, a bond through its atom's letters, a formula pushed into a
cell's rule.

### Slots

A scheme frame's slots (marks, labels, the number): what `filled()` shows in each (run under Node by
`schemeFills`) against its printed text (`fill` in the work file), compared without spaces, outer brackets and
trailing `.`, `•`, `●`, `+`; a label in any case (an old scheme's "A" against the site's "(a)"), after the question's
number printed with it ("1B", "10(a)."), or by its last level (the site shows "(ii)" for a printed "13(b)(ii)"). A
number slot showing nothing is skipped: the number shows once, in the first frame. No pixels are needed.

A paper's marks slots are drawn from the print's own fill, so the drawing cannot show a wrong mark. Instead each part's
printed marks slots ("q" or none: the question's) are added up and set against the mark the site shows there (`ui.js`
`fillSlots`' own: the part's marks, or the question's), "marks M, printed P" at the part's first slot (`paperMarks`;
part marks seeded wrong were flagged 0 of 40).

### Overrun

Each text that is not turned and has no aligned paragraph: a line the layout model draws past the text's width by
more than `DRIFT` (2.25 pt) fails where the part past it meets another object's drawn box (not one holding the text)
or printed ink in the lines plane. And any line or object drawn more than `EDGE_TOL` (1 pt) past the frame's edge and
the room the site leaves its marks there (`MARKS_ROOM`, 8 pt, a digit's: a marks slot sits at the frame's edge; a
wider mark's own width, History's "12", as ui.js's `marksRoom` leaves it) fails: the
capture draws a frame unclipped, but the site's sheet clips `SHEET_PAD` (22 pt) past that, so what runs further is
lost ("… past the sheet's margin: the site cuts it", malformed; : N5 Chemistry 2020 Q10's words cut off
had been cleared).

Text drawn over text is no check of its own: in place every word drawn off its print fails, and re-set text's overlaps
are the reset check's.

### The report

`compare/report.ts` keeps failures only:

```json
{"digest": "<export digest>", "checker": "<checker stamp>",
 "frames": {"paper/stem": {"words": {"n": 39, "bad": []}, "pictures": {"n": 0, "bad": []}, "collisions": {"n": 12, "bad": []},
            "slots": {"n": 0, "bad": []}, "overrun": {"n": 6, "bad": []}, "lines": {"n": 0, "bad": []}, "formulas": {"n": 0, "bad": []}}},
 "objects": {"n": 6, "cleared": 6}}
```

Frame keys are `paper/<piece>`, `ms/<frame>` and `ms/head`; each `bad` item is `{id, why, box, text?, area?}`, its box in
the frame. `objects` counts the texts that had words checked and those whose words all passed.

## The review list

Each question's entry (`run/review.ts` `reviewEntry`, made in the worker after `convert` and after `compare`, stored
in the `todo` table):

```
{id, type, marks, paper, ms?, reset: {side: bool}, todo: {side: {why: [..], marks?: [{piece, box, title}], malformed?: [..], digest}}}
```

- `reset` has a key for each re-set side, true where re-setting re-broke, shrank or overlapped something (the page's
  Re-set filter); each of these is a reason too.
- `why` lists every reason the side still needs a look; `malformed` lists apart what a reader would see broken;
  `marks` place each reason in its frame (a line found by its text, an object by its id, a box); `digest` is the
  side's digest ([Verdicts and digests](#verdicts-and-digests)).
- The entry reads this run's reports and the stored ones of stages not run, and the stored comparison only where it
  compared the current export.

| Reason in `why` | From |
|---|---|
| conversion failed in <stage> at <node>: <message> | A stage that threw (a failure without a side), on both sides; a task that timed out or whose worker died marks its last entry "conversion failed: …" the same way |
| not checked | A check's report is missing (coverage, layout, spacing, structure or reset) |
| coverage: N items | `lost`, `doubled`, `unnamed` |
| coverage: N pieces of printed ink the reading lost | `ink` (malformed), each marked where it prints |
| coverage: N drawings inside a figure taken as the page's furniture … | `furniture` (malformed) |
| coverage: the question's totals, marks or neighbours | Paper side: `outside`, `totals` |
| layout: N lines off | `layout`, except on a paper side kept in place that has been compared |
| the spacing failure's message | Each `spacing` and `kerning` failure |
| maths: N formulas not compiling, set otherwise than read, set off their print, drawn unlike their print, drawn a little unlike their print, naming the first three (`NAMED`) by their LaTeX and measure; each formula marked where the page sets it, the mark's title its measure. Once the side is compared, only compiling and structure: the comparison's look and place of what the page drew are the formula's one reason | `maths-compile`, `-structure`, `-place`, `-look`, `-fine` |
| the failure's message | Each `export`, `structure` and `reset` failure |
| re-set: N paragraphs re-broken, N labels shrunk to fit | The work file's re-set report |
| not compared | No comparison of the current export |
| comparison: N objects not cleared | A paper side in place whose words fail |
| look: N words drawn unlike the print | Word findings on any other side |
| look: N pictures not drawn as printed, texts running into a line, labels not as printed, lines running past their text, rules drawn or left out unlike the print, formulas drawn unlike or away from the print | The comparison's pictures, collisions, slots, overrun, lines and formulas |
| printed: N texts with a raised full stop for a decimal point, drawn as a middle dot | Texts with `raised` letters in the work file |
| figures: N with labels far off; N labels of five words or more | Figures marked `far` or `long`, on a side already open |
| changed since your verdict | Added by the server when a verdict's digest is not the side's ([Verdicts and digests](#verdicts-and-digests)) |

**Malformed** (the maintainer, 2026-10-25: what a reader sees broken, not spacing or sizes): a conversion that failed;
items lost or doubled;
each `maths-malformed` formula ("<LaTeX>: <what>"); every `export` and `structure` failure; a formula not drawn; a
picture drawn empty or faint; every collision; a squeezed text. Re-setting's overflows and overlaps are reasons but not malformed.

## The review page

`tools/devsite/review.html`, served by `node pipeline/run/cli.ts serve` at `http://127.0.0.1:8770/` (`?course=<course>`,
or the course list; the last one chosen is remembered). `review.js` runs it: `queue.js` is the model, without the DOM;
`question.js` and `labels.js` the question on show; `courses.js` the course list; `glyphs.js` and `outlines.js` their
tabs; `util.js` the helpers; `review.css` every style. It reads the review list and verdicts
(`/api/questions/<course>`), each question from the development export, each side's original (`/api/original/…`), and
for the Labels side and the Series filter the site's dataset (`site/data/<course>/index.json`, `taxonomy.json`,
`profile.json`, `glyphs.svg`, after `export-site`) with `classification/runs.json` and `course_reports.json`.

The address keeps the course, and the question and side (`#<id>:<side>`) or the tab (`#glyphs`, `#outlines`). A side the
address names stays listed whatever the filters say. A tab is not carried to another course: opening a course reads no
outlines.

**The course list** (the course's name in the top bar, or `c`; it opens by itself with no course chosen) has every
course with a review list by level: how far its paper and scheme sides have got, and how many are to look at,
malformed, changed since their verdict and wrong (`/api/courses`). The top bar gives the same for the course on show.

**The list** (left) has the filters, then the entries under a heading per paper and section. With no filter by side,
status or checks it has a question each, with a dot per paper and scheme side; otherwise an entry per matching side.
Labels have a dot only with a verdict. Questions with a side changed since its verdict come first, under a heading of
their own. A red `!` marks a malformed side.

| Dot | The side |
|---|---|
| Filled green, filled red | OK, Wrong |
| Green ring | Cleared: the checks and the comparison found nothing |
| Amber ring | Changed since its verdict |
| Empty | Not yet judged |

A side judged or opened stays listed until the filters change, so the list does not shift under you and a verdict can
be gone back to and changed.

| Filter | What it does |
|---|---|
| Status | To look at (not judged or changed, and not cleared; the default), All, No verdict, Changed, OK, Wrong. Remembered |
| Checks | Malformed (the side's `malformed` is not empty), Failing (its `why` is not empty). Remembered |
| All, Paper, Scheme, Labels | The side. Remembered |
| Labels | With the Labels side: the model unsure; challenging, unlike the reports; no labels yet |
| Series | One series of the course, where it has several |
| Re-set | Only questions changed by re-setting |
| Search | Every word in the question's id or label: `2019 p2 q4` |

Labels are judged apart from the conversion: a labels side counts in no tally and is listed only with the Labels side
chosen, or under OK or Wrong once it has a verdict.

**The question** (right): a bar with the question's label, its id, type and marks and "changed by re-setting"; the side
buttons; OK and Wrong, and a note; the zoom, Marks and Diff; and what was found, one line a reason, malformed first,
then "changed since your verdict", then the rest (or "Cleared: matches the original", or for a re-set side "Cleared:
re-set, and the checks and the comparison found nothing"). Below it the original (the server's render of the side's
regions, stacked as the converted frames are) beside the converted side (drawn by the site's core: `renderPiece` for
the paper's pieces, `renderScheme` for the scheme, as one table), both at one scale, scrolling together. Every reason
with a place is a red box over the converted side, its title what was found (at least 6 px across); `x` brings each
into view in turn, and Marks hides them. Diff shows in the original's place the two over each other, frame by frame,
from the comparison's capture of the export (`/api/original/…?diff`): dark where both have ink, red where only the
original has, blue where only the converted has (an edge a fraction of a pixel off a pale fringe); where the export
changed since its comparison, the original alone, said so. The zoom, Marks and Diff are remembered. The next entry's
original and question are fetched ahead, and the last few kept, so moving on is instant.

A verdict counts at once on the page and goes to the server behind it, in order, and is tried until the server has it:
one given while the server restarts is kept, a band saying so, and leaving with any unsaved asks first. A note is kept
when you leave its field: on the verdict there is, or as Wrong where there is none (a note says what is wrong). `Esc`
in it puts it back as it was. A side changed since its verdict opens with the box empty, the earlier note greyed in it
(it judged what showed before): a new verdict carries only what is typed.

| Key | Action |
|---|---|
| `j` / `k` (or arrows) | Next / previous |
| `o` | OK, and next |
| `w` | Wrong, then type the note and Enter (saved, and next) |
| `u` | Clear the verdict |
| `Esc` | Leave a field |
| `p`, `s`, `l` | Paper, scheme, labels side |
| `x` | The next mark, brought into view |
| `m`, `d` | Marks, Diff |
| `+` (or `=`) / `-` | Zoom in / out |
| `n` | Toggle "To look at" |
| `f` | Toggle "Failing" |
| `/` | Search |
| `c` | The course list |
| `g` | Glyphs tab or back |
| `?` | These keys |

**Labels** shows the question's labels as the site has them beside its original: its unit and whether it is on the
course, and for each marked part its topic, skills, kind, relationships, routine or not and challenging or not, with
the model's reasons and doubts and the course reports' results. A wrong label is fixed in the paper's classification
file ([../courses/classification.md](../courses/classification.md)).

**Glyphs** (`tools/devsite/glyphs.js`) shows `tools/glyph_compare.py`'s comparisons of each traced font's characters
over their source's ([../fonts.md](../fonts.md)). **Outlines** (`tools/devsite/outlines.js`) shows the course's
characters printed as outlines or pictures, as read: each cluster over its print with a field per shape, those to judge
first, the Show menu giving the others. The server reads them on a thread of its own, each time the tab is opened
([The development server](run_and_tools.md#the-development-server)); the tab says how far it has got, and the rest of
the page works meanwhile. Accept keeps the reading as the fields have it (`courses/<course>/outlines.json`, which the
page model reads: convert after); Reject records it wrong with the reason (`review.json` under `outlines`, left as
printed); Clear takes either back. Clusters read surely and accepted unreviewed (`pipeline/tools/acceptreadings.ts`)
show as dashed cards, confirmed by accepting them again ([1_reading.md](1_reading.md)).

## Verdicts and digests

A verdict judges one side as it was shown. `POST /api/review/<course>` with `{key: "<id>:<paper|ms|labels>", status:
"ok" | "wrong" | "", note, digest, kinds}` records it in `courses/<course>/review.json`:

```
{"question": {"<id>:<side>": {"status": "ok" | "wrong", "note": "…", "when": "YYYY-MM-DD HH:MM", "digest": "<side digest>", "kinds": ["<kind>", …]}},
 "outlines": {"<source>:<cluster key>": {"status": "wrong", "note": "<reason>", "when": "…"}}}
```

An empty status removes it; a note is cut at 500 characters. The digest and the kinds are those the page drew and
showed (the side's current ones where the page sends none; : the server's could have moved between the page's
load and the verdict); a labels verdict has none.

**The side digest** (`run/review.ts` `sideDigest`, 16 hex digits) is a sha256 of what the side shows and tells: the
question's marks, key and answer space, each part's marks and space, and the entries of the side's style its runs read
(size and spacing, and the scripts' where a run is one: not the whole style, whose drift would reopen sides for nothing);
then frame by frame (the paper's pieces; the scheme's frames and header) each frame's marks and answer spaces (kind,
top, height to 1 pt), and each object, sorted (: 86% of the questions changed between two snapshots had
kept every side's digest, among them marks, keys and every subscript of a question re-sized):

| Object | What counts |
|---|---|
| text | its box's top left corner to 1 pt (and its right edge where a paragraph has an alignment: else the width shows nothing), size, rotation, and each paragraph's alignment and runs: text, LaTeX, bold, italic, underline, superscript, subscript, size, colour, font, `sx`, `sy`, and a formula's own settings (`eq`, `ss`, `ss2`, `rel`, `bin`, `num`, `vec`, `arrow`, `digits`, `letters`, `word`, `dy`); line breaks and tabs |
| slot | its corner, kind and part |
| table | its corner, column widths and row heights to 1 pt, each cell's place, spans and contents, its rules (each line's place and width, as written) and stroke |
| shape | its `k`, box, stroke, fill, colour, dash and ends |
| group, figure | its box and its children, images left out: a figure counts by its box |
| anything else | its kind, `k` and box |

Sub-point noise does not change it; a moved line, a changed word, a re-set size, a moved figure or a rule lost or
thickened does. Tracking is
left out (invisible by design), and a figure's file bytes too (two writers' files differ for one drawing; how a figure
looks is the comparison's).

**A side's reason kinds** (`kindsOf`): each reason's words with its measures and quoted texts taken out, as a short
hash, sorted. A verdict keeps the kinds it saw.

**A verdict holds** while its digest equals the side's current one and the side has no kind of reason the verdict did
not see (the server takes a verdict without a digest, or without kinds, to hold by them). When it does not, the server
marks the side `changed` and puts "changed since your verdict", or "a new kind of reason since your verdict", first
among its reasons (: an OK verdict outranked every reason found after it), and the page lists the question first with an amber ring, the verdict kept beside it. A new verdict on it judges what shows now. `node pipeline/tools/verdicts.ts
--course C` counts verdicts that hold, changed, not converted, or without a digest; with `--gate` it lists what stops
a course being published: its Wrong verdicts and its malformed sides no holding OK verdict clears (`--strict`: exit 1 on
any, the publish step's, which runs where `review.json` and the reports are, never on the run machine).

## How a flag is cleared

A side needs no look when:

- **the checks and the comparison cleared it**: its `why` is empty and nothing is malformed: every check passed and
  every word, picture, line, collision, slot, overrun and formula clean (a green ring). A re-set side (every scheme
  side, and a paper side printed in another face) is compared letter by letter and by its places, and cleared alike
  where re-setting re-broke, shrank and overlapped nothing (the maintainer, 2026-10-27: measured against the Higher CS
  verdicts, of 189 judged re-set sides so cleared, 186 marked OK and 3 wrong, each a defect of a table's edges);
- **a verdict holds**: OK recorded while the side shows what was judged.

A flag goes away for good by a change at its cause, then `convert` and `compare` of the touched questions:

| Cause | Where it is fixed |
|---|---|
| A converter rule that misreads or misplaces (a pattern of the papers, an editor's habit, a face) | The converter, by a general rule ([overview.md](overview.md#goals-and-limits)) |
| A misprint, or a one-off of one paper that, set the site's way, runs into a line or a drawing | `courses/<c>/corrections.json`, an entry pinned to the glyphs it names: `show` the text to read in place of the printed (a scheme's misprinted label), `track` the word's own tracking (the spacing finding's `entry` gives what to pin) ([5_assembly.md](5_assembly.md#corrections-and-text-overrides)) |
| Words a printed paper lost (a cell cut off at its foot), or a misprinted run (a heading with another question's words) | `courses/<c>/text_overrides.json`, the runs put back after a word of the piece, or in the misprinted run's place ([5_assembly.md](5_assembly.md#corrections-and-text-overrides)) |
| Characters printed as outlines or pictures | The Outlines tab (`outlines.json`) |
| A part label, marks or question number the index cannot read | `courses/<c>/index_overrides.json` ([2_index.md](2_index.md)) |
| A wrong label | The paper's classification file ([../courses/classification.md](../courses/classification.md)) |

Some flags stay by design and are judged, not fixed: spacing the site does not follow that runs into nothing, a
decimal point printed as a raised full stop and drawn as the middle dot it stands for, characters sqa-font draws in a
design of its own (`made` in `shared/fonts/sqa-font-sources.json`: its en and em dashes, ®) where they differ from the
print, re-set sides, and formulas a little unlike their print where MathJax cannot come closer.

## Checking a landing

What to read before a change to `site/data` is committed. Tests, the builder sweep and the line scan all pass with
misreadings in place, and headline counts prove nothing.

**Every landing:**

- Diff whole courses, not only the flagged questions: `regress content site/data NEW --all-courses --show` on a fresh
  site export, against the committed data rather than a round's baseline. Read every lost word and changed formula.
- Print diff lines at full width. A character check finds lost content only, not order or nesting.
- Keep a round's diff so only unread blocks are read again; set lines aside by the exact line, never by question. A
  block flagged wrong stays listed until seen right, and every one flagged is searched for in the final diff.
- Look at every newly open side and new mark against the print, and say in the commit what each is.
- Explain every file changed with no word or formula change: ids, style measures and list order are harmless, moved
  objects are not. Count text objects of a few characters, before against after.
- When a rule removes text, print what each removed region says.
- A change to what the page draws gets `formulasheet`, read at 1500 px, after `compare`.
- Give a rule one job in its own commit. Say apart what the reader fixed and what the check stopped flagging.

**Formulas:**

- Diff `tex` between data commits. On a large landing pair each new formula with its old one, read by kind, and compare
  the pairs' run settings.
- Compare drawn width with `_ph.w` by the exact maths key, and `h` and `d` with `_ph` across all the data: `h` too big
  and `d` too small by the same amount is off the print's baseline. `_ph.h` near 0 or `_ph.d` negative is the wrong
  line. A ratio only makes candidates.
- Overlay suspects at 3x on the print, with a wide margin, cropped at each hit's own place. Read the neighbours too.
- A setting that widens formulas can overflow a re-set table and scale its whole group: compare every changed formula's
  `size` and box with `_ph` over whole courses, and read the work files' `reset.scaled`, before overlaying the worst.
- A new run setting must reach the editor's lists.

**Words:** diff every changed file, not only those whose formulas changed, and the object `y`s of a joined line. A word
list over `\text` runs finds words run together. The line scan only proves words exist somewhere: read its flags first.
`source.page` is 0-based.

**A new course:**

- Read a question that cites a chart or line against its print, and list what stands after a piece's last mark.
- Scan pieces for the paper's own words (`Attempt`, `SECTION`, `END OF`), ignoring case, to the end of the list.
- Build a whole exam and read its cover beside the print. Read a closed tab's question without the tab.
- Check every multiple-choice key against `answer` and click each kind of option live.
- A gap between regions can be a merged repeat or a removed question: read `identical.json` first. An `exam` that
  disagrees with the newest paper: read `exam_format` first.
- Builder pages draw lazily: scroll each into view before a screenshot. A dashed space under an answer line can be the
  print's own rule.

**A font change:** width every text line on the old and new `metrics.json` and read the largest moves, then compare the
print's character steps with each font's advance plus kern, which names the pair behind a difference. Read the print's
span before calling a letter's face wrong. MuPDF ignores an SVG's clip paths: judge a figure in a browser. Sweep in
batches of 8.

## Tests

`npm run test:pipeline` runs them with every other stage's; `node --test pipeline/test/compare/*.test.ts` runs one area.

| Test | What it holds to |
|---|---|
| `pipeline/test/checks/coverage.test.ts` | A converted question accounts for every item; an item no object holds is lost, a second claim doubled |
| `pipeline/test/checks/ink.test.ts` | No lost ink where the page model holds the print (a glyph printed twice, a masked gradient, a character from pieces); a drawing left out is a blob at its place |
| `pipeline/test/checks/structure.test.ts` | A turned text in its cell measured by its turned box; a table printed across its cell's rules stays the frame's; a scheme's number set lower than its row's first line is its number slot |
| `pipeline/test/checks/lines.test.ts` | The layout and spacing checks on a real question (N5 GC 2016 Q4): a drawing's "123" printed tighter than sqa-font sets it, each pair flagged with the word a correction would pin, its line measured wider by its text |
| `pipeline/test/checks/reset.test.ts` | A text past its room and an overlap the re-setting made fail; what it re-broke, scaled, tracked and shrank is counted |
| `pipeline/test/checks/maths.test.ts` | The maths check on a real question with MathJax started as a worker readies it (AH Mathematics 2025 Q7): every formula of both sides checked, each failure its side, piece, LaTeX and place; a course without formulas checks none |
| `pipeline/test/look/printed.test.ts` | A side's printed formula inks made together, each page run once, are each formula's made alone (two pages, formulas read from a picture) |
| `pipeline/test/look/ink.test.ts` | Crops, masks, shifts and dilation never wrap across rows or word edges; placing finds the offset that explains everything (a dense word in about a millisecond); blobs; a rectangle mask |
| `pipeline/test/compare/planes.test.ts` | A PNG with each of the five filters, RGB or RGBA, decodes to its three planes |
| `pipeline/test/compare/frame.test.ts` | The area rule passes a word a pixel off and fails one missing its full stop; a text over a line it did not print over collides, one set on a fill as printed does not; a slot shows what it printed; a house word a point off fails where a re-set word does not; a re-set word fails off its line, not with its whole text moved; a heavier word fails by its weight; a rule the export moved is compared where it stands |
| `pipeline/test/tools/serve.test.ts` | A verdict recorded with its side's digest, only as JSON, the file written whole; the question list carries each verdict's state |
| `pipeline/test/maths/look.test.ts` | The formula look and the places ([4_formulas.md](4_formulas.md#tests)) |

## Pitfalls

- **A side is "cleared" only with nothing in `why` and nothing `malformed`** (`stateOf` in `tools/devsite/queue.js`, `tally` in `pipeline/tools/serve.ts`): a formula
  whose only fault is brackets round nothing is malformed with no reason in `why`. Any tool that clears sides
  automatically tests both lists.
- **Layout failures vanish from a compared paper side kept in place.** Words judge it there; when changing the layout
  model, read the `layout` report itself.
- **A `convert` that changes the export leaves the side "not compared"** until `compare` runs: the stored comparison
  is used only for the export it compared.
- **`outside` repeats on every question of the page**: fix the index's regions once.
- **The Labels side and the Series filter need the site's dataset** (`export-site`); without it a question has no
  Labels side and the Series menu is empty.
- **Circled numbers are never word- or collision-checked**, and a text over text only through its words or the
  re-set overlaps: look at such frames by eye.
- **A re-set side's words are not judged against the page.** A whole block moved by re-setting passes; only a line
  off its neighbours or a word off its line fails.
- **A capture is reused** whenever the drawer stamp and the export digest match, except under `--force`, which draws
  every question it takes again and compares it again (`compare --force <id>` for one question).
- **Thresholds are measured on the papers.** Loosening one to clear a flag hides real differences (a single small
  mark, 0.03 to 0.05 em², can be a lost minus sign): find the cause instead.

## Decisions

- **Malformed apart from spacing and sizes** (the maintainer, 2026-10-25): the review's first look goes to what a
  reader sees broken. Boxes meeting after re-setting are not malformed (in AH Mathematics 28 sides were flagged by
  them alone, most looking right).
- **The layout check's tolerance stays at half a point** (the maintainer, 2026-10-24).
- **Thresholds stay tight** and are not loosened without the maintainer; quality targets are floors, the aim is a
  conversion that matches the print.
- **Spacing is flagged, not followed.** The site sets letter pairs as sqa-font does; a correction is written only
  where the site's spacing makes something visibly wrong. Hand kerning is doubted until a systematic cause is ruled
  out (pairs the font kerns printed once, another program's kerning table, halos read as fake bold).
- **A raised full stop used as a decimal point** is drawn as the middle dot it stands for (`·` with its variation
  selector) and flagged for a look, not corrected.
- **House words are compared whole only in the house face.** Other faces differ from the site's by design (curly
  quotes, Trebuchet MS's widths against Trebuchet 2010's), so they are compared letter by letter and by place.
- **Re-set text is judged by its places against each other,** since re-setting moves whole blocks on purpose.
- **Underlines are graphics on both sides,** as the papers print them; the site draws them where the font puts them,
  which is where the papers do ([fonts.md](../fonts.md#underlines)).
- **No emulation in the capture.** A clip or an emulated scale factor let Chromium copy before it rastered the tiles
  under load (blank tiles, a `devicePixelRatio` of 1 for the next question); the window is sized to each column and
  captured whole instead.
- **`AREA` (0.004 em²)** was checked against the reviewed house sides. A refit takes the largest value that still
  flags every known real difference, and counts only verdicts that still hold (an OK given to another drawing says
  nothing of this one).
- **Verdicts are bound to digests,** so no old OK clears a side that has changed since. Whether a verdict holds is
  worked out when asked (the server's question list, `verdicts.ts`), never stored in the review list:
  `review.json` changes while someone reviews.
- **The review's counts are the conversion's.** A labels side has nothing to clear it, so counted with the rest it
  buried what the conversion left (1,030 to look at in Higher Physics, 735 of them labels, for 295 sides the checks had
  flagged), and labels are checked by their own reports ([../courses/classification.md](../courses/classification.md)).
  They have their own side of the filters instead.
- **A verdict is never lost to the page.** The notes are the review's findings: a note is kept on leaving its field, and
  a verdict is tried until the server has it.
- **The server's thread is never held for long.** It answers one request at a time, so a course's outlines, which can
  take minutes to read, are read on a thread of their own; and no page opens them unasked.
- **Clear only what is certainly right.** The bank is meant to go public nearly free of errors without hours of review,
  so the checks clear automatically only a side they can vouch for, and every other side waits for a quick verdict. A
  new check is judged against the verdicts that hold (does it flag the sides marked Wrong for its cause, and leave the
  OK ones?) before its reasons are trusted.
