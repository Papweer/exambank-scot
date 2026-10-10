# Text conversion: known limitations for the model pass and the review

Things the automatic draft gets wrong or can only approximate, found in review, that were judged impractical to
fix in the heuristics without risking regressions elsewhere. The model pass (`tools/convert_prompt.md`) and the
reviewer should expect them; add new ones here with the question id, so the full run's review knows where to look.

| Where | What | Why it is left to the model / reviewer |
|---|---|---|
| Marking rows whose two columns line up a later point (e.g. `modern_2019_p2_q14` row d: "Resistivity of silicon is 11 … greater" set level with the guidance's second "Accept:") | The draft keeps the vertical offset as a `gap` on the block, measured in the original. The rendered columns differ in height (KaTeX fractions, wrapped lines), so the two points are close but not exactly level. | Exact cross-column alignment would need a layout model the block format does not have (a row of two cells per point). Acceptable as is; the model may adjust `gap` with `"keep": 1` when it is far off. |
| Working lines that exist only as an image in the PDF (e.g. `old_higher_2014_p1_q31` row c, the substitution line) | The text layer has no characters for the line, so the layer check reports the model's transcription as extra characters. | The model reads the line from the image and marks the row `review`; the check failure is expected and the row is a review item. |
| A brace spanning several lines of working in an old-format scheme that the draft crops as a figure (`brace-in-text` flag) | The lines inside the crop are repeated as text, or the brace loses its place. | The `brace` block covers the common shapes (a thin brace beside lines of text, with a label); the remaining cases are flagged for the model to restructure or mark `review`. |
| Sketch graphs that straddle two scheme columns | Cropped per column, so the graph is cut in two. | The column split is what makes the rest of the row readable; the model marks the row `review`. |
| Figure crops whose glyphs are wrong in the source font (a few 2015–2020 symbols with no Unicode name) | The crop shows the wrong character. | Nothing to transcribe: the figure is a crop by design; the reviewer notes it. |

The `review` bank (`tools/convert_banks.json`) holds the questions whose review found draft faults; its goldens
are the regression tests for the fixes below. Add a question there when a review finds a new fault.

Fixed in the draft rather than left to the model (for the record, 10 October 2026): multiple-choice options drawn
as a column of diagrams become one crop per option; a ½ whose bar touches the numerator's baseline is a fraction;
the text line above a fraction is not its numerator; a bracket on the line under a fraction is not in its
denominator; tall brackets are merged per scheme column, with a stretched glyph's middle from its box; ⁴₂He in
prose is one stacked run (the site right-aligns the indices); a rotated axis label is never prose; labels right of
a figure never set the text margin; drawings level with each other are one figure; "not to scale" is a caption;
a header keeps its own alignment over left-set cells; centring tolerates a little offset; the open corner of a
"which row" table is a `null` cell; values set apart along a line keep `\qquad`; bullets start their own line;
a value with a power in a table cell or prose is plain runs (only an index over another is stacked maths); the
space before a superscript goes; a prose numerator centred on its bar is a fraction; a bar over a letter is an
overline (mean velocity, `\bar{v}`); a 9pt numerator under a 12pt body forms its own line instead of becoming a
superscript; a mark on a line of its own stays separate; a trailing mark does not make a line right-set; a space
between runs goes to the unstyled neighbour; the Symbol font's bracket pieces are kept; a lead-in such as "Calculate:"
under a diagram was taken into the figure; the text column's right edge was the page's, so old papers' full lines
looked short and the next sentence became a new paragraph; a table inside a scheme column was lost (its rules were
read as the marking table's columns, and columns dropped every vertical rule); the gap above the block after a
fraction group was not measured; identical questions printed in both the old and the revised Higher of one year
were kept twice because the question number was part of the compared text.
