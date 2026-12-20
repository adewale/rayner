import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shots, record } from './model.ts';

test('a reversal takes at least two more short blocks for B', () => {
  for (let a = 0; a <= 10; a++) for (let b = 0; b <= 10; b++) {
    const { A, B } = shots(a, b);
    for (const row of [A, B]) {
      let hits = 0;
      for (let i = 0; i < 100; i++) if (i % 10 < (i < row.short * 10 ? row.near : row.far)) hits++;
      assert.equal(row.made, hits);
    }
    assert.equal(A.made < B.made, b - a >= 2);
    if (a === b) assert.equal(A.made - B.made, 10);
  }
  assert.throws(() => record(-1, 2, 3), RangeError);
  assert.throws(() => record(2, 3.5, 3), RangeError);
  assert.throws(() => record(2, 3, 11), RangeError);
});

test('hand counted baskets match the examples and transfer questions', () => {
  for (const [a, b, first, second] of [[2, 8, 42, 68], [4, 6, 54, 56], [5, 5, 60, 50], [7, 7, 72, 62], [4, 5, 54, 50]] as const) {
    const { A, B } = shots(a, b);
    assert.deepEqual([A.made, B.made], [first, second]);
  }
});
