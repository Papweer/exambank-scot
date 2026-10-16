# Metadata the site needs

What the agreed page designs (`docs/website_design.md`) need from the bank that it lacks, or has in another form.
Until the bank has it, the app (`design/lab/`) runs it on sample data (`sample.js`, marked "sample" on the page) or
makes it itself. Each entry says what to add, where it goes and what the app does meanwhile. Later rounds add theirs;
remove an entry when the export carries it.

## Browse

- **The grade a question is aimed at, in place of difficulty** (the user, 2026-10-14). The catalogue's `difficulty`
  (1–3, defined in `courses/higher-physics/taxonomy.md`) goes, along with the index's `difficulty` and the
  question's `meta.difficulty`. In its place: whether each marked part is a C or an A mark, as SQA designs its
  papers (most marks C, about 30% A). A question is aimed at grade A if any part is, otherwise grade C. Browse
  filters on it ("Aimed at": Grade C, Grade A, a main filter), sorts by it (Grade C first, Grade A first) and tags
  each result with it. The paper builder will want the per-part values too, to show a paper's balance of C and A
  marks. SQA does not publish this per question, so it would come from a classification pass like the one that
  gave `difficulty` (a model run, which needs the user's go-ahead and a token estimate). Meanwhile: sample values,
  leaning on `difficulty` (`gradeOf`, `design/lab/sample.js`).
- **How candidates did** (sample). Per question (better, per part): most got it right, about half, few. The source
  would be SQA's course reports, which name the questions candidates did well or badly on, for the years that have
  one. Meanwhile: sample values.
- **Relationships typeset as printed.** The taxonomy keeps relationships as codes (`Ek=½mv²`, `1/Rp=1/R1+1/R2`,
  `graph-area`): `courses/higher-physics/taxonomy.md`, "Relationships", parsed by `tools/taxonomy.py`. Browse shows
  each one as the relationships sheet prints it, so each code needs its LaTeX, or words for the codes that are not
  formulas (`vectors`, `energy-conservation`, `oscilloscope`, `given-relationship`…). The export would typeset them
  with the converter's MathJax (as it does a question's formulas) and ship the SVG, so the site runs no MathJax.
  Meanwhile: `courses/higher-physics/relationships.json` (every code; written from the sheet), typeset by
  `design/lab/build.py`. When the export takes it over, some codes could be renamed to match the sheet (`Rs=R1+R2` is
  printed with R_T; `F=Gm1m2/r²` with Mm).
- **Command words, grouped by meaning.** Eight choices: Calculate or determine (with Estimate); State, name or
  identify (with Give); Explain or justify; Show that (with "Show by calculation"); Describe; Suggest or predict;
  Sketch or draw (with Plot, "Complete the diagram / sketch graph", "Add a line to the graph", "Mark on the
  diagram"); Compare. "Use" / "Using" is no longer one: it only leads into the task ("Use the graph to determine",
  "Using your knowledge of physics, comment", which the open-ended kind already covers). Needed per part, from each
  part's own text, as an index field (`commands`), made by `tools/export_site.py`: no classification needed.
  Meanwhile: regular expressions over the whole question's search text (the profile's `commands`,
  `design/lab/profiles.js`, matched in the browser), which also match words that are not the task.
- **Nothing for the filters dropped from Browse:** Used before, Your practice, Place in the paper, Data sheet,
  Reading, Number of parts, Context, Kind of drawing, Contains, Maths needed.
- **No variants:** `families.json` and the index's `family` go from the export (`docs/website_start.md`).
- **No descriptions** (the user, 2026-10-14): the site shows no question's description anywhere, so `summary` and
  `summary_clean` go from the index and the question's `meta` (`tools/export_site.py`); the catalogue can keep them
  for classification. Search runs on the question's own words (`search.json`), its topics and relationships.
