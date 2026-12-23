# Reference

[The tutorial](TUTORIAL.md) builds a first explainer from `rayner init --blank`, a leap-year rule checked against JavaScript's calendar, and [writing your own explainer](WRITING.md) builds a second with a drawn picture, an explanation of JavaScript sorting, with what `check` prints at each stage; the [feature index](https://github.com/adewale/rayner/blob/main/docs/FEATURE-TOUR.md) points from each authoring feature to the code it takes and an explainer that uses it. [Publishing](PUBLISHING.md) covers hosting and embedding a page.

This page covers what a scene is written with and what checks it: the narrative, drawings, diagrams, settings, checks and the command line. [The testing reference](TESTING-REFERENCE.md) covers `rayner/testing`, and [publishing](PUBLISHING.md#page) covers the built page: its URL parameters, controls, embedding and headers. The engine underneath has its own guides, and [the engine map](https://github.com/adewale/rayner/blob/main/docs/ENGINE.md) lists them by module, states the five invariants the checks below enforce, and defines the three records (trace, evidence and receipt) these pages refer to.

Words used throughout: a **setting** is a choice a scene declares (an id, a label and options); a **scenario** is one value for every setting. A **step** is a named section of the scene, and its **resting picture** is what the step leaves on screen: the picture a reader looks at while reading the caption. The **stage** is the 16 × 9 drawing area. Code and JSON use the same word (`scenario`, `scenarios` in reports). Code calls the frame that shows it a step's `frame1`, its last.

**Options.** Every function and verb takes its options as one typed object, and TypeScript refuses a key it does not take or a value of the wrong type, so nothing checks those again at run time. At run time a call checks only what a type cannot say: a colour that must be a hex colour, a size that must be a finite number above 0, a name that must be one of a list (a style, an event), a key that must be unique. It throws a `RangeError` for each, before it draws anything. `stage()`, `card()` and `code()` follow this rule, as do the stage's verbs that build on them.

## Three parts of an explanation

| Author's decision | Start with | Reach for this when needed |
| --- | --- | --- |
| What can happen? | A pure function and ordinary TypeScript data | `rayner/model` for typed event rules (`satisfies Model<State, Event>`), `refuse`, `isRefusal` and narrowing with `having` |
| What does the reader need to understand next? | `explain` and its `narrative(say)` callback | `setting` for controlled variations. These two functions are all the runtime exports of `rayner/explain`. |
| What can the reader see from here? | An example or a function of state | `rayner/drawing` for `Representation`, `DrawContext`, diagrams and optional motion. The underlying primitives live in `rayner`. |

**Migrating imports.** Keep `explain` and `setting` where they are. Move the three model helpers above and their types to `rayner/model`. Move `Diagram`, `mermaid`, `regionBox`, specialist `Machine` and the corresponding drawing and transition types to `rayner/drawing`. Snapshot loaders use `DiagramResolver` and `SnapshotStore` from `rayner/testing`. Prefer contextual typing for individual diagram options. See [a model](../scenes/tutorial/hanoi/model.ts) and [one of its representations](../scenes/tutorial/hanoi/rhythm.ts).

## A first explanation

```ts
import { explain } from 'rayner/explain';

export default explain({
  narrative(say) {
    const input = [9, 10];
    const text = input.toSorted();
    const numeric = input.toSorted((a, b) => a - b);
    say('ask', { title: 'Where does 10 belong?', example: { Input: input.join(', ') },
      caption: 'Nine is smaller. JavaScript’s default sort compares the text of the two numbers.' });
    say('order', { title: 'The first character decides',
      example: { Text: text.join(', '), Numbers: numeric.join(', ') },
      caption: 'The 1 in “10” comes before 9. A numeric comparison puts 9 first.' });
  },
});
```

Start with the [narrative](OVERVIEW.md). A narrative with local examples needs no model setup or drawing code. Rayner turns named text, number and boolean fields into labelled rows.

When an earlier decision affects the next one, supply a `model` function that returns the initial facts and a `draw` function or list of functions that reads them. With these shared drawings, a narrative step can keep the facts, replace the whole `state`, or `change` just the named fields. For a sequence of legal moves, supply `events` and `next` and use `send` to tell the story. [Hanoi](../scenes/tutorial/hanoi/scene.ts) uses the same rules in the narrative and in model tests. For a [geometric proof](../scenes/tutorial/pythagoras/scene.ts), a timed `change` can slide the pieces without defining any events.

Write `narrative(say, options)` as a synchronous function. Each `say(id, details)` records one addressable moment. Use ordinary conditions, loops and helpers. [Hanoi](../scenes/tutorial/hanoi/scene.ts) plans moves from the selected disk count. Rayner prepares playback after the function finishes. In this function, `this.state` and `this.shown` describe the initial inputs. A call captures the values you pass. To read the result of a guided move, use [words](MACHINES.md#comparing-two-moments).

Use `draw` to select the pictures that belong together. Rayner keeps recurring drawings, retires the rest and introduces new ones. Omit `draw` to keep the current pictures. `opening` frames keyed subjects for one step. `shown` carries presentation choices forward until replaced. See [Selecting pictures](VIEWS.md#selecting-pictures).

If a drawing needs a text measurement while the narrative runs, `this.drawing` provides the drawing context. A custom event transition can take that context as its third argument. These let a layout use the same measurements as its pictures.

### Observations as pictures

A draw function can return ordinary facts. For example, `const capacity = ({ used }: { used: number }) => ({ Free: 3 - used, Full: used === 3 })`. In a test, call `capacity({ used: 1 })` and check for two free places. In the explanation, use `model: () => ({ used: 1 }), draw: capacity`. A later `change: { used: 3 }` changes both readings. The recorded model still has just one field, `used`.

Return a nonempty record of named strings, finite numbers or booleans for a single automatic table. Field names are both reader labels and identities. Combine several readings into one record when they belong on the same table. Split large readings across stops. If a fact needs a position, return a record of freshly drawn parts instead. For example, `return { frame, panel, ...(locked && { bolt }) }`. Stable names follow the parts through movement, addition and removal, even if the order changes. Name an entity for what it is, not its position or its current value. A part can belong to only one parent. A complete drawing still works.

When you introduce an automatic table alongside an existing drawing, Rayner looks for room around the drawing and leaves the drawing in place. The table keeps its first label in the same corner as rows appear below it, as far as the stage allows. If the pictures fill the stage, use `card` to give the table a specific position and width.

For a controlled comparison, name the cases and give each the same named facts. Rayner aligns the rows by name, labels the columns and describes each value with its case. Keep the common inputs fixed. For example, with a state containing a seat count `used`, compare two room capacities.

```ts
const seats = (used: number, capacity: number) => ({ Used: used, Free: capacity - used });
const rooms = ({ used }: { used: number }) => ({
  Small: seats(used, 3),
  Large: seats(used, 5),
});
```

Give a single stop `draw: rooms` to introduce the comparison. A subsequent `change: { used: 2 }` updates both columns. Selecting a different drawing retires the table. Two cases must have the same field names, even if insertion order differs. Rayner rejects empty, mixed or oversized comparisons. For a comparison with custom placement or a highlighted row, use `card`.

Use a geometry test for geometry and a model test for the underlying claim. A perfectly consistent drawing of an incorrect rule is still incorrect.

### Custom representations

`Representation<S, E, Sh>` from `rayner/drawing` groups `draw(state, drawing, shown)`, optional `describe(state, shown)` and optional `animation`. Only the state type is required. Objects and ordinary functions can appear together in a model's `draw` list. A local `example` accepts one drawing. A description on the selection speaks for the group. Otherwise Rayner uses each representation's own description or its visible labels.

`AnimationPolicy<S, E>` supplies `transition(parts, change, drawing)` for discrete events. Return an engine animation or group. Omit the policy for the usual keyed movement. A story-wide transition still works for one drawing. Choose one owner for its transition. See [Composing representations](VIEWS.md#composing-representations).

For a one-off engine effect on a local observation, the optional asynchronous `render({ drawing, keep, play })` runs inside that stop after the words are recorded. Use `keep` to register native artwork for description and `play` for engine animations. It must finish without returning content. Put repeatable model pictures in `draw` so that Rayner can redraw them from a state and check them. The narrative itself stays synchronous.

For specialist artwork only, `rayner/testing` exposes `studio(this)` to reach the running scene and stage and `measure(this, read, tell)` to await an engine measurement before recording the synchronous story. Font Metrics, Lantern and Pen and Pencil need measurements. Ordinary observations need neither hook.

## Scene

An explainer is the default export of a TypeScript or ESM file, usually `scene.ts`, made with `explain()` from `rayner/explain`. Every catalogued explainer is written this way.

```ts
import { explain } from 'rayner/explain';
import { afterOneRead } from './model.ts';                     // a tested model function

export default explain({
  meta: { lang: 'en', sources: ['https://example.com/spec'] },   // an ExplainerMeta, below
  settings: [],                                                  // optional reader settings
  model: () => ({ reads: 0 }),                                   // the facts each step starts from
  narrative(say) {
    say('stable-name', {
      title: 'A claim the picture can prove',
      line: 'The one thing to see, in a few words.',       // under the title, drawn on the picture
      caption: 'The value, part or mechanism on screen.',  // under the stage on the page
      change: afterOneRead({ reads: 0 }),                  // program state, recorded at the step boundary
    });
  },
});
```

`explain()` returns a `Scene` subclass. The engine runs, seeks, records and tests that class, and the rest of this section describes what it records. A module that exports exactly one `Scene` subclass also works, so a hand-written class with `static meta`, `static settings` and `override async construct()` still builds. That form is the engine layer, used by the engine's own tests and by a native scene run inside an explainer (as in the [Lantern explainer](https://github.com/adewale/rayner/blob/main/scenes/explainers/lantern/scene.ts)); start a new explainer with `explain()`. [Engine fundamentals](ENGINE-FUNDAMENTALS.md) covers the class form.

- `script.md`, beside the scene, holds the explainer's intent. Its header is the `#` question, labelled lines (`- **Answer:** …`, `- **Checked against:** …` and any others the author wants) and a `## Check yourself` list of numbered questions, each with its answer on the indented lines under it: the reader questions. Rayner reads the question as `meta.title`, Answer as `meta.answer` (without a final full stop), the `## Check yourself` list as `meta.questions` and Checked against as `meta.checkedAgainst`, which the page shows under the sources; each file it names in backticks must be in the explainer's folder ([Checked against](#checks)), so the line says where the evidence is: `` model's answers in `model.test.ts`; XState's explored graph in `fixtures/statecharts-xstate.json` ``. An optional `- **Grounding:** …` line grades how the model was checked, as `meta.grounding`: one of `live` (a check runs the real system when available), `recorded` (a check compares with previously captured results), `read` (a specification or source was read and nothing was run) or `none` (nothing outside the model's own tests), then a colon and the system with its version or date, such as `` - **Grounding:** recorded: a Postgres 18.6 server, measured on 2026-10-25 ``. A grade describes the method. Check the test report for skips and failures on a particular run. The page’s Sources open with one sentence built from the grade and the system, and the full Checked against line, its file names as code, sits behind a "How it was checked" disclosure; `describeExplainer` gives the same `grounding`, with that sentence and a short label. Without it, the page shows the Checked against line. A header needs both Answer and Checked against; the rest of the script is the author's prose and is not read. A scene that declares any of these parts as well is refused. A script with no Answer line has no header, and the scene declares its own title, answer and questions. The answer, and the reader questions' answers, that come from the model can be computed beside the script in `answers.ts`, so `check` fails when the two drift apart ([Script answers](#checks)):

  ```ts
  // answers.ts, beside the script whose question 1 is "How few moves carry five disks?"
  import { solve } from './model.ts';
  export const questions = {
    1: () => `${solve(5).length}: the four-disk tower moves twice, and disk 5 once.`,
    // or keyed by the question: 'How few moves carry five disks?': () => …,
    // or return { question, answer } to hold a question computed from the model too.
  };
  // export const answer = () => …, when the answer itself comes from the model.
  ```

- `meta` is an `ExplainerMeta` (from `rayner/explain`). `explain({ meta })` types it, so a misspelt key does not compile; a hand-written class declares `static meta` with `satisfies ExplainerMeta` for the same check. Its keys are `id`, `title`, `lang`, `sources`, `lettering`, `textContext`, `player` (a `PlayerMeta`), `watch`, `answer`, `questions`, `checkedAgainst`, `grounding` and `claims`, each below. Collection, and `loadProject` in `rayner/testing`, refuse any other key, and any `player` key but `accent`, `paper`, `corners`, `minStageWidth` and `outline`, naming the key and the keys it takes; that holds however the object was built, so a meta returned from a function or kept in a constant is held to it too. `settings` (`static settings` on a class) is a list of `Setting`s; `explain()` preserves their literal IDs and options, and on a class `as const satisfies readonly Setting[]` does the same ([settings](#settings)).
- `meta.id` names the output files. It is the scene's folder name, or its file's name when the file is not `scene.ts`, unless the scene declares its own. Either way it must be one path segment of lowercase letters, digits and `-`, starting with a letter or digit, and not a name Windows keeps for a device (`con`, `prn`, `aux`, `nul`, `com0`–`com9`, `lpt0`–`lpt9`, in any case); collection refuses any other, and the site's catalog and evidence hold an id to the same rule (`isIdentifier('id', …)` in `explain/settings.ts`). `meta.title` is the page title, and `meta.sources` are listed under **Sources**.
- `meta.player` styles this explainer's player; every field is optional. `meta.player.accent: true` colours the primary action and links with the current scenario's stage accent; `meta.player.paper: true` uses its paper for the page and the tile's surface; `meta.player.corners` is `'rounded'` (the default) or `'square'`; `meta.player.minStageWidth` is a standalone page's preferred minimum stage width in CSS pixels, at most 4096; and `meta.player.outline: true` names every step in the steps rail from the start. Without them the player is neutral greys with an ink primary action. [The tile](PUBLISHING.md#the-tile) says how each applies and when a colour is refused.
- `meta.textContext: 'explicit'` gives text the shaping of the scene that creates it, not of whichever scene is running. Pass `shaping: this.textShaping` (the scene's `TextShaping`) to `Text`, `Code`, `MathTex`, `Axes` and the other primitives that draw text; stage headings, cards, code blocks, annotations and diagram labels take the scene's shaping themselves. It matters for a scene with [requested lettering](#lettering-on-request) that may run beside a scene with other faces: without it, `new Text(...)` takes the running scene's shaping, so such scenes run one at a time across their awaits ([explicit lettering contexts](LETTERING.md)).
- `meta.lang` (BCP 47, default `en`) is the language of the page. The main player's own words (`app/embed-strings.ts`) and the generated picture descriptions (`explain/words.ts`, whose `families` name each diagram family and its parts) exist in English and French. On a page in any other language both are English, and the descriptions are marked `lang="en"`; `Picture.lang` in the trace records a description's language when it is not English.
- A step's metadata (`StepMeta`) holds its `title`, `line` and `caption`, strings, and its `kind`, a `StepKind` from `rayner/explain`: `'short' | 'main' | 'detail'` (default `'main'`). The engine types and reads only `caption`, for the hold below; `rayner/explain` declares the other three on `StepMeta`, so each is typed wherever it is loaded. Additional metadata fields remain available. `this.step` copies the metadata as JSON when the step begins, so a later change to the object changes nothing recorded, and a value that is not JSON (a function, a class instance) throws, naming its path.
- Step names are URL identifiers. They must be non-empty and unique in every scenario, ignoring case, since a step with a share page names a file (`Push` and `push` are one file on macOS and Windows). A step whose name is letters, digits, `-` and `_`, and not a device name, gets a share page; any other keeps its query link.
- `this.state` is the model and `this.shown` what is shown apart from it; [engine fundamentals](ENGINE-FUNDAMENTALS.md#steps-state-and-evidence) says what belongs in each and how the trace records them (the stage's computed picture description is under `derived.picture`). The scene initializes both fields ([typed state](#typed-state-and-shown)). State and recorded evidence hold plain JSON objects, arrays, strings, booleans, null and finite numbers. Object fields whose value is `undefined` are omitted; array holes, undefined array items, functions, symbols, bigint, class instances and cycles fail with a field path. `JsonObject` and `JsonValue` (from `rayner`) type such data: an object of JSON values, and one value. Compute values with a model, show its result, and test that each step's state equals the model's (`assertStepState` in `rayner/testing`, [an explainer's test](TESTING-REFERENCE.md#an-explainers-test)).
- `meta.watch` is an ordered list of `{ source, key, label }` selections (at most eight). `source` is `model`, `local`, `shown` or `derived`; `key` is a literal own top-level JSON property, not a dotted path. For example, `watch: [{ source: 'model', key: 'tokens', label: 'Tokens left' }, { source: 'local', key: 'tokens', label: 'Example bucket' }]`. The same name can select different values from different owners. Labels must distinguish them. Model rows report true step-begin to step-end changes: “Tokens left: 5 → 0”, “Rejected: R6” or “Tokens left: removed”. Local specimens, authored presentation and computed observations show their current resting values. A missing local value never falls back to the model, and moving to another specimen never invents a change or removal. Mixed rows use the neutral heading “At this step”; model-only changes retain “What changed”. A reader's live log measures model changes from that log's actual origin and refreshes the other sources after each event.
- One projection, `watchedReadings` in `explain/trace.ts`, supplies the player, `describeExplainer` and check report in declaration order, at most four rows total. The player receives formatted rows and the picture description, not raw selected channels or unrelated diagnostics. Numbers use the scene's description language and the repository's locale table with at most two decimals; strings are cut to 24 characters, booleans read yes/no, and scalar lists show four items and “+n”. Current empty values read “—”. Model values that format identically do not claim a change. Objects and lists of objects are skipped and reported with their source and key. Collection rejects invalid sources, duplicate selections or labels, empty keys/labels and keys absent from every scenario.
- `meta.answer` records the intended takeaway. Use `this.answer` in the narrative to quote it from the script. When running the class directly in a test, first adopt the script with `withIntent(Scene, scriptText)` from `rayner/testing`. A scene can instead develop the idea in different words. Optional `meta.questions` contains pairs of `{ question, answer }` displayed after the last teaching step, each answer behind a disclosure. Collection rejects an empty answer, an empty list or an incomplete pair.
- `meta.claims` supplies editorial evidence links: `{says,test}` or `{says,shown:true}` for a description of the picture itself. A declared phrase can occur in step prose, resting stage text, or a reader question or answer. The comparison follows `answer`.

  `test` names `"model.test.ts: part of a static test name"`. Paths are resolved from the scene's folder first, then the command's working directory. The checker validates a static, non-skipped `node:test` declaration. It does not run that test or prove the claim.

  Each scenario's `claims.scope` lists sentences with selected English scope words and their first matching evidence link; `claims.unbacked` counts unlinked sentences and `claims.code` lists code names. Drawn text names its step; reader questions and answers name their question number. This remains editorial lint, rather than a semantic truth checker. Multiple phrases in one sentence remain separate declarations. Dynamic test names and callback references are not analyzed.

- The optional `line` goes under the heading and tells readers what to see, in about ten words or fewer. The stage draws it in the soft colour and fails every command on a line wider than the heading (14.6 units at 0.3). It is part of the picture and the step list.
- `predict` describes an optional prediction in the recorded trace. Its options and the model answer are available to author checks. Ask the question and explain the outcome in the narrative. The player presents no quiz.
- `kind: 'detail'` in a step’s metadata puts it under **Details and sources** in the reader. `kind: 'short'` marks the reader's short path before the main story; it reads as a main step. Main-story Next and Previous skip these steps. Direct links still open them, and **Back to the explanation** returns to the last main step. While a reference step is selected, Next and Previous follow source order; reaching a main step resumes its shorter path. Builds, snapshots and verification retain every step. If every step is marked as detail, the reader treats the full sequence as the main story.
- A captioned step holds until its caption could be read at 160 words a minute (`Scene.captionWpm`, read from the scene's own class, so `static captionWpm = 120` on a subclass sets its own rate), counting the step's motion as reading time. Words are what whitespace separates; in scripts written without spaces (Chinese, Japanese, Thai, Lao, Khmer, Myanmar, Tibetan) every one and a half letters make a word, and a token is always at least one. A letter is a code point that is not a combining mark, so a vowel sign or a tone mark is part of the letter it sits on. Character categories do not change once assigned, so every Node and browser counts alike, where grapheme clusters and a dictionary's word breaks differ between versions. The page stops when the picture stops and waits for the reader. The picture must not change once the hold begins.
- Each step draws at least one frame of its own: a step that ends on the frame it began, with no play, wait or caption, would show the step before's picture, so `loadProject` and the command refuse it, as they refuse the names below. Each moment of a step is recorded as a time and a frame: `t0` and `frame0` where it begins, `hold` and `holdFrame` where its caption hold begins (only when it holds), and `t1` and `frame1` where it ends, the resting picture a link shows. The frame its picture stops changing on, its still frame, is `holdFrame` when it holds, else `frame1`. Every step of a trace has ended, so its `t1`, `frame1` and `after` are always there; only a scene's own `Step`, while it runs, has a null `t1` and `frame1`.
- `this.step(name, (before) => meta)` takes its metadata from a function of the step it closes, called once that step has ended with its caption hold (null before the first step): for words that report the step before's timing, its `t0`, `hold`, `holdFrame` and `t1` (`fork`). `this.currentStep` is the step running now, or null; its `meta` is the copy the step began with, frozen, so a write to it throws the language's own `TypeError`. The function is given an `EndedStep`, whose `t1` and `frame1` are numbers, as a sink's `stepEnd` is.
- One `play`, `wait` or `step` runs at a time: each refuses to start while another has not finished (`this.play(): a play() is still running; await each play(), wait() and step() before the next`), so a forgotten `await` cannot interleave two plays' frames or record steps out of order. `this.phase` says what the scene is doing, a `ScenePhase`: `'idle'`, `'playing'`, `'waiting'`, `'ending-step'`, `'beginning-step'`, or `'stopped'` once a sink has stopped the run. A listener added with `this.onStep(listener)` or `this.onStepEnd(listener)` may play and wait inside the step it hears: the first runs as each step begins, the second as each is about to end, before its caption hold, while it is still `currentStep`. Each returns its own remover. A `play()` given no animation throws (`this.play(): it was given no animation; …`); `this.wait()` holds the picture.
- Keep awaited animations out of `try`/`catch` and `.catch()` in `construct()`. A seek stops the scene by throwing from inside the run, and a broad catch swallows the stop, so a direct link could draw a different picture from playing to the step. Handle a known model error in plain code before animating. [Engine fundamentals](ENGINE-FUNDAMENTALS.md#updaters-derived-pictures-and-seeking) says how far the engine limits the damage; `check` fails the pattern (the catch lint, [below](#checks)).
- `this.frame` is the camera; [the camera guide](CAMERA.md) covers it. [`s.focus`](TESTING-REFERENCE.md#stage) moves it while keeping the heading on screen.
- `this.record(kind, data)` adds `{ kind, ...data }`, copied as JSON, to the step's evidence ([fundamentals](ENGINE-FUNDAMENTALS.md#steps-state-and-evidence) lists what animations record themselves). `kind` must be a nonempty string, and `data`'s type has no `kind` of its own. Steps in the trace carry `evidence` only when they recorded something, seeks record the same evidence as full runs, and `this.evidence` holds every record so far. Step evidence is unrelated to the build's `evidence.json`.
- `text.setText(value)` replaces a `Text`'s string in place, keeping its style, size and any turn or stretch, and holding its anchor point fixed. `text.anchorPoint()` is that point: the left, centre or right of its advance box (by its `anchor`), at the box's vertical middle. It does not move with the ink, so a scene places rows or a bar level with a line of text by it (`ring-buffer`, `state-machine`).
- By default, lettering uses the embedded fonts, drawn as outlines. JetBrains Mono falls back to Inter, and both fall back to Noto Sans Arabic, Devanagari and SC subsets that hold numerals only (Arabic-Indic and Devanagari digits, Chinese numerals, fullwidth digits). Diagram labels fit the captured widths unless their spec opts into [natural measurements](LETTERING.md#diagram-measurements). A style does not request its font. Bold is the Regular outline stroked, and there is no italic. Every command rejects characters outside the default fonts and requested lettering, naming the scenario, step and code point. An explainer can request additional scripts, registered faces, real bold and italic, or maths with `meta.lettering`, below.

### Typed state and shown

An explanation gives its model and presentation types through `model` and `shown`. Named interfaces, chapter unions and inferred object literals are all supported. Drawings infer their arguments from those types, a machine uses the model's type, and `stateAt` returns the same model type at every sample. For a dynamically keyed dictionary, type the model as `SceneState`. Tools receiving an erased scene can inspect the JSON copies with `stateJson()` and `shownJson()`. A helper that takes such a scene names its type as `SceneInputs<Model, Shown>` (from `rayner`): a `Scene` whose `state` is `Model` and whose `shown` is `Shown`, as `view`, `stage` and `new Machine` take it.

```ts
import { explain } from 'rayner/explain';
import { card } from 'rayner/drawing';

type Tokens = { tokens: number; rejected: string[] };
export default explain({
  model: (): Tokens => ({ tokens: 5, rejected: [] }),
  shown: { lit: null as string | null },
  draw: (st, drawing, sh) => ({ card: card(drawing, [['Tokens', st.tokens]], { lit: sh.lit ? { row: sh.lit } : null }) }),
  narrative(say) {
    say('full', { title: 'A full bucket', caption: 'Five tokens are ready to spend.' });
    say('lit', { title: 'Look at the count', caption: 'The highlighted row is what the next request spends.', shown: { lit: 'Tokens' } });
  },
});
```

A hand-written `Scene` class gives the same types through initialized fields: `override state: Tokens = { tokens: 5, rejected: [] }` and `override shown = { lit: null as string | null }`. A plain `Scene` starts with empty fields.

- Initialize required fields before the first frame. With settings use `model: options => start(Number(options.disks))`. Rayner validates the model and presentation as JSON before handing frame zero to the sink.
- A scene whose state changes shape by chapter types it honestly: a union of the shapes (a discriminant such as `chapter`, or keys only one shape has), or one record whose per-chapter parts are optional. A draw of one chapter narrows with a check of its own, or with `having(state, ...keys)` from `rayner/model`, which returns the state typed as the shapes that hold those keys (optional parts made present) and throws a `TypeError` for a state that lacks one. The same works for an optional part of what is shown: `having(sh, 'flow').flow`. `rayner check` draws every view from other steps' states and counts a draw that throws on a state of another shape as one that reads its state ([checks](#checks)), so a narrowing that throws is what it expects.
- A machine's state type is the scene's model type. A machine that drives one chapter of a union narrows in `next` and in its transitions: `next: (st, e) => roundNext(having(st, 'pick'), e)`.
- Start with `narrative(say) { … }`. For a non-empty record of named strings, numbers or booleans, omit `draw` and the stage makes a card with one row per field in JavaScript enumeration order. Consecutive cards on the same path share a width and top edge. Keep fields in order and append new rows below them to leave existing values in place. Field names and text values must contain visible text. When a card would run past the stage, the stage wraps long text values at spaces. The recorded field and its description stay whole. If a word cannot fit or the wrapped card needs too many lines, split the step or supply `draw(state, context)`. Supply `draw` for arrays, nested data or a different layout. Both paths use the same recorded local input, redraw checks and description machinery. The [sorting tutorial](TUTORIAL.md) shows the default.
- For one continuous picture, put `draw(state, context, shown)` on the first step or on `explain`. Omit `draw` on later steps to keep the picture. Initialize the model on the scene. Each step can replace `state`, `shown` or both. Missing fields keep their previous values. The trace records the model in `before` and `after`. A shared `describe(state)` can put geometry into words. [Example](OVERVIEW.md#state-presentation-and-a-picture)
- To [change one assumption](VIEWS.md#change-one-assumption) with shared drawings, supply `change` in place of `state`. It replaces the specified top-level fields in the preceding model. The fields must exist and have defined JSON values. A supplied `runTime` animates just those fields linearly and requires numeric endpoints. Use this only where intermediate values make sense. Each step chooses one of `state`, `change`, `stateAt` or a guided move. A step can also change `shown` before the move to direct attention.
- `this.observe(read)` in a narrative returns a function of one JSON input. Keep it and call it from every representation that needs the reading. Use a pure synchronous calculation and treat its input and output as immutable JSON. Rayner retains one result per function returned. For a record it tracks the top-level fields read on the last call. Reading a nested field depends on the whole parent field. Enumerating keys, passing an array or using a primitive depends on the entire value. A check redraws from fresh readings.
- In `opening`, a key ending in `:` matches the parts with that prefix across pictures. A literal key takes precedence. Use unique keys such as `sun:street`, `sun:plan` and `sun:plot`. Each mark keeps its own position and identity. A group with no matches raises an error.
- For [motion on a physical clock](VIEWS.md#one-clock-several-pictures), a step with shared drawings may give `stateAt(t)` in place of `state`. It returns the whole model at normalized time `t` (0 through 1). The optional step `runTime` is a positive finite duration in seconds, default 1. Use a pure function and keep the drawing structure stable. The endpoint becomes the state for the next step. A timed step cannot also specify an event or run in an event sequence.
- Put `events` and `next` on a model to define the rules. Use `send` for the moves the narrative should play. To compare outcomes, expose a setting with the cases you want to show.
- With `events`, `next` and `draw`, a step can supply [`words(stops)`](MACHINES.md#comparing-two-moments) in place of its text (`title`, `caption`, optional `line`, `audio`, `predict` and `kind`). Keep `id`, `send`, `live` and `opening` on the step. If the moves come from a separate list, a single `words` in the options can return the text for every ID instead. Both `words` and `draw(state, context, shown, stops)` can read the immutable model after any named step, including a later one. Playback uses those results in order.
- Use `StagedStep<T>` for a reusable illustration with a drawing and an optional heading line. A local `example` has its own type and never changes the model. The trace records that example in `StepRecord.state`. The fields `before` and `after` keep the persistent model type. A snapshot supplied as `state` always advances that model, including when the step carries its own drawing. Keep illustrations and snapshots in separate lists.
- Type a helper a draw calls with the model type, not `SceneState`: an interface is not assignable to a JSON record.
- Declare a [setting](#settings) once. The model and narrative receive its selected value, including when a reader opens a saved link.
- [Choose the drawings, the model change and the emphasis](VIEWS.md#changing-what-is-shown).

### Lettering on request

Requests for Arabic (`Arab`), Devanagari (`Deva`), Hebrew (`Hebr`), Chinese (`Hani`), replacement `faces`, `styles` (real bold and italic) or `math: true` use the [outline snapshot workflow](LETTERING.md). That guide covers setup, the font registry, bold and italic, shaping and bidi limits, maths, and refreshing snapshots.

Plain Latin Extended (`Latn`), Greek (`Grek`) and Cyrillic (`Cyrl`) requests use the subset workflow below; only the requesting page carries the additional lettering:

```ts
import type { ExplainerMeta } from 'rayner/explain';

static meta = { id: 'alphabet', title: 'Αλφάβητο', lettering: { scripts: ['Grek'] } } satisfies ExplainerMeta;
```

- `scripts` takes ISO 15924 codes: `Latn` (Latin Extended-A, -B and Additional, U+0100–024F and U+1E00–1EFF), `Grek` (U+0370–03FF and U+1F00–1FFF) and `Cyrl` (U+0400–052F). These scripts need no shaping beyond what the shaper already does for Latin. Adding a registered script outside this group, `faces`, `styles` or `math` selects the outline workflow instead. Unknown codes and keys fail validation.
- The build runs every scenario once with Inter's and JetBrains Mono's own letters in those scripts (`vendor/lettering/`, the same releases as the embedded faces, made by `npm run fonts:lettering`). It records which letters each face drew, on stage. It keeps only the letters of the requested scripts, and cuts each face to them with fonttools' subsetter. The page embeds the cuts in its script as SFNT, which the build converts from the committed WOFF2 so the page's shaper needs no Brotli decoder, and puts them in place before the player draws.
- A requested face joins its family's chain after the embedded face and before the Noto fallbacks, so everything the embedded faces draw looks as it did. Code tries JetBrains Mono's cut, then Inter's: JetBrains Mono has no ῶ, so code draws it in Inter.
- The cuts are pinned beside the scene in `scene.lettering.json`, keyed by the source face's hash and the letters. A build reuses them. When the letters change it cuts again, which needs `pip install fonttools brotli` (or `PYFTSUBSET` set to the path of `pyftsubset`). Commit the file with the scene.
- A letter outside the request still fails every command, as before. So does a combining mark after a letter the embedded faces draw: write the precomposed letter.
- A lettered page's receipt and its `check` report have a `lettering` entry: the scripts and, for each cut, its source, letter count, WOFF2 bytes and SHA-256, plus `pageBytes`, the base64 SFNT the page carries. The Greek test fixture's two cuts hold 13 and 8 letters in 4,936 bytes of WOFF2, which the page carries as 12,620 bytes of base64.
- A scene names only the `LetteringRequest` type, what `meta.lettering` takes, from `rayner`. Putting a page's cuts in place, and recording which letters each face drew, are internal to the build and the page.
- An explainer that asks for nothing carries no lettering code: the build leaves the optional lettering exports out of its bundle. `test/lettering.test.ts` checks that, lettering isolation and glyph coverage.
- The subset workflow does not replace faces, shape complex scripts or draw real bold and italic. For those requests and typeset maths, use the [outline workflow](LETTERING.md#supported-requests): `faces` (such as `eb-garamond` for the pen-and-ink style), `styles: ['bold', 'italic']` with `Text`'s `italic: true` ([bold and italic](LETTERING.md#bold-and-italic)), and `math`. Neither workflow implicitly selects a diagram style's font. [Supported requests](LETTERING.md#supported-requests) says which licences an embedded face may have; its notice joins the page's licence block automatically.

### Maths

An explainer that sets formulas asks for `math: true` in `meta.lettering`, and draws each one with `MathTex`. In an `explain()` explanation, put `lettering: { math: true }` in `meta`; [float-sum](https://github.com/adewale/rayner/blob/main/scenes/explainers/float-sum/scene.ts) then sets its formulas through the specialist `studio()` hook. The smallest complete example uses the engine's class form:

```ts
import { Scene, MathTex } from 'rayner';
import { stage } from 'rayner/testing';

export default class Roots extends Scene {
  static meta = { id: 'roots', title: 'The quadratic formula', lettering: { math: true } };
  override async construct() {
    const s = stage(this);
    await this.step('formula', { title: 'Two roots', caption: 'Both roots of a quadratic, from its three coefficients.' });
    const roots = new MathTex('x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}', { display: true, fontSize: 0.6, color: s.look.ink });
    await s.action({ add: roots, describe: 'x equals minus b, plus or minus the square root of b squared minus 4 a c, all over 2 a.' });
  }
}
```

```sh
export RAYNER_MATH_FONT=/path/to/latinmodern-math.otf   # Latin Modern Math 1.959, from CTAN
npm run rayner -- snapshots roots.ts                    # typesets each formula once
npm run rayner -- check roots.ts
```

- `MathTex` is a `Text`: it takes `fontSize` (0.4 by default), `color` and the other text options. `display: true` sets display style: limits above and below large operators, full-size fractions.
- `snapshots` typesets each distinct formula once, with `glyph`'s TeX typesetter (`vendor/glyph-math.js`, glyph at `6398654`) on Latin Modern Math. It stores the outlines in `scene.lettering.json`, with a cut of the font to the glyphs drawn, and adds the font's GUST licence to the page's licence block. Capture needs `RAYNER_MATH_FONT` (the file's SHA-256 is checked) and Python with fonttools and brotli ([LETTERING.md](LETTERING.md#capture-check-build)). Commit the file with the scene.
- `check`, `build`, `contact-sheet` draw the stored outlines and run no typesetter, and neither does the page. A formula changed without running `snapshots` fails every command, before anything is drawn, with "new Text(): the lettering snapshot has no run for …; run rayner snapshots". `MathTex` without `math: true` fails too.
- The TeX is `glyph`'s subset: scripts and primes; `\frac \dfrac \tfrac \cfrac \binom`; `\sqrt` and `\sqrt[n]`; `\left \middle \right` and `\big` to `\Bigg`; large operators with `\limits` and `\nolimits`; `\sin`, `\lim` and `\operatorname`; accents, `\widehat \widetilde \overline \underline \overbrace \underbrace`; `\overset \underset \stackrel`; `\text`; Greek; about 125 relations, arrows and binary operators, and `\not`; `\mathbb \mathcal \mathfrak \mathbf \mathit \mathrm \mathsf \mathtt \boldsymbol`; spacing and style commands; `matrix pmatrix bmatrix Bmatrix vmatrix Vmatrix cases`.
- Anything else fails `snapshots` with `glyph`'s error and its offset in the source, for example `new MathTex(): glyph cannot typeset "\\color{red}x": {"tag":"Tex","error":{"tag":"UnknownCommand","name":"\\color","at":0}}`. Not supported: `\color`, `\phantom`, `\substack`, `\pmod`, `align` and the other multi-line environments, line breaking, and right-to-left maths. Latin Modern Math has no lowercase script letters, so `\mathcal{a}` fails as a missing glyph.
- Morphs: a formula's glyphs are not characters of its source, so a `Transform` matched by `'text'` and one matched by `'shapes'` both pair them by shape. Matched by `'text'`, it pairs the longest runs of same-shaped glyphs first, in the order the typesetter lists them (reading order, then fraction bars and radical rules). When a formula grows at the end, every old glyph keeps its place. Glyphs of one shape are interchangeable, whatever their size: swapping `\frac{1}{2}+x^2` to `x^2+\frac{1}{2}` turns the denominator 2 into x's exponent. Inserting `y^2+` into `x^2+\frac{1}{2}` moves x's exponent and its `+` to the new term and grows new ones beside x; the formula still ends right. Match by `'text'` when terms are added or removed: new glyphs grow inside the formula, so it stays one piece for the motion check. Matching by `'shapes'` passes when every glyph is matched, as when terms swap places. When glyphs are added, it grows them from outside the formula's box, and `check` reports the formula jumping, as it does for plain `Text`. `Transform` morphs a whole formula into another.
- A kept formula with no `describe` is described as "1 label.", so say it in words.
- An explainer without maths builds the same page and receipt as before. Each formula costs its outlines. The four-step fixture in `test/lettering/math` stores 7 formulas in a 46 KB snapshot (each outline stored once; 90 KB of runs unpacked), with a 4.5 KB font cut, and its page carries 37 KB of that. Its page is 34 KB larger than the same scene drawn as plain `Text` (9.6 KB gzipped). `test/browser/lettering-math.test.ts` compares the stored outlines with upstream `glyph`'s own results (`test/lettering/glyph-math.json`, made by `tools/oracle/glyph-math.ts`), and in Chromium compares the page's paths with Node's at every step.

## Drawing

What a picture is built from: the style's colours, the phone's opening, cards and code panels, the drawing kit, 3D, direction and regions. The stage harness a test drives is in [the testing reference](TESTING-REFERENCE.md#stage).

### Colours

A palette is the input: four colours (`paper`, `ink`, `accent`, `muted`), a named style's when the stage's `style` option chooses them, the scene's own when its `palette` option gives them, and a diagram's when its snapshot carries them. The look is what a scene draws with: `s.look` derives from the palette the colours that read on its paper, and the stage's own helpers colour from the same look.

| `s.look.` | Colour |
| --- | --- |
| `paper` | The paper, the backdrop's fill |
| `ink` | Text and lines |
| `soft` | Secondary text: ink pulled toward the paper, never below 4.5:1 against it |
| `emphasis` | Emphasis: trails, marks, lit rows and lines, plotted data. The style's accent, or orange for styles whose accent is grey or near-black (hand-drawn, pen-and-ink, blueprint) |
| `good`, `bad` | Outcomes: accepted or passed, rejected or failed |
| `raised`, `rule` | A panel surface one shade off the paper, and a hairline that separates; the colours of the stage's own card and code panels |
| `muted` | The style's faint colour, for guides, axes and tracks that are not read as text |

A colour name means one colour everywhere: a diagram's `d.emphasis` and the engine's `scene.colors.emphasis` (what an outline or plotted data drawn without a colour takes) are the look's `emphasis`. The look is frozen; a stage that adopts its first diagram's palette has a new look from then on, so read `s.look` where a picture is drawn rather than keeping an earlier one.

### The phone's opening, emphasis and review subjects

On stages under 600 px wide, each step opens on a close-up. The reader can [tour the rest of the picture](PUBLISHING.md#controls-and-accessibility). The player skips a pan if an earlier stop already showed that entire area at the same or greater magnification. Three inputs guide framing and review.

`s.opening(...subjects)` names the mobjects a caption compares. Use the keys of visible parts or the objects themselves (`d.root` for a diagram). A second call in the same step replaces the first. A step boundary forgets its subjects, so an unchanged picture under a new caption needs a fresh opening.

For a chart, group the axes with their marks. Name the value that matters in `opening`. Rayner includes the surrounding plot and its units if the comparison still fits at reading size. If space is tight, the named value comes first. With multiple axes in the same group, Rayner leaves the choice to you. Adding a model probe never changes this framing.

The planner measures painted bounds, descendant labels and sibling labels wholly inside the subjects. It opens on the comparison when that fits readably; otherwise it frames the changed artwork. An absent or unpainted subject is an error. For keyed view parts, use `s.opening(...picture.current.family().filter(m => keys.includes(m.key)))`.

`{keep:true}` retains these subjects for later steps until another kept opening replaces them. A step's own opening wins for that step. In a narrative, the same optional `opening` keys work on a local drawing, shared drawings and live steps. Rayner selects the parts across all the drawings after the step’s moves. Omit the keys to frame the whole drawing. See the two street views in [Manhattanhenge](https://github.com/adewale/rayner/blob/main/scenes/explainers/henge/scene.ts).

`{zoom:2}` asks for at least a 2× opening even when the whole picture already reads. The planner clamps it to the subjects' fit and the reader's zoom limit. Combine it with `keep` for a continuing comparison. Reader crops omit neighbouring labels as whole units when their ink would be cut. Whole picture restores every label. Review still requires every teaching subject to be completely painted in an eligible tour stop and rejects partial visible label ink.


Emphasis is what a picture marks: a lit card row or code line, a diff line, a marked, travelled or focused diagram part, a note. A card or code panel built with `lit`, code built with `added`, a diagram picture's marks and a diagram's `notePicture` each say what they emphasise wherever they are drawn. The word for what a mark says is `as` everywhere: `lit: { row, as }`, `lit: { lines, as }`, a diagram mark's `{ color, as }`. A scene that draws its own marks says so where it draws them, with `emphasised(mobject, as)` from `rayner/drawing`, so the mark and its words come from the same state:

```ts
const outline = new SurroundingRectangle(slot); // drawn by the scene's own draw
if (st.full) emphasised(outline, 'outlined: the full slot');
```

 Emphasis counts per step: what a step newly emphasises, compared with the step before it, gives the tour its first stops after the opening, and becomes the review's primary subjects, which the tour must show whole. A step with neither new emphasis nor a declared subject is reviewed on the artwork it changed.

`scene.review.json` declares subjects from the caption's meaning, written without looking at the planner ([reader review](#reader-review)). The review fails when the served page does not show them in the tour, or in the opening when a subject says `opening: true`, so an `opening` call that names the wrong objects is caught by an expectation it did not produce.

### Card and CodeBlock

A card or code panel is a picture of values: it is built once, with what it marks, and never changed in place. One whose values or marks change is drawn by a [view](VIEWS.md) from state, so a redraw from the same state draws the same card, and `rayner check` holds it to that at every step.

| Option | What it does |
| --- | --- |
| `lit` | A card's bar on one row, `{ row, as }`, or a code panel's on zero-based line `i` or lines `[a, b]` inclusive, `{ lines, as }`. `as` is the word the description gives what is lit, such as `'rejected'`; without it a row is "marked" and lines are "focused", in the scene's language. `null` lights nothing |
| `diff`, `added` | Added and removed bars: from lines that start `+ ` or `- `, or `added` for the indices an edit introduced |
| `key` | Key the card or panel and its parts under this name, so it changes in place: an unchanged value or line stays, a changed one fades out as its replacement fades in, and the bar moves. A card's row label is keyed by the row's place, so labels may repeat, and its value with its text; a line is keyed by its text and which occurrence of that text it is, so a line that moves pairs with itself |
| `width`, `fitHeight` | A fixed width, so a panel drawn from state keeps its size as its values or lines change; in a box, shrink code to fit the box's height too |
| `panel: false` | A card with no panel or padding, for values written inside a drawing (`ring-buffer`'s head, tail and length inside its ring; `token-bucket`'s balance) |

Both are native `Group`s and describe themselves wherever they are drawn, a view's current picture included ([views](VIEWS.md#cards-code-annotations-and-notes-from-state)). `describe()` returns those words, a `Description` (`{ what, parts, blank? }`, each part a `DescriptionPart`: `{ name, mark?, dimmed? }`, both types from `rayner/drawing`), for a test: a card's rows by label and value, its lit row with the mark's word; a code panel's lines, the lit, added and removed ones named. The drawing kit builds them: `card(s, rows, options)` and `code(s, lines, options)` from `rayner/drawing` return one in the stage's colours, placed as the stage places it (`at: 'start' | 'end'` and a card's field order follow `s.direction`), for a view's draw. `s.card` and `s.code` build with them and enter the panel, faded in and kept; a test holds the two to the same picture and words. `rayner/drawing` exports `Card` and `CodeBlock`, beside the `card` and `code` that make them, as types only, with `CardRow`, `CardOptions`, `CodeBlockOptions` and `LineMark`, for a view's type (`View<Card>`) or a panel's parts (`card.values` and `card.labels`, each row's value and label `Text` by the row's label; `block.code`): a scene builds one with the kit, never with `new`. Each has its `panel`, the rectangle behind it, and its `bar`, the lit bar; a code panel's `marks` are its added and removed bars, each a `LineMark`, `{ line, kind, mob }`. A card's rows are `CardRow`s: a label and its value, or with `columns` a value per column or one that spans them.

`CodeBlock` is a panel around the engine's `Code` (from `rayner`), which is plain highlighted code text with keyed lines and spans, and no panel or stage colours. Use `Code` itself for `TransformDiff`, a token's span, or a layout of your own; use `code(s, …)` or `s.code` for code on the stage, with a title, a lit bar or diff marks, that describes itself.

```ts
// The lit line is how the code is shown (this.shown, typed { lit?: { lines: number; as: string } | null }), not the model.
this.shown.lit = null;
await s.action({ add: (_st, drawing, sh) => code(drawing, SOURCE, { at: 'main', lit: sh.lit ?? null, key: 'block' }) });
await s.action({ shown: { lit: { lines: 1, as: 'update' } } });
```

In `ical-recurrence`, one edit changes both the stored event and the meeting list. The `s.code` callback compares consecutive versions with `diffLines` and returns `added` alongside the current lines. One `s.action({ state })` updates both pictures.

`columns` lays values side by side under headings, so a phone close-up of one card shows a comparison whole:

```ts
await s.action({ add: (st, drawing) => card(drawing, [['Requests', 'A B C D'], ['Evicted', 'A', 'C'], ['Hits', st.lru, st.mru]], { columns: ['LRU', 'MRU'], width: 6.8, key: 'card' }) });
```

A row gives one value per column, or one value that spans them all (Requests above). The headings sit above the first row with a value per column. `lit` lights the whole row. The description names each value by its row and column, "Hits (MRU): 3". A card's `cells` holds each row's values; its `values` keeps each row's last one. The [LRU/MRU tutorial scene](../scenes/tutorial/lru-mru/scene.ts) uses one.

### Drawing kit

`rayner/drawing` is the one way to draw a picture by hand from state. It holds the measures a picture is laid out in, the stage's colours by role, and the parts explanations keep needing, as ordinary mobjects coloured from a stage's look: a line of words, a labelled box, a label on a plate, a connector, tables, flows, bars, the annotations and the panels; and transitions that play in beats. Nothing in it reads scene state, and only the transitions animate. The Poppy series' visual system ([`scenes/explainers/lib/poppy-kit.ts`](https://github.com/adewale/rayner/blob/main/scenes/explainers/lib/poppy-kit.ts)) is built on it: it takes the kit's measures, `label`, plates, connectors, routes and transitions and adds Poppy's colours and objects. Every function has the same shape:

- the drawing context first, called `s` in the table below. Its `palette` includes the original accent, `look` holds the readable colour roles, `direction` places panels, `lang` supplies their descriptions, and `shaping` selects their glyphs. Pass `shaping: drawing.shaping` when building a native `Text` in the draw;
- then what the picture shows, positionally: its text, rows or items, and what it measures or points at (a callout's target, a dimension's ends, a pin's point);
- then one options object: `at` is where the picture stands, `size` its text size, `key` its address.

Use `stage.drawing` inside a scene, or `drawContext({ palette, direction, lang, shaping })` from `rayner/drawing` to draw a picture on its own. Calling `drawContext()` with no options uses the same Nord palette as the default stage, left-to-right layout, English and the embedded faces. Rayner captures this context and passes it as the second argument on every redraw. If the stage later adopts a diagram’s palette, newly created views can use the new context and existing views keep their original colours. A native view can draw directly from its model and shown inputs.

A function whose parts are keyed (`table`, `stat`, `flow`, `bars`, `legend`, `plate`) requires `key`, so two of one kind on a stage never collide. `tile`, `callout`, `dimension` and `pin` take `key` optionally, and key the composite and its parts (the last column) only when given it. A keyed picture keys its parts under its own key, so a scene addresses a part by key (`find`, matching, a choreography's `c.from`), never by a child index. A single part, `label` or `connector`, takes no `key`: it and any mobject a scene draws itself is keyed with `keyed(m, key)` from `rayner`, the one way to key a part, which returns `m`. `m.key` is read-only, and an empty key is refused with a `RangeError`.

```ts
import { MARGIN, TYPE, connector, keyedParts, label, tile } from 'rayner/drawing';

await s.action({ add: (st, drawing) => {
  const parts = keyedParts();
  parts.add(label(drawing, 'Newest first', { at: [MARGIN.left, 2], color: drawing.look.soft, align: 'start' }), 'heading');
  st.slots.forEach((item, i) => parts.add(tile(drawing, item, { at: [-4 + 2.6 * i, 0.4], width: 2, raised: true, size: TYPE.small, key: `slot:${item}`, active: item === st.used }).children));
  parts.add(connector(drawing, [[-5.3, -0.8], [5.3, -0.8]]), 'shelf');
  parts.add(label(drawing, st.verdict, { at: [0, -2.2], size: TYPE.title, bold: true }), 'verdict');
  return parts.group();
} });
```

Each slot is keyed by its item, so Rayner slides an item to its new slot instead of fading it.

**Measures.** Every size is a scene unit, on the 16 × 9 stage.

| Name | Value | Use |
| --- | --- | --- |
| `TYPE` | `{ small: 0.56, label: 0.64, title: 0.8, display: 1.6 }` | The four type sizes. `small` is for nearly every word; `title` (bold) for the one phrase a picture is about; `display` for a number that is the answer. Hierarchy comes from the jump in size and from weight, not from more sizes. `small` is the floor: 12.5 CSS px on a 358 px phone stage, above the 12 px `rayner review` requires there. `label()` refuses anything smaller; a fact that does not fit at it goes into the caption or the description |
| `STROKE` | `{ hair: 0.035, fine: 0.06, line: 0.1, bold: 0.16 }` | Rules; outlines of objects; idle lines; the line in use |
| `RADIUS` | `{ sharp: 0.05, small: 0.08, panel: 0.16, round: 0.26 }` | Corner radii |
| `SPACE` | `{ xs: 0.14, s: 0.28, m: 0.42, l: 0.7, xl: 1.12 }` | Spacing, in multiples of 0.14: related things `xs` to `s` apart, separate groups `l` to `xl` |
| `MARGIN` | `{ left: -7.65, right: 7.65, top: 4.15, bottom: -4.15 }` | Where text may go on a stage with `heading: false`; with a heading, lay text into `regionBox('main')` |
| `PLATE_HEIGHT` | 0.84 | The height of a plate or a raised tile around one line of `TYPE.small` or `TYPE.label` |

**Colours by role.** Read the [look](#colours) from the drawing context. Use `drawing.look.ink` for text and active lines, `soft` for secondary text and `muted` for idle lines. Use `paper` for the background and opaque plates, `raised` for panel surfaces and `rule` for separators. Mark the focus with `emphasis`. Reserve `good` and `bad` for outcomes the caption identifies as accepted or refused.

**The parts.**

| Function | Draws | Keyed parts |
| --- | --- | --- |
| `keyedParts()` | Returns a `Parts` collector. Add parts in paint order. `parts.add(m, key)` names and returns one part. `parts.add(list)` uses each item’s existing key. Missing and duplicate keys fail at the call. `parts.group()` returns the assembled picture. | |
| `emphasised(m, as)` | Marks `m` as emphasis, `as` the words for what it shows (`'outlined: the full slot'`), so the phone's tour and the descriptions find the mark where it is drawn; `null` takes the mark off. Returns `m` ([emphasis](#the-phones-opening-emphasis-and-review-subjects)) | |
| `described(m, self => description)` | Gives `m` a [`Description`](#card-and-codeblock) for the whole component and returns `m`. Supply its `what` and its `parts` in reading order. Read mutable fields and children through `self` so each copy reports what it shows | |
| `label(s, text, { at, size, color, bold, mono, align })` | One line of words, the way a scene draws words: `text` (a string or a number) in the stage's ink unless given a `color`, in Inter or, with `mono`, JetBrains Mono, bold with `bold`, at `size` units (default `TYPE.small`; use `TYPE`'s sizes). `at` is the middle, start or end of the line (`align`: `'middle'`, the default, `'start'` or `'end'`) at its vertical centre. A size under `TYPE.small` is a `RangeError`, whatever the picture's close-ups would show. Returns an unkeyed `Text` whose `width()` is its measured width; key it with `keyed()`. `LabelOptions` names its options | |
| `tile(s, text, { at, width, height, active, bad, raised, size, mono, radius, key })` | A labelled box centred at `at`. On the paper: outlined soft, emphasised when `active`, red, words too, when `bad`. With `raised`, a structure's body: filled in the `raised` tone with an `idle` outline at `STROKE.fine`, or, when `active`, an `ink` outline at `STROKE.bold` and bold words, its corners rounded by `RADIUS.small`. As wide as its label plus `SPACE.m` each side unless given a `width`; `PLATE_HEIGHT` tall unless given a `height`; `radius` rounds the corners | `key:box`, `key:label` |
| `plate(s, text, { at, key, padding, size, color, bold, mono, align })` | A label on an opaque plate of the ground's colour, so a line behind it is hidden where the words sit, as a transit map sets a line's name on the line. `at` and `align` place the words as `label` does, but from their start unless `align` says otherwise; `padding` (default 0.18) is the plate's margin each side. Returns the two parts as a list | `key:plate`, `key:label` |
| `connector(s, points, { active, color, strokeWidth, radius })` | An open route through two or more corner points, each corner rounded by up to `radius` (default 0.22): `idle` at `STROKE.line`, or `ink` at `STROKE.bold` when `active`. It is a `Line`, so `rayner check` treats it as a connector and fails one that crosses a label. Key it with `keyed()` | |
| `route(first, ...rest)` | A `Line` through the points, for a token to travel (`c.travel`, `flight`, `pass`); repeated points are dropped, and fewer than two distinct points is a `RangeError` | |
| `table(s, headers, rows, { key, columns, at, gap, size })` | Bold headers over rows; text columns start-aligned, numeric ones end-aligned, a rule spanning exactly the columns. `columns`, a `TableColumns`, is column centres, `{ left, right }` to spread the measured columns between two edges, or `{ left, gap }` to set them a gap apart; `at`'s x shifts them and its y is the header row's; the group's box is the table's measured extent. A row is an array of cells, each a `TableCell` (a string or a number), or a `TableRow`, `{ key, cells }` | below |
| `stat(s, title, value, { at, key })` | A title over a large value | `key:title`, `key:value` |
| `flow(s, names, { at, key })` | Named steps in boxes of one size, on a row centred at `at`, joined by arrows; long names wrap | each box `key:i` (`key:i:box`, `key:i:label`, a wrapped name's lines `key:i:label:j`), the arrow into it `key:i:arrow` |
| `bars(s, rows, maximum, { at, key })` | Bars on one scale with aligned starts; `at` is the first row's centre line, its x shifting the layout (at 0 the bars start at x = −4). Each row is `{ label, value, display }`. A `RangeError` refuses a `maximum` that is not a finite number above 0, and a `value` that is not from 0 to `maximum` | `key:i:label`, `key:i:track`, `key:i:bar`, `key:i:value` |
| `callout(s, target, text, { side, gap, color, size, key })` | Words beside a point, box or mobject with a leader line, on the stage's paper; `side` is a `Side` from `rayner/drawing`, as a diagram note's is. Described by its words | `key:line`, `key:dot`, `key:backing`, `key:text` |
| `dimension(s, a, b, label, { offset, color, size, key })` | A dimension line from `a` to `b` with ticks, arrowheads and `label`, set off by `offset`, in the look's emphasis. Describes itself, “A dimension line marked …” | `key:extension:start`, `key:extension:end`, `key:line`, `key:arrow:start`, `key:arrow:end`, `key:backing`, `key:text` |
| `pin(s, point, { label, color, size, side, key })` | A pin stuck in at `point`, with an optional label to the head's `side` (`'right'` by default, or `'left'`). Describes itself, “A pin marked …”. `great-circle` pins its two cities on the globe | `key:needle`, `key:head`, `key:label` |
| `legend(s, items, { at, size, stack, gap, key })` | Swatches with words: each item, a `LegendItem` `{ label, fill?, stroke?, dashed?, name? }`, is a filled square, a short line or an outlined square (`fill: 'none'`), then its label in the look's ink. Entries stack in a column (`stack: 'column'`, the default) or sit in a row (`'row'`), the first starting at `at`. An empty list, a repeated label, an entry with no words or with no swatch is refused. Describes itself as its pairs, “Key: purple fill, cat’s bits; dashed blue line, the browser”, naming each colour by its nearest plain name or the item's `name`, so a caption's colour word is said on the stage (`bloom-filter`, `wcag-map`) | each entry `key:<label>`, its swatch `key:<label>:swatch` and words `key:<label>:text` |
| `card(s, rows, { at, align, width, title, columns, size, direction, lit, key, panel })` | `s.card`'s picture: labelled values on a panel, for a view's draw ([card and code](#card-and-codeblock)). `at: 'start' \| 'end'` and the field order follow the stage's direction. Describes itself, its lit row with its word | |
| `code(s, lines, { at, align, size, title, diff, added, lit, width, fitHeight, key })` | `s.code`'s picture: code on a panel, one string per line. `at: 'start' \| 'end'` follows the stage's direction. Describes itself, its lit, added and removed lines with their words | |

**Keyed cells.** A table keys every part, so the same row in two pictures is the same part and a keyed morph (a view's `sync()`, which matches by key) or a transition's `t.choreograph(view)` keeps it wherever it moves:

| Part | Key |
| --- | --- |
| The table | `key` |
| The header row; one header | `key:head`; `key:head:<header>` |
| A row; one cell | `key:<row>`; `key:<row>:<header>` |
| The rule under the headers | `key:rule` |

A column is named by its header. A row is named by its own `key` when given as `{ key, cells }`, or by its index when given as a bare array, so give rows keys whenever they can move, appear or disappear: a row keyed by index pairs with whichever row ends up in its place. Two rows with one key, a row keyed `head` or `rule`, and two columns with one header are refused with an error naming the table and the key. A row is one keyed part with its cells inside it, so `t.choreograph(view)` (which addresses a picture's outermost keyed parts) moves whole rows, while a keyed morph pairs each cell by its own key.

```ts
const rows = dict.entries.map((e, i) => ({ key: `e${i}`, cells: [i, e.key ?? '–', e.value ?? '–'] }));
table(s, ['Entry', 'Key', 'Value'], rows, { key: 'dict-entries' }); // dict-entries:e0:Key is entry 0's key, in every picture
```

Use `parts.add(plate(...))` for a list of keyed parts. A keyed tile groups its box and label. Use `parts.add(tile(...).children)` to move the box and replace the label independently, or `parts.add(tile(...), key)` to move the whole tile. A [choreography](MACHINES.md) addresses the outermost keyed parts.

#### Transitions in beats

In a [machine's transition](MACHINES.md), given the choreography `c = t.choreograph(view)`:

| Function | Plays |
| --- | --- |
| `beats(c, flight, { fresh, then, lead })` | A `Succession` in beats. First, words that change and every `fresh` part (by key prefix: a prefix ending in `:` matches keys that start with it, any other the key itself and keys under it) go, while the `lead` parts change, as the line a request takes lights before its token sets off. Then `flight()`, a function returning the `Beat`s of whatever travels, plays. Then the `then` parts come in, and last the new words come while every other part settles (`c.rest()`). Words are replaced, never morphed glyph by glyph. Each option is a list of keys, empty by default |
| `flight(c, key, via, { appear, move, leave, scale })` | For `beats`: a copy of the target's part `key` appears at the first point of `via`, travels through the rest to where the part rests, and gives way to the part itself. A `Group` cannot `enter` from another part, so this is how a token moves. Timings are in seconds (a `FlightTiming`); `scale` shrinks the travelling copy |
| `pass(c, id, token, via, { appear, move, leave })` | Three `Beat`s of a token that neither picture keeps: it appears at the first point, travels, and fades at the last. `id` must be a key neither picture uses |
| `carry(c, id, from, via, { token, to, appear, move, leave })` | Three beats for transferring the unique object keyed `from`. Takeoff retires the source while its travelling representation appears at the source centre. Supply intermediate waypoints in `via`. With a destination key `to`, the traveller finishes at its centre and hands off to its entering representation. Otherwise the last waypoint is the drop-off and the caller controls any later return. The travel representation defaults to the source drawing |

```ts
transition: {
  send: (t) => {
    const c = t.choreograph(world);  // the token flies from the sender; the lane it takes lights first
    return beats(c, flight(c, 'token', [[-6, 0]]), { fresh: ['token'], lead: ['lane:'] });
  },
},
```

The collection's scenes import the same functions through `explain/drawing.ts`.

### 3D: `seenFrom(model, viewpoint)`

`rayner/geo`, an opt-in entry point beside the drawing kit, draws 3D. `seenFrom` draws a 3D model through a viewpoint as ordinary keyed 2D mobjects. There is no second renderer: the result is a Group of paths and dots like any other picture, and the same model and viewpoint always draw the same picture.

```ts
import { seenFrom, latLon, circleOn } from 'rayner/geo';
import type { Model3D } from 'rayner/geo';

const model: Model3D = {
  body: { radius: 1, fill: '#eef5fb', stroke: '#59636e' },        // the sphere every part is seen against
  parts: [
    { kind: 'path', key: 'equator', lines: [circleOn([0, 0, 1], 90)], closed: true, color: '#59636e', hidden: 'dashed' },
    { kind: 'point', key: 'city:LHR', at: latLon(51.47, -0.45), color: '#1f2328' },
  ],
};
const globe = seenFrom(model, { kind: 'orthographic', yaw: -30, pitch: 40 }, { at: [0, 0], scale: 3 });
```

- **The model** is plain JSON: a `body` (the sphere, centred at the origin) and `parts`, each a `point`, a `path` (polylines drawn as one stroke) or a `face` (rings filled even-odd). A model point is a `Vec3`, `[x, y, z]`: x points to latitude 0, longitude 0, y to 90° E and z to the north pole. `latLon(lat, lon, r?)`, `greatArc(a, b, step?)` and `circleOn(pole, angle, r?)` (90° is a great circle) make points on the sphere, and `toLatLon(p)` gives a point's latitude and longitude back in degrees. Type a model `Model3D`, so each part's `kind` stays a literal: its `body` is a `Body` (`radius`, `fill`, `stroke`) and each part a `Part`, a `PointPart`, `PathPart` or `FacePart`, which a helper that builds parts returns.
- **The viewpoint** (type `Viewpoint`) is plain JSON state, `{ kind, yaw, pitch }`: the longitude and latitude that face the viewer, north up. `orthographic` looks from far away; `perspective` from `distance` radii (default 3); `gnomonic` from the sphere's centre onto the plane touching it at (pitch, yaw), out to `limit` degrees; `mercator` unrolls the sphere with `yaw` as the central meridian and clips to `window` (scene units) and `limit` degrees of latitude. The maps draw only parts that lie on the sphere, and no body, so a globe and its flat maps are drawn from one model.
- **Depth is an explicit order**, not a sort: far pieces (what the body hides), then the body, then the near surface (faces, paths, points), then what stands off the sphere on the near side. On a convex body nothing on the near surface can hide anything else there, so the order never depends on the viewpoint. A part's far piece is culled (`hidden: 'cull'`, the default; the option's type is `Hidden`), dashed and dimmed (`'dashed'`, for a translucent body) or drawn in its own style before the body (`'behind'`, for a part that sticks out past the limb). A point is always a Dot, transparent where it is out of sight.
- **Pieces are stable**: each part gives the same pieces at every viewpoint (its near piece keyed `key`, its far piece `key:hidden`), so a view's tween can redraw the picture frame by frame with `become`. A camera move is a tween of the viewpoint in the state, drawing `seenFrom(model, viewpoint(t))`; `between(a, b, t)` interpolates two viewpoints of one kind, turning yaw the short way. Frames stay a pure function of time, so a seek reaches the frame a full play shows.
- **`project(p, viewpoint, radius?, options?)`** returns where a point lands and whether it is seen, for a label beside a part.
- **`seenPictures(m)`** returns the seenFrom drawings in `m`'s family, outermost first. Each is a `SeenDrawing`, the type `seenFrom` returns, which `rayner/geo` exports. Each carries `seenPicture`, a `SeenPicture` (`{ viewpoint, radius, at, scale, window? }`, what it was drawn from), and each piece in it `seen`, a `SeenPiece` (`{ part, layer, surface, lines, shown }`, its part's key, its `Layer` of `'far'`, `'body'`, `'surface'` or `'above'`, and the model lines it draws), which `depthOrder` checks and a test reads (`henge` finds the part of a day's path behind the dome).
- **`depthOrder(picture)`** returns `true` when every seenFrom drawing in `picture` keeps the order (layers far, body, near; every far point hidden and every near point seen, from the viewpoint the drawing records; each piece drawn where that viewpoint puts it), a message naming the first part out of order, or `undefined` when there is no such drawing. Pass the whole scene or an individual drawing. Write `this.addInvariant('Depth order', depthOrder)` to check every drawing on every frame. It rejects a picture whose viewpoint changed without a redraw, and a turn drawn by morphing between two endpoint pictures, which draws parts on their way behind the globe across its face (`test/seen-from.test.ts`). Turn the viewpoint with a view's tween, and change kind (map to globe) by clearing and entering.

The great-circle explainer draws Mercator's map, the globe and the gnomonic map from one model, and turns the globe until the route is seen edge-on. Its timed steps use `stateAt(t)` to vary the viewpoint while keeping both pins fixed on the globe. The henge explainer puts two real places on a globe with `latLon` (the Tudor City overpass on 42nd Street, and Randolph Street in Chicago), carries each street on along the ground with `greatArc` to the ring `circleOn` draws a quarter-turn away, where the Sun stands overhead at the place's half Sun, and faces the globe at the middle of that arc with `toLatLon`. From each place it looks down the street from the sky's centre (gnomonic), the Sun's disc a `circleOn` face drawn true size where its ephemeris puts it on each evening. It draws the place's idealised sky as a sphere too: from outside (orthographic) with each day's path a small circle about the celestial pole, turned through the year by varying orbital longitude in `stateAt(t)`; and from its centre (gnomonic), where the horizon and the street's vertical circle stay straight, lowering the gaze from the sky to the street by changing the pitch. A view from the centre draws the sphere as a map does, so a scene that wants a camera's left and right mirrors its model for that view. A face as large as a hemisphere is cut by the limb at two nearly opposite points, where the arc seenFrom draws between them strays off the limb; henge draws its ground and Earth's night side as eight sectors, rim to centre.

### Spatial direction

```ts
import { explain } from 'rayner/explain';
import { card } from 'rayner/drawing';

export default explain({
  direction: 'rtl',
  model: () => ({ count: 123 }),
  draw: ({ count }, s) => ({
    first: card(s, [['Count', count]], { at: 'start' }),
    second: card(s, [['Count', count]], { at: 'end', direction: 'ltr' }),
  }),
  narrative(say) {
    say('both', { title: 'Two card orders', caption: 'The first card sits at the start of an RTL stage.' });
  },
});
```

In an RTL stage, the first card goes on the right, with its label on the right and its value on the left. The second goes on the left, where its override puts the label on the left and the value on the right. Values such as `123` retain their digit order. Titles follow the label's edge; rows retain their authored top-to-bottom order. Updates and marks keep those positions. A card or code panel a view draws with the kit's `card(s, …)` or `code(s, …)` is placed and laid out the same way, so it follows the stage's direction too.

Stage direction controls spatial placement separately from paragraph shaping. A Hebrew or Arabic paragraph can read right to left in an LTR card. A code panel placed at `start` moves with the region, while its code keeps its source order. Set Mermaid graph flow in its source (`graph RL`, for example); stage direction never rewrites or mirrors a diagram. [Its test](https://github.com/adewale/rayner/blob/main/test/layout-direction.test.ts) checks the painted ink of both card orders against a retained fixture; the fixture predates `explain()`, so copy the example above rather than the fixture.

### Regions

Stage coordinates are 16 × 9 with the origin at the centre and y up. The heading sits at y = 3.8 (3.98 with a line, which sits under it); content belongs below y = 3.25, and `check` fails text that runs into the heading's number or line. Panel `at` accepts a region, point `[x, y]` or box `[minX, minY, maxX, maxY]`; diagram `box` accepts a region or box. A `Region` is one of the names below; a `StageRegion` adds `start` and `end`.

| Region | Box |
| --- | --- |
| `full` | `[-7.55, -4.25, 7.55, 3.25]` |
| `left`, `right` | the halves of `full` |
| `start`, `end` | Stage helper aliases for `left`/`right` in LTR; `right`/`left` in RTL |
| `main`, `side` | about two thirds left and one third right: a diagram beside a card or code |
| `top` | `[-7.55, -0.35, 7.55, 3.25]` |
| `bottom` | `[-7.55, -4.25, 7.55, -0.65]` |

`regionBox(region)` returns a fresh copy of a region's box, `regionBox(box)` a fresh copy of a box (a `Box`, `[x0, y0, x1, y1]`), and `regionBox(region, { left, right, top, bottom })` one with those edges moved, from a region or a box: `regionBox('top', { bottom: 1 })` is a shorter top, `regionBox('full', { left: -2.75 })` a column on the right.

Logical aliases work in `s.card` and `s.code` placement, `s.show`'s box and `s.carry`'s destination. The exported `StageRegion` type includes them. `regionBox`, direct panel constructors and physical names such as `left`, `right`, `main` and `side` keep fixed coordinates. Numeric points and boxes also stay fixed. A card's own direction override changes its fields; the stage's direction still resolves its region. `Text.anchor: 'start'` remains the physical left edge of its advance box.

## Diagrams

### A diagram in a step

Declare each Mermaid source by name in `explain({ diagrams })`, and draw it from any picture with the drawing context's `diagram(name, picture)`:

```ts
export default explain({
  diagrams: { breaker: 'stateDiagram-v2\n  Closed --> Open: trips\n  Open --> HalfOpen: timeout over\n  HalfOpen --> Closed: trial succeeds' },
  model: () => ({ phase: 'Closed' }),
  draw: (state, drawing) => ({ states: drawing.diagram('breaker', { marks: [state.phase] }) }),
  narrative(say) {
    say('closed', { title: 'Closed', caption: 'Requests reach the service.' });
    say('open', { state: { phase: 'Open' }, title: 'Open', caption: 'The breaker turns requests away.' });
  },
});
```

- A declared diagram is its source, or a `DeclaredDiagram`, `{ source, style?, lettering?, box? }`. `box` is the region or box it is laid out in, by default the whole stage under the heading. A diagram that names no `style` takes the stage's, so the two share one paper.
- `drawing.diagram(name, { marks, notes, dim, prefix })` returns the whole diagram as [`d.picture`](#diagrams) draws it. Its argument is a `DeclaredPicture`: `marks` is a list of part ids, each marked in the look's emphasis, or the map of ids to colours that `d.picture` takes; `notes`, `dim` and `prefix` are `d.picture`'s. The picture carries the diagram's keys, so marks that change between steps change in place, and it describes itself, marks included ("State diagram: 3 states, 4 transitions. Marked: Open").
- A part's id is the name the source gives it (`Closed`, `HalfOpen`). An id the diagram does not have is refused, with the ids it has.
- `rayner snapshots <scene>` or `rayner preview <scene>` captures declared diagrams into `scene.snapshots/` with the [diagram add-on](#add-ons). `check`, `build` and `review` draw from those files and need no add-on. Commit the folder.
- `rayner init --diagram <directory>` writes a working example: a circuit breaker whose state diagram marks the model's state.

### A diagram on the stage

The stage's own diagram calls, which build a diagram in, walk it and enlarge it, are part of the [engine testing reference](TESTING-REFERENCE.md#stage):

```ts
const d = await s.show({ source: 'graph LR\nA --> B', style: 'nord' }, { box: 'main', build: 'frame' });
```

The diagram spec accepts `lettering: 'natural'` to measure the active requested faces before layout and preserve label proportions. Without it, labels fit the captured widths. Natural capture uses Agentic Mermaid's public host-measurement hook; the snapshot records the font and measurement identity. Refresh with `rayner snapshots scene.ts` after changing the face, requested cuts or measurement inputs. [Diagram measurements](LETTERING.md#diagram-measurements) covers setup and compatibility.

**Building a source.** `mermaid` from `rayner/drawing` builds the parts of a source the collection kept writing by hand, and refuses at the line that builds it what capture would refuse later:

```ts
import { mermaid } from 'rayner/drawing';
const source = mermaid.pie(slices.filter((s) => s.value > 0), {
  title: 'One page of int rows', showData: true,
  config: { pie: { textPosition: 0.72 }, themeVariables: { pie1: '#d9480f' } },
});
```

`mermaid.frontMatter(config)` writes the `---` block with its `config:` (strings YAML would misread, such as a colour's `#`, are single-quoted), for any family, each value a `FrontMatterValue` (a string, a finite number, a boolean, or a map of them); `mermaid.pie(slices, { title, showData, config })` writes a pie, each slice a `PieSlice`, `{ label, value }`, and its options a `PieOptions`. A slice that is zero, negative or not finite, a repeated or quoted label, an empty title and an empty config map are refused with the value named. Mermaid draws no zero slice, so a model that can produce one filters it out first, as `pg-page` does; `ext4-space`, `gtfs`, `quotient-familial`, `tailwind-gamut` and `traffic-policy` build their front matter this way.

`s.show` builds the diagram in: its scaffolding, then with `build: 'all'` (the default) the rest in reading order, `runTime` per reveal (0.65 s by default). `build: 'frame'` draws only the scaffolding (axes, lanes, lifelines) so the story can arrive with `reveal`.

`reveal`, `walk`, `enlarge`, `morph` and `hide` are [actions](TESTING-REFERENCE.md#actions): await one, or play it with others. `morph` reads the next diagram's layout when it is called, and a `play()` waits for that.

A specialist can measure a detached diagram before drawing it. `await Diagram.measure(scene, spec, { box })` is the diagram `s.show` would build, laid out from the scene's snapshots but not yet on stage (`pen-and-pencil` reads its marks this way). Its `.picture()` includes all prepared parts. Font Metrics uses the same measurement for its diagram and its state. A tool that binds snapshots itself passes a `DiagramResolver`, which lays out a spec as its snapshot, to `describeExplainer`'s `snapshots`.

| Method | What it does |
| --- | --- |
| `d.reveal(n \| ids \| 'rest')` | Bring in the next `n` parts in reading order, named parts, or the rest |
| `d.order`, `d.visible` | The top-level parts' ids in reading order, and the set of those revealed so far, both read-only (`readonly string[]`, `ReadonlySet`): `d.reveal(d.order.filter((id) => id !== 'legend' && !d.visible.has(id)))` brings in all but the legend (`quotient-familial`) |
| `d.walk(hops, { parallel, color })` | A token travels real links; `parallel` runs several journeys in one play. To leave the path marked, draw `d.trail(hops)` in the diagram's picture |
| `d.picture(marks, { notes, dim, prefix })` | The diagram copied as it would be drawn with these marks, notes and dimming, for a view to draw from state (`s.diagramView` draws one). `marks` maps a part's id to a colour, or to `{ color, as }` to name the mark in the description; marked parts take the colour and thicker outlines, and labels keep their ink. `notes` are `PictureNote`s, `{ id, text, side?, color?, size? }`, short labels beside parts at a fixed readable size (`side`, a `Side`, is `above`, `below`, `left` or `right`). `dim` lists the parts to keep: everything else fades, but links between kept parts, what a kept group draws inside it, and scaffolding stay, and dimmed parts keep 3:1 contrast with the paper. `prefix` goes before every key, so two pictures of one diagram can share the stage (`agentic-mermaid`). While the picture shows the diagram it is described as the diagram, marks, notes and dimming included, and it says what it marks is emphasis |
| `d.trail(hops, color?)` | The marks a walk's path leaves, said as travelled, for a picture's `marks` |
| `d.notePicture(id, text, { side, color, size, key })` | One note placed as a picture places it, for a view's draw (`exgit`, `fork`); keyed `note:<id>`. While the diagram is on stage the note is described among its parts, and otherwise by itself |
| `d.link(from, to)`, `d.showBy(view)` | A link's id, part and route; and show the diagram by `view`, a view of the scene's own already on stage: the live diagram leaves the stage, and the stage describes the diagram as the view shows it. `s.diagramView` calls it for a view of a `DiagramPicture`; call it yourself for a view whose picture is more than that, as `state-machine`'s keys the whole diagram picture inside a group so its authored transitions morph it as one part |
| `d.presentation` | How the diagram is on the stage now, a `DiagramPresentation`: `{ kind: 'detached' }` before it is built and after `d.hide()` or `s.clear()`, `{ kind: 'live', replaced }` while its live parts are on stage (`replaced` is the view `s.liveDiagram` took it out of, or null), or `{ kind: 'viewed', view }` while a view shows it (`s.diagramView` or `d.showBy`; `s.liveDiagram` hands back). `reveal`, `enlarge` and `morph` move the live parts, so use `await s.liveDiagram(d, () => d.reveal(ids))` to edit and resume the same stage view |
| `d.enlarge(ids \| 'all', { zoom })` | Enlarge parts and their notes inside the diagram's own box (`zoom` above 1 goes closer), leaving what stands beside the box where it is; `'all'` puts the artwork back. The camera does not move: `s.focus` moves it. Enlarged parts are described as focused |
| `d.morph(next, { ops })` | Same-id parts move, arrivals fade in, departures fade out; the walk and enlargement reset. `ops` are Agentic Mermaid's edits, each a `MutationOp` |
| `d.hide()` | Fade the diagram out, or the view that shows it; the diagram is detached, unrevealed and at its home size, and `reveal` can bring parts back |
| `d.get(id)` | A part as a native `Group` |
| `d.shapes(id)`, `d.labels(id)` | A part's own drawn shapes in drawing order (a node's outline, a link's line and arrowhead, a task's bar), without its labels, the plates behind them or the parts it owns; and its own labels, each with the `text` it reads. Address a part's pieces through these, not through `d.get(id).children` (`cert-renewal` places a callout by a task's bar, `pen-and-pencil` reads a period's marks) |
| `d.emphasis` | The diagram's emphasis colour, as the stage's `s.look.emphasis` for its style: what `trail`, notes and walks colour with by default |
| `d.scene`, `d.root`, `d.spec` | The scene the diagram is drawn on; the group that holds the diagram's artwork, which `s.show` puts on the stage, read-only; and the `DiagramSpec` it was drawn from, read-only. Only the diagram's and the stage's calls change how the diagram is presented (`d.presentation`). A scene may take the root, or the view that shows the diagram, off the stage itself, and the stage describes the diagram again once it is back; it may not put the root on the stage while a view shows the diagram, or the view back beside the live diagram it handed over to, which the stage refuses when it next describes the diagram |
| `d.snapshot` | The captured snapshot the diagram is drawn from, a `DiagramSnapshot`, read-only: its `parts`, each with its shapes and text runs, and Agentic Mermaid's `findings`, a `Findings` (`ok` and its `warnings`, each a `Finding`; `agentic-mermaid` reads the verifier's report, `font-metrics` a label's captured run) |
| `d.findings()` | The verifier's warnings, each with the `part` it names |
| `d.describe()` | What a reader is told of the diagram as it is shown now: what it is and how big, then each shown part by its words in reading order, with its emphasis and notes (a `Description`, `{ what, parts, blank? }`, where `blank` lists drawn parts with no words). The stage's description and `describeExplainer`'s `picture` use it |

- Parts have semantic ids. Graph nodes use their Mermaid id. A bare name also finds a sequence participant (`actor:A`), a class (`class:Name`), an ER entity (`entity:Name`), or an architecture service, junction or group. Other ids look like `edge:A->B#0`, `bar:0:Jan` or `message:A->B#0`; read `d.parts` or the snapshot to find them.
- Reading order: graphs read nodes with their outgoing links, sequence messages keep source order and carry a token, git commits read left to right, bars grow from the baseline. Scaffolding builds first. Labels travel with their owners.
- `walk` throws on a hop the diagram does not have, requires the link to be revealed, follows its captured route, and records `{ kind: 'diagram-walk', step, from, to, edge }` as evidence on the current step (or top-level trace evidence before the first step). It never changes the model or reserves a domain key.
- With `ops`, `morph` replays the edits through Agentic Mermaid's `mutate` at build time and fails unless the result serializes to `next`. The failure names the difference: facts (states, transitions, nodes, edges) the edits leave that `next` lacks, or that `next` has and the edits do not make, with `remove_state` suggested for a state whose last transition was removed; or, when the facts agree, the first line where only the order differs, since order changes the layout. Without `ops` it is a visual transition only.
- `enlarge` is for a diagram that shares the stage with text beside it (send-sync, gtfs, fork). To look closer at the whole stage, move the camera with `s.focus`: it moves no point, so pictures and walks work the same while zoomed, and a label keeps its world size while the camera enlarges it on screen.
- One scene owns one clock: never start two plays at once, as `Promise.all` over actions would. Play what moves together in one play: `{ parallel: true }` for simultaneous tokens, or one `play()` of several actions and animations.
- Descriptions name a link by the labels at its ends ("Attacker → Load balancer"), and a class or ER entity by its name.
- The collection uses all 15 families. Captured diagrams use the 8 styles listed in `out/explainers/evidence.json` (the build's per-explainer list of families and styles, not step evidence); ring-buffer (dusk), seasons (tokyo-night) and token-bucket and latest-search (github-dark) use a style only as the stage palette. Other styles are untested.

### State machines and graphs

Write a state machine, statechart or graph as Mermaid source, rather than placing boxes and arrows by hand. In an explanation, [declare it and draw it from a step](#a-diagram-in-a-step); the stage draws it with `s.show`. Agentic Mermaid lays it out and routes connectors clear of labels, and the checks verify the result like any other diagram.

```ts
const d = await s.show({ source: `stateDiagram-v2
  direction TB
  off --> on: POWER_ON
  state on {
    direction LR
    [*] --> idle
    idle --> brewing: START
    brewing --> ready: BREWED
    ready --> idle: TAKE
  }
  on --> off: POWER_OFF` }, { box: 'full' });
const hops: [string, string][] = [['off', 'on'], ['on_start', 'idle'], ['idle', 'brewing']];
await d.walk(hops);
// The path stays marked: the diagram is shown by a view that draws the trail (shown typed { walked?: [string, string][] }).
this.shown.walked = hops;
const v = s.diagramView(d, (_st, sh) => ({ marks: d.trail(having(sh, 'walked').walked) }));
```

- A composite `state on { … }` is a box with its name in a header. Its part id is `group:on`, and `'on'` finds it. A transition to or from the composite (`on --> off`) attaches to its border.
- `--` inside a composite splits it into concurrent regions, with a dashed line between them.
- `[*]` draws a start dot or an end state. Its id is `_start` (or `_end`) at the top level, `on_start` inside `on`, and `on__r2_start` in the second region of `on`. Descriptions call it "start of on, region 2". Read `d.parts` or the snapshot for other ids.
- A picture's marks, notes and dimming, and `walk`, work on composites and their contents. Marking `on` fills its whole box. Dimming with `dim: ['on']` keeps everything drawn inside `on` and fades the rest. `walk` follows real links only. An event that a child leaves to its parent is the parent's link (`on → off`), not a link from the child.
- A morph keeps every part whose id survives, so a composite and its states keep their identity. With `ops`, use Agentic Mermaid's state edits (`add_state`, `add_transition`, `remove_transition`, `make_composite`, `move_state` and others). The build replays them and requires the result to serialize to the next source. That source must include any state the edits declare explicitly, such as `off` once its last transition is removed. Agentic Mermaid 0.5.1 has no edit that adds a concurrency region, and it refuses `make_composite` after a `remove_transition` in the same list. Put `make_composite` first, or morph without `ops`, which is a visual transition only.
- Size the chart for the stage. Mermaid sets state names at 12 px and transition labels a little smaller, and `check` needs imported labels to reach 14 px at 1280 px. In the `full` region, that means the chart must lay out within about 930 × 460 of its own pixels. Set `direction` for the chart and again inside each composite to fit it: an outer `TB` with an inner `LR` cycle, or an outer `LR` with regions stacked by an inner `TB`. A four-state cycle in a row beside a second region does not fit. Split it across steps, or focus the camera on part of it.

Hand drawing is still justified when position itself carries meaning that a layout engine cannot keep. Examples are states that hold their grid cell while a flat machine becomes regions (the statecharts explainer), panels that must align so they can be compared, or a keyed `view` whose positions come from a model.

## Engine features

These are the engine's own features, imported from `rayner` (machines from `rayner/drawing`) and used beside the helpers. Each guide explains one feature and ends with "In the explainers", what the scenes named here do with it; [the engine map](https://github.com/adewale/rayner/blob/main/docs/ENGINE.md) lists the guides by module. What you draw with them is a native drawing: return it from a step's `draw`, with `describe` when it has no text of its own.

<!-- generated from test/public-names.json by `node tools/repo/public-names.ts --write`: engine features -->
| Feature | What a scene uses | Guide | Used by |
| --- | --- | --- | --- |
| Matching transforms | `new Transform(a, b, { match })`: `'text'`, `'shapes'` (`shapeKey()`), `'key'` or `{ by: 'key', text, unkeyed, fallback }` (keyed components), or your own key; `summary()`, `pairs`, `removed`, `added` | [Matching](MATCHING.md) | `match: 'text'`: `float-sum`; `match: 'shapes'`: `exgit`; `match: 'key'`: `periodic-groups`, `statecharts`, `string-length`; no explainer yet: `summary()` |
| Diff-driven code morph | `new TransformDiff(before, after, { hunks })` and its `plan`; `diffLines`, `parseUnifiedDiff` for hunks | [Diff-driven](MATCHING.md#diff-driven) | `TransformDiff`: `unified-diff`; `hunks`: `unified-diff`; `diffLines`: `ical-recurrence`, `unified-diff`; `parseUnifiedDiff`: `unified-diff` |
| Emphasis that stays | `SurroundingRectangle`, `Cross`, `Brace`, `BraceLabel`, `Circumscribe({ keep: true })` | [Emphasis](EMPHASIS.md) | `SurroundingRectangle`: `state-machine`, `string-length`, `unified-diff`; `Cross`: `latest-search`, `string-length`, `token-bucket`; `Brace`: `float-sum`, `galton-board`, `unified-diff`; `BraceLabel`: `exgit`; `tip()`: `unified-diff`; `putAtTip()`: `float-sum`, `galton-board`, `unified-diff`; no explainer yet: `Circumscribe` |
| Charts of the model's numbers | `NumberLine`, `Axes` with `plot`, `lineGraph`, `bar`, `dot`, guide lines, `areaUnder` | [Graphing](GRAPHING.md) | `NumberLine`: `float-sum`; `Axes`: `galton-board`, `seasons`, `token-bucket`; `plot`: `galton-board`, `seasons`; `lineGraph`: `token-bucket`; `areaUnder`: `galton-board`; no explainer yet: `bar` |
| Pictures rebuilt from state | Select drawings with `draw: [left, right]`. Use `change` for the model, `shown` for emphasis and `opening` to frame details. Check with `assertViewFollowsState` in `rayner/testing`. | [Views](VIEWS.md) | `model or presentation inputs`: `2password`, `agentic-mermaid`, `analemma`, `birthday-paradox`, `bloom-filter`, `cert-renewal`, `exgit`, `ext4-space`, `font-metrics`, `galton-board`, `great-circle`, `gtfs`, `henge`, `ical-recurrence`, `isdigit`, `latest-search`, `monty-hall`, `oauth-pkce`, `periodic-groups`, `pg-page`, `poppy`, `poppy-browser`, `poppy-conversations`, `poppy-discovery`, `poppy-refusals`, `poppy-sessions`, `poppy-sign-in`, `python-dict`, `quotient-familial`, `reservoir-sampling`, `seasons`, `send-sync`, `state-machine`, `statecharts`, `string-length`, `tailwind-gamut`, `token-bucket`, `traffic-policy`, `tutorial/breaker`, `tutorial/door`, `tutorial/hanoi`, `tutorial/lru-mru`, `tutorial/pythagoras`, `tutorial/sort-as-text`, `unified-diff`; `drawings together`: `analemma`, `cert-renewal`, `float-sum`, `periodic-groups`, `reservoir-sampling`, `seasons`, `string-length`, `tutorial/hanoi`, `tutorial/pythagoras`, `unified-diff`; `stateAt`: `analemma`, `galton-board`, `great-circle`, `henge`, `periodic-groups`, `seasons` |
| Parts of a line of code | `code.span`, `code.token`, `code.lineSpan`; `new Code(lines, { spans })` with spans from `tools/repo/tokens.ts` | [Code](CODE.md) | `code.span`: `state-machine`; `code.token`: `exgit`; `spans`: `state-machine`; no explainer yet: `code.lineSpan` |
| Saved states, copies, sequencing | `saveState()` and `new Transform(m, 'saved')`, `new Transform(a, b, { fromCopy: true })`, `Succession` | [Animations](ANIMATIONS.md) | `saveState()`: `unified-diff`; `Transform(m, 'saved')`: `unified-diff`; `fromCopy`: `float-sum`; `Succession`: `latest-search`, `monty-hall`, `oauth-pkce`, `poppy-conversations`, `poppy-discovery`, `poppy-sign-in`, `state-machine`, `statecharts`, `token-bucket`, `unified-diff`; no explainer yet: `restore()` |
<!-- end of generated engine features -->

Patterns these scenes write by hand, candidates for `explain/` once two explainers use one and its shape settles: a camera box that keeps the heading out; reading recorded evidence for counts on screen; lines between a matching transform's pairs; a code panel that leaves its `Code` loose for `TransformDiff`, which replaces it.

### Optional score audio

A step may supply `audio: {clips}`. Each clip has an `id`, an accessible `label`, `bpm`, `beats` and `notes`. A note has a MIDI `midi` number, an onset `at` and a `duration`, both in beats. Exported types are `ScoreNote`, `AudioClip` and `StepAudio` from `rayner/explain`.

```ts
await this.step('listen', {
  title: 'The same pitch on two beats',
  caption: 'Both notes play middle C. The second starts one beat later.',
  audio: {clips: [{
    id: 'a', label: 'Two middle Cs', bpm: 96, beats: 2,
    notes: [{midi: 60, at: 0, duration: 0.8}, {midi: 60, at: 1, duration: 0.8}],
    plot: [-6, -2, 6, 2],
  }]},
});
```

`plot` is optional: `[left, bottom, right, top]` in scene coordinates. When present, a playhead travels from left to right over the clip’s full beat count. Draw notes from the same score data: horizontal position follows onset and width follows duration. The [melody and rhythm scene](https://github.com/adewale/rayner/blob/main/scenes/explainers/melody-rhythm/scene.ts) does this for two piano rolls.

The audio controls sit immediately below the picture, are in English and are marked `lang="en"`. Play brings the score and controls into view together when the screen can hold them. Each button’s accessible name includes its visible Play label and the clip’s description.

The reader synthesizes triangle-wave notes locally with Web Audio. Simultaneous notes share the monophonic gain to leave headroom for Pulse. Sound starts only after Play. Stop, a step or scenario change, Replay, and hiding or leaving the page cancel playback. Pulse adds a beat reference; changing it stops the current clip. Pages without audio omit this module and its styles. Captions and scores remain available without audio support; sound never advances the explanation.

Builds reject malformed clips: use one to four distinct lowercase ids, nonempty labels, 40–240 BPM, at most 64 beats and at most 256 notes per clip. MIDI pitches are integers from 0 to 127; every note must start at or after zero, have positive duration and end within the clip. Plot coordinates must be finite with positive width and height.

## Settings

```ts
import { explain, setting } from 'rayner/explain';

export default explain({
  settings: [setting('request', 'Follow a request', [['hit', 'Cache hit'], ['miss', 'Cache miss']])],
  narrative(say, { request }) {
    say('lookup', { title: 'Look in the cache', example: { request },
      caption: request === 'hit' ? 'Use the saved response.' : 'Ask the server for a response.' });
  },
});
```

Import `setting` from `rayner/explain`. When readers see the link values themselves, use a list of strings, as in `setting('count', 'Count', ['10', '23', '40'], '23')`. For separate reader labels use a list of `[value, label]` pairs. This keeps the link stable when you change the wording. The first choice is the default. To start elsewhere, pass one of the declared values as the fourth argument. The result is an ordinary `Setting`, so generated option lists can still use the record form.

TypeScript infers `request` as `'hit' | 'miss'`. Rayner checks URL values at runtime.
Tests can bind scenarios with `withSettings` and inspect them with `settingsOf` from `rayner/testing`.

Every scenario is built ahead of time; run `check` or `review` to validate every scenario before publishing. A scene may have at most 64. Ids are URL-safe (`[A-Za-z][A-Za-z0-9_-]*`) and distinct; `step`, `sent`, `theme` and `parentOrigin` are reserved. Option values are unique and include the default. A setting may change diagrams, captions, numbers and which steps exist; keep the palette fixed. A scenario switch stays on the same named step (or falls back to the first when the new scenario lacks it).

A link names a scenario by its values. The page checks them against the scene's settings as it loads: a value that is not one of its setting's options, or a setting the scene does not declare, is refused with the value named, and the page opens the default scenario instead (fork shows a refused link); a malformed declaration fails every command (`static settings:`). For tests and tools, `rayner/testing` has `withSettings(Scene, values)`, which binds a scenario's values, a `Settings`, to a scene class, an `ExplainerClass` (a `Scene` class with its optional `meta` and `settings`), without mutating the class, and refuses values that are not the scene's as the page does; and `loadProject`, which traces every scenario ([an explainer's test](TESTING-REFERENCE.md#an-explainers-test)).

## Inspect one moment

`rayner see <scene> [step] [--scenario id=value]` prints one resting step. `--link` takes a copied player URL, its query or a published `/<id>/<step>` URL in place of step and scenario. Quote the link in the shell. The command reads the query locally and runs the **local** source. It never downloads the linked page. Use the same revision. For a renamed HTML file pass just the query. A bad setting, missing step or rejected event fails the command. The player itself can recover to a valid prefix.

```sh
rayner see door --link '?step=locked&sent=unlock,open' --json --out open.svg
```

`--json` writes `{ id, values, step }` to stdout with the same `StepDescription` as `describe`. When the link supplies events (`sent`), `step` remains the authored resting step. A separate `live` object gives the log origin (`from`), `sent`, resulting model `state`, `shown`, `derived`, optional `watched`, button `choices` and text `drawing`. Here the story ends locked and the reader leaves the door open. `--out` always saves the requested picture as SVG. The output focuses on one moment. Project collection still loads the scene and its scenarios.

## Snapshots

`rayner snapshots` and `rayner preview` run every scenario, capture diagrams missing from `scene.snapshots/` beside the scene, prepare requested lettering in `scene.lettering.json`, and remove unused diagram snapshots. A scene with no diagrams keeps no snapshots folder. Commit the prepared assets; `index.json` maps each diagram's key to its own file. Every other scene command consumes pinned assets without capturing, rewriting or pruning them; a missing or stale asset reports the `rayner snapshots <scene>` command needed to prepare it. A diagram needs capture when its spec changes, which changes its key, or when a different Agentic Mermaid release captured it; a change to Rayner's own capture code does not invalidate the cache. `snapshots --refresh` and `preview --refresh` recapture every diagram. CI captures every committed snapshot afresh and fails on any difference (`test/snapshot-capture.test.ts`). Capture needs the [diagram add-on](#add-ons), and Chromium only for a diagram with natural lettering; replaying pinned snapshots needs neither, except that a morph's edits are replayed through the add-on's Agentic Mermaid.

Capture reads Agentic Mermaid's resolved scene (`renderResolvedScene`): the paths and text runs the style's backend painted, with paint, transforms and markers already resolved, in Node with no browser. It asserts that the scene's SVG equals `renderMermaidSVG` byte for byte, and Agentic Mermaid fails on artwork it cannot resolve (paint servers, masks, filters, `marker-mid`), naming the part. A diagram with natural lettering is the exception: the resolved scene does not yet accept Rayner's text measurements, so it is captured through a style backend and Chromium reads its SVG, with network requests blocked. The page receives resolved geometry and text runs; it never runs Agentic Mermaid.

## Checks

`rayner check` runs every scenario and fails on:

| Check | Rule |
| --- | --- |
| Types | TypeScript refuses the scene or a module it imports from the author's own folders. `check` and `review` type-check these files before running them, strictly, with the `rayner` imports resolved to the library the command runs. Node runs a scene with its types stripped, so a call with the wrong arguments would otherwise run and draw something else. Each problem is given as `file:line:column: message`; `build` and `preview` do not type-check |
| Model test | The `model.test.ts` beside the scene fails or its runner returns no complete results. If the report is missing, run `node --test model.test.ts` in the scene folder and check the test names. Node can report the file itself as a passing test even when it contains no assertions. `check` runs it first, with `node --test` in a child process (only that file: other tests in the folder, such as `scene.test.ts`, run the scene, which check runs anyway, and belong to the project's test suite), and names each failing test with the first lines of its error. A `rayner` import Node cannot resolve from the folder is the Rayner running the check. The report records it as `model: { file, tests, passed }`, with `skipped` when some tests were skipped (they are not counted in `tests`); a folder without a model test has no `model` |
| Placeholders | Something still says `TODO:`, the mark `rayner init --blank` writes where the author has something to write: a line of `script.md` (read whether or not it has an Answer line), or a step's title, line, caption or picture. Checked once the model test has run, before its result is judged and before any scenario is checked, it fails with a numbered to-do list in the order to work: the intent header's parts by name; its Checked against and Grounding lines; the model test's failures, while it fails; then each step still holding a placeholder. A Grounding line that is a placeholder gives no grade. With no placeholder left, a failing model test is reported by Model test alone |
| Catch lint | A `try`/`catch` or `.catch()` around awaited code in `construct()` |
| Shape points | A visible, painted shape at rest has points that are not numbers: its constructor was given arguments it does not take, and it draws nothing or a speck. Named by its key and class |
| Motion | Any pop (opacity changes by 0.5 or more in a frame), cut-in or cut-out, teleport or resize spike, flicker, or misplaced handoff |
| Keyed motion | A keyed part, followed by its key within one transition, jumps, flickers, shows words before their cause lands, covers a label's words, or carries words scaled down to travel (see [Keyed motion](#keyed-motion) below). A transition is each `play()` of every scenario, and each event a reader can press from each explored state of a [machine](MACHINES.md), within its limit, its authored transition or the views' own morph. Each finding names the scenario, the step and play or the events, the part's key, the time into the transition, the measured value and a fix |
| Hold | The picture changes after a step's caption hold begins, where the player stops |
| Views | At the end of every step, a [view](VIEWS.md) on the stage whose words, structural parts, or rendered SVG records differ from a fresh draw of the step's state placed where a sync would put it (a card's lit row and a code panel's lit bar included); or a view for which sampled alternative inputs produce the same picture: the model with every value changed, the empty model and earlier steps' recorded models. This reports unproven dependence, not proof that the draw ignores all states; supply a valid contrasting example and test the intended observation (a view first seen with an empty state is exempt). Each `s.present` picture is a view of its step's state, so this covers staged steps. Rendered comparison includes paint attributes, path data, draw fraction, paint order and effective clip intersections, excluding renderer IDs. It compares Node SVG records, not independently rasterised browser pixels |
| Keys | Two parts on the stage with the same `key` at the end of a step, so `find` would answer with whichever comes first |
| Machines | Exploration is bounded by each machine's `limit` (256 states per origin by default); larger state spaces are sampled. An explored state some [machine](MACHINES.md)'s events reach, from its start or from its state as its live step ends (where the reader starts, the run the player makes), collides, has a label under 14 px, has a label under 12 px on a phone (see Phone at live steps), has no description, does not show its state, or is described exactly as another reachable state; a sampled transition, including a default view morph, breaks an invariant on the way, or an authored transition does not end on the pictures of the state it reaches; a `bound` stops an event the model refuses anyway; the machine's views are missing at an offered or inferred live step. Each is reported by its shortest events |
| Invariants | An invariant the scene registered with `this.addInvariant(name, check)` fails on any frame of the full run, mid-animation included, or never holds on any frame (it found nothing to check: a key it reads may be misspelt); the report lists the frames each invariant held on (`invariants`). Machine exploration additionally checks every frame of each sampled transition, authored or default, and reports its `sampled-transitions` scope, transition count and per-invariant checked/held frame counts. `checked` counts invocations; `held` counts explicit `true` results, so an absent entry in the sparse `held` map means zero, including checks that returned nothing on every sampled frame. A bounded or sampled walk makes no claim about unvisited states |
| Seek | A seeked frame differs from the played frame, at three frames per step: its middle, its second-last and its resting frame, the one a link shows |
| Last frame | A step's picture as it ends, after its last play has finished and left the stage, differs from its resting frame: an animation's `doFinish()` must end where its last frame drew, since describe, the contact sheet and the checks of a resting picture (Step change, Text, Routes over labels, Legibility at rest, Looks) read each step as it ends |
| Trace | The trace with frames skipped differs from the played trace |
| Text | Native text in a resting picture overlaps other text, runs into the heading's number or line, or is cut by the stage edge or the edge of the camera's view; text wholly outside the view is off screen and not judged |
| Routes over labels | A visible native or imported connector crosses label ink, accounting for stroke width, paint order, genuine endpoint attachments, camera and descendant clips; an opaque label plate counts only where it actually covers the crossing |
| Phone at live steps | At a [live step](MACHINES.md#the-player), a label that a state the machine reaches shows (the step's own picture included) reads under 12 px on a 390 px phone's 358 px stage on the whole picture, and under 12 px in every close-up of the step that holds it whole. A phone shows such a state on the whole picture, with the step's close-ups one Next view away, so every label must read in one of those views: a label set at 0.54 or more with the camera at home reads 12 px on the whole picture (the Poppy series sets every label at 0.56, 12.5 px), and a smaller one must sit whole inside one of the step's close-ups, the views the player plans for what the step changed and for the subjects `s.opening` names. A label no close-up holds whole counts at its whole-picture size, as the review counts what a move changed; naming the machine's views with `s.opening` at the live step gives each of their labels a close-up. Close-ups are estimated at the minimum 358 × 201.375 px stage geometry, as for `minLabelPx390`; the stage's heading is left out, since a phone draws it as page text. A machine that never plays is live nowhere and is not held to it |
| Legibility | A native label never reaches 14 px at a 1280 px stage in a frame where it is drawn (opacity and draw fraction at least 0.95) and inside the camera's view; an imported label never reaches 14 px in a resting picture inside its diagram's viewport. Sizes are on screen: world size × the camera's zoom, min(16 ÷ view width, 9 ÷ view height). A native label counts at that zoomed size only in a step's completed frame; in other frames it counts at no more than its size with the camera home, so a camera gliding past does not make it read |
| Words | A kept drawing with no text and no `describe` |
| Bare runtime | The scene, bundled as the page bundles it (its SFNT faces, and no diagram code when no scenario shows a diagram), gives a different trace (any step's times, hold, state or what it shows) or a different last frame in a context with no DOM, Node, timers or console. One bundle serves every scenario, each run in a fresh context |
| Glyphs | Any text the embedded fonts, and the lettering the explainer asked for, cannot draw (every command checks this) |
| Predictions | A step's [`predict`](#scene) whose answer is not one of its options, whose options are fewer than two, more than six or repeated, whose prompt is not text, that takes a key other than `prompt`, `options`, `answer` and `reveal`, or that no later step reveals (no step after it on the reading path, or a named `reveal` that is not a later step of the scenario, or a detail step for a question on the story). The report lists each scenario's `predictions` as `{ step, options, answer, reveal }` |
| Checked against | A backticked slash path or simple dotted filename in the script's Checked against line, such as `` `model.test.ts` ``, `` `fixtures/xstate.json` `` or `` `answers.parquet` ``, is not a file or folder whose canonical filesystem target is inside the explainer's folder. Internal symlinks are accepted; symlinks outside the folder and other filesystem types are rejected. Simple dotted filenames use letters, digits, underscores, hyphens and dots, with any nonempty suffix. A dotted member name is ambiguous, so write an API call with parentheses, such as `` `math.nextafter()` ``, or refer to a property in plain words. URLs and packages such as `` `x@1.0` `` are not paths. The report lists admitted paths as `checkedAgainst` |
| Script answers | The script's answer or a reader question's answer differs from what the folder's `answers.ts` computes from the model, ignoring case, quote style, spacing and final punctuation. `answers.ts` exports `answer`, a function returning the answer, and `questions`, an object whose keys are the reader questions' numbers from 1 or the questions themselves and whose values are functions returning the answer, or `{ question, answer }` to hold the question too. A number or question the script does not have fails. The report records `answers: { file, compared }`, where `compared` counts the parts compared (the answer counts as one) |

The report goes to `out/checks/<id>/report.json`. For each scenario it holds the full step trace, each step's resting picture as a rough text drawing (`restingFrames`: boxes and lines, with diagram labels as bars, without the heading that names the step, as `describeExplainer` draws it), and label sizes (`legibility`):

| Field | Measure |
| --- | --- |
| `minLabelPx1280` | Smallest label on a 1280 px stage |
| `minLabelPx390`, `labelsUnder12PxAt390` | Estimated smallest label, and labels under 12 px, using close-ups at the minimum 358 × 201.375 px stage geometry. `phoneEstimate` records this assumption; actual stage height depends on the served viewport and headings and is measured by `rayner review` |
| `labelsOutsideCloseUpsAt390` | Labels no estimated close-up shows whole; inspect actual coverage with browser review |
| `minLabelPx390WholeStage` | Smallest label on that phone without close-ups, over every step. Reported for the whole scenario; a [live step's](#checks) labels are gated (Phone at live steps) |

A tour keeps its detailed views and can add a wider stop for a larger title that does not fit them. Each added label stop uses that label’s own readable scale; uniform type retains one scale. If a line cannot fit even at 12 px, wrap or shorten it in the authored picture.

A picture label that no close-up shows whole is measured at the step's opening zoom, where a reader panning to it finds it. The player puts the step number, title and line in page text under the controls at every width. The 1280 px check also measures the heading in the original scene. A drawing can therefore fill the stage, and a step can open on the whole picture, without the heading's small line counting against it. `smallLabelsAt390` lists the labels under 12 px, smallest first, each with its words, phone size and step.

`watch`, for a scene that declares [`meta.watch`](#scene), gives each step's formatted readouts (`{ step, changes, unformatted }`): each row is a model `change` or a current `value`. `unformatted` names source-qualified selections skipped because their value cannot be said briefly. It is reported, not gated.

**Editorial observations.** Each scenario's `script` records `answer` (first matching teaching step as `{ step, at }`, or null for a declared answer with no match), the number of `questions`, any `missing` declarations and `notes`. The CLI shows up to five distinct notes. They cover captions longer than 80 words, a declared answer without a wording match, a colour or pattern named only in the caption, and holding a picture across a step boundary (except a new handoff to controls). The check still succeeds. An author might hold a diagram while giving the reader a second way to reason about it. Explicit evidence links, model results, prediction targets, visual integrity and reproducible replay are checked independently.

The phone sizes of resting steps are reported, not gated; every demo scenario reports no label under 12 px. A live step's are gated (Phone at live steps), since a state the machine reaches there is shown on the whole picture rather than in a close-up of what a move changed. A resting step that is not live has no whole-stage floor of its own: when it has close-ups, the player opens on them, and when it has none, every label near what it changed already reads 12 px on the whole picture, so a smaller label there is context that an earlier step changed, and planned close-ups for; `rayner review` measures what changed at each resting step on the served page. A close-up zooms on top of the author's camera, so its sizes multiply the camera zoom by the close-up's.

Motion is measured on screen, after the camera: a smooth camera move reports nothing, and moving `this.frame` without `.animate` (a cut) reports a teleport for everything in view. A shape that appears over a shape that stays and is no less opaque is not a cut-in when it is a `fromCopy` transform's copy of that shape, or when every shown part of it has the same outline (`shapeKey()`) and the same fill and stroke presence as a part of the staying one. A brighter shape over a faint one, a filled shape popping inside an outline, a hand-made `new Transform(t.copy(), other)` that changes glyph shapes on its first frame, and a shape appearing elsewhere are cut-ins.

### Keyed motion

The Motion check follows the renderer's leaves, so a part redrawn as new mobjects, as a view's rebuild and a choreography's leave-then-enter redraw it, is a different thing to it from one frame to the next, and it never sees a reader's press. Keyed motion follows each keyed part (`keyed()`), addressed by its literal key and the ordered keys of the keyed parts around it, from frame to frame within one transition. A slash inside a key is part of that key: `nest/key` is distinct from `key` inside a part named `nest`. Measurements are in stage units of the 16-wide frame after the camera and in seconds, so a scene at another frame rate is judged alike (`KEYED_MOTION_LIMITS` in `src/keyed-motion.ts` holds every threshold). A transition is one `play()` of a run, or one machine event inside it (a `sendSequence` sends several in one play), named `step "fill", play 2, event 3`; or one press a reader can make, named by its events (`after push, push, pop`), its authored transition or the views' own morph. It starts from the picture before it. It reports the following mechanical defects:

- **Jump.** A part on screen (alpha 0.2 or more) in consecutive frames moves more than 0.25 units in one frame step at 30 fps (7.5 units a second) and more than 3 times as far as in the step before and the step after; or does so over two steps, which a move shorter than a frame step straddles, by more than 10 times the steps either side; or changes size by more than 25% that way (on a part at least 0.1 units across). Fast travel is no spike, so a quick flight passes; a transition squeezed into a shorter `runTime`, a part moved outside any play, or a part re-placed in one frame fails. It is measured on the part's leaves that are on screen in both frames, so a leaf fading in beside the rest moves nothing, and not in a frame where the part enters or leaves, or where its words change (a counter ticking redraws its digits). A part redrawn as new mobjects is handed off, not moved, when each new leaf lies where some leaf was already drawn (a sync draws what comes with mobjects of its own until it finishes) or its boxes overlap by half or more.
- **Flicker.** A part readable (alpha 0.5 or more) falls under 0.4 of that alpha, or goes, and comes back to 0.9 of it within the transition, with the same words, colours and place (centre and size within 0.2 units, so a part cross-faded for a shift a reader barely sees blinks). Words that change are a change, not flicker, so the kit's `beats` replacing a changed word passes; so does a part hidden while a token travels that comes back once the token has landed, which is what `beats` does with a `fresh` part. A `fresh` part with nothing travelling only blinks, and fails; so does a part crossfaded for a shift too small to see.
- **Early words.** Words new or changed since the transition began become readable (alpha 0.5) within 2 units of where a token lands, while the token still has 0.5 units or more to travel. A token passes through: each time a part is on screen in neither the transition's first frame nor its last, and travels at least half a unit there keeping its size, is a trip (`c.travel`, the kit's `flight` and `pass`). A part that moves and stays is the picture settling, not a cause arriving, and words elsewhere on the stage are not what it brings, so neither is judged; nor are words readable before a token sets off, which may be the request's own. Bring a result in after its token lands: in `beats`, clear old results with `fresh` and enter the new result with `then`.
- **Covers.** A token (a trip, as above), readable (alpha 0.5) and drawn over the label, hides 30% or more of a readable label's box with its ink for 0.1 s or more in a row, before it reaches its landing (under 0.05 units left to travel). Its ink is a filled shape's outline, its anchors clipped to the label's box, so a speech bubble's thin tail or a ring round a label hides little; a label drawn over the token stays readable and is not judged, nor is the token's landing, which is its part's resting picture. A ticket riding a lane over the lane's name, a strip over the words it settles on, fail. When the label has the token's own words the finding says so: two copies of one thing at once, one over the other (a code flown from on top of the page's copy of it). Route the token round the label, fly it under the label at a smaller scale (`flight(…, { scale })`, a lane's `nameAt: 'above'`), or take the label away first (in `beats`, `fresh`).
- **Occluded words.** A later-drawn, nearly opaque solid fill covers the inner 90% of at least two glyph boxes (one for a one-glyph label) for at least 0.1 s. It checks whole glyphs within the camera and descendant clips, with conservative stroke extents, separately from the travelling-token rule; hiding a few letters in a long label can now fail. Cubic control-point hulls and the SVG fill rule certify coverage, so holes, curved cutouts and clipped-away paper cannot establish an obstruction. A co-located readable foreground copy permits a seamless handoff; a remote repeat does not. The words must also have a frame without a qualifying obstruction and either return or remain present behind the obstruction at its end. An old page deliberately removed behind a closing wipe passes. Unsupported CSS paints and partially clipped glyphs are conservatively left unjudged. The rule measures boxes covered by a single fill; it does not combine smaller masks or establish complete composited text visibility. New corpus gains also require independently rendered evidence of the intended defect.
- **Small words.** A token carries readable words smaller than a phone reads on the whole picture (0.54 units, 12 px on a 358 px stage) and under 0.85 of the smallest readable label at rest in the transition's first and last frames: a label scaled down to travel. Carry the words at a size that reads, or a token without words.

- **Duplicate words.** Two visible copies of the same text overlap by more than 30% during a token's trip for at least 0.1 seconds. Exact coincident ink is a seamless handoff; separate copies elsewhere are not judged.
- **Long transitions.** Keyed geometry or paint still changes after five seconds. Static caption holds are excluded. A machine additionally refuses an authored duration exceeding its declared event time, before compression can turn a fade into a pop.

A part inside one with the same finding at the same moment is not named again. The report gives each scenario's `keyedMotionFrames`, the frames of its run that were followed (each press played is more).

[The motion corpus](https://github.com/adewale/rayner/blob/main/docs/MOTION-CORPUS.md) measures these rules on 59 reconstructed historical mutations. The latest frozen focused replay (21 November, repeated on 22 November) rejects **40/59** and credits **39/59** against their predeclared targets, with clean baselines in the eight Poppy chapters and no findings in the other 45 catalog chapters. Rejection totals are not detection accuracy, and six credited cases are early guard refusals rather than visual diagnoses. Native SVG and Chromium evidence, exact attribution, the uncredited company-name target and the archived jump assertion are recorded on the corpus page. Remaining limits include crossings over drawings, separate meaningful copies, stale outcomes and late causes, pacing, and a block hidden by `fresh` for only part of its contents. The glyph-dissolve reconstruction no longer reproduces its intended defect; intermediate text without a keyed ancestor also remains outside the new rule. Visual review still judges the explanation's meaning and movement.

### Film and review artifacts

`rayner film scene.ts --out out/film` writes `index.html`, `film.json` and SVG/PNG stage frames
sampled every 200 ms. It visits every scenario and every accepted, refused or beyond-story
press from each bounded live origin. Event IDs remain structured data; labels containing
commas are safe. The report records paths, settings and outcomes. Reachability still follows
the machine's bound and limit. Identical static frames are omitted between boundary samples.

These are native stage frames, rather than browser screenshots. `rayner review` retains actual
phone/desktop screenshots, every close-up and Whole picture, plus two native mid-play samples
per step before its caption hold. Open `phone-views.html` in each scenario's review directory
and in its `framed/` subdirectory for the phone contact sheets.

`check` and `review` print concise verdicts by default, including phone size/view information.
Use `--json` for the complete report on stdout; report files remain available in either mode.

These checks establish deterministic behaviour and readable pictures. They do not establish that a caption is true: test each model against its source.

Live machine reports also retain `phoneWarnings` for labels below 12 px on the whole picture immediately after a press, even when a close-up passes the legibility gate. `rayner check` prints those warnings and a verdict summary to standard error. Structured reports remain on standard output. `review` prints a summary with its scenario and width-check counts and receipt path.

### Planning the phone picture

The camera at home shows 16 × 9 scene units, with x from −8 to 8 and y from −4.5 to 4.5.
A 390 px standalone page has a 358 px stage after its side spacing. A label's em size in pixels
is its scene size multiplied by 358 / 16 when the whole picture is shown. A 0.56-unit label is
12.53 px there and 44.8 px on a 1280 px stage. Measure actual shaped words with `Text.width()`;
font choice, weight and the letters themselves change their width.

The stage heading sits near y = 3.8, or 3.98 with a line underneath. Use named stage regions
for content below it. With `stage(this, { heading: false })`, the artwork has the whole stage;
the player still prints the step title and line as page text below the stepper.

Keep the important change readable in the first phone picture. A dense landscape picture produces several
phone crops. Review every stop, including the neighbours at its edges. Name both shapes and their
sibling text in `s.opening()` when their labels are separate keyed parts, for example
`s.opening(...keys)`.

`review` now repeats phone checks in an iframe mounted by the actual loader, retains screenshots
under `framed/`, and writes each additional tour stop as a `.viewN.png` file. Each step's receipt
reports `maximumTourOverlap`, the greatest intersection-over-union area between two distinct
viewports in its tour. Values approaching 1 expose nearly repeated crops for an author to inspect.
The receipt also lists partially visible labels per stop and `minimumLabelPxWholeStage`, the smallest whole-picture label in CSS pixels. `wholeStageMeasuredOn` says where that was measured: `whole picture`, after the phone's Whole picture button, or `opening view` when the phone offers no such button and the opening view is all of the picture a reader sees. `check`'s `minLabelPx390WholeStage` is a different, more conservative number: an estimate for the author's whole frame on the smallest phone stage, without close-ups, which a reader may never be shown. The command summarizes these measurements and the maximum view count and overlap across standalone and framed phone steps.

## Command line

### Add-ons

The `rayner` command, which comes with the `rayner` package, needs Node 24 and nothing else to `init`, `check`, `see`, `describe`, `build`, `snapshots`, `preview` and `contact-sheet` a scene that draws no Mermaid diagram and asks for no lettering: it then loads no Agentic Mermaid, no Playwright browser and no Python. `contact-sheet` draws its PNG with resvg, which the package installs. `review` opens the built page in Chromium, so it needs Chromium for every scene. It finds one as [Finding Chromium](#finding-chromium) describes; only if none is found, run `npx playwright-core install chromium` once, or set `CHROMIUM_EXECUTABLE_PATH` to a Chromium or Chrome executable.

Two kinds of picture need an add-on, and only the scenes that draw them:

| Add-on | A scene needs it when | Install | Without it |
| --- | --- | --- | --- |
| Diagrams | It shows a Mermaid diagram (`s.show`, `d.morph`) | `npm install --save-dev agentic-mermaid@0.5.6 svgpath@2.6.0`, the optional peer dependencies of `rayner`; and Chromium, to capture a diagram with natural lettering | Diagrams pinned in `scene.snapshots/` replay, natural-lettering ones included. A missing pin asks for `rayner snapshots <scene>`. Preparation without the add-on, or a `d.morph(spec, { ops })` whose edits must be replayed, fails with the scene, the diagram's first line and the install command. With the packages but no Chromium, capture fails saying how to install it |
| Lettering | `meta.lettering` asks for scripts, faces, styles or maths beyond the embedded fonts | Python with fonttools, brotli, uharfbuzz and python-bidi, and the source fonts ([lettering](LETTERING.md)) | A committed `scene.lettering.json` replays. Capturing one, which `rayner snapshots` and `preview` do when it is missing or stale, fails naming what it needs |

`rayner --help` prints the same list with the versions this release pins.

### Reader review

`rayner review scene.ts` runs `check`, builds a temporary page and visits every resting step of every scenario at 390 and 1180 px in Chromium. It checks actual painted subjects, caption text, complete close-up tours, page overflow, console errors and outside connections. Each credited subject must contribute composited pixels at the view that receives credit; required labels must retain their glyph cores through later paint, clips and effective styles. A bounding box alone does not establish visibility. Truly coincident, source-bound copies can supply the same subject's ink together; different keyed owners, shifted copies and unrelated context cannot substitute for it. The review refuses unsupported CSS motion paths and external individual transforms rather than inferring their paint. It retains the reviewed `scene.html`, its receipt, header recipe and `loader.js` alongside screenshots and `review.json` under `out/review/<id>/`. `--out <directory>` changes that directory and removes its `review.json` success marker before collecting the scene. `--out public/example.html` saves the exact reviewed page there while keeping review reports in the default directory; it also writes `public/example.html.review.json`, a full success report naming the default `reportFile`. Before collection, a rerun invalidates the adjacent marker and the recorded default marker when that report safely matches this artifact in the current default report root. Replacement markers are each written atomically after review succeeds; a publication error removes both. Failed checks preserve the previously reviewed page. Without `--out`, the metadata id determines the report directory, so a collection failure that prevents discovering that id leaves the last-success report intact. Legacy HTML outputs created without the adjacent marker have the same limitation until a successful new review records it.


Main steps with independently declared opening subjects additionally open fresh at 320×568. Those subjects must be complete in that first view, with labels at least 12 CSS pixels high. The receipt records those checks and names excluded steps; detailed source tours still use the full two-width review.

Helpers supply subjects automatically. For a subject the caption names, or a step with unchanged artwork, declare it in `scene.review.json` beside `scene.ts`:

```json
{
  "version": 2,
  "subjects": [
    {
      "step": "request",
      "settings": { "request": "hit" },
      "opening": true,
      "targets": [{ "key": "Cache" }, { "text": "Database reads" }]
    }
  ]
}
```

`settings` selects scenarios and may be omitted. `opening: true` requires the subjects in the initial view; otherwise the close-up tour must cover them. Each target names a semantic `key` or exact label `text`; `paint: "stroke"` requires route ink, so an arrow's label alone cannot satisfy it. Unknown scenarios, missing steps and missing subjects fail. `--subjects <file>` selects another subjects file. (Claims are a different thing: sentences in `meta.claims`, each tied to a test.) Write expectations from the explanation's meaning, independently of the close-up planner. These checks cannot establish that arbitrary prose or a model is true.

Removing a callout can reveal background ink and make it part of the automatic changed-artwork inference. Name the caption's actual comparison with `s.opening(...)` and independently declared subjects ([the phone's opening](#the-phones-opening-emphasis-and-review-subjects)). Include earlier evidence that the comparison still needs, such as June's daylight span beside December's. Give repeated labels scoped keys so a field inside a result card can be distinguished from the same words in its context diagram.

The collection's reviewer (`npm run demos:review`) reads each scene's `scene.review.json` as `rayner review` does. Its parallel receipts include the `.review.json` files in their review fingerprint, so an older review cannot satisfy changed expectations. For a highlighted cell or boundary, name the outline's key with `paint: "stroke"`; checking its label does not prove that the outline exists.

`rayner <command> <scene.ts | directory> [options]`. The command comes with the `rayner` package ([the quick start](../README.md#quick-start): from npm once it lists that version, otherwise from the archive built in a clone); in a checkout, run `npm run rayner -- <command> ...`. `rayner -h`, `rayner --help` and `rayner help` show the workflow and command list. `rayner <command> --help` and `rayner help <command>` show that command's options and examples. Unknown commands suggest nearby spellings; options belonging to another command fail before the scene loads.

The authoring workflow is **init → edit → snapshots when preparation is needed → check**. `check` runs the model tests and scene checks in Node. `build` writes HTML and provenance without running those checks or opening a browser. `review` runs **check → build → served browser checks**; `review --out public/page.html` saves that exact reviewed page. `preview --watch` prepares assets, builds and serves while editing; it does not run `check` or `review`.

`see`, `describe` and `contact-sheet` offer complementary views of prepared scenes: one selected step as readable terminal text, every scenario and step as JSON, or one scenario's resting steps as an image sheet. They consume the same pinned assets, with no capture or source-asset changes. `--out` writes their requested output artifact.

| Command | What it does |
| --- | --- |
| `init <directory>` | Write the tutorial's explainer: `script.md`, its intent; `scene.ts` with one setting; its model `model.ts`; and `model.test.ts`, which tests both comparison rules against Node. With `--diagram`, write an explainer whose picture is a Mermaid state diagram (a circuit breaker): its [declared diagram](#a-diagram-in-a-step), its model, the model's test, `script.md` and the captured diagram in `scene.snapshots/`, so it passes `check` and `review` as written without the diagram add-on. With `--machine`, write a [machine](MACHINES.md) explainer instead (a door that opens, closes, locks and unlocks): `script.md`; `model.ts`, whose `next` refuses events with `refuse(reason)`; `model.test.ts`, which pins every event from every state and every reason; `picture.ts`, which draws the state; `scene.ts`, a view of the state and a machine whose last step is live; and `scene.review.json`. It passes `check` and `review` as written. With `--blank`, write an explainer of your own to fill in: `script.md`, whose `#` question (unless `--question` gives it), labelled lines, reader question and notes each say `TODO:` and what to write; `model.ts`, a stub; `model.test.ts`, whose one test fails, saying to compare the model with something real, until it is replaced; and `scene.ts`, one step that draws the model's state, with placeholders for the title and caption. `check` fails it with a to-do list ([Placeholders](#checks)) until nothing says `TODO:` |
| `preview <scene>` | Prepare assets, build and serve the page; use `contact-sheet` for an image sheet |
| `snapshots <scene>` | Prepare pinned diagrams and lettering; replay morph edits and remove unused diagram snapshots |
| `check <scene>` | The checks above, starting with the folder's `model.test.ts` when there is one |
| `review <scene>` | Run the checks and [served-reader review](#reader-review) for the authored steps of each scenario. Model-only probes are separate. |
| `build <scene>` | The page, its receipt, its header recipe and `loader.js`; does not run `check` or `review` |
| `contact-sheet <scene>` | One scenario's resting steps (the default unless `--scenario` selects another) as a PNG contact sheet with an SVG beside it; `out/contact-sheets/<id>.png` by default |
| `film <scene>` | Native filmstrips of every authored transition and bounded reader press ([film and review artifacts](#film-and-review-artifacts)) |
| `describe <scene>` | [`describeExplainer`](TESTING-REFERENCE.md#describe) as JSON: every scenario and step, with words, state, what changed and the picture in words and as text |
| `version` | Print the command's version, which is the `rayner` package's; `--version` does the same |
| `help [command]` | Show the workflow, or one command's usage, options and examples; `-h` and `--help` also show help |
| `see <scene> [step]` | One step of [`describeExplainer`](TESTING-REFERENCE.md#describe)'s description: its resting picture drawn as text, then its title, caption, the picture in words and what its displayed input changed (`key: before → after`, as `describe`'s `changed`). The last step by default; needs no browser, so an agent can read a scene from a terminal |

| Option | Applies to | Effect |
| --- | --- | --- |
| `--out <path>` | `check`, `review`, `build`, `preview`, `describe`, `see`, `contact-sheet`, `film` | The output file; for `check`, the report's directory; for `review`, a report directory or an `.html` destination; for `see`, the resting picture as SVG (nothing is written without it). `describe` prints JSON unless given a file. Other defaults are under `out/` in the current directory |
| `--refresh` | `snapshots`, `preview` | Recapture every diagram |
| `--shared-runtime` | `build`, `review` | Load the runtime from `rayner-runtime-<id>.js`, written beside the page, instead of carrying it ([shared runtime](PUBLISHING.md#shared-runtime)) |
| `--integrity` | `build`, `review` | With `--shared-runtime`, add the runtime's Subresource Integrity hash to its tag; the page then works only from a web server, over HTTP or HTTPS, not from disk ([shared runtime](PUBLISHING.md#shared-runtime)) |
| `--still` | `build` | Write a [still page](PUBLISHING.md#still-page): each step's resting picture drawn at build time, with no engine |
| `--scenario id=value` | `contact-sheet`, `see` | One scenario; repeat for several settings |
| `--port <n>` | `preview` | Integer from 0 to 65535; default 5174, or 0 to choose a free port |
| `--watch` | `preview` | Rebuild on changes to `.ts`, `.mts`, `.js`, `.mjs`, `.json` data or `script.md` under the scene folder. The watcher ignores snapshots, generated sidecars and the output page. Each rebuild reads the script afresh. Saves during a build trigger one more build. On success the local preview reloads the current step, settings and replayable events. The saved HTML stays offline |
| `--link <url>` | `see` | Replay a step, settings and events from a link against local source. Use it in place of a step name and `--scenario`. |
| `--json` | `see`, `check`, `review` | Print the selected step or complete report as JSON on standard output. In a checkout, use `npm run --silent rayner --` to omit npm’s banner. |
| `--embed-sizes` | `build` | Also measure framed heights at 390, 640 and 900 px, with Chromium ([publishing](PUBLISHING.md)) |
| `--subjects <file>` | `review` | Read the [review subjects](#reader-review) from this file instead of `scene.review.json` |
| `--machine` | `init` | Write the machine starter instead of the tutorial's explainer |
| `--diagram` | `init` | Write the diagram starter instead of the tutorial's explainer; not with `--machine` |
| `--blank` | `init` | Write a blank explainer to fill in instead of the tutorial's; not with `--machine` or `--diagram` |
| `--question <text>` | `init --blank` | The reader's question, one line, written as the script's `#` heading in place of its placeholder |

If an authoring package is missing, the command prints the line that installs it.

`node tools/repo/tokens.ts <file | -> [--lang ts|js|python|bash|elixir] [--theme dark|light] [--engine auto|shiki|fallback]` prints syntax colours as `ColorSpan`s for `new Code(lines, { spans })`, to check in beside the scene. It runs from a checkout and is not part of the package; [the code guide](CODE.md#the-tool) describes its engines.

### Finding Chromium

`review`, diagram capture and the repository's browser checks start Chromium through `tools/lib/browser.ts`. playwright-core alone runs only the one revision it pins (`npx playwright-core install chromium` downloads it), so the launcher looks wider, in this order:

1. `CHROMIUM_EXECUTABLE_PATH`, if set, and nothing else: an executable that does not exist is an error, not skipped.
2. Playwright's pinned revision, headless shell before the full build, in `PLAYWRIGHT_BROWSERS_PATH` if set (`0` means playwright-core's own folder), otherwise in Playwright's cache (`~/.cache/ms-playwright`, or `$XDG_CACHE_HOME/ms-playwright`; `~/Library/Caches/ms-playwright` on macOS).
3. Other complete Playwright Chromium builds in that folder, newest revision first, headless shell before the full build.
4. Chrome and Chromium installed on the system: `google-chrome`, `google-chrome-stable`, `chromium` and `chromium-browser` on `PATH`, then on macOS `Google Chrome.app` and `Chromium.app` in `/Applications` and `~/Applications`. `RAYNER_SYSTEM_CHROMIUM=0` leaves these out.

A candidate from steps 2 to 4 is used only once it has launched, reported a major version within four of the pinned build's (Playwright drives Chromium over CDP, which changes slowly, but a build far from the pinned one can launch and then fail mid-run), and rendered a page; otherwise the next is tried. When none can be used, the command says how to install Chromium and lists each candidate it passed over with the reason.

`review` prints one line to standard error naming the build, for example `Chromium 153.0.8010.12: /opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell (Playwright revision 1243; playwright-core's pinned revision 1248 is not installed)`, and its receipt (`review.json`) records it as `browser: { name, path, version, source }`, where `source` is `CHROMIUM_EXECUTABLE_PATH`, `pinned`, `installed` or `system`. `demos:review` prints the same line and records the same field in each shard's receipt.
