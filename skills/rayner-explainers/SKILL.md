---
name: rayner-explainers
description: Author, check and publish Rayner explainers as reader-paced HTML embeds. Use for step-through diagrams, code-change explanations, protocol walkthroughs and program-driven animation.
---

# Rayner explainers

Rayner makes step-by-step explanations of how a system works, drawn from a model you can test, and shows readers what it was checked against. [Try the starter](../../docs/TUTORIAL.md).

## Procedure

Run each command as `npx rayner <command>` in an installed project, or `npm run --silent rayner -- <command>` in a checkout. Rayner needs Node 24 or later; `review` needs Chromium.

1. Start from `init <folder>`, `init --diagram <folder>`, `init --machine <folder>` or `init --blank <folder>`, or copy the nearest example in [the table below](#start-from-an-example).
2. Write `script.md`: what the reader should understand, `Checked against` (the independent source) and `Grounding`. On a blank project, `check <folder>` prints what is still missing, in order; [writing your own explainer](../../docs/WRITING.md) works through one, with what `check` prints at each stage.
3. Write the model in `model.ts` as ordinary functions, or `satisfies Model<State, Event>` from `rayner/model` for events. In `model.test.ts`, compare it with the independent source, and include a deliberately wrong rule that the test catches.
4. Decide the story before the code: [Telling the story](STORY.md) covers what the reader should work out, what each picture carries and where to stop. Then write the narrative in `scene.ts`: `export default explain({ model, draw, narrative(say) { … } })` from `rayner/explain`. Each step is `say(id, { caption, state | change | stateAt | send, draw, … })`; `setting` offers the reader another scenario.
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

The testing helpers are in `rayner/testing`: `loadProject`, `assertStepState`, `assertSteps`, `exploreModel`, `describeExplainer`, and `stage` for a native scene. [The reference](../../docs/REFERENCE.md) lists everything else. [Telling the story](STORY.md) is the advice on choosing the story and its pictures: read it before writing captions.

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

## Iterate at the scale of the edit

Prefix commands with `npx rayner` in an installed project or `npm run --silent rayner --` in a checkout. This keeps npm’s banner out of the JSON.

- Moment — `see <folder> --link '<copied link>' --json` runs local code. Match the revision. Inspect `step` for the authored moment. Omit private data from links and logs.
- Route or diff — compare `step.state` and `step.derived.picture.entries[0]` between the two runs. In the worked examples, `what` holds the cache route's boxes in order and `items` the code panel's lines. A Mermaid diagram that has never been previewed needs `snapshots <folder>` before replay.
- Rule — run the model test. For finite models, `exploreModel` from `rayner/testing` finds shortest paths to explored states. Replay failures against the real system.
- Picture — `preview <folder> --watch` reloads the same step on save. Replay the transition. Use `film` for hard-to-see frames.
- Shared change — inspect `describe` and run `check <folder> --json` across affected examples. Follow [test ownership](https://github.com/adewale/rayner/blob/main/docs/TESTING.md).
- Delivery — `review <folder> --out public/example.html --json` checks and saves the page. Return that file, one useful replay and the limits of the evidence.

## Start from an example

Borrow a technique from the nearest [worked example](../../docs/WORKED-EXAMPLES.md) or [catalog scene](https://github.com/adewale/rayner/tree/main/scenes/explainers).

<!-- generated from test/public-names.json by `node tools/repo/public-names.ts --write`: examples -->
| You are explaining | Start from | It shows |
| --- | --- | --- |
| A function on example inputs | `scenes/tutorial/leap-year` (what `rayner init` writes) | A prediction and a result drawn from the values the function returns |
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
<!-- end of generated examples -->
