<!-- Appendix to docs/typescript_rewrite.md. -->
> **Analysis for the TypeScript rewrite, 2026-10-22** (convert.py, regress.py, explain.py, catalogue.py, common.py, facts.py, export_site.py, supplements.py, credits.py, check.py, serve.py, site/build.py, the tests). The Python code as it stood that day (commit af809e735 and the working tree then), read line by line; line numbers drift as the code changes, and the scratch scripts it names were not kept. The plan that draws on it: `docs/typescript_rewrite.md`.

# H1 — the pipeline around the converter: analysis for the TypeScript rewrite

**What I read.** I read every line of tools/convert.py, regress.py, explain.py, catalogue.py, common.py, facts.py, export_site.py, supplements.py, credits.py, check.py, serve.py, site/build.py, site/hide.py and every file in tools/tests/. I also read README.md, docs/converter.md, data_format.md, adding_a_course.md and site.md. For the run model I read converter/review.py, export.py, store.py and mathjax.py, the run functions of compare.py (88-101 and 453-554), page.pages and page.kept (page.py:700-863), names.build and names.table, spec.distinct_ids, tools/mathcheck.mjs and tools/shoot.mjs.

**How I measured.** Nothing in the repo was edited. I read review/*.json and the times files directly. My scratchpad scripts import only common, facts, catalogue and supplements; none of them imports tools/converter.

## 0. The findings that matter most

1. **Bug: `--limit` is ignored by every run that spans several papers.**
   - The workers are handed the module constant: `convert.py:376` and `:430` pass `QUESTION_LIMIT`.
   - `args.limit` only reaches `Progress.limit` (`convert.py:466`), which applies to in-process runs of a single paper.
   - So `regress.py sweep --limit` (`regress.py:154`) has no effect.
2. **heavy.json measures document loading, not heavy questions.**
   - 130 of the 160 heavy entries across the 16 courses are a paper's first question. In N5 Physics all ten are `p1_q1`.
   - Cause 1: `_one` charges shared work to the first stage that needs it (`convert.py:322-323`), so the first question of each paper pays for loading its documents.
   - Cause 2: `_peak` only ever grows (`convert.py:330`).
   - In the smaller courses the first questions carry 35-65% of all recorded time (N5 D&M 48.2 of 73.9 s; AH Computing Science 26.2 of 59.4 s).
3. **facts.py's three mark-reading branches are one rule.**
   - I replaced `facts.py:197-206` with the single rule `on_paper and (in_scheme and sum(on_paper) in (in_scheme[0], sum(in_scheme)) or not in_scheme and not modern) → sum(on_paper)`.
   - Result: identical facts and identical problem lists on all 16 courses.
4. **facts.py's stem rule hides a missed part label, and the site carries the error.**
   - The rule is at `facts.py:156-160`.
   - AH Chemistry old 2014 P2 Q8 and revised 2014 P2 Q9 print "(a )" with a space, so the parts index never read (a).
   - The stem's single mark then made each question one part, "q" worth 5 marks.
   - Both questions are on the site with parts (b) and (b)(i)–(iii), every part's marks `null`. All checks pass.
5. **credits.py's output is read by nothing** (yet: the other session was adding it to the export that day, the user said).
   - `index/*_credits.json` holds 473 credits (commit af809e735).
   - No tool reads it, and `export_site.py` writes no `credits` field.
   - No file under site/data has one, although `site/js/ui.js:26` draws `q.credits`.
6. **The identical-question merge sits on knife edges.**
   - There are 371 merges; 13 of them are decided by the `difflib` ratio.
   - Many pairs are within 0.03 of a Jaccard threshold, and eleven ratios in AH Chemistry alone are within 0.02 of 0.95.
   - A TypeScript port must reproduce `difflib` and the regex semantics exactly, or the merges must become data.
7. **The comparison and the reports produce a lot of disk churn.**
   - review/ holds about 34,400 report files of 30-400 bytes each.
   - They are written with `json.dump`, which CPython always runs through its pure-Python encoder; that is 5.5× slower than `json.dumps` on the same object (measured).
   - review/cmp/ holds about 2.9 GB of screenshots. The `cmp/orig/*.png` files are written (`compare.py:502-517`) and nothing reads them.
8. **site/build.py re-rasterises 751 heavy SVGs (288 MB) on every build**, with no cache (`build.py:110-118`).
9. **`COURSE` is fixed per process at import time** (`common.py:22-35`).
   - This forces one subprocess per course and scraping of their printed output (`regress.py:142-167, 184-191`).
   - It also forces path logic to be duplicated (`review.py:16-21`).
10. **The index tools and the font tools import the converter.**
    - `parts.py:537-539` imports answers, furniture and page.
    - `questions.py:18` imports faces.
    - `trace_font.py:49` imports the symbols tables.
    - `fit_mathjax.py:16-20` imports spec, sections, tex, mathjax, page, maths, faces and profile.
    - This fixes the migration order (§2.6).
11. **In TypeScript the converter can import `site/js/core/layout.js` itself.**
    - The Python twin `converter/layout.py` goes away (235 lines).
    - So do `make_layout_fixtures.py`, the 351 KB fixture file's purpose, and `tests/layout.test.mjs`'s role.
    - `mjtune.js` and `maths.js` (`mathsKey`) are already shared.

---

## 1. Module by module

### tools/convert.py (495 lines)

**1. Role**

- **Command line and selection.** It takes ids, `--sample` (every tenth distinct id plus heavy.json), `--testset`, `--all` and `--failed` (90-106).
- **Six per-question stages** are defined as classes with `check`, `lines` and `summary` (172-290):
  - layout and maths read the sections;
  - coverage reads the spec;
  - reset and structure read the assembled, re-set question;
  - questions is the export: it collects each question, then flushes once per worker with one MathJax batch.
- **Commands run alone:** names, compare, maths-model.
- **`Build` (109-140) is the shared per-question work.** It runs spec → sections → `assemble.question(resetting=False)` → `checks.texts` snapshot → `re_set` in place.
  - Assembly mutates the sections, so they cannot be read after assembly (126-127).
  - That is why STAGES has a fixed order (293).
- **The run (359-413):**
  1. Builds the names table first (364).
  2. Groups the questions by paper, largest paper first (297-303).
  3. Runs a single paper in-process; otherwise uses a forkserver pool of at most 12 processes with `maxtasksperchild=1` and BLAS threads set to 1 (306-312).
  4. Each worker (`_chunk`, 335-356) runs `_one` per question under `SIGALRM` and saves its own reports and times (`review.save_report`, `review.py:319-324`).
  5. The parent prints lines for every question in every stage (403-406), then summaries and failures by cause (`cause()`, a regex scrub of the messages, 143-160).
  6. It writes heavy.json after a full run (393-395) and the review list (400 → `review.question_list`).
- **`run_compare` (416-448):** checks staleness by export digest, has Chromium render through shoot.mjs with a dev-server thread (`compare.py:88-101`), runs a pool by paper with its own `SIGALRM` (`compare.py:536-554`), then writes the review list and totals.
- **Writes:** review/<id>.<stage>.json, <id>.times.json, heavy.json, progress.txt, review/site/q/*, review/site/questions.json, <id>.compare.json, review/cmp/**.
- **Callers:** the maintainer; regress.py (imports STAGES and pick_ids at `regress.py:25` and runs it as a subprocess at 154); explain.py (imports `Build` at 93).

**2. Speed**

- **Latest recorded question times**, from the times files of all 4,914 questions: 3,086 s in total.
  - layout 1,230 s, maths 1,092 s, reset 402 s, structure 253 s, coverage 96 s, questions 13 s.
  - The layout figure includes spec, sections and the first question's documents.
- **A fresh process per paper** repeats work in every process:
  - it re-imports everything and re-checks the names table's stamp;
  - it starts a new `node mathcheck.mjs --serve` whenever a formula is untypeset (`mathjax.py:165-174`);
  - it re-parses every tools module's syntax tree for `module_stamp` (`store.py:43-77`).
  - This costs little on warm runs (N5 Physics: 430 questions in 21 s wall for 163 s of question time). Its purpose is to free memory, because Python's page objects are large.
- **A serial tail in the parent after the pool finishes:** `question_list` re-reads every exported question and every compare report, re-hashes every figure file, and re-runs the layout model to place the review marks (`review.py:293-316, 98, 221-254`).
- **`export.digest` runs 3-4 times per question in a compare run.** It loads the question's JSON and hashes every figure file each time:
  - `compare.stale` (compare.py:465);
  - `compare.question` (501);
  - `question_list` → `compared` (review.py:98);
  - the totals loop → `compared` (convert.py:442).
- **Screenshots go through PNG files.** Chromium writes 3 PNGs and a JSON per piece (shoot.mjs:41-48), and Python decodes them again (19% of compare time in the baseline). The `cmp/orig` PNGs are never read.
- **Report writes use `json.dump` (review.py:323, export.py:209, common.py:187).** Writing to a file uses `iterencode` without the one-shot path, so it always runs the pure-Python encoder. I measured 0.45 s against 0.083 s for `json.dumps` plus `write` on the same object. This accounts for the 1.3 s of 29.5 s in the baseline profile; a two-line change in Python would remove most of it while Python is still running baselines.
- **Output volume:** five lines per question even when all pass, about 4,600 lines for Higher Chemistry.

**3. Question-tuned rules**

- `QUESTION_LIMIT = 60` (34; commit 5b45e21cf; noted against 2023 P2 Q9 at about 15 s). Verdict: **KEEP**; it is a general guard.

**4. Simplification**

- The `--limit` bug (376, 430 against 466).
- `failed_ids` has two gaps:
  - For compare it judges a report by its words alone and ignores the look items (84).
  - It also reads reports of questions that no longer exist. Twelve removed ids still have reports and export files (Higher Chemistry 9; AH Maths, AH Physics and Higher Physics 1 each), and nothing prunes them.
- **Three `SIGALRM` mechanisms** for the same job (55-57, 340-341, `compare.py:532-554`), plus the BaseException → RuntimeError conversion (350-352).
- **Two export-flush paths:** in-process `finish` against worker `flush` + parent `listed` (277-290, 353-355, 398-401).
- **About 120 lines are presentation.** The stage classes are mostly printing. `cause()` scrubs prose with regexes because the checks emit sentences, not cause codes.
- **`compare.comparable` does nothing:** it is the identity (`compare.py:453-456`, used at 420).

**5. TS notes**

- `signal.alarm` has no equivalent in `worker_threads`. Use a watchdog in the main thread plus `worker.terminate()`, which does stop a synchronous loop.
- Forkserver with `maxtasksperchild` becomes persistent workers.
- `round(…, 2)` rounds half-to-even (§2.8).

**6. TS shape** — see §2.2 and §2.9.
- About 860 lines across run/{cli,pool,worker,context,stages,reports,progress}.ts.
- They replace convert.py (495), store.py (112), the save and list parts of review.py (~90), mathjax.py's process handling (~60), mathcheck.mjs's `--serve` loop, shoot.mjs (55) and compare's render, `_shoot` and `compare_paper` (~60).
- About the same size, but one runtime, with a watchdog, a database and streamed comparisons.

### tools/regress.py (256 lines)

**1. Role**

- `save` writes a snapshot per question to cache/regress/NAME/<id>.json: 5 stage reports, the export question file, sha1 of each figure file, and times (56-62, 196-202).
- `diff` prints:
  - each check a question now passes or fails;
  - text paragraph by paragraph (difflib over lines; changes in spaces alone counted apart, 90-124);
  - the first 6 differing JSON paths, and figure changes;
  - questions over 2× slower and more than 5 s slower;
  - a tally per check (203-252).
- `sweep` runs, for each course, a subprocess `convert --sample --stage all` and then a subprocess `regress diff`, scraping their printed summaries (149-167).

**2. Speed** — dominated by input and output. Courses are run one after another, as subprocesses.

**3. Question-tuned rules** — none. `SLOWER` and `SHOWN` (31-32) are general.

**4. Simplification and defects**

- **Compare results are not in snapshots.** `STAGES` comes from convert's stages (29), and compare is not one of them, so the sweep never flags a comparison regression.
- **Type-strict comparison.** `type(a) is not type(b)` (67) treats int 1 and float 1.0 as different. Across Python and TS every whole-number float would differ.
- **Figures are compared by bytes** (44-53), so any change in SVG serialisation shows as a difference, with no visual comparison.
- **Times compare sums of stage times** (213), which carry the document-load attribution from finding 2.
- **The sweep is fragile.** It scrapes "questions pass" and "keep the re-setting" from printed text (155-156, 164) and starts processes with 3600 s timeouts (154, 188).
- **Heavy imports.** It imports convert and the converter package just for paths and two functions (25-27).

**5–6** — see §2.4.

### tools/explain.py (129 lines)

**1. Role**

- The default view: the question's pieces and regions, each section's text with ⟦LaTeX⟧ inline, and the slots (43-61).
- `--formulas` and `--glyphs`: each formula's source (rules, model or hand), LaTeX, size, own settings, check verdict and key; each glyph with font family, size and its share of the formula's size, baseline offset, bold/italic and box; drawn items (64-89).
- `--rows`: each scheme frame's marks, size, tables' columns and rows, and line count (92-106).

**2. Speed**

- `--formulas` runs the whole maths check, look included, just to get verdicts (65), even when `--match` selects one formula.

**4. Simplification**

- The `--rows` docstring (14) promises columns' role and printed title, from the row model that commit e37203d00 replaced. The code prints only tables.
- `rows()` imports convert's `Build` (93).

**What it lacks, and why probes were still written** (two thirds of AH Mathematics' 1,195 commands: adding_a_course.md:42-49):

- **The why:** which rule took, joined or rejected an item.
- **The intermediate states:** rows, chunks and script levels; constructs; claims by tables, figures and furniture; figure clusters; option assignment; re-setting decisions.
- **Selection by place or by object id.**
- **JSON output.**
- **Diffs against a snapshot.**

The TS design is in §2.5.

### tools/catalogue.py (89 lines)

**1. Role**

- `load` reads the classification files, each question's text from the index (`question_entry`), and the labels taken from its parts (`labels()`, 16-33).
- `merge_identical` walks questions newest series first (73). A question is kept unless it matches a kept one of the same type:
  - token Jaccard ≥ 0.9 for multiple choice or ≥ 0.85 for written;
  - or Jaccard ≥ 0.7 with equal marks (written) and a `difflib` ratio ≥ 0.95 on the text with spaces removed (76-80).
- **Callers:**
  - `spec.distinct_ids`, cached in a store (`spec.py:31-46`);
  - assemble, which reads marks through it;
  - export_site;
  - check.py.

**2. Speed**

- The merge is O(n²) over kept questions: 268k comparisons and 2.2 s for Higher Chemistry (measured; 1.6 s Higher Physics, 1.95 s AH Chemistry). That cost is why it has a disk cache.
- An inverted index of tokens with prefix filtering would make it milliseconds and remove the cache.

**3. Question-tuned rules**

- The thresholds came with the first commit (f9d05b717). Verdict: **KEEP**; they are general.
- **Measured margins:**
  - 371 merges, 358 by Jaccard and 13 by `difflib`.
  - Jaccard values within 0.03 of a threshold in most science courses (Higher Chemistry 22, Higher Physics 20, AH Chemistry 15).
  - `difflib` ratios within 0.02 of 0.95 (AH Chemistry: 0.946, 0.949, 0.955, …).

**4. Simplification**

- The threshold parameters are never passed (67).
- **Recommendation:** make the merge decisions data. A reviewed file such as `classification/identical.json` would be written by the Python catalogue and read by both languages, so question ids, which are public in share links, cannot shift silently.

**5. TS notes**

- `difflib.SequenceMatcher(autojunk=False).ratio()` has no JS equivalent and needs an exact port (~120 lines) if the merge is recomputed in TS.
- **Whitespace differs.** Python `\s` matches `\x1c`–`\x1f` and U+0085 but not U+FEFF; JS `\s` is the reverse. This changes the text with spaces removed, and with it the ratio.
- **Digits differ.** Python `\d` is Unicode, JS `\d` is ASCII.
- **Ties differ.** `max(content, key=…)` (30) takes the first inserted maximum.

### tools/common.py (239 lines)

**1. Role**

- **Globals at import:** `COURSE` from the environment and course.json (21-35).
- **Series lookup and naming:** `parse_source`, `pdf_path`, `ms_of`, `paper_key`, `question_id`, `source_label` (43-115).
- **Course facts:** `is_modern`, `two_parts`, `mcq_count`, `is_mcq`, `calculator`.
- **Lists:** `list_papers` (by the presence of a words cache file: 118-121), `testset_ids`, `newest_paper` (lists the folder on every call, 129-134).
- **Cached loaders** (138-170) and `question_entry` (a linear scan).
- **JSON helpers** (180-187).
- **Index-tool geometry:** `words_in`, `margin_note`, `line_top`, `page_text`, `reading_order`, `FOOTER_RE`, `footer_y`, `MAX_PAGES` (36, 191-239).

**3. Question-tuned rules**

- `MAX_PAGES = 16` (36): raised from 8 for N5 D&M Q1 (42b5c72b0). The loops already stop at the next question or the paper's end (`questions.py:351-353, 246-249`; `marking.py:124, 139-142`). Verdict: **DROP the silent cap** in favour of a warning, since the cap silently truncated a real question.
- `footer_y` (229-239). Verdict: **KEEP**; both rules are general:
  - on a two-column page, "[Turn over" ends only its own column (old Higher Chemistry 2008 Q20; c69603f71);
  - a footer word must start its text (old Higher Chemistry 2011 Q1; bcd7b6568).
- `line_top` leaves out the margin note (Higher 2012 Q29; 7fd62fd93). Verdict: **KEEP**.
- `reading_order` uses 4 pt buckets via `round(y/4)` (221-223), which split a line at a bucket edge. parts.py has its own, different reading order: chained 4 pt from the line's first label (`parts.py:62-70`). Verdict: **GENERALISE** into one line-grouping rule. Note that the index `text` it builds drives the catalogue merges (§catalogue).

**4. Simplification**

- **One process, one course.** The course global ties every tool to one course per process.
- **A hidden dependency:** papers are known through the words cache.
- **Misplaced helpers:** the geometry helpers belong to the index tools.

**5. TS notes**

- `round(y/4)` rounds half-to-even, so y = 10.0 gives 2 in Python but `Math.round` gives 3.

### tools/facts.py (313 lines)

**1. Role**

- **Each part's marks are read twice:**
  - from the paper's MARKS column: right-aligned edges in the current layout, or centred in a column that moves page to page in the old one (53-106);
  - from the scheme's "Max mark" column (109-131).
- **Checks:** every question's printed total, the paper's printed totals (covers, section headings, the series' value: 238-258), and the old AH Mathematics scheme totals (261-277).
- **Writes** `classification/<paper>.json` for papers without one (280-309), listing any problems instead.
- parts.py imports `marks_edges` and `paper_numbers` (`parts.py:20`), so facts is both a step and a library.

**2. Speed** — trivial. `_alone` is O(words) per number.

**3. Question-tuned rules** — see the table in §2.7.

- **The mark chain (197-206) is one rule (verified).** Branch hits across the 16 courses:
  - "old-steps" fires 38 times (AH Maths 35, AH Chemistry 2, Higher Physics 1);
  - "per-line" fires 11 times (GC and N5 D&M).
- **The stem rule (156-160)** fires on 5 questions:
  - old AH Maths 2009 Q13 (stem prints [3, 3]) and 2010 Q16 ([1, 2, 4]);
  - AH Physics old 2013 Q7 ([1], where (a) prints none; its override exists only to stop this rule);
  - AH Chemistry old 2014 P2 Q8 and revised 2014 P2 Q9 ([1], the first part found is (b): a missed "(a )" label).
- **It contradicts the converter's slot rule** (docs/converter.md:270-271: a mark at the stem's foot is the next part's).
- **General rule:** a stem printing two or more marks makes the question whole; a single mark at the stem's foot goes to the first part when that part prints none; a stem mark whose first part found is not its first label is reported as a missed label.
- **Effect:** the AH Physics override is no longer needed, the AH Chemistry error is exposed, and AH Maths is unchanged.
- **The parent-line mark rule (183-187)** is the same rule as in the converter's slots (docs/converter.md:273-275). It should be one implementation.

**4. Simplification**

- `column = (edges, centres)` is threaded through `paper_numbers` as a tuple; a small object with `contains(word, page)` would read better.
- The override guard couples to the stem rule (156).
- `either()` holds three phrase variants added course by course (224-235); they belong in vocabulary data.

**5. TS notes**

- `Counter.most_common(1)` ties go to the first inserted (61, 73).
- `round` of x.5 differs (61, 73).
- Spaces: `str.strip(SPACES)` (44) includes U+200B, which JS `trim()` does not strip.

### tools/export_site.py (397 lines)

**1. Role**

- **Reads** the catalogue (with merges) and the development export.
- **Builds the site question:**
  - drops the private keys (`public`, 40-46);
  - adds the source label (184);
  - adds each part's metadata: space taken from the private `_space` / `_space_style` keys or from the answer booklet (196-197, 169-177), command words (157-163 with `FAMILY_COMMANDS`, 89-140), `depends_on`, and givens as runs (49-64).
- **Writes:**
  - index.json and search.json;
  - taxonomy.json, with relationships typeset through `converter.mathjax` (243-249);
  - profile.json;
  - the sheets as PNGs at 130 dpi (252-288);
  - supplementary sheets as PNG or JPEG at 150 dpi (291-341);
  - courses.json, which lists the course only once it is labelled (383-391).
- **Runs twice:** before classification and after it. classify.py reads its output (`classify.py:32, 56, 340-343`), and answer_space.py reads another course's (`answer_space.py:12-13`).

**2. Speed**

- Every run deletes the course's folder, rewrites it and copies every figure file again (359-369).
- Every run re-renders the sheet and supplementary-sheet pages, with no cache.

**3. Question-tuned rules**

- Command-word exclusions, such as old Higher Physics' "Write your answers…" and AH Physics' "balance" (5bc7d272e). Verdict: **KEEP**, as vocabulary data.
- scotpapers' stamp words in `supp_image` (298-299). Verdict: **GENERALISE** with `credits.FURNITURE` and `common.FOOTER_RE`.
- `PAGE_SPACE = 690` (170) duplicates `answer_space.py:26` (TOP 70, FOOT 760). Verdict: **DROP the duplicate**.

**4. Simplification**

- `public()` duplicates `export._public` (export.py:28-34) with different semantics.
- The private-key lifting would disappear if the converter wrote `parts[].space` and `space_style` and the source label itself.
- `sheet_png` and `supp_image` are near duplicates.
- `COMMANDS` is compiled from `CONFIG` at import (135-140).
- The command vocabulary belongs in data, e.g. `shared/classification/commands/<family>.json`.

**5. TS notes**

- `m.lastgroup` (162) has no JS equivalent; the code must look for which named group matched.
- `(?P<…>)` group syntax becomes `(?<…>)`.
- `save_json(indent=None)` writes `", "` and `": "` (common.py:187). A JS writer would change every site/data file's bytes unless it mimics this.

### tools/supplements.py (221 lines)

**1. Role**

- Writes index/<folder>_<year>_supp.json, one entry per sheet:
  - its number and title;
  - its pages, each with turn and heading box;
  - whether it is a two-page spread;
  - which questions and parts it is for: from headings (`refs`, 73-111) and from the questions' own text (`mentioned`, 142-158).
- **Readers:** export_site, classify.supp_text, and credits (imports `refs`).

**2. Speed** — three text extractions per page (dict 35-43, rawdict 46-58, plain plus images plus drawings 61-70), plus `get_drawings` per page pair in `spread`. One rawdict pass would do.

**3. Question-tuned rules** — the spread rule (114-139: `CROSSING`, `OVER`, `EDGE`, 0.15/0.5).

- I tested whether one criterion could replace the other, and the generalisation fails: each finds spreads the other misses.
  - Only crossing items: AH GC 2023 sheet 4, 2025 sheet 3, N5 GC 2023 sheet 1.
  - Only edge ink: AH GC 2023 sheets 2 and 6, Higher GC 2021 sheet 5, 2024 sheet 1, 2026 sheets 1 and 2.
- Verdict: **KEEP both**. The rest also KEEP: AH 2016's sheets without headings, Higher 2023's heading repeated on both pages, the cover code.

**5. TS notes**

- `get_text("dict")` and `get_text("rawdict")` → mupdf.js structured text as JSON.
- `get_image_info()` and `get_drawings()` → a custom Device (`fillImage` with its transform; `fillPath`/`strokePath` walking the path).
- `get_pixmap(dpi=36, clip, csGRAY)` → a `DrawDevice` onto a grey pixmap of the clip's size.

### tools/credits.py (243 lines)

**1. Role**

- Reads the "Acknowledgement(s) of copyright" pages of the paper and its supplementary sheets: rows of text pieces split at gaps (`GAP` = 20 pt, 47-79), then reference + credit entries (82-116).
- Joins wrapped lines (119-136) and resolves unsectioned question numbers by shared words (139-149).
- Applies credit_overrides.json (184-186) and prints CHECK lines: parts the question lacks, or a picture credit on a question that prints no picture (152-163).
- Writes index/*_credits.json.

**2. Speed**

- `pictured()` calls `page.get_drawings()` per segment per credit with no cache (159-162). On Higher 2023 P2's page (107k drawings) that is seconds each.

**3. Question-tuned rules** — every rule comes from its single commit, af809e735:
- the setter's note running to its address (H D&M 2026);
- a section heading over the credits (H D&M 2019);
- control characters (AH GC 2022);
- the stock-library line end ("Dziurek/shutterstock.com");
- the stray backtick strip (N5 D&M 2018; 136).

Verdict: **KEEP**, as text-format heuristics. The backtick strip could join `CONTROL` as "a leading mark that cannot start a credit".

**4. Simplification**

- No consumer yet (finding 5: being added to the export).
- The converter already identifies these pages as furniture (`acknowledgements`, docs/converter.md:238-240). In TS, credits could come from the same document pass.

### tools/check.py (71 lines)

- **Role:** consistency checks of the classification against the taxonomy, the indexes and the merges.
- **Stays Python.** It recomputes the merges (58).
- The module-level `problems` list (10) is harmless.

### tools/serve.py (121 lines)

- **Role:** the development server, localhost only.
  - Serves site/, tools/devsite/ and courses/, guarded by realpath (18, 62-64).
  - Records verdicts under a lock into review.json, rejecting anything but a JSON content type (22-51).
  - Renders originals through `converter.review.question_png` (80-103), and lists the courses (67-78).
- **Also used by compare.** `compare._shoot` starts it in a thread so Chromium can load pieces.html (`compare.py:88-92`).
- **In TS:**
  - a Node http server keeps the same three directories, the lock and the JSON check;
  - originals render with mupdf.js;
  - Playwright can serve pieces with `page.route` from memory, with no HTTP server.

### site/build.py (375 lines) and site/hide.py (67 lines)

**Role of build.py**

- Writes index.html and _headers.
- Writes app.js: SITE data, the core bundled by a regex bundler (73-84), and the scripts.
- Writes app.css and the fonts.
- Writes per-course course.json and per-paper files. Courses shown as printed (originals) also get an edit file (`printed`, 137-156).
- Writes sheets and supplementary sheets with ink-box crops (`ink_box`, numpy, 198-268), the icons through MuPDF from SVG (344-355), and the vendored packages.
- Leaves out what hide.py lists (hidden.json).

**Speed**

- Every SVG over 150 KB, except originals, is re-rasterised to JPEG on every build (`HEAVY`, 68, 110-118): 751 files, 288 MB.
- A cache keyed by the `version()` hash (95-97) would make rebuilds seconds.

**Simplification**

- **Two rules decide the same thing.** The "heavy figure" decision lives both in drawings.py (more than 5,000 drawings → PNG) and in build.py (more than 150 KB → JPEG). One decision at conversion time would do.

**Language**

- build.py and hide.py stay Python; they are independent of the converter.

### tools/tests/

What the tests cover:

- **conftest:** the `--slow` option.
- **test_text and test_foundations:** units on rows and scripts, chunks and tabs, the italic rule, LaTeX from synthetic glyphs and rules, outline characters, table grids, furniture pieces, ligatures, the minus rule, extenders, the layout model, sections, and compare's `_match`/`_placed`.
  - The `--slow` tests run coverage and layout over the test set.
- **test_scheme:** scheme rows and re-set helpers.
- **test_review:** the review page's mark places.
- **test_export:** text overrides.
- **test_model:** the maths fallback's bookkeeping, with stubs.
- **test_fonts:** the font files against metrics.json.
- **make_layout_fixtures** (9 question ids + code cases) feeds pytest and `tests/layout.test.mjs`.

**In TS**

- Most units test private Python functions (`_settle_case`, `_segments`, `_rule_pieces`, `_snap_rows`, `_spaces_for`, `_Places`, …), so a non-line-by-line port must rewrite them against the new APIs.
- The real safety net is regress over the whole corpus (§2.4).
- The layout fixtures lose their purpose once the converter imports layout.js.

### README.md, pipeline section

- Lines 4-8 still say "Seven courses are in"; 16 are converted.
- The pipeline (52-69) omits supplements.py, credits.py, answer_space.py, `--stage names` and `--stage compare`.
- The pipeline runs export_site twice, only because classify reads site/data (§2.1).

---

## 2. Overall

### 2.1 The steps today, and after the migration

| # | step | output | in git | after |
|---|---|---|---|---|
| 1 | words.py | cache/<src>.json (MuPDF words) | no | exists only for separate index tools and `furniture.py:138,173`, `spec.py:_inked`; in TS words come from the one document pass |
| 2-6 | questions, marking, parts, supplements, credits | index/*.json | yes | reviewed artefacts: keep as files; merge into one `index` command printing each step's check |
| 7 | facts.py | classification facts (once) | yes | part of `index` |
| 8 | convert --stage names | names.json | no | course prep inside `convert` |
| 9 | convert --stage all | reports, dev export, questions.json | no | `convert` |
| 10 | convert --stage compare | compare reports, cmp/ PNGs | no | a streamed stage of `convert`; no PNG files |
| 11-12 | reports.py, itemstats.py | course_reports.json, item_stats.json | yes | Python; could be one `reports` command |
| 13 | export_site (1st) | site/data, unlabelled | yes | **drops** if classify reads the dev export (needs source label, parts' marks and the supplementary-sheet list there) |
| 14-15 | classify run/merge/challenging, check | labels | yes | Python; check runs at the end of merge/challenging |
| 16 | export_site (2nd) | site/data | yes | `publish`: labels, commands and section only; incremental |
| 17 | site/build.py | site/build/ | no | Python, plus a raster cache |

**Intermediate files that exist only because of a step boundary:**

- the words cache;
- the first export;
- the private `_space`/`_space_style` keys, the label and the marks gap in the dev export;
- `cmp/render/*.png` and `*.json` (the Node → Python handoff) and `cmp/orig/*.png` (write-only);
- `*.times.json`, heavy.json and the 34,400 report files (→ database);
- `questions.json` (could be served live);
- `fit-all.json` and `fit.json` in review/ (fit_mathjax's cache).

### 2.2 The TypeScript run model

**Units of work and where they run**

- **Main thread:**
  - arguments → a `Course` object (no environment global);
  - selection; course preparation (names table: when stale, per-PDF trace tasks go to the pool; the newest paper's profile, which `reset.py:56` needs, computed once and passed down);
  - code stamps of the static import graph (regex over `import … from "./x.ts"`, as `store.module_stamp` does);
  - the report store, the pool, the watchdog, progress, summaries and the review list.
- **Workers:**
  - N = min(12, availableParallelism() − 2), so 12 on this 16-core, 15 GB machine;
  - persistent; each loads once the course data, names table, metrics.json, MathJax (`mjtune.js`) and the mupdf WASM, and keeps an LRU of at most 4 documents;
  - a task is one paper (question paper + scheme) with its question ids and stages;
  - per question: a `QuestionContext` with lazy, memoised and individually timed nodes (doc:paper, doc:ms, spec, items, slots, sections, assembled, reset, figures, typeset, look, export, compare);
  - checks are functions of those nodes;
  - the worker writes the dev export file itself (temp file + rename) and posts `{qid, reports, times, digest, todo}`.
- **Immutability:** assembly and re-setting return new objects, so the stage order constraint (126-127, 293) and the `checks.texts` snapshot disappear. Deep-freezing in development mode catches mutation.

**What is shared between workers**

- **Nothing mutable.**
- **Page data is not shared.** Partitioning by paper means only one worker ever holds a given document. Pages are cached on disk in a binary struct-of-arrays layout (one ArrayBuffer plus a JSON header), loaded with one read and no parsing.
- **Glyph names:** each worker loads names.json (47 KB in Higher Physics).
- **MathJax:** one instance per worker, since isolates cannot share one. Its results cache is a content-addressed SQLite table in WAL mode, which every worker reads; writes are race-free because they are keyed by content.
- **mupdf:** one instance per worker.

**Comparison**

- One Chromium is launched by the main thread (`launchServer`); each worker connects and owns one page.
- pieces.html is served by `page.route` from memory.
- Screenshots arrive as in-memory buffers. `sharp` is already in node_modules as a dependency of wrangler; a JS PNG decoder would also do.
- Originals are raw mupdf.js pixmaps.
- No PNG files and no HTTP server; an option can dump one question's images for debugging.

**Scheduling, limits and errors**

- **Scheduling:** longest expected cost first, by expected cost (last own times + document preparation, from the store) rather than by question count.
- **Limits:** one watchdog for all task kinds. Workers post `start` with the qid and node; on overrun the main thread calls `worker.terminate()`, which works even inside a synchronous loop, and records a `timeout` report naming the node.
- **Policy on timeout:** stop the run (as now) or respawn and continue (open question 4).
- **Errors:** an exception becomes the question's `error` report; the run continues and exits 1.

**Determinism and progress**

- **Determinism:** each question's outputs do not depend on order; caches are content-addressed; output lists are sorted; JSON is written canonically (§2.8).
- **Progress:** the same line and review/progress.txt, throttled to once a second, plus a `run` row in the database. Only failures are printed unless `--verbose`.

**Caches if the code were about 10× faster**

| cache | why it is costly today | keep? |
|---|---|---|
| page extraction | MuPDF time; keep, in the binary format | keep |
| names traces | minutes to rebuild | keep |
| figure files and text-free layers | MuPDF C work (40 s for one page's redaction) | keep |
| originals | MuPDF SVG | keep |
| MathJax results | cheap but helps the explain loop | keep |
| document measures (profile, text profile, furniture) | interpreter-bound | measure, likely drop |
| distinct ids | — | drop (persisted merges or an inverted index) |
| repairs | — | follows look's speed |

**Projection.** Warm question CPU is about 3,100 s today. At 5-10× faster, every course runs warm in about 30-60 s wall on 12 workers. At that point the sweep can be a full run and `--sample`/heavy.json can go (open question 3). That also closes the gap where "no sampled question held" a regression (adding_a_course.md:490-491).

### 2.3 Reports: one SQLite file per course

**Recommendation:** courses/<c>/review/reports.sqlite. I checked that `node:sqlite` works in Node 26.10 without flags (SQLite 3.53.4, with the JSON functions); Python's `sqlite3` reads it too.

```
run(id, started, impl, code, args, done, total)
report(qid, stage, ok, causes JSON, body JSON, digest, run, PRIMARY KEY(qid, stage))
time(qid, node, ms, run, PRIMARY KEY(qid, node)); doc_time(src, node, ms, run)
```

- **Writes:** only the main thread writes, one transaction per finished paper.
- **What becomes a query:**
  - `--failed`, failures by cause (checks emit cause codes, so `cause()` goes), heavy, staleness (the digest column) and the review list;
  - the review list can be computed per question in the worker and served live.
- **Costs:**
  - review.html's static `/courses/<c>/review/<id>.compare.json` (review.html:396) becomes `/api/report/…`;
  - `cat` gives way to `explain` or the `sqlite3` command line.
- **Fallback, if files are preferred:** one JSON file per question holding every stage, 7× fewer files.
- **The dev export stays as files.** It is the product that pages, export and review read.

### 2.4 regress in TypeScript, and across the migration

**Snapshot.** Each snapshot (in cache/regress.sqlite) holds, per question:
- the report rows, including compare and the review `todo` per side;
- the export question file;
- figure files' sha plus a visual digest: a mupdf.js raster at about 18 dpi hashed into a thumbnail.

**Diff** — today's change log, plus:
- numeric equality by value, with int/float equivalent and `--tol 0.01` (one rounding unit) as the default;
- LaTeX per formula and object counts;
- figures compared by their visual digest when the bytes differ;
- own time per node (document loading excluded);
- counts by category, and JSON output.

**Sweep** runs in-process over the courses with one pool: no subprocesses, no scraping.

**Across the migration**

1. A final Python full run and compare of every course.
2. `regress import py-final` reads Python's review/*.json, review/site/q and figure files into a snapshot.
3. TS writes to a separate root (courses/<c>/ts/{review,cache}) and never touches Python's caches; `store.py:93-96` empties a store whose stamp differs, so sharing would wipe them.
4. `regress diff py-final --root ts`.
5. An accepted-differences file (pattern + reason) hides the classes of change already reviewed, so each diff shows only what is new.

**Localising a difference.** Both sides dump canonical intermediate JSON for the test set: spec regions and labels, sections' text with ⟦LaTeX⟧, formulas' LaTeX and size, object boxes before and after re-setting. The Python dump is a small script that imports the converter, so the user must run it.

### 2.5 explain in TypeScript

**The API is the run's own context**, so there is no second code path:

```ts
const q = await inspect("ah-mathematics", "modern_2024_p2_q14");
q.formulas.filter(f => !f.ok)
q.page(3).glyphs.in(box)
q.owner(g)
q.trace(sel)
```

**Command line:**

- `explain ID` — overview;
- `formulas` (with `--match`);
- `glyphs --in p3:[x0,y0,x1,y1] | --of <formula|oN>` — each glyph with its owner;
- `claims` — every item of a region by owner (furniture, slot, table, formula, figure, text, space), unclaimed ones listed;
- `rows`, `reset` — printed against re-set widths, re-broken lines, scale;
- `why <selector>`;
- `diff <snapshot>`;
- `--json`;
- `--svg` — an overlay coloured by owner, with ids;
- `--watch`.

**Trace.** Rules call `trace(ruleId, subjects, numbers)`, a no-op unless tracing is on. "Why" lists the decisions that touched the selected items, with each measurement against its threshold. This answers the "why did it read this" question that the probes were written for.

**Expected loop time.** With warm document caches one question should take about 0.1-0.5 s (projection), turning the 13-second look-change-check cycle (adding_a_course.md:43-44) into about a second.

### 2.6 What stays in Python, migration order, and contracts that must stay stable

**Stays Python**
- classify, batches, reports, itemstats, check, taxonomy, answer_space (reads another course's site/data);
- sqa_font, trace_font, glyph_compare, mathjax_glyphs, fonts (fontTools/freetype);
- derotate, to_a4;
- site/build, hide, publish.

**Moves to TS**
- the converter, comparison, explain, regress, the dev server, export_site (publish);
- mathcheck.mjs and shoot.mjs, absorbed;
- fit_mathjax: it needs the converter's internals, and MathJax is JavaScript;
- maths_model: verifying answers needs look; the batches move to @anthropic-ai/sdk.

**Order constraint**
- parts.py and questions.py import the Python converter's page, furniture, answers and faces.
- To onboard Biology during the migration, either port the index tools together with the document layer, or freeze copies of those four modules.
- I recommend porting them early. Their committed index files are a ready regression target (`git diff`).
- trace_font's symbols tables move to a shared JSON read by both languages.

**JSON contracts to hold while both coexist**
- **Inputs to both:**
  - course.json, index/*.json, classification/*.json;
  - every *_overrides.json and text_overrides.json, testset.json;
  - shared/glyph_names.json, shared/mathjax/*.json, site/fonts/metrics.json;
  - maths_hand.json, maths_model.json, answer_space.json.
- **TS output read by Python and the pages:**
  - review/site/q/<id>.json, including its `READ` private keys (export.py:21);
  - review/site/questions.json (the review page's `todo` shape);
  - while Python export_site still runs, the stage report shapes. Add fields, don't rename.
- **Python output read by TS:** the classification labels; the identical-question decisions, if they become data.
- **Caches are not contracts.** Keep separate directories.

### 2.7 Question-tuned rules across H1

| file:line | what | question(s) / commit | verdict |
|---|---|---|---|
| facts.py:197-206 | 3 mark branches | old AH Maths steps; GC "line types" / f65f101ad, 42b5c72b0 | **GENERALISE** to one condition: verified identical on 16 courses |
| facts.py:156-160 | stem marks → whole question, unless overridden | old AH Maths 2010 Q16; guard for old AH Physics 2013 Q7 / f65f101ad | **GENERALISE**: ≥2 stem marks → whole; 1 → first part printing none; a first part that is not the first label → report a missed label. Removes the AH Physics override; exposes AH Chemistry 2014 Q8/Q9 |
| facts.py:183-187 | parent-line mark → first sub-part | Higher GC 2026 Q1 (h) / 42b5c72b0 | KEEP; share one implementation with slots.py |
| facts.py:88 | totals +10 pt below a region | old Higher Chemistry / bcd7b6568 | GENERALISE: let the region reach `footer_y` for totals |
| facts.py:100-101 | centre tolerance 4.5 pt | old AH 2013 / 2f2c58027 | KEEP |
| facts.py:64-76 | right 15% column, else the "Marks" heading | old Higher Chemistry / bcd7b6568 | KEEP |
| facts.py:213 | lone part printing only its mark | old Higher Chemistry 2014 Q6 / bcd7b6568 | KEEP |
| facts.py:224-235 | EITHER phrasings | Maths 2021, CS 2021+, AH D&M 2022-23 | KEEP, as data |
| facts.py:261-277 | scheme totals "(3,4)" | old AH Maths 2010-12 / f65f101ad | KEEP (measured per series) |
| common.py:36 | MAX_PAGES 16 (was 8) | N5 D&M Q1 / 42b5c72b0 | DROP the silent cap; warn |
| common.py:229-239 | footer_y two-column rule; footer word starts its text | old H Chem 2008 Q20, 2011 Q1 | KEEP |
| common.py:203-214 | line_top margin note | Higher 2012 Q29 | KEEP |
| common.py:221-223 | 4 pt buckets | — | GENERALISE with parts.py:62-70 |
| catalogue.py:67-80 | 0.9 / 0.85 / 0.7+0.95 | first commit | KEEP, but persist decisions |
| export_site.py:89-134 | command exclusions | old Higher Physics, AH Physics / 5bc7d272e | KEEP, as data |
| export_site.py:298-299 | scotpapers stamp words | cbfd7837d | GENERALISE (one stamp/footer vocabulary) |
| export_site.py:170 | PAGE_SPACE 690 | duplicates answer_space.py:26 | DROP the duplicate |
| supplements.py:114-139 | spread: two criteria | AH 2022 kayak, H 2024 leaflet | KEEP: tested, both needed |
| credits.py:36-43, 101, 130, 136 | note→address, section heading, control chars, stock line end, backtick | H D&M 2026/2019, AH GC 2022, N5 D&M 2018 | KEEP (backtick → generalise with CONTROL) |
| convert.py:34 | 60 s limit | 2023 P2 Q9 | KEEP |
| build.py:68 + drawings.py | two heavy-figure rules | — | GENERALISE into one decision at conversion time |

### 2.8 Python semantics that would change silently in TypeScript

**JSON writing**
- **Key order:** JS objects put integer-like keys first, in numeric order. `sort_keys` sorts by code point; JS sorts by UTF-16 code unit.
- **Numbers:** Python writes `1.0` and `1e-05`; JS writes `1` and `0.00001`. The exponent switch points differ (Python below 1e-4 and from 1e16; JS below 1e-6 and from 1e21).
- **Separators:** `json.dump` without indent writes `", "` and `": "`.
- **Consequences:** regress must compare numbers by value; this is exactly why mathjax.py has `_js()` (208-210); and git sees every site/data file change once.

**Rounding**
- `round()` is half-to-even: `round(0.125, 2)` gives 0.12, where `toFixed`/`Math.round` give 0.13.
- `round(y/4)` (common.py:223) and `round(x)` (facts.py:61, 73).
- TS needs a `pyRound` helper.

**Ties**
- `Counter.most_common` and `max(key=)` take the first inserted maximum.

**Regex and string semantics**
- **Unicode classes:** Python `\d`, `\w` and `\b` are Unicode; JS's are ASCII.
- **Whitespace:** `\s` differs (U+FEFF, `\x1c`–`\x1f`, U+0085).
- **Named groups:** `(?P<…>)` and `lastgroup` have no direct JS equivalent.
- **`$`** in Python also matches before a final newline.
- **String methods:** `str.isdigit()` is true for "²"; `len` counts code points where JS counts UTF-16 units.
- **difflib** needs a port.

**Arithmetic**
- `//` and `%` floor towards negative infinity in Python; JS truncates.

**Process and modules**
- **Timers:** `SIGALRM` becomes the watchdog.
- **Pools:** `multiprocessing` with pickling becomes `worker_threads` with structured clone.
- **Node's TS:** Node runs TS by stripping types, so:
  - no enums, namespaces or parameter properties;
  - `import type` for type-only imports;
  - `.ts` in import paths;
  - tsconfig `erasableSyntaxOnly` and `verbatimModuleSyntax`.

**PyMuPDF → mupdf.js, as used in H1**

| PyMuPDF | mupdf.js |
|---|---|
| `get_text("words"/"dict"/"rawdict"/plain)` | structured text (walk or JSON); words rebuilt by splitting at spaces |
| `get_image_info`, `get_images` | Device `fillImage` |
| `get_drawings` | Device `fillPath`/`strokePath` + `path.walk`; PyMuPDF's rect/fill-and-stroke merging must be rebuilt |
| `get_pixmap(dpi, clip, colorspace, alpha)` | `DrawDevice` onto a pixmap of the clip |
| `Pixmap.save(jpg_quality)` / `tobytes("png")` | `asJPEG` / `asPNG` |
| opening an SVG (build.py:117, 354) | `Document.openDocument(bytes, "image/svg+xml")` |
| `Rect` operations | small TS helpers |
| `new_shape().draw_rect` (review.py:60-63) | draw into the pixel buffer |

numpy in `build.ink_box` and `review.question_png` becomes typed-array loops.

### 2.9 Proposed TypeScript shape (H1)

| module | replaces (lines now) | about |
|---|---|---|
| course.ts — `Course`: config, series, naming, memoised loaders | common.py (239, minus the index geometry) | 150 |
| index/text.ts — `footerY`, `lineTop`, one reading order | common.py helpers + parts.reading_order | 80 |
| catalogue.ts — load, labels, identical merges read from data (or difflib port +120) | catalogue.py (89) | 70 |
| run/cli, pool, worker, context, stages, reports, progress | convert.py (495) + store/review/mathjax/shoot pieces | 860 |
| regress.ts — snapshot, diff, sweep, import-python | regress.py (256) | 300 |
| explain.ts + trace hooks | explain.py (129) | 300 |
| publish.ts + commands/<family>.json | export_site.py (397) | 260 + data |
| devserver.ts | serve.py (121) + review.question_png (55) | 160 |
| index/facts.ts, supplements.ts, credits.ts (with the index phase) | 313 + 221 + 243 | 230 + 200 + 220 |

Main types:
- `Course`;
- `QuestionContext` (lazy, timed nodes);
- `Stage {name, run(ctx): Report}`;
- `Report {ok, failures: [{code, side, piece?, at?, ids?, message}], counts}`;
- `QuestionResult`;
- `ReportStore`;
- `Pool`.

In total, about 3,000 Python lines in H1 become about 2,800 lines of TS plus data, with a watchdog, a database, traces and streamed comparison added.

### 2.10 Open questions for the user

1. **Reports:** one SQLite file per course (queryable; the review page reads compare reports through the server), or one JSON file per question holding every stage (`cat`-able)?
2. **Identical questions:** persist the merge decisions as a reviewed data file, so ids stay stable and no exact difflib port is needed? Or keep recomputing them each run?
3. **Sample:** if a warm full run of every course takes about a minute, drop `--sample` and heavy.json and make the sweep a full run?
4. **On a question's timeout or exception:** stop the whole run (as now), or record it as that question's failure and continue (exit 1)?
5. **Index tools:** port them in the first phase with the document layer (recommended, given Biology onboarding), or freeze Python copies of page, furniture, answers and faces for them?
6. **Classify input:** classify reads the development export (dropping the first export_site run); the converter then writes the source label, parts' marks and supplementary sheets into it. Agreed?
7. **Migration diff tolerance:** treat coordinate differences of 0.01 pt or less as identical in regress, while always showing text, LaTeX and check-verdict changes?

**Scratch scripts** (all read-only), in scratch/:
- facts_inst.py, facts_unified.py, facts_cmp.py, facts_noguard.py, facts_cmp2.py, facts_stem.py
- cat_probe.py
- supp_probe.py
