import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { collectProject } from '../../tools/lib/explain-project.ts';
import { buildExplainer } from '../../tools/lib/explain-build.ts';
import { serve } from '../../tools/lib/explain-serve.ts';
import { launch } from '../../tools/lib/browser.ts';
import { inspectStoryFrame, storyFrames, verifyStoryTargets } from '../../tools/lib/explain-story-review.ts';

test('served simple clip rectangles reject modified clipPath/rect apertures in geometry and composited review, then accept restoration',
  { skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for actual SVG clip admission checks' }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'rayner-story-clip-'));
  const browser = await launch();
  let server: Awaited<ReturnType<typeof serve>> | undefined;
  try {
    await writeFile(join(directory, 'scene.ts'), `import{Scene,Text}from'rayner';import{stage}from'rayner/explain';
export default class Clip extends Scene{static meta={id:'clip-contract',title:'Read the clipped word'};
async construct(){stage(this,{heading:false});await this.step('read',{caption:'The word is SIX.'});
const word=new Text('SIX',{fontSize:1.2});word.clipBox=[-1.8,-1,1.8,1];this.add(word);}}`);
    const project = await collectProject(directory, { write: false, capture: false });
    assert.equal(project.scenarios.length, 1);
    const scenario = project.scenarios[0]!;
    const claims = [{ step: 'read', opening: true, targets: [{ text: 'SIX' }] }];
    const frame = (await storyFrames(scenario.Scene, claims)).get('read')!;
    assert.equal(frame.labels.length, 1);
    assert.equal(frame.labels[0]!.indices.length, 1, 'one merged path carries the complete three-glyph word');
    await buildExplainer(project, join(directory, 'scene.html'));
    server = await serve(directory, 0, 'scene.html');
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    try {
      let rejected = 0, restored = 0, paintControls = 0;
      for (const width of [390, 1180]) {
        await page.setViewportSize({ width, height: 844 });
        await page.goto(server.url + '/scene.html?step=read');
        await page.waitForSelector('[data-ready=true]');
        await page.waitForFunction(() => !document.querySelector('#content.loading,svg.leaving'));
        const stage = page.locator('.stage');
        const aperture = page.locator('.stage svg:not(.leaving)');
        const accept = async () => {
          for (const composite of [false, true]) verifyStoryTargets(frame, [await inspectStoryFrame(page, frame, composite)], 'read', width);
        };
        await accept();
        const healthy = await stage.screenshot({ animations: 'disabled' });
        // CSS rectangle geometry remains supported when it describes the authored simple clip.
        await aperture.evaluate(svg => {
          const path = svg.querySelector('path[clip-path]')!;
          const definition = svg.querySelector(path.getAttribute('clip-path')!.slice(4, -1))!;
          const rectangle = definition.firstElementChild as SVGElement;
          for (const property of ['x', 'y', 'width', 'height']) rectangle.style.setProperty(property, `${rectangle.getAttribute(property)}px`);
        });
        await accept();
        assert.ok(healthy.equals(await stage.screenshot({ animations: 'disabled' })), 'neutral CSS geometry preserves the authored word');
        for (const owner of ['rect', 'clipPath']) for (const property of ['transform', 'translate', 'rotate', 'scale', 'offset-path', 'visibility', 'display', 'clip-path']) {
          const applied = await aperture.evaluate((svg, { owner, property }) => {
            const path = svg.querySelector('path[clip-path]')!;
            const definition = svg.querySelector(path.getAttribute('clip-path')!.slice(4, -1))!;
            const rectangle = definition.firstElementChild as SVGElement;
            const target = (owner === 'rect' ? rectangle : definition) as SVGElement;
            const values: Record<string, string> = { transform: 'translate(1800px,0)', translate: '1800px 0',
              rotate: '90deg', scale: '.35 1', 'offset-path': 'path("M 0 0 L 1800 0")', visibility: 'hidden', display: 'none', 'clip-path': 'url(#nested-test-clip)' };
            if (property === 'clip-path') {
              const nested = document.createElementNS('http://www.w3.org/2000/svg', 'clipPath');
              nested.id = 'nested-test-clip'; nested.setAttribute('clipPathUnits', 'userSpaceOnUse');
              const rect = document.createElementNS(nested.namespaceURI, 'rect');
              for (const [key, value] of Object.entries({ x: '-500', y: '-1000', width: '1000', height: '2000' })) rect.setAttribute(key, value);
              nested.append(rect); definition.parentElement!.append(nested);
            }
            if (property === 'offset-path') target.style.offsetDistance = '100%';
            target.style.setProperty(property, values[property]!);
            return { value: getComputedStyle(target).getPropertyValue(property), declared: target.style.getPropertyValue(property) };
          }, { owner, property });
          assert.ok(applied.declared && (property === 'display' ? applied.value === 'none' : applied.value !== 'none' && applied.value !== 'visible'), `${owner}/${property}: CSSOM poison applies under the artifact CSP`);
          if (property === 'translate' || owner === 'rect' && (property === 'scale' || property === 'visibility')) {
            assert.ok(!healthy.equals(await stage.screenshot({ animations: 'disabled' })), `${owner}/${property}: the actual clipped word changes on screen`);
            paintControls++;
          }
          for (const composite of [false, true]) {
            await assert.rejects(async () => {
              const view = await inspectStoryFrame(page, frame, composite);
              verifyStoryTargets(frame, [view], 'read', width);
            }, /has hidden or clipped ink|unsupported offset-path/, `${width}/${owner}/${property}/${composite}: an altered aperture cannot certify a complete word`);
            rejected++;
          }
          await aperture.evaluate((svg, owner) => {
            const path = svg.querySelector('path[clip-path]')!;
            const definition = svg.querySelector(path.getAttribute('clip-path')!.slice(4, -1))!;
            const rectangle = definition.firstElementChild as SVGElement;
            const target = (owner === 'rect' ? rectangle : definition) as SVGElement;
            for (const property of ['transform', 'translate', 'rotate', 'scale', 'offset-path', 'offset-distance', 'visibility', 'display', 'clip-path']) target.style.removeProperty(property);
            svg.querySelector('#nested-test-clip')?.remove();
          }, owner);
          await accept();
          restored++;
        }
      }
      assert.equal(rejected, 64, 'both geometry and composited review reject every node/property/width case');
      assert.equal(restored, 32, 'every poisoned aperture is restored to an accepted authored clip');
      assert.equal(paintControls, 8, 'actual paint changes independently establish both translated nodes, rect scaling and hidden rect at both widths');
    } finally { await page.close(); }
  } finally { await browser.close(); server?.close(); await rm(directory, { recursive: true, force: true }); }
});
