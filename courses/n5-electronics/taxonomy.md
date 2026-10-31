# National 5 Electronics: classification vocabulary

The course's own vocabulary for the classification: its topics, its relationships, and what routine and challenging
look like in it. The fields themselves are defined for every course in `shared/classification/fields.md`, and the
kinds of task are the technologies' (`shared/classification/kinds/technologies.md`); `docs/courses/classification.md`
says how a course is classified. Use the codes exactly.

## Topics
The units are the course specification's: content and concepts, circuit simulation and design, and circuit
construction. A part's topic is the content its marks test. The course was the SQA's Practical Electronics, Electronics
from 2026-27; it had no paper in 2022 and 2023. Its one 60-mark paper is answered in the paper with the data sheet
(its relationships, the resistor colour codes and integrated circuits' pin-outs).

### CONCEPT — Content and concepts
- `CONCEPT.circuits` — Resistor networks (voltage, current, resistance and power by V = IR and the power relationships, resistors in series and parallel, up to three resistors, SI units and prefixes)
- `CONCEPT.divider` — Voltage dividers (voltage or resistance in a divider, a comparator's switch-over voltage, an LDR or thermistor in a divider)
- `CONCEPT.signals` — Signals (an oscilloscope trace: peak voltage, period and frequency from Y-gain and time base; analogue or digital; the effect of a capacitance on a waveform's timing)
- `CONCEPT.electromagnetic` — Electromagnetism (the magnetic field of a current and a coil, electromechanical devices, a relay's reverse-biased diode and back EMF)

### DESIGN — Circuit simulation and design
- `DESIGN.simulation` — Simulation (its benefits before construction, faults found in a simulated circuit or layout diagram, a pre-power-up checklist)
- `DESIGN.logic` — Logic (two-input gates identified from symbols and truth tables, truth tables completed, the logic levels of a combinational circuit)
- `DESIGN.operation` — How circuits operate (transistor analogue switching, bi-stable switching, half adder, 741 comparator; the input, process and output stages of a circuit)
- `DESIGN.block` — Block diagrams and designs (a circuit designed by a block diagram to solve a problem; IC pin-out diagrams and circuit layout diagrams completed; circuit diagrams from layouts)
- `DESIGN.cost` — Costing (the cost of a circuit from component codes and costs)

### BUILD — Circuit construction
- `BUILD.resistors` — Resistor values (BS1852 and R notation, colour code and tolerance, maximum and minimum resistance)
- `BUILD.symbols` — Components and symbols (symbols and functions of power supplies, resistors, diodes, capacitors, transistors, input and output devices, fuses, gates, ICs; ANSI and IEC symbols)
- `BUILD.diagrams` — Circuit diagrams (missing key components identified, circuit diagrams completed from a specification)
- `BUILD.testing` — Testing (multimeter scales and ranges, logic probes, continuity testers)
- `BUILD.practice` — Construction practice (soldering safety, prototype board, stripboard and PCB, cable types, colour coding and numbering of bundled wiring)

### OFF — Old course topics
- `OFF.other` — Anything the current course no longer has (a topic of the 2019 paper that is not above)

## Relationships (`formulas`) — which relationships a question needs
Codes are the relationships of the National 5 Electronics data sheet (plus a few for methods). Tag every relationship
the candidate must *use* (not ones merely mentioned). Use the code strings exactly.

Electricity: `V=IR`, `Rs=R1+R2`, `1/Rp=1/R1+1/R2`, `P=IV`, `P=I²R`, `P=V²/R`
Voltage dividers: `V1/V2=R1/R2`, `V2=R2Vs/(R1+R2)`
Signals: `f=1/T`
Methods: `colour-code` (a resistance or a tolerance from the data sheet's colour codes), `tolerance` (a resistor's maximum or minimum from its tolerance), `trace` (a peak voltage or a period read from a trace by its settings), `prefixes` (a value turned from one decimal prefix to another as the part's marks require), `given-relationship` (a relationship supplied in the question)
Use `[]` for parts answered without a relationship.

## Routine or non-routine — in National 5 Electronics
Non-routine parts are few but every paper has some: about a tenth of a paper's marks, as in the sciences of the bank
(National 5 Physics 10%), usually its later questions. The papers repeat a few set tasks year after year. Judge whether
the candidate meets the task as one of the course's set tasks, not whether the question spells out its steps: a set task
stays routine however long it is, and whether the question breaks it down or leaves the route to them. The words
"unfamiliar", "not broken down" and "no steps given" are no reason for non-routine here: every question has a new
context. What a grade A candidate shows here is below.

Routine (`true`): the course's set tasks, in any context.
- Naming or describing a component, a symbol, a gate, a safety precaution, a cable's use, a multimeter's setting, a logic
  probe's use.
- A resistor's value and tolerance from its colour code, its maximum and minimum; a value read from a table or a graph;
  a truth table for a gate or a combination; a logic level at a point in a given circuit; a pre-power-up checklist; the
  costing of a circuit.
- Calculations, however many steps they take: V = IR, series and parallel resistors, a total resistance found first,
  power, a voltage divider, a frequency from a trace.
- Set design tasks: a block diagram for a system; pin-out and layout diagrams completed.
- A learnt account of a standard circuit: a transistor switch, its stages in turn; a fault named in a simulation or
  layout; the benefits of simulation.

Non-routine (`false`): what marks out a grade A candidate, more than a set task carried out as practised.
- A circuit diagram produced from a stripboard plan or layout: set every year, and only some manage it.
- Reasoning for this circuit rather than a learnt account: how a divider and a comparator or transistor work together
  in terms of its voltages, what a change does, why a reading is what it is.
- A set method turned round or two joined where the question does not lead there: a value found by working back, a
  total found first and carried through a divider.
- A design of their own: a value chosen to meet a specification, a change so that a circuit does something new.
- An insight particular to this question: a condition it depends on and never states.

## Challenging — in National 5 Electronics
Most candidates manage: naming components and functions, a resistor's colour code, tolerance and range, a truth table
for one gate, most of a combination's truth table, an analogue waveform on a CRO screen, a thermistor's resistance from
a table, a value read from a graph, a pre-power-up checklist, a soldering precaution, the input and output stages of a
block diagram.

Only some or a few manage, year after year (2024–2025 reports):
- voltage division across series resistors: applying the divider formula rather than Ohm's law alone, and the ratio;
- a circuit's total resistance substituted, rather than one resistor's, in a chain of calculation; the power dissipated
  and which formula gives it;
- a frequency from a trace where milliseconds are to be turned to seconds;
- how a voltage divider and comparator operate together, in precise terms; a logic probe's use and what its reading
  shows (its wires, a logic 1, a green flash at a pin);
- the diode across a relay, and back EMF;
- a multimeter's scale and setting for a stated measurement;
- simulation errors named with clarity;
- a block diagram drawn with its sections separated, not listed;
- a circuit diagram from a stripboard plan: often blank; nodes missing, components unlabelled.
