import assert from 'node:assert/strict';
import { assertSteps, assertStepState, type Trace } from '../../../explain/testing.ts';
import { shots } from './model.ts';

export function check(trace: Trace, values: Record<string, string>) {
  const a = Number(values.mix), scores = shots(a, 10 - a);
  assertSteps(trace, ['short', 'long', 'pooled', 'weights', 'equal', 'compare']);
  for (const { step } of trace.steps) assertStepState(trace, step, step === 'equal' ? shots(5, 5) : scores);
  assert.equal(trace.steps[1]!.meta.predict?.answer, 'B');
  assert.ok(String(trace.steps[2]!.meta.title).includes(scores.B.made + ' to ' + scores.A.made));
}
