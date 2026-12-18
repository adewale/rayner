import test from 'node:test';
import assert from 'node:assert/strict';
import { input, ordered } from './model.ts';

test('the comparison rule predicts both Node results', () => {
  for (const a of [input, [31, 302], [22, 210, 2], [4, 7, 9], [4, 7, 9, 8], [4, 7, 9, 10], [1, 10], [11, 3], [2, 9], [2, 10], [9, 90, 100, 9]]) {
    assert.deepEqual(ordered(a, false), { keys: a.map(String), result: [...a].sort() });
    assert.deepEqual(ordered(a, true), { keys: a, result: [...a].sort((x, y) => x - y) });
  }
});
