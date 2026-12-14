import { Scene } from '../../../src/index.ts';
import { setting, settingsOf, stage } from '../../../explain/index.ts';
import { MOVES, finished, next, plan, start } from './model.ts';
import { drawTower, lift, sayTower } from './picture.ts';

export default class Hanoi extends Scene {
  static meta = { sources: ['https://en.wikipedia.org/wiki/Tower_of_Hanoi'] };
  static settings = [setting('disks', 'Disks', ['3', '4'], '3')];
  override state = start(Number(settingsOf(this, Hanoi).disks));

  override async construct() {
    const n = this.state.pegs[0]!.length;
    const [clear, largest, rebuild] = plan(n);
    const pegs = ['A', 'B', 'C'];
    const spare = pegs.find(peg => !largest.includes(peg))!;
    const half = clear.length, total = half + 1 + rebuild.length;

    await stage(this, { headingSize: 0.54 }).steps([
      {
        id: 'start', title: 'Move the tower from A to C',
        caption: `Move one top disk at a time to an empty peg or onto a larger disk. For example, ${clear[0]} moves disk 1 off A. Could you put disk 2 on top of it?`,
        predict: { prompt: `Where must the smaller disks wait so disk ${n} can go straight to C?`, options: pegs, answer: spare },
      },
      {
        id: 'clear', title: 'Park the smaller tower on B', send: clear,
        caption: `A must be clear above disk ${n}. C must be empty to receive it. That leaves B. ${n === 3
          ? 'Replay the three moves. Disk 1 borrows C, disk 2 goes to B, then disk 1 joins it on B.'
          : 'Moving the smaller tower is the same puzzle with B as the goal. You can borrow C along the way.'}`,
      },
      {
        id: 'largest', title: `Disk ${n} goes to C`, send: [largest], live: true,
        caption: `Take over here or advance to watch. Can you finish in ${half} moves? Disk ${n} can support every smaller disk, so C works like an empty peg. Which disk must you uncover on B before moving it to C?`,
      },
      {
        id: 'solved', title: `${half} + 1 + ${half} = ${total} moves`, send: rebuild, live: true,
        caption: `The smaller tower moves twice and the largest disk once. A to B and B to C are the same puzzle with different peg names. Each takes ${half} ${half === 1 ? "move" : "moves"}. Start again from A. Can you finish in ${total} moves?`,
      },
    ], {
      events: MOVES, next, end: t => finished(t, n) ? 'the tower is on C' : undefined,
      draw: drawTower, describe: sayTower, transition: lift, runTime: 1,
    });
  }
}
