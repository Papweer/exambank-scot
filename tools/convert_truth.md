# Preparing a truth file

A truth file (`tools/convert/truth/<id>.json`) is the exact conversion of one question, used to score the automatic
draft. It must match the printed original, not what any tool produced. It starts as a copy of the model's answer
(`python tools/convert_truth.py init <id>`), which is usually close but has errors the review found: missing or extra
spaces, wrong paragraph breaks, wrong centring, misplaced marks, script offsets, maths duplicated as text, figures
split or merged wrongly.

## Procedure for one question

1. Look at every original image: `tools/convert/png/<id>/<piece>-<n>.png` for the question pieces and
   `ms-<row>-<n>.png` for the marking rows (rendered at 110 dpi from the regions in the draft).
2. Read the truth file and `python tools/convert_truth.py inspect <id>`, which lists every text span of each region
   with its baseline y, x-range, font and size, and every drawing with its box, in PDF points. Use it to settle
   spaces, fonts (italic, bold, Symbol), sizes (a smaller raised or lowered span is a script) and figure boxes.
3. Correct the blocks so that they say exactly what the original prints, piece by piece and row by row. The
   conventions are those of `tools/convert_prompt.md` (block types, runs, maths, marks, options, tables, braces),
   with the differences below.
4. Run `python tools/convert_truth.py check <id>` and fix what it reports. A report of characters not in the text
   layer is correct only for text the PDF draws as an image or in a figure; say so in `notes`.
5. Set `"status": "checked"`. Put anything you could not settle in `"notes"`.

## What the truth records

- **Text.** Every character, space and punctuation mark as printed. One space between words; none before a
  superscript or subscript. The paper's own decimal point (· or .), minus sign (−) and multiplication sign (×).
- **Styles.** `b`, `i`, `u`, `sup`, `sub` exactly as printed. Italic comes from an italic font (Times italic
  variables, italic words); never from guessing.
- **Paragraphs.** One `p` block per printed paragraph. A new printed line that starts a new sentence or item is a new
  block; a line that only wraps is not.
- **Maths.** Display maths (a formula on its own line, working in a scheme) is a `math` block; an inline variable
  is runs as in convert_prompt.md. Each mark at the end of a working line is `\quad (1)` in the line.
- **Layout.** `align` where a line or cell is centred or right-set. `indent` only for a clearly indented line
  (approximate points are fine). Leave `gap` out unless the original shows a clear extra space above a block; then
  give an approximate value in points.
- **Values set apart along a line** (a row of readings, no rules): one `p` block with a tab character between the
  values and `"stops"` = where each value after a tab starts, in points from the line's start, e.g.
  `{"t": "p", "runs": [{"s": "14·0°\t13·5°\t14·5°"}], "indent": 28, "stops": [69.4, 138.8]}`.
  The same form aligns a word with the lines below it ("where:" then *F* at the indent the next lines start at):
  `{"t": "p", "runs": [{"s": "where:\t"}, {"s": "F", "i": 1}, {"s": " is the force ..."}], "stops": [51]}`, the next
  lines with `"indent": 51`. (Older truth files give `"tab"`, the distance between even stops; it still renders.)
- **Figures.** One `fig` block per figure, with `page` and `box` = [x0, y0, x1, y1] in PDF points covering all of
  the drawing and its labels (axis titles, values, "not to scale"). Take the box from the drawing and span
  coordinates of `inspect`; a few points either way does not matter. A figure's labels are not repeated as text.
  `file`, `w`, `h` may stay from the starting copy or be dropped; they are not scored.
- **Tables.** `rows` with each cell's blocks and `align`; `colw` / `rowh` may stay as they are (not scored).
- **Marking rows.** `answer`, `mark`, `guidance` as in convert_prompt.md.
- **Marks** (in marking rows) are standardised whatever the scheme prints: bold and bracketed, `{"s": "(½)", "b": 1}`
  as the last run of a paragraph (with a space before it), `\quad (1)` at the end of a line of maths, `(1 or 0)` for
  "1 or 0". `convert_common.standard_marks` applies this; the draft uses the same function.
  A mark printed inside a line of working (over a fraction, before "(× 100)") stays where it is, as
  `\textbf{(½)}` in the LaTeX.
- **Numbered statements** (I, II, III each followed by a statement, the numerals right-aligned in a column): one
  `{"t": "list", "items": [["I", [blocks]], ["II", [blocks]], ...]}` block; the label is the numeral alone and the
  statement's blocks hold the rest of its text.
- **Options set side by side**: `"cols": 2` on the `opts` block (A, B, C down the first column), with
  `"flow": "row"` when A and B share a row.

Do not add `notes` or `review` keys inside pieces; use the top-level `"notes"`.
