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
- `ENERGY.forms` — Forms of energy (Forms of energy and their calculations (conservation of energy, kinetic, potential, electrical and heat energy, work done, power))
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
- `DRIVE.friction` — Friction and wear (Friction and wear in drive systems (its effects, reducing it))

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
Non-routine parts are few but every paper has some: about a tenth of a paper's marks, as in the sciences of the bank
(National 5 Physics 10%), usually in the later parts of its long questions. The paper is built from a few set tasks that
come back every year. Judge whether the candidate meets the task as one of the course's set tasks, not whether the
question spells out its steps: a set task stays routine however long it is, and whether the question breaks it down or
leaves the route to them. The words "unfamiliar", "not broken down" and "no steps given" are no reason for non-routine
here: every question has a new context. What a grade A candidate shows here is below.

Routine (`true`): the course's set tasks, in any context.
- Recall: a component, a symbol, a type of motion or energy, a type of gear train or loop, a logic gate, a flowchart
  symbol, an engineer's role, an impact of a given product, a material's property.
- Calculations, however many steps they take: the data booklet's relationships; energy, work done and power; efficiency
  and energy audits; series and parallel resistors; Ohm's law; a voltage divider; a gear train's velocity ratio and
  output speed; moments and a simply supported beam's reactions; a triangle of forces; pressure, force and a piston's
  area; stress and strain.
- Logic: a truth table, a logic diagram or a Boolean expression, from a circuit, a table or a worded specification.
- Programs: a flowchart or a control program completed or written from a worded specification, with its loops, time
  delays and decisions; what a given program does.
- Pneumatics: how a circuit operates, stage by stage, its AND or OR control and time delays.
- Circuits: how a voltage divider, transistor and relay circuit operates, its stages in turn; why a component is there.
- Systems: a system diagram completed; closed-loop control described for the system in the question.
- Reading a value from a graph or a table; a material chosen from a table and justified from it.

Non-routine (`false`): what marks out a grade A candidate, more than a set task carried out as practised.
- Reasoning for this system rather than a learnt account: the effect of a change on a voltage, a current or a speed,
  with its reason; why a choice suits this context (a compound gear fitting the space it has); what a component must be,
  from what it has to do, where the question does not name it.
- A set method turned round or two joined where the question does not lead there: an input found from an output, one
  relationship's result the start of another, a quantity found by working back.
- A Boolean expression or a logic design from a specification that takes more than one gate's reading.
- A design of their own: a component's value worked out to meet a specification, a modification so that a system does
  something new.
- An insight particular to this question: a condition it depends on and never states.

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
