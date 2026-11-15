# National 5 Mathematics: classification vocabulary

The course's own vocabulary for the classification: its topics, its relationships, and what routine and challenging
look like in it. The fields themselves are defined for every course in `shared/classification/fields.md`, and the
kinds of task are the mathematics family's (`shared/classification/kinds/mathematics.md`);
`docs/courses/classification.md` says how a course is classified. Use the codes exactly.

## Topics
A part's topic is the content its marks test (`NUM`, `ALG`, `GEO`, `TRIG`, `STAT`); its skills are the `SKILLS` topics
it also tests, and its topic too only when it has no content of its own, which this course hardly sets (a reason given
about an earlier result takes that result's topic). A question's unit is the content unit with most of its marks,
`SKILLS` only when it has no content topic.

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
- `NUM.surds` — Working with surds (simplifying, rationalising a denominator)
- `NUM.indices` — Indices and scientific notation (Laws of indices and scientific notation (multiplication and division with positive, negative and fractional indices; calculations in scientific notation))
- `NUM.rounding` — Significant figures (Rounding to a given number of significant figures (where the part's mark is for the rounding))
- `NUM.percentages` — Percentages (reverse percentages for an original quantity, appreciation including compound interest, depreciation)
- `NUM.fractions` — Fractions and mixed numbers (the four operations and their combinations)

### ALG — Algebraic skills
- `ALG.expanding` — Expanding brackets and simplifying (a(bx + c) + d(ex + f), ax(bx + c), (ax + b)(cx + d), (ax + b)(cx² + dx + e))
- `ALG.factorising` — Factorising (a common factor, a difference of squares, trinomials with unitary and non-unitary x² coefficient, combinations of these)
- `ALG.completing_square` — Completing the square (Completing the square in x² + bx + c)
- `ALG.fractions` — Algebraic fractions (reducing to simplest form; the four operations)
- `ALG.straight_line` — Equation of a straight line (The equation of a straight line (y − b = m(x − a) from two points or a point and gradient; gradient and intercept from an equation or a graph))
- `ALG.functions` — Functional notation (evaluating f(a), solving f(x) = k for a linear or quadratic function)
- `ALG.linear_equations` — Linear equations and inequations
- `ALG.simultaneous` — Simultaneous linear equations (constructed from text, solved graphically or algebraically)
- `ALG.change_subject` — Changing the subject (Changing the subject of a formula (linear; involving a simple square or square root))
- `ALG.quadratic_graphs` — Quadratic functions and graphs (the equation from a graph, y = kx² or y = k(x + p)² + q; sketching; the nature and coordinates of the turning point; the axis of symmetry)
- `ALG.quadratic_equations` — Quadratic equations (Solving a quadratic equation (from factorised form, by factorising first, graphically, by the quadratic formula))
- `ALG.discriminant` — The discriminant (its value; the number and nature of the roots in the course's wording)

### GEO — Geometric skills
- `GEO.gradient` — Gradient (The gradient of a straight line from two points, m = (y₂ − y₁)/(x₂ − x₁))
- `GEO.arcs_sectors` — Arcs and sectors (Circle geometry: the length of an arc, the area of a sector (and a segment worked from a sector and a triangle))
- `GEO.volume` — Volume of solids (The volume of a sphere, cone or pyramid, and of solids made of them)
- `GEO.pythagoras` — Pythagoras' theorem (Pythagoras' theorem in complex situations (a converse, three dimensions, a chord and a radius))
- `GEO.angles` — Angles in shapes (The properties of shapes to find an angle in two or more steps (quadrilaterals, triangles, polygons, circles; a tangent, a chord and its perpendicular bisector))
- `GEO.similarity` — Similarity (the interrelationship of scale in length, area and volume)
- `GEO.vectors` — Vectors (adding or subtracting two-dimensional vectors by directed line segments; three-dimensional coordinates from a diagram; components in two and three dimensions; magnitude)

### TRIG — Trigonometric skills
- `TRIG.graphs` — Trigonometric graphs (The graphs of trigonometric functions (basic graphs, amplitude, vertical translation, multiple angle, phase angle; a, b and c read from a graph))
- `TRIG.equations` — Trigonometric equations (Trigonometric relationships in degrees (sin, cos and tan of angles 0–360°, period, related angles, solving basic equations))
- `TRIG.identities` — Trigonometric identities (The identities cos²x + sin²x = 1 and tan x = sin x / cos x)
- `TRIG.area` — Area of a triangle (The area of a triangle, A = ½ab sin C)
- `TRIG.sine_cosine_rules` — Sine and cosine rules (The sine and cosine rules for a side or an angle)
- `TRIG.bearings` — Bearings (Bearings with trigonometry, to find a distance or direction)

### STAT — Statistical skills
- `STAT.comparing` — Comparing data sets (Comparing data sets by calculated statistics (the median, interquartile range, mean and standard deviation; a comparison in words))
- `STAT.best_fit` — Line of best fit (A linear model from data (the equation of a best-fitting line on a scattergraph, and an estimate of y from x))

### SKILLS — Skills
Cross-cutting: tested beside a content topic. Two, the specification's reasoning skills.
- `SKILLS.strategy` — Choosing a strategy (Interpreting a situation and identifying a strategy (the mathematics to use is the candidate's to find: a real-life problem whose steps the question does not lay out, the marks for choosing the method or forming the calculation))
- `SKILLS.explain` — Explaining a solution (Explaining a solution and relating it to context (a reason or a conclusion in words that the part's marks are for: whether a claim holds, a comparison stated in context, "Justify your answer", "Explain why", "Give a reason"))

### OFF — Old course topics
Not on the current course: content the 2014–2021 papers had and the current course dropped.
- `OFF.other` — Other topics (anything else not on the current course; the question's note says what)

The papers from 2014 on set the current content; the semi-interquartile range of the first papers (2014–2017) is
`STAT.comparing`.

## Relationships (`formulas`) — which relationships a question needs
Codes are the formulae of the formulae list printed on page 2 of every paper since 2014. A part uses a formula when
the candidate must take it from the list for the part's marks, as its marking instructions use it: the quadratic
formula substituted into, the sine or cosine rule applied, a volume worked from the list's formula. Not one merely
mentioned in the question or given in it, and not a result the list leaves out (the area and circumference of a
circle, Pythagoras' theorem, the volume of a prism or cylinder, arc length and sector area, the gradient formula, the
laws of indices): a part needing only those has none. Use the code strings exactly.

Quadratic formula: `quadratic-formula`
Trigonometry: `sine-rule`, `cosine-rule` (either form: a side or an angle), `area-of-triangle`
Volumes: `volume-of-sphere`, `volume-of-cone`, `volume-of-pyramid`
Statistics: `standard-deviation` (either form)
A part needing none of these has an empty list.

## Routine or non-routine — in National 5 Mathematics
Non-routine parts are few: about one marked part in ten, a little fewer on Paper 1 and more on Paper 2, most of them
the last parts of the paper's longer questions or a question set in an unfamiliar situation. Most of each paper is a
single skill of the specification set plainly, and the reports name each question by that skill ("reverse percentage",
"completing the square"), so a skill candidates find hard, a long working or an awkward fraction does not make a part
non-routine.

Routine (`true`): the standard method, applied as the course practises it.
- A single skill set plainly: expanding, factorising, completing the square, an algebraic fraction, surds and indices,
  a linear equation or inequation, changing the subject, a line's equation from two points, simultaneous equations
  (written from a short statement too), the quadratic formula, the discriminant and the nature of the roots.
- The standard calculations: a reverse percentage, compound interest and depreciation, arc length and sector area, the
  volume of a sphere, cone or pyramid, the sine and cosine rules, the area of a triangle, a bearing's distance by the
  cosine rule, a related angle, a basic trigonometric equation, the identities, the standard deviation and a comparison
  of two sets by a measure of centre and of spread, a line of best fit and an estimate from it, the magnitude of a
  vector, vector pathways on a practised figure.
- The graphs the course practises: a, b or c of y = a sin bx + c or the equation of a parabola read from its graph,
  sketching a parabola from its factors or turning point, the axis of symmetry.
- A familiar kind of problem however long its working: a window or a shape cut from a circle, a composite solid whose
  parts are named, similar shapes with their scale factor, Pythagoras' theorem for a chord with the perpendicular from
  the centre given in the figure, a shape's area as an expression, forming a quadratic where the question leads to it.
- The steps such a technique always takes, pointed out or not: rounding to the figures asked, a unit, the reversal of
  an inequality's sign, both solutions of a quadratic or a trigonometric equation.
- A comparison or conclusion the course practises in words: lower on average and less varied, in the question's
  context; whether a value meets a limit after calculating it.

Non-routine (`false`): the part asks for more than the standard method applied as practised.
- The candidate must find the way: the question gives no steps and the method has to be built from several skills (a
  loan's or a tank's problem with several unlisted stages; a depth of liquid in a cylinder from a chord; an extension's
  width from a total area with no diagram of the equation).
- A skill set in an unfamiliar form: a trigonometric equation or identity in an unusual arrangement, a percentage
  worked backwards through two changes, a composite solid whose parts the candidate must find (a truncated cone from
  similar cones), a vector pathway through a new figure.
- Results brought together from several areas in one part: a sector's area used with a similar shape, the sine rule
  followed by a right-angled triangle when the question does not lead there, a volume equated to a second solid's to
  find an unknown length.
- A reason or comparison that needs understanding beyond the practised wording.

The older papers (2014–2021) are set the same way; the longer 2018–2021 papers hold a few more problem-solving parts
at their ends. For a part these lists leave borderline, most candidates manage a skill set plainly; only some or a few
manage, year after year, a method the question leaves them to build.

## Challenging — in National 5 Mathematics
The reports from 2022 name nearly every question by the skill it tests and define "most" (over 70%), "many" (50–69%),
"some" (25–49%) and "a few" (under 25%). Candidates attempt most questions and show their working. Challenging is how
candidates did, not what the setters meant: a question can prove less demanding than intended, and a non-routine part
is not challenging for that alone.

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
