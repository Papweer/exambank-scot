# National 5 Chemistry: classification vocabulary

The course's own vocabulary for the classification: its topics and its relationships. The fields themselves are defined
for every course in `shared/classification/fields.md`, and the kinds of task are the sciences'
(`shared/classification/kinds/sciences.md`); `docs/courses/classification.md` says how a course is classified. Use the
codes exactly.

## Topics
A part's topic is the content its marks test (`CCS`, `NC`, `CIS`); its skills are the `SKILLS` topics it also tests,
and its topic too only when it has no content of its own. A question's unit is the content unit with most of its marks,
`SKILLS` only when it has no content topic.

The marks decide, not the context: a titration of vinegar or of an iron tablet is `CCS.titration`, the heat from a
burning crisp `NC.energy`, the percentage of nitrogen in a fertiliser `CCS.percent_mass`, a mass of product from a
reaction of a carboxylic acid `CCS.moles`, an ion-electron equation in a cell or an extraction `CIS.redox`. Writing an
equation with symbols and formulae, or balancing one, is `CCS.moles` whatever the reaction; ion-electron and redox
equations are `CIS.redox`, nuclear equations `CIS.nuclear_equations`. A reaction's type named takes the topic that
teaches it (addition, hydrogenation and hydration `NC.alkenes`, combustion and exothermic `NC.energy`, neutralisation
`CCS.neutralisation`, precipitation `CIS.analysis`, redox, oxidation and reduction `CIS.redox`, addition polymerisation
`CIS.plastics`). A carbon compound's name, structure or molecular formula takes its family's topic (`NC.alkanes`,
`NC.cycloalkanes`, `NC.alkenes`, `NC.alcohols`, `NC.carboxylic_acids`); isomers, general formulae, homologous series
and the bromine test are `NC.carbon_chemistry`, and so are the families the course does not teach (alkynes, dienes,
ethers, thiols, silanes, haloalkanes, aldehydes and ketones, amines, esters, terpenes) named, drawn or reacted from the
question's examples. Boiling points along a homologous series, explained by the forces between molecules, are
`NC.carbon_chemistry`, alcohols' and carboxylic acids' own (miscibility, boiling points with size) their family's
topic; a covalent molecular substance's weak forces between molecules and strong bonds within are `CCS.covalent`.
Bonding and structure deduced from properties take the topic of the structure the answer names (`CCS.covalent` for
molecular or network, `CCS.ionic` for a lattice, `CIS.metals` for a metal). Why an ionic compound conducts when molten
or dissolved is `CCS.ionic`; electrolysis, its d.c. supply and its products `CIS.extraction`. Nuclide notation of an
atom or an ion is `CCS.atoms`, of a particle in a nuclear equation `CIS.nuclear_equations`. Exothermic and endothermic
are `NC.energy` whatever the reaction or process. A flow diagram's arrow for recycling takes its process's topic
(`CIS.fertilisers`, `CIS.extraction`) with `SKILLS.data`. A practical part has its `SKILLS` topic as a skill and the
content of the experiment as its topic, or its skill as its topic too when only the apparatus or the technique is
tested (choosing a pipette, reading a burette, collecting a gas over water, evaporating a solution). A context the
course does not teach (a potential energy diagram, bond energies, electronegativity and polar bonds, hydrogen bonds,
chirality, a cell potential, strong and weak acids, ionisation energy, a passage's facts) takes the content topic its
answer needs, with `SKILLS.data`, or `SKILLS.data` alone when the part only selects or processes the information. A sum
or a proportion with no course relationship (a mass from a percentage, a cost, an energy scaled to another mass, a
density) is `SKILLS.data`.

Kinds in this course: naming a compound, drawing a structural formula or a diagram showing outer electrons, and
writing a formula, an electron arrangement, nuclide notation or an equation (balancing, an ion-electron, redox or
nuclear equation) by the course's rules are `recall`, as stating a term or a fact a passage gives is; a mole
calculation through a balanced equation, a titration, the mass of solute for a solution (n = cV, then m = n × GFM)
and a half-life calculation over several half-lives are `calculation`; a single n = m/GFM or n = cV, a gram formula
mass, an average rate, a percentage by mass and Eh = cmΔT (its units converted) are `formula`; a mean, a table or a
graph of results drawn, a trend, a prediction or a conclusion from data are `experimental`; a value read from a graph,
or a curve added to one for a changed condition, is `graph`.

The current course is the National 5 specification first examined in 2018 (its 2026 version changes the exam, a
question paper of 80 marks in 2 hours from 2026–27, not the content: "There's no change to teaching and learning",
2026 report). The
2018–2026 papers (Section 1, 25 multiple-choice marks; Section 2, 75 marks) were set for it. The 2014–2017 papers
(Section 1, 20 marks; Section 2, 60) were set for the first National 5 course, in the same three units with unit
assessments, almost all of whose content is on the current course: its esters, fats and oils and its condensation
polymers are not (`OFF`).

### CCS — Chemical changes and structure
- `CCS.rates` — Rates of reaction
- `CCS.atoms` — Periodic table and atoms
- `CCS.covalent` — Covalent bonding and structure
- `CCS.ionic` — Ionic compounds
- `CCS.formulae` — Chemical formulae
- `CCS.moles` — Mole calculations
- `CCS.percent_mass` — Percentage composition
- `CCS.ph` — Acids, bases and pH
- `CCS.neutralisation` — Neutralisation
- `CCS.salts` — Preparing soluble salts
- `CCS.titration` — Titration

### NC — Nature's chemistry
- `NC.carbon_chemistry` — Systematic carbon chemistry
- `NC.alkanes` — Alkanes
- `NC.cycloalkanes` — Cycloalkanes
- `NC.alkenes` — Alkenes
- `NC.alcohols` — Alcohols
- `NC.carboxylic_acids` — Carboxylic acids
- `NC.energy` — Energy from fuels

### CIS — Chemistry in society
- `CIS.metals` — Metals
- `CIS.redox` — Redox
- `CIS.extraction` — Extraction of metals and electrolysis
- `CIS.cells` — Electrochemical cells
- `CIS.plastics` — Plastics
- `CIS.fertilisers` — Fertilisers
- `CIS.radiation` — Radiation
- `CIS.nuclear_equations` — Nuclear equations
- `CIS.half_life` — Half-life
- `CIS.radioisotopes` — Uses of radioisotopes
- `CIS.analysis` — Chemical analysis

### SKILLS — Skills
Cross-cutting: tested beside a content topic (Chemical analysis's apparatus, techniques and reporting of experimental
work, and the skills of the question paper).
- `SKILLS.apparatus` — Apparatus
- `SKILLS.techniques` — Practical techniques
- `SKILLS.experimental` — Planning and evaluating experiments
- `SKILLS.data` — Graphs and tables

### OFF — Old course topics
Not on the current course: content the first National 5 course (the 2014–2017 papers) had and the current course
dropped.
- `OFF.esters` — Esters, fats and oils
- `OFF.condensation` — Condensation polymerisation

Still on the current course, though they may look old: electrolysis and its products, the extraction of metals by
heat, carbon or electrolysis, cells with non-metal half-cells, nuclear equations and half-life, the uses of
radioisotopes, the Haber and Ostwald processes, precipitation and the data booklet's solubilities, flame tests,
titrations, percentage by mass, Eh = cmΔT with liquids other than water, the average rate and its unit, the shapes of
molecules. So are the contexts the papers explain as they set them (ionisation energy, a gas's molar volume, strong
and weak acids, electronegativity, hydrogen bonds, chirality, potential energy diagrams, bond energies, cell
potentials, copolymers, alkynes, ethers, thiols, aldehydes and ketones, cracking and reforming, an ester's alcohol and
acid from examples): a part on one of these is on the course when the question gives what it needs.

## Relationships (`formulas`) — which relationships a question needs
Codes are the relationships of the data booklet's page 3, "Relationships for National 5 Chemistry" (all six), plus a few
methods every calculation of a kind uses. A mole calculation done by proportion of gram formula masses is still the code
`n=m/GFM` with `mole-ratio`; a gram formula mass alone (the mass of one mole) is `n=m/GFM`. A titration's concentration
or volume is `c1V1/n1=c2V2/n2`, or `n=cV` with `mole-ratio` when the question asks for the moles first.

Chemical changes and structure: `average-rate` (incl. a quantity or a time from a given rate), `n=m/GFM` (incl. m = n × GFM), `n=cV` (incl. c = n/V and V = n/c),
`c1V1/n1=c2V2/n2` (a titration's concentration or volume through the mole ratio in one step), `mole-ratio` (amounts from a balanced equation or an ion-electron equation's mole ratio), `%by-mass`
Nature's chemistry: `Eh=cmΔT` (incl. Eh, c, m or ΔT found)
Chemistry in society: `half-life` (a half-life from a graph or data; the time, the number of half-lives and the fraction or percentage remaining or decayed)
