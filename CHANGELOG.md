# Changelog

## 0.2.0 (2026-12-22)

This is the first release meant for authors; 0.1.0 and 0.1.1 were previews. It needs Node 24 or later, on Ubuntu or macOS. `rayner review`, and capturing a diagram with natural lettering, also need Chromium. Start with [the tutorial](docs/TUTORIAL.md); [the reference](docs/REFERENCE.md) covers the API and the command line. [Every change](https://github.com/adewale/rayner/blob/main/docs/CHANGES-0.2.0.md) is listed in the repository, with each removed name and what replaces it.

### What is new

- **`explain`.** An explainer is a model, drawings and a story: `explain({ model, draw, narrative(say, options) { … } })`, with one `say(id, details)` for each step. Settings give the reader other cases, and every case is checked.
- **Starters.** `rayner init` writes a small finished explainer. `--blank` writes one to fill in, and `rayner check` lists what is left. `--machine` starts from a model with events and rules, `--diagram` from a Mermaid state diagram.
- **Diagrams in a step.** Declare Mermaid sources in `explain({ diagrams })` and draw one with `drawing.diagram(name, { marks, notes, dim })`. Diagrams are captured in Node; a diagram already captured needs no add-on to check or build.
- **Evidence on the page.** `script.md` says what the model was compared with, as `live`, `recorded`, `read` or `none`, and the page prints it.
- **Checks.** `rayner check` and `rayner review` type-check the scene, run `model.test.ts` first, check every step of every scenario and refuse a shape whose points are not numbers. `review` then opens the built page in Chromium at phone and desktop widths.
- **Pages.** One self-contained HTML file by default. `--shared-runtime` moves the player into a file many pages share, and `--still` writes a page of pictures and words with no player.
- **For tools and agents.** `describeExplainer` and `rayner see` give an explainer, or one step of it, as JSON or text. The package carries an authoring Skill for coding agents.
- **Seven entry points.** `rayner`, `rayner/model`, `rayner/explain`, `rayner/drawing`, `rayner/geo`, `rayner/extras` and `rayner/testing`.

### Three changes in behaviour

- **The player follows the authored steps.** A reader steps, switches settings, answers predictions, replays and zooms. No page offers event buttons: a step's `live` option now opens it only to `check` and to a developer's `rayner see --link` probe.
- **A step's `state` always advances the model.** An illustration that should leave the model alone is an `example`.
- **Notes do not fail a check.** Long captions, holds and wording matches are reported as `script.notes`, where the report had `script.problems`.

### Moving from 0.1

| 0.1 | 0.2.0 |
| --- | --- |
| A scene that returns steps, a generator script, `s.step` | `explain({ narrative(say, options) })` and `say(id, details)` |
| `settingsOf`, `answerOf` in a scene | `narrative(say, options)`, `model(options)` and `this.answer` |
| A step's local `state` | `example` |
| `tweenState` | A step's `change` with `runTime`, or `stateAt` |
| `stage`, `Stage`, `View`, `Action`, `traceScene`, `loadFonts`, `describeExplainer`, `withSettings` | Import from `rayner/testing` |
| `rayner/lettering` | The `LetteringRequest` type, from `rayner` |
| `ArcBetweenPoints`, `rushInto`, `rushFrom`, `thereAndBack` | Import from `rayner/extras` |
| `TransformMatching`, `TransformMatchingText`, `TransformMatchingShapes`, `TransformFromCopy`, `Restore` | Options of `Transform`, such as `{ match: 'text' }` |
| `Indicate`, `Flash` | `Circumscribe({ keep: true })` or an [emphasis shape](docs/EMPHASIS.md) |
| `Write`, `Square`, `Underline`, `ItalicText` | `new Create(m, { lagRatio: 0.3 })`, `Rectangle`, `Line`, `new Text(text, { italic: true })` |
| `new LaggedStart(moves)` | `new AnimationGroup(moves, { lagRatio: 0.2 })` |
| `addAll(parts, list)` | `parts.add(list)` |
| `UP`, `DOWN` and the other direction constants; `BLUE` and the other Manim colours | The vector, `[0, -1]` for `DOWN`; a colour of the look, or a hex value |
| `renderAt`, `SeekSink`, `indexScene` | `renderFrame` |
| The drawing kit's `words` | `label` |
| `Diagram.mark`, `dim` and `note`; `Card.set`; `CodeBlock.focus` | Draw from state: `drawing.diagram(name, { marks, notes, dim })` and a panel's `lit` |
| `m.key = key` | `keyed(m, key)` |
| Option types ending in `Opts` | The same names ending in `Options` |

### Known limits

- `rayner review` checks the served narrative. Separate model tests cover other event sequences.
- Exploration stops at a machine's limit, 256 states by default, so ring-buffer's states are a sample.
- The checks establish deterministic, readable pictures. They cannot establish that a caption is true, so test each model against its source.
- Windows is not supported.

## 0.1.1 (2026-10-29)

A preview release, superseded by 0.2.0. It was tagged in git and never published to npm.

- Put step captions next to their pictures. Hide Next view and its instructions when a step has only one view.
- Refresh phone tour controls after a viewport resize while preserving the reader’s current zoom and step.
- Keep the cache hit/miss result and the token-bucket rate comparison together at phone widths, with readable labels and model-derived outcomes.
- Compress embedded diagram snapshots losslessly, enforce raw/gzip page budgets and record startup under 4× CPU slowdown.
- Add a public EB Garamond example with real bold and italic, captured from the requested source fonts.
- Add WebKit served-paint review and native macOS Safari reader checks. Keep installed-package checks on both Mac architectures while concentrating pure property tests in the full and minimum-Node lanes.
- Preserve tested release archives and manifests on GitHub Releases. Refuse an existing npm version or an undated changelog entry, and verify the registry’s integrity before exposing a release.
- Pin GitHub Actions and the existing vendored glyph bundle. Correct the 0.1.0 release status without changing its tag or published archive.

## 0.1.0 (2026-10-29)

A preview release, superseded by 0.2.0.

First release of the `rayner` package, a fork of Ivar Vong's Lantern.

- Author technical explainers as TypeScript scenes with reader settings, named steps and captions.
- Build portable HTML pages with transcripts, picture descriptions, linkable steps, embedding support and response-header recipes. The browser runtime has no dependencies.
- Capture Agentic Mermaid diagrams at build time and animate their parts by id. Check every declared case, including imported-label collisions and visible route crossings, before publishing.
- Use native shapes, camera movement, charts, code diffs and matching transforms alongside diagrams. Text starts centred on its advance box; scene admission avoids duplicate subtree painting.
- Request additional scripts, replacement faces, real bold and italic, and typeset maths through committed lettering snapshots. See [supported requests](docs/LETTERING.md).
- Review every catalog step at phone and desktop widths, including actual painted subjects and close-up tours. The WCAG Focus Visible step opens on the criterion its caption explains.
- Use the `rayner` CLI to initialise, preview, capture, check, build and inspect scenes. PNG contact sheets are included.
- Run `rayner review` on an outside author's scene, with optional independent caption claims. Watched previews recapture requested lettering after edits.
- Export a generated catalog and deployment manifest with complete build inputs; stage and validate the collection before replacing its files and response-header rules.

- Compare reader timings with `npm run bench`: interleaved BASE/HEAD browser runs, retained traces and explicit inconclusive results for small samples. See the [measurement limits](https://github.com/adewale/rayner/blob/main/docs/TESTING.md#reader-timing-measurements).

Requires Node 24 or later. Authoring targets Ubuntu and macOS; Windows is not yet supported. Diagram capture needs Chromium. Additional lettering capture needs Python and the documented source fonts; committed snapshots replay without them.

The [tutorial](docs/TUTORIAL.md) covers the first scene. [Publishing](docs/PUBLISHING.md) covers hosting and embedding. [Upstream](https://github.com/adewale/rayner/blob/main/docs/UPSTREAM.md) records engine fixes and attribution.
