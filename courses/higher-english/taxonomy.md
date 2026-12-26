# Higher English: classification vocabulary

The course's own vocabulary for the classification: its units and topics (challenging isn't labelled: `unlabelled` in
`course.json`). The fields themselves are defined for every course in `shared/classification/fields.md`, and the kinds
of task are the english family's (`shared/classification/kinds/english.md`); `docs/courses/classification.md` says how a
course is classified. The course has no relationships sheet, so a part's relationships are always empty. Use the codes
exactly.

## Topics
The units are the exam's three sections: Paper 1's reading for understanding, analysis and evaluation, Paper 2 Section
1's Scottish text, and Paper 2 Section 2's critical essay, plus `OFF` for retired Scottish set texts. Every part's
topic is determined by rule or from its kind: Paper 1 (`RUAE`) maps one-to-one from its kind (`understanding`,
`analysis`, `link`, `evaluation`, `comparison`), Paper 2 Section 1 (`SCOT` or `OFF`) comes from the set text printed
above the extract, and Paper 2 Section 2 (`ESSAY`) comes from the printed genre heading.

Kinds in this course: Paper 1 (RUAE) sets `understanding`, `analysis`, `link`, `evaluation` and `comparison` (the final
5-mark question comparing both passages) — never `wider_text` or `essay`. Paper 2 Section 1 (Scottish text) sets
`understanding`, `analysis`, `evaluation` and `wider_text` (the final 10-mark question referring to elsewhere in the
text or to at least one other poem or short story). Paper 2 Section 2 (Critical essay) is always `essay`.

### RUAE — Reading for understanding, analysis and evaluation
- `RUAE.understanding` — Understanding
- `RUAE.analysis` — Analysis
- `RUAE.link` — Link
- `RUAE.evaluation` — Evaluation
- `RUAE.comparison` — Comparison

### SCOT — Scottish text
- `SCOT.byrne` — John Byrne: The Slab Boys
- `SCOT.murray` — Donald S. Murray: Sequamur
- `SCOT.stewart` — Ena Lamont Stewart: Men Should Weep
- `SCOT.crichton_smith` — Iain Crichton Smith: short stories
- `SCOT.fagan` — Jenni Fagan: The Sunlight Pilgrims
- `SCOT.stevenson` — Robert Louis Stevenson: Dr Jekyll and Mr Hyde
- `SCOT.stories` — Short story collection
- `SCOT.poems` — Poetry collection
- `SCOT.dharker` — Imtiaz Dharker: poetry
- `SCOT.duffy` — Carol Ann Duffy: poetry
- `SCOT.lochhead` — Liz Lochhead: poetry
- `SCOT.maccaig` — Norman MacCaig: poetry
- `SCOT.jamie` — Kathleen Jamie: poetry
- `SCOT.paterson` — Don Paterson: poetry

### ESSAY — Critical essay
- `ESSAY.drama` — Drama
- `ESSAY.prose_fiction` — Prose fiction
- `ESSAY.prose_non_fiction` — Prose non-fiction
- `ESSAY.poetry` — Poetry
- `ESSAY.film_tv` — Film and television drama
- `ESSAY.language` — Language

### OFF — Off the course
- `OFF.mcgrath` — John McGrath: The Cheviot, the Stag and the Black, Black Oil
- `OFF.galloway` — Janice Galloway: The Trick Is To Keep Breathing
- `OFF.gibbon` — Lewis Grassic Gibbon: Sunset Song
- `OFF.jenkins` — Robin Jenkins: The Cone-Gatherers
- `OFF.mackay_brown` — George Mackay Brown: short stories
- `OFF.burns` — Robert Burns: poetry
- `OFF.maclean` — Sorley MacLean: poetry
