import { exploreModel } from '../../../explain/testing.ts';
import test from 'node:test';
import { isRefusal } from '../../../explain/model.ts';
import assert from 'node:assert/strict';
import { BREAKER_EVENTS, breakerBound, breakerNext, breakerStart, type Breaker, type BreakerEvent } from './model.ts';

/** The breaker after these events, each of which the model must accept. */
const after = (threshold: number, ...events: BreakerEvent[]): Breaker =>
  events.reduce((b, event) => {
    const next = breakerNext(b, event);
    assert.ok(!isRefusal(next), `${event} is refused: ${isRefusal(next) ? next.reason : ''}`);
    return next;
  }, breakerStart(threshold));

// Each test holds one sentence of https://martinfowler.com/bliki/CircuitBreaker.html.
test('closed, calls reach the service, and the breaker trips once failures reach the threshold', () => {
  assert.deepEqual(after(3, 'failure', 'failure'), { phase: 'closed', threshold: 3, failures: 2, reached: 2, refused: 0 });
  assert.deepEqual(after(3, 'failure', 'failure', 'failure'), { phase: 'open', threshold: 3, failures: 3, reached: 3, refused: 0 });
  // A rule that opened one failure late would leave this one closed.
  assert.equal(after(2, 'failure', 'failure').phase, 'open');
});

test('a successful call resets the count to zero, so only failures in a row open the breaker', () => {
  assert.deepEqual(after(3, 'failure', 'failure', 'success', 'failure', 'failure'), { phase: 'closed', threshold: 3, failures: 2, reached: 5, refused: 0 });
});

test('open, every call returns an error without the service being called', () => {
  const open = after(2, 'failure', 'failure');
  assert.deepEqual(after(2, 'failure', 'failure', 'success', 'failure'), { ...open, refused: 2 });
});

test('after the timeout a trial call is made: success resets the breaker, failure restarts the timeout', () => {
  assert.equal(after(2, 'failure', 'failure', 'timeout').phase, 'half-open');
  assert.deepEqual(after(2, 'failure', 'failure', 'timeout', 'success'), { phase: 'closed', threshold: 2, failures: 0, reached: 3, refused: 0 });
  assert.deepEqual(after(2, 'failure', 'failure', 'timeout', 'failure'), { phase: 'open', threshold: 2, failures: 2, reached: 3, refused: 0 });
  // Only an open breaker is timing out.
  for (const b of [breakerStart(2), after(2, 'failure', 'failure', 'timeout')]) assert.ok(isRefusal(breakerNext(b, 'timeout')));
});

test('every phase is reached, and the service is never called while the breaker is open', () => {
  const reached = exploreModel({ start: breakerStart(2), events: BREAKER_EVENTS, next: breakerNext, bound: breakerBound });
  assert.deepEqual([...new Set(reached.map((r) => r.state.phase))].sort(), ['closed', 'half-open', 'open']);
  for (const { state } of reached)
    if (state.phase === 'open') for (const event of ['success', 'failure'] as const) {
      const next = breakerNext(state, event);
      assert.ok(!isRefusal(next) && next.reached === state.reached && next.refused === state.refused + 1);
    }
});
