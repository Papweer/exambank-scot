# Known issues: the index

Stage 2 of the converter ([../converter/2_index.md](../converter/2_index.md#pitfalls)).

- The layout rules (where Paper 2 starts, the MARKS column, two-column multiple choice, label ranges, scheme headings) are
  tuned on the courses already in. A new subject's first papers will need general changes.
- Unruled schemes' trailing rows go to the next part: old Higher Business Management 2007 Q2 (e), old Higher Geography 2010
  Q3 (b), revised Higher Physics 2012 Q27 (c), N5 Engineering Science 2014 Q16 (b)(ii). Cause not traced.
- A number's rule where a page prints no "Question" header: the top word of an unnumbered part can be taken for the
  question's number (AH 2024 Q1, Higher 2026 Q4). Others may exist.
- A block heading inside a restatement's row stays text: old Higher Mathematics 2012 P2 Q5's "5(a)".
- Old AH Biology 2013 Q8's points (a)-(c) have no place in the part tree: each alternative is marked whole.
- Worksheets keep "[Turn over" and "[END OF WORKSHEETS]": harmless in Practice, but the second can fall mid-booklet in a
  built paper.
- Marking types: AH Classical Studies 2018 reads two of four and 2019 three; 2017 Q12's row gives none. Each row still
  prints its guidance.
- Principles by type: N5 Geography links 193 of 200 questions, Higher 151 of 162. Old Higher Geography 2014-15's are not
  read; AH History 2022 prints none.
- Contexts are recorded only in papers with part headings.
- Old AH History 2014's scheme regions run on past a field's last question into the title printed before the next part
  of the scheme: each field's Q5 essay and Field 10's last source question end in a field's title.
- A question ends at the next part's heading even where its mark is printed level with that heading: Higher History
  2021 Paper 1 Q32's "22" (its marks set by hand, `index_overrides.json`; the converter's marks check failing, and
  coverage's for the other questions on its page, the "22" in none).
