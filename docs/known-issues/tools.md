# Known issues: tools and tests

The run's tools ([../converter/run_and_tools.md](../converter/run_and_tools.md#pitfalls)).

## Open

- `explain.ts` starts MathJax only for `formulas`: on a formula course, its `reset` and `why` can differ from a run. The work
  file's `reset` holds the run's own.
- `export-site` copies every file in a question's development export folder, not only those the question draws (`sources(q)`), so
  a stale figure left by an older convert can land in `site/data`. Until fixed, check for untracked files before adding a course's
  folder.
- `export-site.ts` is not loaded by any unit test.
- `fontcheck.ts` reads only font stacks in the built scripts, so a face named anywhere else in them would pass.
