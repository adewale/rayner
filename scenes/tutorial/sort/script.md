# Where does JavaScript put the largest number?

- **Reader:** A developer sorting a short list of numbers.
- **Answer:** By default, sort() compares strings
- **Changed condition:** Supply a numeric comparator for the same array.
- **Reader's own work:** Choose an addition that separates two rules on [4, 7, 9]. Predict where the largest number first appears, then switch the comparison rule.
- **Checked against:** Node's Array.prototype.sort on eleven arrays in `model.test.ts`.
- **Grounding:** live: Array.prototype.sort in the Node version running the test
- **Leaves out:** Other data types, missing entries and sorting algorithms.

## Check yourself

1. You can try one input to discover which comparison rule a program uses. Would you choose [2, 9] or [2, 10]?
   Choose [2, 10]. String comparison gives [10, 2] and numeric comparison gives [2, 10]. Both rules leave [2, 9] unchanged.
2. A colleague thinks shorter numbers come first, then numbers of equal length go in numeric order. Which pair distinguishes that rule from text order, [1, 10] or [11, 3]?
   Use [11, 3]. The shorter number is 3, but "11" starts with 1 so it comes first as text. Both rules put 1 before 10.

3. Predict both orders for [22, 210, 2]. Why does the first digit alone leave the question open?
   Every key starts with 2. The prefix "2" ends first. Then the second digit 1 precedes 2, so text gives [2, 210, 22]. Numbers give [2, 22, 210].
