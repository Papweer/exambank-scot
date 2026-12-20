# Advanced Higher Mathematics of Mechanics: classification vocabulary

The course's own vocabulary for the classification: its topics, its relationships, and what routine and challenging
look like in it. The fields themselves are defined for every course in `shared/classification/fields.md`, and the
kinds of task are the mathematics family's (`shared/classification/kinds/mathematics.md`);
`docs/courses/classification.md` says how a course is classified. Use the codes exactly.

## Topics
A part's topic is the content its marks test (`FEM`, `MOT`, `TECH`); its skills are the `SKILLS` topics it also tests,
and its topic too only when it has no content of its own. A question's unit is the content unit with most of its
marks, `SKILLS` only when it has no content topic.

A part takes the topic of the mechanics its marks test: the differentiation, integration or algebra inside a
mechanics problem is that problem's topic. Variable acceleration integrated for a velocity is `MOT.linear`, the
partial fractions in a differential equation of motion `MOT.newton`, the integral for a lamina's centre of mass
`FEM.centre_of_mass`. `TECH` is for a part set as pure mathematics with no mechanics in it (differentiate, integrate,
solve a differential equation, a related rate with no forces), as most papers set among their questions.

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
- `FEM.momentum` — Impulse and momentum (Impulse, change in momentum and conservation of momentum)
- `FEM.work` — Work and power (work done by a constant or a variable force, in one or two dimensions; power as the rate of doing work)
- `FEM.energy` — Kinetic and potential energy (gravitational, elastic and in Newton's inverse square law; the work-energy principle; conservation of energy)
- `FEM.moments` — Moments (The turning effect of a force (moments, equilibrium, a rod on the point of tipping or turning))
- `FEM.centre_of_mass` — Centre of mass (The centre of mass (particles on a line or in a plane, standard uniform laminas, a lamina bounded by a curve by integration))
- `FEM.equilibrium` — Equilibrium (Equilibrium by Newton's first and third laws (resolving forces, connected particles, the resultant, Hooke's law))
- `FEM.friction` — Friction (Static and limiting friction on bodies in equilibrium (F ≤ μR, μ = tan λ))

### MOT — Straight line, periodic and parabolic motion
- `MOT.linear` — Motion in one dimension (displacement, velocity and acceleration graphs; calculus; the equations of motion and deriving them)
- `MOT.vectors` — Motion with vectors (Displacement, velocity and acceleration vectors (resultant and relative motion, navigation, winds and currents, collision, nearest approach))
- `MOT.newton` — Newton's second law (equations of motion for practical problems, acceleration as a function of time or displacement, smooth and rough inclined planes)
- `MOT.projectiles` — Projectiles (time of flight, greatest height, range and their derivation, the trajectory, the maximum range, projection from a different level)
- `MOT.circular` — Circular motion (Motion in horizontal and vertical circles (uniform angular velocity, skidding and banking, Newton's inverse square law for satellites and moons, conservation of energy in a vertical circle))
- `MOT.shm` — Simple harmonic motion (showing a motion is SHM; the equations for speed, period, amplitude and position; starting away from the centre; Hooke's law with strings and springs)

### TECH — Mathematical techniques for mechanics
- `TECH.partial_fractions` — Partial fractions (distinct linear, irreducible quadratic and repeated linear factors, improper functions)
- `TECH.differentiation` — Differentiating (eˣ, ln x, tan x, cot x, sec x, cosec x, the chain, product and quotient rules and their combinations)
- `TECH.implicit` — Implicit and parametric differentiation (Implicit and parametric differentiation and related rates (first and second derivatives, dy/dx = 1/(dx/dy), practical related rates))
- `TECH.integration` — Integrating by standard results (eˣ, 1/x, sec²x, g(f(x))f′(x), f′(x)/f(x), partial fractions)
- `TECH.substitution` — Integration by substitution and parts (Integrating with a given substitution, and by parts)
- `TECH.applications` — Applications of integration (areas and volumes of revolution)
- `TECH.diff_equations` — Differential equations (first-order separable, and first- or second-order linear as the course sets them, with initial conditions)

### SKILLS — Skills
Cross-cutting: tested beside a content topic.
- `SKILLS.modelling` — Modelling (forces and motions set up from a real situation described, what a model leaves out, a diagram of forces)
- `SKILLS.justify` — Reasoning and justification (a reason or a conclusion in words that the part's marks are for: why a motion is simple harmonic, whether a particle reaches a point, an interpretation of a result)

### OFF — Old course topics
Not on the current course: content older papers had and the current course dropped.
- `OFF.other` — Other topics (anything else not on the current course; the question's note says what)

## Relationships (`formulas`) — which relationships a question needs
Codes are the formulae of the formulae list printed on page 2 of every paper. A part uses a formula when the candidate
must take it from the list for the part's marks, as its marking instructions use it: a simple harmonic motion equation
substituted into, Newton's inverse square law applied, a lamina's centre of mass integrated, a listed derivative or
integral used. Not one given in the question, and not a result the list leaves out (the equations of uniform
acceleration, F = ma, kinetic and potential energy, momentum, the chain, product and quotient rules): a part needing
only those has none. Use the code strings exactly.

Forces and motion: `F=GMm/r²`, `v²=ω²(a²-x²)`, `x=asin(ωt+α)`
Centre of mass: `triangle-centre`, `semicircle-centre`, `lamina-x`, `lamina-y`
Standard derivatives: `d/dx(tanx)`, `d/dx(cotx)`, `d/dx(secx)`, `d/dx(cosecx)`, `d/dx(lnx)`, `d/dx(eˣ)`
Standard integrals: `∫sec²(ax)dx`, `∫(1/x)dx`, `∫eᵃˣdx`
A part needing none of these has an empty list.

## Routine or non-routine — in Advanced Higher Mathematics of Mechanics
Non-routine parts are a minority: about one marked part in ten. Each paper has its share of pure techniques, nearly
always routine, and of standard mechanics problems. A long working or a real context does not make a part
non-routine.

Routine (`true`): the standard method, applied as the course practises it.
- The techniques: differentiation by the rules, implicit and parametric first derivatives, partial fractions, a given
  substitution, integration by parts, a volume of revolution, a separable or second-order differential equation.
- The standard mechanics: uniform acceleration, variable acceleration integrated, resolving on an inclined plane, a
  moment about a point, conservation of momentum, the work-energy principle, a projectile's time, range and height,
  horizontal circular motion, banking, Newton's inverse square law for a satellite, a lamina's centre of mass, relative
  velocity and nearest approach, Hooke's law for an equilibrium, showing a motion is simple harmonic when the question
  leads to it, the equations of simple harmonic motion.
- The steps such a problem always takes: resolving both ways, the friction's direction, the sign of a magnitude, a
  constant of integration from a starting condition.
- Deriving the results the specification lists (the equations of motion, a projectile's range and trajectory).

Non-routine (`false`): the part asks for more than the standard method applied as practised.
- The way is the candidate's to find: a situation whose forces or stages the question does not lay out, two bodies with
  different start times, a motion in several phases, a relative-velocity problem set up from a description.
- An unfamiliar form of a practised problem: a differential equation of motion formed from a description of the
  forces, a quartic reached in a trajectory, a slope that is part of a circle in an energy problem, a gravitational
  context needing the law applied at two places.
- Results from several areas brought together: energy with circular motion for a leaving point, simple harmonic motion
  with elasticity for a string that goes slack.
- Reasoning beyond the learnt forms: a condition for a motion to continue, a limit of a model.

## Challenging — in Advanced Higher Mathematics of Mechanics
The reports list what candidates did well and found demanding. From 2022 the words are defined: "most" (over 70%),
"many" (50–69%), "some" (25–49%) and "a few" (under 25%). Challenging is how candidates did, not what the setters
meant. The pure techniques are done well; the parts fewer than half manage are mostly set-ups of a physical situation.

Not challenging (`false`): what most or many candidates manage, year after year: the product rule, integration by
substitution and by parts, a volume of revolution, a second-order differential equation (2025 Q2, Q4, Q9, Q13, Q15); a
projectile (2025 Q1); P = Fv (2025 Q3); resolving on an inclined plane (2025 Q8); Hooke's law in an equilibrium (2025
Q11(a)); nearest approach by vectors (2025 Q5).

Challenging (`true`): what fewer than half manage, or the parts a report says many or most did not gain.
- Variable acceleration, where candidates use the uniform equations (2025 Q7, Q17), and a velocity-time graph for an
  exponential motion with the distance from its area (2024 Q12).
- Resultant velocity set up from a description (2025 Q10(a)).
- Equations of motion for two bodies (2024 Q15).
- Showing a motion is simple harmonic (2025 Q18(a)); elasticity (2025 Q18, Q20).
- Circular motion in a gravitational context, algebraically (2024 Q17); a slope that is part of a circle (2024 Q10).
- A quartic equation in a trajectory (2025 Q16(b)(ii)).
