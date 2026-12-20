import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page } from 'playwright-core';
import { collectProject } from '../../tools/lib/explain-project.ts';
import { buildExplainer } from '../../tools/lib/explain-build.ts';
import { serve } from '../../tools/lib/explain-serve.ts';
import { launch } from '../../tools/lib/browser.ts';

const options = { skip: process.env.EXPLAIN_BROWSER ? false : 'set EXPLAIN_BROWSER=1 for Poppy reader history checks' };
const landed = (page: Page) => page.waitForFunction(() => document.querySelector('[data-ready=true]') &&
  !document.querySelector('.stage[aria-busy], svg.leaving, #content.loading'));
const picture = (page: Page) => page.locator('.stage svg:not(.leaving)').evaluate(svg => svg.outerHTML);
const words = (page: Page) => page.locator('.described').textContent();

test('Poppy sign-out stays on the authored path across stale links in both scenarios', options, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'rayner-poppy-live-'));
  const browser = await launch();
  let server: Awaited<ReturnType<typeof serve>> | undefined;
  try {
    const project = await collectProject('scenes/explainers/poppy', { write: false });
    await buildExplainer(project, join(directory, 'poppy.html'));
    server = await serve(directory, 0, 'poppy.html');
    assert.deepEqual(project.scenarios.map(s => s.values.approve).sort(), ['read-only', 'read-write']);
    const history = ['discover', 'cart', 'browse', 'chat', 'exchange', 'sign-in', 'exchange', 'thief', 'sign-out'];
    for (const approve of ['read-write', 'read-only']) {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
      try {
        await page.goto(`${server.url}/poppy.html?approve=${approve}&step=sign-out`);
        await landed(page);
        const authored = await picture(page), authoredWords = await words(page);
        assert.match(authoredWords ?? '', /revoked its refresh token/);
        assert.match(authoredWords ?? '', /cart holds the medium/);
        await page.goto(page.url()+'&sent='+history.join(','));
        await landed(page);
        assert.equal(await picture(page),authored);
        assert.equal(await words(page),authoredWords);
        assert.equal(await page.locator('[data-event]').count(),0);
        assert.equal(new URL(page.url()).searchParams.has('sent'),false);
      } finally { await page.close(); }
    }
  } finally {
    await browser.close(); server?.close(); await rm(directory, { recursive: true, force: true });
  }
});
