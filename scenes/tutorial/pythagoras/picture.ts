import { Arc, Group, Line, Polygon, Rectangle, Text, keyed, type Vec, type Mobject } from '../../../src/index.ts';
import type { DrawContext } from '../../../explain/drawing.ts';
import { pieces, squares, triangle, type Board } from './model.ts';

export type Focus = { focus: 'question' | 'angles' | 'pieces' | 'areas' | 'answer' };
const ink = '#1c1917', paper = '#fafaf9', red = '#c8102e';
const rule = { stroke: paper, strokeWidth: 0.045 };
const tile = (points: Vec[]) => new Polygon(points, { fill: ink, ...rule });
const label = (text: string | number, at: Vec, fontSize = 0.75, color = ink) =>
  new Text(String(text), { fontSize, color, weight: 'bold' }).moveTo(at);

function corner([x, y]: Vec, dx: number, dy = 0) {
  const turn: Vec = [x + dx - dy, y + dy + dx];
  return new Group(new Line([x - dy, y + dx], turn, rule), new Line(turn, [x + dx, y + dy], rule));
}

function onSides(state: Board, answer: boolean) {
  const { a, b } = state, k = 7.64 / (a + b + Math.max(a, b));
  const at = ([x, y]: Vec): Vec => [-3.45 + k * (x - a / 2), k * (y - b / 2)];
  const values = [a * a, answer ? a * a + b * b : 'c²', b * b];
  const result = new Group();
  squares(state).forEach((points, i) => {
    const square = new Polygon(points.map(at), { fill: red, ...rule });
    result.add(keyed(square, 'side:' + i),
      keyed(label(values[i]!, square.center(), i === 1 ? 1.85 : 1.05, paper), 'area:' + i));
  });
  const side = (text: number | string, p: Vec) => label(text, at(p), 0.56, paper);
  result.add(keyed(tile(triangle(state).map(at)), 'original:0'), corner(at([0, 0]), 0.24),
    side(a, [a * 0.52, 0.4]), side(b, [0.36, b * 0.59]), keyed(side('c', [a * 0.43, b * 0.37]), 'original:c'));
  return result;
}

function choice({ a, b }: Board, answer: boolean) {
  const area = a * a + b * b, sum = `${a}² + ${b}²`, c = Math.sqrt(area);
  if (answer) return new Group(label(sum, [4.1, 3.58], 1.03), label(area, [4.1, 0.29], 3.97, red),
    label('c = ' + (Number.isInteger(c) ? c : '√' + area), [4.1, -3.2], 1.27));
  return new Group(label(sum, [4.1, 3.73], 0.88), label(area, [4.1, 1.61], 2.44),
    new Line([1.25, 0], [6.95, 0], { ...rule, stroke: ink }),
    label(`(${a} + ${b})²`, [4.1, -0.71], 0.88), label((a + b) ** 2, [4.1, -2.83], 2.44));
}

// The two marks belong to the same triangle, even when shown on neighbouring copies.
function arcs({ a, b }: Board, single: Vec, double?: Vec) {
  const angle = Math.atan2(b, a), radius = double ? 1.25 : 0.91;
  return [new Arc({ center: single, radius, startAngle: Math.PI - angle, angle, ...rule }),
    ...[radius, radius * 0.74].map(r => new Arc({ center: double ?? single, radius: r,
      startAngle: double ? -Math.PI / 2 : 0, angle: Math.PI / 2 - angle, ...rule }))];
}

export function angles(state: Board) {
  const { a, b } = state, k = 6.6 / Math.max(a, b), w = a * k, h = b * k;
  const points = triangle({ a: w, b: h });
  return new Group(tile(points), corner(points[0], 0.48), ...arcs(state, points[1], points[2]),
    label('a', [w / 2, -0.51], 0.76), label('b', [-0.47, h / 2], 0.76),
    label('c', [w / 2 + 0.36, h / 2 + 0.37], 0.76)).shift([4 - w / 2, -3.18]);
}

function frame(state: Board, side: 'original' | 'copy', focus: Focus['focus']) {
  const left = side === 'original', { a, b } = state, width = a + b;
  const span = 6.28, k = span / width, d = width * 0.083;
  const at = ([x, y]: Vec): Vec => [(left ? -7.02 : 0.74) + k * x, -2.9 + k * y];
  const center: Vec = [width / 2, width / 2];
  const board = new Group();
  const add = (id: string | number, shape: Mobject) => board.add(keyed(shape, side + ':' + id));
  add('frame', new Rectangle({ width: span, height: span, fill: red, stroke: 'none' }).moveTo(at(center)));
  pieces(left ? { ...state, slide: 0 } : state).forEach((p, i) => add(i, tile(p.map(at))));
  const edge = (text: string, p: Vec, id = text) => add(id, label(text, at(p)));
  const inside = (text: string, p: Vec, size: number) => add(text, label(text, at(p), size, paper));
  if (focus === 'areas') {
    const area = width * width, covered = 2 * a * b;
    add('subtract', label(`${area} − ${covered} = ${area - covered}`, [left ? -3.88 : 3.88, 3.94], 0.64));
  }
  if (left) {
    board.add(corner(at([0, 0]), 0.33));
    edge('a', [a / 2, -d]);
    edge('b', [-d, b / 2]);
    edge('b', [a + b / 2, -d], 'base-b');
    inside('c', [a * 0.34, b * 0.34], 0.77);
    inside('c²', center, 1.85);
    board.add(corner(at([a, 0]), b * k * 0.085, a * k * 0.085));
    if (focus === 'angles') board.add(...arcs(state, at([a, 0])));
  } else if (focus === 'areas') {
    inside('a²', [a / 2, b + a / 2], 1.15);
    inside('b²', [a + b / 2, b / 2], 1.47);
    edge('a', [a / 2, -d]);
    edge('b', [a + b / 2, -d]);
    edge('b', [width + d, b / 2], 'height-b');
    edge('a', [width + d, b + a / 2], 'height-a');
    board.add(label('=', [0, 0.24], 1.15));
  }
  return board;
}

export const triangleSquares = (state: Board, _: DrawContext, { focus }: Focus) => onSides(state, focus === 'answer');
export const calculation = (state: Board, _: DrawContext, { focus }: Focus) => choice(state, focus === 'answer');
export const original = (state: Board, _: DrawContext, { focus }: Focus) => frame(state, 'original', focus);
export const rearranged = (state: Board, _: DrawContext, { focus }: Focus) => frame(state, 'copy', focus);
