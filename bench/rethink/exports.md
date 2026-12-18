# How many names do the lessons need?

**93 runtime imports keep all 54 current lessons loading unchanged.** That includes two specialist artwork helpers. The first lesson needs far less. Only `explain` occurs in all 54. Eight occur in at least half of them — `explain`, `setting`, `Group`, `Rectangle`, `Text`, `keyed`, `Line` and `label`. Of the 93, 20 occur in a single lesson. Frequency alone cannot tell us if the explanation depends on the feature.

The starting surface had 117 runtime exports. Its catalog used 93, rising to 94 with tutorials and 100 with recipes. Removing `LaggedStart`, `addAll` and `tones` saved three runtime names and also eliminated the duplicate type `Tones`. Publishing `studio` and `measure` so that specialist examples can travel outside the repository added two. **The package now has 116 runtime exports.** The table concerns the revised code.

| Add these sources in order | Names within this group | Additional names | Running union |
| --- | ---: | ---: | ---: |
| 44 catalog topics | 84 | 84 | 84 |
| 5 catalog lessons on the tools | 36 | 9 | 93 |
| 5 tutorials | 19 | 0 | 93 |
| Recipes including the renderer | 32 | 6 | 99 |
| Player | 1 | 1 | 100 |
| Command | 10 | 1 | 101 |
| Mermaid integration | 2 | 1 | 102 |
| Engine imports through public modules | 28 | 1 | 103 |
| Evidence for the active lessons and recipes | 51 | 11 | 114 |
| Shared and repository tests | 114 | 2 | 116 |
| Package consumer type checks | 95 | 0 | 116 |

The 93 comprise 40 of 43 root exports, all 3 model helpers, both narrative functions, all 33 drawing exports, all 9 geography helpers, 4 of 6 extras and 2 of 20 testing exports. The last two are `studio` for specialist artwork and `measure` for asynchronous diagram sizing. All nine geography names serve just Manhattanhenge and the great-circle lesson. The tutorials need no extra names beyond the catalog.

The recipes add `Circumscribe`, `DecimalNumber`, `GrowFromEdge`, `PulseAlongPath`, `stage` and `traceScene`. The next four additions are `withSettings`, `describeExplainer`, `loadFonts` and `Mobject`. The last is a type in the examples and a runtime class elsewhere. The final two additions in this order are `TraceSink` and `settingsOf`. Moving test imports to internals could reduce the public count, but authors would lose the corresponding test APIs.

## Test the smaller surface

Run `node bench/rethink/surface.mjs`. This second count bundles each author’s code with esbuild while leaving Rayner imports external. After tree shaking, it links the resulting 54 modules against stubs exposing just the 93 names used. Dropping `refuse` breaks that link, as it should. This measures static dependencies. Stubs cannot establish that the pictures or model work.

The median lesson uses 13 names. The range runs from two for the sorting starter to 30 for Poppy Sign-in. The eight frequent names do not even include `refuse`, used by the door. Those eight names describe common operations. They do not cover every lesson. The specialists account for real costs. For example, Lantern alone introduces five runtime bindings because it draws and inspects frames.

The [alternative cache story](next-request/scene.ts) uses **one** Rayner binding. Keep the slots fixed and change the last request. The [observation](next-request/model.ts) reads the same cache implementation as the tutorial. The author writes no layout, animation or synchronization. It explains the first divergent outcome. The full tutorial also compares longer workloads, highlights rows, lets the reader switch the workload and tests predictions. Counting the shorter story as a replacement would hide those losses.

## The cuts and their limits

Where a collection builds up in a loop, `parts.add(list)` accepts the already named parts alongside `parts.add(shape, name)`. A fixed drawing can instead return named parts directly.

The discarded `LaggedStart` class only supplied a default `lagRatio` of 0.2 to `AnimationGroup`. Its one lesson, pen and pencil, already specified 0.55. That lesson keeps 0.55 and callers that relied on the default now specify 0.2. The `tones` helper copied the drawing context’s nine colours and renamed three of them. The connector and sorting lesson can read the same colours directly from `look`.

The three single-lesson easings in `rayner/extras` still have direct Manim comparisons. Repeating their formulas in tests would disconnect those checks from the code that ships.

Run `node bench/rethink/exports.mjs` at the repository root with Node 24 to print the current counts and every name by group. The script enumerates the runtime modules declared in package.json. It reads TypeScript syntax, skips type imports and intentional negative imports, follows relative imports and re-exports from each active scene through shared scene code, and counts each lesson once per name. Other columns count files with direct public bindings. It includes named imports, namespace properties and literal dynamic imports. It excludes retired entry points, generated source strings, fixtures, private imports and documentation. Counts measure bindings required to link these files, including unused branches in shared modules. They cannot establish a minimum for rewritten lessons or tell us what outside users need.

## Costs beyond the export count

The documentation census (`node tools/repo/public-names.ts --docs`) reports 116 runtime export positions, 139 type positions and 277 members across seven paths. The earlier counts were 117, 139 and 277. The named `Tones` alias disappeared and `EngineFixture` became available for the specialist fixture. Removing an exported name did not remove all its behavior. In particular `parts.add` now handles a list as well as a single part.

A draw function can return plain facts, named cases with matching fields, positioned parts or a complete picture. That is a real extension of its TypeScript contract. Compared with one manually keyed picture, a fact record removes layout, key assignment and the separate description. A part record removes group assembly and explicit assignment of each key, while the author still decides identity, meaning and position. Rayner checks for mixed facts and parts, nonfinite measurements, repeated objects and overlapping automatic tables. The automatic table gives up free positioning and custom typography. For two concurrent charts with different scales, keep the custom representations.

Twenty stories use `studio`, three use `measure` and two use both. Those hooks are production dependencies even though their package path is `rayner/testing`. Removing the repository-only bridge fixed portability. String Length now uses ordinary drawings, leaving 21 distinct stories with specialist hooks. Font Metrics no longer writes the canvas state by hand. It still needs the measured diagram.
