import { refuse } from '../../../explain/index.ts';
// The Tower of Hanoi's constraints: three pegs, one disk moved at a time from the top of a peg,
// onto an empty peg or a larger disk. What it leaves out: more than three pegs; and the fewest-move
// counts are proved by searching every arrangement of three, four and five disks (model.test.ts),
// so larger towers rest on the pattern solve() follows, not on a search.

export const MOVES = ['A→B', 'A→C', 'B→A', 'B→C', 'C→A', 'C→B'] as const;
export type Move = typeof MOVES[number];
/** Each peg's disks, bottom first; disk 1 is the smallest. */
export type Tower = { pegs: number[][] };

/** `n` disks on peg A, the largest at the bottom. */
export const start = (n: number): Tower => ({ pegs: [Array.from({ length: n }, (_, i) => n - i), [], []] });

/** A move names its source and target pegs in order. */
export function endpoints({ pegs }: Tower, move: Move) {
  const peg = (name: string) => pegs['ABC'.indexOf(name)]!;
  return { from: peg(move[0]!), to: peg(move[2]!) };
}

/** The tower after `move`, or the rule that refuses it. */
export function next(tower: Tower, move: Move) {
  const copy = { pegs: tower.pegs.map(p => p.slice()) };
  const { from, to } = endpoints(copy, move);
  const disk = from.pop(), under = to.at(-1);
  if (disk === undefined) return refuse(`peg ${move[0]} is empty`);
  if (under !== undefined && under < disk) return refuse(`disk ${disk} cannot sit on the smaller disk ${under}`);
  to.push(disk);
  return copy;
}

/** Clear the largest disk, carry it, then bring the smaller tower back on top. */
export function plan(n: number, from = 'A', to = 'C', spare = 'B'): [Move[], Move, Move[]] {
  if (n < 1) throw new RangeError('A tower needs at least one disk');
  return [solve(n - 1, from, spare, to), `${from}→${to}` as Move, solve(n - 1, spare, to, from)];
}

/** All moves in order. With no smaller disks there is nothing to move. */
export function solve(n: number, from = 'A', to = 'C', spare = 'B'): Move[] {
  return n === 0 ? [] : plan(n, from, to, spare).flat();
}

/** Whether all `n` disks are on C, where the story ends. */
export const finished = (t: Tower, n: number) => t.pegs[2]!.length === n;
