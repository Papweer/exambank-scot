# Adding a course

Everything one course owns lives in `courses/<course>/` (`<level>-<subject>`: `higher-chemistry`, `n5-physics`). The
tools work on one course at a time, named by `COURSE` in the environment (default `higher-physics`):

```
COURSE=higher-chemistry .venv/bin/python tools/words.py
```

What serves every course lives in `shared/` (the classification's fields and the families' kinds, the MathJax tuning,
sqa-font's extra sources, the 2025 National 5 booklets the generated papers copy).

Only questions that can be practised one at a time come in: listening papers, questions answered from a passage,
essays, whole-passage translations and papers done on a computer stay out, and so does a course left with a third of
its exam or less (`docs/subjects.md`, "What the site leaves out", with each subject's papers).

## 1. The papers

Put the question papers and marking instructions in `courses/<course>/papers/<folder>/<year>_paper.pdf` and
`<year>_ms.pdf`, a folder per series (a version of the course: `modern` for the papers in the SQA's current layout,
`old_higher`, `revised_higher`…). Scans without a text layer are skipped. The sciences' sheets go there too (the
relationships sheet from the subject's page at sqa.org.uk).

Where they are (found 2026-10-17; more in `docs/subjects.md`, "Where the papers are"):

- **sqa.org.uk** (Qualifications Scotland's past paper finder): the last five years (now 2022–26), each paper's files
  apart and as published, with audio, transcripts and inserts. Older files of the SQA's are often on the Wayback
  Machine (`https://web.archive.org/web/<timestamp>id_/<url>`; clean originals for about 2008–2019, with gaps).
- **[scotpapers.com](https://scotpapers.com/)**, recommended by the maintainer for most subjects: the CfE papers of 32
  subjects (N5 from 2014, Higher from 2015, AH from 2016; Higher Mathematics back to 1995), with audio, transcripts,
  maps and inserts. Every file is in a public GitHub repository (`qwkdev/papers-nat5`, `papers-higher`, `papers-ah`:
  a shallow clone fetches them all). Every page carries the site's footer ("Looking for more resources? Visit
  scotpapers.com …", in the bottom margin), which the converter must leave out: take the SQA's own copy where there
  is one.
- **[jabchem.org.uk](https://jabchem.org.uk/)**: Chemistry, Biology, Human Biology, Mathematics and Physics back to
  2000 (Intermediate 1 and 2, Standard Grade, old and Revised Higher, old AH; Higher Chemistry back to 1973), listed in
  its `search-index.json` (repository `CallumSergeant/jabchem`). Papers before about 2007 are mostly scans without
  text.
- For one subject's older papers: mrmackenzie.co.uk (Higher Physics 1992–1999), chemistry-teaching-resources.com
  (Higher Chemistry and CSYS 1973–1999), maths.scot (Higher Mathematics from 1995).

## 2. `course.json`

```json
{
 "id": "higher-physics", "name": "Higher Physics", "level": "Higher", "subject": "Physics", "family": "sciences",
 "series": [
  {"id": "current", "folder": "modern", "from": 2019, "layout": "current", "parts": 2, "mcq": 25,
   "label": "Higher {year} Paper {part} Q{q}", "name": "Higher (2019 on)", "short": "H 2019–"},
  {"id": "cfe", "folder": "modern", "to": 2018, "layout": "current", "parts": 2, "mcq": 20,
   "label": "Higher (CfE) {year} Section {part} Q{q}", "name": "Higher CfE (2015–18)", "short": "CfE H 2015–18",
   "tag": "CfE", "part_name": "Section"},
  {"id": "old", "folder": "old_higher", "layout": "old", "parts": 1, "mcq": 20, "label": "Higher (old) {year} Q{q}",
   "name": "Old Higher (2007–15)", "short": "Old H", "tag": "Old", "long": "Old Higher"}
 ],
 "share_codes": ["modern", "old_higher", "revised_higher"],
 "options": "ABCDE",
 "units_short": {"ODU": "Dynamic Universe", "PW": "Particles & Waves"},
 "sheets": [{"id": "datasheet", "title": "Data sheet", "pages": [2]},
            {"id": "relationships", "title": "Relationships sheet", "file": "relationships_sheet.pdf"}],
 "exam": {"mcq": {"marks": 20, "minutes": 36}, "written": {"marks": 110, "minutes": 114}},
 "sample": {"q": "The energy unit measured by the electricity meter in your home is the",
            "options": ["ampere", "kilowatt-hour", "watt", "coulomb", "volt."], "answer": "B", "changed": "D"},
 "reports_by_part": ["modern_2019", "modern_2022"]
}
```

- `level`: National 5, Higher or Advanced Higher (as the site's course picker names them); `family`: the subject
  family whose kinds of task and command words it uses (`sciences`).
- `series`, newest first (the order also decides which copy of a repeated question is kept): `folder` (its papers'
  folder), the years it covers (`from`, `to`), `layout` ("current": the SQA's question and answer booklet with its
  MARKS column; "old": the older papers, marks in the margin with each question's total "(9)"), `parts` (2: Paper 1
  or Section 1 is multiple choice and the numbering starts again in part 2; 1: one paper, its first `mcq` questions
  multiple choice: none in Advanced Higher Physics, `"mcq": 0`), `mcq` (how many multiple-choice questions), `label`
  (a source as people say it), and how the site names it:
  `name`, `short`, `tag` and `long` (a word before the year in a question's label: "Old 2010 Q4"; none: "2026 P1
  Q20"), `part_name` ("Paper" when absent).
- `share_codes`: the folders in the order share links pack them (keep it once links are out).
- `options`: the multiple-choice letters (Higher Physics A-E; check the subject's papers: several print A-D).
- `units_short`: a unit's short name for tight places (else the taxonomy's).
- `sheets`, in the order a paper prints them: pages of the newest question paper (`pages`), or every page with text
  of a file in `papers/` (`file`).
- `exam`: a full exam's sections and times as the 2027 papers set them (the pace a paper's time allowed is worked out
  from; a single paper's time split between its sections at the earlier papers' pace); its sections are the course's
  kinds of question (`{"written": …}` alone: the site offers no multiple choice and prints no "SECTION 1"); `sample`:
  Section 1's sample question as the SQA's answer booklet prints it (its instructions show answering, changing and
  changing back), for a course with multiple choice.
- `reports_by_part`: the course reports that name parts one by one (`tools/reports.py`).

## 3. The indexes

```
COURSE=<course> .venv/bin/python tools/words.py      # word boxes per page (cache/)
COURSE=<course> .venv/bin/python tools/questions.py  # each question's regions (index/<paper>.json)
COURSE=<course> .venv/bin/python tools/marking.py    # each scheme's answers and rows
COURSE=<course> .venv/bin/python tools/parts.py      # each written question's parts and marking rows
```

Each prints a line per paper: check the question numbers run without gaps and the parts have marking rows. Where a
number or a label cannot be read, add it by hand (`question_overrides.json`, `parts_overrides.json`: the formats are in
`questions.py` and `parts.py`; `ms_inject` there names a label a scheme misprints, old AH 2013's "A" and "B" for 9(a)
and (b)). Without multiple choice, a scheme's rows start at its "Marking Instructions for each Question" heading (or
2007-2009's "Sample answer and mark allocation"): its general principles come first, with numbered lists of their
own. The index steps' layout rules (where Paper 2 starts, the MARKS column, two-column
multiple choice) were tuned on Higher Physics: expect to adjust them on the first papers of another subject.

## 4. The classification files' facts

`classification/<paper>.json` holds each question's facts before any label: part, number, type, marks and its marked
parts with their marks (`docs/classification.md`, "Storage"). The converter takes marks from them.

```
COURSE=<course> .venv/bin/python tools/facts.py           # writes classification/<paper>.json for papers without one
COURSE=<course> .venv/bin/python tools/facts.py --check   # compares with the files there
```

A written question's marked parts are those with a row of their own in the scheme, less those for which neither the
paper nor the scheme prints a number (marked with another). Each part's marks are read twice, from the paper's MARKS
column and from the scheme's "Max mark" column, and each part's total against what the paper prints ("SECTION 2 — 90
marks", or a booklet's "Total marks — 130"). The older papers centre their marks in a margin column that moves from
page to page, and print each question's total under its parts ("(9)"): each question is checked against it, and a
part their schemes give no number (2007-2009's have no Max Mark column) takes the paper's. A paper with a part the two
disagree on, or a total that does not add up, is listed and not written. Usually a part label the indexes missed (a
garbled font) is behind it: add it in `parts_overrides.json` and run `parts.py` again; otherwise set the part's marks
in `facts_overrides.json` (old AH 2013 Q7 (a), its mark printed a line above it). `--check` reproduces Higher
Physics' hand-set facts for all its 2015–2026 papers and for its older ones but three (old Higher 2015, revised
Higher 2012 and 2015: their schemes' marks are read from the wrong column or not at all; their files were set by
hand), and N5's and AH's.

## 5. Conversion

```
COURSE=<course> .venv/bin/python tools/convert.py --stage names            # name the glyphs the PDFs cannot
COURSE=<course> .venv/bin/python tools/convert.py --testset --stage all    # the test set first
COURSE=<course> .venv/bin/python tools/convert.py --all --stage all        # then everything (background, timeout)
COURSE=<course> .venv/bin/python tools/convert.py --all --stage compare    # house-font paper sides against the originals
```

- `testset.json`: choose questions so every hard case of the papers appears in every series (options as text, graphs
  and tables, "which row" tables, display equations, nuclear notation, labelled figures, photographs, rotated text,
  sub-parts, questions over several pages, the old papers' quirks, the schemes' layouts).
- Glyphs nothing names fail coverage: name them by outline key in `shared/glyph_names.json` (every course's).
- Formulas the rules read wrongly: the maths fallback (`convert.py --stage maths-model`, paid: only with the
  go-ahead) and `maths_hand.json`.
- Fixes are general rules about the documents (`docs/converter.md`), checked against every course: before the first,
  `tools/regress.py save NAME --sample --every-course`; after each fix, `convert.py --failed --stage S` (only what
  failed, for the stage it failed); before a full run, `tools/regress.py sweep NAME` (every course's sample, about a
  minute, its differences and any question much slower than before); one full run when a block of fixes is done.
- The maths fallback, like every paid run, goes through the Batch API.

## 6. The classification

1. **Topics** in `taxonomy.md` from the course specification (sqa.org.uk): its units (`### CODE — Name`) and topics,
   each with a short description; codes for an older course's content no longer on it; a `SKILLS` unit for skills.
2. **Relationships** (the sciences): a code for each line of the relationships or data sheet, with its LaTeX in
   `relationships.json`, checked against the sheet.
3. **Course reports** into `reports/` (sqa.org.uk for the latest years, the Wayback Machine for older ones);
   `tools/reports.py` reads those named in `reports_by_part` (check its reading with `--show`); the older prose
   reports' lists (done well, found demanding) are read by hand into `reports/prose.json`; what they say parts were
   intended to be goes in `reports/intended.json`.
4. **Routine and Challenging** sections of `taxonomy.md`, from every report's comments and advice to centres.
5. **A test run** (paid, through the Batch API like every run): two or three papers, a recent and an old one, and
   the questions the reports comment on; `classify.py report` and the review page's Labels; definitions adjusted
   (general rules, never a fix for one question). The test papers keep their answers (no run is repeated).
6. **The full run** (paid) on the rest, `classify.py merge`, `classify.py challenging` (`--apply`, then `--set` or
   `--keep` for each doubtful part), `tools/check.py`.

A new subject family adds `shared/classification/kinds/<family>.md` (its kinds of task), its command words
(`tools/export_site.py` `COMMANDS`) and the site's names for them (`profiles.js`: `commands`, `kinds`).

## 7. Review, export and the site

- Look through the review page (`COURSE=<course> .venv/bin/python tools/serve.py`: it renders that course's
  originals; then `/tools/devsite/review.html?course=<course>`): every
  question's paper side, marking scheme and labels; fix what is wrong by rules, and labels in the classification files.
- `COURSE=<course> .venv/bin/python tools/export_site.py` writes `site/data/<course>/` and lists the course in
  `site/data/courses.json`; `site/build.py` builds it into the site, where the course picker loads it.
- The site's `BASE` profile fits the SQA sciences (command words, kinds' names, the 2025 National 5 booklet layout).
  A course of another family cannot give its own yet: `tools/export_site.py`'s `profile()` passes the site only the
  series, share codes, multiple-choice letters, units' short names, exam and sample (`docs/subjects.md`, "Labels").

## What is still Higher Physics' or the sciences'

- The command words (`export_site.py` `COMMANDS`, `profiles.js` `commands`), the kinds' names (`KIND_NAMES`) and the
  site's word "Relationships" for the formulas filter: the sciences'.
- The `SKILLS` unit as the skills topics (a convention every course's taxonomy should follow).
- The MathJax tuning (`shared/mathjax/`), fitted on Higher Physics' MathType formulas; another subject's formulas may
  want it checked (`tools/fit_mathjax.py`).
- The booklets: the 2025 National 5 sciences' layout (`profiles.js`, `booklet`).
