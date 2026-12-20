import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { run } from '../../tools/explain.ts';
import { captureCommand } from '../lib/cli-contract.ts';
import { collectProject } from '../../tools/lib/explain-project.ts';
import { buildExplainer } from '../../tools/lib/explain-build.ts';
import { serve, watchedPage } from '../../tools/lib/explain-serve.ts';
import { launch } from '../../tools/lib/browser.ts';
import { encodeLog, SENT } from '../../tools/lib/explain-event-log.ts';

const enabled = !!process.env.EXPLAIN_BROWSER;
const options = { skip: !enabled && 'set EXPLAIN_BROWSER=1 for domain-contract reader checks' };
let folder: string, browser: Browser, server: Awaited<ReturnType<typeof serve>>;
before(async () => {
  if (!enabled) return;
  folder = await mkdtemp(join(tmpdir(), 'rayner-domain-contracts-'));
  for (const id of ['latest-search', 'poppy-sessions']) {
    const project = await collectProject(`scenes/explainers/${id}`, { capture: false, write: false });
    await buildExplainer(project, join(folder, id + '.html'));
  }
  const file = join(folder, 'readout-live.ts');
  await writeFile(file, `import {Scene} from 'rayner';import { Machine } from 'rayner/drawing';
import { refuse } from 'rayner/model';import { stage } from 'rayner/testing';import {card} from 'rayner/drawing';
export default class Readouts extends Scene{state={n:0};shown={enabled:false};static meta={id:'readout-live',watch:[{source:'model',key:'n',label:'Count'},{source:'shown',key:'enabled',label:'Enabled'},{source:'derived',key:'doubled',label:'Double'}]};
async construct(){const s=stage(this,{heading:false}),ctx=s.drawing;this.addJson(()=>({doubled:this.state.n*2}));await this.step('try',{title:'A counter',caption:'Each press adds one.'});const v=await s.present({add:st=>card(ctx,[['Count',st.n]],{width:8,size:.65}),runTime:0});const m=new Machine(this,{start:{n:0},events:['up'],next:st=>st.n<2?{n:st.n+1}:refuse('At two'),views:[v],runTime:.08});m.offer();}}`);
  await buildExplainer(await collectProject(file, { capture: false, write: false }), join(folder, 'readout-live.html'));
  server = await serve(folder, 0, 'latest-search.html');
  browser = await launch();
});

test('legacy event links cannot alter the recorded readouts', options, async () => {
  for (const width of [1280, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    try {
      const url = `${server.url}/readout-live.html?step=try`, rows = () => page.locator('.changes .change').allTextContents();
      await page.goto(url); await settled(page);
      const rest = ['Enabled: no', 'Double: 0'];
      assert.deepEqual(await rows(), rest);
      await page.goto(url+'&sent=up');
      await settled(page);
      assert.equal(await page.locator('[data-event]').count(),0);
      assert.deepEqual(await rows(), rest);
    } finally { await page.close(); }
  }
});
test('a watched preview reloads the authored link while the file stays offline', options, async () => {
  const source = join(folder, 'watch.ts'), out = join(folder, 'watch.html');
  const original = await readFile(join(folder, 'readout-live.ts'), 'utf8');
  async function build(caption: string) {
    await writeFile(source, original.replace('Each press adds one.', caption));
    return buildExplainer(await collectProject(source, { capture: false, write: false }), out);
  }
  const first = await build('First edition.');
  const watched = watchedPage(first);
  const host = await serve(folder, 0, 'watch.html', watched);
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await page.goto(host.url + '/?step=try&sent=up');
    await settled(page);
    assert.equal(await page.locator('.caption').innerText(), 'First edition.');
    const url = page.url();
    const second = await build('Second edition. Literal </body> in code.');
    watched.update(second);
    await page.locator('.caption').filter({ hasText: 'Second edition.' }).waitFor();
    await settled(page);
    assert.equal(page.url(), url);
    assert.equal((await readFile(out, 'utf8')).includes('.rayner-watch'), false);
    assert.match(await readFile(out + '.headers.json', 'utf8'), /connect-src 'none'/);
  } finally { await page.close(); host.close(); }
});

after(async () => {
  if (!enabled) return;
  await browser?.close(); await server?.close();
  await rm(folder, { recursive: true, force: true });
});
async function settled(page: Page) {
  await page.waitForFunction(() => document.querySelector('[data-ready=true]') && !document.querySelector('.stage[aria-busy],#content.loading,svg.leaving'));
  assert.equal(new URL(page.url()).searchParams.has(SENT),false);
}
const svg = (page: Page) => page.locator('.stage svg:not(.leaving)').evaluate(node => node.innerHTML);

test('the authored page stays fixed while the developer probe distinguishes event orders', options, async () => {
  for (const width of [1280, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    try {
      const url = `${server.url}/latest-search.html?step=page-only`;
      await page.goto(url); await settled(page);
      const blank = await svg(page);
      const probe = (events: string[])=>captureCommand(run)(['see', 'scenes/explainers/latest-search', '--link', url+'&sent='+encodeLog(events), '--json']);
      const events=['start A','start B','A lands'];
      await page.goto(url+'&sent='+encodeLog(events)); await settled(page);
      assert.equal(await svg(page),blank);
      const reply = await probe(events);
      assert.equal(reply.status, 0, reply.stderr);
      const { live } = JSON.parse(reply.stdout);
      assert.deepEqual(live.sent, ['start A', 'start B', 'A lands']);
      assert.equal(live.state.page, null);
      assert.deepEqual(live.choices.flatMap(({ kind, event }: { kind: string; event: string }) =>
        kind === 'next' ? [event] : []), ['B lands']);
      const earlier = await probe(['start A','A lands']);
      assert.equal(earlier.status, 0, earlier.stderr);
      assert.equal(JSON.parse(earlier.stdout).live.state.page, 'A');
    } finally { await page.close(); }
  }
});

test('reader watch rows distinguish displayed ticket links from actual request events', options, async () => {
  for (const width of [1280, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    try {
      for (const [step, links] of [['stranger', 0], ['address', 1], ['delegation', 3]] as const) {
        await page.goto(`${server.url}/poppy-sessions.html?step=${step}`);
        await page.waitForFunction(expected => document.querySelector('.steps [aria-current=step]')?.getAttribute('data-step') === expected && !document.querySelector('.stage[aria-busy],#content.loading'), step);
        assert.equal(await page.locator('.changes > span:first-child').textContent(), 'At this step');
        assert.deepEqual(await page.locator('.changes .change').allTextContents(), [`Links on the ticket: ${links}`]);
      }
      await page.goto(`${server.url}/poppy-sessions.html?step=send`);
      await page.waitForFunction(() => document.querySelector('.steps [aria-current=step]')?.getAttribute('data-step') === 'send' && !document.querySelector('.stage[aria-busy],#content.loading'));
      assert.deepEqual(await page.locator('.changes .change').allTextContents(), ['Request sent: no → yes', 'Links on the ticket: 3']);
    } finally { await page.close(); }
  }
});
