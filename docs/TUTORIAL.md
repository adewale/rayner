# Your first explainer

Why does JavaScript put 10 before 9? Give the reader a chance to predict the result, then let them change one thing and try again.

## Before you start

Follow the [quick start](../README.md#quick-start) to generate `sort` with Node 24 or later. Run these commands in the checkout. In a project with the package installed, use `npx rayner` in place of `npm run rayner --`.

## Try a different input

Open `sort/model.ts`. Change `[10, 9, 1]` to `[9, 10, 1]`. Will that change where 10 finishes? Save and reload the preview. The **Input** row changes. The **Result** stays the same. Now select the numeric comparator and compare the **Keys** row. The quotes disappear because the comparator uses numbers.

The explanation follows one rule. **Compute the state, then draw that state.** The four files below are what `init` wrote. You can edit them in place.

## Compute the answer

The model inserts each number at the first position where its key belongs. With the default rule it compares strings, so the first digit of `"10"` puts it before `"9"`.

<!-- sort/model.ts -->
```ts
export const input = [10, 9, 1];

export const key = (n: number, numeric: boolean) => numeric ? n : String(n);

export function ordered(values: number[], numeric: boolean) {
  const result: number[] = [];
  for (const value of values) {
    const at = result.findIndex(other => key(value, numeric) < key(other, numeric));
    result.splice(at < 0 ? result.length : at, 0, value);
  }
  return result;
}
```

## Draw the result

The first step shows the input. The second adds the comparison keys and result. Both the prediction and the result row use the same calculation. You never have to position the numbers or decide how they travel.

<!-- sort/scene.ts -->
```ts
import { Scene } from 'rayner';
import { setting, settingsOf, stage } from 'rayner/explain';
import { input, key, ordered } from './model.ts';

export default class Sort extends Scene {
  static meta = { sources: ['https://tc39.es/ecma262/#sec-comparearrayelements'] };
  static settings = [setting('order', 'Compare function', [['default', 'None'], ['numeric', '(a, b) => a - b']])];

  override async construct() {
    const numeric = settingsOf(this, Sort).order === 'numeric';
    const result = ordered(input, numeric);
    const places = ['First', 'Middle', 'Last'];
    const Input = input.join(', ');
    const Keys = input.map(n => JSON.stringify(key(n, numeric))).join(', ');

    await stage(this).steps([
      {
        id: 'predict', title: 'Where will 10 go?', line: 'Predict its place after sorting.',
        caption: numeric ? 'Now compare numbers with (a, b) => a - b. Where does 10 finish?' : 'Call sort() on these numbers. Does the largest number come last?',
        predict: { options: places, answer: places[result.indexOf(10)]! },
        state: { Input },
      },
      {
        id: 'result', title: numeric ? '10 is larger than 9' : 'Compare the first digits',
        line: numeric ? '10 - 9 is positive.' : '"10" starts with "1".',
        caption: numeric ? 'By default, sort() compares strings. Look at Keys. The quotes have gone because your comparator uses numbers. Try the same input with no comparator.'
          : 'By default, sort() compares strings. The quotes in Keys show why "10" beats "9". The result still contains numbers. Switch to numeric comparison and watch which pair trades places.',
        state: { Input, Keys, Result: result.join(', ') },
      },
    ]);
  }
}
```

For a trace, map the moments worth explaining to steps. Pick a stable `id` for each moment so a link survives an edit. A flat record of named values gets a card. To replace one card, add [`draw(state, context)`](REFERENCE.md#stage) to that step. You can mix custom drawings and cards on the same page.

## Check the answer independently

The model never calls `sort()`. The test does. It compares both rules against Node for four arrays.

<!-- sort/model.test.ts -->
```ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { input, ordered } from './model.ts';

test('the comparison rule predicts both Node results', () => {
  for (const a of [input, [2, 9], [2, 10], [9, 90, 100, 9]]) {
    assert.deepEqual(ordered(a, false), [...a].sort());
    assert.deepEqual(ordered(a, true), [...a].sort((a, b) => a - b));
  }
});
```

Try replacing `numeric ? n : String(n)` with `n`. Run `npm run rayner -- check sort`. The default comparison now disagrees with Node. Restore the rule and run the check again.

## Tell the reader what you checked

The question becomes the page title. The evidence appears under Sources. The last question asks the reader to choose an input that distinguishes the two rules.

<!-- sort/script.md -->
```md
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
```

A test can catch the wrong order while missing a false caption. For instance, “JavaScript always sorts numbers as strings” would mislead anyone using a numeric comparator. Read both cases before sharing.

## Share a moment

```sh
npm run rayner -- review sort --out public/sort.html
```

Review needs [Chromium](REFERENCE.md#finding-chromium). Open the saved file, select the numeric comparator and step forward. Copy the link on a [hosted page](PUBLISHING.md) to give someone else that same state. Try `npm run rayner -- see sort --link '?order=numeric&step=result'` against your local version. Add `--json` to give an agent the same step. Ask it to explain why changing the order of the input preserved the result while changing the comparison changed it. [Choose a check for your next edit](DOMAIN-MODEL.md#iterate-on-one-question).

## Start your own

If you prefer a blank project, these commands run in a project with Rayner installed. The first check lists the unfinished parts.

```sh
npx rayner init --blank sort-as-text --question "Why does [10, 9, 1].sort() give [1, 10, 9]?"
npx rayner check sort-as-text/scene.ts
```

## Next

[Let the reader add numbers](WRITING.md) to the same example, [compare two cache policies](WORKED-EXAMPLES.md) or [build a machine](MACHINES.md) the reader can operate.
