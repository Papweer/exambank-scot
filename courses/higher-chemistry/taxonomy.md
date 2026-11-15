# Higher Chemistry: classification vocabulary

The course's own vocabulary for the classification: its topics, its relationships, and what routine and challenging
look like in it. The fields themselves are defined for every course in `shared/classification/fields.md`, and the
kinds of task are the sciences' (`shared/classification/kinds/sciences.md`); `docs/courses/classification.md` says how a
course is classified. Use the codes exactly.

## Topics
A part's topic is the content its marks test (`CCS`, `NC`, `CIS`); its skills are the `SKILLS` topics it also tests,
and its topic too only when it has no content of its own. A question's unit is the content unit with most of its marks,
`SKILLS` only when it has no content topic.

The marks decide, not the context: a titration of vitamin C is `CIS.volumetric`, an alcohol's enthalpy of combustion
`CIS.enthalpy`, an ester's percentage yield `CIS.yield`, an ion-electron equation for an antioxidant `CCS.redox`, a mass
of chlorine for an industrial reactor `CIS.moles`. An explanation in terms of intermolecular forces (boiling and melting
points, viscosity, solubility, a polar molecule), carbon compounds' included, is `CCS.intermolecular`; the ones the course
teaches inside a Nature's chemistry key area take that key area's topic (fats' and oils' melting points `NC.fats_oils`,
cleansing action and emulsifiers `NC.soaps_emulsions`, denaturing `NC.proteins`). Naming aldehydes and ketones and
oxidising alcohols are `NC.oxidation`; free radical chain reactions in any context (rancid fats, the ozone layer, a
halogenation) `NC.skin_care`. A practical part has its `SKILLS` topic as a skill and the content of the experiment as
its topic, or its skill as its topic too when only the apparatus or the technique is tested (choosing a pipette, drawing
assembled apparatus, weighing by difference). A context the course does not teach (an NMR or infrared spectrum, flame
emission, colorimetry, the boiling point of a solution) takes the content topic its answer needs, with `SKILLS.data`, or
`SKILLS.data` alone when the part only reads or processes the data. A sum or a proportion with no course relationship
(a dose per kilogram of body mass, a cost, a percentage of a daily allowance) is `SKILLS.numeracy`.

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
- `CCS.periodicity` — Periodicity (groups and periods; the bonding and structure of the first 20 elements: metallic, covalent molecular including fullerenes, covalent network, monatomic; covalent radius, first and later ionisation energies and their equations, electronegativity: their trends across periods and down groups explained by occupied shells, nuclear charge and screening; an ion's size against its atom's or another ion's)
- `CCS.bonding` — Types of chemical bond (covalent and polar covalent bonds, δ+ and δ− and dipoles, ionic bonds as electrostatic attraction, ionic lattices, ionic formulae, the bonding continuum and electronegativity difference; bonding and structure deduced from state, melting and boiling points, solubility and conductivity; covalent networks against molecules)
- `CCS.intermolecular` — Intermolecular forces (van der Waals forces: London dispersion forces and the number of electrons, permanent dipole–permanent dipole interactions, hydrogen bonding, how each arises and their strengths; polar molecules from the arrangement of polar bonds; melting and boiling points, viscosity, solubility and miscibility explained or predicted; the anomalous boiling points of ammonia, water and hydrogen fluoride; the density of ice)
- `CCS.redox` — Oxidising and reducing agents (oxidation and reduction as electron loss and gain, redox reactions; oxidising and reducing agents identified, electronegativity and groups 1 and 7, hydrogen peroxide, acidified dichromate and permanganate, carbon monoxide; oxidising agents as bleaches and disinfectants; the electrochemical series; ion-electron equations balanced with water, hydrogen ions and electrons, and combined into redox equations; moles of one reactant to another from them)

### NC — Nature's chemistry
- `NC.carbon_chemistry` — Systematic carbon chemistry (saturated and unsaturated compounds, addition reactions and bromine solution; full and shortened structural formulae; isomers drawn from a name, a structure or a molecular formula; functional groups and homologous series identified)
- `NC.alcohols` — Alcohols (the hydroxyl group; systematic names and structural or molecular formulae of straight-chain and branched alcohols up to eight carbons in the longest chain; primary, secondary and tertiary alcohols; diols and triols)
- `NC.carboxylic_acids` — Carboxylic acids (the carboxyl group; systematic names and structural or molecular formulae up to eight carbons in the longest chain; reactions with metal oxides, hydroxides and carbonates; the salts formed, named and written)
- `NC.esters` — Esters (the ester link; names from the parent alcohol and acid or from a structural formula, and structures from names; uses as flavourings, fragrances and solvents; condensation to form them; hydrolysis and its products named and drawn)
- `NC.fats_oils` — Fats and oils (esters of glycerol and three fatty acids; saturated and unsaturated fatty acids; why oils melt lower than fats: double bonds, packing and van der Waals forces; the degree of unsaturation and bromine solution; fats and oils in the diet: concentrated energy, fat-soluble vitamins; hydrolysis into glycerol and fatty acids)
- `NC.soaps_emulsions` — Soaps, detergents and emulsions (soaps from the alkaline hydrolysis of fats and oils; hydrophobic tails and hydrophilic heads; cleansing action and ball-like structures; hard water and scum; soapless detergents; emulsions; emulsifiers made from edible oils and glycerol, and how they work)
- `NC.proteins` — Proteins (amino acids and their amino and carboxyl groups; condensation into proteins and the peptide or amide link; essential amino acids; enzymes as biological catalysts; hydrolysis into amino acids; amino acids drawn from a section of protein and a section from amino acids; the shapes of proteins held by intermolecular bonds between side chains; denaturing by heat and cooking)
- `NC.oxidation` — Oxidation of food (oxidation and reduction of carbon compounds as the oxygen to hydrogen ratio; primary alcohols to aldehydes and carboxylic acids and secondary alcohols to ketones with copper(II) oxide or acidified dichromate, tertiary alcohols not oxidised, the colour changes; aldehydes and ketones: the carbonyl group, systematic names and structural formulae; Fehling's solution, Tollens' reagent and acidified dichromate to tell aldehydes from ketones; flavour molecules; rancidity; antioxidants)
- `NC.fragrances` — Fragrances (essential oils and their properties; terpenes from isoprene units; isoprene's systematic name and structure; isoprene units identified and counted in a terpene; terpenes oxidised in plants)
- `NC.skin_care` — Skin care: UV light and free radicals (UV light breaking bonds, sunburn and ageing, sun-block; free radicals and their unpaired electrons; chain reactions: initiation, propagation and termination steps written and recognised; free radical scavengers and the products they are added to)

### CIS — Chemistry in society
- `CIS.industry` — Industrial processes (processes designed to maximise profit and minimise the impact on the environment: feedstocks' availability, sustainability and cost, recycling, energy, by-products, yield; minimising waste, avoiding toxic substances, biodegradable products; a flow diagram read; one method preferred to another; an excess of the cheaper reactant)
- `CIS.moles` — Mole calculations (Balanced equations and mole calculations (equations written and balanced with state symbols; gram formula mass; moles from masses, from the concentrations and volumes of solutions, and from gas volumes and the molar volume; moles of ions from a formula; reacting quantities from a balanced equation; the limiting reactant and the reactant in excess, and how much is left))
- `CIS.yield` — Percentage yield and atom economy (theoretical and actual yield; percentage yield calculated, or used to find a mass or a cost of reactant; atom economy; why a high yield can have a low atom economy)
- `CIS.rates` — Collision theory and rates (rates controlled in industry; relative rate as 1/t and reaction times, average rates from graphs; the effects of concentration, pressure, surface area, temperature and collision geometry explained by collision theory)
- `CIS.pathways` — Reaction pathways (potential energy diagrams drawn and read; the enthalpy change and its sign; the activation energy, of the forward or the reverse reaction, and the activated complex; a catalyst's alternative pathway with a lower activation energy)
- `CIS.energy_distribution` — Kinetic energy distribution (temperature as the particles' average kinetic energy; energy distribution diagrams drawn and read; the effects of temperature and of a catalyst on the number of particles with energy above the activation energy)
- `CIS.enthalpy` — Enthalpy changes and Eh = cmΔT (exothermic and endothermic reactions and what they cost in industry; the heat released, Eh = cmΔT, and the enthalpy change per mole; the energy for a given amount from ΔH; the enthalpy of combustion, its definition and its measurement)
- `CIS.hess` — Hess's law (the enthalpy change independent of the route; enthalpy changes calculated from given equations, a reaction pathway or the data booklet's enthalpies of combustion)
- `CIS.bond_enthalpy` — Bond enthalpies (molar and mean molar bond enthalpies; a gas-phase reaction's enthalpy change estimated from the bonds broken and made, or a bond enthalpy found from the enthalpy change)
- `CIS.equilibria` — Equilibria (reversible reactions and dynamic equilibrium in a closed system; equal rates, constant but rarely equal concentrations; the position of equilibrium moved by temperature, pressure and adding or removing a substance, with the rates of the forward and reverse reactions; a catalyst's equal effect on both rates; yields maximised in industry)
- `CIS.chromatography` — Chromatography (separation by polarity or molecular size; a component's identity from the distance it travels or its retention time; chromatograms read for the components and their quantities; whether a product is pure)
- `CIS.volumetric` — Volumetric analysis (titration to an end-point, indicators, concordant titres within 0·2 cm³, standard solutions, redox titrations with acidified permanganate needing no indicator; a concentration or a volume calculated from a titration)

### SKILLS — Skills
Cross-cutting: tested beside a content topic (Researching chemistry, and the skills of the question paper).
- `SKILLS.apparatus` — Apparatus (the course's apparatus named, chosen and used: conical flask, beaker, measuring cylinder, delivery tube, dropper, test and boiling tubes, funnel and filter paper, evaporating basin, pipette with safety filler, burette, volumetric flask, distillation flask, condenser, thermometer, gas syringe; how accurate each is; labelled, sectional diagrams of assembled apparatus drawn or completed so that they work)
- `SKILLS.techniques` — Practical techniques (filtration: residue and filtrate; a balance and weighing by difference; collecting a gas over water or in a gas syringe; heating safely with a Bunsen burner, a water bath or a heating mantle; an enthalpy change measured with Eh = cmΔT; titration: rinsing and filling a burette, using a pipette, reading the meniscus; preparing a standard solution; simple distillation)
- `SKILLS.experimental` — Planning and evaluating experiments (an experiment planned to test a hypothesis or show an effect, a variable to keep the same for a fair test, safety, an improvement to a procedure suggested and justified, why a result differs from the data booklet's or an expected value)
- `SKILLS.data` — Data handling (tables with headings and units; scatter graphs with scales, labels and a line or curve of best fit; the mean of repeated results, rogue results and concordant titres; reproducibility; measurement ± uncertainty; values, trends and relationships read from tables, graphs, spectra and chromatograms; predictions, generalisations and conclusions from data)
- `SKILLS.numeracy` — Numeracy (Numeracy in a chemical context (proportion, percentages and ratios, a dose per kilogram of body mass, a cost, scaling a quantity up or down, a quantity per mole, per gram or per litre, units converted: arithmetic rather than a course relationship))

### OFF — Old course topics
Not on the current course: the old Higher's content (the 2007–2015 old Higher papers) that the current course does not
have. The Revised and CfE Highers' content is almost all on it.
- `OFF.acids_bases` — Acids and bases as equilibria (strong and weak acids and bases, an acid's ionisation in water and which of a molecule's hydrogens ionises, the pH of a strong acid's or alkali's solution from its concentration, the ionic product of water, why a salt's solution is acidic or alkaline, dilution's effect on pH and conductivity)
- `OFF.electrolysis` — Electrolysis and its quantities (the faraday, Q = It, the mass or volume of a product from a current and a time, electrolysis of molten hydrides or of aluminium oxide, the quantitative electrolysis experiment)
- `OFF.nuclear` — Nuclear chemistry (alpha, beta, gamma and positron emission, nuclear equations, half-life and count rates, radioisotopes' uses and dating, fission and fusion, isotopes in nuclide notation)
- `OFF.polymers` — Synthetic polymers (addition and condensation polymerisation, monomers and repeating units, polyesters and polyamides such as Kevlar, new polymers such as poly(ethenol) and photoconductive polymers, chain length controlled)
- `OFF.fuels` — Fuels (petrol: its hydrocarbons, reforming, cracking, knocking, oxygenates such as MTBE; alternative fuels: methanol, hydrogen, biogas; synthesis gas and steam reforming)
- `OFF.organic` — Carbon chemistry (alkynes and their additions, dehydration of alcohols and the addition of hydrogen halides as reactions to recall, benzene and aromatic compounds, amines)
- `OFF.enthalpies` — Other enthalpy changes (the enthalpies of solution, neutralisation and formation as course definitions; an enthalpy change measured with Eh = cmΔT and worked out per mole, whatever the reaction, is `CIS.enthalpy`, as the specification determines enthalpy changes so; a Hess's law calculation whose equation defines the enthalpy it asks for is on the course)
- `OFF.catalysts` — Kinds of catalyst (heterogeneous and homogeneous catalysts, adsorption, catalyst poisoning and regeneration, catalytic converters)
- `OFF.avogadro` — The Avogadro constant (the number of atoms, molecules or ions in a mass, a volume or an amount)
- `OFF.industry` — The chemical industry (batch and continuous processes, raw materials told from feedstocks, capital, fixed and variable costs, siting a plant)
- `OFF.ozone` — The ozone layer and CFCs (ozone absorbing ultraviolet radiation, CFCs breaking it down and their replacements; free radical chain reactions themselves are on the course)
- `OFF.other` — Other topics (anything else not on the current course, such as an old prescribed practical activity the current course does not name: the effect of pH on an enzyme's activity; the question's note says what)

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
uses. Tag every relationship the candidate must *use* (not ones merely mentioned). Use the code strings exactly. A mole
calculation done by proportion of gram formula masses is still `n=m/GFM` with `mole-ratio`.

Chemical changes and structure: `ionisation-energies` (successive ionisation energies from a table or the data booklet added for an ion of higher charge)
Chemistry in society: `n=m/GFM`, `n=cV` (incl. c = n/V and V = n/c), `c1V1/n1=c2V2/n2` (a titration's concentration or volume through the mole ratio in one step), `mole-ratio` (amounts from a balanced equation or an ion-electron equation's mole ratio),
`molar-volume` (moles from a gas's volume and the molar volume, or back), `excess` (the limiting reactant and the reactant in excess found by calculation, and how much is left),
`%yield`, `%atom-economy`, `%by-mass`, `Eh=cmΔT` (incl. the enthalpy change per mole that follows), `hess-law` (equations reversed, multiplied and added, or a pathway), `bond-enthalpies` (bonds broken and made),
`pe-diagram` (an enthalpy change or activation energy read from a potential energy diagram, the reverse reaction's included), `rate=1/t` (relative rate), `average-rate`
Skills: `mean` (the mean of concordant titres or repeated results, rogue ones left out), `given-relationship` (a relationship supplied in the question: % alcohol by volume, an Rf value, salinity, a boiling-point rise)
Use `[]` for pure recall/explanation questions.

## Routine or non-routine — in Higher Chemistry
Non-routine parts come to about a fifth of a paper's marks at most: the open-ended questions (two a paper, 3 marks
each) and the parts that need a step, an insight or reasoning of their own. The question paper brief puts grade A marks
at about 30% (25% from 2026–27) and "applying knowledge and understanding of chemistry to new situations, interpreting
information and solving problems" at about 45%, but most of that applying is the practised kind: a learnt method or
answer used in a new context stays routine, and so does a demanding answer candidates learn. The reports (2022–2026)
state no single part's intended demand.

Routine (`true`): the standard method, applied as the course practises it. Whatever a kind of question needs every
time it is set is routine, even when the question does not point it out and many candidates miss it.
- Recall: state, name or define a term the course specification uses (first ionisation energy, electronegativity, an
  ionic bond, an enzyme, an essential amino acid, a free radical, dynamic equilibrium, the activated complex, a standard
  solution, concordant titres, hard water, rancid, denaturing); a type of reaction (addition, condensation, hydrolysis,
  oxidation, neutralisation), a functional group, an intermolecular force, a class of compound, a use; a colour change
  the course lists (dichromate orange to green, copper(II) oxide black to brown, Fehling's blue to brick red, Tollens'
  silver mirror, permanganate purple to colourless, bromine decolourised); the effect of a catalyst on equilibrium.
- Naming and drawing by the course's rules: systematic names and structural formulae of alcohols, carboxylic acids,
  aldehydes, ketones and esters (up to eight carbons), isomers, the products of an ester's hydrolysis, glycerol,
  isoprene, amino acids from a section of protein and a section or a dipeptide from amino acids; primary, secondary and
  tertiary alcohols classified; isoprene units identified and counted; the ionic formula or the name of a salt.
- Equations: balancing; the equation for an ionisation energy; an ion-electron equation completed with water, hydrogen
  ions and electrons; two ion-electron equations combined into a redox equation; a free radical step written from the
  species given; the oxidising or reducing agent identified.
- A calculation the course teaches, whatever its context: moles from masses, solutions and gas volumes; reacting
  quantities through a balanced equation; the limiting reactant and the excess; percentage yield, used forwards or to
  find a reactant's mass or cost; atom economy; a titration; Eh = cmΔT and an enthalpy of combustion from it; the energy
  for a given amount from ΔH; Hess's law from given equations; a bond enthalpy estimate, or a bond enthalpy found from
  ΔH; successive ionisation energies added; relative rate; ΔH and activation energy from a potential energy diagram. A
  calculation the question breaks into steps for the candidate is routine however long it is.
- The steps such a calculation always takes, pointed out or not: the mole ratio from the equation, gram formula masses
  from the data booklet's relative atomic masses, the data booklet's values (bond enthalpies, enthalpies of combustion,
  ionisation energies), equations reversed and multiplied in Hess's law, ΔH negative when heat is released, the mean of
  the concordant titres only, cm³ to litres and to kilograms of water, kilograms to grams, information the calculation
  does not need.
- Numeracy set in a chemical context (a proportion, a percentage, a dose per kilogram of body mass, a cost, a quantity
  scaled up or per mole), however many steps: the reports find it "generally" done well every year.
- A relationship given in the question used by substitution, rearranged or not (% alcohol by volume, 2023 Q5(a)(ii):
  most; an Rf value, salinity, a boiling-point rise).
- Reading values, trends and relationships from tables, graphs, chromatograms and the data booklet; a general statement
  linking a property to structure from given data; a value read from a calibration graph; plotting results; a curve or
  line the course teaches (an energy distribution at a higher temperature, a potential energy diagram from given Ea and
  ΔH, a catalyst's lower activation energy, an exothermic equilibrium's yield against temperature).
- An explanation candidates learn as an answer, "explain fully" included: trends in covalent radius, ionisation energy
  and electronegativity; why a second ionisation energy is much higher; boiling points down a group or a series in
  terms of London dispersion forces and electrons; how London dispersion forces and hydrogen bonds arise; why a molecule
  is polar; solubility from polarity and hydrogen bonding; a covalent network's high melting point; fats against oils;
  cleansing action; how emulsifiers work; denaturing; collision theory (concentration, surface area, temperature, a
  catalyst); equilibrium shifts with temperature, pressure and concentration; why an alcohol is secondary or cannot be
  oxidised; why an experimental enthalpy of combustion is low; an industrial choice from the factors the course lists.
- Practical work the course specifies: its apparatus named, chosen and drawn; its techniques described (a standard
  solution, a pipette and a burette, weighing by difference, collecting a gas, filtration, distillation, safe heating); a
  variable to keep the same; an improvement candidates are taught (insulation, a lid, a draught shield, titrating to
  concordance).
- A multiple-choice question asking for any of these.

Non-routine (`false`): the part asks for more than the standard method applied as practised.
- An open-ended question ("Using your knowledge of chemistry, …"): always non-routine.
- A convention, a rule or a reaction the question introduces, applied to a new case: a name from naming rules the
  question gives (a haloalkane, 2023 Q9(e)), a skeletal formula drawn or read (2025 Q12), the product when a reaction
  shown for one compound is applied to another, a reaction worked backwards (the hydroxycarboxylic acid that forms a
  given cyclic ester, 2023 Q3(a)(iii)), an unfamiliar technique's results interpreted (a compound named from its NMR
  spectrum, a spectrum drawn for another, 2024 Q10(b)–(c)). A value taken from such data, or a formula substituted, stays
  routine.
- A step or an insight particular to this question that it does not lead the candidate to: the alcohol from the
  hydrolysis of an isomeric ester, worked out from the carbons (2022 Q4(a)(iii)); a structure deduced from several clues
  (a haloalkane from its conversion and a negative Tollens' test, 2023 Q9(d)); why two components give one spot (2024
  Q4(b)(ii)); why two substances suit a comparison (the same number of electrons, 2026 Q2(b)); a reason only this
  situation has (water condensing when a gas equilibrium is cooled, 2025 Q7(b)); a yield over two steps worked back to
  one step's (2025 P1 Q20).
- Reasoning that links ideas the course teaches apart, rather than a learnt answer: which antioxidant suits fatty foods,
  from the structures' polarity (2024 Q5(d)(iv)(B)); why disulfide bonds make a protein resist heat (2026 Q8(c)); why a
  reagent must be acidified, from its ion-electron equation (2022 Q5(b)(ii)); the effect of a change on a system the
  course does not teach.
- Evaluating or designing an experiment the course does not teach, choosing which data make a fair test of a
  prediction (the hydrocarbons whose octane numbers to compare, 2026 P1 Q24), or finding a relationship in unfamiliar
  data rather than reading one.
- A calculation whose route neither the question nor the course's practice sets out: quantities to combine that the
  question has not linked, a quantity to work out that it neither gives nor names.
- A multiple-choice question that needs any of these: options only a candidate who takes the further step judges right.

The older courses are the CfE (2015–2018), Revised (2012–2015) and old (2007–2015) Highers; a part is judged against the
course it was set for (the old Higher's pH, electrolysis and half-life calculations were routine for it). For a part
these lists leave borderline, the reports (2022–2026) find that most candidates manage the course's calculations
(percentage yield, atom economy, Hess's law, bond enthalpies, titrations, molar volume), numeracy in a chemical context
and a formula given in the question; only some or a few manage a convention the question gives applied to a new case,
an unfamiliar spectrum interpreted, or reasoning that links two ideas.

## Challenging — in Higher Chemistry
Most of the parts the reports find challenging are routine tasks (definitions, practical work, explanations, formulae),
and some non-routine parts are not challenging. The reports (Qualifications Scotland, 2022–2026; courses/higher-chemistry/
reports/; part by part: course_reports.json, tools/reports.py) name, for Paper 2, 14–25 parts a year that only some or
a few candidates managed (a fifth to two fifths of its parts) and 8–22 that most or many managed; for Paper 1, 2–6 of
its 25 questions a year that only some answered (never "a few"), and 5–14 that most did. They define "most" as over 70%
(70% or more from 2025), "many" 50–69%, "some" 25–49%, "a few" (or "few") under 25%. Their "some candidates gained 2
marks" counts full marks. A part they do not name is judged by its kind. They judge whole papers ("more demanding than
intended", boundaries adjusted) but never a single part's demand: a paper's adjustment says nothing about its parts.
There are no reports before 2022 (2007–2020's labels rest on the kinds below).

Not challenging (`false`): what most candidates manage, year after year.
- The course's calculations in their usual form: percentage yield (2023 Q2(b)(ii), 2024 Q1(d)(i), 2026 Q10(a)(iii)),
  atom economy (2022 Q7(c), 2024 Q9(b)(i), 2025 Q7(c)(ii), 2026 Q10(c)(i)), Hess's law from given equations (2023
  Q2(b)(i), 2024 P1 Q18 and Q21, 2025 P1 Q17 and Q18, 2026 Q10(b)), bond enthalpies (2023 Q7(c)(ii), 2025 Q7(a)),
  titrations (2025 Q4(c)(ii)(C): many full marks; 2026 Q11(b)(iii)(B)), molar volume (2022 Q2(b)(i): many; 2024
  Q1(d)(iii)), masses, moles and concentrations (2025 Q8(a)(iii), 2026 Q11(a)(ii), 2025 P1 Q3), the energy from
  ionisation energies (2025 Q1(a)(ii)), relative rate (2024 P1 Q8), an enthalpy of combustion from an experiment (2023:
  "done well").
- Numeracy in a chemical context: quinine for an adult in a day (2023 Q5(c)), the cost of biodiesel (2024 Q6(d)), cups
  of coffee within a safe dose (2025 Q5(e)).
- A relationship given in the question, substituted (% alcohol by volume, 2023 Q5(a)(ii)).
- Terms most know: an enzyme (2022), an essential amino acid (2022–2025), the activated complex (2023), activation
  energy (2024), rancid (2024), a chain reaction's step named (2022, 2024, 2025), denaturing named (2023–2025), hard
  water, a standard solution, the effect of a catalyst on equilibrium, unsaturated, why tertiary alcohols are not
  oxidised (2026), hydrogen bonding named for ammonia (2023), the strongest force between molecules with O–H or N–H
  bonds (2026 Q8(b)(ii)).
- Naming and identifying by the course's rules: an ester (2022 P1 Q7), functional groups (2022 P1 Q9, 2025 Q5(d)(ii)),
  primary, secondary and tertiary alcohols (2022 P1 Q13, 2023 P1 Q21, 2025 P1 Q5, 2026 Q5(d)(i)), a structure from a
  systematic name (2025 P1 Q6 and Q9), glycerol drawn (2024 Q5(b)(i)), a full structural formula from a shortened one
  (2022 Q7(e)(ii)), a peptide or amide link circled (2022 Q6(a)(ii)(A), 2025 Q10(a)(i)), isoprene units identified and
  counted (2022, 2024, 2026), the products of hydrolysis named (2025 Q5(c)(ii)).
- Equations of the usual kinds: balancing (2022 Q2(a)), an ionisation energy's equation (2024 Q1(a)(ii), 2025 Q1(a)(i),
  2026 Q12(c)(i)), two ion-electron equations combined (2025 Q6(b)).
- Graphs and data of familiar kinds: a reaction time or a concentration read from a rate graph (2022 P1 Q18, 2023 P1
  Q5), the temperature rise that doubles a rate (2025 P1 Q13), an energy distribution chosen (2025 P1 Q14), a
  catalyst's activation energy marked (2023 Q6(b)(ii)), a range from the data booklet (2024 Q10(a)), the elements in a
  sample from emission spectra (2026 Q12(a)(i)).
- Multiple-choice statements on standard content: a pure covalent bond (2025 P1 Q1, 2026 P1 Q2), hydrogen bonding
  (2023 P1 Q2), alkanes' boiling points and London dispersion forces (2024 P1 Q14), rates at equilibrium (2024 P1 Q20),
  a catalyst (2025 P1 Q19, 2026 P1 Q19), soaps' cleansing action (2022 P1 Q12, 2023 P1 Q18), polarity in chromatography
  (2026 P1 Q20), the most reproducible results (2026 P1 Q22).
- Practical answers candidates are drilled in: preventing heat loss (2024 Q6(c)(ii)), why an experimental enthalpy of
  combustion is lower (2025 Q4(a)(iv)), why a water bath (2026 Q7(b)(iii)(A)), a colour change (2026 Q7(b)(iii)(B)), the
  average of concordant titres (2026 Q11(b)(iii)(A)), seeing an end-point clearly (2024 P1 Q24).

Challenging (`true`): the kinds of task the reports find only some or a few candidates manage, year after year.
- An open-ended question: always ("a proportion of candidates did not attempt the open-ended questions", every year).
- Practical work, weaker in every report ("approximately 10 marks"):
  - drawing or completing a labelled diagram of assembled apparatus that would work (labels missing, closed systems,
    tubes open to the air): 2022 Q6(a)(iv) (some), 2023 Q10(d)(i) (some), 2024 Q6(a)(ii)(A), 2025 Q7(c)(i) and 2026
    Q7(c)(i) (a few); a pipette drawn (2022 Q11(c)(i), a few);
  - describing a technique: a standard solution prepared (2022 Q11(b), a few), weighing by difference (2023 Q10(a),
    some), a pipette prepared and used (2024 Q7(b)(i)(B), a few), a burette's solution run onto the scale before the
    first reading (2026 Q11(b)(ii), a few);
  - choosing or naming apparatus: for a titration (2022 P1 Q25), to measure 45 cm³ accurately (2024 P1 Q23), the
    volumetric flask (2025 Q4(c)(i)); the residue and the filtrate (2024 P1 Q22): some;
  - a variable to keep the same (2024 Q6(c)(i), a few; 2025 Q9(d)(ii), named as weak), why a beaker must be dry (2025
    Q6(c)(ii), some), two improvements to a procedure (2026 Q11(a)(iii), some);
  - chromatograms interpreted: which shows a pure product (2026 P1 Q21, some), why only three spots (2024 Q4(b)(ii), a
    few).
- A statement of the course specification that must be exact ("accurately recall and use statements from the course
  specification", every report): first ionisation energy (2022 Q1(b)(i), some), an ionic bond (2025 Q1(b)(i), a few),
  electrostatic attraction (2026 Q1(a)(ii)(A), some), how emulsifiers are made (2022 Q4(c)(i), a few; 2026 P1 Q15, some)
  and what they do (2023 Q3(c), a few), why antioxidants are added to food (2022 Q6(b)(i), a few), why fats and oils
  belong in a balanced diet (2024 Q5(a), a few), what the area under an energy distribution curve represents (2023
  Q6(b)(i)(A), a few; 2026 Q4(e)(i), some), isoprene's systematic name (2024 Q5(e)(iii)(A)) or structure (2026 Q5(b)(i)):
  some; denaturing explained fully (2022 Q6(a)(iii), 2026 Q6(c)(ii): some). The terms most know (above) are not
  challenging.
- An explanation in terms of bonding and intermolecular forces, above all "explain fully":
  - how a force arises: hydrogen bonding (2022 Q1(c)(i), a few), London dispersion forces (2026 Q2(a), a few); why a
    molecule is polar (2026 Q2(c), a few; 2023 Q7(c)(i), some); the strongest force in a polar molecule without O–H or
    N–H bonds (bromoethane: permanent dipole–permanent dipole, 2023 Q9(a)(ii), a few);
  - a covalent network against molecules (silicon oxide's melting point: 2023 Q2(b)(iii), a few; 2024 Q2(c), some,
    marks lost for "molecules" or an intermolecular force); a molecular liquid's bonding and structure deduced (2024
    Q9(a)(ii), some); boiling points rising along a series (2022 Q1(c)(ii), some; the noble gases, 2025 Q2(c), many);
  - why one ion's second ionisation energy is higher than another's (2025 Q1(a)(iii), a few);
  - how a catalyst gives more successful collisions (2026 Q4(b), a few);
  - an equilibrium shift explained: pressure (2026 Q7(a)(iii)(B), a few), a product removed (2023 Q6(c)(ii)(A), some),
    a reagent added to a coloured equilibrium (2025 P1 Q23, 2026 P1 Q18, some), a change of state on cooling (2025 Q7(b),
    named as weak);
  - structure and properties in a new molecule: disulfide bonds and heat (2026 Q8(c), a few), vitamin E against vitamin C
    in fats (2024 Q5(d)(iv)(B), a few), why water does not wash capsaicin away (2025 Q10(b), some), why aspartic acid is
    acidic (2026 Q8(b)(i)(B), some);
  - why dichromate must be acidified (2022 Q5(b)(ii), a few; 2026 Q7(b)(iii)(D), some).
- Formulae ("the use of chemical formulae" is advised every year): a carboxylate salt's ionic formula (copper(II)
  ethanoate 2022 Q11(a)(ii), sodium myristate 2024 Q5(e)(i): a few; potassium ethanoate 2025 Q4(c)(iii)(A), some), its
  structural formula (sodium oxalate 2026 Q11(b)(iii)(C), a few) or its name from the formula (calcium propanoate 2023
  Q3(d), some); a group ion's charge (azide, 2024 Q2(a)(iii), some); moles of ions in a formula (2024 P1 Q16, 2025 P1
  Q21: some; 2022 P1 Q6: many).
- Redox beyond two half-equations to add: an overall equation with species to cancel (2023 Q6(d)(i), a few), the
  reducing agent picked out (2023 Q6(d)(ii); carbon, 2024 Q1(d)(ii): some), the redox reaction or equation chosen (2022
  P1 Q5, 2026 P1 Q5: some), an ion-electron equation completed (2026 Q7(b)(iii)(C), some), the catalyst ion in a
  two-step reaction (2026 P1 Q16, some), the free radical a molecule forms (2026 Q4(d)(ii), a few), a propagation step
  written (2022 Q10(b)(ii)(B), a few).
- A structure or a name that needs a step of its own: the other product of an isomeric ester's hydrolysis (2022
  Q4(a)(iii), a few), the acid from an ester's traditional name (geranyl acetate, 2023 Q5(b)(ii)(C), a few), a
  hydroxycarboxylic acid from its cyclic ester (2023 Q3(a)(iii)) or an amino acid from a protein and a table (2023
  Q3(b)(ii)): some; a dipeptide (2026 Q8(a)(ii)) and a sequence from fragments (2025 Q5(b)(i)): some; a name or a formula
  by a convention the question gives (haloalkanes 2023 Q9(e), skeletal formulae 2025 Q12(c): a few); an NMR spectrum
  named or drawn (2024 Q10(b), a few; (c), some); a hydrogen bond drawn to a protein (2024 Q4(a)(iv)(C), a few).
- A chemical test with its result, chosen to tell two compounds apart: an alcohol from a ketone (methanol and propanone,
  2023 Q5(b)(i), a few), an unsaturated from a saturated compound (2025 Q10(a)(ii), some); an oxidising agent suggested
  (2025 Q4(b)(ii)(A), some), what copper(II) oxide shows (2026 Q6(a)(ii), some).
- A calculation that turns on a trap the reports name:
  - the excess left unreacted (2024 Q9(b)(iii), a few; 2026 P1 Q17, some: "practise questions involving excess and
    limiting reagents"; though 2025 Q8(a)(ii) went well);
  - a percentage yield worked backwards to a reactant's mass (2025 Q8(a)(i), a few full marks) or across two steps
    (2025 P1 Q20, some);
  - Hess's law with equations to scale by large coefficients (2022 Q7(e)(i), a few), where simple multiples go well;
  - a chain through moles and the molar volume (2023 P1 Q23, some), moles in a percentage solution or a mixture (2022
    Q8(c), a few; Q10(c), some), a rate turned into the time for a mole (2026 Q10(c)(ii), some), a unit the answer asks
    for (per mole, grams per litre, kilojoules per gram, milligrams, whole pence: advised in 2024–2026);
  - an enthalpy change read from a potential energy diagram (2024 P1 Q17, some), the uncatalysed pathway added to a
    catalysed diagram (2024 Q6(a)(ii)(B), a few);
  - a given relationship with a step of its own (the particles a formula unit gives, then the rise added to 100 °C, 2026
    Q1(b)(ii), some).
  A standard calculation that went less well in one year only (an enthalpy of combustion, 2026 Q5(c)(ii); a bond
  enthalpy calculation, 2026 Q7(a)(iii)(C): some full marks) is not challenging by its kind.
- A graph described in words: the effect of pH on a rate, with its optimum (2025 Q9(d)(iii), a few).
- Industrial suggestions beyond the course's stock answers: why one method is preferred (2024 Q9(c)), another way profit
  is maximised (2025 Q8(b)(ii)): some; recycling marked on a flow diagram most manage (2026 Q7(a)(i)).
- A question that looks like a familiar one but asks something else: an alcohol told from a ketone (acidified
  dichromate or hot copper(II) oxide; the aldehyde tests do not tell them apart), the strongest force in a polar molecule
  without hydrogen bonds, the uncatalysed line on a catalysed diagram, the burette's step before the first reading.
