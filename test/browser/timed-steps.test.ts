import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch } from '../../tools/lib/browser.ts';
import { collectProject } from '../../tools/lib/explain-project.ts';
import { buildExplainer } from '../../tools/lib/explain-build.ts';

test('a reader can pause, resume, replay or leave a timed step, and change only the skyline offline', {
  skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for Chromium',
}, async () => {
  const folder = await mkdtemp(join(tmpdir(), 'timed-steps-'));
  const browser = await launch();
  try {
    const file = join(folder, 'dusk.html');
    await buildExplainer(await collectProject('scenes/explainers/henge', { write: false }), file);
    const page = await browser.newPage({ offline: true, viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference' });
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (/^https?:/.test(r.url())) errors.push(r.url()); });
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const go = async (step: string) => {
      await page.goto(pathToFileURL(file).href + '?place=manhattan&step=' + step);
      await page.waitForSelector('[data-ready=true]', { state: 'attached' });
    };
    const ink = () => page.locator('.stage svg').first().screenshot();
    const summary = page.locator('#picture-summary');
    await go('descent');
    await button('Replay motion').press('Enter');
    await button('Pause motion').waitFor();
    await page.waitForTimeout(1600);
    await button('Pause motion').click();
    await button('Resume motion').waitFor();
    await page.waitForTimeout(180);
    const paused = await ink();
    await page.waitForTimeout(320);
    assert.ok((await ink()).equals(paused), 'the stopped frame should hold');
    await button('Resume motion').click();
    await button('Replay motion').waitFor();
    assert.ok(!(await ink()).equals(paused));
    assert.match(await summary.innerText(), /0.37° above/);
    await button('Replay motion').click();
    await button('Pause motion').click();
    await page.locator('details.rail > summary').click();
    await page.locator('button[data-step=horizon]').click();
    await button('Replay motion').waitFor();
    assert.match(await summary.innerText(), /0.37° to the right/);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await go('descent');
    assert.equal(await page.locator('.motion-control').isVisible(), false);
    assert.equal(await page.locator('.predict button:visible').count(), 0);
    const slider = page.getByRole('slider', { name: 'Scrub through the story' });
    await slider.press('Home');
    await slider.press('ArrowRight');
    assert.match(page.url(), /step=evenings$/);
    await slider.press('ArrowRight');
    assert.match(page.url(), /step=descent&rayner.frame=1$/);
    await slider.press('ArrowLeft');
    await slider.press('ArrowLeft');
    assert.match(page.url(), /step=street$/);
    const change = async (name: string, text: string) => {
      await button(name).press('Enter');
      await page.waitForFunction(text => document.querySelector('#picture-summary')?.textContent?.includes(text)
        && !document.querySelector('.stage[aria-busy=true], .stage svg.leaving'), text);
    };
    const storyMax = await slider.getAttribute('max');
    await go('look&rayner.frame=60');
    const detail = page.getByRole('slider', { name: /Details/ });
    assert.match(await detail.getAttribute('aria-valuetext') ?? '', /40%/);
    const sky = await ink();
    await detail.press('ArrowLeft');
    assert.match(page.url(), /step=look&rayner.frame=59$/);
    await detail.press('ArrowRight');
    assert.match(page.url(), /step=look&rayner.frame=60$/);
    assert.ok(sky.equals(await ink()));
    await detail.press('End');
    assert.match(page.url(), /step=look$/);
    await button('Back to the explanation').click();
    assert.equal(await slider.getAttribute('max'), storyMax);
    await go('sunset');
    assert.equal(await page.getByRole('slider').count(), 0);
    await change('Street centre', '0.37° above');
    await change('Sunset start', '37 seconds after');
    await change('Half Sun', '134 seconds after');
    await change('Last edge', '230 seconds after');
    assert.match(await summary.innerText(), /0.26° below.*0.63° to the right/);
    assert.ok(await button('Last edge').isDisabled());
    await page.reload();
    await page.waitForSelector('[data-ready=true]', { state: 'attached' });
    assert.match(await summary.innerText(), /230 seconds after/);
    assert.ok(await button('Last edge').isDisabled());
    await go('window');
    await change('Next day', '26 May');
    await change('Next day', '27 May');
    assert.match(await summary.innerText(), /27 May.*Flat horizon.*0.37° right.*0.37° above/);
    const flat = await ink();
    await change('Toggle skyline', '0.13° below');
    assert.match(await summary.innerText(), /27 May.*Skyline raised.*0.13° left.*0.13° below/);
    const raised = await ink();
    assert.ok(!flat.equals(raised));
    assert.match(decodeURIComponent(page.url()), /sent=later,later,skyline/);
    await page.reload();
    await page.waitForSelector('[data-ready=true]', { state: 'attached' });
    assert.equal(await page.locator('.stage svg.leaving').count(), 0, 'no default poster over the link');
    assert.ok((await ink()).equals(raised), 'a direct link must restore both views');
    await change('Undo', '0.37° above');
    assert.ok((await ink()).equals(flat), 'Undo must restore the same night');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await rm(folder, { recursive: true, force: true });
  }
});

test('scrub the story offline, share an exact instant, resume forward and jump back to a stop', {
  skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for Chromium',
}, async () => {
  const folder = await mkdtemp(join(tmpdir(), 'scrub-clock-'));
  const browser = await launch();
  try {
    const file = join(folder, 'noon.html');
    await buildExplainer(await collectProject('scenes/explainers/analemma', { write: false }), file);
    const page = await browser.newPage({ offline: true, viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference' });
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const ready = () => page.waitForSelector('[data-ready=true]', { state: 'attached' });
    const ink = () => page.locator('.stage svg').first().screenshot();
    await page.goto(pathToFileURL(file).href + '?step=still');
    await ready();
    const upright = await ink();
    await button('Previous step').click();
    const slider = page.getByRole('slider', { name: 'Scrub through the story' });
    await button('Replay motion').waitFor({timeout: 1000});
    assert.match(page.url(), /step=may$/);
    const may = await ink();
    assert.ok(!may.equals(upright));
    const history = await page.evaluate(() => window.history.length);
    // Drag across several stops with the pointer, then move by one native frame.
    const box = (await slider.boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.74, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.15, y, { steps: 12 });
    await page.mouse.up();
    // Read the actual address after pointer-up. The browser can deliver its
    // history notification to Playwright after the mouse command returns.
    assert.match(await page.evaluate(() => location.href), /step=high&rayner.frame=/);
    const spring = await ink();
    const value = Number(await slider.inputValue());
    await slider.press('ArrowRight');
    assert.equal(Number(await slider.inputValue()), value + 1);
    assert.ok(!(await ink()).equals(spring));
    await slider.press('ArrowLeft');
    assert.ok((await ink()).equals(spring));
    assert.equal(await page.evaluate(() => window.history.length), history);

    await slider.press('Home');
    assert.match(page.url(), /step=camera$/);
    await slider.press('End');
    assert.match(page.url(), /step=return$/);
    await page.goto(pathToFileURL(file).href + '?step=still&rayner.frame=30');
    await ready();
    assert.match(await page.locator('#picture-summary').innerText(), /Axis tilt 14.1°/);
    assert.equal(await page.locator('.caption').textContent(), await page.locator('#picture-summary').textContent());
    assert.match(await page.locator('.stage').getAttribute('aria-label') ?? '', /Between stops/);
    const middle = await ink();
    assert.ok(!upright.equals(middle) && !may.equals(middle));
    await page.waitForTimeout(200);
    assert.ok((await ink()).equals(middle));
    await slider.press('ArrowLeft');
    await slider.press('ArrowRight');
    assert.match(page.url(), /step=still&rayner.frame=30$/);
    await page.reload();
    await ready();
    assert.ok((await ink()).equals(middle));
    await button('Resume motion').click();
    await button('Pause motion').waitFor();
    assert.ok(Number(await slider.inputValue()) >= 669);
    await button('Replay motion').waitFor();
    assert.match(page.url(), /step=still$/);
    assert.ok((await ink()).equals(upright));
    await button('Replay motion').click();
    await button('Pause motion').waitFor();
    await slider.press('Home');
    await slider.press('ArrowRight');
    await page.waitForTimeout(250);
    assert.match(page.url(), /step=late&rayner.frame=1$/);
    assert.match(await slider.getAttribute('aria-valuetext') ?? '', /2 Jan/);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await slider.press('End');
    await slider.press('ArrowLeft');
    assert.match(page.url(), /step=return&rayner.frame=149$/);
    assert.equal(await page.locator('.motion-control').isVisible(), false);
    await page.goto(pathToFileURL(file).href + '?step=still&rayner.frame=30000');
    await ready();
    assert.match(page.url(), /step=still$/);
    await page.keyboard.press('ArrowLeft');
    await page.waitForSelector('.stage svg.leaving', { state: 'detached' });
    assert.ok((await ink()).equals(may));
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await rm(folder, { recursive: true, force: true });
  }
});

test('grouped moves have inspectable legal states, without revealing the answer or offering the end state’s controls early', {
  skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for Chromium',
}, async () => {
  const folder = await mkdtemp(join(tmpdir(), 'scrub-moves-'));
  const browser = await launch();
  try {
    const file = join(folder, 'hanoi.html');
    await buildExplainer(await collectProject('scenes/tutorial/hanoi', { write: false }), file);
    const page = await browser.newPage({ offline: true, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    const slider = page.getByRole('slider', { name: 'Scrub through the story' });
    const ready = () => page.waitForSelector('[data-ready=true]', { state: 'attached' });
    const ink = () => page.locator('.stage svg').first().screenshot();
    await page.goto(pathToFileURL(file).href + '?disks=3');
    await ready();
    assert.equal(await slider.getAttribute('max'), '7');
    await slider.press('ArrowRight');
    await page.getByText('Move 1 of 3', { exact: true }).waitFor();
    assert.match(page.url(), /step=clear&rayner.move=1$/);
    assert.match(await page.locator('#picture-summary').innerText(), /A: 3, 2; B: empty; C: 1/);
    assert.equal(await page.locator('.live:visible, .predict:visible').count(), 0);
    assert.doesNotMatch(await page.locator('.stage').getAttribute('aria-label') ?? '', /on B/);
    const paths = () => page.locator('.stage svg path').evaluateAll(nodes => nodes.map(p => p.getAttribute('d')));
    const phone = await paths();
    assert.ok(phone.length);
    const first = await ink();
    await slider.press('ArrowRight');
    assert.match(await page.locator('#picture-summary').innerText(), /A: 3; B: 2; C: 1/);
    await slider.press('ArrowLeft');
    assert.ok(first.equals(await ink()));
    await page.reload();
    await ready();
    assert.ok(first.equals(await ink()));
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.reload();
    await ready();
    assert.ok(await page.locator('.stage').evaluate(el => el.clientWidth >= 600));
    assert.deepEqual(await paths(), phone, 'a wide stage must not paint the answer above the same board');
    await page.getByRole('button', {name:'Next step', exact:true}).click();
    assert.match(page.url(), /step=clear$/);
    assert.match(await page.locator('#picture-summary').innerText(), /A: 3; B: 2, 1; C: empty/);
    assert.equal(await page.locator('.live:visible, .predict:visible').count(), 2);
    await slider.press('End');
    await slider.press('ArrowLeft');
    assert.match(page.url(), /step=solved&rayner.move=2$/);
    await page.getByRole('button', {name:'Next step', exact:true}).click();
    assert.match(page.url(), /step=solved$/);
    await page.goto(pathToFileURL(file).href + '?disks=4&step=clear&rayner.move=8');
    await ready();
    assert.equal(await slider.getAttribute('max'), '15');
    assert.match(page.url(), /step=clear$/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await rm(folder, {recursive: true, force: true});
  }
});

test('drag across discrete stops in both directions without playing transitions or making a history entry per stop', {
  skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for Chromium',
}, async () => {
  const folder = await mkdtemp(join(tmpdir(), 'scrub-stops-'));
  const browser = await launch();
  try {
    const file = join(folder, 'cache.html');
    await buildExplainer(await collectProject('scenes/explainers/mr-cache', { write: false }), file);
    const page = await browser.newPage({ offline: true, viewport: { width: 390, height: 844 } });
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(pathToFileURL(file).href + '?request=hit');
    await page.waitForSelector('[data-ready=true]', { state: 'attached' });
    const bar = page.locator('.step-bar'), current = bar.locator('[aria-current=step]');
    let area = (await bar.boundingBox())!;
    const move = (f: number) => page.mouse.move(area.x + area.width*f, area.y + area.height/2, { steps: 4 });
    const history = await page.evaluate(() => window.history.length);
    await move(0.05);
    await page.mouse.down();
    await move(0.98);
    assert.equal(await current.getAttribute('data-step'), 'cached-null');
    await move(0.05);
    assert.equal(await current.getAttribute('data-step'), 'reader-request');
    await move(0.5);
    await page.mouse.up();
    assert.equal(await current.getAttribute('data-step'), 'reader-outcome');
    assert.equal(await current.evaluate(b => b === document.activeElement), true);
    assert.match(page.url(), /step=reader-outcome$/);
    assert.equal(await page.evaluate(() => window.history.length), history);
    assert.equal(await page.locator('.stage[aria-busy=true]').count(), 0);
    await current.press('ArrowLeft');
    assert.match(page.url(), /step=reader-request$/);
    await bar.locator('button').last().click();
    assert.match(page.url(), /step=cached-null$/);
    await page.evaluate(() => { document.documentElement.dir = 'rtl'; });
    area = (await bar.boundingBox())!;
    await move(0.05);
    await page.mouse.down();
    await move(0.98);
    await page.mouse.up();
    assert.equal(await current.getAttribute('data-step'), 'reader-request');
    assert.match(page.url(), /step=reader-request$/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await rm(folder, {recursive: true, force: true});
  }
});

test('scrub the two requests inside a detail and return to the same discrete story stop', {
  skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for Chromium',
}, async () => {
  const folder = await mkdtemp(join(tmpdir(), 'scrub-detail-'));
  const browser = await launch();
  try {
    const file = join(folder, 'poppy.html');
    await buildExplainer(await collectProject('scenes/explainers/poppy', { write: false }), file);
    const page = await browser.newPage({ offline: true });
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    const slider = page.getByRole('slider', { name: /Details/ });
    const summary = page.locator('#picture-summary');
    const ink = () => page.locator('.stage svg').first().screenshot();
    await page.goto(pathToFileURL(file).href + '?approve=read-write&step=lanes&rayner.move=1');
    await page.waitForSelector('[data-ready=true]', { state: 'attached' });
    assert.equal(await slider.getAttribute('max'), '1');
    assert.match(await summary.innerText(), /Website lane.*answered 204/);
    const web = await ink();
    await slider.press('ArrowRight');
    assert.match(page.url(), /step=lanes$/);
    assert.match(await summary.innerText(), /Chat lane.*answered 201/);
    assert.ok(!web.equals(await ink()));
    await slider.press('ArrowLeft');
    assert.match(page.url(), /step=lanes&rayner.move=1$/);
    assert.ok(web.equals(await ink()));
    await page.getByRole('button', { name: 'Back to the explanation' }).click();
    assert.equal(await page.getByRole('slider').count(), 0);
    const bar = page.locator('.step-bar');
    assert.equal(await bar.locator('[aria-current=step]').getAttribute('data-step'), 'errand');
    assert.equal(await bar.locator('[data-step=lanes]').count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await rm(folder, { recursive: true, force: true });
  }
});
