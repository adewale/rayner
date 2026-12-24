import { Group, Arrow, Circle, Text, keyed } from '../../../src/index.ts';
import type { Vec } from '../../../src/index.ts';
import { TYPE, label, tile } from '../../../explain/drawing.ts';
import type { DrawContext } from '../../../explain/drawing.ts';
import { queueOrder, ringBound, type RingState } from './model.ts';

/**
 * The queue a ring buffer replaces: values kept in array order, popped with
 * Array.prototype.shift, which takes the first value and moves each later one
 * a slot left. The counts are what real arrays report after the shift: the copies ECMAScript's
 * definition of shift describes, not timings, since engines may store arrays differently.
 */
export function arrayQueue(values: readonly number[]) {
  const after = [...values];
  const popped = after.shift()!;
  // shift moves every value behind the first: as many moves as values remain.
  return { before: [...values], after, popped, moved: after.length };
}

export function shiftExample() {
  const q = arrayQueue([1, 2, 3, 4, 5]),
    big = arrayQueue(Array.from({ length: 1000 }, (_, i) => i + 1));
  const x = (i: number) => (i - 2) * 2.3,
    TOP = 1.5,
    BOTTOM = -1.0,
    W = 2.0,
    H = 1.05;
  return {
    kind: 'short' as const,
    title: 'Why move four values to remove one?',
    line: `How could a queue take job ${q.popped} without moving the other ${q.moved}?`,
    caption: `Five print jobs are waiting in an array. The array’s shift() sends job ${q.popped} to the printer. If the next job must occupy slot 0, the other ${q.moved} jobs each need to move one slot left.\n\nWith a thousand jobs, the rule for Array.prototype.shift describes ${big.moved} copies. An engine can optimise that work. Could we design a queue where removing the first job leaves the others exactly where they are?`,
    example: q,
    draw: (st: typeof q, s: DrawContext) => {
      const g = new Group();
      st.before.forEach((v, i) =>
        g.add(
          tile(s, v, { at: [x(i), TOP], width: W, height: H, size: 0.7, key: `array:${i}`, bad: i === 0 }),
          label(s, `slot ${i}`, { at: [x(i), TOP + 0.95], color: s.look.soft, size: TYPE.small }),
        ),
      );
      st.before.forEach((_, i) => {
        const v = st.after[i];
        g.add(tile(s, v ?? 'empty', { at: [x(i), BOTTOM], width: W, height: H, size: v == null ? TYPE.small : 0.7, key: `array-after:${i}` }));
      });
      // One arrow per value shift moves: slot i + 1 to slot i.
      for (let i = 0; i < st.moved; i++)
        g.add(
          new Arrow([x(i + 1) - 0.35, TOP - H / 2 - 0.08], [x(i) + 0.35, BOTTOM + H / 2 + 0.08], {
            stroke: s.look.emphasis,
            strokeWidth: 0.04,
            tipLength: 0.2,
            tipWidth: 0.17,
          }),
        );
      g.add(
        keyed(label(s, `shift() returned ${st.popped} and moved ${st.moved} values`, { at: [0, -2.75], color: s.look.bad, size: 0.58 }), 'shift-result'),
      );
      return g;
    },
  };
}

// ---------------------------------------------------------------- the ring, drawn from the machine's state

export const SLOTS = 5;
const angle = (i: number) => Math.PI / 2 - (i * 2 * Math.PI) / SLOTS;
const outcome = (st: RingState) => st.error ?? (st.returned ? `returned ${st.returned.join(', ')}` : 'ok');

const nextPush = (st: RingState) => ringBound(st, 'push') ? 'No more pushes' : `Next push: ${st.next}`;

/** The whole argument at phone size: fixed slots, markers, queue order and the last outcome. */
export function drawOverview(st: RingState, s: DrawContext, full: RingState): Group {
  if (st.operation === null) {
    // Show only the observable markers. Slot contents would give the game away.
    const pair = [st, full];
    return new Group(...pair.flatMap(({ head, tail }, i) => {
      const x = i ? 3.6 : -3.6;
      return [
        label(s, `Ring ${i + 1}`, { at: [x, 2.47], size: 0.68 }),
        ...Array.from({ length: SLOTS }, (_, n) => {
          const at: Vec = [x + 1.95 * Math.cos(angle(n)), -0.68 + 1.95 * Math.sin(angle(n))];
          return keyed(new Group(
            new Circle({ radius: 0.78, stroke: s.look.soft, strokeWidth: 0.04 }).moveTo(at),
            label(s, n === head && n === tail ? 'H T' : '?', { at, size: 0.64, color: n === head ? s.look.emphasis : s.look.ink }),
          ), `hidden:${i}:${n}`);
        }),
        label(s, `Next read ${head} · write ${tail}`, { at: [x, -3.45], size: 0.62 }),
      ];
    }));
  }
  const g = new Group(), centre: Vec = [-3.6, -0.4], radius = 2.0;
  const at = (i: number, r: number = radius, offset = 0): Vec => [centre[0] + Math.cos(angle(i) + offset) * r, centre[1] + Math.sin(angle(i) + offset) * r];
  for (let i = 0; i < SLOTS; i++) {
    const marked = st.marks.find(m => m.slot === i), value = st.data[i];
    g.add(
      keyed(new Circle({ radius: 0.76, fill: value == null ? s.look.paper : s.look.raised, stroke: marked ? marked.kind === 'refused' ? s.look.bad : s.look.emphasis : st.reused[i] ? s.look.good : s.look.soft, strokeWidth: marked ? 0.075 : 0.035 }).moveTo(at(i)), `overview:slot:${i}`),
      keyed(new Text(value == null ? '–' : String(value), { fontSize: 0.69, color: s.look.ink }).moveTo([at(i)[0], at(i)[1] + 0.28]), `overview:value:${i}`),
      keyed(new Text(String(i), { fontSize: 0.6, font: 'mono', color: s.look.soft }).moveTo([at(i)[0], at(i)[1] + 1.13]), `overview:index:${i}`),
    );
  }
  for (const [name, slot, dx] of [['H', st.head, -0.24], ['T', st.tail, 0.24]] as const) {
    const [x, y] = at(slot);
    g.add(keyed(new Text(name, { fontSize: 0.6, color: name === 'H' ? s.look.emphasis : s.look.good }).moveTo([x + dx, y - 0.52]), `overview:marker:${name}`));
  }
  const order = queueOrder(st);
  const words = [
    ['Queue order', 0.62, 2.1], [order.join('  ') || 'empty', 0.8, 1.2],
    [`Next read ${st.head} · write ${st.tail}`, 0.6, 0.25], [`Length: ${st.length} / ${SLOTS}`, 0.62, -0.65],
    [st.operation ? `${st.operation}: ${outcome(st)}` : 'No operation yet', 0.62, -1.65],
    [nextPush(st), 0.6, -2.5],
    [st.tray ? `${st.tray.refused ? 'Refused' : 'Popped'}: ${st.tray.values.join(' ')}` : 'No returned values', 0.6, -3.35],
  ] as const;
  words.forEach(([text, size, y], i) => g.add(keyed(new Text(text, { fontSize: size, color: i === 4 && st.error ? s.look.bad : s.look.ink }).moveTo([3.3, y]), `overview:readout:${i}`)));
  return g;
}

/** The picture in words. */
export function sayOverview(st: RingState): string {
  if (st.operation === null) return 'Two five-slot rings. Both markers point at slot zero in both rings. Contents and counts are hidden.';
  const order = queueOrder(st);
  return [
    `Five fixed slots: ${st.data.map((value, i) => `${i} holds ${value ?? 'nothing'}`).join(', ')}`,
    `H marks head ${st.head}; T marks tail ${st.tail}; length ${st.length} of ${SLOTS}`,
    `Queue order: ${order.join(', ') || 'empty'}`,
    `Last operation: ${st.operation ?? 'none'}${st.error ? `, ${st.error}` : st.returned ? `, returned ${st.returned.join(', ')}` : ''}`,
    nextPush(st),
    ...(st.tray ? [`${st.tray.refused ? 'Refused' : 'Popped'} values: ${st.tray.values.join(', ')}`] : []),
    ...st.marks.map(mark => `Slot ${mark.slot} is emphasized after ${mark.kind}`),
  ].join('. ') + '.';
}
