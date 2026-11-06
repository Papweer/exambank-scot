# Reading the PDFs, text and measures

The first stage of the converter: from a PDF's bytes to the page model every later stage reads (each glyph named and
placed, the drawings and pictures with their paint order), then each page's rows, lines and rule lines, and each
document's measures (its body face and size, spacing, scripts, kerning and furniture). The index
([2_index.md](2_index.md)) and every per-question stage read only these. The code is `pipeline/pdf/`,
`pipeline/text/`, `pipeline/measures/` and a few modules of `pipeline/core/`.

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
- [Tests](#tests)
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
| `pdf/mupdf.ts` | mupdf.js as the pipeline uses it: `MUPDF_VERSION`, `release()` and `forget()` for native wrappers, `takeWarnings()` (MuPDF's warnings kept off the console, at most 200) |
| `pdf/trace.ts` | `traceDoc(bytes)`: the device pass, structured text, the glyph kinds; the raw arrays' codes (`Op`, `Within`, `Picture`, `Cmd`, `GlyphFlag`, `FontFlag`); `glyphOrigin()`, `transformPoint()` in C floats |
| `pdf/raw.ts` | the raw cache: `rawDoc(course, source)`, `rawOf(pdf, dir, name)`, `rawKey(pdf)`, `encodeRaw`/`decodeRaw` |
| `pdf/colour.ts` | `Colours.rgb(cs, color)`: each distinct colour converted once; `settleBlack()`, `NEAR_BLACK`, `WHITE` |
| `pdf/glyphkeys.ts` | `glyphKinds()`: each distinct glyph's outline, ink box and outline key; `inkBox()`, `outlineKey()` |
| `pdf/faces.ts` | the families and what each is for: `FAMILIES`, `familyOf()`, `baseName()`, `lookOf()`, `TIMES`, `isHouse()`, `isTrebuchetMS()`, `isTimesNewRoman()`, `isCourierNew()`, `isBlack()` |
| `pdf/symbols.ts` | encodings (their tables `shared/symbols.json`'s, which `tools/symbols.py` reads too): `fontChar()`, `symbolChar()`, `dingbatChar()`, `blankCode()`, `isUnnamed()`; bracket pieces, `TWINS`, `BINARY`, `RELATIONS` |
| `pdf/names.ts` | glyph names by vote and by hand: `buildNames()`, `NameTable`, `textName()`, `voteSummary()`, `courseVotes()`, `placeKey()`, `AGREE` |
| `pdf/read.ts` | `readGlyphs()`: each printed glyph named and placed, then the readings (`READINGS`, `CHAIN`) |
| `pdf/paths.ts` | `pageDrawings()`, `pagePictures()`: drawings, paint-outs and pictures; `lineCap()`, `asLine()` |
| `pdf/covers.ts` | `covers()`: a page's opaque paint, and whether paint laid after a given item holds a box whole |
| `pdf/page.ts` | `loadDoc()`, `DocModel`, `PageModel`, `Glyphs`, `FontInfo`, `fontInfo()` |
| `pdf/objects.ts` | `equationObjects()`: each glyph's equation object, from the raw ops ([below](#equation-objects)) |
| `pdf/replay.ts` | `openDoc()`, `replay()`, `replayMany()`: chosen ops of a page sent to any device |
| `pdf/outlines.ts` | shapes as 24 × 24 bitmaps, references, `outlineClusters()`, `readCluster()`, `smallPictures()`, `readPicture()` |
| `pdf/outlinereads.ts` | outline characters for review: `references()`, `documentOutlines()`, `acceptedOutlines()`, `accept()`, `atPlace()`, `withOutlines()`, `rulesRead()`, `readSurely()`, `acceptUnseen()` |
| `core/chars.ts` | character classes with Python's meaning, from `shared/chars.json`: `cls()`, `isAlpha()`, `isSpace()`, `strip()`, `split()`, the maths alphanumerics |
| `core/fonts.ts` | the installed fonts the run compares against, checked at start-up: `referenceFonts()`, `checkFonts()` |
| `core/spatial.ts` | `Grid`, `SortedIndex`, `UnionFind`, `grow()`, `orderBy()` |
| `core/vocabulary.ts` | `shared/vocabulary.json` typed and compiled: `vocabulary(course)`, `compact()`, `matchTitles()` |
| `core/corrections.ts` | `corrections.json` entries pinned to glyphs: `ofQuestion()`, `pinned()`, `trackedGlyphs()` |
| `text/rows.ts` | `buildRows()`, `buildLines()`, `regionText()`, `wordsOf()`, `wordGap()`, `textOf()` |
| `text/chunks.ts` | `chunks()`, `spaceGaps()`, `isProse()`, `Rules`, `Crossings`, `itemView()` |
| `pdf/rulelines.ts` | `buildRules()`: rule pieces, chains and levels (`page.rules()`), and what tables, underlines and formulas' bars read a rule by |
| `pdf/strokes.ts` | A drawing's path as geometry: `segments`, `strokeEnds`, `loose`, `onLine`, `diagonal` |
| `measures/profile.ts` | `profile(doc)`: body face and size, marks and totals columns, code faces |
| `measures/textprofile.ts` | `textProfile(doc, profile, furniture)`: spaces, widest space, line step, scripts, right edge, kerning |
| `measures/furniture.ts` | `furniture(doc, profile)`: the page loop and the counting passes |
| `measures/furn.ts` | `Furn`, `FurniturePage`, `footerLine()` and what the passes share |
| `measures/furnglyphs.ts`, `furnheaders.ts`, `furndrawings.ts` | The glyphs' reasons; a scheme's header bands; the drawings' reasons and the rule-piece passes |
| `measures/document.ts` | `docMeasures(doc, names)` (cached), `measureDoc(doc)`, `bodySize()` |

Data the stage reads: `shared/vocabulary.json`, `shared/symbols.json` (imported by `pdf/symbols.ts`: its module stamp covers it), `shared/glyph_keys.json`, `shared/chars.json`, `shared/font_sources/*.pdf`
(voters), `site/fonts/metrics.json` (sqa-font's advances and kerning), `site/fonts/*.ttf` (references),
`courses/<c>/course.json`, `courses/<c>/outlines.json`, and the installed fonts named in `vocabulary.json`'s `references`.

## The raw trace

`traceDoc(bytes)` (`pdf/trace.ts`) records what MuPDF's interpreter says about every page and derives nothing a
reading could change, so a reading changes without a retrace. Everything is in device space for an identity page
matrix: PDF points, y down.

For each page:
1. `page.run(device, identity)`: the page runs directly through the trace device (never through a display list).
2. `page.toStructuredText("preserve-ligatures,preserve-whitespace,clip,use-cid-for-unknown-unicode")`: the origins
   of the characters structured text keeps (on a 0.1 pt grid), its tabs, and each font object's ascender share.
3. Each glyph's flags: `VISIBLE` (1) when structured text kept a character within one 0.1 pt cell of its origin either
   way (3 × 3 cells), `TAB` (2) when a "\t" stands in its own cell. Origins are computed as MuPDF's
   `fz_transform_point` does, in C floats (`Math.fround`), cells by ties-to-even rounding.

Then, once a document, every distinct (font object, glyph id) is outlined (below).

### What it records

| Table | Rows | Fields |
|---|---|---|
| `RawDoc` | one a PDF | `version` (`TRACE_VERSION`), `mupdf`, `hash` (the PDF's sha256), `fonts`, `kinds`, `pages`, `notes` (MuPDF's warnings and the trace's own) |
| `RawFonts` | one a font object met | `name` (as the PDF names it, subset tag and all), `flags` (`FontFlag`: 1 bold, 2 italic, 4 monospaced, MuPDF's), `asc` (ascender share) |
| `RawKinds` | one a distinct (font object, glyph id) | `font`, `gid`, `adv` (advance, em), `ink` (4 a row, em, y up; NaN × 4 for no ink), `key` (outline key), `outline` (path data, em, y up) |
| `RawPage` | one a page | `box` (`page.getBounds()`), `ops`, `glyphs`, `paths`, `pictures`, `windows` (4 a clip window; window 0 is no clip) |
| `RawOps` | one a device callback, in order | `kind` (`Op`), `seq` (paint number, −1 for non-paint ops), `window`, `alpha` (the call's), `galpha` (product of the enclosing groups' alphas), `within` (1 inside a soft mask's definition, 2 inside a tile's cell), `colour` (0xRRGGBB, −1 none), `ctm` (6 a row), `first`/`count` (its glyph rows, path commands or picture row), `pt` (a path's first coordinate), `extra` (paths: line width, dashed, even-odd, line cap; groups: isolated, knockout, blend mode, alpha; masks: luminosity; tiles: x step, y step) |
| `RawGlyphs` | one a `showGlyph` | `op`, `kind` (−1 for glyph id −1, a ligature's later letter), `font`, `ucs`, `trm` (the text matrix as MuPDF gives it), `flags` (`GlyphFlag`) |
| `RawPaths` | path commands | `cmd` (`Cmd`: 0 move, 1 line, 2 curve, 3 close), `pts` (in the path's own space) |
| `RawPictures` | one an image, image mask, shading or tile | `op`, `kind` (`Picture`: IMAGE, IMAGE_MASK, SHADE, TILE), `box` (images: the unit square × ctm; shadings: their bounds × ctm; tiles: the area × ctm), `px` (pixel size), `masked` (a soft-masked image) |

### The trace device

Every callback is an op and gets the next op number; replay counts callbacks the same way, so op numbers are shared.
The paint ops (fill and stroke path, fill, stroke and ignore text, shade, image, image mask) also get the next paint
number, `seq`: glyphs, drawings and pictures share that one order, which is what "painted over" means everywhere.

| State | Kept as |
|---|---|
| Clip windows | A stack of window indexes. A clip path, clip stroke path, clip text or clip image mask pushes the window in force cut by the clip's bounds (the image mask's: the unit square × ctm). A soft mask is a clip too: `beginMask` pushes the window again and the `popClip` after its content ends it. Groups are not clips. |
| Alpha | A stack of products: `beginGroup` multiplies by its alpha, `endGroup` pops. |
| Masks | A depth: an op between `beginMask` and `endMask` is `within` MASK and never prints. |
| Tiles | `beginTile` returns 0, so MuPDF runs the cell's content once in pattern space; the tile is one picture row of kind TILE over its area × ctm, and every op until `endTile` is `within` TILE (pattern cells are never items). |
| Errors | A callback never throws into MuPDF (an exception unwinding through its C frames skips its clean-up): the first error is kept and thrown after the page's run. |

Text callbacks walk the text (`Text.walk`): each `showGlyph` adds a glyph row with its font row (by font pointer, a
new row on first sight with name, flags and a kept wrapper), its kind row (by font row and glyph id) and its matrix.
Path callbacks walk the path's commands into `RawPaths`; stroke ops keep the line width, whether it is dashed and its
line cap. A stroke right after a fill with the same path is two ops here: merging them is a reading
([below](#drawings-paint-outs-and-pictures)).

### Colours

`Colours.rgb()` converts each distinct (colour space, components) of a document once, by drawing a 1 × 1 rectangle in
it through MuPDF's SVG writer and reading its fill: the writer converts with ICC on and rounds 255·v + 0.5 (a draw
device truncates instead). Conversion needs the live colour space (a separation's tint transform, an ICC profile), so
it happens in the trace. Grey goes through ICC too: 0.5 is #7f807f, CMYK black #231f20. `settleBlack()` makes any
colour whose every channel is at most `NEAR_BLACK` (0x40) black, 0: the readings apply it, not the trace.

### Outlines, ink boxes and outline keys

`glyphKinds()` (`pdf/glyphkeys.ts`) shows every distinct glyph of the document once in one `Text` (40 a row, 3 em
apart, 1000 units an em) and writes it through `DocumentWriter(buf, "svg", "text=path")`. The writer writes each
glyph's outline once as `<path id="font_<f>_<g>" d="…">` and places it with a `<use>` in show order, so use k is glyph
k (the trace checks that, and throws if not).

- **Outline**: the path data, em, y up.
- **Ink box**: the outline's tight box, curve extremes solved (`inkBox()`), not control points; null (NaN) for an
  empty outline, a space. mupdf.js's text bounds are the font's em box, never the ink, so this is the only exact ink.
- **Outline key**: the first 8 bytes of sha1 over the path data and `round(advance × 1000)` (`outlineKey()`). Two
  subsets of one font give one key (they hold the same outline); another version of the font usually does not. Keys
  depend on MuPDF's outline export, not its rasteriser.

A font object structured text never shows (one printing only spaces, or only text its clip hides) has one of its
glyphs set alone on a scratch display list, and its ascender share is read from that (`measuredShare()`).

### The cache

| What | Where |
|---|---|
| A course's PDF | `courses/<c>/pipeline/cache/raw/<source>-<key>.bin` |
| A shared voter (`shared/font_sources/*.pdf`) | `cache/pipeline/raw/shared_<name>-<key>.bin` at the repository root |

`rawKey(pdf)` is 16 hex digits of a stamp of the PDF's bytes, `MUPDF_VERSION`, `TRACE_VERSION` (4) and the module
stamp of `trace.ts` with everything it imports (`colour.ts`, `glyphkeys.ts`, `mupdf.ts`, `core/root.ts`). Writing a new
key deletes the source's other files, so the cache holds one trace a PDF. An unreadable file is traced again with a
warning. The file is `core/packed.ts`'s format: a JSON header with each typed array replaced by its dtype, length and
offset, then the arrays' bytes aligned to 8, all zstd level 3, magic "RAW1"; loading is one read and one
decompression, the arrays viewed in place.

`node pipeline/run/cli.ts trace --course C [sources…] [--force]` traces every source of a course into the cache
(`--force` traces cached ones again). Any command that needs a document traces it on a cache miss, so `trace` is only
a way to do them all at once on the pool ([run_and_tools.md](run_and_tools.md)).

`TRACE_VERSION` is bumped only when the raw format or the trace's own logic changes; the module stamp covers code
edits anyway.

### mupdf.js pitfalls

- **Wrappers die with their owners.** A callback's `Path`, `Text`, `StrokeState`, `ColorSpace` and `Image` wrappers
  are released inside the callback (`release()`): a display list's paths die with the list, and a finaliser run after
  that frees freed memory ("memory access out of bounds" in `fz_drop_path`).
- **Shadings.** `fill_shade` wraps the shading without taking a reference: `forget()` unregisters the wrapper and
  zeroes its pointer instead of destroying it.
- **The text walk's font.** `Text.walk` hands `showGlyph` a kept `Font` wrapper, a new one each time the font changes,
  left to its finaliser, which only runs when the event loop turns: a synchronous run would keep every font of every
  document (5 MB a document). The walker releases each when the font changes and after the walk, and keeps its own
  `new Font(pointer)` to hold a font.
- **Display lists drop ops.** Running a display list skips ops with empty bounds and clips left empty (Word's
  zero-width spaces and the clips around them) and mirrored text (its bounds come out inverted). The trace,
  structured text and replay all run the page directly.
- **Structured text clips by default.** Its `clip` option is on unless `clip=no`: it drops characters outside the
  clip path as well as the page. The trace keeps it on; `VISIBLE` decides only for glyphs without ink.
- **Stroke text** callbacks carry `(text, stroke, ctm, colorspace, color, alpha)`, not fill text's arguments.

## Fonts and faces

The face table, `shared/vocabulary.json` `faces`, is the one place that names the papers' fonts: a list of
`{match, family}`, each `match` a regular expression on the name without its subset tag, case-blind, the first match
winning, no match giving `other`. `baseName()` strips a subset tag (six characters and "+"); a prefix of another shape
stays part of the name.

What a family is for is behaviour, in `pdf/faces.ts`'s `FAMILIES`:

| Family | Matched by (face table) | Role | Encoding | Look as text |
|---|---|---|---|---|
| `house` | `trebuchet ?2010` | text | — | sans: the house face, sqa-font's own design and widths |
| `sans` | `trebuchet`, `helvetica\|arial\|calibri\|aptos`, `rotis`, `malgun` | text | — | sans |
| `text-serif` | `imprint`, `goudy` | text | — | serif: the old papers' serif and their headings' |
| `serif` | `times` | maths, but text where it is the document's body or a course's code face | — | serif |
| `word-maths` | `cambria ?math` | maths | — | serif (Word's equation font) |
| `mathtype` | `^(cidfont\+)?f\d+$` | maths | — | none (MathType's anonymous fonts) |
| `euclid-one` | `euclid ?math ?one` | maths | euclid-one: the codes the papers print, each read off its glyph (a code missing is unnamed, never Symbol's) | none (MathType's Euclid Math One: revised AH Chemistry 2015 Q10's single electrons ↿, once read ≡) |
| `double-struck` | `euclid ?math ?two` | maths | double-struck: its capitals ℂ, ℝ, ℤ… | none (MathType's Euclid Math Two: Higher Mathematics 2017-2021's "k ∈ ℝ", once read "R") |
| `maths-extra` | `mt[- ]?extra` | maths | maths-extra | none |
| `greek` | `porsongreek` | maths | — | none |
| `symbol` | `symbol` (anywhere in the name) | symbol | symbol | none |
| `code` | `courier\|consolas` | text | — | none (set in sqa-code) |
| `wingdings`, `wingdings2`, `wingdings3` | `wingdings`, `wingdings ?2`, `wingdings ?3` | dingbat | each its own | none |
| `zapf-dingbats` | `zapf ?dingbats` | dingbat | — | none |
| `chem` | `royal ?society ?of ?chemistry` | text | chem: its arrows and π, which its text layer names by other characters (Ý ⇌, ɰ π) | none |
| `barcode` | `bc39\|3of9 ?barcode\|^ttf` | furniture | — | none |
| `other` | nothing matched | text | — | none (display faces, unnamed TrueType, old maths fonts) |

The order of the table matters: "trebuchet 2010" before "trebuchet", "wingdings 2" and "3" before "wingdings".

What the stages ask of a font is answered here and nowhere else:

| Helper | Answers |
|---|---|
| `lookOf(family)` | "sans" (house, sans), "serif" (text-serif, serif, word-maths) or null |
| `TIMES` | the families set in sqa-serif as text: `serif`, `text-serif` |
| `isHouse(font)` | the house face: compared with the original, never re-set |
| `isTrebuchetMS(font)` | a `sans` font named Trebuchet: sqa-font's design on other widths |
| `isTimesNewRoman(name)`, `isCourierNew(name)` | by name (not the base-14 Times or Courier, which a viewer fills with its own) |
| `isBlack(name)` | a Black or Heavy cut, a weight sqa-font has not |

`fontInfo()` (`pdf/page.ts`) gives each font row its `FontInfo`: `name` (tag stripped), `family`, `role`, `encoding`,
`bold` (MuPDF's flag, or "bold" or "black" in the name: MuPDF's flags are incomplete), `italic` (flag, or "italic" or
"oblique"), `mono`, and `asc`, the ascender share asc/(asc − dsc) from structured text (0.8 when none was measured;
under 0.001 it is 0.9, as PyMuPDF takes it). MuPDF's serif flag is unreliable and is not read. `substitute` names the
builtin that draws a font the document does not embed (below).

### Fonts a document does not embed

A font a PDF names but does not embed is drawn by the viewer's own, and by MuPDF with its builtins: Nimbus Sans for a
sans, Nimbus Roman for a serif, Nimbus Mono, each glyph stretched along its line to the width the PDF gives it. So what
prints is the builtin's design, not the named face's. Higher Mathematics' 2015 and 2016 schemes name Trebuchet MS,
regular, bold and italic, without embedding it, and print Helvetica; so do six more documents (N5 Applications of
Mathematics 2016's scheme, N5 Business Management's, N5 Economics' and N5 Media's 2019 schemes, Higher and N5 Art and
Design's 2015 papers). Ghostscript did the same when it re-made the old Biology schemes from Word without Arial: it
embedded Nimbus Sans under Arial's name.

MuPDF tells no font's embedding, and a PDF's font dictionaries cannot be paired with the fonts it draws by name (Word
writes a simple and a CID Trebuchet MS that MuPDF both names "TrebuchetMS"). So `pdf/substitutes.ts` reads it from the
trace's own outlines: a font row whose letters (up to six, two at least) are each a builtin's outline, every point at the
same height and its distance along in one ratio, is drawn by that builtin (`FontInfo.substitute`: `helvetica`, `times`,
`courier`). Over the bank's 1,772 documents it reads 790 font rows so, every one a font pdffonts lists as not embedded
or Ghostscript's Nimbus Sans, and every source with a Trebuchet MS not embedded. What it changes is the comparison's
face code (`faceCode`): a face drawn by a builtin of another design is another face, `0`, while Times New Roman drawn
in Times and Courier New in Courier, their clones, keep theirs.

`course.json` adds two font settings ([../courses/adding_a_course.md](../courses/adding_a_course.md)):
`"code_faces": ["times"]` names an older series' code face by a name the face table maps (Computing Science
2014-2017's Times listings: `serif`), and `"unknown_faces": "drawn"` makes text in a face the site has nothing like
part of its figure ([furniture](#furniture)).

### Installed fonts the run checks

Outline characters are matched against installed copies of the papers' fonts, never against anything from the PDFs.
`vocabulary.json` `references.files` names each file with the first 16 hex digits of its sha256 (`times.ttf`,
`timesi.ttf`, `timesbd.ttf`, `timesbi.ttf`, `symbol.ttf`, `trebuc.ttf`, `trebucit.ttf`, `mtextra.ttf`).
`referenceFonts()` (`core/fonts.ts`) looks for each in `shared/font_dirs.json`'s folders (`/usr/share/fonts/wps-fonts`,
`/usr/share/fonts/win11fonts-auto`, `/usr/share/fonts/TTF`, the msttcore, liberation and gsfonts folders,
`~/.local/share/fonts`, `~/.fonts`, the first holding it winning; the font tools, `tools/fonts.py`, look in the same
list) and stops with a
`FONTS` error naming every file missing or of another version. `cli.ts` checks before `convert`, `census` and
`compare` of a course with formulas, and before `serve` (`fontsFor()`), so the output never silently depends on a
machine's fonts. Only the outline readings open them (Times New Roman's four cuts, Symbol, MT Extra); the two
Trebuchet MS files are checked but read by nothing. Nothing of them reaches the site.

## Naming glyphs

A glyph's character comes from the text layer where the PDF names it, through the font's encoding; where it names
nothing (U+FFFD, a control code, a private-use code no table explains, a blank code on a glyph with ink), from the
names table.

### What the text layer says

`textName(raw, page, g)` (`pdf/names.ts`) is what the PDF names one glyph:
- `undefined` (takes no part) for ignore and clip text, text no one sees (`unseen()`, below), a space of glyph id 0 or none, and a blank
  code without ink;
- a blank code (`blankCode()`: U+0020, a format character, a default-ignorable one) on a glyph with ink is unnamed
  (AH 2018's decimal points coded U+200B);
- otherwise `fontChar(ch, encoding)`, and `null` when that is null or `isUnnamed()`.

The trace takes a letter's case from the font before any of this (`DocTables.cased`, `pdf/trace.ts`). A font with an `/Encoding` says what each code is, and its own map turns that into the glyph, so where ToUnicode names the
other case of what that map gives the glyph, ToUnicode is wrong: Higher History 2015 and 2016's Trebuchet, WinAnsi, name codes 43, 48, 49, 4F, 53, 54 as c, h, i, o, s, t, so "SECTION" read `sEctioN`, and too few votes agreed for
`recased` to mend it. A font with no `/Encoding` has only ToUnicode to say what a code is, its codes and map being the subset's own (AH Physics 2019's, Higher Human Biology 2022's), and it is believed.

`fontChar()` (`pdf/symbols.ts`) reads codes as each encoding does:

| Encoding | Rule |
|---|---|
| `symbol` | the Adobe Symbol encoding: private-use U+F020-F0FF at face value in any font (CID fonts carry them too), and a Symbol font's ASCII letters and Latin-1 codes as Symbol's ("q" is θ, "ê" is ⎢); "-" is "−"; "´" (0xB4) is "×" (Symbol has no acute: its × written as WinAnsi's, AH Physics 2014 schemes, AH Mathematics 2026's); tall brackets' pieces (U+F8EB-F8FE and their Symbol codes) as ⎛⎜⎝⎡⎢⎣⎧⎨⎩⎪ and their closing twins, the integral's pieces ⌠⎮⌡, U+F8E7 "⎯" and U+F8E6 "⏐" |
| `maths-extra` | MathType's extra symbols by its own table (`MATHS_EXTRA`: ℝ ℤ ℂ ℚ ℕ, ∥, ℏ, ℓ, ∓, harpoons, arrows…); a code not in it is unnamed |
| `wingdings`, `wingdings2`, `wingdings3` | each face's codes the schemes use (ticks, crosses, bullets, arrows, ⌀); a code in their range missing from the table is unnamed, never Symbol's (Higher Graphic Communication 2025's ★ would read "↔") |
| `chem` | the chemistry society's arrows, named by other characters' codes: "Ý" and "∏" are ⇌, "↓" is → |
| none | Symbol's private-use reading still applies; every other code is itself |

`isUnnamed()` is true for U+FFFD, control codes, and private-use codes no table explains. A name of several
characters (a ligature named by place) is a name.

### Votes

One glyph has one outline in every subset of a font, so a glyph unnamed in one document is named by the documents
whose text layer names its outline key. `voteSummary(raw)` counts, for every glyph with ink that the PDF names, a vote
`{key: {char: n}}`, and lists the unnamed glyphs; a font's .notdef (glyph id 0, a box no character) casts none, nor is
it proposed from or for by the naming tool (N5 Applications 2023's scheme voted its box "≃", the tool named another
box from it: ). `courseVotes(course)` merges the summaries of the course's papers and
schemes (not its supplementary sheets) and of every `shared/font_sources/*.pdf` (papers of other subjects, voters
only), and caches them in `courses/<c>/pipeline/cache/votes.bin` under a stamp of `names.ts` and every voter's trace
key (counting reads every trace: about 14 s a course, 0.1 s from the cache).

### The names table

`buildNames(course)` gives the course's `NameTable` from its votes, `shared/glyph_keys.json` and the course's accepted
outline readings (`outlines.json`). Two lookups:

| Call | For | Order |
|---|---|---|
| `rename(key, place, text)` | a glyph the PDF names | by place; by hand (`keys`, only with ink: a hand name wins over the text layer); recased; the text layer's name |
| `lookup(key, place)` | a glyph it does not name | by place; no ink: a space; by hand (`keys`); by vote; frozen; else null (unresolved) |

- **By place**: `glyph_keys.json` `positions`, keyed by `placeKey()`: `<course>/<source>:<page>:<x>:<y>`, the glyph's
  origin (C floats) rounded to two places as Python rounds.
- **By vote**: the key's top character, if it has at least `AGREE` (0.8) of the key's votes (ties: the first counted).
- **Recased**: a single letter whose outline's votes agree on the other case takes it (Trebuchet capitals the file
  codes as small letters, H D&M 2016's "Oleksii").
- **Frozen**: names found by means outside the run (glyph names, installed fonts), kept as data, for glyphs the
  text layer cannot name.

`NameTable.digest` is a hash of the votes, the hand keys and the accepted outline readings: what every name came
from. It is part of the measures' stamp, so a change to any of them re-measures.

`shared/glyph_keys.json`:

```json
{"about": "…",
 "keys":      {"<16 hex digits: outline key>": {"c": "→", "note": "where it prints and why it needs a hand name"}},
 "frozen":    {"<16 hex digits>": {"c": "6", "note": "…"}},
 "positions": {"<course>/<source>:<page>:<x>:<y>": {"c": "ℕ", "note": "…"}}}
```

`keys` are named by hand and win over the text layer too (MathType codes its extra symbols as Symbol's, so the text
layer calls ℝ "ϒ"; Trebuchet 2010's middle dot, which AH Physics 2018 and 2020 leave unnamed). `positions` are for a
place where one key needs two names: one is left, N5 Physics 2023 MS's 𝑡 printed over a 𝑣 ( took out
the 43 that named what their keys or votes name, pinned a pattern place by place, or contradicted the print). The
index lists a position that names no glyph on its document as stale. Every entry's note says where the glyph prints and why. The run names glyphs from this file and the
votes alone. A name keeps the glyph's face where the face is the glyph's own and not its font's: Word's equation font
(Cambria Math, and the "Cambria" CID subsets of old AH Physics 2011-2014) holds its upright and its italic letters
under one font name with no italic flag, so its italic outlines are named as maths italics ("𝑞", "𝜃"; sixteen frozen
names corrected so) and its upright ones as their letters. The text layer names both alike, and every
letter it names in that font prints upright ("kJ", "absolute value", a unit's "A"): no rule reads a face from the
font's name.

### The naming tool

`node pipeline/tools/names.ts --course C [--frozen] [--sheet out.svg] [--write]` proposes characters for a course's
glyphs that nothing names, by shape. Its references are every course's named outlines (one a key, named by the hand
keys or the votes) and the project's own fonts (sqa-serif, sqa-font and sqa-code); never an installed copy of the
papers' fonts. A target's outline is drawn to a 24 × 24 bitmap and compared with each reference's: bottom and height
within `PLACE` (0.08 em), aspect ratios within 1.25, the best shared-ink-over-all-ink score at least `SHAPE_MIN`
(0.85) and `SHAPE_LEAD` (0.05) ahead of the next character. Characters drawn alike (P and Rho) are one shape, the
plainest taken; a capital and a small letter drawn alike are written as the pair ("Il"), which the case reading
settles. `--sheet` draws each proposal over its reference; `--write` adds the proposals to `keys` with the note
"proposed by the naming tool from <reference> (<score>): <where>", for review in git; `--frozen` hides the frozen
names and proposes them again, a check of the tool.

### Character classes

`core/chars.ts` gives the pipeline Python's character predicates (`isalpha`, `isdigit`, `isdecimal`, `isnumeric`,
`isspace`, `isupper`, `islower`, the general category's first letter, Cf, Default_Ignorable_Code_Point) from
`shared/chars.json`, ranges of code points frozen from CPython 3.14.7 (Unicode 16.0.0), loaded into a bit table for the
BMP and a range list above it. JavaScript's own classes differ ("²" and "①" are digits to Python; U+001C-U+001F and
U+0085 are spaces to Python, U+FEFF is not). `cls(cp)` gives the bits, `CLS` names them; `isAlpha()`, `isDigit()`,
`isAlnum()`, `isSpace()`, `isUpper()`, `isLower()` work on whole strings; `strip()` and `split()` use Python's
spaces. It also has the mathematical alphanumerics: `mathAlnum()` (a mathematical letter or digit as its plain
character, bold and italic: ℎ is an italic "h"), `mathBold()`, and
`isSelector()` (a variation selector, part of the character before it). The table is data: no generator is kept.

## Characters

`readGlyphs(doc, p, names, drawings)` (`pdf/read.ts`) describes each printed glyph of a page, in walk order, then runs
the readings.

A glyph prints when its op is fill or stroke text, its opacity (the call's alpha times its groups') is over `UNSEEN`, 0.02 (N5 Geography 2023 Q14's photograph and N5 Modern Studies 2023 Q14's headlines carry a copy of their words at 0.01: text in 46 courses is painted at 0, 0.01, or 0.95 and over), it is not inside a soft mask's definition
or a tile's cell, and either it is a space (U+0020) with no ink, or its ink reaches more than `INSIDE` (0.05 pt) into
its op's clip window on the page (`printsIn()`: N5 Engineering Science 2015 MS Q10's hidden "28", its text box's foot
0.003 pt into its ink, prints nothing; over every course three glyphs reach less than 0.011 pt in, the next a bullet's
0.072 pt), or, without ink, structured text kept a character at its origin (`VISIBLE`). Structured text's verdict
is not taken for a glyph with ink: it re-places a combining mark at the character before it (Word's v̄, Cambria Math's
CID-coded letters read as marks: old AH Physics 2011 MS Q9's d and minus signs) and drops some printed lines outright
(N5 D&M 2021 Q8's "high carbon steel", AH D&M 2022 Q1's "the reasons for selecting the method(s)"). Over every course
the two agree but for those 110 glyphs and one "=" whose ink lies outside its clip.

Its character:
1. the text layer's (`textName()`), renamed by the table (`rename()`); or, where the PDF names nothing, the table's
   (`lookup()`), else "�";
2. a tab ("\t" coded, or a space structured text calls a tab) is "\t";
3. a superior sign named by the table and not by the text layer ("⁻", "⁺") becomes the sign as a script: "−" or "+"
   at 0.67 of the size, its baseline 0.4 × size up, its box `[x0, y − 0.75·sz, x0 + 0.67·w, y + 0.2·sz]`, `py` where it
   printed;
4. a name of several letters joined by "_" (an Adobe ligature name, "t_i") is split into its letters, sharing the box
   in proportion to sqa-font's advances (`site/fonts/metrics.json` Regular `adv`, 500 units where missing).

Its geometry, as PyMuPDF's text trace computes it, in C floats:
- `m = trm × ctm`; `size = hypot(m[0], m[1])`; `dir = (m[0], m[1]) / size` (normalised in floats); `sy =
  |m[0]·m[3] − m[1]·m[2]| / size²` (1 unless the glyph is squashed or stretched; free of a slant's shear).
- A glyph the right way up whose upright leans forward along its advance by `SLANT` (0.1-0.6 per unit up,
  `(m[0]·m[2] + m[1]·m[3]) / −det`), in an upright face, is `slant`: MathType slants Symbol's Greek by its matrix, not
  by a face. A formula reads it italic (MathJax's italic π, θ, λ), and so does a text's run (`structure/runs.ts`): kept
  upright before, 347 text objects drew upright what printed slanted; set italic, the 17 courses printing
  such letters compare no worse.
- A glyph whose baseline is turned off the page's axes (its run and rise both past `TURNED`, 0.05 of its size: 3° or
  more) and leans off it either way by `SLANT[0]` is `sheared`, never `slant`: lettering drawn on a face in perspective,
  a box's "THIS WAY UP" (N5 Applications 2023 Q7), an isometric drawing's sizes (AH Engineering Science 2023-25), a
  burette's scale round its cylinder (Higher Chemistry 2025 Q25). The site turns text but never shears it, so furniture
  draws it as printed (`DRAWN_TEXT`). A face turned twice and seated level (`seated()`, AH Biology 2016 Q9's 2D) is not.
- The origin is `glyphOrigin()`; `adv = kind.adv × size` (0 for a ligature's later letter).
- With `asc` the font's share: `y0 = oy − asc·size`, `y1 = oy + (1 − asc)·size`, or the other way up when the glyph
  is flipped (`(m[3] > 0 and |dir.x| = 1)` or `(m[1] ≠ 0 and m[1] = −m[2])`). The box `[ox, y0, ox + adv, y1]` is
  turned about the origin by `dir` (`fz_transform_rect`'s algorithm).
- `ink` is the kind's ink box through `[m0 m1 m2 m3 ox oy]`, or the box when the glyph has no ink.
- `a0`, `a1` and `across`: where it starts and ends along its direction and its baseline across it (a level glyph:
  `x`, `x + box width`, `y`; a turned one by its advance).

Colour is the op's, with near-black settled to 0. Bold and italic are the font's; `slant` the matrix's. Every coordinate, size and direction
is rounded to 0.01 pt, halves to even (`core/geom.ts` `r2Even`), so a shared baseline is an equal y.

A face turned twice, each glyph and its line, prints upright (`seated`: a vertical-writing fallback's Latin, AdobeFanHeiti's
in AH Engineering Science 2016 Q5's signs and AH Biology 2016 Q9's `x²/2D`): on a line a quarter turn from the level, its
digits and brackets all taller than wide, as no text turned so has them. All of the face that is off the level on that page
goes on the level, by its ink, on the line the least-risen of its digits' ink stands on.

## The readings

After naming, the page's glyph records go through these readings, in this order (`CHAIN`, then `inked` and
`drawnCircled`, which needs the drawings). Each edits, drops or adds records; `px`/`py` keep where a moved glyph
printed. `READINGS` exposes each for the tests.

| Reading | Rule | Cause in the documents |
|---|---|---|
| `printedCircled` | A ① to ⑳ printed as a character is set as sqa-font's: beside text (a neighbour on its baseline within 0.3 em, gap −0.1 to 0.5 em) at that text's size and baseline, its printed extent kept; alone at size `width / CIRCLED_ADVANCE` (1.24), centred where its circle printed (`CIRCLED_CENTRE` 0.35 em over the baseline). | Circled numbers printed as characters of a font of their own |
| `ligatures` | A zero-width "f", "i" or "l" at the start of an "f" of the same op and baseline moves to that glyph's end. | Ligatures: the later letters MuPDF reports with no width at the ligature's start |
| `loneExtenders` | A "⏐" with no other vertical piece (⏐↑↓⇑⇓) within 1.5 pt across and 1.2 em along is "\|", moved onto the baseline of text of at least 0.8 its size within 0.3 em in height and 0.5 em beside it. | An arrow's extender piece printed alone, as a bar |
| `symbolDots` | A Symbol font's "×" (0xD7) whose pen advance to the next glyph on its line falls more than `SHORTER` (0.1 em) short of its drawn glyph's own is Symbol's "⋅" (dotmath, coded alike): its advance `DOTMATH` (0.25 em), no ink. A × printed so advances at least as far as its glyph. | A Symbol font not embedded and written as Latin, its dot read and drawn as × (AH Physics 2014 and 2015 schemes' "1·7") |
| `minus` | An en dash in a level row, between two glyphs of one size on its baseline, at least 1.3 times their size, is "−" at their size (an en dash at their size between digits), its box their height. | A minus printed as an en dash at a larger size |
| `harpoons` | "⇀" over "↽" (0 < Δy < 0.6 em, overlapping) with the "⎯" pieces on their rows are one "⇌" across them, in the font, size and baseline of the nearest text on its line (within 0.5 em). | An equilibrium arrow built of harpoon and extender pieces |
| `settleCase` | A name of two letters drawn alike ("Il", from the naming tool) takes the small one beside a small letter (baseline within 0.5 pt, ends within 0.5 em), else the capital. | A capital and a small letter drawn alike (one outline, two names) |
| `unflip` | A level glyph with ink whose box runs further below its baseline than above it is set upright where its ink prints: `y = ink.top + ink.bottom − y`. | Glyphs set upside down (Higher Physics' battery signs) |
| `shafts` | A "¾" beside an arrow (→←↔⟶⟵) or a "⎯" of the same font (baseline within 0.5 pt, within 0.3 em) is "⎯", repeated until nothing changes. | An arrow's shaft coded 0xBE, Symbol's extender and Latin-1's ¾ |
| `halos` | A white glyph (exactly 0xFFFFFF) within 0.5 em along and 0.3 em across of the same letter (case-blind) at a size within 0.5 pt, in another colour, is dropped. | Text set over a white copy of itself for contrast |
| `undouble` | The same character printed again within `DOUBLE` (0.6 pt) of its origin at a size within `OVERPRINT` (15%) is one glyph; at the same size (within 0.01 pt) it becomes bold. Its `last` is the last copy's paint number. Spaces are never twins. | Fake bold (one glyph printed twice a hair apart), a glyph printed again at another size |
| `inked` | A level glyph (not a barcode, not a space) whose ink is at least `INKED` (4/3) of its box's height takes its box's height from its ink. | MathType's stretched brackets, Word's tall brackets under plain codes |
| `drawnCircled` | One or two upright black digits centred in a ring drawing are one ① to ⑳, and one capital so one Ⓐ to Ⓩ (old AH Chemistry's "step Ⓐ": carried with its line when it is set again), placed as sqa-font's, `ring` the drawing. The ring: a shape 0.75-1.34 times as wide as tall, its larger side `CIRCLED_SIZE` 0.9-1.75 em of the digits, not dashed, with 4+ curves stroked (no fill or a white one) or 8+ curves filled; the digits centred within 0.2 em, their baseline 0.2-0.6 em under its centre; nothing else printed inside. | Circled numbers drawn as a circle and digits |

Halos come before fake bolds: a white copy a hair off its letter is its halo (AH Computing Science 2023 Q4's "Size"),
not a white bold.

After the readings, a **stroke copy**: a stroke-only shape (not dashed) in a glyph's colour whose box is that one
glyph's ink within `STROKED` (0.02 em) each side traces the glyph (Word's fake bold set apart as line art: old Higher
Chemistry 2014 Q3's "Aim" and "Procedure"). It is the glyph's drawing (`parts`): claimed with it, never a figure's;
and the glyph is bold.

## Drawings, paint-outs and pictures

`pageDrawings(raw, p)` (`pdf/paths.ts`) makes the page's drawings from its fill and stroke path ops, in paint order.

1. **Items**, as PyMuPDF's line-art device makes them: each command through the op's ctm in C floats; a move starts a
   subpath; a line is an item `l`; a curve an item `c`; three lines closed on their start that are axis-aligned are one
   rectangle `re`; four lines of a stroke closing on their start are one quad `qu`; a close adds the closing line where
   the path is not back at its start. A path with no lines or curves is no drawing.
2. **The fill-and-stroke merge.** A stroke whose items equal (kinds, orientation, coordinates) those of the fill
   appended just before it joins it, the fill gaining the stroke's colour, width, dash and cap. "Just before" is the
   last path, clip or group begun: text between them does not break a merge, a clip or a group does. Rectangles are
   compared as made, before they are normalised.
3. **Splitting.** A path's subpaths (split at each `re` or `qu`, and where an item does not start within 0.01 pt of
   the last end) whose boxes come within `SPLIT` (10 pt) of each other are one drawing (union-find over pairs); a path
   of one subpath or more than `SPLIT_MAX` (400) is one drawing (hatching, a grid).
4. **Shown.** A drawing prints when some of it lies in the clip window in force: its box (grown 0.5 pt) meets the
   window, and it lies inside it, or a piece of its outline meets the window (0.5 pt slack; lines, curves in straight
   steps of `STEP`, 1 pt, at most, rectangles' and quads' sides: `outline()`), or, filled, its inside holds the
   window's middle by its fill rule (a lens's layers drawn whole and clipped to their figure, every end of theirs
   outside it: old AH Physics 2007 Q10). A window of no width shows a stroke lying along it (grid lines clipped to a
   line). A rectangle keeps its way round as drawn (`turn`, ±1; its corners are normalised): a frame's two rectangles
   drawn opposite ways leave the inner one a hole. A shown drawing's box is its box cut to the window; one that stops
   short of the window, within the 0.5 pt, is cut to that margin (never kept whole: a shading's stripe 0.1 pt short of
   its window kept its 210 pt box, running up over the question before, N5 Biology 2024 Q8).
   The kept box is box ∩ window, a line's (no width or height) and a shape's only touching the window's edge too.
5. **Paint-outs.** A fill of exactly white (0xFFFFFF) without a stroke is a paint-out, not a drawing; it is a `cover`
   when it is all rectangles, painted at call and group alpha 1, and its clip shows some of it. Furniture uses covers to
   hide what they paint over.
6. **Kind.** `H` or `V` when every item is a line straight within `STRAIGHT` (0.6 pt) or a rectangle thinner than
   `RULE` (2.5 pt) and the box is thinner than `RULE` across, by the box's longer side; otherwise `SHAPE` (curves and
   quads are shapes, and so are straight lines whose box is not thin, filled or stroked: N5 CS 2014 Q15's page panel,
   430 by 480 pt, was an upright through its middle that cut the text over it; a circuit drawn as one polyline stays a
   figure's shape, where its wires taken as rules would make a table of it).
7. **Style.** `fill`, `stroke` (0xRRGGBB, near-black 0, −1 none), `width` (the stroke's line width × √|det ctm|, 0 for
   a fill), `dash` (stroked and dashed), `cap` (a fill's band ends butt; a stroke's from its line cap: butt, round,
   square, triangle as butt).

Ops inside a soft mask's definition or a tile's cell are never drawings (they still count as "just before" for the
merge). Boxes and item coordinates are rounded to 0.01 pt. `PathItems` holds the items CSR-style (`start`, `kind`,
`xy` 8 a item, `cmd` the raw command that completed it): a drawing's subpaths need not be adjacent in its path, so
replay names commands, not a range. `op` is the raw op and `op2` a merged stroke's.

`lineCap(ds, d, width)` gives a line's ends as the format writes them: none (the site's square ends, joining a rule's
corners) for a line thinner than `CAP_MIN` (1 pt) or with square caps, else "butt" or "round". `asLine()` gives a rule
as a line shape: width (the stroke's, else the rule's thickness, at least 0.25 pt), colour (the stroke's, else the
fill's), dash and ends.

`pagePictures(raw, p)` gives one row a picture that prints: an image, image mask, shading or tile outside masks and
tiles whose box meets its clip window. `box` is box ∩ window, `full` the whole box (a shading's unbounded box, past
10⁷ pt, is what shows), `mask` 1 for a soft-masked image, `px` its pixel size.

## Outline characters and characters printed as bitmaps

Some formulas print their characters as filled paths (MathType set as outlines, AH Mathematics 2018-2019) or as
bitmaps (MathType's preview pictures in AH Mathematics' schemes, 2016-2026: whole answers, "●²", ℕ, ℤ, "…").
`pdf/outlines.ts` reads them by shape and `pdf/outlinereads.ts` lists the readings for review; only readings accepted
on the review page's Outlines tab change the page model.

**Shapes.** A shape is its ink drawn at `PX` (64) px an em, cropped and reduced to `SHAPE` × `SHAPE` (24 × 24), with
its aspect ratio, bottom and height in em. Two shapes' `overlap()` is the share of both shapes' ink the other explains
within a cell; their aspect ratios must be within `ASPECT` (1.25).

**References** (`projectReferences()`, once a process): the document's own printed glyphs (`docReferences()`: each
distinct outline with the character the page names it), the installed Times New Roman (regular, italic, bold, bold
italic), Symbol and MT Extra ([checked at start-up](#installed-fonts-the-run-checks)), and sqa-serif and sqa-font,
regular and italic.

**Outline clusters** (`outlineClusters(pg)`): filled, unstroked shapes no larger than 1.4 em either way, with 3 or more
items, not all rectangles (`glyphlike`), grouped where within half an em of each other: three or more shapes, with a
curve among them, `DETAIL` (10) items a shape on average, at most 60; a short filled bar (a minus) in or beside joins.
Fewer shapes are a cluster when they are a drawn stacked fraction (`stacked`): a horizontal rule `FRACTION` (0.3 to
1.2 em) long across them, they within its width (0.1 em either side), some of their contours wholly over it and some
wholly under (a numerator and denominator drawn as one outline: old AH Chemistry 2015's ½ and 1½ coefficients, 11 in
all, none elsewhere). The rule stays a drawing, the bar the formula reader reads the two digits with, as it does a
fraction printed in glyphs (`\frac{1}{2}`).
The em and baseline are those of the nearest text on its line (within 1.5 em); with none, the em makes the cluster a
cap height of 0.7 em. `readCluster()` splits each drawing's contours into characters (contours overlapping across by
more than 0.6 of the narrower and within `JOIN`, 0.2 em, of each other in height, dots 2.5 times that: an "i"'s dot, a
colon) and matches each: at least `SHAPE_MIN` (0.85), `SHAPE_LEAD` (0.05) ahead of another character,
bottom and height within `PLACE` (0.08 em) of the reference's (or a script's size anywhere, a fraction's letter full
size off the line); shapes alike within a cell (8 and B) settled cell for cell (`EXACT_LEAD` 0.05); a Greek match that
is one shape with a Latin one is the Latin.

**Pictures** (`smallPictures()`, `readPicture()`): pictures at most 3 em tall and 16 em wide of the page's text size,
none within `TILE` (0.5 pt) of another (a picture cut in strips, a dashed line drawn a dash a picture), are replayed
alone through their clips and masks at `PICTURE_PX` (128) px an em; ink is what is darker than mid grey, its
8-connected blobs (specks under `SPECK`, 6 px, left out). A blob taller than 1.5 em, or wider and no bar, makes the
picture no characters. Blobs are joined into characters; thin bars only with each other (=, ≡); a bar with ink over and
under it, or longer than 0.65 em, is a rule `RULE` ("─": its formula's fraction bar, not a character); a bar with a dot
centred over and under is ÷; else it joins the one shape over or under it about as wide (≤, ≥, ±). Three round solid
dots in a row, alike and evenly apart, are "…". A picture of marks alone is read first (`pictureMarks()`, `MARK`), each
blob by its shape and what it stands on, no reference asked: an arrow "→" (0.8-2 em wide, 0.2 em tall at most, a level
shaft and a head at its right end twice as thick: every one of the 347 in Higher and N5 Mathematics' schemes, read as a
fraction's bar before) over two or three letters of a line; a ring "°" (0.3 em at most, no ink at its middle) against a
letter or digit's top right; a dot "˙" (0.16 em at most, solid) over a letter or digit, a recurring decimal's. One blob
that is none leaves the whole picture as it is, since a picture read goes from the page with all its ink: a tick box, a
bullet, a vertical ⋮ stay pictures. A picture whose ink is a speck (under 0.5 em wide and 0.3 em tall) is otherwise
no characters, unless it stands between two digits of its line on one baseline, each within `POINT_GAP` (0.5 em): a
decimal point printed as a picture (old AH Chemistry 2011's scheme, 12 points), "·" with its foot `RAISED` (0.15 em) over the
baseline, else ".". A bitmap is often scaled past the text beside it, so its em and
baseline are fitted (`fitScale()`, `FIT`: shapes alike their references by 0.9 or more propose a scale between 0.6
and 2.5 times the text size; the best beats the line's by 0.2 a shape). A picture is listed when half its shapes or
more are read (`PICTURE_READ`) and it is not a bar alone or a lone shape with no text on its line. Marks are sure as
read (`readSurely()`), and an ellipsis needs text near it on any side, not on its line: a fraction's numerator (`…/14`), an
integral's limit, its size the nearest text's (three dots say none). An ellipsis, and an arrow or a dot read alone, stands on its own
ink, its baseline its foot: nothing beside it to place it by; a → in a formula's picture keeps its line's. An arrow or a dot takes
no side bearing (`NO_BEARING`): its box would part a formula from the word before it.

**For review.** `documentOutlines(doc)` keeps each document's clusters and readings in
`courses/<c>/pipeline/cache/outlines/<source>.json`, under a stamp of the document stamp and `outlinereads.ts`'s code. The
review server shows them; what the maintainer accepts (with the characters given, one a shape, or two where a shape is
two printed touching: "ln", "99") is written to `courses/<c>/outlines.json` (`writeAccepted()`): `{source:
{"<page>:<x0>,<y0>,<x1>,<y1>": {em, baseline, picture?, chars: [{c, family, box, drawings, size, base}], when?,
auto?}}}`. A character kept as read keeps its reading's size and baseline; one typed over its reading (`accept()`) is
placed as a read one is, by its references' ink at its shape (`references(doc)`: the document's own glyphs first, in
the face it is set in; two typed, their inks together), so a typed script or numerator keeps its place (a sign too
thin to say its size, under `THIN_SIGN`, 0.3 em, takes its neighbour's), and a
picture's are settled as a read picture's are (near the cluster's size, its; a sign or stop by its nearest letter or
digit). An acceptance no longer on the shapes read at its place (the reader changed under it) is listed again to
judge. `node pipeline/tools/acceptreadings.ts COURSE…`
accepts unreviewed the clusters read surely (`readSurely()`), pictures and outline characters (marked `auto`), but any
cluster the maintainer has accepted or rejected (`review.json` `outlines`); an auto acceptance follows its reading when
run again, and goes when it is no longer read surely. Read surely: whole, each character at a score of 0.9 or more (the
reader takes 0.85), no lone letter or circle (`LONE_SHAPE`: most often a diagram's, a ball read O or Q, a map key's faded bars read m; a person may accept one), no run of dashes (`V⎓`), no hyphen between digits (a point
printed as a bar, "2-4", or a minus typed as one), and printed text beside it on its line (its baseline within 0.3 of
its size of the cluster's height, the cluster within 1.5 of it, the two sizes within twice each other). A cluster off
any line of text is a figure's: the figure draws it as printed whatever it reads as (AH Physics 2014's spring coils read
"••", N5 Chemistry 2015's CH₃ in its structures, a graph's scale), so reading it gains nothing, and the rest wait on
the Outlines tab.

**In the page model.** `loadDoc()` adds each accepted cluster's characters after the page's own glyphs
(`withOutlines()`), but a cluster no longer at its place (`atPlace()`: a character's box outside its picture's, or its
drawings', by `AT_PLACE`, 1.5 pt: a reading change that adds or drops an earlier drawing or picture moves the items
its indices name), in the face `outlineFamily()` gives (a letter MathType's italic unless read upright, a digit
upright, a sign Symbol's, ℝℤℚℕℂ MT Extra's, a character read in sqa-font the house face; two typed by their letter or
digit): each glyph is on its
drawings (`outline`, and `parts` for several) or on its picture (`pics`), its box one em tall on its baseline and as
wide as its ink plus a `BEARING` (0.05 em) either side, as a font's. Accepted rules are the page's `rulesRead`, a bar
for the formula whose glyphs came from that picture.

## The page and document model

`loadDoc(course, source, names)` (`pdf/page.ts`) loads the raw trace and builds the document model. A page is read on
first use and kept with its document; nothing of it is cached on disk.

`DocModel`: `course`, `source`, `hash`, `pages`, `fonts` (`FontInfo[]`: the document's font rows, then the outline
characters' faces), `dirs` (2 numbers a distinct glyph direction, rounded to 0.01; 0 is (1, 0)), `page(i)`, `raw`.

`PageModel`: `doc`, `index`, `w`, `h` (rounded to 0.01), `glyphs`, `drawings`, `pictures`, `paintOuts`, `rulesRead`,
and four lazy views built once on first use: `rows()`, `lines()` ([text/rows.ts](#rows-and-words)), `rules()`
([rule lines](#rule-lines)) and `objects()` ([equation objects](#equation-objects)).

`Glyphs`, one row a glyph after the readings:

| Field | What |
|---|---|
| `c` | the character(s): encodings mapped, named; "\t" a tab |
| `font` | index into `DocModel.fonts` |
| `size`, `sy` | the matrix's horizontal scale (pt) and its vertical one over it |
| `bold`, `italic` | the font's, or bold from a fake bold |
| `color` | 0xRRGGBB, near-black 0 |
| `dir` | index into `DocModel.dirs` |
| `x`, `y` | origin |
| `box` | the nominal box: origin to advance along its direction, one em tall (asc above the baseline) |
| `ink` | the ink box (the box for a glyph without ink) |
| `a0`, `a1`, `across` | start and end along its direction, its baseline across |
| `seq`, `last` | paint number; the paint number of its last copy (what is painted over it is judged against the copy that shows) |
| `raw`, `op` | its raw glyph row (−1: made by a reading or an outline reading) and raw op |
| `ring`, `outline` | a circled number's ring drawing; an outline character's drawing (−1 none) |
| `parts`, `pics` | an outline character's drawings where more than one, and a glyph's stroke copies; a picture character's picture |
| `px`, `py` | where it printed when a reading moved it (NaN otherwise) |
| `cls` | `core/chars.ts` class bits of its first character |

`Drawings`, `PaintOuts` and `Pictures` are as [above](#drawings-paint-outs-and-pictures). In a run, a worker keeps its
documents in an LRU of about 400 MB (three times their raw arrays) with their measures and open PDFs
([run_and_tools.md](run_and_tools.md)).

## Equation objects

Word paints a MathType or equation object under a transform of its own and a clip, whatever faces its glyphs are in:
Higher Mathematics 2024's scheme holds 694 Form XObjects, one drawn under `[1.071 0 0 -1.071 78.91 199.01]`. So the raw ops
say which glyphs were set together, which positions cannot. About 46% of all formulas sit in one (none in an InDesign
paper, whose objects show otherwise, and where this is not used: [the audit's review](../../)).

`equationObjects(pg, raw)` (`pdf/objects.ts`, `page.objects()`) gives each glyph its object, −1 for none, or an empty array
for a page with none. A page's own transform is the commonest of those that scale nothing (`UNIT`, 0.001: a page's content
can be offset, old Higher 2008's schemes). Glyphs under any other, in one clip window, are one object. An object with more
than `WORDS_SHARE` (half) of its printed glyphs in words of `WORD_LETTERS` (4) letters or more is a block of words, no
object: old Higher 2007's schemes set whole paragraphs under 0.03 scales, a transform of the layout's. Only the formula
reader reads them ([4_formulas.md](4_formulas.md#which-glyphs-are-maths-kindsof)). An object's glyphs are not all maths:
Word's objects hold marks, units and words too.

## Replay

`replay(doc, page, sel, target, ctm?, hooks?)` and `replayMany(doc, page, jobs, ctm?)` (`pdf/replay.ts`) run a page
again directly through a filter device and send chosen ops on to other devices: figure files, the outline
pictures, the comparison's planes. `openDoc(pdf, raw)` opens the PDF, its pages loaded on demand.

- **Selection**: per op 0 skip, 1 whole, 2 partial; a partial text op's glyph rows (`glyphs`) and a partial path op's
  commands (`cmds`). A partial text op is rebuilt with only its chosen glyphs; a partial path with only its chosen
  commands, a chosen command after one left out starting with a move to where that one ended.
- **Moved points** (`hooks.points`, [x0, y0, x1, y1] in page coordinates): a path a job is sent is rebuilt with each
  point drawn within `MOVED_TOL` (0.02 pt) of an old place drawn at its new one (a re-set structure's bond ends,
  [5_assembly.md](5_assembly.md#labels-at-their-strokes)).
- **Moved ops** (`hooks.shift`, op -> [dx, dy] in page pt): an op drawn with its matrix moved by that much in device
  space, a clip too (a hand move, [5_assembly.md](5_assembly.md#moves)).
- **Always forwarded**: clips, groups, masks and layers, so every target's state stays balanced (MuPDF's SVG
  writer opens a clip or group only around what is drawn in it); and a soft mask's definition whole to every target,
  since it paints the mask and no selection holds it (without it a masked gradient draws as nothing: N5 GC 2023 Q2).
- **Tiles**: a tile goes on to a target whose selection holds it, with id 0 (the filter returns 0, so its cell is
  always sent and the op numbering stays the trace's); to any other it is left out whole, cell and fill, nested tiles
  with it. Forwarded always, a page's tiles went into each of its figures as fills of empty patterns, 36 files
  referring to tiles they lack (old Higher Biology 2007's graphs, old AH Chemistry 2007's diagrams).
- **Hooks**: `image(img, m)` replaces an image as it is forwarded (null: the image itself); `textColour` forwards text
  in one colour.
- **Several targets in one pass**: `replayMany` gives each op to every job whose selection holds it. A target that is a
  draw device carries its own transform, so crops of one page at different places take one run (`render/layers.ts`
  `framesPlanes`: a side's formula inks).
- **The guard**: each op's kind is checked against the raw op table, and the count at the end; a difference throws
  `PipelineError(REPLAY_DRIFT)`: the raw trace is stale.

## The spatial index

`core/spatial.ts` is what every stage looks things up by place with, instead of scanning a page:

| Structure | What |
|---|---|
| `new Grid(boxes, cell = 16, bigCells = 8)` | uniform 16 pt cells; an item spanning more than 8 cells either way (a page-sized picture) goes to a list checked linearly. `query(box, pad)` gives the ids whose boxes meet box ± pad, ascending (callers rely on page order); `visit()` the same unordered, without allocating. |
| `new SortedIndex(keys)` | ids by one key; `range(lo, hi)` by key, then id |
| `new UnionFind(n)` | `find`, `union`, `groups()` |
| `grow(seeds, neighbours)` | every id reachable from the seeds, ascending |
| `orderBy(ids, key, step)` | ids ordered by key, ties in place: a counting sort for keys on a grid (a page's coordinates are on 0.01 pt), exactly a comparator sort's order |

## Rows and words

`buildRows(page)` (`text/rows.ts`) builds a page's rows once, over all its glyphs:
1. glyphs grouped by direction (a turned axis title is a row of its own), in the order the page first shows each;
2. each group sorted by (`across`, `a0`, id); a new row starts where `across` moves more than `BASELINE` (0.5 pt) from
   the row's first glyph's; a level prime (′″‴) is left out of this, a row of its own for step 4: set a little over its
   letter it is no row's base, and it could stand nearer another row than its own (2016 Higher scheme Q9's f′, 0.23 pt
   from the "e.g." beside it, 0.64 pt from its f);
3. each row sorted along; a space that starts in, and has its centre `ON_LETTER` (0.5 pt) inside, a run of the row's
   letters (non-space glyphs touching within 0.3 pt) is dropped (`row` −1; trace `rows.on-letters`): one starting before
   the run stands between letters, InDesign's fixed space moved back over the next letter (`O – H`);
   (each row's stretches, `STRETCH` 3 em apart, are taken apart for the stray rule, which a row running on from another
   column's baseline would hide: a modulus's bars 0.36 pt off their line, the closing one at its end);
4. each prime joins the level row it stands against: of those from `BASELINE` under it to `PRIME_RISE` (0.15 em) over,
   starting inside their extent (+1 pt), the one whose glyph ends nearest before it (`rows.primes`: MathType sets a prime
   a little above its letter); none, the row on its baseline, so one opening a row stays in it;
5. a row of `STRAY` (3) digits or signs or fewer (`STRAYS`), close between two glyphs of another level row (`FLANK`, 0.6 em
   either side), as large as they are (`FULL_SIZE`, 0.85), within `PRIME_RISE` of its baseline, joins it (`rows.strays`): a
   Word equation's "+" or a digit printed off its line; never a word, a tick or a script;
6. rows ordered by (top, left);
7. words: a word ends at a space, or where the next glyph starts more than `WORD_GAP` (0.2 em of its size) past the end
   of the previous one's box (`wordGap()`).

`Rows`: `order` (glyph ids, row after row), `start`, `row` (per glyph), `dir`, `base` (the first glyph's across: the row
was cut against it), `top`, `left`, `word` (per glyph, −1 for spaces), `wordStart`. `wordsOf(page, ids)` and
`textOf(page, ids)` split and spell any run of a page's glyphs the same way.

Regions read the page's rows and lines through a glyph mask, `regionText(page, mask)` (each row or line's glyphs in the
region, empty ones dropped): a line straddling two regions appears in both with its own glyphs, and its scripts keep
the levels the whole page gave them.

## Lines and scripts

`buildLines(page)` turns rows into lines with their scripts attached:

1. **Segments**: each row split where a glyph starts more than `APART` (3 em) past the segment's end, then where a
   larger letter, digit or step's bullet, larger than the two either side of it, standing between two script glyphs is another base (`lines.between-bases`).
2. **Normalisations**, which write only the line's own `y` and `c` overrides (the page model stays as read):

   | Pass | Rule | Trace |
   |---|---|---|
   | Raised points | A segment of only "." standing `RAISED` (0.15-0.4 em) above another segment's baseline, with digits against it either side (within 0.2 em), joins that segment as "·" on its baseline. | `lines.raised-point` |
   | Loose brackets | A segment of only brackets, each within `BRACKET_DRIFT` (0.25 em) of another segment's baseline and within `NEAR` (0.6 em) of one of its glyphs, joins it on its baseline; a segment of one glyph only if they hold it ((x²)^{10−r}, its x 0.7 pt under its brackets). | `lines.loose-bracket` |
   | Loose operators | A big operator (∫∑∏∮) on a baseline of its own, at least `BIG` (1.2) times the segment's size, `DROP` (−0.1 to 0.45 em) under the nearest segment's baseline beside a glyph of it (within `NEAR`), joins that segment. | `lines.loose-operator` |

   Before them, a point between two digits of another segment as large as it, its baseline `RUN_OFF` (0.1 em) off at most, runs through it with the few glyphs after it (`runsOn`: Word's "−0·2t", its "·t" in Cambria Math 0.6 pt over its digits), as do a few glyphs with a sign, an arrow or a bond that fit a gap in it, reaching at most `FITS` (0.05 em) into either side (Symbol's "=" a point under a diagram's y = x³, Word's x ≥ 0 in a sentence, a food chain's ➝). No other run does: two objects overprinted ("10·0" and "10.0"), a stray stop in a word and a row of spaces each keep their own.

3. **The script relation.** For each segment, candidate bases are found through a `SortedIndex` of baselines (no
   pair loop). A segment of spaces alone is never a script, and a segment reaches along as far as its printed glyphs,
   not its spaces (Word sets the spaces after a superscript at its size, running on into the next column: N5
   Chemistry 2017 MS Q11's "OH⁻" padding set between the letters of "7, the" beside it). A base must share its direction and ink (a segment's ink is black if any of it is: an examiner's red wavy line under a formula is no script of it) and have a letter or digit, or be a bullet (a scheme's "•¹"); the script must be smaller
   (`SCRIPT_SIZE`: its size at most 0.88 of the base's, and of the base's nearest glyph); its rise must be `SUP`
   (0.12-0.8 base sizes up: a superscript, +1) or `SUB` (0.04-0.55 down: a subscript, −1); it must overlap the base
   along within `NEAR` (0.6 em) and touch one of its glyphs. What it follows goes first: a base whose letter, digit, closing bracket or bullet ends where the segment starts (`STARTS`, 0.15 em back to 0.25 on) beats one it only stands before, however near in height (AH 2023 scheme Q7's e⁵ˣ, no script of the comma after it on the text's baseline). Among the rest the nearest in height wins; within `TIE` (0.1 em) the one
   whose glyph is nearer along. **A script set as large as its base** (`asLarge`) has no size to go by, and is known by where it stands: at most `PRESCRIPT` (3) letters, digits or signs, no larger than `AS_LARGE` (1.15) of that glyph, starting at its end, `RISE_LARGE` (0.2 em) or more off its baseline and no further than `SUP`'s top or `DROP_LARGE` (0.7 em) under it; or one letter ending at another, a nuclide's (MathType's objects scaled, Word's typed powers: (600 − 210)ᵏ, θ_c, 10⁵, e^{5x²}, ʸ₈₃Bi). Not where the two and a third segment, as large, each a few letters or digits and no sign, make a staircase (`staircase`): the third starting within `NEAR` of the pair's end or ending within it of its start, stepped on the same way `RISE_LARGE` or more and no more than `STEP_LIKE` (2) times the pair's step (a fraction's other part stands further off): a script's text goes back to its base's level or ends, labels placed one by one round a curve do not (Higher Biology 2020 Q5's codon wheel, its ring's letters each on a baseline of its own). A bullet takes a number, no subscript. A segment of `WORDS` (3) words or more, a lone sign no word (a typed "n + 1" is a script), or one of words alone, a word of three letters and no digit or sign, at `WORD_SIZE` (0.75) of the base's size or more, beside it and within `LEVEL` (0.2 base sizes) of its baseline, joins the base's line at level 0
   (`lines.script`): text beside a formula set larger ("Accept", 11 pt, by a 13 pt formula, its baseline half a point off; further off, a fraction's numerator or a matrix's row, a script of its line). An examiner's tick takes no script, a run of more than `PRESCRIPT` (3) glyphs at `RUN_SIZE` (0.7) of the base's size or more, within `LEVEL` of a base with a letter in it, wholly before it, is no prescript, and a closing bracket or stop alone is no script. Under `WORDED` (0.55) of the base's size, below MathType's
   58 % script size, it is no such text but a caption beside big lettering (a CS mock-up's "C", a keyboard's
   legends) and stays a line of its own. A word of fewer than `WORDS` at `WORD_TEXT` (0.85) of the base's size or more, or as
   large and under what it follows, is no script (a list's number before the word, "2.", counted with it: N5 Mathematics 2022
   scheme Q12's "2. Accept" by a fraction's denominator): a line of text by a fraction's numerator (Mechanics 2025 scheme Q6's "find … and",
   0.55 em under a larger dy, took its line's baseline to the numerators, and the formulas on it 7.3 pt with it); a word in a
   fraction's part stands at 0.77 at most.
4. **Chains**: levels summed along each chain to its root; each root is a line. Glyphs sorted along within a line;
   lines ordered by the top of their level-0 glyphs, then left.

`Lines`: `order`, `start`, `line` (per glyph), `lv` (script level), `y` (as the line reads it), `c` (characters a
normalisation changed), `baseline` (median across of the level-0 glyphs). A segment's size is the median size of its
non-space glyphs.

## Chunks

`chunks(page, ids, ctx, ph?)` (`text/chunks.ts`) cuts one line (its ids in order) into chunks: runs of text set as one
piece, which the structure stage turns into text runs ([3_structure.md](3_structure.md)). A formula already read
stands in the line as a placeholder (id −1 − its index in `ph`, character U+FFFC), read as one wide character.

`ChunkCtx`: `widest` and `space` (the document's widest and body word spaces, em), `vrules` (vertical rules),
`crossings` (the region's drawn lines as segments), `ends` (where the region's strokes no structure step has taken yet
end, and the way each runs from there: a figure's, to come; `strokeEnds()`, each open subpath's start and finish, a
curve's along its tangent, no joint between its pieces and none on a closed path such as a terminal's circle; a bar's
corners along its length), `starts` (in a
multiple-choice piece, where its lines start), `options` (the course's option letters), `fonts`.

A gap is measured from one printed glyph's end to the next's start, so a space followed by a tab's jump is one gap.
The cuts, in order (each traced as `chunks.<name>`):

| Cut | Rule |
|---|---|
| `gap` | a gap wider than `widest` em. A justified line widens `widest` for itself: three or more spaces alike within `UNIFORM` (0.06 em) and at most `UNIFORM_MAX` (1 em) widen it to their largest + `MISSING` (0.2 em); so does a prose line (`isProse`: 12+ printed glyphs, 60% letters) whose spaces are 60% within `UNIFORM` of their median, the largest at most min(2 × median + `UNIFORM`, `PROSE_MAX` 2.5 em). Between two code-face glyphs, a gap no wider than the space glyphs printed in it (+ `CODE_SLACK`, 0.1 em) is no cut: a monospaced space is 0.6 em, wider than any body face's word space (Higher CS 2019 MS Q12's code line was nine texts) |
| `tab` | a printed tab after the chunk's last glyph, however short its jump |
| `operator` | no cut: a binary operator (`BINARY`) binds a gap up to 1 em after it ("… + energy") |
| `label` | after a label (`LABEL`: a bullet, I-IV, "(a)", "(iv)", "1."), a jump `TAB` (0.15-4 em) past the body's word space |
| `option`, `option-start` | an option letter followed by a jump past the line's median space + `OPTION_JUMP` (0.2 em); in a multiple-choice piece, one with no space glyph where the line's words have theirs, one landing where an option's next line starts, or one opening its line and landing where another option's value starts after its letter (a tab stop the options share: an equation's gaps all as wide as its tab read as one justified line, AH Chemistry 2017 Q28, Higher Biology 2019 Q2; never an article opening a justified line of the stem, old AH Chemistry 2011 Q40's "A possible …") |
| `rule` | a vertical rule whose middle stands between the two glyphs (0.3 pt either way), crossing the line's lower half em, where there is room for it: a gap of `CROSS_GAP` (0.1 em) or more, a word space, or its stroke (its box widened by its line width, `uprightBox`: a line drawn as a path has a box with no width) standing clear between the glyphs within `CLEAR` (0.05 pt). Cells set flush to their rule are two, 0.05-0.07 em apart (AH History 2016's scheme, a space between; Higher Administration 2015's header, its lines holding no spaces); a rule through a word's letters set tight is no cut, traced as `chunks.ruleTight` (a rule cut 64 words in 30 questions, old AH Biology 2012's "exe|rcise", ; and beside formulas and between digits, N5 Mathematics' "\|d\|,", N5 Economics 2025 Q2's "7.2") |
| `raised` | a glyph `RAISED` (0.3 em) off the last one's baseline at the same script level (a key's digit in its corner) |
| `crossing` | a drawn line crossing from `CROSS_TOP` (0.65 em) over the baseline to the baseline between them, in a gap of `CROSS_GAP` (0.1 em) or more (a box's side, a cell's border, a placeholder's diagonal, a structural formula's bond) |
| `bonded` | a gap wider than the body's word space by `SPACED` (0.04 em: atoms printed apart to stand over their bonds, 0.31 em and wider where the old papers' space is 0.261; a label's words a word space apart, "200 µF", "foil A", "Period of" at 0.13-0.26 em, stay one) between two words a stroke each ends at (`endsAt`: its end within `END_REACH`, 0.45 em, of the word's glyph boxes (99% of Higher Chemistry's re-set atoms' bonds stop within it, 94% within 0.25 em), and the stroke running away from it, 2 × `END_REACH` along it at least `END_REACH` further off: an arrow under "(step 1)" or a circle round a letter runs along them; a word: its glyphs back to a space or a gap of `CROSS_GAP`), each end the nearer word's (one leader's end under the gap of "moveable piston" is not two), none of a pattern's (`unpatternedEnds`: `PATTERN`, 3, strokes or more, path items of one drawing or several, ending in a chain, each within an em of the next, running the same way, judged across both words: a hatch or a row of ticks under "Spider plant" or "25 °C", a grid drawn as three paths over "Carbohydrate"; a double bond's two lines are no pattern, a bar's corners one stroke), and the two not one drawing's running the same way (a graticule's two lines under "1 div"); never in a line of words (its letters mostly small: a paragraph's line over a water bath's hatch, "Period of" between its arrows; a structure's atoms are capitals, and a row of formulas, "HOOC−CH₂−COOH  HOCH₂−CH₂−CH₂OH", is no prose however long). A rectangle's corners are ends only for a bar (`BAR`, 1.5 pt thick at most: a bond drawn filled), never a box's. A structure's atoms printed on one line ("CH₃ H", "OH H", "CH₂ COOH" over or between their bonds, a word space apart) were one text, and re-set narrower its second atom slid 3-8 pt off its bond (revised Higher Chemistry 2015 Q8 and Q14, old 2008 Q16); each is a label of its own, placed where its bonds end ([5_assembly.md](5_assembly.md#labels-at-their-strokes)). A bond stops 0.4-1.25 pt beside its atom at 10 pt, 3 pt over it in old 2008 Q16 |
| `scale` | between two words of a scale: `SCALE_MIN` (4) words in the line or more, each centred within `SCALE_ALIGN` (0.15 em) on a drawn stroke ending straight over or under it within `SCALE_REACH` (1.5 em), a tick or a grid's line, or between two such on either side, its column. Each is a label of its own at its printed place: set as one justified line, a Gantt chart's days drifted off their columns (Higher Applications 2026 P1 Q2's 1 to 36, the maintainer's review of 2026-11-05). A list of numbers in a sentence has no strokes over it |

A space in the code face is never a word space (`spaceGaps()`), nor is a tab's jump or the jump after the line's
opening label (a bullet, "(a)", "1."): counted, a tab after "Article 3:" (old AH History 2014, 1.03 em) failed a
justified line of 0.45 em spaces, whose double space after a stop was then cut and its halves collided re-set. `Rules.between()` is a binary search over rules
sorted by their middles; rules are pre-filtered to the line's band (a graph page has thousands).

## Rule lines

`buildRules(page)` (`pdf/rulelines.ts`, `page.rules()`) builds every view of a page's rules once, so no stage
chains drawings itself:

| View | What |
|---|---|
| `pieces` | each H or V drawing's box; an H drawing whose level strokes (ends within `LEVEL`, 0.6 pt, in height) fall into two or more runs apart (touching within `TOUCHING`, 0.5 pt) is a piece a run (Word draws two fraction bars side by side as one path) |
| `chains` | a line's pieces end to end: pieces within `AT_TOL` (1 pt) across of the line's first, each starting within `JOIN` (2 pt) of the chain's end; each keeps its `gap` before it, so a consumer with a stricter end rule splits where it needs (graph paper drawn a square at a time comes down to a chain a line) |
| `levels` | H drawings at one height (within `LEVEL_TOL`, 1 pt, of the first), with their span and the length they draw |
| `rowRules(minSpan, minDrawn)` | the levels spanning `minSpan` pt with `minDrawn` of it drawn: table row rules drawn a column at a time, gaps at the joints |
| `stepped(ids, barMin)` | rules drawn in steps over the H pieces given: pieces end to end at heights within `STEP` (1.5 pt) standing at exactly two levels `RISE` (0.3 pt) apart, one piece at least `barMin` long (formulas' bars, [4_formulas.md](4_formulas.md)) |

How tables and the scheme frame read them is in [3_structure.md](3_structure.md); the index's row rules are in
[2_index.md](2_index.md#the-document-view).

## Document measures

`docMeasures(doc, names)` (`measures/document.ts`) measures a document once, so no later stage carries a fixed size or
gap, and keeps the record in `courses/<c>/pipeline/cache/measures.sqlite` (table `measures`, keyed by source). The
stamp is the document stamp (`pdf/raw.ts` `docStamp`: the raw key, the names' digest, the page model's code with the
reader, rows and rule lines, `shared/chars.json`), the module stamp of `document.ts` with its imports (the measures, the
vocabulary loader, the index's document view), `shared/vocabulary.json`'s and sqa-font's metrics' hashes and the
course's `course.json` hash. The
record is `core/packed.ts`'s format, magic "MES1". `measureDoc(doc)` measures without the cache; `bodySize(m)` is the
body size, 11 pt where the document shows none.

`DocMeasures`: `source`, `paper` (a question paper, not a scheme), `profile`, `text`, `furniture` (per page),
`totals`, `footer` (per page: the footer line), `numbers` (per page: the top of its number printed alone, else NaN), `columns` (the index's marks columns and usual "MARKS" header top:
[2_index.md](2_index.md#the-document-view), measured here so that no worker reads every page's words for them again).

### Profile

`profile(doc)` (`measures/profile.ts`):

| Field | How |
|---|---|
| `body` | the most common (font name, size) of letters, counted in page order, the first seen winning ties; its family |
| `marks`, `totals` (per page parity: left and right pages sit up to 28 pt apart) | a row's last word starting past 0.75 of the width, at least `ALONE` (1.5 em) clear of the word before. On papers a 1-2 digit word is a mark, "(n)" a total. On schemes the margin numbers ("2", "(6)", "2•", "3+") are clustered 2 pt wide: the first cluster of five or more is the marks column, the last the totals column. The edge is the median of the biggest 2 pt cluster (`clusterEdge()`), given 3 candidates for marks, 2 for totals. |
| `code`, `codeSize` | the code family where the document prints in it; and a course's older code face (`code_faces`) where it prints at least `OLD_CODE_MIN` (200) letters at one size, more than the code family does (Higher 2017's listings in Times beside a few names in Courier), only at that size (`codeSize`: AH 2017's mock web form in Times 15 pt is no code) |

The question number column is the index's ([2_index.md](2_index.md)).

### Text profile

`textProfile(doc, profile, furniture)` (`measures/textprofile.ts`), over each page's level lines less their furniture
glyphs:

| Field | How |
|---|---|
| `space` | the median width of body-font spaces between two printed level-0 glyphs, em (0.28 when none) |
| `widest` | per prose line (3+ gaps, 60% letters) the median gap; their 95th percentile (linear interpolation, numpy's default) + 0.05, at least `space` + 0.1, at most `WIDEST_MAX` (1 em); `space` + 0.3 with no prose. What nearly every prose line stretches its spaces to: a wider gap cuts a chunk. |
| `lf` | the mode (bins of 0.005, ties to the smaller) of line steps over the lower line's largest size, between 1.0 and 1.4, for consecutive lines starting at one x, made exact by the runs of three lines or more one step apart at one size (sizes within `SAME_SIZE`, 0.1 pt; each gap within `SAME_STEP`, 0.3 pt, of the run's first): each run's step first to last over its count, and the median of those runs that print a gap in the mode's own bin (gap by gap); the mode where none does (runs merely near the mode took another step: N5 Modern Studies 2025's paper's 13.33 pt for its 13.2); 1.2 when no step. A PDF placing lines on a coarse grid (Word's, 600 or 300 dpi: 0.12 or 0.24 pt) prints its gaps either side of the true step, and their mode fell on one side: N5 History 2019's scheme, gaps of 12.72 and 12.84 pt, its texts stepping 12.78, read 1.15 em where 1.157 is true, each re-set line 0.08 pt short and its sections, which add the step line by line, broken every fifth line (in 447 of 720 documents about 0.01 em). The mode still chooses which step: runs alone took a cover's display lines, a graph's axis numbers or a code listing over a paper's prose, and a scheme's one-line bullets over its paragraphs' lines |
| `ps` | the mode (bins of 0.05) of paragraph steps' extra over `lf` × size, over 1 pt; 0 when none |
| `steps` | the document's other line steps (em): runs of three lines or more (as for `lf`) at a step more than `NEAR_STEP` from `lf`, clustered within `OWN_CLUSTER` (0.004 em), each cluster of `OWN_RUNS` (3) runs or more, its median. Steps some of its texts are set at: N5 RMPS 2018's scheme sets some at 12.26 pt beside its 12.78, Higher Computing Science 2019's paper its prose at 1.2 where its code listings make `lf` 1.329. The section step joins a wrapped text's lines at one of them ([3_structure.md](3_structure.md)) |
| `sup`, `sub` | the medians of a script's share of its base size (0.45-0.85) and its offset, on lines within 25% of the body size, in the body's family (a formula's small fractions, in its own face, are no text script: old AH 2013 scheme's `sub` dropped 0.5) |
| `right` | per page parity, the 98th percentile of body lines' ends clear of the marks column by two body sizes, given 10 lines or more (papers and schemes) |
| `kern` | per font, letter pairs inside a word (same font, size and baseline, gap −0.2 to 0.06 em) whose median gap is at least `KERN_MIN` (0.005 em) and with which `KERN_AGREE` (80%) of them agree: the document's own kerning |
| `kerning` | for Trebuchet text (house and Trebuchet MS), of the pairs sqa-font kerns by `STRONG` (0.03 em) or more: how many print at their letters' advances (`plain`, within `KERN_TOL` 0.01 em) and how many kerned as sqa-font kerns them (`kerned`). A re-set document's kerning is decided from them once (Word sets Trebuchet MS unkerned unless told to) |

`core/stats.ts` (`median`, `quantile`, `mode`, `clusters`) gives every measure Python's tie rules.

### Furniture

`furniture(doc, profile)` (`measures/furniture.ts`) gives each glyph and drawing of each page a reason (`Furn`), NONE
for content, and the header bands; furniture is visible to the index but never converted as content.

| Reason | Value | What |
|---|---|---|
| `BARCODE` | 1 | a row of the barcode family's glyphs |
| `FOOTER` | 2 | at or below the footer line, matching `footer` |
| `WORKING_NOTE` | 3 | "Space for working and answer" |
| `FIXED` | 4 | a fixed phrase, and the lines it runs on to; one printed over two rows; a section heading's second line; the bold instructions under a section heading |
| `REPEATED` | 5 | a row or drawing printed at one place on 3+ pages, in the page's bands; a running heading; never a box's side (`boxSide`: an upright within `CORNER`, 1 pt, of body rules ending at both its ends, AH History 2026's source boxes, drawn at one place on many pages, left with three sides) |
| `HEADER` | 6 | a scheme's column titles, in a table (an upright rule through their row: free-standing, over a box, they stay in the frame, old Higher Mathematics 2010-12); "MARKS"; the margin note; drawings in a header band; a row free of the page's other content within `HEADING_GAP` (2 sizes) over a scheme's header band (`headingsOver`: the "Section 1" over its table, which trailed the page before's last question); a row in the shading a scheme's titles are set on, though no title (`underTitles`: "Give one mark for each •") |
| `CONTINUED` | 7 | "12. (b) continued" or "Continued.": a row continued from a page before, with its label run and its label set in cells of its own before it ("7. \| (b) \| Continued", a bare capital among them: Higher Environmental Science's "10. \| A"), and its mark printed again under the header's "mark" title (schemes); and the rules of such a row (or of a "1 (a) (continued)" row the fixed phrases take), down to the rule under it, or for a line of cells carried over, its band from the table's top border (`continuedRules`) |
| `TOTAL` | 8 | a question's total "(9)" at the totals column (papers) |
| `HIDDEN` | 9 | white text on no fill; text and drawings under a later cover (an opaque image, paint-out or filled shape, each within its clip) |
| `DRAWN_TEXT` | 10 | text in a face the site has nothing like, drawn into its figure (`unknown_faces: "drawn"`); lettering sheared off a turned baseline, in any document (the glyphs' `sheared`, its spaces left out); a tick or cross a stroke crosses, in any document, so that the two stay together (`struckMarks`: set as text the tick would move off its stroke and read as awarded) |
| `CHOICE` | 11 | a bold "OR" just above a question's first line, or the list of questions under an "Attempt EITHER" (papers) |
| `ACKNOWLEDGEMENTS` | 12 | a paper's acknowledgements, from their heading to the footer |
| `COLUMN_RULE` | 13 | the rule between a page's two columns, and the rule across the page its band ends on (papers of an old series) |
| `MARGIN` | 14 | a short rule between two of the margin column's rules (papers) |
| `OBJECT_MARK` | 15 | Word's object mark, U+FFFC |

The bands (`BANDS`): repeated furniture lives above 12% or below 90% of the height, or left of 8.5% or right of 85% of
the width.

**Counting passes**, over every page first: each row's segments (split at gaps over `APART`, 3 em, between its words: the lines' measure, typed spaces no bridge) with their
text, box and words; rows seen by (text, rounded x0, rounded y0); compact texts in the top band; compact texts of
rows outside the bands; drawing boxes rounded (only those within a point of some page's bands);
and on papers, margin rules (upright, half the page tall, in a side band) and column rules (upright, a sixth of the page
or more, in its middle third, no level rule crossing it) by their place. Keys round as Python rounds (ties to even:
exact halves are common on a 0.01 grid).

**Per page, each segment, the first match wins:**
1. acknowledgements (papers), from the heading's row on, above the footer line;
2. barcode: every glyph a space or the barcode family's;
3. choice (papers): "OR", all bold, a question's "n. " starting within 4 em below; or the list under "Attempt EITHER",
   each row within 3 em of the last, its "OR" bold and the questions it names regular, their bold headings printed below
   them (N5 Psychology's "Question 2 — Personality");
4. footer: its top at or below the footer line, matching `footer`;
5. working note;
6. a fixed phrase; with `until`, the rows below (each within 2 em of the last) are fixed until one ends in the
   terminator, or in it and a stop ("[END OF SECTION 1. … / … ANSWER BOOKLET]", "(An additional … / … Page
   thirty-eight)."), and so are they under a footer row the phrase matches; a bracketed phrase closed part way along its
   row (its terminator ")" or "]") ends there, what follows on the row no part of it (N5 Applications 2015 P2 Q5
   (a)(ii)'s mark "2" after "(An additional … Page fourteen)"); a phrase printed over a row and the next
   that continues it (`continues()`, below), matching the two rows' text whole and nothing more (old Higher Geography's
   "DO NOT ANSWER THIS QUESTION IF YOU HAVE / ALREADY ANSWERED QUESTION 5"); a "SECTION @" phrase (a letter) only
   printed once on its page: twice, it labels something (AH Engineering Science's program listings);
7. a section heading's end (papers: `headingEnd`, "—20 marks");
8. bold rows within 3 em under a section heading or the instructions under it so far (not titles, nor a row whose
   first word is its question's number, "1", "1." or "1A": old Higher Biology schemes' Section C under its heading, or
   a heading's "Question 8", its number glued to a dash or not: N5 Geography's under its section's rubric; nor a row
   on a question number's line, left of it and overlapping it by half the lower's height: N5 Economics 2023's "UK
   Inflation", 2.7 pt off "1."'s row; nor a row setting up questions as the index's `setUp` reads it,
   `setUpNumbers()`: N5 Modern Studies' "In your answers to Questions 8, 9 and 10 you should …", ; nor,
   on a paper, a row a frame opening under the instructions holds, a level rule or a stroked frame's top edge across
   it between the instructions' foot and its top: N5 Business Management's case studies, each boxed and titled in
   bold under "Attempt BOTH questions", "GRO Coffee Ltd");
   the instructions go on through fixed phrases and such bold rows, the margin's header rows read between them, up to
   a rubric sending the reader on ("Read through the following information, then answer the questions which follow.":
   what follows is the passage, its title first) and never over a headline, three words or more in capitals (N5
   Economics 2018's "HIGHLAND SPRING RISES TO TOP OF UK MARKET"),
   leaving them be, and end at any other row (old Biology's "Both questions in this section…" down to "Labelled
   diagrams may be used where appropriate.");
9. repeated: a row seen at its place on `REPEATS` (3) pages or more, in a band; or a running heading in the top band,
    seen 3+ times, 6 characters or more. Neither when the body prints it too: once for a sentence of `SENTENCE` (6)
    words or more, on `REPEATS` pages for a shorter row (a scheme's "Commonly Observed Responses:" under a continued
    row, its top 0.3 pt inside the band: AH Maths 2026 MS). Nor a scheme's sentence of `SENTENCE` words in its table
    (an upright through its height, not a title run), or the short last line under one: printed in one row of every
    question, at one place on their pages, it is that row's (Higher History 2025 MS's "Award up to 6 marks …"). Nor, on
    a paper, a row of the top band under a line of the page's text or its "(continued)" heading, however many pages
    print it up there, the margin column's and side margin's apart: a running heading stands over the page (N5 Modern
    Studies' "SOURCE 3" atop each section's last page, under "Question 7 (continued)"). Nor, in a table or not, a row
    going on with a sentence kept (`continues()`: at its column, left edges or centres within 1 pt, its top less than
    2 em under the sentence's foot, the sentence not ended by . ! ? : ;): AH History's schemes' "… interpreting points
    from an / individual source.", . Nor a question's heading (`questionRow()`: its first word "1", "1.",
    "1A", or "Question" and a number; not one saying it continues, old Higher Geography 2011's "Question 4 – continued"),
    printed at one place on many pages where one document holds several papers (old
    AH History 2014 MS's "Question 2" and "Question 3", once in each of its eleven options);
10. header: a title run (`matchTitles()`: its words split wholly into the vocabulary's titles, a title's first or last
    words counting as one of its lines, "mark" under "Max"; on schemes only, not ending in ":"), starting with a
    capital, unless it is a lone title lower down (not beside another title run, below the top band, never seen as a
    title run elsewhere, not just under a header row).

Then word by word on the rest: "MARKS" in the top 9% or the right band, alone on its row with its middle in the right
band (old Higher Physics' Section B title, from x 505), or just left of the top of a side-band upright (a margin column
that starts part way down) (papers); the margin note's words in capitals in
the right band or turned, only where the page prints the heading's words together (`marginHeading()`: three different
words of it or more, each within 2 sizes of another), never on a scheme: a word of it alone is content (a scheme's "…
correct use of IN", AH Physics 2019's drawn sign "IN EMERGENCY"); "continued" (or "Continued.") with its label run and its label cells, and a lone mark under the header's "mark" title on its row (`repeatedMarks`) (schemes); "(n)" within one em of the totals column (papers; a parity printing too few totals to measure takes the other parity's column, old Higher Geography 2012 Paper 2's one on an even page),
kept as `totals` where its glyphs are still totals at the end.

Then:
- **Hidden** (`hidden()`, `pdf/covers.ts`): a glyph whose ink one cover painted after its last copy holds whole, or
  paint-outs hold between them (`together`, every one of `POINTS` × `POINTS` points under one: white patches meeting over
  a corrected letter, old Higher 2008 P1 Q3's vectors, reprinted on top), and a drawing whose box, grown by half its stroke, one does (not its ends under two: a line between them shows) (an
  underline under a later picture, N5 CS 2018 Q18's links; outlined letters a later fill hides, revised AH Chemistry
  2013 MS Q5's); a white glyph whose centre lies on no fill (no filled drawing, no picture). A cover holds a box when
  its corners and its middle lie under it and, for a shape or a clipped image, no edge of its outline passes through
  the box (0.5 pt inside its sides; a box of a line along its line): a frame drawn as a filled ring holds its corners
  but not what shows through its hole (N5 GC 2014 Q1's coloured panels, Higher CS 2016 Q14's button), a band crossing
  a digit does not hide it (old AH Mathematics 2015 MS Q15). A cover is opaque paint, at call and group alpha 1, in no
  group blended otherwise than normally and under no soft mask: an image without a mask, over its own outline (the
  unit square through its matrix) and inside every clip path it is drawn through (a turned photograph's box has empty
  corners where text prints, old AH Physics 2012 Q3's; a photograph cut round its gymnast lets the beam under it show,
  AH Physics 2019 Q3); a paint-out cover; a filled shape over its outline by its fill rule (a rectangle by its way
  round: Higher CS 2018 Q14's grey pill over the first copy of its label). A thin rule never covers.
- **Drawn text** (papers of `unknown_faces: "drawn"` courses, all of them since 2026-11-05, the maintainer: "all labels
  with different fonts that are not on the website and not specifically reset should be drawn"): a glyph in the `other`
  family or in a `sans` face that is not Trebuchet MS, neither the body's face (by stem: "Arial-BoldMT" and "ArialMT"
  are both "arial"; the body is re-set, an old paper's unnamed TrueType too), or in a Black or Heavy cut of a sans
  face. Not a run of two glyphs or fewer kept in a line set as text: touching a glyph set as text (within 0.15 of its
  size), part of its word (AH Chemistry 2020 P2 Q11's iodine I in Tahoma, "I₂(aq)"), or with no ASCII letter or digit
  (which every face has) within its size of one, a sign or stop set in another face beside its words (old Higher
  Chemistry 2008's litre sign in an unnamed font, "mol ℓ–1", N5 Electronics 2026's Ω, N5 Graphic Communication's Ø, old
  Higher Mathematics 2012's full stops in Comic Sans); a label's or a hand's letters and digits stand apart, as N5 CS
  2023's entries 0.3 of their size after their printed colons, and stay its figure's. Nor one of the course's option letters
  (course.json `options`) alone, on its line, no other glyph of such a face within 1.5 of its size and no drawing
  within its size: a key (N5 Chemistry 2015 P1 Q13's and Higher Fashion 2023's options' letters in Myriad Pro); a word
  set round a curve, a glyph to a line, stays drawn (AH Graphic Communication 2025's "USE ECO BAG"), as do a seat map's
  letters by their seats and a section mark's in its circle (Higher Graphic Communication 2023 and 2022). A sign or two
  set as text touching a drawn label, with no set word on its other side, is drawn with it (N5 Mathematics 2016 P2 Q5's
  143°, its digits in Myriad Pro, its ° in Trebuchet). And a line's text that its clip
  cuts (`clipped()`: a glyph's ink 0.5 pt past its clip window, a word or more of the line in that window, half of it
  cut or more: a list box's last item half shown, never a clip that shaves a descender or two, Higher Chemistry 2019 P2
  Q4's "distance moved by the solvent", nor a lone digit, old Higher 2015 P1 Q9's 3π/4's 4), never in an equation
  object's window (one holding a glyph of a maths or symbol face: revised AH Physics 2013's λ and θ). On any paper, a glyph no name reads
  (U+FFFD) is drawn so too, never set as "�" (old Higher Biology 2013's Wingdings arrows).
- **Header bands** (`headerBands()`): header and repeated rows within 20 pt of each other are one band, grown to the
  shading their titles are set on, the rules just over and under them (under that shading where it runs lower: AH
  Chemistry 2018 MS's, 20 pt under its titles) running across half their titles' width under (a run within one title's shading is the top of a table nested in that column's cell, however wide, and stays out: N5 Health and Food Technology 2014 MS's)
  or over the titles themselves (to the rule under's top edge; a box's or table's top printed beside the titles, as
  Higher CS 2015 Q3's code box under "MARKS", is no such rule, nor is a rule inside a drawn box begun under the titles:
  that box's own, old Higher Mathematics 2008 MS's box of codes under its running head, at one place on every page), and empty shading adjoining; a title row's second line
  inside a band is header too. Titles side by side under the header, within one column's shading, are a table nested in that cell, wherever it prints them (N5 Art and Design's "Response | Mark | Reason"); a header reprinted lower down has one title to a column.
- **Drawings**: inside a header band and across the header, its titles, the shading it grew to and the rules over and
  under it where they run under the titles, a point either side (but a bar no thicker than 1.5 pt and no longer than
  twice a content line's height, centred in that line: an overbar 2 pt into the band; and never one starting under the
  rule that closes the header, its strokes stacked under each other with it within 0.5 pt, Word's thick and thin rule:
  the first row's, old Higher Mathematics 2013 MS Q23's √3 bar and N5 Chemistry 2014 MS Q11's arrow) → header; a table's top rule
  printed beside the margin's titles, in the band's 8 pt under them, is the table's (Higher CS 2019 Q6); repeated in the bands → repeated (but a rule's
  pieces: Rule pieces below; and on a scheme, what lies under a top header's foot (the rule under its titles, else
  their shading's or their own foot), within its width and above the footer line: the table the header heads, whose
  rules repeat where pages start with rows alike, AH Biology 2020 MS's one-line first rows ending at 99 pt); a paper's repeated
  margin rule → repeated, and an upright at such a rule's place (`MARGIN_X`, 1 pt, plus the half point the place's key
  rounds away: old Human Biology 2007's page printed 1 pt right of the rest) that starts part way down and runs
  to the bottom band (`MARGIN_FOOT`, 15 pt above it), the margin column of a page whose top is printed across the full
  width (Higher CS 2017 P13's code listing) → repeated; an upright in the side band starting just under the page's own
  margin heading ("DO NOT WRITE IN THIS MARGIN", with a "Marks" heading the column beside it), within its width by two
  of its words' height either side (`underMargin`), that column's rule however far off the other pages' places → repeated
  (old Higher Biology 2012 P23 and old Human Biology 2009 P26, 1.7 pt off; old Human Biology 2007 P19's column 4.6 pt
  wider); on a paper of an old series (the current layout prints no two
  columns), a thin upright (`RULE`, 2.5 pt across at most) in the middle third that no level rule crosses, half the page
  tall or at a place other pages have one → column rule (never a table's frame, a board's lines or a graph's grid),
  and the rule across the page (60% of the width) its ends meet within 3 pt → column rule; a short level rule between
  two margin rules → margin.
- **A continued row's rules** (`continuedRules()`, schemes): a "(continued)" row's own rules, those starting at most a
  line above its words and ending at or above the first rule under them, go with its words (`CONTINUED`); that rule
  stays content, the top border of what follows, so the page's content starts there and no empty ruled strip opens a
  row carried over (AH GC 2025 MS Q1 (a)). With no such rule within a line under it, the row is a line of the cells
  carried over (`cellLine()`, N5 History 2014 MS's "3. (Continued)", its columns' rules running on down the page): the
  table's top border over it (the nearest level rule within a line above, its pieces end to end) and the rule pieces
  between that border and its foot go with it, and the band from the border to its foot is the page's `continued`
  furniture, so the index starts the page's content under it (G10) and the columns' rules are cut there: the line and
  the room it takes are gone, as the maintainer asked (2026-11-04). Only where nothing else prints in the band (no glyph
  outside furniture, no picture): a line it shares with other cells' content stays, its rules the columns' (old AH
  Mathematics 2013 MS Q10's, drawn line by line).
- **Rule pieces** (`rulePieces()`): a repeated H or V piece with an unmarked piece of its line (within `RULE_EDGE` ×
  2, 0.5 pt across) running on from either end (within `JOIN`, 2 pt) is content after all, repeated until nothing
  changes. In the body a piece repeats only because a table does, at one place page after page (an old scheme draws its
  column rules a line at a time, its row rules a cell at a time); in the top or bottom band, where a header's own short
  rules meet the content's, only a piece alike in length to the one continuing it (within `PITCH`, 30%: one rule drawn
  line by line, its pieces beside a scheme's first row under every page's header, old AH Physics 2010 MS), never a
  header's connector over a long rule (AH Chemistry's schemes). One pass, so a piece under the header is given back
  once the body's pieces it runs on from are.
- **A table's sides** (`tableSides()`, a scheme page no header heads): a repeated piece touching a drawing kept as
  content (within `RULE_EDGE`) is content, repeated until nothing changes: a table whose own first row prints at the top
  of every page, its titles content, its outer sides and corners at one place page after page while its column rules
  move (AH History's "Point identified in the Source": 68 schemes' header rows had lost their sides), or whose top or
  bottom rule repeats (N5 Chemistry 2014 MS). Never an empty row's: what repeats round a level rule (`LONG`, 20 pt, at
  least) with no content between it and the next level rule under it, across the page (not a column's cell empty on a
  continuation page), that rule running its width (its pieces at most `JOIN` apart: not a cell's padding over a table
  inset in it, Higher History 2024 MS's sources table), down to that rule (which, the table's top, is
  given back), is a header's row printed again without its titles (Higher History 2015 and 2017 MS's grey strip atop
  each continuation page, its rules repeated or not: its foot split where the page's columns fall), the page's. Under a header the table is
  the header's already, and a header's connector over a long rule stays its own.

### The footer line

`footerLine(page, vocabulary, turn = true)`: the words below 88% of the height whose text matches `footer` (a word a
sentence runs into, within 12 pt after another word on its line, is the sentence's: "Page thirty-five"); their top,
else 97% of the height; less 4 pt. With `turn` false (the index's content foot), a "[Turn over" is left out unless
within 10 pt of the rest: a two-column page prints it at the right column's foot while the left column runs on.

A page's number printed alone, no "page" with it (`pageNumbers()`): one to three digits alone on a row below 88% of the
height, at one place (3 pt) on three pages or more, counting up with them (its value less its page's index the same).
It is footer, and the footer line and the index's content foot go 4 pt over its top (old Higher Mathematics 2007 MS's
"16": with no footer found its marking blocks ran to 97% of the page and took it in).

## The vocabulary

`shared/vocabulary.json` holds the papers' structural words as data; `vocabulary(course)` (`core/vocabulary.ts`)
reads it once a process, merges a course's additions (`course.json` `"vocabulary"`: lists appended, maps merged) and
compiles its patterns (Python's `\d` becomes any decimal digit). AH Biology adds its old papers' unit headings as fixed
phrases. A course's additions reach what reads `vocabulary(course)`: furniture, the footer line and the index's
phrases; the face table (`pdf/faces.ts`) and the label patterns (`index/labels.ts`) are the shared file's alone.

| Section | What | Read by |
|---|---|---|
| `faces` | the face table | `pdf/faces.ts` |
| `labels` | `letter` [a-h], `roman` (i-viii), `capital` [A-F], `subroman` (I-IV): pattern fragments of part labels | the index's labels, furniture's "continued" run |
| `titles` | marking tables' and answer booklets' column titles, as phrases ("Max mark", "Sample answer and mark allocation"…) | furniture's header rows |
| `margin` | "DO NOT WRITE IN THIS MARGIN" | furniture |
| `fixed` | furniture phrases on a row's compact text (spaces dropped, lower case): `#` a number, `@` a letter, a dash any dash; `where` `start`, `whole` or `anywhere`; `until` the terminator a phrase runs on to; `choice` (`lettered`, `named`) a direction giving a choice, its numbers the questions (`choiceNamed()`) | furniture; the index's choices |
| `acknowledgements`, `footer`, `sectionHeading`, `headingEnd`, `workingNote` | regular expressions; `footer` on a word's text, the others on compact text | furniture, the footer line |
| `choice`, `continued` | "OR", "continued" | furniture |
| `index` | the index's phrases: `cover`, `paperTwo`, `paperTwoWith`, `blank`, `ends`, `pageEnds`, `section`, `setupHead`, `setupVerbs`, `ahead`, `alternatives`, `grid`; the Max mark column's title `maxMark` (compact, with old Higher Physics' `innerMargin`), Paper 2's scheme cover word `schemeCover` | [2_index.md](2_index.md) |
| `stamp` | the copy's stamp in a page's margin (scotpapers.com's): its `start` words, the `site` it names, its `end` word | the credits' furniture, a sheet's shown part and its search words, the classification's sheet words (`tools/common.py`) |
| `references` | the installed fonts the run compares against, with their hashes | `core/fonts.ts` |
| `commands` | the site's command words by subject family | the site export ([5_assembly.md](5_assembly.md)) |

A difference in what counts as a header is a candidate for the titles list, not for code. `compact(text)` is the
compact text; `matchFixed(v, compact)` the fixed phrase a row's compact text matches; `matchTitles(v, words)` the title
test.

## Hand data keyed to the page model

Three files fix what no rule can, each entry pinned to the glyphs or drawings it is about, so it cannot reach another
paper:

| File | What | Read by |
|---|---|---|
| `shared/glyph_keys.json` | glyph names by outline key, frozen names, names by place | `pdf/names.ts` ([above](#the-names-table)) |
| `courses/<c>/outlines.json` | outline and picture characters accepted on the review page | `pdf/outlinereads.ts`, `loadDoc()` |
| `courses/<c>/corrections.json` | one-off hand changes of one paper (a misprint shown otherwise, a word given its own tracking) | `core/corrections.ts`, applied by assembly and the checks ([5_assembly.md](5_assembly.md)) |

A correction names its question, document, page, printed text and its first glyph's origin; `pinned(page, c)` finds the
glyphs, in their line's order, that spell its text (spaces aside) from the glyph within `PIN` (1 pt) of that origin, or
null, which fails its question's export (stale: the paper or the reading changed). The file's format, what each entry
does and when one is allowed are in [5_assembly.md](5_assembly.md#corrections-and-text-overrides).

## Checking a reading change

| Command | What it shows |
|---|---|
| `node pipeline/tools/regress.ts save NAME --course C --pages --measures [--sources A,B]` | before a change: every page model and document measure saved by value in `courses/<c>/pipeline/snapshots/NAME.sqlite` |
| `node pipeline/tools/regress.ts diff NAME --course C [--tol 0.01]` | after it: each page and measure compared with now, numbers within the tolerance, the first differing paths printed |
| `node pipeline/tools/explain.ts --course C ID glyphs [--in p3:x0,y0,x1,y1]` | each glyph of a question's regions: character, family, size, `sy`, box, its line's y, line and level, its furniture reason |
| `node pipeline/tools/explain.ts --course C ID rows [--piece K]` | each piece's lines with their levels, and their chunks |
| `node pipeline/tools/explain.ts --course C SOURCE page N [--svg out.svg]` | a page's counts; with `--svg`, its glyphs, drawings, pictures and furniture drawn in colours, the footer line yellow |
| `node pipeline/tools/explain.ts --course C ID why SELECTOR` | the rule decisions (`rows.primes`, `lines.script`, `chunks.label`…) that touched a glyph (`g:<page>:<id>`), drawing (`d:<page>:<id>`) or area (`p<page>:x0,y0,x1,y1`) |
| `node pipeline/tools/names.ts --course C` | the glyphs nothing names, with proposals |

A reading change moves every course: save a snapshot of every course before, run the diff after, and read each
difference ([overview.md](overview.md), [run_and_tools.md](run_and_tools.md)). Heavy runs belong on the run machine.

## Tests

`npm run test:pipeline` runs them all in seconds; these are this stage's:

| Test | What it asserts |
|---|---|
| `pipeline/test/pdf/trace.test.ts` | N5 Physics 2023 P page 4 traces as expected; every wrapper is let go of (a forced collection after the trace does not crash MuPDF) |
| `pipeline/test/pdf/raw.test.ts` | a trace survives encoding (decoded equal, re-encoded identical); the cache traces once, keeps one file a PDF, retraces a damaged file |
| `pipeline/test/pdf/colour.test.ts` | colours convert as PyMuPDF converts them (grey through ICC), each once |
| `pipeline/test/pdf/glyphkeys.test.ts` | the tight box solves curve extremes; one key across subsets, no ink for a space, ink below the line for "g" |
| `pipeline/test/pdf/symbols.test.ts` | codes read as their fonts encode them; blank and unnamed codes; fonts by family |
| `pipeline/test/pdf/names.test.ts` | lookup order (place, no ink a space, hand, vote at 0.8, frozen); a hand-named glyph found by its key |
| `pipeline/test/pdf/readings.test.ts` | each reading on synthetic glyphs, the battery sign and the twins at two sizes included |
| `pipeline/test/pdf/paths.test.ts` | rectangles and quads, the fill-and-stroke merge, paint-outs, splitting at 10 pt and 400 subpaths, a window of no width, line ends |
| `pipeline/test/pdf/replay.test.ts` | a page replayed whole draws exactly what MuPDF draws; nothing draws nothing; a partial text op only its chosen glyphs |
| `pipeline/test/pdf/outlines.test.ts`, `outlinereads.test.ts` | an ellipsis and a rule read from a picture; accepted readings as glyphs on their drawings or picture; pictures accepted unreviewed |
| `pipeline/test/text/rows.test.ts`, `lines.test.ts`, `chunks.test.ts` | the row cut, spaces on letters, primes, words; scripts, raised points, loose operators, scripts either side of a base; each chunk rule |
| `pipeline/test/pdf/rulelines.test.ts` | chains and their gaps, pieces of one H drawing, stepped rules, graph paper, row rules with gaps at the joints |
| `pipeline/test/measures/furniture.test.ts`, `document.test.ts` | N5 Physics 2023's header titles, fixed phrases, "(continued)", margin note and footer line; a header band's foot only under its titles (Higher CS 2015), its drawings only across the header (Higher CS 2019, AH Chemistry 2016 MS); a margin column part way down (Higher CS 2017); column rules only on old papers (old Higher Physics 2010, not AH CS 2026); a scheme's continued row's rules (AH GC 2025); measures back from the cache as measured |
| `pipeline/test/core/chars.test.ts`, `spatial.test.ts`, `vocabulary.test.ts`, `fonts.test.ts` | Python's character predicates; the grid against a scan, `orderBy`, statistics; labels, fixed phrases, titles; the installed fonts' check |

## Pitfalls

- **A reading moves every course.** The page model feeds everything; a change that looks local can move another
  subject's furniture, rows or index. Snapshot every course before and diff after.
- **Heavy pages.** Graph paper and drawn shading give pages of 100,000 drawings (Higher Physics 2023 P2). A rule over
  every drawing of a page must look items up through a `Grid` or sorted index and rule out by size first; never pair
  loops over a page's items.
- **The vocabulary and sqa-font's metrics are in every measure's stamp.** Any edit to `shared/vocabulary.json`, or a
  rebuild of sqa-font that changes `site/fonts/metrics.json`, re-measures every document of every course on its next
  run (the text profile's kerning counts read sqa-font's kerning table); a face-table edit also counts every course's
  votes again.
- **Votes are per course.** A glyph named only in another course's papers is unnamed here unless the shared voters or
  `glyph_keys.json` name it; a new course's unnamed glyphs show in coverage ("unnamed") and in `names.ts`.
- **mupdf stays pinned (1.28.1).** Outline keys, colours and op numbering follow its version: an upgrade changes every
  raw key and can change outline keys, so `glyph_keys.json`'s keys must be mapped to the new ones by the glyphs'
  places and the page models compared before and after.
- **The page model's numbers.** Rounding is ties-to-even (`roundEven`) and the glyph geometry is in C floats; using
  `Math.round` or doubles there moves values at rounding boundaries, and every rule comparing equal baselines with them.
- **Spaces.** A space is kept only where it has no ink; a glyph coded as a space with ink is unnamed and named by the
  table (a decimal point coded U+200B). A zero-width space with no ink stays one.

## Decisions

- **Pages run directly, never through display lists**: lists drop ops with empty bounds, the clips around them and
  mirrored text, so trace, structured text and replay would number ops differently.
- **Ink from outlines, not renders**: exact boxes, and keys a renderer change cannot move. Glyphs are placed by ink only
  where they are flipped or their ink runs a third past their em box (`unflip`, `inked`).
- **Names come only from data** (votes, `glyph_keys.json`): the run never names glyphs from installed fonts or glyph
  names, so its output depends on nothing a machine has. Installed copies of the papers' fonts are used only to read
  outline characters, each checked by hash at start-up; nothing of them, nor of any font in the PDFs, reaches the site.
- **The naming tool proposes from the corpus**: its references are the papers' own named outlines and the project's
  fonts; proposals go into `glyph_keys.json` for review in git, never straight into a run.
- **Text in an unknown face is drawn, not converted** (`unknown_faces: "drawn"`): a mock-up's or logo's face the site
  has nothing like stays part of its figure. A common face is added as a font of its own only if its design can be
  traced ([../fonts.md](../fonts.md)).
- **Coordinates rounded to 0.01 pt in the model**: far below anything a rule measures, and it makes a shared baseline
  an equal y.
- **Furniture's rule pieces join end to end only**, not through rule chains: chains join overlapping pieces too, which
  made a content rule drawn over part of a page-high margin rule turn the whole margin rule into content (N5 Computing
  Science 2015).
- **`read.ts` reads sqa-font's advances itself** (for ligature splits): the reading does not load the site's layout
  model.
- **Outline and picture characters change nothing until accepted**, and every cluster read surely is accepted
  unreviewed by `acceptreadings.ts`, marked `auto` and listed on the review page to be gone over later (the maintainer:
  pictures 2026-10-24; the sciences' outline characters 2026-10-26: one left unread in a line of text is drawn across
  its line once the line is set again). Read surely only: a figure's outlines are drawn as printed anyway, and the
  first acceptance of the sciences, of everything read whole, read a spring's coils as bullets and a scheme's "2·4" as
  "2-4".
