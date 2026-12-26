# National 5 Electronics: classification vocabulary

The course's own vocabulary for the classification: its topics, its relationships, and what challenging looks like in
it. The fields themselves are defined for every course in `shared/classification/fields.md`, and the kinds of task are
the technologies' (`shared/classification/kinds/technologies.md`); `docs/courses/classification.md` says how a course is
classified. Use the codes exactly.

## Topics
The units are the course specification's: content and concepts, circuit simulation and design, and circuit
construction. A part's topic is the content its marks test. The course was the SQA's Practical Electronics, Electronics
from 2026-27; it had no paper in 2022 and 2023. Its one 60-mark paper is answered in the paper with the data sheet
(its relationships, the resistor colour codes and integrated circuits' pin-outs).

### CONCEPT — Content and concepts
- `CONCEPT.circuits` — Resistors and voltage dividers
- `CONCEPT.signals` — Signals
- `CONCEPT.electromagnetic` — Electromagnetism

### DESIGN — Circuit simulation and design
- `DESIGN.simulation` — Simulation
- `DESIGN.logic` — Logic
- `DESIGN.operation` — How circuits operate
- `DESIGN.block` — Block diagrams and costing

### BUILD — Circuit construction
- `BUILD.components` — Components and circuit diagrams
- `BUILD.testing` — Construction and testing

## Relationships (`formulas`) — which relationships a question needs
Codes are the relationships of the National 5 Electronics data sheet (plus a few for methods).

Electricity: `V=IR`, `Rs=R1+R2`, `1/Rp=1/R1+1/R2`, `P=I²R`
Voltage dividers: `V2=R2Vs/(R1+R2)`
Signals: `f=1/T`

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
