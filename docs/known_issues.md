# Known issues

Problems found and left for later, so they are not forgotten. Remove an entry when it is fixed.

## Classification data (courses/higher-physics/)

- **"Given" results do not follow their paper's style.** A given (`parts_meta/*.json`, `given`) states a result in
  the builder where the part that found it is left out, so it should read like its paper. The decimal point is the
  clearest case: the papers print "·" (modern 2015-2020, old Higher 2010-2015, Revised Higher; old Higher 2007-2009
  print a raised full stop, which looks the same) or "." (modern 2022-2026), but the givens use "." for 198 decimal
  points and "·" for 24, whatever their paper. That includes the three written on 2026-10-12 for old Higher 2015 Q26
  (b)(ii)(B) and modern 2015 P2 Q1 (a)(i)(B)/(C) and (a)(ii)(B). Check the rest of their typography the same way
  (minus signs, ×, units with powers) and fix all givens together.
- **43 split sub-part annotations were never reviewed.** The (A)-(D) split generator (removed with the conversion)
  wrote annotations flagged `"review": "split"`, still in 15 papers (`grep '"review": "split"' parts_meta/*.json`).
  The one checked so far (modern 2015 P2 Q1) had lost the dependencies its unsplit parts carried and had the wrong
  kind and relationships for one part (fixed 2026-10-12). Each needs checking against its paper and scheme: marks,
  topic, kind, relationships, `depends_on` and `given`.

## Converter

- **Labels the papers print in the Symbol font come out in Trebuchet.** `sqa-font` has one glyph per character, and
  for + and _ the Trebuchet one wins (the papers print them in Trebuchet more often in text). A figure label set in
  Symbol ("+" and "−" by a cell's terminals, 2026 P2 Q6 and Q12) is therefore heavier than printed (word scores
  0.66-0.91). A fix would give such runs Symbol's glyphs through a stylistic set, measured by the layout model too.
- **An old scheme's repeated page heading is kept as text.** "2008 Physics – Higher" at the top of a scheme's later
  pages appears in the converted piece (the column headings beside it are removed).
- **An exponent after a closing bracket sits lower than printed.** MathType raises it to the bracket's top ("(…)²"),
  TeX by its own rule, up to 0.4 em lower (2015 scheme Q3 (a)). No MathJax parameter moves it without moving the
  exponents of capitals too; the maths check allows 0.45 em for it.
- **Option letters merged into other text (2 questions).** Old Higher 2007 P1 Q12 and 2009 P1 Q3: an
  option letter is read together with a neighbouring label ("A +0·4") or lost inside a figure, so the options are not
  found (they still print as printed).
- **A scheme mark outside its row's region (1).** Revised 2014 P1 Q30 (a)(ii)'s mark lies outside its region (the
  structure check: no marks for (a)(ii)). (Rows and questions whose first line stood above the index's boundary, cut
  or drawn in the row before, were fixed 2026-10-13: a boundary keeps to the table's rules and never cuts a line.)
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
- **Texts far from a figure taken as its labels (27 figures).** A figure's band runs up and down to the nearest body
  text, and any text in it that is not body text becomes a label, up to 120 pt from the figure's drawings. Beyond
  40 pt (`LABEL_FAR`) that catches stem sentences ("Switch S is closed.", old 2008 P1 Q24; revised 2012 P1 Q29,
  2013 P1 Q30, old 2014 P1 Q26), multiple-choice values set in a column beside a circuit (revised 2013 P1 Q17's
  "0 V" … "12 V", 2014 P1 Q16's "12 Ω" … "180 Ω") and scheme working (old 2007 P1 Q22 (d), 2011 P1 Q22 (b), 2012
  P1 Q27 (b)(ii), revised 2014 P1 Q30 (a)(iii)'s "I = 480 A" and "(1)"); it also takes genuine labels set a little
  apart ("not to scale", axis titles beside their tick numbers, "gamma source"), so distance alone cannot decide.
  Detected: the figure's `_far` (the review page flags it). A fix: a far text joins only through other labels
  (chained), never a full sentence or an option's value; it moves texts between objects, so the figures' review
  verdicts reopen.
