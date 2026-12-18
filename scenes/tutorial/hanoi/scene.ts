import { setting, explain } from '../../../explain/index.ts';
import { rules, start } from './model.ts';
import { plan } from './strategy.ts';
import { rhythm } from './rhythm.ts';
import { tower, target } from './picture.ts';
import { map } from './map.ts';

export default explain({
  meta: { sources: ['https://en.wikipedia.org/wiki/Tower_of_Hanoi', 'https://arxiv.org/abs/math/0310109', 'https://courses.csail.mit.edu/6.042/spring18/mcs.pdf'] },
  settings: [setting('disks', 'Disks', ['3', '4'], '3')],
  headingSize: 0.54,
  model: options => start(Number(options.disks)),
  ...rules(3), end: ({ pegs: [a, b] }) => !a!.length && !b!.length ? 'the tower is on C' : undefined,
  draw: [tower, target], runTime: 1,

  narrative(say) {
    const n = this.state.pegs[0]!.length;
    const [clear, largest, rebuild] = plan(n);
    const [from, goal] = largest.split('→');
    const pegs = ['A', 'B', 'C'];
    const spare = pegs.find(peg => peg !== from && peg !== goal)!;

    say('start', {
      title: `Move the tower from ${from} to ${goal}`,
      caption: `There are three pegs. All ${n} disks start on ${from}, smallest on top. You can move one top disk at a time, onto an empty peg or onto a larger disk. How few moves will get the whole tower to ${goal}?\n\nDisk 1 can go either way. Before you choose, think about the disk at the bottom. What would have to be true for disk ${n} to go straight to ${goal}?`,
      predict: { prompt: `Where must the smaller disks wait so disk ${n} can go straight to ${goal}?`, options: pegs, answer: spare },
    });

    say('clear', {
      draw: [tower, map],
      title: `The smaller tower must wait on ${spare}`,
      caption: `Disk ${n} must be uncovered and ${goal} must be empty. Even disk 1 would block the landing. That leaves ${spare} for the entire smaller tower.\n\nWe’ve solved a smaller puzzle to get here. We could use all three pegs because every smaller disk fits on disk ${n}. On the map, each dot represents a board and each line one legal move. The ring marks our board.`,
      send: clear, line: clear.join('   '), live: true,
    });

    say('largest', {
      title: `Disk ${n} crosses the bridge`,
      caption: `Group the boards by where disk ${n} sits. Each group is a copy of the smaller puzzle. Only one line connects the ${from} and ${goal} groups directly. Its ends are the two boards with the smaller tower on ${spare} and disk ${n} on ${from} or ${goal}.\n\nMove disk ${n} to ${goal}. The smaller tower hasn’t moved. Solve its puzzle again, from ${spare} to ${goal}, using ${from} as the spare.`,
      send: [largest], line: largest, live: true,
    });

    say('solved', {
      draw: [tower, map, rhythm],
      title: `${clear.length} + 1 + ${rebuild.length} = ${clear.length + 1 + rebuild.length} moves`,
      caption: `Each bar records one move. The smaller tower moves twice and the largest disk once. Even a detour requires a complete smaller tower on another peg before disk ${n} first moves. After its last move, we still need to bring that tower to ${goal}.\n\nOne disk takes one move. Each extra disk doubles the minimum and adds one crossing. A fourth peg would let the smaller disks split up, breaking that argument.`,
      send: rebuild, line: rebuild.join('   '), live: true,
    });
  },
});
