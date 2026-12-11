# Readable values and unobstructed code

These unmodified Chromium stage captures show two artwork repairs exposed by composited subject review. Each pair uses the same 390 px browser width and the same reader view. [Capture metadata](captures.json) records image hashes, settings and source references. The assertions below also exercise desktop and framed readers.

## Refused ring-buffer input

The wrapped ring is full and the reader sends `push`. The refusal mark must remain visible while the rejected value `8` stays readable. Four separated diagonal arms keep the X around the numeral; the dashed ring and “refused, Full” caption retain its meaning. The marker's outer bounds, key, stroke and the reader's tours are preserved.

| Before: the X crosses the numeral | After: the numeral remains intact |
| --- | --- |
| ![Refused 8 obscured by a red X](ring-before.png) | ![Readable refused 8 inside an interrupted red X](ring-after.png) |

The [scene keeper](../../../scenes/explainers/ring-buffer/scene.test.ts) checks native digit and refusal-mark contributions across 24 state/raster cases. The [served keeper](../../../test/browser/explain-ring-reader.test.ts) retains four exact subjects across eight standalone and four framed rows. Restoring the former Cross reproduces the original phone rejection. Astra independently inspected both the captures and native counterfactuals.

## Cache lookup outline

The orange outline identifies the added lookup and early return. Its former upper stroke crossed the `getUser` header's descenders. Padding now derives from neighboring glyph ink, stroke width and clearance at the supported reading size, with a check that the selected lines also fit safely inside.

| Before: the upper orange stroke touches the header | After: clearance above and inside the outline |
| --- | --- |
| ![Orange outline crossing the code header's descenders](cache-before.png) | ![Orange outline separated from the intact code header](cache-after.png) |

The [cache scene keeper](../../../scenes/explainers/mr-cache/scene.test.ts) covers selected and adjacent lines in both scenarios, with the former padding as an inverse. Targeted served review passed all 12 rows across both scenarios, both code steps, standalone phone/desktop and framed phone. At the identical phone view, all three header paths change from rejected to painted. The cache captures use isolated served scene copies with `0097b420` helper semantics and the geometry integrated at `0148f44d`.

These pairs demonstrate their specific artwork changes. The other audit repairs have their own source, CLI, native, property and interaction controls; the full validation status is recorded on the pull request.
