import assert from 'node:assert/strict';
import test from 'node:test';
import { loadProject } from '../../../explain/testing.ts';
import Poppy from './scene.ts';

test('the saved errand keeps both lanes together and compares the same exchange before and after approval', async () => {
  const { scenarios } = await loadProject(Poppy, import.meta.dirname);
  assert.equal(scenarios.length, 2);
  for (const { trace, values } of scenarios) {
    const at = (id: string) => trace.steps.find(s => s.step === id)!;
    const write = values.approve === 'read-write';
    assert.deepEqual(at('lanes').evidence!.filter(e => e.kind === 'event').map(e => e.event), ['browse', 'chat']);
    assert.equal(at('approve').meta.predict?.answer, write ? 'Accept' : 'Refuse');
    for (const [id, token, status] of [['challenge', false, 401], ['both', true, write ? 200 : 403]] as const) {
      const { last } = at(id).after;
      assert.ok(last?.kind === 'request');
      assert.deepEqual([last.op, last.token, last.answer.status], ['exchange', token, status]);
    }
    const { cart, grant, linked } = at('sign-out').after;
    assert.deepEqual([cart, grant, linked], [true, false, 'signed out']);
  }
});
