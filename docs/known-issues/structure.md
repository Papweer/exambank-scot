# Known issues: structure

Stage 3 of the converter ([../converter/3_structure.md](../converter/3_structure.md#pitfalls)).

## Open

**Paragraphs and lines**

- A printed sentence can be several text objects, so an edit does not reflow into the next. Left: texts at a second
  paragraph step, and bullet items a line and a paragraph's space apart (N5 Design and Manufacture 2014).
- A document's paragraph step is a mode that tips between two spacings on a hundredth of a point (N5 Geography 2023's
  paper, Higher Computing Science 2019), and paragraphs at the other spacing stand as separate texts. Wants a text's steps
  as printed.
- Justification is decided per paragraph (725 lines).
- Lines cut in more word-bearing pieces than needed, each formula 0.6 pt off its text (Higher 2024 P2 Q10's note 2, Higher
  2019 P2 Q8).

**Tables and cells**

- An object leaves its cell (`cell`): Mechanics 2017 and 2018 P1 Q12, AH Engineering Science 2016 Q8 and 2024 Q3, Higher
  Engineering Science 2025 Q8, Higher Environmental Science 2021 P2 Q6. Texts whose font box leaves a cell while their ink
  does not are flagged too.
- `overflow`: AH Engineering Science 2026 Q8, N5 RMPS 2019 Q22's scheme.
- `overrun`: Higher Business Management (6), N5 Modern Studies 2022 Q21, old Higher Mathematics 2009 P2 Q4's generic box.
- Old AH History 2014 Field 9 Q3's scheme runs past its room; Field 7 Q3's layout is 1.4 pt off.

**Answer space**

- A parent part's blank down to its region's foot is its space on a ruled paper: Higher Engineering Science 2022 Q10 (c)
  gains 302.9 pt under its circuit. 1,449 parents carry a space, most a few points.
- N5 Graphic Communication 2019 Q5 (f): its third answer line's inner space is −1 pt tall.

**Figures**

- A label can join a figure: N5 Applications 2016 P2 Q5's "Card 3: NY Town Pass".
- Figures hold pieces they should not: Higher Fashion and Textile Technology 2019 Q2's scheme keeps 25 dots of 0.48 pt;
  pieces of pictures in N5 Modern Studies' charts, the Business courses and N5 Fashion and Textile Technology 2023 Q1.
- N5 Health and Food Technology, N5 Fashion and Textile Technology and N5 Practical Cookery keep each labelled answer line's
  rule as a figure of its own (about 880 files).
- AH Chemistry's structural formulas stay in several objects (old 2009 Q27's `CH₃ — CH — CH —`). Nothing shows.
- N5 Chemistry 2018 P2 Q6 (a)(ii)'s word fraction is a text over a figure's rule and a text, not a fraction.

## Left on purpose

- A labelled answer line heading a run ("Advantage 1 ____") stays a printed template (139 sides in the ruled courses).
