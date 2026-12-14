import { Scene } from '../../../src/index.ts';
import { setting, settingsOf, stage } from '../../../explain/index.ts';
import { input, ordered } from './model.ts';

export default class Sort extends Scene {
  static meta = { sources: ['https://tc39.es/ecma262/#sec-comparearrayelements'] };
  static settings = [setting('order', 'Compare function', [['default', 'None'], ['numeric', '(a, b) => a - b']])];

  override async construct() {
    if (!Array.isArray(input) || input.length < 2 || input.length > 6 || ![...input].every(Number.isFinite))
      throw new Error('Choose 2 to 6 finite numbers, one per prediction button.');

    const numeric = settingsOf(this, Sort).order === 'numeric';
    const { keys, result } = ordered(input, numeric);
    const places = input.length === 3 ? ['First', 'Middle', 'Last'] : input.map((_, i) => `Position ${i + 1}`);
    const largest = Math.max(...input);
    const first = result.indexOf(largest), last = result.lastIndexOf(largest);
    const place = places[first]!;
    const copies = first === last ? '' : `The copies of ${largest} fill positions ${first + 1} to ${last + 1}. `;
    const Input = input.join(', ');
    const Keys = keys.map(k => JSON.stringify(k)).join(', ');

    await stage(this).steps([
      {
        id: 'predict', title: `Where will ${largest} first appear after sorting?`,
        caption: 'You gave sort() numbers. Must the largest go last? Check the selected rule. Count from the left, starting at 1. For a tie, choose the first copy.',
        predict: { options: places, answer: place },
        state: { Input },
      },
      {
        id: 'result', title: `Where did ${largest} first appear? ${place}.`, line: 'What did sort() compare? Look for quotes around the keys.',
        caption: `By default, sort() compares strings. ${copies}${numeric
          ? 'Your comparator uses numbers instead. When a - b is negative, a comes first. Equal numbers tie. Switch to None.'
          : 'Read two quoted keys from the left. At the first difference, the earlier character goes first, even if it begins a much larger number. If one key starts with the other, the shorter key comes first. Switch to numeric comparison.'
        } Does the first ${largest} stay in the same place?`,
        state: { Input, Keys, Result: result.join(', ') },
      },
    ]);
  }
}
