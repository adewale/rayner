import test from 'node:test';
import assert from 'node:assert/strict';
import {renderAsync} from '@resvg/resvg-js';
import {Code, SurroundingRectangle, toSvgString} from '../../../src/index.ts';
import type {Box, Scene, Text} from '../../../src/index.ts';
import {loadProject} from '../../../explain/testing.ts';
import CacheMR from './scene.ts';
import {AFTER_CODE, BEFORE_CODE} from './code.ts';
import {linesBox} from './picture.ts';

const ink = (line: Text): Box[] => line.family().flatMap(part => {
  const box = !part.children.length && part.hasPoints() ? part.box() : null;
  return box ? [box] : [];
});
const overlaps = (a: Box, b: Box) => Math.min(a[2], b[2]) > Math.max(a[0], b[0]) && Math.min(a[3], b[3]) > Math.max(a[1], b[1]);
function assertClear(code: Code, outline: SurroundingRectangle) {
  const [left, bottom, right, top] = outline.box()!, half = outline.style.strokeWidth / 2 + .001;
  const stroke: Box[] = [[left - half, top - half, right + half, top + half],
    [left - half, bottom - half, right + half, bottom + half],
    [left - half, bottom - half, left + half, top + half], [right - half, bottom - half, right + half, top + half]];
  for (const [index, line] of code.lines.entries()) {
    const glyphs = ink(line); assert.ok(glyphs.length, `line ${index + 1} has glyph ink`);
    assert.ok(glyphs.every(box => stroke.every(edge => !overlaps(box, edge))), `outline crosses line ${index + 1} ink`);
  }
}
const raster = async (svg: string) => (await renderAsync(svg, {font: {loadSystemFonts: false}})).pixels;
function phone(svg: string, code: Code): string {
  const width = 366, height = 458, scale = 12 / code.lines[0]!.textSize();
  const left = code.box()![0] - .5, top = code.lines[0]!.box()![3] + 1;
  return svg.replace(/width="[^"]*"/, `width="${width}"`).replace(/height="[^"]*"/, `height="${height}"`)
    .replace(/viewBox="[^"]*"/, `viewBox="${left * 1000} ${-top * 1000} ${width / scale * 1000} ${height / scale * 1000}"`);
}
async function linePaint(scene: Pick<Scene, 'frame' | 'colors' | 'mobjects'>, code: Code, index: number, crop: (svg: string) => string) {
  // Probe a copy. The trace's resting picture must stay untouched.
  const actual = toSvgString(scene), line = code.lines[index]!;
  const blank = code.copy();
  const probe = {frame: scene.frame, colors: scene.colors, mobjects: scene.mobjects.map(part => part === code ? blank : part)};
  assert.equal(toSvgString(probe), actual, 'before removing the line, the copy paints the same scene');
  blank.lines[index]!.setOpacity(0);
  const removed = toSvgString(probe);
  const isolated = toSvgString({...scene, mobjects: [line]}, {}).replace(/^<svg[^>]*><rect[^>]*\/>/, '').replace(/<\/svg>$/, '');
  const last = removed.replace(/<\/svg>$/, isolated + '</svg>');
  const [present, absent, front] = await Promise.all([raster(crop(actual)), raster(crop(removed)), raster(crop(last))]);
  assert.ok(!present.equals(absent), 'the actual line contributes native pixels');
  return present.equals(front);
}

test('query and diff outlines clear the glyphs at rest, then the request outline follows the hit or miss through its return', async () => {
  const routes = [['hit', [2, 3, 4]], ['miss', [5, 6, 7, 8, 9, 10]]] as const;
  const checked: string[] = [];
  const project = await loadProject(CacheMR, import.meta.dirname, { async atRest(scene, step, values) {
    if (step.name !== 'diff' && step.name !== 'before') return;
    const end = step.name === 'diff' ? 3 : 1;
    const code = scene.mobjects.find((part): part is Code => part instanceof Code);
    assert.ok(code); assert.deepEqual(code.lines.map(line => line.text), step.name === 'diff' ? AFTER_CODE : BEFORE_CODE);
    const outlines = scene.mobjects.filter((part): part is SurroundingRectangle => part instanceof SurroundingRectangle);
    assert.equal(outlines.length, 1, 'the lookup outline is a single retained painted root');
    const outline = outlines[0]!;
    assertClear(code, outline);
    const legacy = new SurroundingRectangle(linesBox(code, 1, end), {...outline.style, buff: .06, cornerRadius: .06});
    assert.throws(() => assertClear(code, legacy), /outline crosses line 1 ink/, 'the former fixed padding really clips the header');
    const poisoned = {frame: scene.frame, colors: scene.colors, mobjects: scene.mobjects.map(part => part === outline ? legacy : part)};
    for (const crop of [(svg: string) => svg, (svg: string) => phone(svg, code)]) {
      for (const i of code.lines.slice(0, 5).keys()) assert.equal(await linePaint(scene, code, i, crop), true, 'every selected and adjacent line retains its complete native contribution');
      assert.equal(await linePaint(poisoned, code, 0, crop), false, 'the old outline loses actual header pixels');
    }
    checked.push(values.request + ':' + step.name);
  }});
  assert.deepEqual(checked, routes.flatMap(([request]) => [request + ':before', request + ':diff']));

  // The comparison replaces the code before the request rests. Watch its completed outline in motion.
  assert.equal(project.scenarios.length, routes.length);
  for (const [request, expected] of routes) {
    const scenario = project.scenario({request});
    let seen = false;
    await new scenario.Scene({ async frame(scene) {
      if (scene.currentStep?.name !== 'request' || seen) return;
      const code = scene.mobjects.find((m): m is Code => m instanceof Code);
      const outline = scene.mobjects.find((m): m is SurroundingRectangle => m instanceof SurroundingRectangle);
      if (!code || !outline || outline.style.opacity < 1 || outline.style.drawFraction !== undefined) return;
      const [, bottom, , top] = outline.box()!;
      const rows = code.lines.flatMap((line, i) => {
        const y = line.anchorPoint()[1];
        return bottom < y && y < top ? [i + 1] : [];
      });
      assert.deepEqual(rows, expected);
      assertClear(code, outline);
      seen = true;
    }}).run();
    assert.ok(seen, 'the complete outline appeared while the code was still on screen');
  }
});

test('the uncached route stays in place as the selected comparison appears beneath it', async () => {
  const originals = new Map<string, Box[]>();
  const compared: string[] = [];
  const project = await loadProject(CacheMR, import.meta.dirname, { async atRest(scene, step, values) {
    if (step.name !== 'reader-request' && step.name !== 'reader-outcome') return;
    const request = values.request!;
    const parts = scene.mobjects.flatMap(m => m.family());
    const named = (key: string) => {
      const matches = parts.filter(m => m.key === key);
      assert.equal(matches.length, 1, key);
      return matches[0]!;
    };
    const baseline = named('reader-flow'), cost = named('original-cost');
    assert.equal((cost as Text).text, 'Without KV: 1 D1 read per request');
    const layout = [baseline.box()!, cost.box()!];
    if (step.name === 'reader-request') {
      assert.ok(!parts.some(m => m.key === 'cache-flow' || m.key === 'cache-cost'));
      originals.set(request, layout);
      return;
    }
    assert.deepEqual(layout, originals.get(request));
    const route = named('cache-flow'), charge = named('cache-cost');
    const x = (key: string) => named(key).center()[0];
    assert.equal(x('reader-flow:Request'), x('cache-flow:Request'));
    if (request === 'hit') {
      assert.ok(x('cache-flow:Reply') < x('reader-flow:Database'), 'a hit returns before the database column');
      assert.ok(!parts.some(m => m.key === 'cache-flow:D1'));
    } else {
      assert.equal(x('reader-flow:Database'), x('cache-flow:D1'));
      assert.ok(x('cache-flow:D1') < x('cache-flow:KV write') && x('cache-flow:KV write') < x('cache-flow:Reply'));
    }
    assert.ok(cost.box()![1] > route.box()![3]);
    assert.ok(route.box()![1] > charge.box()![3]);
    assert.equal((charge as Text).text, request === 'hit' ? 'Cache hit: 0 D1 reads' : 'Cache miss: 1 D1 read');
    compared.push(request);
  }});
  assert.deepEqual(compared.sort(), ['hit', 'miss']);

  // Equal resting pictures can still hide a fade through blank paper.
  for (const request of compared) {
    const { Scene } = project.scenario({ request });
    let sawReveal = false;
    await new Scene({ async frame(scene) {
      if (scene.currentStep?.name !== 'reader-outcome') return;
      const parts = scene.familyMembers();
      const anchor = parts.find(p => p.key === 'reader-flow');
      assert.ok(anchor);
      assert.equal(anchor.style.opacity, 1, 'the reference route should never blink out');
      const reveal = parts.find(p => p.key === 'cache-flow');
      if (reveal && reveal.style.opacity > 0 && reveal.style.opacity < 1) sawReveal = true;
    }}).run();
    assert.ok(sawReveal, `the ${request} route appeared alongside the reference`);
  }
});
