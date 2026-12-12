# Why does JavaScript put 10 before 9?

- **Reader:** A developer sorting a list of positive integers.
- **Answer:** By default, sort() compares strings
- **Changed condition:** Supply a numeric comparator for the same array.
- **Reader's own work:** Predict where 10 goes, then change the comparison rule.
- **Checked against:** Node's Array.prototype.sort on four arrays in `model.test.ts`.
- **Grounding:** live: Array.prototype.sort in the Node version running the test
- **Leaves out:** Other data types, missing entries and sorting algorithms.

## Check yourself

1. You can try one input to discover which comparison rule a program uses. Would you choose [2, 9] or [2, 10]?
   Choose [2, 10]. String comparison gives [10, 2] and numeric comparison gives [2, 10]. Both rules leave [2, 9] unchanged.
