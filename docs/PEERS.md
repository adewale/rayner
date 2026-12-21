# Peers and alternatives

A survey of the tools and products next to Rayner, prepared on 20 December 2026 with an agent-assisted web search. It answers two questions from the [design record](https://github.com/adewale/rayner/blob/main/specs/rayner.md): what else does this job, and does Rayner still make sense when a coding agent can write an explainer on demand? The detailed comparison with Lantern, the project Rayner forked, is in [upstream](UPSTREAM.md#comparison-with-lantern-at-d65fd1d). The evidence tags below say how each statement was established. Re-check any figure before quoting it outside this file. Products change quickly, and some sources are secondary.

Scope: tools and products next to Rayner, a TypeScript toolkit and hard fork of `ivarvong/lantern` for building model-backed, steppable, offline HTML explainers that agents can author.

**Evidence conventions**
- **[V]** means verified from the cited source, fetched or searched during this research.
- **[I]** means my inference or judgement.
- **[R]** means a "last commit" date. Each one is the HEAD commit date of the default branch, read from a shallow `git clone --depth 1` of the public repo on 2026-12-20. It is a lower bound on activity, not a release date.
- Star counts are as GitHub showed them when fetched. They are approximate.
- Version numbers and dates appear only where a source showed them.

---

## 1. Programmatic animation engines

| Product | Authoring model | Output | Interactivity | Verification story | Agent support | Licence / status |
|---|---|---|---|---|---|---|
| **Manim Community (ManimCE)** | Python `Scene.construct()` with mobjects and `play()` [V] | Rendered video (MP4 etc.) [V] | None for viewers; output is linear video [I] | Project tests its own renderer. Authoring has no claim-checking [I] | None first-party found | MIT. Fork of 3b1b/manim made in 2020 for stability and testing [V]. v0.19.0 (Jan 2025) replaced ffmpeg with PyAV [V]. v0.20.1 on Zenodo 2026-02-27 [V]. Last commit 2026-11-30 [R] |
| **ManimGL (3b1b/manim)** | Same model; Grant Sanderson's own engine, installed as `manimgl` [V] | Video, OpenGL live preview | None for viewers | None | None | MIT, about 97.9k stars [V]. Last commit 2026-09-09 [R] |
| **Motion Canvas → Canvas Commons** | TypeScript generator functions plus an editor with real-time preview; "informative vector animations … synchronize them with voice-overs" [V] | Browser player, rendered video | Player only | None | None found | MIT, about 21.4k stars [V]. A tutorial author says the original is "no longer maintained" and motioncanvas.io is offline [V]. The upstream repo's last commit (2026-07-02) is "update domain" [R]. The community fork **Canvas Commons** (`@canvas-commons/*`, same API) is active, with a last commit on 2026-12-09 [R][V]. Do not confuse it with `hhenrichsen/canvas-commons`, a component library [V] |
| **Remotion** | React components as video frames; `useCurrentFrame`, springs [V] | MP4 and other formats, plus an embeddable `<Player>` | Player | None for content correctness | **Strong.** Official Agent Skills (`npx remotion skills add`, `remotion-dev/skills`) and a Claude Code plugin [V]. Guides note that "Claude writes [animations] without seeing the result", so you still need to preview [V] | **Source-available, not OSI open source.** Free for individuals, teams of up to 3 and most non-profits; others need a Company License [V]. Last commit 2026-12-19 [R] |
| **HyperFrames (HeyGen)** | HTML/CSS/JS compositions with seekable animations [V] | Deterministic MP4 [V] | None (video) | Determinism only | **Agent-first.** Ships skills; the CLI is non-interactive by default "for agent-driven workflows" [V] | Apache-2.0 [V]. Secondary sources date launch to April 2026 [V]. Last commit 2026-12-20 [R] |
| **manim-web (maloyan)** | TypeScript port of Manim's scene/mobject API; Three.js/WebGL; React and Vue wrappers; `py2ts` converter [V] | In-browser interactive player, GIF, MP4/WebM via WebCodecs [V] | Play, pause, scrub | None | README says "The port was written with coding agents". Ships `AGENTS.md`, `llms.txt`, `mcp/` and `skills/manim-web` [V] | MIT, v0.42.0 in package.json, about 538 stars [V]. Last commit 2026-11-15 [R] |
| **Lantern (ivarvong)** | Zero-dependency TS port of Manim's core model rendering to SVG. Scene is a class with async `construct()`; `this.step()` markers; `this.state` is what traces record. Every step is URL-addressable; every scene has a text form and a structured trace for agents [V] | Live SVG DOM, or strings in Workers/Node | Stepper | Frame and seek tests on the engine, plus `test/fidelity.test.ts`: reference programs replay three scenes' step inputs and must reproduce the shown state [V, read in the repository at `d65fd1d`] | `/llms.txt`, agent traces, a public HTTP API that renders a posted JSON scene [V] | MIT (© 2026), not on npm, about 252 stars [V]. Last commit 2026-10-27 [R] |

**Takeaways**
- Every engine here except Lantern produces *video*. Only Lantern and manim-web target an interactive browser player [V/I].
- None of them except Lantern ties the content to a tested program. Lantern checks three of its scenes against reference programs written for the test, not against a recorded run of the real system [V].
- Agent support now comes as standard in this category. Remotion, HyperFrames and manim-web all ship skills or agent docs [V].

---

## 2. Explorable-explanation and interactive-document authoring

| Product / genre | Authoring model | Output | Interactivity | Verification story | Agent support | Licence / status |
|---|---|---|---|---|---|---|
| **Idyll** | Markup language for "interactive articles" [V] | Static web page | Reactive variables bound to components | None | None | MIT [V]. **Dormant:** last commit 2022-07-15 [R] |
| **Distill template** | Single HTML file; `<dt-article>`, front-matter script, BibTeX citations, hover footnotes, layout classes; D3 recommended for dynamic figures [V] | Web article | Whatever the author hand-codes | Peer review (journal) | None | Journal on hiatus since 2021-07-02, citing volunteer burnout [V]. Template last commit 2020-05-18 [R] |
| **Observable Framework / Notebooks 2.0** | Framework: static-site generator for data apps, with JS front end and data loaders in any language [V]. Notebooks 2.0 (tech preview mid-2025): open file format plus **Notebook Kit** CLI/Vite plugin for static sites; Observable Desktop is a macOS app [V] | Static sites | Reactive cells, inputs | Charts are computed from real data at build or run time [I]. No claim-checking | Not established | Framework ISC, about 3.7k stars [V]; last commit 2026-05-15 [R]. Notebook Kit last commit 2026-11-24 [R] |
| **Quarto + OJS** | Markdown/Jupyter/knitr documents with `{ojs}` cells compiled at render time [V] | HTML sites, reveal.js slides, dashboards | Reactive OJS inputs | **Executed code cells**: Python/R output in the page comes from real execution [I, standard Quarto behaviour]. Forum reports show standalone offline OJS HTML is unreliable [V] | Not established | Last commit 2026-12-18 [R] |
| **MDX-style hand-built essays** (Josh Comeau, Sam Rose/samwho) | React/vanilla components embedded in prose | Blog pages | Bespoke | Author care; Sam Rose's posts take "one to three months" each [V] | None | Active genre in 2025–2026 (e.g. Sam Rose's quantization essay, March 2026) [V] |
| **Hand-built canon** (Bartosz Ciechanowski, Red Blob Games) | Bespoke JS/WebGL; Amit Patel documents his diagram structure: "created the diagrams first, then if any of the controls were used, I would update all the diagrams" [V] | Web pages | Rich direct manipulation | None formal | None | Ongoing genre. Red Blob Games publishes "making-of" notes [V] |
| **Nicky Case: explorabl.es, Nutshell** | explorabl.es is a hub run by a "disorganized 'movement'" [V]. Nutshell (2022) makes "expandable, embeddable explanations" via colon-prefixed links [V]. JOY.js (2017) was an exploratory programming toy [V] | Web | Expandable text, play | None | None | Nutshell last commit 2025-12-28 [R] |
| **Mathigon / Polypad (Amplify)** | Curated courseware plus a manipulatives canvas | Hosted web app | High (manipulatives) | Editorial | n/a | Acquired by Amplify in October 2021. Polypad moved to the Amplify domain in February 2024 and is non-commercial use only [V] |

**Takeaways**
- This is the category Rayner's *output* belongs to: an essay plus stepped figures as one web page [I].
- The open-source authoring tools in it are either dormant (Idyll, Distill) or have turned towards data apps (Observable) [V/R].
- The live work in this genre is hand-built and takes weeks to months per piece [V].
- Observable and Quarto already make the *pictures* functions of real computation. They do not make the *prose claims* functions of a tested model [I].

---

## 3. Algorithm and system visualisers

| Product | Authoring model | Output | Interactivity | Verification story | Agent support | Status |
|---|---|---|---|---|---|---|
| **Python Tutor** | None. The user pastes code, it is **actually executed**, and the trace is drawn as frames and objects [V] | Hosted step-through | Step forward and back over a real execution | **Ground truth by construction:** every frame is a real execution state [I, from how it works] | Added an AI tutor in 2025 with a "Visualize Me" button on AI-generated code [V]. Publishes a guide for AI assistants on generating pre-rendered links [V] | 25M+ learners and 500M+ visualisations per UCSD (March 2026) [V] |
| **VisuAlgo** | Curated by Steven Halim (NUS) since 2011 [V] | Hosted animations, e-lecture slides | Play, rewind, speed, own inputs; built-in quiz generator and verifier [V] | Algorithms run on the user's input [I] | None | "Not a finished project", still being improved [V] |
| **Algorithm Visualizer** | Per-language *tracer* libraries that pull visualisation commands out of the algorithm code as it runs [V] | Hosted React app | Step, play | Visualisation is emitted by the running algorithm [I] | None | MIT, about 49.8k stars [V]. Last commit 2023-11-18 [R] (quiet) |

**Takeaways**
- This category already does the core Rayner move: *the picture is a function of a real execution state* [I].
- What it lacks is authored narrative, essay prose and portable offline output.
- Python Tutor is the closest correctness-by-construction peer, and it has already bolted an LLM tutor onto a trusted executor. That pattern ("LLM narrates, trusted engine computes") is the same bet Rayner makes [I].

---

## 4. Diagram-as-code with animation or stepping

| Product | Authoring model | Stepping / animation | Notes | Status |
|---|---|---|---|---|
| **Mermaid** | Text DSL; architecture diagrams added in v11.1.0 (still `architecture-beta`) [V] | **No native step-through** [V]. Third-party players exist: Mermaid Flow Player (`nextStep()`, sequence highlighting) [V], Mermaider.Animate [V] | Rayner captures Mermaid at build time | Last commit 2026-12-19 [R]. Flow Player last commit 2026-09-11 [R] |
| **D2 (Terrastruct)** | Text DSL with **layers, scenarios, steps** [V] | `animate-interval` packs boards into one animated SVG/GIF and can export webm/mp4 [V]. **Scenarios** are documented for "comparing independent failures on the same architecture" [V] | D2 *scenarios* are conceptually close to Rayner's reader "settings" (pre-built alternative scenarios) [I] | Last commit 2026-12-20 [R] |
| **Penrose (CMU)** | Domain / Substance / Style DSLs, optimisation-based layout [V] | Static | A research paper notes it can still produce a "(misleading) diagram" when layout is unsatisfiable [V] | Last commit 2026-11-05 [R] |
| **Excalidraw animate / Smart Presentation** | Hand-drawn canvas. `excalidraw-animate` animates a whole drawing; Smart Presentation (a fork) interpolates persistent elements between frames [V] | Frame-by-frame | Not part of standard Excalidraw [V] | dai-shi/excalidraw-animate last commit 2026-05-29 [R] |
| **Slidev Magic Move / reveal.js Auto-Animate** | Markdown slides. Shiki Magic Move animates code between blocks, tied to Slidev's click system [V]. reveal.js `data-auto-animate` matches elements across adjacent slides [V] | Click-stepped | A community Slidev magic-move *agent skill* exists [V] | Slidev last commit 2026-12-17 [R]. shiki-magic-move 2026-06-03 [R] |

**Takeaways**
- Stepping through a diagram is a commodity [I].
- D2 already ships named alternative "scenarios" over one diagram. Rayner's "settings" are not a new idea in principle. What is new is that each setting is a *recomputed model run* rather than a hand-drawn board [I].

---

## 5. AI-generated explainers and visual content (2025–2026)

### 5a. Chat assistants generating interactive visuals on demand

| Product | What it does | Persistence / output | Correctness claims | Date |
|---|---|---|---|---|
| **Claude: custom visuals in chat** (successor to the "Imagine with Claude" preview) | Inline HTML/SVG charts, diagrams and visualisations with hover and click; adjustable mid-conversation [V] | **Ephemeral by design**: not in the Artifacts panel. Persistent or embeddable needs an artifact [V] | None stated | Blog 2026-03-12; beta; web and desktop only; extended to Cowork on paid plans 2026-04-22 [V] |
| **Claude Artifacts / agent-built pages** | Simon Willison's "Interactive explanations" guide (2026-02-28) recommends agent-built animated explainers to pay down "cognitive debt"; "A good coding agent can produce these on demand" [V] | Single HTML pages | **The guide does not discuss checking that the animation matches the code** [V]. In his sorting-algorithms post (2026-03-11), GPT-5.4 judged Claude's "Timsort" "a simplified, Timsort-inspired adaptive mergesort" [V] | 2026 |
| **ChatGPT interactive learning visuals** | Interactive modules for 70+ core maths and science concepts; users tweak variables and equations [V] | In-chat | **No accuracy claims** in the announcement. The fixed topic list *suggests* curated modules, but OpenAI does not say [V/I] | 2026-03-10, all logged-in users [V] |
| **Gemini: Canvas, interactive images, Dynamic View (Generative UI)** | Interactive images let you tap a diagram region for an explanation panel (2025-11-20) [V]. Google Research "Generative UI" (2025-11-18): Gemini 3 Pro writes a custom HTML/CSS/JS page per prompt (Dynamic View; AI Mode). Human-expert sites were still preferred, "followed closely" by generative UI. Authors admit "occasional inaccuracies" and generation times of a minute or more [V] | Hosted | Preference evals, not correctness evals [V] | Nov 2025 onward |
| **Google Learn Your Way** | Turns textbook material into personalised interactive guides and quizzes. Randomised trial: about 9 points higher immediate test score than a PDF reader (77% vs 68%) [V] | Labs experiment | Source-grounded: transforms an existing textbook [V] | 2025-09-16 [V] |
| **NotebookLM Video Overviews** | Narrated slide videos from uploaded sources (2025-07-29); "Explainer" and "Brief" formats with Nano Banana illustration styles (Oct 2025) [V] | Video | Grounded in user's sources; no stated verification | 2025 [V] |

### 5b. Prompt-to-visual products

| Product | What it does | Notes |
|---|---|---|
| **Napkin AI** | Paste text, then pick from 30+ generated diagram types (flowcharts, mind maps, etc.) [V] | TechCrunch: on vague text it "grasps at straws", producing visuals "not grounded in that text" [V]. $10M seed (Aug 2024) [V] |
| **Gamma** | AI decks, docs and sites; Gamma 3.0 agent (Sep 2025) researches with citations [V] | $100M+ ARR, $2.1B valuation (Nov 2025) [V]. Static, presentational |
| **AI explainer-video makers** (Knowlify, ClipNova, Explainroo, etc.) | Prompt or docs in, narrated animated video out [V] | A 2026 search turned up **no** prompt-to-*interactive*-explainer startup [V, per search coverage] |

### 5c. Prompt/paper-to-Manim research and tools

| Project | Method | Findings | Status |
|---|---|---|---|
| **TheoremExplainAgent** (ACL 2025) | Planner agent plus coding agent writing Manim; TheoremExplainBench has 240 theorems and 5 metrics [V] | o3-mini: 93.8% success rate, overall score 0.77. Most videos had "minor visual layout problems". Failures from hallucinated Manim APIs and LaTeX errors [V] | Last commit 2025-07-26 [R] |
| **Code2Video** (NUS Show Lab, arXiv 2510.01174) | Planner, Coder, and a **Critic using a VLM with "visual anchor prompting"** to fix layout. TeachQuiz metric [V] | About 40% better than direct code generation [V] | NeurIPS 2025 workshop; ICML 2026 poster [V]. Last commit 2026-11-17 [R] |
| **Manimator** (arXiv 2507.14306) | Paper or prompt to Manim [V] | 0.845 on TheoremExplainBench [V] | — |
| **Generative Manim** | Prompt to Manim video using GPT-4o/Claude; README describes SFT/DPO/GRPO on 5,000+ validated prompt→code pairs [V] | — | Apache-2.0 [V]. Last commit 2026-09-17 [R] |
| **manim-generator (makefinks)** | Code-writer plus code-reviewer loop fed by execution logs [V] | — | MIT [V]. Last commit 2026-09-04 [R] |

### 5d. Agent skills that write explainer pages (Rayner's closest *form* competitor)

| Skill | What it does | Verification | Status |
|---|---|---|---|
| **ds-vibe/html-explainer** | Claude Skill that produces **one self-contained HTML file** (scrolling page or slide deck) with playable micro-demos, an optional review overlay and an "ask the page" chat dock [V] | Pre-flight checklist (contrast ≥4.5:1, viewBox padding, working demos); **headless-browser screenshots at desktop and mobile covering every interactive state**, checking for clipped or overlapping labels; fresh-eyes review by a sub-agent; **fact-check pass against cited sources** [V]. No model or oracle testing [V] | Last commit 2026-08-11 [R] |

### 5e. Research on correctness of LLM-generated explainers

- **EE-Eval** (NYU Shanghai, arXiv 2606.31012, 2026-06-30) [V]:
  - 2,497 LLM-generated HTML/JS explorable explanations across 127 algorithmic CS concepts and 6 models.
  - Each explanation is modelled as a finite-state machine of learner-controllable states.
  - FSM scores correlate with human interactivity ratings at r=0.728. A unit-test baseline scored r=−0.600.
  - The paper explicitly does **not** assess content correctness.
- **Generative UI** (Google, Nov 2025) acknowledges "occasional inaccuracies" and does not measure them [V].
- **Adjacent work** [V]:
  - Interactive explanation formats improved human verification of LLM reasoning: 85.6% vs 73.5% (arXiv 2510.22922).
  - Visual transparency increased *over*-trust in LLM answers (arXiv 2505.21512).
  - Dialogue-XAI work flags factual correctness as a major concern (CEUR-WS Vol-4061).
- **Gap** [I]: I found no 2025–2026 study that measures the *factual* accuracy of LLM-generated interactive explainers end to end. Rayner's own [premise study](https://github.com/adewale/rayner/blob/main/bench/premise/README.md) ("mostly right, errs on version-specific details") sits in that gap. It is public in this repository, but small, graded by models of one family and not peer-reviewed, which makes it anecdotal next to EE-Eval's scale.

---

## 6. Verification-adjacent ideas

| Idea / tool | What it ties together | Relevance to Rayner |
|---|---|---|
| **Rust doctests** | Doc-comment examples are compiled and run by `cargo test`. Pass means it compiles and runs without panicking; `should_panic`, `no_run`, `compile_fail` attributes [V] | Classic "the doc cannot drift from the code" pattern, for *code snippets*. Rayner applies it to *captions and pictures* [I] |
| **Python doctest / nbval** | nbval re-runs Jupyter notebooks and compares fresh outputs with the stored ones (`--nbval`, `--nbval-lax`, regex sanitisation) [V] | Closest existing analogue of Rayner's "recorded oracle" idea. nbval compares against *previous outputs of the same notebook*; Rayner compares the model against *recorded real-system output* [I]. nbval 0.11.0 (Mar 2024) [V]; last commit 2025-09-17 [R] |
| **Lean Verso / SubVerso** | Documentation where Lean code in the document is elaborated (checked) by Lean during the build; SubVerso supports multiple Lean versions [V] | The strongest form of "explanation claims are checked": a proof assistant checks them. Narrow domain [I]. Last commit 2026-12-19 [R] |
| **Quarto / Observable / Jupyter Book executed docs** | Figures and numbers in prose come from executed code [I] | Same "computed, not typed" principle for numbers in prose. No oracle against an external system [I] |
| **Property-based testing for visualisation** | Stegmaier et al., VisGap 2021: generate many parameter sets and check that rendering changes behave as expected (Inviwo CI) [V] | Prior art for Rayner's `check` (seek, motion, overlap, legibility checks) in spirit [I] |
| **Metamorphic testing of charts** ("Surfacing Visualization Mirages", McNutt et al. 2020) | Perturb data and spec to find charts whose apparent conclusions don't hold [V] | Prior art for checking that a *picture's message* survives perturbation. Rayner could borrow this for settings [I] |
| **Python Tutor** (see §3) | The picture *is* the execution trace [I] | Correctness by construction, no authoring |

---

## Analysis

All of this section is inference [I] unless a claim carries a citation from the sections above.

### Where Rayner is crowded

1. **Animation and stepping engines.**
   - Manim, Remotion, Canvas Commons, HyperFrames and manim-web are all better funded, more featureful or more widely used. Remotion and HyperFrames are already agent-first with official skills.
   - A step-addressable SVG player is a small differentiator. It is also **Lantern's** feature, not Rayner's: Lantern already has `?scene=&step=`, text forms and agent traces [V].
2. **Single-file HTML explainers written by agents.**
   - Frontier chat products now produce interactive explainers by default: Claude custom visuals, ChatGPT learning visuals, Gemini Dynamic View [V].
   - Open skills like `html-explainer` already ship:
     - a self-contained single HTML file
     - headless screenshot QA of every interactive state
     - overlap and clipping checks
     - contrast checks
     - a sub-agent reviewer
     - a fact-check pass [V]
   - Those items overlap heavily with Rayner's `check`, `review` and legibility work. **Rayner should not present "offline single-file page", "agent Skill", "legibility/overlap checks" or "independent review" as distinctive. They are table stakes in 2026.**
3. **Stepped diagram-as-code.**
   - D2 steps and scenarios, Slidev Magic Move and Mermaid players cover "step through a system diagram".
   - D2 *scenarios* are close to Rayner's "settings" in shape [V].
4. **Accessibility text and step links** are good practice, but they are inherited from Lantern's text form [V] and are not unique.

### Where Rayner is genuinely distinctive

1. **Claims computed from a model that is itself tested against an oracle from the real system** (recorded Express or Postgres output).
   - No product in §1, §2, §4 or §5 does this.
   - The nearest analogues come from other categories:
     - Python Tutor (picture = real execution, but no authored narrative)
     - nbval (outputs re-checked, but against themselves)
     - Rust doctests and Verso (code checked, not prose and pictures)
     - Observable and Quarto (figures computed from data, but no external oracle)
   - Rayner's combination of *authored narrative + captions computed from a model + model tested against recorded real-system behaviour + self-contained interactive output* appears to be unoccupied.
2. **It addresses the specific failure that 2026 AI explainers leave open.**
   - Every on-demand generator surveyed either makes no correctness claim or concedes "occasional inaccuracies" (Google) [V].
   - The leading evaluation paper deliberately excludes content correctness (EE-Eval) [V].
   - Willison's own showcase example produced a Timsort that another model judged to be only "Timsort-inspired" [V].
   - That is exactly the "mostly right, wrong on version-specific details" failure in Rayner's [premise study](https://github.com/adewale/rayner/blob/main/bench/premise/README.md).
3. **Settings as recomputed model runs.** This is unlike D2 scenarios, which are hand-drawn boards. A setting re-runs the model, so every alternative is as checked as the default. That is distinctive *only because of* point 1.

### Closest competitors, ranked

1. **On-demand agent generation (Claude Code + an explainer skill such as `html-explainer`)** is the real competitor for the *job*. It is zero-setup, good-looking and "mostly right".
2. **Python Tutor** is the conceptual competitor on correctness. It shows a trusted executor plus an LLM narrator, but only for small programs.
3. **Observable Framework / Quarto** compete for "computed documents".
4. **Lantern** is the closest on the engine, and the origin of the "ask the program" principle: its fidelity test replays scenes against reference programs. Rayner's divergence is a model kept beside each explainer and tested against a recorded or live system, captions and answers computed from it, and settings as re-runs of the model. The two have also diverged on authoring and rendering ([upstream](UPSTREAM.md#comparison-with-lantern-at-d65fd1d)).
5. **Remotion/HyperFrames + skills** compete if the audience is happy with video.

### What Rayner could borrow

- **From Python Tutor:** a trace-to-picture path, so an oracle recording renders directly as a step without a hand-written model. Also its pattern of letting AI assistants deep-link into a trusted visualiser [V]. A Rayner MCP or link contract could let chat assistants *cite* a checked explainer instead of generating an unchecked one.
- **From Code2Video:** a VLM critic with "visual anchor" prompting to fix layout [V]. This could complement Rayner's geometric `check`.
- **From EE-Eval:** model each explainer as an FSM of reader-reachable states (steps × settings) and score coverage. Rayner's bounded settings (max 64) make this tractable.
- **From metamorphic testing (McNutt et al.):** check that a caption's claim still holds under small perturbations of the setting.
- **From nbval and Rust doctests:** familiar names and ergonomics (`--lax`, sanitisers for volatile oracle output, `should_fail` style expectations), so Rayner reads as a known idea.
- **From html-explainer:** screenshot QA of every interactive state at desktop and phone widths, plus explicit "settled vs uncertain" labelling [V].
- **From D2:** scenario vocabulary and animated-SVG export, for embedding a step sequence where JS is not allowed.

### What the threat from on-demand AI generation really is

- **The threat is real for the median use.** Readers who want an intuition ("how does a spiral word cloud work?") get one in a minute from Claude, ChatGPT or Gemini, and it now renders inline [V].
  - For throwaway, personal, one-reader explanations, Rayner's authoring cost will lose.
  - Rayner should concede that use case explicitly rather than compete on it.
- **The threat is weak where an explanation is published, reused and must stay true.** Examples: documentation for a specific library version, onboarding to a real system, incident write-ups, teaching material that many readers trust.
  - Generated explainers carry no evidence of correctness. EE-Eval and Generative UI measure interactivity and preference, not truth [V].
  - Visual polish *increases* over-trust (arXiv 2505.21512) [V].
  - A checked, versioned artefact whose captions fail the build when the real system changes is something on-demand generation cannot offer by construction.
- **Agents are an author for Rayner, not only a rival.** The sustainable position is "the format and harness an agent uses when the explanation has to be right":
  - The agent writes the model, narrative and pictures.
  - Rayner's oracle tests and `check` make the agent's output trustworthy and durable.
- **Positioning risk.** If Rayner leads with the animation engine, player, offline HTML or skill, it looks like a weaker Remotion or a heavier `html-explainer`. If it leads with "explanations whose claims are tested against the real system", it has no direct peer in this survey.
- **Evidence gap.** Rayner's correctness claim rests on its own [premise study](https://github.com/adewale/rayner/blob/main/bench/premise/README.md): a few topics, one author of the method-only pages, and model graders from one family. A small, reproducible comparison would make the claim far more persuasive: the same topics, unaided agent vs agent + Rayner method, scoring version-specific factual errors. EE-Eval's dataset and FSM approach are a ready template.

### Honesty notes on overlap with claimed distinctives

| Rayner feature | Already done elsewhere? |
|---|---|
| Step links (`?step=`) | Yes. Lantern `?scene=&step=` [V]; Python Tutor and VisuAlgo stepping |
| Text descriptions for accessibility and agents | Yes. Lantern text form and structured trace [V] |
| Pre-built alternative scenarios | Partly. D2 scenarios [V] (hand-drawn, not model-computed) |
| Agent Skill for authoring | Yes. Remotion, HyperFrames, manim-web, html-explainer, Slidev community skill [V] |
| Overlap and legibility checks | Yes. html-explainer screenshot QA [V]; Code2Video VLM critic [V]; property-based testing for visualisation (2021) [V] |
| Independent review pass | Yes. html-explainer sub-agent review [V] |
| Offline self-contained HTML | Yes. html-explainer [V]; Distill and Idyll-style static output |
| Essay mode plus figures | Yes. Distill, Idyll, MDX essays |
| **Model tested against recorded real-system oracle, captions computed from it** | **Not found in any surveyed peer** |

---

## Sources

**Animation engines**
- https://docs.manim.community/en/stable/changelog/0.19.0-changelog.html
- https://zenodo.org/records/18798027
- https://github.com/3b1b/manim
- https://github.com/motion-canvas/motion-canvas
- https://slama.dev/motion-canvas/camera-and-shaders/
- https://github.com/canvas-commons/canvas-commons
- https://github.com/hhenrichsen/canvas-commons
- https://www.remotion.dev/docs/license/faq
- https://remocn.dev/docs/guides/claude-code-video-skills
- https://demoeditor.com/articles/remotion-claude-code-launch-video
- https://github.com/heygen-com/hyperframes
- https://dev.to/andrew-ooo/hyperframes-review-heygens-html-to-video-for-ai-agents-170i
- https://github.com/maloyan/manim-web
- https://hn.svelte.dev/item/47155375
- https://github.com/ivarvong/lantern

**Explorable documents**
- https://github.com/idyll-lang/idyll
- https://distill.pub/guide/
- https://distill.pub/2021/distill-hiatus/
- https://github.com/observablehq/framework
- https://observablehq.com/notebook-kit/
- https://macwright.com/2025/07/31/observable-notebooks-2
- https://quarto.org/docs/interactive/ojs/ojs-cells.html
- https://forum.posit.co/t/observable-js-in-stand-along-html-document/171234
- https://simblob.blogspot.com/2018/02/how-i-implement-my-interactive-diagrams.html
- https://www.redblobgames.com/making-of/diagram-structure/
- https://samwho.dev/
- https://explorabl.es/
- https://ncase.me/nutshell/
- https://amplify.com/news/amplify-acquires-k-12-mathematics-education-innovator-mathigon/
- https://polypad.amplify.com/faqs

**Visualisers**
- https://pythontutor.com/for-ai-assistants.html
- https://today.ucsd.edu/story/a-uc-san-diego-tool-teaching-code-to-25-million-is-even-more-critical-in-age-of-ai
- https://visualgo.net/
- https://www.comp.nus.edu.sg/features/2020stevenhalim
- https://github.com/algorithm-visualizer/algorithm-visualizer

**Diagram-as-code**
- https://mermaid.js.org/syntax/architecture
- https://jagreehal.github.io/mermaid-flow-player/features/
- https://www.nuget.org/packages/Mermaider.Animate/
- https://d2lang.com/blog/animation/
- https://man.archlinux.org/man/d2.1.en
- https://penrose.cs.cmu.edu/docs/ref/
- https://arxiv.org/pdf/2412.03310
- https://www.npmjs.com/package/excalidraw-animate
- https://dev.to/justin3go/how-to-create-excalidraw-animations-with-excalidraw-smart-presentation-3n16
- https://sli.dev/features/shiki-magic-move
- https://revealjs.com/auto-animate

**AI-generated explainers**
- https://claude.com/blog/claude-builds-visuals
- https://support.claude.com/en/articles/13979539-custom-visuals-in-chat-and-cowork
- https://thenewstack.io/anthropics-claude-interactive-visualizations/
- https://simonwillison.net/guides/agentic-engineering-patterns/interactive-explanations/
- https://simonwillison.net/2026/Mar/11/sorting-algorithms/
- https://simonwillison.net/tags/explorables/
- https://openai.com/index/new-ways-to-learn-math-and-science-in-chatgpt/
- https://techcrunch.com/2026/03/10/chatgpt-can-now-create-interactive-visuals-to-help-you-understand-math-and-science-concepts
- https://blog.google/products-and-platforms/products/education/gemini-interactive-images/
- https://research.google/blog/generative-ui-a-rich-custom-visual-interactive-user-experience-for-any-prompt/
- https://research.google/blog/learn-your-way-reimagining-textbooks-with-generative-ai/
- https://arxiv.org/html/2509.13348v1
- https://blog.google/technology/google-labs/notebooklm-video-overviews-studio-upgrades/
- https://blog.google/technology/google-labs/video-overviews-nano-banana/
- https://techcrunch.com/2024/08/07/napkin-turns-text-into-visuals-with-a-bit-of-generative-ai
- https://www.businesswire.com/news/home/20251110805751/en
- https://www.clueso.io/blog/best-ai-animated-explainer-video-makers
- https://themenonlab.blog/blog/explainroo-ai-agent-explainer-videos-javascript
- https://arxiv.org/abs/2502.19400
- https://tiger-ai-lab.github.io/TheoremExplainAgent
- https://arxiv.org/abs/2510.01174
- https://arxiv.org/pdf/2507.14306
- https://raw.githubusercontent.com/marcelo-earth/generative-manim/main/README.md
- https://awesome.ecosyste.ms/projects/github.com%2Fmakefinks%2Fmanim-generator
- https://raw.githubusercontent.com/ds-vibe/html-explainer/main/SKILL.md
- https://arxiv.org/html/2606.31012v1
- https://arxiv.org/html/2510.22922v4
- https://arxiv.org/pdf/2505.21512
- https://ceur-ws.org/Vol-4061/paper1.pdf

**Verification-adjacent**
- https://doc.rust-lang.org/rustdoc/write-documentation/documentation-tests.html
- https://pypi.org/project/nbval/
- https://arxiv.org/abs/2001.04808v1
- https://verso.lean-lang.org/doc/latest
- https://github.com/leanprover/subverso
- https://dx.doi.org/10.2312/visgap.20211087
- https://arxiv.org/pdf/2001.02316

**Last-commit dates** marked [R] come from shallow clones of the public GitHub repos named above, made on 2026-12-20.

**Not verified**
- `excalidraw/excalidraw-animate`: clone failed; the active repo found was `dai-shi/excalidraw-animate`.
- Explorabl.es activity.
- Mathigon Polypad's 2026 update, which was mentioned only by a secondary source.
