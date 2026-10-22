<!-- Appendix to docs/typescript_rewrite.md. -->
> **Analysis for the TypeScript rewrite, 2026-10-22** (assemble.py, reset.py, scheme.py, layout.py and the site's rendering core). The Python code as it stood that day (commit af809e735 and the working tree then), read line by line; line numbers drift as the code changes, and the scratch scripts it names were not kept. The plan that draws on it: `docs/typescript_rewrite.md`.

# Group E report: assembly, re-setting, schemes, the layout model

Everything below comes from reading the code and git history, plus read-only scans of `site/data/*/q/*.json` and `courses/*/review/*.{reset,times}.json`. I did not run the converter.

## Headline findings

1. **The layout "twin" can simply go.** `layout.py`'s placement is already `site/js/core/layout.js`'s `place()`. The converter-only parts reduce to three things:
   - a printed-font width measure (used by the layout check);
   - unit-size MathJax widths (`TYPESET`);
   - a `ph` placeholder branch.

   The core needs only small hooks to cover these (§4).
2. **Re-breaking exists twice and the two disagree.**
   - `reset._rebreak` (reset.py:107-145) and the editor's `txRebreak` (edtext.js:84-129) implement the same idea, with different tolerances and different rules for the space at a break.
   - The converter's version flows words across hard breaks and writes every break of a re-broken paragraph back as `{"lb":1}` (reset.py:143). Hard breaks are lost on the 126 re-broken paragraphs.
   - `_connective` (reset.py:148-150, old 2011 scheme Q23) patches one symptom of this.
3. **The re-setting's overlap check is blind inside tables and groups.**
   - `_overlaps` runs only on a frame's top-level objects (reset.py:702). `_table` never calls it (reset.py:705-718).
   - 74-90% of scheme texts sit in table cells (Higher Physics ms: 12,637 cell texts against 1,360 top-level).
4. **Figures never enter table cells.**
   - Cells take their objects (assemble.py:539) before figures are clustered from what is left at frame level (assemble.py:566). `_nest` moves only tables (assemble.py:236-253).
   - So a graph's labels inside a cell become cell texts. In Higher Physics, 55 of 169 scheme figures have 135 cell texts inside their box and no labels of their own (e.g. modern_2015_p2_q2 (b)(iii): 8).
5. **Push-down/grow logic exists in five places:**
   - `reset._compact` (reset.py:524-553);
   - `reset._group`'s option push (reset.py:509-516);
   - `reset._table` row growth (reset.py:705-718);
   - `export._grow` (export.py:142-164);
   - the editor's `edPlace` (editor.js:1065-1086).
6. **The same work is done two or three times per question:**
   - formula readings: `formula_run` runs in the maths check (checks.py:390), again in assembly (assemble.py:74), and a third time for every section in a table cell (assemble.py:212-215). `tex.latex` is not memoised (maths_model.py:124).
   - `tables.grids`: sections.py:130 and assemble.py:196.
   - `underline_rules`: sections.py:135, assemble.py:422, checks.py:467.
   - `_junctions`: assemble.py:425 and 551.
   - a quadratic `dict(ds)` rebuilt once per element (assemble.py:551-552).
7. **`from` is shipped but never read.** It is in every object of the site dataset, about 10.7% of question-JSON bytes (2,000 files sampled). Nothing in `site/js` or `tools/devsite` reads it.

   Its meaning is also muddled: the docs call it the box before re-setting, yet `_grid` (reset.py:891-892) and `_edges_aligned` (assemble.py:889-895, 909-910) shift it.
8. **The code-size machinery is effectively idle.**
   - Since sqa-serif (097be71a1), only 2 question sides set their code smaller, at 0.996 and 0.998 (higher-cs modern_2025_p1_q8, n5-cs modern_2014_p1_q18).
   - That machinery is `_code_scale` (reset.py:204-241), `_label_room` (443-455) and the code branches of `_set_text` and `_labels`.
9. **Scheme concepts with two inconsistent definitions:**

   | Concept | One place | Other place |
   |---|---|---|
   | Marks column | `MARKS_COL` 50 pt (assemble.py:184) | `MARKS_COL` 80 pt (scheme.py:21) |
   | A table's own rules | assemble.py:334-378, `BORDER` 0.6 of the page | tables.py:205-237, `BORDER` 0.9 of the table |
   | Joining rule pieces end to end | assemble.py:385-402, 2.0 pt | tables.py:240-261, `TOUCH` 1.6 pt |

10. **Dead code:**
    - `scheme.LABEL_COL` (scheme.py:20): its users went in e37203d00.
    - `make_layout_fixtures.py:37`'s `piece["row"]` branch: the row model was removed in the same commit.

**Measured context.** The "reset" stage, which includes assembly, is about 435 of 2,940 CPU-s across `courses/*/review/*.times.json` (15%). Re-setting reports over all 16 courses:

| Questions | Touched | Labels shrunk | Texts "fitted" | Paragraphs re-broken | Failing |
|---|---|---|---|---|---|
| 4,914 | 1,059 | 5,189 | 1,690 | 126 | 18 |

---

## 1. assemble.py (949 lines)

### 1.1 Role

**Entry point.** `question(qid, resetting, sp, secs)` (784-867) takes:
- the spec, sections and slots from earlier stages;
- the catalogue (once per process: 791-792);
- the profile, the text profile, and the page model (glyph, drawing and picture dicts).

**It produces** the question dict: `format, course, id, origin, source, type, answer, marks, parts, style, ms_style, pieces, ms, ms_head`, plus private keys. Some private keys are read later through `export.READ`: `_fill, _ph, _src, _at, _space, _space_style, _reset`. Others are popped at different points: `_sec, _x1, _lines, _wide, _page_box, _draw, _h, _reach, _words, _ink, _segs, _others, _out, _options, _drawn`.

**Per piece and region**, `_piece` (522-620) does the following:
1. Section to text object (`_section_object` 98-122): formula runs (39-66), printed words (80-95), `_h` (116-117), `_reach` (125-135).
2. Slot objects (138-154).
3. Tables, with cells taking objects by their middle and texts refitted in cells (187-233).
4. Scheme number and marks slots (216-221, 256-301).
5. Claims (417-426) and ruled answer space.
6. Scheme rule shapes and crossing rules (549-556).
7. Pictures (560-561; ms: 660-673) and option letters (563-565).
8. Figures (566-567) and their files (429-447).
9. Drawn-record coverage (514-519) and nesting (236-253).
10. Crop flags (578-580), `_marks_up` (687-697), answer spaces (623-657).
11. The frame origin (157-170), region stacking (592-597) and placement with `from` (608-616).

**Then** `question()` adds:
- `ms_style` label/num looks (825-836);
- the header row (`_head` 731-778), aligned to the first piece's origin (837-845);
- `_edges_aligned` (870-917), `_at` (847-850), ids (851-865);
- `scheme.schemes` (866) and `re_set` (919-928).

**Called by:** convert.py:137-139, make_layout_fixtures.py:30. Its helpers are used by 10 modules: `walk`/`objects` (934-949), and `formula_run` (checks.py:390, maths_model.py:234, 265).

### 1.2 Speed

**Linear scans of whole-page lists per region, with no index:**
- `_frame` scans every page drawing for vertical rules on both sides (160-161), but only the ms side uses them (166-167). Higher 2023 P2 Q9's page has 107k drawings.
- Pictures are a linear `centre_in` over all page pictures (560); the same page has 21k.
- `_drawn_text` scans all page glyphs (683).
- `_slot_object` builds a dict of all page glyphs per slot (140). `tex.latex` does the same per formula (tex.py:156). The cause: `n` is not the list index because page.py post-processes the list (page.py:131).

**Repeated work:**
- `layout.place` and then `place_runs` on the same section (105, 129).
- `_section_object` again for every cell text (215), and with it `formula_run`: `choose` → `tex.latex`, a `repair.get` SQLite query per formula (63), and `spacing.fit` (65).
- The maths check already made all of these (checks.py:390).
- `_junctions` twice (425, 551).
- `dict(ds)` constructed for every element of a set (551-552): O(n²).
- `_drawn_by` recomputes cell prefix sums per call (455-457).

**Caches:**
- `_vrules`, a page's thin verticals (469, 477-479): becomes a page spatial index in TS.
- `_entries` (781): trivial.

At 10x speed neither cache is needed beyond what the page model holds. The formula reading must be resolved once per formula and shared, not cached ad hoc.

**TS design:**
- region queries go through a per-page static grid or R-tree built with the page model;
- claims and coverage become a `Uint8Array` owner per drawing (`missing`/`twice` in one pass instead of the set algebra at 514-519);
- a page `glyphIndexByN: Int32Array`;
- formulas come from a per-question table filled once (§7).

### 1.3 Question-tuned rules

| # | file:line | What it does | Question(s) | Commit | Verdict |
|---|---|---|---|---|---|
| A1 | 197-201 | A table whose rules run ≥1 line past the region is clipped to it | old 2007 scheme Q10 (a)(i) | 63c4da6dc | **GENERALISE**: one step, "a frame clips everything drawn to its region". It also covers rule shapes (494-498) and row pictures (660-673, A11). |
| A2 | 216-217, 256-263 | Scheme number slot: text = question number in a table's first column / leftmost in a table-less region | old 2007 scheme Q10 (a)(i)(A) | 63c4da6dc | **GENERALISE**: "the region's text spelling the number (stop optional) whose left edge is within 0.5 pt of the region's leftmost text". The first column is the leftmost. Belongs in the slots stage. |
| A3 | 184, 218-221 | Numbers in a ≤50 pt cell, or at the margin edge, become marks slots | modern Max mark column | 68d330282 | **GENERALISE** with scheme.py:21 (S3). |
| A4 | 266-291 | A text of one number per line becomes a marks slot per line | old AH Maths 2008 Q15 (c) | e37203d00 | KEEP (general); move to the scheme-marks step (S6). |
| A5 | 334-378 (20 pt at 341-343; ≥3 equal rules over 0.4 page width at 351; `BORDER` 0.6 at 381; border pieces at 365-377) | A scheme table's own rules | revised 2012 Q21, old 2007 Q22 (d), old 2007 Q10, revised 2014 Q24 / P1 Q28 | c41b9f565, 63c4da6dc, 5cf645527, b190b184f | **GENERALISE**: per scheme page, chain vertical pieces (`TOUCH`). The columns are the chains reaching ≥2 borders (borders: horizontal chains covering ≥90% of the column span) — tables.py `_frame`'s rule, applied per page. A region's scheme rules are the page grid clipped to it, plus horizontal rules ending on grid columns. Region-level heuristics are no longer needed: short pieces chain into page-height rules. Medium confidence. |
| A6 | 385-402 (`RULE_JOIN` 2.0) | Vertical pieces end to end become one rule | revised 2014 P1 Q28 | b190b184f | **GENERALISE**: one chaining function shared with tables.py `_runs` (240-261) and `_frame` (225-232). |
| A7 | 405-414 (`JUNCTION` 1 pt) | Tiny squares where rules meet belong to the rules | 2012 P1 Q21 | dda5cae35 | **GENERALISE**: mark junctions once at page reading ("≤1 pt both ways, touching two h/v rules"), so no stage meets them. |
| A8 | 472-482 | A column rule running into the region from another part's is drawn by each | old AH 2010 scheme Q8 | e37203d00 | KEEP; with A5 it is the grid clipped to the region. |
| A9 | 555-556 | Column rules starting under everything the region prints are the next question's | old AH 2008 scheme Q7 (c) | e37203d00 | KEEP |
| A10 | 593-597 | A scheme row run on over a page joins without a gap | Higher GC 2017 Q4 (a) | a555801d9 | KEEP |
| A11 | 660-676 (`ROW_PICTURE` 3) | A picture across rows is cut at the region | Higher GC 2016 Q1 (f), old AH Chem 2010 Q8 | a555801d9 | KEEP, folded into A1. |
| A12 | 687-700 (`MARK_FOOT` 20) | A mark ≥20 pt under the content moves beside the last line | old/revised Higher Chem; Higher 2015 P2 Q11 (c)(iii) | 004645bc5 | KEEP; state it as 1.5 line steps (1.5 × 13.2 ≈ 20). |
| A13 | 703-723 (`WORKING_MIN` 20) | "Space for working" as a last paragraph is set apart | Higher CS 2019 Q4, 2022 Q2 | 6144f5604 | KEEP; move into the section builder. |
| A14 | 726-778 (`HEAD_GAP` 3, `HEAD_JOIN` 4) | Header band | old AH 2010 scheme (a rule 3.5 pt under) | e37203d00 | KEEP the rule, in em. **GENERALISE** the mechanics: assemble the band with the piece code (§1.4). |
| A15 | 870-917 (`EDGE_SNAP` 10, `RULE_W` 1.5) | Tables and rules within 10 pt of the first table's edges are snapped | AH D&M 2022 Q1 (c), 8.7 pt | a555801d9 | **GENERALISE**: snap to the page grid's measured edges (A5) within 1 em. Odd/even page indents are then data. The value 10 is fitted to one case. |
| A16 | 312 (`INK_MAX` 100) | Figures with more strokes obstruct by their box | speed guard (5b45e21cf) | 5b45e21cf | KEEP as a rule (a diagram obstructs as a whole); drop it as a speed guard. |
| A17 | 51-54 | A model answer loses the stop/comma printed after it | AH Maths 2019 Q5 | — | KEEP |
| A18 | 304 (`WIDE` 120), 173 (`OUT` 3), 931 (`X0_MIN`) | Body text, crop flag, `x0` | general / old 2012 P1 Q24 | d84794673, caf6f127b, ea39ae495 | KEEP (`WIDE` belongs in figures.py). |

### 1.4 Simplification

**`from` and `_at` bookkeeping.** `from` is written at 227, 249, 610 and 776, and moved at 843, 889-895, 909-910, reset.py:514-515, 891-892 and scheme.py:177-179. `_at` is derived after the snapping (847-850), so a snapped table's `_at` is up to 10 pt off its print.
- Fix: keep an immutable printed box (page coordinates + region) in the IR, and record transforms (frame origin, `dy`, grid shift, snap) separately.
- `from` leaves the output; `_at` is derived from the IR.

**Cell assignment in four places:** `_tables` by middle (206-222, using box `w`, not printed extent), `_nest` (236-253), `scheme._loose` (scheme.py:162-182), and the structure check (checks.py:525-532). The last two use identical −2/−3/+2 tolerances.
- One rule replaces them: after figures are formed, each object (text, slot, figure with labels, table) goes to the innermost cell containing its printed box within 2 pt (3 pt above); anything else stays in the frame.
- This also fixes finding 4, and the known issues "tables whose text leaves its cells" become non-failures.

**Recognise each thing once:**
- Tables are known when sections are built (sections.py:130), yet sections are built without cell edges and then refitted (sections.py:318-334, assemble.py:212-215). Build sections per cell from the start.
- Scheme number and marks slots are made from texts in assembly (216-221, 256-301). Then `scheme._line_marks` turns all but one back into text, forced bold, with an estimated width (scheme.py:132-146).
- Fix: the slots stage decides max mark versus line marks once, and line marks stay the printed text objects.

**`_head` duplicates the frame pipeline.**
- It imports sections' private `_line_records`/`_build` (737, 771), makes shading into rects (768-769) and runs `_rule_shapes` (770).
- Pieces, by contrast, send fills into figure SVGs.
- A header band processed as one more region by the same frame code gives consistent fills (rects) in every scheme frame.

**Over-long parameter lists.** `_piece` takes 10 parameters, `_tables` 9, `_claims` 8. Use a per-side context (side, src, style, profile, page model, scheme grid) and a per-region one (page, rect, item ids, index).

**Split:**
- `question.ts`: metadata, ids, output;
- `frame.ts`: shared region → frame;
- `scheme.ts`: scheme-only rules, about 400 lines here (184-221, 256-301, 334-511, 660-676, 726-778, 870-917) plus scheme.py;
- `spaces.ts`: 623-723.

**Small items:**
- `objects` is an alias of `walk` (934-936).
- `_Figures` is a counter class (305-309).
- `_reach` becomes the text's printed ink box plus core `textBox`.
- `_space`/`_space_style` go straight onto `parts[]` (export_site.py:196-208 moves them today).
- `_options`/`_drawn`/`_out` go in an assembly report, not on the question.
- Ids are not strictly in reading order inside cells: slots are appended after sections (532-533, 222). Sort container children by (y, x) before numbering.

---

## 2. reset.py (934 lines)

### 2.1 Role

`reset(q, side)` (913-934) works in place on an assembled side whose document is not in the house font (`needed` 40-43). Steps:
1. Target style: 11 pt; Imprint papers take the newest paper's `lf`/`ps`/scripts (51-58).
2. Typeset formulas at size 1 into `layout.TYPESET` (896-910).
3. Side code scale (204-241).
4. Imprint grid move (861-893).
5. Per frame, `_piece`/`_frame`/`_table` (661-718):
   - note printed measures (`Setting` 602-641);
   - anchors (565-599) and printed bottoms (556-559);
   - set each text (`_set_text` 244-295; labels 458-487; option groups 490-521) against its rooms (`_room` 373-388, `_line_rooms` 406-435, `_label_room` 443-455) and obstacles (334-370);
   - compaction (524-553), tables' rows (705-718), piece `h` (700-701);
   - overlaps (728-846).
6. Write `q[skey]`.

It returns the report `{rebroken, shrunk, fitted, code?, overlaps, grid?}` for checks.reset (checks.py:612-634). It is called by `assemble.re_set` (assemble.py:923).

### 2.2 Speed

- Per text, `layout.place_runs` runs about 12-15 times:
  - `note` → `_lines_top`, `_step`, maybe `_extent` (615-617);
  - `_was` → `_height`; `_line_rooms` (414);
  - `_set_text` 3-5 times (253, 259, 266, 273, 284, 290);
  - `_height` (676); `_overlaps` → `_extent` (744);
  - `_word_boxes` twice, because `worded` (748) and `_word_overlaps` (769) each build them;
  - `_compact`'s `along()` once more per anchored object (535-536), and again for the anchors' last line (680).
- `_rebreak`'s trial loop re-measures the whole prefix for every added word (128-131): O(words²) per line. Prefix sums make it O(words); there are no kerning pairs involving a space in `metrics.json`, so incremental widths are exact.
- `_through` samples 25 points per segment (806-813). The penetration is concave and piecewise linear, so it is exact at ≤8 candidate points.
- `_compact` and `_overlaps` are O(n²) per frame. n is small; a sweep suffices.
- The `Setting` maps keyed by `id()` (609) become IR fields. `copy.deepcopy` per code text (209) goes.
- The disk-backed `TYPESET` is replaced by an in-process MathJax unit-size cache (§4).

Re-setting needs no cache at all at TS speed. "Measure each text once per state" is a design rule, not a cache.

### 2.3 Question-tuned rules

| # | file:line | What it does | Question(s) | Commit | Verdict |
|---|---|---|---|---|---|
| R1 | 148-150, used at 135 | A lone "or"/"and" line keeps its line | old 2011 scheme Q23 (a)(ii) | d28d48e51 | **DROP via GENERALISE**: re-breaking never moves words across a forced break (`br`) and keeps it forced — the editor's rule (edtext.js:84-91, 97). Scheme breaks are hard unless a column edge is known (sections.py:311-313, 413), so "OR" lines are `br`-delimited. Also fixes the `br`→`lb` loss at 143. Medium confidence (Q1). |
| R2 | 158 (`FIT_BESIDE` 1.2) | Text beside something shrinks ≤20% before re-breaking | old 2007 scheme Q28, Q29 (c) (1.11, 1.15); old 2011 header "Inner Margin" (1.10) | d28d48e51 | **GENERALISE**: "a text with an anchored object beside a line (`_slot_lines`), or a line room ended by an obstacle, keeps its breaks and is set at the scale fitting every line (≥ `SHRINK_MIN`); other text shrinks ≤ `FIT` and re-breaks beyond". The value 1.2 is fitted to three cases. Medium confidence (Q4). |
| R3 | 157 (`FIT` 1.10) | Shrink rather than re-break up to 10% | 2007 scheme verdicts | a9cb05355 | KEEP (a look choice) |
| R4 | 386-387 | A text box running past a rule has its `w` cut, as a side effect inside a measurement. It also fires from `_code_scale` (221) on the original object | old 2011 scheme header "Inner Margin" | (header work, e37203d00) | **GENERALISE** at assembly: a section's `w` never crosses a vertical rule or object beside it. `_room` becomes pure. |
| R5 | 330 (`CLEAR` 1.5) | A line keeps 1.5 pt from what is beside it | old 2007 scheme Q28 (a) | 516c8581d | KEEP (a typographic minimum) |
| R6 | 169-181 | Shrunk text keeps its printed pitch | old 2007 Q24 (c), 2011 Q22 | c41b9f565 / 437b503e2 | KEEP |
| R7 | 490-521 | A re-broken option text pushes everything below it in the option down; the option grows | old AH Chem 2007 Q23 B | 6144f5604 era | **GENERALISE** into recursive compaction (§2.4). |
| R8 | 200 (`CODE_MIN` 0.7), 204-241, 443-455, code branches 249-256 / 465-480 | One code size per side | AH CS 2016-17, Higher 2015-17 (before sqa-serif) | 6144f5604 | **DROP the pre-pass**: today only 2 sides scale, by 0.2-0.4%. Code just never re-breaks; any overflow is handled by the general fit, taking a side-wide minimum. |
| R9 | 849-850 (`GRID` 25/50/79/101) | Imprint papers move onto the modern grid | Physics' modern template | c902794cb | **GENERALISE**: measure, per course, the median x (from the number edge) of the first word after each label level in the newest paper (parts index boxes + page glyphs), as `target()` already does for `lf`/`ps` (55-57). |
| R10 | 581-592 (`ends_before`) | An old scheme's "(1)" goes by where its line ended | AH Physics | 68dfa33ff | KEEP |
| R11 | 37, 153, 156, 328, 329, 562, 717, 759 | `ALIGN_TOL`, `LABEL_WORDS`, `SHRINK_MIN`, `ABOVE_TOL`, `STOP_TOL`, `LEVEL`, 4 pt row minimum, `WORD_HIT` | general | e09533b1c, b87e931e1 | KEEP |

### 2.4 Would a simpler model replace several rules?

Yes for the mechanics, no for the policy. Today's three steps (rooms from printed geometry, text setting, then compaction) are already almost "one constraint pass". The cost is that each step is implemented several times.

**Rooms: one computation instead of four.**
- Today: `_room` (band of the whole text), `_line_rooms` (per printed line), `_label_room` (figure code labels), plus `_code_scale` computing rooms again before the grid move (923 versus 926-927).
- Replace with one per-frame obstacle index (printed boxes, figure strokes/segments, rules, container edges), built once. One query: room(line band, printed end).
- A text's room is the minimum over its lines, never less than its `w`.

**Fitting: one decision instead of four modes.**
- Today: code (249-256), short label (257-269), paragraph with fitted / re-break / per-line over (270-295), figure label (`_labels` 458-487).
- Replace with: `s = min_i room_i / newWidth_i`. Then:
  - code: no re-break;
  - label / figure label (figure labels' room = printed width, anchored as now): `max(s, SHRINK_MIN)`;
  - paragraph: R2's rule.
- This removes the double shrink (fitted at 274-277, then "over" at 285-290).

**Compaction: one recursive function, in the core.**
- Containers: a frame, a cell, an option group (free; grows), a figure (rigid), a table (row = largest change of the cells ending in it).
- Anchors ride their line, and are processed after their anchor. Today an anchored text printed up to 2 pt above its anchor's first line is processed first and silently loses its anchor (537-547; only slots are deferred).
- This replaces `_compact`, `_group`'s push, `_table`'s rows, the piece `h` update, and `export._grow` (apply text overrides before compaction). The editor's `edPlace` push-down and row growth can share it.

**Not replaced:**
- the re-breaking algorithm (shared with the editor instead);
- the anchors;
- the Imprint grid move;
- the overlap check, which should become one pass over ink items at every level (words, slots, strokes, boxes; printed versus now; sweep by x). This closes finding 3.

### 2.5 Other simplification and defects

- **Height definitions disagree.** Text height has three definitions in play: assembly's `last baseline + descent × style size` (assemble.py:116-117), reset's line-box bottom (298-305), and the site's `frameHeight` (piece.js:213-230).
  - `piece["h"] = bottom + (h − bottom0)` (700-701) mixes the first two, so a re-set piece grows by about 0.21 pt per bottom text (11 pt, lf 1.2) even when nothing moved.
  - One core `textBox()` fixes this.
- **Word pairing is fragile.** The overlap check pairs printed words (assemble.py:80-95, split at printed space glyphs) with model words (reset.py:825-843, split at ASCII spaces in the runs, including spaces put back where the PDF had none) by count alone. On a mismatch the text silently falls back to its box (844-845).
  - In TS, model words should carry their source glyph ranges from the IR.
- **Duplicated word boxes.** `_word_boxes` duplicates `compare.words_of` (compare.py:279-322, which also measures every character by prefix differences: O(n²), :309). Make it one core `wordsOf`.
- **Leftovers.** `_extent` exists, but the same expression is inlined about 8 times (220, 253, 259, 266, 273, 284, 290, 473). `_typeset` (896-910) disappears with in-process MathJax.

---

## 3. scheme.py (211 lines) and the marking frames

### 3.1 Role

`schemes(q, head, units)` (185-211), called at assemble.py:866, does four things:
1. Cuts the old schemes' outer margin from every frame and the header (`_total` 46-62, `_cut` 87-108; the user's decision, 2026-10-14).
2. Turns all marks slots but the max mark back into bold text (`_line_marks` 132-146, `_max_mark` 149-159).
3. Moves cell children that leave their cell out to the frame (`_loose` 162-182).
4. Sets each piece's `marks` by precedence (209): own slot → classification → paper or total.

It also stores `ms_head`. `plain()` is used by assemble.py:216, 262. The site side (scheme.js) only stacks frames and fills slots (`filled` 24-42).

### 3.2 Speed

Linear in objects; negligible. Each `_total`/`_kind` call rescans cells, which is fine.

### 3.3 Question-tuned rules (the scheme-only rules of assemble.py are A2-A15 above)

| # | file:line | What it does | Question(s) | Commit | Verdict |
|---|---|---|---|---|---|
| S1 | 20 (`LABEL_COL` 60) | Unused since its users were deleted | — | e37203d00 | **DROP** |
| S2 | 16, 29-31 (`LABEL`, `_label`) | Bare labels ("a", "ii", "A"; not E/F) | revised schemes | e37203d00 | **DROP**: only `_total` uses it (41, 57-60), and only to accept numbers printed as text. Use `NUMBER` there. |
| S3 | 21 (`MARKS_COL` 80; 57, 62, 155) together with assemble.py:184 (50) | Marks column by width | 2014 scheme's Max Mark 67.8 | 0c4bd67fb, e37203d00 | **GENERALISE**: one marks column per scheme page, measured as profile.py measures margins (64-90). Measure it anywhere on the page (drop the right-quarter test at profile.py:64). A number within 1 em of that edge is a marks slot; the first in a region is the max mark. Medium confidence for modern schemes. |
| S4 | 46-62, 87-108, 196-199 | Outer margin (question total) cut | old physics schemes | e37203d00 | KEEP; decide once per document from the page grid (A5), not "as soon as one piece's table shows it" (197). |
| S5 | 19 (`MARK_NOTE`) | "(3A)" under a mark | revised physics schemes | — | KEEP |
| S6 | 132-146 (0.62 em per character, forced bold) | Line marks as text | old AH Maths | e37203d00 | **GENERALISE**: decide max mark versus line marks before slots are made (A3/A4). Line marks stay the printed text objects (weight as printed, width measured). The slot→text round trip loses the weight: `_fill` is `{"s"}` only (assemble.py:289). |
| S7 | 162-182 (−2/−3/+2) | Cell children outside the cell move to the frame | — | 68d330282 | **DROP** via containment assignment (§1.4); same constants as checks.py:530. |
| S8 | 194-195 | A partless question's printed "(3)" is its mark | revised AH 2015 Q4 | — | KEEP |

### 3.4 Simplification

- `scheme.py` merges into a scheme module, together with assemble's scheme-only rules and a per-page **scheme grid** measured once. The grid gives:
  - frame origin (`_frame` 166-167);
  - the table's own rules (A5) and crossing rules (A8);
  - edge snapping (A15) and the outer margin (S4);
  - the header's left rule (766).
- `ms_head` is assembled as a band region by the frame code.
- Shading in pieces becomes rect shapes like the header's (Q7).

---

## 4. The layout model twice: layout.py versus site/js/core

### 4.1 Differences

The core functions are identical in logic and floating-point order (all over the same sqa metrics):

| Python (layout.py) | JS (core) |
|---|---|
| `size` 66-77 | layout.js:11-17 |
| `script_shift` 80-87 | 20-24 |
| `text_width` 90-100 | 26-33 |
| `line_size` / `step` / `first` 150-170 | 48-66 |
| `lines_of` / `line_width` / `place_runs` 173-230 | 68-124 |
| `face` 52-59 | fontmetrics.js:21-24 |
| `maths_key` 34-42 | maths.js:14-22 |

Python has these extras:
- the `ph` branch in `size` (69-70);
- `run_width`'s `own` mode, measuring printed glyphs with the document's own advances and kerning, used only by the layout check (checks.py:230, 263, 273);
- `TYPESET`: unit-size MathJax widths × size, for the re-set style (115-117);
- an `lru_cache` on `_units` (94);
- the `place()` tuple wrapper (233-235);
- `has_char` (62-63).

The only real twin hazard: `f"{x:.2f}"` (Python, half-even) against `toFixed(2)` (JS, half-up) differ on exact binary ties. Values are pre-rounded to 0.01, so this has not occurred. One implementation removes the hazard.

### 4.2 What the core must change for the converter

- **Import safety.** `layout.js`, `maths.js`, `fontmetrics.js` and `mjtune.js` are already Node-safe (tests/layout.test.mjs:4-10; mathcheck.mjs:15). `piece.js` and `scheme.js` touch `document` only inside functions, so they are import-safe too. Use `setMetrics` in Node: `loadMetrics` uses `fetch` (fontmetrics.js:6-9), which does not serve `file:` URLs in Node.
- **`layout.js`:**
  - `place(section, style, measure?)`, threading an optional run-width function through `width`/`lineWidth` (35-46, 81-85). The layout check passes its printed-font measure; that measure stays in the converter, not the core.
  - Add `wordsOf(section, style)`, word and character boxes for compare and the overlap check.
  - Add `textBox(section, style)`: one height, including formula depth.
- **`maths.js`:**
  - A unit-size entry per (tex, own settings).
  - `mathsBox` scales it when the exact `size|own|tex` key is missing. Today a run shrunk to a new size misses the cache and silently falls back to `_ph.w` (layout.js:37-38).
  - This replaces `TYPESET` and the `MATHS` global.
- **Placeholders.** Formula runs are emitted in `tex` shape from the start (`_ph` + `size`), so `size()` needs no `ph` branch.
- **New core modules:**
  - `rebreak.js`: edtext.js:20-129 moved, used by both the editor and the re-setting;
  - `compact.js` (§2.4);
  - `frame.js`: `walk`, `objectBox`, `frameHeight`, `closeSpaces`, moved from piece.js:213-246.
- **No browser needed for measuring.** The model measures with metrics and MathJax under Node. `baselineOffset` (piece.js:21-41) is render-only. The browser is needed only by the comparison's screenshots — another group's question.

### 4.3 What disappears

- `layout.py` (235 lines);
- `make_layout_fixtures.py` (64; its `row` branch at :37 is already dead);
- `tests/layout.test.mjs` (24);
- `layout_fixtures.json` (351 KB);
- `test_text.py::test_layout_fixtures`.

Keep the 531 cases only as a golden regression file for the core.

### 4.4 Speed

The core `textWidth` concatenates a string per kerning pair (layout.js:31). It is fine for the site. For the converter's hot loops, compile per-face numeric tables (code point → advance; `(a << 16 | b)` → kern) when the metrics load: 641 advances and ≤256 pairs per face. No memo is needed at TS speed.

---

## 5. Duplicated logic across modules

| Concept | Places |
|---|---|
| Re-breaking | reset.py:107-150 ↔ edtext.js:84-129, 132-142 |
| Push-down / grow | reset.py:524-553, 509-516, 705-718; export.py:142-164; editor.js:1065-1086 |
| Word boxes | reset.py:816-846; compare.py:279-322; printed side assemble.py:80-95 |
| Formula boxes from the model | assemble.py:125-135; compare.py:221-234; review.py:229-251 |
| Text height | assemble.py:116-117; reset.py:298-305; piece.js:213-230; review.py:236-239; options.py:121 |
| Object box | geometry.py:31-33; figures.py:34-37; options.py:33-36 |
| Scheme table's own rules | assemble.py:334-378 (`BORDER` 0.6 of the page); tables.py:205-237 (`BORDER` 0.9 of the table) |
| Collinear rule pieces | assemble.py:385-402; tables.py:225-232, 240-261 |
| Marks column | assemble.py:184 (50); scheme.py:21 (80); profile.py:62-90 |
| Cell containment | assemble.py:206-222, 236-253; scheme.py:162-182; checks.py:525-532 |
| Table grids | sections.py:130; assemble.py:196 |
| Underline rules | sections.py:135; assemble.py:422; checks.py:462-467 |
| Formula reading | checks.py:390; assemble.py:74, 215 |
| Page glyph-by-n dict | assemble.py:140; tex.py:156 |
| Maths key | layout.py:34-42 ↔ maths.js:14-22 |

---

## 6. TypeScript notes (these modules)

**Python semantics that would silently change:**
- **Rounding.** `round(v, 2)` (`R`, about 200 sites in these modules; reset uses 2, 3 and 4 places) rounds the exact binary value half-to-even. `Math.round(x * 100) / 100` and `toFixed` round half-up and suffer multiplication error. During the port, use a `pyRound` (exact decimal expansion, ties to even) so `regress.py` diffs stay clean, then decide. Bucket keys using `round()` to an integer (`_chains` 391; `_table_rules` 346, 368) are neighbour-tolerant, so they are safe either way.
- **Sorting.** JS's default `sort` is lexicographic. Affected: `sorted(...)` of ints (517-519), of `(median, level)` tuples (reset.py:874), and of strings (reset.py:908, by code point). Tuple keys such as `(y, x)` (608), `(top, x)` (reset.py:531) and `(r, c)` (scheme.py:154) need comparators; JS sort is stable, like Python's.
- **`max`/`min`.** `default=` needs explicit handling. With `key=`, the first element wins ties (reset.py:579, 592; assemble.py:752); reduce must keep the first.
- **Whitespace and character classes.** `str.isspace`, `.split()`, `.strip()` and `\s`: Python counts U+001C-001F and U+0085 as spaces, JS does not. JS counts U+FEFF; Python does not. Use one explicit `isSpace`. Python `\d` matches Unicode digits, JS ASCII only. `str.isdigit("²")` is True in Python.
- **String length.** `len` counts code points. Use `[...s].length` and `Array.from` for slicing (letter spacing at layout.py:120 already does this in JS: layout.js:41).
- **`or` versus `??`.** `x or y` treats 0.0 as false: `st.reach.get(id(o)) or 0.0`, `max(...) or _extent` (reset.py:616), `run.get("size")`. Use `||` there, `??` only for `.get(k, default)`.
- **Key order.** Integer-like object keys reorder in JS (`by_region` keyed by int, assemble.py:526; part labels like "1"). Use `Map`, and sort when serialising.
- **Identity.** `id(o)` maps (`Setting`, `_pair`) become `WeakMap` or IR fields. `copy.deepcopy` becomes `structuredClone`.
- **JSON output.** `json.dumps(sort_keys=True, separators=(",",":"))` writes `12.0` where JS writes `12` (mathjax.py `_js` already mimics JS). Keys sort by code point. Write a canonical serialiser; `export.digest` will change once.
- **`statistics.median`** averages the two middle values of an even count.

**Libraries:** only the standard library (`json`, `re`, `math`, `collections`, `statistics`, `copy`, `functools`).
- MathJax is reached through a subprocess (mathjax.py); in TS it runs in-process: npm `mathjax` 4.1.3 plus core `mjtune.js`, as mathcheck.mjs does.
- The SQLite stores (repair, mathjax) map to `node:sqlite` or a JSON map loaded once.
- No PyMuPDF call is made here directly. Assembly consumes page.py's dicts (`get_texttrace`, `get_drawings`/`get_cdrawings`) and drawings.py's figure files (`get_svg_image` + redaction) through `_figure_files` and `_drawn_text` — other groups' rebuilds.

---

## 7. Proposed TypeScript shape

**Main types:**
```ts
type Box = [number, number, number, number];
interface Printed { region: number; box: Box }          // page coords, immutable, never serialised
interface PrintedLine { x0: number; x1: number; base: number; top: number; bottom: number; words: Float64Array; glyphs: Int32Array }
interface TextIR   { t: "text"; printed: Printed; lines: PrintedLine[]; paras: Para[]; w: number; rot?: number; ink: Box; code: boolean }
interface SlotIR   { t: "slot"; k: "num"|"label"|"marks"|"key"; part?: string; printed: Printed; base: number; fill: Run; steps?: number[] }
interface FigureIR { t: "figure"; printed: Printed; drawings: Int32Array; pictures: Int32Array; labels: TextIR[]; strokes: Box[]; segs: Float64Array; file: string }
interface TableIR  { t: "table"; printed: Printed; xs: number[]; ys: number[]; cells: { r: number; c: number; rs: number; cs: number; children: ObjIR[] }[]; rules: Rules; stroke: number }
interface FrameIR  { regions: { page: number; rect: Box; at: [number, number]; dy: number }[]; objects: ObjIR[]; w: number; h: number; spaces: Space[] }
```

Earlier stages hand over each region's model built once:
- glyph, drawing and picture ids, plus page indexes;
- table grids, computed once;
- formulas, resolved once per question: a `Map` of formula id → run, shared with the maths check;
- sections built per cell;
- every slot, including scheme numbers and marks;
- figures with their labels.

**Modules (estimated lines):**

| Module | Contents | Lines |
|---|---|---|
| core `layout.js` | `place(…, measure?)`, `wordsOf`, `textBox` | ~170 (+45) |
| core `maths.js` | unit entries | ~40 (+14) |
| core `rebreak.js` | moved from edtext.js | ~130 |
| core `compact.js` | new; replaces about 120 lines in 4 places | ~110 |
| core `frame.js` | moved from piece.js | ~90 |
| `assemble/ir.ts` | the types above | ~110 |
| `assemble/frame.ts` | containment, clipping, rules/fills, stacking | ~280 |
| `assemble/schemegrid.ts` | the per-page scheme grid | ~140 |
| `assemble/scheme.ts` | scheme slots, looks, margin cut, header band, snap | ~150 |
| `assemble/spaces.ts` | answer spaces, working notes, marks at the foot | ~110 |
| `assemble/question.ts` | metadata, parts' space, ids, serialisation (no `from`; `_at` derived) | ~180 |
| `reset/reset.ts` | target, measured grid, fit pass, compaction, report | ~230 |
| `reset/rooms.ts` | the obstacle index | ~80 |
| `reset/overlaps.ts` | every level, sweep | ~110 |

Converter side ≈ 1,300-1,450 lines, against 2,329 today (assemble 949 + reset 934 + scheme 211 + layout 235): about 40% fewer, with the twin's test infrastructure gone.

**Key functions:**
- `assembleQuestion(spec, regions, formulas) → { question, report }`
- `buildFrame(side, piece, regions, ctx)`
- `schemeGrid(doc, page)`, memoised per page
- `resetSide(q, side, ctx) → ResetReport`
- core: `place`, `rebreak`, `compact`, `wordsOf`, `textBox`

---

## 8. Open questions for the user

1. **Forced breaks.** Should a re-set paragraph follow the editor's rule — never move words across a forced break, and keep it forced? This drops the "or/and" rule (R1). Old-scheme text outside cells, all of whose breaks are hard, would then gain a line rather than flow on.
2. **Figures in cells.** Should a figure inside a table cell become that cell's child, with its labels as figure labels? It would then move with the table in the editor and be re-set as a figure.
3. **Overlap check at every level.** Extending the re-setting's overlap check into cells and groups will raise more scheme review flags. Is that worth the review time?
4. **Fit policy.** Should text with something beside its lines never re-break (shrinking down to 0.6), replacing the 1.1 / 1.2 thresholds (R2)?
5. **`from`.** Drop it from the dataset? It is unread and about 11% of the question JSON.
6. **Core language.** Should `site/js/core` become TypeScript (needing a type-strip step in `site/build.py`) or stay JS with JSDoc types?
7. **Shading.** Should shading inside scheme pieces become rect shapes, as the header's already are, instead of being drawn in figure files?
