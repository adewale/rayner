import {test} from 'node:test';
import assert from 'node:assert/strict';
import {covered, orthogonalStrokeSupport, inspectStoryFrame, verifyStoryTargets} from '../../tools/lib/explain-story-review.ts';
import type {StoryFrame, StoryView} from '../../tools/lib/explain-story-review.ts';
import {launch} from '../../tools/lib/browser.ts';

type Rect = [number, number, number, number];
// Actual GTFS route-trip record2, stroke34, canonical390 tour after ER paper fix.
// The uncovered hull strip is x[-4024,-2918.97], y[1224.63,1311.71]: no route enters it.
const route = 'M-4008 3294L-1665 3294L-1665 111L-1197 111';
const box: Rect = [-4024, 95, -1181, 3310], author: Rect = [-8000, -4500, 8000, 4500];
const frame = (): StoryFrame => ({records: [{id: 2, tag: 'path', text: null, transform: null, attrs: {
  d: route, fill: 'none', stroke: '#0969da', 'stroke-width': '34', 'stroke-linejoin': 'miter', 'stroke-linecap': 'butt', 'stroke-miterlimit': '4',
}}], targets: [{name: 'route', indices: [0], opening: false, partial: [0], required: true}], camera: [-8, -4.5, 8, 4.5], labels: [], chrome: []});
const actual: Rect[] = [[-4025, 1311.709738922592, -2182.8787384885645, 3311],
  [-4025, 94, -1180, 1224.6332786555322], [-2918.9703826051846, 94, -1180, 2201.5732810969384],
  [-2918.9703826051846, 1311.709738922592, -1180, 3311]];
const views = (rects = actual): StoryView[] => rects.map(viewport => ({viewport, visibleViewport: viewport, visibleScreen: viewport,
  stage: viewport, viewBox: viewport.join(' '), omittedLabels: [], ink: [{index: 0, box, author, shown: [-4025, 94, -1180, 3311],
    visible: true, painted: true, complete: true, scale: 1, sourceStroke: true}]}));
function excise(rects: Rect[], hole: Rect): Rect[] {
  return rects.flatMap(rect => {
    const x = Math.max(rect[0], hole[0]), y = Math.max(rect[1], hole[1]), right = Math.min(rect[2], hole[2]), bottom = Math.min(rect[3], hole[3]);
    return right <= x || bottom <= y ? [rect] : [[rect[0], rect[1], x, rect[3]], [right, rect[1], rect[2], rect[3]],
      [x, rect[1], right, y], [x, bottom, right, rect[3]]].filter(r => r[2]! > r[0]! && r[3]! > r[1]!) as Rect[];
  });
}

test('orthogonal support covers the actual GTFS empty hull hole while retaining every stroke edge', () => {
  assert.equal(covered(box, actual), false);
  assert.deepEqual([...verifyStoryTargets(frame(), views(), 'route-trip', 390)], ['route']);
  const holes: Rect[] = [[-3500, 3200, -3499, 3350], [-1790, 1250, -1500, 1251], [-1360, 90, -1359, 140],
    [-1651, 3307, -1650, 3308], [-1680, 96, -1679, 97], [-1680, 2060, -1679, 2062]];
  for (const hole of holes) assert.throws(() => verifyStoryTargets(frame(), views(excise(actual, hole)), 'route-trip', 390), /missing from/);
  for (const index of [0, 2]) {
    const uncertified = views(); delete uncertified[index]!.ink[0]!.sourceStroke;
    assert.throws(() => verifyStoryTargets(frame(), uncertified, 'route-trip', 390), /missing from/);
  }
  for (const poison of ['paint', 'hidden', 'certificate', 'label', 'alias', 'unbounded', 'opening'] as const) {
    const f = frame(), v = views();
    if (poison === 'paint') v.forEach(view => {view.ink[0]!.painted = false;});
    if (poison === 'hidden') v.forEach(view => {view.ink[0]!.visible = false;});
    if (poison === 'certificate') delete v[0]!.ink[0]!.sourceStroke;
    if (poison === 'label') f.labels = [{text: 'logical route', size: 12, indices: [0]}];
    if (poison === 'alias') f.alternatives = [[0, 1]];
    if (poison === 'unbounded') delete f.targets[0]!.partial;
    if (poison === 'opening') f.targets[0]!.opening = true;
    assert.throws(() => verifyStoryTargets(f, v, 'route-trip', 390), /hidden|missing from/, poison);
  }
});

test('orthogonal source language refuses unsupported geometry and keeps conservative cap and miter support', () => {
  const record = frame().records[0]!;
  assert.equal(orthogonalStrokeSupport({...record, transform: 'translate(1 0)', tx: 1}), null);
  assert.deepEqual(orthogonalStrokeSupport(record), [[-4076, 3226, -1597, 3362], [-1733, 43, -1597, 3362], [-1733, 43, -1129, 179]]);
  for (const d of ['M0 0L1 1', 'M0 0C0 1 1 1 1 0', 'm0 0l1 0', 'M0 0H10', 'M0 0LNaN 0', 'M0 0L1e999 0', 'M0 0L1', 'M0 0L1 0junk', 'M0 0']) {
    assert.equal(orthogonalStrokeSupport({...record, attrs: {...record.attrs, d}}), null, d);
  }
  for (const attrs of [{fill: 'blue'}, {'stroke-width': 'bad'}, {'stroke-width': '-1'}, {'stroke-width': '1e308'}, {'stroke-dasharray': '1 2'}, {'stroke-linejoin': 'unknown'}, {'stroke-miterlimit': '0'}] as Record<string, string>[]) {
    assert.equal(orthogonalStrokeSupport({...record, attrs: {...record.attrs, ...attrs}}), null);
  }
  const closed = {...record, attrs: {...record.attrs, d: 'M0 0L10 0L10 10L0 10Z', 'stroke-linejoin': 'round', 'stroke-linecap': 'square', 'stroke-width': '2'}};
  assert.equal(orthogonalStrokeSupport(closed)?.length, 4);
  assert.equal(orthogonalStrokeSupport(closed)![0]![0], -Math.SQRT2);
});

test('DOM stroke certificate rejects CSS geometry, transforms and effects before empty-hull coverage', {
  skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for actual SVG/CSS certificate controls',
}, async () => {
  const browser = await launch(), page = await browser.newPage();
  try {
    const f = frame(); f.records[0]!.attrs['clip-path'] = 'url(#source)'; f.records[0]!.clipBox = [-8, -4.5, 8, 4.5];
    await page.setContent(`<div class="stage" style="width:390px;height:459px"><svg xmlns="http://www.w3.org/2000/svg" width="390" height="459" preserveAspectRatio="none"><defs><clipPath id="source" clipPathUnits="userSpaceOnUse"><rect x="-8000" y="-4500" width="16000" height="9000"/></clipPath></defs><path d="${route}" fill="none" stroke="#0969da" stroke-width="34" stroke-linejoin="miter" stroke-linecap="butt" stroke-miterlimit="4" clip-path="url(#source)"/></svg></div>`);
    const stops: Rect[] = [[-4100, 0, -1100, 220], [-1800, 0, -1500, 3400], [-4100, 3200, -1100, 3400]];
    const collect = async () => {
      const result: StoryView[] = [];
      for (const stop of stops) {
        await page.locator('svg').evaluate((svg, rect) => svg.setAttribute('viewBox', `${rect[0]} ${rect[1]} ${rect[2]! - rect[0]!} ${rect[3]! - rect[1]!}`), stop);
        result.push(await inspectStoryFrame(page, f, false));
      }
      return result;
    };
    const baseline = await collect();
    assert.ok(baseline.every(view => view.ink[0]!.sourceStroke), 'the actual browser supplies every source certificate');
    assert.deepEqual([...verifyStoryTargets(f, baseline, 'route-trip', 390)], ['route']);
    for (const missing of [0, 2]) assert.throws(() => verifyStoryTargets(f, baseline.filter((_, index) => index !== missing), 'route-trip', 390), /missing from/);
    for (const [property, value] of [['d', 'path("M-4008 3294L-4008 111L-1197 111")'], ['transform', 'translate(2px, 0px)'],
      ['translate', '2px 0px'], ['stroke-width', '2px'], ['stroke-linejoin', 'bevel'], ['stroke-dasharray', '1 2'], ['vector-effect', 'non-scaling-stroke'],
      ['filter', 'opacity(0.9)'], ['backdrop-filter', 'blur(1px)'], ['mask-image', 'linear-gradient(black, black)'], ['marker-start', 'url(#unsupported)']] as const) {
      await page.locator('path').evaluate((path, pair) => (path as SVGElement).style.setProperty(pair[0]!, pair[1]!), [property, value]);
      const poisoned = await collect();
      assert.ok(poisoned.every(view => !view.ink[0]!.sourceStroke), property);
      assert.throws(() => verifyStoryTargets(f, poisoned, 'route-trip', 390), /hidden|missing from/, property);
      await page.locator('path').evaluate(path => path.removeAttribute('style'));
    }
    await page.locator('rect').evaluate(rect => (rect as SVGElement).style.height = '7700px');
    const clipped = await collect();
    assert.throws(() => verifyStoryTargets(f, clipped, 'route-trip', 390), /hidden|missing from/);
    await page.locator('rect').evaluate(rect => rect.removeAttribute('style'));
    assert.deepEqual([...verifyStoryTargets(f, await collect(), 'route-trip', 390)], ['route']);
  } finally {await browser.close();}
});
