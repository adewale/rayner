import test from 'node:test';
import assert from 'node:assert/strict';
import { isRefusal } from 'rayner/explain';
import { events, next, vacancies, type Row } from './model.ts';

test('each of the four seating plans admits one move and one change of attendance', () => {
  const rows: Row[] = [
    { ada: 'A', bo: true }, { ada: 'B', bo: true },
    { ada: 'A', bo: false }, { ada: 'B', bo: false },
  ];
  assert.deepEqual(rows.map(vacancies), [1, 1, 2, 2]);
  assert.deepEqual(rows.map(row => events.map(event => {
    const result = next(row, event);
    return isRefusal(result) ? result.reason : rows.findIndex(r => r.ada === result.ada && r.bo === result.bo);
  })), [
    [1, 2, 'Bo is already in C.'], [0, 3, 'Bo is already in C.'],
    [3, 'Bo has already left.', 0], [2, 'Bo has already left.', 1],
  ]);
});
