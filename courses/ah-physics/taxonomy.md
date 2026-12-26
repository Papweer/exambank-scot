# Advanced Higher Physics: classification vocabulary

The course's own vocabulary for the classification: its topics and its relationships. The fields themselves are defined
for every course in `shared/classification/fields.md`, and the kinds of task are the sciences'
(`shared/classification/kinds/sciences.md`); `docs/courses/classification.md` says how a course is classified. Use the
codes exactly.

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
- `ROT.kinematics` — Kinematic relationships
- `ROT.angular_motion` — Angular motion
- `ROT.rotational_dynamics` — Rotational dynamics
- `ROT.gravitation` — Gravitation
- `ROT.general_relativity` — General relativity
- `ROT.stellar_physics` — Stellar physics

### QW — Quanta and waves
- `QW.quantum` — Introduction to quantum theory
- `QW.particles_from_space` — Particles from space
- `QW.shm` — Simple harmonic motion
- `QW.waves` — Waves
- `QW.interference` — Interference
- `QW.polarisation` — Polarisation

### EM — Electromagnetism
- `EM.electric_fields` — Electric fields
- `EM.magnetism` — Magnetic fields and forces
- `EM.circuits` — Circuits
- `EM.em_radiation` — Electromagnetic radiation

### SKILLS — Skills
Cross-cutting: tested beside a content topic.
- `SKILLS.uncertainty` — Uncertainties
- `SKILLS.data` — Graphs and tables
- `SKILLS.experimental` — Experimental methods and evaluation

### OFF — Old course topics
Not on the current course: content the old AH course (the 2007–2015 papers; its arrangements, fourth edition, 2004)
had and the current course dropped.
- `OFF.relativistic` — Relativistic mass and energy
- `OFF.doppler` — The Doppler effect
- `OFF.conductors` — Conductors in electric fields
- `OFF.particles` — Elementary particles and quarks
- `OFF.other` — Other topics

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
codes in the first groups.

Rotational motion and astrophysics: `v=ds/dt` (incl. a displacement found by integrating a velocity), `a=dv/dt` (incl. a = d²s/dt²: an acceleration found by differentiating a velocity), `v=u+at`, `s=ut+½at²`, `v²=u²+2as`,
`ω=dθ/dt` (incl. an average angular velocity θ/t), `ω=ω0+αt`, `ω²=ω0²+2αθ`, `θ=ω0t+½αt²`, `s=rθ`, `v=rω`, `at=rα`, `ω=2πf` (incl. ω = 2π/T, in circular motion and in SHM),
`ar=v²/r` (incl. rω²), `F=mv²/r` (incl. mrω²: a centripetal force), `I=Σmr²` (incl. a point mass's mr²), `τ=Fr`, `τ=Iα`, `L=Iω`, `Ek=½Iω²`,
`Ep=Ek(trans)+Ek(rot)` (a rolling or rotating body's energy), `F=GMm/r²`, `GMm/r²=mv²/r` (an orbit's gravitational force as its centripetal force, in any of the sheet's forms), `V=-GM/r`, `Ep=-GMm/r` (incl. Ep = Vm),
`vesc=√(2GM/r)`, `rs=2GM/c²`, `b=L/4πd²`, `P/A=σT⁴`, `L=4πr²σT⁴`
Quanta and waves: `E=hf`, `mvr=nh/2π`, `λ=h/p` (incl. a photon's momentum), `ΔxΔp≥h/4π`, `ΔEΔt≥h/4π`, `F=-ky`, `a=-ω²y` (incl. d²y/dt² = −ω²y), `y=Acosωt` (incl. y = A sin ωt),
`v=±ω√(A²-y²)`, `Ek=½mω²(A²-y²)`, `Ep=½mω²y²`, `E=kA²` (incl. energies and amplitudes compared), `y=Asin2π(ft-x/λ)`, `φ=2πx/λ`, `opd=n×gpd`, `opd=mλ` (incl. (m + ½)λ),
`Δx=λl/2d`, `d=λ/4n`, `Δx=λD/d`, `n=tanip`
Electromagnetism: `F=Q1Q2/4πε0r²`, `V=Q/4πε0r`, `E=Q/4πε0r²`, `F=QE`, `V=Ed`, `W=QV` (incl. electronvolts and joules), `Ek=½mv²`, `B=μ0I/2πr`, `F=IlBsinθ`, `F=qvB`,
`τ=RC`, `XC=1/2πfC`, `ε=-LdI/dt`, `E=½LI²`, `XL=V/I`, `XL=2πfL`, `c=1/√(ε0μ0)` (incl. a speed in a medium from its permittivity and permeability)
Uncertainties: `uncertainty-total` (ΔW = √(ΔX² + ΔY² + ΔZ²): the uncertainties in one measurement combined), `uncertainty-product` (ΔW/W = √((ΔX/X)² + (ΔY/Y)² + (ΔZ/Z)²): a product or quotient),
`uncertainty-power` (ΔWⁿ/Wⁿ = n ΔW/W), `random-uncertainty` (max. value − min. value over the number of values), `percentage-uncertainty` (an absolute uncertainty as a fraction or percentage of its value, or back)
Higher relationships: `d=vt` (incl. s = v̄t: a distance at a constant or average speed, a helix's pitch), `W=mg`, `F=ma`, `Ep=mgh`, `P=E/t`, `p=mv`,
`fo=fs(v/(v±vs))`, `E=mc²`, `T=1/f`, `v=fλ`,
`V=IR`
Additional relationships: `I=ml²/12` (rod about its centre), `I=ml²/3` (rod about its end),
`I=mr²/2` (disc about its centre), `I=2mr²/5` (sphere about its centre)
Methods: `energy-conservation` (equating energies: potential to translational and rotational kinetic, a release height from a maximum speed, kinetic to electrical potential at closest approach), `angular-momentum-conservation` (the angular momentum before equal to that after)
