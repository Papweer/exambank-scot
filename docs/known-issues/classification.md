# Known issues: classification

The labels ([../courses/classification.md](../courses/classification.md#limits)).

## Open

- Years without a part-by-part report or item statistics (2020, 2026 for some courses, most old papers) keep the model's
  challenging labels, which look too few against the reported years. Some run high instead (N5 Business Management 2021: 18 of 24
  parts).
- Computing Science and the technologies have few non-routine marks. Whether their share should follow the reports' higher-tariff
  marks is open, and would be a relabelling by hand. Engineering Science runs low too (N5 3%, Higher 5%).
- Course support notes' depth column also names assessable content, so a run on key areas alone calls some named content off.
  Give it the depth column before the wider tiers.
- Data-only questions outside those already settled take the on-course rule on their next run.
- Repeats whose labels disagree, listed by `classify.py report`, are still to write.
- Two History topic labels contradict the specification's grouping: AH History 2023 P1 Q47 (Nazi consolidation filed under the
  collapse) and Higher History 2024 P1 Q17.
- Social, business, technology and expressive courses' labels have not been read against their specifications. No specification
  was found for Design and Manufacture or Graphic Communication.

## Left on purpose

- Engineering Science's first papers asked are corrected by hand to the wording the rest were asked under (23 Higher parts, 8
  at N5).
- History has no routine or challenging labels; Geography's challenging labels come from the part-by-part reports.
- Geography's named-case parts were relabelled by rule and marked `fixed` (66 parts).
- Prose reports (N5 and Higher Business Management, Higher Administration and IT) are read comment by comment, with the
  reader's band overruled by hand where a sentence turns.
