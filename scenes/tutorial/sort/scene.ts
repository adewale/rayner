import { Scene } from '../../../src/index.ts';
import { setting, settingsOf, stage } from '../../../explain/index.ts';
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
