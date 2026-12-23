import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { renderFrame, toSvgString } from '../../src/index.ts';
import { withoutHeading } from '../../explain/internal.ts';
import { launch } from '../../tools/lib/browser.ts';
import { collectProject } from '../../tools/lib/explain-project.ts';
import { buildExplainer } from '../../tools/lib/explain-build.ts';
import { serve } from '../../tools/lib/explain-serve.ts';

const options = { skip: process.env.EXPLAIN_BROWSER ? false : 'set EXPLAIN_BROWSER=1 for player checks' };
const pixels = (svg: string) => new Resvg(svg, {fitTo: {mode: 'width', value: 480}}).render().pixels;

async function presentation(t: TestContext, source: string) {
  const folder = await mkdtemp(join(tmpdir(), 'rayner-player-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const project = await collectProject(source, { write: false });
  await buildExplainer(project, join(folder, 'story.html'));
  const server = await serve(folder, 0, 'story.html');
  t.after(() => server.close());
  const browser = await launch();
  t.after(() => browser.close());
  return { project, browser, story: server.url + '/story.html' };
}

test('the player follows the selected proof even when opened in the middle', options, async t => {
  const { project, browser, story } = await presentation(t, 'scenes/tutorial/pythagoras');
  const page = await browser.newPage({reducedMotion:'reduce'});
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(story + '?leg=2&step=slide');
  await page.waitForSelector('[data-ready=true]', {state:'attached'});
  const scenario = project.scenarios.find(s => s.values.leg === '2')!;
  const ids = ['triangle','square','frame','slide','pair','equal','result'];
  assert.equal(await page.locator('.transcript, .player img').count(), 0);
  assert.equal(await page.locator('[aria-current=step]').getAttribute('data-step'), 'slide');
  assert.equal(await page.locator('.sources a').count(), 5);
  // Seek out of order so a cache indexed by the previous position fails.
  for (const i of [0, 5, 1, 4, 2, 3, 6]) {
    const step = scenario.trace.steps[i]!;
    assert.equal(step.step, ids[i]);
    await page.locator('.steps button[data-step="' + step.step + '"]').click();
    await page.waitForFunction(id => document.querySelector<HTMLElement>('[aria-current=step]')?.dataset.step === id
      && !document.querySelector('.stage[aria-busy=true]'), step.step);
    assert.equal(await page.locator('.caption').textContent(), step.meta.caption);
    assert.equal(await page.locator('.lede strong').textContent(), step.meta.title);
    assert.ok(await page.locator('.described li').count(), step.step);
    const svg = await page.locator('.stage svg:not(.leaving)').evaluate(el => {
      const copy = el.cloneNode(true) as SVGSVGElement;
      copy.setAttribute('width','1280');
      copy.setAttribute('height','720');
      copy.setAttribute('viewBox', el.getAttribute('data-camera')!);
      const paper = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      ['x','y','width','height'].forEach((k,i) => paper.setAttribute(k, copy.getAttribute('viewBox')!.split(' ')[i]!));
      paper.setAttribute('fill', getComputedStyle(el).backgroundColor);
      copy.prepend(paper);
      return new XMLSerializer().serializeToString(copy);
    });
    const painted = pixels(svg);
    // Independent seek, ordinary SVG writer and rasterizer. A slide's starting
    // picture or a stale picture from the 3-4-5 proof must not pass.
    const at = await renderFrame(scenario.Scene, step.frame1);
    const expected = pixels(withoutHeading(at, () => toSvgString(at)));
    let different = 0;
    for (let j = 0; j < expected.length; j += 4)
      if (Math.abs(expected[j]! - painted[j]!) + Math.abs(expected[j+1]! - painted[j+1]!) +
          Math.abs(expected[j+2]! - painted[j+2]!) > 24) different++;
    assert.ok(different < 100, step.step + ' differs in ' + different + ' pixels');
  }
  assert.equal(await page.locator('.lede strong').textContent(), '2² + 4² = 20');
  assert.deepEqual(errors, []);
});

test('the player keeps a direct link to a supporting step outside the main sequence', options, async t => {
  const { browser, story } = await presentation(t, 'test/fixtures/reference-steps');
  const page = await browser.newPage({reducedMotion:'reduce'});
  await page.goto(story + '?case=two&step=appendix');
  await page.waitForSelector('[data-ready=true]', {state:'attached'});
  assert.equal(await page.locator('.caption').textContent(), 'appendix in two');
  assert.deepEqual(await page.locator('.steps:not(.supporting-steps) button').evaluateAll(bs => bs.map(b => b.getAttribute('data-step'))), ['alpha','omega']);
  assert.equal(await page.locator('.supporting-steps [aria-current=step]').getAttribute('data-step'), 'appendix');
});

test('Hanoi describes the exact position reached by a link or a scrub', options, async t => {
  const { browser, story } = await presentation(t, 'scenes/tutorial/hanoi');
  const page = await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  await page.goto(story + '?disks=3&step=clear&rayner.move=1');
  await page.waitForSelector('[data-ready=true]', {state:'attached'});
  const current = () => page.locator('#picture-summary').textContent();
  const partial = await current(), url = page.url();
  assert.match(partial!, /A: 3, 2; B: empty; C: 1/);
  await page.reload();
  await page.waitForSelector('[data-ready=true]', {state:'attached'});
  assert.equal(page.url(), url);
  assert.equal(await current(), partial);
  await page.getByRole('slider', {name:'Scrub through the story'}).press('ArrowRight');
  await page.getByText('Move 2 of 3', {exact:true}).waitFor();
  assert.match((await current())!, /A: 3; B: 2; C: 1/);
});
