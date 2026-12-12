---
name: rayner-explainers
description: Author, check and publish Rayner explainers as reader-paced HTML embeds. Use for step-through diagrams, code-change explanations, protocol walkthroughs and program-driven animation.
---

# Rayner explainers

Rayner is for connecting explanations to executable, testable accounts of reality. Keep the question small enough to answer with one concrete run. [Try the starter](../../docs/TUTORIAL.md).

## Script first

**State → operation → new state → observable difference.** What would surprise this reader? What evidence could settle it? Start from a function, recording, Mermaid change or code diff. Write the question, prediction and scope in `script.md`. For an existing explanation, reproduce the reported moment before rewriting anything.

- **Helping a human author** — preserve their example and voice. Show one edit and its visible consequence. Leave them a link they can replay.
- **Working together** — agree on the claim and independent expectation. Find a counterexample, share the smallest replay, then let the author judge what needs explaining.
- **Working independently** — make the expectation and its source explicit before implementing. Check a plausible wrong rule fails. Record the revision, bounds, cases, failures and remaining uncertainty. Never infer a runtime measurement from a diagram, diff or generated example.

## Choose the smallest picture

Start with `stage(this).steps(...)` and named scalar values. Use `draw` for geometry. To follow an object across changes, keep its key in `s.view(draw)`. Use settings to compare assumptions. For reader choices, give a [machine](../../docs/MACHINES.md) the model’s event list and `next` function so the story and reader follow the same rules.

Animate identity, relationships, timing and changes of perspective. Await a single action directly (`await v.sync()`). Group actions with `this.play` when their timing matters together. Watch the motion, then inspect the step with reduced motion.

Use a guided route through the model. Let readers predict, change a condition, construct an example, challenge a claim or explain an exception where useful. Avoid requiring a quiz to proceed. Keep the evidence in view on a phone. [Writing guide](../../docs/WRITING.md) · [Review rubric](../../docs/EXPLAINER-RUBRIC.md)

## Iterate at the scale of the edit

Use `npx rayner` in an installed project or `npm run rayner --` in a checkout. The same files serve all three workflows.

- Rule — rerun the model test. For finite models, `exploreModel` from `rayner/testing` finds a shortest path per reachable state. Replay a failing path against the real system. A bounded model cannot establish what the real system always does.
- Moment — `see <folder> --link '<copied link>' --json` replays local code. Compare `step` with `live` only when they share an origin. Keep private data out of links and logs.
- Visual edit — open the precise step in `preview <folder> --watch`. Save the edit and replay the transition after the automatic reload. Check that an unchanged object stays put unless the explanation needs it to move. Use `film` to inspect difficult frames.
- Shared change — inspect `describe` and run `check --json` for affected explainers. For catalog work follow [test ownership](../../docs/TESTING.md).
- Delivery — `review <folder> --out public/example.html --json` checks and saves that page. Check its evidence and hand over the reviewed file, one useful replay and any limits.

## Start from an example

Borrow a technique from the nearest [worked example](../../docs/WORKED-EXAMPLES.md) or [catalog scene](https://github.com/adewale/rayner/tree/main/scenes/explainers).

<!-- generated from test/public-names.json by `node tools/repo/public-names.ts --write`: examples -->
| You are explaining | Start from | It shows |
| --- | --- | --- |
| A function on example inputs | `scenes/tutorial/sort` (what `rayner init` writes) | A prediction and a result drawn from the values the function returns |
| Two algorithms or policies on the same input | `scenes/tutorial/lru-mru` | One card with a column per policy, read from the model's trace; one scenario that favours each policy; captions tested against the model |
| A code change and what it does to a system | `mr-cache` | `TransformDiff` on the code, the same edit replayed on the diagram with `ops`, a setting for hit or miss |
| A protocol or request flow | `oauth-pkce` | A sequence diagram revealed message by message (`build: 'frame'`, `reveal`); a setting that adds the attacker's step |
| A sequence of separate pictures, one per step | `bloom-filter`, `git-branches` | `s.steps([...])`: each step carries its `state` and a `draw(state, s)` for its picture; `rayner check` redraws every step after the run and fails one that comes out different |
| A data structure changing step by step | `ring-buffer` | No diagram: native shapes drawn as views of `scene.state`, a `Machine` of push and pop, each event's motion authored with the transition's `t.choreograph`, `c.follow` for the pointers |
| A state machine | `state-machine` | A state diagram driven as a `Machine` by a model run against the real client (Node’s WebSocket), and code spans of its real `send()` boxed from the branch it ran |
| A model the reader could drive with events | `scenes/tutorial/door` (what `rayner init --machine` writes), `statecharts` (the frother) | A `Machine` over the model's step, refusals with reasons, a live last step; `rayner check` draws states up to the exploration limit |
| Nested or parallel states | A Mermaid `stateDiagram-v2` with composites and regions ([recipe](../../docs/REFERENCE.md#state-machines-and-graphs)); `statecharts` when position carries meaning | `statecharts`: native boxes and arrows drawn from a model's states and transitions; a keyed `view` whose parts keep their identity as a grid becomes regions; a flat and a structured drawing side by side |
| A race or ordering bug | `latest-search` | A real controlled-promise run that opens on the unguarded race (the page ends on the older query) before naming the ticket that fixes it; guard and completion order change the displayed result |
| A rate or a model's numbers over time | `token-bucket`, `seasons` | `token-bucket`: `Axes`, `lineGraph`, `g.follow` for the gauge and the line from one elapsed time; `seasons`: `Axes.plot`; a setting that reruns the model |
| Identity, hashing or text that changes | `exgit`, `glyph` | `exgit`: Git's objects drawn as `view`s of the repository's state and synced as each command runs, a `BraceLabel` on the abbreviated id; `glyph`: a `Transform` with `match: 'shapes'` pairs letters by their outlines |
| Keyed cells or nodes rearranged between pictures of the same state | `periodic-groups` | `view(...).sync()`, which matches by key; `match: { by: 'key', fallback }` for unkeyed parts that should stay put, `text: 'whole'` when a relabelled part is a new thing (`statecharts`); `find(key)` to address a part |
| A real tool's behaviour, checked against it | `isdigit`, `gtfs`, `traffic-policy` | A model checked against the tool's own output, with a fidelity test |
| Records, schedules or shares | `gtfs` (ER, gantt), `pg-page` (pie), `cert-renewal` (timeline) | Diagram families beyond flowcharts |
| A subject in another language | `quotient-familial` | `meta.lang: 'fr'`; descriptions in French |
| A drawing made by hand, values said on it | `pen-and-pencil` | `s.sketch` with a pen and pencil, `s.focus` on the camera, `s.carry`, the kit's `dimension` and `callout` instead of cards |
| A claim about viewpoint or projection | `great-circle` | `seenFrom` and a turned model from `rayner/geo`: 3D earns its place when the claim is about how a thing looks from somewhere (a straight line on a globe is curved on the map). Otherwise a 2D section in the right plane reads better, as `seasons` draws the Sun's rays |
| A requested face in text and diagrams | `font-metrics` | EB Garamond, real cuts and `lettering: 'natural'` diagram measurements |
| Sound compared with a visible score | `melody-rhythm` | Optional `step.audio`, two piano rolls from the played notes, an unchanged-timing control; see [score audio](../../docs/REFERENCE.md#optional-score-audio) |
| Explicit panel placement and field order | `layout-direction` | RTL `start`/`end` placement, a card's LTR override and updates that keep their columns |
<!-- end of generated examples -->
