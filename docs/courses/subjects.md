# The SQA subjects

Which of Qualifications Scotland's National 5, Higher and Advanced Higher courses the site takes, what is in the bank,
what is still to build, where the papers are, and permission. Adding a course: [adding_a_course.md](adding_a_course.md).

Contents:

- [In short](#in-short)
- [What the site leaves out](#what-the-site-leaves-out)
- [The courses in the bank](#the-courses-in-the-bank)
- [What the site handles](#what-the-site-handles)
- [Exam changes](#exam-changes)
- [Where the papers are](#where-the-papers-are)
- [Permission](#permission)
- [Decisions](#decisions)

## In short

- 46 National 5, 49 Higher and 32 Advanced Higher courses have an exam. 58 of the 127 are left out; 69 are on the site,
  all in the bank, listed by the course picker (`CATALOGUE` in `site/js/nav.js`).
- The site fits numbered questions with lettered parts, each marked point by point, with a course's sheets beside them.

## What the site leaves out

What can only be practised whole:

- every listening paper;
- questions whose marks come from reading a passage or case study. The marking scheme decides, not the passage's length:
  English's RUAE, Scottish text and AH Textual Analysis; the languages' reading papers; Latin's Literary Appreciation;
  AH Business Management's Case Study; N5 Drama's Section 2;
- essays marked as a whole against a grid or bands: English's critical essay and AH Literary Study; the languages'
  writing; Higher History's Paper 1 and AH's essays; Higher and AH Modern Studies' and RMPS's; Politics'; Higher
  Philosophy's Paper 1; Higher Sociology's essay; Higher and AH Classical Studies' essays; all of Higher Media and
  Higher Drama;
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

No exam: N5 Physical Education, Practical Cake Craft, Practical Metalworking and Practical Woodworking (from 2025-26),
AH Art and Design, Drama, Music Technology and Physical Education.

Kept:

- a short source with its question, even several together; a scenario or data inside a question; a map many questions
  use; a picture with its question;
- a case study or passage that sets the scene for questions marked on the course's knowledge: N5 and Higher Business
  Management's Section 1, AH Economics' Section 1, Environmental Science's case studies, AH Biology's passage question;
- extended answers marked point by point;
- courses left with more than a third: Higher History (Paper 2), AH History, Higher Philosophy (Paper 2), AH Classical
  Studies.

## The courses in the bank

Each course goes over the review page before it is published. What is left failing:
[../known-issues/courses.md](../known-issues/courses.md). A course's series and exam are in its `course.json`.

| Course | Papers | What it exercises | Not in the bank |
|---|---|---|---|
| N5 Physics | 2014-2026 but 2021 | A data sheet and a relationships sheet | 2021's resource paper |
| Higher Physics | 2015-2026 but 2021; old Higher 2007-15; Revised Higher 2012-15 | Half marks (`halves`), the old layout | |
| AH Physics | 2016-2026 but 2021; old AH 2007-15; Revised AH 2013-15 | One written section | |
| N5 Chemistry | 2014-2026 but 2021 | Challenging labels from item statistics | |
| Higher Chemistry | 2015-2026 but 2021; old Higher 2007-15; Revised Higher 2012-15 | Equations as text, the data booklet's edition noted | Older data booklet editions |
| AH Chemistry | 2016-2026 but 2021; old AH 2007-15; Revised AH 2013-15 | Challenging labels from item statistics | Older data booklet editions |
| N5 Biology | 2014-2026 but 2021 | | 2020's Section 1 Q21-22 (a page lacking) |
| Higher Biology, Higher Human Biology | 2015-2026 but 2021; Revised Higher 2012-15; old Higher 2007-15 | Either/or responses (`alternatives`); Section C numbered afresh (`parts: 3`) | Human Biology 2020's Section 1 Q9 (a page lacking) |
| AH Biology | 2016-2026 but 2021; Revised AH 2013-15; old AH 2007-15 | Supplementary sheets; old Section C units (`part_names`) | 2020's Section 2 Q10 (pages lacking) |
| AH Mathematics | 2016-2026 but 2020; old AH 2007-15 | The mathematics family, two papers, answer booklets | |
| N5 Mathematics | 2014-2026 | Paper 1 without a calculator; repeats (`identical.json`) | |
| Higher Mathematics | 2015-2026; old Higher 2007-15 | Multiple choice in Paper 1 (`written_after_mcq`, `mcq_marks`) | |
| N5 Applications of Mathematics | 2014-2026 but 2020 | Reports banding whole parts | |
| Higher Applications of Mathematics | 2022-2026 | Software tasks left out (`software`); data booklets as sheets | |
| AH Statistics | 2016-2025 but 2020 | `paper_sections`, its Tables as a sheet | |
| AH Mathematics of Mechanics | 2016-2026 but 2020 | Relative velocity's prescripts | |
| N5, Higher, AH Computing Science | N5 2014-2026, Higher 2015-2026 (both but 2020), AH 2016-19, 2022-26 | Database or Web, code, ruled space, unknown faces drawn | |
| N5, Higher, AH Graphic Communication | N5 2014-2026, Higher 2015-2026 (both but 2020), AH 2016, 2018-19, 2021-26 | Sheets as vector pages, spreads, CMYK | AH 2017's paper |
| N5, Higher, AH Design and Manufacture | N5 2014-15, 2017-26, Higher 2015-2026 (both but 2020), AH 2022-26 | Named sections, booklets sized from another course (`answer_space_like`) | N5 2016's paper, AH 2016-19's papers |
| N5, Higher Geography | N5 2014-2026, Higher 2015-2026 (both but 2020); old Higher 2008-15 | "Question n" headings, choices for totals, OS maps as sheets, principles by type | Old Higher questions naming a map not on file (`unmapped`) |
| N5, Higher, AH History | N5 2014-2026; Higher 2015-2026, old Higher 2013-14; AH 2016-2026, old AH 2014 | Contexts as units, sources, essays left out (`left_out.*`), principles by type | Old Higher before 2013, old AH before 2014 |
| N5, Higher, AH Engineering Science | N5 2014-2026, Higher 2015-2026 (both but 2020), AH 2016-19, 2021, 2023-26 | Data booklets, programs and logic, AH's worksheets | AH 2022 (scheme not published) |
| N5 Electronics | 2019, 2024-2026 | A data sheet issued apart | 2021 (not found) |
| N5, Higher Environmental Science | N5 2014, 2018-2026 but 2020; Higher 2016-2026 but 2020 | Case studies with booklets, either/or named by a rubric | N5 2015-17; N5 2021's Section 2 |
| N5, Higher, AH Classical Studies | N5, Higher 2019-2026 but 2020; AH 2016-2026 but 2020 | Sources with photographs, band grids | N5 and Higher before 2019 |
| N5 Modern Studies | 2014-2026 but 2020 | Numbered sources with charts; `dates` | |
| N5 RMPS | 2014-2026 but 2020 | Parts as units (`context_unit`) | |
| N5, Higher Psychology | N5 2014-15, 2017, 2019-2026 but 2020; Higher 2015-2026 but 2020 | Optional topics as units | N5 2016, 2018 |
| N5, Higher Sociology | N5 2015, 2017-2026 but 2020; Higher 2015, 2017-2026 but 2020 | Essay left out by marks (`left_out.marks`) | 2016; N5 2014's scheme |
| N5, Higher, AH Business Management | N5 2014-2026, Higher 2015-2026 (both but 2020), old Higher 2007, 2011-15; AH 2016-2026 but 2020 | Case studies with exhibits; AH's Section 1 left out | Questions removed for copyright |
| N5, Higher, AH Economics | N5 2014-2026, Higher 2017-2026, AH 2018-2026 (all but 2020) | Articles and data as materials | Higher 2015-16, AH 2016-17 |
| Higher Administration and IT | 2015-2026 but 2020 | Section 1's scenario as a material | |
| N5, Higher Care | N5 2018-2026, Higher 2019-2026 (both but 2020) | Sections as units; case studies; `dates` | |
| Higher Childcare and Development | 2019-2026 but 2020 | As Care | |
| N5, Higher, AH Health and Food Technology | N5 2014, 2017-2026; Higher 2016-2026 (both but 2020); AH 2018-2026 but 2020-21 | Labelled answer lines; `dates`; choices | N5 2015-16, Higher 2015, AH 2016-17; AH 2021's scheme |
| N5, Higher Fashion and Textile Technology | N5 2018-2026 but 2020; Higher 2019, 2022-2026 | Tables inside scheme rows | N5 2014-17, Higher 2021 |
| N5 Practical Cookery | 2018-2026 but 2020 | Costing tables | N5 2015-17 |
| Higher Physical Education | 2015-2026 but 2020 | Section 2 left out (2019 on), scenarios | |
| N5, Higher Philosophy | N5 2014-2026, Higher 2015-2026 (both but 2020) | Higher Paper 2 only from 2019; several ticks stay printed | |
| N5, Higher Art and Design | N5 2014-2026, Higher 2015-2026 (both but 2020) | Colour pictures; whole-question choices | N5 2018's Q9, Q12; Higher 2023's Q3 |
| Higher Photography | 2019-2026 but 2020 | Tick boxes (`ticks`), keys as pictures, colour sheets | 2025's Q4 |
| N5 Media | 2014, 2016-2026 but 2020 | Section 2's texts as pictures | 2015; 2026's Q6 |

## What the site handles

Each need, what is done, and what is still open:

- **Papers and sections.** A series has `parts`, `mcq`, `calculator` and `sections`; `exam` takes `mcq` and `written`,
  `noncalc` and `calc`, or named sections with `or` ([adding_a_course.md](adding_a_course.md#2-coursejson)). Share links
  pack parts 1 and 2 and questions up to 63; other ids go as `~id`. *To build:* each series listing its papers and
  sections as data; share codes for a third paper.
- **Sources and materials.** A question is everything from its number to the next. History's and later subjects' sources
  are found apart ([../converter/2_index.md](../converter/2_index.md#questions)), converted as pieces (`source:A`),
  shown in a panel, printed above the question in a built paper. Case studies go as `n: "case"`. Each part's `material`
  says `uses`, `helps` or `context` ([../site/pages.md](../site/pages.md#sources)). *To build:* questions sharing a
  material kept together in a set, if practice shows the need; reading parts of a case study as a kind of their own.
- **Choices.** A question's alternatives count one's marks; choices of sections are offered in Practice and the builder.
  Choices of whole questions are read for the totals (G14) but not modelled.
- **Extended answers.** Written on paper, Practice showing the scheme. A course answered in a booklet (`"answers":
  "booklet"`) gets an answer booklet (`tools/answer_space.py`). *To build:* lined pages where booklets have lines.
- **Marking by criteria.** Schemes drawn as printed. A scheme marking by type has its principles read and kept once per
  revision ([../format.md](../format.md#marking-schemes)). *To build:* Economics' identify, explain and develop codes; a
  type named mid-sentence.
- **Answers the site checks.** One letter, or one tick on the option where it is printed (`optionBoxes`). Everything
  else is self-marked. *To build:* several ticks on the same mechanism; matching and numbers within a tolerance can
  wait.
- **Pictures and colour.** A figure's drawing is an SVG, or a PNG past 2 MB; pictures are JPEGs at `SITE_PX`, sheets
  vector pages, OS maps JPEGs at `MAP_PPI` with a view copy and a PDF beside a built paper. *To check:* whether
  `SITE_PX` shows Photography's depth of field and noise.
- **Notation.** Chemical equations are text; structures and diagrams drawings as printed. The formula reader handles
  AH's constructs. Courier and Consolas are code (`font: "code"`); older code in Times (`code_faces`) is sqa-serif.
- **Sheets.** A course's `sheets` are vector pages beside Practice and after a built paper's cover, with `edition` and
  `older`. *To build:* sheets by series or year.
- **Labels.** Each family has kinds (`shared/classification/kinds/`), command words (`vocabulary.json` `commands`) and
  profiles. The reports' reader expects set headings (`tools/reports.py`); prose reports are not read. *To build:* the
  model given marking principles.
- **The picker.** A course's `subject` and `level` must match its names exactly. Gaelic-medium papers are left out as
  near-identical translations.

## Exam changes

From the 2027 exams: Higher Biology, Human Biology, Chemistry and Physics become one paper of two sections; the N5 and
AH sciences shorten; Business Management and Economics (N5, Higher) go to 70 marks; Environmental Science, N5 Media and
Practical Cookery shorten. `exam` follows the 2027 format where a course changes (`exam_format: 2027`, so the export
checks no paper against it), and booklets follow the 2025 National 5 booklets (`shared/booklet_reference/`). `on_course`
says whether a question is on the current course.

Yearly: AH Economics' topics (October), Higher Applications of Mathematics' data booklet. Content that dates: Health and
Food Technology, Care, Modern Studies. Most papers changed marks in 2018-19; 2022-23's are "modified"; no exams in 2020
and 2021. Qualifications Scotland replaced the SQA on 1 February 2026. Reformed courses come from 2031 (N4, N5) and 2032
(Higher, AH).

## Where the papers are

Any source with clean copies will do.

- **sqa.org.uk** keeps five years:
  `https://sqa.org.uk/pastpapers/papers/papers/<year>/<N5|NH|NAH>_<Subject>_<Paper>_<year>.pdf` and
  `…/papers/instructions/<year>/mi_<…>.pdf`, listed by `findpastpaper.htm?subject=<Subject>&level=N5|NH|NAH`. Each
  course page (`sqa/<id>.html`) holds the specification, specimen papers, three reports and data booklets.
- **The Wayback Machine** has many older files (`https://web.archive.org/web/<timestamp>id_/<url>`; its CDX index lists
  them): about 2008-2019, patchy for some subjects. Captures of about 2019-2020 stop at 1 MiB. 2021's papers and older
  reports are in `sqa/files_ccc/`, as are 2016-19's digital question papers, which with their form fields removed
  (`delete_widget`) are the print. When busy, query CDX by level prefix, not a whole year's folder.
- **scotpapers.com**: CfE papers of 32 subjects with maps, inserts and data booklets, in public GitHub repositories
  (`qwkdev/papers-nat5`, `papers-higher`, `papers-ah`). Every page carries its footer stamp.
- **jabchem.org.uk**: Chemistry, Biology, Human Biology, Mathematics and Physics since 2000, listed in
  `search-index.json`. Before about 2007 mostly scans. Merged files differ in page count: compare first.
- **One subject's older papers:** mrmackenzie.co.uk, chemistry-teaching-resources.com, maths.scot.
- No source has 2020 and 2021 both, and where both exist they can differ.

## Permission

Qualifications Scotland's copyright guidance (sqa.org.uk/sqa/116107.html): no licence is needed for non-commercial
research and private study, teaching in an educational establishment, or limited commercial use under £1,000 gross
revenue a year. Digital reproduction needs a licence, its fee by annual revenue: none under £1,000. Whoever thinks their
use is excepted completes the self-certification form (to permissions@qualifications.gov.scot), and every reproduction
carries the wording:

> This content is an original creation of Qualifications Scotland. Qualifications Scotland does not promote or
> endorse the use of any content associated with its reproduction. Copyright © Qualifications Scotland.

- A public website is digital reproduction: the site's way in is the self-certification (sent when the site was first
  published), free while it earns under £1,000 a year, with the wording wherever its questions appear. The guidance also
  forbids content being "adapted" without consent, as the editor's copies and builder's rearranged papers are.
- Third parties' material is not Qualifications Scotland's to license: past papers allow it only "on a non-commercial
  basis for the purposes of instruction in an educational establishment". Geography's OS maps say "For educational use
  only".
- The sites mirroring the papers publish them whole, third parties' material included. The likely worst case is an owner
  asking for an item to come down.

How the site carries the wording and credits, and takes something down:
[../site/overview.md](../site/overview.md#qualifications-scotlands-wording-and-credits), [Taking something
down](../site/overview.md#taking-something-down).

## Decisions

- **What can only be practised whole is left out,** and so is a course left with a third of its exam or less. A passage
  is judged by where its questions' marks come from, not its length.
- **Accounting and Dance are not taken.**
- **A question that lost its picture or text for copyright is not in the bank.**
- **How far back:** older papers too, from 2007 where the PDFs have text, and 2020's unused and 2021's resource papers.
  An old series is added where four or more years are found whole. Intermediate 2 and Standard Grade stay out. A paper
  copied as pictures of pages is replaced by the SQA's text file. The PDFs are committed with the course.
- **The 2027 format is the target** for subjects whose exams change.
- **Chemistry's data booklet:** every paper takes the June 2021 edition, with a note beside papers up to 2020.
- **Notation:** structures and diagrams as drawings; equations as printed text.
- **Labels:** routine only where a course sets unfamiliar problems, set in its `course.json`
  ([classification.md](classification.md#decisions)). A question's kind is the model's. Its unit by rule where the paper
  prints its context. No routine or challenging in History: a set type answered the same way (`unlabelled`).
- **Paid runs:** the classification only.
- **Permission:** do as the mirroring sites do: self-certify, print the wording, keep third parties' material as
  published, give a contact address, and hide a question or picture quickly if an owner asks.
- **Sources** go in a panel beside the questions naming them, converted text so they theme, search and edit.
  Supplementary sheets stay pages. A shared material is the paper's, each question saying whether it uses it or it only
  sets the scene.
- **Multiple choice is answered on the question.** Unlettered tick boxes keep their boxes.
- **Geography's OS maps:** one large image on the site; beside a built paper a separate PDF at printed size, never with
  the A4 documents.
- **Choices of whole questions are not modelled:** a learner picks by filtering, and the choice is not remembered.
- **Answers that date:** every year stays; the classification flags a question a learner should no longer rely on, and
  the site shows the note (`dated`, `dated_note`).
- **Physical Education's Section 2** (2019 on, a personal development plan) is left out. Earlier papers' Section 2
  stays.
- **A material and its question:** the model says `uses`, `helps` or `context`, reading the scheme's answer too. `helps`
  opens the material, as hiding it would make the question harder than it was, but is no reading part, so a topic drill
  keeps it.
- **Alternatives' labels** stay "(A)" and "(B)".
