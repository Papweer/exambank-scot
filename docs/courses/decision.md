# Labels from Gemini Decision 2

`tools/decision.py` asks Gemini Decision 2 (`gemini-decision-2`) to label a course's questions, scores the answers
against existing labels and course reports, builds an escalation list for parts needing text generation or review, and
can apply non-fixed changes to the classification files ([classification.md](classification.md)). Prompt assembly and
vocabulary parsing live in `tools/decision_prompt.py`; sampling, reporting, escalation and applying live in
`tools/decision_eval.py`.

It labels topics (main topic, skills and secondary topics), kind, relationships (where the course lists them), the
parts depended on, existing givens, material (where configured) and challenging (for parts with no label yet).

Contents:

- [Commands](#commands)
- [Files](#files)
- [The prompt](#the-prompt)
- [What each question asks](#what-each-question-asks)
- [The answers](#the-answers)
- [The report, escalation and applying](#the-report-escalation-and-applying)

## Commands

The tool takes `COURSE=<course>`, required. It reads the questions from the pipeline's development export, so run
`node pipeline/run/cli.ts convert` first.

| Command | What it does |
|---|---|
| `.venv/bin/python tools/decision.py prompt [--prompt F] [--out FILE] [--no-topic]` | Prints or writes the assembled prompt |
| `… decision.py sample [--per-paper N] [--old-off N] [--old-on N] [--seed S]` | The first sample (see below) |
| `… decision.py sample --fresh N [--seed S]` | N more questions of each report paper, not yet sampled, scored apart as fresh |
| `… decision.py add ID…` | Questions added to the first sample by hand |
| `… decision.py show ID… [--prompt F] [--no-topic]` | The Pass 1 request for those questions, not sent: ask counts and a few asks |
| `… decision.py run NAME [--all] [--unlabelled] [--batch N] [--prompt F] [--only ID…] [--paid] [--per-minute T] [--no-pass2] [--no-topic]` | Runs Pass 1 and automatic Pass 2 across sampled questions (or every kept question with `--all`, or only those missing `on_course`, `topic` or `kind` with `--unlabelled`), packed up to N questions, 1,000 asks and (on free runs) 44,000 estimated input tokens per request; answers in `NAME.json` |
| `… decision.py report NAME [--against OTHER] [--challenging-threshold T]` | Agreement, off-course leaks, challenging confusion matrix (precision, recall, F1, always-no baseline) split by first/fresh, probability calibration bands, best F1 threshold, and token cost; differences in `NAME.md` |
| `… decision.py escalate NAME [--out FILE]` | Writes the Stage 3 escalation manifest (`NAME-escalate.json`): missing/rejected givens, high-confidence `fixed` conflicts (excluding `challenging`) and low-confidence calls |
| `… decision.py diff NAME [--challenging-threshold T]` | Dry-run summary of what `apply` would change in `*_paper.json`, what `fixed` keeps and any off-course leaks |
| `… decision.py apply NAME [--write] [--challenging-threshold T]` | Dry-run without `--write`; with `--write`, records the run in `runs.json` and updates non-`fixed` fields in `*_paper.json` |

The first sample takes, from each paper that `course.json` `reports_by_part` lists, N questions of each question paper
(4 by default) where some part has evidence, plus older questions (8 off the course and 7 on it by default). On
unclassified courses or courses without part-by-part reports, it samples N questions per paper from the catalogue.

`--prompt` takes a prompt file verbatim in place of the assembled prompt. `--no-topic` omits `TOPICS` and `TOPIC LIST`
so Pass 1 asks only `kind`, `depends_on` and any other configured fields (used when topics come from deterministic
rules or map directly from `kind`).

`tools/gemini.py` makes the API calls. Free runs (the default) read `GEMINI_API_KEY` from `.env` and throttle to
50,000 input tokens a minute. `--paid` reads `GEMINI_API_KEY_PAID` and defaults to 1,000,000 input tokens a minute.
Neither key is ever printed. `run` waits out 429/5xx errors and saves after each request, so a stopped run resumes
where it left off.

## Files

| File | What it holds |
|---|---|
| `shared/classification/decision.md` | The instructions every course shares |
| `shared/classification/decision/<family>.md` | A family's instructions, where its courses share them |
| `courses/<course>/decision.md` | The course's own instructions |
| `courses/<course>/classification/decision/sample.json` | `{"first": [ids], "fresh": [ids]}` |
| `courses/<course>/classification/decision/<name>.json` | One run's Pass 1 and Pass 2 answers |
| `courses/<course>/classification/decision/<name>.md` | The report's differences, part by part |
| `courses/<course>/classification/decision/<name>-escalate.json` | Items needing text generation or review |

## The prompt

`assemble_prompt()` puts together the instructions every course shares, the course's own under the same headings, and
the lists kept elsewhere:

| Section | Shared part | The course's part |
|---|---|---|
| Introduction, `HOW THE QUESTION IS GIVEN` | `shared/classification/decision.md` | none |
| `TOPICS` | `TOPICS`, with `SKILLS TOPICS` and `OFF TOPICS` where the course has such topics | What a pupil already knows, boundaries between topics, exceptions |
| `TOPIC LIST` | none | What each topic teaches; its unit and name come from `taxonomy.md` |
| `KIND OF TASK` | "Kind" in `shared/classification/fields.md`, then `shared/classification/kinds/<family>.md` | The course's own rules, if any |
| `RELATIONSHIPS` | `fields.md` | `taxonomy.md`'s list, only where the course has one. A code that shows no formula and has no note takes its printed one from `relationships.json` |
| `DEPENDS ON` | `shared/classification/decision.md` | none |
| `MATERIAL` | `fields.md`, only when `course.json` sets `"materials": true` | none |
| `CHALLENGING` | `CHALLENGING`, only when some part has no `challenging` label, and never when `"challenging"` is in `unlabelled` | The kinds of task that usually are and aren't |

The introduction says that a course's own rule wins where it disagrees with the shared one.

A course's part is `courses/<course>/decision.md`. A family whose courses share theirs has one file,
`shared/classification/decision/<family>.md`, used for each of its courses with no `decision.md`.

The file has only the headings `TOPICS`, `TOPIC LIST`, `KIND OF TASK` and `CHALLENGING`, in capitals on a line of their
own with a blank line after. `TOPIC LIST` has a line for every topic in `taxonomy.md`, skills and `OFF` included:

```
- `ELEC.power`: P = E/t, P = IV, the effect of p.d. and resistance on current and power, a fuse's rating.
```

The tool stops at any other heading, at text before the first one, and at a topic that's missing, unknown or listed
twice. `tools/check.py` reports the same.

A question's text names its section, as in `Section: Social influences (SOCIAL)`, only when the course's `TOPICS` mention
the `` `Section` line ``. The section is the one in the paper's index file, and each of the series' `sections` in
`course.json` must start with the code of a unit.

## What each question asks

Requests run in two passes so large taxonomies stay well under the 1,000-ask API cap and never contradict the main
topic choice. `OFF.*` topics are always included whenever `TOPIC LIST` contains them, regardless of series. Before
sending, Decision 2 drops paper-wide `principle:*` marking grids (keeping a one-line placeholder when a question has no
other marking rows), leaves out a case study that the question's supplementary sheet also holds, collapses repeated
`[diagram]` lines, and prints identical `SOURCE` and `SUPPLEMENTARY SHEETS` blocks once per batch. A tick-box question,
which prints no letters, has each option under the letter its `ticks` give it (`classify.tick_lines()`). A batch
names each question by its paper and number, as its heading prints it ("Higher 2026 Paper 1 Q4, part (b)"). A number of
its own would be confused with the number in the paper.

**Pass 1** asks, for each marked part:

| Key | Type | Asks |
|---|---|---|
| `pN_topic` | choice | Main topic over all `TOPIC LIST` codes (content, skills and `OFF.*`), or the question's unit, `SKILLS.*` and `OFF.*` when `context_unit()` sets the unit by rule. Not asked when only one topic is left: `answer()` fills it in |
| `pN_sI` | yes-or-no | Whether the part needs each `SKILLS.*` topic |
| `pN_extra` | yes-or-no | Gate: whether the part also needs a second non-skill topic (when the course has more than one) |
| `pN_rel` | yes-or-no | Gate: whether the part uses any relationship (only when the prompt has `RELATIONSHIPS`) |
| `pN_kind` | choice | Kind of task |
| `pN_dI` | yes-or-no | Whether the part depends on each earlier part, except between the parts of an either/or question's alternatives (`A` and `B`) |
| `pN_given` | yes-or-no | Whether the part's existing `given` is correct and complete (only when one exists) |
| `pN_material` | choice | `yes` or `no` (only when `materials` is true and the question has a supplementary sheet or a `source:*` piece) |
| `pN_challenging` | yes-or-no | Challenging (only for a part with no label, unless `challenging` is in `unlabelled`) |

**Pass 2** runs automatically inside `run` (unless `--no-pass2` is passed) for every part whose `extra_p >= 0.10`
(`EXTRA_GATE`) or whose main-topic probability is below `0.85` (`TOPIC_SPLIT_GATE`). On Modern Languages
(`family: "languages"`), Pass 2 triggers only when `extra_p >= 0.20` (`LANGUAGES_EXTRA_GATE`) and skips
`TOPIC_SPLIT_GATE`. It names the part's main topic and asks a yes-or-no for every other non-skill topic that Pass 1
offered, then merges any topic at `>= 0.50` into `topics`.

Pass 2 also asks a yes-or-no for every relationship of each part whose `relationships_p >= 0.10`
(`RELATIONSHIP_GATE`), and keeps those at `>= 0.50`. A part below the gate has none. When a question's Pass 2 asks go
over 1,000, its parts are split across requests.

## The answers

`<name>.json` holds `{"<id>": {"answer", "usage", "pass2_usage"?, "seconds", "prompt", "batch", "schema", "position", "of"}}`.
`run` stops if an existing file has a different prompt hash, batch size or schema version.

An answer has `on_course` and `parts`. Each part has:

- `topic` and `topic_probs` (top three);
- `topics` (main topic first, then skills and Pass 2 secondary topics at `>= 0.50`) and `topics_probs` (`>= 0.05`);
- `extra_p` and `extra_checked` (when Pass 2 ran on the part);
- `kind` and `kind_probs`;
- `relationships_p` (when asked), `relationships` and `relationships_probs` (`>= 0.05`, when Pass 2 asked them);
- `depends_on` (links at `>= 0.30`, `DEPENDS_ON_GATE`) and `depends_on_probs`;
- `given_p` (when asked);
- `material` and `material_probs` (when asked);
- `challenging` and `challenging_p` (when asked).

`on_course` follows from the parts' main topics: `no` when every part has an `OFF.*` topic, `partial` when some marked
part does, otherwise `yes`.

## The report, escalation and applying

- `report` compares answers against `classification/*_paper.json` and `classify.reports_say()`. It flags off-course
  leaks (existing `no`/`partial` predicted as `yes`), warns if the run has no `fresh` holdout questions, prints
  confusion matrices (`TP/FP/FN/TN`, precision, recall, F1 and always-no baseline) split between `first` and `fresh`,
  and reports `challenging_p` calibration bands plus the best F1 threshold on `fresh` (or all evidence when no fresh
  split exists). For relationships it also counts the codes in both, only in Decision 2's answers and only in the
  current labels.
- Per-course challenging threshold: `course.json` can set `"challenging_threshold"` (default `0.50`), and
  `--challenging-threshold T` overrides it on `report`, `diff` and `apply` without re-calling the API.
  `apply --write` writes the thresholded boolean into `*_paper.json` and raw `challenging_p` into `runs.json` only where
  a part doesn't already have a `challenging` label.
- `escalate` collects parts needing text generation or review into `<name>-escalate.json`: missing or rejected
  `given` sentences (`given_p < 0.70`), disagreements at `>= 0.90` with
  existing `fixed` labels (excluding `challenging`), and low-confidence calls (`< 0.70` on `topic` or `material`, or `0.30–0.70` on `OFF.*`).
- On Modern Languages (`family: "languages"`), `report`, `escalate`, `diff` and `apply` resolve one topic per reading
  text by summing per-part `topic_probs` across the text (Paper 1 questions sharing a `source:case` piece at Higher and
  Advanced Higher; each question on its own at National 5 and on Paper 2/3 writing) and assigning the winning topic to
  every part in the text. `escalate` flags text-level `low_confidence` when the winning topic's share of summed
  probabilities is below `0.50` (`TEXT_TOPIC_CONFIDENCE`). The raw per-part probabilities stay unchanged in `<name>.json`.
- `<name>-choices.json`, beside the run, holds labels chosen by hand: `{"<question id>:<part label>": {field: value}}`.
  `diff` and `apply` take a chosen value over Decision 2's and over `fixed`, and `apply --write` adds the field to the
  part's `fixed` where the two differ. They stop when a part isn't in the run.
- `diff` and `apply --write` protect every other field listed in `fixed`, leave existing `challenging` labels untouched in
  both `*_paper.json` and `runs.json`, write `topic`, optional `secondary_topics`,
  `skills`, `kind`, `relationships`, `depends_on`, `material` and (for parts without one) `challenging` into
  `*_paper.json` (deriving `on_course` from the resulting part main topics, omitting empty `secondary_topics` and never
  adding `OFF.*` secondary topics), and store Decision 2 answers (including raw probabilities) in
  `classification/runs.json`.
