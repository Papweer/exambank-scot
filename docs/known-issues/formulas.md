# Known issues: formulas

Stage 4 of the converter ([../converter/4_formulas.md](../converter/4_formulas.md#pitfalls)). 23 courses read formulas. The
review page's Checks filter lists malformed sides first. No check confirms what a formula says:
[checks.md](checks.md#open).

## Open: read wrongly

**Structure**

- Long division reads as fractions, drawn in place (Higher 2017 P2 Q2, 2016 P2 Q3); synthetic division as a determinant
  (Higher 2015 P1 Q3).
- Higher Human Biology 2019 Q14's underlined word over "OR" reads as a fraction.
- Long slashes: old AH 2015 Q18's fraction over a letter draws as a stroke.
- Revised AH Physics 2013 Q5's (…)^{1/4}: a full-size fraction read apart, drawn where printed.
- A Σ's lower limit left beside it (AH Mathematics 2017 Q10). An ∫ printed with its limits the wrong way round loses them
  (Higher 2022 P2 Q4).
- 1 over a small √3 reads the √ apart from its 3 (old Higher 2013 P1 Q23). Two lines of words under one root run together
  (AH Statistics 2023 Q2).
- A formula is read across a table's upright (old Higher 2014's scheme Q21's nature table, set by hand): stopping at every
  upright would split graph labels a grid line crosses, so it waits until the reader is given the tables.
- Old Higher 2007 Q11's (π/6, 2) labels in a figure read `(\ 6\ )`. AH Biology 2016 Q9's `2D` has no fraction under its bar.
- "…" read from a bitmap, over a small fraction's exponent, comes out as a script (Higher 2022 P1 Q4).
- Higher Engineering Science's schemes set `F_VR²` with script and power stacked; print's stand in a row.
- N5 Mathematics 2026 P2 Q9: two fractions read as two formulas, with a small step print has not.

**Text and marks**

- Full-size words read as scripts draw off their line: Higher Mathematics 2019 P2 Q11's "of", Q13's "award 0/5.", Higher
  Physics 2022 P2 Q3. A rule on short words must keep "dy" and "dx".
- A printed mark taken into a formula: AH Physics 2023, Higher Physics 2017's scheme, AH Physics 2024 Q13's "(" under its root.
- Words stored as formulas: AH Engineering Science 2026 Q9's `x=%1101011111`.
- LaTeX stops short of print: 21 formulas end on a sign before upright letters (chemistry's "+ O", `E_W =` then "QV"), and
  "− 0 marks" reads as a formula in Higher Physics 2022. Each draws in place; reading, copying, searching or editing shows
  it.
- Words run together: AH Engineering Science 2016 Q5's `conductionloss`, AH Biology 2013 Q3's `Hei ght`.
- Word lists decide what is maths (`SMALL_WORDS`, `UNITS`, `SAID`), preventing some errors and causing others.
- Stacked scripts make a formula in text-set chemistry (N5 Chemistry 2024 P2 Q4's scheme).
- `course.json` `code_faces` reach the reader as face names, not families.

## Open: drawn off print

**Fractions**

- Fractions in limits and subscripts draw shorter than print (AH 2018's scheme's lower limits; Higher 2024 Q5 and 2026 Q10,
  6.5 pt short).
- Fractions draw smaller than print where the parts are at the script share, a per-formula setting (old AH 2013 Q6). The
  size was measured once and reverted: MathJax's fraction at the printed part size can be wider than MathType's and
  overflow its table.
- Fractions in the line keep TeX's num2 and denom2, off 0.1 to 0.4 em in 48 documents; fitting them moves a power's `\tfrac`.
- Small: AH Mathematics 2008 Q15's denominators 3 pt deep, N5 Mathematics 2024 P1 Q13's raised fraction 3 pt low, old Higher 2012
  P2 Q6 (b)'s denominators 4 pt low, old Higher Mathematics 2012 P2 Q5's scheme (b) printed `\dfrac`.
- A split fraction whose parts are separate texts, and a printed fraction missing its denominator (old AH Physics 2011 Q7),
  stay flagged.

**Place and size**

- A formula opening its text with something else of its line on the baseline stands off the line (Higher Mathematics 2023
  P1 Q3, AH Mathematics 2025 P1 Q7 and 2017 P1 Q11). Using each lone formula's own baseline moves 752 questions in the maths
  courses: it wants its own rule. Old maths papers' "drawn N pt below its line" flags are not looked into.
- 380 formulas stand 3 pt or more off print (mean miss 1.36 pt), the largest AH Mathematics 2007 Q5's matrix: printed gaps
  lost by merging.
- A small formula off its line: Higher Mathematics 2011 P1 Q22 c.i, 2015 P1 Q25 b.
- A fit moves a formula's drift into its signs' spaces, as digits' and brackets' widths have no setting: Higher Physics
  2015 P2 Q3's `F=` touches its fraction, N5 Mathematics 2024 P2 Q12 is up to 28.6 pt short.
- Misread sizes gain too much from the root's fit: Higher Mathematics 2019 P2 Q2's `6\sqrt{x}`, AH Physics 2025 Q16's, which
  also draws taller than its cell. Higher Physics 2017 P2 Q7's root stands 2 to 3 pt low.
- Vectors' and piles' width: `\overrightarrow{PQ}=` narrow (old Higher 2008 P2 Q2, 5.7 pt), AH Physics 2024 Q17's pile
  10.7 pt short, old Higher 2009 P2 Q7's vector, Mechanics 2026 Q15's bracket 5.7 pt narrow, old AH 2010 Q5's `n + 1` 7 pt
  wide, Higher Physics 2024 P2 Q5's bracket 2.7 pt out.
- MathJax's braces are about twice as wide as N5 Chemistry's printed ones: the word after a pile stands 1 to 5.3 pt right.
- Six bracketed subscripts (R₍T₎, E₍photon₎) draw full size: their stretched brackets read as a fence. It waits for one
  decider of script level.
- AH Engineering 2016 Q5 draws 126.8 pt wide against 149.3 printed. AH 2026 P2 Q11's minus stands against its bracket.
- The "•¹" of Mechanics 2016-17's schemes sits 2.5 pt low. AH Mathematics 2023 P2 Q12's bullets stand 2 pt into their text.

**Weight and face**

- Bold formulas draw regular: AH 2023, old AH 2013 Q10, AH Mathematics 2013 Q6 and Q11. Revised AH Physics 2014 Q1 has bold
  formulas with regular digits.
- `dx` is sans bold italic where print is serif (old Higher 2008 P1 Q14, 2013 P1 Q7). AH Engineering Science 2025 Q10's
  letters are serif italic where print is sans.

**Old AH Mathematics schemes**: a summation run into the fraction below (2011 Q8), derivatives merged (2010 Q13), re-set overlaps
where a formula at its printed size is wider than print (2014 Q13), rules and lines (2012 Q1, Q3, Q7). AH Mathematics 2007 Q5's
matrix reads right, narrower and taller than print.

**The reader's code**: `print` is not pure, script levels are decided in four places, and what counts as a decimal point
differs by file.

## Left on purpose

- A formula's own fraction spacing is not built: full-size fractions set tight among display ones (AH Mechanics 2022's
  scheme Q10 (a)'s ½, about 230 such in the 23 courses) draw taller than print.
- Display fractions in documents with too few to fit take the shared default (Higher Physics 2015 P1 Q10, AH Chemistry 2026
  P2 Q6), and N5 Mathematics' fit is pulled by its formula list. A display fraction over one in the line reads right, only
  tighter than print. No hand fixes for these.
- One size per formula group (Higher Mathematics 2013 P1 Q24 b is read at 11.04 pt and set at 10.55).
- A formula style's negative or very large `num1` draws what 0.4 draws, under TeX's clearance rule.
- Higher Geography 2016 Q1's ½ draws as the font's ½, smaller than print's stacked one.
- "( )³" printed empty is flagged "brackets round nothing" (Higher 2019 P2 Q8). An examiner's red wavy line stands a point or
  two into its formula, as printed, and is flagged an overlap.
