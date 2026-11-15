# Advanced Higher Mathematics: classification vocabulary

The course's own vocabulary for the classification: its topics, its relationships, and what routine and challenging
look like in it. The fields themselves are defined for every course in `shared/classification/fields.md`, and the
kinds of task are the mathematics family's (`shared/classification/kinds/mathematics.md`);
`docs/courses/classification.md` says how a course is classified. Use the codes exactly.

## Topics
A part's topic is the content its marks test (`CALC`, `ALG`, `MVC`); its skills are the `SKILLS` topics it also tests,
and its topic too only when it has no content of its own, which this course hardly sets (a reason or an
interpretation given about an earlier result takes that result's topic). A question's unit is the content unit with
most of its marks, `SKILLS` only when it has no content topic.

A part takes the topic of the technique its marks test, whatever a later part uses its result for: the third
derivative of tan x shown for a Maclaurin expansion asked for afterwards is `CALC.differentiation`, and partial
fractions asked for on their own before an integral are `ALG.partial_fractions`. Within one part, a technique the
specification makes part of another skill takes that skill's topic:
- an integral worked for an area, a volume or a displacement is `CALC.int_applications`, however it is integrated;
- the integration inside solving a differential equation is the equation's topic, partial fractions and integration by
  parts included; partial fractions done to integrate in the same part are the integral's topic;
- differentiation for related rates, rectilinear motion or optimisation in a context is `CALC.diff_applications`; the
  stationary points, points of inflection or greatest and least values of a given function are `ALG.functions` (where
  the specification places them), and those of a curve defined implicitly or parametrically `CALC.implicit` or
  `CALC.parametric`;
- derivatives found to build a Maclaurin series in the same part are `ALG.maclaurin`;
- Gaussian elimination is `MVC.gaussian` even when its equations are planes; a vector product found for a plane's
  normal is `MVC.planes`, for a direction perpendicular to two lines `MVC.lines`;
- the binomial expansion of (cos θ + i sin θ)ⁿ for a multiple-angle formula is `MVC.de_moivre`; any other binomial
  expansion, a complex number's power in Cartesian form included, is `ALG.binomial`;
- a summation, a divisibility, a matrix power, a derivative formula or de Moivre's theorem proved by induction is
  `ALG.induction`.

The Higher Mathematics a part relies on (exact values, the laws of logarithms and indices, trigonometric identities,
factorising, the integrals of (ax + b)ⁿ and sin(ax + b)) is no topic of its own: the part takes the topic it serves. A
Higher identity proved on its own (1 + tan²x = sec²x) is `ALG.proof`.

The current course is the Advanced Higher Mathematics specification valid from session 2019–20 (version 2.0, May
2019), its papers from 2021: Paper 1 without a calculator (35 marks) and Paper 2 with one (80 marks from 2024; 60 in
2021, with a choice of Part A or Part B in its Section 2; 65 in the modified 2022 and 2023 papers, which did not assess
asymptotes and graphs of functions, the vector product, lines or planes). The 2021 papers are resource papers: the
2020 papers, never sat, published again. Its question paper brief puts about 30–50% of the marks on calculus, 20–40% on algebra,
proof and number theory and 20–40% on matrices, vectors and complex numbers. The CfE AH papers (2016–2019: one paper,
100 marks, calculators allowed) were set for a course with the same content in three units (Methods in Algebra and
Calculus; Applications of Algebra and Calculus; Geometry, Proof and Systems of Equations): their questions are on the
course. The old AH papers (2007–2015: one paper, 100 marks, calculators allowed) were set for the course of the 2001
arrangements (units Mathematics 1, 2 and 3 (AH)), whose content, as those papers test it, is all in these topics.

### CALC — Calculus
- `CALC.differentiation` — Differentiation (exponential and logarithmic functions; the chain rule for up to three functions, the product and quotient rules and their combinations; tan x, cot x, sec x and cosec x: their definitions, their derivatives used and derived; the inverse trigonometric functions sin⁻¹, cos⁻¹ and tan⁻¹ of a function; dx/dy = 1/(dy/dx); second and higher derivatives of a function given explicitly; a derivative's value at a point, its simplification; showing that a function satisfies a given differential equation)
- `CALC.implicit` — Implicit and logarithmic differentiation (dy/dx and d²y/dx² for a relation defined implicitly, the gradient or the equation of a tangent at a point, a curve's stationary points and where its tangent is vertical; logarithmic differentiation of extended products and quotients and of functions with the variable in an index, such as xˣ or x^(sin x), directed or not)
- `CALC.parametric` — Parametric differentiation (dy/dx and d²y/dx² for a curve defined parametrically, tangents and normals, the curve's stationary points; motion in a plane: velocity components and the instantaneous speed √((dx/dt)² + (dy/dt)²); y in terms of t found from a given dy/dx and x(t))
- `CALC.diff_applications` — Applications of differentiation (related rates with the relationship given or set up from the shape: spheres and balloons, cones, cylinders and tanks filling or leaking, ladders, rods, a rhombus, a spotlight's beam; rectilinear motion: velocity and acceleration from displacement, a = v dv/dx; optimisation in a context: the greatest or least value of a modelled quantity on its interval, the end points included; a rate of change in context)
- `CALC.standard_integrals` — Integration by standard results (the formulae list's integrals of sec²(ax), 1/√(a² − x²), 1/(a² + x²), 1/x and eᵃˣ, with linear substitutions and coefficients taken out; ∫f′(x)/f(x) dx and ∫g(f(x))f′(x) dx by recognition; rational functions, proper or improper, integrated through partial fractions; tan²x through sec²x − 1; definite integrals and exact values)
- `CALC.substitution` — Integration by substitution (a given or an evident substitution, for indefinite and definite integrals: dx replaced, the limits changed, the answer in the original variable; trigonometric substitutions such as x = a sin θ, x = tan θ, u = tan x)
- `CALC.by_parts` — Integration by parts (one or more applications; ln x and inverse trigonometric functions integrated as 1 × f(x); cyclic integration such as ∫eˣ sin x dx; a recurrence or reduction formula the question leads to; integration by parts with a function the question leaves unnamed)
- `CALC.int_applications` — Applications of integration (the area between a curve and an axis or between two curves, integration with respect to y, an area from symmetry; volumes of revolution about the x-axis or the y-axis; a limit of integration found from a given area or volume; displacement from velocity; integration in a context)
- `CALC.separable` — Separable differential equations (First-order separable differential equations (dy/dx = g(x)h(y): general and particular solutions, y expressed in terms of x; growth and decay, Newton's law of cooling, logistic population models through partial fractions, Torricelli's law, circuits; a constant found from data; the time for a value, a long-term value))
- `CALC.integrating_factor` — First-order linear equations (First-order linear differential equations (dy/dx + P(x)y = f(x) by an integrating factor: rearranged into standard form, general and particular solutions; mixing tanks, circuits, motion with resistance; the limit the solution approaches))
- `CALC.second_order` — Second-order linear equations (Second-order linear differential equations (a d²y/dx² + b dy/dx + cy = f(x) with constant coefficients: the auxiliary equation with real and distinct, equal or complex roots, the complementary function, a particular integral for a polynomial, exponential or trigonometric f(x), general and particular solutions from two initial conditions))

### ALG — Algebra, proof and number theory
- `ALG.partial_fractions` — Partial fractions (a proper rational function with a denominator of degree at most three: distinct linear factors, a repeated linear factor, an irreducible quadratic factor; an improper one reduced first by algebraic long division or otherwise; an improper fraction written as a polynomial and a proper fraction; the decomposition on its own)
- `ALG.functions` — Functions and graphs (vertical and non-vertical asymptotes of rational functions, the latter by division; stationary points and their nature, points of inflection and the change of concavity they need, greatest and least values on a closed interval; domain and range, continuity; odd, even or neither, shown algebraically or read from a graph; sketching a graph from its features; the graphs of related functions: modulus, inverse, the derivative, translations and reflections, a graph completed from its symmetry; the number of solutions of f(x) = k read from a graph)
- `ALG.binomial` — The binomial theorem (expanding (axᵖ + byᵠ)ⁿ and simplifying; the general term, a particular term, a coefficient, the term independent of x, an unknown constant from a given coefficient; binomial coefficients ⁿCᵣ and identities between them; an expansion used for an approximation; a complex number's power expanded in Cartesian form)
- `ALG.sequences` — Sequences and series (Arithmetic and geometric sequences and series (the nth term, the sum to n terms, the first term and the common difference or ratio from two terms; terms in a variable shown to form an arithmetic or geometric sequence; the sum to infinity and the condition for it, |r| < 1, a series in x and the values of x for which it converges; the least n for a sum to pass a value; the effect of scaling a sequence))
- `ALG.summation` — Summation formulae (Σr, Σr² and Σr³ and their combinations, such as Σ(ar + b) or Σr(r + 1), an expression found and factorised; sums between other limits as a difference of two sums, a limit in terms of a variable; sigma notation)
- `ALG.maclaurin` — Maclaurin expansions (a power series to a stated number of terms from the derivatives at zero; the standard series of eˣ, sin x, cos x and ln(1 ± x); expansions combined by substitution, product, squaring or composition; an expansion from a given derivative and a first term)
- `ALG.proof` — Methods of proof (a conjecture disproved by a counterexample, with its conclusion; the symbols ∃ and ∀, the negation of a statement; direct proof about integers: odd, even and consecutive integers in general form with their source set, divisibility, a statement decided true or false and proved; proof by contradiction, such as an irrationality; the contrapositive stated and used to prove; an algebraic or trigonometric identity, or a property of odd and even functions, proved on its own)
- `ALG.induction` — Proof by induction (sums, divisibility, inequalities, powers of a matrix, a formula for a derivative, de Moivre's theorem: the base case, the inductive hypothesis, the inductive step and the conclusion)
- `ALG.number_theory` — Number theory (Euclid's algorithm for the greatest common divisor of two positive integers, the divisor as a linear combination of the two and a multiple of it, ax + by = c; integers written in bases other than ten; the fundamental theorem of arithmetic)

### MVC — Matrices, vectors and complex numbers
- `MVC.gaussian` — Systems of linear equations (Gaussian elimination on a 3 × 3 augmented matrix to upper triangular form: a unique solution, no solution (inconsistency) or infinitely many (redundancy), the value of a parameter for each and the solution for a value of it; the point where three planes meet, or the condition for them to meet in a line, found by elimination; ill-conditioning: the solutions of related systems compared)
- `MVC.matrices` — Matrix algebra (sums, scalar multiples and products of matrices up to order three, conformability, equality; the transpose and its properties, the identity, orthogonal matrices; the determinant of a 2 × 2 or 3 × 3 matrix, singular matrices and the values that make one singular, det(AB) = det A det B; the inverse of a 2 × 2 or 3 × 3 matrix and whether it exists; matrix equations such as AM = B; powers and the inverse of a matrix from a relation such as A² = pA + qI)
- `MVC.transformations` — Transformation matrices (2 × 2 matrices for rotations about the origin, reflections in the axes and in y = ±x, and dilatations; combinations, multiplied in the right order; the transformation a matrix represents, or why it is not a rotation; powers of a rotation)
- `MVC.vector_product` — The vector product (a × b in three dimensions in component form, its magnitude; the scalar triple product a·(b × c) and its geometric meaning)
- `MVC.lines` — Lines in three dimensions (a line's equations in vector, parametric or symmetric form from suitable information; the angle between two lines; whether two lines intersect, and where; a line perpendicular to two others, the distance between skew lines when the question leads)
- `MVC.planes` — Planes (a plane's equation in vector, parametric or Cartesian form, its normal from a vector product; the point where a line meets a plane, or that it does not; the line of intersection of two planes, verified or found; how three planes meet; the angle between a line and a plane or between two planes; parallel planes and the distance between them)
- `MVC.complex_algebra` — Complex numbers in Cartesian form (addition, subtraction, multiplication and division by the conjugate; the conjugate, equality, real and imaginary parts; square roots; equations in z, z̄ and |z| solved by equating real and imaginary parts; the roots of a cubic or quartic with real coefficients when one complex root is given: the conjugate root, the quadratic factor and the division)
- `MVC.complex_polar` — The Argand diagram and polar form (complex numbers plotted, roots plotted; modulus and argument, the principal argument; Cartesian form to polar form and back, a number read from a diagram)
- `MVC.de_moivre` — De Moivre's theorem (powers with integer and fractional indices; the nth roots of a complex number, roots of unity, their sum; multiple-angle formulae: cos nθ and sin nθ in powers of cos θ and sin θ through the binomial expansion of (cos θ + i sin θ)ⁿ, and powers of cos θ and sin θ in multiple angles through z + 1/z)
- `MVC.loci` — Loci in the complex plane (the circle or straight line an equation such as |z − a| = r or |z − a| = |z − b| represents, a region an inequality gives, sketched or described)

### SKILLS — Skills
Cross-cutting: tested beside a content topic. Two, chosen from the specification's "reasoning skills to interpret
information and complex mathematical models" and "provide justification": proof is content here (`ALG.proof`,
`ALG.induction`), and problem solving is what the routine label already measures (a part needing a step of its own is
non-routine), so neither has a skill code.
- `SKILLS.justify` — Reasoning and justification (a reason, a conclusion or an interpretation in words that the part's marks are for: why a series has a sum to infinity, why a matrix has no inverse, whether a function is odd or even, that a point is a point of inflection, what the outcome of an elimination means, how two planes are related, the geometric meaning of a result, whether a value is possible, a comment on ill-conditioning; not a proof, and not a "show that" reached by calculation alone)
- `SKILLS.modelling` — Modelling in context (the mathematics formed from a real situation the question describes: a differential equation from a stated rate, a volume or a length from a shape, rates the question does not relate; or a result interpreted in its context: a long-term value, whether a claim holds, when a tank empties, the time something happened)

### OFF — Old course topics
Not on the current course: content the old AH course (the 2007–2015 papers; its arrangements of March 2001, units
Mathematics 1, 2 and 3 (AH)) or the CfE AH course (the 2016–2019 papers) had and the current course dropped.
- `OFF.other` — Other topics (anything else not on the current course; the question's note says what)

No content of the 2007–2019 papers was found off the current course. The old arrangements' content the current course
dropped (iterative schemes xₙ₊₁ = g(xₙ) and their convergence, the integral as the limit of a sum of rectangles,
Pascal's triangle) is not set in those papers, and the CfE course had the current one's content in three units. Still
on the current course, though they may look old: a reduction formula found by integration by parts step by step
(2011 Q16), cyclic integration by parts (2014 Q15), an infinite geometric series integrated term by term when the
question allows it (2013 Q17), powers of cos θ and sin θ written in multiple angles through z + 1/z (2008 Q16), de
Moivre's theorem proved by induction (2012 Q16), an identity between binomial coefficients (2015 Q9), the values of x
for which a geometric series in x converges (2014 Q14), ill-conditioning (2012 Q14), the shortest distance between
skew lines worked as the question leads (2007 Q15), a logistic model (2013 Q16), a function as the sum of an even and
an odd function (2015 Q14), a curve's tangent through its point of inflexion (2010 Q13).

## Relationships (`formulas`) — which relationships a question needs
Codes are the formulae of the formulae list printed on pages 2 and 3 of every paper since 2016 (the 2024–2026 list;
the 2016–2023 lists print the same formulae, 2016–2019's geometric sum without "r ≠ 1" and its rotation matrix in
square brackets). The old AH papers (2007–2015) printed no list: their candidates recalled these results, and a part
needing one takes its code the same. A part uses a formula when the candidate must take it from the list for the
part's marks, as its marking instructions use it: a standard derivative or integral the working needs (the
derivative of sec 3x uses `d/dx(secx)`; the integral of 4/(2x + 1) uses `∫(1/x)dx`), a summation formula substituted,
the binomial theorem expanded, de Moivre's theorem applied, a vector product worked. Not one merely mentioned in the
question or given in it, and not a result the list leaves out (the nth terms of sequences, the sum to infinity, the
chain, product and quotient rules, the integration by parts formula, Higher's derivatives and integrals of sin x, cos x
and xⁿ): a part needing only those has none. Use the code strings exactly.

Standard derivatives: `d/dx(sin⁻¹x)` (incl. sin⁻¹ of a function, with the chain rule), `d/dx(cos⁻¹x)`, `d/dx(tan⁻¹x)`, `d/dx(tanx)`, `d/dx(cotx)`, `d/dx(secx)`, `d/dx(cosecx)`,
`d/dx(lnx)` (incl. ln of a function, logarithmic differentiation), `d/dx(eˣ)` (incl. e to a function)
Standard integrals: `∫sec²(ax)dx` (incl. tan²x through sec²x − 1), `∫1/√(a²-x²)dx`, `∫1/(a²+x²)dx` (incl. after a coefficient is taken out, as in 1/(1 + 4x²)),
`∫(1/x)dx` (every logarithmic integral: 1/(ax + b), f′(x)/f(x), the linear terms of partial fractions), `∫eᵃˣdx`
Summations: `Sn=½n[2a+(n-1)d]`, `Sn=a(1-rⁿ)/(1-r)`, `Σr=n(n+1)/2`, `Σr²=n(n+1)(2n+1)/6`, `Σr³=n²(n+1)²/4`
Binomial theorem: `binomial-theorem` (an expansion, its general term or a particular term), `nCr=n!/(r!(n-r)!)` (a binomial coefficient worked from factorials: an identity between coefficients, an equation in n)
Maclaurin expansion: `Maclaurin` (a series from the derivatives at zero, or a standard series it gives written down and combined)
De Moivre theorem: `de-Moivre` (a power or a root of a complex number in polar form, multiple-angle formulae)
Vector product: `a×b(determinant)` (a vector product worked in components: a plane's normal, a direction perpendicular to two lines, a scalar triple product),
`a×b=|a||b|sinθn̂` (an angle or an area from the vector product's magnitude)
Matrix transformation: `rotation-matrix` (an anticlockwise rotation's matrix written down, used or recognised)
A part needing none of these has an empty list.

## Routine or non-routine — in Advanced Higher Mathematics
Non-routine parts are few: about one marked part in eight, fewer on Paper 1 (without a calculator: about one in
twenty) and more on Paper 2 (about one in six); the CfE papers about one in ten, the old AH's about one in seven. A
paper usually has two to six, most of them the later parts of its longer questions. The specification's question
paper brief puts "approximately 65% of marks" at level 'C' and uses "a stepped approach", but the marks beyond 'C' are
mostly in parts that apply a practised technique to a harder case, which stay routine; non-routine is kept for a part
that asks for a step, an insight or a combination the course does not practise as such. The demanding
techniques candidates learn stay routine: the reports call the standard differentiation and integration "standard
questions" (old AH 2014) and Gaussian elimination, second-order differential equations, the Euclidean algorithm,
partial fractions and binomial expansions "established techniques and routines" (2023–2025), whatever their length;
induction, the contrapositive and transformation matrices are practised every year, though many get them wrong.
Contexts are common (seals, a spotlight, a salt tank, the decathlon, a reservoir): a context alone does not make a part
non-routine.

Routine (`true`): the standard method, applied as the course practises it. Whatever a kind of question needs every
time it is set is routine, even when the question does not point it out and many candidates miss it.
- Statements the course teaches: a standard derivative or integral, the conjugate as a second root, the condition for
  a sum to infinity, the matrix of a rotation, a reflection or a dilatation, the general form of odd, even or
  consecutive integers with its source set, the contrapositive or the negation of a statement, the equations of
  asymptotes found by division, a counterexample to a simple statement with its conclusion.
- A technique applied as the course practises it: differentiation by the chain, product and quotient rules and the
  listed derivatives; implicit and parametric first derivatives and tangents; logarithmic differentiation when the
  question directs it; related rates with the relationship given or from a standard shape (sphere, cone, cylinder,
  ladder); velocity and acceleration from displacement; standard integrals, f′(x)/f(x), a given substitution with its
  limits changed, integration by parts once or twice; areas and volumes of revolution about either axis; separable
  and integrating-factor equations with an initial condition; second-order equations with each kind of root and a
  polynomial, exponential or trigonometric particular integral (the 2017 report: they "have appeared in recent course
  and unit assessments"); partial fractions of each kind; asymptotes; odd and even functions by f(−x); a binomial
  expansion, its general term and a particular term; the nth term, the sum and the sum to infinity of arithmetic and
  geometric sequences; the summation formulae with numerical limits; Maclaurin series from the derivatives or a
  standard series, combined when the question says "hence"; induction for sums, divisibility and matrix powers;
  direct proof of a parity or divisibility statement; the Euclidean algorithm, the divisor as a linear combination
  and its multiple, a number in another base; Gaussian elimination for a unique solution, inconsistency or
  redundancy with a parameter; matrix products, transposes, determinants and inverses, a singular matrix's parameter;
  powers and the inverse from A² = pA + qI (2016, 2021, 2025: the 2025 report asks centres to practise it);
  transformation matrices and their composition; the vector and scalar triple products; the equations, intersections
  and angles of lines and planes; complex arithmetic, square roots, the roots of a polynomial given one complex root;
  polar form; de Moivre's theorem for powers and roots; a multiple-angle formula when the question leads through the
  binomial expansion; a circle or a perpendicular bisector as a locus.
- The steps such a technique always takes, pointed out or not: the constant of integration and its evaluation, the
  limits changed with the variable, exact values without a calculator, simplification, the unit of a rate, two
  differences or two ratios checked to show a sequence is arithmetic or geometric, the source set of an integer's
  general form, the hypothesis and the conclusion of an induction, the division that finds a polynomial's remaining
  factor, the principal argument.
- "Show that" a given result follows from such a technique; the derivations the specification lists: the derivatives
  of tan x, cot x, sec x and cosec x, and 1 + tan²x = sec²x ("a simple, and commonly encountered, proof": 2022 P2
  Q13(b)).
- A question broken into steps: each step routine however long the whole; a "hence" using the part before as it was
  set up to be used (the volume from 2019 Q16(a)'s integral; the area as an integral the question has set up).
- An explanation or justification learnt as an answer: a geometric series has a sum to infinity because |r| < 1, a
  matrix has no inverse because its determinant is zero, a function is odd because f(−x) = −f(x), a system is
  inconsistent or redundant from its last row, two planes are parallel because their normals are multiples, a zero
  scalar triple product means coplanar vectors, a point of inflection needs a change of concavity.

Non-routine (`false`): the part asks for more than the standard method applied as practised.
- A method the question does not direct where the course's questions usually do: logarithmic differentiation
  undirected (2023 P2 Q10, "intended to be challenging because it did not direct candidates to use logarithmic
  differentiation").
- A step or an insight particular to the question that it does not lead the candidate to: vertical tangents where
  dy/dx is undefined (2019 Q10(b)); the end points and every solution considered for the greatest and least values
  (old AH 2014 Q13); the angle of a combined rotation used to find the least n with (AB)ⁿ = I (2023 P1 Q9(c)); an area
  seen as twice the integral just found (2022 P1 Q7(b)); a second solution of a geometric sequence's equation and its
  ratio found to verify a given equation (2019 Q17(c)).
- Results from several earlier parts or areas brought together in one part: the spotlight's rate (2022 P2 Q13(c),
  "this very challenging question ... much reading and interpretation was required"); a differential equation solved
  with the partial fractions and the integral of the parts before (2024 P2 Q13(c)); a line through two points found in
  earlier parts (2025 P1 Q8(c)); an identity combining de Moivre's theorem and the binomial expansion (2022 P2
  Q12(c)(i)). The old AH 2014 report: candidates "often have great difficulty in applying, in the same question,
  techniques from more than one area of mathematics".
- An unfamiliar or abstract form of a familiar task: y found from a given dy/dx and x(t) (2022 P2 Q11, "an unfamiliar
  style of question"); a limit of integration found from a given volume (2024 P2 Q8, "the unusual form of a volume of
  revolution question"); integration by parts with a function the question leaves unnamed (2026 P2 Q16); a matrix M
  with AM = B (2024 P1 Q4(b)); related rates with an inflow and an outflow combined (2025 P2 Q17); z + iz̄ worked in x
  and y and its argument (2025 P2 Q18(a)); a Maclaurin expansion from a given derivative (2023 P2 Q15).
- Cyclic integration by parts (2025 P2 Q16, among "the more challenging questions"; old AH 2014 Q15, where many
  "were stymied by the circular nature of the Integration by Parts", though its (a) counted as a standard question) and
  a substitution whose trigonometric manipulation is less familiar (2024 P1 Q8, "the more challenging elements of
  integration by substitution").
- A partial sum with a limit in terms of a variable (2017 Q10(b), "expected to be challenging"); the least n for a sum
  to pass a value found algebraically (2024 P2 Q9(c)).
- Reasoning beyond the learnt forms: a function's derivative or range reasoned from its symmetry and asymptote (2017
  Q12(c), "a high degree of understanding and precision"); why a matrix is not a rotation (2018 Q11(d)); whether a
  value is possible for a sum to infinity (2021 P2 Q11(d)(ii)).
- A model the question does not give: a differential equation formed from a description of rates, a relationship
  found from an unfamiliar figure before it is differentiated (the sphere, cone, cylinder and ladder aside), a
  context's result interpreted where the question leaves the reading to the candidate.

The older courses: the CfE AH (2016–2019) had the current content; the old AH (2007–2015) marked some content [A/B]
("the depth of treatment appropriate to grades A and B": second derivatives by implicit and parametric
differentiation, repeated integration by parts, an irreducible quadratic factor, de Moivre's theorem with fractional
indices and for multiple angles, systems without a unique solution, second-order equations with equal or complex
roots, the divisor as a linear combination), but its papers set that content every year and the 2014 report finds
candidates "confident and well-drilled on Vector Geometry, Differential Equations and other aspects of Calculus": it is
routine there too. For a part these lists leave borderline, the reports find that most candidates manage a technique
applied as practised, a "show that" by calculation and a given substitution; only some or a few manage, year after
year, a step the question does not point to, results from different areas combined, and a method the question leaves
them to choose.

## Challenging — in Advanced Higher Mathematics
Most Advanced Higher candidates have practised the routines thoroughly ("most seem to have thoroughly practised
routine techniques and procedures": 2017, 2019; the lists of "established techniques and routines" many used,
2023–2025): the parts fewer than half get right are mostly proof and the communication of a justification, graphs and
transformation matrices, the topics "not reinforced in the same way, such as complex numbers, vectors and matrices"
(2018), the second step of a technique (a second derivative after the first, expansions combined, a partial sum) and
parts that turn on algebra or on Higher knowledge. On the papers reported part by part (2022–2025) about a quarter of
the parts are challenging, a third in 2022 and a fifth in 2025 (whose papers proved less demanding than expected); the
reports comment on fewer than half the parts, and most of the rest are in their lists of established routines done
well. Built from the course reports for the old AH 2014 and for 2017–2019 and 2022–2025
(courses/ah-mathematics/reports/); no 2016 report was found, and the old AH's other years have none.

How the reports' words read: from 2022 they define "most" (over 70%; 2025: 70% or more), "many" (50–69%), "some"
(25–49%) and "a few" (under 25%). The earlier reports use the words undefined, with "the majority" for many or most;
"a minority", "only a minority", "relatively few", "few" and "very few" for some or a few; and "several", "a number
of" and "a significant minority" for a minority's error. A comment that many or most made an error means fewer than
half got the part right ("Most candidates made errors in stating the required subtraction": 2023 P1 Q7(b)); one that
some or a few made an error means most or many did not ("A few candidates attempted to process a geometric sequence
as if it were arithmetic": 2024 P1 Q3). Challenging is how candidates did, not what the setters meant: 2023 P2 Q10,
"intended to be challenging", had many good responses; 2017 Q9, a separable equation "assessed at unit level" with its
integral on the formula sheet, many "did not handle well". A non-routine part is not challenging for that alone.

Not challenging (`false`): what most or many candidates manage, year after year.
- Differentiation by the chain, product and quotient rules and the listed derivatives, inverse trigonometric functions
  included (old AH 2014 Q1; 2017 Q3; 2018 Q1(b); 2019 Q1; 2022 P1 Q1, most; 2023–2025's lists); dy/dx by implicit
  differentiation (2019 Q10(a); 2022 P1 Q4(a), most; 2025 P2 Q2); the first derivative of a parametric curve (old AH
  2014 Q4; 2019 Q5(a)); logarithmic differentiation (2017 Q11, "generally carried out well"; 2025 P2 Q5, many; 2023 P2
  Q10, many though undirected).
- Partial fractions of each kind (2017 Q2; 2018 Q2; 2023 P1 Q2; 2025 P2 Q3); a binomial expansion (2017 Q1; 2025 P1
  Q1) and, since 2023, its general term (2023 P2 Q5; 2024 P2 Q5(a), only some slipping with the negative term), which
  many could not find in 2014 (Q2) and 2018 (Q3(a)).
- Gaussian elimination (old AH 2014 Q3; 2017 Q5(a); 2022 P1 Q2, most; 2023 P1 Q3, many, some misreading the outcome;
  2024 P2 Q3; 2025 P1 Q8(a), most); the Euclidean algorithm and the divisor as a linear combination (2017 Q8; 2018
  Q5; 2022 P2 Q3, most; 2023 P2 Q6; 2024 P2 Q2; 2025 P2 Q4); a number in another base.
- Integration with a given substitution (2018 Q8; 2024 P1 Q8's first steps, many) and by parts once (old AH 2014
  Q15(a); 2019 Q16(a)).
- Second-order differential equations, homogeneous or not (old AH 2014 Q8, "handled very competently"; 2017 Q14,
  "generally handled the process well"; 2019 Q8; 2024 P2 Q4), though a slip in the particular integral or the
  simultaneous equations for the constants is common.
- Sequences and series: an nth term, a sum, a sum to infinity and why it exists (2017 Q4(a); 2018 Q14; 2024 P1 Q3;
  2024 P2 Q9(a), most; 2025 P2 Q13(d)(i), many).
- A Maclaurin expansion from the derivatives or a standard series (old AH 2014 Q9; 2018 Q17, "managed the basics
  well"; 2022 P1 Q5(a), most; 2024 P2 Q7(a), most).
- Complex numbers in Cartesian form multiplied or divided (2022 P1 Q3, most; 2025 P1 Q3); the roots of a polynomial
  given a complex root (2017 Q17(a); 2022 P2 Q7(a), (b), most); de Moivre's theorem for a power or roots once the
  polar form is right (2019 Q18(b)(i), many; 2024 P1 Q2(b)); the binomial expansion of (cos θ + i sin θ)ⁿ (2022 P2
  Q12(b), most).
- Determinants and matrix products (2017 Q7, "most ... were able to handle" the 2 × 2 determinant; 2019 Q2(a), (b)), a
  transpose (2025 P1 Q4(b)).
- Related rates with the relationship given or from a standard shape (2018 Q13(b); 2024 P2 Q10, many); the
  intersection of a line and a plane by substitution (2025 P1 Q8(b), many); a counterexample with its conclusion
  (2022 P1 Q6(a); 2023 P1 Q8(a), many).

Challenging (`true`): the kinds of task the reports find only some or a few manage, year after year.
- Proof, in every report ("Proof continues to present difficulties": 2017, 2022; "still presents difficulties": 2019):
  - induction: the hypothesis stated, the inductive step worked rather than the result assumed, the conclusion
    explicit, the algebra of the step (2018 Q12; 2022 P2 Q9, "only some managed to complete a proof"; 2025 P2 Q15;
    old AH 2014 Q7, many writing 2·2ᵏ = 4ᵏ);
  - direct proof about integers: the general form of odd, even or consecutive integers with its source set, a general
    odd number rather than the previous part's logic, a sum where a product was asked (2018 Q9; 2019 Q11(b)(ii); 2022
    P1 Q6(b); 2024 P2 Q11, few giving a source set);
  - the contrapositive stated and used (2017 Q13, confused with contradiction; 2019 Q11(b)(i), the majority unable to
    give it).
- A justification or a "show that" whose marks need the reasoning written: why a matrix has no inverse by the general
  condition (2019 Q2(c)); a given line verified as two planes' intersection (2019 Q15(a)); three terms shown to start
  an arithmetic or a geometric sequence by two pairs (2019 Q17(a); 2022 P2 Q6(a)); no stationary point (2022 P1
  Q4(c)); a relationship between derivatives (2022 P2 Q13(a)(ii)); why two planes are parallel (2018 Q16(d)); a
  function shown odd (2024 P1 Q5(a): only some; "not even" taken for odd). The 2019 report: "Many candidates found
  great difficulty in communicating explanations and logical processes."
- Graphs: a graph completed from an odd function's symmetry (2017 Q12, "only a minority"), a sketch with its features
  accurate (2019 Q3(b), many losing the mark through lack of care), a point of inflection shown by the change of
  concavity (2024 P1 Q5(b): only some equated f″(x) to zero, few considered concavity).
- Transformation matrices: a reflection's matrix, the transformation a matrix represents, a composition in the right
  order (2018 Q11: the majority could not give a reflection matrix, most multiplied in the wrong order, very few
  explained why P is not a rotation; 2024 P1 Q6(b), (c), many; 2023 P1 Q9(b)(i), many errors; 2023 P1 Q9(c), few).
- Matrices worked beyond the determinant: an inverse or a transpose used in a product (2017 Q7(a)(ii), (iii), many
  unable), the inverse from a relation such as A² = pA + qI (2025 P2 Q8(b): "Most candidates did not take an
  appropriate first step"), a matrix M with AM = B (2024 P1 Q4(b), some).
- Lines and planes beyond the standard intersection: a line's parametric equations from two points (2017 Q15(a), many
  unable), the line of intersection of two planes (2018 Q16(b), very few), where a line meets a plane in 2017 (Q15(c),
  a minority), the relationship between two planes justified (2018 Q16(d)).
- Complex numbers beyond Cartesian arithmetic: a locus (2018 Q10: many found its equation difficult to form, many
  expected a circle, very few worked geometrically); −1 in polar form and the roots that follow (old AH 2014 Q16); both square roots by de
  Moivre's theorem (2025 P2 Q18(b), a few); a multiple-angle identity justified (2022 P2 Q12(c)(i), some) or the
  imaginary part used without direction (2022 P2 Q12(c)(ii), most unable).
- The second step of a technique:
  - the second derivative of a parametric curve (2019 Q5(b): the majority without a valid strategy; 2024 P2 Q6(b), a
    few; 2025 P2 Q7(b) went better);
  - Maclaurin expansions combined by composition or squaring (2022 P1 Q5(b); 2024 P2 Q7(b), few composing; 2025 P2
    Q6(b), many not squaring);
  - a summation's expression simplified or factorised, and a partial sum (2017 Q10; 2019 Q7, only a minority could
    find a simple sum not on the list; 2023 P1 Q7(a), (b); 2025 P2 Q10, only a few factorising fully);
  - the integrating factor applied with rigour, its sign and the constant (2018 Q15(b); 2023 P2 Q7(a), many basic
    errors), the variables separated and a negative logarithm integrated (2017 Q9; 2024 P2 Q15(a), many not), a
    logarithm's coefficient (2025 P1 Q7, many not);
  - the simple integral after a substitution processed (2025 P2 Q11(a), only some), the Higher integration inside
    integration by parts (2022 P2 Q4: "Most candidates did not deal with the Higher integration correctly"), the form
    of a standard integral recognised (2023 P2 Q2, many not);
  - a volume about the y-axis (2017 Q16, many using the x-axis formula), linked to an earlier part (2022 P1 Q7(d)),
    taken to its exact value (2025 P2 Q11(b), a few); an area as twice an integral found (2022 P1 Q7(b), only a few);
  - cyclic integration by parts (old AH 2014 Q15; 2025 P2 Q16).
- A calculation that turns on a trap the reports name:
  - trigonometric exact values without a calculator (2023 P1 Q6 and Q9, "Many candidates demonstrated a lack of
    knowledge"; 2024 P1; 2022's advice);
  - algebra after a formula or a substitution (2023 P1 Q5, many making at least one elementary error; 2023 P1 Q7(a),
    many unable to manipulate; 2022 P1 Q7(c), many unable to divide; 2017 Q10(a));
  - a rate's units converted and stated (2023 P2 Q11(b), few converting litres; 2024 P2 Q10, many with a wrong or no
    unit);
  - the end points of an interval and every solution of a trigonometric equation (old AH 2014 Q13, only a minority);
  - an equation set to zero where the question wants it undefined (2019 Q10(b), most).
- A question like a familiar one but asking something else, answered as the familiar one: a sequence treated as given
  to be geometric when it is to be shown (2019 Q17(a)); a Maclaurin expansion multiplied out where the question wants
  composition (2024 P2 Q7(b)); a Maclaurin expansion of a linear expression produced (2022 P1 Q5(b)); the
  instantaneous speed's formula and the diagram related to the equations (2017 Q18(a), few; Q18(b), many finding it
  very difficult).

Costing some candidates a mark, not challenging alone: the laws of logarithms and indices (2023 P2 Q10, Q13; 2024 P2
Q13, Q15; 2025 P2 Q5), brackets in a general term (2023 P2 Q5(a)), the original limits kept after a substitution
(2022 P1 Q7(a)), the negative sign of an integrating factor (2025 P2 Q14), a decimal where an exact value is asked
(2025 P2 Q11(b)), a new variable used without definition (2024 P2 Q10; 2025 P2 Q17), a missing constant of integration
(2018 Q15(b)).
