import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stage, describeExplainer, loadFonts as loadViewFonts, withIntent } from '../../../explain/testing.ts';
import RingBufferScene from './scene.ts';
import { readFileSync } from 'node:fs';
import { Scene, Text } from '../../../src/index.ts';
import { drawOverview, sayOverview, shiftExample } from './picture.ts';
import { ringBound, ringNext, ringStart } from './model.ts';
import type { RingState, RingEvent } from './model.ts';
const RingBufferExplainer = withIntent(RingBufferScene, readFileSync('scenes/explainers/ring-buffer/script.md', 'utf8'), 'scenes/explainers/ring-buffer/script.md');

test('the opening array takes the first job with shift(), while array pop() takes the last', async () => {
  await loadViewFonts();
  const { example, draw, caption } = shiftExample();
  const jobs = [...example.before];
  assert.notEqual(example.popped, [...jobs].pop());
  assert.equal(example.popped, jobs.shift());
  assert.deepEqual(example.after, jobs);
  assert.match(caption, /shift\(\)/);
  const result = draw(example, stage(new Scene({ async frame() {} })).drawing).find('shift-result');
  assert.ok(result instanceof Text);
  assert.equal(result.text, 'shift() returned 1 and moved 4 values');
});

test('the reading path asks whether matching markers determine pop success and explains the consequence without requiring a button', async () => {
  await loadViewFonts();
  const { scenarios } = await describeExplainer(RingBufferExplainer, { drawings: false });
  assert.deepEqual(scenarios.map(s => s.values.operations), ['wrap', 'full']);
  for (const scenario of scenarios) {
    const capacity = scenario.steps.find(s => s.step === 'capacity')!;
    assert.deepEqual(capacity.state, { read: 0, write: 4, cells: 5, length: 4 });
    const slots = scenario.steps.find(s => s.step === 'slots')!;
    assert.match(slots.predict?.prompt ?? '', /head and tail alone.*can pop/i);
    assert.equal(slots.predict!.reveal, 'fill');
    const fill = scenario.steps.find(s => s.step === 'fill')!;
    assert.deepEqual([fill.state.head, fill.state.tail], [0, 0]);
    assert.match(slots.caption, /five pushes/);
    assert.match(fill.title, /Both at slot 0/);
    assert.deepEqual([slots.state.head, slots.state.tail, slots.state.length], [0, 0, 0]);
    assert.equal(fill.state.length, 5);
    assert.equal(slots.predict!.options[slots.predict!.answer], 'Cannot tell from the markers');
    assert.deepEqual(scenario.steps.map(s => s.step), ['shift', 'slots', 'fill', 'next', 'result', 'capacity']);
    const wrap = scenario.values.operations === 'wrap';
    const invitations = scenario.steps.filter(s => /\b(?:push|pop) (?:below|buttons?)\b/i.test(s.caption)).map(s => s.step);
    assert.deepEqual(invitations, [], scenario.name);
    assert.match(scenario.steps.find(s => s.step === 'result')!.caption, wrap ? /length would be zero/ : /reduce length to four/);
    assert.ok(scenario.steps.find(s => s.step === 'result')!.caption.endsWith('to reuse freed slots.'), `${scenario.name} states the answer where a freed slot is reused`);
    const live = scenario.machines?.find(m => m.step === 'result' && m.live);
    assert.deepEqual(live?.events, ['push', 'pop']);
  }
});

const take = (state: RingState, event: RingEvent): RingState => {
  const next = ringNext(state, event);
  assert.ok('data' in next, `${event} is a legal modeled transition`);
  return next;
};

test('after push 9 the picture stops offering another value, even when a pop makes room', async () => {
  await loadViewFonts();
  const drawing = stage(new Scene({ async frame() {} })).drawing;
  let full = ringStart(5);
  for (let i = 0; i < 5; i++) full = take(full, 'push');
  const eight = take(take(take(full, 'push'), 'push'), 'push');
  const nine = take(eight, 'push');
  const label = (state: RingState) => {
    const line = drawOverview(state, drawing, full).find('overview:readout:5');
    assert.ok(line instanceof Text);
    return line.text;
  };
  assert.equal(ringBound(eight, 'push'), undefined);
  assert.equal(label(eight), 'Next push: 9');
  assert.match(sayOverview(eight), /Next push: 9/);
  for (const state of [nine, take(nine, 'pop')]) {
    assert.ok(ringBound(state, 'push'));
    assert.equal(ringBound(state, 'pop'), undefined);
    assert.equal(label(state), 'No more pushes');
    assert.match(sayOverview(state), /No more pushes/);
  }
});
