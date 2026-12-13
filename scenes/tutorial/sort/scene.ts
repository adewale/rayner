import { Scene } from '../../../src/index.ts';
import { setting, settingsOf, stage } from '../../../explain/index.ts';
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
