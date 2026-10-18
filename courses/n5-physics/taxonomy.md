# National 5 Physics: classification vocabulary

The course's own vocabulary for the classification: its topics, its relationships, and what routine and challenging
look like in it. The fields themselves are defined for every course in `shared/classification/fields.md`, and the
kinds of task are the sciences' (`shared/classification/kinds/sciences.md`); `docs/classification.md` says how a
course is classified. Use the codes exactly.

## Topics
A part's topic is the content its marks test (`DYN`, `SPACE`, `ELEC`, `MATTER`, `WAVES`, `RAD`); its skills are the
`SKILLS` topics it also tests, and its topic too only when it has no content of its own. A question's unit is the
content unit with most of its marks, `SKILLS` only when it has no content topic. A calculation set in space (a
rocket's acceleration, a weight on Mars, the heat a re-entering capsule gains) takes the topic of the physics its
marks test; `SPACE.exploration` is for space's own content (satellites, orbits, the risks of travel and re-entry
described).

The current course is the National 5 specification of 2017 (the 2026 version changes the exam, not the content).
The papers from 2018 on were set for it, so their questions are on it. The 2014–2017 papers were set for the first
National 5 course, in three units (Electricity and Energy; Waves and Radiation; Dynamics and Space), whose content is
almost all in these topics.

### DYN — Dynamics
- `DYN.vectors` — Vectors and scalars (vector and scalar quantities, the resultant of two vectors in one dimension or at right angles by scale drawing or calculation, displacement and velocity, distance and speed, average and instantaneous speed and how to measure them)
- `DYN.vt_graphs` — Velocity–time graphs (drawing or sketching velocity–time and speed–time graphs, describing motion from them, displacement or distance from the area under them)
- `DYN.acceleration` — Acceleration (its definition, a = (v − u)/t, acceleration from the gradient of a velocity–time graph, measuring it)
- `DYN.newton` — Newton's laws (balanced and unbalanced forces, friction, F = ma with one force or several in one dimension or at right angles, weight W = mg, Newton's third law, free-fall and terminal velocity)
- `DYN.energy` — Energy (conservation, conversion and transfer of energy, work done Ew = Fd, gravitational potential energy Ep = mgh, kinetic energy Ek = ½mv², energy conservation problems)
- `DYN.projectiles` — Projectile motion (horizontal launch: constant horizontal velocity and constant vertical acceleration, range, height and time of flight from equations and velocity–time graphs, satellite orbits as projectile motion)

### SPACE — Space
- `SPACE.exploration` — Space exploration (the objects of the universe: planet, dwarf planet, moon, Sun, asteroid, solar system, star, exoplanet, galaxy; the benefits of satellites; geostationary satellites and how an orbit's period depends on its altitude; the challenges and risks of space travel: ion drives, catapulting, manoeuvring and docking, solar cells, fuel load, radiation, pressure differential, re-entry and heat shields; Newton's laws in rocket launch and landing)
- `SPACE.cosmology` — Cosmology (the light-year and its conversion to metres, the Big Bang and the age of the universe, the whole electromagnetic spectrum in astronomy, continuous and line spectra, elements in stars from their spectra)

### ELEC — Electricity
- `ELEC.charge` — Electrical charge carriers (current as the charge passing per second, Q = It, a.c. and d.c., an oscilloscope trace or data-logger image read as a.c. or d.c.)
- `ELEC.fields` — Electric fields and potential difference (the force on a charge in an electric field, the paths of charged particles between charged plates and near charged points, a supply's p.d. as the energy given to the charges)
- `ELEC.ohms_law` — Ohm's law (V = IR, resistance from the gradient of a V–I graph, potential dividers, temperature and a conductor's resistance, verifying Ohm's law)
- `ELEC.circuits` — Practical electrical and electronic circuits (meters and how they are connected; the symbols, functions and uses of components: LED, LDR, thermistor, diode, capacitor, relay, motor, microphone, loudspeaker, photovoltaic cell, fuse; transistor switching circuits with an npn transistor or an n-channel MOSFET; current and p.d. in series and parallel circuits; the total resistance of series, parallel and combination circuits)
- `ELEC.power` — Electrical power (P = E/t, P = IV, P = I²R, P = V²/R, the effect of p.d. and resistance on current and power, a fuse's rating)

### MATTER — Properties of matter
- `MATTER.heat_capacity` — Specific heat capacity (Eh = cmΔT, materials needing different energies to heat, temperature as a measure of the particles' mean kinetic energy, heat transferred found by conservation of energy)
- `MATTER.latent_heat` — Specific latent heat (Eh = ml, changes of state: fusion and vaporisation)
- `MATTER.gas_laws` — Gas laws and the kinetic model (pressure p = F/A, the kinetic model of a gas, kelvin and degrees Celsius, absolute zero, the pressure–volume, pressure–temperature and volume–temperature laws and pV/T = constant, the experiments that verify them)

### WAVES — Waves
- `WAVES.parameters` — Wave parameters and behaviours (waves transferring energy, transverse and longitudinal waves, frequency, period, wavelength, amplitude and speed: v = d/t, f = N/t, v = fλ, T = 1/f; diffraction through a gap or round an object, long and short waves, wavefront diagrams)
- `WAVES.em_spectrum` — Electromagnetic spectrum (the bands in order of frequency and wavelength, their sources, detectors and uses, all transverse and travelling at the speed of light)
- `WAVES.refraction` — Refraction of light (the change of speed, wavelength and direction between materials, the normal and the angles of incidence and refraction in ray diagrams)

### RAD — Radiation
- `RAD.properties` — Nuclear radiation and its uses (alpha, beta and gamma: what each is, ionisation and its effect on atoms, penetration and absorption; sources of background radiation; uses in medicine, industry and generating electricity)
- `RAD.dose` — Dose and safety (the dangers of ionising radiation to living cells, absorbed dose D = E/m, equivalent dose H = Dwr and radiation weighting factors, equivalent dose rate Ḣ = H/t, natural and artificial sources, annual dose limits)
- `RAD.half_life` — Activity and half-life (activity A = N/t in becquerels, half-life from a graph or data, measuring half-life)
- `RAD.fission_fusion` — Fission and fusion (nuclear fission and chain reactions, fusion and plasma containment, their use in generating energy)

### SKILLS — Skills
Cross-cutting: tested beside a content topic.
- `SKILLS.experimental` — Experimental methods and evaluation (describing a method or a measurement, a variable to keep the same, safety, a source of uncertainty, improving a procedure's reliability or accuracy, evaluating a procedure, a conclusion or a claim)
- `SKILLS.data` — Data and graphs (drawing a graph from data with a line of best fit, reading or predicting a value from a graph or table, establishing a relationship from data, a mean of repeated readings)
- `SKILLS.open` — Open-ended "use your knowledge of physics" question

### OFF — Off-spec (first course)
Not on the current course: content the first National 5 course (the 2014–2017 papers) had and the 2017 course
dropped.
- `OFF.em_energy` — the energy of electromagnetic radiation and its frequency (which band carries the most energy)
- `OFF.space_benefits` — the benefits of space exploration beyond satellites (technologies developed for it, their impact on everyday life)
- `OFF.diffraction_limits` — the practical limitations of demonstrating diffraction
- `OFF.other` — anything else not on the current course (the question's note says what)

Still on the current course, though they may look old: transistor switching circuits, fuses' ratings, specific
latent heat, the gas laws, satellites, dose and dose rate, half-life, fission and fusion. What the 2017 course added
(potential dividers, geostationary satellites' period and altitude, the challenges of space travel, the paths of
charged particles near charged points, the experiments it asks candidates to describe) is on the course wherever an
older paper has it.

## Relationships (`formulas`) — which relationships a question needs
Codes are the relationships from the National 5 Physics relationships sheet (plus a few for methods). Tag every
relationship the candidate must *use* (not ones merely mentioned). Use the code strings exactly.

Dynamics: `d=vt` (incl. d = v̄t, s = vt, s = v̄t: speed, velocity, distance, displacement and time; a light-year in metres; a wave's speed over a distance; a projectile's horizontal motion),
`a=(v-u)/t` (incl. a projectile's vertical velocity, v = u + at), `F=ma`, `W=mg`, `Ew=Fd` (incl. W = Fd), `Ep=mgh`, `Ek=½mv²`,
`energy-conservation` (equating energies: Ep to Ek, work done to energy, electrical energy to heat), `vectors` (a resultant or a component by Pythagoras, trigonometry or a scale drawing),
`graph-area` (a displacement or distance from the area under a velocity–time graph; a projectile's range or height), `graph-gradient` (an acceleration from a velocity–time graph's gradient; a resistance from a V–I graph's; the gradient of an experiment's graph)
Electricity: `Q=It`, `V=IR`, `V2=R2Vs/(R1+R2)` (potential divider), `V1/V2=R1/R2`, `Rs=R1+R2`, `1/Rp=1/R1+1/R2`,
`series-parallel` (current and p.d. in series and parallel circuits: Is = I1 = I2, Vs = V1 + V2, Ip = I1 + I2, Vp = V1 = V2), `P=E/t`, `P=IV`, `P=I²R`, `P=V²/R`
Properties of matter: `Eh=cmΔT`, `Eh=ml`, `p=F/A`, `p1V1=p2V2`, `p1/T1=p2/T2`, `V1/T1=V2/T2`, `pV/T=constant`, `kelvin` (a temperature in degrees Celsius made kelvin, or back)
Waves: `f=N/t`, `v=fλ`, `T=1/f`
Radiation: `A=N/t`, `D=E/m`, `H=Dwr`, `Ḣ=H/t`, `half-life` (a half-life from a graph or data, or what remains after a number of half-lives)
Skills: `mean`, `given-relationship` (a relationship supplied in the question), `geometry` (the sheet's additional relationships: a circle's or a sphere's area, a sphere's volume)
Use `[]` for pure recall/explanation questions.

## Routine or non-routine — in National 5 Physics
Non-routine parts come to about a fifth of a paper's marks at most: the open-ended questions (two a paper) and the
parts that need a step, an insight or reasoning of their own. The demanding answers candidates learn stay routine. The
reports since 2018 say every year that "questions requiring justifications, descriptions or explanations are intended
to be more demanding": that is why so many of them are challenging, not a reason to call a learnt explanation
non-routine.

Routine (`true`): the standard method, applied as the course practises it. Whatever a kind of question needs every
time it is set is routine, even when the question does not point it out and many candidates miss it.
- Recall: state, name or define a definition, a unit, a law, a component, a band of the electromagnetic spectrum, a
  radiation or an object in space the course teaches as a fact (a vector, half-life, a transverse wave, ionisation, an
  exoplanet, fission); identify a component from its symbol, a radiation from its properties, the elements in a star
  from its spectrum.
- A calculation whose relationships and steps follow from what the question gives and asks, in a situation the papers
  use again and again: a resultant of two perpendicular vectors and its direction as a bearing, average speed and
  velocity, acceleration, a distance from the area under a velocity–time graph, F = ma, weight on another planet, work
  done, potential and kinetic energy and their conservation, a projectile launched horizontally, light-years, charge
  and current, Ohm's law, resistors in series and parallel, potential dividers, electrical power and energy, specific
  heat capacity and latent heat, pressure and the gas laws, wave speed, frequency and period, echoes, activity,
  absorbed and equivalent dose and dose rate, half-life. A calculation the question breaks into steps for the
  candidate is routine however long it is.
- The steps such a calculation always takes, pointed out or not: units and prefixes converted (minutes to seconds,
  kilometres to metres, degrees Celsius to kelvin, milli- and micro-), an echo's time halved, a value taken from the
  data sheet, the p.d. across a resistor in series with an LED as the supply's less the LED's, the unbalanced force
  found before F = ma (thrust less weight, push less friction), the energy to heat a liquid to its boiling point added
  to the energy to boil it, given information the calculation does not need.
- "Show that" a given value follows from such a calculation.
- A relationship given in the question (one not on the relationships sheet) used by substitution, with whatever
  rearranging it needs: most candidates manage it every year (the multiple-choice question on one, 2018–2025).
- Reading a value from a graph or a table of a kind the course teaches; drawing a graph from results (scales, labels,
  plotting, a line of best fit); sketching a graph or path whose shape the course teaches (the velocity–time graph of
  a standard motion, the path of a horizontally launched projectile).
- An explanation, description or method candidates learn as an answer: the kinetic model's account of a gas law, why
  heating takes longer in practice (heat lost to the surroundings), how the course's standard switching circuit
  switches on (a sensor's resistance and its p.d., the transistor switching on), measuring an average or
  instantaneous speed or an acceleration with light gates, a half-life with a Geiger–Müller tube, why measurements are
  repeated, an improvement candidates are taught (insulating a block, repeating and averaging).
- The effect of a change, with its justification, when that answer is itself learnt (a longer wire has a greater
  resistance, so a smaller current; a higher orbit has a longer period).
- A multiple-choice question asking for any of these.

Non-routine (`false`): the part asks for more than the standard method applied as practised.
- An open-ended question ("Using your knowledge of physics, comment on …"): always non-routine.
- A step or an insight particular to this question that it does not lead the candidate to: a quantity to work out
  that the question neither gives nor names (the mass left once propellant is used: 2016's four-mark acceleration,
  "an extra stage … over and above a standard three-mark calculation"), a detail of the situation that changes the
  calculation, a choice of which of several quantities a relationship needs.
- Several effects to combine, or a chain of reasoning to build: a change in a circuit justified through its total
  resistance, the current and a component's p.d. or power; a folded wire's resistance (two halves in parallel: 2019,
  "intended to be a challenging question"); seeing that a quantity does not change when it seems it should, and why.
- A circuit, a model or a piece of apparatus that differs from the standard one: how a circuit switches something off
  (with a relay: 2016, "testing the A grade criteria"), which current–voltage graph is an LED's (2015, an "A" mark).
- Reasoning beyond the model the course teaches; an unfamiliar situation, analogy or context where the candidate must
  decide which physics applies; a familiar relationship used in an unfamiliar way.
- A relationship given in the question that must be combined with another relationship or a further step.
- Evaluating a claim, a conclusion or an experimental design; suggesting an improvement or a further investigation
  for an experiment the course does not teach; interpreting unfamiliar data.
- A multiple-choice question that needs any of these: options or statements that only a candidate who sees the
  further step judges right.

The older course is the first National 5 (2014–2017 papers). For a part these lists leave borderline, the course
reports (2014–2019, 2022–2025) find that most candidates manage a relationship chosen from the sheet and used, a "show
that" with a standard relationship, a given relationship substituted, and plotting and reading the standard graphs.
Only some or a few manage a change in a circuit justified through its total resistance, a relationship established
from data, or an improvement specific to the apparatus.

## Challenging — in National 5 Physics
On the papers the reports cover part by part (2022–2025), about half the written parts are challenging and about a
quarter of the multiple-choice questions; 2025, a paper "more demanding than expected", reached two thirds of its
written parts. Built from the course reports for 2014–2019 and 2022–2025 (courses/n5-physics/reports/; their
part-by-part results: course_reports.json, tools/reports.py).

Not challenging (`false`): what most or many candidates manage, year after year.
- A relationship chosen from the sheet and used in a standard situation (candidates "coped particularly well", every
  report): the magnitude of a resultant of two perpendicular vectors, acceleration from a = (v − u)/t or a
  velocity–time graph, a distance from the area under a given graph, an average speed, weight on another planet and a
  mass from a weight, F = ma when the unbalanced force is given, kinetic and potential energy, work done, power and
  energy, Q = It, Ohm's law, the total resistance of series, parallel and combination circuits, electrical power,
  potential dividers, Eh = cmΔT, p = F/A, Boyle's law, v = fλ, f = N/t and T = 1/f, activity, absorbed and equivalent
  dose, a half-life read from a graph that starts at zero, the activity after whole half-lives, a light-year in metres
  (when it is not a "show that").
- "Show that" calculations with a standard relationship and direct substitution.
- A relationship given in the question, substituted (the multiple-choice question on one: most, every year).
- Plotting a graph (scales, labels and units: most); reading a value from a graph or a table; a conclusion read from a
  graph.
- Recall and recognition of standard content: a component from its symbol and how meters connect, the order and
  properties of the electromagnetic spectrum, the elements in a star from line spectra, geostationary satellites
  (24 hours, about 36 000 km), a closer orbit's shorter period, the age of the Universe and the Big Bang, an asteroid
  or an exoplanet, the nature and penetration of alpha, beta and gamma, fission and fusion in multiple choice, sound
  as a longitudinal wave, the normal and the angles of incidence and refraction, the reaction to a force.
- The effect of a change justified by one learnt link (a longer wire, a smaller current; lamps added in parallel).
- Why measurements are repeated, and repeating and averaging for reliability; a safety precaution with a radioactive
  source.

Challenging (`true`): the kinds of task the reports find only some or a few candidates manage, year after year.
- An open-ended question: always (many name a relevant point, few develop it).
- A justification ("You must justify your answer", "Explain your answer"): the effect is often right, the
  justification seldom. Above all: a change in a circuit justified through its total resistance, the current and a
  component's p.d. or power; a radioactive source chosen and justified by its half-life, its radiation and the
  materials around it; a projectile's time of flight not depending on its horizontal speed.
- What refraction changes and what it does not (a shorter wavelength, the same frequency, a lower speed), stated or
  justified: some, from 2018 to 2024.
- An explanation in words that must be precise, above all:
  - a switching circuit explained in p.d.s (the sensor's resistance, its p.d. or the variable resistor's, the
    transistor switching on), not in currents; why a resistor is in series with an LED;
  - the kinetic model of a gas (particles hitting the walls more often or harder, so a greater force and pressure),
    matched to the change the question describes;
  - why less in practice: heat lost to the surroundings and where it goes (not "energy lost"); friction or air
    resistance tied to the energy;
  - Newton's laws: balanced forces as equal and opposite, the forces on a body named (weight, not "gravity"), a
    parachute's or a rocket's forces, a small force acting for a long time, "weightlessness" (never "no gravity in
    space");
  - fission and fusion of nuclei (not atoms), a chain reaction (the released neutrons causing further fissions),
    ionisation;
  - a definition with its key words: a transverse or a longitudinal wave, gamma radiation, a beta particle, an
    activity, pressure;
  - a suitable detector named (photographic film or a CCD; an infrared detector, not a device containing one), a use
    of nuclear radiation other than power or weapons;
  - space travel in physics terms: a challenge or a risk (not life support or cost), why solar cells give less power
    far from the Sun (less of the Sun's energy reaches each square metre, not "too far away"), how passing a planet
    shortens a journey.
- Practical work, the weakest area in the reports:
  - describing a method: what is measured, how a variable is changed, what is kept the same (light gates, the
    half-life experiment with a Geiger–Müller tube and the background count subtracted, a range of p.d. and current
    from a variable resistor);
  - an improvement specific to the apparatus (which part to insulate, counting for longer), not a bare "repeat";
  - a relationship established from data (p/T or pV for every pair, a graph of p against 1/V) or a conclusion from it;
  - a line or curve of best fit (not dot to dot, not forced through the origin); a prediction from one's own graph; a
    resistance from a gradient when the line misses the origin.
- A calculation that turns on a trap the reports name:
  - a direction: a resultant's direction as a bearing, a velocity or displacement without its direction, an average
    velocity over a closed path;
  - a detail of the situation that changes the calculation (the number of laps, a return journey printed in bold);
  - the unbalanced force not found before F = ma (thrust less weight, push less friction), or the mass that changes
    as propellant is used;
  - a gas law with its temperatures given in degrees Celsius (they must be made kelvin: some or a few nearly every
    year, 2014–2025); a graph against degrees Celsius taken for one against kelvin;
  - an echo's time not halved, or the speed of light used for sound;
  - prefixes (milli-, micro-, nano-) and a rate per hour or per minute used over a time in other units (mSv h⁻¹
    for minutes, MBq for hours); a plain conversion of minutes or hours to seconds most manage (Q = It: 2016–2024);
  - the wrong relationship or value: latent heat for heating, or cmΔT for boiling; heating and boiling as two
    stages added (or the energy left for boiling after heating); the mass boiled away, not the whole; fusion's latent
    heat for vaporisation; a fuse's rating used as the current; the total current of parallel branches;
  - a projectile's vertical motion: the horizontal speed used as the vertical, the final instead of the average
    vertical velocity for a height;
  - a pressure's catch: the largest face for the least pressure, the area of every foot or fin;
  - a half-life from a graph that does not start at zero, or a count not corrected for background;
  - energy from many decays (activity times energy per decay), the number of electrons from a charge;
  - a "show that" needing a conversion or a less common relationship (f = N/t, a distance in light-years, kilometres
    to metres);
  - significant figures and rounding in the middle of a calculation.
- A sketch or diagram marked for its precision: a diffraction pattern (a straight middle section, the same
  wavelength, curved edges), a ray through a block (no bending along the normal, bending on the way out), a
  projectile's vertical velocity–time graph, a vector diagram.
- A question like a familiar one but asking something else, which candidates answer with the familiar answer (a
  circuit switching off where switching on is usual, a projectile seen from another frame, an absorbed dose where the
  equivalent dose is usual).
