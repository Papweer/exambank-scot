# Known issues: tools and tests

The run's tools ([../converter/run_and_tools.md](../converter/run_and_tools.md#pitfalls)).

- `explain.ts` starts MathJax only for `formulas`: on a formula course, its `reset` and `why` can differ from a run. The work
  file's `reset` holds the run's own.
- `export-site.ts` is not loaded by any unit test.
- `fontcheck.ts` reads only font stacks in the built scripts, so a face named anywhere else in them would pass.
