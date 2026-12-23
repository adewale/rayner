# Visible subject repairs

The ring-buffer, cache, refusal-rail and Lantern pairs are unmodified Chromium stage captures at a 390 px browser width. The PostgreSQL pair is an unmodified native raster at 848 px. Each pair retains the same viewpoint. [Capture metadata](captures.json) records image hashes, settings, renderers and original source references. The linked checks also exercise desktop and framed readers.

## Refused ring-buffer input

The wrapped ring is full and the reader sends `push`. The refusal mark must remain visible while the rejected value `8` stays readable. Four separated diagonal arms keep the X around the numeral; the dashed ring and “refused, Full” caption retain its meaning. The marker's outer bounds, key, stroke and the reader's tours are preserved.

| Before: the X crosses the numeral | After: the numeral remains intact |
| --- | --- |
| ![Refused 8 obscured by a red X](ring-before.png) | ![Readable refused 8 inside an interrupted red X](ring-after.png) |

The [scene keeper](../../../scenes/explainers/ring-buffer-code/scene.test.ts) checks native digit and refusal-mark contributions across 24 state/raster cases. The [served keeper](../../../test/browser/explain-ring-reader.test.ts) retains four exact subjects across eight standalone and four framed rows. Restoring the former Cross reproduces the original phone rejection. Astra independently inspected both the captures and native counterfactuals.

## Cache lookup outline

The orange outline identifies the added lookup and early return. Its former upper stroke crossed the `getUser` header's descenders. Padding now derives from neighboring glyph ink, stroke width and clearance at the supported reading size, with a check that the selected lines also fit safely inside.

| Before: the upper orange stroke touches the header | After: clearance above and inside the outline |
| --- | --- |
| ![Orange outline crossing the code header's descenders](cache-before.png) | ![Orange outline separated from the intact code header](cache-after.png) |

The [cache scene keeper](../../../scenes/explainers/mr-cache/scene.test.ts) covers selected and adjacent lines in both scenarios, with the former padding as an inverse. Targeted served review passed all 12 rows across both scenarios, both code steps, standalone phone/desktop and framed phone. At the identical phone view, all three header paths change from rejected to painted. The cache captures use isolated served scene copies with `0097b420` helper semantics and the geometry integrated at `0148f44d`.

## Remedy names and their underlines

The Poppy refusal rail underlines the remedy the agent applied. The mark touched the descenders in **Sign in** and **Re-sign**. Raising the rail's icons, names and strike marks together leaves the underline in its original place and creates a clear gap. Model behavior, captions, remedy meanings and required subjects stay the same.

| Before: the g joins the underline | After: the whole name clears the underline |
| --- | --- |
| [![Sign in descender touching its underline](refusals-rail-before.png)](refusals-rail-before.png) | [![Sign in separated from its unchanged underline](refusals-rail-after.png)](refusals-rail-after.png) |

These raw stage captures were taken in a 390 × 844 browser viewport and retain the same full-stage camera. The [scene keeper](../../../scenes/explainers/poppy-refusals/scene.test.ts) checks all six lit remedy names and their marks over four raster widths, with the old height as an inverse. The [served keeper](../../../test/browser/poppy-refusals-rail.test.ts) checks all nine resting steps at phone and desktop widths and in a phone frame. The old standalone scope/seal views reject; all 27 repaired rows pass. Astra independently verified native masks, complete compact tours and the actual before/after images.

## Lantern's midpoint reference

At the played frame, the dot completely covered the track's middle tick. All three reference ticks now extend equally beyond the dot and the larger ghost outline, keeping the midpoint visible. The dot's size and motion, mark positions, camera and timing stay the same.

| Before: the middle tick is covered | After: its tips remain visible around the dot |
| --- | --- |
| [![Lantern dot covering the short midpoint tick](lantern-before.png)](lantern-before.png) | [![The midpoint tick extending above and below the same dot](lantern-after.png)](lantern-after.png) |

These unmodified first-view stage captures use the same 390 × 844 phone viewport and viewpoint. The before image is byte-identical to the failing hosted `nudge` capture at `eef88f60`; the after capture uses `a99e934d`. The displayed SVG fingerprint and character count recompute from the changed drawing. Fractional CSS sizing produces a 358 × 253 PNG; the review's native evidence raster is 358 × 252.

The [scene keeper](../../../scenes/explainers/lantern/scene.test.ts) checks effective tick and dot contributions, the old covered midpoint as an inverse, and the track's frame clearance. The [served keeper](../../../test/browser/lantern-ticks.test.ts) covers both motion settings and all seven phases at phone, desktop and framed phone widths: 42 reader rows. Astra independently repeated played/seek subjects, deliberate tick removal and restoration, native contributions and recomputed motion fingerprints.

## Tiny PostgreSQL page slices

The `int4` full-page chart contains a 24-byte page header and 32 bytes of free space. Thick decorative separators covered both narrow data wedges at the top of the pie. A supported `pieStrokeWidth: '0.25px'` setting narrows the captured pen strokes while preserving every filled curve, byte value, angle, label and camera.

| Before: separators obscure the two top wedges | After: the small wedges contribute their own ink |
| --- | --- |
| [![Full page pie with wide white separators](pg-pie-before.png)](pg-pie-before.png) | [![Same pie with narrow separators and visible small top wedges](pg-pie-after.png)](pg-pie-after.png) |

Open the raw images at full size to inspect the narrow slices. These native home-view captures bind the before source `bf630ff2` and after source `e4777f4b`; they are separate from the served-reader checks. The [source/native keeper](../../../scenes/explainers/pg-page/scene.test.ts) checks unchanged filled geometry, current pixel contribution and the preserved old wide-border obstruction. The [served keeper](../../../test/browser/pg-page-pie.test.ts) checks all 18 full/why cases across three settings, phone, desktop and framed phone. Astra independently checked the captures and repeated the reader cases under an alternate font layout.

Float-sum's separate repair removes three shorter ticks hidden beneath the three authored ticks. It preserves the authored marks and model values. Its 1280 px native image is identical before and after; lower widths show small antialiasing differences. The [native/model keeper](../../../scenes/explainers/float-sum/scene.test.ts) and [served keeper](../../../test/browser/float-sum-ticks.test.ts) verify the repair. Running the served check with the old source reproduced the 1180 px rejection.

GTFS has a separate close-up framing repair. Its `service_id` text was already readable, but a narrow mobile stage could split the required protective paper across stops where its lower portion made no visible contribution. The planner now frames the label with its constructor-certified backing. The [served keeper](../../../test/browser/gtfs-label-framing.test.ts) requires the full paper, captured border and all ten painted glyphs together, with phone text at least 12 px. It also hides the paper through effective CSSOM changes, verifies rejection while the glyphs remain painted, and restores the passing state. The original highlighted subjects remain required.

These pairs demonstrate their specific artwork changes. The other audit repairs have their own source, CLI, native, property and interaction controls; the full validation status is recorded on the pull request.
