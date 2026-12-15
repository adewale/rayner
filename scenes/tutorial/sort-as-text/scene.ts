import { Scene } from '../../../src/index.ts';
import { Machine, answerOf, setting, settingsOf, stage } from '../../../explain/index.ts';
import type { ExplainerMeta } from '../../../explain/index.ts';
import { beats, flight } from '../../../explain/drawing.ts';
import { EVENTS, bound, next, sorted, start, type State } from './model.ts';
import { drawSort } from './picture.ts';

export default class SortAsText extends Scene {
  static meta = {
    sources: ['https://tc39.es/ecma262/2025/#sec-sortcompare'],
  } satisfies ExplainerMeta;
  static settings = [setting('compare', 'Compare function', [['none', 'none'], ['numbers', '(a, b) => a - b']])];

  override state: State = start(settingsOf(this, SortAsText).compare);

  override async construct() {
    const s = stage(this);
    const { compare, values } = this.state;
    const asText = compare === 'none';
    const picture = s.view(drawSort, 'center');
    await this.step('ask', {
      title: 'Where does 10 go?',
      line: 'Predict where 10 lands relative to 1 and 9.',
      caption: `You call [${values.join(', ')}].sort(${asText ? '' : '(a, b) => a - b'}). Where does 10 land?`,
      predict: { options: ['First', 'Between 1 and 9', 'Last'], answer: sorted(values, compare).indexOf(10) },
    });
    await s.enter(picture, { describe: () => {
      const { values, sorted: visible } = this.state;
      const input = `Input ${values.join(', ')}.`;
      return visible ? `${input} As ${asText ? 'text' : 'numbers'}: ${sorted(values, compare).join(', ')}.` : input;
    } });

    await this.step('answer', {
      title: 'How 10 and 9 compare',
      predict: {
        prompt: 'Now add 100. Where will it land?',
        options: ['Before 1', 'Second', 'Third', 'Last'],
        answer: sorted([...values, 100], compare).indexOf(100),
      },
      line: 'Find 10 in each row and see which neighbours changed.',
      caption: asText
        ? `With no compare function, ${answerOf(this)}. Compare "1" with "10". They start alike, so the shorter string comes first. Now compare "10" with "9". The first different character decides it. "1" comes before "9". Length only decides when one string starts with the entire other string.`
        : `With no compare function, ${answerOf(this)}, and 10 would go before 9. (a, b) => a - b compares them as numbers: 9 minus 10 is negative, so 9 comes before 10. A positive result would put 9 after 10.`,
    });
    await s.change({ state: { ...this.state, sorted: true } });

    // The reader's buttons: each puts a number on the end of the array. Its sorted box flies down
    // from just under where the number joins the array, along the gap between the rows and down into
    // its place, over no other number, after the boxes it passes have made room.
    const machine = new Machine(this, {
      events: EVENTS,
      next,
      bound,
      transition: t => {
        const n = t.event.slice(4), c = t.choreograph(picture), [x] = c.to(`array:${n}`).center(), [to] = c.to(`sorted:${n}`).center();
        return beats(c, flight(c, `sorted:${n}`, [[x!, -0.2], [to!, -0.2]]), { fresh: [`sorted:${n}`], lead: ['array:', 'sorted:'] });
      },
      runTime: 2.2,
    });

    await this.step('add', {
      title: 'Add 100 and sort again',
      line: 'Press add: where will each number land?',
      caption: (asText ? 'As text, "100" begins with "10", so it falls between "10" and "9".' : 'As a number, 100 is the largest value.')
        + ' Suppose shorter numbers came first. Would 25 go before 9? Try add 25, then add 2. Switch the compare function and repeat. Which pair changes order, 2 and 25 or 9 and 25?',
    });
    await machine.send('add 100');
  }
}
