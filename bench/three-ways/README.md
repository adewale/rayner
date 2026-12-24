# Three ways to explain a mechanism

Each of the 50 case modules exports a Lantern scene factory, a standalone HTML experiment and five short review notes. The first two versions isolate a comparison that the longer Rayner explanation also covers. The cases vary in breadth and controls. These are qualitative comparisons of specific designs, with no timing or reader-performance claims.

## What to look for

- [Hanoi](hanoi.mjs) shows how a legal lift can still lead to a blocked landing. Lantern can hold the disk above the destination. In the HTML version, try to land it yourself. In Rayner, follow why both small disks have to wait together.
- [Manhattanhenge](henge.mjs) keeps the sky fixed. The HTML slider makes the two crossings converge. The Rayner lesson connects that smooth curve to observations sampled once a day.
- [Latest search](latest-search.mjs) shows why testing the final page alone can miss a bad write. The Rayner checks compare intermediate results with real Promise completions.
- [Sessions](poppy-sessions.mjs) separates two reasons to reject a request. Change its age while the shop’s memory stays fixed. Then change the policy. A fixed caption about expiry failed this exercise when the model’s window changed.

All 50 Rayner narratives use synchronous TypeScript. Each observation selects its own artwork. The renderer has no separate list of step names to visit. A pause needs only one edit to the narrative. Whether the picture tells the truth still needs separate evidence.

The comparison engine is [Lantern at Rayner’s fork point](https://github.com/ivarvong/lantern/tree/2c7bad533be25fbd56d26a9a2b6c5651743f011e). Its scenes run in the study viewer. The HTML experiments use native browser controls. A pair can share a calculation, so agreement among the three presentations is insufficient as a model test. See the [rubric](../../docs/EXPLAINER-RUBRIC.md) for how to review the evidence.

## Build the gallery

Use Node 24 and the repository dependencies. From the repository root, extract the archived Lantern engine and its matching font assets once. A full clone of Rayner includes Lantern's commit `2c7bad5`. A shallow clone does not, so fetch it from Lantern first with `git fetch https://github.com/ivarvong/lantern 2c7bad533be25fbd56d26a9a2b6c5651743f011e`.

```sh
mkdir -p out/lantern-study
git archive 2c7bad5 src vendor package.json LICENSE | tar -x -C out/lantern-study
node bench/three-ways/build.ts
node bench/three-ways/run.mjs
```

The default destination is `out/three/gallery`. Pass another directory as the first argument to both scripts to use a different destination. The build writes 50 Rayner pages and their scenario inventory. The generator writes `index.html`. It bundles the historical engine and captures each experiment’s HTML directly from the module. The experiments do not load a CDN or require a server.

The `pythagoras.html` reader comes from `scenes/tutorial/pythagoras`. Absent pages get an explicit placeholder. Keep the directory together when copying the gallery.

Open the index, select a question or use a fragment such as `#float-sum`, and switch between the comparison and single views. Lantern opens on the first step’s resting frame. Replay animates that step, and Back and Next step seek to other resting frames. Each plain experiment has its own controls. Use Open full page for the full Rayner reader.

## Check the experiments

```sh
node bench/three-ways/check.mjs
```

The check uses Playwright with Chromium. Set `CHROMIUM_EXECUTABLE_PATH` to a browser executable if needed. It checks the study inventory against the module filenames (`npm test` checks the same inventory and these counts without a browser), runs the actual Lantern scenes at six frames per second, visits each corresponding caption and SVG in the browser, starts replay, and looks for a change in each plain document or canvas after interacting with its controls. It also loads the bundled Rayner pages in a 390 px viewport, advances one teaching step and checks the settled IDs, caption and SVG. This is a smoke test. It does not establish the facts of a lesson, judge legibility, or replace Rayner’s separate reader and model tests.

When editing a scene, supply explicit options after an animation builder, for example `await this.play(dot.animate.moveTo([1, 0]), {runTime: 1})`. Lantern at this revision treats a trailing plain object as options. Without the timing argument it can discard the final builder.
