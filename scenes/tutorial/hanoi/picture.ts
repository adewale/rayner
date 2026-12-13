import { Group, MoveAlongPath, Rectangle, Text, keyed } from '../../../src/index.ts';
import { route } from '../../../explain/drawing.ts';
import type { Choreography, DrawContext } from '../../../explain/index.ts';
import type { Tower } from './model.ts';

const colors = ['#92E1D4', '#99C6FF', '#FFD08C', '#F9A7B6'];

/** The number travels with its disk. Peg heights depend only on the total disk count. */
export function drawTower({ pegs }: Tower, _shown: object, { look: { ink, soft } }: DrawContext) {
  const height = pegs.flat().length * 0.62 + 0.32;
  const board = new Group(), disks: Group[] = [];
  pegs.forEach((items, i) => {
    const x = 3.5 * (i - 1);
    board.add(
      keyed(new Rectangle({ width: 0.105, height, fill: soft, stroke: 'none', cornerRadius: 0.05 }).moveTo([x, height / 2 - 1.46]), 'pin' + i),
      keyed(new Rectangle({ width: 3.16, height: 0.085, fill: soft, stroke: 'none' }).moveTo([x, -1.46]), 'base' + i),
      keyed(new Text('ABC'[i]!, { fontSize: 0.61, color: ink }).moveTo([x, -2.02]), 'name' + i),
    );
    items.forEach((d, level) => disks[d - 1] = keyed(new Group(
      new Rectangle({ width: 0.65 + 0.58 * d, height: 0.57, cornerRadius: 0.18, stroke: 'none', fill: colors[(d - 1) % colors.length]! }),
      new Text(String(d), { fontSize: 0.55, color: '#152139', weight: 'bold' }),
    ).moveTo([x, -1.115 + level * 0.62]), 'disk' + d));
  });
  return board.add(...disks);
}

export function lift(c: Choreography, id: number) {
  const key = 'disk' + id, disk = c.own(key), a = disk.center(), b = c.to(key).center();
  const y = c.from('pin0').box()![3] + disk.height() / 2 + 0.2;
  return new MoveAlongPath(disk, route(a, [a[0], y], [b[0], y], b));
}

export const sayTower = ({ pegs }: Tower) =>
  'Bottom first. ' + pegs.map((p, i) => 'ABC'[i] + ': ' + (p.join(', ') || 'empty')).join('; ');
