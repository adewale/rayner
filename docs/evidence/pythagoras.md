# Which square covers 49?

A reader knows how to find the area of a square and that the angles of a triangle sum to 180°. They can recall 3, 4, 5. Can they explain why we add the squares of the legs, and why adding the lengths first gives a different area?

## First reading

I judged Rayner at `602456c90` **good** before consulting the other explanations. The two frames made it easy to follow the empty space. The angle argument addressed something a picture can quietly assume. The optional questions asked what would invalidate the subtraction and applied the result to a ladder. I wanted a stronger opening and a way to investigate a plausible mistake.

## How to read the scores

These are one reviewer’s judgments using [Rayner’s rubric](../EXPLAINER-RUBRIC.md), recorded on 16 December 2026. Read each group in order. A 0 means the named passage provides no such support, 1 means partial support, and 2 means the passage gives concrete evidence. A question mark means the evidence was unavailable. The two profiles answer different questions.

* **Explanation** covers problem, mechanism, contrast and reach.
* **Explainer** covers orientation, correspondence, agency and recovery.

I read the linked passages, including published prompts, selected diagrams and interaction markup. I did not test third-party playback, feedback engines or accessibility. A printed construction can earn full agency if the reader can attempt it and check their work. Scores concern the passage specified, not the whole site. This was a second reading by the same reviewer, without blinding or a learner study.

| Passage | Explanation | Explainer |
| --- | --- | --- |
| Rayner, first reading | 1 · 2 · 2 · 2 | 2 · 2 · 1 · 1 |
| [Euclid, Elements I.47](https://mathcs.clarku.edu/~djoyce/java/elements/bookI/propI47.html), proof and guide | 1 · 2 · 2 · 1 | 1 · 1 · 0 · 1 |
| [Math Is Fun](https://www.mathsisfun.com/pythagoras.html), opening, applications and paper construction | 1 · 1 · 2 · 2 | 2 · 2 · 2 · 1 |
| [Wikipedia](https://en.wikipedia.org/wiki/Pythagorean_theorem#Rearrangement_proofs), first rearrangement | 1 · 2 · 2 · 1 | 2 · 2 · 0 · 1 |
| [Cut the Knot](https://www.cut-the-knot.org/pythagoras/index.shtml#9), proof 9, printed pair | 1 · 1 · 2 · 0 | 1 · 1 · 0 · 1 |
| [Mathigon](https://mathigon.org/course/triangles/pythagoras), ladder, rearrangement and algebra | 2 · 2 · 2 · 2 | 2 · 2 · 2 · ? |
| [BetterExplained](https://betterexplained.com/articles/surprising-uses-of-the-pythagorean-theorem/), area factor and similarity | 2 · 2 · 2 · 2 | 1 · 1 · 1 · 1 |
| Rayner, same original after comparison | 1 · 2 · 2 · 2 | 1 · 2 · 1 · 1 |
| Rayner, revised | 2 · 2 · 2 · 2 | 2 · 2 · 2 · 2 |

## What each example exposed

**Euclid gives the objects a home.** Proposition I.47 constructs the squares on the sides before dividing the large square into rectangles. Congruent triangles and equal areas between parallels explain why each rectangle matches a smaller square. A novice must track many letters and prior propositions. The guide points to a generalisation to similar figures. Borrow the initial construction and keep the simpler sliding argument.

**Math Is Fun makes the equation tangible.** Squares appear on all three sides before the formula. The paper-and-scissors exercise lets a reader check whether pieces fit. Examples recover a missing leg as well as a hypotenuse and contrast triangles that do and do not have a right angle. The numerical check alone cannot explain why every right triangle works. The sliding passage directs attention to a coloured piece and invites replay, leaving the corner justification to the reader.

**Wikipedia identifies the invariant halfway through.** Its caption explicitly mentions the white space during translation. The cancellation of the same 2ab from each expression makes the subtraction precise. The passage takes the central square for granted. A useful editorial test follows. Stop where the gap looks nothing like a square and justify why its area has stayed the same.

**Cut the Knot gives the strongest test of visual economy.** In proof 9 the yellow triangles occupy the same total area in both pictures. The gap changes from blue to red. The pair is concise, but the reader supplies the matching and the reason the central figure is square. Keep the two frames, use a single colour for all uncovered area and preserve the seams between the triangles. [Proof 4](https://www.cut-the-knot.org/pythagoras/index.shtml#4) supplies the complementary algebra.

**Mathigon makes the wrong answer interesting.** The ladder asks for an unknown height. Its rearrangement prompts distinguish a² + b² from (a + b)², and the algebra tab reuses the same frame. The published markup specifies choices and before/after controls. I could not establish how it responds to a particular error. In Rayner, give 49 a real place in the picture and let the reader continue without submitting an answer.

**BetterExplained asks why squares appear at all.** Cutting a triangle into two similar triangles makes area addition obvious, then a common scale factor cancels. The examples contrast scaled copies with shapes that change proportions and extend the result to circles. The altitude and similarity argument asks more of this reader. Borrow its transfer test. With equal legs, doubling the area of one square cannot double its side.

## What changed my mind

I had rewarded the original opening for pointing to the correct triangle. Cover the last step and ask someone to point to **the square on the vertical leg**. It is absent. Finding that triangle was easy, relating its sides to the areas was the very work the reader needed help with. I lowered orientation and changed my verdict to **improve**. The proof itself survived the comparison. Its entry point needed rebuilding.

The new version starts with all three squares and returns to the same construction. For legs 3 and 4, 25 covers the tilted square and 49 covers the frame. The difference is four triangles of area 6 each. Marked angles show why four equal sides enclose a square here. The same calculation for legs 2 and 4 gives 20 and 36. A reader can investigate the alternative, retrieve its meaning and retry with another length. The last step invites the equal-leg case, where the square has area 32 and a side shorter than 8.

## What the design makes visible

The [Swiss Poster skill](https://github.com/adewale/swiss-poster-skill/tree/main/swiss-poster) suggests a single dominant visual event and protected space for reading. Here the geometry supplies the event. The red field changes from one square to an irregular gap to two squares. The near-black pieces share a colour because their individual identities matter less than their common area. Fine boundaries keep the pieces countable. The single and double arcs identify the matching angles without colour. Large numerals distinguish the rival calculations. Both frames stay complete and at equal scale so the comparison remains fair.

The [revised proof](../../recipes/how-rayner-works/scene.ts) earns **good** on this reading. The weakest remaining bridge is the cut from the three outward squares to the enclosed gap. The drawing changes scale there. A useful next test is to ask a newcomer to trace c across that cut, then explain without the picture why a rectangle with sides 5 and 12 has a diagonal of 13 rather than 17. A correct number alone is weak evidence. Look for the explanation that 17 is the side of the surrounding frame and the four triangles account for the missing area.
