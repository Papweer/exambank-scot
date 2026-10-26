# Known issues

What is known to be wrong or missing and is left for later: classes of problem, not single questions. Each question's
own flags are on the review page ([converter/6_checks.md](converter/6_checks.md#the-review-page)). The pre-launch
review's findings, with their evidence and fixes, are in [../](../). The maintainer's own
list of site bugs is `docs/bugs-and-issues.md`; its items of 2026-10-26 are checked one by one, with causes and fixes,
in [../](../). Remove an entry when it is fixed.

Contents:

- [The converter](#the-converter)
- [The index](#the-index)
- [Classification](#classification)
- [Sources](#sources)
- [The site and the editor](#the-site-and-the-editor)

## The converter

**Nothing has been reviewed.** Every verdict and hand fix was cut on 2026-10-25, to be done again on the current
pipeline: no course has a `review.json`, `corrections.json` or `text_overrides.json`. Three cases are known to need a
hand fix again:

- N5 Graphic Communication 2024 Q4: the scheme misprints "(vi)" labels (a `show` correction);
- N5 Graphic Communication 2016 Q4: "122" runs into its dimension line (a `track` correction);
- Higher Physics 2019 P2 Q3: the scheme ends where its print is cut off (a text override).

Their formats are in [converter/5_assembly.md](converter/5_assembly.md#corrections-and-text-overrides). AH
Mathematics' `outlines.json` holds 191 picture readings accepted unreviewed (`auto`, by `acceptpictures.ts`), to be
gone over on the Outlines tab ([converter/1_reading.md](converter/1_reading.md#outline-characters-and-characters-printed-as-bitmaps)).

**Formulas.** Seven courses read formulas, and each has formulas failing the maths stage, AH Mathematics most. The
review page's Checks filter lists the malformed sides first. To count them for a course, query its
`pipeline/reports.sqlite` (queries in [converter/run_and_tools.md](converter/run_and_tools.md#the-reports-database)).
These classes are left alone on purpose and stay flagged for a person:

- labels and texts in another face placed a few points off their marks (hand-lettered notes on ruled lines, a map's
  "north");
- the re-set old papers' structural formulae, and fractions set as text over a line;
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

**Characters the site's fonts lack** (a sweep of every run against its face, 2026-10-26; Download PDF names them):
lookalikes the papers' text layer gives that `LOOKALIKES` (`pipeline/structure/runs.ts`) does not read as the character
printed: Cyrillic "е" (N5 Chemistry 2017 P1 Q15, 15 times), Hebrew "־" in "OH ־(aq)" (old Higher Chemistry 2012 P2
Q14), Hebrew "׀" (old AH Chemistry 2013 P2 Q7), "ɰ" in "ɰ*" (revised AH Chemistry 2015 P1 Q10), and "˗" (old AH Physics
2013 P1 Q8, revised 2013 P1 Q14). The site draws them in a system font, and a PDF lacks them. sqa-serif Bold has no
heavier ± (`HEAVY_SIGNS`), so the old physics schemes' bold "±︀" (9 runs) show the plain one.

**The old schemes' outer margin is kept.** The maintainer decided (2026-10-14) that the pre-2013 physics schemes'
outer-margin question totals stay out with their column, and confirmed it on 2026-10-26. Nothing cuts them, so their
marking rows and header row still draw that column ([site/rendering.md](site/rendering.md#known-problems),
[converter/5_assembly.md](converter/5_assembly.md#scheme-frames)). The plan, a `course.json` setting per series that
any course can use: [../](../).

**Known faults in the run**, each documented where it bites:

- `convert --stages` without `export`, `structure` or `reset` empties the question's figure folder
  ([converter/run_and_tools.md](converter/run_and_tools.md#pitfalls));
- the measures cache does not stamp `site/fonts/metrics.json`, and the equation-style cache does not stamp the glyph
  names, the vocabulary, `course.json` or `outlines.json` ([converter/run_and_tools.md](converter/run_and_tools.md#caches-and-stamps));
- `explain.ts` does not start MathJax, so on a formula course its `reset` and `why` can differ from a run
  ([converter/run_and_tools.md](converter/run_and_tools.md#explain));
- a side whose only fault is a formula with brackets round nothing adds nothing to `why`, so it can be cleared unseen
  ([converter/6_checks.md](converter/6_checks.md#pitfalls));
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

## Classification

- Years without a part-by-part report or item statistics (2020, 2026 for some courses, most old papers) keep the
  model's challenging labels, which look too few against the reported years.
- Computing Science and the technologies have few non-routine marks. Whether their share should follow the reports'
  higher-tariff marks instead is open; it would be a relabelling by hand, not a run.
- `classify.py merge`, `report`, `compare` and `challenging` still read `"routine"` and `"challenging"` keys of
  `review.json` that nothing writes.

Details: [courses/classification.md](courses/classification.md#limits).

## Sources

- **Missing papers**: N5 Design and Manufacture 2016 (its Wayback Machine captures are cut short), AH Graphic
  Communication 2017, AH Design and Manufacture 2016-2019 (only their schemes were found).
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

- **From the maintainer's bug list:**
  - a long stated result (`given`) runs off the page, and a given holding LaTeX prints it raw
    ([site/pages.md](site/pages.md#known-problems));
  - lines typed into a marking row run off the page ([site/editor.md](site/editor.md#known-problems-and-gaps));
  - the formula editor stores nothing until Done, and a click outside it loses the change and leaves the page's keys
    dead ([site/editor.md](site/editor.md#known-problems-and-gaps)).
- **Others:**
  - a changed or new formula is not kept in the question's `maths`, so it is lost on reload, and a new one stops the
    question drawing ([site/editor.md](site/editor.md#known-problems-and-gaps));
  - a new written question of yours throws on its Marking scheme tab ([site/rendering.md](site/rendering.md#known-problems));
  - the "Off-spec" unit takes a unit colour in Higher Physics and AH Chemistry; it should always be grey
    ([site/pages.md](site/pages.md#known-problems));
  - choosing the "Off-spec" unit or one of its topics lists questions with the matching parts hidden; decided: it
    filters like any topic and replaces the Current course filter ([site/pages.md](site/pages.md#known-problems));
  - `scheme.js`, `fillSlots` and `ptGrid` read `ms_style` fields the converter never writes
    ([site/rendering.md](site/rendering.md#known-problems)).
- **Printed pages taller than the builder's page:** 67 parts and 17 marking blocks, single pages of older papers, run
  a little past the builder's page; each is to be edited by hand to take less room
  ([site/pages.md](site/pages.md#known-problems), listed by `node tests/builder-sweep.mjs`).
- **Chromium's print of a figure drawn through a mask** (the GC drawings' soft masks) adds a faint frame round it,
  and of a scheme's figure a hairline where its file has a stroke of no width; neither shows on screen or in Download
  PDF, which draws such a figure as a picture.
- **Not built**: no help ([site/overview.md](site/overview.md#stand-ins-and-gaps)); in the editor, drawing shapes and the other gaps in
  [site/editor.md](site/editor.md#known-problems-and-gaps).
- **Ticked drawn options** ("Identify the correct sectional plan by ticking (✓) a box") are answered on paper: the only
  answer given on screen is one letter.
