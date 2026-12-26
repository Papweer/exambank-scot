# National 5 Engineering Science: classification vocabulary

The course's own vocabulary for the classification: its topics, its relationships, and what challenging looks like in
it. The fields themselves are defined for every course in `shared/classification/fields.md`, and the kinds of task are
the technologies' (`shared/classification/kinds/technologies.md`); `docs/courses/classification.md` says how a course is
classified. Use the codes exactly.

## Topics
The units are the course specification's areas: the systems approach, energy and efficiency, engineering roles and
impacts, analogue and digital electronic control, drive systems, pneumatics, structures and forces, and materials. A
part's topic is the content its marks test. A question set in a context (a lifeboat, an air fryer, a climbing wall)
takes the topic of the engineering its marks test, not of its context; a question ranges over several units, so each
part is judged by itself. The course's papers run from 2014: 90 marks to 2017, 110 from 2018, the same content.

### SYS — The systems approach
- `SYS.diagrams` — System and sub-system diagrams
- `SYS.control` — Open-loop and closed-loop control

### ENERGY — Energy and efficiency
- `ENERGY.forms` — Forms of energy
- `ENERGY.efficiency` — Efficiency and energy audits

### ROLE — Engineering roles and impacts
- `ROLE.disciplines` — Engineering roles and disciplines
- `ROLE.impacts` — Impacts of engineering

### ANALOGUE — Analogue electronic control systems
- `ANALOGUE.components` — Components and their functions
- `ANALOGUE.circuits` — Ohm's law and resistors
- `ANALOGUE.divider` — Voltage dividers
- `ANALOGUE.transistor` — Transistors and relays

### DIGITAL — Digital electronic control systems
- `DIGITAL.logic` — Logic
- `DIGITAL.microcontrollers` — Microcontrollers
- `DIGITAL.programs` — Flowcharts and programs

### DRIVE — Drive systems
- `DRIVE.motion` — Motion
- `DRIVE.gears` — Gear trains
- `DRIVE.friction` — Friction and wear

### PNEU — Pneumatics
- `PNEU.components` — Pneumatic components and symbols
- `PNEU.circuits` — Pneumatic circuits
- `PNEU.force` — Force, pressure and area

### STRUCT — Structures and forces
- `STRUCT.forces` — Forces in structures
- `STRUCT.moments` — Moments

### MAT — Materials
- `MAT.selection` — Selecting materials
- `MAT.stress` — Stress and strain

## Relationships (`formulas`) — which relationships a question needs
Codes are the relationships of the National 4/5 Engineering Science Data Booklet (plus a few for methods).

Energy and power: `Ep=mgh`, `Ek=½mv²`, `Eh=cmΔT`, `Ee=VIt`, `Ew=Fd`, `P=E/t`, `P=VI` (incl. P = V²/R, P = I²R), `η=out/in` (efficiency, of energy or of power)
Mechanisms: `VR=in/out` (velocity ratio, speed of input over speed of output, or teeth driven over teeth driving), `speed×size` (input speed × input size = output speed × output size), `M=Fx` (a moment or a bending moment from a force and its distance, and with `moments` whenever moments are taken), `moments` (Σ clockwise moments = Σ anti-clockwise moments, to find a reaction or an unknown force)
Pneumatic systems: `P=F/A` (pressure, force and area), `A=πr²` (incl. A = πd²/4)
Structures: `σ=F/A`, `ε=Δl/l`
Electrical and electronic: `V=IR`, `Rs=R1+R2`, `1/Rp=1/R1+1/R2` (incl. the two-resistor form R1R2/(R1+R2)), `It=I1+I2` (Kirchhoff's first law: currents in parallel branches), `Vt=V1+V2` (Kirchhoff's second law: voltages round a series circuit), `V1/V2=R1/R2` (voltage divider)

## Challenging — in National 5 Engineering Science
Most candidates manage: naming components and symbols, stating an engineer's role, calculating a velocity ratio or a
simple gear train's output, completing a truth table or logic diagram from a given circuit, completing a flowchart
from a clear outline, identifying a material from a table and justifying it, an environmental or social impact of a
named product, conditions of equilibrium applied to a beam of a form the course practises, a straightforward Ohm's law
or efficiency calculation.

Only some or a few manage, year after year (2023–2026 reports):
- describing the operation of a pneumatic circuit in the course's terms: the valve named, its actuation, what the air
  does; a simple list of steps does not gain the marks; the AND control given by two valves piped in series;
- describing a circuit's operation in full: the thermistor's or LDR's resistance, then the voltage across it, then the
  transistor, the relay and the output; the effect of a change on a voltage or a current, given with its reason;
- a Boolean expression completed for a truth table;
- naming a component from its purpose in a circuit: a resistor protecting a transistor, a transistor switching a lamp;
- the type of a loop ("fixed loop", against "open loop" or "closed loop");
- closed-loop control described for the system in the question; what a system boundary is for;
- an emerging technology, in the question's sense (new, not yet commercial), against one already in use;
- a compound gear's suitability explained in the context of the space it has to fit;
- the role of one branch of engineering against another: civil against structural, electrical against electronic;
- rounding to the data's significant figures where the answer is very small (strain);
- a unit followed through: Nm⁻² or Pa against Nmm⁻², with the area converted to match; a piston's area found first.
