import { Group, MoveAlongPath, Rectangle, Text, keyed } from '../../../src/index.ts';
import { route } from '../../../explain/drawing.ts';
import type { Choreography, DrawContext, Representation } from '../../../explain/drawing.ts';
import { pegNames, type Move, type Tower } from './model.ts';

export const colors = ['#92E1D4', '#99C6FF', '#FFD08C', '#F9A7B6', '#C8B6FF'];

/** The number travels with its disk. Peg heights depend only on the total disk count. */
function stacks({ pegs }: Tower, { look: { ink, soft } }: DrawContext, prefix = '') {
  const count = pegs.flat().length, height = count * 0.8 + 0.4;
  const baseWidth = 2.244, increment = (baseWidth - 0.66) / count;
  const board = keyed(new Group(), prefix + 'board'), disks: Group[] = [];
  pegs.forEach((items, i) => {
    const x = -3.95 + 2.55 * (i - 1);
    board.add(
      new Rectangle({ width: 0.14, height, fill: soft, stroke: 'none', cornerRadius: 0.05 }).moveTo([x, height / 2 - 1.9]),
      new Rectangle({ width: baseWidth, height: 0.11, fill: soft, stroke: 'none' }).moveTo([x, -1.9]),
      new Text('ABC'[i]!, { fontSize: 0.79, color: ink }).moveTo([x, -2.62]),
    );
    items.forEach((d, level) => disks[d - 1] = keyed(new Group(
      new Rectangle({ width: 0.66 + increment * d, height: 0.74, cornerRadius: 0.23, stroke: 'none', fill: colors[(d - 1) % colors.length]! }),
      new Text(String(d), { fontSize: 0.7, color: '#152139', weight: 'bold' }),
    ).moveTo([x, -1.45 + level * 0.8]), prefix + 'disk' + d));
  });
  return new Group(board, ...disks);
}

export const drawTower = (state: Tower, ctx: DrawContext) => stacks(state, ctx);

export const target = {
  draw({ pegs }, ctx) {
    const disks = pegs.flat().sort((a, b) => b - a);
    const heading = (text: string, x: number) => new Text(text, {
      fontSize: 0.72, color: ctx.look.ink, weight: 'bold',
    }).moveTo([x, 2.65]);
    return new Group(heading('Start', -3.95), heading('Goal', 3.95),
      stacks({ pegs: [[], [], disks] }, ctx, 'goal:').shift([7.9, 0]));
  },
  describe: () => 'Goal on the right. All disks on C, smallest on top.',
} satisfies Representation<Tower, Move>;

export function lift(c: Choreography, { before, event }: { before: Tower; event: Move }) {
  const id = before.pegs[pegNames(before.pegs.length).indexOf(event.split('→')[0]!)]!.at(-1)!;
  const key = 'disk' + id, disk = c.own(key), a = disk.center(), b = c.to(key).center();
  const y = c.from('board').top()[1] + disk.height() / 2 + 0.2;
  return new MoveAlongPath(disk, route(a, [a[0], y], [b[0], y], b));
}

export const sayTower = ({ pegs }: Tower) =>
  'Bottom first. ' + pegs.map((p, i) => 'ABC'[i] + ': ' + (p.join(', ') || 'empty')).join('; ');

export const tower = { draw: drawTower, describe: sayTower, animation: { transition: lift } } satisfies Representation<Tower, Move>;
