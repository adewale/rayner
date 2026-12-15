import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, Rectangle, Scene, Succession, keyed } from '../src/index.ts';
import { loadFonts } from '../src/fonts.ts';
import { Machine, stage, tweenState } from '../explain/index.ts';
import { modelViews } from '../explain/view.ts';

await loadFonts();

class Room extends Scene {
  override state = { count: 1 };
  override shown = { extra: 0 };
}
const room = () => new Room({ async frame() {} });
const bar = (width: number) => new Group(keyed(new Rectangle({ width, height: 1 }), 'bar'));
const widths = (scene: Room) => modelViews(scene).map(v => v.current.width());
const rules = { events: ['add'] as const, next: ({ count }: Room['state']) => ({ count: count + 1 }) };

test('a single change gives every drawing the same inputs, leaves static objects alone and preserves a still picture', async () => {
  const scene = room(), s = stage(scene);
  const fixed = bar(8);
  await s.enter(fixed, st => bar(st.count), (st, _, sh) => bar(st.count + sh.extra));
  assert.deepEqual(widths(scene), [1, 1]);
  await s.change({ state: { count: 3 }, shown: { extra: 2 } });
  assert.deepEqual(widths(scene), [3, 5]);
  const before = scene.state, still = modelViews(scene)[0]!.current;
  await s.change({ shown: { extra: 4 } });
  assert.equal(scene.state, before);
  assert.equal(modelViews(scene)[0]!.current, still);
  assert.deepEqual(widths(scene), [3, 7]);
  assert.equal(fixed.width(), 8);
});

test('a delayed change captures the supplied facts but reads the other input and attached pictures at its turn', async () => {
  const scene = room(), s = stage(scene);
  const old = s.view(st => bar(st.count));
  await s.enter(old);
  const state = { count: 3 }, later = s.change({ state });
  state.count = 9;
  await s.clear();
  await scene.play(new Succession([
    s.enter((st, _, sh) => bar(st.count + sh.extra)),
    s.change({ shown: { extra: 2 } }), later,
  ]));
  assert.equal(old.current.width(), 1);
  assert.deepEqual(widths(scene), [5]);
  assert.deepEqual(scene.state, { count: 3 });
});

test('inferred machines use their own attached drawings, explicit selections still work', async () => {
  const scene = room(), s = stage(scene);
  const foreign = stage(room()).view(st => bar(st.count));
  const a = s.view(st => bar(st.count)), b = s.view(st => bar(2 * st.count));
  assert.throws(() => new Machine(scene, rules), /enter.*pictures/);
  assert.deepEqual(new Machine(scene, { ...rules, views: [] }).spec.views, []);
  await s.enter(a, b, foreign);
  const machine = new Machine(scene, rules);
  assert.deepEqual(machine.spec.views, [a, b]);
  await machine.send('add');
  assert.deepEqual(widths(scene), [2, 4]);
  assert.equal(foreign.current.width(), 1);
  await new Machine(scene, { ...rules, views: [b] }).send('add');
  assert.deepEqual(widths(scene), [2, 6]);
});

test('a local step illustration cannot accidentally become a model picture', async () => {
  const scene = room(), s = stage(scene);
  await s.present([{ id: 'one', title: 'Local', line: 'One.', caption: 'Just one example.', example: { n: 4 }, draw: st => bar(st.n) }]);
  assert.equal(modelViews(scene).length, 0);
  await assert.rejects(async () => { await s.change({ state: { count: 2 } }); }, /enter a model picture/);
  assert.equal(scene.state.count, 1);
});

test('invalid inputs and competing writers fail before changing the model', async () => {
  const scene = room(), s = stage(scene);
  await s.enter(st => bar(st.count));
  assert.throws(() => s.change({} as never), /state or shown/);
  assert.throws(() => s.change({ state: { count: NaN } }), /finite/);
  await assert.rejects(scene.play(s.change({ state: { count: 2 } }), s.change({ state: { count: 3 } })), /Scene.state/);
  assert.equal(scene.state.count, 1);
  assert.deepEqual(widths(scene), [1]);
});

test('continuous changes sample the same state for drawings that enter before playback', async () => {
  const scene = room(), s = stage(scene);
  const seen: number[] = [];
  const sweep = tweenState(scene, t => ({ count: 1 + t }));
  await s.enter(st => bar(st.count), st => { seen.push(st.count); return bar(2 * st.count); });
  await sweep;
  assert.ok(seen.some(n => n > 1 && n < 2));
  assert.deepEqual(widths(scene), [2, 4]);
});
