# Frequently asked questions

## When is Rayner worth using instead of a diagram or a screenshot?

When seeing a change helps someone follow a reason. In the [Pythagoras proof](scenes/tutorial/pythagoras/scene.ts), the reader can stop four triangles halfway through a rearrangement. The gap has changed shape, yet every piece still fits inside the same frame. The area left over must be the same. That argument works even if the reader never touches a control.

Sometimes it helps to vary an input. In the [Git merge explainer](https://oshineye.dev/projects/rayner/git-branches), keep the change on the feature branch and vary what happened on main. Follow the parent arrows to see when moving the branch label would lose part of the history. If one picture already tells the whole story, publish the picture.

## Why not ask a coding agent for an explainer?

For many questions, do. An agent can write a good page in minutes, and for an intuition you will read once that is usually enough. Rayner's [premise study](https://github.com/adewale/rayner/blob/main/bench/premise/README.md) found that an unaided model got the headline answer right on 35 of 45 catalogued questions and partly right on 8 more. Its own pages were mostly right too.

The mistakes were in a particular place. They were version-specific details: mke2fs's inode ratios, Let's Encrypt's renewal limit, a protocol published after the model's training. These are exactly what a reader acts on, and nothing on a generated page marks them as unchecked. In the study's later rounds, Rayner's pages made no errors in 171 graded claims. Pages built with the same method but without Rayner's engine made none in 180. The method is a model tested against the real system, with captions and answers computed from it, and the engine added nothing measurable to correctness.

So the case for Rayner rests on what a reader can rely on, not on the animation:

- **A tested model and an oracle.** The numbers on the page come from a model that a test compares with the system. If the test runs the real system, it fails when the system changes. If it compares the model with a recording, it keeps passing until someone records again, so the page names the version and date it describes. Some models are checked only against a specification or against themselves. Each gallery card and each page’s **Sources** says which.
- **Checks that apply to any page.** Of the 33 checks `check` and `review` run, 21 would apply to a page drawn without the engine: legibility on a phone, text cut at an edge, caption subjects that are not painted, script answers that drift from the model.
- **Links and scenarios that stay put.** A `?step=` link names one picture, and each reader setting is a re-run of the model, so every alternative is as checked as the default.
- **A durable, offline, accessible page** that can be embedded, with a text description of every picture.
- **The agent Skill.** An agent can write the model, narrative and pictures, and Rayner's tests make the result something others can rely on.

Use an agent's page when the explanation is for you, today. Use Rayner when the explanation will be published, reused or trusted by people who cannot check it, and especially when it describes a particular version of a system. If one picture and a paragraph carry the argument, an engine-free page built with the same model and test is enough. The study's method-only pages show what that looks like. [Peers](https://github.com/adewale/rayner/blob/main/docs/PEERS.md) compares Rayner with other tools, including agent-generated explainers.

## Does a passing `rayner check` or `rayner review` mean my explanation is correct?

No. `check` runs every scenario and applies specific checks for motion, seeking, text overlap, clipping and label size. Its view redraw comparison covers structure and rendered SVG records, including paint, path shape, draw fraction, paint order and effective clips. This is Node redraw agreement, not an independent browser-pixel comparison. Machine exploration is bounded (256 states per origin by default), so larger machines are sampled. `review` opens every resting step at phone and desktop widths and checks that each caption's declared subject is painted; its live-state visits are also a sample. Neither knows whether a caption is true or whether the explanation teaches well. Put the numbers in a model, test that model against its source, and inspect the pictures and motion yourself; [the motion corpus](https://github.com/adewale/rayner/blob/main/docs/MOTION-CORPUS.md) records known misses, and [the reference](docs/REFERENCE.md#checks) lists what each check establishes.

## Do readers need a server, a network connection or JavaScript?

They need a static host and nothing else. `rayner build` writes one HTML file holding every scenario, the poster, the sources and the licence notices, and the page makes no network requests while it runs; its header recipe sets `connect-src 'none'`. Without JavaScript the reader gets the opening poster, caption and sources. [Publishing](docs/PUBLISHING.md) covers the response headers the host must send.

## Why are diagrams captured at build time instead of drawn in the browser?

So the page carries no diagram renderer. Diagrams are an [add-on](docs/REFERENCE.md#add-ons). [Agentic Mermaid](https://github.com/adewale/agentic-mermaid), a sister project, draws them; Rayner uses them as steps in an explanation, and each works without the other. Rayner renders each Mermaid diagram in Node while building, reads the paths and text its style painted, checks the capture against the renderer's own output, and commits the result to `scene.snapshots/`. The browser only replays that geometry, decompressing it with its native `DecompressionStream`. A later build reuses the snapshot until the diagram's spec (its source, style or lettering) or the Agentic Mermaid release changes; a change to Rayner's own code does not recapture it ([snapshots](docs/REFERENCE.md#snapshots)).

## How many scenarios can one explainer have?

At most 64, and every combination of settings is built ahead of time, so each scenario adds to the page. A page must stay under 1.5 MiB of HTML and 450 KiB gzipped ([the page](docs/PUBLISHING.md#page)); when a scene goes over, split it or cut scenarios. Spend them on scenarios that change the conclusion: a scenario that only recolours the picture still costs page size.

## Can I embed an explainer in another page?

Yes, in an iframe. The optional `loader.js` that `build` writes sizes the frame to the page's content through a one-message resize protocol, accepted only from the frame's own origin. The host must send the page's `frame-ancestors` header and must not send `X-Frame-Options: DENY` or `SAMEORIGIN`. [Publishing](docs/PUBLISHING.md) has the details.

## Can tools and AI agents read an explainer?

Yes. `rayner describe scene.ts` prints every scenario and step as JSON: title, caption, timing, the state the scene recorded, what each step changed, and the resting picture in words and as a rough text drawing. `rayner see` prints one step of the same description at a terminal. `npm run site:export` publishes that JSON beside each page and lists every explainer in `llms.txt`. For writing explainers, the [agent authoring skill](skills/rayner-explainers/SKILL.md) is the instruction set an agent follows.

## Lantern had a JSON document format. What was it for, and why doesn't Rayner have one?

It let an author write an explanation as data rather than code. A Lantern doc listed the shapes on screen, the connections between them, a code panel, the values to track, and named steps made of operations such as `add`, `move`, `focus` and `set`; `sceneFromDoc` turned it into an ordinary scene, so a doc got deep links, seeking and traces. The step names and state in the trace matched what the doc declared. ([Lantern's format notes](https://github.com/ivarvong/lantern/blob/2c7bad533be25fbd56d26a9a2b6c5651743f011e/docs/DOC-FORMAT.md), at the commit Rayner forked from.)

The values in a doc were typed in by hand. Lantern's ring-buffer doc says `set { len: 1 }` after the first push because its author wrote that, so the trace could only repeat the author's claim. A doc also had no way to offer the reader a second scenario. Rayner deleted the format along with `DocScene` ([upstream](https://github.com/adewale/rayner/blob/main/docs/UPSTREAM.md)) and writes explainers in TypeScript with `explain()`, whose narrative asks a model for each value: the ring buffer's state now comes from running a ring buffer in `scenes/explainers/ring-buffer/model.ts`, a test compares the scene's recorded result with that model, and another checks that each step's picture follows the recorded state. The machine-readable view moved to the output: `rayner describe` reports what the scene recorded rather than what an author declared.

## How does Rayner relate to Lantern and Manim?

Rayner began as a fork of Ivar Vong's [Lantern](https://github.com/ivarvong/lantern) at `2c7bad5`. Since 20 December 2026 it is a hard fork. It keeps Lantern's licence and attribution, but it does not track or merge Lantern, and authors write `explain()` rather than Lantern scenes. [Upstream](https://github.com/adewale/rayner/blob/main/docs/UPSTREAM.md) lists each engine change and removal and compares the two projects as they are now. Lantern has become a rendering engine and service that turns a scene, written as code or posted as JSON, into frames, text or a trace on demand. Rayner is a pipeline for explanations checked against a model of a particular system and built ahead of time into one page. Both engines use [Manim](https://www.manim.community/)'s vocabulary of mobjects, transforms and scenes, and some of Rayner's fixes come from Manim's and manim-web's issue histories, with a test naming each source issue. Lantern does not endorse this fork.

## Does it work on a phone?

Yes. On a stage under 600 px wide, each step opens on a close-up of what it changed, zoomed so that nearby labels read at 12 px, and a **Next view** button tours the step's other close-ups without moving to the next step. `rayner review` opens every step at 390 px and checks that each caption's subject is visible in the opening view or the tour. A dense picture, such as a full periodic table, is reached view by view rather than all at once.

## Can I write an explainer in a language other than English?

Yes: set `meta.lang` and write the captions in that language. The player's controls and the generated picture descriptions exist in English and French; other languages keep English controls. Default text uses the embedded Inter and JetBrains Mono; Latin Extended, Greek, Cyrillic, Arabic, Devanagari, Hebrew and Chinese text, other faces, real bold and italic, and typeset maths each need a [lettering request](docs/LETTERING.md). A character the explainer has not asked for fails the build and names the code point.
