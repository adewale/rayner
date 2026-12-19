import assert from 'node:assert/strict';
import { test } from 'node:test';
import { route } from './model.ts';

test('eight extra riders cost 24 seconds and five boardings leave a 45 second gap', () => {
  assert.deepEqual(route(3).map(s => [s.ahead, s.behind, s.first, s.second]), [
    [360, 240, 24, 16], [372, 216, 24, 15], [384, 189, 25, 13],
    [399, 153, 26, 10], [417, 105, 27, 7], [438, 45, 29, 3],
  ]);
  assert.deepEqual([1, 2, 3].map(n => route(n)[5]!.behind), [193, 124, 45]);
});

test('absolute clocks and individually assigned arrivals agree through stop six', () => {
  for (const seconds of [1, 2, 3]) for (let late = 0; late <= 60; late++) {
    let lead = 0, a = 300 + late, b = 600;
    const stops = route(seconds, late);
    assert.equal(stops.length, 6);
    for (const row of stops) {
      assert.ok(lead < a && a < b);
      let first = 0, second = 0;
      for (let t = lead + 15; t <= b; t += 15) {
        if (t <= a) first++;
        else second++;
      }
      assert.deepEqual([row.ahead, row.behind, row.first, row.second], [a - lead, b - a, first, second]);
      if (!late) assert.deepEqual([first, second], [20, 20]);
      lead += 90 + seconds * 20;
      a += 90 + seconds * first;
      b += 90 + seconds * second;
    }
  }
  assert.throws(() => route(4), RangeError);
  assert.throws(() => route(3, 61), RangeError);
});
