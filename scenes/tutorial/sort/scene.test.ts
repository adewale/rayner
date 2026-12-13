import test from 'node:test';
import assert from 'node:assert/strict';
import { traceScene, withSettings } from '../../../explain/testing.ts';
import { input } from './model.ts';
import Sort from './scene.ts';

test('the starter runs directly with either comparator before a script loader supplies metadata', async () => {
  for (const order of ['default', 'numeric']) {
    const Scene = withSettings(Sort, { order });
    const trace = await traceScene(Scene);
    assert.deepEqual(trace.steps.map(s => s.step), ['predict', 'result']);
    const sorted = order === 'numeric' ? input.toSorted((a, b) => a - b) : input.toSorted();
    const prediction = trace.steps[0]!.meta.predict!;
    assert.equal(prediction.answer, prediction.options[sorted.indexOf(Math.max(...input))]);
  }
});
