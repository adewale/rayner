# Reusable animations from the example collection

These animations were extracted from techniques the example collection repeated.
They are ordinary animations on native mobjects: pass them to `play`,
`AnimationGroup`, `LaggedStart` or `Succession`, with no stage or diagram controller.
`GrowFromEdge` and `PulseAlongPath` are in `rayner/extras`, built on `rayner`'s public
animations alone, as an author's own would be ([extending Rayner](EXTENDING.md#write-an-animation-of-your-own)
walks through `GrowFromEdge` line by line).

| Repetition | Public animation | Collection use |
| --- | --- | --- |
| Stretch from a baseline while fading in | `GrowFromEdge` | Captured chart bars grow from the bottom; Gantt tasks from the left; the Galton board's bins fill from their floor |
| Move a temporary token along a route while it fades in and out | `PulseAlongPath` | Captured sequence-message build-ins; the Galton board's 64 balls, one down each route |
| Drive drawings from one sampled number | `view.tween`; `c.follow` in an authored transition | Great circle and henge: a globe and a sky redrawn from a turning viewpoint; token bucket: the gauge and the chart's climb from the same elapsed time; ring-buffer pointers turning round the ring |

The first two replaced private classes in `explain/diagrams.ts`, which now builds its
bars and tokens in with them from `rayner/extras`; its diagram controller keeps the graph
adjacency and reveal checks, recording and descriptions: the animations know geometry and
time, not graphs.

## Run the recipe

```sh
npm run build:lib
npm run recipes -- --scene choreography --frame 15 --out out/choreography
```

After installation, use the compiled runner:

```sh
node node_modules/rayner/dist/recipes/render.js --scene choreography --out out/choreography
```

[The full recipe](../recipes/choreography.ts) shows parallel growth and route travel,
then two state changes, each assigned and drawn by a sync of the readout. The runner also writes its state
and trace; `--step result` gives the final readout. These are raw engine examples: a published explainer also needs a model,
descriptions, a script and a reader review.

## GrowFromEdge

```ts
import { GrowFromEdge } from 'rayner/extras';
await this.play(new GrowFromEdge(bar, [0, -1]));                 // up from its bottom edge
await this.play(new GrowFromEdge(task, [-1, 0], { runTime: 0.6 })); // right from its left edge
```

Signature: `new GrowFromEdge(mobject, edge = [0, -1], options?)`.

The `edge` must be one unit step along an axis: `[0, 1]`, `[0, -1]`, `[-1, 0]` or `[1, 0]`. The corresponding edge of the
current world-coordinate bounding box stays fixed and the perpendicular dimension
keeps its size, so the growth is along one axis.
Placement and authored paint/opacity are captured when the play begins. At its
normal endpoint, the object has exactly its authored geometry and styles.

Options are a `GrowFromEdgeOptions`: `AnimationOptions` plus `initialScale`, a finite value in `[0, 1]`, default
`0.001`. The small default avoids a degenerate starting path; zero is supported.
Opacity starts at zero independently of this scale. Standard duration, easing and
family lag apply. As with other transforms, an easing that ends somewhere other
than 1 ends at that point in the interpolation.

## PulseAlongPath

```ts
import { AnimationGroup } from 'rayner';
import { PulseAlongPath } from 'rayner/extras';
await this.play(new AnimationGroup([
  new PulseAlongPath(tokenA, routeA),
  new PulseAlongPath(tokenB, routeB),
]));
```

Signature: `new PulseAlongPath(mobject, path, options?)`.

At the play's beginning, capture the token geometry, each family member's authored
opacity and a copy of the route. At eased progress `a`, position follows
`MoveAlongPath`, which moves its mobject along its `path` by `pointFromProportion`, and opacity is the authored opacity times `sin(pi * a)`. The token
is strongest halfway along. Child opacity ratios are preserved; existing dimming
is not overwritten with full strength. Applying an easing also changes that pulse's
timing; the default is linear.

Options are `MoveAlongPathOptions`, exported from `rayner` with `MoveAlongPath`, which `PulseAlongPath` extends. With the default `fromCurrent: true`, any initial
offset from the route is blended away rather than snapping on the first frame.
Use `fromCurrent: false` to start exactly on the route. A live route edited after
the animation begins does not change this traversal.

The token is removed by default. Cleanup restores its authored opacity so it can
be reused, retaining the position it reached. With `remover: false` it stays in the
scene at the invisible end of the pulse. It is not a persistent indication for a
resting picture: draw a mark, or a diagram picture's `trail`, when the reader needs that evidence.
No adjacency assertion or walk record is implied by moving along an arbitrary path.

## Routes and causal results

A multi-segment route is an ordinary path: `const route = new Line(a,b); route.addLineTo(c);`.
Pass it to `c.travel(key,token,route)` and play its `appear`, `move`, `leave` in that order.

For result parts, build their leave and enter separately, then sequence the arrival:

```ts
const clearAnswer = c.leave('answer', {runTime:0.15});
const showAnswer = c.enter('answer', {}, {runTime:0.2});
const request = c.travel('request', token, route);
return new Succession([clearAnswer, request.appear, request.move, request.leave,
  showAnswer, c.rest({runTime:0.2})]);
```

The target must contain `answer` for this replacement; when it has no previous copy, omit
`clearAnswer`. The result remains unreadable until its cause lands. In the shared Poppy `beats`
helper, `fresh` clears an old part before motion and `then` brings a result in after it.
The mechanical early-words check catches some causal mistakes; inspect the film as well.

## Following one number

A sync morphs between two pictures; some values must be sampled along the way, so a
dot evaluated from its angle stays on its circle where a morph between its ends would
cut through the centre. There are two forms, one for a view and one for parts of an
authored transition.

A view tweens the state. At every frame, `view.tween(stateAt, opts)` clamps the
eased progress to the interval from 0 to 1, sets the scene's state to `stateAt(t)`
at that progress, and draws the state into the view.

```ts
import { linear } from 'rayner';
this.state = { angle: 0 };
const orbit = view(this, (st) => drawOrbit(st.angle as number), { place: false });
await this.play(orbit.tween((t) => ({ angle: Math.PI * t }), { runTime: 1, rateFunc: linear }));
```

The play finishes on its last eased sample. With `linear` or `smooth` the model
and picture end at `stateAt(1)`. With `thereAndBack` they return to `stateAt(0)`.
`stateAt` must be a function of `t` alone and return JSON. `rayner check` holds the
picture to its draw as it holds any view.
The great-circle explainer turns its globe this way, and the henge explainer runs its
year and lowers its camera.

Several views can follow the same model without competing state writers:

```ts
import { tweenState } from 'rayner/explain';
await tweenState(this, (t) => ({ angle: Math.PI * t }), {
  runTime: 1, rateFunc: linear,
});
```

`tweenState` samples one state and redraws all attached model pictures from it. Supply `views: [orbit, angleReadout]` to select just those two. Each view must
read this scene's model, and appear once. It reserves the model write as well as the
pictures, so a simultaneous tween or machine state adoption is refused. Its targets
are the pictures on screen when its turn begins, including pictures swapped in by
earlier syncs. The family-shape, easing, seeking and single-use contracts are the
same as `view.tween`.

Parts of an authored transition follow with `c.follow(spec, opts)` on the
transition's choreography, `spec` a `FollowSpec`, `{ from, to, draw }`:

```ts
const refill = c.follow(
  { from: prev.at, to: call.at, draw: (t) => [fill(balanceAt(t)), climbTo(axes, climbed, t)] },
  { targets: [level, rise], runTime: REFILL_S },
);
```

A target named by key is owned, as `c.own(key)`; a mobject target is one the author
already holds, such as an inserted part. One number, sampled between `from` and `to`
at the eased alpha, decides every target, so a bucket's level and the chart's climb
agree at every frame. `from` is a number or a function read when the play begins, so a
member of a `Succession` starts where the one before left the value. Eased progress
at or below 0 gives exactly `from`. Progress at or above 1 gives exactly `to`.

`draw` returns the picture at the value, one fresh mobject per target, and each is
written into its target with `become`. A follow therefore writes nothing but its
declared targets, which `play()`'s one-writer check covers, and writes them only from
the value, so nothing carries over from the previous frame and a seek renders the
frame a full run renders. It registers no updater, so seeking still skips.

`play()` admits the targets and refuses a second writer of any of them in the same
play (every animation reports its `targets()`). With `remover: true` all of them leave
the scene after the play. Refused before anything is drawn: non-finite values, an
empty or repeated target list, a `from()` that returns `NaN` at begin, a `draw` that
returns the wrong number of pictures or a target itself, and a picture whose different
shape would drop a keyed part.

The token bucket's refill draws the gauge at `min(5, previous + elapsed × rate)` and
the climbing line up to the same elapsed time, so the corner where the cap takes over
appears in both at once; the accept or refuse that follows is a discrete `Transform`.
The ring buffer turns each pointer through one angle, from the slot it leaves to the
slot it reaches, so its invariant that the pointers stay on their circle holds on
every frame. [Sampled parameters](PARAMETERS.md) records why each changed.

`mobject.become(other)` (manim's name) is the write a follow or a tween makes: it takes `other`'s
points, style and fields in place, keeping this mobject's key and parent.
With the same family shape each member takes its counterpart's data, so children
keep their identities too. A different shape replaces the children, as a readout
whose number gains a digit needs; that is refused when any child carries a key, so a
keyed part cannot silently vanish. `other` is not changed.

## Stage and diagram actions

The stage's and a diagram's verbs compose as these do. Each returns an
[action](REFERENCE.md#actions): an animation that plays itself when awaited, or
plays in the `play`, `AnimationGroup`, `LaggedStart` or `Succession` it is handed to.

```ts
await this.play(s.focus(d.get('cache')), d.walk([['client', 'cache']]));
await this.play(new Succession([d.reveal(['cache']), s.enter(callout(s.drawing, d.get('cache'), 'warm')), view.sync()]));
```

An action is decided when it is called and does its side effects (keeping a panel,
recording a walk) when it plays, between its animations as an awaited one does. Its
beats run in turn inside the play, as a `Succession`'s members do. It plays once, and
a step that ends with an action made in it and never played fails. `s.show` is decided
once the diagram's layout is read: `play()` waits for that, through any `Succession` or
group, and each group lays out its members' times when the play begins, so
`new Succession([s.enter(title), s.show(spec)])` builds the diagram after the title.

## Composition and verification

Growth and pulse capture geometry as the play begins. Both support the existing
fixed-frame seek model and expose their written target to the ordinary schedule
ownership checks, and both can be sampled out of order without integrating
previous frames.

`test/choreography.test.ts` checks independent geometry and opacity expectations,
the old growth and message-token frame sequences, malformed inputs, state isolation,
conflicting writers, nested schedules and SVG and trace seek equality; for a follow,
begin-time starts in a `Succession`, refused writers, admission and removal of every
target, and a mid-sweep dot that sits on its circle. The installed-package smoke test
runs the compiled recipe and checks its final model state.
