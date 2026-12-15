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

    const sample = [4, 7, 9];
    const compare = (values: number[]) => ({
      Text: ordered(values, false).result.join(', '),
      Numbers: ordered(values, true).result.join(', '),
    });
    const choices = [8, 10].map(n => ({ n, ...compare([...sample, n]) }));
    const test = choices.find(row => row.Text !== row.Numbers);

    await stage(this).steps([
      {
        id: 'sample', title: 'Can you tell which rule ran?',
        caption: 'Text compares digits from the left. Numbers compare by size. Think of a number that would separate the two rules.',
        predict: test && { prompt: 'Which number makes the orders differ?', options: choices.map(row => String(row.n)), answer: String(test.n) },
        state: { Input: sample.join(', '), ...compare(sample) },
      },
      {
        id: 'predict', title: `Where will ${largest} first appear?`,
        line: test ? `With ${test.n}, text gives [${test.Text}] and numbers give [${test.Numbers}].` : 'Both rules gave the same order for both additions.',
        caption: `Text puts "10" before "4" because 1 precedes 4. Both rules agree on 8. Find ${largest} in the Input row. Where will its first copy land ${numeric ? 'with a - b' : 'with no comparator'}?`,
        predict: { options: places, answer: place },
        state: { Input },
      },
      {
        id: 'result', title: `Where did ${largest} first appear? ${place}.`, line: `Track ${largest} from position ${input.indexOf(largest) + 1} in Input to position ${first + 1} in Result.`,
        caption: `By default, sort() compares strings. ${copies}${numeric
          ? 'The unquoted keys are numbers. When a - b is negative, a comes first. Equal numbers tie. Switch to None.'
          : 'Read two quoted keys from the left. At the first difference, the earlier character goes first, even if it begins a much larger number. If one key starts with the other, the shorter key comes first. Switch to numeric comparison.'
        } Does the first ${largest} stay in the same place?`,
        state: { Input, Keys, Result: result.join(', ') },
      },
    ]);
  }
}
