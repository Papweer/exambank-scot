# Advanced Higher Engineering Science: classification vocabulary

The course's own vocabulary for the classification: its topics, its relationships, and what routine and challenging
look like in it. The fields themselves are defined for every course in `shared/classification/fields.md`, and the
kinds of task are the technologies' (`shared/classification/kinds/technologies.md`); `docs/courses/classification.md`
says how a course is classified. Use the codes exactly.

## Topics
The units are the course specification's themes and areas: the systems approach and energy, engineering project
management, analogue and digital electronics and control, generation and transmission, drive systems, structures and
forces, and materials. A part's topic is the content its marks test. A question set in a context takes the topic of the
engineering its marks test; a question ranges over several units, so each part is judged by itself. The course's papers
run from 2016: 60 marks to 2019, 75 from 2021, the same content. Worksheets are printed in the answer booklet.

### SYS — The systems approach and energy
- `SYS.systems` — Systems analysis (system, sub-system and control diagrams of complex engineering systems, time- and event-based systems)
- `SYS.energy` — Energy and efficiency (energy audits and their cost implications, applied calculations of efficiency, work done and power in complex situations)

### PROJ — Engineering project management
- `PROJ.time` — Time management (activity networks, critical path analysis, Gantt charts, float, latest finish times)
- `PROJ.cost` — Cost management (capital, direct, indirect and on costs, classifying costs)
- `PROJ.lifecycle` — Project life cycle and resources (planning a project's stages, research and development, resource management)
- `PROJ.impacts` — Impacts of engineering (social, economic, environmental and ethical impacts, sustainability, real-world projects)

### ANALOGUE — Analogue electronics
- `ANALOGUE.nodal` — Kirchhoff's laws and nodal analysis (circuits with two unknowns)
- `ANALOGUE.biasing` — Transistor biasing (class A amplifiers with BJTs and MOSFETs, DC load line, Q-point, voltage-divider biasing)
- `ANALOGUE.opamps` — Operational amplifiers (inverting, non-inverting, difference and summing amplifiers, integrating amplifiers, voltage followers)
- `ANALOGUE.schmitt` — Schmitt triggers (and producing square waves with them)
- `ANALOGUE.oscillators` — Oscillators (555 and Wien bridge oscillators, frequency, mark and space, shaped waveforms and clock signals)

### DIGITAL — Digital electronics and control
- `DIGITAL.interfacing` — Interfacing microcontrollers (digital and analogue inputs and outputs, a conditioning circuit to suit an ADC input, drive circuits and relay interfaces)
- `DIGITAL.conversion` — A–D and D–A conversion (designs, speed, linearity and resolution; binary output for an analogue input; analogue output for a binary input, based on a summing amplifier)
- `DIGITAL.programs` — Programming control (high-level programs with multiple inputs and outputs, proportional control, input, output, branching, fixed, continuous and nested loops, time delays, logic and arithmetic, subroutines)
- `DIGITAL.logic` — Logic (truth tables and combinational logic)

### POWER — Generation and transmission
- `POWER.generation` — Electrical power generation (principles and examples, base load and peak load, generation technologies)
- `POWER.transmission` — Electrical power transmission (transformers, busbars and circuit breakers, advantages of AC, the national grid, why high voltage reduces losses)
- `POWER.conversion` — AC–DC and DC–AC conversion (rectifiers, inverters, the sub-systems needed)

### DRIVE — Drive systems
- `DRIVE.forces` — Forces and torque (Forces and torque in drive systems (spur gears, belts and pulleys, power transmitted, duty of a drive))

### STRUCT — Structures and forces
- `STRUCT.equilibrium` — Equations of equilibrium (free-body diagrams of a beam under gear or pulley forces, simply supported and cantilever beams, forces in three dimensions resolved into two orthogonal planes, bearing reactions)
- `STRUCT.diagrams` — Shear force and bending moment (Shear force and bending moment diagrams)

### MAT — Materials
- `MAT.second_moment` — Second moment of area (common sections, standard sections from the booklet's tables, hollow sections)
- `MAT.bending` — Bending equation (The general bending equation (bending stress, selecting a section))
- `MAT.deflection` — Deflection of beams (maximum deflection of cantilever, simply supported and built-in beams under a point load or a uniformly distributed load)

### OFF — Old course topics
- `OFF.other` — Anything the current course no longer has (a topic of the 2016–2019 papers that is not above)

## Relationships (`formulas`) — which relationships a question needs
Codes are the relationships of the Advanced Higher Engineering Science Data Booklet (plus a few for methods). Tag every
relationship the candidate must *use* (not ones merely mentioned). Use the code strings exactly.

Energy and power: `Ep=mgh`, `Ek=½mv²`, `Eh=cmΔT`, `Ee=VIt`, `Ew=Fd`, `P=E/t`, `P=VI` (incl. P = V²/R, P = I²R), `P=Fv`, `P=2πnT`, `η=out/in` (efficiency, of energy or of power)
Mechanisms: `VR=in/out` (velocity ratio), `speed×size` (input speed × input size = output speed × output size), `T=Fr`, `C=πd`, `M=Fx`, `moments` (Σ clockwise moments = Σ anti-clockwise moments), `equilibrium` (ΣFh = 0, ΣFv = 0, ΣM = 0)
Pneumatic systems: `P=F/A` (pressure, force and area), `A=πr²` (incl. A = πd²/4)
Structures: `σ=F/A`, `ε=Δl/l`, `E=σ/ε`, `FoS` (factor of safety), `M/I=σ/y=E/R` (the general bending equation), `FS=dM/dx` (shear force)
Bending of beams: `deflection` (a maximum deflection or bending moment from the booklet's table of beams), `Ixx=BD³/12` (a rectangular section's second moment, incl. a hollow section as a difference of two), `I=πD⁴/64`, `section-table` (a section's properties from the booklet's tables)
Electrical and electronic: `V=IR`, `Rs=R1+R2`, `1/Rp=1/R1+1/R2` (incl. the two-resistor form), `ΣI=0` (Kirchhoff's first law), `ΣE=ΣIR` (Kirchhoff's second law), `V1/V2=R1/R2` (voltage divider)
Transistors: `hFE=Ic/Ib`, `gm=ΔId/ΔVgs`
Operational amplifiers: `Av=Vo/Vi` (gain), `inverting` (Vo/Vi = −Rf/Ri), `non-inverting` (Vo/Vi = 1 + Rf/Ri), `comparator` (Vo saturates by Vi against Vref), `difference` (Vo = (V2 − V1) Rf/Ri), `summing` (Vo = −Rf(V1/R1 + V2/R2 + …)), `follower` (Vo = Vi), `integrator` (ΔVout = −(1/RC) ∫ Vin dt)
Oscillators: `f=1/2πRC` (Wien bridge), `555-mark` (T1 = 0·7(R1 + R2)C), `555-space` (T2 = 0·7 R2 C), `555-f` (f = 1·44/((R1 + 2R2)C))
Transformers: `V2/V1=N2/N1` (the ideal transformer's voltages, currents and turns)
Methods: `given-relationship` (a relationship supplied in the question), `trigonometry` (resolving forces, or finding an angle or a direction), `simultaneous` (simultaneous equations), `quadratic` (a quadratic equation solved), `calculus` (integration or differentiation), `binary` (a binary value turned to a quantity, or back)
Use `[]` for parts answered without a relationship.

## Routine or non-routine — in Advanced Higher Engineering Science
Non-routine parts come to about a sixth of a paper's marks. The paper is built from set tasks that come back every
year; Section 2's structured questions integrate them. Judge whether the candidate meets the task as one of the
course's set tasks, not whether the question spells out its steps: a set task stays routine however long it is, and
whether the question breaks it down or leaves the route to them. The words
"unfamiliar", "not broken down" and "no steps given" are no reason for non-routine here: every question has a new
context, and Advanced Higher candidates are expected to find the route through a set task.

Routine (`true`): the course's set tasks, in any context.
- Project management: an activity network or Gantt chart from a precedence table, the critical path, float, classifying
  costs, a project's stages.
- Calculations, however many steps they take: efficiency and energy audits with their costs; a beam's reactions, shear
  force and bending moment diagrams; forces in two orthogonal planes, a bearing's reaction; second moment of area,
  hollow sections and sections from the booklet's tables; bending stress, a section selected for it; deflection from
  the booklet's table; forces, torque and power in a drive; nodal analysis of a circuit; a transistor's biasing, its
  load line and Q-point; op-amp gains; a 555's or Wien bridge's frequency, mark and space; A–D and D–A conversion.
- Circuits and programs: how a stage operates; a program or a flowchart completed, written or corrected from a
  specification; interfacing a device to a microcontroller by a standard stage.
- Recall and description the course teaches as an answer: base and peak load, a transformer's function, a busbar and a
  circuit breaker, why transmission uses high voltage, a rectifier and the stages of a power supply.

Non-routine (`false`): what the course does not drill, a step of the candidate's own that no set task contains.
- A design of their own beyond a standard stage: a chain of stages chosen to meet a specification (an integrator with
  the inverter it needs), a conditioning circuit worked out for a sensor.
- An insight particular to this question: a formula new to the candidate manipulated to a design value, a condition it
  depends on and never states.
- An analysis that has to be built for this system: the effect of a change through a whole system, a critical comment
  on a design.

## Challenging — in Advanced Higher Engineering Science
Most candidates manage: critical path analysis and Gantt charts (the network, the critical path, most of the
timescales), direct and on costs by example, overall efficiency, shear force diagrams, three-dimensional forces on a
driveshaft in their given planes, a transformer's function, a 555's frequency with correct magnitudes.

Only some or a few manage, year after year (2024–2025 reports); many omit digital electronics and drive questions:
- float on a Gantt chart; both project cost classifications defined; a list of project activities given with why each
  is needed;
- a busbar's and a circuit breaker's function, precisely; peak and base load in precise terms;
- the number of input combinations of a converter; a converter's resolution, including the least significant bit;
- logic and truth tables from lower levels, applied here;
- a Wien bridge's gain and how its resistors set it; an attenuating waveform read for what is wrong;
- an integrator stage with what else the specification needs (a unity-gain inverting amplifier);
- nodal analysis carried past the equations: the algebra, a transistor's biasing;
- power transmitted by a drive from a pulley's speed and torque; a pulse's duty cycle;
- the sub-systems of a power supply (rectifier, step-down transformer) and what each does;
- magnitudes: a deflection's order of magnitude in manipulating an unfamiliar formula; the units of a second moment.
