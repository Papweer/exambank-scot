# Known issues: the checks

Stage 6 of the converter ([../converter/6_checks.md](../converter/6_checks.md#pitfalls)).

## Open

**What the checks miss**

- **No check verifies what a formula says.** Through real compares, a changed digit is flagged 13 times in 102, a raised digit
  3 in 34, minus to plus 0 in 66, a letter 50 in 89. Ink is explained by anything nearby, and a misreading changes
  the tree and the LaTeX together. A narrow reason does catch a glyph printed as a script and set on its line. Wants an identity
  check glyph by glyph.
- The papers' `/Formula` alt text is the only truth set for formulas, and it is unused. It reaches 388 of 44,036 formulas, none
  in a scheme.
- The maths check compares the tree with itself, so structural misreadings show only as maths-place.
- A side with no review reason can still be wrong. Left: a ruled answer box lost; a header rule not under its titles; a margin
  rule inside a region; a scheme question starting under a rule short of its first column; a line taken as answer space (a
  lamp's wire, a graph's grid line).
- Text re-set in another face is nearly unchecked: a changed digit is flagged 0 of 28.
- Mark texts carry no printed letters, so nothing checks their letters.
- Scheme words lost by a short region raise no reason: 9 of 9 seeded cuts stayed green.
- One paper marks finding is still to read: old Higher Chemistry 2010 P2 Q1, "marks 2, printed 4".
- Material a question's words name but it does not hold is unchecked. The review page cannot catch a region given to the wrong
  question.
- Formula order and nesting are checked only as far as the level checks go.

**Flags and false alarms**

- Flags are nearly all spacing: 1 content error in 206 judged. Content and spacing share the same reasons.
- "A line drawn here is not printed" at a table's foot: the rule is on the paper, missing from the comparison's copy of the
  print. Higher and N5 Fashion and Textile Technology, N5 Art and Design, Higher Philosophy and Higher Art and Design, as far as
  read. Short pairs at a row's foot: N5 Modern Studies, N5 Business Management, N5 RMPS, AH Economics.
- A hidden line counts: old Higher Biology 2009 P2 Q2's label backing covers a grid line in print, and revised Higher Biology 2013
  Q8's clipped hatching counts at full length.
- Old AH Biology 2007 P3 Q2's scheme: a restored border 0.1 pt under a descender.
- "Printed thick, drawn thin" in N5 Health and Food Technology 2014 Q1 is right: the header's rule stands on the table's only on
  the paper.

**Verdicts**

- Not every flagged side is judged, and each course's review is by hand. 2,974 side verdicts stand in 59 courses; every side
  flagged malformed has one.
- A verdict without a digest holds for the review server but is "unknown" to `verdicts.ts`.

## Left on purpose

- The comparison's Trebuchet MS exemption stays: lines drawn in sqa-scheme are not judged along. Judged like the rest, N5 and
  Higher Mathematics and Higher History's misses of 0.25 pt or more go from 382 to 26,613, with no gap to set a limit in.
- When the side digest grows, every verdict turns "changed" once and is reviewed again. There is no re-stamp tool.
- AH Chemistry 2015 P2 Q1: the lines check flags three table rules where the grid moves a table over a figure 1.91 pt.
- Higher PE 2023 Q1's `cell` and a small raised "1" in Higher Art and Design's captions are as printed.
