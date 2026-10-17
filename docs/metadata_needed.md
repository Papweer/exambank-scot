# Metadata the site needs

What the agreed page designs (`docs/website_design.md`) need from the bank that it lacks, or has in another form.
Until the bank has it, the site (`site/`) runs it on sample data (`site/js/sample.js`, marked "sample" on the page) or
makes it itself. Each entry says what to add, where it goes and what the app does meanwhile. Later rounds add theirs;
remove an entry when the export carries it.

## Browse

- **Routine or non-routine, in place of difficulty** (the user, 2026-10-17, replacing the grade a question is aimed
  at). Whether each marked part is routine (a standard task of the course, in a familiar context, done by a practised
  method) or non-routine (an unfamiliar context or relationship, a method the question does not lay out, ideas
  combined in a new way, open-ended); a question is non-routine if any part is. The catalogue's `difficulty` (1–3,
  `courses/higher-physics/taxonomy.md`) goes, with the index's `difficulty` and the question's `meta.difficulty`.
  Browse filters on it (a main filter), sorts by it and tags each result; the paper builder shows a paper's balance of
  routine and non-routine marks. Nothing published says it per question (SQA's grade A marks are the nearest: about
  30% of a paper, "the level of demand of a question rather than the difficulty candidates may have"), so it comes
  from a model pass over every part (`tools/classify.py`): a test run on a few papers first, reviewed by the user,
  then the course, each with the user's go-ahead. Measured on the way (2026-10-17): the bank's classification alone
  cannot tell it (a part whose task recurs across papers did no better in the course reports than one that does not),
  and a difficulty
  predicted from the course reports' results would be wrong for 4 parts in 10 where no report covers them. Meanwhile:
  sample values shown as the grade aimed at (`gradeOf`, `site/js/sample.js`).
- **Challenging** (the user, 2026-10-17): whether fewer than half of candidates get a marked part right; a question
  is challenging if any part is. A separate filter beside routine or non-routine (two thirds of challenging parts are
  routine tasks). The same model pass labels it from a guide built from the course reports
  (`courses/higher-physics/taxonomy.md`, "Challenging"), checked against the reports' results part by part
  (`course_reports.json`, `tools/reports.py`). Meanwhile: nothing (no stand-in on the site).
- **Nothing for the filters dropped from Browse:** Used before, Your practice, Place in the paper, Data sheet,
  Reading, Number of parts, Context, Kind of drawing, Contains, Maths needed, How candidates did (the user,
  2026-10-17: the course reports' results are not shown).
