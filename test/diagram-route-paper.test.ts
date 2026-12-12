// Resting route masks are certified from current rendered geometry, never a class or stored label-paper tag.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderAsync} from '@resvg/resvg-js';
import {Scene, VMobject, Rectangle, Line, Text, Group, toSvgString} from '../src/index.ts';
import type {Mobject} from '../src/index.ts';
import {opaqueFillCovers} from '../src/internal.ts';
import {loadFonts, loadProject} from '../explain/testing.ts';
import OAuth from '../scenes/explainers/oauth-pkce/scene.ts';
import {restingRouteProblems} from '../tools/lib/explain-layout.ts';
await loadFonts();

function path(rect = new Rectangle({width: 2, height: 1, cornerRadius: .2, fill: '#fff', stroke: 'none'})) {
  const m = new VMobject({...rect.style});
  m.subpaths = rect.subpaths.map(p => p.slice()); m.closed = [...rect.closed]; m.touchPoints();
  assert.equal(m instanceof Rectangle, false, 'the captured paper has no Rectangle identity');
  return m;
}
function drawing(paper = path()) {
  const route = new Line([-.5, 0], [.5, 0], {stroke: '#ff0000', strokeWidth: .04});
  const text = new Text('target', {fontSize: .4, color: '#000000'}).moveTo([0, 0]);
  const wrapper = new Group(paper), scene = new Scene({async frame() {}}).add(route, wrapper, text);
  return {scene, route, text, wrapper, paper};
}
const crossing = ['A connector crosses "target"'];

test('a plain curved opaque path masks the route with identical native paint, including copies and restored live morphs', async () => {
  const {scene, route, text, wrapper, paper} = drawing();
  for (const copied of [false, true]) {
    const current = copied ? paper.copy() : paper;
    if (copied) wrapper.remove(paper).add(current);
    assert.deepEqual(restingRouteProblems(scene), []);
    assert.ok(opaqueFillCovers(current, text.box()!));
    for (const width of [848, 1280]) {
      const pixels = async () => (await renderAsync(toSvgString(scene, {width}), {font: {loadSystemFonts: false}})).pixels;
      const actual = await pixels(); route.setOpacity(0); const absent = await pixels(); route.setOpacity(1);
      assert.ok(actual.equals(absent), `${width}: native compositing independently confirms the entire route is masked`);
      current.setOpacity(0); const exposed = await pixels(); route.setOpacity(0); const noRoute = await pixels(); route.setOpacity(1); current.setOpacity(1);
      assert.ok(!exposed.equals(noRoute), 'removing that paper exposes real route ink');
    }
    current.saveState();
    const source = current.copy(), target = current.copy().shift([4, 0]);
    current.interpolate(source, target, 1);
    assert.deepEqual(restingRouteProblems(scene), crossing, 'the moved current path cannot mask its former position');
    current.restore(); assert.deepEqual(restingRouteProblems(scene), []);
    current.setFill('#123456'); assert.deepEqual(restingRouteProblems(scene), [], 'any certified opaque color masks route ink');
    current.setFill('#fff');
  }
});

test('live path masks reject alpha, fading, partial drawing, divergent clips, holes, corners, borders and wrong paint order', () => {
  const variants: [string, (d: ReturnType<typeof drawing>) => void][] = [
    ['fill opacity', d => d.paper.setStyle({fillOpacity: .99})],
    ['member fade', d => d.paper.setOpacity(.99)],
    ['ancestor fade', d => d.wrapper.setOpacity(.99)],
    ['partial drawing', d => d.paper.setStyle({drawFraction: .9})],
    ['member clip', d => {d.paper.clipBox = [2, -1, 3, 1];}],
    ['ancestor clip', d => {d.wrapper.clipBox = [2, -1, 3, 1];}],
    ['late plate', d => {d.scene.remove(d.wrapper).add(d.wrapper);}],
    ['under route', d => {d.scene.remove(d.route).add(d.route);}],
    ['border reaches glyph', d => d.paper.setStyle({stroke: '#000', strokeWidth: 2})],
    ['corner misses glyph', d => d.paper.become(path(new Rectangle({width: 1.4, height: .4, cornerRadius: .19, fill: '#fff', stroke: 'none'})))],
  ];
  for (const fill of ['none', 'transparent', '#fff0', '#ffffff80', 'rgba(255,255,255,1)', 'url(#paper)'])
    variants.push([fill, d => d.paper.setFill(fill)]);
  for (const rule of ['evenodd', 'nonzero'] as const) variants.push([`${rule} hole`, d => {
    const hole = new Rectangle({width: 1.4, height: .5}).subpaths[0]!;
    d.paper.subpaths.push(Float32Array.from(hole, (v, i) => i % 2 ? v : -v)); d.paper.closed.push(true);
    d.paper.setStyle({fillRule: rule}); d.paper.touchPoints();
  }]);
  for (const [name, damage] of variants) {
    const d = drawing(); assert.deepEqual(restingRouteProblems(d.scene), [], `${name}: starts protected`);
    damage(d); assert.deepEqual(restingRouteProblems(d.scene), crossing, name);
  }
  assert.equal(variants.length, 18);
  for (const fill of ['#ffff', '#ffffffff']) assert.deepEqual(restingRouteProblems(drawing(path(new Rectangle({width: 2, height: 1, fill, stroke: 'none'}))).scene), []);
});

test('the live fill certificate respects implicit closure and both winding rules without accepting an interior hole', () => {
  const m = path(); m.closed = [false];
  assert.ok(opaqueFillCovers(m, [-.4, -.1, .4, .1]), 'SVG implicitly closes a filled open subpath');
  const hole = new Rectangle({width: .1, height: .1}).subpaths[0]!;
  m.subpaths.push(Float32Array.from(hole, (v, i) => i % 2 ? v : -v)); m.closed.push(true); m.touchPoints();
  for (const fillRule of ['nonzero', 'evenodd'] as const) {
    m.setStyle({fillRule});
    assert.equal(opaqueFillCovers(m, [-.4, -.1, .4, .1]), false, 'a hole inside the requested box cannot be missed by a center-only proof');
  }
});

test('both actual PKCE secret routes retain their live captured paper masks in the scene and a copied picture', async () => {
  const project = await loadProject(OAuth, 'scenes/explainers/oauth-pkce');
  assert.deepEqual(project.scenarios.map(s => s.values.attacker), ['yes', 'no']);
  let checked = 0;
  for (const scenario of project.scenarios) await new scenario.Scene({skipUntil: Infinity, async frame() {}, async stepEnd(scene, step) {
    if (step.name !== 'secret') return;
    const original = [...scene.mobjects];
    const check = () => assert.deepEqual(restingRouteProblems(scene), []);
    check();
    scene.remove(...original).add(...original.map(m => m.copy())); check();
    scene.remove(...scene.mobjects).add(...original);
    const papers: Mobject[] = ['edge-label:V->H#0', 'edge-label:H->C#0'].flatMap(key => {
      const owner = scene.find(key); assert.ok(owner);
      const shapes = owner.children.filter(m => m instanceof VMobject);
      assert.equal(shapes.length, 2, 'both authentic captured opaque papers remain; no Rectangle substitute');
      return shapes;
    });
    const opacity = papers.map(m => m.style.opacity);
    try {
      for (const m of papers) m.setOpacity(0);
      const problems = restingRouteProblems(scene);
      assert.ok(problems.includes('A connector crosses "SHA-256"'));
      assert.ok(problems.includes('A connector crosses "base64url"'));
    } finally {papers.forEach((m, i) => m.setOpacity(opacity[i]!));}
    check(); checked++;
  }}).run();
  assert.equal(checked, 2);
});

// A Rectangle may itself contain its label: its own rendered record is still a mask.
test('a Rectangle containing its label keeps the established direct-parent mask and live opacity rules', () => {
  const line = new Line([-2, 0], [2, 0]);
  const plate = new Rectangle({width: 3, height: 1, fill: '#fff', stroke: 'none'});
  plate.add(new Text('target', {fontSize: .35}));
  const scene = new Scene({async frame() {}}).add(line, plate);
  assert.deepEqual(restingRouteProblems(scene), []);
  plate.setStyle({fillOpacity: .99});
  assert.deepEqual(restingRouteProblems(scene), crossing);
});
