# The converter

How every question of a course's past papers becomes the format of `docs/data_format.md`: text, maths, drawings and
tables placed where the paper prints them, checked against the original. The pipeline is TypeScript, run by Node 26
(`pipeline/`). Its design, area by area, with every rule, constant and the papers it was measured on, is in
`docs/rewrite/design/` (start with its `README.md` and `architecture.md`); this file is the overview and the commands.

It replaced a Python converter in 2026 (`docs/typescript_rewrite.md`); that code is kept only at the tag
`python-final`, and its last run as the `py-final` snapshot of each course (the verdicts given before digests are
judged by it).

## Goals and limits

- **As printed.** A converted question looks as the paper printed it: the same lines, breaks and positions. Text is set
  in the site's fonts at the printed size; formulas are LaTeX typeset by MathJax, tuned to MathType's look.
- **General rules.** Every rule is about the documents (their faces, layouts, editors), never about one question; a
  measure that varies is explained from the raw data before any value is fitted to it (`CLAUDE.md`).
- **Checked.** Every question is checked by rules (coverage, layout, spacing, structure, re-setting, maths) and drawn by
  the site's own core and compared with its print; what stays flagged goes to the review page.
- **No model.** The formula conversion has no model answers: what the rules cannot read is flagged for review
  (`courses/<c>/maths_model.json` and `maths_hand.json`, the Python converter's paid and hand readings, are set aside
  and never read).

## Inputs

- `courses/<c>/course.json`: the course (series, papers, families, faces, options such as `formulas`, `originals`).
- `courses/<c>/papers/`: its question papers and marking instructions.
- `courses/<c>/index/<paper>.json`: the index, one per paper (made by `cli.ts index`, committed): every question's
  number, parts, labels, marks, regions on the pages, sheets and credits. Part labels key the paid classification.
- `courses/<c>/index_overrides.json` (the index's hand fixes), `corrections.json` (one-off hand changes of one paper,
  pinned to their glyphs), `outlines.json` (outline characters accepted on the review page), `text_overrides.json`
  (words a printed paper lost, put back by hand).
- For the site export: `courses/<c>/classification/` (the labels, `identical.json`'s merges), `taxonomy.md`,
  `relationships.json`, `answer_space.json` (a booklet course's spaces), `course.json`'s exam and sheets.
- `shared/vocabulary.json` (the face table, labels, phrases, footers, the fonts the run checks at start-up),
  `shared/glyph_keys.json` (glyphs named by hand), `shared/mathjax/` (the MathJax tuning).

## Stages

Per document, then per question in a worker (`docs/rewrite/design/architecture.md` sections 2-3 list every module):

1. **Reading** (`pdf/`): each PDF traced once into a raw cache; the page model: glyphs named (encodings, the face
   table, glyph keys), the readings (ligatures, circled numbers, minus signs, halos, fake bolds, flipped glyphs,
   outline characters), drawings and pictures with their paint order. `stage1-pdf.md`.
2. **Text and measures** (`text/`, `measures/`): rows, words, lines with their scripts, chunks; each document's body
   face and size, scripts, leading, spacing and kerning; furniture (headers, footers, margins, repeated rules).
   `stage1-text.md`.
3. **The index** (`index/`): questions, schemes, part labels, marks, regions; written per paper by `cli.ts index`.
   `stage1-index.md`.
4. **Structure** (`structure/`): every item of a question's regions claimed once, in order: furniture, slots,
   tables, formulas, decorations, answer space, text, figures; sections with their runs, options, shared content
   between parts (a part merged only when printed content crosses its border). `stage2-structure.md`.
5. **Formulas** (`maths/`): one formula tree from the glyphs and rules (fractions, roots, scripts, brackets, big
   operators, matrices), LaTeX with each glyph's expected place, settings per formula and an equation style per
   document, typeset in-process by MathJax. `stage3-formulas.md`.
6. **Assembly and re-setting** (`assemble/`, `reset/`): each piece's frame (the paper's pieces, the scheme's frames
   drawn as printed, the header band); a document printed in another face re-set in sqa-font at its printed size
   (letter spacing up to 5%, then room, one size per figure or table, or a flag). `stage2-assembly.md`.
7. **Writers** (`render/`): figure files and originals by replaying the PDF's own drawing operations (text as paths;
   a picture embedded denser than the site draws it drawn down to 8/3 px/pt, a JPEG where that halves its payload; a
   figure a PNG where its SVG would be over 2 MB or uses blend modes); the export (`q/<id>.json`, its working keys in
   `q/<id>.work.json`, its files). `stage2-output.md`, `stage4-5-site.md` 12.
8. **Checks** (`checks/`): coverage (every printed item held once), layout (each line where it printed), spacing,
   structure, re-setting, maths (each formula's ink against its print). `stage2-output.md` 5.2-5.3,
   `stage3-formulas.md` 5.12.
9. **The comparison** (`compare/`): each question drawn by the site's core in Chromium and compared with its print,
   plane by plane (words, formulas, lines, pictures, collisions, slots, overrun); the review list entries.
   `stage2-output.md` 5.5.
10. **The site export** (`tools/export-site.ts`): `site/data/<c>/` from the development export, the index and the
    classification: each question with its labels, command words and booklet spaces, identical copies merged, the
    index and search files (a supplementary sheet's words with its question's), the taxonomy with its relationships
    typeset, the profile, the sheets as page images, and one glyph sheet a course that the formulas draw from
    (`glyphs.svg`); every file written only when its bytes change. `stage4-5-site.md`.

## Running

```
node pipeline/run/cli.ts trace   --course C             # the PDFs into the raw cache (new papers)
node pipeline/run/cli.ts index   --course C [--check]   # the index files; a part tree change needs --accept-parts
node pipeline/run/cli.ts convert --course C [ids…]      # the per-question stages, their reports into reports.sqlite
node pipeline/run/cli.ts compare --course C [ids…]      # the comparison (questions whose export or code changed; --force: all)
node pipeline/run/cli.ts census  --course C             # every rule's decisions counted (rules firing in few questions)
node pipeline/run/cli.ts serve                          # the review page, http://127.0.0.1:8770/tools/devsite/review.html
node pipeline/run/cli.ts export-site --course C         # the site's dataset (then .venv/bin/python site/build.py)
```

- `--all-courses` for every course; ids, `--sample` (every tenth and the costliest tenth), `--testset` or `--failed
  [stage]` to choose questions; `--stages a,b`; `--workers N`. One course per call: one call's workers keep every
  course's documents.
- Outputs, in `courses/<c>/pipeline/` (not in git): `export/` (the development export), `reports.sqlite` (each
  question's stage reports, comparison and review list), `cache/` (raw traces, measures, MathJax results, figures,
  captures), `snapshots/` (regress), `progress.txt`.
- A part tree change: a few changed parts are re-classified by hand in the classification files; a number that would
  need a batch run waits for the maintainer.

## Checking a change

- Convert and compare the questions the change touches, and a few it should not change, before and after:
  `cli.ts convert --course C id…`, `cli.ts compare --course C id…`.
- The questions' reports and comparison: a copy of the course's `pipeline/reports.sqlite` before, its `report` and
  `compare` tables against the run's after (each failure code and each comparison check, question by question).
- A reading change: `node pipeline/tools/regress.ts save NAME --course C --pages --measures` before, `diff NAME` after:
  the page model and the measures compared by value (numbers within 0.01 pt).
- `node pipeline/tools/explain.ts --course C ID [glyphs | rows | claims | reset | why SELECTOR]`, and `explain.ts
  --course C SOURCE page N --svg out.svg` or `index PAPER`: what the pipeline read and which rules decided it.
- The full run of every course once the touched questions are right; on the second machine for heavy runs.
- `npm run check` (types) and `npm run test:pipeline` (unit tests, seconds) on every change; `npm test` after a site
  export (the site walked, and `pipeline/tools/fontcheck.ts`: no font of the papers' named on the site).

## Review

The review page (`tools/devsite/review.html`, served by `cli.ts serve`) shows each question as printed beside as
converted, its scheme and its labels, with what the checks and the comparison flagged; its "malformed" filter lists
what a reader would see broken. Verdicts are written to `courses/<c>/review.json` with the side's digest, so a side
that changed since its verdict is listed first.
