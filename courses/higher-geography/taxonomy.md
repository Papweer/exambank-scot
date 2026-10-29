# Higher Geography: classification vocabulary

The course's own vocabulary for the classification: its topics, and what routine and challenging look like in it. The
fields themselves are defined for every course in `shared/classification/fields.md`, and the kinds of task are the
geography family's (`shared/classification/kinds/geography.md`); `docs/courses/classification.md` says how a course
is classified. The course has no relationships sheet, so a part's relationships are always empty. Use the codes
exactly.

## Topics
A part's topic is the content its marks test, and a question's unit is the content unit with most of its marks. The
skills topics (`SKILLS`) are the map, data and research skills the specification names beside the content: a part
answered from the Ordnance Survey map takes `SKILLS.map` as a skill with its content's topic; a part with no content of
its own takes its skill as its topic as well (the skills question's site judged on the map is `SKILLS.map`).

The units are the papers' sections. Physical environments (Paper 1 Section 1) is `PHY`, a topic for each of the four
spheres. Human environments (Paper 1 Section 2) is `HUM`. Global issues (Paper 2 Section 1) is `GLO`, a topic for each
issue: candidates answer two of four (one in 2021-2023), and a learner picks by filtering, so each issue is a topic of
its own and every part of an issue's question takes that issue's topic, named in its heading ("Question 1 — River basin
management"). Application of geographical skills (Paper 2 Section 2: one question, 20 marks, on the map and the
sources) is `SKILLS`.

The marks decide, not the section a part is printed in:
- The lithosphere is glaciated and coastal landscapes: the formation of their erosional and depositional features
  (corries, arêtes, U-shaped valleys, drumlins, eskers, terminal moraines; wave-cut platforms, headlands and bays,
  caves, arches, stacks, spits, bars, tombolos) is `PHY.lithosphere`; river features (V-shaped valleys, waterfalls,
  meanders, oxbow lakes), the hydrological cycle and hydrographs `PHY.hydrosphere`; the heat budget, atmospheric and
  oceanic circulation and the ITCZ `PHY.atmosphere`; podzols, brown earths and gleys `PHY.biosphere`.
- Rural land degradation (a rainforest or a semi-arid area) and rural land-use conflicts (a glaciated or coastal
  landscape) are `HUM.rural`; urban change, housing and transport management in a developed or a developing world
  city `HUM.urban`; data collection, population structure and migration `HUM.population`.
- The skills question's site, route or development judged from the map and the other sources (its suitability, its
  impact) is `SKILLS.map`; a part reading graphs, tables or statistics, or judging a technique for gathering or
  processing data, with no content of its own, `SKILLS.data` or `SKILLS.research`.

The current course is the Higher specification examined from 2019: Paper 1 (Physical and Human Environments, 100
marks, 1 hour 50) and Paper 2 (Global Issues and Geographical Skills, 60 marks, 1 hour 10: two issues of four, 40
marks, and the skills question, 20). The 2021-2023 Paper 2s were modified (40 marks: one issue). The 2015-2018 papers
(one paper of 60 marks, 2 hours 15: Physical 15, Human 15, Global issues 20 as two of five, Application of
geographical skills 10) were set for the first CfE Higher, whose issues included "Trade, aid and geopolitics" (`OFF`).
The old Higher's papers (2008-2015: Paper 1, Physical and Human Environments, its Section A's four questions and one
of two in each of Sections B and C; Paper 2, Environmental Interactions, two of six) take today's topics where the
content is today's: Lithosphere, Hydrosphere, Biosphere and Atmosphere `PHY`; Population `HUM.population`; Urban, and
Paper 2's Urban Change and its Management, `HUM.urban`; Paper 2's Rural Land Resources (landscapes, their land uses,
conflicts and their management) and Rural Land Degradation `HUM.rural`; River Basin Management `GLO.river_basin`;
Development and Health `GLO.development`. Its Industrial Geography, its Rural Geography's farming systems and Paper 2's
European Regional Inequalities are no longer on the course (`OFF`).

### PHY — Physical environments
- `PHY.atmosphere` — Atmosphere (the global heat budget; redistribution of energy by atmospheric and oceanic circulation; the Intertropical Convergence Zone: its cause, characteristics and impact)
- `PHY.hydrosphere` — Hydrosphere (the formation of V-shaped valleys, waterfalls, meanders and oxbow lakes; the hydrological cycle within a drainage basin; hydrographs interpreted)
- `PHY.lithosphere` — Lithosphere (the formation of erosional and depositional features in glaciated landscapes and in coastal landscapes)
- `PHY.biosphere` — Biosphere (the properties and formation of podzol, brown earth and gley soils)

### HUM — Human environments
- `HUM.population` — Population (methods and problems of data collection, the census; the consequences of population structure; the causes and impacts of forced or voluntary migration)
- `HUM.rural` — Rural (the impact and management of rural land degradation in a rainforest or a semi-arid area; rural land-use conflicts and their management in a glaciated or coastal landscape)
- `HUM.urban` — Urban (the need to manage recent urban change, housing and transport, in a developed and in a developing world city; the strategies employed and their impact)

### GLO — Global issues
- `GLO.river_basin` — River basin management (a river basin's physical characteristics; the need for water management; the selection and development of sites; the consequences of water control projects)
- `GLO.development` — Development and health (the validity of development indicators; differences in development between developing countries; a water-related disease: causes, impact, management; primary healthcare strategies)
- `GLO.climate` — Global climate change (physical and human causes; local and global effects; management strategies and their limitations)
- `GLO.energy` — Energy (the global distribution of energy resources; changing demand in developed and developing countries; renewable and non-renewable approaches, their effectiveness and suitability)

### SKILLS — Geographical skills
- `SKILLS.map` — Map skills (Ordnance Survey maps with photographs, field sketches and cross sections: interpretation and analysis; a site, a route or a development judged from the map and the other sources)
- `SKILLS.data` — Numerical and graphical information (statistical, graphical and tabular information read, analysed and its limitations)
- `SKILLS.research` — Research and fieldwork (gathering, processing, interpreting and evaluating: techniques and their reliability)

### OFF — Old course topics
- `OFF.trade` — Trade, aid and geopolitics (the first CfE Higher's global issue, 2015-2018: world trade patterns, aid and geopolitics)
- `OFF.industry` — Industrial geography (the old Higher's, 2008-2015: an industrial area's location factors, its decline and regeneration, the changing industrial landscape)
- `OFF.farming` — Farming systems (the old Higher's rural geography, 2008-2015: shifting cultivation, intensive peasant farming, commercial arable and extensive farming, their changes and impact)
- `OFF.european` — European regional inequalities (the old Higher's Paper 2 issue, 2008-2015: core and periphery, the causes of regional disparities, EU and national policies to reduce them)

## Routine or non-routine — in Higher Geography
The bank's rule in `fields.md`: whatever a kind of question needs every time it is set is routine, and a learnt answer
is routine however demanding it is to learn. Higher sets the same command words every year (describe, explain, analyse,
evaluate, discuss, account for, to what extent), each with its marking principle; the explain and describe questions on
the spheres' features and processes, and on a case study's learnt content, are routine however many marks they carry.

Routine (`true`):
- a feature's formation explained, the heat budget, circulation, the ITCZ, soil formation, the hydrological cycle;
- describing or accounting for what a diagram, graph, hydrograph or table shows;
- a named case study's learnt content (land degradation, land-use conflicts, a city's housing and transport strategies,
  a global issue's causes, effects and management) described or explained;
- the problems of data collection, the consequences of a population structure, the impact of migration explained.

Non-routine (`false`) where the marks need the candidate's own judgement or analysis beyond the learnt answer:
- evaluate, discuss, to what extent, comment on the effectiveness or the limitations of: the marks for weighing
  strategies against each other and reaching a judgement (the schemes cap a purely descriptive answer at half the
  marks);
- analyse: the marks for links and interactions drawn from the source;
- the skills question, judging a site or a development the candidate has not seen from the map and the other sources;
- a part of a mixed question whose marks are for its evaluation (the "(b) comment on their effectiveness" of a
  question marked as one with its "(a) describe").
A report's word on a part's demand is read for what it says: a type it calls well answered by most candidates is
routine; one only the best candidates managed, year after year, is non-routine.

## Challenging — in Higher Geography
The schemes print no item statistics, so a part is challenging (`true`) only where the course reports say it was:
"candidates found this question challenging", "few candidates", "many candidates did not", "poorly answered", or a type
the reports call weakly answered that year; otherwise `false`. A part whose year has no report is judged from the
reports of its type in other years only where they agree year after year.
