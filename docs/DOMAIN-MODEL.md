# Rayner's domain model

**State → operation → new state → observable difference.**

A picture projects the state. Animation lets you follow the change. Evidence tells you how far to trust the model. Try the [sorting tutorial](TUTORIAL.md), then change only the part that no longer expresses what you mean.

## Choose the smallest useful picture

| What matters | What to write | Working example |
| --- | --- | --- |
| A few values | Give `stage(this).steps(...)` a `state` such as `{ Requests: 4, Hits: 1 }`. Rayner draws and describes the rows. | [Sorting](../scenes/tutorial/sort) |
| Shape or position | Supply `draw` on just that step. | [Comparing policies](WORKED-EXAMPLES.md#compare-two-policies) |
| Following the same objects | Give parts stable keys. Create `const v = s.view(draw)` and show it once with `await s.enter(v)`. After each model change, `await v.sync()`. | [The sorting animation](../scenes/tutorial/sort-as-text/scene.ts) |
| Readers choose the next event | Initialize the scene, then give a `Machine` the rules and views. Readers can try moves where the machine last plays. | [Hanoi](WORKED-EXAMPLES.md#explore-a-puzzle) |

Keep an unchanged object still unless moving it helps explain the change. Follow a disk as it moves or hold a landmark steady as the camera turns. Show events together when their timing matters. For readers using reduced motion, preserve identities, order and outcomes in the resting picture and words.

A player follows one route. The model carries other possibilities. In [Latest Search](https://github.com/adewale/rayner/tree/main/scenes/explainers/latest-search), a blank screen can hide two pending searches. Either might finish next. The screen alone cannot identify the state.

## Iterate on one question

Choose the smallest check that can catch your mistake. In an installed project, use `npx rayner` in place of the checkout’s npm script prefix. In a checkout, `--silent` keeps npm’s banner out of the JSON.

| What changed? | Feedback to use |
| --- | --- |
| A rule or test input | `node --test sort/model.test.ts`. Try a plausible wrong rule and see the independent test fail. |
| One line, label or layout | Keep `npm run rayner -- preview sort --watch` running. Save and inspect the same step after the automatic reload. |
| A reader’s experiment | `npm run --silent rayner -- see sort --link '?order=numeric&step=result'`. Use `--json` for a program or `--out result.svg` for a picture. |
| Choreography | Play it in the preview. `npm run rayner -- film sort` gives frame strips to inspect identity and timing. |
| A shared rule or caption | `npm run --silent rayner -- check sort --json` covers the scene’s scenarios. Use `describe sort` for their states and words. |
| The page you will share | `npm run rayner -- review sort --out public/sort.html` checks the built page in Chromium. |

Reproduce the failure, change one thing and replay it. With an assistant, ask for a second case where the same fix might fail. An independent agent should return the revision, input, expected result and its source, actual result and shortest replay. Widen the checks before sharing.

### A difference you can investigate

Try [Latest Search](https://oshineye.dev/projects/rayner/latest-search).

| Reader | Invitation |
| --- | --- |
| Watch | Follow the two bars from keystroke to reply. |
| Predict | Which search will be on screen when both finish? Commit before stepping forward. |
| Inspect | Read each ticket. Which one does the handler consider current? |
| Change | Switch the reply order. Leave the typing order alone. |
| Compare | Follow the tracks with and without the guard. When do they first disagree? |
| Construct | Use the event buttons to make both rules finish on the same result. |
| Falsify | Can you disprove “If the final result is right, the page never showed a stale answer”? |
| Explain | Send someone the link just before the last reply. Explain why the earlier search can finish even when its answer is ignored. |

From the Rayner checkout, replay the same three events under both rules. Both requests start and the older reply arrives.

```sh
npm run --silent rayner -- see scenes/explainers/latest-search --link '?step=overwrite&sent=start+A,start+B,A+lands'
npm run --silent rayner -- see scenes/explainers/latest-search --link '?step=reader-guard&sent=start+A,start+B,A+lands'
```

The unguarded handler publishes A. The guarded page stays blank. Append `,B+lands` to both queries. Both finish on B, hiding the earlier disagreement. With `--json`, inspect `live.state.writes` for each history. The [test](https://github.com/adewale/rayner/blob/main/scenes/explainers/latest-search/model.test.ts) checks controlled JavaScript promises. It makes no claim about network timing.

## State, presentation and a picture

Keep what the system remembers in `scene.state` and what the reader is looking at in `scene.shown`. The view receives both and the stage’s drawing context. Create it once, show it and call `sync()` after a change.

By default `s.view(draw)` uses the drawing’s coordinates. The example keeps the centre fixed as the label grows with `s.view(draw, 'center')`. A standalone `view(this, draw)` already centres by default.

```ts
import { Scene, Text } from 'rayner';
import { stage } from 'rayner/explain';

type Model = { tokens: number };
type Shown = { chapter: 'supply' | 'request' };

export default class Bucket extends Scene {
  override state: Model = { tokens: 3 };
  override shown: Shown = { chapter: 'supply' };

  override async construct() {
    const s = stage(this);
    const readout = s.view((state, shown) =>
      new Text(`${shown.chapter}: ${state.tokens} tokens`, { font: 'mono' }), 'center');

    await this.step('supply', { title: 'Three tokens are available' });
    await s.enter(readout, { describe: () => `${this.state.tokens} tokens available` });

    await this.step('request', { title: 'One request spends one token' });
    this.state = { tokens: this.state.tokens - 1 };
    this.shown = { chapter: 'request' };
    await readout.sync({ match: 'text' });
  }
}
```

The token count belongs to the model. The chapter is presentation. The description follows the picture. [Views](VIEWS.md) covers identity, placement and motion.

## A local example does not replace the model

Sometimes a step teaches with a separate specimen. `s.steps` gives each such step
its own `state` and `draw`, without changing `scene.state`. For example, after the
request above, the model still has two tokens while this step shows an empty bucket:

```ts
await s.steps([{
  id: 'empty-example',
  title: 'An empty bucket cannot supply a token',
  line: 'Compare a bucket with no tokens left.',
  caption: 'This is a separate example. The request above left two tokens.',
  state: { tokens: 0 },
  draw: (state) => new Text(`${state.tokens} tokens`, { font: 'mono' }),
  describe: (state) => `A separate bucket with ${state.tokens} tokens`,
}]);
```

Place that fragment inside `construct`, where `s` is in scope. Its trace keeps
`before.tokens === 2`, `after.tokens === 2` and `state.tokens === 0`. The first two
are the persistent model; the third is the local `StepRecord.state`. A field called
`tokens` can legitimately occur in both. Combining them would lose information.
`meta.watch` names each selected source explicitly. Model selections show real
changes; local, shown and derived selections show current values without mixing
their owners. The description of a staged step uses its local specimen. [Typed state and shown](REFERENCE.md#typed-state-and-shown)

## What a run records

Each channel has one owner and one purpose:

| Channel | What it contains | Example |
| --- | --- | --- |
| `scene.state`, serialized by `stateJson()` | Authored persistent model only; traced as `before` and `after` | `{ tokens: 2 }` |
| `scene.shown`, serialized by `shownJson()` | Authored presentation only; traced as `shown` when present | `{ chapter: 'request' }` |
| `StepRecord.state` | A staged step's optional local input | `{ tokens: 0 }` |
| `derivedJson()`, traced as `derived` | Derived data registered with `addJson(part)` | The stage's `derived.picture` description |
| `record(kind, data)`, traced as `evidence` | Facts about what played | An event, a matching decision, or a diagram traversal |

Helpers cannot add fields to the serialized model or presentation. The engine
validates derived JSON without knowing what an explainer's picture means. A
`diagram.walk` records `diagram-walk` evidence with `from`, `to`, `edge` and an
optional `step`; it does not create `state.walks`. If a route or history is part of
the system being explained, declare it in `Model` and compute it with the model.
Evidence recorded before the first step belongs to the trace's top-level
`evidence`; evidence during a step belongs to that step alone.

A **trace** records a run's steps and these channels. A **build receipt** identifies
the inputs and output of a built page. A check or browser review supplies further
evidence about specific properties; it does not establish that every caption is
true or that a reader learned the intended lesson. The [engine map](ENGINE.md)
explains the invariants, and the [reference](REFERENCE.md#checks) states the checks'
scope and limits.

## Events and motion have different jobs

A `Machine` connects the model's `next(state, event)` to its views. `send` submits
one event; `sendSequence` submits an ordered list, whether freshly authored for a
guided explanation or taken from a reader's recorded events. For the
[tutorial's door](../scenes/tutorial/door/scene.ts), starting open:

```ts
await machine.send('close');
await machine.sendSequence(['lock', 'unlock', 'open']);
```

Both start from the current state. A sequence checks every event against
the preceding result before any motion plays. When replaying a recording,
initialize the scene to the recorded starting state. A supplied `from` checks
that assumption. Both methods return an `Action`. Await it or combine it with
other actions. `machine.offer()` gives the reader controls without sending an
event. [Machines](MACHINES.md)

## The CLI workflow and its evidence

`preview` prepares assets as you work. Use `snapshots` to prepare pinned diagrams and lettering for other commands. A build produces HTML and a receipt. A review also checks the scene and its served page.

### What can I publish?

Publish the reviewed file. Recheck after changes to source, assets or expectations. [Command reference](REFERENCE.md#command-line)

[Tutorial](TUTORIAL.md) · [Vocabulary](VOCABULARY.md) · [Engine map](ENGINE.md) · [Views](VIEWS.md) · [Machines](MACHINES.md)
