// In Chromium, a shared-runtime page draws what its portable page draws, served with its own
// headers and framed cross-origin by the loader; opened from disk it keeps its poster and says
// which file it needed.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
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
const servers: Record<'portable' | 'shared' | 'host', Awaited<ReturnType<typeof serve>>> = {} as never;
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

test('opened from disk, a shared-runtime page keeps its poster and names the runtime it needed', options, async () => {
  const { page, errors } = await watched();
  await page.goto(pathToFileURL(join(folder, 'shared', 'lru-mru.html')).href);
  await page.waitForFunction(() => document.readyState === 'complete');
  assert.ok(await page.$('.stage.poster svg'), 'the poster');
  assert.equal(await page.evaluate(() => document.getElementById('content')!.dataset.ready), undefined);
  assert.ok(errors.some((e) => /The shared runtime rayner-runtime-[0-9a-f]{16}\.js did not load/.test(e)), errors.join('\n'));
  await page.close();
});
