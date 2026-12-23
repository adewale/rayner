import type { Vec } from '../../../src/index.ts';

type Legs = { a: number; b: number };
export type Board = Legs & { slide: number };

// Place the right angle and point leg a along (u, v). Leg b is a quarter turn away.
export function triangle({ a, b }: Legs, [x, y]: Vec = [0, 0], [u, v]: Vec = [1, 0]): [Vec, Vec, Vec] {
  return [[x, y], [x + u * a, y + v * a], [x - v * b, y + u * b]];
}

export function pieces(board: Board) {
  const { a, b, slide } = board, side = a + b;
  const first = Math.min(1, slide), second = Math.max(0, slide - 1);
  return [
    triangle(board),
    triangle(board, [side, b * second], [0, 1]),
    triangle(board, [side - b * first, side - a * first], [-1, 0]),
    triangle(board, [a * second, side], [0, -1]),
  ];
}

// Turn each edge outwards. No length for c is needed.
export function squares(legs: Legs) {
  const points = triangle(legs);
  return points.map(([x, y], i): Vec[] => {
    const [u, v] = points[(i + 1) % 3]!;
    const dx = v - y, dy = x - u;
    return [[x, y], [u, v], [u + dx, v + dy], [x + dx, y + dy]];
  });
}
