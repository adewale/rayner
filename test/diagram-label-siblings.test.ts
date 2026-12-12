// Canonical ER companions are separate captured parts, not arbitrary preceding paper.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Scene, Rectangle, Text, VMobject} from '../src/index.ts';
import type {Box, Style} from '../src/index.ts';
import {Diagram} from '../explain/diagrams.ts';
import {labelOf} from '../explain/labels.ts';
import {loadFonts} from '../explain/testing.ts';
import type {DiagramSnapshot, SnapshotPart, SnapshotShape} from '../explain/diagram-snapshot.ts';
import {fixedSnapshot} from './lib/random-snapshot.ts';

await loadFonts();
const paper = '#ffffff', ink = '#111111', id = 'rel:A-B#0', wordId = 'rel-label:A-B#0', bgId = wordId + ':bg';
const word = new Text('route_id', {fontSize: .3, color: ink}).moveTo([20, -10]);
const glyphs = word.family().filter((part): part is VMobject => part instanceof VMobject && part.hasPoints());
const boxes = glyphs.map(glyph => glyph.box()!);
const glyphBounds: Box = [Math.min(...boxes.map(box => box[0])), Math.min(...boxes.map(box => box[1])),
  Math.max(...boxes.map(box => box[2])), Math.max(...boxes.map(box => box[3]))];
const glyphHeight = glyphBounds[3] - glyphBounds[1], glyphCenter: [number, number] = [(glyphBounds[0] + glyphBounds[2]) / 2, (glyphBounds[1] + glyphBounds[3]) / 2];
const letters: SnapshotShape = {text: 'route_id', fontSize: .3, style: {fill: ink, stroke: 'none'},
  subpaths: glyphs.flatMap(part => part.subpaths.map(path => [...path])), closed: glyphs.flatMap(part => [...part.closed])};
const shape = (part: VMobject): SnapshotShape => ({subpaths: part.subpaths.map(path => [...path]), closed: [...part.closed], style: {...part.style}});
const plate = (margin = .025, style: Style = {}) => new Rectangle({width: glyphBounds[2] - glyphBounds[0] + margin * 2, height: glyphHeight + margin * 2,
  fill: paper, stroke: '#dddddd', strokeWidth: .008, cornerRadius: .005, ...style}).moveTo(glyphCenter);
function source(margin = .025): DiagramSnapshot {
  const relation: SnapshotPart = {id, role: 'relationship', kind: 'connector', from: 'A', to: 'B',
    shapes: [shape(new VMobject({stroke: ink, strokeWidth: .025, fill: 'none'}).startNewPath([18, -10]).addLineTo([22, -10]))]};
  return fixedSnapshot({source: 'erDiagram\n A ||--o{ B : "route_id"'}, [relation,
    {id: bgId, role: 'chrome', kind: 'shape', shapes: [shape(plate(margin))]},
    {id: wordId, role: 'label', kind: 'text', owner: id, shapes: [structuredClone(letters)]}],
  {family: 'er', width: 4000, height: 2000, palette: {paper, ink, accent: '#cc3300', muted: '#777777'}});
}
function make(snapshot: DiagramSnapshot) {
  const scene = new Scene({skipUntil: Infinity, async frame() {}}), diagram = new Diagram(scene, snapshot.spec, snapshot, {box: [-8, -4.5, 8, 4.5]});
  const background = diagram.parts.get(bgId)?.mob;
  const label = diagram.parts.get(wordId)?.mob;
  return {scene, diagram, background, label};
}
const close = (a: number, b: number) => Math.abs(a - b) < 1e-5;
function fullGap(bounds: Box, glyphBounds: Box, scale: number) {
  const margin = .3 * .6 * scale;
  assert.ok(close(bounds[0], glyphBounds[0] - margin) && close(bounds[1], glyphBounds[1] - margin) &&
    close(bounds[2], glyphBounds[2] + margin) && close(bounds[3], glyphBounds[3] + margin), 'the original full gap is retained exactly');
}

test('an exact adjacent ER companion keeps the full gap below its captured border and preserves identities through fitting, marking and movement', async () => {
  const snapshot = source(), frozen = structuredClone(snapshot), {scene, diagram: d, background, label} = make(snapshot);
  assert.ok(background && label);
  assert.equal(background.children.length, 2); assert.equal(label.children.length, 1);
  const generated = background.children[0]!, captured = background.children[1]!, text = label.children[0]!;
  assert.ok(generated instanceof Rectangle);
  assert.deepEqual(d.shapes(bgId), [captured]); assert.deepEqual(d.labels(wordId), [text]);
  assert.equal(labelOf(text)?.text, 'route_id');
  const scale = text.height() / glyphHeight; fullGap(generated.box()!, text.box()!, scale);
  assert.deepEqual(snapshot, frozen, 'the captured source and its owner fields remain byte-for-byte data');
  assert.deepEqual(d.root.clipBox, [-8, -4.5, 8, 4.5]);
  for (const part of [generated, captured, text]) {
    const b = part.box()!, clip = d.root.clipBox!;
    assert.ok(b[0] >= clip[0] && b[1] >= clip[1] && b[2] <= clip[2] && b[3] <= clip[3], 'the common fit, not a skipped final viewport, holds every paint member');
  }
  await d.build('frame'); await d.reveal([id]);
  const family = d.get(id).family(); assert.ok(family.includes(background) && family.includes(label));
  const picture = d.picture({[id]: '#ff0000'}), copiedBackground = picture.family().find(part => part.key === bgId)!;
  assert.equal(copiedBackground.children[0]!.style.fill, paper);
  assert.equal(copiedBackground.children[1]!.style.fill, paper);
  assert.equal(copiedBackground.children[1]!.style.stroke, '#dddddd', 'marking a relation cannot recolor its captured label paper');
  const dimmed = d.picture({}, {dim: []}), faded = dimmed.family().find(part => part.key === bgId)!;
  assert.ok(faded.children[0]!.style.opacity < generated.style.opacity);
  assert.equal(faded.children[0]!.style.opacity, faded.children[1]!.style.opacity);
  const original = generated.box()!;
  await d.enlarge([id], {zoom: 1.5});
  assert.equal(background.children[0], generated); assert.equal(background.children[1], captured);
  assert.equal(label.children[0], text); fullGap(generated.box()!, text.box()!, text.height() / glyphHeight);
  await d.enlarge('all'); assert.ok(generated.box()!.every((value, i) => close(value, original[i]!)));
  scene.remove(d.root);
});

test('a certified sibling covering the entire requested gap reuses only that captured paper', () => {
  const {diagram, background, label} = make(source(.3));
  assert.ok(background && label);
  assert.equal(background.children.length, 1); assert.equal(label.children.length, 1);
  assert.deepEqual(diagram.shapes(bgId), background.children);
  assert.equal(diagram.get(id).family().filter(part => part instanceof Rectangle).length, 0);
});

test('uncertified sibling identities, paint, marker semantics and real glyph strokes retain the ordinary full gap', () => {
  const variants: {name: string; change: (snapshot: DiagramSnapshot) => void}[] = [];
  const add = (name: string, change: (snapshot: DiagramSnapshot) => void) => variants.push({name, change});
  const bg = (s: DiagramSnapshot) => s.parts.find(part => part.id === bgId)!;
  const label = (s: DiagramSnapshot) => s.parts.find(part => part.id === wordId)!;
  add('other diagram family', s => {s.family = 'state'; bg(s).owner = id;});
  add('nonadjacent background', s => s.parts.splice(2, 0, {id: 'intervening', role: 'chrome', kind: 'shape', shapes: [shape(plate())]}));
  add('arbitrary sibling key', s => {const part = bg(s); part.id = 'some-paper'; part.owner = id;});
  add('background owner mismatch', s => {s.parts.unshift({...s.parts[0]!, id: 'rel:other'}); bg(s).owner = 'rel:other';});
  add('label owner mismatch', s => {s.parts.unshift({...s.parts[0]!, id: 'rel:other'}); label(s).owner = 'rel:other';});
  add('background role mismatch', s => {bg(s).role = 'node';});
  add('background kind mismatch', s => {bg(s).kind = 'group';});
  add('label role mismatch', s => {label(s).role = 'edge-label';});
  add('label kind mismatch', s => {label(s).kind = 'group';});
  add('owner role mismatch', s => {s.parts[0]!.role = 'edge';});
  add('owner kind mismatch', s => {s.parts[0]!.kind = 'shape';});
  add('background marker', s => {bg(s).markerCarrier = true;});
  add('label marker', s => {label(s).markerCarrier = true;});
  add('relationship marker', s => {s.parts[0]!.markerCarrier = true;});
  add('background has route semantics', s => {bg(s).route = [[18, -10], [22, -10]];});
  add('background has endpoint semantics', s => {bg(s).from = 'A'; bg(s).to = 'B';});
  add('background has empty endpoint fields', s => {bg(s).from = '';});
  add('label has route semantics', s => {label(s).route = [[18, -10], [22, -10]];});
  add('label has endpoint semantics', s => {label(s).from = 'A'; label(s).to = 'B';});
  add('extra captured background', s => bg(s).shapes.push(shape(plate(.04))));
  add('extra captured label paint', s => label(s).shapes.unshift(shape(new VMobject({stroke: ink, fill: 'none'}).startNewPath([18, -10]).addLineTo([22, -10]))));
  add('second word', s => label(s).shapes.push(structuredClone(letters)));
  add('no captured border', s => {bg(s).shapes[0]!.style.stroke = 'none';});
  add('translucent background', s => {bg(s).shapes[0]!.style.opacity = .9;});
  add('translucent fill', s => {bg(s).shapes[0]!.style.fillOpacity = .9;});
  add('non-paper fill', s => {bg(s).shapes[0]!.style.fill = '#ff0000';});
  add('actual glyph stroke reaches border', s => {Object.assign(label(s).shapes[0]!.style, {stroke: ink, strokeWidth: .09});});
  add('background stroke reaches glyphs', s => {bg(s).shapes[0]!.style.strokeWidth = .09;});
  add('partly drawn captured plate', s => {bg(s).shapes[0]!.style.drawFraction = .5;});
  add('hole in glyph protection', s => {
    const outer = plate(), hole = new Rectangle({width: .05, height: .05}).moveTo(glyphCenter);
    outer.subpaths.push(...hole.subpaths); outer.closed.push(...hole.closed); outer.setStyle({fillRule: 'evenodd'}); bg(s).shapes = [shape(outer)];
  });
  for (const variant of variants) {
    const snapshot = source(); variant.change(snapshot);
    const {diagram, label: owned} = make(snapshot); assert.ok(owned, variant.name);
    const generated = owned.children.find(part => part instanceof Rectangle);
    assert.ok(generated, `${variant.name}: keep the ordinary before-word fallback`);
    const text = owned.children.find(part => labelOf(part))!;
    fullGap(generated.box()!, text.box()!, text.height() / glyphHeight);
    const gaps = [...diagram.parts.values()].flatMap(part => part.mob.children).filter(part => part instanceof Rectangle);
    assert.equal(gaps.length, owned.children.filter(part => labelOf(part)).length, `${variant.name}: every logical word keeps its fallback`);
  }
  assert.equal(variants.length, 30);
});
