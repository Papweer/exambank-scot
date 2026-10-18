# Other subjects

What the site must handle to take the other National 5, Higher and Advanced Higher courses, and what has to be built
for it. Only questions that can be practised one at a time come in ("What the site leaves out"). Researched
2026-10-17 from Qualifications Scotland's course pages, specifications, specimen and past papers, marking
instructions, course reports and the 2026 and 2027 timetables (all still on sqa.org.uk), and from the code as it
stands. Adding a course step by step: `docs/adding_a_course.md`.

## In short

- In 2025–26, 46 National 5, 49 Higher and 32 Advanced Higher courses have an exam (Chinese Languages counted as its
  three courses). Without one: N5 Physical Education, Practical Cake Craft, Practical Metalworking and Practical
  Woodworking (no exam from 2025–26), AH Art and Design (both), Drama, Music Technology and Physical Education.
- The site leaves out what can only be practised whole: listening papers, questions built on a passage, essays done
  only whole, whole-passage translations and papers done on a computer. 44 of the 127 courses go: English, Latin,
  every modern language, ESOL, Gàidhlig, Music, Music Technology and N5 Administration and IT. Whether the other
  subjects' essays go too is open (Decisions, 1).
- The site fits one kind of paper: numbered questions with lettered parts, each part marked point by point, multiple
  choice first, a sheet or two for the whole course. The sciences and mathematics need little beyond it.
- The other courses need some of: sources, maps and scenarios shown beside their question; choices (one part of
  several, either/or, topic options); extended answers, and essays if they stay, marked against criteria; colour
  pictures; notation the site cannot set (chemical structures, code, financial statements).
- What comes first, whatever the next subject (below, "Order of work"): a course's papers and sections as data, the
  question finder keeping what lies outside questions, the classification files' facts written by a tool, a subject
  family's own kinds, command words and booklets, and the licence to publish.

## What the site leaves out

The maintainer's rule (2026-10-18): what can only be practised whole, because it cannot be split into questions, is
not on the site. RUAE and the listening papers were its first examples; then the Scottish text ("based off a passage
similar to RUAE") and the critical essay ("a thing you can only do fully").

- **Left out**:
  - Every listening paper: one recording runs each.
  - Questions answered from a passage read before them (a page or more, or a stimulus the questions all build on):
    English's RUAE, Scottish text and AH Textual Analysis;
    the languages' reading papers; Latin's Literary Appreciation (passages of its prescribed texts); Business
    Management's case study and its questions (N5's and Higher's Section 1, AH's Case Study booklet); Environmental
    Science's case study (N5's Section 2, Higher's Paper 1); AH Economics' Section 1 (a line-numbered passage); AH
    Biology's question on its supplementary sheet; N5 Drama's Section 2 (one stimulus, then all its questions).
  - Essays done only whole: English's critical essay and AH Literary Study; the languages' writing tasks.
  - Whole-passage translations: Latin's Translating and the languages'.
  - Papers done on a computer: N5 Administration and IT (tasks on given files) and Higher Applications of Mathematics'
    spreadsheet and R questions (the rest of its paper stays).
- **Courses that go whole** (44 of 127; 83 stay): English (3); Latin (3); French, German, Spanish, Italian, the three
  Chinese Languages and Gaelic (Learners) at N5, Higher and AH, and Urdu at N5 and Higher (26); ESOL (2); Gàidhlig
  (3); Music (N5, Higher, AH, and AH Music: Portfolio); Music Technology (N5, Higher); N5 Administration and IT.
- **Kept, as the rule was judged** (say if any should go): a short source with its question, even when several are
  printed together (History's, Modern Studies', Politics', Classical Studies' sources and AH extracts, Economics'
  charts, tables and short articles, Higher Administration and IT's messages and forms); a scenario or data inside a
  question (Sociology, Care, PE); a map that many separate questions use (Geography's OS extract); a picture with its
  question (Media's N5 poster, Photography, Art and Design). N5 Business Management's case study, about a page, went
  with the longer ones.
- **What it takes off the list below**: audio; music notation; scripts beyond sqa-font's Latin, and accented typing;
  every passage beside its questions, with its line numbers and line references (Scottish texts, RUAE's two booklets,
  Latin's prescribed texts); English's set texts and genres; most of the answers the site could check (the listening
  and ESOL keys); reading's and translation's marking (pegged marks, sense units); the permission for the passages,
  poems and recordings.

## What the site has to handle

Each need with the courses that have it, what the site does now, and what to build. The tables under "Subject by
subject" name the needs by their words in italics.

### 1. Papers and sections — *papers*

- **Who**: every course. Mathematics has Paper 1 without a calculator and Paper 2 with one. Higher History has Paper
  1 (British, European and World) and Paper 2 (Scottish), Modern Studies, Politics and Philosophy two papers of
  different kinds. Computing Science has Section 1 and then a choice of Database or Web. From the 2027 exams the
  Higher sciences are one paper of two sections (Section 1 twenty multiple-choice questions), as the N5 sciences
  already are; AH Physics has no multiple choice.
- **Now**: a series has `parts` and `mcq`, and `parts: 2` means four things at once: Paper 1 is multiple choice,
  numbering restarts, the paper is in the current layout and there are two papers (`tools/common.py` `is_mcq`,
  `newest_paper`; `tools/check.py`). A course with two written papers is mistyped, and one without a two-part series
  fails. The question finder takes Paper 2 to start at a "Paper 2" page after 20 questions or at a restart after 12
  (`tools/questions.py`). `exam` holds `mcq` and `written` only (Practice's pace and its "A full exam"); the builder and
  the booklets are Section 1 multiple choice, then Section 2 written (`booklet.js`, `builder.js`); share codes take
  paper 1 or 2 and question numbers up to 63 (`app.js`).
- **To build**:
  - In `course.json`, each series lists its papers and each paper its sections: name, marks, minutes, calculator or
    not, multiple choice (how many, its letters), where numbering restarts, its choice rules (3), what of it the site
    leaves out, and the booklets it comes in (question paper, question and answer booklet, answer booklet, insert).
    Every tool reads these in place of `parts` and `mcq`.
  - The site goes by paper or section where a course's are different tasks (Practice and Browse choose one, the
    builder builds a paper of one kind, the timer takes the section's pace).
  - Share codes for a third paper or section (or the long `~id` form).

### 2. Sources beside their question — *material*

- **Who**:
  - History's sources: text with a line saying where it is from (N5: each boxed above its question; Higher Paper 2 and
    AH: four printed together before the questions, each question using one or two). Modern Studies': three to a
    question at N5 (a fact file, graphs or tables, named views; options in boxes), two to four at Higher, website and
    newspaper screenshots for reliability. Politics' Paper 2: up to seven sources (tables, charts, election data) for
    one question. Classical Studies': translated ancient texts, modern writers, pictures of sites and artefacts
    paired with texts; AH's extracts, one to a question.
  - Geography's OS map extract, a colour insert with its key used by many questions (N5 1:50 000, usually two maps;
    Higher and AH 1:25 000; AH also a tracing overlay and data items), and its photographs, graphs, synoptic charts
    and sketches keyed to the map.
  - Sociology's research scenario, Care's case studies, AH RMPS's quotations, PE's Section 3 scenario with its graph or
    table, Higher Administration and IT's messages and forms, Media's posters, Graphic Communication's and
    Photography's colour supplementary sheets.
  - How the papers print it: Politics' and N5 Modern Studies' sources on an "[OPEN OUT]" spread; Graphic
    Communication's questions say "shown opposite"; Geography's map and the supplementary sheets as inserts of their
    own; the rest before their question.
- **Now**: a question is everything from its number to the next number (`tools/questions.py`), so text before Question
  1 is lost and text between questions (a part's heading, the next sources, "Attempt EITHER") sticks to the question
  before it. A question holds only its own pieces and scheme; all that is shared is the course's sheets, page images
  opened beside Practice.
- **To build**:
  - Format: a paper's materials (source, map, insert), each pieces of objects as printed, with an id; a question or
    part names the materials it uses. No line numbers or line references are needed: the passages that had them are
    left out.
  - Converter: the question finder keeps what lies outside questions (sources printed before their questions, section
    headings and choice instructions, a paper's inserts) as materials and section data; several files a paper
    (`tools/common.py` reads one `<year>_paper.pdf`).
  - Site: a question's sources beside it where the screen is wide (Practice, a question's page, previews), on a phone
    switched between; the builder prints them as the exam does (before the question, on the facing page, or as an
    insert). A concept round decides the layouts.
  - Classification: the model is given the sources with the question (`tools/classify.py` gives the question alone).

### 3. Choices — *choice*

- **Who**:
  - Biology and Human Biology: Higher's two extended responses, each "Attempt either A or B"; AH's "Discuss" pair.
    Environmental Science: one either/or extended response.
  - Computing Science: Database or Web. AH Economics: Section 3, one of four. Higher Media: question 1 or 2.
  - RMPS: one part in each section (six world religions, five moral issues, four religious and philosophical
    questions), so an N5 candidate answers about 12 of 50 questions, numbered through all the parts. Psychology: one
    topic of two in each N5 section, one of six at Higher. Politics: each Paper 1 section's essay, (a) or (b). Art and
    Design: one or two image questions of five in each section. Higher Drama: two essays, of six and of two. The
    2022–23 "modified" papers added choices to several courses (Health and Food Technology, AH Design and
    Manufacture, Art and Design's "either section").
  - History: one part in each section (N5 three of 20 parts, Higher three of 19, AH one of ten fields), so the 2025 N5
    paper numbers 95 questions and a candidate answers about 15; Higher's essay one of three in the part. Modern
    Studies: one part of two in each N5 section, its 8-mark question (a) or (b); Higher one essay of three or two in
    each section; AH one section of three. Geography: N5 question 1 or 2 (landscapes), two global issues of six;
    Higher two of four. Classical Studies: Higher one essay of two, five questions of seven; AH one section of four.
  - Answers about the candidate's own choices, with no question to choose: Media's studied content, Dance's styles and
    works, PE's development plan, Philosophy's "other" moral theory.
- **Now**: none. Every question is to be attempted (the booklets print "Attempt ALL questions"), a question's parts'
  marks must add up to its own (`tools/check.py`), and choice instructions are dropped as page furniture
  (`tools/converter/furniture.py`).
- **To build**:
  - Choice rules in the papers' data: one of a group, either/or parts (a part with alternatives), any n of m.
  - A question's option (topic option, part, section) as a label.
  - The learner's options in a course (my History parts, my RMPS religion, Database or Web), kept in the browser,
    narrowing Browse, Practice and the builder.
  - The builder prints the rubric and totals a paper's marks by its rules; Practice's paper mode asks for one choice in
    each group.

### 4. Extended answers and essays — *writing*

- **Who**: extended answers marked point by point: History's 9-mark short essays (N5), Modern Studies' 8-mark
  answers, Business Management's and Economics' longer parts, Biology's extended responses, Health and Food
  Technology's 10-mark items, Art and Design's 8- and 10-mark answers. Essays done only whole, if they stay
  (Decisions, 1): Higher and AH History, Modern Studies, Politics, Philosophy, RMPS, Sociology, Classical Studies,
  Higher Media and Drama.
- **Now**: answers are written on paper and Practice shows the scheme to mark them by. The builder gives a part the
  space it had in the exam, which is none where answers go in a separate answer booklet (most social subjects, Higher
  and AH Mathematics, Higher and AH Design and Manufacture, Health and Food Technology). Those answer booklets are
  mostly not published.
- **To build**:
  - The builder: the answer booklet as a booklet of its own (lined pages, the question's number in the margin) where
    the exam has one, and no answer space in the question paper then.
  - Practice, if essays stay: the answer typed on screen (kept in the browser; the section's time), then marked
    against the criteria (5).

### 5. Marking by criteria — *criteria*

- **Who and how**:
  - Chemistry and Physics: open-ended questions marked as a whole, 3, 2, 1 or 0. Biology's extended responses: capped
    point lists.
  - Mathematics: a mark per bullet, each with a generic scheme and an illustrative scheme (two columns the site's
    fixed titles misname, `site/js/core/scheme.js`).
  - Accounting: a tick a line, generic marks for layout, follow-through. Economics: identify, explain and develop
    codes; a diagram's marks item by item.
  - History N5: capped point lists for each type of question (evaluating a source: 4 for where it is from, 2 for its
    content, 2 for what it leaves out at most). Dance: level descriptors with an example answer for each mark. AH
    Design and Manufacture's Section 1: best-fit bands. PE and Photography: "make N points" with example lists, to be
    read as examples, not the answer.
  - The essays, if they stay: History's by a grid (context 3, knowledge 6, analysis 6, evaluation 4, conclusion 3),
    Modern Studies' by knowledge (8 at most) and analysis and evaluation (12), Higher RMPS's by skill caps (knowledge
    10, analysis 5, evaluation 5), Sociology's by a fixed split, the AH essays, Philosophy's, Politics' and Higher
    Media's by band grids with indicative content, Drama's (Higher, AH) by one six-band grid for every question.
- **Now**: one row a marked part (response, max mark, guidance) with a whole-number max mark; the general marking
  principles are not reproduced; self-marking is a bar from 0 to the max.
- **To build**:
  - Format: a paper's (or course's) marking principles and grids as pieces of their own, named by the questions and
    parts they apply to (a part's marking: its grid and its own notes); a scheme's own column titles.
  - Converter: grids and principles found and kept (now the most they can be is part of the last question's scheme).
  - Site: the principles and grid beside the question while marking; marking by band (a band, then a mark in it) if
    the essays stay; the marking instructions printed with their principles and grids once.

### 6. Answers the site could check, and answers on paper — *answers*

- **Checkable**: multiple choice (A–D in Biology, Human Biology and Chemistry; A–E in Physics and Higher Philosophy;
  one of four in Photography, some options photographs); ticks, several at once (Philosophy, Graphic Communication's
  drawn options); matching (Philosophy, Geography); numbers within a tolerance (Engineering Science, Electronics, a
  cookery cost), where follow-through allows; Geography's distances and grid references.
- **On paper**: graphs on grids (sciences, mathematics), structural formulae and mechanisms (Chemistry), economic
  diagrams, break-even charts, statements on templates (Accounting; N5's separate workbook), trace tables, query
  designs, wireframes and UML diagrams (Computing Science), true-scale drawings (Applications of Mathematics),
  flowcharts, piping and hatching drawn on a figure (Engineering Science, Graphic Communication), sketches (Design and
  Manufacture), argument diagrams (Philosophy).
- **Now**: one letter is the only answer given on screen; everything else is self-marked.
- **To build**: the answers of more kinds the site can check (several ticks, matching, a number within a tolerance)
  serve a few courses and can wait; the rest stays on paper, the printed paper keeping its grid, template or blank
  and Practice showing the scheme's model answer (graph, diagram, statement) to mark by.

### 7. Pictures, maps and colour — *colour*

- **Who**: Geography's OS map extracts (a colour insert of its own, pages of about 51–74 by 34–48 cm in the PDFs,
  Higher 2025's 57 MB; read by grid reference, so zoom matters), Media's full-page posters, Art and Design (10–14
  colour artworks in the paper, each with a caption: title, date, maker, medium, size), Photography (a colour
  supplementary sheet; depth of field and noise must show), Graphic Communication (colour layouts and renders on
  supplementary sheets, some across two pages or turned; colour carries meaning), Design and Manufacture's product
  photographs, Environmental Science's photographs. History, Modern Studies and Classical Studies print in grey only.
- **Now**: a drawing becomes an SVG with its text taken out and re-set (every bit of text in a figure becomes a label),
  a dense one a PNG; the build turns any SVG over 150 KB into a JPEG at 144 dpi; the comparison is in grey. A map
  would become hundreds of re-set labels. Pictures removed from the published papers for copyright (Media's posters
  2024–26, Art and Design 2023, Photography 2025) leave a question without its subject.
- **To build**: a picture kept whole as printed (no text taken out), at a resolution to read (maps zoomable), in
  colour and compared in colour; the builder printing a colour insert; a question whose picture was removed kept out
  (or kept with the paper's link to it).

### 8. Notation — *notation*

- **Chemistry**: equations with state symbols, ⇌, charges and e⁻ (MathJax's mhchem is copied into the build but not
  loaded; the maths model has no ⇌; MathLive has no chemistry keys). Structural, skeletal and electron-dot formulae
  and curly-arrow mechanisms are drawings as printed, and candidates draw theirs on paper.
- **Mathematics**: AH matrices, vectors, sigma, Argand diagrams. The maths model reads fractions, roots, tall
  brackets, scripts and overlines (`tools/converter/maths.py`), no matrices, column vectors, stacked limits or vector
  arrows; the MathJax tuning was fitted on Higher Physics' MathType (`tools/fit_mathjax.py`).
- **Computing Science**: code in Courier New with "Line n" labels and tab indents; SQL, HTML, CSS, JavaScript, PHP
  (AH); SQA's reference language. sqa-font has no monospace face, and text in another font is drawn in sqa-font but
  measured by its printed advances (`tools/converter/layout.py`).
- **Accounting**: multi-column £ statements with staggered subtotals and double rules. Tables have no cell alignment,
  shading or double rules (`tools/converter/tables.py`, `site/js/core/piece.js`).
- **Technical drawings and diagrams**: Graphic Communication's orthographic, sectional and exploded views with British
  Standard dimensions and symbols; Engineering Science's circuit, logic and pneumatic diagrams and flowcharts (and code
  in PBASIC beside Arduino C, faults in bold); Philosophy's argument diagrams (numbered statements and arrows).
  Drawings as printed.
- **Physics' own conversions and typing aids**, to keep to the sciences: a bare "v" read as velocity
  (`tools/parts.py`), Λ and Σ lookalikes, decay arrows, nuclear notation, Times read as a maths face (italic Times
  words would become formulas, `tools/converter/faces.py`); the editor's decimal point turning "." into "·" by year
  (`site/js/edtext.js`).
- **To build**:
  - Chemistry: mhchem loaded and tuned, the maths model reading ⇌, state symbols and charges, chemistry keys in the
    formula editor; structures kept as drawings (or data, Decisions 6).
  - Mathematics: the maths model reading matrices, vectors and stacked limits; the MathJax tuning checked on the
    course's own formulas.
  - Code: a monospace face beside sqa-font, with its metrics in the layout model, and code kept with its indents and
    line labels.
  - Tables: cell alignment, shading and double rules (Accounting).
  - Physics' conversions and typing aids as the sciences' own, not every course's.

### 9. Reference booklets and files — *sheets*

- **Who**:
  - Chemistry's data booklet: N5 11 pages; Higher and AH share one of 21. Editions 2007–08, 2014, June 2021 (values
    changed) and January 2026 (a reprint): a paper takes its year's.
  - Physics: a data sheet in the paper and a relationships sheet with each year's (N5 4 pages, Higher 4, AH 8).
  - Mathematics: a formulae list on page 2 of each paper. AH Statistics: a Statistical Formulae and Tables booklet (17
    pages). AH Mathematics of Mechanics: a formulae list in the paper.
  - Higher Applications of Mathematics: a new pre-released data booklet each year (8 pages in 2026).
  - Engineering Science's data booklets (N4/N5 7 pages, Higher 11, AH 21; republished January 2026); Electronics'
    4-page data sheet; AH Accounting's variance formulae.
- **Now**: `sheets` are the course's, from the newest paper's pages or a file's pages with text, as page images opened
  beside Practice and printed after a cover (`tools/export_site.py`).
- **To build**: sheets by series or year (a paper names its edition); materials (2) for what serves one paper.

### 10. Versions and changes — *versions*

- **From the 2027 exams** (announced June 2026): Higher Biology, Human Biology, Chemistry and Physics become one paper
  in 2 h 30 (Section 1 twenty multiple-choice questions; then Physics 110 marks, the others 80); N5 Biology and
  Chemistry 80 marks and N5 Physics 110 in 2 h; the AH sciences shorter; Business Management and Economics (N5,
  Higher) 90 marks down to 70; Environmental Science and Media shorter; Higher Politics' Paper 2 15 minutes longer;
  Practical Cookery's paper 35 marks. Already in force: no exam in N5 Practical Cake Craft, Metalworking and
  Woodworking from 2025–26; Practical Electronics renamed Electronics (2026–27); Higher Drama's new paper (2026), N5
  Art and Design's (2025), Higher Psychology's (2024).
- **Higher Physics on the site**: `course.json`'s `exam` is the 2019–26 papers' (25 + 130 marks; Practice offers "A
  full exam: 25 + 130"), while the booklets copy the 2027 single sitting, whose paper is 20 + 110 in 2 h 30 (the same
  pace a mark).
- **Yearly content**: AH Economics' topics (each October), Higher Applications of Mathematics' data booklet. Content
  that dates: Modern Studies and Politics (current affairs, "recent examples"), Health and Food Technology (dietary
  advice), Care (law). Options renamed or dropped: History's in 2024 ("The trade in enslaved African people"), AH
  History's Renaissance field after 2019, Higher Geography's "Trade, aid and geopolitics" in 2018–19. Changes to N5
  and Higher History and Geography and N5 Modern Studies from 2027–28 were consulted on in June 2026, not yet
  published.
- **Format eras**: most courses changed their papers' marks in 2018–19 and changed again in 2027; the 2022–23 papers
  are "modified" (some topics not assessed; the mathematics papers shortened); there were no exams in 2020 and 2021.
- **Reform**: Qualifications Scotland replaced the SQA on 1 February 2026; reformed National Courses come from 2031
  (N4 and N5 level) and 2032 (Higher and AH level).
- **To build**: a series for each format (its papers and sections, 1); `on_course` for questions on retired options;
  a paper's year-bound materials and sheets (9).

### 11. Labels — *labels*

- **Topics**: what a course's questions are found by: units and topics from the course specification, and for the
  social subjects their options (History's parts, RMPS's religions and issues, Modern Studies' studies).
- **Kinds and command words**: only the sciences' exist (`shared/classification/kinds/sciences.md`, `COMMANDS` in
  `tools/export_site.py`, `profiles.js`). The command words are English verbs, sentences split at ASCII punctuation;
  other families need phrases ("Evaluate the usefulness of", "How fully"). The export passes only some of
  `course.json` to the site (`profile()`: series, share codes, options, units' short names, exam, sample), so every
  course gets the sciences' kinds, command words and booklets.
- **Relationships**: the sciences' sheets. Browse hides the filter when a course has none, but the editor's details
  always show the field, and the taxonomy's group pattern rejects names with an apostrophe, a digit or "&" (Chemistry's
  "Nature's Chemistry", `tools/taxonomy.py`).
- **Routine and challenging**: labels of marked parts, checked against course reports that name parts. The reports'
  reader expects "Section 2", "Question paper 1|2" and "Question N(a)(i)" (`tools/reports.py`).
- **The model** gets the question as text, pictures as "[picture]", and its marking described as "working that earns
  each mark" (`tools/classify.py`); skills are `SKILLS` topics named for Physics, and a course with none gives an
  empty list in the answer's schema (untried).
- **To build**: subject families (sciences, mathematics, social subjects, business, technologies, expressive arts),
  each with its kinds, command words (phrases), the site's names for them and its booklets, passed to the site; the
  taxonomy's grammar widened; relationships optional; the model given sources and grids; the reports' reader per
  subject.

### 12. Many courses — *picker*

- The course picker's list (`site/js/nav.js`, `CATALOGUE` and `NOT_OFFERED`) is wrong in places. It says these are
  not offered, though they are: N5 Economics, Philosophy, Psychology, Sociology and Care; AH Gaelic (Learners), Health
  and Food Technology and Music Technology (with no exam). It lists People and Society (National 4 and below only). It
  lacks ESOL (N5, Higher), Childcare and Development (Higher) and Electronics (N5 from 2026–27, replacing Practical
  Electronics). Chinese Languages is three courses (Cantonese, Mandarin Simplified, Mandarin Traditional), not
  Cantonese and Mandarin.
- The 44 courses the site leaves out and those without an exam have nothing to practise: the picker says so, or
  leaves them out (Decisions, 7). The three practical N5 courses' old papers (to 2025) could still be kept.
- Gaelic-medium papers (Mathematics, Applications of Mathematics, Geography, History, Modern Studies; N5 RMPS from
  2027) translate the English ones: near-identical, so left out (the site keeps no variants).
- The starred courses start as every course with questions (`app.js`): with dozens, a long list. A course's `subject`
  and `level` must match the picker's names exactly.

### 13. Permission — *rights*

- Qualifications Scotland's copyright guidance (sqa.org.uk/sqa/116107.html): reproducing its content digitally needs a
  licence, free while the revenue from it is under £1,000 a year (a self-certification form to
  permissions@qualifications.gov.scot), and every reproduction carries "This content is an original creation of
  Qualifications Scotland. Qualifications Scotland does not promote or endorse the use of any content associated with
  its reproduction. Copyright © Qualifications Scotland." The site's notice says "Questions from past papers ©
  Qualifications Scotland. Not an official Qualifications Scotland paper."
- Third parties' material (sources, maps, photographs, artworks, posters) is not Qualifications Scotland's to
  license: past papers allow it only "on a non-commercial basis for the purposes of instruction in an educational
  establishment", so a public site needs the owners' permission or leaves it out. The published papers already leave
  some out: Media's posters (2024–26), Photography (2025), Art and Design (Higher 2023), AH Modern Studies 2024's
  source. Geography's OS maps say "For educational use only": reproducing them needs Ordnance Survey's permission.
  Higher Physics has third parties' photographs too (`docs/site.md`, "Hosting").

### 14. Where the papers are — *sources*

- **sqa.org.uk** keeps five years (now 2022–26), each paper's files apart and as published: question papers, marking
  instructions, inserts, OS maps. Files are
  `https://sqa.org.uk/pastpapers/papers/papers/<year>/<N5|NH|NAH>_<Subject>_<Paper>_<year>.pdf` and
  `.../papers/instructions/<year>/mi_<...>.pdf`, listed by `findpastpaper.htm?subject=<Subject>&level=N5|NH|NAH`
  (`downloadallpastpapersinbulk.zip` with the same query fetches a course's). Course reports: the latest three on each
  course page, older ones on the Wayback Machine.
- **The Wayback Machine** has many of the SQA's older files (`https://web.archive.org/web/<timestamp>id_/<url>`; its
  CDX index lists them): clean originals for about 2008–2019, patchy for some subjects (most 2014–19 Economics and
  Accounting papers, most 2016–18 papers of the social subjects; their marking instructions survive better).
- **[scotpapers.com](https://scotpapers.com/)** (recommended by the maintainer): the CfE papers of 32 subjects (N5
  from 2014, Higher from 2015, AH from 2016; 2021's resource papers; Higher Mathematics back to 1995), with maps,
  inserts and data booklets. Its files are in public GitHub repositories (`qwkdev/papers-nat5`, `papers-higher`,
  `papers-ah`; 2.7, 2.6 and 1 GB). Every page carries its footer stamp ("Looking for more resources? Visit
  scotpapers.com …", 823–835 pt down an A4 page), which the converter must leave out. Not there: Classical Studies,
  Psychology, Sociology, Media, Environmental Science, Health and Food Technology, Fashion and Textile Technology,
  Care, AH Statistics and Mathematics of Mechanics.
- **[jabchem.org.uk](https://jabchem.org.uk/)**: Chemistry, Biology, Human Biology, Mathematics and Physics with their
  whole history since 2000 (Intermediate 1 and 2, Standard Grade, old and Revised Higher, old AH; Higher Chemistry back
  to 1973; 2020's unused papers), the SQA's marking instructions with them, listed in its `search-index.json`
  (repository `CallumSergeant/jabchem`, 1.3 GB). Before about 2007 the papers are mostly scans without text, which the
  converter skips.
- **One subject's older papers**: mrmackenzie.co.uk (Higher Physics 1992–1999), chemistry-teaching-resources.com
  (Higher Chemistry and CSYS 1973–1999), maths.scot (Higher Mathematics from 1995).
- No source has 2020 and 2021 both: 2020's papers were never sat (jabchem keeps them, their marking not standardised),
  2021's were resources for centres (scotpapers keeps them).

## Subject by subject

The papers as they stand for the 2027 exams (earlier formats in the notes), what the site leaves out of them, and
the needs above each course has. Coursework (assignments, projects, portfolios, performances) is not the site's
either.

### Left out whole

| Courses | Why |
|---|---|
| English (N5, Higher, AH) | RUAE and the Scottish text work through passages; the critical essay and AH Literary Study are essays done only whole; AH Textual Analysis is both |
| Latin (N5, Higher, AH) | Literary Appreciation works through passages of the prescribed texts; Translating translates a whole passage |
| French, German, Spanish, Italian, Chinese Languages (Cantonese, Mandarin Simplified, Mandarin Traditional), Urdu, Gaelic (Learners); ESOL; Gàidhlig | Listening papers, reading papers worked through texts, writing tasks and translations done only whole |
| Music (N5, Higher, AH), Music Technology (N5, Higher) | Their only paper is listening (and Music's recordings are unpublished) |
| Administration and IT (N5) | Tasks on a computer with given files (Higher's paper stays) |

### Sciences and mathematics

| Course | Exam | Needs | Notes |
|---|---|---|---|
| Physics | N5: one paper, Section 1 twenty multiple choice (A–E) + Section 2 90 marks, 2 h. Higher: one paper, 20 + 110, 2 h 30. AH: 130 marks, 2 h 30, no multiple choice | *papers*, *sheets* | N5 fits the site nearly as it is. A relationships sheet with each year's paper (AH 8 pages). Open-ended questions 3/2/1/0 (*criteria*) |
| Chemistry | N5: 20 + 60, 2 h. Higher: one paper, 20 + 80, 2 h 30. AH: 25 + 75, 2 h 30. Multiple choice A–D | *notation*, *sheets*, *criteria*, *answers* | The data booklet's edition by year. Two 3-mark open-ended questions. Structures and mechanisms drawn |
| Biology | N5: 20 + 60. Higher: one paper, 20 + 80. AH: 20 + 65. Multiple choice A–D | *choice*, *criteria* | Higher's and AH's extended responses either/or, marked by capped point lists. Left out: AH's question on its supplementary sheet |
| Human Biology | Higher only, as Higher Biology | as Biology | |
| Environmental Science | N5: 90 marks, 2 h 15. Higher: Paper 2, 80. Left out: the case study (N5's Section 2, Higher's Paper 1) | *choice*, *colour* | No multiple choice. One either/or extended response |
| Mathematics | N5: Paper 1 (no calculator) 40 + Paper 2 50. Higher: 55 + 65. AH: 35 + 80 | *papers*, *criteria*, *notation*, *writing* | No multiple choice. Formulae list on page 2. A mark a bullet, generic and illustrative schemes. Higher and AH answer in a separate booklet |
| Applications of Mathematics | N5: Paper 1 (no calculator) 35 + Paper 2 55. Higher: one paper, 65. Left out: Higher's spreadsheet and R questions | *papers*, *sheets* | Higher: a pre-released data booklet each year |
| Statistics | AH only: Paper 1 30 + Paper 2 90 | *sheets* | Statistical Formulae and Tables (17 pages) at hand for most questions |
| Mathematics of Mechanics | AH only: 100 marks, 3 h | *notation* | Vectors, calculus |

### Business and computing

| Course | Exam | Needs | Notes |
|---|---|---|---|
| Business Management | N5: 70 marks, 1 h 30. Higher: 70, 2 h 15 (both 90 until 2026). AH: 80, 2 h 45. Left out: the case study and its questions (N5 20 marks, Higher 30, AH's Section 1) | *writing*, *answers* | What stays is Section 2: a question for each area of study (N5 five of 10 marks, Higher five of 8, AH four with parts up to 10) |
| Accounting | N5: 130 marks, 2 h. Higher: 120, 2 h 30. AH: 140, 2 h 30 | *notation*, *answers*, *criteria* | Whole statements as answers, on templates (N5: a separate workbook); a tick a line, layout marks, follow-through. May be sat on a spreadsheet. Older papers use pre-2014 terms |
| Administration and IT | Higher only: 50 marks, 1 h 30, on paper (N5 left out) | *material* | Higher's Section 1 on messages and forms, then short prose questions |
| Economics | N5: 70 marks, 1 h 30. Higher: 70, 2 h (both 90 until 2026). AH: 80, 2 h 30. Left out: AH's Section 1 (a line-numbered passage) | *material*, *answers*, *choice* | Diagrams drawn (supply and demand, costs, circular flow). N5 and Higher sources (charts, tables, articles) with their questions. AH Section 3 one of four; topics published each October |
| Computing Science | N5: 80 marks, 1 h 30. Higher: 80, 2 h. AH: 55, 2 h. Section 1, then Database or Web | *choice*, *notation*, *answers* | Code in Courier with "Line n" labels; trace tables, SQL, wireframes, UML to complete. Numbering runs through both choices |

### Technologies

| Course | Exam | Needs | Notes |
|---|---|---|---|
| Design and Manufacture | N5: 80 marks, 1 h 45. Higher: 80, 2 h 15. AH: 80, 2 h 15 | *colour*, *writing*, *answers*, *criteria* | Colour photographs and drawings of products. N5 answers in the paper (sketch boxes); Higher and AH in an answer booklet that is not published. AH Section 1 on the learner's own research, marked by bands |
| Engineering Science | N5: 110 marks, 1 h 50. Higher: 110, 2 h 30. AH: 75, 2 h 30 | *sheets*, *notation*, *answers* | Data booklets (N4/N5 7 pages, Higher 11, AH 21). Circuit, logic and pneumatic diagrams and flowcharts to complete; code in PBASIC beside Arduino C, faults in bold. AH's answer booklet has worksheets |
| Graphic Communication | N5: 80 marks, 2 h. Higher: 90, 2 h 30. AH: 90, 2 h 30 | *colour*, *material*, *answers* | Colour supplementary sheets (layouts, renders; Higher and AH every year). Orthographic, sectional, isometric and exploded drawings; drawn options to tick; colour carries meaning |
| Electronics | N5 only: 60 marks, 1 h (Practical Electronics until 2025–26) | *sheets*, *notation* | A 4-page data sheet; circuit calculations. No paper in 2022 and 2023 |
| Fashion and Textile Technology | N5: 30 marks, 1 h. Higher: 45, 1 h 30 | *colour*, *writing* | Pictures of garments in the paper |
| Health and Food Technology | N5: 60 marks, 1 h 50. Higher: 60, 2 h. AH: 50, 2 h 30 | *writing* | Dietary tables in the questions; answers follow current dietary advice and date |
| Practical Cookery | N5 only: 35 marks, 1 h (30 until 2026) | — | Three recipe-based questions with costing tables |
| Practical Woodworking, Metalworking, Cake Craft | N5 only: no exam from 2025–26 | — | Their few papers (2018, 2019, 2024, 2025; Cake Craft also 2022–23) remain |

### Social subjects

Every paper here is answered in a separate answer booklet, except N5 Philosophy's. "Essays" are those done only
whole (Decisions, 1).

| Course | Exam | Needs | Notes |
|---|---|---|---|
| History | N5: 80 marks, 2 h 20. Higher: Paper 1 (British, European and World) 44, 1 h 30; Paper 2 (Scottish) 36, 1 h 30. AH: 90, 3 h | *choice*, *material*, *criteria* | One part a section: an N5 candidate answers about 15 of 95 questions. Sources are text with where they are from (N5 boxed above each question; Higher Paper 2 and AH four printed together). Essays: Higher Paper 1 (22 marks each), AH's two of five |
| Geography | N5: 80 marks, 2 h 20. Higher: Paper 1 100 (scaled to 50), 1 h 50; Paper 2 60 (scaled to 30), 1 h 10. AH: 50, 2 h 30 | *material*, *colour*, *choice*, *answers* | The OS map extract, a colour insert with its key, serves many questions (zoom, grid references); Ordnance Survey's permission. A landscape pair and global issues to choose. AH: a tracing overlay and data items |
| Modern Studies | N5: 80 marks, 2 h 20. Higher: Paper 1 52, 1 h 45; Paper 2 28, 1 h 15. AH: 90, 3 h | *choice*, *material*, *criteria* | One part of two in each section. Source questions (options, support and oppose, conclusions, reliability) on several sources across an "[OPEN OUT]" spread; self-contained, the best fit for practice. Current affairs: answers date. Essays: Higher Paper 1, AH's 30-mark essays |
| Classical Studies | N5: 80 marks, 2 h. Higher: Paper 1 30, 1 h 10; Paper 2 50, 1 h 50. AH: 100, 3 h | *material*, *choice*, *criteria* | Translated ancient texts and pictures of sites and artefacts; AH's extracts, one to a question. Essays: Higher Paper 1's 20-mark essay, AH's 25-mark essays. Not on scotpapers.com |
| RMPS | N5: 80 marks, 2 h 20. Higher: Paper 1 60, 2 h 15; Paper 2 20, 45 min. AH: 90, 3 h | *choice*, *criteria* | One part a section (six religions, five moral issues, four religious and philosophical questions): an N5 candidate answers about 12 of 50 questions. Essays: Higher's 20-mark questions (Paper 1's Evaluate, Paper 2), AH's 30-mark essays |
| Philosophy | N5: 80 marks, 2 h 20 (a question and answer booklet). Higher: Paper 1 60, 2 h 15; Paper 2 50, 1 h 45 | *criteria*, *answers*, *notation* | Multiple choice (A–E), ticks and matching the site could check. Argument diagrams in questions and answers. Essays: Higher Paper 1 (30 marks each, Descartes or Hume as the examiners set) |
| Politics | Higher only: Paper 1 52 marks, 1 h 45; Paper 2 28, 1 h 30 | *material*, *choice*, *criteria* | Paper 2: two questions on up to seven sources (tables, charts, election data) on a fold-out page. Dates quickly. Essays: Paper 1 |
| Sociology | N5: 70 marks, 2 h. Higher: 80, 2 h 40 | *criteria*, *material* | A research scenario shared by parts at Higher. Essays: Higher's one 25-mark essay |
| Psychology | N5: 70 marks, 2 h. Higher: 60, 2 h | *choice*, *writing* | Topic options (N5 one of two in each section; Higher one of six); parts of 4, 6 and 10 marks |
| Care | N5: 40 marks, 1 h 10. Higher: 40, 1 h 30 | *material* | Short case studies. Few candidates (N5 29, Higher 106 in 2026) |

### Expressive arts and physical education

| Course | Exam | Needs | Notes |
|---|---|---|---|
| Media | N5: 48 marks, 1 h 40 (60 until 2026). Higher: Paper 1 30, Paper 2 20 | *colour*, *writing*, *choice* | N5: questions on media the candidate studied, then one on a film poster. Essays: all of Higher (band-marked answers on studied media and a pair of posters, Paper 2's essay). Posters removed from some 2024–26 papers |
| Art and Design | N5: 40 marks, 1 h 20. Higher: 60, 2 h | *colour*, *choice*, *writing* | Colour artworks in the paper (10–19 MB PDFs). Questions 1 and 7 on works the candidate studied. Higher 2023's question 3 image removed |
| Photography | Higher only: 30 marks, 1 h (10 multiple choice, then two photographs) | *colour*, *material*, *answers* | A colour supplementary sheet with the two photographs; some options are photographs. 2025's question 4 image removed |
| Drama | N5: 60 marks, 1 h 30. Higher: 40, 2 h. Left out: N5's Section 2 (one stimulus, then all its questions) | *criteria* | N5 Section 1 (20 marks) on the candidate's own performance and another's. Essays: all of Higher (two of six and two, on 15 prescribed plays and a production seen) |
| Dance | N5: 30 marks, 1 h. Higher: 40, 2 h | *writing* | Answers about the candidate's own dancing and chosen works |
| Physical Education | Higher only: 50 marks, 2 h 30 | *material*, *writing* | Section 3's scenario with a graph or table. Answers about the learner's own development plan |

## Order of work

Judged by what each step opens up (a recommendation; the next subject is the maintainer's choice):

1. **Groundwork, whatever comes next**:
   - the papers and sections in `course.json`, read by every tool and page in place of `parts` and `mcq` (1);
   - the question finder keeping what lies outside questions: sources, section headings, choice instructions (2, 3);
   - the classification files' facts written by a tool (`docs/adding_a_course.md`, step 4);
   - subject families: their kinds, command words, the site's names and booklets, passed to the site; relationships
     optional (11);
   - the course picker's list put right (12), and Higher Physics' exam facts for 2027 (10).
2. **The sciences and mathematics**, the least that is new: N5 Physics nearly as it is, AH Physics; Chemistry (mhchem
   and its keys, the data booklet by edition, structures as drawings); Biology and Human Biology (either/or parts, the
   first choices); Mathematics and Applications of Mathematics (two papers without multiple choice, bullet schemes in
   their own columns, answer booklets, AH notation); AH Statistics (its tables); Environmental Science.
3. **The social subjects and business**: sources beside their questions, the learner's options, answer booklets,
   criteria marking (and the essays, if they stay); History, Modern Studies, Geography and RMPS have the most
   candidates.
4. **Pictures and drawings**: Geography's maps, Art and Design, Photography, Graphic Communication, Design and
   Manufacture (colour, resolution, permission); Computing Science's code and Accounting's statements.

Each new page or panel (sources beside a question, choosing one's options, marking against criteria) goes through a
round of concepts first (`docs/website_design.md`).

## Decisions to make

1. **The other subjects' essays.** By the same test as the critical essay ("a thing you can only do fully"), these
   are done only whole: one question answered as a single essay and marked as a whole against a grid. Higher History's
   Paper 1 and AH's essays; Higher Modern Studies' Paper 1 and AH's essays; Higher Politics' Paper 1; Higher
   Philosophy's Paper 1; Higher RMPS's 20-mark questions and AH's essays; Higher Sociology's essay; Higher Classical
   Studies' essay and AH's essays; all of Higher Media and Higher Drama. Leaving them out takes Higher Media and Higher
   Drama off the site (46 courses out, 81 in), leaves the other courses their source and short-answer papers, and
   takes band marking and on-screen essays off the list (4, 5). Unlike the critical essay, which has no marking of its
   own, these have each question's indicative content: the one reason to keep them. Recommended: leave them out, as
   the critical essay is.
2. **The next subject.** The sciences and mathematics need least; the social subjects come next.
3. **Permission.** Whether to send Qualifications Scotland's self-certification for the free licence (and print its
   wording), and what to do with third parties' material (sources, maps, photographs, artworks): ask the owners, leave
   it out, or keep the site off the public web. It decides Geography, Art and Design, Photography and Media most.
4. **Older papers**: whether new subjects take the pre-2014 papers (Standard Grade, Intermediate, old Higher: other
   courses in other formats, mostly scans before 2007), as Higher Physics took the old and Revised Higher.
5. **Answers on screen**: extended answers typed on the site (kept in the browser), or on paper only.
6. **Notation**: chemical structures and diagrams as drawings from the papers, or as data drawn by a typesetter (the
   way maths is LaTeX drawn by MathJax).
7. **Courses with nothing on the site** (left out, or no exam): listed in the course picker as such, or not listed.
8. **The rule's judgement calls** ("What the site leaves out"): short sources with their one question, scenarios,
   Geography's map and the pictures are kept. Say if any should change.
