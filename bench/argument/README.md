# What does the player earn?

**Rayner should help an author direct attention through an argument about a tested system.** The argument should still work on paper. The player earns its place when it helps a reader follow the same thing as it changes, compare views of a single instant or return to the exact point where a rule matters.

For the whole comparison open `out/argument/index.html` or unpack `comparison.zip` and open its index. [Subject results](results.json) include all 60. [Edits](edits/) give one revised argument, minimum picture, direction and source-level revision comparison per subject. Those drafts came after the first assessment. They are proposals, outside the scored sample.

## What we saw

| Version | Majority out of 60 | Unanimous | Choices out of 180 | Supported claim | Unresolved | Contradicted |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Unaided web | 10 | 5 | 36 | 42 | 16 | 2 |
| Model + web | 26 | 14 | 78 | 60 | 0 | 0 |
| Existing Rayner | 21 | 14 | 66 | 60 | 0 | 0 |

Three subjects split three ways — iCalendar recurrence, periodic groups and sorting as text. On the 42 subjects with support for all three claims, the split was 9 / 16 / 15 and two ties. This is weak evidence for any overall winner. The first readings alone gave 9 / 29 / 22. Their last position was picked 26 times and the first 10, so we rotated through the two remaining orders with fresh readers. Across all three rounds positions A/B/C received 37/66/77 votes. Each version occupied each position once per subject. There are 60 comparisons, with repeated assessments by related models. They cannot tell us whether people learned more.

**Persuasiveness and truth came apart.** Two reviewers picked the unaided floating-point explanation. It gets the sum right but says that around 0.2 only even multiples of 2⁻⁵⁵ are representable. In [0.125, 0.25) the spacing is exactly 2⁻⁵⁵. The odd multiple 7205759403792793 is a counterexample. The other contradiction was the ten-day Certbot boundary. For the version modelled the comparison is strict. A certificate lasting exactly 240 hours gets the one-third remaining rule. The 16 unresolved unaided cases include honest substitutions and missing evidence for the actual project. Counting them all as errors would be misleading.

**The most useful contrast is between the two evidence-backed versions.** Both supported every claim sampled. Having a tested model is valuable in a web page that never animates. The comparison gives no evidence that every explanation needs a player. It also gives no basis for saying motion adds nothing, since reviewers saw readings, not motion.

| Subject | What carried the reasoning | Design consequence |
| --- | --- | --- |
| Hanoi · unanimous unaided | Both trips are spelled out. The goal of the first trip becomes the starting point of the second. The spare changes. | The revised tutorial names the moves from the same plan that drives the disks. A test compares the prose with an independent shortest path for both sizes. |
| Ring buffer · model + web | Read down one column. Item 3 becomes first without changing physical slots. | Let a table of observations stand on its own. Animate the pointer only if readers lose track of it. |
| Python dictionary · model + web | A miss distinguishes a never-used slot on the probe route from an empty slot the search never visits. | Keep the counterexample and original on screen together. |
| Pythagoras · unanimous Rayner | The upper patch is a square because subtracting b from a + b leaves a. The other subtraction gives b. | Hold the frame for a second inference. Movement establishes conservation. The two subtractions establish shape. |
| Manhattanhenge · unanimous Rayner | At one location turn the street past the northernmost sunset and both annual crossings disappear. Changing cities confounds the comparison. | Change one input. Use continuous time when the question shifts to the disc falling past the street. |
| Analemma · unanimous Rayner | Two dates have nearly equal solar heights yet opposite clock offsets even with a circular orbit. | Name the instants once. Let every representation consume those observations. |

## Start with the author's work

1. **Model.** Give us a fact, a recorded sequence, a transition rule or a physical state at an instant. Test it against an independent source. Choose meaningful identity in that domain. Disk 3 is still disk 3 after moving to another peg.
2. **Narrative.** Write what readers can infer, in order. Direct where to pause, revisit a state, place two cases together or take time moving between them. A paragraph can earn its place without changing the picture. A physical event can take many frames without adding a paragraph.
3. **Representations.** Draw or describe what matters from one observation. A picture, a row of figures and a route through the sky can disagree about what to emphasise. They must agree about which instant they describe.

Begin with the sentences. For example, “The Sun is centred now. Its lower edge is still above the horizon. By the time the horizon cuts the disc in half, the centre has slipped behind the right wall.” Draw the two positions. Scrubbing earns its place if the reader can find the instant that separates the two claims. Choose a duration last.

The [proof](performance/proof.ts) and [sunset](performance/sunset.ts) are runnable design probes. Each exports a model function, an ordered narrative and independent rendering functions, plus a page title. An entry like `{id:'aligned', at:centre.utc, say:'…'}` is enough to identify the evidence. Adding `seconds:5` directs a transition. Removing it leaves the argument intact. A second sentence can have its own link at the very same instant. No generator, lifecycle call or drawing handle is needed. The proof's coordinate measures rearrangement, the sunset's measures physical time. **A free-running simulation or discrete event log must never acquire interpolated fictitious states.** Use recorded transitions for Hanoi. Interpolate the disk's path separately from legal positions.

Both probes produce a plain, script-free web version and a scrubber using identical words, endpoint pictures and tested models. The static proof keeps the two arrangements available for comparison. The animated version can show exactly which pieces travel. The static sunset establishes that alignment and sunset are distinct. The moving version lets the reader locate the interval between them. These are design predictions. The matched pairs did not enter the vote. The sunset study isolates one evening, a smaller question than the catalog's year.

[Pure checks](performance/check.mjs) round-trip all 3,001 positions per study, check matching static endpoints, holds, the physical crossing and the geometry halfway through a slide. Replacing both sky drawings with numeric readings leaves the sentence untouched and calls the model once per sample. The lab renderer assumes trusted, fixed-order markup. It retains nodes by position. It cannot handle arbitrary reordering, insertions, branching or keyboard interaction with individual objects. Keep production identity keys, motion verification and exact state links until a replacement demonstrates those properties. The studies have no new public exports in the package.

### What to cut

1. **Stop policing the script.** Implemented in this branch. Word count, exact restatement, a held image and a reference to a colour without a stage key produce editorial notes. The end questions have no six-item cap. Explicit contracts remain checkable, including agreement with a supplied answers file, resolvable evidence, valid prediction destinations, visible text, noncolliding labels, deterministic seeking and agreement between replay and the model. A label-size floor is an explicit product policy. No automatic check certifies comprehension.
2. **Remove the player from the minimum explanation.** The still version should be the natural result of supplying the argument and evidence. Where a reader benefits from control, compile the same material into a performance. Keep stable link IDs for authored moments. Keep cache invalidation, view lifetime, render order and frame bookkeeping private. Ship no additional choice of author syntax based on these two probes alone.
3. **Retire examples as reasons to keep features.** Use one sorting starter. Move sorting-as-text to a revision exercise. Use one cache lesson with the two request sequences as cases. Treat the five existing coverage-only subjects as regression fixtures rather than product requirements. Keep just-bash's useful counterexample even if its packaging goes. The current ledger counts 100 used names and 17 tooling names. A single example accounts for each of LaggedStart, rushFrom, rushInto and thereAndBack in the ledger. Try replacing those timings with holds or ordinary transitions and inspect the resulting motion before demoting the exports. A use proves reachability. It says nothing about the explanatory value of that name. No examples, tests or exports were deleted in the measurement pass.
4. **Separate special-purpose tools.** A notation renderer, a diagram importer, an audio demonstration or a programmable machine can produce evidence or pictures for a performance. They need no place in the first lesson. Preserve lower-level tools only where a demonstrated author task loses something meaningful without them.

## Effort and a real revision

| Source for the 60 subjects | Bytes | Standalone HTML bytes |
| --- | ---: | ---: |
| Unaided, including each page's CSS and scripts | 223,157 | 223,157 |
| Model + web, plus a shared 1,270-byte page shell | 159,085 | 295,655 |
| Rayner scene, script and picture files only | 1,854,272 | 42,293,260 |

Sizes are UTF-8 bytes. Reader paths, settings, description, controls and scope differ. Source bytes are a maintenance footprint, not a productivity ratio. Rayner's author count is a lower bound. [Cost inventory](costs.py) counts the whole 58,365,010-byte baseline tree including models (636,900), other subject files including data, answers, helper drawings and catalog (13,487,000), topic evidence (1,691,372), shared src (605,725), explain (588,056), app (233,527), tools (996,916), extras (8,004), integrations (28,774), vendor (678,349), test (5,203,975), and the remainder including older benchmarks and docs (32,352,140). Dependencies and generated output are outside the tracked tree. Model-backed web pages reuse existing subject work. The separate study costs 2,935 bytes of shared player, 2,414 of build and layout, 2,751 of proof, 2,457 of sunset and 3,415 of pure checks, plus the existing models and build dependencies.

Change the proof's legs from 3,4 to 5,12. [One automated edit](performance/check.mjs) in each source updates the calculation. The web page still has a 7-unit frame, fixed label positions and a 5 m ladder. The study has a 17-unit frame and a gap of 169. It omits the ladder application. The original Rayner recipe already computes areas and supports leg a = 2, 3 or 4 with b = 4. A 5,12 case also needs a setting and model edit there. This shows a benefit of deriving geometry from data that ordinary web code can also obtain. Other per-subject revision comparisons are source inspections, without time measurements.

## How to test the claim

**Claim to try to disprove.** For an explanation that depends on following change, Rayner lets authors build and revise faithful, controllable views with less work, while readers can explain an unfamiliar case at least as well as with the strongest hand-built alternative.

* Before recruiting, choose held-out cases and fix the marking scheme. The [review files](review/) supply draft transfer questions and expected reasoning. Check for answer leakage and validate the items with subject experts. Use a different destination peg, an unseen probe route or a street beyond the seasonal turning point. Require a correct result **and** a mechanism that would justify it.
* Randomly assign readers within topic and prior-knowledge bands to matched static web, hand-built interactive web and Rayner. Match facts, illustrations and exposure. Score an unseen case immediately and a different one a week later, blind to condition. Report correct-with-reason proportions, interval estimates, attrition and time. Compare the interactive arms against stills to isolate the value of motion. Include negative controls where a table should suffice.
* Counterbalance author order on different matched tasks. Supply identical tested models, assets and acceptance tests. Time the first valid page, then change an input, replace a view and alter pacing independently. Record files edited, duplicate facts, repair attempts and regressions. Report unaided human, assisted and autonomous work separately. Include setup and shared code. Predeclare tolerable differences in learning and meaningful author time savings before collecting outcomes.
* Retire a mechanic when removing it preserves comprehension and fidelity while reducing author work. Reject a simplification if it produces a wrong state, loses identity, breaks links or makes a valid performance inexpressible.

## Repeating the comparison

This extends the [November premise experiment](../premise/README.md). The inventory at `a6bbdb905` was 54 catalog subjects including five coverage cases, five tutorials and one recipe. Six fresh agents each authored ten self-contained HTML pages from only the [question and reader](briefs/), with an approximate per-batch size budget. Isolation was by instruction within the workspace. After freezing their pages they each took another batch to build evidence-backed web pages. Fifty-three import a topic model directly. The remaining seven use either the actual subject, recorded lettering, tested code or a related working example (agentic-mermaid, font-metrics, fork, glyph, lantern, layout-direction, mr-cache). Glyph and Lantern exercise engine code as the subject. The web pages do not use Rayner's player. The baseline consisted of unchanged catalog builds.

[Measurement](measure.mjs) supplies local bytes to Chromium 156 with reduced motion at 1280×800 and 390×844. It visits all 439 default-scenario Rayner stops at each width, checks counts against receipts and checks for missing content, page exceptions, external requests and horizontal overflow. Three unaided pages overflow at phone width — 2password by 70 px, ring-buffer and tailwind-gamut by 100 px. No other errors surfaced in that sample. Controls, other settings, hidden disclosures, play speed, assistive technology and all possible states were outside this check.

[Reviewers](review/PROTOCOL.md) saw shuffled desktop text, including diagram text or descriptions where available. Extraction differs by arm and may reveal style. The first six reviewers checked one claim per reading after freezing preferences. Six fresh reviewers repeated preferences under two rotations. This scales November's three-way comparison but samples one important claim per page instead of auditing every assertion. Independent web drafts and existing Rayner stories necessarily came before the revised 60 prose and picture drafts. Only the two matched performance studies rebuild directly from the revised reasoning. Neither author time nor human learning was measured.

Run from the repository root with the existing build prerequisites, Node 24, Python 3 and local Chromium. Keep historical results separate from later source. For the exact 60-subject comparison, use the baseline checkout `a6bbdb905` with `bench/argument` from `31dd1da2` copied in. That revision still includes the method page for the retired trust-proxy example. For the revised Hanoi build use the updated checkout.

```sh
export RESULTS=out/argument-repeat
node bench/argument/build.mjs method rayner
for arm in plain method rayner; do node bench/argument/measure.mjs "$arm"; done
python3 bench/argument/mask.py
node bench/argument/performance/build.mjs
node bench/argument/performance/check.mjs
node tools/explain.ts build scenes/tutorial/hanoi/scene.ts --out "$RESULTS/studies/hanoi.html"
python3 bench/argument/report.py
python3 bench/argument/costs.py
```

The report reuses frozen ratings. Before applying them to a rebuild, compare all extracted packets with the originals. Changed readings need fresh assessments. The self-contained archive includes the original packets and raw observations. Source size for Rayner stays pinned to the comparison commit.
