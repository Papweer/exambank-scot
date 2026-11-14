# The fonts

The site's font families, sqa-font, sqa-scheme, sqa-code and sqa-serif: what each draws, why they are traced from images
of the designs the papers print, how they are traced and built, who reads them, and how they are checked.
`tools/sqa_font.py` writes them into `site/fonts/` from the traces `tools/trace_font.py` makes.

Contents:

- [The families](#the-families)
- [Why traced](#why-traced)
- [What of the papers' fonts the project holds](#what-of-the-papers-fonts-the-project-holds)
- [The sources](#the-sources)
- [Tracing](#tracing)
- [Building](#building)
- [Signs printed at two widths](#signs-printed-at-two-widths)
- [Spacing sqa-font does not follow](#spacing-sqa-font-does-not-follow)
- [Underlines](#underlines)
- [Who reads the fonts](#who-reads-the-fonts)
- [After a rebuild](#after-a-rebuild)
- [Checking](#checking)
- [Pitfalls](#pitfalls)
- [Decisions](#decisions)

## The families

| Family | Design | Draws | In a question |
|---|---|---|---|
| `sqa-font` | Trebuchet MS's shapes (1998) on Trebuchet 2010's widths and kerning, measured from the papers | Every question's and scheme's text; Symbol's signs and Greek in text; ticks, boxes and dingbats | any text run |
| `sqa-scheme` | sqa-font's drawings on Trebuchet MS's printed widths, unkerned | What a document prints in Trebuchet MS: nearly every scheme, the 2014-2015 papers | `{"font": "scheme"}` |
| `sqa-code` | Courier New's, cut to sqa-font's characters, on its vertical metrics | Program listings | `{"font": "code"}` |
| `sqa-serif` | Times New Roman's, made alike, on its widths, kerned as the papers kern their Times | Printed Times drawn as printed | `{"font": "serif"}` |

Each has Regular, Bold, Italic and BoldItalic, the same characters, as TrueType and WOFF2, on a 2048-unit em with the
same vertical metrics, so all sit on one baseline.

Text in a face none draws, not its document's body, is drawn into its figure (`DRAWN_TEXT`). Formulas are drawn by
MathJax with the papers' glyphs (`shared/mathjax/glyphs.json`, `tools/mathjax_glyphs.py`).

## Why traced

A font file is a program, protected wherever the site is read. A typeface's design is not protected in the US, and in
the UK for 25 years from the end of the year fonts of it were first sold (CDPA s.55). So the fonts copy designs, never
files: every source is a design first sold before 2001, rendered as an image and traced into new outlines. Trebuchet
2010, the papers' face since 2016, is protected in the UK to the end of 2035: nothing is traced from it, though its
widths and kerning are measured facts. Calibri (2007) is protected to the end of 2032, so it cannot be traced.

No name in the fonts is another's. Embedding is unrestricted (`fsType` 0). Going live needs no font licence.

## What of the papers' fonts the project holds

- **The site holds nothing of them:** no font file, outline or name outside question content. `node
  pipeline/tools/fontcheck.ts [--build]` (part of `npm test`) searches for the face table's names and fails on any.
- **The tools and the run may use installed copies**, to trace and to read outline characters. Each the run uses is
  listed with its hash in `vocabulary.json` `references.files`; `pipeline/core/fonts.ts` stops on one missing or of
  another version.
- **Nothing extracts fonts from the PDFs.** Glyphs a PDF cannot name are named by shape.
- Figures are drawn from the papers' pages, text as outlines: a reproduction of the papers, not a font.

## The sources

`FAMILIES` in `tools/trace_font.py`:

| Family | Source | For |
|---|---|---|
| `trebuchet` | Trebuchet MS 1.22, Core fonts (1998) | sqa-font's letters, digits and punctuation |
| `courier` | Courier New 2.82, Core fonts (1998) | sqa-code |
| `times` | Times New Roman, Core fonts (1998) | sqa-serif; MathJax's letters |
| `symbol` | Symbol (1989) | Signs, Greek and arrows; MathJax's operators and brackets |
| `wingdings`, `wingdings2` | Wingdings (1990), Wingdings 2 | ✓, ✗, boxes, ★ ⧫, ⬟, ⌀ |
| `mtextra` | MT Extra | ℝ ℤ ℚ ℕ ℂ, ⋯, ∓, ⇄ … |
| `arial` | Arial | ► |
| `dingbats` | ITC Zapf Dingbats (1978), URW's drawing | ✓ and ✗ as question papers print them |

The Core fonts' files go in `cache/font_sources/corefonts/` (not in git): `trebuc32.exe`, `courie32.exe`, `times32.exe`
from SourceForge's corefonts, unpacked with `cabextract -d <folder> <file>.exe`. Others are installed copies, in
`fonts.SYSTEM_DIRS`. A symbol-encoded font is read through its code table (`tools/symbols.py`, `MTEXTRA_MORE`). Each
family is traced for every character in `KEEP`'s blocks.

## Tracing

`tools/trace_font.py`: FreeType renders each character unhinted at `PX_PER_UNIT`. Its ink goes to potrace, whose curves
fontTools turns into TrueType's within `MAX_ERR`, on the source's advance. No outline data is read. potrace's curve
tolerance (`-O`, 1 pixel, half a font unit) and `MAX_ERR` (1 unit) keep the traces as near their sources as
`glyph_compare.py` measures, with two fifths fewer points than at 0.2 and 0.25 (the fonts a third smaller). Traces are
`shared/fonts/traced/<family>-<Style>.ttf`, in git.

```
.venv/bin/python tools/trace_font.py                    # every family
.venv/bin/python tools/trace_font.py symbol mtextra     # those named
.venv/bin/python tools/trace_font.py --pilot            # a few characters, for a first look
```

A glyph changed by hand: change it in FontForge, save to the same file, and list it in `traced/edited.json` (`{family:
{style: "characters"}}`), which a new trace keeps. Drawing a letter to look like Trebuchet 2010's would copy a protected
design: change it to your own eye.

## Building

```
.venv/bin/python tools/sqa_font.py            # the families, site/fonts/metrics.json, shared/fonts/sqa-font-sources.json
.venv/bin/python tools/sqa_font.py --check    # what would change, nothing written
.venv/bin/python tools/sqa_font.py --exported # only from the papers of the courses on the site
```

Every build reads the papers for widths and kerning, so a plain build takes in every course on disk. To change a glyph
alone, use `--exported`. A course's papers joining the font is a decision of its own, as their kerning moves text in
every course.

The papers are read once each (`harvest`), but supplementary sheets, plus `shared/font_sources/`, kept in
`cache/fonts/`. A Symbol glyph the text layer cannot name is named by shape (`symbol_keys`), only to count prints. Same
sources, same bytes (`STAMP`).

**Where each character of sqa-font comes from** (`sqa-font-sources.json`):

| Source | What |
|---|---|
| `2010` | Printed in Trebuchet 2010: Trebuchet MS's trace on its advance, the difference shared between side bearings |
| `ms` | Trebuchet MS's trace on its own advance |
| `symbol` | Symbol's, for symbols the papers take from it, unless printed more in Trebuchet 2010. Construct pieces stay out: the converter reads a Symbol character sqa-font lacks as a formula's |
| `dingbats`, `mtextra`, `wingdings`, `wingdings2`, `arial` (`EXTRAS`) | What neither has |
| `derived` | Drawn as another (`DERIVED`), or an empty fixed space of InDesign's width (`FIXED_SPACES`) |
| `made` | Drawn from the style's glyphs: `CIRCLED`, scripts, `FRACTIONS`, ﬀ ﬃ ﬄ, lines, `EQUILIBRIUM` arrows, `BARS` dashes, `REGISTERED` |

A made glyph's width is Trebuchet 2010's where printed, else its construction's. Every style has the same characters, or
the build stops naming it.

**Kerning** is the papers' letter gaps in Trebuchet 2010, kept where occurrences agree (`KERN_AGREE`, `KERN_MIN`); a
pair printed once when kerned `KERN_ONE`. Pairs with a space are not read. A pair reaches every character with its
glyph. A style printed unkerned gives no gaps (`unkerned()`, the converter's `docKern()` thresholds).

**sqa-scheme** is sqa-font's records on the advances Trebuchet MS prints (`build_scheme`, `harvest_ms`, `MS_SEEN`).
Trebuchet MS differs from 2010 letter by letter, so no tracking fits one in the other. No kerning. What is left is
Word's own placing (`WORD_TOL`, `DRIFT`).

**Vertical metrics** are the layout's, `ASCENT` and `DESCENT`, the same for typo, hhea and win, so a baseline sits alike
in every browser.

**sqa-code** is the traced Courier New cut to sqa-font's characters, every advance 0.6 em, deriving what it lacks
(`derive_cut`). **sqa-serif** is the traced Times New Roman made alike (`CUTS`), with the kerning of the papers' kerned
Times (`harvest_serif`, `SERIF_SEEN`, `SERIF_AGREE`, `SERIF_ONE`, `SERIF_SPACE`). MathType's spacing is no kerning, and
Word schemes are unkerned and not read.

## Signs printed at two widths

A sign the papers print at two widths is two characters: the plain one, and it with U+FE00 (`VARIANT`, `TWO_WIDTHS`).
Each variant is its own glyph, reached through a format 14 cmap, kerned with nothing, its advance under the two
characters.

| Family | Variant | What it is | In styles |
|---|---|---|---|
| sqa-font | "×︀", "−︀" | Trebuchet 2010's; plain are Symbol's, printed far more | ×: Regular; −: all but BoldItalic |
| sqa-font | "•︀" | Symbol's bullet (`SYMBOL_VARIANTS`); the converter does not give it yet ([known-issues/reading.md](known-issues/reading.md)) | Regular, Bold, Italic |
| sqa-font | "✓︀", "✗︀" | Wingdings 2's; plain are Wingdings' | all |
| sqa-font | "✓︁", "✗︁" | Zapf Dingbats' (U+FE01), as question papers and the answer grid print | all |
| sqa-font | "·︀" | A raised full stop on a full stop's advance | all |
| sqa-font | "°︀" | Trebuchet MS's ring at Trebuchet 2010's size and place (`DEGREE`); plain for Trebuchet MS | all |
| sqa-serif | "=︀", "+︀", "×︀", "/︀", "±︀" | The heavier signs of the 2012-2015 schemes' Times, drawn to `HEAVY_SIGNS` (`heavy_signs`) | ±: Regular, Italic; others all |

The converter gives a Times sign its variant by `HEAVY` and `HEAVY_WIDE` (`structure/runs.ts`).

## Spacing sqa-font does not follow

- Some figures' labels print on other spacing. The spacing check flags each pair; the site sets it as sqa-font does.
  Only where a label then runs into its drawing does a correction track the word.
- Text printed with kerning off is set so: InDesign's found per paragraph, Word's per document (`kern: 0`).

## Underlines

The papers' underlines are the font's own, so each family carries what the papers print under its text (`UNDERLINE`):
sqa-font and sqa-scheme Trebuchet MS's, sqa-serif Times's. sqa-code has none. `piece.js` sets `text-underline-position`
and `text-decoration-thickness` to `from-font`, but for sqa-code's (a font with none draws a hairline on the baseline).

## Who reads the fonts

| Reader | What it takes |
|---|---|
| `site/js/core/fontmetrics.js`, `layout.js` | `site/fonts/metrics.json` ([site/rendering.md](site/rendering.md#metrics-fontmetricsjs)) |
| `pipeline/core/site.ts` | The same, so the converter measures as the site draws (`hasChar`) |
| `site/build.py` | WOFF2 into `build/fonts/`, metrics into `app.js` |
| `tools/mathjax_glyphs.py` | sqa-font's digits and circled numbers, traced Times and Symbol |
| `tools/glyph_compare.py` | Traces against sources |

## After a rebuild

1. `tools/sqa_font.py --check`, reading every changed width and lost pair; then the build.
2. `tools/mathjax_glyphs.py`.
3. `.venv/bin/python -m pytest tools/tests` and `npm test`.
4. A partial convert and compare of a few courses ([converter/overview.md](converter/overview.md#checking-a-change)).
5. `export-site` and a site build.

## Checking

- `.venv/bin/python tools/glyph_compare.py [comparison…]` measures each family against its source: `dist`, `ink`,
  advances. Flagged past `TRACED` or `ADV_TOL`. It writes the review page's Glyphs tab (`tools/devsite/glyphs/`, not in
  git).
- `tools/tests/test_fonts.py`: metrics are the fonts' own, styles hold the same characters, sqa-code is fixed-width,
  sqa-serif on Times's widths, no name another's, embedding unrestricted, a circled number encloses its digits.
- `fontcheck.ts`.

## Pitfalls

- A new course's papers change sqa-font, and every course measures with it. Read `--check` before trusting the checks.
- A harvest is read again only when `HARVEST_VERSION` or `SERIF_HARVEST_VERSION` changes: bump it when what it reads
  changes.
- `hasChar`: a Symbol character sqa-font lacks starts a formula, and a lookalike it lacks is read as what it looks like.
  Adding a character changes what is read as maths: convert every course after.
- The installed copies must be the hashed versions. `tools/fonts.py` and `pipeline/core/fonts.ts` have their own folder
  lists.

## Decisions

- **Designs, never files.** Trebuchet 2010 itself is never traced.
- **Text in the face it was printed in**, where the site has it. A re-set document's other text is sqa-font on purpose.
- **An unknown face is a drawing.** A common one could be added, only if old enough to trace.
- **Old Higher Mathematics 2010 and 2011's tick is drawn as Wingdings'**: its font's shape is on no installed font, so
  it cannot be traced. The right character, set a little higher than printed.
- **The site holds nothing of the originals;** the repository may name them, and tools may use hashed copies.
