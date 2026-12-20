import assert from 'node:assert/strict';
import { test } from 'node:test';
import { day, reading } from './model.ts';

const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, a + ' differs from ' + b);

test('a quarter turn gives 90 degrees at the pole and 45 at thirty degrees', () => {
  for (const [lat, bearing] of [[90, 90], [45, 90 / Math.SQRT2], [30, 45], [0, 0], [-30, -45], [-90, -90]] as const) {
    close(reading(lat, 21541).bearing, bearing);
    close(reading(lat, day).bearing, 4 * bearing);
  }
  for (let lat = 0; lat <= 90; lat++) {
    const north = reading(lat, 1000), south = reading(-lat, 1000);
    close(north.bearing, -south.bearing);
    close(north.distance, south.distance);
    assert.ok(Math.abs(north.bearing) <= north.spin);
  }
  assert.throws(() => reading(91, 0), RangeError);
  assert.throws(() => reading(0, NaN), RangeError);
});

test('a ten second swing returns to its end while the line has barely moved', () => {
  for (const lat of [-30, 0, 30]) {
    [1, 0, -1, 0, 1].forEach((x, i) => close(reading(lat, 2.5 * i).distance, x));
    assert.ok(Math.abs(reading(lat, 10).bearing) < 0.021);
  }
});
