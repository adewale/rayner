# Rayner

Rayner makes step-by-step explanations of how a system works, drawn from a model you can test, and shows readers what it was checked against. Readers step through the story, change a setting to see what differs, or read the whole thing as an essay.

You write the model and the story in TypeScript. Rayner draws each step from the model’s state and animates the change between steps. It records the values on screen, so a test can compare them with the real system or a recording of it. The result is one interactive HTML page, with no runtime network requests.

[![The Python dict explainer, played through its four steps. Deleting apple by emptying slot 0 makes the lookup for key 8 fail with KeyError. A marker, D, in slot 0 lets the lookup move on to slot 1 and find pear. Switching the setting to key 16 follows slots 0, 1 and 6 to plum. Key 24 stops at slot 7, which has never been used.](https://raw.githubusercontent.com/adewale/rayner/main/docs/images/python-dict-steps.gif)](https://oshineye.dev/projects/rayner/python-dict)

**Why does Python leave a marker when you delete a dictionary entry?** Without it, a search for key 8 would stop at slot 0 and miss the pear in slot 1. [Step through the lookup](https://oshineye.dev/projects/rayner/python-dict), switch to key 16, or [read it as an essay](https://oshineye.dev/projects/rayner/python-dict?mode=essay). [Its test](https://github.com/adewale/rayner/blob/main/scenes/explainers/python-dict/model.test.ts) compares the model with CPython’s actual storage.

[Browse the explainers](https://oshineye.dev/projects/rayner/). Each card says what that explainer was checked against.

## Who it’s for

People who publish an explanation that others will rely on and can’t check for themselves: documentation for one version of a system, teaching material, the write-up after an incident. The explainers in this repository were written by a coding agent and reviewed by a person. Rayner gives the agent [a Skill](skills/rayner-explainers/SKILL.md) to follow and holds its work to a model you can test.

What that adds to a page an agent would write unaided:

- **Numbers from a model, not from memory.** Each value on screen comes from the model, and a test compares the model with the real system or a recording of it. Answering from memory, a model said `mkfs.ext4` gives a 1 GiB filesystem a 64 MiB journal. The recorded run behind [the ext4 explainer](https://oshineye.dev/projects/rayner/ext4-space) says 32 MiB ([study](https://github.com/adewale/rayner/blob/main/bench/premise/README.md#round-2-topics-models-get-wrong)).
- **Tests that keep running.** A nightly random comparison with `git apply` found a patch that our own [unified diff](https://oshineye.dev/projects/rayner/unified-diff) model placed differently from Git, and the model was corrected ([record](https://github.com/adewale/rayner/blob/main/docs/TESTING.md#triage-a-failed-random-campaign)).
- **A page that works for every reader.** A link to each step, settings that recompute the whole story, close-ups on a phone, a keyboard path and a description of every picture in words, in one HTML file.
- **A label for the evidence.** Each page says what it was checked against and how: run live, recorded, read from a specification, or nothing external.

For a page you will read once, [ask a coding agent](FAQ.md#why-not-ask-a-coding-agent-for-an-explainer). If one picture already tells the story, publish the picture. [Peers](https://github.com/adewale/rayner/blob/main/docs/PEERS.md) compares Rayner with other tools, and [limits](#limits) says what no check establishes.

## Quick start

You need Node 24 or later on Ubuntu or macOS. Rayner 0.2.0, which this page describes, may not be on npm yet, so start from a clone. The last command opens a finished explainer, the Tower of Hanoi, at the address it prints.

```sh
git clone https://github.com/adewale/rayner
cd rayner
npm ci
npm run rayner -- preview scenes/tutorial/hanoi
```

Stop it with Ctrl+C and make one of your own. `init` writes a small working explainer: a model, its test and a story.

```sh
npm run rayner -- init leap-year
npm run rayner -- preview leap-year --watch
```

Was 1900 a leap year? Step forward to find out, then switch **Year**. Now open `leap-year/scene.ts`, add `'2100'` to the years and save: a fifth case appears, with its own answer. When it says what you want, check it and save the page. This step needs [Chromium](docs/REFERENCE.md#finding-chromium).

```sh
npm run rayner -- review leap-year --out public/leap-year.html
```

Open `public/leap-year.html` offline or [embed it](docs/PUBLISHING.md). [The tutorial](docs/TUTORIAL.md) builds this same explainer from a blank folder, so you can do it for a subject of your own.

| Command | What it does |
| --- | --- |
| `init` | Writes a working explainer to edit. `init --diagram` starts from a Mermaid state diagram, `init --machine` from a state machine and `init --blank` from an empty explainer. |
| `preview --watch` | Shows the page and rebuilds it as you edit. |
| `check` | Type-checks the scene, runs the model’s tests and checks every scenario’s pictures, in Node. |
| `see` | Prints one step as text, for you or an agent. |
| `review` | Runs `check`, builds the page and opens every step in Chromium at phone and desktop widths. |

<details>
<summary>Install Rayner in a separate project</summary>

Check `npm view rayner versions` first. Until it lists 0.2.0, build the package from a clone. Run these commands from the directory containing the `rayner` checkout.

```sh
(cd rayner && npm ci && npm pack)
mkdir my-rayner && cd my-rayner
npm init -y
npm pkg set type=module
npm install --save-dev ../rayner/rayner-0.2.0.tgz
```

Once npm lists 0.2.0, replace the last line with `npm install --save-dev rayner@0.2.0`. In that project, start with `npx rayner init leap-year`, and use `npx rayner` wherever these guides use `npm run rayner --`.

</details>

## With a coding agent

Tell your agent to read the [authoring Skill](skills/rayner-explainers/SKILL.md) and follow it. In an installed project the file is `node_modules/rayner/skills/rayner-explainers/SKILL.md`. Leave it where it is, because its links to the guides are relative to it. To have the agent find it unprompted, add one line to the project’s instructions, such as `CLAUDE.md` or `AGENTS.md`:

```text
To write or change a Rayner explainer, first read node_modules/rayner/skills/rayner-explainers/SKILL.md and follow it.
```

Then ask for an explainer by its question and the setting you want: “Use the Rayner skill to explain why exponential backoff needs jitter. Let readers switch between no jitter and full jitter.” The agent writes the model, its test against a source, the story and the page. You review the captions and the contact sheet, since [no check reads them for you](#limits).

## Limits

**Passing the checks does not make an explanation true.** Rayner compares the pictures with the model, and your test compares the model with the system.

- **No check reads the captions for you,** or knows whether the explanation teaches well. A false sentence beside a correct picture passes. Read the captions yourself, with the model’s output beside them.
- **The evidence varies.** Some tests run the real system. Some compare the model with a recording, which can go out of date without failing. Some models follow a specification, and a few have no outside check at all. Every page says which, under **Sources**.
- **The engine has not been shown to teach better.** In [our study](https://github.com/adewale/rayner/blob/main/bench/premise/README.md), plainer pages made from the same tested models were just as accurate. It did not measure learning.
- **You write TypeScript.** There is no visual editor, and authoring on Windows isn’t supported.

[Checks and what each one establishes](docs/REFERENCE.md#checks) has the detail.

## Diagrams

Name a Mermaid diagram in the explainer and draw it from the model’s state:

```ts
export default explain({
  diagrams: { breaker: 'stateDiagram-v2\n  Closed --> Open: trips\n  Open --> HalfOpen: timeout over' },
  model: () => ({ phase: 'Closed' }),
  draw: (state, drawing) => ({ states: drawing.diagram('breaker', { marks: [state.phase] }) }),
  narrative(say) { /* each step changes the model, and the marked state follows */ },
});
```

`rayner init --diagram breaker` writes a complete example. [Agentic Mermaid](https://github.com/adewale/agentic-mermaid), a sister project, lays the diagrams out. Each project works without the other: diagrams are an [optional add-on](docs/REFERENCE.md#add-ons), captured when you build, so a page carries no diagram renderer. [Diagrams in a step](docs/REFERENCE.md#a-diagram-in-a-step) has the detail.

## Read next

- [Tutorial](docs/TUTORIAL.md): a first explainer from a blank folder, in about half an hour.
- [How Rayner works](docs/OVERVIEW.md): the model, the story and the pictures, with worked cases.
- [Writing your own explainer](docs/WRITING.md): a second one, with a drawn picture, from a blank file to a reviewed page.
- [Reference](docs/REFERENCE.md), [testing reference](docs/TESTING-REFERENCE.md) and [FAQ](FAQ.md).
- [Publishing](docs/PUBLISHING.md): embedding, collections, headers and the page's controls.
- [Authoring skill](skills/rayner-explainers/SKILL.md): the instructions to give a coding agent.
- [Studies](https://github.com/adewale/rayner/blob/main/bench/README.md): what we measured, including where Rayner lost.

## Contributing

Run `npm run check` and `npm test`. See [testing](https://github.com/adewale/rayner/blob/main/docs/TESTING.md) for browser and catalog checks, [the engine map](https://github.com/adewale/rayner/blob/main/docs/ENGINE.md) for design decisions, [extending Rayner](docs/EXTENDING.md) and [releasing](https://github.com/adewale/rayner/blob/main/docs/RELEASING.md). [Report a problem](https://github.com/adewale/rayner/issues) with the step link and viewport.

## License and attribution

Rayner is [MIT](LICENSE), maintained by [Ade Oshineye](https://github.com/adewale). It is a hard fork of Ivar Vong’s [Lantern](https://github.com/ivarvong/lantern) from `2c7bad5` and no longer tracks it ([the two compared](https://github.com/adewale/rayner/blob/main/docs/UPSTREAM.md#comparison-with-lantern-at-d65fd1d)). Lantern does not endorse this fork. Embedded font and glyph notices ship in `vendor/licenses/`.
