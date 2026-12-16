type Point = [number, number];
type Triangle = [Point, Point, Point];
export type Board = { a: number; b: number; copies: 1 | 4; slide: number };

// Each piece starts at its right angle. Its two legs stay parallel to the frame.
// First slide the far corner into the near one, then bring the other two together.
export function pieces({ a, b, slide }: Pick<Board, 'a' | 'b' | 'slide'>): Triangle[] {
  const side = a + b;
  const first = Math.min(1, slide), second = Math.max(0, slide - 1);
  const x = side - b * first, y = side - a * first;
  const up = b * second, across = a * second;
  return [
    [[0, 0], [a, 0], [0, b]],
    [[side, up], [side, a + up], [a, up]],
    [[x, y], [x - a, y], [x, y - b]],
    [[across, side], [across, b], [b + across, side]],
  ];
}
