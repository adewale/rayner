import type { Mobject } from '../../../src/index.ts';
import type { DrawContext } from '../../../explain/drawing.ts';
import { SPACE, TYPE, tile, label } from '../../../explain/drawing.ts';
import { sorted, type State } from './model.ts';

/** A box's width, and where row `y`'s boxes stand: centred on the stage, SPACE.s apart. */
const WIDTH = 1.9;
const row = (count: number) => (i: number) => (i - (count - 1) / 2) * (WIDTH + SPACE.s);

/** One number as a raised box: one group, its two parts keyed `<key>:box` and `<key>:label`. */
const numberBox = (s: DrawContext, text: string, at: [number, number], key: string) => tile(s, text, { at, key, width: WIDTH, raised: true, size: TYPE.small });

/**
 * The saved snapshot, and under it the comparison keys in the order sort() writes back to a. With
 * no compare function the sorted row shows each number as the string sort() compares, in quotes.
 * Every box is keyed by its number, so when a number joins, the boxes it passes slide aside.
 */
export function drawSort(st: State, s: DrawContext, shown: { sorted: boolean }) {
  const parts: Record<string, Mobject> = {};
  const across = row(st.values.length);
  parts['array:name'] = label(s, 'Before the call     saved = [...a]', { at: [0, 1.5], color: s.look.soft });
  st.values.forEach((n, i) => {
    const id = `array:${n}`;
    parts[id] = numberBox(s, String(n), [across(i), 0.6], id);
  });
  const asText = st.compare === 'none';
  const call = asText ? 'sort()' : 'sort((a, b) => a - b)';
  const how = shown.sorted ? `Keys in final order     b = a.${call}` : call;
  parts['sorted:name'] = label(s, how, { at: [0, -3], color: s.look.soft });
  if (shown.sorted) sorted(st.values, st.compare).forEach((n, i) => {
    const id = `sorted:${n}`;
    parts[id] = numberBox(s, asText ? `"${n}"` : String(n), [across(i), -1.9], id);
  });
  return parts;
}
