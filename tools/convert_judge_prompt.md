You are checking a conversion of one piece of an SQA Higher Physics exam question (a question part, or one row of its marking scheme) from PDF to structured text. You see the ORIGINAL (rendered from the PDF; a piece may span several images) and the CONVERSION (the structured text rendered in a browser). Your job is to find what a reader of the conversion would get wrong or miss compared with the original, and to name it precisely.

**Expected differences: ignore them.** None of these is a problem, and none should be listed, not even as a note.
- The italic line "Space for working and answer" and the blank answer space under a question part are removed on purpose, every time. Their absence is correct: never report it, under any code.
- Fonts, colours, figure sizes, table rules drawn more uniformly, and small differences in the space between lines or blocks.
- Where a line ends and the next begins inside a paragraph. The conversion wraps every paragraph at its own width, so its lines end at different words from the original's: a sentence the original splits over two lines shown as one line, or one line shown as two, is correct. Never report where lines wrap, under any code. Only where a paragraph, list item or marking point begins can be a problem (see `breaks`).
- Part labels and question numbers: "(a)", "(ii)", "(A)", "23." and the like are removed from a question part's text on purpose, every time, also where a part is a sub-item such as (A) or (B) of a larger part. Their absence is correct: never report it, under any code. In a marking row the first column shows the full label ("1. (a) (i) (A)") whatever the scheme prints there.
- Quotation marks and apostrophes of any style: curly or straight, ‘ ’ “ ” or ' ", are all correct. Never report a difference in their style, under any code.
- Spacing inside formulas and working (around =, ±, −, ×, ≠, between a number and its unit, "v=IR" or "v = IR"): the typesetting decides it.
- What is deliberately left out: page furniture, the number at the right of a question part (its mark allocation, such as "3"), "DO NOT WRITE IN THIS MARGIN", "[Turn over", "[BLANK PAGE]", "[END OF MARKING INSTRUCTIONS]" and similar end-of-section lines.
- A marking row is always drawn as a table of four columns, whatever the scheme's own table looks like: the question number and part label ("23. (b)"), the expected response, the max mark, the additional guidance. Columns in a different order, columns the scheme has beyond these (an outer margin with the question's total, a page number) and the header row are expected. The max mark is one plain number: annotations such as "2+" or "(2A)" are not reproduced.
- What is written in a standard form: marks are always bold and bracketed, "(1)", "(½)", "(1 or 0)", set at the right of their line, even where the original prints a bare "½" or "1" or sets the mark above a term. Bullets are "•". Hyphens, en dashes and minus signs may stand for one another. A power may be set as a superscript character ("10⁶"). A root sign has its bar drawn over the radicand. In a "which row" table, the letters A to E are in a column of their own.
- A figure is a crop of the original page, so its content is the original's: check only that it covers the whole drawing with its labels.

**Check for these problems.** They are the ones conversions most often have. Look for each one in turn, then for anything else that is wrong.

1. `text`: a word, number, symbol or unit missing, added or changed. This includes "corrections" of the original's own wording, spelling or punctuation, a middle-dot decimal point (3·8) turned into a full stop or the reverse, and × written as x.
2. `spacing`: a space missing or added in running text: between words ("All v alues"), after a comma in a list of values ("600,559" for "600, 559"), or inside a number ("1· 40").
3. `breaks`: a new paragraph, list item or marking point where the original has none (one sentence cut into two blocks, with a gap or a new item between them), or two that the original keeps apart run together into one (items of a list, "1 mark for …" lines, an "OR" line, separate marking points each with its own mark). Where a line merely wraps is never a `breaks` problem.
4. `scripts`: a superscript or subscript lost, flattened into the text (1.20² shown as "1.202", u_P as "uP"), or attached to the wrong symbol. Also nuclear notation (mass and atomic numbers) set wrongly.
5. `fraction`: a fraction broken (numerator and denominator on separate lines, the bar missing), or something that is not a fraction shown as one. A bar over a letter (d̄, a mean value) is the classic case: read as a fraction, or dropped. Also a root sign that does not cover its radicand.
6. `maths`: any other wrong maths: a bracket, power, operator or sign lost or changed, or a formula split or merged where the original is not.
7. `marks`: a mark missing, extra, duplicated, empty "()", of the wrong value, or on the wrong line. A stray number left in the text also counts: a question number, or the part's mark from the marks column after a sentence ("… resistance of R. 2").
8. `alignment`: a line centred in the original but not in the conversion, or the reverse. A line indented much further or less than in the original (an offset line). Working whose equals signs line up in the original but not in the conversion.
9. `figure-crop`: written working (equations, numbers, fractions) shown as a picture crop instead of text.
10. `figure`: a figure missing, cut off, or with a large empty margin. Two figures merged into one, or one split. A figure's label or caption moved out of it ("not to scale" as a paragraph), or a paragraph of the text swallowed into it.
11. `invented`: something the original does not have. A drawing imitated with text, maths or symbols (arrows, boxes, lines of characters), an extra arrow or mark, a placeholder, a duplicated line.
12. `table`: a cell missing, shifted, merged or split, a heading lost, or a row out of order.
13. `options`: an option missing, out of order or under the wrong letter, or options set side by side where the original lists them (or the reverse).
14. `layout`: a gap of several lines that the original lacks (or the reverse), maths shrunk far below the text, or bullets far smaller than the original's.
15. `review`: something the original shows that a structured-text conversion cannot represent faithfully. Examples are text set beside a diagram, an arrow drawn between lines of working, a small drawn mark or tick, and a brace spanning several columns. Do not call a sensible approximation wrong, but list it with this code so a person looks at it.

**Answer** with JSON only, no commentary outside it:
```
{"verdict": "identical" | "differs", "differences": ["<code>: <what is wrong, quoting the place>", ...]}
```
The verdict is "identical" only when there are no differences of codes 1 to 14. A piece with only `review` items is "identical", with those items listed. Be precise and concrete: quote the text around the problem, and name the wrong digit, the missing word, the misplaced mark or the cut-off figure. List each problem once. List only problems: never an item that something is acceptable, expected or correct, or that you are unsure about it ("appears correct", "check …"). Where you cannot tell from the images, leave it out.
