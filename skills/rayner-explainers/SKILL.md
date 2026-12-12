---
name: rayner-explainers
description: Author, check and publish Rayner explainers as reader-paced HTML embeds. Use for step-through diagrams, code-change explanations, protocol walkthroughs and program-driven animation.
---

# Rayner explainers

Rayner is for connecting explanations to executable, testable accounts of reality. Start from a result the reader finds surprising. If a still picture or a small diff answers the whole question, use that.

## Script first

Write the question in the reader’s words. Identify the evidence that would change your answer, the smallest example that demonstrates it and one changed input that tests the reader’s intuition. If someone commissioned the explanation, let them check those choices early. Use [the tutorial](../../docs/TUTORIAL.md) for the starter and [the rubric](../../docs/EXPLAINER-RUBRIC.md) for editorial review.

Open on a concrete problem. Spend each step on one inference and leave the evidence in view while the reader thinks. Ask for a prediction before revealing the result. End with a case where the rule changes or stops applying. These choices draw on [Summer of Math Exposition](https://some.3b1b.co/rules) and [Grant Sanderson’s advice](https://3blue1brown.substack.com/p/some4-prizes).

## Test the model

Choose evidence independently of the picture. Run the system, replay recorded answers, or read a versioned source. Say which you did and what you left out. Label a counterfactual separately. Keep private data out of fixtures and shared URLs.

Use a test whose expected value comes from outside the model. Show that a plausible wrong rule fails. Check the caption’s actual claim in every scenario, including exceptions. A passing redraw can repeat the same misconception faithfully. [Writing your own explainer](../../docs/WRITING.md) works through a complete example. For catalog contributions, follow [test ownership](../../docs/TESTING.md) and keep independent expectations for the story and its pictures.

## Choose the smallest picture

Start with `stage(this).steps(...)`. Give each step a stable name, its words and the values to show. Named scalar fields become a card. A recorded trace can supply those fields directly. Supply `draw` for a spatial relationship, a setting for a counterexample, and a [machine](../../docs/MACHINES.md) when the reader needs to choose the next event.

Use movement only when it explains identity, order or cause. For a diagram, follow the actual route. For an edit, compare the same input before and after. Keep the two things being compared together on a phone. Do not make readers remember the first while searching for the second.

## Loop

Use the [quick start](https://github.com/adewale/rayner#quick-start). In an installed project, `npx rayner preview <folder> --watch` prepares assets while you edit. Use `npx rayner review <folder> --out public/example.html` to check and save the page. In a checkout use `npm run rayner --` in place of `npx rayner`. Let [the tools](../../docs/REFERENCE.md#checks) report mechanical problems.

Inspect the saved page at phone width. Look for the evidence the caption needs, check for spoilers and try a changed input. For authored motion, watch the transitions. If the reader can operate the model, share a link after an event and reopen it. Report the evidence, what you inspected and any limitations. A successful review does not establish that someone learned.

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
