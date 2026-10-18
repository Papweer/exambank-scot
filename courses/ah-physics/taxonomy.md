# Advanced Higher Physics: classification vocabulary

The course's own vocabulary for the classification: its topics, its relationships, and what routine and challenging
look like in it. The fields themselves are defined for every course in `shared/classification/fields.md`, and the
kinds of task are the sciences' (`shared/classification/kinds/sciences.md`); `docs/classification.md` says how a
course is classified. Use the codes exactly.

## Topics
A part's topic is the content its marks test (`ROT`, `QW`, `EM`); its skills are the `SKILLS` topics it also tests,
and its topic too only when it has no content of its own. A question's unit is the content unit with most of its marks,
`SKILLS` only when it has no content topic. Calculus takes the topic of the physics it serves (a displacement from a
given velocity is `ROT.kinematics`; showing that an expression satisfies SHM is `QW.shm`), and so does a unit conversion
(light-years, astronomical units, electronvolts, revolutions per minute). A charged particle moving in a magnetic field
is `QW.particles_from_space` when it comes from space (cosmic rays, the solar wind, particles in the Earth's magnetic
field) and `EM.magnetism` in apparatus (accelerators, velocity selectors, mass spectrometers, bubble chambers, magnetic
bottles), as the specification places it. A star's luminosity, temperature and radius are `ROT.stellar_physics`;
black-body radiation as evidence for quantum theory (the ultraviolet catastrophe) is `QW.quantum`. Escape velocity is
`ROT.gravitation`; black holes and the Schwarzschild radius are `ROT.general_relativity`.

The current course is the Advanced Higher specification in force since session 2019–20 (its papers from 2020; none
was sat in 2020 or 2021); its 2026 edition (a 130-mark paper from 2027) has the same content. The CfE AH papers
(2016–2019) and the Revised AH papers (2013–2015) were set for courses with the same units and, in all but wording, the
same content: their questions are on the course. The old AH papers (2007–2015) were set for a course in three units
(Mechanics; Electrical Phenomena; Wave Phenomena), most of whose content is in these topics.

### ROT — Rotational motion and astrophysics
- `ROT.kinematics` — Kinematic relationships (velocity and acceleration as the first and second derivatives of displacement, differentiating a given displacement or velocity and integrating a given velocity or acceleration between limits, deriving v = u + at and s = ut + ½at² by calculus, the equations of motion for a constant acceleration, gradients of and areas under motion–time graphs, sketching a motion's graph)
- `ROT.angular_motion` — Angular motion (the radian and conversions from degrees and revolutions per minute, angular displacement, velocity and acceleration, the angular equations of motion, s = rθ, v = rω and a_t = rα, angular velocity from period and frequency, centripetal acceleration and force and the forces that provide it: tension, friction, a reaction, weight; conical pendulums, vertical circles, rotating rides, losing contact or sliding, the direction of motion once the force goes)
- `ROT.rotational_dynamics` — Rotational dynamics (torque and an unbalanced torque, frictional torque, moment of inertia and its dependence on mass and its distribution about the axis, I = Σmr² and the rod, disc and sphere relationships, a body's moment of inertia as the sum of its parts', τ = Iα, angular momentum L = mvr = Iω and its conservation: stating the principle, masses dropped onto turntables, skaters and divers, collapsing stars; rotational kinetic energy and energy conservation for rolling bodies and for flywheels turned by falling masses)
- `ROT.gravitation` — Gravitation (astronomical units and light-years in metres, gravitational field strength and its definition, field lines around one body and two, Newton's law of gravitation, circular orbits: speed, period, T² against r³, a central body's mass; gravitational potential and its definition, V = −GM/r, gravitational potential energy and its change between orbits, an orbit's total energy, the energy to move a mass independent of the path; escape velocity: its definition, derivation and use)
- `ROT.general_relativity` — General relativity (inertial and non-inertial frames, special and general relativity compared, the equivalence principle and its consequences: clocks running at different rates with height or acceleration, light bending in an accelerating frame; spacetime, mass curving it and gravity as its curvature, geodesics, gravitational lensing, world lines of stationary, steadily moving and accelerating objects; black holes: the event horizon, an escape velocity equal to c, time frozen at the horizon for a distant observer, the Schwarzschild radius)
- `ROT.stellar_physics` — Stellar physics (stars as black bodies: luminosity, apparent brightness, distance, power per unit area, radius and surface temperature, b = L/4πd², P/A = σT⁴, L = 4πr²σT⁴; how stars form; the proton–proton chain and its particles; the Hertzsprung–Russell diagram: main sequence, giants, supergiants, white dwarfs, a star placed on it, its colour and properties read from it; leaving the main sequence: core hydrogen fusion ends, shell fusion, expansion and cooling, helium fusion; a star's mass setting its lifetime and its fate as a white dwarf, a neutron star or a black hole)

### QW — Quanta and waves
- `QW.quantum` — Introduction to quantum theory (what classical physics cannot explain: black-body radiation and the ultraviolet catastrophe, line spectra, the photoelectric effect; E = hf; the Bohr model: quantised angular momentum mvr = nh/2π, the principal quantum number, energy levels and spectra; wave–particle duality and its evidence: electron diffraction, single particles through a double slit, the photoelectric effect, Compton scattering; the de Broglie wavelength λ = h/p, a photon's momentum, when a particle's wave-like behaviour shows; the Heisenberg uncertainty principle in position and momentum and in energy and time, its implications for measurement; quantum tunnelling)
- `QW.particles_from_space` — Particles from space (cosmic rays: their origin and composition, the showers they make in the atmosphere, muons; the solar wind as a plasma of charged particles; charged particles in the Earth's magnetic field: the magnetic force, circular and helical paths, radius, period and pitch, aurorae and the poles)
- `QW.shm` — Simple harmonic motion (its definition by a restoring force or acceleration proportional and opposite to the displacement, a = −ω²y and showing by calculus that y = A sin ωt or A cos ωt satisfies it, ω = 2πf = 2π/T, F = −ky and ω = √(k/m), v = ±ω√(A² − y²), maximum speed and acceleration, kinetic and potential energy, graphs of displacement, velocity, acceleration and energy, pendulums and masses on springs, under-, critical and over-damping)
- `QW.waves` — Waves (a wave's energy and amplitude, E = kA²; the travelling-wave equation y = A sin 2π(ft − x/λ): frequency, wavelength, speed and direction from it, the equation of a changed or reflected wave; phase difference and phase angle; stationary waves: two waves travelling in opposite directions, nodes, antinodes, harmonics, resonance in strings and tubes)
- `QW.interference` — Interference (coherence and the conditions for constructive and destructive interference; optical path difference, opd = n × gpd, and phase; the phase change of π on reflection at a denser medium; division of amplitude: thin films and their colours, wedge fringes Δx = λl/2d, non-reflecting coatings d = λ/4n and their tint; division of wavefront: Young's slits Δx = λD/d, two-dimensional patterns from meshes and tracks)
- `QW.polarisation` — Polarisation (plane-polarised waves, only transverse waves polarised, polarisers and analysers, polarisation by reflection: Brewster's angle and n = tan i_p and its derivation, polarising sunglasses and glare, screens, testing whether light is polarised)

### EM — Electromagnetism
- `EM.electric_fields` — Electric fields (electric field and field strength and their definitions, field patterns around point charges, systems of charges and between plates, Coulomb's law, field strength and potential around point charges and systems of charges, electrical potential and its definition, the energy to move a charge independent of the path; uniform fields: F = QE, V = Ed, W = QV; charged particles accelerated and deflected in uniform fields, Millikan's oil-drop experiment, the electronvolt, a charged particle's closest approach to a nucleus)
- `EM.magnetism` — Magnetic fields and forces (the magnetic effect of moving electrons, ferromagnetism, field patterns of magnets, solenoids and the Earth, gravitational, electrostatic, magnetic and nuclear forces compared in strength and range, B = μ0I/2πr around a wire, the force on a wire F = IlB sinθ, forces between wires, motors and pumps; the force on a moving charge F = qvB and its circular or helical path in apparatus: accelerators and cyclotrons, velocity selectors, mass spectrometers, bubble chambers, magnetic bottles, the Hall effect)
- `EM.circuits` — Circuits (RC circuits: current and p.d. against time while charging and discharging, the time constant τ = RC and its definition, 63% and 37%, fully charged or discharged after about 5τ, the time constant from a graph; capacitive reactance X_C = V/I = 1/2πfC; inductors: self-inductance, Lenz's law, back EMF ε = −L dI/dt, the growth and decay of current, energy stored E = ½LI², the large back EMF when the current stops: neon lamps, sparks, protective diodes; inductive reactance X_L = V/I = 2πfL; capacitors and inductors in a.c. circuits: current against frequency, filters and crossovers, resonance where the reactances are equal)
- `EM.em_radiation` — Electromagnetic radiation (the unification of electricity and magnetism, electromagnetic waves as electric and magnetic fields oscillating in phase, perpendicular to each other and to the direction of travel, c = 1/√(ε0μ0) and a wave's speed in a medium from its permittivity and permeability)

### SKILLS — Skills
Cross-cutting: tested beside a content topic.
- `SKILLS.uncertainty` — Uncertainties (scale-reading, random, calibration and systematic uncertainties; a mean of repeated readings and its random uncertainty; absolute and fractional or percentage uncertainties; combining uncertainties in one measurement and in a value calculated from several, a power's included, one under a third of another ignored; the uncertainty in a gradient or intercept; significant figures in a result and its uncertainty; the dominant uncertainty)
- `SKILLS.data` — Data and graphs (what to plot to give a straight line, drawing a graph with a line of best fit and error bars, a gradient or intercept read and a constant found from it, graphing software's equation and uncertainties used, what an intercept means)
- `SKILLS.experimental` — Experimental methods and evaluation (describing an experiment or a measurement and its circuit, a source of systematic uncertainty and why a line misses the origin, why many fringes or oscillations are measured, an improvement to accuracy or precision, accuracy and precision told apart, evaluating a procedure, a result or a claim)
- `SKILLS.open` — Open-ended "use your knowledge of physics" question

### OFF — Off-spec (old course)
Not on the current course: content the old AH course (the 2007–2015 papers; its arrangements, fourth edition, 2004)
had and the current course dropped.
- `OFF.relativistic` — Relativistic mass and energy (a moving body's relativistic mass and its speed, its energy E = mc² at relativistic speed, relativistic effects above about a tenth of the speed of light in accelerators and cyclotrons)
- `OFF.doppler` — The Doppler effect (the frequency heard from a moving source of sound or by a moving observer, its derivation from wavefronts, radar speed checks, the shift of a star's spectral lines in a binary system or from its motion)
- `OFF.conductors` — Conductors in electric fields (charging by induction, the charge on a conductor's surface, no field and a constant potential inside a hollow conductor, an uncharged conductor attracted to a charged one)
- `OFF.particles` — Elementary particles and quarks (the quark make-up and charges of protons, neutrons and mesons, baryon number, a quark changing in beta decay, the weak force's link with beta decay: the old course's forces of nature, now Higher's)
- `OFF.other` — anything else not on the current course (the question's note says what), such as the definition of the tesla

Still on the current course, though they may look old: angular motion and rotational dynamics, gravitation, escape
velocity and black holes, SHM, the Bohr model and the de Broglie wavelength, travelling and stationary waves, thin
films, wedges and Young's slits, polarisation and Brewster's angle, Coulomb's law and point charges, Millikan's
experiment, charged particles in electric and magnetic fields (cyclotrons, velocity selectors, helical paths, the
distance of closest approach to a nucleus found by energy), the magnetic induction of a wire and the force between two
wires, inductors and capacitors in d.c. and a.c. circuits, the definition of the henry, and the strong force's short
range compared with the other forces'. What the current course added (stellar physics, general relativity, black-body
radiation, the uncertainty principle and tunnelling, particles from space, RC circuits, reactance calculations,
electromagnetic radiation, ferromagnetism) is on the course wherever an older paper has it.

## Relationships (`formulas`) — which relationships a question needs
Codes are the relationships from the Advanced Higher Physics relationships sheet (2026: its two pages for Advanced
Higher, its page of Higher relationships and its additional relationships), plus a few for methods. The relationships
the Higher page repeats (the equations of motion, kinetic energy, the gravitational force, W = QV, E = hf) take the
codes in the first groups. Tag every relationship the candidate must *use* (not ones merely mentioned). Use the code
strings exactly.

Rotational motion and astrophysics: `v=ds/dt` (incl. a displacement found by integrating a velocity), `a=dv/dt` (incl. a = d²s/dt²: an acceleration found by differentiating a velocity), `v=u+at`, `s=ut+½at²`, `v²=u²+2as`,
`ω=dθ/dt` (incl. an average angular velocity θ/t), `α=dω/dt`, `ω=ω0+αt`, `ω²=ω0²+2αθ`, `θ=ω0t+½αt²`, `s=rθ`, `v=rω`, `at=rα`, `ω=2πf` (incl. ω = 2π/T, in circular motion and in SHM),
`ar=v²/r` (incl. rω²), `F=mv²/r` (incl. mrω²: a centripetal force), `I=Σmr²` (incl. a point mass's mr²), `τ=Fr`, `τ=Iα`, `L=mvr` (incl. mr²ω), `L=Iω`, `Ek=½Iω²`,
`Ep=Ek(trans)+Ek(rot)` (a rolling or rotating body's energy), `F=GMm/r²`, `GMm/r²=mv²/r` (an orbit's gravitational force as its centripetal force, in any of the sheet's forms), `V=-GM/r`, `Ep=-GMm/r` (incl. Ep = Vm),
`vesc=√(2GM/r)`, `rs=2GM/c²`, `b=L/4πd²`, `P/A=σT⁴`, `L=4πr²σT⁴`
Quanta and waves: `E=hf`, `mvr=nh/2π`, `λ=h/p` (incl. a photon's momentum), `ΔxΔp≥h/4π`, `ΔEΔt≥h/4π`, `F=-ky`, `a=-ω²y` (incl. d²y/dt² = −ω²y), `y=Acosωt` (incl. y = A sin ωt),
`v=±ω√(A²-y²)`, `Ek=½mω²(A²-y²)`, `Ep=½mω²y²`, `E=kA²` (incl. energies and amplitudes compared), `y=Asin2π(ft-x/λ)`, `φ=2πx/λ`, `opd=n×gpd`, `opd=mλ` (incl. (m + ½)λ),
`Δx=λl/2d`, `d=λ/4n`, `Δx=λD/d`, `n=tanip`
Electromagnetism: `F=Q1Q2/4πε0r²`, `V=Q/4πε0r`, `E=Q/4πε0r²`, `F=QE`, `V=Ed`, `W=QV` (incl. electronvolts and joules), `Ek=½mv²`, `B=μ0I/2πr`, `F=IlBsinθ`, `F=qvB`,
`τ=RC`, `XC=V/I`, `XC=1/2πfC`, `ε=-LdI/dt`, `E=½LI²`, `XL=V/I`, `XL=2πfL`, `c=1/√(ε0μ0)` (incl. a speed in a medium from its permittivity and permeability)
Uncertainties: `uncertainty-total` (ΔW = √(ΔX² + ΔY² + ΔZ²): the uncertainties in one measurement combined), `uncertainty-product` (ΔW/W = √((ΔX/X)² + (ΔY/Y)² + (ΔZ/Z)²): a product or quotient),
`uncertainty-power` (ΔWⁿ/Wⁿ = n ΔW/W), `random-uncertainty` (max. value − min. value over the number of values), `percentage-uncertainty` (an absolute uncertainty as a fraction or percentage of its value, or back), `mean` (of repeated readings)
Higher relationships: `d=vt` (incl. s = v̄t: a distance at a constant or average speed, a helix's pitch), `s=½(u+v)t`, `W=mg`, `F=ma`, `Ew=Fd`, `Ep=mgh`, `P=E/t`, `p=mv`, `Ft=mv-mu`,
`t'=t/√(1-v²/c²)`, `l'=l√(1-v²/c²)`, `fo=fs(v/(v±vs))`, `z=Δλ/λ`, `z=v/c`, `v=H0d`, `E=mc²`, `Ek=hf-hf0`, `E2-E1=hf`, `T=1/f`, `v=fλ`, `dsinθ=mλ`, `n=sinθ1/sinθ2`,
`sinθ1/sinθ2=λ1/λ2=v1/v2`, `sinθc=1/n`, `I=k/d²`, `I=P/A`, `path-difference=mλ`, `Vpeak=√2Vrms`, `Ipeak=√2Irms`, `Q=It`, `V=IR`, `P=IV` (incl. I²R and V²/R), `Rs=R1+R2`,
`1/Rp=1/R1+1/R2`, `E=V+Ir`, `V1=R1Vs/(R1+R2)` (potential divider), `V1/V2=R1/R2`, `C=Q/V`, `E=½QV` (a capacitor's energy, any form)
Additional relationships: `geometry` (a circle's circumference or area, a sphere's area or volume, the sides and angles of a right-angled triangle), `I=ml²/12` (rod about its centre), `I=ml²/3` (rod about its end),
`I=mr²/2` (disc about its centre), `I=2mr²/5` (sphere about its centre)
Methods: `differentiation` (incl. the sheet's standard derivatives of sin ax and cos ax), `integration` (between limits; incl. the sheet's standard integrals), `vectors` (resolving a force, velocity or field into components, or adding vectors at an angle: fields and forces from several charges, a velocity at an angle to a magnetic field, a hanging charged sphere),
`graph-gradient` (a rate from a gradient or tangent, a constant from the gradient of an experiment's line), `graph-area` (a displacement or change of velocity from the area under a graph),
`energy-conservation` (equating energies: potential to translational and rotational kinetic, a release height from a maximum speed, kinetic to electrical potential at closest approach), `angular-momentum-conservation` (the angular momentum before equal to that after),
`given-relationship` (a relationship supplied in the question)
Use `[]` for pure recall/explanation questions.

## Routine or non-routine — in Advanced Higher Physics
Non-routine parts come to about a fifth of a paper's marks at most: the open-ended questions (two a paper of 3 marks
each from the Revised AH on; the old AH had none) and the parts that need a step, an insight or reasoning of their own.
The demanding answers candidates learn stay routine: the prose reports (2016–2019) say the setters meant tasks such as
the forces on a sphere in a vertical circle, a star placed on an H-R diagram from its luminosity and radius, the
uncertainty principle's implications and a moment of inertia's fall explained by mass moving towards the axis to be
straightforward, though many candidates got them wrong. Unfamiliar contexts are the rule at Advanced Higher (wind
turbines, pulsars, spacecraft, paint mixers): a context alone does not make a part non-routine.

Routine (`true`): the standard method, applied as the course practises it. Whatever a kind of question needs every
time it is set is routine, even when the question does not point it out and many candidates miss it.
- Recall: state, name or define a definition, a principle or a classification the course teaches as a fact (SHM,
  gravitational and electrical potential, field strength, escape velocity, moment of inertia, the conservation of
  angular momentum, the equivalence principle, the Schwarzschild radius, the uncertainty principle, quantum
  tunnelling, the time constant, inductance and back EMF, capacitive and inductive reactance, ferromagnetism,
  plane-polarised light, coherence, the electronvolt); name the proton–proton chain or its particles, the ultraviolet
  catastrophe, a type of star or of damping; identify a star on an H-R diagram; state an assumption the course's
  model makes (a star as a black body, no energy lost).
- A calculation whose relationships and steps follow from what the question gives and asks, in a situation of a kind
  the papers use again and again: differentiating or integrating a given velocity to find an acceleration or a
  displacement (every paper's first question), the angular equations of motion, revolutions per minute in rad s⁻¹,
  centripetal acceleration and force, a moment of inertia from the sheet's shapes (several parts added), torque and
  τ = Iα with a frictional torque, conservation of angular momentum, rotational and translational kinetic energy (a
  body rolling down a slope, a falling mass turning a flywheel), potential and kinetic energy equated (a release height
  from a maximum speed), circular orbits (a speed, a period, a central mass),
  gravitational potential and potential energy and their change between orbits, escape velocity, the Schwarzschild
  radius, luminosity, apparent brightness, radius, surface temperature and distance, photon energy, the Bohr model's
  angular momentum, the de Broglie wavelength, minimum uncertainties from the uncertainty principle, a charged
  particle in a magnetic field (the force, the radius, period and pitch of its path), SHM (angular frequency, maximum
  speed and acceleration, energy, a spring constant, a period), the travelling-wave equation (frequency, wavelength,
  speed, phase difference), a wave's amplitude from its energy, optical path difference, thin films, wedges and
  non-reflecting coatings, Young's slits, Brewster's angle, Coulomb's law and the field and potential of point
  charges, uniform electric fields and charged particles moving in them, the magnetic induction of a wire and the
  force on a wire, the time constant, reactances, back EMF and the energy in an inductor, the speed of light from ε0
  and μ0, combining uncertainties. A calculation the question breaks into steps for the candidate is routine however
  long it is.
- The steps such a calculation always takes, pointed out or not: an orbit's radius as the body's radius plus the
  altitude, a distance in light-years or astronomical units or an energy in electronvolts converted, the unbalanced
  torque as the applied torque less the frictional one, a velocity resolved parallel and perpendicular to a field, a
  change in potential energy as the final value less the initial one with the signs kept, a value from the data sheet,
  given information the calculation does not need.
- "Show that" a given value follows from such a calculation; a derivation the course specifies or practises (the
  equations of motion by calculus, escape velocity, r = mv/qB from the magnetic force as the centripetal force, v = E/B
  for a velocity selector, an orbit's period from the gravitational force, showing by calculus that y = A sin ωt
  satisfies SHM, v = ±ω√(A² − y²) and the SHM energies, d = λ/4n for a coating, n = tan i_p).
- A relationship given in the question (one not on the relationships sheet) used by substitution, with whatever
  rearranging and unit conversion it needs: nearly every paper sets several, and the reports find most candidates
  manage them (2019, 2022–2025).
- Reading a value, a gradient, an intercept or a tangent from a graph of a kind the course teaches (a time constant
  from a charging or discharging curve, an initial rate of change of current); a relationship given in the question
  matched to the gradient of the experimental question's line to find a constant (ε0 from capacitance against 1/d:
  2016, meant to be straightforward; Young's modulus, g, a moment of inertia); drawing a graph from data with a line of
  best fit; sketching a graph whose shape the course teaches (displacement, velocity, acceleration or energy in SHM,
  damped oscillations, a capacitor charging, current growing in an inductor, a world line).
- An explanation, description or method candidates learn as an answer: the forces on a body moving in a circle named
  and drawn, why it accelerates at constant speed, why the moment of inertia falls when mass moves towards the axis,
  the helical path from the velocity's two components, how a stationary wave forms, why a coating is non-reflecting,
  how polarising sunglasses cut glare, how back EMF arises, why a capacitor passes high frequencies and an inductor low
  ones, how to test light for polarisation, why many fringe separations or oscillations are measured, which
  uncertainty dominates.
- The effect of a change, with its justification, when that answer is itself learnt (a shorter wavelength gives closer
  fringes, the slits and screen unchanged; a body further from the axis has a greater tangential speed at the same
  angular velocity; without its iron core an inductor's current rises faster; at the same luminosity a cooler star is
  larger; a wider spread of photon energies means a shorter lifetime in the excited state).

Non-routine (`false`): the part asks for more than the standard method applied as practised.
- An open-ended question ("Using your knowledge of physics, comment on …"): always non-routine.
- A step or an insight particular to this question that it does not lead the candidate to: a condition to spot
  (contact lost when the downward acceleration reaches g; a rope's tension zero at the top of a vertical circle when
  the question has not said so), a quantity to work out that the question neither gives nor names, results to
  combine that the question has not linked (the separation of two ions from their two radii).
- Scaling by a relationship without new values: a period when the spring constant doubles (2017, meant as an 'A'
  question), a radius or a frequency when two quantities change at once.
- Seeing that a quantity does not change when it seems it should, and why: the speed a velocity selector passes
  depends on neither charge nor mass, a Hall plate's drift velocity, a capacitor's charging time when the supply
  voltage is halved, an angular velocity when mass flies off tangentially.
- Reasoning beyond the model the course teaches: the field strength falling with height, so a bounce goes higher than
  a constant-g calculation says (2016, meant to be challenging); motion that is no longer SHM; a real black body
  emitting less than the ideal one.
- Quantities identified from how they relate, with no values to go on: which of three graphs of one SHM shows the
  displacement, the velocity and the acceleration, from their phases (2017, an 'A' question).
- An unfamiliar situation, apparatus, model or analogy where the candidate must decide which physics applies (a
  rotating space habitat's clocks, a magnetic bottle, a picket-fence analogy for polarisation); a familiar relationship
  used in an unfamiliar way.
- A relationship given in the question that must be combined with another relationship or a further step the question
  does not lead to (the speed after a gravity assist from the gain the given relationship yields: 2025).
- Evaluating a claim, a conclusion or an experimental design; judging an uncertainty for real apparatus (why a
  reading uncertainty is larger than half a division: 2016, an 'A' question); why a measured value differs from the
  stated one; suggesting an improvement, a source of systematic uncertainty or a further investigation for an
  experiment the course does not teach; interpreting unfamiliar data.

The older courses are the CfE AH (2016–2019) and the Revised AH (2013–2015), whose content is the current course's,
and the old AH (2007–2015), whose papers drilled relativistic mass and energy, the Doppler effect and charging by
induction (routine there). For a part these lists leave borderline, the course reports (2016–2019, 2022–2025) find
that most candidates manage calculus with a given expression, a relationship chosen from the sheet and used, a "show
that", a given relationship substituted and the uncertainty in a product or quotient. Only some or a few manage a
justification that needs more than one learnt link, a step after a standard result that the question does not point
to (two ions' separation from the radii of their paths) and a source of systematic uncertainty in unfamiliar apparatus.

## Challenging — in Advanced Higher Physics
Most Advanced Higher candidates calculate well: the parts fewer than half get right are mostly explanations,
definitions, sketches and practical work, and a calculation only when it turns on a trap or a step beyond the standard
one. On the papers the reports cover part by part (2022, 2024 and 2025 name nearly every part), about two parts in five
to a half are challenging: about 40% in 2025, 45% in 2024 and nearly 60% in 2022 (the first paper after the pandemic,
whose candidates had done little practical work), so about 30 of a paper's 70 or so parts. The prose reports
(2016–2019) and 2023's name fewer parts, the same kinds. Built from the course reports for 2016–2019 and 2022–2025
(courses/ah-physics/reports/).

Challenging is how candidates did, not what the setters meant (that is routine's question): a part meant to be
demanding can be done well (2016 Q3(b), the field strength falling with height: marks higher than expected; 2017's
period when the spring constant doubles, meant as an 'A' question, which many got right), and one meant to be
straightforward done badly (2017's forces on a sphere in a vertical circle and its star placed on the H-R diagram). A
non-routine part is not challenging for that alone.

Not challenging (`false`): what most or many candidates manage, year after year.
- Calculus with a given expression: an acceleration by differentiating a given velocity, a displacement by
  integrating it between limits (most, nearly every year since 2016).
- A calculation with the sheet's relationships in a standard situation: the angular equations of motion, an angular
  velocity from a period or revolutions per minute, a tangential speed, centripetal acceleration and force, a conical
  pendulum's angle; a moment of inertia from the sheet's shapes, alone or added; torque and τ = Iα; conservation of
  angular momentum; an orbital speed from the gravitational force, a central body's mass, gravitational potential and
  potential energy, escape velocity, astronomical units in metres; the Schwarzschild radius; luminosity, apparent
  brightness, distance, power per unit area, radius and temperature in one or two steps; the de Broglie wavelength,
  minimum uncertainties from the uncertainty principle, a photon's momentum, electronvolts in joules; a charged
  particle's magnetic force, radius and period and its velocity's components; SHM's angular frequency, maximum speed
  and acceleration, energy, period and a spring's compression; frequency, wavelength and speed from the travelling-wave
  equation, a wave's amplitude after its energy changes (many since 2022); Young's slits, a coating's thickness, the
  phase changes on reflection; Brewster's angle; the field strength, potential or charge of a point charge, work done
  in electronvolts; a wire's magnetic induction, a velocity selector's speed; τ = RC, a resistance from a number of
  time constants, a reactance, the energy in an inductor; the speed of light from ε0 and μ0.
- "Show that" a value follows from a standard calculation (every report: done well), including a relationship shown by
  equating two forces (the magnetic force as the centripetal force, the electric and magnetic forces in a velocity
  selector, the Coulomb force as the centripetal force).
- A relationship given in the question, substituted or rearranged (most or many, every year since 2019), unless its
  units need converting first (2018).
- Reading a standard graph: a time constant or the 37% point from a capacitor's discharge, a value from a given curve.
- Recall and recognition of standard content: the Sun on the main sequence, a red giant or a star's type on the H-R
  diagram, the particles of the proton–proton chain, the origin of cosmic rays, a ferromagnetic material, an
  unpolarised source unchanged through one rotating filter, the definition of SHM (many, fewer than expected), the
  equivalence principle's predictions sketched, world lines.
- A state-and-justify with one learnt link (a cooler star of the same luminosity is larger; more mass further out
  needs more torque; a shorter wavelength gives closer fringes; which laser gives the widest fringes).
- A particle's wavelength compared with a gap or an atom (why a proton shows no wave-like behaviour, why electrons
  suit imaging an atom); describing a test for polarised light; a practical reason a planned experiment fails.
- Combining two or three percentage uncertainties for a product or quotient; a mean's random uncertainty.

Challenging (`true`): the kinds of task the reports find only some or a few candidates manage, year after year.
- An open-ended question: always (most candidates gain a mark, few give the full answer; 2025 still calls them
  demanding).
- An explanation in words of the course's physics, above all:
  - circular motion in forces: the forces on a body in a vertical circle or a conical pendulum named and drawn (the
    tension towards the centre, arrows on the body), which forces provide the centripetal force, why a body leaves
    the circle, slides or flies off (friction or the reaction no longer enough; never a centrifugal force or a
    centripetal force "overcoming" friction), a lighter car's contact or a pendulum's angle justified in forces;
  - a helical path: the velocity's components parallel and perpendicular to the field (not horizontal and vertical),
    circular motion from one, a steady drift from the other; how the radius or the pitch changes, and why;
  - gravitational potential and energy: what a value of potential means, why a change of orbit changes the potential
    energy, why a speed must exceed the escape velocity (to leave the field, not the orbit), why a low satellite loses
    energy faster (atmospheric friction, not a different g);
  - general relativity: which clock runs slower and why, the rate at which time passes (not "time runs faster"), the
    direction of a GPS clock's adjustment, what the Schwarzschild radius means;
  - stellar evolution: what changes when a star leaves the main sequence (hydrogen fusion in the core stops, nothing
    added), why it then expands (thermal pressure against gravity), why deuterium does not build up, why some stars'
    fates have not been seen; spectra matched to stars by their peak wavelengths;
  - quantum physics: the uncertainty principle's implications (precision, not accuracy; the two quantities not known
    at once), tunnelling explained by it (alpha emission), the evidence for particles behaving as waves (what was
    observed, not the experiment's name), the ultraviolet catastrophe named and the classical curve added, what a
    photon's momentum implies, a neutron's or a positron's behaviour reasoned from the data;
  - interference: how a two-dimensional or a CD's pattern forms (waves in phase from coherent sources), the conditions
    for constructive interference, why a coated surface looks purple, why fringes move when a wedge's wire expands;
  - polarisation: glare cut by the sunglasses' transmission axis, a rainbow's brightness through them;
  - electromagnetism: a charged particle's curved path between plates (a constant force across the field, not
    "attracted to the positive plate"), crossed fields in a velocity selector, a Hall plate's drift velocity, how back
    EMF is induced and why it lights a neon lamp, why the current rises gradually in an inductor, a capacitor or an
    inductor in an a.c. circuit explained by its reactance's dependence on frequency (resistance and reactance
    confused), which ammeter reads more on a.c.;
  - SHM: why a motion is no longer SHM (the force no longer proportional to the displacement), when a coin leaves a
    vibrating lid (an acceleration of g downwards), how to add damping, which damping a graph shows (three types only).
- A definition or statement that must be exact (every report): inductive and capacitive reactance, electric field
  strength, gravitational potential, ferromagnetism, the Heisenberg uncertainty principle, the Schwarzschild radius,
  the principle of conservation of angular momentum, plane-polarised light (named in three reports; loose words about
  the light's travel or direction lose the mark). SHM's definition is better known (many) and is not challenging.
- A justification that needs more than one learnt link or turns on what stays the same: the effect is often right,
  the justification seldom (a clock's rate, a helical path's change, an inductor's rise time without its core, a
  capacitor's charging time with the supply halved, a torque as a molecule turns, a centripetal acceleration at a
  greater radius and the same angular velocity; the reports since 2024 ask for what stays constant).
- A derivation beyond equating two forces: showing by calculus that an expression satisfies SHM (some: 2022, 2025;
  2018 likewise), ω = √(k/m) and a conical pendulum's tan θ = v²/gr (some, 2024), a resonant frequency from equal
  reactances (a few, 2022), a coating's d = λ/4n (a few, 2025); a "show that" whose relationship is not written out
  loses marks.
- Practical work, weak in every report:
  - a source of systematic uncertainty, why a line misses the origin, why a result differs from the stated value (a
    few whenever asked: 2019, 2023, 2024, 2025);
  - precision told from accuracy: an improvement to precision, a statement that a result is precise but not accurate,
    a reading uncertainty judged for real apparatus;
  - an uncertainty beyond combining percentages: a power doubled or trebled (B² and r², L³), a gradient's uncertainty
    combined with a measurement's (the intercept's left out), the uncertainty in one period or one fringe separation
    from a measurement over several;
  - a value from a measurement over several oscillations or fringes (the time for ten oscillations taken as one: a few,
    2024);
  - a graph drawn by hand (some, 2022: a ruled straight line, not forced through the origin, no unit for cos²θ), the
    quantities to plot for a straight line, a constant from the gradient and not from a data point, an intercept
    interpreted (background light);
  - a circuit diagram for an experiment (some, 2017), why measuring many fringe separations gives more confidence (a
    few, 2018).
- A sketch or diagram marked for its precision: an electric field pattern (lines from the surface and perpendicular
  to it, not crossing, ruled, skewed between unequal charges, arrows the right way), a solenoid's magnetic field (a
  few), a velocity–time graph with an increasing acceleration, SHM graphs with their values, critical damping (a few),
  a ray's deflection against distance, the classical black-body curve.
- A calculation that turns on a trap the reports name:
  - vectors: the resultant field or force from two or more charges and its direction ("down the page", not "down"), a
    charge placed to make a resultant zero, the forces on a hanging charged sphere resolved with its thread;
  - signs: a change in potential energy between two negative potentials (final less initial), a total energy as
    kinetic plus a negative potential energy, a back EMF negative in ε = −L dI/dt, the sign in a reflected wave's
    bracket, a zero potential that makes a charge negative, potentials from two charges added with their signs;
  - a frictional torque as the applied torque less Iα (some, 2022);
  - an orbital speed from the period, the orbit's radius from the planet's centre (some, 2022);
  - a chain of stellar relationships with large powers of ten (a luminosity then a temperature from a distance in
    light-years: some, 2022);
  - a further step after a standard result: a helix's pitch, two ions' separation from their radii, a refractive index
    when the measured angle is twice the angle of incidence, a phase difference read from a graph, the smallest object
    an optical microscope resolves (a wavelength from the data sheet);
  - a reflected or weakened wave's full equation (its new amplitude and the changed sign);
  - units in a given relationship (nanopascals, kilometres per second, per cubic centimetre) or a prefix missed (kHz).
- A question like a familiar one but asking something else, which candidates answer with the familiar answer (a
  gymnast's moment of inertia explained by a shorter rod rather than mass moved towards the axis; a changed helical
  path answered with its direction when the question excludes it).
