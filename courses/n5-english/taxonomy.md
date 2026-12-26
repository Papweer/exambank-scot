# National 5 English: classification vocabulary

The course's own vocabulary for the classification: its units and topics (challenging isn't labelled: `unlabelled` in
`course.json`). The fields themselves are defined for every course in `shared/classification/fields.md`, and the kinds
of task are the english family's (`shared/classification/kinds/english.md`); `docs/courses/classification.md` says how a
course is classified. The course has no relationships sheet, so a part's relationships are always empty. Use the codes
exactly.

## Topics
The units are the exam's three sections: Paper 1's reading for understanding, analysis and evaluation, Paper 2 Section
1's Scottish text, and Paper 2 Section 2's critical essay, plus `OFF` for retired Scottish set texts. Every part's
topic is determined by rule or from its kind: Paper 1 (`RUAE`) maps one-to-one from its kind (`understanding`,
`analysis`, `link`, `evaluation`), Paper 2 Section 1 (`SCOT` or `OFF`) comes from the set text printed above the
extract, and Paper 2 Section 2 (`ESSAY`) comes from the printed genre heading.

Kinds in this course: Paper 1 (RUAE) sets `understanding`, `analysis`, `link` and `evaluation` — never `comparison`
(National 5 has a single passage), `wider_text` or `essay`. Paper 2 Section 1 (Scottish text) sets `understanding`,
`analysis`, `evaluation` and `wider_text` (the final 8-mark question referring to elsewhere in the text or to at least
one other poem or short story). Paper 2 Section 2 (Critical essay) is always `essay`.

### RUAE — Reading for understanding, analysis and evaluation
- `RUAE.understanding` — Understanding
- `RUAE.analysis` — Analysis
- `RUAE.link` — Link
- `RUAE.evaluation` — Evaluation

### SCOT — Scottish text
- `SCOT.greig` — David Greig: Yellow Moon
- `SCOT.spence` — Alan Spence: Sailmaker
- `SCOT.di_mambro` — Ann Marie di Mambro: Tally's Blood
- `SCOT.percy` — Ely Percy: Duck Feet
- `SCOT.stories` — Short story collection
- `SCOT.stevenson` — Robert Louis Stevenson: Dr Jekyll and Mr Hyde
- `SCOT.donovan` — Anne Donovan: short stories
- `SCOT.poems` — Poetry collection
- `SCOT.duffy` — Carol Ann Duffy: poetry
- `SCOT.morgan` — Edwin Morgan: poetry
- `SCOT.maccaig` — Norman MacCaig: poetry
- `SCOT.kay` — Jackie Kay: poetry

### ESSAY — Critical essay
- `ESSAY.drama` — Drama
- `ESSAY.prose` — Prose
- `ESSAY.poetry` — Poetry
- `ESSAY.film_tv` — Film and television drama
- `ESSAY.language` — Language

### OFF — Off the course
- `OFF.munro` — Rona Munro: Bold Girls
- `OFF.robertson` — James Robertson: The Testament of Gideon Mack
- `OFF.jenkins` — Robin Jenkins: The Cone-Gatherers
- `OFF.crichton_smith` — Iain Crichton Smith: short stories
- `OFF.kidnapped` — Robert Louis Stevenson: Kidnapped
