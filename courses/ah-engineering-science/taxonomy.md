# Advanced Higher Engineering Science: classification vocabulary

The course's own vocabulary for the classification: its topics and its relationships. The fields themselves are defined
for every course in `shared/classification/fields.md`, and the kinds of task are the technologies'
(`shared/classification/kinds/technologies.md`); `docs/courses/classification.md` says how a course is classified. Use
the codes exactly.

## Topics
The units are the course specification's themes and areas: the systems approach and energy, engineering project
management, analogue and digital electronics and control, generation and transmission, drive systems, structures and
forces, and materials. A part's topic is the content its marks test. A question set in a context takes the topic of the
engineering its marks test; a question ranges over several units, so each part is judged by itself. The course's papers
run from 2016: 60 marks to 2019, 75 from 2021, the same content. Worksheets are printed in the answer booklet.

### SYS — The systems approach and energy
- `SYS.systems` — Systems analysis
- `SYS.energy` — Energy and efficiency

### PROJ — Engineering project management
- `PROJ.time` — Time management
- `PROJ.cost` — Cost management
- `PROJ.lifecycle` — Project life cycle and resources
- `PROJ.impacts` — Impacts of engineering

### ANALOGUE — Analogue electronics
- `ANALOGUE.nodal` — Kirchhoff's laws and nodal analysis
- `ANALOGUE.biasing` — Transistor biasing
- `ANALOGUE.opamps` — Operational amplifiers
- `ANALOGUE.schmitt` — Schmitt triggers
- `ANALOGUE.oscillators` — Oscillators

### DIGITAL — Digital electronics and control
- `DIGITAL.interfacing` — Interfacing microcontrollers
- `DIGITAL.conversion` — A–D and D–A conversion
- `DIGITAL.programs` — Programming control
- `DIGITAL.logic` — Logic

### POWER — Generation and transmission
- `POWER.generation` — Electrical power generation
- `POWER.transmission` — Electrical power transmission
- `POWER.conversion` — AC–DC and DC–AC conversion

### DRIVE — Drive systems
- `DRIVE.forces` — Forces and torque

### STRUCT — Structures and forces
- `STRUCT.equilibrium` — Equations of equilibrium
- `STRUCT.diagrams` — Shear force and bending moment

### MAT — Materials
- `MAT.second_moment` — Second moment of area
- `MAT.bending` — Bending equation
- `MAT.deflection` — Deflection of beams

## Relationships (`formulas`) — which relationships a question needs
Codes are the relationships of the Advanced Higher Engineering Science Data Booklet (plus a few for methods).

Energy and power: `Eh=cmΔT`, `Ew=Fd`, `P=E/t`, `P=VI` (incl. P = V²/R, P = I²R), `P=2πnT`, `η=out/in` (efficiency, of energy or of power)
Mechanisms: `speed×size` (input speed × input size = output speed × output size), `T=Fr` (the torque on a shaft, a pulley or a gear from a force at its radius), `M=Fx` (a moment or a bending moment from a force and its distance, and with `moments` whenever moments are taken), `moments` (Σ clockwise moments = Σ anti-clockwise moments, to find a reaction or an unknown force)
Structures: `FoS` (factor of safety), `M/I=σ/y=E/R` (the general bending equation), `FS=dM/dx` (shear force)
Bending of beams: `deflection` (a maximum deflection or bending moment from the booklet's table of beams), `Ixx=BD³/12` (a rectangular section's second moment, incl. a hollow section as a difference of two), `I=πD⁴/64`
Electrical and electronic: `V=IR`, `Rs=R1+R2`, `1/Rp=1/R1+1/R2` (incl. the two-resistor form), `ΣI=0` (Kirchhoff's first law), `V1/V2=R1/R2` (voltage divider)
Transistors: `hFE=Ic/Ib`
Operational amplifiers: `Av=Vo/Vi` (gain), `inverting` (Vo/Vi = −Rf/Ri), `non-inverting` (Vo/Vi = 1 + Rf/Ri), `comparator` (Vo saturates by Vi against Vref), `difference` (Vo = (V2 − V1) Rf/Ri), `summing` (Vo = −Rf(V1/R1 + V2/R2 + …)), `integrator` (ΔVout = −(1/RC) ∫ Vin dt)
Oscillators: `f=1/2πRC` (Wien bridge), `555-mark` (T1 = 0·7(R1 + R2)C), `555-space` (T2 = 0·7 R2 C)
Transformers: `V2/V1=N2/N1` (the ideal transformer's voltages, currents and turns)
