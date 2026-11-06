# Known issues: courses

Course data ([../courses/adding_a_course.md](../courses/adding_a_course.md)).

## Hand fixes to make

- N5 Graphic Communication 2024 Q4: the scheme misprints "(vi)" labels (a `show` correction).
- N5 Graphic Communication 2016 Q4: "122" runs into its dimension line (a `track` correction).
- Higher Physics 2019 P2 Q3: the scheme ends where its print is cut off (a text override).

Formats: [../converter/5_assembly.md](../converter/5_assembly.md#corrections-and-text-overrides).

## Repeats

- 183 candidate pairs in 20 courses are printed again in a later paper but not merged in `identical.json`. Many are not copies:
  Classical Studies' stems repeat over other themes, N5 Media's Section 2 repeats its words over a new poster. Each needs checking
  against the printed pages before merging. Geography's repeats are not listed.
- The identical guard has no option or figure test, so options that are graphs or structures, and editorial changes ("sulphur",
  "sulfur"), still need the eye check.

## Questions the served sheets do not answer

- AH Physics' data sheet is cut from 2026's paper: 4 questions need Moon or Mars rows it lacks.
- Old Higher and old AH Physics were sat with the 2008 booklet, whose relationships the served sheets lack (27 questions).
- Chemistry's older booklets change answers: 17 questions get another value, need a removed table, or cite a moved page. Old
  Higher 2011 Q32's key matches no option under the served values.
- Higher Engineering Science 2018 Q9 and 2019 Q8 rely on the old booklet's "op-amp saturates at 85% of Vcc".
