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
    await go('sunset');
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
    const flat = await ink();
    await change('Toggle skyline', '0.13° below');
    assert.match(await summary.innerText(), /27 May.*0.37° right/);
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
    assert.match(page.url(), /step=high&rayner.frame=/);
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
