import { Scene } from '../../../src/index.ts';
import { stage, setting, settingsOf, Machine, view } from '../../../explain/index.ts';
import { MOVES, finished, next, solve, start, type Move, type Tower } from './model.ts';
import { drawTower, lift, sayTower } from './picture.ts';

export default class Hanoi extends Scene {
  static meta = { sources: ['https://en.wikipedia.org/wiki/Tower_of_Hanoi'] };
  static settings = [setting('disks', 'Disks', [['3', '3'], ['4', '4']])];
  override state = start(Number(settingsOf(this, Hanoi).disks));

  override async construct() {
    const n = this.state.pegs[0]!.length, moves = solve(n), half = (moves.length - 1) / 2;
    const s = stage(this, { headingSize: 0.54 });
    const tower = view(this, (t, _, drawing) => drawTower(t, drawing), { drawing: s.drawing });
    const machine = new Machine<Tower, Move>(this, {
      start: this.state, events: MOVES, next, views: [tower], runTime: 1,
      end: t => finished(t, n) ? 'the tower is on C' : undefined,
      transition: Object.fromEntries(MOVES.map(move => [move, t =>
        lift(t.choreograph(tower), t.before.pegs['ABC'.indexOf(move[0]!)]!.at(-1)!)])),
    });

    await this.step('start', { title: 'From A to C', line: 'How few moves will it take?',
      caption: `Move one top disk at a time. Place it on an empty peg or a larger disk. What must happen before disk ${n} can move?`,
      predict: { options: ['7', '10', '15'], answer: String(moves.length), reveal: 'solved' } });
    await s.enter(tower, { describe: () => sayTower(this.state) });
    s.opening(tower, { keep: true });

    await this.step('clear', { title: 'Make room', line: `${half} moves · the smaller tower is on B`,
      caption: `To move disk ${n} straight from A to C, clear its top and empty C. That leaves B for the smaller disks. Moving them there was the same puzzle, one size smaller.` });
    await machine.sendSequence(moves.slice(0, half));

    await this.step('largest', { title: 'Move the largest disk', line: `Disk ${n} is home after ${half + 1} moves`,
      caption: `Disk 1 went first to ${moves[0]!.at(-1)}. Adding a disk makes the old tower head for B instead of C, so its first move flips too. How many moves remain?` });
    await machine.send(moves[half]!);

    await this.step('solved', { title: `${half} + 1 + ${half} = ${moves.length} moves`, line: 'Can you do it in fewer?',
      caption: `The smaller tower moves twice and the largest disk once. Clearing it and rebuilding it each take at least ${half} moves. Try your own route from A. A refused move tells you why.` });
    await machine.sendSequence(moves.slice(half + 1));
  }
}
