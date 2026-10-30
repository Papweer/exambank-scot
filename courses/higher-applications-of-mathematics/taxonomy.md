# Higher Applications of Mathematics: classification vocabulary

The course's own vocabulary for the classification: its topics and what routine and challenging look like in it. The
fields themselves are defined for every course in `shared/classification/fields.md`, and the kinds of task are the
mathematics family's (`shared/classification/kinds/mathematics.md`); `docs/courses/classification.md` says how a
course is classified. Use the codes exactly.

## Topics
A part's topic is the content its marks test (`MOD`, `STAT`, `FIN`, `PLAN`); its skills are the `SKILLS` topics it also
tests, and its topic too only when it has no content of its own. A question's unit is the content unit with most of
its marks, `SKILLS` only when it has no content topic.

Every question is set in a real situation, and many refer to the year's pre-released data booklet: a part takes the
topic of what its marks test, not of its story:
- a calculation with interest, a loan or a savings account is `FIN`, the tax or pay in it `FIN.personal`;
- a hypothesis test's statement, result or interpretation is `STAT.inference`; a diagram or a summary of data
  `STAT.literacy`, a correlation or regression `STAT.regression`, a probability `STAT.probability`;
- an expected cost or value, for a control measure or a decision, is `PLAN.expected_value`; an activity network, its
  times or its critical path `PLAN.networks`;
- a model's units, its limits or a compound measure's error are `MOD.errors`, and a formula or graph used or judged as
  a model `MOD.models`.

The course is the Higher Applications of Mathematics specification valid from session 2023–24 (version 2.0, May 2023).
Its first exam was in 2022: one paper of 65 marks (2 hours 5 minutes, scaled to 80 of 110 for the course award), a
calculator allowed, with a pre-released data booklet new each year. The bank leaves out the three questions each paper
says are completed on software (spreadsheets and R); the rest of each paper is 38 to 43 marks.

### MOD — Mathematical modelling
- `MOD.models` — Modelling a situation (variables, an appropriate form, formulae, graphs and charts; evaluating and interpreting a model's output; suggesting improvements)
- `MOD.errors` — Units, error and tolerance (units of measure and their consistency; the limits of a compound measure such as velocity, density or a journey time; whether a process is within tolerance)

### STAT — Statistics and probability
- `STAT.probability` — Basic probability (tree and Venn diagrams, combined events, tables and graphs)
- `STAT.literacy` — Statistical literacy (types of data, populations and samples, outliers, gathering data; frequency tables, stem-and-leaf diagrams, pie and bar charts, box plots, contingency tables, histograms, misleading graphs; symmetry, normality and skewness; measures of location and dispersion)
- `STAT.regression` — Correlation and linear regression (scatter plots, the slope and intercept, prediction and its accuracy, correlation and Pearson's coefficient, trends and seasonality)
- `STAT.inference` — Data analysis and inference (research questions, hypotheses, confidence intervals, t-tests and paired t-tests, z-tests for two proportions, p-values, errors and confounding variables, interpreting a result against the question)

### FIN — Finance
- `FIN.present_values` — Present and accumulated values (capital and interest, effective rates, rates fixed or varying, different frequencies, single payments and series of payments)
- `FIN.credit` — Credit cards and loans (their purpose, the effective rate, a repayment schedule, revised figures, the risks)
- `FIN.savings` — Savings products (their purpose, saving for a goal, the risks)
- `FIN.insurance` — Insurance (the purpose and the risks of its products)
- `FIN.personal` — Personal financial planning (taxation systems, inflation and purchasing power, strategies and their risks)

### PLAN — Planning and decision making
- `PLAN.networks` — Project planning (activity-on-node networks, PERT charts, early and late times, critical activities and paths, Gantt charts)
- `PLAN.expected_value` — Risk and expected value (the expected value of costs and benefits, a decision from it)

### SKILLS — Skills
Cross-cutting: tested beside a content topic.
- `SKILLS.interpret` — Interpreting a result in its context (what a value, a graph, a p-value or a model means for the situation, in words the part's marks are for)
- `SKILLS.justify` — Justifying a decision or a judgement (a choice, a comparison or a limitation given with its reason)

## Routine or non-routine — in Higher Applications of Mathematics
Non-routine parts are a minority: about one marked part in eight, most of them the last parts of a long question. The
whole course is real contexts: a context alone does not make a part non-routine, and nor does the data booklet's
information. Reasons and interpretations in words are common and mostly learnt forms.

Routine (`true`): the standard method, applied as the course practises it: effective rates and accumulated values,
a repayment schedule's steps, deductions from a salary with the booklet's tax bands, a Venn or tree diagram, a
probability from it, describing a distribution, comparing two distributions, a stated null and alternative hypothesis,
interpreting a p-value by the usual form, a confidence interval's meaning, a correlation's meaning, an activity
network's critical path and least time, an expected cost, the limits of a compound measure, a unit made consistent. A
question broken into steps: each step routine however long the whole.

Non-routine (`false`): the part asks for more than the standard method applied as practised.
- The candidate must find the way: the steps of a finance problem left to them (whether an amount is affordable,
  whether savings keep pace with inflation), or a condition worked backwards (the time that keeps a project on track).
- A model or a graph judged in a way the course does not practise as such: its form chosen from a graph, its limits
  reasoned from the situation.
- Results brought together from the booklet and the question in a way the question does not lay out.

## Challenging — in Higher Applications of Mathematics
The reports name nearly every question and define "most" (over 70%), "many" (50–69%), "some" (25–49%) and "a few"
(under 25%), of the candidates who managed it; "Most candidates did not …" means few did. Challenging is how candidates
did, not what the setters meant.

Not challenging (`false`): what most or many candidates manage, year after year.
- Project planning: completing a PERT chart (2022 Q2(a); 2023 Q2(a); 2024 Q3(a); 2025 Q4(b); 2026 Q2(a)), a critical path
  (2022 Q2(b); 2023 Q6(a); 2025 Q4(a)), a Gantt chart (2022 Q2(c); 2024 Q3(b); 2026 Q2(b)), float time (2023 Q6(b); 2026
  Q2(c)).
- A Venn diagram completed (2024 Q2(a); 2025 Q2(a); 2026 Q4(a)), a probability read from it or a tree (2024 Q2(b); 2026
  Q4(b), Q9(a)(i)).
- Net pay and salaries with the bands given (2022 Q8(a); 2024 Q7(a); 2025 Q3), accumulated balances and effective rates
  (2022 Q4; 2024 Q1(a), Q5(a); 2026 Q1).
- Estimates from a model or a table (2023 Q1, Q10(b)(ii); 2025 Q1), a graph drawn and its relationship named (2025 Q10(a),
  (b)(i)), which graph fits (2025 Q10(c)).

Challenging (`true`): what fewer than half manage.
- Expected value and expected cost (2022 Q8(b); 2024 Q8(b); 2025 Q7(b); 2026 Q9(b)).
- The language of statistics: hypotheses stated (2025 Q9(b)(ii)), a p-value interpreted in context (2025 Q9(b)(iii)), which
  test to use (2022 Q3(c)), an assumption (2022 Q3(d)), the type of data (2023 Q3(a)), the independent variable (2023
  Q10(b)(i)).
- Purchasing power and inflation (2023 Q9), a wage against prices (2023 Q9(c)).
- Whether a claim holds, and why not (2022 Q3(b), Q10(a)); reasoning about a graph of a changing depth (2023 Q10(c)).
- The least or latest time that keeps a project on track (2023 Q2(b); 2024 Q3(c); 2025 Q4(c)).
- Finance worked backwards or from a schedule: a loan schedule (2022 Q1), a deposit from its later value (2023 Q7(b)), a
  salary after several deductions where the order matters (2023 Q4).
