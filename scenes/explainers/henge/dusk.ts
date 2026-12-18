import { Circle, Group, Line, Polygon, Rectangle, keyed } from '../../../src/index.ts';
import type { Vec } from '../../../src/index.ts';
import { label } from '../../../explain/drawing.ts';
import type { DrawContext } from '../../../explain/drawing.ts';
import { INK } from './sky.ts';
import { slotWidth } from './place.ts';
import type { Dusk } from './model.ts';

const ember = '#db510f', rim = '#943609', axis = '#57677e';
const box = (x: number, y: number, width: number, height: number, fill: string) =>
  new Rectangle({ width, height, fill, stroke: 'none' }).moveTo([x, y]);
const line = (a: Vec, b: Vec, stroke: string, strokeWidth = 0.035) => new Line(a, b, { stroke, strokeWidth });
const dot = (x: number, y: number, key: string) =>
  keyed(new Circle({ radius: 0.135, fill: ember, stroke: rim, strokeWidth: 0.03 }).moveTo([x, y]), key);
const text = (s: DrawContext, words: string, at: Vec) => label(s, words, { at, size: 0.56, color: INK });

/** A level camera. Centre and radius use the same angular scale as the real
 * street opening. The silhouettes, roof heights and colours are illustrative. */
export function streetAt(d: Dusk, metres: number, name: string, alignment: number, s: DrawContext) {
  const x = -2.9, horizon = -1.35, width = 7.15, scale = 2.8;
  const half = scale * slotWidth(metres) / 2;
  const g = new Group(text(s, name, [x, 2.81]), box(x, 0.5, width, 3.7, '#ffd586'));
  const sky = ['#7783a4', '#a193a6', '#c6a3a2', '#e7ad94', '#fbb885', '#ffc577', '#ffd276', '#ffdc83', '#ffe28b', '#ffe89a'];
  sky.forEach((c, i) => g.add(box(x, 2.35 - (i + 0.5) * 0.37, width, 0.375, c)));
  g.add(keyed(new Group(keyed(new Circle({ radius: scale * d.radius, fill: '#fffbcd', stroke: ember, strokeWidth: 0.055 })
    .moveTo([x + scale * d.horizontal, horizon + scale * d.height]), 'dusk-street-sun')), 'sun:street'));
  // The ground occludes the disc. The road and the windows converge on the fixed vanishing point.
  g.add(box(x, horizon - 0.74, width, 1.48, '#514354'),
    new Polygon([[x, horizon], [x - 2.9, -2.83], [x + 2.9, -2.83]], { fill: '#956359', stroke: 'none' }));
  for (const side of [-1, 1]) {
    const edge = (u: number) => x + side * (half + u * (width / 2 - half));
    const foot = (u: number) => horizon - 0.48 * u;
    const cuts = [0, 0.16, 0.38, 0.65, 1];
    for (let i = 0; i < 4; i++) {
      const u = cuts[i]!, v = cuts[i + 1]!, a = edge(u), b = edge(v);
      const roof = (side < 0 ? [1.41, 2.06, 1.86, 2.35] : [1.08, 1.73, 2.35, 2.12])[i]!;
      const fill = ['#926060', '#644756', '#423852', '#252c44'][i]!;
      g.add(new Polygon([[a, foot(u)], [a, roof], [b, roof], [b, foot(v)]], { fill, stroke: 'none' }),
        line([a, foot(u)], [a, roof], side > 0 ? '#ffae53' : '#ad6b55', 0.045));
      for (let j = 1; j <= 6; j++) {
        const y = foot(u) + j * (roof - foot(u)) / 7;
        g.add(line([a + 0.19 * (b-a), y], [a + 0.76 * (b-a), y + 0.045 * (y-horizon)],
          side > 0 && (i+j)%3 !== 0 ? '#f6ac64' : '#ae8890', 0.065));
      }
    }
    g.add(line([x, horizon], [x + side * 2.85, -2.81], '#ffb15c', 0.045));
  }
  const seconds = Math.round((d.utc - alignment) / 1000);
  // A fixed number of glyphs lets the same text family follow the clock through zero.
  const elapsed = `Alignment ${seconds < 0 ? '−' : '+'}${String(Math.abs(seconds)).padStart(3, '0')} s`;
  g.add(keyed(text(s, elapsed, [x, -3.31]), 'dusk-elapsed'));
  return keyed(g, 'dusk-street');
}

/** Plan view with the street pointing up. Exaggerate the cross-street
 * displacement so the small change of bearing can be seen on a phone. */
export function planAt(d: Dusk, s: DrawContext) {
  const x = 3.77, y = 1.99, end = x + 3.6 * d.horizontal;
  const g = new Group(text(s, 'From above', [x, 2.81]), box(x, 1.38, 5.25, 1.94, '#f3f0ec'));
  for (const sign of [-1, 1]) for (const v of [0.88, 1.81])
    g.add(box(x + 1.4 * sign, v, 2.25, 0.73, '#c6cfdc'));
  g.add(line([x, 0.6], [x, 2.32], axis), line([x, 0.6], [end, y], ember, 0.055),
    new Circle({ radius: 0.09, fill: INK, stroke: 'none' }).moveTo([x, 0.6]), keyed(new Group(dot(end, y, 'dusk-plan-sun')), 'sun:plan'));
  return keyed(g, 'dusk-plan');
}

/** A fixed graph of the street-relative directions actually visited that evening. */
export function plotAt(d: Dusk, path: Dusk[], s: DrawContext, centre: Dusk, half: Dusk) {
  const x = 3.77, y = -2.28;
  const at = (p: Dusk): Vec => [x + 3.6 * p.horizontal, y + 1.52 * p.height];
  const g = new Group(keyed(text(s, 'Height above horizon', [x, -0.06]), 'dusk-scale'),
    box(x, -1.7, 5.25, 2.26, '#f6f3f0'), line([x, -2.8], [x, -0.59], axis), line([1.16, y], [6.38, y], axis));
  for (let i = 1; i < path.length; i++) g.add(line(at(path[i-1]!), at(path[i]!), '#c3754b', 0.055));
  // Rings persist when the moving dot leaves a stop.
  for (const [key, stop] of [['centre', centre], ['half', half]] as const)
    g.add(keyed(new Circle({ radius: 0.19, fill: 'none', stroke: rim, strokeWidth: 0.045 })
      .moveTo(at(stop)), `dusk-stop-${key}`));
  g.add(text(s, '0 s', [3.05, -2.55]),
    text(s, `+${Math.round((half.utc - centre.utc) / 1000)} s`, [5.38, -1.46]));
  const [u, v] = at(d);
  g.add(keyed(new Group(dot(u, v, 'dusk-plot-sun')), 'sun:plot'), text(s, 'Left     Centre     Right', [x, -3.31]));
  return keyed(g, 'dusk-plot');
}
