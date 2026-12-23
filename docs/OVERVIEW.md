# How Rayner works

The [README](../README.md) says what Rayner is for and gets a first page running. This guide explains the pieces: what a reader can do with a page, what you write to make one, and how the model, the story and the pictures fit together. To write one step by step, follow [the tutorial](TUTORIAL.md).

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

## One proof, three parts

**Why does a² + b² = c²?** A right triangle has legs of length 3 and 4. Adding the areas gives 9 + 16 = 25. Adding the lengths first gives 7² = 49. Both numbers measure a square in the proof. Which one is built on the hypotenuse?

[Try the proof](../scenes/tutorial/pythagoras/scene.ts) with `npm run rayner -- preview scenes/tutorial/pythagoras`. Scrub the slides on the right. The original arrangement stays on the left so you can compare the gaps. Equal frames minus the same four triangles leave equal areas. The two new squares have areas a² and b². Try changing a.

The **model** gives the [positions of the triangles](../scenes/tutorial/pythagoras/model.ts). The **narrative** lets readers see the two gaps before naming their areas. The **representations** show [the original and rearranged squares](../scenes/tutorial/pythagoras/picture.ts) side by side. Sliding the pieces changes the shape of the gap while preserving its area.

The author directs attention. At the corner of the gap, the story pairs the original square with one enlarged triangle using `draw: [original, angles]`. Then `draw: [original, rearranged]` replaces the enlargement with a copy of the square. The next step says only `change: { slide: 1 }, runTime: 2` alongside its words. Rayner keeps the reference on screen and samples both drawings together, even when the reader scrubs backwards. The new areas get labels only when the story reaches `shown: { focus: 'areas' }`.

To [change one assumption](VIEWS.md#change-one-assumption), the analemma uses `change: { eccentricity: 0 }`. Earth’s orbit becomes circular. Its axis keeps the same tilt. Which part of the figure eight survives?

For a [sunset](VIEWS.md#one-clock-several-pictures), pick the street, map and graph once. The next step can advance the clock with `stateAt` or let readers control it with `events` and `next`. Give a change its own link when a reader will want to pause, compare or revisit it.

A drawing can travel between explanations. In [Hanoi](../scenes/tutorial/hanoi/picture.ts), `tower` draws the pegs, describes their contents and knows how to lift a disk over a peg. The [narrative](../scenes/tutorial/hanoi/scene.ts) just selects `draw: tower` and sends legal moves. Remove the lift and the same argument still plays. [Composing representations](VIEWS.md#composing-representations) shows how to replace the path or add another viewpoint.

## Start with what you have

**State → operation → new state → observable difference.** For a first picture, give each step a stable link name, a title, a caption and the values the reader needs. To try a shorter version of the [sorting starter](../scenes/tutorial/sort/scene.ts), keep everything through the line that sets `numeric` in `narrative(say, options)` and replace the rest of that method with this code.

```ts
const { result } = ordered(input, numeric);
const Input = input.join(', ');
say('predict', { title: 'Sort these numbers', caption: 'Where will the largest number first appear?',
  example: { Input } });
say('result', { title: 'Read the new order',
  caption: 'By default, sort() compares strings. Switch the comparison rule. Where does the largest number first appear?',
  example: { Input, Result: result.join(', ') } });
```

Rayner draws and describes the rows and updates the card between steps. The full starter adds the comparison keys. Keep both IDs so existing step links still work.

Does the answer depend on a later move? [Door](../scenes/tutorial/door/scene.ts) asks whether turning the key opens the door. It names the unlock step `rule` and reads `rule.door` in the question’s [`words` function](MACHINES.md#comparing-two-moments). Rayner uses that same result to move the door when the reader reaches the step.

Use `example` for a self-contained illustration. When one moment affects the next, give `explain` a starting `model` and a `draw` function. Each step can replace the `state` or `change` just the fields it names. Give a numeric change a `runTime` to see the motion. Use `stateAt(t)` for a path that follows a different rule. For a puzzle, supply the rules and `send` the moves. [Rayner keeps the pictures and the reader’s position together](VIEWS.md).

| Starting point | What to show | Example |
| --- | --- | --- |
| A function and example inputs | Predict the result. Change one argument and compare. | [JavaScript sorting](../scenes/tutorial/sort) |
| [A recorded execution trace](WORKED-EXAMPLES.md#recorded-trace) | Replay three requests. Which one changes at twice the refill rate? | [A burst of requests](https://github.com/adewale/rayner/blob/main/scenes/explainers/token-bucket/fixtures/token-bucket-xtime.json) and [the rate limiter](https://github.com/adewale/rayner/tree/main/scenes/explainers/token-bucket) |
| [A route through a cache](WORKED-EXAMPLES.md#cache-route) | Follow a request, then change one hop. | [Git branches](https://github.com/adewale/rayner/blob/main/scenes/explainers/git-branches/scene.ts) |
| [A before-and-after code diff](WORKED-EXAMPLES.md#code-diff) | Change a limit. Which input gets a different answer? | [A unified diff](https://github.com/adewale/rayner/tree/main/scenes/explainers/unified-diff) |

## What can a reader do?

In [Latest Search](https://oshineye.dev/projects/rayner/latest-search), can a page show a stale answer and still finish on the right one? Predict the result, inspect the tickets and change the order of replies. [Construct a counterexample](DOMAIN-MODEL.md#a-difference-you-can-investigate) and send someone the moment the two rules first disagree.

**How do you move a tower when you can only move one disk at a time?** In [Hanoi](WORKED-EXAMPLES.md#explore-a-puzzle), start with the biggest disk. It needs an empty landing spot on C. To uncover it on A, where must the other disks go? Follow the smaller tower on its two trips, then compare three disks with four.

The [scene](../scenes/tutorial/hanoi/scene.ts) gives Rayner one [drawing](../scenes/tutorial/hanoi/picture.ts) and the moves to play. The same [rules](../scenes/tutorial/hanoi/model.ts) govern every move. Drag the slider through the seven moves of the three-disk puzzle. Previous and Next take you between the four main stops. [See how Rayner chooses what a reader can stop on](VIEWS.md#what-should-a-reader-be-able-to-stop-on). [From a card to an animated model](DOMAIN-MODEL.md)

## How are you working?

| Author | First edit | Check it |
| --- | --- | --- |
| On your own | Swap 9 and 10 in [the starter’s input](TUTORIAL.md). | Did the result change? Try a different comparison. [Add custom motion](WRITING.md) when the movement matters. |
| With an AI assistant | Send the step link and your prediction. Ask for the smallest input that disproves it. | Replay that case together. Change one input and predict again. |
| An agent working independently | Follow the [authoring Skill](../skills/rayner-explainers/SKILL.md). Test the rule against independent evidence. | Check every scenario, review the served page and report any gaps. |

[Choose a check to match your edit](DOMAIN-MODEL.md#iterate-on-one-question). To replay a link, run `see` on the same local revision. Append `--json` for an agent. The `--silent` flag keeps npm’s banner out of the JSON.

```sh
npm run --silent rayner -- see sort --link '?order=numeric&step=result'
```
