# Higher Chemistry: classification vocabulary

The course's own vocabulary for the classification: its topics and its relationships. The fields themselves are defined
for every course in `shared/classification/fields.md`, and the kinds of task are the sciences'
(`shared/classification/kinds/sciences.md`); `docs/courses/classification.md` says how a course is classified. Use the
codes exactly.

## Topics
A part's topic is the content its marks test (`CCS`, `NC`, `CIS`); its skills are the `SKILLS` topics it also tests,
and its topic too only when it has no content of its own. A question's unit is the content unit with most of its marks,
`SKILLS` only when it has no content topic.

The marks decide, not the context: a titration of vitamin C is `CIS.volumetric`, an alcohol's enthalpy of combustion
`CIS.enthalpy`, an ester's percentage yield `CIS.yield`, an ion-electron equation for an antioxidant `CCS.redox`, a
mass of chlorine for an industrial reactor `CIS.moles`. An explanation in terms of intermolecular forces (boiling and
melting points, viscosity, solubility, a polar molecule), carbon compounds' included, is `CCS.intermolecular`; the ones
the course teaches inside a Nature's chemistry key area take that key area's topic (fats' and oils' melting points
`NC.fats_oils`, cleansing action and emulsifiers `NC.soaps_emulsions`, denaturing `NC.proteins`). Naming aldehydes and
ketones and oxidising alcohols are `NC.oxidation`; free radical chain reactions in any context (rancid fats, the ozone
layer, a halogenation) `NC.skin_care`. A practical part has its `SKILLS` topic as a skill and the content of the
experiment as its topic, or its skill as its topic too when only the apparatus or the technique is tested (choosing a
pipette, drawing assembled apparatus, weighing by difference). A context the course does not teach (an NMR or infrared
spectrum, flame emission, colorimetry, the boiling point of a solution) takes the content topic its answer needs, with
`SKILLS.data`, or `SKILLS.data` alone when the part only reads or processes the data. A sum or a proportion with no
course relationship (a dose per kilogram of body mass, a cost, a percentage of a daily allowance) is `SKILLS.data`.

Kinds in this course: naming a compound, drawing a structural formula and writing an ionic formula or an equation
(balancing, an ionisation, an ion-electron or redox equation, a free radical step) by the course's rules are `recall`,
as stating a term is; a mole calculation through a balanced equation, a titration, a Hess's law or bond enthalpy
calculation and an enthalpy of combustion from Eh = cmΔT are `calculation`; a single n = m/GFM or a relative rate is
`formula`.

The current course is the Higher Chemistry specification first examined in 2019 (its 2026 version changes the exam,
one paper of 100 marks from 2026–27, not the content). The 2019–2026 papers (Paper 1, 25 multiple-choice marks; Paper 2,
95 marks) were set for it. The CfE Higher papers (2015–2018: Section 1, 20 multiple-choice marks; Section 2, 80) and the
Revised Higher (2012–2015, which shares questions with CfE 2015) were set for courses with the same three units and
almost all the same content, so their questions are on it. The old Higher (2007–2015) was set for a course in three
other units (Energy Matters; The World of Carbon; Chemical Reactions), part of whose content is off it (`OFF`).

### CCS — Chemical changes and structure
- `CCS.periodicity` — Periodicity
- `CCS.bonding` — Types of chemical bond
- `CCS.intermolecular` — Intermolecular forces
- `CCS.redox` — Oxidising and reducing agents

### NC — Nature's chemistry
- `NC.carbon_chemistry` — Systematic carbon chemistry
- `NC.alcohols` — Alcohols
- `NC.carboxylic_acids` — Carboxylic acids
- `NC.esters` — Esters
- `NC.fats_oils` — Fats and oils
- `NC.soaps_emulsions` — Soaps, detergents and emulsions
- `NC.proteins` — Proteins
- `NC.oxidation` — Oxidation of food
- `NC.fragrances` — Fragrances
- `NC.skin_care` — Skin care: UV light and free radicals

### CIS — Chemistry in society
- `CIS.industry` — Industrial processes
- `CIS.moles` — Mole calculations
- `CIS.yield` — Percentage yield and atom economy
- `CIS.rates` — Collision theory and rates
- `CIS.pathways` — Reaction pathways
- `CIS.energy_distribution` — Kinetic energy distribution
- `CIS.enthalpy` — Enthalpy changes and Eh = cmΔT
- `CIS.hess` — Hess's law
- `CIS.bond_enthalpy` — Bond enthalpies
- `CIS.equilibria` — Equilibria
- `CIS.chromatography` — Chromatography
- `CIS.volumetric` — Volumetric analysis

### SKILLS — Skills
Cross-cutting: tested beside a content topic (Researching chemistry, and the skills of the question paper).
- `SKILLS.apparatus` — Apparatus
- `SKILLS.techniques` — Practical techniques
- `SKILLS.experimental` — Planning and evaluating experiments
- `SKILLS.data` — Graphs and tables

### OFF — Old course topics
Not on the current course: the old Higher's content (the 2007–2015 old Higher papers) that the current course does not
have. The Revised and CfE Highers' content is almost all on it.
- `OFF.acids_bases` — Acids and bases as equilibria
- `OFF.electrolysis` — Electrolysis and its quantities
- `OFF.nuclear` — Nuclear chemistry
- `OFF.polymers` — Synthetic polymers
- `OFF.fuels` — Fuels
- `OFF.organic` — Carbon chemistry
- `OFF.enthalpies` — Other enthalpy changes
- `OFF.catalysts` — Kinds of catalyst
- `OFF.avogadro` — The Avogadro constant
- `OFF.industry` — The chemical industry
- `OFF.ozone` — The ozone layer and CFCs
- `OFF.other` — Other topics

Still on the current course, though they may look old: the molar volume and reacting volumes of gases, Hess's law with
combustion or formation equations the question gives, bond enthalpies, the bonding and structure of the first 20
elements, ionisation energies and electronegativity, hydrogen bonding and viscosity, redox titrations and the
electrochemical series, esters, fats and oils, proteins and enzymes, relative rate and energy distribution, equilibria
in industry (the Haber process). So are the contexts the current papers explain as they set them (dehydration and
hydration, octane numbers, ozone depletion, haloalkanes and their names, skeletal formulae, NMR, infrared and flame
spectra, colorimetry): a part on one of these is on the course when the question gives what it needs.

## Relationships (`formulas`) — which relationships a question needs
Codes are the Higher relationships of the data booklet's page 4, "Relationships for Higher and Advanced Higher
Chemistry" (its first block; the Advanced Higher ones are left out), plus a few methods every calculation of a kind
uses. A mole calculation done by proportion of gram formula masses is still `n=m/GFM` with `mole-ratio`.

Chemical changes and structure: `ionisation-energies` (successive ionisation energies from a table or the data booklet added for an ion of higher charge)
Chemistry in society: `n=m/GFM`, `n=cV` (incl. c = n/V and V = n/c), `c1V1/n1=c2V2/n2` (a titration's concentration or volume through the mole ratio in one step), `mole-ratio` (amounts from a balanced equation or an ion-electron equation's mole ratio),
`molar-volume` (moles from a gas's volume and the molar volume, or back; gas volumes compared through an equation are `mole-ratio` alone), `excess` (the limiting reactant and the reactant in excess found by calculation, and how much is left),
`%yield`, `%atom-economy`, `%by-mass`, `Eh=cmΔT` (incl. the enthalpy change per mole that follows), `hess-law` (equations reversed, multiplied and added, or a pathway), `bond-enthalpies` (bonds broken and made),
`rate=1/t` (relative rate), `average-rate`
