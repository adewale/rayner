import { test } from 'node:test';
import type { View as StateView } from '../../../explain/testing.ts';
import assert from 'node:assert/strict';
import { stage, describeExplainer, loadFonts as loadViewFonts, withIntent, withSettings as viewSettings, assertViewFollowsState as viewFollowsState } from '../../../explain/testing.ts';
import RingBufferScene from './scene.ts';
import { readFileSync } from 'node:fs';
import { renderAsync } from '@resvg/resvg-js';
import { Scene, Cross, Text, VMobject, toSvgString } from '../../../src/index.ts';
import { drawOverview, drawRing, pointerAt, sayOverview, sayRing, shiftExample } from './picture.ts';
import { ringBound, ringNext, ringStart } from './model.ts';
import type { RingState, RingEvent } from './model.ts';
const RingBufferExplainer = withIntent(RingBufferScene, readFileSync('scenes/explainers/ring-buffer-code/script.md', 'utf8'), 'scenes/explainers/ring-buffer-code/script.md');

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

test('ring-buffer views show the traced state at every step, in both scenarios', async () => {
  await loadViewFonts();
  for (const operations of ['wrap', 'full']) {
    const Ring = viewSettings(RingBufferExplainer, { operations });
    // The four panels now share one View. Compare the entire picture on every replay.
    const count = await viewFollowsState(Ring, scene => scene.find('ring:implementation')?.parent as StateView | undefined);
    assert.equal(count, 4, `${operations}: ring, readout, results and code checked at all four steps`);
  }
});

test('the active operation and ring labels fit the whole 390px phone picture in both detail replays', async () => {
  await loadViewFonts();
  for (const operations of ['wrap', 'full']) {
    const Ring = viewSettings(RingBufferExplainer, { operations });
    const checked: string[] = [];
    await new Ring({
      skipUntil: Infinity,
      async frame() {},
      async stepEnd(scene, step) {
        if (!step.name.startsWith('implementation-')) return;
        const ring = scene.find('ring:slot:0')?.parent;
        const readout = scene.find('ring:readout'), results = scene.find('ring:results'), code = scene.find('code');
        const pop = operations === 'wrap' && step.name === 'implementation-next';
        assert.ok(code?.family().some(line => line instanceof Text && line.text.trim() === (pop ? 'data[head] = null;' : 'data[tail] = v;')));
        for (const view of [ring, readout, results, code]) {
          assert.ok(view && scene.familyMembers().includes(view));
          const labels = view.family().filter(m => m instanceof Text);
          assert.ok(labels.length > 0);
          for (const label of labels) {
            const px = label.textSize() * (390 - 2 * 16) / 16;
            assert.ok(px >= 12, `${operations}/${step.name} “${label.text}” reads ${px.toFixed(1)}px`);
            const [left, bottom, right, top] = label.box()!;
            assert.ok(left >= -8 && right <= 8 && bottom >= -4.5 && top <= 4.5, label.text);
          }
        }
        checked.push(step.name);
      },
    }).run();
    assert.deepEqual(checked, ['implementation-slots', 'implementation-fill', 'implementation-next', 'implementation-result']);
  }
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
    const empty = scenario.steps.find(s => s.step === 'implementation-slots')!;
    const full = scenario.steps.find(s => s.step === 'implementation-fill')!;
    assert.match(empty.line, /full ring.*empty/i);
    assert.equal(empty.predict!.reveal, full.step);
    assert.equal(empty.predict!.options[empty.predict!.answer], 'length');
    assert.deepEqual([empty.state.head, empty.state.tail, empty.state.length], [0, 0, 0]);
    assert.deepEqual([full.state.head, full.state.tail, full.state.length], [0, 0, 5]);
    for (const name of ['fill', 'next', 'result']) {
      const overview = scenario.steps.find(s => s.step === name)!;
      const detail = scenario.steps.find(s => s.step === `implementation-${name}`)!;
      assert.deepEqual(detail.state, overview.state, `${scenario.name} replays ${name} in detail`);
    }
    const wrap = scenario.values.operations === 'wrap';
    assert.equal(full.predict!.options[full.predict!.answer], wrap ? '1 and 2 leave; nothing else moves' : 'Throws Full');
    const next = scenario.steps.find(s => s.step === 'implementation-next')!;
    if (wrap) assert.equal(next.predict!.options[next.predict!.answer], 'Slots 0 and 1');
    const invitations = scenario.steps.filter(s => /\b(?:push|pop) (?:below|buttons?)\b/i.test(s.caption)).map(s => s.step);
    assert.deepEqual(invitations, [], scenario.name);
    assert.match(scenario.steps.find(s => s.step === 'result')!.caption, wrap ? /length would be zero/ : /reduce length to four/);
    const live = scenario.machines?.find(m => m.step === 'result' && m.live);
    assert.deepEqual(live?.events, ['push', 'pop']);
  }
});

const take = (state: RingState, event: RingEvent): RingState => {
  const next = ringNext(state, event);
  assert.ok('data' in next, `${event} is a legal modeled transition`);
  return next;
};

test('after push 9 both pictures stop offering another value, even when a pop makes room', async () => {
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
    assert.match(sayRing(state), /values 1 to 9/);
    const next = drawRing(state, drawing.look).find('ring:next:10');
    assert.ok(next instanceof Text);
    assert.equal(next.text, 'Limit 9');
  }
});

test('turning H and T clear the glyphs of the next value and incoming argument at every degree', async () => {
  await loadViewFonts();
  const look = stage(new Scene({ async frame() {} })).drawing.look;
  const glyphs = (text: Text) => text.children.map(g => g.box()).filter(box => box != null);
  const labels: Text[] = [];
  let state = ringStart(5);
  for (let value = 1; value <= 9; value++) {
    state = take(state, 'push');
    const ring = drawRing(state, look);
    for (const key of [`ring:next:${value + 1}`, 'ring:arg', `ring:incoming:${value}`]) {
      const label = ring.find(key)?.family().find(m => m instanceof Text);
      assert.ok(label && glyphs(label).length > 0, key);
      labels.push(label);
    }
  }
  const fixed = labels.flatMap(label => glyphs(label).map(box => ({ box, text: label.text })));
  assert.equal(labels.length, 27);
  for (const name of ['head', 'tail'] as const) for (let degree = 0; degree < 360; degree++) {
    const marker = pointerAt(look, name, degree * Math.PI / 180).family().find(m => m instanceof Text);
    assert.ok(marker);
    const ink = glyphs(marker);
    assert.equal(ink.length, 1);
    const [l, b, r, t] = ink[0]!;
    for (const { box, text } of fixed)
      assert.ok(l >= box[2] || r <= box[0] || b >= box[3] || t <= box[1], `${name} overlaps ${text} at ${degree}°`);
  }
});

// The refusal mark must remain visible without erasing the value the caller lost.
// Native pixels independently compare the actual digit with that same digit painted last.
const nativePixels = async (svg: string) => (await renderAsync(svg, { font: { loadSystemFonts: false } })).pixels;
async function digitPaint(scene: Scene, digit: Text, width: number) {
  const actual = await nativePixels(toSvgString(scene, { width }));
  const family = digit.family(), opacity = family.map(part => part.style.opacity), lastDigit = digit.copy();
  try {
    family.forEach(part => part.setStyle({ opacity: 0 }, false));
    const absent = await nativePixels(toSvgString(scene, { width }));
    const front = await nativePixels(toSvgString({ ...scene, frame: scene.frame, colors: scene.colors, mobjects: [...scene.mobjects, lastDigit] }, { width }));
    return { contributes: !actual.equals(absent), unobscured: actual.equals(front) };
  } finally { family.forEach((part, index) => part.setStyle({ opacity: opacity[index]! }, false)); }
}

test('full and wrap refusal values retain unobscured digits and visible split X marks at phone and desktop scales', async () => {
  await loadViewFonts();
  let states = 0, rasters = 0;
  for (const operations of ['full', 'wrap']) {
    let state = ringStart(5);
    for (let i = 0; i < 5; i++) state = take(state, 'push');
    if (operations === 'wrap') for (const event of ['pop', 'pop', 'push', 'push'] as const) state = take(state, event);
    while (state.next <= 9) {
      state = take(state, 'push');
      assert.equal(state.error, 'Full');
      const scene = new Scene({ async frame() {} }), ring = drawRing(state, stage(scene).drawing.look);
      scene.add(ring);
      const index = state.tray!.values.length - 1;
      const token = ring.children.find(part => part.key === `ring:tray:${index}`);
      assert.ok(token, 'the latest refusal has its keyed token');
      const digit = token.family().find((part): part is Text => part instanceof Text);
      assert.ok(digit, 'the refused value is a readable number');
      const cross = ring.children.find((part): part is VMobject => part.key === `ring:tray:${index}:cross` && part instanceof VMobject);
      assert.ok(cross, 'the refusal keeps its independently keyed mark');
      assert.equal(digit.text, String(state.next - 1));
      assert.equal(cross.subpaths.length, 4, 'four diagonal arms keep the X readable around the value');
      assert.equal(cross.style.strokeWidth, .035);
      assert.equal(cross.style.opacity, 1);
      const old = new Cross(token, { stroke: cross.style.stroke, strokeWidth: .035, scale: .95 });
      assert.ok(cross.box()!.every((value, i) => Math.abs(value - old.box()![i]!) < 1e-5), 'the mark keeps its former outer extent');
      for (const path of cross.subpaths) assert.ok(Math.hypot(path[0]! - path.at(-2)!, path[1]! - path.at(-1)!) > .1, 'each diagonal arm has visible length');
      for (const width of [288, 358, 848, 1280]) {
        const result = await digitPaint(scene, digit, width);
        assert.deepEqual(result, { contributes: true, unobscured: true }, `${operations}/${state.operation}/${width}: complete digit contribution`);
        const actual = await nativePixels(toSvgString(scene, { width }));
        cross.setOpacity(0);
        try { assert.ok(!actual.equals(await nativePixels(toSvgString(scene, { width }))), 'the red refusal X independently contributes pixels'); }
        finally { cross.setOpacity(1); }
        ring.remove(cross); ring.add(old);
        try { assert.equal((await digitPaint(scene, digit, width)).unobscured, false, 'the old center cross loses actual digit pixels'); }
        finally { ring.remove(old); ring.add(cross); }
        rasters++;
      }
      states++;
    }
  }
  assert.equal(states, 6, 'full refuses 6–9; wrap refuses 8–9');
  assert.equal(rasters, 24);
});
