# Known issues: the website

## Not built or untried

- The editor has no drawing of shapes, no editing of a drawing's paths, no Edit on Practice's views, and no way to save
  a bank question's fixes into the course's content.
- A question's table row made taller by hand shrinks to its text when a cell in it is typed in, such as Higher Physics
  2026 P2 Q6 (a)(ii)'s first row: its least height is the printed one (`edRowSpace`).
- Words typed on the end of a short printed text wrap in a narrow column, such as option B of Higher Physics 2026 P1 Q1:
  the text is only as wide as its printed words.
- In the editor, untried: tapping a table's lines on a real tablet (12 px targets in short rows).

## Zoom

- A zoom in on a question narrower than its frame stays near its place at its size until it fills the frame, so the
  point under the pointer moves (`zmPlace`: the rule that ends a zoom out at that place works both ways).

## Search

- Printed Urdu can't be searched, such as "والدین" in N5 Urdu 2026 Q1's passage: the papers hold it as pictures.

## Passages

- "Re-read lines 1–6" highlights no lines of the passage in Higher and Advanced Higher Chinese or in Higher Urdu, such
  as AH Mandarin (Simplified) 2026 Q1.

## Load

- A question's page draws nothing until sqa-font's four faces are in (about 300 kB), so its first paint is 4.6 s under Lighthouse.
- The builder's and Practice's code is not loaded on demand (about 20 kB for a dozen functions).

## Drawing and printing

- Words under the highlighter turn brown: `.ink-hl`'s `mix-blend-mode: multiply` does nothing inside `.ink`'s own layer.
- A downloaded PDF and Chromium's print differ in hairlines Chromium draws and the screen does not.
- Typed Urdu and Chinese can't be selected or searched in a downloaded PDF: they're pictures (`pdfWords`).
- Rare Chinese characters, such as 觼 and 鑤, are in neither of the site's Chinese fonts, so they draw in the device's
  own. About 40 of them are in the standard sets (GB 2312 and Big5's first level).
- Characters no face holds draw in a browser's fallback font: [reading.md](reading.md#characters-and-fonts).
- What follows an answer line typed as underscores can draw over it, and a justified one starts too far right (28
  questions: old Higher Biology 2009 P2 Q10, N5 Computing Science 2023 Q19). `without_notes()` in `site/build.py` drops
  "_" from the fonts' widths as if it were a note.
