# How little player can tell the story?

Run `node bench/subtraction/build.mjs` then `node bench/subtraction/check.mjs` from the checkout. Open `out/subtraction/editions/index.html` locally. These are experimental short editions using the original tested model functions. The production player stays separate.

The experiment uses an ordinary function for each narrative. It calls a local callback with a heading, paragraph and drawing function. An optional duration lets the player supply a fraction of the transition. There are no event handlers in the stories, no choices for the reader to submit and no list of permitted interactions to author. There is also no new Rayner export.

| Story | Stops, original → short | What the smaller edition shows | Cost of the cut |
| --- | --- | --- | --- |
| Hanoi | 4 → 4 | The smaller tower waits intact while the big disk crosses. | A three-move passage can slip by. The state graph and four-disk comparison are gone. |
| Reservoir sampling | 14 → 5 | Every box is an equally likely history. Count the six wins apiece, then cancel N − 1. | The table grows factorially. Stop at four callers and use the proof. No second broadcast or larger reservoir. |
| Manhattanhenge | 16 → 3 | A fixed street frames four minutes of Sun motion. Changing to one dot per evening makes the two crossings legible. | The drawing simplifies the skyline. No globe, skyline comparison, alternate city or frame seeking. |
| WebSocket | 4 → 3 | A silent return leaves the message count unchanged. | This is one client and one test server. It omits the transition chart, source excerpt and second scenario. |
| Pythagoras | 7 → 3 | An unmoving reference makes the two slides a proof by subtraction. | No different leg lengths, construction detail or scrubbing. |

The five stories share a player, SVG primitives and a builder. They also inherit the repository models. The sketches still hand-code trajectories, geometry, visual correspondence and accessible descriptions. They use position numbers for links, which move when the story is edited. Their small files omit the general renderer, font machinery, embedding protocol, evidence trace, comparison tools and other production responsibilities. Their size is no estimate of a possible production bundle.

**Keep a stop as a place to think.** Back and Next should cross a change in the argument. When a passage contains several moves or a continuously varying quantity, let readers drag through the same passage. Give equivalent meaning to a keyboard seek. Preserve named links. Playing a different set of model events belongs in a model test. No operation in the narrative should have to implement a miniature playback system.

**Use the visual review as an editing brief.** The TSV records one recommendation for each sampled picture. Preserve, refine and recompose are judgements about composition at that moment. They do not measure teaching quality. Try each change by drawing two stills before adding motion. A larger version of the same diagram may be worse than a different diagram.
