# National 5 Design and Manufacture: classification vocabulary

The course's own vocabulary for the classification: its topics. The fields themselves are defined for every course in
`shared/classification/fields.md`, and the kinds of task are the technologies family's
(`shared/classification/kinds/technologies.md`); `docs/courses/classification.md` says how a course is classified. The
course has no relationships sheet, so a part's relationships are always empty. Use the codes exactly.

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
