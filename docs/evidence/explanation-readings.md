# Which case would change your mind?

15 December 2026. One AI review of published passages, code and instructions using the [rubric](../EXPLAINER-RUBRIC.md#two-judgments-before-editing). Each profile concerns a newcomer trying to reason about the named case. External sites were read as documents. Playback, runtime behavior and accessibility fall outside these scores. A reference, a tutorial and a game have different purposes. Scores describe what this passage gives a learner.

Read each group left to right. **Explanation** covers problem, mechanism, contrast and reach. **Explainer** covers orientation, correspondence, agency and recovery. Each mark uses the 0–2 anchors. Keep them separate so an elegant presentation cannot compensate for a missing reason.

| Reading | Explanation | Explainer | Evidence and edit to try |
| --- | --- | --- | --- |
| [NIST](https://xlinux.nist.gov/dads/HTML/towersOfHanoi.html) · Hanoi, recursive solution | 1 · 1 · 1 · 1 | 1 · 1 · 0 · 1 | The same three pegs appear in a three-call recipe and a separate odd/even procedure. The minimum is given. What forces the pile onto C before the A→B move? Derive the spare peg before showing the recipe. |
| [Math Is Fun](https://www.mathsisfun.com/games/towerofhanoi.html) · Hanoi, published instructions | 1 · 0 · 0 · 0 | 1 · 1 · 1 · 0 | A drag task gives the destination and size restriction. The text leaves the connection to a forced intermediate position to the player. The game itself was outside the reading. Offer a reachable subgoal so a failed attempt has a diagnosis. |
| [Cut the Knot](https://www.cut-the-knot.org/recurrence/hanoi.shtml) · Hanoi, recursive solution and recurrence | 1 · 2 · 1 · 2 | 2 · 1 · 2 · 1 | Try a small puzzle first. Then reason backwards from the bottom disk through Src, Aux and Dst to the recurrence. The change of notation makes the reader remap the pegs. Use the same A, B, C in picture, reasoning and controls. Keep reasoning readable if the applet is unavailable. |
| [Wikipedia](https://en.wikipedia.org/wiki/Tower_of_Hanoi#Logical_analysis_of_the_recursive_solution) · Hanoi, logical analysis | 1 · 2 · 2 · 2 | 1 · 2 · 0 · 1 | Renaming pegs preserves the solution. The largest disk can be ignored while moving smaller ones. An unfamiliar reader must find that argument among many algorithms. Test transfer by changing the destination while keeping the start fixed. |
| [BetterExplained](https://betterexplained.com/articles/an-intuitive-and-short-explanation-of-bayes-theorem/) · Bayes, positive test | 2 · 2 · 1 · 1 | 2 · 2 · 2 · 1 | The 80%, 99%, 1% guesses compete. The positive row counts both true and false positives, giving .008/.10304. The change of base rate is left to the reader. Expose the denominator before percentages. These numbers describe a hypothetical test. |
| [3Blue1Brown](https://www.3blue1brown.com/lessons/bayes-theorem) · Bayes, Steve and the sampling context | 2 · 2 · 1 · 2 | 2 · 1 · 2 · 2 | The librarian description pulls against a 20 to 1 farmer ratio. Choosing among personal acquaintances changes the prior. The reader must work out the revised numbers. Say how the case was selected. Keep the observation fixed and change the process that produced it. |
| [Jason Davies](https://www.jasondavies.com/monty-hall/) · Monty Hall opening and controls | 2 · 1 · 0 · 1 | 2 · 1 · 1 · 0 | The host knows. The page asks whether to switch and offers door counts. The visible text gives a verdict without explaining how a particular goat reveal selects rounds. Ask which rounds could have produced this reveal. |
| [Red Blob Games](https://www.redblobgames.com/pathfinding/a-star/introduction.html) · A*, Greedy vs Dijkstra | 2 · 2 · 2 · 2 | 2 · 2 · 2 · 2 | A greedy frontier looks compelling until the obstacle layout changes. A paired comparison makes a longer path the reason to account for cost already paid. Show a rule succeeding, then let the reader break it with one change. |
| [Distill](https://distill.pub/2016/misread-tsne/) · t-SNE, density and distance | 2 · 2 · 2 · 2 | 2 · 2 · 2 · 2 | Perplexity 50 seems to recover global geometry until each cluster grows from 50 to 200 points. Compare across settings to diagnose the shortcut. Keep the seductive near miss and a case where it fails together. |
| [MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/sort) · sort(), description and invalid comparators | 2 · 2 · 2 · 2 | 1 · 2 · 1 · 2 | 9 and 80 reverse under text comparison. Returning 1 or 0 fails on swapped arguments and gives different engine outcomes. Readers have to connect separated sections. Use the same two numbers in both orders and show exactly which digit decides. |
| [Stack Overflow](https://stackoverflow.com/questions/11227809/why-is-processing-a-sorted-array-faster-than-processing-an-unsorted-array) · Sorted loop, question and branch answer | 2 · 2 · 2 · 2 | 2 · 2 · 1 · 2 | Aligned T/N runs explain predictability. A compiler that removes the branch can erase the speed difference. The challenge is reconstructing the trace from the threshold. Expose the missing intermediate sequence. State when a proposed cause is absent. |
| [Manim Community](https://docs.manim.community/en/stable/tutorials/building_blocks.html) · Building blocks, ExampleRotation | 1 · 2 · 2 · 2 | 2 · 2 · 1 · 1 | Two square-to-circle transforms differ by a roll of point order. The endpoints alone cannot specify the path. A reader can change the code but gets no explicit prediction task. Keep identity through motion. Preserve custom paths when the path itself teaches a rule. |
| [Lantern](https://github.com/ivarvong/lantern#quickstart) · CacheScene quickstart | 1 · 1 · 0 · 0 | 1 · 1 · 0 · 1 | The handler and D1 are drawn. The after step sets cache to true and stops at an ellipsis. The example teaches how to inspect a trace but leaves the visual consequence unwritten. Finish the second state in the first runnable example and show what can stay still. |

## What changed after the reading

The strongest test came from Red Blob Games and Distill. Make a plausible shortcut work once, then offer a case that separates it from the mechanism. Manim’s point-order example adds a second test. Can the reader follow the same object between endpoints?

### Hanoi · `clear`

Is the destination forbidden throughout, or only needed empty for the largest move? Previously the reader first had control after the largest disk landed. Both stories predict the same resting picture. The user could replay the solution but could not try to block that landing there.

At the cleared board, send B→C. Try A→C. A refusal names disk 1. Undo B→C and the identical A→C works. This distinguishes borrowing C from leaving it occupied.

**Transfer.** Change the goal to B without moving anything. Where must the smaller tower wait, and why? C. The largest disk must be exposed on A and able to land on B. A different destination is a thought experiment. The built-in win condition remains C.

### Pythagoras’s theorem · `pair`

[Compare six approaches and the revised proof](pythagoras.md).

Why should the areas match? Four equal sides alone could enclose a rhombus. At each vertex of the middle gap, the two acute angles of the original triangle leave a right angle. That licenses calling the area c².

Keep the first square visible. Drag through both slides in the second frame. The triangles fit without overlapping. Equal frames minus equal pieces leave equal areas, even if the reader jumps straight to the final arrangement.

**Transfer.** Set a to 4 so the legs are equal. The two gaps are now identical. Each gap has area 16. The original gap has area 32 and side √32. Which quantity doubled?

### Sorting as text · `add`

Does a shorter number always come first? The example explained prefixes. The pair 2 and 25 fits both the prefix rule and a length shortcut. The short description at Add said “10 labels” and named the new 100.

Try 25 against 9. Then try 2 against 25. Only the first pair trades order across comparators. The description now gives the input, rule and entire output after every press.

**Transfer.** Predict the default order of 30, 4 and 3 without the drawing. Which comparison tests the shortcut? 3, 30, 4. The prefix puts 3 before 30. The first digit puts 30 before 4. Only 30 and 4 contradict length alone.

### Bloom filter · `try`

Can you undo an insertion by clearing its bits? The controls already allowed the experiment. The original text alternative read interleaved bit positions and values. An initial conversion to shared steps reduced that to a label count during development.

Check cat and eel, clear dog’s bits and check both again. At 16 bits both disappear. At 32 bits cat survives and eel still disappears. The description now names who set each occupied bit. Ownership is a teaching overlay.

**Transfer.** Would a longer bit array make clearing safe? Which observation rules that out? No. At 32 bits dog and eel still share bit 1. Clearing it erases evidence of eel. A change in collision rate cannot repair deletion.

## What would change our assessment?

Give different newcomers the earlier and revised versions. Ask each to explain a fresh prediction without the picture. A correct answer for the wrong reason still counts as a surviving misconception. Ask a second reviewer to judge those reasons without knowing the version. Repeat with a different case after a delay. No such learner study has been run here.
