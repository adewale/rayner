import { test } from 'node:test';
import { Resvg } from '@resvg/resvg-js';
import { renderFrame, Text, toSvgString } from '../../../src/index.ts';
import type { Scene as Frame } from '../../../src/index.ts';
import type { View } from '../../../explain/index.ts';
import assert from 'node:assert/strict';
import { loadProject, assertViewFollowsState } from '../../../explain/testing.ts';
import { prepareInterval } from '../../../explain/internal.ts';
import GreatCircle from './scene.ts';
import { london } from './model.ts';

test('each globe starts with its own London to Los Angeles route', () => {
  const sink = { async frame() {} };
  const first = new GreatCircle(sink).state.route, second = new GreatCircle(sink).state.route;
  assert.deepEqual([first.from.code, first.to.code], ['LHR', 'LAX']);
  assert.deepEqual(first, london());
  assert.deepEqual(first, second);
  assert.notEqual(first, second);
  for (const field of ['from', 'to', 'top', 'stretch'] as const) assert.notEqual(first[field], second[field], field);
});

test('the turned globe is a view of its step’s state: it ends edge-on, the route a straight line', async () => {
  const { Scene } = (await loadProject(GreatCircle, 'scenes/explainers/great-circle')).scenario();
  let globe: View | undefined;
  const checked = await assertViewFollowsState(Scene, (scene) => {
    globe ??= scene.mobjects.find((m) => m.key === undefined && (m as View).draw && (m as View).current?.key === 'globe') as View | undefined;
    return globe && scene.mobjects.includes(globe) ? globe : null;
  });
  assert.equal(checked, 3, 'globe, pause and turn share the same view');
});

test('the edge-on red line stays clear of London’s lettering at the end of the turn', async () => {
  const { Scene, trace } = (await loadProject(GreatCircle, import.meta.dirname)).scenario();
  const turn = trace.steps.find(step => step.step === 'turn')!;
  const scene = await renderFrame(Scene, turn.frame1);
  const labels = scene.familyMembers().filter(m => m instanceof Text && m.text === 'London');
  assert.equal(labels.length, 1);
  const pixels = () => new Resvg(toSvgString(scene, { width: 800 }), { font: { loadSystemFonts: false } }).render().pixels;
  const actual = pixels();
  // Removing just the glyphs reveals the ink behind them, including any protective paper.
  labels[0]!.setOpacity(0);
  const behind = pixels();
  let letters = 0, red = 0, overlap = 0;
  for (let i = 0; i < actual.length; i += 4) {
    const glyph = behind[i]! - actual[i]! > 16;
    const line = behind[i]! > behind[i + 1]! + 40 && behind[i]! > behind[i + 2]! + 40;
    if (glyph) letters++;
    if (line) red++;
    if (glyph && line) overlap++;
  }
  assert.ok(letters > 0 && red > 0, 'both London and the red line must be painted');
  assert.equal(overlap, 0, 'red pixels under London’s glyphs');
});

test('seeking either way keeps the arc pinned as it changes sides and straightens', async () => {
  const { Scene, trace } = (await loadProject(GreatCircle, import.meta.dirname)).scenario();
  const shape = (scene: Frame) => {
    const points = scene.find('route:LHR-LAX')!.pointArrays()[0]!;
    const [x, y] = scene.find('city:LHR')!.center(), [u, v] = scene.find('city:LAX')!.center();
    assert.ok(Math.hypot(points[0]! - x, points[1]! - y) < 1e-5);
    assert.ok(Math.hypot(points.at(-2)! - u, points.at(-1)! - v) < 1e-5);
    const mid = points.length / 2 - 1;
    // Signed area relative to the chord between the pins.
    const area = (u - x) * (points[mid + 1]! - y) - (v - y) * (points[mid]! - x);
    const words = JSON.stringify(scene.derivedJson().picture);
    assert.match(words, Math.abs(area) < 1e-5 ? /straight line/ : area / (u - x) > 0 ? /bowing above/ : /bowing below/);
    return area;
  };
  const pause = await prepareInterval(Scene, 'pause'), turn = await prepareInterval(Scene, 'turn');
  const frames = (id: string) => Number(trace.steps.find(s => s.step === id)!.meta.motionFrames);
  const end = frames('turn'), midway = Math.round(end / 2);
  const beyond = shape(turn(midway));
  assert.ok(Math.abs(shape(turn(end))) < 1e-5);
  const before = shape(turn(0));
  assert.ok(before * beyond < 0);
  assert.equal(shape(pause(frames('pause'))), before);
  assert.ok(Math.abs(shape(pause(0))) > Math.abs(before));
  assert.equal(shape(turn(midway)), beyond);
});
