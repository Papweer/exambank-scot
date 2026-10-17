# Higher Physics question taxonomy (current SQA Higher Physics course spec)

Every question gets a `unit` and one or more `topics` (codes below). Use the code strings exactly.

## ODU — Our Dynamic Universe
- `ODU.motion` — Motion: equations and graphs (suvat, displacement/velocity/acceleration-time graphs, vectors & scalars, resultant/components of vectors, relative velocity)
- `ODU.forces` — Forces, energy and power (Newton's laws, free-body diagrams, resolving forces on slopes, tension, lifts, terminal velocity, work done, Ep/Ek, power, conservation of energy)
- `ODU.collisions` — Collisions, explosions and impulse (momentum conservation, elastic/inelastic, kinetic energy in collisions, impulse, force-time graphs, Newton's 3rd law in explosions)
- `ODU.gravitation` — Gravitation (projectiles, satellites/orbits, Newton's universal law of gravitation)
- `ODU.relativity` — Special relativity (frames of reference, constancy of c, time dilation, length contraction)
- `ODU.universe` — The expanding Universe (Doppler effect for sound, redshift, Hubble's law, age/expansion of universe, dark matter/dark energy, Big Bang evidence, CMB, peak wavelength vs temperature of stellar objects)

## PW — Particles and Waves
- `PW.standard_model` — Standard Model (orders of magnitude, fermions/bosons, quarks/leptons, hadrons/baryons/mesons, antimatter, beta decay & neutrinos, forces & exchange particles)
- `PW.charged_particles` — Forces on charged particles (electric fields, field lines, W=QV, particle accelerators, magnetic fields & moving charges, direction rules)
- `PW.nuclear` — Nuclear reactions (fission, fusion, nuclear equations, E=mc², mass defect, plasma containment)
- `PW.inverse_square` — Inverse square law (irradiance, I=P/A, I ∝ 1/d²)
- `PW.photoelectric` — Wave-particle duality (photoelectric effect, threshold frequency, work function, E=hf)
- `PW.interference` — Interference (coherence, path difference, phase, gratings dsinθ=mλ, constructive/destructive)
- `PW.spectra` — Spectra (energy levels, emission/absorption line spectra, continuous spectra, E2−E1=hf)
- `PW.refraction` — Refraction of light (refractive index, wavelength/frequency/speed changes, critical angle, total internal reflection, dispersion)

## ELEC — Electricity
- `ELEC.ac` — Monitoring and measuring a.c. (peak/r.m.s., oscilloscope traces, frequency)
- `ELEC.circuits` — Current, potential difference, power and resistance (Ohm's law, series/parallel resistance, potential dividers, power)
- `ELEC.emf` — Electrical sources and internal resistance (e.m.f., t.p.d., lost volts, short circuit current, graphs of V vs I)
- `ELEC.capacitors` — Capacitors (C=Q/V, energy stored, charging/discharging graphs, time constant behaviour qualitatively)
- `ELEC.semiconductors` — Conductors, semiconductors and insulators; p-n junctions (band theory, doping, LEDs, photodiodes/solar cells)

## SKILLS — cross-cutting
- `SKILLS.uncertainty` — Uncertainties (random/scale-reading/systematic, mean, percentage uncertainty, combining)
- `SKILLS.experimental` — Experimental design / evaluation / data analysis / graph-drawing
- `SKILLS.open` — Open-ended "use your knowledge of physics" question

A question can carry a SKILLS topic in addition to its content topic (e.g. a momentum experiment with uncertainty parts). The `unit` field is the content unit (ODU / PW / ELEC); use `SKILLS` as the unit only when there is no content topic at all.

## OFF-SPEC content (NOT in the current Higher course) — use these codes
- `OFF.density_pressure` — density, pressure, pressure in fluids, upthrust/buoyancy
- `OFF.gas_laws` — gas laws, kinetic theory, absolute zero / Kelvin conversions as a topic
- `OFF.wheatstone` — Wheatstone bridge (balanced/unbalanced)
- `OFF.opamps` — operational amplifiers
- `OFF.mosfet_transistors` — MOSFETs / transistors / photodiode photoconductive-photovoltaic *mode* detail beyond current course
- `OFF.lasers` — lasers, stimulated emission
- `OFF.dosimetry` — absorbed dose, equivalent dose, radiation weighting factor, half-value thickness, background radiation, radiation safety
- `OFF.radioactivity_basic` — activity, half-life, alpha/beta/gamma properties (now National 5)
- `OFF.ac_capacitor_frequency` — current vs frequency in capacitive/resistive a.c. circuits
- `OFF.polarisation` — polarisation / Brewster angle
- `OFF.other` — anything else not on the current spec (explain in spec_notes)

Note: things still in the course despite appearing old: vectors, suvat, projectiles, momentum, impulse, a.c., capacitors, internal resistance, semiconductors/LEDs, photoelectric effect, interference, refraction, spectra, irradiance, fission/fusion are all IN spec. Kelvin conversions inside a stellar temperature (Wien) question are fine.

## Ratings
- `in_spec`: `"yes"` (whole question fits current course), `"partial"` (some sub-parts off-spec — list which in spec_notes), `"no"`.
- `difficulty`: 1 = basic (recall, a definition, or one-step substitution into a single relationship, or one simple graph reading), 2 = standard (two-step / combining two relationships / standard explanation), 3 = demanding (multi-step, unfamiliar context, requires reasoning across concepts, extended explanation, open-ended).
- `simple`: true when the question (as a whole) is basic: just using one formula / substituting values, recall of a fact or unit, or a basic graph reading/sketch. For written questions with sub-parts, `simple` is true only if ≥ 60% of the marks are basic sub-parts. Also record per sub-part ratings in `parts`.

## Question kind (`kind`) — what the student actually has to do
Recorded for the whole question (dominant kind by marks) and for every sub-part in `parts`:
- `recall` — state/name/define a fact, law, unit, particle, definition; identify scalar vs vector; recall-only statements
- `formula` — a single relationship with values substituted directly (one-step calculation)
- `graph` — basic graph reading, sketching or choosing a graph shape (no further reasoning)
- `calculation` — multi-step calculation: combining relationships, intermediate results, rearranging across steps, resolving then applying, etc.
- `explanation` — explain/describe/justify using physics reasoning (incl. "show that" with reasoning, comparing situations)
- `experimental` — experimental method, improvements, uncertainty, data analysis, drawing a best-fit line
- `open` — open-ended "use your knowledge of physics" question
`simple` = true for recall, formula and graph kinds (for written questions: ≥ 60% of marks in those kinds).

## Routine or non-routine (`routine`) — for every marked part
The level of demand of the task a part sets, as the SQA designs its papers: a routine part is one a candidate working
at grade C is expected to manage; a non-routine part asks for what marks out a grade A candidate. Non-routine parts
come to roughly a fifth of a paper's marks: the SQA's grade A marks are about 30% ("the level of demand of a question
rather than the difficulty candidates may have"), but those that ask for a demanding answer candidates learn stay
routine here. Judge the demand of the task first: a routine part can be one many get wrong (a definition, a sign
convention, a unit), and a non-routine part can be short and worth one mark. How candidates do settles only a part
the rules below leave borderline (the last paragraph).

Routine (`true`): the standard method, applied as the course practises it. Whatever a kind of question needs every
time it is set is routine, even when the question does not point it out and many candidates miss it.
- Recall: state, name or define a law, a definition, a unit, a particle or a classification the course teaches as a
  fact; identify a standard effect, mode or component.
- A calculation whose relationships and steps follow from what the question gives and asks, in a situation of a kind
  the papers use again and again: components and times of a projectile, Newton's second law on a slope or for
  connected bodies, momentum and impulse in a collision, work, energy and power, gravitational force, time dilation
  and length contraction, the Doppler effect, redshift and Hubble's law, photon energy, photoelectric emission, energy
  levels and spectra, interference and gratings, refraction and critical angle, irradiance, resistor networks, EMF and
  internal resistance, potential dividers, capacitors, peak and r.m.s. values, mean and uncertainties. A calculation
  the question breaks into steps for the candidate ("Calculate: (i) … (ii) …") is routine however long it is.
- The steps such a calculation always takes, pointed out or not: a capacitor's voltage as the supply's less the
  resistor's, the kinetic energy at the start added to the work done, a value taken from the data sheet, given
  information the calculation does not need.
- "Show that" a given value follows from such a calculation.
- A relationship given in the question (one not on the relationships sheet) used by substitution, with whatever
  rearranging it needs: every paper sets one, and the course reports find most candidates manage it every year.
- Reading a value, a gradient, an intercept or an area from a graph of a kind the course teaches, even when its axes
  do not start at zero; plotting results; sketching or choosing a graph whose shape the course teaches.
- An explanation, description or experimental method candidates learn as an answer: why there is a threshold
  frequency, how an LED emits light in terms of bands, how to measure the acceleration down a slope, how to reduce the
  uncertainty in a standard experiment; establishing a proportional or inverse-square relationship from a table of
  data.
- The effect of a change, with its justification, when that answer is itself learnt (a larger grating spacing gives
  smaller angles; a larger internal resistance gives more lost volts).
- A multiple-choice question asking for any of these.

Non-routine (`false`): the part asks for more than the standard method applied as practised.
- An open-ended question ("Using your knowledge of physics, comment on …"): always non-routine.
- A step or an insight particular to this question that it does not lead the candidate to, before a standard
  calculation can start or finish: a quantity measured from somewhere other than where the standard relationship
  measures it, a quantity to work out that the question neither gives nor names, a choice of which of several
  quantities a relationship needs, results to combine that the question has not linked, a condition or an assumption
  to spot.
- Several effects to combine: two quantities changed at once in a relationship, a result that depends on two effects,
  or seeing that a quantity does not change when something it seems to depend on does, and why (the work done on a
  charge, QV, so its final speed, does not depend on the plates' separation).
- A justification or explanation the candidate must build from more than one idea rather than recall: the effect of a
  change when it is not a learnt answer, how an observation supports a model when the link takes more than one step,
  why a result comes out as it does.
- Reasoning beyond the model the course teaches (what air resistance does to a projectile's velocity graphs).
- An unfamiliar situation, apparatus, model or analogy, where the candidate must decide which physics applies; a
  familiar relationship used in an unfamiliar way.
- A relationship given in the question that must be combined with another relationship or a further step, or matched
  to a graph's gradient or intercept to find a constant; a graph with axes the course does not use whose gradient or
  intercept must be interpreted.
- Evaluating a claim, a conclusion or an experimental design; suggesting an improvement, an alteration or a further
  investigation for an experiment the course does not teach; interpreting unfamiliar data.
- A multiple-choice question that needs any of these: options or statements that only a candidate who sees the
  further step judges right.

Each marked part is judged on its own, given what the parts before it have set up; a question is non-routine if any
part is. A question from an older course (the Revised and old Highers, 2007–2015) is judged against the course it was
set for: a task that course drilled is routine even if the current course no longer teaches it.

A part the rules above leave borderline is decided by how candidates do on that kind of task, as the SQA's course
reports (2019, 2022–2025) record it: a kind of task most candidates manage when it is set is routine; one only some
or a few manage, year after year, is non-routine. Most manage one-step calculations with the sheet's relationships,
"show that" calculations, a given relationship substituted or rearranged, and the standard graphs of EMF and internal
resistance, axes not starting at zero included. Only some or a few manage a given relationship matched to a graph's
gradient to find a constant, and suggesting an improvement or an alteration to an experiment.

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

## Spoiler-free summaries (`summary_clean`)
A one-line description of the situation and what is asked, without naming the relationship, the method or the answer.
Bad: "Distance travelled by an accelerating boat using v²=u²+2as". Good: "Boat accelerating uniformly between two speeds: distance travelled".
Bad: "Recoil speed of cannon (momentum conservation)". Good: "Cannon fires a cannonball: speed of the cannon just after firing".
