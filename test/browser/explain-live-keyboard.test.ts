import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page } from 'playwright-core';
import { collectProject } from '../../tools/lib/explain-project.ts';
import { buildExplainer } from '../../tools/lib/explain-build.ts';
import { serve } from '../../tools/lib/explain-serve.ts';
import { launch } from '../../tools/lib/browser.ts';

async function at(page: Page,step:string){
  await page.waitForFunction(step=>document.querySelector('.steps [aria-current=step]')?.getAttribute('data-step')===step &&
    !document.querySelector('.stage[aria-busy], svg.leaving, #content.loading'),step);
  assert.equal(await page.locator('[data-event], .predict, .live').count(),0);
  assert.equal(new URL(page.url()).searchParams.has('sent'),false);
  return page.locator('#picture-summary').innerText();
}

test('Space and Enter follow the same authored path even when a link includes events',{
  skip:!process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for keyboard checks',
},async()=>{
  const dir=await mkdtemp(join(tmpdir(),'rayner-keyboard-'));
  const browser=await launch();
  let server: Awaited<ReturnType<typeof serve>>|undefined;
  try{
    await buildExplainer(await collectProject('scenes/tutorial/door',{write:false}),join(dir,'door.html'));
    server=await serve(dir,0,'door.html');
    for(const width of [390,1280]) for(const reducedMotion of ['reduce','no-preference'] as const){
      const page=await browser.newPage({viewport:{width,height:844},reducedMotion});
      try{
        await page.goto(server.url+'/door.html?step=locked&sent=unlock,open');
        const locked=await at(page,'locked');
        await page.locator('.stepper .button.primary').press('Space');
        assert.notEqual(await at(page,'rule'),locked);
        await page.locator('.stepper .button[aria-keyshortcuts=ArrowLeft]').press('Enter');
        assert.equal(await at(page,'locked'),locked);
      }finally{await page.close()}
    }
  }finally{await server?.close();await browser.close();await rm(dir,{recursive:true,force:true})}
});
