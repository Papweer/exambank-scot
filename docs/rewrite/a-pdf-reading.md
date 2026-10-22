<!-- Appendix to docs/typescript_rewrite.md. -->
> **Analysis for the TypeScript rewrite, 2026-10-22** (page.py, names.py, symbols.py, faces.py, profile.py, textprofile.py, store.py, geometry.py, common.py, words.py). The Python code as it stood that day (commit af809e735 and the working tree then), read line by line; line numbers drift as the code changes, and the scratch scripts it names were not kept. The plan that draws on it: `docs/typescript_rewrite.md`.

# Group A: the PDF reading layer

**Modules:** page.py, names.py (with tools/fonts.py, which it depends on), symbols.py, faces.py, profile.py, textprofile.py, store.py, geometry.py, common.py, words.py, shared/glyph_names.json.

I read every line of these modules. I made no edits to the repository and ran no converter code. All measurements came from standalone scripts in `scratchpad/plan/groupA/` that import only pymupdf, plus a scratch install of `mupdf@1.28.1`, the official mupdf.js, in that same folder: `trace.mjs`, `stext.mjs`, `keys.mjs`, `filter.mjs`, `time_calls.py`, `boxes.py`, `tabs.py`, `fonttypes.py`, `svgtime.py`.

## 0. Headline findings

- **One device pass does all of page.py's MuPDF work.**
  - page.py asks MuPDF for the same page five or six times: texttrace, rawdict, drawings, image_info, bboxlog, and sometimes a render.
  - names.py adds an SVG export per page just to find which font subset each glyph came from.
  - A single custom mupdf.js Device pass reproduces all of this. Each glyph arrives with its *actual font object*, gid, Unicode and matrix. Each path and image arrives with its paint order and the clip in force at that moment.
  - Measured on whole documents:

    | Document | PyMuPDF calls alone | mupdf.js, one pass, every field |
    |---|---|---|
    | N5 2023 P (50 pages) | 2.6 s | 0.92 s |
    | Higher 2023 P | 11.8 s | 3.75 s (3.35 s of it on the 106,777-path page) |

  - The PyMuPDF figures do not include page.py's Python processing on top of those calls.
- **Font subsets are known exactly in a device pass.** AH Maths 2017 P has 246 font objects under only 39 names. That ambiguity is what the SVG matching in names.py and fonts.py (subset attribution, VERSION 13–14 logic, most "positions" entries) works around. With the font object per glyph it all goes.
- **Recommended cache:** split the reader into a **cached raw trace** and **uncached readings**.
  - The raw trace is invalidated only by the PDF's bytes, the mupdf version and the trace code.
  - Names, the special readings and drawing classification run on every load, at about 1 ms a page.
  - This replaces both pages/*.pkl.gz (240 MB) and names' traces/ (137 MB), and removes page.py's hand-bumped VERSION 33.
  - Keep a tiny per-document measures cache (≈1.3 MB of pickles across all courses today).
  - Without any page cache, TS reading costs about 22 ms a page. That would dominate warm runs and sweeps once per-question work is ~10× faster, so a raw cache still pays.
- **The textless/textonly layers (2.9 GB across the courses, 40 s each on the heaviest page) can go.** Filter devices replace the redaction: a text-free SVG of Higher 2023 P2's 107,773-drawing page took 5.1 s. This mostly concerns drawings.py, faces.py and compare.py.
- **Glyph naming becomes a lookup on drawn glyph keys** (≈160 µs per distinct glyph, 0.1 s a document), built incrementally per PDF. It needs no fontTools, no SVG export and no names.json.
- **Two simplifications fall out of exact device clip state:**
  - Several page.py readings become one mechanism each: "twins", "pieces", "placed by ink", and "visibility".
  - The picture clip heuristics (SHOWN, OWN, _Grid, _clip_states, _clipped) can be dropped.

---

## 1. What the reader must produce (the contract for the trace device)

### 1.1 PyMuPDF calls made in this group

| Call | Where | Flags/args | What is read |
|---|---|---|---|
| `page.get_texttrace()` (C++ device in 1.28) | page.py:90, names.py:391, fonts.py:48 | — | span `type`, `opacity`, `font`, `flags`, `color`, `dir`, `size`, `seqno`; chars `(ucs, gid, origin, bbox)` |
| `page.get_text("rawdict", flags=TEXTFLAGS_RAWDICT(199) \| TEXT_PRESERVE_WHITESPACE)` | page.py:80 | 199 already includes PRESERVE_WHITESPACE, so the OR is redundant | char `origin` (visibility set on a 0.1 pt grid, 3×3 tolerance, page.py:89) and `c == "\t"` |
| `page.get_drawings(extended=True)` | page.py:581, 792; drawings.py:166, 424 (via `drawings(pg)`) | — | `type` (clip/group/f/s/fs), `level`, `scissor`, `items` (l/re/qu/c as Point/Rect/Quad), `rect`, `fill`, `color`, `width`, `dashes`, `seqno` |
| `page.get_image_info(xrefs=True, hashes=True)` | page.py:698 | `xrefs=True` forces hashes **and decodes every image of the page into a Pixmap** to match digests | `bbox`, `xref`, `digest`, `width`, `height`, `has-mask` |
| `page.get_bboxlog()` | page.py:702 | — | index of each `"fill-image"` entry, matched to images by rounded bbox (page.py:704, 710) |
| `page.get_pixmap(matrix=4×, csGRAY, alpha=False)` | page.py:306 (_inked) | — | ink rows |
| `open(); insert_pdf; add_redact_annot(rect, fill=False); apply_redactions(images=REMOVE, graphics=LINE_ART_REMOVE_IF_TOUCHED, text=NONE)`, then `get_pixmap(8×, clip=glyph box)` | page.py:363-373 (_unflip) | — | ink rows |
| `get_fonts`, `extract_font` + fontTools TTFont/CFF, pens, `agl.toUnicode` | names.py:288-355, 365-370 | — | glyph order and names, outlines, metrics |
| `get_svg_image(text_as_path=False)` + regex | fonts.py:27-37 via names.py:377 | — | each glyph's subset name |
| `get_pixmap(dpi=150, csGRAY)` | names.py:382 (inked) | — | ink in a glyph box's middle |
| `new_page/new_shape/draw_bezier/finish/commit/get_pixmap` | names.py:106-151 | — | 24×24 shape bitmaps |
| `open("pdf", layer(...textonly)).get_displaylist().get_pixmap(8×, clip)` | faces.py:109, 138-139 | — | printed glyph ink |
| `insert_text(fontfile=…)`, `get_pixmap` | faces.py:155-158 | — | reference glyph ink |
| `page.get_text("words")`, `page.rotation` | words.py:19-21 | — | word boxes and text |

### 1.2 Fields consumers read (grep over tools/)

**Glyph**

| Field | Read by |
|---|---|
| `c` | everyone |
| `f` | faces.family/role, names, lines, profile, … |
| `sz` | many modules |
| `b`, `i` | many modules |
| `col` | runs.py; furniture.py:267 (white text); questions.py |
| `dir` | lines.py (17 uses), maths, sections, textprofile, checks, runs |
| `x`, `y`, `bb` | everywhere |
| `sq` | furniture.py:270 ("text a picture is painted over") and maths.py:1400, 1723 (synthetic glyphs take the min) |
| `n` | the glyph's id in furniture, slots, checks, assemble, tex, originals, sections, textprofile, … |
| `px`, `py` | only originals.py:168 (`_origin`: where a moved glyph printed) |
| `ring` | assemble.py:422, maths.py:1646, 1654 |

**Drawing**

- Read downstream: `k`, `r`, `fill`, `stroke`, `w` (tables.py:66-68, answers.py:95-99, assemble.py:499, figures.py:125, maths.py:923), `items` (maths ×18, tables, answers' `["re"]` test, geometry.lines_of, originals._points, …), `dash`.
- **`sq` is never read.**

**Picture**

- Read downstream: `r`, `sq` (furniture.py:264, 270), `mask` (furniture.py:264).
- **`xref`, `digest` and `px` are never read.** Those are exactly the fields that make `get_image_info(xrefs=True, hashes=True)` decode every picture.

**Page:** `w`, `h`.

### 1.3 PyMuPDF behaviours the code relies on (verified in pymupdf 1.28.2's source or by experiment)

**Glyphs (get_texttrace)**

1. **Box.** It is normalised to exactly 1 em tall: `y0 = y − size·asc/(asc−dsc)`, height = size. It runs along x from the origin to origin + advance. A flipped matrix puts the box below the origin; a rotated box is the axis-aligned box of the rotated one (pymupdf `__init__.py:23041-23092`).
   - rawdict boxes are *not* normalised (raw asc/desc). Verified: Trebuchet 2010 at 11 pt gives a trace box 11.00 tall but a rawdict box 12.77 tall.
   - mupdf.js `Font` has **no ascender/descender**. The share asc/(asc−dsc) has to come from stext char quads.
2. **Size and direction.** `size = |trm·(1,0)|`, the horizontal scale, not the geometric mean: a squashed MathType picture keeps its width scale. `dir` is the same vector normalised.
3. **Font name.** The six-letter subset tag is stripped (`JM_font_name`, `__init__.py:19682`). "CIDFont+F1" keeps its prefix.
4. **Flags.** italic = 2, bold = 16 (also serif 4, mono 8), from `fz_font_is_*`. mupdf.js has the same calls: `Font.isBold/isItalic/isSerif/isMono`.
5. **Ligature followers.** Extra Unicode of one glyph comes as items with **gid −1** and zero advance, which gives a zero-width box at the ligature's origin. page.py:204 matches that box shape; in TS, `Text.walk` delivers `glyph === -1` directly.
6. **Text types.** `type` 0 = fill, 1 = stroke, 3 = `ignore_text` (render mode 3). Clip text produces no spans. `opacity` is the call's alpha.
7. **Colour.** `fz_convert_color` to RGB for both texttrace and get_drawings. So `_hexcol`'s int, len-1 and CMYK branches (page.py:65-70) are dead.
8. **Paint order.** `seqno` counts paint calls only (fill/stroke path, fill/stroke/ignore text, shade, image, image mask), never clips. It numbers exactly like `get_bboxlog`'s list index, which is why picture `sq` (a bboxlog index) compares with glyph `sq`.
9. **Tabs.** The trace gives tabs as `(32, gid 3)`. rawdict has `"\t"` because the PDF wraps the space in `/Span<</ActualText(\t)>>BDC ( )Tj EMC` (verified in N5 CS 2025's content stream). The stext device honours ActualText; trace devices do not.
   - mupdf.js custom Devices get no metatext callbacks, so **tabs must come from StructuredText**.
   - Run it from the same DisplayList: font pointers match, 35 of 35 verified; it found 198 tabs in N5 CS 2025 P.
10. **Visibility.** rawdict with flag 64 (CLIP) drops characters entirely outside the clip or mediabox. That is how page.py:104 drops clipped text.

**Paths (get_drawings, extended)**

11. **"re" detection:** a moveto, three lines and a close, axis-aligned, becomes a normalised rect.
12. **"qu" detection:** stroke paths only; four lines closing on the start.
13. A close adds a closing line when needed.
14. A stroke right after a fill of the same path is merged into one "fs" entry, so one drawing carries both `fill` and `color`.
15. **`rect`** is the box of all points *including curve control points* (verified: 11,856 of 11,857 curved paths). It misses the start of every later subpath, which page.py:545-571 patches. page.py's docstring calling it "a curve's true bounds" (page.py:539-541) is wrong. drawings.py:309 `_bounds` computes true extremes "as PyMuPDF gives a drawing's", which is inconsistent.
16. **Width and dashes:** `width = linewidth·√|det ctm|`; `dashes` is a string, `"[ a b ] phase"`.
17. **Clip windows.**
    - The scissor is the previous scissor ∩ the clip path's rect.
    - Text clips and image-mask clips push a level silently, with a scissor from the *last path's* stale rect (a pymupdf quirk).
    - Groups push levels.
    - Soft-mask contents (between begin_mask and end_mask) are reported as drawings.
    - Tile contents are repeated per tile.

**Images**

18. `get_image_info` comes from stext image blocks in paint order. Image masks are included but get no `sq` (only `"fill-image"` is matched, page.py:703).

### 1.4 mupdf.js prototype numbers (scratch)

- **Display lists and stext.** One display list per page costs 10–20 ms a page. Its stext costs about 4–8 ms a page. N5 CS 2025 P: lists 220 ms, stext 172 ms.
- **Glyph keys and ink boxes.** Distinct (font object, gid) per document: 528 / 860 / 617 (N5 2023 P / AH Maths 2017 P / Higher 2016 MS).
  - Drawn keys at 64 px/em, hashed with the advance: about 160 µs each. They collapse to 238 / 250 / 390 keys, because subset copies merge.
  - Ink boxes via a one-glyph `Text.getBounds`: about 10 µs each.
- **Filter devices** forward a page's text only, or line art only, to a DrawDevice or to `DocumentWriter(buf, "svg", "text=path")`. This works: the heavy page's text-free SVG took 5.1 s and its text-only 4 px/pt render 3.8 s, against the 40 s redaction that drawings.layer keeps on disk.
- **API gaps that matter:**
  - No font ascender/descender.
  - No glyph outline or glyph-name access.
  - No metatext callbacks.
  - Every device callback allocates kept wrapper objects (Path, ColorSpace, StrokeState), and `Path.walk` calls back once per segment. That is 1.4 M callbacks on the heavy page and most of its 3.3 s.

---

## 2. The modules

### page.py (863 lines)

**1. Role**

- `pages(src)` returns a lazily loaded list of per-page dicts `{w, h, glyphs, drawings, pictures}` (page.py:775-802). It is built from the PDF and the names table, then cached as `pages/<src>/<i>.pkl.gz` plus `meta.json`.
- Glyph build: `_glyphs` (86-132), then `_inked` (298-326), then `_circled` with the page's drawings (245-277).
- Drawings: `drawings()` (575-611). Pictures: `_pictures` (697-720).
- `by_height` and `band` (808-827) are a per-process y-index used by sections.py and slots.py.
- `kept(kind)` (830-863) is the disk cache for per-document measures: profile, text, furniture, totals.
- Callers: almost every converter module (assemble, checks, compare, drawings, furniture, look, maths_model, originals, profile, sections, slots, spec, textprofile, answers), plus explain.py, fit_mathjax.py and **parts.py:539** (an index tool).
- It calls names, symbols, common.pdf_path, store.module_stamp, and site/fonts/metrics.json (page.py:138).

**2. Speed**

- **Cold build.** Per page it makes five MuPDF passes plus Python dict building. The brief's profile shows `page._glyphs` at 8.9 s and `get_drawings` at 6.2 s over 81 pages (592k Rect objects). Using `get_cdrawings` would already halve the drawing call (0.51 s against 1.03 s on N5 2023 P).
- **Wasted work:**
  - `xrefs=True, hashes=True` decodes every picture for fields no one reads.
  - The whole document is round-tripped through JSON (page.py:796) just to turn tuples into lists.
  - `_advance` re-parses metrics.json for each new character (page.py:138).
- **Quadratic spots:**
  - `_parts` runs a union-find over all subpath pairs, up to SPLIT_MAX² = 160k box tests a path (page.py:557-562). SPLIT_MAX exists partly to cap that.
  - `_circled` is O(circles × glyphs); `_shafts` loops to a fixpoint; `_lone_extenders` is O(pieces² + pieces × glyphs).
- **Warm path:** gunzip + unpickle at a few ms a page.
- **TS:** struct-of-arrays per page (typed arrays for x, y, size, box, advance end, dir index, font-glyph index, seq, colour, flags; paths as CSR: an ops array, a Float32 coordinate array, per-drawing offsets).
  - Precompute each glyph's along-axis start/end and across-axis baseline once, since `lines.along` is called 637k times per run (lines.py:134).
  - Build one spatial index per page lazily (a packed R-tree), replacing by_height/band.
  - A grid for subpath grouping instead of all pairs.

**4. Simplification**

- The clip-stack walk is written twice: page.py:579-595 and `_clip_states` 614-632.
- Dead output: picture `xref`, `digest` and `px`, and drawing `sq`.
- Dead branches: `hexcol`'s non-RGB paths (65-70).
- Colour is represented two ways: a black glyph has `col` None, a black drawing has `"#000000"` (608-609).
- Stamp gaps: the page stamp (734-736) omits page.py's own code (it relies on the hand-bumped VERSION), the pymupdf version, and metrics.json, which `_advance` reads.
- The 3×3 grid matching of trace origins to rawdict origins (89) exists only because two MuPDF outputs are joined. In TS there is one output.

**5. TS notes**

- Every MuPDF call above maps to the device, stext or replay in §7.
- The `"re"`/`"qu"` detection, the fill+stroke merge, the dash parse and the √|det|·linewidth width must be re-implemented: about 40 lines, all specified in §1.3.

### names.py (544 lines), tools/fonts.py (110), shared/glyph_names.json

**1. Role**

- `names(src)` returns `{(page, x, y): char}` for glyphs the PDF cannot name (names.py:536-544). It reads a course-wide table (465-521, cached in `names.json` and stamped by every PDF's size and mtime plus glyph_names.json), built from per-PDF traces (`traces/<hash>.pkl.gz`, 445-462, pruned 490-492).
- Each trace attributes every glyph to its subset by matching origins in the SVG export (fonts.svg_families/pos_find, names.py:377, 397). It then keys each glyph's outline with fontTools (`glyph_key` = blake2b of the pen recording plus metrics; fonts.py:106-109; names.py:325-355).
- Order of naming (names.py:497-514):
  1. by place (`positions`),
  2. by hand key (overriding even the text layer, 474-484),
  3. by vote (≥ AGREE 0.8),
  4. by glyph name in the font program (AGL),
  5. by an installed reference font's exact outline key,
  6. by reference shape match (24×24 bitmaps, 0.85 overlap, 0.05 lead),
  7. unresolved.
- Caller: convert.py:364 calls `table()` once before any question; page.py calls `names(src)`.
- **glyph_names.json** has the shape `{"about", "keys": {16-hex outline key: {"c", "font", "seen"}}, "positions": {"<course>/<source>:<page>:<x>:<y>": {"c", "seen"}}}`.
  - 125 keys plus 2 uncommitted today, and 21 positions.
  - `font` and `seen` are documentation only.
  - `c` can be multi-character ("t_i", "Il") or a superior sign, which page.py turns into a script.

**2. Speed**

- Per PDF: an SVG export (1.10 s, 7.3 MB on N5 2023 P; 2.44 s, 34 MB on Higher 2023 P), a regex pass over that SVG, the texttrace again, fontTools recordings per (xref, gid), and occasionally a 150 dpi render (names.py:379-390).
- That is seconds a PDF and minutes a course, but cached. The table is rebuilt when any PDF or glyph_names.json changes. Traces are rebuilt when names.py, fonts.py, common.py or symbols.py change (`module_stamp(__file__)`, names.py:450). An edit to common.py re-traces every course.
- Scale: across 16 courses, 10,280 glyphs need naming; 9,895 are named and 385 unresolved. AH Physics revised 2013-15 has 297 Symbol glyphs with unreadable outlines; N5 GC 2023 has 87 in Microsoft Sans Serif, Source Sans and Segoe Script.

**4. Simplification**

- `_glyph_char` and `_glyph_namer` duplicate the glyph-order extraction (288-322).
- `_reference_shapes` and `reference_keys` duplicate the iteration over reference fonts (207-229, 262-285).
- `fonts.unicode_maps` (fonts.py:40-60) is unused.
- `_family_files` maps regular Cambria to `cambriai.ttf` (names.py:193) because cambria.ttc is not listed.
- The whole subset-attribution machinery (fonts.py:23-75, names.py:365-404) and the shared-name ink test (419-425) exist only because the trace gives a font *name*, not the font object.

**A simpler scheme (TS)**

- Key every glyph by **(font object, gid) → drawn key**: render the glyph alone at a fixed matrix through a DrawDevice and hash the pixels plus its ink bounds. The vote key adds the advance.
  - Computed at trace time, cached in the raw trace.
  - Identical subsets give identical keys (verified that copies merge). Installed reference fonts, loaded with `new mupdf.Font(name, path)`, give the same key where the outlines are the same.
- Each PDF's summary, `{voteKey: {char: n}}` plus its unnamed keys, lives with its raw trace. The table is the merge of the course's summaries at run start (milliseconds), so names.json is not needed.
- "Has ink" comes from the glyph's outline bounds, replacing the 150 dpi render and `k[2]`. Every font type becomes keyable, including the 7 Type1 pfa fonts that names.py:342-355 cannot read. There are no Type3 fonts among the 452 PDFs.
- Lost: the AGL glyph-name fallback (mupdf.js exposes no glyph names); see Q5.
- Needed: a one-time re-keying of glyph_names.json from the current traces, which hold (page, x, y, old key) per glyph; see Q1.

**5. TS notes**

- fontTools, `agl`, blake2b-8 and pickle are all gone.
- `unicodedata.decomposition(c).startswith("<")` (names.py:86) becomes NFKD ≠ NFD.

### symbols.py (161 lines)

**1. Role:**

- Code tables: Adobe Symbol (7-31), Wingdings 1-3 (36-42), MT Extra (46-61), RSC (66).
- `font_char` (73-86): MT Extra and RSC by font name, Wingdings returns None for unknown codes, otherwise Symbol PUA or a Latin read as Symbol.
- `blank_code` (124-128), `is_unnamed` (131-137), and `canon`, `BINARY`, `RELATIONS` for the checks, maths, tex and runs.

**2. Speed:** `blank_code` does a linear scan of IGNORABLE. In JS it is one regex: `u === 32 || /\p{Cf}|\p{Default_Ignorable_Code_Point}/u` (both properties verified in Node 26).

**4. Simplification:**

- The Wingdings tables grow paper by paper (today's uncommitted diff adds ★ ⧫ ← ⌀ ⬟ + and Wingdings 3). Complete standard tables would stop that (§5 #25).
- `_RSC` can become hand-named keys (§5 #24).
- symbols.py's module stamp now invalidates every page cache (uncommitted page.py `_stamp` change), so adding one Wingdings code re-reads every document. With uncached readings it costs nothing.

### faces.py (171 lines)

**1. Role:**

- `family()` maps font names to families by regex (16-41).
- `role()` gives text, maths, symbol or dingbat (44-52).
- `code_font` (60-63) and the data sets (MATHS, SERIF, SANS, CODE, KNOWN, HOUSE).
- `formula_face` (74-96) decides serif or sans per formula. For MathType's anonymous fonts it decides by look (`_looks`, 99-118): it renders the glyphs from drawings.layer's redacted text-only page at 8 px/pt and compares them with Times and Trebuchet glyphs drawn by `insert_text`. That is about 50 ms a formula.

**2. Speed / TS:** a font object is one face. Decide once per font object at trace time (its digits and letters drawn against the reference glyphs) and keep the result in the trace's font table. `formula_face` then becomes a vote over font faces: no layer, no per-formula rendering.

### profile.py (104) and textprofile.py (110)

**1. Role:**

- `profile(src)` (profile.py:48-104) finds:
  - the body font and size (the most common (font, size) of letters),
  - `number_x` (median question-number x from the index, per page parity),
  - the marks and totals right edges (per parity: rows whose last word starts past 0.75 of the width and stands 1.5 em clear; schemes use MS_NUMBER clusters of ≥5),
  - the code faces and the old code face size.
- `text_profile(src)` (textprofile.py:35-110) finds:
  - space (median space-glyph width),
  - widest (q95 of prose lines' median gaps + 0.05, at least space + 0.1, at most 1.0),
  - `lf` (mode of line steps, binned 0.005), `ps` (mode of paragraph extras, binned 0.05),
  - sup/sub size and offset (from body-size lines, share 0.45-0.85),
  - `right` (q98 of body line ends clear of marks),
  - kerning (pairs within (−0.2, 0.06) em, |median| ≥ 0.005, 80% agreeing).
- Both are kept by `@kept`, and both iterate every page.
- Consumers: sections.py:87-142, assemble.py:159-193, 297, slots.py:104-109, furniture.py:137, 260, reset.py:43, 48, 56, compare.py:514, fit_mathjax.py:38.

**General vs family-tuned:**

- General statistics: body face, space, widest, lf/ps, scripts, kerning, the right edge.
- Family-tuned:
  - the schemes' inner and outer margins (MS_NUMBER, ≥5 clusters, first = marks and last = totals, profile.py:41, 83-89: old and revised schemes),
  - OLD_CODE_MIN (Computing Science 2014-17),
  - the 0.75-width marks zone and ALONE 1.5 em (current papers' marks column).
- All are measured per document, so they are harmless elsewhere.

**2. Speed:**

- `lines.rows` or `lines.lines` is recomputed per page by profile (profile.py:58), furniture (furniture.py:144), textprofile (textprofile.py:52) and totals (furniture.py:393). `lines.lines` pairs every segment with every other (lines.py:215-217).
- TS: compute all measures in **one document pass** that builds rows once per page.

**4. Simplification:** defaults are scattered (`or 11.0` in textprofile.py:38, sections.py:88, 128 and slots.py:107; `or 0.67`/`0.4`/`0.25` in sections.py:89-90, 138). Put them inside the measures so nothing reads None. `_clusters` and `_cluster_edge` (profile.py:20-38) are two 2 pt clusterings; one sliding window does both in O(n).

### store.py (112 lines)

**1. Role:**

- `Store(name, stamp)` is an SQLite key → pickle table, **emptied whole when its stamp differs** (store.py:93-96).
- `code_stamp` hashes file contents.
- `module_stamp` hashes a module plus its transitive tools imports, found by AST (43-77).
- Used by mathjax, spec (distinct), originals, drawings (figures, textless, textonly), repair; `module_stamp` also by page.kept and names._traced.

**4/5. TS:**

- `node:sqlite` (DatabaseSync, verified in Node 26) with `v8.serialize`, which handles typed arrays.
- `moduleStamp` via a regex over static and dynamic `import` specifiers, about 30 lines.
- **Put the stamp in each record's key and prune by age, never `delete from kept`.** Two sessions or checkouts with different code then stop emptying each other's caches, which is the hazard the brief warns about.

### geometry.py (60 lines)

Box helpers (`centre`, `centre_x`, `point_in`, `centre_in`, `object_box`, `joins` with JOIN 0.75, `lines_of`, `_distance`), used across 12 modules. Fine as is.

The duplicates elsewhere should fold into one `geom.ts`: page.py:467-476, 533 (`_meet`/`_join`/`_empty`/`_box`), drawings.py:41, 136, 309, originals.py:310-314, figures.py:22-26, reset.py:657, and the rounding in assemble.py:35 `R` and drawings.py `_key`.

### common.py (239 lines)

**1. Role:**

- `COURSE` comes from the environment and paths are fixed at import (21-31); `CONFIG` and `SERIES` load at import (33-38).
- Source naming and series queries (43-134).
- `lru_cache` loaders for PDF, words and indexes (138-187); JSON helpers.
- Index-tool helpers: `words_in`, `margin_note` (used only by `line_top`), `line_top`, `page_text`, `reading_order`.
- `footer_y` (229-239, used by furniture.py:173).
- `list_papers` (118-121) depends on the words cache existing.

**TS:** a `Course` object (config, series, sources, memoised index loaders) passed explicitly. Keep one course per process, as the memory notes require. Split the index-tool helpers out.

### words.py (42 lines)

**1. Role:** step 1. It writes `get_text("words")` per page to `cache/<src>.json`, skipping a PDF when a page is rotated or it has no text layer.

The converter uses it only for `footer_y` (furniture.py:139, 173) and spec.py:66-68.

**TS:** derive the same words from the stext pass. PyMuPDF splits stext lines at characters ≤ 32, U+00A0 and U+202A-202E, and unions char quads (`__init__.py:16801-16855`, 19656-19673). The converter then no longer depends on step 1's cache. words.py stays only while the Python index tools do (Q4).

---

## 3. Caching: what exists, and the minimal cache

**What exists now:**

| Cache | Size and stamp |
|---|---|
| page cache | 240 MB; stamp = VERSION + symbols stamp + PDF size/mtime + this document's names |
| names traces | 137 MB |
| names.json | 0.3 MB |
| measures (profile, text, furniture, totals) | ~1.3 MB of gz pickles; stamp = page stamp + module closure + words/index mtimes |
| textless/textonly layers (drawings.py) | 2.9 GB |

**What would no longer be needed if reading were fast:** the warm-path page pickles exist only because cold reading costs about 100+ ms a page in Python.

- TS reads a page in about 22 ms: display list + trace + stext.
- But a warm full run reads about 1,700 pages a course: about 37 s CPU, more than the ~23 s that per-question work would take at 10× faster. A regress sweep would spend most of its time reading (≈55 s CPU against ≈10 s).
- So a page-level cache still pays. It should cache the *raw trace*, though, not the readings.

**Minimal cache:**

1. **Raw trace per PDF.**
   - Key: PDF content hash + mupdf version + trace-code stamp.
   - Contents: binary per-page typed arrays (glyph matrices, ucs, font-glyph index, seq, clip-window index, colour, alpha, follower and tab flags; path ops and coordinates with fill/stroke/width/dash/seq/window; image boxes with seq, window and mask); a per-document font table (name, flags, ascender share, face); a font-glyph table (gid, advance, ink box, shape and vote keys); stext words; and the PDF's vote summary as a separate small record.
   - Loads in a few ms a document.
   - Not invalidated by naming, readings or measures code, the parts that change during development. Today a VERSION bump or a symbols.py edit re-reads every page of every course.
2. **Names table:** no file. Merge the course's vote summaries in-process at run start, then apply glyph_names.json, MT Extra's keys and the reference-font keys and shapes (one small global store keyed by font-file hash).
3. **Document measures:** one JSON record (profile, text, furniture, totals).
   - Stamp: raw-trace stamp + the names digest for this document's unnamed keys + the measures' module closure.
   - Keep it: it saves whole-document passes in sample sweeps and single-question runs.
4. **Not kept:** pages after readings (cheap), `by_height` (the index is built lazily per process).

---

## 4. The special readings as one mechanism

The device gives each glyph its font object, gid, Unicode, matrix, nominal 1-em box, ink box (outline bounds), colour, alpha, seq and clip window. The readings then become four passes over one per-page neighbour index, plus a character table.

| Mechanism | Rule | Replaces |
|---|---|---|
| A. Characters from font and code (no neighbours) | encodings, then names by key, then Cambria Math letters italic (page.py:113), Adobe-named ligatures split (122-131), hand-named superior signs as scripts (116-121), tabs from ActualText, a "Black" weight as bold (95) | — |
| B. **Placed by ink** | "A glyph is placed by its ink box where that box departs from what a font draws in its 1-em box: ink at least 4/3 the box (a bracket drawn to size), or a flipped matrix (ink on the far side of the origin)." | `_inked` with its font list and 4 px/pt render (298-326); `_unflip` with its redaction and 8 px/pt renders (355-382) |
| C. **Twins** | "The same character printed again near its origin is one glyph. Within DOUBLE (0.6 pt) at the same size it makes the first bold; within DOUBLE and 15% of its size it is an overprint; a white copy (case-blind) within 0.5 em along and 0.3 em across, under a coloured one, is a halo. Copies are dropped." One grid pass, two tolerances kept. | `_undouble` (416-433), OVERPRINT, `_halos` (396-413) |
| D. **Pieces and neighbours** (rules keyed by trigger character, neighbours found through the index) | ligature followers (gid −1) placed at the ligature's end (198-210); arrow pieces: shaft runs ("⎯", and "¾" beside an arrow, 339-352) with their head form one arrow, two rows of harpoons form ⇌ (141-165), a lone "⏐" is "\|" on its neighbours' baseline (168-182); an en dash at least 1.3× same-size neighbours is a minus (185-195); "Il" settled by its neighbours' case (385-393); circled numbers, printed (219-242) or drawn round digits (245-288) | — |
| **Visibility** (paint state) | "An item is content when it prints: alpha > 0, not ignored text, not inside a soft mask's definition, its box meeting the clip window in force when painted (a window of no width shows a stroke lying along it, 479-502). Its box is cut to that window." | rawdict's `_visible` (75-89), the picture clip heuristics (`_clip_states`/`_clipped`/`_Grid`/SHOWN/OWN, 614-720), the type 3 / opacity tests |

Notes on the table:

- **Pieces** is where maths' vertical stacks (brackets, ∫) and long arrows could later join (another group's code).
- **Visibility** could also absorb furniture's "hidden" text (furniture.py:263-271: white on nothing, painted over by a later opaque picture). Paint order is known for everything, so "under a later opaque fill" generalises "under a later picture".

---

## 5. Question-tuned rules

| # | file:line | Rule | Question(s) | Commit | Verdict |
|---|---|---|---|---|---|
| 1 | page.py:95 | "black" in a font name means bold | Higher Chem 2024 P1 Q10 | 8830bb6e0 | KEEP (a weight word) |
| 2 | page.py:99, 113, 329-333 | Cambria Math letters are mathematical italic | old Higher 2014 scheme Q31(c) | 7004f2262 | KEEP |
| 3 | page.py:75-83, 109-110 | a tab at a space's origin, from rawdict | N5 CS 2025 Q12 | d9304bc4c | KEEP, but as ActualText from stext (verified cause) |
| 4 | page.py:116-121, 291-292 | hand-named ⁻ ⁺ become a script at 0.67 size, 0.4 rise | Higher Chem 2016 "F⁻" | fa095fb26 | KEEP (narrow but general) |
| 5 | page.py:122-131, 135-138 | "t_i" ligature split by sqa-font widths | Higher CS 2023 p26 | d9304bc4c | KEEP; read metrics once and stamp them |
| 6 | page.py:141-165 | two-row MT Extra ⇌ | old AH Chem 2009 Q14 (only case) | cbf18a905 | GENERALISE → Pieces (§4 D); medium confidence of identical output |
| 7 | page.py:168-182 | lone "⏐" becomes "\|" | old AH Chem cell notation, old AH Maths moduli | fa095fb26 | KEEP within Pieces |
| 8 | page.py:185-195 | enlarged en dash becomes a minus (an en dash between digits) | 2015 Trebuchet MS papers; Higher Chem 2015 P1 Q19 | fa095fb26 | KEEP |
| 9 | page.py:198-210 | ligature followers moved to the ligature's end | old Higher 2012-15 "fl ash" | fa095fb26 | KEEP, simpler (gid −1) |
| 10 | page.py:213-242 | printed circled numbers sized to the text beside them | AH Chem 2016 "Step ③" | 8738bcdc1 | KEEP |
| 11 | page.py:245-288 | digits in a drawn ring of 0.9-1.75 em | AH Chem steps | 8738bcdc1 | KEEP (one circled-number reading with #10) |
| 12 | page.py:293-326 | INK_FONTS=("mathphys",), bracket ink from a 4 px/pt render | old AH Maths schemes 2007-12 (2010 Q14, 2011 Q4) | 025bbd94b | GENERALISE → Placed by ink, any font, no render; high confidence of mechanism |
| 13 | page.py:339-352 | "¾" against an arrow becomes "⎯" | Higher 2022 P1 Q13 | 7004f2262 | GENERALISE → Pieces; medium-low (needs the ¾ shaft case kept as a piece) |
| 14 | page.py:355-382 | flipped glyph placed upright via a redacted render | Higher 2023 P2 Q14, 2024 P1 Q22, 2015 | 7004f2262 | GENERALISE → Placed by ink (flip from trm); high |
| 15 | page.py:396-413 | HALO (0.5, 0.3) em | N5 CS 2024 Q20, AH CS 2023 Q4 | d9304bc4c | GENERALISE → Twins |
| 16 | page.py:42-43, 416-433 | DOUBLE 0.6, OVERPRINT 0.15 | Higher GC 2024 Q2 "66" | a9adbe8f2, c8e944e40 | GENERALISE → Twins |
| 17 | page.py:479-502 | a zero-width clip shows strokes lying along it | AH 2013 P1 Q13 grid | 516c8581d | KEEP in Visibility |
| 18 | page.py:44-45 | SPLIT 10 pt, SPLIT_MAX 400 | revised 2014 P1 Q16 | 1d09d23df | KEEP; group subpaths through a grid |
| 19 | page.py:614-720 | SHOWN 0.25, OWN 0.9, `_Grid`, `_clip_states`, `_clipped` | AH 2023 P1 Q2, Higher GC 2024 Q2 tonearm, AH Maths 2019 schemes | 68dfa33ff, c8e944e40 | DROP: a picture's box is its box ∩ the clip in force at its paint call; check those three |
| 20 | names.py:399-404 | subset chosen by glyph name (VERSION 14) | AH Maths 2017 "+" | 7fd62fd93 | DROP (font object known); high |
| 21 | names.py:419-425 | shared-name blank glyph needs page ink (VERSION 13) | old AH Maths 2014 ImprintMT spaces | 7fd62fd93 | DROP (outline bounds); high |
| 22 | names.py:474-477 | MT Extra outline overrides the code (VERSION 15) | AH Maths 2024 P2 Q14; ℝ 2017-25 | db2f7388f | KEEP (MathType fact) |
| 23 | glyph_names.json "positions" (21) | named by place | AH Physics 2018/2020 points; Higher Chem 2017/2020 RSC glyph 3; AH Maths covers' ﬁ; Higher 2018 Q11 "7"; N5 Chem 2019 ⇌ | 63c4da6dc, 723a2ff24 | DROP most: these outlines were unreadable through mis-attribution or an unread subset. Keep the mechanism for any left; medium |
| 24 | symbols.py:66, 79-80 | RSC arrows by code (Ý, ∏ → ⇌; ↓ → →) | Higher Chem 2015+ | f1a556e28 | GENERALISE → hand-named keys, which already override the text layer; medium-high |
| 25 | symbols.py:36-42, 81-85 | partial Wingdings 1-3 tables grown per paper | Higher GC 2025 ★ ⬟, N5 GC 2016 ⌀, carbocation +, N5 Chem 2020 Wingdings 3 → | uncommitted today | GENERALISE → complete standard Wingdings→Unicode tables (e.g. LibreOffice's fontcvt data); caveat: sqa-font coverage (Q6) |
| 26 | symbols.py:30 | Adobe PUA extenders F8E6, F8E7, F8F5 | old AH Maths 2015 P1 Q16 | 7fd62fd93 | KEEP (standard) |
| 27 | symbols.py:113-114 | Symbol read as Latin-1 | revised AH 2014 scheme "ê" = ⎢ | 68dfa33ff | KEEP |
| 28 | faces.py:69-118 | face by look per formula, CLEAR 0.04 | MathType CIDFont+F1 (Higher 2022 P1 Q13) | 516c8581d | GENERALISE: per font object, once, at trace time; high |
| 29 | profile.py:42, 92-100 | OLD_CODE_MIN 200 | Higher CS 2017 against AH 2017 web form and N5 2017-19 mock pages | 6144f5604 | KEEP (course.json-driven) |
| 30 | profile.py:17, 64, 67 | marks ≥ 0.75 of the width, 1.5 em clear | N5 2014 Q3(b)(ii) via parts_overrides | a9adbe8f2 | KEEP |
| 31 | profile.py:41, 83-89 | schemes' margin clusters | old/revised schemes | 68d330282 | KEEP |
| 32 | textprofile.py:69-73 | scripts only from body-size lines, share 0.45-0.85 | 2020 cover logo | 05ecc75c0 | KEEP |
| 33 | textprofile.py:25, 93 | widest formula, WIDEST_MAX 1.0 | prose statistics | 5ac35bb52 | KEEP |

---

## 6. Simplification across modules

- **Four ways of matching "the same glyph across two MuPDF outputs by position":**
  - trace ↔ rawdict (page.py:75-89),
  - trace ↔ SVG export (fonts.py:65-75 and names.py),
  - page cache ↔ the SVG text-as-paths output (originals.py:166-187),
  - rawdict spans ↔ boxes (drawings.py:174-199).
  
  With one trace that records paint order and each glyph's place inside its text call, **replaying a chosen set of items through a filter device** into DrawDevice or `DocumentWriter("svg")` replaces all four. It also replaces these other-group workarounds: drawings.py's redaction layers, `_subpaths_of`, `_bounds`, `_unpaint` and the lost/kept checks; and originals.py's `_Page`, `_drawing_of` and `_points`, which re-run `page._parts` (originals.py:278) on SVG-parsed paths.
- **At least nine ad-hoc spatial indexes** become one lazily built `PageIndex`: page.py:403, 423, 663, originals.py:171, 190, maths.py:139, 831, tables.py:24, sections.py:116, assemble.py:346, drawings.py:142.
- **Five glyph-ink renderers** become one "draw this glyph" helper: page.py:306, 372, names.py:106, 382, faces.py:109, 155.
- **Rows are computed three or four times a page** across the measures (§2).
- **Dead code and output:** `fonts.unicode_maps`, picture xref/digest/px, drawing sq, `hexcol`'s non-RGB branches, `margin_note` exported but used only inside common.py.
- **Coupling:** parts.py:536-539 (an index tool) imports converter.page, furniture and answers. faces.py:135 depends on drawings.layer's 40 s redaction.

---

## 7. TypeScript notes

**Python semantics that would silently change**

- **`round(v, 2)` (r2, page.py:48):** Python ties to even on exact binary ties; JS `toFixed` rounds them away. Verified: Python `round(0.125, 2) = 0.12`, JS `"0.13"`. Exact ties occur at x.125/.375/.625/.875. Write a `pyRound`, also needed for `round(v / step)` in `_mode` (textprofile.py:31) and for grid keys.
- **`statistics.median`:** the mean of the two middle values for even length.
- **`np.quantile`:** linear interpolation.
- **`Counter.most_common` ties:** first inserted (profile.py:76). Use `Map`, never plain objects, for integer-like keys.
- **Character tests:**
  - `str.isdigit()` is true for "²" and "①" (verified); JS `\p{Nd}` is not.
  - Python `re` `\d` is Unicode Nd (profile.py:15-16, 41); JS `\d` is ASCII.
  - `isspace()` excludes U+FEFF and includes U+001C-001F; JS `\s` is the reverse on both (verified).
  - Define explicit helpers.
- **Truncation and floor:** `int()` truncates (page.py:311, 315); `//` floors.
- **Equality:** `dir == [1.0, 0.0]` list equality needs a direction index.
- **Sorting:** tuple sort keys need comparators; JS sort is stable, as TimSort is.
- **`min`/`max(key=)`:** return the first of equal elements.
- **JSON:** floats format differently ("1.0" against "1") and must match only where output is compared byte for byte.

**Libraries**

| Python | TypeScript |
|---|---|
| pymupdf | `mupdf` npm (1.28.1, matching PyMuPDF's MuPDF 1.28) |
| `get_texttrace` | Device `fillText`/`strokeText`/`ignoreText` + `Text.walk(showGlyph(font, trm, gid, ucs))`; size `\|trm·(1,0)\|`; box from `font.advanceGlyph` and the stext ascender share; name without the subset tag; flags from `font.is*`; seq counted per paint call |
| rawdict | the device's own clip stack; tabs and words from `DisplayList.toStructuredText` |
| `get_drawings` | `fillPath`/`strokePath`/`clip*`/`popClip`/`begin/endGroup` + `Path.walk`; re/qu/fs logic re-implemented; width from `getLineWidth`·√\|det\|; dash from `getDashes` |
| `get_image_info`/`bboxlog` | `fillImage`/`fillImageMask` (unit square × ctm, `image.getMask()`) |
| `get_pixmap` | DrawDevice or `DisplayList.toPixmap` |
| `get_svg_image` | `DocumentWriter("svg", "text=path")` |
| redaction | filter devices |
| fontTools, AGL | not needed (drawn keys) |
| reference glyphs | `new mupdf.Font(name, file)` + `Text.showGlyph` |
| sqlite + pickle | `node:sqlite` + `v8.serialize` |
| gzip | `node:zlib` |
| hashlib | `node:crypto` |
| numpy masks | loops over Uint8Array |

**Colour:** ICC on or off must match PyMuPDF's setting (mupdf.js `enableICC`/`disableICC`). Convert each distinct colour once, through a 1×1 render if needed: mupdf.js has no colour-conversion call.

---

## 8. Proposed TypeScript shape

| Module | Contents | Lines |
|---|---|---|
| `pdf/trace.ts` | `traceDoc(bytes) → RawDoc`: a display list per page; one device pass (glyphs, paths, images, clip windows, seq, alpha, soft masks skipped); one stext pass (tabs, ascender shares, words); per (font, gid): advance, ink box, shape and vote keys; per font: name, flags, face | ~300 |
| `pdf/raw.ts` | RawDoc ⇄ bytes; Store record per PDF hash; the vote summary | ~80 |
| `pdf/read.ts` | `page(src, i) → Page`: characters (§4 A), visibility, path parts and kinds (re/qu, SPLIT through a grid, white boxes), picture boxes, the §4 passes | ~350 |
| `pdf/names.ts` | `NameTable` from the summaries, glyph_names.json, MT Extra keys, reference keys and shapes; `nameOf(key)` | ~180 |
| `pdf/symbols.ts` | encodings, blank/unnamed, canon | ~130 |
| `pdf/faces.ts` | families, roles, `codeFont` | ~60 |
| `pdf/index.ts` | `PageIndex` (packed R-tree), `band()` | ~150 |
| `pdf/replay.ts` | `replay(src, page, keep, device)` for figures, originals, compare | ~80 |
| `measures/document.ts` | one pass: profile + text (+ furniture/totals from their group), `kept()` | ~200 |
| `core/store.ts` | Store (stamp per record), `moduleStamp` | ~80 |
| `core/geom.ts` | box operations | ~50 |
| `core/course.ts` | Course config and loaders | ~120 |
| `core/py.ts` | Python-compatible round, median, quantile, character tests | ~60 |

- **Main types:**
  - `RawDoc {fonts: FontInfo[], glyphKinds: {font, gid, adv, ink, shape, vote}[], pages: RawPage[]}`
  - `Page {w, h, glyphs: GlyphTable (SoA), drawings: DrawingTable (SoA + CSR items), pictures: PictureTable, index}`
- **Totals:** about 1,800 lines against 2,626 today (the 11 modules plus fonts.py). words.py and fonts.py are no longer needed by the converter.

## 9. Open questions for the user

1. **Re-key glyph_names.json to drawn keys?** This is a one-time migration from the current traces, keeping every hand name and its note. The alternative keeps fontTools-compatible keys, which needs a TS font parser and brings back the subset-attribution machinery. I recommend re-keying.
2. **Votes across all courses or per course?** A global table gives more votes and may name what is now hand-named (e.g. Gen_Imprint letters). The cost: adding a course's PDFs can change another course's names.
3. **Index tools** (words.py, questions.py, marking.py, parts.py, which imports converter.page): port them onto the TS reader, or keep a Python reader alive just for steps 1-4?
4. **The glyph-name (AGL) fallback:** drop it (mupdf.js has no glyph names) unless the migration's diff shows names lost?
5. **Wingdings:** complete standard tables (correct names, but characters sqa-font may lack), or keep growing them per paper?
