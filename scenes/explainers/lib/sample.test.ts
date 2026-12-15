import test from 'node:test';
import assert from 'node:assert/strict';
import { sample } from './sample.ts';

test('pictures share one instant per scene, including every varying input', () => {
  let calls = 0;
  const position = (t: number, place: string) => ({ t, place, call: ++calls });
  const read = sample(position);
  const first = read(0.5, 'A');
  assert.equal(read(0.5, 'A'), first);
  assert.equal(read(0.5, 'B').call, 2);
  assert.equal(read(0.6, 'B').call, 3);
  assert.equal(read(0.5, 'A').call, 4);
  assert.equal(sample(position)(0.5, 'A').call, 5);
});

test('a failed measurement never supplies the value for another instant', () => {
  const read = sample((t: number) => {
    if (t < 0) throw new RangeError();
    return { t };
  });
  const first = read(0);
  assert.throws(() => read(-1), RangeError);
  assert.throws(() => read(-1), RangeError);
  assert.equal(read(0), first);
});
