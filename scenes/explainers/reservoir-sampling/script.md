# How do you pick one caller fairly without knowing how many will call?

- **Reader:** someone who knows what a fair coin does and wonders why a late arrival needs a smaller chance.
- **Answer:** After N calls, each caller has a 1/N chance of being picked.
- **Changed condition:** replay the third call with the same source of randomness but draw one of three numbers instead of tossing another coin.
- **Reader's own work:** Step back and forth across the third call. Change nights. Compare the single saved request with the shares in the strips. Count both rows before the toss, then just the surviving row. Compare roll 3 under both rules. Open the details to count unordered pairs.
- **Checked against:** GNU `shuf -n 1` reading a pipe, which keeps one line by reservoir sampling: `model.test.ts` runs it 600 times each on three and on five lines, from fixed random bytes, and compares how often each line is kept with the model’s 1 in N. Vitter’s account of Algorithm R. `model.test.ts` also enumerates every ticket sequence through seven calls and checks whole subsets. `fidelity.ts` gives hand-counted grids. `scene.test.ts` checks every third-call cell, both comparison tables and all six pairs. It also checks the drawing apart from playback.
- **Grounding:** live: GNU shuf’s reservoir sampling of a pipe (coreutils 9.4 when written), and Algorithm R as Vitter (1985) describes it
- **Leaves out:** Weighted records, optimised skipping and random number generation. Assume fresh independent uniform draws and a stopping point independent of their results. The example tapes are fixed for replay. The grid shows equally likely possibilities, not data the sampler stores.

## Check yourself

1. How often should caller ten replace the one saved recording?
   One time in ten. Each earlier caller had chance one ninth and keeps nine tenths of that chance.
2. Does the first caller have an advantage because we always record them?
   No. Each later arrival gives that recording another chance of being replaced. After four calls the chance is one quarter.
3. With two slots, how often should caller five enter?
   Two times in five. Draw 1 to replace the first slot or 2 to replace the second.
4. In a sample of two, can every caller have equal odds and yet some pairs be impossible?
   Yes. A coin that picks AB or CD splits the odds equally but never pairs A with C. Algorithm R gives each pair a chance of one in six after four calls.

## Why this explainer

The request on screen stands for everyone who called earlier. The widths of Keep and Swap show how to make room for a new caller without replaying the past. The two rows distinguish the odds before the toss from the known result afterwards. At midnight, one more call leads to the general rule.
