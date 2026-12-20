// A lettered page in Chromium, served with its header recipe: the player puts the requested
// faces in place before it draws, so the live stage draws the same Greek outlines as the
// content of the poster the build drew in Node. Without them its Greek would be the faces' empty glyph.
// The outline-snapshot fixtures are held to the same rule: the page draws the stored runs,
// and never shapes them, so each step's resting picture is Node's, path for path.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { launch } from '../../tools/lib/browser.ts';
import { collectProject, defaultScenario, ROOT } from '../../tools/lib/explain-project.ts';
import type { Project } from '../../tools/lib/explain-project.ts';
import { renderFrame } from '../../src/timeline.ts';
import { renderElements } from '../../src/svg.ts';
import { SnapshotSink } from '../../src/svg.ts';
import { buildExplainer } from '../../tools/lib/explain-build.ts';
import { serve } from '../../tools/lib/explain-serve.ts';

const enabled = !!process.env.EXPLAIN_BROWSER,
  options = { skip: enabled ? false : 'set EXPLAIN_BROWSER=1 for the lettered page in Chromium' };
let browser: Browser, folder: string, server: { url: string; close(): void }, project: Project;
/** The outline-snapshot fixtures (test/lettering/): scripts, faces, cuts and maths drawn from stored runs. */
const OUTLINES = ['arabic', 'devanagari', 'hebrew', 'math', 'matching', 'style', 'styles'] as const;
const outlines: Partial<Record<(typeof OUTLINES)[number], Project>> = {};
before(async () => {
  if (!enabled) return;
  folder = await mkdtemp(join(tmpdir(), 'rayner-lettering-browser-'));
  for (const id of OUTLINES) {
    outlines[id] = await collectProject(join(ROOT, 'test/lettering', id), { write: false });
    await buildExplainer(outlines[id]!, join(folder, id + '.html'));
  }
  // Last, so its faces are the ones in place when the Greek test draws in Node
  project = await collectProject(join(ROOT, 'test/fixtures/lettering'), { write: false });
  await buildExplainer(project, join(folder, 'lettered.html'));
  server = await serve(folder, 0, 'lettered.html');
  browser = await launch();
});
after(async () => {
  if (!enabled) return;
  await browser?.close();
  server?.close();
  await rm(folder, { recursive: true, force: true });
});

// Keep the oracle independent of ReaderSink and withoutHeading. Only the stage's
// heading and its chrome move into HTML. Card titles, labels and repeated paths count.
function contentPaths(scene: Parameters<typeof renderElements>[0]): string[] {
  const mobjects = scene.mobjects.filter(m => m.role !== 'heading' && m.role !== 'chrome');
  return renderElements({ frame: scene.frame, mobjects }, { relative: false })
    .filter(r => r.tag === 'path').map(r => String(r.attrs.d)).sort();
}

async function checkPicture(page: Page, expected: string[], title: unknown, name: string) {
  await page.waitForSelector('[data-ready=true]');
  const heading = page.locator('.lede strong');
  assert.ok(await heading.isVisible(), name + ': the step title is visible outside the drawing');
  assert.equal(await heading.textContent(), title, name + ': the step title matches the authored words');
  const paths = await page.locator('.stage path').evaluateAll(nodes => nodes.map(p => p.getAttribute('d')).sort());
  assert.equal(paths.length, expected.length, name + ': every content path appears exactly once per occurrence');
  assert.deepEqual(paths, expected, name + ': the live stage draws what Node drew');
}

test('the live stage of a lettered page draws the Greek outlines the build draws in Node', options, async () => {
  for (const word of ['logos', 'phos']) {
    const v = defaultScenario(project, { word }), step = v.trace.steps[0]!;
    const scene = await renderFrame(v.Scene, step.frame1, new SnapshotSink());
    const expected = contentPaths(scene);
    const page = await browser.newPage();
    const errors: string[] = [];
    page.on('console', (m) => void (m.type() === 'error' && errors.push(m.text())));
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`${server.url}/lettered.html?word=${word}`);
    assert.ok(expected.length > 4, `${word}: the picture has the card and its words`);
    await checkPicture(page, expected, step.meta.title, word);
    assert.deepEqual(errors, []);
    await page.close();
  }
});

/** Every resting picture of `project`'s default scenario, as Node draws it: absolute path data, sorted. */
async function nodePaths(p: Project): Promise<string[][]> {
  const v = defaultScenario(p);
  const out: string[][] = [];
  for (const step of v.trace.steps) {
    const scene = await renderFrame(v.Scene, step.frame1, new SnapshotSink());
    out.push(contentPaths(scene));
  }
  return out;
}

test('each outline-snapshot page draws, at every step, the paths Node draws from the same runs', options, async () => {
  for (const id of OUTLINES) {
    const p = outlines[id]!, expected = await nodePaths(p), steps = defaultScenario(p).trace.steps;
    const page = await browser.newPage();
    const errors: string[] = [];
    page.on('console', (m) => void (m.type() === 'error' && errors.push(m.text())));
    page.on('pageerror', (e) => errors.push(String(e)));
    for (const [i, step] of steps.entries()) {
      await page.goto(`${server.url}/${id}.html?step=${encodeURIComponent(step.step)}`);
      const name = `${id} ${step.step}`;
      // The paper and at least one line of lettering (the player draws a line as one path)
      assert.ok(expected[i]!.length >= 2, name + ': the picture has its lettering');
      await checkPicture(page, expected[i]!, step.meta.title, name);
    }
    assert.deepEqual(errors, [], id);
    await page.close();
  }
});

test('a right-to-left caption reads and aligns right to left on the page; a left-to-right one stays left', options, async () => {
  const page = await browser.newPage({ viewport: { width: 1000, height: 900 } });
  /** The caption's text against its box: how far its ink sits from each side, and its direction. */
  const caption = () => page.locator('.player .caption').evaluate((p) => {
    const range = document.createRange();
    range.selectNodeContents(p);
    const text = range.getBoundingClientRect(), box = p.getBoundingClientRect();
    return { left: text.left - box.left, right: box.right - text.right, direction: getComputedStyle(p).unicodeBidi };
  });
  // The Hebrew fixture's first caption is one Hebrew line ending in a full stop
  await page.goto(`${server.url}/hebrew.html`);
  await page.waitForSelector('[data-ready=true]');
  const rtl = await caption();
  assert.equal(rtl.direction, 'plaintext');
  assert.ok(rtl.right < 1 && rtl.left > 40, `the Hebrew caption hugs the right edge: ${JSON.stringify(rtl)}`);
  await page.goto(`${server.url}/style.html`);
  await page.waitForSelector('[data-ready=true]');
  const ltr = await caption();
  assert.notEqual(ltr.direction, 'plaintext');
  assert.ok(ltr.left < 1 && ltr.right > 40, `the English caption hugs the left edge: ${JSON.stringify(ltr)}`);
  await page.close();
});
