# Higher Mathematics: classification vocabulary

The course's own vocabulary for the classification: its topics, its relationships, and what routine and challenging
look like in it. The fields themselves are defined for every course in `shared/classification/fields.md`, and the
kinds of task are the mathematics family's (`shared/classification/kinds/mathematics.md`);
`docs/courses/classification.md` says how a course is classified. Use the codes exactly.

## Topics
A part's topic is the content its marks test (`ALG`, `TRIG`, `GEO`, `CALC`); its skills are the `SKILLS` topics it also
tests, and its topic too only when it has no content of its own, which this course hardly sets (a reason given about
an earlier result takes that result's topic). A question's unit is the content unit with most of its marks, `SKILLS`
only when it has no content topic.

A part takes the topic of the technique its marks test, whatever a later part uses its result for, and within one
part a technique the specification makes part of another skill takes that skill's topic:
- differentiation for a tangent, for stationary points, for where a function is increasing or for a sketch is
  `CALC.diff_properties`; for an optimal value, a closed interval's greatest and least values or a rate of change in
  context `CALC.diff_applications`;
- an integral worked for an area is `CALC.areas`, and a function found from its rate of change with a condition is
  `CALC.diff_equations`; a definite integral on its own is `CALC.definite`;
- the wave function solved in the same part is `TRIG.wave`; an equation solved with the addition or double angle
  formulae `TRIG.equations`; an identity proved or a value found exactly with them `TRIG.formulae`;
- factorising a cubic to solve it, or to find a line's and a curve's intersection, is `ALG.polynomials`; the
  discriminant used for tangency of a line and a circle is `GEO.circles`, and for a quadratic's roots
  `ALG.quadratics`;
- logarithms used to solve an equation or to confirm a relationship from a graph are `ALG.logarithms`, a growth or
  decay model is `ALG.exponential_models`;
- a recurrence relation's limit is `ALG.sequences` however it is set in context.

National 5 work a part relies on (expanding, factorising a quadratic, fractions and surds, exact values, a line's
gradient) is no topic of its own: the part takes the topic it serves.

The current course is the Higher Mathematics specification valid from session 2023–24 (version 3.0, May 2023), its
papers from 2022: Paper 1 without a calculator (55 marks, 1 hour 15 minutes) and Paper 2 with one (65 marks, 1 hour 30
minutes). The 2015–2018 CfE papers were longer, 60 and 70 marks, and the 2019 papers longer again, 70 and 80, for the
same content. The 2020 papers were never sat, and the 2021 papers are the year's assessment resources. The old Higher
papers (2007–2015) were set for the course of the units Mathematics 1, 2 and 3: Paper 1 without a calculator (from
2008 its Section A twenty multiple-choice questions, 40 marks, and Section B 30 marks; 2007's written throughout) and
Paper 2 with one (60 marks in 2008–15). Their content, as those papers test it, is all in these topics.

### ALG — Algebra and functions
- `ALG.polynomials` — Polynomials (factorising a cubic or quartic, the factor theorem and synthetic division, solving a cubic or quartic, the intersection of a line and a curve or of two curves, a polynomial's equation from its graph)
- `ALG.logarithms` — Logarithms and exponents (the laws of logarithms and exponents, logarithmic and exponential equations, y = axᵇ and y = abˣ from a straight-line graph)
- `ALG.exponential_models` — Exponential models (Modelling with exponential and logarithmic functions (growth, decay, half-life, a formula's constants found from data))
- `ALG.related_functions` — Related functions (Identifying and sketching related functions (kf(x), f(kx), f(x) + k, f(x + k); y = f′(x) from y = f(x); the inverse of a logarithmic or exponential function))
- `ALG.completing_square` — Completing the square (Completing the square with a non-unitary x² coefficient)
- `ALG.composite_inverse` — Composite and inverse functions (domain and range, f(g(x)), f⁻¹(x))
- `ALG.quadratics` — Quadratics (the discriminant to find an unknown from the nature of the roots, quadratic inequalities)
- `ALG.sequences` — Sequences (a recurrence relation from given information, a required term, the limit of a sequence and what it means)

### TRIG — Trigonometry
- `TRIG.formulae` — Addition and double angle formulae (The addition and double angle formulae and identities (expanding, exact values, proving an identity))
- `TRIG.wave` — The wave function (a cos x + b sin x as k cos(x ± α) or k sin(x ± α), its maximum and minimum, an equation solved with it)
- `TRIG.equations` — Trigonometric equations (Trigonometric equations in degrees or radians in a given interval, those with a double angle, a formula or an identity included)

### GEO — Geometry
- `GEO.straight_line` — The straight line (The straight line in rectilinear shapes (parallel and perpendicular lines, m = tan θ, medians, altitudes and perpendicular bisectors, the intersection of lines, whether two lines are perpendicular))
- `GEO.circles` — Circles (the equation of a circle, tangency, the intersection of circles or of a line and a circle)
- `GEO.vector_connections` — Vector connections (the resultant of vector pathways in three dimensions, collinearity, the internal division of a line)
- `GEO.scalar_product` — The scalar product (evaluating it, the angle between two vectors, its properties, perpendicular vectors, unit vectors, i, j, k as a basis)

### CALC — Calculus
- `CALC.differentiation` — Differentiating (powers of x after simplifying, k sin x and k cos x, a composite function by the chain rule)
- `CALC.diff_properties` — Properties of functions (The nature and properties of functions by differentiation (the equation of a tangent, where a function is strictly increasing or decreasing, stationary points and their nature, the graph of an algebraic function))
- `CALC.diff_applications` — Applying differential calculus (an optimal solution, the greatest and least values on a closed interval, a rate of change)
- `CALC.integration` — Integrating (powers of x after simplifying, (px + q)ⁿ, p cos(qx + r) and p sin(qx + r))
- `CALC.definite` — Definite integrals (limits that are integers, radians, surds or fractions)
- `CALC.areas` — Areas by integration (between a curve and the x-axis, between a line and a curve or two curves)
- `CALC.diff_equations` — Differential equations (A function from its rate of change and initial conditions (dy/dx = f(x)))

### SKILLS — Skills
Cross-cutting: tested beside a content topic. Two, the specification's reasoning skills.
- `SKILLS.strategy` — Choosing a strategy (Interpreting a situation and identifying a strategy (the mathematics to use is the candidate's to find: a real situation or an unfamiliar figure whose steps the question does not lay out))
- `SKILLS.explain` — Explaining a solution (Explaining a solution and relating it to context (a reason or a conclusion in words that the part's marks are for: why a limit exists, what a limit means, whether a claim holds, a justification))

### OFF — Old course topics
Not on the current course: content the old Higher or the CfE Higher had and the current course dropped.
- `OFF.other` — Other topics (anything else not on the current course; the question's note says what)

The old papers set the current content. Calculus and vectors there are as now; sequences with a general formula and
the Further Calculus of the units are not separate topics. An old question's working in a graph or a scale drawing
takes the topic of the skill its marks test.

## Relationships (`formulas`) — which relationships a question needs
Codes are the formulae of the formulae list printed on page 2 of every paper since 2015, and in the old papers' list.
A part uses a formula when the candidate must take it from the list for the part's marks, as its marking instructions
use it: a circle's centre and radius read from the general equation, the scalar product worked, an addition or a
double angle formula expanded, a standard derivative or integral of a sine or cosine used. Not one merely mentioned in
the question or given in it, and not a result the list leaves out (the discriminant, the laws of logarithms and
exponents, the chain rule, the derivative and integral of xⁿ, cos²x + sin²x = 1): a part needing only those has none.
Use the code strings exactly.

Circle: `circle-general` (the centre and radius from x² + y² + 2gx + 2fy + c = 0), `circle-centre-radius` ((x − a)² + (y − b)² = r²)
Scalar product: `a.b=|a||b|cosθ`, `a.b=a₁b₁+a₂b₂+a₃b₃`
Trigonometric formulae: `sin(A±B)`, `cos(A±B)`, `sin2A`, `cos2A`
Standard derivatives: `d/dx(sinax)`, `d/dx(cosax)`
Standard integrals: `∫sinax dx`, `∫cosax dx`
A part needing none of these has an empty list.

## Routine or non-routine — in Higher Mathematics
Non-routine parts are a minority: about one marked part in seven, fewer on Paper 1 than on Paper 2, most of them the
later parts of the longer questions. Most marks go on the specification's techniques, practised thoroughly; the
reports name each question by the skill it tests ("using the discriminant", "applying the wave function"). A long
working, a difficult skill or an awkward context does not make a part non-routine.

Routine (`true`): the standard method, applied as the course practises it.
- A technique applied as the course practises it: differentiating and integrating powers, sines and cosines and
  composites by the chain rule; the equation of a tangent; stationary points and their nature; where a function is
  increasing; a definite integral; the area between curves with their intersections found first; the wave function
  and its equation; a trigonometric equation with a double angle; the addition formulae with a right-angled triangle's
  exact values; synthetic division and a cubic's factors; logarithmic and exponential equations; y = axᵇ from a straight
  line; the discriminant for a condition on an unknown; a quadratic inequality; a composite function and an inverse;
  completing the square; a recurrence relation's terms and limit; medians, altitudes and perpendicular bisectors; a
  circle's equation, tangency by the discriminant; vectors, collinearity, internal division, the scalar product and
  the angle between vectors.
- Graph transformations of the kinds listed, the graph of the derivative and the inverse of a log or exponential.
- A familiar kind of problem however long: an optimisation with the function given, a closed interval's greatest and
  least values, a rate of change, a limit found and interpreted, the area enclosed by two given curves.
- The steps such a technique always takes, pointed out or not: the constant of integration, the nature table, radians
  or degrees as the interval says, both solutions in the interval, exact values without a calculator.
- "Show that" a given result follows from such a technique; a question broken into steps, each step routine however
  long the whole; a "hence" as it was set up to be used.
- An explanation learnt as an answer: a limit exists because −1 < a < 1; a tangent because the discriminant is zero;
  a stationary point's nature from the signs.

Non-routine (`false`): the part asks for more than the standard method applied as practised.
- A method the question does not direct, or a step particular to the question it does not lead to: an unknown in a
  polynomial's factors found through its graph, a vector relationship worked from a figure with no coordinates, a
  circle's centre found from two tangents, a function's domain restricted by a logarithm's argument.
- Results from several areas brought together in one part: the wave function with calculus, a trigonometric equation
  in a composite function, circles and the scalar product, an optimisation whose function must first be built from a
  figure.
- An unfamiliar form of a familiar task: a recurrence relation worked backwards or with an unknown in its limit, an
  exponential model whose constants need logarithms in an unusual form, the graph of a composite or a transformed
  derivative, the integral of a function known only through its derivative.
- A model the question does not give, or a reason beyond the learnt forms.

The CfE and old papers are set the same way. For a part these lists leave borderline, most candidates manage a
technique applied as practised; only some or a few manage, year after year, a step the question does not point to.

## Challenging — in Higher Mathematics
The reports from 2022 name nearly every question and define "most" (over 70%), "many" (50–69%), "some" (25–49%) and "a
few" (under 25%). Challenging is how candidates did, not what the setters meant, and a non-routine part is not
challenging for that alone. Candidates are well drilled in the standard routines; the parts fewer than half get right
are mostly trigonometry beyond a single formula, logarithms in graphs, functions, vectors in figures, and the last
parts of the longer questions.

Not challenging (`false`): what most or many candidates manage, year after year.
- Differentiating and integrating powers and simple composites; the equation of a tangent; stationary points of a
  cubic; a definite integral; the discriminant; completing the square; synthetic division and factorising a cubic; a
  recurrence relation's terms and limit set plainly; the equation of a straight line, a median, an altitude; a circle's
  centre and radius; the wave function (2024 P1 Q11(a), most).

Challenging (`true`): what fewer than half manage, or the parts a report says many got wrong.
- Logarithmic graphs and equations: a straight-line graph confirming a relationship (2024 P2 Q6; 2026 P2 Q11), an
  exponential equation in context (2024 P2 Q11(b)).
- Trigonometric identities and the double angle formulae (2024 P1 Q6; 2026 P2 Q15) and equations needing them (2025
  P2 Q11).
- Functions: using a domain (2024 P2 Q8(b)), a polynomial's equation from its graph (2024 P2 Q13), transforming a graph
  (2025 P1 Q5), sketching a derivative's graph (2024 P2 Q4(b)), sketching a cubic from its stationary points (2025 P1
  Q13).
- The equation of a circle in harder settings (2024 P1 Q13(b); 2024 P2 Q10(b)).
- Vector pathways, collinearity and an internal division point (2024 P1 Q4; 2025 P2 Q5, Q8).
- A recurrence relation built from a context (2026 P2 Q5).
- Rates of change and optimisation (2024 P1 Q12; 2025 P2 Q10).
