# The SQA subjects

Which of Qualifications Scotland's National 5, Higher and Advanced Higher courses and questions the site takes. The
course picker lists them by curriculum area (`CATALOGUE` in `site/js/nav.js`). Adding a course:
[adding_a_course.md](adding_a_course.md).

## What the site leaves out

A series leaves questions out by number, part, section or id (`left_out` in `course.json`), and the index leaves out those it
cannot give whole (`Course.leftOut`):

- every listening paper;
- papers done on a computer: N5 Administration and IT, and Higher Applications of Mathematics' spreadsheet and R
  questions (`software`);
- questions about the candidate's own work: Dance's, Higher Physical Education's Section 2;
- AH Geography: each question is built on an OS map, overlay and items, some on an atlas;
- Accounting: answers on templates and workbooks, schemes as spreadsheet grids;
- questions a paper has lost for copyright, even where the notice links to the picture
  ([../converter/2_index.md](../converter/2_index.md#removed-for-copyright));
- coursework.

| Left out whole | Why |
|---|---|
| Music (N5, Higher, AH, AH Portfolio), Music Technology (N5, Higher) | Listening |
| Administration and IT (N5) | On a computer. Higher stays |
| AH Geography | As above |
| Accounting (N5, Higher, AH) | As above |
| Dance (N5, Higher) | The candidate's own dancing and chosen works |
| Gàidhlig (N5, Higher, AH) | Written wholly in Gaelic, which the converter doesn't read |

Kept:

- a short source with its question, even several together (including Modern Studies' and Politics' per-question source
  sets); a scenario or data inside a question; a map many questions use; a picture with its question;
- a case study or passage that sets the scene for questions marked on the course's knowledge: N5 and Higher Business
  Management's Section 1, AH Economics' Section 1, Environmental Science's case studies, AH Biology's passage question;
- a case study or passage the questions are marked on, its own booklet shown beside them: AH Business Management's Case
  Study (2019's lost for copyright); N5 and Higher English's reading passages and Scottish text extracts, with the lines
  each question names (Higher's 2017 and 2018 reading passages lost for copyright; N5's printed in its paper), AH
  English's Textual Analysis texts; N5, Higher and AH Latin's prescribed texts, a sheet each author, with the lines
  each question names; N5 Drama's Section 2 stimuli;
- extended answers marked point by point;
- a passage translated whole, the scheme's blocks its parts: N5, Higher and AH Latin's Translating;
- essays marked against a grid or bands, each criterion its own mark (`essays` in `course.json`), or the question's
  marks where the grid sets no split: Higher History's Paper 1, AH History, Higher Philosophy's Paper 1, Higher and AH
  Classical Studies, Higher Sociology, N5 and Higher English's critical essays, AH English's Literary Study, AH Modern
  Studies, Higher and AH RMPS, Higher Politics' Paper 2, Higher Drama, Higher Media.
