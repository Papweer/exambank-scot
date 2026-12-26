# National 5 Design and Manufacture: classification vocabulary

The course's own vocabulary for the classification: its topics, and what challenging looks like in it. The fields
themselves are defined for every course in `shared/classification/fields.md`, and the kinds of task are the technologies
family's (`shared/classification/kinds/technologies.md`); `docs/courses/classification.md` says how a course is
classified. The course has no relationships sheet, so a part's relationships are always empty. Use the codes exactly.

## Topics
A part's topic is the content its marks test (`DES`, `WSM`, `COM`, `IMP`), and a question's unit is the content unit
with most of its marks. The course has no skills codes, so a part's skills are always empty: the skills its
specification names (analysing information, applying knowledge of design factors, techniques, tools, materials and
processes) are content here, topics in each area; what the candidate does (names, describes a process, judges the
product shown, explains in general) is the part's kind.

The units are the question paper's three areas. Design (30 marks: the questions of Section 1 after the first) is
`DES`; workshop-based manufacture (30 marks: Question 1, a product designed and made in the school workshop) is `WSM`;
commercial manufacture (20 marks: Section 2) is `COM` for its materials, processes, technologies and production and
`IMP` for the impact of design and manufacturing technologies on society and the environment, which the specification
lists apart and Section 2 asks every year. The 2014–2017 papers were laid out differently, and the site places their
questions in Section 2 by their unit (`COM` or `IMP`), so a question's unit must follow its marks.

The marks decide, not the product or the section a part is set in:
- A material named for a part, or justified by its properties (two reasons why MDF suits the backboard, why stainless
  steel suits the splashback), takes a materials topic; a process described in its stages, or named and justified,
  takes the process's topic; how a design factor shaped the product shown takes the factor's topic. A part that asks
  for two of these takes the one with most of its marks.
- Materials and processes have a topic in each manufacturing area. For why a material suits a product, the benefits the
  marks are for decide; when they fit both areas, or a material is only named, the product's manufacture decides. A material
  for a product made in the school workshop (Question 1's design proposal and the older papers' Section 1 product:
  woods, manufactured boards, sheet and bar metal, acrylic sheet) is `WSM.materials`; a material for a commercially
  manufactured product (Section 2's first question, or a mass-produced product anywhere: a thermoplastic for an
  injection-moulded casing, a metal for a die-cast or sand-cast part) is `COM.materials`, aluminium for die-cast chess
  pieces in a workshop question included (2014 Q1(f)(i)). The benefits of a wood or a manufactured board are
  `WSM.materials` wherever the product is made (plywood for a clock cut by CAM, 2015 Q2(a)(i)). The commercial processes (vacuum forming, sand casting,
  injection moulding, rotational moulding, die casting) are `COM.processes` wherever they are asked, Question 1 included
  (a vacuum-formed tray's pattern, 2014 Q1(d)); CAM, CNC, laser cutters and 3D printers are `COM.cam`, a 3D-printed
  prototype included (2017 Q5(d)); the processes of the school workshop are `WSM` topics.
- Workshop topics by what the marks are for: a woodwork joint named, chosen, marked out and cut, the mortise machine
  and a mortise's depth included, is `WSM.joints` (a housing marked and cut out, 2018 Q1(d), 2025 Q1(b); the depth of a
  mortise, 2024 Q1(b)(ii)); marking out anything else (dowel positions, a dowel joint's included, centre lines, chamfers, curves, rounded corners
  and folds on sheet metal, with a template) and checking a size (outside callipers for a diameter) `WSM.marking_out`;
  holes and the drill bits, pilot holes and countersinks for them `WSM.drilling`; adhesives, fixings, clamping and
  checking a frame for squareness `WSM.assembly`; both lathes, their checks before use included, `WSM.turning`; heating
  and bending acrylic or bending sheet metal `WSM.forming`; preparing a surface and applying a finish, dip coating and
  the edges of acrylic and metal finished included, `WSM.finishing`; a sequence of operations, a cutting list, or
  identical parts made with a jig or a template for batch production `WSM.planning`. Threads cut with taps and dies are
  `WSM.cutting`, on a lathe-turned bar or not.
- Research and evaluation share `DES.research`: a questionnaire, a survey, a user trip, a user trial, a test, a
  comparison with other products or with the specification, whether it gathers information before designing or
  evaluates a product (the features of a ring light a user trip would evaluate, 2024 Q2; how a running shoe's function
  or value for money could be evaluated, 2017 Q5(a)). The specification itself, its role and its statements, is
  `DES.brief`.
- Among the design factors, the factor the question names decides: how ergonomics influenced a product is
  `DES.ergonomics` though its marks mention safety or comfort; how safety influenced it `DES.safety`; how its target
  markets shaped it `DES.market` (backpacks for hill walkers and for children, 2018 Q6(a)); aesthetic features asked
  as aesthetics `DES.aesthetics`, those that appeal to the target market included (2025 Q5(a)). A product's life
  expectancy, maintenance and durability, and the steps that extend its life, are `DES.performance` wherever they are
  asked (2022 Q6(c), 2023 Q11, 2026 Q10): the marks there are for durable, repairable and replaceable parts, and
  "generic answers relating to environmental concerns" gained none (2023 report). What happens at the end of a
  product's life (recycling, disassembly, disposal) and any other reduction of its environmental impact is
  `IMP.environment` (2021 Q5(c)).
- Commercial manufacture against its impact: the benefits and drawbacks of CAM, laser cutters and 3D printers, and
  their effect on how products are made (2014 Q5(c), 2022 Q10(a)), are `COM.cam`; mass and one-off production, set-up
  costs and why a product is or is not mass manufactured `COM.production`; standard components, knock-down fittings and
  flat-pack products `COM.components`; what any of these does to the workforce, the supply of products and society is
  `IMP.society`, and to energy use, pollution and waste `IMP.environment`. Environmental considerations in choosing a
  wood (a sustainable source, 2015 Q1(a)(ii), 2017 Q1(b)(ii)) and the environmental impact of materials (2022 Q11(b))
  are `IMP.environment`.

Kinds in this course: the family's kinds, a part that fits two taking the kind most of its marks are for, a tie
the first of drawing, reading, procedure, calculation, analysis, explanation and recall. The papers set no drawing and no calculation: "You may use sketches to
illustrate your answer" leaves a part to what its marks are for, a description. A part whose marks are for saying what
a given drawing, photograph or table shows is `reading` (the lathe processes for the features marked A, B and C, 2018
Q1(e)(i); the process at each step of the handle's end, 2025 Q1(f)(iii); the technique a given table belongs to, 2024
Q3(a)); a drawing that only sets the scene (the stand support to mark out, the frame to check for squareness) leaves
the part to what its marks are for, and a material, a tool or a process named for a part is `recall`. How something is
made or done, in its stages and with its tools, is `procedure`: a joint marked out and cut, marking out on metal, a
blank prepared for the wood lathe, acrylic formed, sheet metal bent, a part dip coated, a surface prepared and a
finish applied, a thread cut, the ways a depth, a square frame or a quality finish is ensured, the checks before a
machine is used, a sequence of operations completed (2019 Q1(b)(i)); so are the key stages of a questionnaire, a user
trip, brainstorming or morphological analysis. Judging the product shown is `analysis`: why its material suits a part
(two reasons MDF suits the backboard, 2019 Q1(c)(i); a metal and a plastic chosen from lists and justified, 2021
Q8(a)), why a process suits it (die casting for the taps, 2023 Q8(d)), why a feature or a step suits it (countersunk
holes, wax rather than varnish, drilling before forming, step 4 before step 5), how ergonomics, function, safety,
performance, the target market or aesthetics shaped it, its aesthetic aspects described or compared, what a user trip
would evaluate in it (2024 Q2). A benefit, a drawback, a purpose or an impact in general, not of the product shown, is
`explanation`: the benefits of manufactured boards, a questionnaire, models, working drawings, computer-generated
graphics, CAM, a laser cutter, a 3D printer, standard components, one-off or mass production, a strong brand image;
why a specification is used; the impact of mass manufacture on society; how designers reduce environmental impact;
technology push and market pull described. Naming or stating from memory is `recall`: a wood, a board, a metal, a
plastic, a tool, a drill bit, a joint, an adhesive, a finish, a machine, a process, an idea generation or research
technique, a marketing technique, the features that identify a process, a pattern feature's reason, a set-up cost.

The current course is the National 5 specification valid from session 2017–18 (version 3.0, August 2019), first
examined in 2018. Its question paper (80 marks, 1 hour 45 minutes) has Section 1 (60 marks: Question 1, 30 marks on
a workshop-crafted product, "a range of materials, hand tools and machinery", following a similar format each year;
then five to seven design questions, 30 marks) and Section 2 (20 marks: four or five questions on commercial
manufacture, the first on the materials and processes of existing products, also in a similar format each year, the
rest on the impact on society and the environment and on other commercial manufacture). The 2018, 2019 and 2022–2026
papers were set for it, and the 2027 papers keep the format; the 2021 paper is the assessment resource given to
centres (no exam was sat). The 2014–2017 papers (60 marks, 1 hour 30 minutes: Section 1, 24 marks, one question on a
product's materials and workshop processes, with die casting and vacuum forming in it; Section 2, 36 marks, design and
commercial manufacture mixed) were set for the first National 5 course, in two units, Design and Materials and
Manufacturing: nearly all of it is on the current course; quality assurance and product safety symbols, roles the
course no longer names and manufacture in developing countries are not (`OFF`). Questions are numbered straight
through each paper.

### DES — Design
- `DES.brief` — The brief and the specification
- `DES.research` — Research and evaluation
- `DES.idea_generation` — Idea generation
- `DES.modelling` — Modelling
- `DES.graphics` — Graphic techniques
- `DES.function` — Function
- `DES.performance` — Performance
- `DES.safety` — Safety
- `DES.ergonomics` — Ergonomics
- `DES.aesthetics` — Aesthetics
- `DES.market` — The market
- `DES.people` — People who influence design

### WSM — Workshop-based manufacture
- `WSM.materials` — Materials in the workshop
- `WSM.marking_out` — Measuring and marking out
- `WSM.cutting` — Cutting and shaping
- `WSM.drilling` — Drilling
- `WSM.joints` — Woodwork joints
- `WSM.assembly` — Assembling
- `WSM.turning` — Turning
- `WSM.forming` — Forming
- `WSM.finishing` — Surface finishing
- `WSM.planning` — Planning for manufacture

### COM — Commercial manufacture
- `COM.materials` — Materials for commercial products
- `COM.processes` — Commercial processes
- `COM.cam` — CAM, laser cutters and 3D printers
- `COM.components` — Standard components
- `COM.production` — Manufacturing systems

### IMP — Impact on society and the environment
- `IMP.society` — Impact on society
- `IMP.environment` — Impact on the environment

### OFF — Old course topics
Not on the current course: content of the first National 5 course (the 2014–2017 papers) that the current specification
dropped. The 2018 and later papers are all on it.
- `OFF.quality` — Quality assurance and product standards
- `OFF.people` — Design team roles
- `OFF.global` — Manufacture in developing countries

Off the course in the 2014–2017 papers: quality assurance of self-assembly kits (2015 Q2(b)), the symbols on electrical
products (2017 Q4(b)), the roles of an engineer and an accountant (2015 Q5(d)), manufacturing in developing countries
and consumers' social expectations of it (2017 Q5(e)).

Still on the current course, though they may look old: durability, ease of maintenance, function and aesthetics
researched for a specification (2014 Q2(b)) and specification statements written (2015 Q5(c)); the anthropometrics,
physiology and psychology of the older ergonomics answers; survey questions to evaluate a product's aesthetics (2014
Q6(b)); user trials, durability tests and product comparisons; graphic techniques for each stage; modelling materials
and what a tested model shows (2014 Q4(b), 2017 Q1(c)); hardwoods, plywood, acrylic and aluminium and their benefits;
comb, housing and other joints; laminating with a clamp; clear varnish and gloss paint and preparing for them; templates
and jigs for identical parts; chamfering, parallel turning and a change of speed on the centre lathe; preparing a blank
for the wood lathe; a vacuum-forming pattern, die casting's benefits, injection moulding's set-up costs and features;
CAM methods for cutting plywood, CNC and CADCAM; standard components and flat-pack products; mass production's
benefits; a product's environmental impact, a long lifespan and sustainably sourced wood. A part on one of these is
on the course.

## Challenging — in National 5 Design and Manufacture
Most of the parts the reports find challenging are standard: workshop processes and tools that must be named or
described exactly, the commercial processes candidates seem not to have met, the course's terms, and answers that must
keep to what the question asks. The reports (Qualifications Scotland, 2022–2026, the 2026 one under its own headings;
courses/n5-design-and-manufacture/reports/; part by part: course_reports.json, tools/reports.py) name 10–12 parts a year
that most candidates answered well and 5–10 that they found demanding. They define "most" as over 70% (70% or more from
2025), "many" 50–69%, "some" 25–49%, "a few" under 25%. "Many candidates found this demanding", "many did not", "many
appeared to be unfamiliar" and "most did not gain marks" mean fewer than half managed the part; a part's band is for its
full marks, so "most gained 1 mark ..., but many struggled to gain the second" makes it challenging (2025 Q7(c), 2026
Q1(a)(vi)); "some candidates appeared to be unfamiliar" leaves most managing (2026 Q7(b)), and a part the reports do not
name is left to its kind. The schemes print no item statistics, and there is no report in the course's folder before
2022: the labels of 2014–2021 rest on the kinds below. Each year's paper was judged as a whole too: in 2022 "some were
more demanding than intended", in 2024 Q5(b), Q7(b) and Q8(a) "were less demanding than anticipated", in 2025 the paper
"performed slightly better than expected", and in 2026 it "was more demanding than intended". Every report since 2022
warns that a single word does not answer "outline", "describe" or "explain", and since 2023 that unqualified "quick",
"easy" and "cheap" earn nothing.

Not challenging (`false`): what most candidates manage, year after year.
- Materials named and justified: a softwood (2022 Q1(a)(i), 2023 Q1(a)(i)), a hardwood (2022 Q1(e)(i), 2024 Q1(d)(i),
  2025 Q1(a)(iii), 2026 Q1(c)(i)), a manufactured board (2024 Q1(a)(i), 2025 Q1(a)(i)); MDF's benefit over softwood
  (2022 Q1(a)(ii)), softwoods' benefits (2026 Q1(a)(i)), aluminium for the rail (2026 Q1(b)(i)); for a commercial
  product, a metal and its property (2022 Q9(a)(i)), a plastic for a tap (2023 Q8(a)(ii)), stainless steel for a
  splashback (2024 Q8(a)(i)), brass for stirrups (2025 Q7(a)(ii)).
- Workshop practice: dowel positions marked out (2022 Q1(b)(i), 2026 Q1(a)(ii)), centre lines on metal (2023
  Q1(c)(ii)), a housing joint marked out and cut (2025 Q1(b)), alternative corner joints (2025 Q1(d)(i)); glued pieces
  held while the adhesive sets (2022 Q1(c)(ii)), PVA (2023 Q1(b)(iv)) and epoxy resin (2023 Q1(d)(iv)); a saw for
  acrylic (2022 Q1(d)(i)); a drill bit (2024 Q1(c)(i), which the report calls (c)(ii)), drilling to a depth (2026
  Q1(a)(iv)), the pillar drill's safety checks (2024 Q1(c)(iii)), acrylic kept from cracking (2023 Q1(e)(i)), why the
  hole is drilled before the bend (2023 Q1(e)(iii)); corners removed from sheet steel (2026 Q1(d)(ii)); the benefits of
  paint (2024 Q1(e)(iii)) and varnish (2025 Q1(e)(i)), a high-quality brushed varnish finish (2025 Q1(e)(ii)), acrylic
  edges finished (2025 Q1(g)(iii)).
- Design: a questionnaire's key stages (2022 Q2(b), 2025 Q2(a)), the features a user trip would evaluate (2024 Q2),
  another idea generation technique (2023 Q3(b), 2024 Q3(b)), sketching for ideas (2023 Q4(a)), an exploded view (2024
  Q4(a)(ii), 2026 Q4(a)), physical models' benefits (2023 Q4(c), 2026 Q5), marketing techniques (2022 Q7(c), 2024
  Q7(a)), a strong brand image (2023 Q7(b), 2025 Q6(b)), the roles of the people who influence design (2024 Q7(b)),
  safety on a product shown (2025 Q5(c), 2026 Q6(a)(iii)) and function (2026 Q6(a)(ii)).
- Commercial manufacture and impact: CAM's benefits to the manufacturer (2026 Q8(a)), laser cutters' benefits (2025
  Q9), the environmental impact of materials and how to reduce a product's (2022 Q11(b), 2024 Q9).

Challenging (`true`): the kinds of task and the traps the reports find only some or a few candidates manage, year
after year.
- Workshop processes and tools that must be exact, which many candidates "appeared to be unfamiliar" with:
  - lathe processes named: the two for the turned piece (2023 Q1(d)(ii)), the turning process that reduces a diameter
    (2024 Q1(d)(ii)), the centre lathe process at each step of the handle's end (2025 Q1(f)(iii)): many could not;
  - a blank prepared for the wood lathe in four stages (2022 Q1(e)(ii), 2026 Q1(c)(ii)): many no more than 2 marks;
  - a good-quality thread (2023 Q1(d)(iii): many no marks; 2024 Q1(f): most no marks, an internal thread confused with
    an external one);
  - rounded corners marked out on metal (2024 Q1(e)(i): many unable), though centre lines and dowel positions go well;
  - the exact tool or method: the Forstner bit for a flat-bottomed hole (2023 Q1(a)(ii): many), outside callipers, not
    "callipers" (2024 Q1(d)(iii): many), a mortise's depth set by the depth stop or a mark on the chisel, not checked
    with a rule (2024 Q1(b)(ii): most wrong), why holes are countersunk (2025 Q1(g)(ii): many), a finish for mild
    steel (2026 Q1(d)(iii): many).
- A choice that turns on the product or the stem: an alternative joint for a frame that runs past the joint (2024
  Q1(b)(iii): many named a lap joint); a reason the stem has not already given (2025 Q1(a)(ii): many repeated "strong"
  and "durable"); a second reason (wood stain for the base, 2026 Q1(a)(vi): most gained one mark, many no second).
- Commercial processes' features and uses, beyond the most familiar: rotational moulding's identifying features (2022
  Q9(b): many could not name any), the process for a tank (2023 Q8(e): many did not name rotational moulding), why it
  suits a rocking horse (2025 Q7(b): many unfamiliar); vacuum forming's features (2024 Q8(b): most unfamiliar) and its
  pattern's tapered edges and rounded corners (2026 Q7(c)(i)–(ii): most unfamiliar); sand casting's second feature
  (2025 Q7(c): many); die casting's reasons kept different from the injection moulding features just given (2023
  Q8(d): many repeated them).
- Technology push and market pull (2022 Q7(a)–(b), 2026 Q6(c)(i)–(ii): many unfamiliar with the terms).
- The ergonomics part's full marks (2022 Q6(a): many no more than 2 of 4; 2026 Q6(a)(i): many could not gain the final
  2), though 2024 Q5(b) proved less demanding than anticipated.
- Design techniques told apart and their own reasons: a user trip, not a user trial (2026 Q2(a): many), a research
  technique, not an idea generation technique (2025 Q2(b): many), morphological analysis's stages (2026 Q3: many
  unfamiliar), two reasons for working drawings (2023 Q4(b): many only one), reasons that belong to a rendered pictorial
  rather than to graphics in general (2024 Q4(a)(i): many).
- A comparison, not a description: clocks compared aesthetically (2023 Q7(a): many used the right terms but did not
  compare).
- Answering for the one the question names: the benefits of standard components to the manufacturer (2023 Q10: many
  gave general benefits), the methods a designer uses to make products sustainable (2025 Q10: many gave a
  manufacturer's), the steps that extend a product's life rather than general environmental concerns (2023 Q11: many).
- A question that looks like a familiar one but asks something else: a user trip rather than a user trial, a research
  technique rather than an idea generation technique, the manufacturer's benefits rather than everyone's, a frame whose
  rails run past the joint, a reason the stem has not used, the identifying features of rotational moulding rather than
  of injection moulding.

Costing some candidates a mark, not challenging alone: an unqualified "quick", "easy" or "cheap" (zero marks in the
schemes, warned of in every report since 2023); a one-word answer to "outline", "describe" or "explain" (2022, 2023);
die casting's identifying features (2026 Q7(b): some unfamiliar); a list of aesthetic terms, or "colourful", not tied
to the product (zero marks in the schemes); percentiles alone in an ergonomics answer (zero marks, 2024 scheme).
