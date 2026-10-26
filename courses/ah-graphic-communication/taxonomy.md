# Advanced Higher Graphic Communication: classification vocabulary

The course's own vocabulary for the classification: its topics, and what routine and challenging look like in it. The
fields themselves are defined for every course in `shared/classification/fields.md`, and the kinds of task are the
technologies family's (`shared/classification/kinds/technologies.md`); `docs/courses/classification.md` says how a
course is classified. Use the codes exactly. The course has no relationships sheet and no skills codes, so a part's
relationships and skills are always empty.

## Topics
A part's topic is the content its marks test (`OWN`, `CAD`, `ILL`, `DRAW`, `BUILD`, `ENG`, `DTP`, `PRINT`, `ANIM`,
`SOC`), and a question's unit is the content unit with most of its marks. The course has no `SKILLS` topics: the
question paper's areas (techniques and practices; interpreting and justifying graphics for their purpose and audience;
the use and impact of graphic technologies; graphics' impact on the environment and society) cut across every topic,
what the candidate does with a graphic (reads it, describes a process, calculates, judges it, explains, recalls) is the
part's kind, and planning a solution of one's own is what the routine label measures.

The marks decide, not the context: every question is set around a product, a building project or a campaign, and its
parts range over the course. A vacuum cleaner's question can carry freeform modelling (`CAD.freeform`), surface
modelling (`CAD.surface`), solid modelling (`CAD.modelling`), the symbols a manufacturer needs (`DRAW.conventions`) and
an FEA test's set-up (`ENG.simulation`); a dog-grooming brand's carries digital thumbnails (`DTP.planning`), a raster
image traced to vectors (`DTP.techniques`), colour space and resolution (`PRINT.media`), the protection of its graphics
(`OWN.rights`), offset lithography (`PRINT.methods`), vinyl cutting (`ENG.cadcam`) and its environmental impact
(`SOC.environment`).

Modelling. A component or a stage modelled with solid features and edits (extrude, revolve, extrude along a path with a
taper, loft and loft with rails, helix, regular and irregular fillets and chamfers, shell, arrays) is `CAD.modelling`;
with surfaces (a lofted or revolved surface, patch, knit, trim, then thickened or offset to a solid) `CAD.surface`; by
morphing or with polygons (a mesh, an axis of symmetry, nodes, edges and faces edited, converted to a solid; Boolean
add, subtract, intersect and slice) `CAD.freeform`; a part that mixes them takes the technique with most of its marks.
Top-down and bottom-up modelling are `CAD.concepts`, assembly constraints `CAD.assembly`, a 2D sketch constraint
`CAD.tools`. The illustration techniques applied to a model or a scene (mapping, bump mapping, reflection, specularity,
volumetrics) are `ILL.techniques`, its lighting (area, spot, point, directional, ambient, IBL, HDRI) `ILL.lighting`.
Depth of field and dynamic effects are `ILL.techniques` as settings of a rendered scene or an animation's frames, and
`DTP.design` as elements of a layout, a logo or an image's composition (with the rule of thirds, a focal point, the
golden ratio).

Technical graphics. The British Standards errors in given technical graphics are `DRAW.checking`; tolerances, their
purpose and the limits they allow `DRAW.tolerances`; surface finish, datum, centre of mass and functional-tolerance
symbols and what each tells a manufacturer or a model maker `DRAW.conventions`, even when the question frames them for
CAD/CAM. A professional's role, needs and use of a given graphic are `BUILD.users` in the built environment (architects,
landscape architects, interior designers, quantity and building surveyors, town planners, conservation bodies,
construction trades, prospective purchasers, clients) and `ENG.users` in manufacturing and engineering (civil,
structural, mechanical, electronic and electrical engineers, model makers, manufacturers, end users); what a survey
shows and why it is needed is `BUILD.surveys` whoever uses it; a plan's British Standard features and its layers are
`BUILD.plans`. FEA, CFD and mechanical animations are `ENG.simulation` whatever the product (a bridge, a kayak, a car's
ventilation); motion capture is `ANIM.techniques` even when it analyses a product's use. Preparing a model for 3D
printing, CNC or laser and vinyl cutting, and the model information it needs (volume, centre of mass, model mass, tool
paths), is `ENG.cadcam`.

Formats. A format is the topic of its family, whatever it is used for: the technical formats dwg, 3ds, vrml, step, iges,
stl and dxf are `ENG.file_types` (a logo saved as dwg for production, vrml to customise a bike on a website); the DTP
formats jpg, png, bmp, svg, ai, eps and pdf are `DTP.file_types`; the animation formats avi, mov, mpeg, mp4 and gif are
`ANIM.file_types`; .3gp and .wmv, which the current specification does not list, are `OFF.file_types` (a part that sets
one beside a current format takes the current format's topic, and the question is `partial`).

Commercial and visual media. How a given graphic, website, app or animation uses the design elements and principles, and
how a design meets its brief and audience, are `DTP.design`; brand identity, a logo's purpose on each item and
consistency across a suite of graphics `DTP.branding`; thumbnails, visuals, mock-ups and wireframes `DTP.planning`; the
Higher DTP terms in context, a photograph turned into a solid-colour or vector image, and what is hard to reproduce in
vector software `DTP.techniques`. Pre-press checks (colour spaces, Pantone, registration and crop marks, bleed, text to
vector, a test print checked) are `PRINT.prepress`; printing technologies, their set-up and their suitability for a
specification `PRINT.methods`; the printing terms (calendaring, duplexing, opacity, paper weight) `PRINT.terms`; a
graphic replicated across printed and digital media, ppi against dpi, and the factors that working across them raises
`PRINT.media`: colour space and resolution are `PRINT.prepress` when a file is prepared for a printer, `PRINT.media`
when one graphic must serve both printed and digital media. Animation techniques and their set-up are `ANIM.techniques`,
post-editing `ANIM.editing`, animation or video against printed instructions `ANIM.uses`. Rights, trademarks and
watermarks are `OWN.rights`, stock libraries `OWN.stock`, Gantt charts `OWN.planning`, whatever the project.
Environmental reasons are `SOC.environment` wherever they arise (solid ink systems, 3D printing, digital simulation,
digital advertising); digital technologies' wider effect on society `SOC.society`. Higher content the course builds on
(DTP terms, the Higher design elements and principles, 3D modelling techniques, raster and vector) is on the course and
takes the topic it serves.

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
- `OWN.rights` — Intellectual property (intellectual property, digital rights management, copyright, trademarks and the registered trade mark symbol, registered designs and watermarks: why a company protects its graphics, logos and brand, reputation management and payment)
- `OWN.stock` — Stock libraries and sourced graphics (online stock libraries and stock sharing libraries of images, textures and models: their advantages and disadvantages to designers; graphics made in-house, modelled, scanned from sketches or sourced, compared)
- `OWN.planning` — Project planning (Gantt charts and other planning charts: time, resources and equipment allocated, key activities, sub-tasks and intermediate targets with their dates, the plan reviewed and updated, the effect of a delay or a discovery on the plan and its resources, personnel and sub-contractors managed)

### CAD — Computer-aided design
- `CAD.modelling` — Solid modelling (Higher's features and edits with Advanced Higher's: extrusion along a path, a sweep, with a taper; regular and irregular, variable, fillets and chamfers with their start and end values; lofting and lofting with rails; helices with their pitch, revolutions and taper; arrays: a component or a stage modelled from its technical graphics with their dimensions, in the most efficient way)
- `CAD.surface` — Surface modelling (lofted, revolved, boundary or patch surfaces, stitched or knitted, trimmed to intersect or subtracted, then thickened or offset to a solid rather than shelled; why surface modelling suits thin-walled and complex forms, and the edits it allows)
- `CAD.freeform` — Freeform modelling and polygons (morphing: a freeform mesh of a stated size applied, an axis of symmetry, nodes, edges and faces edited, the form converted to a solid; why it suits organic forms and animated characters; polygons in 3D graphics and the Boolean functions add, subtract, intersect and slice)
- `CAD.concepts` — Top-down and bottom-up modelling (top-down modelling to produce or edit components within sub-assemblies and assemblies, geometry projected from one part to fit another: how it supports given components; bottom-up modelling)
- `CAD.assembly` — Assembly (the constraints that assemble components)
- `CAD.tools` — 2D CAD (2D sketch constraints such as tangency, standard 2D commands, import and export)

### ILL — Computer-aided illustration
- `ILL.techniques` — Illustration techniques (material mapping, texture mapping and its scale, bump mapping, reflection, specularity, ambience, depth of field, volumetrics and dynamic effects in rendered illustrations, sited environments, games and animated films: named, identified in an image, how each adds realism; what rendered images tell a target market)
- `ILL.lighting` — Lighting (ambient, area, spot, point and directional lighting, image-based lighting (IBL) and high dynamic range imaging (HDRI): named, identified in an image, why each is used; lighting changed to correct a scene)

### DRAW — Drawing standards and conventions
- `DRAW.checking` — British Standards errors (the errors in given technical graphics against the British Standards: line types, view labels, symbols, tolerances, not in-house matters such as text size)
- `DRAW.views` — Views and sections (view types; full, half, part, removed, revolved and stepped sections, cut-aways and hatching; scale, detail, layout and layering in technical graphics; developments and what they show an audience)
- `DRAW.tolerances` — Tolerances (general and specific tolerances, functional tolerances and why applied, two tolerances' different functions, the limits of a size worked out with a feature's and the drawing's general tolerance)
- `DRAW.conventions` — Symbols and conventions (surface finish symbols, datum faces and features, the centre of mass symbol, tolerance symbols: what each tells a manufacturer or a model maker, and why it matters for CAD/CAM)

### BUILD — Built environment
- `BUILD.users` — Creators and users in the built environment (designers, architects, landscape architects, conservation bodies, building surveyors, quantity surveyors, town planners, interior designers, construction trades, prospective purchasers and clients, and those listed for the project: their roles and needs, how each uses a given graphic, why each is needed on a project)
- `BUILD.plans` — Planning drawings (location, site and floor plans to British Standards against artist's impressions, the features each shows, the layers added for electrical, plumbing and other services, how a plan's information is used)
- `BUILD.surveys` — Surveys (topographical: contours, slope aspect, natural land features; underground: previous land use, land composition, depth of substrate; drainage: storm and foul water; feature: hard landscaping such as paving, seating and lighting: named from a graphic, why each is needed for a project)

### ENG — Manufacturing and engineering
- `ENG.users` — Creators and users in manufacturing and engineering (manufacturing, civil, structural, mechanical, electronic and electrical engineers, model makers, manufacturers, end users and clients: their roles and needs, how each supports a design)
- `ENG.simulation` — Simulation and digital testing (finite element analysis and computational fluid dynamics: what each predicts, the key stages of setting a test up, materials, constraints or fixing points, loads, static or dynamic analysis, fluids, flow and environmental conditions, scale of units; results analysed to change a design; factors that affect a test; digital simulation against physical testing; mechanical animations)
- `ENG.cadcam` — CAD/CAM (2D vectors for laser and vinyl cutting; 3D models prepared for 3D printing and CNC machining: set-up, orientation, supports or scaffolding, model manipulation and tolerances; model information: tool paths, volume, centre of mass and model mass, and how each makes production succeed; a model made into a 3D print; a 3D printed model's benefits to designers and manufacturers)
- `ENG.file_types` — Technical file formats (dwg; 3ds; vrml for interactive 3D viewing, tours and customisation; step and iges to move models between software; stl for 3D printing, and why other formats are converted to it; dxf for cutting and CAD drawings: why a format suits a use)

### DTP — Commercial and visual media: design and desktop publishing
- `DTP.design` — Design elements and principles (Higher's with Advanced Higher's: pace, focal point, silhouettes, the golden ratio, the rule of thirds, dynamic effects, radial balance and negative space, which is not white space: how they are used in given graphics, websites, apps and animations and what they achieve for the audience; how a design meets its brief; a company's graphics judged for their target market and colour)
- `DTP.branding` — Branding and logos (brand identity and its consistency across a suite of graphics and media, why logos use simple shapes and solid fills, the purpose of a logo on each item, the similarities that link a group's logos)
- `DTP.planning` — Planning strategies (thumbnails, digital thumbnails, visuals, mock-ups and wireframes: their purpose and the advantages of producing them digitally)
- `DTP.techniques` — DTP techniques (Higher's DTP terms and techniques in context; a photograph converted to a solid-colour fill or traced to a vector graphic; features hard to reproduce with vector software)
- `DTP.file_types` — DTP file types (the raster formats jpg, png and bmp and the vector formats svg, ai and eps: why each is used for a photograph, a logo, a background or online; raster against vector; the role of PDFs)

### PRINT — Print and digital media
- `PRINT.prepress` — Pre-press (the quality checks before printing: CMYK and RGB colour spaces and conversion, Pantone references and exact colour matches, registration marks, bleed, resolution in dpi and ppi, crop marks, artwork and font checks, text converted to vector, colour calibration; the issues across different printed items and substrates; a test print or a proof checked; artwork guidelines)
- `PRINT.methods` — Printing technologies (laser, ink-jet, solid ink, wide-format and screen printing and offset lithography: their set-up and process, why one suits a job and its specification or does not)
- `PRINT.terms` — Printing terminology (edge to edge, bleed, gutter, colour calibration, densitometer, photo reduction, calendaring for glossy prints, paper weights, paper opacity, duplexing and camera ready copy: why each matters for an item)
- `PRINT.media` — Printed and digital media (a graphic or a logo replicated across printed and digital media: colour space, ppi against dpi, resolution, file types, sizes and formats; the factors that working across them raises; a website planned for screen sizes and orientations; internet-based and digital media against print for a company)

### ANIM — Animation
- `ANIM.techniques` — Animation techniques (motion capture, stop-frame and motion tweening: their set-up requirements, advantages and disadvantages, why one suits an application; key frames; motion capture used to analyse a product's use)
- `ANIM.editing` — Post-editing (transitions such as blend, fade, zoom and dissolve, text overlays such as subtitles and captions, picture overlays, speed changes, trimming, filters and visual effects: how they would enhance a given video or animation)
- `ANIM.file_types` — Animation file types (avi, mov, mpeg and mp4 and gif: their advantages and disadvantages for playback, devices and sharing)
- `ANIM.uses` — Animation and video in use (animations and videos against printed instructions or safety information: their advantages to users and their disadvantages to companies)

### SOC — Environment and society
- `SOC.environment` — Environmental impact (the environmental footprint of graphics technologies and printing: sources, supply chains and disposal, recycled and biodegradable substrates, solvent-free and natural inks, solid ink systems, efficient pre-press, energy-efficient and renewable systems, digital displays and online sources instead of print; the environmental outcomes of 3D printing, CAD/CAM and digital simulation; digital advertising's advantages and disadvantages for the environment)
- `SOC.society` — Impact on society (how digital technologies and graphics affect society: digital systems such as VRML tours, internet-based graphics, a company's public image, advertising's social responsibilities)

### OFF — Off-spec (older courses)
Not on the current course: content the papers tested that the current specification (version 4.0) does not have, in the
first CfE Advanced Higher papers (2016, 2018, 2019) and, for the .3gp format removed in 2026, in the 2021–2026 papers
too.
- `OFF.file_types` — Video formats the current course does not list (.3gp, removed from the specification in 2026; .wmv)
- `OFF.other` — Anything else not on the current course (the question's note says what)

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

## Routine or non-routine — in Advanced Higher Graphic Communication
The three Graphic Communication courses (National 5, Higher, Advanced Higher) apply one principle, the bank's rule in
`fields.md`. Whatever a kind of question needs every time it is set is routine, and a learnt answer is routine however
demanding it is to learn: a drawing standard, a view, a CAD technique, a DTP technique, a design element or principle, a
colour or a learnt account applied as the course practises it, in the question's context, is routine however many marks
the part carries and however many candidates lose marks on it, as a long calculation the question leads the candidate
through is routine in the sciences. Choosing the correct view, section, true shape, development or pictorial, finding a
drawing's errors, naming the feature, tool or technique shown between stages, describing one stage, an assembly or a
component the question breaks down, and describing how a designer used a design element in a given layout are all
routine. A part is non-routine when the candidate must plan for themselves what the course does not set out as a whole:
the higher-tariff 3D CAD modelling question, a whole component of several features and edits described from its drawings
for 5 marks or more, with no stages pictured and no technique named, so that the candidate decides which features build
it, in what order and where each sits, reading or working out its sizes across the views; an unseen spatial or visual
problem whose method the course does not teach; an interpretation of a given graphic that no practised reading gives; a
judgement weighing several effects, reasoned from the scenario. An explanation of learnt content stays routine, applied
to the question's context or not. Where a report states a part's intent, it decides: a part it calls an 'A'
discriminator or an 'A'-level question, designed or intended to be challenging, or an unseen task is non-routine; a part
it calls a 'C' discriminator or a 'C'-level question, or designed to be accessible, is routine. That a part proved more
or less demanding than expected, that few candidates gain its full marks, or that it sets a new context does not by
itself decide: every question sets one.

Advanced Higher's practised tasks are the specification's, applied to each question's audience and context: the roles
and needs of the professionals it lists and what each takes from a graphic; surveys and planning drawings; FEA and CFD
set up and their results used; models prepared for CAD/CAM and the formats each process needs; solid, surface and
freeform modelling; illustration and lighting techniques; tolerances, surface finishes and datums; the Advanced Higher
design elements and principles and branding; pre-press, printing technologies and terms; animation techniques,
post-editing and formats; rights, stock libraries and Gantt charts; environmental and social impact. The specification
puts about 30% of the question paper's marks at 'A' type and about 50% at 'C' type, without saying where. The reports
name one part's intended grade: 2022 Q6(a)–(b), "designed to be a 'C' discriminator question", routine. They name parts
more demanding than expected (2022 Q3(c), Q4(b), Q6(a)–(b), Q7(b); 2024 Q4(a), Q4(c); 2026 Q2(c), Q5(a)), and these are
labelled by the principle: the explanations and the named techniques routine, 2024's two unstaged models non-routine.
Most of the 'A' marks sit inside long tasks the course practises (eight illustration and lighting techniques for films
and games, 2025 Q2(b); four professionals' parts in an extension, 2024 Q5(a); an eight-mark fan blade whose techniques
the question names, 2023 Q3(d); the artwork guidelines' importance, 2022 Q3(c)), which stay routine. Advanced Higher
draws the line as National 5 and Higher do: a modelling description of 5 marks or more that leaves the plan to the
candidate is non-routine; one that pictures its stages ("The images for each stage show what the component will look
like at the end of the modelling stage", 2026 Q3(a)–(c); 2025 Q3(a); the morphing stages of 2022 Q2(b) and 2024 Q4(b)),
names its techniques ("You must include the terms 'tangent constraint', 'mirror' and 'shell'", 2019 Q1(c); "You must
refer to loft, offset thickness, and irregular fillet", 2023 Q3(d)) or asks for one feature is routine. This gives about
a twelfth of the marks: two such parts in 2016, 2021 and 2024 (13 to 15 marks), one in 2018, 2019 and 2022 (5 to 8),
none in 2023, 2025 and 2026, whose modelling questions picture their stages or name their techniques.

Routine (`true`): the course's practised tasks, applied in the question's context. Whatever a kind of question needs
every time it is set is routine, even when the question does not point it out and many candidates miss it.
- Professionals and the built environment, however many marks: the roles of professionals and how each uses a given
  graphic (2016 Q1(a), Q1(d), 2018 Q3(b)(ii), Q3(c)(ii)–(iii), 2019 Q4(b), 2021 Q5(a), twelve marks, 2023 Q6(b), 2024
  Q5(a), 2025 Q5(a), 2026 Q4(a), Q4(c)); surveys named and why each is needed (2016 Q1(c), 2018 Q3(c)(i), 2019 Q4(a),
  2022 Q5(b), 2023 Q6(a), 2025 Q5(c)–(d), 2026 Q4(b)); British Standards plans against artist's impressions, and layers
  (2018 Q3(a)–(b)(i), 2023 Q6(c)).
- Technical graphics: FEA and CFD, their set-up, uses and results in the question's product (2016 Q2(c)–(d), 2018
  Q4(b)–(c), 2019 Q5(e), 2021 Q3(e), 2022 Q5(a), Q7(c)(i), 2023 Q3(e), 2024 Q1(a)–(b), 2025 Q5(b), 2026 Q2(a)–(b),
  Q3(e)); 3D printing and CAD/CAM, their set-up and model information (2016 Q2(a)–(b), 2018 Q5(b), 2023 Q2(b), 2024
  Q1(c), 2026 Q1(f)); technical formats (2018 Q1(f), Q4(d), Q5(b)(i), 2021 Q2(d), 2023 Q2(a), Q3(a), 2025 Q1(d), Q4(b));
  British Standards errors, symbols and tolerances explained, and tolerance limits worked out (2019 Q1(b), 2021 Q3(d),
  2022 Q7(a), 2023 Q3(b)–(c), 2024 Q1(e), 2025 Q3(c)–(d), 2026 Q3(d)).
- Modelling the question leads or keeps short: stages pictured (2022 Q2(b), 2024 Q4(b), 2025 Q3(a), 2026 Q3(a)–(c));
  techniques named (2019 Q1(c), 2023 Q3(d)); a single component of 4 marks or fewer, a sketch constraint or an irregular
  fillet (2016 Q5(b), 2018 Q5(c), 2022 Q7(b)(i)–(ii)); assembly constraints (2016 Q5(d)); top-down and bottom-up
  modelling (2019 Q1(a), 2021 Q3(c), 2025 Q3(b)(i)); freeform, polygon and surface modelling explained (2021 Q1(b), 2025
  Q2(c), Q3(b)(ii), 2026 Q2(c), "more demanding than anticipated").
- Illustration: techniques and lighting named, identified in an image or described, however many (2016 Q1(g)–(h), Q2(e),
  2018 Q4(a), eight marks, 2021 Q1(c), 2022 Q4(a)–(c), 2023 Q2(c), 2024 Q2(e)–(f), 2025 Q2(b), eight marks, 2026
  Q2(d)(i)).
- Commercial graphics judged with the design elements and principles, however many marks: a brand, a logo, a leaflet, a
  webpage, an app, an animation (2016 Q4(a), Q4(c), 2018 Q1(e), Q2(a)–(b), Q2(e), 2019 Q3(a), Q5(b), Q5(d), 2021 Q4(a),
  2022 Q1(a), Q6(a)–(c), 2023 Q1(a)–(b), Q5(c), 2024 Q2(a)–(b), Q3(g), 2025 Q1(a), Q1(c), Q1(e), Q4(d), Q6(b), 2026
  Q2(d)(ii), Q5(b)–(c)); DTP formats (2016 Q3(a), 2018 Q1(g), 2019 Q3(b)–(c), 2021 Q2(c), 2023 Q5(b), 2024 Q3(e), 2025
  Q1(b)); thumbnails and wireframes (2019 Q5(a), 2026 Q1(a)); images converted to solid fills or vectors (2023 Q1(d),
  2026 Q1(b)).
- Print and digital media: pre-press, printing methods and terms for a job's specification (2016 Q3(b)–(d), 2018 Q1(c),
  2019 Q3(e), Q3(g), 2021 Q2(e)–(g), Q4(b), 2022 Q1(b), Q3(c)–(d), 2023 Q4(a)–(c), 2024 Q2(d), 2025 Q4(a), 2026 Q1(c),
  Q1(e)); a logo or a design across printed and digital media (2018 Q2(d), 2021 Q2(a)–(b), 2022 Q3(b), 2023 Q1(c), 2024
  Q3(c), 2025 Q1(f)).
- Animation: techniques, set-up and post-editing (2016 Q1(f), 2018 Q1(a), 2019 Q2(a), 2021 Q4(d), 2022 Q5(c), Q6(d),
  Q7(c)(ii), 2023 Q5(a), Q5(d), 2024 Q3(a)–(b), Q4(f), 2025 Q2(a), 2026 Q5(a), "more demanding than anticipated");
  formats (2018 Q1(b), 2019 Q2(b), 2021 Q4(c), 2023 Q3(g), 2024 Q4(d)); animation against print (2019 Q2(c), 2023 Q3(f),
  2024 Q4(e)).
- Ownership, planning and impact: rights (2016 Q4(b), 2018 Q2(c), 2019 Q3(f), 2024 Q2(c), 2025 Q1(g), 2026 Q1(d)), stock
  libraries and sourcing methods (2019 Q3(d), 2021 Q1(a), 2024 Q3(d), 2025 Q6(a)), Gantt charts, a discovery's effect on
  the plan included (2018 Q3(d), 2024 Q5(b), 2025 Q6(d)), environmental and social impact (2016 Q1(b), Q1(e), 2018
  Q1(d), 2024 Q1(d), Q6, 2025 Q4(c), 2026 Q1(g), Q2(b), Q4(d)).

Non-routine (`false`): the part asks for more than a practised task applied.
- The higher-tariff modelling description, a whole component of 5 marks or more whose plan is the candidate's: the
  jockey wheel's components "in the most efficient and economical way" (2016 Q5(a), Q5(c)), the cafetiere's frame (2018
  Q5(a)), the egg timer's supporting leg (2019 Q1(d)), the pepper grinder's bottle and cap (2021 Q3(a)–(b)), the
  reusable cup's straw (2022 Q2(a), "most candidates did not gain marks on the detailing of the horizontal profile
  path"), the siphon's stand and beaker (2024 Q4(a), Q4(c), "more demanding than expected"; for the beaker, "most
  candidates did not use the correct surface-modelling techniques").
- An interpretation of given graphics that no practised reading gives, or a judgement weighing several effects reasoned
  from the scenario, beyond the learnt advantages, disadvantages and uses: rare in these papers. A part is not one
  because it integrates content from across the course, names an unfamiliar professional's task, or sets a new product.
- Their familiar versions stay routine: a staged model, a model whose techniques the question names, a professional's
  use of a drawing, an FEA or CFD test applied to the product, a format justified, a print method for a specification.

The older course: a part is judged against the course it was set for. The CfE Advanced Higher (2016–2019) set the same
kinds of task in 80 marks; its .3gp and .wmv formats (2019 Q5(c)(i)) were routine for it. For a part these lists leave
borderline, the reports (2022–2026) find that most or many candidates manage FEA, CFD in general, 3D printing set-up,
illustration techniques, motion capture and tweening in general, stop frame animation, rights, stock libraries, Gantt
charts, branding, focal points, offset lithography for a given specification and the common file types; only some or a
few manage, year after year, the Advanced Higher depth of a learnt topic (surface and freeform terms, negative space,
radial balance, the golden ratio, pace, HDRI, volumetrics, calendaring, ppi against dpi, surface finish symbols,
tolerances) and the full marks of the higher-tariff modelling descriptions. A practised task done in context is not
borderline: it is routine, though some went badly in a year (CFD for a car's ventilation, 2026 Q2(a); motion tweening,
2026 Q5(a)).

## Challenging — in Advanced Higher Graphic Communication
Most of the parts the reports find challenging are routine tasks taken to Advanced Higher depth or tied to the
question's context (a format's specific advantages, a printing method's process, surface and freeform modelling terms,
the Advanced Higher design principles, a survey's or a professional's precise role), and the higher-tariff modelling
descriptions are often challenging for their full marks. The reports (2022–2026; courses/ah-graphic-communication/
reports/; 2026's is Qualifications Scotland's) comment part by part on the question paper, and on the project. They
define "most" as over 70% (70% or more from 2025), "many" 50–69%, "some" 25–49%, "a few" under 25%. "Many candidates did
not …" and "most candidates did not …" mean fewer than half managed the part. For a part of several marks, judge the
share of its marks a typical candidate gains: "many candidates accessed 4 out of 8 marks", none full (2022 Q3(c)), is
challenging; "most candidates gained at least 1 mark" of 2 (2025 Q1(b)) is not; "many candidates were not able achieve
above 4 marks" of 8 (2025 Q2(b)) is. A part they do not name is left to its kind. The marking instructions print no item
statistics, and no report before 2022 was to hand: the labels of 2016–2021 rest on the kinds below. The reports' steady
complaint: answers that state a fact without relating it to the question's context ("a generic list of answers or facts
about a topic", 2025), Higher or National 5 knowledge where Advanced Higher content is asked (2023, 2026), and 'explain'
answers without depth.

Not challenging (`false`): what most or many candidates manage, year after year.
- Simulation and CAD/CAM: FEA (2022 Q5(a), 2024 Q1(a): most; 2026 Q3(e): most scored highly), CFD in general (2023:
  "very well"; 2024 Q1(b): most), digital testing's design changes (2023 Q3(e): most), 3D printing set-up (2024 Q1(c):
  most), the format for laser cutting (2023 Q3(a): most).
- Professionals and surveys: the professionals in an extension (2024 Q5(a): most), engineers' roles (2025 Q5(a):
  strong), interior designers (2026 Q4(c): many), topographical surveys (2022 Q5(b): most), underground surveys (2023
  Q6(a): most 2 marks; 2026 Q4(b)(i), with drainage (ii): many).
- Design and branding: an invitation against its brief (2022 Q1(a): most), branding and a logo's purpose (2023 Q1(a):
  most), a logo across media and digital rights (2025 Q1(f)–(g): "variations of these questions have been asked in
  previous years. Most candidates continue to give strong responses"), focal points (2024 Q2(b)(i): most), depth of
  field and the rule of thirds understood (2025 Q1(c)), dynamic effects (2025 Q1(e): well; 2026 Q2(d)(ii): most full
  marks).
- Illustration: bump and texture mapping recognised (2022 Q4(a): most; 2023 Q2(c), bump mapping: most 2 of 2),
  illustration techniques described (2024 Q2(e): most).
- Ownership and planning: intellectual property (2024 Q2(c): most), digital rights management (2026 Q1(d): most), stock
  libraries (2024 Q3(d): most), Gantt charts' use and review (2024 Q5(b): most).
- Print and media: offset lithography for a given specification (2023 Q4(b): most), paper opacity (2024 Q2(d): most),
  printed and digital media's factors (2023 Q1(c): most, many 4 of 6), an image converted and edited (2023 Q1(d): most),
  text to vector's scalability (2026 Q1(c)(ii): most), colour space and resolution (2026 Q1(c)(i), (iii): many), digital
  against printed advertising for the environment (2025 Q4(c): most).
- Animation and formats: motion tweening's advantages (2022 Q5(c): most), motion capture against tweening (2023 Q5(a):
  most), stop frame animation (2024 Q3(a)–(b): most), animation against printed instructions (2024 Q4(e): most), motion
  capture (2025 Q2(a): "a significant improvement"); .ai (2024 Q3(e): most), .mpeg (2024 Q4(d): most), vrml (2025 Q1(d):
  most; 2026 Q4(d): many near full).
- Modelling, staged or of the familiar kinds: solid modelling (2023 Q3(d): most answered well), freeform stages (2026
  Q3(a): many), a helix (2022 Q2(a): "mainly done well").

Challenging (`true`): the kinds of task the reports find only some or a few candidates manage, year after year.
- Surface and freeform modelling in their own terms: a surface thickened, not a solid shelled (2024 Q4(c): most modelled
  a solid and shelled it; 2026 Q3(b): some shelled; 2023 Q3(d): surface terms missed); surface modelling's suitability
  (2025 Q3(b)(ii): very few the maximum); the mesh and its size, symmetry, nodes, edges and faces, conversion to a solid
  (2022 Q2(b): very few said "mesh"; 2024 Q4(b): most did not; 2025 Q2(c): few beyond one mark); polygons (2026 Q2(c):
  most one of two).
- Unstaged solid modelling's details: a path and its dimensions, pitch, taper and the axis's distance (2022 Q2(a)), an
  extrusion along a path with a taper rather than a loft, a 2 mm gap (2024 Q4(a): many), revolve rather than loft (2023
  Q3(d): some), an irregular fillet's start and end and a 2D sketch constraint rather than a 3D fillet (2022
  Q7(b)(i)–(ii): not strong); top-down modelling for a given component, not in general (2025 Q3(b)(i): only a few).
- British Standards at Advanced Higher depth: errors that are British Standards, not in-house matters (2022 Q7(a):
  many), surface finish symbols (2023 Q3(b), 2024 Q1(e): many did not), symbols' relevance to the model (2025 Q3(c)),
  tolerances' functions and limits (2023 Q3(c): very few, missing the general ±0.01; 2025 Q3(d): poorly by most).
- The Advanced Higher design principles in a given graphic: negative space, not white space (2023 Q1(b): very few; 2024
  Q2(b)(ii)–(iii): many), radial balance (2022 Q6(c)(i): poor), the golden ratio explained (2024 Q2(a): many did not;
  2026 Q5(c): most did not), pace (2026 Q5(b): many did not), depth of field told from dynamic effects (2023 Q5(c):
  most), silhouettes beyond clarity (2025 Q6(b)); the item the question names, not the whole screen, and why rather than
  how (2022 Q6(a)–(b)).
- Illustration and lighting at depth: HDRI (2022 Q4(b): few 2 marks), volumetrics and image-based lighting (2023 Q2(c):
  many did not), lighting types named correctly (2024 Q2(f): some did not), IBL and specularity in an image (2026
  Q2(d)(i): some found it challenging), eight techniques for films and games (2025 Q2(b): many not above 4 of 8).
- Print at depth: calendaring and duplexing (2022 Q1(b): many did not know), ppi against dpi (2022 Q3(b): only a few
  full marks), artwork guidelines related to the company (2022 Q3(c): no full marks), screen printing's suitability
  (2022 Q3(d): some; 2025 Q4(a): many reworded the question), colour space, bleed and dpi to Advanced Higher standard
  (2023 Q4(a): many did not), a test print's function and printing methods told apart (2023 Q4(c): many did not),
  resolution and colour space with specific values (2024 Q3(c): most did not), solid ink systems (2024 Q6(a): many),
  offset lithography's process (2026 Q1(e): most did not), resolution too high or too low (2026 Q1(c)(iii): many did
  not).
- Formats' specific advantages, not "a small file size": mpeg against 3gp (2022 Q3(e): most the same answer), STL (2023
  Q2(a): many unclear), mov (2023 Q3(g): many poor), dwg (2025 Q4(b): generic vector answers), avi and 3gp (2026 Q5(d):
  many rephrased the question); jpg went better (2025 Q1(b): most at least one of two marks, many generic for the
  other).
- CAD/CAM and conversion: volume and model mass (2023 Q2(b): many did not, though most explained the centre of mass and
  supports), vinyl cutters (2026 Q1(f): most did not), a raster image traced to vectors (2026 Q1(b): most did not),
  features complex to reproduce in vector software (2024 Q3(f): many did not say why).
- CFD worked through the question's product rather than described in general: a kayak's flow of water, not air (2022
  Q7(c)(i), the commonest mistake), a car's ventilation, its data used to suggest changes (2026 Q2(a): most responses
  poor). In general most manage it, though many do not link it to the product (2024 Q1(b)), and most give one valid use
  of CFD beside FEA's (2025 Q5(b), only a few full marks).
- Animation at depth: a motion tween's set-up (2024 Q4(f): most did not), motion tweening told from stop motion (2026
  Q5(a): most confused), animation and transition terms in context (2022 Q6(d): a large majority could not), video
  post-editing rather than game features (2023 Q5(d): many), a second advantage or disadvantage of motion capture (2025
  Q2(a): some).
- Professionals and surveys described precisely: a landscape architect, a quantity surveyor and construction trades
  using a location plan (2023 Q6(b)(i)–(iii): many), layers for a location plan (2023 Q6(c): most did not), professional
  roles in a restoration (2026 Q4(a)(i)–(iii): many not concise; the quantity surveyor better), a feature survey told
  from a topographical one (2026 Q4(b)(iii): many confused them), a model maker in the built environment (2025 Q5(a)(i):
  less familiar).
- Impact tied to the case: 3D printing's environmental impact (2024 Q1(d): many generic), packaging production's (2024
  Q6(b): many generic); a Gantt chart's role in managing personnel, synchronous events, sub-contracting and contingency
  (2025 Q6(d): fewer).

Costing some candidates a mark, not challenging alone: a rehearsed answer regardless of the question ("this file type
has a small file size", 2025), "applied lighting" for a named lighting type (2022), a wall thickness from diameters
rather than radii (2022), the colour of a letter taken as a dynamic effect (2025 Q1(e)), texture identified without its
impact (2022 Q6(c)(ii)), white space described as reverse (2024 Q3(g)), the free and paid elements of stock images
confused (2024 Q3(d)).
