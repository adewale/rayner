import { tweenState } from '../explain/view.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, Rectangle, Scene, Succession, keyed } from '../src/index.ts';
import { loadFonts } from '../src/fonts.ts';
import { Machine } from '../explain/drawing.ts';
import { stage } from '../explain/testing.ts';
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
  await s.present({ add: [fixed, st => bar(st.count), (st, _, sh) => bar(st.count + sh.extra)] });
  assert.deepEqual(widths(scene), [1, 1]);
  await s.present({ state: { count: 3 }, shown: { extra: 2 } });
  assert.deepEqual(widths(scene), [3, 5]);
  const before = scene.state, still = modelViews(scene)[0]!.current;
  await s.present({ shown: { extra: 4 } });
  assert.equal(scene.state, before);
  assert.equal(modelViews(scene)[0]!.current, still);
  assert.deepEqual(widths(scene), [3, 7]);
  assert.equal(fixed.width(), 8);
});

test('a delayed change captures the supplied facts but reads the other input and attached pictures at its turn', async () => {
  const scene = room(), s = stage(scene);
  const old = await s.present({ add: st => bar(st.count) });
  const state = { count: 3 }, later = s.present({ state });
  state.count = 9;
  await s.clear();
  await scene.play(new Succession([
    s.present({ add: (st, _, sh) => bar(st.count + sh.extra) }),
    s.present({ shown: { extra: 2 } }), later,
  ]));
  assert.equal(old.current.width(), 1);
  assert.deepEqual(widths(scene), [5]);
  assert.deepEqual(scene.state, { count: 3 });
});

test('inferred machines use their own attached drawings, explicit selections still work', async () => {
  const scene = room(), s = stage(scene);
  const foreign = await stage(room()).present({ add: st => bar(st.count) });
  assert.throws(() => new Machine(scene, rules), /enter.*pictures/);
  assert.deepEqual(new Machine(scene, { ...rules, views: [] }).spec.views, []);
  const [a, b] = await s.present({ add: [(st: Room["state"]) => bar(st.count), (st: Room["state"]) => bar(2 * st.count), foreign] });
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
  await assert.rejects(async () => { await s.present({ state: { count: 2 } }); }, /enter a model picture/);
  assert.equal(scene.state.count, 1);
});

test('invalid inputs and competing writers fail before changing the model', async () => {
  const scene = room(), s = stage(scene);
  await s.present({ add: st => bar(st.count) });
  assert.throws(() => s.present({} as never), /state or shown/);
  assert.throws(() => s.present({ state: { count: NaN } }), /finite/);
  await assert.rejects(scene.play(s.present({ state: { count: 2 } }), s.present({ state: { count: 3 } })), /Scene.state/);
  assert.equal(scene.state.count, 1);
  assert.deepEqual(widths(scene), [1]);
});

test('continuous changes sample the same state for drawings that enter before playback', async () => {
  const scene = room(), s = stage(scene);
  const seen: number[] = [];
  const sweep = tweenState(scene, t => ({ count: 1 + t }));
  await s.present({ add: [st => bar(st.count), st => { seen.push(st.count); return bar(2 * st.count); }] });
  await sweep;
  assert.ok(seen.some(n => n > 1 && n < 2));
  assert.deepEqual(widths(scene), [2, 4]);
});

test('a drawing added within a step follows prior moves and survives selection by identity', async () => {
  const scene = room(), s = stage(scene);
  const first = (st: Room['state']) => bar(st.count);
  const second = (st: Room['state']) => bar(2 * st.count);
  const original = await s.present({ id: 'one', title: 'One', caption: 'A single bar.', draw: first });
  const more = s.present({ add: second });
  assert.throws(() => more.value, /once the play|await/);
  await scene.play(new Succession([s.present({ change: { count: 3 } }), more]));
  const other = more.value;
  assert.equal(other.current.width(), 6);
  assert.deepEqual(widths(scene), [3, 6]);
  const still = other.current;
  await s.present({ id: 'both', title: 'Both', caption: 'Keep the pair.', draw: [first, second] });
  assert.equal(modelViews(scene)[0], original);
  assert.equal(modelViews(scene)[1], other);
  assert.equal(other.current, still);
  const shown = scene.shown;
  const retained = await s.present({ id: 'twice', title: 'Twice', caption: 'Only the double.', draw: second, state: { count: 4 } });
  assert.equal(retained, other);
  assert.equal(scene.shown, shown);
  assert.deepEqual(widths(scene), [8]);
  await s.clear();
  const fresh = await s.present({ add: second });
  assert.notEqual(fresh, other);
  assert.deepEqual(widths(scene), [8]);
});

test('ambiguous picture instructions and impossible changes cannot silently lose a drawing or a caption', async () => {
  const scene = room(), s = stage(scene);
  const draw = (st: Room['state']) => bar(st.count);
  await s.present({ add: draw });
  assert.throws(() => s.present({ add: draw, state: { count: 2 } } as never), /own moment/);
  assert.throws(() => s.present({ add: draw, caption: 'Lost' } as never), /id/);
  await assert.rejects(async () => { await s.present({ id: 'bad', title: 'Bad', caption: 'Conflict', draw, add: draw } as never); }, /one drawing/);
  await assert.rejects(async () => { await s.present({ add: draw }); }, /already shown/);
  await assert.rejects(async () => { await s.present({ change: { typo: 9 } } as never); }, /absent field/);
  assert.deepEqual(scene.state, { count: 1 });
  assert.deepEqual(widths(scene), [1]);
});
