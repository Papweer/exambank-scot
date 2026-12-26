# Advanced Higher Chemistry: classification vocabulary

The course's own vocabulary for the classification: its topics, its relationships, and what challenging looks like in
it. The fields themselves are defined for every course in `shared/classification/fields.md`, and the kinds of task are
the sciences' (`shared/classification/kinds/sciences.md`); `docs/courses/classification.md` says how a course is
classified. Use the codes exactly.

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

## Challenging — in Advanced Higher Chemistry
Most of the parts the reports find challenging are standard tasks (statements from the specification, practical
techniques, colour, mechanisms, multi-step stoichiometry), and some unfamiliar parts are not challenging. The reports
(Qualifications Scotland, 2022–2026; courses/ah-chemistry/reports/; part by part: course_reports.json, tools/reports.py)
name, for Section 2, 17–31 parts a year that only some or a few candidates managed (a quarter to nearly half of its
62–68 parts) and 7–16 that most managed; for Section 1, 2–7 of its 25 questions a year that only some answered and 5–12
that most did. The item data printed with the marking instructions (2022–2026: each Section 2 part's average mark, each
Section 1 question's choices) agree: 42–55% of Section 2's parts and 3–10 of Section 1's questions averaged under half,
so about half a paper's parts are challenging. The reports define "most" as over 70% (70% or more from 2025), "many"
50–69%, "some" 25–49%, "a few" (or "few", "very few") under 25%. From 2024 they also say what "most" or "many"
candidates did not do: "most did not" leaves under 30% who did, "many did not" under half; both are challenging. Their
"few candidates gained 2 marks" counts full marks. A part they do not name is judged by its kind. They judge whole
papers (Section 2 more demanding than intended or expected every year, boundaries adjusted) and list parts that "proved
more challenging than intended" (2022): how candidates did. There are no reports before 2022 (2007–2020's labels rest on
the kinds below).

The measured shares put the line lower than the reports' words suggest: a part that looks standard is often under half
at Advanced Higher. In Section 2 a part not named in the lists below is challenging unless it is one of the kinds most
candidates manage; in Section 1 a quarter of the questions are challenging, most often a statement about standard
content set against close distractors (measured under half: an indicator chosen for a titration, CfE 2017 P1 Q6;
feasibility judged from the signs of ΔG°, ΔH° and ΔS°, 2017 P1 Q8; an order read from a rate graph, 2024 P1 Q13; a weak
acid's equilibrium shifted, 2024 P1 Q7; a mechanism's intermediates, 2024 P1 Q18; configurations and blocks, 2017 P1
Q1). Also measured under half though they look standard: an NMR shift read from the correlation chart and environments
counted (2024 Q6(b)(i), (iii)), an indicator chosen from a titration curve (2024 Q11(a)(ii)), a product drawn by analogy
with a reaction shown (2024 Q2(d)(iii), Q12(b)(ii)), sigma and pi bonds explained by their overlap (2024 Q4(b)), and a
two-step mass and percentage calculation with every value given (2024 Q2(c)(ii)). Practical steps asked "in full" are
less often missed than the reports' words suggest when the scheme credits the main step (2024 Q3(d)(ii), Q9(b)(i)(A):
over half).

Challenging is how candidates did, not what the setters meant: a part meant to be easy can be done badly (2022 Q8(a),
"not intended to be challenging but it was"; 2026 Q3(a)(i)(B), "one of the less-demanding questions", few; the
specification's statements, "low demand", missed every year), and "expected to be challenging" says nothing of how
candidates did until the report says it.

Not challenging (`false`): what most candidates manage, year after year.
- The data booklet's Advanced Higher calculations in their usual form: an energy from a wavelength or back (2022
  Q6(c)(ii), 2024 Q3(b)(ii), 2025 Q8(a)), a weak acid's pH or [H3O⁺] (2022 Q3(b)(i), 2024 Q7(a)(ii), 2025 Q2(b)(ii)), a
  buffer's pH (2024 P1 Q10, 2025 P1 Q9), feasibility (2022 Q2(a), 2024 P1 Q11), ΔH° from enthalpies of formation (2024
  Q10(a)(i)), the temperature beyond which a reaction is not feasible (2025 Q4(a)(i)(C)), orders and the rate constant
  (2023 Q2(a), 2024 Q1(a)(i), 2025 Q12(a)(i) and (iv)), the order from a mechanism (2025 P1 Q12), a K expression (2024
  Q8(a)(i)).
- Stoichiometry in its usual form: iron's mass from a titration (2022 Q7(b)(ii), 2025 Q6(a)(ii)), a percentage yield
  (2022 Q8(d)(ii)), an empirical formula from an analysis or percentages (2022 P1 Q20, 2023 P1 Q22), a dilution's volume
  (2022 Q10(b)(i)).
- Terms and recognition most know: a racemic mixture named (2025 Q1(d)) and placed on a graph (2026 Q10(c)(ii)(A)), a
  chiral centre circled (2024 Q1(b)(i)), the coordination number (2023 Q5(c)(ii), 2024 Q3(c)(i)), a drug classified
  (2024 Q2(c)(i), 2026 Q11(b)(i)), the active site (2026 Q11(a)(i)), an amine's type (2022 Q8(c)(i)), reduction or
  addition named (2024 Q10(c), 2026 Q7(a)(i)), an α-hydrogen circled (2025 Q11(b)(i)(A)), a p orbital and a 2p
  electron's quantum numbers (2022 Q1(a)), heat's effect on electrons (2026 Q1(c)(i)), why a pi bond breaks (2026
  Q7(a)(ii)(A)(II)), a primary standard's characteristic (2022 Q7(b)(i), 2026 Q5(a)(ii)(A)), oxidation numbers (2022
  Q2(c), 2023 Q1(a)(iii)(A)), sigma bonds counted (2023 Q1(a)(iii)(B), 2026 P1 Q14), SiF4's shape (2022 Q3(b)(iii)), a
  molecular formula from a skeletal one (2025 Q5(a)(i)), a bond from an infrared spectrum (2022 Q4(b)(ii), 2025 Q5(b)(i),
  2026 Q12(c)(ii)), how an emission line arises (2024 Q3(b)(i), 2025 P1 Q1).
- Multiple-choice statements on standard content: heterogeneous catalysts (2022 P1 Q4), order (2022 P1 Q10), only sigma
  bonds (2022 P1 Q13), a haloalkane with cyanide then hydrolysis (2022 P1 Q16), mirror images (2022 P1 Q19), a compound
  from mass spectrum peaks (2022 P1 Q21), configurations and blocks (2023 P1 Q1 and Q3, 2024 P1 Q2, 2026 P1 Q1), a
  chromophore's transition (2023 P1 Q12), hydrogen bonding (2023 P1 Q13), an isomer (2023 P1 Q17), geometric isomers
  named (2024 P1 Q21, 2026 P1 Q21), a common structural fragment (2024 P1 Q25), a base (2025 P1 Q8), weak and strong
  acids compared (2025 P1 Q11), a formation equation (2025 P1 Q13), an entropy increase (2025 P1 Q14), an alcohol and an
  ether (2025 P1 Q16), the electrophile (2025 P1 Q18), geometric isomers defined (2025 P1 Q19), NMR's radiation (2025 P1
  Q21), a melting point after purification (2025 P1 Q23), conjugate pairs (2026 P1 Q6), an indicator (2026 P1 Q7), Ka
  and strength (2026 P1 Q10), entropy (2026 P1 Q11), a first-order graph (2026 P1 Q12), amines (2026 P1 Q18), a reaction
  sequence (2026 P1 Q19), an addition product named (2026 P1 Q20).
- Practical answers candidates are drilled in: heating under reflux named (2022 Q4(a)(i)(A), 2026 Q8(a)(i)(A)), vacuum
  filtration as faster (2024 Q2(a)(ii)), why a product is recrystallised (2022 Q4(a)(iii)(B)), making sure a
  precipitation is complete (2025 Q3(b)).
- Unfamiliar data read for values, or a reaction followed by direct analogy: a phase diagram (2025 Q12(b)), a crown
  ether named and drawn (2023 Q8(a)(i), most; (ii), many), a ring opened (2026 Q7(c)(i)), a zwitterion's charges from
  curly arrows (2022 Q11(c)).

Challenging (`true`): the kinds of task the reports find only some or a few candidates manage, year after year.
- An open-ended question: always ("poorly answered", few full marks, answers "not at Advanced Higher level": 2022 Q4(d),
  2023 Q4 and Q9, 2024 Q5 and Q12(d), 2025 Q4(b)(ii), 2026 Q4 and Q9).
- A statement of the course specification that must be exact (about 15 marks a paper, 12 in 2026; "demanding",
  2022–2024, and advice to learn them every year): what splits d orbitals (repulsion by the ligands' electrons, 2022 Q5(a), a few), a nucleophile (what it is,
  not what it does, 2022 Q8(b)(i)), an antagonist in both its parts (2022 Q10(a)), how NMR peaks arise (2022 Q4(c)(iii)),
  the conditions for cis and trans isomers (2022 Q6(b)(i), a few full marks) and in a ring (2023 Q10(b)(iii)(A), few), a
  line's energy as the gap between levels (2023 Q1(a)(i), few full marks), a series of lines (2026 Q1(c)(ii), some), why
  a halogen polarises (2023 Q10(b)(i), very few), the electrophile (2023 Q11(a)(i), some), homolytic fission and its
  mixture of products (2024 Q12(c)(i) and (ii); 2025 Q8(b)(ii), some), NMR's radiation in words (2024 Q6(a)(i), most did
  not; most chose it in 2025 P1 Q21), the Pauli principle related to a diagram (2024 Q3(a)(i)), tetradentate (2024
  Q3(c)(ii)), why zinc is not a transition metal (its ion, 2024 Q9(a)), optical isomers' equal and opposite rotation
  (2025 Q1(c), few), water as amphoteric in an equation (2025 Q6(b)(ii), few), ΔG against ΔG° (2026 Q3(a)(i)(B), few),
  why a solution is standardised (an accurate concentration, not a "known" one, 2026 Q5(a)(ii)(B), some), both effects
  of impurities on a melting point (2026 Q8(a)(iv), few full marks). The terms most know (above) are not challenging.
- Researching chemistry, "consistently ... more demanding" (2022) and "poorly answered" (2023–2025), about 22–24 marks a
  paper:
  - a technique's steps in full, as the specification lists them: solvent extraction (shaking missed: 2022
    Q11(b)(i)(A), 2025 Q5(d)(i): a few) and its improvement, repeated with smaller volumes of solvent (2022 Q11(b)(ii),
    2026 Q10(b)(ii)(C): few), a back titration (2023 Q7(d)(i), few), recrystallisation (2023 Q11(d); 2026 Q8(a)(ii), few
    full marks), drying to constant mass (2023 Q3(a)(ii), few), a pure dry solid from a mixture (2025 Q10(b)(ii), some),
    atomic absorption to measure, not to identify (2026 Q2(c), a few full marks);
  - a choice or a reason about technique: one that both purifies and identifies (2022 P1 Q24), a chromatogram's impurity
    (2022 P1 Q25), a primary standard (2023 P1 Q23), mass spectrometry destroying its sample (2023 P1 Q19), a control
    substance as a solid (2023 Q7(d)(ii), some), a colorimeter's filter and blank (2025 P1 Q24), purity from an NMR
    spectrum (2023 Q11(e)(iii)(A), few), no concordant titres from separate samples (2024 Q11(a)(iii)).
- Colour explained (the reports' "great deal of confusion", 2023: HOMO–LUMO for complexes, emission for absorption): a
  complex's colour explained fully (2023 Q5(d)(i), 2026 Q3(a)(ii)(B): few full marks; 2025 P1 Q5, some), splitting
  judged from colours (2024 P1 Q4) or in a tetrahedral complex (2025 P1 Q6): some; the stronger ligand named from spectra
  (2023 Q5(d)(ii), few); a chromophore circled with its carbonyl (2022 Q6(a)(i)); an indicator's colour change through
  its conjugation (2025 Q2(c)(i), some).
- Mechanisms drawn or explained: a halogen's cyclic intermediate, with full bonds and the charge on the halogen (2023
  Q10(b)(ii), very few), a hydrogen halide's addition (2023 Q10(c)(i), few), an SN2 mechanism with an alkoxide (the
  sodium bonded to it, 2026 Q6(a)(iii), few), one nucleophilic attack arrow (2022 Q8(b)(ii)), arrows in an aromatic
  ring (2023 Q11(a)(ii)(A), some); the rate-determining step explained, not named (2024 Q1(a)(iii)), the minor product
  explained by the carbocation, not by stating Markovnikov's rule (2024 Q12(b)(iii)), a carbonyl carbon attacked (a
  partial charge, 2026 Q7(a)(ii)(A)(I)), the ring carbon attacked (2026 Q7(c)(ii)): some.
- Organic identification and naming that needs care: a class of compound from a structure (an amide, 2022 Q8(c)(ii); an
  acid chloride, 2024 Q2(d)(i)), a reaction type from structures (condensation, 2024 Q2(d)(ii); reduction, 2023 Q11(b),
  2025 Q10(b)(i); 2026 Q8(b)(i)), a reagent (for hydration, 2024 Q12(b)(i); for an amide, 2023 Q11(c); to oxidise, 2026
  Q8(b)(ii)), a product named as a compound ("hydrochloric acid" for HCl, 2022 Q8(b)(iv)), an ether's and a nucleophile's
  names (methoxyethane, ethoxide: 2026 Q6(a)(ii) and (iv), some), a complex's name spelled exactly (fluorido, 2022
  Q5(b)(ii)(B)), a skeletal formula drawn (2024 Q10(d)), a branched ester (2025 Q11(a)(iii), some), tertiary structures
  (2025 P1 Q17), routes to an acid (2024 P1 Q15), a reagent that does not react (2026 P1 Q16), geometric isomers from
  shortened formulae (2023 P1 Q18), stereoisomers counted (2024 P1 Q22), an amino acid with acid and base (2024 P1 Q17),
  hydrogen bond acceptors counted (2025 Q7(b)(ii)(B), some).
- Structure determination beyond one reading: environments where symmetry misleads (a phenyl group's three, 2022
  Q4(c)(i): most said one), a fragment with its charge (2025 Q5(a)(ii), some; 2026 Q12(b)(ii), few), splitting with no
  neighbouring hydrogens (2026 Q12(d), some), the absorption that shows a product formed (2023 Q11(e)(i)(A), few).
- A calculation that turns on a trap the reports name, above all stoichiometry with National 5 relationships to rearrange
  and units to convert ("often poorly done", 2023; "numeracy skills, such as simple proportion", 2024):
  - ppm and percentages: a ppm concentration (2024 Q11(b)(ii), most did not), a percentage by mass from a concentration
    (2022 Q3(b)(ii)), a volume from a percentage concentration (2025 Q10(a)(i), some), mol l⁻¹ to mg l⁻¹ (2026 Q5(b),
    some), g l⁻¹ from a precipitate whose formula must be written (2025 Q3(c), few full marks), a percentage of a sample
    from a back titration (the excess first: 2026 Q3(b)(i), some; (ii), few full marks);
  - ions per formula unit (the most negative ions, 2025 P1 Q20; calcium hydroxide's pH, 2026 P1 Q5), a pH from Kw at
    another temperature (2024 P1 Q8), stoichiometry through three equations (2023 P1 Q25), free energies combined (2023
    P1 Q8): some;
  - an equilibrium constant whose equilibrium amounts must be worked out first (by subtraction, 2023 Q6(a)(ii), few full
    marks; an extraction's layers, 2022 Q11(b)(i)(B), a few; 2026 Q10(b)(ii)(B)(II), some);
  - a given relationship that needs a unit converted first (R in J for kJ, 2026 Q6(b)(iii), some), or a proportion
    explained (why less pure KHP needs more mass, 2024 Q11(b)(i)).
  A standard calculation or expression that went less well in one year only (a K expression, 2026 Q10(b)(ii)(B)(I),
  some, after most in 2024) is not challenging by its kind.
- Shapes beyond the stock cases: an arrangement and a shape with lone pairs on the central atom (XeF2, 2024 P1 Q6), a
  smaller bond angle from an extra lone pair (SO2, 2024 Q8(b)).
- Acids, bases and equilibria reasoned: a titration curve's acid and alkali (2023 P1 Q5), the salt solution with the
  lowest pH (2025 P1 Q10): some; why hydrogen ions added to a salt re-form the weak acid (2022 Q4(a)(ii), a few); a shift
  turned into its effect on a concentration (2023 Q7(a): explained, the conclusion wrong); a sample inactive because it
  is racemic (2024 Q1(b)(ii)).
- The unfamiliar reactions and deductions: few or some every time (2023 Q6(c), Q10(a)(iii) and Q11(a)(ii)(B); 2024
  Q6(c); 2025 Q6(a)(iii) and Q11(b)(ii)(A) and (B)(I); 2026 Q7(b), Q11(a)(ii), Q12(e) and P1 Q17).
- A question that looks like a familiar one but asks something else, answered with the familiar answer: the ion and not
  the atom (zinc, 2024 Q9(a)), the explanation and not the rule (Markovnikov, the rate-determining step), a
  concentration and not the element's identity (2026 Q2(c)), a definition related to the diagram or equation given
  (Pauli, 2024 Q3(a)(i); amphoteric water, 2025 Q6(b)(ii)), the same compound as the part before (2024 Q1(b)(ii)),
  isomers separated rather than identified (2025 Q4(b)(ii)).
