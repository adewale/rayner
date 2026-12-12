import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadProject, sampleAnimation } from '../../../explain/testing.ts';
import PenAndPencil from './scene.ts';
import { Create, Group, Rectangle, Text, toSvgString } from '../../../src/index.ts';
import { renderAsync } from '@resvg/resvg-js';
import type { Scene, VMobject, Mobject } from '../../../src/index.ts';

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
