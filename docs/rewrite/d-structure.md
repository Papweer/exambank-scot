<!-- Appendix to docs/typescript_rewrite.md. -->
> **Analysis for the TypeScript rewrite, 2026-10-22** (spec.py, furniture.py, slots.py, runs.py, tables.py, answers.py, options.py, figures.py, sections.py, vocabulary.py). The Python code as it stood that day (commit af809e735 and the working tree then), read line by line; line numbers drift as the code changes, and the scratch scripts it names were not kept. The plan that draws on it: `docs/typescript_rewrite.md`.

# Group D (structure) report: spec, furniture, slots, runs, tables, answers, options, figures, sections, vocabulary

I read every line of the ten assigned files. To trace the claiming order I also read assemble.py (all of it), checks.py (coverage and structure), page.py (glyph and drawing shapes, `by_height`, `kept`), profile.py, textprofile.py, scheme.py, spacing.py, the relevant parts of lines.py, maths.py, facts.py, marking.py and parts.py, and the three docs. I made no edits to the repository and ran no converter code. I did read the page and furniture pickle caches with the venv's Python to measure item counts; that imports nothing from the converter.

**Line numbers** refer to the working tree at 14:39 BST on 2026-10-22, saved as a snapshot in `scratchpad/plan/D/snap/`. That tree holds uncommitted edits from the other session:
- spec.py: `_past_header` (125-142) and the "q" fallback (175-177).
- furniture.py: `RULE_EDGE` (61), and `texts`/`rules` in `_header_bands` (347-384).
- vocabulary.py: "acceptable" and "unacceptable" added.
- assemble.py: `_row_pictures` (660-673).

Sizes measured from the caches:
- **A median page:** about 700 glyphs and 50 drawings. Higher Physics has 1,408 pages; the 95th percentile is 1,592 glyphs and 368 drawings.
- **Heavy outliers:** Higher 2023 P2 has a page of 106,419 drawings and one of 20,972 pictures. N5 Physics' heaviest page has 5,811 drawings. Algorithmic choices only matter on these few pages; on the rest the cost is Python overhead.

---

## 0. Summary of findings

1. **The claiming order is real but implicit, and it is computed more than once.**
   - Table grids are found twice per region with different inputs (sections.py:129-130 without the scheme flag, assemble.py:196 with it and with formula drawings excluded), and a third time for the scheme header (assemble.py:771).
   - Underlines are found twice per region (sections.py:135, assemble.py:422) and once more over the whole page in the maths check (checks.py:467).
   - Overlaps between claims are papered over afterwards (`texts - tables_d - formula_d`, assemble.py:570).
   - An explicit claim table per page (owner and reason per glyph, drawing and picture, each claimed once by the first rule in a fixed order) would remove these duplicates and the after-the-fact patch. It would make the "assigned to nothing / twice" check (assemble.py:514-519, checks.py:534-542) and most of coverage's per-item work (checks.py:58-141) a scan of that table. Recommended (§1).
2. **spec.py repairs the index.** `_fill_gaps`, `_past_header`, `_crossed`, LEAD_MIN, `_ms_bounds`/`_within`, `_snap_rows` and `_snap_parts` all move boundaries that parts.py and marking.py drew with weaker rules:
   - A row rule there must be one drawing at least 100 pt wide (parts.py:227-238, marking.py:73-80), where spec uses pieces at one height (spec.py:237-257).
   - Continuation pages are cut below header words (parts.py:247-271), and spec then gives the band back.
   - facts.py reads the uncorrected index regions, so the converter and the facts can disagree about which part a mark lies in.
   - All of these collapse into one boundary rule at index time (§2.1).
3. **One "rule lines" index per page would replace about seven definitions** of collinear rule pieces or row rules: tables `_runs`, `_frame` chains and `_covered`; assemble `_chains`/`_table_rules`; spec `_row_rules`; furniture `_rule_pieces` and repeats; runs `_joined`'s stepping case; maths' bars drawn in steps; marking.row_rule; parts.rule_ys.
4. **Two dead or near-dead mechanisms:**
   - `options.split_letters` exists only because `sections._step` lets lines holding a lone option letter join each other.
   - `sections.fit` plus the second `_section_object` call (assemble.py:212-215) exist only because sections are built before cell edges are applied, although the grids are already known at that point (sections.py:130). This also typesets and space-fits every formula in a scheme cell twice.
5. **Vocabulary is scattered:**
   - Six label grammars: furniture.LABELISH, slots.TOKEN, scheme.LABEL, lines.LABEL, reset.LEVELS and parts.py's patterns.
   - About nine marks formats.
   - About 30 fixed phrases inside furniture.py.
   - Header words, plus marking.TABLE_HEADER.
   - Two working-note patterns.

   All of these belong in one data file with one grammar (§3).
6. **Possible bugs or inconsistencies (to confirm by review, not by me running anything):**
   - (a) The scheme side's first table pass runs without `scheme=True`, so the rules kept away from the formula reader can differ from the final table's.
   - (b) tables.py:100-111 joins equal-height uprights however far apart on the paper side too, which can make a "table" out of a diagram's parallel plates.
   - (c) A drawn "/" pseudo-glyph left in text (maths.py:760-773, 827) never has its drawing claimed (assemble.py:421-424 claims only formula drawings), so a figure can draw it a second time.
   - (d) An item within 1.5 pt of two regions and inside neither goes to both pieces (sections.py:72-74).
   - (e) `options._choose` puts letters into rows with `round(y/5)` bins, so two letters on one row can straddle a bin boundary (options.py:143).

---

## 1. Claiming order (the extra focus)

### 1.1 What happens today, in order (paper side; scheme differences in brackets)

| # | Claim | Where | Granularity |
|---|---|---|---|
| 0 | Circled number's ring: `glyph.ring = drawing index` | page.py:274 | glyph to drawing |
| 1 | Document furniture: glyph and drawing reasons (barcode, footer, fixed phrase, working note, repeated, header, continued, total, hidden, drawn text, choice, acknowledgements, column rule, margin); `_rule_pieces` then **un-claims** some (317-344) | furniture.py:135-314 | per document, kept on disk |
| 2 | Region membership: index regions repaired by `_fill_gaps`/`_snap_parts`/`_snap_rows`/`_ms_bounds` | spec.py:145-181 | per question |
| 3 | Slots: number, labels and marks glyphs | slots.py:84-151 | per question |
| 4 | Piece items: region glyphs minus furniture minus slot glyphs; drawings minus furniture; centre rule with EDGE 1.5 | sections.py:66-83 | per region |
| 5 | Tables, pass 1 (`scheme=False`): `taken` | sections.py:129-130 | per region |
| 6 | Formulas on `ds - taken`: cancels, drawn brackets, bars and slashes, constructs, outlines; rings of glyphs inside | maths.py:1322-1364, 732-797, 1640-1656 | per region |
| 7 | Underlines computed on **all** region drawings, used for runs' `u` | sections.py:135-136 → runs.py:173-191 | per region |
| 8 | Tables, pass 2: `exclude` = formula drawings, `scheme` flag; cells take text objects; scheme: number and marks slots from cell text | assemble.py:187-233 | per region |
| 9 | Scheme: `_number_slot`, `_margin_marks` (text → slot) | assemble.py:540-543 | object level |
| 10 | `_claims`: table `_draw` ∪ underlines (**recomputed**) ∪ rings ∪ formula drawings; scheme: `_table_rules` ∪ `_junctions` minus those | assemble.py:417-426 | per region |
| 11 | Answer lines and boxes from unclaimed drawings (ruled courses) | assemble.py:546-548 → answers.py:86-124 | per region |
| 12 | Scheme: rule shapes for unclaimed scheme rules; `_crossing`: other regions' column rules drawn again here (**shared draw**) | assemble.py:549-556 | per region |
| 13 | Pictures by centre, or cut to scheme rows (**shared draw**) | assemble.py:560-561, 660-673 | per region |
| 14 | MCQ: `split_letters`, `letter_ids` (letters protected from figures) | assemble.py:563-565 | object level |
| 15 | Figures: unclaimed drawings, all pictures, "drawn text" glyph boxes; labels are text objects in the band | assemble.py:566-567 → figures.py:130-194 | per region, then object |
| 16 | `_drawn_record`: four owner sets → missing/twice; `texts - tables_d - formula_d` subtracts known overlaps | assemble.py:570-571, 514-519 | per region |
| 17 | `options.options` on the assembled stem | assemble.py:822-824 | object level |
| 18 | `_head`: furniture "header" drawings and glyphs **reused as content** for `ms_head` (its own grids pass) | assemble.py:731-778 | per question |
| 19 | Checks: coverage recomputes region ownership per glyph (centre/EDGE) and per drawing with numpy; structure reads `_drawn`; `_unread` recomputes underlines page-wide | checks.py:58-141, 534-542, 457-471 | per question |

### 1.2 Problems this ordering causes

- **Duplicate passes:** grids twice or three times per region, underlines twice per region plus once per page, and `_section_object` (with `formula_run` → `spacing.fit` → MathJax lookup) twice for every section in a table cell.
- **Two answers to one question:**
  - Pass 1 decides which rules the formula reader may not use. Pass 2 builds the output table, with a different flag and with formula drawings removed.
  - A fraction bar touching a cell rule within TOUCH 1.6 pt and spanning more than 5% of the table width becomes an inner row edge in pass 1 (tables.py:280, 337), so it is "taken" and never read as a bar.
- **Furniture means four things:** "remove", "the header frame's" (step 18), "a figure draws it" (drawn text, step 15) and "answer space marks it" (working note, answers.py:144-154). Other modules read the reason strings back (`.get(n) == "working note"`, `"drawn text"`, `"header"`, `"repeated"`): answers.py:150, assemble.py:683, 741, spec.py:135-140.
- **Gaps in claiming:**
  - A drawn "/" pseudo-glyph that stays as text: its drawing is never claimed.
  - Underlines are detected among table and formula drawings.
  - Edge items can go to two pieces.
- **Coverage only checks page → piece.** Page → object is not checked: no glyph is claimed by the text that consumes it. Drawing → object is a separate structure check.

### 1.3 Proposal: one explicit claim pass

**Data model.** Per question and page:
- `Uint8Array reason` and `Int32Array owner` for each item kind (glyphs, drawings, pictures), sized to the page's counts. 100k drawings is 500 KB, reused between questions.
- A document-level base layer for furniture, computed once and read-only.
- `claim(kind, i, reason, owner)` refuses an item already claimed and records the conflict for diagnostics.
- Claiming a glyph also claims its `ring` drawing and, for drawn pseudo-glyphs, the drawing it was made from. That closes gap (c).
- Shared draws (crossing column rules, pictures cut across rows) go in a separate "also drawn by" list, not into claims.

**Order.** Each detector gets read access to *all* items as context and claims only unclaimed ones:
1. furniture (document)
2. slots
3. region assignment: centre in rect, else the nearest region within EDGE (one winner)
4. table rules in one pass with the scheme flag, plus the scheme frame's rules and junctions
5. formula glyphs and drawings
6. text decorations: underlines among *unclaimed* horizontal rules, rings
7. answer lines, boxes and working notes
8. text glyphs, as sections
9. figure drawings, pictures and drawn-text glyphs
10. object level: cells, then option letters, then figure labels, then option groups

**What it removes or simplifies:**
- `_claims` (assemble.py:417-426), `_drawn_record` (514-519) and the structure check's drawing part (checks.py:534-542).
- The `exclude`/`claimed`/`taken`/`keep`/`glyphs` parameters of tables.grids (128), answers.runs (86) and figures.figures (130).
- The second and third grids and underline passes, and `checks._unread`'s page-wide underline pass (457-471).
- Furniture filtering in `piece_items` (sections.py:66-83).
- `_others` in `_figure_files` (assemble.py:444) becomes a claim lookup.
- Coverage's `_side`/`_items_side` (about 85 lines) becomes about 30: lost = unclaimed in the question's area. Doubles cannot happen by construction, so they are replaced by a spec-level check that two pieces' regions overlap by more than EDGE (an index check). Split drawings stay geometric. Totals, slot counts and `ms_empty` are unchanged.

**Limits:**
- Detectors still need context reads. For example, `_joined` looks at every drawing to see if a rule's ends meet another line (runs.py:194-206).
- Output will change where today's passes disagree. Each change should be an improvement, but they need one reviewed batch.
- Moving modulus-bar detection before tables would *not* by itself retire tables.NARROW: `_bar` rejects a bar touching a fraction bar (maths.py:754).

**Verdict:** yes. It simplifies the code, makes the order explicit in one function, and turns coverage into a by-product. Estimated net change about −250 lines and three or four fewer passes per region.

---

## 2. Per module

### 2.1 spec.py (331 lines)

**Role.** `spec(qid)` turns the index (questions, ms and parts JSON) into `{id, paper, ms, part, q, type, answer, number{page, box}, segments, ms_segments, parts[{label, parent}], pieces[Piece], ms_pieces[Piece]}`, where Piece = `{key, regions[{page, rect}], labels[{part, page, box, text}]}`.
- **Calls:** common's index loaders, catalogue, furniture, page, store.
- **Called by:** convert.Build, assemble.question, maths_model, explain, fit_mathjax, review.
- **Also holds** `distinct_ids()`, the catalogue's merge kept on disk (spec.py:32-47), which is a catalogue concern.
- **Frames:** the x = 0 number edge, the frame top and `dy` stacking are computed in assemble._frame/_piece (assemble.py:157-170, 591-607), not here. docs/converter.md:186-189 lists them under Spec. They belong in the converter.

**Speed.**
- `_snap_parts` (260-290) tests every pair of regions. For each pair that meets, it rebuilds the page's whole item list (G + D) and its `lone` test is O(U²) (280-282). That is quadratic on a graph page.
- `_snap_rows` (293-331) recomputes `_row_rules(pg)`, which sorts every h drawing, per row pair (311). It should be once per page.
- `_crossed` and `_past_header` scan every drawing and picture on the page per band (71-78, 125-142).
- `_inked` scans every MuPDF word of the page (64-68): a second text source.
- `question_entry` is a linear scan (common.py:173-177).
- Caches: the `distinct_ids` Store ("a second" in Python) is not needed in TS (catalogue merge with an inverted token index); `_bounds` (192) moves with the rule.
- In TS, if the boundary rules move to the index, spec is O(regions) per question.

**Question-tuned rules**

| file:line | rule | question(s) | commit | verdict |
|---|---|---|---|---|
| spec.py:58 GAP 2 | bands under 2 pt ignored | — | a9adbe8f2 | KEEP (goes with the index) |
| :59-61, 97-99 LEAD_MIN 10 | an inked band under 10 pt above the scheme's first row is that row's top line | old AH schemes "1 a v = ds/dt" | 68dfa33ff | GENERALISE (rule B below) |
| :102-106 | paper: inked band above the first region on the first page goes to the first part | old AH Maths 2011 Q4 matrix row over "4. (a)" | fa095fb26 | GENERALISE (rule B) |
| :107-115 `_crossed` | band at a continuation page's top joins the region below when it is the same piece or something crosses its top | AH 2020 Q16 graph; Higher GC 2017 Q1(d) | 68dfa33ff, a555801d9 | GENERALISE (rule A, and rule B's "never cut an item") |
| :116-119, 125-142 `_past_header` | a band holding only the scheme page's repeated header is dropped or cut under it | old AH Chem; revised Higher 2012 Q22 | uncommitted | GENERALISE (rule A) |
| :175-177 | a scheme labelling none of the paper's parts gives one `q` piece | old AH Maths 2009 Q13 | uncommitted | KEEP, move to parts.py |
| :184-189, 293-331 `_snap_rows` (SNAP 40, FRAME 6, CUT 1.5) | row boundary moves up to the rule above when text starts between; else above a line it cuts | old 2012 P1 Q21, revised 2012 P1 Q29, revised 2013 P1 Q26, old 2009 P1 Q22, 2015 P2 Q6, revised 2014 P1 Q25 | a9cb05355, a04a077b2, 2de303efe | GENERALISE (rule B), then DROP here |
| :195-218 `_ms_bounds`, :221-230 `_within` | the boundary between two questions on a scheme page moves to the rule, never above the earlier question's text | revised 2012 P1 Q29; Higher CS 2023 Q1/Q2 | 2de303efe, a555801d9 | GENERALISE into marking.py (rule B) |
| :233-257 ROW_RULE 0.4, JOINTS 0.8 | row rule = pieces at one height spanning 40% of the page, 80% drawn | old 2012 P1 Q21 | a04a077b2 | KEEP as **the** row-rule definition (the rule-lines index); replace marking.row_rule and parts.rule_ys |
| :185-187, 260-290 `_snap_parts` (LONE 14, TOUCH 6, TALL 20) | part boundary moves above a lone item touching the part below | AH Maths 2019 Q1, Q4, Q5(b) only ("no other course has one") | 0e2fae0a8 | DROP once rule B's line top uses character-sized ink. parts.outlines (parts.py:153-163) keeps only fill-only shapes with curves, so it likely misses these outlines (medium confidence) |

**Rule A.** The index cuts continuation pages under the page's furniture (header band, "(continued)") as furniture computes it, not by a header-word heuristic (parts.py:257-271).

**Rule B.** A region (question, part, scheme row) starts at the top of the ink of its first line, found by chaining up through glyph boxes and character-sized drawings (both dimensions at most TALL, any fill or stroke) within 30 pt, as common.line_top does over words. Where a row rule (rule lines) lies between the previous region's last ink and that top, the region starts at the rule. A boundary never cuts an item and never rises above the previous region's last line.

**Simplification.**
- Moving rules A and B into the index tools takes about 200 lines out of the converter.
- The index becomes a true partition, so facts.py, coverage, originals and parts.after_spaces all read the same regions.
- `distinct_ids` belongs in the catalogue.

**TypeScript notes.**
- Index JSON is immutable input; today's code copies regions before mutating (spec.py:202, 268-269, 303-304).
- `round(y - 2.0, 2)` (216, 285, 322, 327) needs Python-style rounding during validation (§4).

### 2.2 furniture.py (399 lines)

**Role.** `furniture(src)` returns `{page: {glyphs: {n: reason}, drawings: {i: reason}}}`; `totals(src)` returns `{page: [(value, box)]}`. Both are per document and kept on disk.
- **Read by:** sections (piece items), slots (indirectly), textprofile (furniture glyphs excluded when measuring), spec, answers (`working note`), assemble (`drawn text`, `header`), checks (coverage), compare, drawings, parts.py.

**Speed.**
- Rows: `lines.rows` over each page's glyphs (144). Profile does the same again (profile.py:58), textprofile does `lines.lines` (textprofile.py:52), and `footer_y` uses MuPDF words instead.
- Per row, `text`, `box` and `words` are recomputed four to six times (151, 154-160, 175-176, 237-262).
- 24 regexes are run per segment (198).
- `_column_key` scans every drawing on the page for each tall middle-third upright (78) and is called twice (166, 295); `_margin_key` is called twice (293).
- Hidden text is O(G × (filled drawings + pictures)) per page (266-272). On Higher 2023 P2's page that is about 2×10⁷ box tests.
- Cache: in TS a document's furniture would take milliseconds to tens of ms, so the disk cache and its import-graph stamp (page.py:830-863) can go. Keep a per-process memo.
- TS shape:
  - One Row record per page (text, compact text, box, words, segments), shared with profile, textprofile, slots and the footer.
  - The fixed phrases compiled into one alternation, or a prefix trie on compact text.
  - Uprights tested against an h-rule interval index.
  - Hidden text found through a picture grid.

**Question-tuned rules** (constants not listed are general)

| file:line | rule | question(s) | commit | verdict |
|---|---|---|---|---|
| :31-39 FIXED (24 patterns) | instruction phrases | each from a paper or series: scotpapers stamp; old AH Maths "END OF SOLUTIONS", "Answer all the questions"; old Higher Chem; old AH Chem; old/revised Higher Physics "Write your answers to questions 21 to 31…"; N5 2014 "Total marks 8"; Higher Chem 2026 P2 Q7 "Turn over" | 7fd62fd93, f1a556e28, 723a2ff24, fa095fb26, 6144f5604, ed5ec17b9 | KEEP as **data** (`vocabulary.json`: phrase, scope paper/scheme, terminator). The scotpapers stamp is source data, not SQA vocabulary |
| :47 RUNS_ON + :201-203; :212-216 bracket second line | a phrase runs on to its full stop; a bracketed phrase's second line | old Higher Chem; "(An additional diagram … Page 36)." | f1a556e28 | GENERALISE: one mechanism. A fixed phrase continues over lines within 2 em below until its terminator ("." or the ")" closing its "("), taken from its data entry |
| :29 WORKING_NOTE | sciences' "Space for working and answer" | — | 6144f5604 | KEEP as data; merge with answers.WORKING as one entry `{phrase, shown}` |
| :49 ACKNOWLEDGED, :178-182 | acknowledgements to the footer | Higher D&M 2022 p.8 | c8e944e40 | KEEP (phrase → data) |
| :52-53, :204-211 SECTION/HEADING_END | heading's second line; bold instructions under it; HEADING_END on papers only | CS long section names; Higher 2022 P2 Q3 ("– 0 marks") | d9304bc4c | KEEP |
| :55-57 CONNECTIVES {"and"}, :128-129 "for" only after "awarded", :225 `t[:1].isupper()` | header words with exceptions | N5 2022 scheme Q9 "Mark for p/T"; Mathematics "Marks awarded for"; a lone "AND" | c902794cb | GENERALISE: header **phrases** (multi-word titles), not words. A segment is a title row when its words split into whole titles, or into titles' first or second lines (for "Max" over "mark"). This drops CONNECTIVES, the "awarded for" exception and the capital test. The lone-lower-down rule stays (old AH Maths 2019 Q17(c)(iii)) |
| :170-172 | U+FFFC object mark | Higher Chem 2024 scheme Q2(d) | f1a556e28 | GENERALISE: an artefact glyph dropped at page read (as invisible text is), not furniture |
| :188-193 "choice" | bold "OR" just above a question's number | AH D&M 2022-2023 | a555801d9 | KEEP (SQA EITHER/OR layout; word → data) |
| :217-224, :62 SENTENCE 6 | repeated rows, except sentences also printed lower on a page | AH D&M band tables | a555801d9 | KEEP |
| :222-224 running heading `len(c) >= 6` | — | "2008 Physics − Higher" | 01802d21c | KEEP; could merge with :217 using a y tolerance |
| :71-81, :295-305 column rule (+ rule across the page at its end) | two-column pages | old Higher Chem; old 2013 P1 Q20 | ff68c83ff | KEEP (general); compute once per drawing |
| :84-90, :293-294, :306-312 margin rules and the boxes between them | marks column ruled in the margin | old Higher Chem | f1a556e28 | KEEP |
| :266-272 hidden | white on white; text under an opaque picture | revised 2014 P1 Q28 | a0994fbcb | KEEP; move to page read (visibility is page.py's job) |
| :278-287, :347-384 `_header_bands` | bands grown to shading, then empty shading, then rules | old AH Chem, N5 GC 2018, old AH Chem 2012, old AH Physics, revised Higher Chem 2012 | a9adbe8f2 + uncommitted | GENERALISE: the header band is the table row (between the page's row rules from the rule-lines index) whose text is all titles, plus that row's shading. It replaces the three growth steps, RULE_EDGE and assemble._head's growth loop (assemble.py:754-762) |
| :317-344 `_rule_pieces` | un-claims repeated pieces of a rule that runs on | old 2011 P1 Q21 | 5c645f12c | GENERALISE: count repeats on whole rule lines (collinear pieces chained). Nothing is over-claimed, so DROP |

**Simplification.**
- Split the scheme header (titles, bands, the `ms_head` source) from the rest of furniture. Today it lives in five places: here, assemble._head, spec._past_header, parts.regions_between and marking.TABLE_HEADER (marking.py:13, 128).
- `totals()` (386-399) re-reads the "total" glyphs; furniture can return the values it already parsed.

**TypeScript notes.**
- `_row_key` and the drawing keys use `round()`, which rounds .5 to even (common for x.5 coordinates). Keep one rounding helper for every key.
- `_compact` uses `re.sub(r"\s+")` with Python's Unicode whitespace; `.isupper()`, `.lower()` (§4).

### 2.3 slots.py (151 lines)

**Role.** `slots(spec)` returns `[{kind: num|label|marks, part, page, box, glyphs[n], text, doc, steps?}]`.
- **Calls:** page.by_height/band, profile (marks and totals edges), lines.
- **Called by:** sections (piece items), assemble (slot objects), checks (coverage, structure), explain.
- The one-element identity cache (72-81) becomes a question-context field in TS.

**Speed.** Marks scan every glyph on the page per segment (114) then group rows; labels use the height index (27). Negligible.

**Question-tuned rules**

| file:line | rule | question(s) | commit | verdict |
|---|---|---|---|---|
| :16 SCRIPT_MAX 0.8 | a digit under 0.8 of the body size is a script | N5 2014 Q3 "A₂?", old 2008 Q12 | 4d305f82b | KEEP |
| :18-19, :124 CLOSE | marks set too close, listed by hand in parts_overrides.json | N5 2014 Q3(b)(ii) | 0c4bd67fb | KEEP (hand data; load from course config, not at import) |
| :20-22 MARK/TOTAL | steps "2,2"; "(3)" on a question without parts | old AH Maths 2008 Q15(a), 2009 Q12 | e37203d00 | KEEP; one marks grammar (§3) |
| :30-43 `_label_glyphs` fallback | the index box sits a glyph off the label | 2017 P2 Q12(b)(i); 4 of 2742 | a783ee8d8 | MOVE to the index: label boxes taken from the page model's glyphs. DROP here |
| :49-59 `_label_parts` | "(b)(i)" printed for two rows | old 2013 scheme Q30 | e37203d00 | KEEP |
| :128-146 | a stem mark goes to the part just below; a parent's mark to its first sub-part | old AH 2013 Q7; Higher GC 2026 Q1(h) | 68dfa33ff, c8e944e40 | GENERALISE: a mark belongs to the first leaf part, at or after its line, that prints none. Share this with facts.py:177-188, which applies the same rule separately |
| :147-150 steps | several marks for one part | old AH Maths 2007 Q6 | — | KEEP |

### 2.4 runs.py (319 lines)

**Role.**
- `runs(chunk, ctx)` returns runs: `{s, b?, i?, u?, sup?, sub?, size?, color?, ls?, font?, _g}`, or `{tex: None, ph}` for a formula placeholder.
- `underline_rules(glyphs, drawings)` returns the indices of the rules that underline text; `underlined(g, rules)` tests one glyph.
- **Called by:** sections._line_records, assemble._claims, checks._unread. **Calls:** lines, layout (metrics), faces.

**Speed.**
- Per glyph, `_attrs` (69-90) and `_add` (312-319) build a dict, and `_add` compares two dicts.
- `_space_char` copies the chunk once per space glyph (`reversed(chunk[:k])`, 98), O(n²) per chunk.
- `underline_rules` bisects baselines (179-188), but each candidate's `_joined` scans every drawing in the region (194-206). The underline set is built three times as noted in §0.
- In TS:
  - Attributes in a small struct with a packed bitmask; run merging compares the packed value, size and colour.
  - Previous and next printed-glyph indices precomputed per chunk.
  - Underlines claimed once.
  - `_joined` through a per-page grid of segment endpoints.
- `_combos` (135-150) can be a static table.

**Question-tuned rules**

| file:line | rule | question(s) | commit | verdict |
|---|---|---|---|---|
| :22-23 TRACK_MIN, TRACK_PAIRS | letter spacing of a condensed line | 2019 P2 Q4 | 1e4323a1e | KEEP |
| :24 TOGETHER, :302-308 | an operator's two gaps judged together | revised 2014 scheme Q21 | 130311537 | KEEP |
| :25 POINTS, :300-301 | no space round a decimal point | old 2008 scheme Q26 | 130311537 | KEEP |
| :31-32, :46-56, :255-256 TWINS | a Greek capital inside a Latin word | Higher Chem 2022 "7Η₂Ο", "Μg(s)" | f1a556e28 | KEEP the rule, MOVE it to page-level character reading (with names/symbols) as data. Maths currently sees the Greek letter |
| :33-35, :253-254 LOOKALIKES | Ʌ→Λ, Ʃ→Σ, ➔→→ where sqa-font lacks them | baryons, a Wingdings arrow | 11b4e6f4c | MOVE to the shared character table |
| :116, :107-112, :244-246 PADDING | MathType padding beside formulas (house-font papers) | AH Maths "Find dy/dx in" | 64b9bfbc8 | KEEP |
| :132, :153 WIDE_GAP, WIDE_AFTER | en/em spaces beside equation signs | N5, Higher, AH Chemistry | 51c422511, 723a2ff24 | KEEP (typographic rule) |
| :185 dashed is no underline | — | N5 2025 P2 Q14 | 8d56079e2 | KEEP |
| :194-206 `_joined` stepping exception | an underline drawn in steps under a subscript | revised 2013 P1 Q30 | c5aad1451 | GENERALISE: rule lines chain stepped pieces into one line, so the exception goes (and so does maths' "bars drawn in steps", maths.py:100) |
| :220-222 | a space after a script takes its base's size | 2017 P2 Q13 | d3c0da6fb | KEEP |
| :225-228 | a word space after code is the text's | AH CS 2025 Q3 | 6144f5604 | KEEP |

### 2.5 tables.py (342 lines)

**Role.** `grids(drawings, exclude, words, scheme)` returns `[{xs, ys, cells[{r, c, rs?, cs?}], rules{h, v}, stroke, drawings}]`.
- **Called by:** sections._line_records (pass 1), assemble._tables (pass 2) and assemble._head.
- **Calls:** geometry only.

**Speed.** `_components` (72-115):
- buckets every rule into 6 pt cells and tests every pair within a cell, so collinear long rules are re-tested in every shared cell;
- adds a hash join of equal-height uprights (100-111).

`_grid` (264-341):
- `_covered` filters every segment per query (118-125) and is called O(rows × cols) times for `right`/`below` and again for `rules` (294-335);
- `filled` tests every word against every cell (311-312).

In TS:
- Input the page's rule lines rather than pieces. Graph paper drawn a square at a time collapses to about 100 long lines, and the GRAPH test (286-287) can run first.
- Components: a sweep over x with an interval tree of h lines, plus a pass for collinear continuations.
- `_covered`: merged interval lists per edge with binary search.
- Cell lookup by binary search on `xs`/`ys`.
- One pass per region, run before formulas, with the scheme flag. That removes the two-pass inconsistency.

**Question-tuned rules**

| file:line | rule | question(s) | commit | verdict |
|---|---|---|---|---|
| :21 NARROW 20 | a table of one column is at least 20 pt wide | 2024 AH Maths scheme Q3 "\|2/3\|" | e37203d00 | KEEP (express as a minimum cell width in em). Claiming modulus bars first does not cover it: `_bar` rejects strokes touching the fraction bar (low confidence) |
| :23 ONE_LINE 20, :291-293 | upright strokes one line tall with no rule across them are no table | 2016 AH scheme Q14 "\|d₁\|" | 516c8581d | KEEP (already general), or subsumed if drawn characters are claimed before tables (medium) |
| :28-29, :43-52 LIGHT/HUE `_white` | light grey, white or coloured strokes are no table rule | AH CS 2016 Q2; N5 GC 2023 Q1; N5 2026 Q6 | 6144f5604, c8e944e40 | KEEP; also test a thin filled box's *fill*, as answers._black does (answers.py:41-44) |
| :100-111 equal-height uprights joined at any distance | a scheme row whose borders lie outside the region | — | d84794673 | GENERALISE and restrict: scheme only. Better, add the region's top and bottom as virtual borders for rules running past them. On the paper side it can join a diagram's parallel uprights |
| :30 BORDER 0.9, :205-237 `_frame`, :140-155 scheme split | the scheme frame's own rules split from inner grids | N5 2014 Q5(b), 2015 Q3(b), revised 2014 Q30 | 4d305f82b | KEEP; **merge** with assemble._table_rules (assemble.py:334-378), which defines the same rules differently (0.6 of the page width, three uprights spread over 40%) |
| :159-202 `_head`/`_arrowed`/`_extensions` | dimension lines and extension lines are no table | GC orthographic views; AH CS 2023 Q4 (UML, still a table); N5 2014 Q7 half heads; N5 GC 2022 Q2 | c8e944e40 | KEEP |
| :240-261 `_runs` | upright pieces end to end are one rule unless a row rule parts them | revised 2012 scheme Q22(c)(ii); revised AH 2014 Q15 | e37203d00 | GENERALISE into the rule-lines index (the parting test becomes a consumer filter) |

### 2.6 answers.py (154 lines)

**Role.**
- `runs(src, page, rect, gs, ds, taken)` returns the lines and boxes of ruled answer space.
- `style()` returns `space_style`; `notes()` returns working notes read back from furniture.
- **Called by:** assemble._piece and `_answer_spaces`, and parts.after_spaces (the index tool imports the converter).
- **Speed:** computer-science papers only. `_boxes` is O(H² × V) and `_empty` O(G + D) per candidate; small.

| file:line | rule | question(s) | commit | verdict |
|---|---|---|---|---|
| :23 EDGE 0.75 × page width | the writing area's right edge | "498.9 of 595; AH 2016's 470.3" | 82ea6880c | GENERALISE: within 1 em of the measured column edge (textprofile `right`, or the marks column's left) |
| :30-31 PITCH 27.35, TAIL 24.85 | SQA's line pitch; the gap under the last line | CS papers | 82ea6880c | KEEP as data (course.json `answer_space`) or measure per document |
| :33 WORKING | "Space for working" | Higher CS 2019 Q4, 2022 Q2 | 6144f5604 | KEEP; vocabulary data, merged with furniture.WORKING_NOTE |

**Simplification.** One working-note detector with one owner: answer space. Today the notes are split across furniture (reason string), answers.notes/_page_notes, assemble._working_apart (703-720) and `_answer_spaces` (623-657).

### 2.7 options.py (244 lines)

**Role.**
- `options(objects)` returns `(objects with option groups or a table's rowkeys, report)`.
- `split_letters` and `letter_ids` are called from assemble.py:564-565; `KEYS` is also read by checks and sections.
- Cost is trivial: `_choose` is bounded by `len(objs) > 8` (139); `_cluster_rows` is O(F²) (69-74).

| file:line | rule | question(s) | commit | verdict |
|---|---|---|---|---|
| :39-55 REACH 0.6 | an object on one row of letters' line goes with that row | old Higher Chem 2009 Q22, 2011 Q24 | 6144f5604 | GENERALISE (medium confidence): each object goes to the option *cell* it overlaps most. A cell runs from its letter's top-left to the next letter on its row (or the area's right edge) and down to the next row of letters' top. Drawings touching within 4 pt whose union lies at least 90% in one cell go there together |
| :47, :57-88 JOIN 4 `_cluster_rows` and its exception | touching drawings go as one; a member starting on another row keeps its own | old Higher Chem 2007 Q19; old Higher Physics 2010 Q12 | 004645bc5 | GENERALISE (same rule) |
| :106-124 `split_letters` | a section of letters stacked one per line is split | — | 140839967 | DROP: make `sections._step` refuse to join any lone-letter line in MCQ (sections.py:275-277 currently lets letters join letters). Positions then come from printed baselines, which is equal or better |
| :143 rows by `round(y/ROW)` | — | — | 68d330282 | GENERALISE: cluster by gaps (bins can split a row) |
| :132 2 pt column; :139 cap of 8; :160 three-column fallback | — | — | 68d330282, 140839967 | KEEP |

**TypeScript note.** `o in letters.values()` and `o not in …` (217, 215) compare dicts by **value** in Python; TS `includes` compares by reference. That is semantically better.

### 2.8 figures.py (194 lines)

**Role.** `figures(objs, drawings, pictures, claimed, start, keep, glyphs)` returns `(objs, figs)`, each figure a group with `img`, labels, `_box`/`_draw`/`_pics`/`_far`/`_glyphs`; `clusters(items)`.
- **Called by:** assemble._piece. **Calls:** drawings.PAD.

**Speed.** `clusters` (103-119) repeats a grid-based union-find until stable. Each iteration re-buckets every group box into 8 pt cells, and a 500×300 pt picture covers about 2,300 cells. Label assignment is O(texts × groups) (153-163); `labels` is O(groups × objs) (166). In TS:
- single-link joins with a packed R-tree (or sort and sweep), then the fixpoint on group boxes, which are few;
- bands found by bisect over body boxes sorted by y.

| file:line | rule | question(s) | commit | verdict |
|---|---|---|---|---|
| :44-49 `_prose`, :19 LONG_LABEL | a sentence is body text; long labels flagged | old 2014 P1 Q26 | 47a726c11 | KEEP |
| :122-127 `_inked` | half the stroke past the margin | AH CS 2018 Q1 maze | 6144f5604 | KEEP |
| :162 `LABEL_FAR * 3` | unnamed 120 pt cutoff | — | d84794673 | KEEP; give it a name |

### 2.9 sections.py (418 lines)

**Role.**
- `piece_items` (52-83): a region's glyphs and drawings with furniture and slots left out.
- `sections(spec)` returns `{paper|ms: {key: [section]}}`, where a section is `{t: text, x, y, w, paras, page, region, _lines, rot?, ps?}`.
- `fit` re-judges breaks at a cell edge; `each_formula`, `style_of`, `own_of`.
- **Calls:** tables, maths.formulas, runs, lines, layout, furniture, slots, profile.
- **Called by:** convert, assemble, checks, maths_model, explain, fit_mathjax.

**Speed.**
- `_between` (219-229) scans every line record and every region drawing for each accepted join (287). With about 10⁵ drawings in Higher 2023 P2 Q9's region this is likely a large part of its 3 s (converter.md:887).
- `_strokes` rebuilds a page-wide `starts` dictionary per region (113-116) and runs `on_diagonal` on every 3-40 pt shape (108-110), which includes every graph square.
- `ctx` (sqa-font metrics dictionary comprehensions) is rebuilt per region (137-144); `layout.text_width(" ")` is called per break (314).
- In TS: region drawings sorted by middle y, searched by bisect; rule lines and endpoint index per page; style and ctx per document; and `fit` dropped.

| file:line | rule | question(s) | commit | verdict |
|---|---|---|---|---|
| :99-122 `_strokes` | bonds cut chunks; slashes, cancels and drawn roots excluded | Higher Chem 2016 Q6; old AH Maths 2013 scheme Q7 "1 − √3 i" | fa095fb26 | KEEP; with claims the exclusions are claim lookups. Keep the vinculum test for a root whose vinculum lies outside the region |
| :275-277 MCQ letter | a lone letter joins no text | old Higher Chem 2008 Q19 | f1a556e28 | KEEP and strengthen (letter joins letter too), which retires split_letters |
| :370-375 lone `ja` | a justified paragraph's first line set apart | N5 Chem 2016 | 51c422511 | KEEP |
| :318-334 `fit` (+ assemble.py:212-215) | breaks re-judged at a cell edge | — | 68d330282 | DROP: build sections with each line's right edge known. Tables are found first, so a line in a cell uses the cell's inner edge |
| :36 STEP_TOL, :41 EDGE_TOL, :42 NEAR_EDGE, :45 MARKLIKE | — | — | 5ac35bb52, 756fd79bb, af3b120de | KEEP |

**Improvement opportunity.** Scheme text has no known right edge (413), so every scheme break is hard unless it sits in a table cell, and an edit never re-flows an old scheme's prose. A measured edge (the inner margin's left, profile `marks`) would give soft breaks.

### 2.10 vocabulary.py (24 lines)

**Role.** Holds the label range fragments (LETTER a-h, ROMAN i-viii, CAPITAL A-F, SUBROMAN I-IV), HEADER_WORDS and MARGIN_WORDS.
- **Read by:** furniture, slots, scheme, reset, parts, answer_space, common.margin_note.
- **Verdict:** GENERALISE into the single data file of §3: a label grammar with parse/level functions, and header *phrases*.

---

## 3. Duplication across modules, and vocabulary as data

**One rule-lines index per page** (h/v pieces chained by position within 1 pt and end gaps within 2 pt, keeping the pieces, drawn length and stroke) replaces:
- tables `_runs`/`_frame` chains/`_covered`
- assemble `_chains` (385-402) and `_table_rules` (334-378)
- spec `_row_rules` (237-257)
- furniture's `_rule_pieces` by-line map (322-327) and repeats
- runs `_joined`'s stepping case
- maths' bars drawn in steps (maths.py:100)
- marking.row_rule (marking.py:73-80) and parts.rule_ys (parts.py:227-238)

**Label grammar** in six places: furniture.LABELISH :58, slots.TOKEN :46, scheme.LABEL scheme.py:16, lines.LABEL lines.py:376, reset.LEVELS reset.py:851, parts.py:22-28. Replace with one `parseLabel(token) → {level, value}` plus the combined "(b)(i)" form.

**Marks:**
- Formats: slots.MARK/TOTAL, scheme.NUMBER/MARK_NOTE/`_printed`, profile DIGITS/TOTAL/MS_NUMBER, sections.MARKLIKE, furniture.TOTAL, facts.py patterns, maths.MARK_CHARS. Replace with one `parseMarks`.
- Column measurement: profile.py:54-75 from glyphs and facts.py:53-76 from words.
- Attribution: slots.py:128-146 and facts.py:177-188.

**Scheme header** in five places (§2.2).

**Union-find and grid clustering** in five or more places: tables._components, figures._components, options._cluster_rows, maths._Touching, page.py's path parts. Replace with one `SpatialGrid`/R-tree and one `UnionFind`.

**Page readers:** converter.page (texttrace and drawings), words.py (MuPDF words, read by furniture.footer_y and spec._inked), parts.outlines/rule_ys (`get_drawings`), marking.row_rule/bold (`get_drawings`, `get_text("dict")`). TS should have one page model with words derived from glyph rows.

**`vocabulary.json`** (plus optional per-course additions in course.json):
- label ranges
- header titles (phrases)
- margin words
- fixed phrases `{text, scope, anchored, until}`
- working notes `{text, shown}`
- the acknowledgements heading, "OR", "continued", footer starts (common.FOOTER_RE)
- barcode font names, marking.TABLE_HEADER
- the character tables TWINS and LOOKALIKES

Onboarding Biology should then add data, not code.

---

## 4. TypeScript notes (shared by these modules)

- **Node 26 runs .ts by type stripping:** no `enum`, `const enum`, namespaces or parameter properties without `--experimental-transform-types`. Use `as const` objects for claim reasons, imports with explicit `.ts` and `import type`.
- **`round`:**
  - Python's `round(x, 2)` is correctly rounded on the exact double with ties to even. Exact ties at two decimals occur only at odd eighths (x.125, x.375…), which are common in PDF coordinates. `Number(x.toFixed(2))` is exact otherwise but sends ties to the larger value, so special-case odd eighths.
  - `round(v)` without digits (keys: furniture.py:98-99 and 161, tables.py `round(x/TOUCH)` :233, :254) rounds .5 to even; JS `Math.round` rounds up.
  - Use one `pyRound` while validating against Python output, or accept 0.01 pt noise in diffs.
- **`int(x // CELL)`:** Python floors, so use `Math.floor`. Negative indexing (`out[-1]`, `rs[-1]`, `chunk[k - 1]` at k = 0, runs.py:100) has no JS equivalent; `at(-1)` covers some cases.
- **Strings:**
  - `str.isspace()` (1.3M calls in the profile) includes U+001C-U+001F and U+0085 but not U+FEFF; JS `\s` and `trim` differ. `split()`, `strip()` and `re` `\s` follow Python's set.
  - `str.isdigit()` is true for superscript and circled digits (²,①), so it needs a generated table, since JS has no Numeric_Type property escape. Used at runs.py:299 and sections.py:209.
  - `isalnum` ≈ `[\p{L}\p{N}]` (`u` flag). `isupper()` on a string needs a cased-character check.
  - `len()` counts code points; JS `.length` counts UTF-16 units (options.py:30, furniture `len(c)`).
- **Ordering:** Python `sorted` and `min`/`max` with tuple keys: JS comparators must chain fields; ties go to the first element (`max(...)` at options.py:227; `min(cands)` at figures.py:161 breaks ties by index; slots.py:136 by part-key string). `statistics.median` of an even count is the mean of the middle two. `itertools.product` and `combinations_with_replacement` need small helpers. `id()`-keyed dicts become `Map<object, …>`.
- **Numbers:** `math.degrees(x)` = `x * (180/Math.PI)`, the constant computed once (sections.py:352).
- **JSON:** Python writes `12.0`, `1e-05`, `-0.0`; JS writes `12`, `0.00001`, `0`. Regress diffs must compare parsed values.
- **Libraries:** these modules use only the standard library. The PyMuPDF dependencies are indirect: page.py (`get_texttrace`, `get_drawings(extended=True)`, `get_text("rawdict")`), words.py (`get_text("words")`), parts.py and marking.py (`get_drawings`, `get_text("dict")`). In mupdf.js all come from one custom Device: `fillText`/`clipText` → `Text.walk` `showGlyph(font, trm, gid, ucs)`; fill and stroke path → `Path.walk`; `fillImage`; clip push/pop for visibility. Words are derived from glyph rows.
- **Module-level state set at import:** options.KEYS (:21), lines.OPTION, slots.CLOSE (:18), furniture.DRAWN (:62), and the one-element caches slots._slots, sections._items, answers._page_notes, assemble._vrules, checks._underlines. In TS these become explicit Course, Doc, Page and Question context objects.

---

## 5. Proposed TypeScript shape (structure)

```
structure/
  ruleLines.ts    per page: RuleLine{horizontal, at, from, to, drawn, pieces:Int32Array, stroke}   ~120
  claims.ts       Claims per question/page: reason Uint8Array, owner Int32Array for glyphs/drawings/pictures;
                  claim(), unclaimedIn(region), alsoDrawnBy; coverage(q) (lost, region overlap, split, unnamed)  ~160
  vocabulary.ts   + shared/vocabulary.json: parseLabel, parseMarks, headerTitles, fixedPhrase, notes      ~90 + data
  furniture.ts    furniture(doc): base-layer claims, header bands, totals; rows shared with profile         ~300
  regions.ts      pieces from the (repaired) index, membership (centre, then nearest within EDGE), labels   ~110
  slots.ts        number, labels, marks (shared attribution with facts)                                     ~120
  tables.ts       findGrids(rule lines, words, scheme) + the scheme frame, junctions, crossing rules        ~300
  answers.ts      answer lines and boxes, working notes, space style                                        ~200
  sections.ts     lines → sections with each line's right edge known (cells first); breaks, alignment      ~300
  runs.ts         chunk → runs (packed attributes), spaces, tracking; underlines as claims                 ~250
  figures.ts      R-tree clustering, label bands → figure groups                                            ~150
  options.ts      option cells, groups, rowkeys                                                             ~170
  regionPass.ts   the claim order for one region (§1.3), returning its objects                              ~180
```

**Main types:**
- `Page` with struct-of-arrays glyph and drawing tables (Float64Array coordinates, Uint16 font and colour ids, path ops and points in shared buffers).
- `PageIndex`: y-sorted ids, a packed R-tree or grid, rule lines, an endpoint grid.
- `QuestionSpec`, `Region`, `Piece`, `Grid`, `Section`/`LineRec`/`Run`, `Figure`, `Claim`.
- Internal metadata (`_lines`, `_x1`, `_wide`, `_page_box`, `_draw`, `_sec`) kept in side tables or typed wrappers, not as underscore keys on output objects.

**Size.** About 2,450 lines of TS, against about 3,150 lines of Python today: these ten modules (2,576), about 450 claim, table and answer-space lines in assemble, and about 130 of coverage. Moving region boundaries to the index tools takes about 200 lines out of the converter; the index gains about 100 and loses rule_ys, snap_to_rule and the header-word cut.

**Expected speed.** Every per-region pass is near-linear with indexes built once per page. These modules (about 12% of profiled self-time today, plus most of the 637k `lines.along` calls) should become negligible next to page reading and MathJax.

---

## 6. Open questions for the user

1. **Index tools in the port?** Rules A and B (§2.1), and with them `_fill_gaps`, `_snap_*`, `_ms_bounds`, LEAD_MIN and slots' label-box fallback, belong in questions.py, marking.py and parts.py on the shared page model. Port those tools to TS with the converter (recommended), or keep them in Python and carry these repairs in the TS converter for now?
2. **Claim model output changes.** One tables pass with the scheme flag, underlines only from unclaimed rules, edge items to one piece, drawn glyphs claiming their drawings, and equal-height uprights joined only in schemes will each change some outputs. Accept them as one reviewed batch?
3. **Disk caches.** Drop the disk caches for derived per-document measures (furniture, totals, profile, text profile, distinct ids) and keep only the page cache, MathJax results and figure files, if TS computes a document's measures in tens of milliseconds?
4. **Vocabulary format.** One `shared/vocabulary.json` with per-course additions in course.json, so a new subject adds phrases and titles without code; or keep it a TS module?
5. **Rounding during the port.** Emulate Python's rounding (ties to even, `round()` on keys) while validating against Python output, at some extra code, or accept 0.01 pt differences in the regression diffs from the start?
