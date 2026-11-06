# The fonts

The site's four font families, sqa-font, sqa-scheme, sqa-code and sqa-serif: what each draws, why they are traced from images of
the designs the papers print rather than taken from font files, how they are traced and built, how the converter and
the site measure with them, and how they are checked. All four are written into `site/fonts/` by
`tools/sqa_font.py` from the traces `tools/trace_font.py` makes.

Contents:

- [The families](#the-families)
- [Why traced](#why-traced)
- [What of the papers' fonts the project holds](#what-of-the-papers-fonts-the-project-holds)
- [The sources](#the-sources)
- [Tracing](#tracing)
- [Building](#building)
- [Signs printed at two widths](#signs-printed-at-two-widths)
- [Spacing sqa-font does not follow](#spacing-sqa-font-does-not-follow)
- [Who reads the fonts](#who-reads-the-fonts)
- [After a rebuild](#after-a-rebuild)
- [Checking](#checking)
- [Pitfalls](#pitfalls)
- [Decisions](#decisions)

## The families

| Family | Design | Draws | In a question |
|---|---|---|---|
| `sqa-font` | Trebuchet MS's shapes (the Core fonts for the Web, 1998) on Trebuchet 2010's widths and kerning, measured from the papers | The text of every question and marking scheme; Symbol's signs and Greek in text; ticks, boxes and other dingbats | any text run |
| `sqa-scheme` | sqa-font's drawings on Trebuchet MS's printed widths, unkerned | What a document prints in Trebuchet MS: nearly every scheme, the 2014-2015 papers | a run `{"font": "scheme"}` |
| `sqa-code` | Courier New's (the papers' code face), cut to sqa-font's characters, on sqa-font's vertical metrics | A program's listing (Computing Science) | a run `{"font": "code"}` |
| `sqa-serif` | Times New Roman's, made alike, on Times New Roman's widths, kerned as the papers kern their Times | What a document prints in Times and is drawn as printed: Computing Science 2014-2017's code, flowcharts and mock pages, the Times of older schemes | a run `{"font": "serif"}` |

Each family has four styles (Regular, Bold, Italic, BoldItalic), every style the same characters, each as TrueType and
WOFF2 (`site/fonts/<family>-<Style>.ttf`, `.woff2`), all on a 2048-unit em with the same vertical metrics, so code and
Times sit on text's baselines.

Text in a face none of them draws (Calibri, Arial, Helvetica Neue, a display face) that is not its document's body is
drawn into its figure as printed, not set as text, in a course whose `course.json` says `"unknown_faces": "drawn"`
(furniture's `DRAWN_TEXT`, `pipeline/measures/furniture.ts`). Formulas are drawn by MathJax with the papers' glyphs:
digits from sqa-font, letters from the traced Times New Roman, operators, brackets and upright Greek from the traced
Symbol (`shared/mathjax/glyphs.json`, written by `tools/mathjax_glyphs.py`;
[site/rendering.md](site/rendering.md)).

## Why traced

A font file is a program, protected wherever the site is read. A typeface's design is not protected in the US at all,
and in the UK for 25 years from the end of the year fonts of it were first sold (CDPA s.55). So the fonts copy
designs, never files: every source is a design first sold before 2001, rendered as an image and traced into new
outlines. The papers' own face since 2016, Trebuchet 2010, is a redrawing first sold in 2010 and protected in the UK
to the end of 2035: nothing is traced from it. sqa-font draws Trebuchet MS's shapes on Trebuchet 2010's widths and
kerning, which are measured facts. Calibri (2007) is protected to the end of 2032, so it cannot be traced.

No name in the fonts is another's: the family names say `sqa-…`, and no name record holds Microsoft, Monotype,
Trebuchet, Courier, Symbol or Times. Embedding is unrestricted (`fsType` 0). Going live needs no font licence
([site/overview.md](site/overview.md#going-live)).

## What of the papers' fonts the project holds

- **The site holds nothing of them:** no font file, outline or name outside question content.
  `node pipeline/tools/fontcheck.ts [--build]` (part of `npm test`) searches `site/build/` and `site/data/` for the
  face table's names in font declarations, SVG, question data and font files, and fails on any.
- **The tools and the run may use installed copies.** `tools/trace_font.py` renders them to trace; the converter
  compares characters drawn as outlines and MathType's unnamed faces against them. Each copy the run uses is listed
  with its hash in `shared/vocabulary.json` `references.files`, and `pipeline/core/fonts.ts` checks them at start-up:
  a missing one, or another version, stops the run.
- **Nothing extracts fonts from the PDFs.** Glyphs a PDF cannot name are named by their shapes
  ([converter/1_reading.md](converter/1_reading.md)).
- Figures are drawn from the papers' own pages, their text as outlines: a
  reproduction of the papers, not a font.

## The sources

`FAMILIES` in `tools/trace_font.py`:

| Family | Source | For |
|---|---|---|
| `trebuchet` | Trebuchet MS 1.22, the Core fonts for the Web (1998) | sqa-font's letters, digits and punctuation |
| `courier` | Courier New 2.82, the Core fonts (1998) | sqa-code |
| `times` | Times New Roman, the Core fonts (1998; the design of 1932) | sqa-serif; MathJax's letters |
| `symbol` | Symbol (Monotype, 1989) | ×, −, ±, Greek and arrows in text; MathJax's operators and brackets |
| `wingdings` | Wingdings (1990) | ✓ and ✗ as the schemes print them, boxes, ★ ⧫ |
| `wingdings2` | Wingdings 2 | ✓ and ✗ as the other schemes print them, ⬟, ⌀ |
| `mtextra` | MathType's MT Extra | ℝ ℤ ℚ ℕ ℂ, ⋯, ∓, ⇄ … |
| `arial` | Arial | ► |
| `dingbats` | ITC Zapf Dingbats (1978), URW's drawing of it (D050000L) | ✓ and ✗, as the question papers print them ("Tick (✓) the box") |

The Core fonts' files go in `cache/font_sources/corefonts/trebuc/`, `…/courie/` and `…/times/` (not in git):
`trebuc32.exe`, `courie32.exe` and `times32.exe` from the Core fonts for the Web (SourceForge's corefonts project),
unpacked with `cabextract -d <folder> <file>.exe`. The others are the installed copies, looked for in
`fonts.SYSTEM_DIRS` (`tools/fonts.py`). A symbol-encoded font's characters are read through its code table
(`tools/symbols.py`, from `shared/symbols.json`, the converter's own tables too, and `MTEXTRA_MORE`). Each family is traced for every character its source has in `KEEP`'s
blocks: Latin, Greek, punctuation, letterlike and number forms, arrows, maths, shapes and dingbats, ligatures; no
Cyrillic, Armenian, Hebrew or Arabic.

## Tracing

`tools/trace_font.py`: FreeType renders each character, unhinted, at `PX_PER_UNIT` 2 pixels a font unit of a
2048-unit em (4096 px an em; a glyph FreeType cannot rasterise that large is rendered at half that, a quarter, down to
a sixteenth). Its ink (coverage over half) goes to potrace, whose cubic curves fontTools turns into TrueType's
quadratic ones within `MAX_ERR` 0.25 units, placed where the image was, on the source's advance. Nothing of the
source's outline data is read. The traces are `shared/fonts/traced/<family>-<Style>.ttf`, in git; every family takes
a few minutes.

```
.venv/bin/python tools/trace_font.py                    # every family
.venv/bin/python tools/trace_font.py symbol mtextra     # those named
.venv/bin/python tools/trace_font.py --pilot            # a few characters of Trebuchet MS, for a first look
```

A glyph changed by hand: open its family's traced file in FontForge, change it, save it as TrueType to the same file,
and list the character in `shared/fonts/traced/edited.json` (`{family: {style: "characters"}}`), which a new trace
keeps as it is. Drawing a letter to look like Trebuchet 2010's would copy that protected design: change it to your own
eye, not to the papers'.

## Building

```
.venv/bin/python tools/sqa_font.py            # the four families, site/fonts/metrics.json, shared/fonts/sqa-font-sources.json
.venv/bin/python tools/sqa_font.py --check    # what would change (characters added and dropped, widths, outlines, kerning), nothing written
.venv/bin/python tools/sqa_font.py --exported # only from the papers of the courses on the site (site/data/courses.json)
```

Every build reads the papers for widths and kerning, so a plain build takes in every course on disk, also those still
being added. To change a glyph and nothing else, use `--exported`: built from the same papers, the fonts come out the
same but for that change, once every course on the site has been built in. A course newly on the site joins at the next
`--exported`, with its kerning and widths: its characters first printed in Trebuchet 2010 take the papers' measure over
Trebuchet MS's estimate, however few the prints (2026-10-31: bold italic's 5 and 8, three prints; Ω from Symbol's 0.77 em
to 0.73 em). A course's papers join the font as a decision of their own, because their kerning moves text
in every course.

The papers are read once each (`harvest`: their letters' widths and gaps, their spaces, what they print in Symbol):
every course's papers, schemes and sheets but the supplementary sheets (`<year>_supp.pdf`, shown as printed: their
drawings' title blocks set capitals letter by letter), and `shared/font_sources/` (other subjects' 2025 papers in the
same font, read only for their characters' widths and kerning). Each harvest is kept in `cache/fonts/` by the PDF's
size and time, so a rebuild after a new course reads only its papers. A Symbol glyph the text layer cannot name
(the papers' Symbol subsets carry no cmap) is named by its shape against the installed Symbol (`symbol_keys`),
only to count how often it is printed: no outline is taken from it. Same sources, same bytes: a rebuild writes
identical files (`STAMP`).

**Where each character of sqa-font comes from**, recorded per style in `shared/fonts/sqa-font-sources.json`:

| Source | What |
|---|---|
| `2010` | Printed in Trebuchet 2010 in the 2016+ papers: Trebuchet MS's trace on Trebuchet 2010's advance (the most common of its letter boxes on the papers' pages), the width it gains or loses shared between its side bearings in their proportion |
| `ms` | Trebuchet MS's trace on its own advance, for what the 2010 papers never print |
| `symbol` | Symbol's, for the symbols the papers take from it in text (×, −, ±, Greek, arrows, ⋅, ∝…), unless the 2010 papers print the character in Trebuchet 2010 more often (°, ·, quotes). Its construct pieces (bracket and integral parts) stay out: they belong to maths, and the converter reads a Symbol character sqa-font lacks as a formula's |
| `dingbats`, `mtextra`, `wingdings`, `wingdings2`, `arial` (`EXTRAS`, in that order) | What neither has, from the font the papers print it in; no construct pieces either |
| `derived` | Drawn as another (`DERIVED`: a no-break space, a non-breaking hyphen, a narrow no-break space), or an empty fixed space of InDesign's width (`FIXED_SPACES`: en, em, third, quarter, sixth, thin and hair spaces; the papers set "m s⁻¹" with a sixth space) |
| `made` | Drawn from the style's own glyphs: ① to ⑳ and Ⓐ to Ⓩ (`CIRCLED`, a circle round the digits or the capital as the papers draw it round a step's number or letter); the superscript and subscript digits (at the scale of the 1998 font's ¹); the vulgar fractions (`FRACTIONS`, laid out as its ½); ﬀ ﬃ ﬄ; ‟; the lines ─ │ ‖; the equilibrium arrows ⇌ ⇋ (Symbol's harpoon, its barb lowered, at the size and place Higher Chemistry prints ⇌: `EQUILIBRIUM`), ⇆, ↿ ⇂; the upright styles' dashes – — ― as bars at Trebuchet 2010's printed extents (`BARS`; the papers print no italic dash, so the italics keep Trebuchet MS's); ® at the small raised size and place Trebuchet 2010 prints it (`REGISTERED`) |

A made glyph's width is Trebuchet 2010's where the papers print the character in it, else its construction's. A bar's
extents and a mark's size and place are measures, as an advance is: the shapes stay Trebuchet MS's. Every style has the
same characters: one only some styles' sources have is derived or made in the others, or the build stops naming it.

**Kerning** is the papers' letter gaps in Trebuchet 2010 (InDesign applies the font's own pair values exactly), kept
for a pair whose occurrences agree: `KERN_AGREE` (three in four) within `KERN_MIN` (0.005 em) of their median. A pair
printed only once is kept when kerned `KERN_ONE` (0.01 em) or more: the pairs printed once are the font's, while the
papers' other spacing shows as a pair printed otherwise elsewhere ("1-" tight once against many times unkerned),
which the median rejects. Pairs with a space are not read: Trebuchet 2010 kerns none. A pair reaches every character
drawn with the same glyph (O and Ο share one). A document's style printed unkerned gives no gaps (`unkerned()`: of its
occurrences of the pairs the papers kern `STRONG`, 0.04 em, or more, `DOC_PAIRS` (10) at least and kerned `DOC_PLAIN`
(30%) or fewer, the converter's `docKern()` thresholds): Word sets Trebuchet unkerned unless told to, and N5 Geography
2025's scheme prints "Award" plain 73 times against the question papers' nine "Aw" kerned 0.03 em.

**sqa-scheme** is sqa-font's records on the advances Trebuchet MS prints (`build_scheme`), the most common of each
character's letter boxes in the papers' Trebuchet MS (`harvest_ms`), as sqa-font takes Trebuchet 2010's, a character
printed `MS_SEEN` (3) times or more; a character Trebuchet MS never prints stays on sqa-font's. They are the widths of the
markers' later Trebuchet MS, not the 1998 trace's ("t" 0.402 em against 0.396), measured facts as sqa-font's are. Trebuchet
MS differs from Trebuchet 2010 letter by letter ("t" +0.35 pt, "." +0.72, "M" −1.06 at 11 pt), so no tracking fits one in
the other: words printed more than 0.25 pt from what the site sets went from 61% to 8%. No kerning: Word sets Trebuchet
unkerned unless told to. The difference left is Word's own placing of each glyph (`WORD_TOL`, `DRIFT`,
[converter/6_checks.md](converter/6_checks.md#layout)).

**Vertical metrics** are the layout's, `ASCENT` 1923 and `DESCENT` −455 (of 2048), the same for typo, hhea and win,
so a baseline sits at the same place in every browser.

**sqa-code** is the traced Courier New cut to sqa-font's characters, every advance 0.6 em, on sqa-font's vertical
metrics. What sqa-font derives and a trace lacks, a cut derives alike (`derive_cut`): a non-breaking hyphen as its
hyphen (Computing Science's "margin‑top" in code), a fixed space as an empty glyph of InDesign's width, in sqa-code
its space (every advance its 0.6 em, as the layout measured a character the face lacks). **sqa-serif** is the traced Times New Roman made alike (`CUTS`), on Times New Roman's widths (the papers' Times
prints at them, within 0.001 em), with the kerning
of the papers' kerned Times documents (`harvest_serif`): a pair seen `SERIF_SEEN` (2) times or more, `SERIF_AGREE`
(four in five) agreeing; a pair printed once only where it is Times New Roman's kind (`SERIF_ONE`: upright, two Latin
letters or a letter and a full stop or comma, 0.05 em or more: "Av", "Vi", "LT", "Ye"); a pair with a space only beside
a Latin letter kerned `SERIF_SPACE` (0.015 em) or more. A formula's MathType spacing in Times agrees less and is no
kerning ("8s" +0.051, "62" −0.023), and justified text moves a space by less. The Word schemes set their Times
unkerned and are not read for it.

## Signs printed at two widths

A sign the papers print at two widths is two characters: the plain one, and the character with U+FE00, a variation
selector, for its other print (`VARIANT`, `TWO_WIDTHS`). Each variant is a glyph of its own (`uniXXXX.v`), reached
through the cmap's format 14 subtable (a variation sequence), kerned with nothing; the metrics give its advance under
the two characters. The layout model takes a selector with the character before it, and a selector no variant takes
has no width (`site/js/core/layout.js`).

| Family | Variant | What it is | In styles |
|---|---|---|---|
| sqa-font | "×︀", "−︀" | Trebuchet 2010's, on its widths, 0.025 em narrower; the plain × and − are Symbol's design, which the papers print far more often | ×: Regular; −: all but BoldItalic |
| sqa-font | "•︀" | Symbol's bullet, which History's schemes print (2,630 times, against 712 Trebuchet 2010 bullets in every course's papers): the plain • stays Trebuchet 2010's (`SYMBOL_VARIANTS`), so every course draws its bullets as before; the converter does not give a Symbol bullet the selector yet (AH Mathematics' marking points print "•1" in Symbol, and the selector split some into formulas: [known-issues/reading.md](known-issues/reading.md)) | Regular, Bold, Italic |
| sqa-font | "✓︀", "✗︀" | Wingdings 2's, which some schemes print (about 1,270 ticks and 1,430 crosses). The plain ✓ and ✗ are Wingdings', the schemes' most printed (about 4,250 and 1,850), thicker than these: the two designs alternate by year, even within a course | all |
| sqa-font | "✓︁", "✗︁" | Zapf Dingbats', U+FE01, which the question papers print (about 280 and 26) and the builder's answer grid page follows. Heavier than either of the schemes' | all |
| sqa-font | "·︀" | A raised full stop, which the papers print for a decimal point now and then: the middle dot on a full stop's advance | all |
| sqa-font | "°︀" | A house paper's degree sign: Trebuchet MS's ring scaled to the larger size and lower place Trebuchet 2010 prints it (`DEGREE`); the plain ° is Trebuchet MS's, for the schemes' Trebuchet MS | all |
| sqa-serif | "=︀", "+︀", "×︀", "/︀", "±︀" | The heavier signs the 2012-2015 schemes' Times New Roman prints (a later design than the 1998 one traced: set lower, at the maths axis, with thicker strokes; its slash wider; its ± on the baseline): bars, a cross and a slanted bar drawn to the measures in `HEAVY_SIGNS` (`heavy_signs`), no outline of the print's read | ±: Regular and Italic; the others all |

The converter gives a scheme's Times sign its variant where its ink starts as low as the heavier design's (`HEAVY` in
`pipeline/structure/runs.ts`), its slash where its ink is as wide (`HEAVY_WIDE`). How the editor treats a variant is in
[site/editor.md](site/editor.md).

## Spacing sqa-font does not follow

- Some figures' labels print on other spacing: a program that set them on the font's older kerning table, Trebuchet
  MS's (Higher Graphic Communication 2024 Q3's cooker hood: "TO" −0.055 em, "WA" −0.088). The converter's spacing check
  flags each such pair; the site sets it as sqa-font does. Only where that makes the label run into its drawing does a
  `corrections.json` entry give the word a tracking of its own
  ([courses/adding_a_course.md](courses/adding_a_course.md#4-conversion)).
- Text printed with kerning turned off is set so: InDesign's kerning "0" (drawings' titles and labels) found per
  paragraph, from its pairs sqa-font kerns printed at their advances, and Word's (which sets Trebuchet MS unkerned
  unless told to) per document. The paragraph's `kern` is 0 and the site leaves sqa-font's pairs out
  ([format.md](format.md)).

## Underlines

The papers' underlines are the font's own (Word and InDesign draw them from its `post` table), so each family carries
the underline the papers print under its text, bold or not (`UNDERLINE` in `tools/sqa_font.py`; the format stores the
stroke's top and thickness): sqa-font and sqa-scheme Trebuchet MS's, its centre 0.163 em under the baseline and 0.065
em thick, bold 0.179 and 0.098 (2,381 and 586 printed underlines in 477 and 159 documents, Trebuchet 2010's 31 alike);
sqa-serif Times's, 0.134 and 0.049, bold 0.157 and 0.093 (868 and 145). sqa-code has none: the papers underline too
little code to measure. Chromium places an underline by its own rule unless told to take the font's: `piece.js` sets
`text-underline-position` and `text-decoration-thickness` to `from-font` on an underlined run, but sqa-code's (a font
with none draws a hairline on the baseline). Before (2026-11-05), every underline sat about a stroke's width under its
print (N5 Applications 2026 P2 MS Q6's reference table).

## Who reads the fonts

| Reader | What it takes |
|---|---|
| `site/js/core/fontmetrics.js`, `layout.js` | `site/fonts/metrics.json`: per face (`Regular` … `BoldItalic` sqa-font's, `SchemeRegular` … sqa-scheme's, `CodeRegular` … sqa-code's, `SerifRegular` … sqa-serif's) its `upem`, `ascent`, `descent`, every character's advance (`adv`, a variant under its two characters) and the kerning pairs (`kern`), in font units. The layout model measures text with them |
| `pipeline/core/site.ts` | The same metrics, loaded once, so the converter places and measures text exactly as the site draws it (`hasChar`: whether sqa-font has a character) |
| `site/build.py` | The WOFF2 files into `build/fonts/`, the metrics into `app.js` |
| `tools/mathjax_glyphs.py` | sqa-font's digits and circled numbers, the traced Times New Roman and Symbol, for `shared/mathjax/glyphs.json` |
| `tools/glyph_compare.py` | The traces against their sources |

## After a rebuild

1. `.venv/bin/python tools/sqa_font.py --check` first, and look at every changed width and lost pair; then the build.
2. `.venv/bin/python tools/mathjax_glyphs.py`: the formulas' digits are sqa-font's.
3. `.venv/bin/python -m pytest tools/tests` and `npm test`.
4. A partial convert and compare of a few courses ([converter/overview.md](converter/overview.md#checking-a-change)):
   the converter's layout and look checks measure with these fonts.
5. `export-site` and a site build for the site to carry them.

## Checking

- `.venv/bin/python tools/glyph_compare.py [comparison…]` renders each traced family and its source at one origin and
  measures them: `dist` (how far the outlines get apart), `ink` (the share of ink only one draws) and both advances. A
  character is flagged past the traces' limits (`TRACED`: `dist` 0.0015 em, about 3 units, `ink` 1%) or with advances
  more than `ADV_TOL` (0.001 em) apart; one the trace lacks is listed as missing. It writes the review page's Glyphs
  tab (`tools/devsite/glyphs/`, not in git): each family's characters, the source filled and the trace outlined over
  it, with how often the questions use each.
- `tools/tests/test_fonts.py` (`.venv/bin/python -m pytest tools/tests`): the metrics are the fonts' own (variants
  included), every style and its WOFF2 hold the same characters, sqa-code is fixed-width on sqa-font's baselines,
  sqa-serif sits on them on Times New Roman's widths, no name is another's and embedding is unrestricted, a circled
  number encloses its digits.
- `node pipeline/tools/fontcheck.ts`: nothing of the papers' fonts on the site (above).

## Pitfalls

- New papers bring new kerning pairs and widths: a new course's papers change sqa-font, and every course's layout
  measures with it. Rebuild, then read the `--check` changes before trusting the checks.
- A harvest kept in `cache/fonts/` is read again only when `HARVEST_VERSION` (or `SERIF_HARVEST_VERSION`) changes: a
  change to what a harvest reads must bump it.
- The converter asks sqa-font what it has (`hasChar`): a character printed in Symbol that sqa-font lacks starts a
  formula (`pipeline/maths/formulas.ts`), and a lookalike sqa-font lacks is read as the character it looks like
  (`pipeline/structure/runs.ts`). Adding a character to sqa-font changes what is read as maths: convert every course
  after.
- The installed copies must be the versions `shared/vocabulary.json` hashes, or the run stops; `tools/fonts.py`
  and `pipeline/core/fonts.ts` look in their own lists of folders.

## Decisions

- **Designs, never files.** Every font is traced from images of a design first sold before 2001; no outline of a
  font program goes in, and Trebuchet 2010 itself is never traced.
- **Text in the face it was printed in**, where the site has it: Courier and Consolas code in sqa-code, Times in
  sqa-serif, Trebuchet MS in sqa-scheme. A re-set document's other text (an old paper's serif) is set in sqa-font on
  purpose.
- **An unknown face is a drawing.** Text in a face the site has nothing like is drawn into its figure; a face many
  papers use could be added as a font, but only a design old enough to trace (not Calibri).
- **Old Higher Mathematics 2010 and 2011's tick is drawn as Wingdings'.** Those schemes print 322 ticks in a font with
  no name left in the PDF, on a 1 em advance, and none of the installed fonts has that shape, so it cannot be traced.
  They are the right character, set about 0.19 em higher than printed (2 to 3 pt), which harms nothing.
- **The site holds nothing of the originals;** the repository may refer to them by name, and installed copies may be
  used by the tools and the run, each listed with its hash.
