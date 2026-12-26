# National 5 Geography: classification vocabulary

The course's own vocabulary for the classification: its topics, and what challenging looks like in it. The fields
themselves are defined for every course in `shared/classification/fields.md`, and the kinds of task are the geography
family's (`shared/classification/kinds/geography.md`); `docs/courses/classification.md` says how a course is classified.
The course has no relationships sheet, so a part's relationships are always empty. Use the codes exactly.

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
National 5 course, whose global issues included "Impact of human activity on the natural environment": human
activity's impact on the rainforest and the tundra and its management, the current Natural regions issue's content
(`GLO.natural_regions`; the 2026–27 specification: those climates and ecosystems, their use and misuse, land
degradation, management strategies). The course has no off-the-course code: every question is on it. Questions are
numbered straight through each paper.

### PHY — Physical environments
- `PHY.weather` — Weather
- `PHY.glaciated` — Glaciated uplands
- `PHY.coastal` — Coastal landscapes
- `PHY.limestone` — Upland limestone
- `PHY.rivers` — Rivers and their valleys
- `PHY.land_use` — Land uses and their conflicts

### HUM — Human environments
- `HUM.indicators` — Development indicators
- `HUM.population` — Population
- `HUM.urban` — Urban areas
- `HUM.rural` — Rural areas

### GLO — Global issues
- `GLO.climate` — Climate change
- `GLO.natural_regions` — Natural regions
- `GLO.hazards` — Environmental hazards
- `GLO.trade` — Trade and globalisation
- `GLO.tourism` — Tourism
- `GLO.health` — Health

### SKILLS — Geographical skills
- `SKILLS.map` — Ordnance Survey map skills
- `SKILLS.data` — Graphs and tables

## Challenging — in National 5 Geography
The schemes print no item statistics, so a part is challenging (`true`) only where the course reports say it was: "few
candidates", "many candidates struggled", "candidates found this question challenging", "a significant number of
candidates did not attempt", or a type the reports call weakly answered in that year; otherwise `false`. A part whose
year has no report is judged from the reports of its type in other years only where they agree, year after year (the
map evidence and the "advantages and disadvantages of the map area" types are the ones the reports name most often).
