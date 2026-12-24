import test from 'node:test';
import assert from 'node:assert/strict';
import { pieces } from './model.ts';

type Point = [number, number];
const delta = ([x, y]: Point, [u, v]: Point): Point => [x - u, y - v];
const dot = ([x, y]: Point, [u, v]: Point) => x * u + y * v;
const close = (x: number, y: number) => assert.ok(Math.abs(x - y) < 1e-8, `${x} vs ${y}`);

// Disjoint convex interiors have a separating line along an edge of one polygon.
// Boundary contact is allowed, including shared diagonals of the final rectangles.
function separate(p: Point[], q: Point[]) {
  return p.some((v, i) => {
    const [dx, dy] = delta(p[(i + 1) % p.length]!, v);
    const project = (w: Point) => dot(w, [-dy, dx]);
    return Math.max(...p.map(project)) <= Math.min(...q.map(project)) + 1e-9
      || Math.max(...q.map(project)) <= Math.min(...p.map(project)) + 1e-9;
  });
}

function check(panels: Point[][], side: number) {
  panels.forEach((p, i) => {
    for (const coordinate of p.flat()) assert.ok(coordinate >= -1e-9 && coordinate <= side + 1e-9);
    for (const q of panels.slice(i + 1)) assert.ok(separate(p, q) || separate(q, p), 'overlap');
  });
}

test('the four pieces stay rigid and inside the frame without crossing during either slide', () => {
  for (const [a, b] of [[3, 4], [2, 4], [4, 4], [9, 1], [1, 9], [2.5, 3.25]] as const) {
    const start = pieces({ a, b, slide: 0 });
    for (let frame = 0; frame <= 120; frame++) {
      const tiles = pieces({ a, b, slide: frame / 60 });
      assert.equal(tiles.length, 4);
      check(tiles, a + b);
      tiles.forEach(([p, q, r], i) => {
        const [o, u, v] = start[i]!;
        const x = delta(q, p), y = delta(r, p);
        close(dot(x, x), a * a);
        close(dot(y, y), b * b);
        close(dot(x, y), 0);
        for (const d of [...delta(x, delta(u, o)), ...delta(y, delta(v, o))]) close(d, 0);
      });
    }
  }
});

test('the gaps fill the rest of each frame exactly, including when the legs are equal', () => {
  for (const [a, b, area] of [[3, 4, 25], [2, 4, 20], [4, 4, 32], [12, 5, 169]] as const) {
    const s = a + b;
    const before = pieces({ a, b, slide: 0 });
    const gap = before.map(tile => tile[1]);
    check([...before, gap], s);
    let twiceArea = 0;
    for (let i = 0; i < 4; i++) {
      const p = gap[i]!, q = gap[(i + 1) % 4]!, r = gap[(i + 3) % 4]!;
      close(dot(delta(q, p), delta(r, p)), 0);
      close(dot(delta(q, p), delta(q, p)), area);
      twiceArea += p[0] * q[1] - p[1] * q[0];
    }
    close(Math.abs(twiceArea) / 2, area);
    check([...pieces({ a, b, slide: 2 }),
      [[0, b], [a, b], [a, s], [0, s]], [[a, 0], [s, 0], [s, b], [a, b]]], s);
    close(s * s - 4 * a * b / 2, area);
    close(a * a + b * b, area);
  }
});

test('the overlap check rejects a misplaced piece even with unchanged total piece area', () => {
  const tiles = pieces({ a: 3, b: 4, slide: 2 });
  for (const p of tiles[1]!) p[0] -= 0.1;
  assert.throws(() => check(tiles, 7), /overlap/);
});
