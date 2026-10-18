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
- The instructions (about 9,500 tokens) are cached for an hour. A batch's requests run side by side, so before each
  batch one ordinary request writes them to the cache; without it most requests wrote them again ($4.40 of a $5.37
  test).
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
- challenging against the course reports' results, part by part, and against the prose reports read by hand
  (`reports/prose.json`); routine against what the reports say parts were intended to be (`reports/intended.json`);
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
