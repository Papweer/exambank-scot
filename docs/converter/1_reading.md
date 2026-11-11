# Reading the PDFs, text and measures

The first stage: from a PDF's bytes to the page model every later stage reads (each glyph named and placed, the drawings
and pictures in paint order), then each page's rows, lines and rule lines, and each document's measures. The code is
`pipeline/pdf/`, `pipeline/text/`, `pipeline/measures/` and a few modules of `pipeline/core/`.

Contents:

- [At a glance](#at-a-glance)
- [The raw trace](#the-raw-trace)
- [Fonts and faces](#fonts-and-faces)
- [Naming glyphs](#naming-glyphs)
- [Characters](#characters)
- [The readings](#the-readings)
- [Drawings, paint-outs and pictures](#drawings-paint-outs-and-pictures)
- [Outline characters and characters printed as bitmaps](#outline-characters-and-characters-printed-as-bitmaps)
- [The page and document model](#the-page-and-document-model)
- [Equation objects](#equation-objects)
- [Replay](#replay)
- [The spatial index](#the-spatial-index)
- [Rows and words](#rows-and-words)
- [Lines and scripts](#lines-and-scripts)
- [Chunks](#chunks)
- [Rule lines](#rule-lines)
- [Document measures](#document-measures)
- [The vocabulary](#the-vocabulary)
- [Hand data keyed to the page model](#hand-data-keyed-to-the-page-model)
- [Checking a reading change](#checking-a-reading-change)
- [Pitfalls](#pitfalls)
- [Decisions](#decisions)

## At a glance

```
PDF ──trace──▶ RawDoc (cached, one file a PDF)
                 │ loadDoc(course, source, names)          names: the course's NameTable (votes + glyph_keys.json)
                 ▼
               DocModel ── page(i) ──▶ PageModel           built on first use, never cached
                                        ├─ glyphs, drawings, pictures, paintOuts, rulesRead
                                        ├─ rows(), lines()  text/rows.ts, once a page
                                        └─ rules()          pdf/rulelines.ts, once a page
               docMeasures(doc, names) ──▶ DocMeasures      profile, text profile, furniture, totals, footer (cached)
```

| File | What it does |
|---|---|
| `pdf/mupdf.ts` | mupdf.js as the pipeline uses it: its version, wrapper release, MuPDF's warnings |
| `pdf/trace.ts` | `traceDoc(bytes)`: the device pass, the raw arrays' codes |
| `pdf/raw.ts` | the raw cache: `rawDoc()`, `rawOf()`, `rawKey()` |
| `pdf/colour.ts` | colours converted once each; `settleBlack()` |
| `pdf/glyphkeys.ts` | each distinct glyph's outline, ink box and outline key |
| `pdf/faces.ts` | the families and what each is for |
| `pdf/symbols.ts` | encodings (tables in `shared/symbols.json`), blank and unnamed codes, bracket pieces |
| `pdf/names.ts` | glyph names by vote and by hand |
| `pdf/read.ts` | `readGlyphs()`: each glyph named and placed, then the readings |
| `pdf/paths.ts` | drawings, paint-outs and pictures |
| `pdf/covers.ts` | a page's opaque paint, and whether later paint holds a box whole |
| `pdf/page.ts` | `loadDoc()`, `DocModel`, `PageModel`, `Glyphs`, `FontInfo` |
| `pdf/objects.ts` | each glyph's equation object |
| `pdf/replay.ts` | chosen ops of a page sent to any device |
| `pdf/outlines.ts`, `outlinereads.ts` | shapes read as characters; the readings for review |
| `pdf/substitutes.ts` | which builtin draws a font the document does not embed |
| `pdf/rulelines.ts`, `strokes.ts` | a page's rules; a drawing's path as geometry |
| `core/chars.ts`, `fonts.ts`, `spatial.ts`, `vocabulary.ts`, `corrections.ts` | character classes; the installed fonts' check; spatial lookups; the vocabulary; corrections pinned to glyphs |
| `text/rows.ts`, `chunks.ts` | rows, lines and words; chunks |
| `measures/profile.ts`, `textprofile.ts`, `document.ts` | body face, columns and code faces; spacing, scripts and kerning; the cached record |
| `measures/furniture.ts`, `furn.ts`, `furnglyphs.ts`, `furnheaders.ts`, `furndrawings.ts` | furniture: the page loop and its passes |

Data read: `shared/vocabulary.json`, `symbols.json`, `glyph_keys.json`, `chars.json`, `font_sources/*.pdf` (voters),
`site/fonts/metrics.json`, `site/fonts/*.ttf`, `courses/<c>/course.json`, `outlines.json`, and the installed fonts in
`vocabulary.json`'s `references`.

## The raw trace

`traceDoc(bytes)` records what MuPDF's interpreter says about every page and derives nothing a reading could change, so
a reading changes without a retrace. Everything is in device space for an identity page matrix: PDF points, y down.

For each page: `page.run(device, identity)` directly through the trace device, then
`page.toStructuredText("preserve-ligatures,preserve-whitespace,clip,use-cid-for-unknown-unicode")` for the origins of
the characters it keeps, its tabs and each font's ascender share. A glyph is flagged `VISIBLE` when structured text kept
a character within one 0.1 pt cell of its origin, `TAB` when a "\t" stands in its cell. Origins are computed in C floats
(`Math.fround`), as `fz_transform_point` does.

### What it records

| Table | Rows | Fields |
|---|---|---|
| `RawDoc` | one a PDF | `version`, `mupdf`, `hash`, `fonts`, `kinds`, `pages`, `notes` (warnings) |
| `RawFonts` | one a font object | `name` (with subset tag), `flags` (bold, italic, monospaced), `asc` (ascender share) |
| `RawKinds` | one a distinct (font, glyph id) | `font`, `gid`, `adv`, `ink`, `key` (outline key), `outline` |
| `RawPage` | one a page | `box`, `ops`, `glyphs`, `paths`, `pictures`, `windows` (clip windows; 0 is no clip) |
| `RawOps` | one a device callback | `kind`, `seq` (paint number, −1 for non-paint), `window`, `alpha`, `galpha`, `within` (soft mask or tile), `colour`, `ctm`, `first`/`count`, `pt`, `extra` |
| `RawGlyphs` | one a `showGlyph` | `op`, `kind` (−1: a ligature's later letter), `font`, `ucs`, `trm`, `flags` |
| `RawPaths` | path commands | `cmd`, `pts` |
| `RawPictures` | one an image, mask, shading or tile | `op`, `kind`, `box`, `px`, `masked` |

### The trace device

Every callback is an op with the next op number; replay counts the same way, so op numbers are shared. Paint ops also
get `seq`: glyphs, drawings and pictures share that one order, which is what "painted over" means everywhere.

| State | Kept as |
|---|---|
| Clip windows | A stack of indexes; each clip pushes the window in force cut by the clip's bounds. A soft mask is a clip too; groups are not. |
| Alpha | A stack of products over groups. |
| Masks | An op inside `beginMask`/`endMask` is `within` MASK and never prints. |
| Tiles | `beginTile` returns 0, so the cell runs once; the tile is one picture over its area, and its ops are `within` TILE. |
| Errors | A callback never throws into MuPDF: the first error is kept and thrown after the page. |

A stroke right after a fill of the same path is two ops here: merging them is a reading.

### Colours

`Colours.rgb()` converts each distinct (colour space, components) once, by drawing a rectangle through MuPDF's SVG
writer and reading its fill, which converts with ICC on. It happens in the trace because it needs the live colour space.
`settleBlack()` makes any colour with every channel at most `NEAR_BLACK` black; the readings apply it.

### Outlines, ink boxes and outline keys

`glyphKinds()` shows every distinct glyph once and writes them through `DocumentWriter(buf, "svg", "text=path")`.

- **Outline**: the path data, em, y up.
- **Ink box**: the outline's tight box with curve extremes solved; NaN for an empty outline. mupdf.js's text bounds are
  the em box, so this is the only exact ink.
- **Outline key**: 8 bytes of sha1 over the path data and rounded advance. Two subsets of one font share a key; another
  version of the font usually does not.

A font object structured text never shows has one glyph set alone on a scratch display list to read its ascender share.

### The cache

A course's PDF is at `courses/<c>/pipeline/cache/raw/<source>-<key>.bin`, a shared voter at
`cache/pipeline/raw/shared_<name>-<key>.bin`. `rawKey(pdf)` stamps the PDF's bytes, `MUPDF_VERSION`, `TRACE_VERSION` and
the code of `trace.ts` with its imports. Writing a new key deletes the source's other files. An unreadable file is
traced again with a warning. The format is `core/packed.ts`'s: a JSON header, then the typed arrays, zstd-compressed.

`node pipeline/run/cli.ts trace --course C [sources…] [--force]` traces a course's sources on the pool; any command
traces what it needs on a miss. Bump `TRACE_VERSION` only when the raw format or the trace's logic changes.

### mupdf.js pitfalls

- **Wrappers die with their owners.** A callback's wrappers are released inside the callback (`release()`); a finaliser
  run later frees freed memory.
- **Shadings.** `fill_shade` wraps the shading without a reference: `forget()` it, never destroy it.
- **The text walk's font.** `Text.walk` hands out a kept `Font` wrapper left to its finaliser, which only runs when the
  event loop turns. The walker releases each itself.
- **Display lists drop ops** with empty bounds, clips left empty and mirrored text. The trace, structured text and
  replay all run the page directly.
- **Structured text clips by default**: `VISIBLE` decides only for glyphs without ink.
- **Stroke text** callbacks carry `(text, stroke, ctm, colorspace, color, alpha)`, not fill text's arguments.

## Fonts and faces

The face table, `shared/vocabulary.json` `faces`, is the one place that names the papers' fonts: `{match, family}`
entries, `match` a case-blind regular expression on the name without its subset tag, first match wins, no match gives
`other`. Order matters: "trebuchet 2010" before "trebuchet", "wingdings 2" and "3" before "wingdings".

What a family is for is in `pdf/faces.ts`'s `FAMILIES`:

| Family | Matched by | Role | Encoding | Look as text |
|---|---|---|---|---|
| `house` | `trebuchet ?2010` | text | — | sans: sqa-font's design and widths |
| `sans` | `trebuchet`, `helvetica\|arial\|calibri\|aptos`, `rotis`, `malgun` | text | — | sans |
| `text-serif` | `imprint`, `goudy` | text | — | serif |
| `serif` | `times` | maths, but text as a document's body or a course's code face | — | serif |
| `word-maths` | `cambria ?math` | maths | — | serif |
| `mathtype` | `^(cidfont\+)?f\d+$` | maths | — | none |
| `euclid-one` | `euclid ?math ?one` | maths | its own codes; a code missing is unnamed | none |
| `double-struck` | `euclid ?math ?two` | maths | its capitals ℂ, ℝ, ℤ… | none |
| `maths-extra` | `mt[- ]?extra` | maths | maths-extra | none |
| `greek` | `porsongreek` | maths | — | none |
| `symbol` | `symbol` anywhere | symbol | symbol | none |
| `code` | `courier\|consolas` | text | — | none (set in sqa-code) |
| `wingdings`, `wingdings2`, `wingdings3` | by name | dingbat | each its own | none |
| `zapf-dingbats` | `zapf ?dingbats` | dingbat | — | none |
| `chem` | `royal ?society ?of ?chemistry` | text | chem: arrows and π named by other characters | none |
| `barcode` | `bc39\|3of9 ?barcode\|^ttf` | furniture | — | none |
| `other` | nothing matched | text | — | none |

| Helper | Answers |
|---|---|
| `lookOf(family)` | "sans", "serif" or null |
| `TIMES` | the families set in sqa-serif as text: `serif`, `text-serif` |
| `isHouse(font)` | the house face: compared with the original, never re-set |
| `isTrebuchetMS(font)` | a `sans` font named Trebuchet: sqa-font's design on other widths |
| `isTimesNewRoman(name)`, `isCourierNew(name)` | by name, not the base-14 fonts |
| `isBlack(name)` | a Black or Heavy cut, a weight sqa-font has not |

`fontInfo()` gives each font row `name`, `family`, `role`, `encoding`, `bold` and `italic` (MuPDF's flags or the name,
since the flags are incomplete), `mono`, `asc`, and `substitute`. MuPDF's serif flag is unreliable and not read.

### Fonts a document does not embed

A font a PDF names but does not embed is drawn by MuPDF's builtins (Nimbus Sans, Nimbus Roman, Nimbus Mono), stretched
to the widths the PDF gives, so what prints is the builtin's design: Higher Mathematics' 2015 and 2016 schemes name
Trebuchet MS and print Helvetica.

MuPDF does not say what is embedded, so `pdf/substitutes.ts` reads it from the outlines: a font whose letters are each a
builtin's outline, scaled along the line in one ratio, is drawn by that builtin (`FontInfo.substitute`). It changes the
comparison's `faceCode`: a face drawn by a builtin of another design is another face, while Times New Roman in Times and
Courier New in Courier keep theirs.

`course.json` adds two settings ([../courses/adding_a_course.md](../courses/adding_a_course.md)): `code_faces` names an
older series' code face, and `"unknown_faces": "drawn"` makes text in a face the site has nothing like part of its
figure ([furniture](#furniture)).

### Installed fonts the run checks

Outline characters are matched against installed copies of the papers' fonts. `vocabulary.json` `references.files` names
each file with its hash; `referenceFonts()` looks in `shared/font_dirs.json`'s folders and stops with a `FONTS` error on
any file missing or of another version. `cli.ts` checks before `convert`, `census` and `compare` of a course with
formulas, and before `serve`. Only the outline readings open them, and nothing of them reaches the site.

## Naming glyphs

A glyph's character comes from the text layer through the font's encoding; where that names nothing (U+FFFD, a control
code, an unexplained private-use code, a blank code on a glyph with ink), from the names table.

### What the text layer says

`textName()` gives `undefined` (takes no part) for ignore and clip text, unseen text, a space of glyph id 0 or none and
a blank code without ink; unnamed for a blank code with ink (AH 2018's decimal points coded U+200B); otherwise
`fontChar(ch, encoding)`, or null when that is unnamed.

The trace takes a letter's case from the font first (`DocTables.cased`). A font with an `/Encoding` says what each code
is, so where ToUnicode names the other case than its map gives the glyph, ToUnicode is wrong. A font with no `/Encoding`
has only ToUnicode, and it is believed.

| Encoding | Rule |
|---|---|
| `symbol` | Adobe Symbol: private-use U+F020-F0FF in any font, a Symbol font's ASCII and Latin-1 codes as Symbol's; "-" is "−"; "´" is "×"; tall brackets' and integrals' pieces |
| `maths-extra` | MathType's extra symbols by `MATHS_EXTRA`; a code not in it is unnamed |
| `wingdings`, `wingdings2`, `wingdings3` | each face's codes the schemes use; one in range but missing is unnamed, never Symbol's |
| `chem` | "Ý" and "∏" are ⇌, "↓" is → |
| none | Symbol's private-use reading still applies; every other code is itself |

### Votes

A glyph has one outline in every subset of a font, so one unnamed in one document is named by documents whose text layer
names its outline key. `voteSummary(raw)` counts `{key: {char: n}}` for every named glyph with ink; a .notdef casts
none. `courseVotes(course)` merges the course's papers and schemes (not sheets) and `shared/font_sources/*.pdf`, cached
in `cache/votes.bin`.

### The names table

`buildNames(course)` gives the `NameTable` from its votes, `shared/glyph_keys.json` and accepted outline readings.

| Call | For | Order |
|---|---|---|
| `rename(key, place, text)` | a glyph the PDF names | by place; by hand (with ink); recased; the text layer's name |
| `lookup(key, place)` | a glyph it does not name | by place; no ink: a space; by hand; by vote; frozen; else unresolved |

- **By place**: `positions`, keyed `<course>/<source>:<page>:<x>:<y>`. For a place where one key needs two names.
- **By vote**: the key's top character with at least `AGREE` of its votes.
- **Recased**: a single letter whose outline's votes agree on the other case takes it.
- **Frozen**: names found outside the run, kept as data, for glyphs the text layer cannot name.

`NameTable.digest` hashes all of it and is in the measures' stamp.

`shared/glyph_keys.json`:

```json
{"about": "…",
 "keys":      {"<outline key>": {"c": "→", "note": "where it prints and why it needs a hand name"}},
 "frozen":    {"<outline key>": {"c": "6", "note": "…"}},
 "positions": {"<course>/<source>:<page>:<x>:<y>": {"c": "ℕ", "note": "…"}}}
```

`keys` win over the text layer too (MathType codes its extra symbols as Symbol's, so the text layer calls ℝ "ϒ"). The
index lists a position that names no glyph as stale. A name keeps the glyph's face where the face is its own and not its
font's: Word's Cambria Math holds upright and italic letters under one font name, so its italic outlines are named as
maths italics ("𝑞", "𝜃") and its upright ones as letters.

### The naming tool

`node pipeline/tools/names.ts --course C [--frozen] [--sheet out.svg] [--write]` proposes characters for unnamed glyphs
by shape, against every course's named outlines and the project's fonts, never an installed copy of the papers' fonts.
It needs position, aspect ratio and a score ahead of the next character. A capital and small letter drawn alike are
written as the pair ("Il"), which `settleCase` settles. `--sheet` draws each proposal over its reference; `--write` adds
them to `keys` for review in git; `--frozen` hides the frozen names and proposes them again, a check of the tool.

### Character classes

`core/chars.ts` gives the pipeline Python's character predicates from `shared/chars.json`, frozen from CPython, since
JavaScript's classes differ ("²" and "①" are digits to Python). It also has `mathAlnum()`, `mathBold()` and
`isSelector()`.

## Characters

`readGlyphs(doc, p, names, drawings)` describes each printed glyph, in walk order, then runs the readings.

A glyph prints when its op is fill or stroke text, its opacity is over `UNSEEN`, it is outside soft masks and tile
cells, and it is a space with no ink, or its ink reaches more than `INSIDE` into its clip window (`printsIn()`), or,
without ink, structured text kept it. Structured text's verdict is not taken for inked glyphs: it re-places combining
marks and drops some printed lines.

Its character:

1. the text layer's, renamed by the table; or the table's; else "�";
2. a tab is "\t";
3. a superior sign named by the table and not the text layer ("⁻", "⁺") becomes the sign as a script;
4. a name of letters joined by "_" (an Adobe ligature name) is split, sharing the box by sqa-font's advances.

Its geometry, in C floats:

- `m = trm × ctm`; `size = hypot(m[0], m[1])`; `dir` normalised; `sy` the vertical scale over `size`.
- A glyph upright whose matrix leans it by `SLANT`, in an upright face, is `slant` (MathType slants Symbol's Greek by
  matrix). Formulas and text runs read it italic.
- A glyph whose baseline is turned off the axes by `TURNED` and leans either way is `sheared`: lettering on a face in
  perspective. The site turns text but never shears it, so furniture draws it as printed (`DRAWN_TEXT`).
- `y0 = oy − asc·size`, `y1 = oy + (1 − asc)·size`, swapped when flipped; the box is turned about the origin by `dir`.
- `ink` is the ink box through the matrix, or the box without ink. `a0`, `a1`, `across`: start and end along its
  direction, baseline across it.

Colour is the op's, near-black settled to 0. Coordinates, sizes and directions round to 0.01 pt, halves to even
(`r2Even`), so a shared baseline is an equal y.

A face turned twice, each glyph and its line, prints upright (`seated`: a vertical-writing fallback's Latin). All of it
off the level on that page goes level, on the line its least-risen digits' ink stands on.

## The readings

After naming, the glyphs go through these in order (`CHAIN`, then `inked` and `drawnCircled`). Each edits, drops or adds
records; `px`/`py` keep where a moved glyph printed. `READINGS` exposes each for the tests.

| Reading | Rule | Cause |
|---|---|---|
| `printedCircled` | A ① to ⑳ character is set as sqa-font's: beside text at that text's size and baseline; alone, sized by width and centred on its circle. | Circled numbers in a font of their own |
| `ligatures` | A zero-width "f", "i" or "l" at the start of an "f" moves to that glyph's end. | MuPDF's reporting of ligatures |
| `loneExtenders` | A "⏐" with no other vertical piece near is "\|", on the baseline of text beside it. | An arrow's extender printed alone |
| `symbolDots` | A Symbol "×" whose pen advance falls `SHORTER` short of its glyph's is "⋅", with no ink. | A Symbol font not embedded, its dot drawn as × |
| `minus` | An en dash between two glyphs of one size, at least 1.3 times their size, is "−" at their size. | A minus as a larger en dash |
| `harpoons` | "⇀" over "↽" with "⎯" pieces on their rows are one "⇌". | An equilibrium arrow built of pieces |
| `settleCase` | A pair name ("Il") takes the small letter beside a small letter, else the capital. | One outline, two names |
| `unflip` | A level glyph whose box runs further below its baseline than above is set upright where its ink prints. | Glyphs set upside down |
| `shafts` | A "¾" beside an arrow or "⎯" of its font is "⎯", repeated until nothing changes. | Symbol's extender coded 0xBE |
| `halos` | A white glyph close to the same letter at about its size, in another colour, is dropped. | Text over a white copy for contrast |
| `undouble` | The same character again within `DOUBLE` at a size within `OVERPRINT` is one glyph; at the same size it is bold. `last` keeps the last copy's paint number. | Fake bold, reprinted glyphs |
| `inked` | A level glyph whose ink is at least `INKED` of its box's height takes its height from its ink. | Stretched and tall brackets |
| `drawnCircled` | One or two upright black digits, or a capital, centred in a ring drawing are one ① to ⑳ or Ⓐ to Ⓩ, `ring` the drawing. | Circled numbers drawn as a circle and digits |

Halos come before fake bolds: a white copy a hair off its letter is a halo, not a white bold.

Then a **stroke copy**: a stroke-only shape in a glyph's colour whose box is that glyph's ink within `STROKED` traces it
(Word's fake bold set apart as line art). It is the glyph's drawing (`parts`), and the glyph is bold.

## Drawings, paint-outs and pictures

`pageDrawings(raw, p)` makes the page's drawings from its fill and stroke path ops, in paint order.

1. **Items**: each command through the ctm in C floats. Lines `l`, curves `c`; an axis-aligned closed three-line path is
   a rectangle `re`; four lines of a stroke closing on their start a quad `qu`. A path with no lines or curves is no
   drawing.
2. **The fill-and-stroke merge.** A stroke whose items equal those of the fill just before it joins it. "Just before" is
   the last path, clip or group begun: text between does not break a merge.
3. **Splitting.** A path's subpaths whose boxes come within `SPLIT` of each other are one drawing; a path of one subpath
   or over `SPLIT_MAX` is one drawing (hatching, a grid).
4. **Shown.** A drawing prints when some of it lies in its clip window: inside it, or a piece of its outline meets it,
   or, filled, its inside holds the window's middle. A rectangle keeps its way round (`turn`), so a frame's opposite
   rectangles leave a hole. The kept box is box ∩ window.
5. **Paint-outs.** A fill of exactly white without a stroke is a paint-out; a `cover` when all rectangles at alpha 1,
   and its clip shows some of it. Furniture uses covers to hide what they paint over.
6. **Kind.** `H` or `V` when every item is a straight line or thin rectangle and the box is thinner than `RULE`;
   otherwise `SHAPE`.
7. **Style.** `fill`, `stroke`, `width`, `dash`, `cap`.

Ops inside a soft mask or tile cell are never drawings. Boxes round to 0.01 pt. `PathItems` holds items CSR-style; a
drawing's subpaths need not be adjacent, so replay names commands. `op` is the raw op, `op2` a merged stroke's.

`lineCap()` gives a line's ends as the format writes them. `asLine()` gives a rule as a line shape.

`pagePictures(raw, p)` gives a row per printing picture: `box` (∩ window), `full`, `mask`, `px`.

## Outline characters and characters printed as bitmaps

Some formulas print characters as filled paths (MathType set as outlines) or bitmaps (MathType's preview pictures in AH
Mathematics' schemes). `pdf/outlines.ts` reads them by shape and `pdf/outlinereads.ts` lists the readings; only accepted
readings change the page model.

**Shapes.** A shape is its ink at `PX` px an em, cropped and reduced to 24 × 24, with aspect ratio, bottom and height in
em. `overlap()` compares two; aspect ratios must be within `ASPECT`.

**References** (`projectReferences()`): the document's own glyphs (`docReferences()`), the installed Times New Roman,
Symbol and MT Extra, and sqa-serif and sqa-font.

**Outline clusters** (`outlineClusters(pg)`): small filled, unstroked, glyph-like shapes grouped within half an em:
three or more with a curve among them and enough detail, or a drawn stacked fraction (`stacked`), whose rule stays a
drawing the formula reader reads. The em and baseline are the nearest text's on its line. `readCluster()` splits
contours into characters and matches each: at least `SHAPE_MIN`, `SHAPE_LEAD` ahead, in place by `PLACE`.

**Pictures** (`smallPictures()`, `readPicture()`): small pictures not tiled against another are replayed alone at
`PICTURE_PX`; ink is what is darker than mid grey, in connected blobs. Blobs join into characters; thin bars only with
each other; a long bar with ink over and under is a rule `RULE` ("─", its formula's fraction bar); a bar with dots is ÷;
else it joins the shape over or under it (≤, ≥, ±). Three round dots in a row are "…".

A picture of marks alone is read first (`pictureMarks()`): an arrow "→" over letters, a ring "°" at a letter's top
right, a dot "˙" over a letter or digit. One blob that is none leaves the whole picture, since a picture read goes from
the page: a tick box or bullet stays a picture. A speck between two digits on one baseline is a decimal point.

A bitmap's em and baseline are fitted (`fitScale()`), since it is often scaled past the text beside it. A picture is
listed when half its shapes or more are read (`PICTURE_READ`) and it is not a bar alone or a lone shape with no text on
its line.

**For review.** `documentOutlines(doc)` keeps each document's clusters and readings in
`courses/<c>/pipeline/cache/outlines/<source>.json`. The review server shows them; what a person accepts is written to
`courses/<c>/outlines.json`: `{source: {"<page>:<x0>,<y0>,<x1>,<y1>": {em, baseline, picture?, chars: [{c, family, box,
drawings, size, base}], when?, auto?}}}`. A character typed over its reading is placed by its references' ink at its
shape. An acceptance no longer on the shapes read at its place is listed again.

`node pipeline/tools/acceptreadings.ts COURSE…` accepts unreviewed the clusters read surely (`readSurely()`), marked
`auto`, except any a person has judged (`review.json` `outlines`). Read surely: whole, each character at 0.9 or more, no
lone letter or circle (`LONE_SHAPE`), no run of dashes, no hyphen between digits, and printed text beside it on its
line. A cluster off any line of text is a figure's, drawn as printed, so reading it gains nothing.

**In the page model.** `loadDoc()` adds accepted characters after the page's own glyphs (`withOutlines()`), unless no
longer at their place (`atPlace()`), in the face `outlineFamily()` gives. Each glyph is on its drawings (`outline`,
`parts`) or picture (`pics`), its box one em tall and as wide as its ink plus `BEARING`. Accepted rules are the page's
`rulesRead`.

## The page and document model

`loadDoc(course, source, names)` loads the raw trace and builds the model. A page is read on first use and kept with its
document; nothing of it is cached on disk.

`DocModel`: `course`, `source`, `hash`, `pages`, `fonts`, `dirs` (distinct directions; 0 is (1, 0)), `page(i)`, `raw`.

`PageModel`: `doc`, `index`, `w`, `h`, `glyphs`, `drawings`, `pictures`, `paintOuts`, `rulesRead`, and lazy `rows()`,
`lines()`, `rules()`, `objects()`.

`Glyphs`, one row a glyph after the readings:

| Field | What |
|---|---|
| `c` | the character(s); "\t" a tab |
| `font` | index into `DocModel.fonts` |
| `size`, `sy` | horizontal scale (pt); vertical over it |
| `bold`, `italic`, `slant` | the font's, a fake bold's, the matrix's |
| `color`, `dir` | near-black 0; index into `dirs` |
| `x`, `y` | origin |
| `box`, `ink` | origin to advance, one em tall; the ink box |
| `a0`, `a1`, `across` | start and end along its direction, baseline across |
| `seq`, `last` | paint number; its last copy's |
| `raw`, `op` | raw glyph row (−1: made by a reading) and raw op |
| `ring`, `outline`, `parts`, `pics` | a circled number's ring; an outline character's drawings; a picture character's picture |
| `px`, `py` | where it printed when a reading moved it |
| `cls` | class bits of its first character |

A worker keeps its documents in an LRU of about 400 MB ([run_and_tools.md](run_and_tools.md)).

## Equation objects

Word paints a MathType or equation object under a transform of its own and a clip, so the raw ops say which glyphs were
set together, which positions cannot. InDesign's objects are not read this way.

`equationObjects(pg, raw)` (`page.objects()`) gives each glyph its object, or −1. A page's own transform is the
commonest that scales nothing; glyphs under any other, in one clip window, are one object. An object mostly of long
words is a block of words, not an object. Only the formula reader reads them
([4_formulas.md](4_formulas.md#which-glyphs-are-maths-kindsof)), and an object's glyphs are not all maths.

## Replay

`replay(doc, page, sel, target, ctm?, hooks?)` and `replayMany(doc, page, jobs, ctm?)` run a page again through a filter
device and send chosen ops on: figure files, outline pictures, the comparison's planes. `openDoc(pdf, raw)` opens the
PDF.

- **Selection**: per op 0 skip, 1 whole, 2 partial, with a partial op's glyph rows (`glyphs`) or commands (`cmds`).
- **Moved points** (`hooks.points`): a path rebuilt with points at old places drawn at new ones
  ([5_assembly.md](5_assembly.md#labels-at-their-strokes)).
- **Moved ops** (`hooks.shift`): an op's matrix moved ([5_assembly.md](5_assembly.md#moves)).
- **Always forwarded**: clips, groups, masks and layers, so every target's state balances, and a soft mask's definition
  whole, since no selection holds it.
- **Tiles** go to a target whose selection holds them; otherwise they are left out whole.
- **Hooks**: `image(img, m)` replaces an image; `textColour` forwards text in one colour.
- **Several targets**: `replayMany` gives each op to every job holding it, so crops of one page take one run.
- **The guard**: each op's kind is checked against the raw table, and the count at the end; a difference throws
  `REPLAY_DRIFT`: the raw trace is stale.

## The spatial index

`core/spatial.ts` is how every stage looks things up by place instead of scanning a page:

| Structure | What |
|---|---|
| `new Grid(boxes, cell = 16, bigCells = 8)` | uniform cells; very large items are in a list checked linearly. `query(box, pad)` gives ids ascending (callers rely on page order); `visit()` the same unordered, without allocating. |
| `new SortedIndex(keys)` | ids by one key; `range(lo, hi)` |
| `new UnionFind(n)` | `find`, `union`, `groups()` |
| `grow(seeds, neighbours)` | every id reachable, ascending |
| `orderBy(ids, key, step)` | a counting sort for keys on a grid, exactly a comparator sort's order |

## Rows and words

`buildRows(page)` builds a page's rows once:

1. glyphs grouped by direction;
2. each sorted by (`across`, `a0`, id); a new row starts where `across` moves more than `BASELINE` from the row's first;
   a level prime is left out, a row of its own for step 4;
3. each row sorted along; a space with its centre `ON_LETTER` inside a run of letters is dropped (`rows.on-letters`);
4. each prime joins the level row it stands against, nearest before it (`rows.primes`);
5. a short row of digits or signs (`STRAYS`), close between two as-large glyphs of another row near its baseline, joins
   it (`rows.strays`);
6. rows ordered by (top, left);
7. a word ends at a space or a gap of `WORD_GAP` (`wordGap()`).

`Rows`: `order`, `start`, `row`, `dir`, `base`, `top`, `left`, `word`, `wordStart`. `wordsOf()` and `textOf()` split and
spell any run of glyphs the same way.

Regions read through a glyph mask, `regionText(page, mask)`: a line straddling two regions appears in both with its own
glyphs, its scripts keeping the levels the whole page gave them.

## Lines and scripts

`buildLines(page)` turns rows into lines with their scripts attached:

1. **Segments**: each row split at a gap of `APART`, then where a larger letter, digit or bullet between two script
   glyphs is another base (`lines.between-bases`).
2. **Normalisations**, which write only the line's own `y` and `c`:

   | Pass | Rule | Trace |
   |---|---|---|
   | Raised points | A segment of only "." `RAISED` over another's baseline with digits either side joins it as "·". | `lines.raised-point` |
   | Loose brackets | A segment of only brackets within `BRACKET_DRIFT` of another's baseline and `NEAR` its glyphs joins it. | `lines.loose-bracket` |
   | Loose operators | A big operator (∫∑∏∮) on its own baseline, `BIG` times the size, `DROP` under the nearest segment, joins it. | `lines.loose-operator` |

   Before them, a point between two digits of another segment, and a few glyphs with a sign, arrow or bond that fit a
   gap in it within `FITS`, run through it (`runsOn`). Two objects overprinted each keep their own.

3. **The script relation.** Candidate bases come from a `SortedIndex` of baselines. A segment of spaces is never a
   script, and a segment reaches only as far as its printed glyphs. A base shares direction and ink and has a letter or
   digit or is a bullet. A script is smaller (`SCRIPT_SIZE`), rises by `SUP` (+1) or falls by `SUB` (−1), and overlaps
   the base within `NEAR`. A base whose letter, digit, closing bracket or bullet ends where the segment starts
   (`STARTS`) goes first; then the nearest in height, then along (`TIE`).

   **A script set as large as its base** (`asLarge`) is known by where it stands: at most `PRESCRIPT` glyphs starting at
   its end, `RISE_LARGE` or more off its baseline, or one letter ending at another (a nuclide's). Not where three
   segments make a staircase (`staircase`: labels placed round a curve). A bullet takes a number, no subscript.

   **Text beside a formula.** A segment of `WORDS` words or more, or words alone with no digit or sign, at `WORD_SIZE`
   or more of the base's size and within `LEVEL` of its baseline, joins the base's line at level 0 (`lines.script`).
   Under `WORDED` of the base's size it is a caption, a line of its own. A shorter word at `WORD_TEXT` or more is no
   script. An examiner's tick takes no script; a long run wholly before a base is no prescript; a closing bracket or
   stop alone is no script.

4. **Chains**: levels summed along each chain; each root is a line. Lines are ordered by the top of their level-0
   glyphs, then left.

`Lines`: `order`, `start`, `line`, `lv`, `y`, `c`, `baseline`.

## Chunks

`chunks(page, ids, ctx, ph?)` cuts one line into runs set as one piece, which structure turns into text runs
([3_structure.md](3_structure.md)). A formula already read stands as a placeholder (id −1 − its index in `ph`, U+FFFC).

`ChunkCtx`: `widest` and `space` (the document's, em), `vrules`, `crossings`, `ends` (where a figure's strokes end, and
which way they run; `strokeEnds()`), `starts` (a multiple-choice piece's line starts), `options`, `fonts`.

A gap runs from one printed glyph's end to the next's start. The cuts, in order (traced as `chunks.<name>`):

| Cut | Rule |
|---|---|
| `gap` | a gap wider than `widest`. A justified or prose line widens `widest` for itself from its own spaces (`UNIFORM`, `isProse`). Between code-face glyphs, a gap no wider than its printed spaces is no cut |
| `tab` | a printed tab after the chunk's last glyph |
| `operator` | no cut: a `BINARY` operator binds a gap up to 1 em after it |
| `label` | after a label (`LABEL`: a bullet, I-IV, "(a)", "(iv)", "1."), a jump of `TAB` past the word space |
| `option`, `option-start` | an option letter followed by a jump past the median space; in a multiple-choice piece, one with no space glyph, or landing where an option's next line or another option's value starts |
| `rule` | a vertical rule between the two glyphs, crossing the line's lower half em, with room for it: a gap of `CROSS_GAP`, a word space, or its stroke clear of the glyphs. A rule through a word set tight is no cut (`chunks.ruleTight`) |
| `raised` | a glyph `RAISED` off the last one's baseline at the same level |
| `crossing` | a drawn line crossing between them, `CROSS_TOP` over the baseline to the baseline, in a gap of `CROSS_GAP` |
| `bonded` | a gap past the word space by `SPACED` between two words a stroke each ends at (`endsAt`, within `END_REACH`, running away from it), none of a pattern's (`unpatternedEnds`: hatches, ticks, grids), and not one drawing's running the same way; never in a line of words. Each atom is then a label of its own, placed where its bonds end ([5_assembly.md](5_assembly.md#labels-at-their-strokes)) |
| `scale` | between two words of a scale: `SCALE_MIN` words or more, each centred on a tick or grid line within `SCALE_REACH`. Each is a label at its printed place, so a Gantt chart's days stay on their columns |

A space in the code face is never a word space (`spaceGaps()`), nor is a tab's jump or the jump after a line's opening
label. `Rules.between()` is a binary search over rules pre-filtered to the line's band.

## Rule lines

`buildRules(page)` (`page.rules()`) builds every view of a page's rules once:

| View | What |
|---|---|
| `pieces` | each H or V drawing's box; an H drawing whose level strokes fall into runs apart is a piece a run |
| `chains` | a line's pieces end to end, each keeping its `gap` so a consumer can split |
| `levels` | H drawings at one height, with span and drawn length |
| `rowRules(minSpan, minDrawn)` | levels spanning `minSpan` with `minDrawn` drawn: table rules drawn a column at a time |
| `stepped(ids, barMin)` | rules drawn in steps at two levels ([4_formulas.md](4_formulas.md)) |

Tables and the scheme frame: [3_structure.md](3_structure.md). The index's row rules:
[2_index.md](2_index.md#the-document-view).

## Document measures

`docMeasures(doc, names)` measures a document once, so no later stage carries a fixed size or gap, and keeps the record
in `courses/<c>/pipeline/cache/measures.sqlite`. Its stamp is the document stamp (raw key, names' digest, the page
model's code, `shared/chars.json`), `document.ts` with its imports, and the hashes of `shared/vocabulary.json`,
sqa-font's metrics and the course's `course.json`. `bodySize(m)` is the body size, 11 pt where the document shows none.

`DocMeasures`: `source`, `paper`, `profile`, `text`, `furniture`, `totals`, `footer`, `numbers`, `columns`
([2_index.md](2_index.md#the-document-view)).

### Profile

| Field | How |
|---|---|
| `body` | the most common (font name, size) of letters; its family |
| `marks`, `totals` | per page parity. A row's last word past 0.75 of the width, `ALONE` clear of the word before: on papers a 1-2 digit word is a mark, "(n)" a total; on schemes the margin numbers are clustered, the first cluster the marks column, the last the totals |
| `code`, `codeSize` | the code family where printed; a course's `code_faces` where it prints `OLD_CODE_MIN` letters at one size, more than the code family |

### Text profile

`textProfile(doc, profile, furniture)`, over each page's level lines less furniture:

| Field | How |
|---|---|
| `space` | the median body-font space, em (0.28 when none) |
| `widest` | what nearly every prose line stretches its spaces to: a wider gap cuts a chunk |
| `lf` | the mode of line steps over size, between 1.0 and 1.4, made exact from runs of three lines or more that print a gap in the mode's bin (a PDF on a coarse grid prints gaps either side of the true step); 1.2 when none |
| `ps` | the mode of paragraph steps' extra over `lf` × size; 0 when none |
| `steps` | the document's other line steps: clusters of runs away from `lf` ([3_structure.md](3_structure.md)) |
| `sup`, `sub` | median script share and offset, in the body's family |
| `right` | per parity, the 98th percentile of body lines' ends clear of the marks column |
| `kern` | per font, letter pairs whose gaps agree: the document's own kerning |
| `kerning` | for Trebuchet text, of pairs sqa-font kerns strongly, how many print `plain` and how many `kerned`. A re-set document's kerning is decided from them |

`core/stats.ts` gives every measure Python's tie rules.

### Furniture

`furniture(doc, profile)` gives each glyph and drawing a reason (`Furn`), NONE for content, and the header bands. The
index sees furniture; it is never converted as content.

| Reason | What |
|---|---|
| `BARCODE` | a row of the barcode family's glyphs |
| `FOOTER` | at or below the footer line, matching `footer` |
| `WORKING_NOTE` | "Space for working and answer" |
| `FIXED` | a fixed phrase and the lines it runs on to; a section heading's second line; the bold instructions under a section heading |
| `REPEATED` | a row or drawing at one place on 3+ pages, in the bands; a running heading; never a box's side |
| `HEADER` | a scheme's column titles in a table; "MARKS"; the margin note; drawings in a header band; a heading just over a scheme's header band; a row in the titles' shading |
| `CONTINUED` | "12. (b) continued": the row with its labels and repeated mark (schemes), and its rules |
| `TOTAL` | a question's "(9)" at the totals column (papers) |
| `HIDDEN` | white text on no fill; text and drawings under a later cover |
| `DRAWN_TEXT` | text in a face the site has nothing like, drawn into its figure; sheared lettering; a tick or cross a stroke crosses |
| `CHOICE` | a bold "OR" over a question's first line, or the list under "Attempt EITHER" (papers) |
| `ACKNOWLEDGEMENTS` | a paper's acknowledgements, from their heading to the footer |
| `COLUMN_RULE` | the rule between two columns, and the rule across the page its band ends on (old series) |
| `MARGIN` | a short rule between two margin rules (papers) |
| `OBJECT_MARK` | Word's object mark, U+FFFC |

The bands (`BANDS`): above 12% or below 90% of the height, or left of 8.5% or right of 85% of the width.

**Counting passes**, over every page first: rows' segments by text and place, compact texts in the top band and outside
the bands, drawing boxes near the bands, and on papers margin and column rules.

**Per page, each segment, the first match wins:**

1. acknowledgements (papers), from the heading to the footer line;
2. barcode;
3. choice (papers);
4. footer;
5. working note;
6. a fixed phrase; `until` runs on through rows below to a terminator. A bracketed phrase closed part way ends there. A
   phrase over two rows matches them whole (`continues()`). A "SECTION @" phrase only when printed once on its page;
7. a section heading's end (papers: `headingEnd`);
8. bold rows within 3 em under a section heading or its instructions, not titles, question-number rows, set-up rows
   (`setUpNumbers()`) or a row a frame holds. The instructions run on through fixed phrases and such rows, up to a
   rubric sending the reader on, and never over a headline in capitals;
9. repeated: a row at its place on `REPEATS` pages in a band, or a running heading in the top band. Not when the body
   prints it too, a scheme's sentence in its table, a row in a paper's top band under the page's text, a row going on
   with a kept sentence (`continues()`), or a question's heading (`questionRow()`);
10. header: a title run (`matchTitles()`, on schemes only), starting with a capital, unless a lone title lower down.

Then word by word on the rest: "MARKS" in the top or the right band (papers); the margin note's capitals, only where the
page prints the heading's words together (`marginHeading()`), never on a scheme; "continued" with its labels and a lone
repeated mark (`repeatedMarks`, schemes); "(n)" at the totals column (papers, kept as `totals`).

Then:

- **Hidden** (`hidden()`, `pdf/covers.ts`): a glyph whose ink one cover painted after its last copy holds whole, or
  paint-outs hold between them; a drawing whose box one does; a white glyph on no fill. A cover holds a box when its
  corners and middle lie under it and no outline edge passes through. A cover is opaque paint at alpha 1, normally
  blended, under no soft mask: an image without a mask, over its outline and inside its clips; a paint-out; a filled
  shape by its fill rule. A thin rule never covers.
- **Drawn text** (`unknown_faces: "drawn"`, all courses): a glyph in the `other` family, or a `sans` face that is not
  Trebuchet MS, neither the body's face; or a Black or Heavy sans cut. Not a run of two glyphs or fewer kept in a line
  set as text (touching a set glyph, or with no ASCII letter or digit near one), nor a course's option letter alone on
  its line. A sign or two set as text touching a drawn label goes with it. A line's text that its clip cuts
  (`clipped()`) is drawn, never in an equation object's window. On any paper, a glyph no name reads is drawn, never set
  as "�".
- **Header bands** (`headerBands()`): header and repeated rows within 20 pt are one band, grown to their shading, the
  rules just over and under them, and adjoining empty shading. A box or table starting beside the titles is not such a
  rule. Titles side by side within one column's shading are a table nested in that cell.
- **Drawings**: inside a band and across the header → header, but a small bar centred in a content line, or anything
  starting under the header's closing rule, stays content. Repeated in the bands → repeated, unless a rule's piece, or
  on a scheme the table under the header. A paper's margin rule → repeated, with an upright at its place running down
  from part way, or just under the page's own margin heading (`underMargin`). On an old series, a thin upright in the
  middle third no level rule crosses → column rule, with the rule across the page its ends meet. A short level rule
  between margin rules → margin.
- **A continued row's rules** (`continuedRules()`, schemes): its own rules down to the first rule under it go with its
  words; that rule stays content. With none, the row is a line of carried-over cells (`cellLine()`): the border over it
  and its pieces go with it, and the band is the page's `continued` furniture, so the index starts content under it.
  Only where nothing else prints in the band.
- **Rule pieces** (`rulePieces()`): a repeated piece with an unmarked piece of its line running on from an end is
  content, repeated until nothing changes. In the bands only a piece alike in length (`PITCH`), never a header's
  connector over a long rule.
- **A table's sides** (`tableSides()`, a scheme page no header heads): a repeated piece touching a kept drawing is
  content, until nothing changes. Never an empty row's: a header's row printed again without titles stays the page's.

### The footer line

`footerLine(page, vocabulary, turn = true)`: the words below 88% of the height matching `footer` (not a word a sentence
runs into); their top, else 97% of the height; less 4 pt. With `turn` false, a far-off "[Turn over" is left out: a
two-column page prints it at the right column's foot while the left runs on.

A page's number printed alone (`pageNumbers()`): one to three digits on a row below 88%, at one place on three pages or
more, counting up. It is footer.

## The vocabulary

`shared/vocabulary.json` holds the papers' structural words; `vocabulary(course)` reads it, merges a course's additions
(`course.json` `"vocabulary"`) and compiles its patterns. Additions reach furniture, the footer line and the index's
phrases; the face table and label patterns are the shared file's alone.

| Section | What | Read by |
|---|---|---|
| `faces` | the face table | `pdf/faces.ts` |
| `labels` | pattern fragments of part labels | the index, furniture |
| `titles` | marking tables' and booklets' column titles | furniture |
| `margin` | "DO NOT WRITE IN THIS MARGIN" | furniture |
| `fixed` | furniture phrases on compact text: `#` a number, `@` a letter; `where`; `until`; `choice`; `pages` (a direction to the answer pages, G17) | furniture; the index |
| `acknowledgements`, `footer`, `sectionHeading`, `headingEnd`, `workingNote` | regular expressions | furniture, the footer line |
| `choice`, `continued` | "OR", "continued" | furniture |
| `index` | the index's phrases | [2_index.md](2_index.md) |
| `stamp` | the copy's stamp in a page's margin | credits, sheets, the classification's sheet words |
| `references` | the installed fonts, with hashes | `core/fonts.ts` |
| `commands` | command words by subject family | the site export |

A difference in what counts as a header is a candidate for the titles list, not for code.

## Hand data keyed to the page model

Three files fix what no rule can, each entry pinned so it cannot reach another paper:

| File | What | Read by |
|---|---|---|
| `shared/glyph_keys.json` | glyph names by key, frozen, by place | `pdf/names.ts` |
| `courses/<c>/outlines.json` | outline and picture characters accepted | `pdf/outlinereads.ts`, `loadDoc()` |
| `courses/<c>/corrections.json` | one-off changes of one paper | `core/corrections.ts`, assembly, the checks |

`pinned(page, c)` finds a correction's glyphs from its first glyph's origin and printed text, or null, which fails its
question's export (stale). Format and rules: [5_assembly.md](5_assembly.md#corrections-and-text-overrides).

## Checking a reading change

| Command | What it shows |
|---|---|
| `node pipeline/tools/regress.ts save NAME --course C --pages --measures [--sources A,B]` | every page model and measure saved |
| `node pipeline/tools/regress.ts diff NAME --course C [--tol 0.01]` | each compared with now |
| `node pipeline/tools/explain.ts --course C ID glyphs [--in p3:x0,y0,x1,y1]` | each glyph: character, family, size, box, line, level, furniture reason |
| `node pipeline/tools/explain.ts --course C ID rows [--piece K]` | each piece's lines and chunks |
| `node pipeline/tools/explain.ts --course C SOURCE page N [--svg out.svg]` | a page drawn by kind |
| `node pipeline/tools/explain.ts --course C ID why SELECTOR` | the rule decisions that touched a glyph, drawing or area |
| `node pipeline/tools/names.ts --course C` | the glyphs nothing names, with proposals |

A reading change moves every course: snapshot every course before, diff after, and read each difference. Tests:
`pipeline/test/pdf/`, `text/`, `measures/`, `core/`.

## Pitfalls

- **A reading moves every course.** The page model feeds everything; a local-looking change can move another subject's
  furniture or index.
- **Heavy pages.** Graph paper and drawn shading give pages of 100,000 drawings. Look items up through a `Grid` or
  sorted index and rule out by size first; never pair loops.
- **The vocabulary and sqa-font's metrics are in every measure's stamp.** An edit re-measures every document of every
  course; a face-table edit also recounts every course's votes.
- **Votes are per course.** A glyph named only in another course is unnamed here unless the voters or `glyph_keys.json`
  name it; it shows in coverage and `names.ts`.
- **mupdf stays pinned (1.28.1).** Outline keys, colours and op numbering follow its version: an upgrade changes every
  raw key and can change outline keys, so `glyph_keys.json` must be mapped by place and the page models compared.
- **The page model's numbers.** Rounding is ties-to-even and glyph geometry is in C floats; `Math.round` or doubles move
  values at boundaries and break every equal-baseline comparison.

## Decisions

- **Pages run directly, never through display lists**: lists drop ops, so trace, structured text and replay would number
  ops differently.
- **Ink from outlines, not renders**: exact boxes, and keys a renderer change cannot move. Glyphs are placed by ink only
  where flipped or their ink runs a third past their em box.
- **Names come only from data** (votes, `glyph_keys.json`), so output depends on nothing a machine has. Installed fonts
  only read outline characters; nothing of them or of any PDF font reaches the site.
- **The naming tool proposes from the corpus**, for review in git, never straight into a run.
- **Text in an unknown face is drawn, not converted.** A common face is added as a font only if its design can be traced
  ([../fonts.md](../fonts.md)).
- **Coordinates rounded to 0.01 pt**: far below anything a rule measures, and a shared baseline becomes an equal y.
- **Furniture's rule pieces join end to end only**, not through chains: chains join overlapping pieces too, which could
  turn a whole margin rule into content.
- **`read.ts` reads sqa-font's advances itself**: the reading does not load the site's layout model.
- **Outline and picture characters change nothing until accepted**, and clusters read surely are accepted unreviewed,
  marked `auto`. Read surely only: a figure's outlines are drawn as printed anyway, and looser acceptance read a
  spring's coils as bullets.
