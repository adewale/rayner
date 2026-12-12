import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser } from 'playwright-core';
import { Text } from '../../src/index.ts';
import { isHeading } from '../../explain/stage.ts';
import { collectProject } from '../../tools/lib/explain-project.ts';
import type { Project } from '../../tools/lib/explain-project.ts';
import { buildExplainer, buildLoader } from '../../tools/lib/explain-build.ts';
import { serve } from '../../tools/lib/explain-serve.ts';
import { launch } from '../../tools/lib/browser.ts';
import { storyFrames, inspectStoryFrame, covered } from '../../tools/lib/explain-story-review.ts';
import type { StorySubject } from '../../tools/lib/explain-story-review.ts';
import { liveSubjects, reviewLiveStates } from '../../tools/lib/explain-live-review.ts';

const enabled = !!process.env.EXPLAIN_BROWSER;
const options = { skip: enabled ? false : 'set EXPLAIN_BROWSER=1 for served ring-buffer reader checks' };
let project: Project, folder: string, browser: Browser, server: Awaited<ReturnType<typeof serve>>;
const steps = ['shift'];
// The shift claim needs both whole rows, before and after the pop, with every slot named
// and the pop's result: the fifth slot is the one the last value leaves.
const row: StorySubject['targets'] = [
  ...Array.from({ length: 5 }, (_, i) => ({ key: `array:${i}` })),
  ...Array.from({ length: 5 }, (_, i) => ({ text: `slot ${i}` })),
  ...Array.from({ length: 5 }, (_, i) => ({ key: `array-after:${i}` })),
  { key: 'shift-result' },
];

before(async () => {
  if (!enabled) return;
  project = await collectProject('scenes/explainers/ring-buffer', { write: false });
  assert.equal(project.scenarios.length, 2);
  folder = await mkdtemp(join(tmpdir(), 'rayner-ring-reader-'));
  await buildExplainer(project, join(folder, 'ring.html'));
  await buildLoader(join(folder, 'loader.js'));
  server = await serve(folder, 0, 'ring.html');
  browser = await launch();
});
after(async () => {
  if (!enabled) return;
  await browser?.close();
  server?.close();
  if (folder) await rm(folder, { recursive: true, force: true });
});

test('both operation scenarios open with the whole array queue: both rows, every slot and the pop’s result', options, async () => {
  let openings = 0, checkedTargets = 0;
  for (const scenario of project.scenarios) {
    const claims = steps.map((step) => ({
      step, opening: true,
      targets: row,
    }));
    const frames = await storyFrames(scenario.Scene, claims);
    const minimum = new Map<string, number>();
    await new scenario.Scene({
      skipUntil: Infinity,
      async frame() {},
      async stepEnd(scene, step) {
        if (!steps.includes(step.name)) return;
        const labels = scene.familyMembers().filter((m): m is Text => m instanceof Text && !!m.text.trim() && !isHeading(m));
        assert.ok(labels.length > 0);
        minimum.set(step.name, Math.min(...labels.map((m) => m.textSize())));
      },
    }).run();
    for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
      const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
      await page.addInitScript(() => document.addEventListener('rayner:step', (event) => {
        (window as unknown as { ringStep: string }).ringStep = (event as CustomEvent).detail.step;
      }));
      try {
        for (const step of steps) {
          const scenarioName = `${scenario.values.operations}/${step}/${viewport.width}`;
          await page.goto(`${server.url}/ring.html?${new URLSearchParams({ ...scenario.values, step })}`);
          await page.waitForSelector('[data-ready=true]');
          await page.waitForFunction((name) => (window as unknown as { ringStep: string }).ringStep === name &&
            !document.querySelector('#content.loading') && !document.querySelector('svg.leaving'), step);
          const frame = frames.get(step)!;
          const seen = await inspectStoryFrame(page, frame);
          const claimed = frame.targets.filter((target) => target.opening);
          assert.equal(claimed.length, 16);
          for (const target of claimed) for (const index of target.indices) {
            const ink = seen.ink.find((paint) => paint.index === index)!;
            assert.ok(ink.visible && ink.complete && covered(ink.box, [seen.viewport]),
              `${scenarioName}: ${target.name} must be completely painted in the opening`);
          }
          const scale = await page.locator('.stage svg:not(.leaving)').evaluate((node) => {
            const matrix = (node as SVGSVGElement).getScreenCTM()!;
            return Math.hypot(matrix.a, matrix.b) * 1000;
          });
          const pixels = minimum.get(step)! * scale;
          assert.ok(pixels >= 12 - 1e-6, `${scenarioName}: smallest body label is ${pixels}px`);
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, scenarioName);
          openings++;
          checkedTargets += claimed.length;
        }
      } finally {
        await page.close();
      }
    }
  }
  assert.equal(openings, 4);
  assert.equal(checkedTargets, 64);
});


test('refused push 8 and 9 keep their required numbered tray subjects readable in both scenarios, widths and frame', options, async () => {
  const page = await browser.newPage();
  let subjectsChecked = 0, standaloneRows = 0, framedRows = 0;
  try {
    for (const scenario of project.scenarios) {
      const subjects = (await liveSubjects(scenario)).filter(subject => subject.step === 'implementation-result' &&
        subject.sent.length && subject.sent.every(event => event === 'push'));
      assert.deepEqual(subjects.map(subject => subject.sent), [['push'], ['push', 'push']], scenario.values.operations);
      for (const [index, subject] of subjects.entries()) {
        const value = String(8 + index);
        const digit = subject.frame.labels.find(label => label.text === value && subject.frame.targets.some(target =>
          target.name.startsWith('emphasis: ring:tray:') && target.indices.some(i => label.indices.includes(i))));
        assert.ok(digit, `the latest refused value ${value} remains an independently required label`);
      }
      const ordinary = await reviewLiveStates(page, `${server.url}/ring.html`, scenario, subjects);
      assert.deepEqual(ordinary.map(row => [row.width, row.sent]), [[390, ['push']], [390, ['push', 'push']], [1180, ['push']], [1180, ['push', 'push']]]);
      const framed = await reviewLiveStates(page, `${server.url}/ring.html`, scenario, subjects, undefined, true);
      assert.deepEqual(framed.map(row => [row.width, row.sent]), [[390, ['push']], [390, ['push', 'push']]]);
      subjectsChecked += subjects.length; standaloneRows += ordinary.length; framedRows += framed.length;
    }
  } finally { await page.close(); }
  assert.equal(subjectsChecked, 4);
  assert.equal(standaloneRows, 8);
  assert.equal(framedRows, 4);
});
