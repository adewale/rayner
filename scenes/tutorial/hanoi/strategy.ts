import type { Move, Tower } from './model.ts';

// A strategy for three pegs. The rules alone never tell you which move to make.
export function plan(n: number, from = 'A', to = 'C', spare = 'B'): [Move[], Move, Move[]] {
  if (!Number.isSafeInteger(n) || n < 1) throw new RangeError('A tower needs at least one disk');
  return [solve(n - 1, from, spare, to), `${from}→${to}`, solve(n - 1, spare, to, from)];
}

export function solve(n: number, from = 'A', to = 'C', spare = 'B'): Move[] {
  return n === 0 ? [] : plan(n, from, to, spare).flat();
}

// A board on the direct route lies in exactly one of two smaller journeys.
// Read its position from the disks, even after a reader's move or a seek.
export function progress({ pegs }: Tower) {
  let from = 0, to = 2, spare = 1, done = 0;
  for (let d = pegs.flat().length; d > 0; d--) {
    if (pegs[from]!.includes(d)) [to, spare] = [spare, to];
    else if (pegs[to]!.includes(d)) {
      done += 2 ** (d - 1);
      [from, spare] = [spare, from];
    } else return undefined;
  }
  return done;
}
