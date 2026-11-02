# The SQA subjects

Which of Qualifications Scotland's National 5, Higher and Advanced Higher courses the site takes, the courses already
in the bank, what the other subjects' papers need beyond what the site handles now, and the order of work. The exam
facts are the 2027 papers' as Qualifications Scotland's course pages, specifications and timetables give them: check
the specification before building a course. Adding a course step by step: [adding_a_course.md](adding_a_course.md).

Contents:

- [In short](#in-short)
- [What the site leaves out](#what-the-site-leaves-out)
- [The courses in the bank](#the-courses-in-the-bank)
- [What other subjects need](#what-other-subjects-need)
- [Subject by subject](#subject-by-subject)
- [Order of work](#order-of-work)
- [Where the papers are](#where-the-papers-are)
- [Permission](#permission)
- [Decisions](#decisions)

## In short

- In 2025-26, 46 National 5, 49 Higher and 32 Advanced Higher courses have an exam (Chinese Languages counted as its
  three courses). Without one: N5 Physical Education, Practical Cake Craft, Practical Metalworking and Practical
  Woodworking (no exam from 2025-26), AH Art and Design (both), Drama, Music Technology and Physical Education.
- The site leaves out what can only be practised whole, and Accounting and Dance. 58 of the 127 courses go; 69 stay,
  and the course picker lists those 69 (`CATALOGUE` less `NOT_TAKEN` in `site/js/nav.js`), a course without questions
  yet greyed out.
- All 69 courses are in the bank: Physics, Chemistry and Biology at all three levels, Higher Human Biology,
  Mathematics at all three levels, N5 and Higher Applications of Mathematics, AH Statistics and Mathematics of Mechanics,
  Computing Science, Graphic Communication, Design and Manufacture and Engineering Science at all three levels, N5
  Electronics, N5 and Higher Environmental Science, N5 and Higher Geography, History and Classical Studies at all three
  levels, N5 Modern Studies, N5 RMPS, N5 and Higher Psychology, N5 and Higher Sociology, Business Management and Economics
  at all three levels, Higher Administration and IT, N5 and Higher Care, Higher Childcare and Development, Health and Food
  Technology at all three levels, N5 and Higher Fashion and Textile Technology, N5 Practical Cookery, Higher Physical
  Education, N5 and Higher Philosophy, N5 and Higher Art and Design, Higher Photography and N5 Media.
- The site fits numbered questions with lettered parts, each part marked point by point, with a course's sheets
  beside them. Beyond that it handles: Section 1 multiple choice then Section 2; Paper 1 without a calculator and
  Paper 2 with one; named sections a candidate chooses between; answer booklets; supplementary sheets shown as
  printed; code; chemical equations as text; a course shown as printed; History's sources in a panel beside the
  questions naming them; "Question n" headings; choices of whole questions read for the totals; marking principles
  by type of question; Geography's OS maps as a paper's sheets.
- The other courses need some of: materials beyond History's labelled text sources (spreads of sources, charts and
  articles, a case study or passage several questions share); choice rules; their own subject families.

## What the site leaves out

What can only be practised whole, because it cannot be split into questions, is not on the site:

- every listening paper: one recording runs each;
- questions whose marks come from reading a passage or case study: the answers found in its words, or every point
  marked as related to it. The marking scheme decides, not the passage's length (the maintainer, 2026-10-30):
  English's RUAE, Scottish text and AH Textual Analysis; the languages' reading papers; Latin's Literary
  Appreciation; AH Business Management's Case Study booklet (12 pages, "Read ALL the information in the case study",
  its scheme crediting points "relating them to the case study"); N5 Drama's Section 2;
- essays, one question answered as a single essay and marked as a whole against a grid or bands: English's critical
  essay and AH Literary Study; the languages' writing tasks; Higher History's Paper 1 and AH's essays; Higher Modern
  Studies' Paper 1 and AH's essays; Politics' Paper 1 and Paper 2's 20-mark question; Higher Philosophy's Paper 1;
  Higher RMPS's 20-mark questions and AH's essays; Higher Sociology's essay; Higher and AH Classical Studies' essays;
  all of Higher Media and Higher Drama;
- whole-passage translations: Latin's Translating and the languages';
- papers done on a computer: N5 Administration and IT, and Higher Applications of Mathematics' spreadsheet and R
  questions (the rest of its paper stays);
- a course left with a third of its exam or less: Higher Modern Studies (28 of 80 marks), AH Modern Studies (30 of
  90), Higher RMPS (20 of 80), AH RMPS (30 of 90), N5 Drama (20 of 60), Politics (one 8-mark question);
- AH Geography (the maintainer, 2026-10-28): each of its two or three questions is built on the paper's OS map,
  tracing overlay and supplementary items, some on an atlas the site cannot give;
- questions a published paper has lost for copyright, their picture, case study or text replaced by a notice ("This
  image has been removed for copyright purposes"), even where the notice links to the picture (the maintainer,
  2026-10-30): N5 Art and Design 2018's questions 9 and 12; Higher Art and Design 2023's question 3; Higher Photography
  2025's question 4; N5 Media 2026's question 6; N5 Business Management 2016's and 2021's question 1; Higher Business
  Management 2017's and 2024's Section 1; old Higher Business Management 2013's question 1. The index reads the notice
  ([../converter/2_index.md](../converter/2_index.md#removed-for-copyright)); the courses in the bank have none.

So 53 courses go whole: English (3); Latin (3); French, German, Spanish, Italian, the three Chinese Languages and
Gaelic (Learners) at N5, Higher and AH, and Urdu at N5 and Higher (26); ESOL (2); Gàidhlig (3); Music (N5, Higher, AH,
and AH Music: Portfolio); Music Technology (N5, Higher); N5 Administration and IT; Politics; Higher Media; Drama (N5,
Higher); Modern Studies and RMPS at Higher and AH; AH Geography. Coursework (assignments, projects, portfolios,
performances) is not the site's either.

Two subjects are not taken either (the maintainer, 2026-10-30). Accounting (N5, Higher, AH), "a pain to support": its
answers are ledger accounts and financial statements written on templates (N5's a separate workbook), its schemes
spreadsheet grids marked cell by cell, on pages of their own sizes. Dance (N5, Higher), which does not fit the bank: its
questions are about the candidate's own dancing and the works they chose. That makes 58 courses out and 69 in.

Kept, as the rule is judged:

- a short source with its question, even when several are printed together (History's, Modern Studies', Classical
  Studies' sources and AH extracts; Economics' charts, tables and short articles; Higher Administration and IT's
  messages and forms); a scenario or data inside a question (Sociology, Care, PE); a map many separate questions use
  (Geography's OS extract); a picture with its question (Media's N5 poster, Photography, Art and Design);
- a case study or passage that sets the scene for questions marked on the course's knowledge, applied to it, with the
  data any science question reads (the maintainer, 2026-10-30):
  - N5 and Higher Business Management's Section 1: each case study is one question of 5-9 parts (N5 two of 20 marks,
    Higher one of 30), about a third of N5's parts read from it ("From the case study, identify …", "Using Exhibit 1,
    identify the trend"); 2025's schemes never name the case study, and 2014-17's papers say its questions "are
    mainly testing knowledge and understanding";
  - AH Economics' Section 1: a line-numbered article of about 370 words, then seven or eight questions, 30 marks.
    Question 1 defines terms at its line numbers and a few others lean on it ("Apart from delaying the increase in
    National Insurance …", 2022); the rest stand alone ("Describe the possible impacts of an ageing population on an
    economy", 2021 and 2025), and 2025's scheme takes nothing from it but question 1's line numbers;
  - Environmental Science's case study: N5's Section 2 (one question on a scenario and its 4-page source booklet, 20
    marks) and Higher's Paper 1 (four or five questions sharing one 4-page booklet, 20 marks), their parts mostly
    the course's knowledge in the scenario ("State what is meant by the term biofuel", a pressure to calculate);
  - AH Biology's question on its supplementary sheet (a passage of about 400 words and its figures, one question);
- extended answers marked point by point, not as a whole (History N5's 9-mark short essays, Modern Studies N5's
  8-mark answers, Biology's extended responses, the longer parts of the business and social subjects);
- courses left with more than a third: Higher History (Paper 2, 36 of 80), AH History (40 of 90), Higher Philosophy
  (Paper 2, 50 of 110), AH Classical Studies (50 of 100).

This takes off the list of needs: audio, music notation, scripts beyond sqa-font's Latin and Greek and accented
typing, set texts, essays typed on screen, the listening and ESOL answer keys, the permission for
passages, poems and recordings, and Accounting's statements on templates and spreadsheet schemes.

## The courses in the bank

| Course | Papers | Series (`course.json`) | What it exercises | Not in the bank |
|---|---|---|---|---|
| N5 Physics | 2014-2026 but 2021 | current (2018 on), first (2014-17) | A data sheet and a relationships sheet | 2021's resource paper; the 2026 course report |
| Higher Physics | 2015-2026 but 2021; old Higher 2007-15; Revised Higher 2012-15 | current, CfE, Revised, old | Half marks (`halves`), the old layout | Old and Revised Higher course reports (only 2007's); the 2026 report |
| AH Physics | 2016-2026 but 2021; old AH 2007-15; Revised AH 2013-15 | current, CfE, Revised, old | No multiple choice: one written section | Old AH course reports; the 2026 report |
| N5 Chemistry | 2014-2026 but 2021 | current, first | Challenging labels from the item statistics | |
| Higher Chemistry | 2015-2026 but 2021; old Higher 2007-15; Revised Higher 2012-15 | current, CfE, Revised, old | Equations as text, the data booklet's edition noted beside older papers | The data booklet's 2008 and 2014 editions; reports before 2022 |
| AH Chemistry | 2016-2026 but 2021; old AH 2007-15; Revised AH 2013-15 | current, CfE, Revised, old | Challenging labels from the item statistics | The older data booklet editions; reports before 2022 |
| N5 Biology | 2014-2026 but 2021 | current (2018 on), first (2014-17) | Labels by Sonnet 5.5 (classification.md, Decisions) | 2020's Section 1 Q21-22 (a page lacking); 2021's resource paper |
| Higher Biology, Higher Human Biology | 2015-2026 but 2021; Revised Higher 2012-15; old Higher 2007-15 | current (2019 on), CfE (2015-18), Revised, old | Either/or extended responses (`alternatives`); old and Revised Higher's Section C numbered from 1 again (`parts: 3`) | Human Biology 2020's Section 1 Q9 (a page lacking) |
| AH Biology | 2016-2026 but 2021; Revised AH 2013-15; old AH 2007-15 | current, CfE, Revised, old | Supplementary sheets split off, each beside its question; old AH's Section C units (Biotechnology, Animal Behaviour, Physiology, Health and Exercise) as parts 3-5, each numbered from 1 (`part_names`), their content off the current course as `OFF` topics | 2020's Section 2 Q10 (pages lacking) |
| AH Mathematics | 2016-2026 but 2020; old AH 2007-15 | current (two papers), CfE, old | The mathematics family, Paper 1 and Paper 2, answer booklets, printed scheme titles, `originals` | The 2026 course report |
| N5 Mathematics | 2014-2026 | current (2022 on), longer (2018-21), first (2014-17) | Paper 1 without a calculator and Paper 2 with one; 36 of 2020's questions set again in 2021 (`identical.json`) | |
| Higher Mathematics | 2015-2026; old Higher 2007-15 | current (2020 on), 2019's, CfE, old (2008-15), old 2007 | Old Higher's multiple choice in Paper 1 and written answers after it (`written_after_mcq`, `mcq_marks`); 33 of 2020's questions set again in 2021 and 8 of old 2015's in the CfE paper | |
| N5 Applications of Mathematics | 2014-2026 but 2020 | current, longer, first (Lifeskills Mathematics, 2014-17) | Reports that band whole parts Challenging | |
| Higher Applications of Mathematics | 2022-2026 | current | One written paper, 39 of the 54 questions: the spreadsheet and R tasks left out (`software`); pre-released data booklets as sheets | |
| AH Statistics | 2016-2025 but 2020 | current (2021 on, two papers), CfE (one paper) | `paper_sections`, the Statistical Formulae and Tables as a sheet | |
| AH Mathematics of Mechanics | 2016-2026 but 2020 | current (2024 on), 2021-23's, CfE | Relative velocity's prescripts (ₚv_Q) | |
| N5, Higher, AH Computing Science | N5 2014-2026, Higher 2015-2026 (both but 2020), AH 2016-19 and 2022-26 | by format | The computing family, Database or Web, code in sqa-code, Times code in sqa-serif, ruled answer space, unknown faces drawn | Higher and AH reports before 2022; the 2026 reports; N5's 2016-2019 prose reports not read |
| N5, Higher, AH Graphic Communication | N5 2014-2026, Higher 2015-2026 (both but 2020), AH 2016, 2018-19, 2021-26 | by format | The technologies family, supplementary sheets as vector pages (turned pages upright, spreads side by side), CMYK photographs | AH 2017's paper; reports before 2022 |
| N5, Higher, AH Design and Manufacture | N5 2014-15 and 2017-26, Higher 2015-2026 (both but 2020), AH 2022-26 | by format | Named sections, answer booklets sized from another course's (`answer_space_like`) | N5 2016's paper, AH 2016-2019's papers (only their schemes found) |
| N5, Higher Geography | N5 2014-2026, Higher 2015-2026 (both but 2020); old Higher 2008-15 | N5 current (2018 on), first (2014-17); Higher current (two papers, 2019 on), CfE (2015-18), old (two papers) | The geography family; "Question n" headings (index G13), old Higher's "Question 1 (Rural Land Resources)"; choices read for the totals (G14), not modelled; the Ordnance Survey maps as the papers' sheets (5-8 MB JPEGs); prose schemes; marking principles by type (`principles.json`); parts marked together ("q"); old Higher's questions filed by unit (`exam`'s `units`) | Old Higher's 11 questions naming a map extract the bank has no file of (2008-10, 2013-15: `unmapped`); the 2026 reports; repeats not compared (`identical.json`) |
| N5, Higher, AH History | N5 2014-2026; Higher 2015-2026 (Paper 2 2019 on, CfE 2015-18's Section 1), old Higher 2013-14 (Paper 2); AH 2016-2026 (Part B), old AH 2014 (each field's Part 2) | N5 current, first (2015-17), 2014's (its 20 contexts each numbered from 1, `parts: 20`); Higher current (`paper_numbers`), CfE, old (`parts: 6`, its Special Topics); AH current, CfE, old (`parts: 22`, `scheme_parts`) | The history family; contexts as units by rule (G15); sources found and given to the questions naming them, converted as `source:` pieces (G16) and shown in a panel beside them; essays left out by heading or part (`left_out.headings`, `left_out.parts`); N5 2022-23's "(a) OR (b)"; marking principles by type (`principles.json`); no routine or challenging labels (Decisions) | Old Higher before 2013, old AH before 2014; the course reports (no labels taken from them) |
| N5, Higher, AH Engineering Science | N5 2014-2026, Higher 2015-2026 (both but 2020), AH 2016-19, 2021, 2023-26 | by format, current and first or CfE | The technologies family with calculations: data booklets as separate sheets, programs, flowcharts and logic (`program`), AH's worksheets as sheets, answered in the answer booklet at their parts | AH 2022 (its scheme is not published) |
| N5 Electronics | 2019, 2024-2026 | current | A data sheet issued apart; the one repeated question in the nine courses of 2026-10-30 (`identical.json`) | 2021 (not found); no paper was set in 2022 or 2023 |
| N5, Higher Environmental Science | N5 2014, 2018-2026 but 2020; Higher 2016-2026 but 2020 | N5 current, first; Higher current (two papers, 2019 on), CfE | Case studies with source booklets as sheets (Higher's page 02 filed into its booklet), either/or extended responses named by a rubric, `exam_format: 2027`, no routine | N5 2015-17 (2017's paper not found); N5 2021's Section 2, removed from the paper |
| N5, Higher, AH Classical Studies | N5 and Higher 2019-2026 but 2020; AH 2016-2026 but 2020 | one each | History's family: sources in the panel, photographs among them, marking principles by type, band grids (AH), contexts as units by rule | Higher's Paper 1 question 1 and AH's Part B, essays; N5 and Higher before 2019 (their papers not found) |
| N5 Modern Studies | 2014-2026 but 2020 | current (2018 on), first (2015-17), first2014 (`parts: 6`) | The social family; numbered sources with charts; source questions as units of their own; `dates` | |
| N5 RMPS | 2014-2026 but 2020 | current (2018 on), first (2015-17), first2014 (`parts: 15`) | Parts as units, by rule (`context_unit`); long schemes: 586 questions | |
| N5, Higher Psychology | N5 2014-15, 2017, 2019-2026 but 2020; Higher 2015-2026 but 2020 | N5 current, first (ruled, answered in the paper); Higher current, 2019-23's, first | The optional topics as units; `Question n — Title` | N5 2016 and 2018 (not found) |
| N5, Higher Sociology | N5 2015, 2017-2026 but 2020; Higher 2015, 2017-2026 but 2020 | N5 current, first (ruled, answered in the paper); Higher current, first | Higher's essay left out by its marks (`left_out.marks`); N5's sections by unit | 2016 (not found); N5 2014's scheme |
| N5, Higher, AH Business Management | N5 2014-2026, Higher 2015-2026 (both but 2020), old Higher 2007, 2011-15; AH 2016-2026 but 2020 | N5 current, first; Higher current, first, old (`parts: 2`); AH one | The business family; case studies with exhibits as materials; `exam_format: 2027`; AH's Section 1 left out (`left_out.sections`) | Questions removed for copyright (2.11 of the plan) |
| N5, Higher, AH Economics | N5 2014-2026, Higher 2017-2026, AH 2018-2026 (all but 2020) | N5 and Higher current, first; AH one | Articles and data as materials; AH's line-numbered article; diagrams to draw; neither routine nor challenging; `exam_format: 2027` at N5 and Higher | Higher 2015-16 and AH 2016-17 (not found) |
| Higher Administration and IT | 2015-2026 but 2020 | current, first | Section 1's scenario as a material | The 2026 report is not published |
| N5, Higher Care | N5 2018-2026, Higher 2019-2026 (both but 2020) | one each | The social family; sections as units; case studies as lead-ins or materials; `dates`. N5 has no challenging, Higher has | |
| Higher Childcare and Development | 2019-2026 but 2020 | one | As Care; `dates` (legislation and initiatives) | |
| N5, Higher, AH Health and Food Technology | N5 2014, 2017-2026; Higher 2016-2026 (both but 2020); AH 2018-2026 but 2020-21 | N5 and Higher current, first; AH current, first | The food_textiles family; labelled answer lines (N5); `dates`, with what last changed in the Topics; choices of whole questions in the modified years | N5 2015-16, Higher 2015 and AH 2016-17 (not found); AH 2021's scheme |
| N5, Higher Fashion and Textile Technology | N5 2018-2026 but 2020; Higher 2019, 2022-2026 | one each | Labelled answer lines (N5); schemes' tables inside rows | N5 2014-17 and Higher 2021 (not found) |
| N5 Practical Cookery | 2018-2026 but 2020 | one | Costing tables; neither routine nor challenging; `exam_format: 2027` | N5 2015-17 (not found) |
| Higher Physical Education | 2015-2026 but 2020 | current, first | Section 2 of 2019 on left out (`left_out.sections`), scenarios as materials; neither routine nor challenging | |
| N5, Higher Philosophy | N5 2014-2026, Higher 2015-2026 (both but 2020) | current, first each | Sections as units, N5's in the paper and ruled; Higher Paper 2 only from 2019, the essays to 2018 left out by their marks (`left_out.marks`); several ticks stay printed boxes | |
| N5, Higher Art and Design | N5 2014-2026, Higher 2015-2026 (both but 2020) | current, first each | Colour pictures in the question; whole-question choices; neither routine nor challenging | N5 2018's Q9 and Q12 and Higher 2023's Q3 removed |
| Higher Photography | 2019-2026 but 2020 | one | Tick-box multiple choice (`ticks`), keys printed as pictures set by hand (`key`), colour supplementary sheets; neither routine nor challenging | 2021's sheet not published: the paper prints its pictures. 2025's Q4 removed |
| N5 Media | 2014, 2016-2026 but 2020 | current, first | Section 2's three texts as pictures in the question; neither routine nor challenging; `exam_format: 2027` | 2015 (not found); 2026's Q6 removed |

Each course goes over the review page before it is published. What is left failing per course is in
[../known_issues.md](../known_issues.md). What they needed was surveyed in [../../](../../).

## What other subjects need

Each need: the courses that have it, what the site does now, and what to build. The tables under
[Subject by subject](#subject-by-subject) name the needs by their words in italics.

### 1. Papers and sections: *papers*

- **Who:** every course. Mathematics has Paper 1 without a calculator and Paper 2 with one. Computing Science has
  Section 1 and then a choice of Database or Web. Some courses keep only one of their papers (Higher History's Paper
  2, Higher Philosophy's Paper 2). From the 2027 exams the Higher sciences are one paper of two sections (Section 1
  twenty multiple-choice questions), as the N5 sciences already are.
- **Now:** a series has `parts` (2: the numbering starts again in part 2) and `mcq` (with two parts, part 1 is
  multiple choice when it is over 0; with one, the first `mcq` questions are), `calculator` per part and `sections`
  printed as "SECTION n" headings (`Course.isMcq`, `tools/common.py` `is_mcq`). `exam` takes three shapes: `mcq` and
  `written`, `noncalc` and `calc`, or named sections with `or` for a choice
  ([adding_a_course.md](adding_a_course.md#2-coursejson)). Paper 2 is found at a page saying "Paper 2" and "Total
  marks" once Paper 1's questions are seen, or where the numbering starts again (`pipeline/index/questions.ts`). Share
  links pack parts 1 and 2 and questions up to 63 (`codeOf` in `site/js/app.js`; other ids go in the long `~id`
  form).
- **To build:**
  - each series listing its papers and each paper its sections (name, marks, minutes, calculator, multiple choice,
    where numbering restarts, its choice rules, what of it the site leaves out, the booklets it comes in), read by
    every tool and page in place of `parts` and `mcq`;
  - the site going by paper or section where a course's are different tasks; a paper whose other paper is left out
    built alone;
  - share codes for a third paper or section.

### 2. Sources beside their question: *material*

- **Who:** History's sources (N5 each boxed above its question; Higher Paper 2 and AH four printed together before
  the questions, each question using one or two); Modern Studies' (N5: three to a question across an "[OPEN OUT]"
  spread); Classical Studies' translated texts and pictures of sites and artefacts; Geography's OS map extract, a
  colour insert used by many questions, with photographs, graphs and charts keyed to it; Economics' charts, tables
  and short articles; Sociology's research scenario; Care's case studies; PE's scenario with its graph or table;
  Higher Administration and IT's messages and forms; N5 and Higher Business Management's case studies with their
  exhibits (charts, tables, web pages, financial statements; each case study one question's); AH Economics' article
  (one source for seven or eight questions, line-numbered); Environmental Science's case studies and source booklets
  (N5's one question's, Higher's Paper 1 four or five questions').
- **Now:** a question is everything from its number to the next number or section heading. Lines setting up several
  questions ("Questions 24 and 25 refer to …") go to the first named, and lines above Question 1 naming it ("For
  questions 1 (a) to (f), refer to …") start its region; text between questions sticks to the question before.
  History's sources are found apart (G16: each source's block from its label or lead-in, "Source A", to the next
  block, number, label, heading or rubric, on over a page's foot), cut out of every question's regions and given to the
  question naming them (a part naming one, to the part), converted as its `source:A` … pieces
  ([../format.md](../format.md#a-question)): every source in the History papers is named by exactly one question.
  The site shows them in a panel beside the question, a tab a source; the builder prints them above it; the model is
  given them with the question. Geography's OS map is a paper's sheet (7). What else is shared is the course's sheets
  and a paper's supplementary sheets, shown as vector pages beside the questions that use them (Graphic
  Communication's); the model is given a supplementary sheet's words with its question. Any other text before
  Question 1 is lost.
- **To build:**
  - History's reader (G16) taking numbered sources ("Source 1") and sources that are figures (charts, tables,
    photographs) as it takes "Source A" and its text: Modern Studies' three to a question across a spread, Classical
    Studies' pictures of sites and artefacts, Economics' charts, tables and short articles, Business Management's
    exhibits (the maintainer, 2026-10-30);
  - a case study, scenario or passage printed before the questions it serves given to them, by its lead-in ("The
    following questions are based on the case study", "Read the following source and attempt ALL questions that
    follow", "answer the question below"), not to the question before as text between questions is now: Business
    Management, AH Economics, Care, Higher Administration and IT, PE; AH Economics' line numbers kept beside its
    article as printed, for question 1's "(line 16)";
  - in the format, a paper's materials with an id, one serving several questions or parts (AH Economics' article,
    Higher Environmental Science's source booklet; none does in History), and each question or part naming the
    materials it draws on as `uses` (its answer needs it: AH Economics' question 1, a "From the case study" part) or
    `context` (it only sets the scene: most of AH Economics' Section 1); several files a paper (the maintainer,
    2026-10-30);
  - on the site, if practice sets show the need, questions sharing a material kept together in a set so it is read
    once (the panel is built, `uses` and `helps` opening it and `context` a closed tab, and Practice shows only the
    parts a filter matches, so a topic drill reads a case study once for its matching parts:
    [pages.md](../site/pages.md#sources));
  - the reading parts of a case study ("From the case study, identify …", "Using Exhibit 1, identify the trend") a
    kind of their own in the business family, so a topic drill can leave them out by default and the exam's own
    order keep them;
  - in the converter, the question finder keeping section headings and choice instructions as section data;
  - the builder printing a material as the exam does where it is not above its question (on the facing page, as an
    insert).

### 3. Choices: *choice*

- **Who:** Biology and Human Biology (Higher's extended responses "Attempt either A or B"; AH's "Discuss" pair);
  Environmental Science (one either/or); AH Economics (Section 3, one of four); History (one part in each section: an N5
  candidate answers about 15 of 95 questions); N5 Modern Studies (one part of two in each section); N5 RMPS (one part in
  each section, about 12 of 50 questions); Psychology (topic options); Geography (N5 question 1 or 2, two global issues
  of six; Higher two of four: picked by filtering, see [Decisions](#decisions)); Classical Studies (Higher five of
  seven; AH one section of four); Art and Design (image questions of five in each section).
- **Now:** a choice of whole sections (Computing Science's Database or Web), and a question's alternatives ("Attempt
  either A or B", Biology's extended responses; N5 History 2022-23's "(a) OR (b)"): parts "A" and "B", the question's
  marks one alternative's, named in the site's question as `alternatives`
  ([../converter/2_index.md](../converter/2_index.md#part-labels)); the site counts one alternative's marks,
  self-marking takes the higher, and the builder's breakdown splits the alternatives evenly. Choices of whole
  questions ("EITHER Question 1 OR Question 2", "Attempt any TWO", nested ones: AH History's two essays of five in
  each field) are read for the paper's totals (G14, `unanswered()` in `pipeline/index/facts.ts`) but not modelled: a
  learner picks by filtering (Decisions). History's contexts are its units by rule (G15), so a learner filters by the
  parts they study. Questions take their section from the "SECTION n" heading they are printed under, or from their
  unit on a paper that prints none (`exam`'s `units`); Browse and a question's details name the sections, Practice
  offers a full exam with either choice, and the builder prints "Attempt EITHER Section 2 OR Section 3" and counts one
  of them in its total and time. Otherwise every question is to be attempted, a question's parts' marks must add up to
  its own (`tools/check.py`), and a bold "OR" line is page furniture.
- **To build:** choice rules in the papers' data (one of a group, either/or parts, any n of m); a question's option
  as a label; the builder printing the rubric and totalling a paper by its rules. A learner picks their options by
  filtering; the site does not remember them (Decisions).

### 4. Extended answers: *writing*

- **Who:** answers of a paragraph or more, marked point by point (History, Modern Studies, Business Management,
  Economics, Biology, Health and Food Technology, Psychology, Classical Studies, Art and Design).
- **Now:** answers are written on paper, and Practice shows the scheme to mark them by. The builder gives a part the
  space it had in the exam. A course answered in a separate booklet (`"answers": "booklet"`) gets an answer booklet
  per paper, each part's space read from the SQA's published booklets or sized from its marks
  (`tools/answer_space.py`, `answer_space_like` where none is published); its question papers print no space.
  Geography and History are answered so (the booklet `SOCIAL_BOOKLET` in `site/js/profiles.js`, spaces sized from N5
  Design and Manufacture's).
- **To build:** the same for the other courses answered in a booklet (the other social subjects, Higher Mathematics,
  Health and Food Technology), with lined pages where their booklets have lines.

### 5. Marking by criteria: *criteria*

- **Who:** Chemistry's and Physics' open-ended questions (3, 2, 1 or 0); Biology's capped point lists; Mathematics'
  mark a bullet with generic and illustrative schemes; Economics' identify, explain and develop codes; the social
  subjects' capped lists per type of question and general principles per command word; PE's and Photography's
  example lists; AH Classical Studies' band grid for its comparison question, which stays (the maintainer, 2026-10-30).
- **Now:** every scheme is drawn as printed, with its own columns and titles
  ([../site/rendering.md](../site/rendering.md)); a marked part has a whole-number max mark (or halves, `halves`);
  self-marking is a bar from 0 to the max. A scheme that marks by type of question (Geography's, History's) has its
  general principles and each type's principles read (`pipeline/index/principles.ts`), kept once per course revision
  in `principles.json`, each question linked to its set and types (`principles`,
  [../format.md](../format.md#marking-schemes)); the site folds them into a line over the scheme, and the builder
  prints the general principles once. A question's types are found by its command words: N5 Geography links 193 of
  200 questions, Higher 151 of its current 162 (their commands mid-sentence); old Higher Geography 2014-15 print
  general principles but no types (not read) and AH History 2022 prints none. Other courses' general principles
  before the questions are skipped: the scheme's rows start after them (`pipeline/index/scheme.ts`).
- **To build:** the other social subjects' types by their command words, and a type named mid-sentence; Economics'
  identify, explain and develop codes.

### 6. Answers the site could check: *answers*

- **Checkable:** multiple choice (A-D in Biology and Chemistry; A-E in Physics and Higher Philosophy; some options
  photographs in Photography); several ticks (Philosophy, Graphic Communication's drawn options); matching
  (Philosophy, Geography); numbers within a tolerance (Engineering Science, Electronics); Geography's distances and
  grid references.
- **On paper:** graphs, structural formulae, economic diagrams, trace tables,
  wireframes, true-scale and technical drawings, sketches, argument diagrams.
- **Now:** one letter is the only answer given on screen, by the letter column, a letter key, or a click on the option
  where it is printed (`optionBoxes` in `site/js/ui.js`, the same regions the answer is boxed in). One tick is given the
  same way (the maintainer, 2026-10-30): no letters and no Show answer, one line in the letter column's place ("Tick a
  box on the question"), the whole option the target, its box drawing a ✓ when clicked and marked as a letter is. In
  the data the options are numbered in reading order, never shown; a scheme's answer in words ("Aperture") is matched
  to its box by text. Everything else is self-marked, several ticks included.
- **To build:**
  - several ticks on the same mechanism: they toggle, with a Check once one is ticked, each box marked right or wrong
    and how many to tick taken from the scheme;
  - other kinds the site could check (matching, a number within a tolerance) serve a few courses and can wait; the
    rest stays on paper, the printed paper keeping its grid, template or blank and Practice showing the scheme's model
    answer.

### 7. Pictures, maps and colour: *colour*

- **Who:** Geography's OS map extracts (colour inserts of their own, pages about 51-74 by 34-48 cm in the PDFs,
  Higher 2025's 57 MB; read by grid reference, so zoom matters); Media's N5 poster; Art and Design (10-14 colour
  artworks a paper, each captioned); Photography (a colour supplementary sheet; depth of field and noise must show);
  Design and Manufacture's photographs; Environmental Science's photographs.
- **Now:** a figure is a group of its drawing and the text on it, the text set as text: a map would become hundreds
  of text objects. A figure's drawing is an SVG, a PNG at 4 px a point where it would be over 2 MB
  (`pipeline/render/svg.ts`); photographs are drawn down to the site's density, 8/3 px a point
  (`pipeline/render/pictures.ts`). Supplementary sheets are vector pages (each page's own SVG, its pictures JPEGs at most 200 ppi,
  `pipeline/tools/sheets.ts`). Geography's OS maps are a paper's sheets: rendered whole once a paper as a JPEG of 250
  ppi (`MAP_PPI`), a 2,048 px view copy swapped for it when zoomed or full screen, and each map printed as a PDF at
  its printed size beside a built paper.
- **Colour is done:** a picture in a question is kept in colour, CMYK converted to RGB, a JPEG at `SITE_PX` (N5 Design
  and Manufacture's and Graphic Communication's in the bank), and a colour supplementary sheet is a vector page. The
  picture courses' papers (checked 2026-10-31: 300 ppi CMYK, no masks) need nothing new for it.
- **To look at:** whether `SITE_PX`'s 192 ppi at printed size shows Photography's depth of field and noise, on its
  first paper.

### 8. Notation: *notation*

- **Chemistry:** equations are text as printed (subscripts, the arrows in sqa-font; the editor's text tools offer
  ⇌ → ← ↔), structures and mechanisms drawings as printed; mhchem only where a paper sets an equation as a formula.
- **Mathematics:** the formula reader takes AH's matrices, vectors, sums, integrals and piles of working
  ([../converter/4_formulas.md](../converter/4_formulas.md)); what no rule reads is flagged for review. Higher and N5
  Mathematics start without `originals`: MathJax is the target, and the flag is for a course whose formulas fail.
- **Code:** a run printed in Courier New or Consolas is code (`{"font": "code"}`, sqa-code); an older series' code
  set in Times (`code_faces`) is drawn in sqa-serif; the editor's code toggle sets a selection as code. Engineering
  Science's PBASIC and Arduino C, with faults in bold, are untried.
- **Technical drawings and diagrams** (orthographic and exploded views, circuit, logic and pneumatic diagrams,
  flowcharts, argument diagrams): drawings as printed.
- **The sciences' own conversions,** to keep to them: a bare "v" in a scheme's label column read as velocity
  (`pipeline/index/labels.ts`), Times beside a sans body read as a formula's face (`pipeline/pdf/faces.ts`), the
  editor's typing aid making "." between digits the papers' "·" where the question prints its decimal points so
  (`site/js/edtext.js`).

### 9. Reference booklets and files: *sheets*

- **Who:** Chemistry's data booklet (N5 11 pages; Higher and AH share one of 21; editions 2007-08, 2014, June 2021
  and January 2026's reprint); Physics' data and relationships sheets; Mathematics' formulae list (page 2 of each
  paper); AH Statistics' Statistical Formulae and Tables (17 pages); Higher Applications of Mathematics' pre-released
  data booklet, a new one each year; Engineering Science's data booklets (N4/N5 7 pages, Higher 11, AH 21);
  Electronics' 4-page data sheet.
- **Now:** a course's `sheets`, each a PDF in `papers/` or pages of the newest current-layout paper, as vector pages (with a text layer)
  beside Practice and printed after a built paper's cover (`sheets()` in `pipeline/tools/export-site.ts`); a sheet's
  `edition` and `older` note beside a paper sat with an earlier edition.
- **To build:** sheets by series or year (a paper naming its edition); a paper's own materials (2) for what serves
  one paper.

### 10. Versions and changes: *versions*

- **From the 2027 exams:** Higher Biology, Human Biology, Chemistry and Physics become one paper in 2 h 30 (Section 1
  twenty multiple-choice questions; then Physics 110 marks, the others 80); N5 Biology and Chemistry 80 marks and N5
  Physics 110 in 2 h; the AH sciences shorter; Business Management and Economics (N5, Higher) 90 marks down to 70;
  Environmental Science and N5 Media shorter; Practical Cookery's paper 35 marks. Practical Electronics is renamed
  Electronics (2026-27).
- **Now:** `exam` follows the 2027 format where a course changes then (Higher Physics 20 + 110, Higher Chemistry 20 +
  80; `exam_format: 2027` in the six sciences' course.json, so the export checks no paper against it), and the builder's
  booklets follow the 2025 National 5 booklets, the model for the 2027 single sitting (`shared/booklet_reference/`,
  `BASE` in `site/js/profiles.js`). A question's `on_course` says whether it is on the current course.
- **Yearly content:** AH Economics' topics (each October), Higher Applications of Mathematics' data booklet. Content
  that dates: Health and Food Technology (dietary advice), Care (law), Modern Studies (current affairs). Options
  renamed or dropped: History's in 2024, AH History's Renaissance field after 2019, Higher Geography's "Trade, aid and
  geopolitics" in 2018-19.
- **Format eras:** most courses changed their papers' marks in 2018-19 and change again in 2027; the 2022-23 papers
  are "modified" (some topics not assessed); there were no exams in 2020 and 2021. Qualifications Scotland replaced
  the SQA on 1 February 2026; reformed National Courses come from 2031 (N4 and N5) and 2032 (Higher and AH).
- **To build:** a series for each format with its papers and sections (1); a paper's year-bound materials and sheets
  (9).

### 11. Labels: *labels*

- **Topics:** units and topics from the course specification, and for the social subjects their options (History's
  parts, RMPS's religions and issues).
- **Now:** six families have their kinds (`shared/classification/kinds/`), command words (`shared/vocabulary.json`
  `commands`) and profiles (`site/js/profiles.js`): sciences, mathematics, computing, technologies, geography,
  history. The command words are English verbs, short lead-ins and History's phrases ("Evaluate the usefulness of",
  "How fully"). Relationships are optional: a course without them is asked for none, and
  Browse and the editor's details leave them out. A taxonomy group's name takes letters, spaces, apostrophes, "&" and
  hyphens, no digits (`tools/taxonomy.py`). The reports' reader expects "Question paper 1 / 2", N5's "Section 1 / 2"
  and headings naming parts ("Question 2(a)(i)", `tools/reports.py`); prose reports are not read (N5 Computing
  Science's 2016-19). The model gets a question as text, a picture as "[picture]", a History question's context, its
  unit and the sources it names ([classification.md](classification.md#the-model-pass)).
- **To build:** the model given marking principles; the reports' reader per subject where their headings differ, or
  labels without the reports (as History, Decisions).

### 12. Many courses: *picker*

- The course picker lists the 69 courses the site takes, by level; a course without questions is greyed out, and
  the courses left out or without an exam are not listed. A course's `subject` and `level` must match the picker's
  names exactly.
- Gaelic-medium papers (Mathematics, Applications of Mathematics, Geography, History, Modern Studies; N5 RMPS from
  2027) translate the English ones: near-identical, so left out.

## Subject by subject

The papers as they stand for the 2027 exams, what the site leaves out of them, and the needs each course has. "In
the bank" marks the courses already in ([above](#the-courses-in-the-bank)).

### Left out whole

| Courses | Why |
|---|---|
| English (N5, Higher, AH) | RUAE and the Scottish text are answered from passages; the critical essay and AH Literary Study are essays; AH Textual Analysis is both |
| Latin (N5, Higher, AH) | Literary Appreciation is answered from passages of the prescribed texts; Translating translates a whole passage |
| French, German, Spanish, Italian, Chinese Languages (Cantonese, Mandarin Simplified, Mandarin Traditional), Urdu, Gaelic (Learners); ESOL; Gàidhlig | Listening papers, reading papers answered from texts, writing tasks and translations done only whole |
| Music (N5, Higher, AH), Music Technology (N5, Higher) | Their only paper is listening |
| Administration and IT (N5) | Tasks on a computer with given files (Higher's paper stays) |
| Politics (Higher) | Paper 1 is essays and Paper 2's 20-mark question an essay on its sources, leaving one 8-mark question |
| Media (Higher) | Every answer is an essay or marked as a whole by bands (N5 stays) |
| Drama (N5, Higher) | Higher is two essays; N5's Section 2 is one stimulus with all its questions, leaving 20 of 60 marks |
| Modern Studies (Higher, AH) | Essays, leaving a third or less. N5 stays |
| RMPS (Higher, AH) | Essays and 20-mark questions, leaving a third or less. N5 stays |
| Accounting (N5, Higher, AH) | Not taken (the maintainer, 2026-10-30): answers on templates and workbooks, schemes as spreadsheet grids |
| Dance (N5, Higher) | Not taken (the maintainer, 2026-10-30): answers about the candidate's own dancing and chosen works |

### Sciences and mathematics

| Course | Exam | Needs | Notes |
|---|---|---|---|
| Physics | N5: Section 1 twenty multiple choice (A-E) + Section 2 90 marks, 2 h. Higher: 20 + 110, 2 h 30. AH: 130 marks, 2 h 30 | *sheets*, *criteria* | In the bank |
| Chemistry | N5: 20 + 60, 2 h. Higher: 20 + 80, 2 h 30. AH: 25 + 75, 2 h 30. A-D | *notation*, *sheets* | In the bank |
| Biology | N5: 20 + 60. Higher: one paper, 20 + 80. AH: 20 + 65. A-D | *choice*, *criteria* | In the bank. Higher's and AH's extended responses either/or, marked by capped point lists. |
| Human Biology | Higher only, as Higher Biology | as Biology | In the bank |
| Environmental Science | N5: 90 marks, 2 h 15. Higher: Paper 1 (the case study) 20, 45 min + Paper 2 80, 2 h | *choice*, *colour*, *material* | No multiple choice. One either/or extended response. The case studies' 4-page source booklets: N5's for one question, Higher's for Paper 1's four or five |
| Mathematics | N5: Paper 1 (no calculator) 40 + Paper 2 50. Higher: 55 + 65. AH: 35 + 80 | *papers*, *criteria*, *notation*, *writing* | AH in the bank. Formulae list on page 2. A mark a bullet, generic and illustrative schemes. Higher and AH answer in a separate booklet |
| Applications of Mathematics | N5: Paper 1 (no calculator) 35 + Paper 2 55. Higher: one paper, 65. Left out: Higher's spreadsheet and R questions | *papers*, *sheets* | Higher: a pre-released data booklet each year |
| Statistics | AH only: Paper 1 30 + Paper 2 90 | *sheets* | Statistical Formulae and Tables (17 pages) at hand for most questions |
| Mathematics of Mechanics | AH only: 100 marks, 3 h | *notation* | Vectors, calculus |

### Business and computing

| Course | Exam | Needs | Notes |
|---|---|---|---|
| Business Management | N5: 70 marks, 1 h 30. Higher: 70, 2 h 15. AH: 80, 2 h 45. Left out: AH's case study and its questions | *material*, *writing*, *answers* | N5 and Higher: Section 1's case study with its exhibits, one question of many parts (from 2027 N5's 20 marks, Higher's 30), then a question for each area of study. AH: Section 2 |
| Administration and IT | Higher only: 50 marks, 1 h 30, on paper | *material* | Section 1 on messages and forms, then short prose questions |
| Economics | N5: 70 marks, 1 h 30. Higher: 70, 2 h. AH: 80, 2 h 30 | *material*, *answers*, *choice* | Diagrams drawn. N5 and Higher sources with their questions. AH Section 1 a line-numbered article its seven or eight questions share, Section 3 one of four; topics published each October |
| Computing Science | N5: 80 marks, 1 h 30. Higher: 80, 2 h. AH: 55, 2 h. Section 1, then Database or Web | *choice*, *notation*, *answers* | In the bank |

### Technologies

| Course | Exam | Needs | Notes |
|---|---|---|---|
| Design and Manufacture | N5: 80 marks, 1 h 45. Higher: 80, 2 h 15. AH: 80, 2 h 15 | *colour*, *writing*, *answers*, *criteria* | In the bank |
| Engineering Science | N5: 110 marks, 1 h 50. Higher: 110, 2 h 30. AH: 75, 2 h 30 | *sheets*, *notation*, *answers* | Data booklets; circuit, logic and pneumatic diagrams and flowcharts to complete; code in PBASIC beside Arduino C. AH's answer booklet has worksheets |
| Graphic Communication | N5: 80 marks, 2 h. Higher: 90, 2 h 30. AH: 90, 2 h 30 | *colour*, *material*, *answers* | In the bank |
| Electronics | N5 only: 60 marks, 1 h | *sheets*, *notation* | A 4-page data sheet; circuit calculations. No paper in 2022 and 2023 |
| Fashion and Textile Technology | N5: 30 marks, 1 h. Higher: 45, 1 h 30 | *colour*, *writing* | Pictures of garments in the paper |
| Health and Food Technology | N5: 60 marks, 1 h 50. Higher: 60, 2 h. AH: 50, 2 h 30 | *writing* | Dietary tables in the questions; answers follow current dietary advice and date |
| Practical Cookery | N5 only: 35 marks, 1 h | — | Three recipe-based questions with costing tables |
| Practical Woodworking, Metalworking, Cake Craft | N5 only: no exam from 2025-26 | — | Their few papers remain; not in the picker |

### Social subjects

Every paper here is answered in a separate answer booklet, except N5 Philosophy's.

| Course | Exam | Needs | Notes |
|---|---|---|---|
| History | N5: 80 marks, 2 h 20. Higher: Paper 2 (Scottish), 36, 1 h 30. AH: its source questions, 40 of 90 | *choice*, *material*, *criteria* | One part a section. Sources are text with where they are from |
| Geography | N5: 80 marks, 2 h 20. Higher: Paper 1 100 (scaled to 50), 1 h 50; Paper 2 60 (scaled to 30), 1 h 10. Left out: AH | *material*, *colour*, *answers* | The OS map extract serves many questions: shown beside them as a supplementary sheet is, and a PDF of its own beside a built paper. Choices of whole questions picked by filtering |
| Modern Studies | N5 only: 80 marks, 2 h 20 | *choice*, *material*, *criteria* | One part of two in each section; each section's 10-mark source question on three sources. Current affairs: answers date |
| Classical Studies | N5: 80 marks, 2 h. Higher: Paper 1's comparison question and Paper 2, 60 of 80. AH: its extract questions, 50 of 100 | *material*, *choice*, *criteria* | Translated ancient texts and pictures of sites and artefacts. Not on scotpapers.com |
| RMPS | N5 only: 80 marks, 2 h 20 | *choice*, *criteria* | One part a section (six religions, five moral issues) |
| Philosophy | N5: 80 marks, 2 h 20. Higher: Paper 2, 50, 1 h 45 | *answers*, *notation* | Multiple choice (A-E), ticks and matching the site could check. Argument diagrams |
| Sociology | N5: 70 marks, 2 h. Higher: 80, 2 h 40, less its 25-mark essay | *material* | A research scenario shared by parts at Higher |
| Psychology | N5: 70 marks, 2 h. Higher: 60, 2 h | *choice*, *writing* | Topic options; parts of 4, 6 and 10 marks |
| Care | N5: 40 marks, 1 h 10. Higher: 40, 1 h 30 | *material* | Short case studies; few candidates |
| Childcare and Development | Higher only: 40 marks, 1 h 30 | *material* | Short case studies, as Care's |

### Expressive arts and physical education

| Course | Exam | Needs | Notes |
|---|---|---|---|
| Media | N5 only: 48 marks, 1 h 40 | *colour*, *writing* | Questions on media the candidate studied, then one on a poster, cover or advert; 2026's film poster removed, its question left out |
| Art and Design | N5: 40 marks, 1 h 20. Higher: 60, 2 h | *colour*, *choice*, *writing* | Colour artworks in the paper (10-19 MB PDFs). Images removed, their questions left out: N5 2018's questions 9 and 12, Higher 2023's question 3 |
| Photography | Higher only: 30 marks, 1 h (10 multiple choice, then two photographs) | *colour*, *material*, *answers* | A colour supplementary sheet; some options are photographs. 2025's question 4 image removed, the question left out |
| Physical Education | Higher only: 50 marks, 2 h 30 | *material*, *writing* | Section 3's scenario with a graph or table. Left out: Section 2, the candidate's own development plan (2019 on) |

## Order of work

What each step opens up. Mathematics comes first; after it, the order the maintainer starts the sessions doing the work
(2026-10-30):

1. **The sciences and mathematics that are left,** the least that is new (Biology and Human Biology in the bank
   2026-10-28): N5 and Higher Mathematics and Applications of Mathematics (the mathematics family and answer booklets
   as AH's); AH Statistics (its tables); Mathematics of Mechanics; Environmental Science.
2. **Groundwork for the rest:** the papers and their sections as data (1); materials beyond History's sources and
   choice rules (2, 3); subject families for the other social subjects, business and the arts (11).
3. **The social subjects and business:** History and Geography in the bank (2026-10-29), their groundwork shared:
   sources in a panel, answer booklets, marking principles by type, choices read for the totals. Nearest: N5 Modern
   Studies (sources, one part of two in each section, principles by type) and N5 RMPS (one part in each section,
   principles by type); then Economics, Classical Studies, Sociology, Psychology, Business Management.
4. **Pictures and drawings:** Art and Design, Photography (tick boxes, resolution); Engineering Science and
   Electronics.

## Where the papers are

Suggestions: any source with clean copies will do.

- **sqa.org.uk** keeps five years, each paper's files apart and as published (question papers, marking instructions,
  inserts, OS maps): `https://sqa.org.uk/pastpapers/papers/papers/<year>/<N5|NH|NAH>_<Subject>_<Paper>_<year>.pdf`
  and `…/papers/instructions/<year>/mi_<…>.pdf`, listed by `findpastpaper.htm?subject=<Subject>&level=N5|NH|NAH`
  (`downloadallpastpapersinbulk.zip` with the same query fetches a course's). Each course page (`sqa/<id>.html`, linked
  from the A to Z of subjects, `sqa/45625.html`) holds the specification, the specimen papers, the latest three course
  reports, and the data booklets and formulae sheets; a few of its file names have spaces.
- **The Wayback Machine** has many of the SQA's older files (`https://web.archive.org/web/<timestamp>id_/<url>`; its CDX
  index lists them): clean originals for about 2008-2019, patchy for some subjects (most 2014-19 Economics and
  Accounting papers, most 2016-18 papers of the social subjects; their marking instructions survive better), and the
  older course reports. Captures of about 2019-2020 stop at 1 MiB, so a larger file needs a later capture. 2021's
  papers, never in the past-paper folders, are in `sqa/files_ccc/`, as are the older reports, under names that vary by
  year. `files_ccc/` also holds the digital question papers of about 2016-2019 ("DQP", "Spellcheckon", "Spellcheckoff"):
  the printed paper's own file with form fields added (red-bordered boxes over the answer space and the candidate's
  details); with the fields removed (PyMuPDF's `delete_widget`) the page is the print, ruled lines and all, so a DQP
  stands in for a paper whose printed file was not captured (kept so: the maintainer, 2026-10-30). A file may have been
  reissued after its first capture (N5 History's 2015 scheme, amended in 2017). When the archive is busy, a CDX prefix
  query over a whole year's folder fails (502-504) where one by level prefix (`…/instructions/2016/mi_N5_`) answers.
- **scotpapers.com**: the CfE papers of 32 subjects (N5 from 2014, Higher from 2015, AH from 2016; 2021's resource
  papers; Higher Mathematics back to 1995) with maps, inserts and data booklets, in public GitHub repositories
  (`qwkdev/papers-nat5`, `papers-higher`, `papers-ah`; 2.7, 2.6 and 1 GB), course reports in their `reports/`
  folders. Every page carries its footer stamp. Not there: Classical Studies, Psychology, Sociology, Media,
  Environmental Science, Health and Food Technology, Fashion and Textile Technology, Care, Childcare and Development,
  Practical Cookery, Practical Electronics, N5 Accounting, Higher Economics, AH Accounting, Economics and Engineering
  Science, AH Statistics and Mathematics of Mechanics; Higher Applications of Mathematics from 2022 only.
- **jabchem.org.uk**: Chemistry, Biology, Human Biology, Mathematics and Physics since 2000 (Intermediate 1 and 2,
  Standard Grade, old and Revised Higher, old AH; 2020's unused papers), with the SQA's marking instructions, listed
  in its `search-index.json` (repository `CallumSergeant/jabchem`, 1.3 GB). Before about 2007 the papers are mostly
  scans without text (and old Higher Mathematics' 2007 paper). Its merged files differ in page count from other
  copies of the same papers: compare before taking one.
- **One subject's older papers:** mrmackenzie.co.uk (Higher Physics 1992-1999), chemistry-teaching-resources.com
  (Higher Chemistry and CSYS 1973-1999), maths.scot (Higher Mathematics from 1995).
- **The National Records of Scotland's web archive** (`nrs.preservation.mirrorweb.com`) keeps captures of the SQA's
  site, behind a browser challenge a script cannot pass.
- No source has 2020 and 2021 both: 2020's papers were never sat (jabchem keeps them, their marking not
  standardised), 2021's were resources for centres (scotpapers keeps them, and the Wayback Machine's `files_ccc/`
  captures). Where both exist they can differ (N5 and Higher Mathematics' 2020 and 2021 papers are different papers).

## Permission

Qualifications Scotland's copyright guidance (sqa.org.uk/sqa/116107.html): no licence is needed for non-commercial
research and private study, for teaching in an educational establishment, or for limited commercial use under £1,000
gross revenue a year. Reproducing content digitally ("for example, on online platforms") needs a licence, its fee by
annual gross revenue: none under £1,000. Whoever thinks their use is excepted completes the self-certification form
(to permissions@qualifications.gov.scot), and every reproduction carries Qualifications Scotland's wording:

> This content is an original creation of Qualifications Scotland. Qualifications Scotland does not promote or
> endorse the use of any content associated with its reproduction. Copyright © Qualifications Scotland.

- A public website is digital reproduction, not teaching in an establishment: the site's way in is the
  self-certification, free while it earns under £1,000 a year, with the wording wherever its questions appear. The
  guidance also forbids content being "adapted" without consent: the editor's changed copies and the builder's
  rearranged papers are worth naming on the form.
- Third parties' material (sources, maps, photographs, artworks, posters) is not Qualifications Scotland's to license:
  past papers allow it only "on a non-commercial basis for the purposes of instruction in an educational establishment".
  The published papers already leave some out (N5 Media 2026, Higher Photography 2025, Art and Design N5 2018 and Higher
  2023, some of Business Management's case studies); those questions are not in the bank. Geography's OS maps say "For
  educational use only": reproducing them needs Ordnance Survey's permission, but they are published as the mirroring
  sites publish them (Decisions).
- The sites that mirror the papers (scotpapers.com, jabchem.org.uk, mrmackenzie.co.uk, maths.scot) publish them
  whole, third parties' material included, with no action against them that is known; the one thing taken down was
  scotpapers.com's Music audio (commercial recordings). The likely worst case is an owner asking for an item to come
  down.

How the site carries the wording and the credits, and takes something down:
[../site/overview.md](../site/overview.md#qualifications-scotlands-wording-and-credits) and
[Taking something down](../site/overview.md#taking-something-down).

## Decisions

- **What can only be practised whole is left out,** and so is a course left with a third of its exam or less. The
  rule's judgements above stand until the maintainer says otherwise. A passage or case study is judged by where its
  questions' marks come from, not by its length: kept where they are the course's knowledge applied to it (N5 and
  Higher Business Management's Section 1, AH Economics' Section 1, Environmental Science's case studies), left out
  where they are read from it (AH Business Management's case study; the maintainer, 2026-10-30).
- **Accounting and Dance are not taken** (the maintainer, 2026-10-30): Accounting's answers are statements on templates
  and its schemes spreadsheet grids; Dance's questions are about the candidate's own dancing.
- **A question that has lost its picture or text for copyright is not in the bank,** even where the paper links to the
  picture (the maintainer, 2026-10-30).
- **The sciences and mathematics first,** the least that is new; after them, the order the maintainer starts the
  sessions doing the work (2026-10-30).
- **How far back:** the older papers too, from 2007 where the PDFs have text (old and Revised Higher, old AH), and
  2020's unused and 2021's resource papers. An old series not yet in the bank is added where more than a few of its
  years are found whole, paper and scheme (the maintainer, 2026-10-30; read as four or more), but for old Higher
  Psychology, essays marked by grade bands but for one 20-mark section; the model labels each question on the course or
  off it. Intermediate 2 and Standard Grade stay out. A paper copied as pictures of pages (scotpapers' N5 History
  2014-18, Higher 2015) is replaced by the SQA's own text file, found on the Wayback Machine when the course is added
  ("that is important": the maintainer, 2026-10-28). The papers' PDFs are committed with the course.
- **The 2027 format is the target** for subjects whose exams change in 2027: built papers and Practice's full exam
  follow it (the 2025 National 5 booklets); subjects without a 2027 change keep their own exam's format. The new
  subjects so (the maintainer, 2026-10-30): N5 and Higher Business Management and Economics, N5 and Higher
  Environmental Science, N5 Media and N5 Practical Cookery (`exam_format: 2027`).
- **Chemistry's data booklet:** a question shows its paper's own edition, with a notice where that edition is an
  older one; a built paper prints the current one. Until the older editions are found, every paper takes the June
  2021 edition (January 2026's is a reprint) and Practice notes the earlier one beside papers up to 2020.
- **Notation:** chemical structures and diagrams as drawings from the papers; chemical equations as printed, text in
  the question's face, edited as text.
- **Labels:** routine only where a course sets unfamiliar problems, each course's labels decided in the
  [plan](../../#course-by-course) ([classification.md](classification.md#decisions));
  mathematics a family of its own; Geography and History each a family of their own (their kinds and command words
  differ; the booklet's profile code is shared: the maintainer, 2026-10-28; N5 Modern Studies could share History's, its
  source questions being like History's); a question's kind is the model's (one more field in its answer, not a rule
  from its opening words), its unit by rule where the paper prints the context it belongs to (History's part headings:
  the maintainer, 2026-10-28); the formulas filter for Chemistry's data booklet relationships and Mathematics' formulae
  list, none for Biology. No routine or challenging labels in History: every question is a set type answered the same
  way, its difficulty the candidate's knowledge of their topic (the maintainer, 2026-10-29: `unlabelled` in its
  `course.json`, the filters hidden).
- **Paid runs:** the classification only ([classification.md](classification.md#decisions)).
- **Review:** each course on the review page before it is published, not holding up the next course.
- **The course picker:** courses the site will take are shown greyed out; courses it leaves out, or without an exam,
  are hidden. Gaelic-medium papers are left out as near-identical translations.
- **Permission:** do as the mirroring sites do. The maintainer sends the self-certification when the site is published
  (Qualifications Scotland asks only for the form, not that a site wait for its reply: the maintainer, 2026-10-26);
  third parties' material stays as the papers publish it (Geography's OS maps too: the maintainer, 2026-10-28); the site
  prints Qualifications Scotland's wording wherever its questions appear, gives a contact address, and can hide a
  question or its picture quickly if an owner asks.
- **Sources** (History's, and any later subject's printed before or among its questions) are shown in a panel beside
  the questions that name them, as the paper's materials, not inside the question. A source is converted text, as a
  question's content is, not a picture of its box, so it themes, searches and edits (the maintainer, 2026-10-28).
  Supplementary sheets stay page images: Graphic Communication's are mostly picture. Numbered sources and sources
  that are figures (Modern Studies', Classical Studies' photographs, Business Management's exhibits) are sources as
  History's are (the maintainer, 2026-10-30). A material several questions share (AH Economics' article) is the
  paper's, each question saying whether it uses it or it only sets the scene: the panel opens with the first, a
  closed tab for the second (the maintainer, 2026-10-30).
- **Multiple choice is answered on the question:** printed options can be clicked where they are printed, in the
  existing subjects too, and unlettered tick boxes keep their boxes, no letters and no Show answer (the maintainer,
  2026-10-30; [What other subjects need](#6-answers-the-site-could-check-answers)).
- **Geography's OS maps:** on the site one large image, shown much as a supplementary sheet is (a better zoom would be
  good); beside a built paper a separate PDF at the map's printed size, never printed with the A4 documents (the
  maintainer, 2026-10-28).
- **Choices of whole questions** (Geography's "EITHER Question 1 OR Question 2" and "any TWO" of six global issues)
  are not modelled: a learner picks by filtering Browse and Practice by topic, as Computing Science's Database or
  Web is picked. A paper-builder option for optional questions may come later, low priority. A learner's chosen
  options are not remembered (the maintainer, 2026-10-28).
- **Answers that date** (Modern Studies, Care, Health and Food Technology): every year stays; the classification
  flags a question whose scheme a learner should no longer rely on, with a short note, and the site shows the note on
  that question (`dated`, `dated_note`: [classification.md](classification.md); the maintainer, 2026-10-31).
- **Physical Education's Section 2** ("Refer to a Personal Development Plan you have created", 8-10 of 50 marks, 2019
  on) is left out, as Dance's questions on the candidate's own dancing are, and the rest of the paper stands without it
  (the maintainer, 2026-11-02, reversing 2026-10-31). The 40-mark papers to 2018 have no such section: their Section 2
  is a scenario or magazine excerpt with its questions, and stays.
- **A material and its question** (Business Management, AH Economics, Administration and IT; Environmental Science's,
  asked alone after its batches, 2026-10-31):
  the model says what each question or part does with it, reading the material and the scheme's answer, not only the
  question's words: `uses` (its answer needs it), `helps` (it can be answered alone, but the material holds something
  that makes it easier) or `context` (it only sets the scene). A `helps` question has its material open beside it, as
  in the exam, where hiding it would make the question harder than it was; it is no reading part, so a topic drill
  keeps it (the maintainer, 2026-10-31: "there are questions that can be answered independently but the source
  contains useful info about that question that makes it easier").
- **Third parties' pictures** (Art and Design, Photography, Media): published with their credits as the sites mirroring
  the papers do, the takedown route open ([Permission](#permission); the maintainer, 2026-10-31).
- **Alternatives' labels** stay "(A)" and "(B)" (the maintainer, 2026-10-31).
- **Later:** answers typed on screen (not needed for the sciences and mathematics, whose answers stay on paper).
