import { readerChrome } from '../lib/explain-reader-shell.ts';
// Review the built collection as served, not just its source. Run demos:build (or demos:check) first;
// Checks every resting step in every served scenario on desktop and phone.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { buildInputs } from '../lib/build-inputs.ts';
import { spawnSync, execFileSync } from 'node:child_process';
import type { Browser, Page } from 'playwright-core';
import { launch, chromiumUsed, describeChromium } from '../lib/browser.ts';
import { collectProject, sceneInputs, ROOT } from '../lib/explain-project.ts';
import { serve } from '../lib/explain-serve.ts';
import { chromeFor } from '../../app/embed-strings.ts';
import { teaching as teachingSteps } from '../../explain/script.ts';
import { EXPLAINERS, PRODUCT } from '../../scenes/explainers/catalog.ts';
import {
  reviewScope,
  reviewScenarios,
  reviewScenarioKey,
  readStoryPlan,
  reviewCodeHash,
  validateReviewedScenarios,
} from '../lib/explain-review-plan.ts';
import { reviewStoryScenario} from '../lib/explain-story-review.ts';
import { checkBuilt } from './lib/explain-site-describe.ts';
import { reviewSubjects } from '../lib/explain-review-scene.ts';
import { liveSubjects, reviewLiveStates } from '../lib/explain-live-review.ts';
import { DESKTOP_VIEWPORT } from '../lib/review-sizes.ts';

let server: Awaited<ReturnType<typeof serve>> | undefined;
let browser: Browser | undefined, page: Page | undefined;
let codeHash: string | undefined;
const { values } = parseArgs({ options: { shard: { type: 'string' }, from: { type: 'string' } } });
const scope = reviewScope(values.shard ? ['--shard', values.shard] : []);
const built = resolve(values.from ?? join(ROOT, 'out/explainers'));
const inputs = await buildInputs(ROOT);
const suffix = scope.total === 1 ? '' : `shard-${scope.part}-of-${scope.total}`;
const receipt = join(ROOT, 'out/validation', `browser-review${suffix ? '-' + suffix : ''}.json`);
const review = join(ROOT, 'out/review', suffix);
try {
  await rm(receipt, { force: true });
  await rm(review, { recursive: true, force: true });
  codeHash = await reviewCodeHash(ROOT, inputs.hash);
  server = await serve(built, 0, 'index.html');
  const base = server.url;
  browser = await launch();
  const used = chromiumUsed(browser)!;
  console.log(describeChromium(used));
  const errors: string[] = [],
    connections: string[] = [];
  const openPage = async () => {
    assert.equal(page, undefined, 'close the previous review context before opening another');
    // Browser.newPage owns a context: closing its page releases that mode's
    // document/image lifetime, while story and live navigation remain together.
    page = await browser!.newPage({ viewport: DESKTOP_VIEWPORT });
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('crash', () => errors.push('review page crashed'));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (new URL(url).origin === base) return route.continue();
      connections.push(url);
      return route.abort();
    });
    return page;
  };
  const closePage = async () => {
    // Report accumulated failures while this mode's URL and screenshot are still available.
    assert.deepEqual(errors, []);
    assert.deepEqual(connections, []);
    await page!.close();
    page = undefined;
  };
  await mkdir(review, { recursive: true });
  if (scope.part === 1) {
    const gallery = await openPage();
    await gallery.goto(base + '/');
    await gallery.evaluate(async () => {
      for (const image of document.images) image.loading = 'eager';
      await Promise.all([...document.images].map(image => image.decode()));
    });
    await gallery.screenshot({ path: join(review, 'gallery.png'), fullPage: true, animations: 'disabled' });
    await closePage();
  }
  const plan = await readStoryPlan(built, values.from ? undefined : EXPLAINERS.map(entry => entry.id));
  assert.deepEqual(plan.scenes, EXPLAINERS.filter(entry => plan.scenes.includes(entry.id)).map(entry => entry.id), 'built scenes must match the source inventory order');
  const planned = reviewScenarios(plan.scenarios, scope);
  assert.ok(planned.length, 'story shard selects no scenarios');
  const selectedScenes = new Set(planned.map(c => c.scene));
  const selectedCases = new Set(planned.map(reviewScenarioKey));
  const scenarios = [];
  let liveSeconds = 0;
  for (const entry of EXPLAINERS.filter(entry => selectedScenes.has(entry.id))) {
    const project = await collectProject(join(ROOT, 'scenes/explainers', entry.id), { write: false });
    const subjects = await reviewSubjects(project);
    assert.deepEqual(
      JSON.parse(await readFile(join(built, entry.id, 'inputs.json'), 'utf8')),
      await sceneInputs(project, inputs.hash),
      `${entry.id}: rebuild stale collection output before reviewing`,
    );
    let selected = 0;
    for (const [index, scenario] of project.scenarios.entries()) {
      if (!selectedCases.has(reviewScenarioKey({scene: entry.id, settings: scenario.values}))) continue;
      selected++;
      const directory = join(review, 'story', entry.id, String(index));
      await mkdir(directory, { recursive: true });
      const t = chromeFor(project.Scene.meta?.lang);
      const teaching = teachingSteps(scenario.trace.steps);
      const timed = teaching.some(step => step.meta.timed === true || !!step.meta.raynerMoveCount);
      const standalone = await openPage();
      const steps = await reviewStoryScenario(
        standalone,
        `${base}/${entry.id}.html`,
        scenario,
        subjects,
        directory,
        { timed, chrome: readerChrome(t), home: PRODUCT.home, scenarios: project.Scene.settings?.length ?? 0, steps: teaching.map(s => s.step),
          crop: { timed, player: t.player, next: t.nextLabel, title: project.Scene.meta?.title ?? entry.id,
            kicker: t.stepOf(1, teaching.length), segments: teaching.length, scenarios: project.Scene.settings?.length ?? 0,
            madeWith: t.madeWith, home: PRODUCT.home, open: null } },
      );
      // The pictures a reader reaches by pressing a live step's events (docs/MACHINES.md, "The player").
      const liveStarted = performance.now();
      const live = await reviewLiveStates(standalone, `${base}/${entry.id}.html`, scenario, await liveSubjects(scenario, project.Scene.meta?.lang), directory);
      liveSeconds += (performance.now() - liveStarted) / 1000;
      await closePage();
      const framedDirectory = join(directory, 'framed');
      await mkdir(framedDirectory, { recursive: true });
      const framed = await openPage();
      const framedSteps = await reviewStoryScenario(framed, `${base}/${entry.id}.html`, scenario, subjects, framedDirectory, undefined, true);
      const framedLive = await reviewLiveStates(framed, `${base}/${entry.id}.html`, scenario, await liveSubjects(scenario, project.Scene.meta?.lang), framedDirectory, true);
      await closePage();
      scenarios.push({ scene: entry.id, settings: scenario.values, steps, ...(live.length ? { live } : {}), framedSteps, framedLive });
    }
    if (selected) console.log(`${entry.id}: ${selected} selected scenarios, every resting step and visited live state passed both widths`);
  }

  validateReviewedScenarios(scenarios, planned);
  // One shard owns the shared gallery, headers, host and publication boundary.
  if (scope.part === 1) {
    const headers = await fetch(base + '/' + planned[0]!.scene + '.html', { method: 'HEAD' });
    assert.match(headers.headers.get('content-security-policy') ?? '', /connect-src 'none'/);
    assert.equal(headers.headers.get('x-frame-options'), null);

    if (plan.scenes.length === EXPLAINERS.length) {
      const host = await openPage();
      await host.goto(base + '/embed-lab.html');
      await host.waitForFunction(() => document.querySelectorAll('iframe').length === 2);
      const mainFrame = host.mainFrame();
      for (const frame of host.frames().filter((frame) => frame !== mainFrame))
        await frame.waitForSelector('[data-ready=true]');
      await host.waitForFunction(() =>
        [...document.querySelectorAll('iframe')].every((frame) => {
          const root = frame.contentDocument?.querySelector('#content');
          return root && Math.abs(frame.clientHeight - Math.ceil(root.getBoundingClientRect().height)) <= 1;
        }),
      );
      await host.screenshot({ path: join(review, 'embed-lab.png'), fullPage: true, animations: 'disabled' });
      await closePage();
    }
    // Link previews: site:export --origin checks every explainer page and share page for its Open
    // Graph and Twitter card tags, with absolute https URLs and pictures at the declared size.
    const site = await mkdtemp(join(tmpdir(), 'rayner-site-'));
    try {
      const exported = spawnSync(
        process.execPath,
        [join(ROOT, 'tools/repo/explain-site.ts'), site, '--origin', 'https://example.org', '--from', built],
        { encoding: 'utf8' },
      );
      assert.equal(exported.status, 0, `site:export --origin failed:\n${exported.stderr.slice(-4000)}`);
      console.log(exported.stdout.split('\n').find((line) => line.includes('Twitter card')));
    } finally {
      await rm(site, { recursive: true, force: true });
    }
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(connections, []);
  const after = await buildInputs(ROOT);
  assert.equal(after.hash, inputs.hash, 'build inputs changed during review');
  assert.equal(await reviewCodeHash(ROOT, after.hash), codeHash, 'review implementation or caption subjects changed during review');
  for (const id of selectedScenes) await checkBuilt(join(built, id), join(ROOT, 'scenes/explainers', id), after.hash);
  await mkdir(join(ROOT, 'out/validation'), { recursive: true });
  await writeFile(
    receipt,
    JSON.stringify(
      {
        sourceCommit: execFileSync('git', ['rev-parse', 'HEAD'], {cwd: ROOT, encoding: 'utf8'}).trim(),
        scope,
        collectionChecks: scope.part === 1,
        catalogHash: plan.catalogHash,
        reviewCodeHash: codeHash,
        scenarios: scenarios.length,
        stepWidths: scenarios.reduce((n, c) => n + c.steps.length, 0),
        framedStepWidths: scenarios.reduce((n, c) => n + c.framedSteps.length, 0),
        framedLiveStateWidths: scenarios.reduce((n, c) => n + c.framedLive.length, 0),
        liveStateWidths: scenarios.reduce((n, c) => n + (c.live?.length ?? 0), 0),
        results: scenarios,
        consoleErrors: errors,
        runtimeConnections: connections,
        browser: { name: 'chromium', path: used.path, version: used.version, source: used.source },
      },
      null,
      2,
    ) + '\n',
  );
  console.log(
    `${scenarios.length} served scenarios, every resting step and ${scenarios.reduce((n, c) => n + (c.live?.length ?? 0), 0) / 2} live states at both widths (live states ${Math.round(liveSeconds)} s), passed caption, actual paint, story-target, no-error and no-external-connection checks. Shared collection checks run once in shard 1. Screenshots: ${review}`,
  );
} catch (error) {
  await mkdir(review, { recursive: true });
  let screenshotError: string | undefined;
  try {
    await page?.screenshot({ path: join(review, 'failure.png'), fullPage: true });
  } catch (e) {
    screenshotError = String(e);
  }
  await writeFile(
    join(review, 'failure.json'),
    JSON.stringify(
      { scope, reviewCodeHash: codeHash, url: page?.url(), error: String(error), screenshotError },
      null,
      2,
    ) + '\n',
  );
  throw error;
} finally {
  try {
    // Failures keep the active page alive through the outer screenshot/URL catch.
    await page?.close();
  } finally {
    try { await browser?.close(); }
    finally { server?.close(); }
  }
}
