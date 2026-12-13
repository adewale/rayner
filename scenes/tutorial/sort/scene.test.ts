import test from 'node:test';
import assert from 'node:assert/strict';
import { traceScene, withSettings } from '../../../explain/testing.ts';
import Sort from './scene.ts';

test('the starter runs directly with either comparator before a script loader supplies metadata', async () => {
  for (const order of ['default', 'numeric']) {
    const Scene = withSettings(Sort, { order });
    const trace = await traceScene(Scene);
    assert.deepEqual(trace.steps.map(s => s.step), ['predict', 'result']);
    assert.equal(trace.steps[0]?.meta.predict?.answer, order === 'numeric' ? 'Last' : 'Middle');
  }
});
