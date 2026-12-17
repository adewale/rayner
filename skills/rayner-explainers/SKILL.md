---
name: rayner-explainers
description: Author, check and publish Rayner explainers as reader-paced HTML embeds. Use for step-through diagrams, code-change explanations, protocol walkthroughs and program-driven animation.
---

# Rayner explainers

Rayner connects explanations to executable, testable accounts of reality. [Try the starter](../../docs/TUTORIAL.md).

## Tell the story

Draft the argument in ordinary prose. Begin with a concrete situation, let each change create a reason for the next and return to the opening with something the reader can now explain. In Hanoi the largest disk needs a clear destination. All the smaller disks must leave its peg and keep the destination free. That leaves just one place for the little tower. Now the reader knows why we build it there.

Sketch the fewest pictures that carry the inference. Add a second representation when it makes the same fact easier to recognise from another viewpoint. Choose the moment to move, hold, juxtapose or hand control to the reader. A stationary diagram can support several insights. Review `script.notes` as suggestions. Preserve the argument when a literal match, a shorter caption or an extra visual change would make it weaker.

Read the captions without questions or controls. Repair any missing inference. A question may focus attention, a setting may illuminate a boundary and a prediction may expose a misconception. Add them where they help. A complete linear explanation needs none of them.

Keep the model, narrative and representations distinct. The model supplies the facts. Let the narrative follow what readers can infer, even when that means returning to an earlier state. Use each representation to reveal a relationship the others hide. When approximations change between views, name the assumption and show which observation it changes. Keep limitations beside the claim they qualify.

Scrub across the turning point and back. Check that what stayed fixed is easy to follow. Go straight to the same step with motion reduced. Its caption should explain the reason and the picture description should name the evidence.

When readers might have two plausible rules in mind, find a case where both agree. Change one thing that makes them disagree. Leave the evidence in view while the reader decides, then give them a fresh case where the rule might fail. For a machine, mark the steps where they can try it with `live: true`. Omit the field for the usual handoff at the last move. Reopen a copied link to check that the puzzle still makes sense there.

**State → operation → new state → observable difference.** Use the function, trace, diagram or diff to explain *why* that difference occurred. In `script.md`, name what the reader can investigate, the evidence and its limits. For an existing explanation, open the reported step first and check what someone arriving there can infer.

- **Helping a human author** — preserve their example and voice. Return one visible edit and its step link.
- **Working together** — choose a change worth investigating and replay it together.
- **Working independently** — establish an external expectation. Check a boundary or challenge a plausible wrong rule. Record the revision, source, cases, bounds and gaps. Never report a diagram, diff or generated example as a measurement.

## Start with one picture

For a linear story, use `rayner init --blank`. Keep the reader, claim, evidence and scope. Write the caption that connects one picture to the next. The extra line, prediction, settings and recap questions are optional.

Choose the closest starting point. Make one change and check what the reader sees at the same link.

| Start | Change | Check |
| --- | --- | --- |
| [Sort](../../docs/TUTORIAL.md) | Set `input` to `[4, 7, 9]` in `model.ts`. | Both comparison rules put 9 last at `result`. |
| [Recorded trace](../../docs/WORKED-EXAMPLES.md#recorded-trace) | Change `rate` from 1 to 2. | At `r7` the status changes from 429 to 200. |
| [Mermaid route](../../docs/WORKED-EXAMPLES.md#mermaid-route) | Change only `Reply` to `D1` in `const hop`. | At `next` the token reaches D1 and the miss link stays marked. |
| [Code diff](../../docs/WORKED-EXAMPLES.md#code-diff) | Try `n` at 4, 5.5 and 6. | Compare `before` and `after`. Only 5.5 changes among these three inputs. |

The three short experiments demonstrate pictures. For a finished explanation, add the script and independent check. A drawn route alone cannot establish which store a request used.

For a new question, `rayner init --blank <folder>` connects the first picture and its test to `start()` in `model.ts`. Replace `assert.fail(...)` in `model.test.ts` with the expected state from an independent source. Check a wrong result fails before expanding the example.

For values from a function or recording, export `explain({ narrative: [...] })` from `scene.ts` with `{ id, title, caption, example }` per step. Pick a short, stable `id` for links. Give `example` the named values a reader should see. The stage draws, describes and updates the rows. Add `line` only for a separate reading cue. Ask for a prediction before the title, caption or picture reveals the answer. Keep it optional.

**Direct attention through the narrative.** Choose `draw` for what belongs together, `opening` for the keyed details to frame, and `shown` for a change in emphasis such as marking the equal angles. Keep these choices out of the domain model. A later step inherits the drawings and presentation, but gets a fresh opening. Check an earlier link after a reveal and scrub backwards through the change. A reader should still be able to see the evidence for the earlier claim.

For a model that evolves, give `explain` a `model` function and one or more drawings in `draw`. Use `state` for a complete replacement and `change` for the fields that vary. A separate `example` never changes the model. Return a list from `narrative(s, options)` when settings affect the story. To add a chart alongside a map, change `draw: map` to `draw: [map, chart]` using the same function. Omit `draw` to keep both. If the next sentence depends on what just happened, use `async *narrative(s)` and yield one step at a time. For live moves, pass `{ draw, events, next }` and give steps the moves to `send` as in [Hanoi](../../scenes/tutorial/hanoi/scene.ts).

Put a picture and the words that introduce it in the same step. If timing matters inside that step, `yield { add: chart }` reveals the chart beside the current pictures. Follow with `yield { change: { rate: 2 } }` to vary one existing field. Neither adds a stop. Use the same `(state, context, shown)` function in `draw` and `add`. Keep a handle only for inspection or custom movement. Put anchors in the drawing itself.

Check the sequence in both directions. Pick one object the reader can follow. Keep it in place while its neighbour changes, then give the reader a stop where they can see both. Scrub halfway. If the intermediate picture makes a claim about the system, derive it from the model. If the change only directs attention, keep it inside the current step. Select the replacement with `yield { draw: chart }`. Rayner retires the old picture. For a close-up use `s.opening('needle')`. Use `yield { id, title, caption, … }` throughout a mixed narrative. Select the pictures once with `draw`. The next step can move them with `stateAt` or hand them to the reader with `events` and `next`. Keep grouped moves for stories that need a shared forecast.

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

- Moment — `see <folder> --link '<copied link>' --json` runs local code. Match the revision. Inspect `step` for the authored moment and `live` for replayed events. Omit private data from links and logs.
- Diagram or diff — the picture can change while `step.state` stays empty. In the worked examples, read `step.derived.picture.entries[0]`. Compare `marked.travelled` for the route or `items` for the code lines. Without a first preview, capture the Mermaid diagram with `snapshots <folder>` before replay.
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
| Two algorithms or policies on the same input | `scenes/tutorial/lru-mru` | One card with a column per policy, read from the model's trace; one scenario that favours each policy; captions tested against the model |
| A code change and what it does to a system | `mr-cache` | `TransformDiff` on the code, the same edit replayed on the diagram with `ops`, a setting for hit or miss |
| A protocol or request flow | `oauth-pkce` | A sequence diagram revealed message by message (`build: 'frame'`, `reveal`); a setting that adds the attacker's step |
| A sequence of separate pictures, one per step | `bloom-filter`, `git-branches` | `narrative: […]`: each step carries its `example` and a `draw(example, s)` for its picture; `rayner check` redraws every step after the run and fails one that comes out different |
| A data structure changing step by step | `ring-buffer` | The same `send` moves drive the overview and the code. The ring draws from state. Its `transition` uses `c.follow` to turn the pointers. |
| A state machine | `state-machine` | A state diagram driven as a `Machine` by a model run against the real client (Node’s WebSocket), and code spans of its real `send()` boxed from the branch it ran |
| A model the reader could drive with events | `scenes/tutorial/door` (what `rayner init --machine` writes), `statecharts` (the frother) | `live: true` in `narrative` hands over the door before the explanation. A `Machine` can coordinate multiple pictures. Both check the same rules and refusals. |
| Nested or parallel states | A Mermaid `stateDiagram-v2` with composites and regions ([recipe](../../docs/REFERENCE.md#state-machines-and-graphs)); `statecharts` when position carries meaning | In `statecharts`, Rayner draws boxes and arrows from model state. Keys preserve identity as a grid becomes regions. Compare the flat and structured drawings side by side. |
| A race or ordering bug | `latest-search` | Two pages finish on the same result. Replay the first reply to catch the stale result on one page. Reverse the reply order to make the error persist. Both runs use real promises. |
| A rate or a model's numbers over time | `token-bucket`, `seasons` | `token-bucket`: `Axes`, `lineGraph`, `g.follow` for the gauge and the line from one elapsed time; `seasons`: `Axes.plot`; a setting that reruns the model |
| Identity, hashing or text that changes | `exgit`, `glyph` | In `exgit`, Rayner draws the repository after each command and a `BraceLabel` marks the abbreviated ID. In `glyph`, a `Transform` with `match: 'shapes'` pairs letters by outline. |
| Keyed cells or nodes rearranged between pictures of the same state | `periodic-groups` | Draw with `yield { add: draw }` and use `match: { by: 'key', fallback }` to keep unkeyed parts in place. Use `find(key)` to address a part. |
| A real tool's behaviour, checked against it | `isdigit`, `gtfs`, `traffic-policy` | A model checked against the tool's own output, with a fidelity test |
| Records, schedules or shares | `gtfs` (ER, gantt), `pg-page` (pie), `cert-renewal` (timeline) | Diagram families beyond flowcharts |
| A subject in another language | `quotient-familial` | `meta.lang: 'fr'`; descriptions in French |
| A drawing made by hand, values said on it | `pen-and-pencil` | `s.sketch` with a pen and pencil, `s.focus` on the camera, `s.carry`, the kit's `dimension` and `callout` instead of cards |
| A claim about viewpoint or projection | `great-circle` | `seenFrom` and a turned model from `rayner/geo`: 3D earns its place when the claim is about how a thing looks from somewhere (a straight line on a globe is curved on the map). Otherwise a 2D section in the right plane reads better, as `seasons` draws the Sun's rays |
| A requested face in text and diagrams | `font-metrics` | EB Garamond, real cuts and `lettering: 'natural'` diagram measurements |
| Sound compared with a visible score | `melody-rhythm` | Optional `step.audio`, two piano rolls from the played notes, an unchanged-timing control; see [score audio](../../docs/REFERENCE.md#optional-score-audio) |
| Explicit panel placement and field order | `layout-direction` | RTL `start`/`end` placement, a card's LTR override and updates that keep their columns |
<!-- end of generated examples -->
