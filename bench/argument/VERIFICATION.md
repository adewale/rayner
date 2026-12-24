# Verification record

These runs overlap. Counts should not be added across runs. The raw logs, extracted readings, keys and per-page observations are in the local comparison archive.

## Frozen comparison

- Baseline `a6bbdb905`. Built all 60 existing subjects and all 60 evidence-backed pages. All 60 unaided pages were independently authored. Rebuilding the method pages after source cleanup produced byte-identical HTML.
- `node --test --test-concurrency=3 scenes/*/*/model.test.ts scenes/tutorial/pythagoras/model.test.ts` ran 578 tests. 572 passed. The six skipped checks were live sabre/vobject in Docker, a Python interpreter with Unicode 17, three live rustc checks and re-reading an external WCAG checkout. See `models.log`.
- The browser sample covered 180 pages at two widths. Three unaided phone overflows are listed in [the report](README.md). 439 Rayner stops per width, one default scenario each. Every browser record carries its HTML hash. The report checks for a changed reading before reusing preferences. This is a text comparison with a browser smoke test.
- All 60 have three judgments and three sampled claim assessments per subject. The reviewers are agents, not participants in a learning study. Reviewers reported some additional local oracle subprocess failures, including Rust unavailability and Node launching Python. Recorded fixtures and direct checks were used. A support judgment is not a claim of reproducing every upstream oracle.

## Changes after the comparison

- `npm run check` and `node tools/repo/docs-code.ts` passed after the Hanoi revision. The benchmark TypeScript passed a separate strict no-emit check with NodeNext, ES2022 target and ES2023 plus DOM libraries. Earlier invocations omitted needed library declarations.
- `focused-final.log` records 91 passes across script, intent, prediction, staged steps, public names and error messages. `notes-final.log` records four additional targeted passes for advisory checks and seek rejection. Both used `node --test --test-isolation=none`.
- `hanoi-tests.log` records eight passes for Hanoi, including independent route, interaction and moving disk checks. The separate revised page built with two sizes. A deliberate wrong transfer in the caption failed the route test. A deliberate hard failure for holding a picture failed the editorial test. Both mutations were confined to disposable copies. See `hanoi-defect.log` and `defect.log`.
- `prototypes.log` records model and markup checks for two still/interactive pairs. The scripted revision found stale geometry and application text in the frozen proof page. The prototypes are experiments with fixed drawing order. No live browser run verified their controls, DOM continuity, animation timing or the revised Hanoi page. Chromium launch failed on sandbox socket operations.

## Incomplete verification

An earlier six-file checker run passed 114 and skipped the opt-in FULL=1 catalog description test (`check.log`). A wider local run was not green. Automatic approval review denied network access for a further test invocation under the local-only constraint. Without that permission Node subprocess calls returned EPERM or empty output. The per-file logs record failures for 3 CLI, 1 gate, 6 tutorial and 10 writing-guide cases. Two additional failures identified stale API ledger descriptions. These were corrected and all 10 public-name tests passed on rerun. Four child-process or FIFO cases failed in the separate 96-pass evidence run (`local-tests.log`). A direct Hanoi CLI check received no child test results, although the Hanoi tests passed directly. These failures remain distinct from the successful focused runs. No full repository suite, every-scenario browser run, native browser or human study was completed.
