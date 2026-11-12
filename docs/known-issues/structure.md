# Known issues: structure

Stage 3 of the converter ([../converter/3_structure.md](../converter/3_structure.md#pitfalls)).

## Paragraphs and lines

- A printed sentence can be several text objects, so an edit does not reflow into the next. Left: texts at a second
  paragraph step, and bullet items a line and a paragraph's space apart (N5 Design and Manufacture 2014).
- A document's paragraph step is a mode that tips between two spacings on a hundredth of a point (N5 Geography 2023's
  paper, Higher Computing Science 2019), and paragraphs at the other spacing stand as separate texts. Wants a text's steps
  as printed.
- Justification is decided per paragraph (725 lines).
- Lines cut in more word-bearing pieces than needed, each formula 0.6 pt off its text (Higher 2024 P2 Q10's note 2, Higher
  2019 P2 Q8).

## Tables and cells

- An object leaves its cell (`cell`, 27): AH Engineering Science 2016 Q8 and 2024 Q3, N5 Chemistry 2015 P2 Q11 and 2017 P2 Q3,
  N5 History 2016 Q59, Mechanics 2017 and 2018 P1 Q12, Higher Engineering Science 2025 Q8, Higher Environmental Science 2021
  P2 Q6.
- A text runs past its room (`overflow`, 110): Higher Mathematics 51, AH Mathematics 20, Higher Human Biology 18, Higher Biology
  8; N5 RMPS 2019 Q22's scheme.

## Answer space

- A parent part's blank down to its region's foot is its space on a ruled paper: Higher Engineering Science 2022 Q10 (c)
  gains 302.9 pt under its circuit. 1,449 parents carry a space, most a few points.

## Figures

- A label can join a figure: N5 Applications 2016 P2 Q5's "Card 3: NY Town Pass".
- Figures hold pieces they should not: Higher Fashion and Textile Technology 2019 Q2's scheme keeps 25 dots of 0.48 pt; pieces
  of pictures in N5 Modern Studies' charts (3), Higher Business Management and N5 Fashion and Textile Technology 2023 Q1.
- AH Chemistry's structural formulas stay in several objects (old 2009 Q27's `CH₃ — CH — CH —`). Nothing shows.
- A figure's texts printed in Times that are not its labels keep the house face beside its labels' sqa-serif, so one
  drawing shows two faces: about 190 frames in 170 questions, most in old Biology, Human Biology and AH Biology papers
  (old Higher Biology 2007 Q30's table, 2014 Q9's grid, old Higher Human Biology 2012 Q6's axis numbers, 2013 Q5's
  flowchart). Old Higher and AH Mathematics schemes make up most of the rest, but there the texts are maths, not labels.
  Tables drawn with a rectangle border, or nested in a scheme's cell, become figures and show it most.

## Scheme rules

- A column rule printed only beside a row's first lines, above a figure across the row, is not drawn (AH Physics
  revised 2013 Q4, Q5, Q7, Q13 to Q15, old 2013 Q7; AH Chemistry old and revised 2013 schemes; N5 Biology 2020 Q13; N5
  and AH Engineering Science; Higher Physics 2015 Q2). AH Classical Studies 2021 to 2026's principle B header loses its
  column rules (24 questions). Old Higher Geography 2013 and 2014 schemes' column rules start a little low (7).
- A table's foot rule on its frame's foot is cut in half by the comparison's capture, which flags it as not drawn (23
  frames); the site draws it.
