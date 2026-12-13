# Your first explainer

Why does JavaScript put 10 before 9? Change one thing at a time to find out.

## Before you start

Use the [quick start](../README.md#quick-start) to generate `sort` with Node 24 or later. If you stopped the preview, restart it with `npm run rayner -- preview sort --watch`. In an installed project use `npx rayner` for `npm run rayner --`.

## Try a different input

Open the result step with **Compare function** set to **None**. In `sort/model.ts`, change `[10, 9, 1]` to `[9, 10, 1]`. Where will 10 finish?

1. Save. The preview reloads. **Input** changes but **Result** stays `1, 10, 9`.
2. Select `(a, b) => a - b`. The quotes disappear from **Keys**. Now **Result** reads `1, 9, 10`.

**What changed the answer?** The comparison rule. Expand any file below to see how the starter works.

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

The scene uses one model result for both the prediction and the answer. Rayner draws a row for each field in `state`. To customise one step, give it a [drawing function](REFERENCE.md#stage). Keep its `id` stable so links survive edits.

<details>
<summary>sort/scene.ts · prediction and result</summary>

<!-- sort/scene.ts -->
```ts
import { Scene } from 'rayner';
import { setting, settingsOf, stage } from 'rayner/explain';
import { input, ordered } from './model.ts';

export default class Sort extends Scene {
  static meta = { sources: ['https://tc39.es/ecma262/#sec-comparearrayelements'] };
  static settings = [setting('order', 'Compare function', [['default', 'None'], ['numeric', '(a, b) => a - b']])];

  override async construct() {
    const numeric = settingsOf(this, Sort).order === 'numeric';
    const { keys, result } = ordered(input, numeric);
    const places = ['First', 'Middle', 'Last'];
    const Input = input.join(', ');
    const Keys = keys.map(k => JSON.stringify(k)).join(', ');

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
  for (const a of [input, [2, 9], [2, 10], [9, 90, 100, 9]]) {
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

</details>

“JavaScript always sorts numbers as strings” could pass the checks. The numeric example disproves it. Read the captions under both settings.

## Share a moment

Stop the preview. With [Chromium](REFERENCE.md#finding-chromium) available, save the reviewed page.

```sh
npm run rayner -- review sort --out public/sort.html
```

Open the saved file offline. To share the numeric result, copy its link on a [hosted page](PUBLISHING.md). Replay it locally with `npm run rayner -- see sort --link '?order=numeric&step=result'`. Append `--json` for an agent. [Choose your next check](DOMAIN-MODEL.md#iterate-on-one-question).

## Start your own

In a project with Rayner installed, create a blank example. Its first check lists what remains to write.

```sh
npx rayner init --blank sort-as-text --question "Why does [10, 9, 1].sort() give [1, 10, 9]?"
npx rayner check sort-as-text/scene.ts
```

## Next

[Let the reader add numbers](WRITING.md) to the same example, [compare two cache policies](WORKED-EXAMPLES.md) or [build a machine](MACHINES.md) the reader can operate.
