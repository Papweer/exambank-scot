# Advanced Higher Mathematics of Mechanics: classification vocabulary

The course's own vocabulary for the classification: its topics and its relationships. The fields themselves are defined
for every course in `shared/classification/fields.md`, and the kinds of task are the mathematics family's
(`shared/classification/kinds/mathematics.md`); `docs/courses/classification.md` says how a course is classified. Use
the codes exactly.

## Topics
A part's topic is the content its marks test (`FEM`, `MOT`, `TECH`). The course has no skills codes, so a part's skills
are always empty: a part on a model's assumptions, or a reason given about an earlier result, takes that result's
topic. A question's unit is the unit with most of its marks.

A part takes the topic of the mechanics its marks test: the differentiation, integration or algebra inside a
mechanics problem is that problem's topic. Variable acceleration integrated for a velocity is `MOT.linear`, the
partial fractions in a differential equation of motion `MOT.newton`, the integral for a lamina's centre of mass
`FEM.centre_of_mass`. `TECH` is for a part whose marks are mostly for one of its techniques and need no mechanics beyond
what a symbol stands for: a part set as pure mathematics (differentiate, integrate, solve a differential equation, a
related rate with no forces), as most papers set among their questions, or an equation in v and t differentiated
implicitly for an acceleration.

Where a part fits two topics, the one its marks are mainly for: a collision's speed before a projectile's flight is
`FEM.momentum`, the flight `MOT.projectiles`; energy conserved around a vertical circle is `FEM.energy`, the reaction
or tension at a point of it `MOT.circular`; Hooke's law used for an equilibrium is `FEM.equilibrium`, and for simple
harmonic motion `MOT.shm`.

The current course is the Advanced Higher Mathematics of Mechanics specification valid from session 2019–20 (version
2.0, May 2019), its papers from 2021 (no paper was sat in 2020; 2021's is the year's assessment resource): one paper,
100 marks in 3 hours, a calculator allowed, 90 marks in 2021–2023. The CfE AH papers (2016–2019: 100 marks) were set
for a course of the same content; their questions are on the course. A formulae list is printed on page 2 of each
paper.

Kinds in this course: almost every mechanics question is set in a physical situation, so a physical setting alone does
not make a part `context`. A standard mechanics calculation using one practised method (resolving forces, Hooke's law,
work and power, conservation of energy or momentum, circular motion, SHM equations, projectiles, nearest approach,
variable acceleration, centre of mass) is `technique`, as is a standard pure technique (`TECH`). A part that combines
methods or sets up equations from conditions is `problem`. Reserve `context` for parts whose main demand is turning a
real-world description into a mathematical model or interpreting a result in that real-world setting, and `proof` for
deriving a general symbolic result or showing that a motion is simple harmonic.

### FEM — Forces, energy and momentum
- `FEM.momentum` — Impulse and momentum
- `FEM.work` — Work and power
- `FEM.energy` — Kinetic and potential energy
- `FEM.moments` — Moments
- `FEM.centre_of_mass` — Centre of mass
- `FEM.equilibrium` — Equilibrium
- `FEM.friction` — Friction

### MOT — Straight line, periodic and parabolic motion
- `MOT.linear` — Motion in one dimension
- `MOT.vectors` — Motion with vectors
- `MOT.newton` — Newton's second law
- `MOT.projectiles` — Projectiles
- `MOT.circular` — Circular motion
- `MOT.shm` — Simple harmonic motion

### TECH — Mathematical techniques for mechanics
- `TECH.partial_fractions` — Partial fractions
- `TECH.differentiation` — Differentiating
- `TECH.implicit` — Implicit and parametric differentiation
- `TECH.integration` — Integrating by standard results
- `TECH.substitution` — Integration by substitution and parts
- `TECH.applications` — Applications of integration
- `TECH.diff_equations` — Differential equations

## Relationships (`formulas`) — which relationships a question needs
Codes are the formulae of the formulae list printed on page 2 of every paper. A part uses a formula when the candidate
must take it from the list for the part's marks, as its marking instructions use it: a simple harmonic motion equation
substituted into, Newton's inverse square law applied, a lamina's centre of mass integrated, a listed derivative or
integral used. Not one given in the question, and not a result the list leaves out (the equations of uniform
acceleration, F = ma, kinetic and potential energy, momentum, the chain, product and quotient rules): a part needing
only those has none.

Forces and motion: `F=GMm/r²`, `v²=ω²(a²-x²)`, `x=asin(ωt+α)`
Centre of mass: `triangle-centre`, `semicircle-centre`, `lamina-x`, `lamina-y`
Standard derivatives: `d/dx(tanx)`, `d/dx(secx)`, `d/dx(cosecx)`, `d/dx(lnx)`, `d/dx(eˣ)`
Standard integrals: `∫sec²(ax)dx`, `∫(1/x)dx`, `∫eᵃˣdx`
