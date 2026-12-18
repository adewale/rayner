import test from 'node:test';
import assert from 'node:assert/strict';
import { sun } from '../henge/model.ts';
import { noon, earth, upright, circle, sundial, date } from './model.ts';

test('365 Greenwich noons agree with the separate Meeus ephemeris in declination and transit angle', () => {
  // At Greenwich noon the hour angle is the negative of subsolar longitude.
  for (let day = 0; day < 365; day++) {
    const reference = sun(Date.UTC(2026, 0, 1 + day, 12));
    const p = noon(day);
    assert.ok(Math.abs(p.declination - reference.declination) < 0.05, date(day));
    assert.ok(Math.abs(p.minutes + 4 * reference.overhead.lon) < 0.15, date(day));
    assert.ok(Math.abs(Math.atan(p.x) * 180 / Math.PI + reference.overhead.lon) < 0.15 / 4, date(day));
  }
});

test('a circle with tilt gives equal loops, upright on a circle gives one spot, eccentricity alone gives a line', () => {
  for (let day = 0; day < 365; day++) {
    const a = noon(day, circle), b = noon(day + 182.5, circle);
    assert.ok(Math.abs(a.minutes - b.minutes) < 1e-9);
    assert.ok(Math.abs(a.declination + b.declination) < 1e-9);
    const c = noon(day, upright);
    assert.ok(Math.abs(c.minutes) < 1e-9 && c.declination === 0);
    assert.ok(noon(day, { ...earth, tilt: 0 }).declination === 0);
  }
  assert.ok(noon(280, { ...earth, tilt: 0 }).minutes > 7);
  assert.ok(noon(306).minutes > noon(126).minutes * 4);
});

test('the clocks in the story disagree on opposite sides of noon', () => {
  assert.equal(sundial(noon(41).minutes), '11:46');
  assert.equal(sundial(noon(306).minutes), '12:16');
  assert.equal(date(171), '21 Jun');
  const a = noon(126, circle), b = noon(217, circle);
  assert.ok(Math.abs(a.declination - b.declination) < 0.11);
  assert.equal(sundial(a.minutes), '12:10');
  assert.equal(sundial(b.minutes), '11:50');
});
