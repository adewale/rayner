# Testing Rayner

For a repair, run its owning test first, then the relevant integration checks once the change settles, and let CI cover the catalog and platform matrix. A small follow-up needs no second full local run unless it changes those broader contracts.

Comments in the player's tests cite the requirements of the designs it was built from: player-guidance G1 to G7, player-redesign R1 to R10 and player-tile T1 to T9. The requirements and their rationale are at [player-guidance](https://github.com/adewale/rayner/blob/ce11e0ac611cc7b4babc24a573039ef96f179c3f/specs/player-guidance.md), [player-redesign](https://github.com/adewale/rayner/blob/ce11e0ac611cc7b4babc24a573039ef96f179c3f/specs/player-redesign.md) and [player-tile](https://github.com/adewale/rayner/blob/ce11e0ac611cc7b4babc24a573039ef96f179c3f/specs/player-tile.md); the current contract is [the reference's page section](PUBLISHING.md#page).

```sh
npm run check             # types and consumer API
npm test                  # standard assertions, seeded properties and each explainer folder's own tests
npm run test:full         # larger generated runs
npm run test:embeds       # Chromium reader, transport and interaction checks
npm run demos:check       # build and validate the catalog once
npm run demos:review      # review that exact catalog as served
npm run pack:smoke        # fresh installed-package checks
```

The domain API is accepted against four independent boundaries:

- Initialized model and shown fields must be valid before any frame callback, including seek
  and empty runs. Source and installed-package consumers must preserve exact named-interface
  and union inference and reject uninitialized fields, wrong reducer/tween values and erased
  key access. Real scenario tests compare selected domain starts at frame zero.
- A detached drawing context must reproduce palette, localized descriptions, RTL layout and
  shaping without a Stage. Historical redraws must retain the context used for their picture.
  Interleaved contexts and an explicitly unshaped draw under a foreign ambient service exercise
  the hidden-global failure case.
- Watch tests independently supply conflicting same-key values in all four channels, with
  absent specimens, literal/prototype-sensitive keys, locale and a single display cap. The
  same readings must reach describe, check report and the pruned player payload.
  Served-reader tests cover the actual ticket-link and request-state distinction.
- Observation tests count full model states and actual checked continuations independently of
  displayed values. The guarded search's ten-state/nine-edge inventory has three published
  values; equal blank-page observations still accept different future events. Duplicate words
  for different observations, bad transition endpoints and invalid/impure selector values must
  reject. Singleton observations and separately sampled model exploration must remain valid.

Every repaired boundary includes a deliberate defect control. Type checking, the standard
suite, installed-package checks, real browser interaction and the strict catalogue then cover
integration; none of those substitutes for the independent domain oracles.

Property tests (fast-check, with `fc` and `params` from `test/lib/pbt.ts`, or `scenes/explainers/lib/pbt.ts` in an explainer's folder) draw their cases from the seed committed in `scenes/explainers/lib/pbt.ts`, so a run and its re-run draw the same cases. CI's gate, the `check` job, runs them from that seed with `FULL=1`, ten times as many cases, so a pull request's gate draws the cases the gate before it drew, unless the pull request changes the tests themselves. The scheduled `properties` workflow (nightly, or run by hand with a seed) runs the same tests with `FULL=1` from a fresh random seed, which it prints first, to find the cases the committed seed misses; what it finds blocks no pull request. A failed property prints its seed and counterexample path, and `tools/repo/ci-tests.ts` prints the command that replays it, `FC_SEED=<seed> FC_PATH=<path> node --test --test-name-pattern='^<test name>$' <file>` (add the lane's other settings, such as `EXPLAIN_BROWSER=1`). `FC_SEED` alone draws from another seed, and `FC_RUNS=<n>` sets every property's count.

Use Node 24 or later. Every browser check launches Chromium through `tools/lib/browser.ts`, which uses Playwright's pinned build if it is installed and otherwise another installed Playwright build or a system Chrome or Chromium that launches and renders within four major versions of it ([Finding Chromium](REFERENCE.md#finding-chromium)); run `npx playwright-core install chromium` only if none is found, or set `CHROMIUM_EXECUTABLE_PATH` to choose one. A test or tool never calls Playwright's `chromium.launch()` itself. `test/chromium-discovery.test.ts` checks the search order and the fall-through with a fake filesystem and launcher. Optional lettering capture checks need the fonts and Python requirements in [LETTERING.md](LETTERING.md). A skipped check supplies no pass evidence.

Engine tests that request an explainer's default scene replay its pinned snapshots and outline lettering without collecting or tracing unused settings variants. Legacy subset-font scenes retain their existing collector path. `default-scenes.test.ts` compares this preparation with the full collector: traced state and every frame in both rendering modes, across plain, diagram and custom-font examples. The catalogue and each explainer's own evidence continue to validate all their declared scenarios. The cache oracle retains its warm history, fresh-copy cold render, both output modes and original frame sampling. Paint-cache keys compare primitive fields directly; `svg-paint-cache.test.ts` verifies that each paint change invalidates the cache without changing older records.

| Contract | Owner |
| --- | --- |
| Domain values | Each explainer folder's own evidence (below); `view-readouts.test.ts` pins reader values |
| Engine geometry and animation | Seeded properties, Manim/raster references, native SVG and seek/cache tests |
| Public extension recipes | `recipes.test.ts` checks model/picture/trace agreement, copy ownership, intermediate geometry, seeking and schedule conflicts; package smoke runs the checkout’s probes against a fresh install |
| Staged steps | Each local example’s picture is a view of its local `StepRecord.state`, separate from the persistent model's `before` and `after`. `rayner check` redraws that input and draws other states; `staged-steps.test.ts` shows counter and captured-constant defects failing, and verifies the typed model during frames and callbacks |
| Shared sampled state | `tween-state.test.ts` rejects competing model writers before sampling, checks two dependent views against one model at every frame, and compares seeks with full frames after preceding syncs |
| Machines | `rayner check` inventories bounded durable states and distinct incoming presentations, reports truncation, and checks each picture, its labels at 1280 px included, and at a live step on a 390 px phone; `machine.test.ts` checks replay, seeking, shortest paths, a picture that cannot tell states apart, and a live step whose note reads under 12 px on the phone |
| Editorial notes | `explain-script.test.ts` and `explain-gates.test.ts` keep a held picture, a long caption, an implicit answer or an unlabelled colour cue reviewable without failing the build |
| Motion | `rayner check` follows every keyed part through every play of every scenario and every event from each explored machine state, within its declared limit, and fails a jump, flicker, words readable before the token that causes them lands, a token over a label, or words scaled down to travel; `keyed-motion.test.ts` brings back one defect of each of the first three kinds that filming the Poppy series found (a transition squeezed into a shorter run time, a name that blinks mid-flight, an answer written as its ticket sets off) in `test/fixtures/motion` and shows each failing and the fixed scene passing, and shows the last two on small scenes; `motion-corpus.test.ts` holds the check to its recall on 59 defects filmed in the Poppy series, each brought back as edits to the current scenes ([the motion corpus](https://github.com/adewale/rayner/blob/main/docs/MOTION-CORPUS.md): a sample by default, every entry with `FULL=1`) |
| Scene invariants | `rayner check` runs each `addInvariant` invariant on every frame of every scenario and each sampled live transition, authored or default, with explicit sampled-transition checked/held counts; `recipes.test.ts` proves an invariant fails on the counterexample, and each explainer's invariant was shown to fail on its old behaviour |
| Extracted choreography | `choreography.test.ts` checks geometric anchors, route/opacity samples, legacy frame equivalence, JSON state boundaries, nested schedules and writer conflicts |
| Requested lettering | `lettering.test.ts` checks declarations, isolation and glyph contracts; the catalog builder checks actual receipt fields and page bytes |
| Shared player shell | `explain-reader-shell.ts` runs during every catalog scenario at both reading widths; embed tests retain English/French standalone, raw iframe and loader crop checks |
| Tile tint and contrast | `browser/embed-tint.test.ts` reads computed colours from the shipped stylesheet for every palette under both system schemes and automatic/light/dark selection. An independent WCAG oracle checks primary text at 7:1, secondary text at 4.5:1 and accents at 3:1, plus a visible tint toward the scenario paper within the 10% ceiling. Equivalent CSS whitespace preserves colours; missing, excessive and wrong-way tint and low contrast in each role are deliberately rejected |
| Story evidence | `demos:review` visits every resting step in every scenario at 390 and 1180 px, using actual controls and matching ready events. Credited subjects require composited contribution and labels retain their glyph cores. Built exact live-event obligations reject a history omitted at every width and in the frame, even if receipt counts are repaired |
| Narrow openings | Independently claimed main-step subjects open fresh at 320×568; their labels must reach 12 CSS px and retain their painted glyph cores |
| Interaction | Dedicated Chromium owners cover keyboard, touch, history, resize, motion, audio, CSP and cross-origin messages. `browser/explain-live-keyboard.test.ts` verifies retained focus with real Enter/Space, event outcomes, endpoint-validation work and fresh-link replay equivalence at phone/desktop widths and both motion preferences |
| Packaging and platforms | Fresh installed-package checks on Linux and Intel/ARM Mac, on minimum and current Node 24 |
| Motion corpus | `motion-corpus.test.ts` measures the keyed motion check by editing a frozen copy of the Poppy chapters (`test/fixtures/motion-corpus/poppy/`), never the current ones; its full run requires every frozen baseline to replay with no finding |
| Evidence and citations | `evidence-archive.test.ts` checks each archived audit, at the commit `docs/evidence/archive.json` records in `main`'s history, against its hash there; `commit-citations.test.ts` requires every Rayner commit a living doc or corpus entry cites to resolve, to be in `main`'s history or kept by a `provenance/*` tag (so any branch can be pruned), and every permalink's path to exist at its commit. Both need full history (CI's `fetch-depth: 0`) |
| Browser diversity | ARM Mac/current Node runs WebKit story review and the real Safari reader through `safaridriver` |

## Triage a failed random campaign

A scheduled failure is evidence to investigate even when the fixed-seed PR checks pass. The workflow retains the full failed test log for 30 days, including replay commands, and prints the campaign's seed in its summary. It does not automatically file issues or make all subsequent PRs fail.

1. Record the run URL, source commit, seed and counterexample path, failed test, runtime and reference-tool versions, and any required browser settings. Download the log before it expires; retain the small counterexample with the repair or an explicitly tracked unresolved failure.
2. Run the printed replay command against that commit. Preserve the input domain and oracle. If the failure is environmental, record the observed prerequisite failure rather than treating an unrelated exception as a model refusal.
3. For a behaviour defect, add a deterministic regression to its owning test, show it failing on the old code, then repair the implementation. Run the replay and the owning generated tests at expanded counts. Do not close the failure by changing the committed seed or filtering out its input class.
4. In the repair PR, link the campaign, record the before/after result and exact commands, and identify any remaining failure. If it cannot be fixed in that PR, link a tracking issue with its owner and release disposition. The release review checks unresolved campaigns explicitly; a later scoped or fixed-seed green run does not resolve one.

The unified-diff regression in `scenes/explainers/unified-diff/model.test.ts` preserves the repeated-context, overlapping-hunk case found by campaign [43872787322](https://github.com/adewale/rayner/actions/runs/43872787322), seed `698884227`. Campaigns [43712805840](https://github.com/adewale/rayner/actions/runs/43712805840) (seed `1379296889`) and [44096686285](https://github.com/adewale/rayner/actions/runs/44096686285) (seed `765104598`) failed the same property on other overlapping-hunk inputs; both replays pass since that repair.

The enlargement regression in `test/explain-camera.test.ts` preserves what campaign [44906574438](https://github.com/adewale/rayner/actions/runs/44906574438), seed `298291826`, found: a diagram returned to its whole view sat 0.00013 stage units from home, just outside the property's tolerance, because the return was computed from float32 points every move had rounded. The return now lands on the built points, and `test/explain-diagrams.property.test.ts` asserts equality.

## An explainer's own evidence

The [catalog](https://github.com/adewale/rayner/blob/main/scenes/explainers/catalog.ts) lists the lessons that `demos:check` builds and `demos:review` verifies. The [test inventory](https://github.com/adewale/rayner/blob/main/test/lib/scene-inventory.ts) adds six fixtures at their original paths so their source oracles, recorded diagrams and benchmark inputs still work. These cover code diffs and embeds (`mr-cache`), shell state (`just-bash`), journey diagrams (`gnome-files`), maps and raster comparisons (`wcag-map`), right-to-left panel layout (`layout-direction`) and Lantern’s original source (`fork`). The shared fidelity test runs every scenario in both sets. Every fixture's pinned diagrams are test inputs: `test/perf.test.ts` renders each inventory scene from its snapshots, and the GNOME Files, Mr Cache and WCAG map scene tests read theirs. Those three hold the only journey and mind-map snapshots of real lessons, which `explain-real` requires in its family corpus. `test/explain-gallery.test.ts` checks that each folder belongs to exactly one set.

Each explainer folder (`scenes/explainers/<id>/`, `scenes/tutorial/<id>/`) holds the evidence for what it says, and its script's **Checked against** line names those files, which `rayner check` requires to be there:

| File | Owns | Run by |
| --- | --- | --- |
| `model.test.ts` | The model against its source: vectors, real-program answers, exhaustive searches and properties. It imports only the folder's files, `scenes/explainers/lib/` (including `pbt.ts`, the seeded fast-check settings) and the public entry points, `rayner/testing` among them | `rayner check`, first; `npm test` |
| `answers.ts` | The script's answer and its reader questions' answers, computed from the model; the facts their words take as given are in `model.test.ts` | `rayner check`; `test/explain-script-answers.test.ts` for the whole collection |
| `scene.test.ts` | Assertions on the scene and its pictures: views against state, captured diagrams, the story's steps. It loads the explainer with `loadProject` or its snapshots with `loadSnapshots`, and reads pictures in words with `pictureWordsAt`, builds a diagram from a snapshot with `diagramOf`, and asserts with `assertStepState`, `assertSteps` and `assertViewFollowsState`, all from `rayner/testing` ([an explainer's test](TESTING-REFERENCE.md#an-explainers-test)). Like `model.test.ts` it imports only what an outside author can, and `npm run pack:smoke` type-checks it against the packed declarations | `npm test` |
| `fidelity.ts` | Every authored scenario's step state against the program the explainer explains, as `check(trace, values, run)`; a check whose steps hold the scene's model types its trace `TraceOf<typeof Explainer>` ([typed traces](TESTING-REFERENCE.md#typed-traces)) | `test/explain-fidelity.test.ts`, which collects each explainer once |
| `oracle/` | The independent program that produced a fixture, run by hand; each writes beside itself | by hand, or its `--check` |
| `fixtures/` | What an oracle or a measurement recorded | the folder's tests |

Shared helpers stay in `test/lib/`. Engine tests that use an explainer as an example (the CLI, describe, watch, the reader values) and the Chromium reader tests in `test/browser/` stay where they are. `npm test` runs `scenes/*/*/*.test.ts` with the rest.

CLI behavior is tested through `run(args, { stdout, stderr })` in `tools/explain.ts`.
It returns an exit status and writes command output through those two callbacks; only the
executable adapter reads `process.argv`, writes process streams and sets `process.exitCode`.
`test/lib/cli-contract.ts` captures the explicit writers for help, option errors and real
temporary-project operations. Watch tests supply writers too. They do not replace global
console methods, filter runtime warnings, or launch Node once per argument combination.

The installed-package gate runs the same contract against the installed implementation.
A few executable smoke checks retain the separate proof that npm's bin link starts, prints
help/version and returns a failing OS exit status. External source/compiled-module loading,
capture tools and long-running preview retain their process integration boundaries; these
do not own the full argument/help matrix.

The primary Linux/current-Node lane owns the complete browser suite. Minimum Node retains the standard suite, CLI and author-review browser checks, plus installed-package capture and preview. It does not repeat every reader interaction. Set `EXPLAIN_WEBKIT=1` or `EXPLAIN_SAFARI=1` for those browser checks. WebKit emulation does not establish physical iPhone touch, rotation, zoom or VoiceOver behavior.

The motion-burst properties in `test/browser/explain-embed.test.ts` own early controls, direct-link resting SVG comparisons and reuse of a live scene. The scheduled audio property owns delayed resumes and sound cancellation on navigation, Stop and Pulse changes. Resting-picture assertions wait for a ready event matching the accepted step and settings before the history-idle guard; a counted 1000 ms render keeps completion separate from an idle-time guess. Native mutation-observer and audio-resume microtasks reject resuming canceled continuations. The scope driver checks and resumes in one turn; ReaderSink guards pending native paints. `test/browser/explain-loading.test.ts` owns latest host requests, native footer links, Tab, child navigation, zoom and pointer-release cleanup while a scenario loads.

Phone close-up checks observe the already-navigated phone and desktop quiet windows concurrently. Each still requires its original 300 ms window and settled conditions; the fresh-link picture comparison remains a separate observation afterward. This overlaps independent waits without substituting a shorter idle delay for rendering readiness.

`reader model fixed runs: teaching and source navigation, segments, scenario rebuilding and ending controls` owns fixed navigation, segment, scenario and ending sequences; model verification checks independent labels, Tab stops, progress, history and focus. `the shared tile preserves English/French chrome and headings, standalone, in a raw iframe and in the loader` retains the shared-shell crop, heading and overflow checks. Canonical catalog chrome and teaching-step checks remain in `explain-reader-shell.ts`. Shared page/context fixtures preserve each caller's setup and assertion domain.

Catalog generation has one CI owner. Six story jobs consume that output, assigning complete scenarios deterministically from the independently built inventory. A scene may be collected by several shards; each shard reviews only its assigned settings, retaining every step, standalone width, framed phone view and required live history for each case. Shard 1 alone checks the gallery, headers, host embeds and complete site export. The final required `story` check rejects missing, duplicate, stale or failed parts against the independent built inventory. Both widths open fresh. The narrow-opening inventory names required subjects and explicit exclusions; a receipt cannot invent a new exclusion. Reproduce shards with `npm run demos:review -- --shard N/6`, then `node tools/repo/explain-review-merge.ts --shards 6`. The merger's default remains three for older local campaigns; pass the actual count explicitly for any other campaign.

Story checks bind caption subjects to actual SVG paths, computed paint, native bounds, clips and tour stops. Each credited stop also checks composited pixels; a later opaque shape cannot supply visibility through the hidden subject's bounding box. Named labels and explicit whole-arrow claims must remain complete; highlighted routes must contribute visible ink. An unchanged picture needs an explicit subject. These checks cannot infer arbitrary caption meaning or prove domain truth: inspect the opening, a countercase and the ending against their sources.

Paint checks can share a native raster pass only when each subject's conservative transformed paint bounds miss every other subject's entire comparison rectangle. Each subject keeps its own contribution, glyph-core peak and coverage check. Ambiguous effects use singleton checks. Baseline and counterfactual images use the identical integer crop, so unrelated antialias changes at a crop boundary cannot supply evidence. Context-only size and clipping measurements do not create paint obligations; a required fragment of a logical label still requires its complete word.

Raster jobs queue metadata and permit at most four native decodes. Temporary edits to the detached SVG are restored before yielding, and image and canvas resources are released before further work. Browser cache retention is not bounded by that worker limit.

`npm run check:budgets` uses the built catalog hashes and three Chromium startup samples at 390 px with 4× CPU slowdown. It checks an 8-second median ceiling for representative pages; builds separately enforce 1.5 MiB raw and 450 KiB gzip limits ([the page](PUBLISHING.md#page)). This is a localhost CPU surrogate, not a physical-phone or network result.

Outside authors use `rayner review scene.ts --out public/example.html`, with an optional `scene.review.json` naming the subjects a caption points at. A successful review keeps the exact page and its headers, receipt and loader. Rendering fingerprints cover runtime assets and producer dependencies. A change to the reviewer needs new review receipts but reuses unchanged source builds; `scene.review.json` is a scene-folder input, so changing it needs a new build too. Installed tools hash their bundled bytes. Collection operations snapshot shared producer inputs once and check them again before accepting output.

Keep the current validation record in CI and the generated `out/` artifacts. Commit a representative screenshot or a durable source oracle when it helps a reviewer; dated run transcripts and repeated receipts belong in CI or Git history, and older audit records are not a release gate.

A test reads an explainer's steps from the scene, not from a copy of its list: `assertSteps` in `rayner/testing` fails unless the steps a test reads by name are there in order, whatever else the story gains or loses, and `test/lib/steps.ts` gives the repository's tests a trace's step ids (`idsOf`, on one path or the whole story) and a scene's (`stepIdsOf`). Pin the whole list only when the list is the point.

When consolidating tests, move every assertion to a named keeper and show that it rejects a deliberate defect. Keep independent values and endpoints, native paint, raster references, package checks and the full scenario inventory. [test/AGENTS.md](https://github.com/adewale/rayner/blob/main/test/AGENTS.md) records these rules. A test's name says what it asserts, and more runs do not make up for a missing input class or oracle.

The compatibility matrix downloads the primary job's tested archive, `rayner`. Package smoke verifies its package name, source commit and SHA-512 integrity before installation and checks integrity again afterwards. It does not repack on each platform.

`scenes/explainers/latest-search/fixtures/latest-search-view.ts` retains the four guarded/unguarded chart scenarios for the state/view oracle. The public Latest Search lesson has two completion-order scenarios and compares both guards in each, including the ticket decision. That folder's `scene.test.ts` owns both boundaries.

Browser tests live in `test/browser/`; `test:embeds` discovers every test there. `test/browser/explain-site.test.ts` builds two lessons in an isolated directory, exports them without a full catalog, checks the chosen entry and subset counts, and proves a damaged selected page leaves the last export intact. Pure snapshot-codec properties remain in `test/page-snapshots.test.ts`; the browser directory owns native gzip expansion.

CI runs the full campaign for code, fixtures, workflow changes, executable documentation, unknown paths and explicit dispatches. Prose-only changes on PRs and main run the onboarding, tutorial and writing-guide assertions plus whitespace checks. The `compatibility-prose` matrix reports four compatibility contexts for those runs, and the explicit minimum-Node lane reports the fifth after checking the scope decision, because GitHub counts only the pull request's own run towards a merge. The required `check` and `story` jobs reject a failed scope decision. A main push may reuse a successful same-repository PR campaign from the last 24 hours only when all twelve campaign owners ran successfully (including the package job and macOS ARM), the archive records the same Node version and clean checkout, and the tested synthetic merge has exactly the same Git tree as main. Missing or expired proof runs full CI. Release dispatches always run fresh validation and produce their own artifacts.

The `package` job validates and uploads one candidate early. The `check-core` and `check-browser` jobs run in parallel after that candidate, alongside `minimum-node-core` and the four other compatibility lanes; each compatibility lane installs the candidate's verified archive instead of rebuilding it. The core worker retains lettering capture, types and the full seeded suite; the browser worker builds the public fixture imports and runs the complete `test:embeds` owner. The minimum Node standard suite has its own `minimum-node-core` owner at Node 24.0.0. Its existing Ubuntu compatibility context requires that owner to succeed before running the unchanged native CLI tests and exact candidate smoke; it rebuilds local public imports with `npm run check`. Both minimum-Node jobs retain 30-minute limits, while the other four platform lanes start independently after the package job. `check-core` and `check-browser` retain the same Chromium, font and required-oracle setup and their 60-minute limits. The required `check` job always checks the scope decision and, for full validation, requires the package and both workers to report literal success. Missing, skipped, failed or cancelled selected workers cannot pass the gate or satisfy campaign reuse. Catalogue and story review remain separate required owners. Starting macOS runner acquisition early overlaps its queue with the expanded tests; it cannot guarantee that GitHub assigns a runner.

`tools/repo/ci-tests.ts` emits a heartbeat every 30 seconds with elapsed time and time since child output. For direct Node test commands it also reports file starts and completions, including duration and failure, from live `test:dequeue`/`test:complete` events. These can arrive before the ordinary ordered test results. The normal reporter, property replay commands and failing exit status are retained. Heartbeats establish wrapper liveness, not successful tests. `test:embeds` uses the same wrapper.

The final `ci-status` diagnostic summary lists queue and execution times. A cancelled job with no assigned runner and zero steps is reported separately with a targeted `gh run rerun ... --job ...` command. Inspect the cancellation reason before retrying: metadata alone cannot distinguish provisioning, manual and concurrency cancellations. A missing runner never counts as a platform pass, and the diagnostic job does not retry or weaken a gate. If GitHub's metadata API is unavailable, this optional report may be missing; the actual validation jobs retain their results.

`scenes/explainers/statecharts/model.test.ts` compares the statecharts model with XState; `oracle/statecharts.ts` beside it says how to regenerate its fixture.

## Oracles CI runs and recordings

Some model tests run the outside system the explainer describes. A test that needs a tool this machine lacks skips, so `npm test` passes for a contributor without it. CI's `check-core` and `check-browser` jobs set `RAYNER_REQUIRE_ORACLES=1`, and there the same test fails instead of skipping. Every skip in an explainer's tests goes through `scenes/explainers/lib/oracle.ts`: `skipOracle` for an oracle CI runs, `skipOptionalOracle` for a rerun CI does not run. `test/explain-oracles.test.ts` fails on any other skip, and on an explainer missing from the tables below.

### Run live in CI

| Explainer | What the test runs | What it needs |
| --- | --- | --- |
| birthday-paradox | `oracle/birthdays.py`, compared with `fixtures/birthdays.json`: a second script of ours, so its grade is `none` | CPython 3.12 (the Ubuntu 24.04 runner's `python3`) |
| python-dict | `oracle/cpython_dict.py`, which reads the dict's storage from memory | 64-bit CPython 3.12 |
| isdigit | `python3` on the check questions' cases and the `isdigit()` row; Node's own Unicode data | any `python3`; Node with Unicode 17.0 |
| galton-board | `oracle/galton.py`: `math.comb`, `fractions.Fraction` and `statistics.NormalDist` | any `python3` from 3.8 |
| float-sum | `oracle/doubles.py`: CPython's float, with `decimal`, `fractions` and `math.nextafter`; JavaScript's own `+` and `Number()` | any `python3` from 3.9 |
| unified-diff | `git diff --no-index` and `git apply -v`, on the page's files and on drifted copies of random files | the Git CLI |
| string-length | `Intl.Segmenter` and `TextEncoder`, compared with `fixtures/segments.json`; `oracle/lengths.py` for `len()` and `str.encode()` | Node with Unicode 17.0; any `python3` |
| send-sync | `rustc` compiles the model's claims and the opening program | `rustc` on PATH or in `RUSTC` (the runner image has one) |
| reservoir-sampling | `shuf -n 1` on piped lines, 600 runs each for three and five lines from fixed random bytes; how often each line is kept, against the model's 1 in N | GNU coreutils' `shuf` (on the Ubuntu runner) |
| fork | `git show` of Lantern's code at the fork base | the full history (`fetch-depth: 0`) |

These run without a skip, so they fail wherever their tool is missing: git-branches and exgit (the Git CLI), mr-cache's `fidelity.ts` (`git diff`), latest-search (Node's promises), state-machine (Node's own WebSocket, against the local server in its `oracle/socket.ts`), lantern (Rayner's engine) and agentic-mermaid (its verifier, a dependency of this checkout).

### Recorded once, not run by CI

CI compares the model with what these systems answered when someone ran them; it does not run the system. The date or version is in each script's **Checked against** line.

| Explainer | Recording | Rerun by hand |
| --- | --- | --- |
| isdigit | CPython 3.15.1's answers for the shown characters | with a `python3` whose Unicode is 17.0.0 (CI's 3.12 has 15.0) |
| ical-recurrence | sabre/vobject 4.5.7 (`fixtures/sabre.json`) and a Baïkal 0.10.1 run | `SABRE_DOCKER=1` (Docker) |
| wcag-map | the w3c/wcag repository at WCAG22-20241212, transcribed | `WCAG_REPO=<checkout>` |
| pg-page | Postgres 18.6 in Docker, 2026-10-25 | by hand |
| ext4-space | mkfs.ext4 1.47.3 on Linux 6.8.0 | by hand |
| send-sync | rustc 1.99.1's table, from the `rust:1.99.1-slim` image | by hand |
| bloom-filter | Go 1.24.7's `hash/fnv` (`oracle/fnv.go`) | `go run oracle/fnv.go` in its folder |
| analemma | henge's Skyfield recording, below | with henge's |
| token-bucket | golang.org/x/time/rate v0.15.0 (`oracle/`, a Go program) | `go run` in `oracle/` |
| traffic-policy | kube-proxy v1.37.1's test strings and one Go run | by hand |
| statecharts | XState 5.33.3 (`oracle/statecharts.ts`) | `node oracle/statecharts.ts <dir>` with XState installed |
| tailwind-gamut | Color.js 0.7.1 | by hand |
| gtfs | gtfs-kit 13.0.1 | by hand |
| henge | Skyfield 1.55 with JPL DE440s and GeographicLib 2.1 over four OpenStreetMap nodes (`oracle/sun.py`); Natural Earth 1:110m land (`oracle/land.py`); pyerfa 2.0.1.5 (`oracle/henge.py`) | with skyfield, geographiclib and DE440s; with the Natural Earth file; with pyerfa installed |
| great-circle | GeographicLib 2.0 (`oracle/great-circle.py`) | with geographiclib installed |
| periodic-groups | NIST Atomic Spectra Database ground configurations | by hand |
| quotient-familial | openfisca-france 176.1.3 | by hand |
| cert-renewal | Let's Encrypt's ARI windows on 2026-10-25; Certbot 5.8.0 and Boulder test vectors | by hand |
| font-metrics | uharfbuzz over EB Garamond 5.3.0's original fonts | by hand |

Each script's **Grounding** line gives the same grade to readers: `live`, `recorded`, `read` (a specification or source read, not run) or `none` (nothing outside the model's own tests).

### Native route observation

The shared chapter route keeper snapshots SVG through public drawing operations and uses awaited native tasks. Temporary diagnostic paint is restored before yielding, and each physical trip needs its own visible movement witness. `test/route-ink-await.test.ts` follows resolved observation calls, including aliases and transitive clients, and rejects a lost await. Native black/white foreground controls keep moving apertures and hidden underlays from supplying a false witness. Chapter oracles still name their protected subjects, legal reader origin and semantic obligations independently of route construction.

The [motion corpus report](https://github.com/adewale/rayner/blob/main/docs/MOTION-CORPUS.md) separates raw rejection, exact-target credit, guard refusal and chapter prevention. An early refusal is not a filmed diagnosis. Keep old targets when an intended layout change moves the historical victim, and add a separately named current native control. Worker exit, schema, unique inventory and UTF-8 transport checks are evidence admission boundaries. Content hashes record capture provenance and verifier freshness; they are not behavior expectations.

## Repository scripts

The scripts below, and the tools under `tools/repo/` they run, belong to this repository: the `rayner` package does not ship them, and `test/package-boundary.test.ts` checks its archive for them. `tools/` outside `tools/repo/` (and the oracles in `tools/oracle/`) is the `rayner` command.

| Script | What it does |
| --- | --- |
| `npm run check` | TypeScript over every project, then a consumer compile against `dist/` |
| `npm test` | The test suite; browser and live tests skip unless enabled |
| `npm run test:full` | `FULL=1`: every frame and ten times as many property cases |
| `npm run test:embeds` | Real Chromium: capture fidelity, cross-origin embeds, history, phone layout, offline, no JavaScript, a lettered page drawing its requested letters |
| `npm run demos:build` | Build every explainer, the gallery, `evidence.json` and a two-embed page into `out/explainers/`, with each explainer's `describeExplainer` JSON in `<id>/describe.json` for `site:export` |
| `npm run demos:check` | `demos:build` plus `check` on every scenario |
| `npm run demos:serve` | Serve `out/` on port 5175 with each page's headers and byte ranges; `-- --port n` |
| `npm run demos:review` | Open every served scenario at 390 px and 1180 px in Chromium and check captions, artwork, errors, outside requests and headers. Screenshots go in `out/review/`. |
| `npm run bench` | Manual interleaved BASE/HEAD browser measurements; skips identical built pages and reports insufficient samples as inconclusive |
| `npm run site:export -- <site-root>` | Copy the built pages, posters and loader under `<site-root>/projects/rayner` (`--path` changes it), with every step's preview picture of the default scenario as `<id>/<step>.png` (the 960 × 540 still centred on a 1080 × 540 canvas of the stage's paper, since X shows these cards at 2:1; a palette PNG of at most 256 colours taken from the picture, each channel within a few levels of the render), and write their `_headers` block to `out/site-headers.txt`. `--origin https://example.org` also writes a share page per step whose name is letters, digits, `-` and `_`, `<id>/<step>.html`, which sends a reader to the player at `<id>?step=<step>`, and adds the same link-preview tags to each explainer page, for its gallery tile's step: `description`, Open Graph (`og:type`, `og:title`, `og:description`, `og:url`, `og:image`, `og:image:width`, `og:image:height`, `og:image:alt`) and Twitter card (`twitter:card` = `summary_large_image`, `twitter:title`, cut at a word to the 70 characters X shows, `twitter:description`, `twitter:image`, `twitter:image:alt`), with absolute URLs, and `<meta name="rayner:share" content="<origin><path>/<id>/">`, which the player's Copy link reads; then it checks every page has each tag once and each picture exists at the declared size. Link previews come from the HTML a crawler fetches, and a static host sends the same HTML for every `?step=`, so a step needs its own URL to preview. Each explainer's `<id>.json` is copied from `demos:build`'s `describe.json`. The export fails before writing anything if a scene's code, its folder or the engine changed since `demos:build` ran. `demos:build` and `site:export` refuse two page ids that are equal ignoring case, and a scene whose `meta.id` is not its catalog id. Several collections can share one site, each at its own `--path`: each export replaces only its own marked section of the site's `_headers` and `llms.txt` and pins those sections in its `deployment.json` (version 2). `--index none` writes no generic gallery at `<path>/index.html`; `--llms-heading` names the collection's `llms.txt` section ([Publishing](PUBLISHING.md#several-collections-on-one-site)) |
| `npm run pack:smoke` | Pack `rayner`, install the archive into a fresh project with a plain `npm install`, check that the command runs, that the diagram add-on stays out until the command asks for it by name, that nothing but the entry points can be imported and nothing outside `files` ships, then add the add-on, type-check `test/consumer/consumer.ts` and every explainer and recipe (engine imports rewritten to the entry points) against the packed declarations, build an outside scene; `EXPLAIN_BROWSER=1` adds installed diagram capture and starter authoring |
| `npm run build` | `build:lib`, then `build:command`; npm runs it on `npm pack` |
| `npm run build:lib` | Compile the library's `dist/` |
| `npm run build:command` | Bundle the command into `dist/tools/`, beside the library's compiled modules, which it imports by relative path |
| `npm run fonts` | Regenerate `src/font-data.ts` from Inter, JetBrains Mono and the Noto numeral subsets, reproducibly (needs `fonttools` and `brotli`) |
| `npm run fonts:lettering` | Regenerate `vendor/lettering/`, the Latin Extended, Greek and Cyrillic of the same Inter and JetBrains Mono that [lettering on request](REFERENCE.md#lettering-on-request) cuts from; leaves `src/font-data.ts` alone (needs `fonttools` and `brotli`) |

Test environment: property tests draw from a committed seed ([testing](TESTING.md)); `FC_RUNS=n` sets their cases, `FC_SEED` draws from another seed, and `FC_SEED` with `FC_PATH` replays a fast-check failure. `UPDATE_GOLDEN=1` rewrites `test/golden-traces.json` after a deliberate change. `EXPLAIN_BROWSER=1` enables the browser tests. `test/explain-gates.test.ts` gives each check one seeded defect.

The explainers' model tests that run an outside system, and those compared with a recording, are listed with what each needs in [Testing](TESTING.md#oracles-ci-runs-and-recordings). A test whose tool is missing skips locally and fails in CI, which sets `RAYNER_REQUIRE_ORACLES=1`. `RUSTC` names the `rustc` send-sync runs and `PYTHON` the `python3` isdigit runs, and `SABRE_DOCKER=1` and `WCAG_REPO=<checkout>` rerun two recordings.

`test/manim.test.ts` holds the engine to Manim's answers frozen in `test/manim-oracle.json`, and also asks Manim when `MANIM_DIR` names a checkout of 3b1b/manim at the commit that file names, with `python3` and numpy 1.26.4 (so Python 3.12 or earlier). `UPDATE_ORACLE=1` rewrites `test/manim-oracle.json`.

The Manim answers for `distribute` depend on numpy's version. In cases 1 and 3 several pieces have the same length at the cut, and manim chooses among them with `np.argpartition`, whose order for ties is not fixed: numpy 1.26.4 reproduces the frozen answers, and numpy 2.0.2, 2.3.5 and 2.5.3 give other counts for those two cases. Refresh the oracle only with numpy 1.26.4.

## Reader timing measurements

`npm run bench -- --base <revision>` compares built pages in Chromium at 390 × 844 and CPU ×4. BASE is checked out temporarily and installs its own locked dependencies with `npm ci`. Every measured explainer receives a warmup on both sides. Recorded pairs alternate BASE/HEAD order. The default is seven pairs; fewer than five return exit 2 (inconclusive) unless a layout failure makes the result exit 1.

Pages and response headers with identical SHA-256 hashes skip browser timing. This establishes artifact equivalence, not a measured latency result. Use `--force` for calibration, `--cpu 1` for no throttling, and `--explainers mr-cache` for a smaller run. `--read-ms 1000` sets the dwell before each action; `--read-ms 0` measures the immediate-action scenario. Values above Node's 2,147,483,647 ms timer limit are rejected. Chosen pages need at least three distinct steps and a stage mutation during Next.

The recorder measures navigation to the ready attribute, Next to the first **DOM stage write**, Next to the resting step event, frame gaps including both window tails, and a jump to the last step. DOM writes and step events do not establish completed paint. Blocking sums the part of each task after its first 50ms that overlaps either interaction window, including tasks started before the click. This clipped-window metric differs from navigation TBT. All layout-shift entries after ready count, including recent-input entries, across both rounds. Pending observer records are drained after two rendering opportunities.

Timing rules retain the original relative/absolute thresholds and 70% slower-pair requirement. A flag must repeat in a second round. These thresholds are a manual diagnostic heuristic calibrated on one shared VM, not a confidence bound or an automatic CI guarantee. The changed window definitions need calibration on the machine where measurements will be used. A run can take several minutes; normal CI checks pure arithmetic, CLI validation and a small browser instrumentation control instead of repeating long A/B timings. CI can choose a parent commit or event-before SHA as BASE if a calibrated performance job is added later.

`out/bench/samples.json` records raw rounds, selected rules and scenario, Node/npm/browser versions, package and lockfile hashes, built artifact hashes, commit IDs and working-tree/untracked fingerprints. Exit1 means a reproduced timing flag, any measured HEAD layout shift (a shift that begins after the reader opens a disclosure on the way to the last step and before the jump's own click is left out: it is content the reader asked for), or an error; exit 2 means insufficient timing pairs; exit 0 means artifact equivalence or no reproduced flag in the measured scenarios. A small browser control lives in `test/browser/bench-measure.test.ts`; enable it with `EXPLAIN_BROWSER=1`. Pure properties cover numerical boundaries, invalid data, clipping, frame tails and decision rules without opening browsers.
