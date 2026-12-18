import type { Rectangle } from '../../../src/index.ts';
import type { DrawContext } from '../../../explain/drawing.ts';
import { Group, Brace, MathTex, Create, FadeIn, MoveAlongPath, Transform, keyed } from '../../../src/index.ts';
import { ArcBetweenPoints } from '../../../extras/index.ts';
import type { Vec } from '../../../src/index.ts';
import { explain } from '../../../explain/index.ts';
import { studio } from '../../../explain/testing.ts';
import { table } from '../../../explain/drawing.ts';
import { SUMS, others, sumStory, round } from './model.ts';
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
      example: this.state,
      draw: (st: SumState, s: DrawContext) =>
        new Group(table(s, ['You type', 'It prints'], [
          { key: 'sum', cells: [`${st.a} + ${st.b}`, st.prints] },
          { key: 'expected', cells: [st.expected, st.expectedPrints] },
          { key: 'equal', cells: [`${st.a} + ${st.b} == ${st.expected}`, String(st.equal)] },
        ], { key: 'printed', columns: { left: -6.9, gap: 1 }, at: [0, 1.9], gap: 1.2, size: 0.64 })),
      title: m.equal ? `${sum} == ${expected} is true, but not because the sum is exact` : `${sum} is not ${expected}`,
      line: 'At what point must JavaScript first round a number?',
      predict: {
        options: ['Before addition', 'At addition or later'],
        answer: m.stored.slice(0, 2).every(v => v.exact) ? 'At addition or later' : 'Before addition',
      },
      caption: `Your checkout test adds two prices, ${a} and ${b}, then compares the total with ${expected}. JavaScript prints ${m.prints}. The test ${m.equal ? 'passes' : 'fails'}.\n\nChange the second price by a tenth. Try ${expression(other)}. It prints ${other.prints}, so comparing it with ${other.expected} gives ${other.equal}. Why should a change of ten cents decide whether the totals match?` });
    say('stored', {
      render: paintStored,
      title: `${a} is kept as a nearby fraction, ${sides[0]}`,
      line: 'A finite double is a whole number divided by a power of two.',
      caption: `The first rounding happens before addition. JavaScript stores these numbers as binary64 values, often called doubles. A finite double is a whole number divided by a power of two.\n\nOne tenth needs a factor of five in the denominator. Its nearest double is ${first.fraction.num} over 2 to the power ${first.fraction.power}, ${sides[0]}. The stored ${b} is ${sides[1]}. What about the total you typed into the test?` });
    say('line', {
      render: paintLine,
      title: `${expected} falls in a gap between two doubles`,
      line: 'The ring marks the target as written. The dot marks where it is stored.',
      caption: `Imagine a ruler with a tick for each double. Near ${expected} the ticks are 2 to the power minus ${m.gap.power}, about ${m.gapDigits.slice(0, 20)}, apart.\n\nThe exact decimal ${expected} falls ${fraction(m.expectedAt % 1)} of the way across a gap. The nearest tick is the ${m.expectedTick === 0 ? 'lower' : 'upper'} one. That’s what the right side of == holds.` });
    say('predict', {
      render: paintPredict,
      title: 'The stored numbers add up between ticks',
      line: `Predict: the same double as ${expected}, or a different one?`,
      caption: `On the left, take the two stored fractions for ${a} and ${b} and add them on paper. The small changes in the inputs matter. Their sum falls exactly halfway across that same gap.\n\nThe machine must pick one tick. The lower tick ends in a binary 1, the upper in a 0. Which will it pick?`,
      // The reader commits before the sum is rounded; the answer is the model's.
      predict: { options: [`The same double as ${expected}`, 'A different double'], answer: m.equal ? `The same double as ${expected}` : 'A different double' } });
    say('round', {
      render: paintRound,
      title: m.equal ? `The sum is rounded ${upper ? 'up' : 'down'}, onto the double ${expected} is kept as` : `The sum is rounded ${upper ? 'up' : 'down'}, one double past ${expected}’s`,
      line: `${sum} == ${expected} is ${m.equal}. The dot stays put. The square rounds ${m.equal ? 'onto it' : 'to its neighbour'}.`,
      caption: `In binary64 addition, a tie always goes to the tick whose last binary digit is 0. Here it’s the upper one. Typing ${expected} picked the ${m.expectedTick === 0 ? 'lower' : 'upper'} tick.\n\n${this.answer}. Comparing the two stored numbers gives ${m.equal}. ${m.equal ? 'Both routes led to the same tick, even though both involved rounding.' : 'The two totals are neighbours, just one gap apart.'}` });
    say('print', {
      render: paintPrint,
      title: `The sum prints as ${m.prints}, the shortest name of its double`,
      line: 'Printing shows the fewest digits that tell a double from its neighbours.',
      caption: `Printing does not show every digit a double holds. JavaScript looks for the shortest decimal that will take you back to the same double when you type it in again.\n\n${m.equal ? `Typing ${expected} already takes you to the sum’s tick. A short receipt can hide a rounded total.` : `Typing ${expected} takes you to the lower tick. To get back to the upper one you need those extra digits in ${m.prints}.`}` });
    // 7. Other sums: which way the last rounding goes decides what a reader sees.
    const list = others();
    const position = { exact: 'On tick', below: 'Below half', above: 'Above half', tie: 'Halfway' };
    const storedInputs = { ...this.state, stored: m.stored.map(({ typed, double }) => ({ typed, double })) };
    const comparison = { ...storedInputs, ticks: m.ticks.map(t => t.double) };
    const midpoint = round({ num: (1n << 53n) + 1n, power: 53 });
    say('lower-even', {
      example: { ...comparison, lower: midpoint.below, upper: midpoint.above },
      draw: (st, s) => new Group(table(s, ['Tick', 'Prints as', 'Last bit'], [
        { key: 'lower', cells: ['Lower', String(st.lower), '0'] },
        { key: 'upper', cells: ['Upper', String(st.upper), '1'] },
      ], { key: 'tie', columns: { left: -6.6, gap: 1 }, at: [0, 1.6], gap: 1.2, size: 0.6 })),
      title: 'Which way does 1 + 2⁻⁵³ round?',
      line: 'The next double above 1 is a full gap of 2⁻⁵² away.',
      caption: `Both checkout examples round a halfway sum up. Would you bet on that happening again?\n\nStart at 1. The next double above it is 2⁻⁵² away. Adding 2⁻⁵³ takes you exactly halfway there, and both inputs are exact. This time the lower tick ends in 0 and the upper in 1.`,
      predict: { options: ['Lower', 'Upper'], answer: midpoint.chosen === midpoint.below ? 'Lower' : 'Upper' },
    });
    say('passing', {
      example: { ...comparison, others: list.filter(row => row.equal) },
      draw: (st: SumState & { others: typeof list }, s: DrawContext) => new Group(table(s, ['Sum', 'Compare with', 'Result'],
        st.others.map((row, i) => ({ key: String(i), cells: [row.sum, row.expected, String(row.equal)] })),
        { key: 'passing', columns: { left: -6.3, gap: 0.7 }, at: [0, 1.5], gap: 1.2, size: 0.62 })),
      title: 'Two ways to get a true comparison',
      line: 'Remove the rounding after addition. Keep the stored inputs.',
      caption: `This tie rounds down to 1. The rule goes by the last bit, whichever way that takes you.\n\nNow compare two passing tests. Both 0.1 + 0.3 == 0.4 and 0.5 + 0.25 == 0.75 give true. If you added the stored fractions on paper and skipped the final rounding, which would still pass?`,
      predict: {
        prompt: 'Which comparison still passes on paper?',
        options: [...list.filter(row => row.equal).map(row => row.sum), 'Both'],
        answer: list.find(row => row.equal && row.where === 'exact')!.sum,
      } });
    say('others', {
      example: { ...comparison, others: list },
      draw: (st: SumState & { others: typeof list }, s: DrawContext) =>
        new Group(table(s, ['Sum', 'Position', 'Prints as', 'Test'], st.others.map((o) => ({ key: o.sum.replace(/[^0-9]+/g, '-'), cells: [o.sum, position[o.where], o.prints, `${o.equal ? '=' : '≠'} ${o.expected}`] })),
          { key: 'others', columns: { left: -7.4, right: 7.4 }, at: [0, 2.3], gap: 1.15, size: 0.58 })),
      title: 'Whether a sum looks right depends on where it falls',
      line: 'Position shows where the stored inputs add up before the last rounding.',
      caption: `Of these sums, only ${list[3]!.sum} is exact. Two quarters plus one quarter make three quarters. Both ${list[0]!.sum} and ${list[1]!.sum} round up from halfway. Their targets round in opposite directions. And ${list[2]!.sum} lands one tick below ${list[2]!.expected}.\n\nFor the checkout, count whole cents within the safe integer range. Ten cents plus twenty cents makes exactly thirty, with no halfway choice to make.` });

    const { scene: canvas, stage: s } = studio(this);
    const prints = m.ticks.map((t) => t.prints);
    const left = -7.1;
    let at: (place: number) => Vec;
    let sumMark: Rectangle;

    async function paintStored() {
      canvas.state = storedInputs;
      const rowY = [1.9, 1.05, 0.2] as const;
      const typedFirst = startAt(s.drawing, a, [left, rowY[0]], { size: DIGITS, mono: true });
      const head = startAt(s.drawing, 'Stored values, with long decimals shortened', [left, 2.7], { soft: true });
      await s.action({ draw: [typedFirst, head] });
      // The typed digits stay where they are and the digits the machine keeps grow out of them.
      const keptFirst = keyed(digitsAt(s.drawing, first.digits, [left, rowY[0]]), 'kept:0');
      await canvas.play(new Transform(typedFirst, keptFirst, { match: 'text', runTime: 1.4 }));
      s.keep(keptFirst);
      const rest = m.stored.slice(1).map((v, i) => keyed(digitsAt(s.drawing, v.digits, [left, rowY[i + 1]!]), `kept:${i + 1}`));
      const notes = m.stored.map((v, i) => startAt(s.drawing, v.high ? 'high' : 'low', [5.2, rowY[i]!], { soft: true }));
      await s.action({ add: [...rest, ...notes], runTime: 0.5 });
      const said = startAt(s.drawing, `${a} is kept as exactly`, [left, -1.7]);
      const kept0 = keyed(new MathTex(`\\frac{${first.fraction.num}}{2^{${first.fraction.power}}}`, { display: true, fontSize: 0.95, color: s.look.ink, shaping: canvas.textShaping }), 'fraction');
      kept0.moveTo([said.box()![2] + 0.4, -1.7], [-1, 0]);
      await s.action({ add: [said, kept0], describe: `${a} is kept as exactly ${first.fraction.num} over 2 to the power ${first.fraction.power}` });
    }

    async function paintLine() {
      canvas.state = { ...comparison, expectedAt: m.expectedAt, expectedTick: m.expectedTick };
      const { line, marks, labels } = drawLine(s.drawing, prints);
      at = (place: number): Vec => line.n2p(place);
      // The gap, braced, with its width at the brace's tip: the last gap on the line, clear of the marks.
      const last = m.ticks.length - 1, gapBox = [at(last - 1)[0], LINE_Y - 0.1, at(last)[0], LINE_Y + 0.1] as const;
      const brace = keyed(new Brace([...gapBox], [0, 1], { stroke: s.look.soft, strokeWidth: 0.04 }), 'gap:brace');
      const width = keyed(new MathTex(`2^{-${m.gap.power}}`, { fontSize: 0.9, color: s.look.ink, shaping: canvas.textShaping }), 'gap:width');
      brace.putAtTip(width, 0.16);
      await s.action({ draw: [line, marks, labels], describe: `A number line with ${m.ticks.length} ticks, each a double; the first two are named by what they print as, ${prints[0]} and ${prints[1]}` });
      await s.action({ add: [brace, width], describe: `A brace over one gap between ticks: 2 to the power minus ${m.gap.power}` });
      const typedMark = keyed(ring(s.drawing, at(m.expectedAt)), 'mark:typed');
      const typedFlag = flag(s.drawing, `${expected}, as typed`, typedMark, m.expectedAt <= m.sumAt ? 'left' : 'right');
      await s.action({ add: [typedMark, typedFlag], describe: `A ring at ${expected} exactly as typed, ${fraction(m.expectedAt % 1)} of the way across a gap` });
      // The typed value stays where it is; a copy of its mark settles on the nearer double.
      const keptMark = keyed(stored(s.drawing, at(m.expectedTick)), 'mark:kept');
      await canvas.play(new Transform(typedMark, keptMark, { fromCopy: true, runTime: 0.9 }));
      s.keep(keptMark, { describe: `A dot on the tick ${expected} is kept as, the one that prints as ${prints[m.expectedTick]}` });
    }

    async function paintPredict() {
      canvas.state = { ...canvas.state, sumAt: m.sumAt, sumTick: null };
      sumMark = keyed(square(s.drawing, at(m.sumAt)), 'mark:sum');
      const sumFlag = flag(s.drawing, 'Exact sum of stored inputs', sumMark, m.expectedAt <= m.sumAt ? 'right' : 'left');
      await s.action({ add: [sumMark, sumFlag], describe: () => `A square for the exact sum of the two kept numbers, ${canvas.state.sumTick == null ? (m.rounded.where === 'tie' ? 'exactly halfway between two ticks' : 'between two ticks') : `rounded to the tick that prints as ${prints[canvas.state.sumTick]}`}` });
    }

    async function paintRound() {
      canvas.state.sumTick = m.sumTick;
      // A hop along an arc over the line, from where the exact sum lies to the tick it is kept as.
      const hop = new ArcBetweenPoints(at(m.sumAt), at(m.sumTick), { angle: upper ? -2.2 : 2.2, stroke: s.look.soft, strokeWidth: 0.04 });
      s.keep(keyed(hop, 'hop'), { describe: `An arc from the exact sum to the tick that prints as ${m.prints}` });
      await canvas.play(new Create(hop, { runTime: 0.5 }));
      await canvas.play(new MoveAlongPath(sumMark, hop, { runTime: 0.9 }));
    }

    async function paintPrint() {
      const digitsX = -2.9, rows = [2.2, 1.3, -0.3, -1.2] as const;
      const sumDigits = m.ticks[m.sumTick]!.digits, expectedDigits = third.digits;
      const longSum = keyed(digitsAt(s.drawing, sumDigits, [digitsX, rows[0]]), 'sum:kept');
      const longExpected = keyed(digitsAt(s.drawing, expectedDigits, [digitsX, rows[2]]), 'expected:kept');
      const names = ['Sum, kept', 'Sum, printed', `${expected}, kept`, `${expected}, printed`].map((t, i) => startAt(s.drawing, t, [left, rows[i]!], { soft: true }));
      await s.action({ draw: [longSum, longExpected, names[0]!, names[2]!] });
      // A copy of the kept digits travels down a row: the digits the print keeps move, the rest fade.
      const shorten = (long: typeof longSum, short: string, y: number, key: string) => {
        const from = long.copy(), to = keyed(startAt(s.drawing, short, [digitsX, y], { size: DIGITS, mono: true, bold: true }), key);
        canvas.add(from);
        return { play: new Transform(from, to, { match: 'text', runTime: 1.2 }), to };
      };
      const shortSum = shorten(longSum, m.prints, rows[1], 'sum:printed'), shortExpected = shorten(longExpected, m.expectedPrints, rows[3], 'expected:printed');
      await canvas.play(shortSum.play, shortExpected.play, new FadeIn(names[1]!, { runTime: 0.6 }), new FadeIn(names[3]!, { runTime: 0.6 }));
      s.keep(shortSum.to, shortExpected.to, names[1]!, names[3]!);
    }
  },
});
