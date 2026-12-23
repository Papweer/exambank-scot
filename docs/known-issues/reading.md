# Known issues: reading

Stage 1 of the converter ([../converter/1_reading.md](../converter/1_reading.md)).

## Characters and fonts

- Characters the site's fonts lack draw in a system font, and a PDF lacks them: the red ⌃ (old Higher Mathematics 2011), the
  heavy ✘, ♂, ♀, ᵥ, and three combining marks (a 3′ end, an é set across runs, a logic bar).
- N5 German 2018's scheme maps its "©" to a control character: one unnamed glyph in Q1 of its Writing.
- sqa-serif Bold has no heavier ±: the old physics schemes' bold ± draw plain.
- `sqa_font.py` names a glyph by its text layer, not by `glyph_keys.json`: the small letters a paper calls capitals
  (Higher French 2017's "où", Higher Spanish 2017's "países", N5 Spanish 2016's italic "heladería") give sqa-font's Ù
  and Í their widths (1161 against Ú's 1327, 506 against I's 520; italic Í 492).
- Some documents' Trebuchet MS is another version than the one traced: letters a few pixels off (Higher Business
  Management 2019 and 2021 schemes, N5 History's principles), and advances about 1.5% off
  (Higher Physics 2015). Wants a reading of each document's own glyph against the traced one.
- History's Symbol bullets draw as Trebuchet 2010's. sqa-font holds Symbol's as a variant the converter does not give:
  giving it split AH Mathematics' "•1" marking points.
- The print's Symbol signs in nature tables are larger than the text (old Higher Mathematics 2014 Q21's "+" 4.3 pt wide
  against 6.3). No rule yet.
- Ticks: old Higher 2010-11's is a design the site lacks; N5 History's principle F prints its "✓" heavier and 1.67 pt off its
  line.
- N5 Applications 2016 P2 Q5's "★★★★" draws 1 pt right of print: sqa-font's star has other bearings.
- Higher Philosophy 2016 Q2's "—" draws unlike print, not traced.
- An anonymous italic face reads upright (old Higher 2011's x and t).

## Pictures and outlines

- Formulas printed as pictures whose shapes join characters at different places stay pictures: AH Mathematics 2023's
  scheme (15 clusters), AH Mathematics 2019 P1 Q13, N5 Physics 2014's R_T, AH Chemistry 2019's 3/2, N5 Chemistry 2019's
  four fractions, old Higher Chemistry 2012's 7.35×10⁻⁵/0.05.
- Readings accepted unreviewed (`auto`) are still to be gone over on the Outlines tab: N5 Mathematics 351, Higher Mathematics
  323, AH Engineering Science 35, Mechanics 33, N5 Applications 32, N5 Physics 10, Higher Physics 8, AH Mathematics 7. One is
  wrong: Higher Mathematics 2025 P1 Q6's scheme has a print artefact as `\sin_{<}`.
- N5 Geography 2018 Q6's circled numbers are outlines, not yet accepted.
- Text drawn as outlines in figures is not read (Higher Geography's 3,136 words).
- A rule just outside its clip draws in print, whose renderer rounds the clip to whole pixels, and not on the site: AH
  History 2024 Q19's scheme table's right rule (0.12 pt outside, two figures drawn empty).

## Furniture and faces in figures

- A sentence that wraps onto a line starting like a heading loses that line, because a fixed phrase isn't checked against
  the sentence above it: AH History 2019 Q50's scheme "(1929) in order to allow Germany…", 2021 Q13's "(1320)…" and 2025
  Q76's "(1947)…" (`(#) @`), and AH Modern Studies 2019 Q6's "Section 44 of the Terrorism Act…" (`SECTION # @`).
- A sentence just above a scheme's first table goes with the table's titles: Higher Drama's "The play must be different
  from the selected text in Sections 1 and 2." (Q7, 2019 and 2021 to 2024).
- A table's own titles read as a scheme's column titles go with the furniture: the modern languages' grids of pegged
  marks lose their header row ("Mark | Content | Accuracy | Language resource"), old Higher French 2016's its
  drawings too, and AH History's essay grid "Mark range" on its second page on. A fix must keep Higher History's and old Higher Chemistry's, which their questions' scheme heads show.
- A drawing inside a figure can be taken for page furniture: old AH Mathematics 2012 P1 Q5's column rule, AH Biology 2017 P2 Q4
  and N5 Mathematics 2016 P2 Q2 (not traced).
- Text in another face in a figure draws as part of the figure (`unknown_faces`). N5 Chemistry 2014 P1 Q19's prose line
  in a stray MyriadPro does too: nothing parts it from handwriting drawn on purpose.
- Schemes' "6. (continued)" rows: the words go with the furniture and the row's band stays, empty (Higher Mathematics 2023
  P2 Q6). A fix moves every course's regions.
- AH History's schemes: 2022 Q20 reads "considere", 2017 Q66 "tat?". Not traced.
- Dots where a scheme's rules meet stay figures in 212 questions (769 dots), drawn where printed: one beside a rule
  outside the question's region (Higher History 2015 Q20's, the header row's upright above it), joints over a point wide
  (old Higher Mathematics' 1.44 pt). Not read one by one.

## Measures

- A column's right edge is a 98% quantile per parity of lines, which leaves out the widest: 293 of 729 papers differ by
  over 2 pt across parities.
- Thresholds sit in populated ranges, and a word space is read six ways.
- Averages where values vary: `track()`, `maths/styles.ts`, `maths/settings.ts`, `measures/textprofile.ts`.
