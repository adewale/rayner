import test from 'node:test';
import assert from 'node:assert/strict';
import { loadProject } from '../../../explain/testing.ts';
import { retrace } from '../../../explain/internal.ts';
import type { Scene } from '../../../src/index.ts';
import Analemma from './scene.ts';
import { check } from './fidelity.ts';
import { noon } from './model.ts';

// Read the two actual drawings independently. Inverting the camera projection
// must recover the chart’s time and declination, including between stops.
function observation(scene: Scene) {
  const [x, y] = scene.find('sky-sun')!.center(), [u, v] = scene.find('clock-sun')!.center();
  const hour = Math.atan((x + 3.45) / 4.72);
  const dec = Math.atan((y + 0.24) * Math.cos(hour) / 4.72);
  assert.ok(Math.abs((u - 3.38) / 0.143 - hour * 720 / Math.PI) < 0.001);
  assert.ok(Math.abs((v + 0.24) / 0.084 - dec * 180 / Math.PI) < 0.001);
  return [x,y,u,v];
}

test('all ten stops describe the same year and rewinding every interval retraces both pictures', async () => {
  const { scenarios } = await loadProject(Analemma, import.meta.dirname);
  assert.equal(scenarios.length, 1);
  const { trace, Scene: Source } = scenarios[0]!;
  check(trace);
  const endpoints: number[][] = [];
  await new Source({ async frame() {}, async stepEnd(s) { endpoints.push(observation(s)); }, skipUntil: Infinity }).run();
  assert.equal(endpoints.length, 10);
  for (let i = 1; i < endpoints.length; i++) {
    const step = trace.steps[i]!;
    const samples: number[][] = [];
    await retrace(Source, step.step, async scene => { samples.push(observation(scene)); });
    assert.ok(samples.length >= 60, step.step);
    const start = endpoints[i]!, end = endpoints[i-1]!;
    const last = samples.at(-1)!;
    for (let j = 0; j < 4; j++) {
      assert.ok(Math.abs(last[j]! - end[j]!) < 0.0001, step.step);
      assert.ok(Math.abs(samples[0]![j]! - start[j]!) < 0.3, step.step);
    }
  }
});

test('the exposure strip retains previous days when the observer revisits May', async () => {
  const { scenarios } = await loadProject(Analemma, import.meta.dirname);
  const { Scene: Source } = scenarios[0]!;
  const records: number[][] = [];
  await new Source({ async frame() {}, skipUntil: Infinity, async stepEnd(s) {
    records.push(Array.from(s.find('record')!.pointArrays()[0]!));
  } }).run();
  assert.equal(records.length, 10);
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
