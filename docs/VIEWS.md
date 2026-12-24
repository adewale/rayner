# Views: the picture as a function of state

In [Pythagoras’s theorem](../scenes/tutorial/pythagoras/scene.ts), the left picture always shows the original square. The right picture shows the same pieces after a slide. A reader can drag backwards and compare both gaps at any point. Each drawing can reconstruct its picture from the same facts.

Write a synchronous `narrative(say)` inside `explain`. Each call to `say` names a moment the reader can revisit. Rayner collects all the calls before it plays the story. Inside the narrative, `this.state` and `this.shown` give the initial inputs. Inside a drawing, use the arguments `(state, context, shown)` to get the inputs for the current picture.

The [bucket example](OVERVIEW.md#state-presentation-and-a-picture) is a complete scene. The calls below are excerpts for use inside a narrative.

## What should a reader be able to stop on?

- **A conclusion.** In [Git branches](https://github.com/adewale/rayner/blob/main/scenes/explainers/git-branches/scene.ts), two checkouts can have identical files and different histories. The narrative computes both cases and supplies each as a separate `example`. The reader can go back to the parent arrows to find the difference.
- **A completed move.** In [Hanoi](../scenes/tutorial/hanoi/scene.ts), clearing the largest disk takes several moves. One `send` array gives the player every legal landing. Readers can inspect them individually by dragging the slider.
- **An instant.** In [Manhattanhenge](https://github.com/adewale/rayner/blob/main/scenes/explainers/henge/scene.ts), a reader can stop during sunset to compare the Sun’s height with its position between two buildings. The model gives the instant with `stateAt(t)`.

A fade between two examples helps readers follow a change. An intermediate frame of that fade need not represent a possible state of the system. Give readers a continuous path when those intermediate states have meaning.

**Check both directions.** Open a link to the later picture in a fresh player. Step back and return. The counts, words, highlights and geometry should agree with the direct link.

## Selecting pictures

To introduce a comparison, choose both drawings at the moment the reader needs them. In the proof, the same `original` function appears in two successive selections.

```ts
say('square', {
  title: 'Four copies frame the tilted square',
  caption: 'The two acute angles together make a right angle.',
  draw: [original, angles], shown: { focus: 'angles' },
});
say('frame', {
  title: 'Two copies of the same square',
  caption: 'Keep the left copy still. Watch the triangles on the right.',
  draw: [original, rearranged], shown: { focus: 'pieces' },
});
```

The enlargement gives way to the second arrangement. Reusing `original` keeps the left picture in place. Omit `draw` to keep the current selection. Choose `draw: rearranged` to show just that picture.

For a story with a common starting selection, put `draw` and `describe` on `explain`. When mixing separate examples, model changes and reader controls, put the drawings on the relevant calls to `say` instead. A selection takes one drawing or a nonempty list of distinct drawings.

## Composing representations

Start with a drawing function. When a picture has its own explanation or way of moving, keep them together. In [Hanoi](../scenes/tutorial/hanoi/picture.ts), the board shows where the disks are. A move from A to C raises a problem. A straight line can take the disk through B. Lifting the disk clear of the pegs explains how the legal move can happen.

```ts
const board = { draw: drawTower, describe: sayTower };
const tower = { ...board, animation: { transition: lift } };
```

Use `draw: tower` for the puzzle. To see a second account of the move, supply a drawing function for a move table and select `draw: [tower, table]`. The table follows the same events using the default keyed motion. Selecting `draw: tower` again retires the table. Keep the same object for a picture you want to retain. A fresh object introduces another picture, even if both instances use the same drawing method.

An animation policy can be a plain object or an instance of a class. Its `transition(parts, change, drawing)` can use the engine's animations, combine them in an `AnimationGroup` or return a custom `Animation` subclass. Each policy gets the parts of its own picture. Read `change.before`, `change.event` and `change.after` to decide the path. The model decides the landing. Every picture shares the event's time budget. Check both the path and the resting picture.

For a sunset the intermediate positions themselves are evidence. Use `stateAt(t)` for that shared physical trajectory. A policy that moves only the Sun in the street view would leave the map behind.

An edit to the words should have just one home. For a pause, add a call to `say` with a title and caption and no drawing. To reuse a picture, select it where it matters. Keep step names, branches and their order in the narrative.

## Stills and motion in the same story

Use `example` for an independent case. A few named strings, numbers or booleans make a labelled card automatically. For a diagram, provide `draw(example, context)` with the example. A local example leaves the persistent model alone. When returning to the model, select its drawing again.

A complete `state` replaces the model for subsequent steps. A `change` updates only existing fields. For a continuous journey, `stateAt(t)` gives the complete model at each sample and the value at `t = 1` becomes the resting state. An inline function can annotate its parameter as `(t: number)`.

Keep the same subject identifiable throughout an interval. Give different projections their own keys. A globe can give way to a chart at a stop without suggesting that a location moved across the Earth.

## One clock, several pictures

In [Manhattanhenge](https://github.com/adewale/rayner/blob/main/scenes/explainers/henge/scene.ts), the Sun lines up with the street while still above the horizon. By the time its centre reaches the horizon it has moved right, behind part of a building. Stop at both instants. Draw the street, map and graph from the same time.

```ts
const between = (from: number, to: number) =>
  (t: number) => ({ utc: Math.round(from + t * (to - from)) });

say('descent', {
  title: 'In the gap', caption: 'The Sun lines up while still above the horizon.',
  stateAt: between(start, aligned), runTime: 4.5, draw: [street, map, graph], describe,
});
say('horizon', {
  title: 'At the horizon', caption: 'The Sun has kept moving to the right.',
  stateAt: between(aligned, sunset), runTime: 4,
});
say('inspect', {
  title: 'Which sunset?', caption: 'Compare alignment with the centre reaching the horizon.',
  events: ['alignment', 'horizon'] as const,
  next: (_state: { utc: number }, event: 'alignment' | 'horizon') =>
    ({ utc: event === 'alignment' ? aligned : sunset }),
});
```

Here the model holds `{ utc: number }` in milliseconds. The three named times come from the sunset calculation. The first interval ends where the second begins. Rayner samples each interval on a linear clock from 0 to 1. The `runTime` values specify playback seconds. Playing the first interval more slowly would give the reader longer to look at the same sunset.

The final call gives readers two choices. Each returns a time to the same drawings. The full lesson also lets readers raise the skyline while holding date, time and Sun position fixed. Derive the visible fraction and its description from that changed input.

**Next** finishes the current interval or plays to the next stop. **Previous** returns to the preceding stop. A timed main story has a slider. Drag in either direction, use arrow keys for individual frames or press Home and End. A copied link preserves the selected frame. A plain step link opens at rest. With reduced motion, Next jumps to the stop and readers can still use the slider.

## Change one assumption

In [the analemma](https://github.com/adewale/rayner/blob/main/scenes/explainers/analemma/scene.ts), the camera and clock have already recorded a year of noons. Could the oval orbit explain the figure eight? Leave the camera, dates and tilt alone.

```ts
say('round', {
  title: 'Give Earth a circular orbit',
  caption: 'The two loops become equal. Why are there still two?',
  change: { eccentricity: 0 }, runTime: 2.6,
});
say('still', {
  title: 'Take away the tilt too',
  caption: 'Every noon now lands in the same place.',
  change: { tilt: 0 }, runTime: 2.5,
});
```

A positive `runTime` on `change` sweeps the named numeric fields linearly from the preceding state. Omit the duration for a discrete change. For a curved or piecewise path, use `stateAt`. For a legal move, use `send`.

A discrete model change gets 0.6 seconds. An edit to `shown` alone gets 0.4 seconds
for geometry, or one second when the current picture contains words that may need replacing.
Rayner uses the [same pacing as a model event](MACHINES.md#the-default-transition).
An incidental change settles early, while a mark travelling across the picture uses the full time.
An interval given by `stateAt` keeps its linear clock even if its endpoints look identical.

The model keeps the day under inspection separate from the last day included in the trail. The cursor can return to May while December’s photograph stays visible. The lesson defines `const exposure = this.observe(observations)` once inside the narrative. Both drawings use `exposure(state)` to recover the same history. Changing the tilt changes that history too.

When a change of picture also changes an assumption, tell readers. In Manhattanhenge the ideal dome uses the geometric horizon. The annual plot allows for atmospheric refraction. The street direction stays fixed, but the predicted peak moves.

## One change, several pictures

Continue the proof with the two frames selected.

```ts
say('slide', {
  title: 'One pair makes a rectangle',
  caption: 'The moving triangle uncovers exactly as much as it covers.',
  change: { slide: 1 }, runTime: 2,
});
```

Both drawings receive the same leg lengths and slide progress. The reference uses the starting positions for any progress. The second uses the current positions. A single `describe(state, shown)` can explain the relationship between them. Give a geometric picture a description when its visible words alone would leave out the point.

### Between other animations

A reader may need time to check a corner between two slides. Give that observation a name, title and caption. Leave the drawings and inputs unchanged to let readers inspect the same evidence. If the intermediate position matters only as part of a continuous motion, calculate it in `stateAt(t)` within one named interval.

## Changing what is shown

The proof labels the two gaps only after both rectangles are complete. At this point the geometry stays fixed.

```ts
say('equal', {
  title: 'Two squares fill the same area',
  caption: 'The two gaps cover a² and b². Together they cover the original c².',
  shown: { focus: 'areas' },
});
```

- `shown` supplies the complete presentation to the drawing’s third argument. Omit it to carry the previous value forward.
- `opening: ['copy:2']` frames the keyed triangle for this stop. A prefix such as `opening: ['sun:']` can follow the Sun across several drawings. The next step returns to the whole selection unless it names another opening.
- A model change belongs in `state`, `change`, `stateAt` or a model event. Adding labels or enlarging a corner leaves the model intact.

## How a change plays

Rayner applies the inputs for each moment to its selected drawings. Timed drawings share one clock. A link restores the selection and inputs for that stop.

For a whole story of moves, put `events`, `next` and `draw` on `explain`. Use `send` for the guided sequence. `live: true` marks a stop where `rayner check` explores the rules and a `rayner see --link` probe may send further events; the player offers no event buttons. A custom `transition` takes a single drawing and the move’s before and after states. See [Hanoi](WORKED-EXAMPLES.md#explore-a-puzzle). For one experiment in a longer story, supply `events` and `next` at that moment as in [the sunset](#one-clock-several-pictures).

When a model changes shape across chapters, `having(state, 'utc')` checks that the field exists and narrows the type. Select the sunset drawings only in the chapter with a clock.

## Comparing independent models

The [LRU/MRU comparison](https://github.com/adewale/rayner/blob/main/scenes/explainers/cache-policies/model.ts) sends each request to two independent caches. Keep both caches and their shared request history together.

```ts
function request(before: Comparison, key: Key): Comparison {
  return {
    lru: requestCache('lru', before.lru, key),
    mru: requestCache('mru', before.mru, key),
    history: [...before.history, key],
  };
}
```

Use `request` as the model’s `next` function. Draw each cache from its part of the result and the stream from `history`. One event updates all three pictures. Undo can now restore both policies to the same request. The [scene tests](https://github.com/adewale/rayner/blob/main/scenes/explainers/cache-policies/scene.test.ts) compare the results with hand-worked examples. The [player test](https://github.com/adewale/rayner/blob/main/test/cache-comparison-live.test.ts) checks Send, Undo and Reset.

## Match

Give moving parts stable names with `keyed(triangle, 'triangle')`. Use separate names such as `sun:street` and `sun:map` for two projections of the same object. Rayner keeps identical unkeyed vector marks at the same coordinates during a discrete redraw and treats changed words as whole words. In the [proof](../scenes/tutorial/pythagoras/picture.ts), the right-angle strokes can stay anonymous while a moving triangle needs a key. See [Matching](MATCHING.md).

## Placement

Give each drawing its own region. Calculate positions from the model. Align the right edge of a changing number to the same point each time. When displacement matters, derive the new position directly from the current sample so a backward seek lands in the same place.

## The fidelity check: the picture side

Test the model against an independent expectation. For the bucket, check that one request spends one token and relabelling keeps the balance. In a test beside the [bucket scene](OVERVIEW.md#state-presentation-and-a-picture), use the public testing helpers.

```ts
import { assertStepState, traceScene } from 'rayner/testing';
import Bucket from './scene.ts';

const trace = await traceScene(Bucket);
assertStepState(trace, 'request', { tokens: 2 });
assertStepState(trace, 'left', { tokens: 2 });
```

For a step with an `example`, `assertStepState` reads that local example. To check what carried forward, inspect the trace’s `before` and `after` separately.

At step boundaries `rayner check` compares the displayed picture with a fresh drawing from the recorded inputs, including structure and rendered geometry. A drawing that always reads the wrong field can reproduce the same mistake. Test what the reader should see independently. For a falling ball, count the landed balls at a chosen instant and compare that count with the height of the pile.

## Cards, code, annotations and notes from state

A drawing can return a card from `rayner/drawing`. Let the count come from the model and the highlight from the presentation.

```ts
import { card } from 'rayner/drawing';
import { explain } from 'rayner/explain';

export default explain({
  model: () => ({ count: 2 }),
  shown: { highlight: false },
  draw: (state, context, shown) => card(context, [['Count', state.count]], {
    lit: shown.highlight ? { row: 'Count', as: 'updated' } : null,
  }),
  narrative(say) {
    say('before', { title: 'Two arrivals', caption: 'Each arrival adds one to the count.' });
    say('after', {
      title: 'A third arrival', caption: 'The highlighted row includes the new arrival.',
      change: { count: 3 }, shown: { highlight: true },
    });
  },
});
```

Similarly, `code(context, lines, options)` can draw the lines and highlight the branch the model took. Derive any note from the same input. See [the drawing kit](REFERENCE.md#drawing-kit).

## Other readouts

For a continuous counter, derive the label from the current sample. If the value counts completed items, round only when the model says an item is complete. Use a model event for a count that changes only on a discrete arrival.

### Diagram sources selected from state

For a small fixed set of alternatives, use one drawing per case and select the one that illustrates the current question. Keep the facts that distinguish the cases in the model or local example. A reader who follows a direct link should see the same labels and route as someone who reached it in order.
