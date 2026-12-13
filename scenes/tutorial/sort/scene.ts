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

    await stage(this).steps([
      {
        id: 'predict', title: `Where will ${largest} go?`, line: 'Predict where it first appears after sorting.',
        caption: 'Look at the selected comparison rule. Will the largest number come last?',
        predict: { options: places, answer: places[result.indexOf(largest)]! },
        state: { Input },
      },
      {
        id: 'result', title: 'What did sort() compare?', line: 'Look for quotes in the Keys row.',
        caption: numeric ? 'By default, sort() compares strings. The quotes have gone because your comparator uses numbers. When a - b is negative, a comes first. Try None. Does the order change?'
          : 'By default, sort() compares strings. Compare the quoted keys from the left. The first different digit decides. If one key starts with the other, the shorter key comes first. Switch to numeric comparison. Does the order change?',
        state: { Input, Keys, Result: result.join(', ') },
      },
    ]);
  }
}
