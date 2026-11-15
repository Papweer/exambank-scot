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
- `SYS.diagrams` — System diagrams (System, sub-system and control diagrams (complex systems, the sub-systems of a control system and their functions))
- `SYS.control` — Feedback and control (negative feedback, closed-loop, two-state and proportional control, error detection in a closed-loop system)

### ENERGY — Energy and efficiency
- `ENERGY.forms` — Forms of energy (Forms of energy and their calculations (work done, kinetic, potential, electrical and heat energy, power))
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
- `DRIVE.systems` — Drive systems (Selecting and calculating drive systems (simple and compound gear trains, belt and chain drives, rack and pinion, worm and wheel, worm and nut, their diagrams))
- `DRIVE.components` — Drive components (Couplings, bearings, brakes and clutches (purpose of rigid and flexible couplings, radial and thrust bearings, friction in brakes and clutches))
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
Non-routine parts are few but every paper has some: about a tenth of a paper's marks, as in the sciences of the bank
(Higher Physics 12%), usually the last parts of its long questions. The paper is built from a few set tasks that come back every year, and candidates are drilled in them. Judge
whether the candidate meets the task as one of the course's set tasks, not whether the question spells out its steps: a
set task stays routine however long it is, and whether the question breaks it down or leaves the route to them. The words "unfamiliar", "not broken down" and "no steps given" are no reason
for non-routine here: every question has a new context, and Higher candidates are expected to find the route through a
set task.

Routine (`true`): the course's set tasks, in any context.
- Recall and short description: the purpose of a coupling, a bearing or a transistor, a property of a material, what a
  logic function does, a discipline's role and skills, an impact of a technology, a comment on a factor of safety.
- Calculations, however many steps they take: energy audits and the efficiency of a chain of stages; gear trains, belt,
  chain and worm drives, rack and pinion; torque and power; series and parallel resistors and Kirchhoff's laws; a
  voltage divider, a sensor's value read from a graph and the divider rearranged for a resistor; a transistor's gain and
  its base current, a MOSFET's current from the voltage across its load, resistance in a path with it; an op-amp's gain
  or output, a named or recognisable configuration, a summing amplifier with a resistor to find; a beam's reactions,
  with its loads resolved, a uniformly distributed load, or trigonometry for a length; a resultant, or a reaction's
  magnitude and direction; a frame by nodal analysis, the equations set up at its nodes and solved simultaneously;
  stress, strain, Young's modulus and factor of safety, and working back from one of them to an area, a diameter or a
  wall thickness.
- Logic: a truth table, a logic diagram, a Boolean expression, from a circuit, a table or a worded specification; a NAND
  equivalent.
- Programs: a flowchart or a program completed or written from a worded specification, with its loops, decisions and
  counters; faults in a given program found and corrected; pulse-width modulation.
- Pneumatics: how a circuit operates, stage by stage, whatever its valves; its faults found and corrected.
- Circuits: how a circuit operates, its stages taken in turn, a voltage rising through it, including a comparator pair
  with a divider chain.
- Reading a value from a graph or a table; a graph sketched of a form the course teaches.

Non-routine (`false`): what the course does not drill, a step of the candidate's own that no set task contains.
- A modification or a design of their own: components chosen and placed to meet a new requirement, a circuit changed so
  that it switches otherwise.
- An insight particular to this question: a condition the question depends on and never states (a bridge's balance, a
  preload to take off a working stress, a saturation limit carried into the next stage), a set of signals to work out
  before any calculation can start, a chain run backwards through stages not treated as one.
- Reasoning about how a system's behaviour changes, not a learnt account: the effect of a gain on a closed-loop response
  read from a graph.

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
