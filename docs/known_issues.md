# Known issues

Problems found and left for later, so they are not forgotten. Remove an entry when it is fixed.

The site still shows the Python converter's export, and the entries below are about it. The TypeScript converter
(`docs/typescript_rewrite.md`: stages 0-2 done, the nine courses without formulas converted and compared) replaces it
at the cut-over; entries it already fixes say so ("TS:"), and its own open findings are in the "Found while building"
lists of `docs/rewrite/design/`.

## Classification data (courses/higher-physics/)

- **The marks of 43 split sub-parts were never checked.** The (A)-(D) split generator (removed with the conversion)
  gave 43 sub-parts in 15 papers their marks, flagged `"review": "split"` in the old `parts_meta/` (`git show
  ad49f77a:courses/higher-physics/parts_meta/<paper>.json`); `classification/<paper>.json` carries those marks on.
  Their labels are the model pass's, made from each sub-part's marking instructions (2026-10-17). Each sub-part's
  marks need checking against its scheme (the converter does not read the printed marks: its marks slots are filled
  from the classification).

## Converter

- **A rule drawn between two parts the scheme prints in one cell.** Stacked parts are drawn with a rule between them
  where the printed table has none: N5 Computing Science 2015 Q16 (c)(ii) and (iii), Higher Graphic Communication
  2025 Q5 (c)(ii) and (d) (found 2026-10-22, the parts' boundary in the original's cell).
- **The next question's table header at a scheme's foot.** A question ending above the next one's header on its page
  shows that header's titles other than header words: old Higher Chemistry's "Worth ½ | Worth 0" under 2007 Q13 and
  revised 2012 Q2 ("Mark Scheme" is furniture; "worth" is no header word, and adding it needs a look at what else
  it would take).
- **Text the scheme draws twice read twice (revised AH Chemistry 2013 Q5):** its equation "Ni²⁺ + 2C₄H₈O₂N₂ → …" and
  "Relative formula mass = 288·7" come out as "NNi2i+2 + + + 2 2CC →", "RReellaattiivvee …": each glyph printed
  twice, a little apart (found 2026-10-22; the layout check flags them).
- **Revised Higher Chemistry 2012 Q2's scheme:** row (a) is drawn without its left border (no table found for it) and
  (b)'s mark "2" is not shown (found 2026-10-22).
- **A fraction whose denominator is a drawn root is read in pieces (1 formula).** The bar's denominator is looked for
  within 1.5 em under it; a tall root drawn as line art starts lower, so "t′ = t/√(1 − (v/c)²)" is read as "t′ =",
  "t" and the root, with the bar drawn as a figure of its own (2019 scheme Q7 (c)(ii)). It looks as printed. A fix:
  a fraction takes a construct (a root, a tall bracket) standing under its bar as its denominator.
- **A word between two text parts with a brace drawn among them overlaps the brace (1 text).** "maximum - {constructive
  interference…" is one text with the brace drawn between "-" and the list (old 2007 scheme Q28 (a)): re-set wider, the
  "-" reaches the brace (the overlap check reports it). A fix: a line's chunk is cut where a drawn stroke as tall as the
  line crosses it between two glyphs.
- **Labels the papers print in the Symbol font come out in Trebuchet.** `sqa-font` has one glyph per character, and
  for + and _ the Trebuchet one wins (the papers print them in Trebuchet more often in text). A figure label set in
  Symbol ("+" and "−" by a cell's terminals, 2026 P2 Q6 and Q12; "=" and "+" in text) is therefore heavier than
  printed and sits up to 0.2 em higher. The user's review found these correct, and the comparison judges a word of
  symbols alone by its place (2026-10-14). A fix would give such runs Symbol's glyphs through a stylistic set,
  measured by the layout model too.
- **An exponent after a closing bracket sits lower than printed.** MathType raises it to the bracket's top ("(…)²"),
  TeX by its own rule, up to 0.4 em lower (2015 scheme Q3 (a)). No MathJax parameter moves it without moving the
  exponents of capitals too; the maths check allows 0.45 em for it.
- **Paper tables whose content leaves its cells (2).** Old 2012 P1 Q24, old 2008 P1 Q15: a cell's text reaches past its
  cell's edge (as printed or by a mis-read column). (Modern 2020 P2 Q14 (b) and 2017 P2 Q12 (c) were circuits whose
  cells' dashed boxes were read as tables, fixed 2026-10-13: a dashed line is no table rule.)
- **A formula's stroke drawn twice inside a figure (1 question).** A figure's file leaves out other objects' lines in
  its box by redaction, but PyMuPDF keeps stroked paths: a formula's stroke (the "/" of a slanted "v/c" drawn as a
  line) stays in the figure while MathJax draws it again (revised 2013 P1 Q24). (Six more were diagram lines read as
  brackets or slashes, fixed 2026-10-13: a drawn bracket needs its partner, a drawn slash stands alone beside its
  glyph.) Detected: the structure check reports the figure file's check (`"kept"`: other objects' lines left in it;
  `"lost"`: its own drawings removed with them). A fix would leave such paths out of the SVG itself (matched by their
  boxes).
- **Texts far from a figure taken as its labels.** A figure's band runs up and down to the nearest body text, and any
  text in it that is not body text becomes a label, up to 120 pt from the figure's drawings. A text that reads as a
  sentence (four words or more ending as a sentence ends, or six or more starting with a capital) is body text since
  2026-10-14, which keeps stem sentences out (old 2014 P1 Q26's "The battery has an e.m.f. of 9·0 V…"); a label of
  five words or more is flagged for review. Beyond 40 pt (`LABEL_FAR`) the band still catches multiple-choice values
  set in a column beside a circuit (revised 2013 P1 Q17's
  "0 V" … "12 V", 2014 P1 Q16's "12 Ω" … "180 Ω") and scheme working (old 2007 P1 Q22 (d), 2011 P1 Q22 (b), 2012
  P1 Q27 (b)(ii), revised 2014 P1 Q30 (a)(iii)'s "I = 480 A" and "(1)"); it also takes genuine labels set a little
  apart ("not to scale", axis titles beside their tick numbers, "gamma source"), so distance alone cannot decide.
  Detected: the figure's `_far` (the review page flags it). A fix: a far text joins only through other labels
  (chained), never a full sentence or an option's value; it moves texts between objects, so the figures' review
  verdicts reopen.
- **Rows of working inside one tall bracket are read as one line (5 formulas, AH 2024-2025 schemes).** MathType's
  "pile": two to four lines of working set one under another inside one bracket ("(W = QV / W = 1·60 × 10⁻¹⁹ × …)",
  2025 Q7 (c)(i); 2024 Q8 (a)(ii), Q17 (a)(ii); 2025 Q11 (b)(ii)). They are
  in `courses/ah-physics/maths_hand.json` as `\begin{aligned}` rows (as one of Higher's 2024 scheme's is). A fix: a
  construct for the rows between one bracket pair (each row's own baseline, the rows a line apart), written as
  aligned rows; the maths check would then need MathJax's table rows as places of their own (`mathcheck.mjs`).
- **Formulas printed at sizes MathJax does not set (89 formulas: Higher 5, N5 3, AH Physics 23, AH Mathematics 58).**
  The maths check compares each glyph's printed size with MathJax's since 2026-10-19 (a glyph 1.3 times larger or
  smaller is in the wrong place of the structure); these are read right and printed otherwise: a script's script set
  as large as the script (MathType's setting in AH Mathematics 2016-26: "e^{x²}", 2025 P2 Q11), scripts set at full
  size (old AH 2011's "3ⁿ", Higher's "ᴬ_Z X"), an exponent's fraction smaller than \tfrac (2024 AH scheme Q8's
  "(tan 2x)^{3/2}"). They print at TeX's sizes. A fix: a formula's own size for second-level scripts, as `ss` is for
  the first.
- **Rotated formulas are read in the page's frame (1 formula).** A formula on a line turned 90° (revised AH Physics
  2014 Q4's axis title "L/L_sun") is read with its glyphs' page positions: `L^{/}`. A fix: read a turned line's glyphs
  in its own frame (8 other turned formulas are single letters and read right).
- **A denominator's brackets left out (AH Physics 2024 scheme Q5).** "(3.00 × 10⁸)²" under a bar shorter than it: the
  brackets print as texts of their own beside the formula. A fix: a part's brackets set against it, past the bar's
  end, are the part's.
- **An exponent fraction after a bracketed group in a sentence (AH Mathematics 2022 scheme Q4).** "differentiate
  (2x + 7)^{1/2} and process": "(2x + 7" stays text and ")½" is a formula of its own.
- **Revised Higher 2013 scheme Q30's table of values read as a fraction.** "V I R" over "0·20 0·5 0·40", ruled
  between: `\dfrac{V\quad I\quad R}{0{\cdot}20\ 0{\cdot}5\quad 0{\cdot}40}`; its "r = −(V₂ − V₁)/(I₂ − I₁)"
  beside it stays text with its bar drawn (as printed).
- **A fraction's second term printed at its subscript's size (revised Higher 2014 scheme Q25).** Word set the "−" and
  the second λ of "λ_observed − λ_rest" at the subscript's size and baseline, so the rules read them into the first
  λ's subscript; given by hand (`maths_hand.json`).
- **An evaluation's limits standing apart (2018 AH Mathematics P1 Q8 scheme, 1 formula).** "π/6" under "π/2" right of
  a closing bracket, on a line of their own, read as two fractions side by side.
- **Glyphs attributed to the wrong subset (AH 2018 and 2020 papers, Higher 2018 P1; 9 glyphs).** A page embedding
  several subsets of Trebuchet 2010 has some glyphs traced to a subset where their glyph id is empty, so their outline
  key is the empty outline's, shared by unrelated glyphs; the 2018 AH paper's decimal points, coded U+200B, and Higher
  2018 Q11's "7" (coded U+FFFD) were named by installed fonts' zero-width glyphs and printed nothing. They are named
  by place in `shared/glyph_names.json` ("positions"). A fix: find the subset whose glyph at that id has ink
  (`names.traced_glyphs`; MuPDF's SVG export names its own subset prefixes, not the PDF's).
- **A cold run can differ from a cached one.** After the names table changed every page was read again, and four
  questions (N5 2024 Q15, Higher 2018 P1 Q1 and 2023 P2 Q9, old AH 2009 Q5) came out differently from the same code
  run again from the caches, which matched the baseline. Not chased; the dataset is exported from a cached run.
- **A slanted fraction drawn in strokes (old AH 2009 scheme Q1).** "⁴⁄₃π" (its slash drawn): by hand,
  `{}^{4}\!/_{3}`. (Struck-through working, "m̸v² = GMm̸/r", is read now: a stroke through one letter is `\cancel`.)
- **A text re-set into a figure beside it (6 questions, old and revised AH).** Imprint papers re-set in the house font:
  stem text running into a figure whose box reaches up into it (old AH 2013 Q7: its hatching is long diagonal slivers
  clipped to the slab's outline, and PyMuPDF gives a clip as its box, so each sliver's box reaches up into the
  paragraph; a fix would cut each stroke to the clip path itself; Q8; revised 2013 Q11), a two-line label inside a
  figure's box taken as a text of its own rather than the figure's ("top pan / Newton balance", old 2008 Q6), and in old
  schemes "0·027" (old 2014 Q6) and "radius" (old 2013 Q3) against a figure's line. The re-setting check names each.
- **Graph paper wider than the answer column (AH 2016 Q16 (b)(ii)).** A page of square-ruled paper runs 20 pt into
  the MARKS column; the region stops at the column, so the crop cuts its right edge (answer space only).
- **A table with header cells spanning two rows (revised AH 2014 Q15).** "Mass (kg)", "Force (N)" and "E" stand
  beside "Wire extension (mm)" over "1 | 2 | Mean": the grid has the lower header row only, and those three texts
  sit 6 pt above their cells (the structure check names them).
- **A figure file missing 2 of its 97 drawings (revised AH 2013 Q13).** Its check reports it.

## AH Mathematics (courses/ah-mathematics/, 2026-10-19)

- **The old schemes' radicals sit tighter than MathType's (about 11 more radicals fail the look since 2026-10-20).**
  A radical's sign is sized to fit and its vinculum stands MathType's gap over the radicand (`style.json` "surd_gap",
  fitted on the physics courses: their radicals passing the look rose, Higher 73 to 54 failing formulas with the
  formulas' baselines fixed alongside); the 2007-2012 schemes' equation editor hugs the radicand, so their vinculum is
  drawn 0.1 em high. They passed before by chance (Termes's oversized signs). A fix: the gap as a document's measure
  (the editor would have to set it), or Termes's sizes for those schemes. The course is shown from its originals: the
  editor alone shows these.

- **Lines a point or two off their printed width (75 questions fail the layout check).** MathType's padding beside an
  inline formula is kept as fixed spaces since 2026-10-20 (`runs.PADDING`: 224 questions passed, 271 now); what is
  left is mostly formulas MathJax sets a little wider or narrower than printed ("Find an expression for Sₙ,", 0.8 pt
  short; three lines ending "⟨maths⟩." 0.5-0.8 pt long, their stop's padding read as two hair spaces). It looks as
  printed; the layout check is no gate for it.
- **The 2019 paper's outlined formulas cut by a part's region (2019 P1 Q3 (b): structure).** A part starts above its
  first line's formula, words and filled outlines alike (`parts.outlines`, since 2026-10-20: Q1, Q4 and Q5 whole);
  Q3 (b)'s crop still cuts one.
- **The old schemes' piles of working reach past their regions (2007-2012: 13 questions' crops).** Working set in
  columns of fractions under one another (2007 Q13 and Q15, 2008 Q2 and Q6, 2010 Q3, 2012 Q1 and Q7, 2013 Q17, 2014
  Q13) runs a line past the row's region; the crop cuts it.
- **Figure files keeping other objects' lines (9 questions, mostly the 2010-2012 schemes).** As Higher's "formula's
  stroke drawn twice" above: a scheme's drawn root or bracket strokes stay in a figure's file.
- **2018 P1 Q10's table: a cell's text leaves its cell; old AH 2008 Q15 (a): its marks "2,2" beside one line for two
  parts has no slot.**
- **A scheme row's rule under its main row stops before the Max mark column, and the line between a row's Notes and
  its Commonly Observed Responses is not drawn.** The row keeps the vertical rules the paper prints (`rules`,
  `lrules`); the horizontal ones inside a marking row are not stored. Five rows keep odd column roles (2017 Q15 (c),
  2019 Q17 (c)(i), 2021 P2 Q13 (e), 2026 P1 Q5 (c), old 2013 Q10 (b)).
- **The old schemes' stacked working read in pieces (19 formulas: old AH 2011 Q7, Q11, Q16, 2012 Q16).** Lines of
  working set one under another with their fractions (old AH 2008-2012 schemes) are read as several formulas, one of
  them taking pieces of two or three lines; they fail the maths check and print as the rules read them. Since
  2026-10-20 a fraction's part takes only the rows joined to its own (`maths.joined_rows`) and two constructs merge
  only where they overlap by a quarter of their height, which read 2008 Q5, 2009 Q1 (b), 2011 Q3, Q9, Q13, Q14, 2012
  Q2 and Q14 whole. A fix for the rest: a pile read as one formula (`aligned` rows, as AH Physics' piles inside one
  bracket are by hand).
- **The 2019 paper's display formulas drawn as outlines stay pictures.** Formulas on a line of their own (its
  matrices, equations set apart) are drawn as paths with no text; with no word on their line they are not found as
  formulas, so they print as the paper's drawing (exact, but neither text nor editable, and the classification reads
  them as figures). Inline ones are found and read by the model.

## Higher Chemistry (courses/higher-chemistry/, 2026-10-20)

- **The data booklet's older editions are not in the bank.** Papers up to 2020 were sat with the 2008 (old and
  Revised Higher) or 2014 (CfE) editions; only the June 2021 one (reprinted January 2026) was found, the SQA's older
  files being on the Wayback Machine only. Practice notes the difference beside those papers (course.json `older`).
  A fix: the older editions as sheets of their own, each paper naming its own.
- **No course reports before 2022.** The schemes' item statistics now measure the multiple choice of 2015-2019 and
  every part of 2022-2026 (`tools/itemstats.py`); the CfE and current written parts of 2015-2020 and every old and
  Revised Higher label are the model's alone.
- **Old and Revised Higher's scheme working (about 25 formulas).** Word's fractions in the 2007-2013 schemes ("65 ×
  5·9 / 100") draw a mark or two the print does not have (MathJax's spacing about × and the decimal point); old 2010
  Q40's nuclear symbols read as scripts ("20₈7₂"); old 2014's and Revised 2014's bold italic c and a (a capacity's
  symbol) draw 0.7 times as tall as printed.
- **Tables whose text leaves its cells (5 questions):** 2017 P2 Q6, 2023 P2 Q5, old 2008 P1 Q5, Revised 2013 P2 Q9,
  Revised 2015 P2 Q7 (as printed or a column misread); **options printed as a graph's labels (Revised 2014 P1 Q22
  and Q27)**: the letters label curves, no option groups; **two crops** (2017 P2 Q5, old 2009 P1 Q39).
- **An equation laid out with formula masses under its species is a figure** (2024 P2 Q9 (a): "TiO₂ + 2Cl₂ + C → …"
  over "GFM = 79.9 g"): it prints as printed, but its text reaches the classifier as a figure's labels in another
  order.
- **⇌ and → cannot be typed in the editor** without a character palette.

## National 5 Chemistry (courses/n5-chemistry/, 2026-10-20)

Checks (full run): layout 398/438, maths 423/438, coverage 438/438, re-setting 438/438, structure 431/438.

- **Lines a few points narrower than printed (44 questions, 98 lines):** options set in tab columns two ems apart
  (2016 Q1's "NaCl(s) + H₂O(ℓ)", 13 pt short, its letters not found as options either; 2019 Q16), a structural formula's
  label with a space set at subscript level ("CH₃ H", 6 pt), and odd gaps the rules match only near. Equations with an
  em, an en or any wider gap beside their signs, and lines whose spaces print stretched, are kept.
- **"Circle the correct word" choices stacked in one bracket** ("(hydroxide / hydrogen)", 2015 Q4, 2016 Q5 and Q11,
  2018 Q4 and Q12): read right, as a matrix of words, but their brackets are outlines, so the maths check fails them.
- **A table whose middle column's text leaves its cells** (2024 P2 Q8's titres; 2016 P2 Q3, 2018 P2 Q1, 2026 P2 Q3 and
  Q11 alike: 12 objects).
- **Reports before 2022 are not in the bank**; the schemes' item statistics cover the multiple choice of 2014-2019 and
  everything of 2022-2026, so only 2014-2020's written parts keep the model's challenging labels.
- **The data booklet's older editions** (before June 2021) are not to be found: Practice notes the difference beside
  papers up to 2020 (scotpapers' copy is January 2026's).

## Advanced Higher Chemistry (courses/ah-chemistry/, 2026-10-20)

Checks (full run): layout 827/877, maths 846/877, coverage 877/877, re-setting 870/877, structure 872/877.

- **Lines a few points narrower than printed (59 questions, 101 lines):** as in N5 Chemistry, most 2-14 pt.
- **Multiple choice whose options are drawn structures in a grid** (2017 Q28, 2019 Q29, 2024 Q25, old 2010 Q22 and
  Q30): shown as printed, the options not grouped.
- **Shifted-font lines** (2016 p18 and p20, 2018 p30, 2019 p32; N5 2020 p28): read right through the glyphs' names;
  their labels injected by hand (`parts_overrides.json`).
- **Overlaps after re-setting (11 questions)**: a figure's line or a formula a re-set text runs into.
- **Reports before 2022 are not in the bank**; the item statistics cover the multiple choice of 2016-2019 and everything
  of 2022-2026: 2020's papers and the old and Revised AH (2007-2015) keep the model's challenging labels.

## Computing Science (courses/{n5,higher,ah}-computing-science/, 2026-10-21)

Checks (full run): National 5 layout 218/247, maths 247/247, coverage 247/247, re-setting 247/247, structure 242/247;
Higher 168/187, 187/187, 187/187, 187/187, 185/187; Advanced Higher 50/65, 65/65, 65/65, 63/65, 63/65. No formulas
are read (course.json `"formulas": false`).

- **Text a picture prints in its own face, drawn in sqa-font** (mock web pages, apps, forms and flowcharts in Comic Sans,
  Segoe UI, Calibri, Myriad, Times, Arial; AH's linked lists and UML classes in Trebuchet MS): at its printed place, a
  few points wider or narrower than printed (most of the layout check's failures: N5 about 50 lines, Higher 30, AH
  40). Re-setting those documents would fit them, but lose their comparison with the originals. TS: text in a face
  none of the site's fonts draws is drawn into its figure as printed (the user, 2026-10-23), and Times is set in
  sqa-serif.
- **Small text in a picture read with a gap** ("d ays": Higher 2022 Q13's 6 pt delivery notes) and **rotated text's
  spacing** ("16th  October": N5 2024 Q20).
- **Tables whose text leaves its cells** (N5 2014 Q11, 2019 Q5, 2023 Q14; Higher 2022 Q12; AH 2022 Q8, 2026 Q4), and
  **crops cutting an object** (N5 2015 Q18 and Q20, 2017 Q1's scheme, 2018 Q20; Higher 2017 Q12, 2025 Q11's scheme): a
  mock web page or a table printed wider than its part's region.
- **Overlaps after re-setting** (AH 2: a table and a figure's line a re-set text runs into, in the 2016-2017 papers whose
  code was printed in Times).
- **The 2014-2017 schemes' code** (Word, in Trebuchet MS like their text) is not told from their text: shown in
  sqa-font, not sqa-code.
- **Reports**: N5's 2016-2019 (prose: not read by hand into `reports/prose.json`) and 2022-2025, Higher's and AH's
  2022-2025 only (2015-2021 not found: the Wayback Machine was offline); none yet for 2026; the schemes print no item
  statistics. Papers without a part-by-part report keep the model's challenging labels.

## Graphic Communication and Design and Manufacture (courses/{n5,higher,ah}-{graphic-communication,design-and-manufacture}/, 2026-10-22)

Checks (full run): N5 Graphic Communication layout 49/64, maths 64/64, coverage 64/64, re-setting 64/64, structure
64/64; Higher 37/56, 56/56, 56/56, 56/56, 55/56; AH 44/50, 50/50, 50/50, 50/50, 49/50. N5 Design and Manufacture
99/102, 102/102, 102/102, 102/102, 102/102; Higher 69/76, 76/76, 76/76, 75/76, 73/76; AH 32/32, 32/32, 32/32, 32/32,
32/32. No formulas are read (course.json `"formulas": false`).

- **Drawings' dimensions and labels set turned** ("R15", "Ø20", "30", "700", a word set letter by letter up a side):
  the layout check measures a turned label beside others on one row as one line (about 11 pt or 16 pt too narrow):
  a check quirk, the labels themselves sit as printed. Most of Graphic Communication's layout failures.
- **Drawing labels and mock pages a little wide or narrow** (0.5-2 pt: "AUXILIARY VIEW", "CHARGING STAND", a leaflet's
  justified paragraph): within sight of the original, outside the check's tolerance. ("(✓)" was one: sqa-font's ✓ is
  now traced from Zapf Dingbats' design, as the papers print it, since 2026-10-23.)
- **Two lines of lettering read as one** (AH GC 2018 Q2 (d): "CENTRE OF THE CHEMICAL ENGINEERING REVOLUTION" and
  the line under it, set letter by letter, interleaved; N5 GC 2026 Q2 (b): "Front of studio" on a plan read without
  its spaces): re-set in sqa-font, they need a look. TS: AH GC 2018 Q2's lettering is drawn into its figure as
  printed.
- **Crops cutting a page-sized picture** (Higher GC 2016 Q2; AH GC 2016 Q1; Higher D&M 2022 Q1, 2024 Q7's scheme,
  2026 Q1): a flyer, a poster or a photograph printed past its part's region (to the page's edge), so the structure
  check flags it.
- **A drawing split between two parts** (Higher GC 2026 Q5: the flyer its (a)(i)-(v) label) and **a figure and a dash
  overlapping after re-setting** (Higher D&M 2015 Q1's stem).
- **Ticked drawn options** ("Identify the correct sectional plan by ticking (✓) a box"): converted as printed, their
  boxes in the figure; answered on paper (no ticking on screen).
- **Supplementary sheets** are page images (as printed, 150 dpi); their text is not searchable on the site, and the
  model saw only their words.
- **Missing papers**: N5 D&M 2016 (its Wayback captures cut short), AH GC 2017, AH D&M 2016-2019 (only their schemes
  found). **Reports**: 2022-2026 (Higher D&M 2016 and 2018 too); none older found for Graphic Communication; no item
  statistics in these schemes.
