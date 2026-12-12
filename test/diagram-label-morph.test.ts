import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { renderAsync } from '@resvg/resvg-js';
import { Scene, Rectangle, toSvgString } from '../src/index.ts';
import type { Mobject } from '../src/index.ts';
import { MotionSink, analyzeMotion, mobjectId } from '../src/internal.ts';
import { mergeLeaves } from '../src/mobject.ts';
import { Diagram } from '../explain/diagrams.ts';
import { ImportedLabel } from '../explain/labels.ts';
import { bindSnapshots } from '../explain/internal.ts';
import { diagramKey } from '../explain/diagram-snapshot.ts';
import type { DiagramSnapshot } from '../explain/diagram-snapshot.ts';
import { loadFonts } from '../explain/testing.ts';

await loadFonts();
const snapshot = (file: string): DiagramSnapshot => JSON.parse(readFileSync(new URL(`../scenes/explainers/agentic-mermaid/scene.snapshots/${file}.json`, import.meta.url), 'utf8'));
const good = snapshot('b1c244d658194a5a'), swapped = snapshot('18ca5a631cc7d473');
const keys = ['edge-label:A->B#0', 'edge-label:A->C#0'];
const box: [number, number, number, number] = [-8, -4.5, 8, 4.5];
const shown = (source: DiagramSnapshot) => {
  const scene = new Scene({ async frame() {} });
  const diagram = new Diagram(scene, source.spec, source, { box }, true);
  scene.add(diagram.root);
  return { scene, diagram };
};
const label = (root: Mobject) => root.children.filter((part): part is ImportedLabel => part instanceof ImportedLabel);

for (const [name, before, after] of [['yes to no', good, swapped], ['no to yes', swapped, good]] as const) test(`diagram morph ${name} preserves merged label identity through conditional paper in both branches and adopts the unchanged real endpoint`, async () => {
  const frozen = JSON.stringify([before, after]);
  const start = shown(before), finish = shown(after);
  const counts = (d: Diagram) => keys.map(key => d.get(key).children.filter(part => part instanceof Rectangle).length);
  assert.deepEqual(counts(start.diagram), name === 'yes to no' ? [1, 0] : [0, 1]);
  assert.deepEqual(counts(finish.diagram), name === 'yes to no' ? [0, 1] : [1, 0]);
  const expectedStart = toSvgString(start.scene, { width: 640 }), expectedFinish = toSvgString(finish.scene, { width: 640 });
  const native: string[] = [], copied: string[] = [], endpoints: string[] = [];
  const hidden: { at: number; svg: string }[] = [];
  const motion = new MotionSink();
  let recording = false, samples = 0;
  const capture = async (scene: Scene) => {
    await motion.frame(scene);
    for (const key of keys) {
      const owners = scene.familyMembers().filter(part => part.key === key);
      assert.equal(owners.length, 1, `${key}: one semantic wrapper`);
      const labels = label(owners[0]!);
      assert.equal(labels.length, 1, `${key}: exactly one ImportedLabel, never an inset masquerading as lettering`);
      assert.equal(labels[0]![mergeLeaves], true);
      assert.ok(motion.last!.has(mobjectId(labels[0]!)), `${key}: the painted word is sampled as one merged unit`);
      assert.ok(labels[0]!.children.every(glyph => !motion.last!.has(mobjectId(glyph))), `${key}: no bare glyph identity escapes its word`);
      samples++;
    }
    const at = native.length;
    native.push(toSvgString(scene, { width: 640 }));
    if ([0, 8, 15, 23, 30, 31].includes(at)) for (const key of keys) {
      const word = label(scene.familyMembers().find(part => part.key === key)!)[0]!;
      const opacity = word.family().map(part => [part, part.style.opacity] as const);
      for (const [part] of opacity) part.setStyle({ opacity: 0 }, false);
      hidden.push({ at, svg: toSvgString(scene, { width: 640 }) });
      for (const [part, alpha] of opacity) part.setStyle({ opacity: alpha }, false);
    }
    const roots = scene.mobjects.map(part => part.copy());
    for (const key of keys) {
      const owners = roots.flatMap(part => part.family()).filter(part => part.key === key);
      assert.equal(owners.length, 1, `${key}: copies retain one semantic wrapper`);
      const words = label(owners[0]!);
      assert.equal(words.length, 1, `${key}: copies retain the imported word slot`);
      assert.equal(words[0]![mergeLeaves], true, `${key}: copies retain merged word provenance`);
    }
    copied.push(toSvgString({ colors: scene.colors, frame: scene.frame, mobjects: roots }, { width: 640 }));
  };
  class Morph extends Scene {
    override async construct() {
      const d = new Diagram(this, before.spec, before, { box });
      await this.step('built'); await d.build('all');
      assert.ok(toSvgString(this, { width: 640 }) === expectedStart, 'the built source retains its resting SVG');
      await this.step('morph'); recording = true; await capture(this);
      const retained = d.root;
      await d.morph(after.spec, { runTime: 1 });
      endpoints.push(toSvgString({ colors: this.colors, frame: this.frame, mobjects: [retained] }, { width: 640 }));
      await capture(this); recording = false;
      assert.ok(toSvgString(this, { width: 640 }) === expectedFinish, 'takeover adopts the real target without a dormant paper slot');
      assert.deepEqual(counts(d), counts(finish.diagram));
      for (const key of keys) assert.equal(label(d.get(key))[0]!.text, label(finish.diagram.get(key))[0]!.text);
    }
  }
  const Bound = bindSnapshots(Morph, { [diagramKey(before.spec)]: before, [diagramKey(after.spec)]: after });
  await new Bound({ async frame(scene) { if (recording) await capture(scene); } }).run();
  assert.equal(native.length, 32);
  assert.equal(samples, 64, 'both semantic labels are checked on every frame');
  assert.ok(native.every((svg, i) => svg === copied[i]), 'copied transient families retain paint, word ownership and merge flags');
  assert.deepEqual(analyzeMotion(motion), [], 'the detector remains strict; correct semantic pairing needs no cut waiver');
  const pixels: Buffer[] = [];
  for (const svg of native) { const image = await renderAsync(svg, { font: { loadSystemFonts: false } }); pixels.push(image.pixels); }
  assert.ok(!pixels[0]!.equals(pixels.at(-1)!), 'the two branch words actually change during the morph');
  assert.equal(endpoints.length, 1);
  const ended = await renderAsync(endpoints[0]!, { font: { loadSystemFonts: false } });
  assert.ok(ended.pixels.equals(pixels.at(-1)!), 'the finished interpolated tree and the adopted target paint identically');
  assert.equal(hidden.length, 12, 'both words have independent native removal controls at six selected interpolation/adoption samples');
  for (const sample of hidden) {
    const image = await renderAsync(sample.svg, { font: { loadSystemFonts: false } });
    assert.ok(!pixels[sample.at]!.equals(image.pixels), 'the actual word contributes native ink throughout the transition');
  }
  assert.ok(JSON.stringify([before, after]) === frozen, 'captured snapshots and their provenance stay unchanged');
});
