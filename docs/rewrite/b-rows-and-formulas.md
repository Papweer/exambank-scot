<!-- Appendix to docs/typescript_rewrite.md. -->
> **Analysis for the TypeScript rewrite, 2026-10-22** (lines.py, maths.py). The Python code as it stood that day (commit af809e735 and the working tree then), read line by line; line numbers drift as the code changes, and the scratch scripts it names were not kept. The plan that draws on it: `docs/typescript_rewrite.md`.

# Group B report: rows and formula finding (`lines.py`, `maths.py`)

**What I read and ran**
- Read in full: `tools/converter/lines.py` (468 lines) and `maths.py` (1,724).
- Also read in full, for the interface: `tex.py` (1,095).
- Read the call sites in `sections.py`, `runs.py`, `checks.py`, `assemble.py`, `maths_model.py`, `textprofile.py`, `faces.py` and `geometry.py`.
- Traced every named constant and every question-citing branch with `git log -S`.
- Profile figures come from the parent's `warm1.prof` and `cold.prof` in the scratchpad, read with stdlib `pstats` (no converter import):
  - warm: N5 Physics 2023 P2, 14 questions, all stages; 29.5 s of profiled time.
  - cold: caches emptied; 62.5 s.
  - cProfile inflates call-heavy Python, so the ratios matter more than the seconds.
- One PDF was opened read-only with PyMuPDF to check one rule (M19).
- Python-vs-JS semantics were checked with plain `python3` and `node` one-liners.

## Headline findings

1. **Rows are rebuilt from scratch everywhere.**
   - `lines.rows` runs 635 times warm and 928 cold.
   - Each region is rowed three times:
     - `formulas` calls `lines.lines` (maths.py:1341);
     - `_construct_glyphs` rows the same glyphs again (maths.py:1374);
     - `sections._line_records` runs `lines.lines` once more on the result (sections.py:145).
   - Every page is rowed three more times, by furniture, profile and textprofile.
   - `lines.along` is a pure function of a glyph, yet it is evaluated 637,016 times warm and 1,156,286 times cold.
2. **The structure is read twice.**
   - maths.py finds fractions, roots, limits, labels, scripts and brackets only to decide which glyphs form a formula. It then hands over a flat record: glyph numbers, drawing indices, box and size (maths.py:1715-1724).
   - tex.py re-derives the structure from the page glyphs with a second rule set. It imports 24 names from maths (tex.py:17-19), and about 15 rules exist twice with different constants.
   - tex.py re-reads the *unsnapped* page glyphs, so it needs special cases to undo what lines.py already decided (tex.py:903-915).
   - `tex.latex` runs 400 times for 140 formulas.
3. **`maths._raised` and `maths._Near` are hot because of where they sit, not what they compute.**
   - `_raised` is 22% of `formulas`. It costs O(bars × region glyphs) even when nothing stands on the bar.
   - `_Near` is rebuilt for every call site.
   - Both disappear with a page-level spatial index and a script relation computed once.
4. **About 50 question-citing rules come down to 8 underlying ideas** (section C1).
   - One script relation, a math-axis rule, anchor assignment by cost, a rule classifier, a drawn-character table and size levels together would replace about 25 special cases and about 15 duplicated implementations.
   - The other two ideas are a shared grow helper and the formula-extent automaton.
   - lines/maths/tex hold about 460 float literals (68 + 294 + 99, comments excluded).
5. **The circled-number exclusion in `_on_bars` (maths.py:512-515) is a proxy for "this rule ends in an arrowhead".** I confirmed this in the PDF (M19).
6. **Several TypeScript hazards are real.** Rounding of `round(y, 1)` row keys, Python's Unicode `isdigit`/`isalnum`, CPython's set-of-int iteration order, astral characters' JS `.length`, and JS object key order all differ from Python (section B5).

---

## A. `lines.py`

### A1. Role

**Input.** Glyph dicts from page.py: `c f sz b i col dir x y bb sq n` (page.py:128-129), plus optional fields:
- `adv` on formula placeholders;
- `py` where a glyph was moved;
- `drawn`, `construct`, `maths` on pseudo-glyphs.

**`rows(glyphs)`** (L27-46)
- Groups glyphs by direction and sorts each group by (across, along, input index).
- Cuts a new row when a glyph's across differs from the row's *first* glyph's by more than `BASELINE` 0.5 pt (L36-41).
- Drops spaces lying on letters (`_on_letters`, L76-93).
- Joins rows made only of primes to the row below (`_primes`, L53-70).
- Orders rows by (top, left) (L45).

**`lines(glyphs)`** (L205-260)
1. Splits rows into segments at 3 em gaps (`_apart`, L170-180), then runs `_between_bases` (L183-202).
2. Applies three snapping passes: `_raised_points` (L266-289), `_loose_brackets` (L296-315), `_loose_operators` (L323-347).
3. Attaches scripts, testing every segment against every other (L215-238). A segment is a script of a base when it is:
   - smaller than `SCRIPT_SIZE` 0.88 of the base;
   - on a baseline inside the `SUP` (0.12-0.8) or `SUB` (0.04-0.55) window, in base sizes;
   - within `NEAR` 0.6 em of a base glyph and touching one, and smaller than the glyph it touches.
   - The nearest base in height wins; within `TIE` 0.1 em, the nearer across wins.
   - A segment of `WORDS` = 3 or more words joins the base line at level 0 instead (L237).
4. Takes the union of each script chain with summed levels (L239-256).
5. Returns copies of every glyph carrying `lv` (L207, L254), with lines sorted by their top (L257-259).

**`chunks(line, widest, vrules, space, starts, strokes)`** (L400-468) cuts a line at:
- gaps wider than the widest word space, and printed tabs;
- a label followed by a tab, and option letters (multiple choice);
- vertical rules, and slanted strokes in gaps of 0.33 em or more.

Justified lines keep their stretched spaces (`UNIFORM`/`PROSE`, L355-358, L416-424).

**Other functions.** `words` (L96-112), `space_gaps` (L362-373), `rule_between` (L382-386), and the helpers `axes`, `along`, `advance`, `baseline` (median), `line_baseline`, `text` and `box`.

**Callers (126 call sites, 60 of them `along`)**
- sections: sections.py:145-194, 370-382.
- maths: maths.py:202-205, 267, 1341, 1374-1398.
- runs: runs.py:102, 239, 296.
- textprofile: `lines` on every page minus furniture (textprofile.py:52-80).
- furniture: furniture.py:108-176, 393.
- profile: profile.py:58-59.
- slots: slots.py:115-116.
- answers: answers.py:153.
- checks: checks.py:151, 207-232.
- layout: `advance` (layout.py:141).

**Calls.** `faces.family`/`CODE`, `symbols.BINARY`, and `CONFIG` options for the `OPTION` regex (L377).

### A2. Speed

**Warm profile**

| Function | Calls | Self | Cumulative |
|---|---|---|---|
| `lines.lines` | 344 | 0.16 s | 2.46 s |
| `rows` | 635 | 0.28 s | 1.29 s |
| `_between_bases` | — | — | 0.58 s |
| `chunks` | 1,298 | — | 0.68 s |
| `along` | 637,016 | 0.42 s | — |
| `axes` | 357,301 | 0.24 s | — |
| `baseline` | 10,367 | — | 0.38 s (`statistics.median`) |

`lines.py` totals 2.95 s of self time.

**Cold profile.**
- `rows` runs 928 times (3.5 s cumulative); 81 of those are furniture's and 81 are profile's, one per page.
- `lines` runs 425 times (4.38 s); textprofile's 81 whole-page calls account for 1.93 s of that.

**Repeated or redundant work**
- **`along` and `axes`** are recomputed by every pass for the same glyph.
- **Rows** are recomputed 3× per region and 3× per page, as listed in finding 1.
- **The attachment loop in `lines()`** tests O(S²) segment pairs with an O(glyphs) "touching" scan per pair (L215-229). That is O(S·N) on a whole page, which makes textprofile's per-page call expensive.
- **The `baseline()` median** is recomputed inside nested loops: `_between_bases` per segment (L192), `_raised_points` and `_loose_brackets` per candidate pair (L278, L305, L311), and `_construct_glyphs` per row (maths.py:1386, 1396-1398).
- **Every glyph is copied** (`{**g, "lv": 0}`) on each `lines()` call (L207), and again in L285, L311 and L344.
- **In `chunks`:**
  - `statistics.median(gaps)` is recomputed for every option-letter candidate inside the glyph loop (L443);
  - every line filters all vertical rules and strokes linearly (L412-415, L425-428);
  - `rule_between` is O(V) per gap (L386).

**Caches.** `lines.py` keeps none. The disk caches around it are the derived measures (`page.kept`: profile, textprofile, furniture; page.py:830). Their cold cost is mostly these row passes: furniture 5.1 s, textprofile 2.8 s, profile 1.2 s cumulative for two documents. With page-level typed-array rows that should be tens of milliseconds per document. Recompute them per run and drop that disk cache; keep only a raw-extraction cache, and only if mupdf.js extraction turns out slow (that is group A's call).

### A3. Question-tuned rules in `lines.py`

| # | Where | What | Question(s) | Commit | Verdict |
|---|---|---|---|---|---|
| L1 | L49-70 `_primes`, `PRIME_RISE` 0.15 em | A row of primes up to 0.15 em above another row joins it | AH Maths 2025 P1 Q2 "f′(x)" (the prime 0.7 pt up) | 7fd62fd93 | **GENERALISE.** Rule: a full-size glyph whose baseline is within `ON_ROW` 0.15 em of an adjacent row, beside that row's glyphs, is on that row. This closes the dead zone between `BASELINE` 0.5 pt (L18) and `SUP[0]` 0.12 em (L126), where a glyph is neither on a row nor a script, for every character. tex already uses the same 0.15 em for "on the baseline" (tex.py:903). |
| L2 | L73-93 `_on_letters`, `ON_LETTER` 0.5 pt | Spaces lying on a row's letters are not word breaks | old 2008 P1 Q28 | 42e642a6f | **KEEP** (a general PDF fact). Move it into page normalisation: it now runs 13,680 times cold. |
| L3 | L183-202 `_between_bases` | Splits a run of scripts where a base glyph stands between them | 2024 AH Maths scheme Q3 ("•¹ … ar²") | db2f7388f | **KEEP**, as part of how the script relation defines a script run rather than as a separate pass. |
| L4 | L131, L237 `WORDS` 3 | Text is never a script | AH Maths 2025 scheme Q14 | e09533b1c, db2f7388f | **KEEP** |
| L5 | L229-231 | A script must be smaller than the glyph it touches | old 2007 Q21 ")" | c41b9f565 | **KEEP** (part of the script relation) |
| L6 | L129, L232-235 `TIE` 0.1 em | Tie-break between equally near bases | "I₁d₁² = I₂d₂² is…" | db2f7388f | **KEEP** (the cost's tie-break) |
| L7 | L263-289 `RAISED` (0.15, 0.4) em, 0.2 em | Imprint's raised full stop between digits becomes "·" | old 2007 scheme Q23 | 5ac35bb52 | **KEEP.** Move to page normalisation, beside page.py's `_minus`/`_lone_extenders` family (page.py:132). |
| L8 | L292-315 `BRACKET_DRIFT` 0.2→0.25 em, 0.6 em | A row of brackets alone joins the row it stands against | 2026 AH scheme "(∫ v.dt)" (the value was raised for it), 2015 scheme Q1 | 68d330282, 63c4da6dc | **GENERALISE** with the axis rule (C1, idea 3). |
| L9 | L318-347 `BIG` 1.2, `DROP` (−0.1, 0.45) em | A big operator on its own lower baseline joins its row | old 2007 scheme Q1; modern schemes' "s = ∫ v.dt" | 63c4da6dc | **GENERALISE** with the same axis rule. `BIG` duplicates `tex.BIG` (tex.py:52). |
| L10 | L376-378, L441-453 `OPTION_JUMP` 0.2 em | An option letter before a jump is its own chunk | old Higher Chemistry 2010 Q4, 2012 Q24; old Higher Physics 2007 Q12, 2009 Q3 | 437b503e2, f1a556e28 | **KEEP** (multiple-choice layout in every course) |
| L11 | L382-386, 0.3 pt | A vertical rule cuts only if it stands between the two glyphs | 2016 P2 Q4 "of travel" | c5aad1451 | **KEEP** |
| L12 | L389-397 `_tabbed` | A printed tab always cuts | N5 Computing Science 2025 Q12 | d9304bc4c | **KEEP** |
| L13 | L355-358, L416-424 (`UNIFORM`, `MISSING`, `PROSE_MAX`; prose = 12 glyphs and 60% letters) | Justified lines keep their stretched spaces | "of\|an"; labels across a diagram | a9cb05355, 7437dc2a6, db5ffcf12 | **KEEP.** The prose test duplicates textprofile.py:66 (3 or more gaps, 60% letters); keep one definition. |
| L14 | L439-440 | A binary operator binds a gap of up to 1 em after it | "… + energy" | db5ffcf12 | **KEEP** |
| L15 | L456-457, 0.33 em | A slanted bond standing in a gap cuts the line | Higher Chemistry 2016 Q6 | fa095fb26 | **KEEP** |

### A4. Simplification (`lines.py`)

- **Dead code.** None. It was removed in 5ac76f6f2.
- **Split the module.**
  - Row geometry, grouping, page normalisation and scripts go together.
  - Chunking (L355-468) is text segmentation and belongs with sections and runs.
- **Page-level normalisations live in the wrong place.** `_on_letters`, `_raised_points`, `_loose_brackets`, `_loose_operators` and `_primes` re-read glyphs "for what they print" in the same way page.py does. Today they run on copies on every call. They should run once per page, in the store.
- **Duplicated concepts**
  - Rows also exist as `round(g["y"], 1)` buckets:
    - maths.py:479, 496, 580, 1046-1047;
    - tex.py:534, 550.
  - "Same baseline" also exists as `abs(Δy) < 0.5`:
    - maths.py:196, 209, 217, 221, 307, 1627;
    - tex.py:214.
  - The script relation exists in about 10 places (C1, idea 2).
  - Word splitting has several definitions: `lines.WORD_GAP` 0.2 em (L19), `checks.WORD_BREAK` 0.03 em (checks.py:193), and `runs.MISSING_SPACE` (runs.py:21). Each serves a different purpose, but the naming does not say so.
- **Threaded parameters.** `chunks` takes six (L400); sections builds them per line. A `LineCtx` object would carry them.
- **Smaller issues**
  - `_primes` uses list equality, `r not in lone` (L59-60): a deep compare of lists of dicts.
  - `lines()` returns glyph copies, and every later consumer then reasons about `id()` of the copies.

### A5. TypeScript notes (`lines.py`)

- **Rounding.** `round(baseline(other), 2)` (L285, L311, L344) uses Python's correctly rounded half-even. JS needs a vetted helper: `toFixed` matches Python except on exact binary ties (`(0.25).toFixed(1)` = "0.3", Python gives 0.2).
- **Median.** `statistics.median` returns the mean of the two middle values for an even count, and raises on an empty list. Keep the explicit guards (L166-167).
- **Sorting.** Sorts are stable on both sides. Tuple keys `(across, along, k)` (L34) need an explicit comparator.
- **`str.isspace`** is Unicode-aware. U+2006 is a space and U+200B is not, in both languages, but the edge characters differ. Use a generated character-class table (B5).
- **Direction.** `g["dir"] == [1.0, 0.0]` is float list equality (L56, L137, L285, L454…). Use a direction id: page.py rounds directions to 2 places (page.py:100), so exact equality holds.

---

## B. `maths.py`

### B1. Role

**Entry point.** `formulas(glyphs, drawings, body, widest, size, has_char, where)` (L1322-1364) runs once per piece region, from `sections._line_records` (sections.py:131), after the tables have claimed their rules (sections.py:130).

**Inputs.**
- The region's glyphs.
- Its drawings as `[(page index, drawing)]`, each with `k` (h, v or shape), `r`, `items` (`("l", x0, y0, x1, y1)`, `("c", …8)`, `("re", …)`), `fill`, `stroke`, `w` and `dash` (page.py:607-610).
- The document's body family, widest word space and body size.
- `has_char` (sqa-font coverage) and `where` (document, page).

**Phases.**
1. **Glyph re-reads.**
   - `accents` folds MT Extra accents into their base as `acc` (L1267-1280).
   - `cancels` marks struck glyphs as `cancel` (L1292-1319).
   - `drawn_brackets` adds pseudo-glyphs for drawn `( ) | /` (L732-794).
2. **`constructs`** (L165-174). Each construct is `{glyphs, drawings, axis, box, segs?, outline?}`.
   - `_on_bars` handles fractions, overlines and roots, narrowest bar first (L446-530).
   - The others are `_drawn_roots`, `_tall_brackets` (with an augmented matrix's rules), `_tall_integrals`, `_outlined`, `over_arrows`, `_limited` and `_labelled_arrows`.
   - `_merge` unites constructs that share glyphs or overlap (L1116-1152).
3. **`_construct_glyphs`** (L1371-1410) makes one placeholder per construct, on the baseline of its home row.
4. **Per line:** `lines.lines(rest + placeholders)` (L1341), then `_kinds` (seed / maths / between / none; L1244-1264, L1413-1420), `_span` (L1423-1498) and `_placeholder` (L1638-1724).

**Output.** The glyph list with each formula replaced by a placeholder glyph:
- the placeholder itself: `c` U+FFFC, `f` "maths", `n` −1000−k, `adv` set to its width;
- its `maths` record: `glyphs` (page `n`s), `drawings` (page indices), `box`, `y`, `size`;
- `ss`, `num`, `arrow`, `digits` and `letters` where the formula has its own;
- `w`, `h`, `d`, `text`, `chars` ({n: c as read}), `drawn` (copies of pseudo-glyphs) and `outline` (L1715-1724).

sections discards the second return value (sections.py:131).

**Consumers of the record.**
- runs, as a `ph` run (runs.py:71-72); `sections.each_formula` (sections.py:387-398).
- `assemble.formula_run` → `maths_model.choose` → `tex.latex` (assemble.py:39-66; maths_model.py:111-125; tex.py:154-181).
- `checks.maths` (checks.py:374-451) and `look.printed_formula` (checks.py:367-371).
- `maths_model.key_of` and `repair`, keyed by page and box.

**Other importers.** tex.py takes 24 names; sections takes `on_diagonal` (sections.py:31, 108-110); checks takes `tall_glyph` (checks.py:437-443); fit_mathjax takes `_number` (tools/fit_mathjax.py:18).

**Calls.**
- lines; faces (`family`, `role`, `formula_face`, which rasterises glyphs of unknown faces: faces.py:74-118); geometry (`centre_x`, `joins`).
- `maths_model.not_formula` (L1501-1503); `CONFIG["formulas"]` (L1328); style.json and glyphs.json, loaded at import (L49-61).

### B2. Speed

**Warm profile.**
- `formulas` costs 4.63 s cumulative for 172 regions: 16% of all profiled time, and 49% of `sections._line_records`' 9.40 s.
- Within `formulas`:

| Function | Cumulative | Notes |
|---|---|---|
| `constructs` | 1.94 s | |
| — `_on_bars` | 1.60 s | |
| —— `_raised` | 1.01 s (0.74 s self) | 1,616 calls |
| —— `_marks` | 0.14 s | |
| —— `_Near` construction | 0.09 s | |
| `lines.lines` | 1.25 s | |
| `_kinds` | 0.54 s | |
| `_construct_glyphs` | 0.33 s | 0.25 s of it re-rowing |
| `drawn_brackets` | 0.19 s | |

**Why `_raised` (L553-569) is hot**
- It is called for every bar candidate (L508): 1,616 calls, about 9.4 per region. That includes underlines and rules with an empty `above`.
- Each call runs `while grown: for g in horiz: … any(… for h in part)` (L560-568). That is at least one full pass over the region's horizontal glyphs: 536,370 generator objects at L563, about 332 glyphs × 1,616 bars.
- The list of "other bars", `[e for j, e in bars if j != i]`, is rebuilt for every bar (L508), which is O(B²).
- `hangs` scans all other bars for each candidate (L558-559).

**Why `_Near` (L139-162) is hot**
- It is built 359 times: in `_on_bars` (L449), again in `drawn_brackets` (L739) and in `cancels` (L1307). Each build does two O(n log n) sorts and three O(n) scans (L146-152).
- `boxes_in` and `baselines_in` re-sort their result slice to restore glyph order (L157, L162).
- `boxes_in` widens every query by the region's tallest glyph (`self.tall`, L150, L156), so one tall bracket or ∫ widens every bar's and stroke's query.
- `horiz` is recomputed by `constructs` (L169) and by `drawn_brackets` (L738).

**Scans of all region drawings per candidate** (these matter on heavy pages: Higher 2023 P2 Q9 has 107k drawings)
- `runs_on` (L485-486).
- `_pieced`: all drawings, and all horizontal glyphs per gap (L624-630).
- `_slash` joins (L824-825) and `cancels` joins (L1315).
- `radicals`: `same`, the chain, and up to four passes in `_sign_strokes` (L952-960, L904-917).
- `drawn_surd`'s grow loop, with three full comprehensions per round (L1014-1024).
- `dict(drawings)` rebuilt per bar, rule or construct (L471, 527, 691, 693, 1098).
- `_mark_outline` over all region shapes, per formula (L1512-1519).

**Other repeated or superlinear work**
- `_merge` restarts its O(C²) pair loop after every merge, so it is O(C³) (L1131-1151).
- `over_arrows` runs 3 times per region (L173, L188, L1270) and again per formula in tex (tex.py:161).
- `_span` recomputes `prev = max(…)` and the `gap` list inside its growth loop, which is O(len²) (L1431-1434).
- The last loop of `_stacked` is O(n²) (L1211-1215).
- `_placeholder` can call `formula_face` up to three times per formula (L1698, L1712-1714). Each call rasterises glyphs of unknown faces: "about 50 ms a formula" (converter.md:829). It was negligible in this profile (0.006 s, named fonts). It should be decided once per (document, font, glyph id).
- `tex.latex` runs 400 times for 140 formulas (`assemble._clean_runs` 267, `checks.maths` 139). Each run builds `by_n` over every glyph on the page (tex.py:156).

**Caches.** maths.py keeps none, only per-call indexes. No cache is needed in TypeScript: formula finding should be well under 1 ms for a typical region of 300-1,000 glyphs. The hand and model stores are data, not caches.

### B3. Question-tuned rules in `maths.py`

| # | Where | What | Question(s) | Commit | Verdict |
|---|---|---|---|---|---|
| M1 | L39-40 `OVER_SIZE` 0.5 | Overlined glyphs are at least half the text size | 2020 P1 Q17 dial | 93b998ef8 | **KEEP** (or fold into size levels, idea 8) |
| M2 | L41-42 `SURD_WIDE` 1.0 em | A drawn radical sign is at most 1 em wide | revised 2012 P1 Q23 grid (2.3 em) | 93b998ef8 | **KEEP**, as one row of the drawn-character table (idea 6) |
| M3 | L46-47, L1696-1702 `CASE` 0.75→0.85 | A fraction of digits alone, up to CASE × the text size, is a case fraction | Higher Chemistry 2015's ½ at 0.82 (the value was raised for it) | f1a556e28, fa095fb26 | **KEEP**, but flagged as tuned to one paper. A geometric test ("no taller than the text line") is plausible, but I could not confirm it separates the cases. |
| M4 | L48, L1253 `QUOTES` | Quotation marks are never maths | AH Maths 2025 scheme Q14 | 7fd62fd93 | **KEEP** |
| M5 | L85-92 `dash` | Dashed rules are never bars | N5 2025 P2 Q14 | 8d56079e2 | **KEEP.** Make "solid" one attribute per drawing; tables and runs.py:185 test it too. |
| M6 | L95-136 `STEP` 1.5 pt, `RISE` 0.3 pt, two heights | Rule pieces that step once are one bar | revised Higher 2013 scheme Q30; old Higher 2013 scheme Q24; Higher 2023 P2 Q9 | db2f7388f | **KEEP.** Compute the chains once per page; tex.py:140-145 recomputes them per formula. |
| M7 | L179-181, L220 `TEXT_APART` 0.8 em | A row nearer an arrow than 0.8 em is its label | Higher 2016 P1 Q10 | db2f7388f | **GENERALISE** (idea 4: the row's cheapest anchor) |
| M8 | L201-205, L218-219 `scripted` | Another formula's scripts are never an arrow's label | 2024 AH scheme Q15 | db2f7388f | **GENERALISE** (ideas 2 and 4) |
| M9 | L227-258 `LIMIT_REACH` 0.3 em; centring 0.1 em; row 0.3 em; bar and beyond (−0.2, 0.5) em | Big-operator limits | 2016 AH Maths Q9; old AH Maths 2014 Q15; 2024 AH scheme Q8 | db2f7388f | **KEEP** (typographic). **DROP** tex's second limit finder (tex.py:711-725). |
| M10 | L286-316 two or three italic maths-face letters, 1.2 em, 0.3 em | An arrow over letters is a vector | AH Maths 2024 P2 Q14; old AH Maths 2008 Q14 | db2f7388f | **KEEP.** Build once; it is built 3× per region now. |
| M11 | L319-414, L1506-1519 `OUTLINE_DETAIL` 10, up to 60 shapes, 1.5/0.5 em, one colour, 3 or more shapes | Finds formulas drawn as paths, for the paid fallback | AH Maths 2018 and 2019 papers only | 7fd62fd93, 1f1f88468 | **GENERALISE or DROP**: open question 2 |
| M12 | L417-443 `_tall_integrals` | ⌠⎮⌡ stacked is one ∫ | AH Maths 2019, 2022, 2025 schemes; 2016 AH scheme Q13 | 7fd62fd93 | **GENERALISE.** Treat the ∫ pieces as rows of `stacks`' piece table (L23-26, L1060-1070), giving one tall-delimiter builder. **DROP** `tex._integrals` (tex.py:184-200), which uses a different gap rule. |
| M13 | L459-467: 0.05 em, 0.25 em, max(1 pt, 0.3 em) | A part's font box may cross the bar | old AH Maths 2015 Q1; old 2011 scheme Q2; Higher 2024 Q14 | 516c8581d | **GENERALISE** with ink boxes. Rule: a numerator's ink ends above the bar, a denominator's starts below it, and ink that straddles the rule is crossed by it (no bar for that glyph). The three allowances go. This needs glyph-outline bounds from the page reader. |
| M14 | L474-490 `over_it` 0.35/0.5 em with extent; `runs_on` 0.5 pt/1 pt | An overline has nothing on it and does not run on into another rule | N5 2018 scheme Q2; N5 2023 scheme Q1; graph paper | db2f7388f, de6f5c7e2 | **GENERALISE** into the rule classifier (idea 5). Use one "text sits on it" test shared with `runs.UNDER` (runs.py:29, 38-43), and chain membership from M6. |
| M15 | L491-492 `OVERHANG` 0.25 em | A part may overhang its bar | old 2007 scheme Q10 | 63c4da6dc | **KEEP** |
| M16 | L493-501 `scripts(row)`: 0.8; −0.2/+0.3 em | The numerator's own row is the nearest row not made of scripts | revised AH 2014 Q3; "V₂ – V₁" | db2f7388f | **GENERALISE** (idea 2) |
| M17 | L508, L553-569 `_raised`: 0.85, 0.2-0.9 em, −0.2/+0.3 em; `hangs` 0.3 em | A numerator's scripts beyond its reach join it; a glyph hanging under another bar never does | 2017 AH scheme Q3; old AH Maths 2011 scheme Q3 | 5ac35bb52, fa095fb26 | **GENERALISE.** The part's closure over script edges (idea 2). `hangs` becomes "the glyph's cheaper anchor is the other bar" (idea 4). |
| M18 | L510-511 `worded` | Each part holds a letter or digit | Higher 2024 scheme Q8 (c)(i) | 63c4da6dc | **KEEP** |
| M19 | L512-515 circled-number exclusion | A bar with a step's number over or under it is no fraction | AH Chemistry 2016 Q8 | 8738bcdc1 | **GENERALISE.** Rule: a rule whose end meets a small filled shape at least twice its thickness tall (an arrowhead) is an arrow shaft, never a bar. Verified in `courses/ah-chemistry/papers/modern/2016_paper.pdf`, page index 24: the shaft rectangle [262.2, 170.7, 304.6, 171.8] meets a filled 31-segment head at [303.3, 168.6, 313.3, 173.7]. This would share tables.py's `HEAD` test. Output stays as today (text plus a drawing), consistent with "chemistry equations as text". |
| M20 | L515-518 bar slack min(1.5 em, max(0.6 em, 1.5 × widest)) when all type is at most 0.8 of the size | A bar is not much longer than its parts | Higher Chemistry 2015 Q13 "HO²₃C" | fa095fb26 | **KEEP**, flagged as tuned. |
| M21 | L533-550 `LINKED` 0.75 em (or a bar between, or at an axis) | A part's further rows join if within 0.75 em of the last joined row | old AH Maths 2010 scheme Q12 (0.88 em apart); 2017 AH scheme Q6; 2024 AH scheme Q6 | fa095fb26 | **GENERALISE**, medium confidence. Join a row if and only if (a) its glyphs are scripts of glyphs already joined (idea 2), or (b) a bar lies between it and the own row, or (c) a bar crosses its glyph band. The distance clause goes. Risk: a full-size row that joins by distance alone today would be lost; the rule census (C3) shows whether any exists. |
| M22 | L572-593 `_marks` "(½)" | Marks in brackets are never fraction parts | old 2007 scheme Q3 | dddb6f79b | **GENERALISE** into one mark-token recogniser, shared with `sections.MARKLIKE` (sections.py:45), `scheme.NUMBER` (scheme.py:18) and M27. |
| M23 | L596-614 `_first_line`: `FULL`, 0.2 em, 0.25 em | A denominator is its first line plus what reaches into it | N5 2023 Q10; 2026 AH scheme Q13 | 63c4da6dc | **GENERALISE.** It is the mirror of the numerator rule: one part-rows function for both sides. tex has a third version (`_joined`, `_items`). |
| M24 | L617-633 `_pieced`: 0.6 pt, up to 1 em, 1 pt, 0.1 em | A rule continued at its height, with text running over the gap, is an underline | old Higher 2013 Q30; 2016 AH scheme Q16 | 63c4da6dc | **GENERALISE** into rule chains (idea 5): collinear pieces whose gaps the text above bridges are one broken underline. |
| M25 | L702-723 `with_scripts`: 0.8, −0.2/+0.3 em, −0.5/+0.3 em | A part's last glyph's scripts join it past the bar | N5 2022 scheme Q6 | ebf0d9060 | **GENERALISE** (idea 2) |
| M26 | L732-794, L855-884: drawn brackets w ≤ 0.45 em, h ≥ 0.8 em, h ≥ 2w; bars 0.8-3 em; paired; isolated | Brackets and modulus bars drawn as shapes | 2016 AH scheme Q13; N5 2024 P2 Q1; 2016 P1 Q13; 2015 P2 Q12 | 68d330282, c30c1fbcf, 516c8581d | **KEEP**, as rows of the drawn-character table with one isolation index. |
| M27 | L1249-1250 | Bold digits and brackets are never maths | AH 2020 Q7 (b)(i) | 68dfa33ff | **KEEP**, folded into M22. |
| M28 | L797-828 `_slash`: 0.5-2 em tall, up to 1.3 em wide, leaning; 0.4 em gap; ends 15% inside a glyph; bonds 1.5 em; joins | Slashes drawn as strokes | 2016 P2 Q10; 2011 P1 Q22; Higher Chemistry 2015 Q13 and 2016 Q6; revised Higher 2013 P1 Q24 | 4819cf444, fa095fb26 | **KEEP** (drawn-character table plus isolation index) |
| M29 | L899-965 radicals: up to 4 strokes chained at 0.8 pt; vinculum at least 3 pt; duplicates within 1 pt; 6 pt | Roots drawn in strokes | old AH schemes 2007-2009, 2025, 2026 | 68dfa33ff | **KEEP** (with the grow helper). **DROP** `sections._strokes`' own root-sign test (sections.py:113-122). |
| M30 | L1113-1152 `MERGE` 0.25; `stacked` small constructs (≤ 0.7 size, 1 pt, ≤ 0.5 height, a spanning construct) | Constructs merge when they overlap; evaluation limits merge | old AH Maths 2010 scheme Q12; 2018 AH scheme Q8 | fa095fb26 | `MERGE`: **KEEP.** `stacked`: **GENERALISE** as the scripts of a closing (tall) bracket, with constructs as atoms (idea 2). That also covers tex's stack and `_apart` handling (tex.py:476-482) and `sized`'s exception (L1596-1611). The same scheme is still a known issue (known_issues.md:82). |
| M31 | L1283-1319 `CANCEL_LONG` 2 em, `CANCEL_OFF` 0.2 em | A stroke through one glyph's middle is `\cancel` | old 2007 scheme Q3; old Higher 2010 Q28 | 63c4da6dc | **KEEP** |
| M32 | L1367-1410 `OWN_ROW` 0.45 em; home window −0.1/+0.7 em, nearest to 0.3 em; rows of brackets or scripts last; homeless → neighbour | Which row a construct sits on | 2015 scheme Q1 (ed6432b61); old AH Maths 2015 scheme Q1; 2019 AH scheme Q13 | b4ba05084, db52b216d | **GENERALISE** with the axis rule (idea 3). |
| M33 | L1479-1482 | A bracket opened before the seed is given back | 2017 AH Maths Q14 "+(9" | 7fd62fd93 | **KEEP** (a correctness fix) |
| M34 | L1545-1560 `LEVEL_SUB` 0.75, 0.02 em, 0.6 em | Small letters on a letter's own baseline are its subscript | 2016 scheme Q7 "T_kelvin"; Higher 2016 scheme "R(LDR)" | 63c4da6dc | **GENERALISE** as the "level script" case of the script relation, assigned once in the row model. tex re-runs it (tex.py:896). |
| M35 | L1595-1611 `sized` exceptions (limits alone; 0.8; 0.5 pt) | A scaled glyph sizes its formula only when everything else is its limits | old AH Physics 2012 scheme Q2; 2024 AH Maths scheme Q8 | db2f7388f | **GENERALISE** with size levels (idea 8). |
| M36 | L1614-1635 `ARROW_KEEP` 0.05 em | Arrows keep their printed length | N5 2014 scheme | fbbee8bfc | **KEEP**, with one arrow-run builder (there are four now: L192-199, L303-310, L1624-1630, tex.py:203-222). |

**Totals.** 18 KEEP, 17 GENERALISE, 1 open (M11), with M30 split. The DROPs are the tex.py duplicates (C2).

### B4. Simplification (`maths.py`)

- **Split into four modules.**
  - Drawn characters (≈ L732-1029, L1283-1319, L319-414).
  - Rule classification (L65-136, L617-633).
  - Constructs (L165-723, L1060-1152).
  - Formula extent and settings (L1155-1264, L1322-1724).
- **Workarounds the data model forces.** Each exists because glyph identity is the page index `n` and drawings are not split into primitive rules:
  - pseudo-glyph numbering, `_drawn_n` (L887-890);
  - placeholder number ranges (L1401, L1723);
  - `drawn` copies inside the record (L1721);
  - `segs` bookkeeping (L526-527, L1096-1110, L1391-1392);
  - `dict(drawings)` rebuilt at 5 sites.
- **Grow loops.** Ten hand-written loops (L193, 304, 427, 560, 609, 709, 1015, 1052, 1624, and `while merged` at L1131; plus tex.py:211, 720) become one `grow(seeds, adjacency)` helper over the spatial index.
- **Threaded parameters.** `horiz` and `drawings` go to most construct functions; `body`, `widest`, `where` and `has_char` thread through `formulas` → `_kinds`/`_kind`/`_span`/`_placeholder`. One region context object replaces them.
- **Duplicated logic in other modules**
  - runs: `underline_rules` and `UNDER` (runs.py:29, 173-191).
  - tables: the dash test, `HEAD`, and merging collinear rule pieces (converter.md:460-468).
  - sections: `_strokes` root signs (sections.py:99-122) and `MARKLIKE` (sections.py:45).
  - scheme: `NUMBER` (scheme.py:18).
  - checks: `_unread`'s underline test (checks.py:457-471).
  - textprofile: its prose test (textprofile.py:66).
  - Nine ad-hoc spatial indexes in total:
    - `_Near`, `_Touching`, the `_outlined` grid, `stepped`'s end buckets and `_by_right` in maths.py;
    - `page.by_height` (page.py:808-827);
    - `runs.underline_rules`' y-sorted bisect (runs.py:179-188);
    - `sections._strokes`' 2 pt grid (sections.py:113-118);
    - figures' grid and tables' 6 pt buckets (converter.md:472-473, 887-892).
- **Rules that may fire for only one or two formulas.** M11 (two papers), M30's `stacked` (one formula, still a known issue), and M10's non-MathType branch. I could not count firings without running the converter; see the rule census in C3.

### B5. TypeScript notes (`maths.py`, and `lines.py` where it applies)

Each item was checked with Python and Node side by side.

- **Unicode predicates.**
  - In Python, `'²'.isdigit()` and `'①'.isdigit()` are True, `'½'.isalnum()` is True, and `'º'.isalpha()` is True.
  - In JS, `\p{Nd}` matches neither ² nor ①.
  - These predicates drive `worded` (L510), `_first_line` (L604), `_bar`/`_slash` (L782, L811), `_number` (L1584) and `_kind`.
  - Generate a character-class bit table with Python, over sqa-font plus every character in the corpus, and freeze it as JSON.
- **Row keys by rounding.** `round(g["y"], 1)` row keys (L479, L496, L580, L1046; tex.py:534) differ on ordinary values: Python gives `round(100.05, 1)` = 100.0, while JS `Math.round(x*10)/10` gives 100.1. page.py rounds every `y` to two decimals, so this affects about a tenth of all values. Replace the keys with row ids.
- **Integer rounding.** `round(r[0])` (L692-693) rounds half to even: `round(2.5)` is 2 in Python, 3 in JS.
- **Output rounding and JSON.** The `round(…, 2)` outputs (L1635, L1708, L1718) need a Python-compatible helper. JSON number formatting also differs (`12.0` vs `12`). Compare regression snapshots numerically, not as bytes.
- **Set iteration order.** `_outlined`'s `near()` iterates a Python set of ints (L355-362), and the order in which seeds are visited decides which cluster takes which shapes (L374-378). `list({9, 3})` is `[9, 3]` and `list({17, 9, 1})` is `[17, 9, 1]`: not sorted, and not JS `Set` insertion order. Sort explicitly.
- **Dicts keyed by numbers.** JS plain objects list integer-like keys first (`['99', '100', '100.5']`), so the `rows = {}` dicts (L477, L494, L578; tex.py:531) must become `Map`s.
- **Character counts.** `len(g["c"]) == 1` (L1084, L1713) counts code points. page.py's `_math_italic` creates astral maths italic letters, and `'𝑥'.length` is 2 in JS.
- **`\w` in regexes.** `\w` in `FORMULA` (L32) is Unicode-aware in Python and ASCII-only in JS, even with `/u`. Use `[\p{L}\p{N}_]`.
- **First-wins and keys.** `max`/`min` with a key return the first winner. Tuple keys with booleans (L1396-1398) need explicit comparators.
- **Libraries.** No third-party library directly. Through `faces.formula_face`: PyMuPDF `DisplayList.get_pixmap(clip)` on a text-only redacted page (drawings.layer), plus numpy overlap. In TS that would be mupdf.js `DisplayList` → `Pixmap`. Better: classify each (document, font, glyph id) once by outline comparison.
- **What the page reader must provide.**
  - The same drawing-item vocabulary as PyMuPDF's `get_drawings(extended=True)`: `l`, `c` with four points, `re`, `qu`.
  - Font boxes matching `get_texttrace` (which the 0.05/0.25/0.3 em allowances assume).
  - New: per-glyph ink boxes from the glyph outlines, if M13 is adopted. They could come from mupdf's glyph bounds or from the embedded font program read with a font library; that is for group A to confirm.

---

## C. Overall

### C1. The rules as a set: eight underlying ideas

| # | Idea, stated precisely | Rules it replaces | Parameters that remain |
|---|---|---|---|
| 1 | **Rows once.** Page-level baseline clustering gives every glyph a row id. A region's rows are the page's rows cut to the region. | `lines.rows` in every caller; all `round(y, 1)` and `abs(Δy) < 0.5` row tests (A4) | `BASELINE` |
| 2 | **One script relation.** `script(g, h)` holds when g is smaller than `SCRIPT_SIZE` × h, its baseline is in the `SUP`/`SUB` window of h's size, and it is adjacent: it starts within `NEAR` after h (or ends before h, for prescripts). Script runs are split where a candidate base stands between (L3). "Level scripts" sit on h's baseline at ≤ `LEVEL_SUB`. It is computed once per region as adjacency lists. | `lines()` L215-238; `_between_bases`; `_raised` L553-569; `with_scripts` L702-723; `_on_bars` `scripts` L497-499; `_labelled_arrows.scripted` L201-205; `level_subscripts` L1548-1560; part of `_stacked`; `tex._levels`/`_main`/`_atoms` (tex.py:857-939); `tex._joined.scripts` (tex.py:538-542) | `SCRIPT_SIZE`, `SUP`, `SUB`, `NEAR`, `TIE`, `LEVEL_SUB` |
| 3 | **Math axis.** Axis-centred items (fraction bars, brackets, big operators, tall delimiters, matrices) relate to their home row R by its axis: axis = b_R − `AXIS`·s_R. A construct's home is the row whose axis is nearest its own. A lone scaled glyph joins R when its box centre is within `AXIS_TOL` of R's axis. The predicted drop grows with the glyph's size, so one rule covers a 1.2× bracket and a 1.5 em ∫. `AXIS` is measured per document (fraction bars against the baselines of text beside them). | `_construct_glyphs` windows −0.1/+0.7/0.3 em and `OWN_ROW` (L1367-1410); `_loose_brackets`/`BRACKET_DRIFT`; `_loose_operators`/`DROP`; tex's "baseline 0.3 em under the bar" (tex.py:349, 403, 450, 502, 840); tex `RAISED`/`LOWERED` (tex.py:58-59). The code's own measurements are 0.22-0.31 em (L1367-1368), 0.24 em (lines.py:325) and 0.25 em (tex.py:840). | `AXIS` (measured), `AXIS_TOL` |
| 4 | **Anchor assignment by cost.** Satellites (rows, script runs, limit runs, labels, accents) attach to anchors (base atoms, bars, big operators, arrows, tall-bracket pairs). Each anchor kind defines admissible regions (above, below, after, before, inside) in em of its size. Each satellite takes the admissible anchor with the smallest normalised distance, ties broken as by `TIE`. Constructs are built bottom-up, narrowest first, and each finished construct becomes an atom for the levels above it. The approach is the "baseline structure tree" of Zanibbi, Blostein & Cordy (IEEE PAMI 2002), easier here because PDF positions are exact. | `LINKED`/`joined_rows`; `_first_line`; `hangs`; `TEXT_APART`; `scripted`; `_merge`'s `stacked`; `tex._joined`/`_apart`/`_items` `LINE`/`_limit`/`_labelled` | `NUM`, `DEN`, `OVERHANG`, `LIMIT_REACH`, `ARROW_LABEL` |
| 5 | **Rule classification.** Each horizontal rule's features are computed once: solid or dashed, its collinear chain (stepped, pieced, runs on), an arrowhead at an end, text sitting on it, rows over and under it within reach, a sign at its left end. A short decision list then assigns it: table, underline, vinculum, fraction bar, overline, arrow shaft, or figure line. | `_bars`/`segments`/`stepped`; `_pieced`; `runs_on`/`over_it`; the circled-number exclusion (M19); `runs.underline_rules` (`UNDER`); `checks._unread`; `sections._strokes` root signs | `BAR_MAX`, `BAR_LENGTH`, `STEP`, `RISE`, `UNDER` |
| 6 | **Drawn characters.** One table of character classes (bracket, modulus bar, slash, cancel stroke, radical sign, outline glyph), each with a size and aspect window relative to the median size of the glyphs beside it. One isolation test through a drawing index. | `drawn_brackets`, `_slash`, `_bar`, `_paired`, `cancels`, `glyphlike`/`_outlined`, `radicals`/`_sign_strokes`/`drawn_surd`/`_drawn_roots`; `SURD_WIDE`, `CANCEL_LONG`/`CANCEL_OFF` | one window per class |
| 7 | **Grow and connected components** over the spatial index. | 10 hand-written loops; four arrow-run builders; `stacks`/`_tall_integrals`/`tex._integrals`; `_merge` | adjacency tolerances |
| 8 | **Size levels.** In each formula or construct, glyph sizes are grouped into full, script and scriptscript using the document's measured script share (textprofile already measures it). "Full size" means nearer, in log ratio, to the largest size than to that size × the share. Big operators and brackets are left out unless nothing else is there. | `SCRIPT_SIZE` 0.88, `FULL` 0.85 (both modules), `MAIN` 0.9, about ten bare `0.8`s, `LEVEL_SUB` 0.75, `_merge`'s 0.7, `FULL_LABEL`, `TFRAC`; the `sized` and `scaled` exceptions; the size block in `_placeholder` (L1672-1708) | the script share (measured) |

The formula-extent automaton (seeds, kinds, span; L1155-1264, L1423-1498) is mostly general already: keep it, and simplify it with character-class bits.

**Expected effect.** About 460 literals become roughly 60-80 named parameters. That is an estimate, to be confirmed by the rule census (C3).

### C2. maths.py → tex.py → checks.py: is the split right?

**No.** What crosses the boundary is a bag of glyph references plus settings (B1). The tree is thrown away. tex.py then re-reads the same glyphs (by `n`, from the page, *unsnapped*: tex.py:156-160) with its own rules. Where the two diverge:

1. **Bars.** maths filters by dash and `BAR_LENGTH` (L85-92); `tex._bars` does neither (tex.py:140-145).
2. **Radicals** are found again (tex.py:166-169, 601-621).
3. **Integral pieces.** maths allows a gap of −0.6 to 0.5 em (L431); tex allows < 0.5 em (tex.py:193-194).
4. **Arrow runs.** There are four builders (L192-199, L303-310, L1624-1630, tex.py:203-222); tex only grows to the left.
5. **Tall bracket glyphs.** maths uses 1.3 (`tall_glyph`, L1079-1084) but tex's `_sides` uses 1.6 (tex.py:306).
6. **Fraction parts.** maths uses `scripts` + `joined_rows` + `within` + `_raised` + `_first_line`. tex uses `_joined` with a size test (`alike`, tex.py:524-554) and `_items` (`LINE` 0.6 em; `NUM_REACH`/`DEN_REACH` are copies of `NUM`/`DEN`, tex.py:311-362).
7. **Stacked fractions.** maths uses `_merge`'s `stacked` (L1126-1129); tex uses `_block`'s stack with `_apart` (tex.py:473-482, 557-565).
8. **Order.** maths takes the narrowest bar first (L453); tex takes the widest first (tex.py:473).
9. **Limits.** maths uses `limits_of`; tex uses `_limit` (tex.py:711-725).
10. **Arrow labels.** maths uses `_labelled_arrows` (with `TEXT_APART` and `scripted`); tex uses `_labelled` (tex.py:768-800, with neither).
11. **Vectors.** `over_arrows` runs in maths (3×) and again in tex (tex.py:161, 752-765).
12. **Accents and cancels** are re-run in tex (tex.py:162-164).
13. **Scripts.** lines' attachment versus `tex._levels` (`RISE` 0.25, `MAIN` 0.9, 0.15 em, 0.8, 0.6 em). Because tex re-reads unsnapped glyphs, it needs special cases for raised points, loose brackets, big operators and relations (tex.py:903-915).
14. **"Something stands on it"** — the overline test exists only in maths (L474-490).
15. **Two different case fractions.** maths' `CASE` is bar-based (L1696-1702); tex's `_case` is slash-based (tex.py:803-825).

**checks.py.**
- It consumes `expect`, which tex produces while writing the LaTeX, and MathJax's glyph places.
- The size test is what catches a wrong structure (checks.py:342-345, 474-499).
- `_unread` re-derives the page's underlines to find unclaimed rules (checks.py:457-471).
- "Maths left as text" uses `tall_glyph` and `drawn` (checks.py:437-449).

**The right split.**
- Constructs and lines build one tree, in which every glyph and rule has its place.
- `latex(tree)` returns `{tex, expect}` as a pure walk over the tree.
- `checks.maths` keeps its meaning. `_unread` becomes "rules the classifier left unclaimed inside the formula's box".
- The reading is computed once per formula and kept in the per-question build, which removes the 2.9× `tex.latex` calls.

**Constraint.** Hand fixes and model answers find their formula by page plus box half-overlap (converter.md:866-867; maths_model.py:84-125), and so does `repair`. Formula boxes must stay comparable across the rewrite.

### C3. Struct-of-arrays and one sort per page

**Glyph store, built once per page**
- `Float64Array`s: origin, font box, ink box, size, and `a0`/`a1`/`across` (`along` and `axes` precomputed in each glyph's own direction).
- `Uint8` direction id; `Uint16` font id, pointing into a font table (family, role, `MATHS_ONLY`, code, serif/sans).
- `Uint32` character-class bits (space, alnum, digit, bracket, piece, big operator, binary, relation, ends, arrow head, extender, prime…). These replace 1.3M `str.isspace` calls and the string-membership tests.
- Synthetic glyphs (drawn brackets, slashes, circled numbers) are appended with real indices.

**Rows, built once per page**
- One sort of glyph indices by (direction, across, along, index), then one sweep assigns row ids.
- The row table holds start and end into the sorted permutation, baseline, size, along extent, top and bottom.
- Words are assigned once in the same sweep (a word id per glyph).
- Page normalisation runs once, in the store: spaces on letters, raised points, and axis snapping.

**What this changes**
- 0 `along` calls instead of 637k; 1 sort per page instead of 635 (warm) or 928 (cold) row builds.
- All `round(y, 1)` keys become row-id comparisons, which also removes the rounding hazard.
- Script attachment works on segments over a baseline-sorted row index: O(S log S) instead of O(S·N).
- textprofile, furniture and profile read the same rows.
- Regions build views with a membership mask; no re-sorting.
- formulas and sections share one line pass. sections stops re-running `lines()` on placeholders (sections.py:145); the new pass splices formula atoms into the region's lines. The current second pass could re-attach a placeholder as someone's script; I have not seen it happen, and the port's validation should log any case.

**Spatial index, built once per page**
- A uniform grid (cells of about one body size) for glyphs. For drawings, the same grid plus rules indexed by height for collinear lookups. flatbush (npm, typed arrays) would also do.
- It replaces the nine ad-hoc indexes listed in B4.

**`_raised` becomes** a breadth-first search over the precomputed script edges from the part's glyphs, minus glyphs whose cheapest anchor is another bar: O(result).

**`_Near` becomes** an index query plus a mask test. Order is restored only where it matters, by sorting a few indices.

**Expected cost.** Rows, lines and maths for a question drop from about 0.5 s profiled to a few milliseconds. Heavy pages become linear scans of typed arrays.

**Rule census (recommended).** Each TS rule records the formulas whose outcome it changes. A full run of the 16 courses then lists the rules that fire for 3 formulas or fewer, each to be reviewed: replace with the general mechanism, or with a hand fix. Run it in Python once, on the other session's schedule, as the baseline.

### C4. Proposed TypeScript shape

| Module | Contents | Lines (est.) | Replaces |
|---|---|---|---|
| `spatial.ts` | `Grid`, `SortedKeyIndex`, `grow`, `UnionFind` | ~150, shared | 9 ad-hoc indexes |
| `rows.ts` | `buildRows(page)`, `normalisePage`, `words`, `scriptRelation(view)`, `attachScripts(view) → Line[]` | ~330 | lines.py L1-352 |
| `chunks.ts` | `chunks(line, ctx)`, `spaceGaps`, `ruleBetween` | ~120 | lines.py L355-468 |
| `rules.ts` | Page rule records (segments split, chains, solid, arrowheads); `classifyRules(view)` | ~200 | maths L65-136, L617-633; parts of runs and tables |
| `drawnchars.ts` | Character-class table; `drawnCharacters(view)` → synthetic glyphs; `cancels`; radical signs | ~300 | maths ≈ 420 lines |
| `constructs.ts` | Bottom-up tree: fences and matrices, radicals, fractions, overlines, big operators with limits, labelled arrows, vectors, accents; axis homes | ~650 | maths ≈ 650 + tex structure ≈ 600 |
| `formulas.ts` | Extent automaton (seeds, kinds, span); settings (size levels, `ss`, `num`, `arrow`, faces) | ~330 | maths ≈ 420 |
| `latex.ts` | `latex(node) → {tex, expect}`; spaces; `\tfrac`; bracket sizes; prescripts | ~400 | tex emission ≈ 450 |

**Total:** about 2,500 lines, against 3,287 now (468 + 1,724 + 1,095). The TS will carry types, so the drop in rule count is larger than the line count suggests.

**Main types** (sketch)

```ts
interface Glyphs { n: number; a0: Float64Array; a1: Float64Array; across: Float64Array; size: Float32Array;
  box: Float64Array /*4n*/; ink: Float64Array /*4n*/; dir: Uint8Array; font: Uint16Array; cls: Uint32Array;
  cp: Uint32Array; row: Int32Array; word: Int32Array; seq: Uint32Array }
interface RowTable { order: Int32Array; start: Int32Array; end: Int32Array; baseline: Float64Array;
  size: Float32Array; a0: Float64Array; a1: Float64Array; top: Float64Array; bottom: Float64Array }
interface Region { page: PageStore; mask: Uint8Array; level: Int8Array; claimed: Int32Array; ctx: RegionCtx }
type Node = { k: "glyph"; g: number } | { k: "row"; atoms: Atom[] }
  | { k: "frac"; bar: number; num: Node; den: Node } | { k: "sqrt"; sign: number[]; bar: number; body: Node }
  | { k: "over"; bar: number; body: Node } | { k: "fence"; open: Delim; close: Delim | null; body: Node }
  | { k: "matrix"; open: Delim; close: Delim; cells: Node[][]; seps: number[] }
  | { k: "bigop"; op: number; lower?: Node; upper?: Node; size: number }
  | { k: "arrow"; head: number; shaft: number[]; over?: Node; under?: Node; length: number }
  | { k: "vec" | "accent" | "cancel"; mark: number[]; body: Node } | { k: "outline"; drawings: number[] };
interface Atom { base: Node | null; sup?: Node; sub?: Node; presup?: Node; presub?: Node }
interface Formula { tree: Node; glyphs: number[]; drawings: number[]; box: Box; y: number; size: number; own: Settings }
```

**Testing.** The 33 synthetic tests in `tools/tests/test_text.py` (L26-355) and `test_foundations.py` port directly. Add golden fixtures (region glyphs and drawings in, formulas out) for the courses' testset questions, generated by the other session from Python.

### C5. Open questions for the user

1. **One reading, written once.** In the TS port, maths finds the structure and tex only writes it. Formulas where the two readers disagree today will change, presumably for the better, checked by the maths check, the look and the census.
   - Is that churn acceptable, given it reopens review of the changed questions?
   - Formula boxes would be kept compatible with `maths_hand.json` and `maths_model.json`.
2. **Formulas drawn as outlines (AH Mathematics 2018 and 2019 papers only).** Three options:
   - port the heuristic finder as it is (it marks them for the paid fallback);
   - replace it by matching drawn outlines against font glyph outlines, which would let the rules read them (needs a spike);
   - drop it, since AH Mathematics is shown from its originals.
3. **Scope.** The unified construct model could close known issues the current rules cannot. Build these during the rewrite, or port first and improve later?
   - MathType piles inside one bracket (5 AH Physics formulas, now by hand);
   - old AH Mathematics stacked working (19 formulas);
   - evaluation limits standing apart (2018 AH Mathematics);
   - denominators that are drawn roots or bracketed groups (known_issues.md:16-19, 55-60, 71-83, 137-143).
