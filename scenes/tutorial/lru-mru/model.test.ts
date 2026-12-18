import test from 'node:test';
import assert from 'node:assert/strict';
import { run, type Policy } from './model.ts';

const evictions = (policy: Policy, requests: string) =>
  run(policy, 4, [...requests]).map((r) => r.evicted ?? '-').join(' ');

test("LRU matches Wikipedia's example: E replaces A, then F replaces B", () => {
  assert.equal(evictions('lru', 'ABCDEDF'), '- - - - A - B');
});

test("MRU matches Wikipedia's diagram: E replaces D, then D replaces C", () => {
  assert.equal(evictions('mru', 'ABCDECDB'), '- - - - D - C -');
});

test('a hit on B before D changes the MRU victim from C to B', () => {
  const replay = run('mru', 3, [...'ABCBD']);
  assert.equal(run('mru', 3, [...'ABCD'])[3]!.evicted, 'C');
  assert.equal(replay[3]!.hit, true);
  assert.deepEqual(replay[3]!.cache, ['B', 'C', 'A']);
  assert.equal(replay[4]!.evicted, 'B');
});

test('comparing two continuations does not change the shared prefix or repeat its requests', () => {
  const prefix = run('mru', 3, [...'ABC']);
  const direct = run('mru', 3, ['D'], prefix);
  const hit = run('mru', 3, ['B', 'D'], prefix);
  assert.equal(direct.at(-1)!.evicted, 'C');
  assert.equal(hit.at(-1)!.evicted, 'B');
  assert.deepEqual(prefix.at(-1)!.cache, ['C', 'B', 'A']);
  assert.equal(direct[2], prefix[2]);
  assert.equal(hit[2], prefix[2]);
  assert.deepEqual(hit, run('mru', 3, [...'ABCBD']));
});

test('only a hit on C between E and D yields the diagram’s second eviction', () => {
  assert.equal(evictions('mru', 'ABCDED'), '- - - - D E');
  const hits = [...'ABCE'].filter(key => evictions('mru', 'ABCDE' + key + 'D') === '- - - - D - C');
  assert.deepEqual(hits, ['C']);
});
