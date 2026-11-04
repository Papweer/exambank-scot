# The classification

How every question gets its labels: the facts from the index, the command words by rule, and every judged field (topic,
kind, relationships, routine, challenging…) from one paid model pass over definitions kept in the repository, checked
for free against the marking instructions, the item statistics and the course reports, and reviewed where the checks
or the model leave doubt. The same tools serve every course; a new course's steps are in
[adding_a_course.md](adding_a_course.md#5-the-classification).

Contents:

- [The fields](#the-fields)
- [Parts and questions](#parts-and-questions)
- [The definitions](#the-definitions)
- [How candidates did: reports and statistics](#how-candidates-did-reports-and-statistics)
- [The model pass](#the-model-pass)
- [The classification files](#the-classification-files)
- [Challenging, from the statistics and the reports](#challenging-from-the-statistics-and-the-reports)
- [The checks](#the-checks)
- [Review and fixes by hand](#review-and-fixes-by-hand)
- [When the index changes a part](#when-the-index-changes-a-part)
- [Cost](#cost)
- [Limits](#limits)
- [Decisions](#decisions)

All the Python tools here take the course from `COURSE=<course>` in the environment (`tools/common.py`), required:
without it they stop with a usage line.

| Command | What it does | Paid |
|---|---|---|
| `.venv/bin/python tools/classify.py run [ids…] [--papers P…] [--all] [--dry] [--effort E] [--force] [--wait S]` | One Batch API request per question not yet answered nor labelled in its classification file (by hand or a merge; `--force`: answered ones too), never one in a batch submitted and not collected (named, with its `collect`), the batch's id printed as soon as it is made, its create never sent twice (a lost reply: the batches made since named, nothing resent), after one ordinary request that writes the instructions to the cache; waits up to `--wait` seconds (3600) for the batch, keeping the cache warm. `--dry` prints the instructions, the first question and the run's size, and calls nothing. `--papers` takes source names (`modern_2024_paper`); `--effort` low, medium, high (the default), xhigh or max | yes, but `--dry` |
| `… classify.py collect BATCH [--wait S]` | The answers of a batch submitted before (when `run` stopped waiting) | cache reads only |
| `… classify.py report [--papers P…]` | Each paper's shares, the checks, the disagreements with the reports and statistics, labels judged wrong on the review page | no |
| `… classify.py compare [BATCH BATCH]` | Two runs' answers side by side (the last two by default) | no |
| `… classify.py merge` | The newest answers into `classification/<paper>_paper.json` | no |
| `… classify.py challenging [--apply] [--stats] [--set KEY=yes\|no …] [--keep KEY …]` | The merged challenging labels against the statistics and the reports | no |
| `.venv/bin/python tools/check.py` | The classification files' consistency; exits 1 on any problem | no |
| `.venv/bin/python tools/reports.py [--show]` | The part-by-part course reports into `course_reports.json`; `--show` every entry as read | no |
| `.venv/bin/python tools/itemstats.py` | The schemes' item statistics into `item_stats.json` | no |

## The fields

| Field | Of | Made by | Defined in | Used by the site |
|---|---|---|---|---|
| type, marks, parts (labels, marks) | question, part | the index (`cli.ts index`), as the classification file's facts | — | everywhere |
| answer | question | the index (the key) | — | Practice, a question's page |
| also in | question | `identical.json` | — | Browse's window and a question's page ("Also in …"), the Years filter, search |
| command words | part | rules (`commandWords` in `pipeline/tools/sitequestion.ts`, `shared/vocabulary.json` `commands`) | the family's command words | Browse |
| `topic`, `skills` | part | the model | the course's Topics (skills: its `SKILLS` topics) | Browse, Practice, the builder |
| `kind` | part | the model | the family's kinds | Browse, the booklets |
| `relationships` | part | the model | the course's Relationships | Browse |
| `depends_on`, `given` | part | the model | `fields.md` | Practice, the builder |
| `routine` | part | the model | `fields.md` and the course's Routine | Browse, Practice, the builder |
| `challenging` | part | the model, then the statistics and the reports | `fields.md` and the course's Challenging | Browse, Practice |

A course may leave routine and challenging out (`unlabelled` in its `course.json`, History's both): the model is not
asked for them, `merge` drops them from the classification files (and from `fixed`), `report` says nothing of them,
`compare` and `challenging` refuse, and the site, told by the course's profile, does not offer them.
| `on_course`, `course_note` | question | the model | `fields.md` and the course's Topics | Browse ("Current course") |
| `dated`, `dated_note` | question | the model, in a course whose content dates | `fields.md` | a short note on the question |
| `material`: each material's `uses`, `helps` or `context` | question or part | the model, given the material and the scheme's answer | `fields.md` | the material open beside it, or a closed tab |
| unit, topics, kind, relationships | question | from its parts' (`labelsOf`) | `fields.md` | Browse |

## Parts and questions

A marked part is what the scheme gives marks to. A multiple-choice question, or a written question not split into
parts, is one part labelled `q` (`units()` in `tools/classify.py`); labelled items with no marks of their own leave
the question as `q` too. A part marked with another has no entry. A question a candidate answers one of two ways
("Attempt either A or B") has its alternatives' parts ("A", "B.ii"), each labelled; its marks are one alternative's
(`alternatives()` in `tools/common.py`).

A question's labels follow from its parts' (`labelsOf` in `pipeline/tools/sitequestion.ts`): its topics are its parts'
topics and skills, its unit the content unit with most marks (`SKILLS` only when it has no other), its kind the kind
with most marks, its relationships every part's. Routine and challenging stay the parts' own: Browse finds a question
by its parts and marks the parts that match, Practice shows only those. A question carries them only when it is one
part. Whether a question is on the course is judged for the whole question.

## The definitions

The model is given all of these, so changing one changes the next run's instructions; each run records a hash of
what it was given (`prompt` in its record).

| File | What it holds |
|---|---|
| `shared/classification/fields.md` | What each field means in every course, and how a question's labels follow from its parts'. Everything after its title goes into the instructions |
| `shared/classification/kinds/<family>.md` | A subject family's kinds of task, each a line ``- `code` — meaning``: `sciences` (recall, formula, graph, calculation, explanation, experimental, open), `mathematics` (recall, technique, problem, context, proof, graph, explanation), `computing` (code, design, testing, trace, analysis, calculation, explanation, recall), `technologies` (drawing, reading, procedure, calculation, analysis, explanation, recall), `history`, `geography`, `social`, `business`, `food_textiles`, `expressive` |
| `shared/vocabulary.json` `commands` | Each family's command words as `[name, pattern]`, matched at a sentence's start or after a lead-in (`after`: a clause ending in a comma, "and", "must", "should", "also"; a family's own, mathematics' "to" and "hence") |
| `site/js/profiles.js` | The site's names for a family's command words and kinds |
| `courses/<course>/course.json` | The course's name, family and series ([adding_a_course.md](adding_a_course.md#2-coursejson)) |
| `courses/<course>/taxonomy.md` | The course's own vocabulary, in four `##` sections (below) |
| `courses/<course>/relationships.json` | Each relationship code as its sheet prints it: `{"tex": LaTeX}` or `{"text": words}` |

`taxonomy.md` (read by `tools/taxonomy.py`; the sections by `section()` in `tools/classify.py`):

- `## Topics`: units as `### CODE — Name` headings, each with its topics as ``- `UNIT.topic` — Name`` lines; an `OFF`
  unit for an older course's content no longer on it (with an `OFF.other`), a `SKILLS` unit for the skills a part
  tests beside its content.
- `## Relationships`: groups as ``Group name: `code`, `code` …`` (a group's name letters, spaces, apostrophes, "&"
  and hyphens, no digits), continued on lines starting with a backtick. A course without a relationships sheet has
  none, and is asked for none.
- `## Routine or non-routine`: what the standard tasks and the steps beyond them look like in this course, with the
  reports' evidence.
- `## Challenging`: what most candidates manage, what only some or a few do, and the traps, from the course reports.

## How candidates did: reports and statistics

These are facts about candidates' results, used to check the labels; never shown to the model, and never their
prose: only what they say of each part.

| File | Made by | What it holds |
|---|---|---|
| `item_stats.json` | `tools/itemstats.py` | `{"<id>:<label>": {year, pct}}`: the item statistics the SQA prints after its schemes. Section 1's multiple-choice analysis (the share of candidates choosing the key, from 2014-2017 on) and, from 2022, Section 2's marks data analysis (each part's average mark as a share of its marks; "Q1ciiiA" is part `c.iii.A`). AH Mathematics', Computing Science's and the technologies' schemes print none |
| `course_reports.json` | `tools/reports.py` | `{"<id>:<label>": [{year, band, list, broad}]}` from the reports named in `reports_by_part`: `band` the first of "most", "many", "some", "a few" in the comment's first sentence, or its second where the first only names the task ("Stating a role of Scottish Forestry. Few candidates …", Environmental Science) (turned round where the clause says candidates could not; lowered by a smaller band later in the sentence or in a "However, …" after it); `list` the report's "performed well" or "found demanding"; `broad` when the comment's heading named more than the part |
| `reports/prose.json` | hand | `{"<id>:<label>": true \| false}`: the older prose reports' lists of what candidates found demanding (true) or did well (false) |
| `reports/intended.json` | hand | `{"<id>:<label>": {"routine": …}}`: what the reports say parts were meant to be ("intended to be demanding", a grade A mark; the open-ended questions) |
| `reports/dynamicmaths.json` | hand | AH Mathematics: Dynamic Maths' question bank's own routine or non-routine judgement, a check by hand on the course's non-routine share, read by no tool |

From 2022 the reports define their words: "most" over 70%, "many" 50-69%, "some" 25-49%, "a few" under 25%. Earlier
reports only list what candidates did well and found demanding. The reader expects comments under headings naming one
part or several ("Question 2(a)(i)", "Q5(b)", "Questions 3(a), (b)(ii)") inside "Question paper 1 / 2", N5's
"Section 1 / 2" or AH's one "Question paper", stopping at the coursework's comments.

## The model pass

`tools/classify.py run` sends one request per question through the Message Batches API (`tools/batches.py`, half the
standard price), the key `ANTHROPIC_API_KEY` from `.env`.

- **The questions** are the development export's (`courses/<course>/pipeline/export/q/`: convert the course first),
  listed as the site lists them (`catalogue()` in `tools/common.py`: the classification files, the index files'
  parts and supplementary sheets, identical copies left out).
- **A question as text** (`question_text`): its source label and series, multiple choice or written and its marks;
  its context and the unit it gives by rule, where the index records one (History's "Context: The Wars of
  Independence, 1286–1328. Its unit is WARS: …": `context_unit`, the taxonomy's unit named as the part, else sharing most
  words with the part's and section's titles: the maintainer's decision, units by rule); the words of the supplementary sheets it uses,
  each cut at `SUPP_TEXT` (6,000) characters; the sources it names (`SOURCE A` …, History's); the stem and each part
  with its label and marks, formulas as `$LaTeX$`, a diagram by its labels (`[diagram: …]`), a table row by row,
  options by letter, a picture as `[picture]`; the marking instructions part by part (the multiple-choice key, the
  scheme's column titles); then the parts to label.
- **The instructions** (`system()`): the task, `fields.md`, the family's kinds, the course's Topics, Relationships
  (with each relationship as its sheet prints it), the current specification's assessed content where the course has
  it (`reference/course_spec.txt`: its "Skills, knowledge and understanding for the course assessment", cut from
  `course_spec.pdf` by its contents list; what `on_course` and the `OFF` codes are judged against),
  Routine and Challenging, and how to judge and answer. About 10,000 to 30,000 tokens a course (Higher Physics about
  9,600 without its specification, N5 Computing Science about 19,700). The text holds the key areas, not the course
  support notes, which also name assessable content (Higher Human Biology's lysosomes, under phagocytosis): a review
  run of 2026-11-04 called three questions off for that, put right by hand.
- **A review** (`run --review --force ids…`): each question also carries its labels as they stand (its classification
  file's) and what `tools/check.py` finds wrong with them, to resolve rather than restate, and answers every field
  with a `review_note` saying what it changed and why (kept in the run's answers; `merge` leaves it out). A course
  whose taxonomy has no `OFF` topic is answered `yes` only (the schema). `--lean` leaves routine and challenging out:
  neither shown nor asked, their sections gone from the instructions, and `collect` keeps each part's as its answers
  stand, so its output is about two fifths smaller. Its answer is still the full form, every other label stated. The
  review of the 268 changed 44 challenging and 10 routine labels, every one marked unsure by the model itself: the
  earlier labels were kept (`kept_before` in the run's record; ).
- **A review answered by its corrections** (`run --review --corrections --force ids…`, lean as well): `on_course`
  and `course_note` as they should stand, `review_note`, and in `changed` only the parts it changes, each in the lean
  part's form with `KEEP`, "(unchanged)", for a label it keeps (`["(unchanged)"]` for a list; `corrections_schema()`
  adds it to each enum, so the form is the full one's). A question it finds right costs a few dozen output tokens. An
  answer of corrections alone was tried in the project's early days and the model misused it (the maintainer,
  2026-11-04), so `collect` lays each on the labels as they stand (`corrected()`) and holds back any that does not fit:
  unreadable, a part the question has not or one named twice, "(unchanged)" among a list's other items, a code the
  course has not, a `depends_on` naming a part not before it, or `on_course` against the parts' topics as `finding()`
  holds it. A held answer goes into the run's record under `held`, with what was wrong, and nothing of it into the
  answers. `held` lists them beside the labels as they stand; `held --accept ids…` takes what fits of each (the reader's
  decision: an `on_course` against its topics too), `held --drop ids…` leaves its labels; either moves it to `read`
  with the decision. Then `merge`, as after any run.
- **Which questions a review asks** (`select`): an older series' papers (any folder but the current papers'), those
  not on the course, both copies of a repeat whose labels disagree (words alike over `REPEAT`, 0.9, same type and
  marks: ), and a fixed `SAMPLE` (5%) of the rest, the same each time (by each id's hash), to see what the
  rest would yield; never a question labelled by hand, nor one a review has already asked (each question once).
- **Checking its off-the-course calls** (`offcheck`): each question it answered partial or no, the rarer words of its
  note (one to three times in the whole specification, `course_spec.pdf`) that the specification prints, and where:
  in the key areas the model was given, or only in the course support notes, which also name assessable content. The
  review of the 268 called three questions off for content the support notes name (Higher Human Biology's lysosomes,
  PKU and Huntington's disease); this lists such calls to read, at no cost, instead of the notes in every prompt.
- **Reading a review run before merging it** (`tools/review_run.py`, the maintainer's way since Higher Biology's lean
  review, 2026-11-04): `changes` writes the latest run's changed questions to a work folder with a tally; `show A B`
  prints them, each with its changes, the review's note, the question and its marking instructions; every change is
  read, and each one not taken goes into `<course>-decisions.txt` (`keep` the earlier label, or `=` a value by hand,
  with its reason); `apply` lays them on the latest answers (the run's `kept_before` and `by_hand`) and lists any
  on_course its topics contradict, starting each time from the run's own answers and taking a kept label from the
  snapshot `changes` made, so it can be run again after a merge (`changes` must run before the merge); then `classify.py merge`, `review_run.py verify` (each change the review's or a
  decision), `tools/check.py`, `export-site`, `review_run.py site` (labels only; a moved `manifest.json` restored), and
  the decisions' rows (`audit`) into  What decides them is set out there
  (Higher Biology's section): a part answered from its own graph, table or stem takes its SKILLS topic, but reading a
  diagram that is course content (a phylogenetic tree, a gel, a key) keeps that topic; a part's own skill stays among
  its skills; kinds by the family's list (a reading and one relationship is `formula`, several `calculation`; an essay
  `explanation`, never `open`); off the course only where the whole specification, support notes included, does not
  name it; `on_course` made to match its parts. Higher Biology: 196 changed, 109 kept, 31 by hand; N5 Biology: 14, 9.
  A course with only a few questions to review is read by hand, no run: `review_run.py read` shows `select`'s
  questions with their labels as they stand, a wrong label is put right in the classification file with its field in
  `fixed`, and `review_run.py done ids…` records them as reviewed, so `select` never names them again.
- **The answer's schema** (`schema()`) fixes the vocabulary: a topic, kind or relationship the course does not have
  cannot be answered. A course without `SKILLS` topics is not asked for skills, one without relationships for
  relationships. Per part: the labels, `depends_on`, `given`, `routine` with `sure` and `why`, `challenging` with
  `challenging_sure` and `challenging_why`; per question `on_course` (yes, partial, no) and `course_note`, and where a
  course's content dates `dated` (law, advice or current affairs a learner should no longer rely on, its answers
  written for an earlier year: Modern Studies, Care, Health and Food Technology) with a short `dated_note`.
- **The model** is Sonnet 5.5, `claude-sonnet-5-5`, for every batch run (`CLASSIFY_MODEL` in the environment names
  another, such as `claude-opus-5-5`; `cost()` counts each run at its model's batch prices, `PRICES`), effort `high`,
  up to 32,000 output tokens.
- **The cache.** The instructions are cached for an hour. A batch's requests run side by side, so one ordinary request
  first writes them to the cache. A batch queued past the hour would write them again per request, so while `run` or
  `collect` waits it sends the batch's first request again every 45 minutes, cut at 16 output tokens (`keeper`): a
  cache read, about a cent each time. A batch's counts say nothing until it ends; cancelling a queued batch is free for
  what has not run and returns what has.
- **The answers** go in `courses/<course>/classification/runs.json`: `parts`, the latest answer for each
  `"<id>:<label>"` (and each question's own under `"<id>"`), and `runs`, each run's record (`batch`, `when`, `model`,
  `effort`, `prompt`, `questions`, `usage`, `answers`). It is in git: it was paid for. A question answered in part is
  listed with the command to ask it again (`run --force ID…`).

## The classification files

`courses/<course>/classification/<folder>_<year>_paper.json`, one per paper, its questions in the paper's order:

```json
{"part": 2, "q": 6, "type": "written", "marks": 8, "on_course": "yes", "course_note": "",
 "parts": [{"label": "a.iii", "marks": 3, "topic": "PW.charged_particles", "skills": [], "kind": "formula",
            "relationships": ["v²=u²+2as"], "depends_on": ["a.ii"],
            "given": "The maximum speed of an electron as it reaches the anode is 2.90 × 10⁷ m s⁻¹.",
            "routine": true, "challenging": false}, …]}
```

- The facts (`part`, `q`, `type`, `marks`, each part's `label` and `marks`) are the index's, written when the paper
  is first indexed ([When the index changes a part](#when-the-index-changes-a-part)).
- `fixed`, on a question or a part: the fields set by hand, which `merge` never overwrites.
- `classification/identical.json`, `{"merged": {dropped id: kept id}}`: questions set again in a later year, written
  by hand: the same question, printed again with the same marks and parts (its wording re-set, its options in another
  order at most), never two of one paper. The newest series' copy is kept (and classified); the others are left out of the catalogue, and the site
  lists their sources in the kept one's `also_in`.
- The reasons (`why`, `sure` and their challenging twins) stay in `runs.json`; the review page shows them.

`classify.py merge` writes the newest answers into each kept question's file, leaving the facts and every field
listed in `fixed` alone, and lists a part's `SKILLS` topic among its skills too (fields.md; `check.py` holds it). The pipeline reads the facts (the marks); `export-site` reads the labels and works out each
question's from its parts'.

## Challenging, from the statistics and the reports

The item statistics measure what the challenging label means (the share of candidates right, or of the marks gained):
a part is challenging under `HARD_PCT`, 50%. Where there are none, a part the part-by-part reports name is challenging
when most of its years say "some" or "a few" (`reported_hard`), else what the prose reports read by hand say.

After `merge`, `classify.py challenging` lists every merged label they contradict:

- **settled** where the statistics measure the part, or the reports speak of the part by itself and agree with each
  other: `--apply` sets them, adding `challenging` to the part's `fixed`;
- **doubtful** where a comment's heading covered more than the part, its years split evenly, or the prose report says
  otherwise: decided by hand with `--set KEY=yes|no`, or `--keep KEY` (the label as it stands, recorded in `fixed`);
- left alone: labels already in `fixed` (with `--stats`, a label fixed from the reports' words gives way to the
  measured statistics), and the open-ended questions' (kind `open`), challenging by every course's guidance.

A course's list ends empty but for the parts named as labelled by hand.

## The checks

All free. `classify.py report`:

- each paper's non-routine share of marks, parts marked unsure, challenging parts;
- challenging against the item statistics (open-ended aside), the part-by-part reports and the prose reports;
  routine against what the reports say parts were intended to be;
- a relationship tagged on a part is written in that part's marking instructions, and one written in its main method
  (before any "Alternative", "OR", "Accept") but not tagged is counted;
- a given's number is in the marking instructions' answer to a part it depends on; `depends_on` names earlier parts
  only;
- the questions whose labels the review page marked wrong.

`tools/check.py`:

- every relationship code has its LaTeX or words in `relationships.json`, and every entry there is a code;
- each paper's file holds the index's questions in its order, each of the type its series gives
  (`is_mcq`), its parts the index's in its order (a multiple-choice question has none), their marks adding up to the
  question's (each alternative's, for a question's alternatives);
- every code one the course has, `depends_on` earlier parts only, no `given` without a part it depends on,
  `on_course` yes, partial or no, and as its parts' topics say: "no" with every labelled part an `OFF` topic, "partial"
  with a marked part off the course and one on it (so a question of one marked part is yes or no), "yes" with no marked
  part off it, anything but "yes" only where the course's taxonomy has an `OFF` topic (: on 2026-11-04 it listed 268 in
  20 courses, which a review run settled, 266 of them, the rest by hand);
- every question the site keeps labelled;
- every identical copy (`identical.json`) has its kept copy's facts (type, marks, its parts and their marks), and is
  never of the same paper (a paper's alternative sections each print it). Other wording or numbers it does not see (the
  index text's are not reliable enough: lines glue numbers, graph labels change order): a new merge is checked by eye
  against the printed pages, as the 371 were in the review (44 were not copies, 2026-10-26).

`.venv/bin/python -m pytest tools/tests` (`test_classification.py`, with the fonts' tests): which questions a run asks
(`to_ask`: never one waiting in a batch not collected, never one answered unless forced), what `merge` keeps (a
maintainer's fixed fields, none of the labels the course leaves out) and `challenging --apply` sets, the reports' bands
and the item statistics as read, all on fixture files; and the catalogue and taxonomy as `tools/common.py` and
`tools/taxonomy.py` build them, against the site export's (`pipeline/tools/export-site.ts`, `tools/tests/site_lists.ts`)
for a few courses: the classification runs before the export, so each language keeps its own, and the test keeps them
one. No test reaches the Batch API.

## Review and fixes by hand

The review page's **Labels** side ([../converter/6_checks.md](../converter/6_checks.md#the-review-page)) shows a
question's labels as the site has them (after `merge` and `export-site`) beside its original: its unit and whether it
is on the course, each part's topic and skills, kind, relationships, routine and challenging with the model's reasons
and doubts and the reports' results. Its Labels filter finds the questions with a part the model was unsure of, those
labelled challenging unlike the reports, and those with no labels yet. A wrong label is marked Wrong with a note (the verdict
`"<id>:labels"` in `review.json`, which `report` lists) and fixed in the question's classification file, the field
named in the question's or part's `fixed`, so no later merge undoes it. After any hand change, `tools/check.py`.

A few new or changed parts are labelled by hand the same way. A number that would need a batch run waits for the
maintainer.

## When the index changes a part

Part labels key the answers (`"<id>:<label>"`), so `cli.ts index` refuses to write a paper whose part trees or
marked labels differ from the committed index's or the classification file's without `--accept-parts`, and lists
them. Facts that differ from the classification file with the same labels (a part's marks) are listed too, never
written. After an accepted change, the classification file's parts are brought in line by hand (labels, marks, the
part's fields), then `tools/check.py`.

## Cost

At batch prices with the instructions cached, about a cent a question: N5 Physics' 429 questions cost $3.82 and AH
Chemistry's 877 $9.29 (`runs.json` usage, at `cost()`). Without the keeper, a batch the queue holds past the cache's
hour writes the instructions again with every request, which can be most of a run's cost (`keeper` in
`tools/classify.py`). Every run's cost is printed when it is collected.

## Limits

- Years without a part-by-part report or item statistics (2020, 2026 for some courses, most old papers) keep the
  model's challenging labels, which run low against the reported years: likely too few.
- Computing Science and the technologies run low on non-routine marks (their papers spell most tasks out); whether
  their share should follow the reports' higher-tariff A-type marks instead is open (a relabelling by hand, not a run).
- The relationships check finds almost none where the formulae list or data booklet is never written whole in the
  schemes (AH Mathematics, Higher Chemistry): their tagging is checked in the review only.
- `merge`, `report`, `compare` and `challenging` read part labels under `"routine"` and `"challenging"` in
  `review.json`, which nothing writes: the review page's verdicts are `"<id>:paper|ms|labels"` only.

## Decisions

- **One model pass, from definitions in the repository**, checked automatically and reviewed where the checks or the
  model leave doubt; a definition changed by a general rule, never per question.
- **The classification is the only paid run.** A batch run waits for the maintainer's go-ahead once everything it
  depends on is checked (the vocabulary, the facts, a `--dry` request, a test run's labels). Each question is asked
  once: the test papers keep their answers, and a run that goes wrong is never run again; what it got wrong is fixed
  by hand. Every request goes through the Batch API, however long it takes.
- **Questions go as text.** An image of the printed question as well changed 3 labels in 162 for 40% more cost.
- **Effort `high`.** Medium hardly reasoned; xhigh changed little for 45% more output.
- **Sonnet 5.5 for batch runs**, from the Biology courses on (the maintainer, 2026-10-28), after a trial that day: 90
  questions (294 parts, one paper of each Biology course) asked of both Opus 5.5 and Sonnet 5.5 at effort `high`.
  They agreed on 86-89% of topics (units 88-95%), 88-96% of kinds, 96-100% of dependencies, 93-97% of routine labels
  and 83-93% of challenging ones; against the item statistics both labelled challenging alike (70.7% and 70.1%). Of
  the 37 topic disagreements, checked one by one, Sonnet was better on 16 and Opus on 11 (10 either way), with two
  clear errors of Sonnet's and none of Opus's; Sonnet marked more parts unsure (49 to 33). Sonnet cost $0.46 to
  Opus's $1.26. Both answers are kept in `runs.json`; the courses' labels are Sonnet's. The courses before keep
  Opus's. The Biology courses' old series added later the same day (old and revised Higher Biology and Human Biology,
  old AH Biology with Section C's units) were asked of Sonnet too, as is every course added since (`classify.py`'s
  default).
- **Challenging from the statistics first, then the reports' words.** Where both speak of a part they agree on 92-98%
  of parts. Where the reports' reader misreads a comment, decide comment by comment.
- **History has neither routine nor challenging** (the maintainer, 2026-10-29). Every question is one of a few set
  types (Describe, Explain, How fully, a source's usefulness, Compare, To what extent), answered the same way each time,
  so routine says nothing; how hard one is turns on each candidate's knowledge of their topic, and no statistics give
  it by question. The type and the marks say what a teacher needs. The model's earlier labels stay in `runs.json`.
- **Routine is labelled only where a course sets unfamiliar problems** (the maintainer, 2026-10-30: "be a bit more
  proactive with removing the tag"): the sciences, mathematics, Computing Science, Engineering Science and Electronics,
  where a question either leads the candidate through or leaves them to find the way. It goes (`unlabelled`) where every
  question is one of a few set types, as in History, or where non-routine would only name one recurring question type,
  which the kind filter already finds: Geography's types are fixed, and Design and Manufacture's and Graphic
  Communication's non-routine parts were mostly their high-tariff ergonomics and 3D CAD questions. Their challenging
  labels stay. The courses to come are decided in
  [../../](../../#course-by-course): where no statistics exist,
  challenging needs reports naming most of a paper's questions, and goes where candidates answer by option.
- **Engineering Science's and Electronics' routine goes by set tasks** (2026-10-30): their papers repeat a few set tasks
  (a frame by nodal analysis, a flowchart from a specification, a pneumatic circuit's operation), so a task is routine
  whether or not its question breaks it down, and non-routine is what marks out grade A beyond it. The test batches
  under other wordings ran 36-55% and 0%; the papers they asked are corrected by hand to this one.
- **Routine follows Dynamic Maths' idea** (its question bank's routine and non-routine filter). A mathematics course
  aims its non-routine share at Dynamic Maths', compared by parts, not whole questions; other subjects need not match.
- **Reports give facts only:** their prose is never copied, and Qualifications Scotland is credited.
