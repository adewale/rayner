// The constructor may reuse real captured paper, but never a box that only appears to protect text.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Scene, Rectangle, Text, VMobject} from '../src/index.ts';
import type {Mobject, Box} from '../src/index.ts';
import {Diagram} from '../explain/diagrams.ts';
import {labelOf} from '../explain/labels.ts';
import {loadFonts} from '../explain/testing.ts';
import type {DiagramSnapshot, SnapshotShape, SnapshotPart} from '../explain/diagram-snapshot.ts';
import {fixedSnapshot} from './lib/random-snapshot.ts';

await loadFonts();
const paper = '#ffffff', ink = '#111111';
const spec = {source: 'graph LR\nA -->|SHA-256| B'};
const label = new Text('SHA-256', {fontSize: .3, color: ink}).moveTo([2, -1]);
const glyphs = label.family().filter((part): part is VMobject => part instanceof VMobject && part.hasPoints());
const labelShape: SnapshotShape = {text: 'SHA-256', fontSize: .3, style: {fill: ink, stroke: 'none'},
  subpaths: glyphs.flatMap(part => part.subpaths.map(path => [...path])), closed: glyphs.flatMap(part => [...part.closed])};
const bounds = label.box()!, gap = .3 * .6;
const wanted: Box = [bounds[0] - gap, bounds[1] - gap, bounds[2] + gap, bounds[3] + gap];
const shape = (m: VMobject): SnapshotShape => ({subpaths: m.subpaths.map(path => [...path]), closed: [...m.closed], style: {...m.style}});
const rectangle = (extra = .1, rounded = 0) => new Rectangle({width: wanted[2] - wanted[0] + 2 * extra,
  height: wanted[3] - wanted[1] + 2 * extra, cornerRadius: rounded, fill: paper, stroke: 'none'}).moveTo(label.center());
function snapshot(before: SnapshotShape[], after: SnapshotShape[] = [], owner = 'edge:A->B#0', carrier = false): DiagramSnapshot {
  const edge: SnapshotPart = {id: 'edge:A->B#0', role: 'edge', kind: 'connector', from: 'A', to: 'B',
    shapes: [shape(new VMobject({stroke: ink, strokeWidth: .035, fill: 'none'}).startNewPath([.3, -1]).addLineTo([3.7, -1]))]};
  const parts: SnapshotPart[] = [edge];
  if (owner !== edge.id) parts.push({...edge, id: owner});
  parts.push({id: 'edge-label:A->B#0', owner, role: 'edge-label', kind: 'group', ...(carrier ? {markerCarrier: true as const} : {}),
    shapes: [...before, labelShape, ...after]});
  return fixedSnapshot(spec, parts, {palette: {paper, ink, accent: '#cc3300', muted: '#777777'}});
}
function make(s: DiagramSnapshot) {
  const scene = new Scene({skipUntil: Infinity, async frame() {}}), d = new Diagram(scene, s.spec, s);
  const owned = d.parts.get('edge-label:A->B#0')!.mob;
  const captured = s.parts.find(part => part.id === owned.key)!.shapes.length;
  return {scene, d, owned, synthetic: owned.children.length - captured};
}

test('captured rectangle and genuinely covering curved paper retain every source shape without another plate', () => {
  const rounded = rectangle(.1, .2);
  const inset = new Rectangle({width: wanted[2] - wanted[0] - .08, height: wanted[3] - wanted[1] - .08,
    fill: paper, stroke: '#dddddd', strokeWidth: .02, cornerRadius: .04}).moveTo(label.center());
  for (const before of [[shape(rectangle())], [shape(rounded)], [shape(rounded), shape(inset)]]) {
    const s = snapshot(before), frozen = structuredClone(s), {d, owned, synthetic} = make(s);
    assert.equal(synthetic, 0);
    assert.equal(owned.children.length, before.length + 1);
    assert.equal(d.shapes(owned.key!).length, before.length, 'all captured paper and border shapes remain owned');
    assert.deepEqual(s, frozen, 'constructing a diagram never edits its captured snapshot');
  }
});

test('an insufficient base keeps the entire new gap below only the certified bordered-paper suffix', () => {
  const base = shape(rectangle(-.03));
  const border = shape(new Rectangle({width: wanted[2] - wanted[0] - .08, height: wanted[3] - wanted[1] - .08,
    fill: paper, stroke: '#dddddd', strokeWidth: .02, cornerRadius: .04}).moveTo(label.center()));
  const {owned, synthetic} = make(snapshot([base, border]));
  assert.equal(synthetic, 1, 'the insufficient base cannot replace the requested full gap');
  assert.equal(owned.children.length, 4);
  assert.equal(owned.children[0]!.style.stroke, 'none', 'the captured base still paints first');
  assert.ok(owned.children[1] instanceof Rectangle, 'the full gap is above the base');
  assert.equal(owned.children[2]!.style.stroke, '#dddddd', 'the authentic captured border is above the gap');
  assert.equal(labelOf(owned.children[3]!)?.text, 'SHA-256');
  const foreign = snapshot([]);
  foreign.parts.unshift({id: 'foreign-paper', role: 'node', kind: 'shape', shapes: [shape(rectangle())]});
  assert.equal(make(foreign).synthetic, 1, 'paper from another paint owner cannot satisfy this label');
  const unknown = shape(new VMobject({fill: 'none', stroke: ink, strokeWidth: .03}).startNewPath([.5, -1]).addLineTo([3.5, -1]));
  const blocked = make(snapshot([base, border, unknown]));
  assert.equal(blocked.owned.children.length, 5);
  assert.ok(blocked.owned.children[3] instanceof Rectangle, 'unknown intervening paint retains the original before-label fallback');
});

test('uncertified paper keeps the full ordinary gap: opacity, alpha, holes, clipped corners, inadequate area and stroke interference', () => {
  const variants: {name: string; before: SnapshotShape[]; after?: SnapshotShape[]; carrier?: boolean}[] = [];
  const add = (name: string, mutate: (m: VMobject) => void) => {const m = rectangle(); mutate(m); variants.push({name, before: [shape(m)]});};
  variants.push({name: 'bare label', before: []});
  add('translucent member', m => m.setStyle({opacity: .9}));
  add('translucent fill', m => m.setStyle({fillOpacity: .9}));
  add('alpha paint', m => m.setStyle({fill: '#ffffff80'}));
  add('not paper', m => m.setStyle({fill: '#ff0000'}));
  add('unknown paint', m => m.setStyle({fill: 'url(#paper)'}));
  add('no fill', m => m.setStyle({fill: 'none'}));
  add('partial drawing', m => m.setStyle({drawFraction: .5}));
  add('border reaches lettering', m => m.setStyle({stroke: ink, strokeWidth: 1}));
  variants.push({name: 'too small for requested gap', before: [shape(rectangle(-.03))]});
  variants.push({name: 'rounded corner cuts the requested gap', before: [shape(rectangle(.005, .2))]});
  for (const rule of ['evenodd', 'nonzero'] as const) for (const encloses of [false, true]) {
    const m = rectangle(.3), hole = new Rectangle({width: encloses ? wanted[2] - wanted[0] + .1 : .1,
      height: encloses ? wanted[3] - wanted[1] + .1 : .1}).moveTo(label.center());
    const path = hole.subpaths[0]!;
    // Opposite winding makes a genuine nonzero hole as well as an evenodd one.
    m.subpaths.push(Float32Array.from(path, (value, i) => i % 2 ? value : 2 * label.center()[0] - value)); m.closed.push(true);
    m.setStyle({fillRule: rule}); variants.push({name: `${rule} hole ${encloses ? 'enclosing' : 'inside'} the requested gap`, before: [shape(m)]});
  }
  const clipped = rectangle(), [l, b, r, t] = clipped.box()!;
  clipped.setPolygon([[l, b], [r, b], [r, t - .4], [r - .4, t], [l, t]]);
  variants.push({name: 'captured geometry clipped at a corner', before: [shape(clipped)]});
  const route = shape(new VMobject({stroke: ink, strokeWidth: .04, fill: 'none'}).startNewPath([.5, -1]).addLineTo([3.5, -1]));
  variants.push({name: 'later route crosses lettering', before: [shape(rectangle()), route]});
  const thickBorder = new Rectangle({width: wanted[2] - wanted[0] - .1, height: wanted[3] - wanted[1] - .1,
    fill: paper, stroke: ink, strokeWidth: .6}).moveTo(label.center());
  variants.push({name: 'later paper border reaches lettering', before: [shape(rectangle()), shape(thickBorder)]});
  variants.push({name: 'paper is painted after label', before: [], after: [shape(rectangle())]});
  variants.push({name: 'recolorable marker carrier', before: [shape(rectangle())], carrier: true});
  for (const variant of variants) {
    const {owned, synthetic} = make(snapshot(variant.before, variant.after, undefined, variant.carrier));
    assert.equal(synthetic, 1, variant.name);
    const fallback = owned.children.find(part => part instanceof Rectangle)!;
    assert.ok(fallback, `${variant.name}: fallback is real retained paper`);
    const drawnLabel = owned.children.find(part => labelOf(part))!;
    const p = fallback.box()!, g = drawnLabel.box()!, scale = drawnLabel.height() / label.height();
    assert.ok(p[0] <= g[0] - gap * scale + 1e-5 && p[2] >= g[2] + gap * scale - 1e-5 &&
      p[1] <= g[1] - gap * scale + 1e-5 && p[3] >= g[3] + gap * scale - 1e-5, `${variant.name}: the original gap was not shrunk`);
  }
  assert.equal(variants.length, 20);
});

test('reused paper follows its actual owner through reveal, marks, dimming, common clipping, enlargement and pictures', async () => {
  const {scene, d, owned} = make(snapshot([shape(rectangle(.1, .2))]));
  const paperMember = owned.children[0]!, word = owned.children[1]!, originals = owned.family();
  await d.build('frame');
  await d.reveal(['edge:A->B#0']);
  assert.equal(owned.children.length, 2);
  const assertPaper = (root: Mobject) => {
    const parts = root.family(), paperCopy = parts.find(part => part.key === owned.key)!;
    assert.ok(paperCopy);
    assert.equal(paperCopy.children.length, 2, 'paper and word remain one owned paint unit');
    assert.equal(paperCopy.children[0]!.style.fill, paper);
    assert.equal(paperCopy.children[0]!.style.opacity, paperCopy.children[1]!.style.opacity, 'attenuation is synchronized');
  };
  const marked = d.picture({'edge:A->B#0': '#ff0000'});
  assertPaper(marked);
  const dimmed = d.picture({}, {dim: []}); assertPaper(dimmed);
  const before = paperMember.box()!, beforeWord = word.box()!;
  await d.enlarge(['edge:A->B#0'], {zoom: 1.5});
  assertPaper(d.root);
  assert.equal(owned.children[0], paperMember); assert.equal(owned.children[1], word);
  assert.deepEqual(owned.family(), originals, 'the existing captured members are retained');
  const common = d.root.clipBox!;
  for (const part of [paperMember, word]) {
    assert.equal(part.clipBox, undefined, 'no divergent private leaf clipping is introduced');
    let at: Mobject | null = part; while (at && at !== d.root) at = at.parent;
    assert.equal(at, d.root); assert.ok(common);
  }
  await d.enlarge('all');
  const close = (a: Box, b: Box) => a.every((value, i) => Math.abs(value - b[i]!) < 1e-5);
  assert.ok(close(paperMember.box()!, before)); assert.ok(close(word.box()!, beforeWord));
  scene.remove(d.root);
});
