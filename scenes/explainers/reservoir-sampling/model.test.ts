import test from 'node:test';
import assert from 'node:assert/strict';
import { offer, rounds, tossInstead, sameRoll, type Sample } from './model.ts';

test('every subset has the same number of ticket histories at every prefix through seven records', () => {
  const factorial = (n: number): number => n < 2 ? 1 : n * factorial(n - 1);
  for (let k = 1; k <= 7; k++) {
    let histories: Sample<number>[] = [{ seen: 0, slots: [] }];
    for (let n = 1; n <= 7; n++) {
      histories = histories.flatMap(before =>
        Array.from({ length: n <= k ? 1 : n }, (_, t) => offer(before, k, n, t + 1)));
      const counts = new Map<string, number>();
      const size = Math.min(n, k);
      for (const { seen, slots } of histories) {
        assert.equal(seen, n);
        assert.equal(slots.length, size);
        assert.equal(new Set(slots).size, size);
        assert.ok(slots.every(x => x > 0 && x <= n));
        const key = [...slots].sort().join();
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      assert.equal(counts.size, factorial(n) / factorial(size) / factorial(n - size));
      for (const count of counts.values()) assert.equal(count, factorial(n - size));
    }
  }
});

test('slot identity survives equal values, and invalid tickets and counts fail', () => {
  const sample = { seen: 2, slots: Object.freeze(['X','X']) };
  assert.deepEqual(offer(sample, 2, 'Y', 2).slots, ['X','Y']);
  for (const t of [0, -1, 2.2, 4, NaN]) assert.throws(() => offer(sample, 2, 'Y', t), RangeError);
  assert.throws(() => offer(sample, 3.1, 'Y', 1), RangeError);
  assert.throws(() => offer({ seen: -1, slots: [] }, 1, 'Y', 1), RangeError);
  assert.throws(() => rounds(1, [0, 1, 0], 3), RangeError);
});

test('the coin fails the very same frequency check even if the winner happens to agree', () => {
  const draws = [0, 0.1, 0.16];
  const frequencies = (coin: boolean) => {
    const third = rounds(1, draws, 3)[2]!;
    const { outcomes } = coin ? tossInstead(third, draws[2]!) : third;
    return [...'ABC'].map(id => outcomes.flat().filter(x => x === id).length);
  };
  assert.deepEqual(frequencies(true), [1, 1, 2]);
  assert.deepEqual(frequencies(false), [2, 2, 2]);
});

test('only roll three transfers a win from Carol to the first winner on either toss', () => {
  const tickets = rounds(1, [0, 0.1, 0.16], 3)[2]!;
  const coin = tossInstead(tickets, 0.16);
  const replay = sameRoll(coin, tickets);
  assert.deepEqual(replay.prior, ['B', 'A']);
  for (const [r, first] of replay.prior.entries()) {
    assert.deepEqual(replay.coin[r], ['C', 'C', 'C', first, first, first]);
    assert.deepEqual(replay.tickets[r], ['C', 'C', first, first, first, first]);
  }
  assert.throws(() => sameRoll(tickets, coin), RangeError);
  assert.throws(() => sameRoll(coin, { ...tickets, prior: ['A', 'B'] }), RangeError);
});
