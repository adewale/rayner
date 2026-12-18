import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diagramOf, loadSnapshots, loadProject, loadFonts } from '../../../explain/testing.ts';
import { Diagram } from '../../../explain/drawing.ts';
import type { DiagramSnapshot } from '../../../explain/drawing.ts';
import { Scene, Text, VMobject, toSvgString } from '../../../src/index.ts';
import { renderAsync } from '@resvg/resvg-js';
import { readFile } from 'node:fs/promises';
import PgPage from './scene.ts';

const store = await loadSnapshots('scenes/explainers/pg-page');

test('row and comparison legends fit inside the picture for every column', async () => {
  const project = await loadProject(PgPage, import.meta.dirname);
  for (const scenario of project.scenarios) {
    await new scenario.Scene({
      skipUntil: Infinity,
      async frame() {},
      async stepEnd(scene, step) {
        if (step.name !== 'row' && step.name !== 'swap') return;
        const labels = scene.familyMembers().filter((m): m is Text => m instanceof Text && /^(header|padding|values?),/.test(m.text));
        assert.equal(labels.length, step.name === 'row' ? 3 : 6);
        const [left, bottom, right, top] = scene.frame.box()!;
        for (const label of labels) {
          const [x0, y0, x1, y1] = label.box()!;
          assert.ok(x0 >= left && x1 <= right && y0 >= bottom && y1 <= top, `${scenario.values.column}/${step.name} clips ${label.text}`);
        }
      },
    }).run();
  }
});

const pie = (text: string): DiagramSnapshot => {
  const matches = Object.values(store).filter((x) => x.family === 'pie' && x.spec.source.includes(text));
  assert.equal(matches.length, 1, `one current pinned pie with ${text}`);
  return matches[0]!;
};

// ---------------------------------------------------------------- pie words (explain/diagrams.ts)

test('a pie chart names its slices by name, bytes and share, says their labels with them, and leaves none blank', async () => {
  const seen = (await diagramOf(pie('"Row data" : 904\n'))).describe();
  assert.equal(seen.what, 'Pie chart “One page of int4 rows”: 6 slices');
  assert.equal(seen.blank, undefined);
  assert.deepEqual(
    seen.parts.map((p) => p.name),
    [
      'Row data: 904 (11.0%)',
      'Tuple headers: 5198 (63.5%)',
      'Alignment padding: 1130 (13.8%)',
      'Line pointers: 904 (11.0%)',
      'Page header: 24 (0.3%)',
      'Free space: 32 (0.4%)',
    ],
  );
});

test('a pie slice without showData is named by its share alone', async () => {
  // The same snapshot with the legend lines a chart without showData draws, "Name (share)".
  const s: DiagramSnapshot = structuredClone(pie('"Row data" : 904\n'));
  for (const p of s.parts)
    if (p.id.startsWith('legend-label:'))
      for (const shape of p.shapes) if (shape.text) shape.text = shape.text.replace(/ \[\d+\]/, '');
  const seen = (await diagramOf(s)).describe();
  assert.equal(seen.parts[0]!.name, 'Row data: 11.0%');
  assert.equal(seen.blank, undefined);
});


const oldIndex = JSON.parse(await readFile(new URL('./fixtures/wide-pie-separators/index.json', import.meta.url), 'utf8')) as {diagrams: Record<string,string>};
const legacy = await Promise.all(Object.values(oldIndex.diagrams).map(async name =>
  JSON.parse(await readFile(new URL('./fixtures/wide-pie-separators/' + name, import.meta.url), 'utf8')) as DiagramSnapshot));

test('quarter-pixel pie separators preserve every captured slice area, exact values, labels and original wide-border inputs', () => {
  assert.equal(Object.keys(store).length, 3); assert.equal(legacy.length, 3);
  for (const current of Object.values(store)) {
    const original = legacy.filter(old => old.spec.source === current.spec.source.replace(/^    pieStrokeWidth: 0\.25px\n/m, ''));
    assert.equal(original.length, 1, 'the legacy capture is selected by its actual complete spec');
    assert.equal(current.spec.style, original[0]!.spec.style);
    const slices = current.parts.filter(part => part.id.startsWith('slice:'));
    assert.equal(slices.length, 6);
    for (const slice of slices) {
      const before = original[0]!.parts.find(part => part.id === slice.id)!;
      const filled = slice.shapes.filter(shape => shape.style.fill !== 'none');
      const oldFilled = before.shapes.filter(shape => shape.style.fill !== 'none');
      assert.equal(filled.length, 1); assert.equal(oldFilled.length, 1);
      assert.deepEqual(filled[0]!.subpaths, oldFilled[0]!.subpaths, `${slice.id}: every filled curve, endpoint and therefore area is unchanged`);
      assert.deepEqual(filled[0]!.closed, oldFilled[0]!.closed);
      assert.equal(filled[0]!.style.fill, oldFilled[0]!.style.fill);
      const borders = slice.shapes.filter(shape => shape.style.stroke !== 'none');
      assert.equal(borders.length, 1); assert.ok(borders[0]!.style.strokeWidth! < before.shapes.find(shape => shape.style.stroke !== 'none')!.style.strokeWidth!);
    }
    assert.deepEqual(current.parts.filter(part => part.shapes.some(shape => shape.text != null)), original[0]!.parts.filter(part => part.shapes.some(shape => shape.text != null)), 'captured title, percentages and legend lettering remain exact');
  }
});

async function wedgeRecordContributes(scene: Scene, key: string, width: number, background?: string) {
  const owner = scene.familyMembers().find(part => part.key === key);
  assert.ok(owner, `${key} exists`);
  const fills = owner.family().filter((part): part is VMobject => part instanceof VMobject && part.subpaths.length > 0 && part.style.fill !== 'none');
  assert.equal(fills.length, 1, 'a slice has one independently removable filled record');
  const fill = fills[0]!, opacity = fill.style.opacity, actual = toSvgString(scene, {width, background});
  let absent: string;
  try {fill.setStyle({opacity: 0}, false); absent = toSvgString(scene, {width, background});}
  finally {fill.setStyle({opacity}, false);}
  const [a, b] = await Promise.all([renderAsync(actual, {font:{loadSystemFonts:false}}), renderAsync(absent, {font:{loadSystemFonts:false}})]);
  const shown = a.pixels, removed = b.pixels;
  return !shown.equals(removed);
}

test('all three actual full fills and marked why wedge records contribute at desktop raster widths', async () => {
  const project = await loadProject(PgPage, import.meta.dirname);
  assert.deepEqual(project.scenarios.map(s => s.values.column), ['int4','int8','int4-text']);
  let checked = 0;
  for (const scenario of project.scenarios) await new scenario.Scene({skipUntil:Infinity, async frame(){}, async stepEnd(scene, step){
    if (!['full','why'].includes(step.name)) return;
    for (const width of [848,1280]) for (const key of ['slice:Page header','slice:Free space']) {
      const owner = scene.familyMembers().find(part => part.key === key)!;
      const filled = owner.family().find(part => part instanceof VMobject && part.subpaths.length && part.style.fill !== 'none')!;
      if (step.name === 'full') assert.equal(filled.style.stroke, 'none', 'full-page comparison removes only the exact data fill');
      // Why intentionally adds an orange outline to the Free-space fill record;
      // that complete marked object, including its own outline, is the subject.
      if (step.name === 'why' && key === 'slice:Free space') assert.notEqual(filled.style.stroke, 'none');
      assert.equal(await wedgeRecordContributes(scene, key, width), true, `${scenario.values.column}/${step.name}/${width}/${key} contributes its own native pixels`); checked++;
    }
  }}).run();
  assert.equal(checked, 24);
});

test('original wide rough separators hide both tiny full-page fills at the real desktop raster width', async () => {
  await loadFonts(); let checked = 0;
  for (const snapshot of legacy) {
    const scene = new Scene({async frame(){}}), diagram = new Diagram(scene, snapshot.spec, snapshot, {box:[-7.55,-4.25,7.55,3]});
    await diagram.reveal('rest');
    for (const key of ['slice:Page header','slice:Free space']) {
      assert.equal(await wedgeRecordContributes(scene, key, 848, snapshot.palette.paper), false, `${snapshot.spec.source.split('title ')[1]!.split('\n')[0]}/${key} reproduces the original obstruction`); checked++;
    }
  }
  assert.equal(checked, 6);
});
