// Exact served paint gates for the source labels whose captured borders need a genuine paper gap.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {collectProject} from '../../tools/lib/explain-project.ts';
import type {Project} from '../../tools/lib/explain-project.ts';
import type {StoryFrame} from '../../tools/lib/explain-story-review.ts';
import {buildExplainer, buildLoader} from '../../tools/lib/explain-build.ts';
import {reviewSubjects} from '../../tools/lib/explain-review-scene.ts';
import {storyFrames, inspectStoryFrame, verifyStoryTargets} from '../../tools/lib/explain-story-review.ts';
import {openReviewReader} from '../../tools/lib/review-reader.ts';
import {serve} from '../../tools/lib/explain-serve.ts';
import {launch} from '../../tools/lib/browser.ts';
import {REVIEW_VIEWPORTS, PHONE_VIEWPORT} from '../../tools/lib/review-sizes.ts';

const options = {skip: process.env.EXPLAIN_BROWSER ? false : 'set EXPLAIN_BROWSER=1 for captured label paper reader gates'};
test('PKCE secret in both scenarios and closing close() retain every required subject at390,1180 and framed390', options, async () => {
  const folder = await mkdtemp(join(tmpdir(), 'rayner-label-paper-'));
  const browser = await launch();
  let server: Awaited<ReturnType<typeof serve>> | undefined;
  let standalone = 0, framed = 0;
  try {
    const cases: {id: string; scenario: Project['scenarios'][number]; step: string; frame: StoryFrame}[] = [];
    for (const id of ['oauth-pkce', 'state-machine']) {
      const project = await collectProject(`scenes/explainers/${id}`, {write: false});
      await buildExplainer(project, join(folder, `${id}.html`));
      const subjects = await reviewSubjects(project);
      for (const scenario of project.scenarios) {
        if (id === 'state-machine' && scenario.values.when !== 'closing') continue;
        const applicable = subjects.filter(subject => Object.entries(subject.settings ?? {}).every(([key, value]) => scenario.values[key] === value));
        const step = id === 'oauth-pkce' ? 'secret' : 'answer';
        const frame = (await storyFrames(scenario.Scene, applicable)).get(step)!;
        const routes = id === 'oauth-pkce' ? ['edge:V->H#0', 'edge:H->C#0'] : ['edge:OPEN->CLOSING#0'];
        for (const route of routes) assert.ok(frame.targets.some(target => target.name === `emphasis: ${route}`), `${route} remains required`);
        cases.push({id, scenario, step, frame});
      }
    }
    assert.deepEqual(cases.map(c => [c.id, c.scenario.values]), [['oauth-pkce', {attacker: 'yes'}], ['oauth-pkce', {attacker: 'no'}], ['state-machine', {when: 'closing'}]]);
    await buildLoader(join(folder, 'loader.js'));
    server = await serve(folder, 0, 'oauth-pkce.html');
    const context = await browser.newContext({hasTouch: true, isMobile: true, reducedMotion: 'reduce'});
    const page = await context.newPage(), errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => document.addEventListener('rayner:step', event => {
      (window as unknown as {paperStep: string}).paperStep = (event as CustomEvent).detail.step;
    }));
    const settle = async (reader: import('playwright-core').Frame) => reader.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    try {
      for (const inFrame of [false, true]) for (const viewport of inFrame ? [PHONE_VIEWPORT] : REVIEW_VIEWPORTS) {
        await page.setViewportSize(viewport);
        for (const item of cases) {
          const {frame, step} = item, query = new URLSearchParams({...item.scenario.values, step});
          const reader = await openReviewReader(page, `${server.url}/${item.id}.html?${query}`, inFrame);
          await reader.waitForFunction(name => (window as unknown as {paperStep?: string}).paperStep === name &&
            document.querySelector('[aria-current=step]')?.getAttribute('data-step') === name && !document.querySelector('#content.loading, svg.leaving'), step);
          await settle(reader);
          assert.equal(await reader.evaluate(() => innerWidth), viewport.width);
          assert.equal(await reader.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
          assert.equal((await reader.locator('.notice').textContent())?.trim(), '');
          const measured = {...frame, measure: [...(frame.measure ?? []), ...frame.labels.flatMap(label => label.indices)]};
          const views = [await inspectStoryFrame(reader, measured)], seen = new Set([views[0]!.viewBox]);
          const next = reader.locator('.view-controls > button').first();
          if (await next.isVisible() && await next.isEnabled()) for (let index = 0; index <= frame.records.length; index++) {
            await next.click(); await settle(reader);
            const view = await inspectStoryFrame(reader, measured);
            if (seen.has(view.viewBox)) break;
            seen.add(view.viewBox); views.push(view);
            assert.ok(index < frame.records.length, 'the complete real reader tour terminates');
          }
          const verified = verifyStoryTargets(frame, views, step, viewport.width);
          assert.deepEqual([...verified], [...new Set(frame.targets.map(target => target.name))], 'every inferred and declared source subject remains credited');
          if (inFrame) framed++; else standalone++;
        }
      }
      assert.deepEqual(errors, []);
    } finally {await context.close();}
  } finally {await browser.close(); server?.close(); await rm(folder, {recursive: true, force: true});}
  assert.equal(standalone, 6);
  assert.equal(framed, 3);
});
