import test from 'node:test';
import assert from 'node:assert/strict';
import { loadProject } from '../../../explain/testing.ts';
import { prepareInterval } from '../../../explain/internal.ts';
import type { Scene } from '../../../src/index.ts';
import Analemma from './scene.ts';
import { check } from './fidelity.ts';
import { noon } from './model.ts';

// Read the two actual drawings independently. Inverting the camera projection
// must recover the chart’s time and declination, including between stops.
function observation(scene: Scene) {
  const [x, y] = scene.find('sky-sun')!.center(), [u, v] = scene.find('clock-sun')!.center();
  const guide = scene.find('height-guide')!.box()!;
  assert.ok(Math.abs(guide[1] - v) < 0.0001 && Math.abs(guide[3] - v) < 0.0001);
  assert.ok(guide[0] < u && guide[2] > u);
  const hour = Math.atan((x + 3.45) / 4.72);
  const dec = Math.atan((y + 0.24) * Math.cos(hour) / 4.72);
  assert.ok(Math.abs((u - 3.38) / 0.143 - hour * 720 / Math.PI) < 0.001);
  assert.ok(Math.abs((v + 0.24) / 0.084 - dec * 180 / Math.PI) < 0.001);
  return [x,y,u,v];
}

test('all ten stops describe the same year and scrubbing in either direction agrees with playback in both pictures', async () => {
  const { scenarios } = await loadProject(Analemma, import.meta.dirname);
  assert.equal(scenarios.length, 1);
  const { trace, Scene: Source } = scenarios[0]!;
  check(trace);
  const endpoints: number[][] = [];
  const played = new Map<number, number[]>();
  const frames = new Set<number>();
  for (const step of trace.steps.slice(1)) {
    const last = step.holdFrame!, n = Number(step.meta.motionFrames);
    assert.ok(n >= 60, step.step);
    for (let f = last-n+1; f <= last; ++f) frames.add(f);
  }
  await new Source({
    async frame(s) { if (frames.has(s.frameCount)) played.set(s.frameCount, observation(s)); },
    async stepEnd(s) { endpoints.push(observation(s)); },
  }).run();
  assert.equal(endpoints.length, 10);
  assert.equal(played.size, 864);
  for (let i = 1; i < endpoints.length; i++) {
    const step = trace.steps[i]!, n = Number(step.meta.motionFrames);
    const sample = await prepareInterval(Source, step.step);
    for (const f of [n, 1, ...Array.from({ length: n }, (_, j) => n-j), 0]) {
      const points = observation(sample(f));
      const expected = f ? played.get(step.holdFrame! - n + f)! : endpoints[i-1]!;
      for (let j = 0; j < 4; j++) {
        assert.ok(Math.abs(points[j]! - expected[j]!) < 0.0001, step.step + ' frame ' + f);
        if (f === n) assert.ok(Math.abs(points[j]! - endpoints[i]![j]!) < 0.0001, step.step);
      }
    }
  }
});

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
