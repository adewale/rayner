import { Scene } from '../../../src/index.ts';
import { stage, setting, settingsOf, Machine } from '../../../explain/index.ts';
import { MOVES, endpoints, finished, next, plan, solve, start } from './model.ts';
import { drawTower, lift, sayTower } from './picture.ts';

export default class Hanoi extends Scene {
  static meta = { sources: ['https://en.wikipedia.org/wiki/Tower_of_Hanoi'] };
  static settings = [setting('disks', 'Disks', ['3', '4'], '3')];
  override state = start(Number(settingsOf(this, Hanoi).disks));

  override async construct() {
    const n = this.state.pegs[0]!.length, [clear, largest, rebuild] = plan(n);
    const half = clear.length, total = half + 1 + rebuild.length;
    const trip = `${half} ${half === 1 ? 'move' : 'moves'}`;
    const taller = solve(n + 1), firstPeg = taller[0]!.at(-1)!;
    // Compare the full route with stopping at the largest move or counting one visit per disk per peg.
    const guesses = [half + 1, n * this.state.pegs.length, total].sort((a, b) => a - b).map(String);
    const s = stage(this, { headingSize: 0.54 });
    const tower = s.view(drawTower);
    const machine = new Machine(this, {
      events: MOVES, next, views: [tower], runTime: 1,
      end: t => finished(t, n) ? 'the tower is on C' : undefined,
      transition: t => lift(t.choreograph(tower), endpoints(t.before, t.event).from.at(-1)!),
    });

    await this.step('start', { title: 'From A to C', line: 'How few moves will it take?',
      caption: `Move one top disk at a time. Place it on an empty peg or a larger disk. What must happen before disk ${n} can move?`,
      predict: { options: guesses, answer: String(total), reveal: 'solved' } });
    await s.enter(tower, { describe: () => sayTower(this.state) });
    s.opening(tower, { keep: true });

    await this.step('clear', { title: 'Make room', line: `${trip} to park the smaller tower on B`,
      caption: `To move disk ${n} from A to C, uncover it and leave C empty. That puts the smaller tower on B. Watch disk 1. It goes first to ${clear[0]!.at(-1)}. What if one more disk sat beneath the whole tower?`,
      predict: { prompt: `With ${n + 1} disks, where should disk 1 go first?`, options: ['B', 'C'], answer: firstPeg } });
    await machine.sendSequence(clear);

    await this.step('largest', { title: 'Move the largest disk', line: `Disk ${n} is home after ${half + 1} moves`,
      caption: `With ${n + 1} disks, disk 1 goes first to ${firstPeg}. The tower you see here would have to reach B first. Swapping B and C swaps its first move too. Back to ${n} disks. How many moves remain?` });
    await machine.send(largest);

    await this.step('solved', { title: `${half} + 1 + ${half} = ${total} moves`, line: 'Can you do it in fewer?',
      caption: `The smaller tower moves twice and the largest disk once. Each trip with the smaller tower takes at least ${trip}. Add one disk and this whole route becomes one trip. That gives ${total} + 1 + ${total} = ${taller.length} moves. Try your own route from A. A refused move tells you why.` });
    await machine.sendSequence(rebuild);
  }
}
