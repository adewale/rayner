# Machines: a model driven by events

The [Hanoi](WORKED-EXAMPLES.md#explore-a-puzzle) model rejects a large disk placed on a smaller one. A test can exercise that refusal even if the story only shows legal moves.

A `Machine` applies the model's rules to events. The narrative chooses which events to show.
The [player](#the-player) replays those changes. `rayner check` also tries alternatives outside
the narrative, up to the exploration limit of 256 states per origin by default.

## Test the model before drawing

A loop, a join and several independent variables fit in one model. Start with the operations the system permits. Use `exploreModel` from `rayner/testing` in a test to get one shortest route to each reachable state. Here is the core of the [Latest Search test](https://github.com/adewale/rayner/blob/main/scenes/explainers/latest-search/model.test.ts).

```ts
import { exploreModel } from 'rayner/testing';
import { raceStart, RACE_EVENTS, raceNext, raceShowsStale } from './model.ts';

const routes = exploreModel({ start: raceStart(false), events: RACE_EVENTS, next: raceNext });
const stale = routes.find(r => raceShowsStale(r.state));
console.log(stale?.path); // ['start A', 'start B', 'A lands']
```

Try `raceStart(true)`. The same search finds no stale publication. Run the returned events against an independent implementation before generalising. [Replay both pictures](OVERVIEW.md#a-difference-you-can-investigate).

`exploreModel({ start, events, next, bound?, end?, limit? })` takes the model fields of a `MachineSpec`. It returns `{ state, path }[]` in breadth-first order, starting with an empty path. Ties follow event order. Inputs to the rules are frozen copies of JSON states. The search respects refusals, `bound` and `end`. It throws if another distinct state exists beyond `limit` (default 256). The regular scene report can describe a sample. This test helper requires the complete reachable set within the supplied rules.

Equal full states share one entry even if their paths differ. An `observe` projection never merges them. To test a claim about history, retain what matters in the model, as the search example does with its publication log. One path per state cannot establish what happens eventually on every possible run.

## Making one

Run `rayner init --machine <directory>`. In the [starter](../scenes/tutorial/door), a delivery driver
with both hands full stands outside a locked glass door. Will turning the key let the driver walk
straight in?

Watch the bolt. Turning the key draws it back, but the panel stays shut. Opening the door
takes a push. The same push had no effect before the key turned. Two shut doors can look
alike and behave differently. The model needs three states — locked, closed with the bolt
withdrawn, and open.

Give `explain` the starting model `doorStart`, the events, the rule `doorNext` and a drawing.
Name the turn once with `say('rule', { send: ['unlock'], … })`. Rayner follows the panel and bolt
by their keys in `drawDoor`. The picture and the words can both use the resulting state.

Try changing only the result of unlocking a locked door in
`model.ts` from `closed` to `open`. The two steps agree about the automatic opener.
The independent table in `model.test.ts` still catches the change. Restore the original rule
before continuing.

### Comparing two moments

Use a plain title and caption when the words are fixed. When a claim depends on a move, read
the result of the named step. This shorter version of Door puts the opening question and the
answer on opposite sides of the turn.

```ts
export default explain({
  model: doorStart, events: DOOR_EVENTS, next: doorNext, draw: drawDoor,
  narrative(say) {
    say('door', {
      title: 'The driver has both hands full',
      caption: 'If you turn the key once, can the driver walk through?',
    });
    say('rule', {
      send: ['unlock'],
      words: ({ rule }) => ({
        title: 'Turn the key',
        caption: rule?.door === 'open'
          ? 'The key also triggered an opener. The panel swung aside.'
          : 'The bolt withdrew. The panel is still shut. Someone has to push.',
      }),
    });
  },
});
```

Rayner prepares the moves in order, then gives `words` the read-only state after each named step. Keep `next` pure. A step without a move keeps the preceding state. Reading a later state leaves the current picture alone.

[Ring Buffer](https://github.com/adewale/rayner/blob/main/scenes/explainers/ring-buffer/scene.ts) puts an empty ring beside a full one. Both pointers are at zero in both rings. The fourth argument to `draw(state, context, shown, stops)` lets the opening picture put `stops.fill` beside the current state. Compare `stops.slots` and `stops.fill` to see which field gives the difference away.

[The ring buffer's code walkthrough](https://github.com/adewale/rayner/blob/main/scenes/explainers/ring-buffer-code/scene.ts), which the published explainer no longer plays and the repository keeps as a regression fixture (`ring-buffer-code`), then shows the same operations with code visible. Both calls share the empty `start`, rules and groups of moves. Rayner reuses the last matching run on this stage, even when the step IDs, drawings and timing change. Omit `start` to continue where the preceding story left off. Ring Buffer’s `bound` explains why the demonstration stops at nine values even though the queue can accept more.

A model test can begin from the initial state or from the state reached by the story.

### When the model needs its own machine

When several steps use the same rules, give `explain` the events and the rule once.
It constructs a `Machine` from `rayner/drawing` for the scene. Construct one yourself
when two parts of a scene need independent event rules.

Start with an open door. Closing it takes one move. Sliding the bolt into place takes another. Give both moves to `send` to show that order in a single step.

```ts
import { explain } from 'rayner/explain';
import { DOOR_EVENTS, doorNext, type DoorState } from './model.ts';
import { drawDoor } from './picture.ts';

export default explain({
  model: (): DoorState => ({ door: 'open' }),
  events: DOOR_EVENTS, next: doorNext, draw: drawDoor,
  narrative(say) {
    say('open', {
      title: 'Start with the door open',
      caption: 'What must happen before the bolt can slide into place?',
    });
    say('locked', {
      send: ['close', 'lock'],
      title: 'Close it, then lock it',
      caption: 'Closing puts the panel against the frame. Only then can the bolt slide into its slot.',
    });
  },
});
```

The story ends with the door locked. The checker can still try locking the door while open and inspect the refusal.

[Sort as Text](../scenes/tutorial/sort-as-text/scene.ts) gives `explain` the rules from the start.
The answer step reveals the sorted row with `shown: { sorted: true }`. The array stays the same
until the last step sends `add 100`. The model starts with three numbers. The story ends with four.

`machine.spec` contains the resolved rules. It keeps frozen copies of the event list, views list,
labels and transition map. Each read of `machine.spec.start` returns a fresh copy.
A standalone `exploreModel` call always needs a starting state because there is no scene.

A sequence computes each successor once as it builds the schedule. Each event adopts its
successor at its turn, records the event and animates all its views together. The next event,
the trace and the explorer see the same JSON fields. An optional field set to
`undefined` disappears. Use `null` for an explicit empty value.

| Spec field | What it says |
| --- | --- |
| `start` | The exploration origin. Defaults to the scene state when you construct the machine |
| `events` | Distinct event names in exploration order. Include at least one. Empty names and commas are invalid |
| `labels` | Optional display names for events in model probes |
| `next(state, event)` | The model's step, from the model module: a new state, or `refuse(reason)` when the state refuses the event, the reason in the reader's words (`undefined` refuses with no reason) |
| `bound(state, event)` | Where the story stops though the model would go on: the reason, else `undefined` |
| `end(state)` | Where the story ends: the reason when `state` is finished, else `undefined`. From a finished state every event the model would take is beyond the story with this reason, and its refusals stay refusals |
| `transition` | One rule for all events or a map for particular events ([below](#refused-events-bounds-and-authored-transitions)) |
| `result({ event, before, after })` | A transient response for an accepted event, kept as `shown.result` outside durable state identity ([transient responses](#transient-responses)) |
| `motion({ event, before, after, target })` | Keyed context that must be present, absent or clear of text during a travel beat, checked by `rayner check` ([context during a trip](#context-during-a-trip)) |
| `views` | By default, the machine takes the scene's attached model drawings in paint order at construction and keeps that list for replay. Enter drawings before construction. Supply `views` for a subset, for pictures you will enter later, or `[]` for a model alone. Each listed view must belong to this scene. |
| `match` | How the views morph without an authored transition (default `{ by: 'key', text: 'whole' }`, a [`Match`](MATCHING.md): keyed parts keep their identity, and a keyed word that changes is replaced) |
| `runTime` | Each event's morph or transition in seconds (default 0.6), or a function of `{ event, before, after }` |
| `liveStart` | Optional probe origin. Use `'start'` to test from the model's beginning. By default a probe begins at the step's resting state when an event is possible there, otherwise at `start`. This leaves the story unchanged. |
| `limit` | A positive finite integer: the most states exploration visits from one origin (default 256) |
| `observe(state)` | Optional pure JSON observation the picture must distinguish. Defaults to the full model; equal observations may share a description, while different observations must have distinguishable accessible descriptions. It never changes exploration or which events and transitions are checked |

In the [door example](../scenes/tutorial/door/scene.ts), TypeScript infers the state and
event types from the initialized scene, the event list and the model’s `next` function.
TypeScript catches `send: ['unlok']` before playback. Keep explicit types
when a model leaves an input unconstrained, for example when `next` ignores its event.

To reuse one motion rule, type its argument as `Transition<S, E>`. You can choose
which events use it in the constructor, for example
`transition: allEvents ? move : { close: move }`. The machine stores a frozen
event map in `machine.spec`. The `MachineSpec<S, E>` type describes that map form and requires `start`.

A scene whose machine drives
one chapter of a state that changes shape ([typed state](REFERENCE.md#typed-state-and-shown)) narrows in
`next` and in its transitions: `next: (st, e) => roundNext(having(st, 'pick'), e)`.

`machine.send(event, from?)` builds one event's schedule for one state (the scene's state by
default) and refuses to play from any other, so a replay cannot drift from the model.
`sendSequence(events, from?)` chains them. Each returns an
[action](TESTING-REFERENCE.md#actions): await it, or hand it to `play()`, a `Succession` or a group, and a
step that ends with one never played fails, as it does for a stage verb.

For a prediction about a named step, use [the step’s own result](#comparing-two-moments).
For a separate what-if, `machine.preview(events, from?)` returns the starting model and
one model per event. It applies the same refusals and bounds as playback. It leaves the
scene alone, makes no animations and records no events.

[Token Bucket](https://github.com/adewale/rayner/blob/main/scenes/explainers/token-bucket/scene.ts) tries the same ten requests at
three refill rates. When a preview starts from the current scene state, the machine
keeps that run for playback. Trying other starting states leaves it available. A matching
state and event can use the result even if playback splits the requests across several
steps. Editing a returned copy cannot change the story. A fresh scene or an independent
check evaluates its own rules.

`rayner check` explores the model from `start` and checks transitions against their destination
pictures. For a probe assigned to a step, the checker uses `scene.shown` as that step ends.
For an inferred probe, it uses the presentation in effect when the machine last played.

Each event records `{ kind: 'event', event }` as it begins, followed by its views' match
evidence, so a fidelity test can check the events a step replayed and the state it ended in
against an outside oracle. `statecharts` does this for both its machines: the parent step
replays POWER_ON, START and GROUND, the frother step POWER_ON, START and FROTH, and the test
checks the events and each final configuration against the XState fixture.

**Views read the state, and nothing else that changes.** Exploration redraws each state after
the run, so a picture that also read a variable outside the state would be drawn wrongly. Every
`View` is made from `(scene, draw)`, and a draw may read `scene.shown` as well: which picture a
chapter shows belongs there, not in the model. A machine changes only `shown.result`, and only with a
[`result`](#transient-responses) callback, but what is shown
may change between its events (a guided tour moving a code panel's lit line). The checker uses the presentation belonging to the step it is testing.

## Refused events, bounds and authored transitions

An empty ring cannot supply a value. Return `refuse('the ring is empty, so pop has no value to take')`
from that branch of `next`. Import `refuse` and `isRefusal` from `rayner/model`. A model test can
use `isRefusal(value)` to narrow the result to a `Refusal` and check its `reason`
with `value.reason`. Returning `undefined` also refuses the event
but supplies no reason. Exploration skips a refusal. An authored `send` fails before the event plays.

The token bucket can accept another request after the tenth, but the story ends there.
Use `bound` to give that stopping condition and its reason. Exploration stops at that boundary.
`rayner check` fails a bound applied to an event the model already refuses.

When every event follows the same motion rule, pass one function to the machine.
For instance, [Latest Search](https://github.com/adewale/rayner/blob/main/scenes/explainers/latest-search/scene.ts) uses one function to choose the motion for starting a request or receiving its response.

```ts
transition: t => (t.event.startsWith('start') ? start : land)(t, t.choreograph()),
```

Rayner supplies `t.event`, `t.before` and `t.after` when that event plays. The model's
event list determines which events receive the rule. A refused event never plays it.
For a few exceptions, supply a map instead. Other events keep the default keyed morph.

With one drawing, `t.choreograph()` uses it automatically. With several drawings, pass the key of a part, as in `t.choreograph('bucket:level')`. Rayner checks both ends of the move so a part can appear or leave. Exactly one drawing must own the key. Use `t.target('bucket:level')` for that drawing’s destination. The model still supplies a single outcome for them all.

The transition's `t.choreograph(view)`
names the keyed parts of a view's picture and of its target, and each call animates some of
them in the author's order; `rest()` moves every part no call named to its target, so a transition that
forgets a part still ends on the target. From `ring-buffer-code`, with the refused push left out:

```ts
transition: {
  push: (t) => {
    const { before, after } = t, slot = before.tail;
    const c = t.choreograph(`ring:slot:${slot}`);
    return new Succession([
      arrive(c, before, after, false),                                  // push(v) comes in
      ...outline(c, slot, 0.35),                                        // the slot at tail is outlined
      together([
        c.enter(`ring:value:${slot}`, { from: `ring:incoming:${pushArg(after.operation)}` }), // the value grows from push(v)'s
        c.morph(`ring:slot:${slot}`),
      ]),
      together([turn(c, 'tail', before.tail, after.tail), fields(), c.rest()]), // tail turns round the ring; the rest finishes in place
    ]);
  },
},
```

| Call | What it does |
| --- | --- |
| `morph(key)` | The current part becomes its target |
| `enter(key, { from?, create? })` | A part only the target has: faded in, drawn, or grown from a copy of the current part `from` |
| `leave(key)` | A part only the current picture has fades out and leaves the picture |
| `insert(key, like)` | An unseen copy of `like`, for the author to animate; it must end as the target part, or leave when the target has none (a token walking a link) |
| `own(key)` | The author animates this current part (with `follow`, say) and must end it as the target part |
| `follow(spec, { targets })` | Targets, by key or mobject, follow one number through the transition, each drawn afresh at every sampled value ([following one number](https://github.com/adewale/rayner/blob/main/docs/CHOREOGRAPHY.md#following-one-number)) |
| `travel(key, token, path)` | A token passing along a path, which the target does not have (a message on its arrow, an event walking a link): returns `appear`, `move` and `leave` for the author to place beside other motion. state-machine, statecharts and oauth-pkce use it |
| `rest()` | Every keyed part not yet handled: morphed, faded in or faded out |

`from(key)`, `to(key)`, `has(key, side?)` and `keys(side)` read the two pictures without animating. `t.choreograph(view)` returns a `Choreography`, the type a helper that builds part of a transition takes (`ring-buffer-code`'s `arrive(c, …)`).

A transition, typed `Transition<State, Event>` from `rayner/drawing`, is built from `{ event, before, after, target(view), choreograph(view) }` when its
turn comes, from the pictures on screen then, and begun through the scene, so a part that fades
out leaves the picture. A part may leave and enter again, which replaces it in place. A part
brought in is in the picture from the start but unseen, and joins when its turn comes, so
`play()` never takes it for a new mobject. When the transition ends, each keyed part of each view
takes its drawn counterpart's data in place, in the drawn stacking order: nothing moves, and
every part keeps its identity for the next event. A view whose parts do not line up one to one
by key (a part with no key, or a key two siblings share) is redrawn from the state instead.

A transition may return an action that waits for what it reads, as `s.show` of a diagram not laid
out yet or `d.morph` does: its turn comes mid-play, after `play()` has waited for everything it was
given, so the play waits again there, before its next frame, and the frames are those of an
action that waited for nothing. What a transition makes is held to one writer per mobject against
everything else the play drives as it begins.

## Transient responses

A response can be presentation without multiplying durable model states. Supply
`result: ({event,before,after}) => ({status:200})` in the machine spec and read it in a view's
second argument, `shown.result`. The callback runs for accepted events; return `undefined` to
clear the previous response. It preserves other `shown` fields. Refused and beyond-story
events leave the picture alone. A request answered with a 401 is an accepted transition that
produces a response; a request that cannot be sent is a refusal.

Keep the callback pure. For a typed scene, declare the presentation shape separately, for
example `override shown: {result?:{status:number}} = {}`; the scene takes its shown type from
that field. The durable `State` then needs no last-response field.

The trace records the result as JSON. It is excluded from
durable state identity and the exploration limit. `check` still draws and plays every accepted
edge with its own result, even when several responses lead to the same durable state.
`liveStart:'start'` clears the last response when exploration
starts from the model's beginning. An authored transition can also read `t.result`.

## Timing and whole words

An authored transition longer than its event's `runTime` is rejected with both durations and
the event name. Increase the declared duration or shorten the motion. Caption-reading holds
are separate. Keyed motion also rejects movement continuing beyond five seconds; a static
caption hold does not count as movement.

`c.rest({text:'whole'})`, the default, replaces a changed keyed `Text` in two halves without
overlapping or morphing its glyphs. Use `text:'glyphs'` deliberately for glyph motion. Building
an `enter` before a `leave` is allowed; play the leave first. `c.enter(key,{from})` can grow a
Group from another part through a temporary proxy, preserving the target's family and keys.

## Context during a trip

A machine can state what the reader must see while one of its parts travels. In
the conversations chapter the ledger heading and its two field labels stay on
screen during a reply. The values under the labels change when the reply lands.

```ts
motion: ({ event, after }) =>
  ['ask', 'you', 'read'].includes(event) && after.said?.at === activeOf(after)
    ? [{
        view: world,
        during: 'turn:flight',
        present: ['written:title:0', 'written:author.type:label', 'written:role:label'],
      }]
    : [],
```

The callback receives the event, its `before` and `after` states and
`target(view)`. It returns an array of `MotionRule` declarations, or an empty
array for a branch where the relationship does not apply. Each rule names a
view of that machine and one exact travel key.
`pass`, `carry` and `c.travel` use their supplied id. `flight` appends
`:flight` to its destination key. The validator subscribes to the actual
movement as the event builds, so the declaration remains independent of the
transition that produces it.

`present` and `absent` list exact keys in the specified view. Each subject
must resolve uniquely in at least one endpoint picture and at most once in
each. On every sampled frame of the move, `present` requires the subject to
contribute pixels to the composited 800 × 450 picture: omitting that exact
subject must change the picture. Camera, strokes, fill, inherited clips and
foreground paint, including later views, all apply. RGBA changes count, including
alpha-only ink in a transparent letterbox. `absent` requires retirement
of the subject's on-stage drawing even when another object could hide it; an
opaque cover does not remove a physical source. This continues when the
traveller goes offstage. Presence establishes some visible ink, not complete
readability; the separate occlusion checks judge foreground objects that cover
words. Use a subject key for each part that matters when a panel contains
several independently required labels.

`clearText` names exact contextual reading surfaces which this traveller must
leave unobstructed during its actual move beat. It also requires their presence.
For example, a refreshed key can declare `clearText: ['lane:api:name']` so its
narrow blade cannot interrupt the API lettering while the lane explains the trip.
This is an authored actor/victim/event/phase assertion; the checker cannot infer
which text explains a protocol. Do not name the traveller's own source or landing
attachment as contextual text.

The native check compares black/white glyph contribution with the complete
traveller present and knocked out, retaining original glyph/actor opacity,
holes, strokes, clips, foreground order and camera. A native glyph core with at
least 128/255 contribution must not lose 32/255 or more to that traveller on any
sampled move frame. This excludes faint antialias fringes and negligible alpha;
it is a precise 800 × 450 sampling contract, not a claim about every display or
human reading accuracy. Bounds only prune native work, and unchanged snapshots
reuse their result. Only explicitly named surfaces of active trips incur these
cropped renders. The generic 30% cover and 90% occluded-glyph heuristics retain
their existing thresholds and meaning. Structured corpus observations distinguish
this contract with `requirement: 'clear'`, the travel key as actor/mask and the
exact text key as victim; its rejection is separate from a generic diagnosis.

The checks cover authored replays and model probes. Each declared
traveller must move and paint at two distinct screen positions. To locate its
visible ink, the checker renders the whole stage with and without that
traveller and measures the centre of the pixel differences. This accounts
for foreground objects from any view. Repeated trips with the same key are
checked individually. Concurrent trips need distinct keys. Takeoff and
arrival fades can hand the ink between co-located drawings. For example, a
ring can fade off its hook as its travel copy appears, and the hook can
display a separately keyed empty outline during the trip.

## The default transition

An event with no authored transition matches parts by key. The default event lasts 0.6 seconds.
A paint change or a departing mark settles quickly, leaving the landing in view. A new mark
starts appearing immediately when nothing leaves. A longer trip uses more of the event.
All pictures share the pace of the largest visible change, even a miniature of the same move.

When parts both leave and enter, the old parts shrink and fade out over the first half and
the new parts grow and fade in over the second. A keyed Text whose words change counts as a
replacement (`text: 'whole'`), so the old word clears before the new one appears. Parts without a
key under no keyed part fade the same way. An explicit `runTime` or `match` keeps the staged
halves even for one-sided changes. Each view ends exactly on the state's picture.

**Why staged.** Drawn frame by frame (`runLive` with an animating sink), for python-dict, which
authors no transitions, and for ring-buffer-code with its transitions taken out, the other defaults
put words on top of each other:

- **An unstaged keyed sync** (`match: 'key'`, `staged: false`) fades out every part that goes
  while every part that comes fades in, over the same time. Midway through a transition python-dict's panel
  shows "KeyError" and "not found", and "pear is still stored, in entry 1." and "Slot 0 has
  never been used…", on top of each other, half faded, for about a third of the transition;
  ring-buffer-code's operation card shows "push 7" and "pop" overlapping.
- **`t.choreograph(view).rest()`, staged**, morphs a keyed part that persists whole, so a cell
  whose word changes morphs "KeyError" into "not found" letter shape by letter shape. And
  `rest()` sees only keyed parts: python-dict's note and ring-buffer-code's readouts, which are
  unkeyed, jump to the new words in the last frame.

The keyed sync, staged, shows no two words in one place: the old words are gone by halfway and
the new ones come after, while the slots, arrows and rings that both pictures have move
throughout. Every part, keyed or not, takes part. A machine that wants other motion authors a
`transition`.

## What check does with a machine

After each scenario runs, `rayner check` replays the scene up to each step selected for a
machine probe. Without explicit offers, the checker uses the last step the machine played
in, or the end of the scene if it never played. Missing views are an error.

The checker walks each machine's graph breadth first from `start`. For the active machine
it also explores from the probe origin, normally the step's resting state. If two machines
last played on the same step, both get their start walks and only the active one gets the
additional walk.

Each distinct origin gets up to `limit` states, even when the probe origin appears in the
start's bounded walk. Overlapping states are drawn once, after each origin's completeness is
recorded. A walk is complete only when its graph is exhausted: exactly `limit` states can still
be the whole graph, while an unvisited successor proves truncation. Each state is redrawn as a resting
picture, and fails if it

- has colliding text or a connector over a label (the same rules as resting pictures),
- shows a label under 14 px at a 1280 px stage,
- at a machine step, shows a label under 12 px on a 390 px phone both in the whole picture and
  in every close-up that contains the complete label (see [checks](REFERENCE.md#checks)),
- has no description,
- does not show its state (the fidelity check `assertViewFollowsState` makes), or
- is described exactly as a reachable state with a different declared observation. Without
  `observe`, that means a different full model; an explicit observation can deliberately hide
  model differences while the checker still explores both states.

For each accepted event from a visited state, the checker runs the authored transition or
default morph. It waits for dependencies such as a diagram's layout before playing the move.

Each invariant is checked on every frame
of both kinds of transition, and the first frame one fails on is reported by how far through
the transition it is. Each machine report records the `sampled-transitions` scope, transition
count and per-invariant checked/held frame counts. Checked frames count invocations; held
frames count explicit `true` results, with absent held entries meaning zero. These counts
describe the admitted walk;
a sampled walk does not establish invariants for unvisited states. The transition must end on the pictures of the
state it reaches, compared as rendered, so taking those pictures moves nothing. A
transition that ended elsewhere would leave the view there for good, since a rebuilt picture
keeps its place.

Breadth first means the events reported for a failing state are the shortest that reach it,
which is the shrinking a generated-sequence check would otherwise need. `statecharts` reaches all
9 configurations of the frother machine. A picture that marks only the outer box fails at
`after POWER_ON`, `after POWER_ON, START` and `after POWER_ON, FROTH`.

## Limits

- **Distinguishable is not correct.** The description check proves states are told apart,
  not that each is drawn rightly: a picture that never marks frothing still differs between
  grinding-and-still and grinding-and-frothing, and passes. Say what must be true with an
  [invariant](EXTENDING.md#hold-an-invariant-on-every-frame) or a fidelity test.
- **A model probe uses the authored framing.** The checker measures labels in the whole
  picture and in the step's planned close-ups. A label readable only in a close-up can
  still produce a whole-picture warning. The served review visits the authored stops.
  Separate browser tests can draw alternative states without making them player stops.
- **A large machine is sampled.** For example, the ring buffer has more states than its
  256-state budget. `sampled` means a walk left a successor unvisited. A graph with exactly
  256 states can still be complete. `describeExplainer` reports `states`, `complete` and
  `sampled` for the walk from `start` and records the probe origin separately under
  `live`. The two walks may overlap.
- **The oracle is XState's explored graph.** `scenes/explainers/statecharts/oracle/statecharts.ts` records every
  configuration XState reaches and where every event leads, for every chart. The model is
  compared with that whole graph, and generated event sequences walk it too, so no XState
  install is needed in tests; regenerating the fixture needs the pinned release.
- **A state is compared as JSON.** Two states equal as JSON are one state.

## The player

Readers can step, replay, scrub through recorded changes and compare authored settings. Each stop in the narrative has a reproducible position. Following a link never runs an additional sequence of reader-supplied events.

Keep the larger space of possible events in the model. Use tests to try illegal moves, explore other orders and check refusals. The machine checker and developer probes can still inspect alternatives. The `live` and `liveStart` metadata on older scenes apply to those probes only. Neither the player nor the essay offers a machine console.


## Explainers with machines

Ten catalog lessons outside the Poppy series use machines.

| Explainer | Probe at | State | Events | What is drawn from state | Explored |
| --- | --- | --- | --- | --- | --- |
| `statecharts` | `parent`, `frother` | A chart's configuration and the boxes it is in | The chart's events, through the model's `send` (`drivenNext`); an event the configuration does not handle is refused, as SCXML discards it, naming the boxes without its arrow | The chart, its active boxes and the arrows they light | 5 and 9 configurations; every event authored: a token runs along the arrow of the state that handled it |
| `ring-buffer` | `result` | `RingState` holds the slots, markers, last operation and next value | `push` and `pop`. An empty ring refuses a pop, a full one reports Full on a push, and the story stops pushing after 9 | Fixed slots, markers and queue order. The fixture `ring-buffer-code` adds the code, pointer motion and operation readouts at `implementation-result` | Each machine samples 256 states from an empty ring and reaches all 98 states from its result step in either scenario |
| `cache-policies` | `evict`, `try` | Two independent three-slot caches and their shared request history | Each of A, B, C and D goes to both caches. Probes cover requests five through eight after the first eviction or nine through eleven after the worked example | Both newest-first orders, hit and miss counts, last results, evictions and request history | 341 prefixes after four requests and 85 after eight in each scenario |
| `state-machine` | `send`, `closed` | `SocketState`: a WebSocket's readyState, the last event and what it did, the branch of `send()` it ran, the messages the server got, the links travelled | `send()`, `close()`, `server accepts`, `server answers close()`; the server's two answers are refused outside CONNECTING and CLOSING, `close()` before open and a third message are past the story's bound, and a `send()` that throws or sends nothing is an answer the picture shows | The diagram with its trail (`Diagram.picture`), the ring, `send()`'s branch boxed in Node's own code; the card | 23 states from a new socket, 14 from an open one; every transition played |
| `token-bucket` | `later` | `BucketState`: tokens, last refill and every call so far (arrival, 200 or 429, balance found and left) | `request`: the next of the client's ten scheduled requests arrives; the bucket refills on arrival, so there is no tick, and an eleventh request is past the story's bound | The bucket's level, the balance chart, the request boxes and the readout | 11 states per rate; a request's refill climb is one `g.follow`, then a token leaves for its box or a 429 ring appears |
| `monty-hall` | `choice` | `Round`: what the reader knows (the pick, the door opened and what it showed, stay or switch, where the car was shown) | `pick X`, `open X: goat` or `car`, `stay`, `switch`, `car behind X`; the rules refuse a second pick, the host opening your door or opening twice, the informed host opening the car, and a decision after the car is shown | The three doors | 46 rounds with the informed host, 52 with the random one; every round is a cell of the strip, with its winner |
| `latest-search` | `overwrite`, `reader-guard`, `page-only` | `RaceState`: tickets, the event log, what the page shows and every write | `start A`, `start B`, `A lands`, `B lands` (B starts after A; a response lands once, after its search started) | The timeline: search bars, landings and the page's spans, a stale span outlined | 10 states per machine, unguarded and guarded: every interleaving; the guarded page never shows a stale result (an invariant), the unguarded one does after two orders |
| `oauth-pkce` | `any-order` | `SignIn`: the request and its challenge, who holds the code, each app's answer, whether the code is spent | `AUTHORIZE`, `AUTHORIZE_S256`, `REDIRECT`, `INTERCEPT`, `CLIENT_REDEEMS`, `APP_REDEEMS`; a code is used once (RFC 6749 §4.1.2) | Three lifelines across the browser and TLS lanes, each message in its slot with a refusal's reason | 20 states; with a challenge the malicious app gets no token in any order (an invariant, and a deliberate defect that sends the real verifier fails it) |
| `bloom-filter` | `try` | `Row`: the bits, the names that set each one (the fills), the names taken and cleared, and the last check with the filter's answer | `take eel`, `take owl`, `check wolf`, `check owl`, `check cat`, `check eel`, `clear dog` (through the model's `take`, `check` and `clearBits`); taking a name twice and clearing dog twice are refused | The row with each name's fill, the legend of names taken, the check's bits outlined (a 0 in red) and its answer beside the truth: a false positive, or after clearing dog a false negative for cat at 16 bits or eel at 32 | 65 rows per scenario, from cat and dog taken |
| `python-dict` | `broken`, `marker`, `missing` | `DictState`: the eight-slot index and the entries, how a deletion leaves its slot (CPython's D, or the counterfactual that empties it), and the last event's search | `del d[0]`, `del d[8]`, `del d[16]` (refused when the key's search cannot find it, as Python raises KeyError), `d[0]`, `d[8]`, `d[16]`, `d[24]` (a missing key is an answer, not a refusal) | The slot row, the search's arrows, the entry table with [keyed cells](REFERENCE.md#drawing-kit), the panel and the note | 40 states with emptying (`broken`), 45 with CPython's marker (`marker` and `missing`); the staged keyed morph writes D (or a dash) into the slot and dashes into the entry row in place |

What each refuses, in its model's words (the tests pin each reason):

- `statecharts`: an event no state the chart is in handles: "no GROUND arrow leaves idle or on,
  the box around it, so the machine ignores GROUND" (`drivenNext`).
- `ring-buffer`: a pop of an empty ring: "the ring is empty, so pop has no value to take". A push
  to a full ring is not refused: it returns Full, which the ring shows.
- `state-machine`: the server's answers, where the socket cannot take them: "the socket is OPEN,
  and the server accepts the handshake once, while it is CONNECTING"; "the socket is OPEN, so there
  is no close() to answer". A `send()` that throws InvalidStateError is not refused: the throw is the
  answer the picture shows. `close()` before open and a third message are past the story's bound.
- `token-bucket` refuses nothing: a 429 is an answer the picture shows, and the eleventh request is
  past the story's bound.
- `monty-hall`: which rule of the game forbids the move: "you picked door A already, and you pick
  once", "the host opens a door only after you pick one", "door A is yours, and the host never
  opens your door", "the host knows where the car is, and never opens its door", "the host opened
  door B already, and he opens one door", "you stay or switch once the host has opened a door",
  "the host showed the car behind door B, so the round is over", "you chose to stay already",
  "the car is shown once you have stayed or switched", "door B is open and shows a goat", "the car
  was shown behind door C already".
- `latest-search`: try starting B first. The refusal names both queries and tells you to start A. Other refusals include "search A has started
  already, and each search starts once", "search B has not started, so it has no response to
  land", "search A’s response has landed already, and a response lands once".
- `oauth-pkce`: "the client has sent its authorization request already, and a sign-in sends one",
  "there is no code to redirect yet: the client has not sent its authorization request", "the
  redirect has brought the code to the client already", "the malicious app has caught the redirect
  already", "the malicious app has no code to redeem: no redirect has brought it one", "the client
  has redeemed the code already, and the server answered Access token".
- `bloom-filter`: "eel is taken already, and its bits 23, 20 and 1 are set" (at 32 bits), and
  "dog’s bits are cleared already: dog has left".
- `python-dict`: a deletion whose search cannot find its key: "the search for 0 stops at
  never-used slot 7, so del d[0] raises KeyError and changes nothing".

Drawing each main picture from state can reach pictures the story never shows, and exploration
checks those too: two ring-buffer states that differ only in the next value to be pushed must
look different (the ring shows "next N"), and latest-search reaches an order no scenario shows
(A answers before B starts). `state-machine`'s diagram is drawn by the view: `Diagram.showBy(view)` takes the live diagram off
the stage and keeps the stage describing it.

## Tried and not kept

- **A separate live-step API with its own `view` and `describe`** (the sketch in issue 88).
  Views and stage descriptions already do both; a second set would let them disagree.
- **Generated random event sequences.** For machines this size, breadth-first exploration
  reaches every state, reports the shortest failing events and needs no seed. A larger
  machine is sampled breadth first up to `limit`; random sequences remain an option there.
- **A button per event.** A model can admit many sequences beyond the one the narrative
  explains. Keeping those sequences in tests lets the player restore a named stop directly.
- **A token-bucket of free requests plus a refill tick.** It would contradict the caption (the
  bucket refills lazily, on arrival) and reach about 350,000 states; driving it by the client's
  own schedule keeps it honest and small.
- **A trail laid over the diagram as a copy of the link.** The copy's route sat above the
  label's backing plate, so it crossed its own label (the route check said so), and a copy with
  the label drew the label twice. Drawing the whole diagram from state (`Diagram.picture`) has
  no overlay.
- **Finishing a transition with a one-frame keyed morph.** Parts without keys (a readout's
  glyphs) faded out and back within a frame. **Finishing by swapping in the drawn pictures** gave
  every part a new identity in the frame the next event's copy appeared, which the motion
  check could not pair. Taking the pictures in place keeps identities and moves nothing.
- **Building a transition when its schedule is built.** In a replay, the second event's
  transition held the first picture, which the first event's finish had replaced. It is built
  when its turn comes.

### Protocol outcomes and story bounds

A request that happens and receives an error response is a transition. Record that response in
the model so the picture and its description can show it. A refusal represents an event that
cannot happen in that state. An HTTP 401 response alone does not make the request a refused event.
A story `bound` applies to an event the model accepts; applying it where `next` already refuses
fails `check`, because the model's refusal already explains that event.

The page and the bare-runtime check provide `URL` and `URLSearchParams`. Protocol models can use
their standard relative-path resolution, query decoding and normalization. They still run without
DOM or Node APIs in the bare-runtime check.

### Observations and hidden model state

A picture can intentionally show only part of a model. Declare `observe: state => state.page`
for a view of the published result while requests continue in flight. Latest Search's
`page-only` detail uses the same tested reducer as its complete timelines: ten full states
have three published-page values. Starting A leaves the page blank but makes its response
possible; starting B before A lands leaves it blank again but suppresses A's older response.
The full states must remain distinct for replay and checking.

`check` and `describe` report visited full states, distinct observations, and completeness or
sampling separately. Counts describe the states actually visited. A singleton observation
is valid, including for a complete graph. The selector receives a detached model and must
return finite acyclic JSON without mutating the input; inconsistent repeated results reject.
This is a description-discrimination contract, not proof that an arbitrary caption correctly
explains the selected value. Keep the model's oracle tests and owned picture assertions.
Fresh redraw, motion, bounds, refusal, transition endpoint and invariant checks still run.
Synthetic inputs that throw supply no observation contrast; explicitly observed machines
are checked on their actual reachable full models.
