import assert from 'node:assert/strict';
import test from 'node:test';
import { loadProject } from '../../../explain/testing.ts';
import Hanoi from './scene.ts';

// Search by assigning a peg to each disk, smallest first. The leftmost
// occurrence of a peg is its top disk. No solver or transition code is shared.
function shortest(n: number) {
  const paths = new Map<string, string[]>([['A'.repeat(n), []]]);
  for (const [board, path] of paths) {
    for (const from of 'ABC') for (const to of 'ABC') {
      const disk = board.indexOf(from), top = board.indexOf(to);
      if (disk < 0 || (top >= 0 && top <= disk)) continue;
      const next = board.slice(0, disk) + to + board.slice(disk + 1);
      if (!paths.has(next)) paths.set(next, [...path, `${from}→${to}`]);
    }
  }
  assert.equal(paths.size, 3 ** n);
  return paths.get('C'.repeat(n))!;
}

test('each offered size plays the shortest route and asks where the smaller tower waits before the largest move', async () => {
  const { scenarios } = await loadProject(Hanoi, import.meta.dirname);
  const [setting] = Hanoi.settings;
  const sizes: string[] = setting!.options.map(o => o.value);
  assert.equal(setting!.default, '3');
  assert.ok(['3', '4'].every(size => sizes.includes(size)), 'existing disk links remain valid');
  assert.deepEqual(scenarios.map(s => s.values.disks), sizes);
  for (const { values, trace } of scenarios) {
    const n = Number(values.disks);
    assert.ok(Number.isInteger(n) && n >= 2 && n <= 5, 'the tutorial checks two through five disks');
    const route = shortest(n), taller = shortest(n + 1), half = shortest(n - 1).length;
    const smaller = Array.from({ length: n - 1 }, (_, i) => n - i - 1);
    const { steps } = trace;
    assert.deepEqual(steps.map(s => s.step), ['start', 'clear', 'largest', 'solved']);
    const moves = steps.map(s => s.evidence?.filter(e => e.kind === 'event').map(e => e.event) ?? []);
    assert.deepEqual(moves.map(m => m.length), [0, half, 1, half]);
    assert.deepEqual(moves.flat(), route);
    assert.deepEqual(steps.map(s => s.after.pegs), [
      [[n, ...smaller], [], []], [[n], smaller, []], [[], smaller, [n]], [[], [], [n, ...smaller]],
    ]);
    const question = steps[0]!.meta.predict!;
    assert.deepEqual(question.options, ['A', 'B', 'C']);
    assert.match(question.prompt!, new RegExp(`disk ${n} can go straight to C`));
    assert.equal(question.answer, 'ABC'[steps[1]!.after.pegs.findIndex(peg => peg.includes(1))]);
    assert.deepEqual(steps.slice(1).map(step => step.meta.predict), [undefined, undefined, undefined]);
    assert.match(steps[0]!.meta.caption!, /one top disk.*empty peg or onto a larger disk/);
    assert.match(steps[1]!.meta.caption!, /C must be empty.*leaves B/);
    assert.equal(steps[3]!.meta.title, `${half} + 1 + ${half} = ${route.length} moves`);
    assert.equal(taller.length, 2 * route.length + 1);
    assert.notEqual(taller[0]!.at(-1), route[0]!.at(-1));
    for (const { meta } of steps) assert.doesNotMatch(`${meta.caption} ${meta.line}`, /\b1 moves\b/);
  }
});
