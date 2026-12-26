# Advanced Higher Mathematics: classification vocabulary

The course's own vocabulary for the classification: its topics and its relationships. The fields themselves are defined
for every course in `shared/classification/fields.md`, and the kinds of task are the mathematics family's
(`shared/classification/kinds/mathematics.md`); `docs/courses/classification.md` says how a course is classified. Use
the codes exactly.

## Topics
A part's topic is the content its marks test (`CALC`, `ALG`, `MVC`). The course has no skills codes, so a part's skills
are always empty: a reason or an interpretation given about an earlier result takes that result's topic. A question's
unit is the unit with most of its marks.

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
- `CALC.differentiation` — Differentiation
- `CALC.implicit` — Implicit and logarithmic differentiation
- `CALC.parametric` — Parametric differentiation
- `CALC.diff_applications` — Applications of differentiation
- `CALC.standard_integrals` — Integration by standard results
- `CALC.substitution` — Integration by substitution
- `CALC.by_parts` — Integration by parts
- `CALC.int_applications` — Applications of integration
- `CALC.separable` — Separable differential equations
- `CALC.integrating_factor` — First-order linear equations
- `CALC.second_order` — Second-order linear equations

### ALG — Algebra, proof and number theory
- `ALG.partial_fractions` — Partial fractions
- `ALG.functions` — Functions and graphs
- `ALG.binomial` — The binomial theorem
- `ALG.sequences` — Sequences and series
- `ALG.summation` — Summation formulae
- `ALG.maclaurin` — Maclaurin expansions
- `ALG.proof` — Methods of proof
- `ALG.induction` — Proof by induction
- `ALG.number_theory` — Number theory

### MVC — Matrices, vectors and complex numbers
- `MVC.gaussian` — Systems of linear equations
- `MVC.matrices` — Matrix algebra
- `MVC.transformations` — Transformation matrices
- `MVC.vector_product` — The vector product
- `MVC.lines` — Lines in three dimensions
- `MVC.planes` — Planes
- `MVC.complex_algebra` — Complex numbers in Cartesian form
- `MVC.complex_polar` — The Argand diagram and polar form
- `MVC.de_moivre` — De Moivre's theorem
- `MVC.loci` — Loci in the complex plane

## Relationships (`formulas`) — which relationships a question needs
Codes are the formulae of the formulae list printed on pages 2 and 3 of every paper since 2016 (the 2024–2026 list; the
2016–2023 lists print the same formulae, 2016–2019's geometric sum without "r ≠ 1" and its rotation matrix in square
brackets). The old AH papers (2007–2015) printed no list: their candidates recalled these results, and a part needing
one takes its code the same. A part uses a formula when the candidate must take it from the list for the part's marks,
as its marking instructions use it: a standard derivative or integral the working needs (the derivative of sec 3x uses
`d/dx(secx)`; the integral of 4/(2x + 1) uses `∫(1/x)dx`), a summation formula substituted, the binomial theorem
expanded, de Moivre's theorem applied, a vector product worked. Not one merely mentioned in the question or given in it,
and not a result the list leaves out (the nth terms of sequences, the sum to infinity, the chain, product and quotient
rules, the integration by parts formula, Higher's derivatives and integrals of sin x, cos x and xⁿ): a part needing only
those has none.

Standard derivatives: `d/dx(sin⁻¹x)` (incl. sin⁻¹ of a function, with the chain rule), `d/dx(cos⁻¹x)`, `d/dx(tan⁻¹x)`, `d/dx(tanx)`, `d/dx(cotx)`, `d/dx(secx)`, `d/dx(cosecx)`,
`d/dx(lnx)` (incl. ln of a function, logarithmic differentiation), `d/dx(eˣ)` (incl. e to a function)
Standard integrals: `∫sec²(ax)dx` (incl. tan²x through sec²x − 1), `∫1/√(a²-x²)dx`, `∫1/(a²+x²)dx` (incl. after a coefficient is taken out, as in 1/(1 + 4x²)),
`∫(1/x)dx` (every logarithmic integral: 1/(ax + b), f′(x)/f(x), the linear terms of partial fractions), `∫eᵃˣdx`
Summations: `Sn=½n[2a+(n-1)d]`, `Sn=a(1-rⁿ)/(1-r)`, `Σr=n(n+1)/2`, `Σr²=n(n+1)(2n+1)/6`, `Σr³=n²(n+1)²/4`
Binomial theorem: `binomial-theorem` (an expansion, its general term or a particular term), `nCr=n!/(r!(n-r)!)` (a binomial coefficient worked from factorials: an identity between coefficients, an equation in n)
Maclaurin expansion: `Maclaurin` (a series from the derivatives at zero, or a standard series it gives written down and combined)
De Moivre theorem: `de-Moivre` (a power or a root of a complex number in polar form, multiple-angle formulae)
Vector product: `a×b(determinant)` (a vector product worked in components: a plane's normal, a direction perpendicular to two lines, a scalar triple product)
Matrix transformation: `rotation-matrix` (an anticlockwise rotation's matrix written down, used or recognised)
