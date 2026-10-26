# National 5 Design and Manufacture: classification vocabulary

The course's own vocabulary for the classification: its topics, and what routine and challenging look like in it. The
fields themselves are defined for every course in `shared/classification/fields.md`, and the kinds of task are the
technologies family's (`shared/classification/kinds/technologies.md`); `docs/courses/classification.md` says how a
course is classified. The course has no relationships sheet, so a part's relationships are always empty. Use the codes
exactly.

## Topics
A part's topic is the content its marks test (`DES`, `WSM`, `COM`, `IMP`), and a question's unit is the content unit
with most of its marks. The course has no skills codes, so a part's skills are always empty: the skills its
specification names (analysing information, applying knowledge of design factors, techniques, tools, materials and
processes) are content here, topics in each area; what the candidate does (names, describes a process, judges the
product shown, explains in general) is the part's kind, and the reasoning the papers reward is what the routine label
measures.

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
- Materials and processes have a topic in each manufacturing area, and the product's manufacture decides. A material
  for a product made in the school workshop (Question 1's design proposal and the older papers' Section 1 product:
  woods, manufactured boards, sheet and bar metal, acrylic sheet) is `WSM.materials`; a material for a commercially
  manufactured product (Section 2's first question, or a mass-produced product anywhere: a thermoplastic for an
  injection-moulded casing, a metal for a die-cast or sand-cast part) is `COM.materials`, aluminium for die-cast chess
  pieces in a workshop question included (2014 Q1(f)(i)). The commercial processes (vacuum forming, sand casting,
  injection moulding, rotational moulding, die casting) are `COM.processes` wherever they are asked, Question 1 included
  (a vacuum-formed tray's pattern, 2014 Q1(d)); CAM, CNC, laser cutters and 3D printers are `COM.cam`, a 3D-printed
  prototype included (2017 Q5(d)); the processes of the school workshop are `WSM` topics.
- Workshop topics by what the marks are for: a woodwork joint named, chosen, marked out and cut, the mortise machine
  and a mortise's depth included, is `WSM.joints` (a housing marked and cut out, 2018 Q1(d), 2025 Q1(b); the depth of a
  mortise, 2024 Q1(b)(ii)); marking out anything else (dowel positions, centre lines, chamfers, curves, rounded corners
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
- `DES.brief` — The brief and the specification (analysis of a brief; the product specification: what it records, why it is used and how it guides the design process and the evaluation of a proposal; a specification statement written for a design factor such as function or ease of maintenance)
- `DES.research` — Research and evaluation (questionnaires and surveys: their key stages, their benefits, the key questions to ask; user trips: their key stages and the information about a product they gather; user trials; tests of a product's durability or function; comparisons with other products and against the specification; value for money evaluated; a research technique named, chosen or told apart from an idea generation technique)
- `DES.idea_generation` — Idea generation (brainstorming and morphological analysis: their key stages, a technique named from its table, another named; why designers use them)
- `DES.modelling` — Modelling (sketch, block, scale and full-size models and computer-generated models: why each is used to generate and explore, test and refine, and communicate ideas, its benefits and the information it gives; modelling materials and why they suit models)
- `DES.graphics` — Graphic techniques (sketches, working drawings, rendered pictorials, exploded views and computer-generated graphics: why each suits a stage of the design process, from initial ideas and development to presenting to a client and planning for manufacture, its benefits and the information it gives)
- `DES.function` — Function (primary and secondary functions; how function influenced the design of a product shown, the features that let it do its job; a product's functional benefits)
- `DES.performance` — Performance (fitness for purpose; maintenance issues; durability and a product's life expectancy: their influence on its design, manufacture and the environment, and the steps a designer or a manufacturer takes to extend a product's life; how performance influenced a product)
- `DES.safety` — Safety (the safety issues considered in a product and how they influenced its design: stability, rounded edges and corners, guards, non-toxic finishes, parts too large to swallow, child-safe locks)
- `DES.ergonomics` — Ergonomics (anthropometric data: a product's parts sized to body measurements, percentiles; comfort and ease of use, the forces and postures the product asks of the user, the marking instructions' physiology; the feelings its look evokes, their psychology; safety in use; how ergonomics influenced the design of a product shown)
- `DES.aesthetics` — Aesthetics (colour, shape, form, texture, line, proportion, symmetry, contrast, harmony, pattern, fashion, material and theme or style: a product's aesthetic aspects described, products compared aesthetically, the aesthetic features that appeal to a target market; influences on aesthetics)
- `DES.market` — The market (the target market's influence on a product's design; marketing techniques that influence sales; the benefits of branding and a strong brand image; technology push and market pull, what each means and how products evolve through them)
- `DES.people` — People who influence design (the roles of designers, manufacturers, marketing teams, consumers and retailers in the design of products)

### WSM — Workshop-based manufacture
- `WSM.materials` — Materials in the workshop (the hardwoods beech, ash, mahogany and oak; the softwoods red pine and spruce; plywood, flexi-ply, MDF, chipboard and hardboard; aluminium, copper, brass, mild steel and the other metals; acrylic and other thermoplastic sheet: named for a part of the workshop product, a light-coloured, smooth or silver one included; their properties, the benefits of a material or a group of materials, and why one suits the part)
- `WSM.marking_out` — Measuring and marking out (rule, try square and engineer's square, marking and mortise gauges, odd-leg and outside callipers, dividers, scriber, centre punch, pencil and marking knife, templates and their advantages: lengths, hole and dowel positions, centre lines, chamfers, curves and rounded corners marked out on wood and on metal; a diameter checked)
- `WSM.cutting` — Cutting and shaping (coping, tenon, hack and junior hack saws and the scroll or fret saw; bevel-edged chisels; jack, smoothing, rebate and plough planes; files and draw filing; the hand router; tin snips; disc and belt sanders: curves, chamfers, grooves, corners and internal shapes cut and shaped in wood, metal and acrylic; internal and external threads cut with taps and dies, and how to ensure a good one)
- `WSM.drilling` — Drilling (twist, Forstner, countersink and centre bits named for a hole; the pillar drill set up, its depth stop, the checks before it is used; pilot holes made with a bradawl or a drill and why they are used; countersunk holes and why; acrylic kept from cracking; why a part is drilled before it is formed)
- `WSM.joints` — Woodwork joints (mortise and tenon, lap, rub, halving, dowel, rebate, housing and comb or finger joints: named, an alternative chosen to suit the frame or the box shown, marked out and cut accurately with workshop tools; the mortise machine and the depth of a mortise)
- `WSM.assembly` — Assembling (PVA and epoxy resin chosen and why; screws, nails, nuts and bolts, pop rivets and welding; pieces glued edge to edge or laminated, and vices, G clamps and sash cramps holding them while the adhesive sets; a frame checked for squareness; why one joining method rather than another)
- `WSM.turning` — Turning (the centre lathe: the checks before it is used, setting up, facing, parallel and step turning, taper turning, chamfering, drilling and knurling, the adjustments between them, a change of speed; the wood lathe: preparing the blank, the extra length left on it, setting up, parallel turning, parting off and a high-quality finish on the lathe; the processes for the features of a turned part)
- `WSM.forming` — Forming (acrylic and other thermoplastic sheet heated on a strip heater or in an oven and bent or folded, on a former or a jig, accurately; why a former, why a strip heater rather than an oven; sheet metal bent or folded in bending bars or a vice)
- `WSM.finishing` — Surface finishing (wood and metal prepared for a finish; sanding, polishing, varnishing, oiling, staining, waxing, painting and lacquering, dip coating with the fluidiser and the oven: a finish named or chosen for a part and its benefits, a high-quality brushed or turned finish, the edges of acrylic and metal finished after sawing)
- `WSM.planning` — Planning for manufacture (a sequence of operations: its steps, their order, the tools and machines, safety, and why one step comes before another; cutting lists; identical parts made with jigs and templates for batch production)

### COM — Commercial manufacture
- `COM.materials` — Materials for commercial products (the thermoplastics ABS, acrylic, polypropylene and polystyrene; the thermosetting plastics urea formaldehyde and melamine formaldehyde; aluminium, copper, brass, cast iron, iron, mild steel, high-carbon steel and stainless steel: chosen, from a list or not, for a mass-produced product or its part, and justified by their properties)
- `COM.processes` — Commercial processes (vacuum forming, sand casting, injection moulding, rotational moulding and die casting: their uses, the process for a product or a part named and why it suits, the features that show a part was made by it, the initial set-up costs; a pattern's features and their manufacturing reasons: tapered sides, rounded corners)
- `COM.cam` — CAM, laser cutters and 3D printers (computer-aided manufacture, CNC and CADCAM: their benefits and drawbacks to the manufacturer and their effect on how products are made, the CAM method for a part; laser cutters and 3D printers: uses, benefits and drawbacks in designing and manufacturing products; rapid prototyping)
- `COM.components` — Standard components and knock-down fittings (the benefits of standard components to the manufacturer, the consumer and products; knock-down fittings and flat-pack products and their benefits in manufacture and assembly)
- `COM.production` — Manufacturing systems (mass and one-off production: their benefits, why one-off products cost more, why some products are not mass manufactured; the initial set-up costs of mass production)

### IMP — Impact on society and the environment
- `IMP.society` — Impact on society (changes to the workforce: jobs, skills and working conditions; the supply of products: their cost, quality, choice and availability; the impact of mass manufacture, automation, CAM, laser cutters and 3D printers on society and the workforce)
- `IMP.environment` — Impact on the environment (energy production and consumption, pollution and waste; the methods designers and manufacturers use to reduce a product's environmental impact and make it more sustainable: recycled and recyclable materials, less material and energy, parts easy to separate and labelled, less packaging; a product at the end of its life; environmental considerations in choosing a material)

### OFF — Off-spec (older courses)
Not on the current course: content of the first National 5 course (the 2014–2017 papers) that the current specification
dropped. The 2018 and later papers are all on it.
- `OFF.quality` — Quality assurance and product standards (the quality assurance issues of self-assembly kits; the purpose of the safety and conformity symbols on electrical products)
- `OFF.people` — Roles the current course does not name (an engineer's and an accountant's role in a design team; designers, manufacturers, marketing teams, consumers and retailers are on the course)
- `OFF.global` — Manufacture in developing countries (why manufacturers choose to operate there; consumers' social expectations of such a manufacturer: a living wage, safe working conditions)
- `OFF.other` — Anything else not on the current course (the question's note says what)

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

## Routine or non-routine — in National 5 Design and Manufacture
The three Design and Manufacture courses (National 5, Higher, Advanced Higher) apply one principle, the bank's rule in
`fields.md`. Whatever a kind of question needs every time it is set is routine, and a learnt answer is routine however
demanding it is to learn: a material named, or justified by the properties that suit the part shown; a workshop or a
commercial process described in its stages, or named and justified; a tool, a joint, an adhesive, a finish; the
features that identify a process; a technique's key stages; a term the course defines; the benefits and drawbacks of a
technology, a material, a method or a system; how a design factor shaped a product, read from the features the product
shows; applied to the question's product, it is routine however many marks it carries and however many candidates
lose marks on it, as a long calculation the question leads the candidate through is routine in the sciences. A part
is non-routine when the candidate must reason beyond the learnt answer:
- knowledge applied to the specific features of a product they have not seen, where each mark needs a link the product
  does not show and generic statements earn nothing: the higher-tariff ergonomics part (4 marks or more), each mark a
  feature of the product tied to the user's body sizes, the strength and posture it asks for, the comfort it gives or
  the feelings it evokes;
- a step particular to this product that the question does not lead to: a choice or an order that follows from how
  this product is built rather than from a learnt rule;
- a manufacturing sequence the candidate must plan for a component shown, of 3 marks or more, the question naming
  neither the processes nor their order;
- a judgement weighing several factors against each other, reasoned from the product: a conflict between design
  factors and how it might be resolved;
- an extended response marked holistically, its top band needing a whole area of the course brought together with the
  candidate's own examples.
An explanation of learnt content stays routine, applied to the question's product or not. A report's word on a part's
demand is read for what it says: a part it calls designed to assess a whole area in an extended response is
non-routine, and a part that proved more or less demanding than intended or anticipated is labelled by its kind, the
remark being how candidates did against the setters' expectation. That a part carries many marks, that its last
marks are harder to reach than its first, that few gain them all, or that its product is new does not by itself make
it non-routine: every question sets a new product.

National 5 tests learnt knowledge throughout: Question 1 "requires reasoned responses to practical manufacturing
tasks" and follows a similar format each year, Section 2's first question "follows a similar format each year", and the
design questions ask the course's techniques and design factors of a product shown. There is no multiple choice and
no holistically marked question. The non-routine marks are the ergonomics part (4 marks in every paper from 2018, 6 in
2014 and 2017) and now and then a step of the product's own: about a twentieth of the 80 marks a candidate sits (4–7 a
paper), 6–10 of the 60 marks in 2014 and 2017 and none in 2015. A function, safety, performance, target market or
aesthetics part is routine at any tariff: the features are there to be seen and the link to the factor is the learnt
one (a feature and the job it does, a guard and the injury it prevents, a colour named and what it suggests).

Routine (`true`): the course's practised answers, applied to the question's product. Whatever a kind of question needs
every time it is set is routine, even when the question does not point it out and many candidates miss it.
- Question 1, every name and every description of a workshop process it asks, however many marks: a hardwood, a
  softwood, a manufactured board or a metal named for a part, a light-coloured or a silver one included, and the
  benefits of a material or why it suits the part (MDF for a backboard, 2019 Q1(c)(i); copper for a shelf, 2019
  Q1(e)(i); oak beyond the strength and durability the stem gives, 2025 Q1(a)(ii); aluminium for a rail, 2026
  Q1(b)(i)); a drill bit, a saw, a plane, a hand tool or a machine for a feature; a joint marked out and cut (a housing,
  2018 Q1(d), 2025 Q1(b); a lap joint, 2021 Q1(e)(i); a corner rebate, 2023 Q1(b)(i); a tenon, 2024 Q1(b)(i)), an
  alternative joint for a box's corners (2025 Q1(d)(i)); dowel positions, centre lines, rounded corners or folds
  marked out on wood or metal; a depth ensured (a depth stop, a mark on the chisel, 2024 Q1(b)(ii)); a frame checked for
  squareness; a blank prepared for the wood lathe (2022 Q1(e)(ii), 2026 Q1(c)(ii)), the extra length left on it (2019
  Q1(a)(ii)), the processes for a turned part's features (2023 Q1(d)(ii), 2025 Q1(f)(iii)), the checks before the centre
  lathe is used, the adjustments for knurling (2018 Q1(e)(ii)); acrylic heated and formed on a former (2021 Q1(d)(iii),
  2024 Q1(c)(iv)), sheet metal bent (2024 Q1(e)(ii)); a surface prepared, a high-quality brushed finish, acrylic edges
  finished, a part dip coated (2021 Q1(b)); a thread cut well (2023 Q1(d)(iii), 2024 Q1(f)); why a part is drilled
  before it is formed, why holes are countersunk or pilot holes drilled, why wax rather than varnish (2018 Q1(c)(iii)),
  why a strip heater rather than an oven (2021 Q1(f)(i)), why an adhesive rather than screws (2021 Q1(f)(iv)); a
  sequence of operations completed (2019 Q1(b)(i)). A process the question names (mark out and cut the housing, form
  the curves, prepare the blank, finish the edges) is a learnt procedure whatever the product.
- Design techniques: the key stages of a questionnaire (2019 Q2(a)(i), 2022 Q2(b), 2025 Q2(a)), a user trip (2026
  Q2(a)), brainstorming (2019 Q2(c), 2023 Q3(a), 2025 Q3) or morphological analysis (2018 Q3(a), 2021 Q2(b)(i), 2026
  Q3); a technique named from its table (2024 Q3(a)) or another named; the benefits of a questionnaire; why a
  specification is used; the information a user trip gathers or the features it would evaluate (2021 Q2(a)(i), 2024
  Q2); how a product's function or value for money would be evaluated (2017 Q5(a)); the reasons for sketches, working
  drawings, rendered pictorials, exploded views and computer-generated graphics, and the information they give; the
  reasons for and the information from sketch, block, scale and full-size models.
- Design factors read from the product shown: its aesthetic aspects described (2019 Q6(a), 2022 Q8, 2024 Q6(a), 2026
  Q6(b)) or compared across products (2021 Q6, 2023 Q7(a)); aesthetic features that appeal to children (2025 Q5(a));
  how function, safety or performance influenced it (2018 Q7(b), 2019 Q5(b)–(c), 2021 Q5(a), 2023 Q6, 2024 Q5(a),
  2025 Q5(b)–(c), 2026 Q6(a)(ii)–(iii)); its fitness for purpose (2024 Q6(b)); how its target markets shaped it (2018
  Q6(a)); how its life could be extended (2022 Q6(c)); an ergonomics part of 1–3 marks (two ways anthropometrics shaped
  headphones, 2015 Q4(b)).
- The market and people: technology push and market pull described (2018 Q7(c), 2021 Q7(b), 2022 Q7(a)–(b), 2026
  Q6(c)); marketing techniques; a strong brand image's benefits; the roles of the people who influence design (2024
  Q7(b)).
- Commercial manufacture: a material chosen, from a list or not, and justified for a mass-produced product or its part
  (2018 Q8(a), 2019 Q7(a), 2021 Q8(a), 2022 Q9(a), 2023 Q8(a)–(b), 2024 Q8(a), 2025 Q7(a), 2026 Q7(a)); the process
  for a product named and why it suits (a thermoplastic water tank rotationally moulded, 2023 Q8(e)); the features that
  identify vacuum forming, injection moulding, rotational moulding, sand casting or die casting; a pattern's tapered
  sides and rounded corners (2021 Q8(c), 2026 Q7(c)); why die casting or rotational moulding suits a part; the benefits
  and drawbacks of CAM, laser cutters and 3D printers, of standard components and knock-down fittings, of one-off and
  mass production, and why some products are not mass manufactured; set-up costs.
- Impact: the impact of mass manufacture and new technologies on society, the workforce, the supply of products and
  pollution; the ways designers and manufacturers reduce a product's environmental impact and make it sustainable; the
  steps that extend a product's life (2023 Q11, 2026 Q10).

Non-routine (`false`): the part asks for more than a practised answer applied.
- The higher-tariff ergonomics part: how ergonomics influenced a product shown, for 4 marks or more, each mark a part
  of the product tied to a body measurement, a force or a posture, comfort, or a feeling, generic statements scoring
  nothing (a child's camera, 2018 Q7(a); an iron and ironing board, 2019 Q5(a); a cooker, 2021 Q5(b); a sun lounger,
  2022 Q6(a); a kettle, 2023 Q5; a gaming wheel and pedals, 2024 Q5(b), which proved "less demanding than
  anticipated"; a hair dryer, 2025 Q6(a); a treadmill, 2026 Q6(a)(i); and the older papers' 6-mark parts on bicycles,
  2014 Q2(a), and a pram, 2017 Q2(b)).
- A step particular to the product, the question not leading to it: an alternative joint for a frame whose rails run
  past the joint, where the familiar lap joint will not do (2024 Q1(b)(iii)); why the chamfer is cut along one length
  before the four sides are cut from it (2019 Q1(b)(ii)).
- A sequence of workshop processes planned for a component shown, the question naming neither the processes nor their
  order: the cap made from its blank on the centre lathe (2021 Q1(c)(iii)); the thermoplastic foot made from its
  marked-out blank (2017 Q1(f)).
- Their familiar versions stay routine: a named process described, an ergonomics part of 1–3 marks, a function,
  safety or aesthetics part of any tariff, a material or a process justified for the product, a learnt reason for a
  step (drilling before forming).

The older course: a part is judged against the course it was set for. The first National 5 course (2014–2017) asked
the same kinds of task: its Section 1 product's materials, joints, finishes, lathe work and forming are routine, and so
are the commercial processes and materials set in it (die-cast chess pieces, 2014 Q1(f)) and its off-course content
(quality assurance, safety symbols, the roles of an engineer and an accountant, manufacture in developing countries),
learnt answers for that course; its non-routine parts are of the kinds above (the 6-mark ergonomics parts, the foot's
sequence). For a part these lists leave borderline, the reports (2022–2026) find that most candidates manage the
materials named and justified, joints marked out and cut, holding and joining, drilling, the finishes, a
questionnaire's key stages, graphics and models, function and safety, marketing and branding, the commercial
materials, CAM, laser cutters and the environment; only some or a few manage, year after year, the ergonomics part's
last marks. A learnt
answer is not borderline: the features of rotational moulding or vacuum forming, technology push and market pull, the
lathe processes, a blank's preparation and a thread are routine, though many candidates miss them (Challenging, below).

## Challenging — in National 5 Design and Manufacture
Most of the parts the reports find challenging are routine: workshop processes and tools that must be named or
described exactly, the commercial processes candidates seem not to have met, the course's terms, and answers that
must keep to what the question asks. The reports (Qualifications Scotland, 2022–2026, the 2026 one under its own
headings; courses/n5-design-and-manufacture/reports/; part by part: course_reports.json, tools/reports.py) name 10–12
parts a year that most candidates answered well and 5–10 that they found demanding. They define "most" as over 70%
(70% or more from 2025), "many" 50–69%, "some" 25–49%, "a few" under 25%. "Many candidates found this demanding",
"many did not", "many appeared to be unfamiliar" and "most did not gain marks" mean fewer than half managed the part;
a part's band is for its full marks, so "most gained 1 mark ..., but many struggled to gain the second" makes it
challenging (2025 Q7(c), 2026 Q1(a)(vi)); "some candidates appeared to be unfamiliar" leaves most managing (2026 Q7(b)),
and a part the reports do not name is left to its kind. The schemes print no item statistics, and there is no report
in the course's folder before 2022: the labels of 2014–2021 rest on the kinds below. Each year's paper was judged as a
whole too: in 2022 "some were more demanding than intended", in 2024 Q5(b), Q7(b) and Q8(a) "were less demanding than
anticipated", in 2025 the paper "performed slightly better than expected", and in 2026 it "was more demanding than
intended". Every report since 2022 warns that a single word does not answer "outline", "describe" or "explain", and
since 2023 that unqualified "quick", "easy" and "cheap" earn nothing.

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
