import assert from 'node:assert/strict';
import test from 'node:test';
import { describeExplainer, loadFonts, loadProject } from '../../../explain/testing.ts';
import { afterMoves } from '../../../explain/internal.ts';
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

test('seeking inside a group lands on each legal board in either order', async () => {
  const { scenarios } = await loadProject(Hanoi, import.meta.dirname);
  for (const { Scene: Source, values } of scenarios) {
    const n = Number(values.disks), route = shortest(n), half = (route.length-1)/2;
    const positions = ['A'.repeat(n)];
    for (const move of route) positions.push(positions.at(-1)!.replace(move[0]!, move[2]!));
    for (const step of ['clear', 'solved']) {
      const start = step === 'clear' ? 0 : half+1;
      for (let j = half-1; j > 0; --j) {
        const scene = await afterMoves(Source, step, j);
        const board = positions[start+j]!;
        const pegs = [...'ABC'].map(peg => [...board].flatMap((p, i) => p === peg ? [i+1] : []).reverse());
        assert.deepEqual(scene.state, { pegs });
        for (const [i, peg] of pegs.entries()) for (const [level, disk] of peg.entries()) {
          const [x, y] = scene.find('disk' + disk)!.center();
          assert.ok(Math.abs(x - 4.6*(i-1)) < 1e-5 && Math.abs(y - (0.8*level-1.45)) < 1e-5);
        }
      }
      await assert.rejects(afterMoves(Source, step, half+1), /No such move/);
    }
  }
});

test('readers can finish from the landing, then replay from the full tower', async () => {
  await loadFonts();
  const { scenarios } = await describeExplainer(Hanoi, { drawings: false });
  assert.equal(scenarios.length, Hanoi.settings[0]!.options.length);
  for (const { machines, values } of scenarios) {
    const n = Number(values.disks);
    const disks = Array.from({ length: n }, (_, i) => n - i);
    assert.deepEqual(machines![0]!.offers?.map(({ step, live }) => [step, live?.from, live?.state]), [
      ['clear', 'rest', { pegs: [[n], disks.slice(1), []] }],
      ['largest', 'rest', { pegs: [[], disks.slice(1), [n]] }],
      ['solved', 'start', { pegs: [disks, [], []] }],
    ]);
  }
});

test('the numbered disk clears the pegs while its neighbours stay put', async () => {
  const { scenarios } = await loadProject(Hanoi, import.meta.dirname);
  for (const { Scene, values } of scenarios) {
    const n = Number(values.disks);
    let prior: number[][] = [];
    const journeys: number[] = [];
    let moving = 0;
    await new Scene({ async frame(scene) {
      const board = scene.find('board');
      if (!board && !prior.length) return; // the opening heading
      assert.ok(board);
      const disks = scene.familyMembers().filter(m => /^disk\d+$/.test(m.key ?? ''));
      assert.equal(disks.length, n);
      const pegs = board.children.filter((_, index) => index % 3 === 0);
      assert.equal(pegs.length, 3);
      const changed: number[] = [];
      const positions = Array.from({ length: n }, (_, i) => {
        const disk = disks.find(m => m.key === 'disk' + (i + 1));
        assert.ok(disk);
        const [body, label] = disk.children;
        assert.ok(body && label);
        const [x, y] = body.center();
        assert.ok(Math.abs(x - label.center()[0]) < 0.01 && Math.abs(y - label.center()[1]) < 0.01);
        if (prior.length && Math.hypot(x - prior[i]![0]!, y - prior[i]![1]!) > 1e-6) changed.push(i + 1);
        if (pegs.every(peg => Math.abs(x - peg.center()[0]) > 1e-5))
          assert.ok(body.bottom()[1] > board.top()[1], 'disk travels above every peg');
        return [x, y];
      });
      assert.ok(changed.length <= 1, 'only one disk moves at a time');
      if (changed.length && moving !== changed[0]) journeys.push(moving = changed[0]!);
      prior = positions;
    }}).run();
    const expected = shortest(n);
    assert.equal(journeys.length, expected.length);
    assert.equal(journeys[Math.floor(expected.length / 2)], n);
  }
});
