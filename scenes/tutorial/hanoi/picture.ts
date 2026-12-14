import { Group, MoveAlongPath, Rectangle, Text, keyed } from '../../../src/index.ts';
import { route } from '../../../explain/drawing.ts';
import type { Choreography, DrawContext } from '../../../explain/index.ts';
import { endpoints, type Move, type Tower } from './model.ts';

const colors = ['#92E1D4', '#99C6FF', '#FFD08C', '#F9A7B6', '#C8B6FF'];

/** The number travels with its disk. Peg heights depend only on the total disk count. */
export function drawTower({ pegs }: Tower, { look: { ink, soft } }: DrawContext) {
  const count = pegs.flat().length, height = count * 0.62 + 0.32;
  const baseWidth = 3.16, increment = Math.min(0.58, (baseWidth - 0.65) / count);
  const board = keyed(new Group(), 'board'), disks: Group[] = [];
  pegs.forEach((items, i) => {
    const x = 3.5 * (i - 1);
    board.add(
      new Rectangle({ width: 0.105, height, fill: soft, stroke: 'none', cornerRadius: 0.05 }).moveTo([x, height / 2 - 1.46]),
      new Rectangle({ width: baseWidth, height: 0.085, fill: soft, stroke: 'none' }).moveTo([x, -1.46]),
      new Text('ABC'[i]!, { fontSize: 0.61, color: ink }).moveTo([x, -2.02]),
    );
    items.forEach((d, level) => disks[d - 1] = keyed(new Group(
      new Rectangle({ width: 0.65 + increment * d, height: 0.57, cornerRadius: 0.18, stroke: 'none', fill: colors[(d - 1) % colors.length]! }),
      new Text(String(d), { fontSize: 0.55, color: '#152139', weight: 'bold' }),
    ).moveTo([x, -1.115 + level * 0.62]), 'disk' + d));
  });
  return new Group(board, ...disks);
}

export function lift(c: Choreography, { before, event }: { before: Tower; event: Move }) {
  const id = endpoints(before, event).from.at(-1)!;
  const key = 'disk' + id, disk = c.own(key), a = disk.center(), b = c.to(key).center();
  const y = c.from('board').top()[1] + disk.height() / 2 + 0.2;
  return new MoveAlongPath(disk, route(a, [a[0], y], [b[0], y], b));
}

export const sayTower = ({ pegs }: Tower) =>
  'Bottom first. ' + pegs.map((p, i) => 'ABC'[i] + ': ' + (p.join(', ') || 'empty')).join('; ');
