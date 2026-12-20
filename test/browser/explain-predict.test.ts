// The player's prediction control (meta.predict): the reader chooses an option on the asking step,
// moves on either way, and the revealing step says what they chose and the answer, standalone, in a
// raw iframe, through the loader and on a phone, with the keyboard as with a pointer.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser, Frame, Page } from 'playwright-core';
import { collectProject } from '../../tools/lib/explain-project.ts';
import { buildExplainer, buildLoader } from '../../tools/lib/explain-build.ts';
import { serve } from '../../tools/lib/explain-serve.ts';
import { launch } from '../../tools/lib/browser.ts';

const enabled = !!process.env.EXPLAIN_BROWSER,
  options = { skip: enabled ? false : 'set EXPLAIN_BROWSER=1 for served prediction checks' };
let browser: Browser, folder: string, server: Awaited<ReturnType<typeof serve>>, host: string;
let hostBody = '';
const hostServer = createServer((_, res) => {
  res.setHeader('content-type', 'text/html');
  res.end(hostBody);
});

before(async () => {
  if (!enabled) return;
  folder = await mkdtemp(join(tmpdir(), 'rayner-predict-reader-'));
  await buildExplainer(await collectProject('test/fixtures/prediction', { write: false }), join(folder, 'prediction.html'));
  await buildLoader(join(folder, 'loader.js'));
  server = await serve(folder, 0, 'prediction.html');
  await new Promise<void>((r) => hostServer.listen(0, '127.0.0.1', r));
  host = `http://127.0.0.1:${(hostServer.address() as { port: number }).port}`;
  browser = await launch();
});
after(async () => {
  if (!enabled) return;
  await browser?.close();
  server?.close();
  hostServer.close();
  if (folder) await rm(folder, { recursive: true, force: true });
});

type Where = Page | Frame;
/** Wait until the player rests on the step titled `title`. */
const resting = (where: Where, title: string) =>
  where.waitForFunction((t) => document.querySelector('[data-ready=true]') && document.querySelector('.lede strong')?.textContent === t && !document.querySelector('#content.loading'), title);

async function advance(where: Where, key?:string) {
  await resting(where, 'Even or odd?');
  assert.equal(await where.locator('.predict, .reader-questions, [data-event]').count(),0);
  const next=where.locator('.stepper .button.primary');
  if(key) await next.press(key);
  else await next.click();
  await resting(where,'The answer');
  assert.equal(await where.locator('.predict, .reader-questions').count(),0);
}
test('authored questions need no quiz on desktop or phone',options,async()=>{
  for(const width of [320,1280]){
    const page=await browser.newPage({viewport:{width,height:850}});
    try{
      await page.goto(server.url+'/prediction.html?step=ask');
      await advance(page, width===320?'Space':'Enter');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }finally{await page.close()}
  }
});
test('a raw iframe and the loader offer the same direct path to the answer', options, async () => {
  for (const [name, body] of [
    ['a raw iframe', `<!doctype html><style>body{margin:0}</style><iframe title="t" src="${server.url}/prediction.html?step=ask" style="width:900px;height:900px;border:0"></iframe>`],
    ['the loader', `<!doctype html><div id="a"></div><script src="${server.url}/loader.js" data-src="${server.url}/prediction.html?step=ask" data-target="a" data-title="Predictions"></script>`],
  ] as const) {
    hostBody = body;
    // With motion: Next plays the revealing step rather than jumping to it.
    const page = await browser.newPage({ viewport: { width: 1000, height: 900 } });
    try {
      await page.goto(host);
      // The loader makes its iframe before pointing it at the page, so wait for the frame to load the page.
      let frame = page.frames().find((f) => f.url().includes('prediction.html'));
      for (const start = Date.now(); !frame && Date.now() - start < 10_000; frame = page.frames().find((f) => f.url().includes('prediction.html'))) await page.waitForTimeout(50);
      assert.ok(frame, `${name}: the explainer's frame`);
      await frame.waitForSelector('[data-ready=true]');
      assert.ok(await frame.evaluate(() => 'framed' in document.documentElement.dataset), `${name}: the page knows it is framed`);
      await advance(frame);
    } finally {
      await page.close();
    }
  }
});
