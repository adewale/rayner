import { refuse } from '../../../explain/model.ts';
import type { Refusal } from '../../../explain/model.ts';

// A circuit breaker in front of a service, as Martin Fowler describes the pattern. It is pure and
// draws nothing, so its test can hold every transition to the description.

export type Phase = 'closed' | 'open' | 'half-open';
/** A request and what the service would do with it, or the open breaker's timeout running out. */
export const BREAKER_EVENTS = ['success', 'failure', 'timeout'] as const;
export type BreakerEvent = typeof BREAKER_EVENTS[number];
export type Breaker = {
  phase: Phase;
  /** Failures in a row that open the breaker. */
  threshold: number;
  /** Failures in a row so far. A success resets it. */
  failures: number;
  /** Requests the breaker passed to the service. */
  reached: number;
  /** Requests the breaker turned away without calling the service. */
  refused: number;
};

/** Where a test that explores the model stops following requests: the counts would otherwise grow without end. */
export const breakerBound = (b: Breaker, event: BreakerEvent) =>
  event !== 'timeout' && b.reached + b.refused >= 8 ? 'this story follows eight requests' : undefined;

export const breakerStart = (threshold: number): Breaker => ({ phase: 'closed', threshold, failures: 0, reached: 0, refused: 0 });

/** The breaker after `event`, or the model's refusal with its reason. */
export function breakerNext(b: Breaker, event: BreakerEvent): Breaker | Refusal {
  if (event === 'timeout')
    return b.phase === 'open' ? { ...b, phase: 'half-open' } : refuse(`the breaker is ${b.phase}, and only an open breaker is timing out`);
  // A request arrives. An open breaker answers it without calling the service.
  if (b.phase === 'open') return { ...b, refused: b.refused + 1 };
  const reached = b.reached + 1;
  if (event === 'success') return { ...b, phase: 'closed', failures: 0, reached };
  // A failed trial restarts the timeout: the breaker is open again, whatever the count.
  if (b.phase === 'half-open') return { ...b, phase: 'open', reached };
  const failures = b.failures + 1;
  return { ...b, phase: failures >= b.threshold ? 'open' : 'closed', failures, reached };
}
