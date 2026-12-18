import assert from 'node:assert/strict';
import test from 'node:test';
import { describeExplainer, loadFonts, loadProject } from '../../../explain/testing.ts';
import { Line, type Vec } from '../../../src/index.ts';
import { drawContext } from '../../../explain/drawing.ts';
import { map } from './map.ts';
import Hanoi from './scene.ts';
import { shortest } from './oracle/shortest.ts';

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
    // The move strips still let a reader reconstruct both trips. Check the
    // roles in the prose separately, against the independently found route.
    const [source, goal] = route[half]!.split('→');
    const parking = 'ABC'[steps[1]!.after.pegs.findIndex(p => p.includes(1))]!;
    assert.equal(steps[2]!.meta.line, route[half]);
    assert.ok(steps[2]!.meta.caption!.includes(`from ${parking} to ${goal}, using ${source} as the spare`));
    for (const [index, expected] of [[1, route.slice(0,half)], [3, route.slice(half+1)]] as const)
      assert.deepEqual(steps[index]!.meta.line!.match(/[ABC]→[ABC]/g), expected);
    assert.equal(steps[3]!.meta.title, `${half} + 1 + ${half} = ${route.length} moves`);
    assert.equal(taller.length, 2 * route.length + 1);
    assert.notEqual(taller[0]!.at(-1), route[0]!.at(-1));
    for (const { meta } of steps) assert.doesNotMatch(`${meta.caption} ${meta.line}`, /\b1 moves\b/);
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

test('the map has exactly one dot per board, one edge per legal move and three largest-disk bridges', async () => {
  await loadFonts();
  const ctx = drawContext({ palette: { paper: '#ffffff', ink: '#222222', accent: '#0969da', muted: '#656d76' } });
  const key = ([x, y]: Vec) => x.toFixed(5) + ',' + y.toFixed(5);
  const edge = (a: string, b: string) => [a, b].sort().join('/');
  for (const n of [3, 4]) {
    // Independently enumerate words smallest disk first. Read each marker from
    // the actual drawing, without using the layout or the production move rule.
    const boards = new Map<string, string>();
    const lookup = new Map<string, string>();
    const expected = new Set<string>();
    let dots: string[] = [], lines: Line[] = [];
    for (let i = 0; i < 3 ** n; i++) {
      const word = i.toString(3).padStart(n, '0');
      const pegs = [...'012'].map(p => [...word].flatMap((s, d) => s === p ? [d + 1] : []).reverse());
      const drawing = map.draw({ pegs }, ctx);
      const part = (name: string) => drawing.children.find(m => m.key === name)!;
      const point = key(part('here').center());
      boards.set(word, point);
      lookup.set(point, word);
      if (!i) {
        dots = part('positions').children.map(dot => key(dot.center()));
        lines = part('paths').children.map(line => { assert.ok(line instanceof Line); return line; });
      }
      for (const [disk, peg] of [...word].entries()) {
        if (word.indexOf(peg) !== disk) continue;
        for (const target of '012') {
          if (target === peg || word.slice(0, disk).includes(target)) continue;
          expected.add(edge(word, word.slice(0, disk) + target + word.slice(disk + 1)));
        }
      }
    }
    assert.equal(lookup.size, 3 ** n);
    assert.deepEqual(dots.sort(), [...lookup.keys()].sort());
    assert.deepEqual(['0','1','2'].map(p => boards.get(p.repeat(n))), [[1.05,-2.65],[4.05,2.35],[7.05,-2.65]].map(p => key(p as Vec)));
    const edges = lines.map(line => {
      const a = lookup.get(key(line.start())), b = lookup.get(key(line.end()));
      assert.ok(a && b);
      assert.equal((line.style.strokeWidth ?? 0) > 0.08, a.at(-1) !== b.at(-1));
      return edge(a, b);
    });
    assert.equal(lines.filter(line => (line.style.strokeWidth ?? 0) > 0.08).length, 3);
    assert.deepEqual(edges.sort(), [...expected].sort());
  }
});

test('the bars fold around the largest move and follow the independent shortest path', async () => {
  const { rhythm } = await import('./rhythm.ts');
  const ctx = drawContext({ palette: { paper: '#ffffff', ink: '#222222', accent: '#0969da', muted: '#656d76' } });
  for (const n of [1, 2, 3, 4]) {
    let board = 'A'.repeat(n);
    const expected = shortest(n).map(move => {
      const disk = board.indexOf(move[0]!) + 1;
      board = board.replace(move[0]!, move[2]!);
      return disk;
    });
    const drawing = rhythm.draw({pegs: [[...board].map((_,i) => n-i), [], []]}, ctx);
    const bars = drawing.children[0]!.children;
    assert.deepEqual(bars.map(bar => Math.round(bar.height() * n / 0.84)), expected);
  }
  assert.equal(rhythm.draw({pegs: [[3,2],[1],[]]},ctx).children.length, 1);
});

test('the picture introduces the goal, then the map, then the repeated disk sequence', async () => {
  const { scenarios } = await loadProject(Hanoi, import.meta.dirname);
  for (const { Scene, trace, values } of scenarios) {
    const rests = trace.steps.map(step => step.holdFrame);
    const seen: string[][] = [];
    await new Scene({ async frame(scene) {
      if (!rests.includes(scene.frameCount)) return;
      const keys = ['board', 'goal:board', 'paths', 'rhythm'].filter(key => scene.find(key));
      seen.push(keys);
      if (keys.includes('goal:board')) {
        const c = scene.find('goal:board')!.children[6]!.center()[0];
        for (let disk = 1; disk <= Number(values.disks); disk++)
          assert.ok(Math.abs(scene.find('goal:disk' + disk)!.center()[0] - c) < 1e-6);
      }
    }}).run();
    assert.deepEqual(seen, [
      ['board', 'goal:board'], ['board', 'paths'], ['board', 'paths'], ['board', 'paths', 'rhythm'],
    ]);
  }
});

test('going via B forces three complete smaller transfers around two crossings', () => {
  for (const n of [3, 4]) {
    const moves = shortest(n, true);
    const crossings = [];
    let word = 'A'.repeat(n);
    for (const [i, move] of moves.entries()) {
      const from = move[0]!, to = move[2]!;
      if (word.indexOf(from) === n - 1) crossings.push([i + 1, move, word.slice(0, -1)]);
      word = word.replace(from, to);
    }
    const half = shortest(n - 1).length;
    assert.deepEqual(crossings, [
      [half + 1, 'A→B', 'C'.repeat(n - 1)], [2 * half + 2, 'B→C', 'A'.repeat(n - 1)],
    ]);
    assert.equal(moves.length, n === 3 ? 11 : 23);
  }
});
