import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contents } from './model.ts';

test('the fifth request reverses the winner even though the two policies start from the same run', () => {
  for (const [requests, LRU, MRU] of [
    ['ABC', 'C B A', 'C B A'],
    ['ABCD', 'D C B', 'D B A'],
    ['ABCDA', 'A D C', 'A D B'],
    ['ABCDC', 'C D B', 'C B A'],
    ['ABCDD', 'D C B', 'D B A'],
  ] as const) assert.deepEqual(contents({ requests }), { Requests: [...requests].join(' '), LRU, MRU });
});
