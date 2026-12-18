# Judging an explainer

Read the explanation straight through. Take away the questions, quizzes and invitations to experiment. Keep the pictures and the ordinary sequence of pages. **Can you still tell the story of how one thing leads to another?** A linear proof can earn every mark. A reader should never have to guess the missing reason to unlock it.

[Byrne’s proof](https://github.com/adewale/rayner/blob/main/docs/evidence/pythagoras.md) gives a useful test. The red square appears in a construction, then inside an equality. A second shape has the same area because each doubles one of two congruent triangles. Lose the word “because” and the pictures are still striking, but the argument falls apart.

Pause at the turning point. Can the reader tell what changed, what stayed fixed and why the result follows? Try the same step with motion reduced. If a colour or movement carries the only clue, name the relevant relationship in the caption or picture description.

Try telling the ending with different numbers. In reservoir sampling, naming tonight’s winner leaves the hard part unexplained. After call N, the newcomer has a 1/N chance. Each earlier caller had a 1/(N−1) chance and keeps it with probability (N−1)/N. Both routes give 1/N, even if another call comes in. For a different subject, look for the conclusion that survives a change of example and the assumption that makes it hold.

Compare the two readings of the same page. In **Read as essay**, cover the pictures once and look for a missing reason between paragraphs. Then uncover them. Which inference is now easier to make? In the player, stop just before the decisive change. Does the motion let you follow the cause, or do you have to wait until it ends to learn what happened? Use your answers to edit the story. These are editorial judgments.

## Two judgments before editing

Name the reader and the knowledge the opening can assume. Read the published piece before its notes. Retell it in three sentences. What was the situation? What happened that explains it? What can the reader now see that was hard to see at first? Point to the exact sentence or picture that makes each connection.

| What to inspect | 0 | 1 | 2 |
| --- | --- | --- | --- |
| **Explanation** | | | |
| Purpose | Topic alone | A goal is stated | A concrete situation gives us a reason to follow |
| Continuity | A list of facts or questions | Steps follow in time | Each development creates a reason for the next |
| Mechanism | Verdict alone | Rule stated | The evidence and constraints explain why the rule works |
| Resolution | Stops or sets homework | Restates the answer | Returns to the opening with an earned insight and its scope |
| **Explainer** | | | |
| Clarity | Terms or symbols unexplained | Understandable with reconstruction | Plain language introduces names when the reader needs them |
| Correspondence | Reader must guess what matches | Can trace references with effort | Words and pictures keep the same subjects recognisable through change |
| Attention | Competing signals | Important fact visible | Arrangement, pacing or motion reveals the decisive relationship |
| Economy | Repetition or distracting detours | Some redundant work | Each part earns its place without skipping a necessary inference |

Keep the profiles separate. Use **?** for unavailable evidence. Cite a passage for each judgment. Historical reviews using problem, mechanism, contrast, reach and orientation, correspondence, agency, recovery retain their original scale.

**Second pass, with controls.** Questions can open a mystery, focus attention or invite reflection. A comparison can rule out an alternative. A pause can give a reader time to think. For each device, name what it helps the reader understand. Where interaction is offered, check the outcome, feedback, accessibility and way back. Its presence earns no points, and its absence costs none.

**Challenge the explanation.** Retell it from a direct link. Try another case, such as changing the destination peg in Hanoi. Can the reasoning explain where the smaller disks must now wait? This is a review technique. The published story need not pose that question. Use [the authoring Skill](../skills/rayner-explainers/SKILL.md#tell-the-story) to repair the first unsupported inference.

For a second reading, hide the scores. Have someone reconstruct the reasoning from the same segment and identify the first unsupported inference. Resolve disagreements against what the artifact actually shows. For evidence of learning, ask newcomers for a prediction **and a reason** on a fresh case, then another without the picture after a delay. Record which misconception survives. A reviewer rating predicts where to look.

### Could a convincing picture be wrong?

In the [54 three-way comparisons](https://github.com/adewale/rayner/tree/main/bench/three-ways), each team built a short Lantern scene and an independent browser experiment around a particular claim. Use their differences to challenge the argument before scoring it.

| Review | What the comparison exposed | Revision to try |
| --- | --- | --- |
| Which plausible rule gives the same answer here? | In Hanoi a disk can be uncovered and still have nowhere legal to land on the target. | Keep the big disk exposed and move the obstruction. Show why the destination matters. |
| Where do the accounts first disagree? | Two search pages can end with eight results after displaying different intermediate replies. | Compare each write against its request ticket. Keep the earlier write visible. |
| What changes if we move the boundary? | A shop can reject a copied request because the timestamp expired or because it remembers the earlier copy. | Hold age fixed while changing memory, then vary age. Derive the verdict and the caption from the chosen window. |
| What is continuous and what was sampled? | A street direction can touch a smooth sunset curve once at its peak. A table of daily sunsets need never contain that exact bearing. | Label the approximation. Keep the sky fixed while changing the street. |
| What must hold between the endpoints? | Four triangles can look right at both ends while stretching or overlapping in transit. | Inspect the moving shapes as well as the final areas. Explain why the corners are right angles. |

**Check the facts separately.** Name an independent observation or derivation and an input where the wrong rule fails. Compare that result to the model, the recorded state and the visible consequence. A trace can faithfully reproduce a wrong model. A contradicted claim is a defect. Missing evidence leaves a claim unverified.

**Then make an editorial judgment.** Which version made the decisive relationship easiest to see? A slider might reveal the boundary more clearly than a sequence of stops. A fixed reference beside a moving shape might explain more than free exploration. Keep the smallest device that helps the reader make the inference. These are review questions, with no new scoring categories or mandatory controls.

### What did movement add?

Keep the words, evidence, comparisons and available choices equal across presentations. A sequence of stills that omits the crucial intermediate state gives motion an unfair advantage. Try a still with that state restored. Then let the reader manipulate it. Which inference became easier at each change?

Try hiding the overview. If a reader now loses where they are, what fraction of the whole they see or how their action affects the larger system, the overview has a job. Check that both pictures pick out the same entity at the same instant and that the zoom or reference frame is intelligible. These are editorial prompts, never build conditions.

See [the research and worked examples](https://github.com/adewale/rayner/blob/main/docs/evidence/reading-and-motion.md).

## Measuring Rayner’s central claim

Can an author explain a system through a program, keep the explanation grounded in the supplied model and let readers inspect and revisit the reasoning? Does the player help enough to justify the author’s work? Record results alongside the two editorial profiles above. Keep defects, untested claims and editorial preferences separate.

**Set up a fair comparison.** Fix the reader, question, model, independent checks, important intermediate state and a fresh case before building. Write the argument first. Give ordinary web code and Rayner the same inputs, evidence and opportunity to use whichever pictures work best. Let a still page compete. Record what each actually supports. Read the arguments blind where possible, then evaluate the working presentations separately. Rotate order. Report the number of subjects, readers, ties and missing observations. Repeated model reviews are judgments about artifacts, not a study of learning.

| Question | What to measure on the same task |
| --- | --- |
| Is the model internally consistent? | Name invariants, legal and refused operations, initial and terminal conditions. Count states and transitions checked against the stated scope. Replay identical inputs and compare intermediate states. Report where enumeration ends and sampling starts. |
| Does the explanation follow the supplied model? | List consequential claims and their witnesses. For each, compare the recorded operation and states with the displayed value, picture, description and relevant motion. Report covered, contradicted and unchecked claims separately. Change a caption, swap an entity and perturb a transition independently. Which defects survive? |
| How much does an author have to do? | Count concepts learned, decisions supplied, repeated facts and manual synchronisation. Include setup, shared helpers and verification separately. Record observed time and assistance only when actually measured. |
| How much does a revision disturb? | Change one assumption, insert a pause, then exchange one picture. Count independent edits and unintended changes. Recheck the unaffected reasoning, old links and model evidence. |
| Can the representation carry the argument? | Identify the decisive relationship in the strongest bespoke version. Check whether the same thing stays identifiable across views, motion, reduced motion, scrubbing and direct links. Name any lost capability or private engine work. |
| Does it help a reader reason? | On a new case ask for both outcome and reason. Score the mechanism separately from recall. Check later transfer without the original picture where feasible. Without reader observations, record this as unknown. |
| What did the player earn? | Compare the specific inference, revision effort and reader results with the tested web version. Remove the motion or second picture once. Record what becomes harder, stays equally clear, or improves. A simpler page may win. |

**Keep the boundary explicit.** Rayner can replay a trace and check specified relationships. No automatic inference about unrestricted prose follows from a successful replay. An internally consistent model can omit a crucial real-world condition. Checking applicability calls for independent observations, measurements or derivations with their scope stated. The script’s existing `Grounding` field records external model evidence. It answers a different question from whether the story follows that model.

In [Hanoi](https://github.com/adewale/rayner/blob/main/docs/evidence/hanoi.md), a valid solution ending on C once passed all eight local tests with a deliberately incorrect caption that named A as the goal. Reversing those roles is a useful test of grounding. Adding a fourth peg tests the scope of the argument. Deciding when to introduce the map is an editorial choice. None of these questions requires a new authoring field or a mandatory quiz.

## Why these questions

- [Schwartz and Bransford](https://aaalab.stanford.edu/papers/time_for_telling.pdf) had students differentiate cases before instruction, then predict outcomes on a later problem. Give the reader a difference worth explaining before naming the rule.
- [Chi and colleagues](https://doi.org/10.1207/s15516709cog1803_3) prompted students to explain a text to themselves. Use self-explanation to locate a missing inference, then supply that bridge in the story.
- [Rozenblit and Keil](https://pmc.ncbi.nlm.nih.gov/articles/PMC3062901/) found that trying to explain a mechanism exposed gaps in what people thought they understood. Take the picture away for the transfer question.
- [Heer and Robertson](https://idl.cs.washington.edu/files/2007-AnimatedTransitions-InfoVis.pdf) studied how people track data through animated chart changes. Keep fixed landmarks still and check whether the viewer can follow one identity throughout a move. Their task measured perception. Transfer needs a separate test.
- The [IES practice guide](https://ies.ed.gov/ncee/wwc/PracticeGuide/1) recommends alternating worked examples with problems and connecting concrete and abstract representations. [Distill](https://distill.pub/2020/communicating-with-interactive-articles/) shows how different representations of one object can support different reasoning. Try changing one fact and ask which picture should stay still.

These anchors are editorial judgments inspired by that work. They have no validated weights or pass threshold. See [the comparative readings](https://github.com/adewale/rayner/blob/main/docs/evidence/explanation-readings.md) for examples and the changes they motivated.

## How to read

After the first reading, open `script.md`. It states the explainer's intent. Note the reader, the claim, the evidence and the scope. If the author offers a comparison or exercise, check what it contributes. Then identify, in the scene, the observation being explained, the rule or mechanism that accounts for it, and the insight the reader can carry away. Point to the steps that connect those three. A numbered sequence and a correct answer are insufficient if the causal bridge is missing. Distinguish a rule being explained from an input the lesson assumes, and ask whether the reader has been told which is which. Judge the scene against the intent: an explainer that teaches well but not what its script says it is for has a script to fix, or a scene.

Then read the explanation as a newcomer: the gallery title, every resting step and caption of the declared default scenario (from `settings[].default` in `describe.json`, not the first scenario listed), at least one other scenario where there is one, the ending, and the source and test trail. Use the page itself at 1280 × 800 and on a phone, from the first step and from fresh links to later steps. Check that the page supports the script's reasoning: each new inference has visible evidence, a useful comparison or an explicit premise. Keep the guiding question in mind: how valuable is this compared with the typical explanation of the same thing a reader could find?

## Working documents

Keep each fact where it can be maintained:

| Where | What belongs there |
| --- | --- |
| `script.md` | The intent, for the author: the reader, claim, independent evidence and scope. Comparisons, questions with answers and editorial notes are optional. Rayner reads the header; it is the one home of the title, answer, check questions and what the model is checked against. Not the explanation, no implementation directions, revision history or verification report. |
| `model.ts` | The system's constraints: what it allows, what each action does, why it refuses one, and the limits of the model beside the constraints they qualify. |
| `scene.ts` steps, and `picture.ts` | How the system is explained: the published titles, lines and captions, scenarios, which states and events each step shows, and the live step; the picture module says how one state looks. Read or describe the scene to inspect them; do not keep a step inventory in Markdown. |
| Tests and review receipts | Evidence for the model's correctness against what it is checked against, picture fidelity and served behaviour. They do not establish reader comprehension. |

Each fact has one home, so nothing has to be kept in step by hand: the scene's words are the explanation, the script's header is the intent the scene is held to, and the model's limits sit beside its constraints. An explainer has no `notes.md`; what one held belongs in the script's reasons, the model or the picture module. Source links belong in `meta.sources`. Revision history belongs in Git.

If the script includes reader questions, use them to challenge the scene. Can the reasoning account for a changed condition? This can expose a weak explanation before reader testing, but only a newcomer study measures what readers understand.

## Diagnosing a weak passage

Use the prompts that help locate the problem behind a score. These carry no extra marks. A familiar proof can be an excellent explanation.

- **Motivation.** Is it clear early why the topic matters and why someone should want the answer? A problem the reader feels, or a surprising result, before the machinery.
- **Concrete before abstract.** Does it start from a specific case and let the general idea emerge, or open on a definition, a taxonomy or an inventory of parts and fill it in later?
- **Earned names and discovery.** Does each term arrive after the reader has seen why it is needed? Could the reader nearly see each next idea before it is shown, or are ideas handed down?
- **Story.** Do the steps solve a problem, each following from the last, or list facts in a sensible order? Does it end on the practical boundary or the strongest comparison, rather than on a list of what the model leaves out or a second topic? Those belong in the script's reasons or a detail step.
- **Economy.** Could any step be removed without losing an inference? The common cases are an opening that states the answer followed by a walkthrough that derives it again, and two steps that make the same point with different numbers.
- **Clarity.** Is jargon explained when it arrives, is the goal easy to follow, and does each resting picture teach on its own (opened from a direct link with the caption hidden, it still says what it shows and which values matter)? Does each step fit one screen, with its point in the caption's first sentence, on a phone too? If a caption runs past 80 words, read it on a phone. Keep the inference the reader needs. Move side facts elsewhere if they compete for attention.
- **Novelty.** Does the presentation feel fresh: a better example, an angle the usual explanations miss, an obscure idea brought into the light? Or is it the standard treatment, redrawn?
- **Memorability.** Is there a moment that would stick months later, an aha or shift in perspective, and does the explainer build up to it? Does motion earn its place there?
- **The reader’s own work.** Following an argument, seeing an invariant or recognising an analogy is real work. Where an optional activity changes only the numbers, explain what that repetition reveals or cut the activity.
- **Grounding.** Does every claimed value, path or comparison trace to a model tested against the real thing, with a scenario that could prove a tempting generalisation wrong? Is every sentence that reaches beyond the scenarios shown ("every", "never", "only") backed by a test or narrowed, does the script say what the model leaves out, and does a claim resting only on the explainer's own model say so? `rayner check` lists the sweeping sentences nothing backs and the code names reaching the reader's words.

## Fix first

These are failures, not shortcomings to weigh:

- **Missing story.** A question, a control or a correct answer is doing the work of a missing explanation. Establish the subject early. Let the conclusion arrive when it follows. A declared `meta.answer` must appear in the story.
- **Untrue.** A known false claim, a picture that misleads, a sentence that a setting makes false, or a claim beyond what the model and its sources support.
- **Broken.** A failing build or check, a step or scenario that restores wrongly from a fresh link, or a continuation a keyboard or screen-reader user cannot reach.

`rayner check` and `rayner review` give rendering and navigation evidence; they do not establish truth or learning. For a consequential claim, inspect the model's tests against its source.

## Verdict

End with one of these, and the one change that would help most:

- **Good.** The story holds together without prompts, the presentation supports its reasoning and it has no fix-first failure.
- **Improve.** The subject and the model are worth it, and a rewrite of the script, a reordering of steps or a few pictures would make it good. Say whether that is easy (the existing pictures can be reused) or a rebuild.
- **Keep for coverage.** If a scene only earns its place by exercising an engine feature, diagram family, language or check, retain it as a test fixture outside the published catalog.
- **Delete.** Weak as a lesson, and anything it covers is covered elsewhere.

For an explainer about Rayner itself (its checks, its player, its lettering), the reader is someone writing explainers: judge motivation and novelty for that reader, or keep it for coverage.

When several explainers must be ordered, compare them in pairs, blind where possible, rather than adding up judgements.

## Choosing a hero

A clear niche lesson can be valuable without being a good front-door example. For a gallery hero, also write down the author's job (a reproducible failure, decision or surprising result, explained to a named audience), what Rayner adds (what the coordinated model, code and picture show that a still or diff would not, with an independent check behind it), and the other scenario that matters (one changed condition that changes the outcome, with both results inspectable). These are editorial reasons to select a lesson. The benchmark records reviewers' preferences between the pages it tested; it does not measure reader demand or newcomer learning.

The showcase tier selects subject examples to study, not a measured learning outcome. Prefer a small set of complementary mechanisms and consequential alternative scenarios over broad engine coverage. Keep authoring recipes in their own collection; a toolchain lesson joins the showcase only when it stands on its own as a lesson, as lantern's still-versus-playback comparison does. A showcase explainer's model is checked against the real system, run live or recorded (its script's **Grounding**); one that was only read from a specification, or checked against nothing external, stays in the gallery tier however well it teaches, and `test/explain-gallery.test.ts` enforces this. The catalog is the source of truth for the current selection. A lesson’s benchmark status must remain explicit; selection alone does not demonstrate that it beats another tool.
