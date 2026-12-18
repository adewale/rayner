# Start with a difference someone could explain

Suppose a cache can keep three letters. After A B C D, one policy has thrown away A and another has thrown away C. If A returns, the second policy looks clever. Replay just the last request with C and the first policy looks clever. Nothing in the first four requests settles which rule is better.

[Read the four stops](next-request/scene.ts) · [Test the reading](next-request/model.test.ts) · [See the cache rules](../../scenes/tutorial/lru-mru/model.ts) · [Compare the longer tutorial](../../scenes/tutorial/lru-mru/scene.ts)

From the repository root, run `node tools/explain.ts review bench/rethink/next-request/scene.ts` to build the study and check it at two widths. The study imports one Rayner value, `explain`. The named facts returned by `contents` give the table its labels, its description and correspondence between states. Scrubbing back to the fourth request needs no undo function.

## What changed across the collection

Each subject below has a short argument and two alternative treatments. The notes use published sources, model evidence and the earlier [Lantern and plain web studies](../three-ways/README.md). They distinguish a conceptual sketch from a working alternative. We did not rebuild both comparison implementations for every subject in this pass.

| Studies | Count | A decision that changed |
| --- | ---: | --- |
| [Nature, probability and patterns](nature.md) | 10 | Let yesterday’s noons remain visible in the analemma comparison. In Seasons, make the annual curve as accessible as the January measurements. |
| [State, language and tools](tools.md) | 13 | Show the byte boundary that cuts a character in two. Compare ink and advance against actual measurements. |
| [Systems and algorithms](systems.md) | 13 | Distinguish the order in which search requests start from the order in which replies land. Show what the page actually published. |
| [Identity and access](identity.md) | 12 | Follow a single request through the checks that permit or prevent it. Preserve the PKCE diagram’s evidence about what left the phone. |
| [Tutorials and geometry](tutorials.md) | 5 | Repeat the same push before and after unlocking. Keep both frames visible while the triangles move. |

These are 48 of 49 catalog entries, four of five tutorials and the Pythagoras introduction. [Reservoir sampling](../reservoir/README.md) and [Hanoi](../../docs/evidence/hanoi.md) were the starting studies. Six archived fixtures remain test cases. A revised caption and a redrawn scene represent different amounts of work. The notes make no claim about reader learning.

## What an author has to decide

1. **Model.** Which requests arrived, in what order? Test each policy independently.
2. **Narrative.** Where should a reader pause, and which request should change on the second pass?
3. **Representation.** What would someone need to see to explain the difference? Return plain facts for a reading, named parts for positions, or a complete picture for specialised work.

The [door](../../scenes/tutorial/door/picture.ts) names the bolt and panel. The [sorting lesson](../../scenes/tutorial/sort-as-text/picture.ts) names boxes by value because that model admits each new number only once. For repeated equal values use the identity of the occurrence. A translated label, colour or changing array index is a poor identity.

The [latest search experiment](../../scenes/explainers/latest-search/scene.ts) keeps ten reachable states. Only three page results need to be distinguishable. The independent observation identifies which result should appear. The drawing supplies its words. Reusing the rendering as its own oracle would miss a stale result.

## What remains expensive

[Count the imports and reproduce the measurement](exports.md). Positions, layout, naming moving objects and choosing paths still cost authors time. The eight Poppy scenes share a drawing vocabulary. An operation imported through that shared kit can look common even when just one family of lessons needs it. The next useful experiment is to change one entity in two unrelated multi-picture stories. Measure how many picture-specific keys and transition rules have to change, including work in the shared kit. Reject a design that saves names by losing the ability to follow an entity or detect incorrect movement.
