import assert from 'node:assert/strict';
import { assertSteps, assertStepState, type Trace } from '../../../explain/testing.ts';
import { route } from './model.ts';

export function check(trace: Trace, values: Record<string, string>) {
  const stops = route(Number(values.seconds));
  assertSteps(trace, ['wait', 'delay', 'queues', 'boarding', 'repeat', 'return']);
  for (const [index, step] of trace.steps.entries())
    assertStepState(trace, step.step, stops[[5, 0, 0, 0, 1, 5][index]!]!);
  assertStepState(trace, 'return', { gaps: stops.map(s => s.behind) });
  assert.equal(trace.steps[1]!.meta.predict?.answer, 'Shrink it');
  assert.ok(String(trace.steps[3]!.meta.title).includes((240 - stops[1]!.behind) + ' seconds'));
}
