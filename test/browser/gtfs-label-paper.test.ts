// Source ER labels have separately owned captured paper; both it and the route must remain real ink.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {Frame} from 'playwright-core';
import {collectProject} from '../../tools/lib/explain-project.ts';
import {buildExplainer, buildLoader} from '../../tools/lib/explain-build.ts';
import {reviewSubjects} from '../../tools/lib/explain-review-scene.ts';
import {storyFrames, inspectStoryFrame, verifyStoryTargets, elementSlots} from '../../tools/lib/explain-story-review.ts';
import type {StoryFrame, StoryView} from '../../tools/lib/explain-story-review.ts';
import {openReviewReader} from '../../tools/lib/review-reader.ts';
import {serve} from '../../tools/lib/explain-serve.ts';
import {launch} from '../../tools/lib/browser.ts';
import {PHONE_VIEWPORT, REVIEW_VIEWPORTS} from '../../tools/lib/review-sizes.ts';

const settle = (reader: Frame) => reader.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
async function tour(reader: Frame, frame: StoryFrame, poison?: () => Promise<void>): Promise<StoryView[]> {
  await poison?.();
  const views = [await inspectStoryFrame(reader, frame)], seen = new Set([views[0]!.viewBox]);
  const next = reader.locator('.view-controls > button').first();
  if (await next.isVisible() && await next.isEnabled()) for (let index = 0; index <= frame.records.length; index++) {
    await next.click(); await settle(reader); await poison?.();
    const view = await inspectStoryFrame(reader, frame);
    if (seen.has(view.viewBox)) break;
    seen.add(view.viewBox); views.push(view);
    assert.ok(index < frame.records.length, 'the complete GTFS reader tour terminates');
  }
  return views;
}
const intersects = (a: number[], b: number[]) => Math.min(a[2]!, b[2]!) > Math.max(a[0]!, b[0]!) && Math.min(a[3]!, b[3]!) > Math.max(a[1]!, b[1]!);

test('GTFS route-trip retains its captured border in all six settings at both widths and framed phone; lettering alone cannot replace route ink', {
  skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for GTFS source-label reader controls',
}, async () => {
  const folder = await mkdtemp(join(tmpdir(), 'rayner-gtfs-paper-')), browser = await launch();
  let server: Awaited<ReturnType<typeof serve>> | undefined;
  let standalone = 0, framed = 0, inverses = 0, restores = 0;
  try {
    const project = await collectProject('scenes/explainers/gtfs', {write: false}), subjects = await reviewSubjects(project);
    assert.equal(project.scenarios.length, 6);
    assert.deepEqual(project.scenarios.map(scenario => `${scenario.values.date}/${scenario.values.stop}`).sort(),
      ['2007-06-04/airport', '2007-06-04/stagecoach', '2007-06-05/airport', '2007-06-05/stagecoach', '2007-06-09/airport', '2007-06-09/stagecoach']);
    await buildExplainer(project, join(folder, 'scene.html')); await buildLoader(join(folder, 'loader.js'));
    server = await serve(folder, 0, 'scene.html');
    for (const scenario of project.scenarios) {
      const applicable = subjects.filter(subject => Object.entries(subject.settings ?? {}).every(([key, value]) => scenario.values[key] === value));
      const frame = (await storyFrames(scenario.Scene, applicable)).get('route-trip')!;
      const route = frame.targets.find(target => target.name === 'emphasis: rel:ROUTE-TRIP#0');
      assert.ok(route?.required, 'the real helper-highlighted relationship remains required');
      const measured = {...frame, measure: [...(frame.measure ?? []), ...frame.labels.flatMap(label => label.indices)]};
      const labels = new Set(frame.labels.flatMap(label => label.indices));
      const lettering = route.indices.filter(index => labels.has(index));
      assert.ok(lettering.length > 0, 'the relationship keeps its independent route_id lettering');
      const carriers = [...new Set(route.indices.filter(index => !labels.has(index)).flatMap(index => frame.alternatives?.find(group => group.includes(index)) ?? [index]))];
      assert.ok(carriers.length > 0); assert.ok(carriers.every(index => !labels.has(index)), 'route-only poison preserves all lettering');
      // The inverse checks this route and its lettering. Keep the complete immutable source
      // picture and carrier identities, while avoiding rasters of unrelated positive subjects.
      const inverseFrame = {...frame, targets: [route], measure: lettering};
      for (const inFrame of [false, true]) for (const viewport of inFrame ? [PHONE_VIEWPORT] : REVIEW_VIEWPORTS) {
        const page = await browser.newPage({viewport}), errors: string[] = [];
        page.on('pageerror', error => errors.push(error.message));
        try {
          await page.emulateMedia({reducedMotion: 'reduce'});
          await page.addInitScript(() => document.addEventListener('rayner:step', event => {
            (window as unknown as {gtfsStep: string}).gtfsStep = (event as CustomEvent).detail.step;
          }));
          const query = new URLSearchParams({...scenario.values, step: scenario.trace.steps[0]!.step});
          const reader = await openReviewReader(page, `${server.url}/scene.html?${query}`, inFrame);
          for (const [index, step] of scenario.trace.steps.entries()) {
            if (index) await reader.locator('button[data-step]').evaluateAll((buttons, name) => {
              const button = buttons.find(button => button.getAttribute('data-step') === name) as HTMLButtonElement | undefined;
              if (!button) throw new Error(`missing GTFS step ${name}`); button.click();
            }, step.step);
            await reader.waitForFunction(name => (window as unknown as {gtfsStep?: string}).gtfsStep === name &&
              document.querySelector('[aria-current=step]')?.getAttribute('data-step') === name && !document.querySelector('#content.loading, svg.leaving'), step.step);
            await settle(reader);
            if (step.step === 'route-trip') break;
          }
          const views = await tour(reader, measured);
          const verified = verifyStoryTargets(frame, views, 'route-trip', viewport.width);
          assert.deepEqual([...verified], [...new Set(frame.targets.map(target => target.name))]);
          assert.ok(views.some(view => view.ink.some(ink => carriers.includes(ink.index) && ink.visible && ink.painted && intersects(ink.shown, view.viewport))), 'the inverse starts from actual visible route ink');
          const slots = elementSlots(frame, viewport.width);
          const poison = () => reader.evaluate(({carriers, slots}) => {
            const state = window as unknown as {gtfsRoutePoison?: Map<SVGElement, {value: string; priority: string; effective: string; hadStyle: boolean}>};
            const saved = state.gtfsRoutePoison ??= new Map();
            const svg = document.querySelector('.stage svg')!;
            const elements = [...svg.children].filter(element => element.tagName.toLowerCase() !== 'defs') as SVGElement[];
            for (const index of carriers) {
              const element = elements[slots[index]!]; if (!element) throw new Error(`missing route carrier ${index}`);
              if (!saved.has(element)) saved.set(element, {value: element.style.getPropertyValue('opacity'),
                priority: element.style.getPropertyPriority('opacity'), effective: getComputedStyle(element).opacity, hadStyle: element.hasAttribute('style')});
              element.style.opacity = '0';
              if (getComputedStyle(element).opacity !== '0') throw new Error(`route poison did not apply ${index}`);
            }
          }, {carriers, slots});
          const hidden = await tour(reader, inverseFrame, poison);
          for (const index of lettering)
            assert.ok(hidden.some(view => view.ink.some(ink => ink.index === index && ink.visible && ink.painted && intersects(ink.shown, view.viewport))), `source glyph ${index} remains painted after route removal`);
          assert.throws(() => verifyStoryTargets(frame, hidden, 'route-trip', viewport.width, [route]), /emphasis: rel:ROUTE-TRIP#0.*(?:hidden|missing|obscured)/);
          await reader.evaluate(() => {
            const state = window as unknown as {gtfsRoutePoison?: Map<SVGElement, {value: string; priority: string; effective: string; hadStyle: boolean}>};
            if (!state.gtfsRoutePoison?.size) throw new Error('no applied route poison to restore');
            for (const [element, original] of state.gtfsRoutePoison) {
              if (original.value) element.style.setProperty('opacity', original.value, original.priority);
              else element.style.removeProperty('opacity');
              if (!original.hadStyle && !element.style.length) element.removeAttribute('style');
              if (element.style.getPropertyValue('opacity') !== original.value || element.style.getPropertyPriority('opacity') !== original.priority ||
                  element.hasAttribute('style') !== original.hadStyle || element.isConnected && getComputedStyle(element).opacity !== original.effective) throw new Error('route opacity was not restored');
            }
            state.gtfsRoutePoison.clear();
          });
          await settle(reader);
          assert.ok(verifyStoryTargets(frame, await tour(reader, inverseFrame), 'route-trip', viewport.width, [route]).has(route.name), 'restored route contributes its source ink again');
          assert.deepEqual(errors, []);
          if (inFrame) framed++; else standalone++;
          inverses++;
          restores++;
        } finally { await page.close(); }
      }
    }
  } finally { await browser.close(); server?.close(); await rm(folder, {recursive: true, force: true}); }
  assert.equal(standalone, 12); assert.equal(framed, 6); assert.equal(inverses, 18); assert.equal(restores, 18);
});
