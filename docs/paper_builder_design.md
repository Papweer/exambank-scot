# Paper builder — design and plan

What the builder is now and the decisions behind it. The README describes how to use it; this is the why and the how.
What comes next (pieces drawn by the rendering core instead of crops, the editor, the cover editor, self-marking) is
planned in `docs/editor_plan.md`; an earlier plan to convert questions to reflowing text was dropped (git tag
`conversion-archive`).

## 1. What exists

**One paper, one renderer.** `papermodel.js` holds the paper (title, subtitle, layout, items) and the rules that
derive from it: which leaf parts an item shows, its marks, the relabelling of parts when some are left out, the
answer space of a part. `blocks.js` turns a paper into a flat list of blocks: booklet markers, covers, sheets, the
Section 1 instructions page and answer grid, section headings and, per question, a header (the editor's control
anchor), stem, given results, parts, answer space and page breaks. `pages.js` measures the blocks and fills A4 pages
(595.28 × 841.89 pt, 36 pt margins) at print scale, restarting numbering per booklet, then resolves page references,
adds "[Turn over" and the MARKS header, and places each marking-scheme section level with its question.

The same blocks feed the builder (with edit controls), the paper view (read-only) and the PDF: `pdf.js` copies the
rendered pages position for position (crops, text runs, boxes, bubbles), and the browser's print prints the page
boxes, so screen, print and PDF agree. The marking scheme PDF is laid out separately in the SQA marking-instructions
table style, using the original marking rows with their number and label cells redrawn.

**Item state.** `{id, parts, given, space, breaks, note}`: `parts` is null (whole question) or the leaf labels kept;
`given` overrides the stated result of a dropped part; `space` is answer space set by hand per part (lines of
21 pt); `breaks` holds page breaks before the question (`*`), after it (`$`) or before a part label. Papers travel as
`paper.json` (Share → download; Saved papers → import).

**Layout.** `answerSpace` (1 = each part's exam spacing from the pipeline's `space`, 0 = none, answers on separate
paper and no answer grid), `numbering`, `booklets` (Paper 1 + Paper 2 by default), `cover`, `marksTable`,
`dataSheet`, `relationshipsSheet`, `extraPages`, `relabel`, `showSource`, `instructions` (custom cover text; no UI
until the cover editor).

**Data.** Today's builder reads the crop records (`site/data/questions.json`: crops, the printed label boxes `lab`,
`plab`, `ms_lab`, the number's box `num` and face `num_font`, each part's `space`) and `sheets.json`, made by the crop
pipeline that was removed on 2026-10-14. The converted dataset (`site/data/<course>/`) carries what it needs as
data instead: parts with `marks`, `space` and `given` in the index, slots for the number, labels, marks and option
keys in the pieces, the sheets as resources (`res/`); the builder moves to it with the site switch.

**Model of the layout**: the SQA question-and-answer booklet (`shared/booklet_reference/`, the 2025 N5 papers), which
the merged single-sitting Higher is expected to follow from 2027. Decisions taken along the way: compact layout only
(the original pages are never reproduced whole), blank answer space, crops left-aligned at the paper's margin,
question numbers in the paper's own face, variants chosen when a question is added (no seed), sharing by file only.

## 2. Editor interactions

- Hover anywhere on a question → its control bar (parts, variant, page break, remove); the bar belongs to the
  question's blocks and survives the gap between them.
- Contents list (left, sticky): drag a row anywhere to reorder within its section (rows slide live), click to jump,
  ⋯ menu for the question's options; the Paper 1 / Paper 2 buttons jump to a booklet.
- On the page: the ⋮⋮ grip drags a question past others of its section (blocks slide; pages re-flow on release);
  the bar under an answer space resizes it (double-click resets); "+ space" and "⤓ page break" on part hover.
- Dragging near the top or bottom edge scrolls the window.
- Changing the answer-space option asks before discarding hand-set spaces.
