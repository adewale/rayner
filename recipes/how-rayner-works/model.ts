type Point = [number, number];
type Triangle = [Point, Point, Point];
export type Board = { a: number; b: number; slide: number };

// Each piece starts at its right angle. Its two legs stay parallel to the frame.
// First slide the far corner into the near one, then bring the other two together.
export function pieces({ a, b, slide }: Board): Triangle[] {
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

// Build a square on each side by turning its edge a quarter turn outwards.
// Even the tilted square is constructed without knowing c.
export function squares({ a, b }: Pick<Board, 'a' | 'b'>) {
  const triangle: Point[] = [[0, 0], [a, 0], [0, b]];
  return triangle.map(([x, y], i): Point[] => {
    const [u, v] = triangle[(i + 1) % 3]!;
    const dx = v - y, dy = x - u;
    return [[x, y], [u, v], [u + dx, v + dy], [x + dx, y + dy]];
  });
}
