# Other subjects

What the site must handle to take every National 5, Higher and Advanced Higher course with an exam, and what has to be
built for it. Researched 2026-10-17 from Qualifications Scotland's course pages, specifications, specimen and past
papers, marking instructions, course reports and the 2026 and 2027 timetables (all still on sqa.org.uk), and from the
code as it stands. Adding a course step by step: `docs/adding_a_course.md`.

## In short

- In 2025–26, 46 National 5, 49 Higher and 32 Advanced Higher courses have an exam (Chinese Languages counted as its
  three courses). Without one: N5 Physical Education, Practical Cake Craft, Practical Metalworking and Practical
  Woodworking (no exam from 2025–26), AH Art and Design (both), Drama, Music Technology and Physical Education.
- The site fits one kind of paper: numbered questions with lettered parts, each part marked point by point, multiple
  choice first, a sheet or two for the whole course. The sciences and mathematics need little beyond it.
- Most other courses need some of: material several questions share, shown beside them (a passage, sources, a case
  study, a map, a recording); choices (one text of twelve, one essay of ten, topic options); long answers (essays,
  writing tasks) marked against band descriptors; audio; colour pictures; notation the site cannot set (chemical
  structures, code, music) and scripts it cannot set (Chinese, Urdu).
- What comes first, whatever the next subject (below, "Order of work"): a course's papers and sections as data, the
  question finder keeping what lies outside questions, the classification files' facts written by a tool, a subject
  family's own kinds, command words and booklets, and the licence to publish.

## What the site has to handle

Each need with the courses that have it, what the site does now, and what to build. The tables under "Subject by
subject" name the needs by their words in italics.

### 1. Papers and sections — *papers*

- **Who**: every course. English has two papers that are different tasks: Reading for Understanding, Analysis and
  Evaluation (RUAE) and Critical Reading (Section 1 Scottish text, Section 2 critical essay). Mathematics has Paper 1
  without a calculator and Paper 2 with one. The languages have Reading, Writing and Listening. Computing Science has
  Section 1 and then a choice of Database or Web. From the 2027 exams the Higher sciences are one paper of two sections
  (Section 1 twenty multiple-choice questions), as the N5 sciences already are; AH Physics has no multiple choice.
- **Now**: a series has `parts` and `mcq`, and `parts: 2` means four things at once: Paper 1 is multiple choice,
  numbering restarts, the paper is in the current layout and there are two papers (`tools/common.py` `is_mcq`,
  `newest_paper`; `tools/check.py`). A course with two written papers is mistyped, and one without a two-part series
  fails. The question finder takes Paper 2 to start at a "Paper 2" page after 20 questions or at a restart after 12
  (`tools/questions.py`). `exam` holds `mcq` and `written` only (Practice's pace and its "A full exam"); the builder and
  the booklets are Section 1 multiple choice, then Section 2 written (`booklet.js`, `builder.js`); share codes take
  paper 1 or 2 and question numbers up to 63 (`app.js`).
- **To build**:
  - In `course.json`, each series lists its papers and each paper its sections: name, marks, minutes, calculator or
    not, multiple choice (how many, its letters), where numbering restarts, its choice rules (3) and the booklets it
    comes in (question paper, question and answer booklet, answer booklet, text booklet, insert). Every tool reads
    these in place of `parts` and `mcq`.
  - The site goes by paper or section where a course's are different tasks: Practice and Browse choose one (English:
    RUAE, Scottish text, critical essay; the languages: Reading, Listening, Writing), the builder builds a paper of one
    kind, the timer takes the section's pace.
  - Share codes for a third paper or section (or the long `~id` form).

### 2. Shared material — *material*

- **Who**:
  - English: the RUAE passage (N5: one of about 900–1,150 words in 55–74 printed lines; Higher: two, their line numbers
    each starting at 1, Passage 2 read only for the last question); each Scottish text's extract or whole poem
    (line-numbered, with three or four questions and a final one); AH Textual Analysis (texts up to 200 lines).
  - The reading texts of ESOL, Gàidhlig and the languages (N5: three texts, each with its questions on a two-page
    spread, no line numbers; Higher and AH: one article, every fifth line numbered, its section to translate
    underlined) and their recordings (7). Latin's Literary Appreciation cites a prescribed-text booklet published
    apart from the paper (N5 16 pages, Higher 34, AH 48) by page and line; each Translating passage prints its word
    list.
  - History's sources: text with a line saying where it is from (N5: each boxed above its question; Higher Paper 2 and
    AH: four printed together before the questions, one question using two). Modern Studies': three to a question at
    N5 (a fact file, graphs or tables, named views; options in boxes), two to four at Higher, website and newspaper
    screenshots for reliability. Classical Studies': translated ancient texts, modern writers, pictures of sites and
    artefacts paired with texts.
  - Geography's OS map extract, a colour insert with its key used by many questions (N5 1:50 000, usually two maps;
    Higher and AH 1:25 000; AH also a tracing overlay and data items), and its photographs, graphs, synoptic charts
    and sketches keyed to the map; Environmental Science's source booklet (OS maps, photographs, tables).
  - Business Management's case study (N5 about a page; Higher four or five pages carrying all of Section 1's 30 marks;
    AH a Case Study booklet of 8–12 pages); Economics' sources (AH: a line-numbered passage); AH Biology's supplementary
    sheet for its first question; Media's posters; Higher Applications of Mathematics' pre-released data booklet.
  - Politics' Paper 2 (up to seven sources: tables, charts, election data), Sociology's research scenario, Care's case
    studies, AH RMPS's quotations, N5 Drama's three stimuli (one chosen, then all its questions), PE's Section 3
    scenario with its graph or table, Graphic Communication's and Photography's colour supplementary sheets.
  - How the papers print it: N5 RUAE has the passage on pages 2 and 3 and the questions on a fold-out page beside it
    ("[OPEN OUT FOR QUESTIONS]"); Politics' sources sit on an "[OPEN OUT]" spread; Graphic Communication's questions
    say "shown opposite"; Higher RUAE is a Text booklet and a Questions paper, two PDFs; others are a booklet or an
    insert of their own.
- **Now**: a question is everything from its number to the next number (`tools/questions.py`), so text before Question
  1 is lost and text between questions (a part's heading, the next sources, "Attempt EITHER") sticks to the question
  before it. A question holds only its own pieces and scheme; all that is shared is the course's sheets, page images
  opened beside Practice.
- **To build**:
  - Format: a paper's materials (passage, extract, poem, source, case study, map, insert, recording), each pieces of
    objects as printed, with an id; a question or part names the materials it uses and the lines it points at.
  - Line numbers as data. Printed lines are kept already (lines are data), so each line can carry its printed number
    (a poem counts its verse lines, not its stanza gaps) and a question's "Look at lines 10–21" or "lines 32–35 (‘My
    cats . . . my books.’)" resolves to its lines. The converter keeps a line with a margin number in its paragraph (it
    ends the paragraph now, `tools/converter/sections.py`).
  - Converter: the question finder keeps what lies outside questions (material before Question 1 or between
    questions, section headings and choice instructions, a paper's other files) as materials and section data;
    several files a paper (`tools/common.py` reads one `<year>_paper.pdf`).
  - Site: the material beside its questions where the screen is wide (Practice, a question's page, previews), the lines
    a question cites highlighted and scrolled to; on a phone the two switched between. A material's questions are
    practised and added to a paper together, and the builder prints the material as the exam does (before its
    questions, on the facing page, or as a booklet or insert of its own). A concept round decides the layouts.
  - Classification: the model is given the material with the question (`tools/classify.py` gives the question alone).

### 3. Choices — *choice*

- **Who**:
  - English: Scottish text, one of 12 (N5) or 14 (Higher) texts; critical essay, one of 10 (N5) or 18 (Higher)
    questions in a genre other than the Scottish text's ("If you choose this text you may not attempt a question on
    Drama in Section 2"); AH Literary Study one of 28, Textual Analysis one of 4.
  - Biology and Human Biology: Higher's two extended responses, each "Attempt either A or B"; AH's "Discuss" pair.
    Environmental Science: one either/or extended response.
  - Computing Science: Database or Web. AH Economics: Section 3, one of four. Higher Media: question 1 or 2. ESOL
    Writing: Task 1 (work) or Task 2 (study). Gàidhlig Literature: one essay of five (N5) or eight. The languages:
    Higher's directed writing one scenario of two, AH's essay one statement of four. Latin: two authors of five (N5,
    Higher), one of two genres (AH).
  - RMPS: one part in each section (six world religions, five moral issues, four religious and philosophical
    questions), so an N5 candidate answers about 12 of 50 questions, numbered through all the parts. Psychology: one
    topic of two in each N5 section, one of six at Higher. Politics: each Paper 1 section's essay, (a) or (b). Art and
    Design: one or two image questions of five in each section. Drama: N5 one stimulus of three, Higher two essays of
    six and two. The 2022–23 "modified" papers added choices to several courses (Health and Food Technology, AH Design
    and Manufacture, Art and Design's "either section").
  - History: one part in each section (N5 three of 20 parts, Higher three of 19, AH one of ten fields), so the 2025 N5
    paper numbers 95 questions and a candidate answers about 15; Higher's essay one of three in the part. Modern
    Studies: one part of two in each N5 section, its 8-mark question (a) or (b); Higher one essay of three or two in
    each section; AH one section of three. Geography: N5 question 1 or 2 (landscapes), two global issues of six;
    Higher two of four. Classical Studies: Higher one essay of two, five questions of seven; AH one section of four.
  - Answers about the candidate's own choices, with no question to choose: the texts of an English essay, Media's
    studied content, Dance's styles and works, PE's development plan, Philosophy's "other" moral theory.
- **Now**: none. Every question is to be attempted (the booklets print "Attempt ALL questions"), a question's parts'
  marks must add up to its own (`tools/check.py`), and choice instructions are dropped as page furniture
  (`tools/converter/furniture.py`).
- **To build**:
  - Choice rules in the papers' data: one of a group, either/or parts (a part with alternatives), not the genre chosen
    before, any n of m.
  - A question's option (set text, genre, topic option, section) as a label.
  - The learner's options in a course (my Scottish text, my History topics, Database or Web), kept in the browser,
    narrowing Browse, Practice and the builder.
  - The builder prints the rubric and totals a paper's marks by its rules; Practice's paper mode asks for one choice in
    each group.

### 4. Long answers — *writing*

- **Who**: English critical essays (20 marks), the Scottish text's final question (N5 8; Higher 10, 8 from 2027) and
  Higher RUAE's comparison (5); Media's 10- and 20-mark answers; the social subjects' essays and extended responses;
  Business Management and Economics; Biology's extended responses; the writing tasks of ESOL, Gàidhlig and the
  languages (N5's job application e-mail of 120–150 words on six bullet points, Higher's directed writing of 150–180,
  AH's essay of 250–300; Chinese counted in characters); translations into English (the languages' Higher and AH,
  Latin) and into Gaelic (AH Gàidhlig).
- **Now**: answers are written on paper and Practice shows the scheme to mark them by. The builder gives a part the
  space it had in the exam, which is none where answers go in a separate answer booklet (every English paper, most
  social subjects, Higher and AH Mathematics, Higher and AH Design and Manufacture, Health and Food Technology).
  Those answer booklets are mostly not published.
- **To build**:
  - Practice: the answer typed on screen (kept in the browser; a word count where the task sets one; the section's
    time), then marked against the criteria (5). On paper as now for the rest.
  - The builder: the answer booklet as a booklet of its own (lined pages, the question's number in the margin) where
    the exam has one, and no answer space in the question paper then.

### 5. Marking by criteria — *criteria*

- **Who and how**:
  - English: a critical essay has no instructions of its own, only the grid: first a minimum standard (below it, 9 at
    most), then bands (N5 20–18, 17–14, 13–10, 9–5, 4–0; Higher 20–19, 18–16, 15–13, 12–10, 9–6, 5–0). RUAE's
    instructions are a rule for each type of question (analysis: 2 marks for a detailed comment with its reference, 1
    for a basic one, none for a quotation alone) with the possible answers; Higher's question 9 a 5-to-1 scale; the
    Scottish text's final question split 2 + 2 + 4. AH English is generic grids only.
  - Chemistry and Physics: open-ended questions marked as a whole, 3, 2, 1 or 0. Biology's extended responses: capped
    point lists.
  - Mathematics: a mark per bullet, each with a generic scheme and an illustrative scheme (two columns the site's
    fixed titles misname, `site/js/core/scheme.js`).
  - Media, Gàidhlig's literature and ESOL's writing: band grids. The languages' writing: pegged marks (20, 16, 12, 8,
    4, 0, with caps for missing bullet points; AH 40/36 down to 0); their "overall purpose" question pegged too; a
    translation by sense units, 2, 1 or 0 each against a model (Latin in blocks the same way; Gàidhlig's adds 3 for
    register). Accounting: a tick a line, generic marks for layout, follow-through. Economics: identify, explain
    and develop codes; a diagram's marks item by item.
  - The social subjects: History N5 by capped point lists for each type of question (evaluating a source: 4 for where
    it is from, 2 for its content, 2 for what it leaves out at most), Higher's essays by a grid (context 3, knowledge
    6, analysis 6, evaluation 4, conclusion 3); Modern Studies' essays by knowledge (8 at most) and analysis and
    evaluation (12); Higher RMPS by skill caps (a 20-mark answer: knowledge 10, analysis 5, evaluation 5); the AH
    essays, Higher Philosophy's and Politics' by band grids with indicative content; Sociology's essay by a fixed
    split.
  - Drama (Higher from 2026, AH): one six-band grid for every question. Dance: level descriptors with an example
    answer for each mark. AH Design and Manufacture's Section 1: best-fit bands. PE and Photography: "make N points"
    with example lists, to be read as examples, not the answer.
- **Now**: one row a marked part (response, max mark, guidance) with a whole-number max mark; the general marking
  principles are not reproduced; self-marking is a bar from 0 to the max.
- **To build**:
  - Format: a paper's (or course's) marking principles and grids as pieces of their own, named by the questions and
    parts they apply to (a part's marking: its grid and its own notes); a scheme's own column titles.
  - Converter: grids and principles found and kept (now the most they can be is part of the last question's scheme).
  - Site: the grid beside the question while marking; marking by band (a band, then a mark in it; the minimum standard
    first for an English essay); the marking instructions printed with their principles and grids once.

### 6. Answers the site could check, and answers on paper — *answers*

- **Checkable**: multiple choice (A–D in Biology, Human Biology and Chemistry; A–E in Physics and Higher Philosophy;
  one of four in Photography, some options photographs; one of three or true or false in the languages' N5
  listening, where ticking every box scores 0); ticks, several at once ("choose two", ESOL; Music's "tick
  three", where an extra tick costs a mark or scores 0; Graphic Communication's drawn options); a few words in a gap
  with the forms accepted ("NO MORE THAN THREE WORDS", ESOL; Music's guide to the music); matching (ESOL, Philosophy);
  numbers within a tolerance (Engineering Science, Electronics, a cookery cost), where follow-through allows;
  Geography's matching, distances and grid references.
- **On paper**: graphs on grids (sciences, mathematics), structural formulae and mechanisms (Chemistry), economic
  diagrams, break-even charts, statements on templates (Accounting; N5's separate workbook), trace tables, query
  designs, wireframes and UML diagrams (Computing Science), true-scale drawings (Applications of Mathematics),
  flowcharts, piping and hatching drawn on a figure (Engineering Science, Graphic Communication), sketches (Design and
  Manufacture), argument diagrams (Philosophy), notes on staves (Music).
- **On a computer**: N5 Administration and IT (files given, printouts handed in), Higher Applications of Mathematics
  (spreadsheet and R), Accounting if a centre chooses.
- **Now**: one letter is the only answer given on screen; everything else is self-marked.
- **To build**: answers of more kinds where the site can check them (several letters, words in a gap with accepted
  forms, matching); the rest stays on paper, the printed paper keeping its grid, template or blank and Practice
  showing the scheme's model answer (graph, diagram, statement) to mark by. Questions that need software are marked
  as such, with their files, or left out.

### 7. Audio — *audio*

- **Who**: French, German, Spanish, Italian, Chinese Languages, Urdu, Gaelic (Learners), Gàidhlig (N5, Higher) and
  ESOL. Each listening paper has one MP3 of the whole test as played, introductions and pauses included (23–34
  minutes, 12–50 MB), for some languages a "25 Percent" one with longer pauses for extra time, and a transcript. The
  languages play each item three times at N5 and twice at Higher and AH, a minute between, after a minute to read the
  questions; ESOL plays each recording twice about 10 s apart; Gàidhlig plays its passage twice with 5 (N5) or 3
  (Higher) minutes between.
- **Music and Music Technology** publish no audio: only a list of the excerpts (track, performer, album, timings).
  One narrated recording runs the whole paper (a voice reads the questions, plays each excerpt once, twice or three
  times with set pauses, calls the numbers of a guide's blanks), and some excerpts were made for the exam and exist
  nowhere else.
- **Now**: no audio anywhere.
- **To build**:
  - Format: a recording as a material (the items without the pauses and repeats), the exam's sequence as data, the
    transcript as text.
  - Site: a player that runs the exam's sequence (or plays freely); the transcript after the attempt.
  - Hosting: GitHub Pages serves 1 GB a site at most; the modern languages' MP3s alone come to about 4 GB for five
    years. The items alone (each once, without the pauses) as mono Opus at about 24 kb/s come to a few MB a paper; or
    link to sqa.org.uk's files for the five years it keeps.
  - Music: links to the excerpts (a streaming service at the listed times) or recordings the site may use; without
    them, only the printed questions.

### 8. Pictures, maps and colour — *colour*

- **Who**: Geography's OS map extracts (a colour insert of its own, pages of about 51–74 by 34–48 cm in the PDFs,
  Higher 2025's 57 MB; read by grid reference, so zoom matters) and Environmental Science's, Media's full-page posters,
  Art and Design (10–14 colour artworks in the paper, each with a caption: title, date, maker, medium, size),
  Photography (a colour supplementary sheet; depth of field and noise must show), Graphic Communication (colour
  layouts and renders on supplementary sheets, some across two pages or turned; colour carries meaning), Design and
  Manufacture's product photographs, Business Management's exhibits, Administration and IT's screenshots. History,
  Modern Studies and Classical Studies print in grey only.
- **Now**: a drawing becomes an SVG with its text taken out and re-set (every bit of text in a figure becomes a label),
  a dense one a PNG; the build turns any SVG over 150 KB into a JPEG at 144 dpi; the comparison is in grey. A map
  would become hundreds of re-set labels. Pictures removed from the published papers for copyright (Media's posters
  2024–26, Art and Design 2023, Photography 2025) leave a question without its subject.
- **To build**: a picture kept whole as printed (no text taken out), at a resolution to read (maps zoomable), in
  colour and compared in colour; the builder printing a colour insert; a question whose picture was removed kept out
  (or kept with the paper's link to it).

### 9. Notation — *notation*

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
- **Music**: treble, bass and grand staves (key and time signatures, ties, triplets, rests, repeats, lyrics, chord
  symbols) with answer boxes, and music symbols in running text (mp, sfz). The PDFs set it in Sibelius's Opus fonts
  with no Unicode and no music data behind it, so the converter would read its glyphs as Symbol's (private-use codes
  are taken as the Symbol encoding whatever the font, `tools/converter/symbols.py`). Kept as data, it would be
  engraved by a music typesetter (MusicXML, ABC or LilyPond to SVG), as MathJax sets the maths; or kept as drawings.
- **Technical drawings and diagrams**: Graphic Communication's orthographic, sectional and exploded views with British
  Standard dimensions and symbols; Engineering Science's circuit, logic and pneumatic diagrams and flowcharts (and code
  in PBASIC beside Arduino C, faults in bold); Philosophy's argument diagrams (numbered statements and arrows).
  Drawings as printed.
- **Physics' own conversions**, to keep to the sciences: a bare "v" read as velocity (`tools/parts.py`), Λ and Σ
  lookalikes, decay arrows, nuclear notation, Times read as a maths face (italic Times words would become formulas in
  an English quotation, `tools/converter/faces.py`).
- **To build**:
  - Chemistry: mhchem loaded and tuned, the maths model reading ⇌, state symbols and charges, chemistry keys in the
    formula editor; structures kept as drawings (or data, Decisions 7).
  - Mathematics: the maths model reading matrices, vectors and stacked limits; the MathJax tuning checked on the
    course's own formulas.
  - Code: a monospace face beside sqa-font, with its metrics in the layout model, and code kept with its indents and
    line labels.
  - Tables: cell alignment, shading and double rules (Accounting).
  - Physics' conversions as rules of the sciences, not of every course.

### 10. Languages and scripts — *script*

- **Accented Latin script** (French, German, Spanish, Italian, Gaelic, Gàidhlig's grave accents): sqa-font has the
  letters; typing them needs an accent bar. French spaces before ":", ";", "!" and "?" and inside « »; Spanish has ¿
  and ¡; the Gaelic papers' hyphens are non-breaking (U+2011), for search to treat as hyphens. The editor's typing aids
  are the sciences': its decimal point turns "." into "·" by year (`site/js/edtext.js`).
- **Chinese** (Cantonese, Mandarin Simplified, Mandarin Traditional: three courses sharing their texts, Cantonese's
  reworded, the two Mandarin courses one recording): set in KaiTi, real Unicode in the PDFs. A CJK font (sqa-font has
  none; a missing glyph is measured as "?" while the browser draws another font, so text overlaps); the printed line
  breaks kept (Higher's and AH's numbered lines depend on them, and nothing marks a word's end); search by character;
  duplicates found by more than ASCII words (`tools/catalogue.py`). The three stay three courses.
- **Urdu** (N5, Higher): every Urdu text in the papers is a scanned image of Nastaliq type, with no text behind it; the
  marking instructions' Urdu comes out garbled. Shown as printed means kept as images, or typed again. Right to left,
  joined letters, line numbers in the left margin, English questions between: the site switches ligatures and
  contextual forms off and places runs left to right; the converter orders glyphs by x.
- **Gàidhlig**: whole papers in Gaelic (instructions, headings, "[Tionndaidh an duilleag]", "[CRÌOCH A’ PHÀIPEIR]",
  dates, "© Teisteanasan Alba") with Gaelic marking instructions; the booklets' furniture in Gaelic too (profile
  words).
- **Everywhere**: runs carry no language or direction; the page is `en-GB`; search splits text at spaces; the editor's
  spellcheck follows the page's language.
- **To build**:
  - Runs with a language (and direction), so the browser, search and spellcheck treat them by it.
  - Fonts beyond sqa-font for Chinese (and Urdu, if typed), with their metrics in the layout model, or those runs left
    to the browser's own layout; lines broken between characters; right-to-left runs.
  - Search and duplicates by character, not only by words between spaces.
  - Typing: an accent bar in the editor and in writing tasks; the sciences' typing aids only in the sciences.
  - Gàidhlig's booklets, covers and marking instructions in Gaelic (profile words).

### 11. Reference booklets and files — *sheets*

- **Who**:
  - Chemistry's data booklet: N5 11 pages; Higher and AH share one of 21. Editions 2007–08, 2014, June 2021 (values
    changed) and January 2026 (a reprint): a paper takes its year's.
  - Physics: a data sheet in the paper and a relationships sheet with each year's (N5 4 pages, Higher 4, AH 8).
  - Mathematics: a formulae list on page 2 of each paper. AH Statistics: a Statistical Formulae and Tables booklet (17
    pages). AH Mathematics of Mechanics: a formulae list in the paper.
  - Higher Applications of Mathematics: a new pre-released data booklet each year (8 pages in 2026) with electronic
    files (CSV, XLSX, DOCX) and an R-code sheet.
  - Engineering Science's data booklets (N4/N5 7 pages, Higher 11, AH 21; republished January 2026); Electronics'
    4-page data sheet.
  - Latin's prescribed-text booklets (their page references depend on the edition). The languages allow a bilingual
    dictionary (reading and writing; AH listening too), so nothing is printed for it.
  - N5 Administration and IT's files; AH Accounting's variance formulae.
- **Now**: `sheets` are the course's, from the newest paper's pages or a file's pages with text, as page images opened
  beside Practice and printed after a cover (`tools/export_site.py`).
- **To build**: sheets by series or year (a paper names its edition); a paper's own files offered for download;
  materials (2) for what serves one paper.

### 12. Versions and changes — *versions*

- **From the 2027 exams** (announced June 2026): Higher Biology, Human Biology, Chemistry and Physics become one paper
  in 2 h 30 (Section 1 twenty multiple-choice questions; then Physics 110 marks, the others 80); N5 Biology and
  Chemistry 80 marks and N5 Physics 110 in 2 h; the AH sciences shorter; Business Management and Economics (N5,
  Higher) 90 marks down to 70; Environmental Science, Latin and Media shorter; Higher English's Scottish text 12 + 8;
  Higher Politics' Paper 2 15 minutes longer; Practical Cookery's paper 35 marks. Already in force: no exam in N5
  Practical Cake Craft, Metalworking and Woodworking from 2025–26; Practical Electronics renamed Electronics
  (2026–27); Higher Drama's new paper (2026), N5 Art and Design's (2025), Higher Psychology's (2024).
- **Higher Physics on the site**: `course.json`'s `exam` is the 2019–26 papers' (25 + 130 marks; Practice offers "A
  full exam: 25 + 130"), while the booklets copy the 2027 single sitting, whose paper is 20 + 110 in 2 h 30 (the same
  pace a mark).
- **Set texts**: the Scottish set texts changed for 2025–26 (published November 2024; a text stays at least four
  years). Scottish-text questions on texts dropped then (N5: Bold Girls, The Cone-Gatherers, The Testament of Gideon
  Mack, Iain Crichton Smith's stories; Higher: The Cheviot, the Stag and the Black, Black Oil, The Cone-Gatherers,
  Sunset Song, George Mackay Brown's stories, the Sorley MacLean and Burns selections) are off the course.
- **Yearly content**: AH Economics' topics (each October), Accounting's assignment topics (June), Higher Applications
  of Mathematics' data booklet. Content that dates: Modern Studies and Politics (current affairs, "recent
  examples"), Health and Food Technology (dietary advice), Care (law). Options renamed or dropped: History's in 2024
  ("The trade in enslaved African people"), AH History's Renaissance field after 2019, Higher Geography's "Trade, aid
  and geopolitics" in 2018–19. Changes to N5 and Higher History and Geography and N5 Modern Studies from 2027–28 were
  consulted on in June 2026, not yet published.
- **Format eras**: most courses changed their papers' marks in 2018–19 and changed again in 2027 (Higher's modern
  languages had another layout before 2019: writing in both papers); the 2022–23 papers are "modified" (some topics
  not assessed; the mathematics papers shortened; Latin's, not labelled so, one author instead of two); there were no
  exams in 2020 and 2021.
- **Reform**: Qualifications Scotland replaced the SQA on 1 February 2026; reformed National Courses come from 2031
  (N4 and N5 level) and 2032 (Higher and AH level).
- **To build**: a series for each format (its papers and sections, 1); `on_course` for questions on retired texts or
  options; a paper's year-bound materials and sheets (11).

### 13. Labels — *labels*

- **Topics**: what a course's questions are found by. English: by type of question (understanding, word choice,
  imagery, sentence structure, tone, link, meaning in context, conclusion, comparison) and by set text and genre;
  the languages by context (society, learning, employability, culture) and skill; Latin by author and type of
  question; Music by concept (some 300 terms over the levels); the social subjects by option.
- **Kinds and command words**: only the sciences' exist (`shared/classification/kinds/sciences.md`, `COMMANDS` in
  `tools/export_site.py`, `profiles.js`). The command words are English verbs, sentences split at ASCII punctuation;
  other families need phrases ("Evaluate the usefulness of", "How fully"). The export passes only some of
  `course.json` to the site (`profile()`: series, share codes, options, units' short names, exam, sample), so every
  course gets the sciences' kinds, command words and booklets.
- **Relationships**: the sciences' sheets. Browse hides the filter when a course has none, but the editor's details
  always show the field, and the taxonomy's group pattern rejects names with an apostrophe, a digit or "&" (Chemistry's
  "Nature's Chemistry", `tools/taxonomy.py`).
- **Routine and challenging**: labels of marked parts, checked against course reports that name parts; English's and
  the languages' reports go by skill. The reports' reader expects "Section 2", "Question paper 1|2" and "Question
  N(a)(i)" (`tools/reports.py`).
- **The model** gets the question as text, pictures as "[picture]", and its marking described as "working that earns
  each mark" (`tools/classify.py`); skills are `SKILLS` topics named for Physics, and a course with none gives an
  empty list in the answer's schema (untried).
- **To build**: subject families (sciences, mathematics, English and literacy, languages, social subjects, business,
  technologies, expressive arts), each with its kinds, command words (phrases), the site's names for them and its
  booklets, passed to the site; the taxonomy's grammar widened; relationships optional; the model given materials and
  grids; the reports' reader per subject.

### 14. Many courses — *picker*

- The course picker's list (`site/js/nav.js`, `CATALOGUE` and `NOT_OFFERED`) is wrong in places. It says these are
  not offered, though they are: N5 Economics, Philosophy, Psychology, Sociology and Care; AH Gaelic (Learners), Health
  and Food Technology and Music Technology (with no exam). It lists People and Society (National 4 and below only). It
  lacks ESOL (N5, Higher), Childcare and Development (Higher) and Electronics (N5 from 2026–27, replacing Practical
  Electronics). Chinese Languages is three courses (Cantonese, Mandarin Simplified, Mandarin Traditional), not
  Cantonese and Mandarin.
- Courses without an exam have nothing to practise; their old papers (the three practical N5 courses' to 2025) could
  still be kept.
- Gaelic-medium papers (Mathematics, Applications of Mathematics, Geography, History, Modern Studies; N5 RMPS from
  2027) translate the English ones: near-identical, so left out (the site keeps no variants).
- The starred courses start as every course with questions (`app.js`): with dozens, a long list. A course's `subject`
  and `level` must match the picker's names exactly.

### 15. Permission — *rights*

- Qualifications Scotland's copyright guidance (sqa.org.uk/sqa/116107.html): reproducing its content digitally needs a
  licence, free while the revenue from it is under £1,000 a year (a self-certification form to
  permissions@qualifications.gov.scot), and every reproduction carries "This content is an original creation of
  Qualifications Scotland. Qualifications Scotland does not promote or endorse the use of any content associated with
  its reproduction. Copyright © Qualifications Scotland." The site's notice says "Questions from past papers ©
  Qualifications Scotland. Not an official Qualifications Scotland paper."
- Third parties' material (almost every English passage and poem, sources, maps, photographs, posters, recordings) is
  not Qualifications Scotland's to license: past papers allow it only "on a non-commercial basis for the purposes of
  instruction in an educational establishment", so a public site needs the owners' permission or leaves it out. The
  published papers already leave some out: Media's posters (2024–26), Photography (2025), Art and Design (Higher 2023),
  ESOL N5 2023's third recording, Higher Business Management 2024's case study, AH Business Management 2019's, AH
  Modern Studies 2024's source, old Higher English 2014's second passage. Geography's OS maps say "For educational use
  only": reproducing them needs Ordnance Survey's permission. Higher Physics has third parties' photographs too
  (`docs/site.md`, "Hosting").

### 16. Where the papers are — *sources*

- **sqa.org.uk** keeps five years (now 2022–26), each paper's files apart and as published: question papers, marking
  instructions, audio (and the "25 Percent" versions), transcripts, electronic files, OS maps, inserts. Files are
  `https://sqa.org.uk/pastpapers/papers/papers/<year>/<N5|NH|NAH>_<Subject>_<Paper>_<year>.pdf` and
  `.../papers/instructions/<year>/mi_<...>.pdf`, listed by `findpastpaper.htm?subject=<Subject>&level=N5|NH|NAH`
  (`downloadallpastpapersinbulk.zip` with the same query fetches a course's). The Gaelic-medium papers are only here.
  Course reports: the latest three on each course page, older ones on the Wayback Machine.
- **The Wayback Machine** has many of the SQA's older files (`https://web.archive.org/web/<timestamp>id_/<url>`; its
  CDX index lists them): clean originals for about 2008–2019, patchy for some subjects (most 2014–19 Economics and
  Accounting papers, most 2016–18 papers of the social subjects; their marking instructions survive better).
- **[scotpapers.com](https://scotpapers.com/)** (recommended by the maintainer): the CfE papers of 32 subjects (N5
  from 2014, Higher from 2015, AH from 2016; 2021's resource papers; Higher Mathematics back to 1995), with audio,
  transcripts, maps, inserts and data booklets. Its files are in public GitHub repositories (`qwkdev/papers-nat5`,
  `papers-higher`, `papers-ah`; 2.7, 2.6 and 1 GB). Every page carries its footer stamp ("Looking for more
  resources? Visit scotpapers.com …", 823–835 pt down an A4 page), which the converter must leave out. Music's audio
  was taken down for copyright. Not there: German, Italian, Latin, Mandarin, Urdu, Gàidhlig, Gaelic (Learners),
  Classical Studies, Psychology, Sociology, Media, Environmental Science, Health and Food Technology, Fashion and
  Textile Technology, Care, AH Statistics and Mathematics of Mechanics.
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

The papers as they stand for the 2027 exams (earlier formats in the notes), and the needs above each course has.
Coursework (assignments, projects, portfolios, performances) is not the site's and is left out.

### Sciences and mathematics

| Course | Exam | Needs | Notes |
|---|---|---|---|
| Physics | N5: one paper, Section 1 twenty multiple choice (A–E) + Section 2 90 marks, 2 h. Higher: one paper, 20 + 110, 2 h 30. AH: 130 marks, 2 h 30, no multiple choice | *papers*, *sheets* | N5 fits the site nearly as it is. A relationships sheet with each year's paper (AH 8 pages). Open-ended questions 3/2/1/0 (*criteria*) |
| Chemistry | N5: 20 + 60, 2 h. Higher: one paper, 20 + 80, 2 h 30. AH: 25 + 75, 2 h 30. Multiple choice A–D | *notation*, *sheets*, *criteria*, *answers* | The data booklet's edition by year. Two 3-mark open-ended questions. Structures and mechanisms drawn |
| Biology | N5: 20 + 60. Higher: one paper, 20 + 80. AH: 20 + 65. Multiple choice A–D | *choice*, *criteria*, *material* | Higher's and AH's extended responses either/or, marked by capped point lists. AH's supplementary sheet for question 1 |
| Human Biology | Higher only, as Higher Biology | as Biology | |
| Environmental Science | N5: 90 marks, 2 h 15 (structured, a case study, an either/or). Higher: Paper 1 the case study 20, Paper 2 80 | *material*, *colour*, *choice* | A separate source booklet (OS maps, photographs, tables). No multiple choice |
| Mathematics | N5: Paper 1 (no calculator) 40 + Paper 2 50. Higher: 55 + 65. AH: 35 + 80 | *papers*, *criteria*, *notation*, *writing* | No multiple choice. Formulae list on page 2. A mark a bullet, generic and illustrative schemes. Higher and AH answer in a separate booklet |
| Applications of Mathematics | N5: Paper 1 (no calculator) 35 + Paper 2 55. Higher: one paper, 65 | *papers*, *sheets*, *answers* | Higher: a pre-released data booklet each year, files, questions done in a spreadsheet or R |
| Statistics | AH only: Paper 1 30 + Paper 2 90 | *sheets* | Statistical Formulae and Tables (17 pages) at hand for most questions |
| Mathematics of Mechanics | AH only: 100 marks, 3 h | *notation* | Vectors, calculus |

### English and literacy

| Course | Exam | Needs | Notes |
|---|---|---|---|
| English | N5: RUAE 30 marks, 1 h; Critical Reading 40, 1 h 30. Higher: RUAE 30, 1 h 30 (a Text booklet and a Questions paper); Critical Reading 40, 1 h 45. AH: Literary Study 20 and Textual Analysis 20, 1 h 30 each | *papers*, *material*, *choice*, *writing*, *criteria*, *versions*, *labels* | Every answer in a separate answer booklet. Critical Reading's numbering restarts in Section 2. RUAE's questions go in passage order, each citing lines. AH: one essay of 28; one unseen text of four |
| ESOL | N5 and Higher: Listening 25, Reading 35, Writing 30 | *audio*, *material*, *answers*, *writing*, *criteria* | Listening and Reading marked by answer keys: the site could check them. Reading texts with numbered paragraphs. N5 2023's third recording removed |
| Gàidhlig | N5 and Higher: Reading 30 and Literature 20 in one sitting, Listening 20. AH: Practical Criticism 30, Literature and Writing 40, Translating 15 | *script*, *audio*, *material*, *writing*, *criteria* | Everything in Gaelic, the marking instructions too. N5's passage has no line numbers. AH translates English into Gaelic, marked by sense units |
| Media | N5: 48 marks, 1 h 40 (60 until 2026). Higher: Paper 1 30, Paper 2 20 | *colour*, *writing*, *criteria*, *choice* | Film posters to analyse (N5 one, Higher a pair); some removed from the 2024–26 papers. Most questions on media the candidate studied |

### Languages

| Course | Exam | Needs | Notes |
|---|---|---|---|
| French, German, Spanish, Italian | N5: Reading 30 and Writing 20 (1 h 30), Listening 20 (about 30 min). Higher: Reading 30 and Directed Writing 20 (2 h), Listening 20. AH: Reading and Translation 50 (1 h 30), Listening and Discursive Writing 70 (1 h 20) | *papers*, *material*, *audio*, *answers*, *writing*, *criteria*, *choice*, *script* | Questions in English, answered in English. N5: three texts, each with its questions on a two-page spread. Higher and AH: one article with numbered lines, an underlined section to translate. Writing marked by pegged marks. French is the best kept on the Wayback Machine |
| Chinese Languages | Cantonese, Mandarin (Simplified) and Mandarin (Traditional), each at N5, Higher and AH: as French, with more time and lengths in characters | as French | Three courses with the same texts (Cantonese's reworded; one Mandarin recording for both Mandarin courses). KaiTi type; word lists after N5's texts |
| Urdu | N5 and Higher: as French | as French | Every Urdu text a scanned image of Nastaliq type; right to left |
| Gaelic (Learners) | N5, Higher and AH: as French | as French | Grave accents; non-breaking hyphens. AH had 12 candidates in 2025 |
| Latin | N5: Literary Appreciation 40 (1 h 20), Translating 40 (1 h). Higher: 60 (2 h) and 50 (1 h). AH: 60 (1 h 45) and 60 (1 h 30) | *material*, *choice*, *writing*, *criteria*, *sheets* | Literary Appreciation: two authors of five (AH one genre of two), citing the prescribed-text booklet by page and line. Translating: an unseen passage with its word list, marked in blocks of 2/1/0. Shorter from 2026–27; 2022–23 modified without saying so |

### Business and computing

| Course | Exam | Needs | Notes |
|---|---|---|---|
| Business Management | N5: 70 marks, 1 h 30. Higher: 70, 2 h 15 (both 90 until 2026). AH: 80, 2 h 45 | *material*, *writing*, *answers* | A case study carries Section 1 (AH: a Case Study booklet). Higher 2024's and AH 2019's case studies removed for copyright |
| Accounting | N5: 130 marks, 2 h. Higher: 120, 2 h 30. AH: 140, 2 h 30 | *notation*, *answers*, *criteria* | Whole statements as answers, on templates (N5: a separate workbook); a tick a line, layout marks, follow-through. May be sat on a spreadsheet. Older papers use pre-2014 terms |
| Administration and IT | N5: 50 marks, on a computer with given files. Higher: 50, 1 h 30, on paper | *answers*, *sheets* | N5's paper is software tasks, hardly questions for the bank. Higher is ordinary prose |
| Economics | N5: 70 marks, 1 h 30. Higher: 70, 2 h (both 90 until 2026). AH: 80, 2 h 30 | *material*, *answers*, *choice* | Diagrams drawn (supply and demand, costs, circular flow). AH: a line-numbered source; Section 3 one of four; topics published each October |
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

Every paper here is answered in a separate answer booklet, except N5 Philosophy's.

| Course | Exam | Needs | Notes |
|---|---|---|---|
| History | N5: 80 marks, 2 h 20. Higher: Paper 1 (British, European and World) 44, 1 h 30; Paper 2 (Scottish) 36, 1 h 30. AH: 90, 3 h | *choice*, *material*, *writing*, *criteria* | One part a section: an N5 candidate answers about 15 of 95 questions. Sources are text with where they are from (N5 boxed above each question; Higher Paper 2 and AH four printed together). Higher essays 22 marks; AH two essays of five and three source questions |
| Geography | N5: 80 marks, 2 h 20. Higher: Paper 1 100 (scaled to 50), 1 h 50; Paper 2 60 (scaled to 30), 1 h 10. AH: 50, 2 h 30 | *material*, *colour*, *choice*, *answers* | The OS map extract, a colour insert with its key, serves many questions (zoom, grid references); Ordnance Survey's permission. A landscape pair and global issues to choose. AH: a tracing overlay and data items |
| Modern Studies | N5: 80 marks, 2 h 20. Higher: Paper 1 52, 1 h 45; Paper 2 28, 1 h 15. AH: 90, 3 h | *choice*, *material*, *writing*, *criteria* | One part of two in each section. Source questions (options, support and oppose, conclusions, reliability) on several sources across an "[OPEN OUT]" spread; self-contained, the best fit for practice. Current affairs: answers date |
| Classical Studies | N5: 80 marks, 2 h. Higher: Paper 1 30, 1 h 10; Paper 2 50, 1 h 50. AH: 100, 3 h | *material*, *choice*, *writing*, *criteria* | Translated ancient texts and pictures of sites and artefacts. Literature questions answered from any text studied; AH's prescribed books. Not on scotpapers.com |
| RMPS | N5: 80 marks, 2 h 20. Higher: Paper 1 60, 2 h 15; Paper 2 20, 45 min. AH: 90, 3 h | *choice*, *writing*, *criteria* | One part a section (six religions, five moral issues, four religious and philosophical questions): an N5 candidate answers about 12 of 50 questions. AH: a quotation for each source question |
| Philosophy | N5: 80 marks, 2 h 20 (a question and answer booklet). Higher: Paper 1 60, 2 h 15; Paper 2 50, 1 h 45 | *writing*, *criteria*, *answers*, *notation* | Multiple choice (A–E), ticks and matching the site could check. Argument diagrams in questions and answers. Higher's essay on Descartes or Hume, whichever the examiners set |
| Politics | Higher only: Paper 1 52 marks, 1 h 45; Paper 2 28, 1 h 30 | *material*, *choice*, *writing*, *criteria* | Paper 2: up to seven sources (tables, charts, election data) on a fold-out page. Which section is worth 12 marks changes yearly. Dates quickly |
| Sociology | N5: 70 marks, 2 h. Higher: 80, 2 h 40 | *writing*, *criteria*, *material* | Higher: one 25-mark essay; a research scenario shared by parts |
| Psychology | N5: 70 marks, 2 h. Higher: 60, 2 h | *choice*, *writing*, *criteria* | Topic options (N5 one of two in each section; Higher one of six) |
| Care | N5: 40 marks, 1 h 10. Higher: 40, 1 h 30 | *material* | Short case studies. Few candidates (N5 29, Higher 106 in 2026) |

### Expressive arts and physical education

| Course | Exam | Needs | Notes |
|---|---|---|---|
| Music | Listening papers, 40 marks: N5 45 min, Higher 1 h, AH 1 h 15 | *audio*, *notation*, *answers*, *criteria* | One narrated recording runs the paper, unpublished (only lists of the excerpts; some made for the exam). Scores printed in Sibelius's music font, no notation data. Answers: ticks (with penalties for extra ones), guide blanks, notes on staves |
| Music Technology | N5 and Higher: listening papers, 40 marks, 1 h | *audio* | No audio published; items made for the exam exist nowhere else. Only the questions on intellectual property work without it |
| Art and Design | N5: 40 marks, 1 h 20. Higher: 60, 2 h | *colour*, *choice*, *writing* | Colour artworks in the paper (10–19 MB PDFs). Questions 1 and 7 on works the candidate studied. Higher 2023's question 3 image removed |
| Photography | Higher only: 30 marks, 1 h (10 multiple choice, then two photographs) | *colour*, *material*, *answers* | A colour supplementary sheet with the two photographs; some options are photographs. 2025's question 4 image removed |
| Drama | N5: 60 marks, 1 h 30 (one stimulus of three, then all its questions). Higher: 40, 2 h (two essays; from 2026) | *material*, *choice*, *writing*, *criteria* | Higher's 15 prescribed plays (reinstated 2025–26). AH has two yearly essay prompts, no exam |
| Dance | N5: 30 marks, 1 h. Higher: 40, 2 h | *writing* | Answers about the candidate's own dancing and chosen works |
| Physical Education | Higher only: 50 marks, 2 h 30 | *material*, *writing* | Section 3's scenario with a graph or table. Answers about the learner's own development plan |

## Order of work

Judged by what each step opens up (a recommendation; the next subject is the maintainer's choice):

1. **Groundwork, whatever comes next**:
   - the papers and sections in `course.json`, read by every tool and page in place of `parts` and `mcq` (1);
   - the question finder keeping what lies outside questions: materials, section headings, choice instructions (2, 3);
   - the classification files' facts written by a tool (`docs/adding_a_course.md`, step 4);
   - subject families: their kinds, command words, the site's names and booklets, passed to the site; relationships
     optional (13);
   - the course picker's list put right (14), and Higher Physics' exam facts for 2027 (12).
2. **The sciences and mathematics**, the least that is new: N5 Physics nearly as it is, AH Physics; Chemistry (mhchem
   and its keys, the data booklet by edition, structures as drawings); Biology and Human Biology (either/or parts, the
   first choices); Mathematics and Applications of Mathematics (two papers without multiple choice, bullet schemes in
   their own columns, answer booklets, AH notation); AH Statistics (its tables); Environmental Science (a source
   booklet).
3. **English**, the largest entry with mathematics (N5 51,112 and Higher 38,165 candidates in 2026) and the pattern for
   most of the rest: materials with line numbers beside their questions, choices with the genre rule, essays and
   answer booklets, band grids, set texts as labels and dropped texts off the course. The social subjects, Business
   Management, Economics, Media, Drama and PE then need little more than their own sources, case studies and options.
4. **The languages and ESOL**: audio (and where it is kept), the answers the site can check (ESOL's keys), accented
   typing; then Chinese and Urdu (fonts, line breaking, right to left).
5. **Pictures and drawings**: Geography's maps, Art and Design, Photography, Graphic Communication, Design and
   Manufacture (colour, resolution, permission); Computing Science's code and Accounting's statements.
6. **Music and Music Technology** last: no published audio, and notation the converter cannot read.

Each new page or panel (material beside its questions, an essay to write and mark, a listening player, choosing one's
options) goes through a round of concepts first (`docs/website_design.md`).

## Decisions to make

1. **The next subject.** The sciences and mathematics need least; English needs most of 2–5 but serves the most
   learners and opens the way for the rest.
2. **Permission.** Whether to send Qualifications Scotland's self-certification for the free licence (and print its
   wording); and what to do with third parties' material: ask the owners, leave it out (an English paper without its
   passages is of no use), or keep the site off the public web. This decides English, Media, Art and Design,
   Photography and Geography more than any code does.
3. **Audio**: where it is kept (GitHub Pages' 1 GB): the items cut and compressed, or links to sqa.org.uk (its five
   years only).
4. **Music without recordings**: left out, links to the listed excerpts, or the printed questions only.
5. **Older papers**: whether new subjects take the pre-2014 papers (Standard Grade, Intermediate, old Higher: other
   courses in other formats, mostly scans before 2007), as Higher Physics took the old and Revised Higher.
6. **Answers on screen**: essays and writing tasks typed on the site (kept in the browser), or on paper only.
7. **Notation**: music, chemical structures and diagrams as drawings from the papers, or as data drawn by a typesetter
   (the way maths is LaTeX drawn by MathJax).
8. **Courses without an exam**: listed in the course picker or not.
