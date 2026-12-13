# Your first explainer

Why does JavaScript put 10 before 9? Change one thing at a time to find out.

## Before you start

Use the [quick start](../README.md#quick-start) to generate `sort` with Node 24 or later. If you stopped the preview, restart it with `npm run rayner -- preview sort --watch`. In an installed project use `npx rayner` for `npm run rayner --`.

## Try a different input

Open the result step with **Compare function** set to **None**. In `sort/model.ts`, start with `[10, 9, 1]`. Swap the first two numbers to get `[9, 10, 1]`. Where will 10 finish?

1. Save. The preview reloads. **Input** changes but **Result** stays `1, 10, 9`.
2. Select `(a, b) => a - b`. The quotes disappear from **Keys**. Now **Result** reads `1, 9, 10`.

Now try `[25, 4, 7]`. The question follows 25 automatically. With **None**, "25" comes before "4". With a numeric comparator, 25 goes last. Try `[4, 7, 9]` to find a case where the two rules agree.

The example takes three positive integers. If the largest appears twice, predict its first position. Expand any file below to see how it works.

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
    if (input.length !== places.length) throw new Error('Choose three numbers to predict first, middle or last.');
    const largest = Math.max(...input);
    const Input = input.join(', ');
    const Keys = keys.map(k => JSON.stringify(k)).join(', ');
    const place = places[result.indexOf(largest)]!;

    await stage(this).steps([
      {
        id: 'predict', title: `Where will ${largest} go?`, line: 'Predict where it first appears after sorting.',
        caption: 'Look at the selected comparison rule. Will the largest number come last?',
        predict: { options: places, answer: place },
        state: { Input },
      },
      {
        id: 'result', title: `Where did ${largest} land? ${place}.`, line: 'What did sort() compare? Look for quotes in the Keys row.',
        caption: `By default, sort() compares strings. ${numeric
          ? 'Your comparator uses numbers instead. When a - b is negative, a comes first. Switch to None.'
          : 'Read the quoted keys from the left. The first different digit decides. If one key starts with the other, the shorter key comes first. Switch to numeric comparison.'
        } Does ${largest} stay in the same place?`,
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
# Does JavaScript put the largest number last?

- **Reader:** A developer sorting three positive integers.
- **Answer:** By default, sort() compares strings
- **Changed condition:** Supply a numeric comparator for the same array.
- **Reader's own work:** Predict where the largest number first appears, then switch the comparison rule.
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
npx rayner init --blank sort-as-text --question "How does sort() order [10, 9, 1]?"
npx rayner check sort-as-text/scene.ts
```

## Next

[Let the reader add numbers](WRITING.md) to the same example, [compare two cache policies](WORKED-EXAMPLES.md) or [build a machine](MACHINES.md) the reader can operate.
