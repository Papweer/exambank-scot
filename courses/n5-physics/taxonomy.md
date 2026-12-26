# National 5 Physics: classification vocabulary

The course's own vocabulary for the classification: its topics and its relationships. The fields themselves are defined
for every course in `shared/classification/fields.md`, and the kinds of task are the sciences'
(`shared/classification/kinds/sciences.md`); `docs/courses/classification.md` says how a course is classified. Use the
codes exactly.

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
