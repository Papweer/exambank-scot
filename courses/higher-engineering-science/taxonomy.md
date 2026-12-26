# Higher Engineering Science: classification vocabulary

The course's own vocabulary for the classification: its topics and its relationships. The fields themselves are defined
for every course in `shared/classification/fields.md`, and the kinds of task are the technologies'
(`shared/classification/kinds/technologies.md`); `docs/courses/classification.md` says how a course is classified. Use
the codes exactly.

## Topics
The units are the course specification's areas: the systems approach, energy and efficiency, engineering roles and
impacts, analogue and digital electronic control, drive systems, pneumatics, structures and forces, and materials. A
part's topic is the content its marks test. A question set in a context takes the topic of the engineering its marks
test; a question ranges over several units, so each part is judged by itself. The course's papers run from 2015: 90
marks to 2018, 110 from 2019, the same content. A program may be printed twice, in PBASIC and in Arduino, the candidate
answering in either.

### SYS — The systems approach
- `SYS.diagrams` — System diagrams
- `SYS.control` — Feedback and control

### ENERGY — Energy and efficiency
- `ENERGY.forms` — Forms of energy
- `ENERGY.efficiency` — Efficiency and energy audits

### ROLE — Engineering roles and impacts
- `ROLE.disciplines` — Engineering roles and skills
- `ROLE.impacts` — Impacts of engineering

### ANALOGUE — Analogue electronic control systems
- `ANALOGUE.circuits` — Circuits
- `ANALOGUE.divider` — Voltage dividers and sensors
- `ANALOGUE.bjt` — Bipolar junction transistors
- `ANALOGUE.mosfet` — MOSFETs
- `ANALOGUE.opamps` — Operational amplifiers

### DIGITAL — Digital electronic control systems
- `DIGITAL.logic` — Logic
- `DIGITAL.programs` — Programmable control
- `DIGITAL.pwm` — Pulse-width modulation

### DRIVE — Drive systems
- `DRIVE.systems` — Drive systems
- `DRIVE.components` — Drive components
- `DRIVE.torque` — Torque and power

### PNEU — Pneumatics
- `PNEU.circuits` — Sequential control circuits
- `PNEU.electro` — Electro-pneumatic control
- `PNEU.force` — Force, pressure and area

### STRUCT — Structures and forces
- `STRUCT.equilibrium` — Equilibrium of forces
- `STRUCT.beams` — Reaction forces
- `STRUCT.frames` — Frames

### MAT — Materials
- `MAT.properties` — Properties of materials
- `MAT.stress` — Stress, strain and Young's modulus
- `MAT.safety` — Factor of safety and strain energy

## Relationships (`formulas`) — which relationships a question needs
Codes are the relationships of the Higher Engineering Science Data Booklet (plus a few for methods).

Energy and power: `Ep=mgh`, `Ek=½mv²`, `Eh=cmΔT`, `Ee=VIt`, `Ew=Fd`, `P=E/t`, `P=VI` (incl. P = V²/R, P = I²R), `P=Fv`, `P=2πnT`, `η=out/in` (efficiency, of energy or of power)
Mechanisms: `VR=in/out` (velocity ratio, speed of input over speed of output, or teeth driven over teeth driving), `T=Fr` (the torque on a shaft, a pulley or a gear from a force at its radius), `C=πd`, `M=Fx` (a moment or a bending moment from a force and its distance, and with `moments` whenever moments are taken), `moments` (Σ clockwise moments = Σ anti-clockwise moments, to find a reaction or an unknown force)
Pneumatic systems: `A=πr²` (incl. A = πd²/4)
Structures: `σ=F/A`, `ε=Δl/l`, `Es=½Fx`, `E=σ/ε`, `FoS` (factor of safety)
Electrical and electronic: `V=IR`, `Rs=R1+R2`, `ΣI=0` (Kirchhoff's first law), `ΣE=ΣIR` (Kirchhoff's second law), `V1/V2=R1/R2` (voltage divider)
Transistors: `hFE=Ic/Ib`
Operational amplifiers: `Av=Vo/Vi` (gain), `inverting` (Vo/Vi = −Rf/Ri), `non-inverting` (Vo/Vi = 1 + Rf/Ri), `comparator` (Vo saturates by Vi against Vref), `difference` (Vo = (V2 − V1) Rf/Ri), `summing` (Vo = −Rf(V1/R1 + V2/R2 + …))
Methods: `duty-cycle` (a mark-space ratio or a duty cycle)
