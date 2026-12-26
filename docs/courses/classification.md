# The classification

How every question gets its labels: facts from the index, command words by rule, and every judged field from
Gemini Decision 2 ([decision.md](decision.md)) or by hand, over definitions in the repository, checked against item
statistics and course reports. A new course's steps: [adding_a_course.md](adding_a_course.md#5-the-classification).

Contents:

- [The fields](#the-fields)
- [Parts and questions](#parts-and-questions)
- [The definitions](#the-definitions)
- [How candidates did: reports and statistics](#how-candidates-did-reports-and-statistics)
- [The classification files](#the-classification-files)
- [Challenging, from the statistics and the reports](#challenging-from-the-statistics-and-the-reports)
- [The checks](#the-checks)
- [Review and fixes by hand](#review-and-fixes-by-hand)
- [When the index changes a part](#when-the-index-changes-a-part)

The Python tools take `COURSE=<course>`, required.

| Command | What it does |
|---|---|
| `.venv/bin/python tools/classify.py challenging [--apply] [--stats] [--set KEY=yes\|no …] [--keep KEY …]` | Challenging against statistics and reports |
| `.venv/bin/python tools/check.py` | The files' consistency; exits 1 on any problem |
| `.venv/bin/python tools/reports.py [--show]` | Part-by-part reports into `course_reports.json` |
| `.venv/bin/python tools/itemstats.py` | Item statistics into `item_stats.json` |
| `.venv/bin/python tools/decision.py …` | Gemini Decision 2's labels ([decision.md](decision.md)) |

## The fields

| Field | Of | Made by | Used by the site |
|---|---|---|---|
| type, marks, parts | question, part | the index | everywhere |
| answer | question | the index (the key) | Practice, a question's page |
| also in | question | `identical.json` | "Also in …", Years, search |
| command words | part | rules (`commandWords`, `vocabulary.json` `commands`) | Browse |
| `topic`, `secondary_topics`, `skills` | part | Decision 2 or hand | Browse, Practice, the builder |
| `kind` | part | Decision 2 or hand | Browse, the booklets |
| `relationships` | part | Decision 2 or hand | Browse |
| `depends_on`, `given` | part | Decision 2 or hand | Practice, the builder |
| `challenging` | part | Decision 2 or hand, then statistics and reports | Browse, Practice |
| `on_course` | question | Decision 2 or hand | Browse |
| `course_note` | question | hand | the review page only |
| `dated_note` | question | hand | a note on the question |
| `material` | question or part | Decision 2 or hand | the material open beside it, or a closed tab |
| unit, topics, kind, relationships | question | from its parts (`labelsOf`) | Browse |

Some fields have another name in the exported questions and on the site:

| Classification | Exported question (`meta`) | Browse's address | On the site |
|---|---|---|---|
| `topic`, `secondary_topics`, `skills` | the same on a part, `topics` on a question | `topic` | Unit and topic |
| `kind` | `kind` | `kind` | Question type |
| `relationships` | `formulas` | `rel` | the course's word for them (`rels` in `profiles.js`) |
| `challenging` | `challenging` | `hard` | Difficulty: Challenging or Normal |
| `on_course` | `in_spec` | none | the off-the-course topics |

A course may leave challenging out (`unlabelled`): Decision 2 isn't asked for it, `challenging` refuses,
and the site does not offer it.

## Parts and questions

A marked part is what the scheme gives marks to. Multiple choice, or a written question not split, is one part `q`
(`units()`). A part marked with another has no entry. An either/or has its alternatives' parts ("A", "B.ii"), its marks
one's (`alternatives()`).

A question's labels follow from its parts' (`labelsOf`): topics its parts' main topics, secondary topics and skills, unit the content unit with
most marks (`SKILLS` only with no other), kind the kind with most, relationships every part's. Challenging stays
the parts' own, unless it is one part. Whether it is on the course is judged whole.

## The definitions

What each label means and which codes it takes:

| File | What it holds |
|---|---|
| `shared/classification/fields.md` | What each field means |
| `shared/classification/kinds/<family>.md` | A family's kinds, each ``- `code` — meaning`` |
| `shared/vocabulary.json` `commands` | Each family's command words as `[name, pattern]`, at a sentence's start or after a lead-in (`after`) |
| `site/js/profiles.js` | The site's names for them |
| `courses/<course>/course.json` | Name, family, series |
| `courses/<course>/taxonomy.md` | The course's vocabulary, below |
| `shared/classification/decision.md`, `courses/<course>/decision.md` | Gemini Decision 2's instructions ([decision.md](decision.md#the-prompt)) |
| `courses/<course>/relationships.json` | Each code as printed: `{"tex": LaTeX}` or `{"text": words}` |

`taxonomy.md` (`tools/taxonomy.py`):

- `## Topics`: `### CODE — Name` units, ``- `UNIT.topic` — Name`` topics; `OFF` for content no longer on the course,
  each topic named for what it held (`OFF.other` only where a course has a remainder with no name), and `SKILLS` for
  skills beside content.
  - A topic's name is what the site shows: everything before the first bracket. Before a colon or semicolon is the short
    name on cards and chips, the whole name in the filters.
  - What a topic teaches is in `decision.md`'s `TOPIC LIST`. A bracket after the name, which nothing reads, holds only
    detail that `decision.md` leaves out.
  - A unit keeps the specification's name here: `context_unit` matches it against a paper's part titles. The site's
    names for it are `course.json`'s `unit_names` (the filters, the start page) and `units_short` (cards, the builder),
    as short as a topic's ("The Russian Revolution, 1894–1921", on a card "Russian Revolution").
- `## Relationships`: ``Group name: `code`, `code` …``, continued on lines starting with a backtick. A group's name has
  no digits.
- `## Challenging`: what most manage, what few do, and the traps. For people: no tool reads it.

When a topic, unit, relationship or kind code goes or is renamed, add it to the course's `moved.json` with the codes that
replaced it, or `[]` for none. Shared links, addresses and kept filters then still find the questions. The export stops
until it's there.

## How candidates did: reports and statistics

Facts about results, used to check labels, never their prose.

| File | Made by | What it holds |
|---|---|---|
| `item_stats.json` | `tools/itemstats.py` | `{"<id>:<label>": {year, pct}}`: Section 1's share choosing the key and, from 2022, Section 2's average marks. Some schemes print none |
| `course_reports.json` | `tools/reports.py` | `{"<id>:<label>": [{year, band, list, broad}]}`: `band` "most", "many", "some" or "a few" from the comment's opening; `list` "performed well" or "found demanding"; `broad` when its heading named more than the part |
| `reports/prose.json` | hand | `true` found demanding, `false` did well |

From 2022 reports define "most" over 70%, "many" 50-69%, "some" 25-49%, "a few" under 25%. The reader expects headings
naming parts ("Question 2(a)(i)", "Questions 3(a), (b)(ii)") inside "Question paper 1 / 2", "Section 1 / 2" or "Question
paper", stopping at coursework.

## The classification files

`classification/<folder>_<year>_paper.json`, per paper, in order:

```json
{"part": 2, "q": 6, "type": "written", "marks": 8, "on_course": "yes", "course_note": "",
 "parts": [{"label": "a.iii", "marks": 3, "topic": "PW.charged_particles", "skills": [], "kind": "formula",
            "relationships": ["v²=u²+2as"], "depends_on": ["a.ii"],
            "given": "The maximum speed of an electron as it reaches the anode is 2.90 × 10⁷ m s⁻¹.",
            "challenging": false}, …]}
```

- Facts are the index's, written the first time a question is indexed (a paper bound in later added to its file in
  order), from a paper with no index problems.
- `dated_note`, on a question whose marking instructions rest on something that has changed since (a law replaced,
  dietary advice revised): one short sentence that says what changed.
- `fixed`, on a question or part: fields set by hand, which `decision.py apply` overwrites only with a label chosen by hand
  ([decision.md](decision.md#the-report-escalation-and-applying)).
- `identical.json`, `{"merged": {dropped id: kept id}}`: the same question printed again with the same marks and parts,
  by hand, never two of one paper. The newest series' copy is kept.

## Challenging, from the statistics and the reports

A part is challenging under `HARD_PCT`, 50%, of the statistics. Where none, a part the reports name is challenging when
most years say "some" or "a few" (`reported_hard`), else what prose reports say.

`classify.py challenging` lists labels they contradict:

- **settled** where statistics measure it, or reports speak of the part alone and agree: `--apply` sets them, adding to
  `fixed`;
- **doubtful** where a heading covered more, years split, or prose differs: `--set KEY=yes|no` or `--keep KEY`;
- left alone: labels in `fixed` (with `--stats`, a label from reports' words gives way to statistics), and kind `open`.

## The checks

`tools/check.py`:

- every relationship code has its entry, and every entry is a code;
- each file holds the index's questions and parts in order, marks adding up;
- every code is the course's, `depends_on` earlier only, no `given` without a dependency, `on_course` as its parts'
  topics say: "no" with every part `OFF`, "partial" with both, "yes" with none, anything but "yes" only with an `OFF`
  topic;
- every kept question labelled;
- every identical copy has its kept copy's facts and is never of one paper.

`.venv/bin/python -m pytest tools/tests`: what `challenging --apply` and `decision.py apply` set, what Decision 2 is asked,
bands and statistics on fixtures, and the catalogue and taxonomy against the site export's.

## Review and fixes by hand

The review page's **Labels** side ([../converter/6_checks.md](../converter/6_checks.md#the-review-page)) shows labels
beside the original, with the reports' results. A wrong label is marked Wrong with a note and fixed in the file, its field
in `fixed`, so no later run undoes it. After any hand change, `check.py`.

A few new or changed parts are labelled by hand the same way.

## When the index changes a part

Labels are kept by part, so `cli.ts index` refuses a changed tree without `--accept-parts`. Afterwards the file's parts
are brought in line by hand, then `check.py`.
