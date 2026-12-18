import { explain, setting } from '../../../explain/index.ts';
import { beats, flight } from '../../../explain/drawing.ts';
import { EVENTS, bound, next, sorted, start } from './model.ts';
import { drawSort } from './picture.ts';

export default explain({
  meta: {
    sources: ['https://tc39.es/ecma262/#sec-array.prototype.sort'],
  },
  settings: [setting('compare', 'Compare function', [['none', 'none'], ['numbers', '(a, b) => a - b']])],
  model: options => start(options.compare),
  shown: { sorted: false },
  draw: drawSort,
  describe: ({ values, compare }, shown) => {
    const input = `This run’s copy before sorting holds ${values.join(', ')}.`;
    return shown.sorted ? `${input} Both a and b name the same array. Its numbers in ${compare === 'none' ? 'text' : 'numeric'} order are ${sorted(values, compare).join(', ')}.` : input;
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
      title: 'Which page comes out second?',
      line: 'Predict where 10 lands relative to 1 and 9.',
      caption: `You’ve marked pages ${values.join(', ')} of a manual for printing. You want to pick them up in page order. The printer will follow whatever list you send.\n\nIn JavaScript, put the page numbers in an array called a. Save a copy with saved = [...a], then run b = a.sort(${asText ? '' : '(a, b) => a - b'}). What will the printer get?`,
      predict: { options: ['First', 'Between 1 and 9', 'Last'], answer: sorted(values, compare).indexOf(10) },
    });

    say('answer', {
      shown: { sorted: true },
      title: 'The list you send to the printer',
      predict: {
        prompt: 'Now add 100. Where will it land?',
        options: ['Before 1', 'Second', 'Third', 'Last'],
        answer: sorted([...values, 100], compare).indexOf(100),
      },
      line: asText ? '10 stays ahead of 9. 1 passes them both.' : '10 starts ahead of 9 and finishes behind it.',
      caption: asText
        ? `Page 1, then 10, then 9. With no compare function, ${this.answer}. “1” comes first because it’s the start of “10”. And “10” starts with a 1, which comes before 9.\n\nThe pages are still numbers. The quotes show how JavaScript compared them. Both a and b now name the same reordered array. Only saved remembers the old order.`
        : `Page 1, then 9, then 10. With no compare function, ${this.answer}. That would put “10” ahead of “9”. Our function subtracts the second page number from the first. Nine minus ten is negative, so 9 comes first.\n\nBoth a and b now name the same reordered array. Only saved remembers the old order.`,
    });

    say('add', {
      send: ['add 100'],
      title: 'A fresh list for each print run',
      line: 'Press add: where will each number land?',
      caption: `Start again with ${values.join(', ')} and add 100. Make a new saved copy before sorting. The earlier copy still has ${values.length} pages.\n\n`
        + (asText ? `The printer gets ${sorted([...values, 100], compare).join(', ')}. “100” starts with “10”, so it follows “10” but still beats “9”. For page order, use sort((a, b) => a - b).` : `The printer gets ${sorted([...values, 100], compare).join(', ')}. Leave out the comparison function and “100” follows “10” but still beats “9”.`)
        + '\n\nTry adding 25 and 2. Each addition starts a fresh run. The boxes show final positions. The browser may take a different route.',
    });
  },
});
