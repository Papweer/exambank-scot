# National 5 Physics: classification vocabulary

The course's own vocabulary for the classification: its topics, its relationships, and what challenging looks like in
it. The fields themselves are defined for every course in `shared/classification/fields.md`, and the kinds of task are
the sciences' (`shared/classification/kinds/sciences.md`); `docs/courses/classification.md` says how a course is
classified. Use the codes exactly.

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
- `DYN.vectors` — Vectors and scalars
- `DYN.vt_graphs` — Velocity–time graphs
- `DYN.acceleration` — Acceleration
- `DYN.newton` — Newton's laws
- `DYN.energy` — Energy
- `DYN.projectiles` — Projectile motion

### SPACE — Space
- `SPACE.exploration` — Space exploration
- `SPACE.cosmology` — Cosmology

### ELEC — Electricity
- `ELEC.charge` — Electrical charge carriers
- `ELEC.fields` — Electric fields and potential difference
- `ELEC.ohms_law` — Ohm's law
- `ELEC.circuits` — Practical circuits
- `ELEC.power` — Electrical power

### MATTER — Properties of matter
- `MATTER.heat_capacity` — Specific heat capacity
- `MATTER.latent_heat` — Specific latent heat
- `MATTER.gas_laws` — Gas laws and the kinetic model

### WAVES — Waves
- `WAVES.parameters` — Wave parameters and behaviours
- `WAVES.em_spectrum` — Electromagnetic spectrum
- `WAVES.refraction` — Refraction of light

### RAD — Radiation
- `RAD.properties` — Nuclear radiation and its uses
- `RAD.dose` — Dose and safety
- `RAD.half_life` — Activity and half-life
- `RAD.fission_fusion` — Fission and fusion

### SKILLS — Skills
Cross-cutting: tested beside a content topic.
- `SKILLS.experimental` — Experimental methods and evaluation
- `SKILLS.data` — Graphs and tables

## Relationships (`formulas`) — which relationships a question needs
Codes are the relationships from the National 5 Physics relationships sheet (plus a few for methods).

Dynamics: `d=vt` (incl. d = v̄t, s = vt, s = v̄t: speed, velocity, distance, displacement and time; a light-year in metres; a wave's speed over a distance; a projectile's horizontal motion),
`a=(v-u)/t` (incl. a projectile's vertical velocity, v = u + at), `F=ma`, `W=mg`, `Ew=Fd` (incl. W = Fd), `Ep=mgh`, `Ek=½mv²`,
`energy-conservation` (equating energies: Ep to Ek, work done to energy, electrical energy to heat)
Electricity: `Q=It`, `V=IR`, `V2=R2Vs/(R1+R2)` (potential divider), `V1/V2=R1/R2`, `Rs=R1+R2`, `1/Rp=1/R1+1/R2`,
`P=E/t`, `P=IV`, `P=I²R`, `P=V²/R`
Properties of matter: `Eh=cmΔT`, `Eh=ml`, `p=F/A`, `p1V1=p2V2`, `p1/T1=p2/T2`, `V1/T1=V2/T2`, `pV/T=constant`, `kelvin` (a temperature in degrees Celsius made kelvin, or back)
Waves: `f=N/t`, `v=fλ`, `T=1/f`
Radiation: `A=N/t`, `D=E/m`, `H=Dwr`, `Ḣ=H/t`, `half-life` (a half-life from a graph or data, or what remains after a number of half-lives)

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
