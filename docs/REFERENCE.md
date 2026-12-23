# Reference

[The tutorial](TUTORIAL.md) builds an explanation of JavaScript sorting, and [writing your own explainer](WRITING.md) writes one from `rayner init --blank`, with what `check` prints at each stage; the [feature index](FEATURE-TOUR.md) points from each authoring feature to the code it takes and an explainer that uses it. [Publishing](PUBLISHING.md) covers hosting and embedding a page.

This page covers the explainer layer: the stage, diagrams, checks, the command line and the page. The engine underneath has its own guides, and [the engine map](ENGINE.md) lists them by module, states the five invariants the checks below enforce, and defines the three records (trace, evidence and receipt) these pages refer to.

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

Start with the [narrative](DOMAIN-MODEL.md). A narrative with local examples needs no model setup or drawing code. Rayner turns named text, number and boolean fields into labelled rows.

When an earlier decision affects the next one, supply a `model` function that returns the initial facts and a `draw` function or list of functions that reads them. With these shared drawings, a narrative step can keep the facts, replace the whole `state`, or `change` just the named fields. For a sequence of legal moves, supply `events` and `next` and use `send` to tell the story. [Hanoi](../scenes/tutorial/hanoi/scene.ts) uses the same rules in the narrative and in model tests. For a [geometric proof](../recipes/how-rayner-works/scene.ts), a timed `change` can slide the pieces without defining any events.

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
- `meta.player` styles this explainer's player; every field is optional. `meta.player.accent: true` colours the primary action and links with the current scenario's stage accent; `meta.player.paper: true` uses its paper for the page and the tile's surface; `meta.player.corners` is `'rounded'` (the default) or `'square'`; `meta.player.minStageWidth` is a standalone page's preferred minimum stage width in CSS pixels, at most 4096; and `meta.player.outline: true` names every step in the steps rail from the start. Without them the player is neutral greys with an ink primary action. [The tile](#the-tile) says how each applies and when a colour is refused.
- `meta.textContext: 'explicit'` gives text the shaping of the scene that creates it, not of whichever scene is running. Pass `shaping: this.textShaping` (the scene's `TextShaping`) to `Text`, `Code`, `MathTex`, `Axes` and the other primitives that draw text; stage headings, cards, code blocks, annotations and diagram labels take the scene's shaping themselves. It matters for a scene with [requested lettering](#lettering-on-request) that may run beside a scene with other faces: without it, `new Text(...)` takes the running scene's shaping, so such scenes run one at a time across their awaits ([explicit lettering contexts](LETTERING.md)).
- `meta.lang` (BCP 47, default `en`) is the language of the page. The main player's own words (`app/embed-strings.ts`) and the generated picture descriptions (`explain/words.ts`, whose `families` name each diagram family and its parts) exist in English and French. On a page in any other language both are English, and the descriptions are marked `lang="en"`; `Picture.lang` in the trace records a description's language when it is not English.
- A step's metadata (`StepMeta`) holds its `title`, `line` and `caption`, strings, and its `kind`, a `StepKind` from `rayner/explain`: `'short' | 'main' | 'detail'` (default `'main'`). The engine types and reads only `caption`, for the hold below; `rayner/explain` declares the other three on `StepMeta`, so each is typed wherever it is loaded. Additional metadata fields remain available. `this.step` copies the metadata as JSON when the step begins, so a later change to the object changes nothing recorded, and a value that is not JSON (a function, a class instance) throws, naming its path.
- Step names are URL identifiers. They must be non-empty and unique in every scenario, ignoring case, since a step with a share page names a file (`Push` and `push` are one file on macOS and Windows). A step whose name is letters, digits, `-` and `_`, and not a device name, gets a share page; any other keeps its query link.
- `this.state` is the model and `this.shown` what is shown apart from it; [engine fundamentals](ENGINE-FUNDAMENTALS.md#steps-state-and-evidence) says what belongs in each and how the trace records them (the stage's computed picture description is under `derived.picture`). The scene initializes both fields ([typed state](#typed-state-and-shown)). State and recorded evidence hold plain JSON objects, arrays, strings, booleans, null and finite numbers. Object fields whose value is `undefined` are omitted; array holes, undefined array items, functions, symbols, bigint, class instances and cycles fail with a field path. `JsonObject` and `JsonValue` (from `rayner`) type such data: an object of JSON values, and one value. Compute values with a model, show its result, and test that each step's state equals the model's (`assertStepState` in `rayner/testing`, [an explainer's test](#an-explainers-test)).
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
- `this.frame` is the camera; [the camera guide](CAMERA.md) covers it. [`s.focus`](#stage) moves it while keeping the heading on screen.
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
- For one continuous picture, put `draw(state, context, shown)` on the first step or on `explain`. Omit `draw` on later steps to keep the picture. Initialize the model on the scene. Each step can replace `state`, `shown` or both. Missing fields keep their previous values. The trace records the model in `before` and `after`. A shared `describe(state)` can put geometry into words. [Example](DOMAIN-MODEL.md#state-presentation-and-a-picture)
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

## Engine output and admission

`Text` is the primitive that shapes and draws a line of text; a scene draws its words with the drawing kit's [`label`](#drawing-kit), which makes a `Text` held to the type scale's phone floor. A new `Text` starts with its advance box centred on the origin, before `moveTo` or another positioning call. Its ink can be asymmetric within that box.

`Scene.add` keeps a child inside an already visible parent rather than painting it twice. Adding a parent replaces its descendant roots; re-adding a root moves it to the front. `replace` likewise keeps one painted occurrence per descendant and rejects inserting an ancestor into its own descendant.

`toSvgString` and `StringSink` accept a positive safe-integer pixel `width` (default 1280). There is no 4096px limit on local SVG export. Their `background`, the scene's paper (`scene.colors.paper`) unless given, accepts `#rgb` or `#rrggbb` and writes lowercase `#rrggbb`; named CSS colours and coercible objects are rejected. Arbitrary paint strings on shapes are escaped as XML data, with characters illegal in XML 1.0 removed.

`shaperFor(font)` returns the embedded face's `Shaper`, a function `(text, size) => Run` (`glyph` measures advances with it). It accepts exactly the strings `sans` and `mono`. TypeScript's font type does not replace runtime validation for JavaScript callers.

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
| `await s.declareDiagrams({ name: source })` | What `explain({ diagrams })` calls: measure each [declared diagram](#a-diagram-in-a-step) once, in its `box`, so `s.drawing.diagram(name, picture)` draws it whole in any picture |
| `s.diagramView(d, (state, shown) => ({ marks, notes, dim, prefix }))` | Show diagram `d` by a view that draws its marks, notes and dimming from state, usually from `shown` ([below](#diagrams)), both typed from the scene, and returns a `DiagramPicture`; `s.diagramView` returns the `View`, which takes the live diagram's place. Update the marks with `await s.action({ shown })`. Called again while that view shows `d`, or after `s.liveDiagram(d)`, it gives the same view, redrawn with the new draw; after `d.hide()` or `s.clear()`, a new one |
| `await s.liveDiagram(d, () => d.reveal(ids))` | Run an edit on the same diagram. Clear obsolete marks before changing its source. The stage redraws its view even after a refused edit, unless hidden, cleared or replaced. If both the edit and redraw fail, an `AggregateError` reports both and the diagram remains live. |
| `s.liveDiagram(d)` | Use the one-argument form to leave the diagram live or replace its draw. A walk can run over the existing view. |
| `await s.card((state, shown) => ({ rows, title, lit }))` | For values drawn from state, return the rows and any card options together. Rayner enters and keeps the view, and keys its parts. Use `s.action({ change, shown })` to update the model and highlight together. The card and code callbacks reserve the `stage:panel:` prefix for generated keys. |
| `s.card(rows, { at, align, width, title, columns, size, direction, lit, key, panel })` | Labelled values: the drawing kit's `card(s.drawing, rows, options)`, faded in and kept; gives the `Card`. `columns` puts values side by side under headings; `direction` overrides the stage's field order; `lit: { row, as }` puts a bar on a row ([below](#card-and-codeblock)) |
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
| `s.opening(...subjects, { keep, zoom }?)` | Name the keys or mobjects a phone's opening close-up should hold together this step ([below](#the-phones-opening-emphasis-and-review-subjects)); with `{ keep: true }` last, for this step and every later one until another kept opening replaces them (none clears them), though a step's own `s.opening` still wins for that step |
| `s.look` | The colours to draw with, each reading on this paper ([colours](#colours)) |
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

On stages under 600 px wide, each step opens on a close-up. The reader can [tour the rest of the picture](#controls-and-accessibility). The player skips a pan if an earlier stop already showed that entire area at the same or greater magnification. Three inputs guide framing and review.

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

The stage's own diagram calls, which build a diagram in, walk it and enlarge it, are part of the [engine testing reference](#stage):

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

`reveal`, `walk`, `enlarge`, `morph` and `hide` are [actions](#actions): await one, or play it with others. `morph` reads the next diagram's layout when it is called, and a `play()` waits for that.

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

These are the engine's own features, imported from `rayner` (machines from `rayner/drawing`) and used beside the helpers. Each guide explains one feature and ends with "In the explainers", what the scenes named here do with it; [the engine map](ENGINE.md) lists the guides by module. What you draw with them is a native drawing: keep it with `s.keep` or `s.present`, with `describe` when it has no text of its own ([stage](#stage)).

<!-- generated from test/public-names.json by `node tools/repo/public-names.ts --write`: engine features -->
| Feature | What a scene uses | Guide | Used by |
| --- | --- | --- | --- |
| Matching transforms | `new Transform(a, b, { match })`: `'text'`, `'shapes'` (`shapeKey()`), `'key'` or `{ by: 'key', text, unkeyed, fallback }` (keyed components), or your own key; `summary()`, `pairs`, `removed`, `added` | [Matching](MATCHING.md) | `match: 'text'`: `exgit`, `float-sum`, `ring-buffer`; `match: 'shapes'`: `exgit`, `glyph`; `match: 'key'`: `periodic-groups`, `ring-buffer`, `statecharts`, `string-length`; `summary()`: `glyph` |
| Diff-driven code morph | `new TransformDiff(before, after, { hunks })` and its `plan`; `diffLines`, `parseUnifiedDiff` for hunks | [Diff-driven](MATCHING.md#diff-driven) | `TransformDiff`: `unified-diff`; `hunks`: `unified-diff`; `diffLines`: `ical-recurrence`, `unified-diff`; `parseUnifiedDiff`: `unified-diff` |
| Emphasis that stays | `SurroundingRectangle`, `Cross`, `Brace`, `BraceLabel`, `Circumscribe({ keep: true })` | [Emphasis](EMPHASIS.md) | `SurroundingRectangle`: `glyph`, `ring-buffer`, `state-machine`, `string-length`, `unified-diff`; `Cross`: `latest-search`, `string-length`, `token-bucket`; `Brace`: `float-sum`, `galton-board`, `unified-diff`; `BraceLabel`: `exgit`, `glyph`; `tip()`: `unified-diff`; `putAtTip()`: `float-sum`, `galton-board`, `unified-diff`; no explainer yet: `Circumscribe` |
| Charts of the model's numbers | `NumberLine`, `Axes` with `plot`, `lineGraph`, `bar`, `dot`, guide lines, `areaUnder` | [Graphing](GRAPHING.md) | `NumberLine`: `float-sum`; `Axes`: `galton-board`, `seasons`, `token-bucket`; `plot`: `galton-board`, `seasons`; `lineGraph`: `token-bucket`; `areaUnder`: `galton-board`; no explainer yet: `bar` |
| Pictures rebuilt from state | Select drawings with `draw: [left, right]`. Use `change` for the model, `shown` for emphasis and `opening` to frame details. Check with `assertViewFollowsState` in `rayner/testing`. | [Views](VIEWS.md) | `model or presentation inputs`: `2password`, `agentic-mermaid`, `analemma`, `birthday-paradox`, `bloom-filter`, `cache-policies`, `cert-renewal`, `exgit`, `ext4-space`, `font-metrics`, `foucault-pendulum`, `galton-board`, `glyph`, `great-circle`, `gtfs`, `henge`, `ical-recurrence`, `isdigit`, `lantern`, `latest-search`, `melody-rhythm`, `monty-hall`, `oauth-pkce`, `pen-and-pencil`, `periodic-groups`, `pg-page`, `poppy`, `poppy-browser`, `poppy-conversations`, `poppy-coverage`, `poppy-discovery`, `poppy-refusals`, `poppy-sessions`, `poppy-sign-in`, `python-dict`, `quotient-familial`, `reservoir-sampling`, `ring-buffer`, `seasons`, `send-sync`, `state-machine`, `statecharts`, `string-length`, `tailwind-gamut`, `token-bucket`, `traffic-policy`, `tutorial/breaker`, `tutorial/door`, `tutorial/hanoi`, `tutorial/lru-mru`, `tutorial/sort-as-text`, `unified-diff`; `drawings together`: `analemma`, `cache-policies`, `cert-renewal`, `float-sum`, `pen-and-pencil`, `periodic-groups`, `reservoir-sampling`, `seasons`, `string-length`, `tutorial/hanoi`, `unified-diff`; `stateAt`: `analemma`, `foucault-pendulum`, `galton-board`, `great-circle`, `henge`, `periodic-groups`, `seasons` |
| Parts of a line of code | `code.span`, `code.token`, `code.lineSpan`; `new Code(lines, { spans })` with spans from `tools/repo/tokens.ts` | [Code](CODE.md) | `code.span`: `state-machine`; `code.token`: `exgit`; `spans`: `state-machine`; no explainer yet: `code.lineSpan` |
| Saved states, copies, sequencing | `saveState()` and `new Transform(m, 'saved')`, `new Transform(a, b, { fromCopy: true })`, `Succession` | [Animations](ANIMATIONS.md) | `saveState()`: `unified-diff`; `Transform(m, 'saved')`: `unified-diff`; `fromCopy`: `float-sum`; `Succession`: `latest-search`, `monty-hall`, `oauth-pkce`, `poppy-conversations`, `poppy-discovery`, `poppy-sign-in`, `ring-buffer`, `state-machine`, `statecharts`, `token-bucket`, `unified-diff`; no explainer yet: `restore()` |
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

A link names a scenario by its values. The page checks them against the scene's settings as it loads: a value that is not one of its setting's options, or a setting the scene does not declare, is refused with the value named, and the page opens the default scenario instead (fork shows a refused link); a malformed declaration fails every command (`static settings:`). For tests and tools, `rayner/testing` has `withSettings(Scene, values)`, which binds a scenario's values, a `Settings`, to a scene class, an `ExplainerClass` (a `Scene` class with its optional `meta` and `settings`), without mutating the class, and refuses values that are not the scene's as the page does; and `loadProject`, which traces every scenario ([an explainer's test](#an-explainers-test)).

## Inspect one moment

`rayner see <scene> [step] [--scenario id=value]` prints one resting step. `--link` takes a copied player URL, its query or a published `/<id>/<step>` URL in place of step and scenario. Quote the link in the shell. The command reads the query locally and runs the **local** source. It never downloads the linked page. Use the same revision. For a renamed HTML file pass just the query. A bad setting, missing step or rejected event fails the command. The player itself can recover to a valid prefix.

```sh
rayner see door --link '?step=locked&sent=unlock,open' --json --out open.svg
```

`--json` writes `{ id, values, step }` to stdout with the same `StepDescription` as `describe`. When the link supplies reader events, `step` remains the authored resting step. A separate `live` object gives the log origin (`from`), `sent`, resulting model `state`, `shown`, `derived`, optional `watched`, button `choices` and text `drawing`. Here the story ends locked and the reader leaves the door open. `--out` always saves the requested picture as SVG. The output focuses on one moment. Project collection still loads the scene and its scenarios.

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

## Testing and tooling API

The package has an entry point per audience. A scene is written with `rayner` (the engine, which also draws a scene's frames outside the built page, for a host page or a tool), `rayner/model` (pure rules), `rayner/explain` (narratives and settings), and `rayner/drawing` (representations, diagrams and motion). Two entry points are opt in: `rayner/geo` (`seenFrom` and the globe) and `rayner/extras` (animations, a shape and easings built on `rayner` alone, the worked example of [extending Rayner](EXTENDING.md)). `rayner/testing` is for an author's tests, scripts and tools, and the `rayner` command is built on it; no scene may import it (`test/scene-imports.test.ts`). It is public, and kept stable like the drawing API.

| Export | From | What it is for | Guide |
| --- | --- | --- | --- |
| `renderFrame` | `rayner` | The scene at one frame or step, without drawing the frames before it; `renderFrame(Scene, step.frame1, sink)` draws a step's resting picture | [Scene outputs](SCENE-OUTPUTS.md#time-and-step-semantics) |
| `toSvgString`, `StringSink` | `rayner` | One SVG frame, with its `SvgOptions`; every frame | [Scene outputs](SCENE-OUTPUTS.md#public-output-apis) |
| `traceScene`, `TraceSink` | `rayner/testing` | Every step's timing, state before and after, authored `shown`, computed `derived` and evidence, in one run, typed from the scene class (`TraceOf`, `Jsonified`) | [Scene outputs](SCENE-OUTPUTS.md), [fundamentals](ENGINE-FUNDAMENTALS.md#steps-state-and-evidence), [typed traces](#typed-traces) |
| `loadFonts` | `rayner/testing` | Load the embedded fonts before drawing text outside a scene's run | [Scene](#scene) |
| `exploreModel` | `rayner/testing` | Each reachable state with a shortest event path, or an error if truncated | [Model tests](MACHINES.md#test-the-model-before-drawing) |
| `describeExplainer` | `rayner/testing` | The explainer as one JSON object: scenarios, steps, state, pictures in words and as text | [Describe](#describe) |
| `withSettings` | `rayner/testing` | A scene class bound to one scenario | [Settings](#settings) |
| `withIntent` | `rayner/testing` | A scene class with its script's intent adopted afresh, as the command adopts it, for a test that runs it directly | [Scene](#scene) |
| `loadProject`, `loadSnapshots` | `rayner/testing` | An explainer loaded from its folder, as the command runs it: its script's intent, its pinned snapshots and lettering, and every scenario's typed trace; or its pinned snapshots alone | [An explainer's test](#an-explainers-test) |
| `pictureWordsAt` | `rayner/testing` | A step's picture in words, as the stage's description and the player's list say it | [An explainer's test](#an-explainers-test) |
| `diagramFindings` | `rayner/testing` | A pinned snapshot's verifier warnings, each with the part it names, as `d.findings()` gives them | [Diagrams](#diagrams) |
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
| Phone at live steps | At a [live step](MACHINES.md#the-player), a label that a state the machine reaches shows (the step's own picture included) reads under 12 px on a 390 px phone's 358 px stage on the whole picture, and under 12 px in every close-up of the step that holds it whole. After each press a phone shows the whole picture, with the step's close-ups one Next view away, so every label must read in one of those views: a label set at 0.54 or more with the camera at home reads 12 px on the whole picture (the Poppy series sets every label at 0.56, 12.5 px), and a smaller one must sit whole inside one of the step's close-ups, the views the player plans for what the step changed and for the subjects `s.opening` names. A label no close-up holds whole counts at its whole-picture size, as the review counts what a press changed; naming the machine's views with `s.opening` at the live step gives each of their labels a close-up. Close-ups are estimated at the minimum 358 × 201.375 px stage geometry, as for `minLabelPx390`; the stage's heading is left out, since a phone draws it as page text. A machine that never plays is live nowhere and is not held to it |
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

The phone sizes of resting steps are reported, not gated; every demo scenario reports no label under 12 px. A live step's are gated (Phone at live steps), since after a press the player shows its whole picture rather than a close-up of what the press changed. A resting step that is not live has no whole-stage floor of its own: when it has close-ups, the player opens on them, and when it has none, every label near what it changed already reads 12 px on the whole picture, so a smaller label there is context that an earlier step changed, and planned close-ups for; `rayner review` measures what changed at each resting step on the served page. A close-up zooms on top of the author's camera, so its sizes multiply the camera zoom by the close-up's.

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
| `describe <scene>` | [`describeExplainer`](#describe) as JSON: every scenario and step, with words, state, what changed and the picture in words and as text |
| `version` | Print the command's version, which is the `rayner` package's; `--version` does the same |
| `help [command]` | Show the workflow, or one command's usage, options and examples; `-h` and `--help` also show help |
| `see <scene> [step]` | One step of [`describeExplainer`](#describe)'s description: its resting picture drawn as text, then its title, caption, the picture in words and what its displayed input changed (`key: before → after`, as `describe`'s `changed`). The last step by default; needs no browser, so an agent can read a scene from a terminal |

| Option | Applies to | Effect |
| --- | --- | --- |
| `--out <path>` | `check`, `review`, `build`, `preview`, `describe`, `see`, `contact-sheet`, `film` | The output file; for `check`, the report's directory; for `review`, a report directory or an `.html` destination; for `see`, the resting picture as SVG (nothing is written without it). `describe` prints JSON unless given a file. Other defaults are under `out/` in the current directory |
| `--refresh` | `snapshots`, `preview` | Recapture every diagram |
| `--shared-runtime` | `build`, `review` | Load the runtime from `rayner-runtime-<id>.js`, written beside the page, instead of carrying it ([shared runtime](#shared-runtime)) |
| `--integrity` | `build`, `review` | With `--shared-runtime`, add the runtime's Subresource Integrity hash to its tag; the page then works only from a web server, over HTTP or HTTPS, not from disk ([shared runtime](#shared-runtime)) |
| `--still` | `build` | Write a [still page](#still-page): each step's resting picture drawn at build time, with no engine |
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

## Page

`build` writes one self-contained HTML file: one explainer, all its scenarios, a poster, sources and licence notices. It makes no network requests and uses no storage. With `--shared-runtime` it loads one file beside it instead of carrying its runtime ([shared runtime](#shared-runtime)).

Opening a setting records its drawings, camera and phone layouts together in one pass. Stepping between resting pictures and resizing reuse that recording. The player keeps the two most recent settings. Playing motion, sampling between stops and trying live events can run the scene again. If a new setting fails to load, the page keeps the previous setting and reports the failure.

Diagram payloads are compressed losslessly inside the page and decoded with the browser’s native `DecompressionStream` API before the player starts. Without JavaScript the reader sees the opening poster and caption, plus any sources. Builds enforce limits of 1.5 MiB for raw HTML and 450 KiB for its gzip representation, including the poster, and a scene may have at most 64 scenarios ([settings](#settings)), each of which adds to the page. Receipts report `bytes` and `gzipBytes`. Reduce scenarios or split an explanation that exceeds either budget.

### Shared runtime

Every page carries the same engine, player, shaper and embedded faces, about 500 KB of its 620 KB–1.1 MB. `build --shared-runtime` moves them into one file beside the page, `rayner-runtime-<id>.js`, named by a hash of its contents, so every page built by one Rayner version loads the same file and a browser fetches it once. The page keeps its scene code, data, poster, style, sources and licence notices. The collection build and `site:export` build every page this way.

| | Portable page | Shared-runtime page |
| --- | --- | --- |
| Files | One HTML file | The HTML file and the runtime beside it |
| Opened offline, from disk | Works | Works, with the runtime in the same folder |
| Without its runtime, or beside another version's | Not applicable | Shows the poster, the caption and the page's failure message |
| Script policy | Each inline script by its hash | Also `'self'`, for the runtime beside it |
| Bytes a reader fetches | The page | The page, and the runtime on their first page (about 280 KB gzipped); afterwards the page alone, 20–176 KB gzipped across the collection |

The page and its runtime together must fit the page budget. The receipt's `runtime` records the file, its `id`, `bytes` and `gzipBytes`, the combined `firstVisit` and the header to serve it with, which the runtime's own `<file>.headers.json` also holds: `Cache-Control: public, max-age=31536000, immutable`, safe because a changed runtime has a new name. A build removes any other runtime in the output folder that no page there loads. The pictures are the same: the runtime holds one copy of every library module, and the page reads its classes and state from it.

The runtime declares its id, the hash its file is named by, and the page checks it before it starts, so a page runs only beside the runtime it was built with. The id check does not check the file's bytes: a changed file that still declares the id would run. By default the tag carries no Subresource Integrity attribute, because browsers refuse integrity checks on a file opened from disk.

With `--integrity` as well, the tag carries the runtime's SHA-384 integrity hash, and the receipt's `runtime.integrity` records it. The browser then refuses a runtime whose bytes differ, for example one altered by a cache or CDN in front of the site, and the page shows its failure message. Such a page works only from a web server, over HTTP or HTTPS: opened from disk, it shows the failure message too. The runtime must come from the same site as the page, as it does from beside it; a runtime moved to another domain would also need a `crossorigin` attribute and CORS headers, which Rayner does not add. Use it for pages you serve, when the runtime passes through anything you do not control.

### Still page

`build --still` writes a page with no engine. The build plays every scenario, draws each step's resting picture as SVG, and keeps the words `describe` gives for it: title, caption and picture description. A script of about 4 KB steps through them. Pictures that are identical in any two steps are stored once.

| | Player page | Still page |
| --- | --- | --- |
| Motion, close-ups, predictions, Try it here, Compare, essay | Yes | No: resting pictures only |
| Settings, links to a step (`?step=` and the settings), keyboard, the host API and `loader.js` | Yes | Yes |
| Without JavaScript | The first picture and caption | The same |
| Size | At least about 570 KB, 225 KB gzipped, mostly the engine and faces | Grows with its pictures |

A still page suits a short explainer. The tutorial starters come out at 190–580 KB, 30–81 KB gzipped, against about 225 KB gzipped for their player pages. A long explainer's pictures outweigh the engine: `token-bucket` is 250 KB gzipped either way, and `bloom-filter`'s still page is over the page budget, which the build says. Its receipt has `"kind": "still"` and counts `pictures` and `pictureBytes`. `review` checks the player page; check a still page by opening it.

### URL parameters

| Parameter | Effect |
| --- | --- |
| `step=<name>` | Open at that step's resting picture |
| `mode=essay` | Read the selected story straight through. Use `rayner.mode=essay` when a scenario setting already uses `mode`. |
| `<setting id>=<value>` | Choose a scenario; missing settings use defaults |
| `theme=light\|dark\|auto` | Player chrome only; default `auto`, the device's scheme. The loader passes the host page's scheme |
| `parentOrigin=<origin>` | Set by the loader; the exact HTTP(S) origin that receives resize and step messages and may send goto messages |

Unknown setting IDs are ignored. An unknown value for a declared setting resets every setting to its default, and a notice names what was wrong. A step the scenario lacks opens the first step, with a notice. Events in `sent` are checked against the step's machine before anything is drawn: the longest prefix it takes is replayed, and a notice names the first event it refused or that is past where the story stops; events for a step with no machine are left out, with a notice. Showing another step, switching scenarios or opening a link without `sent` clears the events. Switching scenarios keeps the step by name. Back and forward restore scenario, step and events. Copy link keeps scenario, step and events and drops `parentOrigin`. On a page `site:export --origin` published, `<meta name="rayner:share">` names the share base and `<meta name="rayner:share-steps">` lists the published teaching steps. Copy link uses `<origin><path>/<id>/<step>` only for a listed step in the default scenario with no events sent. Other scenarios and detail steps retain query links. A share link drops `theme`.

### Read as essay

Choose **Read as essay** in the standalone player’s header to open the same scenario at the current section. For example, `hanoi.html?disks=3&mode=essay` lays out the three-disk argument. The essay uses the titles, captions and resting pictures recorded for that scenario. The main argument comes first. Supporting steps open under a separate disclosure. The player adds playback and sound.

**Compare** keeps a reference picture in place. Choose another moment or change one setting for that picture alone. The alternative uses the same named step in the selected scenario. If the step is absent, the page explains that absence. The control never substitutes another step at the same index. The two most recently requested alternate scenarios are cached.

**Try it here** can expose a slider for a recorded sequence or continuous motion.

The reader draws independent stills from the recorded scenario when advancing. It retains playback for a continuous interval, its landing, model moves and authored transitions. These behaviours require no additional author declarations.

**Open player** under a picture returns to that step. Returning to the original step keeps a supplied move or frame. Choosing a different step or changing the scenario drops that history.

### The tile

The interactive player is one tile. Everything the page shows is inside one bounded object with one edge and one surface: the card's header (the title, the page's one `h1`, and the scenario picker) over a rule, the stage mounted under it, the stepper row, the step's words, then closed rows for the steps (on a narrow page) and any sources, and a footer. By default, on a page at least 1100 px wide the steps rail is the tile's second pane, behind a rule that runs the tile's height; its list stays in view as the page scrolls. The footer holds the Rayner mark, linking to the project, and, inside any frame, **Open the explainer**, which opens the page at the reader's step and scenario in a new tab. Nothing is drawn over the stage. Outside the tile a standalone page has only its background. The player defaults to neutral greys with an ink primary action. Opt in on one explainer with `static meta = { …, player: { accent: true, paper: true, corners: 'square', minStageWidth: 880 } }`. All fields are optional: `accent` takes the current scenario's stage palette accent; `paper` uses its paper for the page and tile surface (replacing the former automatic 10% tint); `corners` is `'rounded'` (default) or `'square'`. Without a stage, colour cues stay neutral.

`meta.player.minStageWidth` sets a standalone page's preferred minimum stage width in CSS pixels, including in **Enlarge**. Only positive, finite numbers take effect; values above 4096 are capped. The floor stays within the available page width without horizontal scrolling, and stages below 600 px retain their close-ups. Above the default 1100 px breakpoint, the steps list stays below the card until the content area can hold the floor plus its 300 px rail. An 880 px floor needs 1180 px of content width, with additional room for page padding and scrollbar space. Wide standalone pages that opt in reserve native scrollbar space so opening content cannot make the rail repeatedly switch positions. The setting is written into that page's hashed stylesheet; pages without it retain their existing sizing, and raw iframes and loader embeds retain host-driven sizing. A short standalone window may need scrolling to reach **Next**. For example, periodic-groups opts into 880 px to keep its smallest full-table labels at least 12 px at 1280×720 and 1366×768; this does not guarantee legibility at every viewport width.

Colour cues accept opaque hex colours only. Each theme checks them independently: paper must retain text 7:1, secondary text 4.5:1 and the neutral accent 3:1; accent must reach 4.5:1 against the page, tile and its button text (it also colours small links). A rejected cue uses that theme's neutral default. A light palette will usually fall back in dark mode; an explicit `?theme=light` or `?theme=dark`, including in a frame, selects the matching checked cues. The build writes the default scenario's cues into the CSP-hashed stylesheet; scenario changes update the same custom properties. These cues affect only that explainer page. Each scenario's paper is in its [description](#describe) as `paper`.

### Controls and accessibility

The player keeps the title, picture, navigation and explanation in one card. **Next** plays a step and stops on its resting picture. Previous returns to the preceding step; a step-bar segment opens its named step. The bar counts teaching steps, not elapsed time. Implementation notes remain under **Details and sources** and retain direct links.

On a phone, **Next view** changes the framing of the current picture. It leaves the narrative step, model and link alone. Rayner can fit a readout into one view even when nearby source code needs more magnification. A live step also offers close-ups of unchanged labels, so a reader can consult the rules after trying an event. The whole picture keeps the spatial relationships the author drew.

Next stays above the prose so caption length does not move it. The current step's number, title and line lead into its caption in normal flow. On phones, zoom, copy-link and fullscreen tools follow the explanation; on wider pages they sit beside Next. Score audio controls remain immediately below their picture. The stage is keyboard-focusable, names its current subject and exposes a picture description. During playback it is marked `aria-busy`.

Live event controls sit beside the picture in the wide rail. On narrow pages they follow the picture's navigation and precede the prose, so an event's result and its button can remain visible together.

Scenarios appear beside the title. By default, the step list is a side rail at widths of at least 1100 px and a closed **All n steps** disclosure below the words otherwise. A standalone width floor can defer the rail until it fits beside the picture.

A scene with [`meta.watch`](#scene) shows selected readouts below the caption: true model changes and current local, shown or derived values. Mixed rows use “At this step”; model-only deltas use “What changed”. Empty rows are hidden. Headings and captions use their natural height; they do not reserve space for another step's longer prose. On a standalone page the stage's height cap leaves room for the header, the stepper row, the step heading and the first two lines of the caption, so a reader at 1280 × 800 or 1366 × 768 sees the picture and the start of what it means without scrolling.

Drag the step bar to inspect the main story in either direction. Each segment is a real stop. Optional details stay in the steps list. Clicking a segment still jumps there, and dragging across many stops leaves a single address in browser history.

When the path includes [timed steps](VIEWS.md#one-clock-several-pictures) or a guided sequence with several events in one `send` array, a slider replaces the segments. The focused slider’s arrows move by a frame, a completed move or a still. Home and End reach the ends of the story. Previous goes directly to the earlier stop. Next from inside a step lands on its endpoint. A copied link preserves a frame (`?step=high&rayner.frame=60`) or a move within that step (`?disks=3&step=clear&rayner.move=2`). A plain step link opens at rest. The reader’s own moves use the separate `sent` history. A guided move is an observation of the author’s route. Live controls become available at the authored landing.

The steps rail and the step bar name a teaching step only once the reader has reached it, or a later step: until then the rail shows its number ("Step 4") without its line, and its bar segment is named "Step 4 of 10". A later title such as "Answer: …" therefore cannot answer an earlier question. Reached steps stay named across scenarios, by step name. A scene whose rail is a reference outline rather than a sequence of questions can show every title from the start with `static meta = { …, player: { outline: true } }`.

Predictions and reader questions are author metadata. Playback does not pause to collect answers. Readers can return to an earlier step or choose another authored setting.


At the last resting step, Next becomes **Start again**. A scene with settings also offers **Try ‘Option’**, which opens the next option of its first setting from step one. On phones this secondary action sits with the tools after the explanation. The right-arrow key does nothing at the end.

The player ignores event lists in old links. It restores the recorded story at the selected step.


Previous, Next, Zoom in, Zoom out and Whole picture name their key in their tooltip ("Next step (→)") and in `aria-keyshortcuts`. The footer carries one quiet, permanent line between the mark and the way out: "← → to step · drag to explore" on a fine pointer, "Drag to explore · tap to jump" on a coarse one, chosen by `matchMedia('(pointer: coarse)')` and followed as it changes. The page stores nothing, so the hint is never dismissed; it wraps on a narrow card and is hidden at 360 px and under.

The steps rail shows words only. Pictures of each step, drawn in the reader's browser in idle time, were built and measured against a budget and left out: at 4× CPU throttling some of their tasks took 92 to 246 ms of main-thread time, over the 50 ms allowed ([the evidence](https://github.com/adewale/rayner/blob/ce11e0ac611cc7b4babc24a573039ef96f179c3f/docs/evidence/player-guidance/README.md)).

The stage's accessible description is a one-sentence summary of the picture. "What the picture shows", under the caption, opens the full description: each diagram, card, code panel and described drawing, with what is marked, dimmed or changed in this step.

The stage takes focus from Tab or a click. With the stage focused, `+`, `-` and `0` zoom and reset, and arrow keys pan when zoomed. Otherwise left and right arrows change step, except on a button, link or field; on a page that has just loaded, before the reader clicks anything, they change step too. In a frame the arrows work once the frame has focus, so the page never takes a key from its host. In the step bar only the current segment is a Tab stop; there left and right arrows change step, Home and End go to the first and last step, and focus follows the current segment. Pinch, Ctrl-scroll and double-click zoom; when zoomed, drag pans and a click recentres on the point clicked. Zoom goes up to 6×, keeps its place across steps, and resets when the scenario changes. It narrows the stage's SVG `viewBox` inside the author's camera (`ReaderSink` in `app/embed-zoom.ts`) rather than scaling the element, so the drawing stays sharp, the page does not move, an author's camera move keeps playing under it, and **Whole picture** shows the author's frame. A stage under 600 px wide is taller than the picture's 16:9 when the scenario on show has close-ups, so a close-up shows the picture's full height where it fits, and a step needs fewer views: as tall as the scenario's most zoomed close-up uses, up to 4:5, and the same height on every step of the scenario. A scenario with no close-ups at that width (every label already reads at 12 px on the whole picture) keeps a 16:9 stage, so the whole picture, and a live step, fill it. The stage is never shorter than 16:9, and on a standalone page never so tall that the stepper row and the caption's first lines leave the screen. The margin around the picture is the scenario's paper. On such a stage, each step opens on a close-up of what it changed (what it brought new before what it only moved or scaled, such as a panel carried aside), zoomed whenever a label near the change is under 12 px so that it reads at 12 px, and kept below the heading the stage draws, zooming a little further when that is what it takes. On screens of every size the step number, title and line appear beneath the controls. Resizing preserves the drawing. A view count and **Next view** button, in one row under the stepper row, let readers inspect the step's other close-ups without advancing the step. The row is hidden when the step has one view. On a step with more than one view the footer's hint says how Next view differs from Next, and Next view names that hint as its description. The close-ups that show what the step newly [emphasised](#the-phones-opening-emphasis-and-review-subjects) come right after the first, then the rest of the change, each group in reading order from the first. The small map moves through the same views. On a phone, choose **Whole picture** beside **Next view** to see the context. Tap a part of the picture to go straight to a close-up that contains it. The step and its model state stay the same. **Whole picture** shows the author's frame and keeps it for later steps, and the crosshair button brings close-ups back. A vertical swipe scrolls the page; a sideways drag or a pinch moves the view. With reduced motion, the previous picture crossfades into the step's resting picture instead of playing.

Tab order follows the card: scenario picker, stage and optional audio controls, step navigation, explanation disclosure, secondary tools on phones, steps row (narrow), sources when present, then footer links. On wider pages the secondary tools sit with step navigation. On a wide page the rail pane follows the card, so its list comes after the footer.

### Embedding

- **Framed mode.** Inside any frame the page marks its root `data-framed` before its body is laid out (a one-line inline script, pinned by its own hash in the CSP). Its body is then transparent and `#content` unpadded, so the host's background shows around the tile and at its rounded corners; the tile keeps 1 px inside the frame so its edge is drawn.
- **Colour scheme.** A browser may paint an opaque canvas under a cross-origin frame whose colour scheme differs from its host's. The loader therefore resolves `theme` `auto` (or none) to the host page's computed `color-scheme` (dark when it allows only dark, or allows dark and the device prefers it; otherwise light) and passes it as `?theme=`. A raw iframe should pass `?theme=light` or `?theme=dark` to match its host; without it the device's scheme is used.
- **The way out.** The loader appends nothing but the iframe. The page's footer carries **Open the explainer** in any frame, with or without `parentOrigin`.
- **Known heights.** `demos:build` measures each page as the loader frames it, at 390, 640 and 900 px wide, default scenario, first step, and writes `out/explainers/<id>/embed.json`: `{ "schema": 1, "aspect": "16/9", "heights": { "390": n, "640": n, "900": n } }`. `site:export` copies it beside the page as `<id>.embed.json`.
- **oEmbed.** With `--origin`, `site:export` writes `<id>.oembed.json`, a `rich` oEmbed 1.0 response fixed at 640 px wide (a static host cannot honour `maxwidth`; the iframe shrinks with `max-width:100%`) whose height is `heights["640"]` and whose thumbnail is the poster, and puts `<link rel="alternate" type="application/json+oembed" …>` in each page's head.

### Resize protocol v1

```ts
{ type: 'rayner:resize', version: 1, height: 742 }
```

- The page measures its content root, rounds up, and posts only changed heights, only while framed, and only to the exact `parentOrigin`. It measures on load, on each `ResizeObserver` callback, and whenever the player settles on a step, because browsers can stop rendering an offscreen cross-origin iframe.
- The parent accepts a message only when `event.origin` equals the artifact's origin and `event.source` is that iframe's window. Origin alone cannot tell two embeds from the same host apart.
- Only that type and version, with an integer height from 1 to 100,000, is accepted. The message carries nothing else.

### Host-page API v1

Under the same rule as the resize message (framed, with a valid `parentOrigin`; accepted only from the expected origin and window), the page and its host exchange two more messages:

```ts
// Page → host, on every settled step. Nothing else: no captions or other content.
{ type: 'rayner:step', version: 1, step: 'request', index: 3, total: 4, settings: { request: 'miss' } }
// Host → page.
{ type: 'rayner:goto', version: 1, step?: 'request', settings?: { request: 'miss' } }
```

- The page posts `rayner:step` to `parentOrigin` wherever it dispatches its own `rayner:step` document event: once per settled step. `index` counts from 0. The index and total refer to the complete source sequence, including optional detail steps. The player’s main step bar counts only the teaching path; use the stable `step` name to address either kind of step.
- The page accepts `rayner:goto` only when `event.origin` is `parentOrigin` and `event.source` is `window.parent`, and ignores every other message. It validates the step and settings as it validates URL parameters: an undeclared setting id is ignored, an unknown value resets the settings to their defaults with the same notice, and a step the scenario lacks opens the first step with a notice. Given settings replace those of the scenario on show; a request without a step keeps the step by name. The navigation replaces the frame's history entry rather than adding one.
- A raw iframe without `parentOrigin` neither posts nor accepts these messages.
- The loader dispatches `new CustomEvent('rayner:step', { bubbles: true, detail })` on the iframe for each accepted step message (`detail` is `{ step, index, total, settings }`) and calls `options.onStep(detail)`. `mountExplainer` returns its dispose function with a `goTo(step?, settings?)` method that posts `rayner:goto` to the artifact's origin; after dispose it does nothing. The script-tag form dispatches the same event. Parsing and validation are pure functions in `app/embed-protocol.ts`.

### Headers

`<page>.html.headers.json` is the response-header recipe: a CSP that pins the inline script and style by SHA-256, `connect-src 'none'`, no fonts, base or objects, and `frame-ancestors *`, plus `Cache-Control: public, max-age=0, must-revalidate`. `<page>.html.receipt.json` is the receipt: what the build produced, from which inputs. Its fields:

| Field | What it records |
| --- | --- |
| `version` | The receipt's format, 1 |
| `scene`, `title` | The explainer's id and page title |
| `sourceHash` | The scene's code bundled with what it imports from its own folder, the engine left out, with the checkout's and the author's folders replaced so the hash is the same wherever it is built |
| `engine` | A fixed label for the engine's lineage (`lantern@2c7bad5+explainer`), not a hash |
| `agenticMermaid` | The Agentic Mermaid release whose capture the snapshots replay |
| `snapshotHashes` | One hash per diagram snapshot the page carries |
| `letteringHash` | The outline lettering snapshot's hash, for a page that uses the [outline workflow](LETTERING.md) |
| `artifactHash` | The page's own hash |
| `scenarios` | Each scenario's `settings`, number of `steps` and `duration` |
| `bytes`, `gzipBytes` | The page's size, raw and gzipped, held to [the page budget](#page) |
| `headers` | The response headers above, as the header recipe holds them |
| `lettering` | For a page that asked for subset lettering, what it weighs ([lettering on request](#lettering-on-request)) |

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
| `npm run fonts:lettering` | Regenerate `vendor/lettering/`, the Latin Extended, Greek and Cyrillic of the same Inter and JetBrains Mono that [lettering on request](#lettering-on-request) cuts from; leaves `src/font-data.ts` alone (needs `fonttools` and `brotli`) |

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
