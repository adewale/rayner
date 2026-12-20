# Changelog

## 0.2.0 (unreleased)

This is the first release meant for authors; 0.1.0 and 0.1.1 were previews. It requires Node 24 or later. Authoring targets Ubuntu and macOS; `rayner review` and capturing a diagram with natural lettering need Chromium. Start with [the tutorial](docs/TUTORIAL.md). [The reference](docs/REFERENCE.md) covers the API and the command line.

A representation can return named facts or named picture parts. The player tracks those names through model changes.

### Breaking changes to authoring

- Replace `addAll(parts, list)` with `parts.add(list)`. For a keyed tile, use `parts.add(tile(...).children)` to move its box and label independently. Keep `parts.add(m, key)` for one object.
- Replaced `new LaggedStart(moves)` with `new AnimationGroup(moves, { lagRatio: 0.2 })`. Keep any explicit `lagRatio` you already supplied. Removed `tones` and `Tones`. Read `drawing.look` directly and use `paper`, `muted` and `emphasis` for the former `ground`, `idle` and `accent`.
- Write the argument in `narrative(say, options)`. Call `say(id, details)` with each observation or model move. Returned arrays, generator scripts and playback operations have left the author API. The low-level `stage` harness and `Stage`, `View` and `Action` types moved to `rayner/testing`. The npm archive keeps the Pythagoras proof and drops the engine demonstration runner and its six fixtures.
- The 51 catalog lessons, five tutorials and Pythagoras proof record their narratives with `explain`. The player follows the authored steps. Model tests can still explore other moves.
- Removed the testing export `StagedStepsOptions` and 16 unused option type exports. The engine fixture type and the specialist `studio` and `measure` hooks are available from `rayner/testing` so the artwork can run from the installed package. Infer an option type from the function or constructor when needed, for example `ConstructorParameters<typeof Rectangle>[0]`. The options themselves still work.
- Removed trust-proxy from the collection. Fork, GNOME Files, Just Bash, layout direction, Mr Cache and the WCAG map remain regression fixtures. A feature now needs a documented reason and test regardless of example use.

- The check report replaces `script.problems` with `script.notes`. Holds, wording matches, long captions and unlabelled colour references invite review. They no longer prevent a successful check. Authors can include more than six end questions.

- The offline page now opens directly into one player. Removed the print layout and separate transcript, including `PictureWords.transcript`. The current picture retains its summary and full description.
- Removed `answerOf`, `tweenState` and `TweenStateOptions` from `rayner/explain`. Read the script’s answer as `this.answer` inside `narrative(say)`. A step’s `change` with `runTime` or its `stateAt` now serves all drawings in the narrative.

- A step's `example` is local. A `state` snapshot always advances the model. Change local `state` fields in old illustrations to `example`, including in `StagedStep`.
- `settingsOf` has left `rayner/explain`. Read options in `model(options)` or `narrative(say, options)`.
- `MoveAlongPath` and `PulseAlongPath` take `AnimationOptions`. The `fromCurrent` option and `MoveAlongPathOptions` are gone. To travel exactly on a curve, place the object at its start before showing it.

### Correctness and evidence

- `rayner see --link` replays a saved step and its settings locally. Add `--json` to inspect the recorded step. `exploreModel` in `rayner/testing` finds a shortest path to each reachable state and rejects incomplete searches.

- CI file timing handles relative and globbed test paths. The full motion corpus reuses its sample results, default-scene engine fixtures avoid unused scenario preparation, phone/desktop settle waits overlap, and paint-cache comparisons avoid temporary JSON keys while retaining cold-render and paint-invalidation checks.
- CI now reports 30-second heartbeats and live file timings, validates the shared package candidate before parallel platform checks, reviews the complete catalogue in six story shards, and summarizes unassigned-runner cancellations with targeted retry commands.
- Dated motion-audit evidence leaves the source tree and stays in its history, at the last commit that carried it; `docs/evidence/archive.json` records one Git object hash per bundle and a test verifies them, with corrections to the archive noted beside it rather than edited into it. Living docs cite only commits a full clone resolves, and permalinks only paths that exist at their commit. The motion corpus edits a frozen copy of the Poppy chapters, so redesigning a chapter cannot move its figures, and its full run requires each frozen baseline to be clean.
- Nested transition entrants retain target parent slots and clips; whole-picture fades preserve each child’s relative opacity. Visible travel requires actual changing composited ink per physical trip, and text checks track glyph occurrences and clipped paint. Check, film and review share a bounded state/presentation inventory; film publishes complete owned generations under a lock it recovers when its holder has died and corpus credit requires successful workers and the declared target.

- Scene model and presentation types are inferred from initialized fields and validated as JSON before frame zero, including scenario-bound starts.
- `DrawContext`, `drawContext` and `s.drawing` detach pure picture helpers from the mutable stage, retaining palette, language, direction and explicit shaping across historical redraws.
- Source-qualified watch rows distinguish model changes from current local, shown and derived values. The player receives formatted readouts rather than raw trace channels.
- `MachineSpec.observe` declares visible distinctions while preserving full-model exploration and event/transition checks. Latest Search includes a page-only detail that demonstrates hidden in-flight work.
- Trace model and presentation fields contain only authored JSON. Computed descriptions live in `derived`, diagram walks in evidence, and records before the first step are retained at trace level. Typed snapshots no longer carry framework-reserved fields.
- `machine.send(event)` accepts one event and `machine.sendSequence(events)` builds an ordered event sequence from the current or explicitly supplied state. Both are composable actions.
- [The domain-model introduction](docs/DOMAIN-MODEL.md) connects the vocabulary, API entry points, state channels and CLI workflow.
- `rayner contact-sheet` writes the resting steps as PNG and SVG. Command-specific help explains the check/build/review workflow; irrelevant flags and invalid destinations fail early. Only `snapshots` and `preview` prepare or prune pinned assets.

- Loaded projects bind isolated metadata, settings and scripts without mutating the imported scene definition; retained scenarios keep their concrete scene type and can be rerun after another load.
- `machine.offer()` marks an origin for model probes. The player no longer presents an event console.
- Custom components opt into nested, copy-aware descriptions with `described(mobject, self => description)` from `rayner/drawing`.
- View syncs retain key, clip and description changes even when geometry stays the same. Machine event and label maps use own keys, and machine starts reject non-JSON values rather than silently converting them.
- Fidelity helpers redraw with authored presentation inputs, and final step callbacks cannot leave an action unplayed. Sampled state-dependence diagnostics state the evidence's limits. Sampling guides describe clamped easing and returning endpoints accurately.

- Machine exploration reports graph closure for each origin before deduplicating states. Limits must be finite positive integers. A machine refuses a view bound to another scene.
- State sampling reserves the scene's model write before an action plays, without adding its reservation to the drawing order. Simultaneous writers reject early. A timed step samples once and redraws all its pictures together. The shared-orbit recipe verifies frame and seek agreement. Sampled views retain placement and scale through empty or nearly flat geometry, later samples, syncs and seeks.
- Staged steps keep their locally typed input in `StepRecord.state`; they no longer replace the scene's persistent model. Trace `before` and `after` retain that model, while descriptions and fidelity helpers select the local specimen when present. Reader watches consistently track persistent model fields, including alongside staged specimens.
- Descriptions expose step kinds, teaching order, resolved predictions and their reveal steps, and completeness from the actual live origin. `see` retains these distinctions.

- Keyed motion detects temporary foreground coverage of glyph boxes, including partial words and non-travelling paper. Travelling words cover a label where their visible letters meet its letters; copies registered letter on letter are one word even when a plate between them hides some letters. Every word check takes one opacity at which a fill hides letters, and glyph strokes reach as far as the renderer paints them. Native raster controls cover holes, curves, clips, strokes, transparent paint and text handoffs. Corpus reporting rejects failed baselines and attributes new gains to the observed defect. Target parts enter in their intended paint order; newly exposed sign-in, statechart and record-rack crossings are repaired.

- Machine responses can live in `shown.result` outside durable state identity. Live links and Reset replay them, and check validates every accepted edge's response.
- `s.opening` measures sibling labels inside its subjects and accepts a requested `zoom`. Raw iframes reapply their planned crop after resizing. Phone crops keep neighbouring words whole, and review rejects partial label ink while retaining required subject coverage.
- `view.sync({how:'fade'})`, whole-word `c.rest()`, order-independent replacement construction and Group entry preserve picture families and keys. Overlong authored transitions report their declared and actual durations instead of squeezing their fades.
- `rayner film` records every bounded live press, including refusals, as native stage filmstrips. Review adds two mid-play samples per step and phone contact sheets; `build --embed-sizes` writes measured iframe heights.
- Check/review default to concise summaries with explicit `--json`. Drawn text and reader questions join claim lint; uncatalogued local explainers warn; contrasting paper-edge collisions, overlapping duplicate words and movement after five seconds gain checks. Source Sans 3 adds four registered sans cuts.

- Standalone phones give the picture the full width of the page. Desktop and phone use the same drawing and keep the step heading in HTML.
- Prepared diagram sources survive `s.clear()`. The ext4 answer pie now selects its source from recorded model state, with checks across all nine settings combinations.
- The host loader shares only its localized frame label with the player, reducing its minified output from about 16 KB to 3.3 KB under a 9 KB regression budget.

- The statecharts coffee and frother live pictures use the phone-safe type floor, separate labels from their routes, and read in one whole-picture view. The owning regression explores all five coffee and nine frother configurations.

- Author and catalog review repeat phone steps and sampled live states inside the production loader's iframe. Receipts bind the framed inventory, retain each tour stop, and report whole-picture label sizes, partly visible labels and tour overlap. Author review writes measured initial embed heights beside its retained HTML.
- Use `liveStart: 'start'` to probe a machine from its initial state.
- A plain view sync replaces changed keyed words whole, using the same staged default as a machine transition. The halfway regression verifies the old and new glyph sets are both absent at the handoff.
- The bare-runtime checker provides the browser's `URL` and `URLSearchParams` APIs for protocol models, with a normal check regression.

- `s.prepareDiagrams(specs)` resolves a finite source set before a view draws. Its synchronous drawing function selects a complete captured picture from state, so view fidelity checks reject a stale source picture.
- Machine check reports retain warnings for labels below 12 px on the whole picture after an event, including labels that pass in a close-up. The check command prints up to five warnings and a verdict with the report path. Review prints its scenario and width-check counts with its receipt path.

- View fidelity also compares rendered SVG paint, path data, draw fraction, paint order and effective clips against a placed redraw. Regression controls cover the previously accepted defects and legitimate state-dependent paths/clips; the seasons latitude emphasis is now derived from state.
- `npm run bench:rendering` builds and measures matched Rayner/native-SVG fixtures from shared oracle-tested models and scripts, retaining inputs, conformance evidence and browser samples. It establishes rendering outcomes, not author productivity or learning.
- The unified-diff teaching model follows Git's default refusal to reuse an earlier hunk's postimage, including unchanged context. A deterministic regression preserves the repeated-context counterexample from a failed random campaign; rejection messages retain earlier hunk offsets.
- Documentation states the bounds of machine exploration and the rendered properties the view comparison checks. The premise-test summary includes unverifiable claims and distinguishes factual grounding from delivery and learning evidence.
- API rationales may be concise, cite an upstream and remain after an API gains users. The ledger checks nonempty rationale and evidence links; wording adequacy is reviewed rather than decided by word counts or forbidden terms.
- Failed random campaigns retain logs and replay commands for 30 days, with a testing/release triage procedure.

### Authoring explainers

- The model and narrative receive the selected options directly. Tests can inspect a scenario with `settingsOf` from `rayner/testing`.
- `Transform` mode overloads refuse incompatible saved-state and copy options at compile time as well as at JavaScript admission; an option whose value is `undefined` is treated as omitted. `TransformOptions` is a union; custom option types extend it with an intersection.
- Ring buffer's reading path keeps fixed slots, head/tail markers and queue order together, with implementation code in Details. Periodic groups opens its stack step on an unlabelled block-width schematic; GTFS compares defined routes with dated active trips before the optional timetable.
- The cache-policies explainer drives independent LRU and MRU models with the same request stream and displays their views together. It uses one explicit product-state transition without a model registry or implicit partial-state merging.

- An explainer is a folder: `script.md` states its intent, `model.ts` holds the system's rules, `scene.ts` explains it, and a picture module draws a state where that is worth separating. `rayner init` now starts with [two ways to sort the same numbers](docs/TUTORIAL.md). The [cache and Hanoi examples](docs/WORKED-EXAMPLES.md) show more involved interactions.
- `stage(this).steps(...)` draws a card from a flat record of labelled values by default. A step can still supply its own `draw` for a custom picture. Both use the same state recording and redraw checks.
- `rayner init --blank <directory>` starts an explainer of your own, `--question "…"` giving its title: a script whose intent header says on each line what to write, a model stub, a model test whose oracle test fails until it compares the model with something real, and a scene that draws one step from the model's state. Each part still to write says `TODO:`, and `rayner check` fails with a numbered to-do list of them, in order: the intent header, its Checked against and Grounding lines, the model test, then the picture. A Grounding line that is still a placeholder gives no grade. [Tutorial](docs/TUTORIAL.md#start-your-own)
- [Writing your own explainer](docs/WRITING.md) builds one explainer from `rayner init --blank` to a reviewed page: `sort()` with no compare function, checked live against Node's own sort, with a prediction, a setting and a live step (`scenes/tutorial/sort-as-text`). It covers choosing a subject and an oracle, prints what `rayner check` says at each stage and for four common first-draft failures, and gives this repository's own costs. Tests run its `init`, `check` and `review` commands and fail when what they print differs from the guide.
- A script's intent header (`# question`, the labelled lines **Answer** and **Checked against**, and `## Check yourself`) is the scene's title, answer, checked-against line and reader questions. A scene that declares any of them as well is refused. `this.answer` reads the answer, so a caption that states it keeps no copy. [Reference](docs/REFERENCE.md#scene)
- An optional **Grounding** line grades how the model was checked: `live`, `recorded`, `read` or `none`, then the system and its version or date. The page's Sources open with a one-sentence receipt built from it, with the full Checked against line, its file names as code, behind a disclosure; `describeExplainer` returns it as `grounding`. [Reference](docs/REFERENCE.md#scene)
- `static meta` has a type, `ExplainerMeta` (`PlayerMeta` for `meta.player`): write `static meta = { … } satisfies ExplainerMeta`. Collection refuses a key it does not name.
- `meta.id` defaults to the folder's name. It must be one path segment of lowercase letters, digits and `-`, and not a Windows device name. Step names must be unique ignoring case. `demos:build` and `site:export` refuse two page ids equal ignoring case.
- `meta.watch` lists the values a reader follows as `{ source, key, label }` rows, and the player shows each step's model change ("Tokens left: 5 → 0") or the current local, shown or derived value. `meta.questions` are asked after the last step. `meta.claims` ties a sentence to a named test and checks that the test exists.
- A step takes `title`, `line`, `caption` and `kind: 'short' | 'main' | 'detail'`, which puts it on the reader's short path, in the story or under Details. The engine reads only the caption; `rayner/explain` declares the rest on `StepMeta` and exports `StepKind`. `this.step(name, (before) => meta)` takes its words from the step it closes. Step metadata is copied as JSON and frozen when the step begins.
- A scene initializes its model and presentation in `state` and `shown` fields. Views, machines and `view.tween` take their types from those fields. The scene validates both as JSON before frame zero. Functions, class instances, cycles and non-finite numbers are refused with their path. `having(state, ...keys)` narrows a state that changes shape. [Typed state](docs/REFERENCE.md#typed-state-and-shown)
- A scene's state and what is shown read as JSON through `scene.stateJson()` and `scene.shownJson()`, and computed observations register with `scene.addJson(part)` and serialize separately through `derivedJson()` and trace `derived`. Diagram walks are evidence. A conflict between two derived providers throws; model and presentation keys remain unrestricted.
- A [drawing](docs/VIEWS.md) receives the current model, drawing context and presentation. Select one or more drawings in the narrative. Rayner handles their entry, replacement and motion, matching parts by key.
- Cards and code panels take their marks as options: `lit: { row, as }` on a card, `lit: { lines, as }` and `added` on a code panel, with `width`, `fitHeight` and `key`. `panel: false` draws a card with no panel, which is how a readout of state is drawn. The word for what a mark says is `as` everywhere.
- Diagrams: `d.enlarge(ids, { zoom })` enlarges parts inside the diagram's box (it was `d.focus`). `d.picture(marks, { notes, dim, prefix })` draws marks, notes and dimming from state for a view, `d.notePicture` one note, and `d.trail(hops)` a walk's trail. `s.diagramView(d, draw)` shows a diagram by a view, and `s.liveDiagram(d)` hands back for a reveal, enlargement or morph; `d.presentation` says which. A morph can carry its edits (`ops`), which the build replays through Agentic Mermaid. `d.shapes(id)`, `d.labels(id)`, `d.findings()` and `d.link()` read a part. [Diagrams](docs/REFERENCE.md#diagrams)
- `mermaid.pie(slices)` and `mermaid.frontMatter(config)` build Mermaid source from typed values. `Diagram.measure(scene, spec, { box })` lays out a diagram before anything is drawn.
- A colour left out is the scene's (`scene.colors`), which a stage sets from its look: text, lines and axes take the ink, guides the soft colour, `SurroundingRectangle`, `Circumscribe` and plotted data the emphasis colour, and `Cross` the colour for rejected. These were Manim's white, yellow and red. The SVG sinks' background is the scene's paper, where it was `#1a1a1a`.
- `Mobject.role` says what a part is for. `keyed(m, key)` from `rayner` keys a part and returns it, and refuses an empty key with a `RangeError`; `m.key` is read-only. Parts with the same `key` are the same part across morphs (`match: 'key'`), and `find(key)` and `findAll` address them. A mobject's family is a tree: `children` and `parent` are read-only, and `add`, `insert` and `remove` change it, refusing a cycle. `become` takes another mobject's data in place.
- `rayner/extras` is a new entry point of animations, a shape and easings built on `rayner`'s public API alone, the worked example of [extending Rayner](docs/EXTENDING.md): `GrowFromEdge` grows bars, `PulseAlongPath` sends tokens along routes, `ArcBetweenPoints` draws an arc between two points, and `rushInto`, `rushFrom` and `thereAndBack` ease. `test/extras.test.ts` holds each file to `rayner` alone.
- `Transform` has the options that were classes of their own: `match` pairs parts by what they are (`'text'`, `'shapes'`, `'key'`, `{ by: 'key', text, unkeyed, fallback }` (a `KeyMatch`), or a function from a part to its key) instead of by position (`'index'`, the default), with `ordered`, `staged` and `fadeMismatches`; `fromCopy: true` morphs a copy and leaves the mobject; and `new Transform(m, 'saved')` returns `m` to the state `saveState()` stored. A matched transform replaces its source with its target unless given `replace: false`, and reports `pairs`, `morphed`, `removed`, `added` and `summary()` (`null` for a morph by index). `view.sync()` and a machine's `match` take the same `Match`. [Transform and its options](docs/ANIMATIONS.md#transform-and-its-options)
- A custom animation overrides the protected hooks `doBegin()`, `doInterpolate(alpha)` and `doFinish(alpha)`; the engine begins, draws and finishes it, and `Animation` has no public `begin()`, `interpolate()` or `finish()`. Every other member the engine reads on `Scene` and on each exported mobject, animation and sink class is private, keyed by a symbol or a module function, so a member an author writes on a subclass of one, under any name, never changes a run. `sampleAnimation(animation, alpha)` in `rayner/testing` draws one frame for a test. A mobject with points of its own overrides `pointArrays()` (with `pointKind()` and `boundingPointArrays()`); code that writes points in place calls `touchPoints()` and `invalidateBox()`. [Fundamentals](docs/ENGINE-FUNDAMENTALS.md)
- A mobject keeps its state in ordinary fields, not ES private ones: `copy()` makes a copy without calling its constructor, and gives it its own arrays, maps and sets; `restore()` and `become()` take every field, whatever its name. Copying a mobject whose class declares an ES private (`#`) member, as a transform, a fade or `saveState()` does, throws a `TypeError` that names the class and the member, instead of the language's own error at the copy's first use. [Copying](docs/ENGINE-FUNDAMENTALS.md#ownership-identity-and-copying)
- A step can carry a short score that the reader plays with Web Audio. Pages without audio leave that code out. [Score audio](docs/REFERENCE.md#optional-score-audio)

### Drawing kit and 3D

- `rayner/drawing` is the one way to draw a picture by hand. Its measures: the type scale `TYPE`, whose `small` size is its phone-safe floor (0.56 units, which `label()` will not go below), `STROKE`, `RADIUS`, `SPACE`, `MARGIN` and `PLATE_HEIGHT`. Read colours from the drawing context’s `look`. Its parts, as keyed mobjects: `keyedParts`, `label`, `tile`, `plate`, `connector`, `route`, `table`, `stat`, `flow`, `bars`, `legend`, `callout`, `dimension`, `pin`, `emphasised`, and the panels `card` and `code`. Its transitions: `beats`, `flight` and `pass`, in which changed words are replaced and a token travels its route. Each function takes the stage first, its content next and one options object (`at`, `size`, `key`). `table`, `stat`, `flow`, `bars`, `legend` and `plate` require a `key`; `tile`, `callout`, `dimension` and `pin` take one optionally. A keyed picture keys its parts under its key. `label` and `connector` take no `key`: key them with `keyed()`. `label` is how a scene draws words: one line at `TYPE.small` unless given a larger size, centred on `at` unless `align` says its start or end, in the stage's ink unless given a `color`; a size under `TYPE.small` is a `RangeError`, and its options are `LabelOptions`. The engine's `Text` stays the primitive it draws with. `tile` is sized to its words unless given a `width`, and `raised: true` draws it as a structure's body. The Poppy series' kit builds on it: its measures, words, routes and transitions are the drawing kit's, and its eight chapters draw the same pictures as before. [Drawing kit](docs/REFERENCE.md#drawing-kit)
- `table()` rows given as `{ key, cells }` keep their identity wherever they move; a duplicated row key or header is refused.
- `emphasised(m, as)` marks a part as emphasis where it is drawn, so the close-up tour and the descriptions find it.
- The types an exported function returns or takes options in can be named: `SeenDrawing` from `rayner/geo`, `AboutOptions`, `Shaper` and `Run` from `rayner`, `LineMark` from `rayner/drawing`, and `ToolKind` and `Side` from `rayner/explain`. `Side` replaces `NoteSide`, and is a callout's side too.
- A tab in a code panel reaches the next stop by columns: a combining mark, a joiner or a variation selector takes none, so a tab stop lands in the same place in every Node and browser, whatever grapheme rules its Unicode version has. [Code](docs/CODE.md#spans)
- `rayner/geo` draws a 3D model on a sphere: `seenFrom(model, viewpoint)` through an orthographic, perspective, gnomonic or Mercator viewpoint, as keyed pieces in an explicit depth order that the `depthOrder` invariant checks on every frame. [3D](docs/REFERENCE.md#3d-seenfrommodel-viewpoint)

### Models and machines

- A `Machine` drives a model with events. Its spec gives `start`, `events`, `next(state, event)`, `bound`, `end`, button `labels`, the `views` drawn from the state, and optional authored `transition`s. `next` returns `refuse(reason)` for an event the state refuses, in the reader's words. An event name may not be empty or contain a comma. `machine.spec` is frozen, and its `start` is a fresh copy at each read, so nothing changes the model once the machine is made. [Machines](docs/MACHINES.md#making-one)
- An event without authored motion morphs each view by key, staged. A transition's `t.choreograph(view)` morphs, brings in and takes out keyed parts in the author's order, and `c.follow(spec, { targets })` tweens parts of it. The views finish on the model's picture of the new state.
- Test off-path choices and refusals directly against the machine. The reader can step through, scrub and replay the authored sequence.
- Each explainer folder holds its own evidence: `model.test.ts`, `scene.test.ts`, `fidelity.ts`, `answers.ts`, `oracle/` and `fixtures/`, named in its script's Checked against line. [An explainer's own evidence](docs/TESTING.md#an-explainers-own-evidence)

### The player and reader

- The explainer is one tile: the title and scenario picker over the stage, then the stepper, the step's words and any sources. Pages at least 1100 px wide add a steps rail. [The tile](docs/REFERENCE.md#the-tile)
- The step bar names a step once the reader reaches it. Questions can inform the narrative without adding a quiz to the player.
- The page carries its default scenario's trace, so it shows without running the scene first. Each trace keeps only the watched keys of each step's state.
- On a phone the stage is taller than 16:9 when the scenario has close-ups, as tall as its most zoomed close-up uses (up to 4:5), and each step opens on a close-up of what it changed, or of what `s.opening` names. A scenario whose every label reads on the whole picture keeps a 16:9 stage, so its picture is not letterboxed, framed or standalone.
- A scenario whose run throws in the page leaves the stage usable. Under reduced motion a step crossfades to its resting picture.
- An explainer can opt into checked palette colours, square corners and a minimum stage width (`meta.player`).
- A built page must fit in 1.5 MiB of HTML and 450 KiB gzipped. A page whose scenarios make no diagram carries no diagram code, and no page ships a Brotli decoder.

### The scene's timeline

- One `play()`, `wait()` or `step()` runs at a time: one started while another runs throws. A step listener may play and wait inside its step. `scene.phase` (`ScenePhase`) says what the scene is doing. `scene.onStepEnd(listener)` runs as each step is about to end. [Reference](docs/REFERENCE.md#scene)
- A scene is sought by frame. A step records `frame0`, `frame1` and `holdFrame` beside its times; `renderFrame(SceneClass, frame, sink?)` in `rayner` draws one frame, so `renderFrame(Scene, step.frame1)` is a step's resting picture. Every step a trace records has ended (`EndedStep`). [Scene outputs](docs/SCENE-OUTPUTS.md#time-and-step-semantics)
- A sink says which frames it skips (`Sink.skipUntil`). `TraceSink` and a sink that draws nothing (`{ skipUntil: Infinity, async frame() {} }`) skip every frame; `new TraceSink({ skipUntil: 0 })` draws them all. `SceneOptions` is `{ fps }`.
- `fps` must be above 0 and at most 240. Run times, lag ratios and wait times must be finite and not negative. A `play()` with no animation, and an animation listed twice in one play, throw. A `Succession` takes no `lagRatio`. An animation's `rateFunc` is checked when set, and none of its timing changes while it plays. A play refused before anything begins leaves its animations' options as they were.
- A play's `rateFunc` and `lagRatio` reach an action as they reach an animation: `play(view.sync(), { rateFunc: linear })` eases the sync linearly, and a there-and-back rate function works on a one-beat action, in `play()` or in a group. A `Succession` refuses a rate function only where it would run its time back past a member that has finished. `view.tween` takes `TweenOptions` (`runTime`, `rateFunc`), exported from `rayner/explain`; a tween draws one sampled state, so it takes no `lagRatio`, and a play's has nothing to stagger in it. [Actions](docs/REFERENCE.md#actions)
- A play that fails lands what it began, so each animation can play again.
- What begins at its turn in a play begins in turn order, and is held to one writer per mobject against everything else the play drives.
- An animation has a `phase` (`AnimationPhase`: idle, begun or finished).
- A matching transform brings the target's new parts in its drawing order: a new card is drawn under the new words on it while both fade in, not over them until the morph ends.
- An animation with `remover: true` takes every one of its `targets()` off the scene after its play, as `c.follow` does; a custom animation that overrides `targets()` no longer leaves all but its `mobject` behind.
- `DecimalNumber` transformed into a `Text` ends as that text instead of `NaN`. `Scene.captionWpm` is read from the scene's own class, and a caption in a script without spaces counts every one and a half letters as a word.

### Checks

- `rayner check` runs the `model.test.ts` beside the scene first, and fails when `answers.ts` computes an answer `script.md` does not state. [Checks](docs/REFERENCE.md#checks)
- It fails a view whose draw never depends on its state, a picture that changes after its caption's hold begins, a step whose picture as it ends differs from its resting frame, and a step that draws no frame of its own.
- It fails a caption or line that names a colour or pattern no word on the stage says; a legend or a label that keys the look answers it.
- It holds every key to one part on the stage.
- It explores every machine from where it last played: each reachable state must not collide, must show readable labels and must be described apart from the others, and every authored transition must finish on the model's picture.
- It follows every keyed part through every play and every event from each explored machine state, within the machine's declared limit, authored transitions and the views' own morphs alike, and fails a part that jumps, one that blinks out and back unchanged, and words readable near where a travelling token lands before it lands. Each finding names the part's key, the time and the measured value, and says how to fix it. Filming the Poppy series' transitions had found these by eye after every check passed. Its first run over the catalog found three explainers with such defects, now fixed: token-bucket wrote a request's 200 before its token arrived, poppy-discovery blinked the padlock and the closed register when the reader chose another server, and poppy-conversations faded state labels out for a second for a 0.02-unit shift. [Keyed motion](docs/REFERENCE.md#keyed-motion)
- It also fails a travelling token drawn over a label's words (by its ink, for 0.1 s or more before it lands), which names a token over its own resting copy as two copies at once, and words scaled down to travel below what a phone reads; and a part cross-faded for a shift under 0.2 units now counts as a blink. [The motion corpus](docs/MOTION-CORPUS.md) measures the check on 59 motion defects filmed in the Poppy series, each brought back as edits to the current scenes: 26 caught, from 3 before these rules, with each miss explained. Their first run over the catalog found lane names, desk words, a tag, a card and an invitation passed over in four Poppy chapters, a stale error page under a new code in poppy-browser, a filled copy of a door's box in monty-hall, and a sorted box over its neighbours in the writing guide's example; all are fixed.
- `scene.addInvariant(name, check)` states what must hold on every frame. `rayner check` fails the first frame that breaks it, and an invariant that never held.

### Tooling and publishing

- 0.2.0 is one package, `rayner`, as 0.1.0 was: the vocabulary and runtime that scenes import, and the `rayner` command with the player and its dependencies (esbuild, TypeScript, Playwright's library and resvg). [Quick start](README.md#quick-start)
- Diagram capture and lettering capture are add-ons. A scene that draws no Mermaid diagram and asks for no lettering runs `init`, `check`, `see`, `describe`, `build`, `snapshots`, `preview` and `contact-sheet` with Node alone: the command loads no Agentic Mermaid, no Playwright browser and no Python for it. `review` still opens the page in Chromium. [Add-ons](docs/REFERENCE.md#add-ons)
  - `agentic-mermaid` and `svgpath` are optional peer dependencies of `rayner`, so `npm install rayner` no longer installs them. To draw Mermaid diagrams, run `npm install --save-dev agentic-mermaid@0.5.6 svgpath@2.6.0`. Capturing a diagram with natural lettering also needs Chromium. A diagram that `scene.snapshots/` does not hold, or a morph whose edits must be replayed, fails with the scene, the diagram and that install line when the packages are missing. Pinned snapshots, natural-lettering ones included, replay without the add-on or Chromium.
  - When no Chromium can be found, `review` and diagram capture say how to install it (`npx playwright-core install chromium`, or `CHROMIUM_EXECUTABLE_PATH`) instead of Playwright's own error.
  - `review`, diagram capture and the repository's browser checks no longer need playwright-core's exact pinned Chromium revision. Without it they use another installed Playwright build, newest first, or a system Chrome or Chromium, once it has launched, rendered a page and reported a major version within four of the pinned build's; `CHROMIUM_EXECUTABLE_PATH` still overrides the search, and `RAYNER_SYSTEM_CHROMIUM=0` leaves system installs out. `review` prints which Chromium it used, and its receipt records it as `browser: { name, path, version, source }`. [Finding Chromium](docs/REFERENCE.md#finding-chromium)
  - `contact-sheet` draws its contact sheet with resvg and needs no browser.
- The entry points are `rayner` (the engine, which also draws frames outside the page), `rayner/explain` (stage, views, diagrams, machines, settings), `rayner/drawing`, `rayner/geo`, `rayner/extras` (built on `rayner` alone) and `rayner/testing` (author tooling). A scene may not import `rayner/testing`.
- `rayner/testing` loads an explainer for its tests: `loadProject(Scene, folder)` adopts the script and traces every scenario; `assertStepState`, `assertSteps` and `assertViewFollowsState` assert against the model; `withIntent`, `loadSnapshots`, `pictureWordsAt`, `diagramFindings` and `diagramOf` read the rest. Traces are typed from the scene class (`TraceOf`). [An explainer's test](docs/REFERENCE.md#an-explainers-test)
- `rayner see` prints one step for a person at a terminal. `rayner describe` prints every scenario and step as JSON, including the machines and invariants. `rayner preview --watch` rebuilds when `script.md` changes too.
- Every error an author can see starts with the call that failed (`card():`, `meta.watch:`), says what is wrong in one sentence, and is a `TypeError` for a wrong type and a `RangeError` for a value out of range. [Error messages](docs/ENGINE.md#error-messages)
- Snapshots are no longer keyed to hashes of Rayner's code, so editing a scene or the engine does not rewrite them. `scene.snapshots/index.json` drops `sourceHash` and `importer`. `scene.lettering.json` is version 3, storing outlines as path data. `inputs.json` is version 3. [Snapshots](docs/REFERENCE.md#snapshots)
- The exported `catalog.json` is version 2: its totals count `scenarios`, where version 1 counted `cases`. It also carries `facts`, what a host's project page shows beside the explainers: package.json's `name`, `version`, `license` and `repository` (as an https URL), and PRODUCT's `install`, `installGuide`, `requirements` and `publishes`. The catalog reader checks them and still reads a version 2 catalog written before them. [Publishing](docs/PUBLISHING.md#the-exported-catalog)
- `site:export` can put several collections on one site (`--path /projects/a`, then `--path /projects/b`). [Publishing](docs/PUBLISHING.md#several-collections-on-one-site)
  - Each export owns one section of the site's `llms.txt`, between `<!-- rayner:begin <path> -->` and `<!-- rayner:end <path> -->`, and one block of `_headers`, between `# Rayner explainers at <path>: …` and `# End of Rayner explainers at <path>.`. It replaces only its own, in place, appends it the first time, and keeps the host's lines and the other collections' sections. An export no longer erases another collection's `llms.txt` lines, no longer moves the generated comment to another collection's block, and no longer refuses an `llms.txt` the host wrote: it appends its section. The first export over files an earlier export wrote drops their unmarked `## Explainers` and `## How these are made` lists and the old `# Rayner explainers: generated by` comment.
  - `deployment.json` is version 2. It names its `path`, pins the files under it in `files`, and pins `_headers` and `llms.txt` in `sections` by the digest of the collection's own section of each, not the whole file, so exporting another collection leaves it valid. `tools/repo/verify-live-site.ts` checks either version.
  - `--index none` writes no generic gallery at `<path>/index.html`, for a host that serves its own page for the collection. `--llms-heading <text>` names the collection's section in `llms.txt` (default `Explainers`).
- The embed loader (`loader.js`) is 16 KB, down from 445 KB. The build's engine alias resolves library paths itself, which hid the package's `"sideEffects": false` from esbuild, so the loader carried the text shaper, the embedded faces and the animation engine it never uses. Explainer pages also drop engine modules they do not use. `test/loader-size.test.ts` fails a loader over 32 KiB.

### Removed from the public API

[The engine map](docs/ENGINE.md#public-names) gives the rule a public name meets: an explainer, a tutorial or a recipe uses it, or `test/public-names.json` records why it stays public, with the guide and test that teach it. Manim parity is not a reason ([what stays in the public API](docs/ENGINE.md#what-stays-in-the-public-api)). Before 1.0 there is no deprecation period: a name that loses its last user is removed or made internal, and listed here.

- The package exports its six entry points only. `rayner/lettering` is gone: import the `LetteringRequest` type from `rayner`.
- Moved to `rayner/testing`: `traceScene`, `TraceSink`, `loadFonts`, `describeExplainer` and `withSettings`, and the types `Trace` and `StepRecord`. `CaseDescription` is `ScenarioDescription` there, and `findingsOf` is `diagramFindings`.
- `MotionSink`, `analyzeMotion`, `viewMismatch`, `takeMissingGlyphs`, `bindSnapshots`, and `variantsOf` and `caseName` (renamed `scenariosOf` and `scenarioName`) are internal: `rayner check` checks motion, views and missing glyphs, `loadProject` traces every scenario from its pinned snapshots, and `assertViewFollowsState` checks a view in a test.
- Members no scene, recipe or guide used are gone or private: `Code.highlight` and `lineCenter` (a code panel's `lit` bars a line), `NumberLine.p2n`, `unitSize` and `tickValues`, `Axes.p2c`, `originPoint`, `crossX`, `crossY` and `shaping`, `s.backdrop`, and `DomSink`'s `maxFreezeMs`, `realtime` and `dropped`.
- `renderElements`, `renderText`, `StopScene`, `DomSink` and `NullSink`, which 0.1.0 exported and no explainer used, are internal. Draw a frame with `renderFrame` and `toSvgString`; read a step's picture in words and drawn as text in `describeExplainer`; embed the page `rayner build` writes instead of a `DomSink`; give `renderFrame` no sink, or a run a `Sink` that skips every frame (`{ skipUntil: Infinity, async frame() {} }`), instead of a `NullSink`; and leave a stop to `renderFrame`. `toSvgString` and `StringSink` stay in `rayner`, with `renderFrame` and the `SvgOptions` type. The `RenderOptions` and `ElementRecord` types are internal.
- Moved to `rayner/extras`: `ArcBetweenPoints`, `rushInto`, `rushFrom` and `thereAndBack`. `linear` and `smooth` stay in `rayner`, and `CurvedArrow.arc` is an `Arc`.
- `Frame` and its fit options (`FrameFitOpts` in 0.1.0) are not exported: the camera is `scene.frame`. `palette` is not exported: name a style with the stage's `style` option, or give its colours with its `palette` option.
- `ItalicText` is gone: write `new Text(text, { italic: true })`.
- `resolveSettings` is internal: `withSettings` in `rayner/testing` refuses the values a page would.
- Never in a release, and gone before 0.2.0: the entry point `rayner/kit`, whose measures, `plate`, `connector`, `route` and transitions are in `rayner/drawing`, whose `box` is `tile`'s `raised` look, and whose `dot`, `segment` and `MIN_TEXT` are gone (draw a `Circle` or a `Line`; the floor is `TYPE.small`); the entry point `rayner/output`, whose `renderFrame`, `toSvgString` and `StringSink` are in `rayner` and whose other names are internal, as above; `jsonObject` and `InvariantSink` in `rayner/testing`; and `diagramResolverOf` in `rayner/explain` (measure a diagram with `Diagram.measure`).
- Moved to `rayner/explain`: `view`, `View` (a type) and `ViewPlace`. `ViewMatch` is gone: a sync's `match` is a `Match`, from `rayner`. `Palette` comes from `rayner`, and `Card`, `CodeBlock`, `CardRow` and `CardOptions` from `rayner/drawing`.
- Option types end in `Options` where they ended in `Opts` (`AnimationOptions`, `TextOptions`, `ViewOptions` and the rest). The code panel's options are `CodeBlockOptions`, apart from the engine `Code`'s `CodeOptions`.
- Seeking by time is gone: `renderAt`, `SeekSink`, `indexScene`, `stepTime` and `SceneIndex`. Draw a frame with `renderFrame`. `SnapshotSink` is internal: `renderFrame` returns the scene at its frame.
- The scene's `skipUntil` option is gone: a sink's `skipUntil` says what it skips.
- `Scene.stopped` is gone: read `scene.phase === 'stopped'`. `Scene.endCurrentStep` is gone: give `step()` a function of the step it closes. `Scene.clear()` is gone: `s.clear()` fades the stage. `bringToFront` and `bringToBack` are gone: `add` moves a root to the front.
- The vector helpers `add`, `sub`, `mul`, `dot`, `norm`, `normalize`, `lerp`, `rotate` and `angleOf` are internal; the `Vec` type stays. The direction constants (`ORIGIN`, `UP`, `DOWN`, `LEFT`, `RIGHT`, `UL`, `UR`, `DL`, `DR`) are gone: write the vector, `[0, -1]` for `DOWN`.
- The Manim colours (`WHITE`, `BLACK`, `GREY`, `GREY_D`, `BLUE`, `BLUE_D`, `TEAL`, `GREEN`, `YELLOW`, `GOLD`, `RED`, `MAROON`, `PURPLE`, `ORANGE`) are gone: colour from `s.look` or write the hex value. `lerpColor` mixes two `#rgb` or `#rrggbb` colours and throws a `RangeError` for any other.
- `easeInQuad`, `easeOutQuad`, `easeOutBack` and `wiggle` are gone; any `(t) => number` is a rate function.
- `Indicate` and `Flash` are gone, since each mark had faded by the step's resting picture: mark with `Circumscribe({ keep: true })` or the [emphasis shapes](docs/EMPHASIS.md).
- `Write`, `Square` and `Underline` are gone: write `new Create(m, { lagRatio: 0.3 })`, a `Rectangle` and a `Line`.
- `MathTex`'s alias `Math` is gone, since it hid JavaScript's `Math`.
- `TransformMatching`, `TransformMatchingText`, `TransformMatchingShapes`, `TransformFromCopy`, `Restore` and `matchByKey` are gone, each now an option on `Transform`: `new Transform(a, b, { match: 'text' })`, `{ match: 'shapes' }`, `{ match: key }` for `TransformMatching`'s `key`, `{ match: 'key' }` for `matchByKey()` and `{ match: { by: 'key', text, unkeyed, fallback } }` for `matchByKey(options)`, `{ fromCopy: true }`, and `new Transform(m, 'saved')` for `new Restore(m)`. Their option types go with them: `MatchingOptions` and `TransformMatchingOptions` are `TransformOptions`, `MatchByKeyOptions` is `KeyMatch`. `TransformDiff` stays, a matched `Transform`. [Transform and its options](docs/ANIMATIONS.md#transform-and-its-options)
- The drawing kit's `words` is gone, and `WordsOptions` with it: `label` holds the type scale's floor now, and `LabelOptions` names its options. Its defaults are a `TYPE.small` line centred on `at`: pass `align: 'start'` where `words` started at `at`.
- `tokenize`, `diffTokens`, `hunkHeader` and the `Token` types are internal; `diffLines` and `parseUnifiedDiff` still make hunks for `TransformDiff`.
- `perf` is internal, and `MotionOptions` is gone.
- Options no scene set are gone: `NumberLine`'s `includeTicks`, `tickSize`, `numbersToInclude`, `numbersToExclude`, `labelDirection` and `includeTip`, `AxesOptions.xAxisStyle`, `BraceOptions.sharpness`, and a transform's `pathFunc` with its `PathFunc` type.
- `Text.text` is read-only: `setText()` changes it.
- The engine's `StateReadout` and `stateView` are gone: draw a readout with `card(s, rows, { panel: false })` in a view.
- `ViewSync` is internal: `view.sync()` returns an action.
- `Mobject.replaceChild`, `applyAffine` and `arrangeInGrid`, `VMobject.numCurves`, `curveLength` and `curveParamAt`, `AnimationGroup.mobjects` (read `targets()`), `Transform.ownsTarget` and `sameStructure`, and the option echoes `Circumscribe.fadeOut`, `GrowFromEdge.initialScale`, and `TransformMatching.fadeMismatches` are gone; the options stay. `Scene.time`, `frameCount` and `mobjects` are read-only.
- Pictures are not changed in place, so these are gone: `Diagram.mark`, `unmark`, `dim`, `note` and `clearNotes`, `walk`'s `trail` option, `Card.set` and `mark`, `CodeBlock.focus`, `morph` and `clearMarks`, and `s.emphasise`. Draw the marks from state with a view and `d.picture`, or with the panels' `lit` option.
- A part's key is set with `keyed(m, key)`, not by assigning `m.key`.
- `REGIONS` is not exported: name a region, or use `regionBox`.
- `edgePartOf` is internal: use `d.link()`.
- `Diagram.parts` is internal: read a part from `d.snapshot.parts`, or through `d.shapes(id)`, `d.labels(id)` and `d.link()`. `d.describe()` takes no argument.
- `Card` and `CodeBlock` are types only: the kit's `card()` and `code()` build them.
- `LetteringSnapshot` is not exported.
- Members that are implementation details are `private`, `protected` or `@internal`, and the published declarations leave the internal ones out. Among them: `Mobject`'s caches and alignment, `Scene`'s sink and frame loop, `View`'s `placed`, `measure`, `commit` and `swap`, `Diagram`'s `build` and `frameBox`, the renderer's point buffers, and `Mobject.saved`, `Text.run` and `TraceSink.records` (read `steps()`). `Diagram`'s fields are read-only.

### Project and documentation

- Rayner is a hard fork of Lantern from `2c7bad5`. It keeps Lantern's licence and attribution but no longer tracks or merges Lantern. [Upstream](docs/UPSTREAM.md#comparison-with-lantern-at-d65fd1d) compares the two projects at Lantern's latest commit, `d65fd1d`, and the [design record](https://github.com/adewale/rayner/blob/main/specs/rayner.md#update-20-december-2026-explain-and-a-hard-fork) records the decision and the move to `explain()`.
- The FAQ answers [why not ask a coding agent for an explainer](FAQ.md#why-not-ask-a-coding-agent-for-an-explainer), and [Peers](docs/PEERS.md) surveys the tools and products next to Rayner.
- The reference's [Scene](docs/REFERENCE.md#scene) section leads with `explain()` and describes the hand-written `Scene` class as the engine layer. The direction and typed-state examples use `explain()`.
- The agent Skill's short experiments name the current cache-route example. Tests check that every heading link in the guides resolves, and that the Skill's experiments name code and steps the worked examples have.
- Diagrams are captured in Node from Agentic Mermaid's resolved scene (`renderResolvedScene`), so capture no longer needs Chromium. Only a diagram with natural lettering still reads its SVG in a browser, until Agentic Mermaid accepts a host text-measurement profile there ([#649](https://github.com/adewale/agentic-mermaid/issues/649)).
- Agentic Mermaid is pinned at 0.5.6 (was 0.5.1), and every snapshot was recaptured with it. Geometry changed in 7 of 25 snapshot folders: arrowheads on flowchart, class, architecture and state routes gain a straight run before the marker, and the Mr Cache miss route loses two bends. The other 18 changed only their renderer name. The PostgreSQL page's legacy pie fixture was recaptured with the same renderer, so its test compares like with like.
- The three-way study covers reservoir sampling, bus bunching, Simpson's paradox and Foucault's pendulum, and no longer includes the retired trust-proxy lesson. `npm test` checks its inventory and the counts in its README.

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

- Compare reader timings with `npm run bench`: interleaved BASE/HEAD browser runs, retained traces and explicit inconclusive results for small samples. See the [measurement limits](docs/REFERENCE.md#reader-timing-measurements).

Requires Node 24 or later. Authoring targets Ubuntu and macOS; Windows is not yet supported. Diagram capture needs Chromium. Additional lettering capture needs Python and the documented source fonts; committed snapshots replay without them.

The [tutorial](docs/TUTORIAL.md) covers the first scene. [Publishing](docs/PUBLISHING.md) covers hosting and embedding. [Upstream](docs/UPSTREAM.md) records engine fixes and attribution.
