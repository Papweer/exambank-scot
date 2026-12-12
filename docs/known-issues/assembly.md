# Known issues: assembly

Stage 5 of the converter ([../converter/5_assembly.md](../converter/5_assembly.md#pitfalls)). Spacing, mostly: nothing here
is a misreading.

## Re-set text

- A justified text's width collapses to its last line's room: 2,889 lines draw 2 pt or more short. Measuring by the spread
  lines' rooms took eight courses to 1, but opened 54 sides in the old Biology and Geography papers, cause not traced.
- Re-broken paragraphs stay justified.
- In old Times schemes a wide gap halfway between two sums of spaces takes one word space: old Higher Physics 2012 Q27, 4.6 pt
  short. Three sides of old Higher Physics' Times schemes show a word off the one before (2007 Q24, 2008 Q26, 2011 Q30), not
  traced.
- Old Higher Business Management's passages overlap a figure in about 4 places, flagged on each of their questions (73).
- Higher Engineering Science 2022 Q6: a tight line whose spaces close 2.7 pt. Nothing collides.
- A small text printed beside a line off its baseline is drawn 1 to 3.4 pt off where printed: old Higher Mathematics'
  step marks beside a cross printed as a letter X (2011 P2 Q4's "•⁷", 2007 P2 Q8), commas after a formula (2019 P2 Q10,
  old 2010 P2 Q6), old Higher 2014 P1 Q10's "→", AH Physics 2008 Q3's subscript "max". Not visible without the print;
  the comparison flags each against what is printed beside it.

## Spacing not traced

- About 261 flagged house lines whose letters are exact; 441 overlaps with figures, which may not meet in ink; `.....` at
  −0.82 pt a dot (Higher Human Biology 2018); `C–C` (N5 Chemistry 2024); `3′` (Higher Biology 2022); coordinates (Higher
  Mathematics 2024).
- Formula place misses are along the line and in width, hardly ever in level, and drawn narrower about three times as often
  as wider: digits and closing brackets carry it.
- French's apostrophe and accent pairs ("’A", "’e", "’à", "L’", "Té") set wider than printed (`spacing` 236, `layout`
  192): `sqa-font` has no kerning for them until it is rebuilt with French's papers in its scan.
- Papers printed partly kerned: Higher Care 23, Higher Sociology 10, AH Business Management 20 (2024's and 2026's schemes).

## Single questions

- Revised AH Physics 2013 Q11: re-set text 1.2 pt into its figure.
- Old Higher Geography 2013 P2 Q3: "Mississippi", set a little wider, runs past its room into the next map.
- Old Higher Geography's schemes: "–" up to 4.3 pt left (6 questions). Higher 2016 P1 Q1's "°N" 7.3 pt right.
- N5 History 2016's paper: words up to 2 pt left (22 questions).
- Higher History: sources' lines 3.6 pt along (20 questions).
- Old AH History 2014: its sources in another face (10).
- Old Higher Mathematics' typed working (2010 P2 Q6, 2011 P2 Q6): Times text with its root and "sin" a formula. Reads right.
- AH Statistics 2025 P2 Q3's scheme: a tall brace touches the "P" beside it.
- Higher Mathematics 2019 MS Q11: the table's bottom rule runs through the "Ignore incorrect" bubble. The site draws rules above
  every figure, and here the print paints the bubble's white over the rule. Wants a figure marked as painted over rules.
- AH Physics 2008 Q8's `F(E)`: the F is a separate text run at full size.
- N5 Philosophy 2019 Q2's `layout` and Higher PE 2016 Q3's `layout` are not traced.
- AH Business Management 2025 Q1's scheme line "the information from the case study." set 1.2 pt narrower, and 2016 Q6's
  first line 0.6 pt wider (`layout`), not traced.
- N5 Applications: 2019 P1 Q10's bars, 2017 P2 Q7's lost "2".
