// In Chromium, a still page steps through its pictures by button, list, keyboard, setting and
// link, keeps the address on the step, starts from a folder on disk, is framed and sized by the
// loader, and without JavaScript shows its first picture and caption.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Browser, Page } from 'playwright-core';
import { launch } from '../../tools/lib/browser.ts';
import { collectProject } from '../../tools/lib/explain-project.ts';
import { buildLoader } from '../../tools/lib/explain-build.ts';
import { buildStillExplainer } from '../../tools/lib/explain-still.ts';
import { serve } from '../../tools/lib/explain-serve.ts';
import { describeExplainer } from '../../explain/testing.ts';
import type { ExplainerDescription } from '../../explain/testing.ts';

const enabled = !!process.env.EXPLAIN_BROWSER;
const options = { skip: enabled ? false : 'set EXPLAIN_BROWSER=1 to step through a still page in Chromium' };
let browser: Browser, folder: string, described: ExplainerDescription;
const servers: Awaited<ReturnType<typeof serve>>[] = [];
before(async () => {
  if (!enabled) return;
  folder = await mkdtemp(join(tmpdir(), 'rayner-still-browser-'));
  const project = await collectProject('scenes/tutorial/leap-year/scene.ts', { write: false });
  described = await describeExplainer(project.Scene, { snapshots: project.store });
  await buildStillExplainer(project, join(folder, 'page', 'leap-year.html'));
  browser = await launch();
});
after(async () => {
  if (!enabled) return;
  await browser?.close();
  for (const server of servers) server.close();
  if (folder) await rm(folder, { recursive: true, force: true });
});

const watched = async (page?: Page) => {
  page ??= await browser.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return { page, errors };
};
const fileUrl = (query = '') => pathToFileURL(join(folder, 'page', 'leap-year.html')).href + query;
const caption = (page: Page) => page.locator('.caption').innerText();
const current = (page: Page) => page.locator('.steps [aria-current=step]').innerText();
const firstParagraph = (text: string) => text.split(/\n{2,}/)[0]!;

test('a still page steps by button, list and keyboard, and its address names the step and scenario', options, async () => {
  const { page, errors } = await watched();
  const steps = described.scenarios[0]!.steps;
  await page.goto(fileUrl());
  await page.waitForSelector('#content[data-ready=true]');
  assert.ok((await caption(page)).startsWith(firstParagraph(steps[0]!.caption)));
  assert.equal(await page.locator('.stage').getAttribute('aria-label'), steps[0]!.picture);
  assert.ok(await page.locator('button.previous').isDisabled());
  const first = await page.locator('.stage').innerHTML();
  await page.locator('button.next').click();
  assert.equal(await current(page), steps[1]!.title);
  assert.notEqual(await page.locator('.stage').innerHTML(), first, 'the picture changes');
  assert.equal(new URL(page.url()).searchParams.get('step'), steps[1]!.step);
  await page.keyboard.press('End');
  assert.equal(await current(page), steps.at(-1)!.title);
  assert.ok(await page.locator('button.next').isDisabled());
  await page.locator('.steps button').first().click();
  assert.equal(await current(page), steps[0]!.title);
  assert.deepEqual(errors, []);
  await page.close();
});

test('a keyboard reader keeps focus on the controls: on a chosen step, and as Next reaches the end', options, async () => {
  const { page, errors } = await watched();
  const steps = described.scenarios[0]!.steps;
  await page.goto(fileUrl());
  await page.waitForSelector('#content[data-ready=true]');
  const focused = () => page.evaluate(() => {
    const element = document.activeElement as HTMLElement | null;
    return element === document.body || !element ? 'body' : `${element.tagName.toLowerCase()}${element.className ? '.' + element.className : ''}:${element.textContent}`;
  });
  // Choosing a step in the list keeps that step's button focused, so Tab goes on from there.
  await page.locator('.steps button').nth(1).focus();
  await page.keyboard.press('Enter');
  assert.equal(await current(page), steps[1]!.title);
  assert.equal(await focused(), `button:${steps[1]!.title}`);
  await page.keyboard.press('ArrowRight');
  assert.equal(await current(page), steps[2]!.title);
  assert.equal(await focused(), `button:${steps[1]!.title}`, 'the arrow keys leave focus where it was');
  // Next, pressed to the last step, hands focus to Previous instead of dropping it.
  await page.keyboard.press('Home');
  await page.locator('button.next').focus();
  for (let i = 0; i < steps.length; i++) if (!(await page.locator('button.next').isDisabled())) await page.keyboard.press('Enter');
  assert.equal(await current(page), steps.at(-1)!.title);
  assert.match(await focused(), /^button\.previous:/);
  await page.keyboard.press('Enter');
  assert.equal(await current(page), steps.at(-2)!.title);
  assert.deepEqual(errors, []);
  await page.close();
});

test('a setting switches scenario and keeps the step; a link opens a step of a scenario', options, async () => {
  const { page, errors } = await watched();
  const setting = described.settings[0]!, other = setting.options.find((o) => o.value !== setting.default)!;
  const scenario = described.scenarios.find((s) => s.values[setting.id] === other.value)!;
  await page.goto(fileUrl());
  await page.waitForSelector('#content[data-ready=true]');
  await page.locator('button.next').click();
  await page.locator(`select[data-setting="${setting.id}"]`).selectOption(other.value);
  assert.equal(await current(page), scenario.steps[1]!.title);
  assert.ok((await caption(page)).startsWith(firstParagraph(scenario.steps[1]!.caption)));
  assert.equal(new URL(page.url()).searchParams.get(setting.id), other.value);
  const last = scenario.steps.at(-1)!;
  await page.goto(fileUrl(`?${setting.id}=${encodeURIComponent(other.value)}&step=${encodeURIComponent(last.step)}`));
  await page.waitForSelector('#content[data-ready=true]');
  assert.equal(await current(page), last.title);
  assert.equal(await page.locator(`select[data-setting="${setting.id}"]`).inputValue(), other.value);
  assert.deepEqual(errors, []);
  await page.close();
});

test('the loader frames a still page from another origin and sizes it to its content', options, async () => {
  const pageServer = await serve(join(folder, 'page'), 0, 'leap-year.html');
  servers.push(pageServer);
  await buildLoader(join(folder, 'host', 'loader.js'));
  await writeFile(join(folder, 'host', 'index.html'), `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="reader"></div><script src="loader.js" data-src="${pageServer.url}/leap-year.html" data-target="reader" data-title="Leap year"></script>`);
  const hostServer = await serve(join(folder, 'host'), 0, 'index.html');
  servers.push(hostServer);
  const { page, errors } = await watched();
  await page.goto(hostServer.url + '/index.html');
  const frame = await (await page.waitForSelector('#reader iframe')).contentFrame();
  await frame!.waitForSelector('#content[data-ready=true]');
  await page.waitForFunction(() => {
    const iframe = document.querySelector('#reader iframe') as HTMLIFrameElement;
    const inner = iframe.contentDocument;
    return iframe.getBoundingClientRect().height > 200 && !inner;
  });
  assert.deepEqual(errors, []);
  await page.close();
});

test('without JavaScript a still page shows its first picture and caption, and no controls', options, async () => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(fileUrl());
  assert.ok(await page.locator('.stage svg').isVisible());
  assert.ok((await caption(page)).startsWith(firstParagraph(described.scenarios[0]!.steps[0]!.caption)));
  assert.equal(await page.locator('nav.controls').isVisible(), false);
  await context.close();
});
