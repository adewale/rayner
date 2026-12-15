import { Group, Arrow, Circle, Text, SurroundingRectangle, VMobject, keyed } from '../../../src/index.ts';
import type { Vec } from '../../../src/index.ts';
import { keyedParts } from '../../../explain/drawing.ts';
import { TYPE, label, tile, emphasised } from '../../../explain/drawing.ts';
import type { Stage, DrawContext, StagedStepsOptions, Look } from '../../../explain/index.ts';
import { LAST_PUSH, queueOrder, ringBound, type RingState } from './model.ts';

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

export function frames(stage: Stage, opts?: StagedStepsOptions): Promise<void> {
  const q = arrayQueue([1, 2, 3, 4, 5]),
    big = arrayQueue(Array.from({ length: 1000 }, (_, i) => i + 1));
  const x = (i: number) => (i - 2) * 2.3,
    TOP = 1.5,
    BOTTOM = -1.0,
    W = 2.0,
    H = 1.05;
  return stage.present([
    {
      id: 'shift',
      title: 'A queue in an array: each pop moves every value left',
      line: `Predict: how could pop take ${q.popped} without moving the other ${q.moved}?`,
      caption: `The simplest queue keeps its values in order in an array. Push writes at the end; pop takes the front, then copies every other value one slot left, as the language’s definition of Array.prototype.shift does. Popping from five values moves ${q.moved}; from a thousand, ${big.moved}. Engines may store some arrays differently, but these are the copies the definition describes. The order stays right because every pop pays for every value left behind.`,
      example: { before: q.before, after: q.after, popped: q.popped, moved: q.moved },
      draw: (st, s) => {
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
          keyed(label(s, `pop() returned ${st.popped} and moved ${st.moved} values`, { at: [0, -2.75], color: s.look.bad, size: 0.58 }), 'shift-result'),
        );
        return g;
      },
    },
  ], opts);
}

// ---------------------------------------------------------------- the ring, drawn from the machine's state

export const SLOTS = 5,
  C: Vec = [-4.3, -0.23],
  R = 1.8,
  SLOT = 0.56,
  /** Where push(v)'s argument waits before it is copied into the ring. */
  IN: Vec = [-1.25, 2.7];
const TAIL = '#7fc8b8';
/** Leave room below the pointer labels for a whole run of five pops. */
const TRAY_Y = -3.94, TOKEN = 0.46;
export const angle = (i: number) => Math.PI / 2 - (i * 2 * Math.PI) / SLOTS;
export const polar = (a: number, r: number): Vec => [C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r];
/** The value a push hands the buffer, read back from the operation the model ran ("push 6" -> 6). */
export const pushArg = (operation: unknown): number | null =>
  typeof operation === 'string' && operation.startsWith('push ') ? Number(operation.slice(5)) : null;

export const outcome = (st: RingState) => st.error ?? (st.returned ? `returned ${st.returned.join(', ')}` : 'ok');

/** The stage's colours the ring is drawn in: `emphasis` is the head pointer's and a pop's colour, `bad` a refusal's. */
export type Ink = Pick<Look, 'ink' | 'soft' | 'paper' | 'emphasis' | 'bad'>;

// Native pieces of the ring, rebuilt from a model snapshot.
const slotCircle = (k: Ink, filled: boolean, fresh = false) =>
  new Circle({
    radius: SLOT,
    fill: filled ? k.ink : k.paper,
    fillOpacity: filled ? 0.13 : 1,
    stroke: fresh ? TAIL : filled ? k.ink : k.soft,
    strokeWidth: fresh ? 0.05 : filled ? 0.035 : 0.025,
    ...(filled ? {} : { dashArray: '0.09 0.07' }),
  });
// Copies fly between the incoming View (View > token > ring, digit), stored
// values and tray tokens. A Transform pairs families tree by tree, so all three
// share that tree: ring morphs into ring and digit into digit.
/** A stored value: its number, and an unseen slot-sized ring a token's ring can grow into or out of. */
const stored = (k: Ink, v: number, at: Vec) =>
  new Group(
    new Group(
      new Circle({ radius: SLOT, fill: 'none', stroke: k.ink, strokeWidth: 0.03, opacity: 0 }).moveTo(at),
      new Text(String(v), { fontSize: TYPE.title, color: k.ink }).moveTo(at),
    ),
  );
const token = (k: Ink, v: number, refused: boolean) => {
  const color = refused ? k.bad : k.soft;
  const ring = new Circle({
    radius: TOKEN,
    fill: k.paper,
    stroke: color,
    strokeWidth: 0.03,
    ...(refused ? { dashArray: '0.08 0.06' } : {}),
  });
  return new Group(ring, new Text(String(v), { fontSize: TYPE.small, color: k.ink }).moveTo(ring.center()));
};
/** A refusal X around the digit: retain its four diagonal arms without striking through the value.
 * The outer corners are the former cross's, so tray spacing and the authored camera stay the same.
 */
function refusalCross(value: Group, k: Ink): VMobject {
  const ring = value.children[0]!, digit = value.children[1]!;
  const [left, bottom, right, top] = ring.box()!, [cx, cy] = ring.center();
  const rx = (right - left) * .95 / 2, ry = (top - bottom) * .95 / 2;
  const ink = digit.family().flatMap(part => !part.children.length && part.hasPoints() ? [part.box()!] : []);
  const width = .035;
  // One antialias pixel at the smallest supported phone (320 px, 16 px gutters), plus half the stroke.
  const clearance = width / 2 + 16 / (320 - 2 * 16);
  const dx = Math.max(...ink.flatMap(box => [Math.abs(box[0] - cx), Math.abs(box[2] - cx)])) + clearance;
  const dy = Math.max(...ink.flatMap(box => [Math.abs(box[1] - cy), Math.abs(box[3] - cy)])) + clearance;
  const stop = Math.max(dx / rx, dy / ry);
  const cross = new VMobject({ stroke: k.bad, strokeWidth: width, fill: 'none' });
  for (const x of [-1, 1]) for (const y of [-1, 1])
    cross.startNewPath([cx + x * rx, cy + y * ry]).addLineTo([cx + x * rx * stop, cy + y * ry * stop]);
  return cross;
}
/** A pointer at any angle round the ring: its arrow toward the slot there, its word upright beside it. */
export const pointerAt = (k: Ink, name: 'head' | 'tail', at: number) => {
  const a = at + (name === 'head' ? 0.22 : -0.22),
    color = name === 'head' ? k.emphasis : TAIL;
  const start = polar(a, R + 0.91),
    slot = polar(at, R),
    dir = [start[0] - slot[0], start[1] - slot[1]],
    len = Math.hypot(dir[0]!, dir[1]!),
    end: Vec = [slot[0] + (dir[0]! / len) * (SLOT + 0.07), slot[1] + (dir[1]! / len) * (SLOT + 0.07)];
  // Reuse the overview's H and T markers beside the arrows.
  const label = new Text(name === 'head' ? 'H' : 'T', { fontSize: TYPE.small, font: 'mono', color, weight: 'bold' }).moveTo(
    polar(a, R + 1.22),
  );
  return new Group(
    keyed(new Arrow(start, end, { stroke: color, strokeWidth: 0.035, tipLength: 0.16, tipWidth: 0.14 }), `ring:pointer:${name}:arrow`),
    label,
  );
};
export const pointer = (k: Ink, name: 'head' | 'tail', i: number) => pointerAt(k, name, angle(i));
/** An outline that stays on the slot an operation touched until the next operation. */
const mark = (k: Ink, i: number, color: string) =>
  new SurroundingRectangle(slotCircle(k, false).moveTo(polar(angle(i), R)), {
    buff: 0.09,
    cornerRadius: SLOT + 0.09,
    stroke: color,
    strokeWidth: 0.045,
  });

/**
 * The ring, drawn from the machine's state: every piece keyed, so a transition can move each. What it
 * marks is emphasis the phone's close-ups visit first and review holds to the caption: each outlined
 * slot, and the value the tray took last.
 */
export function drawRing(st: RingState, k: Ink): Group {
  const { add, group } = keyedParts();
  for (let i = 0; i < SLOTS; i++) {
    add(slotCircle(k, st.data[i] != null, st.reused[i]!).moveTo(polar(angle(i), R)), `ring:slot:${i}`);
    add(new Text(String(i), { fontSize: TYPE.small, font: 'mono', color: k.soft }).moveTo(polar(angle(i), R - 1.02)), `ring:index:${i}`);
  }
  st.data.forEach((v, i) => { if (v != null) add(stored(k, v, polar(angle(i), R)), `ring:value:${i}`); });
  add(pointer(k, 'head', st.head), 'ring:pointer:head');
  add(pointer(k, 'tail', st.tail), 'ring:pointer:tail');
  const colour = { push: TAIL, pop: k.emphasis, refused: k.bad } as const;
  for (const m of st.marks) add(emphasised(mark(k, m.slot, colour[m.kind]), `outlined: ${m.kind} at slot ${m.slot}`), `ring:mark:${m.slot}`);
  const v = pushArg(st.operation);
  // No argument (a pop): an unseen ring holds the place.
  add(v == null ? new Group(new Circle({ radius: TOKEN, opacity: 0 }).moveTo(IN)) : new Group(token(k, v, false)).moveTo(IN), `ring:incoming:${v ?? 'none'}`);
  if (st.operation != null) {
    if (v != null) add(new Text('v', { fontSize: TYPE.small, font: 'mono', color: k.soft }).moveTo([IN[0] - 0.8, IN[1]]), 'ring:arg');
    add(new Text(ringBound(st, 'push') ? `Limit ${LAST_PUSH}` : `Next ${st.next}`, { fontSize: TYPE.small, color: k.soft }).moveTo([-7.8, 2.86], [-1, 0]), `ring:next:${st.next}`);
  }
  if (st.tray) {
    const label = new Text(st.tray.refused ? 'Refused' : 'Popped', { fontSize: TYPE.small, color: k.soft }).moveTo([-7.65, TRAY_Y], [-1, 0]);
    add(label, `ring:tray:${st.tray.label}`);
    st.tray.values.forEach((value, i, all) => {
      const valueToken = token(k, value, st.tray!.refused);
      const bad = new Group(valueToken).moveTo([-5 + i * 0.97, TRAY_Y]);
      if (i === all.length - 1) emphasised(bad, `${st.tray!.label} ${value}`);
      add(bad, `ring:tray:${i}`);
      if (st.tray!.refused) add(refusalCross(valueToken, k), `ring:tray:${i}:cross`);
    });
  }
  return group();
}

/** What the ring shows, in words. */
export function sayRing(st: RingState): string {
  const why = { push: (i: number) => `in the tail colour, where ${st.data[i]} was just written`, pop: () => 'in the head colour, popped and now empty', refused: () => `in red, where ${st.operation} would have gone` };
  const said = [
    `A ring of five slots: ${st.data.map((v, i) => `slot ${i} ${v == null ? 'empty' : `holds ${v}`}`).join(', ')}`,
    `The head arrow points at slot ${st.head} and the tail arrow at slot ${st.tail}`,
    ...st.marks.map((m) => `Slot ${m.slot} is outlined ${why[m.kind](m.slot)}`),
  ];
  const v = pushArg(st.operation);
  if (v != null) said.push(`push(v) holds ${v}`);
  if (st.operation != null) said.push(ringBound(st, 'push') ?? `The next push hands it ${st.next}`);
  if (st.tray?.values.length)
    said.push(`Under the ring, ${st.tray.refused ? 'refused' : 'popped'}: ${st.tray.values.join(', ')}${st.tray.refused ? ', crossed out' : ''}`);
  return said.join('. ') + '.';
}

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
        label(s, `Head ${head}   Tail ${tail}`, { at: [x, -3.45], size: 0.62 }),
      ];
    }));
  }
  const g = new Group(), centre: Vec = [-3.6, -0.4], radius = 2.0;
  const at = (i: number, r: number = radius, offset = 0): Vec => [centre[0] + Math.cos(angle(i) + offset) * r, centre[1] + Math.sin(angle(i) + offset) * r];
  for (let i = 0; i < SLOTS; i++) {
    const marked = st.marks.find(m => m.slot === i), value = st.data[i];
    g.add(
      keyed(new Circle({ radius: 0.76, fill: value == null ? s.look.paper : s.look.raised, stroke: marked ? marked.kind === 'refused' ? s.look.bad : s.look.emphasis : st.reused[i] ? s.look.good : s.look.soft, strokeWidth: marked ? 0.075 : 0.035 }).moveTo(at(i)), `overview:slot:${i}`),
      keyed(new Text(value == null ? '–' : String(value), { fontSize: 0.8, color: s.look.ink }).moveTo([at(i)[0], at(i)[1] + 0.28]), `overview:value:${i}`),
      keyed(new Text(String(i), { fontSize: 0.6, font: 'mono', color: s.look.soft }).moveTo([at(i)[0], at(i)[1] + 1.1]), `overview:index:${i}`),
    );
  }
  for (const [name, slot, dx] of [['H', st.head, -0.24], ['T', st.tail, 0.24]] as const) {
    const [x, y] = at(slot);
    g.add(keyed(new Text(name, { fontSize: 0.6, color: name === 'H' ? s.look.emphasis : s.look.good }).moveTo([x + dx, y - 0.48]), `overview:marker:${name}`));
  }
  const order = queueOrder(st);
  const words = [
    ['Queue order', 0.62, 2.1], [order.join('  ') || 'empty', 0.8, 1.2],
    [`H head: ${st.head}   T tail: ${st.tail}`, 0.6, 0.25], [`Length: ${st.length} / ${SLOTS}`, 0.62, -0.65],
    [st.operation ? `${st.operation}: ${outcome(st)}` : 'No operation yet', 0.62, -1.65],
    [nextPush(st), 0.6, -2.5],
    [st.tray ? `${st.tray.refused ? 'Refused' : 'Popped'}: ${st.tray.values.join(' ')}` : 'No returned values', 0.6, -3.35],
  ] as const;
  words.forEach(([text, size, y], i) => g.add(keyed(new Text(text, { fontSize: size, color: i === 4 && st.error ? s.look.bad : s.look.ink }).moveTo([3.3, y]), `overview:readout:${i}`)));
  return g;
}

/** Words for the compact picture, without referring to the implementation's arrows or tray. */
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
