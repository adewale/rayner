# Your first explainer

Why does JavaScript put 10 before 9? Change one thing at a time to find out.

## Before you start

Use the [quick start](../README.md#quick-start) to generate `sort` with Node 24 or later. If you stopped the preview, restart it with `npm run rayner -- preview sort --watch`. In an installed project, use `npx rayner` in place of the checkout’s npm script prefix.

## Find a test that distinguishes two rules

Both rules put `[4, 7, 9]` in the same order. Add 8 in your head. Could you tell which rule ran? Try 10. Now use the first differing digit to predict what happens to 10 in `[10, 9, 1]`. Step forward, switch the comparator and use the previous result link to go back to the same question.

## Try a different input

Open the result step with **Compare function** set to **None**. In `sort/model.ts`, start with `[10, 9, 1]`. Swap the first two numbers to get `[9, 10, 1]`. Where will 10 finish?

1. Save. The preview reloads. **Input** changes but **Result** stays `1, 10, 9`.
2. Select `(a, b) => a - b`. The quotes disappear from **Keys**. Now **Result** reads `1, 9, 10`.

Why did 10 move? With **None**, read `"1"`, `"10"` and `"9"` from the left. The first two begin with the same character, so the shorter one comes first. Both begin with a character that comes before `"9"`. With the numeric rule, `10 - 9` is positive, so 10 goes after 9.

Now try `[25, 4, 7]`. The question follows 25 automatically. With **None**, "25" comes before "4". With a numeric comparator, 25 goes last. Try `[4, 7, 9]` to find a case where the two rules agree.

Now add a second 10 to `[9, 10, 1]` to get `[9, 10, 1, 10]`. Count from the left, starting at 1. Predict the **first** 10. With **None**, the two copies land in positions 2 and 3. With the numeric comparator, they land in positions 3 and 4.

Try `[-1, 0, -2]`. Zero comes last either way. The negatives trade places because `"-1"` comes before `"-2"` as text.

Change just the array in `model.ts`. Choose two to six finite numbers that fit on one card. Three numbers get **First**, **Middle** and **Last** buttons. Other lengths get numbered positions. If the preview says the card needs more lines than fit, try shorter numbers. Expand any file below to see how it works.

## Compute the answer

The model inserts each number according to its key. By default the keys are strings, so the first digit of `"10"` puts it before `"9"`.

<details>
<summary>sort/model.ts · original input and rule</summary>

<!-- sort/model.ts -->
```ts
export const input = [10, 9, 1];

export function ordered(values: readonly number[], numeric: boolean) {
  const key = (n: number) => numeric ? n : String(n);
  const result: number[] = [];
  for (const value of values) {
    const at = result.findIndex(other => key(value) < key(other));
    result.splice(at < 0 ? result.length : at, 0, value);
  }
  return { keys: values.map(key), result };
}
```

</details>

## Draw the result

The scene uses one model result for both the prediction and the answer. Each call to `say` names a step and gives it a title, a caption and an example. Rayner draws a row for each field in `example`. To customise one step, give it a [drawing function](WRITING.md#6-draw-the-picture). Keep the first argument to `say` stable so links survive edits.

<details>
<summary>sort/scene.ts · prediction and result</summary>

<!-- sort/scene.ts -->
```ts
import { setting, explain } from 'rayner/explain';
import { input, ordered } from './model.ts';

export default explain({
  meta: { sources: ['https://tc39.es/ecma262/#sec-comparearrayelements'] },
  settings: [setting('order', 'Compare function', [['default', 'None'], ['numeric', '(a, b) => a - b']])],
  narrative(say, options) {
    if (!Array.isArray(input) || input.length < 2 || input.length > 6 || ![...input].every(Number.isFinite))
      throw new Error('Choose 2 to 6 finite numbers, one per prediction button.');

    const numeric = options.order === 'numeric';
    const { keys, result } = ordered(input, numeric);
    const places = input.length === 3 ? ['First', 'Middle', 'Last'] : input.map((_, i) => `Position ${i + 1}`);
    const largest = Math.max(...input);
    const first = result.indexOf(largest), last = result.lastIndexOf(largest);
    const place = places[first]!;
    const copies = first === last ? '' : `The copies of ${largest} fill positions ${first + 1} to ${last + 1}. `;
    const Input = input.join(', ');
    const Keys = keys.map(k => JSON.stringify(k)).join(', ');

    const sample = [4, 7, 9];
    const compare = (values: number[]) => ({
      Text: ordered(values, false).result.join(', '),
      Numbers: ordered(values, true).result.join(', '),
    });
    const choices = [8, 10].map(n => ({ n, ...compare([...sample, n]) }));
    const test = choices.find(row => row.Text !== row.Numbers);

    say('sample', {
      title: 'A test that passes either way',
      caption: 'A colleague says JavaScript’s sort() puts numbers in order. You give it 4, 7 and 9. Out come 4, 7 and 9. Test passed.\n\nBut someone putting the labels “4”, “7” and “9” in dictionary order would have done exactly the same thing. You have room for one more number in your test. Would you add 8 or 10?',
      predict: test && { prompt: 'Which number makes the orders differ?', options: choices.map(row => String(row.n)), answer: String(test.n) },
      example: { Input: sample.join(', '), ...compare(sample) },
    });
    say('predict', {
      title: `Where will ${largest} first appear?`,
      line: test ? `With ${test.n}, text gives [${test.Text}] and numbers give [${test.Numbers}].` : 'Both rules gave the same order for both additions.',
      caption: `Eight slips between 7 and 9 either way. Ten is the interesting one. It’s bigger than all three numbers, yet “10” starts with a 1. As text it goes before “4”. As a number it goes after 9.\n\nTry [${Input}]. This time ${numeric ? 'we ask for numeric order with sort((a, b) => a - b)' : 'we call sort() with no arguments'}. How many values will come before ${largest}?`,
      predict: { options: places, answer: place },
      example: { Input },
    });
    // A shared first digit makes the next character do the work.
    const pair = ordered([31, 302], numeric).result;
    const marked = pair.map(n => numeric ? n : String(n).replace(/^3(.)/, '3[$1]'));
    say('result', {
      title: `Where did ${largest} first appear? ${place}.`, line: `Track ${largest} from position ${input.indexOf(largest) + 1} in Input to position ${first + 1} in Result.`,
      caption: `The result is [${result.join(', ')}]. ${copies}By default, sort() compares strings. ${numeric
        ? 'Our comparison function changes that. If a − b is negative, a comes first. Zero means a tie. So 31 comes before 302 even though “302” would win as text.'
        : 'Read from the left. “1” ends before “10”, so it comes first. “10” beats “9” at the first digit. Even “302” beats “31”. After the shared 3, the 0 comes before the 1.'
      }\n\nKeep 10 in the test. A good test makes the wrong rule give itself away.`,
      example: { Input, Keys, Result: result.join(', '), 'Another pair': marked.join(' < ') },
    });
  },
});
```

</details>

## Check the answer independently

The model never calls `sort()`. The test checks the keys and compares each result with Node’s `sort()` on four arrays.

<details>
<summary>sort/model.test.ts · check both comparison rules</summary>

<!-- sort/model.test.ts -->
```ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { input, ordered } from './model.ts';

test('the comparison rule predicts both Node results', () => {
  for (const a of [input, [31, 302], [22, 210, 2], [4, 7, 9], [4, 7, 9, 8], [4, 7, 9, 10], [1, 10], [11, 3], [2, 9], [2, 10], [9, 90, 100, 9]]) {
    assert.deepEqual(ordered(a, false), { keys: a.map(String), result: [...a].sort() });
    assert.deepEqual(ordered(a, true), { keys: a, result: [...a].sort((x, y) => x - y) });
  }
});
```

</details>

Replace `numeric ? n : String(n)` with `n`. Run `node --test sort/model.test.ts` in a second terminal. Node and the model now disagree on the default order. Undo that edit and run `npm run rayner -- check sort` to check the pictures too.

## Tell the reader what you checked

The script supplies the title, the evidence under **Sources** and a question for readers to try.

<details>
<summary>sort/script.md · scope, evidence and reader question</summary>

<!-- sort/script.md -->
```md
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
```

</details>

“JavaScript always sorts numbers as strings” could pass the checks. The numeric example disproves it. Read the captions under both settings.

## Share a moment

Stop the preview. With [Chromium](REFERENCE.md#finding-chromium) available, save the reviewed page.

```sh
npm run rayner -- review sort --out public/sort.html
```

Open the saved file offline. To share the numeric result, copy its link on a [hosted page](PUBLISHING.md). Replay it locally with `npm run --silent rayner -- see sort --link '?order=numeric&step=result'`. Append `--json` for an agent. [Choose your next check](DOMAIN-MODEL.md#iterate-on-one-question).

## Start your own

In a project with Rayner installed, create a blank example. Its first check lists what remains to write.

```sh
npx rayner init --blank sort-as-text --question "How does sort() order [10, 9, 1]?"
npx rayner check sort-as-text/scene.ts
```

## Next

[Let the reader add numbers](WRITING.md) to the same example, [compare two cache policies](WORKED-EXAMPLES.md) or [build a machine](MACHINES.md) the reader can operate.
