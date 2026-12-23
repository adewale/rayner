---
name: rayner-explainers
description: Author, check and publish Rayner explainers as reader-paced HTML embeds. Use for step-through diagrams, code-change explanations, protocol walkthroughs and program-driven animation.
---

# Rayner explainers

Rayner makes step-by-step explanations of how a system works, drawn from a model you can test, and shows readers what it was checked against. [Try the starter](../../docs/TUTORIAL.md).

## Procedure

Run each command as `npx rayner <command>` in an installed project, or `npm run --silent rayner -- <command>` in a checkout. Rayner needs Node 24 or later; `review` needs Chromium.

1. Start from `init <folder>`, `init --diagram <folder>`, `init --machine <folder>` or `init --blank <folder>`, or copy the nearest example in [the table below](#start-from-an-example).
2. Write `script.md`: what the reader should understand, `Checked against` (the independent source) and `Grounding`. On a blank project, `check <folder>` prints what is still missing, in order.
3. Write the model in `model.ts` as ordinary functions, or `satisfies Model<State, Event>` from `rayner/model` for events. In `model.test.ts`, compare it with the independent source, and include a deliberately wrong rule that the test catches.
4. Write the narrative in `scene.ts`: `export default explain({ model, draw, narrative(say) { … } })` from `rayner/explain`. Each step is `say(id, { caption, state | change | stateAt | send, draw, … })`; `setting` offers the reader another scenario.
5. Run `check <folder> --json` until it reports 0 problems. It type-checks the scene first, then runs the model test and checks every picture. Read a step with `see <folder> <step>`, and every step with `describe <folder>`.
6. Look at the pictures: `contact-sheet <folder>` writes every step as one image. A picture can be wrong while every check passes.
7. Run `review <folder> --out public/<id>.html --json` to check, build and review the page at phone and desktop widths.

## Definition of done

- `check` passes with 0 problems, and each phone warning is fixed or its reason is written down.
- The model test compares against the source named in `Checked against`, and a deliberately wrong rule fails it.
- Numbers in captions come from the model's state, not typed by hand.
- You have looked at every step on the contact sheet, and each picture shows what its caption says.
- `review` passes, with no console errors.
- You return the reviewed page, one replay (`see <folder> --link '<copied link>'`) and what the evidence does not cover.

The testing helpers are in `rayner/testing`: `loadProject`, `assertStepState`, `assertSteps`, `exploreModel`, `describeExplainer`, and `stage` for a native scene. [The reference](../../docs/REFERENCE.md) lists everything else. The sections below are advice on choosing the story and its pictures.

## Draw a picture

A drawing is a function of the model: `draw: (state, drawing) => ({ key: mobject, … })`. Each key names a part, so the same key in two steps is the same part and moves between them. Take colours from `drawing.look` (`ink`, `paper`, `soft`, `emphasis`).

| To show | Write |
| --- | --- |
| A few named values | Give the step `example: { Requests: 4, Hits: 1 }` and no drawing. Rayner draws and describes the rows. |
| Values on a panel | `card(drawing, [['Hits', 1], ['Misses', 3]], { at: [0, -2], key: 'counts' })` from `rayner/drawing` |
| A diagram | Declare `diagrams: { flow: mermaidSource }` on `explain`, then draw `drawing.diagram('flow', { marks: [partId] })`. Start from `init --diagram`. |
| Words, boxes, tables and bars | `label`, `tile`, `table`, `bars`, `flow` and `connector` from `rayner/drawing` ([drawing kit](../../docs/REFERENCE.md#drawing-kit)) |
| A shape of your own | From `rayner`: `new Rectangle({ width, height, stroke, fill })`, `new Circle({ radius })`, `new Line(start, end, { stroke, strokeWidth })`, `new Arrow(start, end)` and `new Text(words, { fontSize, color })`. Place one with `.moveTo([x, y])`. |

The stage is 16 units wide and 9 high, with the origin at the centre and y up. Keep a picture below y = 3.25, under the heading, and its text at 0.56 units or more (`TYPE.small` in `rayner/drawing`) so it reads on a phone: `label` refuses anything smaller.

- An `example` is data. To draw one, give that step `draw: (values, drawing) => …`. When a story mixes examples with model steps, choose each drawing inside `say` and leave `draw` off `explain`.
- A constructor given the wrong arguments is a type error, and `check` reports its line. Fix the call; do not silence it with `as any`.

## Start with three decisions

Separate the rules of the system from the route through it. Test ordinary functions first. For events, use `satisfies Model<State, Event>` from `rayner/model`. Write the narrative as code with `explain` from `rayner/explain`. Give each representation the state it needs and let the player keep the pictures together. Use `Representation` from `rayner/drawing` for a custom picture.

Try two sketches before committing to a view. One run of a sampler reveals the memory limit. A grid of equally likely draws reveals bias. Show them together because each settles a different question. Check the same selected outcome in both pictures and include a case in which two rules happen to pick the same winner.

Test the picture apart from the player. Call a fact function with a hand-worked input or call `picture.draw(state, drawContext())` for artwork that needs a palette. Count the cells that **could** win as well as checking which one is outlined. Try deleting an unselected column. A wrong picture should fail even when the model and the winning recording stay correct.

Use a single `draw` returning `{ Coin: chances(coin), Tickets: chances(state) }` for a side-by-side comparison of the same fields. Select that representation when the reader has seen the two rules in action. Preserve the earlier draw and vary just the rule. Ask what changes on an unfamiliar input and which condition would make the conclusion stop holding.

## Investigate friction before adding a feature

When a picture or transition feels awkward, use these questions to choose the next experiment. They are editorial prompts, never pass criteria.

1. Is the explanation unnecessarily complicated? Tell it aloud without the player.
2. Is the representation poorly chosen? Sketch the same fact another way.
3. Is the narrative introducing too much at once? Delay one detail and see whether the inference still follows.
4. Is Rayner imposing unnecessary work? Identify the repeated decision or manual synchronisation.
5. Is a new framework capability genuinely necessary? Try the smallest change in a second, different story first.

For example, to explain why every caller has an equal chance, show all the equally likely draws for three callers. A random draw button can show one winner but cannot establish fairness. Look at the smallest phone view. What catches the eye first? Remove a mark and see which inference, if any, becomes harder.

## Tell the story

Pick one place where a believable wrong model would disagree with the real system. Run both cases against an independent source, such as a real interpreter, a published observation or a result derived by hand. Keep the input and expected difference in a test. A matching redraw only checks agreement with the model.

Trace the claim through the code. Which model value changes, which sentence depends on it and which mark should the reader see move or stay still? Change the input and check all three. In a race, inspect the intermediate writes as well as the final page. In a timed rule, try just before, at and just after the boundary. Use one small comparison when it clarifies a step. The reader can follow the story without taking a test.

Draft the argument in ordinary prose. Begin with a concrete situation, let each change create a reason for the next and return to the opening with something the reader can now explain. In Hanoi the largest disk needs a clear destination. All the smaller disks must leave its peg and keep the destination free. That leaves just one place for the little tower. Now the reader knows why we build it there.

Sketch the fewest pictures that carry the inference. Add a second representation when it makes the same fact easier to recognise from another viewpoint. Choose the moment to move, hold, juxtapose or hand control to the reader. A stationary diagram can support several insights. Review `script.notes` as suggestions. Preserve the argument when a literal match, a shorter caption or an extra visual change would make it weaker.

Read the captions without questions or controls. Repair any missing inference. A question may focus attention, a setting may illuminate a boundary and a prediction may expose a misconception. Add them where they help. A complete linear explanation needs none of them.

Open the built page with **Read as essay** (`?mode=essay`, or `?rayner.mode=essay` if the author already uses a setting called `mode`). Read the main story straight through. Make the ending work for a new case. For example, going from three callers to four changes the winning chance, yet every caller still has the same chance. Explain why. Use **Open player** under the decisive picture to check what motion adds. Edit the shared narrative once for both readings.

Use **Compare** to keep a reference in view while changing one condition. Reopen the corresponding player link. Readers can revisit the authored path. Exercise arbitrary events in model tests.

Consider a locator when a close-up loses an important relationship. A reader looking down a street might need to see the city turning out of daylight. A reader inspecting metadata might need its share of the whole disk. Derive both pictures from the same observation, point to the same object and say what the smaller picture holds fixed. Remove the locator if the reader learns as much without it.

Keep the model, narrative and representations distinct. The model supplies the facts. Let the narrative follow what readers can infer, even when that means returning to an earlier state. Use each representation to reveal a relationship the others hide. When approximations change between views, name the assumption and show which observation it changes. Keep limitations beside the claim they qualify.

Scrub across the turning point and back. Check that what stayed fixed is easy to follow. Go straight to the same step with motion reduced. Its caption should explain the reason and the picture description should name the evidence.

When readers might have two plausible rules in mind, find a case where both agree. Change one thing that makes them disagree. Leave the evidence in view while the reader decides, then give them a fresh case where the rule might fail. Reopen a copied link to check that the puzzle still makes sense there.

**State → operation → new state → observable difference.** Use the function, trace, diagram or diff to explain *why* that difference occurred. In `script.md`, name what the reader can investigate, the evidence and its limits. For an existing explanation, open the reported step first and check what someone arriving there can infer.

- **Helping a human author** — preserve their example and voice. Return one visible edit and its step link.
- **Working together** — choose a change worth investigating and replay it together.
- **Working independently** — establish an external expectation. Check a boundary or challenge a plausible wrong rule. Record the revision, source, cases, bounds and gaps. Never report a diagram, diff or generated example as a measurement.

## Start with one picture

For a linear story, use `rayner init --blank`. Keep the reader, claim, evidence and scope. Write the caption that connects one picture to the next. The extra line and settings are optional.

Choose the closest starting point. Make one change and check what the reader sees at the same link.

| Start | Change | Check |
| --- | --- | --- |
| [Sort](../../docs/TUTORIAL.md) | Set `input` to `[4, 7, 9]` in `model.ts`. | Both comparison rules put 9 last at `result`. |
| [Recorded trace](../../docs/WORKED-EXAMPLES.md#recorded-trace) | Change `rate` from 1 to 2. | At `r7` the status changes from 429 to 200. |
| [Cache route](../../docs/WORKED-EXAMPLES.md#cache-route) | Change `const hit = true` to `const hit = false`. | At `next` the last box reads Database instead of Reply, and the caption describes a miss. |
| [Code diff](../../docs/WORKED-EXAMPLES.md#code-diff) | Try `n` at 4, 5.5 and 6. | Compare `before` and `after`. Only 5.5 changes among these three inputs. |

The three short experiments demonstrate pictures. For a finished explanation, add the script and independent check. A drawn route alone cannot establish which store a request used.

For a new question, `rayner init --blank <folder>` connects the first picture and its test to `start()` in `model.ts`. Replace `assert.fail(...)` in `model.test.ts` with the expected state from an independent source. Check a wrong result fails before expanding the example.

For values from a function or recording, write `export default explain({ narrative(say) { … } })` in `scene.ts`. Call `say(id, { title, caption, example })` at each point worth revisiting. Give `example` the named values a reader needs. Rayner draws, updates and describes the rows. Use branches, loops and local functions to express the argument.

Test a representation as a reading. Give it two states that differ in one cause and check what should stay fixed as well as what should change. For plain facts, let `draw` return one flat record of labels and values. If the argument depends on where things are, return fresh picture parts by enduring name. Follow the bolt as the door unlocks. The panel stays put. Use a custom transition only when the path itself explains a fact. See [observations as pictures](../../docs/REFERENCE.md#observations-as-pictures).

**Direct attention through the narrative.** Choose `draw` for what belongs together, `opening` for the keyed details to frame, and `shown` for a change in emphasis such as marking the equal angles. Keep these choices out of the domain model. A later step inherits the drawings and presentation, but gets a fresh opening. Check an earlier link after a reveal and scrub backwards through the change. A reader should still be able to see the evidence for the earlier claim.

For an evolving system supply `model` and `draw`. A `state` replaces the model, a `change` varies named fields, and a local `example` leaves it alone. Settings arrive as the second argument of `narrative(say, options)`. With `events` and `next`, guided moves and reader moves follow the same rules. See [Hanoi](../../scenes/tutorial/hanoi/scene.ts).

To compare a map and chart, select `draw: [map, chart]`. Omit `draw` to keep both. Select `draw: chart` when the map has served its purpose. Use stable functions or representation objects and stable keys. Rayner manages entry, transitions and removal.

Keep each observation in one place. Insert a pause with words alone. For a reusable picture, start with a drawing function. Group it with its description when they belong together, as in `const board = { draw: drawTower, describe: sayTower }`. Add `animation: { transition: lift }` to the picture only if the path matters. Check that removing the policy preserves the events and endpoints. For a physical trajectory shared by all views, use the model’s `stateAt(t)`. Keep the order of observations out of artwork.

Scrub both ways and copy a link halfway through. If the intermediate picture makes a physical claim, derive it from the model. Test a separate known result against the model and the recorded stop. A successful replay alone cannot establish that the explanation is true.

If a prediction needs a later move, name the move once. Put `words` on the asking step to read the result by step ID, as [Door](../../scenes/tutorial/door/scene.ts) reads `rule.door`. For a visual comparison, the fourth argument to `draw` gives the same states. Reuse a recorded outcome when the inputs and rules match. Run the model separately for a changed assumption. Keep independent expected answers in the model tests. [Comparing two moments](../../docs/MACHINES.md#comparing-two-moments) shows when to use this.

Choose [what readers can stop on](../../docs/VIEWS.md#what-should-a-reader-be-able-to-stop-on). Drag back and forth across the most important change. Name what stayed fixed and what caused the difference. Ordinary steps already support scrubbing. For several real moves inside one guided step, use its existing `send` array. Inspect a link partway through, before the landing gives away the result. Reserve a continuous model for a quantity that actually varies between stops. Check that labels, highlights, spoken descriptions and every drawing agree when reached from either direction.

For a [controlled comparison](../../docs/VIEWS.md#change-one-assumption) with shared drawings, put only the varying fields in `change`. Add `runTime` for a linear sweep of numeric fields. Share a pure reading or history with `const read = s.observe(measure)`. Keep positions, guides and emphasis out of the underlying model. Use `shown` for a cue and `opening: ['sun:']` for matching keys such as `sun:street` and `sun:map`. Check both drawings after a direct jump and a backward scrub.

For [continuous changes](../../docs/VIEWS.md#one-clock-several-pictures), replace a still’s `state` with `stateAt: (t: number) => modelAt(start + t * duration)`. Give it its own `draw` as in [Galton Board](https://github.com/adewale/rayner/blob/main/scenes/explainers/galton-board/scene.ts), or share drawings across steps. Keep the same key for a persistent subject. Give a different projection its own outer key. Use `runTime` for playback seconds. Choose meaningful endpoints that make sense with motion reduced. For continuous motion, start each interval where the last one ended. Scrub both ways across a change and reopen a link from the middle. Check every drawing against the same model instant. Previous jumps to the prior stop. For a trail, derive the observations up to the chosen date from the model so seeking works in either direction.

Start from something worth noticing. In [Manhattanhenge](https://github.com/adewale/rayner/blob/main/docs/evidence/manhattanhenge-field-study.md), stop one evening twice. Hold height fixed in one view and direction fixed in the other. Keep both visible while the reader changes the date. A prediction needs a clue, such as yesterday’s movement. Curiosity alone can carry the opening.

When several pictures depend on the same facts, give `explain` their drawings together. In [Pythagoras’s theorem](../../recipes/how-rayner-works/scene.ts), `draw: [original, rearranged]` keeps the reference visible. Scrubbing moves pieces in one picture. Changing a leg affects both. Use `describe` when the labels alone miss the relationship. Check the spoken result after a reader action. Reserve explicit [view handles](../../docs/VIEWS.md) for work such as a carefully timed reveal.

Use the [two judgments](../../docs/EXPLAINER-RUBRIC.md#two-judgments-before-editing) to pick the next edit. Where the cause is unclear, repair the example. Where a prompt hides a missing step, tell that part of the story. Open the changed case from a fresh link and try to prove the wrong rule true.

Distinguish what changes in the subject from what moves in the argument. A proof can use motion without a simulation. Ask whether a reader who skips the motion can still justify the conclusion. For the triangle, check both the right angles and the absence of overlaps. Never assume the result to draw its evidence. Check the evidence on a phone and with reduced motion. [Writing guide](../../docs/WRITING.md) · [Review rubric](../../docs/EXPLAINER-RUBRIC.md)

## Iterate at the scale of the edit

Prefix commands with `npx rayner` in an installed project or `npm run --silent rayner --` in a checkout. This keeps npm’s banner out of the JSON.

- Moment — `see <folder> --link '<copied link>' --json` runs local code. Match the revision. Inspect `step` for the authored moment. Omit private data from links and logs.
- Route or diff — compare `step.state` and `step.derived.picture.entries[0]` between the two runs. In the worked examples, `what` holds the cache route's boxes in order and `items` the code panel's lines. A Mermaid diagram that has never been previewed needs `snapshots <folder>` before replay.
- Rule — run the model test. For finite models, `exploreModel` from `rayner/testing` finds shortest paths to explored states. Replay failures against the real system.
- Picture — `preview <folder> --watch` reloads the same step on save. Replay the transition. Use `film` for hard-to-see frames.
- Shared change — inspect `describe` and run `check <folder> --json` across affected examples. Follow [test ownership](../../docs/TESTING.md).
- Delivery — `review <folder> --out public/example.html --json` checks and saves the page. Return that file, one useful replay and the limits of the evidence.

## Start from an example

Borrow a technique from the nearest [worked example](../../docs/WORKED-EXAMPLES.md) or [catalog scene](https://github.com/adewale/rayner/tree/main/scenes/explainers).

<!-- generated from test/public-names.json by `node tools/repo/public-names.ts --write`: examples -->
| You are explaining | Start from | It shows |
| --- | --- | --- |
| A function on example inputs | `scenes/tutorial/sort` (what `rayner init` writes) | A prediction and a result drawn from the values the function returns |
| A new input after seeing the result | `scenes/tutorial/sort-as-text` | One drawing shows the original values and their order after sorting. Send an event to add another value. |
| Two algorithms or policies on the same input | `scenes/tutorial/lru-mru` | One card with a column per policy, read from the model's trace; one scenario that favours each policy; captions tested against the model |
| States and the transitions between them | `scenes/tutorial/breaker` (what `rayner init --diagram` writes) | Declare the state diagram as Mermaid and mark the model's state on it. |
| A system governed by rules | `scenes/tutorial/door` (what `rayner init --machine` writes) | Use `send` to tell the story. Test other event orders against the same rules. |
| A sequence of legal moves | `scenes/tutorial/hanoi` | Use `send` to play the moves from a plan. Let readers scrub through the individual moves. |
| A sequence of separate pictures, one per step | `bloom-filter`, `git-branches` | Give each step its own input and drawing with `say(id, { title, caption, example, draw })`. |
| A claim about viewpoint or projection | `henge` | Follow one sunset from several viewpoints. The same clock drives each drawing through `stateAt`, with `seenFrom` for the view from Earth. |
| A probability that changes with group size | `birthday-paradox` | Use `setting` to vary the number of people. Calculate the answer to each prediction from that group. |
| A running total | `galton-board` | Update the count and the heights of the bins from the same sequence of landings. |
| A pattern emerging over time | `analemma` | Compare the Sun at the same clock time throughout a year. Use `opening` to frame a detail. |
| Sound compared with a visible score | `melody-rhythm` | Draw note lengths from the clips the reader can play with [score audio](../../docs/REFERENCE.md#optional-score-audio). |
<!-- end of generated examples -->
