// Native keyboard activation keeps the reader on the same event, including after its outcome changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page } from 'playwright-core';
import { collectProject } from '../../tools/lib/explain-project.ts';
import { buildExplainer } from '../../tools/lib/explain-build.ts';
import { serve } from '../../tools/lib/explain-serve.ts';
import { launch } from '../../tools/lib/browser.ts';
import { encodeLog } from '../../app/embed-live.ts';

const options = { skip: process.env.EXPLAIN_BROWSER ? false : 'set EXPLAIN_BROWSER=1 for native live-event keyboard checks' };
const landed = (page: Page, log: string[]) => page.waitForFunction(value =>
  document.querySelector<HTMLElement>('.live')?.dataset.drawn === value &&
  !document.querySelector('.stage[aria-busy], svg.leaving, #content.loading'), encodeLog(log));
const focused = (page: Page, event: string) => page.locator(`.live-events button[data-event="${event}"]`).evaluate(b => b === document.activeElement);
const sent = (page: Page) => new URL(page.url()).searchParams.get('sent');
const picture = (page: Page) => page.locator('.stage svg:not(.leaving)').evaluate(svg => svg.outerHTML);

test('native Enter and Space retain live-event focus, outcomes and order at both widths and motion preferences', options, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rayner-live-keyboard-'));
  let server: Awaited<ReturnType<typeof serve>> | undefined;
  const browser = await launch();
  try {
    await writeFile(join(dir, 'scene.ts'), `import {Scene,Text,Group,keyed} from 'rayner';
import { Machine } from 'rayner/drawing';
import { refuse } from 'rayner/model';
import { stage } from 'rayner/testing';
export default class Repeat extends Scene {static meta={id:'keyboard-repeat'};state={n:0};
async construct(){const s=stage(this);const p=await s.present({add:st=>new Group(keyed(new Text('count '+st.n,{fontSize:.6}),'count')),runTime:0});
s.keep(p,{describe:()=>p.texts.join(' ')});const m=new Machine(this,{start:{n:0},events:['repeat','refuse','beyond'],labels:{repeat:'Again',refuse:'Refuse',beyond:'Stop'},views:[p],runTime:.05,
next:(st,e)=>e==='refuse'?refuse('a deliberate refusal'):{n:st.n+1},bound:(_st,e)=>e==='beyond'?'the story ends here':undefined});
await this.step('read');m.offer();await this.wait(.05);}}`);
    await buildExplainer(await collectProject(dir, { write: false }), join(dir, 'repeat.html'));
    await buildExplainer(await collectProject('scenes/tutorial/door', { write: false }), join(dir, 'door.html'));
    server = await serve(dir, 0, 'repeat.html');
    for (const reducedMotion of ['reduce', 'no-preference'] as const) for (const width of [390, 1180]) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion });
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      try {
        await page.goto(`${server.url}/repeat.html?step=read`);
        await page.waitForSelector('[data-ready=true]');
        await landed(page, []);
        const order = () => page.locator('.live-events button').evaluateAll(bs => bs.map(b => (b as HTMLElement).dataset.event));
        assert.deepEqual(await order(), ['repeat', 'refuse', 'beyond']);
        const repeat = page.locator('[data-event=repeat]');
        await repeat.focus();
        const log: string[] = [];
        for (const key of ['Enter', 'Enter', 'Space']) {
          const before = await picture(page);
          await page.keyboard.press(key);
          log.push('repeat');
          await landed(page, log);
          assert.equal(await focused(page, 'repeat'), true, `${width}/${reducedMotion}/${key}: focus survives`);
          assert.equal(sent(page), encodeLog(log));
          assert.notEqual(await picture(page), before, 'the count actually changed');
          assert.match(await page.locator('.live-said').innerText(), /^Again\./);
          assert.deepEqual(await order(), ['repeat', 'refuse', 'beyond']);
        }
        // A keyboard user can also inspect another event with the pointer.
        const refuse = page.locator('[data-event=refuse]');
        await refuse.hover();
        assert.ok(await repeat.evaluate(b => b.matches(':focus-visible')));
        assert.equal(await page.locator('.live .reason:visible').innerText(), 'a deliberate refusal');
        for (const event of ['refuse', 'beyond']) {
          const button = page.locator(`[data-event=${event}]`), before = await picture(page);
          await button.focus();
          assert.equal(await page.locator('.live .reason:visible').count(), 1);
          assert.equal(await button.getAttribute('aria-disabled'), 'true');
          assert.equal(await button.getAttribute('data-outcome'), event === 'refuse' ? 'refused' : 'beyond');
          for (const key of ['Enter', 'Space']) {
            await page.keyboard.press(key);
            assert.equal(await focused(page, event), true);
            assert.equal(sent(page), encodeLog(log));
            assert.equal(await picture(page), before);
            assert.match(await page.locator('.live-said').innerText(), event === 'refuse' ? /a deliberate refusal/ : /the story ends here/);
          }
        }
        const undo = page.getByRole('button', { name: 'Undo', exact: true });
        await undo.focus();
        await page.keyboard.press('Enter');
        log.pop();
        await landed(page, log);
        assert.equal(await undo.evaluate(b => b === document.activeElement), true, 'Undo remains focused while available');
        const reset = page.getByRole('button', { name: 'Reset: the step’s own picture', exact: true });
        await reset.focus();
        await page.keyboard.press('Space');
        await landed(page, []);
        assert.equal(await focused(page, 'repeat'), true, 'Reset moves focus to first event before becoming disabled');
        assert.equal(await undo.isDisabled(), true);
        assert.equal(await reset.isDisabled(), true);
        await page.keyboard.press('Enter');
        await landed(page, ['repeat']);

        // The shipped starter changes Unlock from accepted to refused without changing its button.
        await page.goto(`${server.url}/door.html?step=locked`);
        await page.waitForSelector('[data-ready=true]');
        await landed(page, []);
        const unlock = page.locator('[data-event=unlock]');
        await unlock.focus();
        await page.keyboard.press('Enter');
        await landed(page, ['unlock']);
        assert.equal(await focused(page, 'unlock'), true);
        assert.equal(await unlock.getAttribute('data-outcome'), 'refused');
        assert.equal(await unlock.getAttribute('aria-disabled'), 'true');
        assert.deepEqual(await order(), ['open', 'close', 'lock', 'unlock']);
        // A disabled event can keep keyboard focus or the pointer after a press.
        // Its explanation must leave the controls for the next action in place.
        const reason = page.locator('#' + await unlock.getAttribute('aria-describedby'));
        const clear = async () => {
          const box = await reason.boundingBox(), tools = await page.locator('.live-tools').boundingBox();
          assert.ok(box && tools && box.height > 0, 'the reason and tools are visible');
          assert.ok(box.y >= tools.y + tools.height, 'the explanation stays below Undo and Reset');
          assert.ok(box.x >= 0 && box.x + box.width <= width, 'the explanation fits the viewport');
          return tools;
        };
        const keys = await clear();
        const closed = await picture(page);
        await page.keyboard.press('Space');
        assert.equal(sent(page), 'unlock');
        assert.equal(await picture(page), closed);
        assert.match(await page.locator('.live-said').innerText(), /the door is closed, not locked/);
        assert.equal(await focused(page, 'unlock'), true);
        await page.keyboard.press('Tab');
        assert.equal(await reason.isVisible(), false);
        assert.deepEqual(await page.locator('.live-tools').boundingBox(), keys);
        await unlock.hover();
        assert.deepEqual(await clear(), keys);
        assert.deepEqual(errors, []);
      } finally { await page.close(); }
    }
  } finally { await browser.close(); server?.close(); await rm(dir, { recursive: true, force: true }); }
});

test('an appended event validates only new reducer work; links, refusals, Undo and Reset keep exact replay semantics', options, async () => {
  const { historyScene } = await import('../../bench/live-history/fixture.ts');
  const dir = await mkdtemp(join(tmpdir(), 'rayner-live-endpoint-'));
  const browser = await launch();
  let server: Awaited<ReturnType<typeof serve>> | undefined;
  try {
    await writeFile(join(dir, 'scene.ts'), historyScene);
    await buildExplainer(await collectProject(dir, { write: false }), join(dir, 'history.html'));
    server = await serve(dir, 0, 'history.html');
    const page = await browser.newPage({ reducedMotion: 'reduce' }), fresh = await browser.newPage({ reducedMotion: 'reduce' });
    const calls = () => page.evaluate(() => (globalThis as typeof globalThis & { historyReducerCalls: number }).historyReducerCalls);
    try {
      for (const shape of ['counter', 'growing']) for (const length of [16, 128]) {
        const prefix = Array<string>(length).fill('again');
        await page.goto(`${server.url}/history.html?${new URLSearchParams({ shape, step: 'read', sent: prefix.join(',') })}`);
        await page.waitForSelector('[data-ready=true]');
        await landed(page, prefix);
        const before = await calls();
        await page.locator('[data-event=again]').focus();
        await page.keyboard.press('Enter');
        await landed(page, [...prefix, 'again']);
        const work = await calls() - before;
        assert.ok(work > 0 && work <= 8, `${shape}/${length}: ${work} reducer calls; appending must not replay the prefix`);
        assert.equal(sent(page), [...prefix, 'again'].join(','));
        assert.match(await page.locator('.live-said').innerText(), new RegExp(`count ${length + 1}`));
        await fresh.goto(page.url());
        await fresh.waitForSelector('[data-ready=true]');
        await landed(fresh, [...prefix, 'again']);
        assert.equal(await picture(page), await picture(fresh), 'incremental state paints the fresh replay picture');
        await page.getByRole('button', { name: 'Undo', exact: true }).click();
        await landed(page, prefix);
        assert.equal(sent(page), prefix.join(','));
        assert.match(await page.locator('.live-said').innerText(), new RegExp(`count ${length}`));
        await page.locator('.live-tools button').last().click();
        await landed(page, []);
        await page.keyboard.press('Space');
        await landed(page, ['again']);
        assert.match(await page.locator('.live-said').innerText(), /count 1/);
      }
      for (const stopped of ['refuse', 'beyond', 'unknown']) {
        const prefix = ['again', 'again'];
        await page.goto(`${server.url}/history.html?step=read&sent=${[...prefix, stopped, 'again'].join(',')}`);
        await page.waitForSelector('[data-ready=true]');
        await landed(page, prefix);
        assert.equal(sent(page), prefix.join(','), `${stopped}: invalid suffix is removed from URL`);
        await page.locator('[data-event=again]').focus();
        await page.keyboard.press('Enter');
        await landed(page, [...prefix, 'again']);
        assert.match(await page.locator('.live-said').innerText(), /count 3/);
        await page.goBack();
        await landed(page, prefix);
        assert.equal(sent(page), prefix.join(','), 'Back restores the normalized prefix');
        await page.locator('[data-event=again]').focus();
        await page.keyboard.press('Space');
        await landed(page, [...prefix, 'again']);
        assert.match(await page.locator('.live-said').innerText(), /count 3/);
      }
    } finally { await page.close(); await fresh.close(); }
  } finally { await browser.close(); server?.close(); await rm(dir, { recursive: true, force: true }); }
});
