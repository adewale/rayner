# Rayner's domain model

**What can change? What stays true? How could a reader see why?**

In [Pythagoras’s theorem](../recipes/how-rayner-works/scene.ts), a right triangle has legs a and b and hypotenuse c. The theorem relates three areas. Time enters the story only because sliding pieces helps us compare those areas.

## How will the reader work it out?

| Author decision | In the proof |
| --- | --- |
| **Model** · What is known, and what can change? | Four identical triangles can slide inside a fixed frame. Their legs determine their shapes. |
| **Narrative** · What should the reader notice first, then reconsider? | Establish why the middle gap is square. Change its shape. Recover its area from two simpler squares. |
| **Representations** · What does each view reveal or leave out? | Keep the first arrangement on the left. Move the pieces on the right so the reader can still compare the gaps. |

Start with the relationship a reader could use in a new case. A single picture may be enough. A model can also be a recording or a table of observations. In [GNOME Files](https://github.com/adewale/rayner/blob/main/scenes/explainers/gnome-files/scene.ts), six people’s attempts let readers compare tasks. Deciding whether a new button would help needs a new experiment.

## Direct a performance

Write the argument before choosing the timing. A new inference can use the same evidence. In the [two experimental studies](../bench/argument/README.md), the proof holds four triangles in place while the reader checks a corner. The sunset holds the last image while the reader reconsiders the assumed skyline.

A reader should be able to stop partway through the descent. The street, the angular plot and the measurement must all refer to one instant. A different camera should change none of the astronomy. This gives us a way to test the division of labour. Replace one view, change the pace, then change the date. Each edit belongs in one place. If a date changes which explanation is true, the author must of course revise the argument too.

## Keep the vocabulary small

Try changing one thing at a time. Keep the model and take a different route through it. Keep the narrative and exchange a street view for a map. Keep the drawing and feed it a different input. Each swap should leave the other decisions alone wherever their meaning still holds.

A useful test for a proposed primitive is to write two very different stories with it. In geometry, keep the frame fixed and rearrange the pieces. In sorting, keep the input fixed and change the comparison. Both need a way to hold one condition steady while another varies. Neither needs an author command for a special kind of comparison page.

Before adding a name or option, identify the decision authors are repeating, try deriving it from the model, narrative or representations, then apply the result back to both stories. Keep a new choice only when the author has information Rayner cannot infer. Check the cost by counting what an author must learn and how many places they must edit to change one fact.

## What would you need to remember?

The two leg lengths determine the triangle. Knowing them alone cannot tell us where the pieces are in the proof. The [geometry](../recipes/how-rayner-works/model.ts) uses the progress of the slides to place them.

| What changes | What follows | What stays put |
| --- | --- | --- |
| Replace the angle study with a second arrangement | The two frames match | The reference square |
| Move the top right piece | A rectangle forms at bottom left | The frame and three other triangles |
| Bring the other pair together | Two square gaps appear | The first rectangle |
| Name the two areas | The reader sees a² and b² | Every triangle |

Derive the corners from the legs and slide progress. Keep the decision to label the gaps in `shown`. A reader can hide those labels without changing the geometry. The value of c is a conclusion, so assuming it to draw the first square would undermine the proof.

For a system with rules, try **state → operation → new state → observable difference**. For instance, swap one book for another of the same price. A basket total can stay the same while its contents change. Keep enough information to reconstruct both pictures.

## Choose the smallest useful picture

| What matters | What to write | Working example |
| --- | --- | --- |
| A few values | Give each step in `explain({ narrative: [...] })` an `example` such as `{ Requests: 4, Hits: 1 }`. Rayner draws and describes the rows. | [Sorting](../scenes/tutorial/sort) |
| One special picture | Give that step its own `draw(state, context)`. | [An empty bucket](#a-local-example-does-not-replace-the-model) |
| One picture across several states | Give `steps` one `draw`. Each step supplies just the state or emphasis that changes. | [Comparing policies](WORKED-EXAMPLES.md#compare-two-policies) |
| Several pictures share facts | Pass `draw: [original, rearranged]` once to `explain`. A change of leg length updates both. | [Pythagoras](../recipes/how-rayner-works/scene.ts) |
| Readers choose the next move | Give the drawing the same `events` and `next` used by the model. Put the moves to play in a step’s `send` list. | [Hanoi](WORKED-EXAMPLES.md#explore-a-puzzle) |

Each function receives the same state, drawing context and presentation. Rayner handles entry, updates, reader moves and replay. When a name like `clear dog` needs a clearer button, supply `labels` as in the [Bloom filter](https://github.com/adewale/rayner/blob/main/scenes/explainers/bloom-filter/scene.ts). For a custom `transition` in `steps`, give one drawing, as in Hanoi. A [Machine](MACHINES.md) can choreograph several drawings individually.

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
| Predict | Both pages finish on “cat”. Which reply could make their histories differ? |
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

A bucket starts with three tokens. One request spends one. What should a reader see when the next request arrives? The count belongs to the model. Which request you are discussing belongs to the presentation.

```ts
import { Text } from 'rayner';
import { explain } from 'rayner/explain';

export default explain({
  model: () => ({ tokens: 3 }),
  shown: { label: 'Available' },
  draw: (state, context, shown) => new Text(`${shown.label}: ${state.tokens}`, { color: context.look.ink }),
  narrative: [
    { id: 'supply', title: 'Three tokens', caption: 'Each request costs one token.' },
    { id: 'request', title: 'Spend one', caption: 'How many more requests can pass?',
      change: { tokens: 2 } },
    { id: 'left', title: 'Two more', caption: 'A third request would have to wait for a refill.',
      shown: { label: 'Requests left' } },
  ],
});
```

The last step changes the label and keeps the two tokens. Omit `shown` when the state alone tells you what to draw. Rayner keeps the picture in place and updates it as the steps run. Give moving parts stable keys to keep their identity. [Views](VIEWS.md) covers coordinating several pictures or changing their placement.

## A local example does not replace the model

Sometimes a step teaches with a separate specimen. Rayner gives each such step
its own `example` and optional `draw`, leaving the model alone. For example, after the
request above, the model still has two tokens while this step shows an empty bucket:

```ts
const empty = { tokens: 0 };
yield {
  id: 'empty-example',
  title: 'An empty bucket cannot supply a token',
  line: 'Compare a bucket with no tokens left.',
  caption: 'This is a separate example. The request above left two tokens.',
  example: empty,
  draw: (state: typeof empty) => new Text(`${state.tokens} tokens`, { font: 'mono' }),
  describe: (state: typeof empty) => `A separate bucket with ${state.tokens} tokens`,
};
```

Use this fragment inside `async *narrative()` after the request. A drawing that already accepts the right input needs no new type. For an inline drawing, `typeof empty` lets TypeScript check the local fields. Its trace keeps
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

In [Hanoi](../scenes/tutorial/hanoi/scene.ts) the step that moves the biggest disk says `send: [largest]`. The model decides which disk moves and where it lands. The [drawing](../scenes/tutorial/hanoi/picture.ts) gives it a path over the pegs. Removing the custom path would change how the disk travels and leave the solution intact.

In [Door](../scenes/tutorial/door/scene.ts) the question comes before the move. `words` can already read the state at `rule` to find out whether unlocking moved the panel. The drawing still shows a locked door until the reader reaches that step. [Comparing two moments](MACHINES.md#comparing-two-moments)

For custom sequences of actions, a `Machine` connects the model's `next(state, event)` to its views. `send` submits one event and `sendSequence` submits an ordered list. For a door starting open, try these moves.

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
