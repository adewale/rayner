import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadProject } from '../../../explain/testing.ts';
import { Text } from '../../../src/index.ts';
import type { View } from '../../../explain/index.ts';
import type { BoardState, Turn } from './model.ts';
import { prepareInterval } from '../../../explain/internal.ts';
import type { Mobject, VMobject } from '../../../src/index.ts';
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

test('the first trail reaches its ball, and revisiting each landing restores every bead, chip and total', async () => {
  const { Scene, trace } = (await loadProject(GaltonBoard, import.meta.dirname)).scenario();
  const drop = await prepareInterval(Scene, 'drop');
  const frames = (name: string) => Number(trace.steps.find(step => step.step === name)!.meta.motionFrames);
  for (const f of [frames('drop'), 0, 10, 48, 97, 12]) {
    const scene = drop(f);
    const trail = scene.find('trail') as VMobject;
    const [x, y] = scene.find('ball')!.center();
    const [u, v] = trail.pointFromProportion(trail.style.drawFraction!);
    assert.ok(close(x, u) && close(y, v), `trail at frame ${f}`);
  }

  const pile = await prepareInterval(Scene, 'pile');
  const paths = routes(ROWS).map(route => routePath(route));
  const last = frames('pile');
  const ids = paths.map((_, i) => `bead:${i}`);
  const initial = pile(0);
  const beads = ids.map(id => initial.find(id)!);
  assert.equal(new Set(beads).size, 64);
  const seen = new Set<number>();
  for (const f of [last, ...Array.from({ length: last }, (_, i) => last - 1 - i), last]) {
    const scene = pile(f);
    const seconds = f / scene.fps;
    const bins = Array(7).fill(0);
    let arrived = 0;
    for (const [i, path] of paths.entries()) {
      const progress = Math.min(1, Math.max(0, (seconds - 0.045 * i) / 1.5));
      const alpha = progress ** 3 * (10 - 15 * progress + 6 * progress ** 2);
      const [u, v] = path.pointFromProportion(alpha);
      const bead = scene.find(ids[i]!)!;
      assert.equal(bead, beads[i]);
      const [x, y] = bead.center();
      assert.ok(close(x, u) && close(y, v) && close(bead.style.opacity, Math.sin(Math.PI * alpha)), `bead ${i} frame ${f}`);
      if (seconds >= 1.5 + 0.045 * i - 1e-9) {
        arrived++;
        bins[i.toString(2).split('1').length - 1]++;
      }
    }
    assert.equal(Number((scene.find('dropped') as Text).text), arrived);
    seen.add(arrived);
    for (const [bin, n] of bins.entries()) {
      const chips = scene.find(`bar:${bin}`)!.children.filter(chip => chip.style.opacity > 0);
      assert.equal(chips.length, n);
      const label = scene.find(`count:${bin}`) as Text;
      if (arrived < 64) assert.equal(label.style.opacity, 0);
      if (f === last) {
        assert.equal(label.style.opacity, 1);
        assert.equal(label.text, String(n));
      }
    }
  }
  assert.equal(seen.size, 65);
});

test('changing the supplied turns moves both routes and rewrites the board labels', async () => {
  const { Scene, trace } = (await loadProject(GaltonBoard, import.meta.dirname)).scenario();
  const first: Turn[] = ['R', 'L', 'L', 'L', 'R', 'L'];
  const second: Turn[] = ['L', 'R', 'L', 'L', 'R', 'L'];
  for (const id of ['drop', 'predict']) {
    const endFrame = Number(trace.steps.find(step => step.step === id)!.meta.motionFrames);
    const scene = (await prepareInterval(Scene, id))(endFrame);
    const view = scene.mobjects.find(m => m.find('trail')) as View<Mobject, BoardState>;
    const state: BoardState = { rows: 6, dropped: 0, counts: Array(7).fill(0), routes: [first, second] };
    if (id === 'drop') {
      state.routes = [first];
      state.dropped = state.counts[2] = 1;
    }
    const changed = view.draw(state, {});
    const labels = changed.family().filter(m => m instanceof Text).map(m => m.text);
    assert.ok(labels.includes(first.join(' ')));
    assert.ok(!labels.includes(FIRST.join(' ')));
    const [x, y] = restAt(6, 2);
    for (const key of id === 'drop' ? ['trail'] : ['trail', 'swapped']) {
      const end = (changed.find(key) as VMobject).pointFromProportion(1);
      assert.ok(close(end[0], x) && close(end[1], y));
    }
    if (id === 'drop') {
      assert.ok(labels.includes('2 right, 4 left'));
      assert.ok(close(changed.find('ball')!.center()[0], x));
    } else assert.ok(labels.includes(second.join(' ')));
  }
});
