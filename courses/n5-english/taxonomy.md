# National 5 English: classification vocabulary

The course's own vocabulary for the classification: its units and topics (routine and challenging aren't labelled:
`unlabelled` in `course.json`). The fields themselves are defined for every course in
`shared/classification/fields.md`, and the kinds of task are the english family's
(`shared/classification/kinds/english.md`); `docs/courses/classification.md` says how a course is classified. The
course has no relationships sheet, so a part's relationships are always empty. Use the codes exactly.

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
- `RUAE.understanding` — Understanding (identifying, explaining and summarising the writer's ideas in the candidate's own words)
- `RUAE.analysis` — Analysis (analysing word choice, imagery, sentence structure, tone and other language features)
- `RUAE.link` — Link (showing how a sentence or lines link earlier and later parts of the writer's argument)
- `RUAE.evaluation` — Evaluation (evaluating how effective a feature, opening, title or conclusion is)

### SCOT — Scottish text
- `SCOT.greig` — David Greig: Yellow Moon (drama)
- `SCOT.spence` — Alan Spence: Sailmaker (drama)
- `SCOT.di_mambro` — Ann Marie di Mambro: Tally's Blood (drama)
- `SCOT.percy` — Ely Percy: Duck Feet (prose)
- `SCOT.stories` — Short story collection (Scottish short stories anthology, including Helen McClory)
- `SCOT.stevenson` — Robert Louis Stevenson: Dr Jekyll and Mr Hyde (prose; The Strange Case of Dr Jekyll and Mr Hyde)
- `SCOT.donovan` — Anne Donovan: short stories (prose)
- `SCOT.poems` — Poetry collection (Scottish poetry anthology, including The Twa Corbies)
- `SCOT.duffy` — Carol Ann Duffy: poetry (poetry)
- `SCOT.morgan` — Edwin Morgan: poetry (poetry)
- `SCOT.maccaig` — Norman MacCaig: poetry (poetry)
- `SCOT.kay` — Jackie Kay: poetry (poetry)

### ESSAY — Critical essay
- `ESSAY.drama` — Drama (critical essay on a studied drama text)
- `ESSAY.prose` — Prose (critical essay on a studied prose text)
- `ESSAY.poetry` — Poetry (critical essay on studied poetry)
- `ESSAY.film_tv` — Film and television drama (critical essay on a studied film or television drama)
- `ESSAY.language` — Language (critical essay on a studied language text)

### OFF — Off the course
- `OFF.munro` — Rona Munro: Bold Girls (drama; retired from the Scottish set text list after 2025)
- `OFF.robertson` — James Robertson: The Testament of Gideon Mack (prose; retired from the Scottish set text list after 2025)
- `OFF.jenkins` — Robin Jenkins: The Cone-Gatherers (prose; retired from the Scottish set text list after 2025)
- `OFF.crichton_smith` — Iain Crichton Smith: short stories (prose; retired from the National 5 Scottish set text list after 2025)
- `OFF.kidnapped` — Robert Louis Stevenson: Kidnapped (prose; retired from the National 5 Scottish set text list after 2018)
