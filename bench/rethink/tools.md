# Thirteen explanations at a point of disagreement

Drafts for readers debugging a decision, a count or a drawing. In each case, try telling the story without controls, then try two small ways to draw it. The comparisons draw on the [earlier experiments](../three-ways/README.md) and linked evidence in this checkout. The sketches are design alternatives. These judgments have no reader study behind them.

## state-machine

Your farewell is missing. Send it too early and an exception tells you why. Move it just past close() and the exception disappears. So does the farewell. One call hit the throw and the other hit an early return. Neither reached the queue.

* [Trace the calls](../three-ways/state-machine.mjs) as three receipts. CONNECTING → throw → +0, OPEN → return → +1, CLOSING → return → +0. The last two sound identical to the caller.
* Hold the state ring on OPEN and count two sends. Move the ring with close() and count a third. This separates progress through the handshake from progress through the messages.

Keep the ring beside the boxed line and the server count. [Node’s controlled peer](../../scenes/explainers/state-machine/oracle/socket.ts) observes delivery in these runs. The [send algorithm](https://websockets.spec.whatwg.org/#dom-websocket-send) gives no general delivery receipt.

## statecharts

A brewer switches off while grinding but ignores its switch while brewing. Someone forgot a copy of the same arrow. Put the exit on the box that both stages occupy. Now add milk. Stopping the frother should leave the grinder running, but leaving that box should silence both.

* Draw four switch wires, break the brewing wire, then put one switch upstream. The drawing explains a shared exit but leaves the meaning of STOP open.
* [Fork the same pair](../three-ways/statecharts.mjs) into two outcomes. STOP → grinding and still. POWER_OFF → off. In the second row even “still” has gone.

Preserve the live replay valued in the [earlier reviews](../explainers/README.md). State the contrast in the ordinary story too. The [XState exploration](../../scenes/explainers/statecharts/oracle/statecharts.ts) covers the drawn machines. [SCXML transition selection](https://www.w3.org/TR/scxml/#SelectingTransitions) explains the inner search.

## quotient-familial

Le couple déclare toujours 65 673,88 € en 2024. À deux parts, une part atteint la tranche à 30 %. À deux parts et demie, elle reste en dessous. La demi-part fait donc baisser l’impôt brut. Le plafond limite ensuite le gain à 1 791 €.

* [Aligner deux rubans du même revenu](../three-ways/quotient-familial.mjs). À taux unique, chaque euro garde le même taux. Avec le barème, la zone à 0 % s’allonge.
* Tenir deux comptes. Le premier compare une part au foyer. Le second compare le couple sans enfant au même couple avec enfant. Seul le second mesure le gain à plafonner.

Montrer quand la référence change. Les [cas LexImpact 05 et 06](https://github.com/openfisca/openfisca-france/tree/5cc6563749b88254b479ef89c98099cb9513d6cb/tests/leximpact/2024) et les [résultats OpenFisca](../../scenes/explainers/quotient-familial/model.test.ts) séparent impôt brut, plafonnement et décote.

## gtfs

The 8 o’clock bus is in the file even on the morning it cannot leave. Follow AB1 back to FULLW. A Monday exception turns that service off. Six other trips use the same key, so all seven disappear together and the routes stay on the map.

* Work backwards from a boarding pass. 08:00 → AB1 → FULLW → 4 June. This finds the cause for one rider.
* [Lay seven trip cards under FULLW and four under WE](../three-ways/gtfs.mjs). Cross out FULLW on Monday. WE was already blank. Remove the cross and seven trips return.

Follow the rider, then count the cards. The [actual exception](../../scenes/explainers/gtfs/sample-feed-1/calendar_dates.txt) and [weekday rows](../../scenes/explainers/gtfs/sample-feed-1/calendar.txt) distinguish two ways to reach zero.

## traffic-policy

One replica gets three times as much traffic as its neighbours. Both machines got equal shares. One had to split its half three ways, the other had one pod to feed. Move one pod across. The same two halves now become quarters.

* [Bisect a strip](../three-ways/traffic-policy.mjs) and slide one divider across the midpoint. Local goes from thirds of a half against a whole half to two equal cuts on each side.
* Send twelve imaginary requests in the expected proportions. Local gives 2, 2, 2, 6. Cluster gives 3, 3, 3, 3. Trace the source address of one request to distinguish policies even when both give quarters.

Use expected shares throughout. The [iptables rules](https://github.com/kubernetes/kubernetes/blob/v1.37.1/pkg/proxy/iptables/proxier.go#L1454-L1472) support the second split. Equal node weights are a [model assumption](../../scenes/explainers/traffic-policy/model.ts).

## isdigit

A guard admits both 2 and ², yet the second conversion fails. Blaming foreign characters predicts the wrong result for ٣. It has the decimal value needed for conversion to ASCII 3. Superscript two has a digit value but lacks that decimal field.

* [Trace two lanes](../three-ways/isdigit.mjs). ٣ → 3 → 3 and ² → no decimal replacement → error. Mark where a guard could stop either lane.
* Keep a separate ledger for direct calls. The decimal check rejects both ² and -7. A direct call fails on the first and succeeds on the second.

Separate “skipped” from “failed”. The [Unicode fields](https://www.unicode.org/reports/tr44/tr44-38.html#UnicodeData.txt) and [recorded Python results](../../scenes/explainers/isdigit/model.test.ts) answer different questions.

## string-length

An English test passes a ten-byte limit. A three-character greeting fails. The final cluster in नमस्ते alone needs four code points at three bytes each. Trimming at byte ten starts a code point the remaining space cannot finish.

* [Use a five-byte envelope](../three-ways/string-length.mjs). After caf there are two slots. é fits. An e followed by a separate accent needs three.
* Nest the Hindi greeting in three rows. Put a cut through byte ten, another after code point four, then another after cluster two. Watch which boundary each cut respects.

The envelope explains rejection. The cuts explain why a partial fix damages the text. Compare [UTF-8 encoding](https://www.rfc-editor.org/rfc/rfc3629#section-3) with the [recorded segment boundaries](../../scenes/explainers/string-length/fixtures/segments.json).

## ical-recurrence

Bob has no meeting in weeks three or four after Alice cancels the third. His calendar file can still tell those weeks apart. Week three got an invitation and a cancellation. Week four got neither.

* [Align six dates](../three-ways/ical-recurrence.mjs) for Alice and Bob. Cross out the third on Alice’s rule. On Bob’s row keep a cancelled card beside an empty slot.
* Replay Bob’s mail. A move in week two can resend his original meeting unchanged. A cancellation in week three changes its status.

Use the mail to explain the two slots. [EXDATE](https://www.rfc-editor.org/rfc/rfc5545#section-3.8.5.1) explains Alice’s omission. [sabre’s recorded answers](../../scenes/explainers/ical-recurrence/fixtures/sabre.json) ground the guest example. Display choices belong to the app.

## lantern

Two ways to reach frame 16 agree. Both have just nudged the dot once. At frame 17 playback inherits that first nudge. A fresh still starts from scratch. The clock agrees exactly and the dot is a step behind.

* [Freeze the midpoint](../three-ways/lantern.mjs). Count 15 moves on one track and one on the other. It makes a large error obvious.
* Draw four boxes, played and direct at 16 and 17. Circle the first disagreement. Replace the counter by a fraction of elapsed time and both histories point to the same position.

Start with the large error and explain the small one. The [engine](../../src/scene.ts) and [seek tests](../../scenes/explainers/lantern/model.test.ts) also cover the updater path that preserves history.

## agentic-mermaid

The cache has the answer. The edited flowchart sends a hit to the database. Its report is clean. Reversing the labels changes which route the reader takes while leaving both arrows labelled and drawable.

* [Trace yes on two diagrams](../three-ways/agentic-mermaid.mjs). Keep their reports alongside the destinations. Both diagrams pass.
* Write a two-row acceptance test. Hit → Reply and miss → Database. A design that always replies gets the first row right while failing the second.

Keep the clean report on screen as the paths diverge. The [pinned verifier](https://www.npmjs.com/package/agentic-mermaid/v/0.5.1) and [source tests](../../scenes/explainers/agentic-mermaid/scene.test.ts) cover renderer errors and structural warnings. The cache requirement comes from the author.

## glyph

Swap a lowercase l in a line of Mono for Inter’s spacing. The line shrinks. Swap the capital H instead and the same line grows. Each swap changes where the next letter starts, even when the character has no ink at all.

* [Use repeated letters](../three-ways/glyph.mjs) to show seven l cells shrinking and seven H cells widening.
* In “Hello, outlines” list savings with signs. Let the H spend some of the room saved by narrow stems. Check the balance against the distance between line ends.

Use the signed balance so the mixed phrase itself earns the conclusion. [Shaper checks](../../scenes/explainers/glyph/model.test.ts) and the [ink comparison](../../scenes/explainers/glyph/scene.test.ts) cover the bundled faces. They share Rayner’s own shaper.

## font-metrics

A dot should sit half a unit past “Ink on paper”. Measure in Mono, draw in Garamond and the dot overshoots. Moving it back fixes the phrase. Shorten the label to “Ink” and that same repair carries the dot too far left.

* [Pin two targets](../three-ways/font-metrics.mjs) and move both dots together. The residual on the short label exposes the failed correction.
* Lay two rulers at one origin. Connect the pen stops after Ink and after paper. The widening gap shows where the extra distance came from.

Read both checkpoints on the rulers. The [font vectors](../../docs/evidence/authoring-layout/font-vectors.json) and [independent phrase measurements](../../scenes/explainers/font-metrics/fidelity.ts) also test whether one scale factor could rescue the layout.

## pen-and-pencil

Suppose the first line ends too far right. Draw the next boxes with exact moves from there. Dawn and Dusk have the correct spacing, yet both miss their labels. Start each stroke at its own mark and a wobble in the rail loses its power to move the boxes.

* [Slide a row of outlines](../three-ways/pen-and-pencil.mjs) over stationary labels. Keep a ruler between outlines. It reads the same before and after.
* Superimpose two charts made from different random seeds. Leave the construction marks visible. The ink changes while the boxes stay put.

The single error isolates the cause. The complete chart tests the repair. [Hershey’s strokes](https://paulbourke.net/dataformats/hershey/) supply the lettering. The [spring and chained moves](../../scenes/explainers/pen-and-pencil/model.ts) are illustrative models.
