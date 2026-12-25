# Known issues: the checks

Stage 6 of the converter ([../converter/6_checks.md](../converter/6_checks.md#pitfalls)).

## What the checks miss

- **No check verifies what a formula says.** Through real compares, a changed digit is flagged 13 times in 102, a raised digit
  3 in 34, minus to plus 0 in 66, a letter 50 in 89. Ink is explained by anything nearby, and a misreading changes
  the tree and the LaTeX together. A narrow reason does catch a glyph printed as a script and set on its line. Wants an identity
  check glyph by glyph.
- The papers' `/Formula` alt text is the only truth set for formulas, and it is unused. It covers few formulas,
  most of them on AH Mathematics of Mechanics and AH Physics papers, and hardly any in schemes (Higher Engineering Science
  2025 has some).
- The maths check compares the tree with itself, so structural misreadings show only as maths-place.
- A side with no review reason can still be wrong. Left: a ruled answer box lost; a header rule not under its titles; a margin
  rule inside a region; a scheme question starting under a rule short of its first column; a line taken as answer space (a
  lamp's wire, a graph's grid line).
- Text re-set in another face is nearly unchecked: a changed digit is flagged 0 of 28.
- Mark texts carry no printed letters, so nothing checks their letters.
- Scheme words lost by a short region raise no reason: 9 of 9 seeded cuts stayed green.
- Material a question's words name but it does not hold is unchecked.
- Formula order and nesting are checked only as far as the level checks go.

## Flags and false alarms

- Flags are nearly all spacing: 1 content error in 206 judged. Content and spacing share the same reasons.
- A rule on a frame's edge, or a hairline, is cut or lost in the comparison's capture, which flags it as not drawn; the
  site draws it: a table's foot rule (23 frames), old Higher Mathematics 2014 Q9's 0.12 pt divider, the column rules of
  Higher History's scheme heads (61 questions). The other way, "a line drawn here is not printed" at a table's foot: the
  rule is on the paper, missing from the comparison's copy of the print (Higher Fashion and Textile Technology 2019). Not
  read one by one.
- The essays' first comparison: a word drawn unlike its print by 7 to 12 px at a "g" or a "1" (AH Business Management 20,
  AH History 16, Higher Philosophy 14, Higher History 8 questions); a Word table's rules drawn where the comparison's
  print has none (old Higher History 2013-14's Paper 1, Higher Sociology 2018 Q5, 2019 Q8 and 2023 Q6, AH Classical
  Studies 3, 20 questions in all). Not read one by one.
- A word is flagged for the tails of letters on the line above it, which sit elsewhere in the site's font: "points" and
  "comments" in the general principles of Higher Health and Food Technology 2017 (4 questions).
- A picture is flagged for a rule printed along its top edge that belongs to what's above it: N5 Spanish 2014 Paper 2 Q1's
  header, under the foot rule of the previous page's table.
- A patched text's letters are paired with its print's one for one, so a letter taken out fails every word after it:
  AH History 2024 Q26, Q44 and Q61, whose scheme prints "Evidence" after an "E" its cell clips to a sliver.
- A hidden line counts: revised Higher Biology 2013 Q8's clipped hatching counts at full length.
- A label that opens with its question's number loses that digit before `slots` compares it (`unnumbered` in
  `compare/edges.ts`), so a scheme numbered by sense unit fails on right labels: in the Latin translations' Question 1,
  "1." reads as "." and "10" to "19" as "0" to "9" (AH Latin 2023 Paper 2).
- `slots` flags a label the scheme misprints where the site shows the right one: old AH Chemistry 2015 Q1 (b)(ii), printed
  "i".
- `slots` leaves out marks printed several to a line, so the question's total looks wrong: old AH Mathematics of Mechanics
  2009 Paper 2 Q6's "2,3" and "4", old AH Mathematics 2009 Q12's "1,1".
- `foreign` takes a quarter of a year for a question's number: "(Q4 2019)" in AH Modern Studies 2022 Q24.

## Verdicts

- Not every flagged side is judged, and each course's review is by hand. Every side flagged malformed has a verdict.
