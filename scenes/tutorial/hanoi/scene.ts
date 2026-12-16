import { setting, explain } from '../../../explain/index.ts';
import { MOVES, finished, next, plan, start } from './model.ts';
import { drawTower, lift, sayTower } from './picture.ts';

export default explain({
  meta: { sources: ['https://en.wikipedia.org/wiki/Tower_of_Hanoi'] },
  settings: [setting('disks', 'Disks', ['3', '4'], '3')],
  headingSize: 0.54,
  model: (options) => start(Number(options.disks)),
  events: MOVES, next, end: t => finished(t, t.pegs.flat().length) ? 'the tower is on C' : undefined,
  draw: drawTower, describe: sayTower, transition: lift, runTime: 1,
  narrative() {
    const n = this.state.pegs[0]!.length;
    const [clear, largest, rebuild] = plan(n);
    const pegs = ['A', 'B', 'C'];
    const spare = pegs.find(peg => !largest.includes(peg))!;
    const half = clear.length, total = half + 1 + rebuild.length;
    const transfer = `${half} ${half === 1 ? 'move' : 'moves'}`;

    return [
      {
        id: 'start', title: 'Move the tower from A to C',
        caption: 'The tower has to travel from A to C. We can lift just the top disk of a pile and set it on an empty peg or a larger disk. So the biggest disk, buried at the bottom of A, has to wait while we find a home for everything above it.',
        predict: { prompt: `Where must the smaller disks wait so disk ${n} can go straight to C?`, options: pegs, answer: spare },
      },
      {
        id: 'clear', title: 'Park the smaller tower on B', send: clear, live: true,
        caption: `Disk ${n} needs a clear path from A to C. Nothing can stay on top of it, and even the smallest disk on C would block its landing. That leaves B. We can borrow C along the way, but by the time the largest disk moves, all ${n - 1} smaller disks must form a tower on B.`,
      },
      {
        id: 'largest', title: `Disk ${n} goes to C`, send: [largest], live: true,
        caption: `Disk ${n} moves ${largest}. Now the tower on B faces the same problem on a smaller scale. A is free to help. Every disk on B fits on the big disk, so we can treat C as an empty peg.`,
      },
      {
        id: 'solved', title: `${half} + 1 + ${half} = ${total} moves`, send: rebuild, live: true,
        caption: `The smaller tower moves twice and the largest disk once. From A to B, then from B to C, the smaller tower takes ${transfer} each time. The same plan works inside each of those journeys. Move the pile above the bottom disk out of its way, move that disk, then put the pile back on top. Eventually the pile is just one disk.`,
      },
    ];
  },
});
