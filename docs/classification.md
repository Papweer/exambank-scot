# The classification

How every question gets its metadata, for Higher Physics and for any other SQA course: every judged field is made by
one model pass from definitions kept in the repository, checked automatically, and reviewed where the checks or the
model leave doubt (decided with the user, 2026-10-17).

## What a question is labelled with

| Field | For | Made by | Defined in | The site |
|---|---|---|---|---|
| type, marks, parts (labels, marks), answer, also in | question, part | the papers' indexes (`tools/questions.py`, `marking.py`, `parts.py`) and the classification file's facts | — | everywhere |
| command words | part, question | rules (`tools/export_site.py`, `COMMANDS`) | the family's command words | Browse |
| topic, and skills | part | model | the course's Topics (skills: its `SKILLS` topics) | Browse, Practice, the builder |
| kind | part | model | the family's kinds | Browse, the booklets |
| relationships | part | model | the course's Relationships | Browse |
| depends on, and what is given | part | model | `fields.md` | Practice, the builder |
| routine or non-routine | part | model | `fields.md` and the course's Routine | Browse, Practice, the builder |
| challenging | part | model | `fields.md` and the course's Challenging | Browse, Practice |
| on the course, and a note | question | model | `fields.md` and the course's Topics | Browse ("Current course") |
| unit, topics, kind, relationships | question | derived from its parts' (`fields.md`) | — | Browse |

Routine and challenging are labels of parts, never of questions: Browse finds a question by its parts and marks the
parts that match, Practice shows only those. A question carries them only when it is one part.

## Definitions, in two layers

- `shared/classification/fields.md`: what each field means, for every course, and how a question's labels follow
  from its parts'. `shared/classification/kinds/<family>.md`: a subject family's kinds of task (`sciences`: recall,
  formula, graph, calculation, explanation, experimental, open). A family's command words are in
  `tools/export_site.py` (`COMMANDS`) and the site's `profiles.js` (`commands`); they move beside the kinds when a
  second family comes.
- `courses/<course>/course.json`: the course's id, name, level, subject and family (and its series and other facts:
  `docs/adding_a_course.md`).
- `courses/<course>/taxonomy.md`: the course's own vocabulary, in four sections: **Topics** (its units, each a `###
  CODE — Name` heading, and topics from the course specification; codes for an older course's content no longer on
  it; a `SKILLS` unit for the skills a part tests beside its content), **Relationships** (the codes of its
  relationships sheet; `relationships.json` holds each one's LaTeX or words), **Routine or non-routine** (what the
  standard tasks and the steps beyond them look like in this course, with the reports' evidence) and **Challenging**
  (what most candidates manage, what only some or a few do, and the traps, from the course reports). `tools/taxonomy.py`
  reads it.
- `courses/<course>/reports/`: the course reports (Qualifications Scotland's examiners' reports), read by hand for the
  guide. `tools/reports.py` reads those that name each part (course.json `reports_by_part`) into
  `course_reports.json`, part by part, the facts only; the older prose reports' lists of questions done well and found
  demanding are read by hand into `reports/prose.json` (`{"<id>:<label>": challenging or not}`); `reports/intended.json`
  holds what the reports say parts were intended to be (demanding, a grade A mark), a check on the answers.

The model is given all of it (`tools/classify.py`, `system()`), so changing a definition changes the next run; each
run records a hash of what it was given.

## The model pass (`tools/classify.py`; paid: within the maintainer's budget)

Paid runs go ahead without asking within the budget the maintainer set (about $150 from 2026-10-18,
`docs/subjects.md`, decision 7), once everything they depend on is checked (the vocabulary, the facts, a `--dry`
request, a test run's labels). Every request goes through the Batch API, however long it takes; a run is never
repeated: what it got wrong is fixed by hand in the classification files. Each run's cost is reported.


- One request per question through the Message Batches API (half price): the question as text (formulas as LaTeX,
  diagrams by their labels, tables row by row, options by letter) and its marking instructions part by part. The
  answer's schema fixes the vocabulary, so an answer cannot use a code the course does not have.
- Opus 5.5 at high effort (medium hardly reasoned; xhigh changed little for 45% more output; an image of the printed
  question changed 3 labels in 162 for 40% more cost, so questions go as text).
- The instructions (about 9,500 tokens; Higher Chemistry's 14,800) are cached for an hour. A batch's requests run
  side by side, so before each batch one ordinary request writes them to the cache; without it most requests wrote
  them again ($4.40 of a $5.37 test). The warm-up lasts an hour only: a batch the queue holds longer writes them again
  per request (Higher Chemistry's test, 2026-10-20: queued over an hour, 87 questions $5.69, $4.92 of it cache
  writes). A batch's counts stay at "processing" until it ends, so whether it has started cannot be told; cancelling
  is free for what has not run and returns what has. So while `run` or `collect` waits, it keeps the cache warm: the
  batch's first request again, cut at 16 output tokens, every 45 minutes (a cache read, $0.0093, about a cent an hour;
  the maintainer's go-ahead, 2026-10-20).
- Answers: `courses/<course>/classification/runs.json` (kept: paid for), each run's answers in its record. A question
  answered in part is listed with the command to ask it again.

```
.venv/bin/python tools/classify.py run [ids…] [--papers P…] [--all] [--dry]   the pass (--dry: the first request and the size)
.venv/bin/python tools/classify.py collect BATCH      a batch submitted before
.venv/bin/python tools/classify.py report [--papers P…]   the answers' shares, checks and disagreements (free)
.venv/bin/python tools/classify.py compare [BATCH BATCH]  two runs side by side
.venv/bin/python tools/classify.py merge              the newest answers into classification/<paper>.json
.venv/bin/python tools/classify.py challenging [--apply] [--set KEY=yes|no …] [--keep KEY …]   against the reports
.venv/bin/python tools/check.py                       the classification files' consistency
```

## Checks, so that the review stays small

All free, in `classify.py report`:
- a relationship tagged on a part is written in that part's marking instructions (and one written in its main method
  but not tagged is counted);
- one of a given's numbers is in the marking instructions' answer to a part it comes from; `depends_on` names earlier
  parts only;
- each paper's shares: non-routine marks (Higher Physics: about a fifth at most), challenging parts, units;
- challenging against the item statistics the SQA prints after each marking scheme (`item_stats.json`, by
  `tools/itemstats.py`: Section 1's multiple-choice analysis, each option's share, from 2014-2017 on; Section 2's marks
  data, each part's average mark as a share of its marks, 2022-2026), a part challenging when its share is under 50%;
  against the course reports' results, part by part, where there are no statistics; and against the prose reports
  read by hand (`reports/prose.json`); routine against what the reports say parts were intended to be
  (`reports/intended.json`);
- the maintainer's labels (`review.json`) against the answers, and the questions whose labels the review page marked
  wrong.

`tools/check.py` checks the classification files: every question of the index, in its order, with its type; the parts
those of the parts index, their marks adding up to the question's; every code one the course has; `depends_on`
earlier parts; no given without a part it depends on; every question the site keeps labelled.

## Review

The review page's **Labels** side (`tools/devsite/review.html`, `docs/converter.md`, "Review") shows each question's
labels beside its original, with the model's reasons and doubts and the course reports' results; its Labels filter finds
the parts the model was unsure of, those labelled unlike the reports, and questions not labelled yet. A wrong label is
marked Wrong with a note (`report` lists them) and fixed in the question's classification file, the field named in the
question's or part's `fixed` so no rerun undoes it. After `merge`, `classify.py challenging` lists every challenging
label the reports contradict about that very part (`course_reports.json` and `reports/prose.json`): those the reports
settle (`--apply` sets them) and the doubtful ones (a heading over several parts, years split, the two kinds of report
disagreeing), decided by hand with `--set KEY=yes|no` or `--keep KEY`; every decision goes in the part's `fixed`, so a
course's list ends empty but for the parts named as labelled by hand. The routine and challenging labels given part by
part while Higher Physics was classified stay in `review.json` ("routine", "challenging"), and `merge` still puts them
over the answers.

## Storage

`courses/<course>/classification/<paper>.json`, one file per paper, its questions in the paper's order: each one's
part, number, type and marks, whether it is on the course (`on_course`, `course_note`), and its marked parts (a
multiple-choice question, or a written one not split into parts, is one part `q`; a part marked with another has no
entry), each with its label, marks and the part fields (`topic`, `skills`, `kind`, `relationships`, `depends_on`,
`given`, `routine`, `challenging`). A repeat of a question kept elsewhere (`catalogue.merge_identical` keeps the copy
from the newest series) has its facts only. `merge` writes the newest answers in, the maintainer's labels over them,
and leaves alone every field listed in `fixed` and the facts. The reasons (`why`, `sure`) stay in `runs.json`.
`tools/catalogue.py` reads the files for the converter (its marks) and the export, and works out a question's labels
from its parts' (`labels()`).

## Cost

Measured on Higher Physics at high effort: every field on 118 questions, $1.06; the whole bank (724 questions, 1,494
parts, two batches after a cache warm-up), $5.62.

## Higher Physics: where it stands

- Classified by the full run (2026-10-17: 724 questions, 1,494 parts), after a test on 118 questions whose faults
  were fixed in the definitions. Merged into `classification/`; the site reads it.
- Against the maintainer: 12 of 13 routine labels. Against the course reports: the run's challenging on 307 of 358
  parts (86%); the reports' statements of intended demand, 9 of 14.
- Challenging set by hand (2026-10-18, as for National 5) on 64 parts where the reports say otherwise about that very
  part, each in its "fixed": 43 from the part-by-part reports (2019, 2022-2025), 21 from the prose reports (2007,
  2015-2018, read part by part), and one more since (2023 P1 Q18, 2026-10-18, when the report reader took a later
  "only some"). Now 357 of 367 against the part-by-part reports (as read since then) and 142 of 143 against the prose
  ones; the old and Revised Highers 2008-2014 have no report and keep the run's labels.
- Non-routine marks: current Higher 9-18% a paper (about 12%, which the user accepted), CfE Higher 12-19%, old Higher
  5-10%, Revised Higher 22-29%. Challenging parts: 21-40% a current or CfE paper.
- Open: the 43 split sub-parts' marks (`docs/known_issues.md`).
- `classify.py challenging` (2026-10-18, with the report reader's later fixes): 3 more parts set from what the reports
  say of them, 4 kept by hand against them (a heading over several parts; "of those who …, most"; "fewer drew …");
  now 501 of 505 against both kinds of report, open-ended questions aside.

## National 5 Physics: where it stands

- Classified 2026-10-18 (429 questions, 858 parts): a test on 2024 and 2016, the challenging guidance refined, then
  the other ten papers ($3.82 in all). Merged; `tools/check.py`: 0 problems.
- Non-routine marks 6-15% a paper; the reports' four statements of intent all agree; one question partly off the
  course (2015 Q10).
- Challenging: the run agreed with the part-by-part reports on 263 of 350 parts (75%: it calls too few parts
  challenging); 116 parts were set by hand from what the reports say about that very part (each in its "fixed"), 69 from
  the part-by-part reports (2019, 2022-2025) and 47 from the prose reports' lists (2014-2018), and one more (2022 P2
  Q1(b)(i), when the reader took a later "only some"). Now 340 of 356, and 225 of 228 against the prose lists. 2020 and
  2026 have no report: their labels are the run's (33% and 35% challenging, against 38-53% in the reported years), so
  likely too few.
- `classify.py challenging` (2026-10-18): 3 more parts set, 6 kept by hand against the reports ("many calculated the
  speed rather than the velocity", a bearing some could not give, a multiple-choice option some added); now 559 of 565
  against both kinds of report, open-ended questions aside.

## Advanced Higher Physics: where it stands

- Classified 2026-10-18 (286 questions, 1,240 parts): a test on 2024, 2016 and old AH 2011 ($0.89), the challenging
  guidance refined (how candidates did, not what the setters meant: the model had carried 2016 Q3(b)'s "anticipated
  to be challenging" over), then the other 19 papers ($4.55; $5.44 in all). Merged; `tools/check.py`: 0 problems.
- Non-routine marks 7-17% a current or CfE paper, 11-14% a Revised AH, 0-13% an old AH (mostly 0-4%: few parts
  needed a step of their own). The reports' 18 statements of intent all agree. Off the course: the old AH's
  relativistic mass and energy, Doppler effect, conductors in fields and quarks, each question's note naming its parts.
- Challenging: the run agreed with the part-by-part reports (2019, 2022-2025) on 247 of 269 parts (92%) and with the
  prose reports (2016-2018 and 2019's comments on the assessment, read by hand: 119 statements) on 107; 33 parts set by
  hand from what the reports say about that very part (each in its "fixed"), 21 and 12. Now 268 of 269 (2022 Q10(c)(iii)
  left: "many" got one mark of its sketch) and 119 of 119. 2020 and 2026 have no report: their labels are the run's (26%
  and 27% challenging, against 37-57% in the reported years), so likely too few; the old and Revised AH (17-32%) have
  none either (the Internet Archive was down when they were looked for: an old AH 2007 report, as Higher has, may be
  there).
- `classify.py challenging`: 383 of 384 against both kinds of report, open-ended questions aside; 2022 Q10(c)(iii)
  kept by hand.

## Advanced Higher Mathematics: where it stands

- Classified 2026-10-19 (346 questions, 609 parts; 7 identical copies labelled once): a test on 2024, CfE 2017 and
  old AH 2015 (161 parts, $0.64), the routine and challenging guidance refined, then the other papers ($2.56), 2019
  again after its formulas were read ($0.21) and two questions re-asked ($0.02): $3.43 in all. Merged;
  `tools/check.py`: 0 problems.
- Non-routine: aimed at Dynamic Maths' share by parts (`reports/dynamicmaths.json`, its own label per question, never
  shown to the model). Over the 626 parts it labels: ours 13%, Dynamic Maths' 14% (current Paper 1 10% against 5%,
  Paper 2 19% against 19%, CfE 14% against 12%, old AH 8% against 15%); on its own units (whole questions, now and
  then a group of parts) 301 of 358 agree. Marks a paper: 3-17% current, 2-9% CfE, 0-17% old AH. The reports'
  statements of intent: 31 of 36 (2022 P2 Q12(c)(ii) said routine, the model non-routine; 2023 P2 Q7(b), Q13 and
  Q14 and 2024 P2 Q15(b) said non-routine, the model routine, each a practised method: the model's labels kept).
- Challenging: the run agreed with the part-by-part reports (2022-2025) on 78 of 87 parts and with the prose reports
  (2017-2019, 2023-2025's comments and old AH 2014, read by hand) on 123 of 126. 6 parts set from the reports
  (`--apply`) and 6 by hand: 2023 P2 Q11(b) (few converted the rate's units), 2024 P2 Q7(b) (few composed the
  expansions) and Q11 (few gave a source set), 2025 P2 Q10 (few factorised fully) and Q11(b) (few kept the exact
  volume) challenging, where the reports say most or many did well yet name the part's own trap; 2025 P2 Q7(b) not
  (the report says it went better). Now 196 of 201 against both kinds of report, open-ended questions aside, the 5
  kept by hand. 2020 is not in the bank (its papers are 2021's); 2016, 2021, 2026 and the old AH but 2014 have no
  report: their labels are the run's (12-22% challenging on the current and CfE papers, 13-42% on the old AH, against
  23-45% in the reported years), so likely too few on the newer ones.
- The formulae list's rows (`relationships.json`) are never written whole in the schemes, so the free check on
  relationships finds none of the 248 tagged; tagging is checked in the review only.

## Challenging from the item statistics (2026-10-20)

The schemes' item statistics measure what the challenging label means: the share of candidates right (a multiple-
choice question) or of the marks gained (a written part). Where they and the part-by-part reports both speak of a part
they agree on 92-98% of parts, their bands within 5 points on about 90% (the differences: the reports describing
partial marks, "some gained 2 marks" on a 3-mark part averaging 60%). So `classify.py challenging` takes them first:
`--apply --stats` set Higher Physics' labels on 37 parts, N5 Physics' on 47, AH Physics' on 46 and Higher Chemistry's
on 66 to what was measured, labels set by hand from the reports' words included (none of the maintainer's own). The
multiple choice of 2014-2019, which has no part-by-part report, is measured for the first time. AH Mathematics' schemes
print no statistics. AH Chemistry's run took them from the start (78 parts set, below).

## Higher Chemistry: where it stands

- Classified 2026-10-20 (923 questions; 1,055 in the 24 papers, 132 of them identical copies labelled once: the 2015
  papers share questions, and Chemistry sets a multiple-choice question again years later, old Higher 2008 Q30 as
  2025 P1 Q23). A test on 2024, CfE 2016 and
  old Higher 2011 (120 questions): its batch queued over an hour after the warm-up, so 87 questions wrote the
  instructions again ($5.69, $4.92 of it cache writes); cancelled, the other 33 sent again ($0.27). The test needed no
  change to the definitions, so the same instructions ran on the other 21 papers (803 questions, $7.46, kept warm:
  no cache writes): $13.42 in all, and about 5 cents of warm-ups. Merged; `tools/check.py`: 0 problems.
- Non-routine marks: current Higher 8-12% a paper, CfE 8-14%, Revised Higher 8-15%, old Higher 2-10%. The reports'
  statements of intent (the open-ended questions they name, `reports/intended.json`): 10 of 10 agree. Off the course:
  135 old Higher questions wholly (nuclear chemistry, electrolysis, polymers, fuels, the Avogadro constant, acids and
  bases as equilibria…), 50 partly, each with its note; one Revised Higher question partly.
- Challenging: the run agreed with the part-by-part reports (2022-2026; Qualifications Scotland's 2026 one too) on
  226 of 233 parts (97%); 7 set from what the reports say about that very part (`--apply`: 2022 P1 Q16 not, "many
  could describe how to fill a burette"; six "some candidates could …" challenging). Now 232 of 232, open-ended
  questions aside. Before 2022 there is no report to be had without the Wayback Machine (`docs/known_issues.md`): the
  labels are the run's, 14-25% challenging on the current and CfE papers and 10-24% on the old and Revised Highers,
  against 26-33% in the reported years, so likely too few.
- The data booklet's relationships are seldom written whole in the schemes: the free check on relationships finds 1
  of the 197 tagged; tagging is checked in the review only.

## AH Chemistry: where it stands

- Classified 2026-10-20 (877 questions; 986 in the 22 papers, 109 identical copies labelled once). A test on 2024,
  CfE 2017 and old AH 2011 (124 questions, $1.21) changed the Challenging section: the item statistics put the line
  lower than the reports' words (a standard-looking part is often under half at Advanced Higher). The other 19 papers
  (763 questions) ran on the changed instructions, queued about five hours behind a busy day and kept warm meanwhile:
  $8.09, $9.30 in all with the warm-ups. Merged; `tools/check.py`: 0 problems.
- Non-routine marks: current AH 7-12% a paper, Revised AH 6-8%, old AH 0-5%. The reports' statements of intent: 23 of
  23 agree. Off the course: 76 old AH questions wholly, each with its note.
- Challenging: `--apply --stats` set 78 parts to what was measured or reported (48 to challenging, 30 not); now 553 of
  553 agree, open-ended questions aside. Challenging shares: 32-42% of parts on the 2022-2026 papers (measured), 22-28%
  on 2016-2020 (the multiple choice measured), 4-21% on the Revised and old papers (the run's alone).

## N5 Chemistry: where it stands

- Classified 2026-10-20 (438 questions; 441 in the 12 papers, 3 identical copies labelled once). A test on 2024 and
  2016 (69 questions, $1.35) needed no change to the definitions; the other 10 papers (373 questions) ran with the same
  instructions, queued about five hours and kept warm: $3.34, $4.69 in all with the test. Merged; `tools/check.py`: 0
  problems.
- Non-routine marks 6-12% a paper. The reports' statements of intent: 11 of 11 agree. Off the course: 3 questions
  (condensation polymers and esters, no longer on it), each with its note.
- Challenging: `--apply --stats` set 46 parts to what was measured or reported (23 each way); the run had agreed with
  the part-by-part reports on 97% of parts. Now 529 of 529 agree, open-ended questions aside. Challenging shares 8-33%
  of parts a paper, the most on 2024-2026.

## Computing Science: where it stands

- Classified 2026-10-21, the first course of the computing family (`shared/classification/kinds/computing.md`: code,
  design, testing, trace, analysis, calculation, explanation, recall). No relationships and no skills topics:
  `classify.py` asks for neither and leaves the relationship sentences out of the instructions. N5 247 questions (248,
  one identical copy labelled once), Higher 187, AH 65 (66). Tests on 2024 and an older paper of each (N5 2016, Higher
  and AH 2017: 89 questions, $1.31), then the rest (410 questions, $5.03): $7.6 in all with the six cache warm-ups.
  Merged; `tools/check.py`: 0 problems in each.
- The three vocabularies were drafted from the specifications, the papers and the 2022-2025 reports (N5's 2016-2019
  too, found through the Internet Archive's lookup), then given one routine principle: a standard algorithm the
  question names or describes, or rules it states, written or designed in context, is routine however many marks it
  carries; a design or program of 4 marks or more worked out from the scenario's own rules, two algorithms combined, an
  unseen task or reasoning beyond a trace is non-routine. The papers spell most tasks out, so non-routine marks run
  low: N5 0-8% a paper (16% in 2025, whose report names three problem-solving parts), Higher 0-13%, AH 0-17% (10-17%
  on 2022-2025), against 10-14% in the other courses. Four parts set by hand by that rule on the test papers (N5 2024
  Q10(d)(i), 2022 Q8(b); Higher 2024 Q7(b), Q9(c)). The reports' statements of intent: N5 12 of 15, Higher 10 of 10,
  AH 9 of 9.
- Challenging: the reports read part by part (`tools/reports.py`; no item statistics in these schemes) agreed with the
  run on 94% (N5), 95% (Higher) and 81% (AH) of the parts they name. The reader misread several comments ("Most
  accessed some marks. Only some accessed the maximum", "Few candidates were able to …" read as most, "Many candidates
  described the code to change instead of …" read as a success): each disagreement was decided by hand from its comment
  (N5 3 set and 8 kept, Higher 1 and 4, AH 8 and 18), so now all agree. Shares: N5 5-28% of parts, Higher 4-33%, AH
  10-61% (the 2022-2023 papers, whose reports found most parts demanding, the highest).
- Off the course: N5 22 questions wholly and 18 in part (the first course's information systems, hardware, networks,
  security and law), Higher 16 and 20 (the CfE course's media, paradigms, RAD, web technologies), AH 13 in part.
- Open: reports before 2022 for Higher and AH (the Wayback Machine was offline), N5's 2016-2019 prose reports not read
  into `reports/prose.json`, no 2026 reports yet; whether the non-routine share should follow the SQA's A-type marks
  (the reports' higher-tariff parts) instead, which would be a relabelling by hand, not a run.

## Graphic Communication and Design and Manufacture: where they stand

- Classified 2026-10-22, the technologies family (`shared/classification/kinds/technologies.md`: drawing, reading,
  procedure, calculation, analysis, explanation, recall; a part fitting two takes the kind most of its marks are for).
  No relationships and no skills topics. Graphic Communication N5 64 questions (465 parts), Higher 56 (404), AH 50
  (269); Design and Manufacture N5 102 (403), Higher 76 (223), AH 34 (107; two of them identical copies, labelled
  once). Supplementary sheets go to the model as their words (`classify.supp_text`), the questions as text.
- Tests on 2024 and an older paper of each (N5 GC and Higher GC 2016, AH GC 2018, N5 D&M 2015, Higher D&M 2016, AH D&M
  2023: 70 questions, $4.72, most of it cache writes of six batches side by side), then the rest (240 questions,
  $4.60: every request read the cache the tests had warmed): about $9.3 with the warm-ups. Merged;
  `tools/check.py`: 0 problems in each.
- One routine principle per subject, the same in its three taxonomies: a drawing standard, view, CAD or DTP technique,
  design element, material, process or learnt account applied to the question's product or layout is routine however
  many marks it carries; the higher-tariff 3D CAD modelling description and the ergonomics or evaluation parts that
  need a link the product does not show are non-routine. Non-routine marks run low, as in Computing Science: N5 GC
  0-20% a paper, Higher GC 0-19%, AH GC 0-20%, N5 D&M 0-17% (mostly 5-6%), Higher D&M 10-19%, AH D&M 0-15%.
- Challenging: no item statistics after these schemes; the reports read part by part (2022-2026, `tools/reports.py`,
  whose reading these reports changed: see `docs/adding_a_course.md`, step 6) and by hand (Higher GC 2023-2026, whose
  reports name parts inside sentences, and Higher D&M 2016 and 2018: `reports/prose.json`). The run agreed with them on
  N5 GC 95% (178 of 187), Higher GC 11 of 14 and 46 of 46 by hand, AH GC 78% (89 of 114), N5 D&M 98%, Higher D&M 96%
  and 36 of 37 by hand, AH D&M 93%. Each disagreement was decided from its comment: N5 GC 2 set and 7 kept, Higher GC 1
  and 2, AH GC 3 and 22 (most of its disagreements the reader's: "Many candidates pointed out errors that were not
  related to British Standards", "Most candidates gave the same response for mpeg and 3gp", read as most managing),
  N5 D&M 0 and 2, Higher D&M 3 and 1, AH D&M 0 and 3; all now agree. Shares: N5 GC 6-35% of parts, Higher GC 12-41%,
  AH GC 9-64%, N5 D&M 3-35%, Higher D&M 25-50%, AH D&M 13-95% (2023, whose report found nearly every part demanding).
- Off the course in part: N5 GC 1 question, AH GC 4, N5 D&M 4, Higher D&M 3.
- AH D&M Section 1 asks about the candidate's own product research and is marked in bands: kept, each part labelled
  as the others from its scheme's bands and what they ask for.
- Open: the reports before 2022 (none found for Graphic Communication; Higher D&M's 2016 and 2018 read), no N5 or AH
  prose reports; whether the non-routine share should follow the SQA's A-type marks.
