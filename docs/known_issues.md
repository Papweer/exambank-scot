# Known issues

What is known to be wrong or missing and is left for later: classes of problem, not single questions. Each question's
own flags are on the review page ([converter/6_checks.md](converter/6_checks.md#the-review-page)). The pre-launch
review's open findings, with their evidence and fixes, are in [../](../) (fixed ones are
removed). The maintainer's own list of site bugs is `docs/bugs-and-issues.md`. Remove an entry when it is fixed.

Contents:

- [The converter](#the-converter)
- [The index](#the-index)
- [Classification](#classification)
- [Sources](#sources)
- [The site and the editor](#the-site-and-the-editor)

## The converter

**Nothing has been reviewed.** Every verdict and hand fix was cut on 2026-10-25, to be done again on the current
pipeline: no course has a `review.json` or `corrections.json` (AH History's `text_overrides.json`, 2016 Q8's misprinted
scheme heading, came after). Three cases are known to need a hand fix again:

- N5 Graphic Communication 2024 Q4: the scheme misprints "(vi)" labels (a `show` correction);
- N5 Graphic Communication 2016 Q4: "122" runs into its dimension line (a `track` correction);
- Higher Physics 2019 P2 Q3: the scheme ends where its print is cut off (a text override).

Their formats are in [converter/5_assembly.md](converter/5_assembly.md#corrections-and-text-overrides). The
readings accepted unreviewed (`auto`, by `acceptreadings.ts`: read surely, in a line of text) are to be gone over on
the Outlines tab, with the clusters it leaves ([converter/1_reading.md](converter/1_reading.md#outline-characters-and-characters-printed-as-bitmaps)):
AH Mathematics 185 (172 pictures, 13 outline clusters), AH Chemistry 13 (old 2011 scheme's × Δ λ =), Higher Chemistry
8 (old 2015 scheme's →), N5 Physics 2.

**Formulas.** Seven courses read formulas, and each has formulas failing the maths stage, AH Mathematics most. The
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

**Five multiple-choice questions have no options found**, so their answer is not boxed (the structure check's
`options`). AH Chemistry 2017 Q28 and N5 Chemistry 2016 Q1 read their first letter into its line. Revised Higher
Chemistry 2014 Q22 has letters labelling a graph's curves. N5 Chemistry 2019 Q16 and AH Chemistry 2024 Q25 have their
options in a table among carbon atoms' C.

**Marks not found** (the structure check's `marks`): in four old Higher Physics schemes (2013 Q27 and Q31, 2014 Q23,
2015 Q26), and on two old AH Mathematics papers (2009 Q13 (i), 2010 Q16 (a)).

**Geography and History** (2026-10-29's full runs, every question exported):
- N5 Geography 2025's scheme is set in Word (unkerned, decided once: `houseKern`) yet its lines still sit about a point
  off a line (layout flags on its 17 questions); N5 Geography 2018 Q6's circled numbers are outlines (accept them on the
  Outlines tab); a few figures' text in other faces is drawn (`unknown_faces`).
- Higher Geography 2017 Q12's "10" is printed off the marks column (a marks override; its slot is not found).
- N5 History 2021-26's schemes: the nested factor table's title rows and shading are taken as header furniture (70
  questions; plan-history.md, Open).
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

## The index

The index's layout rules (where Paper 2 starts, the MARKS column, two-column multiple choice, the label ranges, the
scheme's hard-coded headings) are tuned on the courses already in, and a new subject's first papers will need general
changes to them ([converter/2_index.md](converter/2_index.md#pitfalls)).

Geography and History (2026-10-28/29): old Higher Geography 2008-15 (its margin labels and prose schemes), Higher
History 2015-16 (headings in small capitals the sections reader misses), old Higher History 2013-14 and old AH History
2014 are not indexed; their series are out of `course.json` ([../](../#status),
[../](../#status)).

## Classification

- Years without a part-by-part report or item statistics (2020, 2026 for some courses, most old papers) keep the
  model's challenging labels, which look too few against the reported years.
- Computing Science and the technologies have few non-routine marks. Whether their share should follow the reports'
  higher-tariff marks instead is open; it would be a relabelling by hand, not a run.
- Geography and History have no item statistics; Geography's and Higher History's challenging labels come from the
  part-by-part reports, N5's and AH History's from the model alone (their reports comment by question type, not read
  by hand into `reports/prose.json` yet). Geography's `case_study` kind was missing from the run's choices: its
  named-case parts were relabelled by rule and marked `fixed` (66 parts).
- `classify.py merge`, `report`, `compare` and `challenging` still read `"routine"` and `"challenging"` keys of
  `review.json` that nothing writes.

Details: [courses/classification.md](courses/classification.md#limits).

## Sources

- **Missing papers**: N5 Design and Manufacture 2016 (its Wayback Machine captures are cut short), AH Graphic
  Communication 2017, AH Design and Manufacture 2016-2019 (only their schemes were found). The 2020 papers of N5
  Biology, Higher Human Biology and AH Biology (never sat) each lack a page in the only copy found, so are not on the
  site ([../](../)). The old Higher series of Biology and Human
  Biology are held out and old AH Biology is not added. Geography: old Higher's 2007 paper, its
  OS maps but 2011's and 2012's, its reports before 2015; History: old Higher's 2007 and 2015 papers, old AH's before
  2012 (each plan's section 1).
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
