# The fonts

The site uses four font families: `sqa-font`, `sqa-scheme`, `sqa-code`, and `sqa-serif`. `tools/trace_font.py` traces glyph outlines from bitmap renders of legacy typefaces, and `tools/sqa_font.py` builds the final font files and metrics into `site/fonts/`.

Contents:

- [The families](#the-families)
- [Typed Urdu and Chinese](#typed-urdu-and-chinese)
- [What is traced](#what-is-traced)
- [Paper fonts in the project](#paper-fonts-in-the-project)
- [Font sources](#font-sources)
- [Tracing](#tracing)
- [Building](#building)
- [Signs printed at two widths](#signs-printed-at-two-widths)
- [Spacing sqa-font does not follow](#spacing-sqa-font-does-not-follow)
- [Underlines](#underlines)
- [Who reads the fonts](#who-reads-the-fonts)
- [Checking](#checking)
- [Pitfalls](#pitfalls)

## The families

| Family | Design | Draws | In a question |
|---|---|---|---|
| `sqa-font` | Trebuchet MS shapes (1998) on Trebuchet 2010 widths and kerning, measured from the papers | Question and marking-scheme text; Symbol signs and Greek letters in text; ticks, boxes, and dingbats | any text run |
| `sqa-scheme` | `sqa-font` outlines on Trebuchet MS printed widths, unkerned | Text printed in Trebuchet MS, including most marking schemes and the 2014–2015 papers | `{"font": "scheme"}` |
| `sqa-code` | Courier New outlines trimmed to `sqa-font`'s character set on `sqa-font`'s vertical metrics | Program listings | `{"font": "code"}` |
| `sqa-serif` | Times New Roman outlines trimmed to the same character set (`CUTS`), on Times widths and kerned to match Times in the papers | Printed Times text | `{"font": "serif"}` |

Each family provides Regular, Bold, Italic, and BoldItalic styles with identical character sets, exported as TrueType and WOFF2. All four families share a 2048-unit em and identical vertical metrics so mixed styles align on a single baseline.

When a figure uses a typeface other than its document body that none of these families cover, the pipeline draws that text directly into the figure (`DRAWN_TEXT`). MathJax renders formulas using glyph data built by `tools/mathjax_glyphs.py` in `shared/mathjax/glyphs.json`.

## Typed Urdu and Chinese

The papers' Urdu and Chinese are stored as drawings, so no family above holds either script. What a person types in them uses three published fonts, all under the SIL Open Font License, which `script_fonts` in `site/build.py` copies from their packages:

| Font | Draws |
|---|---|
| Noto Nastaliq Urdu | Arabic letters |
| LXGW WenKai | Chinese, and Japanese kana |
| LXGW WenKai TC | The Traditional characters LXGW WenKai lacks |

`SCRIPT_FONTS` lists them in the order a character is looked for, and `SCRIPTS_HELD` the characters taken from them. No italic is slanted.

## What is traced

Each source typeface is rendered as a bitmap and traced into new outlines rather than copied from a font file. Nothing is traced from Trebuchet 2010 or Calibri; instead, `sqa-font` measures Trebuchet 2010's advance widths and kerning directly from the papers. None of the generated fonts reuse third-party names, and all set unrestricted embedding (`fsType` 0).

## Paper fonts in the project

The published site holds none of the papers' fonts—no font files, outlines, or typeface names outside question content. Running `node pipeline/tools/fontcheck.ts` (with `--build` for the build only, or a build's folder; `site/publish.py` runs it on the build it uploads) scans for names from the face table and fails if any appear. Figures render directly from the paper pages with text converted to outlines, reproducing the page rather than embedding a font.

The tracing tools and conversion pipeline may read locally installed copies of fonts to render bitmaps and identify outline characters. `vocabulary.json` lists each required file and its hash under `references.files`, and `pipeline/core/fonts.ts` stops if a file is missing or does not match. No tool extracts font data from PDFs; when a PDF cannot name a glyph, the pipeline identifies it by shape.

## Font sources

`FAMILIES` in `tools/trace_font.py` maps each traced family to its source typeface:

| Family | Source | Used for |
|---|---|---|
| `trebuchet` | Trebuchet MS 1.22, Core fonts (1998) | `sqa-font` letters, digits, and punctuation |
| `courier` | Courier New 2.82, Core fonts (1998) | `sqa-code` |
| `times` | Times New Roman, Core fonts (1998) | `sqa-serif`; MathJax letters |
| `symbol` | Symbol (1989) | Signs, Greek letters, and arrows; MathJax operators and brackets |
| `wingdings`, `wingdings2` | Wingdings (1990), Wingdings 2 | ✓, ✗, boxes, ★ ⧫, ⬟, ⌀ |
| `mtextra` | MT Extra | ℝ ℤ ℚ ℕ ℂ, ⋯, ∓, ⇄ … |
| `arial` | Arial | ► |
| `dingbats` | ITC Zapf Dingbats (1978), URW drawing | ✓ and ✗ as printed in question papers |

Place the Microsoft Core Fonts archives (`trebuc32.exe`, `courie32.exe`, and `times32.exe` from SourceForge's corefonts project) in `cache/font_sources/corefonts/` (untracked by git), and unpack each with `cabextract -d <folder> <file>.exe`. The remaining sources come from installed system fonts located in `fonts.SYSTEM_DIRS`. Symbol-encoded fonts are mapped through code tables (`tools/symbols.py` and `MTEXTRA_MORE`), and each family is traced across all characters in the Unicode blocks listed in `KEEP`.

## Tracing

`tools/trace_font.py` uses FreeType to render each character unhinted at `PX_PER_UNIT` and passes the bitmap to `potrace` with a curve tolerance (`-O`) of 1 pixel (half a font unit). `fontTools` converts the resulting curves into TrueType outlines within `MAX_ERR` (1 unit) using the source font's advance width, and writes the output to `shared/fonts/traced/<family>-<Style>.ttf` in git.

You can trace all families, specific families, or a small sample:

```sh
.venv/bin/python tools/trace_font.py                    # trace every family
.venv/bin/python tools/trace_font.py symbol mtextra     # trace named families
.venv/bin/python tools/trace_font.py --pilot            # trace a few characters for inspection
```

To adjust a glyph by hand, edit it in FontForge, save over the same traced TTF file, and add the character to `traced/edited.json` under `{family: {style: "characters"}}` so future trace runs preserve your change.

## Building

Run `tools/sqa_font.py` to generate the font files, `site/fonts/metrics.json`, and `shared/fonts/sqa-font-sources.json`:

```sh
.venv/bin/python tools/sqa_font.py            # build families, metrics, and source map
.venv/bin/python tools/sqa_font.py --check    # show what would change without writing
.venv/bin/python tools/sqa_font.py --exported # harvest only from courses on the site
```

Every build reads the papers for widths and kerning, so a plain build scans every course on disk while `--exported` restricts the scan to courses published on the site. The `harvest` step reads each paper once (excluding supplementary sheets) along with `shared/font_sources/` and caches the results in `cache/fonts/`. When the text layer cannot name a Symbol glyph, `symbol_keys` identifies it by shape solely to count appearances; builds are deterministic across identical inputs (`STAMP`).

`sqa-font-sources.json` records where each character in `sqa-font` originates:

| Source | Description |
|---|---|
| `2010` | Printed in Trebuchet 2010: uses the traced Trebuchet MS outline on Trebuchet 2010's advance width, splitting the width difference evenly between the side bearings |
| `ms` | Uses the traced Trebuchet MS outline on its own advance width |
| `symbol` | Uses the traced Symbol outline for symbols the papers take from Symbol, unless printed more often in Trebuchet 2010; construct pieces are excluded because the converter treats missing Symbol characters as formula elements |
| `dingbats`, `mtextra`, `wingdings`, `wingdings2`, `arial` (`EXTRAS`) | Fills characters absent from both Trebuchet MS and Symbol |
| `derived` | Reuses another glyph's outline (`DERIVED`) or inserts an empty fixed-width space matching InDesign's width (`FIXED_SPACES`) |
| `made` | Constructed from the style's glyphs: `CIRCLED`, scripts, `FRACTIONS`, `ﬀ ﬃ ﬄ`, lines, `EQUILIBRIUM` arrows, `BARS` dashes (upright in every style, as Trebuchet 2010 prints its italic ones), and `REGISTERED` |

A constructed glyph takes Trebuchet 2010's advance width when printed in the papers, or its constructed width otherwise. If the four styles do not match character for character, the build aborts and names the mismatch.

Kerning for `sqa-font` comes from letter-pair gaps measured in Trebuchet 2010 across the papers. Pairs are kept when occurrences meet `KERN_AGREE` and `KERN_MIN`, or for single occurrences meeting `KERN_ONE`, while pairs containing a space are ignored. Each kerning pair reaches every character sharing that glyph, and styles printed unkerned receive no gaps (`unkerned()`, matching the converter's `docKern()` thresholds).

`sqa-scheme` places `sqa-font` outlines on the advance widths printed by Trebuchet MS (`build_scheme`, `harvest_ms`, `MS_SEEN`) with no kerning. Its dashes are Trebuchet MS's own, which sit inside their advances, in place of `sqa-font`'s `BARS`. Because Trebuchet MS differs from Trebuchet 2010 letter by letter, uniform tracking cannot fit one into the other, leaving only Word's own layout placement (`WORD_TOL`, `DRIFT`).

All four families copy the layout's `ASCENT` and `DESCENT` values into the `typo`, `hhea`, and `win` metric tables for consistent cross-browser baselines.

`sqa-code` trims the traced Courier New outlines to `sqa-font`'s character set, assigns every glyph a 0.6 em advance, and derives missing glyphs (`derive_cut`). `sqa-serif` trims the traced Times New Roman outlines the same way (`CUTS`) and applies kerning measured from kerned Times text in the papers (`harvest_serif`, `SERIF_SEEN`, `SERIF_AGREE`, `SERIF_ONE`, `SERIF_SPACE`). MathType spacing is excluded from kerning, and unkerned Word marking schemes are not read.

## Signs printed at two widths

Signs that appear at two widths in the papers are split into two characters: the plain codepoint, and the codepoint followed by `U+FE00` (`VARIANT`, `TWO_WIDTHS`). Each variant maps to its own unkerned glyph through a format 14 `cmap` subtable, with its advance recorded under the two-character sequence.

| Family | Variant | Description | Styles |
|---|---|---|---|
| `sqa-font` | `"×︀"`, `"−︀"` | Trebuchet 2010 outlines; the plain characters use Symbol outlines, which appear far more often | `×`: Regular; `−`: all except BoldItalic |
| `sqa-font` | `"•︀"` | Symbol's bullet (`SYMBOL_VARIANTS`), which the converter does not emit yet (see [known-issues/reading.md](known-issues/reading.md)) | Regular, Bold, Italic |
| `sqa-font` | `"✓︀"`, `"✗︀"` | Wingdings 2 outlines; the plain characters use Wingdings. Bold and BoldItalic thicken both designs, on the same widths, as Word strokes a bold one (`STROKED`, `STROKE` in `tools/trace_font.py`) | all |
| `sqa-font` | `"✓︁"`, `"✗︁"` | Zapf Dingbats outlines (`U+FE01`), matching question papers and the answer grid; the same in Bold, as printed | all |
| `sqa-font` | `"·︀"` | Raised full stop on a full stop's advance width | all |
| `sqa-font` | `"°︀"` | Trebuchet MS's ring scaled and positioned to match Trebuchet 2010 (`DEGREE`); the plain character uses Trebuchet MS | all |
| `sqa-serif` | `"=︀"`, `"+︀"`, `"×︀"`, `"/︀"`, `"±︀"` | Heavier signs from Times in the 2012–2015 marking schemes, drawn to `HEAVY_SIGNS` (`heavy_signs`) | `±`: Regular, Italic; others: all |

For Times signs, the converter selects the heavy variant using `HEAVY` and `HEAVY_WIDE` in `structure/runs.ts`.

## Spacing sqa-font does not follow

Some figure labels in the papers print with non-standard spacing. The spacing check flags those pairs, while the site sets them using `sqa-font`'s spacing unless a label would run into its drawing, in which case a correction tracks the word. Text printed with kerning disabled—detected per paragraph in InDesign and per document in Word—is rendered with `kern: 0`.

## Underlines

Each family carries the underline metrics (`UNDERLINE`) that match how the papers underline that typeface: `sqa-font` and `sqa-scheme` use Trebuchet MS's values, `sqa-serif` uses Times's, and `sqa-code` omits underline metrics. `piece.js` sets `text-underline-position` and `text-decoration-thickness` to `from-font` for all families except `sqa-code`, because a font lacking underline metrics draws a hairline on the baseline.

## Who reads the fonts

| Reader | What it reads |
|---|---|
| `site/js/core/fontmetrics.js`, `site/js/core/layout.js` | `site/fonts/metrics.json` (see [site/rendering.md](site/rendering.md#metrics-fontmetricsjs)) |
| `pipeline/core/site.ts` | `site/fonts/metrics.json`, so the converter measures text as the site draws it (`hasChar`) |
| `site/build.py` | WOFF2 files into `build/fonts/` and metrics into `app.js` |
| `tools/mathjax_glyphs.py` | `sqa-font` digits and circled numbers, plus traced Times and Symbol fonts |
| `tools/glyph_compare.py` | Traced fonts against their source fonts |

## Checking

- Run `.venv/bin/python tools/glyph_compare.py [comparison…]` to compare each family against its source (`dist`, `ink`, and advance widths), flag glyphs past `TRACED` or `ADV_TOL`, and write the review page's Glyphs tab under `tools/devsite/glyphs/` (untracked by git).
- `tools/tests/test_fonts.py` verifies that metrics match the font tables, styles share the same characters, `sqa-code` is fixed-width, `sqa-serif` uses Times widths, no third-party font names remain, embedding is unrestricted, and circled numbers enclose their digits.
- `pipeline/tools/fontcheck.ts` checks the site and build output for forbidden font names.

## Pitfalls

- Adding a new course's papers changes `sqa-font`, which alters layout measurements across every course.
- Cached harvests are reused unless `HARVEST_VERSION` or `SERIF_HARVEST_VERSION` changes, so bump the relevant constant whenever you change what the harvest reads.
- The converter uses `hasChar` to classify symbols. A Symbol character missing from `sqa-font` starts a formula, and a missing lookalike falls back to what it looks like, so adding a character to `sqa-font` changes what gets parsed as math and requires reconverting every course.
- Installed system font copies must match the hashed versions in `vocabulary.json`. Note that `tools/fonts.py` and `pipeline/core/fonts.ts` maintain separate system folder lists.
