import { measureEmbed, embedSizeProblems } from './explain-embed-size.ts';
import assert from 'node:assert/strict';
import { readFile, writeFile, readdir, mkdir, mkdtemp, rm, copyFile, rename } from 'node:fs/promises';
import { join, resolve, dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { reviewCodeHash } from './explain-review-plan.ts';
import { buildExplainer, buildLoader } from './explain-build.ts';
import { checkProject } from './explain-check.ts';
import { buildInputs } from './build-inputs.ts';
import { ROOT, hash, loadScene } from './explain-project.ts';
import type { Project } from './explain-project.ts';
import { serve } from './explain-serve.ts';
import { launch, chromiumUsed, describeChromium } from './browser.ts';
import { reviewStoryScenario } from './explain-story-review.ts';
import type { StorySubject } from './explain-story-review.ts';
import { liveSubjects, reviewLiveStates } from './explain-live-review.ts';

async function atomicWrite(file: string, text: string): Promise<void> {
  const temporary = `${file}.${process.pid}.${randomUUID()}.tmp`;
  try { await writeFile(temporary, text); await rename(temporary, file); }
  finally { await rm(temporary, { force: true }); }
}

/** Independent caption expectations belong beside the author's scene, outside its runtime. */
export async function reviewSubjects(project: Project, file?: string): Promise<StorySubject[]> {
  const path = file ? resolve(file) : project.file.replace(/\.[^.]+$/, '.review.json');
  const raw = await readFile(path, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (!file && error.code === 'ENOENT') return undefined;
    throw error;
  });
  if (raw === undefined) return [];
  const value = JSON.parse(raw);
  const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  assert.ok(object(value) && value.version === 2 && Array.isArray(value.subjects), `${path}: expected { version: 2, subjects: [...] }`);
  assert.ok(Object.keys(value).every(key => ['version', 'subjects'].includes(key)), `${path}: unknown review field`);
  for (const subject of value.subjects) {
    assert.ok(object(subject) && typeof subject.step === 'string' && subject.step.trim(), `${path}: a subject needs a step`);
    assert.ok(Object.keys(subject).every(key => ['step', 'settings', 'opening', 'targets'].includes(key)), `${path}: unknown subject field`);
    assert.ok(subject.opening === undefined || typeof subject.opening === 'boolean', `${path}: opening must be boolean`);
    assert.ok(subject.settings === undefined || (object(subject.settings) && Object.values(subject.settings).every(v => typeof v === 'string')), `${path}: settings must map names to values`);
    assert.ok(Array.isArray(subject.targets) && subject.targets.length, `${path}: a subject needs targets`);
    for (const target of subject.targets)
      assert.ok(object(target) && ((typeof target.key === 'string' && !!target.key.trim() && target.text === undefined) ||
        (typeof target.text === 'string' && !!target.text.trim() && target.key === undefined)) &&
        (target.paint === undefined || target.paint === 'stroke') && Object.keys(target).every(key => ['key', 'text', 'paint'].includes(key)), `${path}: targets need a key or text, with optional paint: "stroke"`);
    const applicable = project.scenarios.filter(v => Object.entries(subject.settings ?? {}).every(([key, value]) => v.values[key] === value));
    assert.ok(applicable.length, `${path}: subject settings select no scenario`);
    for (const scenario of applicable)
      assert.ok(scenario.trace.steps.some(s => s.step === subject.step), `${path}: ${subject.step} is missing from a selected scenario`);
  }
  return value.subjects as StorySubject[];
}

/**
 * The same served-paint reviewer used by the catalog, for any installed author's scene. `log` receives
 * one line naming the Chromium the review runs in; the receipt records its path and version.
 */
export async function reviewScene(project: Project, directory: string, subjectsFile?: string, artifact?: string,
  log: (line: string) => void = () => {}) {
  const markers = [resolve(directory, 'review.json'), ...(artifact ? [resolve(artifact) + '.review.json'] : [])];
  await Promise.all(markers.map(file => rm(file, { force: true })));
  try { return await performReview(project, directory, subjectsFile, artifact, log); }
  catch (error) {
    // Publication writes two individually atomic markers, not a filesystem transaction.
    await Promise.all(markers.map(file => rm(file, { force: true })));
    throw error;
  }
}

async function performReview(project: Project, directory: string, subjectsFile: string | undefined, artifact: string | undefined,
  log: (line: string) => void) {
  directory = resolve(directory);
  await mkdir(directory, { recursive: true });
  const receiptFile = join(directory, 'review.json');
  await rm(receiptFile, { force: true });
  const subjects = await reviewSubjects(project, subjectsFile);
  const inputs = await buildInputs(ROOT);
  const reviewer = await reviewCodeHash(ROOT, inputs.hash);
  await checkProject(project, join(directory, 'checks'));
  const temporary = await mkdtemp(join(tmpdir(), 'rayner-review-'));
  let server: Awaited<ReturnType<typeof serve>> | undefined;
  let browser: Awaited<ReturnType<typeof launch>> | undefined;
  try {
    const { receipt } = await buildExplainer(project, join(temporary, 'scene.html'));
    await buildLoader(join(temporary, 'loader.js'));
    server = await serve(temporary, 0, 'scene.html');
    browser = await launch('rayner review');
    const used = chromiumUsed(browser)!;
    log(describeChromium(used));
    const page = await browser.newPage();
    const errors: string[] = [], connections: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await page.route('**/*', route => {
      if (new URL(route.request().url()).origin === server!.url) return route.continue();
      connections.push(route.request().url());
      return route.abort();
    });
    const results = [];
    try {
      for (const [index, scenario] of project.scenarios.entries()) {
        const output = join(directory, String(index));
        const framedOutput = join(output, 'framed');
        // Remove stale view captures from a previous run.
        for (const folder of [output, framedOutput]) {
          await mkdir(folder, { recursive: true });
          const entries = await readdir(folder, { withFileTypes: true });
          await Promise.all(entries.filter(entry => entry.isFile() && /\.(?:320|390|1180)(?:\.view\d+|\.whole)?\.png$/.test(entry.name))
            .map(entry => rm(join(folder, entry.name))));
        }
        const steps = await reviewStoryScenario(page, server.url + '/scene.html', scenario, subjects, output);
        // The pictures a reader reaches by pressing a live step's events (docs/MACHINES.md, "The player").
        const live = await reviewLiveStates(page, server.url + '/scene.html', scenario, await liveSubjects(scenario, project.Scene.meta?.lang), output);
        const framedSteps = await reviewStoryScenario(page, server.url + '/scene.html', scenario, subjects, framedOutput, undefined, true);
        const framedLive = await reviewLiveStates(page, server.url + '/scene.html', scenario, await liveSubjects(scenario, project.Scene.meta?.lang), framedOutput, true);
        results.push({ settings: scenario.values, steps, ...(live.length ? { live } : {}), framedSteps, framedLive });
      }
      assert.deepEqual(errors, [], 'reader console errors');
      assert.deepEqual(connections, [], 'reader external connections');
    } catch (error) {
      await page.screenshot({ path: join(directory, 'failure.png'), fullPage: true }).catch(() => {});
      await writeFile(join(directory, 'failure.json'), JSON.stringify({ error: String(error), errors, connections }, null, 2));
      throw error;
    }
    const embedSize = await measureEmbed(browser, server.url, 'scene.html');
    assert.deepEqual(embedSizeProblems(embedSize), [], 'measured embed sizes');
    const after = await buildInputs(ROOT);
    assert.equal(after.hash, inputs.hash, 'build inputs changed during review');
    assert.equal(await reviewCodeHash(ROOT, after.hash), reviewer, 'review inputs changed during review');
    assert.equal((await loadScene(project.file)).sourceHash, project.sourceHash, 'scene changed during review');
    assert.deepEqual(await reviewSubjects(project, subjectsFile), subjects, 'caption subjects changed during review');
    const retained = resolve(artifact ?? join(directory, 'scene.html'));
    await mkdir(dirname(retained), { recursive: true });
    for (const suffix of ['', '.headers.json', '.receipt.json'])
      await copyFile(join(temporary, 'scene.html' + suffix), retained + suffix);
    assert.equal(hash(await readFile(retained)), receipt.artifactHash, 'retain the exact reviewed page');
    await buildLoader(join(dirname(retained), 'loader.js'));
    const embedFile = retained.replace(/\.html$/, '') + '.embed.json';
    await writeFile(embedFile, JSON.stringify(embedSize, null, 2) + '\n');
    const report = {
      reportFile: receiptFile, embedFile, embedSize,
      version: 1, scene: project.Scene.meta?.id ?? 'scene', sourceHash: project.sourceHash,
      buildHash: inputs.hash, reviewCodeHash: reviewer, artifact: retained, artifactHash: receipt.artifactHash, subjectsHash: hash(JSON.stringify(subjects)),
      scenarios: results.length, stepWidths: results.reduce((n, c) => n + c.steps.length, 0),
      framedStepWidths: results.reduce((n, c) => n + c.framedSteps.length, 0),
      framedLiveStateWidths: results.reduce((n, c) => n + c.framedLive.length, 0),
      liveStateWidths: results.reduce((n, c) => n + (c.live?.length ?? 0), 0), results,
      consoleErrors: errors, runtimeConnections: connections,
      browser: { name: 'chromium', path: used.path, version: used.version, source: used.source },
    };
    await rm(join(directory, 'failure.json'), { force: true });
    await rm(join(directory, 'failure.png'), { force: true });
    const json = JSON.stringify(report, null, 2) + '\n';
    await atomicWrite(receiptFile, json);
    if (artifact) await atomicWrite(resolve(artifact) + '.review.json', json);
    return report;
  } finally {
    await browser?.close();
    server?.close();
    await rm(temporary, { recursive: true, force: true });
  }
}
