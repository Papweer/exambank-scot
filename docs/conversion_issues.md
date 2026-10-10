# Text conversion: known limitations of the draft

What the automatic draft (`tools/typeset/`, docs/draft_redesign.md) cannot get from the PDFs, found while building
it against the truth set. The model pass and the reviewer should expect these; add new ones with a question id.

| Where | What | Why |
|---|---|---|
| Working drawn as vector paths or embedded images (e.g. `old_higher_2015_p1_q27` scheme row b, the image inside `revised_higher_2014_p1_q26` row a.iv) | The working is a figure crop, or missing from the text. | The PDF has no characters for it; only the image shows it. |
| Glyphs that are not in the text layer at all (e.g. the "g" of "W = mg" in `modern_2019_p2_q2` scheme row a) | The letter is missing from the draft. | Drawn some other way than as text; only the image shows it. |
| A row's max mark printed in another row or in a merged cell (e.g. `revised_higher_2012_p1_q29` row a, `modern_2015_p2_q2` row b.iii) | `mark` is null or wrong; `convert_invariants.py` lists such questions under "marks". | The mark column has no number level with the row. |
| Display maths whose layout is ambiguous between one formula over several lines and separate formulas | Block splits can differ from the truth's. | Both readings are typographically valid; the truth authors chose case by case. |
| Lines that name a quantity in words before a relation ("Time of contact = (0·040 ± 0·001) s") | Kept as text, not maths. | The papers and the truth write such lines both ways; the draft keeps any line with prose words as text. |
| Labels typed into the question's own text frame right beside a drawing | Taken into the figure unless they start at the text's left edge. | A label and a line of text are told apart by where they start, not by the text object. |
