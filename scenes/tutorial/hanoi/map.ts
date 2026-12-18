import { Circle, Group, Line, Text, keyed, type Vec } from '../../../src/index.ts';
import { isRefusal } from '../../../explain/model.ts';
import type { Representation } from '../../../explain/drawing.ts';
import { rules, type Move, type Tower } from './model.ts';

// Each corner is a complete tower. Fixing the largest disk leaves a smaller
// copy of the puzzle. Turn that copy so its spare peg faces the other copy.
const { events, next } = rules(3);
const corners: Vec[] = [[1.05, -2.65], [4.05, 2.35], [7.05, -2.65]];
const address = ({ pegs }: Tower) => {
  const positions: number[] = [];
  pegs.forEach((stack, peg) => stack.forEach(disk => positions[disk - 1] = peg));
  return positions.reverse().join('');
};

function arrangements(n: number) {
  const dots = new Map<string, Vec>();
  function place(id: string, triangle: Vec[]) {
    if (id.length === n) {
      dots.set(id, triangle[0]!);
      return;
    }
    const fraction = (2 ** (n - id.length - 1) - 1) / (2 ** (n - id.length) - 1);
    triangle.forEach(([x, y], peg) => {
      place(id + peg, triangle.map((_, other) => {
        const [u, v] = triangle[other === peg ? peg : 3 - peg - other]!;
        return [x + (u - x) * fraction, y + (v - y) * fraction];
      }));
    });
  }
  place('', corners);
  return dots;
}

export const map = {
  draw(state, { palette: { ink, accent, muted } }) {
    const here = address(state), dots = arrangements(here.length);
    const paths = new Group(), nodes = new Group();
    for (const [id, point] of dots) {
      const board = { pegs: [0, 1, 2].map(p => [...id].flatMap((peg, i) => +peg === p ? [id.length - i] : [])) };
      for (const move of events) {
        const result = next(board, move);
        if (isRefusal(result)) continue;
        const target = address(result);
        if (id >= target) continue; // one undirected edge
        const bridge = id[0] !== target[0];
        paths.add(new Line(point, dots.get(target)!, {
          stroke: bridge ? accent : muted, strokeWidth: bridge ? 0.105 : 0.034,
        }));
      }
      nodes.add(new Circle({ radius: 0.067, fill: ink, stroke: 'none' }).moveTo(point));
    }
    const labels = corners.map(([x, y], i) => new Text('ABC'[i]!, {
      color: ink, fontSize: 0.58, weight: 'bold',
    }).moveTo([x, y + (i === 1 ? 0.52 : -0.56)]));
    const marker = new Circle({ radius: 0.166, fill: 'none', stroke: accent, strokeWidth: 0.085 }).moveTo(dots.get(here)!);
    return new Group(keyed(paths, 'paths'), keyed(nodes, 'positions'), ...labels, keyed(marker, 'here'));
  },
  describe(state) {
    const code = address(state);
    return `The ring marks the whole board. From largest to smallest, the disks are on ${[...code].map(p => 'ABC'[+p]).join(', ')}. Each line is one legal move. The three thick links move the largest disk.`;
  },
} satisfies Representation<Tower, Move>;
