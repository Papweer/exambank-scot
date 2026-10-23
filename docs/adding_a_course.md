# Adding a course

New subjects wait for the TypeScript rewrite (`docs/typescript_rewrite.md`), and this guide's conversion steps (the
Python converter's) are rewritten for it at the cut-over; the papers, index and classification steps stay.

Everything one course owns lives in `courses/<course>/` (`<level>-<subject>`: `higher-chemistry`, `n5-physics`). The
tools work on one course at a time, named by `COURSE` in the environment (default `higher-physics`):

```
COURSE=higher-chemistry .venv/bin/python tools/words.py
```

What serves every course lives in `shared/` (the classification's fields and the families' kinds, the MathJax tuning,
the traced fonts and more papers for sqa-font's widths, the 2025 National 5 booklets the generated papers copy, the
glyph names).

Only questions that can be practised one at a time come in: listening papers, questions answered from a passage,
essays, whole-passage translations and papers done on a computer stay out, and so does a course left with a third of
its exam or less (`docs/subjects.md`, "What the site leaves out", with each subject's papers).

Each step below ends with what to check before the next and the pitfalls earlier courses met (National 5 Physics and
Advanced Higher Physics, 2026-10-18; Advanced Higher Mathematics, the first of another subject family,
2026-10-19; Higher Chemistry, the first of another science, 2026-10-20; N5 and AH Chemistry, the same day). Every
step's output is looked at by hand; the guide says where to look.

## How the work goes

The order, and what runs while you do something else:

1. Papers, course reports and the specification downloaded (step 1), `course.json` (2), indexes (3), facts (4).
2. As soon as the papers and reports are in: a sub-agent drafts the classification vocabulary (step 6, 1-4: topics,
   relationships, routine and challenging, `reports/intended.json`), about 35 minutes, while you do 3-5. Give it
   Higher's or N5's `taxonomy.md` as the model to follow and ask it to list its doubts.
3. Before the first converter change: `tools/regress.py save pre-<course> --all --every-course` (seconds), the
   baseline every later check compares with.
4. Conversion (step 5): the longest part, a loop of fixes checked on every course.
5. The classification's test batch, then the full batch (step 6): 10-15 minutes each, waiting on the API; read the
   prose reports by hand meanwhile.
6. Export, the site and its tests (step 7); the docs and the commits (Finishing).

Where AH Physics' 2 h 35 min went: 20 minutes on the indexes for a course without multiple choice, 50 on converter
rules, 25 on checking them against Higher and N5 (six full runs where the sample sweep would have done, and a rule
whose loop over every drawing timed out on Higher), 25 waiting on the two batches, 25 on the site and its tests.

Where AH Mathematics' 4 h 20 min of work went (its 16 hours apart, the rest paused): 1,195 commands, two thirds of them
one-off scripts reaching into the converter to see why a formula or a scheme row came out as it did, about 13 seconds
a cycle of looking, changing and checking; the runs themselves 1.6 hours. The time is in diagnosis, not in waiting:

- Look with `tools/explain.py <id>` before writing a probe: the question's pieces and regions, its text with its
  formulas inline, every formula's reading, size and verdict (`--formulas`), its glyphs with sizes, baselines and fonts
  (`--glyphs`, `--match` to pick one), the marking rows' columns (`--rows`). Where it lacks what you need, add it there
  rather than to a script you throw away.
- Fix by cause, not by question: the stage summaries count the failures by cause (`convert.py`); take the commonest,
  find one example with `explain.py`, write the rule, rerun that stage's failures (`--failed`).
- Never edit the converter while a run is going: each course's run in a loop imports the code as it is when it
  starts, and a half-made edit fails it or mixes its results. Nor rebuild sqa-font while the comparison renders.

Where Higher Chemistry's day went (2026-10-20, 24 papers, 1,055 questions): about an hour on the indexes (the old
papers' two-column bands, landscape and turned schemes, labels to a fourth level), two on the converter's rules and
checking them on the other four courses (three sweeps, one full run of every course, a cold-versus-cached difference
traced in a clean worktree), and the waits on the batches. The first full run of a new
course takes a few minutes cold; the sweep and every course's full run about fifteen.

N5 and AH Chemistry together (2026-10-20, 34 papers, 1,315 questions) took about two hours of work beside the
batches, then as long again on the known issues the maintainer asked to fix rather than list: the converter needed
six rules and 47 glyph names, the index tools eight; the two vocabularies were drafted by two sub-agents in parallel
while the indexes were done (about 25 minutes each). A course of a subject already in the bank is mostly indexes,
glyph names and its report reader. Each full run of all seven courses takes about an hour: batch the rules that touch
every course (a sliver rule, a spacing rule) into one.

Computing Science's three courses together (2026-10-21, overnight, 32 papers, 500 questions), the first of another
family: the papers, the indexes (five rules, every other course's indexes unchanged) and the three vocabularies (three
sub-agents in parallel, then a fourth making them agree) in about two hours; the converter's code rules, tabs and the
re-set of the Times-coded papers in another two, checked by a sweep and a full run of every course; the site's named
sections and choice in one; the batches, about 15 minutes each at night. Most of what was new was the subject's: code,
its fonts, diagrams in boxes, sections chosen between.

Rules that hold throughout:

- A fix is a general rule about the documents, never a patch for one question; what no rule can do goes by hand
  (`maths_hand.json`, the overrides files) and is listed in `docs/known_issues.md`.
- The only paid model run is classification (`classify.py`), and each question is classified once: the test run's
  papers keep their answers, the full run takes the rest, and nothing is ever run again; what a run got wrong is
  fixed by hand. Every request goes through the Batch API (`tools/batches.py`). No other paid run (the maths
  fallback included) until the maintainer says so: API credit is kept for classifying every course (2026-10-20).
- `courses/<course>/review.json` is written by the review page while you work: never stashed, reset or committed by
  you.
- When another session works in the same folder, commit only your own changes (`git apply --cached` for your hunks
  of a shared file); never push.

## 1. The papers

Put the question papers and marking instructions in `courses/<course>/papers/<folder>/<year>_paper.pdf` and
`<year>_ms.pdf`, a folder per series (a version of the course: `modern` for the papers in the SQA's current layout,
`old_higher`, `revised_higher`…). Scans without a text layer are skipped. The sciences' sheets go there too (the
relationships sheet from the subject's page at sqa.org.uk). The course reports go in `courses/<course>/reports/`
(`modern_<year>.pdf`), the specification wherever the vocabulary's author reads it (not in git).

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
- Course reports: sqa.org.uk for the latest years (2023–2025), the Wayback Machine for 2015–2022; the reports from
  2019 on comment part by part, the earlier ones list questions done well and found demanding.

Check: every year the course was sat has a paper and a scheme (none was sat in 2020; 2021 has resource papers only),
each opens with a text layer, and the reports cover the years the site claims.

Pitfalls:

- The Wayback Machine is sometimes down: write down what is missing (`docs/classification.md`, the course's "where it
  stands") and look again later rather than wait (AH's old reports, 2026-10-18).
- 2013-2015 sat old, Revised and CfE papers side by side, sharing questions: they all come in; the export keeps one
  copy of each identical question (the newest series').
- A copy can be garbled where the original is clean (jabchem's AH Mathematics formulae lists, its 2018 paper): open
  each source's copy and keep the clean one; and the SQA's own file can be the broken one (AH Mathematics 2016 and
  2019 in MuPDF). Two papers and two schemes a year (AH Mathematics from 2022) are joined into one `<year>_paper.pdf`
  and one `<year>_ms.pdf` as the merged files of other courses are laid out (Paper 1 then Paper 2, Paper 2's own
  formulae list and blank pages left out; each scheme's cover and rows, then the general marking principles once). A
  course answered in separate answer booklets keeps them too (`<year>_booklet.pdf`: `tools/answer_space.py` reads
  each part's space from them).
- A year published twice (AH Mathematics' 2020 papers, never sat, are 2021's resource papers word for word) comes in
  once, under the later year.
- jabchem.org.uk's merged papers and schemes are the files Higher Physics' modern papers are too (its macOS merges of
  the SQA's): take them for every year, the pipeline is tuned on them (Higher Chemistry 2007-2026).
- Without the Wayback Machine (some networks block it): the course page at sqa.org.uk keeps the latest three reports
  (Higher Chemistry's 2024-2026), scotpapers.com's repository a `reports/` folder of the years before (2022-2023).
- A page turned for display (/Rotate: old Higher Chemistry's 2007-2010 schemes, portrait pages showing landscape
  tables) reads sideways to every tool: `words.py` refuses it and `tools/derotate.py` writes the turn into the page's
  content, pixel for pixel the same.
- A merged file can lack a page (jabchem's N5 Chemistry 2022 scheme, its Q13): compare `marking.py`'s question count
  with `questions.py`'s for every paper, and take the missing page from the SQA's own file into the merged one.
- The SQA's own file can be damaged (the January 2026 Chemistry data booklet: its cover pages and page 4's maths
  font unreadable in MuPDF and Ghostscript): take another edition with the same content (the June 2021 one).
- The past paper finder's page lists its files in a script (`papersAr`, `misAr`: each file's name, year and kind):
  read them there (Computing Science 2022-2026's question papers and marking instructions, its "COURSEWORK" and
  assignment files left out). scotpapers.com's copies for the years before.
- A paper kept only as its A3 enlargement (scotpapers' AH Computing Science 2018: 841.89 x 1190.55 pt pages, its 11 pt
  text at 15.6) is scaled back to A4 by `tools/to_a4.py` before anything reads it: every tool's sizes and places are
  in points tuned on A4.
- A paper's supplementary sheets (Graphic Communication's colour layouts, renders and drawings, "shown opposite") go
  in `<year>_supp.pdf`, its pages as printed. The SQA publishes them as a file of their own from about 2018; before,
  they are bound into the question paper's back (N5 2015-2017, Higher 2015 and 2017): split them off, the paper keeping
  only its own pages (the index tools number its pages). `tools/supplements.py` indexes them (step 3).
- A course whose old papers are nowhere (AH Design and Manufacture 2016-2019: only their schemes; AH Graphic
  Communication 2017; N5 Design and Manufacture 2016, its Wayback captures cut short) starts where they start: note
  the gap in `docs/subjects.md`.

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

Pitfalls:

- An old series whose Section B numbers its questions from 1 again (old and Revised Higher Chemistry: Section A 1-40
  or 1-30, Section B 1-18) is `"parts": 2` as the current papers are, its label naming the section.
- A sheet sat in editions (Chemistry's data booklet): `"edition"`, and `"older": {"to": year}` for the papers sat with
  an earlier one, which Practice's sheets panel then notes over it (a built paper prints the current one).
- A series whose schemes give half marks (the old and Revised schemes' "(½)" by a line of working: old and Revised
  Higher and AH Physics, old Higher Chemistry): `"halves": true`, so Practice takes its questions' marks in halves.
- Sections the candidate chooses between (Computing Science from 2021: Section 1, then EITHER Section 2, Database
  design and development, OR Section 3, Web design and development), its questions numbered on through them: `"parts":
  1`, `"mcq": 0`, the series' `"sections": ["core", "database", "web"]` (what each printed "SECTION n" heading is, by
  its number: `questions.py` records each question's), and `exam` keyed by them, each with its `name` (the heading's),
  `short` (the filters'), `marks` and `minutes` (a full exam's: Section 1 and one of the two), `or` (the other choice)
  and `units` (the taxonomy units an older paper's questions take that section by, where they were printed among the
  rest). The site then names the sections, offers a full exam with either choice, and builds one question and answer
  booklet with "Attempt EITHER Section 2 OR Section 3" on its cover (the family's profile).
- A course whose papers set no formulas (Computing Science: text over a rule over text is a UML class's, an entity's
  or a structure diagram's box): `"formulas": false`. A course whose papers rule their answer space (lines to write
  on, empty boxes): `"answer_space": "ruled"`, so they become each part's space, resizable in the builder, rather than
  figures. Shorter unit names on the site than the taxonomy's: `"unit_names"` (Computing Science's "Software D&D").
  The faces its older papers print code in, where not Courier (Computing Science 2014-2017's Times): `"code_faces"`
  (`docs/converter.md`, "Code"). Papers whose mock pages and logos are set in faces the site has nothing like (Comic
  Sans, Myriad, a script): `"unknown_faces": "drawn"`, so that text is drawn into its figure as printed rather than set
  in sqa-font (not for a course whose unknown faces are maths or symbol fonts: the sciences').
- `reports_by_part` lists only the reports that comment part by part (2019, 2022-2025). The earlier ones' lists read
  wrongly by machine ("A small number of candidates confused …" is not "a few managed"): they are read by hand
  (step 6).
- A unit name longer than Higher's ("Rotational motion and astrophysics") needs its `units_short`, and a look at the
  question page's details panel (step 7).
- `exam` is the 2027 format: check its marks against the course specification's, not the last paper's.
- Two papers without multiple choice (Mathematics: Paper 1 without a calculator, Paper 2 with one): `calculator` per
  series (one value, or a list by paper: `[false, true]`), `exam` keyed `noncalc` and `calc` (the site's sections and
  their pace), `"mcq": 0`; a one-paper series' total in `marks` (the facts check the papers' totals against it);
  `"answers": "booklet"` where answers go in a separate answer booklet (the builder makes one per paper). (A
  scheme's columns and titles need nothing: every scheme is drawn as printed, docs/schemes.md.)
- `"originals": true` for a course whose questions no conversion gets right everywhere (maths that dense, schemes
  of long working: AH Mathematics; likely Higher and N5 Mathematics): the site then shows every question and scheme
  as printed and only the editor uses the conversion, warning that it may have mistakes (`docs/data_format.md`,
  "Originals"). The structure check then also checks each frame's original ("original of …": none should fail). The
  conversion is still made and checked as for any course: it is what the editor and search use.
- A course answered in an answer booklet the SQA does not publish (Higher and AH Design and Manufacture): `"answers":
  "booklet"` and `"answer_space_like"`, a course answered in its papers whose median space a mark the booklet's parts
  take (`tools/answer_space.py`; N5 Design and Manufacture's, 65.9 pt).
- Sections the papers number but do not name (Design and Manufacture's "SECTION 1 — 60 marks"): the series'
  `sections` and `exam` names are the site's own (its filters, a full exam's parts); the family's booklet prints the
  sections numbered only, as the papers do (`sectionNames: false` in `site/js/profiles.js`).
- A new subject family (Graphic Communication and Design and Manufacture: `technologies`) needs its kinds
  (`shared/classification/kinds/<family>.md`), its command words (`tools/export_site.py`'s `FAMILY_COMMANDS`) and its
  profile (`site/js/profiles.js`: names, cover lines, booklets) before the export.

## 3. The indexes

```
COURSE=<course> .venv/bin/python tools/words.py      # word boxes per page (cache/)
COURSE=<course> .venv/bin/python tools/questions.py  # each question's regions (index/<paper>.json)
COURSE=<course> .venv/bin/python tools/marking.py    # each scheme's answers and rows
COURSE=<course> .venv/bin/python tools/parts.py      # each written question's parts and marking rows
COURSE=<course> .venv/bin/python tools/supplements.py   # supplementary sheets, where a paper has them
COURSE=<course> .venv/bin/python tools/credits.py --print   # the acknowledgements, carried to their questions
```

Each prints a line per paper: check the question numbers run without gaps and the parts have marking rows. Where a
number or a label cannot be read, add it by hand (`question_overrides.json`, `parts_overrides.json`: the formats are in
`questions.py` and `parts.py`; `ms_inject` there names a label a scheme misprints, old AH 2013's "A" and "B" for 9(a)
and (b)). Part labels are (a)-(h), (i)-(viii), (A)-(F) and (I)-(IV), and tables' column titles and the margin note are listed,
in `tools/vocabulary.py`: a subject that labels or heads otherwise changes them there. Words a PDF itself lost (a
table cell's text cut off at its foot) go in `text_overrides.json`, put in by the
converter's export (`docs/converter.md`, "The development export"). Without multiple choice, a scheme's rows start at
its "Marking Instructions for each Question" heading (or 2007-2009's "Sample answer and mark allocation"): its general
principles come first, with numbered lists of their own. The index steps' layout rules (where Paper 2 starts, the MARKS
column, two-column multiple choice) were tuned on Higher Physics: expect to adjust them on the first papers of another
subject.

Check: per paper, the number of questions the paper has, numbered without gaps; every written part with a marking row
(`parts.py`'s line per paper); a few papers of each series opened beside their index (the regions on the right pages).

Pitfalls:

- Part labels in garbled fonts are not read (N5: ten labels, injected in `parts_overrides.json`; Higher Chemistry
  2023's scheme "E)" for "(b)"); the facts (step 4) find them, as a part whose marks do not add up.
- Old Higher Chemistry's multiple choice: two columns of up to 40 questions in bands, a question set across the page
  above or under them, the columns ended by the stretches of the rule between them, "[Turn over" at the foot of the
  right column only; question numbers are bold in every series (a number whose line starts with a structure far to
  its right still counts). `questions.py` reads all of it now: check its line per paper for MISSING.
- A scheme's "(g)" can be a unit or a state symbol starting a line (Higher Chemistry 2024 Q1(d)): a letter naming no
  part of the question is no label. A scheme may misprint a sub-item's label ("(c)" for (C), 2026 Q11): `ms_inject`.
- Scheme pages wider than their cover (old Higher Chemistry's landscape tables): regions take each page's width.
- The general instructions before an answer key can read as one ("2 A right answer …"): the key comes from the page
  holding most of it (old Higher Chemistry 2007-2009's keys were wrong before). Check the keys against the printed
  page once.
- A rule between two columns 0.5 pt wide can fall between the 72 dpi pixels the column finder reads, a table's border
  on a pixel then taken for it (Revised AH Chemistry 2014): the page's vector lines are read first now.
- Chemistry's multiple choice has preambles ("Questions 24 and 25 refer to the equation shown."): each question they
  name takes them (`questions.preambles`); check a new subject's papers for other shared openings.
- Numbered steps inside a question ("1. Dry 5 g …", indented) and a number set against its first word ("31.The") are
  told apart by place: a question number never stands more than about 7 pt right of the one before it.
- Shifted fonts (a line's codes 29 off: "(D)" for "(a)", ")RU WKH" for "For the": AH Chemistry 2016-2019, N5 2020):
  the converter reads them through the glyphs' names, but the index tools read the text layer, so their labels are
  injected (`parts_overrides.json`). Search the word cache for "WKH" and labels like "(D)", "(E)", "(LL)".
- A ninth part, letter (i) after (h) (AH Chemistry 2020 Q12): the labels' vocabulary stops at (h), so it was
  injected; `parts.ninth_letter` now reads it (below).
- A question's own "Total marks 14" is not a booklet cover's "Total marks —" (N5 2014 lost a question's last page).
- A scheme's question column can move from page to page (Revised AH 2013): a column rule that only looks right of
  the first number found keeps the rest.
- Sorting labels by their rows' y misorders "(A)" printed level with "(i)": keep the reading order.
- After changing an index tool, run it on the other courses too and read `git diff` of their `index/` files: each
  change must be a correction (Higher 2015 Q1's row moved to its table's rule).
- A cover's instructions numbered "1.", "2." are no questions (old AH Mathematics' "Read carefully" page); a
  scheme's numbered notes are no question numbers either (their weight differs from the question numbers'); a bare
  letter set close to what follows is a formula's ("f(x) =" in a note: AH Mathematics 2024's row "(f)").
- A question or part starts above its first line where a formula rises over it (a fraction's numerator, an
  integral's limit), but never into the page's MARKS header: a first index change made Higher's and AH Physics'
  page-top questions take in the header, caught in their `git diff`.
- Neither does a scheme question start above its own row: a boundary moved up to a table rule above the later
  question's index start must leave the earlier one text above it. Higher Computing Science 2023's Q2 index began 4 pt
  over its row's rule, the rule found above was Q1's own, and Q2 showed both rows while Q1's scheme was empty; the
  coverage check now fails a scheme that shows no text.
- A symbol a scheme prints from Wingdings 1, 2 or 3 reads only through `symbols.py`'s tables: a code they lack is
  unnamed, and coverage fails it until the table has it (render the code from the installed font to see what it is;
  the papers' Wingdings may draw another glyph at a code, AH Computing Science 2022's ➢ at a clock's 0xBE, named by
  hand in `shared/glyph_names.json`). A character sqa-font lacks needs its family traced again and the fonts built
  (docs/fonts.md: ★ ⧫ ⬟ ⌀ added so).
- A scheme's "label" naming a part the paper does not have, under a part that has its row already, is no label: a
  variable starting a line (old AH 2008 Q10 (b)'s "i_pviolet") or a graph's axis "(A)" (old AH 2013 Q10). Its row
  was sorted after the others, so the review showed (b), (c), (b)(i); the review's crop of the original follows the
  converted pieces, so an order that looks wrong there is an index error, not the paper's. `parts.py` now joins such
  a row to its part's.
- A numbered list in a question set as the questions are ("1." to "4." in a box: AH Computing Science 2017 Q2(d)'s
  quicksort) is told from the questions by its face: a question number is set in the paper's first question number's
  face family (Trebuchet 2010 and Trebuchet MS alike), the list in Times.
- A scheme's table set further right from a page on (AH Computing Science 2017, 16 pt from page 5): a number under
  the page's "Question" heading is still the question column's. A one-line row under the table's header (N5 2022 Q1)
  keeps its region: a header counts as the next question's only below this one's number.
- A stray mark in a scheme's question column ("`" before Higher Computing Science 2021 Q17's "(c)") is no text before
  the label; items printed "A" and "B" without brackets (N5 2016 Q19(b)(iii)) are injected, in the paper and in the
  scheme (`ms_inject`).
- Supplementary sheets: `supplements.py` reads each sheet's heading ("SUPPLEMENTARY SHEET 2 for use with question 1
  (a) (i), (ii) and (iv)"), a page turned (its text running up or down: shown upright on the site), a sheet across two
  pages (a picture or drawing crossing the fold, or ink up to it), and the questions that name a sheet in their text.
  Check its line per paper: every sheet with the questions it is for, covers and blank pages ("DO NOT WRITE ON THIS
  PAGE", acknowledgements) left out.
- Credits: `credits.py` reads each paper's "Acknowledgement of copyright" page (its supplementary sheets' too) into
  `index/<folder>_<year>_credits.json`, by question and part; the export gives each question its own and the site
  shows them (`docs/site.md`, "Credits"). Read every line of `--print`: each credit whole (a wrapped line run on, the
  photographs listed one a line each its own), none of the setter's "every effort to trace" note left in. A CHECK line
  is a credit naming parts its question lacks, or a picture's where its question prints none: look at the paper, and
  where it numbers the credit wrongly (N5 Computing Science 2021: Q14 (a) for Q13's photograph), move it in
  `credit_overrides.json` (`{paper: {"Q14 (a)": "Q13"}}`). A picture drawn as paths (a stock icon) counts where it is
  in colour or curved enough; a plain one is flagged, and a credit for it is right as printed.
- A question can run over ten pages (N5 Design and Manufacture's Q1, the workshop question): the index tools' limit
  is `common.MAX_PAGES` (16).
- Graphic Communication and Design and Manufacture set most parts up before their label ("The company uses a cloud
  storage service." over its drawing, then "(b) Describe …"): that lead-in, starting at the label column of the part
  before or further left, under that part's own lines, is the next part's (`parts.lead_ins`; about 110 parts of the other
  courses moved with it, all corrections; its first sentence may run over its paragraph's first lines). A sub-part's
  heading with its mark over its label ("Figure 1  1" over "(i) ____") is the sub-part's (`parts.headed`); roman
  labels before a question's first letter are a figure's callouts ("(iii)" beside a flyer's paragraph, Higher Graphic
  Communication 2026 Q5: `parts.callouts_dropped`).
- A part printing its mark over sub-labels that print none ("(c) Identify … 4" over "(i) Text wrap", "(ii) Reverse")
  has items, not parts (`parts.items_dropped`); a scheme row labelled "(i)" over "to" over "(iv)" is its parent's
  (`parts.ranged`); a ninth letter (i) after (h), at the letters' column or followed by another "(i)", is a letter
  (`parts.ninth_letter`).
- "For questions 1 and 2 …" over the first question's number (Higher Graphic Communication 2025-2026) is the first
  question's (`questions.ahead`); a scheme's number under its page's "Question" header in another weight still opens
  its table (Higher Graphic Communication 2016 Q4).
- In a course whose papers rule their answer space, what follows a part's answer lines or box before the next label
  is the next part's (`parts.after_spaces`: a picture set up before its label, Higher GC 2017 Q1 (d)'s handlebars
  under (c)'s sketch box, N5 GC 2024 Q2 (d)'s "STAGE 2" over (ii)); a drawing's long centre line is no answer line,
  nor one beside a picture ("Constraint used ____" beside each stage, N5 GC 2017 Q2 (g)).
- A scheme question's rows start under its row's top rule, never a sliver of the row above (`marking.row_rule`:
  Higher GC 2015 Q3), and end above a "Total marks 24" row, which on a page of its own is no part of it (N5 D&M
  2014's: its text furniture, its cells had made an empty row). A scheme page's top line is its repeated header only
  when every word on it is a column title ("An answer which falls into these categories …", AH D&M's band tables,
  holds "answer"): a course's column titles must all be in `vocabulary.HEADER_WORDS`, or its repeated header stays
  in the rows it heads (old AH Chemistry's "Acceptable Answer", "Unacceptable answer": 30 rows). A header set at
  another height on each page is no repeated drawing: its shading and rules are furniture by its titles
  (`furniture._header_bands`, grown over the empty shaded cell under them and to the table rules over and under
  them, never over a rule drawn as a filled box or a fraction's bar, and only to the top edge of the rule under them,
  which is its first row's border too), and a band at a page's top loses that header (`spec._past_header`: kept
  below it only if something is drawn there, a row's empty foot; a "(continued)" line's band stays its row's): else
  it showed as an empty grey row.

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
Physics' hand-set facts for all its 2015–2026 papers and for its older ones but two (old Higher 2015 and revised
Higher 2015: their schemes' marks are read from the wrong column or not at all; their files were set by hand; revised
2012 reproduces since its totals by the footer are read, 2026-10-20), and N5's and AH's.

Check: every paper written (none listed), each paper's total as printed (AH: 140 marks 2016-19, 155 from 2020, 100
for the old and Revised papers), and `--check` still clean on the other courses after any change to the tool.

Pitfalls:

- A mark set closer to its text than usual is not read as a mark (N5 2014 Q3(b)(ii)): name its place in
  `parts_overrides.json` (`"marks": [[page, y]]`).
- Fix the cause (a label, a mark's place) before reaching for `facts_overrides.json`: the converter reads the same
  indexes, and a wrong index shows again there.
- Marks printed as a list ("2,2" beside one line for two parts: old AH Mathematics) and a paper's "EITHER … OR"
  section (AH Mathematics 2020-21 Paper 2: each option's marks counted once in the total) need reading as such; a
  stem with marks of its own makes its question whole unless an override names its parts.
- Old Higher Chemistry's marks column stands at 0.85 of the page, where the reader looked beyond (it now goes by its
  "Marks" heading there), its question totals level with the page's footer, and a word "Page" in a sentence low on
  the page ("… can be found on Page thirty-five") read as the footer had cut off a question's last mark.
- A mark's number can carry a Unicode space in the same word ("1" and U+202F: N5 Chemistry 2024's scheme), and a
  scheme can leave a Max mark cell empty or print the mark outside its column (N5 Chemistry 2016, 2017, 2023:
  `facts_overrides.json`).
- AH Chemistry's schemes stack a row's labels in one cell ("(ii)" over "(A)" over "(I)"), the mark level with the top
  one: `parts.stacked` starts the row at the top label.
- A sub-item whose own items carry marks ("(I)", "(II)", "(III)" under (B): Higher Chemistry 2022 Q8(d)(i)) is a
  fourth level of parts, `d.i.B.I`.
- A cover's total counts one of two sections the candidate chooses between ("Total marks — 80", "Attempt EITHER
  Section 2 OR Section 3", each 25): the questions add up to 105, which `facts.either` reads from the cover.
- Graphic Communication prints a mark a line without labels ("State the name of the line types shown" over three
  lines, "1" by each): their sum is the part's when the scheme's add up to it. A part's mark printed on its parent's
  line is its first sub-part's when that prints none (Higher Graphic Communication 2026 Q1 (h)); the converter's
  slots take it so too. A section's own choice ("Candidates should attempt EITHER question 1 OR question 2": AH Design
  and Manufacture 2022-2023) counts once in the cover's total.
- `facts_overrides.json` can mark a label the scheme gives no row of its own (a mark for each of (A) and (B) under a
  row for the part) and unmark one with `null`.

## 5. Conversion

```
COURSE=<course> .venv/bin/python tools/convert.py --stage names            # name the glyphs the PDFs cannot
COURSE=<course> .venv/bin/python tools/convert.py --all --stage all        # once, to see what fails (background)
COURSE=<course> .venv/bin/python tools/convert.py --failed --stage S       # after each fix: only what failed
.venv/bin/python tools/regress.py sweep pre-<course>                        # a block of fixes done: every course
COURSE=<course> .venv/bin/python tools/convert.py --all --stage all        # then one full run per course
COURSE=<course> .venv/bin/python tools/convert.py --all --stage compare    # house-font paper sides against the originals
```

The loop: run the new course once in full and group what fails by stage and by cause (each stage's summary counts
its failures by cause); take the commonest, look at one example with `tools/explain.py <id>` (`--formulas --glyphs
--match …` for a formula, `--rows` for a marking row), fix it as a general rule; rerun that stage's failures
(`--failed`) until they pass; when a block of fixes is done, sweep every
course's sample (`regress.py sweep`, about a minute: every tenth question and each course's ten heaviest, compared
with the baseline, with their times) and read each difference in the other courses (each must be an improvement);
then one full run of every course, the full diff (`regress.py diff pre-<course> --all --every-course`), a commit,
and the snapshot saved again.

- `testset.json`: choose questions so every hard case of the papers appears in every series (options as text, graphs
  and tables, "which row" tables, display equations, nuclear notation, labelled figures, photographs, rotated text,
  sub-parts, questions over several pages, the old papers' quirks, the schemes' layouts).
- Glyphs nothing names fail coverage: name them by outline key in `shared/glyph_names.json` (every course's).
- Formulas the rules read wrongly: general rules first, then `maths_hand.json`; the maths fallback (`convert.py
  --stage maths-model`, paid) is not run for now (see the rules above): the formulas it would take stay flagged.
- Fixes are general rules about the documents (`docs/converter.md`), each in the code with the papers that showed it.

Check: maths and coverage pass on every question; re-setting and structure on all but a handful, each named in
`docs/known_issues.md` with its cause; the other courses' checks no worse than at the baseline; the compare stage run.

Pitfalls:

- A formula the check passes can still be misread: the check's places come from the rules' own reading, so a wrong
  structure whose glyphs kept their order passed until the check compared each glyph's printed size with the size
  MathJax gives it (2026-10-19: 269 formulas of the four courses, scripts of scripts flattened, limits read as
  fractions, case fractions as prescripts, formulas sized by their brackets). Read a sample of a new course's LaTeX
  anyway (`explain.py --formulas`): function names, scripts, limits, arrows, anything the check cannot see (a word read
  as a formula, a glyph decoded in the wrong font: MathType's anonymous subsets "CIDFont+F2" coding MT Extra's arrow
  pieces as Symbol's "υυρ").
- Running every question again after each fix: AH ran whole courses six times. `--failed` while fixing, the sweep
  before a full run, one full run per block.
- Code over every drawing of a page (clip windows, overlaps) must not compare each drawing with every other, nor
  scan every glyph for each drawing: pages of thousands of strokes (Higher 2023 P1 Q1, 2023 P2 Q9) then take minutes.
  Look items up through an index (a grid, `page.by_height`, `maths._Near`) and rule out by size first; a refactor for
  speed must leave `regress.py diff` identical. A full run takes a minute or so a course from its caches and two or
  three after a change that empties them; the sweep lists any question much slower than at the baseline. A rule
  joining drawings (pieces of a bar, an arrow's shaft) meets those pages too: joining rules end to end took graph
  paper's 34,451 pieces and a curve's strokes as bars, and Higher 2023 P2 Q9 went from 1.5 s to over a minute (the
  sweep's time limit stopped it); say what the joined pieces look like (two heights a step apart), not only how close.
- A rule right for the new course can move another course's output: AH's band joining made a false table in N5 2022
  P2 Q9 and an empty band shifted N5's scheme rows 4.75 pt; both were caught by reading the sweep's differences.
- A rule that reads more as maths reads more that is not: in the AH review's block, "=" ending a numerator made a
  bracket's piece over the next line's d̄ a numerator (Higher 2024 Q8) and an underline broken at its spaces a
  fraction of its first pieces (old Higher 2013 Q30), and the \cancel rule struck a diagram's "30º" (old Higher 2010
  Q28). The sweep showed each; read every formula a sweep adds or changes, not only the checks' totals. The first
  guard against broken underlines also broke fractions side by side ("a/3 + b/2"), which no sampled question held:
  only the full run showed it (AH 2016-2026 Q1, 2020 Q7). Read the full run's check totals against the baseline's
  before the commit, never the sweep's alone. And read the LaTeX the full diff adds and removes: the maths check
  compares each formula with itself, so a glyph moved into the wrong formula passes it (2026 AH Q13's "W = QV" taken
  into the denominator above, then its π and points cut out by a raised point taken for the denominator's line).
- A printed character can reach the output as one that prints nothing: AH 2018's decimal points, coded U+200B in a
  subset whose outlines are not found, showed "1·31" as "131", and Higher 2018 Q11's option ⁹⁷₄₀Zr as ⁹₄₀Zr; every
  check passed. `names.py` now never names a glyph with ink by a code that prints nothing, so such a glyph is listed
  unresolved; name it in `shared/glyph_names.json` (by place when its outline cannot be read). Search a new course's
  export for U+200B and the like.
- New papers bring new kerning pairs, and can change a character's measured width: rebuild sqa-font (`tools/sqa_font.py`; it
  reads only the new PDFs, the others' harvests are cached, and lists what changed: look at every changed width
  before keeping it), then `tools/mathjax_glyphs.py` (MathJax's digits and circled numbers come from sqa-font), the
  layout fixtures (`tools/tests/make_layout_fixtures.py`) and `npm run test:layout`, or the layout tests fail on a
  few hundredths of a point. `--check` shows the changes without writing; compare the kerning pairs with the last
  build's too (`site/fonts/metrics.json` in git): a pair lost is a pair whose occurrences stopped agreeing (Graphic
  Communication's supplementary sheets, now left out of the sources, lost "AV" and "AW", and AH Physics 2023 Q4 its
  layout check). The new papers' widths changed Ø (1345 to 1405), ® (Trebuchet 2010's 924) and the italic space.
- A word list that grows for one course can swallow another's content: adding "for" to the scheme header words
  (AH Mathematics' "Marks awarded for") made N5 2022 Q9's "Mark for p/T = constant" a header row, its fraction bars
  furniture. Words that only make a header together go in as a pair.
- Mathematics' formulas bring matrices and column vectors, tall integrals in pieces, primes, exponent fractions and
  piles of working; the 2018 and 2019 AH papers draw some formulas as outlines with no text (found as such and sent
  to the fallback). A rule found on the new course's formulas then goes over every course's: the outline rule first
  took a satellite, a trolley's wheels and a drawn student beside their labels for outlined text (physics' diagrams,
  told apart by their few path segments), and the matrix rule took "fₛ(v/(v − vₛ))" and a fraction under its root
  for matrices until a free bar between the rows and the bracket's own type size ruled them out.
- A scheme whose notes run across the whole table under each row (AH Mathematics) breaks the row's grid: its columns
  come from the header printed over the table (`scheme.py`), its rules stopping where a note crosses them. Check the
  roles the rows' columns get (one "response" column the table's width means the grid was lost).
- What no general rule reads is given by hand and listed, not chased: MathType's piles of working inside one bracket
  (AH 2024-2025 schemes, `maths_hand.json` as `aligned` rows), a figure's box reaching into the text of an imprint
  paper. When a rule comes to read what was given by hand (struck-through working, `\cancel`, after the AH review),
  remove the hand entry: a stored answer goes with a formula overlapping its box by half, and a line the rules now read
  as two formulas can take the old whole-line answer twice.
- Photographs in CMYK JPEGs (Adobe's inverted CMYK: Design and Manufacture's product photographs, and 128 of AH
  Physics', 36 of Higher Physics', 16 of N5 Computing Science's, 3 of N5 Physics') draw inverted or black in browsers,
  though MuPDF draws them right: the figure files carry them re-encoded as RGB JPEGs as MuPDF draws them
  (`drawings._rgb_pictures`), and the structure check fails a figure file still holding one (`cmyk`).
- A technical drawing is no table: its light grey projection lines, coloured (red) dimension lines and black ones
  with an arrowhead at each end, with their extension lines, made grids of Graphic Communication's orthographic views
  until `tables.py` left out rules lighter than `LIGHT` or coloured beyond `HUE` and components holding a dimension
  line. The first version (any rule ending at any small filled shape) turned AH Computing Science's UML class diagram
  into a figure (its inheritance arrows' heads), and the first clip-window rule for photographs (`page.OWN`) left AH
  Mathematics' masked bracket images unclipped: both caught by the sweep. Read every course's sweep after a rule for
  a new subject's drawings.
- A picture can sit under another's clip window (a page of photographs side by side): a window is the picture's own
  only when most of it lies on the picture (`page.OWN`), or a tonearm's photograph was cut to its neighbour's. A glyph
  printed twice at the same place at sizes within 15% (a "66" in a drawn circle, overprinted bold) is one glyph
  (`page.OVERPRINT`).
- An acknowledgements page closing a paper ("Acknowledgement of copyright", the sources of its photographs) is
  furniture, not the last question's; so are headings with a horizontal bar, U+2015 ("SECTION 1 ― 60 marks").
- Graphic Communication's and Design and Manufacture's papers print their mock pages, logos and adverts in many faces
  (`"unknown_faces": "drawn"`): their text is drawn into the figure; check a sample of the figures look as printed.
- A sentence printed at the top of several pages and lower down too is content, not a running header (AH D&M's
  band tables' grey caption, `furniture.SENTENCE`); a bold "OR" between two questions a candidate chooses between is
  furniture (`choice`: AH D&M 2022-2023 Section 1).
- A scheme row run on over a page break joins its next page's part without a gap, one rule between; a picture in a
  cell merged across two rows is cut at the rows' border, each row drawing its part (Higher GC 2016 Q1 (f)); a
  scheme's tables and rules a few points out (Word's indents, a page's table narrower than the last's) are set on
  one left and one right edge (`assemble._edges_aligned`).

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

Choosing the test papers: a year with a part-by-part report (2024), one with a prose report (2016) and one of the
oldest series (its off-course content). `classify.py run --dry` first: the instructions and the run's size.

Check: after the test, the report's agreement with the part-by-part reports (AH 96%), the reports' statements of
intent, each paper's non-routine share (about a fifth of the marks at most; a mathematics course: Dynamic Maths'
share by parts, `reports/dynamicmaths.json`, compared paper by paper) and the off-course notes on the old papers; after the full run, `classify.py challenging` empty but for the parts named as kept by hand, and
`tools/check.py` with no problems.

Pitfalls:

- `reports.py --show` is read line by line before anything relies on it. Readings it has got wrong: a heading over
  several parts outvoting a part's own comment (now dropped); "Many could sketch the graph, although only some
  correctly"; "However, many could not explain …"; "a reason why the reading did not reach zero" (the reading, not
  the candidates); "the unfamiliar relationship" (the setter's word). It still cannot read "of those who found the
  point, most could justify it" or "many calculated the speed rather than the velocity": `challenging` lists such
  parts to decide by hand.
- The prose reports are read by hand while the batches run: the lists of questions done well and found demanding,
  and the comments on the assessment before them ("marks lower than anticipated", "operated as an 'A' type"), into
  `reports/prose.json`, one entry per part they speak of.
- The model takes what the setters meant ("anticipated to be challenging") for how candidates did: the course's
  Challenging section says they differ, with the reports' cases where they did (AH 2016 Q3(b)).
- Open-ended questions are challenging always, whatever share gained a mark.
- Years without a report (2020, 2026, most old papers) keep the model's labels, which run low on challenging (N5 33-35%
  against 38-53%, AH 26-27% against 37-57%): say so in the course's "where it stands".
- Cost so far: Higher $5.62, N5 $3.82, AH $5.44 (test and full run); AH Mathematics $3.43; Higher Chemistry $13.42
  ($4.92 of it a test batch's cache writes, before the keep-warm).
- A mathematics course's non-routine share is aimed at Dynamic Maths' (dynamicmaths.co.uk's question bank, its own
  routine or non-routine label per question, read into `reports/dynamicmaths.json` and never shown to the model),
  compared by parts: AH Mathematics 14% of parts (Paper 1 5%, Paper 2 19%, CfE 12%, old AH 15%), ours 13%. Say the
  shares in the taxonomy's Routine section, never the per-question labels.
- The classifier reads each marking row's columns by position: a scheme whose notes cross the table (AH
  Mathematics) needs its grid and notes read apart (`classify.scheme_row`); check a `--dry` request's MARKING
  INSTRUCTIONS before paying.
- Batches can take an hour or more (2026-10-19: a 58-question test 45 minutes, a 32-image maths fallback over two
  hours; 2026-10-20: Higher Chemistry's test queued over an hour). The warm-up's cache lasts an hour: a batch that
  starts later writes the instructions per request (Higher Chemistry's test: $4.92 of $5.69). `run --wait` and
  `collect --wait` keep it warm while they wait (a cent an hour), so wait with them rather than leave a batch alone;
  cancelling a queued batch is free (`docs/classification.md`).
- AH Chemistry's reports head their sections "Section 1 (multiple-choice)" and "Section 2 (extended-response)":
  without them every comment was filed under Section 1. Check `--show`'s first column after Section 1's last question.
- The schemes' last pages carry the SQA's item statistics (each multiple-choice option's share from 2014-2017 on, each
  part's average mark 2022-2026): `tools/itemstats.py` reads them into `item_stats.json`, and `classify.py challenging`
  takes them before the reports' words (`--apply --stats`). Run it once the classification files exist; check its line
  per paper (Section 1's count, Section 2's items) against the tables.
- AH Chemistry's test run called too few parts challenging against the measured shares (81%): the statistics put the
  line lower than the reports' words. Its Challenging section now says so with the measured kinds; compare a course's
  test with `classify.py report`'s line against the item statistics, not only the reports.
- A report from 2026 on is Qualifications Scotland's, with other headings ("How candidates performed", "Preparing
  candidates for…", "did not perform well"): `reports.py` reads both.
- A family without relationships or skills topics (computing): `classify.py` asks for neither; its kinds file is the
  family's own (`shared/classification/kinds/computing.md`), its command words `export_site.py`'s and `profiles.js`'s.
  When three courses of a family are drafted by three writers, one more pass makes their kinds paragraphs and routine
  principle the same before any run.
- Check each course's non-routine share on the test against the other courses' (10-14% of written marks): Computing
  Science's first principle gave N5 0%, and its definitions were calibrated before the full run (the parts the test had
  labelled set by hand by the new rule, never asked again).
- `classify.py challenging` lists what the reader got wrong as well as what the run did: Computing Science's reports
  lower a first sentence's band in the next one ("Most accessed some marks. Only some accessed the maximum"), say "Few
  candidates were able …" or describe a common error ("Many described the code to change instead of …"). Read each
  listed comment and decide it with `--set` and `--keep` rather than `--apply` all.
- Cost so far besides: Computing Science (N5, Higher, AH together) $7.6.
- Graphic Communication and Design and Manufacture (the `technologies` family, kinds drawing, reading, procedure,
  calculation, analysis, explanation and recall) have no item statistics after their schemes: their challenging
  labels are checked against the reports alone.
- Their reports come in more shapes: 2026's headings "1(a)(i)" on a line of their own, without "Question"; the
  coursework's comments ("Assignment", "Project": tasks numbered "1(b)", "Question 1(a)" for a task in Higher
  Computing Science 2025) between a paper's lists, which the reader now stops at (Higher Computing Science 2025's had
  been read as the paper's Q1-Q3); "1(c)(i)(ii)" for two parts; "1(a) …" under "Question 1"; "This question was not
  answered well". Reports that name parts inside sentences ("Most candidates answered question 2(a) well": Higher
  Graphic Communication 2023-2026) are prose, read by hand into `reports/prose.json`, and left out of
  `reports_by_part`. After a change to the reader, run it on every course and compare `course_reports.json`: each
  change must be a correction, and `classify.py challenging` on those courses still agree.

## 7. Review, export and the site

- Look through the review page (`COURSE=<course> .venv/bin/python tools/serve.py`: it renders that course's
  originals; then `/tools/devsite/review.html?course=<course>`): every
  question's paper side, marking scheme and labels; fix what is wrong by rules, and labels in the classification files.
- `COURSE=<course> .venv/bin/python tools/export_site.py` writes `site/data/<course>/` and lists the course in
  `site/data/courses.json`; `site/build.py` builds it into the site, where the course picker loads it.
- The site's `BASE` profile fits the SQA sciences (command words, kinds' names, the 2025 National 5 booklet layout);
  a subject family's goes over it (`profiles.js` `FAMILIES`: Mathematics' command words, kinds, "Formulae list",
  Paper 1 and Paper 2 booklets and answer booklets), the course's own facts (`profile()`: family, series, share
  codes, letters, units' short names, exam, sample, answers) over that.

Check: `npm test`, `npm run test:layout`, `npm run test:editor` and `pytest tools/tests` pass; the course's Browse, a
question page (its details panel), Practice (a custom set by marks, "A full exam") and the paper builder's booklet and
scheme looked at in the browser.

Pitfalls:

- The course is exported before it is classified (the classification reads the export); until its questions have
  labels the export keeps it out of `site/data/courses.json`, since an unlabelled question breaks Browse and so every
  browser test run in the folder. Export it again after the classification to list it.
- A converter change since the other courses were exported: export them again too, so the site shows the fixes.
- A course whose exam has a new shape (no multiple choice, one section; two written papers) meets the site's
  assumptions: the question type filter, the full exam, the booklet's "SECTION 1", the scheme's section headings, a
  new question's kind (`courseSections()`, `sectioned()`, `calcCourse()` in `app.js`); walk every page with it. A
  question's section is the index's `section` (`site/build.py` keeps it in the course's data: a field the build's
  `INDEX_KEYS` leaves out never reaches the pages).
- Before the classification is in, a scratch build with placeholder labels (a copy of `site/data` in the
  scratchpad, `build.main(<dir>)`, `site/serve.py --dir`) lets the new course's pages be walked and screenshot.
- Courses are listed by level, then subject (`courses.json`): the first, which a first visit opens, is now N5
  Physics; N5 Biology or Chemistry would come before it.
- A question set again years later (Chemistry's multiple choice: 132 of Higher Chemistry's 1,055) is one question on
  the site, the newest copy, the others in its `also_in`; a question page asked for by an older copy's id opens
  Browse. The classification labels it once.
- New command words (Chemistry's "write", "balance the", "circle") change the other courses' labels too: list the
  sentences they match on every course before exporting (old Higher Physics' "Write your answers to questions 21 to
  32 in the answer book" and an AH Physics label "balance" did).
- A course with supplementary sheets: the export writes each paper's sheets (`res/<paper>-supp.json` and page images,
  JPEG for photographs, PNG for line art, the footer cut), the index entry's `supp` names a question's sheets, and
  the build puts them in `course.json` (`supps`). Check a question using one in Practice (the sheets panel opens it
  with the question, one at a time), its question page (the "Supplementary sheet" tab), a turned sheet upright, a
  two-page sheet side by side, and a built paper's insert (its own cover, each sheet's heading with the built paper's
  question numbers).

## Finishing

- Docs: `docs/subjects.md` (the course's line in the plan, its open items), `docs/classification.md` (the course's
  "where it stands": runs, cost, agreement with the reports, what was set by hand), `docs/known_issues.md` (every
  question left failing a check, with its cause), and this guide when the course taught something new.
- Commits, one per block: the index tools with the course's data; the converter's rules with their docs; the report
  reader; the classification; the site; the docs.
- The report to the maintainer: the checks' numbers, the classification's agreement and cost, what is open.

## What is still Higher Physics' or the sciences'

AH Mathematics (2026-10-19) made the site take a subject family's profile, two written papers as the exam's sections,
answer booklets and printed scheme titles, and the converter read matrices, tall integrals and outlined formulas.
Still the sciences' or Higher Physics':

- The `SKILLS` unit as the skills topics (a convention every course's taxonomy should follow).
- The MathJax tuning (`shared/mathjax/`), fitted on Higher Physics' MathType formulas; another subject's formulas may
  want it checked (`tools/fit_mathjax.py`); MathType's padding before inline formulas is not re-set.
- Answer booklets for the other courses answered in one (Higher Mathematics, the social subjects): `"answers":
  "booklet"` and their booklets' space (`tools/answer_space.py`), lined pages where theirs have lines.
- Piles of working inside one bracket are given by hand (`maths_hand.json`).

What the converter takes for granted about a paper, and where a subject unlike these four would break it first (read
its first full run with these in mind):

- **Fonts**: a face of `converter/faces.py`'s maths faces (Times, MathType's) that is not the document's body face is
  maths. A paper setting text in Times beside a Trebuchet body (a source, an extract) would have its numbers read as
  formulas (words set apart stay text): look for formulas that are years or words. MathType's anonymous subsets
  ("CIDFont+F1"…) are told apart only by their glyphs' outlines (MT Extra's) or their characters.
- **Labels**: parts (a)-(h), sub-parts (i)-(viii), sub-items (A)-(D), questions numbered "1." at the left of the
  column (`tools/vocabulary.py`, `questions.py`): another range or numbering is changed there.
- **Page layout**: the index tools find question numbers in the left sixth of the page (two-column multiple choice in
  the right column too), the MARKS column in the right third, Paper 2 by its cover ("Paper 2", "Total marks"); the old
  layout's marks centred in a margin column.
- **Marking instructions**: a table per question, a row per part, its columns told by what they hold (labels, a max
  mark, response and guidance) or by the header printed over them (`converter/scheme.py`, its titles in
  `vocabulary.HEADER_WORDS`). Schemes written as prose ("Candidates can be credited in a number of ways…", the social
  subjects') have no such rows: expect a new row model, not a tweak.
- **Multiple choice**: one letter per option from `course.json` `options`, in one or two columns or beside a table's
  rows.
