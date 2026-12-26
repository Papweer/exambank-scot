# Advanced Higher Mathematics: classification vocabulary

The course's own vocabulary for the classification: its topics, its relationships, and what challenging looks like in
it. The fields themselves are defined for every course in `shared/classification/fields.md`, and the kinds of task are
the mathematics family's (`shared/classification/kinds/mathematics.md`); `docs/courses/classification.md` says how a
course is classified. Use the codes exactly.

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
(25–49%) and "a few" (under 25%). The earlier reports use the words undefined, with "the majority" for many or most; "a
minority", "only a minority", "relatively few", "few" and "very few" for some or a few; and "several", "a number of" and
"a significant minority" for a minority's error. A comment that many or most made an error means fewer than half got the
part right ("Most candidates made errors in stating the required subtraction": 2023 P1 Q7(b)); one that some or a few
made an error means most or many did not ("A few candidates attempted to process a geometric sequence as if it were
arithmetic": 2024 P1 Q3). Challenging is how candidates did, not what the setters meant: 2023 P2 Q10, "intended to be
challenging", had many good responses; 2017 Q9, a separable equation "assessed at unit level" with its integral on the
formula sheet, many "did not handle well". An unfamiliar part is not challenging for that alone.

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
