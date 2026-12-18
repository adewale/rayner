import { exploreModel } from '../../../explain/testing.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ADDS, EVENTS, bound, next, sorted, start, type Compare } from './model.ts';

// The oracle: Node's own Array.prototype.sort, run live each time this test runs.
const real = (values: readonly number[], compare: Compare) => (compare === 'none' ? [...values].sort() : [...values].sort((a, b) => a - b));

test('the model sorts as Node sorts, with no compare function and with (a, b) => a - b', () => {
  for (const values of [[10, 9, 1], [2, 10, 1], [100, 25, 3, 1000], [-1, -2, 0], [5, 50, 0.5, 5], [1e21, 2, 30]])
    for (const compare of ['none', 'numbers'] as const) assert.deepEqual(sorted(values, compare), real(values, compare), `[${values}] with ${compare}`);
});

test('every array the live step reaches sorts as Node sorts it', () => {
  const seen = exploreModel({ start: start('none'), events: EVENTS, next, bound }).map(r => r.state);
  assert.equal(seen.length, 1 + 3 + 6 + 6, 'each order of adding 2, 25 and 100, or some of them');
  for (const { values } of seen) for (const compare of ['none', 'numbers'] as const) assert.deepEqual(sorted(values, compare), real(values, compare));
});

test('the live step adds each number once, at the end of the array', () => {
  const first = start('none');
  const second = next(first, 'add 100');
  const third = next(second, 'add 2');
  assert.deepEqual(first.values, [10, 9, 1]);
  assert.deepEqual(second.values, [10, 9, 1, 100]);
  assert.deepEqual(third.values, [10, 9, 1, 100, 2]);
  assert.deepEqual(sorted(third.values, 'none'), [1, 10, 100, 2, 9]);
  assert.equal(bound(next(start('none'), 'add 2'), 'add 2'), 'the array holds 2 already, and this picture shows each number once');
  assert.deepEqual(ADDS.map((n) => bound(start('none'), `add ${n}`)), [undefined, undefined, undefined]);
});

test('only the snapshot keeps the old order after the native call', () => {
  const a = [31, 4, 3], saved = [...a], b = a.sort();
  assert.equal(a, b);
  assert.deepEqual(saved, [31, 4, 3]);
  assert.notEqual(saved, b);
  assert.deepEqual(b, [3, 31, 4]);
});
