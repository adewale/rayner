# Views: the picture as a function of state

Give `explain({ model, narrative, draw })` one drawing or a list of drawings for the same model. [The bucket](DOMAIN-MODEL.md#state-presentation-and-a-picture) shows how an author can change the count or the label independently. [Hanoi](WORKED-EXAMPLES.md#explore-a-puzzle) sends moves and lets the model compute the new state.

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

Omitting `draw` keeps the current selection. To remove the reference, select `draw: rearranged`. In the actual proof both drawings stay on screen, so they appear once at the top level.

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

await s.present([
  { id: 'descent', title: 'In the gap', caption: 'The Sun lines up while still above the horizon.',
    stateAt: interval(start, aligned), runTime: 4.5 },
  { id: 'horizon', title: 'At the horizon', caption: 'The Sun has kept moving to the right.',
    stateAt: interval(aligned, sunset), runTime: 4 },
], { draw: [street, map, graph], describe });
```

Here `start`, `aligned` and `sunset` are times in the model. `runTime` is playback time in seconds. Rayner samples `stateAt(t)` on a linear clock from 0 to 1, redraws all three views together and keeps the last sample. The state here is just `{ utc: number }` in milliseconds. Each drawing computes its geometry from that instant. Keep the same parts throughout each interval. The player provides pause, resume and replay.

**Next** plays to the next stop. From inside an interval it finishes at that stop. **Previous** jumps to the preceding one. When the main story includes timed motion, drag the slider in either direction to examine the same instant in all the pictures. Focus it and use the arrow keys to move a frame at a time, or Home and End to reach the ends of the story. Copying a link after scrubbing preserves the selected frame. A plain step link opens at the stop. With reduced motion, Next jumps too and the slider still works.

Start each interval at the preceding stop when the motion is continuous. If the story cuts to a different view or starting state, scrubbing uses that new starting point. Ordinary stills stay discrete and optional details stay off the main path.

[The analemma](https://github.com/adewale/rayner/blob/main/scenes/explainers/analemma/scene.ts) uses this for a linear journey through a year of noons. The first half builds a trail. Later, the pointer goes back to May while the entire trail stays visible. The model keeps the day being examined and the last day included in the trail. Both drawings can reconstruct any stop from those values and the orbit. Store observations at intervals that mean something for the subject, independent of playback speed.

For a controlled comparison, let the reader change one input. The skyline event returns `{ ...night, skyline: night.skyline ? 0 : 0.5 }`. The time, date and position of the Sun stay fixed. The visible fraction and description change together. Undo and a link to the changed case come from the ordinary event history.

## Change one assumption

In the [analemma](https://github.com/adewale/rayner/blob/main/scenes/explainers/analemma/scene.ts) the reader has just seen a year of photographs at noon. Is the orbit’s oval shape responsible for the figure eight? Leave the camera, clock, dates and tilt alone.

```ts
await s.present([
  { id: 'round', title: 'Give Earth a circular orbit',
    caption: 'The two loops become equal. Why are there still two?',
    change: { eccentricity: 0 }, runTime: 2.6 },
  { id: 'still', title: 'Take away the tilt too',
    caption: 'Every noon now lands in the same place.',
    change: { tilt: 0 }, runTime: 2.5 },
], { draw: [camera, clock] });
```

Both pictures read the same model. A step with `change` starts from the preceding state. With a duration, Rayner interpolates the named numeric fields from that fixed start, even when the reader scrubs backwards. Omit the duration for a discrete change. Use `stateAt(t)` when the model defines the path, such as a falling ball, or `send` for a legal move in a puzzle.

The Sun and the history of exposures are different readings of that model. Write `const exposure = s.observe(observations)` once and use `exposure(state)` in both pictures. The calculation reads the final exposure date, tilt and eccentricity. Moving the cursor to May changes the dot while the completed history stays put. Changing the tilt rebuilds the history. Derive it from the inputs so a reader who jumps straight to May sees the same year.

Give the same subject a stable name across pictures. For instance, key the two marks `sun:camera` and `sun:clock`. A step can use `opening: ['sun:', 'date', 'reading']` to keep the two marks with their readings on a phone. Use `shown` to draw a guide when the reader needs it and remove it afterwards. The guide changes what the reader sees while the orbit remains the same.

When changing representations also changes an assumption, say so at the transition. In Manhattanhenge, the ideal dome stops at the geometric horizon. The annual plot allows for the atmosphere bending sunlight. Half the Sun is still visible a little later, so the predicted peak moves. The street direction stays fixed and both models give two crossings.

## One change, several pictures

In the [proof](../recipes/how-rayner-works/scene.ts), change the length of a to resize the triangles in both pictures. Now scrub through the first slide. Only the right arrangement moves. Both drawings receive the same facts, but the reference always draws the starting positions.

```ts
await s.present([
  { id: 'square', title: 'Equal frames', caption: 'Each frame contains four triangles.' },
  { id: 'slide', title: 'One rectangle', change: { slide: 1 }, runTime: 2,
    caption: 'Compare the area covered with the area revealed.' },
], { draw: [original, rearranged] });
```

Each drawing takes `(state, context, shown)`. In a shared drawing list, `describe(state, shown)` can explain what is visible even when the geometry stays fixed. In the proof, the same triangle appears first with its two acute angles marked and then in a second frame. Use just `state` when that alone determines the description. For [a puzzle with legal moves](WORKED-EXAMPLES.md#explore-a-puzzle), supply `events` and `next`, give a step its `send` list and set `live: true` where readers can try their own move. For a custom transition that controls the paths of several independent pictures, use [Machine](MACHINES.md).

### Between other animations

When the story needs to mix a recorded change with other actions, enter the drawings once and supply the next facts.

```ts
await s.present({ add: [original, rearranged] });
await s.present({ state: { a: 3, b: 4, slide: 0 } });
```

Without an `id`, each call continues the same step. Supply a complete `state`, a complete `shown`, or both. An omitted input keeps its value. For example, `await s.present({ shown: {} })` clears optional emphasis. To retain other fields when changing one, use `await s.present({ change: { a: 2 } })`.

Rayner copies the supplied inputs when you call `present`. When it plays, it applies them together and redraws the scene's attached model pictures, including cards, code and diagrams drawn from state. An unchanged picture stays still. Give a moving part a stable key so the reader can follow it. Static objects, removed pictures and a step’s local example stay independent. Enter at least one model drawing first.

## Direct control of a view

Keep a handle only if you need to inspect a picture or choreograph a particular part. With a single drawing function, `const v = await s.present({ add: draw })` gives you the view that Rayner already made. A named step with `draw` also returns its view for a single drawing function. Use `s.view(draw, 'left')` when you need an anchor or need the view before the first frame. If you directly assign state to animate one view separately, play `v.sync()` yourself.

```ts
import { Scene, Text } from 'rayner';
import { stage, type View } from 'rayner/explain';

class Ring extends Scene {
  override state = { len: 0, head: 0 };
  readout!: View<Text>;

  override async construct() {
    const s = stage(this);
    await this.step('empty');
    this.readout = s.view(st => new Text(`len ${st.len}  head ${st.head}`, { font: 'mono' }), 'left');
    await s.present({ add: this.readout });

    await this.step('push-a');
    this.state.len = 1;
    await this.readout.sync({ match: 'text' });
  }
}
```

Only the length changes. The left edge stays fixed, so the reader can follow
the new value. The scene’s [typed fields](REFERENCE.md#typed-state-and-shown)
give the drawing function its state and presentation inputs. The stage supplies
a snapshot of its drawing context second and the current presentation state third.

## How a sync plays

`always_redraw` rebuilds the picture every frame with an updater, and an active
updater makes a seek replay frame by frame ([fundamentals](ENGINE-FUNDAMENTALS.md#updaters-derived-pictures-and-seeking)).
A view needs no updater. When a sync begins, it calls `draw` with the current
state and presentation, applies any [anchor](#placement) and matches the two
pictures. At the end of an ordinary sync the view holds the new drawing.
If the pictures look identical, the view keeps its child and updates its data.

A play with a sync in it therefore skips like any other during a seek, and reaches
the byte-identical frame a full run renders, mid-sync included
(`test/view.test.ts`). A sync morphs between two endpoint pictures; it does not
evaluate the model between them. For a value that should be sampled along the
way, `view.tween(stateAt, opts)` sets the scene's model to `stateAt(t)` and draws
it at each frame. The value of `t` is the eased progress clamped to [0, 1]. The
last sample supplies the final model and picture. With `linear` the final state
is `stateAt(1)`. With `thereAndBack` it is `stateAt(0)`. A tween takes the picture
on screen when it begins, so in `new Succession([view.sync(), view.tween(f)])` it
draws into the picture the sync swapped in. [Following one number](CHOREOGRAPHY.md#following-one-number)

## Changing what is shown

Decide where the next state comes from.

| The change | What to write | What the reader sees |
| --- | --- | --- |
| A sequence of examples | `await s.present([...])` | Each step has its own state, leaving `this.state` alone. In one list, consecutive default cards of the same kind update in place. A custom `draw(state, context)` starts on a clear stage. |
| One drawing follows the model | `await s.present(list, { draw })` | Changing `state` or `shown` updates the picture. A caption alone leaves it still. |
| Several pictures share the same state | `s.present(list, { draw: [left, right] })` | Each drawing reads the same facts. |
| A manually placed view changes | Assign `this.state` or one field, then `await v.sync()` | The same readout follows successive values, as in the [choreography recipe](../recipes/choreography.ts). |
| A reader chooses an event | Use a [`Machine`](MACHINES.md). In the scene, use `await machine.send(event)` or `await machine.sendSequence(events)`. | Each event takes its turn and shows the state that `next` computes. `rayner check` explores events within the declared limit. |
| A value changes continuously | `await v.tween(stateAt)`, or `await tweenState(scene, stateAt)` for several views | A fresh drawing at each sample keeps a dot [on its circle](CHOREOGRAPHY.md#following-one-number). |
| An event needs a particular order of motion | In the [transition](MACHINES.md#refused-events-bounds-and-authored-transitions), use `const c = t.choreograph(v)`. | Use `c.follow` to move keyed parts with a sampled value. `c.rest()` brings the remaining parts to their final positions. |

In `s.present([...])`, TypeScript infers each `draw` input from that step’s `example`.
To check the [empty bucket](DOMAIN-MODEL.md#a-local-example-does-not-replace-the-model)
against `Model`, write `example: { tokens: 0 } satisfies Model`. The draw can use
`state.tokens` directly. Other steps can supply different fields.

Await one [action](REFERENCE.md#actions) directly. To show two changes together,
use `await this.play(v.sync(), d.walk(hops))`. Stage and diagram actions take
their inputs when called. A sync reads state when it plays.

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

await s.present({ state: request(this.state, 'D') });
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

## API

```ts
s.view(draw, place?)       // draw(state, context, shown), using the drawing’s coordinates
view(scene, draw, opts?)   // draw(state, shown), anchored at the centre by default
view(scene, (st, sh, ctx) => draw(st, ctx, sh), { drawing: s.drawing, place: false })
having(state, ...keys)  // the state as the shapes that hold these keys, or a TypeError: for a draw of one chapter (below)

view.current            // the current picture (the View’s one child)
view.texts              // the strings it shows, in family order
view.sync({ runTime, rateFunc, lagRatio, match, staged }?)   // an Action: await it or compose it; by key and staged unless told otherwise (SyncOptions: PlayOptions with match and staged)
view.rebuild()          // rebuild now, unanimated: for a View not on screen yet
view.tween((t) => state, { runTime, rateFunc }?)   // an Action: the state at t, drawn at every frame (above); TweenOptions, which has no lagRatio: one state is drawn whole
tweenState(scene, (t) => state, { views: [a, b], runTime, rateFunc }) // one model sample shared by several views; TweenStateOptions
```

Use `await v.sync()` to update just that view after a direct assignment. If the state changed after construction
but before the view appears, call `v.rebuild()` to replace its child immediately.
Both respect the view’s [placement](#placement).

For several pictures of one continuously changing model, use `tweenState` from
`rayner/explain`. It samples `stateAt(t)` once and gives that state to every attached model
view before drawing the frame. Supply `views` to select a subset. Each view must belong to the same scene. Two
simultaneous `view.tween` calls would both replace that scene's whole state, so the
scheduler refuses them before either sampler runs; sequence them or use one shared
sampler. The same write check covers a machine's state adoption. Ordinary unrelated
picture animations can still run alongside the sampled views.

For a model field present only in one chapter, use
`s.view(st => year(having(st, 'longitude')))`. `having` returns the same object
narrowed to `Having<S, K>`. It throws if a named field is missing, inherited or
`undefined`. Rejecting a different chapter’s state helps Rayner
[check that the drawing reads its input](#the-fidelity-check-the-picture-side).

In `s.view((st, _, sh) => …)`, `sh` holds the presentation state.
Suppose `this.shown` has two optional fields, `flow` and `map`.
If a drawing needs both fields, write `having(sh, 'flow', 'map')`.
If `key` is `'flow' | 'map'`, read only `having(sh, key)[key]`.
TypeScript can treat both fields as present even though the call checks only
the selected one.

- **Identity.** Hold the View, which stays in its parent through every sync.
  Read `v.current` again after a sync because its child may have changed.
- **Composable.** `sync()` is an action, so
  `await this.play(readout.sync({ match: 'text' }), token.animate.shift([1, 0]))` works, and so does a
  `Succession`, `AnimationGroup` or `LaggedStart` that contains it. Its run time, easing and lag
  are the sync's own options; a run time given to `play()` stretches it, as it stretches any action.
- **Built at its turn.** Because `draw` runs when its turn comes, a sync created
  before a state change still shows the state at play time, and a sync inside a
  `Succession` builds after the members before it have run, as `.animate`
  members do.
- **Picture contract.** `draw` must return a new mobject each call, not a cached
  one or one inside another mobject, because the old picture morphs into the new
  one. Put style in `draw` too: `setOpacity` on the View lasts only until the
  next sync.

### `match`

`match` takes a `Match`, the option a `Transform` takes ([matching](MATCHING.md)), and the sync
morphs with `new Transform(old, next, { match })`:

| `match` | pairs | good for |
|---|---|---|
| `'key'` (default) | parts by the keys their containers carry | pictures whose containers carry `key`s: a keyed card, panel, cell or node keeps its identity wherever it moves, its parts morph inside it, changed keyed words are replaced whole and unkeyed parts fade ([matching](MATCHING.md#keyed-components)) |
| `{ by: 'key', fallback?, unkeyed?, text? }` | as `'key'`, saying what unkeyed parts and relabelled words do | `fallback` to keep unkeyed parts too, `text: 'whole'` when a keyed word's change is a new identity |
| `'text'` | glyphs by character | a bare `Text` readout, code without keys: unchanged characters stay where they are |
| `'index'` | family position by position | geometry whose structure persists (bars, a gauge); `DecimalNumber` counting |
| `'shapes'` | parts by outline (`shapeKey()`) | pictures whose parts come and go |
| a `MatchKey` function | parts by the key it gives each | identity you know: a node id, a colour |

A key sync whose two pictures carry no keys below their roots would pair nothing, so its play
throws and names the fix: key the draw's parts (a card's or panel's `key` option, or `keyed(part, key)`),
or say `match: 'text'`, `'shapes'` or `'index'`. A bare `Text` is such a picture: the key of a
picture's root is not read, and its glyphs carry none.

`staged` (default `true`, for every `match`) takes the parts that go and the parts that come in
turn: the old ones fade out over the first half and the new ones fade in over the second, so a
word and its replacement never overlap. `staged: false` fades both at once, while the matched parts
morph. A sync by `'index'` has no parts that go or come, so `staged` changes nothing for it.

A sync records what its matching transform paired as evidence, `{ kind: 'match', matched,
morphed, removed, added }`, with the View's key as `view` when it has one; a sync by `'index'`
and one whose picture did not change record none.

### A picture that did not change

Use `view.sync({how:'fade'})` to exchange whole pictures without shrinking unmatched parts.
The old picture fades out in the first half and the new one fades in in the second, retaining
their geometry and each child's authored opacity. It needs no keys. `how:'morph'` is the usual
matching sync; its keyed default replaces changed words whole.

When the rebuilt, placed picture has the same family shape and point counts,
points within 1e-5, equal styles and equal strings, the sync keeps the current
child and skips the morph. At alpha 1 the child takes the new drawing's data,
including keys, clips and descriptions. A rounded readout can keep the same
visible digits while its description reports a new exact value.
The sync **still takes its run time**, so step timing, frame numbers and
`Succession` timings follow from the program. If you don't want the hold,
don't play the sync.

A sync whose rate function ends halfway leaves the current child halfway through
the morph. With `thereAndBack` from `rayner/extras`, it returns to the starting
picture. The View adopts the completed drawing when the eased progress ends at 1.

## Placement

`s.view(draw)` puts each picture where `draw` places it. Use this for a dot
whose position comes from the model. A manual move or scale lasts until the
next redraw. This is `place: false` in the standalone `view(scene, draw, opts)`.

To pin a readout while its text changes, choose a `ViewPlace` such as
`s.view(draw, 'left')`. The standalone constructor defaults to `'center'`.
Anchors affect redraws. The first picture still starts at its drawn position.

- `'left'`, `'center'` and `'right'` pin the left edge, centre or right edge
  at the vertical middle of the layout box. Text uses its advance box so
  the anchor stays stable as letters change.
- With an anchor, moving or uniformly scaling the view carries over to the
  next drawing. Rotation does not. A tween takes its anchor and scale at the
  start and keeps them even if a path temporarily disappears.

`await s.present({ add: v })` fades the view in and tracks it for clearing. `s.keep(v)`
only tracks it. To supply your own entrance, use `this.add(v)` for an immediate
appearance or include `new FadeIn(v)` in a play, as in the [document recipe](../recipes/document.ts).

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
It catches a forgotten sync when the text should have changed. A draw that reads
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

For a card or a code panel that stays on stage, describe the picture once. Return
`rows` for a card or `lines` for code, plus any panel options. Rayner enters the
panel, assigns keys and includes its values and highlights in the description.
Change the model or highlight and call `sync()` on the same view.

```ts
const counts = await s.card(st => ({
  rows: [['Available', st.available], ['Sold', st.sold]],
  lit: { row: st.chosen, as: 'this check' },
}));
this.state = next(this.state);
await counts.sync();
```

A panel can also read a presentation choice. For example,
`await s.code((st, sh) => ({ lines: st.source, lit: { lines: sh.line } }))`
marks the line the reader is following. A view keeps the colours, lettering,
direction and language the stage had when you created it. A fixed panel can take
its rows or lines directly.

To enter two panels together, keep their actions and play them together.
The action’s `value` is the same view that awaiting a single panel returns.

```ts
const left = s.card(st => ({ rows: [['Available', st.available]], at: 'left' }));
const right = s.code(st => ({ lines: st.source, at: 'right' }));
await this.play(left, right);
this.state = next(this.state);
await this.play(left.value.sync(), right.value.sync());
```

For a larger drawing that includes a panel, build the pieces together.

```ts
import { Group } from 'rayner';
import { having } from 'rayner/explain';
import { code, callout } from 'rayner/drawing';

// A code panel with lit lines, and a callout beside the lit line, from the same state.
const program = s.view((st, drawing) => {
  const panel = code(drawing, lines(st), { at: box, lit: { lines: st.passes ? [1, 2] : 1, as: 'run' } });
  const line = panel.code.lines[1]!.box()!;
  return new Group(panel, callout(drawing, line, `returns ${st.passes}`, { side: 'right', color: st.passes ? drawing.look.good : drawing.look.bad }));
});

// A diagram note, placed as a diagram picture places one, from the state's words.
const note = s.view((st) => d.notePicture('Capture', `${st.families} families`, { side: 'below' }));

// The whole diagram with its marks and notes, keyed apart from a second picture of the same diagram.
const wrong = s.view((st) => d.picture(marksOf(st), { notes: notesOf(st), prefix: 'wrong:' }));

// The usual form: the stage shows the diagram by a view of what `shown` marks
// (the scene's shown type: { flow?: { marked: string[]; walked: [string, string][] } }).
this.shown.flow = { marked: [], walked: [] };
const flow = s.diagramView(d, (_st, sh) => {
  const f = having(sh, 'flow').flow;
  return { marks: { ...d.trail(f.walked), ...Object.fromEntries(f.marked.map((id) => [id, { color: s.look.bad, as: 'rejected' }])) } };
});
this.shown.flow = { marked: ['Reject'], walked: [] };
await flow.sync();
```

A diagram shown by a view keeps its live parts off the stage (its `d.presentation` is
`{ kind: 'viewed', view }`). A `reveal`, `morph` or `enlarge` moves the live parts, so it refuses a
viewed diagram. Give the stage a live edit to run, for example
`await s.liveDiagram(d, () => d.morph({ source: next }))`. The stage hands the diagram
to the edit and redraws the same view afterwards. Clear any marks whose parts disappear
before the edit, or update `shown` inside the callback before it returns.

The callback form needs a view created by this stage with `s.diagramView`. A rejected edit
restores that view too. If both the edit and redraw fail, an `AggregateError` reports both
and the live diagram stays on stage. Hiding, clearing or replacing the picture ends the handoff.
To leave the diagram live, call `s.liveDiagram(d)` on its own. A walk runs over a view as it is.

- **Marks are part of the picture.** `lit` puts the bar on a card row
  (`{ row, as }`) or code lines (`{ lines, as }`). `as` names it in the
  description. An unlit bar stays hidden in the same drawing, ready to move.
  `rayner check` can catch a bar on the wrong row even when the words agree.
- **Parts describe themselves.** A card, a code panel, a note, a dimension line and a pin say
  what they are wherever they sit: kept, inside a view, inside a group, inside a staged step's
  picture. A `describe` on `s.keep`, `s.present` or a staged step speaks for the rest of the
  picture, not for those parts, so it never repeats a card.
- **A diagram picture is described as the diagram.** While a view shows a picture (after
  `s.diagramView`, or `d.showBy(view)` for a view of the scene's own), the stage describes the diagram as the picture shows it, in the live
  diagram's words: each note drawn with `notePicture` or `notes`, each mark given as
  `{ color, as }` by its word, and dimmed parts said so.
- **They say what they emphasise** to the phone's close-ups, by key, so a redrawn mark at the
  same place with the same words is not new emphasis. [The reference says what counts as
  emphasis](REFERENCE.md#the-phones-opening-emphasis-and-review-subjects), and how a scene
  marks its own drawing with `emphasised(mobject, as)`.
- **Two pictures of one diagram.** Every part of a diagram picture is keyed by its id, so two
  on the stage at once would give one key to two parts. `prefix` puts a word before every key in
  the picture, the frame's too; marks, notes and dimming still
  name parts by their ids in the diagram.
- **Annotations without the camera.** `callout`, `dimension` and `pin` build at the draw's own
  coordinates and size, so a camera moved closer shows them larger, as it shows the rest of the
  picture.

## Other readouts

- **A readout of state is a card.** `card(drawing, rows, { key, panel: false })`
  in a view writes values inside a drawing without a panel (`ring-buffer`, `token-bucket`);
  synced with the default keyed, staged sync, a changed value fades across and an unchanged one
  stays. Give it `width` so its labels keep their places as values grow.
- **`DecimalNumber`** in a view with `match: 'text'` morphs digit by digit:
  unchanged digits stay and changed digits fade across. With
  `sync({ match: 'index' })` its own interpolation runs, and the number counts
  through the values in between (`0 -> 5 -> 10`).

### Diagram sources selected from state

Resolve the finite source set before making a view. Each draw then selects the full captured
picture synchronously, including its geometry and description.

```ts
const sources = [{ source: 'graph LR\nA --> B' }, { source: 'graph LR\nA --> C' }];
const draw = await s.prepareDiagrams(sources);
const diagram = s.view(st => draw(sources[st.branch]!));
await s.present({ add: diagram });
this.state.branch = 1;
await diagram.sync();
```

The returned function also takes a second argument with `marks`, `notes`, `dim` and `prefix`,
as `diagramView` does. A source absent from the declared set fails immediately. Preparation
captures or resolves snapshots without playing animations or adding pictures to the stage.
A stale source picture fails the usual view redraw comparison. The scene's model test still
owns the correctness of the source-building function. Existing imperative diagrams retain
their pinned-snapshot checks.
