# Known issues: the index

Stage 2 of the converter ([../converter/2_index.md](../converter/2_index.md#pitfalls)).

## Open

- The layout rules (where Paper 2 starts, the MARKS column, two-column multiple choice, label ranges, scheme headings) are
  tuned on the courses already in. A new subject's first papers will need general changes.
- Unruled schemes' trailing rows go to the next part: old Higher Business Management 2007 Q2 (e), old Higher Geography 2010
  Q3 (b), revised Higher Physics 2012 Q27 (c), N5 Engineering Science 2014 Q16 (b)(ii). Cause not traced.
- Schemes can end on the next question's heading: Higher Biology (6, such as old 2008 P2 Q14), Higher Geography (old 2014
  P1 Q5). To be counted again.
- A number's rule where a page prints no "Question" header: the top word of an unnumbered part can be taken for the
  question's number (AH 2024 Q1, Higher 2026 Q4). Others may exist.
- A block heading inside a restatement's row stays text: old Higher Mathematics 2012 P2 Q5's "5(a)".
- Old Higher Mathematics prints one mark for a group of sub-parts: five parts have no marking row of their own (2010 P1
  Q23 (c)(i), 2010 P2 Q2 (b)(i), 2011 P1 Q22 (c)(ii), 2012 P1 Q21 (a)(i), 2014 P1 Q21 (b)). Marks and labels are right.
- Marks not found: old Higher Physics' schemes (2013 Q27 and Q31, 2014 Q23, 2015 Q26), old AH Mathematics (2009 Q13 (i),
  2010 Q16 (a)), Higher Geography 2017 Q12 (its "10" off the column).
- Multiple-choice options not found: AH Chemistry 2017 Q28 and 2024 Q25, N5 Chemistry 2016 Q1. Practice still offers the
  letters; the answer's letter prints under the question instead of boxed.
- Old AH Biology 2013 Q8's points (a)-(c) have no place in the part tree: each alternative is marked whole.
- Worksheets keep "[Turn over" and "[END OF WORKSHEETS]": harmless in Practice, but the second can fall mid-booklet in a
  built paper.
- 60 committed index files' question text differs from what the index code makes now (diagram labels in or out). The facts
  match; index them again when an index change next lands.
- Marking types: AH Classical Studies 2018 reads two of four and 2019 three; 2017 Q12's row gives none. Each row still
  prints its guidance.
- Principles by type: N5 Geography links 193 of 200 questions, Higher 151 of 162. Old Higher Geography 2014-15's are not
  read; AH History 2022 prints none.
- Contexts are recorded only in papers with part headings.

## Left on purpose

- Marks and totals columns are measured in more than one place, and the margin column keeps its special cases: the work
  would change no output.
- `scheme_columns`: a max-mark column titled otherwise ("Inner Margin", "Margin"), and a middle column left out, are built
  only when a course needs them.
- The bold-digit rule for formulas would need the index's marks passed to the structure stage.
