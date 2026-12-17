import { Group, MoveAlongPath, Rectangle, Text, keyed } from '../../../src/index.ts';
import { route } from '../../../explain/drawing.ts';
import type { Choreography, DrawContext, Representation } from '../../../explain/index.ts';
import { endpoints, type Move, type Tower } from './model.ts';

const colors = ['#92E1D4', '#99C6FF', '#FFD08C', '#F9A7B6', '#C8B6FF'];

/** The number travels with its disk. Peg heights depend only on the total disk count. */
export function drawTower({ pegs }: Tower, { look: { ink, soft } }: DrawContext) {
  const count = pegs.flat().length, height = count * 0.8 + 0.4;
  const baseWidth = 4.1, increment = Math.min(0.75, (baseWidth - 0.85) / count);
  const board = keyed(new Group(), 'board'), disks: Group[] = [];
  pegs.forEach((items, i) => {
    const x = 4.6 * (i - 1);
    board.add(
      new Rectangle({ width: 0.14, height, fill: soft, stroke: 'none', cornerRadius: 0.05 }).moveTo([x, height / 2 - 1.9]),
      new Rectangle({ width: baseWidth, height: 0.11, fill: soft, stroke: 'none' }).moveTo([x, -1.9]),
      new Text('ABC'[i]!, { fontSize: 0.79, color: ink }).moveTo([x, -2.62]),
    );
    items.forEach((d, level) => disks[d - 1] = keyed(new Group(
      new Rectangle({ width: 0.85 + increment * d, height: 0.74, cornerRadius: 0.23, stroke: 'none', fill: colors[(d - 1) % colors.length]! }),
      new Text(String(d), { fontSize: 0.7, color: '#152139', weight: 'bold' }),
    ).moveTo([x, -1.45 + level * 0.8]), 'disk' + d));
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

export const tower = { draw: drawTower, describe: sayTower, animation: { transition: lift } } satisfies Representation<Tower, Move>;
