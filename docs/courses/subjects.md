# The SQA subjects

Which of Qualifications Scotland's National 5, Higher and Advanced Higher courses and questions the site takes. The
course picker lists them by curriculum area (`CATALOGUE` in `site/js/nav.js`). Adding a course:
[adding_a_course.md](adding_a_course.md).

## What the site leaves out

A question that can only be practised whole is left out (`left_out` in `course.json`, `Course.leftOut`), and so is
a course left with a third of its exam or less:

- every listening paper;
- questions whose marks come from reading a passage or case study. The marking scheme decides, not the passage's length:
  English's RUAE, Scottish text and AH Textual Analysis; the languages' reading papers; Latin's Literary Appreciation;
  N5 Drama's Section 2;
- essays marked as a whole against a grid or bands: English's critical essay and AH Literary Study; the languages'
  writing; Higher History's Paper 1 and AH's essays; Higher and AH Modern Studies' and RMPS's; Politics'; Higher
  Philosophy's Paper 1; Higher and AH Classical Studies' essays; all of Higher Media and Higher Drama;
- whole-passage translations;
- papers done on a computer: N5 Administration and IT, and Higher Applications of Mathematics' spreadsheet and R
  questions;
- a course left with a third of its exam or less: Higher and AH Modern Studies, Higher and AH RMPS, N5 Drama, Politics;
- AH Geography: each question is built on an OS map, overlay and items, some on an atlas;
- questions a paper has lost for copyright, even where the notice links to the picture
  ([../converter/2_index.md](../converter/2_index.md#removed-for-copyright));
- coursework.

| Left out whole | Why |
|---|---|
| English, Latin (N5, Higher, AH) | Passages, essays, translation |
| French, German, Spanish, Italian, Chinese Languages, Urdu, Gaelic (Learners); ESOL; Gàidhlig | Listening, reading from texts, writing, translation |
| Music (N5, Higher, AH, AH Portfolio), Music Technology (N5, Higher) | Listening |
| Administration and IT (N5) | On a computer. Higher stays |
| Politics (Higher) | Essays, leaving one 8-mark question |
| Media (Higher) | Essays or marked by bands. N5 stays |
| Drama (N5, Higher) | Essays; N5 left with 20 of 60 marks |
| Modern Studies, RMPS (Higher, AH) | Essays, leaving a third or less. N5 stays |
| AH Geography | As above |
| Accounting (N5, Higher, AH) | Answers on templates and workbooks, schemes as spreadsheet grids |
| Dance (N5, Higher) | Answers about the candidate's own dancing and chosen works |

Kept:

- a short source with its question, even several together; a scenario or data inside a question; a map many questions
  use; a picture with its question;
- a case study or passage that sets the scene for questions marked on the course's knowledge: N5 and Higher Business
  Management's Section 1, AH Economics' Section 1, Environmental Science's case studies, AH Biology's passage question;
- AH Business Management's Case Study, its own booklet shown beside its questions (2019's lost for copyright);
- extended answers marked point by point;
- courses left with more than a third: Higher History (Paper 2), AH History, Higher Philosophy (Paper 2), AH Classical
  Studies.
