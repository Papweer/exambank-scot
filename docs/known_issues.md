# Known issues

Problems found and left for later, so they are not forgotten. Remove an entry when it is fixed.

## Classification data (courses/higher-physics/)

- **The marks of 43 split sub-parts were never checked.** The (A)-(D) split generator (removed with the conversion)
  gave 43 sub-parts in 15 papers their marks, flagged `"review": "split"` in the old `parts_meta/` (`git show
  ad49f77a:courses/higher-physics/parts_meta/<paper>.json`); `classification/<paper>.json` carries those marks on.
  Their labels are the model pass's, made from each sub-part's marking instructions (2026-10-17). Each sub-part's
  marks need checking against its scheme (the converter does not read the printed marks: its marks slots are filled
  from the classification).

## Converter

- **A space after an fi or fl ligature in the Imprint papers (16 words, 9 questions).** "fl ash", "fi nd", "modifi ed",
  "specifi c" in old Higher 2012–2015 and revised Higher 2012 (found 2026-10-17 in the search text; scheme sides not
  counted). MuPDF reports the ligature as "f" at the ligature's full width and a zero-width "l" or "i" at its end, the
  next letter starting there: nothing is printed between them. Most such words come out whole ("fixed", old 2012 P1
  Q5; "flight", revised 2012 P1 Q6), so
  something about these lines (re-setting, the chunking's gaps) reads a word space after the ligature. A fix: a
  zero-width glyph at the end of the glyph before it joins that glyph's word.
- **Long arrows with a label over them read as a short arrow (4 formulas).** Symbol draws a long arrow as shaft
  pieces ("⎯", or "¾" in a font not named Symbol: read as "⎯" since 2026-10-14) up to a head, with the decay's α or β
  set over it at full size; the label is a formula of its own on the line above and the shaft pieces are dropped, so
  the arrow comes out short and the label no longer stands over it (2022 P1 Q13, 2020 P1 Q16; 2016 P1 Q10 is right by
  the model's answer). A fix: a construct for a run of "⎯" ending in an arrowhead with what stands over and under it,
  written \xrightarrow[under]{over}; MathJax draws the stretched arrow in pieces ("⟶", or "←" and "→") and sets the
  labels at script size, so the maths check needs the arrow's pieces as one character.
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
- **The text in a multiple-choice option is re-set without being reported.** `reset.py` re-sets an option's texts
  through its group (`_group`) and keeps the option's printed height: a re-broken or shrunk option text is never in
  the report (`rebroken`, `shrunk`, `fitted`, so the review list does not flag it), nothing under it moves down, and
  the overlap check measures its old box (found by the 2026-10-17 code review, not seen in the output yet; `fitted`
  is not set up for it, and `review.py` does not read `fitted`). A fix changes output: check it with the sample's
  regress diff.
- **Option letters merged into other text (2 questions).** Old Higher 2007 P1 Q12 and 2009 P1 Q3: an
  option letter is read together with a neighbouring label ("A +0·4") or lost inside a figure, so the options are not
  found (they still print as printed).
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
- **The instruction closing Paper 1's multiple choice is kept in its last question (9 questions).** "Write your
  answers to questions 21 to 3x in the answer book." prints under question 20 in old Higher 2011–2015 and revised
  Higher 2012–2015 Paper 1, and comes out as the stem's last text of Q20 (in the question and its search text). Found
  2026-10-14 while counting command words. A fix: furniture recognises a section's closing instruction.
