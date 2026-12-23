# How Rayner works

The [README](../README.md) says what Rayner is for and gets a first page running. This guide explains the pieces: what a reader can do with a page, what you write to make one, how the model, the story and the pictures fit together, and what a run records. To write one step by step, follow [the tutorial](TUTORIAL.md).

## Two ways to read a page

A step is a point in the argument. In the [token bucket](https://github.com/adewale/rayner/blob/main/scenes/explainers/token-bucket/scene.ts), six requests arrive at once. Watch five of them spend the available tokens. The sixth fails even though the clock hasn’t moved. Step back to count the tokens, or go forward half a second to see whether the bucket has earned another one. On a phone, **Next view** lets you inspect another part of the same picture. **Next** moves the story on.

Drag through the story in either direction or share the moment you stopped on. Readers can use the keyboard, reduce motion or read a description of the current picture.

Choose **Read as essay** beside the title, or append `?mode=essay` to a standalone page. Try this in [Hanoi](../scenes/tutorial/hanoi/scene.ts) with `npm run rayner -- preview scenes/tutorial/hanoi`. When the small tower is waiting on B, open **Try it here**. Select **Between stops**. Look at move 2 of the three-disk solution. The largest disk is already uncovered, but the smallest disk still occupies C. Both smaller disks have to wait on B to make the crossing possible.

The original board stays beside your experiment on a wide screen. Choose **Open player** under the new picture to continue from your move. **Compare** also lets you keep the story still while changing one setting or looking back at an earlier picture. The same narrative supplies both readings.

## What can you verify?

A sorting animation can put every number in the right place for the wrong reason. Try sorting 4, 7 and 9. Comparing their text gives the same result as comparing their values. Add 10 and the rules disagree. A useful test checks the disputed position against JavaScript’s own `sort()`. A useful explanation shows the reader why it moved.

The [three-way studies](https://github.com/adewale/rayner/tree/main/bench/three-ways) compare one mechanism from each lesson in Lantern, plain HTML and Rayner. A coding agent can write a good explainer on demand. [Why use Rayner anyway?](../FAQ.md#why-not-ask-a-coding-agent-for-an-explainer) answers when an agent's page is enough, and [Peers](https://github.com/adewale/rayner/blob/main/docs/PEERS.md) compares Rayner with other tools.

## Start with the story

In the [Pythagoras proof](../scenes/tutorial/pythagoras/scene.ts), four triangles enclose a square. Slide the same triangles inside an identical frame and two smaller squares appear. The frame and the pieces keep their areas, so the gaps must cover the same amount of space. That is the argument the reader should be able to follow even with the motion turned off.

Write the argument in ordinary prose. Sketch the smallest picture that carries each inference. Then decide where readers should watch something move, compare two views or stop and look again. Offer a second setting when changing one condition makes a relationship clearer. [Review the story](EXPLAINER-RUBRIC.md) once without those extras. For a blank project, use `npm run rayner -- init --blank my-story`.

Change the short leg from 3 to 2. The squared areas now add up to 20. The same rearrangement still explains why.

## Three parts of an explanation

- **Model.** Write ordinary functions and test them independently. The [Hanoi rules](../scenes/tutorial/hanoi/model.ts) tell you whether a disk may move on any number of pegs. The [three-peg strategy](../scenes/tutorial/hanoi/strategy.ts) chooses which move to try.
- **Narrative.** Use `explain` from `rayner/explain` to tell the story in code. In [reservoir sampling](https://github.com/adewale/rayner/blob/main/scenes/explainers/reservoir-sampling/scene.ts) a coin works for two callers. The third call exposes the flaw.
- **Representations.** Let each picture read the same state. [One request and three probability strips](https://github.com/adewale/rayner/blob/main/scenes/explainers/reservoir-sampling/picture.ts) show what happened and how often it could happen. Rayner handles playback, seeking and synchronisation.

[Which names go where](REFERENCE.md#three-parts-of-an-explanation) · [Why the Hanoi pictures work](https://github.com/adewale/rayner/blob/main/docs/evidence/hanoi.md) · [Two earlier reservoir designs](https://github.com/adewale/rayner/blob/main/bench/reservoir/README.md)

A representation can be as small as `({ used }) => ({ Free: 3 - used })`. Test the function with a full room. Rayner turns the result into a labelled reading and updates it as the narrative fills the seats. When position carries meaning, return [named parts](REFERENCE.md#observations-as-pictures) instead. In the door lesson, withdrawing the bolt leaves the panel in place.

To compare two cases, return the same measurements under two names. In the sampling lesson, `draw: s => ({ Coin: chances(anotherCoin), Tickets: chances(s) })` puts the two sets of odds side by side. Both rules can save the same message. [The picture test](https://github.com/adewale/rayner/blob/main/scenes/explainers/reservoir-sampling/scene.test.ts) counts all the ways each caller could win, including the ones the current run missed.

Each part answers a question the author has to settle. In the Pythagoras proof:

| Author decision | In the proof |
| --- | --- |
| **Model** · What is known, and what can change? | Four identical triangles can slide inside a fixed frame. Their legs determine their shapes. |
| **Narrative** · What should the reader notice first, then reconsider? | Establish why the middle gap is square. Change its shape. Recover its area from two simpler squares. |
| **Representations** · What does each view reveal or leave out? | Keep the first arrangement on the left. Move the pieces on the right so the reader can still compare the gaps. |

Start with the relationship a reader could use in a new case. A single picture may be enough. A model can also draw on recorded observations. The [Postgres lesson](https://github.com/adewale/rayner/blob/main/scenes/explainers/pg-page/script.md) compares row counts measured on a real server. A four-byte integer and an eight-byte integer can cost the same space once the database adds padding. Add a text field and the difference can matter again.

## One proof, three parts

**Why does a² + b² = c²?** A right triangle has legs of length 3 and 4. Adding the areas gives 9 + 16 = 25. Adding the lengths first gives 7² = 49. Both numbers measure a square in the proof. Which one is built on the hypotenuse?

[Try the proof](../scenes/tutorial/pythagoras/scene.ts) with `npm run rayner -- preview scenes/tutorial/pythagoras`. Scrub the slides on the right. The original arrangement stays on the left so you can compare the gaps. Equal frames minus the same four triangles leave equal areas. The two new squares have areas a² and b². Try changing a.

The **model** gives the [positions of the triangles](../scenes/tutorial/pythagoras/model.ts). The **narrative** lets readers see the two gaps before naming their areas. The **representations** show [the original and rearranged squares](../scenes/tutorial/pythagoras/picture.ts) side by side. Sliding the pieces changes the shape of the gap while preserving its area.

The author directs attention. At the corner of the gap, the story pairs the original square with one enlarged triangle using `draw: [original, angles]`. Then `draw: [original, rearranged]` replaces the enlargement with a copy of the square. The next step says only `change: { slide: 1 }, runTime: 2` alongside its words. Rayner keeps the reference on screen and samples both drawings together, even when the reader scrubs backwards. The new areas get labels only when the story reaches `shown: { focus: 'areas' }`.

To [change one assumption](VIEWS.md#change-one-assumption), the analemma uses `change: { eccentricity: 0 }`. Earth’s orbit becomes circular. Its axis keeps the same tilt. Which part of the figure eight survives?

For a [sunset](VIEWS.md#one-clock-several-pictures), pick the street, map and graph once. The next step can advance the clock with `stateAt` or let readers control it with `events` and `next`. Give a change its own link when a reader will want to pause, compare or revisit it.

A drawing can travel between explanations. In [Hanoi](../scenes/tutorial/hanoi/picture.ts), `tower` draws the pegs, describes their contents and knows how to lift a disk over a peg. The [narrative](../scenes/tutorial/hanoi/scene.ts) just selects `draw: tower` and sends legal moves. Remove the lift and the same argument still plays. [Composing representations](VIEWS.md#composing-representations) shows how to replace the path or add another viewpoint.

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

Inside `explain`, write a synchronous `narrative(say, options)`. Call `say('name', { title, caption, … })` once for each moment a reader can revisit. Each name must be unique and nonempty. Keep it stable when the words change so an existing link still finds the same moment.

| What matters | What to write | Working example |
| --- | --- | --- |
| A few values | Give the moment an `example` such as `{ Requests: 4, Hits: 1 }`. Rayner draws and describes the rows. | [A leap year](../scenes/tutorial/leap-year/scene.ts) |
| One special picture | Pair `example` with a drawing of that particular case. | [Git branches](https://github.com/adewale/rayner/blob/main/scenes/explainers/git-branches/scene.ts) |
| One picture across several states | Give `explain` a starting `model` and a `draw` function. Each call to `say` can supply a complete `state` or `change` existing fields. | [A bucket](#state-presentation-and-a-picture) |
| Several pictures share facts | Select `draw: [original, rearranged]` together. Changes to the model reach both. | [Pythagoras](../scenes/tutorial/pythagoras/scene.ts) |
| A continuous process | Describe the path with `stateAt(t)` or give a numeric `change` a duration in seconds. | [Manhattanhenge](https://github.com/adewale/rayner/blob/main/scenes/explainers/henge/scene.ts) |
| An operation changes the system | Give `explain` the model’s `events` and `next`. Use `send` for the moves the reader will see. | [Hanoi](WORKED-EXAMPLES.md#explore-a-puzzle) |

**Rayner collects the whole narrative before playback.** Inside the function, `this.state` and `this.shown` describe the starting inputs. Calling `say` leaves those inputs alone. Use the model to calculate results you need for a caption. In a story with events, [ask for named outcomes](#events-and-motion-have-different-jobs) when a question depends on a later move. Drawings receive the values for the moment being shown.

A player follows one route. The model carries other possibilities. In [Latest Search](https://github.com/adewale/rayner/tree/main/scenes/explainers/latest-search), a blank screen can hide two pending searches. Either might finish next. The screen alone cannot identify the state.

### Start with what you have

**State → operation → new state → observable difference.** For a first picture, give each step a stable link name, a title, a caption and the values the reader needs. [The tutorial](TUTORIAL.md) builds one that way. Rayner draws and describes the rows and updates the card between steps.

Does the answer depend on a later move? [Door](../scenes/tutorial/door/scene.ts) asks whether turning the key opens the door. It names the unlock step `rule` and reads `rule.door` in the question’s [`words` function](MACHINES.md#comparing-two-moments). Rayner uses that same result to move the door when the reader reaches the step.

Use `example` for a self-contained illustration. When one moment affects the next, give `explain` a starting `model` and a `draw` function. Each step can replace the `state` or `change` just the fields it names. Give a numeric change a `runTime` to see the motion. Use `stateAt(t)` for a path that follows a different rule. For a puzzle, supply the rules and `send` the moves. [Rayner keeps the pictures and the reader’s position together](VIEWS.md).

| Starting point | What to show | Example |
| --- | --- | --- |
| A function and example inputs | Predict the result. Change one argument and compare. | [The tutorial’s leap-year rule](TUTORIAL.md) |
| [A recorded execution trace](WORKED-EXAMPLES.md#recorded-trace) | Replay three requests. Which one changes at twice the refill rate? | [A burst of requests](https://github.com/adewale/rayner/blob/main/scenes/explainers/token-bucket/fixtures/token-bucket-xtime.json) and [the rate limiter](https://github.com/adewale/rayner/tree/main/scenes/explainers/token-bucket) |
| [A route through a cache](WORKED-EXAMPLES.md#cache-route) | Follow a request, then change one hop. | [Git branches](https://github.com/adewale/rayner/blob/main/scenes/explainers/git-branches/scene.ts) |
| [A before-and-after code diff](WORKED-EXAMPLES.md#code-diff) | Change a limit. Which input gets a different answer? | [A unified diff](https://github.com/adewale/rayner/tree/main/scenes/explainers/unified-diff) |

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

## What can a reader do?

In [Latest Search](https://oshineye.dev/projects/rayner/latest-search), can a page show a stale answer and still finish on the right one? Predict the result, inspect the tickets and change the order of replies. [Construct a counterexample](#a-difference-you-can-investigate) and send someone the moment the two rules first disagree.

**How do you move a tower when you can only move one disk at a time?** In [Hanoi](WORKED-EXAMPLES.md#explore-a-puzzle), start with the biggest disk. It needs an empty landing spot on C. To uncover it on A, where must the other disks go? Follow the smaller tower on its two trips, then compare three disks with four.

The [scene](../scenes/tutorial/hanoi/scene.ts) gives Rayner one [drawing](../scenes/tutorial/hanoi/picture.ts) and the moves to play. The same [rules](../scenes/tutorial/hanoi/model.ts) govern every move. Drag the slider through the seven moves of the three-disk puzzle. Previous and Next take you between the four main stops. [See how Rayner chooses what a reader can stop on](VIEWS.md#what-should-a-reader-be-able-to-stop-on).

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

## Iterate on one question

Choose the smallest check that can catch your mistake. In an installed project, use `npx rayner` in place of the checkout’s npm script prefix. In a checkout, `--silent` keeps npm’s banner out of the JSON.

| What changed? | Feedback to use |
| --- | --- |
| A rule or test input | `node --test leap-year/model.test.ts`. Try a plausible wrong rule and see the independent test fail. |
| One line, label or layout | Keep `npm run rayner -- preview leap-year --watch` running. Save and inspect the same step after the automatic reload. |
| A reader’s experiment | `npm run --silent rayner -- see leap-year --link '?year=2000&step=answer'`. Use `--json` for a program or `--out answer.svg` for a picture. |
| Choreography | Play it in the preview. `npm run rayner -- film leap-year` gives frame strips to inspect identity and timing. |
| A shared rule or caption | `npm run --silent rayner -- check leap-year --json` covers the scene’s scenarios. Use `describe leap-year` for their states and words. |
| The page you will share | `npm run rayner -- review leap-year --out public/leap-year.html` checks the built page in Chromium. |

Reproduce the failure, change one thing and replay it. With an assistant, ask for a second case where the same fix might fail. An independent agent should return the revision, input, expected result and its source, actual result and shortest replay. Widen the checks before sharing.

### How are you working?

| Author | First edit | Check it |
| --- | --- | --- |
| On your own | Add 2100 to [the starter’s years](TUTORIAL.md). | Does its story end on 28 days? [Add a picture and motion](WRITING.md) when the movement matters. |
| With an AI assistant | Send the step link and your prediction. Ask for the smallest input that disproves it. | Replay that case together. Change one input and predict again. |
| An agent working independently | Follow the [authoring Skill](../skills/rayner-explainers/SKILL.md). Test the rule against independent evidence. | Check every scenario, review the served page and report any gaps. |

To replay a link, run `see` on the same local revision. Append `--json` for an agent. The `--silent` flag keeps npm’s banner out of the JSON.

```sh
npm run --silent rayner -- see leap-year --link '?year=2000&step=answer'
```

## The CLI workflow and its evidence

`preview` prepares assets as you work. Use `snapshots` to prepare pinned diagrams and lettering for other commands. A build produces HTML and a receipt. A review also checks the scene and its served page.

### What can I publish?

Publish the reviewed file. Recheck after changes to source, assets or expectations. [Command reference](REFERENCE.md#command-line)

[Tutorial](TUTORIAL.md) · [Views](VIEWS.md) · [Machines](MACHINES.md) · [Vocabulary](https://github.com/adewale/rayner/blob/main/docs/VOCABULARY.md) · [Engine map](https://github.com/adewale/rayner/blob/main/docs/ENGINE.md)
