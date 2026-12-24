import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { skipOracle } from '../lib/oracle.ts';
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

// A reservoir sampler in daily use. Reading a pipe, `shuf -n 1` cannot know how many lines are
// coming, so it keeps one line and lets each later line replace it: coreutils' shuf.c takes its
// reservoir path whenever the input's size is unknown. Fixed random bytes make each run repeatable.
const shuf = spawnSync('shuf', ['--version'], { encoding: 'utf8' });
const shufMissing = shuf.status !== 0 || !/GNU coreutils/.test(shuf.stdout) ? 'GNU shuf (coreutils) is not on this machine' : false;
const RUNS = 600;
/** How often `shuf -n 1` kept each of `lines` lines over RUNS runs, each from its own fixed random bytes. */
function keptByShuf(lines: number): number[] {
  const dir = mkdtempSync(join(tmpdir(), 'rayner-shuf-'));
  try {
    // mulberry32: a small seeded generator, so every machine feeds shuf the same bytes.
    let seed = 0x9e3779b9 ^ lines;
    const byte = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) & 0xff;
    };
    writeFileSync(join(dir, 'lines'), Array.from({ length: lines }, (_, i) => `${i + 1}\n`).join(''));
    for (let run = 0; run < RUNS; run++) writeFileSync(join(dir, `r${run}`), Uint8Array.from({ length: 64 }, byte));
    const out = spawnSync('sh', ['-c', `i=0; while [ $i -lt ${RUNS} ]; do cat lines | shuf -n 1 --random-source=r$i || exit 1; i=$((i+1)); done`], { cwd: dir, encoding: 'utf8' });
    assert.equal(out.status, 0, out.stderr);
    const kept = Array<number>(lines).fill(0);
    for (const line of out.stdout.trim().split('\n')) kept[Number(line) - 1]!++;
    return kept;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('GNU shuf keeps each of N piped lines as often as the model says, 1 in N, and not as a coin toss per line would', (t) => {
  if (skipOracle(t, shufMissing)) return;
  // With a pipe shuf draws once for every line after the first, as a reservoir must: eight random
  // bytes serve a file of 200 lines, whose length it knows, and run out on the same lines piped.
  const dir = mkdtempSync(join(tmpdir(), 'rayner-shuf-'));
  try {
    writeFileSync(join(dir, 'lines'), Array.from({ length: 200 }, (_, i) => `${i + 1}\n`).join(''));
    writeFileSync(join(dir, 'r'), new Uint8Array(8).fill(0x5a));
    assert.equal(spawnSync('shuf', ['-n', '1', '--random-source=r', 'lines'], { cwd: dir }).status, 0);
    const piped = spawnSync('sh', ['-c', 'cat lines | shuf -n 1 --random-source=r'], { cwd: dir, encoding: 'utf8' });
    assert.equal(piped.status, 1);
    assert.match(piped.stderr, /end of file/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  for (const lines of [3, 5]) {
    // The model's share for each caller after `lines` calls, by counting every ticket history.
    let histories: Sample<number>[] = [{ seen: 0, slots: [] }];
    for (let n = 1; n <= lines; n++) histories = histories.flatMap((before) => Array.from({ length: n }, (_, ticket) => offer(before, 1, n, ticket + 1)));
    const share = Array.from({ length: lines }, (_, i) => histories.filter((h) => h.slots[0] === i + 1).length / histories.length);
    assert.deepEqual(share, Array<number>(lines).fill(1 / lines));
    const kept = keptByShuf(lines);
    assert.equal(kept.reduce((a, b) => a + b, 0), RUNS);
    // Four standard deviations of a fair 1-in-N draw over 600 runs is about 0.08 at N = 3.
    kept.forEach((count, i) => assert.ok(Math.abs(count / RUNS - share[i]!) < 0.08, `line ${i + 1} of ${lines}: kept ${count} of ${RUNS}`));
    // A coin toss per new line would keep the last line half the time.
    assert.ok(Math.abs(kept.at(-1)! / RUNS - 0.5) > 0.15, `the last of ${lines} lines was kept ${kept.at(-1)} of ${RUNS} times`);
  }
});
