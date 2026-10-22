<!-- Appendix to docs/typescript_rewrite.md. -->
> **Analysis for the TypeScript rewrite, 2026-10-22** (words.py, questions.py, marking.py, parts.py, vocabulary.py, answer_space.py, derotate.py, to_a4.py, the overrides). The Python code as it stood that day (commit af809e735 and the working tree then), read line by line; line numbers drift as the code changes, and the scratch scripts it names were not kept. The plan that draws on it: `docs/typescript_rewrite.md`.

# H2: the index tools. Report

**What I read.** Every line of `tools/words.py` (42), `questions.py` (526), `marking.py` (206), `parts.py` (709), `vocabulary.py` (24), `answer_space.py` (119), `derotate.py` (28) and `to_a4.py` (30). I also read the code these depend on:
- `common.py`: the helpers `line_top`, `footer_y`, `words_in`, `reading_order`.
- `facts.py`: `marks_edges` and `paper_numbers`, which `parts.py` imports.
- `converter/spec.py`: it re-cuts the index regions.
- `converter/answers.py`: `parts.after_spaces` calls it.

Beyond the code: the index files of higher-physics and ah-chemistry, every `courses/*/*_overrides.json`, and `docs/adding_a_course.md` in full. I also checked the history of each suspicious rule with `git log -S`.

**What I ran.** Nothing from the repo. I ran three read-only PyMuPDF timing scripts in `scratchpad/plan/` (`h2_time.py`, `h2_shift.py`, `h2_dict.py`). They import nothing from `tools/` and write nothing in the repo.

**The other session is mid-edit on two of these files.** Its uncommitted diff adds `"acceptable"`/`"unacceptable"` to `vocabulary.py` and `_past_header` to `spec.py`. I read the working-tree versions.

---

## Headline findings

1. **Two page models read the same PDFs, and their disagreement is the main source of hand fixes.**
   - The index tools read MuPDF's word list, cached as 158 MB of JSON (1.66 M words on 11,181 pages). They also make up to four more MuPDF passes per page: `dict`, `rawdict`, `get_drawings` and a 72 dpi raster.
   - The converter reads the same pages again through `get_texttrace` and `get_drawings(extended=True)`.
   - **18 of the 28 `parts_overrides.json` entries are labels the word list garbles but the converter reads.** I checked this on N5 Physics 2016 p15, Higher Physics 2017 p32 and 2018 p23, and AH Chemistry 2016 p17. MuPDF's trace gives U+FFFD for the shifted glyphs, and `names.py` then names those by outline. `get_text("words")` instead gives `7KH`, `E` for "(b)", `(D)` for "(a)", and a bare `ii` where the brackets are control codes.

2. **The converter already redoes index work, but on its own model.**
   - `spec.py` moves the index's boundaries using glyphs, drawings and furniture (`_ms_bounds`, `_snap_rows`, `_snap_parts`, `_fill_gaps`, `_past_header`; about 230 lines at spec.py:58-142 and 184-331).
   - `parts.after_spaces` imports `converter.answers`, `converter.furniture` and `converter.page` (parts.py:537-539). `questions.py` imports `converter.faces` (questions.py:18).
   - The same question has been fixed in both layers at least four times:
     - old AH Maths 2011 Q4: questions.py:312-316 and spec.py:104-106;
     - Higher Computing Science 2023 Q1/Q2: marking.py:122 and spec.py:198-199;
     - Higher Graphic Communication 2017 Q1 (d): parts.py:535 and spec.py:113-114;
     - old AH Chemistry's repeated scheme header: parts.py:349-353 and spec.py:118-119 (the latter is the current uncommitted work).
   - So the index you review in `git diff` is not the region set that gets converted.

3. **Recommendation: same model and code, separate lifecycle.**
   - The index becomes the first stage of the TypeScript converter, on the same page store (one read per page), with spec.py's boundary corrections folded into it.
   - It stays an explicit command whose output is committed. The part labels are the contract with the paid classification (`check.py:29-40`), and the index diff is the human checkpoint.
   - The committed indexes of all 16 courses are a ready-made oracle for checking the port.

4. **Many concepts are implemented more than once:**
   - at least 12 different ways of grouping words into a line;
   - three definitions of bold (questions.py:48, marking.py:63, page.py:95);
   - three to four finders for a scheme's row rule, which offset the same rule by +0.1, +0.5 and −2.0 pt (marking.py:123, parts.py:244, spec.py:216 and 322);
   - three to four readers of the marks column (facts.py:53-76, profile.py:60-103, slots.py's 1.5 em rule plus `CLOSE` overrides);
   - two furniture models (word-based in `regions_between` and `footer_y`, glyph-based in `converter/furniture.py`).

5. **Bugs and wasted work found:**
   - parts.py:36: the control-code bracket replacement is **dead code**. `re.sub(r"\s+", "")` strips `\x0b` and `\x0c` before `.replace` runs (verified: `re.sub(r'\s+','','\x0bii\x0c') == 'ii'`).
   - questions.py:430: `widened()` fires on **every modern segment**, because 0.04 × 595.28 = 23.81 is within 0.5 pt of the modern left edge 24 (questions.py:237). Each such page pays a `rawdict` extraction (131 ms/page on Graphic Communication) and widens nothing: 0 of the committed modern segments have 0 < x0 < 23.9.
   - **`get_text("dict"/"rawdict")` decode every picture by default**: 145.6 ms/page against 2.1 ms/page without images on Higher GC 2024. This hits questions.py:49, marking.py:63 and questions.py:418, and also the converter at page.py:80.
   - marking.py:29 accepts answer letters `[A-E]` whatever `course.json` `options` says (12 of the 16 courses are ABCD).
   - parts.py:675 cuts sub-item rows only for `.[A-D]`, though `vocabulary.CAPITAL` allows A-F.
   - `candidates()` is O(n²) per page over all words, not just numbers (questions.py:68-70). It runs again for every continuation page even when `two_column()` returns False straight away (questions.py:325).

6. **Overrides after unification:**
   - `parts_overrides`: 28 entries → about 7 (6 genuine scheme misprints or omissions, plus N5 Computing Science 2016's unbracketed A/B).
   - `question_overrides`: 1 → 0. Higher Physics 2016 Section 2 Q1's entry dates from the initial commit, before the "alone" rule (f65f101ad) that now finds that "1.". Its synthetic box [58, 130, 71, 143] is about 1.5 pt off the printed "1." at [59.5, 131.9, 69.6, 144.7].

---

## 1. Module by module

### words.py
- **Role.** For each PDF matching `SOURCE_RE`, it writes `get_text("words")` per page to `cache/<src>.json` (words.py:12-26). It refuses pages with `/Rotate` (19-20), skips scans (23-24), and runs 8 processes (36).
- **Read by:** `common.load_words`, used by questions, marking, parts and facts; `converter/furniture.py:138,172` (for `footer_y` only); `converter/spec.py:66-68` (`_inked`); and `converter/page.py:841`, whose `kept` stamps include the cache's mtime.
- **Speed.**
  - MuPDF word extraction costs 4-23 ms/page (measured: HP 2023 paper 22.7, its scheme 8.5, old AH Chemistry 2010 3.8, Higher GC 2024 4.7).
  - The cache is keyed only by the PDF's mtime (words.py:15), so a code or MuPDF change never refreshes it. 48 of the 452 caches still carry an `"ocr"` key that no current code writes.
  - It writes full float32-noise precision as JSON.
- **TypeScript: DROP.** The page model's glyph rows replace it. An explain/dump command replaces the grep-able JSON; the guide's "Search the word cache for WKH" (adding_a_course.md:304) becomes moot.

### questions.py
- **Role.** Builds the question index (questions.py:486-509).
  - Finds anchors (253-298): candidates (63-87), overrides (90-96), two-column pages (99-106) and their bands (205-214, via `divider` 113-172 and `_vector_rule` 175-202), the Paper 2 cover and restart (259-264, 284-285), the cover skip (265), indented steps (287-289), the face check (290-293) and the sequence check (294).
  - Builds each question's segments (`segments_for` 320-361), using `column_range` (217-237), `start_y` (304-317), `cut_turn` (240-243), `ends_paper` (246-249) and blank-page skipping (355-357).
  - Then adds sections (441-453, 497), preambles (364-407), lines set above question 1 (`ahead`, 464-483), edge widening (`widened`, 424-438) and the text (507-508).
  - **Output** `index/<paper>.json`: `[{part, q, page, box, segments:[{page, rect}], text, section?}]`.
- **Read by:**
  - `marking.py:175-176` (last numbers) and `parts.py:608`;
  - `facts.py`, `credits.py` and `supplements.py`;
  - `catalogue.py:62` (the `text` decides which repeated questions merge);
  - `export_site.py:227` (`section`);
  - in the converter: `spec.py:147-155` (number box and segments), `checks.py:163-167` (other questions' segments) and `profile.py:80` (`number_x`).
- **Speed.**
  - `candidates()` builds `same_line` for every word before testing for a number (68-70), so it is O(n²) per page. Pages hold a median of 130 words (p99 454, max 658); Σn² over all pages is 339 M.
    - It runs in `find_anchors` (268), again for each continuation page (325, even for modern and AH papers where `two_column` returns False at once), and again in `divider`'s fallback (164).
    - The last two calls pass no bold list. A continuation page's column decision can therefore differ from the one made for its own anchors (an inconsistency).
  - `column_range` re-scans every page's words for the MARKS median on each call for a page without the header (231-232). `marks_header_top` (26-29) already computes the document-level median once.
  - `divider`, per two-column page:
    - renders a 72 dpi grey raster and counts ink per pixel column in Python (125: about 119 × 690 = 82k iterations);
    - runs `runs()` and `crossed()` over every word for each candidate column;
    - then `_vector_rule` calls `get_drawings()` again.
  - `face_at`/`bold_numbers` use `get_text("dict")` with images (145.6 ms/page on GC). `parts.py` re-reads the same dict in its own process.
  - `widened` costs a `rawdict` per page on every modern paper (finding 5).
  - Its memo dicts (`_dividers`, `_spans`, `_zones`, `_edge_ink` at 109 and 410) are unbounded and live for the process. `_zones` is written by `find_anchors` (297) and read in `segments_for` (338).
  - In TypeScript these become per-document data computed once; no disk cache is needed.

### marking.py
- **Role.** The answer key (`page_key` 21-31, `mcq_key` 34-49) and the written rows (`written_rows` 83-156).
  - Rows start at the number column, use a sequence and a weight check, and run to the next anchor.
  - A row starts under its top rule (122-123). A header row just above the next question goes to that question (128-133). A row stops at END, a near-empty page or the Paper 2 cover (141-142). A closing "Total marks" row is cut off (144-154).
  - Rows begin at a page heading (159-167), or after the principles page for old AH Maths (183).
  - **Output** `index/<ms>.json`: `{"mcq": {q: letter}, "written": [{part, q, segments}]}`.
- **Read by:** `parts.py:604,633`, `facts.py:138,173,188`, `converter/spec.py:148-158,195-218`.
- **Speed.**
  - `page_key` runs on every scheme page (38).
  - `bold()` reads `dict` per page, with images (60-67).
  - `row_rule` reads `get_drawings` per page (73-80); `parts.rule_ys` (227-238) reads the same page's drawings again in another process.
  - Otherwise small.
- **Other points.**
  - `TABLE_HEADER` (13) duplicates `vocabulary.HEADER_WORDS`.
  - `content_top` (52-54) is a third notion of "where a page's content starts", beside `questions.header_y` (32-42) and `furniture.py`.

### parts.py
- **Role.** `detect` (parts.py:602-690) does, per written question:
  - **Paper side:**
    - reads the labels in the segments: `labels_in` 98-132, `classify_label` 32-53, `injected` 342-346, `reading_order` 62-69, and `line_top` with outlines (617-620);
    - filters them: `figure_letters_dropped` 356-364, `callouts_dropped` 367-372, `ninth_letter` 400-416, `items_dropped` 375-397;
    - builds the tree and its regions: `build_tree` 190-221, `split` 296-307, `regions_between` 247-282;
    - moves boundaries in current-layout papers: `lead_ins` 424-483, `headed` 486-519, and `after_spaces` 532-580 for ruled courses;
    - takes the stem (631).
  - **Scheme side:** `labels_in`, `snap_to_rule` 241-244, `reprinted` 135-147, `ranged` 583-599, `ninth_letter`, the letters filter (642-644), `drop_stray_romans` 75-91, `stacked` 167-178, `split`, `slivers_dropped` 349-353, `ms_lab`, the first-sub-row rule (653-661), rows below a part (666-671) and sub-item cuts (675-685, via `sub_row_cuts` 310-339).
  - **Output** `index/parts_<key>.json`: `{"<part>_<q>": {stem, parts:[{label, parent, regions, lab}], ms:{label:[regions]}, ms_lab}}`.
- **Read by:** `facts.py:139`, `check.py:31`, `credits.py:172`, `converter/spec.py:159-180`.
- **Speed.**
  - `outlines()` calls `get_drawings` per paper page (HP 2023's paper averages 74 ms/page; its 107k-drawing page takes seconds).
  - `face_at` reads the dict again.
  - The tree is built twice per question (383, 621).
  - `after_spaces` filters every glyph and drawing of a page per region (548-549, 565-573) instead of using the converter's `by_height` index (page.py:808-827). The `answers.runs` it calls is O(h-rules² × v-rules) in `_boxes` (answers.py:60-83) and O(lines × drawings) in `_framed`.
  - `paper_numbers` re-scans the page's words on each call: twice per lead-in candidate (478), twice per heading candidate (497, 509), once per part in `items_dropped` (387).
- **Readability.** Positional tuples `(si, y, x, letter, roman, box)` are indexed as `f[0]`…`f[5]` throughout (364, 412, 591-595, 643). They become a record type in TypeScript.

### vocabulary.py
- **Role.** Label ranges (`LETTER` a-h, `ROMAN` i-viii, `CAPITAL` A-F, `SUBROMAN` I-IV), `HEADER_WORDS` and `MARGIN_WORDS` (vocabulary.py:23-31).
- **Imported by:** parts, answer_space, `common.margin_note` (199), and the converter's furniture, scheme, slots and reset.
- **Stale docstring.** It says `lines.py` and the report reader use it (3-4); neither imports it.
- **Bounds extended question by question.** `CAPITAL` went to F for Higher Chemistry 2026 Q7(b)(iii)(E) (bcd7b6568). The ninth letter is handled outside it, by `parts.ninth_letter`.
- **Structural phrases are scattered** across questions.py:248-249, 263, 265, 364-384 and 464; marking.py:13, 141 and 159-160; parts.py:129 and 259-269; answer_space.py:43-46 and 56; common.py:226; converter/furniture.py:27-49. One place for all of them is the natural TypeScript home.

### answer_space.py
- **Role.** Reads the published AH Maths answer booklets: each part's space runs from its entry in the QUESTION NUMBER margin (36-75). Writes `answer_space.json` `{spaces, per_mark}` (78-115). Where no booklet is published, `per_mark` comes from another course's export (106-112: Higher and AH Design and Manufacture take N5 D&M's).
- **Read by:** `export_site.py:169`.
- **Speed.** It extracts words twice per page (41-42) and again per start, inside the loop (68). Trivial to port.
- Its constants (`MARGIN` 125, `TOP` 70, `FOOT` 760; lines 22-23) fit the one booklet design in the bank. **KEEP.**

### derotate.py and to_a4.py
- **Role.** One-off normalisations of committed PDFs, run by hand (adding_a_course.md:138-140, 148-150). `derotate.py:78-89` uses PyMuPDF's `remove_rotation`; `to_a4.py:108-119` uses `show_pdf_page`.
- **Problem with `to_a4` as a general step.** If any page is not portrait A4 it scales the whole document, keeping proportions (110, 114). A landscape page (old Higher Chemistry schemes, 842 × 595) would shrink by 0.707. It is safe today because it has only been run on AH Computing Science 2018's A3 copy. As a general ingest step it should scale by the short side and keep orientation.
- **TypeScript.** One `ingest` command (about 60 lines). mupdf.js has neither helper:
  - rotation: prepend `q a b c d e f cm` and append `Q` around `/Contents`, rotate the MediaBox/CropBox and set `/Rotate 0`;
  - A3 to A4: wrap the content in a scaling `cm` and set the MediaBox.
  - Or keep the two Python scripts (open question 4).
  - mupdf.js's `page.run` applies the page transform including `/Rotate`, so the page model may read turned pages upright on its own (unverified). The drawing files and the originals' SVG still benefit from normalised PDFs.

### The index files
- The question, scheme and parts files are shaped as above. Coordinates carry float32 noise (`116.0901870727539`), not the converter's 0.01 pt.
- There are three files per paper, and the scheme data overlap: the ms file holds per-question segments, and the parts file holds per-part rows inside them.
- The `mcq` dict keeps two-column page order (`"1","21","2","22",…` in old AH Chemistry 2010).
- **They are not what gets converted.** spec.py moves question boundaries in schemes (`_ms_bounds` 195-218), row boundaries (`_snap_rows` 293-331) and part boundaries (`_snap_parts` 260-290), fills uncovered bands (`_fill_gaps` 81-122) and drops repeated headers (`_past_header` 125-142).

---

## 2. Can the index be a stage of the TypeScript converter?

**Yes for the page model and the code; no for the lifecycle.**

### What one model gives
- **One interpretation of each page's content stream.** Today a question-paper page is interpreted by:
  - the index tools: `words`; `dict` twice (once in the questions.py process, once in parts.py); `rawdict` (`widened`); `get_drawings` (`outlines`); plus a raster and another `get_drawings` on two-column pages;
  - the converter: `get_texttrace`; `rawdict` for `_visible`; `get_drawings(extended=True)`; `get_image_info`; rasters for ink;
  - `names.py`: `get_texttrace`, `get_fonts`, an SVG export per page, and a 150 dpi raster.

  A mupdf.js custom Device (`fillText`/`strokeText`/`clipText` with `Text.walk` → `showGlyph(font, trm, gid, ucs)`, the path calls with `Path.walk`, `fillImage`, `clipPath`/`popClip`) gives glyphs, paths, pictures and clips in one pass.
- **Named glyphs.** This removes the 18 garbled-label injects. It also removes the dead `\x0b`/`\x0c` branch, `edge_chars`' `rawdict` (Imprint's control-coded glyphs, questions.py:413-421), MuPDF word-segmentation artefacts (`JOINED` "31.The", the stop set apart "17 ."), and `slots._label_glyphs`' workaround for index boxes "a glyph off the label" (slots.py:30-40: 4 of the index's 2,742).
- **The converter's furniture** (headers, MARKS header, margin note, footer, "(continued)", "[Turn over") replaces the word-based versions in `header_y`, `content_top`, `footer_y`, `cut_turn` and `regions_between` (parts.py:257-278). `converter/furniture.py:172` itself still reads the word cache for `footer_y`.
- **The drawing store** gives row rules, column dividers and outlined characters with no extra MuPDF calls.
- **spec.py's corrections become the index's own**, so the reviewed index equals the converted regions.

### What would be lost, and how to keep it
1. **The index as an artifact the classification is keyed on.** `facts.py` writes classification files once (facts.py:301-303) and `check.py` requires the parts to be the index's, in order (check.py:29-40). If the converter re-derived parts on every run, a rule change could silently re-key paid labels.
   → Keep `index` as an explicit command writing committed files. Treat a changed label set as breaking (must be accepted); region changes are routine.
2. **Independence from glyph naming.** The index would depend on the course's names table (minutes cold in Python).
   → If the table is missing, run with U+FFFD; the facts check then flags unreadable labels, as it does today.
3. **The grep-able word cache.** → An explain/dump command.
4. **Rules written against MuPDF's word segmentation** (`NUM` "N." as one token, `JOINED`, "17 .", the `TOTALS` "(3,4)" token, "Ii").
   → They must be restated on glyph runs (G1 below). The oracle diff catches the differences.
5. **Override coordinates** were taken from word tops. → The (page, y, x) tolerances (4 pt and 8 pt, parts.py:184 and 346) absorb the change. Snap each inject to glyphs.

### No dependency cycle
`profile.number_x` is computed from index boxes (profile.py:77-82) but only `assemble.py:163` uses it. `furniture` uses only `prof["totals"]` (furniture.py:260). So the order page model → furniture and marks measures → index → `number_x` works.

Today `kept` stamps every measure with the index file's mtime (page.py:840-842), and `distinct_ids` uses the index files' mtimes (spec.py:38-40). Rewriting an index, even unchanged, therefore re-makes every document's profile, text profile and furniture on the next run.
→ Stamp by content hash, and write index files only when their content changes.

### Speed
- The index tools' own runtime is not the converter's problem (they run when papers or rules change). I did not run them; their cost is dominated by the MuPDF passes measured above.
- In TypeScript, on the cached page model, the stage needs no MuPDF calls at all (except an optional fallback raster) and should take seconds for all courses.
- The bigger gains are avoiding the converter cache invalidation above, and moving spec.py's per-question snapping out of every run.

---

## 3. Rules tuned to courses or papers: general, course.json, or generalisable

**General (keep):**
- landscape scheme pages read at their own width (marking.py:89);
- turned pages and A3 copies handled at ingest (derotate, to_a4 with the orientation fix);
- fourth-level labels (`SUBROMAN`);
- preambles, `[BLANK PAGE]`, `[Turn over` and `[END OF`, acknowledgements;
- Paper 2 found by its cover;
- `SECTION n` headings;
- stacked labels in one scheme cell;
- the sub-item cuts;
- lead-ins (they moved 105 parts of other courses, all corrections: 42b5c72b0);
- callouts and items;
- the old-layout two-column bands.

**Belong in or come from course.json:**
- the answer letters → `options` (marking.py:29);
- the Paper 2 thresholds (20, 12) and `pi > 3` → the series' `mcq` (questions.py:259, 263, 284);
- the ruled answer space and sections are already from course.json (parts.py:629; questions.py:490);
- the two-column gate (old layout with multiple choice: questions.py:104) is from course.json today, but could be measured instead (columns where numbers cluster at two x positions beside a rule or gutter).

**Could be measured per document instead of constants:**
- the number column (W·0.16; the 12 pt and 15 pt drift rules; the "Question" header span);
- the label columns (W·0.13, 0.17, 0.23, 0.24, 0.3; ±6/+2; the 12 pt figure-letter rule; `LETTER_X`);
- the question-number style (face in questions.py, weight in marking.py);
- region emptiness (thresholds of 70, 20, 15 and 20 pt);
- row rules;
- marks set close to their text.

**Scheme letters misread.** The shifted-font and control-code cases go away with named glyphs. "Ii" (parts.py:37) needs checking against the named glyph. Genuine misprints stay as overrides.

**Cover numbers and note numbers.** "Read carefully" stays as a vocabulary phrase. The note numbers fall under the style rule (G2).

---

## 4. What the overrides say

Every `courses/*/*_overrides.json` (16 courses):

**`parts_overrides.json`: 28 question entries**

| Cause | Count | Where |
|---|---|---|
| Text layer garbled (shifted font, control-code brackets, unnamed glyphs) | **18** | N5 Physics 10 (2016 ×7, 2018 ×2, 2019); Higher Physics 4 (2017 Q12 b/b.i, which has no note but is verified shifted; 2018 Q5, Q9; 2020 Q1); AH Chemistry 3 (2016, 2018, 2020 Q4); Higher Chemistry 2023 scheme Q1 |
| Genuine scheme misprints or omissions | 6 | old AH Chem 2015 Q1 (second "b i"); Higher Chem 2026 Q11 ("(c)" for (C)); N5 GC 2024 Q4 ("(vi)" for (iv)); AH GC 2019 Q5 (scheme reprints "(c)" for (c)(ii)); AH Maths old 2015 Q15 (row unlabelled); AH Physics old 2013 Q9 ("A"/"B" for (a)/(b)) |
| Mark set closer than 1.5 em to its text | 2 | N5 Physics 2014 Q3; N5 CS 2014 Q20 |
| Unbracketed items "A", "B" | 1 | N5 CS 2016 Q19 (paper and scheme) |
| Ninth letter (i) after (h) | 1 | AH Chem 2020 Q12. Since covered by `ninth_letter` (42b5c72b0): drop after a check |

**Other override files**
- `question_overrides`: 1 entry, Higher Physics 2016 Section 2 Q1 (initial commit). Very likely obsolete since the "alone" rule; its box is approximate.
- `facts_overrides`: 10 question entries, almost all scheme data (empty Max-mark cells, a mark outside its column, marks buried in working, Higher GC 2017 Q4's single row for nine items). The exception is AH Physics old 2013 Q7(a), a mark printed a line above "(a)". `slots.py` now reads that case as a rule (docs/converter.md:270-271), but `facts.py` excludes it by hand (facts.py:154-158). One shared marks reader would drop this entry too.
- `text_overrides`: 1 (data missing from the PDF). `credit_overrides`: 1 (not index).

**Where the rules are weakest**
1. **Reading the text layer instead of named glyphs:** 64% of the parts overrides.
2. **Two marks readers that disagree** (slots' distance rule against facts' column-edge rule): 2 parts entries plus 1 facts entry.
3. **Scheme labels:** 8 of the 28 entries are `ms_inject`, and the scheme side carries the most per-paper rules (reprinted, ranged, stacked, first sub-row, rows below a part, the letters filter, stray romans, slivers, sub-row cuts). What fits is one model: align the scheme's labels to the paper's known part tree (G7).
4. The genuine misprints are rightly done by hand.

Several entries have no note (Higher Physics 2017 Q12, AH GC 2019 Q5, AH Maths old 2015 Q15, AH Physics old 2013 Q9). The TypeScript override type should make `why` required.

---

## 5. Question-tuned rules

`n/c` means the rule dates from the initial Higher Physics commit f9d05b717. The G-rules are defined after the table.

| # | file:line | Rule | Question(s) / commit | Verdict |
|---|---|---|---|---|
| 1 | questions.py:21,76-77 | `JOINED` "31.The" | old AH Chem 2011, 8899bf2f2 | GENERALISE → G1 |
| 2 | questions.py:71-74 | stop set apart "17 ." | revised Higher Chem 2012, bcd7b6568 | GENERALISE → G1 |
| 3 | questions.py:20; marking.py:12 | `NUM` accepts "," | n/c | KEEP inside G1 |
| 4 | questions.py:78 | number x < W·0.16 or 0.45-0.58 | n/c | GENERALISE → G2 (measured column) |
| 5 | questions.py:83-85 | a word within 45 pt follows, or alone (>100 pt) | n/c; old AH Maths 2007 Q16, f65f101ad | GENERALISE → G2 |
| 6 | questions.py:81-82 | bold "strong"; right column's left neighbours within 5/20 pt | old Higher Chem 2015 Q23, Higher 2020 P1 Q22, bcd7b6568 | KEEP bold as the core of G2; 5/20 pt → relative to the divider |
| 7 | questions.py:287-289 | indented number > 12 pt is no question | old AH Chem 2011 Q5, 8899bf2f2 | GENERALISE → G2 |
| 8 | questions.py:290-293 | face of the first number | AH CS 2017 Q2(d), 4d1da66f2 | GENERALISE → G2 (shared with #34) |
| 9 | questions.py:259,263,284 | (20, 12), `pi > 3` | HP's 20 MCQ, f65f101ad | GENERALISE → G3 |
| 10 | questions.py:265 | "Read carefully" cover | old AH Maths 2007-11, f65f101ad | KEEP (vocabulary phrase) |
| 11 | questions.py:294 | expected..expected+3 | n/c | KEEP |
| 12 | questions.py:308; common.py:203-214 | 6 pt above; `line_top` reach 30 (not into the MARKS header) | Higher 2012 Q29, AH Maths 2025 P1 Q2, 7fd62fd93 | KEEP → G12 |
| 13 | questions.py:312-316 | matrix rows above the number line | old AH Maths 2011 Q4, fa095fb26 (same question in spec.py:104-106) | GENERALISE → G12 |
| 14 | questions.py:333 | right-column continuation < 70 pt skipped | n/c | GENERALISE → G4 |
| 15 | questions.py:359 | next question < 20 pt below the page top → stop | n/c | GENERALISE → G4 |
| 16 | questions.py:355 | skip `[BLANK PAGE]` | N5 CS 2026 p14, 82ea6880c | KEEP |
| 17 | questions.py:246-249 | `ends_paper` phrases, < 8 words | n/c and later | KEEP (vocabulary) |
| 18 | questions.py:32-42 | old layout's "Marks" heading; text left of it may start higher | revised Higher Chem 2015 Q10(b)(iii), bcd7b6568 | GENERALISE → G10 |
| 19 | questions.py:113-172 | pixel divider (72 dpi, ink < 170, 10/30/15%) | n/c; c69603f71 | GENERALISE → G11 (drop the raster if unused) |
| 20 | questions.py:175-202 | vector divider (0.5 pt rule lost between pixels) | old AH Chem 2013, Revised AH 2014, 8899bf2f2 | KEEP (becomes primary) |
| 21 | questions.py:338-342 | a column ends at its band's rule only if a question follows below | old Higher Chem 2007 Q4, c69603f71 | KEEP |
| 22 | questions.py:364-407 | preambles "Questions 24 and 25 refer…" | N5 2019, 2020, 2024, 2025; AH 2026, old 2010, 2014; 8899bf2f2 | GENERALISE → G8 |
| 23 | questions.py:464-483 | `AHEAD` (q == 1 only, 40 pt left) | Higher GC 2025-26, AH GC 2025; 42b5c72b0 | GENERALISE → G8 |
| 24 | questions.py:410-438 | edge chars, widened 30 pt | old AH Chem 2010 Q35, 2012 Q29, 2014 Q20-22, 2015 Q25-28; old Higher Chem 2009 Q39; 232e1d07a | KEEP the concept; restrict to two-column pages (the W·0.04 ≈ 24 coincidence); glyphs replace `rawdict` |
| 25 | questions.py:229 | MCQ page region (24, W−24) | N5, 0c4bd67fb | KEEP |
| 26 | marking.py:29 | key letters `[A-E]` | n/c | GENERALISE → `course.json` `options` (high confidence) |
| 27 | marking.py:13 | `TABLE_HEADER` words | n/c | DROP → header-row test with `HEADER_WORDS` |
| 28 | marking.py:44 | the key comes from the page holding most of it (pages with < 5 entries stop it) | old Higher Chem 2007, bcd7b6568 | KEEP |
| 29 | marking.py:52-54 | `content_top` 2%/3%/−5 | n/c | GENERALISE → G10 |
| 30 | marking.py:73-80,122-123 | row starts under a ≥ 100 pt rule within 16 pt (+0.1) | Higher GC 2015 Q3, Higher CS 2023, d847e94f1 | GENERALISE → G5 |
| 31 | marking.py:94-97,107 | under the "Question" heading; drift 15 pt | AH CS 2017 p5+, old AH 2008, Revised AH 2013; 4d1da66f2, 2f2c58027 | GENERALISE → G2 (measured per page) |
| 32 | marking.py:128-133 | header row within 50 pt above the next question | N5 CS 2022 Q1, 4d1da66f2 | GENERALISE → header rows by `HEADER_WORDS` + G10 |
| 33 | marking.py:134,144-154 | segment ≤ 15 pt dropped; "Total marks" row | n/c; N5 D&M 2014, d847e94f1 | GENERALISE → G4 (totals are furniture) |
| 34 | marking.py:104,112-114 | another weight accepted if "(a)" follows / first row under the header | AH Chem 2016 Q9, Higher GC 2016 Q4; 8899bf2f2, 42b5c72b0 | KEEP as G2's exception clause |
| 35 | marking.py:141,159-160,183 | END / Paper 2 cover; rows-begin headings; old AH Maths after the principles | 2f2c58027, f65f101ad | KEEP (vocabulary) |
| 36 | parts.py:36 | `\x0b`/`\x0c` → brackets | n/c | **DROP (dead code)** |
| 37 | parts.py:37-38 | "Ii" → "ii" | old AH 2010 scheme, 2f2c58027 | KEEP unless the named glyph reads "ii" (check) |
| 38 | parts.py:48-52,112 | bare label limits W·0.13/0.17; header span −6/+2; 0.23/0.24 W; capitals 0.3 | n/c; 2013 AH schemes, 2f2c58027 | GENERALISE → G6 |
| 39 | parts.py:75-91 | bare 'v' and up only after its predecessor (velocity) | n/c | GENERALISE → G7 |
| 40 | parts.py:94,122-128 | `STRAY` marks; U+2003 word left of a label | Higher CS 2021 Q17, AH Chem 2019 Q9(b)(ii) | KEEP |
| 41 | parts.py:95 | `TOTALS` "(3,4)" left of a label | old AH Maths 2012, f65f101ad | KEEP |
| 42 | parts.py:104,108 | bare letter where the numbers stand (< 5 pt) | AH Maths "c = −28", f65f101ad | GENERALISE → G6 |
| 43 | parts.py:114 | bare letter within 4 pt of what follows is a formula's | AH Maths 2018-24, AH Physics old 2011, e9bfbefdf | KEEP |
| 44 | parts.py:135-147 | reprinted question in the scheme | old AH Maths 2013 Q3, Q4, Q10, Q13, Q15; 92543eeb2 | KEEP (precise statement; one document: count hits) |
| 45 | parts.py:153-164 | outlines (filled curved shapes < 40×60 pt) | AH Maths 2019, cd002190b | GENERALISE → G12 (share maths.py's outline test) |
| 46 | parts.py:167-178 | stacked labels in one cell (12 pt; −2..4 pt) | AH 2024; AH Chem 2019-26 | KEEP (em-relative) |
| 47 | parts.py:227-244 | `rule_ys`/`snap_to_rule` (100 pt, 16 pt, +0.5) | n/c | GENERALISE → G5 |
| 48 | parts.py:257-278 | continuation-page furniture by words (45 pt window; cut-through guard) | AH D&M; Higher GC 2024 Q2(d); d847e94f1 | GENERALISE → G10 |
| 49 | parts.py:317,323 | "A." (Revised Higher Chem 2015); sub-item letters within 10 pt (old AH 2011: 89/97 pt) | bcd7b6568, 2f2c58027 | KEEP |
| 50 | parts.py:349-353 | slivers < 20 pt with no word | old AH Chem 2013, bee34aa08 (same as spec.py:118-119) | GENERALISE → G4 |
| 51 | parts.py:356-364 | letter > 12 pt right of the page's leftmost | old AH Chem 2010 Q5, Revised AH Physics 2015 Q12; 8899bf2f2 | GENERALISE → G6 |
| 52 | parts.py:367-372 | romans before the first letter are callouts | Higher GC 2026 Q5, 42b5c72b0 | KEEP (general lookahead) |
| 53 | parts.py:375-397 | items under a part printing its own mark | GC, 42b5c72b0 | KEEP |
| 54 | parts.py:400-416 | ninth letter | Higher GC 2024 Q2, N5 GC 2014 Q6, AH Chem 2020 Q12 | KEEP inside G7 |
| 55 | parts.py:419-483 | lead-ins (4 words, 4 lines, face check, not above the part's own mark) | GC/D&M; N5 CS 2018 Q18; AH CS 2017 Q4; Higher Chem 2015 Q6(b)(i); AH Maths 2026 Q5 | KEEP (rebase on paragraphs) |
| 56 | parts.py:486-519 | sub-part heading carrying its mark | Higher GC 2021 Q4(a), 42b5c72b0 | KEEP, but count hits: if one question, an override is simpler |
| 57 | parts.py:522-580 | after a ruled answer space → the next part | Higher GC 2017 Q1(d), N5 GC 2024 Q2(d), N5 D&M 2019 Q1, N5 GC 2017 Q2(g); d847e94f1 | KEEP |
| 58 | parts.py:583-599 | "(i) to (iv)" range row | Higher GC 2017 Q4(a), 42b5c72b0 | KEEP; count hits (that question needed a facts override anyway) |
| 59 | parts.py:642-645 | scheme letter naming no part ("(g)") | Higher Chem 2024 Q1(d), bcd7b6568 | GENERALISE → G7 |
| 60 | parts.py:653-661 | first sub-row labelled with its parent | old AH 2014 "6 b", 2f2c58027 | KEEP (alignment) |
| 61 | parts.py:666-671 | row below a part without parts | N5 2015 "9 (a)(i)"; old AH 2008 Q10(b); old AH 2013 Q10; 63c4da6dc | KEEP (alignment) |
| 62 | parts.py:675 | `\.[A-D]$` | fb04dd394 (CAPITAL widened later) | GENERALISE → `vocabulary.CAPITAL` (high confidence) |
| 63 | common.py:229-239 | `footer_y` ("Page" in a sentence; `[Turn over` per column) | old Higher Chem 2011 Q1, 2008 Q20; bcd7b6568, c69603f71 | GENERALISE → G10 |
| 64 | answer_space.py:22-23,43-56 | margin 125, writing area 70-760, booklet phrases | AH Maths booklets | KEEP (one booklet design; could be measured) |
| 65 | question_overrides | HP 2016 S2 Q1 | f9d05b717 | DROP (check) |
| 66 | parts_overrides | 18 garbled injects; 2 marks; the ninth letter | various | DROP after G9 and named glyphs (check each through the facts check) |

### The general rules (each stated precisely)

- **G1. A question number on glyphs.** The first glyph run of a line in the number column: one or two digits, then "." or "," within 3 pt. Whatever follows, glued or apart, belongs to the question. *Subsumes #1-3. High confidence.*

- **G2. One question-number style and column per document.**
  - Numbers share one style (font family and bold) and stand at one x per page parity (±7 pt). The first accepted "1." sets both.
  - A number in another style is accepted only if it is the expected next number and either a part label follows on its line or (in a scheme) it is the first row under a page's header.
  - *Subsumes #4-5, 7, 8 and 31, and the face, weight and drift checks. Medium confidence; needs the oracle diff.*

- **G3. Paper 2 from course.json.**
  - Paper 2 starts at a "Paper 2 … Total marks" cover, or at a restart at 1, once the series' `mcq` questions have been seen.
  - Cover: `expected > mcq` (two written papers: `> 1`). Restart: `expected > mcq/2`.
  - *Cover: high confidence. Restart threshold: medium.*

- **G4. An empty region is no region.** A region (question continuation, part or scheme row) holding no glyph, drawing or picture outside furniture is dropped. A region with content is never dropped for being short.
  - *Subsumes #14, 15, 33 and 50, `spec._past_header` (125-142), and `_fill_gaps`' empty-band case (59-61, 97-104). Medium-high confidence.*

- **G5. One row-rule model.**
  - Row rules are horizontal rules at one height (±1 pt) whose pieces span at least 100 pt, with gaps only at column joints.
  - A row starts at the nearest row rule within 16 pt above its first label or number.
  - A boundary with no rule near it moves above any line it would cut.
  - One convention for which row owns a rule (docs/converter.md:587-589).
  - *Subsumes #30 and 47 and spec.py's `_row_rules`/`_ms_bounds`/`_snap_rows`. Medium confidence: the three offsets must be reconciled.*

- **G6. Measured label columns per page.**
  - Each family's first label sets its column. Later labels must stand within 4 pt of it. A letter more than 12 pt to the right is a figure's. A label never stands at the number column.
  - In schemes: under the "Question" header's span, or else the measured columns.
  - *Subsumes #38, 42 and 51 and `ninth_letter`'s column test. Medium confidence.*

- **G7. Labels by sequence, and schemes aligned to the paper.**
  - A token is accepted at level L only as the successor of the current label at L, or as the first of L under the current parent. For the ambiguous i, v and x, the column decides.
  - A scheme label must name a part of the paper's tree, after the current one.
  - The vocabulary's upper bounds (h, A-F) then become unnecessary.
  - *Subsumes #39, 54 and 59. Reprinted, ranged, stacked, first sub-row and rows-below-a-part stay as alignment cases. Medium confidence; a rewrite, so check against the oracle.*

- **G8. Set-up lines naming later questions.**
  - Lines between two questions (or above a page's first question) that name later questions by number go with the first question named; the others named take them as their first region.
  - Examples: "Questions N and M refer/relate…", "For questions 1 (a) to (f)…", "Refer to supplementary sheet … question 1".
  - Never an instruction such as "Answer questions 1–20 on the answer sheet".
  - *Subsumes #22-23. Medium-high confidence.*

- **G9. One marks reader.** A part mark is a number (or "2,2") whose right edge is on the page parity's measured marks edge (±2.5 pt), with no "Total" on its line. In the old layout, by the measured centre (±4.5 pt). This is what `facts.paper_numbers` does (facts.py:79-106), shared with the converter's `slots`. *Drops the two `marks` overrides and `CLOSE` (slots.py:18-19). Medium confidence.*

- **G10. Furniture defines a page's content area.** The page's running header, MARKS header, margin note, footer, "[Turn over" and "(continued)" come from the converter's furniture model. *Subsumes #18, 29, 32, 48 and 63. Medium-high confidence.*

- **G11. Column divider from vectors.** The longest vertical rule in the page's middle fifth (pieces less than 6 pt apart joined), at least H/6 long and crossed by no text row. Otherwise, the widest text-free gutter near the middle. The raster only if a page needs it. *Medium confidence: compare the raster and vector paths on every two-column page first.*

- **G12. A line's ink.** The top of the glyphs and small filled curved shapes vertically connected to the line (within 30 pt), including glyphs inside a tall bracket pair on it. *Merges `line_top`, `start_y`'s bracket rows and `outlines`. Medium confidence.*

---

## 6. Simplification

**Dead or nearly dead**
- parts.py:36 (`\x0b`/`\x0c`).
- `widened`'s accidental match on modern segments (questions.py:430).
- `vocabulary.py`'s stale docstring (3-4).
- The word cache.
- `TABLE_HEADER`.
- The likely-obsolete question override and AH Chemistry 2020 Q12 override.

**Duplicated across modules, inside and outside this set**
- **Line grouping:**
  - common.py:221-223 (`round(y/4)` buckets);
  - parts.py:62-69 (4 pt) and 440-445 (3 pt middles);
  - questions.py:70 (box contains the centre ±2), 456-461 (`round(y)`) and 479;
  - marking.py:17-18 (centres within 5 pt);
  - parts.py:121 and 506-507;
  - facts.py:47-50;
  - answer_space.py:41;
  - questions.py:374.
  - The converter's `lines.rows` (lines.py:27) should be the only one.
- **Bold:** questions.py:48 (`"Bold"`, case-sensitive), marking.py:63 (case-insensitive), page.py:95 (also "black").
- **Row rules:** see G5. `tables.py` and `furniture._header_bands` also find scheme borders.
- **Marks column:** facts.py:53-76 and 109-121, profile.py:60-103, slots.py.
- **Top of the content area:** questions.py:26-42, marking.py:52-54, parts.py:257-278, spec.py:81-142, furniture.py.
- **Footer and paper end:** common.py:229-239, questions.py:240-249, marking.py:141-142, furniture.py's `FIXED`.
- **"continued":** parts.py:129, 262 and 268; questions.py:38; furniture.py:246-257; spec.py:126-127.
- **Outlined characters:** parts.py:153-164 against maths.py's outline detection.
- **Reading the PDF separately:** `supplements.py` and `credits.py` (outside H2) also read PDFs on their own (`dict`, `rawdict`, `get_drawings`, rasters). They have the same reason to sit on the shared page model.

**Parameters and data model**
- `(paper, pages, page_no, pg)` and `(segs, pages, paper, column)` are threaded through most functions; positional `found` tuples; module-level caches keyed by `(paper, page)`. One `IxDoc` object with per-page measures removes all of this.

**Merges**
- `marking.py`'s rows, `parts.py`'s scheme side and spec.py's `_ms_bounds`/`_snap_rows` → one scheme index.
- `preambles` and `ahead` → G8.
- `lead_ins`, `headed` and `after_spaces` decide the same question: which blocks between parts k and k+1 belong to k+1. That can be one boundary pass over the question's blocks with three predicates.
- `facts.py`'s marks readers → the document measures.
- `derotate` + `to_a4` → `ingest`.

**Splits**
- `parts.py` into label reading and sequence (G7), the tree and its regions, and scheme alignment.

---

## 7. TypeScript notes

### Python semantics that would silently change
- **`round()` is half-to-even.** It is used for bucket keys at common.py:223, questions.py:459-460 and 479, parts.py:266, answer_space.py:41, and facts.py:61 and 72. JavaScript's `Math.round` rounds half up, so exact .5 values change bucket (y = 130.0 → `round(32.5)`). Override ys are integers. Port the line model rather than the buckets.
- `round(space, 1)` (answer_space.py:74, 113) differs from `toFixed` at exact ties.
- **Tuple sort keys:**
  - marking.py:106 `sorted(found)` compares (y, n, x, box-list, bool);
  - questions.py:283; parts.py:65-69 and 323.
  - These need explicit comparators. JavaScript's sort is stable, as Python's is.
- **`max`/`min`/`next` with a key return the first extreme** (marking.py:41; questions.py:154, 170).
- **`Counter.most_common` breaks ties by insertion order** (facts.py:61, 73).
- **JSON key order:** the `mcq` dict's two-column insertion order (`"1","21","2",…`) becomes ascending order in a JavaScript object (integer-like keys come first, sorted). Use a `Map` or accept the sorted order.
- **JSON numbers:** Python writes integral floats as `114.0`; JavaScript writes `114`. The indexes also carry float32 noise. Round to 0.01 pt and use one canonical writer.
- **Regexes:**
  - Python's `\s` also matches `\x1c`-`\x1f` (both match `\v` and `\f`), at parts.py:36, 131 and 317.
  - Python's `\d` matches all Unicode decimal digits (questions.py:20-21, marking.py:12, parts.py:95, 104 and 123).
- **String methods:** `str.isdigit` (Unicode, e.g. "²": questions.py:71), `isupper`/`islower` (Unicode), and `strip()` (strips U+2006 and U+202F but not U+200B; JavaScript's `trim` also strips U+FEFF) at parts.py:114, 122 and 458 and marking.py:25 and 29.
- **Import-time state:** `COURSE` (common.py:22) and `OVERRIDES` (questions.py:22, parts.py:29, slots.py:18) → an explicit course context.
- **Determinism:** `sorted({...})` (parts.py:676) once fixed a set-order nondeterminism (1bf73024c). JavaScript's `Set` is insertion-ordered; keep the explicit sort.

### PyMuPDF helpers and their mupdf.js replacements
- `get_text("words")` (words.py:21; answer_space.py:41, 42, 68): no equivalent. Build from `StructuredText.walk` chars, or better from the page model's rows and chunks.
- `get_text("dict")` spans with flags (questions.py:49, marking.py:63) and `"rawdict"` chars (questions.py:418): the page model's glyphs (`Font.isBold()`, `getName()`). If StructuredText is used at all, build it without images.
- `get_drawings()` (questions.py:180, marking.py:77, parts.py:161 and 233): Device `fillPath`/`strokePath` with `Path.walk`. "re" items must be recognised from moveTo + 3×lineTo + closePath unless a rect callback is exposed. Use the converter's drawing store (page.py:575-611).
- `get_pixmap(dpi=72, clip, csGRAY)` (questions.py:123): a `DrawDevice` on a `Pixmap(DeviceGray, bbox)`; fallback only.
- `remove_rotation` (derotate.py:84) and `show_pdf_page` (to_a4.py:114): PyMuPDF-only. Rebuild with PDF object edits (section 1).
- `page.rotation` (words.py:19): the `/Rotate` entry.

### Data layout
The index needs little: rows sorted by top (`Float32Array` top, bottom, x0, x1, plus token ranges), tokens (box, style id, text offset), h-rules sorted by y and v-rules sorted by x, and per-document measures. Words-in-rect and line queries then become binary searches. Reuse the converter's glyph store; do not over-engineer the index.

---

## 8. Proposed TypeScript shape

| Module | Contents | Lines (approx.) |
|---|---|---|
| `index/doc.ts` | `IxDoc` from the page model: rows and tokens, furniture flags, h/v rule arrays; measures: number style and column per parity (G2), label columns per page (G6), marks edges and centres (G9, shared with slots, facts and profile), row rules per page (G5), content top and footer (G10), two-column bands (G11) | 260 |
| `index/questions.ts` | `findQuestions(doc, series)`: anchors (G1-G3), segments (G4), set-up lines (G8), edge widening on two-column pages, sections, text | 300 |
| `index/scheme.ts` | `indexScheme(ms, questions, options)`: answer key, rows (G5), question boundaries (was `_ms_bounds`) | 140 |
| `index/labels.ts` | `readLabels(region)` → `LabelToken[]`; `parseTree(tokens, cols)`: sequence parser (G7) with callouts, items, ninth letter, stacked, ranged, reprinted | 230 |
| `index/parts.ts` | regions per part; one boundary pass (lead-ins, headed, after-spaces, formula reach that was `_snap_parts`); `alignScheme(tree, tokens)` (letters filter, first sub-row, rows below a part, sub-item cuts) | 380 |
| `index/overrides.ts` | typed `{inject, ms_inject, marks, question}` records, each with `why`; snapped to glyphs | 60 |
| `index/write.ts` | 0.01 pt rounding, canonical JSON, write only if changed, content hash, label-change report (breaking) | 60 |
| `vocabulary.ts` | label families and every structural phrase | 80 |
| `booklet.ts` | answer space from booklets | 80 |
| `ingest.ts` | derotate + A3/A4, orientation kept | 60 |

**Main types:** `Region {page, rect: Box}`, `QuestionEntry`, `SchemeIndex`, `PartsEntry {stem, parts: Part[], ms: Map<label, Region[]>, msLab}`, `LabelToken {seg, y, x, letter?, roman?, box, text}`.

**Size: about 1,650 TypeScript lines** (about 1,300 for the index stage itself) against about 2,150 Python lines today:
- 1,684 assigned lines;
- about 45 lines of common.py helpers;
- about 40 lines of facts.py helpers that parts.py uses;
- about 230 lines of spec.py boundary code;
- about 140 lines of furniture/profile/slots logic that `doc.ts` shares.

**Overrides:** 30 entries → about 7.

**Validation:** port, run on all 16 courses, and diff against the committed indexes. Part trees must be identical (classification); region differences must each be an improvement. Then apply G2/G4-G7, G9 and G11 one at a time, each reviewed by its own diff. Also list how `catalogue.merge_identical` changes when the index text reads shifted lines correctly: that changes which repeated questions merge, which is visible on the site.

---

## 9. Open questions for you

1. **Index lifecycle.** An explicit `index` command writing committed files, consumed verbatim by the converter (my recommendation: it keeps the classification's part labels and the git-diff review). Or derived on every converter run, with the committed copy only as a check?
2. **Port first or generalise during the port?** Porting the rules as they are (part trees identical to today's) and then generalising G2, G4-G7 and G9-G11 as separate reviewed changes is safer for the paid classification keys. Generalising during the port is faster but mixes port bugs with rule changes.
3. **One index file per paper** (questions, key, scheme rows and parts together) instead of three, rounded to 0.01 pt? It is an internal format, but it changes what you review in `git diff`.
4. **Python leftovers.** Should `derotate`, `to_a4` and `answer_space` move to TypeScript (an `ingest` command), or stay as Python one-offs if a Python environment remains for other tools?
