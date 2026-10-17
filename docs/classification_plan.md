# Classification: the framework, and how a course is classified

How every question in the bank gets its metadata, for Higher Physics now and for any other SQA course later. Decided
with the user on 2026-10-17: every judged field is made by one model pass from definitions kept in the repository,
checked automatically, and reviewed only where the checks or the model leave doubt; the classification made early in
the project (from text dumps, by one-off passes whose prompts were not kept) is replaced, and serves only as a second
opinion while Higher Physics changes over.

## What a question is labelled with

| Field | For | Made by | Defined in | The site |
|---|---|---|---|---|
| type, marks, parts (labels, marks), answer, also in | question, part | rules (the papers' index: `tools/questions.py`, `marking.py`, `parts.py`) | — | everywhere |
| command words | part, question | rules (`tools/export_site.py`) | the family's command words | Browse |
| topic, and skills | part | model | the course's Topics (skills: its skills topics) | Browse, Practice, the builder |
| kind | part | model | the family's kinds | Browse, the booklets |
| relationships | part | model | the course's Relationships | Browse |
| depends on, and what is given | part | model | `fields.md` | Practice, the builder |
| routine or non-routine | part | model | `fields.md` and the course's Routine | Browse, the builder |
| challenging | part | model | `fields.md` and the course's Challenging | Browse |
| on the course, and a note | question | model | `fields.md` and the course's Topics | Browse ("Current course") |
| unit, topics, kind, relationships, routine, challenging | question | derived from its parts (`fields.md`) | — | Browse |

Retired with this framework: `difficulty`, `simple`, the descriptions (`summary`, `summary_clean`), the variant
families, the old extraction notes.

## Definitions, in two layers

- `shared/classification/fields.md`: what each field means, for every course, and how a question's labels follow
  from its parts'. `shared/classification/kinds/<family>.md`: a subject family's kinds of task (`sciences`: recall,
  formula, graph, calculation, explanation, experimental, open). A family's command words (now the sciences' in
  `tools/export_site.py`, `COMMANDS`, and `site/js/profiles.js`) move beside its kinds when a second family comes.
- `courses/<course>/course.json`: the course's id, name, level, subject and family.
- `courses/<course>/taxonomy.md`: the course's own vocabulary, always in four sections: **Topics** (its units and
  topics from the course specification, and codes for an older course's content no longer on it), **Relationships**
  (the codes of its relationships sheet, `relationships.json` holding each one's LaTeX or words), **Routine or
  non-routine** (what the standard tasks and the steps beyond them look like in this course, with the reports'
  evidence for borderline kinds) and **Challenging** (the guide: what most candidates manage and what only some or a
  few do, and the traps, from the course reports).
- `courses/<course>/reports/` holds the course reports (Qualifications Scotland's examiners' reports), read by hand
  for the guide; `tools/reports.py` reads those that name each part (Higher Physics: 2019, 2022–2025) into
  `course_reports.json`, part by part (the facts only), for the checks.

The model is given all of it (`tools/classify.py`, `system()`), so changing a definition changes the next run; each
run records a hash of what it was given.

## The model pass (`tools/classify.py`)

- One request per question, through the Message Batches API (half price): the question as text (formulas as LaTeX,
  diagrams by their labels, tables row by row, options by letter) and its marking instructions part by part (each
  column read on its own). The answer's schema fixes the vocabulary (topic, kind and relationship codes, on the
  course), so an answer cannot use a code the course does not have.
- Model and effort: Opus 5.5 at high effort. Measured on the Higher Physics test set (2026-10-17): at medium it hardly
  reasoned (about 180 tokens a question) and called too little non-routine; xhigh changed 3 of 238 routine labels and
  9 challenging ones, no closer to the user's labels or the reports, for 45% more output; an image of the printed
  question changed 3 labels in 162 for 40% more cost, so questions go as text.
- The instructions (about 9,000 tokens) are cached for an hour, so a long batch reads them rather than writing them
  again (a 5-minute cache cost the xhigh test most of its price).
- Answers: `courses/<course>/classification/runs.json` (in git: paid for), each run's answers in its record. A
  question answered in part is listed with the command to ask it again (paid).

## Checks, so that the review stays small

All free, in `tools/classify.py report`:
- a relationship tagged on a part is written in that part's marking instructions (they write the relationship first);
  one written in its main method but not tagged is counted too;
- a given value is in the marking instructions' answer to the part it comes from; `depends_on` names earlier parts
  only;
- each paper's shares: non-routine marks (Higher Physics: about a fifth), challenging parts (about a third on a
  modern paper, as the reports find), units;
- challenging against the course reports' results, part by part (`course_reports.json`); routine against the parts
  the reports say were meant to be demanding (`STATED`);
- the maintainer's labels (`review.json`) against the answers;
- Higher Physics only, while it changes over: the old classification beside the new, field by field.

## Review

`tools/devsite/review/routine.html` (served by `tools/serve.py`): each question's original beside the newest runs'
labels and reasons, the course report's result for challenging, and the maintainer's labels (`review.json`
"routine", "challenging"), which win over the model's. It is to show every field, and by default only what the
checks flag or the model was unsure of.

## Storage (with the full run)

`courses/<course>/classification/<paper>.json`, one file per paper: each question's fields and its parts' fields,
made by `tools/classify.py merge` from the rules (the index), the newest model answers and the maintainer's fixes
(fixes always win; a rerun never undoes one). The export reads only these, and `catalogue/`, `parts_meta/` and
`formulas/` go, with `tools/catalogue.py` reading the new files (the converter takes its marks from it).

## Adding a course

1. **Papers.** Its papers and marking instructions in `courses/<course>/papers/`; the index (`tools/words.py`,
   `questions.py`, `marking.py`, `parts.py`), the converter (`tools/convert.py`) and the export
   (`tools/export_site.py`), as for Higher Physics (README, "Running the pipeline").
2. **`course.json`**: its name, level, subject and family. A new family adds
   `shared/classification/kinds/<family>.md` (its kinds of task) and its command words.
3. **Topics**, from the course specification on the subject's page at sqa.org.uk: its units and topics, each with a
   short description of what it covers; for an older course still in the bank, codes for its content no longer on
   the current course. A model may draft them from the specification (paid: with the maintainer's go-ahead); the
   maintainer checks them.
4. **Relationships** (the sciences), from the course's relationships or data sheet: a code for each, with its LaTeX
   as the sheet prints it in `relationships.json`, checked against the sheet by reading it with the converter's maths
   reader and looking at each render beside the sheet.
5. **Course reports**: from the subject's page at sqa.org.uk (the latest years) and the Wayback Machine (older ones;
   see the memory note on where they are) into `courses/<course>/reports/`. `tools/reports.py` reads the years that
   name each part (adjust `READ`); every entry it reads by a rule other than its first word is checked by eye
   (`--show`).
6. **Routine and Challenging sections**: read every report's comments on the question papers and its advice to
   centres, and write down the kinds of task most candidates manage, the kinds only some or a few do and the traps,
   each with the reports' evidence; and what the standard tasks of the course are. A model may draft them from the
   reports (paid); the maintainer reviews them.
7. **A test run** (paid): two or three whole papers, a recent one and an old one, and the questions the reports
   comment on; `tools/classify.py report` and the review page. The maintainer labels the parts where runs or checks
   disagree; the definitions are adjusted (general rules, never a fix for one question) and the test run again.
8. **The full run** (paid), `merge`, the export, the site.

Cost, measured on Higher Physics at high effort: two labels per part on 118 questions, $0.75; every field on the
same 118, $1.06; the whole bank (724 questions, 1,494 parts) about $6.50.

## Higher Physics: where it stands

- Routine and challenging defined and tested (2026-10-17; the review on 8770 with the user's labels).
- The full reclassification test (2026-10-17: 118 questions, 241 parts, every field, $1.06) beside the old
  classification: the same topic on 225 parts, kind 208, relationships 219, depends_on 232, on the course 117 of 118
  questions. Where they differ the new is mostly right: the old copied a question's topic and kind to each of its
  parts, and tagged fewer relationships (tagged and written in the marking instructions: new 51 of 82, none written
  but untagged; old 47 of 72, 4 untagged). The new gave open-ended questions and skills parts their skill instead of
  their content (7 units wrong), missed two "show that" values and a part asking about earlier working in
  depends_on, and was inconsistent at the kinds' formula/calculation and experimental borders. The definitions were
  changed for these (skills beside the topic, depends_on, the kinds' borders); not yet tested.
- Next: the full run (724 questions, with the go-ahead), `merge`, the storage change, the site's switch (routine and
  challenging filters for "Aimed at", `difficulty` gone).
