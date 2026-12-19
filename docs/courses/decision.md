# Labels from Gemini Decision 2

`tools/decision.py` asks Gemini Decision 2 (`gemini-decision-2`) to label a sample of a course's questions, and
compares its answers with the labels as they stand and with the course reports. It runs beside the recorded model
answers ([classification.md](classification.md)). Nothing reads its answers into the classification files.

It labels topics, kind, the parts depended on, givens and challenging. Relationships and routine aren't asked: their
labels stay as the recorded model answers made them.

Contents:

- [Commands](#commands)
- [Files](#files)
- [The prompt](#the-prompt)
- [What each question asks](#what-each-question-asks)
- [The answers](#the-answers)
- [The report](#the-report)

## Commands

The tool takes `COURSE=<course>`, required. It reads the questions from the pipeline's development export, so run
`node pipeline/run/cli.ts convert` first.

| Command | What it does |
|---|---|
| `.venv/bin/python tools/decision.py sample [--per-paper N] [--old-off N] [--old-on N] [--seed S]` | The first sample (see below) |
| `… decision.py sample --fresh N [--seed S]` | N more questions of each report paper, not yet sampled, scored apart as fresh |
| `… decision.py add ID…` | Questions added to the first sample by hand |
| `… decision.py show ID… [--prompt F]` | The request for those questions, not sent: how many questions it asks, and a few of them |
| `… decision.py run NAME [--batch N] [--prompt F] [--only ID…] [--per-minute T]` | Asks about each sampled question not yet answered, up to N to a request and 1,000 questions asked (the API's limit); answers in `NAME.json` |
| `… decision.py report NAME [--against OTHER]` | Agreement, challenging against the evidence, results by confidence; differences in `NAME.md`; with `--against`, the answers against another run's, part by part |

The first sample takes, from each paper that `course.json` `reports_by_part` lists, N questions of each of its
question papers (4 by default) where some part has evidence. It adds older questions: 8 off the course and 7 on it by
default.

`--prompt` takes a prompt file in place of `decision.md`, such as an earlier version from git.

`run` waits between requests to stay under the free tier's limit of 50,000 input tokens a minute (`--per-minute`),
and waits out a rate-limit error. It saves after each request, so a stopped run carries on where it left off. Give
each run a short timeout and run it again until it's done.

`tools/gemini.py` makes the calls. It reads `GEMINI_API_KEY` from `.env` and never prints it.

## Files

| File | What it holds |
|---|---|
| `courses/<course>/decision.md` | The prompt: the course's definitions for Decision 2 |
| `courses/<course>/classification/decision/sample.json` | `{"first": [ids], "fresh": [ids]}` |
| `courses/<course>/classification/decision/<name>.json` | One run's answers (below) |
| `courses/<course>/classification/decision/<name>.md` | The report's differences, part by part |

## The prompt

The prompt is plain text in sections, each under a heading in capitals. The tool sends the whole prompt, then each
question's text (`classify.question_text`: the question, its marking instructions and its parts), and parses these
sections:

- `TOPIC LIST`: one line for each topic, ``- `CODE`: Name. Teaches …``. The name ends at the first ". ". Every code must
  be in the course's `taxonomy.md`, except `OFF.wording`, which marks older wording.
- `KIND OF TASK`: one line for each kind, ``- `code`: what it is``. Every code must be one of the subject family's
  kinds.

The other sections (`HOW THE QUESTION IS GIVEN`, `TOPICS`, `DEPENDS ON`, `CHALLENGING`) are read by the model only.
A course that leaves challenging out (`course.json` `unlabelled`) isn't asked for it, so its prompt needs no
section for it.

## What each question asks

After the prompt, a line (`LEAD`) says that each question names its question and part, that "Does … need `CODE`?"
asks whether the part needs that topic as `TOPICS` defines, and that the choices' options are `TOPIC LIST`'s and
`KIND OF TASK`'s. A request with several questions (`--batch`) says so too, and puts each under a heading,
`QUESTION n OF N`. Its keys start `qn_`, and its questions name the question: "Does question 3, part (b) need
`ODU.forces`?" For each marked part, the request asks:

| Key | Type | Asks |
|---|---|---|
| `pN_topic` | choice | The main topic, over the topics' names without `OFF.wording` |
| `pN_tI` | yes-or-no | Whether the part needs each topic of the list, `OFF.wording` included |
| `pN_kind` | choice | The kind of task |
| `pN_dI` | yes-or-no | Whether the part depends on each earlier part |
| `pN_given` | yes-or-no | Whether the part's current given is correct and complete (only a part with a given) |
| `pN_challenging` | yes-or-no | Challenging |

Decision 2 can't write text, so it checks the current given rather than writing one.

The questions are short, because the prompt's sections hold the definitions. A choice's options are short names: a
topic's name, and a kind's first clause.

A question of the newest series (the first in `course.json` `series`) is asked about no `OFF` topic, `OFF.wording`
included, since its paper was set for the current course. A course whose newest series takes in content its
specification has since dropped needs that changed.

A request's input tokens are about 0.22 a character of its input (the prompt and the questions' text) and 0.36 a
character of its questions. So the questions set most of the cost: each topic and earlier part adds one for each part. A batch shares the prompt between its questions.

## The answers

`<name>.json` is `{"<id>": {"answer", "usage", "seconds", "prompt", "batch", "position", "of"}}`. `prompt` is
the first 12 characters of the prompt's SHA-256, `batch` the run's `--batch`, and `position` and `of` the question's
place in its request. `usage` is the whole request's. `run` stops if a name's
answers were asked another way, so one name is one prompt and one batch size.

An answer has `on_course` and its `parts`. Each part has:

- `topic`: the main topic, the choice's answer;
- `topics`: the main topic first, then every other topic at 0.5 or more;
- `kind`, `depends_on` and `challenging`, each at 0.5 or more;
- `<field>_probs`: the probabilities (a choice's three highest, a yes-or-no list's at 0.05 or more), and
  `challenging_p` and `given_p`.

Answers from earlier versions of the tool may also have `relationships` and `routine`, which the report still
compares.

`on_course` follows from the parts: `no` when every part has an `OFF` topic, `partial` when some do, otherwise `yes`.
An older wording part (`OFF.wording`) is off the course with its real topic kept.

## The report

`report` compares each answer with the classification files:

- `topics` against the current `topic` and `skills`, leaving out `OFF.wording`;
- `challenging` against the evidence that `classify.reports_say` settles (the item statistics first, then the reports),
  leaving out parts whose report heading covers others. It scores the current labels and the earlier model's answers
  (`runs.json`) on the same parts, and the first sample apart from the fresh questions.

With `--against`, it compares the answers part by part with another run's: the fields that differ, how far
challenging moved, the confident flips, and agreement by place in the request (its first, middle and last third).

It lists the parts with two or more topics and those at 0.15 or more for older wording, and it prints the challenging
results by Decision 2's confidence and the input tokens a question.
