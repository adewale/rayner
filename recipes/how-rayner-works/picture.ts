import { Arc, Group, Line, Polygon, Rectangle, Text, keyed, type Vec } from 'rayner';
import type { DrawContext } from 'rayner/explain';
import { pieces, squares, type Board } from './model.ts';

export type Focus = { focus: 'question' | 'angles' | 'pieces' | 'areas' | 'answer' };
const ink = '#1c1917', paper = '#fafaf9', red = '#c8102e';
const rule = { stroke: paper, strokeWidth: 0.045 };

function type(text: string, at: Vec, size: number, color = ink, bold = true) {
  return new Text(text, { fontSize: size, color, weight: bold ? 'bold' : 'normal' }).moveTo(at);
}

function rightAngle([x, y]: Vec, d: number) {
  const point: Vec = [x + d, y + d];
  return new Group(new Line([x, y + d], point, rule), new Line(point, [x + d, y], rule));
}

function onSides(state: Board, answer: boolean) {
  const { a, b } = state, k = 7.64 / (a + b + Math.max(a, b));
  const at = ([x, y]: Vec): Vec => [-3.45 + k * (x - a / 2), k * (y - b / 2)];
  const result = new Group();
  const sizes = [String(a * a), answer ? String(a * a + b * b) : '?', String(b * b)];
  squares(state).forEach((points, i) => {
    const square = new Polygon(points.map(at), { fill: red, ...rule });
    result.add(keyed(square, 'side:' + i),
      keyed(type(sizes[i]!, square.center(), i === 1 ? 1.85 : 1.05, paper), 'area:' + i));
  });
  result.add(keyed(new Polygon(pieces(state)[0]!.map(at), { fill: ink, ...rule }), 'original:0'),
    rightAngle(at([0, 0]), 0.24),
    type(String(a), at([a * 0.52, 0.4]), 0.56, paper),
    type(String(b), at([0.36, b * 0.59]), 0.56, paper),
    keyed(type('c', at([a * 0.43, b * 0.37]), 0.56, paper), 'original:c'));
  return result;
}

function choice({ a, b }: Board, answer: boolean) {
  const area = a * a + b * b, side = a + b;
  if (answer) {
    const c = Math.sqrt(area);
    return new Group(
      type(`${a}² + ${b}²`, [4.1, 3.58], 1.03),
      type(String(area), [4.1, 0.29], 3.97, red),
      type('c = ' + (Number.isInteger(c) ? c : '√' + area), [4.1, -3.2], 1.27));
  }
  return new Group(
    type(`${a}² + ${b}²`, [4.1, 3.73], 0.88),
    type(String(area), [4.1, 1.61], 2.44),
    new Line([1.25, 0], [6.95, 0], { stroke: ink, strokeWidth: 0.045 }),
    type(`(${a} + ${b})²`, [4.1, -0.71], 0.88),
    type(String(side * side), [4.1, -2.83], 2.44));
}

// The two acute angles in one triangle reappear on either side of the gap.
function angles({ a, b }: Board) {
  const k = 6.6 / Math.max(a, b), w = a * k, h = b * k;
  const x = 4 - w / 2, y = -3.18;
  const A: Vec = [x, y], B: Vec = [x + w, y], C: Vec = [x, y + h];
  return new Group(
    new Polygon([A, B, C], { fill: ink, ...rule }), rightAngle(A, 0.48),
    ...arcs(B, C, a, b, false),
    type('a', [x + w / 2, y - 0.51], 0.76),
    type('b', [x - 0.47, y + h / 2], 0.76),
    type('c', [x + w / 2 + 0.36, y + h / 2 + 0.37], 0.76));
}

function arcs(single: Vec, double: Vec, a: number, b: number, together: boolean) {
  const angle = Math.atan2(b, a), other = Math.PI / 2 - angle;
  const radius = together ? 0.91 : 1.25;
  return [new Arc({ center: single, radius, startAngle: Math.PI - angle, angle, ...rule }),
    ...[radius, radius * 0.74].map(r => new Arc({ center: double, radius: r,
      startAngle: together ? 0 : -Math.PI / 2, angle: other, ...rule }))];
}

function frame(state: Board, left: boolean, focus: Focus['focus']) {
  const { a, b } = state, side = a + b, k = 6.28 / side;
  const at = ([x, y]: Vec): Vec => [(left ? -7.02 : 0.74) + k * x, -2.9 + k * y];
  const key = (id: string) => (left ? 'original:' : 'copy:') + id;
  const board = new Group(keyed(new Rectangle({
    width: 6.28, height: 6.28, fill: red, stroke: 'none',
  }).moveTo(at([side / 2, side / 2])), key('frame')));
  pieces(state).forEach((points, i) =>
    board.add(keyed(new Polygon(points.map(at), { fill: ink, ...rule }), key(String(i)))));
  const label = (text: string, p: Vec, size = 0.75, color = ink, id = text) =>
    board.add(keyed(type(text, at(p), size, color), key(id)));
  const d = side * 0.083;
  if (left) {
    board.add(rightAngle(at([0, 0]), 0.33));
    label('a', [a / 2, -d]);
    label('b', [-d, b / 2]);
    label('b', [a + b / 2, -d], 0.75, ink, 'base-b');
    label('c', [a * 0.34, b * 0.34], 0.77, paper);
    label('c²', [side / 2, side / 2], 1.85, paper);
    const r = 0.085, corner = at([a + r * (b - a), r * side]);
    board.add(new Line(at([a - r * a, r * b]), corner, rule),
      new Line(corner, at([a + r * b, r * a]), rule));
    if (focus === 'angles') board.add(...arcs(at([a, 0]), at([a, 0]), a, b, true));
  } else if (focus === 'areas') {
    label('a²', [a / 2, b + a / 2], 1.15, paper);
    label('b²', [a + b / 2, b / 2], 1.47, paper);
    label('a', [a / 2, -d]);
    label('b', [a + b / 2, -d]);
    label('b', [side + d, b / 2], 0.75, ink, 'height-b');
    label('a', [side + d, b + a / 2], 0.75, ink, 'height-a');
    board.add(type('=', [0, 0.24], 1.15));
  }
  return board;
}

export function original(state: Board, _: DrawContext, { focus }: Focus) {
  return focus === 'question' || focus === 'answer'
    ? onSides(state, focus === 'answer') : frame({ ...state, slide: 0 }, true, focus);
}

export function rearranged(state: Board, _: DrawContext, { focus }: Focus) {
  if (focus === 'question' || focus === 'answer') return choice(state, focus === 'answer');
  if (focus === 'angles') return angles(state);
  return frame(state, false, focus);
}
