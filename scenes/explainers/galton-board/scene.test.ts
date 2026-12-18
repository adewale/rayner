import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadProject } from '../../../explain/testing.ts';
import { Text } from '../../../src/index.ts';
import type { Mobject } from '../../../src/index.ts';
import GaltonBoard from './scene.ts';
import { FIRST, ROWS, binOf, boardStory, routes } from './model.ts';
import { CHART_H, FLOOR, TALLEST, binX, hops, restAt, routePath } from './picture.ts';

const close = (a: number, b: number, eps = 1e-3) => Math.abs(a - b) < eps;

test('galton-board: the bars are as tall as the model’s counts, the labels say them, and the brace spans the bins it counts', async () => {
  const m = boardStory(), seen: string[] = [];
  const project = await loadProject(GaltonBoard, import.meta.dirname, {
    atRest(scene, step) {
      const part = (key: string): Mobject => {
        const found = scene.familyMembers().find((p) => p.key === key);
        assert.ok(found, `${step.name}: no part keyed ${key}`);
        return found;
      };
      seen.push(step.name);
      if (step.name === 'orders') {
        assert.equal((part('incoming-L') as Text).text, '2');
        assert.equal((part('incoming-R') as Text).text, '1');
        // The merged final L must still account for two separate histories.
        const words = scene.familyMembers().filter((m): m is Text => m instanceof Text)
          .sort((a, b) => b.center()[1] - a.center()[1])
          .map(t => t.text).filter(t => /^(Last turn [LR]|[LR] [LR] [LR])$/.test(t));
        assert.deepEqual(words, ['Last turn R', 'L L R', 'Last turn L', 'L R L', 'R L L']);
      }
      if (step.name === 'drop') {
        // The first ball rests on the floor of the bin its rights name.
        const [x, y] = part('ball').center(), [rx, ry] = restAt(ROWS, binOf(FIRST));
        assert.ok(close(x, rx) && close(y, ry), `the ball is at ${x}, ${y}`);
      }
      if (step.name === 'predict') {
        const [left, right] = [part('swapped'), part('trail')];
        assert.ok(left.box()![0] < right.box()![0], 'the swapped route first turns left');
        assert.ok(!scene.familyMembers().some((p) => p.key === 'pile'), 'the pile is still hidden');
      }
      if (step.name === 'pile' || step.name === 'bell') {
        m.counts.forEach((count, bin) => {
          const [x0, y0, x1, y1] = part(`bar:${bin}`).box()!;
          assert.ok(close((x0 + x1) / 2, binX(ROWS, bin)), `bar ${bin} stands in its bin`);
          assert.ok(close(y0, FLOOR), `bar ${bin} stands on the floor`);
          assert.ok(close(y1 - y0, (count / TALLEST) * CHART_H), `bar ${bin} is ${count} balls tall`);
          const label = part(`count:${bin}`);
          assert.ok(label instanceof Text);
          assert.equal(label.text, String(count));
        });
      }
      if (step.name === 'pile') {
        assert.equal((part('dropped') as Text).text, String(m.total));
        assert.ok(scene.familyMembers().some((p) => p instanceof Text && p.text === 'Middle bin: 20/64'));
      }
      if (step.name === 'bell') {
        // The brace runs from the left wall of the first bin it counts to the right wall of the last.
        const [x0, , x1] = part('brace').box()!;
        assert.ok(close(x0, binX(ROWS, m.lo) - 0.5, 0.02) && close(x1, binX(ROWS, m.hi) + 0.5, 0.02), `the brace spans ${x0} to ${x1}`);
        // The shaded area stands on the floor between the same walls.
        const [a0, b0, a1] = part('bell:area').box()!;
        assert.ok(close(a0, binX(ROWS, m.lo) - 0.5, 0.02) && close(a1, binX(ROWS, m.hi) + 0.5, 0.02) && close(b0, FLOOR, 0.02));
      }
    },
  });
  assert.equal(project.scenarios.length, 1);
  assert.deepEqual(seen, ['three', 'orders', 'drop', 'predict', 'pile', 'paths', 'bell', 'edges']);
});

test('galton-board: every route’s path starts above the top peg, ends in the bin its rights name, and is its hops joined', () => {
  for (const route of routes(ROWS)) {
    const path = routePath(route), [x, y] = path.pointFromProportion(1), [rx, ry] = restAt(ROWS, binOf(route));
    assert.ok(close(x, rx) && close(y, ry), route.join(''));
    const parts = hops(route);
    assert.equal(parts.length, ROWS + 2);
    // Each hop begins where the one before ended.
    for (let i = 1; i < parts.length; i++) {
      const [ex, ey] = parts[i - 1]!.pointFromProportion(1), [sx, sy] = parts[i]!.pointFromProportion(0);
      assert.ok(close(ex, sx) && close(ey, sy), `${route.join('')} hop ${i}`);
    }
  }
});

test('during the drop each bar counts just the routes that have landed so far', async () => {
  const { Scene, trace } = (await loadProject(GaltonBoard, import.meta.dirname)).scenario();
  const step = trace.steps.find(step => step.step === 'pile')!;
  const start = (step.holdFrame ?? step.frame1) - Number(step.meta.motionFrames);
  const seen = new Set<number>();
  await new Scene({ async frame(scene) {
    if (scene.currentStep?.name !== 'pile') return;
    const count = scene.find('dropped') as Text | undefined;
    // During the keyed handoff an invisible text run can already be present while
    // the empty chips have no geometry. The first timed frame must have all bins.
    if (scene.frameCount <= start) {
      assert.equal(scene.find('pile'), undefined);
      if (count) {
        assert.equal(count.text, '00');
        assert.equal(count.style.opacity, 0);
      }
      return;
    }
    assert.ok(count);
    const arrived = Number(count.text);
    assert.ok('dropped' in scene.state && 'counts' in scene.state);
    assert.equal(scene.state.dropped, arrived);
    seen.add(arrived);
    const bins = Array(7).fill(0);
    for (let route = 0; route < arrived; ++route) bins[route.toString(2).split('1').length - 1]++;
    assert.deepEqual(scene.state.counts, bins);
    for (const [bin, n] of bins.entries()) {
      const bar = scene.find(`bar:${bin}`)!;
      assert.ok(close(bar.height(), n * CHART_H / TALLEST), `ball ${arrived}, bin ${bin}`);
    }
  } }).run();
  assert.deepEqual([...seen], Array.from({ length: 65 }, (_, i) => i));
});
