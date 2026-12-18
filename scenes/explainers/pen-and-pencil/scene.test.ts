import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadProject, sampleAnimation } from '../../../explain/testing.ts';
import PenAndPencil from './scene.ts';
import {drawInked} from './picture.ts';
import type {Pt} from './model.ts';
import { Create, Group, Rectangle, Text, VMobject, Scene as NativeScene, toSvgString } from '../../../src/index.ts';
import { renderAsync } from '@resvg/resvg-js';
import type { Scene, Mobject } from '../../../src/index.ts';

// The marks step says the marks "are the same in both drawings", and the plate step that the second
// drawing lands in the boxes the first used: the layout's marks owe nothing to the seed.
test('both drawings trace the same marks: the construction strokes match path for path, so the boxes are shared', async () => {
  const project = await loadProject(PenAndPencil, 'scenes/explainers/pen-and-pencil');
  assert.deepEqual(project.scenarios.map((v) => v.values), [{ hand: 'first' }, { hand: 'second' }]);
  const marks: number[][][][] = [];
  for (const scenario of project.scenarios) {
    let paths: number[][][] | undefined;
    await new scenario.Scene({
      async frame() {},
      async stepEnd(scene: Scene, step: { name: string }) {
        if (step.name !== 'marks') return;
        const traced = scene.familyMembers().filter((m) => m.key === 'construction:marks');
        assert.equal(traced.length, 1);
        paths = traced[0]!.children.map((m) => (m as VMobject).subpaths.map((a) => [...a]));
      },
    }).run();
    assert.ok(paths && paths.length === 53, `${scenario.values.hand}: ${paths?.length} construction strokes`);
    marks.push(paths);
  }
  assert.deepEqual(marks[1], marks[0]);
});


async function contribution(scene: Pick<Scene, 'frame' | 'colors' | 'mobjects'>, subject: Mobject, crop: (svg: string) => string) {
  const raster = async (svg: string) => (await renderAsync(crop(svg), {font: {loadSystemFonts: false}})).pixels;
  const actual = await raster(toSvgString(scene)), family = subject.family(), opacity = family.map(part => part.style.opacity);
  let absent: Uint8Array;
  try {
    family.forEach(part => part.setStyle({opacity: 0}, false));
    absent = await raster(toSvgString(scene));
  } finally { family.forEach((part, i) => part.setStyle({opacity: opacity[i]!}, false)); }
  let changed = 0;
  for (let pixel = 0; pixel < actual.length; pixel += 4)
    if ([0, 1, 2, 3].some(channel => actual[pixel + channel] !== absent[pixel + channel])) changed++;
  return changed;
}
const drawing = (part: Mobject) => part.family().filter(member => member.hasPoints());
const points = (part: Mobject) => drawing(part).map(member => member.pointArrays().map(path => [...path]));

test('both construction tallies retain contributing leader, dot and count without unused paper, with explicit creation pacing', async () => {
  const project = await loadProject(PenAndPencil, import.meta.dirname);
  const checked: string[] = [];
  for (const scenario of project.scenarios) {
    let creates = 0;
    class Timed extends scenario.Scene {
      override async play(...args: Parameters<Scene['play']>): Promise<void> {
        const create = args.find((arg): arg is Create => arg instanceof Create && arg.mobject.key === 'construction:tally');
        const start = this.time;
        await super.play(...args);
        if (create instanceof Create) {
          creates++;
          assert.equal(create.runTime, .6); assert.equal(create.lagRatio, .15);
          assert.ok(Math.abs(this.time - start - .6) < 1e-9, 'the actual tally still takes six tenths of a second');
        }
      }
    }
    await new Timed({skipUntil: Infinity, async frame() {}, async stepEnd(scene, step) {
      if (step.name !== 'marks') return;
      const members = scene.familyMembers(), tallies = members.filter(part => part.key === 'construction:tally'),
        marks = members.filter(part => part.key === 'construction:marks');
      assert.equal(tallies.length, 1); assert.equal(marks.length, 1);
      const tally = tallies[0]!;
      assert.deepEqual(scene.stateJson().marks, {outlines: 40, filled: 13, words: 8});
      assert.equal(marks[0]!.children.length, 53);
      assert.equal(tally.children.length, 3, 'leader, dot and text retain their authored order');
      assert.ok(!tally.family().some(part => part.role === 'backing'));
      const text = tally.children[2]!;
      assert.ok(text instanceof Text); assert.equal(text.text, '40 outlines · 13 filled shapes · 8 words');
      const [leader, dot] = tally.children;
      assert.ok(leader!.style.stroke !== 'none' && leader!.style.strokeWidth > 0);
      assert.ok(dot!.style.fill !== 'none');
      const scale = 12 / text.textSize(), width = 358, height = 334, center = tally.center();
      const phone = (svg: string) => svg.replace(/width="[^"]*"/, `width="${width}"`).replace(/height="[^"]*"/, `height="${height}"`)
        .replace(/viewBox="[^"]*"/, `viewBox="${(center[0] - width / scale / 2) * 1000} ${(-center[1] - height / scale / 2) * 1000} ${width / scale * 1000} ${height / scale * 1000}"`);
      for (const crop of [(svg: string) => svg, phone]) for (const child of tally.children)
        assert.ok(await contribution(scene, child, crop) > 0, 'each tally part supplies native pixels at desktop and readable phone scale');
      // Keep all 53 actual construction strokes, rather than granting the group credit from its label alone.
      for (const mark of marks[0]!.children) assert.ok(await contribution(scene, mark, svg => svg) > 0);
      const paper = new Rectangle({width: text.width() + .12, height: text.height() + .08, fill: scene.colors.paper, stroke: 'none'}).moveTo(text.center());
      paper.role = 'backing';
      const former = new Group(leader!.copy(), dot!.copy(), paper, text.copy());
      const counterfactual = {frame: scene.frame, colors: scene.colors, mobjects: scene.mobjects.map(part => part === tally ? former : part)};
      for (const crop of [(svg: string) => svg, phone]) {
        assert.equal(await contribution(counterfactual, paper, crop), 0, 'the former paper rectangle is actually unused');
        await assert.rejects(async () => {
          for (const child of former.children) assert.ok(await contribution(counterfactual, child, crop) > 0, 'every named tally part must contribute');
        }, /every named tally part must contribute/, 'the former four-part tally fails the same contribution obligation');
      }
      // Removing a drawable row changes Create's stagger, even though its total time and resting ink remain fixed.
      const repaired = tally.copy(), legacy = former.copy(), repairedPoints = points(repaired), legacyPoints = points(legacy);
      const fresh = new Create(repaired, {runTime: .6, lagRatio: .15}), old = new Create(legacy, {runTime: .6, lagRatio: .15});
      sampleAnimation(fresh, .5); sampleAnimation(old, .5);
      assert.notDeepEqual(drawing(repaired.children[2]!).map(part => part.style.drawFraction), drawing(legacy.children[3]!).map(part => part.style.drawFraction), 'the word’s intermediate timing is explicitly allowed to change');
      sampleAnimation(fresh, 1); sampleAnimation(old, 1);
      assert.deepEqual(points(repaired), repairedPoints); assert.deepEqual(points(legacy), legacyPoints);
      assert.ok(drawing(repaired).every(part => part.style.drawFraction === 1));
      assert.ok(drawing(legacy).every(part => part.style.drawFraction === 1));
      checked.push(scenario.values.hand!);
    }}).run();
    assert.equal(creates, 1);
  }
  assert.deepEqual(checked, ['first', 'second']);
});


test('rope twists avoid filled markers after consuming every pressure, including crossing and round-cap contacts', async () => {
  const dot: Pt[] = [[-.1, -.1], [.1, -.1], [.1, .1], [-.1, .1]];
  const lines: Pt[][] = [
    [[-.3, 0], [.3, 0]], // another chart stroke is never filtered as a twist
    [[-.05, 0], [.05, 0]], // wholly under the marker
    [[-.3, -.3], [.3, .3]], // crosses it with both endpoints outside
    [[-.3, .114], [.3, .114]], // round stroke reaches its top edge
    [[-.3, .14], [.3, .14]], // separated from its actual boundary
    [[.117, .117], [.3, .3]], // outside the rounded corner, despite overlapping coordinate ranges
    [[.11, .11], [.3, .3]], // round cap touches the corner
    [[-.3, -.14], [-.15, -.14]],
  ];
  const pressure = [.8, 1.1, 1, .9, 1.2, 1, .8, 1.2, 1.1, .9], oldCount = {pencil: 10, pressure: 2}, newCount = {...oldCount};
  const former = drawInked(lines, [dot], pressure, oldCount), actual = drawInked(lines, [dot], pressure, newCount, 1);
  assert.deepEqual(newCount, oldCount); assert.equal(newCount.pressure, 2 + lines.length);
  assert.equal(actual.children.length, former.children.length, 'empty styled slots preserve every following marker and stroke index');
  const omitted = actual.children.slice(0, -1).flatMap((part, index) => part.hasPoints() ? [] : [index]);
  assert.deepEqual(omitted, [1, 2, 3, 6]);
  for (const [index, part] of actual.children.entries()) {
    assert.deepEqual({...part.style}, {...former.children[index]!.style}, 'pressure and every stroke style remain fixed');
    if (part.hasPoints()) assert.deepEqual(points(part), points(former.children[index]!));
  }
  const native = new NativeScene({async frame() {}}), picture = {frame: native.frame, colors: {...native.colors, paper: '#faf6ec'}, mobjects: [actual]};
  for (const part of actual.children.filter(part => part.hasPoints())) assert.ok(await contribution(picture, part, svg => svg) > 0);
  const legacy = {...picture, mobjects: [former]};
  assert.equal(await contribution(legacy, former.children[1]!, svg => svg), 0, 'a former contained twist has no pixels outside the filled dot');
  await assert.rejects(async () => {
    for (const part of former.children) assert.ok(await contribution(legacy, part, svg => svg) > 0, 'every retained twist must paint');
  }, /every retained twist must paint/);
  assert.ok(await contribution(legacy, former.children[2]!, svg => svg) > 0, 'omitting a crossing twist intentionally removes visible edge pixels too');
});

test('both actual plates keep all four marker polygons and the 69 clear rope twists', async () => {
  const project = await loadProject(PenAndPencil, import.meta.dirname);
  const checked: string[] = [];
  for (const scenario of project.scenarios) await new scenario.Scene({skipUntil: Infinity, async frame() {}, async stepEnd(scene, step) {
    if (step.name !== 'plate') return;
    const markers = (part: Mobject | undefined) => part?.family().filter((child): child is VMobject => child instanceof VMobject && child.style.fill !== 'none' && child.style.fillOpacity === 1 && child.closed.every(Boolean)) ?? [];
    const inks = scene.familyMembers().filter((part): part is Group => part instanceof Group && part.children.some(child => child instanceof VMobject && !child.hasPoints()) &&
      markers(part.children.at(-1)).reduce((count, child) => count + child.subpaths.length, 0) === 4);
    assert.equal(inks.length, 1, 'one chart group retains its styled empty slots before the four filled markers');
    const ink = inks[0]!, dots = ink.children.at(-1)!, filled = markers(dots), twists = ink.children.slice(-76, -1);
    assert.equal(twists.length, 75); assert.equal(twists.filter(part => !part.hasPoints()).length, 6);
    const clear = twists.filter(part => part.hasPoints()); assert.equal(clear.length, 69);
    const construction = scene.familyMembers().find(part => part.key === 'construction:marks')!;
    assert.equal(construction.children.length, 53);
    assert.equal(filled.length, 4); assert.ok(filled.every(marker => marker.closed.every(Boolean) && marker.style.opacity > .99));
    for (let i = 0; i < 4; i++) assert.deepEqual([...filled[i]!.subpaths[0]!], [...(construction.children[i * 13 + 10] as VMobject).subpaths[0]!], 'the actual filled marker follows the same unchanged construction points');
    for (const twist of clear) assert.ok(await contribution(scene, twist, svg => svg) > 0, 'each retained actual twist contributes at the native 1280px stage');
    for (const marker of filled) assert.ok(await contribution(scene, marker, svg => svg) > 0, 'each of the four actual opaque markers retains native pixels');
    checked.push(scenario.values.hand!);
  }}).run();
  assert.deepEqual(checked, ['first', 'second']);
});

test('resetting at Midnight drops only the inherited error, on the actual outlines', async () => {
  let checked = 0;
  await loadProject(PenAndPencil, import.meta.dirname, { atRest(scene, step) {
    if (step.name !== 'freehand') return;
    for (const id of ['rail-chain', 'rail-reset']) {
      const [marks, ink] = scene.find(id)!.children;
      assert.ok(marks instanceof VMobject && ink instanceof VMobject);
      // Rail, then period, string, ring and event per period.
      const distances = [1, 5, 9, 13].map(i => {
        const a = marks.subpaths[i]!, b = ink.subpaths[i]!;
        return Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!);
      });
      assert.ok(distances[0]! > 0.001);
      for (const d of distances.slice(1)) assert.ok(Math.abs(d - (id === 'rail-reset' ? 0 : distances[0]!)) < 1e-5);
    }
    checked++;
  } });
  assert.equal(checked, 2);
});
