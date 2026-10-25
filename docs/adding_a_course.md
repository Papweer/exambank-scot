# Adding a course

Everything one course owns lives in `courses/<course>/` (`<level>-<subject>`: `higher-chemistry`, `n5-physics`);
what serves every course lives in `shared/`. Only questions that can be practised one at a time come in
(`docs/subjects.md`, "What the site leaves out"). Every step's output is looked at by hand: each step below ends
with what to check before the next. When a course teaches something new, add it here as a pitfall.

## The order of work

1. The papers, course reports and specification (step 1), `course.json` (2), the index (3).
2. While the index is done, the classification vocabulary can be drafted (step 5, 1-4).
3. Conversion (step 4): the longest part, a loop of general fixes checked on every course.
4. The classification's test batch, then the full batch (step 5); read the prose reports by hand while they run.
5. Export and the site (step 6), then the docs (Finishing).

Rules throughout:
- A fix is a general rule about the documents, never code for one question (`CLAUDE.md`); what no rule can do goes by
  hand (`index_overrides.json`, `corrections.json`, `text_overrides.json`) or stays flagged for review, and is listed
  in `docs/known_issues.md`.
- The only paid run is the classification, once per question, through the Batch API (step 5).

## 1. The papers

Question papers and marking instructions go in `courses/<course>/papers/<folder>/<year>_paper.pdf` and `<year>_ms.pdf`,
a folder per series (`modern` for the current layout, `old_higher`, `revised_higher`…). Sheets (a relationships
sheet, a data booklet) go there too; course reports in `courses/<course>/reports/` (`modern_<year>.pdf`).

Sources (suggestions; any source with clean copies will do): sqa.org.uk's past paper finder (the last five years),
scotpapers.com (CfE papers of most subjects, in public GitHub repositories), jabchem.org.uk (the sciences and maths
back to 2000), the Wayback Machine for the SQA's older files. Course reports: the course page at sqa.org.uk keeps the
latest three; older ones on the Wayback Machine or in scotpapers' `reports/` folder.

Check: every year the course was sat has a paper and a scheme (none was sat in 2020; 2021 has resource papers only),
each with a text layer; the reports cover the years claimed.

Pitfalls:
- Take the cleanest copy: a copy can be garbled where another is clean, and the SQA's own file can be the broken one.
  scotpapers.com stamps a footer on every page (the pipeline drops it, but prefer the SQA's copy).
- Two papers a year (Paper 1 and Paper 2) are joined into one `<year>_paper.pdf` and one `<year>_ms.pdf`, Paper 1
  first; a merged file can lack a page (compare the index's question counts of paper and scheme).
- A year published twice (2020's papers as 2021's resource papers) comes in once, under the later year.
- A page turned for display (/Rotate) is written upright by `tools/derotate.py`; a paper kept only as its A3
  enlargement is scaled back by `tools/to_a4.py`. Every size the pipeline uses is in A4 points.
- Supplementary sheets go in `<year>_supp.pdf`, split off the paper where they are bound into it; separate answer
  booklets are kept as `<year>_booklet.pdf` (`tools/answer_space.py` reads each part's space from them).
- A missing year is noted in `docs/subjects.md`, not waited for.

## 2. `course.json`

```json
{
 "id": "higher-physics", "name": "Higher Physics", "level": "Higher", "subject": "Physics", "family": "sciences",
 "series": [
  {"id": "current", "folder": "modern", "from": 2019, "layout": "current", "parts": 2, "mcq": 25,
   "label": "Higher {year} Paper {part} Q{q}", "name": "Higher (2019 on)", "short": "H 2019–"},
  {"id": "old", "folder": "old_higher", "layout": "old", "parts": 1, "mcq": 20, "label": "Higher (old) {year} Q{q}",
   "name": "Old Higher (2007–15)", "short": "Old H", "tag": "Old", "long": "Old Higher"}
 ],
 "share_codes": ["modern", "old_higher"],
 "options": "ABCDE",
 "sheets": [{"id": "relationships", "title": "Relationships sheet", "file": "relationships_sheet.pdf"}],
 "exam": {"mcq": {"marks": 20, "minutes": 36}, "written": {"marks": 110, "minutes": 114}},
 "reports_by_part": ["modern_2019", "modern_2022"]
}
```

- `series`, newest first (the newest copy of a repeated question is kept): its `folder`, years (`from`, `to`),
  `layout` ("current": the MARKS column; "old": marks in a margin with each question's total), `parts` (2 when part 2
  numbers from 1 again), `mcq` (how many multiple-choice questions; 0 for none), `label`, and the site's names
  (`name`, `short`, `tag`, `long`, `part_name`).
- `share_codes`: the folders in the order share links pack them; `options`: the multiple-choice letters; `sheets`;
  `exam`: a full exam as the current format sets it (check the specification, not the last paper); `sample` for a
  course with multiple choice; `reports_by_part`: the reports that comment part by part.
- As a course needs them:
  - `"halves": true` (schemes giving half marks);
  - a series' `sections` and `exam` keyed by them (sections a candidate chooses between);
  - `"formulas": false` (no formulas: text over a rule is a diagram's box);
  - `"answer_space": "ruled"` (answer lines and boxes printed);
  - `"code_faces"` (code in a face other than Courier);
  - `"unknown_faces": "drawn"` (mock pages and logos in faces the site lacks, drawn into their figures);
  - `"originals": true` (maths too dense to convert reliably: printed originals everywhere but the editor);
  - `calculator`, `"answers": "booklet"` and `"answer_space_like"` (two written papers, answer booklets);
  - a sheet's `"edition"` and `"older"` (a data booklet sat in editions).
- A new subject family also needs its kinds (`shared/classification/kinds/<family>.md`), its command words and its
  site profile (`site/js/profiles.js`).

## 3. The index

```
node pipeline/run/cli.ts trace --course C         # the PDFs into the raw cache
node pipeline/run/cli.ts index --course C         # index/<paper>.json per paper; classification/<paper>.json facts the first time
node pipeline/tools/explain.ts --course C index PAPER   # a paper's questions, parts, marks, rows and problems
```

The index finds each question's number, regions, parts and labels, the scheme's rows, the marks (read from the paper
and the scheme, and checked against the printed totals), supplementary sheets and credits. What reading cannot
settle goes in `index_overrides.json`, each entry with its `why`: a label at a place, a part's marks, a question number
at a place (`pipeline/index/overrides.ts`).

Check: per paper, every question numbered without gaps, every written part with a scheme row, the totals as printed,
no problems listed; a few papers opened beside their index.

Pitfalls:
- The index's layout rules (where Paper 2 starts, the MARKS column, two-column multiple choice, label ranges) were
  tuned on the courses already in: expect to adjust them on another subject's first papers, as general rules.
- A rule changed for the new course runs on every course: `cli.ts index --all-courses --check` must show no change
  but improvements. Part labels key the paid classification: a part tree change needs `--accept-parts`; a few
  changed parts are re-classified by hand, a number that would need a batch run waits for the maintainer.
- A label in a garbled font nothing names is lost (it shows as a part whose marks do not add up): name its glyphs
  (step 4), or inject the label in `index_overrides.json`.

## 4. Conversion

```
node pipeline/run/cli.ts convert --course C                 # every question, once, to see what fails
node pipeline/run/cli.ts convert --course C --failed [stage]  # after each fix: only what failed
node pipeline/run/cli.ts compare --course C                 # drawn by the site's core and compared with the print
node pipeline/tools/explain.ts --course C ID [glyphs | rows | claims | reset | why SELECTOR]
node pipeline/tools/regress.ts save pre-C --all-courses --pages --measures   # a reading change's baseline; diff pre-C after
```

The loop: group what fails by stage and cause; take the commonest, look at one example with `explain.ts`, write the
rule, rerun the failures; when a block of fixes is done, run every course and read each difference in the other
courses (each must be an improvement): every course's `pipeline/reports.sqlite` copied before the first change is
the baseline, its stage reports and comparison against the run's after, question by question (`docs/converter.md`,
"Checking a change"). Heavy runs on the second machine, one course per call.

- Glyphs nothing names fail coverage ("unnamed"): `pipeline/tools/names.ts --course C` proposes names by shape; names
  by hand go in `shared/glyph_keys.json`.
- Formulas the rules cannot read stay flagged for review (no model, no hand readings).
- One-off hand changes the SQA made in one place (a visible problem only) go in `corrections.json`, pinned to their
  glyphs.

Check: coverage and structure pass on every question; maths, layout and re-setting on all but a few, each named in
`docs/known_issues.md` with its cause; every other course no worse than at the baseline; the comparison run and its
flags read on the review page.

Pitfalls:
- A check can pass a misreading: read a sample of the new course's LaTeX and every formula a change adds or alters,
  not only the checks' totals.
- A rule right for the new course can move another course's output, and a rule over every drawing of a page meets
  pages of thousands of strokes (graph paper): look items up through an index, rule out by size first, and time the
  partial runs.
- A word list grown for one course can swallow another's content: words that only mean something together go in as a
  pair.
- New papers bring new kerning pairs and widths: rebuild sqa-font (`tools/sqa_font.py`; look at every changed width
  and lost pair), then `tools/mathjax_glyphs.py` and the tests.
- A new subject brings what the pipeline takes for granted (below): read its first full run with that list in mind.
- A multiple-choice question whose options are not found fails the structure check: letters set where the reader
  does not look for them (inside a table among chemical symbols, labelling a graph's curves) need a general rule.

## 5. The classification

1. **Topics** in `taxonomy.md` from the course specification: its units (`### CODE — Name`) and topics, codes for an
   older course's content, a `SKILLS` unit.
2. **Relationships** (the sciences): a code for each line of the sheet, its LaTeX in `relationships.json`.
3. **Course reports:** `tools/reports.py` reads those in `reports_by_part` (check `--show` line by line); prose
   reports are read by hand into `reports/prose.json`, what parts were meant to be into `reports/intended.json`.
4. **Routine and Challenging** sections of `taxonomy.md`, from the reports. A maths course aims its non-routine share
   at Dynamic Maths', by parts (`reports/dynamicmaths.json`).
5. **A test run** (paid, Batch API): two or three papers (a recent, a prose-report year, an old series),
   `classify.py run --dry` first; `classify.py report` and the review page's Labels; definitions adjusted by general
   rules. The test papers keep their answers.
6. **The full run** on the rest, `classify.py merge`, `tools/itemstats.py` and `classify.py challenging --apply
   --stats` (the schemes' item statistics first, then the reports; decide the listed doubtful parts with `--set` or
   `--keep`), `tools/check.py`.

The Python tools take the course from `COURSE=<course>` in the environment. Batches can wait an hour or more: wait with
`run --wait` or `collect --wait`, which keep the cache warm; cancelling a queued batch is free.

Check: the test's agreement with the part-by-part reports and the item statistics; each paper's non-routine share
against the other courses'; after the full run, `classify.py challenging` empty but for parts kept by hand, `check.py`
clean. Wrong labels are fixed by hand in the classification files (`fixed`), never by another run.

## 6. Export and the site

```
node pipeline/run/cli.ts export-site --course C   # site/data/<course>/, the course listed in site/data/courses.json
.venv/bin/python site/build.py                    # the site, into site/build/ (each course's size printed)
```

- The export reads the development export, the index and the classification (`docs/converter.md`, stage 10); the
  classification's tools read the development export too.
- The site's profiles (`site/js/profiles.js`): the family's over `BASE`, the course's own facts over that.

Check: `npm test` (the site walked, the fonts check) and `npm run test:editor`; the course's Browse, a question page,
Practice (a custom set, a full exam) and the paper builder's booklet and scheme looked at in the browser; for a course
with supplementary sheets, one in Practice, on its question page and in a built paper, and a word printed only on a
sheet found by search; every question and scheme opened once (a walk of the course's pages, on the second machine).

Pitfalls:
- A course whose exam has a new shape (no multiple choice, sections to choose between, two written papers) meets the
  site's assumptions about sections, full exams and booklets: walk every page with it.
- New command words change the other courses' labels too: list the sentences they match on every course first.
- A question set again in a later year is one question on the site (the newest copy, the others in its `also_in`).
- Photographs and renders weigh most: the converter draws a picture down to the site's density, but a course of many
  (Graphic Communication's) still has the heaviest paper files: compare its build sizes with a like course's.
- A part printed in another's frame (its content crossing their border) is drawn with that frame: look at one kept
  alone in Practice and in a built paper.

## Finishing

- Docs: `docs/subjects.md` (the course's line, its open items), `docs/classification.md` (the run, cost, agreement
  with the reports, what was set by hand), `docs/known_issues.md` (every question left failing, with its cause), and
  this guide when the course taught something new.
- Commits, one per block (index rules with the course's data, converter rules, the classification, the site, the
  docs), and a report: the checks' numbers, the classification's agreement and cost, what is open.

## What the pipeline takes for granted about a paper

Where a subject unlike those in the bank would break it first:
- **Fonts:** a maths face that is not the document's body face is maths; text set in Times beside a sans body can be
  read as formulas. MathType's anonymous subsets are told apart only by their glyphs.
- **Labels:** parts (a)-(h), sub-parts (i)-(viii), sub-items (A)-(D), questions numbered "1." at the column's left
  (`shared/vocabulary.json`).
- **Page layout:** question numbers in the left sixth of the page, the MARKS column in the right third, Paper 2 found
  by its cover; the old layout's marks in a margin column.
- **Marking instructions:** a table per question, a row per part, drawn as printed (`docs/schemes.md`). Schemes
  written as prose (the social subjects') need a new row model.
- **Multiple choice:** one letter per option from `options`, in one or two columns or beside a table's rows.
