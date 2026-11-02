# Known issues

What is known to be wrong or missing and is left for later: classes of problem, not single questions. Each question's
own flags are on the review page ([converter/6_checks.md](converter/6_checks.md#the-review-page)). The pre-launch
review's, the plans' and the proposals' open items are in [../](../) (fixed ones are
removed). The maintainer's own list of site bugs is `docs/bugs-and-issues.md`. Remove an entry when it is fixed.

Contents:

- [The converter](#the-converter)
- [The index](#the-index)
- [Classification](#classification)
- [Sources](#sources)
- [The site and the editor](#the-site-and-the-editor)

## The converter

**Most courses are not reviewed**: the verdicts and hand fixes were cut on 2026-10-25, to be done again on
the current pipeline. Three cases are known to need a hand fix again:

- N5 Graphic Communication 2024 Q4: the scheme misprints "(vi)" labels (a `show` correction);
- N5 Graphic Communication 2016 Q4: "122" runs into its dimension line (a `track` correction);
- Higher Physics 2019 P2 Q3: the scheme ends where its print is cut off (a text override).

Their formats are in [converter/5_assembly.md](converter/5_assembly.md#corrections-and-text-overrides). The
readings accepted unreviewed (`auto`, by `acceptreadings.ts`: read surely, in a line of text) are to be gone over on
the Outlines tab, with the clusters it leaves ([converter/1_reading.md](converter/1_reading.md#outline-characters-and-characters-printed-as-bitmaps)):
AH Mathematics 185 (172 pictures, 13 outline clusters), AH Chemistry 13 (old 2011 scheme's × Δ λ =), Higher Chemistry
8 (old 2015 scheme's →), N5 Physics 2.

**Formulas.** 23 courses read formulas, and those with formulas in them have some failing the maths stage, AH Mathematics
and Higher Mathematics most. The
review page's Checks filter lists the malformed sides first. To count them for a course, query its
`pipeline/reports.sqlite` (queries in [converter/run_and_tools.md](converter/run_and_tools.md#the-reports-database)).
These classes are left alone on purpose and stay flagged for a person:

- labels and texts in another face placed a few points off their marks (hand-lettered notes on ruled lines, a map's
  "north");
- fractions set as text over a line; a re-set structure's vertical bonds stay as printed, so an atom with level bonds
  too can sit a fraction of a point off a vertical bond's middle (atoms stay where their bonds end and level bonds
  follow them: [converter/5_assembly.md](converter/5_assembly.md#labels-at-their-strokes));
- formulas drawn taller than their cells (AH Physics 2025 Q16's scheme);
- split fractions whose parts are separate texts;
- a printed fraction missing its denominator (old AH Physics 2011 Q7);
- texts whose font box leaves their cell while their ink does not;
- a bitmap degree sign no reading matches (AH Mathematics 2026 P2 Q14).

**The old AH Mathematics schemes**: formula looks inside formulas (a summation run into the fraction below it, 2011
Q8; derivatives merged, 2010 Q13); re-set overlaps where a formula at its printed size is wider than its print (2014
Q13); the maintainer's notes on rules and lines (2012 Q1, Q3, Q7).

**The mathematics courses' formulas** (2026-10-30), left after the reader's rules for steps, examiners' marks, tall
brackets, root indexes and vectors:

- two lines of words under one root read run together (AH Statistics 2023 Q2's "√(crop over yield)", a table's row
  heading);
- an ∫ printed with its limits the wrong way round loses them (Higher 2022 P2 Q4, Candidate C);
- 1 over a small √3 reads the √ apart from its 3 (old Higher 2013 P1 Q23's responses);
- a Σ's lower limit left beside it (AH Mathematics 2017 Q10);
- "…" read from a bitmap, over a small fraction's exponent, comes out as a script (Higher 2022 P1 Q4);
- synthetic division read as a determinant (Higher 2015 P1 Q3);
- "( )³" printed empty is flagged "brackets round nothing" (Higher 2019 P2 Q8), and an examiner's red wavy line stands
  a point or two into its formula, as printed, and is flagged an overlap;
- the "•¹" of Mechanics 2016-17's schemes sits 2.5 pt low beside some formulas;
- Old Higher 2010-11's tick is a design the site has not (its font unknown, so not traced): plain ✓, `TICK_DROP`.

**A few multiple-choice questions have no options found** (the structure check's `options`): a list the reader misses
(AH Chemistry 2017 Q28, N5 Chemistry 2016 Q1's first letter read into its line; AH Chemistry 2024 Q25's table among carbon
atoms' C). A question whose letters are a diagram's labels or a key's is not flagged. None is broken: Practice offers the
letters as buttons, and where the options are not marked out the answer's letter is printed under the question instead
of boxed.

**Marks not found** (the structure check's `marks`): in four old Higher Physics schemes (2013 Q27 and Q31, 2014 Q23,
2015 Q26), and on two old AH Mathematics papers (2009 Q13 (i), 2010 Q16 (a)).

**Geography and History** (2026-10-29's full runs, every question exported):
- N5 Geography 2018 Q6's circled numbers are outlines (accept them on the
  Outlines tab); a few figures' text in other faces is drawn (`unknown_faces`).
- Higher Geography 2017 Q12's "10" is printed off the marks column (a marks override; its slot is not found).
- History's Symbol bullets draw as Trebuchet 2010's (sqa-font holds Symbol's as a variant the converter does not give).

**Characters the site's fonts lack** (a sweep of every run against its face, 2026-10-26; Download PDF names them):
lookalikes the papers' text layer gives that `LOOKALIKES` (`pipeline/structure/runs.ts`) does not read as the character
printed: Cyrillic "е" (N5 Chemistry 2017 P1 Q15, 15 times), Hebrew "־" in "OH ־(aq)" (old Higher Chemistry 2012 P2
Q14), Hebrew "׀" (old AH Chemistry 2013 P2 Q7), "ɰ" in "ɰ*" (revised AH Chemistry 2015 P1 Q10), and "˗" (old AH Physics
2013 P1 Q8, revised 2013 P1 Q14). The site draws them in a system font, and a PDF lacks them. sqa-serif Bold has no
heavier ± (`HEAVY_SIGNS`), so the old physics schemes' bold "±︀" (9 runs) show the plain one.

**Known faults in the run**, each documented where it bites:

- `explain.ts` does not start MathJax, so on a formula course its `reset` and `why` can differ from a run
  ([converter/run_and_tools.md](converter/run_and_tools.md#explain));
- a verdict without a digest holds for the review server but is "unknown" to `verdicts.ts`
  ([converter/6_checks.md](converter/6_checks.md#verdicts-and-digests));
- `course.json` `code_faces` reach the formula reader as face names, not families
  ([converter/4_formulas.md](converter/4_formulas.md#pitfalls));
- stacked scripts make a formula in text-set chemistry (N5 Chemistry 2024 P2 Q4's scheme)
  ([converter/4_formulas.md](converter/4_formulas.md#pitfalls)).

**The mathematics courses (N5 and Higher Mathematics, N5 and Higher Applications, AH Statistics, Mechanics):**

- Old Higher Mathematics' papers print one mark for a group of sub-parts, the scheme's rows for the group: five parts
  have no marking row of their own (2010 P1 Q23 (c)(i), 2010 P2 Q2 (b)(i), 2011 P1 Q22 (c)(ii), 2012 P1 Q21 (a)(i), 2014 P1
  Q21 (b)). Their marks and part labels are right.
- Old Higher Mathematics 2008-12's schemes: a page's repeated frame inside a figure is left out of it (63 flags,
  `furniture`).
- The red ✓ and ✗ of the schemes' Commonly Observed Responses are drawn about 1.45 times heavier than printed (Wingdings
  in the print): over a thousand of N5 Mathematics' comparison flags, cosmetic.
- AH Mathematics of Mechanics 2017 and 2018 P1 Q12: an object leaves its table cell (`cell`).
- One-offs: N5 Applications 2015 P2 Q5's glyph claimed twice, 2019 P1 Q10's bars, 2017 P2 Q7's lost "2".

### The courses of 2026-10-30/31

Engineering Science, Electronics, Environmental Science and Classical Studies, as of their first export (each failing
question stays flagged on the review page; none is lost content, `tests/scheme-lines.py` finding only 4 of their 23,689
scheme lines absent, all furniture):

- **Formulas:** AH Engineering Science 200 `maths-place`, 53 `maths-fine`, 34 `overlap` (a scheme's working against the
  free-body diagram drawn beside it), Higher 47 and 29: placement, not reading.
- **Structure:** `cell` in AH Engineering Science 2016 Q8 and 2024 Q3, Higher 2025 Q8, Higher Environmental Science 2021
  P2 Q6; `overflow` in AH Engineering Science 2026 Q8.
- **AH Classical Studies' marking types:** 2018 reads only two of its four types and 2019 three, so their comparison
  questions link none or one; 2017 Q12's row gives no type. Each row's own column still prints the guidance.

### The courses of 2026-11-01/02

N5 Modern Studies, N5 RMPS, Psychology, Sociology, Business Management, Economics and Higher Administration and IT, as of
their first export (each failing question stays flagged on the review page; `tests/scheme-lines.py` finds no scheme line
absent, its flags a stamp in two 2019 schemes and rows held by the question before). All sent to the converter session:

- **Reading:** 2 `doubled` in N5 Business Management 2019's scheme.
- **Layout:** `overlap` in old Higher Business Management's passages (text beside a figure, about 4 places, 73 flags as
  the passage sits on each of its questions); `overrun` in Higher Business Management (6) and N5 Modern Studies 2022 Q21;
  `overflow` in N5 RMPS 2019 Q22's scheme; pieces of pictures in N5 Modern Studies' charts (3) and the Business courses (3).
- **Scheme rules:** "a line drawn here is not printed", pairs of short rules at a row's foot: N5 Modern Studies 44, N5
  Business Management 32, N5 RMPS 18, AH Economics 12, three courses 6 each.
- **Spacing, smallest:** after the font build of 2026-11-02 (these flags 812 to 591 over the 13 courses): `layout` widths
  of 0.5 to 4 pt (N5 Modern Studies 27, AH Economics 14, Higher Administration 13), `words` a point off (AH Economics 108,
  N5 Modern Studies 54, Higher Administration 20, Higher Economics 17, N5 Business Management 15), "partly kerned" papers
  and schemes. The build added 12: lines that stood just under a limit, their kerning now as printed and the rest of the
  line still off (Higher Administration 2019's case study, one line on its three questions; three mastheads in N5 Modern
  Studies 2016 and 2017, Times Bold).

### The courses of 2026-11-02

N5 and Higher Care, Higher Childcare and Development, Health and Food Technology, Fashion and Textile Technology, N5 Practical
Cookery and Higher Physical Education, as of their first export. N5 Care, Childcare, Cookery and the Fashion courses' reading is
clean; what is left:

- **False alarms:** "a line drawn here is not printed" in Higher Fashion and Textile Technology's schemes (36) and N5's (15). The
  one traced (2019's scheme, page 29) is the rule at a table's foot, on the paper, missing from the comparison's copy of the print;
  the others look the same, 6 a question, and were not read one by one. N5 Health and Food Technology 2014 Q1's two
  "printed thick, drawn thin" are right: the header's rule stands on the table's only on the paper.
- **As printed:** Higher PE 2023 Q1's `cell`, the print's line running past its cell's rule.
- **Not traced:** Higher PE 2016 Q3's `layout`, 0.74 pt narrow inside a word, its word gaps exact; N5 Fashion and Textile
  Technology 2023 Q1's one `pictures` piece.
- **Figures:** Higher Fashion and Textile Technology 2019 Q2's scheme keeps 25 dots of 0.48 pt as figures, Word's joints touching
  one rule. N5 Health and Food Technology, N5 Fashion and Textile Technology and N5 Practical Cookery keep each labelled answer
  line's rule as a figure of its own: about 420, 270 and 190 files.
- **Spacing, smallest:** Higher Health and Food Technology's `layout` 10, `words` 8, `spacing` 4; Higher Care's 2025 and 2026
  schemes printed partly kerned (23).

### The last six courses of 2026-11-02

N5 and Higher Philosophy, N5 and Higher Art and Design, Higher Photography and N5 Media, as of their first export:

- **False alarms, as far as read:** "a line drawn here is not printed" in N5 Art and Design's schemes (31), Higher Philosophy's
  (11) and Higher Art and Design's (5). The ones read are the rule at a table's foot, on the paper and missing from the
  comparison's copy of the print, as Fashion and Textile Technology's: one sheet read, not each.
- **As printed:** a small raised "1" before a word in Higher Art and Design's captions ("1Resin — …", 7.3 pt): a footnote mark.
- **Not traced:** Higher Philosophy 2016 Q2's 10 "—" drawn unlike the print (the next font build may settle it), 2019 Q3's 2 lines
  "printed here, not drawn"; N5 Philosophy 2019 Q2's `layout`.
- **Left, the fix too wide:** Higher Art and Design 2015 Q6's and 2016 Q4's schemes, a justified line's words 1 to 3 pt into each
  other after re-setting. Higher Photography 2023 Q5, the exposure triangles' 5 pt numbers set at about 60°: 126 `spacing` and 18
  `layout`, the drawing right, and setting angled text as printed would move 191 pages across the bank.
- **Spacing, smallest:** `words` a point off in Higher Philosophy (27), Higher Art and Design (14), N5 Art and Design (13), Higher
  Photography (11).

## The index

The index's layout rules (where Paper 2 starts, the MARKS column, two-column multiple choice, the label ranges, the
scheme's hard-coded headings) are tuned on the courses already in, and a new subject's first papers will need general
changes to them ([converter/2_index.md](converter/2_index.md#pitfalls)).

## Classification

- Years without a part-by-part report or item statistics (2020, 2026 for some courses, most old papers) keep the
  model's challenging labels, which look too few against the reported years.
- Computing Science and the technologies have few non-routine marks. Whether their share should follow the reports'
  higher-tariff marks instead is open; it would be a relabelling by hand, not a run.
- N5 Business Management's years with no report (2014-16, 2021) keep the model's challenging labels, which run high against
  the reported years (2021: 18 of 24 parts), as every course's such years keep theirs: what the model pass is for (the
  maintainer, 2026-11-02). Its reports, Higher's and Higher Administration and IT's are prose: read
  comment by comment, the reader's band overruled by hand where its sentence turns (`classify.py challenging` lists them).
- Engineering Science runs low on non-routine marks too (N5 3%, Higher 5%), its papers being set tasks spelled out; AH 14%
  and N5 Electronics 15% are nearer the sciences. The first papers asked are corrected by hand to the wording the rest
  were asked under (classification.md, "Decisions"; 23 Higher parts, 8 at N5).
- Geography has no item statistics: its challenging labels come from the part-by-part reports. History has no
  routine or challenging labels (the maintainer, 2026-10-29: [courses/subjects.md](courses/subjects.md#decisions)).
  Geography's `case_study` kind was missing from the run's choices: its
  named-case parts were relabelled by rule and marked `fixed` (66 parts).
- `classify.py merge`, `report`, `compare` and `challenging` still read `"routine"` and `"challenging"` keys of
  `review.json` that nothing writes.

Details: [courses/classification.md](courses/classification.md#limits).

## Sources

- **Missing papers**: N5 Design and Manufacture 2016 (its Wayback Machine captures are cut short), AH Graphic
  Communication 2017, AH Design and Manufacture 2016-2019 (only their schemes were found). The 2020 papers of N5
  Biology, Higher Human Biology and AH Biology (never sat) each lack a page in the only copy found, so their questions
  on it are not on the site: N5's Section 1 Q21-22, Human Biology's Q9, AH's Section 2 Q10. Geography: old Higher's 2007
  paper, its OS maps but 2011's and 2012's (its 11 questions naming another year's map left out, `unmapped`), its
  reports before 2015; History: old Higher's 2007 and 2015 papers and its Paper 2 schemes before 2013, old AH's papers
  before 2012 and its schemes of 2012, 2013 and 2015 (2015's archived cut off at 1 MiB), so old Higher is 2013-14 and
  old AH 2014.
- **AH Statistics 2026** is not in the bank: its Paper 1 scheme is a 404 on sqa.org.uk (tried again 2026-10-30). Its
  Paper 2 scheme is in `cache/downloads/sqa/ah-statistics/2026/`; the year comes in whole once Paper 1's is published.
- **The courses of 2026-10-30/31:** AH Engineering Science 2022's scheme is not published, so the year is left out. N5
  Electronics 2021 was not found; no paper was set in 2022 or 2023. N5 Environmental Science 2015-2017 lack their papers
  (2017's scheme is filed), and 2021's Section 2 was removed from the paper. N5 and Higher Classical Studies before 2019
  lack their papers (N5 2017's scheme is filed). Environmental Science's and Classical Studies' 2026 reports are not
  published.
- **The courses of 2026-11-01/02:** N5 Psychology 2016 and 2018, N5 and Higher Sociology 2016, Higher Economics 2015-16,
  AH Economics 2016-17 were not found; N5 Sociology 2014 has no scheme. N5 Business Management 2016's and 2021's question
  1 and Higher 2017's and 2024's Section 1 are removed from the published papers, old Higher 2013's passage and question 1
  too. Higher Administration and IT's 2026 report is not published.
- **The courses of 2026-11-02:** N5 Health and Food Technology 2015-16, Higher 2015 and AH 2016-17, N5 Fashion and Textile
  Technology 2014-17, Higher 2021, N5 Practical Cookery 2015-17 were not found; AH Health and Food Technology 2021 has no
  scheme. Higher Childcare and Development's reports name few parts (8 read).
- **The last six courses:** N5 Media 2015 was not found; Higher Photography 2021's supplementary sheet was not published, its
  paper printing the pictures. Removed from the published papers: N5 Art and Design 2018's Q9 and Q12, Higher 2023's Q3, Higher
  Photography 2025's Q4, N5 Media 2026's Q6.
- **Geography and History's 2026 reports** are not published yet (AH History's 2026 neither).
- **Course reports (Biology)**: none before 2022, as for the chemistry courses; the 2022-2023 ones are scotpapers.com's
  copies.
- **Course reports**: none before 2022 for the chemistry courses, Higher and AH Computing Science, the Graphic
  Communication courses, and N5 and AH Design and Manufacture, and none for the old and Revised series but old Higher
  Physics 2007 and old AH Mathematics 2014. The 2026 reports are missing for the physics courses, the Computing
  Science courses and AH Mathematics. N5 Computing Science's 2016-2019 reports are in `reports/` but not
  read into `reports/prose.json`. Papers without a part-by-part report or item statistics keep the model's challenging
  labels.
- **The Chemistry data booklet's older editions** (before June 2021) are not in the bank. Papers up to 2020 were sat
  with the 2008 or 2014 edition, and Practice notes the difference beside them (`course.json` `older`). A fix: the older
  editions as sheets of their own, each paper naming its own.

## The site and the editor

Each problem below is described, with its cause and how to see it, in the file linked.

- **Not built**: no help ([site/overview.md](site/overview.md#stand-ins-and-gaps)); in the editor, drawing shapes and the other gaps in
  [site/editor.md](site/editor.md#known-problems-and-gaps).
