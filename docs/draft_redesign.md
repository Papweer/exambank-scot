# Rebuilding the draft stage

Status (10 October 2026): built. The new draft is the `tools/typeset/` package behind `tools/convert_draft.py`; the
old one survives only as `tools/draft_legacy.py` and the `draft_*.py` modules, for `parts_meta_split.py`. The
truth set (80 questions, `tools/convert/truth/`), the scorer (`convert_score.py`) and the catalogue checks
(`convert_invariants.py`) are in place; `docs/conversion_run.md` has the commands. "Progress" at the end records
the measures.

## Why the current draft keeps failing

The review of the full Sonnet run found faults across every kind of content: spaces missing or added, paragraph
breaks lost or invented, centring wrong, marks placed after a line instead of beside it, nuclide indices offset,
labels placed before diagrams, figures split, maths duplicated. Each fix so far was a new rule or a retuned number,
checked on the banks (5 to 30 questions each). The catalogue-wide sweep then found rules that fired wrongly
elsewhere. The causes are structural, not a matter of tuning.

1. **Every decision is a fixed fraction of one "body size".** A space is a gap over 0.12 × body. A script is a span
   under 0.86 × the line's size and 0.12 × off its baseline. A paragraph ends at a line pitch over 1.75 × body. The
   draft modules hold 142 decimal constants of this kind. Measured across the papers, the real quantities are not
   fixed:

   | Typesetting family | Gaps between glyphs inside a line | Script size / base size |
   |---|---|---|
   | Modern papers (InDesign, Trebuchet) | almost all 0; spaces are explicit characters | 0.61, 0.67, 0.73 |
   | Modern schemes (Word, Trebuchet) | a continuous spread from 0.04 to 0.3 of the size (justified text, positioned words) | 0.58, 0.63, 0.66, 0.88 |
   | Old and revised papers (InDesign or Quark, Imprint) | mostly 0, a cluster at 0.28 | 0.58, 0.67, 0.70, 0.80 |
   | Old schemes (Word, Times New Roman) | 0.04 to 0.2 | 0.58, 0.64, 0.67, 0.88 |

   A threshold of 0.12 sits in the middle of the Word schemes' spread, so spaces come and go. A script cut-off of
   0.86 sits next to a real cluster at 0.88. No single number is right for all four families, and a number tuned
   on one bank moves the errors to another.

2. **Layout is rebuilt bottom-up from proximity.** Figures are drawings within 5 pt of each other, merged when within
   40 pt; labels are text within a box 45 × 28 pt round the figure; prose is told from labels by counting words.
   There is no model of the page's text column, its margin or its line grid, so a label and a short line of prose
   look the same.

3. **The same spans are regrouped into lines in five places** (furniture stripping, figure boxes, tables, the piece's
   flow, the marking row). Each call sees a different subset of spans, so the five answers can disagree.

4. **Exact evidence in the PDF is ignored.** The draft uses glyph boxes, sizes and bold/italic flags only. It does
   not use what each font is for, the font's own metrics, the order in which the page was drawn, or the tags in the
   tagged PDFs (see the survey below).

5. **Every decision is forced.** There is no "don't know". A wrong guess reaches the model and the reviewer looking
   as confident as a right one, and the model is told the draft is mostly right.

6. **The tests detect change, not correctness.** The goldens freeze the current output of the banks. A fix is
   accepted when the goldens it was tuned on pass, which is the definition of overfitting. The sweep shows how many
   drafts changed across the catalogue but not whether they got better.

## What the PDFs give us

The 815 catalogue questions come from text PDFs only (2007 onwards). They were made by four typesetting setups:

| Family | Questions | Made with | Text face | Maths faces | Tags | Drawing order |
|---|---|---|---|---|---|---|
| Modern papers, 2015–2026 | 411 | InDesign | Trebuchet | Times New Roman italic (variables), Symbol (operators) | 2022 onwards: Sect, P, Table, Figure, Formula | one text object per frame: in the pages checked, a figure's labels are drawn right after its lines and the marks column is a separate frame |
| Modern schemes | (rows of the above) | Word | Trebuchet | Times italic, Symbol, MT Extra (MathType) | all tagged; rich in some years (2023: Table, TR, TH, TD, P, L, LI), almost empty in others (2017) | equations appear to be drawn as their own runs |
| Old and revised papers, 2007–2015 | 275 + 129 | InDesign, QuarkXPress | Imprint | Times italic, Symbol | untagged, or tagged only by page (revised 2012, 2013, 2015) | coarse: a whole frame in one text object |
| Old schemes | (rows of the above) | Word | Times New Roman | Times italic, Symbol | partly; some have Superscript and Subscript tags | per line |

Every glyph also carries its font's ascender, descender and space width, and its position in the content stream.
These are facts about the document, not guesses.

## Principles for the new draft

1. **Measure each document; don't assume.** Every quantity the draft compares against (body and maths sizes, script
   sizes and shifts, word spacing, line pitch, paragraph spacing, indent stops, margins, the marks column) is
   measured from the whole PDF and stored in a profile. A rule says "a script is a cluster of smaller glyphs shifted
   off the baseline in this document", and the profile says where those clusters are.
2. **Exact evidence first, geometry last.** Use what a font is for, then tags (when they check out), then drawing
   order, then font metrics, and only then distances.
3. **Top-down layout, then bottom-up text.** First find the page's frames: the question text column, the marks
   column, figures, tables. Then build lines and paragraphs inside each frame.
4. **Build one page model, once.** Glyphs, words, lines, frames and drawings get ids when the page is read. Every
   later stage reads that model and never regroups raw spans.
5. **Decide or abstain.** Each decision records the evidence it used. When signals disagree the block is flagged
   with a reason, and the model is told where to look.
6. **Accept a change only on both halves of the truth set and catalogue-wide checks**, never on the banks it was
   developed on alone. (Until 10 October 2026 the held-out half was kept unseen; the user then opened it. A fix
   must still be a general rule about the documents, never code written for one question.)

The only hand-written knowledge left is a short table of facts about the documents: which font names play which
role (about 15 names across the four families), and the header words of the scheme tables. Both live in one file.

## The new pipeline

The output stays the current block format, so the model pass, the review page and the site do not change.

### A. Document profile (per PDF, cached as JSON)

- **Font roles.** Each font maps to text, text-bold, text-italic, maths-variable, maths-symbol, maths-extension or
  furniture (barcodes, margin notes). A font missing from the table is reported, not guessed.
- **Sizes.** Body, maths and script sizes found as clusters, with the script clusters measured as pairs of size
  ratio and baseline shift.
- **Spacing.** Line pitch per size, paragraph spacing, word spacing per line (from the line's own space glyphs or,
  in justified text, from the two clusters of gaps on that line).
- **Grid.** Left margins, indent stops, the marks column and the frame edges, from where lines start across all
  pages.
- **Furniture.** Text that repeats at the same place across pages (headers, "DO NOT WRITE IN THIS MARGIN", barcodes,
  page numbers), found by repetition instead of a list of regular expressions.
- **Tag check.** For a tagged PDF, how well its tags agree with the geometry. Tags are used only where they agree.

A command prints a profile so every number can be inspected.

### B. Page model (per page, cached)

Glyphs with exact origin, advance, font role, content-stream position and tag. Words and lines built once, using the
profile's spacing and scripts. Drawings classified by what they are (straight segment, rectangle, curve, fill,
image). Frames found from drawing order where it is reliable (modern papers), else from whitespace and the margin
grid. A question piece then selects from its page's model by region, instead of re-extracting.

### C. Regions inside a piece

- **Tables** from rule grids: the rules' intersections define the cells.
- **Figures**: a group of drawings plus the text tied to it, by drawing order where that is reliable, else by
  whether a line fits the text column's margin and line grid. A line that fits the grid is prose; one that does not
  is a label of the nearest figure. This replaces word counting and fixed label boxes.
- **Multiple-choice options**: the letters form a column on the grid; each option's content is what lies between
  one letter and the next.
- **Marks**: the marks column from the profile.

### D. Text structure

Lines become paragraphs by the profile's line pitch and paragraph spacing, or by the P tags where they check out.
Lists and option lists come from indent stops. Alignment is measured against the frame or table cell the line sits
in, not against a guessed margin. Indents snap to the measured stops.

### E. Maths

Maths glyphs are found by font role (Times italic, Symbol, MT Extra) and by Formula tags. A maths region is the
longest run of maths glyphs with the digits and operators between them. Its two-dimensional layout is parsed with a
baseline structure tree, the standard method for typeset formulae: superscripts, subscripts, fractions, roots and
brackets follow from each glyph's position against its base glyph's own ascender, descender and x-height. A formula
that does not parse keeps its glyphs and is flagged.

### F. Marking-scheme rows

Cells come from the TD and TR tags where they check out, else from the rule grid. Columns are named by the header
row on the page ("Expected response", "Max mark", "Additional guidance" and the old equivalents), not by width.

### G. Emit

The block format, plus a confidence and an evidence note on each uncertain block for the model pass.

## How we know it works

1. **A truth set chosen by script.** About 80 questions, drawn at random with a fixed seed, 20 from each family and
   spread over question types. Their truth is the user's approved review answers plus corrected model answers, each
   confirmed in the review page. Half are for development. The other half are held out: tools print only their
   scores, never their diffs.
2. **Measures per feature.** Character accuracy, style per character (bold, italic, script), paragraph breaks,
   maths (rendered or normalised LaTeX), table cells, figure count and label placement, alignment and indents.
3. **Checks across all 815 questions that need no truth:**
   - every glyph of a region appears exactly once, in a text block or inside a figure crop (catches lost and
     duplicated text);
   - text order matches the page's reading order;
   - a glyph in a maths font is maths or italic in the output;
   - every maths block renders (the existing KaTeX check);
   - a marking row's marks add up to the catalogue's mark for the question;
   - no figure crop cuts through a drawing.
4. **Acceptance rule.** A change is kept when held-out scores do not fall and no catalogue check gets worse. The
   goldens were retired once the truth set and the catalogue checks were in place.
5. **Later, a visual check.** Render the blocks with the site's renderer and compare line breaks and word positions
   with the original, to rank questions for review by how far they differ.

## Phases

Each phase ends with a measurable result.

| Phase | Work | Done when |
|---|---|---|
| 0. Measure | Profile audit of all 66 PDFs (fonts, tags, drawing order). The truth set, the scorer, the catalogue checks. Score the current draft as the baseline. | Baseline scores and check counts recorded; the truth set confirmed by the user. |
| 1. Profile and page model | Profiles for every PDF; the page model with its own checks; an overlay in the review page that draws the model's lines, frames and figures over the original. | Glyph conservation holds on every page; furniture found by repetition matches the current list. |
| 2. Text | Spaces, scripts outside maths, lines, paragraphs, lists, options, alignment, indents, marks. | Text measures beat the baseline on the held-out half. |
| 3. Figures and tables | Rule-grid tables, figure grouping and labels, diagram options, scheme columns by header or tags. | Figure and table measures beat the baseline; no crop cuts a drawing. |
| 4. Maths | Maths regions by font role; the baseline-tree parser; LaTeX output. | Maths measures beat the baseline; all maths renders. |
| 5. Switch | The new draft written to `draft2/` beside the old one; the review page compares them; the old modules are deleted once the new draft wins everywhere. Then the model pass runs again, only on questions whose draft changed. | Held-out scores and catalogue checks both better than the old draft. |

## Decisions for the user

- The truth set needs about 80 questions confirmed in the review page. The 44 approvals so far can count where they
  fall in the sample.
- Whether the site keeps serving the current conversions until phase 5 (proposed: yes).

## Progress

Phases 0 to 4 are done in a first form: profiles, page model, piece cleaning, layout (tables, figures, labels,
braces, root signs, inline arrows), text (runs, paragraphs, options, tab stops, alignment) and maths (scripts,
fractions, roots, tall brackets). Decisions that turned out to need measuring rather than fixing: the word gap
and widest word space (clusters of each document's gaps), the paragraph cut (clusters of line pitch), the marks
column (the edge numbers standing alone share), scheme columns (rules from a row's top edge; header words, or the
header repeated on other pages).

Held-out totals against the old draft, as last measured (truth_held, 40 questions):

| measure | old draft | new draft |
|---|---|---|
| text | 97.4 | 98.7 |
| letters | 97.8 | 99.3 |
| style | 99.3 | 99.7 |
| kind | 98.5 | 99.1 |
| breaks | 94.3 | 95.3 |
| maths | 79.5 | 80.8 |
| figures | 88.5 | 88.2 |
| align | 92.8 | 94.7 |
| marks | 100 | 98.9 |

Catalogue checks (815 drafts): no draft fails; letters lost 2, KaTeX failures 3, mark totals that disagree with
the catalogue 7 (mostly rows whose mark sits in a merged cell or another row).
