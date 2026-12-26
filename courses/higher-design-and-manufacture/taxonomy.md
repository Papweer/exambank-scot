# Higher Design and Manufacture: classification vocabulary

The course's own vocabulary for the classification: its topics. The fields themselves are defined for every course in
`shared/classification/fields.md`, and the kinds of task are the technologies family's
(`shared/classification/kinds/technologies.md`); `docs/courses/classification.md` says how a course is classified. The
course has no relationships sheet, so a part's relationships are always empty. Use the codes exactly.

## Topics
A part's topic is the content its marks test (`DES`, `COM`, `IMP`), and a question's unit is the content unit with most
of its marks. The course has no skills codes, so a part's skills are always empty: the skills its specification names
(researching and evaluating products, applying design factors, selecting materials and processes, planning production)
are content here, topics in each area; what the candidate does is the part's kind.

The units are the question paper's three areas: design (30–50 marks, `DES`), materials and manufacture (26–42 marks,
`COM`) and the impact of design and manufacturing technologies on society, the environment and the world of work (4–8
marks, `IMP`), the same codes as National 5's and Advanced Higher's for the same content. Both sections mix them:
Section 1's two products ask for their materials and processes (`COM`) and their design factors (`DES`), Section 2's
questions ask across the course.

The marks decide, not the product or the section a part is set in:
- A material named for a product or a part, or explained by the properties that suit it, is `COM.materials`
  (Section 1's six explanations for the two products' materials every year; a thermosetting plastic for plug casings,
  2018 Q2(a); a composite for a racket, 2026 Q2(a)); a process named and explained for a product, or its identifying
  features, is `COM.processes` (Section 1's three processes every year; why drop forging suits a carabiner, 2023
  Q2(b); blow moulding's features, 2025 Q6(b)); how a design factor shaped the products shown takes the factor's topic.
  A part that asks for a material and its process takes the one with most of its marks.
- Features designed into a component for its manufacture or its assembly (draft angles, ribs and webs, bosses, location
  pins, wall thickness, split lines placed, symbols and labels) and their purposes are `COM.features` (2017 Q5(b), 2019
  Q6(b)–(c)); the features created in moulding that aid accurate and efficient assembly are `COM.features` too (2021
  Q6(b), 2022 Q7(a)(ii), 2024 Q6(b)); the features that show which process made a part are `COM.processes`. How the
  parts of a product are joined, and the factors that decide a joining method, are `COM.assembly` (nuts and bolts for
  shelving, 2016 Q4(b); 2023 Q6(b)); standard components and knock-down fittings, their benefits and drawbacks to the
  manufacturer and the consumer, are `COM.components` (Section 1, 2015 Q1(e), 2019 Q1(d), 2023 Q1(e), 2025 Q1(d);
  2026 Q6(b)). Methods that identify the materials of a product (tests and what each shows, symbols and labels used
  for it) are `COM.identification`, set every year since 2019.
- Production and planning systems (one-off, batch and mass production; automation, CAD/CAM, CNC machining, jigs,
  just-in-time, Gantt and flow charts) and how they improve efficiency are `COM.production` (Section 1, 2018 Q1(e),
  2022 Q1(e), 2026 Q1(e); 2023 Q5(b), 2025 Q6(c); the extended response 2017 Q7, 2024 Q7); what automation does to the
  workforce and society is `IMP.society` (2016 Q3(b), 2022 Q3(c), 2024 Q6(c), 2026 Q6(c)).
- CAD by what it is used for: its benefits in designing or developing a product (models viewed, changed, rendered and
  stress-tested, files shared with the team) are `DES.graphics` (2017 Q1(e), 2019 Q3(a), 2022 Q3(b), 2023 Q2(c), 2024
  Q1(e), 2026 Q5(c)); its benefits in manufacture (production drawings, parts lists, the route to CNC machinery) are
  `COM.production` (2021 Q1(d)). A CAD model or a simulation among the models of a modelling question, and rapid
  prototyping, are `DES.modelling` (2018 Q5(c)); 3D printing as a way to manufacture products is `COM.processes` (a
  prosthetic leg, 2022 Q4(a)).
- Research and evaluation share `DES.research`: the key stages of comparisons, questionnaires, surveys, tests and test
  rigs, user trials and user trips, the information each gathers about a target market, a user or a product's
  performance, and market research (2015 Q5(a), 2018 Q5(b), (d), 2022 Q4(b), 2024 Q3(a), 2025 Q2(c), 2026 Q2(b)). The
  brief and the specifications (product design, performance, technical) are `DES.brief`.
- Among the design factors, the factor the question names decides: anthropometrics, physiology and psychology are
  `DES.ergonomics`; how safety influenced the products `DES.safety`, and Section 1's part on function and safety
  together, both needed for full marks, `DES.function`, the first it names (its marks are shared); how a target market's
  needs shaped a product, technology push and market pull, the product life cycle, marketing and branding are
  `DES.market`; planned obsolescence, maintenance, value for money and fitness for purpose are `DES.performance`. How
  consideration for the environment shaped a product's design, manufacture, use and disposal is `IMP.environment`
  (Section 1, 2016 Q1(d); 2017 Q3; the extended response 2021 Q7, 2025 Q7).
- People: the roles of the members of a design team, communication between them, in-house designers against external
  designers and sub-contractors are `DES.people` (2015 Q5(b), 2023 Q3(c)); the methods of protecting intellectual
  property `DES.ipr`.

Kinds in this course: the family's kinds, a part that fits two taking the kind most of its marks are for, a tie
the first of drawing, reading, procedure, calculation, analysis, explanation and recall. The papers set no drawing and no calculation, and no part asks a given
drawing to be read: "You may use sketches/diagrams to illustrate your answer" leaves a part to what its marks are for.
The key stages of a technique, in order, are `procedure`: a questionnaire, a survey, a user trial, a test rig or a user
trip carried out (2024 Q3(a), 2026 Q2(b)), an idea generation technique described (2015 Q5(c), 2018 Q3(a), 2022 Q2(c),
2025 Q3(c)). Judging the products shown is `analysis`: Section 1's materials explained for the two products and their
processes named and explained, how function, safety, aesthetics or ergonomics influenced them; a material or a process
named and explained for a product shown in Section 2 (rotational moulding for a play frame's slide, 2024 Q2(a)–(b));
how a target market's needs shaped the product shown (2015 Q4(a), 2025 Q2(b)); its aesthetics discussed (2017 Q5(d),
2019 Q4(a), 2022 Q5(a)). A benefit, a drawback, a purpose, a role, an impact or a comparison in general, the product
only its setting, is `explanation`: the benefits of standard components, CAD, rapid prototyping, physical models or a
strong brand image; the purpose of a specification or a model; the roles of a design team; how production and planning
systems improve efficiency; the methods that identify materials and what each shows; the impact of automation;
technology push, market pull and planned obsolescence described with an example; the steps that delay a product's
decline; the stages of a product life cycle described (2019 Q3(d)); and the 8-mark extended response, on products the
candidate knows. Naming or identifying from memory, with no reason asked, is `recall`: a method of protecting
intellectual property identified with an example of what it protects (2019 Q3(c), 2022 Q5(b), 2024 Q5(d)); a
material or a process named and explained for a product is `analysis`.

The current course is the Higher specification valid from session 2018–19 (version 3.0, August 2019), first examined
in 2019. Its question paper (80 marks, 2 hours 15 minutes) has Section 1 (25 marks: one question on two similar
products, shown with their materials and details, which "follows a similar format each year": (a) the materials
explained, 6 marks; (b) three processes named and explained, 6 marks; then three parts on design factors, standard
components, CAD, modelling or production and planning, 4–5 marks each) and Section 2 (55 marks: six or seven
questions on the design and manufacture of commercial products and the impact of design and manufacturing
technologies, which "require candidates to use integration of knowledge and understanding from across the course", the
last an 8-mark extended response). The 2019 and 2022–2026 papers were set for it, and the 2027 papers keep the format;
the 2021 paper is the assessment resource given to centres (no exam was sat). The CfE Higher papers (2015–2018: 70
marks in 2 hours; Section 1, 25 marks, the same two-products question; Section 2, 45 marks, its last question an
8-mark extended response) were set for the first Curriculum for Excellence Higher, in two units, Design and Materials
and Manufacturing: nearly all of their content is on the current course, and only a few parts ask about what it no
longer names (`OFF`). Questions are numbered straight through each paper.

### DES — Design
- `DES.brief` — The brief and specifications
- `DES.research` — Research and evaluation
- `DES.idea_generation` — Idea generation
- `DES.modelling` — Modelling
- `DES.graphics` — Graphics and CAD
- `DES.function` — Function
- `DES.performance` — Performance
- `DES.safety` — Safety
- `DES.ergonomics` — Ergonomics
- `DES.aesthetics` — Aesthetics
- `DES.market` — The market
- `DES.people` — People who influence design
- `DES.ipr` — Intellectual property rights

### COM — Materials and manufacture
- `COM.materials` — Materials
- `COM.identification` — Identifying materials
- `COM.processes` — Processes
- `COM.features` — Manufacturing features
- `COM.assembly` — Assembly
- `COM.components` — Standard components
- `COM.production` — Production and planning systems

### IMP — Impact on society, the environment and the world of work
- `IMP.society` — Impact on society and the workforce
- `IMP.environment` — Impact on the environment

### OFF — Old course topics
Not on the current course: content of the CfE Higher (the 2015–2018 papers) that the current specification does not
name. The 2019 and later papers are all on it.
- `OFF.other` — Other topics

Off the course in the CfE papers, in part: accountants and retailers among the people a candidate may describe (2016 Q5,
2018 Q6: the other people on the lists are on the course, so a candidate could answer from them), the marketing
specification (2017 Q2(c), one of its three bullets).

Still on the current course, though they may look old: the two-products question and all its parts; laminated wood's
benefits; die casting, rotational moulding, injection moulding, piercing and blanking, press forming and compression
moulding; draft angles, ribs and webs; standard components' drawbacks; production and planning systems; fully
automated manufacturing and society; presentation methods for a client; open and closed briefs; the product design and
technical specifications; market research and research into a target market's needs; external designers; idea
generation techniques and why they are effective; models and their use; rapid prototyping; technology push and market
pull; planned obsolescence; a product's market share through its life; composite materials; brand image; the
environment's influence on products. A part on one of these is on the course.
