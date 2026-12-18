# Did menus make people give up in GNOME Files?

- **Reader:** designs or builds desktop software, or cares about usability, and has never read a usability-test report; knows what a menu and a keyboard shortcut are.
- **Answer:** All six gave up at least once, each time on a menu command
- **Changed condition:** none changes the conclusion. The participant setting chooses whose first give-up opens the story (P1's Undo, P2's icon size, P5's Select All, and so on), while the give-up table and the heat map keep all six visible; the comparison the explainer makes is across people, to test whether a few weaker users account for the give-ups.
- **Reader's own work:** Compare the same menu task across six participants. Decide what that evidence tells you about a visible Undo button, then design a trial that separates the effect of the button from training.
- **Checked against:** the report's own sentences. The heat map is transcribed by hand from page 7 of GNOME's 2024 report and cross-checked by sampling every cell of the PDF page and the article's image (all 66 agree); `model.test.ts` holds it to what the report says about each task, and holds the title's claim and the moderate-or-worse ranking. There is no other measurement to check it against.
- **Grounding:** read: GNOME’s 2024 usability report, transcribed by hand
- **Leaves out:** any rate for users in general, task times, later versions of Files, and a causal test of menus against other design factors: six first-time GNOME users on two Files 47 test builds support an account of those sessions only.

## Check yourself

1. A new group gets training and a visible Undo button. Fewer people give up. Can we credit the button?
   Training could have taught people where to look. Randomly assign first-time users to the two designs, give both groups identical training and the same task, and compare the fraction who give up.
2. P5 gave up on Select All but had no difficulty with Undo; P1 had no difficulty with Select All but gave up on Undo. What does that suggest about explaining the give-ups by who was skilled?
   Both completed a task the other abandoned. A few people struggling with everything cannot explain the pattern. Familiarity with individual commands could still matter.
3. P6’s attempt at Select All is gray, outside the study’s scope. If it were counted as a give-up instead, how would the ranking of tasks by give-ups change, and why does the report keep gray separate?
   Select All would have four give-ups and be worst on its own, ahead of Undo’s three. The report keeps gray separate because the study excluded that approach, so scoring it either way would rank tasks on something the study did not test.

## Why this explainer

Start with one blocked person, compare six people on the same task, then compare all tasks. Use only the five tasks with give-ups for the 320 px table. All first give-ups occur within the first four tasks. Keep the whole heat map for detail.

The report did not specify its ranking formula. Counting moderate difficulty or worse reproduces the named pair. Show the alternative ranking by give-ups. Gray is excluded, and 5 to 1 is a plotting choice. A causal claim about a different interface would need new evidence.
