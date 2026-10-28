# National 5 Geography: classification vocabulary

The course's own vocabulary for the classification: its topics, and what routine and challenging look like in it. The
fields themselves are defined for every course in `shared/classification/fields.md`, and the kinds of task are the
geography family's (`shared/classification/kinds/geography.md`); `docs/courses/classification.md` says how a course
is classified. The course has no relationships sheet, so a part's relationships are always empty. Use the codes
exactly.

## Topics
A part's topic is the content its marks test, and a question's unit is the content unit with most of its marks. The
skills topics (`SKILLS`) are the map and the data skills the specification names beside the content: a part answered
from the Ordnance Survey map takes `SKILLS.map` as a skill, with its content's topic (the limestone features matched to
grid references are `PHY.limestone` with `SKILLS.map`); a part with no content of its own (a distance measured, a grid
reference given, a trend read off a graph with nothing of the course in it) takes its skill as its topic as well.

The units are the question paper's three sections. Physical environments (Section 1) is `PHY`: the weather, the four
landscape types and their land uses. Human environments (Section 2) is `HUM`. Global issues (Section 3) is `GLO`, a
topic for each issue. The papers give choices the site does not model: Section 1's first two questions are alternatives
(glaciated uplands and coasts, or rivers and limestone), and Section 3's six issues are answered two (one in 2022 and
2023); a learner picks by filtering, so each landscape type and each issue is a topic of its own, and a part takes the
topic of the option it is set in.

The marks decide, not the section a part is printed in:
- A landscape question names its landscape type in its heading ("Question 1 — Glaciated landscapes/coastal
  landscapes"): a feature's formation, its identification on the map, the land uses of that landscape take that
  landscape's topic (`PHY.glaciated`, `PHY.coastal`, `PHY.limestone`, `PHY.rivers`), a part on both landscapes of
  its question the one with most of its marks, or the first named.
- Land uses, their conflicts and their solutions in a landscape type ("for a named area you have studied, explain
  ways in which different land uses may be in conflict", "Choose one landscape from Diagram Q4") are
  `PHY.land_use`, whichever landscape the candidate chooses; the land uses of one named landscape in that landscape's
  question are that landscape's topic.
- A development judged on the map (an outdoor centre, a wind farm, a housing estate: its advantages and disadvantages
  for the map area) takes the content its marks are for, a landscape's or `HUM.urban`/`HUM.rural`, with `SKILLS.map`;
  a site judged with nothing of the course's content in its marks is `SKILLS.map`.
- Synoptic charts, air masses, fronts, depressions and anticyclones, and the effect of latitude, relief, aspect and
  the sea on the weather are `PHY.weather`, a weather forecast or a comparison of two places' weather included.
- Development indicators and the differences in development between countries are `HUM.indicators`; population
  distribution, birth and death rates and population pyramids `HUM.population`; a city's land-use zones, its CBD,
  inner city and rural/urban fringe, and shanty towns and their improvement `HUM.urban`; changes in farming and the
  rural landscape, in the developed or the developing world, `HUM.rural`.
- A global issue question names its issue in its heading ("Question 13 — Climate change"): every part of it takes that
  issue's topic.

The current course is the National 5 specification valid from session 2017–18, first examined in 2018: a question
paper of 80 marks, 2 hours 20 minutes (Section 1 Physical environments 30 marks, Section 2 Human environments 30, Section
3 Global issues 20, any two of six), and the assignment. The 2022 and 2023 papers were modified (70 marks: Section 3 one
issue of six). The 2014–2017 papers (60 marks, 1 hour 30 to 1 hour 45: each section 20 marks) were set for the first
National 5 course, whose global issues included "Impact of human activity on the natural environment" (`OFF`).
Questions are numbered straight through each paper.

### PHY — Physical environments
- `PHY.weather` — Weather (the effect of latitude, relief, aspect and distance from the sea on local weather; the five air masses affecting the UK and their weather; depressions, fronts and anticyclones: their weather, synoptic charts read and weather conditions compared and explained; weather forecasts)
- `PHY.glaciated` — Glaciated uplands (corries, arêtes, pyramidal peaks, truncated spurs, U-shaped valleys, hanging valleys and ribbon lakes: identified on the map and their formation explained, the processes of glacial erosion; the land uses of glaciated uplands)
- `PHY.coastal` — Coastal landscapes (cliffs, caves, arches, stacks, headlands and bays, spits and sand bars: identified on the map and their formation explained, the processes of coastal erosion and deposition; the land uses of coasts)
- `PHY.limestone` — Upland limestone (limestone pavements, potholes and swallow holes, caverns, stalactites and stalagmites, intermittent drainage: identified on the map and their formation explained, chemical weathering; the land uses of limestone areas)
- `PHY.rivers` — Rivers and their valleys (V-shaped valleys, waterfalls, meanders, oxbow lakes and levees: identified on the map and their formation explained, the processes of a river; the land uses of river valleys)
- `PHY.land_use` — Land uses and their conflicts (farming, forestry, industry, recreation and tourism, water storage and supply, renewable energy in a landscape type; the conflicts between them and the solutions adopted, in a named area or a landscape the candidate chooses)

### HUM — Human environments
- `HUM.indicators` — Development indicators (social and economic indicators of development, their use and limitations; differences between developed and developing countries)
- `HUM.population` — Population (world population distribution and its physical and human factors; birth and death rates and the factors affecting them; population structure and pyramids; population change)
- `HUM.urban` — Urban areas (land-use zones in developed world cities and their characteristics, identified on the map; recent developments in the CBD, the inner city and the rural/urban fringe; developing world cities' informal housing settlements and the developments that deal with their issues)
- `HUM.rural` — Rural areas (changes in the rural landscape and in farming in developed countries: diversification, new technology, organic farming, genetic modification, government policy; in developing countries: genetic modification, new technology, biofuels; their impact)

### GLO — Global issues
- `GLO.climate` — Climate change (its features; physical and human causes; local and global effects; strategies to manage it)
- `GLO.natural_regions` — Natural regions (tundra and equatorial rainforest climates and ecosystems; their use and misuse; land degradation and its effects; management strategies)
- `GLO.hazards` — Environmental hazards (earthquakes, volcanoes and tropical storms: their features, causes and impact; prediction, planning and the response to them)
- `GLO.trade` — Trade and globalisation (world trade patterns; causes of inequalities in trade; impact on people and the environment; trade alliances, fair trade and sustainable practices)
- `GLO.tourism` — Tourism (mass tourism and eco-tourism: their causes, impact on people and the environment, and management)
- `GLO.health` — Health (the distribution of world diseases; HIV/AIDS, a developed-world disease and a developing-world disease: causes, effects and strategies)

### SKILLS — Geographical skills
- `SKILLS.map` — Ordnance Survey map skills (four- and six-figure grid references, features and patterns identified and located, distances by scale, relief and contours, the map used with photographs, sketches and cross sections; map evidence; a site or a route judged on the map)
- `SKILLS.data` — Numerical and graphical information (graphs, tables, diagrams and maps the paper gives: information extracted, interpreted and described, changes and trends, figures compared)

### OFF — Old course topics
- `OFF.impact` — Impact of human activity on the natural environment (the first National 5 course's global issue, 2014–2017: human activity's impact on the rainforest and the tundra, and its management)

## Routine or non-routine — in National 5 Geography
The bank's rule in `fields.md`: whatever a kind of question needs every time it is set is routine, and a learnt answer
is routine however demanding it is to learn. National 5 Geography sets the same few question types every year, each
with its marking principle (the schemes' types A to F): describe, explain, give reasons, match, give map evidence, give
advantages and/or disadvantages. Most of the paper is routine.

Routine (`true`):
- matching features or land uses to grid references and giving map evidence: the map skills drilled every year;
- describing what a diagram, graph, table or synoptic chart shows, "in detail", with its figures (trends, changes,
  distributions, differences);
- a landform's formation explained (a corrie, a stack, a waterfall, an oxbow lake, a cavern) and the weather of an air
  mass, a depression or an anticyclone: learnt explanations, diagrams allowed;
- a named area's or case study's learnt content: land-use conflicts and their solutions, the strategies used in a
  city, the changes in farming, a global issue's causes, effects and management;
- the reasons for differences in development, population or weather the course teaches.

Non-routine (`false`) where the candidate must reason beyond the learnt answer about something the paper sets new:
- a site, a route or a development judged on the map of a place the candidate has not seen (the advantages and
  disadvantages of the map area for an outdoor centre, a housing estate, a wind farm; the suitability of a site), each
  mark a feature of the map tied to the development, generic statements earning a mark at most;
- an explanation of the differences or links a source shows that the course does not teach as such (why two places on
  a synoptic chart differ, read from the chart; why a pattern a map shows exists), where the marks are for the
  candidate's own reasoning from the source;
- a part asking the candidate to weigh, compare or judge (to what extent, how effective) rather than to describe or
  explain.
A report's word on a part's demand is read for what it says: a part it calls "challenging", or one "only the best
candidates" answered well, year after year for its type, is non-routine; one it says most candidates answered well is
routine. That a part carries 5 or 6 marks, or that few gain them all, does not by itself make it non-routine: the
explain questions are 4-6 marks every year and routine.

## Challenging — in National 5 Geography
The schemes print no item statistics, so a part is challenging (`true`) only where the course reports say it was: "few
candidates", "many candidates struggled", "candidates found this question challenging", "a significant number of
candidates did not attempt", or a type the reports call weakly answered in that year; otherwise `false`. A part whose
year has no report is judged from the reports of its type in other years only where they agree, year after year (the
map evidence and the "advantages and disadvantages of the map area" types are the ones the reports name most often).
