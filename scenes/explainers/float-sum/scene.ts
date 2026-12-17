import type { DrawContext } from '../../../explain/index.ts';
import { Group, Brace, MathTex, Create, FadeIn, MoveAlongPath, Transform, keyed } from '../../../src/index.ts';
import { ArcBetweenPoints } from '../../../extras/index.ts';
import type { Vec } from '../../../src/index.ts';
import { explain } from '../../../explain/index.ts';
import { illustrate } from '../lib/production.ts';
import { table } from '../../../explain/drawing.ts';
import { SUMS, others, sumStory } from './model.ts';
import type { Sum, SumState } from './model.ts';
import { DIGITS, LINE_Y, digitsAt, drawLine, flag, ring, square, startAt, stored } from './picture.ts';

const choices = [
  { value: 'two-tenths', ...SUMS['0.1+0.2'] },
  { value: 'three-tenths', ...SUMS['0.1+0.3'] },
] as const;
const expression = ({ a, b }: Sum) => `${a} + ${b}`;
/** A fraction of a gap, in words: the model's places are fifths and halves here. */
const fraction = (x: number) => ({ 0.2: 'a fifth', 0.4: 'two fifths', 0.5: 'half', 0.6: 'three fifths', 0.8: 'four fifths' })[Math.round(x * 10) / 10] ?? `${x.toFixed(2)}`;

const sums = choices.map(input => ({ choice: input.value, result: sumStory(input) }));

export default explain({
  meta: {
    // The fraction a double holds, and the gap between doubles, are typeset once by rayner snapshots.
    lettering: { math: true },
    sources: [
      'https://docs.python.org/3.12/tutorial/floatingpoint.html',
      'https://tc39.es/ecma262/2024/#sec-numeric-types-number-add',
      'https://docs.oracle.com/cd/E19957-01/806-3568/ncg_goldberg.html',
    ],
    claims: [
      { says: 'binary64 addition', test: 'model.test.ts: the exact sum of two doubles, rounded to the nearest with ties to even, is what CPython’s float addition gives' },
      { says: 'A tie always goes to the tick whose last binary digit is 0', test: 'model.test.ts: exactly halfway between two doubles, the one whose last bit is 0 is chosen' },
      { says: 'only 0.5 + 0.25 is exact', test: 'model.test.ts: the last step’s sums' },
      { says: 'Printing does not show every digit a double holds', test: 'model.test.ts: a typed decimal is stored as the double JavaScript reads it as, and prints back as the shortest decimal that names it' },
    ],
  },
  settings: [{
    id: 'sum', label: 'Sum', default: choices[0].value,
    options: choices.map(input => ({ value: input.value, label: expression(input) })),
  }] as const,
  style: 'nord', headingSize: 0.6,
  model: ({ sum }): SumState => {
    const { a, b, expected, equal, prints, expectedPrints } = sums.find(s => s.choice === sum)!.result;
    return { a, b, expected, equal, prints, expectedPrints, stored: [], ticks: [] };
  },
  narrative(say, { sum: choice }) {
    const m = sums.find(s => s.choice === choice)!.result;
    const { a, b, expected } = m, sum = expression(m);
    const other = sums.find(s => s.choice !== choice)!.result;
    const [first, , third] = m.stored;
    const sides = m.stored.map((v) => (v.high ? 'a little high' : 'a little low'));
    const upper = m.rounded.chosen === m.rounded.above;
    say('surprise', {
        title: m.equal ? `${sum} == ${expected} is true, but not because the sum is exact` : `${sum} is not ${expected}`,
        line: 'Rounding begins before the addition.',
        predict: {
          options: ['Before addition', 'At addition or later'],
          answer: m.stored.slice(0, 2).every(v => v.exact) ? 'At addition or later' : 'Before addition',
        },
        caption: `JavaScript prints ${m.prints} for ${sum}. Now try ${expression(other)}. It prints ${other.prints}, so comparing it with ${other.expected} gives ${other.equal}. JavaScript rounds the numbers as it reads them. Track two results separately. Where does it store the number on the right of ==? Where does the sum on the left land?` });
    say('stored', {
      title: `${a} is kept as a nearby fraction, ${sides[0]}`,
      line: 'A double is a whole number over a power of two.',
      caption: `A double, the machine’s number, holds a whole number divided by a power of two. One tenth is not such a fraction, just as one third has no finite decimal, so the machine keeps the nearest one it can: ${first.fraction.num} over 2 to the power ${first.fraction.power}, ${sides[0]}. ${b} is kept ${sides[1]} and ${expected} ${sides[2]}. ${this.answer}.` });
    say('line', {
      title: `${expected} falls in a gap between two doubles`,
      line: 'Ticks are doubles; between two ticks there is nothing to keep.',
      caption: `Three neighbouring doubles near ${expected}, drawn as ticks. Between ticks there is no number the machine can hold, and the gap here is 2 to the power minus ${m.gap.power}, about ${m.gapDigits.slice(0, 20)}. The ring marks ${expected} exactly as typed: it falls ${fraction(m.expectedAt % 1)} of the way across a gap, so it is kept as the nearer tick, the dot.` });
    say('predict', {
      title: 'The stored numbers add up between ticks',
      line: `Predict: the same double as ${expected}, or a different one?`,
      caption: `Now add the two numbers the machine kept for ${a} and ${b}, exactly, with no rounding. The result, the square, is not a double either: it falls ${m.rounded.where === 'tie' ? 'exactly halfway between two ticks' : `${fraction(m.rounded.along)} of the way across a gap`}. The machine has to keep one of the two. Will it be the tick ${expected} was kept as?`,
      // The reader commits before the sum is rounded; the answer is the model's.
      predict: { options: [`The same double as ${expected}`, 'A different double'], answer: m.equal ? `The same double as ${expected}` : 'A different double' } });
    say('round', {
      title: m.equal ? `The sum is rounded ${upper ? 'up' : 'down'}, onto the double ${expected} is kept as` : `The sum is rounded ${upper ? 'up' : 'down'}, one double past ${expected}’s`,
      line: `${sum} == ${expected} is ${m.equal}. The dot stays put. The square rounds ${m.equal ? 'onto it' : 'to its neighbour'}.`,
      caption: m.equal
        ? `A tie always goes to the tick whose last binary digit is 0, here the ${upper ? 'upper' : 'lower'} one. That is the tick ${expected} was kept as, so the machine holds one and the same double for both, and == compares doubles: true. Neither ${a}, ${b}, ${expected} nor the sum is exactly what was typed; the two roundings met.`
        : `A tie always goes to the tick whose last binary digit is 0, here the ${upper ? 'upper' : 'lower'} one. ${expected} was kept as the ${upper ? 'lower' : 'upper'} tick. So the machine holds two different doubles, one gap apart, and == compares doubles: false. Typing ${expected} rounded one way, and adding rounded the other.` });
    say('print', {
      title: `The sum prints as ${m.prints}, the shortest name of its double`,
      line: 'Printing shows the fewest digits that tell a double from its neighbours.',
      caption: m.equal
        ? `Printing does not show every digit a double holds. It shows the shortest decimal that reads back as the same double and no other. The sum’s double is the one ${expected} is kept as, so both print as ${m.prints}, and the digits after it stay hidden.`
        : `Printing does not show every digit a double holds. It shows the shortest decimal that reads back as the same double and no other. For the double ${expected} is kept as, that is ${m.expectedPrints}. The sum’s double is its neighbour, and nothing shorter than ${m.prints} names it without naming another. The extra digits were there all along; they show when two neighbours must be told apart.` });
    // 7. Other sums: which way the last rounding goes decides what a reader sees.
    const list = others();
    say('passing', {
      title: 'Two ways to get a true comparison',
      line: 'Remove the rounding after addition. Keep the stored inputs.',
      caption: 'Imagine adding the stored fractions on paper. Compare that answer with the stored value on the right. If they differ even slightly, the final rounding is what made the test pass. Try writing each input in quarters.',
      predict: {
        prompt: 'Which comparison still passes on paper?',
        options: [...list.filter(row => row.equal).map(row => row.sum), 'Both'],
        answer: list.find(row => row.equal && row.where === 'exact')!.sum,
      } });
    say('others', {
      title: 'Whether a sum looks right depends on where it falls',
      line: 'Four sums, what each prints as, and whether that is the decimal expected.',
      caption: `Two rows pass the equality test for different reasons. ${list[1]!.sum} rounds onto the double for ${list[1]!.expected}. Of these sums, only ${list[3]!.sum} is exact. Two quarters plus one quarter give exactly three quarters. The stored tenths need one more rounding after addition. ${list[2]!.sum} lands one tick below ${list[2]!.expected}’s double. For prices in whole cents, try adding 10 and 20 and comparing with 30. For measurements, choose a tolerance that fits the precision you need.` });

    illustrate(this, async function (s, showStep) {
      const ticks = m.ticks.map((t) => t.double), prints = m.ticks.map((t) => t.prints);

      // 1. The result that needs explaining, as a language prints it.
      await showStep('surprise', {
          example: this.state,
          draw: (st: SumState, s: DrawContext) =>
            new Group(table(s, ['You type', 'It prints'], [
              { key: 'sum', cells: [`${st.a} + ${st.b}`, st.prints] },
              { key: 'expected', cells: [st.expected, st.expectedPrints] },
              { key: 'equal', cells: [`${st.a} + ${st.b} == ${st.expected}`, String(st.equal)] },
            ], { key: 'printed', columns: { left: -6.9, gap: 1 }, at: [0, 1.9], gap: 1.2, size: 0.64 })) });

      // 2. What is kept for a typed decimal: the digits grow out of the ones typed.
      await showStep('stored');
      this.state = { ...this.state, stored: m.stored.map(({ typed, double }) => ({ typed, double })) };
      const rowY = [1.9, 1.05, 0.2] as const, left = -7.1;
      const typedFirst = startAt(s.drawing, a, [left, rowY[0]], { size: DIGITS, mono: true });
      const head = startAt(s.drawing, 'Typed, then what is kept, digit for digit', [left, 2.7], { soft: true });
      await s.action({ draw: [typedFirst, head] });
      // The typed digits stay where they are and the digits the machine keeps grow out of them.
      const keptFirst = keyed(digitsAt(s.drawing, first.digits, [left, rowY[0]]), 'kept:0');
      await this.play(new Transform(typedFirst, keptFirst, { match: 'text', runTime: 1.4 }));
      s.keep(keptFirst);
      const rest = m.stored.slice(1).map((v, i) => keyed(digitsAt(s.drawing, v.digits, [left, rowY[i + 1]!]), `kept:${i + 1}`));
      const notes = m.stored.map((v, i) => startAt(s.drawing, v.high ? 'high' : 'low', [5.2, rowY[i]!], { soft: true }));
      await s.action({ add: [...rest, ...notes], runTime: 0.5 });
      const said = startAt(s.drawing, `${a} is kept as exactly`, [left, -1.7]);
      const kept0 = keyed(new MathTex(`\\frac{${first.fraction.num}}{2^{${first.fraction.power}}}`, { display: true, fontSize: 0.95, color: s.look.ink, shaping: this.textShaping }), 'fraction');
      kept0.moveTo([said.box()![2] + 0.4, -1.7], [-1, 0]);
      await s.action({ add: [said, kept0], describe: `${a} is kept as exactly ${first.fraction.num} over 2 to the power ${first.fraction.power}` });

      // 3. The doubles as points on a line, with the typed decimal between two of them.
      await showStep('line');
      const comparison = { ...this.state, ticks };
      this.state = { ...comparison, expectedAt: m.expectedAt, expectedTick: m.expectedTick };
      const { line, marks, labels } = drawLine(s.drawing, prints);
      const at = (place: number): Vec => line.n2p(place);
      // The gap, braced, with its width at the brace's tip: the last gap on the line, clear of the marks.
      const last = m.ticks.length - 1, gapBox = [at(last - 1)[0], LINE_Y - 0.1, at(last)[0], LINE_Y + 0.1] as const;
      const brace = keyed(new Brace([...gapBox], [0, 1], { stroke: s.look.soft, strokeWidth: 0.04 }), 'gap:brace');
      const width = keyed(new MathTex(`2^{-${m.gap.power}}`, { fontSize: 0.9, color: s.look.ink, shaping: this.textShaping }), 'gap:width');
      brace.putAtTip(width, 0.16);
      await s.action({ draw: [line, marks, labels], describe: `A number line with ${m.ticks.length} ticks, each a double; the first two are named by what they print as, ${prints[0]} and ${prints[1]}` });
      await s.action({ add: [brace, width], describe: `A brace over one gap between ticks: 2 to the power minus ${m.gap.power}` });
      const typedMark = keyed(ring(s.drawing, at(m.expectedAt)), 'mark:typed');
      const typedFlag = flag(s.drawing, `${expected}, as typed`, typedMark, m.expectedAt <= m.sumAt ? 'left' : 'right');
      await s.action({ add: [typedMark, typedFlag], describe: `A ring at ${expected} exactly as typed, ${fraction(m.expectedAt % 1)} of the way across a gap` });
      // The typed value stays where it is; a copy of its mark settles on the nearer double.
      const keptMark = keyed(stored(s.drawing, at(m.expectedTick)), 'mark:kept');
      await this.play(new Transform(typedMark, keptMark, { fromCopy: true, runTime: 0.9 }));
      s.keep(keptMark, { describe: `A dot on the tick ${expected} is kept as, the one that prints as ${prints[m.expectedTick]}` });

      // 4. The exact sum of the two kept numbers, and the question.
      await showStep('predict');
      this.state = { ...this.state, sumAt: m.sumAt, sumTick: null };
      const sumMark = keyed(square(s.drawing, at(m.sumAt)), 'mark:sum');
      const sumFlag = flag(s.drawing, `${sum}, exactly`, sumMark, m.expectedAt <= m.sumAt ? 'right' : 'left');
      await s.action({ add: [sumMark, sumFlag], describe: () => `A square for the exact sum of the two kept numbers, ${this.state.sumTick == null ? (m.rounded.where === 'tie' ? 'exactly halfway between two ticks' : 'between two ticks') : `rounded to the tick that prints as ${prints[this.state.sumTick]}`}` });

      // 5. The rounding: the sum hops to the tick it is kept as.
      await showStep('round');
      this.state.sumTick = m.sumTick;
      // A hop along an arc over the line, from where the exact sum lies to the tick it is kept as.
      const hop = new ArcBetweenPoints(at(m.sumAt), at(m.sumTick), { angle: upper ? -2.2 : 2.2, stroke: s.look.soft, strokeWidth: 0.04 });
      s.keep(keyed(hop, 'hop'), { describe: `An arc from the exact sum to the tick that prints as ${m.prints}` });
      await this.play(new Create(hop, { runTime: 0.5 }));
      await this.play(new MoveAlongPath(sumMark, hop, { runTime: 0.9 }));

      // 6. Why it prints what it prints: the shortest decimal that names the double.
      await showStep('print');
      const digitsX = -2.9, rows = [2.2, 1.3, -0.3, -1.2] as const;
      const sumDigits = m.ticks[m.sumTick]!.digits, expectedDigits = third.digits;
      const longSum = keyed(digitsAt(s.drawing, sumDigits, [digitsX, rows[0]]), 'sum:kept');
      const longExpected = keyed(digitsAt(s.drawing, expectedDigits, [digitsX, rows[2]]), 'expected:kept');
      const names = ['Sum, kept', 'Sum, printed', `${expected}, kept`, `${expected}, printed`].map((t, i) => startAt(s.drawing, t, [left, rows[i]!], { soft: true }));
      await s.action({ draw: [longSum, longExpected, names[0]!, names[2]!] });
      // A copy of the kept digits travels down a row: the digits the print keeps move, the rest fade.
      const shorten = (long: typeof longSum, short: string, y: number, key: string) => {
        const from = long.copy(), to = keyed(startAt(s.drawing, short, [digitsX, y], { size: DIGITS, mono: true, bold: true }), key);
        this.add(from);
        return { play: new Transform(from, to, { match: 'text', runTime: 1.2 }), to };
      };
      const shortSum = shorten(longSum, m.prints, rows[1], 'sum:printed'), shortExpected = shorten(longExpected, m.expectedPrints, rows[3], 'expected:printed');
      await this.play(shortSum.play, shortExpected.play, new FadeIn(names[1]!, { runTime: 0.6 }), new FadeIn(names[3]!, { runTime: 0.6 }));
      s.keep(shortSum.to, shortExpected.to, names[1]!, names[3]!);
      const equalSums = { ...comparison, others: list.filter(row => row.equal) };
      await showStep('passing', {
        example: equalSums,
        draw: (st: typeof equalSums, s: DrawContext) => new Group(table(s, ['Sum', 'Compare with', 'Result'],
          st.others.map((row, i) => ({ key: String(i), cells: [row.sum, row.expected, String(row.equal)] })),
          { key: 'passing', columns: { left: -6.3, gap: 0.7 }, at: [0, 1.5], gap: 1.2, size: 0.62 })) });
      const allSums = { ...comparison, others: list };
      await showStep('others', {
        example: allSums,
        draw: (st: typeof allSums, s: DrawContext) =>
          new Group(table(s, ['Sum', 'Prints as', 'Against'], st.others.map((o) => ({ key: o.sum.replace(/[^0-9]+/g, '-'), cells: [o.sum, o.prints, `${o.equal ? 'equals' : 'not'} ${o.expected}`] })),
            { key: 'others', columns: { left: -7.1, gap: 0.7 }, at: [0, 2.3], gap: 1.15, size: 0.58 })) });
    });
  },
});
