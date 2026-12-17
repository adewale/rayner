# Views: the picture as a function of state

Give `explain({ model, narrative, draw })` one drawing or a list of drawings for the same model. [The bucket](DOMAIN-MODEL.md#state-presentation-and-a-picture) shows how an author can change the count or the label independently. [Hanoi](WORKED-EXAMPLES.md#explore-a-puzzle) sends moves and lets the model compute the new state.

A list is enough for most stories. When you need to inspect the result of a change or mix it with other animations, let `async *narrative()` yield the same steps one by one. Rayner finishes each change before the next line runs. Take the stage argument only when you use it, for example to focus on a detail. The fragments with `yield` below belong inside that method.

## What should a reader be able to stop on?

Try dragging backwards to the instant before something changes. What can the reader compare? Make the difference visible from both directions.

- In [Git branches](https://github.com/adewale/rayner/blob/main/scenes/explainers/git-branches/scene.ts) the branch name moves. The old commits keep their places. Two adjacent stops let readers tell the difference between creating a commit and moving a name.
- In [Hanoi](../scenes/tutorial/hanoi/scene.ts) a single instruction to clear the largest disk takes several legal moves. Give a guided step its ordinary `send` array. The player lets readers inspect each completed move without requiring a caption per disk. The larger story still has four stops. The next stop offers its live controls after the smaller tower is in place.
- In [Great Circle](https://github.com/adewale/rayner/blob/main/scenes/explainers/great-circle/scene.ts) the route stays fixed while the viewpoint turns. A reader can stop halfway to see how one line bends on the screen. Here the intermediate states are part of the explanation, so the step supplies `stateAt(t)`.

A fade, a moving label or a cut can help someone follow a change. It does not by itself establish an intermediate state of the system. The step bar snaps to the authored stops for these transitions. Custom animation sequences keep the stops their author chose.

**Check the comparison in both directions.** Open a link to the later state in a fresh player. Go back and return. The words, highlights, counts and pictures should agree with the direct link. Give a trail its own extent when the date being studied can move back along it. Clear a highlight if its subject disappears. Recompute descriptions from the same facts as the drawing.

## Selecting pictures

Suppose you want to show the original square in [Pythagoras’s theorem](../recipes/how-rayner-works/scene.ts) before bringing in a second frame. Start with four copies and `slide: 0`. Reuse the first drawing so the reader keeps a fixed reference.

```ts
const narrative = [
  { id: 'gap', title: 'One square', caption: 'Each edge has length c.', draw: original },
  { id: 'copy', title: 'Two equal frames', caption: 'Compare the gaps.', draw: [original, rearranged] },
  { id: 'slide', title: 'The first rectangle', caption: 'The gap changes shape.',
    change: { slide: 1 } },
];
```

Omitting `draw` keeps the current selection. To remove the reference, select `draw: rearranged`. The proof starts with the three squares and the two competing calculations. It later pairs the original with an enlarged triangle, then with the rearrangement. The same selection works in a timed passage or alongside reader controls.

In the [Pythagoras construction](../recipes/how-rayner-works/picture.ts), follow the bottom corner of the gap as the angle arcs disappear. The two strokes marking the right angle stay put. When a shared drawing updates through a discrete `shown`, `state` or `change` step, Rayner keeps identical unkeyed vector marks at the same coordinates by default. You can leave those strokes anonymous. Give the moving triangle a key so the reader can follow it to a different place. Text and explicit `match` policies keep their own matching rules.

## Stills and motion in the same story

In [Galton Board](https://github.com/adewale/rayner/blob/main/scenes/explainers/galton-board/scene.ts) a reader can trace three different routes into one bin. Later they can drag back through the falling balls and see exactly which landing increased a pile. Each step needs only the facts that explain its picture.

- In `explain`, a local illustration takes `example` and an optional `draw`. A full `state` changes what subsequent steps inherit. Moving the drawing between the step and the list leaves that choice intact.
- A moving picture takes `stateAt(t)` and `draw`. The sample at `t = 1` becomes the scene’s state. With inline TypeScript functions, annotate the parameter as `(t: number)` so the drawing can infer the returned fields.
- Across a timed step, use the same key for the same subject, such as the board. Give distinct projections their own outer keys. Rayner can then cut from a globe to a chart without inventing positions between the two.

For a changing count, compute the count and the bars from the same arrivals. A good test seeks to an instant twice, once from each direction, and counts the balls independently.

## One clock, several pictures

In [Manhattanhenge](https://github.com/adewale/rayner/blob/main/scenes/explainers/henge/scene.ts) a sunset passes through the middle of a street. The Sun continues to move. By the time its centre reaches the horizon, it is already behind part of a building. Give the street, map and graph the **same instant**. To make the alignment legible at any reading speed, end a step there.

```ts
const interval = (from: number, to: number) =>
  (t: number) => ({ utc: Math.round(from + t * (to - from)) });

yield { id: 'descent', title: 'In the gap', caption: 'The Sun lines up while still above the horizon.',
  stateAt: interval(start, aligned), runTime: 4.5, draw: [street, map, graph], describe };
yield { id: 'horizon', title: 'At the horizon', caption: 'The Sun has kept moving to the right.',
  stateAt: interval(aligned, sunset), runTime: 4 };
yield { id: 'inspect', title: 'Which sunset?',
  caption: 'Compare alignment with the instant the Sun touches the horizon.',
  events: ['alignment', 'horizon'],
  next: (_st, event) => ({ utc: event === 'alignment' ? aligned : sunset }) };
```

Here `start`, `aligned` and `sunset` are times in the model. `runTime` is playback time in seconds. Rayner samples `stateAt(t)` on a linear clock from 0 to 1, redraws all three views together and keeps the last sample. The state here is just `{ utc: number }` in milliseconds. Each drawing computes its geometry from that instant. Keep the same parts throughout each interval. The player provides pause, resume and replay.

**Next** plays to the next stop. From inside an interval it finishes at that stop. **Previous** jumps to the preceding one. When the main story includes timed motion, drag the slider in either direction to examine the same instant in all the pictures. Focus it and use the arrow keys to move a frame at a time, or Home and End to reach the ends of the story. Copying a link after scrubbing preserves the selected frame. A plain step link opens at the stop. With reduced motion, Next jumps too and the slider still works.

Start each interval at the preceding stop when the motion is continuous. If the story cuts to a different view or starting state, scrubbing uses that new starting point. Ordinary stills stay discrete and optional details stay off the main path.

[The analemma](https://github.com/adewale/rayner/blob/main/scenes/explainers/analemma/scene.ts) uses this for a linear journey through a year of noons. The first half builds a trail. Later, the pointer goes back to May while the entire trail stays visible. The model keeps the day being examined and the last day included in the trail. Both drawings can reconstruct any stop from those values and the orbit. Store observations at intervals that mean something for the subject, independent of playback speed.

For a controlled comparison, let the reader change one input. The skyline event returns `{ ...night, skyline: night.skyline ? 0 : 0.5 }`. The time, date and position of the Sun stay fixed. The visible fraction and description change together. Undo and a link to the changed case come from the ordinary event history.

## Change one assumption

In the [analemma](https://github.com/adewale/rayner/blob/main/scenes/explainers/analemma/scene.ts) the reader has just seen a year of photographs at noon. Is the orbit’s oval shape responsible for the figure eight? Leave the camera, clock, dates and tilt alone.

```ts
yield { id: 'round', title: 'Give Earth a circular orbit',
  caption: 'The two loops become equal. Why are there still two?',
  change: { eccentricity: 0 }, runTime: 2.6, draw: [camera, clock] };
yield { id: 'still', title: 'Take away the tilt too',
  caption: 'Every noon now lands in the same place.',
  change: { tilt: 0 }, runTime: 2.5 };
```

Both pictures read the same model. A step with `change` starts from the preceding state. With a duration, Rayner interpolates the named numeric fields from that fixed start, even when the reader scrubs backwards. Omit the duration for a discrete change. Use `stateAt(t)` when the model defines the path, such as a falling ball, or `send` for a legal move in a puzzle.

The Sun and the history of exposures are different readings of that model. Write `const exposure = s.observe(observations)` once and use `exposure(state)` in both pictures. The calculation reads the final exposure date, tilt and eccentricity. Moving the cursor to May changes the dot while the completed history stays put. Changing the tilt rebuilds the history. Derive it from the inputs so a reader who jumps straight to May sees the same year.

Give the same subject a stable name across pictures. For instance, key the two marks `sun:camera` and `sun:clock`. A step can use `opening: ['sun:', 'date', 'reading']` to keep the two marks with their readings on a phone. Use `shown` to draw a guide when the reader needs it and remove it afterwards. The guide changes what the reader sees while the orbit remains the same.

When changing representations also changes an assumption, say so at the transition. In Manhattanhenge, the ideal dome stops at the geometric horizon. The annual plot allows for the atmosphere bending sunlight. Half the Sun is still visible a little later, so the predicted peak moves. The street direction stays fixed and both models give two crossings.

## One change, several pictures

In the [proof](../recipes/how-rayner-works/scene.ts), change the length of a to resize the triangles in both pictures. Now scrub through the first slide. Only the right arrangement moves. Both drawings receive the same facts, but the reference always draws the starting positions.

```ts
yield { id: 'square', title: 'Equal frames', caption: 'Each frame contains four triangles.', draw: [original, rearranged] };
yield { id: 'slide', title: 'One rectangle', change: { slide: 1 }, runTime: 2,
  caption: 'Compare the area covered with the area revealed.' };
```

Each drawing takes `(state, context, shown)`. In a shared drawing list, `describe(state, shown)` can explain what is visible even when the geometry stays fixed. In the proof, the same triangle appears first with its two acute angles marked and then in a second frame. Use just `state` when that alone determines the description. For [a puzzle with legal moves](WORKED-EXAMPLES.md#explore-a-puzzle), supply `events` and `next`, give a step its `send` list and set `live: true` where readers can try their own move. For a custom transition that controls the paths of several independent pictures, use [Machine](MACHINES.md).

### Between other animations

Keep the first frame fixed. Let the second appear beside it. Move just one pair of triangles, then give the reader a chance to account for the space it uncovered.

```ts
yield { id: 'frame', title: 'Two equal frames', draw: original,
  caption: 'Both copies start with the same tilted square.' };
yield { add: rearranged };
yield { id: 'slide', title: 'One pair makes a rectangle',
  caption: 'The triangle uncovers exactly as much as it covers.' };
yield { change: { slide: 1 }, runTime: 2 };
```

Without an `id`, each change continues the same step. Supply a complete `state`, a complete `shown`, or both. An omitted input keeps its value. For example, `yield { shown: {} }` clears optional emphasis. To retain other fields when changing one, use `yield { change: { a: 2 } }`.

Rayner copies the supplied inputs before playing each change. When it plays, it applies them together and redraws the scene's attached model pictures, including cards, code and diagrams drawn from state. An unchanged picture stays still. Give a moving part a stable key so the reader can follow it. Static objects, removed pictures and a step’s local example stay independent. Enter at least one model drawing first.

## Changing what is shown

A reader has just seen four triangles fit inside a square. Before moving anything, the story needs to establish why the gap itself is square. [Pythagoras](../recipes/how-rayner-works/scene.ts) keeps the original on the left while it changes the evidence on the right.

```ts
{ id: 'square', title: 'Four copies frame the tilted square',
  draw: [original, angles], shown: { focus: 'angles' },
  caption: 'The two acute angles together make a right angle.' },
{ id: 'frame', title: 'Two copies of the same square',
  draw: [original, rearranged], shown: { focus: 'pieces' },
  caption: 'Keep the left copy still. Watch the triangles on the right.' },
{ id: 'slide', title: 'One pair makes a rectangle',
  change: { slide: 1 }, runTime: 2,
  caption: 'The moving triangle uncovers exactly as much as it covers.' },
```

The author chooses which pictures belong together. Inside a stop, `yield { draw: original }` takes away the comparison. To take away notes around a diagram while keeping its geometry, select the diagram with `yield { draw: diagram }`. To replace it with a panel, select `yield { draw: s.card(rows) }`. Reuse a function to keep its picture. A new drawing sees the current inputs. A departing drawing never has to handle a later state. Omit `draw` to continue with the same selection.

- `shown` is your own JSON for lighting a row, labelling a gap or highlighting a route. Each drawing reads it as its third argument. A new value replaces it. Omitting it carries the last cue forward.
- `opening: ['copy:2']` frames the keyed triangle for one step. A prefix such as `opening: ['sun:']` follows the same subject across several drawings. The next step returns to the whole selection unless it names another opening.
- `change`, `stateAt` and `send` change the system. Showing a comparison or revisiting a diagram costs no extra model move.

## How a change plays

When [Manhattanhenge](https://github.com/adewale/rayner/blob/main/scenes/explainers/henge/scene.ts) hands the same street, map and graph to the reader at sunset, the Sun stays visible. Reuse the drawings in order and carry forward the current state and emphasis to keep that continuity.

Rayner closes the preceding step, retires pictures that leave, applies the inputs together and draws any newcomers. For a timed change it samples all the selected drawings from one clock. In an event story the current selection also responds to the reader's moves. Replaying a link restores the selection at that stop.

For a close-up use `s.opening('triangle')`. Name a whole drawing with `keyed(drawTable, 'table')` or a single part inside it with `keyed(triangle, 'triangle')`. The key follows the triangle through redraws. A machine with one picture can use `t.choreograph()`. With several, use `t.choreograph('triangle')` to select the picture containing that object before or after the move. Keep `await s.action({ add: draw })` for custom movement. A list returns the handles in the same order. Use `runTime: 0` to place the drawing immediately, for example before tracing a line with `Create`. Update all visible drawings together with `yield { change: { count: 3 } }`. For simultaneous movement, use `await this.play(s.action({ change: { count: 3 } }), d.walk(hops))`.

For inspection, the returned `View` handle gives you `view.current` for the current artwork and `view.texts` for the words in drawing order. When a model changes shape between chapters, `having(state, 'count')` verifies the field exists and returns the narrowed type `Having<S, 'count'>`. Prefer selecting the drawing only for the chapter in which the field exists.

## Comparing independent models

The [LRU/MRU comparison](https://github.com/adewale/rayner/blob/main/scenes/explainers/cache-policies/scene.ts) sends the same request to
two independent caches. Each policy reads only its own cache. The explanation stores both results
and their shared request history in one explicit product state:

```ts
function request(before: Comparison, key: Key): Comparison {
  return {
    lru: requestCache('lru', before.lru, key),
    mru: requestCache('mru', before.mru, key),
    history: [...before.history, key],
  };
}

yield { state: request(this.state, 'D') };
```

The three named views (`cache:lru`, `cache:mru`, `cache:stream`) project the same committed input.
The live `Machine` uses this same `request` function; Undo and Reset replay one request log and
restore both caches together. The [owning tests](https://github.com/adewale/rayner/blob/main/scenes/explainers/cache-policies/scene.test.ts)
check every guided request against hand-worked results and each view's input. The
[player integration test](https://github.com/adewale/rayner/blob/main/test/cache-comparison-live.test.ts)
checks Send, Undo and Reset against those same independent expectations.

This composition fits models that share an input sequence and checkpoints. The author defines the
complete next state, so no registry or automatic merging of partial writes is needed. Independence
of the two policy calculations does not imply independent clocks: this comparison intentionally
advances both on each request.

## Match

Rayner pairs parts by key, keeps stationary geometry in place and treats changed words as whole words. Give a moving part a stable key. Give different projections distinct keys such as `sun:street` and `sun:map` so each can move independently. For a custom sequence, `match` and `staged` on a change control how parts enter and leave. See [Matching](MATCHING.md).

## Placement

Return the coordinates you want readers to see. Put each representation in its own region and calculate positions from the model. To keep a changing number on the right edge of a column, align its right edge to the same point each time. To show displacement, draw the new position directly.

## The fidelity check: the picture side

`specs/rayner.md` asks for a named pattern: "a scene's state at each step must
equal the program's". `assertStepState` in `rayner/testing` checks the state side.
A View adds the picture side with `assertViewFollowsState`, also in `rayner/testing`.
**At the end of every step, the View shows what its state input and the scene's
authored shown fields draw.** Helpers can add derived data to the recorded trace with
`addJson(part)`, traced as `derived` and never a draw input; evidence uses `record()`. The check redraws with the same inputs the View receives.

```ts
import { assertViewFollowsState } from 'rayner/testing';

await assertViewFollowsState(Ring, (scene) => (scene as Ring).readout);
```

This compares the visible text with a fresh draw at the end of each step.
It catches stale text when the model changes. A draw that reads
the wrong field every time can still agree with itself. To check the choice of
field, supply an independent drawing function as the third argument.

```ts
await assertViewFollowsState(
  Ring,
  scene => (scene as Ring).readout,
  state => new Text(`len ${state.len}  head ${state.head}`),
);
```

Both uses of `assertViewFollowsState` compare text in family order.
At step boundaries `rayner check` also compares the structure and rendered
geometry with a fresh drawing. It explores what a [machine](MACHINES.md)
can reach, which can reveal dependencies outside the recorded state.

## Cards, code, annotations and notes from state

For a readout, describe the rows and their emphasis together. This example assumes `model` starts with a count and `shown` has a boolean `highlight`.

```ts
await s.card((state, shown) => ({
  rows: [['Count', state.count]],
  lit: shown.highlight ? { row: 'Count', as: 'updated' } : null,
}));
yield { change: { count: 3 }, shown: { highlight: true } };
```

A code panel works the same way. Project the lines and their highlights with `s.code((state, shown) => …)`. To add a note derived from the model, use `yield { add: st => d.notePicture('Capture', String(st.families)) }`. See [the drawing kit](REFERENCE.md#drawing-kit) for cards, labelled parts and annotations in a larger drawing.

## Other readouts

Use a timed change for a continuous counter. Derive a rounded label from the current sample when it represents whole items. Use `send` for a count that changes only when an event happens.

### Diagram sources selected from state

Prepare the finite set of sources once. Then choose the source from the model in the drawing function.

```ts
const draw = await s.prepareDiagrams(sources);
yield { add: state => draw(sources[state.branch]!) };
yield { change: { branch: 1 } };
```

The sources are pinned at build time. The offline player only needs the prepared pictures.
