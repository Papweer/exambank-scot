# Higher English: classification vocabulary

The course's own vocabulary for the classification: its units and topics (routine and challenging aren't labelled:
`unlabelled` in `course.json`). The fields themselves are defined for every course in
`shared/classification/fields.md`, and the kinds of task are the english family's
(`shared/classification/kinds/english.md`); `docs/courses/classification.md` says how a course is classified. The
course has no relationships sheet, so a part's relationships are always empty. Use the codes exactly.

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
- `RUAE.understanding` — Understanding (identifying, explaining and summarising the writer's ideas in the candidate's own words)
- `RUAE.analysis` — Analysis (analysing word choice, imagery, sentence structure, tone and other language features)
- `RUAE.link` — Link (showing how a sentence or lines link earlier and later parts of the writer's argument)
- `RUAE.evaluation` — Evaluation (evaluating how effective a feature, opening, title or conclusion is)
- `RUAE.comparison` — Comparison (identifying key areas of agreement or disagreement across both passages)

### SCOT — Scottish text
- `SCOT.byrne` — John Byrne: The Slab Boys (drama)
- `SCOT.murray` — Donald S. Murray: Sequamur (drama)
- `SCOT.stewart` — Ena Lamont Stewart: Men Should Weep (drama)
- `SCOT.crichton_smith` — Iain Crichton Smith: short stories (prose)
- `SCOT.fagan` — Jenni Fagan: The Sunlight Pilgrims (prose)
- `SCOT.stevenson` — Robert Louis Stevenson: Dr Jekyll and Mr Hyde (prose; The Strange Case of Dr Jekyll and Mr Hyde)
- `SCOT.stories` — Short story collection (Scottish short stories anthology, including Duncan Williamson)
- `SCOT.poems` — Poetry collection (Scottish poetry anthology, including Rhoda Bulter)
- `SCOT.dharker` — Imtiaz Dharker: poetry (poetry)
- `SCOT.duffy` — Carol Ann Duffy: poetry (poetry)
- `SCOT.lochhead` — Liz Lochhead: poetry (poetry)
- `SCOT.maccaig` — Norman MacCaig: poetry (poetry)
- `SCOT.jamie` — Kathleen Jamie: poetry (poetry)
- `SCOT.paterson` — Don Paterson: poetry (poetry)

### ESSAY — Critical essay
- `ESSAY.drama` — Drama (critical essay on a studied drama text)
- `ESSAY.prose_fiction` — Prose fiction (critical essay on a studied prose fiction text)
- `ESSAY.prose_non_fiction` — Prose non-fiction (critical essay on a studied prose non-fiction text)
- `ESSAY.poetry` — Poetry (critical essay on studied poetry)
- `ESSAY.film_tv` — Film and television drama (critical essay on a studied film or television drama)
- `ESSAY.language` — Language (critical essay on a studied language text)

### OFF — Off the course
- `OFF.mcgrath` — John McGrath: The Cheviot, the Stag and the Black, Black Oil (drama; retired from the Scottish set text list after 2025)
- `OFF.galloway` — Janice Galloway: The Trick Is To Keep Breathing (prose; retired from the Scottish set text list after 2018)
- `OFF.gibbon` — Lewis Grassic Gibbon: Sunset Song (prose; retired from the Scottish set text list after 2025)
- `OFF.jenkins` — Robin Jenkins: The Cone-Gatherers (prose; retired from the Scottish set text list after 2025)
- `OFF.mackay_brown` — George Mackay Brown: short stories (prose; retired from the Scottish set text list after 2025)
- `OFF.burns` — Robert Burns: poetry (poetry; retired from the Scottish set text list after 2025)
- `OFF.maclean` — Sorley MacLean: poetry (poetry; retired from the Scottish set text list after 2025)
