// Full protective paper is part of an explicitly highlighted relationship, even
// where its white fill needs the underlying blue route to contribute visible ink.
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
import {launch, chromiumUsed} from '../../tools/lib/browser.ts';
import {DESKTOP_VIEWPORT, PHONE_VIEWPORT} from '../../tools/lib/review-sizes.ts';
import {READ_PX} from '../../app/embed-closeup.ts';

const settle = (reader: Frame) => reader.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
async function tour(reader: Frame, frame: StoryFrame, poison?: () => Promise<void>): Promise<StoryView[]> {
  const views: StoryView[] = [], seen = new Set<string>();
  const next = reader.locator('.view-controls > button').first();
  for (let index = 0; index <= frame.records.length; index++) {
    await poison?.();
    const view = await inspectStoryFrame(reader, frame);
    assert.ok(view.viewBox);
    if (seen.has(view.viewBox)) return views;
    seen.add(view.viewBox); views.push(view);
    if (!await next.isVisible() || !await next.isEnabled()) return views;
    await next.click(); await settle(reader);
  }
  throw new Error('the service tour did not terminate');
}

test('GTFS service frames the entire certified paper at short and tall phone heights, directly and through the loader; paper remains mandatory', {
  skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for served GTFS paper framing',
}, async t => {
  const folder = await mkdtemp(join(tmpdir(), 'rayner-gtfs-framing-')), browser = await launch();
  let server: Awaited<ReturnType<typeof serve>> | undefined;
  let positives = 0, inverses = 0, restores = 0;
  t.diagnostic(JSON.stringify({browser: chromiumUsed(browser), actualVersion: await browser.version(), fontconfig: process.env.FONTCONFIG_FILE ?? null}));
  try {
    const project = await collectProject('scenes/explainers/gtfs', {write: false, capture: false});
    const scenario = project.scenarios.find(s => s.values.date === '2007-06-04' && s.values.stop === 'airport')!;
    assert.ok(scenario);
    const subjects = (await reviewSubjects(project)).filter(s => Object.entries(s.settings ?? {}).every(([key, value]) => scenario.values[key] === value));
    const frame = (await storyFrames(scenario.Scene, subjects)).get('service')!;
    const route = frame.targets.find(target => target.name === 'emphasis: rel:CALENDAR-TRIP#0');
    assert.ok(route?.required);
    const letters = new Set(frame.labels.flatMap(label => label.indices));
    const paper = route.indices.filter(index => !letters.has(index) && frame.records[index]!.attrs.fill === '#ffffff' && frame.records[index]!.attrs.stroke === 'none');
    assert.equal(paper.length, 1, 'the generated full gap is independently required in the unchanged helper subject');
    const glyphs = route.indices.filter(index => letters.has(index));
    assert.ok(glyphs.length > 0);
    const words = frame.labels.filter(label => label.text === 'service_id' && label.indices.some(index => route.indices.includes(index)));
    assert.equal(words.length, 1);
    const borders = route.indices.filter(index => !letters.has(index) && frame.records[index]!.attrs.fill === '#ffffff' && frame.records[index]!.attrs.stroke !== 'none');
    assert.equal(borders.length, 1);
    const measured = {...frame, measure: [...(frame.measure ?? []), ...letters]};
    const inverse = {...frame, targets: [route], measure: glyphs};
    const {receipt} = await buildExplainer(project, join(folder, 'scene.html'));
    t.diagnostic(JSON.stringify({sourceHash: project.sourceHash, artifactHash: receipt.artifactHash, bytes: receipt.bytes, gzipBytes: receipt.gzipBytes}));
    await buildLoader(join(folder, 'loader.js'));
    server = await serve(folder, 0, 'scene.html');
    const rows = [
      ...[760, PHONE_VIEWPORT.height].flatMap(height => [false, true].map(framed => ({viewport: {width: 390, height}, framed}))),
      {viewport: DESKTOP_VIEWPORT, framed: false},
    ];
    for (const {viewport, framed} of rows) {
      const page = await browser.newPage({viewport}), errors: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      try {
        await page.emulateMedia({reducedMotion: 'reduce'});
        await page.addInitScript(() => document.addEventListener('rayner:step', event => {
          (window as unknown as {gtfsStep: string}).gtfsStep = (event as CustomEvent).detail.step;
        }));
        const reader = await openReviewReader(page, `${server.url}/scene.html?${new URLSearchParams({...scenario.values, step: 'service'})}`, framed);
        await reader.waitForFunction(() => (window as unknown as {gtfsStep?: string}).gtfsStep === 'service' &&
          document.querySelector('[aria-current=step]')?.getAttribute('data-step') === 'service' && !document.querySelector('#content.loading, svg.leaving'));
        await settle(reader);
        const views = await tour(reader, measured);
        assert.deepEqual([...verifyStoryTargets(frame, views, 'service', viewport.width)], [...new Set(frame.targets.map(target => target.name))]);
        const contributes = (index: number) => views.some(view => view.ink.some(ink => ink.index === index && ink.visible && ink.painted));
        assert.ok(paper.every(contributes)); assert.ok(glyphs.every(contributes));
        const complete = views.filter(view => [...paper, ...borders, ...words[0]!.indices].every(index => {
          const ink = view.ink.find(ink => ink.index === index);
          return ink?.visible && ink.painted && ink.complete && ink.box[0] >= view.viewport[0]! && ink.box[1] >= view.viewport[1]! &&
            ink.box[2] <= view.viewport[2]! && ink.box[3] <= view.viewport[3]!;
        }));
        assert.ok(complete.length > 0, 'one stop contains all service_id glyphs, the captured border and full generated paper as actual ink');
        if (viewport.width < 600) assert.ok(complete.some(view => words[0]!.size * Math.min(...words[0]!.indices.map(index => view.ink.find(ink => ink.index === index)!.scale)) >= READ_PX - 1e-6),
          'the complete paper-and-word stop also meets the narrow reading floor');
        t.diagnostic(JSON.stringify({viewport, framed, stage: views[0]!.stage, views: views.length, subjects: frame.targets.length}));
        positives++;
        const slots = elementSlots(frame, viewport.width);
        const poison = () => reader.evaluate(({paper, slots}) => {
          const state = window as unknown as {gtfsPaper?: Map<SVGElement, {value: string; priority: string; effective: string; hadStyle: boolean}>};
          const saved = state.gtfsPaper ??= new Map();
          const elements = [...document.querySelector('.stage svg')!.children].filter(e => e.tagName.toLowerCase() !== 'defs') as SVGElement[];
          for (const index of paper) {
            const e = elements[slots[index]!]; if (!e) throw new Error('missing generated paper');
            if (!saved.has(e)) saved.set(e, {value: e.style.getPropertyValue('opacity'), priority: e.style.getPropertyPriority('opacity'), effective: getComputedStyle(e).opacity, hadStyle: e.hasAttribute('style')});
            e.style.opacity = '0';
            if (getComputedStyle(e).opacity !== '0') throw new Error('paper poison did not apply');
          }
        }, {paper, slots});
        const hidden = await tour(reader, inverse, poison);
        assert.ok(glyphs.every(index => hidden.some(view => view.ink.some(ink => ink.index === index && ink.visible && ink.painted))), 'the word remains actual ink while paper is hidden');
        assert.throws(() => verifyStoryTargets(frame, hidden, 'service', viewport.width, [route]), /emphasis: rel:CALENDAR-TRIP#0.*(?:hidden|missing|obscured)/);
        inverses++;
        await reader.evaluate(() => {
          const state = window as unknown as {gtfsPaper?: Map<SVGElement, {value: string; priority: string; effective: string; hadStyle: boolean}>};
          if (!state.gtfsPaper?.size) throw new Error('no paper poison to restore');
          for (const [e, original] of state.gtfsPaper) {
            if (original.value) e.style.setProperty('opacity', original.value, original.priority); else e.style.removeProperty('opacity');
            if (!original.hadStyle && !e.style.length) e.removeAttribute('style');
            if (e.style.getPropertyValue('opacity') !== original.value || e.style.getPropertyPriority('opacity') !== original.priority || e.hasAttribute('style') !== original.hadStyle || e.isConnected && getComputedStyle(e).opacity !== original.effective) throw new Error('paper opacity was not restored');
          }
          state.gtfsPaper.clear();
        });
        await settle(reader);
        assert.ok(verifyStoryTargets(frame, await tour(reader, inverse), 'service', viewport.width, [route]).has(route.name));
        restores++; assert.deepEqual(errors, []);
      } finally { await page.close(); }
    }
  } finally { await browser.close(); server?.close(); await rm(folder, {recursive: true, force: true}); }
  assert.equal(positives, 5); assert.equal(inverses, 5); assert.equal(restores, 5);
});
