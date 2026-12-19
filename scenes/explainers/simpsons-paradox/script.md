# How can a player win at both distances and lose overall?

- **Reader:** A fan who knows a shooting percentage but expects averaging to preserve the winner.
- **Answer:** The overall rates give different weights to short and long shots
- **Changed condition:** Give A four short blocks and B six instead of two and eight. B’s lead falls from 26 baskets to two. With a shared split A leads by ten.
- **Reader's own work:** Predict the winner, add the baskets by block and use the fixed halfway tick to try a matched mix.
- **Checked against:** Nothing external. Hand totals and a shot-by-shot count across 121 pairs of mixes in `model.test.ts`. These are invented records.
- **Grounding:** none
- **Leaves out:** Random variation, defence, differences in point value and any causal inference about changing shot selection. The comparison assumes the recorded rates carry over.

## Check yourself

1. Both players try 70 short shots and 30 long shots at these rates. Who wins?
   A makes 63 plus 9 for 72. B makes 56 plus 6 for 62. The margin remains ten baskets.
2. A takes four short blocks and B takes five. Is that enough for B to pull ahead?
   No. One extra short block is worth six baskets. A wins 54 to 50. B needs at least two extra short blocks to reverse the result.

## Why this explainer

A common denominator of 100 hides different mixes. Give each group a physical length while keeping the two rates and the halfway tick in place. A matched practice separates counting today’s baskets from comparing like shots.
