import { refuse, type Model } from '../../../explain/model.ts';

/** Each peg lists its disks from bottom to top. Disk 1 is the smallest. */
export type Tower = { pegs: number[][] };
export type Move = `${string}→${string}`;

export function pegNames(count: number): string[] {
  if (!Number.isSafeInteger(count) || count < 1) throw new RangeError('Supply a positive number of pegs');
  return Array.from({ length: count }, (_, i) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i] ?? `P${i + 1}`);
}

export function start(disks: number, pegs = 3): Tower {
  if (!Number.isSafeInteger(disks) || disks < 0) throw new RangeError('Supply a nonnegative number of disks');
  const stack = Array.from({ length: disks }, (_, i) => disks - i);
  return { pegs: pegNames(pegs).map((_, i) => i === 0 ? stack : []) };
}

export function rules(count: number) {
  const names = pegNames(count);
  const events = names.flatMap(a => names.filter(b => a !== b).map(b => `${a}→${b}` as const));
  return { events, next } satisfies Model<Tower, Move>;
}

/** The two constraints are local. The number of other pegs is irrelevant. */
export function next(tower: Tower, move: Move) {
  const names = pegNames(tower.pegs.length);
  const [a, b, extra] = move.split('→');
  const from = names.indexOf(a!), to = names.indexOf(b!);
  if (extra !== undefined || from < 0 || to < 0 || from === to) return refuse('choose two different pegs on the board');
  const disk = tower.pegs[from]!.at(-1), under = tower.pegs[to]!.at(-1);
  if (disk === undefined) return refuse(`peg ${a} is empty`);
  if (under !== undefined && under < disk) return refuse(`disk ${disk} cannot sit on the smaller disk ${under}`);
  const pegs = tower.pegs.map(stack => stack.slice());
  pegs[from]!.pop();
  pegs[to]!.push(disk);
  return { pegs };
}
