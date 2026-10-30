# Higher Engineering Science: classification vocabulary

The course's own vocabulary for the classification: its topics, its relationships, and what routine and challenging
look like in it. The fields themselves are defined for every course in `shared/classification/fields.md`, and the
kinds of task are the technologies' (`shared/classification/kinds/technologies.md`); `docs/courses/classification.md`
says how a course is classified. Use the codes exactly.

## Topics
The units are the course specification's areas: the systems approach, energy and efficiency, engineering roles and
impacts, analogue and digital electronic control, drive systems, pneumatics, structures and forces, and materials. A
part's topic is the content its marks test. A question set in a context takes the topic of the engineering its marks
test; a question ranges over several units, so each part is judged by itself. The course's papers run from 2015: 90
marks to 2018, 110 from 2019, the same content. A program may be printed twice, in PBASIC and in Arduino, the candidate
answering in either.

### SYS — The systems approach
- `SYS.diagrams` — System, sub-system and control diagrams (complex systems, the sub-systems of a control system and their functions)
- `SYS.control` — Feedback and control (negative feedback, closed-loop, two-state and proportional control, error detection in a closed-loop system)

### ENERGY — Energy and efficiency
- `ENERGY.forms` — Forms of energy and their calculations (work done, kinetic, potential, electrical and heat energy, power)
- `ENERGY.efficiency` — Efficiency and energy audits (inputs, outputs and losses, overall efficiency of a system of stages)

### ROLE — Engineering roles and impacts
- `ROLE.disciplines` — Engineering roles and skills (the professional engineer within a project, communication and team working, the specialist skills and knowledge of each discipline)
- `ROLE.impacts` — Impacts of engineering (social, economic and environmental impacts, sustainability of engineering solutions, emerging technologies and their impact)

### ANALOGUE — Analogue electronic control systems
- `ANALOGUE.circuits` — Circuits (Ohm's law, resistors, Kirchhoff's laws, electrical power)
- `ANALOGUE.divider` — Voltage dividers and sensors (variable resistors, light and temperature sensors, strain gauges in voltage dividers, transducer characteristics, designing a divider to a specification)
- `ANALOGUE.bjt` — Bipolar junction transistors (function and purpose, a BJT as a current amplifier, current gain)
- `ANALOGUE.mosfet` — MOSFETs (function and purpose, a voltage-operated switch, threshold voltage, transconductance, comparing a MOSFET and a BJT)
- `ANALOGUE.opamps` — Operational amplifiers (inverting, non-inverting, comparator, difference and summing amplifiers, voltage followers, gain, saturation and clipping)

### DIGITAL — Digital electronic control systems
- `DIGITAL.logic` — Logic (AND, OR, NOT, NAND, NOR and EOR functions and combinations with up to four inputs, NAND equivalents, truth tables, logic diagrams and Boolean expressions from a specification)
- `DIGITAL.programs` — Programmable control (flowcharts and high-level programs: inputs and outputs, loops, time delays, decisions by logic and arithmetic, analogue inputs)
- `DIGITAL.pwm` — Pulse-width modulation (controlling a motor, duty cycle)

### DRIVE — Drive systems
- `DRIVE.systems` — Selecting and calculating drive systems (simple and compound gear trains, belt and chain drives, rack and pinion, worm and wheel, worm and nut, their diagrams)
- `DRIVE.components` — Couplings, bearings, brakes and clutches (purpose of rigid and flexible couplings, radial and thrust bearings, friction in brakes and clutches)
- `DRIVE.torque` — Torque and power (torque, power in a drive system)

### PNEU — Pneumatics
- `PNEU.circuits` — Sequential control circuits (up to three cylinders, how a circuit operates, its faults)
- `PNEU.electro` — Electro-pneumatic control (solenoid valves and their control)
- `PNEU.force` — Force, pressure and area

### STRUCT — Structures and forces
- `STRUCT.equilibrium` — Equilibrium of forces (concurrent and non-concurrent forces in two dimensions, resolving, triangle or polygon of forces, resultant and equilibrant)
- `STRUCT.beams` — Reaction forces (simply supported beams or structures, loads not exclusively horizontal or vertical, hinge and roller supports, uniformly distributed loads)
- `STRUCT.frames` — Frames (nodal analysis: the size and nature of the forces in a frame's members, simultaneous equations)

### MAT — Materials
- `MAT.properties` — Properties of materials (brittleness, elasticity, ductility, plasticity, strength, malleability, stress–strain and load–extension graphs, selecting a material from the booklet's table)
- `MAT.stress` — Stress, strain and Young's modulus (direct stress, strain, Young's modulus, strain gauges used to measure them)
- `MAT.safety` — Factor of safety and strain energy (factor of safety, its choice, elastic strain energy)

### OFF — Old course topics
- `OFF.other` — Anything the current course no longer has (a topic of the 2015–2018 papers that is not above)

## Relationships (`formulas`) — which relationships a question needs
Codes are the relationships of the Higher Engineering Science Data Booklet (plus a few for methods). Tag every
relationship the candidate must *use* (not ones merely mentioned). Use the code strings exactly.

Energy and power: `Ep=mgh`, `Ek=½mv²`, `Eh=cmΔT`, `Ee=VIt`, `Ew=Fd`, `P=E/t`, `P=VI` (incl. P = V²/R, P = I²R), `P=Fv`, `P=2πnT`, `η=out/in` (efficiency, of energy or of power)
Mechanisms: `VR=in/out` (velocity ratio, speed of input over speed of output, or teeth driven over teeth driving), `speed×size` (input speed × input size = output speed × output size), `T=Fr`, `C=πd`, `M=Fx`, `moments` (Σ clockwise moments = Σ anti-clockwise moments), `equilibrium` (ΣFh = 0, ΣFv = 0, ΣM = 0)
Pneumatic systems: `P=F/A` (pressure, force and area), `A=πr²` (incl. A = πd²/4)
Structures: `σ=F/A`, `ε=Δl/l`, `Es=½Fx`, `E=σ/ε`, `FoS` (factor of safety)
Electrical and electronic: `V=IR`, `Rs=R1+R2`, `1/Rp=1/R1+1/R2` (incl. the two-resistor form), `ΣI=0` (Kirchhoff's first law), `ΣE=ΣIR` (Kirchhoff's second law), `V1/V2=R1/R2` (voltage divider)
Transistors: `hFE=Ic/Ib`, `gm=ΔId/ΔVgs`
Operational amplifiers: `Av=Vo/Vi` (gain), `inverting` (Vo/Vi = −Rf/Ri), `non-inverting` (Vo/Vi = 1 + Rf/Ri), `comparator` (Vo saturates by Vi against Vref), `difference` (Vo = (V2 − V1) Rf/Ri), `summing` (Vo = −Rf(V1/R1 + V2/R2 + …)), `follower` (Vo = Vi)
Methods: `given-relationship` (a relationship supplied in the question), `trigonometry` (resolving forces, or finding an angle or a direction), `simultaneous` (simultaneous equations), `graph-gradient` (a value from a graph's gradient), `duty-cycle` (a mark-space ratio or a duty cycle)
Use `[]` for parts answered without a relationship.

## Routine or non-routine — in Higher Engineering Science
Non-routine parts come to about a fifth of a paper's marks. The papers are set for a range of grades; the reports speak
of what is "appropriate Higher-level": a grade A task leaves the candidate to find the way, whereas a long calculation
that is broken down for them stays routine.

Routine (`true`): the standard method, applied as the course practises it.
- Recall and short description: the purpose of a coupling, a bearing or a transistor, a property of a material, what a
  logic function does, a discipline's role.
- A calculation whose relationships and steps follow from what the question gives and asks, in a situation the papers
  use again and again: efficiency and energy audits; a gear train, a belt or a worm drive; torque and power; a voltage
  divider; transistor gain; an op-amp's gain or output of a named configuration; reaction forces in a simply supported
  beam; stress, strain, Young's modulus, factor of safety. A calculation the question breaks into steps is routine
  however long it is. The steps it always takes are part of it: units and prefixes, a value read from the data booklet,
  an area found first.
- Reading a value from a given graph; a truth table, a logic diagram or a Boolean expression from a specification of a
  form the course practises; a NAND equivalent; a program or a flowchart completed where its structure is given.
- Description the course teaches as an answer: how a closed-loop system works, how a standard transistor or op-amp
  circuit operates, an impact of a named technology.

Non-routine (`false`): the part asks for more than the standard method applied as practised.
- A chain of calculation the question does not break down: which quantities are needed and in what order, a value
  found from a specification (a resistor for a given switching point, a MOSFET's current from a voltage across its
  load).
- Nodal analysis or a resolved force whose equations and direction the candidate has to set up; simultaneous equations
  not given.
- An explanation of how an unfamiliar circuit works, its stages taken together; a fault found and corrected in a given
  pneumatic or electronic circuit or program; a modification designed to meet a new requirement.
- A program written or corrected from a specification, its structure not given.

## Challenging — in Higher Engineering Science
Most candidates manage: gear ratios and output speeds, efficiency of a system, energy audits, a straightforward
stress or strain, a truth table from a specification, a logic diagram of a given form, the social or environmental
impact of a named system, a transistor's gain.

Only some or a few manage, year after year (2023–2025 reports); many leave such parts blank:
- describing the operation of a pneumatic circuit in the course's terms, and describing its faults with their
  corrections; a valve's function;
- how a MOSFET operates in a given circuit: the voltage across the load, then the drain–source current; threshold
  voltage; its advantage over a bipolar transistor;
- rearranging V1/V2 = R1/R2 to find a resistor; the range of values for a switching condition;
- describing a circuit's stages together; what changes when an input rises; an adaptation to change a switching point;
- op-amps: gain from a graph's peaks and troughs, saturation and clipping named as the cause;
- the direction of a reaction, using trigonometry, and the magnitude and direction of a reaction taken together;
- nodal analysis: writing a node's equations for the vertical and horizontal forces; simultaneous equations carried
  through to a member's force;
- what a program's switching of a pin does; a Boolean equation completed;
- a discipline's skills, specifically: a mechanical, structural or environmental engineer's on a named project;
- factor of safety explained; the properties of a material read from a stress–strain graph;
- intermediate values rounded in a chain of calculation so that the final answer is wrong;
- an area, a wall thickness or a section found by working backwards from a stress.
