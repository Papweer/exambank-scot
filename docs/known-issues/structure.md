# Known issues: structure

Stage 3 of the converter ([../converter/3_structure.md](../converter/3_structure.md#pitfalls)).

## Paragraphs and lines

- A printed sentence can be several text objects, so an edit does not reflow into the next. Left: texts at a second
  paragraph step, and bullet items a line and a paragraph's space apart (N5 Design and Manufacture 2014).
- A document's paragraph step is a mode that tips between two spacings on a hundredth of a point (N5 Geography 2023's
  paper, Higher Computing Science 2019), and paragraphs at the other spacing stand as separate texts. Wants a text's steps
  as printed.
- Justification is decided per paragraph (725 lines).
- A long line condensed by under `LINE_OWN` a pair takes its paragraph's tracking and draws wider than print (Higher
  Cantonese 2026 Directed Writing's "…in Chinese (Traditional),", 2.22 pt; N5 ESOL 2024's "childhood can preserve …",
  1.04 pt).
- Lines cut in more word-bearing pieces than needed, each formula 0.6 pt off its text (Higher 2024 P2 Q10's note 2, Higher
  2019 P2 Q8).

## Tables and cells

- Old Higher Spanish 2015 Q8's scheme mark "2" is claimed twice (`doubled`), its row printed against the column titles
  (its number and heading handed back by `index_overrides.json`).

- An object leaves its cell (`cell`, 13 in 6 questions): AH Engineering Science 2016 Q8 (8), N5 Chemistry 2015 P2 Q11 and
  2017 P2 Q3, N5 History 2026 Q67, AH Computing Science 2026 Q4, Mechanics 2018 P1 Q12.
- A text runs past its room (`overflow`, 33): AH Mathematics 17 (old 2010 Q6's determinants 6), Higher Mathematics 9, AH
  Physics 2; one each in Higher Biology, AH Biology, N5 Computing Science, old Higher Geography 2013 P2 Q3 and N5 RMPS 2019
  Q22's scheme.
- An answer line typed as underscores after a word is justified away from it, some past the page's edge
  ("Justification ____"): old Higher Biology 2009 P2 Q4, Q5 and Q10 and 2010 P2 Q14, old Higher Human Biology 2009 P2 Q4.

## Answer space

- A parent part's blank down to its region's foot is its space on a ruled paper: Higher Engineering Science 2022 Q10 (c)
  gains 302.9 pt under its circuit. 1,449 parents carry a space, most a few points.

## Figures

- A label can join a figure: N5 Applications 2016 P2 Q5's "Card 3: NY Town Pass".
- A level axis title nearer the next paragraph than its axis is left out of its figure (N5 Physics 2025 Q18).
- A turned label's one printed space, 2.8 pt across the page, is read as two (N5 Computing Science 2024 Q20's "16th
  October", patched); cause not traced.
- Figures hold pieces they should not: Higher Fashion and Textile Technology 2019 Q2's scheme keeps 25 dots of 0.48 pt; pieces
  of pictures in N5 Modern Studies' charts (3), Higher Business Management and N5 Fashion and Textile Technology 2023 Q1.
- AH Chemistry's structural formulas stay in several objects (old 2009 Q27's `CH₃ — CH — CH —`). Nothing shows.
- A figure's serif texts take sqa-serif with its labels only where they lie wholly within it (labels' box included): a
  caption reaching past it keeps the house face (old AH Biology 2013 P2 Q1's "Before exposure"). The labels where this
  showed carry `set` font patches (15 questions of AH Biology, AH Chemistry, Higher Biology, Higher Human Biology and
  Higher Physics); a caption ("Figure 6C", "Graph 2") keeps the house face, as the body does.
- Tables drawn with a rectangle border, or nested in a scheme's cell, become figures (old AH Biology 2008 Q3's): reading a
  rectangle's sides as rules wants the table finder to take shapes.

## Scheme rules

- A column's rule printed only beside a row's first lines, a figure across the row under it, is under a quarter of the
  row and dropped as a stub. Keeping such a rule split a rectangle-bordered table from its figure, so the schemes it
  shows in carry `add` patches (AH Physics and AH Chemistry 2013, N5 Biology 2020 Q13, N5 and AH Engineering Science,
  Higher Physics 2015 Q2, AH Mechanics 2016 Q16, AH Biology 2013).
- A column header the page repeats is furniture, so a scheme row printed under it on a later page starts under a blank
  band: patched where it showed (AH Classical Studies' principle B, old Higher Geography 2013 and 2014, AH Mechanics 2021
  Q14). The header's column rules the table's run on into stay in the comparison's print, flagged as not drawn (AH
  Mechanics 2021 Q14, old Higher Geography 2013 and 2014: 8 questions).
- A scheme row running on under a repeated column header, with no "(continued)" line, is no run-on: the table is closed at
  the page's foot and opened again under the header, rules the print does not have there (N5 English 2022 Q19, Q20 and
  2026 Q19's schemes: 18 lines).
