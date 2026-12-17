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
        caption: 'Move one top disk at a time, onto an empty peg or onto a larger disk. Plan around the bottom disk. It has to reach C, but every disk above it is in the way.',
        predict: { prompt: `Where must the smaller disks wait so disk ${n} can go straight to C?`, options: pegs, answer: spare },
      },
      {
        id: 'clear', title: 'Park the smaller tower on B', send: clear, live: true,
        caption: `To move disk ${n}, clear the top of A. C must be empty too. Even the smallest disk would block the landing. That leaves B. Getting the smaller tower there is a puzzle in its own right. Borrow C as the spare peg and follow these moves in order. ${clear.join(', ')}.`,
      },
      {
        id: 'largest', title: `Disk ${n} goes to C`, send: [largest], live: true,
        caption: `Disk ${n} moves ${largest}. Every smaller disk fits on it, so C works like an empty peg again. Look at B. We have the same smaller puzzle to solve a second time. The goal is now C and the spare peg is A.`,
      },
      {
        id: 'solved', title: `${half} + 1 + ${half} = ${total} moves`, send: rebuild, live: true,
        caption: `From B to C the moves are ${rebuild.join(', ')}. The smaller tower moves twice and the largest disk once. Each smaller trip takes ${transfer}. For any taller tower, use the same plan. Park all but the bottom disk on the spare peg, move the bottom disk home, then bring the smaller tower home. Each time you reach a single disk, just move it.`,
      },
    ];
  },
});
