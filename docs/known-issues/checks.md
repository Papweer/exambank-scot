# Known issues: the checks

Stage 6 of the converter ([../converter/6_checks.md](../converter/6_checks.md#pitfalls)).

## What the checks miss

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
- Material a question's words name but it does not hold is unchecked.
- One paper marks finding is still to read: old Higher Chemistry 2010 P2 Q1, "marks 2, printed 4".
- Formula order and nesting are checked only as far as the level checks go.

## Flags and false alarms

- Flags are nearly all spacing: 1 content error in 206 judged. Content and spacing share the same reasons.
- A rule on a frame's edge, or a hairline, is cut or lost in the comparison's capture, which flags it as not drawn; the
  site draws it: a table's foot rule (23 frames), old Higher Mathematics 2014 Q9's 0.12 pt divider, the column rules of
  Higher History's scheme heads (21 questions). The other way, "a line drawn here is not printed" at a table's foot: the
  rule is on the paper, missing from the comparison's copy of the print (Higher Fashion and Textile Technology 2019). Not
  read one by one.
- An essay whose paper gives its mark only in a heading or rubric ("Each question is worth 25 marks", "SECTION 2 — 20
  marks") fails `marks` with "no marks in the paper": old AH History 2014's Part 1 (55), Higher Philosophy 2016 Q6 and Q7,
  old Higher History 2013–14's Paper 1 (84).
  The index reads the mark right; the check looks only beside the question.
- A hidden line counts: revised Higher Biology 2013 Q8's clipped hatching counts at full length.

## Verdicts

- Not every flagged side is judged, and each course's review is by hand. 2,974 side verdicts stand in 59 courses; every side
  flagged malformed has one.
- A verdict without a digest holds for the review server but is "unknown" to `verdicts.ts`.
