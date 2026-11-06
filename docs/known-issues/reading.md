# Known issues: reading

Stage 1 of the converter ([../converter/1_reading.md](../converter/1_reading.md)).

## Open

**Characters and fonts**

- Characters the site's fonts lack draw in a system font, and a PDF lacks them: "ɰ" (revised AH Chemistry 2015 P1 Q10),
  the red ⌃ (old Higher Mathematics 2011), the heavy ✘, ♂, ♀, ᵥ, and three combining marks (a 3′ end, an é set across
  runs, a logic bar).
- sqa-serif Bold has no heavier ±: the old physics schemes' bold ± draw plain.
- Some documents' Trebuchet MS is another version than the one traced: letters a few pixels off (Higher Business
  Management 2019 and 2021 schemes, N5 History's principles, AH History 2022's em dash), and advances about 1.5% off
  (Higher Physics 2015). Wants a reading of each document's own glyph against the traced one.
- History's Symbol bullets draw as Trebuchet 2010's. sqa-font holds Symbol's as a variant the converter does not give:
  giving it split AH Mathematics' "•1" marking points.
- The print's Symbol signs in nature tables are larger than the text (old Higher Mathematics 2014 Q21's "+" 4.3 pt wide
  against 6.3). No rule yet.
- Tick designs: the red ✓ and ✗ of Commonly Observed Responses draw about 1.45 times heavier than print (Wingdings); old
  Higher 2010-11's tick is a design the site lacks; N5 History's principle F prints its "✓" heavier and 1.67 pt off its
  line.
- N5 Applications 2016 P2 Q5's "★★★★" draws 1 pt right of print: sqa-font's star has other bearings.
- Higher Philosophy 2016 Q2's "—" draws unlike print, not traced.
- An anonymous italic face reads upright (old Higher 2011's x and t). A four-against-four tie on style splits a word
  (revised Higher Physics 2014 Q25's "obser ved").

**Pictures and outlines**

- Formulas printed as pictures whose shapes join characters at different places stay pictures: AH Mathematics 2023's
  scheme (15 clusters), AH Mathematics 2019 P1 Q13, N5 Physics 2014's R_T, AH Chemistry 2019's 3/2, N5 Chemistry 2019's
  four fractions, old Higher Chemistry 2012's 7.35×10⁻⁵/0.05.
- Readings accepted unreviewed are still to be gone over on the Outlines tab: AH Mathematics 185, AH Chemistry 13,
  Higher Chemistry 8, N5 Physics 2. One is wrong: Higher Mathematics 2025 P1 Q6's scheme has a print artefact as `\sin_{<}`.
- Bitmap and outline signs left over: AH Mathematics 2026 P2 Q14's degree sign (no reading matches), N5 Mathematics 2014
  P2 Q13's "50°" (a picture outside the formula's LaTeX), N5 Geography 2018 Q6's circled numbers (not yet accepted).
- Text drawn as outlines in figures is not read (Higher Geography's 3,136 words).

**Furniture and faces in figures**

- A drawing inside a figure can be taken for page furniture: old AH Mathematics 2012 P1 Q5's column rule, AH Biology 2017
  P2 Q4 and N5 Mathematics 2016 P2 Q2 (not traced), and a page's repeated frame in old Higher Mathematics 2008-12's
  schemes.
- Text in another face in a figure draws as part of the figure (`unknown_faces`). N5 Chemistry 2014 P1 Q19's prose line
  in a stray MyriadPro does too: nothing parts it from handwriting drawn on purpose.
- Schemes' "6. (continued)" rows: the words go with the furniture and the row's band stays, empty (Higher Mathematics 2023
  P2 Q6). A fix moves every course's regions.

**Measures**

- A column's right edge is a 98% quantile per parity of lines, which leaves out the widest: 293 of 729 papers differ by
  over 2 pt across parities.
- Thresholds sit in populated ranges, and a word space is read six ways.
- Averages where values vary: `track()`, `maths/styles.ts`, `maths/settings.ts`, `measures/textprofile.ts`.
- RISC OS's and Euclid's letters could take a width table, as Word's and MathType's do.

## Left on purpose

- Two rule-piece passes, the furniture's and the comparison's, disagree over a header's connector.
