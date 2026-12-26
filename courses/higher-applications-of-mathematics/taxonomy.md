# Higher Applications of Mathematics: classification vocabulary

The course's own vocabulary for the classification: its topics. The fields themselves are defined for every course in
`shared/classification/fields.md`, and the kinds of task are the mathematics family's
(`shared/classification/kinds/mathematics.md`); `docs/courses/classification.md` says how a course is classified. Use
the codes exactly.

## Topics
A part's topic is the content its marks test (`MOD`, `STAT`, `FIN`, `PLAN`). The course has no skills codes, so a
part's skills are always empty: an interpretation or a reason takes the topic of the result it's about. A question's
unit is the unit with most of its marks.

Every question is set in a real situation, and many refer to the year's pre-released data booklet: a part takes the
topic of what its marks test, not of its story:
- a calculation with interest, a loan or a savings account is `FIN`, the tax or pay in it `FIN.personal`;
- a hypothesis test's statement, result or interpretation is `STAT.inference`; a diagram or a summary of data
  `STAT.literacy`, a correlation or regression `STAT.inference`, a probability `STAT.probability`;
- an expected cost or value, for a control measure or a decision, is `PLAN.expected_value`; an activity network, its
  times or its critical path `PLAN.networks`;
- a model's units, its limits, a compound measure's error, and a formula or graph used or judged as a model are
  `MOD.models`.

The course is the Higher Applications of Mathematics specification valid from session 2023–24 (version 2.0, May 2023).
Its first exam was in 2022: one paper of 65 marks (2 hours 5 minutes, scaled to 80 of 110 for the course award), a
calculator allowed, with a pre-released data booklet new each year. The bank leaves out the three questions each paper
says are completed on software (spreadsheets and R); the rest of each paper is 38 to 43 marks.

### MOD — Mathematical modelling
- `MOD.models` — Modelling, units and error

### STAT — Statistics and probability
- `STAT.probability` — Basic probability
- `STAT.literacy` — Statistical literacy
- `STAT.inference` — Regression and data analysis

### FIN — Finance
- `FIN.present_values` — Present and accumulated values
- `FIN.credit` — Loans, credit and savings
- `FIN.insurance` — Insurance
- `FIN.personal` — Personal financial planning

### PLAN — Planning and decision making
- `PLAN.networks` — Project planning
- `PLAN.expected_value` — Risk and expected value
