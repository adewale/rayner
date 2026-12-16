import { drawContext } from '../../explain/drawing.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fc, params } from '../lib/pbt.ts';
import { covered, storyFrames, inspectStoryFrame, reviewStoryScenario, narrowOpeningPlan, verifyStoryTargets, elementSlots } from '../../tools/lib/explain-story-review.ts';
import type {StoryFrame, StoryView} from '../../tools/lib/explain-story-review.ts';
import { collectProject, ROOT } from '../../tools/lib/explain-project.ts';
import { buildExplainer, buildLoader } from '../../tools/lib/explain-build.ts';
import { serve } from '../../tools/lib/explain-serve.ts';
import { launch } from '../../tools/lib/browser.ts';
import { Scene, Text, Line, Group, Rectangle, VMobject, keyed } from '../../src/index.ts';
import { renderElements, toSvgString } from '../../src/svg.ts';
import { traceScene } from '../../explain/testing.ts';
import { stage } from '../../explain/index.ts';
import { emphasises } from '../../explain/look.ts';
import {Card, CodeBlock} from '../../explain/panels.ts';
import {palette} from '../../explain/palettes.ts';
import { mobjectId } from '../../src/mobject.ts';

test('story review requires copied card, focus and diff highlights without another marking call', async () => {
  const names = ['copied-card', 'copied-focus', 'copied-added', 'copied-removed'];
  const fixture = (missing: boolean) => class Copied extends Scene {
    override async construct() {
      await this.step('copied');
      const card = new Card(drawContext({ palette: palette('nord') }), [['Count', 1]], {lit: {row: 'Count'}});
      const code = new CodeBlock(drawContext({ palette: palette('nord') }), ['+ added', '- removed'], {diff: true, lit: {lines: 0}});
      this.remove(...this.mobjects);
      const copies = new Group(card, code).copy();
      const [copiedCard, copiedCode] = copies.children as [Card, CodeBlock];
      const bars = [copiedCard.bar, copiedCode.bar, ...copiedCode.marks.map(m => m.mob)];
      bars.forEach((bar, i) => keyed(bar, names[i]!));
      this.add(copies);
      if (missing) copiedCard.remove(copiedCard.bar);
    }
  };
  const frame = (await storyFrames(fixture(false))).get('copied')!;
  assert.deepEqual(frame.targets.map(t => t.name).sort(), names.map(n => `emphasis: ${n}`).sort());
  await assert.rejects(storyFrames(fixture(true)), /newly emphasised copied-card is absent from the stage/);
});

test('local review server rejects an occupied port so startup failure can be reported', async () => {
  const first = await serve(tmpdir(), 0, 'index.html');
  try {
    await assert.rejects(serve(tmpdir(), Number(new URL(first.url).port), 'index.html'), { code: 'EADDRINUSE' });
    assert.equal((await fetch(first.url + '/missing-story-file')).status, 404, 'the existing host remains usable');
  } finally {
    first.close();
  }
});

test('tour coverage requires every target cell, including holes between views', () => {
  const rect = fc
    .tuple(
      fc.integer({ min: -8, max: 8 }),
      fc.integer({ min: -8, max: 8 }),
      fc.integer({ min: 1, max: 8 }),
      fc.integer({ min: 1, max: 8 }),
    )
    .map(([x, y, w, h]): [number, number, number, number] => [x, y, x + w, y + h]);
  fc.assert(
    fc.property(rect, fc.array(rect), (target, views) => {
      // Integer rectangle boundaries make unit-cell centres an exact, independent
      // oracle; a bounding union alone would incorrectly cover holes.
      let expected = true;
      for (let x = target[0]; x < target[2]; x++)
        for (let y = target[1]; y < target[3]; y++)
          expected &&= views.some((v) => x + 0.5 > v[0] && x + 0.5 < v[2] && y + 0.5 > v[1] && y + 0.5 < v[3]);
      assert.equal(covered(target, views), expected);
    }),
    params(1000, {
      examples: [
        [
          [0, 0, 3, 1],
          [
            [0, 0, 1, 1],
            [2, 0, 3, 1],
          ],
        ],
        [
          [0, 0, 2, 1],
          [
            [0, 0, 1, 1],
            [1, 0, 2, 1],
          ],
        ],
      ],
    }),
  );
});

test('bounded alias coverage keeps the actual plate stroke extents through carrier order and adjacent tour stops', () => {
  type Rect = [number, number, number, number];
  // Independent native geometry from pen-and-pencil's plate: records22/54
  // share a blue route but have fourteen/thirty-six SVG-unit stroke widths.
  const author: Rect = [-8000, -4500, 8000, 4500], wide: Rect = [-1945, 1401, -1548, 1795];
  const route = [
    'M-1773 1423L-1759 1420L-1745 1418L-1730 1419L-1715 1421L-1700 1425L-1686 1430L-1672 1436L-1660 1442L-1648 1450L-1637 146',
    '0L-1627 1471L-1617 1483L-1608 1496L-1599 1509L-1592 1523L-1586 1535L-1580 1548L-1575 1561L-1571 1575L-1568 1588L-1566 16',
    '02L-1565 1616L-1566 1629L-1568 1643L-1572 1657L-1578 1672L-1585 1687L-1593 1702L-1602 1716L-1612 1729L-1624 1741L-1636 1',
    '750L-1650 1758L-1667 1765L-1685 1770L-1703 1774L-1722 1776L-1741 1778L-1759 1778L-1775 1777L-1790 1774L-1805 1771L-1820 ',
    '1765L-1834 1759L-1848 1752L-1861 1744L-1872 1735L-1882 1725L-1892 1715L-1900 1703L-1908 1691L-1914 1677L-1920 1663L-1924',
    ' 1649L-1926 1634L-1928 1619L-1928 1603L-1926 1585L-1923 1567L-1919 1548L-1913 1529L-1907 1512L-1899 1496L-1891 1483L-188',
    '0 1471L-1867 1462L-1852 1454L-1837 1447L-1822 1441L-1807 1436L-1795 1431L-1786 1428L-1780 1425L-1775 1423L-1773 1422L-17',
    '71 1422L-1771 1422L-1771 1423L-1771 1425L-1771 1426',
  ].join('');
  const make = (reverse: boolean, bounded = true, opening = false) => {
    const order = reverse ? [54, 22] : [22, 54];
    const frame: StoryFrame = {records: Array.from({length: 55}, (_, index) => ({id: index, tag: 'path', transform: null, text: null, attrs: {
      d: index === 22 || index === 54 ? route : '', fill: 'none', stroke: '#5b8fd0', 'stroke-width': index === 54 ? '36' : '14',
      'stroke-opacity': index === 54 ? '0.35' : '0.85', 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
    }})), targets: [{name: 'changed: drawing', indices: [22, 54], opening, ...(bounded ? {camera: true} : {})}],
      camera: [-8, -4.5, 8, 4.5], labels: [], chrome: [], alternatives: [order]};
    const view = (viewport: Rect = author): StoryView => ({viewport: [...viewport], visibleViewport: [...viewport], visibleScreen: [...viewport],
      stage: [...viewport], viewBox: viewport.join(' '), omittedLabels: [], ink: order.map(index => ({index, visible: true, complete: true,
        shown: index === 54 ? [-1946, 1400, -1547, 1796] : [-1935, 1411, -1558, 1785],
        box: index === 54 ? [...wide] : [-1934, 1412, -1559, 1784], author: [...author], scale: 22.375, painted: true}))});
    return {frame, view};
  };
  let cases = 0;
  for (const reverse of [false, true]) {
    const {frame, view} = make(reverse), cut = -1746;
    const split = () => [view([-8000, -4500, cut, 4500]), view([cut, -4500, 8000, 4500])];
    const casesForOrder: {name: string; frame: StoryFrame; views: StoryView[]; pass: boolean}[] = [
      {name: 'whole actual plate', frame, views: [view()], pass: true},
      {name: 'two adjacent stops', frame, views: split(), pass: true},
    ];
    const hidden = view(); hidden.ink.find(p => p.index === 54)!.visible = false;
    casesForOrder.push({name: 'hidden wide stroke', frame, views: [hidden], pass: false});
    const unpainted = view(); unpainted.ink.find(p => p.index === 54)!.painted = false;
    casesForOrder.push({name: 'wide stroke lacks paint', frame, views: [unpainted], pass: false});
    const missing = view(); missing.ink.forEach(p => p.painted = false);
    casesForOrder.push({name: 'both carriers lack paint', frame, views: [missing], pass: false});
    casesForOrder.push({name: 'viewport clips one SVG unit', frame, views: [view([wide[0] + 1, -4500, 8000, 4500])], pass: false});
    casesForOrder.push({name: 'one-unit gap between stops', frame, views: [view([-8000, -4500, cut, 4500]), view([cut + 1, -4500, 8000, 4500])], pass: false});
    const clipped = view(), clippedWide = clipped.ink.find(p => p.index === 54)!;
    clippedWide.complete = false; clippedWide.shown = [-1946, 1400, cut, 1796];
    casesForOrder.push({name: 'actual wide clip loses an outer strip', frame, views: [clipped], pass: false});
    const invisible = view(); invisible.ink.forEach(p => p.visible = false);
    casesForOrder.push({name: 'both carriers hidden', frame, views: [invisible], pass: false});
    const onlyOpening = make(reverse, true, true);
    casesForOrder.push({name: 'opening with every carrier', frame: onlyOpening.frame, views: [onlyOpening.view()], pass: true});
    casesForOrder.push({name: 'opening cannot borrow a later stop', frame: onlyOpening.frame, views: split(), pass: false});
    const darkOpening = onlyOpening.view(); darkOpening.ink.forEach(p => p.painted = false);
    casesForOrder.push({name: 'unpainted opening cannot borrow later paint', frame: onlyOpening.frame, views: [darkOpening, onlyOpening.view()], pass: false});
    const unbounded = make(reverse, false), thinOnly = unbounded.view(); thinOnly.ink.find(p => p.index === 54)!.visible = false;
    casesForOrder.push({name: 'existing unbounded viewport coverage', frame: unbounded.frame, views: [thinOnly], pass: true});
    const incomplete = unbounded.view(); incomplete.ink.forEach(p => p.complete = false);
    casesForOrder.push({name: 'unbounded carriers must be complete', frame: unbounded.frame, views: [incomplete], pass: false});
    assert.equal(casesForOrder.length, 14);
    for (const sample of casesForOrder) {
      if (sample.pass) assert.deepEqual([...verifyStoryTargets(sample.frame, sample.views, 'plate', 390)], ['changed: drawing'], sample.name);
      else assert.throws(() => verifyStoryTargets(sample.frame, sample.views, 'plate', 390), /missing|hidden|clipped|obscured/, sample.name);
      assert.deepEqual(sample.views[0]!.ink.find(p => p.index === 54)!.box, wide, 'the original wide obligation never shrinks');
      assert.equal(sample.frame.records[54]!.attrs['stroke-width'], '36');
      cases++;
    }
  }
  assert.equal(cases, 28);
});

test('the actual plate accepts its painted wide alias and rejects a hidden wide stroke', {skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for actual plate alias paint'}, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'rayner-plate-alias-')), browser = await launch();
  let server: Awaited<ReturnType<typeof serve>> | undefined;
  try {
    const project = await collectProject(join(ROOT, 'scenes/explainers/pen-and-pencil'), {write: false}), scenario = project.scenarios[0]!;
    await buildExplainer(project, join(directory, 'plate.html'));
    server = await serve(directory, 0, 'plate.html');
    const {reviewSubjects} = await import('../../tools/lib/explain-review-scene.ts');
    const original = (await storyFrames(scenario.Scene, await reviewSubjects(project))).get('plate')!;
    const aliases = original.alternatives!.find(group => group.length === 2 &&
      group.map(index => original.records[index]!.attrs['stroke-width']).sort().join(',') === '14,36')!;
    assert.deepEqual(aliases, [22, 54], 'the source retains the two native coincident stroke records');
    const wide = aliases.find(index => original.records[index]!.attrs['stroke-width'] === '36')!;
    const frame = {...original, targets: [{name: 'plate ring', indices: aliases, opening: false, camera: true}]};
    const page = await browser.newPage({viewport: {width: 390, height: 844}});
    await page.emulateMedia({reducedMotion: 'reduce'});
    await page.goto(`${server.url}/plate.html?${new URLSearchParams({...scenario.values, step: 'plate'})}`);
    await page.waitForSelector('[data-ready=true]'); await page.waitForSelector('.leaving', {state: 'detached'});
    for (const order of [aliases, [...aliases].reverse()]) {
      const expected = {...frame, alternatives: [order]}, seen = await inspectStoryFrame(page, expected);
      assert.ok(seen.ink.find(ink => ink.index === wide)!.visible && seen.ink.find(ink => ink.index === wide)!.painted);
      assert.deepEqual([...verifyStoryTargets(expected, [seen], 'plate', 390)], ['plate ring']);
    }
    const width = await page.locator('.stage').evaluate(stage => stage.clientWidth), slot = elementSlots(frame, width)[wide]!;
    assert.equal(await page.locator('.stage svg:not(.leaving)').evaluate((svg, index) => {
      const element = [...svg.children].filter(child => child.tagName.toLowerCase() !== 'defs')[index] as SVGElement;
      element.style.setProperty('visibility', 'hidden'); return getComputedStyle(element).visibility;
    }, slot), 'hidden', 'the poison applies under the real reader CSP');
    const poisoned = await inspectStoryFrame(page, frame);
    assert.equal(poisoned.ink.find(ink => ink.index === wide)!.visible, false);
    assert.throws(() => verifyStoryTargets(frame, [poisoned], 'plate', 390), /missing|hidden|obscured/, 'a thin alias cannot fill the missing wide stroke extents');
    await page.locator('.stage svg:not(.leaving)').evaluate((svg, index) => {
      ([...svg.children].filter(child => child.tagName.toLowerCase() !== 'defs')[index] as SVGElement).style.removeProperty('visibility');
    }, slot);
    const restored = await inspectStoryFrame(page, frame);
    assert.deepEqual([...verifyStoryTargets(frame, [restored], 'plate', 390)], ['plate ring']);
  } finally {await browser.close(); server?.close(); await rm(directory, {recursive: true, force: true});}
});

test('logical story labels reject partially missing glyphs before accepting surviving records', async () => {
  for (const defect of ['opacity', 'clip', 'partial'] as const) {
    class Broken extends Scene {
      override async construct() {
        await this.step('claim');
        const t = new Text('word');
        keyed(t, 'word');
        this.add(t);
        const glyph = t.children[0]!;
        if (defect === 'opacity') glyph.setOpacity(0);
        else if (defect === 'clip') glyph.clipBox = [999, 999, 1000, 1000];
        else glyph.setStyle({ drawFraction: 0.5 });
      }
    }
    await assert.rejects(
      storyFrames(Broken, [{ step: 'claim', targets: [{ key: 'word' }] }]),
      /missing glyph ink|clipped glyph ink/,
      defect,
    );
  }
  class Windowed extends Scene {
    override async construct() {
      await this.step('window');
      const t = new Text('word');
      keyed(t, 'word');
      t.clipBox = [0, -1, 2, 1];
      this.add(t);
    }
  }
  assert.equal((await storyFrames(Windowed)).size, 1, 'new context may pass through an authored viewport');
  class HighlightedWindow extends Scene {
    override async construct() {
      await this.step('window');
      const word = new Text('word');
      word.clipBox = [0, -1, 2, 1];
      this.add(word);
      emphasises(this, () => [[word, 'highlighted word']]);
    }
  }
  await assert.rejects(
    storyFrames(HighlightedWindow),
    /clipped glyph ink/,
    'highlighted text stays complete even when route shapes may enter a viewport',
  );

  await assert.rejects(
    storyFrames(Windowed, [{ step: 'window', targets: [{ key: 'word' }] }]),
    /clipped glyph ink/,
    'the complete named subject may not be excused as cropped context',
  );
});

test('declared story subjects do not turn incidental context into extra obligations',async()=>{
  for(const helper of [false,true]){
    class Selection extends Scene {override async construct(){await this.step('picture');const subject=new Text('Subject');keyed(subject, 'subject');const context=new Text('Context').moveTo([6,3]);keyed(context, 'context');this.add(subject,context);if(helper)emphasises(this,()=>[[subject,'the subject']]);}}
    const frame=(await storyFrames(Selection,helper?[]:[{step:'picture',targets:[{key:'subject'}]}])).get('picture')!;
    assert.deepEqual(frame.targets.map(t=>t.name),[helper?'emphasis: subject':'subject']);
    assert.ok(frame.records.length>frame.targets[0]!.indices.length,'incidental context is still rendered');
  }
});

test('a caption explaining unchanged artwork must declare its subject', async () => {
  class BackdropOnly extends Scene {
    override async construct() {
      await this.step('background');
      const frame = new Group(new Rectangle({ width: 16, height: 9, fill: '#ffffff' }));
      frame.role = 'frame';
      this.add(frame);
    }
  }
  await assert.rejects(
    storyFrames(BackdropOnly),
    /unchanged artwork needs a declared story subject/,
    'reserved diagram paper is not narrative evidence',
  );
  class Unchanged extends Scene {
    override async construct() {
      await this.step('draw');
      const t = new Text('word');
      keyed(t, 'word');
      this.add(t);
      await this.step('explain');
    }
  }
  await assert.rejects(storyFrames(Unchanged), /unchanged artwork needs a declared story subject/);
  // A view redraws its picture as new objects each sync: the same paint under new ids is still
  // unchanged artwork, not a change the reader is meant to look for.
  class Redrawn extends Scene {
    override async construct() {
      await this.step('draw');
      const first = new Text('word');
      this.add(first);
      await this.step('explain');
      this.remove(first);
      this.add(new Text('word'));
    }
  }
  await assert.rejects(storyFrames(Redrawn), /explain: unchanged artwork needs a declared story subject/);
  const frames = await storyFrames(Unchanged, [{ step: 'explain', targets: [{ key: 'word' }] }]);
  assert.equal(frames.size, 2);
  assert.ok(frames.get('explain')!.targets.some((t) => t.name === 'word'));
});

test('redrawn paint preserves layer order and multiplicity without shifting unchanged context', async () => {
  const cases = [
    { before: ['red', 'blue'], after: ['blue', 'red'], changed: ['layer-blue-0', 'layer-red-0'] },
    { before: ['red'], after: ['red', 'red'], changed: ['layer-red-0', 'layer-red-1'] },
    { before: ['red', 'red'], after: ['red'], changed: ['layer-red-0'] },
    { before: ['red', 'blue'], after: ['red', 'green', 'blue'], changed: ['layer-green-0'] },
    { before: ['red', 'blue'], after: ['red', 'blue'], changed: [] },
  ];
  const check = async (sample: { before: string[]; after: string[]; changed: string[]; positions?: Record<string, [number, number]>; fillOpacity?: number }) => {
    class Layers extends Scene {
      override async construct() {
        const draw = (colors: string[], counter: number) => {
          const occurrences = new Map<string, number>();
          return new Group(...colors.map(color => {
            const occurrence = occurrences.get(color) ?? 0;
            occurrences.set(color, occurrence + 1);
            // Retain visible contributions through the longest generated stack;
            // nearly opaque lower copies can disappear below 8-bit resolution.
            const layer = new Rectangle({ width: 2, height: 2, fill: color, fillOpacity: sample.fillOpacity ?? 1, stroke: 'none' })
              .moveTo(sample.positions?.[color] ?? [0, 0]).setOpacity(0.95);
            keyed(layer, `layer-${color}-${occurrence}`);
            return layer;
          }), new Text(`Step ${counter}`).moveTo([0, -3]));
        };
        await this.step('before');
        const first = draw(sample.before, 1);
        this.add(first);
        await this.step('after');
        this.remove(first);
        this.add(draw(sample.after, 2));
      }
    }
    const frames = await storyFrames(Layers);
    assert.equal(frames.size, 2);
    const targets = frames.get('after')!.targets.map(t => t.name);
    assert.deepEqual(targets.filter(name => name.startsWith('changed: layer-')).sort(),
      sample.changed.map(name => `changed: ${name}`).sort(), JSON.stringify(sample));
    assert.ok(targets.includes('changed: Step 2'), 'the incidental counter remains checked separately');
  };
  for (const sample of cases) await check(sample);
  await check({ before: ['red', 'blue'], after: ['blue', 'red'], changed: [],
    positions: { red: [-3, 0], blue: [3, 0] } });
  const stack = fc.array(fc.constantFrom('red', 'blue', 'green'), { maxLength: 8 });
  const point = fc.tuple(fc.integer({ min: -3, max: 3 }), fc.integer({ min: -1, max: 1 }));
  const locations = fc.record({ red: point, blue: point, green: point });
  await fc.assert(fc.asyncProperty(stack, stack, locations, async (before, after, positions) => {
    // The oracle gives each repeated color an occurrence name, then compares
    // every pair's order and known two-unit rectangle intersection. It does
    // not use the review's matching, parsed path bounds or spatial scan.
    const keys = (colors: string[]) => colors.map((color, index) =>
      `layer-${color}-${colors.slice(0, index).filter(c => c === color).length}`);
    const oldKeys = keys(before), newKeys = keys(after), changed = new Set<string>();
    for (const [index, key] of newKeys.entries()) {
      const color = after[index]!;
      if (before.filter(c => c === color).length !== after.filter(c => c === color).length) changed.add(key);
      for (let j = index + 1; j < newKeys.length; j++) {
        const other = newKeys[j]!, a = positions[color as keyof typeof positions], b = positions[after[j] as keyof typeof positions];
        if (oldKeys.includes(key) && oldKeys.includes(other) && oldKeys.indexOf(key) > oldKeys.indexOf(other) &&
            Math.abs(a[0] - b[0]) < 2 && Math.abs(a[1] - b[1]) < 2) {
          changed.add(key); changed.add(other);
        }
      }
      for (const [oldIndex, removed] of oldKeys.entries()) {
        const removedColor = before[oldIndex]!;
        const a = positions[color as keyof typeof positions], b = positions[removedColor as keyof typeof positions];
        if (!newKeys.includes(removed) && oldKeys.includes(key) &&
            oldKeys.indexOf(key) < oldIndex && Math.abs(a[0] - b[0]) < 2 && Math.abs(a[1] - b[1]) < 2)
          changed.add(key);
      }
    }
    await check({ before, after, changed: [...changed], positions, fillOpacity: 0.5 });
  }), params(100));
});

test('persistent layer ids preserve overlapping order changes but do not distinguish identical copies', async () => {
  for (const colors of [['red', 'blue'], ['red', 'red'], ['red', 'blue', 'red']]) {
    class Layers extends Scene {
      override async construct() {
        const layers = colors.map((color, index) => {
          const layer = new Rectangle({ width: 2, height: 2, fill: color, stroke: 'none' }).setOpacity(0.95);
          keyed(layer, `layer-${index}`);
          return layer;
        });
        await this.step('before');
        const first = new Text('Step 1').moveTo([0, -3]);
        this.add(...layers, first);
        await this.step('after');
        this.remove(...layers, first);
        this.add(...layers.slice().reverse(), new Text('Step 2').moveTo([0, -3]));
      }
    }
    const frames = await storyFrames(Layers);
    const samePaintOrder = colors.join() === colors.slice().reverse().join();
    assert.deepEqual(frames.get('after')!.targets.map(t => t.name).sort(), samePaintOrder ? ['changed: Step 2'] :
      ['changed: Step 2', 'changed: layer-0', 'changed: layer-1']);
  }
});

const unchangedLayerKinds = ['hollow', 'covered', 'added', 'removed'] as const;
function unchangedLayerScene(kind: typeof unchangedLayerKinds[number], size = 4, inset = 0.5) {
  return class UnchangedLayers extends Scene {
    override async construct() {
      const countChange = kind === 'added' || kind === 'removed';
      const outer = new Rectangle({ width: size, height: size, fill: kind === 'hollow' ? 'none' : 'red',
        stroke: kind === 'hollow' ? 'red' : 'none', strokeWidth: 0.1 }).setOpacity(countChange ? 0.95 : 1);
      keyed(outer, 'outer');
      const inner = new Rectangle({ width: countChange ? size : inset, height: countChange ? size : inset,
        fill: countChange ? 'red' : 'blue', stroke: 'none' }).setOpacity(countChange ? 0.95 : 1);
      keyed(inner, 'inner');
      const cover = new Rectangle({ width: size + 1, height: size + 1, fill: 'white', stroke: 'none' });
      await this.step('before');
      this.add(outer, ...(kind === 'added' ? [] : [inner]), ...(kind === 'hollow' ? [] : [cover]));
      await this.step('after');
      if (kind === 'removed') { this.remove(inner); return; }
      if (kind === 'added') { this.remove(cover); this.add(inner, cover); return; }
      this.remove(outer, inner, cover);
      this.add(inner, outer, ...(kind === 'covered' ? [cover] : []));
    }
  };
}

test('intersecting bounds and covered order/count changes cannot supply evidence for unchanged artwork', async () => {
  for (const kind of unchangedLayerKinds)
    await assert.rejects(storyFrames(unchangedLayerScene(kind)), /after: unchanged artwork needs a declared story subject/);
  await fc.assert(fc.asyncProperty(fc.integer({ min: 2, max: 6 }), fc.integer({ min: 1, max: 8 }),
    async (size, numerator) => {
      // The inset stays strictly inside the outline's unpainted interior.
      // Its order cannot affect the picture, regardless of intersecting boxes.
      const inset = (size - 0.2) * numerator / 10;
      await assert.rejects(storyFrames(unchangedLayerScene('hollow', size, inset)),
        /after: unchanged artwork needs a declared story subject/);
    }), params(30));
});

test('removing the final cover counts newly revealed artwork, but not a still-covered or disjoint subject', async () => {
  const scene = (mode: 'revealed' | 'covered' | 'disjoint') => class extends Scene {
    override async construct() {
      const blue = new Rectangle({ width: 2, height: 2, fill: 'blue', stroke: 'none' });
      keyed(blue, 'blue');
      const cover = new Rectangle({ width: 3, height: 3, fill: 'red', stroke: 'none' });
      if (mode === 'disjoint') cover.shift([5, 0]);
      await this.step('before');
      this.add(blue, cover);
      if (mode === 'covered') this.add(new Rectangle({ width: 4, height: 4, fill: 'white', stroke: 'none' }));
      await this.step('after');
      this.remove(cover);
    }
  };
  const targets = (await storyFrames(scene('revealed'))).get('after')!.targets.map(t => t.name);
  assert.deepEqual(targets, ['changed: blue']);
  for (const mode of ['covered', 'disjoint'] as const)
    await assert.rejects(storyFrames(scene(mode)), /after: unchanged artwork needs a declared story subject/);
});

test('removing a duplicate layer also checks the differently shaped artwork it reveals', async () => {
  await fc.assert(fc.asyncProperty(fc.integer({ min: -3, max: 3 }), fc.integer({ min: -2, max: 2 }),
    async (x, y) => {
      class Revealed extends Scene {
        override async construct() {
          const lower = new Rectangle({ width: 2, height: 2, fill: 'red', stroke: 'none' }).setOpacity(0.95);
          keyed(lower, 'lower');
          const blue = new Rectangle({ width: 1.5, height: 1.5, fill: 'blue', stroke: 'none' })
            .moveTo([x, y]).setOpacity(0.95);
          keyed(blue, 'blue');
          const upper = new Rectangle({ width: 2, height: 2, fill: 'red', stroke: 'none' }).setOpacity(0.95);
          await this.step('before'); this.add(lower, blue, upper);
          await this.step('after'); this.remove(upper);
        }
      }
      const targets = (await storyFrames(Revealed)).get('after')!.targets.map(t => t.name).sort();
      const overlaps = Math.abs(x) < 1.75 && Math.abs(y) < 1.75;
      assert.deepEqual(targets, overlaps ? ['changed: blue', 'changed: lower'] : ['changed: lower']);
    }), params(50, { examples: [[0, 0], [3, 2]] }));
});

test('native SVG pixels confirm hollow and covered order/count changes leave the picture unchanged',
  { skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for native unchanged-paint checks' }, async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    let checked = 0;
    for (const kind of unchangedLayerKinds) {
      const pictures: string[] = [];
      await new (unchangedLayerScene(kind))({ skipUntil: Infinity, async frame() {}, async stepEnd(scene) {
        pictures.push(toSvgString(scene));
      } }).run();
      assert.equal(pictures.length, 2);
      const changedPixels = await page.evaluate(async pictures => {
        const pixels: Uint8ClampedArray[] = [];
        for (const svg of pictures) {
          const image = new Image(); image.src = 'data:image/svg+xml,' + encodeURIComponent(svg); await image.decode();
          const canvas = document.createElement('canvas'); canvas.width = 1280; canvas.height = 720;
          const context = canvas.getContext('2d')!; context.drawImage(image, 0, 0);
          pixels.push(context.getImageData(0, 0, 1280, 720).data);
        }
        let changed = 0;
        for (let p = 0; p < pixels[0]!.length; p += 4)
          if ([0, 1, 2, 3].some(c => pixels[0]![p + c] !== pixels[1]![p + c])) changed++;
        return changed;
      }, pictures);
      assert.equal(changedPixels, 0, kind);
      checked++;
    }
    assert.equal(checked, 4);
  } finally { await browser.close(); }
});

test('served review rejects hiding the blue artwork revealed by removing a duplicate red layer at either width',
  { skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for served revelation checks' }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rayner-story-reveal-'));
  const browser = await launch();
  let server: Awaited<ReturnType<typeof serve>> | undefined;
  try {
    await writeFile(join(dir, 'scene.ts'), `import{Scene,Rectangle,keyed}from'rayner';export default class Reveal extends Scene{
      static meta={id:'reveal',title:'Removing the top red reveals blue'};
      async construct(){
        const lower=new Rectangle({width:2,height:2,fill:'red',stroke:'none'}).setOpacity(.95);keyed(lower,'lower');
        const blue=new Rectangle({width:1.5,height:1.5,fill:'blue',stroke:'none'}).setOpacity(.95);keyed(blue,'blue');
        const upper=new Rectangle({width:2,height:2,fill:'red',stroke:'none'}).setOpacity(.95);
        await this.step('before',{caption:'The top red covers blue.'});this.add(lower,blue,upper);
        await this.step('after',{caption:'Removing the top red reveals blue.'});this.remove(upper);
      }} `);
    const project = await collectProject(dir, { write: false });
    assert.equal(project.scenarios.length, 1);
    await buildExplainer(project, join(dir, 'scene.html'));
    server = await serve(dir, 0, 'scene.html');
    const baseline = await browser.newPage();
    try {
      const rows = await reviewStoryScenario(baseline, server.url + '/scene.html', project.scenarios[0]!);
      assert.equal(rows.length, 4, 'two steps at both widths');
      assert.deepEqual(rows.filter(r => r.step === 'after').map(r => r.targets.sort()),
        [['changed: blue', 'changed: lower'], ['changed: blue', 'changed: lower']]);
    } finally { await baseline.close(); }
    let rejected = 0;
    for (const width of [390, 1180]) {
      const page = await browser.newPage();
      try {
        await page.addInitScript(width => {
          document.addEventListener('rayner:step', event => {
            if (innerWidth !== width || (event as CustomEvent).detail.step !== 'after') return;
            const blue = [...document.querySelectorAll('.stage svg:not(.leaving) path')]
              .find(path => path.getAttribute('fill') === 'blue') as SVGGraphicsElement;
            const paint = getComputedStyle(blue), box = blue.getBBox();
            (window as unknown as { visibleBeforePoison: boolean }).visibleBeforePoison =
              Number(paint.opacity) >= 0.95 && paint.fill === 'rgb(0, 0, 255)' && box.width > 0 && box.height > 0;
            blue.style.opacity = '0';
          });
        }, width);
        await assert.rejects(reviewStoryScenario(page, server.url + '/scene.html', project.scenarios[0]!),
          /after(?: at \d+px)?: changed: blue has hidden or clipped ink/);
        assert.equal(await page.evaluate(() =>
          (window as unknown as { visibleBeforePoison: boolean }).visibleBeforePoison), true, `${width}: visible blue before poison`);
        assert.equal(await page.locator('.stage svg:not(.leaving) path[fill="blue"]').evaluate(e => getComputedStyle(e).opacity),
          '0', `${width}: CSSOM poison applies under the served CSP`);
        rejected++;
      } finally { await page.close(); }
    }
    assert.equal(rejected, 2, 'each width independently rejects the missing revelation');
  } finally { await browser.close(); server?.close(); await rm(dir, { recursive: true, force: true }); }
});

const strokeOrderCases = [
  { kind: 'miter', pixel: [688, 360], changed: true },
  { kind: 'default-miter', pixel: [656, 360], changed: true },
  { kind: 'square', pixel: [692, 360], changed: true },
  { kind: 'round', pixel: [692, 360], changed: false },
] as const;
function strokeOrderScene(kind: typeof strokeOrderCases[number]['kind']) {
  return class StrokeLayers extends Scene {
    override async construct() {
      const capped = kind === 'square' || kind === 'round';
      const stroke = capped
        ? new VMobject({ stroke: 'red', strokeWidth: 1, fill: 'none', lineCap: kind })
          .startNewPath([-1, -1]).addLineTo([0, 0])
        : new VMobject({ stroke: 'red', strokeWidth: 0.2, fill: 'none', lineJoin: 'miter',
          ...(kind === 'miter' ? { miterLimit: 20 } : {}) })
          .startNewPath([-1, kind === 'miter' ? 0.1 : 0.4]).addLineTo([0, 0])
          .addLineTo([-1, kind === 'miter' ? -0.1 : -0.4]);
      stroke.setOpacity(0.95); keyed(stroke, 'stroke');
      const size = capped ? 0.05 : kind === 'miter' ? 0.3 : 0.1;
      const patch = new Rectangle({ width: size, height: size, fill: 'blue', stroke: 'none' })
        .moveTo([capped ? 0.65 : kind === 'miter' ? 0.6 : 0.2, 0]).setOpacity(0.95);
      keyed(patch, 'patch');
      await this.step('before');
      const first = new Text('Step 1').moveTo([0, -3]);
      this.add(stroke, patch, first);
      await this.step('after');
      this.remove(stroke, patch, first);
      this.add(patch, stroke, new Text('Step 2').moveTo([0, -3]));
    }
  };
}

test('paint-order evidence includes acute miter joins and diagonal square caps', async () => {
  for (const sample of strokeOrderCases) {
    const frames = await storyFrames(strokeOrderScene(sample.kind));
    assert.deepEqual(frames.get('after')!.targets.map(t => t.name).sort(), sample.changed ?
      ['changed: Step 2', 'changed: patch', 'changed: stroke'] : ['changed: Step 2'], sample.kind);
  }
});

test('native SVG pixels confirm the stroke-order changes selected by the review',
  { skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for native stroke paint checks' }, async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    let checked = 0;
    for (const sample of strokeOrderCases) {
      const images = new Map<string, string>();
      const Source = strokeOrderScene(sample.kind);
      await new Source({ skipUntil: Infinity, async frame() {}, async stepEnd(scene, step) {
        images.set(step.name, toSvgString(scene));
      } }).run();
      assert.equal(images.size, 2);
      const pixels: number[][] = [];
      for (const step of ['before', 'after']) pixels.push(await page.evaluate(async ({ svg, x, y }) => {
        const image = new Image(); image.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
        await image.decode();
        const canvas = document.createElement('canvas'); canvas.width = 1280; canvas.height = 720;
        const context = canvas.getContext('2d')!; context.drawImage(image, 0, 0);
        return [...context.getImageData(x, y, 1, 1).data];
      }, { svg: images.get(step)!, x: sample.pixel[0], y: sample.pixel[1] }));
      assert.ok(pixels[0]![2]! > 200 && pixels[0]![0]! < 50, `${sample.kind}: blue initially covers the stroke`);
      assert.ok(sample.changed ? pixels[1]![0]! > 200 && pixels[1]![2]! < 50 :
        pixels[1]![2]! > 200 && pixels[1]![0]! < 50, `${sample.kind}: native paint establishes whether order matters`);
      const frame = (await storyFrames(Source)).get('after')!;
      assert.equal(frame.targets.some(target => target.name === 'changed: stroke'), sample.changed);
      checked++;
    }
    assert.equal(checked, 4);
  } finally { await browser.close(); }
});

test('token-bucket refill does not turn untouched waiting R10 into a story obligation', async () => {
  const project = await collectProject('scenes/explainers/token-bucket', { write: false });
  assert.equal(project.scenarios.length, 3);
  let checked = 0;
  for (const scenario of project.scenarios) {
    const frame = (await storyFrames(scenario.Scene)).get('refill')!;
    await new scenario.Scene({
      skipUntil: Infinity,
      async frame() {},
      async stepEnd(scene, step) {
        if (step.name !== 'refill') return;
        const labels = scene.familyMembers().filter(m => m instanceof Text && m.text === 'R10');
        assert.equal(labels.length, 1, 'the final waiting request has one label');
        const requests = scene.familyMembers().filter(m => m.key === 'request:R10');
        assert.equal(requests.length, 1, 'the final waiting request has one box');
        const chip = requests[0]!.children[0]!;
        assert.ok(chip instanceof Rectangle);
        const records = renderElements(scene, { relative: false });
        const index = records.findIndex(r => r.id === mobjectId(chip));
        assert.ok(index >= 0);
        assert.equal(records[index]!.attrs['stroke-dasharray'], '80 60', 'R10 is still waiting');
        assert.deepEqual(frame.records[index]!.attrs, records[index]!.attrs, 'bind the same actual rectangle in the reviewed frame');
        assert.equal(frame.targets.some(target => target.indices.includes(index)), false,
          `rate ${scenario.values.rate}: redrawing answered R7-R9 must not make unchanged R10 a subject`);
        checked++;
      },
    }).run();
  }
  assert.equal(checked, 3);
});

test('fresh helper emphasis must be on stage and painted replacement routes count instead of invisible carriers', async () => {
  class Absent extends Scene {
    override async construct() {
      await this.step('claim');
      const missing = new Text('off stage');
      emphasises(this, () => [[missing, 'off stage']]);
      this.add(new Text('unrelated'));
    }
  }
  await assert.rejects(storyFrames(Absent), /newly emphasised off stage is absent/);
  class Marked extends Scene {
    override async construct() {
      await this.step('claim');
      const carrier = new Line([-1, 0], [1, 0], { fill: '#ff0000', strokeOpacity: 0 });
      const part = new Group(carrier, new Text('word'));
      keyed(part, 'route');
      const overlay = carrier.copy().setStroke('#ff0000', 0.1, 1);
      this.add(part, overlay);
    }
  }
  class LabelOnly extends Scene {
    override async construct() {
      await this.step('claim');
      const route = new Group(new Line([-1, 0], [1, 0], { strokeOpacity: 0 }), new Text('route label'));
      keyed(route, 'route');
      this.add(route);
    }
  }
  await assert.rejects(
    storyFrames(LabelOnly, [{ step: 'claim', targets: [{ key: 'route', paint: 'stroke' }] }]),
    /needs painted stroke ink/,
  );
  const frame = (await storyFrames(Marked, [{ step: 'claim', targets: [{ key: 'route', paint: 'stroke' }] }])).get(
    'claim',
  )!;
  const records = frame.targets.find((t) => t.name === 'route')!.indices.map((i) => frame.records[i]!);
  assert.ok(
    records.some((r) => r.attrs['stroke-width'] === '100' && r.attrs['stroke-opacity'] === '1'),
    'the actual replacement stroke belongs to the subject',
  );
  assert.ok(
    records.every((r) => r.attrs['stroke-opacity'] !== '0'),
    'zero-area invisible carriers are not painted subjects',
  );
});

test(
  'served story review visits the final step at each width and rejects missing, hidden or clipped actual subjects',
  { skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for actual story paint checks' },
  async () => {
    const dir = await mkdtemp(join(tmpdir(), 'rayner-story-review-'));
    const browser = await launch();
    let server: ReturnType<typeof serve> extends Promise<infer T> ? T : never;
    try {
      await writeFile(
        join(dir, 'scene.ts'),
        `import{Scene,Text,Line,keyed}from'rayner';import { stage } from 'rayner/explain';import { settingsOf } from 'rayner/testing';import{emphasises}from${JSON.stringify(join(ROOT, 'explain/look.ts'))};
      export default class Story extends Scene{static meta={id:'story',title:'Story subjects'};static settings=[{id:'route',label:'Route position',default:'visible',options:[{value:'visible',label:'Entering the viewport'},{value:'outside',label:'Outside the authored picture'}]}];async construct(){const s=stage(this);
      await this.step('opening',{caption:'The first subject is shown.'});const a=new Text('First subject',{fontSize:.7});keyed(a,'first');await s.present({ add: a, describe:'First subject' });
      await this.step('ending',{caption:'The final subject replaces the first.'});await s.clear();const b=new Text('Final subject',{fontSize:.7});keyed(b,'last');b.clipBox=[-7,-2,7,2];await s.present({ add: b, describe:'Final subject' });
      await this.step('split',{caption:'Read the left and right subjects.'});await s.clear();const l=new Text('Left',{fontSize:.2}).moveTo([-5,0]),r=new Text('Right',{fontSize:.2}).moveTo([5,0]);keyed(l,'left');keyed(r,'right');r.clipBox=[4,-1,6,1];await s.present({ add: [l, r], describe:'The left and right subjects' });await this.step('return',{caption:'Return to the right subject.'});await s.clear();const again=new Text('Again',{fontSize:.7}).moveTo([4,0]);keyed(again,'again');await s.present({ add: again, describe:'Again on the right' });await this.step('route',{caption:'The highlighted route enters the window.'});await s.clear();const outside=settingsOf(this).route==='outside';const route=new Line(outside?[20,0]:[-10,0],outside?[21,0]:[0,0],{stroke:'#ff0000',strokeWidth:.05});keyed(route,'window-route');route.clipBox=outside?[19,-1,22,1]:[-1,-1,1,1];this.add(route,new Text('Unrelated context',{fontSize:.2}).moveTo([6,3]));const other=outside?new Text('Other subject',{fontSize:.7}):null;if(other)this.add(other);emphasises(this,()=>other?[[route,'visible route'],[other,'other subject']]:[[route,'visible route']]);}}`,
      );
      const project = await collectProject(dir, { write: false }),
        scenario = project.scenarios[0]!;
      await buildExplainer(project, join(dir, 'story.html'));
      server = await serve(dir, 0, 'story.html');
      const page = await browser.newPage();
      const claims = [
        { step: 'opening', opening: true, targets: [{ key: 'first' }] },
        { step: 'ending', opening: true, targets: [{ key: 'last' }] },
        { step: 'split', targets: [{ key: 'left' }, { key: 'right' }] },
        { step: 'return', opening: true, targets: [{ key: 'again' }] },
      ];
      const results = await reviewStoryScenario(page, server.url + '/story.html', scenario, claims);
      assert.deepEqual(
        results.map((r) => [r.step, r.width]),
        [
          ['opening', 390],
          ['ending', 390],
          ['split', 390],
          ['return', 390],
          ['route', 390],
          ['opening', 1180],
          ['ending', 1180],
          ['split', 1180],
          ['return', 1180],
          ['route', 1180],
        ],
      );
      await assert.rejects(
        reviewStoryScenario(page, server.url + '/story.html', scenario, [
          ...claims,
          { step: 'route', targets: [{ key: 'window-route', paint: 'stroke' }] },
        ]),
        /route(?: at \d+px)?: window-route has hidden or clipped ink/,
        'an explicit arrow claim requires the whole route',
      );
      const outside = project.scenarios.find((v) => v.values.route === 'outside')!;
      await assert.rejects(
        reviewStoryScenario(page, server.url + '/story.html', outside, claims),
        /route: emphasis: window-route is outside the authored picture/,
        'helper membership cannot excuse an entirely absent subject',
      );
      await page.goto(server.url + '/story.html?step=ending');
      await page.waitForFunction(
        () => (window as unknown as { raynerReviewStep: string }).raynerReviewStep === 'ending',
      );
      await page.locator('.leaving').waitFor({ state: 'detached' });
      const frame = (await storyFrames(scenario.Scene, claims)).get('ending')!;
      await assert.rejects(
        storyFrames(scenario.Scene, [{ step: 'ending', targets: [{ key: 'absent' }] }]),
        /story target absent is missing/,
      );
      const index = frame.targets.find((t) => t.name === 'last')!.indices[0]!;
      await page.locator('.stage svg:not(.leaving)').evaluate((svg, index) => {
        const elements = [...svg.children].filter((e) => e.tagName.toLowerCase() !== 'defs');
        (elements[index] as SVGElement).style.visibility = 'hidden';
      }, index);
      assert.equal(
        (await inspectStoryFrame(page, frame)).ink.find((p) => p.index === index)!.visible,
        false,
        'actual hidden ink must be rejected despite intact source geometry',
      );
      for (const defect of ['visibility', 'fill', 'clip', 'opacity']) {
        await page.locator('.stage svg:not(.leaving)').evaluate((svg, index) => {
          const e = [...svg.children].filter((e) => e.tagName.toLowerCase() !== 'defs')[index] as SVGElement;
          e.style.visibility = '';
          e.style.fill = '';
          e.style.stroke = '';
          e.style.clipPath = '';
          e.style.opacity = '';
        }, index);
        assert.equal(
          (await inspectStoryFrame(page, frame)).ink.find((p) => p.index === index)!.visible,
          true,
          'each control starts with actually visible ink',
        );
        await page.locator('.stage svg:not(.leaving)').evaluate(
          (svg, { index, defect }) => {
            const e = [...svg.children].filter((e) => e.tagName.toLowerCase() !== 'defs')[index] as SVGElement;
            // CSSOM properties, as the player uses: setAttribute(style,...) is
            // blocked by the page CSP and would leave the previous hidden state.
            if (defect === 'visibility') e.style.visibility = 'hidden';
            if (defect === 'fill') {
              e.style.fill = 'transparent';
              e.style.stroke = 'none';
            }
            if (defect === 'clip') e.style.clipPath = 'inset(100%)';
            if (defect === 'opacity') e.style.opacity = '0';
          },
          { index, defect },
        );
        assert.equal((await inspectStoryFrame(page, frame)).ink.find((p) => p.index === index)!.visible, false, defect);
      }
      for (const defect of ['rect-transform', 'clip-transform', 'units'] as const) {
        await page.locator('.stage svg:not(.leaving)').evaluate(
          (svg, { index, defect }) => {
            const path = [...svg.children].filter((e) => e.tagName.toLowerCase() !== 'defs')[index] as SVGElement;
            path.removeAttribute('style');
            const id = /^url\(#([^)]*)\)$/.exec(path.getAttribute('clip-path')!)![1]!;
            const clip = svg.querySelector(`[id="${id}"]`)!,
              rect = clip.firstElementChild!;
            rect.removeAttribute('transform');
            clip.removeAttribute('transform');
            clip.setAttribute('clipPathUnits', 'userSpaceOnUse');
          },
          { index, defect },
        );
        assert.equal(
          (await inspectStoryFrame(page, frame)).ink.find((p) => p.index === index)!.visible,
          true,
          'each clip control starts from a normal visible clip',
        );
        await page.locator('.stage svg:not(.leaving)').evaluate(
          (svg, { index, defect }) => {
            const path = [...svg.children].filter((e) => e.tagName.toLowerCase() !== 'defs')[index] as SVGElement;
            const id = /^url\(#([^)]*)\)$/.exec(path.getAttribute('clip-path')!)![1]!;
            const clip = svg.querySelector(`[id="${id}"]`)!,
              rect = clip.firstElementChild!;
            if (defect === 'rect-transform') rect.setAttribute('transform', 'translate(999999 0)');
            if (defect === 'clip-transform') clip.setAttribute('transform', 'translate(999999 0)');
            if (defect === 'units') clip.setAttribute('clipPathUnits', 'objectBoundingBox');
          },
          { index, defect },
        );
        assert.equal((await inspectStoryFrame(page, frame)).ink.find((p) => p.index === index)!.visible, false, defect);
      }
      await page.locator('.stage svg:not(.leaving)').evaluate((svg, index) => {
        const elements = [...svg.children].filter((e) => e.tagName.toLowerCase() !== 'defs');
        const path = elements[index] as SVGElement;
        path.style.visibility = '';
        path.removeAttribute('style');
        const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
        defs.innerHTML = '<clipPath id="review-hidden"><rect x="999999" y="999999" width="1" height="1"/></clipPath>';
        svg.prepend(defs);
        path.setAttribute('clip-path', 'url(#review-hidden)');
      }, index);
      await assert.rejects(
        inspectStoryFrame(page, frame),
        /painted record .* differs/,
        'a changed declared clip must not earn coverage for absent ink',
      );
      await page
        .locator('.stage svg:not(.leaving)')
        .evaluate(
          (svg, index) => [...svg.children].filter((e) => e.tagName.toLowerCase() !== 'defs')[index]!.remove(),
          index,
        );
      await assert.rejects(
        inspectStoryFrame(page, frame),
        /painted record count/,
        'other paths and the caption cannot stand in for a missing subject',
      );
      const split = (await storyFrames(scenario.Scene, claims)).get('split')!;
      const right = split.targets.find((t) => t.name === 'right')!.indices[0]!;
      for (const mode of ['visibility', 'clip'] as const) {
        const poisoned = await browser.newPage();
        try {
          await poisoned.addInitScript(
            ({ index, mode }) =>
              document.addEventListener('rayner:step', (event) => {
                if ((event as CustomEvent).detail.step !== 'split') return;
                const svg = document.querySelector('.stage svg:not(.leaving)') as SVGSVGElement;
                const path = [...svg.children].filter((e) => e.tagName.toLowerCase() !== 'defs')[
                  index
                ] as SVGGraphicsElement;
                const id = /^url\(#([^)]*)\)$/.exec(path.getAttribute('clip-path')!)![1]!;
                const clip = svg.querySelector(`[id="${id}"] rect`)!;
                const originalX = clip.getAttribute('x')!;
                const hide = () => {
                  const b = path.getBBox(),
                    v = svg.viewBox.baseVal,
                    shown = b.x < v.x + v.width && b.x + b.width > v.x;
                  if (mode === 'visibility') path.style.visibility = shown ? 'hidden' : '';
                  else clip.setAttribute('x', shown ? '999999' : originalX);
                };
                new MutationObserver(hide).observe(svg, { attributes: true, attributeFilter: ['viewBox'] });
                hide();
              }),
            { index: right, mode },
          );
          // Generic new artwork must also be protected when it has no named claim.
          await assert.rejects(
            reviewStoryScenario(
              poisoned,
              server.url + '/story.html',
              scenario,
              claims.filter((c) => c.step !== 'split'),
            ),
            /split at 390px: changed: Right is missing/,
            mode,
          );
        } finally {
          await poisoned.close();
        }
      }
    } finally {
      await browser.close();
      server!?.close();
      await rm(dir, { recursive: true, force: true });
    }
  },
);

test('narrow-opening plans keep a nonopening text claim separate from a same-named opening key', async () => {
  class CollidingNames extends Scene {
    override async construct() {
      const s = stage(this); await this.step('comparison');
      const context = new Text('Same', {fontSize: .7}).moveTo([-2, 0]);
      const subject = new Text('Result', {fontSize: .7}).moveTo([2, 0]); keyed(subject, 'Same');
      await s.present({ add: [context, subject], describe: 'Context and result' });
    }
  }
  const scenario = {Scene: CollidingNames, values: {}, trace: await traceScene(CollidingNames)};
  const claims = [
    {step: 'comparison', targets: [{text: 'Same'}]},
    {step: 'comparison', opening: true, targets: [{key: 'Same'}]},
  ];
  assert.deepEqual(await narrowOpeningPlan(scenario, claims),
    [{step: 'comparison', reviewed: true, targets: ['Same'], labels: ['Result']}]);
});

test('story label metrics preserve the smallest native em dimension under rotations and nonuniform scaling', async () => {
  await fc.assert(fc.asyncProperty(fc.integer({min: 1, max: 32}), fc.integer({min: 1, max: 32}),
    fc.constantFrom(0, Math.PI / 2, -Math.PI / 4), async (x, y, angle) => {
      class Turned extends Scene {
        override async construct() {
          const s = stage(this); await this.step('turned');
          const text = new Text('1', {fontSize: .6}).stretch(x / 4, 0).stretch(y / 4, 1).rotate(angle);
          keyed(text, 'turned'); await s.present({ add: text, describe: 'A transformed number' });
        }
      }
      const frame = (await storyFrames(Turned, [{step: 'turned', opening: true, targets: [{key: 'turned'}]}])).get('turned')!;
      assert.equal(frame.labels.length, 1);
      assert.ok(Math.abs(frame.labels[0]!.size - .6 * Math.min(x / 4, y / 4)) < 1e-6);
    }), params(50, {examples: [[16, 1, 0], [16, 1, Math.PI / 2], [1, 16, -Math.PI / 4]]}));
});

test(
  'main opening review catches 320px-only clipping and CSS-shrunk labels while preserving explicit dim subjects',
  { skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for minimum-width opening checks' },
  async () => {
    const dir = await mkdtemp(join(tmpdir(), 'rayner-narrow-story-'));
    const browser = await launch();
    let server: Awaited<ReturnType<typeof serve>> | undefined;
    try {
      await writeFile(join(dir, 'scene.ts'), `import{Scene,Text,Group,keyed}from'rayner';import { stage } from 'rayner/explain';import { settingsOf } from 'rayner/testing';
export default class Narrow extends Scene{static meta={id:'narrow',title:'Width-sensitive comparison'};static settings=[{id:'spacing',label:'Spacing',default:'compact',options:[{value:'compact',label:'Compact'},{value:'wide',label:'Wide'},{value:'all-detail',label:'All detail fallback'}]}];async construct(){
const s=stage(this);await this.step('comparison',{kind:settingsOf(this).spacing==='all-detail'?'detail':'main',caption:'Keep both values together.'});const x=settingsOf(this).spacing==='wide'?6.5:3;
const left=new Text('Before 1',{fontSize:.6}).moveTo([-x,0]),right=new Text('After 2',{fontSize:.6}).moveTo([x,0]);keyed(left,'left');keyed(right,'right');const g=new Group(left,right);s.opening(g);await s.present({ add: g, describe:'Before one, after two' });
await this.step('reference',{kind:'detail',caption:'Reference implementation value.'});await s.clear();const r=new Text('Reference',{fontSize:.2});keyed(r,'reference');await s.present({ add: r, describe:'Reference value' });
}}`);
      const project = await collectProject(dir, {write: false});
      await buildExplainer(project, join(dir, 'narrow.html'));
      server = await serve(dir, 0, 'narrow.html');
      const url = server.url + '/narrow.html', compact = project.scenarios[0]!, wide = project.scenarios[1]!;
      assert.deepEqual(project.scenarios.map(v => v.values.spacing), ['compact', 'wide', 'all-detail']);
      const claims = [
        {step: 'comparison', opening: true, targets: [{key: 'left'}, {key: 'right'}]},
        {step: 'reference', targets: [{key: 'reference'}]},
      ];
      const page = await browser.newPage();
      const mixedPlan = await narrowOpeningPlan(compact, claims);
      assert.deepEqual(mixedPlan.find(p => p.step === 'reference'), {step: 'reference', reviewed: false, reason: 'detail-step'});
      const allDetail = project.scenarios[2]!;
      assert.equal((await narrowOpeningPlan(allDetail, claims)).find(p => p.step === 'comparison')!.reviewed, true,
        'all-detail fallback has a main reading path and cannot silently skip its opening claims');
      const results = await reviewStoryScenario(page, url, compact, claims);
      assert.equal(results.length, 4, 'the existing two-width/all-step matrix remains intact');
      const fallback = await reviewStoryScenario(page, url, allDetail, claims);
      assert.ok(fallback.find(r => r.step === 'comparison' && r.width === 390)!.openingAt320!.reviewed, 'actual all-detail reader opening is reviewed at 320px');
      const opening = results.find(r => r.step === 'comparison' && r.width === 390)!.openingAt320!;
      assert.ok(opening.reviewed);
      assert.deepEqual(opening.targets, ['left', 'right']);
      assert.ok(opening.minimumLabelPx! >= 12 - 1e-6);
      assert.deepEqual(results.find(r => r.step === 'reference' && r.width === 390)!.openingAt320,
        {reviewed: false, reason: 'detail-step'});

      // Establish the wide fixture's positive control at the legacy phone width:
      // the independently named paths really are complete and readable there.
      await page.setViewportSize({width: 390, height: 844});
      await page.goto(url + '?spacing=wide&step=comparison');
      await page.waitForFunction(() => (window as unknown as {raynerReviewStep: string}).raynerReviewStep === 'comparison');
      await page.locator('.leaving').waitFor({state: 'detached'});
      const frame = (await storyFrames(wide.Scene, claims)).get('comparison')!, seen = await inspectStoryFrame(page, frame);
      assert.equal(frame.targets.length, 2);
      for (const target of frame.targets) for (const index of target.indices) {
        const ink = seen.ink.find(ink => ink.index === index)!;
        assert.ok(ink.visible && ink.complete && covered(ink.box, [seen.viewport]));
      }
      for (const label of frame.labels) assert.ok(label.size * Math.min(...label.indices.map(index => seen.ink.find(ink => ink.index === index)!.scale)) >= 12 - 1e-6);
      await assert.rejects(reviewStoryScenario(page, url, wide, claims), /comparison at 320px: .*missing from the opening/);

      const compactFrame = (await storyFrames(compact.Scene, claims)).get('comparison')!;
      assert.deepEqual(compactFrame.labels.map(label => label.text), ['Before 1', 'After 2'], 'only existing heading classification excludes the chrome');
      const index = compactFrame.targets.find(t => t.name === 'left')!.indices[0]!;
      const dimmed = await browser.newPage();
      await dimmed.addInitScript(index => document.addEventListener('rayner:step', () => {
        if (innerWidth !== 320) return;
        const svg = document.querySelector('.stage svg:not(.leaving)'); if (!svg) return;
        const paths = [...svg.children].filter(e => e.tagName.toLowerCase() !== 'defs');
        (paths[index] as SVGElement).style.opacity = '0.2';
      }), index);
      const dimmedResults = await reviewStoryScenario(dimmed, url, compact, claims);
      assert.equal(dimmedResults.length, 4, 'explicit dimmed subjects still count and must reach the reading size');
      await dimmed.close();
      for (const [property, value, error] of [
        ['transform', 'scale(0.5)', /Before 1 reads at .*below 12px/],
        ['transform', 'scaleY(0.3)', /Before 1 reads at .*below 12px/],
        ['transform', 'matrix(1,0,1,0.001,0,0)', /Before 1 reads at .*below 12px/],
      ] as const) {
        const poisoned = await browser.newPage();
        await poisoned.addInitScript(({index, property, value}) => document.addEventListener('rayner:step', () => {
          if (innerWidth !== 320) return;
          const svg = document.querySelector('.stage svg:not(.leaving)');
          if (!svg) return;
          const paths = [...svg.children].filter(e => e.tagName.toLowerCase() !== 'defs');
          (paths[index] as SVGElement).style.setProperty(property, value);
        }), {index, property, value});
        await assert.rejects(reviewStoryScenario(poisoned, url, compact, claims), error, `${property}: ${value}`);
        await poisoned.close();
      }
    } finally {
      await browser.close(); server?.close(); await rm(dir, {recursive: true, force: true});
    }
  },
);


test('served review rejects hidden reordered and duplicated layers despite a changed incidental label',
  { skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for served layer-order checks' }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rayner-story-layers-'));
  const browser = await launch();
  let server: Awaited<ReturnType<typeof serve>> | undefined;
  try {
    await writeFile(join(dir, 'scene.ts'), `import{Scene,Group,Rectangle,Text,keyed}from'rayner';import { settingsOf } from 'rayner/testing';
      export default class Layers extends Scene{
        static meta={id:'layers',title:'Which layers are painted?'};
        static settings=[{id:'mode',label:'Layer change',default:'reordered',options:['reordered','added','removed'].map(value=>({value,label:value}))}];
        async construct(){
          const mode=settingsOf(this).mode;
          const draw=(colors,counter)=>new Group(...colors.map((fill,i)=>{const r=new Rectangle({width:6,height:4,fill,stroke:'none'}).setOpacity(.95);keyed(r,'layer-'+i);return r;}),new Text('Step '+counter,{fontSize:.6}).moveTo([0,-3]));
          await this.step('before',{caption:'The initial layer stack is shown.'});
          const first=draw(mode==='removed'?['#ff0000','#ff0000']:mode==='added'?['#ff0000']:['#ff0000','#0000ff'],1);this.add(first);
          await this.step('after',{caption:mode==='reordered'?'Red now covers blue.':mode==='added'?'Two translucent red layers are painted.':'One red layer remains.'});
          this.remove(first);this.add(draw(mode==='reordered'?['#0000ff','#ff0000']:mode==='added'?['#ff0000','#ff0000']:['#ff0000'],2));
        }
      }`);
    const project = await collectProject(dir, { write: false });
    assert.equal(project.scenarios.length, 3);
    await buildExplainer(project, join(dir, 'layers.html'));
    server = await serve(dir, 0, 'layers.html');
    let baselineRows = 0, rejected = 0;
    for (const scenario of project.scenarios) {
      const page = await browser.newPage();
      try {
        baselineRows += (await reviewStoryScenario(page, server.url + '/layers.html', scenario)).length;
      } finally { await page.close(); }
      const poisoned = await browser.newPage();
      try {
        const index = scenario.values.mode === 'removed' ? 0 : 1;
        await poisoned.addInitScript(index => {
          document.addEventListener('rayner:step', event => {
            if ((event as CustomEvent).detail.step !== 'after') return;
            const svg = document.querySelector('.stage svg:not(.leaving)')!;
            const path = [...svg.children].filter(e => e.tagName.toLowerCase() !== 'defs')[index] as SVGGraphicsElement;
            const paint = getComputedStyle(path);
            (window as unknown as { visibleBeforePoison: boolean }).visibleBeforePoison =
              Number(paint.opacity) >= 0.95 && paint.fill !== 'none' && path.getBBox().width > 0;
            // CSSOM applies under the artifact CSP; changing the style attribute
            // instead could be blocked and make a poison control meaningless.
            path.style.opacity = '0';
          });
        }, index);
        await assert.rejects(reviewStoryScenario(poisoned, server.url + '/layers.html', scenario),
          /after(?: at \d+px)?: changed: layer-.* has hidden or clipped ink/, scenario.values.mode);
        assert.equal(await poisoned.evaluate(() =>
          (window as unknown as { visibleBeforePoison: boolean }).visibleBeforePoison), true,
        'each defect starts from actually painted ink');
        assert.equal(await poisoned.locator('.stage svg:not(.leaving)').evaluate((svg, index) => {
          const path = [...svg.children].filter(e => e.tagName.toLowerCase() !== 'defs')[index]!;
          return getComputedStyle(path).opacity;
        }, index), '0', 'the intended CSS poison actually applies');
        rejected++;
      } finally { await poisoned.close(); }
    }
    assert.equal(baselineRows, 12, 'three scenarios, two steps, two widths');
    assert.equal(rejected, 3, 'every changed-layer defect is rejected');
  } finally {
    await browser.close(); server?.close(); await rm(dir, { recursive: true, force: true });
  }
});

// The caption compares policy outcomes, not the architecture revealed when
// old percentage notes disappear. These expectations are independent of shares().
test('traffic policy reviews every scenario and step while binding its comparison to readable policy facts',
  {skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for served traffic-policy checks'}, async () => {
  const {reviewSubjects} = await import('../../tools/lib/explain-review-scene.ts');

  const {Card} = await import('../../explain/panels.ts');
  const project = await collectProject('scenes/explainers/traffic-policy', {write: false});
  const claims = await reviewSubjects(project);
  const facts: Record<string, {cluster: Record<string, string>; local: Record<string, string>}> = {
    '3-1-0': {
      cluster: {'Pods a, b, c and d': '1/4 each (25%)', 'Second hop': '2 in 3', 'Pod sees': 'node address'},
      local: {'Pod d': '1/2 (50%)', 'Pods a, b and c': '1/6 each (16.7%)', 'Second hop': 'none', 'Pod sees': 'client address'},
    },
    '2-2-0': {
      cluster: {'Pods a, b, c and d': '1/4 each (25%)', 'Second hop': '2 in 3', 'Pod sees': 'node address'},
      local: {'Pods a, b, c and d': '1/4 each (25%)', 'Second hop': 'none', 'Pod sees': 'client address'},
    },
    '1-1-1': {
      cluster: {'Pods a, b and c': '1/3 each (33.3%)', 'Second hop': '2 in 3', 'Pod sees': 'node address'},
      local: {'Pods a, b and c': '1/3 each (33.3%)', 'Second hop': 'none', 'Pod sees': 'client address'},
    },
  };
  assert.deepEqual(project.scenarios.map(v => [v.values.policy, v.values.pods]).sort(),
    ['cluster', 'local'].flatMap(policy => Object.keys(facts).map(pods => [policy, pods])).sort());
  const dir = await mkdtemp(join(tmpdir(), 'rayner-traffic-subjects-'));
  const browser = await launch();
  let server: Awaited<ReturnType<typeof serve>> | undefined;
  try {
    await buildExplainer(project, join(dir, 'traffic.html'));
    server = await serve(dir, 0, 'traffic.html');
    const url = server.url + '/traffic.html';
    const page = await browser.newPage();
    let reviewed = 0, compared = 0, readableLabels = 0;
    for (const scenario of project.scenarios) {
      const expected = facts[scenario.values.pods!]!;
      let inspected = 0;
      await new scenario.Scene({ skipUntil: Infinity, async frame() {}, async stepEnd(scene, step) {
        if (step.name !== 'compare') return;
        const cards = scene.familyMembers().filter((m): m is InstanceType<typeof Card> =>
          m instanceof Card && !!m.key?.startsWith('traffic-compare:'));
        assert.equal(cards.length, 2);
        for (const policy of ['cluster', 'local'] as const) {
          const card = cards.find(card => card.key === 'traffic-compare:' + policy)!;
          assert.ok(card, policy + ' has its own semantic card');
          assert.deepEqual(Object.fromEntries([...card.values].map(([label, value]) => [label, value.text])), expected[policy]);
          assert.ok(card.family().some(m => m instanceof Text && m.text === (policy === 'cluster' ? 'Cluster' : 'Local')));
        }
        inspected++;
      }}).run();
      assert.equal(inspected, 1, 'every scenario has one factual policy comparison');
      const applicable = claims.filter(c => Object.entries(c.settings ?? {}).every(([k, v]) => scenario.values[k] === v));
      const frame = (await storyFrames(scenario.Scene, applicable)).get('compare')!;
      assert.deepEqual(frame.targets.filter(t => ['traffic-compare:cluster', 'traffic-compare:local'].includes(t.name)).map(t => t.name).sort(),
        ['traffic-compare:cluster', 'traffic-compare:local']);
      assert.ok(!frame.targets.some(t => t.name.startsWith('changed:')), 'independent facts take priority over incidentally revealed context');
      const rows = await reviewStoryScenario(page, url, scenario, claims);
      assert.deepEqual(rows.map(r => [r.width, r.step]),
        [390, 1180].flatMap(width => scenario.trace.steps.map(s => [width, s.step])));
      reviewed += rows.length;
      const cardIndices = new Set(frame.targets.filter(t => t.name.startsWith('traffic-compare:')).flatMap(t => t.indices));
      const labels = frame.labels.filter(label => label.indices.some(index => cardIndices.has(index)));
      assert.ok(labels.length >= 8, 'both cards contain their policy heading and factual rows');
      for (const width of [390, 1180]) {
        await page.setViewportSize({width, height: width === 390 ? 844 : 980});
        await page.goto(url + '?' + new URLSearchParams({...scenario.values, step: 'compare'}));
        await page.waitForSelector('[data-ready=true]');
        await page.waitForFunction(() => !document.querySelector('#content.loading'));
        const views = [await inspectStoryFrame(page, frame)];
        const next = page.locator('.view-controls > button').first();
        const seen = new Set([views[0]!.viewBox]);
        if (await next.isVisible() && await next.isEnabled()) for (let n = 0; n <= frame.records.length; n++) {
          await next.click();
          await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
          const view = await inspectStoryFrame(page, frame);
          if (seen.has(view.viewBox)) break;
          assert.ok(n < frame.records.length, 'the policy-card tour terminates');
          seen.add(view.viewBox); views.push(view);
        }
        for (const label of labels) {
          const readable = views.some(view => label.indices.every(index => {
            const ink = view.ink.find(ink => ink.index === index)!;
            return ink.visible && ink.complete && covered(ink.box, [view.viewport]) && label.size * ink.scale >= 12 - 1e-6;
          }));
          assert.ok(readable, `${JSON.stringify(scenario.values)} at ${width}: ${label.text} is complete and at least 12px in one reachable view`);
          readableLabels++;
        }
        compared++;
      }
    }
    assert.equal(reviewed, 96, 'six scenarios, eight steps each, at both production review widths');
    assert.equal(compared, 12, 'all six comparisons at both widths');
    assert.ok(readableLabels >= 96, 'both policy cards checked at every width');
    await page.close();
    // Without the caption contract, revealed diagram ink becomes a fallback
    // obligation. The improved tour can now show it; hiding it must still reject.
    const oldInference = await browser.newPage();
    try {
      const inferredClaims = claims.filter(c => c.step !== 'compare');
      const inferred = (await storyFrames(project.scenarios[0]!.Scene, inferredClaims)).get('compare')!;
      const revealed = inferred.targets.find(t => t.name === 'changed: drawing')!;
      assert.ok(revealed?.indices.length, 'the fallback really requires revealed diagram ink');
      await oldInference.addInitScript(index => document.addEventListener('rayner:step', e => {
        if (innerWidth !== 1180 || (e as CustomEvent).detail.step !== 'compare') return;
        const svg = document.querySelector('.stage svg:not(.leaving)');
        const paths = svg && [...svg.children].filter(e => e.tagName.toLowerCase() !== 'defs');
        if (paths) (paths[index] as SVGElement).style.opacity = '0';
      }), revealed.indices[0]!);
      await assert.rejects(reviewStoryScenario(oldInference, url, project.scenarios[0]!, claims.filter(c => c.step !== 'compare')),
        /compare.*changed: drawing.*(?:hidden or clipped ink|missing from the close-up tour)/);
    } finally {await oldInference.close();}
    const scenario = project.scenarios[0]!;
    const applicable = claims.filter(c => Object.entries(c.settings ?? {}).every(([k, v]) => scenario.values[k] === v));
    const frame = (await storyFrames(scenario.Scene, applicable)).get('compare')!;
    let rejected = 0;
    for (const [width, word] of [[390, 'node address'], [1180, 'client address']] as const) {
      const label = frame.labels.find(label => label.text === word)!;
      assert.ok(label);
      const index = label.indices[0]!;
      const poisoned = await browser.newPage();
      try {
        await poisoned.addInitScript(({width, index}) => {
          document.addEventListener('rayner:step', event => {
            if (innerWidth !== width || (event as CustomEvent).detail.step !== 'compare') return;
            const svg = document.querySelector('.stage svg:not(.leaving)')!;
            const path = [...svg.children].filter(e => e.tagName.toLowerCase() !== 'defs')[index] as SVGElement;
            path.style.opacity = '0';
          });
        }, {width, index});
        await assert.rejects(reviewStoryScenario(poisoned, url, scenario, claims), /compare.*traffic-compare:.*hidden or clipped ink/);
        assert.equal(await poisoned.locator('.stage svg:not(.leaving)').evaluate((svg, index) =>
          getComputedStyle([...svg.children].filter(e => e.tagName.toLowerCase() !== 'defs')[index]!).opacity, index), '0',
          'the caption evidence is actually hidden under the served CSP');
        rejected++;
      } finally {await poisoned.close();}
    }
    assert.equal(rejected, 2, 'each source-address role is required at its actual review width');
  } finally {await browser.close(); server?.close(); await rm(dir, {recursive: true, force: true});}
});

test('320px opening paint requires each named shape and label to contribute through actual opaque layers',
  {skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for native opening occlusion checks'}, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rayner-opening-occlusion-'));
  const browser = await launch();
  let server: Awaited<ReturnType<typeof serve>> | undefined;
  try {
    await writeFile(join(dir, 'scene.ts'), `import{Scene,Rectangle,Text,Group,keyed}from'rayner';import { stage } from 'rayner/explain';import { settingsOf } from 'rayner/testing';
export default class Occlusion extends Scene{static meta={id:'occlusion',title:'Named opening paint'};
static settings=[{id:'channels',label:'Disabled paint',default:'opacity',options:[{value:'opacity',label:'Zero opacity'},{value:'color',label:'Transparent colour'}]}];async construct(){
const transparent=settingsOf(this).channels==='color';
const s=stage(this);await this.step('comparison',{caption:'The blue shape and the named value are visible.'});
const shape=new Rectangle({width:1,height:1,fill:'blue',stroke:'none'}).moveTo([-3,0]);keyed(shape,'blue-shape');shape.clipBox=[-3.6,-.6,-2.4,.6];
const label=new Text('Named value',{fontSize:.8,color:'white'}).moveTo([2,0]);label.clipBox=[-1,-.6,5,.6];
const accent=new Rectangle({width:.5,height:.5,fill:'blue',stroke:'none'}).moveTo([2,-1.5]);
const outlined=new Text('Outline',{fontSize:2}).setStyle({fill:transparent?'transparent':'white',fillOpacity:transparent?1:0,stroke:'white',strokeWidth:.03,strokeOpacity:1}).moveTo([-3,-2.5]);
const filled=new Text('Fill',{fontSize:.8}).setStyle({fill:'white',fillOpacity:1,stroke:transparent?'rgba(255,255,255,0)':'white',strokeWidth:.2,strokeOpacity:transparent?1:0}).moveTo([3,-2.5]);
const haloPlate=new Rectangle({width:4,height:1.4,fill:'red',stroke:'none'}).moveTo([0,2]);
const halo=new Text('Halo',{fontSize:.8}).setStyle({fill:'white',stroke:'red',strokeWidth:.08,paintOrder:'stroke'}).moveTo([0,2]);
const labelled=new Group(label,accent,outlined,filled,haloPlate,halo);keyed(labelled,'label-subject');s.opening(shape,labelled);
const shapeCover=new Rectangle({width:2,height:2,fill:'red',stroke:'none'}).moveTo([-3,0]).setOpacity(.2);
const labelCover=new Rectangle({width:6,height:2,fill:'red',stroke:'none'}).moveTo([2,0]).setOpacity(.2);
const halfCover=new Rectangle({width:3,height:2,fill:'green',stroke:'none'}).moveTo([3.5,0]).setOpacity(.2);
const thinCover=new Rectangle({width:.1,height:2,fill:'yellow',stroke:'none'}).moveTo([2.5,0]).setOpacity(.2);
const haloCover=new Rectangle({width:4,height:1.4,fill:'orange',stroke:'none'}).moveTo([0,2]).setOpacity(.2);
this.add(shape,labelled,shapeCover,labelCover,halfCover,thinCover,haloCover);}}`);
    const project = await collectProject(dir, {write: false}), scenario = project.scenarios[0]!;
    const claims = [{step: 'comparison', opening: true, targets: [{key: 'blue-shape'}, {key: 'label-subject'}]}];
    await buildExplainer(project, join(dir, 'scene.html'));
    server = await serve(dir, 0, 'scene.html');
    const url = server.url + '/scene.html';
    assert.deepEqual(project.scenarios.map(v => v.values.channels), ['opacity', 'color']);
    const page = await browser.newPage();
    for (const sample of project.scenarios) {
      const rows = await reviewStoryScenario(page, url, sample, claims);
      const receipt = rows.find(row => row.width === 390)!.openingAt320!;
      assert.ok(receipt.reviewed && receipt.minimumLabelPx! >= 12, 'translucent layers preserve painted facts and the label floor');
      assert.deepEqual(receipt.labels, ['Named value', 'Outline', 'Fill', 'Halo'],
        'outline-only, disabled-stroke and halo-backed labels retain their actual glyph cores');
    }
    await page.close();
    for (const [which, missing] of [['shape', /missing or obscured paint: blue-shape/],
      ['label', /missing or obscured paint: label Named value/],
      ['partial', /missing or obscured paint: label Named value/],
      ['thin', /missing or obscured paint: label Named value/],
      ['halo', /missing or obscured paint: label Halo/]] as const) {
      const poisoned = await browser.newPage();
      try {
        await poisoned.addInitScript(which => document.addEventListener('rayner:step', () => {
          if (innerWidth !== 320) return;
          const covers = ([...document.querySelectorAll('.stage svg:not(.leaving) path[fill="red"]')] as SVGElement[]).filter(path => Number(getComputedStyle(path).opacity) === .2);
          const cover = which === 'halo' ? document.querySelector('.stage svg:not(.leaving) path[fill="orange"]') as SVGElement : which === 'partial' || which === 'thin'
            ? document.querySelector(`.stage svg:not(.leaving) path[fill="${which === 'partial' ? 'green' : 'yellow'}"]`) as SVGElement
            : covers[which === 'shape' ? 0 : 1]!;
          const before = getComputedStyle(cover).opacity;
          cover.style.opacity = '1';
          (window as unknown as {occlusionControl: string[]}).occlusionControl = [before, getComputedStyle(cover).opacity];
        }), which);
        await assert.rejects(reviewStoryScenario(poisoned, url, scenario, claims), missing, which);
        assert.deepEqual(await poisoned.evaluate(() =>
          (window as unknown as {occlusionControl: string[]}).occlusionControl), ['0.2', '1'],
        'the cover begins translucent, and CSSOM poison applies under the served CSP');
      } finally { await poisoned.close(); }
    }
    const frame = (await storyFrames(scenario.Scene, claims)).get('comparison')!;
    const labelIndices = frame.labels.find(label => label.text === 'Named value')!.indices;
    const shapeIndices = frame.targets.find(target => target.name === 'blue-shape')!.indices;
    for (const effect of ['mask', 'filter', 'ancestor-filter', 'path', 'shape-mask', 'shape-path', 'gradient', 'round-clip'] as const) {
      const poisoned = await browser.newPage();
      try {
        await poisoned.addInitScript(({effect, indices}) => document.addEventListener('rayner:step', () => {
          if (innerWidth !== 320) return;
          const svg = document.querySelector('.stage svg:not(.leaving)') as SVGSVGElement;
          let defs = svg.querySelector('defs');
          if (!defs) { defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs'); svg.prepend(defs); }
          const mask = document.createElementNS('http://www.w3.org/2000/svg', 'mask');
          mask.id = 'erased-word-middle'; mask.setAttribute('maskContentUnits', 'objectBoundingBox');
          mask.innerHTML = '<rect x="0" y="0" width="1" height="1" fill="white"/><rect x=".35" y="0" width=".3" height="1" fill="black"/>';
          defs.append(mask);
          const gradient = document.createElementNS('http://www.w3.org/2000/svg', 'linearGradient');
          gradient.id = 'erased-word-gradient';
          gradient.innerHTML = '<stop offset="0" stop-color="white"/><stop offset=".35" stop-color="white"/><stop offset=".35" stop-color="white" stop-opacity="0"/><stop offset=".65" stop-color="white" stop-opacity="0"/><stop offset=".65" stop-color="white"/><stop offset="1" stop-color="white"/>';
          defs.append(gradient);
          const paths = [...svg.children].filter(element => element.tagName.toLowerCase() !== 'defs') as SVGElement[];
          const label = paths[indices[0]!]!, before = getComputedStyle(label).maskImage;
          for (const index of indices) {
            if (effect === 'mask' || effect === 'shape-mask') paths[index]!.style.mask = 'url(#erased-word-middle)';
            else if (effect === 'filter') paths[index]!.style.filter = 'opacity(1)';
            else if (effect === 'gradient') paths[index]!.style.fill = 'url(#erased-word-gradient)';
            else if (effect === 'path') paths[index]!.style.setProperty('d', 'path("M -500 -500 L500 -500 L500 500 L-500 500 Z")');
            else if (effect === 'shape-path') {
              const box = (paths[index] as SVGGraphicsElement).getBBox();
              paths[index]!.style.setProperty('d', `path("M ${box.x} ${box.y} L ${box.x + box.width} ${box.y} L ${box.x + box.width} ${box.y + box.height} Z")`);
            }
          }
          let roundClip: SVGElement | undefined;
          if (effect === 'round-clip') {
            const id = /^url\(#([^)]*)\)$/.exec(label.getAttribute('clip-path')!)![1]!;
            roundClip = svg.querySelector(`[id="${id}"] rect`)! as SVGElement;
            roundClip.style.setProperty('rx', '50%'); roundClip.style.setProperty('ry', '50%');
          }
          if (effect === 'ancestor-filter') svg.parentElement!.style.filter = 'opacity(1)';
          const target = effect === 'ancestor-filter' ? svg.parentElement! : label;
          (window as unknown as {effectControl: string[]}).effectControl = [before,
            roundClip ? getComputedStyle(roundClip).getPropertyValue('rx') : getComputedStyle(target).getPropertyValue(
              effect.endsWith('mask') ? 'mask-image' : effect.endsWith('path') ? 'd' : effect === 'gradient' ? 'fill' : 'filter')];
        }), {effect, indices: effect.startsWith('shape-') ? shapeIndices : labelIndices});
        await assert.rejects(reviewStoryScenario(poisoned, url, scenario, claims), effect.endsWith('path')
          ? /(?:label Named value|blue-shape): CSS overrides declared subject path/
          : effect === 'gradient' ? /label Named value: unsupported paint server/
          : effect === 'round-clip' ? /label-subject has hidden or clipped ink/
          : /(?:label Named value|blue-shape): unsupported mask\/filter/);
        const control = await poisoned.evaluate(() => (window as unknown as {effectControl: string[]}).effectControl);
        assert.equal(control[0], 'none', 'the label starts without a mask');
        assert.notEqual(control[1], 'none', 'the intended CSSOM effect applies under the served CSP');
      } finally { await poisoned.close(); }
    }
  } finally { await browser.close(); server?.close(); await rm(dir, {recursive: true, force: true}); }
});

test('a thick highlighted outline remains reachable above the heading boundary throughout its phone tour',
  {skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for native painted-stroke coverage'}, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rayner-stroke-tour-'));
  const browser = await launch();
  let server: Awaited<ReturnType<typeof serve>> | undefined;
  try {
    await writeFile(join(dir, 'scene.ts'), `import{Scene,Rectangle,Text,keyed}from'rayner';import{emphasises}from${JSON.stringify(join(ROOT, 'explain/look.ts'))};
export default class StrokeTour extends Scene{static meta={id:'stroke-tour',title:'The entire outlined region'};async construct(){
await this.step('outlined',{caption:'The red outline surrounds the region.'});
const heading=new Rectangle({width:12,height:.6,fill:'gray',stroke:'none'}).moveTo([0,3.5]);heading.role='heading';
const outline=new Rectangle({width:7.6,height:7.6,fill:'none',stroke:'red',strokeWidth:.126}).moveTo([-3.95,-.6]);keyed(outline,'outlined-region');
const label=new Text('Region',{fontSize:.2}).moveTo([-4,0]);this.add(heading,outline,label);
await this.step('refocus',{caption:'The outline stays while Region becomes Area.'});label.setText('Area');
emphasises(this,()=>[[outline,'same region, newly focused']]);}}`);
    const project = await collectProject(dir, {write: false});
    await buildExplainer(project, join(dir, 'scene.html'));
    server = await serve(dir, 0, 'scene.html');
    const page = await browser.newPage();
    const rows = await reviewStoryScenario(page, server.url + '/scene.html', project.scenarios[0]!,
      [{step: 'outlined', targets: [{key: 'outlined-region', paint: 'stroke'}, {text: 'Region'}]},
        {step: 'refocus', targets: [{key: 'outlined-region', paint: 'stroke'}, {text: 'Area'}]}]);
    assert.deepEqual(rows.map(row => [row.step, row.width]), [['outlined', 390], ['refocus', 390], ['outlined', 1180], ['refocus', 1180]]);
    // A label small enough that even the phone's taller stage needs a tour of several close-ups.
    assert.ok(rows[0]!.views > 1, 'the phone assertion covers the whole tour, not an unzoomed overview');
  } finally { await browser.close(); server?.close(); await rm(dir, {recursive: true, force: true}); }
});

test('ordinary story subjects require composited glyph cores at desktop, phone, framed and reachable tour stops',
  {skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for ordinary composited subject checks'}, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rayner-ordinary-occlusion-'));
  const browser = await launch();
  let server: Awaited<ReturnType<typeof serve>> | undefined;
  try {
    await writeFile(join(dir, 'scene.ts'), `import{Scene,Text,Circle,Group,Rectangle}from'rayner';import { stage } from 'rayner/explain';import { settingsOf } from 'rayner/testing';
export default class Reading extends Scene{static meta={id:'ordinary-paint',title:'Read the gauge'};
static settings=[{id:'order',label:'Paint',default:'exposed',options:['exposed','hidden','partial','thin','dim'].map(value=>({value,label:value}))}];
async construct(){const s=stage(this,{heading:'The gauge'}),order=settingsOf(this).order;await this.step('read',{caption:'The gauge reads SIX.'});
const label=new Text('SIX',{fontSize:.8,color:'#f53a47'}),card=new Circle({radius:1.5,fill:'#1f3261',stroke:'none'});
if(order==='dim')label.setOpacity(.25);
this.add(new Group(...(order==='hidden'?[label,card]:[card,label])),new Rectangle({width:3,height:2,fill:'white',stroke:'none'}).setOpacity(.2));
if(order==='partial'||order==='thin')this.add(new Rectangle({width:order==='thin'?.08:.7,height:2,fill:'white',stroke:'none'}).moveTo([.25,0]));
await this.step('tour',{caption:'Read both far apart values.'});await s.clear();
this.add(new Text('Left',{fontSize:.2}).moveTo([-5,0]),new Text('Right',{fontSize:.2}).moveTo([5,0]),new Rectangle({width:2,height:1,fill:'white',stroke:'none'}).setOpacity(.2).moveTo([5,0]));}}`);
    const project = await collectProject(dir, {write: false}), exposed = project.scenarios[0]!;
    const claims = [{step:'read',targets:[{text:'SIX'}]}, {step:'tour',targets:[{text:'Left'},{text:'Right'}]}];
    await buildExplainer(project, join(dir, 'scene.html'));
    await buildLoader(join(dir, 'loader.js'));
    server = await serve(dir, 0, 'scene.html');
    const url = server.url + '/scene.html', page = await browser.newPage();
    const rows = await reviewStoryScenario(page, url, exposed, claims);
    assert.equal(rows.length, 4);
    assert.ok(rows.find(row => row.step === 'tour' && row.width === 390)!.views > 1, 'the obligation reaches a real detail stop');
    assert.deepEqual(rows.filter(row => row.step === 'read').map(row => row.targets), [['SIX'], ['SIX']]);
    const framed = await reviewStoryScenario(page, url, exposed, claims, undefined, undefined, true);
    assert.equal(framed.length, 2);
    assert.deepEqual(framed[0]!.targets, ['SIX']);
    await page.setViewportSize({width:390,height:844});
    await page.goto(url + '?step=read'); await page.waitForSelector('[data-ready=true]');
    await page.locator('.leaving').waitFor({state:'detached'});
    const frame = (await storyFrames(exposed.Scene, claims)).get('read')!;
    assert.ok(frame.chrome.length, 'the fixture has stage heading records omitted on a phone');
    assert.ok((await inspectStoryFrame(page, frame)).ink.every(ink => ink.painted), 'omitted chrome keeps the real glyph slots aligned');
    await assert.rejects(inspectStoryFrame(page, {...frame, targets:[...frame.targets,
      {name:'omitted heading',indices:frame.chrome,opening:false}]}), /record .* is not drawn on this stage/,
      'an omitted required record cannot receive vacuous composited credit');
    const dim = project.scenarios.find(sample => sample.values.order === 'dim')!;
    assert.equal((await reviewStoryScenario(page, url, dim, claims)).length, 4, 'explicit dimming keeps its own unobscured reference');
    for (const order of ['hidden', 'partial', 'thin']) {
      const scenario = project.scenarios.find(sample => sample.values.order === order)!;
      await assert.rejects(reviewStoryScenario(page, url, scenario, claims), /read at 390px: SIX.*missing or obscured paint/, order);
      if (order === 'hidden') {
        await assert.rejects(reviewStoryScenario(page, url, scenario, claims, undefined, undefined, true), /read at 390px: SIX.*missing or obscured paint/);
        // Independent native snapshots establish that this is zero visible
        // contribution, not a style/geometry refusal. Never print pixel buffers.
        const {renderFrame} = await import('../../src/index.ts');
        const {rasterize} = await import('../../tools/lib/explain-raster.ts');
        const scene = await renderFrame(scenario.Scene, scenario.trace.steps[0]!.frame1);
        const hidden = toSvgString(scene, {width:1280});
        const glyphs = [...hidden.matchAll(/<path\b[^>]*\bfill="#f53a47"[^>]*>/g)].map(match => match[0]);
        assert.equal(glyphs.length, 3);
        const removed = glyphs.reduce((svg, glyph) => svg.replace(glyph, ''), hidden);
        const front = removed.replace('</svg>', glyphs.join('') + '</svg>');
        const native = await Promise.all([hidden, removed, front].map(async svg => Buffer.from((await rasterize(svg)).pixels)));
        assert.equal(native[0]!.equals(native[1]!), true, 'covered glyphs contribute no native pixels');
        assert.equal(native[2]!.equals(native[1]!), false, 'the same glyphs contribute when painted last');
      }
    }
    for (const mode of ['desktop', 'tour'] as const) {
      const poisoned = await browser.newPage();
      try {
        await poisoned.addInitScript(mode => document.addEventListener('rayner:step', event => {
          const step = (event as CustomEvent).detail.step;
          if (mode === 'desktop' && (innerWidth !== 1180 || step !== 'read')) return;
          if (mode === 'tour' && step !== 'tour') return;
          const svg = document.querySelector('.stage svg:not(.leaving)') as SVGSVGElement;
          const cover = svg.querySelector('path[fill="white"][opacity="0.2"]') as SVGGraphicsElement;
          const before = getComputedStyle(cover).opacity;
          const hide = () => {
            const v = svg.viewBox.baseVal, box = cover.getBoundingClientRect(), stage = svg.parentElement!.getBoundingClientRect();
            const reachable = mode === 'desktop' || (v.width < 12000 && box.left < stage.right && box.right > stage.left);
            cover.style.opacity = reachable ? '1' : '';
            if (reachable) (window as unknown as {ordinaryControl:string[]}).ordinaryControl = [before, getComputedStyle(cover).opacity];
          };
          new MutationObserver(hide).observe(svg, {attributes:true,attributeFilter:['viewBox']}); hide();
        }), mode);
        await assert.rejects(reviewStoryScenario(poisoned, url, exposed, claims), mode === 'desktop'
          ? /read at 1180px: SIX.*missing or obscured paint/
          : /tour at 390px: Right.*missing from the close-up tour/);
        assert.deepEqual(await poisoned.evaluate(() => (window as unknown as {ordinaryControl:string[]}).ordinaryControl), ['0.2', '1'], 'the translucent positive control becomes an opaque CSSOM layer at the credited stop');
      } finally {await poisoned.close();}
    }
  } finally {await browser.close(); server?.close(); await rm(dir, {recursive:true,force:true});}
});

test('live subject review uses the same composited label proof in standalone and framed readers',
  {skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for live composited subject checks'}, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rayner-live-occlusion-'));
  const browser = await launch();
  let server: Awaited<ReturnType<typeof serve>> | undefined;
  try {
    await writeFile(join(dir, 'scene.ts'), `import{Scene,Text,Circle,Group,keyed}from'rayner';import { Machine, stage } from 'rayner/explain';import { settingsOf } from 'rayner/testing';
export default class LiveReading extends Scene{static meta={id:'live-paint',title:'Read the response'};state={done:false};
static settings=[{id:'order',label:'Paint',default:'exposed',options:['exposed','hidden'].map(value=>({value,label:value}))}];
async construct(){const s=stage(this),hidden=settingsOf(this).order==='hidden';
const picture=await s.present({add:st=>{const label=new Text(st.done?'SIX':'ONE',{fontSize:.8,color:'#f53a47'}),card=new Circle({radius:1.5,fill:'#1f3261',stroke:'none'});return keyed(new Group(...(hidden?[label,card]:[card,label])),'response');},runTime:0});
s.keep(picture,{describe:()=>picture.texts.join(' ')});
const machine=new Machine(this,{start:this.state,views:[picture],events:['read'],next:st=>st.done?undefined:{done:true},runTime:.2});
await this.step('offer',{caption:'Read the response.'});machine.offer();await this.wait(.1);}}`);
    const {liveSubjects, reviewLiveStates} = await import('../../tools/lib/explain-live-review.ts');
    const project = await collectProject(dir, {write:false});
    await buildExplainer(project, join(dir, 'scene.html')); await buildLoader(join(dir, 'loader.js'));
    server = await serve(dir, 0, 'scene.html');
    const page = await browser.newPage(), url = server.url + '/scene.html';
    const [exposed, hidden] = project.scenarios;
    const subjects = await liveSubjects(exposed!);
    assert.deepEqual(subjects.map(subject => subject.sent), [['read']]);
    const rows = await reviewLiveStates(page, url, exposed!, subjects);
    assert.deepEqual(rows.map(row => row.width), [390,1180]);
    assert.equal((await reviewLiveStates(page, url, exposed!, subjects, undefined, true)).length, 1);
    const obscured = await liveSubjects(hidden!);
    for (const framed of [false,true]) await assert.rejects(
      reviewLiveStates(page, url, hidden!, obscured, undefined, framed),
      /offer after \[read\] at 390px:.*missing or obscured paint/);
  } finally {await browser.close(); server?.close(); await rm(dir, {recursive:true,force:true});}
});

test('composited subjects preserve CSS individual transforms on later occluders and refuse lost ancestor context',
  {skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for native individual-transform paint checks'}, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rayner-individual-transform-'));
  const browser = await launch();
  let server: Awaited<ReturnType<typeof serve>> | undefined;
  try {
    await writeFile(join(dir, 'scene.ts'), `import{Scene,Text,Circle,Group}from'rayner';import{stage}from'rayner/explain';
export default class Reading extends Scene{static meta={id:'individual-transform',title:'Read SIX'};async construct(){const s=stage(this);
await s.present([{id:'read',title:'Read the gauge',caption:'The gauge reads SIX.',example:{answer:'SIX'},
draw:st=>new Group(new Text(st.answer,{fontSize:.8,color:'#f53a47'}),new Circle({radius:1.5,fill:'#1f3261',stroke:'none'}).moveTo([3.6,0])),describe:st=>st.answer}]);}}`);
    const project = await collectProject(dir, {write:false}), scenario = project.scenarios[0]!;
    const claims = [{step:'read',targets:[{text:'SIX'}]}];
    const frame = (await storyFrames(scenario.Scene, claims)).get('read')!;
    await buildExplainer(project, join(dir, 'scene.html')); await buildLoader(join(dir, 'loader.js'));
    server = await serve(dir, 0, 'scene.html');
    const {rasterize} = await import('../../tools/lib/explain-raster.ts');
    const url = server.url + '/scene.html';
    type Mode = 'clear' | 'exposed' | 'translate' | 'rotate' | 'scale' | 'combined' | 'offset' | 'ancestor' | 'offset-ancestor';
    const apply = (mode: Mode) => {
      const card = document.querySelector('.stage svg:not(.leaving) path[fill="#1f3261"]') as SVGGraphicsElement;
      for (const property of ['translate','rotate','scale','transform','transform-origin','transform-box','offset-path','offset-anchor','offset-rotate']) card.style.removeProperty(property);
      card.style.transformBox = 'fill-box';
      if (mode === 'translate' || mode === 'combined') card.style.translate = '-3600px 0';
      if (mode === 'rotate') {card.style.transformOrigin = '-10% 50%'; card.style.rotate = '180deg';}
      if (mode === 'scale') {card.style.transformOrigin = '100% 50%'; card.style.scale = '3';}
      if (mode === 'exposed') {card.style.translate = '1200px 0'; card.style.rotate = '90deg'; card.style.scale = '.8'; card.style.transformOrigin = '50% 50%';}
      if (mode === 'combined') {
        card.style.transformOrigin = '50% 50%'; card.style.rotate = '90deg'; card.style.scale = '1.1';
        card.style.transform = 'rotate(-90deg)';
      }
      if (mode === 'offset') {card.style.removeProperty('transform-box'); card.style.offsetPath = 'path("M -3600 0 L -3600 1000")'; card.style.offsetRotate = '0deg'; card.style.offsetAnchor = '0px 0px';}
      if (mode === 'offset-ancestor') {const ancestor = card.closest('.stage')!.parentElement!; ancestor.style.offsetPath = 'path("M 0 0 L 10 0")'; ancestor.style.offsetRotate = '0deg'; ancestor.style.offsetAnchor = '0px 0px';}
      if (mode === 'ancestor') card.closest('.stage')!.parentElement!.style.translate = '12px 0';
      const style = getComputedStyle(card);
      return {translate:style.translate, rotate:style.rotate, scale:style.scale, transform:style.transform, offset:style.offsetPath};
    };
    let nativeRows = 0;
    for (const width of [390,1180]) {
      const page = await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
      try {
        await page.goto(url + '?step=read'); await page.waitForSelector('[data-ready=true]');
        await page.locator('.leaving').waitFor({state:'detached'});
        for (const mode of ['clear','exposed','translate','rotate','scale','combined','offset'] as const) {
          const applied = await page.evaluate(apply, mode);
          if (mode !== 'clear') assert.notEqual(applied[mode === 'combined' || mode === 'exposed' ? 'translate' : mode === 'offset' ? 'offset' : mode], 'none', 'CSSOM poison applies under the served CSP');
          if (mode === 'translate') assert.equal(applied.transform, 'none', 'computed transform alone cannot observe an individual translation');
          const before = await page.locator('.stage').screenshot({animations:'disabled'});
          await page.locator('.stage path[fill="#f53a47"]').evaluateAll(paths => {for (const path of paths) (path as SVGElement).style.visibility = 'hidden';});
          const removed = await page.locator('.stage').screenshot({animations:'disabled'});
          await page.locator('.stage path[fill="#f53a47"]').evaluateAll(paths => {for (const path of paths) (path as SVGElement).style.visibility = '';});
          assert.equal(before.equals(removed), mode !== 'clear' && mode !== 'exposed', `${mode}/${width}: independent browser removal establishes actual contribution`);
          // Lower the browser's effective CTM independently to native SVG, so
          // the resvg oracle does not share the reviewer's CSS snapshot logic.
          const snapshots = await page.locator('.stage svg:not(.leaving)').evaluate(node => {
            const svg = node as SVGSVGElement, clone = svg.cloneNode(true) as SVGSVGElement;
            const card = svg.querySelector('path[fill="#1f3261"]') as SVGGraphicsElement;
            const copy = clone.querySelector('path[fill="#1f3261"]')!;
            const matrix = svg.getScreenCTM()!.inverse().multiply(card.getScreenCTM()!);
            copy.removeAttribute('style'); copy.setAttribute('transform', `matrix(${matrix.a} ${matrix.b} ${matrix.c} ${matrix.d} ${matrix.e} ${matrix.f})`);
            clone.setAttribute('width', '1280'); clone.setAttribute('height', '720');
            const actual = new XMLSerializer().serializeToString(clone);
            for (const path of clone.querySelectorAll('path[fill="#f53a47"]')) path.remove();
            return [actual, new XMLSerializer().serializeToString(clone)];
          });
          const native = await Promise.all(snapshots.map(async svg => Buffer.from((await rasterize(svg)).pixels)));
          assert.equal(native[0]!.equals(native[1]!), mode !== 'clear' && mode !== 'exposed', `${mode}/${width}: native removal agrees with the browser`);
          if (mode === 'offset') await assert.rejects(inspectStoryFrame(page, frame), /unsupported offset-path on story paint/);
          else {
            const view = await inspectStoryFrame(page, frame);
            assert.equal(view.ink.every(ink => ink.painted), mode === 'clear' || mode === 'exposed', `${mode}/${width}: review follows actual occluding paint`);
            if (mode === 'clear' || mode === 'exposed') assert.ok(verifyStoryTargets(frame, [view], 'read', width).has('SIX'));
            else assert.throws(() => verifyStoryTargets(frame, [view], 'read', width), /SIX.*missing or obscured paint/);
          }
          nativeRows++;
        }
      } finally {await page.close();}
    }
    assert.equal(nativeRows, 14, 'every transform and exposed control has both browser and native removal evidence at both widths');
    for (const mode of ['clear','exposed','translate','rotate','scale','combined','offset','ancestor','offset-ancestor'] as const) {
      const page = await browser.newPage({reducedMotion:'reduce'});
      try {
        await page.addInitScript({content: `document.addEventListener('rayner:step',()=>(${apply.toString()})(${JSON.stringify(mode)}))`});
        if (mode === 'clear' || mode === 'exposed') {
          assert.equal((await reviewStoryScenario(page, url, scenario, claims)).length, 2);
          assert.equal((await reviewStoryScenario(page, url, scenario, claims, undefined, undefined, true)).length, 1);
        } else {
          const error = mode === 'ancestor' ? /unsupported ancestor translate/ : mode.startsWith('offset') ? /unsupported (?:ancestor )?offset-path/ : /SIX.*missing or obscured paint/;
          await assert.rejects(reviewStoryScenario(page, url, scenario, claims), error, mode);
          await assert.rejects(reviewStoryScenario(page, url, scenario, claims, undefined, undefined, true), error, `${mode}/framed`);
        }
      } finally {await page.close();}
    }
  } finally {await browser.close(); server?.close(); await rm(dir, {recursive:true,force:true});}
});

test('coincident semantic carriers preserve filled copies and thicker routes while covered and unrelated copies reject',
  {skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for native coincident carrier review'}, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rayner-coincident-carriers-')), browser = await launch();
  let server: Awaited<ReturnType<typeof serve>> | undefined;
  try {
    const modes = ['fill','fill-copy','fill-covered','fill-keyed','fill-nested','fill-frame','fill-shifted','route','route-copy','route-replacement','route-covered','route-endpoints','route-plate','label','label-copy','label-covered','label-keyed','label-partial'];
    await writeFile(join(dir, 'scene.ts'), `import{Scene,Rectangle,Line,Circle,Text,Group,keyed}from'rayner';import { stage } from 'rayner/explain';import { settingsOf } from 'rayner/testing';
export default class Carriers extends Scene{static meta={id:'carriers',title:'Read the subject'};
static settings=[{id:'kind',label:'Picture',default:'fill',options:${JSON.stringify(modes)}.map(value=>({value,label:value}))}];
async construct(){stage(this);const mode=settingsOf(this).kind;await this.step('read',{caption:'The subject is shown.'});
if(mode.startsWith('fill')){const tile=()=>new Rectangle({width:2,height:1,fill:'#f53a47',stroke:'none'});this.add(mode==='fill-nested'?keyed(new Group(keyed(tile(),'part')),'tile'):keyed(tile(),'tile'));
if(mode!=='fill'){const copy=mode==='fill-nested'?keyed(new Group(keyed(tile(),'part')),'other'):mode==='fill-keyed'?keyed(tile(),'other'):mode==='fill-shifted'?tile().moveTo([4,0]):tile();if(mode==='fill-frame')copy.role='frame';this.add(copy);}
if(mode==='fill-covered'||mode==='fill-shifted')this.add(new Rectangle({width:3,height:2,fill:'white',stroke:'none'}));}
else if(mode.startsWith('route')){this.add(keyed(new Line([-4,0],[4,0],{stroke:'#f53a47',strokeWidth:.12}),'route'));
if(mode==='route-copy'||mode==='route-replacement'||mode==='route-covered')this.add(new Line([-4,0],[4,0],{stroke:'#f53a47',strokeWidth:mode==='route-copy'?.12:.27}));
if(mode==='route-endpoints')for(const x of [-4,4])this.add(new Circle({radius:.4,fill:'white',stroke:'none'}).moveTo([x,0]));
if(mode==='route-plate')this.add(new Rectangle({width:1,height:1,fill:'white',stroke:'none'}));
if(mode==='route-covered')this.add(new Rectangle({width:10,height:1,fill:'white',stroke:'none'}));}
else{const label=()=>new Text('SIX',{fontSize:.8,color:'#f53a47'});this.add(keyed(label(),'word'));
if(mode!=='label'){const copy=label();if(mode==='label-keyed')keyed(copy,'other-word');if(mode==='label-partial')copy.remove(copy.children.at(-1));this.add(copy);}
if(mode==='label-covered')this.add(new Rectangle({width:4,height:2,fill:'white',stroke:'none'}));}await this.wait(.05);}}`);
    const project = await collectProject(dir, {write:false});
    await buildExplainer(project, join(dir, 'scene.html')); await buildLoader(join(dir, 'loader.js'));
    server = await serve(dir, 0, 'scene.html');
    const url = server.url + '/scene.html';
    const {renderFrame} = await import('../../src/index.ts'), {rasterize} = await import('../../tools/lib/explain-raster.ts');
    let nativeSingle: Buffer | undefined;
    let compared = 0;
    for (const scenario of project.scenarios) {
      const kind = scenario.values.kind!, target = kind.startsWith('fill') ? {key:'tile'} : kind.startsWith('route') ? {key:'route',paint:'stroke' as const} : {text:'SIX'};
      const claims = [{step:'read',opening:true,targets:[target]}];
      const frame = (await storyFrames(scenario.Scene, claims)).get('read')!;
      const page = await browser.newPage({reducedMotion:'reduce'});
      const fails = kind.endsWith('covered') || ['fill-keyed','fill-nested','fill-frame','fill-shifted','label-keyed','label-partial'].includes(kind);
      try {
        if (fails) {
          await assert.rejects(reviewStoryScenario(page, url, scenario, claims), /missing or obscured paint|missing from the close-up tour/, kind);
          if (kind.endsWith('covered')) await assert.rejects(reviewStoryScenario(page, url, scenario, claims, undefined, undefined, true), /missing or obscured paint/, `${kind}/framed`);
        } else {
          assert.equal((await reviewStoryScenario(page, url, scenario, claims)).length, 2, kind);
          assert.equal((await reviewStoryScenario(page, url, scenario, claims, undefined, undefined, true)).length, 1, `${kind}/framed`);
        }
        if (kind === 'fill' || kind === 'fill-copy') {
          const scene = await renderFrame(scenario.Scene, scenario.trace.steps[0]!.frame1);
          const pixels = Buffer.from((await rasterize(toSvgString(scene, {width:1280}))).pixels);
          if (kind === 'fill') nativeSingle = pixels;
          else assert.equal(pixels.equals(nativeSingle!), true, 'an exact copy preserves the independent native picture on an integer pixel grid');
        }
        if (['fill-copy','route-copy','route-replacement','label-copy'].includes(kind)) assert.ok(frame.alternatives?.length, `${kind} has a source-bound coincidence class`);
        if (['fill-keyed','fill-nested','fill-frame','fill-shifted','label-keyed','label-partial'].includes(kind)) assert.equal(frame.alternatives?.length ?? 0, 0, `${kind} cannot borrow coincident semantic identity`);
        if (['fill','fill-copy','fill-covered','route-replacement','route-covered','label-copy','label-covered'].includes(kind)) {
          for (const width of [390,1180]) {
            await page.setViewportSize({width,height:900});
            await page.goto(url + '?kind=' + kind + '&step=read'); await page.waitForSelector('[data-ready=true]'); await page.locator('.leaving').waitFor({state:'detached'});
            const actual = await page.locator('.stage').screenshot({animations:'disabled'});
            await page.locator('.stage path[fill="#f53a47"],.stage path[stroke="#f53a47"]').evaluateAll(paths => {for (const path of paths) (path as SVGElement).style.visibility = 'hidden';});
            const removed = await page.locator('.stage').screenshot({animations:'disabled'});
            assert.equal(actual.equals(removed), kind.endsWith('covered'), `${kind}/${width}: remove all alternative carriers together`);
            compared++;
          }
          if (kind === 'fill-copy') {
            await page.goto(url + '?kind=fill-copy&step=read'); await page.waitForSelector('[data-ready=true]'); await page.locator('.leaving').waitFor({state:'detached'});
            await page.locator('.stage path[fill="#f53a47"]').last().evaluate(node => {(node as SVGElement).style.translate = '4000px 0';});
            await assert.rejects(inspectStoryFrame(page, frame), /coincident carriers differ in effective transform or clip/,
              'a source-coincident helper cannot borrow credit after CSS moves it elsewhere');
          }
        }
      } finally {await page.close();}
    }
    assert.equal(compared, 14, 'both widths compare seven independent native browser controls');
  } finally {await browser.close(); server?.close(); await rm(dir, {recursive:true,force:true});}
});

test('story paint snapshots stay lazy across four decoders and release image and canvas resources',
  {skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for bounded native paint snapshot checks'}, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rayner-lazy-paint-')), browser = await launch();
  let server: Awaited<ReturnType<typeof serve>> | undefined;
  try {
    await writeFile(join(dir, 'scene.ts'), `import{Scene,Text,Group,Rectangle,keyed}from'rayner';import{stage}from'rayner/explain';
export default class Labels extends Scene{static meta={id:'lazy-paint',title:'Eight visible values'};async construct(){stage(this);await this.step('read',{caption:'Read all eight values.'});
this.add(keyed(new Group(new Rectangle({width:12,height:7,fill:'none',stroke:'#888888'}),...Array.from({length:8},(_,i)=>new Text('Value '+i,{fontSize:.6}).moveTo([i%2?3:-3,2.1-Math.floor(i/2)*1.4]))),'values'),new Rectangle({width:1,height:1,fill:'#ff00ff',stroke:'none'}).moveTo([7,3]));await this.wait(.05);}}`);
    const project = await collectProject(dir, {write:false}), scenario = project.scenarios[0]!;
    const frame = (await storyFrames(scenario.Scene, [{step:'read',targets:[{key:'values'}]}])).get('read')!;
    assert.equal(frame.labels.length, 8);
    await buildExplainer(project, join(dir, 'scene.html')); server = await serve(dir, 0, 'scene.html');
    const page = await browser.newPage({viewport:{width:1000,height:800},reducedMotion:'reduce'});
    await page.addInitScript(() => {
      const state = {serialized:0,decodes:0,active:0,peak:0,firstDecodeSnapshots:0,maxAhead:0,
        images:[] as HTMLImageElement[],canvases:[] as HTMLCanvasElement[]};
      (window as unknown as {paintResources:typeof state}).paintResources = state;
      document.addEventListener('rayner:step',()=>{
        const marker=document.querySelector('.stage path[fill="#ff00ff"]') as SVGElement|null;
        // An inert, stroke:none effect exercises the singleton fallback owner.
        if(marker)marker.style.vectorEffect='non-scaling-stroke';
      });
      const serialize = XMLSerializer.prototype.serializeToString;
      XMLSerializer.prototype.serializeToString = function(node) {
        state.serialized++; state.maxAhead = Math.max(state.maxAhead,state.serialized-state.decodes);
        return serialize.call(this,node);
      };
      const create = document.createElement.bind(document);
      document.createElement = ((name: string,options?: ElementCreationOptions) => {
        const element = create(name,options);
        if (element instanceof HTMLCanvasElement) state.canvases.push(element);
        return element;
      }) as typeof document.createElement;
      const decode = HTMLImageElement.prototype.decode;
      HTMLImageElement.prototype.decode = async function() {
        const order = state.decodes++;
        if (!order) state.firstDecodeSnapshots = state.serialized;
        state.images.push(this); state.active++; state.peak = Math.max(state.peak,state.active);
        try {
          await decode.call(this);
          // Force real asynchronous interleaving while preserving native
          // decoding and pixels. No elapsed-time expectation owns the bound.
          for (let n=0;n<1+order%3;n++) await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
        } finally {state.active--;}
      };
    });
    await page.goto(server.url + '/scene.html?step=read'); await page.waitForSelector('[data-ready=true]'); await page.locator('.leaving').waitFor({state:'detached'});
    const view = await inspectStoryFrame(page, frame);
    assert.ok(verifyStoryTargets(frame,[view],'read',1000).has('values'), 'interleaved immutable native snapshots preserve all eight glyph cores and the outline');
    const resources = await page.evaluate(() => {
      const state = (window as unknown as {paintResources:{serialized:number;decodes:number;active:number;peak:number;firstDecodeSnapshots:number;maxAhead:number;images:HTMLImageElement[];canvases:HTMLCanvasElement[]}}).paintResources;
      return {...state,images:state.images.length,canvases:state.canvases.length,
        releasedImages:state.images.filter(image=>!image.hasAttribute('src')).length,
        releasedCanvases:state.canvases.filter(canvas=>canvas.width===0&&canvas.height===0).length};
    });
    assert.equal(resources.firstDecodeSnapshots, 1, 'baseline decoding starts before counterfactual snapshots are serialized');
    assert.equal(resources.maxAhead, 1, 'the metadata queue never retains eager unstarted SVG snapshots');
    assert.equal(resources.serialized, 34, 'paired outline snapshots and four identical-crop snapshots per label');
    assert.equal(resources.decodes, resources.serialized);
    assert.equal(resources.peak, 4, 'four workers may overlap, but label phases never multiply active decoders');
    assert.equal(resources.active, 0);
    assert.equal(resources.images, resources.decodes);
    assert.equal(resources.canvases, resources.decodes);
    assert.equal(resources.releasedImages, resources.decodes);
    assert.equal(resources.releasedCanvases, resources.decodes);
    const labels = ['Value 0','Value 1'].map(text => frame.labels.find(label => label.text === text)!);
    assert.ok(labels[1]!.size*Math.min(...labels[1]!.indices.map(index=>view.ink.find(ink=>ink.index===index)!.scale))>=12, 'the untouched neighbor meets the actual 12px reading floor');
    const crops = await page.locator('.stage svg:not(.leaving)').evaluate((svg, groups) => {
      const paths = [...svg.children].filter(element => element.tagName.toLowerCase() !== 'defs');
      return groups.map(indices => {
        const boxes = indices.map(index => paths[index]!.getBoundingClientRect());
        const left = Math.min(...boxes.map(box => box.left)), top = Math.min(...boxes.map(box => box.top));
        return {x:left+scrollX-2,y:top+scrollY-2,width:Math.max(...boxes.map(box=>box.right))-left+4,height:Math.max(...boxes.map(box=>box.bottom))-top+4};
      });
    }, labels.map(label => label.indices));
    const visible = await page.screenshot({clip:crops[0]!,animations:'disabled'}), neighborBefore = await page.screenshot({clip:crops[1]!,animations:'disabled'});
    await page.locator('.stage svg:not(.leaving)').evaluate((node, {indices,cover}) => {
      const svg = node as SVGSVGElement, paths = [...svg.children].filter(element => element.tagName.toLowerCase() !== 'defs') as SVGGraphicsElement[];
      const points = indices.flatMap(index => {
        const path = paths[index]!, box = path.getBBox(), matrix = svg.getScreenCTM()!.inverse().multiply(path.getScreenCTM()!);
        return [new DOMPoint(box.x,box.y).matrixTransform(matrix),new DOMPoint(box.x+box.width,box.y+box.height).matrixTransform(matrix)];
      });
      const scale = Math.hypot(svg.getScreenCTM()!.a,svg.getScreenCTM()!.b), margin = 4/scale;
      const left = Math.min(...points.map(point=>point.x))-margin, right = Math.max(...points.map(point=>point.x))+margin,
        top = Math.min(...points.map(point=>point.y))-margin, bottom = Math.max(...points.map(point=>point.y))+margin;
      const style = paths[cover]!.style;
      style.setProperty('d',`path("M ${left} ${top} L ${right} ${top} L ${right} ${bottom} L ${left} ${bottom} Z")`);
      style.transform='none';style.translate='none';style.rotate='none';style.scale='none';style.clipPath='none';
    }, {indices:labels[0]!.indices,cover:frame.records.length-1});
    const covered = await page.screenshot({clip:crops[0]!,animations:'disabled'}), neighborAfter = await page.screenshot({clip:crops[1]!,animations:'disabled'});
    await page.locator('.stage svg:not(.leaving)').evaluate((svg, indices) => {
      const paths = [...svg.children].filter(element => element.tagName.toLowerCase() !== 'defs') as SVGElement[];
      for (const index of indices) paths[index]!.style.visibility='hidden';
    }, labels[0]!.indices);
    const removed = await page.screenshot({clip:crops[0]!,animations:'disabled'});
    await page.locator('.stage svg:not(.leaving)').evaluate((svg, indices) => {
      const paths = [...svg.children].filter(element => element.tagName.toLowerCase() !== 'defs') as SVGElement[];
      for (const index of indices) paths[index]!.style.visibility='';
    }, labels[0]!.indices);
    assert.equal(covered.equals(removed),true,'a truly opaque cover leaves zero native glyph contribution');
    assert.equal(visible.equals(covered),false,'the control starts with actual visible glyphs');
    assert.equal(neighborBefore.equals(neighborAfter),true,'the readable neighboring word keeps identical native pixels');
    const local = {...frame,targets:labels.map(label=>({name:label.text,indices:label.indices,opening:false}))};
    const occluded = await inspectStoryFrame(page,local);
    assert.ok(labels[0]!.indices.every(index=>!occluded.ink.find(ink=>ink.index===index)!.painted));
    assert.ok(labels[1]!.indices.every(index=>occluded.ink.find(ink=>ink.index===index)!.painted));
    assert.throws(()=>verifyStoryTargets(local,[occluded],'read',1000),/Value 0.*missing or obscured paint/);
    await page.evaluate(() => {
      const state = (window as unknown as {paintResources:{serialized:number;decodes:number;active:number;peak:number;firstDecodeSnapshots:number;maxAhead:number;images:HTMLImageElement[];canvases:HTMLCanvasElement[]}}).paintResources;
      Object.assign(state,{serialized:0,decodes:0,active:0,peak:0,firstDecodeSnapshots:0,maxAhead:0,images:[],canvases:[]});
      const decode = HTMLImageElement.prototype.decode;
      let calls = 0, release: () => void;
      const afterFailure = new Promise<void>(resolve => {release = resolve;});
      HTMLImageElement.prototype.decode = async function() {
        const call = calls++;
        await decode.call(this);
        if (call === 2) {
          requestAnimationFrame(() => release());
          throw new Error('deliberate native decode failure');
        }
        // Hold the other real native decodes until the first failure is known,
        // so queue shutdown is independent of machine latency.
        await afterFailure;
      };
    });
    await assert.rejects(inspectStoryFrame(page, frame), /deliberate native decode failure/);
    const failed = await page.evaluate(async () => {
      const state = (window as unknown as {paintResources:{decodes:number;active:number;peak:number;images:HTMLImageElement[];canvases:HTMLCanvasElement[]}}).paintResources;
      const atFailure = {decodes:state.decodes,active:state.active};
      for (let n=0;n<4;n++) await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
      return {...atFailure,afterDecodes:state.decodes,afterActive:state.active,peak:state.peak,
        releasedImages:state.images.filter(image=>!image.hasAttribute('src')).length,
        releasedCanvases:state.canvases.filter(canvas=>canvas.width===0&&canvas.height===0).length};
    });
    assert.equal(failed.decodes, 4, 'failure leaves only four in-flight baselines; no counterfactual phase or remaining label is decoded');
    assert.equal(failed.active, 0, 'the caller receives failure only after bounded in-flight decoders settle');
    assert.equal(failed.afterActive, 0);
    assert.equal(failed.afterDecodes, failed.decodes, 'no background worker continues draining jobs after rejection');
    assert.ok(failed.peak <= 4);
    assert.equal(failed.releasedImages, failed.decodes);
    assert.equal(failed.releasedCanvases, failed.decodes);
  } finally {await browser.close(); server?.close(); await rm(dir, {recursive:true,force:true});}
});

test('context measurements preserve geometry without paint credit and partial label targets retain every glyph core',
  {skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for explicit context geometry checks'}, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rayner-context-measure-')), browser = await launch();
  let server: Awaited<ReturnType<typeof serve>> | undefined;
  try {
    await writeFile(join(dir, 'scene.ts'), `import{Scene,Text,Rectangle,keyed}from'rayner';import{stage}from'rayner/explain';
export default class Context extends Scene{static meta={id:'context-measure',title:'Read SIX'};async construct(){stage(this);await this.step('read',{caption:'Read the complete word SIX.'});
const word=new Text('SIX',{fontSize:.8}).moveTo([-2,0]);word.children[0].setStyle({fillRule:'nonzero'});keyed(word.children[0],'labels');
this.add(word,new Text('MEASURE',{fontSize:.6}).moveTo([3,2]),new Rectangle({width:3,height:1,fill:'#0000ff',stroke:'none'}).setOpacity(.2).moveTo([-2,0]));await this.wait(.05);}}`);
    const project = await collectProject(dir, {write:false}), scenario = project.scenarios[0]!;
    const frame = (await storyFrames(scenario.Scene, [{step:'read',targets:[{key:'labels'}]}])).get('read')!;
    const word = frame.labels.find(label=>label.text==='SIX')!, context = frame.labels.find(label=>label.text==='MEASURE')!;
    assert.ok(frame.targets[0]!.indices.length < word.indices.length, 'the authored key selects only part of the logical label');
    const measured = {...frame,measure:frame.labels.flatMap(label=>label.indices)};
    await buildExplainer(project, join(dir, 'scene.html')); server = await serve(dir, 0, 'scene.html');
    const page = await browser.newPage({viewport:{width:1000,height:800},reducedMotion:'reduce'});
    await page.addInitScript(()=>{
      (window as unknown as {contextDecodes:number}).contextDecodes=0;
      const decode=HTMLImageElement.prototype.decode;
      HTMLImageElement.prototype.decode=function(){(window as unknown as {contextDecodes:number}).contextDecodes++;return decode.call(this);};
    });
    await page.goto(server.url+'/scene.html?step=read');await page.waitForSelector('[data-ready=true]');await page.locator('.leaving').waitFor({state:'detached'});
    const view = await inspectStoryFrame(page,measured);
    assert.equal(await page.evaluate(()=>(window as unknown as {contextDecodes:number}).contextDecodes),4,'one baseline and three full-word snapshots; context adds no raster jobs');
    assert.deepEqual(new Set(view.ink.map(ink=>ink.index)),new Set(measured.measure),'all context and required logical glyphs retain geometry');
    assert.ok(word.indices.every(index=>view.ink.find(ink=>ink.index===index)!.painted));
    assert.ok(context.indices.every(index=>{const ink=view.ink.find(ink=>ink.index===index)!;return ink.visible&&ink.complete&&ink.scale>0&&!ink.painted;}),'measurement-only ink is visible and sized, without narrative paint credit');
    assert.ok(verifyStoryTargets(frame,[view],'read',1000).has('labels'),'a real subject named labels is still required');
    const missing = word.indices.find(index=>!frame.targets[0]!.indices.includes(index))!;
    for (const defect of ['opacity','visibility','display','fill','clip'] as const) {
      await page.locator('.stage svg:not(.leaving)').evaluate((svg,{index,defect})=>{
        const paths=[...svg.children].filter(element=>element.tagName.toLowerCase()!=='defs'),style=(paths[index] as SVGElement).style;
        style.opacity=defect==='opacity'?'0':'';style.visibility=defect==='visibility'?'hidden':'';style.display=defect==='display'?'none':'';
        style.fill=defect==='fill'?'transparent':'';style.stroke=defect==='fill'?'none':'';style.clipPath=defect==='clip'?'inset(100%)':'';
      },{index:missing,defect});
      const partial = await inspectStoryFrame(page,measured);
      assert.throws(()=>verifyStoryTargets(frame,[partial],'read',1000),/labels.*(?:hidden or clipped ink|missing or obscured paint)/,`${defect}: another glyph may not disappear when the keyed first glyph survives`);
    }
    await page.locator('.stage svg:not(.leaving)').evaluate((svg,index)=>{const paths=[...svg.children].filter(element=>element.tagName.toLowerCase()!=='defs'),style=(paths[index] as SVGElement).style;for(const property of ['opacity','visibility','display','fill','stroke','clip-path'])style.removeProperty(property);},missing);
    await page.locator('.stage path[fill="#0000ff"]').evaluate(node=>{(node as SVGElement).style.opacity='1';});
    const opaque = await page.locator('.stage').screenshot({animations:'disabled'});
    await page.locator('.stage svg:not(.leaving)').evaluate((svg,indices)=>{const paths=[...svg.children].filter(element=>element.tagName.toLowerCase()!=='defs');for(const index of indices)(paths[index] as SVGElement).style.visibility='hidden';},word.indices);
    const removed = await page.locator('.stage').screenshot({animations:'disabled'});
    assert.equal(opaque.equals(removed),true,'the unclaimed full-stack occluder really removes all native word contribution');
    await page.locator('.stage svg:not(.leaving)').evaluate((svg,indices)=>{const paths=[...svg.children].filter(element=>element.tagName.toLowerCase()!=='defs');for(const index of indices)(paths[index] as SVGElement).style.visibility='';},word.indices);
    const covered = await inspectStoryFrame(page,measured);
    assert.throws(()=>verifyStoryTargets(frame,[covered],'read',1000),/labels.*missing or obscured paint/,'unclaimed layers remain active occluders');
    assert.ok(context.indices.every(index=>{const ink=covered.ink.find(ink=>ink.index===index)!,before=view.ink.find(ink=>ink.index===index)!;return ink.visible&&ink.complete&&ink.scale===before.scale&&!ink.painted;}));
    await page.locator('.stage path[fill="#0000ff"]').evaluate(node=>{(node as SVGElement).style.offsetPath='path("M 0 0 L 10 0")';});
    await assert.rejects(inspectStoryFrame(page,measured),/unsupported offset-path/,'global unsupported-effect checks still include unclaimed layers');
    const openingClaims = [{step:'read',opening:true,targets:[{key:'labels'}]}];
    const openingPage = await browser.newPage();
    await openingPage.addInitScript(()=>{
      (window as unknown as {contextDecodes:number}).contextDecodes=0;
      const decode=HTMLImageElement.prototype.decode;
      HTMLImageElement.prototype.decode=function(){(window as unknown as {contextDecodes:number}).contextDecodes++;return decode.call(this);};
    });
    try {
      const rows = await reviewStoryScenario(openingPage,server.url+'/scene.html',scenario,openingClaims);
      assert.equal(await openingPage.evaluate(()=>(window as unknown as {contextDecodes:number}).contextDecodes),4,'the fresh desktop reviewer measures context without rasterizing it');
      const opening = rows.find(row=>row.width===390)!.openingAt320!;
      assert.ok(opening.reviewed&&opening.minimumLabelPx!>=12,'the complete keyed logical word passes the stronger opening');
    } finally {await openingPage.close();}
    const {elementSlots} = await import('../../tools/lib/explain-story-review.ts');
    const slot = elementSlots(frame,320)[missing]!;
    for (const defect of ['visibility','fill','scale'] as const) {
      const poisoned = await browser.newPage();
      try {
        await poisoned.addInitScript(({slot,defect})=>document.addEventListener('rayner:step',()=>{
          if (innerWidth!==320) return;
          const svg=document.querySelector('.stage svg:not(.leaving)')!,paths=[...svg.children].filter(element=>element.tagName.toLowerCase()!=='defs'),glyph=paths[slot] as SVGGraphicsElement;
          if(defect==='visibility')glyph.style.visibility='hidden';
          if(defect==='fill'){glyph.style.fill='transparent';glyph.style.stroke='none';}
          if(defect==='scale'){glyph.style.transformBox='fill-box';glyph.style.transformOrigin='50% 50%';glyph.style.scale='.35';}
          const style=getComputedStyle(glyph);
          (window as unknown as {logicalGlyphPoison:string}).logicalGlyphPoison=defect==='visibility'?style.visibility:defect==='fill'?style.fill:style.scale;
        }),{slot,defect});
        await assert.rejects(reviewStoryScenario(poisoned,server.url+'/scene.html',scenario,openingClaims),defect==='scale'
          ? /SIX reads at .*below 12px/ : /labels.*hidden or clipped ink/,`${defect}: the untargeted logical glyph remains an opening obligation`);
        assert.notEqual(await poisoned.evaluate(()=>(window as unknown as {logicalGlyphPoison:string}).logicalGlyphPoison),defect==='visibility'?'visible':defect==='fill'?'rgb(255, 255, 255)':'none','CSSOM poison actually applies at 320px');
      } finally {await poisoned.close();}
    }
  } finally {await browser.close();server?.close();await rm(dir,{recursive:true,force:true});}
});

test('a partial source key validates every original logical glyph before missing siblings can be dropped',async()=>{
  for(const defect of ['none','opacity','fill','draw','clip'] as const){
    class Partial extends Scene {
      override async construct(){
        await this.step('read');
        const word=new Text('SIX',{fontSize:.8});word.children[0]!.setStyle({fillRule:'nonzero'});keyed(word.children[0]!,'labels');
        const sibling=word.children.at(-1)!;
        if(defect==='opacity')sibling.setOpacity(0);
        if(defect==='fill')sibling.setStyle({fill:'none',stroke:'none'});
        if(defect==='draw')sibling.setStyle({drawFraction:0});
        if(defect==='clip')sibling.clipBox=[9,9,10,10];
        this.add(word);
      }
    }
    const keyedClaim=[{step:'read',targets:[{key:'labels'}]}],wordClaim=[{step:'read',targets:[{text:'SIX'}]}];
    if(defect==='none')assert.equal((await storyFrames(Partial,keyedClaim)).size,1);
    else for(const claim of [keyedClaim,wordClaim])await assert.rejects(storyFrames(Partial,claim),/missing glyph ink|clipped glyph ink/,`${defect}: both declarations require the complete source word`);
  }
});

test('live changed-label size uses its actually painted stop rather than a larger covered stop',
  {skip:!process.env.EXPLAIN_BROWSER&&'set EXPLAIN_BROWSER=1 for required live label size checks'},async()=>{
  const dir=await mkdtemp(join(tmpdir(),'rayner-live-painted-size-')),browser=await launch();
  let server:Awaited<ReturnType<typeof serve>>|undefined;
  try{
    await writeFile(join(dir,'scene.ts'),`import{Scene,Text,Rectangle,Group,keyed}from'rayner';import { stage, Machine } from 'rayner/explain';
export default class Sizes extends Scene{static meta={id:'painted-size',title:'Read the result'};state={done:false};async construct(){const s=stage(this);
const picture=await s.present({add:st=>keyed(new Group(new Text(st.done?'Result 1':'Result 0',{fontSize:.2}).moveTo([-4,0]),new Text(st.done?'Result 1':'Result 0',{fontSize:.2}).moveTo([-4,0]),new Text('Context',{fontSize:.8}).moveTo([4,0]),new Rectangle({width:2.2,height:.7,fill:'#0000ff',stroke:'none'}).setOpacity(.2).moveTo([-4,0])),'picture'),runTime:0});
s.keep(picture,{describe:()=>picture.texts.join(' ')});const machine=new Machine(this,{start:this.state,views:[picture],events:['read'],next:st=>st.done?undefined:{done:true},runTime:.2});
await this.step('offer',{caption:'Read the result.'});machine.offer();await this.wait(.1);}}`);
    const {liveSubjects,reviewLiveStates}=await import('../../tools/lib/explain-live-review.ts');
    const project=await collectProject(dir,{write:false}),scenario=project.scenarios[0]!;
    await buildExplainer(project,join(dir,'scene.html'));server=await serve(dir,0,'scene.html');
    const subjects=await liveSubjects(scenario);assert.equal(subjects.length,1);
    const page=await browser.newPage();
    const rows=await reviewLiveStates(page,server.url+'/scene.html',scenario,subjects);
    assert.equal(rows.length,2);assert.ok(rows[0]!.changedLabelPx!>=12,'the clear source tour supplies a readable painted stop');
    const liveFrame=subjects[0]!.frame,word=liveFrame.labels.find(label=>label.text==='Result 1')!;
    assert.ok(liveFrame.alternatives?.some(group=>group.includes(word.indices[0]!)),'the coincident word has an authored equivalent carrier');
    const {elementSlots}=await import('../../tools/lib/explain-story-review.ts');
    const slots=Object.fromEntries([390,1180].map(width=>[width,word.indices.map(index=>elementSlots(liveFrame,width)[index]!)]));
    const alias=await browser.newPage();
    try{
      await alias.addInitScript(slots=>document.addEventListener('rayner:step',()=>{
        const svg=document.querySelector('.stage svg:not(.leaving)');if(!svg)return;
        const paths=[...svg.children].filter(element=>element.tagName.toLowerCase()!=='defs');
        for(const slot of slots[innerWidth]??[])(paths[slot] as SVGElement).style.visibility='hidden';
        (window as unknown as {aliasHidden:boolean}).aliasHidden=true;
      }),slots);
      const equivalent=await reviewLiveStates(alias,server.url+'/scene.html',scenario,subjects);
      assert.equal(equivalent.length,2);assert.ok(equivalent[0]!.changedLabelPx!>=12,'required reading size can use the visible semantic equivalent');
      assert.equal(await alias.evaluate(()=>(window as unknown as {aliasHidden:boolean}).aliasHidden),true);
    }finally{await alias.close();}
    const poisoned=await browser.newPage();
    try{
      await poisoned.addInitScript(()=>document.addEventListener('rayner:step',()=>{
        const svg=document.querySelector('.stage svg:not(.leaving)') as SVGSVGElement,cover=svg?.querySelector('path[fill="#0000ff"]') as SVGElement|null;
        if(!svg||!cover)return;
        const update=()=>{
          const enlarged=innerWidth===390&&svg.viewBox.baseVal.width<12000;
          cover.style.opacity=enlarged?'1':'';
          if(enlarged)(window as unknown as {paintedSizePoison:boolean}).paintedSizePoison=getComputedStyle(cover).opacity==='1';
        };
        new MutationObserver(update).observe(svg,{attributes:true,attributeFilter:['viewBox']});update();
      }));
      await assert.rejects(reviewLiveStates(poisoned,server.url+'/scene.html',scenario,subjects),/what the events changed reads under 12 px on a phone/);
      assert.equal(await poisoned.evaluate(()=>(window as unknown as {paintedSizePoison:boolean}).paintedSizePoison),true,'the cover becomes opaque at the actual enlarged stop');
    }finally{await poisoned.close();}
  }finally{await browser.close();server?.close();await rm(dir,{recursive:true,force:true});}
});

test('support-disjoint batches preserve each native singleton patch and local glyph peak through covers, aliases, transforms and clips',
  {skip:!process.env.EXPLAIN_BROWSER&&'set EXPLAIN_BROWSER=1 for native batch equivalence checks'},async()=>{
  const dir=await mkdtemp(join(tmpdir(),'rayner-batch-equivalence-')),browser=await launch();
  let server:Awaited<ReturnType<typeof serve>>|undefined;
  try{
    const modes=['clear','covered','partial','clip','alias','dim','halo','transform','ancestor','ancestor-covered','ancestor-clipped','fallback-filter','fallback-percent','fallback-marker','fallback-clip','fallback-animation','fallback-nonuniform','fallback-rotate','fallback-reflect'];
    await writeFile(join(dir,'scene.ts'),`import{Scene,Text,Group,Rectangle}from'rayner';import { stage } from 'rayner/explain';import { settingsOf } from 'rayner/testing';
export default class Batches extends Scene{static meta={id:'batch-equivalence',title:'Two independent words'};static settings=[{id:'mode',label:'Picture',default:'clear',options:${JSON.stringify(modes)}.map(value=>({value,label:value}))}];
async construct(){stage(this);const mode=settingsOf(this).mode;await this.step('read',{caption:'Read Fine and Full.'});
const fine=new Text('Fine',{fontSize:.7}).setStyle({fill:'none',stroke:'#ffffff',strokeWidth:.001}).moveTo([-3,1.2]);
if(mode==='dim')fine.setStyle({fill:'#ffffff',stroke:'none'}).setOpacity(.25);if(mode==='clip')fine.clipBox=[-5.5,0,-.5,2.5];
const full=new Text('Full',{fontSize:.9,color:'#ffffff'}).moveTo([3,-1.2]);if(mode==='halo')full.setStyle({stroke:'#ff0000',strokeWidth:.08,paintOrder:'stroke'});
this.add(new Group(fine,full,...(mode==='alias'?[fine.copy()]:[])),new Rectangle({width:mode==='partial'?.7:3,height:2,fill:'#0000ff',stroke:'none'}).setOpacity(mode==='covered'||mode==='partial'||mode==='ancestor-covered'?1:.2).moveTo([-3,1.2]),new Rectangle({width:.2,height:.2,fill:'#ff00ff',stroke:'none'}).moveTo([7,3]));await this.wait(.05);}}`);
    const project=await collectProject(dir,{write:false});await buildExplainer(project,join(dir,'scene.html'));server=await serve(dir,0,'scene.html');
    let comparisons=0;
    for(const scenario of project.scenarios){
      const mode=scenario.values.mode!,frame=(await storyFrames(scenario.Scene,[{step:'read',targets:[{text:'Fine'},{text:'Full'}]}])).get('read')!;
      const jobs=[...new Map(frame.labels.filter(label=>['Fine','Full'].includes(label.text)).map(label=>{
        const indices=[...new Set(label.indices.flatMap(index=>frame.alternatives?.find(group=>group.includes(index))??[index]))].sort((a,b)=>a-b);
        return [indices.join(','),{key:indices.join(','),indices}];
      })).values()];assert.equal(jobs.length,2);
      const page=await browser.newPage({viewport:{width:1000,height:800},reducedMotion:'reduce'});
      try{
        await page.goto(server.url+'/scene.html?mode='+mode+'&step=read');await page.waitForSelector('[data-ready=true]');await page.locator('.leaving').waitFor({state:'detached'});
        if(mode==='transform')await page.locator('.stage svg:not(.leaving)').evaluate((svg,indices)=>{
          const paths=[...svg.children].filter(element=>element.tagName.toLowerCase()!=='defs') as SVGElement[];
          for(const index of indices){paths[index]!.style.transformBox='fill-box';paths[index]!.style.transformOrigin='50% 50%';paths[index]!.style.transform='rotate(4deg)';paths[index]!.style.translate='80px 0';}
        },jobs[0]!.indices);
        if(mode.startsWith('ancestor'))await page.locator('.frame').evaluate((node,clipped)=>{
          const element=node as HTMLElement;element.style.border='1px solid transparent';element.style.padding='1px';element.style.transformOrigin='0 0';element.style.transform='translate(3px,2px) scale(1.01)';
          if(clipped){element.style.width='450px';element.style.overflowX='clip';(element.querySelector('.stage') as HTMLElement).style.width='968px';}
        },mode==='ancestor-clipped');
        if(mode.startsWith('fallback'))await page.locator('.stage path[fill="#ff00ff"]').evaluate((node,mode)=>{
          const marker=node as SVGElement;
          if(mode==='fallback-filter')marker.style.filter='opacity(1)';
          if(mode==='fallback-percent')marker.style.strokeWidth='2%';
          if(mode==='fallback-marker')marker.style.markerStart='url(#missing-inert-marker)';
          if(mode==='fallback-clip')marker.style.clipPath='circle(50%)';
          if(mode==='fallback-animation')marker.animate([{opacity:1},{opacity:1}],{duration:10000,iterations:Infinity});
          const parent=marker.closest('.frame') as HTMLElement;
          if(mode==='fallback-nonuniform')parent.style.transform='scale(1.01,.99)';
          if(mode==='fallback-rotate')parent.style.transform='rotate(2deg)';
          if(mode==='fallback-reflect')parent.style.transform='scale(-1,1)';
        },mode);
        await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
        await page.locator('.stage svg:not(.leaving)').evaluate((node,jobs)=>{
          const svg=node as SVGSVGElement,original=[...svg.children].filter(element=>element.tagName.toLowerCase()!=='defs').map(element=>element.getAttribute('d')!);
          const state={records:[] as {phase:string;keys:string[];region:{left:number;top:number;width:number;height:number};pixels:Uint8ClampedArray}[],jobs,original};
          (window as unknown as {batchPixels:typeof state}).batchPixels=state;
          const drawn=new WeakMap<CanvasRenderingContext2D,string>(),draw=CanvasRenderingContext2D.prototype.drawImage,read=CanvasRenderingContext2D.prototype.getImageData;
          CanvasRenderingContext2D.prototype.drawImage=(function(this:CanvasRenderingContext2D,...args:Parameters<typeof draw>){if(args[0] instanceof HTMLImageElement)drawn.set(this,args[0].src);return Reflect.apply(draw,this,args);}) as typeof draw;
          CanvasRenderingContext2D.prototype.getImageData=function(...args:Parameters<typeof read>){
            const result=Reflect.apply(read,this,args) as ImageData,source=drawn.get(this);if(!source)return result;
            const document=new DOMParser().parseFromString(decodeURIComponent(source.slice(source.indexOf(',')+1)),'image/svg+xml'),root=document.documentElement as unknown as SVGSVGElement;
            const nested=root.firstElementChild?.tagName.toLowerCase()==='svg',inner=nested?root.firstElementChild!:root,paths=[...inner.children].filter(element=>element.tagName.toLowerCase()!=='defs') as SVGElement[];
            const used=new Set<number>(),order=paths.map(path=>{const index=original.findIndex((d,i)=>!used.has(i)&&d===path.getAttribute('d'));used.add(index);return index;});
            const byIndex=new Map(order.map((index,i)=>[index,paths[i]!]));
            // DOMParser inherits the served page's style CSP. Read serialized
            // declarations as data, never rely on applying those inline styles.
            const property=(index:number,name:string)=>{
              const declaration=(byIndex.get(index)!.getAttribute('style')??'').split(';').find(part=>part.slice(0,part.indexOf(':')).trim()===name);
              return declaration?.slice(declaration.indexOf(':')+1).trim()??'';
            };
            const black=(value:string)=>value==='#000000'||value==='black'||value==='rgb(0, 0, 0)';
            const masked=jobs.filter(job=>job.indices.every(index=>property(index,'display')!=='none'&&(black(property(index,'fill'))||black(property(index,'stroke')))));
            const removed=jobs.filter(job=>job.indices.every(index=>property(index,'display')==='none'));
            const suffix=new Set(order.slice(order.indexOf(original.length-1)+1)),moved=jobs.filter(job=>job.indices.every(index=>suffix.has(index)));
            const phase=masked.length?'mask':removed.length?'removed':moved.length?'last':'baseline',selected=phase==='mask'?masked:phase==='removed'?removed:phase==='last'?moved:jobs;
            const box=nested?root.viewBox.baseVal:null,region=box?{left:box.x,top:box.y,width:box.width,height:box.height}:{left:0,top:0,width:result.width,height:result.height};
            state.records.push({phase,keys:selected.map(job=>job.key),region,pixels:result.data});return result;
          };
        },jobs);
        const batched=await inspectStoryFrame(page,frame);
        const batchCount=await page.evaluate(()=>{const state=(window as unknown as {batchPixels:{records:unknown[];batch?:unknown[]}}).batchPixels;state.batch=state.records;state.records=[];return state.batch.length;});
        assert.equal(batchCount,mode.startsWith('fallback')?8:4,`${mode}: ambiguous effects preserve singletons; independent supported words batch`);
        await page.locator('.stage path[fill="#ff00ff"]').evaluate(node=>{(node as SVGElement).style.vectorEffect='non-scaling-stroke';});
        const singleton=await inspectStoryFrame(page,frame);
        assert.deepEqual(batched.ink.map(ink=>[ink.index,ink.painted]),singleton.ink.map(ink=>[ink.index,ink.painted]),`${mode}: independent subject verdicts match`);
        const compared=await page.evaluate(()=>{
          type Raster={phase:string;keys:string[];region:{left:number;top:number;width:number;height:number};pixels:Uint8ClampedArray};
          const state=(window as unknown as {batchPixels:{records:Raster[];batch:Raster[];jobs:{key:string;indices:number[]}[]}}).batchPixels;
          if(state.records.length!==8)throw new Error('singleton image count '+state.records.length);
          const same=(a:Uint8ClampedArray,b:Uint8ClampedArray)=>a.length===b.length&&a.every((value,index)=>value===b[index]);

          let count=0;
          for(const job of state.jobs)for(const phase of ['baseline','removed','last','mask']){
            const matching=(records:Raster[])=>{
              const removed=records.find(record=>record.phase==='removed'&&record.keys.includes(job.key));
              return records.find(record=>record.phase===phase&&(phase==='baseline'?
                JSON.stringify(record.region)===JSON.stringify(removed?.region):record.keys.includes(job.key)));
            };
            const single=matching(state.records),group=matching(state.batch);
            if(!single||!group)throw new Error('missing '+phase+' '+job.key+' '+JSON.stringify({batch:state.batch.map(r=>({phase:r.phase,keys:r.keys})),single:state.records.map(r=>({phase:r.phase,keys:r.keys}))}));
            const {region}=single,patch=new Uint8ClampedArray(region.width*region.height*4);
            if(region.left<group.region.left||region.top<group.region.top||region.left+region.width>group.region.left+group.region.width||region.top+region.height>group.region.top+group.region.height)throw new Error('comparison grid escaped batch');
            for(let row=0;row<region.height;row++){const start=((region.top-group.region.top+row)*group.region.width+region.left-group.region.left)*4;patch.set(group.pixels.subarray(start,start+region.width*4),row*region.width*4);}
            if(!same(patch,single.pixels))throw new Error('native pixel mismatch '+phase+' '+job.key);
            count++;
          }
          return count;
        });
        assert.equal(compared,8);comparisons+=compared;
        const fine=frame.labels.find(label=>label.text==='Fine')!,full=frame.labels.find(label=>label.text==='Full')!;
        assert.ok(full.indices.every(index=>batched.ink.find(ink=>ink.index===index)!.painted)||mode==='ancestor-clipped'||['fallback-nonuniform','fallback-rotate','fallback-reflect'].includes(mode),`${mode}: filled neighbor retains native core`);
        if(['covered','partial','ancestor-covered'].includes(mode))assert.ok(fine.indices.every(index=>!batched.ink.find(ink=>ink.index===index)!.painted),`${mode}: an obscured subject cannot borrow its clear neighbor's core`);
        else if(mode!=='ancestor-clipped'&&!['fallback-nonuniform','fallback-rotate','fallback-reflect'].includes(mode))assert.ok(fine.indices.every(index=>batched.ink.find(ink=>ink.index===index)!.painted),`${mode}: its own low peak defines the thin outline's glyph core`);
      }finally{await page.close();}
    }
    assert.equal(comparisons,modes.length*8,'all local singleton phase pixels compared for every subject and fixture');
  }finally{await browser.close();server?.close();await rm(dir,{recursive:true,force:true});}
});

test('disjoint ink cannot batch when another changed support enters its comparison rectangle',
  {skip:!process.env.EXPLAIN_BROWSER&&'set EXPLAIN_BROWSER=1 for batch comparison-hole controls'},async()=>{
  const dir=await mkdtemp(join(tmpdir(),'rayner-batch-holes-')),browser=await launch();let server:Awaited<ReturnType<typeof serve>>|undefined;
  try{
    await writeFile(join(dir,'scene.ts'),`import{Scene,Rectangle,keyed}from'rayner';import{stage}from'rayner/explain';
export default class Holes extends Scene{static meta={id:'comparison-holes',title:'Independent outlines'};async construct(){stage(this);await this.step('read');
this.add(keyed(new Rectangle({width:4,height:4,fill:'none',stroke:'#f53a47',strokeWidth:.05}).moveTo([-2,0]),'outer'),keyed(new Rectangle({width:1,height:1,fill:'none',stroke:'#00ff00',strokeWidth:.05}).moveTo([-2,0]),'inner'),new Rectangle({width:4.05,height:4.05,fill:'none',stroke:'#ffffff',strokeWidth:.3}).moveTo([-2,0]));await this.wait(.05);}}`);
    const project=await collectProject(dir,{write:false}),scenario=project.scenarios[0]!,frame=(await storyFrames(scenario.Scene,[{step:'read',targets:[{key:'outer',paint:'stroke'},{key:'inner',paint:'stroke'}]}])).get('read')!;
    await buildExplainer(project,join(dir,'scene.html'));server=await serve(dir,0,'scene.html');const page=await browser.newPage({viewport:{width:1000,height:800},reducedMotion:'reduce'});
    await page.addInitScript(()=>{(window as unknown as {holeDecodes:number}).holeDecodes=0;const decode=HTMLImageElement.prototype.decode;HTMLImageElement.prototype.decode=function(){(window as unknown as {holeDecodes:number}).holeDecodes++;return decode.call(this);};});
    await page.goto(server.url+'/scene.html?step=read');await page.waitForSelector('[data-ready=true]');await page.locator('.leaving').waitFor({state:'detached'});
    const before=await page.locator('.stage').screenshot({animations:'disabled'});
    await page.locator('.stage path[stroke="#f53a47"]').evaluate(node=>{(node as SVGElement).style.visibility='hidden';});
    const removed=await page.locator('.stage').screenshot({animations:'disabled'});assert.equal(before.equals(removed),true,'the wider white outline truly covers every red pixel');
    await page.locator('.stage path[stroke="#f53a47"]').evaluate(node=>{(node as SVGElement).style.visibility='';});
    const view=await inspectStoryFrame(page,frame),red=frame.records.findIndex(record=>record.attrs.stroke==='#f53a47'),green=frame.records.findIndex(record=>record.attrs.stroke==='#00ff00');
    assert.equal(view.ink.find(ink=>ink.index===red)!.painted,false,'a removed neighbor inside the outline hole cannot invent outer contribution');
    assert.equal(view.ink.find(ink=>ink.index===green)!.painted,true);
    assert.equal(await page.evaluate(()=>(window as unknown as {holeDecodes:number}).holeDecodes),4,'overlapping comparison rectangles retain two identically cropped baseline/removal pairs');
    assert.throws(()=>verifyStoryTargets(frame,[view],'read',1000),/outer.*missing or obscured paint/);
  }finally{await browser.close();server?.close();await rm(dir,{recursive:true,force:true});}
});
