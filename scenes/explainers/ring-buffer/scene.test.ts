import { test } from 'node:test';
import type { View as StateView } from '../../../explain/index.ts';
import assert from 'node:assert/strict';
import { describeExplainer, loadFonts as loadViewFonts, withIntent, withSettings as viewSettings, assertViewFollowsState as viewFollowsState } from '../../../explain/testing.ts';
import type { Scene as ViewScene } from '../../../src/index.ts';
import RingBufferScene from './scene.ts';
import { readFileSync } from 'node:fs';
import { renderAsync } from '@resvg/resvg-js';
import { Scene, Cross, Text, VMobject, toSvgString } from '../../../src/index.ts';
import { stage } from '../../../explain/index.ts';
import { drawRing } from './picture.ts';
import { ringNext, ringStart } from './model.ts';
import type { RingState, RingEvent } from './model.ts';
const RingBufferExplainer = withIntent(RingBufferScene, readFileSync('scenes/explainers/ring-buffer/script.md', 'utf8'), 'scenes/explainers/ring-buffer/script.md');

test('ring-buffer views show the traced state at every step, in both scenarios', async () => {
  await loadViewFonts();
  for (const operations of ['wrap', 'full']) {
    const Ring = viewSettings(RingBufferExplainer, { operations });
    for (const name of ['ring', 'readout', 'results'] as const) {
      const pick = (scene: ViewScene) => (scene as unknown as Record<typeof name, StateView | undefined>)[name];
      assert.equal(await viewFollowsState(Ring, pick), 4, `${operations}: ${name} checked at all four steps`);
    }
  }
});

test('the reading path asks about five pushes and invites the reader to act at the live result', async () => {
  await loadViewFonts();
  const { scenarios } = await describeExplainer(RingBufferExplainer, { drawings: false });
  assert.deepEqual(scenarios.map(s => s.values.operations), ['wrap', 'full']);
  for (const scenario of scenarios) {
    const slots = scenario.steps.find(s => s.step === 'slots')!;
    assert.match(slots.predict?.prompt ?? '', /after five pushes.*head.*tail/i);
    assert.equal(slots.predict!.reveal, 'fill');
    const fill = scenario.steps.find(s => s.step === 'fill')!;
    assert.deepEqual([fill.state.head, fill.state.tail], [0, 0]);
    assert.equal(slots.predict!.options[slots.predict!.answer], 'Both at slot 0');
    const invitations = scenario.steps.filter(s => /\b(?:push|pop) (?:below|buttons?)\b/i.test(s.caption)).map(s => s.step);
    assert.deepEqual(invitations, ['result'], scenario.name);
    const live = scenario.machines?.find(m => m.step === 'result' && m.live);
    assert.deepEqual(live?.events, ['push', 'pop']);
  }
});

// The refusal mark must remain visible without erasing the value the caller lost.
// Native pixels independently compare the actual digit with that same digit painted last.
const take = (state: RingState, event: RingEvent): RingState => {
  const next = ringNext(state, event);
  assert.ok('data' in next, `${event} is a legal modeled transition`);
  return next;
};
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
