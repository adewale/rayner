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
      title: 'A test that passes either way',
      caption: 'A colleague says JavaScript’s sort() puts numbers in order. You give it 4, 7 and 9. Out come 4, 7 and 9. Test passed.\n\nBut someone putting the labels “4”, “7” and “9” in dictionary order would have done exactly the same thing. You have room for one more number in your test. Would you add 8 or 10?',
      predict: test && { prompt: 'Which number makes the orders differ?', options: choices.map(row => String(row.n)), answer: String(test.n) },
      example: { Input: sample.join(', '), ...compare(sample) },
    });
    say('predict', {
      title: `Where will ${largest} first appear?`,
      line: test ? `With ${test.n}, text gives [${test.Text}] and numbers give [${test.Numbers}].` : 'Both rules gave the same order for both additions.',
      caption: `Eight slips between 7 and 9 either way. Ten is the interesting one. It’s bigger than all three numbers, yet “10” starts with a 1. As text it goes before “4”. As a number it goes after 9.\n\nTry [${Input}]. This time ${numeric ? 'we ask for numeric order with sort((a, b) => a - b)' : 'we call sort() with no arguments'}. How many values will come before ${largest}?`,
      predict: { options: places, answer: place },
      example: { Input },
    });
    // A shared first digit makes the next character do the work.
    const pair = ordered([31, 302], numeric).result;
    const marked = pair.map(n => numeric ? n : String(n).replace(/^3(.)/, '3[$1]'));
    say('result', {
      title: `Where did ${largest} first appear? ${place}.`, line: `Track ${largest} from position ${input.indexOf(largest) + 1} in Input to position ${first + 1} in Result.`,
      caption: `The result is [${result.join(', ')}]. ${copies}By default, sort() compares strings. ${numeric
        ? 'Our comparison function changes that. If a − b is negative, a comes first. Zero means a tie. So 31 comes before 302 even though “302” would win as text.'
        : 'Read from the left. “1” ends before “10”, so it comes first. “10” beats “9” at the first digit. Even “302” beats “31”. After the shared 3, the 0 comes before the 1.'
      }\n\nKeep 10 in the test. A good test makes the wrong rule give itself away.`,
      example: { Input, Keys, Result: result.join(', '), 'Another pair': marked.join(' < ') },
    });
  },
});
