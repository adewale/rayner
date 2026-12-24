import { Dot, Group, Line, Rectangle, keyed } from '../../../src/index.ts';
import { label, type DrawContext } from '../../../explain/drawing.ts';
import { scheduled, type Stop } from './model.ts';

export const duration = (n: number) => Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
const start = -3.9, unit = 0.017;

export function waits(s: Stop, d: DrawContext, note: string, show: 'time' | 'people' | 'boarding' = 'time', heading?: string) {
  const { ink, soft, emphasis, paper } = d.look;
  const picture = new Group();
  const tick = start + unit * scheduled;
  picture.add(keyed(label(d, 'Stop ' + s.stop, { at: [-5, 2.55], size: 0.66 }), 'stop'),
    keyed(label(d, '5 min planned', { at: [tick, 2.55], size: 0.57, color: soft }), 'plan'));
  for (const [id, y, gap, count, dwell, color] of [
    ['A', 1.35, s.ahead, s.first, s.dwellA, emphasis],
    ['B', -1.15, s.behind, s.second, s.dwellB, ink],
  ] as const) {
    // A bus identifies the arrival at the end of each wait. Its position
    // on the left identifies the row, not its location along the route.
    const bus = new Group(
      new Rectangle({ width: 1.75, height: 0.83, cornerRadius: 0.16, fill: color, stroke: 'none' }),
      ...[-0.51, 0.51].map(x => new Dot({ radius: 0.15, color }).moveTo([x, -0.42])),
      ...[-0.54, 0.54].map(x => new Rectangle({ width: 0.33, height: 0.32, fill: paper, stroke: 'none' }).moveTo([x, 0.09])),
      label(d, id, { at: [0, 0], color: paper, size: 0.6 }),
    ).shift([-5.4, y]);
    const width = gap * unit;
    picture.add(keyed(bus, 'bus-' + id),
      keyed(new Rectangle({ width, height: 0.38, fill: color, stroke: 'none' }).moveTo([start + width / 2, y]), 'gap-' + id),
      keyed(new Line([tick, y - 0.4], [tick, y + 0.4], { stroke: soft, strokeWidth: 0.07 }), 'benchmark-' + id),
      keyed(label(d, duration(gap), { at: [5.1, y], color, size: 0.77 }), 'clock-' + id));
    if (show === 'time') continue;
    const queue = Array.from({ length: count }, (_, i) => new Dot({ radius: 0.086, color })
      .moveTo([start + (i + 0.5) * 15 * unit, y - 0.69]));
    picture.add(keyed(new Group(...queue), 'queue-' + id),
      keyed(label(d, count + ' riders', { at: [5.1, y - 0.79], size: 0.57 }), 'count-' + id));
    if (show === 'boarding') picture.add(keyed(label(d, dwell + ' s to board', {
      at: [-1.1, y - 1.33], size: 0.58, color,
    }), 'dwell-' + id));
  }
  // A heading names a note that is a bare row of figures.
  if (heading) picture.add(keyed(label(d, heading, { at: [0, -2.93], size: 0.57, color: soft }), 'note-heading'));
  return picture.add(keyed(label(d, note, { at: [0, -3.73], size: 0.63 }), 'note'));
}
