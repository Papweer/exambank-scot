<!-- Appendix to docs/typescript_rewrite.md. -->
> **Analysis for the TypeScript rewrite, 2026-10-22** (tex.py, mathjax.py, spacing.py, repair.py, maths_model.py, mathcheck.mjs, mjtune.js, maths.js, fit_mathjax.py, mathjax_glyphs.py). The Python code as it stood that day (commit af809e735 and the working tree then), read line by line; line numbers drift as the code changes, and the scratch scripts it names were not kept. The plan that draws on it: `docs/typescript_rewrite.md`.

# Group C: LaTeX and MathJax. Report

I read every line of my modules: `tools/converter/tex.py`, `mathjax.py`, `spacing.py`, `repair.py` and `maths_model.py`; `tools/mathcheck.mjs`, `site/js/core/mjtune.js`, `site/js/core/maths.js`, `tools/fit_mathjax.py` and `tools/mathjax_glyphs.py`; `shared/mathjax/style.json`, and the shape of `glyphs.json`.

For context I also read the callers and helpers: `assemble.formula_run`, `checks.maths`, `by_place`, `_places`, `export._jobs` and `_typeset`, `layout.maths_key`, the `convert.py` stages, the `maths.py` helpers that tex imports, the formula part of `look.py`, `edmaths.js` and the formula popover in `edtext.js`.

How I measured, without breaking the rules:
- **No repository file was touched** and I did not import the converter.
- **Caches** were read with SQLite `immutable=1`, which reads without writing anything.
- **MathJax timing** came from `tools/mathcheck.mjs`, which does not import the converter, and from a scratch script with the same MathJax set-up.
- **PDF facts** came from PyMuPDF run directly on the paper PDFs.
- **Scratch scripts** are in `plan/bench/`.

## Headline findings

1. **In-process MathJax costs about 3 ms a formula, and TypeScript will not make that faster.**
   - Measured on 2,000 formulas from the corpus: `tex2svg` 2.81 ms async and 2.55 ms sync; serialising plus `strokedRules` 0.16 ms; start-up 156 ms; 231 MB RSS.
   - Through `mathcheck.mjs` the same 2,000 took 5.96 s and returned 6.7 KB of JSON per formula.
   - The corpus has about 13.4k distinct (tex, settings, size) jobs, plus about 4.7k typesets at the base style for the spacing fit. That is roughly 55 CPU-seconds cold, of which AH Mathematics is about 25 s.
   - The pipe, the JSON, the size-1 scaling trick and the `_js` int conversion all disappear. A small persistent cache is still worth keeping, because MathJax becomes the largest per-formula cost once the rest gets about 10× faster.
2. **tex.py decides the same structure a second time, after maths.py has already decided it.**
   - Duplicated: fraction parts, big-operator limits, arrow labels, stacked integrals, arrow shafts, augmented-matrix rules and script levels. The matrix cells even have a third fraction finder.
   - Each copy uses different tolerances.
   - Fix: build the formula tree once, in the reader, and make tex a printer of that tree plus the expected glyph places.
3. **The `sy` repair mostly does something other than undo a squash.**
   - The PDF's own text matrix gives each glyph's vertical scale exactly: a glyph's rawdict size squared over its trace size.
   - Of the 245 live formulas carrying `sy`, the matrix is unscaled (within 3%) for 179. It agrees with the look's value within 0.1 for 38.
   - The look-driven retry squashes glyphs to hide TeX-versus-Word differences in how fractions stack and how far scripts drop. It has even made a misreading pass: revised Higher 2013 P1 `l'=l\ \sqrt{1-(_{/c}^{v})^{2}}` was given `sy` 1.38.
   - In the other direction, 1,759 formulas are printed squashed or stretched by 5% or more, and only 51 of them carry `sy`.
   - Recommendation: measure `sy` from `trm` when the formula is read. That deletes repair.py, its store and the hidden "maths stage before export" dependency.
4. **Bug: serif digits are drawn 9% too large when `num` is 1.**
   - `mathjax_glyphs.py:95` pre-scales only the house font's digits by `number` (0.9167). `mjtune.js:120` assumes every digit is pre-scaled. But `serif` digits are Termes's own, unscaled (`mjtune.js:59`).
   - Verified with MathJax: for `x=12` with `digits: serif, num: 1`, the digits come out at scale 1.091.
   - 2,478 distinct formula jobs have serif digits with `num` 1 (AH Mathematics 1,677, AH Physics 549, Higher Physics 169, AH Chemistry 42…).
   - In AH Mathematics' development export, 1,689 of these runs print their digits as large as their letters, yet draw them 9% larger.
   - Neither check sees it: the size test tolerates 1.3× and the look tolerates 0.15 em. The spacing fit soaks up the extra width into `rel` and `bin`.
5. **A hot spot that is easy to remove.** Every call of `tex.latex`:
   - rebuilds a dict of the whole page's glyphs (`tex.py:156`);
   - scans every drawing on the page (`tex.py:173-176`), which is 107k drawings on Higher 2023 P2 Q9's page.

   It is then run twice per formula per run: once by the maths check (`checks.py:390`) and once in assembly (`assemble.py:74`). `spacing.fit` is run twice too.
6. **A formula's settings can be one function with one model.**
   - Measured directly from the PDF: size, `ss`, `num`, `arrow`, `sy` (from the matrix), `digits` and `letters`.
   - Fitted by least squares: only `rel` and `bin`.
   - The result is memoised per formula and shared by the check and the export. The look then judges the result and no longer searches for settings.
   - All eight settings can be editable, using the controls the editor already has.
7. **maths_model.**
   - Keep the two JSON files.
   - Matching is: exact key, else the best IoU (overlap over union) of at least 0.5 on the same document and page. That is many-to-one; make it one-to-one.
   - `override()` is dead code.
   - The paid asking code can stay behind a JSON hand-off, since no paid runs are planned.
8. **Sharing with the site.**
   - `mjtune.js` is already the single tuning. Keep it as plain JS with a `.d.ts`.
   - Add a `typesetOne` to it. Today that logic is duplicated in `mathcheck.mjs:105-127` and `edmaths.js:31-46`.
   - The converter should import `core/maths.js`'s `mathsKey` instead of `layout.py`'s Python twin.
9. **Dataset size (an option, not a fix).**
   - Formula SVGs are 79.5 MB of `site/data`. 57.4 MB of that is glyph path data repeated for about 452 distinct glyph shapes.
   - One shared glyph sheet, referenced with `<use>`, would cut about 70%.
   - This changes the data format.

---

## 1. tex.py (1,095 lines)

### Role
**What it does.** `latex(f, page, size)` at `tex.py:154-181` turns a formula found by `maths.py` into `(tex, expect)`.
- The formula is `{glyphs: [n], drawings: [idx], box, y, size, chars, drawn}`.
- `expect` is a list of `[(char, place, x, dy, share)]`: where each printed glyph must land in MathJax's structure, using `mathcheck.mjs`'s paths (`""`, `sup`, `sub`, `num`, `den`, `rad`, `under`, `over`, `rowN/colM`, joined by `/`).

**Algorithm**, outside in (`_block`, `tex.py:467-507`):
1. Matrices first (`_matrices`, 365-453).
2. Then big operators with fraction limits (`_limited`, 568-593).
3. Then the widest bar, as a root (`_root`, 601-621), an overline (624-633) or a fraction (`_fraction`, 636-651). The result becomes a token and the function recurses.
4. Then the line (`_line`, 828-854): labelled arrows, case fractions, big operators, tall brackets, script levels (`_levels`, 882-916), atoms (919-939) and emission (942-1021).
5. Finally `prescripts()` (262-286) rewrites `{}^{a}_{b}X` into `\prescript`.

**Callers.**
- `maths_model.choose` (`maths_model.py:124`), which is called from `assemble.formula_run` (`assemble.py:50`).
- `checks.maths` (via `formula_run`, `checks.py:390`) and `checks.by_place` (it uses `canon` and `bold_form`, `checks.py:312`).
- `maths_model.failing` (248), `fit_mathjax.collect` (47), and the tests (`test_text.py:203`).

**What it calls.** 24 names from `maths.py` (`tex.py:17-19`): `stepped`, `radicals`, `drawn_surd`, `stacks`, `limits_of`, `over_arrows`, `accents`, `cancels`, `joined_rows`, `with_scripts` and others.

### Speed
- tex is 0.4 s of self time out of 29.5 s profiled (the brief's baseline), so it is not hot in general. Formulas are small: a median of 8 glyphs (from the MathJax results).
- **Real problems:**
  - It builds `by_n` over all of the page's glyphs on every call (156) and copies every glyph dict (158).
  - Rules over the formula are found by scanning every drawing on the page, with a list-membership test inside (175-176). That is O(drawings on the page) per call.
  - All of this runs at least twice per formula per run, because nothing is memoised (`checks.py:390` and `assemble.py:74`; Maths runs before assembly, `convert.py:293`).
- **Quadratic patterns** that are harmless at n≈8 but restart a full scan after every match:
  - `_block` recurses and recomputes `_bars(ds)` at every level (473), plus a `surd_before` scan for each pair of bars (475-478).
  - `_matrices` (452), `_limited` (591), `_labelled` (799) and `_case` (824).
  - `_long_arrows` grows the shaft with a while-loop over all glyphs (208-218).
  - `_levels` compares every pair of main glyphs (890-892).
- **For TypeScript:**
  - Glyphs become integer ids into the page's glyph table, which is built once.
  - Rules over a box come from the page's spatial index.
  - Per-formula sets become `Set<number>` instead of `id()`.
  - The formula's run (tree, tex, expect, settings, typeset) is memoised per formula per run.

### Simplification
**Duplicated decisions.** Each structure is decided once in `maths.py` (to group glyphs into constructs) and again in `tex.py` (to write them):

| Decision | tex.py | maths.py |
|---|---|---|
| Arrow shaft, `⎯` grown against a head | `_long_arrows` 203-222 | `_arrow_length` 1614-1635, `_labelled_arrows` 192-199, `over_arrows` 303-310 (4 copies in all) |
| Stacked ∫ `⌠⎮⌡` | `_integrals` 184-200 (`sz=(bot−top)/1.1`) | `_tall_integrals` 420-443 (different gap tolerance) |
| Big-operator limits | `_limited` 568-593, `_limit` 711-725, `_big_ops` 728-749 | `limits_of` 231-258, `_limited` 261-274 |
| Arrow labels | `_labelled` 768-800 (LABEL 1.5) | `_labelled_arrows` 177-224 (ARROW_LABEL 1.5, TEXT_APART 0.8) |
| Fraction parts (own row, rows joined, stacked fractions) | `_joined` 524-554, `_apart` 557-565, 476-482 | `_on_bars` 493-507, `joined_rows` 533-550, `_merge` stacked 1126-1129 |
| Fractions in matrix cells | `_items` 311-358 (NUM_REACH/DEN_REACH 362 = `maths.NUM/DEN` 34-35) | `_on_bars` |
| Augmented-matrix rule (≥ half its height) | `_separators` 456-464 | `_tall_brackets` 687-693 |
| Script levels | `_levels` 882-916 (RISE, MAIN, 0.8, 0.15, 0.02) | `level_subscripts` 1548-1560; also `lines.py` `lv` 205-258 (SCRIPT_SIZE, SUP, SUB) |

Duplicated constants:
- `tex.BIG` (52) equals `lines.BIG` (319); `tex.BIG_OPS` (35) duplicates `lines.BIG_OPS` (318).
- `tex.TEX_FUNCTIONS` (70) overlaps `maths.FUNCTIONS` (1033).
- `tex.FULL` (56) and `maths.FULL` (54) are both 0.85, with different meanings.
- `SPACE` is 0.22 (60), but `_chars` uses 0.25 for the same "is a space" test (1079).

**The fix: one formula tree.** The reader records each construct's typed parts: the `above` and `below` it already computes (`maths.py:524-527`), the limits (268-273), the labels (210-223), the stacked pieces, the matrix rules and the scripts from `lines.py`. tex then only prints the tree.

That removes roughly 350 lines of tex.py and the duplicate finders in maths.py, and gives one set of tolerances. I am confident it is simpler. I am less sure it causes no regressions: readings will change where the two rule sets disagree. The place and size check in the maths test catches structural changes.

**Other data-model fixes:**
- **Uniform tokens.** Tokens are dicts with mixed keys (`tok`, `tall`, `c`, `bb`, `x0`, `x1`). That forces checks of the form `"bb" in t else t["x0"]` at 836, 850, 932, 953-954, 960 and 1019. A uniform `Item` with a box removes them.
- **Expected places.** `expect` is an output list that gets mutated: span bookkeeping (499) and rewriting when a token turns out to be raised (846-849), and sizes blanked for labels (793). With a tree, places come from the node path in one pass, using one role table shared with the MathJax walk (`mathcheck.mjs:30-32`).
- **Unintended rewrite of case fractions.** `prescripts()` (262-286) is a pass over the output string. It rewrites `_case`'s `{}^{1}/_{2}` (817) into `\prescript{1}{}{/}_{2}`. This happens in 11 live formulas (Higher Physics 7, N5 2, AH Mathematics 2), and the docs say `{}^{1}/_{2}`. Emit `\prescript` from the atom's prescripts instead, and keep the string pass only to normalise hand and model answers.
- **Values that should be derived from data, not hard-coded:**
  - `LARGE_OP` 1.53 (49) is glyphs.json's ∫ h+d of 1.526.
  - The `DRAWN` bracket heights (671-672): I re-measured them. The `[` row matches MathJax's boxes (0.875, 1.200, 1.623, 2.047, 2.470). The `|` row's last value is 3.07 while MathJax's box is 2.47, so either it is ink, not box, or it is stale.
  - `TFRAC` 0.54 (510) is roughly (script + script²)/2 from style.json, which gives 0.55.
  - `_fraction`'s digit allowance (643) uses the global `NUMBER` rather than the formula's own `num`.

  In-process TypeScript can compute all of these at start-up from MathJax and the tuning.
- **Threshold inconsistency.** `_sides` takes a lone bracket glyph as a matrix side at ≥1.6 em (306), while `maths.tall_glyph` uses 1.3 (`maths.py:1079`). The two-row requirement (`tex.py:412`) already rejects one-line brackets, so one test is enough.

---

## 2. mathjax.py (136) and tools/mathcheck.mjs (135): MathJax for the converter

### Role
**mathjax.py:**
- `typeset(jobs)` (119-136): `{id, tex, size, ss?, rel?, bin?, num?, arrow?, digits?, letters?, sy?}` → `{id: {ok, error, w, h, d, glyphs:[{c,x,y,s,path}], rules, svg}}`.
- Results are kept in SQLite at size 1, keyed by `json.dumps([tex]+own)` (92-93). Missing ones go to a long-lived `node mathcheck.mjs --serve` over a pipe, one JSON line per batch (53-80).
- `_sized` (101-116) scales the cached size-1 values with the same floating-point operations mathcheck uses, so a cached result is bit-identical to a fresh one. `_js` (96-98) mimics JS JSON integers. `sy` stretches the height, depth, glyph y-values, rules and the SVG (`preserveAspectRatio="none"`).
- `own()` (33-39) and `ident()` (42-43) are used by layout, reset and export.

**mathcheck.mjs:**
- Initialises MathJax 4.1.3 with the Termes font, `mathtools` and `cancel` (17-22), then `tuneMathJax` (28-29).
- `one()` (105-127): `settings(job)`, `tex2svgPromise`, error detection, w/h/d from the viewBox, `walk()`, `strokedRules`.
- `walk()` (50-97) collects glyphs (`path[data-c]`) and rules (`rect`). Each gets a place path from `data-mml-node` roles (ROLE 30-32): msqrt is `rad` (66-69), msubsup is ordered by height (72-75), mtable/mtr are `rowN`/`colM` (76-81), mmultiscripts are `sup`/`sub` (82-88).

**Callers:**
- `spacing.fit` (one formula per call, `spacing.py:38`).
- `checks.maths` (one batch per question, plus single retries at `checks.py:426`).
- `maths_model.verify` (189), `export._typeset` (`export.py:60`), `reset._typeset` (`reset.py:908`), and `fit_mathjax` (with `MATHJAX_TUNE`, bypassing the cache and spawning one Node process per call, `mathjax.py:68-72`).

### Speed and the in-process design (extra focus)
- **Cost per typeset** (see headline 1): about 3 ms, almost all of it MathJax's own TeX parsing and layout. The walk and serialisation are about 0.16 ms.
- **What the current design adds:**
  - 6.7 KB of JSON each way per result.
  - Python-side dict copies in `_sized` (107-109).
  - Pickled SQLite values: 17,881 entries, 130 MB of values, 175 MB of files; AH Mathematics' store is 91 MB.
  - A pipe round trip per spacing fit.
- **Is a cache still needed?** In-memory memoisation is always worth it. The same (tex, own) is requested by the spacing fit, the maths check, the `sy` retry, reset (`layout.TYPESET`) and the export. That is up to five requests a formula; with `ident` keys it is 1 or 2 typesets.
  - A persistent cache saves about 25 s on a cold AH Mathematics run and about 55 s across the whole corpus. Keep a simple one: `node:sqlite` keyed by a hash of (stamp, tex, own), storing compact size-free results. The stamp inputs stay the same as now (`mathjax.py:21-23`) plus `mathjax.ts`.
  - The size-1 scaling trick becomes a single `sized(t, size, sy)` function used by checks, layout and export alike.
- **Batching** is unnecessary in-process. Use the synchronous `tex2svg` (2.55 ms), after preloading the Termes font's dynamically loaded ranges once at start-up; the async API loads them on demand. Without preloading, a rare character would make the sync call fail. This also keeps the converter's inner loops synchronous and deterministic.
- **Global settings.** `settings(own)` writes MathJax-wide state (`mjtune.js:115-125`), so one formula at a time per MathJax instance. Parallelism means one MathJax per worker thread at about 230 MB each, so the pool must be bounded (the machine has crashed under parallel load before).
- **Glyph places:**
  - Run the same LiteDOM walk right after typesetting, with no serialisation.
  - Store the glyph list as struct-of-arrays at size 1 (`c[]`, `x`, `y`, `s` as Float32Array, `place[]`). The export needs only svg/w/h/d.
  - Optional: emit a stretched `mo` as one glyph in the walk. That would retire the "pieces within 2 pt or 0.15 em are one bracket" heuristic on MathJax's side (`checks.py:311, 330-333`). Even `\bigl[` comes back as `⎡`/`⎣` pieces from the tuned delimiters.

---

## 3. site/js/core/mjtune.js (133) and maths.js (26): the shared tuning

### Role
**`tuneMathJax(MathJax, style, glyphs)`** (54-126) installs the tuning:
- the papers' glyphs over Termes's (62-72);
- radical signs in 0.04 em steps up to 6 em (`surdSizes`, 40-52);
- font parameters (73);
- a tall bracket's 0.08 em margin over and under its content (`fence`, through `getWH`, 74-78);
- a patch so a radical's vinculum stands MathType's gap over the radicand (`surd_gap`, 79-94);
- the spaces (95-97);
- post-filters for `num` (mathsize), labelled-arrow length and `close_sup` (106-114).

It returns **`settings(own)`** (115-125), which sets the script size multiplier, the thick and medium spaces, `num`, the arrows (`lengthened`), and the digit and letter faces. **`strokedRules`** (128-133) strokes table rules in the SVG.

It is used by `mathcheck.mjs:15` and, through build.py's regex bundler (`site/build.py:56, 73-84`), by `edmaths.js:21`.

**`maths.js`** holds the site's formula cache: `mathsKey` and `mathsOwn` (14-22) build the same key as `layout.py:34-42`, and `mathsBox` looks it up.

### Speed
- `settings()` is cheap: it rewrites about 110 character entries, and with `own.arrow` it re-runs `lengthened` (a path regex) for 12 arrows. Cache lengthened arrows per length.
- **`tuneMathJax` cannot be called twice:**
  - it creates variants and pushes size variants (46-50);
  - it wraps `Mo.prototype.getWH` again (74-78);
  - it adds another post-filter (106).

  So any in-process tool that varies the style breaks it, which is why `fit_mathjax` spawns a process per evaluation.

### Sharing without duplication (extra focus)
- **Stay plain JS.** Keep `mjtune.js` and `maths.js` as plain ES modules with no Node or browser specifics; they already take MathJax and the data as parameters. Add `mjtune.d.ts` (about 25 lines) for the TypeScript converter, which imports the files by relative path. The browser bundle needs no TypeScript step: build.py strips `export` with a regex.
- **Split install from style.** `install(MathJax, glyphs)` once, returning `{setStyle(style), settings(own), typesetOne(tex, own)}`. Hooks read the current style at call time. This makes in-process style fitting possible.
- **Move `typesetOne` into mjtune.js:** viewBox to w/h/d, error detection (`data-mjx-error` or `merror`), `sy` handled with `preserveAspectRatio`, and `strokedRules`. It replaces `mathcheck.mjs:105-127` and `edmaths.js:31-46`, which today differ: the editor does not round h/d scaled by `sy`, while `mathjax.py:112` rounds to 4 places.
- **Converter-only code stays in tools.** The glyph-place walk is needed only by the converter.
- **Use `maths.js`'s `mathsKey` in the converter** and delete `layout.py`'s `maths_key`. That removes a latent key mismatch from rounding at two decimals: Python's half-even against JS `toFixed`. It occurs 0 times in today's data, but nothing prevents it.
- **Long arrows.** `mjtune.js` already lengthens arrows (25-35), so it can generate the long forms at install time. That removes the duplicate `lengthened` in `mathjax_glyphs.py:71-87`.

---

## 4. spacing.py (70) and repair.py (33): a formula's own settings, and the one-model question

### Role
**`spacing.fit(tex, expect, size, own)`** (34-70):
1. Typesets with the style's spaces and the formula's other settings.
2. Pairs the rules' expected glyphs with MathJax's by place (`checks.by_place`, lazily imported at 37 to dodge a circular import). It gives up if the characters differ (43-44).
3. Computes each glyph's drift in x relative to the first glyph (61).
4. Counts the relation and binary-operator spaces before each glyph, on the baseline only (46-57; a binary after `=` or `(` is treated as unary).
5. Solves ridge least squares in one or two unknowns (63-69).
6. Keeps each space where it moved by at least `KEEP` (0.03 em), clamped to [0, `MOST` = 0.6], rounded to 2 places (70).

It is called from `assemble.formula_run` (`assemble.py:64-65`), only for the rules' readings and never for turned formulas.

**repair.py** is a store from (key, tex) to `{sy}` (26-32). It is written by `checks.maths`' retry (`checks.py:419-430`): if the look fails, and the drawing is 1.05× or more taller or shorter but within 1.1× as wide, the check typesets again, looks again with `sy = sy/tall` (0.6–1.5), and keeps that value if the look then passes. It is read by `formula_run` (`assemble.py:63`).

So a run's export depends on the maths stage of the same or an earlier run having filled the store (the stage order at `convert.py:293`). Running `--stage questions` alone after the store has been emptied exports formulas without `sy`. The stored values are numpy floats (from `look.measure`).

### What the PDF says about `sy` (measured)
- **The measure.** The text matrix `trm` gives every glyph's vertical scale exactly. In PyMuPDF a glyph's `texttrace` size is the horizontal scale `a`, and its `rawdict` span size is √(a·d), so d/a = (rawdict ÷ trace)². Example: AH Physics 2025 scheme p5 has trace size 7.07 and rawdict 7.97, giving 1.27; the look found 1.23. Its box heights (Times 1.248 against 1.107 normally) confirm it.
- **Live formulas carrying `sy`** (development export, 245 runs):
  - matrix unscaled (within 3%): 179;
  - agrees within 0.1: 38;
  - scaled but different: 18;
  - unmatched (outlines): 10.
- **Stored repairs:** 180 entries across 7 courses; the matrix is unscaled for 133 of them.
- **Examples of repairs on unscaled formulas:** N5 2018 scheme `E_k=` (0.75), Higher 2026 scheme `m_X` (0.76), old AH Chemistry 2007 scheme `0.04/0.04` (0.79), and the misreading above (1.38). These are TeX's taller fraction stacking and deeper script drops being hidden by distorting the glyphs.
- **All formulas** (about 19.0k): 1,759 are printed scaled by 5% or more; only 51 carry `sy`. The other 1,708 cluster near 0.9 (930), 1.1 (546), 1.2 (108) and 1.3 (42). These are the schemes' unevenly resized MathType pictures (commit `dcae81133` says half the schemes' are).

### Could the settings be one fitting step? Yes. The proposed model:
- **Direct, exact from the PDF** (computed when the formula is read; today in `maths.py:1663-1718`):
  - `size` from the horizontal scale;
  - `sy` = median of |d|/|a| over the glyphs (in general `hypot(c,d)/hypot(a,b)`), kept when |sy−1| ≥ 0.05;
  - `ss`, preferably from first-level scripts identified by their places rather than the 0.4–0.8 size band (`maths.py:1706-1707`);
  - `num`, measured for both faces (see the bug in headline 4);
  - `arrow` from the head plus its extenders;
  - `digits` and `letters` from face classification (`faces.formula_face`).
- **Fitted:** `rel` and `bin`, by the existing linear least squares. It is exact for TeX's additive spacing. It runs after one typeset with the direct settings applied.
- **No vertical regression on glyph origins.** Single-line formulas such as "v = fλ" have all origins at dy 0, and TeX-versus-Word stacking differences would pass for a squash, which is the mistake the retry makes now.
- **One function, `formulaRun(formula)`, memoised.** It does `choose → measure → fitSpacing → final typeset` and serves both the check and the export.
  - Removed: `repair.py`, its store, the retry at `checks.py:419-430` (an extra typeset plus an extra rasterise-and-DTW look per candidate), and the order dependency.
  - The look judges and never searches.
- **Editor.** Today it edits `rel`, `bin`, `arrow` and `num` (`edtext.js:847-871`; `data_format.md:176`). `ss`, `digits`, `letters` and `sy` are carried through untouched as "the converter's alone" (`edtext.js:713`), which breaks the "every per-item setting editable" rule. Each fits an existing control: a stepper for `ss` and `sy` (like `FX_STEP`), and a two-way switch for `digits` and `letters` (like `num`). That is about 20 lines.
- **Optional, a decision for you:** the stacking differences in the Word Equation Editor schemes could become per-document style values (numerator and denominator shifts, script drops), measured from paired glyphs and set through MathJax's `num1`/`denom1`/`sup1`/`sub1` the way the spaces are set now. Otherwise about 180 formulas that currently pass only through the distortion will fail the look again.

---

## 5. maths_model.py (330): the maths fallback

### Role
- `choose(src, page, ph, size)` (111-125) picks a formula's LaTeX in this order:
  1. a hand entry with tex;
  2. a hand entry without tex (`not_formula`) blocks the model and leaves the rules' reading;
  3. otherwise the model's answer if it passed;
  4. otherwise `tex.latex`.

  Hand and model LaTeX go through `prescripts()`.
- `not_formula` (128-133) is consulted while formulas are being found (`maths.py:1501-1503`), so the answers affect the reading itself, not only the LaTeX. The answers must be loaded before reading.
- `verify` (183-206): the answer compiles; its characters match the text layer's as a multiset (only containment for outline formulas); and the look passes with the formula's own settings minus `rel`/`bin` (`_own`, 209-213).
- `failing` / `_worth` (216-257) selects formulas whose reading failed, or whose look differs by ≥ `ASK` (0.05 em²) or by ≥1.25× in height.
- `recheck` (260-283) re-verifies every stored answer (one typeset and one look each) whenever the stage runs.
- `run` / `_answers` / `_image` (150-177, 286-330): one batch per try, two tries, resumable from `cache/maths_model_batch.json`; images at 4× with 4 pt padding.
- `override()` (103-108) has no callers: dead.

### Data to keep
- **`courses/<c>/maths_model.json`**: `{key: {tex, model, ok, why, qid, rules, usage, tries, not_formula?}}`.
  - 686 entries: AH Mathematics 355, AH Physics 209, Higher Physics 105, N5 Physics 17.
  - 222 passed and 25 are "not a formula".
  - This was paid for, so it stays as-is. `ok` and `why` are derived (re-verified) and `rules` and `usage` are bookkeeping, but rewriting the file gains nothing.
- **`courses/<c>/maths_hand.json`**: `{about, formulas: {key: {tex | not_formula, note}}}`, 21 entries.
- **Key**: `key_of` (61-63) is `"<doc>:<0-based page>:<round(x0)>,<round(y0)>,<round(x1)>,<round(y1)>"`, made with Python's half-even rounding.
- **Matching** (`_find`, 84-100): exact key; otherwise the best IoU on the same (doc, page) with IoU ≥ `MATCH` = 0.5. The per-page index is built once (`_pages`).
- **Recommendations for TypeScript:**
  - Load both files once per course.
  - Index answers by (doc, page).
  - Match one-to-one: greedy by IoU per page. Today two overlapping formulas can both take one answer.
  - Keep `verify` (the maths check's own look) so an answer attached to the wrong formula is never used.
  - Don't depend on exact keys (half-even versus JS rounding); the IoU fallback covers it.
  - Keep the rule that strips a trailing stop or comma from model answers (`assemble.py:51-54`).
- **Paid asking.** No paid runs are planned. The TypeScript converter writes the failing formulas to `review/maths_failing.json` (key, doc, page, box, tex, why, text, chars, size, own); `bad` in the maths report has nearly all of it. A separate asker, Python today (`batches.py`) or TypeScript later, renders the crops and appends to `maths_model.json`. That decouples paid code from the converter.

---

## 6. fit_mathjax.py (138), mathjax_glyphs.py (117), shared/mathjax/

- **`fit_mathjax`**:
  - Collects the expected glyphs of the test set or the whole course (32-56). It maps `expect` back to glyphs by x rounded to 2 places (48), which is fragile; carry glyph ids in `expect` instead.
  - Re-implements `sections.each_formula`.
  - Pairs by place (`_matched`, 59-71), a duplicate of `checks.by_place`.
  - Its score is the mean |dx| + |dy| + |size| (74-98), searched one coordinate at a time with steps 0.06, 0.03 and 0.015 (101-134).
  - Each evaluation spawns Node and typesets everything.
  - It passes only `ss`, `num` and `arrow`, not `digits` or `letters` (54-55, 76), so the style was fitted with house digits everywhere. That is consistent with how the bug in headline 4 arose.
  - TypeScript version: in-process (`setStyle`), using the converter's formula runs with every setting. The two spaces can be solved linearly, as `spacing.fit` does, leaving only the script and parameter search. About 90 lines.
- **`mathjax_glyphs.py`** writes `glyphs.json` (179 KB) with these sections:
  - `normal` (52 entries): digits from sqa-font pre-scaled by `NUMBER` (95), circled numbers ①–⑳, Symbol's `= + − × ⋅ ± ( ) [ ]` and bracket pieces, with `⋅` padded by `PAD` 0.05 em (47);
  - `arrows` (12): Symbol's at 0.99 em, long forms lengthened to 1.6 em;
  - `delimiters`: plain size plus stretch pieces;
  - `letters` (101): sans Latin and Greek;
  - `largeop`: ∫ ∑ ∏ at 1.5 em.

  Glyphs are `[h, d, w, {p}]`, with paths in thousandths of an em, y up. It depends on fontTools and `trace_font`. Keep it in Python with the font pipeline (`docs/fonts.md`), or port it with fontkit. Either way:
  - drop the long arrows (mjtune can generate them);
  - pre-scale both digit faces, or neither.
- **`style.json`**: script 0.6621, number 0.9167, fence 0.08, close_sup 0.56, surd_gap 0.11, three spaces (0.08 thin, 0.1472 medium, 0.2328 thick), and eight font parameters. It is fine as data.

---

## 7. Rules tied to named questions

Nearly every rule's comment cites the question that prompted it. The rules themselves are stated generally. The real faults are duplication, values that should be derived, and one repair that generalises wrongly.

| file:line | What | Question(s) | Commit | Verdict |
|---|---|---|---|---|
| tex 30 | `"` → `\text{"}` | AH 2019 "Δy" | 68dfa33ff | KEEP (in TeX maths `"` is a double prime) |
| tex 31-32, 67 | Harpoons ↿ ⇂ ⥮ | old AH Chem orbital boxes | 723a2ff24 | KEEP (character table) |
| tex 33, 203-222 | `_long_arrows`: extenders + head → `\longrightarrow` | old Higher 2010 P1 | dcae81133 | GENERALISE: one arrow-run pass at reading (head + extenders → one arrow glyph with extent and a `long` flag); subsumes `maths._arrow_length` grow, `_labelled_arrows` run, `over_arrows` MathType run |
| tex 38-50 | `_large`, LARGE_OP 1.53, SIZE_SWITCHES | 2016 AH scheme Q13 (2.9 em ∫) | fa095fb26 | KEEP the rule; GENERALISE LARGE_OP to read glyphs.json's ∫ h+d (1.526) |
| tex 52 | BIG 1.2 | AH schemes "s=∫₀⁸v dt" | 68dfa33ff | KEEP; one constant with `lines.BIG` (319) |
| tex 55 | TIGHT 0.08 | "s–t" | d84794673 | KEEP |
| tex 58-59, 838-849 | RAISED 0.45 / LOWERED 0.1: small fraction as exponent or subscript; `_closes` | e^{½x}, 8^{⅓}, "t(½)" | db2f7388f | KEEP |
| tex 61, 971-974 | Leading sign keeps its printed gap | Higher Chem 2016 Q16 "+ ⁷⁄₂O₂" | fa095fb26 | KEEP (TeX makes a leading sign unary) |
| tex 75-95 | Function names run together | "lnsin", "isin" | db2f7388f | KEEP; one table with `maths.FUNCTIONS` |
| tex 115-117 | Bold → `\mathbf` / `\boldsymbol` | AH Maths 2016 Q14 | 516c8581d | KEEP |
| tex 184-200 | `_integrals` restacks ⌠⎮⌡, sz=(h)/1.1 | AH Maths 2019/22/25 schemes | 7fd62fd93 | DROP (duplicate of `maths._tall_integrals` 420-443; pass the construct) |
| tex 262-286 | `prescripts` string rewrite | 2016 P1 Q10 nuclides | 355888d52 | GENERALISE: emit `\prescript` from atoms (also fixes 11 case fractions rewritten into `\prescript{1}{}{/}_{2}`) |
| tex 289-290 | MATRIX_ROW 0.5, COLUMN_GAP 0.45 | AH Maths | 7fd62fd93 | KEEP |
| tex 306 | Lone bracket glyph ≥1.6 em is a matrix side | old AH Maths RO_MathPhys | 7fd62fd93 | GENERALISE: use `tall_glyph` (1.3); the two-row test (412) already guards |
| tex 311-358, 361-362 | `_items` fraction/root finder; LINE 0.6; NUM/DEN_REACH (= maths.NUM/DEN) | 2017 AH scheme Q6 "(1−u²)^½", 2016 scheme Q9 ∫ | 7fd62fd93 | GENERALISE: cells take the reader's constructs; KEEP the "0.8 of the largest" full-size test |
| tex 375-382 | Bracket pairing within 0.3 em; "inside, not under" | 2018 scheme Q11, 2019 scheme Q17 | 7fd62fd93 | KEEP |
| tex 391-393 | Matrix size from its letters | AH Phys 2026 scheme Q4, Higher 2024 "L_lamp" | 7fd62fd93 | KEEP |
| tex 426-430 | A bar between rows that no item holds → no matrix | old AH Phys 2011 scheme Q1, Higher 2017 scheme Q1 | 7fd62fd93 | KEEP (becomes a tree invariant) |
| tex 456-464 | `_separators` (rule ≥ half the height) | 2016 AH scheme Q4 | 516c8581d | DROP duplicate (`maths._tall_brackets` 687-693 decides it; pass it on) |
| tex 476-482, 557-565 | Same-width stacked bars: "two lines between" | 2018 AH scheme Q8 limits | db2f7388f/fa095fb26 | GENERALISE with `maths._merge` stacked (1126-1129): one decision |
| tex 510 | TFRAC 0.54 | 2018 AH scheme limits 0.38 | db2f7388f | GENERALISE: (script + script²)/2 from style.json |
| tex 524-554 | `_joined` own row "as large as the other part's" | "(3.00×10⁸)²", ½ over 0 | fa095fb26 | DROP duplicate of `maths._on_bars` rows + `joined_rows` (pass num/den) |
| tex 568-593, 711-749 | `_limited`, `_limit` (0.3 / 0.4 em), `_big_ops` | 2018 AH paper Q8, AH schemes | db2f7388f/68dfa33ff | DROP duplicates of `maths.limits_of` / `_limited` (different rules today) |
| tex 643-644 | dfrac digit allowance by NUMBER | N5 2026 scheme 11.6 in 13.9 | dcae81133 | GENERALISE: the formula's own `num` |
| tex 670-682 | SIZED / DRAWN heights | old AH 2011 scheme Q2, 2016 AH scheme Q12 | 516c8581d | GENERALISE: measure at start-up from the tuned MathJax (the `|` row's 3.07 no longer matches the box) |
| tex 768-800 | `_labelled`: LABEL 1.5, FULL_LABEL 0.8 | Higher 2020 P1 Q16, 2022 P1 Q13 | db2f7388f/516c8581d | DROP the label finder (`maths._labelled_arrows` has it); KEEP FULL_LABEL |
| tex 803-825 | Case fraction via slash | Higher 2014-15 schemes "½" | db2f7388f | KEEP (emit structurally) |
| tex 857-860 | RISE 0.25 (between 0.16 and 0.39 em), MAIN 0.9 (0.86 script's script) | 2025 AH P2 Q11, old AH 2014 Q8; old AH Maths 2013 scheme | db2f7388f | KEEP, medium confidence; these are values chosen between two named cases. Merge with the `lines.py` level model |
| tex 890-895 | Two-baseline main glyphs: base = first one's | AH Maths 2025 P2 Q11 e^{x²} | db2f7388f | KEEP (stated generally; low confidence) |
| tex 903-909 | Full-size bracket or relation never a script | N5 2026 scheme Q12, old AH Phys 2011 scheme Q6 | dcae81133/db2f7388f | KEEP |
| tex 60 vs 1079 | Space threshold 0.22 vs 0.25 | — | 407301e45/dddb6f79b | GENERALISE to one constant |
| spacing 28-30 | KEEP 0.03, MOST 0.6, RIDGE 1.0 | N5 2026 scheme Q5 | dcae81133 | KEEP |
| checks 351-354 + repair.py | TALL 1.05, WIDE 1.1, SY 0.6-1.5: look-driven `sy` search | Higher 2026 scheme Q10 "v = fλ"; old Higher 2010 scheme Q14 "v" | dd297fec8 | DROP: `sy` from the text matrix (179 of 245 live values are not real squashes; 1,708 real ones are missed) |
| maths_model 37 | ASK 0.05 em², 1.25 | — | 516c8581d | KEEP (only matters for paid runs) |
| maths_model 77 | MATCH IoU 0.5 | — | 68d330282 | KEEP; make it one-to-one |
| glyphs 47 | `⋅` padded 0.05 em (Symbol dot + 0.1 vs Times/Trebuchet 0.33-0.37) | — | dcae81133 | KEEP (a style constant) |
| mjtune 22 / style.json | SURD_STEP 0.04, surd_gap 0.11, fence 0.08, close_sup 0.56 | fitted on physics; old AH Maths radicals tighter | b4ba05084/516c8581d | KEEP; surd_gap could be per document (known_issues) |

---

## 8. Cross-module simplification
- **Read once, write once:**
  - The reader (maths.py with lines.py's script attachment) produces a typed tree.
  - `tex.ts` prints it and its `expect`.
  - Script levels are decided by one model, not three (`lines.py` `lv`, `maths.level_subscripts`, `tex._levels`).
- **Pair glyphs one way.** One `pairByPlace` (today `checks.by_place` 305-339, also used by `spacing.fit` and `_places`, and duplicated as `fit_mathjax._matched`). One role table maps MathML roles to places, shared by the printer and the MathJax walk.
- **One settings function** (§4) replaces `maths._placeholder`'s measures, `assemble.formula_run`, spacing.py and repair.py. It is memoised, so the second `tex.latex` and `spacing.fit` per formula disappear.
- **Apply `sy` in one place.** Today it happens three times: `mathjax.py:110-115`, `edmaths.js:39-42`, `look.svg_ink` 149-166. One `sized()` function plus one SVG rule in `typesetOne`.
- **Dead or vestigial:**
  - `maths_model.override` (103-108);
  - `mathjax._js` (96-98) and the size-1 bit-for-bit argument (9-12);
  - `MATHJAX_TUNE` subprocess mode (68-72);
  - the repair store;
  - stale entries in the MathJax and repair stores for courses with `"formulas": false` (128 entries for AH Computing Science and 2 Higher Computing Science repairs, including `\text{fatima}@…` with sy 1.3).

---

## 9. TypeScript notes (what would silently change)
- **Rounding:**
  - Python `round()` is half-even. It appears in `key_of` (`maths_model.py:63`; the stored keys use it), `spacing` (70), `mathjax._sized` (112-114), the `checks` `sy` (423), and row keys `round(y, 1)` (`tex.py:534`, used throughout maths.py).
  - JS `Math.round` and `toFixed` round half up (`toFixed` on the exact binary value).
  - Use one helper. Accept tiny `rel`/`bin` or key differences. IoU matching covers the answer keys.
- **`statistics.median`** averages the two middle values (`tex.py` 414, 763, 791, 841, 889); write a helper.
- **Unicode predicates.**
  - Python's `isalnum` includes ½ and ²; `isdigit` includes ² and ①, since Numeric_Type=Digit. Use `/[\p{L}\p{N}]/u` and an explicit set for digit-like No characters.
  - `bold_form` (120-127) uses `unicodedata.name` and `lookup`; JS has no name database, so map arithmetically onto U+1D400 and onward, with the Greek offsets.
  - `len(c)==1` (133; `maths.tall_glyph`) and astral string ranges (112, 704) need code-point handling (`[...c].length`, `codePointAt`).
  - NFKC → `String.prototype.normalize`.
- **Collections and edge cases:**
  - Maps keyed by number: use `Map`, because a JS object reorders integer-like keys.
  - `min(key=)` returns the first minimum on ties (45, 681).
  - `max` of an empty list raises in Python but gives −Infinity silently in JS (352, 356 and others).
  - `next(…)` raising StopIteration (433).
  - Python list membership `i not in f["drawings"]` (176) becomes a Set.
- **Writing `maths_model.json`:** Python uses `indent=1, sort_keys=True, ensure_ascii=False` (`maths_model.py:58`). JS needs a sorted-key stringify to keep diffs small; with indent, Python's separators equal `JSON.stringify(x, null, 1)`.
- **Libraries:**
  - MathJax 4.1.3 and the Termes font run in-process (`mathjax/node-main.mjs`). Use the sync `tex2svg` after preloading the font ranges. The LiteDOM adaptor stays.
  - SQLite → `node:sqlite`.
  - PyMuPDF in my set:
    - `maths_model._image`: `get_pixmap(matrix, clip, alpha=False)` becomes mupdf.js `Pixmap(ColorSpace.DeviceRGB, bbox)` + `DrawDevice` + `page.run`, then `asPNG()`.
    - `look.svg_ink`, used by verify and the retry: `pymupdf.open(stream=svg, filetype="svg")` becomes `Document.openDocument(bytes, "image/svg+xml")`.
    - New: a glyph's `trm` for `sy` comes from a custom Device's `fillText` → `text.walk({showGlyph(font, trm, gid, ucs)})`, giving sy = hypot(c,d)/hypot(a,b). PyMuPDF exposes it only indirectly, through the rawdict and trace sizes.
  - fontTools (`mathjax_glyphs`) → keep Python, or use fontkit.
  - numpy is gone. Its floats leak into the repair store today.

---

## 10. Proposed TypeScript shape

```
converter/maths/tree.ts      ~60   Node = row|glyph|frac|sqrt|bar|bigop|arrow|vec|fence|matrix|case; Atom {base, sup, sub, pre}
converter/maths/structure.ts ~420  the tree from the reader's constructs (parts recorded once): widest bar first,
                                   matrices (rows by baseline, columns by gaps), lines → atoms with one level model
converter/maths/tex.ts       ~260  print(tree, glyphs) -> {tex, expect: {c, place, glyph, dy, share}[]}; SYMBOL_TEX,
                                   functions table, bold forms, canon; places from one ROLE table
converter/mathjax.ts         ~170  init once (MathJax + mjtune install + font preload); typeset(tex, own): Typeset
                                   (em, size-free: ok, error, w, h, d, glyphs SoA with place, rules, svg); memo +
                                   node:sqlite store; sized(t, size, sy); derived constants (DRAWN, LARGE_OP)
converter/maths/settings.ts  ~160  measure(formula, glyphs) -> {size, ss, num, arrow, sy (trm), digits, letters};
                                   fitSpacing(expect, printed, typesetAtStyle) -> {rel, bin};
                                   formulaRun(formula) memoised: choose → measure → fit → final typeset
converter/maths/answers.ts   ~110  load maths_model.json + maths_hand.json, index by (doc, page); choose/notFormula with
                                   exact key else one-to-one IoU ≥ 0.5; verify = the maths check's own test
tools/maths-ask.ts (later)   ~140  paid batch from review/maths_failing.json (or keep it in Python)
site/js/core/mjtune.js       ~170  install(MathJax, glyphs) -> {setStyle, settings, typesetOne}; strokedRules; long
                                   arrows generated; both digit faces scaled alike  (+ mjtune.d.ts ~25)
site/js/core/maths.js         26   unchanged; mathsKey imported by the converter
tools/fit-mathjax.ts          ~90  in-process style fit over formulaRun's formulas (all settings)
tools/mathjax_glyphs.py      ~105  unchanged minus long arrows (or a fontkit port)
```

Size: about 1,560 lines including the optional asker, against 2,183 now for the same work (tex 1,095 + mathjax 136 + mathcheck 135 + spacing 70 + repair 33 + maths_model 330 + mjtune 133 + maths.js 26 + fit_mathjax 138 + mathjax_glyphs 117). maths.py, in another group, also loses about 250 lines of duplicate finders.

---

## 11. Open questions for you
1. **`sy` from the PDF's text matrix instead of the look's search?** This draws the 1,708 squashed or stretched formulas as printed and stops distorting 179 that are not scaled. Those 179 then fail the look again unless question 2 is answered yes. Is a 5% threshold right?
2. **Per-document vertical style for the Word Equation Editor schemes?** Numerator and denominator shifts and script drops would be measured and stored in `style`/`ms_style`, and the editor would apply them to new formulas. Or accept those formulas failing the look.
3. **Fix the serif-digit size?** This changes the digits of about 4,600 formula jobs that use serif digits. The 2,478 with `num` 1 shrink by 9%; the others keep their size once `num` is measured for both faces. It is a bug fix, but a big diff.
4. **Make `ss`, `sy`, `digits` and `letters` editable** in the formula popover (stepper and switch, about 20 lines), or stop storing any of them per item?
5. **A shared glyph sheet for formula SVGs?** It would save about 57 of 79.5 MB in `site/data`. It is a change to the dataset format, which the pre-launch "no compatibility" rule allows.
6. **The paid fallback's asking code:** port it to TypeScript now, or keep it in Python behind a `maths_failing.json` hand-off? No paid runs are planned.
