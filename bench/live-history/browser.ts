// Native browser boundary: exact same fixture, histories and sequential samples for either checkout.
// node bench/live-history/browser.ts [--root /path/to/checkout]
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { launch } from '../../tools/lib/browser.ts';
import { serve } from '../../tools/lib/explain-serve.ts';
import { historyScene } from './fixture.ts';
const { values } = parseArgs({ options: { root: { type: 'string', default: '.' } } });
const root = resolve(values.root!);
const { collectProject } = await import(pathToFileURL(join(root, 'tools/lib/explain-project.ts')).href);
const { buildExplainer } = await import(pathToFileURL(join(root, 'tools/lib/explain-build.ts')).href);
const percentile = (ns: number[], q: number) => ns.toSorted((a, b) => a - b)[Math.floor((ns.length - 1) * q)]!;
const folder = await mkdtemp(join(tmpdir(), 'rayner-history-bench-'));
const browser = await launch();
const rows = [];
let server: Awaited<ReturnType<typeof serve>> | undefined;
try {
  await writeFile(join(folder, 'scene.ts'), historyScene);
  await buildExplainer(await collectProject(folder, { write: false }), join(folder, 'history.html'));
  server = await serve(folder, 0, 'history.html');
  for (const shape of ['counter', 'growing']) for (const length of [64, 512, 2048]) for (const reducedMotion of ['reduce', 'no-preference'] as const) {
    const page = await browser.newPage({ viewport: { width: 1180, height: 900 }, reducedMotion });
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    const cdp = await page.context().newCDPSession(page);
    const heap = async () => {
      await cdp.send('HeapProfiler.collectGarbage');
      return (await cdp.send('Runtime.getHeapUsage')).usedSize;
    };
    const query = new URLSearchParams({ shape, step: 'read' }).toString() + '&sent=' + Array(length).fill('again').join(',');
    await page.goto(`${server.url}/history.html?${query}`);
    await page.waitForSelector('[data-ready=true]');
    await page.waitForFunction(() => !document.querySelector('.stage[aria-busy], #content.loading') && !!document.querySelector<HTMLElement>('.live')?.dataset.drawn);
    const heapAtLink = await heap();
    const times: number[] = [], calls: number[] = [];
    for (let i = 0; i < 26; i++) {
      const row = await page.evaluate(() => new Promise<{ ms: number; calls: number }>(resolve => {
        const row = document.querySelector<HTMLElement>('.live')!, before = row.dataset.drawn;
        const count = () => (globalThis as typeof globalThis & { historyReducerCalls: number }).historyReducerCalls;
        const was = count(), began = performance.now();
        const check = () => {
          if (row.dataset.drawn !== before && !document.querySelector('.stage[aria-busy]')) {
            observer.disconnect();
            resolve({ ms: performance.now() - began, calls: count() - was });
          }
        };
        const observer = new MutationObserver(check);
        observer.observe(document.querySelector('#content')!, { childList: true, subtree: true, attributes: true });
        document.querySelector<HTMLButtonElement>('[data-event=again]')!.click();
        check();
      }));
      if (i) { times.push(row.ms); calls.push(row.calls); }
    }
    assert.equal(new URL(page.url()).searchParams.get('sent')!.split(',').length, length + 26);
    assert.match(await page.locator('.live-said').innerText(), new RegExp(`count ${length + 26}`));
    await page.waitForFunction(() => !document.querySelector('svg.leaving'));
    const heapAfterPresses = await heap();
    await page.locator('.live-tools button').last().click();
    await page.waitForFunction(() => document.querySelector<HTMLElement>('.live')?.dataset.drawn === '' && !document.querySelector('.stage[aria-busy]'));
    await page.waitForFunction(() => !document.querySelector('svg.leaving'));
    const heapAfterReset = await heap();
    assert.deepEqual(errors, []);
    rows.push({ shape, length, reducedMotion, medianMs: percentile(times, .5), p95Ms: percentile(times, .95), reducerCalls: [...new Set(calls)], heapAtLink, heapAfterPresses, heapAfterReset });
    console.error(JSON.stringify(rows.at(-1)));
    await page.close();
  }
  console.log(JSON.stringify({ root, node: process.version, browser: browser.version(), viewport: '1180x900', warmup: 1, samples: 25, rows }, null, 2));
} finally { await browser.close(); server?.close(); await rm(folder, { recursive: true, force: true }); }
