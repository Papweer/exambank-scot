# Checks, the comparison and the review

How the converter judges its own output, and how a person reviews what it cannot clear. Every question goes through the
per-question checks (`pipeline/checks/`, run by `convert`) and the comparison (`pipeline/compare/`, run by `compare`),
which draws the question with the site's core in Chromium and compares it with the print. Their findings become each
side's review list entry (`pipeline/run/review.ts`), shown on the review page.

Contents:

- [The checks](#the-checks)
- [The comparison](#the-comparison)
- [The review list](#the-review-list)
- [The review page](#the-review-page)
- [Verdicts and digests](#verdicts-and-digests)
- [How a flag is cleared](#how-a-flag-is-cleared)
- [Checking a landing](#checking-a-landing)
- [Pitfalls](#pitfalls)
- [Decisions](#decisions)

Terms: a **side** is a question's paper or scheme side; a **frame** is what the site draws for a piece, marking row or
the header (`ms_head`); a side **in place** is printed in the house face and drawn where it printed; a **re-set** side
is printed in another face and set again ([5_assembly.md](5_assembly.md)). The **house face** is the papers' Trebuchet
2010, which sqa-font draws.

## The checks

Each check is a stage of `convert`, giving `{failures, counts}`. Every failure has a `code` and `message`, and where it
can a `side`, `piece`, `ids`, `text` or `box`, so it is marked where found. Any stage can also fail with `thrown`,
`timeout` or `bad-input`.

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

- **`spec`** fails a region on a page its document lacks.
- **`claims`** only counts; coverage turns the counts into failures.
- **`export`** assembles the question and computes its digest. A stale patch is `correction`. A
  figure file a browser would draw wrong (`svgFaults()`: a missing reference, a pattern painting nothing) is `figure`.
  These stop export-site, so review reasons live elsewhere.

### coverage

`checks/coverage.ts`: every item in the regions accounted for, per side:

| Code | Fails when |
|---|---|
| `lost` | An item not furniture that no object holds |
| `ink` | Ink the region prints that the page model lost (Lost ink, below). Malformed |
| `doubled` | A ledger conflict: a bug by construction |
| `unnamed` | A glyph set as text whose character is U+FFFD |
| `furniture` | A drawing wholly inside a figure's box taken as page furniture: furniture runs across a figure, never inside. Malformed |
| `ms_empty` | A scheme side showing only slots |
| `outside` | Paper: text on a question's page in no question's regions, except a part's own heading |
| `border` | Paper: two pieces meeting across a printed upright (`UPRIGHT`, `SHARE`): a table or figure cut. Malformed |
| `totals` | Paper: a printed total near the regions, not another question's, differs from the marks; `part_totals` are not counted |
| `foreign` | A material number of another question in its words ("Map Q1A" in question 2): a region given to the wrong question (`foreignMaterial`). Keys on how numbering prints: a script or code-face Q, or numbers running three on end, is none. Malformed |
| `overprinted` | A text whose letters stand one over another by `OVERPRINT` of the narrower's width on one baseline: a label printed twice. Malformed |

**Lost ink** (`checks/ink.ts`). Coverage and the comparison both read the page model, so both miss what the reading
lost. So each page is also drawn by replay at `SCALE`: every op, the print; and the page model's items, those hidden
left out. Grey under `INK` in the print with nothing under `KNOWN` in the model a pixel round is lost; blobs of `MIN` or
more, in the piece holding their middle, fail. Once per document, cached in `pipeline/cache/ink.sqlite`.

### layout

`checks/layout.ts`: every text line as the layout model places it, in the printed face, against where it printed.
`printedWidth` measures each run: a glyph the site draws in its fonts by their advances and kerning (`drawnAs`), any
other by its printed advance and the document's kerning; a put-back space takes the word space; tracking and `sx` count;
an unkerned paragraph is measured so; a formula takes its printed width.

Each line's start (`dx`) and baseline (`dy`) are compared. Its width (`dw`):

- **on a house document**, the line whole, to its last letter;
- **on a document to be re-set**, word by word with the line's own tracking; `dw` is the largest word's difference. A
  word whose letters overlap by `OVERLAP` or spaced `CONDENSED` tighter than its line is set aside;
- a line with a circled number is not width-checked.

| Constant | Value | Meaning |
|---|---|---|
| `POS_TOL` | 0.5 pt | start and baseline |
| `WIDTH_TOL` | 0.5 pt | a house line's width |
| `WORD_TOL` + `DRIFT` | 0.5 pt + 0.002 × width | a re-set line's words |
| `WORD_BREAK` | 0.03 em | a gap past tracking that parts words |

On a compared paper side in place, the review list leaves layout failures out: the words judge it.

### spacing

`checks/spacing.ts`: a house document's letter pairs printed apart unlike the site sets them, by sqa-font's advance,
kerning, tracking and scale.

| Code | Fails when |
|---|---|
| `spacing` | A pair is `PAIR_TOL` off, or `PAIR_PT` at a large size. Carries `entry`: what a `track` correction would pin |
| `kerning` | A paragraph partly kerned; a re-set document's mixed kerning, once per side |

A finding is a flag, not a change. A pattern is fixed in the converter or sqa-font; a one-off that runs into something
takes a correction.

### structure

`checks/structure.ts`:

| Code | Fails when |
|---|---|
| `cell` | A cell's child past its cell by `CELL_OUT`; on the right, by as far as it printed past it and half `CELL_OUT.x` more, if that is more |
| `origin` | Two scheme rows of one page start `ORIGIN` apart |
| `slots` | The paper side has no number slot |
| `options` | Options were not found |
| `marks` | A leaf part with no marks on the paper, or in a scheme with a Max mark column. A part with no classification marks needs none |
| `parts` | A leaf part with no marking row, own, ancestor's or `q` |
| `sheets` | It names a sheet its paper lacks |

Figures with `far` or `long` labels are counted, and given reasons only on a side already open.

### reset

`checks/reset.ts`:

| Code | Fails when |
|---|---|
| `overflow` | A text past its room after the fit |
| `squeezed` | A justified line `SQUEEZED` past its width. Malformed |
| `overlap` | Two objects overlap that did not in print |

Re-broken paragraphs and shrunk labels are reasons; a re-set side with none is cleared. Overlaps are reasons, not
malformed.

### maths

`checks/maths.ts`: each formula against its print, except one a patch replaced (`replacedFormulas`). It fails
with its worst reason:

| Code | Fails when |
|---|---|
| `maths-compile` | MathJax cannot typeset it |
| `maths-structure` | A glyph set in another place than read |
| `maths-place` | Over 2 em wide and off by `WIDTH`; a glyph off by `ACROSS` or `HEIGHT`; size off by `SIZE` |
| `maths-look` | Ink unexplained within `FAR` of `BLOB`; or 1.3 times taller or shorter |
| `maths-split` | One bracket with no partner: the rest read as text. Counted, not malformed |
| `maths-fine` | Only the look's tight marks |

A formula a reader would see broken also fails `maths-malformed`:

| Reason | What it finds |
|---|---|
| does not compile; set otherwise than read | as above |
| a glyph `MALFORMED.dy` off its level | a power read as a denominator |
| brackets round nothing | `\left( \right)` with no gap |
| a script with no base (`unsound`) | a formula cut before its base |
| two or more brackets unpaired | a bar read as a bracket |
| "…" printed inside it (`strays`) | a glyph it does not hold inside its ink: a lost exponent |
| "…" printed as a script, set on its line | `SCRIPT_SIZE` smaller and `SCRIPT_OFF` off, where MathJax sets it on the line |
| "…" printed but not set | a read letter or digit the printer's places hold no entry for |
| read apart (`apart`) | another formula against it with its baseline `OFF.levels` off |
| part N em off | `OFF.part` from what holds it; not a radicand |
| N em from its neighbours | `OFF.along` from the median of `NEIGHBOURS` |
| drawn N times as tall | `OFF.tall` |

Ink lost alone is no reason: the largest marks are spacing as often as a lost glyph. A lone tall bracket takes no part
in the stray or read-apart tests. The look is in [4_formulas.md](4_formulas.md#the-formula-look-lookformulats).

## The comparison

`node pipeline/run/cli.ts compare --course C` ([run_and_tools.md](run_and_tools.md#compare)). Each question is drawn as
the site draws it, captured, and compared frame by frame with what it was converted from, replayed from the PDF, at
`SCALE` 3 px/pt.

### How it runs

1. **What is stale.** A question whose compare key or checker stamp differs
   ([run_and_tools.md](run_and_tools.md#caches-and-stamps)).
2. **The browsers.** Up to `BROWSERS` Chromiums with `PAGES` pages each, at device scale 3, holding
   `tools/devsite/pieces.html`; files are served by Playwright's routing.
3. **Drawing** (`compare/browser.ts`). `window.pack(q, opts)` packs the paper's pieces, scheme frames and header, at
   whole CSS pixels, in columns of up to `MAX_PX`. Each column is shown, the window sized to it, and captured whole by
   CDP. `show` returns each frame's clip, origin, objects' boxes, slots' texts and formula boxes.
4. **Comparing.** The capture is saved (`cache/captures/`) and goes to a worker as a `compare` task: planes decoded,
   printed planes replayed on first want, frame checks run (`compare/frame.ts`), report and review entry returned. With
   formulas, MathJax runs and the maths cache is emptied per question.

A capture of the same export by the same drawer stamp is reused. The comparison needs no structure or page model: what
it replays is in the work file.

### The planes

The capture's channels are three grey planes (`compare/planes.ts`):

| Drawn plane | Channel | What `pieces.html` puts there |
|---|---|---|
| graphics | red | Pictures through `#lumR`; rules, shapes and answer lines at their luminance; underlines drawn cyan |
| text | green | Runs and slots drawn magenta, over every graphic |
| formulas | blue | `.maths` through `#lumB` |

The printed planes replay the PDF's operations into a grey pixmap, each region in its band (`render/layers.ts`,
`compare/original.ts`), hand moves applied (and to the printed letters the words are judged against):

| Printed plane | What it holds |
|---|---|
| text | The frame's text: texts', cells', options' and slots' glyphs, a ring with its digit |
| lines | Its drawings, pictures and shadings in luminance; table, frame and shape rules running `RUN` down through; the rules its line shapes draw, whoever read them (a patch's `add`); furniture pieces they run on into; a figure's drawn text and whites |
| head | Horizontal rules in the `HEAD` above the frame: they only explain a rule drawn there |
| a formula's ink | Its own glyphs and drawings (`printedInk`, `printedInks`) |

Left out: furniture, working notes, other questions' items, answer space (but rules the frame draws are kept), and
formulas' items. The header takes every item in its region. The last region is drawn `FOOT` past the frame's foot.

Ink thresholds (grey, 255 white): `INK` 140, `LIGHT_INK` 220, `LINES_INK` 180, `LINE_INK` 110; the look's `INK` 170.

### Words

`compare/words.ts`, for every word of every text. Face codes (`lh`) are in [5_assembly.md](5_assembly.md#the-work-file).
A letter is **in its own design** (`sameDesign`) where the site draws it from that face's traced design: Times in
sqa-serif, Courier in sqa-code, the rest in sqa-font or sqa-scheme where `shared/fonts/sqa-font-sources.json` says so.

**A house word** (in place, all house face, own design, one size) is compared whole: placed on its print within `SHIFT`,
ink within `TOL` explaining ink. A word with a letter under `SCRIPT` of its largest is compared letter by letter. It
fails:

- **unlike its print**: an unexplained blob of `AREA`, by its em, at least `MIN_EM`;
- **off its place**: drawn `POS` or more off, less what formulas before it moved it;
- **regular or bold against its print**: by `lw` (any word);
- **heavier or lighter**: summed darkness `WEIGHT` times off.

**Every letter at both ends.** Drawn letters pair with printed in order, so a text running out either way fails, unless
`edited` by a patch.

A word off only because a formula before it is wider gets one finding on the formula: "formula drawn N pt wider than
printed, carrying M words".

**Any other word** is compared letter by letter, at printed size, placed within `LETTER_SHIFT`:

- a letter in its own design fails at `AREA_LETTER` or, in place, `POS` (`POS_MS` along for sqa-scheme: `spacedAsSet`);
- a letter in another design at `FAR` and `AREA_OTHER`.

**A re-set word** is judged by place against its line, as re-setting moves whole blocks by design. A word fails
`POS_DOWN` off its line's move down, `POS_DOWN_OTHER` on a line mostly in another design, or `POS_ALONG` along off the
word before. Along is judged only on a line with `SAME_SHARE` in own design, untracked, no sqa-scheme; the re-set holds
the same lines (`heldAlong`). A re-broken text's places are not judged.

A turned text is compared in its own frame. Words with a circled number (`CIRCLED`) are not checked.

### Formulas

Each formula of a text:

- **not drawn**: no box. Malformed;
- **its look**: the blue plane round its drawn box (`FORMULA_PAD`) against its printed ink, by the formula look;
- **its place**: in place, within `FORMULA_POS`. Re-set, its baseline within `FORMULA_POS` of its line's move, and
  along, where judged, within `POS_MS` by its gap from the ink before it (`FORMULA_BACK`). One alone on its line is
  judged with the rows.

### Rows of a re-set frame

Each re-set line and lone formula against the others on its printed line (`ROW`), and, down only, those printed beside
it off its baseline (a raised "3 and 4" after a bullet): in its container, set with it (`SET_WITH` along), no narrower,
their bands overlapping by `BESIDE`. Its move down against their median,
within `FORMULA_POS`, `POS_DOWN` or `POS_DOWN_OTHER` (`TICK_DROP` for a leading tick); and along, where the frame keeps
its printed sizes (`KEEPS`), its start against theirs in its container within `POS_ALONG`. Where the line before is not
judged along, each against what was set with it just before (`SET_WITH`): their gap as drawn against printed.

### Pictures

Each `img`: the lines plane in its printed box against graphics in its drawn box, at `LIGHT_INK`. Under `MIN_INK` is not
compared.

| Fails | When |
|---|---|
| "picture drawn empty or faint" (malformed) | Under `PICTURE` of the print's ink |
| "picture drawn unlike its print" | Within ±3 px, under `SHAPE` of both explained |
| "a piece of the picture not drawn as printed" | An unexplained piece of `PIECE`; in a vector figure, dark ink only a lighter shape explains, `DARK_PIECE` |

In a `raster` figure a pixel is unexplained only where tones differ by `TONE`, and pieces are taken after erosion:
re-encoded pictures have soft edges.

### Lines

Per frame: printed lines against drawn graphics at `LINES_INK`. Left out: pictures, answer space, a `runOn` table's foot
band, and on a re-set frame its texts' boxes. The print is moved first where the export moved something (`columns`, a
table or shape `MOVED`). The head plane explains a rule on the frame's top.

A line printed and not drawn, or drawn and not printed, `LINE_TOL` off, in a piece of `LINE_PIECE`, fails. A line at
another weight fails too (`RULE_THICK`, `RULE_THIN`).

### Collisions

A text or slot drawn over a line or drawing its print does not touch. Drawn lines are graphics under `LINE_INK` plus
hairlines, in connected pieces round the text.

- A text's own ink counts, formulas' too.
- A piece fails where `CROSS` of text ink, or `CROSS_FORMULA` of formula ink, lies over it and runs through it, unless
  the print's text touches the same piece nearby. So a text on a fill as printed passes, and one pushed onto a rule
  fails.
- A text with a circled number is not checked.

A collision is malformed.

### Slots

A scheme frame's slots: what `filled()` shows (`schemeFills`) against `fill`, without spaces, outer brackets and
trailing punctuation; a label in any case, after a number, or by its last level. A number slot showing nothing is
skipped.

A paper's marks slots are drawn from the print, so each part's printed slots are added up against the mark the site
shows there: "marks M, printed P".

### Overrun

A line the layout draws past its text's width by `DRIFT` fails where it meets another object or printed ink. Any line or
object past the frame's edge by `EDGE_TOL` and the marks' room (`MARKS_ROOM`) fails: the site's sheet clips at
`SHEET_PAD`, so what runs further is lost (malformed).

Text over text is no check of its own: words and re-set overlaps cover it.

### The report

`compare/report.ts` keeps failures only:

```json
{"digest": "<export digest>", "checker": "<checker stamp>",
 "frames": {"paper/stem": {"words": {"n": 39, "bad": []}, "pictures": {"n": 0, "bad": []}, "collisions": {"n": 12, "bad": []},
            "slots": {"n": 0, "bad": []}, "overrun": {"n": 6, "bad": []}, "lines": {"n": 0, "bad": []}, "formulas": {"n": 0, "bad": []}}},
 "objects": {"n": 6, "cleared": 6}}
```

Each `bad` item is `{id, why, box, text?, area?}`.

## The review list

Each question's entry (`reviewEntry`, after `convert` and `compare`, in the `todo` table):

```
{id, type, marks, paper, ms?, reset: {side: bool}, todo: {side: {why: [..], marks?: [{piece, box, title}], malformed?: [..], digest}}}
```

The entry reads this run's reports, stored ones of stages not run, and the stored comparison only where it compared the
current export.

| Reason in `why` | From |
|---|---|
| conversion failed in <stage> at <node> | A stage that threw, timed out or lost its worker |
| not checked | A check's report is missing |
| coverage: N items | `lost`, `doubled`, `unnamed` |
| coverage: N pieces of printed ink the reading lost | `ink` |
| coverage: N drawings inside a figure taken as furniture | `furniture` |
| coverage: the question's totals, marks or neighbours | `outside`, `totals` |
| layout: N lines off | `layout`, except a compared in-place paper side |
| the spacing failure's message | `spacing`, `kerning` |
| maths: N formulas … | `maths-*`, naming the first few (`NAMED`). Once compared, only compile and structure |
| the failure's message | `export`, `structure`, `reset` |
| re-set: N paragraphs re-broken, N labels shrunk | The re-set report |
| not compared | No comparison of the current export |
| comparison: N objects not cleared | An in-place paper side whose words fail |
| look: N words drawn unlike the print | Word findings elsewhere |
| look: N pictures, texts into a line, labels, overruns, rules, formulas | The comparison's other checks |
| printed: N texts with a raised full stop for a decimal point | `raised` letters |
| figures: N with labels far off; N long | `far`, `long`, on an open side |
| changed since your verdict | The server |

**Malformed**, what a reader sees broken, not spacing or sizes: a failed conversion; items lost or doubled; each
`maths-malformed`; every `export` and `structure` failure; a formula not drawn; a picture drawn empty or faint; every
collision; a squeezed text.

## The review page

`tools/devsite/review.html`, served by `node pipeline/run/cli.ts serve` at `http://127.0.0.1:8770/`
(`?course=<course>`). `review.js` runs it, `queue.js` is the model, `question.js` and `labels.js` the question on show,
`courses.js`, `glyphs.js` and `outlines.js` their tabs. It reads the review list and verdicts, the export, each side's
original, and for Labels and Series the site's dataset. The address keeps the course and `#<id>:<side>` or the tab.

**The course list** (`c`) shows every course by level: progress and how many to look at, malformed, changed and wrong.

**The list** (left) has filters, then entries by paper and section. With no filter by side, status or checks, a question
each with a dot per side; otherwise an entry per side. Changed questions come first. A red `!` marks a malformed side.

| Dot | The side |
|---|---|
| Filled green, filled red | OK, Wrong |
| Green ring | Cleared |
| Amber ring | Changed since its verdict |
| Empty | Not yet judged |

A side judged or opened stays listed until the filters change.

| Filter | What it does |
|---|---|
| Status | To look at (default), All, No verdict, Changed, OK, Wrong |
| Checks | Malformed, Failing |
| All, Paper, Scheme, Labels | The side |
| Labels | With Labels: the model unsure; challenging, unlike the reports; no labels yet |
| Series, Re-set, Search | One series; re-set questions; words in id or label |

Labels are judged apart: they count in no tally.

**The question** (right): its label, id, type and marks; side buttons; OK, Wrong and a note; zoom, Marks and Diff; and
what was found, malformed first. Below, the original beside the converted side, at one scale, scrolling together. Every
reason with a place is a red box; `x` steps through them. Diff overlays the two from the comparison's capture: dark
both, red only the original, blue only the converted.

A verdict counts at once and is sent until the server has it; a band says when one is unsaved. A note is kept when you
leave its field, on the verdict there is, or as Wrong where none. A side changed since its verdict opens with the
earlier note greyed.

| Key | Action |
|---|---|
| `j` / `k` (or arrows) | Next / previous |
| `o` | OK, and next |
| `w` | Wrong, then the note and Enter |
| `u` | Clear the verdict |
| `Esc` | Leave a field |
| `p`, `s`, `l` | Paper, scheme, labels side |
| `x` | The next mark |
| `m`, `d` | Marks, Diff |
| `+` (or `=`) / `-` | Zoom |
| `n`, `f` | Toggle "To look at"; "Failing" |
| `/` | Search |
| `c` | The course list |
| `g` | Glyphs tab or back |
| `?` | These keys |

**Labels** shows the labels beside the original, with the model's reasons and doubts and the reports' results. A wrong
label is fixed in the classification file.

**Glyphs** shows `tools/glyph_compare.py`'s comparisons ([../fonts.md](../fonts.md)). **Outlines** shows characters
printed as outlines or pictures, as read, each with a field per shape. The server reads them on a thread of its own when
the tab opens. Accept writes `courses/<course>/outlines.json` (convert after); Reject records it in `review.json`
`outlines`; Clear takes either back. `auto` acceptances show as dashed cards.

## Verdicts and digests

A verdict judges one side as shown. `POST /api/review/<course>` with `{key: "<id>:<paper|ms|labels>", status, note,
digest, kinds}` records it in `courses/<course>/review.json`:

```
{"question": {"<id>:<side>": {"status": "ok" | "wrong", "note": "…", "when": "YYYY-MM-DD HH:MM", "digest": "<side digest>", "kinds": ["<kind>", …]}},
 "outlines": {"<source>:<cluster key>": {"status": "wrong", "note": "<reason>", "when": "…"}}}
```

An empty status removes it. Notes stop at 500 characters. A labels verdict has no digest.

**The side digest** (`sideDigest`) is a sha256 of what the side shows and tells: marks, key and answer space, each
part's marks and space, the style entries its runs read, then frame by frame, each frame's marks and spaces, and each
object, sorted:

| Object | What counts |
|---|---|
| text | its corner to 1 pt (right edge where aligned), size, rotation, paragraphs' alignment and runs: text, LaTeX, styling, a formula's own settings; breaks and tabs |
| slot | its corner, kind and part |
| table | corner, columns and rows to 1 pt, cells, rules, stroke |
| shape | `k`, box, stroke, fill, colour, dash, ends |
| group, figure | its box and children, images left out |
| anything else | kind, `k`, box |

Sub-point noise does not change it. Tracking and figure bytes are left out.

**A side's reason kinds** (`kindsOf`): each reason's words without measures and quotes, hashed. A verdict keeps the
kinds it saw.

**A verdict holds** while its digest equals the side's and the side has no kind it did not see. When not, the server
marks it `changed` and puts "changed since your verdict", or "a new kind of reason since your verdict", first. `node
pipeline/tools/verdicts.ts --course C` counts them; `--gate` lists what stops publishing: Wrong verdicts and malformed
sides no holding OK clears (`--strict`: exit 1, the publish step's).

## How a flag is cleared

A side needs no look when:

- **the checks and comparison cleared it**: `why` empty and nothing malformed. A re-set side too, where re-setting
  re-broke, shrank and overlapped nothing;
- **a verdict holds**.

A flag goes for good by a change at its cause, then `convert` and `compare`:

| Cause | Where it is fixed |
|---|---|
| A converter rule that misreads | The converter, by a general rule |
| A misprint, words a paper lost, a one-off that looks wrong | `patches.json` ([5_assembly.md](5_assembly.md#patches)) |
| Characters printed as outlines or pictures | The Outlines tab |
| A label, marks or number the index cannot read | `index_overrides.json` ([2_index.md](2_index.md#overrides)) |
| A wrong label | The classification file ([../courses/classification.md](../courses/classification.md)) |

Some flags stay by design and are judged: spacing that runs into nothing, a raised full stop drawn as a middle dot,
sqa-font's own designs (`made`), and formulas a little unlike their print.

## Checking a landing

What to read before a change to `site/data` is committed. Tests, the builder sweep and the line scan all pass with
misreadings in place, and headline counts prove nothing.

**Every landing:**

- Diff whole courses: `regress content site/data NEW --all-courses --show` on a fresh export, against committed data.
  Read every lost word and changed formula, at full width.
- Keep a round's diff so only unread blocks are read again; set lines aside by exact line. A block flagged wrong stays
  listed until seen right.
- Look at every newly open side and new mark against the print, and say in the commit what each is.
- Explain every file changed with no word or formula change: moved objects are not harmless. Count text objects of a few
  characters, before against after.
- When a rule removes text, print what each removed region says.
- A change to what the page draws gets `formulasheet`, read at 1500 px, after `compare`.
- Give a rule one job in its own commit. Say apart what the reader fixed and what the check stopped flagging.

**Formulas:**

- Diff `tex` between data commits; on a large landing pair each new formula with its old one and compare run settings.
- Compare drawn width with `_ph.w` by maths key, and `h` and `d` with `_ph`: `h` too big and `d` too small by one amount
  is off the baseline. `_ph.h` near 0 or `_ph.d` negative is the wrong line.
- Overlay suspects at 3x on the print, with a wide margin. Read the neighbours.
- A setting that widens formulas can overflow a re-set table: read `reset.scaled` before overlaying the worst.
- A new run setting must reach the editor's lists.

**Words:** diff every changed file and the object `y`s of a joined line. A word list over `\text` runs finds words run
together. The line scan only proves words exist somewhere. `source.page` is 0-based.

**A new course:**

- Read a question citing a chart or line against its print, and list what stands after a piece's last mark.
- Scan pieces for the paper's own words (`Attempt`, `SECTION`, `END OF`), ignoring case.
- Build a whole exam and read its cover beside the print.
- Check every multiple-choice key against `answer` and click each kind of option.
- A gap between regions can be a merged repeat or a removed question: read `identical.json`. An `exam` disagreeing with
  the newest paper: read `exam_format`.
- Builder pages draw lazily: scroll before a screenshot.

**A font change:** width every line on the old and new `metrics.json` and read the largest moves, then compare the
print's steps with each font's advance plus kern. MuPDF ignores an SVG's clip paths: judge a figure in a browser. Sweep
in batches of 8.

## Pitfalls

- **"Cleared" needs nothing in `why` and nothing `malformed`** (`stateOf`, `tally`). A tool clearing sides tests both.
- **Layout failures vanish from a compared in-place paper side.** When changing the layout model, read the `layout`
  report itself.
- **A `convert` that changes the export leaves the side "not compared"** until `compare`.
- **`outside` repeats on every question of the page**: fix the index once.
- **Labels and Series need the site's dataset.**
- **Circled numbers are never word- or collision-checked**: look at such frames by eye.
- **A re-set side's words are not judged against the page.** A whole block moved passes.
- **A capture is reused** unless `--force`.
- **Thresholds are measured on the papers.** A small mark can be a lost minus sign: find the cause, do not loosen.

## Decisions

- **Malformed apart from spacing and sizes**: the first look goes to what a reader sees broken.
- **The layout check's tolerance stays at half a point.**
- **Thresholds stay tight.** Targets are floors.
- **Spacing is flagged, not followed.** Hand kerning is doubted until a systematic cause is ruled out.
- **A raised full stop as a decimal point** is drawn as the middle dot and flagged.
- **House words are compared whole only in the house face.** Other faces differ by design.
- **Re-set text is judged by its places against each other.**
- **Underlines are graphics on both sides** ([../fonts.md](../fonts.md#underlines)).
- **No emulation in the capture.** A clip or emulated scale let Chromium copy before rastering; the window is sized to
  each column instead.
- **A threshold refit** takes the largest value still flagging known real differences, counting only verdicts that hold.
- **Verdicts are bound to digests.** Whether one holds is worked out when asked, never stored.
- **The review's counts are the conversion's.** Labels have nothing to clear them and their own reports.
- **A verdict is never lost to the page.**
- **The server's thread is never held for long**: outlines are read on their own thread, only when asked.
- **Clear only what is certainly right.** A new check is judged against verdicts that hold before its reasons are
  trusted.
