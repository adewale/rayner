import assert from 'node:assert/strict';
import test from 'node:test';
import { loadProject } from '../../../explain/testing.ts';
import Poppy from './scene.ts';

test('the saved errand keeps both lanes together and compares the same exchange before and after approval', async () => {
  const { scenarios } = await loadProject(Poppy, import.meta.dirname, { atRest(scene, step, values) {
    if (step.name !== 'sign-out') return;
    const rows = [0, 1, 2, 3].map(i => scene.find(`answer:sign-out:${i}`));
    assert.deepEqual(rows.map(row => row && 'text' in row && row.text), [
      'Sign-out succeeded · 200', 'Shop predictions', 'Read  200 → 401',
      values.approve === 'read-only' ? 'Exchange  403 → 401' : 'Exchange  200 → 401',
    ]);
    for (const row of rows) assert.ok(row!.box()![2] < 7.9);
  } });
  assert.equal(scenarios.length, 2);
  for (const { trace, values } of scenarios) {
    const at = (id: string) => trace.steps.find(s => s.step === id)!;
    assert.deepEqual(trace.steps.map(s => s.step), [
      'errand', 'discover', 'seal', 'lanes', 'challenge', 'approve', 'both', 'thief', 'sign-out',
    ]);
    const write = values.approve === 'read-write';
    assert.deepEqual(at('lanes').evidence!.filter(e => e.kind === 'event').map(e => e.event), ['browse', 'chat']);
    assert.equal(at('approve').meta.predict?.answer, write ? 'Accept' : 'Refuse');
    for (const [id, token, status] of [['challenge', false, 401], ['both', true, write ? 200 : 403]] as const) {
      const { last } = at(id).after;
      assert.ok(last?.kind === 'request');
      assert.deepEqual([last.op, last.token, last.answer.status], ['exchange', token, status]);
    }
    const links = ['challenge', 'approve', 'both'].map(id => {
      const { cart, grant, linked } = at(id).after;
      return [cart, grant, linked];
    });
    assert.deepEqual(links, [[true, false, 'no'], [true, true, 'no'], [true, true, 'yes']]);
    const { cart, grant, linked } = at('sign-out').after;
    assert.deepEqual([cart, grant, linked], [true, false, 'signed out']);
  }
});

test('sign-out preserves the cart and removes order access under either approval', async () => {
  const { scenarios } = await loadProject(Poppy, import.meta.dirname);
  assert.equal(scenarios.length, 2);
  for (const { trace, values } of scenarios) {
    const core = trace.steps.filter(s => s.meta.kind !== 'detail');
    assert.deepEqual(core.map(s => s.step), ['errand', 'seal', 'challenge', 'approve', 'both', 'sign-out']);
    const before = core.at(-2)!, after = core.at(-1)!;
    assert.equal(before.meta.predict?.answer, 'Cart');
    assert.deepEqual([before.after.cart, after.after.cart], [true, true]);
    assert.match(after.meta.line!, /Read 200 → 401/);
    assert.match(after.meta.line!, values.approve === 'read-write' ? /Exchange 200 → 401/ : /Exchange 403 → 401/);
  }
});
