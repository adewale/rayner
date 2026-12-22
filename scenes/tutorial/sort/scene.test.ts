import test from 'node:test';
import assert from 'node:assert/strict';
import { traceScene, withSettings } from '../../../explain/testing.ts';
import { input } from './model.ts';
import Sort from './scene.ts';

test('the starter runs directly with either comparator before a script loader supplies metadata', async () => {
  for (const order of ['default', 'numeric']) {
    const Scene = withSettings(Sort, { order });
    const trace = await traceScene(Scene);
    assert.deepEqual(trace.steps.map(s => s.step), ['sample', 'predict', 'result']);
    const sorted = order === 'numeric' ? input.toSorted((a, b) => a - b) : input.toSorted();
    const pair = order === 'numeric' ? '31 before 302' : '"302" before "31"';
    assert.equal(trace.steps[2]!.state!['Another pair'], pair);
    const sample = trace.steps[0]!;
    assert.deepEqual(sample.state, { Input: '4, 7, 9', Text: '4, 7, 9', Numbers: '4, 7, 9' });
    assert.deepEqual(sample.meta.predict!.options, ['8', '10']);
    assert.deepEqual(sample.meta.predict!.options.filter(n => {
      const values = [4, 7, 9, Number(n)];
      return String(values.toSorted()) !== String(values.toSorted((a, b) => a - b));
    }), [sample.meta.predict!.answer]);
    const prediction = trace.steps[1]!.meta.predict!;
    assert.equal(prediction.answer, prediction.options[sorted.indexOf(Math.max(...input))]);
  }
});
