# Known issues: the website

## Not built or untried

- Practice's full exam with optional questions (Geography).
- The editor has no drawing of shapes, no editing of a drawing's paths, no Edit on Practice's views, and no way to save
  a bank question's fixes into the course's content.
- In the editor, untried: tapping a table's lines on a real tablet (12 px targets in short rows).

## Zoom

- A zoom in on a question narrower than its frame stays near its place at its size until it fills the frame, so the
  point under the pointer moves (`zmPlace`: the rule that ends a zoom out at that place works both ways).

## Load

- A question's page draws nothing until sqa-font's four faces are in (about 300 kB), so its first paint is 4.6 s under Lighthouse.
- The builder's and Practice's code is not loaded on demand (about 20 kB for a dozen functions).

## Drawing and printing

- Words under the highlighter turn brown: `.ink-hl`'s `mix-blend-mode: multiply` does nothing inside `.ink`'s own layer.
- A downloaded PDF and Chromium's print differ in hairlines Chromium draws and the screen does not.
- **Download PDF** leaves out typed Urdu and Chinese, with only a console warning: the PDF embeds the site's own fonts,
  which don't hold them (`pdf.js`).
- Characters no face holds draw in a browser's fallback font: [reading.md](reading.md#characters-and-fonts).
