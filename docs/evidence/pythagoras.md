# Which square covers 49?

A reader knows how to find the area of a square and that the angles of a triangle sum to 180°. They can recall 3, 4, 5. Can they explain why we add the squares of the legs, and why adding the lengths first gives a different area?

## Reading for the story

Byrne gives the reader a reason to keep following the construction. He sets out to account for the square on the hypotenuse. Dividing it produces two rectangles. To account for the first, he finds a triangle half its size, then shows that an equal triangle fills half the red square. That settles one part of the claim. “In the same manner” now has a job. It carries a piece of reasoning the reader already owns across to the remaining rectangle. Once both pieces have been accounted for, the theorem follows. Colour lets us follow the argument. The succession of reasons makes it an explanation.

I read the [proof on pages 48–49](https://www.math.ubc.ca/~cass/euclid/book1/images/bookI-prop47.html) and our own version again using the [revised rubric](../EXPLAINER-RUBRIC.md). These are editorial judgments for the reader above. The two profiles cover purpose, continuity, mechanism, resolution and then clarity, correspondence, attention, economy.

| Proof | Explanation | Explainer |
| --- | --- | --- |
| Byrne I.47 | 2 · 2 · 2 · 2 | 1 · 2 · 2 · 2 |
| Rayner at `b8b755c0c` | 2 · 1 · 2 · 1 | 2 · 1 · 1 · 1 |
| [Rayner after the rewrite](../../scenes/tutorial/pythagoras/scene.ts) | 2 · 2 · 2 · 2 | 2 · 1 · 2 · 2 |

* **Byrne.** The two halves give the proof its direction. Repeating the coloured figures in the equalities tells us where to look, and the second half needs very few words. A reader who knows only our stated prerequisites may need help with equal areas between parallels.
* **Earlier Rayner.** The rival totals of 25 and 49 gave us a concrete problem. The marked angles and the subtraction justified the result. But “Follow the gap” and the instruction to drag repeated the action while leaving its purpose to the reader. The opening square bore a question mark. The ending introduced a new puzzle about doubling, just when the reader needed to recover both totals.
* **Rewritten Rayner.** The first picture promises to locate both areas. The next names the edges of the gap and shows why its corners are square. Once we see that 49 includes the triangles, rearranging them has a purpose. The bent gap tells us what can change while its area stays fixed. We establish the width and height of each remaining square. The last picture accounts for the other 24 units and says why the argument survives a change of lengths. The switch in scale from the outward square to the tilted gap still asks the reader to track a cut. Both now carry the label c².

The [seven steps](../../scenes/tutorial/pythagoras/scene.ts) now need seven fewer `line` fields. The three TypeScript files total 197 lines, down from 204 in the preceding geometry revision. No new API was needed. Keep the story in the captions and let the pictures supply the evidence. A useful test for an extra field is whether removing it would deprive the reader of a reason they need.

## Earlier readings under the previous rubric

### First reading

I judged Rayner at `602456c90` **good** before consulting the other explanations. The two frames made it easy to follow the empty space. The angle argument addressed something a picture can quietly assume. The optional questions asked what would invalidate the subtraction and applied the result to a ladder. I wanted a stronger opening and a way to investigate a plausible mistake.

### How to read the historical scores

These are one reviewer’s judgments using the previous rubric, recorded on 16 December 2026. Read each group in order. A 0 means the named passage provides no such support, 1 means partial support, and 2 means the passage gives concrete evidence. A question mark means the evidence was unavailable. The two profiles answer different questions.

* **Explanation** covers problem, mechanism, contrast and reach.
* **Explainer** covers orientation, correspondence, agency and recovery.

I read the linked passages, including published prompts, selected diagrams and interaction markup. I did not test third-party playback, feedback engines or accessibility. A printed construction can earn full agency if the reader can attempt it and check their work. Scores concern the passage specified, not the whole site. This was a second reading by the same reviewer, without blinding or a learner study.

| Passage | Explanation | Explainer |
| --- | --- | --- |
| Rayner, first reading | 1 · 2 · 2 · 2 | 2 · 2 · 1 · 1 |
| [Euclid, Elements I.47](https://mathcs.clarku.edu/~djoyce/java/elements/bookI/propI47.html), proof and guide | 1 · 2 · 2 · 1 | 1 · 1 · 0 · 1 |
| [Oliver Byrne, Euclid I.47, pp. 48–49](https://www.math.ubc.ca/~cass/euclid/book1/images/bookI-prop47.html), 1847 | 1 · 2 · 2 · 1 | 1 · 2 · 0 · 1 |
| [Math Is Fun](https://www.mathsisfun.com/pythagoras.html), opening, applications and paper construction | 1 · 1 · 2 · 2 | 2 · 2 · 2 · 1 |
| [Wikipedia](https://en.wikipedia.org/wiki/Pythagorean_theorem#Rearrangement_proofs), first rearrangement | 1 · 2 · 2 · 1 | 2 · 2 · 0 · 1 |
| [Cut the Knot](https://www.cut-the-knot.org/pythagoras/index.shtml#9), proof 9, printed pair | 1 · 1 · 2 · 0 | 1 · 1 · 0 · 1 |
| [Mathigon](https://mathigon.org/course/triangles/pythagoras), ladder, rearrangement and algebra | 2 · 2 · 2 · 2 | 2 · 2 · 2 · ? |
| [BetterExplained](https://betterexplained.com/articles/surprising-uses-of-the-pythagorean-theorem/), area factor and similarity | 2 · 2 · 2 · 2 | 1 · 1 · 1 · 1 |
| Rayner, same original after comparison | 1 · 2 · 2 · 2 | 1 · 2 · 1 · 1 |
| Rayner, revised | 2 · 2 · 2 · 2 | 2 · 2 · 2 · 2 |

## What each example exposed

**Euclid gives the objects a home.** Proposition I.47 constructs the squares on the sides before dividing the large square into rectangles. Congruent triangles and equal areas between parallels explain why each rectangle matches a smaller square. A novice must track many letters and prior propositions. The guide points to a generalisation to similar figures. Borrow the initial construction and keep the simpler sliding argument.

**Byrne lets the shape stand for itself.** On [page 48](https://archive.org/details/firstsixbooksofe00eucl/page/48/mode/2up), the lines of the theorem reappear as small coloured strokes in the sentence. On page 49, follow the red square into the equation. It has twice the area of one triangle. The blue rectangle has twice the area of a congruent triangle. So the red square and blue rectangle cover equal areas, even though they look different. The black square and yellow strip complete the argument. Byrne makes correspondence unusually easy, but compresses the second argument to “In the same manner”. A reader still needs to know why equal bases and heights give equal areas.

Rayner uses a different proof. A reader can stop the slide with the gap bent around a corner and still account for every piece. Borrow Byrne’s habit of reusing a visual reference. Keep the one-arc and two-arc angles recognisable across the two drawings. When they disappear, leave the right-angle marks in place. In this proof the *area* of the red gap persists. Treating that gap as a rigid object would misstate the argument.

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

The [revised proof](../../scenes/tutorial/pythagoras/scene.ts) earns **good** on this reading. The weakest remaining bridge is the cut from the three outward squares to the enclosed gap. The drawing changes scale there. A useful next test is to ask a newcomer to trace c across that cut, then explain without the picture why a rectangle with sides 5 and 12 has a diagonal of 13 rather than 17. A correct number alone is weak evidence. Look for the explanation that 17 is the side of the surrounding frame and the four triangles account for the missing area.

## Earlier geometry benchmark, before the narrative rewrite

Compared with `7b63cc719`, the three authored TypeScript files go from 224 to 204 physical lines including blanks and comments. The model grows from 29 to 30. The picture falls from 118 to 97. The 77-line narrative, including its accessible descriptions, is unchanged. Counting TypeScript syntax leaves excluding comments, EOF and list containers gives 2,789 → 2,687. The change to the shared stage costs 12 lines and 93 tokens. Across both, the net saving is 8 lines and 9 tokens. The regression test adds 26 lines separately.

* **Construction.** Give a triangle its legs, the position of its right angle and the direction of its first leg. The other leg follows by a quarter turn. The same vertices supply the three outward squares, the enlarged triangle and the four copies. The model never needs the hypotenuse to construct the proof.
* **Correspondence.** One frame adds its own prefix to the pieces and labels it contains. Keep explicit identities for moving pieces. Rayner’s default discrete redraw holds unchanged, unkeyed vector paths in place. A change of colour, geometry or key is a counterexample. Explicit match rules and whole words retain their existing behaviour.
* **Rearrangement.** Only the right angles of the three moving copies need paths. Their orientations stay fixed. The two timed narrative changes still advance one slide coordinate. A solver that guessed how to move four identical pieces could choose a different path that crosses another piece.

For legs 2, 3 and 4 against 4, all 21 stops kept the same SVG, timing, captions and descriptions. Of 10,237 native frames, 10,150 retained the same SVG bytes. The remaining 29 frames per setting belong to the transition from the angle study to the two frames. At its midpoint the original lost all four strokes of the two right-angle marks. The revised drawing retains all four. All frame keys and model states agree. Both slides matched forward and backward sampling at each of 360 positions. This is rendering and geometry evidence. Understanding still needs testing with readers.
