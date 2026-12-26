# Advanced Higher Graphic Communication: classification vocabulary

The course's own vocabulary for the classification: its topics. The fields themselves are defined for every course in
`shared/classification/fields.md`, and the kinds of task are the technologies family's
(`shared/classification/kinds/technologies.md`); `docs/courses/classification.md` says how a course is classified. Use
the codes exactly. The course has no relationships sheet and no skills codes, so a part's relationships and skills are
always empty.

## Topics
A part's topic is the content its marks test (`OWN`, `CAD`, `ILL`, `DRAW`, `BUILD`, `ENG`, `DTP`, `PRINT`, `ANIM`,
`SOC`), and a question's unit is the content unit with most of its marks. The course has no `SKILLS` topics: the
question paper's areas (techniques and practices; interpreting and justifying graphics for their purpose and audience;
the use and impact of graphic technologies; graphics' impact on the environment and society) cut across every topic, and
what the candidate does with a graphic (reads it, describes a process, calculates, judges it, explains, recalls) is the
part's kind.

The marks decide, not the context: every question is set around a product, a building project or a campaign, and its
parts range over the course. A vacuum cleaner's question can carry freeform and surface modelling (`CAD.surface`),
solid modelling (`CAD.modelling`), the symbols a manufacturer needs (`DRAW.standards`) and an FEA test's set-up
(`ENG.simulation`); a dog-grooming brand's carries digital thumbnails (`DTP.techniques`), a raster image traced to
vectors (`DTP.techniques`), colour space and resolution (`PRINT.media`), the protection of its graphics (`OWN.rights`),
offset lithography (`PRINT.methods`), vinyl cutting (`ENG.cadcam`) and its environmental impact (`SOC.impact`).

Modelling. A component or a stage modelled with solid features and edits (extrude, revolve, extrude along a path with a
taper, loft and loft with rails, helix, regular and irregular fillets and chamfers, shell, arrays) is `CAD.modelling`;
with surfaces (a lofted or revolved surface, patch, knit, trim, then thickened or offset to a solid), by morphing or
with polygons (a mesh, an axis of symmetry, nodes, edges and faces edited, converted to a solid; Boolean add, subtract,
intersect and slice) `CAD.surface`; a part that mixes them takes the technique with most of its marks. Top-down and
bottom-up modelling, assembly constraints and a 2D sketch constraint are `CAD.concepts`. The illustration techniques
applied to a model or a scene (mapping, bump mapping, reflection, specularity, volumetrics) and its lighting (area,
spot, point, directional, ambient, IBL, HDRI) are `ILL.techniques`. Depth of field and dynamic effects are
`ILL.techniques` as settings of a rendered scene or an animation's frames, and `DTP.design` as elements of a layout, a
logo or an image's composition (with the rule of thirds, a focal point, the golden ratio).

Technical graphics. The British Standards errors in given technical graphics, tolerances, their purpose and the limits
they allow, and surface finish, datum, centre of mass and functional-tolerance symbols and what each tells a
manufacturer or a model maker are `DRAW.standards`, even when the question frames them for CAD/CAM. A professional's
role, needs and use of a given graphic are `BUILD.users` in the built environment (architects, landscape architects,
interior designers, quantity and building surveyors, town planners, conservation bodies, construction trades,
prospective purchasers, clients) and `ENG.cadcam` in manufacturing and engineering (civil, structural, mechanical,
electronic and electrical engineers, model makers, manufacturers, end users); what a survey shows and why it is needed,
whoever uses it, and a plan's British Standard features and its layers are `BUILD.surveys`. FEA, CFD and mechanical
animations are `ENG.simulation` whatever the product (a bridge, a kayak, a car's ventilation); motion capture is
`ANIM.techniques` even when it analyses a product's use. Preparing a model for 3D printing, CNC or laser and vinyl
cutting, and the model information it needs (volume, centre of mass, model mass, tool paths), is `ENG.cadcam`.

Formats. A format is the topic of its family, whatever it is used for: the technical formats dwg, 3ds, vrml, step, iges,
stl and dxf are `ENG.file_types` (a logo saved as dwg for production, vrml to customise a bike on a website); the DTP
formats jpg, png, bmp, svg, ai, eps and pdf are `DTP.file_types`; the animation formats avi, mov, mpeg, mp4 and gif are
`ANIM.file_types`; .3gp and .wmv, which the current specification does not list, are `OFF.file_types` (a part that sets
one beside a current format takes the current format's topic, and the question is `partial`).

Commercial and visual media. How a given graphic, website, app or animation uses the design elements and principles,
and how a design meets its brief and audience, brand identity, a logo's purpose on each item and consistency across a
suite of graphics are `DTP.design`; thumbnails, visuals, mock-ups and wireframes, the Higher DTP terms in context, a
photograph turned into a solid-colour or vector image, and what is hard to reproduce in vector software are
`DTP.techniques`. Pre-press checks (colour spaces, Pantone, registration and crop marks, bleed, text to vector, a test
print checked) are `PRINT.prepress`; printing technologies, their set-up and their suitability for a specification
`PRINT.methods`; the printing terms (calendaring, duplexing, opacity, paper weight) `PRINT.prepress`; a graphic
replicated across printed and digital media, ppi against dpi, and the factors that working across them raises
`PRINT.media`: colour space and resolution are `PRINT.prepress` when a file is prepared for a printer, `PRINT.media`
when one graphic must serve both printed and digital media. Animation techniques and their set-up, post-editing, and
animation or video against printed instructions are `ANIM.techniques`. Rights, trademarks, watermarks and stock
libraries are `OWN.rights`, Gantt charts `OWN.planning`, whatever the project. Environmental reasons, wherever they
arise (solid ink systems, 3D printing, digital simulation, digital advertising), and digital technologies' wider effect
on society are `SOC.impact`. Higher content the course builds on (DTP terms, the Higher design elements and principles,
3D modelling techniques, raster and vector) is on the course and takes the topic it serves.

Kinds in this course: the family's kinds, a part that fits two taking the kind most of its marks are for, a tie
the first of drawing, reading, procedure, calculation, analysis, explanation and recall. The question paper sets no `drawing`: sketches only support answers.
`reading`: the British Standards errors in technical graphics (2022 Q7(a)); a survey named from its graphic (2019
Q4(a)(i), (iii), (v)); a digital testing method named from a screenshot (2018 Q4(b)(i), 2019 Q5(e)(i)); symbols,
lighting types or illustration techniques identified in a given image, the identification then explained (2022 Q4(a),
Q4(c), 2025 Q3(c)). `procedure`: a component or a stage modelled, staged or not, the morphing stages, constraints, a
sketch constraint, and the set-up of a process: a model made into a 3D print (2016 Q2(a), 2024 Q1(c)), an FEA test (2026
Q3(e)), a motion tween (2019 Q2(a), 2024 Q4(f)), offset lithography (2016 Q3(d), 2026 Q1(e)), a photograph traced to a
solid-colour or vector image (2023 Q1(d), 2026 Q1(b)). `calculation`: tolerance limits (2023 Q3(c)). `analysis`, the
commonest kind with explanation: a given graphic judged against its brief, its audience or a specification (how an
invitation meets its brief, 2022 Q1(a); the design elements in a logo, a webpage or an app; why wide-format printing
suits the pull-up display's specification, 2021 Q2(f); why the artwork guidelines matter, 2022 Q3(c); why a screenshot
printed on glossy ink-jet paper is of limited value, 2023 Q4(c)); how professionals would use the drawings given (2021
Q5(a), 2024 Q5(a)); the design changes a given CFD result suggests (2023 Q3(e)). `explanation`: the general why and how:
the advantages and disadvantages of motion capture, stop frame animation, stock libraries or a file format, why
companies protect their rights, a survey's purpose, how FEA and CFD support a design, how a Gantt chart keeps a project
on track, the environmental impact of printing. `recall`: a file format, a printing process or two digital testing
methods named (2016 Q2(c), 2018 Q1(b), 2019 Q2(b), Q3(c), Q3(g)(i)).

The current course is the Advanced Higher specification in its version 4.0 (September 2026, valid from session 2026–27),
which added supporting detail to most topics, moved polygons from computer-aided illustration to CAD, listed the file
types under desktop publishing and animation, and removed "blending" and the .3gp format; the 2021–2026 papers were set
for version 3.0 (August 2019), the same content otherwise. Its question paper has one section of structured,
context-based questions, "some of which integrate content from across the course": 90 marks in 2 hours 30 minutes
(2024–2026), about 30% of them 'A' type and 50% 'C' type, sampling techniques and practices (21–25 marks), interpreting
and justifying graphic communication for its purpose and audience (35–43), the use and impact of graphic communication
technology (18–23) and graphic communication's impact on the environment and society (9–14). The 2021 resource paper and
the modified 2022 and 2023 papers had 80 marks in 2 hours and sampled no environment and society. The 2016, 2018 and
2019 papers (80 marks in 2 hours; 2016's in two sections of 50 and 30 marks) were set for the first Curriculum for
Excellence Advanced Higher: as far as they test it, their content is on the current course, but for two video formats.

### OWN — Graphic ownership and project planning
- `OWN.rights` — Rights and sourced graphics
- `OWN.planning` — Project planning

### CAD — Computer-aided design
- `CAD.modelling` — Solid modelling
- `CAD.surface` — Surface and freeform modelling
- `CAD.concepts` — Modelling methods and 2D CAD

### ILL — Computer-aided illustration
- `ILL.techniques` — Illustration and lighting

### DRAW — Drawing standards and conventions
- `DRAW.standards` — Drawing standards

### BUILD — Built environment
- `BUILD.users` — Built environment creators and users
- `BUILD.surveys` — Surveys and planning drawings

### ENG — Manufacturing and engineering
- `ENG.cadcam` — Engineering and CAD/CAM
- `ENG.simulation` — Simulation and digital testing
- `ENG.file_types` — Technical file formats

### DTP — Commercial and visual media: design and desktop publishing
- `DTP.design` — Design principles and branding
- `DTP.techniques` — DTP planning and techniques
- `DTP.file_types` — DTP file types

### PRINT — Print and digital media
- `PRINT.prepress` — Pre-press and printing terms
- `PRINT.methods` — Printing technologies
- `PRINT.media` — Printed and digital media

### ANIM — Animation
- `ANIM.techniques` — Animation and editing
- `ANIM.file_types` — Animation file types

### SOC — Environment and society
- `SOC.impact` — Social and environmental impact

### OFF — Old course topics
Not on the current course: content the papers tested that the current specification (version 4.0) does not have, in the
first CfE Advanced Higher papers (2016, 2018, 2019) and, for the .3gp format removed in 2026, in the 2021–2026 papers
too.
- `OFF.file_types` — Video formats

Off the course: .3gp and .wmv for an accessible website (2019 Q5(c)(i)), the advantage of .3gp beside .mpeg's (2022
Q3(e)), .3gp for social media adverts (2025 Q6(c)), .3gp beside .avi for playback on devices (2026 Q5(d)).

Still on the current course, though they may look old: the 3P's and graphics for a housing developer, a house buyer,
construction trades and a sales team (2016 Q1(a), Q1(d)); a 3D printed scale model and an animated fly-through and the
lighting that corrects it (2016 Q1(b), Q1(f)–(g), Q2(a)–(b)); VRML (2016 Q2(f)–(g), 2018 Q4(d), 2019 Q5(c)(ii)); exact
colour matches, paper changes and offset lithography (2016 Q3(b)–(d)); intellectual property and the registered trade
mark (2016 Q4(b), 2018 Q2(c)); "the most efficient and economical way" of modelling (2016 Q5); motion capture, motion
tweening and transitions (2018 Q1(a), 2019 Q2(a)); artist's impressions against British Standards site plans,
underground surveys and a planning chart changed by a discovery (2018 Q3); CFD simulating the spread of fire (2018
Q4(c)); model manipulation and tolerances before 3D printing (2018 Q5(b)(ii)); datum faces (2019 Q1(b)(ii)); a website's
wireframe (2019 Q5(a), a planning strategy); the architectural technician's use of a preliminary graphic (2019
Q4(b)(ii), a professional the specification lists for the project). A part on one of these is on the course.
