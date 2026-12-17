import { setting, explain } from '../../../explain/index.ts';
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
      title: 'Two rules give the same order',
      caption: 'Text compares digits from the left. Numbers compare by size. For single digits the two rules agree, so this first result conceals which rule did the sorting. A second digit gives them room to disagree.',
      predict: test && { prompt: 'Which number makes the orders differ?', options: choices.map(row => String(row.n)), answer: String(test.n) },
      example: { Input: sample.join(', '), ...compare(sample) },
    });
    say('predict', {
      title: `Where will ${largest} first appear?`,
      line: test ? `With ${test.n}, text gives [${test.Text}] and numbers give [${test.Numbers}].` : 'Both rules gave the same order for both additions.',
      caption: `Text puts "10" before "4" because 1 precedes 4. Numbers put 10 after 4 because ten is larger. Adding 8 would put it between 7 and 9 under either rule. For the new input, compare ${largest} with each other value using the selected rule. Count how many come before it.`,
      predict: { options: places, answer: place },
      example: { Input },
    });
    say('result', {
      title: `Where did ${largest} first appear? ${place}.`, line: `Track ${largest} from position ${input.indexOf(largest) + 1} in Input to position ${first + 1} in Result.`,
      caption: `By default, sort() compares strings. ${copies}${numeric
        ? 'The unquoted keys are numbers. When a - b is negative, a comes first. Equal numbers tie.'
        : 'Read two quoted keys from the left. At the first difference, the earlier character goes first, even if it begins a much larger number. If one key starts with the other, the shorter key comes first.'
      } The order comes from the keys used for comparison.`,
      example: { Input, Keys, Result: result.join(', ') },
    });
  },
});
