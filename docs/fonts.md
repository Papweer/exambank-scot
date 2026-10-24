# The fonts

Three families, written into `site/fonts/` by `tools/sqa_font.py`: `sqa-font`, the text of every question and marking
scheme; `sqa-code`, its code family (a program's listing, a run `{"font": "code"}`); and `sqa-serif`, what a paper in
the house font prints in Times (a run `{"font": "serif"}`: Computing Science's 2014-2017 code, flowcharts and mock web
pages, drawn as printed, the user's choice). Text in a face none of them draws (Calibri, Arial, Helvetica Neue, a
display face) that is not its document's body is drawn into its figure as printed, not set as text (the user,
2026-10-23); Calibri (2007) is protected in the UK until 2032, so it cannot be traced.
All are traced from images of the designs the papers print, so no font program of anyone else's is in them;
sqa-font's widths and kerning are measured from the papers, the others' are their designs' (the papers print them
so). The layout model measures text with their metrics (`site/fonts/metrics.json`), MathJax draws a formula's digits
from sqa-font, its letters from the traced Times New Roman and its operators, brackets and upright Greek from the
traced Symbol (`shared/mathjax/glyphs.json`).

## Why traced

A font file is a program, protected wherever the site is read; a typeface's design is protected in the US not at
all, and in the UK until 25 years after fonts of it were first sold (CDPA s.55). So the fonts copy designs, never
files: every source is a design first sold before 2001, rendered as an image and traced into new outlines. The papers'
own face since 2016, Trebuchet 2010, is a redrawing first sold in 2010, protected in the UK until 2036: nothing is
traced from it, and sqa-font draws Trebuchet MS's shapes on its widths and kerning (measured facts). No name in the
fonts is another's (no Microsoft, Monotype, Trebuchet, Courier or Times), their embedding is unrestricted
(`tools/tests/test_fonts.py`). Going live: `docs/site.md`.

## The sources (`tools/trace_font.py`, `FAMILIES`)

| family      | source                                                         | for                                                |
|-------------|----------------------------------------------------------------|----------------------------------------------------|
| `trebuchet` | Trebuchet MS 1.22, Microsoft's Core fonts for the Web (1998)  | sqa-font's letters, digits and punctuation         |
| `courier`   | Courier New 2.82, the Core fonts for the Web (1998)            | sqa-code                                           |
| `times`     | Times New Roman 2.82, the Core fonts for the Web (1998; 1932) | sqa-serif                                          |
| `symbol`    | Symbol (Monotype, 1989)                                        | ×, −, ±, Greek, arrows in text; MathJax's operators |
| `wingdings` | Wingdings (1990)                                               | crosses, boxes, bullets, ★ ⧫                       |
| `dingbats`  | ITC Zapf Dingbats (1978), URW's drawing of it (D050000L)       | ✓, as the papers print it (`Tick (✓) the box`)     |
| `wingdings2`| Wingdings 2                                                    | ⬟, ⌀                                               |
| `mtextra`   | MathType's MT Extra                                            | ℝ ℤ ℚ ℕ ℂ, ⋯ ⋮, ∓, ∘, ≪ ≫, ⇄ …                     |
| `arial`     | Arial                                                          | ►                                                  |

The Core fonts' files go in `cache/font_sources/corefonts/trebuc/`, `…/courie/` and `…/times/` (not in git):
trebuc32.exe, courie32.exe and times32.exe from the Core fonts for the Web (SourceForge's corefonts project), unpacked
with `cabextract -d <folder> <file>.exe`. The others are the
installed copies (`fonts.SYSTEM_DIRS`). A symbol-encoded font's characters are read through its code table
(`converter/symbols.py`'s, and `MTEXTRA_MORE`). Each family is traced for every character its source has in `KEEP`'s
blocks: Latin, Greek, punctuation, letterlike and number forms, arrows, maths, shapes and dingbats; no Cyrillic,
Armenian, Hebrew or Arabic.

## Tracing (`tools/trace_font.py`)

FreeType renders each character, unhinted, at 2 pixels a font unit of a 2048-unit em (4096 px an em; a glyph FreeType
cannot rasterise that large at half of it, or a quarter, down to a sixteenth: one of Times New Roman's); its ink (coverage over half) goes to potrace, whose cubic
curves fontTools turns into TrueType's quadratic ones within 0.25 units, placed where the image was, on the source's
advance. Nothing of the source's outline data is read. The traces are `shared/fonts/traced/<family>-<Style>.ttf` (in
git), a few minutes for every family:

```
.venv/bin/python tools/trace_font.py                    every family
.venv/bin/python tools/trace_font.py symbol mtextra     those named
```

A glyph changed by hand: open its family's traced file in FontForge, change it, save it as TrueType to the same file,
and list the character in `shared/fonts/traced/edited.json` (`{family: {style: "characters"}}`), which a new trace
keeps as it is. Drawing a letter to look like Trebuchet 2010's would copy that protected design: change it to your own
eye, not to the papers'.

## Building (`tools/sqa_font.py`)

Each character of sqa-font has a source (recorded per style in `shared/fonts/sqa-font-sources.json`):

- `2010`: printed in Trebuchet 2010 in the 2016+ papers: Trebuchet MS's trace on Trebuchet 2010's advance (the most
  common of its letter boxes on the papers' pages), the width it gains or loses shared between its side bearings in
  their proportion;
- `ms`: Trebuchet MS's trace on its own advance, for what the 2010 papers never print;
- `symbol`: Symbol's, for the symbols the papers take from it in text, unless the 2010 papers print the character in
  Trebuchet 2010 more often; its construct pieces stay out (they belong to maths: the converter reads a printed
  character sqa-font lacks as a formula's);
- `dingbats`, `mtextra`, `wingdings`, `wingdings2`, `arial`: what neither has (no construct pieces either);
- `derived`: drawn as another (a no-break space, a non-breaking hyphen) or an empty fixed space of InDesign's width;
- `made`: drawn from the style's own glyphs: ① to ⑳, the superscript and subscript digits (the 1998 font's ¹ scale),
  the vulgar fractions (laid out as its ½), ﬀ ﬃ ﬄ, ‟, the lines ─ │ ‖, the equilibrium arrows ⇌ ⇋ (Symbol's
  harpoon, its barb lowered, where Higher Chemistry prints ⇌), ⇆, ↿ ⇂; the upright styles' dashes – — ― as bars at
  Trebuchet 2010's printed extents (its own run to their advance's ends, Trebuchet MS's stop short; the papers print no
  italic dash, so the italics keep Trebuchet MS's); ® as Trebuchet MS's at the small raised size and place Trebuchet
  2010 prints it (MS's full-size one on 2010's narrow advance ran into its neighbours). A bar's extents and a mark's
  size and place are measures, as an advance is: the shapes stay Trebuchet MS's.

Every style has the same characters. A made glyph's width is Trebuchet 2010's where the papers print it, else its
construction's. Kerning is the papers' letter gaps in Trebuchet 2010, kept for pairs whose occurrences agree
(`KERN_AGREE`: three in four within `KERN_MIN` of their median; "‘A’" prints at −0.09 em six times in eight, −0.08
twice); a pair printed only once is kept when kerned `KERN_ONE` (0.01 em) or more. The pairs printed once are the
font's (pT and nT kerned as mT, Bold's LY as Regular's); the papers' other spacing shows as a pair printed otherwise
elsewhere ("1-" 0.1 em tight once against 160 times unkerned), which the median rejects. Trebuchet
2010 kerns no pair with a space. A pair reaches every character drawn with the same glyph (characters drawn alike
share one). Vertical metrics are the layout's (`ASCENT`, `DESCENT`), the same for typo, hhea and win. sqa-code is the
traced Courier New cut to sqa-font's characters, on sqa-font's vertical metrics, so code sits on text's baselines;
sqa-serif is the traced Times New Roman made alike (`CUTS`), on Times New Roman's widths, which the papers' Times
prints at (within 0.001 em), with the kerning of the papers' kerned Times documents (InDesign's: "We", "AY", "Te",
" A", "T ", "Y "; `SERIF_AGREE`, four in five, two at least: a formula's MathType spacing in it agrees less). A pair
printed once is kept only where it is Times New Roman's kind (`SERIF_ONE`: upright, two Latin letters or a letter and
a full stop or comma, 0.05 em or more: "Av", "Vi", "LT", "Ye"), and a pair with a space only beside a Latin letter
kerned `SERIF_SPACE` (0.015 em) or more: a formula's pairs printed once are digits, brackets and italic variables
("8s" +0.051, "62" −0.023), and justified text moves a space by less. The Word schemes set their Times unkerned and
are not read for it.

Some figures' labels print on other spacing, which sqa-font does not follow: a program that set them on the font's
older kerning table, Trebuchet MS's (Higher GC 2024 Q3's cooker hood: "TO" −0.055 em, "WA" −0.088, an L before a space
−0.037, and none for OT, CA or AC). The converter's spacing check flags each such pair; the site sets it as
sqa-font does unless that makes the label run into its drawing (`courses/<course>/corrections.json`, a tracking of
its own). Text printed with kerning turned off is set so: InDesign's "0" (drawings' titles and labels) per paragraph,
from its pairs sqa-font kerns printed at their advances, and Word's (which sets Trebuchet MS unkerned unless told to)
per document; the paragraph's `kern` is 0 and the site leaves sqa-font's pairs out (docs/data_format.md).

**Signs printed at two widths** are two characters: the plain one, and the character with U+FE00, a variation
selector, for its other print (`VARIANT`, `TWO_WIDTHS`). The papers print × and − in Symbol (1,457 and 3,631 times)
and in Trebuchet 2010 (305 and 171), 0.025 em narrower: sqa-font's plain × and − are Symbol's design, and "×︀" and
"−︀" Trebuchet's on Trebuchet 2010's widths (in each style that prints them so). A raised full stop, which the papers
print for a decimal point now and then, is "·︀": the middle dot it stands for, on a full stop's advance (0.302 em in
Regular, the typed middle dot 0.367). A house paper's degree sign is "°︀": Trebuchet 2010 draws a larger ring, set
lower, than Trebuchet MS (0.308 em across and 0.058 thick, its foot 0.408 em up, where MS's is 0.206 and 0.035 at
0.524), so its "°" printed at 0.37 of the ink; the variant is Trebuchet MS's own ring scaled to that size and place
(`DEGREE`, measured from AH Chemistry 2026; its bold prints the same ring), the plain one MS's for the schemes' Trebuchet
MS. Each variant is a glyph of its own (`uniXXXX.v`), reached through the cmap's
format 14 subtable (a variation sequence); the metrics give it under the two characters, kerned with nothing.
sqa-serif has five: "=︀", "+︀", "×︀", "/︀" and "±︀", the heavier signs the 2012-2015 schemes' Times New Roman prints (a
later design's than the 1998 one sqa-serif traces: set lower, at the maths axis, with strokes 0.065 em thick, Bold's
0.088, where the 1998 design's are 0.04 and 0.064; its slash wider, 0.07 em across its stroke, Bold's 0.097, where
the 1998 one's are 0.039 and 0.062; its ± on the baseline, three bars 0.066 thick; `HEAVY_SIGNS`, measured from
Higher Physics 2013's and 2014's and AH Chemistry 2015's
schemes). They are bars, a cross and a slanted bar drawn to those measures (`heavy_signs`), no outline of the
print's read; a scheme's sign takes one where its ink starts as low as the heavier design's (`runs.ts`' `HEAVY`),
its slash where its ink is as wide (`HEAVY_WIDE`). Chromium
draws the sequence from the font (both widths measured as the metrics give them), and a selector no variant takes
draws nothing. The editor's copy strips the selector and typing gives the plain character (docs/editor.md).

The papers are read once each (not their supplementary sheets, `<year>_supp.pdf`: shown as printed, their drawings'
title blocks set capitals letter by letter, which made the papers' "AV" and "AW" kerning look unsure) for their
letters' widths and gaps, their spaces and what they print in Symbol (kept in
`cache/fonts/` by the PDF's size and time; a Symbol glyph the text trace cannot name is recognised by its shape against
the installed Symbol, only to count it). `--check` shows what would change: characters added and dropped, widths,
outlines and kerning. After a rebuild: `tools/mathjax_glyphs.py`, the layout fixtures
(`tools/tests/make_layout_fixtures.py`) and `npm run test:layout` (`docs/adding_a_course.md`), then the sample sweep
(`tools/regress.py sweep`): the converter's layout and look checks measure with these fonts.

## Checking

- `tools/glyph_compare.py` renders each traced family and its source at one origin and measures them (how far the
  outlines get apart, the share of ink only one draws, the advances), flags what passes the limits and writes the
  review page's Glyphs tab (`tools/devsite/glyphs/`, not in git): each family's characters, the source filled and
  the trace outlined over it, with how often the questions use each. Every glyph is within 3 font units of its
  source.
- `tools/tests/test_fonts.py`: the metrics are the fonts' own, every style and its WOFF2 hold the same characters,
  sqa-code is fixed-width on sqa-font's baselines and sqa-serif sits on them, no name is another's, embedding is
  unrestricted, a circled number encloses its digits.

Figures and the printed originals (AH Mathematics) are drawn from the papers' own pages, their text as outlines: a
reproduction of the papers, not a font (`docs/site.md`, "Going live").
