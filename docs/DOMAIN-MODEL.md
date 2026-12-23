# Rayner's domain model

**What can change? What stays true? How could a reader see why?**

In [Pythagoras’s theorem](../scenes/tutorial/pythagoras/scene.ts), a right triangle has legs a and b and hypotenuse c. The theorem relates three areas. Time enters the story only because sliding pieces helps us compare those areas.

## How will the reader work it out?

| Author decision | In the proof |
| --- | --- |
| **Model** · What is known, and what can change? | Four identical triangles can slide inside a fixed frame. Their legs determine their shapes. |
| **Narrative** · What should the reader notice first, then reconsider? | Establish why the middle gap is square. Change its shape. Recover its area from two simpler squares. |
| **Representations** · What does each view reveal or leave out? | Keep the first arrangement on the left. Move the pieces on the right so the reader can still compare the gaps. |

Start with the relationship a reader could use in a new case. A single picture may be enough. A model can also draw on recorded observations. The [Postgres lesson](https://github.com/adewale/rayner/blob/main/scenes/explainers/pg-page/script.md) compares row counts measured on a real server. A four-byte integer and an eight-byte integer can cost the same space once the database adds padding. Add a text field and the difference can matter again.

## Direct a performance

Write the argument before choosing the timing. A new inference can use the same evidence. In the [two experimental studies](https://github.com/adewale/rayner/blob/main/bench/argument/README.md), the proof holds four triangles in place while the reader checks a corner. The sunset holds the last image while the reader reconsiders the assumed skyline.

A reader should be able to stop partway through the descent. The street, the angular plot and the measurement must all refer to one instant. A different camera should change none of the astronomy. This gives us a way to test the division of labour. Replace one view, change the pace, then change the date. Each edit belongs in one place. If a date changes which explanation is true, the author must of course revise the argument too.

## Keep the vocabulary small

Try changing one thing at a time. Keep the model and take a different route through it. Keep the narrative and exchange a street view for a map. Keep the drawing and feed it a different input. Each swap should leave the other decisions alone wherever their meaning still holds.

A useful test for a proposed primitive is to write two very different stories with it. In geometry, keep the frame fixed and rearrange the pieces. In sorting, keep the input fixed and change the comparison. Both need a way to hold one condition steady while another varies. Neither needs an author command for a special kind of comparison page.

Before adding a name or option, identify the decision authors are repeating, try deriving it from the model, narrative or representations, then apply the result back to both stories. Keep a new choice only when the author has information Rayner cannot infer. Check the cost by counting what an author must learn and how many places they must edit to change one fact.

## What would you need to remember?

The two leg lengths determine the triangle. Knowing them alone cannot tell us where the pieces are in the proof. The [geometry](../scenes/tutorial/pythagoras/model.ts) uses the progress of the slides to place them.

| What changes | What follows | What stays put |
| --- | --- | --- |
| Replace the angle study with a second arrangement | The two frames match | The reference square |
| Move the top right piece | A rectangle forms at bottom left | The frame and three other triangles |
| Bring the other pair together | Two square gaps appear | The first rectangle |
| Name the two areas | The reader sees a² and b² | Every triangle |

Derive the corners from the legs and slide progress. Keep the decision to label the gaps in `shown`. A reader can hide those labels without changing the geometry. The value of c is a conclusion, so assuming it to draw the first square would undermine the proof.

For a system with rules, try **state → operation → new state → observable difference**. For instance, swap one book for another of the same price. A basket total can stay the same while its contents change. Keep enough information to reconstruct both pictures.

## Choose the smallest useful picture

Inside `explain`, write a synchronous `narrative(say, settings)`. Call `say('name', { title, caption, … })` once for each moment a reader can revisit. Each name must be unique and nonempty. Keep it stable when the words change so an existing link still finds the same moment.

| What matters | What to write | Working example |
| --- | --- | --- |
| A few values | Give the moment an `example` such as `{ Requests: 4, Hits: 1 }`. Rayner draws and describes the rows. | [Sorting](../scenes/tutorial/sort/scene.ts) |
| One special picture | Pair `example` with a drawing of that particular case. | [Git branches](https://github.com/adewale/rayner/blob/main/scenes/explainers/git-branches/scene.ts) |
| One picture across several states | Give `explain` a starting `model` and a `draw` function. Each call to `say` can supply a complete `state` or `change` existing fields. | [A bucket](#state-presentation-and-a-picture) |
| Several pictures share facts | Select `draw: [original, rearranged]` together. Changes to the model reach both. | [Pythagoras](../scenes/tutorial/pythagoras/scene.ts) |
| A continuous process | Describe the path with `stateAt(t)` or give a numeric `change` a duration in seconds. | [Manhattanhenge](https://github.com/adewale/rayner/blob/main/scenes/explainers/henge/scene.ts) |
| An operation changes the system | Give `explain` the model’s `events` and `next`. Use `send` for the moves the reader will see. | [Hanoi](WORKED-EXAMPLES.md#explore-a-puzzle) |

**Rayner collects the whole narrative before playback.** Inside the function, `this.state` and `this.shown` describe the starting inputs. Calling `say` leaves those inputs alone. Use the model to calculate results you need for a caption. In a story with events, [ask for named outcomes](#events-and-motion-have-different-jobs) when a question depends on a later move. Drawings receive the values for the moment being shown.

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
| Construct | Choose a reply order that makes both rules finish on the same result. |
| Falsify | Can you disprove “If the final result is right, the page never showed a stale answer”? |
| Explain | Send someone the link just before the last reply. Explain why the earlier search can finish even when its answer is ignored. |

For a developer probe outside the player, from the Rayner checkout, replay the same three events under both rules. Both requests start and the older reply arrives.

```sh
npm run --silent rayner -- see scenes/explainers/latest-search --link '?step=overwrite&sent=start+A,start+B,A+lands'
npm run --silent rayner -- see scenes/explainers/latest-search --link '?step=reader-guard&sent=start+A,start+B,A+lands'
```

The unguarded handler publishes A. The guarded page stays blank. Append `,B+lands` to both queries. Both finish on B, hiding the earlier disagreement. With `--json`, inspect `live.state.writes` for each history. The [test](https://github.com/adewale/rayner/blob/main/scenes/explainers/latest-search/model.test.ts) checks controlled JavaScript promises. It makes no claim about network timing.

## State, presentation and a picture

A bucket starts with three tokens. One request spends one. How many more requests can pass before a refill? The count belongs to the model. The label tells the reader how to interpret that count.

```ts
import { Text } from 'rayner';
import { explain } from 'rayner/explain';

export default explain({
  model: () => ({ tokens: 3 }),
  shown: { label: 'Available' },
  narrative(say) {
    say('supply', {
      title: 'Three tokens', caption: 'Each request costs one token.',
      draw: (state, context, shown) =>
        new Text(`${shown.label}: ${state.tokens}`, { color: context.look.ink }),
    });
    say('request', {
      title: 'Spend one', caption: 'How many more requests can pass?',
      change: { tokens: this.state.tokens - 1 },
    });
    say('left', {
      title: 'Two more', caption: 'A third request would have to wait for a refill.',
      shown: { label: 'Requests left' },
    });
  },
});
```

The last call changes the label while the two tokens stay put. The drawing reads the current balance from its first argument. In this example `this.state.tokens` inside the narrative stays at three, even after the call that describes the request.

When every step shares a drawing, you can put `draw` beside `model` on `explain`. To mix model changes with separate examples, choose drawings inside `say` as above. [Views](VIEWS.md) shows how to coordinate several pictures.

## A local example does not replace the model

Add this call after `say('left', …)` inside the bucket narrative. What if a different bucket starts empty?

```ts
const empty = { tokens: 0 };
say('empty-example', {
  title: 'An empty bucket cannot supply a token',
  caption: 'Compare a separate bucket with the two tokens left in the first one.',
  example: empty,
  draw: (state: typeof empty) => new Text(`${state.tokens} tokens`, { font: 'mono' }),
  describe: (state: typeof empty) => `A separate bucket with ${state.tokens} tokens`,
});
```

For this step, `before.tokens` and `after.tokens` both equal 2. The local `state.tokens` equals 0. The two buckets can use the same field name because the trace keeps their inputs separate. To draw the first bucket again, select its drawing on the next model step.

In [Git branches](https://github.com/adewale/rayner/blob/main/scenes/explainers/git-branches/scene.ts), the narrative computes two possible merges and shows each as its own example. One makes a commit. The other moves a branch name. A third picture compares the files and asks whether they reveal which merge happened.

## What a run records

A trace records what each step started with, what changed and what the reader could see.

| Trace field | What it contains | Example |
| --- | --- | --- |
| `before`, `after` | Persistent model at the two boundaries | The request takes the balance from 3 to 2 |
| `shown` | Presentation at the end, when present | `{ label: 'Requests left' }` |
| `state` | A step’s optional local example | `{ tokens: 0 }` |
| `derived` | Computed observations | A description in `derived.picture` |
| `evidence` | Facts about what played | An event or a matching decision |

Use `meta.watch` to name the source of a value the reader should track. Model selections show changes. Local, shown and derived selections show current values. [Typed state and shown](REFERENCE.md#typed-state-and-shown) describes the inputs.

If a route or history affects a later decision, keep it in the model. A record of a diagram traversal belongs to playback evidence. Evidence from before the first step appears at the top of the trace. Evidence during a step belongs to that step alone.

A build receipt identifies the inputs and output of a built page. A check or browser review supplies evidence about [specific properties](REFERENCE.md#checks). A misleading caption can pass those checks. Ask a reader to explain the result in a new case.

## Events and motion have different jobs

In [Hanoi](../scenes/tutorial/hanoi/scene.ts), the model decides which disk moves and where it lands. The [drawing](../scenes/tutorial/hanoi/picture.ts) gives it a path over the pegs. Changing that path leaves the solution intact. The narrative can cover several moves in one call.

```ts
say('clear', {
  title: 'Park the smaller tower on B',
  caption: 'Leave the biggest disk on A and its destination C empty.',
  send: clear,
});
```

Here `clear` is the first sequence returned by the planner. Each move starts where the previous one ended. A reader can inspect the individual moves by dragging the slider. A custom `transition` can draw one move using its event and its before and after states.

In [Door](../scenes/tutorial/door/scene.ts), the author asks whether turning the key will open the door. The question’s `words` function can read the outcome named `rule` to set the correct prediction. The picture still shows the locked door until the reader reaches `say('rule', { send: ['unlock'], … })`. See [Comparing two moments](MACHINES.md#comparing-two-moments).

## The CLI workflow and its evidence

`preview` prepares assets as you work. Use `snapshots` to prepare pinned diagrams and lettering for other commands. A build produces HTML and a receipt. A review also checks the scene and its served page.

### What can I publish?

Publish the reviewed file. Recheck after changes to source, assets or expectations. [Command reference](REFERENCE.md#command-line)

[Tutorial](TUTORIAL.md) · [Vocabulary](VOCABULARY.md) · [Engine map](ENGINE.md) · [Views](VIEWS.md) · [Machines](MACHINES.md)
