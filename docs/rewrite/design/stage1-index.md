# Stage 1 design: the index

Part of the rewrite's detailed design (`README.md` in this folder). It builds on `architecture.md`, `stage1-pdf.md` and
`stage1-text.md`. The analysis behind it is in appendices h2 (the index tools, rules G1-G12)
and h1 (facts, supplementary sheets, credits), with d §2.1 for spec.py's
repairs.

## 1. Scope

**Covers** the `index` command: from a paper's PDFs to one committed file per paper. That file is the set of regions
the converter converts, with no repairs afterwards. It covers:
- questions;
- the multiple-choice key;
- scheme rows;
- part trees and their regions;
- printed marks;
- supplementary sheets;
- credits.

It also covers checking the classification's facts, and the reader that turns an index file into a `QuestionSpec`.

**Replaces:**

| Python | Lines |
|---|---|
| `tools/words.py` | 42 |
| `tools/questions.py` | 526 |
| `tools/marking.py` | 206 |
| `tools/parts.py` | 709 |
| `tools/facts.py` | 313 |
| `tools/supplements.py` | 221 |
| `tools/credits.py` | 243 |
| `common.py`'s index helpers | about 45 |
| `converter/spec.py` | 331 |

About 2,640 lines. The estimate is about 2,100 lines of TypeScript.

**Stays as it is:** `catalogue.py`'s merges are data since stage 0 (`classification/identical.json`). `answer_space.py`,
`derotate.py` and `to_a4.py` stay Python one-offs (plan, section 15).

**The contract:**
- **Part labels** key the paid classification. A run that would change any question's part tree, or a part's label,
  stops before writing and lists the changes; they are written only with `--accept-parts`. A few changed parts are
  then re-classified by hand in the classification files; a number that would need a batch run waits for the user
  (the user, 2026-10-25).
- **Regions and boxes** may change freely; the diff is the review.

## 2. What the papers and today's tools showed

- **Two page models.** The index tools read MuPDF's word list (1.66 M words on 11,181 pages, 158 MB of cache) and up to
  four more passes per page. The converter reads the pages again through its own trace.
  - 18 of the 28 `parts_overrides.json` entries exist because the word list garbles labels the converter's named glyphs
    read correctly (shifted fonts: `7KH`; "(b)" as `E`; control-code brackets): N5 Physics 10, Higher Physics 4,
    AH Chemistry 3, Higher Chemistry 1.
  - 6 are genuine misprints:
    - old AH Chemistry 2015 Q1's second "b i";
    - Higher Chemistry 2026 Q11's "(c)" for (C);
    - N5 GC 2024 Q4's "(vi)" for (iv);
    - AH GC 2019 Q5's reprinted "(c)";
    - old AH Mathematics 2015 Q15's unlabelled row;
    - old AH Physics 2013 Q9's "A"/"B".
  - 2 are marks set closer than 1.5 em to their text (N5 Physics 2014 Q3, N5 CS 2014 Q20). 1 is unbracketed items
    (N5 CS 2016 Q19). 1 is a ninth letter (AH Chemistry 2020 Q12), since covered by a rule.
- **Repairs after the index.** `spec.py` moves boundaries after the index with its own rules: `_fill_gaps`,
  `_past_header`, `_ms_bounds`, `_snap_rows` and `_snap_parts`, about 230 lines. So the reviewed index is not what is
  converted, and four questions are fixed in both places (old AH Mathematics 2011 Q4, Higher CS 2023 Q1/Q2, Higher GC
  2017 Q1 (d), old AH Chemistry's repeated scheme header).
- **Python's converted regions** are in its last run's export:
  - `pieces[key].source` and `ms[key].source` (each `{doc, page, rect, at, dy}`) and `ms_head.source`;
  - in `courses/<course>/cache/regress/py-final/<id>.json`, for 4,902 questions.

  These are the oracle for the index's regions. The committed index files are the oracle for part trees and keys.
- **Committed files per course:**
  - `index/<paper>_paper.json`: questions, number boxes, segments, text;
  - `index/<paper>_ms.json`: the key and written rows;
  - `index/parts_<paper>.json`: stem, parts, regions, scheme rows, scheme labels;
  - `index/<paper>_supp.json` and `index/<paper>_credits.json`.

  Coordinates carry float32 noise (`116.0901870727539`).
- **The facts' rules.**
  - The three mark branches of `facts.py` are one condition: identical facts on all 16 courses, checked.
  - The stem rule fires on 5 questions. Two of them, AH Chemistry old 2014 P2 Q8 and revised 2014 P2 Q9, hide a missed
    "(a )" printed with a space (plan section 12).

## 3. Files

```
pipeline/index/
  doc.ts         IxDoc: a document's index view of the page model: words with style, furniture, row rules,
                 measured columns (number, labels, marks), two-column bands, line ink tops                ~280
  questions.ts   anchors (G1-G3), segments (rule A, rule B, G4, G10), set-up lines (G8), sections, text      ~300
  scheme.ts      the multiple-choice key; scheme rows per question (G5); question boundaries in schemes     ~180
  labels.ts      label tokens from words; the label grammar; the sequence parser (G6, G7)                  ~240
  parts.ts       a written question's part tree and regions; the boundary pass; scheme alignment          ~380
  marks.ts       one marks reader (G9): paper marks column, scheme "Max mark" column, attribution          ~150
  facts.ts       printed marks per part, totals, the classification check or first write               ~190
  supplements.ts supplementary sheets: titles, pages, turns, spreads, which questions use them, their words ~200
  credits.ts     acknowledgements: references and credits per question                                 ~200
  overrides.ts   typed overrides, each with a reason; applied at fixed points                              ~80
  write.ts       one file per paper: canonical JSON, 0.01 pt, written only when changed; the part-tree report ~120
  spec.ts        index file -> QuestionSpec (the converter's input; no repairs)                          ~90
  run.ts         the index command for one paper; the course loop on the pool                              ~80
pipeline/tools/indexdiff.ts   the new files against Python's (gone 2026-10-23, stage 1 accepted; `index --check` stays)
```

## 4. Data

### 4.1 The index file: `courses/<course>/index/<paper>.json`

One per paper key (`modern_2023`). It replaces `<paper>_paper.json`, `<paper>_ms.json`, `parts_<paper>.json`,
`<paper>_supp.json` and `<paper>_credits.json`.

```json
{
  "format": 1,
  "paper": "modern_2023",
  "sources": {"paper": "modern_2023_paper", "ms": "modern_2023_ms", "supp": null},
  "numbers": {"style": {"family": "house", "bold": true}, "x": {"0": 63.67, "1": 66.5}},
  "key": [["1", "A"], ["2", "B"]],
  "questions": [
    {"part": 1, "q": 1, "type": "mcq", "page": 2, "box": [63.67, 116.01, 73.7, 127.01],
     "regions": [{"page": 2, "rect": [24, 108.89, 571.28, 810.16]}],
     "text": "1. A cyclist is travelling …", "section": null,
     "scheme": {"regions": [{"page": 3, "rect": [0, 103.18, 595.32, 782.55]}]}},
    {"part": 2, "q": 4, "type": "written", "page": 27, "box": […], "regions": […], "text": "…", "section": null,
     "stem": [{"page": 27, "rect": [24, 68.32, 534.17, 385.75]}],
     "parts": [
       {"label": "a", "parent": null, "regions": […], "lab": {"page": 27, "box": […], "text": "(a)"}, "marks": 1},
       {"label": "c", "parent": null, "regions": […], "lab": {…}, "marks": null},
       {"label": "c.i", "parent": "c", "regions": […], "lab": {…}, "marks": 2}
     ],
     "scheme": {"regions": […], "head": {"page": 6, "rect": […]},
                "rows": {"a": […], "b": […], "c.i": […], "c.ii": […]},
                "labs": {"a": {"page": 6, "box": […], "text": "(a)"}},
                "marks": {"a": 1, "b": 1, "c.i": 2, "c.ii": 3}}}
  ],
  "supplements": [{"n": "1", "title": "…", "pages": [{"page": 1, "turn": 0, "head": […]}], "for": [{"q": 3, "parts": []}],
                   "spread": false, "text": "the sheet's words, for search"}],
  "credits": {"modern_2023_p2_q8": [{"text": "…"}]}
}
```

- **Numbers:**
  - every coordinate is rounded to 0.01 pt;
  - pages are 0-based, as today;
  - keys are written in the order shown, and `key` is a list of pairs in printed order, so no JSON object re-orders
    numeric keys.
- **Regions.** `regions` (was `segments`) is the question's area; `stem` and the parts' `regions` partition it.
- **The scheme side:**
  - `scheme.regions` is the question's scheme area;
  - `scheme.head` is its header band, when one prints above its first row;
  - `scheme.rows` holds one entry per marked part (`"q"` for a question without parts), with `scheme.labs` beside it;
  - `scheme.marks` holds the Max-mark column's numbers.
- **Marks.** `parts[].marks` is the paper's printed marks, `null` for a parent printing none.
- **Merged parts.** Parts whose printed content crosses their border (plan 4.7) are found by the converter
  (`stage2-structure.md`, `shared.ts`) and appear only in the export (`"same"`). The index keeps every part's own
  regions.
- **Supplementary sheets and credits** join the paper's file. A paper is one file.
- **`text`** is the question's words in reading order (`catalogue.py` once merged on it). It is kept for search and
  for `explain`, not for merges.

### 4.2 Overrides (`index/overrides.ts`)

`courses/<course>/index_overrides.json` replaces `parts_overrides.json`, `question_overrides.json` and
`facts_overrides.json`. `credit_overrides.json` and `text_overrides.json` stay as they are.

```json
{"modern_2018": {
   "2_5": [{"kind": "label", "side": "paper", "page": 23, "at": [324, 117], "label": "ii",
            "why": "the label's brackets are not printed as characters (checked: …)"}],
   "2_9": [{"kind": "marks", "part": "a", "marks": 2, "why": "…"}]}}
```

**Kinds:**

| Kind | Applies |
|---|---|
| `label` | a label at a place (page, y, x), side paper or scheme |
| `marks` | a part's marks, or `null` for unmarked |
| `question` | a question number at a place |
| `cut` | a scheme row boundary |

- **`why` is required:** a missing `why` is an error, not a warning.
- **Snapping.** A `label` or `question` override is snapped to the glyphs printed within 4 pt (paper) or 8 pt (scheme)
  of its place, as `parts.injected` does. With no glyphs there, it fails loudly.
- **Migration** (task 3.9) re-runs the index without each old override. Entries no longer needed are dropped (the 18
  garbled labels, the ninth letter, the obsolete question override, the 2 close marks once G9 reads them). Expected:
  about 7 entries left, each with its `why`.

### 4.3 `QuestionSpec` (`index/spec.ts`)

`architecture.md`'s `QuestionSpec`, built straight from the index file:
- **The paper side:** `pieces` is `stem` (when it has regions) and each part with regions, keyed by label.
- **The scheme side:** `msPieces` is one piece per `scheme.rows` entry, with its `labs` as labels.
- **`head`** is `scheme.head`.
- **The rest:** `number` is `{page, box}`, and `answer` is the key's letter for a multiple-choice question.

No geometry is computed here: it is a format conversion. Identical-question merges are applied by the run, not here
(`identical.json` maps dropped ids to kept ones).

## 5. Algorithms

### 5.1 The document view (`index/doc.ts`)

`ixDoc(doc: DocModel)` builds, once per document (memoised with the document):
- **Words:** the page rows' words (`stage1-text.md` 5.1) with text, box, style (family, bold: every non-space glyph
  bold), size, and their furniture reason. Words in furniture are visible but flagged.
- **The content area per page (G10):** from the furniture's header bands, the footer line and the margin words.
  - the **top** is the bottom of the page's header band, else the "MARKS" header, else the document's usual header (the
    median over pages that have one, as `marks_header_top`), else 3% of the height;
  - the **bottom** is the footer line.
- **Row rules per page (G5):** `rules().rowRules(100, 0.8)`, levels at least 100 pt wide and 80% drawn. `marking.row_rule`
  (one drawing of 100 pt), `parts.rule_ys` and spec's `_row_rules` (40% of the page) become one definition. The
  scheme's frame (`stage2-structure.md`) uses the same levels with its own thresholds.
- **Number style and column (G2).**
  - The style (family, bold) and the x per page parity are set by the document's first run of three consecutive
    numbers ("1.", "2.", "3.") in one style and one column, after the covers. So a cover's or an instructions page's
    numbered list ("1. Check that the answer sheet …") never sets them.
  - Later numbers must match the style and stand within `COLUMN_DRIFT` (7 pt) of their parity's x, unless the
    exception clause holds.
  - The column per parity is the median x of accepted numbers (written to the index as `numbers.x`, which replaces
    `profile.number_x`).
- **Label columns (G6),** per page, per label family (letters, romans, capitals): the x of the family's first label on
  the page. Later labels of that family must stand within `LETTER_X` (4 pt). On a scheme page, the "Question" header's
  span (from its title) when printed, else the measured columns.
- **Marks columns (G9):**
  - **Current layout:** the right edge per parity, the 2 pt band most lone numbers in the page's right quarter share
    (`facts.marks_edges`).
  - **Old layout:** the centre per page (`facts.marks_centres`, ±4.5 pt), taken from the measures' marks edge where
    the profile has one.
  - **Schemes:** the "Max mark" column per page from its title (`facts.max_columns`), a page without it taking the page
    before's.
- **Two-column bands (G11),** pages of an old-layout paper with multiple choice only:
  - **The divider** is the longest vertical rule chain in the page's middle fifth (pieces under 6 pt apart joined), at
    least a sixth of the height and crossed by no row. With none, the widest text-free gutter of at least 10 pt near
    the middle.
  - **Bands** are the stretches of that rule (`questions.bands`).
  - **The raster divider** (`questions.divider`'s 72 dpi ink count) is dropped unless task 3.2's check finds a page that
    needs it.
- **Line ink tops (G12).** `inkTop(line)` is the top of:
  - the line's glyph boxes;
  - small drawings (both dimensions at most `TALL` 20 pt, any paint) chained upward within 30 pt of it;
  - the glyphs inside a tall bracket pair on the line;
  - never the margin note.

  This merges `common.line_top`, `start_y`'s matrix rows and `parts.outlines`.

### 5.2 Questions (`index/questions.ts`)

`findQuestions(paper: IxDoc, series: Series[])`, in reading order:
1. **Candidates (G1).**
   - A number is the first glyph run of a line within the page's number zone (left of 0.16 W, or 0.45-0.58 W on a
     two-column page's right column).
   - It is one or two digits, then "." or "," within 3 pt; anything after it, glued or apart, is the question's.
   - It must be followed on its line by a word within 45 pt, or stand alone (nothing within 100 pt).
   - This replaces `NUM`, `JOINED` ("31.The") and the stop set apart ("17 .").
2. **Overrides** of kind `question` are added at their places.
3. **Style and column (G2).**
   - The first run of three numbers in one style and column sets them (5.1); a candidate in another style is accepted
     only if it is the expected next number and
     either a part label follows on its line or it is the first row under a page's header (schemes only).
   - A candidate more than 12 pt right of its column is an indented step, never a question.
   - These replace the face check, the weight check, the 15 pt drift and the indentation rule.
4. **Sequence.** Accepted numbers must run `expected … expected + 3` (a gap of up to 3 allowed).
5. **Paper 2 (G3).** A series with `parts: 2` starts its part 2:
   - at a page whose text matches the vocabulary's Paper 2 cover phrase ("Paper 2" with "Total marks") once
     `expected > mcq` (`> 1` for two written papers);
   - or at a restart at "1." once `expected > mcq / 2`.

   `mcq` is the series' `mcq` from `course.json`. This replaces (20, 12) and `pi > 3`.
6. **Covers.** Pages whose text holds the vocabulary's cover phrases ("Read carefully") are skipped.
7. **Segments.** Each question runs from its number to the next question's number or the paper's end, page by page:
   - **The top** on its first page is `inkTop` of its number's line (G12). On later pages it is the content area's top
     (rule A: under the page's furniture, header band and "(continued)").
   - **The bottom** is the next question's top on the same page (rule B: never through an item; 5.4). On a page it
     leaves, the content area's bottom.
   - **Pages:** a `[BLANK PAGE]` page is skipped. The paper ends at the vocabulary's end phrases ("[END OF QUESTION
     PAPER]"; fewer than 8 words on the line).
   - **Empty regions (G4).** A continuation region holding no glyph, drawing or picture outside furniture is dropped,
     whatever its height. A region with content is kept, however short. This replaces "right-column continuation
     < 70 pt skipped", "next question < 20 pt below the top" and "segment ≤ 15 pt dropped".
   - **Columns.** On two-column pages (old layout), a question's region spans its column (the band's half) within the
     band holding it. It reaches across the outer margin to what prints there within its own height, only on
     two-column pages (`widened`: the W·0.04 coincidence that fired on every modern page goes).
   - **Multiple choice:** the region spans `[24, W − 24]` on N5 pages (`questions.py:229`); otherwise the series'
     column range.
   - **No page cap.** `MAX_PAGES` goes; a question running past 16 pages warns.
8. **Set-up lines (G8).** Lines between two questions, or above a page's first question, that name later questions by
   number ("Questions 24 and 25 refer …", "For questions 1 (a) to (f) …", "Refer to supplementary sheet … question 1")
   go with the first question named. The others named take them as their first region; the question before ends above
   them. An instruction such as "Answer questions 1-20 on the answer sheet" is never one: the vocabulary lists set-up
   verbs ("refer", "relate", "use") and instruction verbs. This merges `preambles`/`shared` and `ahead`.
9. **Sections.** "SECTION n — …" headings after the cover set each question's `section`.
10. **Text:** the question's words in reading order over its regions, furniture left out.

### 5.3 The scheme (`index/scheme.ts`)

1. **The key.**
   - A page's "N." followed on its line by a lone letter from the course's `options` (`marking.page_key`; letters
     `[A-E]` → `course.options`).
   - The key comes from the page holding most of it and the pages after it while they hold five or more.
   - Pairs are kept in printed order and written as a list.
2. **Where rows begin:**
   - at the page heading the vocabulary lists ("Marking Instructions for each Question", "Instructions for each
     question", "Sample answer and mark allocation");
   - or, for a series that prints general principles first, after the principles page.
3. **Written rows** (`marking.written_rows`). Each written question's scheme area runs from its number in the scheme's
   number column (G2's style, measured on the scheme) to the next question's:
   - **The top** is the nearest row rule within 16 pt above its number (G5), else rule B's ink top.
   - **The header.** A header row (all titles, `stage1-text.md` 5.8) just above the next question's number belongs to
     that question: it becomes the next question's `scheme.head`, never the end of this one's area.
   - **Stops:** END phrases, a near-empty page, the Paper 2 cover.
   - **"Total marks."** A closing "Total marks" row is furniture (the measures mark it); the area ends above it.
   - **Pages.** Landscape scheme pages are read at their own width.
4. **Question boundaries on a shared page** (was `_ms_bounds`/`_within`): the boundary is the row rule between the
   earlier question's last ink and the later's number, else the later's ink top. It never rises above the earlier
   question's last line.

### 5.4 Rules A and B (in `doc.ts`, used by questions, scheme rows and parts)

```ts
export function boundary(page: IxPage, upper: number /*the earlier region's last ink*/, top: number /*the next ink top*/): number;
export function regionsBetween(doc: IxDoc, from: Place, to: Place | null, opts: { scheme: boolean }): Region[];
```

**Rule A.** A region on a continuation page starts under the page's furniture: the content area's top, which is under
the header band and any "(continued)" line. This replaces `parts.regions_between`'s 45 pt word window, `_past_header`
and the header-word cut.

**Rule B.** Where two regions meet on a page:
1. The lower region starts at `top`, the ink top (G12) of its first line, unless a row rule (G5) lies between `upper`
   and `top`. Then it starts at the rule: the rule belongs to the region below (docs/converter.md's row convention).
2. **Leading band.** Ink between the upper region's last line and `top` within `LEAD_MIN` (10 pt) above the first line
   of a scheme's first row is that row's own (old AH schemes' "1 a v = ds/dt"). On a paper, ink above a question's
   first region on its first page goes to its first part (old AH Mathematics 2011 Q4's matrix row).
3. **Never cut an item.** A boundary crossing an item's box moves to the item's top if the item's centre is below it,
   else to its bottom, repeated until clear.
   - **Items:** glyphs, drawings and pictures outside furniture.
   - **Exempt** are page-sized drawings and pictures (taller than half the page), which stay with the region holding
     their centre.
   - **Content shared by two parts stays across.** Between two parts of one question, an item whose ink reaches
     `SHARE` (6 pt) or more into both regions is not moved round. The boundary stays, and the converter merges the two
     parts (`stage2-structure.md` 5.11: plan 4.7's rule). Smaller crossings move the boundary as above.
   - **Printed row rules are fixed.** A boundary on a printed row rule (step 1) never moves; an item crossing it is
     shared content by the same test.
   - **Questions.** Between two questions the boundary always moves: content is never shared across questions.
4. **Reach.** A drawing or picture whose centre is in a region but which is printed past its side or bottom (graph
   paper into the marks column, a page-sized picture, a mock web page wider than its region) widens the region's rect
   to its box.

Rules A and B replace `spec._fill_gaps`, `_past_header`, `_crossed`, `LEAD_MIN`, `_ms_bounds`, `_within`, `_snap_rows`
and `_snap_parts`, and `parts.snap_to_rule`. `_snap_parts`' lone outline items (AH Mathematics 2019 Q1, Q4, Q5 (b))
are G12's character-sized drawings.

### 5.5 Labels (`index/labels.ts`)

**Tokens.** A token is a word of the region, in reading order: lines from the page model, not 4 pt buckets. It is a
label candidate when it parses under the grammar:

```ts
export interface LabelToken { region: number; page: number; y: number; x: number; box: Box; text: string;
  letter: string | null; roman: string | null; capital: string | null; subroman: string | null }
export function parseLabel(text: string): { letter?: string; roman?: string; capital?: string; subroman?: string } | null;
```

- **The grammar** comes from the vocabulary: "(a)", "(ii)", "(a)(ii)", "(A)", "(I)"; bare "a" and "ii" in schemes;
  "A." for sub-items. Every family in one function, with no upper bound on letters or romans: the sequence (G7)
  decides. This replaces `classify_label`'s patterns, `BOTH`, `BARE_*`, `CAP`, `SUBCAP`, the `[A-D]` cut and
  `vocabulary`'s bounds.
- **Kept from `labels_in`:**
  - **`STRAY` marks:** a backtick or quote left of a label is ignored.
  - **Tab spaces:** a word set with an em space before a label.
  - **`TOTALS`:** "(3,4)" left of a label is marks, not a label.
- **Bare letters (G6).** A bare letter where the numbers stand (within 5 pt) is not a label (AH Mathematics "c = −28").
  A bare letter within 4 pt of what follows is a formula's.
- **"Ii"** is read from the named glyph. If the page model reads "ii", the special case goes (checked in task 3.4).

**The sequence parser (G7).** `parseTree(tokens, cols, side, paperTree?)`:
- **Acceptance.** A token is accepted at level L when:
  - it is the successor of the current label at L, or the first of L under the current parent;
  - and it stands in L's column (G6).

  For the ambiguous i, v and x (a letter or a roman), the column decides.
- **Kept checks** (each a precondition, not a question-tuned rule):
  - **Callouts:** romans before the first letter, where letters follow, are a figure's callouts.
  - **Items:** a part's sub-labels are items of its answer when the part prints its own mark and none of them does.
  - **The ninth letter:** "(i)" standing in the letters' column after "(h)" is a letter (inside G7).
  - **Figure letters:** a letter more than 12 pt right of the question's leftmost letter is a figure's (G6).
- **On the scheme side,** a label must name a part of the paper's tree after the current one. A label naming none is
  dropped (Higher Chemistry 2024 Q1's "(g)"). Bare "v" and up (velocity) stop being labels without a special rule.
- **Alignment cases** kept as stated in `parts.py`:
  - `reprinted`: a scheme reprinting the question before its answers;
  - `stacked`: a sub-item label on the line under its part's, in one cell;
  - `ranged`: "(i)" over "to" over "(iv)";
  - the first sub-row labelled with its parent;
  - a row below a part without parts;
  - sub-item cuts at the printed letters (`sub_row_cuts`, any capital).

  Each counts its hits in `explain index`.
- **Output:** the tree `[{label, parent, place}]`, labels joined by ".", as today ("c.i").

### 5.6 Parts and their regions (`index/parts.ts`)

For each written question:
1. **Read** label tokens in its regions, apply overrides (`label`), and parse the tree (5.5).
2. **Regions per part,** from each label's line ink top (G12) to the next label of the same or a higher level, by
   `regionsBetween` (5.4). The stem runs from the question's top to the first label.
3. **The boundary pass.** One pass over the question's blocks, the paragraphs between consecutive labels, decides with
   three predicates, in order, which blocks between parts k and k+1 belong to k+1:
   - **lead-in:** a paragraph of at least `LEAD_WORDS` (4) words a line, whose first sentence ends within `PARA_LINES`
     (4) lines, set in the body face, never above the part's own mark. It sets up the next part and moves to it;
   - **headed:** a sub-part's heading printed over its label, carrying the sub-part's mark;
   - **after a space:** anything after a ruled or boxed answer space (ruled courses: `answers.runs` from
     `stage2-structure.md`, run on the page model) belongs to the next part.

   One pass with three predicates replaces `lead_ins`, `headed` and `after_spaces`, which each re-scanned the page.
4. **The scheme side.** Labels are read and aligned to the paper's tree (5.5). Rows run from each label's row rule or
   ink top to the next's, over the question's scheme area (5.3). Then:
   - a row whose sub-items are printed is cut at them (`sub_row_cuts`);
   - a scheme labelling none of the paper's parts gives one row `"q"` (old AH Mathematics 2009 Q13);
   - the region above the first label row, when it holds a header, is `scheme.head`.
5. **Slivers.** A region after a row's first with no word and under 20 pt high is dropped: G4, an empty region is no
   region.

### 5.7 Marks (`index/marks.ts`), shared with the converter's slots

```ts
export interface MarkHit { page: number; box: Box; values: number[]; total: boolean }
export function marksIn(doc: IxDoc, regions: Region[], opts: { totals?: boolean }): MarkHit[];
export function attribute(tree: Part[], hits: MarkHit[], stem: Region[]): Map<string, number[]>;
```

**What a mark is (G9).**
- **Current layout:** a number, or steps "2,2", whose right edge is within 2.5 pt of the page parity's measured marks
  edge, with no "Total" on its line.
- **Old layout:** by the page's measured centre (±4.5 pt).
- **Lone, measured.** A mark is lone if no word ends within 1.5 of its heights before it. That is the `ALONE` rule, now
  measured from the number's own height, which catches the two marks set close (N5 Physics 2014 Q3, N5 CS 2014 Q20).

**Attribution** (one rule for the index, the facts and the converter's slots):
- A mark belongs to the part whose region holds it.
- A mark in a stem goes to the first leaf part at or after its line that prints none.
- A part's mark printed on its parent's line goes to its first sub-part, if that prints none (Higher GC 2026 Q1 (h)).
- **A stem printing two or more marks** makes the question whole: one part, "q" (old AH Mathematics 2010 Q16).
- **A stem printing one mark** whose first found part is not its first label is reported as a missed label. That is AH
  Chemistry 2014 Q8/Q9's case, now caught. Their "(a )" with a space is read by the grammar (`parseLabel` allows a
  space before the closing bracket), and their labels are written by hand (plan section 15).
- These replace `facts.py:156-160` and `slots.py:128-146`, and the AH Physics old 2013 Q7 override.

**Scheme marks.** Numbers in the "Max mark" column within a row's regions (`scheme_numbers`), and the old AH
Mathematics schemes' "(7)" or "(3,4)" under a question number (`scheme_totals`).

### 5.8 Facts (`index/facts.ts`)

**Per question:**
- **Multiple choice:** one part "q", 1 mark.
- **Written:** the marked parts are the tree's parts with scheme rows (a row the paper prints no label for goes to the
  nearest printed ancestor), else "q". The stem rule of 5.7 applies.
- **Each part's marks:** from the paper (5.7) and the scheme, by one condition, checked identical on all 16 courses:

  ```
  on_paper and (in_scheme and sum(on_paper) in (in_scheme[0], sum(in_scheme)) or not in_scheme and not modern)
    → sum(on_paper)
  else → a problem, marks null
  ```

  An override of kind `marks` wins.

**Totals:**
- **Paper totals:** the covers' "Total marks — N" and the section headings, with the vocabulary's EITHER/OR phrasings
  (`either()`).
- **Old-layout totals:** under each question.
- **Old AH Mathematics:** scheme totals by part.

**Output:**
- **A paper with a classification file:** compare type, marks and `[(label, marks)]` per question. A difference in
  labels is breaking (the run stops, as in section 1). A difference in marks is a problem to settle by override or
  report.
- **A paper without one:** write `classification/<paper>_paper.json` as `facts.py` does, but only when there are no
  problems.

### 5.9 Supplementary sheets (`index/supplements.ts`)

As `supplements.py`, on the sheet PDF's page model:
- **Sheets:** headings ("Supplementary sheet n … for use with question …") give the sheet's number and title, and which
  questions and parts it is for (`refs`); also the questions whose own words name it (`mentioned`).
- **Kind per page:** cover, blank or acknowledgements.
- **Turn:** the direction most of a page's letters run (0, 90, 180, 270).
- **Spreads:** both criteria kept (tested: each finds spreads the other misses):
  - five or more drawings crossing the inner edge by 5 pt on both pages;
  - or ink in the inner 1.5% strip of both pages.
- **New:** the sheet's words (rows, furniture left out) are kept as `text` for search (plan, section 15).

### 5.10 Credits (`index/credits.ts`)

As `credits.py`, on the paper's and the sheets' page models:
- **Where:** pages or rows the furniture marks as acknowledgements (so no second detection).
- **Entries:** rows of pieces split at gaps over 20 pt; references (question, section, part, sheet) and their credit
  lines; wrapped lines joined; unsectioned numbers resolved by shared words.
- **Text rules kept:** the setter's note running to its address, stock-library line ends, and control characters.
  The stray backtick joins `CONTROL` as a leading mark that cannot start a credit.
- **Pictures.** `pictured()` asks whether the question's regions print a picture or coloured vector art through the
  page index: no `get_drawings` per credit.
- **Overrides:** `credit_overrides.json` as it is.

### 5.11 Writing (`index/write.ts`) and the command (`index/run.ts`)

`node pipeline/run/cli.ts index --course C [papers…] [--all-courses] [--check] [--accept-parts]`
1. **Tracing.** The papers' PDFs are traced as needed: pool tasks per PDF (`run-and-tools.md`).
2. **The work.** One task per paper on the pool: questions, scheme, parts, marks, supplementary sheets and credits.
   It returns the file's content and its report (problems, rule hits, timings).
3. **The main thread,** in paper order:
   - **Part trees:** compares the new trees with the committed file's and with the classification's. Any change is
     listed; without `--accept-parts` nothing is written for that paper.
   - **Writing:** writes the file only when its canonical bytes change (sorted where unordered, rounded to 0.01,
     two-space indent, keys in the order of 4.1), so mtimes move only on change.
   - **Facts:** runs the classification check or first write.
4. **`--check`** writes nothing and exits 1 on any change.

The index of every course runs in seconds, given the page models.

## 6. Interfaces

- **Reads:**
  - `DocModel` and `PageModel` (glyphs, drawings, pictures, rows, rule lines);
  - `DocMeasures` (furniture, footer, profile's marks columns);
  - `course.json` (series: `layout`, `parts`, `mcq`, `options`, `ruled`, sections);
  - the vocabulary;
  - `index_overrides.json`;
  - `classification/*.json`;
  - `answers.runs` (ruled answer space, from `stage2-structure.md`).

  `answers.runs` is needed by the boundary pass, so it is implemented here first, in `structure/answers.ts`, and
  extended in stage 2.
- **Provides:**
  - the index files;
  - `QuestionSpec` (`index/spec.ts`);
  - `marks.ts` (to the converter's slots);
  - `parseLabel` (to slots and re-setting's label levels);
  - the measured number column (to assembly's frame origin).

## 7. Tests (`pipeline/test/index/`)

| Test | What it asserts |
|---|---|
| `labels.test.ts` | `parseLabel` on every label form, including "(a )", "(b)(i)", "(A)", "(I)", "A.", bare "ii"; the sequence parser on synthetic token lists (callouts, items, ninth letter, the scheme's "(g)" naming no part). |
| `marks.test.ts` | Attribution: a stem mark to the first leaf printing none; two stem marks make the question whole; a parent's-line mark to its first sub-part; a missed-label report. |
| `questions.test.ts` | On N5 Physics 2023 P (a repository PDF): 25 + 14 questions, Paper 2 found, every question's first region starting at its number's ink top. |
| `regions.test.ts` | Rule B on synthetic pages: a boundary moved above a glyph it would cut; a row rule taken; a page-sized picture kept whole; reach widening a region. |
| `write.test.ts` | Canonical bytes stable across two writes; an unchanged file not rewritten (mtime kept); a part-tree change refused without `--accept-parts`. |

## 8. Validation

`pipeline/tools/indexdiff.ts <course>` (gone 2026-10-23, stage 1 accepted; git history) compared, per paper:
1. **Part trees** (labels and parents, in order) with `parts_<paper>.json` and with the classification's part labels.
   They must be identical, except the accepted fixes: AH Chemistry old 2014 P2 Q8 and revised 2014 P2 Q9 gain part (a)
   (labels by hand), and any garbled-label override that now reads itself.
2. **The key** with `<paper>_ms.json`'s `mcq`: identical (order aside).
3. **Questions:**
   - number boxes against `<paper>_paper.json`, x within 0.5 pt, y within 2 pt: word quads are taller than 1-em glyph
     boxes, so an accepted class "boxes from glyphs";
   - text identical in words.
4. **Regions** against Python's converted regions (`py-final` exports: `pieces[k].source`, `ms[k].source`,
   `ms_head.source`), each rect within 1 pt. Differences are listed by cause:
   - ink top (G12) against "6 pt above the number";
   - rule A against the header-word cut;
   - row rules;
   - reach;
   - "never cut an item".

   Each class is read on a contact sheet: the page, both rects, the items between.
5. **Marks** per part against the classification's: identical, or listed.
6. **Supplementary sheets and credits** against their committed files: identical in content.

**Exit:**
- every course's part trees identical (with the accepted fixes);
- every region difference in a reviewed class;
- facts identical to the classification files, or settled;
- overrides down to the needed ones, each with its `why`.

## 9. Tasks

| # | Task | Files | Depends | Check |
|---|---|---|---|---|
| 3.1 | The document view: words, content area, row rules, columns | `index/doc.ts` | 2.8 | Number columns per parity equal `profile.number_x` for every paper of three courses; row rules equal `marking.row_rule`'s on their schemes. Done (with 3.2, `tools/indexdiff.ts`): number columns per parity equal `profile.number_x` on every paper of all 16 courses; scheme tops under a row rule equal `marking.row_rule`'s, but where the rule levels find the row's own border lower (class `scheme-rules-from-levels`, 11). |
| 3.2 | Questions and segments, rules A and B | `index/questions.ts`, `doc.ts` (`regionsBetween`, `boundary`) | 3.1 | `questions.test.ts`, `regions.test.ts`; questions identical to the committed lists on every course (numbers, pages); the vector divider found on every two-column page (raster kept only if a page needs it). Done: every course's questions identical (5,273: numbers, pages, boxes); every one of the 160 two-column pages has a vector divider, so the raster divider goes; regions' pages the same but G4's empty slivers (`empty-regions`). |
| 3.3 | The scheme: key, rows, boundaries | `index/scheme.ts` | 3.2 | Keys identical; scheme areas within 1 pt of Python's converted ones or classed. Done: keys identical on every course; scheme questions and pages the same, or in `empty-regions`, `scheme-ink-tops` (no rule: the line's ink, not 9 pt above), `scheme-boundaries`. Areas against Python's converted regions come with 3.8. |
| 3.4 | Labels and the sequence parser | `index/labels.ts` | 3.1 | `labels.test.ts`; label tokens found for every committed part label on N5 Physics (including the 10 garbled ones without overrides). Done: the labels port parts.py's rules onto the page model's words (`labels.ts`); `labels.test.ts`. The garbled-label check (without overrides) is 3.9's. |
| 3.5 | Parts, regions, boundary pass, scheme alignment | `index/parts.ts`, `structure/answers.ts` (runs) | 3.3, 3.4 | Part trees identical on every course (the accepted fixes aside). Done: part trees identical on all 16 courses, 2,743 of 2,743, and the scheme rows' labels too. |
| 3.6 | Marks and facts | `index/marks.ts`, `facts.ts` | 3.5 | `marks.test.ts`; facts identical to every classification file, AH Chemistry 2014 Q8/Q9 reported. Done: facts identical on all 16 courses, 5,273 questions, but two merged copies (`facts-of-merged-questions`: old and revised Higher 2015 Q21, whose file Python never re-read); missed labels reported for AH Chemistry 2014 Q8/Q9 and AH Graphic Communication 2019 Q1 (`missed-labels`, labelled in 3.9). Python's own reading differed from the files on 7 questions of old Higher 2015. |
| 3.7 | Supplementary sheets and credits | `index/supplements.ts`, `credits.ts` | 3.2 | Identical to the committed files of every course with sheets or credits. Done: sheets identical on the three Graphic Communication courses but heading boxes (`supp-heads-from-glyphs`), three spreads Python missed (`spreads-across-the-fold`) and AH 2024's sheet 4 (`sheets-sharing-a-page`); credits identical on all 11 courses that print any. |
| 3.8 | Writing, the command, the spec reader | `index/write.ts`, `run.ts`, `spec.ts`, `tools/indexdiff.ts` | 3.6, 3.7 | `write.test.ts`; `indexdiff` over every course, classes recorded; `--check` clean after writing. Done: the index file (format 1), the `index` command on the pool with its part-tree gate, `spec.ts`; rules A and B as `index/regions.ts` (spec.py's adjustments, settled once in the index); regions against py-final's converted ones on all 16 courses, every difference in a class (geometry moving nothing printed, ink tops, content tops, feet, lead-ins, header rows, old AH rows keeping their last line, one reviewed note), every printed item's piece compared on both sides. |
| 3.9 | Overrides migrated; old index files deleted | `index_overrides.json` per course | 3.8 | Each surviving entry has a `why`; the old files and overrides removed in the same commit as the new ones; the Python tools that read them are noted for stage 4 (`common.py`). Done: each old override tried without (the part trees, questions and facts compared): 28 of 55 kept, plus one new: 16 labels (scheme misprints, bare item letters, AH GC 2019 Q1's "a)") and 13 marks, each with its why; the shifted-font labels and the question number now read themselves. The label reader joins "(a" and ")" (AH Chemistry 2014 Q8, Q9 gain (a)); the three relabelled questions classified by hand. 779 old index files and 16 override files deleted (indexdiff reads Python's from the `python-final` tag); `common.py`'s loaders read the new files in the old shapes, `classify.py` and `export_site.py` take sheets and credits from them, and `catalogue.merge_identical` applies `identical.json` (the merges are data: recomputed from the new text, one would no longer form). |

## Found while building (stage 1)

- **G1.** The right column's zone counts only on a two-column page (a table's "4." at 0.55 W elsewhere); a stop set
  apart must share the number's row (a raised decimal point is no stop: old AH Chemistry 2007's "3·2").
- **G2.** A paper's style is its numbers' face, not their weight (N5 Physics 2014 prints "2." regular, the rest
  bold); schemes keep the weight check. With no three consecutive numbers in one face early, the first number's face
  holds (AH Computing Science 2017's boxed steps).
- **G4.** A scheme region holding only a table's rules is empty; a region with anything else is kept however short
  (no 15 pt minimum).
- **G10.** The content top counts furniture only in the page's top 30% and above its first content (a word, drawing or
  picture): an answer page's ruled lines under "5. (a) (continued)" stay its content.
- **G12.** The ink a line rises into leaves furniture out (a header row's titles).
- **Labels (G7).** The sequence parser is not built: the port of parts.py's rules on the page model's words gives
  every committed tree (2,743 of 2,743), and part trees are the paid classification's keys.
- **End phrases** match the page's furniture words case-blind: small capitals read "[EnD oF QUESTion PAPER]".
- **Vocabulary.** The index's phrases are `vocabulary.json`'s `index`; titles gain "Sample answer(s) and mark
  allocation".
- **Words (G9).** The index's words come from the page's lines, not its rows: a raised decimal point joins its digits
  ("0·60" is no stray "0" mark), scripts stay with their base, and a glyph stacked on the one before starts a word (a
  fraction's 8 over 3 is no "83").
- **Marks (G9).**
  - A number set against another digit group within 0.3 of its height ("11 600") or stacked in a fraction is no mark.
  - Old Higher Physics schemes print their marks by part under "Inner Margin" (the question's total under "Outer
    Margin"): it is the marks column, so old Higher 2015's Section B no longer inherits Section A's "Max mark".
  - An old-layout scheme row over parts the paper marks one by one, none with a row of its own, marks the parts (old
    Higher 2015 Q26 (b)(ii): (A) 1 and (B) 2, as the classification has them).
- **Scheme row cuts.** A sub-row's cut takes a row rule within 18 pt above its label that crosses the label's column
  (AH Physics 2019 Q10: an answer column's inner rule is no row border).
- **Missed labels.** A stem printing one mark before parts starting past (a) or (i) is reported: AH Chemistry 2014
  Q8/Q9 and AH Graphic Communication 2019 Q1 (its "a)" printed without the bracket).
- **Supplementary sheets.**
  - A page's kind (cover, blank, acknowledgements) reads its text in paint order, as MuPDF's plain text: a cover's
    "N5" and paper code share a baseline, and a row interleaves them.
  - A page printing two headings is two sheets sharing the page (AH 2024's sheets 3 and 4; Python lost sheet 4).
  - Spreads need no raster: drawings across the fold by their paths' own boxes (a page's clip cuts the drawn box at
    its edge), else ink in the 1.5% strips from the page model. It finds three spreads Python missed (Higher 2019
    sheet 3, AH 2026 sheets 2 and 3), checked by eye.
  - A question's words naming sheets leave the marks column out (AH 2026 Q2's "sheet 1," with its mark 3 beside it).
- **Credits.** Rows of the page model's glyph rows, pieces split at 20 pt; a lone backtick is no mark of anything,
  and unbreakable hyphens are hyphens (an address's, Higher GC 2023).
- **Rules A and B (`index/regions.ts`).** The converter's region adjustments (spec.py's `_fill_gaps`, `_snap_parts`,
  `_ms_bounds`, `_within`, `_snap_rows`, `_past_header`) are ported as one settling pass over each question's parts
  and scheme rows, run by the index, so the file holds the regions as converted. Changes from spec.py:
  - a band holding only furniture goes to no piece, and a part's continuation holding only furniture ("4.
    (continued)") is none (G4 at part level): 119 of N5 Physics' 42.6 pt continuation tops were such slivers;
  - the scheme head is the header band nearest above the question's first row (assemble.py's `_head`: the header
    drawings clustered and grown to their rules and shading), for every written question, not only between two;
  - a header row's top is the row rule over its titles (its top border), not 4 pt over them.
  - a scheme question's row starts at the row rule over its number (within 40 pt, never above the content top) when
    ink lies between: notes printed above the number line in the row's other columns (old AH Physics 2007 Q1's "No c
    or limits ⇒ max (½)"); a continuation of the question before with no rule closing it under that rule gives way;
  - a scheme row run on to a ruled page is closed by a rule: a continuation with no rule between its top and the next
    row is the next row's top (old AH Chemistry 2013 Q13 (b)'s unacceptable answers); a row boundary never crosses a
    line (a mark set a little above its label);
  - rule B4 (reach): a drawing or picture whose centre is in a question's region but which prints past its sides or
    foot widens the region (Higher Physics 2019 Q15's graph paper into the marks column); a part's only sideways;
  - scheme rows are read in the settled scheme areas.
- **Ink tops (G12).** The chain uses each glyph's em box joined with its ink (a tall bracket's ink reaches past its em
  box), and loose boxes (a small glyph alone on its line, a drawn shape) join it touching within 1 pt: a fractional
  exponent's numerator, vector arrows over OA, a matrix's top row (AH Mathematics 2014, 2015, 2022). Scheme labels'
  rows rise with their line's ink too (old Higher Physics 2012 Q27's R₂ over R₁).
- **Feet.** The index's content foot is the footer's row, a "[Turn over" above it left out: a two-column page prints it
  at the right column's foot while the left column runs on below (old AH Chemistry 2010 Q4's graph).
- **Two columns.** A question ending above the next in its column ends at the next one's ink top (old AH Chemistry
  2012 Q20's numerator over its number); setting-up lines starting a column take its whole top (2010 Q19).
- **Parts.** `afterSpaces`' test for more answer space after a part's last space takes drawings from the rest's top
  exactly (1 pt above re-found the space's own last line: Higher GC 2024 Q1 (h)'s figure stayed with (g)); a lead-in's
  cut is 2 pt over its ink, as a label's.
- **Content top (G10).** A header band counts when it ends up to 2.5 pt under the first content's top (AH Mathematics
  2019's scheme: the table's side rules start inside the header band); words in a band on a header title's row are
  no content ("Worth ½ | Worth 0" beside "Mark Scheme", titles the vocabulary lacks).
- **Comparing regions.** Python's converted regions (py-final's sources) differ from ours mostly in geometry that moves
  nothing printed, so the diff also assigns every printed item (glyph, shape, picture outside furniture) to the piece
  holding its centre on both sides: geometry that moves no item is `region-geometry-same-content`, and what moves is
  listed by piece (`content moved: a → b`) for review. The moves found are lead-ins Python left with the part before
  (`region-lead-ins`) and old AH Mathematics' row boundaries cutting a line (`region-boundaries-clear-of-lines`).
- **Names.** A letter the file codes in the other case takes the case its outline's votes agree on (`names.ts`
  recased): Trebuchet capitals coded as small letters ("MArKS", H D&M 2016's "oleksii"); 260 glyphs over 14 courses,
  the page diff's `case-by-outline`. A course's merged votes are cached (`pipeline/cache/votes.bin`), 14 s to 0.1 s.

## 10. Risks

- **Part trees moving.** G7 is a rewrite of the label logic. The gate in section 1 makes any change visible before
  anything is written, and the old trees are the oracle.
- **Region classes may be many.** Rule B changes most first regions slightly: ink top against 6 pt above. Compare by
  class with contact sheets; accept "ink top" as one class after sampling 30 cases across courses.
- **Python's readers of the index.**
  - `classify.py`, `check.py`, `itemstats.py` and `common.py` read the old files.
  - Until stage 4 they keep working on the old files, which stay in git history.
  - Task 3.9 deletes them, so the Python classification tools are updated in the same commit: `common.py`'s loaders
    read the new file and return the old shapes, about 40 lines.

## 11. Changes to the architecture

- `QuestionSpec` is built by `index/spec.ts` (not `structure/regions.ts`).
- `structure/answers.ts`'s `runs` is implemented in stage 1 (task 3.5) for the boundary pass.
- `structure/slots.ts` imports `index/marks.ts` and `index/labels.ts`.
