import { explain, setting } from '../../../explain/index.ts';
import { beats, flight } from '../../../explain/drawing.ts';
import { EVENTS, bound, next, sorted, start } from './model.ts';
import { drawSort } from './picture.ts';

export default explain({
  meta: {
    sources: ['https://tc39.es/ecma262/2025/#sec-sortcompare'],
  },
  settings: [setting('compare', 'Compare function', [['none', 'none'], ['numbers', '(a, b) => a - b']])],
  model: options => start(options.compare),
  shown: { sorted: false },
  draw: drawSort,
  describe: ({ values, compare }, shown) => {
    const input = `Input ${values.join(', ')}.`;
    return shown.sorted ? `${input} As ${compare === 'none' ? 'text' : 'numbers'}: ${sorted(values, compare).join(', ')}.` : input;
  },
  events: EVENTS, next, bound,
  // Make room first, then fly the new box along the gap between the rows and down into place.
  transition(c, { event }) {
    const n = event.slice(4);
    const [x] = c.to(`array:${n}`).center();
    const [to] = c.to(`sorted:${n}`).center();
    return beats(c, flight(c, `sorted:${n}`, [[x!, -0.2], [to!, -0.2]]), { fresh: [`sorted:${n}`], lead: ['array:', 'sorted:'] });
  },
  runTime: 2.2,
  narrative(say, options) {
    const { values } = this.state;
    const { compare } = options;
    const asText = compare === 'none';
    say('ask', {
      title: 'One array, two meanings of order',
      line: 'Predict where 10 lands relative to 1 and 9.',
      caption: `You call [${values.join(', ')}].sort(${asText ? '' : '(a, b) => a - b'}). The number 10 is larger than 9, but the first digit of 10 is smaller. That makes this little array a good way to see what the comparison uses.`,
      predict: { options: ['First', 'Between 1 and 9', 'Last'], answer: sorted(values, compare).indexOf(10) },
    });

    say('answer', {
      shown: { sorted: true },
      title: 'How 10 and 9 compare',
      predict: {
        prompt: 'Now add 100. Where will it land?',
        options: ['Before 1', 'Second', 'Third', 'Last'],
        answer: sorted([...values, 100], compare).indexOf(100),
      },
      line: asText ? '10 stays ahead of 9. 1 passes them both.' : '10 starts ahead of 9 and finishes behind it.',
      caption: asText
        ? `With no compare function, ${this.answer}. The string "1" comes first because it is a prefix of "10". Comparing "10" with "9" stops at the first digit. The "1" in "10" puts it ahead of "9". A longer string can come earlier.`
        : `With no compare function, ${this.answer}, and 10 would go before 9. (a, b) => a - b compares them as numbers: 9 minus 10 is negative, so 9 comes before 10. A positive result would put 9 after 10.`,
    });

    say('add', {
      send: ['add 100'],
      title: 'Add 100 and sort again',
      line: 'Press add: where will each number land?',
      caption: (asText ? '100 joins the end of the input. In the sorted row, "100" follows its prefix "10" but comes before "9". So 9 stays last even with a longer key in the row.' : '100 joins the end of both rows. As a number it belongs after 10, so the first three results keep their places.')
        + ' Adding digits on the right can make a number ten times larger without changing its first digit. That is why the two orders can keep drifting apart.',
    });
  },
});
