// Native parity for a negative paint proof: no carrier support reaches the bitmap.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {Page} from 'playwright-core';
import {Scene, Text, Rectangle, Line, Group, keyed} from '../../src/index.ts';
import {serializeElement} from '../../src/svg.ts';
import {loadFonts} from '../../explain/testing.ts';
import {storyFrame, inspectStoryFrame, verifyStoryTargets} from '../../tools/lib/explain-story-review.ts';
import type {StoryFrame} from '../../tools/lib/explain-story-review.ts';
import {launch} from '../../tools/lib/browser.ts';

type Support = {left: number; top: number; right: number; bottom: number};
type Metadata = {batchable: boolean; width: number; height: number; tasks: {key: string; indices: number[]; full: Support; carriers: Support[]}[]};
const guard = 'if (batchable && batch.members.length === 1)';

// Rewrite only the serialized callback in this test's Playwright observer. The
// baseline executes every original native phase; there is no production switch.
async function observed(page: Page, frame: StoryFrame, forceRaster = false) {
  let details: unknown;
  const shell = {locator(selector: string) {
    const locator = page.locator(selector);
    return {async evaluate(callback: Function, args: unknown) {
      if (args && Object.hasOwn(args, 'subjects')) {
        let source = callback.toString();
        assert.equal(source.split(guard).length, 2, 'one guarded fast path');
        if (forceRaster) source = source.replace(guard, 'if (false)');
        const native = new Function('return (' + source + ')')();
        details = await locator.evaluate(native, args);
        return details;
      }
      return locator.evaluate(callback as never, args);
    }};
  }} as unknown as Page;
  await page.evaluate(() => {(window as unknown as {decodes: number}).decodes = 0;});
  const view = await inspectStoryFrame(shell, frame);
  return {view, details, decodes: await page.evaluate(() => (window as unknown as {decodes: number}).decodes)};
}
async function metadata(page: Page, frame: StoryFrame): Promise<Metadata> {
  const stop = Symbol('metadata only'); let result: Metadata | undefined;
  const shell = {locator(selector: string) {
    const locator = page.locator(selector);
    return {async evaluate(callback: Function, args: unknown) {
      if (args && Object.hasOwn(args, 'subjects')) {
        const source = callback.toString(), end = source.indexOf('const originalPaint = elements.map');
        assert.ok(end > 0, 'current complete native-support guard');
        const projection = new Function('return (' + source.slice(0, end) + `return {batchable,width,height,tasks:tasks.map(task=>({key:task.key,indices:task.indices,full:batchable?support(task):null,carriers:batchable?task.indices.map(index=>supports[index]):[]}))};})`)();
        result = await locator.evaluate(projection, args); throw stop;
      }
      return locator.evaluate(callback as never, args);
    }};
  }} as unknown as Page;
  try {await inspectStoryFrame(shell, frame);} catch (error) {if (error !== stop) throw error;}
  assert.ok(result); return result;
}

test('strictly off-bitmap singleton evidence matches forced native raster, retaining touching, partial, alias and unsupported-style fallbacks', {
  skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for native offscreen paint parity',
}, async t => {
  await loadFonts();
  const scene = new Scene({async frame() {}});
  const word = keyed(new Text('Fine', {fontSize: .7, color: '#ffffff'}).moveTo([-2, 1]), 'word');
  const shape = keyed(new Rectangle({width: .4, height: .4, fill: '#00ff00', stroke: 'none'}), 'shape');
  const thin = new Line([2, -1], [2, 1], {stroke: '#ff0000', strokeWidth: .02});
  const alias = keyed(new Group(thin, thin.copy().setStroke('#ff0000', 1.2)), 'alias');
  const marker = new Rectangle({width: .1, height: .1, fill: '#ff00ff', stroke: 'none'}).moveTo([-6, -3]);
  scene.add(word, shape, alias, marker);
  const {frame} = await storyFrame(scene, 'read', {emphasis: new Map(), paint: []}, [{step: 'read', targets: [{key: 'word'}, {key: 'shape'}, {key: 'alias'}]}]);
  const browser = await launch(), page = await browser.newPage({viewport: {width: 400, height: 300}});
  try {
    await page.setContent(`<style>body{margin:0}.stage{width:320px;height:180px;background:#000}</style><div class="stage"><svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="-8000 -4500 16000 9000">${frame.records.map(serializeElement).join('')}</svg></div>`);
    await page.evaluate(() => {
      (window as unknown as {decodes: number}).decodes = 0;
      const decode = HTMLImageElement.prototype.decode;
      HTMLImageElement.prototype.decode = function() {(window as unknown as {decodes: number}).decodes++; return decode.call(this);};
    });
    const one = (name: string): StoryFrame => ({...frame, targets: frame.targets.filter(target => target.name === name)});
    const shapeFrame = one('shape'), wordFrame = one('word'), aliasFrame = one('alias');
    const shapeIndex = shapeFrame.targets[0]!.indices[0]!, glyphs = wordFrame.labels.find(label => label.text === 'Fine')!.indices;
    assert.equal(aliasFrame.targets.length, 1); assert.equal(aliasFrame.targets[0]!.indices.length, 2);
    assert.ok(frame.alternatives?.some(group => group.length === 2 && group.includes(aliasFrame.targets[0]!.indices[0]!)), 'real source-bound narrow/wide route carriers');
    const camera = (x = -8000) => page.locator('.stage svg').evaluate((svg, x) => svg.setAttribute('viewBox', `${x} -4500 16000 9000`), x);
    let cases = 0, optimizedDecodes = 0, forcedDecodes = 0;
    const parity = async (name: string, source: StoryFrame, expected: number, baselineCount: number) => {
      const before = await page.screenshot();
      const fast = await observed(page, source), baseline = await observed(page, source, true);
      assert.deepEqual(fast.view, baseline.view, name + ': every geometry, sourceStroke and paint field');
      assert.deepEqual(fast.details, baseline.details, name + ': exact named evidence and zero/nonzero glyph-core details');
      assert.equal(fast.decodes, expected, name + ': actual optimized SVG decodes');
      assert.equal(baseline.decodes, baselineCount, name + ': actual forced-raster decodes');
      assert.ok((await page.screenshot()).equals(before), name + ': the source pixels and styles remain intact');
      cases++; optimizedDecodes += fast.decodes; forcedDecodes += baseline.decodes;
      return fast;
    };
    await camera(-50000);
    const outside = await metadata(page, frame); assert.equal(outside.batchable, true); assert.equal(outside.tasks.length, 3);
    assert.ok(outside.tasks.every(task => task.full.left > outside.width));
    const all = await parity('all wholly outside', frame, 0, 8);
    assert.ok(all.view.ink.every(ink => !ink.painted));
    assert.throws(() => verifyStoryTargets(frame, [all.view], 'read', 320), /hidden|missing|paint/, 'negative evidence does not excuse any required claim');
    // Calibrate the full conservative shape support, including AA margin, to
    // exact native bitmap boundaries rather than assuming a DOM pixel CTM.
    await camera();
    const target = async (edge: keyof Support, wanted: number) => {
      let dx = 0, dy = 0;
      await page.locator('.stage svg').evaluate((svg, index) => ([...svg.children].filter(e => e.tagName.toLowerCase() !== 'defs')[index] as SVGElement).style.removeProperty('transform'), shapeIndex);
      for (let attempt = 0; attempt < 3; attempt++) {
        const meta = await metadata(page, shapeFrame), current = meta.tasks[0]!.full[edge];
        if (current === wanted) return meta;
        const scale = await page.locator('.stage svg').evaluate((svg, index) => {const m = ([...svg.children].filter(e => e.tagName.toLowerCase() !== 'defs')[index] as SVGGraphicsElement).getScreenCTM()!; return [m.a, m.d];}, shapeIndex);
        if (edge === 'left' || edge === 'right') dx += (wanted - current) / scale[0]!;
        else dy += (wanted - current) / scale[1]!;
        await page.locator('.stage svg').evaluate((svg, {index, dx, dy}) => {([...svg.children].filter(e => e.tagName.toLowerCase() !== 'defs')[index] as SVGElement).style.transform = `translate(${dx}px,${dy}px)`;}, {index: shapeIndex, dx, dy});
      }
      const meta = await metadata(page, shapeFrame); assert.equal(meta.tasks[0]!.full[edge], wanted); return meta;
    };
    for (const [side, edge, boundary, direction] of [['right', 'left', 320, 1], ['left', 'right', 0, -1], ['bottom', 'top', 180, 1], ['top', 'bottom', 0, -1]] as const)
      for (const [name, delta, decodes] of [['partial', -2, 2], ['touching', 0, 2], ['strictly beyond', 2, 0]] as const) {
        await target(edge, boundary + direction * delta); await parity(side + ' ' + name, shapeFrame, decodes, 2);
      }
    await page.locator('.stage svg').evaluate((svg, index) => ([...svg.children].filter(e => e.tagName.toLowerCase() !== 'defs')[index] as SVGElement).style.removeProperty('transform'), shapeIndex);
    // One carrier remains inside, so a mostly outside word/alias must raster.
    await camera(-14250);
    const aliases = await metadata(page, aliasFrame); assert.equal(aliases.batchable, true);
    assert.ok(aliases.tasks[0]!.carriers.some(s => s.left > 320) && aliases.tasks[0]!.carriers.some(s => s.left < 320));
    const visibleAlias = await parity('one visible wide alias', aliasFrame, 2, 2);
    assert.ok(aliasFrame.targets[0]!.indices.every(index => visibleAlias.view.ink.find(ink => ink.index === index)!.painted));
    await camera(-18500);
    const partial = await metadata(page, wordFrame); assert.ok(partial.tasks[0]!.full.left < 320 && partial.tasks[0]!.full.right > 320);
    await parity('partial word', wordFrame, 4, 4);
    // Any unsupported participant disables the global support proof, including
    // an unrelated path; it stays a native occluder in every counterfactual.
    await camera(-50000);
    for (const [property, value] of [['vector-effect', 'non-scaling-stroke'], ['mix-blend-mode', 'multiply'], ['filter', 'opacity(1)'], ['translate', '1% 0'], ['transform', 'rotateY(2deg)']] as const) {
      await page.locator('.stage path[fill="#ff00ff"]').evaluate((node, [property, value]) => (node as SVGElement).style.setProperty(property!, value!), [property, value]);
      assert.equal((await metadata(page, wordFrame)).batchable, false, property);
      await parity(property + ' fallback', wordFrame, 4, 4);
      await page.locator('.stage path[fill="#ff00ff"]').evaluate(node => node.removeAttribute('style'));
    }
    assert.ok(glyphs.length > 0);
    assert.equal(cases, 20); assert.equal(optimizedDecodes, 42); assert.equal(forcedDecodes, 58);
    t.diagnostic(JSON.stringify({cases, optimizedDecodes, forcedDecodes}));
  } finally {await browser.close();}
});
