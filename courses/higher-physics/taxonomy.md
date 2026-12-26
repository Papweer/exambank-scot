# Higher Physics: classification vocabulary

The course's own vocabulary for the classification: its topics and its relationships. The fields themselves are defined
for every course in `shared/classification/fields.md`, and the kinds of task are the sciences'
(`shared/classification/kinds/sciences.md`); `docs/courses/classification.md` says how a course is classified. Use the
codes exactly.

## Topics
A part's topic is the content its marks test (`ODU`, `PW`, `ELEC`); its skills are the `SKILLS` topics it also tests,
and its topic too only when it has no content of its own. A question's unit is the content unit with most of its marks,
`SKILLS` only when it has no content topic.

### ODU — Our Dynamic Universe
- `ODU.motion` — Motion: equations and graphs
- `ODU.forces` — Forces, energy and power
- `ODU.collisions` — Collisions, explosions and impulse
- `ODU.gravitation` — Gravitation
- `ODU.relativity` — Special relativity
- `ODU.universe` — The expanding Universe

### PW — Particles and Waves
- `PW.standard_model` — Standard Model
- `PW.charged_particles` — Forces on charged particles
- `PW.nuclear` — Nuclear reactions
- `PW.inverse_square` — Inverse square law
- `PW.photoelectric` — Wave-particle duality
- `PW.interference` — Interference
- `PW.spectra` — Spectra
- `PW.refraction` — Refraction of light

### ELEC — Electricity
- `ELEC.ac` — Monitoring and measuring a.c.
- `ELEC.circuits` — Circuits
- `ELEC.emf` — Internal resistance
- `ELEC.capacitors` — Capacitors
- `ELEC.semiconductors` — Semiconductors and p-n junctions

### SKILLS — Skills
Cross-cutting: tested beside a content topic.
- `SKILLS.uncertainty` — Uncertainties
- `SKILLS.experimental` — Experimental skills

### OFF — Old course topics
Not on the current course: its earlier courses' content.
- `OFF.density_pressure` — Density and pressure
- `OFF.gas_laws` — Gas laws
- `OFF.wheatstone` — Wheatstone bridge
- `OFF.opamps` — Operational amplifiers
- `OFF.mosfet_transistors` — Transistors
- `OFF.lasers` — Lasers
- `OFF.dosimetry` — Dosimetry
- `OFF.radioactivity_basic` — Radioactivity
- `OFF.ac_capacitor_frequency` — Resistors and capacitors in a.c. circuits
- `OFF.other` — Other topics

Still on the current course, though they may look old: vectors, suvat, projectiles, momentum, impulse, a.c.,
capacitors, internal resistance, semiconductors and LEDs, the photoelectric effect, interference, refraction, spectra,
irradiance, fission and fusion. Kelvin conversions inside a stellar temperature (Wien) question are on the course.

## Relationships (`formulas`) — which relationships a question needs
Codes are the relationships from the SQA Higher Physics relationships sheet (plus a few skills).

Our Dynamic Universe: `d=vt` (incl. s=vt, average speed/velocity), `v=u+at`, `s=ut+½at²`, `v²=u²+2as`, `s=½(u+v)t`,
`W=mg`, `F=ma`,
`Ew=Fd`, `Ep=mgh`, `Ek=½mv²`, `P=E/t`, `energy-conservation` (equating Ep/Ek/work), `p=mv`, `momentum-conservation`,
`Ft=mv-mu`, `F=Gm1m2/r²`, `t'=t/√(1-v²/c²)`, `l'=l√(1-v²/c²)`, `fo=fs(v/(v±vs))`, `z=Δλ/λ`, `z=v/c`, `v=H0d`,
`λmax-T` (peak wavelength vs temperature, qualitative Wien)
Particles and Waves: `E=mc²`, `W=QV`, `Ek=½mv²`, `E=hf`, `Ek=hf-hf0`, `E2-E1=hf`, `v=fλ`, `T=1/f`, `dsinθ=mλ`,
`path-difference=mλ`, `n=sinθ1/sinθ2`, `sinθ1/sinθ2=λ1/λ2=v1/v2`, `sinθc=1/n`, `I=k/d²`, `I=P/A`
Electricity: `V=IR`, `P=IV`, `P=I²R`, `P=V²/R`, `Rs=R1+R2`, `1/Rp=1/R1+1/R2`, `E=V+Ir`, `V2=R2Vs/(R1+R2)` (potential divider),
`C=Q/V`, `E=½QV` (capacitor energy, any form), `Q=It`, `Vpeak=√2Vrms`, `Ipeak=√2Irms`
Skills: `random-uncertainty`, `percentage-uncertainty`, `density=m/V`
