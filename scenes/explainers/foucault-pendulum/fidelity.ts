import assert from 'node:assert/strict';
import { assertStepState, assertSteps, type Trace } from '../../../explain/testing.ts';
import { reading } from './model.ts';

export function check(trace: Trace, values: Record<string, string>) {
  assertSteps(trace, ['chalk', 'swing', 'drift', 'pole', 'latitude', 'return']);
  const lat = Number(values.latitude);
  for (const { step } of trace.steps)
    assertStepState(trace, step, reading(step === 'pole' ? 90 : lat, step === 'chalk' ? 0 : step === 'swing' ? 10 : 21541));
  assert.ok(String(trace.steps[2]!.meta.caption).includes(lat ? '45°' : 'still runs along'));
}
