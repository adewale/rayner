import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { collectProject } from '../../tools/lib/explain-project.ts';
import type { Project } from '../../tools/lib/explain-project.ts';
import { buildExplainer } from '../../tools/lib/explain-build.ts';
import { serve } from '../../tools/lib/explain-serve.ts';
import { launch } from '../../tools/lib/browser.ts';
import { SENT, acceptedLog, encodeLog, outcomes } from '../../tools/lib/explain-event-log.ts';
import { logStart, runLive } from '../../explain/live.ts';
import type { Live } from '../../explain/live.ts';

const enabled = !!process.env.EXPLAIN_BROWSER;
const options = { skip: enabled ? false : 'set EXPLAIN_BROWSER=1 for served live machine checks' };
const LIVE_STEPS = {
  'ring-buffer': ['result'],
  'ring-buffer-code': ['result', 'implementation-result'],
  'cache-policies': ['evict', 'try'],
  'state-machine': ['send'],
  statecharts: ['parent', 'frother'],
  'token-bucket': ['later'],
  'monty-hall': ['choice'],
  'latest-search': ['overwrite', 'reader-guard', 'page-only'],
  'oauth-pkce': ['any-order'],
  'just-bash': ['lesson'],
  'python-dict': ['broken', 'marker', 'missing'],
  'bloom-filter': ['try'],
} as const;

type Subject = {
  id: string;
  file: string;
  values: Record<string, string>;
  step: string;
  live: Live;
  base: { from: 'rest' | 'start'; state: object };
};
let folder: string, browser: Browser, server: Awaited<ReturnType<typeof serve>>;
const subjects: Subject[] = [];

before(async () => {
  if (!enabled) return;
  folder = await mkdtemp(join(tmpdir(), 'rayner-live-'));
  for (const [id, expectedSteps] of Object.entries(LIVE_STEPS)) {
    const project: Project = await collectProject(`scenes/explainers/${id}`, { write: false });
    const file = `${id}.html`;
    await buildExplainer(project, join(folder, file));
    // The default scenario's live steps (oauth-pkce's default replays the theft, which has its machine).
    const scenario = project.scenarios[0]!;
    assert.ok(scenario.live);
    assert.deepEqual([...scenario.live.keys()].sort(), [...expectedSteps].sort(), `${id}: default live steps`);
    for (const [step, live] of scenario.live) {
      const base = logStart(live.machine, (await runLive(scenario.Scene, step, live, [])).rest);
      assert.ok(base, `${id} ${step}: some event goes somewhere`);
      subjects.push({ id, file, values: scenario.values, step, live, base });
    }
  }
  server = await serve(folder, 0, 'ring-buffer.html');
  browser = await launch();
});
after(async () => {
  if (!enabled) return;
  await browser?.close();
  server?.close();
  if (folder) await rm(folder, { recursive: true, force: true });
});

const urlOf = (s: Subject, log: readonly string[]) =>
  `${server.url}/${s.file}?${new URLSearchParams({...s.values,step:s.step})}${log.length ? '&'+SENT+'='+encodeLog(log) : ''}`;

async function read(page: Page) {
  await page.waitForSelector('#content[data-ready=true]');
  assert.equal(await page.locator('.live, [data-event], .predict, .reader-questions').count(),0);
  assert.equal(new URL(page.url()).searchParams.has(SENT),false);
  return {
    step: await page.locator('.steps [aria-current=step]').getAttribute('data-step'),
    text: await page.locator('#picture-summary').textContent(),
    ink: await page.locator('.stage svg:not(.leaving)').evaluate(svg=>svg.innerHTML),
  };
}

test('every former event site ignores even legal events and exactly restores the authored state',options,async()=>{
  assert.equal(subjects.length,Object.values(LIVE_STEPS).flat().length);
  for(const width of [390,1280]){
    const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
    try{
      for(const s of subjects){
        const events=outcomes(s.live.machine,s.base.state);
        const log=events.filter(e=>e.kind==='next').map(e=>e.event).slice(0,1);
        assert.equal(log.length,1,s.id+' '+s.step);
        assert.deepEqual(acceptedLog(s.live.machine,s.base.state,log).kept,log);
        await page.goto(urlOf(s,[]));
        const resting=await read(page);
        assert.equal(resting.step,s.step);
        await page.goto(urlOf(s,log));
        assert.deepEqual(await read(page),resting,s.id+' '+s.step);
      }
      await page.evaluate(()=>{const b=document.createElement('button');b.dataset.event='defect';document.body.append(b);});
      await assert.rejects(read(page),assert.AssertionError);
    }finally{await page.close()}
  }
});
