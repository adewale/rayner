// How the string-length explainer draws a word taken apart: a cell for each code point, its number
// and what it is under it, its bytes in boxes under those, and the same cells drawn close together
// where they make one character. A cell is a shape with its glyph centred on it (the engine's
// Labeled), keyed by the code point's place in the word, so the cells that regroup are the same cells.
import { Group, Labeled, Rectangle, SurroundingRectangle, Text, keyed } from '../../../src/index.ts';
import type { Vec } from '../../../src/index.ts';
import type { DrawContext } from '../../../explain/drawing.ts';
import { TYPE, tile } from '../../../explain/drawing.ts';
import { apart, byteHex } from './model.ts';
import type { Apart, LengthState } from './model.ts';

/** The size of every word on the picture, of a glyph in its cell, and of a cell. */
const SIZE = 0.56, GLYPH = 1;
export const CELL = 1.5;
/**
 * A lone mark is drawn on a dotted ring, as type specimens show one. The shaper puts the ring under a
 * lone Devanagari mark itself; for a Hebrew or Arabic mark the ring (U+25CC) is written before it.
 */
const DOTTED = String.fromCodePoint(0x25cc);
const ringed = (cp: number) => cp >= 0x0900 && cp <= 0x097f;

/** Words centred at `at`. */
export const words = (s: DrawContext, value: string, at: Vec, { size = SIZE, soft = false, mono = false, bold = false } = {}): Text =>
  new Text(value, { fontSize: size, color: soft ? s.look.soft : s.look.ink, ...(mono ? { font: 'mono' as const } : {}), ...(bold ? { weight: 'bold' as const } : {}), shaping: s.shaping }).moveTo(at);

/** One cell: a rounded square with `shown` centred on it. */
function cell(s: DrawContext, shown: string, at: Vec, key: string): Labeled<Rectangle, Text> {
  const shape = new Rectangle({ width: CELL, height: CELL, cornerRadius: 0.14, fill: s.look.raised, fillOpacity: 1, stroke: s.look.rule, strokeWidth: 0.04 });
  const glyph = new Text(shown, { fontSize: GLYPH, color: s.look.ink, shaping: s.shaping });
  return keyed(new Labeled(shape, glyph).moveTo(at), key);
}

/** What a lone code point is drawn as: itself, or on a dotted ring when it is a mark. */
const alone = (part: Apart['parts'][number]): string => (part.kind === 'letter' || ringed(part.cp) ? part.char : DOTTED + part.char);

/** Where each code point's cell stands when the cells are evenly spaced, `pitch` apart, about x = 0. `rtl` runs them from the right. */
function spread(count: number, pitch: number, rtl = false): number[] {
  return Array.from({ length: count }, (_, i) => (rtl ? -1 : 1) * (i - (count - 1) / 2) * pitch);
}

/**
 * Where each code point's cell stands when the cells of one character touch and characters stand
 * 1.3 units apart, about x = 0: the same cells, regrouped.
 */
function grouped(word: Apart): number[] {
  const xs: number[] = [];
  let x = 0;
  word.parts.forEach((part, i) => {
    if (i && part.cluster !== word.parts[i - 1]!.cluster) x += 1.3;
    xs.push(x + CELL / 2);
    x += CELL;
  });
  return xs.map((v) => v - x / 2);
}

/** The cells of a word's code points at the given x places, on the line y. Keyed `<key>:<index>`. */
function cells(s: DrawContext, word: Apart, xs: readonly number[], y: number, key: string): Group {
  return new Group(...word.parts.map((part, i) => cell(s, alone(part), [xs[i]!, y], `${key}:${i}`)));
}

/** Under each cell: the code point's number, and what it is. Keyed `<key>:hex:<index>` and `<key>:kind:<index>`. */
function names(s: DrawContext, word: Apart, xs: readonly number[], y: number, key: string): Group {
  return new Group(...word.parts.flatMap((part, i) => [
    keyed(words(s, part.hex, [xs[i]!, y], { mono: true }), `${key}:hex:${i}`),
    keyed(words(s, part.kind, [xs[i]!, y - 0.66], { soft: true }), `${key}:kind:${i}`),
  ]));
}

const apartX = (w: Apart) => spread(w.points, 2.35);
const ringNote = 'Dotted ring: the letter a mark or a joiner sits on';

/** Only this row stays through all three Hindi views, so its six cells travel together. */
export function pointRow({ text, view }: LengthState, s: DrawContext) {
  const w = apart(text);
  return view === 'characters' ? cells(s, w, grouped(w), 0.2, 'cp') : cells(s, w, apartX(w), 1.7, 'cp');
}

export function identifiers({ text }: LengthState, s: DrawContext) {
  const w = apart(text);
  return names(s, w, apartX(w), 0.45, 'cp').add(words(s, ringNote, [0, -1.05], { soft: true }));
}

export function storage({ text }: LengthState, s: DrawContext) {
  const w = apart(text), xs = apartX(w);
  return new Group(...w.parts.flatMap((part, i) => part.bytes.map((b, k) =>
    tile(s, byteHex(b), { at: [xs[i]!, -1.95 - k * 0.9], key: `cp:byte:${i}:${k}`, width: 1.2, raised: true, size: TYPE.small, mono: true, active: i === 0 }))));
}

export function characterGroups({ text }: LengthState, s: DrawContext) {
  const w = apart(text), xs = grouped(w);
  const groups = w.read.flatMap((glyph, k) => {
    const points = w.parts.filter(p => p.cluster === k);
    const first = xs[points[0]!.index]!, last = xs[points.at(-1)!.index]!, center = (first + last) / 2;
    return [
      keyed(new SurroundingRectangle([first - CELL / 2, 0.2 - CELL / 2, last + CELL / 2, 0.2 + CELL / 2],
        { buff: 0.14, cornerRadius: 0.2, stroke: s.look.emphasis, strokeWidth: 0.06 }), `character:${k}`),
      keyed(words(s, glyph, [center, 2.15], { size: 1.3 }), `read:${k}`),
      keyed(words(s, String(points.length), [center, -1.3], { size: 0.8, bold: true }), `count:${k}`),
    ];
  });
  return new Group(...groups, words(s, 'code points in each character', [0, -2.2], { soft: true }));
}

const pointNames = (w: Apart) => w.parts.map(p => `${p.hex} ${p.kind}`).join(', ');

export function describeHindi({ text, view }: LengthState) {
  const w = apart(text);
  if (view === 'characters') {
    const groups = w.read.map((c, i) => `${c} from ${w.parts.filter(p => p.cluster === i).length}`);
    return `The same ${w.points} cells slide together. Each character sits over its code points. ${groups.join(', ')}.`;
  }
  const labels = `${w.points} cells, one for each code point of ${text}. Under each cell, its number and kind. ${pointNames(w)}. ${ringNote}.`;
  const first = w.parts[0]!;
  return view === 'bytes'
    ? `${labels} Each column gives three UTF-8 bytes, first byte on top. The first column, ${first.hex}, reads ${first.bytes.map(byteHex).join(' ')}.`
    : labels;
}

export const shalom = {
  draw({ text, view }: LengthState, s: DrawContext) {
    const w = apart(text);
    const row = new Group(keyed(words(s, text, [0, 2.3], { size: 1.35 }), 'word'));
    if (view === 'characters') {
      const xs = spread(w.characters, 2.6, true);
      return row.add(...w.read.map((c, k) => cell(s, c, [xs[k]!, 0.2], `he:character:${k}`)),
        words(s, 'shalom: a greeting, read from the right', [0, -1.25], { soft: true }));
    }
    const xs = spread(w.points, 2.2, true);
    return row.add(cells(s, w, xs, 0.2, 'he:cp'), names(s, w, xs, -1.05, 'he:cp'));
  },
  describe(state: LengthState) {
    return state.view === 'characters'
      ? `${state.text}, shalom, and its ${state.characters} characters in cells, read from the right.`
      : `${state.points} cells, one for each code point of ${state.text}. From the right, ${pointNames(apart(state.text))}.`;
  },
};
