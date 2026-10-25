# The classification

How every question gets its metadata, for Higher Physics and for any other SQA course: every judged field is made by
one model pass from definitions kept in the repository, checked automatically, and reviewed where the checks or the
model leave doubt (decided with the user, 2026-10-17).

## What a question is labelled with

| Field | For | Made by | Defined in | The site |
|---|---|---|---|---|
| type, marks, parts (labels, marks), answer, also in | question, part | the index (`node pipeline/run/cli.ts index`) and the classification file's facts | — | everywhere |
| command words | part, question | rules (`pipeline/tools/sitequestion.ts`, `shared/vocabulary.json` `commands`) | the family's command words | Browse |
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
  `shared/vocabulary.json` (`commands`: each family's verbs and lead-ins, read by `pipeline/tools/sitequestion.ts`)
  and the site's `profiles.js` (`commands`).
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

## The model pass (`tools/classify.py`; paid)

The classification is the only paid model run. A batch run waits for the maintainer's go-ahead, once everything it
depends on is checked (the vocabulary, the facts, a `--dry` request, a test run's labels); a few new or changed parts
are labelled by hand instead. Every request goes through the Batch API, however long it takes; a run is never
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

The review page's **Labels** side (`tools/devsite/review.html`, `docs/converter.md`) shows each question's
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
`given`, `routine`, `challenging`). A repeat of a question kept elsewhere (`classification/identical.json`: the copy
from the newest series is kept) has its facts only. `merge` writes the newest answers in, the maintainer's labels over them,
and leaves alone every field listed in `fixed` and the facts. The reasons (`why`, `sure`) stay in `runs.json`.
The pipeline reads the facts (its marks) and the export reads the labels, a question's worked out from its parts'.

## Cost

Measured on Higher Physics at high effort: every field on 118 questions, $1.06; the whole course (724 questions,
1,494 parts, two batches after a cache warm-up), $5.62. Every course's cost is in the table below.

## Challenging from the item statistics

The schemes' item statistics (2014-2017 on for multiple choice, 2022-2026 for written parts) measure what the
challenging label means: the share of candidates right, or of the marks gained. Where they and the part-by-part
reports both speak of a part they agree on 92-98% of parts, so `classify.py challenging --apply --stats` takes them
first, then the reports' words. AH Mathematics, Computing Science and the technologies' schemes print none.

## Where each course stands

All sixteen courses are classified and merged, `tools/check.py` clean on each. Each was a test on two or three
papers (a recent one, a prose-report year, an old series), the definitions refined by general rules, then the rest.
"Against the reports" is after the challenging labels the reports or statistics settle were set (each in its part's
`fixed`), open-ended questions aside; the parts kept by hand against them are named in `fixed` too.

| Course | Classified | Questions | Cost | Non-routine marks a paper | Challenging against the reports | Set or kept by hand |
|---|---|---|---|---|---|---|
| Higher Physics | 2026-10-17 | 724 | $5.62 | 9-18% current, 5-10% old, 22-29% Revised | 501 of 505 | 68 set, 4 kept |
| N5 Physics | 2026-10-18 | 429 | $3.82 | 6-15% | 559 of 565 | 120 set, 6 kept |
| AH Physics | 2026-10-18 | 286 | $5.44 | 7-17% current, 0-13% old | 383 of 384 | 33 set, 1 kept |
| AH Mathematics | 2026-10-19 | 346 | $3.43 | 3-17% current (Dynamic Maths' share by parts: ours 13%, theirs 14%) | 196 of 201 | 6 set, 6 kept |
| Higher Chemistry | 2026-10-20 | 923 | $13.42 | 8-14%, 2-10% old | 232 of 232 | 7 set |
| AH Chemistry | 2026-10-20 | 877 | $9.30 | 7-12%, 0-5% old | 553 of 553 | 78 set (statistics) |
| N5 Chemistry | 2026-10-20 | 438 | $4.69 | 6-12% | 529 of 529 | 46 set (statistics) |
| Computing Science (N5, H, AH) | 2026-10-21 | 247, 187, 65 | $7.6 | N5 0-8%, H 0-13%, AH 0-17% | all | each disagreement decided by hand |
| Graphic Communication, Design and Manufacture (N5, H, AH) | 2026-10-22 | 64, 56, 50; 102, 76, 34 | ~$9.3 | 0-20% | all | each disagreement decided by hand |

- Identical copies (a question set again in a later year) are labelled once: Higher Chemistry 132, AH Chemistry 109.
- Off the course: the old series' content no longer taught (old Higher Chemistry 135 questions wholly, old AH
  Chemistry 76, N5 Computing Science 22), each with its note.
- Years without a report (2020, 2026, most old papers) keep the run's challenging labels, which run low against the
  reported years: likely too few.
- Computing and the technologies run low on non-routine marks (their papers spell most tasks out): whether their
  share should follow the SQA's A-type marks instead is open (a relabelling by hand, not a run).
- Open: Higher Physics' 43 split sub-parts' marks unchecked (`docs/known_issues.md`); reports before 2022 for most
  courses (the Wayback Machine was unreachable); the relationships check finds almost none for courses whose
  formulae lists or data booklets are never written whole in the schemes (AH Mathematics, Higher Chemistry), so
  their tagging is checked in the review only.
