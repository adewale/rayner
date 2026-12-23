# Testing reference

What `rayner/testing` gives a test or a tool: traces and descriptions of an explainer, the assertions a scene's own tests use, and the stage harness for inspecting rendering outside an explanation. [The reference](REFERENCE.md) covers what a scene is written with, and [the testing guide](https://github.com/adewale/rayner/blob/main/docs/TESTING.md) records how the repository tests itself.

## Testing and tooling API

The package has an entry point per audience. A scene is written with `rayner` (the engine, which also draws a scene's frames outside the built page, for a host page or a tool), `rayner/model` (pure rules), `rayner/explain` (narratives and settings), and `rayner/drawing` (representations, diagrams and motion). Two entry points are opt in: `rayner/geo` (`seenFrom` and the globe) and `rayner/extras` (animations, a shape and easings built on `rayner` alone, the worked example of [extending Rayner](EXTENDING.md)). `rayner/testing` is for an author's tests, scripts and tools, and the `rayner` command is built on it; no scene may import it (`test/scene-imports.test.ts`). It is public, and kept stable like the drawing API.

| Export | From | What it is for | Guide |
| --- | --- | --- | --- |
| `renderFrame` | `rayner` | The scene at one frame or step, without drawing the frames before it; `renderFrame(Scene, step.frame1, sink)` draws a step's resting picture | [Scene outputs](https://github.com/adewale/rayner/blob/main/docs/SCENE-OUTPUTS.md#time-and-step-semantics) |
| `toSvgString`, `StringSink` | `rayner` | One SVG frame, with its `SvgOptions`; every frame | [Scene outputs](https://github.com/adewale/rayner/blob/main/docs/SCENE-OUTPUTS.md#public-output-apis) |
| `traceScene`, `TraceSink` | `rayner/testing` | Every step's timing, state before and after, authored `shown`, computed `derived` and evidence, in one run, typed from the scene class (`TraceOf`, `Jsonified`) | [Scene outputs](https://github.com/adewale/rayner/blob/main/docs/SCENE-OUTPUTS.md), [fundamentals](ENGINE-FUNDAMENTALS.md#steps-state-and-evidence), [typed traces](#typed-traces) |
| `loadFonts` | `rayner/testing` | Load the embedded fonts before drawing text outside a scene's run | [Scene](REFERENCE.md#scene) |
| `exploreModel` | `rayner/testing` | Each reachable state with a shortest event path, or an error if truncated | [Model tests](MACHINES.md#test-the-model-before-drawing) |
| `describeExplainer` | `rayner/testing` | The explainer as one JSON object: scenarios, steps, state, pictures in words and as text | [Describe](#describe) |
| `withSettings` | `rayner/testing` | A scene class bound to one scenario | [Settings](REFERENCE.md#settings) |
| `withIntent` | `rayner/testing` | A scene class with its script's intent adopted afresh, as the command adopts it, for a test that runs it directly | [Scene](REFERENCE.md#scene) |
| `loadProject`, `loadSnapshots` | `rayner/testing` | An explainer loaded from its folder, as the command runs it: its script's intent, its pinned snapshots and lettering, and every scenario's typed trace; or its pinned snapshots alone | [An explainer's test](#an-explainers-test) |
| `pictureWordsAt` | `rayner/testing` | A step's picture in words, as the stage's description and the player's list say it | [An explainer's test](#an-explainers-test) |
| `diagramFindings` | `rayner/testing` | A pinned snapshot's verifier warnings, each with the part it names, as `d.findings()` gives them | [Diagrams](REFERENCE.md#diagrams) |
| `assertStepState`, `assertSteps`, `StepPath` | `rayner/testing` | Fail unless a step ended with the model's values; unless the named steps come in this order | [An explainer's test](#an-explainers-test) |
| `assertViewFollowsState` | `rayner/testing` | Fail unless a view shows the traced state at the end of every step | [Views](VIEWS.md#the-fidelity-check-the-picture-side) |
| `diagramOf` | `rayner/testing` | The diagram a pinned snapshot draws, built on a scene of its own, to read its words or parts | [An explainer's test](#an-explainers-test) |
| `sampleAnimation` | `rayner/testing` | One frame of an animation outside a play, at an eased progress, for a test of a custom animation: it begins first if it has not | [Extending](EXTENDING.md#make-several-objects-follow-one-parameter) |

`shaperFor` stays in `rayner`, and `refuse` and `isRefusal` (a model's refusal of an event, [machines](MACHINES.md#refused-events-bounds-and-authored-transitions)) in `rayner/model`, since models and scenes call them. Every frame of a full run is checked against the scene's invariants by `rayner check`; a test of your own runs them with a sink of its own, as [the invariants recipe](EXTENDING.md#hold-an-invariant-on-every-frame) does.

### An explainer's test

An explainer's `scene.test.ts` loads it from its folder and reads each scenario's trace:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadProject, pictureWordsAt } from 'rayner/testing';
import Explainer from './scene.ts';

test('every scenario says what the model computed', async () => {
  const project = await loadProject(Explainer, import.meta.dirname);
  for (const { values, trace } of project.scenarios) assert.ok(trace.steps.length > 0, JSON.stringify(values));
  const { trace } = project.scenario();
  assert.match(pictureWordsAt(trace, trace.steps[0]!.step).full, /\S/);
});
```

`loadProject(Scene, where)` takes a scene class and its file, or the folder holding `scene.ts`. Each load creates a subclass with its own copy of the declared metadata and settings, adopts the current `script.md` into that subclass and uses the folder name for an undeclared `meta.id`. An earlier project keeps its own title, answers and settings when another folder loads the same class or the script changes. Rerun or describe the returned `project.Scene` or `scenario.Scene`; the imported class is left unchanged. Use `withIntent(Scene, script)` to adopt a script directly on the class you pass. Bound scenes follow JavaScript’s normal inheritance rules, so a static method reads a static private field through the declaring class (for example, `Lamp.#palette`).

The loader reads `scene.snapshots/` and traces every combination of setting options in declaration order. It returns a `LoadedProject`, `{ Scene, snapshots, scenarios, scenario(values?) }`: each scenario is a `LoadedScenario`, `{ values, Scene, trace }`, its `Scene` bound to its values and the snapshots, and `scenario(values)` is the scenario those values choose with every other setting at its default, as a page link chooses one. A scene with `meta.lettering` draws from the `scene.lettering.json` beside it, as its page does: outline lettering (faces, styles, maths, or a script the subset faces lack) is bound to the class from the snapshot, and subset lettering puts its cut faces in place for the scenarios' runs and takes them away after. Every `loadProject` takes its turn with other lettered runs, so overlapping loads each trace with their own faces, and a scene with no lettering with the embedded faces alone. It captures nothing: a diagram with no pinned snapshot fails, and so does lettering with no `scene.lettering.json`, or one pinned for another request, so run `rayner snapshots` first. It runs none of the checks, which are `rayner check`'s. `loadSnapshots(where)` reads the pinned snapshots alone, for a test that builds or inspects one diagram. Both read files, so they run under Node.

For assertions about the picture itself, inspect it during the same run. The loader awaits `atRest` at each step with the scene's lettering in place. Read the live scene and step only during the callback. Save plain observations for later, and finish this load before starting another lettered run.

```ts
const seen: string[] = [];
await loadProject(Explainer, import.meta.dirname, {
  atRest(scene, step, values) {
    if (step.name !== 'answer') return;
    assert.ok(scene.find('result'));
    seen.push(values.mode!);
  },
});
assert.deepEqual(seen, ['fast', 'slow']);
```

#### Typed traces

A variable typed `SceneClass` can hold an explainer with any model and shown types. On an instance constructed through that variable, use `stateJson()` and `shownJson()` to read the JSON, narrowing a value before using it. Tracing an erased constructor returns a plain `Trace`.

A trace is typed from the scene class: `traceScene(Explainer)` returns a `TraceOf<typeof Explainer>`, and `loadProject(Explainer, where)` a project whose every trace is one. For initialized model and presentation fields of types `S` and `Sh`, that is a `Trace<Jsonified<S>, Jsonified<Sh>>`, so `trace.steps[i].after` reads as the model type and `shown` as exactly the authored shown type. Computed observations have their own optional `derived: SceneState` field; the stage's structured description is `derived.picture`. `Jsonified<T>` is `T` as the trace's JSON copy holds it: strings, numbers, booleans and null stay, arrays and objects map their items and fields, an object field that may be undefined stays optional, and functions, symbols and bigints are `never`. A JSON-safe model type maps to itself, so a trace's state goes wherever the model's type does. A constructor erased to `SceneClass` or `any` gives a plain `Trace` with JSON records. An uncustomized field on a concrete scene has no named keys. `withSettings` returns the class typed as the one it binds, so `traceScene(withSettings(Explainer, values))` is typed as well.

```ts
import { having } from 'rayner/model';
import { loadProject } from 'rayner/testing';
import type { TraceOf } from 'rayner/testing';
import Explainer from './scene.ts';

/** A check handed a trace declares its type from the scene. */
export function check(trace: TraceOf<typeof Explainer>) {
  const { log } = having(trace.steps.at(-1)!.after, 'log');   // the race's shape of a union model
  return log;
}
const { trace } = (await loadProject(Explainer, import.meta.dirname)).scenario();
check(trace);
```

A trace types every step's `before` and `after` as the scene's persistent model. A staged step additionally records its local input in optional `state: SceneState`; its fields are `unknown` until narrowed or checked. The local shapes need no union in the scene model. `assertStepState(trace, id, expected)` checks `state ?? after`, so existing step assertions continue to read what the step teaches. Readers of either kind select `record.state ?? record.after` for the displayed input. `rayner describe` and `assertStepState` make that choice; model watch rows use persistent model boundaries; other watch rows select their named source at rest. A union in the persistent model can still be narrowed with `having(state, ...keys)`.

`assertStepState(trace, step, expected)` fails unless the named step ended with each field of `expected` in its state, compared as JSON: the scene against the program it explains. Fields `expected` leaves out are not compared. A step the trace does not have throws a `RangeError`; a field that differs throws an `Error` naming the step, the field, its value and the expected one. `assertSteps(trace, names, path?)` fails unless each of `names` is a step of the trace, in that order, other steps allowed between them; a `StepPath` (a `StepKind`, or `'story'` for every step but the details) counts only the steps on it. Name the few steps a test reads rather than the whole list, so the test survives an edit to the rest of the story.

`diagramOf(snapshot, { lang?, build? })` builds the diagram a pinned snapshot draws (from `loadSnapshots`), on a scene of its own that draws nothing, and resolves to the `Diagram`: read its words with `d.describe()`, its parts with `d.get(id)`, or reveal parts. `lang` is the scene's `meta.lang`, and `build: 'frame'` brings in its scaffolding only, as `s.show(…, { build: 'frame' })` does.

```ts
import { loadSnapshots, diagramOf } from 'rayner/testing';

const store = await loadSnapshots(import.meta.dirname);
const pie = Object.values(store).find((s) => s.family === 'pie')!;
const seen = (await diagramOf(pie)).describe();   // seen.what, seen.parts, seen.blank
```

These helpers throw plain errors, so they work under any test runner.

`pictureWordsAt(trace, step)` gives the picture at the end of the named step in words, as a `PictureWords`, `{ summary, full }`: `summary` is the stage's accessible description (what is shown, what is emphasised, what is new), `full` is everything shown as the player lists it, each thing's emphasised parts first. Each is plain text. A step name the trace does not have throws.

## Describe

`describeExplainer(Scene, { snapshots?, drawings? })`, from `rayner/testing`, returns the explainer as one JSON-safe object for agents and tools: `schema` (1), `id`, `title`, `lang`, `sources`, `settings`, `answer`, `questions`, `checkedAgainst` and `grounding` (with its `label` and `sentence`) when the scene or its script declares them, and `scenarios`. Each scenario has its setting `values`, its `name` ("Label: option"), its `duration`, its `paper` (the stage's paper colour when the scenario ends, absent for a scene without a stage), its `invariants` (the names of the invariants the scene registered with `addInvariant`, which `rayner check` checks on every frame; absent when none), its `machines` and its `steps`. Its `teaching` lists step IDs in the player's reading order: detail steps are skipped unless all steps are details.

Each machine has `events`, `start`, `states` (the bounded walk's state count from `start`), `observations` (the distinct [`observe`](MACHINES.md) values among those states), `complete` (that walk exhausted the graph), `sampled: true` only when it found an unvisited successor beyond the limit, and `step` for a single offered or inferred step. If an author calls `machine.offer()` in several steps, `offers` lists each step and its own reader origin. The optional `live` at each location describes that origin: `from` (`rest` or `start`), `state`, `states`, `observations`, `complete` and, when truncated, `sampled: true`. Counts from different origins may overlap. A machine without live controls omits `live`. An explicit offer supplies the controls at its step. Among machines using last-played inference, the later one made wins a tie. These are exploration counts, not an external model oracle or a browser coverage claim.

Each step has its `step` name, `kind` (`short`, `main` or `detail`), words and timing, `state` (its local specimen when present, otherwise the resting model), optional authored `shown`, optional computed `derived`, and a human `picture` summary. `changed` compares displayed inputs: the preceding specimen when present, otherwise the model at step begin, with this step's displayed input. It is a reader projection, not persistent-model evidence. Raw trace `before`/`after` keep that model. `watched` contains at most four selected formatted rows: `{ kind: 'change', label, before?, after? }` for true model changes or `{ kind: 'value', label, value }` for current local/shown/derived values. A valid prediction has `prompt`, `options`, resolved `answer` and `reveal`; `reveals` identifies earlier predictions answered here. Invalid declarations appear in `predictionProblems`.

The resting `picture` is in words; `events` records machine events replayed in the step. `drawing` is the resting picture as text without its heading, the same drawing as `rayner check`'s `restingFrames`. `drawings: false` omits drawings; `drawings: 'name'` draws only that step, which is how `rayner see` draws the one step it prints. `see` also prints the step's path, predictions and each machine origin's completeness.

The object is typed `ExplainerDescription`, each scenario a `ScenarioDescription` and each step a `StepDescription`, all from `rayner/testing`. It runs the scene once per scenario, in Node or a browser, with no Chromium. A scene with diagrams needs its pinned snapshots (`snapshots`, as `rayner` reads them from `scene.snapshots/`) or it throws. `rayner describe <scene>` prints the same object; `--out file.json` writes it. Diagram labels are outlines, so the text drawing shows them as strokes; their words are in `picture`.

In a script, load the snapshots from `scene.snapshots/` (`index.json` names each diagram's file) and walk the scenarios and steps. This prints each step's caption and the state keys it changed:

```ts
import { readFile } from 'node:fs/promises';
import { describeExplainer } from 'rayner/testing';
import type { SnapshotStore } from 'rayner/testing';
import Scene from './my-explainer/scene.ts';

const folder = new URL('./my-explainer/scene.snapshots/', import.meta.url);
// A scene that draws no diagrams keeps no scene.snapshots/.
const index = JSON.parse(await readFile(new URL('index.json', folder), 'utf8').catch(() => '{"diagrams":{}}'));
const snapshots: SnapshotStore = {};
for (const [key, file] of Object.entries<string>(index.diagrams))
  snapshots[key] = JSON.parse(await readFile(new URL(file, folder), 'utf8'));

const d = await describeExplainer(Scene, { snapshots });
for (const c of d.scenarios)
  for (const s of c.steps)
    console.log(`${c.name || d.title} · ${s.step}: ${s.caption}\n  changed: ${Object.keys(s.changed).join(', ') || 'nothing'}`);
```

`npm run pack:smoke` runs this block against the packed package. `rayner see <scene> [step]` prints one step of the same description for a person at a terminal. `npm run site:export` publishes the description beside each page as `<id>.json`, and lists every explainer in `llms.txt` at the site root.

## Stage

The remaining stage operations are an **engine testing reference**. Use the `Stage` harness from `rayner/testing` to inspect rendering outside an explanation. The harness exposes the script’s answer as `s.answer`. For tests that exercise a group of steps, `s.steps(list, options)` prepares a group and `s.observe(read)` shares a measurement across drawings. A test can inspect a `View` through `view.current` for the tree or `view.texts` for its text. The type `Having` describes a state narrowed to objects with particular keys.
In an explanation, a picture gets a `DrawContext` directly,
without any playback controls.

```ts
import { stage } from 'rayner/testing';
const s = stage(this, { style: 'nord' });
```

`stage(scene, options)` adds the backdrop (the rectangle the stage is drawn on, in its look's `paper`) and a heading that follows each step's `title`: a circled step number, the title, and the step's `line` under it. The heading draws over everything, and while the camera is away from home it stays put on screen at its size, over a paper band that zoomed content passes under. A scene has one stage: call `stage(this)` once and keep what it returns, since a second call throws.

| Option | Effect |
| --- | --- |
| `style` | An Agentic Mermaid style: the stage's palette, and the style of every diagram that names none |
| `direction` | `'ltr'` (default) or `'rtl'`: card field order and the physical halves named by `start`/`end` |
| `palette` | A `Palette` for the stage, its four colours, for a scene with no diagrams whose colours are none of the styles' |
| `heading` | `'step'` (default), a fixed string, or `false` for no heading |
| `headingSize` | The heading's font size, 0.36 by default; at 0.5 it reads at about 12 px on a 390 px page without a close-up |
| `numbered` | A circled step number before the title; on by default when the heading follows the steps |

`stage()` checks the option values above before it touches the scene: a palette colour that is not a hex colour (`#rgb` or `#rrggbb`), a heading size that is not a finite number above 0, and a style that is not one of the styles are refused, and the scene is then left without a stage, free to have one.

With neither `style` nor `palette`, the stage adopts the first diagram's palette. Later diagrams keep their own colours and leave the backdrop, heading and engine defaults as the first one set them.

| Member | What it does |
| --- | --- |
| `s.show(spec, { box, build, runTime })` | Draw a diagram (`spec` is a `DiagramSpec`, `{ source, style?, lettering? }`) and build it in; gives a `Diagram`, once it begins ([actions](#actions)) |
| `s.prepareDiagrams(specs, { box? })` | Resolve a finite set of diagram specs and return a synchronous `draw(spec, picture?)` for state-driven source selection in a view. Each draw returns a fresh complete picture. An undeclared source fails. Stage style defaults apply. |
| `await s.declareDiagrams({ name: source })` | What `explain({ diagrams })` calls: measure each [declared diagram](REFERENCE.md#a-diagram-in-a-step) once, in its `box`, so `s.drawing.diagram(name, picture)` draws it whole in any picture |
| `s.diagramView(d, (state, shown) => ({ marks, notes, dim, prefix }))` | Show diagram `d` by a view that draws its marks, notes and dimming from state, usually from `shown` ([below](REFERENCE.md#diagrams)), both typed from the scene, and returns a `DiagramPicture`; `s.diagramView` returns the `View`, which takes the live diagram's place. Update the marks with `await s.action({ shown })`. Called again while that view shows `d`, or after `s.liveDiagram(d)`, it gives the same view, redrawn with the new draw; after `d.hide()` or `s.clear()`, a new one |
| `await s.liveDiagram(d, () => d.reveal(ids))` | Run an edit on the same diagram. Clear obsolete marks before changing its source. The stage redraws its view even after a refused edit, unless hidden, cleared or replaced. If both the edit and redraw fail, an `AggregateError` reports both and the diagram remains live. |
| `s.liveDiagram(d)` | Use the one-argument form to leave the diagram live or replace its draw. A walk can run over the existing view. |
| `await s.card((state, shown) => ({ rows, title, lit }))` | For values drawn from state, return the rows and any card options together. Rayner enters and keeps the view, and keys its parts. Use `s.action({ change, shown })` to update the model and highlight together. The card and code callbacks reserve the `stage:panel:` prefix for generated keys. |
| `s.card(rows, { at, align, width, title, columns, size, direction, lit, key, panel })` | Labelled values: the drawing kit's `card(s.drawing, rows, options)`, faded in and kept; gives the `Card`. `columns` puts values side by side under headings; `direction` overrides the stage's field order; `lit: { row, as }` puts a bar on a row ([below](REFERENCE.md#card-and-codeblock)) |
| `await s.code((state, shown) => ({ lines, title, lit }))` | Return the lines and any panel options together. As for `s.card`, the stage redraws the panel on model and presentation changes. |
| `s.code(lines, { at, align, size, title, diff, added, lit, width, fitHeight, key })` | Code on a panel: the kit's `code(s.drawing, lines, options)`, faded in and kept; gives the `CodeBlock`. With `diff`, lines starting `+ ` or `- ` are marked added or removed; `lit: { lines, as }` puts a bar on lines |
| `s.direction` | `'ltr'` or `'rtl'` (a `LayoutDirection`), from the `direction` option: where `start` and `end` fall, and the field order of the stage's cards |
| `s.note(text, { at, size })` | One line of secondary text, default at `[0, -3.9]` |
| `s.present(step)` | Low-level stage driver for a hand-written `Scene`. An `explain` narrative supplies the steps directly. |
| `s.action({ add, describe, ...fadeOptions })` | Within the current step, add one object, a drawing function or an array. Each function reads `(state, context, shown)` when the reveal plays and follows later changes. |
| `s.action({ state, shown, runTime, match, staged })` | [Update the attached model pictures together](VIEWS.md#one-change-several-pictures). Supply `state` for a snapshot, `change` for existing fields, or `shown` for presentation. Either model input can accompany `shown`. Omitted inputs stay as they were at playback. Default motion matches by key and replaces changed words whole. Allow 0.6 seconds for model changes. Presentation alone gets 0.4 seconds for geometry, or one second when the picture includes words. An explicit `match` or `staged` keeps the one-second default. |
| `s.keep(...mobs, { describe })` | Register objects for description and for `s.clear`, without adding or animating them (add them with `this.add` or a play); returns the first |
| `s.clearOverlays()` | Fade out cards, code, the stage's notes and kept objects; a diagram, and a view that shows one, stay |
| `s.clear({ runTime })` | Fade out everything except the backdrop and heading, and bring the camera home, in one play |
| `s.focus(target \| 'all', { margin, runTime, exact })` | Move the camera so a mobject, mobjects or a box fill the stage below the heading, with `margin`; `'all'` goes home. Never zooms out past the stage or shows beyond its edges. `exact: true` takes a 16:9 box as the view as it is. To move other things in the same play, play them together: `this.play(s.focus(box), new FadeOut(m, { runTime: 0.9 }))` |
| `s.carry(m, to, { runTime })` | Glide a kept object to a point, or into a box or region it is shrunk to fit (never enlarged): carry an idea on instead of clearing it |
| `s.sketch(m, { tool, color, runTime, describe })` | Draw `m` stroke by stroke at an even speed with a `'pen'` or `'pencil'` (a `ToolKind`) riding the tip (`false` for none), and keep it. Between strokes the tool travels at drawing speed, so it never jumps. `m` must not be on stage yet |
| `s.opening(...subjects, { keep, zoom }?)` | Name the keys or mobjects a phone's opening close-up should hold together this step ([below](REFERENCE.md#the-phones-opening-emphasis-and-review-subjects)); with `{ keep: true }` last, for this step and every later one until another kept opening replaces them (none clears them), though a step's own `s.opening` still wins for that step |
| `s.look` | The colours to draw with, each reading on this paper ([colours](REFERENCE.md#colours)) |
| `s.heading` | The heading text |
| `s.drawing` | A frozen snapshot of the stage’s current palette, colour roles, lettering, layout direction and language. Pass it to the drawing kit or bind it to a view |
| `s.scene` | The scene that owns this stage |

Annotations say a value where it is. Prefer a dimension, pin, legend or callout on the drawing to a card beside it, and `carry` to `clear` when the next step builds on this one. The kit builds each annotation in world coordinates, for a view's or a staged step's draw, or to enter with `s.action({ add: pin(s.drawing, point, { label }) })`. To draw an annotation in rather than fade it, keep it and play a `Create`: `await this.play(new Create(s.keep(callout(s.drawing, target, text)), { runTime: 0.6, lagRatio: 0.15 }))`. An annotation is at its size in the world, so a camera moved closer shows it larger.

To bring several panels in together, in one fade, build them with the kit and enter them: `s.action({ add: [card(s.drawing, rows), code(s.drawing, lines)] })`.

`describe` (the `Describe` option of `s.keep` and `s.action`) says in words what kept objects show together: a sentence, or a function for a drawing that changes. Without it, the description lists their visible text, and `check` fails a kept drawing that has no text. Either way, a part that describes itself is described by its own words wherever it sits, a view's current picture included: a card or code panel as the stage describes one it entered, its lit row or lines with their word; a diagram note; a dimension line or pin. So a view of a card needs no `describe`, and one given says what else the view shows.

The drawing kit's `described` gives a custom component its own words wherever it appears inside a kept group or view. The [extensions recipe](EXTENDING.md#make-a-reusable-shape-and-composite) describes each badge in a row this way.

### Actions

Within a step, the stage's actions (`s.show`, `s.card`, `s.code`, `s.note`, `s.action`, `s.clearOverlays`, `s.clear`, `s.focus`, `s.carry` and `s.sketch`), a diagram's `reveal`, `walk`, `enlarge`, `morph` and `hide`, and a machine's `send` and `sendSequence` each return an action (type `Action<T>` from `rayner/testing`): an animation that is also a promise of what the verb gives, `T`, such as the card, the diagram, or nothing (it has the promise's `then`, which is what `await` calls).

- `await` it and it plays itself: one play for each of its beats, each rounded to whole frames. A walk is several beats: its token fades in, moves hop by hop, and fades out.
- Hand it to `play()`, a `Succession` or an `AnimationGroup` and it plays there instead, its beats one after another inside that play.

A play’s `runTime` stretches the whole action. Set the duration on an individual action when you want a shorter movement alongside a longer one.

```ts
await this.play(s.focus(d.get('B')), d.walk([['A', 'B']]));        // together, in one play
await this.play(new Succession([s.action({ add: box }), d.reveal(['B'])]));  // in turn, in one play
const panel = s.card(rows, { at: 'end' });
panel.value.moveTo([4, 1]);                                        // the card exists before it plays
await this.play(panel, d.walk(hops));
```

A model change reads the current state when its turn comes. A drawing added later in the same sequence sees that state. [See how a change plays](VIEWS.md#how-a-change-plays). Its side effects, such as keeping a card for the description or recording a walk, happen when it plays, at the same moments between its animations whichever way it plays. Each of its animations takes its starting look when it begins. A walk checks that its links are revealed when it plays, so a reveal before it in the same `Succession` counts. Composed, an action's beats are rounded to whole frames together, as a `Succession`'s members are, so a step's length can differ by a frame or two from the same actions awaited one by one.

An action's `name` is the call that made it, as its errors name it: `s.card()`, `d.walk()`. `value` is what awaiting the action gives. It is there as soon as the action is made, so a card or panel can be read or placed before it plays. `s.show` reads the diagram's layout first, so its diagram, and how long it takes, are known once the play that holds it begins: `play()` waits for the layout of every action it is given, a `Succession`'s or group's members included, then each group lays out its members' times. So `s.show` plays awaited, in `play()`, inside a `Succession` or group, or as a machine's transition, whose turn comes mid-play: the play waits for it there, before its next frame.

What an action's beat makes when its turn comes is held to one writer per mobject against everything else the play drives then: a beat that fades in a circle beside a `FadeOut` of it is refused, as the same pair in one `play()` is. When a play fails after an action in it has begun, the action's running beat lands, with its side effects if its animations had begun, no later beat is made and its `end` does not run; the action has played, so awaiting it again gives the same failure, and playing it again is refused. A beat whose animation throws as it begins lands those it began before, and runs no `after`. An action whose begin fails stays unplayed, so its step's end names it if nothing plays it.

An action plays once. Playing it again, or awaiting one that played in a play, throws. An action does nothing until it is awaited or played, so a step fails when it ends with an action made in it and never played (`s.present(): it was made in step "notes" but never played; …`), and so does the scene at its end.

## Engine output and admission

`Text` is the primitive that shapes and draws a line of text; a scene draws its words with the drawing kit's [`label`](REFERENCE.md#drawing-kit), which makes a `Text` held to the type scale's phone floor. A new `Text` starts with its advance box centred on the origin, before `moveTo` or another positioning call. Its ink can be asymmetric within that box.

`Scene.add` keeps a child inside an already visible parent rather than painting it twice. Adding a parent replaces its descendant roots; re-adding a root moves it to the front. `replace` likewise keeps one painted occurrence per descendant and rejects inserting an ancestor into its own descendant.

`toSvgString` and `StringSink` accept a positive safe-integer pixel `width` (default 1280). There is no 4096px limit on local SVG export. Their `background`, the scene's paper (`scene.colors.paper`) unless given, accepts `#rgb` or `#rrggbb` and writes lowercase `#rrggbb`; named CSS colours and coercible objects are rejected. Arbitrary paint strings on shapes are escaped as XML data, with characters illegal in XML 1.0 removed.

`shaperFor(font)` returns the embedded face's `Shaper`, a function `(text, size) => Run` (`glyph` measures advances with it). It accepts exactly the strings `sans` and `mono`. TypeScript's font type does not replace runtime validation for JavaScript callers.
