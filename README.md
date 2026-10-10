# Higher Physics question bank

Every SQA Higher Physics past-paper question from 2007 to 2026 (old Higher, Revised Higher, CfE Higher and the current
Higher), cropped from the original PDFs with its marking scheme, classified, and served by a static website for
practising and building papers.

## Layout
```
past_papers/        the PDFs (from https://jabchem.org.uk/physics/higher/); reference/ holds the 2025 N5 papers the
                    generated papers are modelled on; relationships_sheet.pdf is the SQA Higher relationships sheet
tools/              the pipeline (Python; needs the venv below)
  common.py           paths, naming conventions, cached loaders
  words.py            1 word boxes per page           -> cache/          catalogue/    per-question classification
  questions.py        2 question crop regions         -> index/          formulas/     relationships + spoiler-free summaries
  marking.py          3 marking-scheme rows/answers   -> index/          parts_meta/   per-part marks, topic, dependencies
  parts.py            4 parts of written questions    -> index/parts_*   variants/     variant families per unit
  dump.py             5 text dumps for classification -> dumps/          variants_input/  what the families were judged from
  taxonomy.md         the classification vocabulary                       *_overrides.json  manual fixes
  export_site.py      6 crops, fonts and JSON for the website            check.py      consistency checks
  catalogue.py, crops.py, fonts.py, taxonomy.py   libraries used by the steps above
site/               the website (static; no build step)
tests/              headless-browser test of the site
docs/               design notes and the plan for what is still to build
papers/             the first PDF papers made from the bank (Our Dynamic Universe), kept for reference
question_catalogue.csv   the classification as one table
```

## Website
```
cd site && python -m http.server 8000      # then open http://localhost:8000
```
- **Browse**: filter by topic, type, kind, difficulty, marks, series, year, spec status, skills, relationships needed
  and free text; one question per variant family by default. Descriptions are spoiler-free. "Auto-fill a paper from
  these questions" fills the builder from the current filters.
- **Practice**: choose filters, then work through questions one at a time with the marking scheme hidden. Written
  questions are trimmed to the parts that match the filters; the results of omitted earlier parts are given.
- **Paper builder**: the paper as live A4 pages (`blocks.js` + `pages.js`), with the Contents list and marks breakdown
  on the left and the paper options across the top. Add whole questions or a selection of their parts ("Choose
  parts…" on a question, or the ⋯ menu in Contents); a question with variants asks which one to use; dropped parts
  are relabelled (a), (b)… and the results a kept part needs are stated (editable). Reorder by dragging in Contents
  (or a question's ⋮⋮ grip on the page); drag the bar under an answer space to resize it; add page breaks; "Show
  marking scheme" puts every question's scheme in a column beside the pages, level with its question.
- **Paper view**: the same pages read-only, with the marking scheme beside them on request; Share (`paper.json`,
  importable on the Saved papers page) and Export (PDFs per booklet, SQA-style marking instructions, print). The PDF
  and the print copy the rendered pages position for position (`pdf.js`), so all three agree.
- **Layout**: the pages follow the SQA question-and-answer booklet (the single-sitting format Higher adopts from
  2027; the 2025 N5 papers in `past_papers/reference/` are the model). By default Paper 1 (generic cover, data and
  relationships sheets, Section 1 questions) and Paper 2 (candidate-box cover, Section 1 instructions and bubble
  answer grid, Section 2 with the parts' original answer space, extra answer pages) are separate booklets, each
  numbered from page 01 with "[Turn over" and a MARKS header. Question numbers are redrawn in each paper's own face
  where the paper printed them; crops keep the paper's left margin. Options: exam answer space or none (hand-adjusted
  per part on the page), numbering per section or throughout, one booklet, cover, marks table, sheets.

Questions are shown as text (`site/data/content.json`, written by `export_site.py` from the conversion in
`tools/convert/`: the model's answer where there is one, else the automatic draft, tagged "auto text" on the
site): paragraphs in the papers' Trebuchet face, maths through KaTeX in Times, figures as `.svgz` crops of the
original page in `site/img/fig/`. `site/js/qtext.js` sets the stem and parts on the SQA grid (number, label
columns, body, marks) for the question views, the part picker and the paper pages; the marking scheme is the SQA
table. A question with no text content falls back to its page crops: SVGs with real text in the papers' own fonts,
gzipped as `.svgz` and inflated in the browser; every paper is scaled to the same text size (A−/A+ in the header). The fonts embedded in the PDFs (about 1,350
subsets) are merged into one web font per face in `site/fonts/` (`tools/fonts.py` `merge_faces`; a face whose
glyphs differ between papers gets numbered variants), so an edited text run can use any character of its face.

`site/js/` is plain ES modules: `main.js` (router + action dispatch), `state.js` (data, basket, saved papers,
settings), `papermodel.js` (paper/item shape, relabelling, paper.json), `blocks.js` (a paper as blocks: covers,
sheets, grid, questions, marking rows), `pages.js` (pagination into A4 pages and booklets), `filters.js` (filter state
in the URL, matching, part selection), `render.js` (question HTML for Browse/Practice, part picker), `qtext.js` + `content.js` (questions as text:
rows, blocks, marking tables), `svg.js` (inline crops and figures), `tex.js` (relationships as maths), `modal.js`, `filters_ui.js`, `views/*.js` (one per page), `pdf.js`
(PDFs copied from the rendered pages with the papers' faces embedded; the marking scheme paginated off screen as
SQA tables and copied the same way). `site/vendor/` holds fontkit for
the PDF fonts. Each view exports `actions` keyed by `data-act` name; add a feature by adding an action.

## Classification
See `tools/taxonomy.md`. Each question has a `unit`, `topics`, a `kind` (recall, one-step formula, basic graph,
multi-step calculation, explanation, experimental, open), `difficulty` 1-3, `in_spec` (yes/partial/no against the
current course), the `formulas` (relationships) it needs and a spoiler-free `summary_clean`. Written questions are split
into parts, each with its own marks, topic, kind, relationships and dependencies on earlier parts (`tools/parts_meta/`).
Variant families (`tools/variants/`) group questions that give the same inputs and ask the same output, or test the
same knowledge point.

## Running the pipeline
```
python -m venv .venv && .venv/bin/pip install pymupdf fonttools
.venv/bin/python tools/words.py && .venv/bin/python tools/questions.py && .venv/bin/python tools/marking.py
.venv/bin/python tools/parts.py && .venv/bin/python tools/dump.py
.venv/bin/python tools/check.py                 # validates catalogue / formulas / parts_meta / variants
.venv/bin/python tools/export_site.py           # full export: fonts, crops, JSON (several minutes)
.venv/bin/python tools/export_site.py --data-only                   # after editing classification files: seconds
.venv/bin/python tools/export_site.py --data-only --rerender-parts  # after changing how parts are cropped
```
Steps 1-5 are only needed when papers are added. The classification files were produced by model-assisted passes over
`tools/dumps/` and are edited by hand; `check.py` catches inconsistencies.

## Converting questions to text (phase 4)
The crops are replaced by text blocks (paragraph runs, KaTeX maths, option lists, tables, braces) with figures as
crops of the original page. `docs/paper_builder_design.md` §3 has the design; `docs/conversion_run.md` is the
full-run procedure (drafts, model pass by API or agents, checks, renders, judge, review) and
`docs/conversion_issues.md` the known limitations left to the model pass. `docs/draft_redesign.md` is the
proposed rebuild of the draft stage (measured document profiles, one page model, held-out scoring). The pipeline writes under
`tools/convert/`; `export_site.py` copies the result into `site/data/content.json`. Targets are a bank from
`tools/convert_banks.json` (`dev`, `old`, `braces`, `review`, `test`), `all` (the banks together), `full` (the whole catalogue)
or one question id.
```
tools/convert_common.py   the block model, the banks, the item spec of a question, text normalisation, `walk`
tools/convert_draft.py    1 the automatic draft: a piece or a scheme column -> blocks, flags, text layer, PNGs, crops
  draft_spans.py            spans and drawings of a page region; tall-bracket glyph pieces merged
  draft_lines.py            spans -> lines (scripts attached) -> styled runs; margin, indent, alignment, gap
  draft_math.py             maths lines, rough LaTeX, fractions, brackets
  draft_figures.py          drawing clusters -> figures with their labels, tables, fraction bars, underlines
  draft_blocks.py           lines -> paragraphs, options, maths, brace groups, flowed round figures and tables
tools/convert_model.py    2 bundles, the model pass (API or agents), `sync` of the draft's layout, the judge
tools/convert_check.py    3 text-layer, KaTeX, number and structure checks
tools/convert_review.py   4 review server (site/review.html); convert_status.py one line per question;
                            convert_diff.py what a model changed, as a draft-versus-answer diff;
                            convert_sweep.py what a draft change did across the whole catalogue
tools/convert_test.py       golden-file tests of the draft (below)
tools/js/                   katex_check.mjs (the checks' KaTeX), render_items.mjs (renders for the judge)
```
```
.venv/bin/python tools/convert_draft.py dev --show     # 1 draft with flags, PNGs of the originals, figure crops
.venv/bin/python tools/convert_model.py bundle dev     # 2 bundles for the model pass; `run dev` sends them to the API
                                                       #   (key in .env), `batch-submit` / `batch-collect` at the batch
                                                       #   rate; without a key, answers made by hand
                                                       #   are stored with `ingest <id> <file>`; `sync` re-applies the
                                                       #   draft's layout (align / indent / gap) to stored answers
.venv/bin/python tools/convert_check.py dev            # 3 text-layer, KaTeX, number and structure checks
.venv/bin/python tools/convert_review.py               # 4 review server: http://localhost:8790/site/review.html
node tools/js/render_items.mjs <id>                    #   renders for the judge (`convert_model.py judge dev`)
.venv/bin/python tools/convert_status.py all           # one line per question: flags, checks, judge, review notes
```
`tools/js` needs `npm install` (KaTeX for the checks); the renderer reuses the Playwright in `tests/`.

## Tests
```
.venv/bin/python tools/convert_test.py       # the draft against its goldens: 58 questions, about two seconds
cd tests && npm install && npm test          # the site in a headless browser, about a minute (BROWSER=firefox for Firefox)
```
`convert_test.py` drafts the `dev`, `old`, `braces`, `review` and `paper2` banks in memory (in parallel, nothing written) and compares
them with `tests/convert/golden/<id>.json`, reporting the first differing block; run it after any change to the
draft modules and refresh the goldens with `--update` once the differences are checked. The site test walks every
view (filters, practice, part selection, the builder's drags and options, booklets, PDF exports, questions as text)
and fails on any error or failed request; use it for larger changes, not every edit.
