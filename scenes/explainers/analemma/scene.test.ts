import test from 'node:test';
import assert from 'node:assert/strict';
import { loadProject } from '../../../explain/testing.ts';
import Analemma from './scene.ts';
import { noon } from './model.ts';

test('the exposure strip retains previous days when the observer revisits May', async () => {
  const { scenarios } = await loadProject(Analemma, import.meta.dirname);
  const { Scene: Source } = scenarios[0]!;
  const records: number[][] = [];
  const guided: string[] = [];
  await new Source({ async frame() {}, skipUntil: Infinity, async stepEnd(s, step) {
    const guide = s.find('camera-level');
    if (guide) {
      guided.push(step.name);
      assert.ok(Math.abs(guide.center()[1] - s.find('sky-sun')!.center()[1]) < 1e-5);
    }
    records.push(Array.from(s.find('record')!.pointArrays()[0]!));
  } }).run();
  assert.equal(records.length, 10);
  assert.deepEqual(guided, ['early', 'august', 'may']);
  // The last drawn sample in February is the current day, then the rest
  // of the path is still collapsed there. No future exposures leak in.
  const feb = records[1]!;
  for (let i = 0; i < 74; i++) {
    const p = noon(Math.min(41, i * 5));
    assert.ok(Math.abs(feb[6*i]! - (3.38 + 0.143 * p.minutes)) < 0.0001);
  }
  assert.deepEqual(records[5], records[6]);
  assert.deepEqual(records[6], records[7]);
  assert.deepEqual(records[4], records[9]);
});
