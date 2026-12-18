# How does sort() order [10, 9, 1]?

- **Reader:** a JavaScript developer who expects sort() with no arguments to order numbers by size.
- **Answer:** sort() compares the elements as strings
- **Changed condition:** the compare function: none, or (a, b) => a - b. With none, [10, 9, 1] sorts to [1, 10, 9]; with a - b, to [1, 9, 10]. The array and the numbers the reader can add are the same in both.
- **Reader's own work:** Predict where 10 and then 100 land. Choose a gap for 25, add 25 and 2, and repeat with the other compare function.
- **Checked against:** Node's own Array.prototype.sort, with no compare function and with (a, b) => a - b, run in `model.test.ts` on six arrays and on every array the live step reaches, each time it runs.
- **Grounding:** live: Array.prototype.sort in the Node that runs the model's tests (Node 24 when written)
- **Leaves out:** other compare functions, strings, undefined and holes in arrays, how fast the sort runs and whether it is stable; the live step adds 2, 25 and 100, each once.

## Check yourself

1. A friend says shorter numbers come first. Which pair, 2 and 25 or 9 and 25, can disprove that guess with the default sort?
   Try 9 and 25. "25" comes first because the first digit 2 precedes 9. Both rules put 2 before 25, so that pair alone cannot settle the question.

2. Why do 2 and 25 stay in the same order when you switch rules, but 25 and 9 trade places?
   "2" is a prefix of "25" and 2 is smaller than 25. For "25" and "9", the first characters decide the text order. The digit 2 precedes 9 even though 25 is larger than 9.

3. Run const a = [31, 4, 3], saved = [...a], b = a.sort(). Which variable still begins with 31? Why?
   Only saved. The copy keeps the old order. The call changes a to [3, 31, 4] and returns the very same array as b.

## Why this explainer

The first sort puts 10 between 1 and 9 by default. Inserting 100 tests whether the same prefix rule works with a longer key. Adding 25 and 2 gives the reader two comparisons to check under both rules.
