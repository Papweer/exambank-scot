# Known issues: the website and the editor

([../site/pages.md](../site/pages.md#known-problems), [../site/editor.md](../site/editor.md#known-problems-and-gaps),
[../site/overview.md](../site/overview.md#stand-ins-and-gaps))

## Open

**Not built**

- Help pages: the settings menu has no Help until there are some.
- Practice's full exam with optional questions (Geography).
- In the editor: drawing shapes, dragging a thing between pieces, editing a drawing's paths, Edit on Practice's own views, and a
  maintainer mode. Each waits until teachers ask.
- In the editor, untried: tapping a table's lines on a real tablet (12 px targets in short rows).

**Load**

- A question's page draws nothing until sqa-font's four faces are in (about 300 kB), so its first paint is 4.6 s under Lighthouse.
- The builder's and Practice's code is not loaded on demand (about 20 kB for a dozen functions).

**Drawing and printing**

- A downloaded PDF and Chromium's print differ in hairlines Chromium draws and the screen does not.
- Characters no face holds draw in a browser's fallback font: [reading.md](reading.md#open).

## Left on purpose

- Share codes past question 63 go in the long `~id` form (N5 History's 64-95).
- The editor's viewport keeps maximum-scale so iOS does not zoom into a field being typed in, though axe flags it as stopping
  pinch zoom.
- Replacing a question takes 4 or 5 actions; there is no one-step Swap.
- At 1024-1279 px, Layout is not a third column with the pages shrunk: they can be zoomed.
- On a touch screen the cover's pencil always shows, over its last instructions line, and the floating tools take two or three
  rows.
- The empty builder's view tools stay, as placeholders.
- In the editor a click picks a text and another types in it, as PowerPoint works.
