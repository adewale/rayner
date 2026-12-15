import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Text } from '../src/index.ts';
import { stage } from '../explain/index.ts';
import { ViewSink } from '../tools/lib/explain-check.ts';
import { loadFonts } from '../explain/testing.ts';

await loadFonts();

const make = () => stage(new Scene({ async frame() {} }));

test('pictures share one instant per scene, including every varying input', () => {
  let calls = 0;
  const position = ({ t, place }: { t: number; place: string }) => ({ t, place, call: ++calls });
  const read = make().observe(position);
  const first = read({ t: 0.5, place: 'A' });
  assert.equal(read({ t: 0.5, place: 'A' }), first);
  assert.equal(read({ t: 0.5, place: 'B' }).call, 2);
  assert.equal(read({ t: 0.6, place: 'B' }).call, 3);
  assert.equal(read({ t: 0.5, place: 'A' }).call, 4);
  assert.equal(make().observe(position)({ t: 0.5, place: 'A' }).call, 5);
});

test('a failed measurement never supplies the value for another instant', () => {
  const read = make().observe((t: number) => {
    if (t < 0) throw new RangeError();
    return { t };
  });
  const first = read(0);
  assert.throws(() => read(-1), RangeError);
  assert.throws(() => read(-1), RangeError);
  assert.equal(read(0), first);
});

test('a completed history survives cursor moves, including nested inputs and changes of dependency', () => {
  const s = make();
  let calls = 0;
  const read = s.observe((st: { day: number; end: number; pinned?: boolean; orbit: { tilt: number } }) => {
    calls++;
    return [st.pinned ? st.end : st.day, st.orbit.tilt];
  });
  const st = { day: 8, end: 365, pinned: true, orbit: { tilt: 23 } };
  const first = read(st);
  assert.deepEqual(first, [365, 23]);
  st.day = 7;
  assert.equal(read(st), first);
  assert.throws(() => first.push(42), TypeError);
  st.orbit.tilt = 0;
  assert.deepEqual(read(st), [365, 0]);
  st.pinned = false;
  assert.deepEqual(read(st), [7, 0]);
  st.end = 360;
  assert.deepEqual(read(st), [7, 0]);
  st.day = 3;
  assert.deepEqual(read(st), [3, 0]);
  assert.equal(calls, 4);
  const present = s.observe((input: object) => Object.hasOwn(input, 'value'));
  assert.equal(present({}), false);
  assert.equal(present({ value: 0 }), true);
  const names = s.observe((input: object) => Object.keys(input));
  assert.deepEqual(names({ a: 1, b: 2 }), ['a', 'b']);
  assert.deepEqual(names({ b: 2, a: 1 }), ['b', 'a']);
  assert.throws(() => s.observe((v: number) => v / 0)(1), /finite/);
  assert.throws(() => s.observe(() => undefined)({}), /JSON/);
  assert.throws(() => s.observe((x: { t: number }) => ++x.t)({ t: 3 }), TypeError);
});

test('a cached impure calculation cannot make its own stale picture pass the independent redraw', async () => {
  class Wrong extends Scene {
    override state = { count: 1 };
    override async construct() {
      const s = stage(this);
      let extra = 0;
      const read = s.observe(st => st.count + extra);
      await s.present([{ id: 'one', title: 'One', caption: 'Count.' }], { draw: st => new Text(String(read(st))) });
      extra = 10;
    }
  }
  const sink = new ViewSink();
  await new Wrong(sink).run();
  assert.equal(sink.checked, 1);
  assert.match(sink.problems.join(' '), /view shows.*1.*draws.*11/);
});
