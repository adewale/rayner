// The player owns seeking. Exercise its private sampling operations here so a
// scene author can write and test a lesson using only the package entry points.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { Text } from '../src/index.ts';
import type { Scene, Mobject, VMobject } from '../src/index.ts';
import { loadProject } from '../explain/testing.ts';
import type { View } from '../explain/testing.ts';
import { afterMoves, prepareInterval } from '../explain/internal.ts';
import Hanoi from '../scenes/tutorial/hanoi/scene.ts';
import { shortest } from '../scenes/tutorial/hanoi/oracle/shortest.ts';
import Analemma from '../scenes/explainers/analemma/scene.ts';
import { noon, circle } from '../scenes/explainers/analemma/model.ts';
import { check } from '../scenes/explainers/analemma/fidelity.ts';
import GreatCircle from '../scenes/explainers/great-circle/scene.ts';
import GaltonBoard from '../scenes/explainers/galton-board/scene.ts';
import { FIRST, ROWS, routes } from '../scenes/explainers/galton-board/model.ts';
import type { BoardState, Turn } from '../scenes/explainers/galton-board/model.ts';
import { restAt, routePath } from '../scenes/explainers/galton-board/picture.ts';

const directory = (name: string) => fileURLToPath(new URL('../scenes/' + name, import.meta.url));

test('seeking inside a group lands on each legal board in either order', async () => {
  const { scenarios } = await loadProject(Hanoi, directory('tutorial/hanoi'));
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
        // The full shortest route follows the map's bottom edge. Locate the
        // ring by distance travelled, independently of the recursive layout.
        assert.equal(scene.find('goal:board'), undefined);
        if (step === 'solved') {
          const [cursor] = scene.find('cursor')!.center();
          assert.ok(Math.abs(cursor - (-7.55 + 7.2 * (start+j) / route.length)) < 1e-5);
          assert.equal(scene.find('rhythm')!.children.length, route.length);
        } else {
          assert.equal(scene.find('cursor'), undefined);
          assert.equal(scene.find('rhythm'), undefined);
        }
        const [u, v] = scene.find('here')!.center();
        assert.ok(Math.abs(u - (1.05 + 6 * (start + j) / route.length)) < 1e-5 && Math.abs(v + 2.65) < 1e-5);
        for (const [i, peg] of pegs.entries()) for (const [level, disk] of peg.entries()) {
          const [x, y] = scene.find('disk' + disk)!.center();
          assert.ok(Math.abs(x - (-3.95 + 2.55*(i-1))) < 1e-5 && Math.abs(y - (0.8*level-1.45)) < 1e-5);
        }
      }
      await assert.rejects(afterMoves(Source, step, half+1), /No such move/);
    }
  }
});

// Read the two actual drawings independently. Inverting the camera projection
// must recover the chart’s time and declination, including between stops.
function observation(scene: Scene) {
  const [x, y] = scene.find('sky-sun')!.center(), [u, v] = scene.find('clock-sun')!.center();
  const guide = scene.find('height-guide')!.box()!;
  assert.ok(Math.abs(guide[1] - v) < 0.0001 && Math.abs(guide[3] - v) < 0.0001);
  assert.ok(guide[0] < u && guide[2] > u);
  const hour = Math.atan((x + 3.45) / 4.72);
  const dec = Math.atan((y + 0.24) * Math.cos(hour) / 4.72);
  assert.ok(Math.abs((u - 3.38) / 0.143 - hour * 720 / Math.PI) < 0.001);
  assert.ok(Math.abs((v + 0.24) / 0.084 - dec * 180 / Math.PI) < 0.001);
  return [x,y,u,v];
}

test('all twelve stops describe the same year and scrubbing in either direction agrees with playback in both pictures', async () => {
  const { scenarios } = await loadProject(Analemma, directory('explainers/analemma'));
  assert.equal(scenarios.length, 1);
  const { trace, Scene: Source } = scenarios[0]!;
  check(trace);
  const endpoints: number[][] = [];
  const played = new Map<number, number[]>();
  const frames = new Set<number>();
  for (const step of trace.steps.slice(1)) {
    if (step.step === 'stride') {
      assert.equal(step.meta.motionFrames, 138);
      const sample = await prepareInterval(Source, step.step);
      for (let frame = 138; frame >= 0; frame--) {
        const s = sample(frame);
        const p = noon(171 + frame / 3, circle);
        const [x, y] = s.find('clock-sun')!.center();
        assert.ok(Math.hypot(x - (3.38 + 0.143 * p.minutes), y - (-0.24 + 0.084 * p.declination)) < 1e-5);
      }
      continue;
    }
    const last = step.holdFrame!, n = Number(step.meta.motionFrames);
    assert.ok(n >= 60, step.step);
    for (let f = last-n+1; f <= last; ++f) frames.add(f);
  }
  await new Source({
    async frame(s) { if (frames.has(s.frameCount)) played.set(s.frameCount, observation(s)); },
    async stepEnd(s, step) {
      if (step.name === 'stride') {
        // The daily steps temporarily replace the sky. The dial stays at the August observation.
        assert.equal(s.find('sky-sun'), undefined);
        assert.ok(s.find('day-171-1'));
        assert.deepEqual([...s.find('clock-sun')!.center()], endpoints.at(-1)!.slice(2));
        return;
      }
      endpoints.push(observation(s));
    },
  }).run();
  const timed = trace.steps.filter(s => s.step !== 'stride');
  assert.equal(trace.steps.length, 12);
  assert.equal(endpoints.length, 11);
  assert.equal(played.size, 939);
  for (let i = 1; i < endpoints.length; i++) {
    const step = timed[i]!, n = Number(step.meta.motionFrames);
    const sample = await prepareInterval(Source, step.step);
    for (const f of [n, 1, ...Array.from({ length: n }, (_, j) => n-j), 0]) {
      const points = observation(sample(f));
      const expected = f ? played.get(step.holdFrame! - n + f)! : endpoints[i-1]!;
      for (let j = 0; j < 4; j++) {
        assert.ok(Math.abs(points[j]! - expected[j]!) < 0.0001, step.step + ' frame ' + f);
        if (f === n) assert.ok(Math.abs(points[j]! - endpoints[i]![j]!) < 0.0001, step.step);
      }
    }
  }
});

test('seeking either way keeps the arc pinned as it changes sides and straightens', async () => {
  const { Scene, trace } = (await loadProject(GreatCircle, directory('explainers/great-circle'))).scenario();
  const shape = (scene: Scene) => {
    const points = scene.find('route:LHR-LAX')!.pointArrays()[0]!;
    const [x, y] = scene.find('city:LHR')!.center(), [u, v] = scene.find('city:LAX')!.center();
    assert.ok(Math.hypot(points[0]! - x, points[1]! - y) < 1e-5);
    assert.ok(Math.hypot(points.at(-2)! - u, points.at(-1)! - v) < 1e-5);
    const mid = points.length / 2 - 1;
    // Signed area relative to the chord between the pins.
    const area = (u - x) * (points[mid + 1]! - y) - (v - y) * (points[mid]! - x);
    const words = JSON.stringify(scene.derivedJson().picture);
    assert.match(words, Math.abs(area) < 1e-5 ? /straight line/ : area / (u - x) > 0 ? /bowing above/ : /bowing below/);
    return area;
  };
  const pause = await prepareInterval(Scene, 'pause'), turn = await prepareInterval(Scene, 'turn');
  const frames = (id: string) => Number(trace.steps.find(s => s.step === id)!.meta.motionFrames);
  const end = frames('turn'), midway = Math.round(end / 2);
  const beyond = shape(turn(midway));
  assert.ok(Math.abs(shape(turn(end))) < 1e-5);
  const before = shape(turn(0));
  assert.ok(before * beyond < 0);
  assert.equal(shape(pause(frames('pause'))), before);
  assert.ok(Math.abs(shape(pause(0))) > Math.abs(before));
  assert.equal(shape(turn(midway)), beyond);
});

const close = (a: number, b: number, eps = 1e-3) => Math.abs(a - b) < eps;

test('the first trail reaches its ball, and revisiting each landing restores every bead, chip and total', async () => {
  const { Scene, trace } = (await loadProject(GaltonBoard, directory('explainers/galton-board'))).scenario();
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
  const { Scene, trace } = (await loadProject(GaltonBoard, directory('explainers/galton-board'))).scenario();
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
