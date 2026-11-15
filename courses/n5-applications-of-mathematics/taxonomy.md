# National 5 Applications of Mathematics: classification vocabulary

The course's own vocabulary for the classification: its topics, its relationships, and what routine and challenging
look like in it. The fields themselves are defined for every course in `shared/classification/fields.md`, and the
kinds of task are the mathematics family's (`shared/classification/kinds/mathematics.md`);
`docs/courses/classification.md` says how a course is classified. Use the codes exactly.

## Topics
A part's topic is the content its marks test (`NUM`, `FIN`, `STAT`, `MEAS`, `GEO`, `DATA`); its skills are the `SKILLS`
topics it also tests, and its topic too only when it has no content of its own. A question's unit is the content unit
with most of its marks, `SKILLS` only when it has no content topic.

Nearly every part is set in a real situation, so a part takes the topic of what its marks test, not of its story:
- a pay, bonus, loan or savings calculation is `FIN`, whatever the job or shop; the percentage inside it is that
  financial topic, and a percentage or fraction of a quantity with nothing financial is `NUM.percentages`;
- a "best deal" among three products is `FIN.best_deal` even where its marks are for a unit price; a direct or inverse
  proportion with no comparison to make is `NUM.proportion`;
- a time plan or a journey with its time zones is `MEAS.time`, a speed, distance or time calculated alone is
  `NUM.speed`; a precedence table, a critical path or the earliest finish of tasks is `MEAS.precedence`;
- a mean, range or standard deviation calculated is `STAT.statistics`, and the comparison of two sets by them
  `STAT.statistics` too, its words the skill `SKILLS.justify`; a diagram drawn from data is `STAT.diagrams`, a value or
  trend read from one `DATA.interpreting`;
- the area of a composite shape is `GEO.composite`, the area or volume of a named simple shape `NUM.area_volume`, a
  solid made of several `GEO.composite_solid`.

The current course is the National 5 Applications of Mathematics specification valid from session 2023–24 (version
3.0, May 2023), its papers from 2022: Paper 1 without a calculator (35 marks, 50 minutes) and Paper 2 with one (55
marks, 1 hour 40 minutes), and the same two papers in 2014–2017 under the name Lifeskills Mathematics. The 2018–2021
papers were longer, 45 and 65 marks. The 2021 papers are the year's assessment resources.

### NUM — Numeracy
- `NUM.calculation` — Choosing calculations (Selecting and carrying out calculations (the four operations with decimals, rounding, units, simple formulae used))
- `NUM.fractions` — Fractions, decimals and percentages (mixed numbers, simple fractions added and subtracted, equivalences, a fraction of a quantity)
- `NUM.percentages` — Percentages (of a quantity, one quantity as a percentage of another, compound percentage increase and decrease, percentage profit)
- `NUM.ratio` — Ratio and scale (ratio, dimensions from a scale drawing)
- `NUM.proportion` — Direct and inverse proportion
- `NUM.speed` — Speed, time and distance
- `NUM.area_volume` — Perimeter, area and volume (Perimeter, circumference, area and volume of simple shapes (triangles, cylinders, triangular prisms))
- `NUM.reading_scales` — Reading scales (Recording a measurement from a scale on an instrument)

### FIN — Financial skills
- `FIN.budget` — Budgets (planning for personal use or an event, incomings and outgoings)
- `FIN.income` — Income and deductions (basic, gross and net pay, overtime, bonus and commission, benefits and allowances, National Insurance, income tax, pension contributions)
- `FIN.best_deal` — Best deal (Determining the best deal (at least three products on three pieces of information))
- `FIN.currency` — Currency conversion (Converting between currencies (either direction, in a multi-stage task))
- `FIN.interest` — Interest on savings and loans (Interest on savings and borrowing (loans, savings, credit and store cards, credit agreements, payment plans))

### STAT — Statistical skills
- `STAT.risk` — Probability and risk (the link between simple probability and expected frequency, the impact of a risk on life)
- `STAT.diagrams` — Statistical diagrams (Constructing, interpreting and comparing boxplots, scattergraphs and pie charts)
- `STAT.statistics` — Averages and spread (Calculating and comparing the mean, median, mode, range, interquartile range and standard deviation)
- `STAT.best_fit` — Line of best fit (A line of best fit drawn from data and an estimate from it)

### MEAS — Measurement skills
- `MEAS.scale_drawing` — Scale drawings (Scale drawings, a scale chosen, lines and angles drawn)
- `MEAS.navigation` — Navigation (Planning a navigation course (bearings and lengths on a map or plan))
- `MEAS.packing` — Container packing (Efficient container packing)
- `MEAS.precedence` — Precedence tables (Precedence tables and planning tasks (a diagram, the critical path, the least time))
- `MEAS.time` — Time management (timing activities, time zones)
- `MEAS.tolerance` — Tolerance (limits from a tolerance; whether two parts fit)
- `MEAS.quantity` — Related quantities (Calculating a quantity from two related pieces of information (materials, a rate of work, a dosage))

### GEO — Geometric skills
- `GEO.gradient` — Gradient (vertical and horizontal distances, coordinates; whether a slope meets a limit)
- `GEO.composite` — Composite shapes (A composite shape, which may include part of a circle (its area or perimeter))
- `GEO.composite_solid` — Composite solids (The volume of a composite solid, simple fractional parts of solids included)
- `GEO.pythagoras` — Pythagoras' theorem (Pythagoras' theorem within a two-stage calculation)

### DATA — Graphical data and probability
- `DATA.interpreting` — Interpreting data (Extracting and interpreting data from tables, charts, graphs and diagrams (compound bar charts, conversion graphs, stem and leaf, scatter diagrams, maps))
- `DATA.decisions` — Decisions from data (patterns, trends and relationships; the effects of bias and sample size)
- `DATA.probability` — Decisions on probability (combined events, probability as percentages, decimals, fractions and ratio)

### SKILLS — Skills
Cross-cutting: tested beside a content topic. Two, the specification's reasoning skills.
- `SKILLS.strategy` — Choosing a strategy (Interpreting a real-life situation and identifying a strategy (the mathematics to use is the candidate's to find, the question laying out no steps))
- `SKILLS.justify` — Justifying a decision from results (a choice or comparison in words that the part's marks are for: "Give a reason for your answer", "Use your answer to justify", two statements comparing data sets)

### OFF — Old course topics
Not on the current course: content the 2014–2021 papers had and the current course dropped.
- `OFF.other` — Other topics (anything else not on the current course; the question's note says what)

## Relationships (`formulas`) — which relationships a question needs
Codes are the formulae of the formulae list printed on page 2 of every paper. A part uses a formula when the candidate
must take it from the list for the part's marks, as its marking instructions use it: a circumference or a volume
worked, the theorem of Pythagoras applied, a standard deviation calculated, a gradient found. Not a formula given in
the question, and not a result the list leaves out (areas of rectangles and triangles, speed, percentages): a part
needing only those has none. Use the code strings exactly.

Circles: `circumference-of-circle`, `area-of-circle`
Pythagoras: `theorem-of-pythagoras`
Volumes: `volume-of-cylinder`, `volume-of-prism`, `volume-of-cone`, `volume-of-sphere`
Statistics: `standard-deviation` (either form)
Gradient: `gradient`
A part needing none of these has an empty list.

## Routine or non-routine — in National 5 Applications of Mathematics
Non-routine parts are few, about one marked part in twenty, and a paper can have none: most of them are the end of a
long question or a decision the question leaves open. The whole course is real-life contexts: a context alone never makes a part non-routine, nor does
a long multi-stage task of a kind the course practises. The reports name each question by its skill ("critical path",
"calculating net pay").

Routine (`true`): the standard method, applied as the course practises it.
- A task of a practised kind, however long: gross and net pay, National Insurance and income tax from a table, commission,
  a budget, a best deal from three products, a loan's total, compound interest, a multi-stage currency conversion, a
  precedence table and critical path, a time plan across time zones, a container packing, a navigation course by
  bearings and scale, a tolerance's limits, a gradient against a limit, a composite shape's area, a standard deviation
  and a comparison of two sets, a boxplot or line of best fit, a probability read from a table.
- The steps such a task always takes, pointed out or not: rounding up to whole items, converting a unit, a decision
  stated with its reason, the units of the answer.
- A question broken into steps, each routine however long the whole.

Non-routine (`false`): the part asks for more than the practised task.
- The candidate must find the way: the question gives no steps, and the stages are the candidate's to choose (working
  backwards from a net pay to a gross, a material's quantity from several rates with a wastage, a schedule whose start
  time is to be found).
- A familiar task in an unfamiliar form: an interest calculation worked backwards, an inverse proportion hidden in a
  story, a solid whose fractional part must be seen.
- A decision with several conditions to check that the question does not list.

## Challenging — in National 5 Applications of Mathematics
The reports from 2022 name nearly every question and define "most" (over 70%), "many" (50–69%), "some" (25–49%) and "a
few" (under 25%), of the candidates who managed it; "Most candidates did not …" means few did. Challenging is how
candidates did, not what the setters meant. More of this course's parts are challenging than in National 5 Mathematics:
its everyday calculations lose marks, a task taught many times among them.

Not challenging (`false`): what most or many candidates manage, year after year.
- Compound percentages (2023, 2024, 2025, 2026 P2's first questions), fractions (2024 P1 Q6; 2026 P1 Q2), reading a
  scale (2024 P1 Q1; 2026 P1 Q1), speed (2022 P2 Q5(b); 2025 P2 Q10(a)).
- Time zones and timetables (2022 P2 Q5(c); 2026 P2 Q4(b)), currency exchange (2022 P2 Q5(d); 2025 P2 Q7(b)), tolerance
  (2022 P2 Q6(d); 2023 P1 Q9; 2024 P1 Q2), gradient (2025 P2 Q10(b); 2026 P1 Q6).
- Completing a precedence table (2022 P1 Q4(a); 2026 P1 Q4(a)), container packing (2024 P1 Q8; 2025 P2 Q5(b); 2026 P2
  Q7(d)), bearings and scale drawing (2025 P2 Q8; 2026 P2 Q4(c)(i)).
- Calculating statistics: the median and quartiles (2022 P1 Q3(a)), the mean and standard deviation (2022 P2 Q2(a)(i)), a
  line of best fit (2025 P1 Q4(e)), a pie chart (2025 P2 Q3).
- Pythagoras' theorem on its own (2023 P2 Q3; 2026 P2 Q7(c)), the volume of a sphere or a composite of spheres (2024 P2
  Q2(a); 2025 P2 Q5(a)), payment plans (2024 P2 Q8(d)), a best buy with its figures laid out (2026 P2 Q5(b)).

Challenging (`true`): what fewer than half manage.
- Comparing data sets in words: an average and a spread, in context (2022 P1 Q3(d), P2 Q2(b); 2023 P2 Q5(b), Q7(d)(ii);
  2024 P1 Q5(b); 2025 P2 Q5(d); 2026 P2 Q6(c)). Extracting and comparing data from a table (2022 P1 Q10; 2024 P1 Q10; 2026
  P1 Q13).
- Pay: National Insurance from a table (2023 P2 Q7(e)(i); 2024 P2 Q5(a); 2025 P2 Q4(a)), net pay (2023 P2 Q7(e)(ii); 2024
  P2 Q5(b); 2025 P2 Q4(b); 2026 P2 Q3(b)), commission (2025 P1 Q6; 2026 P1 Q7).
- Critical paths and the least time (2024 P2 Q7(c)(ii); 2025 P1 Q3(a); 2026 P1 Q4(b)).
- Perimeters and areas with part of a circle (2023 P2 Q2; 2024 P1 Q9; 2025 P1 Q7(a); 2026 P1 Q12, P2 Q2), a composite
  shape (2023 P2 Q4), a prism or a compound solid (2023 P2 Q6(c); 2024 P1 Q7).
- Proportion and ratio: direct proportion and best value worked out (2023 P1 Q12; 2025 P2 Q9(b); 2026 P1 Q10), inverse
  proportion (2024 P2 Q7(d); 2025 P2 Q9(c)), ratio (2025 P1 Q9).
- Percentages of change: loss, increase and profit (2022 P2 Q4(c); 2025 P2 Q10(c); 2026 P2 Q5(d)).
- Using a formula (2025 P2 Q1; 2026 P1 Q9), probability and expected frequency (2023 P1 Q5; 2024 P2 Q3; 2025 P1 Q8),
  Pythagoras' theorem inside a longer problem (2022 P1 Q11, P2 Q7(c); 2024 P2 Q6), a navigation course (2024 P1 Q11(b)).
