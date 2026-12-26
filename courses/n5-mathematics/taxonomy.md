# National 5 Mathematics: classification vocabulary

The course's own vocabulary for the classification: its topics, its relationships, and what challenging looks like in
it. The fields themselves are defined for every course in `shared/classification/fields.md`, and the kinds of task are
the mathematics family's (`shared/classification/kinds/mathematics.md`); `docs/courses/classification.md` says how a
course is classified. Use the codes exactly.

## Topics
A part's topic is the content its marks test (`NUM`, `ALG`, `GEO`, `TRIG`, `STAT`). The course has no skills codes, so
a part's skills are always empty: a reason given about an earlier result takes that result's topic. The
semi-interquartile range of the 2014–2017 papers is `STAT.comparing`. A question's unit is the unit with most of its
marks.

A part takes the topic of what its marks test, not of the setting it comes in:
- a percentage, a fraction or a formula used inside a real situation takes the skill the marks are for: an amount
  appreciating over three years is `NUM.percentages`, a volume in a story is `GEO.volume`;
- a quadratic equation formed from a problem and then solved in one part is `ALG.quadratic_equations`; forming the
  equation and solving it in separate parts takes the skill of each (a "show that" reaching the equation by areas or
  Pythagoras takes that working's topic, `ALG.expanding` where the marks are for the expansion);
- simultaneous equations written from a story and solved in one part are `ALG.simultaneous`, each part alone also;
- a distance or angle in a right-angled triangle inside a harder figure takes the figure's skill: Pythagoras' theorem
  in three dimensions or in a circle with a chord is `GEO.pythagoras`, right-angled trigonometry after the sine rule
  stays `TRIG.sine_cosine_rules`, and a bearing's distance or direction found by the rules is `TRIG.bearings`;
- the height, length or volume of an enlargement is `GEO.similarity`, whatever solid it is;
- an equation of a line from a graph, a scattergraph's data aside, is `ALG.straight_line`; the best-fitting line of a
  scattergraph and an estimate from it are `STAT.best_fit`.

The Standard Grade or National 4 work a part relies on (arithmetic, right-angled trigonometry, the area of a circle,
simple substitution) is no topic of its own: the part takes the topic it serves. A part with nothing else (a plain
area of a compound shape) takes the nearest topic of the list.

The current course is the National 5 Mathematics specification valid from session 2023–24 (version 3.0, May 2023),
its papers from 2022: Paper 1 without a calculator (40 marks, 1 hour) and Paper 2 with one (50 marks, 1 hour 30
minutes), and the same two papers in 2014–2017. The 2018–2021 papers were longer, 50 and 60 marks, for the same
content. The 2020 papers were never sat, and the 2021 papers are the year's assessment resources.

### NUM — Numerical skills
- `NUM.surds` — Working with surds
- `NUM.indices` — Indices and scientific notation
- `NUM.rounding` — Significant figures
- `NUM.percentages` — Percentages
- `NUM.fractions` — Fractions and mixed numbers

### ALG — Algebraic skills
- `ALG.expanding` — Expanding brackets and simplifying
- `ALG.factorising` — Factorising
- `ALG.completing_square` — Completing the square
- `ALG.fractions` — Algebraic fractions
- `ALG.straight_line` — Equation of a straight line
- `ALG.functions` — Functional notation
- `ALG.linear_equations` — Linear equations and inequations
- `ALG.simultaneous` — Simultaneous linear equations
- `ALG.change_subject` — Changing the subject
- `ALG.quadratic_graphs` — Quadratic functions and graphs
- `ALG.quadratic_equations` — Quadratic equations
- `ALG.discriminant` — The discriminant

### GEO — Geometric skills
- `GEO.gradient` — Gradient
- `GEO.arcs_sectors` — Arcs and sectors
- `GEO.volume` — Volume of solids
- `GEO.pythagoras` — Pythagoras' theorem
- `GEO.angles` — Angles in shapes
- `GEO.similarity` — Similarity
- `GEO.vectors` — Vectors

### TRIG — Trigonometric skills
- `TRIG.graphs` — Trigonometric graphs
- `TRIG.equations` — Trigonometric equations
- `TRIG.identities` — Trigonometric identities
- `TRIG.area` — Area of a triangle
- `TRIG.sine_cosine_rules` — Sine and cosine rules
- `TRIG.bearings` — Bearings

### STAT — Statistical skills
- `STAT.comparing` — Comparing data sets
- `STAT.best_fit` — Line of best fit

## Relationships (`formulas`) — which relationships a question needs
Codes are the formulae of the formulae list printed on page 2 of every paper since 2014. A part uses a formula when the
candidate must take it from the list for the part's marks, as its marking instructions use it: the quadratic formula
substituted into, the sine or cosine rule applied, a volume worked from the list's formula. Not one merely mentioned in
the question or given in it, and not a result the list leaves out (the area and circumference of a circle, Pythagoras'
theorem, the volume of a prism or cylinder, arc length and sector area, the gradient formula, the laws of indices): a
part needing only those has none.

Quadratic formula: `quadratic-formula`
Trigonometry: `sine-rule`, `cosine-rule` (either form: a side or an angle), `area-of-triangle`
Volumes: `volume-of-sphere`, `volume-of-cone`, `volume-of-pyramid`
Statistics: `standard-deviation` (either form)

## Challenging — in National 5 Mathematics
The reports from 2022 name nearly every question by the skill it tests and define "most" (over 70%), "many" (50–69%),
"some" (25–49%) and "a few" (under 25%). Candidates attempt most questions and show their working. Challenging is how
candidates did, not what the setters meant: a question can prove less demanding than intended, and an unfamiliar part is
not challenging for that alone.

Not challenging (`false`): what most or many candidates manage, year after year.
- Expanding brackets and simplifying; multiplying or adding mixed numbers; a reverse percentage (a few slip by adding
  20% or dividing by the wrong figure); a median and interquartile range from a list; a straight line's equation; an
  inequation's first steps; functional notation; simultaneous equations; changing the subject where it takes two
  steps; a parabola's turning point and axis of symmetry read from its completed square; the discriminant's value.

Challenging (`true`): what fewer than half manage, or the parts a report says many got wrong.
- Comparing two data sets in words: both the average and the spread, in context, with the terms understood (2025 P2
  Q4(b); 2026 P1 Q3(b)); most marks go on the wording.
- Indices and fractions in algebra: an expression with fractional or negative indices simplified (2024 P1 Q13; 2026 P2
  Q11), fractions added or divided algebraically (2026 P2 Q9), an equation with fractional coefficients (2025 P2 Q13,
  Q14).
- Quadratic graphs and equations in harder settings: sketching a parabola with its intercepts and turning point (2026
  P1 Q12), interpreting one (2024 P1 Q12(c)), solving by factorising after rearranging (2026 P1 Q14; 2025 P1 Q15(c)),
  a quadratic equation formed from a shape (2025 P1 Q15(b); 2026 P2 Q13(b), (c)).
- Trigonometric identities (2026 P2 Q12) and reading a trigonometric graph (2025 P1 Q8).
- Vector pathways (2024 P2 Q14; 2025 P2 Q15) and Pythagoras' theorem in three dimensions (2025 P2 Q8(b)).
- Two-stage geometry: the sine rule followed by a right-angled triangle (2024 P2 Q13), the sine rule with bearings
  (2025 P2 Q12), a segment's area (2026 P2 Q10), linear and area scale factors together (2025 P2 Q11), a sector's area
  from its arc length (2024 P2 Q15).
- The last marks of completing the square (2024 P1 Q12(a); 2025 P2 Q5).
