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

const options = { skip: process.env.EXPLAIN_BROWSER ? false : 'set EXPLAIN_BROWSER=1 for print and transcript checks' };
const rows = '.transcript section:not([hidden]) > ol > li';
const pixels = (svg: string) => new Resvg(svg, {fitTo: {mode: 'width', value: 480}}).render().pixels;

async function presentation(t: TestContext, source: string) {
  const folder = await mkdtemp(join(tmpdir(), 'rayner-print-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const project = await collectProject(source, { write: false });
  await buildExplainer(project, join(folder, 'story.html'));
  const server = await serve(folder, 0, 'story.html');
  t.after(() => server.close());
  const browser = await launch();
  t.after(() => browser.close());
  return { project, browser, story: server.url + '/story.html' };
}

test('paper, player and transcript follow the selected proof even when opened in the middle', options, async t => {
  const { project, browser, story } = await presentation(t, 'recipes/how-rayner-works');
  const page = await browser.newPage({reducedMotion:'reduce'});
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(story + '?leg=2&step=slide');
  await page.waitForSelector('[data-ready=true]', {state:'attached'});
  const scenario = project.scenarios.find(s => s.values.leg === '2')!;
  const ids = ['triangle','square','frame','slide','pair','equal','result'];
  const items = page.locator(rows);
  assert.equal(await items.count(), ids.length);
  assert.equal(await page.locator(rows + ' > img:visible').count(), 0);
  assert.equal(await page.locator('.transcript[open]').count(), 0);
  const url = page.url();
  const pdf = await page.pdf({format:'A4',tagged:true});
  assert.equal(pdf.subarray(0,5).toString(), '%PDF-');
  assert.equal(page.url(),url);
  assert.equal(await page.locator('.transcript[open]').count(), 0);
  assert.equal(await page.locator('[aria-current=step]').getAttribute('data-step'), 'slide');
  await page.locator('.transcript > summary').click();
  for (const [i, id] of ids.entries()) {
    const row = items.nth(i), link = row.locator('a');
    const step = scenario.trace.steps[i]!;
    assert.equal(step.step, id);
    assert.equal(await link.textContent(), step.meta.title);
    assert.equal(await row.locator('p').first().textContent(), step.meta.caption);
    assert.ok(await row.locator('div li').count() > 0, 'textual picture description for ' + id);
    await link.click();
    await page.waitForFunction(id => document.querySelector<HTMLElement>('[aria-current=step]')?.dataset.step === id, id);
    assert.equal(await page.locator('.caption').textContent(), step.meta.caption);
    assert.equal(await page.locator('.lede strong').textContent(), step.meta.title);
  }
  assert.equal(await items.last().locator('a').textContent(), '2² + 4² = 20');
  await page.emulateMedia({media:'print'});
  assert.equal(await page.locator('.stage:visible, .stepper:visible, .rail:visible').count(), 0);
  assert.equal(await page.locator(rows + ' > img:visible').count(), ids.length);
  for (const [i, step] of scenario.trace.steps.entries()) {
    const image = items.nth(i).locator('img');
    assert.ok(await image.getAttribute('alt'));
    const src = await image.evaluate(async (img: HTMLImageElement) => {await img.decode(); return img.src;});
    const printed = pixels(decodeURIComponent(src.slice(src.indexOf(',') + 1)));
    // Independent seek, ordinary SVG writer and rasterizer. A slide's starting
    // picture or a stale picture from the 3-4-5 proof must not pass.
    const at = await renderFrame(scenario.Scene, step.frame1);
    const expected = pixels(withoutHeading(at, () => toSvgString(at)));
    let different = 0;
    for (let j = 0; j < expected.length; j += 4)
      if (Math.abs(expected[j]! - printed[j]!) + Math.abs(expected[j+1]! - printed[j+1]!) +
          Math.abs(expected[j+2]! - printed[j+2]!) > 24) different++;
    assert.ok(different < 100, step.step + ' differs in ' + different + ' pixels');
  }
  await page.emulateMedia({media:'screen'});
  await page.pdf();
  assert.equal(await page.locator('.transcript[open]').count(), 1);
  assert.deepEqual(errors, []);
});

test('the paper path follows the rail while the transcript keeps every reference, even without scripts', options, async t => {
  const { browser, story } = await presentation(t, 'test/fixtures/reference-steps');
  const page = await browser.newPage({reducedMotion:'reduce'});
  const url = story + '?case=two&step=appendix';
  await page.goto(url);
  await page.waitForSelector('[data-ready=true]', {state:'attached'});
  assert.equal(await page.locator(rows).count(), 5);
  const all = ['alpha','note','omega','source'];
  for (const [name, expected] of [['two',['alpha','omega']], ['all',all], ['one',['alpha','omega']]] as const) {
    if (name !== 'two') {
      await page.locator('.scenario label', {hasText: name === 'all' ? 'All notes' : 'One'}).click();
      await page.waitForSelector('.transcript section[data-scenario="case=' + name + '"]:not([hidden])', {state:'attached'});
    }
    await page.emulateMedia({media:'print'});
    assert.deepEqual(await page.locator(rows + ':visible > a').allTextContents(),expected);
    assert.deepEqual(await page.locator(rows + ':visible > p').allTextContents(),expected.map(id => id + ' in ' + name));
    assert.equal(await page.locator('.transcript img').count(), expected.length);
    await page.emulateMedia({media:'screen'});
  }
  const plain = await browser.newPage({javaScriptEnabled:false});
  await plain.goto(url);
  for (const media of ['screen','print'] as const) {
    await plain.emulateMedia({media});
    assert.equal(await plain.locator(rows + ':visible').count(), 13);
    assert.equal(await plain.locator('.transcript section:visible').count(), 3);
    assert.equal(await plain.locator('.transcript a:visible', {hasText:'appendix'}).count(), 1);
  }
});

test('printing from the middle of a Hanoi move keeps the authored sequence and the reader’s exact position', options, async t => {
  const { browser, story } = await presentation(t, 'scenes/tutorial/hanoi');
  const page = await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  await page.goto(story + '?disks=3&step=clear&rayner.move=1');
  await page.waitForSelector('[data-ready=true]', {state:'attached'});
  const current = () => page.locator('#picture-summary').textContent();
  const partial = await current(), url = page.url();
  assert.match(partial!, /A: 3, 2; B: empty; C: 1/);
  const images = page.locator(rows + ' > img');
  assert.equal(await images.count(), 4);
  const picture = images.nth(1);
  assert.match((await picture.getAttribute('alt'))!, /A: 3; B: 2, 1; C: empty/);
  const src = await picture.getAttribute('src');
  await page.pdf();
  assert.equal(page.url(), url);
  assert.equal(await current(), partial);
  await page.getByRole('slider', {name:'Scrub through the story'}).press('ArrowRight');
  await page.getByText('Move 2 of 3', {exact:true}).waitFor();
  assert.match((await current())!, /A: 3; B: 2; C: 1/);
  assert.equal(await picture.getAttribute('src'), src);
});
