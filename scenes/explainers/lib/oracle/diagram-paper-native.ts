// Shared author-test oracle: Node-only, and limited to the published renderer vocabulary.
import assert from 'node:assert/strict';
import {renderAsync} from '@resvg/resvg-js';
import {toSvgString} from '../../../../src/index.ts';
import type {Scene, Mobject, Box} from '../../../../src/index.ts';

const pixels = async (svg: string) => (await renderAsync(svg, {font: {loadSystemFonts: false}})).pixels;
const difference = (a: Uint8Array, b: Uint8Array) => {
  assert.equal(a.length, b.length);
  let changed = 0, peak = 0;
  for (let i = 0; i < a.length; i += 4) {
    const delta = Math.max(...[0, 1, 2, 3].map(c => Math.abs(a[i + c]! - b[i + c]!)));
    if (delta) changed++; peak = Math.max(peak, delta);
  }
  return {changed, peak};
};
async function without<T>(m: Mobject, run: () => Promise<T>): Promise<T> {
  const members = m.family(), opacity = members.map(part => part.style.opacity);
  try { members.forEach(part => part.setStyle({opacity: 0}, false)); return await run(); }
  finally { members.forEach((part, i) => part.setStyle({opacity: opacity[i]!}, false)); }
}
/** Independent native removal and painted-last comparisons, retaining the complete authored scene. */
export async function labelPaperPixels(scene: Scene, key: string, width: number) {
  const owner = scene.familyMembers().find(part => part.key === key);
  assert.ok(owner, `source label owner ${key} exists`);
  const label = owner.children.find(part => 'text' in part && typeof part.text === 'string');
  assert.ok(label, `${key} has its logical word`);
  const actual = await pixels(toSvgString(scene, {width}));
  const members = [];
  for (const [index, child] of owner.children.entries()) {
    const absent = await without(child, () => pixels(toSvgString(scene, {width})));
    members.push({index, label: child === label, ...difference(actual, absent)});
  }
  const front = label.copy();
  // Preserve authored clipping and therefore the renderer's absolute-coordinate serialization.
  // Dropping a clip changes path rounding as well as the expected visible domain.
  let clip: Box | undefined;
  for (let part: Mobject | null = label; part; part = part.parent) if (part.clipBox) {
    const b = part.clipBox;
    clip = clip ? [Math.max(clip[0], b[0]), Math.max(clip[1], b[1]), Math.min(clip[2], b[2]), Math.min(clip[3], b[3])] : [...b];
  }
  if (clip) {
    const b = label.box()!;
    assert.ok(b[0] >= clip[0] && b[1] >= clip[1] && b[2] <= clip[2] && b[3] <= clip[3], 'the whole source word lies in its authored clip');
    front.clipBox = clip;
  }
  const last = await without(label, () => pixels(toSvgString({...scene, frame: scene.frame, colors: scene.colors,
    mobjects: [...scene.mobjects, front]}, {width})));
  return {key, text: 'text' in label ? label.text : undefined, width, children: owner.children.length, members, unobscured: actual.equals(last)};
}
