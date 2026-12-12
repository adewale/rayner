import { Scene } from '../../../src/index.ts';
import { settingsOf, stage } from '../../../explain/index.ts';
import { input, key, ordered } from './model.ts';

export default class Sort extends Scene {
  static meta = { sources: ['https://tc39.es/ecma262/#sec-comparearrayelements'] };
  static settings = [{
    id: 'order', label: 'Compare function', default: 'default',
    options: [{ value: 'default', label: 'None' }, { value: 'numeric', label: '(a, b) => a - b' }],
  }] as const;

  override async construct() {
    const numeric = settingsOf(this, Sort).order === 'numeric';
    const result = ordered(input, numeric);
    const places = ['First', 'Middle', 'Last'];
    const Input = input.join(', ');
    const Keys = input.map(n => JSON.stringify(key(n, numeric))).join(', ');

    await stage(this).steps([
      {
        id: 'predict', title: 'Where will 10 go?', line: 'Predict its place after sorting.',
        caption: numeric ? 'Pass (a, b) => a - b to sort().' : 'Call sort() without a comparison function.',
        predict: { options: places, answer: places[result.indexOf(10)]! },
        state: { Input },
      },
      {
        id: 'result', title: numeric ? '10 is larger than 9' : 'Compare the first digits',
        line: numeric ? '10 - 9 is positive.' : '"10" starts with "1".',
        caption: numeric ? 'By default, sort() compares strings. Your function compares numbers instead.'
          : 'By default, sort() compares strings. "1" comes before "10", and both start with a smaller digit than "9". Try the numeric comparison.',
        state: { Input, Keys, Result: result.join(', ') },
      },
    ]);
  }
}
