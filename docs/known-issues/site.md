# Known issues: the website

([../site/pages.md](../site/pages.md#known-problems), [../site/editor.md](../site/editor.md#known-problems-and-gaps))

## Not built or untried

- Practice's full exam with optional questions (Geography).
- In the editor, untried: tapping a table's lines on a real tablet (12 px targets in short rows).

## Load

- A question's page draws nothing until sqa-font's four faces are in (about 300 kB), so its first paint is 4.6 s under Lighthouse.
- The builder's and Practice's code is not loaded on demand (about 20 kB for a dozen functions).

## Drawing and printing

- A downloaded PDF and Chromium's print differ in hairlines Chromium draws and the screen does not.
- Characters no face holds draw in a browser's fallback font: [reading.md](reading.md#characters-and-fonts).
