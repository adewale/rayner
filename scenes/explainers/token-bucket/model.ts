// The token-bucket explainer's model: a token bucket: tokens refilled at a rate up to a capacity, and which requests it accepts or refuses.
// Its limits: one client's bucket, initially full; every request costs one token; times are supplied
// and never run backwards; a request is accepted or refused at once, with no queue, no reservation of
// future tokens and no server work. The balance is brought up to date lazily, when a request arrives.
// Compared with golang.org/x/time/rate v0.15.0 on the recorded five-second schedule (oracle/,
// model.test.ts), not with every feature of that package.
export const CAPACITY = 5;
export class TokenBucket {
  tokens: number;
  lastRefill: number;
  readonly rate: number;
  readonly capacity: number;
  // A refusal observes the refill but spends nothing. Recomputing from the last
  // spend keeps refused probes from nudging an exact threshold below one token.
  #spent: { at: number; after: number };
  constructor(rate: number, capacity = CAPACITY, spent = { at: 0, after: capacity }) {
    this.#spent = spent;
    this.rate = rate;
    this.capacity = capacity;
    this.tokens = spent.after;
    this.lastRefill = spent.at;
  }
  allow(now: number): boolean {
    this.tokens = Math.min(this.capacity, this.#spent.after + (now - this.#spent.at) * this.rate);
    this.lastRefill = now;
    if (this.tokens < 1) return false;
    this.tokens--;
    this.#spent = { at: now, after: this.tokens };
    return true;
  }
}
/** One call of allow(): when it came, whether it got 200, the balance it found after refill and what it left. */
export interface BucketCall { at: number; ok: boolean; found: number; after: number }
/**
 * A client's requests through one TokenBucket, a call at a time: the bucket's fields, every call
 * so far, and what the readout reports of them (each response, the balance each left, how many
 * were accepted and which were refused, by name). The balance never leaves 0 to capacity:
 * allow() caps refill with min(capacity, …) and spends only a whole token.
 */
export interface BucketState {
  rate: number; capacity: number;
  tokens: number; lastRefill: number;
  calls: BucketCall[];
  responses: (200 | 429)[]; balances: number[]; allowed: number; rejected: string[];
}
export const bucketStart = (rate: number, capacity = CAPACITY): BucketState =>
  ({ rate, capacity, tokens: capacity, lastRefill: 0, calls: [], responses: [], balances: [], allowed: 0, rejected: [] });
/** The next request, arriving at `at`: allow(at) on the bucket the state describes. */
export function bucketRequest(st: BucketState, at: number): BucketState {
  const bucket = new TokenBucket(st.rate, st.capacity, st.calls.findLast(c => c.ok));
  const ok = bucket.allow(at),
    call: BucketCall = { at, ok, found: bucket.tokens + (ok ? 1 : 0), after: bucket.tokens };
  // Keep the trace fields for inspection. All four readouts describe the same calls.
  const calls = [...st.calls, call];
  const rejected = calls.flatMap((c, i) => c.ok ? [] : [`R${i + 1}`]);
  return {
    ...st, tokens: bucket.tokens, lastRefill: bucket.lastRefill, calls,
    responses: calls.map(c => c.ok ? 200 : 429),
    balances: calls.map(c => c.after),
    allowed: calls.length - rejected.length, rejected,
  };
}
