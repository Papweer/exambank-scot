# The classification

How every question gets its labels: facts from the index, command words by rule, and every judged field from one paid
model pass over definitions in the repository, checked for free against the marking instructions, item statistics and
course reports. A new course's steps: [adding_a_course.md](adding_a_course.md#5-the-classification).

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

The Python tools take `COURSE=<course>`, required.

| Command | What it does | Paid |
|---|---|---|
| `.venv/bin/python tools/classify.py run [ids…] [--papers P…] [--all] [--dry] [--effort E] [--force] [--wait S]` | One Batch API request per question not yet answered or labelled (`--force`: answered ones too), never one in an uncollected batch, after one ordinary request writing the instructions to the cache. Waits up to `--wait` (3600). `--dry` prints the instructions, first question and size, calling nothing | yes, but `--dry` |
| `… classify.py collect BATCH [--wait S]` | A batch submitted before | cache reads only |
| `… classify.py report [--papers P…]` | Shares, checks, disagreements, labels judged wrong | no |
| `… classify.py merge` | The newest answers into `classification/<paper>_paper.json` | no |
| `… classify.py challenging [--apply] [--stats] [--set KEY=yes\|no …] [--keep KEY …]` | Challenging against statistics and reports | no |
| `.venv/bin/python tools/check.py` | The files' consistency; exits 1 on any problem | no |
| `.venv/bin/python tools/reports.py [--show]` | Part-by-part reports into `course_reports.json` | no |
| `.venv/bin/python tools/itemstats.py` | Item statistics into `item_stats.json` | no |

## The fields

| Field | Of | Made by | Used by the site |
|---|---|---|---|
| type, marks, parts | question, part | the index | everywhere |
| answer | question | the index (the key) | Practice, a question's page |
| also in | question | `identical.json` | "Also in …", Years, search |
| command words | part | rules (`commandWords`, `vocabulary.json` `commands`) | Browse |
| `topic`, `skills` | part | the model | Browse, Practice, the builder |
| `kind` | part | the model | Browse, the booklets |
| `relationships` | part | the model | Browse |
| `depends_on`, `given` | part | the model | Practice, the builder |
| `routine` | part | the model | Browse, Practice, the builder |
| `challenging` | part | the model, then statistics and reports | Browse, Practice |
| `on_course`, `course_note` | question | the model | Browse |
| `dated`, `dated_note` | question | the model, where content dates | a note on the question |
| `material` | question or part | the model | the material open beside it, or a closed tab |
| unit, topics, kind, relationships | question | from its parts (`labelsOf`) | Browse |

A course may leave routine and challenging out (`unlabelled`): the model is not asked, `merge` drops them, `report` is
silent, `challenging` refuses, and the site does not offer them.

## Parts and questions

A marked part is what the scheme gives marks to. Multiple choice, or a written question not split, is one part `q`
(`units()`). A part marked with another has no entry. An either/or has its alternatives' parts ("A", "B.ii"), its marks
one's (`alternatives()`).

A question's labels follow from its parts' (`labelsOf`): topics its parts' topics and skills, unit the content unit with
most marks (`SKILLS` only with no other), kind the kind with most, relationships every part's. Routine and challenging
stay the parts' own, unless it is one part. Whether it is on the course is judged whole.

## The definitions

The model is given all of these; each run records a hash (`prompt`).

| File | What it holds |
|---|---|
| `shared/classification/fields.md` | What each field means. Everything after its title goes in the instructions |
| `shared/classification/kinds/<family>.md` | A family's kinds, each ``- `code` — meaning`` |
| `shared/vocabulary.json` `commands` | Each family's command words as `[name, pattern]`, at a sentence's start or after a lead-in (`after`) |
| `site/js/profiles.js` | The site's names for them |
| `courses/<course>/course.json` | Name, family, series |
| `courses/<course>/taxonomy.md` | The course's vocabulary, below |
| `courses/<course>/relationships.json` | Each code as printed: `{"tex": LaTeX}` or `{"text": words}` |

`taxonomy.md` (`tools/taxonomy.py`):

- `## Topics`: `### CODE — Name` units, ``- `UNIT.topic` — Name`` topics; `OFF` for content no longer on the course
  (with `OFF.other`), `SKILLS` for skills beside content.
  - A topic's name is what the site shows (everything before the first bracket): about 30 characters at most, no
    opening "The" or "A" where it reads as well without, and unique in its course, as a chip shows it without its
    unit ("Wartime politics", not "Domestic impact of war: politics"). Before a colon or semicolon is the short name
    on cards and chips, the whole name in the filters ("Motion: equations and graphs"), so what is before one stands
    alone too.
  - The specification's wording goes in the bracket after the name, which the model reads and the site does not.
  - A unit keeps the specification's name here: `context_unit` matches it against a paper's part titles. The site's
    names for it are `course.json`'s `unit_names` (the filters, the start page) and `units_short` (cards, the builder),
    as short as a topic's ("The Russian Revolution, 1894–1921", on a card "Russian Revolution").
- `## Relationships`: ``Group name: `code`, `code` …``, continued on lines starting with a backtick. A group's name has
  no digits.
- `## Routine or non-routine`: standard tasks and the steps beyond, with the reports' evidence.
- `## Challenging`: what most manage, what few do, and the traps.

## How candidates did: reports and statistics

Facts about results, used to check labels; never shown to the model, never their prose.

| File | Made by | What it holds |
|---|---|---|
| `item_stats.json` | `tools/itemstats.py` | `{"<id>:<label>": {year, pct}}`: Section 1's share choosing the key and, from 2022, Section 2's average marks. Some schemes print none |
| `course_reports.json` | `tools/reports.py` | `{"<id>:<label>": [{year, band, list, broad}]}`: `band` "most", "many", "some" or "a few" from the comment's opening; `list` "performed well" or "found demanding"; `broad` when its heading named more than the part |
| `reports/prose.json` | hand | `true` found demanding, `false` did well |
| `reports/intended.json` | hand | What parts were meant to be |
| `reports/dynamicmaths.json` | hand | A check on non-routine share; read by no tool |

From 2022 reports define "most" over 70%, "many" 50-69%, "some" 25-49%, "a few" under 25%. The reader expects headings
naming parts ("Question 2(a)(i)", "Questions 3(a), (b)(ii)") inside "Question paper 1 / 2", "Section 1 / 2" or "Question
paper", stopping at coursework.

## The model pass

`tools/classify.py run` sends one request per question through the Message Batches API (`tools/batches.py`), the key
from `.env`.

- **The questions** are the development export's (convert first), listed by `catalogue()`.
- **A question as text** (`question_text`): source label, series, type, marks; its context and unit by rule
  (`context_unit`); its sheets' words, each cut at `SUPP_TEXT`; sources; stem and parts with labels and marks, formulas
  as `$LaTeX$`, a diagram by its labels, tables by row, a picture as `[picture]`; the marking instructions; the parts to
  label.
- **The instructions** (`system()`): the task, `fields.md`, kinds, Topics, Relationships, the specification's assessed
  content (`reference/course_spec.txt`), Routine, Challenging. About 10,000 to 30,000 tokens. It holds the key areas,
  not the support notes, which also name assessable content.
- **A review** (`run --review --force ids…`): each question also carries its labels and what `check.py` finds wrong,
  answering every field with a `review_note`. `--lean` leaves routine and challenging out, keeping each part's, about
  two fifths smaller.
- **A review answered by its corrections** (`run --review --corrections --force ids…`, lean too): `on_course`,
  `course_note`, `review_note`, and in `changed` only parts it changes, with `KEEP`, "(unchanged)", for a label kept
  (`corrections_schema()`). `collect` lays each on the labels (`corrected()`) and holds back any that does not fit:
  unreadable, a wrong part, a bad code, or `on_course` against its topics as `finding()` holds it. A held answer goes
  under `held`. `held` lists them; `held --accept ids…` takes what fits, `held --drop ids…` leaves its labels. Then
  `merge`.
- **Which questions a review asks** (`select`): older series, those off the course, repeats whose labels disagree
  (`REPEAT`), and a fixed `SAMPLE`; never one labelled by hand or already reviewed.
- **Checking its off-the-course calls** (`offcheck`): each partial or no, the rarer words of its note the specification
  prints, and where: key areas or only support notes.
- **Reading a review run before merging it** (`tools/review_run.py`): `changes` writes the changed questions with a
  tally; `show A B` prints them; each change not taken goes in `<course>-decisions.txt` (`keep`, or `=` a value, with
  its reason); `apply` lays them on the answers, listing any `on_course` its topics contradict, and can run again after
  a merge (`changes` must precede it); then `classify.py merge`, `review_run.py verify`, `check.py`, `export-site`,
  `review_run.py site`.

  What decides them: a part answered from its own graph or table takes its SKILLS topic, but reading a diagram that is
  course content keeps that topic; a part's own skill stays among its skills; kinds by the family's list (a reading and
  one relationship `formula`, several `calculation`; an essay `explanation`, never `open`); off the course only where
  the whole specification, support notes included, does not name it; `on_course` made to match its parts.

  A course with few to review is read by hand: `review_run.py read`, wrong labels fixed in the file with `fixed`,
  `review_run.py done ids…`.
- **The answer's schema** (`schema()`) fixes the vocabulary. A course without `SKILLS` is not asked for skills, nor one
  without relationships. Per part: labels, `depends_on`, `given`, `routine` with `sure` and `why`, `challenging` with
  `challenging_sure` and `challenging_why`; per question `on_course`, `course_note`, and `dated`, `dated_note` where
  content dates.
- **The model** is `claude-sonnet-5-5` (`CLASSIFY_MODEL` names another; `cost()`, `PRICES`), effort `high`, up to 32,000
  output tokens.
- **The cache.** Instructions are cached an hour. One ordinary request writes them first. While waiting, the batch's
  first request is sent every 45 minutes, cut at 16 tokens (`keeper`), so a queued batch does not rewrite them per
  request. Cancelling a queued batch is free for what has not run.
- **The answers** go in `classification/runs.json`: `parts`, the latest per `"<id>:<label>"` and `"<id>"`, and `runs`,
  each record (`batch`, `when`, `model`, `effort`, `prompt`, `questions`, `usage`, `answers`). In git: it was paid for.
  A question answered in part is listed with `run --force ID…`.

## The classification files

`classification/<folder>_<year>_paper.json`, per paper, in order:

```json
{"part": 2, "q": 6, "type": "written", "marks": 8, "on_course": "yes", "course_note": "",
 "parts": [{"label": "a.iii", "marks": 3, "topic": "PW.charged_particles", "skills": [], "kind": "formula",
            "relationships": ["v²=u²+2as"], "depends_on": ["a.ii"],
            "given": "The maximum speed of an electron as it reaches the anode is 2.90 × 10⁷ m s⁻¹.",
            "routine": true, "challenging": false}, …]}
```

- Facts are the index's, written when first indexed.
- `fixed`, on a question or part: fields set by hand, which `merge` never overwrites.
- `identical.json`, `{"merged": {dropped id: kept id}}`: the same question printed again with the same marks and parts,
  by hand, never two of one paper. The newest series' copy is kept.
- Reasons stay in `runs.json`.

`merge` writes the newest answers, leaving facts and `fixed` alone, and lists a part's `SKILLS` topic among its skills.

## Challenging, from the statistics and the reports

A part is challenging under `HARD_PCT`, 50%, of the statistics. Where none, a part the reports name is challenging when
most years say "some" or "a few" (`reported_hard`), else what prose reports say.

After `merge`, `challenging` lists labels they contradict:

- **settled** where statistics measure it, or reports speak of the part alone and agree: `--apply` sets them, adding to
  `fixed`;
- **doubtful** where a heading covered more, years split, or prose differs: `--set KEY=yes|no` or `--keep KEY`;
- left alone: labels in `fixed` (with `--stats`, a label from reports' words gives way to statistics), and kind `open`.

## The checks

All free. `classify.py report`: non-routine share, unsure parts, challenging parts; challenging against statistics and
reports; routine against intended; a tagged relationship written in its part's instructions, and one in the main method
not tagged; a given's number in the answer it depends on; `depends_on` earlier only; labels marked wrong.

`tools/check.py`:

- every relationship code has its entry, and every entry is a code;
- each file holds the index's questions and parts in order, marks adding up;
- every code is the course's, `depends_on` earlier only, no `given` without a dependency, `on_course` as its parts'
  topics say: "no" with every part `OFF`, "partial" with both, "yes" with none, anything but "yes" only with an `OFF`
  topic;
- every kept question labelled;
- every identical copy has its kept copy's facts and is never of one paper. Other wording it does not see: check a new
  merge by eye against the pages.

`.venv/bin/python -m pytest tools/tests`: what a run asks, what `merge` keeps, what `--apply` sets, bands and statistics
on fixtures, and the catalogue and taxonomy against the site export's. No test reaches the Batch API.

## Review and fixes by hand

The review page's **Labels** side ([../converter/6_checks.md](../converter/6_checks.md#the-review-page)) shows labels
beside the original, with reasons and doubts. A wrong label is marked Wrong with a note and fixed in the file, its field
in `fixed`, so no merge undoes it. After any hand change, `check.py`.

A few new or changed parts are labelled by hand the same way. A number needing a batch waits for approval.

## When the index changes a part

Labels key the answers, so `cli.ts index` refuses a changed tree without `--accept-parts`. Afterwards the file's parts
are brought in line by hand, then `check.py`.

## Cost

About a cent a question at batch prices with the instructions cached. Every run's cost prints when collected. Without
the keeper, a queued batch can spend most of its cost rewriting the cache.

## Limits

- Years without a report or statistics keep the model's challenging labels, likely too few.
- Computing Science and the technologies run low on non-routine marks; whether to follow the reports' A-type marks is
  open (by hand, not a run).
- The relationships check finds almost none where the formulae list is never written whole in the schemes: their tagging
  is checked in review only.

## Decisions

- **One model pass, from definitions in the repository.** A definition changes by a general rule, never per question.
- **The classification is the only paid run.** A batch waits for approval once what it depends on is checked. Each
  question is asked once; what a run gets wrong is fixed by hand. Every request goes through the Batch API.
- **Questions go as text.** An image too changed almost nothing for 40% more cost.
- **Effort `high`.** Medium hardly reasoned; xhigh changed little for far more output.
- **Sonnet 5.5 for batch runs.** A trial against Opus 5.5 agreed closely at about a third of the cost. Earlier courses
  keep Opus's labels.
- **Challenging from the statistics first, then the reports' words.**
- **History has neither routine nor challenging.** Every question is a set type answered the same way; how hard one is
  turns on a candidate's knowledge of their topic.
- **Routine only where a course sets unfamiliar problems**: the sciences, mathematics, Computing Science, Engineering
  Science and Electronics. It goes where every question is a set type, or where non-routine would only name a recurring
  type the kind filter finds (Geography, Design and Manufacture, Graphic Communication; their challenging stays). Where
  no statistics exist, challenging needs reports naming most of a paper's questions, and goes where candidates answer by
  option.
- **Engineering Science's and Electronics' routine goes by set tasks**: a set task is routine whether or not its
  question breaks it down, and non-routine is what marks grade A beyond it.
- **Routine follows Dynamic Maths' idea.** A mathematics course aims at its non-routine share, by parts.
- **Reports give facts only:** prose never copied, Qualifications Scotland credited.
