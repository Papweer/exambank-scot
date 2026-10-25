# Known issues

Problems found and left for later, so they are not forgotten. Remove an entry when it is fixed.

The conversion is the TypeScript pipeline's (`docs/converter.md`). What it flags per question is on the review page
(its checks and the comparison, the "malformed" filter first); what was found while building each stage, and what was
left on purpose, is in the "Found while building" lists of `docs/rewrite/design/`. This file keeps the issues that
are not one question's flag: data, sources, the site, and the converter's known open classes. (The Python converter's
list went with it on 2026-10-25; `git show 53bf00a29:docs/known_issues.md` has it.)

## Classification data

- **The marks of 43 split sub-parts were never checked (Higher Physics).** The (A)-(D) split generator (removed with
  the old conversion) gave 43 sub-parts in 15 papers their marks, flagged `"review": "split"` in the old `parts_meta/`
  (`git show ad49f77a:courses/higher-physics/parts_meta/<paper>.json`); `classification/<paper>.json` carries those
  marks on. Each needs checking against its scheme.

## The index

- **Two index files differ from the committed ones** (found 2026-10-25, the same with the code before that day's
  changes; no part tree changes, not written): AH Mathematics modern_2019 (Q1's text now holds the outline characters
  accepted in `outlines.json`) and AH Physics old_ah_2010 (Q4 gains a region on page 9 starting above the page, y −9.32:
  likely a bug). Look at the second before writing either.
- **Schemes whose marks slots are not found for some parts**, and two AH Mathematics parts' marks (old 2009 Q13, 2010
  Q16).

## The converter (open classes)

Per course in the last full run (2026-10-25, the cut-over's, then the courses whose hand fixes were cut), formula
findings / questions failing the maths stage / malformed sides: AH Mathematics 1,028 / 278 / 4, AH Physics 447 / 192 /
9, Higher Physics 231 / 155 / 5, N5 Physics 75 / 54 / 0, AH Chemistry 94 / 49 / 14, Higher Chemistry 95 / 60 / 4, N5
Chemistry 63 / 36 / 6 (the chemistry courses' malformed sides include the five multiple-choice questions whose options
are not found, below). Every course: 7,568 paper and scheme sides, 2,399 cleared by the comparison, 2,170 failing a
check, 46 malformed; none reviewed (the user's verdicts and hand fixes were cut on 2026-10-25, to be done again: N5
Graphic Communication 2024 Q4's misprinted "(vi)" labels and 2016 Q4's "122" running into its dimension line are
flagged again, Higher Physics 2019 P2 Q3's scheme ends where its print is cut off).

- **Left alone on purpose** (`stage3-formulas.md` 8.28): labels and texts in another face placed a few points off
  their marks (hand-lettered notes on ruled lines, a map's "north"); re-set old papers' structural formulae and
  fractions set as text over a line; formulas drawn taller than their cells (AH Physics 2025 Q16); split fractions
  whose parts are separate texts; a printed fraction missing its denominator (old AH Physics 2011 Q7); texts whose
  font box but not ink leaves its cell; a bitmap degree sign no reading matched (AH Mathematics 2026 P2 Q14).
- **The old AH Mathematics schemes** (the maintainer's review, 2026-10-25): formula looks inside formulas (a
  summation run into the fraction below, 2011 Q8; derivatives merged, 2010 Q13), re-set overlaps where a formula at
  its printed size is wider than its print (2014 Q13), the maintainer's rule and line notes (2012 Q1, Q3, Q7).
- **The Python converter's paid formula readings are set aside** (`maths_model.json`, read by nothing; its hand
  readings were deleted 2026-10-25). What they gave, MathType's piles of working among it, is read by rule
  (`pipeline/maths/constructs.ts`) or flagged on the review page.

## Sources

- **Missing papers:** N5 Design and Manufacture 2016 (its Wayback captures cut short), AH Graphic Communication 2017,
  AH Design and Manufacture 2016-2019 (only their schemes found).
- **Course reports before 2022** for most courses (the Wayback Machine was unreachable); none older found for Graphic
  Communication; Computing Science's N5 2016-2019 prose reports not read into `reports/prose.json`. Papers without a
  part-by-part report or item statistics keep the model's challenging labels.
- **The Chemistry data booklet's older editions** (before June 2021) are not in the bank: papers up to 2020 were sat
  with the 2008 or 2014 editions; Practice notes the difference beside them (course.json `older`). A fix: the older
  editions as sheets of their own, each paper naming its own.

## The site

- **The Graphic Communication courses' paper files are the heaviest** (12-15 MB each course compressed): their renders
  drawn at the site's density, 8/3 px/pt (`pipeline/render/pictures.ts` `SITE_PX`), where the Python site's were
  2 px/pt, 20-40% lighter.
- **Five multiple-choice questions have no options found** (their answer not boxed): AH Chemistry 2017 Q28 and N5
  Chemistry 2016 Q1 (the first letter read into its line), revised Higher Chemistry 2014 Q22 (letters labelling a
  graph's curves), N5 Chemistry 2019 Q16 and AH Chemistry 2024 Q25 (options in a table among carbon atoms' C); the
  structure check flags them.
- **Ticked drawn options** ("Identify the correct sectional plan by ticking (✓) a box") are answered on paper: no
  ticking on screen.
