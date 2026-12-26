# Advanced Higher Statistics: classification vocabulary

The course's own vocabulary for the classification: its topics and its relationships. The fields themselves are defined
for every course in `shared/classification/fields.md`, and the kinds of task are the mathematics family's
(`shared/classification/kinds/mathematics.md`); `docs/courses/classification.md` says how a course is classified. Use
the codes exactly.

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
- `DATA.eda` — Exploratory data analysis
- `DATA.probability` — Probability
- `DATA.conditional` — Conditional probability
- `DATA.random_variables` — Discrete random variables
- `DATA.expectation` — Expectation and variance
- `DATA.discrete` — Discrete distributions
- `DATA.continuous` — Continuous distributions
- `DATA.normal_approx` — Normal approximations

### INF — Statistical inference
- `INF.sampling` — Random sampling methods
- `INF.sampling_distribution` — Sampling distributions
- `INF.confidence` — Confidence intervals
- `INF.control_charts` — Control charts
- `INF.regression` — Fitting a linear model
- `INF.correlation` — Linear association
- `INF.prediction` — Estimating with bivariate data

### TEST — Hypothesis testing
- `TEST.one_sample` — One-sample tests
- `TEST.two_sample` — Two-sample tests
- `TEST.nonparametric` — Tests for medians
- `TEST.chi_squared` — Chi-squared tests
- `TEST.bivariate` — Tests on bivariate data

### SKILLS — Skills
Cross-cutting: tested beside a content topic.
- `SKILLS.critique` — Critiquing a study or a method

### OFF — Old course topics
Not on the current course: content older papers had that the current course or the modern Statistical Formulae and
Tables booklet dropped.
- `OFF.sign_test` — Sign test
- `OFF.mann_whitney` — Old Mann–Whitney tables
- `OFF.other` — Old course topics (content no longer on the current course or needing what only the 2004 Statistical Formulae and Tables booklet printed: a sign test, or the old Mann-Whitney Table 7 of rank-set counts and exact p-values by interpolation where the marking instructions expect a rank-set count fraction rather than a critical value; large-sample Mann-Whitney normal approximations using E(W) and V(W) are on the current course, as are unfamiliar formulae explicitly given in the question)

## Relationships (`formulas`) — which relationships a question needs
Codes are the formulae of the Statistical Formulae and Tables booklet. A part uses one when the candidate must take it
from the booklet for the part's marks, as its marking instructions use it: a test statistic, a variance or an interval
worked from the booklet's formula. Not one given in the question, and not a result the booklet leaves out (the laws of
expectation and variance, the mean of a sample, Bayes' theorem, a z-interval): a part needing only those has none.

Distributions: `binomial`, `poisson`, `discrete-uniform`, `rectangular`, `sample-variance`
Bivariate data: `S-sums`, `correlation-coefficient`, `regression-coefficients`, `sum-of-squared-residuals`, `prediction-interval`, `mean-response-interval`
Test statistics: `z-two-means`, `t-pooled`, `z-two-proportions`, `chi-squared-statistic`, `wilcoxon-normal`, `mann-whitney-normal`, `slope-test`, `correlation-test`
