# Higher Physics: classification vocabulary

The course's own vocabulary for the classification: its topics, its relationships, and what challenging looks like in
it. The fields themselves are defined for every course in `shared/classification/fields.md`, and the kinds of task are
the sciences' (`shared/classification/kinds/sciences.md`); `docs/courses/classification.md` says how a course is
classified. Use the codes exactly.

## Topics
A part's topic is the content its marks test (`ODU`, `PW`, `ELEC`); its skills are the `SKILLS` topics it also tests,
and its topic too only when it has no content of its own. A question's unit is the content unit with most of its marks,
`SKILLS` only when it has no content topic.

### ODU — Our Dynamic Universe
- `ODU.motion` — Motion: equations and graphs (suvat in a straight line, displacement/velocity/acceleration-time graphs, bouncing objects and objects thrown upwards)
- `ODU.forces` — Forces, energy and power (Newton's laws, free-body diagrams, resolving forces on slopes, tension, lifts, terminal velocity, work done, Ep/Ek, power, conservation of energy)
- `ODU.collisions` — Collisions, explosions and impulse (momentum conservation, elastic/inelastic, kinetic energy in collisions, impulse, force-time graphs, Newton's 3rd law in explosions)
- `ODU.gravitation` — Gravitation (projectiles, satellites/orbits, Newton's universal law of gravitation)
- `ODU.relativity` — Special relativity (relative velocity at everyday speeds, frames of reference, constancy of c, time dilation, length contraction)
- `ODU.universe` — The expanding Universe (Doppler effect for sound, redshift, Hubble's law, age/expansion of universe, dark matter/dark energy, Big Bang evidence, CMB, peak wavelength vs temperature of stellar objects)

### PW — Particles and Waves
- `PW.standard_model` — Standard Model (orders of magnitude, fermions/bosons, quarks/leptons, hadrons/baryons/mesons, antimatter, beta decay & neutrinos, forces & exchange particles)
- `PW.charged_particles` — Forces on charged particles (electric fields, field lines, W=QV, particle accelerators, magnetic fields & moving charges, direction rules)
- `PW.nuclear` — Nuclear reactions (fission, fusion, nuclear equations, E=mc², mass defect, plasma containment)
- `PW.inverse_square` — Inverse square law (irradiance, I=P/A, I ∝ 1/d²)
- `PW.photoelectric` — Wave-particle duality (photoelectric effect, threshold frequency, work function, E=hf)
- `PW.interference` — Interference (coherence, path difference, phase, gratings dsinθ=mλ, constructive/destructive)
- `PW.spectra` — Spectra (energy levels, emission/absorption line spectra, continuous spectra, E2−E1=hf)
- `PW.refraction` — Refraction of light (refractive index, wavelength/frequency/speed changes, critical angle, total internal reflection, dispersion)

### ELEC — Electricity
- `ELEC.ac` — Monitoring and measuring a.c. (peak/r.m.s., oscilloscope traces, frequency)
- `ELEC.circuits` — Circuits (Current, potential difference, power and resistance (Ohm's law, series/parallel resistance, potential dividers, power))
- `ELEC.emf` — Internal resistance (Electrical sources and internal resistance (e.m.f., t.p.d., lost volts, short circuit current, graphs of V vs I))
- `ELEC.capacitors` — Capacitors (C=Q/V, energy stored, charging/discharging graphs, time constant behaviour qualitatively)
- `ELEC.semiconductors` — Semiconductors and p-n junctions (Conductors, semiconductors and insulators; p-n junctions (band theory, doping, LEDs, photodiodes/solar cells))

### SKILLS — Skills
Cross-cutting: tested beside a content topic.
- `SKILLS.uncertainty` — Uncertainties (random/scale-reading/systematic, mean, percentage uncertainty, combining)
- `SKILLS.experimental` — Experimental skills (Experimental design / evaluation / data analysis / graph-drawing)

### OFF — Old course topics
Not on the current course: its earlier courses' content.
- `OFF.density_pressure` — Density and pressure (pressure in fluids, upthrust and buoyancy)
- `OFF.gas_laws` — Gas laws (kinetic theory, absolute zero and Kelvin conversions as a topic)
- `OFF.wheatstone` — Wheatstone bridge (balanced and unbalanced)
- `OFF.opamps` — Operational amplifiers
- `OFF.mosfet_transistors` — Transistors (MOSFETs and transistors; a photodiode's photoconductive and photovoltaic modes in detail beyond the current course)
- `OFF.lasers` — Lasers (stimulated emission)
- `OFF.dosimetry` — Dosimetry (absorbed dose, equivalent dose, radiation weighting factor, half-value thickness, background radiation, radiation safety)
- `OFF.radioactivity_basic` — Radioactivity (activity, half-life, alpha, beta and gamma properties: now National 5)
- `OFF.ac_capacitor_frequency` — Capacitors in a.c. circuits (current against frequency in capacitive and resistive circuits)
- `OFF.polarisation` — Polarisation (the Brewster angle)
- `OFF.other` — Other topics (anything else not on the current course; the question's note says what)

Still on the current course, though they may look old: vectors, suvat, projectiles, momentum, impulse, a.c.,
capacitors, internal resistance, semiconductors and LEDs, the photoelectric effect, interference, refraction, spectra,
irradiance, fission and fusion. Kelvin conversions inside a stellar temperature (Wien) question are on the course.

## Relationships (`formulas`) — which relationships a question needs
Codes are the relationships from the SQA Higher Physics relationships sheet (plus a few skills). Tag every relationship the
candidate must *use* (not ones merely mentioned). Use the code strings exactly.

Our Dynamic Universe: `d=vt` (incl. s=vt, average speed/velocity), `v=u+at`, `s=ut+½at²`, `v²=u²+2as`, `s=½(u+v)t`,
`vectors` (resolving into components / vector addition / scale drawing), `graph-area` (displacement or Δv from area under a graph),
`graph-gradient` (acceleration/velocity from gradient; also gradient of a straight-line experiment graph), `W=mg`, `F=ma`,
`Ew=Fd`, `Ep=mgh`, `Ek=½mv²`, `P=E/t`, `energy-conservation` (equating Ep/Ek/work), `p=mv`, `momentum-conservation`,
`Ft=mv-mu`, `F=Gm1m2/r²`, `t'=t/√(1-v²/c²)`, `l'=l√(1-v²/c²)`, `fo=fs(v/(v±vs))`, `z=Δλ/λ`, `z=v/c`, `v=H0d`,
`λmax-T` (peak wavelength vs temperature, qualitative Wien)
Particles and Waves: `E=mc²`, `W=QV`, `Ek=½mv²`, `E=hf`, `Ek=hf-hf0`, `E2-E1=hf`, `v=fλ`, `T=1/f`, `dsinθ=mλ`,
`path-difference=mλ`, `n=sinθ1/sinθ2`, `sinθ1/sinθ2=λ1/λ2=v1/v2`, `sinθc=1/n`, `I=k/d²`, `I=P/A`, `nuclear-equation`
Electricity: `V=IR`, `P=IV`, `P=I²R`, `P=V²/R`, `Rs=R1+R2`, `1/Rp=1/R1+1/R2`, `E=V+Ir`, `V2=R2Vs/(R1+R2)` (potential divider),
`C=Q/V`, `E=½QV` (capacitor energy, any form), `Q=It`, `Vpeak=√2Vrms`, `Ipeak=√2Irms`, `oscilloscope` (reading V/div, time-base)
Skills: `mean`, `random-uncertainty`, `percentage-uncertainty`, `density=m/V`, `given-relationship` (a relationship supplied in the question)
Use `[]` for pure recall/explanation questions.

## Challenging — in Higher Physics
Two thirds of the parts the reports find challenging are standard tasks, and many unfamiliar parts are not challenging.
On the papers the reports cover part by part (2022–2025) about a third of the parts are challenging, multiple-choice
questions a little less often (about a quarter). Built from the course reports for 2007, 2015–2019 and 2022–2025
(courses/higher-physics/reports/; their part-by-part results: course_reports.json, tools/reports.py).

Not challenging (`false`): what most or many candidates manage, year after year.
- A calculation with the relationships sheet in a standard situation: equations and graphs of motion, a projectile's
  components, range and times, weight and Newton's second law in a straight line, work, energy and power, momentum (a
  velocity after a collision, showing a collision inelastic), gravitational force, time dilation and length
  contraction, the Doppler effect, redshift and Hubble's law, orders of magnitude, the energy released in a nuclear
  reaction, photon energy and frequency, energy levels (an energy difference, the number of lines), refraction (a
  refractive index, a speed in a medium, a critical angle), path difference and gratings, irradiance by the
  inverse-square law, resistor networks, EMF, lost volts and internal resistance, peak and r.m.s. values and
  oscilloscope settings, capacitors (charge, energy, capacitance), a mean and its random uncertainty. A long chain
  counts when its steps are the usual ones (a distance from a redshift in several stages).
- "Show that" calculations.
- A relationship given in the question, substituted or rearranged (Paper 1's question on one: most, every year).
- A graph of a kind the course teaches, read or chosen (a velocity–time graph from an acceleration–time one, EMF and
  internal resistance from V against I); plotting a graph from data; establishing a proportional or inverse-square
  relationship from a table; adding a line for a changed condition to a given graph.
- Naming or identifying: the Doppler effect, time dilation, fusion, a fermion, baryon or meson, the weak force, dark
  energy, the photovoltaic effect, an element from its atomic number, a standard effect of temperature or of a
  darkened room.
- Multiple-choice statements on standard content (stellar objects, the expanding Universe, coherent waves,
  wave–particle duality, metals, insulators and semiconductors).
- An explanation candidates practise as a set answer and most give: how cushioning reduces a force (a longer time of
  contact), why the observed frequency rises in terms of wavefronts.

Challenging (`true`): the kinds of task the reports find only some or a few candidates manage, year after year.
- An open-ended question: always (answers range from very good to very poor, most limited).
- Practical work, the weakest area in every report:
  - describing a method, the course's mandatory experiments included (acceleration down a slope with light gates,
    verifying the inverse-square law, measuring EMF by opening the switch, the period of a pendulum by timing several
    swings, a refractive index from a graph of sin i against sin r rather than averaged values of n);
  - suggesting an improvement or an alteration (stock answers such as "repeat it more times"; accuracy, precision and
    reliability confused);
  - uncertainties beyond a mean and its random uncertainty: which percentage uncertainty matters, a percentage made
    absolute, a systematic uncertainty and how it shows;
  - drawing a line or curve of best fit (not forced through the origin, not first point to last, a curve where the
    data curve);
  - a gradient taken from the line, not from data points, with an axis's ×10ⁿ or millimetres allowed for, and a
    constant found from it (g, Planck's constant, a spring constant, Young's modulus: some or a few every year);
  - a graph the course does not use (R against 1/I, a transmission spectrum), or why a source is or is not a point
    source.
- A definition or statement that must be exact (every report: "learn the definitions"): coherence, critical angle
  (often given in terms of total internal reflection), alternating current, an elastic or inelastic collision (total
  kinetic energy), the conservation of momentum (total momentum, no external forces), work function, the features of
  the Bohr model, what beta decay was evidence for. Some definitions are well known (EMF, acceleration, irradiance, a
  fundamental particle) and are not challenging.
- An explanation in words, above all:
  - the photoelectric effect: why it is evidence for the particle model; irradiance as photons per second (more
    photoelectrons, not faster ones); photoelectrons completing a circuit; the supply reversed;
  - spectra: how emission and absorption spectra are produced (each answered as the other), absorption lines in the
    Sun's spectrum, why some lines are brighter (more electrons making that transition per second, so more photons),
    a transition given with its direction, a star's colour and peak wavelength (a hotter star peaks at a shorter
    wavelength and emits more at every wavelength);
  - band theory: an LED, a photodiode or a solar cell in terms of bands, conduction in a semiconductor at room
    temperature, forward and reverse bias, which LEDs light in a circuit;
  - interference and gratings: the central maximum (the zeroth order, white because the path difference is zero for
    every wavelength), counting maxima, the effect of changing a grating, refraction kept apart from diffraction;
  - the expanding Universe beyond redshift (Olbers' paradox, gravity against the expansion, a galaxy's mass from its
    stars' orbits);
  - charged particles: a field pattern between plates (from positive to negative), a magnetic field into or out of
    the page, a cyclotron's alternating voltage, particle accelerators;
  - mass changed into energy in a nuclear reaction; why irradiance falls with distance from a point source.
- The effect of a change stated and justified ("State … Justify your answer"): the effect is often right, the
  justification seldom (from 2022 to 2025 few or some justify it); seeing that something does not change is harder
  still.
- A calculation that turns on a trap the reports name:
  - vectors: velocities that reverse in a collision or a rebound (a mean force, a change in momentum), components
    added to give a resultant speed, a direction needed as well as a magnitude;
  - a sign convention through a change of direction, or a height not measured from the launch point (the fall from
    the top of a flight does not take the time of the rise);
  - forces on a slope or in a system: the component of the weight (not the weight), friction added to it (not
    subtracted), friction left out of a tension, the tensions in cables holding a load, a balance's reading in an
    accelerating lift, a velocity relative to another moving observer;
  - a squared factor through a change (double the speed, four times the height), or a square dropped at substitution;
  - a ray's angle taken from the surface instead of the normal, the geometry inside a prism, a ray that reflects
    inside a block even when its critical angle has just been found;
  - a circuit where a change alters the current (a terminal p.d. after a resistor is added), opposing sources whose
    p.d.s subtract, a supply's period from how often a lamp flashes;
  - a conversion the question asks for (lines per millimetre to per metre, seconds to years, millimetres to metres, a
    prefix on an axis).
- A sketch or diagram marked for its precision: a velocity–time or force–time graph through a collision (the
  directions, the time of the collision, a curved shape), a capacitor's charging or discharging curves with their
  values, a dip in brightness during a transit, a field pattern, a ray's path through a prism or a block.
- A question like a familiar one but asking something else, which candidates answer with the familiar answer (an
  absorption spectrum answered as emission, a photodiode or solar cell as an LED, the force on one body where the
  other is usual, a photon's energy where the electron's kinetic energy is usual).
