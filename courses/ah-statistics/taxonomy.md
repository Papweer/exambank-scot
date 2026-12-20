# Advanced Higher Statistics: classification vocabulary

The course's own vocabulary for the classification: its topics, its relationships, and what routine and challenging
look like in it. The fields themselves are defined for every course in `shared/classification/fields.md`, and the
kinds of task are the mathematics family's (`shared/classification/kinds/mathematics.md`);
`docs/courses/classification.md` says how a course is classified. Use the codes exactly.

## Topics
A part's topic is the content its marks test (`DATA`, `INF`, `TEST`); its skills are the `SKILLS` topics it also tests,
and its topic too only when it has no content of its own. A question's unit is the content unit with most of its
marks, `SKILLS` only when it has no content topic.

A part takes the topic of what its marks test, whatever the context:
- the hypotheses, statistic, critical value, conclusion or an assumption of a test take that test's topic, however few
  of them the part asks for: a chi-squared test's degrees of freedom are `TEST.chi_squared`, the common assumption of a
  two-sample t-test `TEST.two_sample`;
- a distribution named and its parameter stated for a following test or probability takes the distribution's topic
  (`DATA.discrete`, `DATA.continuous`) when its marks are for that, and the test's when it is a step of the test;
- a normal probability for a sum or difference of normal variables is `DATA.continuous`; the mean and variance of a
  combination worked alone are `DATA.expectation`;
- a confidence interval for a mean or proportion is `INF.confidence`; a prediction or mean-response interval is
  `INF.prediction`, and the meaning of either stays with that interval;
- a residual plot, a transformation or a coefficient of determination is `INF.correlation`, a least squares line
  `INF.regression`.

The current course is the Advanced Higher Statistics specification valid from session 2022–23 (version 5.0, February
2023), its papers from 2021: Paper 1 (30 marks, 1 hour, a calculator allowed) and Paper 2 (90 marks, 2 hours 45
minutes; 83 in 2021, 80 in the modified 2022 and 2023 papers), with the Statistical Formulae and Tables booklet. Paper
1 is usually one or two long questions on an extract of a report. The CfE AH papers (2016–2019: one paper, 100 marks,
calculators allowed) were set for a course of the same content; their questions are on the course. Old AH Statistics
papers (2005–2015, Section A) are also in the bank and shown with the modern Statistical Formulae and Tables booklet.

### DATA — Data analysis and modelling
- `DATA.eda` — Exploratory data analysis (Exploratory data analysis of univariate data (tables, dot plots, stem-and-leaf diagrams, box plots, data types and methods of collection, outliers and what to do about them))
- `DATA.probability` — Probability (Theoretical and experimental probability (set notation, the addition and multiplication laws, events not mutually exclusive, simulation))
- `DATA.conditional` — Conditional probability (simple conditional probabilities, Bayes' theorem)
- `DATA.random_variables` — Discrete random variables (a probability distribution constructed, its mean and standard deviation, simulation)
- `DATA.expectation` — Expectation and variance (The laws of expectation and variance (E(aX + b), E(X ± Y), V(aX + b), V(X ± Y) for independent variables, SD(aX + bY)))
- `DATA.discrete` — Discrete distributions (uniform, binomial and Poisson probabilities, their means and variances, simulation)
- `DATA.continuous` — Continuous distributions (rectangular probabilities, normal probabilities, the sum or difference of two independent normal variables)
- `DATA.normal_approx` — Normal approximations (The normal approximation to a binomial or Poisson distribution (its conditions and parameters, the continuity correction))

### INF — Statistical inference
- `INF.sampling` — Random sampling methods (a simple random sample; systematic, stratified, cluster; quota and convenience sampling and bias)
- `INF.sampling_distribution` — Sampling distributions (The distribution of sample means and proportions (normal populations, the central limit theorem, standard errors, the sample mean and variance as estimates))
- `INF.confidence` — Confidence intervals (a z-interval, the need for Student's t, the approximate interval for a proportion, a required sample size)
- `INF.control_charts` — Control charts (Shewhart charts for a mean or a proportion, the Western Electric rules, common and special causes, parameters estimated from a sample)
- `INF.regression` — Fitting a linear model (a scatter plot judged, the least squares lines of y on x and x on y, the difference between them)
- `INF.correlation` — Linear association (the product moment correlation coefficient, the coefficient of determination, fitted values and residuals, residual plots, transformations)
- `INF.prediction` — Estimating with bivariate data (reliability, interpolation and extrapolation, a prediction interval, a confidence interval for a mean response)

### TEST — Hypothesis testing
- `TEST.one_sample` — One-sample tests (One-sample tests for a mean or a proportion (z-tests, a t-test, the choice and its assumptions))
- `TEST.two_sample` — Two-sample tests (a paired t-test, z- and t-tests for two means, a z-test for two proportions, the choice and its assumptions)
- `TEST.nonparametric` — Tests for medians (the Wilcoxon signed-rank test, the Mann-Whitney test, a normal approximation, the choice and its assumptions)
- `TEST.chi_squared` — Chi-squared tests (goodness of fit to a discrete distribution, association in a contingency table, small expected frequencies)
- `TEST.bivariate` — Tests on bivariate data (the slope being zero, the population correlation coefficient being zero, their assumptions)

### SKILLS — Skills
Cross-cutting: tested beside a content topic.
- `SKILLS.interpret` — Interpreting a result in context (what a value, an interval, a plot or a conclusion means for the situation, the marks for the words)
- `SKILLS.critique` — Critiquing a study or a method (flaws in a report's design, data or conclusions; whether an assumption holds; what should be done instead)

### OFF — Old course topics
Not on the current course: content older papers had that the current course or the modern Statistical Formulae and
Tables booklet dropped.
- `OFF.other` — Old course topics (content no longer on the current course or needing what only the 2004 Statistical Formulae and Tables booklet printed: a sign test, or the old Mann-Whitney Table 7 of rank-set counts and exact p-values by interpolation where the marking instructions expect a rank-set count fraction rather than a critical value; large-sample Mann-Whitney normal approximations using E(W) and V(W) are on the current course, as are unfamiliar formulae explicitly given in the question)

## Relationships (`formulas`) — which relationships a question needs
Codes are the formulae and tables of the Statistical Formulae and Tables booklet. A part uses one when the candidate
must take it from the booklet for the part's marks, as its marking instructions use it: a table's critical value or
probability, a test statistic, a variance or an interval worked from the booklet's formula. Not one given in the
question, and not a result the booklet leaves out (the laws of expectation and variance, the mean of a sample, Bayes'
theorem, a z-interval): a part needing only those has none. Use the code strings exactly.

Distributions: `binomial`, `poisson`, `discrete-uniform`, `rectangular`, `sample-variance`
Bivariate data: `S-sums`, `correlation-coefficient`, `regression-coefficients`, `sum-of-squared-residuals`, `prediction-interval`, `mean-response-interval`
Test statistics: `z-two-means`, `t-pooled`, `z-two-proportions`, `chi-squared-statistic`, `wilcoxon-normal`, `mann-whitney-normal`, `slope-test`, `correlation-test`
Tables: `binomial-table`, `poisson-table`, `normal-table`, `normal-percentage-points`, `t-table`, `chi-squared-table`, `wilcoxon-table`, `mann-whitney-table`
A part needing none of these has an empty list.

## Routine or non-routine — in Advanced Higher Statistics
Non-routine parts are a minority: about one marked part in eight. Most of each paper is a named procedure carried out
in a practised way, and the words of a conclusion or an assumption are learnt: a context alone does not make a part
non-routine. Paper 1's report extract is read closely, but most of its parts ask for practised critique.

Routine (`true`): the standard method, applied as the course practises it.
- A named test or interval carried out: hypotheses, the statistic, a critical value or p-value, the conclusion in
  context; the assumptions of that test; a confidence interval; a chi-squared test's expected frequencies, degrees of
  freedom and pooling of small cells; a control chart's limits and a Western Electric rule; a least squares line, the
  correlation coefficient, a residual, a prediction interval.
- A distribution's probability by table or formula, the mean and variance of a discrete random variable, the laws of
  expectation and variance, a normal approximation with its continuity correction, conditional probability with a tree
  or a Bayes' calculation.
- The steps such a procedure always takes: a one- or two-tailed choice from the wording, the continuity correction, the
  pooled estimate, stating the distribution with its parameters.
- Practised words: outliers, a sampling method's name and meaning, what a residual plot shows, why the central limit
  theorem applies, what a prediction interval means, a comment on extrapolation.

Non-routine (`false`): the part asks for more than the procedure applied as practised.
- The test or method is the candidate's to choose among several with reasons, the question not naming it, in an
  unusual setting; or an assumption must be reasoned from the data rather than stated.
- A procedure in an unfamiliar form: a sample size from a required interval width, a distribution's parameter found
  from a given probability, a combination of independent variables built from a description, a test on a statistic
  worked backwards.
- A critique of a report's method or conclusion that goes beyond the practised flaws, or an analysis that brings
  several parts of the question together.

## Challenging — in Advanced Higher Statistics
The reports name nearly every part and define "most" (over 70%), "many" (50–69%), "some" (25–49%) and "a few" (under
25%). Challenging is how candidates did, not what the setters meant. The parts fewer than half get right are mostly
words: assumptions, definitions and conclusions phrased precisely.

Not challenging (`false`): what most or many candidates manage, year after year: a probability from a distribution,
the statistic of a named test, a table's critical value, a hypothesis-test calculation (2025 P1 Q1(f)(ii); 2025 P1
Q2(b), (d)).

Challenging (`true`): what fewer than half manage, or the parts a report says many or most did not gain.
- Assumptions: the common assumption of a test (2025 P1 Q1(g)), comments on the validity of assumptions from a
  residual plot (2025 P1 Q2(c)).
- The meaning of an interval, phrased precisely (2025 P1 Q2(f)).
- Degrees of freedom when a parameter is estimated (2025 P1 Q1(e)), a mean rate from a frequency table (2025 P1 Q1(c)),
  a Poisson probability at the tail (2025 P1 Q1(d)).
- Defining a random variable precisely, in context (2025 P1 Q1(a)).
