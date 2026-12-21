// In Chromium, a shared-runtime page draws what its portable page draws, served with its own
// headers and framed cross-origin by the loader; opened from a folder on disk it starts too.
// Without its runtime, or beside another one, the reader sees the page's failure message.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Browser, Frame, Page } from 'playwright-core';
import { launch } from '../../tools/lib/browser.ts';
import { collectProject, defaultScenario } from '../../tools/lib/explain-project.ts';
import { buildExplainer, buildLoader } from '../../tools/lib/explain-build.ts';
import { serve } from '../../tools/lib/explain-serve.ts';
import { sharedRuntime } from '../../tools/lib/shared-runtime.ts';

const enabled = !!process.env.EXPLAIN_BROWSER;
const options = { skip: enabled ? false : 'set EXPLAIN_BROWSER=1 to compare shared-runtime pages in Chromium' };
// A scene with no diagram, and one with diagrams that imports rayner/testing.
const SCENES = { 'lru-mru': 'scenes/tutorial/lru-mru', 'agentic-mermaid': 'scenes/explainers/agentic-mermaid' };
let browser: Browser, folder: string;
const servers: Record<'portable' | 'shared' | 'host' | 'pinned' | 'altered', Awaited<ReturnType<typeof serve>>> = {} as never;
const steps = new Map<string, string[]>();
before(async () => {
  if (!enabled) return;
  folder = await mkdtemp(join(tmpdir(), 'rayner-shared-runtime-'));
  const runtime = await sharedRuntime();
  for (const [id, scene] of Object.entries(SCENES)) {
    const project = await collectProject(scene, { write: false });
    steps.set(id, defaultScenario(project).trace.steps.map((s) => s.step));
    await buildExplainer(project, join(folder, 'portable', id + '.html'));
    await buildExplainer(project, join(folder, 'shared', id + '.html'), { runtime });
  }
  // With integrity: the same page and runtime, and beside a copy whose bytes differ but whose id does not.
  const lru = await collectProject(SCENES['lru-mru'], { write: false });
  for (const name of ['pinned', 'altered'] as const) await buildExplainer(lru, join(folder, name, 'lru-mru.html'), { runtime, integrity: true });
  await writeFile(join(folder, 'altered', runtime.file), runtime.text + '\n;globalThis.altered=true;\n');
  servers.pinned = await serve(join(folder, 'pinned'), 0, 'lru-mru.html');
  servers.altered = await serve(join(folder, 'altered'), 0, 'lru-mru.html');
  servers.portable = await serve(join(folder, 'portable'), 0, 'lru-mru.html');
  servers.shared = await serve(join(folder, 'shared'), 0, 'lru-mru.html');
  await buildLoader(join(folder, 'host', 'loader.js'));
  await writeFile(join(folder, 'host', 'index.html'), `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="reader"></div><script src="loader.js" data-src="${servers.shared.url}/lru-mru.html" data-target="reader" data-title="LRU"></script>`);
  servers.host = await serve(join(folder, 'host'), 0, 'index.html');
  browser = await launch();
});
after(async () => {
  if (!enabled) return;
  await browser?.close();
  for (const server of Object.values(servers)) server?.close();
  if (folder) await rm(folder, { recursive: true, force: true });
});

const watched = async () => {
  const page = await browser.newPage(), errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return { page, errors };
};
const ready = (page: Page | Frame) => page.waitForSelector('#content[data-ready="true"]', { state: 'attached', timeout: 30_000 });

test('every resting step of a shared-runtime page is the portable page’s picture, with no console error', options, async () => {
  for (const [id, names] of steps) {
    const pictures: Record<string, string[]> = { portable: [], shared: [] };
    for (const mode of ['portable', 'shared'] as const) {
      const { page, errors } = await watched();
      for (const step of names) {
        await page.goto(`${servers[mode].url}/${id}.html?step=${encodeURIComponent(step)}`);
        await ready(page);
        pictures[mode]!.push(await page.evaluate(() => document.querySelector('.stage svg')!.outerHTML));
      }
      assert.deepEqual(errors, [], `${id} (${mode})`);
      await page.close();
    }
    assert.equal(pictures.shared!.length, names.length);
    names.forEach((step, i) => assert.equal(pictures.shared![i], pictures.portable![i], `${id}/${step}`));
  }
});

test('the loader frames a shared-runtime page from another origin, and it starts', options, async () => {
  const { page, errors } = await watched();
  await page.goto(servers.host.url + '/index.html');
  const frame = await (await page.waitForSelector('#reader iframe')).contentFrame();
  await ready(frame!);
  assert.deepEqual(errors, []);
  await page.close();
});

test('opened from a folder on disk, a shared-runtime page starts beside its runtime, under its own policy', options, async () => {
  const { page, errors } = await watched();
  await page.goto(pathToFileURL(join(folder, 'shared', 'lru-mru.html')).href);
  await ready(page);
  assert.ok((await page.$$('button')).length > 0, 'the controls');
  assert.deepEqual(errors, []);
  // The page's <meta> policy is in force: an inline script it does not pin is refused.
  const ran = await page.evaluate(async () => {
    const s = document.createElement('script');
    s.textContent = 'window.unpinned = true';
    document.body.append(s);
    await new Promise((r) => setTimeout(r, 50));
    return 'unpinned' in window;
  });
  assert.equal(ran, false, 'an unpinned inline script runs');
  await page.close();
});

test('without its runtime, or beside a different one, a shared-runtime page shows the reader its failure message', options, async () => {
  for (const [name, runtimeText] of [['missing', undefined], ['different', `globalThis.__raynerRuntime={id:'0000000000000000',modules:{}}`]] as const) {
    const lone = join(folder, name);
    await cp(join(folder, 'shared', 'lru-mru.html'), join(lone, 'lru-mru.html'));
    const runtime = await sharedRuntime();
    if (runtimeText) await writeFile(join(lone, runtime.file), runtimeText);
    const { page, errors } = await watched();
    await page.goto(pathToFileURL(join(lone, 'lru-mru.html')).href);
    await page.waitForFunction(() => document.readyState === 'complete');
    assert.ok(await page.$('.stage.poster svg'), `${name}: the poster`);
    assert.ok(await page.isVisible('#content [role="alert"]'), `${name}: the failure message`);
    assert.equal(await page.evaluate(() => document.getElementById('content')!.dataset.ready), undefined);
    assert.ok(errors.some((e) => e.includes(`The shared runtime ${runtime.file} did not load`)), errors.join('\n'));
    await page.close();
  }
});

test('with integrity, a served page starts beside its runtime, refuses a runtime whose bytes differ, and does not start from disk', options, async () => {
  const pinned = await watched();
  await pinned.page.goto(servers.pinned.url + '/lru-mru.html');
  await ready(pinned.page);
  assert.equal(await pinned.page.locator('#content [role="alert"]').count(), 0);
  assert.deepEqual(pinned.errors, []);
  // Browsers refuse integrity on a file opened from disk, so the same page there shows its failure message.
  await pinned.page.goto(pathToFileURL(join(folder, 'pinned', 'lru-mru.html')).href);
  await pinned.page.waitForFunction(() => document.readyState === 'complete');
  assert.ok(await pinned.page.isVisible('#content [role="alert"]'), 'the failure message from disk');
  await pinned.page.close();
  // The altered file declares the right id, which the id check alone would accept.
  const altered = await watched();
  await altered.page.goto(servers.altered.url + '/lru-mru.html');
  await altered.page.waitForFunction(() => document.readyState === 'complete');
  assert.ok(await altered.page.isVisible('#content [role="alert"]'), 'the failure message');
  assert.equal(await altered.page.evaluate(() => 'altered' in window), false, 'the altered runtime ran');
  assert.equal(await altered.page.evaluate(() => document.getElementById('content')!.dataset.ready), undefined);
  assert.ok(altered.errors.some((e) => /integrity/i.test(e)), altered.errors.join('\n'));
  await altered.page.close();
});
