# Advanced Higher Chemistry: classification vocabulary

The course's own vocabulary for the classification: its topics and its relationships. The fields themselves are defined
for every course in `shared/classification/fields.md`, and the kinds of task are the sciences'
(`shared/classification/kinds/sciences.md`); `docs/courses/classification.md` says how a course is classified. Use the
codes exactly.

## Topics
A part's topic is the content its marks test (`INORG`, `PHYS`, `ORG`, or `RES` for Researching chemistry: a titration,
a gravimetric analysis, a stoichiometric calculation, a technique's steps); its skills are the `SKILLS` topics it also
tests, and its topic too only when it tests nothing else (apparatus). A question's unit is the content unit with most
of its marks, `SKILLS` only when it has no content topic.

The marks decide, not the context: an energy or a wavelength from E = Lhc/λ is `INORG.spectra` wherever the light comes
from (a flame, a dye, a complex, a bond broken by light), as is atomic spectroscopy used to identify or measure an
element. Colour from d–d transitions is `INORG.colour`, from a conjugated system `ORG.colour`. A transition metal's
configuration is `INORG.transition_metals`, any other `INORG.orbitals`; oxidation numbers and redox, of any element,
`INORG.transition_metals`. Sigma and pi bonds and hybridisation are `ORG.molecular_orbitals` in any molecule; a shape
or a bond angle from electron pairs `INORG.shapes`. Naming a compound, drawing its formula (full, shortened, skeletal)
or writing its molecular formula is `ORG.formulae`, whatever its class; drawing a reaction's product is the reaction's
topic. A reaction takes its reactant's class: substitution and elimination of haloalkanes `ORG.haloalkanes`, whatever
they make (an ether by the Williamson synthesis, a nitrile, an alkene); dehydration, oxidation, alkoxides and
esterification of alcohols `ORG.alcohols_ethers`; additions to alkenes `ORG.alkenes`; reductions with lithium aluminium
hydride, the oxidation of aldehydes and the reactions of acids, acid chlorides, esters, nitriles and amides
`ORG.carbonyls`; substitution at a benzene ring `ORG.aromatics`; two or more steps, or the choice of a route,
`ORG.synthesis`. Hydrogen bonding and the boiling points or solubility of alcohols, ethers and amines take their
class's topic; all isomerism is `ORG.isomerism`. An equilibrium constant is `PHYS.equilibrium`, a solvent extraction's
included (with `RES.preparative`, which has the extraction's steps). A percentage yield and why it falls short are
`RES.stoichiometry`, whatever was made. An empirical formula from elemental microanalysis is `ORG.composition`; of a
salt, an oxide or a hydrate `RES.stoichiometry`, or `RES.gravimetric` from heating to constant mass. Weighing is
`RES.gravimetric`, as the specification places it.

A context the course does not teach (carbon-13 NMR, photoelectron spectroscopy, polarimetry, a phase diagram, a
reaction the question shows: an aldol, a Diels–Alder, a ring opened) takes the content topic its answer needs, with
`SKILLS.data`, or `SKILLS.data` alone when the part only reads or processes the data. A relationship given in the
question takes the topic of the chemistry it describes (the Rydberg relationship `INORG.spectra`, an Arrhenius
expression `PHYS.kinetics`, specific rotation `ORG.isomerism`, PV = nRT for a gram formula mass `RES.stoichiometry`); a
proportion or a conversion with no course content behind it is `SKILLS.data`. Higher Chemistry's content, which the
course builds on, takes the topic it serves: mole calculations `RES.stoichiometry`, Hess's law and bond enthalpies
`PHYS.feasibility`, ion-electron equations `INORG.transition_metals`, collision theory `PHYS.kinetics`, free radical
chain steps `ORG.reactions`.

Kinds in this course: naming a compound or a complex, drawing a structural or skeletal formula, an isomer, a
mechanism's curly arrows or its intermediate, and writing an electronic configuration, quantum numbers, an oxidation
number, a shape, a formula, an equation or an expression (a rate equation, K, Ka, KIn) by the course's rules are
`recall`, as stating a term is; one data booklet relationship used once (an energy from a wavelength, a pH, ΔH°, ΔS° or
ΔG° from standard values, ΔG° at a temperature, the temperature where ΔG° = 0, a buffer's pH from given
concentrations, a rate constant) is `formula`, and so is an order from initial-rate data; a titration, a back
titration, a gravimetric analysis, an empirical formula, a K from initial amounts, a weak acid's pH through its pKa, a
ppm or a percentage through several steps are `calculation`; reading a spectrum, a calibration graph or a titration
curve is `graph`; a structure deduced from several spectra and analyses is `explanation`; a technique's steps,
apparatus, a control and an improvement are `experimental`.

The current course is the Advanced Higher specification in force since session 2019–20 (papers from 2020, set but not
sat; none in 2021): Section 1, 25 multiple-choice marks; Section 2, 85. Its 2026 edition (a 100-mark paper from
2026–27) changes the exam, not the content ("no change to teaching and learning", the 2026 report). The CfE AH papers
(2016–2019: Section 1, 30 marks; Section 2, 70) were set for a course with the same four areas and key areas: their
questions are on the course, and the contexts they explain as they set them (a radius ratio, paramagnetism, a Grignard
reagent, Lewis acids, photoelectron spectroscopy, ΔG° = −2.30RT log K) bring what they need. The Revised AH papers
(2013–2015: Section A, 30 marks; Section B, 70) were set for a course with the same content in all but wording, and
share questions with the old AH papers of those years. The old AH (2007–2015: Section A, 40 marks; Section B, 60) was
set for a course in three units (Electronic Structure and the Periodic Table; Principles of Chemical Reactions; Organic
Chemistry) with prescribed practical activities (PPAs), part of whose content is off it (`OFF`).

### INORG — Inorganic chemistry
- `INORG.spectra` — Radiation and atomic spectra
- `INORG.orbitals` — Orbitals and electron configuration
- `INORG.shapes` — Shapes of molecules and polyatomic ions
- `INORG.transition_metals` — Transition metals and oxidation states
- `INORG.complexes` — Ligands and complexes
- `INORG.colour` — Colour of complexes
- `INORG.catalysis` — Transition metal catalysts

### PHYS — Physical chemistry
- `PHYS.equilibrium` — Chemical equilibrium
- `PHYS.acids_bases` — Acids, bases and pH
- `PHYS.buffers_indicators` — Buffers and indicators
- `PHYS.feasibility` — Reaction feasibility
- `PHYS.kinetics` — Kinetics

### ORG — Organic chemistry and instrumental analysis
- `ORG.molecular_orbitals` — Molecular orbitals and hybridisation
- `ORG.colour` — Colour in organic molecules
- `ORG.reactions` — Reaction mechanisms
- `ORG.formulae` — Formulae and systematic names
- `ORG.haloalkanes` — Haloalkanes
- `ORG.alcohols_ethers` — Alcohols and ethers
- `ORG.alkenes` — Alkenes
- `ORG.carbonyls` — Aldehydes, ketones and acids
- `ORG.amines` — Amines
- `ORG.aromatics` — Benzene and aromatic compounds
- `ORG.synthesis` — Synthetic routes
- `ORG.isomerism` — Isomerism and stereochemistry
- `ORG.composition` — Microanalysis and mass spectrometry
- `ORG.infrared` — Infrared spectroscopy
- `ORG.nmr` — Proton NMR spectroscopy
- `ORG.pharmaceutical` — Pharmaceutical chemistry

### RES — Researching chemistry
- `RES.stoichiometry` — Stoichiometric calculations
- `RES.gravimetric` — Gravimetric analysis
- `RES.volumetric` — Volumetric analysis
- `RES.colorimetry` — Colorimetry
- `RES.preparative` — Preparing and purifying products
- `RES.purity` — Melting points and TLC

### SKILLS — Skills
Cross-cutting: tested beside a content topic, or a part's topic when it tests nothing else.
- `SKILLS.apparatus` — Common chemical apparatus
- `SKILLS.experimental` — Planning and evaluating experiments
- `SKILLS.data` — Graphs and tables

### OFF — Old course topics
Not on the current course: the old AH's content (the 2007–2015 old AH papers) that the current course does not have. The
Revised and CfE AH's content is the current course's.
- `OFF.bonding` — Lattices and bonding
- `OFF.conductors` — Semiconductors and superconductors
- `OFF.periodic` — Oxides, chlorides and hydrides of the periodic table
- `OFF.thermochemistry` — Born–Haber cycles and other enthalpy changes
- `OFF.electrochemistry` — Electrochemical cells
- `OFF.equilibria` — Bases, solubility and equilibria
- `OFF.analysis` — Analytical techniques
- `OFF.organic` — Organic chemistry
- `OFF.practicals` — Prescribed practical activities
- `OFF.other` — Other topics

Still on the current course, though they may look old: quantum numbers and orbital box notation, the hydrogen spectrum
and flame colours, VSEPR and electron dot diagrams, dative bonds, ligands, the spectrochemical series and complexes'
names, oxidation numbers and ion-electron equations, heterogeneous and homogeneous catalysts, equilibrium constants
and temperature, the partition coefficient (now an extraction's equilibrium constant), conjugate pairs, Ka and pKa,
buffers and indicators, entropy and the third law, the feasibility temperature, rate equations from initial rates,
Hess's law and bond enthalpies (Higher's), free radical chain steps, hybridisation, SN1 and SN2, Markovnikov's rule, the
Williamson synthesis, nitriles, acid chlorides, amines, benzene's substitutions, optical and geometric isomers,
elemental analysis, mass spectra, infrared and NMR, agonists and antagonists and the structural fragment (the old
course's "pharmacophore"), back and complexometric titrations, gravimetric analysis with dimethylglyoxime, heating to
constant mass, colorimetry, reflux, recrystallisation, mixed melting points. So are the contexts the papers explain as
they set them (carbon-13 NMR, photoelectron spectroscopy, aldol, Diels–Alder and Grignard reactions, tautomers,
ozonolysis, Lewis acids, spin states, a phase diagram, PV = nRT, an Arrhenius expression, specific rotation, bond
order): a part on one of these is on the course when the question gives what it needs.

## Relationships (`formulas`) — which relationships a question needs
Codes are the relationships of the data booklet's page 4, "Relationships for Higher and Advanced Higher Chemistry": all
its Advanced Higher relationships and the Higher ones the course's stoichiometry uses (Eh = cmΔT, atom economy and the
rates are left out: neither the specification nor an AH paper uses them), plus the relationships the specification
states without the booklet printing them (Rf, ppm, the rate equation) and a few methods every calculation of a kind
uses. An expression only written down isn't used.

Inorganic chemistry: `c=fλ` (incl. a wavelength from a wavenumber), `E=Lhf` (incl. E = hf for one photon), `E=Lhc/λ` (incl. E = hc/λ for one photon, and the wavelength from an energy)
Physical chemistry: `K=[C]^c[D]^d/[A]^a[B]^b` (a K or a concentration calculated, a solvent extraction's included), `Kw=[H3O+][OH-]` (incl. Kw at another temperature),
`pH=-log[H3O+]` (incl. [H3O+] = 10^−pH), `pOH=-log[OH-]`, `pH+pOH=14`, `pKa=-logKa` (incl. Ka from pKa), `pH=½pKa-½logc` (incl. a weak acid's concentration or [H3O+] from its pH),
`pH=pKa-log([acid]/[salt])`, `pH=pKIn±1`, `ΔH°=ΣΔHf°` (products less reactants), `ΔS°=ΣS°` (products less reactants), `ΔG°=ΣΔGf°` (products less reactants),
`ΔG°=ΔH°-TΔS°` (incl. the temperature at which ΔG° = 0, where a reaction becomes or stops being feasible),
`rate-equation` (an order from initial rates, the rate constant and its units, a rate or a concentration from the rate equation), `hess-law` (equations reversed, multiplied and added: enthalpy or free energy changes), `bond-enthalpies` (bonds broken and made)
Researching chemistry: `n=m/GFM`, `n=cV` (incl. c = n/V and V = n/c), `c1V1/n1=c2V2/n2` (a titration's concentration or volume in one step; incl. c1V1 = c2V2 for a dilution), `mole-ratio` (amounts from a balanced equation, through one equation or several),
`molar-volume` (moles from a gas's volume and the molar volume, or back; gas volumes compared through an equation are `mole-ratio` alone), `excess` (the reactant in excess and how much is left), `back-titration` (the excess titrated and the amount that reacted found by difference),
`%yield` (incl. a reactant's mass from a yield), `%by-mass` (an element's percentage in a compound, a component's percentage of a sample, and a solution's percentage by mass), `ppm` (incl. mg per kg or per litre converted),
`empirical-formula` (from masses, percentages or combustion products), `Rf`
