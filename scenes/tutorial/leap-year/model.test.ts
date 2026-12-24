import test from 'node:test';
import assert from 'node:assert/strict';
import { leap } from './model.ts';

/** JavaScript's own calendar: a year has a 29 February when that date is still in February. */
const has29February = (year: number) => new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1;

test('the rule agrees with JavaScript’s calendar for every year from 1600 to 2400', () => {
  for (let year = 1600; year <= 2400; year++) assert.equal(leap(year).leap, has29February(year), String(year));
});

test('the shortcut, any year four divides, is wrong for six of those years, first in 1700', () => {
  const wrong: number[] = [];
  for (let year = 1600; year <= 2400; year++) if ((year % 4 === 0) !== has29February(year)) wrong.push(year);
  assert.deepEqual(wrong, [1700, 1800, 1900, 2100, 2200, 2300]);
});
