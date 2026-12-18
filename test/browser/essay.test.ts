import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collectProject } from '../../tools/lib/explain-project.ts';
import { buildExplainer } from '../../tools/lib/explain-build.ts';
import { serve } from '../../tools/lib/explain-serve.ts';
import { launch } from '../../tools/lib/browser.ts';
import { essayKey } from '../../app/embed-essay.ts';
import References from '../fixtures/reference-steps/scene.ts';

test('the essay link leaves an author’s mode setting available', () => {
  class WithMode extends References {
    static override settings = References.settings.map(setting => ({ ...setting, id: 'mode' }));
  }
  assert.equal(essayKey(References), 'mode');
  assert.equal(essayKey(WithMode), 'rayner.mode');
});

test('essay reads the selected story in order and links back to the pictured step', {
  skip: process.env.EXPLAIN_BROWSER ? false : 'set EXPLAIN_BROWSER=1 for the essay reader',
}, async () => {
  const folder = await mkdtemp(join(tmpdir(), 'rayner-essay-'));
  try {
    const project = await collectProject('test/fixtures/reference-steps', {write:false});
    await buildExplainer(project, join(folder, 'index.html'));
    const door = await collectProject('scenes/tutorial/door', {write:false});
    await buildExplainer(door, join(folder, 'door.html'));
    const tower = await collectProject('scenes/tutorial/hanoi', {write:false});
    await buildExplainer(tower, join(folder, 'tower.html'));
    const server = await serve(folder, 0, 'index.html');
    try {
      const browser = await launch();
      try {
        for (const width of [390,1280]) {
          const page = await browser.newPage({viewport:{width,height:860}});
          await page.goto(server.url + '?case=two&step=omega');
          await page.locator('.essay-link[href]').click();
          await page.locator('article.essay').waitFor();
          assert.equal(new URL(page.url()).searchParams.get('mode'),'essay');
          assert.deepEqual(await page.locator('article>section p').allTextContents(),['alpha in two','omega in two']);
          assert.deepEqual(await page.locator('article>details section h2').allTextContents(),['note','source','appendix']);
          assert.equal(await page.locator('article>section figure svg:visible').count(),2);
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          await page.locator('article>section').first().locator('figcaption>a').click();
          await page.locator('.stage svg').waitFor();
          assert.equal(new URL(page.url()).searchParams.get('step'),'alpha');
          assert.equal(new URL(page.url()).searchParams.get('case'),'two');
          await page.goto(server.url + '?mode=essay&case=two&step=appendix');
          await page.locator('article details[open] section[data-step=appendix]').waitFor();
          await page.locator('.essay-settings').getByText('One',{exact:true}).click();
          await page.getByText('alpha in one',{exact:true}).waitFor();
          assert.equal(await page.locator('article [data-step=appendix]').count(),0);
          await page.locator('.essay-settings').getByText('All notes',{exact:true}).click();
          await page.getByText('alpha in all',{exact:true}).waitFor();
          assert.deepEqual(await page.locator('article>section h2').allTextContents(), ['alpha','note','omega','source']);
          assert.equal(await page.locator('article>details').count(), 0);
          // A fresh URL supplies its events before the player's live machine exists.
          await page.goto(server.url + '/door.html?step=locked&sent=unlock,open');
          await page.locator('#content[data-ready=true] .essay-link').click();
          const back = page.locator('section[data-step=locked] figcaption>a');
          assert.equal(new URL((await back.getAttribute('href'))!).searchParams.get('sent'), 'unlock,open');
          const next = page.locator('section[data-step=rule] figcaption>a');
          assert.equal(new URL((await next.getAttribute('href'))!).searchParams.has('sent'), false);
          await back.click();
          await page.locator('#content[data-ready=true]').waitFor();
          assert.equal(new URL(page.url()).searchParams.get('sent'), 'unlock,open');
          await page.goto(server.url + '?case=two&mode=essay&step=appendix');
          const absent = page.locator('section[data-step=appendix] .comparison');
          await absent.locator('summary').click();
          await absent.getByText('This moment does not occur in that version.').waitFor();
          assert.equal(await absent.locator('svg').count(), 0);

          // The original, the local experiment and a second comparison stay independent.
          await page.goto(server.url + '/tower.html?disks=3&mode=essay&step=clear');
          const clear = page.locator('section[data-step=clear]');
          const local = clear.locator('.comparison');
          const original = await clear.locator('figure svg').innerHTML();
          await local.locator('summary').click();
          await local.locator('[data-event="B→C"]').press('Enter');
          await local.locator('svg').waitFor();
          const link = new URL((await local.locator('a').getAttribute('href'))!);
          assert.equal(link.searchParams.get('sent'),'B→C');
          assert.equal(link.searchParams.get('step'),'clear');
          await local.locator('[data-event="A→C"]').press('Enter');
          await local.getByText(/disk 3 cannot sit on the smaller disk 1/).waitFor();
          assert.equal(await clear.locator('figure svg').innerHTML(),original);
          const first = page.locator('section[data-step=start] .comparison');
          await first.locator('summary').click();
          const choices = first.locator('select');
          const more = await choices.locator('option').filter({hasText:'3 → 4'}).getAttribute('value');
          await choices.selectOption(more!);
          await first.locator('a[href*="disks=4"]:visible').waitFor();
          assert.equal(await local.locator('a').getAttribute('href'),link.href);
          assert.equal(new URL(page.url()).searchParams.get('disks'),'3');
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          await local.getByRole('button',{name:'Undo'}).click();
          assert.equal(await local.locator('svg').count(),0);
          await local.locator('select').selectOption({label:'Between stops'});
          await local.locator('a[href*="rayner.move=2"]:visible').waitFor();
          await local.locator('input').press('Home');
          await local.locator('a[href*="rayner.move=1"]:visible').waitFor();
          assert.equal(await clear.locator('figure svg').innerHTML(),original);
          await page.goto(link.href);
          await page.locator('.live[data-drawn="B%E2%86%92C"]').waitFor();
          await page.close();
        }
      } finally { await browser.close(); }
    } finally { await server.close(); }
  } finally { await rm(folder,{recursive:true,force:true}); }
});
