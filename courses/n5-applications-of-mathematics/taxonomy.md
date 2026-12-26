# National 5 Applications of Mathematics: classification vocabulary

The course's own vocabulary for the classification: its topics and its relationships. The fields themselves are defined
for every course in `shared/classification/fields.md`, and the kinds of task are the mathematics family's
(`shared/classification/kinds/mathematics.md`); `docs/courses/classification.md` says how a course is classified. Use
the codes exactly.

## Topics
A part's topic is the content its marks test (`NUM`, `FIN`, `STAT`, `MEAS`, `GEO`, `DATA`). The course has no skills
codes, so a part's skills are always empty: a reason or a comparison takes the topic of the result it's about. A
question's unit is the unit with most of its marks.

Nearly every part is set in a real situation, so a part takes the topic of what its marks test, not of its story:
- a pay, bonus, loan or savings calculation is `FIN`, whatever the job or shop; the percentage inside it is that
  financial topic, and a percentage or fraction of a quantity with nothing financial is `NUM.percentages`, as is a
  salary that only rises or falls by a percentage, once or year after year;
- a "best deal" among three products is `FIN.best_deal` even where its marks are for a unit price; a direct or inverse
  proportion with no comparison to make is `NUM.proportion`;
- a time plan or a journey with its time zones is `MEAS.time`, a speed, distance or time calculated alone is
  `NUM.speed`; a precedence table, a critical path or the earliest finish of tasks is `MEAS.precedence`;
- a mean, range or standard deviation calculated is `STAT.statistics`, and the comparison of two sets by them
  `STAT.statistics` too; a diagram drawn from data is `STAT.diagrams`, a value or trend read from one
  `DATA.interpreting`;
- the area of a composite shape is `GEO.composite`, the area or volume of a named simple shape `NUM.area_volume`, a
  solid made of several `GEO.composite_solid`.

The current course is the National 5 Applications of Mathematics specification valid from session 2023–24 (version
3.0, May 2023), its papers from 2022: Paper 1 without a calculator (35 marks, 50 minutes) and Paper 2 with one (55
marks, 1 hour 40 minutes), and the same two papers in 2014–2017 under the name Lifeskills Mathematics. The 2018–2021
papers were longer, 45 and 65 marks. The 2021 papers are the year's assessment resources.

### NUM — Numeracy
- `NUM.calculation` — Choosing calculations
- `NUM.fractions` — Fractions, decimals and percentages
- `NUM.percentages` — Percentages
- `NUM.ratio` — Ratio and scale
- `NUM.proportion` — Direct and inverse proportion
- `NUM.speed` — Speed, time and distance
- `NUM.area_volume` — Perimeter, area and volume
- `NUM.reading_scales` — Reading scales

### FIN — Financial skills
- `FIN.budget` — Budgets
- `FIN.income` — Income and deductions
- `FIN.best_deal` — Best deal
- `FIN.currency` — Currency conversion
- `FIN.interest` — Interest on savings and loans

### STAT — Statistical skills
- `STAT.risk` — Probability and risk
- `STAT.diagrams` — Statistical diagrams
- `STAT.statistics` — Averages and spread
- `STAT.best_fit` — Line of best fit

### MEAS — Measurement skills
- `MEAS.scale_drawing` — Scale drawings
- `MEAS.navigation` — Navigation
- `MEAS.packing` — Container packing
- `MEAS.precedence` — Precedence tables
- `MEAS.time` — Time management
- `MEAS.tolerance` — Tolerance
- `MEAS.quantity` — Related quantities

### GEO — Geometric skills
- `GEO.gradient` — Gradient
- `GEO.composite` — Composite shapes
- `GEO.composite_solid` — Composite solids
- `GEO.pythagoras` — Pythagoras' theorem

### DATA — Graphical data and probability
- `DATA.interpreting` — Interpreting data
- `DATA.decisions` — Decisions from data
- `DATA.probability` — Decisions on probability

## Relationships (`formulas`) — which relationships a question needs
Codes are the formulae of the formulae list printed on page 2 of every paper. A part uses a formula when the candidate
must take it from the list for the part's marks, as its marking instructions use it: a circumference or a volume worked,
the theorem of Pythagoras applied, a standard deviation calculated, a gradient found. Not a formula given in the
question, and not a result the list leaves out (areas of rectangles and triangles, speed, percentages): a part needing
only those has none.

Circles: `circumference-of-circle`, `area-of-circle`
Pythagoras: `theorem-of-pythagoras`
Volumes: `volume-of-cylinder`, `volume-of-prism`, `volume-of-cone`, `volume-of-sphere`
Statistics: `standard-deviation` (either form)
Gradient: `gradient`
