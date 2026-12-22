# Rayner

Rayner makes step-by-step explanations of how a system works, drawn from a model you can test, and shows readers what it was checked against. Readers step through the story, change a setting to see what differs, or read the whole thing as an essay.

You write the model and the story in TypeScript. Rayner draws each step from the model’s state and animates the change between steps. It records the values on screen, so a test can compare them with the real system or a recording of it. The result is one interactive HTML page, with no runtime network requests.

**Why does Python leave a marker when you delete a dictionary entry?** Without it, a search for key 8 would stop at slot 0 and miss the pear in slot 1. [Step through the lookup](https://oshineye.dev/projects/rayner/python-dict), switch to key 16, or [read it as an essay](https://oshineye.dev/projects/rayner/python-dict?mode=essay). [Its test](https://github.com/adewale/rayner/blob/main/scenes/explainers/python-dict/model.test.ts) compares the model with CPython’s actual storage.

[![Step 3 of the Python dict explainer: slot 0 holds D, the deleted marker, so the lookup for key 8 moves on to slot 1 and finds pear. A setting switches the lookup to key 16, and the step list and caption sit beside and below the picture.](https://raw.githubusercontent.com/adewale/rayner/main/docs/images/python-dict-marker.png)](https://oshineye.dev/projects/rayner/python-dict)

[Browse the explainers](https://oshineye.dev/projects/rayner/). Each card says what that explainer was checked against.

**Passing the checks does not make an explanation true.** Rayner compares the pictures with the model, and your test compares the model with the system. Nothing reads the captions for you: a false sentence beside a correct picture passes. [More limits](#limits).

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
npm run rayner -- init sort
npm run rayner -- preview sort --watch
```

Where will 10 land when JavaScript sorts `[10, 9, 1]`? Step forward to find out, then change **Compare function**. Now edit the input in `sort/model.ts` and save: the question, the answer and the pictures follow. When it says what you want, check it and save the page. This step needs [Chromium](docs/REFERENCE.md#finding-chromium).

```sh
npm run rayner -- review sort --out public/sort.html
```

Open `public/sort.html` offline or [embed it](docs/PUBLISHING.md). [The tutorial](docs/TUTORIAL.md) continues from here.

| Command | What it does |
| --- | --- |
| `init` | Writes a working explainer to edit. `init --blank` writes an empty one. |
| `preview --watch` | Shows the page and rebuilds it as you edit. |
| `check` | Runs the model’s tests and checks every scenario’s pictures, in Node. |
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

Once npm lists 0.2.0, replace the last line with `npm install --save-dev rayner@0.2.0`. In that project, start with `npx rayner init sort`, and use `npx rayner` wherever these guides use `npm run rayner --`.

</details>

## When to use it

Use Rayner when people who can’t check an explanation will rely on it, and especially when it describes one version of a system. For a page you will read once, [ask a coding agent](FAQ.md#why-not-ask-a-coding-agent-for-an-explainer). If one picture already tells the story, publish the picture. [Peers](https://github.com/adewale/rayner/blob/main/docs/PEERS.md) compares Rayner with other tools.

## Limits

- **No check knows whether a caption is true,** or whether the explanation teaches well. Read the captions yourself, with the model’s output beside them.
- **The evidence varies.** Some tests run the real system. Some compare the model with a recording, which can go out of date without failing. Some models follow a specification, and a few have no outside check at all. Every page says which, under **Sources**.
- **The engine has not been shown to teach better.** In [our study](https://github.com/adewale/rayner/blob/main/bench/premise/README.md), plainer pages made from the same tested models were just as accurate. It did not measure learning.
- **You write TypeScript.** There is no visual editor, and authoring on Windows isn’t supported.

[Checks and what each one establishes](docs/REFERENCE.md#checks) has the detail.

## Diagrams

[Agentic Mermaid](https://github.com/adewale/agentic-mermaid), a sister project, draws the diagrams. Rayner uses them as steps in an explanation. Each works without the other. Diagrams are an [optional add-on](docs/REFERENCE.md#add-ons), captured when you build, so a page carries no diagram renderer.

## Read next

- [Tutorial](docs/TUTORIAL.md): change the starter and see what its tests catch.
- [How Rayner works](docs/OVERVIEW.md): the model, the story and the pictures, with worked cases.
- [Writing your own explainer](docs/WRITING.md): one subject from a blank file to a reviewed page.
- [Reference](docs/REFERENCE.md) and [FAQ](FAQ.md).
- [Publishing](docs/PUBLISHING.md): headers, embedding and collections.
- [Authoring skill](skills/rayner-explainers/SKILL.md): the instructions to give a coding agent.
- [Studies](https://github.com/adewale/rayner/blob/main/bench/README.md): what we measured, including where Rayner lost.

## Contributing

Run `npm run check` and `npm test`. See [testing](docs/TESTING.md) for browser and catalog checks, [the engine map](docs/ENGINE.md) for design decisions, [extending Rayner](docs/EXTENDING.md) and [releasing](https://github.com/adewale/rayner/blob/main/docs/RELEASING.md). [Report a problem](https://github.com/adewale/rayner/issues) with the step link and viewport.

## License and attribution

Rayner is [MIT](LICENSE), maintained by [Ade Oshineye](https://github.com/adewale). It is a hard fork of Ivar Vong’s [Lantern](https://github.com/ivarvong/lantern) from `2c7bad5` and no longer tracks it ([the two compared](https://github.com/adewale/rayner/blob/main/docs/UPSTREAM.md#comparison-with-lantern-at-d65fd1d)). Lantern does not endorse this fork. Embedded font and glyph notices ship in `vendor/licenses/`.
