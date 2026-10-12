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
- **A paragraph split at a scheme's mark.** In old Higher 2008 Q22 (b)(iii) the scheme's "moving back down slope forces
  are in opposite / directions or friction has changed direction" is read as two text objects (the "1" beside the
  second line starts a new section), so re-setting cannot re-flow it and leaves "opposite" alone on a line. Sections
  should continue across a mark that stands beside a line.
- **An old scheme's repeated page heading is kept as text.** "2008 Physics – Higher" at the top of a scheme's later
  pages appears in the converted piece (the column headings beside it are removed).
