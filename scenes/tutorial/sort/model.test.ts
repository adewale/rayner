import test from 'node:test';
import assert from 'node:assert/strict';
import { input, ordered } from './model.ts';

test('the comparison rule predicts both Node results', () => {
  for (const a of [input, [2, 9], [2, 10], [9, 90, 100, 9]]) {
    assert.deepEqual(ordered(a, false), { keys: a.map(String), result: [...a].sort() });
    assert.deepEqual(ordered(a, true), { keys: a, result: [...a].sort((x, y) => x - y) });
  }
});
