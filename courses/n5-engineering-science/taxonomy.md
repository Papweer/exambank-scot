# National 5 Engineering Science: classification vocabulary

The course's own vocabulary for the classification: its topics, its relationships, and what routine and challenging
look like in it. The fields themselves are defined for every course in `shared/classification/fields.md`, and the
kinds of task are the technologies' (`shared/classification/kinds/technologies.md`); `docs/courses/classification.md`
says how a course is classified. Use the codes exactly.

## Topics
The units are the course specification's areas: the systems approach, energy and efficiency, engineering roles and
impacts, analogue and digital electronic control, drive systems, pneumatics, structures and forces, and materials. A
part's topic is the content its marks test. A question set in a context (a lifeboat, an air fryer, a climbing wall)
takes the topic of the engineering its marks test, not of its context; a question ranges over several units, so each
part is judged by itself. The course's papers run from 2014: 90 marks to 2017, 110 from 2018, the same content.

### SYS — The systems approach
- `SYS.diagrams` — System and sub-system diagrams (the universal system diagram, input, process and output, a system boundary, how sub-systems interact, a sub-system's function)
- `SYS.control` — Open-loop and closed-loop control (what each is, feedback loops, how a sensor's feedback controls an output, why a system uses it)

### ENERGY — Energy and efficiency
- `ENERGY.forms` — Forms of energy and their calculations (conservation of energy, kinetic, potential, electrical and heat energy, work done, power)
- `ENERGY.efficiency` — Efficiency and energy audits (energy transfers, losses and transformations in a system, overall efficiency, an energy audit)

### ROLE — Engineering roles and impacts
- `ROLE.disciplines` — Engineering roles and disciplines (what environmental, civil, structural, mechanical, chemical, electrical and electronic engineers do; how branches of engineering work together on a challenge)
- `ROLE.impacts` — Impacts of engineering (social, economic and environmental impacts; tackling climate change; emerging technologies)

### ANALOGUE — Analogue electronic control systems
- `ANALOGUE.components` — Components and their functions (battery, switch, resistor, variable resistor, LDR, thermistor, LED, buzzer, diode, motor, lamp, ammeter, voltmeter: symbols and purpose in a circuit; a circuit described as input, process and output)
- `ANALOGUE.circuits` — Ohm's law and resistors (voltage, current and resistance, resistors in series and parallel, current and voltage in series and parallel circuits, electrical power)
- `ANALOGUE.divider` — Voltage dividers (fixed and variable, designing one for a control circuit, using LDR and NTC thermistor characteristics)
- `ANALOGUE.transistor` — Transistors and relays (the transistor as a switch, relays, a protection diode, operating a control circuit of a voltage divider, transistor, relay and output transducer)

### DIGITAL — Digital electronic control systems
- `DIGITAL.logic` — Logic (AND, OR and NOT gates and combinations with up to three inputs, truth tables, logic diagrams, Boolean expressions)
- `DIGITAL.microcontrollers` — Microcontrollers (examples of their use, advantages and disadvantages against a hard-wired equivalent)
- `DIGITAL.programs` — Flowcharts and programs (flowchart symbols, flowcharts and control programs with time delays and continuous and fixed loops, reading what a program does)

### DRIVE — Drive systems
- `DRIVE.motion` — Motion (rotary, linear, reciprocating and oscillating; mechanisms that change one to another)
- `DRIVE.gears` — Gear trains (simple and compound gear trains, idler gears, direction of rotation, velocity ratio, torque, British Standards symbols for them)
- `DRIVE.friction` — Friction and wear in drive systems (its effects, reducing it)

### PNEU — Pneumatics
- `PNEU.components` — Pneumatic components and symbols (restrictor, uni-directional restrictor, reservoir, 5/2 valve, diaphragm and solenoid actuators, single-acting and double-acting cylinders)
- `PNEU.circuits` — Pneumatic circuits (how a circuit operates, time delays, AND and OR control, controlling speed and force)
- `PNEU.force` — Force, pressure and area (in single-acting and double-acting cylinders, a piston's area)

### STRUCT — Structures and forces
- `STRUCT.forces` — Forces in structures (the effects of a force, tensile and compressive; concurrent forces and equilibrium, triangle of forces, free-body diagrams)
- `STRUCT.moments` — Moments (moment of a force, the principle of moments, a balance beam, a simply supported beam, reaction forces)

### MAT — Materials
- `MAT.selection` — Selecting materials (an appropriate material for an application, with justification, from a table of properties)
- `MAT.stress` — Stress and strain (direct stress, force and area; strain)

### OFF — Old course topics
- `OFF.other` — Anything the current course no longer has (a topic of the 2014–2017 papers that is not above)

## Relationships (`formulas`) — which relationships a question needs
Codes are the relationships of the National 4/5 Engineering Science Data Booklet (plus a few for methods). Tag every
relationship the candidate must *use* (not ones merely mentioned). Use the code strings exactly.

Energy and power: `Ep=mgh`, `Ek=½mv²`, `Eh=cmΔT`, `Ee=VIt`, `Ew=Fd`, `P=E/t`, `P=VI` (incl. P = V²/R, P = I²R), `P=Fv`, `P=2πnT`, `η=out/in` (efficiency, of energy or of power)
Mechanisms: `VR=in/out` (velocity ratio, speed of input over speed of output, or teeth driven over teeth driving), `speed×size` (input speed × input size = output speed × output size), `T=Fr`, `C=πd`, `M=Fx`, `moments` (Σ clockwise moments = Σ anti-clockwise moments), `equilibrium` (ΣFh = 0, ΣFv = 0, ΣM = 0)
Pneumatic systems: `P=F/A` (pressure, force and area), `A=πr²` (incl. A = πd²/4)
Structures: `σ=F/A`, `ε=Δl/l`
Electrical and electronic: `V=IR`, `Rs=R1+R2`, `1/Rp=1/R1+1/R2` (incl. the two-resistor form R1R2/(R1+R2)), `It=I1+I2` (Kirchhoff's first law: currents in parallel branches), `Vt=V1+V2` (Kirchhoff's second law: voltages round a series circuit), `V1/V2=R1/R2` (voltage divider)
Methods: `given-relationship` (a relationship supplied in the question), `prefixes` (a value turned from one decimal prefix to another as the part's marks require)
Use `[]` for parts answered without a relationship.

## Routine or non-routine — in National 5 Engineering Science
The course's papers spell most tasks out, so non-routine parts are few: about a tenth of a paper's marks. The schemes
and reports speak of questions at grade C and grade A; a grade A question here is one that leaves the candidate to find
the way, not one that is merely long.

Routine (`true`): the standard method, applied as the course practises it.
- Recall: state or name a component, a symbol, a type of motion or energy, a type of gear train, a loop, a logic gate, a
  flowchart symbol, an engineer's role.
- A calculation whose relationships and steps follow from what the question gives and asks, in a situation the papers
  use again and again: the data booklet's relationships applied directly; efficiency, work done, power, energy; series
  and parallel resistors; a voltage divider; velocity ratio and output speed of a gear train; the principle of moments
  for a simply supported beam; pressure, force and area; stress and strain. A calculation the question breaks into
  steps is routine however long it is. The steps it always takes are part of it: units and prefixes converted, a
  value read from the question's table or graph, the area of a piston found before the pressure.
- Reading a value from a given graph or table; a truth table or a logic diagram completed from a given circuit or
  expression; a Boolean expression written from a truth table of a form the course practises; a flowchart or program
  completed where its structure is given.
- Description the course teaches as an answer: how the standard pneumatic circuit or transistor switching circuit
  operates, how closed-loop control works, why a protection diode is fitted, the advantages of a microcontroller, how
  to reduce friction, a material chosen from a table and justified from it, an impact of a given product.

Non-routine (`false`): the part asks for more than the standard method applied as practised.
- A step or an insight particular to this question that it does not lead the candidate to: working out which quantity
  is needed first in a chain the question does not break down; a design decision (a resistor's value to meet a
  specification, a program or flowchart written from a specification with no structure given).
- An explanation or a description that has to be built for this new system: why a design choice suits this context,
  the combined operation of an unfamiliar circuit of several sub-systems, the effect of a change traced through a
  system.
- A task set in a form the papers rarely use.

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
