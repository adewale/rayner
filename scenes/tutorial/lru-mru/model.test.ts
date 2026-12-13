import test from 'node:test';
import assert from 'node:assert/strict';
import { run, type Policy } from './model.ts';

const evictions = (policy: Policy, requests: string) =>
  run(policy, 4, [...requests]).map((r) => r.evicted ?? '-').join(' ');

test("LRU matches Wikipedia's example: E replaces A, then F replaces B", () => {
  assert.equal(evictions('lru', 'ABCDEDF'), '- - - - A - B');
});

test("MRU matches Wikipedia's example: E replaces D, then D replaces C", () => {
  assert.equal(evictions('mru', 'ABCDECDB'), '- - - - D - C -');
});

test('a hit on B before D changes the MRU victim from C to B', () => {
  const replay = run('mru', 3, [...'ABCBD']);
  assert.equal(run('mru', 3, [...'ABCD'])[3]!.evicted, 'C');
  assert.equal(replay[3]!.hit, true);
  assert.deepEqual(replay[3]!.cache, ['B', 'C', 'A']);
  assert.equal(replay[4]!.evicted, 'B');
});
