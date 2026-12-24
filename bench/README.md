# Studies

These are records of experiments. Nothing here runs when you use Rayner, and none of it is in the npm package. You can ignore this folder unless you want to know what a claim in the docs rests on.

| Study | What it asked | What it found |
| --- | --- | --- |
| [premise](premise/README.md) | Do unchecked explainers get things wrong? Does Rayner’s engine make a page more accurate? | A model’s unaided pages were mostly right and slipped on version-specific details. Pages made from a tested model had no errors in the claims graded, with or without Rayner’s engine. |
| [explainers](explainers/README.md) | Does a page built with Rayner teach better than one the same author builds without it? | Three blind rounds on one topic, each judged by one model reviewer. The plain pages won the first two. Rayner was slightly preferred in the third. |
| [argument](argument/README.md) | What does the step player add to a written argument? | No clear winner over 60 subjects between Rayner’s pages and plain pages built on the same tested models. Unaided pages came last. Reviewers read text, so it says nothing about motion. |
| [rendering](rendering/README.md) | What does Rayner cost next to hand-written SVG showing the same states? | The hand-written pages were about 81% smaller when gzipped. `npm run bench:rendering` repeats it. |
| [live-history](live-history/README.md) | Does a long history of reader events slow a live step? | Replaying the whole history on each press did needless work, so the reader now keeps the last state. |
| [three-ways](three-ways/README.md) | How does one mechanism look in Lantern, in plain HTML and in Rayner? | A side-by-side collection for 50 lessons. It makes no claim about readers. |
| [reservoir](reservoir/README.md), [rethink](rethink/README.md), [subtraction](subtraction/README.md) | Which picture carries an argument, and how much player does it need? | Design notes and sketches that shaped the current lessons. |
| [hanoi](hanoi/recursion.html) | Can one page show the recursion for ten disks? | A sketch, used by [the notes on Hanoi](../docs/evidence/hanoi.md). |

No study here measured whether people learn. The judges were models, except where a study says otherwise.

## Why the files stay

Most of the 650 or so files are the pages, screenshots, transcripts and grading that a result depends on. They stay as they were judged, so a reader can check the result, and later fixes to Rayner don’t rebuild them. Tests check two of the folders: `npm test` covers the subject models in `rendering` and the inventory in `three-ways`.

Put a new study in its own folder with a `README.md` that says what it asked, how, and what it found, including when Rayner loses. Then add a row here.
