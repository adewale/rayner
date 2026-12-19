import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Dot, Group, Line, Scene, Text, keyed, renderFrame } from '../src/index.ts';
import { Machine } from '../explain/drawing.ts';
import { stage, loadFonts } from '../explain/testing.ts';
import { view } from '../explain/view.ts';

await loadFonts();

function sequence(runTime?: number | (() => number)) {
  return class Steps extends Scene {
    override state = { n: 0 };
    override async construct() {
      const position = (n: number) => n < 3 ? -4 : n === 3 ? -3 : 4;
      const a = view(this, ({ n }) => new Group(
        keyed(new Dot().moveTo([position(n), 0]), 'pointer'),
        ...(n === 0 ? [keyed(new Dot().moveTo([0, 2]), 'token')] : []),
        ...(n >= 2 ? [keyed(new Line([-1, 2], [1, 2]), 'link')] : []),
        // An invisible jump must not slow a visible exit or a small move.
        keyed(new Dot({ fill: 'none', stroke: 'none' }).moveTo([n % 2 ? -7 : 7, 1]), 'hidden'),
      ), { place: false });
      const b = view(this, ({ n }) => keyed(new Dot().moveTo([position(n) / 10, -2]), 'miniature'), { place: false });
      this.add(a, b);
      const machine = new Machine(this, { events: ['next'], runTime, next: ({ n }) => ({ n: n + 1 }) });
      await this.step('moves');
      await machine.sendSequence(['next', 'next', 'next', 'next']);
    }
  };
}

function sample(scene: Scene) {
  const x = scene.find('pointer')!.center()[0];
  assert.ok(Math.abs(x - 10 * scene.find('miniature')!.center()[0]) < 1e-5, 'both scales show the same position');
  return [1 - (scene.find('token')?.style.opacity ?? 0), scene.find('link')?.style.opacity ?? 0,
    x + 4, (x + 3) / 7][Number(scene.stateJson().n) - 1]!;
}

async function progress(fps: number, runTime?: number | (() => number)) {
  const steps: number[][] = [[], [], [], []];
  const Story = sequence(runTime);
  await new Story({ async frame(scene) {
    const n = Number(scene.stateJson().n);
    if (n) steps[n - 1]!.push(sample(scene));
  } }, { fps }).run();
  for (const values of steps) {
    assert.equal(values.length, 0.6 * fps);
    assert.ok(Math.abs(values.at(-1)! - 1) < 1e-6);
    for (let i = 1; i < values.length; i++) assert.ok(values[i]! >= values[i - 1]! - 1e-6);
  }
  return steps;
}

test('the same event spends, reveals and travels at different speeds, with one clock for both views', async () => {
  for (const fps of [30, 60]) {
    const steps = await progress(fps);
    const [exit, reveal, near, far] = steps.map(values => values.findIndex(x => x > 0.95) + 1) as [number, number, number, number];
    assert.ok(exit > 1 && exit < reveal && reveal <= near && near < far, [exit, reveal, near, far].join(', '));
    assert.ok(steps[1]![0]! > 0, 'a lone entrance starts without waiting for an empty exit');
    for (const i of [3, 1, 2, 0]) {
      const at = fps / 5, frame = i * fps * 0.6 + at;
      const scene = await renderFrame(sequence(), frame, undefined, { fps });
      assert.equal(scene.state.n, i + 1);
      assert.equal(sample(scene), steps[i]![at - 1]);
    }
  }
});

test('an explicit event duration, even the default value, preserves the staged halves and full travel time', async () => {
  for (const seconds of [0.6, () => 0.6]) {
    const steps = await progress(30, seconds);
    assert.equal(steps[0]![8], 1);
    assert.equal(steps[1]![8], 0);
    for (const i of [2, 3]) assert.ok(Math.abs(steps[i]![8]! - 0.5) < 1e-6);
  }
});

test('a geometric presentation edit takes less time than a discrete model move and an explicit stage duration wins', async () => {
  class Host extends Scene {
    override state = { x: 0 };
    override shown = { y: 0 };
  }
  const scene = new Host({ async frame() {} });
  const s = stage(scene, { heading: false });
  await s.present({ add: ({ x }, _, { y }) => keyed(new Dot().moveTo([x, y]), 'point'), runTime: 0 });
  const start = scene.frameCount;
  await s.present({ shown: { y: 1 } });
  const shown = scene.frameCount - start;
  await s.present({ change: { x: 4 } });
  const move = scene.frameCount - shown - start;
  assert.ok(shown > 1 && shown < move);
  await s.present({ state: { x: 1 }, runTime: 1 });
  assert.equal(scene.frameCount - start - shown - move, scene.fps);
  const [x, y] = scene.find('point')!.center();
  assert.ok(Math.hypot(x - 1, y - 1) < 1e-6);
});

test('a change of reading preserves both halves of the title handoff', async () => {
  class Host extends Scene {
    override shown = { detail: false };
  }
  const ink: number[][] = [];
  const scene = new Host({ async frame(s) {
    ink.push(['summary', 'detail'].map(key => s.find(key)?.children[0]?.style.opacity ?? 0));
  } });
  const s = stage(scene, { heading: false });
  await s.present({ add: (_, __, { detail }) => new Group(detail
    ? keyed(new Text('All entries'), 'detail')
    : keyed(new Text('Overview'), 'summary')), runTime: 0 });
  await s.present({ shown: { detail: true } });
  assert.equal(ink.length, scene.fps);
  assert.ok(ink[6]![0]! > 0 && ink[6]![1] === 0);
  assert.deepEqual(ink[14], [0, 0]);
  assert.ok(ink[21]![0] === 0 && ink[21]![1]! > 0 && ink[21]![1]! < 1);
  assert.deepEqual(ink.at(-1), [0, 1]);
});

test('a sampled journey that returns to its starting point keeps every tick of its linear clock', async () => {
  class Orbit extends Scene {
    override state = { t: 0 };
    override async construct() {
      await stage(this, { heading: false }).present([
        { id: 'round', title: 'One turn', caption: 'Follow the orbit.', stateAt: t => ({ t }) },
      ], { draw: ({ t }) => keyed(new Dot().moveTo([Math.cos(t * 2 * Math.PI), Math.sin(t * 2 * Math.PI)]), 'planet') });
    }
  }
  const seen: number[] = [];
  const scene = await new Orbit({ async frame(s) {
    const t = Number(s.stateJson().t);
    if (t > 0 && t < 1) {
      const [x, y] = s.find('planet')!.center();
      const angle = 2 * Math.PI * (seen.length + 1) / s.fps;
      assert.ok(Math.hypot(x - Math.cos(angle), y - Math.sin(angle)) < 1e-6);
      seen.push(t);
    }
  } }).run();
  assert.equal(seen.length, scene.fps - 1);
  assert.equal(scene.state.t, 1);
});
