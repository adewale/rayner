---
name: rayner-explainers
description: Author, check and publish Rayner explainers as reader-paced HTML embeds. Use for step-through diagrams, code-change explanations, protocol walkthroughs and program-driven animation.
---

# Rayner explainers

Rayner connects explanations to executable, testable accounts of reality. [Try the starter](../../docs/TUTORIAL.md).

## Start with one question

**State → operation → new state → observable difference.** Choose a function, trace, Mermaid change or code diff. In `script.md`, name the reader’s prediction, evidence and limits. For an existing explanation, reproduce the reported moment first.

- **Helping a human author** — preserve their example and voice. Return one visible edit and its step link.
- **Working together** — agree on a prediction. Find the smallest counterexample and replay it together.
- **Working independently** — establish an external expectation. Show a plausible wrong rule fails. Record the revision, source, cases, bounds and gaps. Never report a diagram, diff or generated example as a measurement.

## Choose the smallest picture

Derive the question and answer from the same input. In the Sort starter, change just the three integers in `model.ts`. Try a case where both rules agree. Give `stage(this).steps(...)` named values. Add `draw` for geometry. To track objects, give them stable keys. Create `const v = s.view(draw)` and show it once with `await s.enter(v)`. After changing state, `await v.sync()`. Group simultaneous actions with `this.play`. Leave unchanged objects still unless movement explains something.

Settings compare assumptions. For reader choices, give a [machine](../../docs/MACHINES.md) the model’s ordered events, `next` rule and views. Initialize the scene first. Supply `start` only for a different exploration origin. If every event has a button, derive the event type from that list as in [Door](../../scenes/tutorial/door/model.ts).

Let readers predict before the title, caption or drawing reveals the answer. Keep the choice optional. Keep the evidence legible on a phone and with reduced motion. [Writing guide](../../docs/WRITING.md) · [Review rubric](../../docs/EXPLAINER-RUBRIC.md)

## Iterate at the scale of the edit

Prefix commands with `npx rayner` in an installed project or `npm run rayner --` in a checkout.

- Moment — `see <folder> --link '<copied link>' --json` runs local code. Match the revision. Inspect `step` for the authored moment and `live` for replayed events. Omit private data from links and logs.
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
| A sequence of separate pictures, one per step | `bloom-filter`, `git-branches` | `s.steps([...])`: each step carries its `state` and a `draw(state, s)` for its picture; `rayner check` redraws every step after the run and fails one that comes out different |
| A data structure changing step by step | `ring-buffer` | No diagram: native shapes drawn as views of `scene.state`, a `Machine` of push and pop, each event's motion authored with the transition's `t.choreograph`, `c.follow` for the pointers |
| A state machine | `state-machine` | A state diagram driven as a `Machine` by a model run against the real client (Node’s WebSocket), and code spans of its real `send()` boxed from the branch it ran |
| A model the reader could drive with events | `scenes/tutorial/door` (what `rayner init --machine` writes), `statecharts` (the frother) | A `Machine` over the model's step, refusals with reasons, a live last step; `rayner check` draws states up to the exploration limit |
| Nested or parallel states | A Mermaid `stateDiagram-v2` with composites and regions ([recipe](../../docs/REFERENCE.md#state-machines-and-graphs)); `statecharts` when position carries meaning | In `statecharts`, `s.view` draws boxes and arrows from model state. Keys preserve identity as a grid becomes regions. Compare the flat and structured drawings side by side. |
| A race or ordering bug | `latest-search` | A real controlled-promise run that opens on the unguarded race (the page ends on the older query) before naming the ticket that fixes it; guard and completion order change the displayed result |
| A rate or a model's numbers over time | `token-bucket`, `seasons` | `token-bucket`: `Axes`, `lineGraph`, `g.follow` for the gauge and the line from one elapsed time; `seasons`: `Axes.plot`; a setting that reruns the model |
| Identity, hashing or text that changes | `exgit`, `glyph` | In `exgit`, `s.view` draws the repository after each command and a `BraceLabel` marks the abbreviated ID. In `glyph`, a `Transform` with `match: 'shapes'` pairs letters by outline. |
| Keyed cells or nodes rearranged between pictures of the same state | `periodic-groups` | Draw with `s.view(draw)` and sync with `match: { by: 'key', fallback }` to keep unkeyed parts in place. Use `find(key)` to address a part. |
| A real tool's behaviour, checked against it | `isdigit`, `gtfs`, `traffic-policy` | A model checked against the tool's own output, with a fidelity test |
| Records, schedules or shares | `gtfs` (ER, gantt), `pg-page` (pie), `cert-renewal` (timeline) | Diagram families beyond flowcharts |
| A subject in another language | `quotient-familial` | `meta.lang: 'fr'`; descriptions in French |
| A drawing made by hand, values said on it | `pen-and-pencil` | `s.sketch` with a pen and pencil, `s.focus` on the camera, `s.carry`, the kit's `dimension` and `callout` instead of cards |
| A claim about viewpoint or projection | `great-circle` | `seenFrom` and a turned model from `rayner/geo`: 3D earns its place when the claim is about how a thing looks from somewhere (a straight line on a globe is curved on the map). Otherwise a 2D section in the right plane reads better, as `seasons` draws the Sun's rays |
| A requested face in text and diagrams | `font-metrics` | EB Garamond, real cuts and `lettering: 'natural'` diagram measurements |
| Sound compared with a visible score | `melody-rhythm` | Optional `step.audio`, two piano rolls from the played notes, an unchanged-timing control; see [score audio](../../docs/REFERENCE.md#optional-score-audio) |
| Explicit panel placement and field order | `layout-direction` | RTL `start`/`end` placement, a card's LTR override and updates that keep their columns |
<!-- end of generated examples -->
