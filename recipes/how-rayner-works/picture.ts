import { Group, Line, Polygon, Rectangle, Text, keyed, type Vec } from 'rayner';
import type { DrawContext } from 'rayner/explain';
import { pieces, type Board } from './model.ts';

const colors = ['#145596', '#127b72', '#7946af', '#3c75b9'];

function square({ a, b, copies, slide }: Board, left: boolean, areas = false) {
  const side = a + b, scale = 5.95 / side;
  const at = ([x, y]: Vec): Vec => [(left ? -6.55 : 0.6) + scale * x, -3.13 + scale * y];
  const key = (name: string) => (left ? 'original:' : 'copy:') + name;
  const board = new Group(keyed(new Rectangle({
    width: 5.95, height: 5.95, fill: copies === 1 ? '#f6f8fa' : '#ffe69a',
    stroke: '#243855', strokeWidth: 0.048,
  }).moveTo(at([side / 2, side / 2])), key('frame')));
  pieces({ a, b, slide }).slice(0, copies).forEach((points, i) =>
    board.add(keyed(new Polygon(points.map(at), {
      fill: colors[i]!, stroke: '#ffffff', strokeWidth: 0.025,
    }), key(String(i)))));

  function label(text: string, p: Vec, color = '#182c46', fontSize = 0.74, id = text) {
    board.add(keyed(new Text(text, { color, fontSize }).moveTo(at(p)), key(id)));
  }
  function corner(p: Vec, q: Vec, r: Vec, stroke: string) {
    board.add(new Line(at(p), at(q), { stroke, strokeWidth: 0.04 }),
      new Line(at(q), at(r), { stroke, strokeWidth: 0.04 }));
  }
  if (left || copies === 1) {
    const d = side * 0.05;
    corner([0, d], [d, d], [d, 0], 'white');
    label('a', [a / 2, -d * 1.4]);
    label('b', [-d * 1.4, b / 2]);
    label('c', [a * 0.34, b * 0.34], 'white');
  }
  if (left) {
    label('b', [a + b / 2, -side * 0.07], '#182c46', 0.74, 'base-b');
    const k = 0.08;
    corner([a - k * a, k * b], [a + k * (b - a), k * side], [a + k * b, k * a], '#714400');
    label('c²', [side / 2, side / 2], '#714400', 1.08);
  } else if (areas) {
    label('a', [-side * 0.07, b + a / 2]);
    label('b', [side * 1.07, b / 2]);
    label('a²', [a / 2, b + a / 2], '#714400', 0.88);
    label('b²', [a + b / 2, b / 2], '#714400', 0.88);
  }
  return board;
}

export const original = (state: Board) => square({ ...state, copies: 4, slide: 0 }, true);
export const rearranged = (state: Board, _: DrawContext, { areas }: { areas: boolean }) => square(state, false, areas);
