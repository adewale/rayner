# Rayner

Rayner is for connecting explanations to executable, testable accounts of reality. Give readers a question they can investigate.

Test a TypeScript model against the system you’re explaining. Rayner draws its state and animates what changes. Readers can follow the story, try their own moves and share the moment that surprised them. The result is one HTML page of steps and a transcript, with no runtime network requests.

**Why does Python leave a marker when you delete a dictionary entry?** If slot 0 looked empty, a search for key 8 would stop there and miss the pear in slot 1. The marker tells the search to keep going. [Try the lookup](https://oshineye.dev/projects/rayner/python-dict) and switch to key 16. The [model test](https://github.com/adewale/rayner/blob/main/scenes/explainers/python-dict/model.test.ts) compares the model with CPython’s actual storage.

[![Step 3 of the Python dict explainer: slot 0 holds D, the deleted marker, so the lookup for key 8 moves on to slot 1 and finds pear. A setting switches the lookup to key 16, and the step list and caption sit beside and below the picture.](https://raw.githubusercontent.com/adewale/rayner/main/docs/images/python-dict-marker.png)](https://oshineye.dev/projects/rayner/python-dict)

Stop and think. Go back a step. Inspect the state. Copy a link to the moment a lookup goes wrong and ask a colleague or an agent why. Readers can use the keyboard, reduce motion or read the transcript. [Browse the explainers](https://oshineye.dev/projects/rayner/).

## Quick start

With Node 24 or later on Ubuntu or macOS, start in a fresh checkout.

```sh
git clone https://github.com/adewale/rayner
cd rayner
npm ci
npm run rayner -- init sort
npm run rayner -- preview sort --watch
```

Open the URL printed by `preview`. Where will 10 land when JavaScript sorts `[10, 9, 1]`? Make a prediction, step forward, then change the comparison function. The same numbers come out in a different order.

**State → operation → new state → observable difference.** In [the starter](scenes/tutorial/sort/scene.ts), the model computes `result`. A step gives Rayner the values to show. Each field becomes a labelled row in the picture and its text description. The input stays in place as the keys and result appear.

```ts
state: { Input, Keys, Result: result.join(', ') },
```

Try editing the caption in `sort/scene.ts` while looking at the result. Save the file and the preview returns to the same step and comparison. Stop the preview with Ctrl+C. This command runs the model test, checks the pictures, opens the page at phone and desktop widths in [Chromium](docs/REFERENCE.md#finding-chromium) and saves the exact page it reviewed.

```sh
npm run rayner -- review sort --out public/sort.html
```

Open `public/sort.html` directly or [embed it in your site](docs/PUBLISHING.md). [Edit the example](docs/TUTORIAL.md) to see which mistakes the tests catch.

<details>
<summary>Install Rayner in a separate project</summary>

These guides describe 0.2.0. Check `npm view rayner versions` before using the registry. Until it lists 0.2.0, build the package from a clone. Run these commands from the directory containing the `rayner` checkout.

```sh
(cd rayner && npm ci && npm pack)
mkdir my-rayner && cd my-rayner
npm init -y
npm pkg set type=module
npm install --save-dev ../rayner/rayner-0.2.0.tgz
```

In that project use `npx rayner` wherever the checkout uses `npm run rayner --`.

</details>

## Start with what you have

| Starting point | What to show | Example |
| --- | --- | --- |
| A function and example inputs | Predict the result. Change one argument and compare. | [JavaScript sorting](scenes/tutorial/sort) |
| A recorded execution trace | Pick the events that explain the outcome. Check the model against the recording. | [A burst of requests](https://github.com/adewale/rayner/blob/main/scenes/explainers/token-bucket/fixtures/token-bucket-xtime.json) and [the rate limiter](https://github.com/adewale/rayner/tree/main/scenes/explainers/token-bucket) |
| A Mermaid diagram and a sequence of changes | Follow one message at a time through the [captured diagram](docs/REFERENCE.md#diagrams). | [OAuth with PKCE](https://github.com/adewale/rayner/tree/main/scenes/explainers/oauth-pkce) |
| A before-and-after code diff | Show the edit and trace the same request on both paths. | [A cache changes the request path](https://github.com/adewale/rayner/tree/main/scenes/explainers/mr-cache) |

## What can a reader do?

Watch a story one beat at a time. Predict the next result. Inspect the state. Change a condition and compare outcomes. In [Latest Search](https://oshineye.dev/projects/rayner/latest-search), can you get the **right final result** and still show a stale answer along the way? [Construct a counterexample](docs/DOMAIN-MODEL.md#a-difference-you-can-investigate), share the moment it happens and explain it to someone else.

The progress bar follows one route. The model can loop, revisit a state or have several things in flight. In [Hanoi](scenes/tutorial/hanoi/scene.ts), `s.view(drawTower, 'center')` keeps the [picture](docs/VIEWS.md) centred as disks move. The same rule decides which moves are legal during the demonstration and when you play. Animate changes together when readers need to see their relationship. [From a card to an animated model](docs/DOMAIN-MODEL.md) shows how to choose the simplest useful picture.

## How are you working?

| Author | Start small | Widen the check |
| --- | --- | --- |
| On your own | Edit one input in [the starter](docs/TUTORIAL.md) and watch the result. | Change the rule and run its test. Follow [the writing guide](docs/WRITING.md) when you need custom motion. |
| With an AI assistant | Give it a failing example or a copied player link. Ask it to reproduce the result and find a case where the explanation fails. | Inspect the proposed change together at that moment, then try a second case. |
| An agent working independently | Use the [authoring Skill](skills/rayner-explainers/SKILL.md). Run the model against independent evidence, then inspect one step as JSON. | Check all scenarios, review the served page and report the evidence and its limits. |

Everyone edits the same files. [Choose a check to match your edit](docs/DOMAIN-MODEL.md#iterate-on-one-question).

## What can I trust?

The model test asks whether the program agrees with an independent source. The picture check asks whether drawing the recorded state again gives the same result. Browser review checks what readers can see and operate. A consistent picture can still illustrate a mistaken model or sit beside a misleading caption.

The Sources section tells readers what the author ran, recorded or read, or whether the model has only its own tests. That statement comes from the author. [Checks and limits](docs/REFERENCE.md#checks) explain what Rayner verifies, including [bounded exploration](docs/MACHINES.md#what-check-does-with-a-machine). Our [comparison with simpler pages](https://github.com/adewale/rayner/blob/main/bench/premise/README.md) found the same factual benefit when they used the same models and evidence. It did not measure learning.

To investigate a reader’s link locally, pass it to `see`. Append `--json` for an agent. Compare the same revision of the explainer.

```sh
npm run rayner -- see sort --link '?order=numeric&step=result'
```

[Write your own explainer](docs/WRITING.md) · [Agent guide](skills/rayner-explainers/SKILL.md) · [FAQ](FAQ.md) · [Reference](docs/REFERENCE.md) · [Extend Rayner](docs/EXTENDING.md)

## Contributing

Run `npm run check` and `npm test`. See [testing](docs/TESTING.md) for browser and catalog checks, [the engine map](docs/ENGINE.md) for design decisions and [releasing](docs/RELEASING.md) for publishing. [Report a problem](https://github.com/adewale/rayner/issues) with the step link and viewport.

## License and attribution

Rayner is [MIT](LICENSE), maintained by [Ade Oshineye](https://github.com/adewale), and forked from Ivar Vong’s [Lantern](https://github.com/ivarvong/lantern) at `2c7bad5`. [Upstream](docs/UPSTREAM.md) records the engine changes. Embedded font and glyph notices ship in `vendor/licenses/`. Neither Lantern nor Agentic Mermaid endorses this fork.
