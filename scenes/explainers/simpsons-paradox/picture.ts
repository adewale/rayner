import { Group, Line, Rectangle, keyed } from '../../../src/index.ts';
import { label, type DrawContext } from '../../../explain/drawing.ts';
import type { Scores } from './model.ts';

// A tile is ten attempts. Its colour says where, its number says how many went in.
export function scoreboard(s: Scores, d: DrawContext, view: 'short' | 'long' | 'blocks' | 'weights') {
  const { ink, emphasis, paper, soft } = d.look;
  const g = new Group();
  for (const [id, y] of [['A', 1.48], ['B', -1.52]] as const) {
    const row = s[id];
    g.add(keyed(label(d, id, { at: [-5.68, y], size: 0.92 }), 'player-' + id),
      keyed(label(d, 'Short   ' + row.near + '/10', { at: [-2.72, y], color: emphasis, size: 0.61 }), 'short-' + id));
    if (view !== 'short') g.add(keyed(label(d, 'Long   ' + row.far + '/10', { at: [1.49, y], size: 0.61 }), 'long-' + id));
    if (view !== 'short' && view !== 'long') g.add(
      keyed(label(d, row.made + '%', { at: [5.12, y], size: 0.8 }), 'total-' + id));
    for (let i = 0; i < 10; i++) {
      const x = (i - 4.5) * 0.94, near = i < row.short;
      const visible = view === 'blocks' || view === 'weights';
      const tile = new Group(new Rectangle({ width: 0.82, height: 0.8, cornerRadius: 0.095, stroke: 'none',
        fill: visible ? near ? emphasis : ink : soft, fillOpacity: visible ? 1 : 0.14,
      }).moveTo([x, y - 1]));
      if (visible) tile.add(label(d, String(near ? row.near : row.far), { at: [x, y - 1], color: paper, size: 0.62 }));
      g.add(keyed(tile, 'block-' + id + '-' + i));
    }
    g.add(keyed(new Line([0, y - 1.69], [0, y - 0.39], { stroke: ink, strokeWidth: 0.055 }), 'half-' + id));
    if (view === 'weights') g.add(keyed(label(d, `${row.short} × ${row.near} + ${row.long} × ${row.far}`,
      { at: [0, y - 2.09], size: 0.6 }), 'sum-' + id));
  }
  return g.add(keyed(label(d, '10 shots per block', { at: [0, 2.55], size: 0.61, color: soft }), 'unit'));
}
