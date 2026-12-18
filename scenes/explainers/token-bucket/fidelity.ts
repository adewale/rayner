import assert from 'node:assert/strict';
import type { Trace } from '../../../explain/testing.ts';
import { assertStepState } from '../../../explain/testing.ts';
import { TIMES } from './example.ts';
import { TokenBucket } from './model.ts';

/** Each authored scenario's steps against the program the explainer explains. */
export async function check(trace: Trace, values: Record<string, string>): Promise<void> {
  const bucket = new TokenBucket(Number(values.rate)),
    balances: number[] = [];
  const responses = TIMES.map((at) => {
    const ok = bucket.allow(at);
    balances.push(bucket.tokens);
    return ok ? 200 : 429;
  });
  // At each pause the gauge shows the last balance after spending, while the dots show arrivals.
  for (const [step, n] of [['burst', 6], ['refill', 9], ['later', 10]] as const) {
    assertStepState(trace, step, {
      tokens: balances[n - 1], balances: balances.slice(0, n), responses: responses.slice(0, n),
      lastRefill: TIMES[n - 1],
    });
  }
  assertStepState(trace, 'trace', { tokens: bucket.tokens, lastRefill: TIMES.at(-1)!, responses });
  // Once empty, six simultaneous calls can spend only the capped refill during the wait.
  const admitted = (wait: number) => Math.min(5, Number(values.rate) * wait);
  const later = String(trace.steps.find(s => s.step === 'later')!.meta.caption);
  assert.ok(later.includes(`${admitted(1)} of six after 1 s and ${admitted(4)} of six after 4 s`), later);
  // The gauge followed elapsed time: one Follow per request, from the previous arrival to this
  // one, always writing the gauge, and the climbing line too when time passed. Recorded as each
  // began, so the intervals are the ones the frames sampled.
  const follows = trace.steps.flatMap((s) => (s.evidence ?? []).filter((e) => e.kind === 'follow'));
  assert.deepEqual(follows.map((e) => [e.from, e.to]), TIMES.map((at, i) => [i ? TIMES[i - 1] : 0, at]));
  for (const [i, e] of follows.entries()) {
    const passed = i > 0 && TIMES[i]! > TIMES[i - 1]!;
    assert.deepEqual(e.targets, passed ? ['bucket:level', `balance:refill:R${i + 1}`] : ['bucket:level']);
  }
  // The chart and the gauge draw these balances; the trace carries them.
  assertStepState(trace, 'trace', {
    balances,
    allowed: responses.filter((r) => r === 200).length,
    rejected: responses.flatMap((r, i) => (r === 429 ? ['R' + (i + 1)] : [])),
  });
}
