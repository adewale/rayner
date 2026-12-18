import { Circle, Group, Rectangle, keyed } from '../../../src/index.ts';
import type { Representation } from '../../../explain/drawing.ts';
import type { Move, Tower } from './model.ts';
import { colors } from './picture.ts';
import { progress } from './strategy.ts';

// Expanding one task puts a single move between two copies of the smaller task.
export function rhythmOf(n: number): number[] {
  if (n === 0) return [];
  const half = rhythmOf(n - 1);
  return [...half, n, ...half];
}

export const rhythm = {
  draw(state, { look }) {
    const n = state.pegs.flat().length, moves = rhythmOf(n);
    const x = (i: number) => -7.55 + 7.2 * i / moves.length;
    const bars = moves.map((disk, i) => {
      const height = 0.84 * disk / n;
      return new Rectangle({
        width: 5.6 / moves.length, height, stroke: 'none', fill: colors[disk - 1]!,
      }).moveTo([x(i + 0.5), -3.94 + height / 2]);
    });
    const result = new Group(keyed(new Group(...bars), 'rhythm'));
    const done = progress(state);
    if (done !== undefined) result.add(keyed(new Circle({ radius: 0.09, fill: look.ink, stroke: 'none' })
      .moveTo([x(done), -4.17]), 'cursor'));
    return result;
  },
  describe(state) {
    const done = progress(state), moves = rhythmOf(state.pegs.flat().length);
    return `Disk numbers in order: ${moves.join(', ')}. ` +
      (done === undefined ? 'This board is off the direct route.' : `${done} of ${moves.length} moves along the direct route.`);
  },
} satisfies Representation<Tower, Move>;
