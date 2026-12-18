# Known issues: the website

## Not built or untried

- Practice's full exam with optional questions (Geography).
- The editor has no drawing of shapes, no editing of a drawing's paths, no Edit on Practice's views, and no way to save
  a bank question's fixes into the course's content.
- In the editor, untried: tapping a table's lines on a real tablet (12 px targets in short rows).
- On a short wide screen, a question's page has no compacted title bar: the crumb, title and tabs take room from the
  question's frame.
- On an iPad, untried: GPU memory with a long question zoomed to 600 %, and how sharp it is once `will-change` goes.

## Zoom

- Practice's paper all at once, and the question its results open (`showQ`), still have the page or the window
  scroll the questions: a zoomed question there scrolls in its own frame, as tall as the question at its size, inside a
  scrolling page, so there are two scroll bars and a scroll may go to either.
- A zoom in on a question narrower than its frame stays near its place at its size until it fills the frame, so the
  point under the pointer moves (`zmPlace`: the rule that ends a zoom out at that place works both ways).

## Load

- A question's page draws nothing until sqa-font's four faces are in (about 300 kB), so its first paint is 4.6 s under Lighthouse.
- The builder's and Practice's code is not loaded on demand (about 20 kB for a dozen functions).

## Drawing and printing

- A downloaded PDF and Chromium's print differ in hairlines Chromium draws and the screen does not.
- Characters no face holds draw in a browser's fallback font: [reading.md](reading.md#characters-and-fonts).
