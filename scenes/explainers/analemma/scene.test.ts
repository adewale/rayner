import test from 'node:test';
import assert from 'node:assert/strict';
import { loadProject } from '../../../explain/testing.ts';
import Analemma from './scene.ts';
import { circle, date, noon } from './model.ts';
import type { Text } from '../../../src/index.ts';

test('the exposure strip retains previous days when the observer revisits May', async () => {
  const { scenarios } = await loadProject(Analemma, import.meta.dirname);
  const { Scene: Source } = scenarios[0]!;
  const records: number[][] = [];
  const guided: string[] = [];
  const noons = new Map<string, number[]>();
  await new Source({ async frame() {}, skipUntil: Infinity, async stepEnd(s, step) {
    if (step.name === 'stride') {
      const stepX = (key: string) => s.find(key + '-1')!.center()[0] - s.find(key + '-0')!.center()[0];
      assert.ok(stepX('day-80') < stepX('tick-80'));
      assert.ok(stepX('day-171') > stepX('tick-171'));
    }
    const marker = s.find('previous-noon');
    assert.equal(!!marker, step.name === 'early' || step.name === 'may');
    if (marker) {
      const source = step.name === 'early' ? 'late' : 'august';
      assert.deepEqual(marker.center().map(n => n.toFixed(4)), noons.get(source)!.map(n => n.toFixed(4)));
      assert.ok(marker.center()[0] < s.find('clock-sun')!.center()[0]);
      assert.equal(marker.style.strokeWidth, 0.05);
    }
    noons.set(step.name, [...s.find('clock-sun')!.center()]);
    const guide = s.find('camera-level');
    if (guide) {
      guided.push(step.name);
      assert.ok(Math.abs(guide.center()[1] - s.find('sky-sun')!.center()[1]) < 1e-5);
    }
    records.push(Array.from(s.find('record')!.pointArrays()[0]!));
  } }).run();
  assert.equal(records.length, 12);
  const oval = records[10]!;
  const xs = oval.filter((_, i) => i % 2 === 0), ys = oval.filter((_, i) => i % 2 === 1);
  assert.ok(Math.max(...xs) - Math.min(...xs) > 1);
  assert.ok(Math.max(...ys) - Math.min(...ys) < 1e-6);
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
  assert.deepEqual(records[4], records[11]);
});

test('the sundial adds 46 daily changes along the original figure eight, including the last small gain', async () => {
  const { scenarios } = await loadProject(Analemma, import.meta.dirname);
  const { Scene: Source } = scenarios[0]!;
  const days = new Set<number>();
  const point = (day: number): [number, number] => {
    const p = noon(day, circle);
    return [3.38 + 0.143 * p.minutes, -0.24 + 0.084 * p.declination];
  };
  const check = (coordinates: readonly number[], day: number) => {
    const [x, y] = point(day);
    assert.ok(Math.hypot(coordinates[0]! - x, coordinates[1]! - y) < 1e-5, date(day));
  };
  let inStride = false;
  await new Source({
    get skipUntil() { return inStride ? 0 : Infinity; },
    async stepBegin(_, step) { inStride = step.name === 'stride'; },
    async frame(s) {
      if (s.currentStep?.name !== 'stride' || !s.find('drift-arc')) return;
      assert.ok('day' in s.state && typeof s.state.day === 'number');
      const day = s.state.day;
      if (days.has(day)) return;
      days.add(day);
      check(s.find('drift-start')!.center(), 171);
      check(s.find('clock-sun')!.center(), day);
      const arc = s.find('drift-arc')!.pointArrays()[0]!;
      for (let i = 0; i <= 46; i++) check([arc[6*i]!, arc[6*i+1]!], Math.min(171 + i, day));
      const text = (s.find('drift-total') as Text).text;
      assert.ok(text.includes(date(day)) && text.includes(noon(day, circle).minutes.toFixed(2) + ' min'));
    },
  }).run();
  assert.deepEqual([...days].filter(Number.isInteger), Array.from({ length: 47 }, (_, i) => 171 + i));
  // At 30 fps each tenth of a second visits two intermediate positions and the next noon.
  assert.equal(days.size, 46 * 3 + 1);
  [...days].forEach((day, i) => assert.ok(Math.abs(day - (171 + i / 3)) < 1e-9));
  const gain = 60 * (noon(217, circle).minutes - noon(216, circle).minutes);
  assert.ok(Math.abs(gain - 0.5) < 0.1);
});
