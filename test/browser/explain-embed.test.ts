import { cropTest, readerChrome, readerShellProblems } from '../../tools/lib/explain-reader-shell.ts';
import type { CropExpectation } from '../../tools/lib/explain-reader-shell.ts';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser, Page, Frame } from 'playwright-core';
import { launch } from '../../tools/lib/browser.ts';
import { collectProject, defaultScenario } from '../../tools/lib/explain-project.ts';
import type { Project } from '../../tools/lib/explain-project.ts';
import { buildExplainer, buildLoader } from '../../tools/lib/explain-build.ts';
import { serve } from '../../tools/lib/explain-serve.ts';
import { publishedPage } from '../../tools/lib/explain-share.ts';
import { fc, params } from '../lib/pbt.ts';
import { resolveSettings } from '../../explain/settings.ts';
import type { Settings } from '../../explain/index.ts';
import { settingsProblem } from '../../explain/settings.ts';
import { pictureHtml, pictureSummary, stepWords } from '../../explain/trace.ts';
import { NARROW_PX, READ_PX, closeUps, labelsToRead, stageScale, stepLayouts, toView, viewBox } from '../../app/embed-closeup.ts';
import type { StepLayout } from '../../app/embed-closeup.ts';
import { labelOf } from '../../explain/labels.ts';
import { labelsSaying, restingBox, wordsOutsideCards } from '../lib/scenes.ts';
import type { Box } from '../../src/index.ts';
import { contains } from '../../src/box.ts';
import { chromeFor } from '../../app/embed-strings.ts';
import { Text, VMobject } from '../../src/index.ts';

const enabled = !!process.env.EXPLAIN_BROWSER,
  options = { skip: enabled ? false : 'set EXPLAIN_BROWSER=1 for real cross-origin browser checks' };
let browser: Browser, folder: string, host: string, embed: string;
// The host page is whatever a test sets; the explainers are served as published, with their header recipe.
let hostBody = '';
const hostServer = createServer((_, res) => {
  res.setHeader('content-type', 'text/html');
  res.end(hostBody);
});

let embedServer: { url: string; close(): void } | undefined;
const projects = new Map<string, Project>();
let playbackProbe: Project;
before(async () => {
  if (!enabled) return;
  folder = await mkdtemp(join(tmpdir(), 'rayner-embed-test-'));
  browser = await launch();
  await new Promise<void>((r) => hostServer.listen(0, '127.0.0.1', r));
  host = `http://127.0.0.1:${(hostServer.address() as { port: number }).port}`;
  // quotient-familial is the one scene in French (meta.lang 'fr'); token-bucket,
  // mr-cache and quotient-familial watch state for readers (meta.watch).
  for (const name of ['mr-cache', 'oauth-pkce', 'exgit', 'lantern', 'send-sync', 'quotient-familial', 'float-sum', 'token-bucket', 'state-machine']) {
    const project = await collectProject(`scenes/explainers/${name}`, { write: false });
    projects.set(name, project);
    await buildExplainer(project, join(folder, name + '.html'));
  }
  const comparison = await collectProject('test/fixtures/reading-comparison', {write: false});
  projects.set('reading-comparison', comparison);
  await buildExplainer(comparison, join(folder, 'reading-comparison.html'));
  const references = await collectProject('test/fixtures/reference-steps', {write: false});
  projects.set('references', references);
  await buildExplainer(references, join(folder, 'references.html'));
  const camera = await collectProject('test/fixtures/camera-composition', { write: false });
  projects.set('camera-composition', camera);
  await buildExplainer(camera, join(folder, 'camera-composition.html'));
  // Count actual scene executions and delay the second drawing without a player hook.
  const probe=join(folder,'playback-probe');await mkdir(probe);
  await writeFile(join(probe,'scene.ts'),`import{Scene,Text,FadeIn}from'rayner';
    import{stage}from'rayner/testing';
    export default class PlaybackProbe extends Scene {
      override async construct(){
        const w=globalThis as any;w.__sceneRuns=(w.__sceneRuns??0)+1;
        for(let i=0;i<4;i++){
          await this.step('step-'+i,{title:'Step '+i,caption:('Picture '+i+' ').repeat(12)});
          const delay=typeof window==='undefined'?0:Number(new URLSearchParams(location.search).get('renderDelay'));
          if(i===1&&delay>0){
            await new Promise(r=>setTimeout(r,delay));
            w.__settlesBeforeDrawing=w.__settles;
            w.__renderDelays=(w.__renderDelays??0)+1;
          }
          await this.play(new FadeIn(new Text('Picture '+i)),{runTime:2});
        }
        await stage(this).present([4,5,6].map(n=>({
          id:'step-'+n,title:'Step '+n,caption:'Read the new number.',
          example:{n},draw:({n})=>new Text('Picture '+n),
        })));
      }
    }`);
  playbackProbe=await collectProject(probe,{write:false});
  await buildExplainer(playbackProbe,join(folder,'playback-probe.html'));
  await buildLoader(join(folder, 'loader.js'));
  embedServer = await serve(folder, 0, 'mr-cache.html');
  embed = embedServer.url;
});
after(async () => {
  if (!enabled) return;
  await browser?.close();
  hostServer.close();
  embedServer?.close();
  if (folder) await rm(folder, { recursive: true, force: true });
});
function loader(id: string, scene: string) {
  return `<div id="${id}"></div><script src="${embed}/loader.js" data-src="${embed}/${scene}.html" data-target="${id}" data-title="${scene}"></script>`;
}

/** Shared context lifetime for multi-page, iframe and pre-navigation instrumentation tests. */
async function readerContext(contextOptions: Parameters<Browser['newContext']>[0], run: (context: import('playwright-core').BrowserContext) => Promise<void>) {
  const context = await browser.newContext(contextOptions);
  try {
    await run(context);
  } finally {
    await context.close();
  }
}

/** Navigate an existing page and observe the served reader's readiness boundary. */
async function visitReader(page: Page, url: string, ready = '[data-ready=true]') {
  await page.goto(url);
  await page.waitForSelector(ready);
}

/** Shared served-reader fixture; every caller keeps its original browser options and assertions. */
async function readerPage<T>(pageOptions: Parameters<Browser['newPage']>[0], url: string | undefined, run: (page: Page) => Promise<T>) {
  const page = await browser.newPage(pageOptions);
  try {
    if(url!==undefined) await visitReader(page, url);
    return await run(page);
  } finally {
    await page.close();
  }
}

function readerTest(name: string, pageOptions: Parameters<Browser['newPage']>[0], url: () => string, run: (page: Page) => Promise<void>) {
  test(name, options, () => readerPage(pageOptions, url(), run));
}

test('missing steps fall back to the explanation when reference notes precede its first step', options, async () => {
  const source = join(folder, 'leading-note.ts');
  await writeFile(
    source,
    `import{Scene,Text}from'rayner';import { stage, settingsOf } from 'rayner/testing';
export default class Leading extends Scene{
static meta={id:'leading-note',title:'Start with the explanation'};
static settings=[{id:'case',label:'Case',default:'one',options:[{value:'one',label:'One'},{value:'two',label:'Two'}]}];
async construct(){const s=stage(this);for(const id of ['note','start',...(settingsOf(this).case==='one'?['extra']:[]),'ending']){
await this.step(id,{title:id,caption:id,kind:id==='note'?'detail':'main'});await s.clear();await s.present({ add: new Text(id,{fontSize:1}) });}}}`,
  );
  const project = await collectProject(source, { write: false });
  await buildExplainer(project, join(folder, 'leading-note.html'));
  await readerPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }, undefined, async page => {
    const entry = `${embed}/leading-note.html`;
    await visitReader(page, entry + '?step=missing');
    assert.equal(new URL(page.url()).searchParams.get('step'), 'start');
    assert.equal(await page.locator('details.supporting').getAttribute('open'), null);
    assert.match((await page.locator('.notice').textContent()) ?? '', /no “missing” step/);
    await visitReader(page, entry + '?case=one&step=extra');
    await page.locator('fieldset.scenario input[value="two"]').check();
    await page.waitForURL(/case=two&step=start/);
    await visitReader(page, entry + '?step=note');
    assert.equal(new URL(page.url()).searchParams.get('step'), 'note', 'valid reference permalinks remain valid');
    await page.getByRole('button', { name: 'Back to the explanation', exact: true }).click();
    await page.waitForURL(/step=start/);
  });
});

test('Next view leaves an authored whole-frame opening and distinguishes Whole picture from its first stop', options, async () => {
  const source = join(folder, 'identity-opening.ts');
  await writeFile(source, `import{Scene,Text}from'rayner';import{stage}from'rayner/testing';
export default class IdentityOpening extends Scene{
static meta={id:'identity-opening',title:'Readable comparison'};
async construct(){const s=stage(this);await this.step('compare',{title:'Compare',caption:'The large labels compare.'});
const subject=new Text('COMPARISON',{fontSize:1}),detail=new Text('tiny detail',{fontSize:0.15}).moveTo([4,-3]);
await s.present({ add: [subject, detail] });s.opening(subject);}}`);
  const project = await collectProject(source, {write: false});
  await buildExplainer(project, join(folder, 'identity-opening.html'));
  await readerPage({viewport: {width: 390, height: 844}, reducedMotion: 'reduce'}, `${embed}/identity-opening.html`, async page => {
    const [w, h] = await page.locator('.stage').evaluate(e => { const b = e.getBoundingClientRect(); return [b.width, b.height]; });
    const tour = closeUps((await stepLayouts(project.Scene)).get('compare'), w!, h!);
    assert.ok(tour.length > 1 && tour[0]!.k === 1 && tour[1]!.k > 1,
      'large comparison labels need the whole frame while smaller implementation labels need detail stops');
    const count = page.locator('.view-controls > span'), next = page.getByRole('button', {name: 'Next view', exact: true});
    const painted = () => page.locator('.stage svg:not(.leaving)').getAttribute('viewBox');
    const opening = await painted();
    await next.click();
    const detail = await painted();
    assert.notEqual(detail, opening, 'Next view must paint a detail view from the identity opening');
    assert.equal(await count.textContent(), `View 2 of ${tour.length}`);
    const detailZoom = await settledZoom(page);
    assert.ok(detailZoom && Math.abs(detailZoom.k - tour[1]!.k) < 1e-6);
    // A reader can go from the whole frame directly to the tiny label without advancing.
    const fit = page.locator('.view-controls').getByRole('button', {name: 'Whole picture', exact: true});
    await fit.click();
    assert.equal(await painted(), opening);
    const url = page.url();
    await page.locator('.stage').click({position: { x: w! * .75, y: h! / 2 + w! * 3 / 16 }});
    const inspected = await settledZoom(page);
    assert.ok(inspected && inspected.k > 1);
    const [left, bottom, right, top] = viewBox(inspected, w!, h!);
    assert.ok(left < 4 && right > 4 && bottom < -3 && top > -3, 'the tapped label must be in view');
    const index = tour.findIndex(z => Math.abs(z.k - inspected.k) < 1e-4 &&
      Math.abs(z.x - inspected.x) < .1 && Math.abs(z.y - inspected.y) < .1);
    assert.ok(index > 0);
    assert.equal(page.url(), url);
    assert.equal(await count.textContent(), `View ${index + 1} of ${tour.length}`);
    // Whole picture explicitly opts out, even though its pixels match the authored opening.
    await page.getByRole('button', {name: 'Whole picture', exact: true}).click();
    assert.equal(await count.textContent(), 'Whole picture');
    await next.click();
    assert.equal(await painted(), opening);
    assert.equal(await count.textContent(), `View 1 of ${tour.length}`);
    await next.click();
    assert.equal(await painted(), detail);
    assert.equal(await count.textContent(), `View 2 of ${tour.length}`);
    // A manual reset away from a detail stop still behaves as Whole picture did.
    await page.locator('.stage').focus();
    await page.keyboard.press('-');
    await page.keyboard.press('-');
    await page.keyboard.press('-');
    assert.equal(await painted(), opening);
    assert.equal(await count.textContent(), 'Whole picture');
    await next.click();
    assert.equal(await count.textContent(), `View 1 of ${tour.length}`);
    await next.click();
    assert.equal(await painted(), detail);
    });
});

test('authored phone openings keep comparison ink readable, and a narrow stage paints no heading to clip', options, async () => {
  const { reviewSubjects } = await import('../../tools/lib/explain-review-scene.ts');
  const { storyFrames, inspectStoryFrame, covered} = await import(
    '../../tools/lib/explain-story-review.ts'
  );
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, reducedMotion: 'reduce' });
  let openings = 0;
  try {
    for (const [id, names] of [
      ['token-bucket', ['refill']],
      ['latest-search', ['reader-guard']],
    ] as const) {
      const project = await collectProject(`scenes/explainers/${id}`, { write: false });
      const scenario = defaultScenario(project);
      await buildExplainer(project, join(folder, `${id}-heading.html`));
      const claims = (await reviewSubjects(project)).filter((c) =>
        Object.entries(c.settings ?? {}).every(([k, v]) => scenario.values[k] === v),
      );
      const frames = await storyFrames(scenario.Scene, claims);
      const layouts = await stepLayouts(scenario.Scene);
      for (const step of names) {
        await visitReader(page, `${embed}/${id}-heading.html?${new URLSearchParams({ ...scenario.values, step })}`);
        await page.waitForFunction(() => !document.querySelector('svg.leaving'));
        const frame = frames.get(step)!,
          seen = await inspectStoryFrame(page, frame);
        // The scene draws a heading and its chrome, but a narrow stage paints none of it: the
        // player sets the step's number, title and line as page text instead. inspectStoryFrame
        // matched every other record to a painted element, so no heading ink can be clipped.
        assert.ok(frame.chrome.length > 1, `${id}/${step}: the source contains a heading`);
        const painted = await page.locator('.stage svg:not(.leaving)').evaluate((node) => [...node.children].filter((e) => e.tagName.toLowerCase() !== 'defs').length);
        assert.equal(painted, frame.records.length - frame.chrome.length, `${id}/${step}: the narrow stage paints no heading`);
        const subjects = frame.targets.filter((t) => t.opening);
        assert.ok(subjects.length > 0);
        for (const target of subjects)
          for (const index of target.indices) {
            const ink = seen.ink.find((p) => p.index === index)!;
            assert.ok(
              ink.visible && ink.complete && covered(ink.box, [seen.viewport]),
              `${id}/${step}/${target.name}: comparison ink remains whole`,
            );
          }
        const scale = await page.locator('.stage svg:not(.leaving)').evaluate((svg) => {
          const matrix = (svg as SVGSVGElement).getScreenCTM()!;
          return Math.hypot(matrix.a, matrix.b) * 1000;
        });
        const labels = layouts.get(step)!.opening!.labels;
        assert.ok(labels.length > 0);
        for (const label of labels)
          assert.ok(label.size * scale >= 12 - 1e-5, `${id}/${step}: ${label.size * scale}px declared label`);
        await page.setViewportSize({width:1180,height:900});
        await page.waitForFunction(() => !document.querySelector('.stage.narrow'));
        await inspectStoryFrame(page, frame);
        assert.equal(await page.locator('.stage svg:not(.leaving)').evaluate(svg =>
          [...svg.children].filter(e => e.tagName.toLowerCase() !== 'defs').length), painted, 'same picture at desktop width');
        assert.ok(await page.locator('.lede strong').isVisible(), 'the heading stays in the text');
        await page.setViewportSize({width:320,height:568});
        openings++;
      }
    }
    assert.equal(openings, 2);
  } finally {
    await page.close();
  }
});

// player-redesign R2: the viewports the stepper row must fit at load, and the two pages it is checked on.
const R2_VIEWPORTS = [[320, 568], [390, 568], [390, 844], [768, 1024], [1280, 800], [1440, 900]] as const;
const R2_PAGES = ['/mr-cache.html?step=before&request=hit', '/oauth-pkce.html?attacker=yes'];
type Rect = { top: number; bottom: number; left: number; right: number };
/** Boxes of the named elements (the first match of each), with the viewport they were read in. */
const boxesOf = <K extends string>(page: Page, selectors: Record<K, string>) =>
  page.evaluate((selectors: Record<string, string>) => {
    const rect = (s: string): Rect | null => {
      const r = document.querySelector(s)?.getBoundingClientRect();
      return r ? { top: r.top, bottom: r.bottom, left: r.left, right: r.right } : null;
    };
    return {
      boxes: Object.fromEntries(Object.entries(selectors).map(([k, s]) => [k, rect(s)])),
      scrollY,
      width: innerWidth,
      height: innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
    };
  }, selectors as Record<string, string>) as Promise<{ boxes: Record<K, Rect>; scrollY: number; width: number; height: number; scrollWidth: number }>;
const insideViewport = (b: Rect, v: { width: number; height: number }) => b.top >= 0 && b.bottom <= v.height && b.left >= 0 && b.right <= v.width;
// The visible explanation excludes notes, unless the author supplied only notes.
// Keep this oracle separate from the production navigation helper.
const teachingSpecs = (project: Project, values: Settings) => {
  const all = stepsOf(project, values), story = all.filter(step => !step.detail);
  return story.length ? story : all;
};

test('Next is on screen at load', options, async () => {
  for (const [width, height] of R2_VIEWPORTS)
    for (const url of R2_PAGES) {
      await readerPage({ viewport: { width, height } }, embed + url, async page => {
        const v = await boxesOf(page, { next: 'button[aria-label="Next step"]', stage: '.stage', stepper: '.stepper', caption: '.caption', lede: '.lede' });
        const where = `${url} at ${width}×${height}`;
        assert.equal(v.scrollY, 0, `${where}: opened at the top`);
        assert.ok(insideViewport(v.boxes.next, v), `${where}: Next ${JSON.stringify(v.boxes.next)}`);
        if (width >= 1280) assert.ok(insideViewport(v.boxes.lede, v), `${where}: the step heading ${JSON.stringify(v.boxes.lede)}`);
        if (width === 390 && height === 844) {
          assert.ok(insideViewport(v.boxes.stage, v), `${where}: the stage ${JSON.stringify(v.boxes.stage)}`);
          assert.ok(insideViewport(v.boxes.stepper, v), `${where}: the stepper row ${JSON.stringify(v.boxes.stepper)}`);
          assert.ok(v.boxes.caption.top + 24 <= v.height, `${where}: the caption's first line ${JSON.stringify(v.boxes.caption)}`);
        }
        assert.ok(v.scrollWidth <= v.width, `${where}: no horizontal scroll (${v.scrollWidth} > ${v.width})`);
    });
    }
  // player-tile T1: with the header inside the card, the French eleven-step page too.
  for (const [width, height] of [[1280, 800], [1440, 900]] as const) {
    await readerPage({ viewport: { width, height } }, embed + '/quotient-familial.html', async page => {
      const v = await boxesOf(page, { next: '.stepper .primary', lede: '.lede' });
      assert.ok(insideViewport(v.boxes.next, v) && insideViewport(v.boxes.lede, v), `quotient-familial at ${width}×${height}: ${JSON.stringify(v.boxes)}`);
    });
  }
});

test('phone composition keeps the choices, picture, navigation and step title in view together', options, async () => {
  for (const [width, height] of [[320, 568], [390, 844]] as const) {
    await readerPage({ viewport: { width, height }, reducedMotion: 'reduce', hasTouch: true }, undefined, async page => {
      for (const [name, step, choices] of [['mr-cache', 'after', 2], ['state-machine', 'answer', 2], ['token-bucket', 'burst', 3]] as const) {
        await visitReader(page, `${embed}/${name}.html?step=${step}`);
        await quiet(page);
        const view = await boxesOf(page, {
          legend: '.scenario legend', essay: '.essay-link', stage: '.stage', next: '.stepper .primary',
          title: '.lede strong', caption: '.caption', scrub: '.stepper .scrub',
        });
        const where = `${name}/${step} at ${width}px`;
        const { legend, essay, stage, next, title, caption, scrub } = view.boxes;
        assert.equal(view.scrollY, 0, where);
        assert.ok([legend, essay, stage, next, title].every(box => insideViewport(box, view)), where);
        assert.ok(legend.right <= essay.left || legend.bottom <= essay.top || essay.bottom <= legend.top, where);
        if (width === 390) assert.ok(caption.top + 28 <= height, `${where}: a line of the explanation`);
        const targets = await page.locator('.segments label').evaluateAll(labels => labels.map(label => label.getBoundingClientRect().toJSON()));
        assert.equal(targets.length, choices, where);
        for (const box of targets) {
          assert.ok(box.width >= 44 && box.height >= 44, `${where}: tappable choice`);
          assert.ok(box.top >= Math.max(legend.bottom, essay.bottom) && box.bottom <= stage.top, where);
        }
        if (name === 'token-bucket') assert.ok(scrub.top < next.bottom && scrub.bottom > next.top, `${where}: scrub beside Next`);
        if (name === 'mr-cache') {
          const back = await page.locator('.button.back span').evaluate(el =>
            el.getBoundingClientRect().height > 0 && getComputedStyle(el, '::after').content.includes('Back'));
          assert.ok(back, `${where}: Back has a visible name to distinguish it from Previous`);
        }
      }
    });
  }
});

readerTest('a scenario change keeps the reader\'s step by name, and Back returns through the change', { viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }, () => embed + '/mr-cache.html?request=hit&step=diff', async page => {
    assert.equal(await page.locator('.transcript').count(), 0);
    await page.locator('fieldset.scenario input[value="miss"]').check();
    await page.waitForURL(/request=miss&step=diff/);
    assert.equal(await page.locator('.steps button[aria-current="step"]').getAttribute('data-step'), 'diff');
    await page.locator('.stepper button[aria-label="Next step"]').click();
    await page.waitForURL(/request=miss&step=after/);
    await page.goBack();
    await page.waitForURL(/request=miss&step=diff/);
    await page.goBack();
    await page.waitForURL(/request=hit&step=diff/);
    assert.equal(new URL(page.url()).searchParams.get('request'), 'hit');
    assert.equal(new URL(page.url()).searchParams.get('step'), 'diff');
    });

readerTest('fullscreen keeps the stepper row reachable when the player overflows', {viewport: {width: 1280, height: 800}, reducedMotion: 'reduce'}, () => embed + '/mr-cache.html?step=before&request=hit', async page => {
    await page.getByRole('button', {name: 'Enlarge'}).click();
    await page.waitForFunction(() => !!document.fullscreenElement);
    const bounds = await page.evaluate(() => {
      const player = document.querySelector<HTMLElement>('.player')!;
      const row = document.querySelector('.stepper')!.getBoundingClientRect(),
        stage = document.querySelector('.stage')!.getBoundingClientRect();
      const head = document.querySelector('.head')!.getBoundingClientRect(),
        lede = document.querySelector('.lede')!.getBoundingClientRect();
      return {top: row.top, bottom: row.bottom, stage: stage.height, viewport: innerHeight, overflow: player.scrollHeight > player.clientHeight, head: [head.top, head.bottom], lede: [lede.top, lede.bottom]};
    });
    assert.equal(bounds.overflow, true, 'the test exercises a scrollable fullscreen player');
    assert.ok(bounds.stage <= bounds.viewport - 180 + 1, 'the stage keeps within the screen less 180 px');
    assert.ok(bounds.top >= 0 && bounds.bottom <= bounds.viewport, 'Next is reachable at scroll position zero');
    // player-tile T2: the card alone, its header and the step's heading on screen too.
    assert.ok(bounds.head[0]! >= 0 && bounds.lede[1]! <= bounds.viewport, `the header and the step heading are on screen ${JSON.stringify(bounds)}`);
    await page.getByRole('button', {name: 'Next step', exact: true}).click();
    assert.equal(new URL(page.url()).searchParams.get('step'), 'diff');
    });

readerTest('phone: the stepper row follows the picture, the words follow it, and a single view never advertises Next view', {viewport: {width: 390, height: 844}, reducedMotion: 'reduce'}, () => embed + '/oauth-pkce.html?attacker=yes&step=attack', async page => {
    await page.locator('.leaving').waitFor({state: 'detached'});
    const {boxes: b} = await boxesOf(page, {stage: '.stage', stepper: '.stepper', lede: '.lede', caption: '.caption'});
    assert.ok(b.stepper.top >= b.stage.bottom - 1 && b.stepper.top - b.stage.bottom <= 2, 'the stepper row is straight under the picture');
    assert.ok(b.lede.top >= b.stepper.bottom, 'the step heading follows the stepper row');
    assert.ok(b.caption.top >= b.lede.bottom, 'the caption follows the step heading');
    assert.equal(await page.locator('.view-controls').isVisible(), false, 'a single view needs no tour toolbar');
    assert.equal(await page.getByRole('button', {name: 'Next view', exact: true}).isVisible(), false);
    assert.equal(await page.locator('.view-help').isVisible(), false);
    assert.equal(await page.getByRole('button', {name: 'Whole picture', exact: true}).isEnabled(), true);
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await page.getByRole('button', {name: 'Zoom in', exact: true}).click();
    assert.ok(await page.locator('.stage').evaluate(stage => {const box = stage.getBoundingClientRect(); return box.top >= 0 && box.bottom <= innerHeight;}), 'using a view tool brings the changed picture into view');
    });
// Shell-wide assertions also run in every catalog story scenario. These fixtures keep the
// independent language and hosting boundaries without rebuilding the whole collection.
const shellFixtures = ['mr-cache', 'quotient-familial', 'float-sum', 'lantern'];
test('the shared tile preserves English/French chrome and headings, standalone, in a raw iframe and in the loader', options, async () => {
  const { PRODUCT } = await import('../../scenes/explainers/catalog.ts');

  let pages = 0;
  const languages=new Set<string>();
  await readerContext({ viewport: { width: 900, height: 800 }, reducedMotion: 'reduce' }, async context => {
    const page = await context.newPage();
    for (const id of shellFixtures) {
      const project = projects.get(id)!;
      const t = chromeFor(project.Scene.meta?.lang),
        values = resolveSettings(project.Scene),
        first = teachingSpecs(project, values);
      const expect: CropExpectation = {
        player: t.player,
        next: t.nextLabel,
        title: project.Scene.meta?.title ?? id,
        kicker: t.stepOf(1, first.length),
        segments: first.length,
        scenarios: project.Scene.settings?.length ?? 0,
        madeWith: t.madeWith,
        home: PRODUCT.home,
        open: null,
      };
      const src = `${embed}/${id}.html`;
      languages.add(project.Scene.meta?.lang ?? 'en');
      await page.setViewportSize({width:1280,height:800});
      await visitReader(page, src);
      const contract = { chrome: readerChrome(chromeFor(project.Scene.meta?.lang)), home: PRODUCT.home,
        scenarios: project.Scene.settings?.length ?? 0, steps: teachingSpecs(project, resolveSettings(project.Scene)).map(s => s.step) };
      assert.deepEqual(await page.evaluate(readerShellProblems, contract), [], id);
      const seen = await page.evaluate((t) => ({
        next: document.querySelectorAll(`button[aria-label="${t.nextLabel}"]`).length,
        previous: document.querySelectorAll(`button[aria-label="${t.previous}"]`).length,
        // The card: the picture, the stepper row, the words, in that order.
        order: [...document.querySelector('.player')!.children].filter((e) => e.matches('.frame, .stepper, .words')).map((e) => e.className),
        stage: !!document.querySelector('.player > .frame > .stage'),
        group: [document.querySelector('.stepper')?.getAttribute('role'), document.querySelector('.stepper')?.getAttribute('aria-label')],
        first: [...document.querySelectorAll('.stepper > button')].slice(0, 2).map((b) => b.getAttribute('aria-label')),
        nextText: document.querySelector('.stepper .primary')?.textContent,
      }), { nextLabel: t.nextLabel, previous: t.previous });
      assert.deepEqual(seen, {
        next: 1,
        previous: 1,
        order: ['frame', 'stepper', 'words'],
        stage: true,
        group: ['group', t.controls],
        first: [t.previous, t.nextLabel],
        nextText: t.next,
      }, id);

      // The shell keeper must reject a real spacing defect under the page's CSP.
      if (id === shellFixtures[0]) {
        await page.locator('.lede').evaluate((el: HTMLElement) => { el.style.minHeight = '400px'; el.style.justifyContent = 'flex-end'; });
        assert.ok((await page.evaluate(readerShellProblems, contract)).includes('empty space separates navigation from the step heading'));
        await page.locator('.lede').evaluate((el: HTMLElement) => { el.style.minHeight = ''; el.style.justifyContent = ''; });
        assert.deepEqual(await page.evaluate(readerShellProblems, contract), []);
      }
      // A deliberate missing segment and footer must each be rejected by the keeper.
      if (id === shellFixtures[0]) {
        await page.locator('.step-bar button').first().evaluate(el => el.remove());
        assert.ok((await page.evaluate(readerShellProblems, contract)).some(p => p.startsWith('teaching steps:')));
        await page.locator('a.mark').evaluate(el => el.remove());
        assert.ok((await page.evaluate(readerShellProblems, contract)).some(p => p.startsWith('maker mark:')));
      }

      await page.setViewportSize({width:900,height:800});
      await visitReader(page, src, '#content[data-ready=true]');
      assert.deepEqual(await page.evaluate(cropTest, expect), [], `${id}, standalone`);
      if (id === shellFixtures[0]) {
        await page.locator('#content').evaluate(content => {
          const extra = document.createElement('div'); extra.id = 'outside-tile-control'; extra.textContent = 'Outside the tile'; content.append(extra);
        });
        assert.ok((await page.evaluate(cropTest, expect)).some(p => p.startsWith('outside the tile:')), 'the crop keeper rejects content outside the tile');
        await page.locator('#outside-tile-control').evaluate(el => el.remove());
        await page.locator('h1').evaluate(el => el.textContent = 'Wrong title');
        assert.ok((await page.evaluate(cropTest, expect)).some(p => p.startsWith('h1:')), 'the crop keeper rejects a wrong title');
        await page.locator('h1').evaluate((el, title) => el.textContent = title, expect.title);
        assert.deepEqual(await page.evaluate(cropTest, expect), [], 'restoring the page restores crop acceptance');
      }
      if(id==='mr-cache'||id==='quotient-familial') for(const viewport of [
        ...[320,390,768,1280].map(width=>({width,height:844})), {width:1280,height:800},
      ]) {
        await page.setViewportSize(viewport);
        await visitReader(page, src);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`${id} at ${viewport.width}: no horizontal overflow`);
        if(id==='quotient-familial') {
          assert.ok(stepsOf(project, values).length > first.length, 'the fixture has technical notes to exclude');
          assert.equal(await page.locator('.step-bar button').count(),first.length,'the teaching steps exclude technical notes');
        }
        if((viewport.width===390&&viewport.height===844)||viewport.height===800) {
        const lede = await page.locator('.lede').evaluate((p) => ({
          visible: (p as HTMLElement).offsetParent !== null,
          kicker: p.querySelector('.kicker')?.textContent,
          title: p.querySelector('strong')?.textContent,
          line: (p.querySelector('.line') as HTMLElement | null)?.hidden ? null : p.querySelector('.line')?.textContent,
          // The caption announces the step; the heading is not a second live region.
          live: p.closest('[aria-live]') !== null,
        }));
        const total=first.length, kicker: string=id==='mr-cache'?`Step 1 of ${total}`:`Étape 1 sur ${total}`;
        const where: string = `${id} at ${viewport.width}`;
        assert.deepEqual(lede, { visible: true, kicker, title: first[0]!.title, line: first[0]!.line || null, live: false }, where);
        assert.match(lede.kicker!, new RegExp(` ${total}$`), `${where}: the kicker names the total`);

        }
      }
      await page.setViewportSize({width:900,height:800});
      const framed = { ...expect, open: { path: src, query: { ...values, step: first[0]!.step } } };
      for (const [how, body] of [
        ['a raw iframe', `<!doctype html><style>body{margin:0}</style><iframe title="t" src="${src}" style="width:900px;height:800px;border:0"></iframe>`],
        ['the loader', `<!doctype html><style>body{margin:0}</style><div id="a"></div><script src="${embed}/loader.js" data-src="${src}" data-target="a" data-title="t"></script>`],
      ] as const) {
        hostBody = body;
        await page.goto(host);
        const frame = await readyFrame(page,id);
        assert.deepEqual(await frame.evaluate(cropTest, framed), [], `${id}, in ${how}`);
      }
      pages++;
    }
  });
  assert.equal(pages, shellFixtures.length);
  assert.equal(languages.size,2,'English and French both visited');
});

test('reader shell rejects injected events and empty gaps at the heading', options, async () => {
  const { PRODUCT } = await import('../../scenes/explainers/catalog.ts');
  const project = projects.get('token-bucket')!, scenario = defaultScenario(project);
  const step = [...scenario.live!.keys()][0]!;
  // The six requests form one scrubbable burst. The teaching steps are in the rail.
  assert.equal(scenario.trace.steps.find(s => s.step === 'burst')?.meta.raynerMoveCount, 6);
  const contract = { chrome: readerChrome(chromeFor(project.Scene.meta?.lang)), home: PRODUCT.home,
    timed: true, scenarios: project.Scene.settings?.length ?? 0, steps: teachingSpecs(project, scenario.values).map(s => s.step) };
  await readerPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' },
    `${embed}/token-bucket.html?${new URLSearchParams({ ...scenario.values, step })}`, async page => {
      await page.waitForSelector('[data-ready=true]');
      const row = page.locator('.lede');
      assert.deepEqual(await page.evaluate(readerShellProblems, contract), []);
      await row.evaluate(el => el.setAttribute('data-event','forged'));
      assert.ok((await page.evaluate(readerShellProblems, contract)).includes('unexpected reader event or quiz controls'));
      await row.evaluate(el => { el.removeAttribute('data-event'); el.style.marginTop='200px'; });
      assert.ok((await page.evaluate(readerShellProblems, contract)).includes('empty space separates navigation from the step heading'));
      await row.evaluate(el => { el.style.marginTop = ''; });
      assert.deepEqual(await page.evaluate(readerShellProblems, contract), []);
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.waitForFunction(() => innerWidth === 1280);
      assert.deepEqual(await page.evaluate(readerShellProblems, contract), []);
    });
});
// player-guidance G1: under the caption, what the step changed of the state the author watches.
const changesOf = (page: Page) =>
  page.evaluate(() => {
    const row = document.querySelector<HTMLElement>('.words > .changes');
    return row && {
      hidden: row.hidden,
      label: row.firstElementChild && !row.firstElementChild.classList.contains('change') ? row.firstElementChild.textContent : null,
      changes: [...row.querySelectorAll('.change')].map((c) => c.textContent),
      live: row.closest('[aria-live]') !== null,
      height: row.getBoundingClientRect().height,
    };
  });
readerTest('what changed: token-bucket\'s burst step lists its three watched changes under the caption; a scene without watch has no row', { viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' }, () => `${embed}/token-bucket.html?step=burst`, async page => {
    const burst = await changesOf(page);
    assert.deepEqual({ ...burst, height: undefined }, {
      hidden: false,
      label: 'What changed',
      changes: ['Tokens left: 5 → 0', 'Accepted: 0 → 5', 'Rejected: R6'],
      // Plain text, read with the words: the caption already announces the step.
      live: false,
      height: undefined,
    });
    // It follows the caption, inside the words.
    assert.equal(await page.locator('.caption + .changes').count(), 1);
    // A step with no watched changes does not leave an empty reserved row.
    await page.locator('.steps button[data-step=trace]').click();
    await page.waitForFunction(() => document.querySelector('.steps [aria-current=step]')?.getAttribute('data-step') === 'trace');
    const trace = await changesOf(page);
    assert.deepEqual([trace!.hidden, trace!.label, trace!.changes], [true, null, []]);
    // French: the label and the values in French.
    await visitReader(page, `${embed}/quotient-familial.html?step=parts`);
    assert.deepEqual((await changesOf(page))!.changes, ['Parts\u202f: 2,5']);
    assert.equal((await changesOf(page))!.label, 'Ce qui a changé');
    for (const scene of ['exgit', 'send-sync']) {
      await visitReader(page, `${embed}/${scene}.html`);
      assert.equal(await page.locator('.changes').count(), 0, `${scene}: no changes row`);
    }
    });
// player-guidance G3: the controls teach their keys, and the footer how to move.
test('every keyed control names its key in its tooltip and aria-keyshortcuts, in English and French; names are unchanged', options, async () => {
  await readerPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' }, undefined, async page => {
    for (const [name, lang] of [['mr-cache', 'en'], ['quotient-familial', 'fr']] as const) {
      const t = chromeFor(lang);
      await visitReader(page, `${embed}/${name}.html`);
      const keys = await page.evaluate(
        (names) => names.map((n) => {
          const b = document.querySelector<HTMLButtonElement>(`.player button[aria-label="${n}"]`);
          return b && [b.title, b.getAttribute('aria-keyshortcuts')];
        }),
        [t.previous, t.nextLabel, t.zoomIn, t.zoomOut, t.wholePicture],
      );
      assert.deepEqual(keys, [
        [`${t.previous} (←)`, 'ArrowLeft'],
        [`${t.nextLabel} (→)`, 'ArrowRight'],
        [`${t.zoomIn} (+)`, '+'],
        [`${t.zoomOut} (−)`, '-'],
        [`${t.wholePicture} (0)`, '0'],
      ], name);
      // At the end ArrowRight does not start again, so Start again names no key.
      await page.locator('.step-bar button').last().click();
      await page.waitForFunction((label) => document.querySelector('.stepper .primary')?.getAttribute('aria-label') === label, t.startAgainLabel);
      assert.deepEqual(await page.locator('.stepper .primary').evaluate((b) => [(b as HTMLButtonElement).title, b.getAttribute('aria-keyshortcuts')]), [t.startAgainLabel, null]);
      await page.getByRole('button', { name: t.previous, exact: true }).click();
      await page.waitForFunction((label) => document.querySelector('.stepper .primary')?.getAttribute('aria-label') === label, t.nextLabel);
      assert.deepEqual(await page.locator('.stepper .primary').evaluate((b) => [(b as HTMLButtonElement).title, b.getAttribute('aria-keyshortcuts')]), [`${t.nextLabel} (→)`, 'ArrowRight']);
    }
  });
});
test('the footer hint: keys on a fine pointer, taps on a touch screen, wrapping on a narrow card without pushing the mark or the way out off the row', options, async () => {
  const fine = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const touch = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  try {
    for (const [name, lang] of [['mr-cache', 'en'], ['quotient-familial', 'fr']] as const) {
      const t = chromeFor(lang);
      await visitReader(fine, `${embed}/${name}.html`);
      assert.equal(await fine.locator('.foot .hint').textContent(), t.hintKeys, name);
      const page = await touch.newPage();
      await visitReader(page, `${embed}/${name}.html`);
      assert.equal(await page.evaluate(() => matchMedia('(pointer: coarse)').matches), true);
      // On a narrow stage, a step with more than one view says how Next view differs from Next.
      const touring = await page.locator('.view-controls').evaluate((v) => !(v as HTMLElement).hidden && (v as HTMLElement).style.visibility !== 'hidden');
      assert.equal(await page.locator('.foot .hint').textContent(), touring ? t.viewHelp : t.hintTouch, name);
      await page.close();
    }
    // Source notes name the return control when the story's segments are hidden;
    // a source note with several views still explains its available Next view control.
    const phone = await touch.newPage();
    try {
      const t = chromeFor('en');
      await visitReader(phone, `${embed}/mr-cache.html?request=hit&step=request`);
      assert.equal(await phone.locator('.foot .hint').textContent(), t.backToStory, 'a source note with one view');
      assert.equal(await phone.locator('.step-bar').isVisible(), false, 'source notes hide the teaching-path segments');
      assert.equal(await phone.getByRole('button', { name: t.backToStory, exact: true }).isVisible(), true, 'the named return control is available');
      await visitReader(phone, `${embed}/mr-cache.html?request=hit&step=after`);
      assert.equal(await phone.locator('.foot .hint').textContent(), t.viewHelp, 'a step with three views');
      assert.equal(await phone.getByRole('button', { name: 'Next view', exact: true }).getAttribute('aria-describedby'),
        await phone.locator('.foot .hint').getAttribute('id'), 'Next view is described by the hint');
    } finally { await phone.close(); }
    // Framed at 390 px, with the way out: the hint wraps between them, inside the footer's row.
    hostBody = `<!doctype html><style>body{margin:0}</style><iframe title="t" src="${embed}/quotient-familial.html" style="width:390px;height:900px;border:0"></iframe>`;
    const host390 = await browser.newPage({ viewport: { width: 390, height: 900 }, reducedMotion: 'reduce' });
    try {
      await host390.goto(host);
      const frame = await readyFrame(host390, 'quotient-familial');
      const row = await frame.evaluate(() => {
        const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
        const foot = box('.foot'), mark = box('.foot .mark'), hint = box('.foot .hint'), open = box('.foot .open');
        return { inside: [mark, hint, open].every((b) => b.left >= foot.left && b.right <= foot.right && b.top >= foot.top && b.bottom <= foot.bottom), order: mark.right <= hint.left && hint.right <= open.left, lines: Math.round(hint.height / 18) };
      });
      assert.deepEqual({ ...row, lines: undefined }, { inside: true, order: true, lines: undefined }, JSON.stringify(row));
      assert.ok(row.lines >= 2, `the hint wraps: ${JSON.stringify(row)}`);
    } finally { await host390.close(); }
    // At 360 px and under the keys-or-taps hint may go; the mark and the way out stay. The words
    // on Next view stay, on a step that has more than one view.
    await fine.setViewportSize({ width: 340, height: 700 });
    await visitReader(fine, `${embed}/mr-cache.html?request=hit&step=request`);
    assert.equal(await fine.locator('.foot .hint').isVisible(), false);
    await visitReader(fine, `${embed}/mr-cache.html?request=hit&step=after`);
    assert.equal(await fine.locator('.foot .hint').isVisible(), true);
    assert.equal(await fine.locator('.foot .hint').textContent(), chromeFor('en').viewHelp);
  } finally {
    await fine.close();
    await touch.close();
  }
});
// player-guidance G7: the changes row, the hint and the thumbnails follow the page's direction.
test('right to left: the changes row reads from the right and the footer hint sits between the mark and the way out', options, async () => {
  hostBody = `<!doctype html><style>body{margin:0}</style><iframe title="t" src="${embed}/mr-cache.html?request=hit&step=before" style="width:1280px;height:900px;border:0"></iframe>`;
  await readerPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' }, undefined, async page => {
    await page.goto(host);
    const frame = await readyFrame(page, 'mr-cache');
    const seen = await frame.evaluate(() => {
      document.documentElement.setAttribute('dir', 'rtl');
      const box = (e: Element) => e.getBoundingClientRect();
      const label = box(document.querySelector('.changes > span')!), change = box(document.querySelector('.changes .change')!);
      const mark = box(document.querySelector('.foot .mark')!), hint = box(document.querySelector('.foot .hint')!), open = box(document.querySelector('.foot .open')!);
      return { changes: label.left > change.right, hint: mark.left >= hint.right && hint.left >= open.right };
    });
    assert.deepEqual(seen, { changes: true, hint: true });
  });
});
// player-guidance G2: after the last step, Start again, and for a scene with settings, its next scenario.
const endOf = (page: Page) =>
  page.evaluate(() => {
    const next = document.querySelector<HTMLButtonElement>('.stepper .primary')!,
      tries = [...document.querySelectorAll<HTMLButtonElement>('.player .button.try')];
    return {
      name: next.getAttribute('aria-label'),
      text: next.querySelector('span')!.textContent,
      disabled: next.disabled,
      // The Try button follows Next straight away, in the row and in the Tab order.
      tryScenario: tries.filter((b) => !b.hidden).map((b) => [b.textContent, b.previousElementSibling === next]),
      // A hidden Try is not painted, so it takes no room and no Tab stop (a rule that sets its display must not override [hidden]).
      hiddenPainted: tries.filter((b) => b.hidden && b.getClientRects().length > 0).length,
      step: new URL(location.href).searchParams.get('step'),
      request: new URL(location.href).searchParams.get('request'),
    };
  });
readerTest('one-scenario and French endings retain their localized Start again and Try controls', { viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' }, () => `${embed}/playback-probe.html`, async page => {
    // A scene with one scenario (the playback probe has no settings; exgit has two): Start again, and no scenario button at all.
    await page.locator('.step-bar button').last().click();
    await page.waitForFunction(() => document.querySelector('.stepper .primary')?.getAttribute('aria-label') === 'Start again from step 1');
    assert.equal(await page.locator('.player .button.try').count(), 0);
    // French: Recommencer, and Essayer « 2 » for quotient-familial's first setting.
    await visitReader(page, `${embed}/quotient-familial.html?step=revenus-2025`);
    const fr = await endOf(page);
    assert.deepEqual([fr.name, fr.text, fr.tryScenario, fr.hiddenPainted], ['Recommencer à l’étape 1', 'Recommencer', [['Essayer «\u202f2\u202f»', true]], 0]);
    });
test('the last step while it plays: Next still reads Next and rests the step; the face changes only at rest', options, async () => {
  await readerPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference' }, undefined, async page => {
    await page.addInitScript(() => {
      (window as unknown as { __rests: string[] }).__rests = [];
      document.addEventListener('rayner:step', (e) => (window as unknown as { __rests: string[] }).__rests.push((e as CustomEvent).detail.step));
    });
    await visitReader(page, `${embed}/mr-cache.html?step=after`);
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: 'Next step', exact: true }).click();
    // Playing the last step: busy, and Next is still Next, enabled.
    await page.waitForFunction(() => document.querySelector('.stage')!.getAttribute('aria-busy') === 'true');
    const playing = await endOf(page);
    assert.deepEqual([playing.name, playing.disabled, playing.tryScenario, playing.hiddenPainted], ['Next step', false, [], 0]);
    await page.getByRole('button', { name: 'Next step', exact: true }).click();
    await page.waitForFunction(() => (window as unknown as { __rests: string[] }).__rests.at(-1) === 'request');
    assert.equal(await page.locator('.stage').getAttribute('aria-busy'), null);
    const rested = await endOf(page);
    assert.deepEqual([rested.name, rested.step, rested.tryScenario, rested.hiddenPainted], ['Start again from step 1', 'request', [['Try ‘Cache miss’', true]], 0]);
  });
});
// player-redesign R3: the step bar. One segment per step, the current one filling as it plays.
/** The step bar as the reader's tools see it: each segment's step, state, Tab stop, name and fill. */
const stepBarOf = (page: Page) =>
  page.locator('.step-bar button').evaluateAll((bs) =>
    bs.map((b) => ({
      step: b.getAttribute('data-step'),
      state: b.getAttribute('data-state'),
      current: b.getAttribute('aria-current') === 'step',
      tab: (b as HTMLElement).tabIndex,
      label: b.getAttribute('aria-label'),
      title: b.getAttribute('title'),
      progress: getComputedStyle(b).getPropertyValue('--progress').trim(),
    })),
  );






test('the current segment fills while a step plays and is full when it rests', options, async () => {
  await readerContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference' }, async context => {

    await context.addInitScript(() => {
      const w = window as unknown as { __fills: Array<string | 'settled'> };
      w.__fills = [];
      document.addEventListener('rayner:step', () => w.__fills.push('settled'));
      new MutationObserver((records) => {
        for (const r of records) {
          const b = r.target as HTMLElement;
          if (b.matches?.('.step-bar button[data-step="step-1"]')) w.__fills.push(getComputedStyle(b).getPropertyValue('--progress').trim());
        }
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ['style'] });
    });
    const { page, errors } = await counted(context, `${embed}/playback-probe.html?step=step-0`);
    await quiet(page);
    const fills = () => page.evaluate(() => (window as unknown as { __fills: Array<string | 'settled'> }).__fills);
    const before = (await fills()).length;
    await page.getByRole('button', { name: 'Next step', exact: true }).click();
    await page.waitForFunction(() => (window as unknown as { __last: { step: string } | null }).__last?.step === 'step-1', undefined, { timeout: 30_000 });
    await quiet(page);
    const seen = (await fills()).slice(before),
      settled = seen.indexOf('settled');
    assert.ok(settled > 0, `the step settled after fills: ${JSON.stringify(seen)}`);
    const playing = seen.slice(0, settled).map(Number);
    assert.ok(playing.some((v) => v > 0 && v < 1), `a fill strictly between 0 and 1 before the step rested: ${JSON.stringify(seen)}`);
    assert.ok(playing.every((v, i) => i === 0 || v >= playing[i - 1]!), `the fill only grows while the step plays: ${JSON.stringify(playing)}`);
    assert.equal((await stepBarOf(page))[1]!.progress, '1', 'full once the step rests');
    assert.deepEqual(errors, []);
  });
});

readerTest('reduced motion fills the segment at once', { viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' }, () => `${embed}/mr-cache.html?step=reader-request&request=hit`, async page => {
    // Read in the same task as the press: nothing has had a frame to animate.
    const now = await page.evaluate(() => {
      document.querySelector<HTMLButtonElement>('button[aria-label="Next step"]')!.click();
      const current = document.querySelector<HTMLElement>('.step-bar [aria-current=step]')!;
      return { step: current.dataset.step, progress: getComputedStyle(current).getPropertyValue('--progress').trim(), transition: getComputedStyle(current.querySelector('.fill')!).transitionDuration };
    });
    assert.deepEqual(now, { step: 'reader-outcome', progress: '1', transition: '0s' });
    });

test('arrow keys inside the step bar move the step and the focus', options, async () => {
  const p = projects.get('references')!,
    list = teachingSpecs(p, resolveSettings(p.Scene, {case: 'one'}));
  await readerPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' }, `${embed}/references.html?case=one`, async page => {
    const focused = () =>
      page.evaluate(() => {
        const a = document.activeElement as HTMLElement | null;
        return { step: a?.closest('.step-bar') ? a.dataset.step : null, current: document.querySelector('.step-bar [aria-current=step]') === a, url: new URL(location.href).searchParams.get('step') };
      });
    await page.locator('.step-bar [aria-current=step]').focus();
    for (const [key, i] of [['ArrowRight', 1], ['ArrowRight', 1], ['ArrowLeft', 0], ['End', 1], ['Home', 0], ['ArrowLeft', 0]] as const) {
      await page.keyboard.press(key);
      await page.waitForFunction((step) => document.querySelector('[aria-current=step]')?.getAttribute('data-step') === step, list[i]!.step);
      assert.deepEqual(await focused(), { step: list[i]!.step, current: true, url: list[i]!.step }, `${key} → step ${i + 1}`);
    }
    // One Tab stop in the bar: the current segment.
    assert.equal(await page.locator('.step-bar button[tabindex="0"]').count(), 1);
    });
});

test('pressing the current segment while a step plays rests the picture', options, async () => {
  const step = playbackProbe.scenarios[0]!.trace.steps[1]!,
    motion = (step.hold ?? step.t1) - step.t0;
  assert.equal(step.step, 'step-1');
  await readerContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference' }, async context => {

    const { page, errors } = await counted(context, `${embed}/playback-probe.html?step=step-0`);
    await quiet(page);
    await page.getByRole('button', { name: 'Next step', exact: true }).click();
    // Early in the step's motion, press its segment.
    const pressed = await page.evaluate(
      () =>
        new Promise<{ progress: number; settles: number; at: number }>((resolve, reject) => {
          const w = window as unknown as { __settles: number };
          const end = performance.now() + 10_000;
          const look = () => {
            const b = document.querySelector<HTMLButtonElement>('.step-bar [aria-current=step]')!,
              progress = Number(getComputedStyle(b).getPropertyValue('--progress'));
            if (b.dataset.step === 'step-1' && progress > 0 && progress < 0.5) {
              const settles = w.__settles;
              b.click();
              resolve({ progress, settles, at: performance.now() });
            } else if (performance.now() > end) reject(new Error(`never saw the fill mid-step: ${progress}`));
            else requestAnimationFrame(look);
          };
          look();
        }),
    );
    const rested = await page.evaluate(
      ({ settles }) =>
        new Promise<number>((resolve) => {
          const w = window as unknown as { __settles: number };
          const look = () => (w.__settles > settles ? resolve(performance.now()) : requestAnimationFrame(look));
          look();
        }),
      pressed,
    );
    const remaining = (1 - pressed.progress) * motion * 1000;
    assert.ok(rested - pressed.at < remaining, `rested ${Math.round(rested - pressed.at)} ms after the press, before the ${Math.round(remaining)} ms of motion left`);
    assert.equal(await page.evaluate(() => (window as unknown as { __last: { step: string } }).__last.step), 'step-1');
    assert.equal((await stepBarOf(page))[1]!.progress, '1', 'full once rested');
    await quiet(page);
    // Pressing the current segment at rest does nothing.
    const settles = await page.evaluate(() => (window as unknown as { __settles: number }).__settles);
    await page.locator('.step-bar [aria-current=step]').click();
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => (window as unknown as { __settles: number }).__settles), settles, 'a press at rest changes nothing');
    const link = await counted(context, `${embed}/playback-probe.html?step=step-1`);
    assert.equal(await stagePicture(page), await stagePicture(link.page), 'the rested picture is the link\'s picture');
    assert.deepEqual([...errors, ...link.errors], []);
  });
});

// player-redesign R5, R6, R10: the rail beside the card, the tools beside Next, both following the page's direction.
test('the rail is a pane beside the card when wide and a closed details row inside the card, under the words, when narrow', options, async () => {
  const p = projects.get('mr-cache')!,
    list = teachingSpecs(p, resolveSettings(p.Scene, { request: 'hit' }));
  assert.ok(list.every((s) => s.line), "mr-cache's teaching steps each have a line");
  const rail = (page: Page) =>
    page.evaluate(() => {
      const rail = document.querySelector<HTMLElement>('.rail')!,
        r = rail.getBoundingClientRect(),
        c = document.querySelector('.player')!.getBoundingClientRect();
      return {
        tag: rail.tagName,
        rails: document.querySelectorAll('.rail').length,
        heading: rail.querySelector('h2')?.textContent ?? null,
        summary: rail.querySelector('summary')?.textContent ?? null,
        open: (rail as HTMLDetailsElement).open ?? null,
        holdsList: !!rail.querySelector(':scope > ol.steps, :scope > .rail-body > ol.steps'),
        afterWords: rail.parentElement === document.querySelector('.player') && rail.previousElementSibling?.matches('.words, .notice') === true,
        box: { left: r.left, right: r.right, top: r.top },
        card: { left: c.left, right: c.right, top: c.top, bottom: c.bottom },
      };
    });
  for (const [width, height] of [[1280, 800], [1440, 900]] as const) {
    await readerPage({ viewport: { width, height }, reducedMotion: 'reduce' }, `${embed}/mr-cache.html?request=hit`, async page => {
      const seen = await rail(page);
      const where = `at ${width}×${height}`;
      assert.deepEqual([seen.tag, seen.rails, seen.heading, seen.holdsList], ['ASIDE', 1, 'Steps', true], where);
      assert.equal(await page.locator('.steps button').count(), stepsOf(p, {request: 'hit'}).length, `${where}: every source step remains available`);
      assert.equal(await page.locator('details.supporting').evaluate((d) => (d as HTMLDetailsElement).open), false, `${where}: source details start closed`);
      assert.ok(seen.box.left >= seen.card.right, `${where}: the rail is beside the card ${JSON.stringify(seen)}`);
      assert.ok(Math.abs(seen.box.top - seen.card.top) <= 2, `${where}: the rail's top is the card's ${JSON.stringify(seen)}`);
      // A reached step shows its title and its line; a step not yet reached shows only its number,
      // so a later title cannot answer an earlier question. None is bold, current or not.
      const items = () => page.locator('.steps:not(.supporting-steps) button').evaluateAll((bs) =>
        bs.map((b) => ({
          title: b.querySelector('.title')?.textContent,
          line: b.querySelector('.line')?.textContent,
          shown: (b.querySelector('.line') as HTMLElement | null)?.offsetParent != null,
          weight: getComputedStyle(b.querySelector('.title')!).fontWeight,
        })),
      );
      const expected = (reached: number) =>
        list.map((s, i) => (i < reached ? { title: s.title, line: s.line, shown: true, weight: '400' } : { title: `Step ${i + 1}`, line: s.line, shown: false, weight: '400' }));
      assert.deepEqual(list.map(s => s.step), ['reader-request', 'reader-outcome', 'cached-null']);
      assert.deepEqual(await items(), expected(1), `${where}: only the first step is named at load`);
      const segment = (i: number) => page.locator('.step-bar button').nth(i).evaluate((b) => [b.getAttribute('title'), b.getAttribute('aria-label')]);
      assert.deepEqual(await segment(1), ['Step 2', 'Step 2 of 3'], `${where}: the unreached segment does not name its step`);
      // Changing step moves neither the page nor the card.
      const place = () => page.evaluate(() => [scrollY, document.querySelector('.player')!.getBoundingClientRect().top, document.querySelector('.rail')!.getBoundingClientRect().top]);
      const before = await place();
      for (const i of [1, 0]) {
        await page.locator('.steps:not(.supporting-steps) button').nth(i).click();
        await page.waitForFunction((step) => document.querySelector('.steps [aria-current=step]')?.getAttribute('data-step') === step, list[i]!.step);
        assert.deepEqual(await place(), before, `${where}: step ${i + 1} kept the page and the card in place`);
        assert.equal(await page.locator('.steps [aria-current=step]').getAttribute('data-state'), 'current');
      }
      await page.getByRole('button', { name: 'Next step', exact: true }).click();
      await page.waitForFunction((step) => document.querySelector('.steps [aria-current=step]')?.getAttribute('data-step') === step, list[1]!.step);
      assert.deepEqual(await place(), before, `${where}: Next kept the page and the card in place`);
      // Reaching a step names it, and going back keeps it named.
      assert.deepEqual(await items(), expected(2), `${where}: only the two reached steps are named`);
      assert.deepEqual(await segment(1), [list[1]!.title, `Step 2 of 3: ${list[1]!.title}`], `${where}: the reached segment names its step`);
      assert.deepEqual(await segment(2), ['Step 3', 'Step 3 of 3'], `${where}: the null case stays hidden until reached`);
      await page.getByRole('button', { name: 'Next step', exact: true }).click();
      await page.waitForFunction(() => document.querySelector('.steps [aria-current=step]')?.getAttribute('data-step') === 'cached-null');
      assert.deepEqual(await items(), expected(3), `${where}: the null case is now named too`);
      assert.deepEqual(await segment(2), [list[2]!.title, `Step 3 of 3: ${list[2]!.title}`]);
    });
  }
  for (const [width, height] of [[390, 844], [768, 1024]] as const) {
    await readerPage({ viewport: { width, height }, reducedMotion: 'reduce' }, `${embed}/mr-cache.html?request=hit`, async page => {
      const seen = await rail(page);
      const where = `at ${width}×${height}`;
      assert.deepEqual([seen.tag, seen.rails, seen.summary, seen.open, seen.holdsList], ['DETAILS', 1, 'All 3 steps', false, true], where);
      // player-tile T2: a row of the card, under the words.
      assert.ok(seen.afterWords && seen.box.top < seen.card.bottom, `${where}: the rail is a row in the card, under the words ${JSON.stringify(seen)}`);
      assert.equal(await page.locator('.steps:not(.supporting-steps) button').count(), list.length, `${where}: the list is in the page`);
      await page.locator('details.rail > summary').click();
      await page.locator('.steps:not(.supporting-steps) button').nth(1).click();
      await page.waitForFunction((step) => document.querySelector('[aria-current=step]')?.getAttribute('data-step') === step, list[1]!.step);
      assert.equal(await page.locator('.caption').innerText(), list[1]!.caption, where);
      // The nested source disclosure is a real reader path on phones too.
      await page.locator('details.supporting > summary').click();
      await page.locator('.supporting-steps button[data-step=before]').click();
      await page.waitForFunction(() => new URL(location.href).searchParams.get('step') === 'before');
      assert.equal(await page.locator('.step-bar').isVisible(), false, `${where}: source details do not impersonate the main path`);
      assert.equal(await page.locator('.supporting-steps [aria-current=step]').getAttribute('data-step'), 'before');
      const touring = await page.locator('.view-controls').evaluate((v) => !(v as HTMLElement).hidden && (v as HTMLElement).style.visibility !== 'hidden');
      assert.equal(await page.locator('.foot .hint').textContent(), touring ? chromeFor('en').viewHelp : chromeFor('en').backToStory, `${where}: guidance names an available control`);
    });
  }
  // Across the width the rail moves between the two, keeping the one list.
  await readerPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' }, `${embed}/mr-cache.html?request=hit&step=${list[1]!.step}`, async page => {
    const list0 = await page.locator('.steps:not(.supporting-steps)').elementHandle();
    await page.setViewportSize({ width: 600, height: 800 });
    await page.waitForFunction(() => document.querySelector('.rail')?.tagName === 'DETAILS');
    assert.equal(await page.evaluate((ol) => ol!.isConnected && ol!.parentElement!.tagName, list0), 'DETAILS');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForFunction(() => document.querySelector('.rail')?.tagName === 'ASIDE');
    assert.equal(await page.locator('.steps [aria-current=step]').getAttribute('data-step'), list[1]!.step);
    });
});

// player-tile T2: one tile holds everything the page shows.
test('one tile: the border is on .layout.tile alone, the rail pane runs its height, and the steps and sources rows are in the card', options, async () => {
  for (const [width, height] of [[1280, 800], [1440, 900], [390, 844], [768, 1024]] as const) {
    await readerPage({ viewport: { width, height }, reducedMotion: 'reduce' }, `${embed}/mr-cache.html?request=hit`, async page => {
      const seen = await page.evaluate(() => {
        const tile = document.querySelector<HTMLElement>('.layout')!,
          player = document.querySelector<HTMLElement>('.player')!,
          rail = document.querySelector<HTMLElement>('aside.rail'),
          shadowed = [...document.querySelectorAll<HTMLElement>('#content *')].filter((e) => getComputedStyle(e).boxShadow !== 'none' && !e.closest('.segments, .stage, .overview, .button'));
        return {
          tileClass: tile.className,
          tileShadow: getComputedStyle(tile).boxShadow !== 'none',
          tileRadius: getComputedStyle(tile).borderTopLeftRadius,
          playerShadow: getComputedStyle(player).boxShadow,
          shadowed: shadowed.map((e) => e.className),
          outside: [...document.getElementById('content')!.children].map((e) => e.className),
          tileHeight: tile.getBoundingClientRect().height,
          railHeight: rail?.getBoundingClientRect().height ?? null,
          railRule: rail ? getComputedStyle(rail).borderInlineStartWidth : null,
          rows: [...player.children].filter((e) => e.matches('.words, details.rail, details.sources')).map((e) => e.className),
        };
      });
      const where = `at ${width}×${height}`;
      assert.deepEqual([seen.tileClass, seen.tileShadow, seen.tileRadius, seen.playerShadow], ['layout tile', true, '12px', 'none'], where);
      assert.deepEqual(seen.shadowed, ['layout tile'], `${where}: one element carries the tile's edge`);
      assert.deepEqual(seen.outside, ['layout tile'], `${where}: #content holds the tile and nothing else`);
      if (width >= 1100) {
        assert.equal(seen.railHeight, seen.tileHeight, `${where}: the rail's rule runs the tile's height`);
        assert.equal(seen.railRule, '1px', where);
        assert.deepEqual(seen.rows, ['words', 'sources'], where);
      } else {
        assert.equal(seen.railHeight, null, where);
        assert.deepEqual(seen.rows, ['words', 'rail', 'sources'], `${where}: the steps row, then the sources row, under the words`);
      }
    });
  }
});

test('view tools share Next\'s row when wide and follow the explanation on phones', options, async () => {
  for (const [width, height] of [[1280, 800], [390, 844]] as const) {
    await readerPage({ viewport: { width, height }, reducedMotion: 'reduce' }, `${embed}/mr-cache.html?step=after&request=hit`, async page => {
      const v = await boxesOf(page, { next: 'button[aria-label="Next step"]', tools: '.tools', caption: '.caption' });
      const { next, tools } = v.boxes, where = `at ${width}×${height}`;
      assert.equal(await page.locator('.tools').getAttribute('role'), 'group');
      assert.equal(await page.locator('.tools').getAttribute('aria-label'), 'View tools');
      if (width >= 1280) {
        assert.ok(tools.top < next.bottom && tools.bottom > next.top, `${where}: the tools share Next's row ${JSON.stringify(v.boxes)}`);
        assert.ok(tools.left >= next.right, `${where}: the tools follow Next ${JSON.stringify(v.boxes)}`);
      } else {
        assert.ok(tools.top >= v.boxes.caption.bottom, `${where}: secondary tools follow the caption ${JSON.stringify(v.boxes)}`);
        // Every control in the row, except the step bar's thin segments, is at least 44 px each way.
        const small = await page.locator('.stepper > button:not([hidden]), .tools > button:not([hidden])').evaluateAll((bs) =>
          bs.map((b) => [b.getAttribute('aria-label'), b.getBoundingClientRect().width, b.getBoundingClientRect().height] as const).filter(([, w, h]) => w < 44 || h < 44),
        );
        assert.deepEqual(small, [], where);
        await page.getByRole('button', {name:'Zoom in',exact:true}).focus();
        for (const target of [1280,390]) {
          await page.setViewportSize({width:target,height:844});
          await page.locator(target>640?'.stepper .tools':'.words .tools').waitFor();
          assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('aria-label')),'Zoom in');
        }
      }
    });
  }
});

test('right to left: the step bar fills from the right, the rail sits on the left, and the footer\'s mark is on the right with the way out on the left', options, async () => {
  // No catalog page sets dir="rtl" (a right-to-left lettered page keeps its controls as they are),
  // so this sets it on mr-cache to check the logical properties the stepper row and rail use.
  await readerPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' }, `${embed}/mr-cache.html?request=hit&step=reader-request`, async page => {
    const seen = await page.evaluate(() => {
      document.documentElement.setAttribute('dir', 'rtl');
      const b = document.querySelector<HTMLElement>('.step-bar [aria-current=step]')!;
      b.style.setProperty('--progress', '0.5');
      const box = b.getBoundingClientRect(),
        fill = b.querySelector('.fill')!.getBoundingClientRect(),
        rail = document.querySelector('.rail')!.getBoundingClientRect(),
        card = document.querySelector('.player')!.getBoundingClientRect(),
        prev = document.querySelector('button[aria-label="Previous step"]')!.getBoundingClientRect(),
        next = document.querySelector('button[aria-label="Next step"]')!.getBoundingClientRect();
      return { box: [box.left, box.right], fill: [fill.left, fill.right], rail: rail.right, card: card.left, prev: prev.left, next: next.right };
    });
    assert.ok(Math.abs(seen.fill[1]! - seen.box[1]!) <= 1 && seen.fill[0]! > seen.box[0]! + 1, `the fill grows from the right: ${JSON.stringify(seen)}`);
    assert.ok(seen.rail <= seen.card, `the rail is on the card's left: ${JSON.stringify(seen)}`);
    assert.ok(seen.prev > seen.next, `Previous is right of Next: ${JSON.stringify(seen)}`);
    });
  // player-tile T9: in a frame, the footer's mark is at the inline start (the right) and the way out at the end (the left).
  hostBody = `<!doctype html><style>body{margin:0}</style><iframe title="t" src="${embed}/mr-cache.html?request=hit" style="width:1280px;height:800px;border:0"></iframe>`;
  const host2 = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  try {
    await host2.goto(host);
    const frame = await readyFrame(host2, 'mr-cache');
    const seen = await frame.evaluate(() => {
      document.documentElement.setAttribute('dir', 'rtl');
      const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      return { foot: [box('.foot').left, box('.foot').right], mark: [box('.foot .mark').left, box('.foot .mark').right], open: [box('.foot .open').left, box('.foot .open').right], rail: box('.rail').right, card: box('.player').left };
    });
    assert.ok(seen.mark[1]! > seen.open[1]! && seen.foot[1]! - seen.mark[1]! < 24 && seen.open[0]! - seen.foot[0]! < 24, `the mark at the right, the way out at the left: ${JSON.stringify(seen)}`);
    assert.ok(seen.rail <= seen.card, `the rail on the left: ${JSON.stringify(seen)}`);
  } finally { await host2.close(); }
});
async function readyFrame(page: Page, scene: string): Promise<Frame> {
  await page.waitForFunction(() => document.querySelectorAll('iframe').length > 0);
  const matches = (f: Frame) => f.url().startsWith(embed + '/' + scene);
  const frame =
    page.frames().find(matches) ?? (await page.waitForEvent('framenavigated', { predicate: matches }));
  assert.ok(frame);
  await frame.waitForSelector('[data-ready=true]');
  return frame;
}
async function assertHeight(page: Page, id: string, frame: Frame) {
  const expected = await frame
    .locator('#content')
    .evaluate((r) => Math.ceil(r.getBoundingClientRect().height));
  await page.waitForFunction(
    ({ id, expected }) =>
      (document.querySelector(`#${id} iframe`) as HTMLIFrameElement)?.style.height === expected + 'px',
    { id, expected },
  );
  return expected;
}
async function deliver(page: Page, frame: Frame, height: number) {
  await page.evaluate((height) => {
    (window as unknown as { received: boolean }).received = false;
    window.addEventListener('message', function seen(event) {
      if (event.data?.height === height) {
        (window as unknown as { received: boolean }).received = true;
        window.removeEventListener('message', seen);
      }
    });
  }, height);
  await frame.evaluate(
    (height) => parent.postMessage({ type: 'rayner:resize', version: 1, height }, '*'),
    height,
  );
  await page.waitForFunction(() => (window as unknown as { received: boolean }).received);
}

test(
  'two real cross-origin embeds resize independently, grow, shrink and reject wrong-window messages',
  options,
  async () => {
    hostBody = `<!doctype html><style>body{margin:0;max-width:700px}</style>${loader('a', 'mr-cache')}${loader('b', 'oauth-pkce')}`;
    await readerPage({}, undefined, async page => {
      await page.goto(host);
      const a = await readyFrame(page, 'mr-cache'),
        b = await readyFrame(page, 'oauth-pkce');
      const ah = await assertHeight(page, 'a', a),
        bh = await assertHeight(page, 'b', b);
      // player-tile T3: the loader adds the iframe and nothing else; the way out is the page's footer.
      assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#a > *, #b > *')].map((e) => e.tagName)), ['IFRAME', 'IFRAME']);
      assert.equal(await page.locator('a').count(), 0, 'no link outside the frames');
      await a.locator('.sources > summary').click();
      const grown = await assertHeight(page, 'a', a);
      assert.ok(grown > ah);
      await assertHeight(page, 'b', b);
      await a.locator('.sources > summary').click();
      assert.equal(await assertHeight(page, 'a', a), ah);
      // Same origin, wrong window: a's valid message must never resize b.
      await deliver(page, a, 7777);
      assert.equal(
        await page.locator('#b iframe').evaluate((el) => (el as HTMLIFrameElement).style.height),
        bh + 'px',
      );
      // Restore a through a genuine content change.
      await a.locator('.sources > summary').click();
      await assertHeight(page, 'a', a);
      // Correct WindowProxy after navigation, wrong origin: origin check remains necessary.
      await page.route('http://localhost:43219/**', (r) =>
        r.fulfill({ contentType: 'text/html', body: '<!doctype html><p>Other origin</p>' }),
      );
      await b.goto('http://localhost:43219/forger');
      await deliver(page, b, 8888);
      assert.equal(
        await page.locator('#b iframe').evaluate((el) => (el as HTMLIFrameElement).style.height),
        bh + 'px',
      );
  });
  },
);
// player-tile T3: the loader mounts an iframe and nothing else, and dispose() takes it away with its listener.
test('the loader appends only the iframe, and dispose() removes the iframe and its message listener', options, async () => {
  hostBody = `<!doctype html><div id="t"></div><script src="${embed}/loader.js"></script>`;
  await readerPage({}, undefined, async page => {
    await page.goto(host);
    await page.evaluate(() => {
      const w = window as unknown as { __listeners: number };
      w.__listeners = 0;
      const add = window.addEventListener.bind(window), remove = window.removeEventListener.bind(window);
      window.addEventListener = ((type: string, ...rest: [EventListenerOrEventListenerObject, unknown?]) => { if (type === 'message') w.__listeners++; return add(type, ...(rest as [EventListenerOrEventListenerObject])); }) as typeof window.addEventListener;
      window.removeEventListener = ((type: string, ...rest: [EventListenerOrEventListenerObject, unknown?]) => { if (type === 'message') w.__listeners--; return remove(type, ...(rest as [EventListenerOrEventListenerObject])); }) as typeof window.removeEventListener;
    });
    await page.evaluate((src) => {
      const w = window as unknown as { __dispose: () => void; RaynerEmbed: { mountExplainer: (t: HTMLElement, s: string, o: object) => () => void } };
      w.__dispose = w.RaynerEmbed.mountExplainer(document.getElementById('t')!, src, { title: 'Cache' });
    }, `${embed}/mr-cache.html`);
    await readyFrame(page, 'mr-cache');
    assert.deepEqual(await page.evaluate(() => ({ children: [...document.getElementById('t')!.children].map((e) => e.tagName), links: document.querySelectorAll('a').length, listeners: (window as unknown as { __listeners: number }).__listeners })), { children: ['IFRAME'], links: 0, listeners: 1 });
    await page.evaluate(() => (window as unknown as { __dispose: () => void }).__dispose());
    assert.deepEqual(await page.evaluate(() => ({ children: document.getElementById('t')!.childNodes.length, links: document.querySelectorAll('a, iframe').length, listeners: (window as unknown as { __listeners: number }).__listeners })), { children: 0, links: 0, listeners: 0 });
    // player-guidance G4: goTo after dispose does nothing, and does not throw.
    assert.equal(await page.evaluate(() => (window as unknown as { __dispose: { goTo(step?: string): unknown } }).__dispose.goTo('request')), undefined);
  });
});
// player-guidance G4: the host page hears each settled step and can drive the player.
type Heard = { step: string; index: number; total: number; settings: Record<string, string> };
const heard = (page: Page) => page.evaluate(() => (window as unknown as { heard: { a: Heard[]; b: Heard[]; onStep: Heard[] } }).heard);
const stepOfFrame = (frame: Frame) => frame.evaluate(() => Object.fromEntries(new URL(location.href).searchParams));
test('two embeds: goTo on A moves only A, replacing its history entry; A\'s rayner:step reaches the host once per settled step with its index and total; B is unaffected', options, async () => {
  hostBody = `<!doctype html><style>body{margin:0;max-width:700px}</style><div id="a"></div><div id="b"></div><button id="go">Show a miss</button>
<script src="${embed}/loader.js"></script><script>
window.heard = { a: [], b: [], onStep: [] };
const a = RaynerEmbed.mountExplainer(document.getElementById('a'), ${JSON.stringify(embed + '/mr-cache.html')}, { title: 'A', onStep: (d) => heard.onStep.push(d) });
const b = RaynerEmbed.mountExplainer(document.getElementById('b'), ${JSON.stringify(embed + '/exgit.html')}, { title: 'B' });
// The event bubbles from each iframe.
document.getElementById('a').addEventListener('rayner:step', (e) => heard.a.push(e.detail));
document.getElementById('b').addEventListener('rayner:step', (e) => heard.b.push(e.detail));
document.getElementById('go').onclick = () => a.goTo('request', { request: 'miss' });
</script><iframe id="sibling" srcdoc="<p>A sibling at the host's origin</p>"></iframe>`;
  await readerPage({ reducedMotion: 'reduce' }, undefined, async page => {
    await page.goto(host);
    const a = await readyFrame(page, 'mr-cache'),
      b = await readyFrame(page, 'exgit');
    await page.waitForFunction(() => { const h = (window as unknown as { heard: { a: unknown[]; b: unknown[] } }).heard; return h.a.length >= 1 && h.b.length >= 1; });
    const exgit = stepsOf(projects.get('exgit')!, resolveSettings(projects.get('exgit')!.Scene));
    const cache = stepsOf(projects.get('mr-cache')!, {request: 'hit'});
    const first = await heard(page);
    assert.deepEqual(first.a, [{ step: 'reader-request', index: 0, total: cache.length, settings: { request: 'hit' } }]);
    assert.deepEqual(first.onStep, first.a, 'onStep hears what the event carries');
    assert.deepEqual(first.b, [{ step: exgit[0]!.step, index: 0, total: exgit.length, settings: { change: 'add' } }]);
    const before = await a.evaluate(() => history.length),
      bWas = await stepOfFrame(b);
    await page.locator('#go').click();
    await page.waitForFunction(() => (window as unknown as { heard: { a: unknown[] } }).heard.a.length >= 2);
    await a.waitForSelector('[data-ready=true]');
    await page.waitForTimeout(500);
    const after = await heard(page);
    assert.deepEqual(after.a, [...first.a, { step: 'request', index: cache.findIndex(s => s.step === 'request'), total: cache.length, settings: { request: 'miss' } }], 'once per settled step; indices address the complete raw trace');
    assert.deepEqual(after.onStep, after.a);
    assert.deepEqual(after.b, first.b, 'B heard nothing more');
    const moved = await stepOfFrame(a);
    assert.deepEqual([moved.step, moved.request], ['request', 'miss']);
    assert.equal(await a.locator('input[name=request]:checked').getAttribute('value'), 'miss');
    assert.equal(await a.evaluate(() => history.length), before, 'host-driven navigation replaces the history entry');
    assert.deepEqual(await stepOfFrame(b), bWas, 'B did not move');
    // From a window that is not the parent, at the parent's own origin: nothing.
    const sibling = page.frames().find((f) => f.url() === 'about:srcdoc')!;
    await sibling.evaluate(() => parent.document.querySelector<HTMLIFrameElement>('#a iframe')!.contentWindow!.postMessage({ type: 'rayner:goto', version: 1, step: 'before' }, '*'));
    await page.waitForTimeout(500);
    assert.equal((await stepOfFrame(a)).step, 'request', 'a sibling window cannot drive the player');
    assert.equal((await heard(page)).a.length, 2);
  });
});
test('a rayner:goto from another origin does nothing; a raw iframe without parentOrigin neither posts nor accepts messages', options, async () => {
  const goto = { type: 'rayner:goto', version: 1, step: 'request', settings: { request: 'miss' } };
  // The frame is told its parent is at `host`; the page that frames it is at another origin.
  const elsewhere = host.replace('127.0.0.1', 'localhost');
  hostBody = `<!doctype html><script>window.posts = []; addEventListener('message', (e) => posts.push(e.data));</script><iframe title="t" src="${embed}/mr-cache.html?parentOrigin=${encodeURIComponent(host)}" style="width:700px;height:900px;border:0"></iframe>`;
  for (const [origin, moves] of [[elsewhere, false], [host, true]] as const) {
    await readerPage({ reducedMotion: 'reduce' }, undefined, async page => {
      await page.goto(origin);
      const frame = await readyFrame(page, 'mr-cache');
      await page.evaluate(({ goto, embed }) => frames[0]!.postMessage(goto, embed), { goto, embed });
      if (moves) await frame.waitForFunction(() => new URL(location.href).searchParams.get('step') === 'request');
      else await page.waitForTimeout(600);
      assert.equal((await stepOfFrame(frame)).step, moves ? 'request' : 'reader-request', `the parent at ${origin}`);
      // The page posts its steps only to the parentOrigin it was given.
      const steps = (await page.evaluate(() => (window as unknown as { posts: { type?: string }[] }).posts)).filter((m) => m?.type === 'rayner:step');
      assert.equal(steps.length, moves ? 2 : 0, `step reports heard at ${origin}`);
  });
  }
  // A raw iframe, no parentOrigin: no message out on load or on Next, none taken in.
  hostBody = `<!doctype html><script>window.posts = []; addEventListener('message', (e) => posts.push(e.data));</script><iframe title="t" src="${embed}/mr-cache.html" style="width:700px;height:900px;border:0"></iframe>`;
  await readerPage({ reducedMotion: 'reduce' }, undefined, async page => {
    await page.goto(host);
    const frame = await readyFrame(page, 'mr-cache');
    await frame.locator('.stepper .primary').click();
    await frame.waitForFunction(() => new URL(location.href).searchParams.get('step') === 'reader-outcome');
    await page.evaluate(({ goto, embed }) => frames[0]!.postMessage(goto, embed), { goto, embed });
    await page.waitForTimeout(600);
    assert.equal((await stepOfFrame(frame)).step, 'reader-outcome', 'a raw iframe takes no goto');
    assert.deepEqual(await page.evaluate(() => (window as unknown as { posts: unknown[] }).posts), [], 'a raw iframe posts nothing');
  });
});
test('the script-tag loader dispatches rayner:step on its iframe, and the event bubbles to the host document', options, async () => {
  hostBody = `<!doctype html><script>window.tagSteps = []; document.addEventListener('rayner:step', (e) => tagSteps.push([e.target.tagName, e.target.parentElement.id, e.detail.step, e.detail.index, e.detail.total]));</script>${loader('a', 'mr-cache')}`;
  await readerPage({ reducedMotion: 'reduce' }, undefined, async page => {
    await page.goto(host);
    const frame = await readyFrame(page, 'mr-cache');
    await page.waitForFunction(() => (window as unknown as { tagSteps: unknown[] }).tagSteps.length >= 1);
    await frame.locator('.stepper .primary').click();
    await page.waitForFunction(() => (window as unknown as { tagSteps: unknown[] }).tagSteps.length >= 2);
    const total = stepsOf(projects.get('mr-cache')!, {request: 'hit'}).length;
    assert.deepEqual(await page.evaluate(() => (window as unknown as { tagSteps: unknown[] }).tagSteps), [['IFRAME', 'a', 'reader-request', 0, total], ['IFRAME', 'a', 'reader-outcome', 1, total]]);
  });
});
/** The colour of one screen pixel of `page`, read back from a screenshot (the host cannot read a cross-origin frame's pixels). */
async function pixelAt(page: Page, x: number, y: number): Promise<number[]> {
  const png = await page.screenshot({ clip: { x, y, width: 1, height: 1 } });
  return readerPage({},undefined,reader=>reader.evaluate(async (b64) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + b64;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = c.height = 1;
      const g = c.getContext('2d')!;
      g.drawImage(img, 0, 0);
      return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3);
    }, png.toString('base64')));
}
// player-tile T4: in a frame the page is the tile alone, on the host's background.
test('framed, the page draws only the tile: a transparent body, no padding, and the host\'s background at the tile\'s corner in light and dark device schemes', options, async () => {
  for (const colorScheme of ['light', 'dark'] as const) {
    hostBody = `<!doctype html><style>body{margin:0;padding:20px;background:rgb(251,248,243)}</style>${loader('a', 'mr-cache')}`;
    await readerContext({ viewport: { width: 1280, height: 800 }, colorScheme, reducedMotion: 'reduce' }, async context => {

      const page = await context.newPage();
      await page.goto(host);
      const frame = await readyFrame(page, 'mr-cache');
      await assertHeight(page, 'a', frame);
      const inside = await frame.evaluate(() => ({
        framed: document.documentElement.hasAttribute('data-framed'),
        theme: document.documentElement.dataset.theme,
        body: getComputedStyle(document.body).backgroundColor,
        padding: getComputedStyle(document.getElementById('content')!).padding,
        tile: (() => { const r = document.querySelector('.tile')!.getBoundingClientRect(); return [r.left, r.top, innerWidth - r.right]; })(),
      }));
      assert.deepEqual(inside, { framed: true, theme: 'light', body: 'rgba(0, 0, 0, 0)', padding: '0px', tile: [1, 1, 1] }, colorScheme);
      const box = (await page.locator('#a iframe').boundingBox())!;
      assert.deepEqual(await pixelAt(page, box.x + 2, box.y + 2), [251, 248, 243], `${colorScheme} device: the host's background at the tile's corner`);
      // And inside the corner's curve, the tile's own surface.
      assert.notDeepEqual(await pixelAt(page, box.x + 16, box.y + 16), [251, 248, 243], colorScheme);
  });
  }
  // Standalone, as before: the page's background and padding.
  await readerPage({ reducedMotion: 'reduce' }, `${embed}/mr-cache.html`, async page => {
    assert.deepEqual(await page.evaluate(() => ({
      framed: document.documentElement.hasAttribute('data-framed'),
      body: getComputedStyle(document.body).backgroundColor,
      padding: getComputedStyle(document.getElementById('content')!).padding,
    })), { framed: false, body: 'rgb(247, 247, 247)', padding: '24px 16px 48px' });
    });
});
test('the loader passes theme=light or theme=dark from the host page\'s computed colour scheme when the theme is auto, and the given theme otherwise', options, async () => {
  const cases = [
    { scheme: 'light', host: '', theme: '', want: 'light' },
    { scheme: 'dark', host: '', theme: '', want: 'light' },
    { scheme: 'dark', host: 'light dark', theme: '', want: 'dark' },
    { scheme: 'light', host: 'light dark', theme: '', want: 'light' },
    { scheme: 'light', host: 'dark', theme: '', want: 'dark' },
    { scheme: 'dark', host: 'light', theme: 'auto', want: 'light' },
    { scheme: 'light', host: '', theme: 'dark', want: 'dark' },
    { scheme: 'dark', host: 'dark', theme: 'light', want: 'light' },
  ] as const;
  for (const c of cases) {
    hostBody = `<!doctype html>${c.host ? `<style>:root{color-scheme:${c.host}}</style>` : ''}<div id="a"></div><script src="${embed}/loader.js" data-src="${embed}/mr-cache.html" data-target="a" data-title="t"${c.theme ? ` data-theme="${c.theme}"` : ''}></script>`;
    await readerContext({ colorScheme: c.scheme }, async context => {

      const page = await context.newPage();
      await page.goto(host);
      const src = new URL(await page.locator('#a iframe').getAttribute('src') ?? '');
      assert.equal(src.searchParams.get('theme'), c.want, JSON.stringify(c));
  });
  }
});
// player-tile T5: no catalog explainer changes style between scenarios, so this scene does.
const TWO_PAPERS = `import{Scene,Text}from'rayner';import { stage, settingsOf } from 'rayner/testing';
export default class TwoPapers extends Scene{static meta={id:'two-papers',title:'Two papers'};
static settings=[{id:'look',label:'Look',default:'cream',options:[{value:'cream',label:'Cream'},{value:'night',label:'Night'}]}];
async construct(){const s=stage(this,{style:settingsOf(this).look==='night'?'nord':'hand-drawn'});
await this.step('one',{caption:'A label.'});await s.present({ add: new Text('paper',{fontSize:0.4}), describe:'paper' });
await this.step('two',{caption:'Another.'});await s.present({ add: new Text('again',{fontSize:0.4}).moveTo([0,-1]), describe:'again' });}}`;
test('the neutral tile stays independent of the scenario palette, including before its script runs', options, async () => {
  const dir = join(folder, 'two-papers');
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'scene.ts'), TWO_PAPERS);
  await buildExplainer(await collectProject(dir, { write: false }), join(folder, 'two-papers.html'));
  const paper = (page: Page) => page.evaluate(() => ({
    player: getComputedStyle(document.querySelector('.player')!).getPropertyValue('--paper').trim(),
    tile: getComputedStyle(document.querySelector('.tile')!).backgroundColor,
  }));
  await readerPage({ reducedMotion: 'reduce' }, `${embed}/two-papers.html`, async page => {
    const first = await paper(page);
    assert.equal(first.player, '');
    assert.ok(['rgb(255, 255, 255)', 'color(srgb 1 1 1)'].includes(first.tile), first.tile);
    await page.locator('.scenario input[value=night]').check();
    await page.waitForFunction(() => !document.querySelector('#content.loading'));
    await page.waitForTimeout(300); // observe the settled chrome, beyond its background transition
    const second = await paper(page);
    assert.deepEqual(second, first, 'the neutral tile does not follow the paper');
    // A catalog page, too: mr-cache draws on hand-drawn's paper.
    await visitReader(page, `${embed}/mr-cache.html`);
    assert.deepEqual(await paper(page), first);
    });
  // Without the script, the shell also uses neutral chrome.
  await readerContext({ javaScriptEnabled: false }, async context => {

    const shell = await context.newPage();
    for (const [id, want] of [['two-papers', ''], ['exgit', '']] as const) {
      await shell.goto(`${embed}/${id}.html`);
      assert.equal((await paper(shell)).player, want, id);
    }
  });
});
// player-tile T6: the published height at 640 px is the height the loader gives the frame there.
test('known heights: mr-cache measures three heights above the floor, and the loader at 640 px settles the frame at heights["640"] within 2 px', options, async () => {
  const { measureEmbed, embedSizeProblems } = await import('../../tools/lib/explain-embed-size.ts');
  const size = await measureEmbed(browser, embed, 'mr-cache.html');
  assert.deepEqual(embedSizeProblems(size), [], JSON.stringify(size));
  // Natural captions can make a phone page shorter; the settled heights and loader agreement are the contract.
  // A different host on another origin, as a reader's would be.
  hostBody = `<!doctype html><style>body{margin:0}</style>${loader('a', 'mr-cache')}<p>After the embed.</p>`;
  await readerPage({ viewport: { width: 640, height: 800 }, reducedMotion: 'reduce' }, undefined, async page => {
    await page.goto(host);
    const frame = await readyFrame(page, 'mr-cache');
    const settled = await assertHeight(page, 'a', frame);
    assert.ok(Math.abs(settled - size.heights['640']) <= 2, `settled at ${settled}, published ${size.heights['640']}`);
  });
});
// The rest of URL cases, step fallback, history, copy link and reduced motion is the player
// model's (below), including the fixed fallback run.
test('?theme=dark, light and auto (following the reader\'s colour scheme) set the page colours', options, async () => {
  await readerContext({ colorScheme: 'dark' }, async context => {
  const page = await context.newPage();

    const background = async (theme: string) => {
      await visitReader(page, `${embed}/oauth-pkce.html?theme=${theme}`);
      return {
        theme: await page.locator('html').getAttribute('data-theme'),
        background: await page.locator('body').evaluate((b) => getComputedStyle(b).backgroundColor),
      };
    };
    assert.deepEqual(await background('dark'), { theme: 'dark', background: 'rgb(20, 20, 20)' });
    assert.deepEqual(await background('light'), { theme: 'light', background: 'rgb(247, 247, 247)' });
    assert.deepEqual(await background('auto'), { theme: 'auto', background: 'rgb(20, 20, 20)' });
  });
});
// site:export --origin gives each step of the default scenario a share page, <path>/<id>/<step>, and
// marks the player; Copy link then gives that page, whose link preview is the step. Any other scenario,
// a step whose name is not path-safe, or a page published without share pages copies ?step=.
test('Copy link gives the step\'s share page when site:export published one, else the player URL', options, async () => {
  const site = join(folder, 'site');
  await mkdir(site, { recursive: true });
  // As site:export --origin publishes a page: publishedPage, from the steps demos:build lists.
  const publish = async (id: string, from: string, steps: string[]) => {
    const manifest = { id, title: id, lang: 'en', cover: steps[0]!, steps: steps.map((step) => ({ step, title: step, caption: '', picture: '' })) };
    await writeFile(join(site, id + '.html'), publishedPage(await readFile(from + '.html', 'utf8'), manifest, 'https://example.org', '/projects/rayner'));
    await copyFile(from + '.html.headers.json', join(site, id + '.html.headers.json'));
  };
  await publish('mr-cache', join(folder, 'mr-cache'), ['before', 'diff', 'after', 'request']);
  await publish('restricted-cache', join(folder, 'mr-cache'), ['reader-request', 'reader-outcome']);
  // A scene whose second step has a name no share page can have.
  const odd = join(folder, 'odd-steps');
  await mkdir(odd, { recursive: true });
  await writeFile(
    join(odd, 'scene.ts'),
    `import{Scene,Text,FadeIn}from'rayner';export default class Odd extends Scene{static meta={title:'Odd steps'};async construct(){` +
      `await this.step('one',{title:'One',caption:'A word.'});await this.play(new FadeIn(new Text('one')));` +
      `await this.step('two words',{title:'Two',caption:'Two words.'});await this.play(new FadeIn(new Text('two').moveTo([0,-2])));}}`,
  );
  await buildExplainer(await collectProject(odd, { write: false }), join(folder, 'odd-steps.html'));
  await publish('odd-steps', join(folder, 'odd-steps'), ['one']);
  await readerContext({ permissions: ['clipboard-read', 'clipboard-write'], reducedMotion: 'reduce' }, async context => {
  const page = await context.newPage();
  const copied = async () => {
    await page.evaluate(() => {
      document.querySelector('.notice')!.textContent = '';
      return navigator.clipboard.writeText('');
    });
    await page.locator('button[aria-label="Copy link"]').click();
    await page.waitForFunction(() => document.querySelector('.notice')?.textContent === 'Link copied.');
    return page.evaluate(() => navigator.clipboard.readText());
  };
  const open = async (url: string) => {
    await visitReader(page, url);
  };

    await open(`${embed}/site/mr-cache.html?step=diff`);
    assert.equal(await copied(), 'https://example.org/projects/rayner/mr-cache/diff');
    // The share page sends readers to the default scenario, so another scenario keeps the player URL.
    const pick = (value: string) => page.locator(`input[name="request"][value="${value}"]`).locator('xpath=..').click();
    await pick('miss');
    await page.waitForURL(/request=miss/);
    assert.equal(await copied(), `${embed}/site/mr-cache.html?step=diff&request=miss`);
    await pick('hit');
    await page.waitForURL(/request=hit/);
    assert.equal(await copied(), 'https://example.org/projects/rayner/mr-cache/diff');
    await open(`${embed}/site/odd-steps.html?step=one`);
    assert.equal(await copied(), 'https://example.org/projects/rayner/odd-steps/one');
    await page.locator('.stepper button[aria-label="Next step"]').click();
    await page.waitForURL(/step=two/);
    assert.equal(await copied(), `${embed}/site/odd-steps.html?step=two+words`);
    await open(`${embed}/site/restricted-cache.html?step=reader-request`);
    assert.equal(await copied(), 'https://example.org/projects/rayner/restricted-cache/reader-request');
    await open(`${embed}/site/restricted-cache.html?step=diff`);
    assert.equal(await copied(), `${embed}/site/restricted-cache.html?step=diff&request=hit`);
    // Built without site:export: no share pages, so the player URL, as before.
    await open(`${embed}/mr-cache.html?step=diff`);
    assert.equal(await copied(), `${embed}/mr-cache.html?step=diff&request=hit`);
  });
});
test('stepping keeps Next, the heading line and the caption in place', options, async () => {
  // Heading and caption lengths and tour controls cannot shift a path while the reader steps:
  // the heading keeps the tallest heading's height, its line the tallest title's place, and the
  // caption the tallest caption's height, so what follows the caption does not move either.
  // A narrow live row precedes the words; normalize its measured height when comparing prose
  // positions. Interactive captions use their own height rather than the tallest-caption reserve.
  // Opening the separate source disclosure deliberately changes the page's height.
  let detailScenes = 0;
  for (const [width, height] of [[1180, 800], [390, 844]] as const)
    for (const scene of ['exgit', 'mr-cache', 'send-sync', 'token-bucket', 'quotient-familial']) {
      await readerPage({ viewport: { width, height } }, undefined, async page => {
        await page.addInitScript(() => {
          (window as unknown as { __layoutSettles: number }).__layoutSettles = 0;
          document.addEventListener('rayner:step', (event) => {
            const w = window as unknown as { __layoutSettles: number; __layoutStep: string };
            w.__layoutSettles++;
            w.__layoutStep = (event as CustomEvent<{ step: string }>).detail.step;
          });
        });
        await visitReader(page, `${embed}/${scene}.html`);
        const paths = {story:{places:new Set<string>(),heads:new Set<string>(),lines:new Set<string>()}, detail:{places:new Set<string>(),heads:new Set<string>(),lines:new Set<string>()}};
        const n = await page.locator('.steps button').count();
        for (let i = 0; i < n; i++) {
          const before = await page.evaluate(() => (window as unknown as { __layoutSettles: number }).__layoutSettles);
          const step = await page.locator('.steps button').nth(i).getAttribute('data-step');
          assert.ok(step, 'the clicked step button identifies its target');
          const path = await page.locator('.steps button').nth(i).evaluate(b => !!b.closest('.supporting-steps')) ? paths.detail : paths.story;
          await page.locator('.steps button').nth(i).evaluate((b: HTMLElement) => b.click());
          await page.waitForFunction(({ before, step, i }) => {
            const w = window as unknown as { __layoutSettles: number; __layoutStep: string };
            return w.__layoutSettles > before && w.__layoutStep === step &&
              document.querySelectorAll('.steps button')[i]?.getAttribute('aria-current') === 'step';
          }, { before, step, i });
          await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
          if (await page.locator('.lede .line').isVisible())
            path.lines.add(await page.locator('.lede .line').evaluate((line) => (line.getBoundingClientRect().top + scrollY - (document.querySelector('.player > .live:not([hidden])')?.getBoundingClientRect().height ?? 0)).toFixed(1)));
          const { head, bottom, rowFollows } = await page.evaluate(() => {
            const top = (s: string) => document.querySelector(s)!.getBoundingClientRect().top + scrollY;
            const caption = document.querySelector('.words > .caption')!.getBoundingClientRect();
            const live = document.querySelector('.player > .live:not([hidden])');
            const liveHeight = live?.getBoundingClientRect().height ?? 0;
            return {
              head: [top('.stepper'), caption.top + scrollY - liveHeight].map((v) => v.toFixed(1)).join(' '),
              bottom: (caption.bottom + scrollY - liveHeight).toFixed(1),
              rowFollows: !!live || !!document.querySelector('.words > .caption ~ .predict:not([hidden])'),
            };
          });
          path.heads.add(head);
          if (!rowFollows) path.places.add(`${head} ${bottom}`);
        }
        // A scene's notes, when it has any, form the detail path; token-bucket tells one story.
        const project = projects.get(scene)!, notes = stepsOf(project, resolveSettings(project.Scene)).some(s => s.detail);
        if (notes) detailScenes++;
        for(const [name,path] of Object.entries(paths)){
          if (name === 'detail' && !notes) { assert.equal(path.heads.size, 0, `${scene}: no detail path without notes`); continue; }
          assert.ok(path.heads.size, `${scene}: ${name} path was exercised`);
          assert.equal(path.heads.size, 1, `${scene}/${name} at ${width} px: stepper top and caption top per step ${[...path.heads].join(' | ')}`);
          assert.ok(path.places.size <= 1, `${scene}/${name} at ${width} px: stepper top, caption top and bottom per step ${[...path.places].join(' | ')}`);
          assert.ok(path.lines.size <= 1, `${scene}/${name} at ${width} px: heading line tops per step ${[...path.lines].join(' | ')}`);

        }
  });
    }
  assert.ok(detailScenes >= 2 * 3, `the detail path was exercised in at least three scenes at each width (${detailScenes / 2})`);
});
test(
  'mobile controls and sources work offline with storage disabled and no page errors',
  options,
  async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors: string[] = [],
      requests: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (r) => {
      if (new URL(r.request().url()).origin === embed) return r.continue();
      requests.push(r.request().url());
      return r.abort();
    });
    await page.addInitScript(() => {
      for (const key of ['localStorage', 'sessionStorage'])
        Object.defineProperty(window, key, {
          get() {
            throw new Error('Storage disabled');
          },
        });
    });
    try {
      await visitReader(page, embed + '/mr-cache.html?request=miss&step=after');
      const after = stepsOf(projects.get('mr-cache')!, { request: 'miss' }).find(s => s.step === 'after')!;
      assert.match(after.caption, /KV first.*saved null.*D1/);
      assert.equal(await page.locator('.caption').innerText(), after.caption);
      // The first Tab stop is the scenario picker; the page's main region is not one (WCAG 2.4.7).
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('type')), 'radio');
      const viewport = await page.locator('.stage svg').evaluate((svg) => {
        const clips = [...svg.querySelectorAll('clipPath')];
        return {
          rects: clips.map((c) => ({
            namespace: c.namespaceURI,
            units: c.getAttribute('clipPathUnits'),
            width: c.querySelector('rect')?.getAttribute('width'),
            height: c.querySelector('rect')?.getAttribute('height'),
          })),
          references:
            svg.querySelectorAll('[clip-path]').length > 0 &&
            [...svg.querySelectorAll('[clip-path]')]
              .map((p) => p.getAttribute('clip-path'))
              .every((value) => clips.some((c) => value === `url(#${c.id})`)),
        };
      });
      // Clip paths are SVG elements in stage units, and every clip-path reference resolves to one.
      assert.ok(viewport.rects.length > 0);
      for (const rect of viewport.rects) {
        assert.equal(rect.namespace, 'http://www.w3.org/2000/svg');
        assert.equal(rect.units, 'userSpaceOnUse');
        assert.ok(Number(rect.width) > 0 && Number(rect.height) > 0, JSON.stringify(rect));
      }
      assert.equal(viewport.references, true);
      // The guard now fits alongside both routes. Details remain one press away.
      const project = projects.get('mr-cache')!,
        values = resolveSettings(project.Scene, { request: 'miss' });
      const layouts = await stepLayouts(project.scenarios.find(v => v.values.request === values.request)!.Scene);
      const readable = async (layout: StepLayout) => {
        const labels = layout.opening!.labels;
        assert.ok(labels.length > 0);
        const scale = await page.locator('.stage svg:not(.leaving)').evaluate(svg => {
          const m = (svg as SVGSVGElement).getScreenCTM()!;
          return Math.hypot(m.a, m.b) * 1000;
        });
        for (const l of labels) assert.ok(l.size * scale >= READ_PX - 1e-5, 'opening labels read at 12 px');
      };
      assert.equal(await settledZoom(page), null, 'the decision opens on the whole picture');
      await readable(layouts.get('after')!);
      await page.getByRole('button', { name: 'Next view' }).click();
      await until(async () => zoomOf(await paintedView(page)) !== null, 'the route can still be inspected');
      await page.getByRole('button', { name: 'Whole picture' }).click();
      await until(async () => zoomOf(await paintedView(page)) === null, 'the guard is back in context');
      // The preceding diff still requires a magnified opening. Use a fresh link so Whole picture
      // does not override the automatic framing.
      await visitReader(page, embed + '/mr-cache.html?request=miss&step=diff');
      // The guard line is readable immediately. Inspect all smaller changes via the overview.
      const size = await page.locator('.stage').evaluate((s) => { const r = s.getBoundingClientRect(); return { w: r.width, h: r.height }; });
      const layout = layouts.get('diff')!;
      const tour = closeUps(layout, size.w, size.h);
      const painted = () => settledZoom(page);
      const near = (a: ReturnType<typeof zoomOf>, b: { k: number; x: number; y: number }) =>
        !!a && Math.abs(a.k - b.k) < 1e-4 * b.k && Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01;
      assert.ok(tour[0]!.k > 1 && tour.length > 1, `mr-cache's detailed edit step needs a close-up tour: ${JSON.stringify(tour)}`);
      assert.ok(near(await painted(), tour[0]!), `opens on the first close-up ${JSON.stringify(tour[0])}`);
      await readable(layout);
      const labels = labelsToRead(layout);
      assert.ok(labels.length > 0);
      for (const l of labels)
        assert.ok(tour.some(z => l.size * stageScale(size.w, size.h).s * z.k >= READ_PX - 1e-6 &&
          contains(viewBox(z, size.w, size.h), l.box, 1e-6)), 'the tour shows each changed label whole at 12 px');
      // The map's part spans are drawn once for the step at this size: a zoom moves only the view.
      const parts = page.locator('.overview .part');
      assert.equal(await parts.count(), layout.parts.length, 'one span per changed part');
      await parts.evaluateAll((spans) => spans.forEach((span) => span.setAttribute('data-kept', '')));
      for (let i = 1; i <= tour.length; i++) {
        await page.locator('.overview').click();
        const want = tour[i % tour.length]!;
        await until(async () => near(zoomOf(await paintedView(page)), want), `close-up ${i}`);
      }
      assert.equal(await page.locator('.overview .part[data-kept]').count(), layout.parts.length, 'the zooms kept the part spans');
      // Whole picture shows the author's frame, and keeps it for the next steps; Close-up brings the close-ups back.
      await page.getByRole('button', { name: 'Whole picture' }).click();
      await until(async () => zoomOf(await paintedView(page)) === null, 'Whole picture');
      assert.equal(await page.getByRole('button', { name: 'Close-up of each step' }).isVisible(), true);
      assert.equal(await page.locator('.overview').isHidden(), true, 'no overview of the whole picture');
      // Zoom: a phone reader can still enlarge the vector stage and pan it, without page overflow.
      // It narrows the viewBox over the author's camera, the way the camera itself zooms, so the
      // element keeps its size (no layout shift) and Whole picture is the author's frame.
      const rect = (v: string) => v.split(' ').map(Number);
      const view = async () => rect((await paintedView(page)).view);
      const width = () => page.locator('.stage svg').evaluate((svg) => svg.getBoundingClientRect().width);
      const [fit, fitWidth] = [await view(), await width()];
      assert.deepEqual(fit, rect((await paintedView(page)).camera), 'Whole picture shows the author\'s frame');
      await page.getByRole('button', { name: 'Zoom in' }).click();
      await page.getByRole('button', { name: 'Zoom in' }).click();
      // Button zoom glides for 220 ms; wait for it to settle at 2.56×.
      await until(async () => Math.abs(fit[2]! / (await view())[2]! - 1.6 * 1.6) < 0.01, 'two zoom steps');
      assert.ok(Math.abs((await width()) - fitWidth) < 0.5, 'the stage keeps its size');
      const box = (await page.locator('.stage').boundingBox())!;
      const before = (await view())[0]!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2, { steps: 4 });
      await page.mouse.up();
      assert.ok((await view())[0]! < before, 'drag pans: dragging right shows what is to the left');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      // The zoom holds across step changes, over each step's own camera, and while Next plays.
      const zoomed = (await view())[2]!;
      const replaced = async (click: () => Promise<void>) => {
        await page.locator('.stage svg:not(.leaving)').evaluate((svg) => svg.setAttribute('data-old', ''));
        await click();
        await page.waitForFunction(() => !document.querySelector('.stage svg[data-old]'));
      };
      await replaced(() => page.locator('.stepper').getByRole('button', { name: 'Previous step' }).click());
      await quiet(page);
      assert.ok(Math.abs(zoomed / (await view())[2]! - 1) < 1e-6, 'zoom kept across steps');
      await replaced(() => page.locator('.stepper').getByRole('button', { name: 'Next step' }).click());
      assert.ok(Math.abs(zoomed / (await view())[2]! - 1) < 1e-6, 'zoom kept while the step plays');
      await quiet(page);
      assert.ok(Math.abs(zoomed / (await view())[2]! - 1) < 1e-6, 'zoom kept through an animated step');
      await page.getByRole('button', { name: 'Whole picture' }).click();
      await until(async () => zoomOf(await paintedView(page)) === null, 'Whole picture');
      assert.deepEqual(await view(), fit, 'Whole picture is the author frame');
      assert.equal(await page.getByRole('button', { name: 'Whole picture' }).isHidden(), true, 'Whole picture appears only when zoomed');
      await page.getByRole('button', { name: 'Close-up of each step' }).click();
      await until(async () => zoomOf(await paintedView(page)) !== null, 'Close-up');
      assert.ok(near(await painted(), tour[0]!), 'Close-up returns to the step\'s first close-up');
      assert.equal(await page.getByRole('button', { name: 'Close-up of each step' }).isHidden(), true);
      await page.getByRole('button', { name: 'Whole picture' }).click();
      await until(async () => zoomOf(await paintedView(page)) === null, 'Whole picture');
      await page.locator('.stepper').getByRole('button', { name: 'Next step' }).click();
      await quiet(page);
      assert.equal(await page.locator('.caption').innerText(), after.caption);
      assert.equal(await settledZoom(page), null, 'Whole picture holds across the step');
      await page.locator('.sources > summary').click();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await page.locator('#content').focus();
      await page.keyboard.press('ArrowLeft');
      await page.waitForFunction(
        () => document.querySelector('[aria-current=step]')?.getAttribute('data-step') === 'diff',
      );
      // The first Tab reaches the scenario picker; its focus ring is drawn on the segment around the radio.
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('type')), 'radio');
      assert.equal(
        await page.evaluate(() => getComputedStyle(document.activeElement!.closest('label')!).outlineWidth),
        '2px',
      );
      // Further Tabs reach the step controls, which show the same ring.
      for (let i = 0; i < 6 && (await page.evaluate(() => document.activeElement?.tagName)) !== 'BUTTON'; i++)
        await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => getComputedStyle(document.activeElement!).outlineWidth), '2px');
      assert.deepEqual(errors, []);
      assert.deepEqual(requests, []);
    } finally {
      await page.close();
    }
  },
);
// The fixture explicitly frames half the stage, then glides home. The author's camera and the reader's
// zoom compose: Whole picture is the author's frame, a zoom narrows it, and the camera's glide home in the
// next step plays under a held zoom.
test(
  "reader zoom composes with the author's camera: Whole picture is the author frame, and a camera glide plays under a held zoom",
  options,
  async () => {
    await readerContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'no-preference' }, async context => {
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

      await visitReader(page, embed + '/camera-composition.html?step=focus');
      await quiet(page);
      const rect = (v: string) => v.split(' ').map(Number);
      const home = '-8000 -4500 16000 9000';
      const author = await paintedView(page);
      assert.notEqual(author.camera, home, 'the step frames part of the stage');
      assert.equal(author.view, author.camera, 'Whole picture shows the author frame');
      await page.locator('.stage').focus();
      await page.keyboard.press('+');
      await page.keyboard.press('+');
      const zoomed = await paintedView(page);
      assert.equal(zoomed.camera, author.camera, 'the author frame is unchanged under a reader zoom');
      // Read as a scale over the stage (zoomOf), not a ratio of widths: a stage whose rounded height
      // makes it a hair less wide than 16:9 is fitted by height, and its view is a little wider.
      assert.ok(Math.abs(zoomOf(zoomed)!.k - 2.56) < 1e-3, `two zoom steps narrow the author frame 2.56 times: ${JSON.stringify(zoomed)}`);
      const [cx, cy, cw, ch] = rect(zoomed.camera) as [number, number, number, number],
        [vx, vy, vw, vh] = rect(zoomed.view) as [number, number, number, number];
      assert.ok(vx >= cx - 1e-3 && vy >= cy - 1e-3 && vx + vw <= cx + cw + 1e-3 && vy + vh <= cy + ch + 1e-3, 'the view stays inside the author frame');
      // Next plays 'home', whose s.clear() glides the camera home: every frame keeps the reader's 2.56×.
      // Observe in the browser before the click: under load, the click can return after the
      // short glide has ended, so polling from Node afterwards misses genuinely painted frames.
      await page.evaluate(() => {
        const capture = { frames: [] as Painted[], frame: 0 };
        const sample = () => {
          const svg = document.querySelector('.stage svg:not(.leaving)');
          if (svg) {
            const p = {
              view: svg.getAttribute('viewBox')!,
              camera: svg.getAttribute('data-camera') ?? svg.getAttribute('viewBox')!,
              w: svg.parentElement!.getBoundingClientRect().width,
              h: svg.parentElement!.getBoundingClientRect().height,
            };
            if (capture.frames.at(-1)?.view !== p.view) capture.frames.push(p);
          }
          capture.frame = requestAnimationFrame(sample);
        };
        (window as unknown as { cameraGlideCapture: typeof capture }).cameraGlideCapture = capture;
        sample();
      });
      await page.locator('.stepper').getByRole('button', { name: 'Next step' }).click();
      await quiet(page);
      const seen = await page.evaluate(() => {
        const capture = (window as unknown as { cameraGlideCapture: { frames: Painted[]; frame: number } }).cameraGlideCapture;
        cancelAnimationFrame(capture.frame);
        return capture.frames;
      });
      const gliding = seen.filter((p) => p.camera !== author.camera && p.camera !== home);
      assert.ok(gliding.length > 0, `the camera glide was seen under the zoom: ${seen.map((p) => p.camera).join(' | ')}`);
      for (const p of seen)
        assert.ok(Math.abs(zoomOf(p)!.k - 2.56) < 1e-3, `zoom held through the glide: ${p.camera} -> ${p.view}`);
      assert.equal((await paintedView(page)).camera, home, 'the camera is home after clear()');
      await page.locator('.stage').focus();
      await page.keyboard.press('0');
      const fit = await paintedView(page);
      assert.equal(fit.view, fit.camera, 'Whole picture returns to the author frame');
      // On a phone the step's close-up is a reader zoom over that author frame, worked out in its units.
      const phone = await context.browser()!.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
      try {
        const small = await phone.newPage();
        small.on('pageerror', (e) => errors.push(e.message));
        await visitReader(small, embed + '/camera-composition.html?step=focus');
        await quiet(small);
        const p = await paintedView(small);
        assert.equal(p.camera, author.camera, 'the phone shows the same author frame');
        const layout = (await stepLayouts(projects.get('camera-composition')!.scenarios[0]!.Scene)).get('focus');
        const want = closeUps(layout, p.w, p.h)[0]!,
          got = zoomOf(p);
        if (want.k === 1) assert.equal(got, null);
        else
          assert.ok(
            got && Math.abs(got.k - want.k) < 1e-4 * want.k && Math.abs(got.x - want.x) < 0.01 && Math.abs(got.y - want.y) < 0.01,
            `close-up over the camera: painted ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`,
          );
      } finally {
        await phone.close();
      }
      assert.deepEqual(errors, []);
  });
  },
);
test(
  'raw iframe and standalone artifact contain a useful poster and sources without JavaScript',
  options,
  async () => {
    await readerContext({ javaScriptEnabled: false }, async context => {
    const page = await context.newPage();

      await page.goto(embed + '/mr-cache.html');
      assert.ok((await page.locator('.poster path').count()) > 10);
      assert.ok((await page.locator('.caption').innerText()).length);
      assert.ok(await page.locator('.sources a').count());
      assert.equal(await page.locator('details.transcript').count(), 0);
      hostBody = `<!doctype html><iframe title="Raw explanation" src="${embed}/mr-cache.html" style="width:390px;height:640px"></iframe><a href="${embed}/mr-cache.html">Open standalone</a>`;
      await page.goto(host);
      const frame = page.frames().find((f) => f.url().startsWith(embed));
      assert.ok(frame);
      assert.ok((await frame.locator('.poster path').count()) > 10);
  });
  },
);

// ---------------------------------------------------------------------------
// Property tests. The player is a state machine: fast-check generates command
// sequences (fc.commands), runs them against a real page, and after every
// command compares the page with a model built in Node from each scenario's trace.
// Browser runs are expensive, so counts are modest (test/lib/pbt.ts; FC_RUNS
// sets them all). A failure prints seed, path and the commands' replayPath;
// replay with FC_SEED=<seed> FC_PATH=<path> FC_REPLAY_PATH=<replayPath>.
//
// Reduced motion: the model runs under prefers-reduced-motion: reduce, where
// Next shows the finished step at once. With motion on, Next plays an
// animation in wall-clock time for an unpredictable number of frames, so the
// model's per-command assertions would race it; the motion-on path has its own
// property further down (Next ends on the step's resting picture), which waits
// for each animation to settle. Commands that land while a scenario is still loading
// are covered by the racing property, which checks consistency, not a model.
// size 'max' spreads sequence lengths up to maxCommands (the default size keeps them under ~10).
const commandOptions = (maxCommands: number) => ({
  maxCommands,
  size: 'max' as const,
  ...(process.env.FC_REPLAY_PATH ? { replayPath: process.env.FC_REPLAY_PATH } : {}),
});

interface StepSpec {
  detail: boolean;
  step: string;
  caption: string;
  title: string;
  line: string;
  summary: string;
  picture: string;
}
interface Entry {
  values: Settings;
  step: string;
}
interface PlayerModel {
  project: Project;
  entries: Entry[];
  index: number;
  notice: string;
  k: number;
  sources: boolean;
  settles: number;
  /** On a narrow stage, each step opens on its close-up (docs/REFERENCE.md); Whole picture turns this off, Close-up on. */
  follow: boolean;
  /** The selected close-up ordinal; comparison openings and later details may use different scales. */
  tourStop: number;
  /** Every step shown so far, by name: the rail and step bar name a teaching step once it, or a later one, is reached. */
  reached: Set<string>;
}
interface PlayerReal {
  page: Page;
  errors: string[];
  /** history.length before the player's first entry. */
  base: number;
  /** Stage insertions made by the HTML parser (the poster), before the player ran. */
  parsed: number;
}
const settingsOfProject = (p: Project) => p.Scene.settings ?? [];
const sameScenario = (p: Project, a: Settings, b: Settings) => settingsOfProject(p).every((s) => a[s.id] === b[s.id]);
function stepsOf(p: Project, values: Settings): StepSpec[] {
  const v = p.scenarios.find((v) => sameScenario(p, v.values, values));
  assert.ok(v, `no prebuilt scenario ${JSON.stringify(values)}`);
  return v.trace.steps.map((s) => ({
    detail: s.meta.kind === 'detail',
    step: s.step,
    caption: stepWords(s).caption,
    title: stepWords(s).title,
    line: stepWords(s).line,
    summary: pictureSummary(s.derived),
    picture: pictureHtml(s.derived),
  }));
}
const current = (m: PlayerModel) => m.entries[m.index]!;
const steps = (m: PlayerModel) => stepsOf(m.project, current(m).values);
const selected = (m: PlayerModel) => steps(m).findIndex((s) => s.step === current(m).step);
/** Independent reader contract: main controls skip notes; an opened note follows
 * source order. An all-notes scenario keeps its complete sequence usable. */
function teachingSteps(list: StepSpec[]) {
  const main = list.map((s, i) => !s.detail ? i : -1).filter(i => i >= 0);
  return main.length ? main : list.map((_, i) => i);
}
function neighbour(list: StepSpec[], i: number, by: -1 | 1) {
  const main = teachingSteps(list);
  if (!main.includes(i)) return Math.max(0, Math.min(list.length - 1, i + by));
  return main[Math.max(0, Math.min(main.length - 1, main.indexOf(i) + by))]!;
}
function presentedSteps(list: StepSpec[]) {
  const main = teachingSteps(list);
  return [...main, ...list.map((_, i) => i).filter(i => !main.includes(i))].map(i => list[i]!);
}
/** Zoom goes from 1× (fit) up to 6× (docs/REFERENCE.md); a zoom by `factor` lands inside that range. */
const ZOOM_MAX = 6;
const kAfter = (k: number, factor: number) => Math.min(ZOOM_MAX, Math.max(1, k * factor));
function push(m: PlayerModel, entry: Entry) {
  m.entries = [...m.entries.slice(0, m.index + 1), entry];
  m.index = m.entries.length - 1;
}
/** What the documented load does: resolve the scenario, keep the step by name or fall back to the first with a notice. */
function resolveLoad(p: Project, request: Record<string, string>, step: string | undefined) {
  let values: Settings;
  const notices: string[] = [];
  try {
    values = resolveSettings(p.Scene, request);
  } catch (error) {
    values = resolveSettings(p.Scene);
    notices.push(chromeFor('en').fallback(settingsProblem(error)));
  }
  const list = stepsOf(p, values);
  let found = step ? list.findIndex((s) => s.step === step) : teachingSteps(list)[0]!;
  // Both fallbacks are announced when both apply.
  if (found < 0) {
    found = teachingSteps(list)[0]!;
    notices.push(`This scenario has no “${step}” step, so it opens at the first step.`);
  }
  return { entry: { values, step: list[found]!.step }, notice: notices.join(' ') };
}

/** The parts of the card the reader model checks, in order (player-tile T2). */
/** Everything the reader can see or the host can read, in one snapshot. */
function observe(ids: string[]) {
  const q = new URL(location.href).searchParams;
  const w = window as unknown as {
    __settles: number;
    __attaches: number;
    __last: { step: string; settings: Record<string, string> } | null;
  };
  const button = (name: string) => document.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`);
  const stage = document.querySelector<HTMLElement>('.stage')!;
  return {
    settles: w.__settles,
    attaches: w.__attaches,
    last: w.__last,
    loading: document.getElementById('content')!.classList.contains('loading'),
    url: location.href,
    urlStep: q.get('step'),
    urlScenario: Object.fromEntries(ids.map((id) => [id, q.get(id)])),
    current: [...document.querySelectorAll<HTMLElement>('.steps [aria-current=step]')].map((b) => b.dataset.step),
    list: [...document.querySelectorAll<HTMLElement>('.steps button')].map((b) => b.dataset.step),
    bar: [...document.querySelectorAll<HTMLElement>('.step-bar button')].map((b) => [b.dataset.step, b.dataset.state, b.getAttribute('aria-current')]),
    barNames: [...document.querySelectorAll<HTMLButtonElement>('.step-bar button')].map(b => [b.getAttribute('aria-label'), b.title, b.tabIndex]),
    barLabel: document.querySelector('.step-bar')!.getAttribute('aria-label'),
    barProgress: document.querySelector('.step-bar [aria-current=step]') ? getComputedStyle(document.querySelector('.step-bar [aria-current=step]')!).getPropertyValue('--progress').trim() : null,
    tryAfterNext: [...document.querySelectorAll<HTMLButtonElement>('.stepper > .button.try')].filter(b => !b.hidden).map(b => b.previousElementSibling === document.querySelector('.stepper .primary')),
    tryWithTools: [...document.querySelectorAll<HTMLButtonElement>('.words > .tools > .button.try')].filter(b => !b.hidden).map(b => b.parentElement!.firstElementChild === b),
    primaryFocused: document.activeElement?.classList.contains('primary'),
    caption: document.querySelector('.caption')!.textContent,
    lede: [...document.querySelectorAll('.lede > *')].map((e) => ((e as HTMLElement).hidden ? null : e.textContent)),
    stageLabel: stage.getAttribute('aria-label'),
    // The resting picture in words: a summary as the stage's description, the full list under a disclosure.
    summary: document.getElementById(stage.getAttribute('aria-describedby') ?? '')?.textContent,
    picture: document.querySelector('.described > div')?.innerHTML,
    title: document.querySelector('h1')!.textContent,
    prevDisabled: button('Previous step')!.disabled,
    // Next's face: at rest on the last step it is Start again (player-guidance G2).
    next: ((b) => ({ name: b.getAttribute('aria-label'), text: b.querySelector('span')!.textContent, disabled: b.disabled }))(
      document.querySelector<HTMLButtonElement>('.stepper .primary')!,
    ),
    tryScenario: [...document.querySelectorAll<HTMLButtonElement>('.player .button.try')].map((b) => (b.hidden ? null : b.textContent)),
    notice: document.querySelector('.notice')!.textContent,
    checked: Object.fromEntries(
      ids.map((id) => [id, document.querySelector<HTMLInputElement>(`input[name="${id}"]:checked`)?.value ?? null]),
    ),
    history: history.length,
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    painted: (() => {
      const svg = stage.querySelector('svg');
      return svg && { view: svg.getAttribute('viewBox')!, camera: svg.getAttribute('data-camera') ?? svg.getAttribute('viewBox')! };
    })(),
    stageClientW: stage.clientWidth,
    stageW: stage.getBoundingClientRect().width,
    stageH: stage.getBoundingClientRect().height,
    zoomOutDisabled: button('Zoom out')!.disabled,
    zoomInDisabled: button('Zoom in')!.disabled,
    // Unseen, whether removed or holding its place (Whole picture keeps its place so the controls do not wrap).
    wholeHidden: ((b) => b.hidden || getComputedStyle(b).visibility === 'hidden')(button('Whole picture')!),
    closeUpHidden: button('Close-up of each step')!.hidden,
    overviewHidden: document.querySelector<HTMLButtonElement>('.overview')!.hidden,
    viewCount: document.querySelector('.view-controls > span')!.textContent,
    sourcesOpen: document.querySelector<HTMLDetailsElement>('details.sources')?.open,
    // player-tile T2: the card's parts, in the card's order, and nothing of the page outside the tile.
    card: [...document.querySelector('.player')!.children].flatMap((e) => ['head', 'frame', 'stepper', 'words', 'sources', 'foot'].filter((c) => e.classList.contains(c))),
    outside: [...document.getElementById('content')!.children].map((e) => e.className),
  };
}
/** The stage's accessible description as Chromium computes it for assistive technology. */
async function stageDescription(page: Page): Promise<string> {
  const cdp = await page.context().newCDPSession(page);
  try {
    const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '.stage' });
    const { nodes } = await cdp.send('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false });
    return String(nodes[0]?.description?.value ?? '');
  } finally {
    await cdp.detach();
  }
}
const twoFrames = (page: Page) =>
  page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
/**
 * What the stage paints. The reader's zoom narrows the SVG's viewBox over the author's frame,
 * which the SVG keeps as `data-camera` (app/embed-zoom.ts); with the stage's size, that reads
 * back as the zoom painted.
 */
interface Painted {
  view: string;
  camera: string;
  w: number;
  h: number;
}
const paintedView = (page: Page | Frame): Promise<Painted> =>
  page.locator('.stage svg:not(.leaving)').evaluate((svg) => ({
    view: svg.getAttribute('viewBox')!,
    camera: svg.getAttribute('data-camera') ?? svg.getAttribute('viewBox')!,
    // Invert actual SVG fitting geometry, including fractional CSS pixels.
    w: svg.parentElement!.getBoundingClientRect().width,
    h: svg.parentElement!.getBoundingClientRect().height,
  }));
/** The reader's zoom painted over the author's frame; null when the stage shows the author's frame (Whole picture). */
function zoomOf(p: Painted | null) {
  if (!p || p.view === p.camera) return null;
  // Read the world interval under the stage independently of the painter.
  const [ax, ay, aw, ah] = p.camera.trim().split(/[\s,]+/).map(Number);
  const [left, top, width] = p.view.trim().split(/[\s,]+/).map(Number);
  const pixels = Math.min(p.w / aw!, p.h / ah!);
  const k = p.w / width! / pixels;
  return { k, x: -((left! - ax!) * pixels + (p.w - aw! * pixels) / 2) * k,
    y: -((top! - ay!) * pixels + (p.h - ah! * pixels) / 2) * k };
}
/** The zoom painted once any glide (220 ms) has landed: two reads a frame apart agree. */
async function settledZoom(page: Page | Frame) {
  for (let i = 0; ; i++) {
    const a = await paintedView(page);
    await (page as Page).evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    const b = await paintedView(page);
    if (a.view === b.view || i > 60) return zoomOf(b);
  }
}
/** Poll until `ok` holds, for up to `ms`. */
async function until(ok: () => Promise<boolean>, what: string, ms = 5000) {
  const end = Date.now() + ms;
  while (!(await ok())) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 20));
  }
}

async function verify(m: PlayerModel, r: PlayerReal, what: string) {
  const ids = settingsOfProject(m.project).map((s) => s.id);
  await r.page
    .waitForFunction(
      (n) =>
        (window as unknown as { __settles: number }).__settles >= n &&
        !document.getElementById('content')!.classList.contains('loading'),
      m.settles,
      { timeout: 10_000 },
    )
    .catch(() => {});
  await twoFrames(r.page);
  await settledZoom(r.page);
  const seen = await r.page.evaluate(observe, ids);
  const entry = current(m),
    list = steps(m),
    i = selected(m),
    spec = list[i]!;
  const problems: string[] = [];
  const expect = (ok: boolean, label: string, actual: unknown, expected: unknown) => {
    if (!ok) problems.push(`${label}: got ${JSON.stringify(actual)}, model says ${JSON.stringify(expected)}`);
  };
  const eq = (label: string, actual: unknown, expected: unknown) =>
    expect(JSON.stringify(actual) === JSON.stringify(expected), label, actual, expected);
  eq('page errors', r.errors, []);
  eq('settled steps (rayner:step events)', seen.settles, m.settles);
  // Reduced motion: the only pictures ever attached are the resting frames shown on settling.
  eq('pictures attached to the stage', seen.attaches - r.parsed, m.settles);
  eq('URL step', seen.urlStep, entry.step);
  eq('URL scenario', seen.urlScenario, Object.fromEntries(ids.map((id) => [id, entry.values[id]])));
  eq('checked scenario', seen.checked, Object.fromEntries(ids.map((id) => [id, entry.values[id]])));
  eq('last settled step', seen.last && { step: seen.last.step, settings: seen.last.settings }, {
    step: entry.step,
    settings: Object.fromEntries(ids.map((id) => [id, entry.values[id]])),
  });
  eq('step list', seen.list, presentedSteps(list).map(s => s.step));
  const main = teachingSteps(list);
  eq('step bar', seen.bar, main.map(j => [list[j]!.step, j < i ? 'done' : j === i ? 'current' : 'todo', j === i ? 'step' : 'false']));
  // The step on show is reached; a teaching step is named once it, or a later step, has been reached.
  m.reached.add(entry.step);
  const furthest = Math.max(i, ...list.flatMap((s, j) => (m.reached.has(s.step) ? [j] : [])));
  eq('step bar names and Tab stops', seen.barNames, main.map((j,index)=> j <= furthest
    ? [`Step ${index+1} of ${main.length}: ${list[j]!.title}`,list[j]!.title,j===i?0:-1]
    : [`Step ${index+1} of ${main.length}`,`Step ${index+1}`,j===i?0:-1]));
  eq('step bar label', seen.barLabel, 'Step progress');
  eq('current segment is full at rest', seen.barProgress, main.includes(i)?'1':null);
  eq('aria-current', seen.current, [entry.step]);
  eq('caption', seen.caption, spec.caption);
  eq('stage label', seen.stageLabel, `${seen.title}: ${spec.title}${spec.line ? ` — ${spec.line}` : ''}`);
  eq('lede', seen.lede, [main.includes(i) ? `Step ${main.indexOf(i)+1} of ${main.length}` : 'Details and sources', spec.title, spec.line || null]);
  eq('stage description', seen.summary, spec.summary);
  eq('computed stage description', await stageDescription(r.page), spec.summary.replace(/\s+/g, ' ').trim());
  // Compared as the browser serializes it, which writes &quot; in text as a plain quote.
  const parsed = await r.page.evaluate((html) => Object.assign(document.createElement('div'), { innerHTML: html }).innerHTML, spec.picture);
  eq('picture disclosure', seen.picture, parsed);
  eq('Previous disabled', seen.prevDisabled, neighbour(list, i, -1) === i);
  // Next is never disabled: on the last step it is Start again, and a scene with settings offers
  // its first setting's next option beside it, at rest.
  const last = neighbour(list, i, 1) === i;
  eq('Next is Start again', seen.next, last
    ? { name: 'Start again from step 1', text: 'Start again', disabled: false }
    : { name: 'Next step', text: 'Next', disabled: false });
  const first = settingsOfProject(m.project)[0];
  eq('Try another scenario', seen.tryScenario, first ? [last ? `Try ‘${nextOption(m).label}’` : null] : []);
  const phone = r.page.viewportSize()!.width <= 640;
  eq('Try follows Next', seen.tryAfterNext, first && last && !phone ? [true] : []);
  eq('Try follows explanation', seen.tryWithTools, first && last && phone ? [true] : []);
  eq('notice', seen.notice, m.notice);
  eq('history length', seen.history, r.base + m.entries.length);
  eq('horizontal overflow', seen.overflow, false);
  const meta = m.project.Scene.meta;
  const hasSources = !!(meta?.sources?.length || meta?.checkedAgainst);
  eq('sources open', seen.sourcesOpen, hasSources ? m.sources : undefined);
  eq('card order', seen.card.join(' '), hasSources ? 'head frame stepper words sources foot' : 'head frame stepper words foot');
  eq('only the tile in the page', seen.outside.join(' '), 'layout tile');
  // Zoom: the scale the model predicts, painted so the drawing covers the stage.
  eq('Zoom out disabled', seen.zoomOutDisabled, m.k <= 1);
  eq('Zoom in disabled', seen.zoomInDisabled, m.k >= ZOOM_MAX);
  eq('Whole picture hidden', seen.wholeHidden, m.k <= 1);
  const narrow = seen.stageClientW > 0 && seen.stageClientW < NARROW_PX;
  const tour = await tourOf(m, seen.stageW, seen.stageH),
    multipleViews = narrow && tour.length > 1;
  // On a phone tour the two buttons share a slot. Only one can be offered at a time.
  eq('Close-up hidden', seen.closeUpHidden, !canResume(m, narrow, tour.length));
  eq('overview hidden', seen.overviewHidden, !(multipleViews && m.k > 1));
  const wholeFrameOutsideTour = m.k <= 1 && (!m.follow || tour[m.tourStop]?.k !== 1);
  eq('view count', seen.viewCount, multipleViews && wholeFrameOutsideTour ? 'Whole picture' : `View ${m.tourStop + 1} of ${tour.length}`);
  // The zoom is painted as a viewBox over the author's frame (data-camera); at k = 1 it is that frame.
  const t = zoomOf(seen.painted && { ...seen.painted, w: seen.stageW, h: seen.stageH });
  if (m.k === 1) eq('viewBox at k=1 (the author frame)', seen.painted?.view, seen.painted?.camera);
  else if (!t) problems.push(`viewBox: the author frame painted, model k=${m.k}`);
  else {
    // The viewBox is written to a thousandth of a user unit, so the zoom reads back to well
    // under a millionth of its scale and a thousandth of a pixel of its pan.
    const eps = 1e-3;
    expect(Math.abs(t.k - m.k) <= 1e-6 * m.k, 'painted scale', seen.painted, m.k);
    expect(
      t.x <= eps && t.y <= eps && t.x + seen.stageW * t.k >= seen.stageW - eps && t.y + seen.stageH * t.k >= seen.stageH - eps,
      'drawing covers stage',
      { painted: seen.painted, zoom: t, w: seen.stageW, h: seen.stageH },
      'covered',
    );
  }
  if (problems.length) throw new Error(`after ${what}:\n  ${problems.join('\n  ')}\n  at ${seen.url}`);
}

type Cmd = fc.AsyncCommand<PlayerModel, PlayerReal>;
/** A command: `act` drives the page and updates the model; every command then verifies the whole page. */
const command = (
  name: string,
  check: (m: PlayerModel) => boolean,
  act: (m: PlayerModel, r: PlayerReal) => Promise<void>,
): Cmd => ({
  check: (m) => check(m as PlayerModel),
  async run(m, r) {
    const settles = m.settles;
    await act(m, r);
    if (m.settles > settles) await reframe(m, r);
    await verify(m, r, name);
  },
  toString: () => name,
});
/** The stage's size now, and whether it is narrow enough for close-ups. */
/** The stage's size once it holds: after a resize the header and the heading settle within a frame or two. */
async function stageSize(r: PlayerReal) {
  // The player plans close-ups at the stage's fractional size and calls it narrow by its rounded
  // clientWidth (app/embed.ts), so the model reads both.
  const read = () => r.page.locator('.stage').evaluate((s) => { const b = s.getBoundingClientRect(); return { w: b.width, h: b.height, cw: s.clientWidth }; });
  let last = await read();
  for (let i = 0; i < 30; i++) {
    await r.page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    const now = await read();
    if (now.w === last.w && now.h === last.h) break;
    last = now;
  }
  return { w: last.w, h: last.h, narrow: last.cw > 0 && last.cw < NARROW_PX };
}
const layoutCache = new Map<string, Promise<Map<string, StepLayout>>>();
/** A scenario's step layouts, worked out in Node as the page works them out. */
function layoutsOf(p: Project, values: Settings) {
  const key = JSON.stringify([p.file, values]);
  if (!layoutCache.has(key)) layoutCache.set(key, stepLayouts(p.scenarios.find((v) => sameScenario(p, v.values, values))!.Scene));
  return layoutCache.get(key)!;
}
/** The close-ups of the current step on this stage. */
async function tourOf(m: PlayerModel, w: number, h: number) {
  return closeUps((await layoutsOf(m.project, current(m).values)).get(current(m).step), w, h);
}
/** A step settled: on a narrow stage with close-ups on, the zoom is the step's close-up; otherwise it keeps its place. */
async function reframe(m: PlayerModel, r: PlayerReal) {
  const { w, h, narrow } = await stageSize(r);
  m.tourStop = 0;
  if (narrow && m.follow) m.k = (await tourOf(m, w, h))[0]!.k;
}
const button = (r: PlayerReal, name: string) => r.page.locator(`.player button[aria-label="${name}"]`);
/** Show a step of this scenario: a history entry when the step changes, a fresh resting picture always. */
function goTo(m: PlayerModel, index: number) {
  const step = steps(m)[index]!.step;
  if (step !== current(m).step) push(m, { values: current(m).values, step });
  m.settles++;
}
const always = () => true;
/** The option after the current one of the scene's first setting, wrapping: what Try shows. */
function nextOption(m: PlayerModel) {
  const s = settingsOfProject(m.project)[0]!,
    i = s.options.findIndex((o) => o.value === current(m).values[s.id]);
  return s.options[(i + 1) % s.options.length]!;
}
const isLast = (m: PlayerModel) => neighbour(steps(m), selected(m), 1) === selected(m);
/** At rest on the last step, Next reads Start again and goes back to step 1, pushing history as a step click does. */
const StartAgain = command('StartAgain', isLast, async (m, r) => {
  await button(r, 'Start again from step 1').click();
  goTo(m, teachingSteps(steps(m))[0]!);
});
/** At rest on the last step of a scene with settings: the first setting's next option, the others kept, at step 1. */
const TryScenario = command(
  'TryScenario',
  (m) => isLast(m) && settingsOfProject(m.project).length > 0,
  async (m, r) => {
    const s = settingsOfProject(m.project)[0]!,
      option = nextOption(m);
    await r.page.locator('.player .button.try', { hasText: `Try ‘${option.label}’` }).click();
    const { entry, notice } = resolveLoad(m.project, { ...current(m).values, [s.id]: option.value }, undefined);
    if (!sameScenario(m.project, entry.values, current(m).values)) m.k = 1;
    push(m, entry);
    m.notice = notice;
    m.settles++;
    await stepReady(r.page,settingsOfProject(m.project).map(s=>s.id));
    assert.equal((await r.page.evaluate(observe,settingsOfProject(m.project).map(s=>s.id))).primaryFocused,true,'focus returns to Next');
  },
);
const Next = command(
  'Next',
  (m) => neighbour(steps(m), selected(m), 1) !== selected(m),
  async (m, r) => {
    await button(r, 'Next step').click();
    goTo(m, neighbour(steps(m), selected(m), 1));
  },
);
const Previous = command(
  'Previous',
  (m) => neighbour(steps(m), selected(m), -1) !== selected(m),
  async (m, r) => {
    await button(r, 'Previous step').click();
    goTo(m, neighbour(steps(m), selected(m), -1));
  },
);
const ClickStep = (i: number) =>
  command(
    `ClickStep(${i})`,
    (m) => i < steps(m).length,
    async (m, r) => {
      const step = steps(m)[i]!.step;
      const target = r.page.locator(`.steps button[data-step="${step}"]`);
      const rail = r.page.locator('details.rail:not([open]) > summary');
      if (await rail.count()) await rail.click();
      if (steps(m)[i]!.detail && !await target.isVisible())
        await r.page.locator('.supporting > summary').click();
      await target.click();
      goTo(m, i);
    },
  );
/** A step bar segment: another step jumps there; the current step's, at rest, does nothing. */
const ClickSegment = (i: number) =>
  command(
    `ClickSegment(${i})`,
    (m) => teachingSteps(steps(m)).includes(selected(m)) && i < teachingSteps(steps(m)).length,
    async (m, r) => {
      const target = teachingSteps(steps(m))[i]!;
      await r.page.locator('.step-bar button').nth(i).click();
      if (target !== selected(m)) goTo(m, target);
    },
  );
const ChooseScenario = (setting: number, option: number) =>
  command(
    `ChooseScenario(${setting}, ${option})`,
    (m) => {
      const s = settingsOfProject(m.project)[setting];
      return !!s && option < s.options.length;
    },
    async (m, r) => {
      const s = settingsOfProject(m.project)[setting]!,
        value = s.options[option]!.value;
      await r.page.locator(`input[name="${s.id}"][value="${value}"]`).locator('xpath=..').click();
      // Choosing the scenario already shown changes nothing.
      if (current(m).values[s.id] === value) return;
      // A new scenario keeps the step by name, or falls back to the first with a notice; zoom resets.
      const { entry, notice } = resolveLoad(m.project, { ...current(m).values, [s.id]: value }, current(m).step);
      push(m, entry);
      m.notice = notice;
      m.k = 1;
      m.settles++;
    },
  );
/** Back/Forward restore scenario and step; zoom keeps its place across steps and resets when the scenario changes (docs/REFERENCE.md). */
function traverse(m: PlayerModel, by: number) {
  const was = current(m).values;
  m.index += by;
  m.notice = '';
  if (!sameScenario(m.project, was, current(m).values)) m.k = 1;
  m.settles++;
}
const Back = command(
  'Back',
  (m) => m.index > 0,
  async (m, r) => {
    await r.page.goBack({ waitUntil: 'commit' });
    traverse(m, -1);
  },
);
const Forward = command(
  'Forward',
  (m) => m.index < m.entries.length - 1,
  async (m, r) => {
    await r.page.goForward({ waitUntil: 'commit' });
    traverse(m, 1);
  },
);
const ZoomButton = (which: 'Zoom in' | 'Zoom out' | 'Whole picture') =>
  command(
    `ZoomButton(${which})`,
    (m) => (which === 'Zoom in' ? m.k < ZOOM_MAX : m.k > 1),
    async (m, r) => {
      const { narrow } = await stageSize(r);
      await button(r, which).click();
      m.k = which === 'Whole picture' ? 1 : kAfter(m.k, which === 'Zoom in' ? 1.6 : 1 / 1.6);
      // On a narrow stage, Whole picture keeps the whole picture for the steps that follow.
      if (which === 'Whole picture' && narrow) m.follow = false;
    },
  );
function canResume(m: PlayerModel, narrow: boolean, views: number) {
  return narrow && !m.follow && (views === 1 || m.k === 1);
}
/** Resume automatic framing from the whole picture, or from the separate control on a single-view step. */
const CloseUpButton = command('CloseUpButton', (m) => !m.follow, async (m, r) => {
  const { w, h, narrow } = await stageSize(r);
  if (!canResume(m, narrow, (await tourOf(m, w, h)).length)) return;
  await button(r, 'Close-up of each step').click();
  m.follow = true;
  m.tourStop = 0;
  m.k = (await tourOf(m, w, h))[0]!.k;
});
/** The overview: shown on a narrow zoomed stage; it moves to the next close-up at that view's scale. */
const OverviewButton = command('OverviewButton', always, async (m, r) => {
  const overview = r.page.locator('.overview');
  if (!(await overview.isVisible()) || (await overview.isDisabled())) return;
  const {w, h} = await stageSize(r), tour = await tourOf(m, w, h);
  await overview.click();
  m.tourStop = (Math.min(m.tourStop, tour.length - 1) + 1) % tour.length;
  m.k = tour[m.tourStop]!.k;
});
const CopyLink: Cmd = {
  check: always,
  async run(m, r) {
    await r.page.evaluate(() => navigator.clipboard.writeText(''));
    await button(r, 'Copy link').click();
    m.notice = 'Link copied.';
    await verify(m, r, 'CopyLink');
    const copied = new URL(await r.page.evaluate(() => navigator.clipboard.readText()));
    const here = new URL(r.page.url());
    here.searchParams.delete('parentOrigin');
    assert.equal(copied.href, here.href, 'the copied link is this page without parentOrigin');
    assert.equal(copied.searchParams.get('step'), current(m).step);
    for (const s of settingsOfProject(m.project)) assert.equal(copied.searchParams.get(s.id), current(m).values[s.id]);
  },
  toString: () => 'CopyLink',
};
/** A key pressed on the page, or on the focused stage: only the stage takes zoom keys, and once zoomed its arrows pan. */
const Key = (key: string, onStage = false) =>
  command(`Key(${JSON.stringify(key)}${onStage ? ', stage' : ''})`, always, async (m, r) => {
    await r.page.locator(onStage ? '.stage' : '#content').focus();
    await r.page.keyboard.press(key);
    const i = selected(m),
      stepping = !(onStage && m.k > 1);
    if (stepping && key === 'ArrowRight' && neighbour(steps(m), i, 1) !== i) goTo(m, neighbour(steps(m), i, 1));
    // ArrowLeft mirrors Previous, which is disabled on the first step.
    if (stepping && key === 'ArrowLeft' && neighbour(steps(m), i, -1) !== i) goTo(m, neighbour(steps(m), i, -1));
    if (!onStage) {
      if(key==='ArrowRight'&&neighbour(steps(m),i,1)===i) await r.page.waitForTimeout(200);
      return;
    }
    if (key === '+' || key === '=') m.k = kAfter(m.k, 1.6);
    if (key === '-') m.k = kAfter(m.k, 1 / 1.6);
    if (key === '0') {
      m.k = 1;
      if ((await stageSize(r)).narrow) m.follow = false;
    }
  });
/** A point on the stage. The stage has 12 px rounded corners, outside which a pointer is not on it. */
async function stagePoint(r: PlayerReal, u: number, v: number) {
  // Earlier clicks scroll the page; a pointer off the viewport reaches nothing.
  await r.page.locator('.stage').evaluate((e) => e.scrollIntoView({ block: 'center', inline: 'center' }));
  const box = (await r.page.locator('.stage').boundingBox())!,
    view = r.page.viewportSize()!,
    inset = 12;
  // The part of the stage on screen (a short viewport shows only part of it), inside the corners.
  const left = Math.max(box.x, 0) + inset,
    top = Math.max(box.y, 0) + inset,
    right = Math.min(box.x + box.width, view.width) - inset,
    bottom = Math.min(box.y + box.height, view.height) - inset;
  return { x: left + u * (right - left), y: top + v * (bottom - top) };
}
const DoubleClick = (u: number, v: number) =>
  command(`DoubleClick(${u}, ${v})`, always, async (m, r) => {
    const p = await stagePoint(r, u, v);
    await r.page.mouse.dblclick(p.x, p.y);
    m.k = m.k > 1 ? 1 : kAfter(m.k, 2.5);
  });
const CtrlWheel = (dy: number) =>
  command(`CtrlWheel(${dy})`, always, async (m, r) => {
    const p = await stagePoint(r, 0.5, 0.5);
    await r.page.mouse.move(p.x, p.y);
    await r.page.keyboard.down('Control');
    await r.page.mouse.wheel(0, dy);
    await r.page.keyboard.up('Control');
    m.k = kAfter(m.k, Math.exp(-dy / 100));
  });
const Drag = (dx: number, dy: number) =>
  command(`Drag(${dx}, ${dy})`, always, async (_m, r) => {
    const p = await stagePoint(r, 0.5, 0.5);
    await r.page.mouse.move(p.x, p.y);
    await r.page.mouse.down();
    await r.page.mouse.move(p.x + dx, p.y + dy, { steps: 3 });
    await r.page.mouse.up();
  });
const ToggleSources = command('ToggleSources', always, async (m, r) => {
  await r.page.locator('.sources > summary').click();
  m.sources = !m.sources;
});
/** On a narrow page, open or close the steps row in the card; a wide page has no such row, and nothing happens. */
const ToggleSteps = command('ToggleSteps', always, async (_m, r) => {
  const row = r.page.locator('details.rail > summary');
  if (await row.count()) await row.click();
});
const Resize = (width: number, height: number) =>
  command(`Resize(${width}, ${height})`, always, async (m, r) => {
    await r.page.setViewportSize({ width, height });
    const size = await stageSize(r);
    m.tourStop = Math.min(m.tourStop, (await tourOf(m, size.w, size.h)).length - 1);
  });

// Narrower than 200 CSS px a single unbreakable word (a step title) is wider than the column.
const viewportArb = fc.record({ width: fc.integer({ min: 200, max: 1600 }), height: fc.integer({ min: 400, max: 1200 }) });
/** URL text: any code point, plus lone surrogates and the characters URLs treat specially. */
const urlText = fc.string({
  unit: fc.oneof(
    fc.string({ unit: 'binary', minLength: 1, maxLength: 1 }),
    fc.constantFrom('\uD800', '\uDC00', '\0', '&', '=', '#', '%', '+', ' ', '?', '“', '”'),
  ),
});
function initialArb(p: Project) {
  const names = [...new Set(p.scenarios.flatMap((v) => v.trace.steps.map((s) => s.step)))];
  return fc.record({
    values: fc.tuple(
      ...settingsOfProject(p).map((s) =>
        fc.option(fc.oneof(fc.constantFrom(...s.options.map((o) => o.value)), urlText), { nil: undefined }),
      ),
    ),
    step: fc.option(fc.oneof(fc.constantFrom(...names), urlText), { nil: undefined }),
    viewport: viewportArb,
  });
}
function commandArbs(p: Project): fc.Arbitrary<Cmd>[] {
  const settings = settingsOfProject(p);
  return [
    fc.constant(Next),
    fc.constant(Previous),
    fc.constant(StartAgain),
    fc.constant(TryScenario),
    fc.nat({ max: 7 }).map(ClickStep),
    fc.nat({ max: 7 }).map(ClickSegment),
    ...(settings.length
      ? [fc.tuple(fc.nat({ max: settings.length - 1 }), fc.nat({ max: 2 })).map(([s, o]) => ChooseScenario(s, o))]
      : []),
    fc.constant(Back),
    fc.constant(Forward),
    fc.constantFrom('Zoom in', 'Zoom out', 'Whole picture').map((w) => ZoomButton(w as 'Zoom in')),
    fc.constant(CopyLink),
    fc.tuple(fc.constantFrom('ArrowRight', 'ArrowLeft', 'ArrowUp', '+', '=', '-', '0'), fc.boolean()).map(([k, onStage]) => Key(k, onStage)),
    fc.tuple(fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true })).map(
      ([u, v]) => DoubleClick(u, v),
    ),
    fc.integer({ min: -5000, max: 5000 }).map(CtrlWheel),
    fc.tuple(fc.integer({ min: -400, max: 400 }), fc.integer({ min: -400, max: 400 })).map(([x, y]) => Drag(x, y)),
    fc.constant(ToggleSources),
    fc.constant(ToggleSteps),
    viewportArb.map((v) => Resize(v.width, v.height)),
    fc.constant(CloseUpButton),
    fc.constant(OverviewButton),
  ];
}
async function openPlayer(name: string, initial: { values: (string | undefined)[]; step?: string; viewport: { width: number; height: number } }) {
  const p = projects.get(name)!;
  const query = new URLSearchParams();
  settingsOfProject(p).forEach((s, i) => {
    if (initial.values[i] !== undefined) query.set(s.id, initial.values[i]!);
  });
  if (initial.step !== undefined) query.set('step', initial.step);
  // The model reads the URL the way the page does: WHATWG decoding of the same query.
  const q = new URLSearchParams(query.toString()),
    request: Record<string, string> = {};
  for (const s of settingsOfProject(p)) if (q.has(s.id)) request[s.id] = q.get(s.id)!;
  const { entry, notice } = resolveLoad(p, request, q.get('step') ?? undefined);
  const context = await browser.newContext({
    permissions: ['clipboard-read', 'clipboard-write'],
    reducedMotion: 'reduce',
    viewport: initial.viewport,
  });
  context.setDefaultTimeout(5000);
  // A failed opening closes its context too: shrinking reruns failing cases, and each would leave one open.
  try {
    const {page,errors}=await counted(context,`${embed}/${name}.html${query.size ? '?' + query : ''}`);
    const base = (await page.evaluate(() => history.length)) - 1;
    const parsed = (await page.evaluate(() => (window as unknown as { __attaches: number }).__attaches)) - 1;
    const model: PlayerModel = { project: p, entries: [entry], index: 0, notice, k: 1, sources: false, settles: 1, follow: true, tourStop: 0, reached: new Set() };
    const real: PlayerReal = { page, errors, base, parsed };
    await reframe(model, real);
    await verify(model, real, `opening ${page.url()}`);
    return { context, model, real };
  } catch (error) {
    await context.close();
    throw error;
  }
}
/** Model fixtures close their browser context after every fixed or generated run. */
async function withPlayer(name: string, initial: Parameters<typeof openPlayer>[1], run: (model: PlayerModel, real: PlayerReal) => Promise<void>) {
  const {context,model,real}=await openPlayer(name,initial);
  try { await run(model,real); }
  finally { await context.close(); }
}
test('Left at the first story step leaves its picture, URL and settle count unchanged', options, async () => {
  await withPlayer('oauth-pkce', {
    values: [undefined], viewport: {width: 200, height: 400},
  }, async (model,real) => {
    await fc.asyncModelRun(() => ({model, real}), [Key('ArrowLeft'), Key('ArrowLeft')]);
    assert.equal(model.settles, 1);
    assert.equal(model.entries.length, 1);
  });
});
test('crossing the narrow width keeps the same drawing through resize and a scrollbar change', options, async () => {
  await withPlayer('oauth-pkce', {
    values: [undefined], viewport: {width: 200, height: 400},
  }, async (model, real) => {
    await fc.asyncModelRun(() => ({model, real}), [ClickStep(3)]);
    assert.ok((await stageSize(real)).narrow);
    const picture = await real.page.locator('.stage svg:not(.leaving)').elementHandle();
    await fc.asyncModelRun(() => ({model, real}), [Resize(632, 800)]);
    assert.ok(!(await stageSize(real)).narrow);
    await fc.asyncModelRun(() => ({model, real}), [ToggleSources]);
    assert.ok(await picture!.evaluate(svg => svg.isConnected), 'the SVG remains attached across the breakpoint');
    await fc.asyncModelRun(() => ({model, real}), [ClickStep(0)]);
  });
});
test('turning narrow again plans the close-up tour for the size the stage settles at, as a fresh load at that size does', options, async () => {
  // Found by the property test (seed -1591536521): at 632 × 697 the stage is wide and the
  // heading's reserved heights are measured at that width. Narrowing to 252 px turns the stage
  // narrow under those stale heights, so for part of a frame its cap lets it be 140 px tall; the
  // re-measure later in that frame brings it back to 124 px, the size the ResizeObserver last
  // reported, so it never reports it again. The tour must still be planned for 124 px (15 views),
  // not the 140 px it held mid-frame (12), and match what a fresh load at 252 × 683 offers.
  let fresh = '';
  await withPlayer('oauth-pkce', {values: [undefined], viewport: {width: 252, height: 683}}, async (_model, real) => {
    fresh = await real.page.locator('.view-controls > span').innerText();
  });
  await withPlayer('oauth-pkce', {
    values: [undefined], viewport: {width: 200, height: 400},
  }, async (model, real) => {
    await fc.asyncModelRun(() => ({model, real}), [Resize(632, 697), Resize(252, 683)]);
    assert.equal(await real.page.locator('.view-controls > span').innerText(), fresh, 'the resized stage offers the views a fresh load does');
  });
});
test('Next view uses each detail view’s scale after a comparison opening', options, async () => {
  // Explicit comparison labels and a smaller implementation note require different
  // scales regardless of incidental wording or heading placement in a subject lesson.
  await withPlayer('reading-comparison', {
    values: [], step: 'compare', viewport: {width: 320, height: 400},
  }, async (model,real) => {
    const {w, h} = await stageSize(real), tour = await tourOf(model, w, h);
    assert.ok(tour.length > 1 && tour[0]!.k !== tour[1]!.k, 'the fixture changes scale between the opening and first detail view');
    await fc.asyncModelRun(() => ({model, real}), [OverviewButton]);
  });
});

test('a manual zoom after Whole picture leaves a way back to automatic close-ups', options, async () => {
  await withPlayer('oauth-pkce', {values:['yes'],step:'stolen',viewport:{width:200,height:400}}, async (model,real) => {
    const { w, h } = await stageSize(real);
    assert.ok((await tourOf(model, w, h)).length > 1 && model.k > 1);
    await fc.asyncModelRun(() => ({model,real}), [ZoomButton('Whole picture'), DoubleClick(0,0)]);
    assert.ok(!model.follow && model.k > 1);
    await fc.asyncModelRun(() => ({model,real}), [ZoomButton('Whole picture'), CloseUpButton]);
    assert.ok(model.follow && model.k > 1);
  });
});

// oauth-pkce's scenarios have different step lists (only "yes" has an attack), the case the player finds hardest.
for (const [name, runs, maxCommands] of [['oauth-pkce', 10, 40]] as const)
  test(
    `player (${name}): any sequence of reader actions keeps the URL, step list, caption, controls, zoom and history in step with the model`,
    options,
    async () => {
      const p = projects.get(name)!;
      await fc.assert(
        fc.asyncProperty(initialArb(p), fc.commands(commandArbs(p), commandOptions(maxCommands)), async (initial, cmds) => {
          await withPlayer(name, initial, async (model,real) => {
            await fc.asyncModelRun(() => ({ model, real }), cmds);
  });
          // Each case leaves the browser as it found it, so a leak fails here rather than crashing a later case.
          assert.equal(browser.contexts().length, 0, 'browser contexts left open after a case');
        }),
        params(runs),
      );
    },
  );

// Fixed segment, scenario and ending owners share the independent teaching/source model.
test('reader model fixed runs: teaching and source navigation, segments, scenario rebuilding and ending controls', options, async () => {
  const references=projects.get('references')!, list=teachingSpecs(references,{case:'one'}), pkce=projects.get('oauth-pkce')!;
  assert.equal(new Set(list.map(s=>s.caption)).size,list.length,'the teaching steps have distinct captions');
  assert.notEqual(stepsOf(pkce,{attacker:'no'}).length,stepsOf(pkce,{attacker:'yes'}).length,'the attacker adds a source step');
  assert.notEqual(stepsOf(references,{case:'one'}).length,stepsOf(references,{case:'two'}).length,'the second scenario adds a source step');
  assert.equal(teachingSpecs(references,{case:'one'}).length,teachingSpecs(references,{case:'two'}).length,'the teaching inventory stays fixed');
  assert.notEqual(teachingSpecs(references,{case:'one'}).length,teachingSpecs(references,{case:'all'}).length,'all-notes scenario rebuilds the inventory');
  const toEnd = teachingSpecs(projects.get('mr-cache')!, {request:'hit'}).slice(1).map(() => Next);
  const runs = [
    ...[{width:390,height:568},{width:1280,height:800}].flatMap(viewport=>['reader-request','before'].map(step=>({
      name:'mr-cache',values:['hit'],step,viewport,commands:step === 'reader-request' ? toEnd : [Next],
    }))),
    {name:'references',values:['one'],commands:[ClickSegment(0),ClickSegment(1),ClickSegment(0),ClickSegment(1)]},
    {name:'mr-cache',values:['hit'],step:'after',commands:[Next,Key('ArrowRight'),StartAgain]},
    {name:'mr-cache',values:['hit'],step:'request',commands:[TryScenario,ClickSegment(1),Previous]},
    ...[['mr-cache','hit','miss'],['oauth-pkce','no','yes'],['references','one','two'],['references','one','all']].map(([name,from,to])=>({name:name!,values:[from!],commands:[ChooseScenario(0,settingsOfProject(projects.get(name!)!)[0]!.options.findIndex(o=>o.value===to))]})),
  ];
  let placementPoisoned = false;
  for(const run of runs) {
    await withPlayer(run.name, {...run,viewport:'viewport' in run?run.viewport:{width:1280,height:800}}, async (model,real) => {
      await fc.asyncModelRun(()=>({model,real}),run.commands);
      if (run.name === 'mr-cache' && 'step' in run && run.step === 'reader-request' &&
          'viewport' in run && run.viewport.width === 390) {
        assert.ok(isLast(model), 'reach the last teaching stop before poisoning the placement');
        const tryButton = real.page.locator('.player .button.try');
        await tryButton.evaluate(button => document.querySelector('.stepper .primary')!.after(button));
        await assert.rejects(verify(model, real, 'misplaced phone Try'), /Try follows explanation/);
        await tryButton.evaluate(button => document.querySelector('.words > .tools')!.prepend(button));
        await verify(model, real, 'restored phone Try');
        placementPoisoned = true;
      }
    });
  }
  assert.ok(placementPoisoned, 'the ending-control keeper rejects a misplaced phone Try button');
});

test('phone tours cross the actual 600 px stage boundary and retain every resized view’s scale and pan', options, async () => {
  for (const height of [400,1200]) for (const width of [200,390,632]) for (const step of ['stolen','secret']) {
    await withPlayer('oauth-pkce', {values:[undefined],step,viewport:{width,height}}, async (model,real) => {
      if(width===632&&height===1200) assert.ok((await stageSize(real)).w>=NARROW_PX,'the tall desktop stage crosses the actual 600 px boundary');
      const commands = width === 632
        ? [Resize(390,height),DoubleClick(0,0),ZoomButton('Zoom in'),OverviewButton]
        : [Resize(632,height),Resize(width,height),ZoomButton('Zoom in'),OverviewButton];
      await fc.asyncModelRun(() => ({model,real}),commands);
      assert.equal(current(model).step,step);
      const size=await stageSize(real),tour=await tourOf(model,size.w,size.h);
      if(step==='secret') assert.ok(tour.length>1,'the resized source step offers a second view');
      await fc.asyncModelRun(()=>({model,real}),[ZoomButton('Zoom in'),ZoomButton('Whole picture'),CloseUpButton]);
      for(let stop=0;stop<tour.length;stop++) {
        if(stop>0) await real.page.getByRole('button',{name:'Next view',exact:true}).click();
        const actual=(await settledZoom(real.page))??{k:1,x:0,y:0},target=tour[stop]!;
        assert.ok(Math.abs(actual.k-target.k)<1e-4&&Math.abs(actual.x-target.x)<.01&&Math.abs(actual.y-target.y)<.01,`width ${width}, height ${height}, ${step} view ${stop}: ${JSON.stringify(actual)} uses resized tour ${JSON.stringify(target)}`);
      }
    });
  }
});

test(
  'player: from ?attacker=yes&step=attack, choosing "no" falls back to the first step with a notice; Back restores the attack step',
  options,
  async () => {
    await withPlayer('oauth-pkce', { values: ['yes'], step: 'attack', viewport: { width: 700, height: 900 } }, async (model,real) => {
      await fc.asyncModelRun(() => ({ model, real }), [ChooseScenario(0, 1), Back, CopyLink]);
      // Every command ran (a command whose precondition fails is skipped silently), and verify() held after each.
      const first = stepsOf(model.project, { attacker: 'no' })[0]!.step;
      assert.deepEqual(model.entries.map((e) => [e.values.attacker, e.step]), [['yes', 'attack'], ['no', first]]);
      assert.equal(model.index, 0, 'Back returned to the first entry');
      assert.equal(model.notice, 'Link copied.');
  });
  },
);

/** Open a player page with the settle and attach counters installed. */
async function counted(context: import('playwright-core').BrowserContext, url: string, initialise?:(page:Page)=>Promise<unknown>) {
  await context.addInitScript(() => {
    const w = window as unknown as { __settles: number; __attaches: number; __last: unknown };
    w.__settles = 0;
    w.__attaches = 0;
    w.__last = null;
    document.addEventListener('rayner:step', (e) => {
      w.__settles++;
      w.__last = (e as CustomEvent).detail;
    });
    new MutationObserver(records=>{
      for(const r of records) if((r.target as Element).matches?.('.stage')&&r.addedNodes.length) {
        w.__attaches++;
        (window as any).__attachedStep=new URLSearchParams(location.search).get('step');
      }
    }).observe(document,{childList:true,subtree:true});
  });
  const page = await context.newPage();
  await initialise?.(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await visitReader(page, url);
  return { page, errors };
}
/** The latest accepted URL must have a matching resting-step event, including its scenario. */
async function stepReady(page: Page, ids: string[]) {
  await page.waitForFunction(ids => {
    const last = (window as unknown as {__last: {step:string;settings:Record<string,string>} | null}).__last;
    const q = new URLSearchParams(location.search);
    return !document.querySelector('#content.loading, .stage[aria-busy=true]') && last?.step === q.get('step') &&
      Object.keys(last.settings).length === ids.length && ids.every(id => last.settings[id] === q.get(id));
  }, ids, {timeout:30_000});
}
/** Quiet: nothing loading, no animation playing, and no step settled for `ms`. */
async function quiet(page: Page, ms = 300) {
  const deadline = Date.now() + 30_000;
  for (;;) {
    assert.ok(Date.now() < deadline, `reader did not become quiet within 30 seconds: ${page.url()}`);
    const n = await page.evaluate(() => (window as unknown as { __settles: number }).__settles);
    await page.waitForFunction(
      () =>
        !document.getElementById('content')!.classList.contains('loading') &&
        !!document.querySelector('.stepper') &&
        !document.querySelector('.stage[aria-busy=true]'),
      undefined,
      { timeout: Math.max(1, deadline - Date.now()) },
    );
    await page.waitForTimeout(ms);
    if ((await page.evaluate(() => (window as unknown as { __settles: number }).__settles)) === n) return;
  }
}
// The picture on the stage, not one still fading out under reduced motion.
const stagePicture = (page: Page) => page.locator('.stage').evaluate((s) => s.querySelector('svg:not(.leaving)')?.outerHTML);
const scenarioQuery = (p: Project, values: Settings, step: string) => {
  const q = new URLSearchParams();
  for (const s of settingsOfProject(p)) q.set(s.id, values[s.id]!);
  q.set('step', step);
  return q.toString();
};

test('Next across independent examples reuses the original drawings with motion enabled', options, async () => {
  await readerContext({ reducedMotion: 'no-preference' }, async context => {
    const { page, errors } = await counted(context, `${embed}/playback-probe.html?step=step-4`);
    const runs = () => page.evaluate(() => (window as any).__sceneRuns);
    await quiet(page);
    assert.equal(await runs(), 1, 'a still next step needs no background run');
    const first = await stagePicture(page);
    await page.getByRole('button', { name: 'Next step', exact: true }).click();
    await stepReady(page, []);
    await quiet(page);
    assert.equal(await runs(), 1, 'no playback or preparation of the following still');
    assert.equal(new URL(page.url()).searchParams.get('step'), 'step-5');
    const next = await stagePicture(page);
    assert.notEqual(next, first);
    const direct = await counted(context, `${embed}/playback-probe.html?step=step-5`);
    assert.equal(next, await stagePicture(direct.page));
    assert.deepEqual([...errors, ...direct.errors], []);
  });
});

test('player: readiness waits for a 1000 ms asynchronous drawing and a later step reuses it', options, async () => {
  await readerContext({reducedMotion:'reduce'}, async context => {
    const {page,errors}=await counted(context,`${embed}/playback-probe.html?step=step-0&renderDelay=1000`);
    assert.equal(await page.evaluate(()=>(window as any).__renderDelays),1,'the asynchronous drawing finished');
    assert.equal(await page.evaluate(()=>(window as any).__settlesBeforeDrawing),0,'no early step-ready event');
    await page.locator('.steps button').nth(1).click();
    await stepReady(page,[]);
    assert.equal(await page.evaluate(()=>(window as any).__renderDelays),1,'navigation reused the finished drawing');
    assert.equal(await page.evaluate(()=>(window as any).__last.step),'step-1');
    const fresh=await counted(context,`${embed}/playback-probe.html?step=step-1`);
    assert.equal(await stagePicture(page),await stagePicture(fresh.page));
    assert.deepEqual([...errors,...fresh.errors],[]);
  });
});

test('player: mutation-observer microtask navigation rejects stale step events and attachments', options, async () => {
  await readerContext({reducedMotion:'reduce'}, async context => {
    const {page,errors}=await counted(context,`${embed}/oauth-pkce.html?attacker=yes`);
    const seen=await page.evaluate(async()=>{
      const buttons=['secret','authorize'].map(step=>document.querySelector<HTMLButtonElement>(`.steps button[data-step="${step}"]`) !);
      const name=(index:number)=>buttons[index]!.dataset.step!;
      const jump=(index:number)=>new Promise<void>(resolve=>{
        const ready=(event:Event)=>{if((event as CustomEvent).detail.step===name(index)){document.removeEventListener('rayner:step',ready);resolve();}};
        document.addEventListener('rayner:step',ready);buttons[index]!.click();
      });
      await jump(0);
      const picture=()=>document.querySelector('.stage svg:not(.leaving)')!.innerHTML;
      const pictures:Record<string,string>={[name(0)]:picture()};
      await jump(1);pictures[name(1)]=picture();await jump(0);
      let depth=0,redirects=0;const completed:boolean[]=[];
      const events:Array<{depth:number;step:string;url:string|null;settings:unknown;query:unknown}>=[];
      const attachments:Array<{depth:number;html:string;url:string|null}>=[];
      const onStep=(event:Event)=>{const detail=(event as CustomEvent).detail,q=new URLSearchParams(location.search);events.push({depth,step:detail.step,url:q.get('step'),settings:detail.settings,query:{attacker:q.get('attacker')}});};
      document.addEventListener('rayner:step',onStep);
      const native=Element.prototype.replaceChildren;
      Element.prototype.replaceChildren=function(this:Element,...nodes:Parameters<typeof native>){
        if(this.matches('.stage')) {
          const svg=nodes.find((n):n is SVGSVGElement=>n instanceof SVGSVGElement&&!n.classList.contains('leaving'));
          if(svg) attachments.push({depth,html:svg.innerHTML,url:new URLSearchParams(location.search).get('step')});
        }
        return native.apply(this,nodes);
      };
      try {
        for(depth=0;depth<22;depth++) {
          await jump(0);
          const eventAt=events.length,paintAt=attachments.length;
          const observer=new MutationObserver(()=>{
            if(new URLSearchParams(location.search).get('step')!==name(1))return;
            observer.disconnect();let remaining=depth;
            const redirect=()=>{if(remaining-->0)queueMicrotask(redirect);else {redirects++;buttons[0]!.click();}};
            redirect();
          });
          observer.observe(document.getElementById('content')!,{subtree:true,childList:true,attributes:true,characterData:true});
          buttons[1]!.click();
          await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
          observer.disconnect();
          completed.push(events.slice(eventAt).some(e=>e.step===name(0)&&e.url===name(0))&&attachments.slice(paintAt).some(p=>p.url===name(0)&&p.html===pictures[name(0)]));
        }
      } finally {Element.prototype.replaceChildren=native;document.removeEventListener('rayner:step',onStep);}
      return {pictures,events,attachments,redirects,completed};
    });
    assert.equal(seen.redirects,22,'every microtask depth triggered navigation');
    assert.deepEqual(seen.completed,Array(22).fill(true),'every redirect finished on its requested picture and step');
    assert.ok(seen.events.length>=22,'every redirect produced a resting step');
    assert.ok(seen.attachments.length>=22,'every redirect attached a picture');
    for(const event of seen.events){assert.equal(event.step,event.url,`stale event at microtask depth ${event.depth}`);assert.deepEqual(event.settings,event.query);}
    for(const paint of seen.attachments)assert.equal(paint.html,seen.pictures[paint.url!],`stale attachment at microtask depth ${paint.depth}`);
    assert.deepEqual(errors,[]);
  });
});

// Phone close-ups (app/embed-closeup.ts). On a 390 px page each step opens on the close-up
// Node works out for it, whether reached by a link or by Next with motion on, and the two
// rest on the same picture; on a desktop page no step is zoomed.
test(
  'phone close-ups: at 390 × 844 every step opens on its close-up, by link or by Next with motion; at 1280 × 900 none is zoomed',
  options,
  async () => {
    for (const name of ['mr-cache', 'exgit', 'oauth-pkce']) {
      const p = projects.get(name)!;
      // mr-cache's two scenarios, exgit's first and PKCE's with the attacker (issue #21): diagram, code and card changes.
      const scenarios = name === 'mr-cache' ? p.scenarios : name === 'exgit' ? p.scenarios.slice(0, 1) : p.scenarios.filter((v) => v.values.attacker === 'yes');
      for (const v of scenarios) {
        const list = v.trace.steps,
          layouts = await stepLayouts(v.Scene);
        const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference' });
        const desk = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
        try {
          const a = await counted(phone, `${embed}/${name}.html?${scenarioQuery(p, v.values, list[0]!.step)}`);
          const d = await counted(desk, `${embed}/${name}.html?${scenarioQuery(p, v.values, list[0]!.step)}`);
          for (let i = 0; i < list.length; i++) {
            const step = list[i]!.step;
            if (i > 0) {
              for (const page of [a.page, d.page]) {
                if (neighbour(stepsOf(p, v.values), i - 1, 1) === i)
                  await page.locator('.stepper button[aria-label="Next step"]').click();
                else {
                  // Enter the source path explicitly; its remaining Next
                  // transitions retain the original full-step coverage.
                  const target = page.locator(`.steps button[data-step="${step}"]`);
                  const rail = page.locator('details.rail:not([open]) > summary');
                  if (await rail.count()) await rail.click();
                  if (!await target.isVisible())
                    await page.locator('.supporting:not([open]) > summary').click();
                  await target.click();
                }
              }
            }
            await Promise.all([quiet(a.page), quiet(d.page)]);
            const size = await a.page.locator('.stage').evaluate((s) => { const r = s.getBoundingClientRect(); return { w: r.width, h: r.height }; });
            assert.ok(size.w < NARROW_PX);
            const tour = closeUps(layouts.get(step), size.w, size.h), want = tour[0]!;
            const t = await settledZoom(a.page);
            const where = `${name} ${JSON.stringify(v.values)} ${step}`;
            if (want.k === 1) assert.equal(t, null, where);
            else
              assert.ok(
                t && Math.abs(t.k - want.k) < 1e-4 * want.k && Math.abs(t.x - want.x) < 0.01 && Math.abs(t.y - want.y) < 0.01,
                `${where}: painted ${JSON.stringify(t)}, close-up ${JSON.stringify(want)}`,
              );
            assert.equal(await a.page.locator('.overview').isVisible(), tour.length > 1 && want.k > 1, `${where}: overview needs another view`);
            // Hold still: the picture Next rests on is the picture a link to the step shows, close-up and all.
            const rested = await stagePicture(a.page);
            const b = await phone.newPage();
            await visitReader(b, `${embed}/${name}.html?${scenarioQuery(p, v.values, step)}`);
            await quiet(b);
            assert.equal(await stagePicture(b), rested, `${where}: Next and a link rest on different pictures`);
            await b.close();
            // Desktop: unchanged, the whole picture at every step, no overview, no close-up control.
            assert.equal(zoomOf(await paintedView(d.page)), null, where);
            assert.equal(await d.page.locator('.overview').isHidden(), true);
            assert.equal(await d.page.locator('button[aria-label="Close-up of each step"]').isHidden(), true);
          }
          assert.deepEqual([...a.errors, ...d.errors], []);
        } finally {
          await phone.close();
          await desk.close();
        }
      }
    }
  },
);

// Issue #21: at 390 × 844, PKCE's `authorize` caption says the verifier stays with the client
// and is not sent, as the note under the request says, and the first step's caption describes deriving the
// challenge; both were close-ups the reader had to hunt for (7th of 7, 4th of 6). Next view
// now goes first to what the step emphasised, so one press, by touch or by keyboard, shows each.
test('phone: one press of Next view shows what PKCE\'s captions point at, emphasised close-ups first', options, async () => {
  const p = projects.get('oauth-pkce')!,
    v = p.scenarios.find((c) => c.values.attacker === 'yes')!,
    layouts = await stepLayouts(v.Scene);
  const evidence: Record<string, Box> = {
    secret: await restingBox(v.Scene, 'secret', (scene) => wordsOutsideCards(scene, 'code_verifier', 'SHA-256')),
    authorize: await restingBox(v.Scene, 'authorize', (scene) => labelsSaying(scene, 'verifier not sent')),
  };
  await readerContext({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'no-preference' }, async context => {

    const { page, errors } = await counted(context, `${embed}/oauth-pkce.html?attacker=yes&step=secret`);
    await quiet(page);
    const { w, h } = await page.locator('.stage').evaluate((s) => { const r = s.getBoundingClientRect(); return { w: r.width, h: r.height }; });
    const count = page.locator('.view-controls>span'),
      nextView = page.getByRole('button', { name: 'Next view', exact: true });
    const near = (a: ReturnType<typeof zoomOf>, b: { k: number; x: number; y: number }) =>
      !!a && Math.abs(a.k - b.k) < 1e-4 * b.k && Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01;
    const shows = async (box: Box) => {
      const z = await settledZoom(page),
        view = z && viewBox(z, w, h);
      return !!view && box[0] >= view[0] - 1e-3 && box[2] <= view[2] + 1e-3 && box[1] >= view[1] - 1e-3 && box[3] <= view[3] + 1e-3;
    };
    for (const [i, step] of ['secret', 'authorize'].entries()) {
      if (i > 0) {
        // Next, with motion: it moves to the next step, as before.
        await page.locator('.stepper').getByRole('button', { name: 'Next step', exact: true }).click();
        await page.waitForURL(/step=authorize/);
        await quiet(page);
      }
      const tour = closeUps(layouts.get(step), w, h);
      assert.ok(near(await settledZoom(page), tour[0]!), `${step} opens on its first close-up`);
      assert.equal(await count.innerText(), `View 1 of ${tour.length}`);
      // What the caption points at is in the opening close-up, or one press away.
      const atOnce = await shows(evidence[step]!);
      // One press, a tap on the first step and the keyboard on the second, moves to the next close-up.
      if (i === 0) await nextView.tap();
      else {
        await nextView.focus();
        await page.keyboard.press('Enter');
      }
      await until(async () => near(zoomOf(await paintedView(page)), tour[1]!), `${step}: view 2`);
      assert.equal(await count.innerText(), `View 2 of ${tour.length}`);
      assert.equal(new URL(page.url()).searchParams.get('step'), step, 'Next view keeps the step');
      assert.ok(atOnce || (await shows(evidence[step]!)), `${step}: view 1 or 2 shows ${JSON.stringify(evidence[step])}`);
    }
    assert.deepEqual(errors, []);
  });
});

// Every scene run draws into an SVG root the page creates, and a kept picture is a copy
// (cloneNode creates nothing). So when a stage picture was created tells whether the
// player re-ran the scene for it: Next should play a run prepared while the reader was
// on the previous step, and a step seen before should come back as a copy.
test(
  'player, motion on: Next plays a run prepared before the tap, and a revisited step is a copy, not a re-run',
  options,
  async () => {
    // Adding the cached path animates beside the original. The following
    // null comparison is a still. Exercise both, plus the reference path.
    for (const [name, reference, start] of [
      ['oauth-pkce', false, 0], ['mr-cache', false, 0], ['mr-cache', false, 1], ['mr-cache', true, 0],
    ] as const) {
    const p = projects.get(name)!, v = p.scenarios[0]!;
    const list = v.trace.steps.filter(s => (s.meta.kind === 'detail') === reference).slice(start);
    assert.ok(list.length >= 2);
    if (name === 'mr-cache' && !reference) assert.equal(list[1]!.step, start === 0 ? 'reader-outcome' : 'cached-null');
    // Resting copies retain the label geometry needed to recompute clipping.
    await readerContext({ viewport: { width: 1280, height: 1100 }, reducedMotion: 'no-preference' }, async context => {
      await context.addInitScript(() => {
        const born = new WeakMap<Node, number>(),
          w = window as unknown as { __shown: Array<{ at: number; born: number | null }> };
        w.__shown = [];
        const create = Document.prototype.createElementNS;
        Document.prototype.createElementNS = function (this: Document, ...args: Parameters<typeof create>) {
          const node = create.apply(this, args);
          born.set(node, performance.now());
          return node;
        } as typeof create;
        new MutationObserver((records) => {
          for (const r of records)
            if ((r.target as Element).matches?.('.player .stage'))
              for (const n of r.addedNodes) if (n.nodeName === 'svg') w.__shown.push({ at: performance.now(), born: born.get(n) ?? null });
        }).observe(document, { childList: true, subtree: true });
      });
      const { page, errors } = await counted(context, `${embed}/${name}.html?${scenarioQuery(p, v.values, list[0]!.step)}`);
      /** Run `act`, wait for the player to settle, and return the stage pictures shown meanwhile. */
      const shownDuring = async (act: () => Promise<void>) => {
        await quiet(page);
        const [t, n] = await page.evaluate(() => [performance.now(), (window as unknown as { __settles: number }).__settles]);
        await act();
        await page.waitForFunction((n) => (window as unknown as { __settles: number }).__settles > n, n, { timeout: 30_000 });
        const shown = await page.evaluate((t) => (window as unknown as { __shown: Array<{ at: number; born: number | null }> }).__shown.filter((s) => s.at > t), t);
        return { t, shown };
      };
      const next = await shownDuring(() => page.locator('.stepper button[aria-label="Next step"]').click());
      assert.ok(next.shown.length >= 1, 'Next showed a picture');
      if (list[1]!.step === 'cached-null') {
        assert.equal(next.shown.length, 1, 'a still goes straight to its recorded picture');
      } else {
        if (list[1]!.step === 'reader-outcome') assert.ok(next.shown.length > 1, 'the cached path is revealed in motion');
        assert.ok(next.shown[0]!.born !== null && next.shown[0]!.born < next.t, `Next's first picture was drawn after the tap: ${JSON.stringify(next)}`);
      }
      for (const i of [0, 1]) {
        const back = await shownDuring(() => page.locator(`.steps button[data-step="${list[i]!.step}"]`).click());
        assert.ok(back.shown.length >= 1, `step ${list[i]!.step} showed a picture`);
        assert.equal(back.shown.at(-1)!.born, null, `step ${list[i]!.step} was drawn again, not copied: ${JSON.stringify(back)}`);
      }
      assert.deepEqual(errors, []);
  });
    }
  },
);

const earlyControls = (page: Page, actions: string[]) => page.addInitScript((actions: string[]) => {
  const w = window as unknown as { __early: number };
  w.__early = 0;
  // Look for the primary button before the requested step settles and sets its final label.
  const observer = new MutationObserver(() => {
    if (!document.querySelector('.stepper button.primary')) return;
    observer.disconnect();
    for (const a of actions) {
      const b = document.querySelector<HTMLButtonElement>(`button[aria-label="${a}"]`);
      if (b) b.click();
      else document.getElementById('content')!.dispatchEvent(new KeyboardEvent('keydown', { key: a, bubbles: true }));
      w.__early++;
    }
  });
  observer.observe(document, { childList: true, subtree: true });
}, actions);
test('pre-ready Previous, Left and Next retain the first teaching permalink', options, async () => {
  await readerContext({reducedMotion:'reduce',permissions:['clipboard-read','clipboard-write']}, async context => {
    const actions=['Previous step','ArrowLeft','Next step'];
    const {page,errors}=await counted(context,`${embed}/oauth-pkce.html?step=stolen`,page=>earlyControls(page,actions));
    assert.equal(await page.evaluate(()=>(window as unknown as {__early:number}).__early),actions.length);
    assert.deepEqual(errors,[]);
    assert.equal(new URL(page.url()).searchParams.get('step'),'stolen');
  });
});

// Commands fired in a burst, without waiting for the player: scenario changes race
// navigation while a new scenario's trace is still being computed.
type Burst = { kind: 'scenario'; setting: number; option: number } | { kind: 'next' | 'prev' | 'back' | 'forward' | 'left' | 'right' } | { kind: 'step'; i: number };
const burstArb = (p: Project) =>
  fc.array(
    fc.record({
      action: fc.oneof(
        fc.record({ kind: fc.constant('scenario' as const), setting: fc.nat({ max: Math.max(0, settingsOfProject(p).length - 1) }), option: fc.nat({ max: 2 }) }),
        fc.record({ kind: fc.constantFrom('next' as const, 'prev' as const, 'back' as const, 'forward' as const, 'left' as const, 'right' as const) }),
        fc.record({ kind: fc.constant('step' as const), i: fc.nat({ max: 7 }) }),
      ),
      // Same task, next microtask-free turn, or a short pause.
      gap: fc.constantFrom(0, 1, 5, 20, 60, 250, 600),
    }),
    { minLength: 1, maxLength: 12 },
  );
for (const motion of ['reduce', 'no-preference'] as const)
  test(
    `player (motion ${motion}): any burst of scenario changes and navigation, unawaited, ends with the URL, choice, list, caption and picture all on one scenario and step`,
    options,
    async () => {
      const choices = new Map(projects).set('playback-probe', playbackProbe);
      const starts = ['oauth-pkce', 'exgit', 'mr-cache', 'playback-probe'].flatMap(name => choices.get(name)!.scenarios.flatMap(v => v.trace.steps.map(step => ({ name, values: v.values, step: step.step }))));
      const early = fc.array(fc.constantFrom('Next step', 'Previous step', 'Whole picture', 'Copy link', 'Zoom in', 'Zoom out', 'ArrowRight', 'ArrowLeft', '+', '0'), {
        minLength: 1,
        maxLength: 8,
      });
      const inputs = fc.oneof(fc.constant(starts.find(s => s.name === 'playback-probe')!), fc.constantFrom(...starts)).chain(start => fc.tuple(fc.constant(start), fc.oneof(
        fc.constant([{ action: { kind: 'step' as const, i: 1 }, gap: 0 }, { action: { kind: 'step' as const, i: 0 }, gap: 0 }]),
        fc.constant([{ action: { kind: 'next' as const }, gap: 250 }, { action: { kind: 'next' as const }, gap: 0 }]),
        fc.constant([{ action: { kind: 'next' as const }, gap: 0 }]), burstArb(choices.get(start.name)!))));
      await fc.assert(
        // A phone-sized page as well as Playwright's default: whether 1280 × 720 gives a narrow stage
        // depends on the fonts, which wrap the header differently on CI.
        fc.asyncProperty(inputs, early, fc.constantFrom(undefined, { width: 390, height: 844 }), fc.scheduler(), async ([start, burst], earlyActions, viewport, scheduler) => {
          const { name, values: initialValues, step } = start, p = choices.get(name)!, ids = settingsOfProject(p).map(s => s.id);
          const actions=name==='playback-probe'?[{action:{kind:'next' as const},gap:250},{action:{kind:'next' as const},gap:0},...burst]:burst;
          await readerContext({ reducedMotion: motion, ...(viewport && { viewport }) }, async context => {

            // Schedule the player's zero-delay yields (preloading and step boundaries),
            // retaining the browser's native animation clock and paint timing.
            await context.exposeFunction('__playerYield', () => scheduler.schedule(Promise.resolve(), 'player yield'));
            await context.addInitScript(() => {
              const native = window.setTimeout.bind(window);
              window.setTimeout = ((callback: TimerHandler, delay?: number, ...args: unknown[]) =>
                native(() => {
                  const run = () => { if (typeof callback === 'function') callback(...args); };
                  if (!delay) void (window as unknown as { __playerYield(): Promise<void> }).__playerYield().then(run);
                  else run();
                }, delay)) as typeof window.setTimeout;
            });
            const { page, errors } = await scheduler.waitFor(counted(context, `${embed}/${name}.html?${scenarioQuery(p, initialValues, step)}`, page=>earlyControls(page,earlyActions)));
            assert.equal(await page.evaluate(() => (window as unknown as { __early: number }).__early), earlyActions.length);
            assert.deepEqual(errors, []);
            assert.equal(new URL(page.url()).searchParams.get('step'), step, 'early controls keep the requested step');
            const whole=page.getByRole('button',{name:'Whole picture',exact:true});
            // On a narrow stage Whole picture also turns close-ups off for the steps that follow,
            // so the fresh link compared below gets the same press.
            const closeUpsOff = await whole.isVisible() && await page.locator('.stage.narrow').count() > 0;
            if(await whole.isVisible()) await whole.click();
            await scheduler.waitFor(page.evaluate(
              async ({ burst, settings, paths }) => {
                const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
                // At rest on the last step Next is Start again, named otherwise: no Next step to press, as when it was disabled.
                const button = (n: string) => document.querySelector<HTMLButtonElement>(`button[aria-label="${n}"]`);
                const key = (k: string) =>
                  document.getElementById('content')!.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
                // Back must not leave the player's document: count Backs not yet committed.
                const nav = (window as unknown as { navigation: { currentEntry: { index: number } } }).navigation;
                let queued = 0,
                  seenIndex = nav.currentEntry.index;
                for (const { action: a, gap } of burst) {
                  const w = window as any, runs = w.__sceneRuns;
                  const at=new URLSearchParams(location.search).get('step');
                  const query=new URLSearchParams(location.search);
                  const inventory=paths.find(row=>Object.entries(row.values).every(([id,value])=>query.get(id)===value))!;
                  const nextStep=inventory.next[at!];
                  const expectedNext=a.kind==='next'&&!document.querySelector('#content.loading')&&button('Next step')?.disabled===false?nextStep!==at?nextStep:undefined:undefined;
                  if (nav.currentEntry.index !== seenIndex) [queued, seenIndex] = [0, nav.currentEntry.index];
                  // A Back still to land restarts the scene itself, so it would be blamed on this Next.
                  const continuing = a.kind === 'next' && queued === 0 && inventory.raw.indexOf(nextStep!)===inventory.raw.indexOf(at!)+1 && !!document.querySelector('.stage[aria-busy=true]') && w.__attachedStep === new URLSearchParams(location.search).get('step');
                  if (a.kind === 'scenario') {
                    const s = settings[a.setting];
                    const input = s && document.querySelector<HTMLInputElement>(`input[name="${s.id}"][value="${s.options[a.option % s.options.length]}"]`);
                    input?.click();
                  } else if (a.kind === 'next') button('Next step')?.click();
                  else if (a.kind === 'prev') button('Previous step')!.click();
                  else if (a.kind === 'back') {
                    if (nav.currentEntry.index - queued > 0) {
                      queued++;
                      history.back();
                    }
                  }
                  else if (a.kind === 'forward') history.forward();
                  else if (a.kind === 'left') key('ArrowLeft');
                  else if (a.kind === 'right') key('ArrowRight');
                  else if (a.kind === 'step') document.querySelectorAll<HTMLButtonElement>('.steps button')[a.i]?.click();
                  if(expectedNext&&new URLSearchParams(location.search).get('step')!==expectedNext) throw new Error('Next did not advance exactly one step');
                  if(continuing&&runs!==undefined) {
                    await new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())));
                    if(w.__sceneRuns!==runs) throw new Error('mid-motion Next restarted the scene');
                  }
                  if (gap) await pause(gap);
                }
              },
              {
                burst: actions as { action: Burst; gap: number }[],
                settings: settingsOfProject(p).map((s) => ({ id: s.id, options: s.options.map((o) => o.value) })),
                paths: p.scenarios.map(v=>{const list=stepsOf(p,v.values);return {values:v.values,raw:list.map(s=>s.step),next:Object.fromEntries(list.map((s,i)=>[s.step,list[neighbour(list,i,1)]!.step]))};}),
              },
            ));
            await scheduler.waitFor(stepReady(page, ids));
            // Quiet still drains unawaited history traversal; it is not the render-completion oracle.
            await scheduler.waitFor(quiet(page));
            await scheduler.waitFor(stepReady(page, ids));
            const seen = await page.evaluate(observe, ids);
            const values = Object.fromEntries(ids.map((id) => [id, seen.urlScenario[id]!])) as Settings;
            const list = stepsOf(p, values),
              at = list.findIndex((s) => s.step === seen.urlStep);
            assert.ok(at >= 0, `URL step ${seen.urlStep} is not a step of ${JSON.stringify(values)}`);
            assert.deepEqual(
              {
                checked: seen.checked,
                list: seen.list,
                current: seen.current,
                caption: seen.caption,
                last: seen.last,
                errors,
              },
              {
                checked: seen.urlScenario,
                list: presentedSteps(list).map((s) => s.step),
                current: [seen.urlStep],
                caption: list[at]!.caption,
                last: { step: seen.urlStep, settings: seen.urlScenario },
                errors: [],
              },
            );
            // Ledger P5: include post-hold additions in the resting picture a fresh link shows.
            const fresh = await scheduler.waitFor(counted(context, `${embed}/${name}.html?${scenarioQuery(p, values, seen.urlStep!)}`));
            assert.deepEqual(fresh.errors,[]);
            const freshWhole = fresh.page.getByRole('button', { name: 'Whole picture', exact: true });
            if (closeUpsOff && await freshWhole.isVisible()) {
              await freshWhole.click();
              await settledZoom(fresh.page);
            }
            assert.equal(await stagePicture(page), await stagePicture(fresh.page), 'stage picture');
  });
        }),
        params(12),
      );
    },
  );

// ---------------------------------------------------------------------------
// reportHeight, in real cross-origin frames. Each frame's `parent` is wrapped
// (it is a [Replaceable] window attribute) so every postMessage the child makes
// is recorded with its target origin, including any the browser would drop.
interface Post {
  msg: { type?: unknown; version?: unknown; height?: unknown };
  origin: string;
}
async function recordPosts(context: import('playwright-core').BrowserContext) {
  await context.addInitScript(() => {
    if (window.parent === window) return;
    const real = window.parent,
      posts: { msg: unknown; origin: string }[] = [];
    (window as unknown as { __posts: typeof posts }).__posts = posts;
    (window as unknown as { parent: unknown }).parent = {
      postMessage(msg: unknown, origin: string) {
        posts.push({ msg: JSON.parse(JSON.stringify(msg)), origin });
        real.postMessage(msg, origin);
      },
    };
  });
}
const postsOf = (frame: Frame) => frame.evaluate(() => (window as unknown as { __posts: Post[] }).__posts);
type HeightAction =
  | { kind: 'sources' | 'next' | 'prev' | 'away' | 'back' }
  | { kind: 'scenario'; option: number }
  | { kind: 'resize'; width: number; height: number };
const heightActions = fc.array(
  fc.oneof(
    fc.record({ kind: fc.constantFrom('sources' as const, 'next' as const, 'prev' as const, 'away' as const, 'back' as const) }),
    fc.record({ kind: fc.constant('scenario' as const), option: fc.nat({ max: 2 }) }),
    fc.record({ kind: fc.constant('resize' as const), width: fc.integer({ min: 200, max: 1600 }), height: fc.integer({ min: 300, max: 1200 }) }),
  ),
  { minLength: 1, maxLength: 10 },
);
/** Act inside the frame through the DOM, so nothing scrolls the host as a Playwright click would. */
async function heightAct(page: Page, frame: Frame, a: HeightAction) {
  if (a.kind === 'resize') return page.setViewportSize({ width: a.width, height: a.height });
  if (a.kind === 'away') return page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  if (a.kind === 'back') return page.evaluate(() => scrollTo(0, 0));
  await frame.evaluate((a) => {
    if (a.kind === 'sources') document.querySelector<HTMLElement>('.sources > summary')!.click();
    // On the last step Next is Start again, named otherwise; pressing nothing there is as before.
    else if (a.kind === 'next') document.querySelector<HTMLButtonElement>('button[aria-label="Next step"]')?.click();
    else if (a.kind === 'prev') document.querySelector<HTMLButtonElement>('button[aria-label="Previous step"]')!.click();
    else if (a.kind === 'scenario') {
      const inputs = document.querySelectorAll<HTMLInputElement>('.scenario input');
      inputs[a.option % inputs.length]?.click();
    }
  }, a);
}
/** The frame's last posted height, its content root's height and the host's iframe height, once they agree (or after 5 s). */
async function heightsSettle(page: Page, frame: Frame) {
  let last: { posted: unknown; content: number; iframe: string } | undefined;
  for (const until = Date.now() + 5000; Date.now() < until; await page.waitForTimeout(50)) {
    const { posted, content } = await frame.evaluate(() => ({
      // The resize messages; the frame also reports each settled step (player-guidance G4).
      posted: (window as unknown as { __posts: Post[] }).__posts.filter((p) => p.msg.type === 'rayner:resize').at(-1)?.msg.height,
      content: Math.ceil(document.getElementById('content')!.getBoundingClientRect().height),
    }));
    const iframe = await page.locator('iframe').evaluate((f) => (f as HTMLIFrameElement).style.height);
    last = { posted, content, iframe };
    if (posted === content && iframe === content + 'px') return last;
  }
  return last!;
}
test(
  'reportHeight: after any mix of sources, scenario, step, viewport and scroll changes, the last posted height equals the content root\'s height, every resize message is a new height the host accepts, and every other message is a step report it accepts',
  options,
  async () => {
    const { resizeHeight, stepDetail } = await import('../../app/embed-protocol.ts');
    await fc.assert(
      fc.asyncProperty(heightActions, async (actions) => {
        hostBody = `<!doctype html><style>body{margin:0}</style>${loader('a', 'oauth-pkce')}<div style="height:4000px"></div>`;
        await readerContext({ reducedMotion: 'reduce', viewport: { width: 700, height: 800 } }, async context => {

          await recordPosts(context);
          const page = await context.newPage();
          await page.goto(host);
          const frame = await readyFrame(page, 'oauth-pkce');
          for (const a of actions) {
            await heightAct(page, frame, a);
            // An offscreen cross-origin frame may not render, so it can only be held to this once visible.
            const visible = await page.locator('iframe').evaluate((f) => {
              const r = f.getBoundingClientRect();
              return r.bottom > 0 && r.top < innerHeight;
            });
            if (visible) {
              const h = await heightsSettle(page, frame);
              assert.deepEqual(h, { posted: h.content, content: h.content, iframe: h.content + 'px' }, `after ${JSON.stringify(a)}`);
            }
          }
          await heightAct(page, frame, { kind: 'back' });
          const h = await heightsSettle(page, frame);
          assert.deepEqual(h, { posted: h.content, content: h.content, iframe: h.content + 'px' }, 'back in view');
          const all = await postsOf(frame),
            posts = all.filter((p) => p.msg.type === 'rayner:resize'),
            source = {} as MessageEventSource;
          // Every other message is a step report the loader accepts, to the same origin.
          for (const p of all.filter((p) => p.msg.type !== 'rayner:resize'))
            assert.ok(p.origin === host && stepDetail({ origin: host, source, data: p.msg }, host, source), JSON.stringify(p));
          for (const [i, p] of posts.entries()) {
            assert.equal(resizeHeight({ origin: host, source, data: p.msg }, host, source), p.msg.height, JSON.stringify(p));
            if (i) assert.notEqual(p.msg.height, posts[i - 1]!.msg.height, `posts ${i - 1} and ${i} repeat a height`);
          }
  });
      }),
      params(10),
    );
  },
);

/**
 * parentOrigin values labelled by construction, not by the page's own check: exact origins (the
 * host's, others as URL gives them, an IPv6 one), near misses the docs reject, arbitrary text that
 * cannot be an HTTP(S) origin, and no parentOrigin at all.
 */
const parentOriginArb = (hostOrigin: string) =>
  fc.oneof(
    fc.oneof(fc.constant(hostOrigin), fc.webUrl().map((u) => new URL(u).origin), fc.constant('http://[::1]')).map((value) => ({ value, exact: true })),
    fc
      .oneof(
        fc.constantFrom(
          '*',
          'null',
          '',
          ' ',
          hostOrigin + '/',
          hostOrigin + '/path',
          hostOrigin + '?q',
          hostOrigin + '#h',
          ' ' + hostOrigin,
          hostOrigin + ' ',
          hostOrigin.toUpperCase(),
          hostOrigin.replace('http:', 'HTTP:'),
          hostOrigin.replace('http://', 'http://user:pw@'),
          'http://127.0.0.1:80',
          'https://example.com:443',
          'file://',
          'data:text/html,x',
          'javascript:alert(1)',
          'ws://127.0.0.1',
        ),
        fc.string({ unit: 'binary' }).filter((v) => !/^https?:/i.test(v)),
      )
      .map((value) => ({ value, exact: false })),
    fc.constant({ value: undefined, exact: false }),
  );
test(
  'framed with any parentOrigin: messages go to exactly that origin when it is an exact HTTP(S) origin and nowhere otherwise; the footer\'s "Open the explainer" link shows with or without parentOrigin and opens this step and scenario without it',
  options,
  async () => {
    await fc.assert(
      fc.asyncProperty(parentOriginArb(host), fc.boolean(), async ({ value, exact }, toggle) => {
        const src = `${embed}/oauth-pkce.html${value === undefined ? '' : '?' + new URLSearchParams({ parentOrigin: value })}`;
        hostBody = `<!doctype html><iframe title="t" src="${src.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" style="width:600px;height:640px;border:0"></iframe>`;
        await readerContext({ reducedMotion: 'reduce' }, async context => {

          await recordPosts(context);
          const page = await context.newPage();
          await page.goto(host);
          const frame = await readyFrame(page, 'oauth-pkce');
          if (toggle) await frame.evaluate(() => document.querySelector<HTMLElement>('.sources > summary')!.click());
          await page.waitForTimeout(100);
          const posts = await postsOf(frame);
          assert.deepEqual([...new Set(posts.map((p) => p.origin))], exact ? [value] : [], `parentOrigin ${JSON.stringify(value)}`);
          // player-tile T3: in any frame the footer's way out opens this page at the reader's step
          // and scenario, in a new tab, without parentOrigin.
          const out = await frame.evaluate(() => ({
            links: [...document.querySelectorAll<HTMLAnchorElement>('.player > .foot a.open')].map((a) => ({ href: a.href, target: a.target, text: a.textContent })),
            page: location.origin + location.pathname,
            step: document.querySelector<HTMLElement>('.steps [aria-current=step]')?.dataset.step,
            attacker: document.querySelector<HTMLInputElement>('input[name=attacker]:checked')?.value,
          }));
          assert.equal(out.links.length, 1, `parentOrigin ${JSON.stringify(value)}`);
          const href = new URL(out.links[0]!.href);
          assert.deepEqual(
            { path: href.origin + href.pathname, step: href.searchParams.get('step'), attacker: href.searchParams.get('attacker'), parentOrigin: href.searchParams.has('parentOrigin'), target: out.links[0]!.target, text: out.links[0]!.text },
            { path: out.page, step: out.step, attacker: out.attacker, parentOrigin: false, target: '_blank', text: 'Open the explainer' },
            `parentOrigin ${JSON.stringify(value)}`,
          );
          assert.ok(out.step && out.attacker, `the player shows a step and a scenario: ${JSON.stringify(out)}`);
  });
      }),
      {
        ...params(16),
        // Always: the host itself, its nearest miss (a trailing slash), and no parentOrigin.
        examples: [
          [{ value: host, exact: true }, false],
          [{ value: host + '/', exact: false }, false],
          [{ value: undefined, exact: false }, false],
        ],
      },
    );
  },
);

// #21: readable labels are insufficient when a caption's evidence is in another view.
// Exercise the visible route to that evidence, rather than only asserting the zoom scale.
test('PKCE mobile views expose the derivation and the unsent verifier without advancing the step', options, async () => {
  const project = projects.get('oauth-pkce')!;
  for (const scenario of project.scenarios) {
    const targets = new Map<string, number[][]>();
    await new scenario.Scene({
      skipUntil: Infinity,
      async frame() {},
      async stepEnd(scene, step) {
        if (!['secret', 'authorize'].includes(step.name)) return;
        const found: number[][] = [];
        const walk = (m: import('../../src/index.ts').Mobject) => {
          const label = labelOf(m);
          // The unsent verifier is said in the authorize message's note ("verifier not sent").
          if (label && (step.name === 'secret' ? ['code_verifier', 'code_challenge'].includes(label.text) : label.text.includes('not sent'))) {
            const box = m.box();
            if (box) found.push(toView(box, scene.frame.box()!));
          }
          for (const child of m.children) walk(child);
        };
        for (const m of scene.mobjects) walk(m);
        targets.set(step.name, found);
      },
    }).run();
    await readerContext({ viewport: { width: 390, height: 844 }, reducedMotion: scenario.values.attacker === 'yes' ? 'no-preference' : 'reduce' }, async context => {

      const page = await context.newPage();
      await visitReader(page, `${embed}/oauth-pkce.html?attacker=${scenario.values.attacker}&step=secret`);
      for (const step of ['secret', 'authorize']) {
        if (step === 'authorize') await page.locator('.stepper').getByRole('button', { name: 'Next step', exact: true }).click();
        await quiet(page);
        assert.equal(new URL(page.url()).searchParams.get('step'), step);
        assert.ok(await page.locator('.view-help').isVisible());
        assert.equal(await page.getByRole('button', {name: 'Next view', exact: true}).getAttribute('aria-describedby'),
          await page.locator('.view-help').getAttribute('id'), 'view navigation announces how it differs from step navigation');
        assert.match(await page.locator('.view-help').innerText(), /Next step continues the explanation/);
        const size = await page.locator('.stage').evaluate((s) => { const r = s.getBoundingClientRect(); return { w: r.width, h: r.height }; });
        const count = Number((await page.locator('.view-controls>span').innerText()).match(/of (\d+)/)![1]);
        assert.ok(count > 1);
        const evidence = targets.get(step)!;
        assert.ok(evidence.length > 0, `${step}: the fixture must contain the named evidence`);
        const seen = new Set<number>();
        for (let i = 0; i < count; i++) {
          assert.equal(await page.locator('.view-controls>span').innerText(), `View ${i + 1} of ${count}`);
          const zoom = await settledZoom(page);
          assert.ok(zoom, 'the view is zoomed');
          const visible = viewBox(zoom, size.w, size.h);
          for (const [j, box] of evidence.entries()) {
            // Include the full referenced label, not only its centre. The viewBox
            // serializer rounds by 0.001 SVG units (0.000001 scene units).
            const slack = 1e-6;
            if (box[0]! >= visible[0] - slack && box[2]! <= visible[2] + slack &&
                box[1]! >= visible[1] - slack && box[3]! <= visible[3] + slack) seen.add(j);
          }
          const control = page.getByRole('button', { name: 'Next view', exact: true });
          const rect = await control.boundingBox();
          assert.ok(rect && rect.height >= 44, 'touch target is at least 44 px tall');
          await control.focus();
          await page.keyboard.press('Enter');
          await settledZoom(page);
          assert.equal(new URL(page.url()).searchParams.get('step'), step, 'view navigation keeps the step');
        }
        assert.equal(seen.size, evidence.length, `${step}: every referenced label is reachable`);
      }
      await page.getByRole('button', { name: 'Whole picture', exact: true }).click();
      await settledZoom(page);
      assert.ok(await page.locator('.view-controls').isVisible());
      assert.ok(await page.getByRole('button', { name: 'Whole picture', exact: true }).isHidden(), 'Whole picture shows only while zoomed');
      assert.equal(zoomOf(await paintedView(page)), null);
  });
  }
});


test('the PKCE attack opens with the stolen-code, guessed-verifier and rejection arrows visible on a phone', options, async () => {
  const scenario = projects.get('oauth-pkce')!.scenarios.find((v) => v.values.attacker === 'yes')!;
  const ids = ['message:S->X#0', 'message:X->S#0', 'message:S->X#1'];
  const boxes = await restingBox(scenario.Scene, 'attack', (scene) => {
    const arrows = scene.familyMembers().filter((m) => ids.includes(m.key ?? ''));
    assert.equal(arrows.length, 3, 'all three narrative arrows must exist');
    return arrows;
  });
  for (const width of [320, 390]) {
    await readerPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce' }, `${embed}/oauth-pkce.html?attacker=yes&step=attack`, async page => {
      await quiet(page);
      const stageRect = await page.locator('.stage').boundingBox();
      const mapRect = await page.locator('.overview').boundingBox();
      assert.ok(stageRect);
      assert.equal(await page.locator('.overview').count(), 1);
      assert.ok(await page.locator('.overview').isHidden() || (mapRect && mapRect.y >= stageRect.y + stageRect.height), 'an absent or below-picture map leaves every attack arrow unobscured');
      const seen = await page.locator('.stage svg:not(.leaving)').evaluate((svg, b) => {
        const matrix = (svg as SVGSVGElement).getScreenCTM()!;
        const stage = svg.parentElement!.getBoundingClientRect();
        const a = new DOMPoint(b[0] * 1000, -b[3] * 1000).matrixTransform(matrix);
        const z = new DOMPoint(b[2] * 1000, -b[1] * 1000).matrixTransform(matrix);
        return { actual: [a.x, a.y, z.x, z.y], viewport: [stage.left, stage.top, stage.right, stage.bottom] };
      }, boxes);
      const [l, t, r, b] = seen.actual, [vl, vt, vr, vb] = seen.viewport;
      assert.ok(l! >= vl! - 1 && t! >= vt! - 1 && r! <= vr! + 1 && b! <= vb! + 1,
        `width ${width}: opening must contain the complete attack, not an unrelated card: ${JSON.stringify(seen)}`);
      assert.equal(await page.locator('[aria-current=step]').first().getAttribute('data-step'), 'attack');
    });
  }
});

test('source tours show the token-cap calculation and send()’s answer in every scenario', options, async () => {
  const {TIMES} = await import('../../scenes/explainers/token-bucket/example.ts');
  const {reviewSubjects} = await import('../../tools/lib/explain-review-scene.ts');
  const {storyFrames,reviewStoryScenario,inspectStoryFrame,covered} = await import('../../tools/lib/explain-story-review.ts');
  const roles = {
    'token-bucket': ['request:R9','name:R9','arrival:R9','request:R10','name:R10','arrival:R10','balance:refill:R10',
      'balance:found:R10','balance:spend:R10','balance:cap','balance:label','balance:value'],
    'state-machine': ['readyState','socket:ready','Event','socket:event','Result','socket:result'],
  };
  const page = await browser.newPage();
  let scenarios=0,stepWidths=0,authoredSteps=0,labelChecks=0;
  try {
    for(const id of ['token-bucket','state-machine'] as const){
      const project = projects.get(id)!;
      assert.deepEqual(project.scenarios.map(v=>v.values),id==='token-bucket'?
        [{rate:'1'},{rate:'2'},{rate:'4'}]:[{when:'connecting'},{when:'closing'}]);
      const sourceStep = id==='token-bucket'?'later':'answer';
      const companion = await reviewSubjects(project);
      assert.deepEqual(companion.filter(c=>c.step===sourceStep&&!c.settings).flatMap(c=>c.targets.map(t=>'key' in t?t.key:t.text)),roles[id]);
      const claims = await reviewSubjects(project);
      for(const scenario of project.scenarios){
        let nativeChecked=false;
        await new scenario.Scene({ skipUntil: Infinity, async frame(){},async stepEnd(scene,step){
          if(step.name!==sourceStep && !(id==='state-machine' && step.name==='source'))return;
          const members=scene.familyMembers();
          const keyed=(key:string)=>{
            const found=members.filter(m=>m.key===key);
            assert.equal(found.length,1,`unique native role ${key}`);return found[0]!;
          };
          const text=(key:string,value:string)=>{
            const m=keyed(key);assert.ok(m instanceof Text);assert.equal(m.text,value);
          };
          if(id==='token-bucket'){
            // R9 spends the last token at 2/s, finds none at 1/s and leaves one at 4/s.
            const rate=Number(scenario.values.rate), arrival=TIMES[9]!;
            const found=Math.min(5,(rate===4?1:0)+(arrival-1)*rate), after=found-1;
            text('balance:cap','  tokens = min(5,');text('balance:label','Tokens left');
            text('balance:value',String(after));text('arrival:R9','t = 1');text('arrival:R10',`t = ${arrival}`);
            // R10's box holds its answer; its name is written under it.
            assert.deepEqual(keyed('request:R10').family().filter((m):m is Text=>m instanceof Text).map(m=>m.text),['200']);
            text('name:R10','R10');
            const dot=keyed('balance:found:R10').center(),drop=keyed('balance:spend:R10').box()!;
            assert.ok(Math.abs(dot[0]-1.6)<1e-6&&Math.abs(dot[1]-(-3.87+found*4.44/5))<1e-6);
            assert.ok(Math.abs(drop[1]-(-3.87+after*4.44/5))<1e-6&&Math.abs(drop[3]-dot[1])<1e-6);
            assert.equal(scene.stateJson().tokens,after);
          }else{
            // A send() on a new socket throws; one after close() returns without sending.
            const early=scenario.values.when==='connecting', ready=early?'CONNECTING':'CLOSING';
            if(step.name==='source'){
              const box=keyed(`send:box:${early?'throw':'return'}`).box()!;
              assert.ok(box[2]>box[0]&&box[3]>box[1]);
              // The excerpt revisits the call without rewinding the socket.
              const excerpt = scenario.trace.steps.find(s => s.step === 'source')!;
              assert.deepEqual(excerpt.state, scenario.trace.steps.find(s => s.step === 'answer')!.after);
              assert.equal(scene.stateJson().ready, early ? 'OPEN' : 'CLOSED');
              return;
            }
            text('socket:ready',ready);text('socket:event','send()');
            text('socket:result',early?'throws InvalidStateError':'returns, sends nothing');
            const ring=keyed(`socket:ring:${ready}`).box()!,state=keyed(ready).box()!;
            assert.ok(ring[0]<=state[0]&&ring[1]<=state[1]&&ring[2]>=state[2]&&ring[3]>=state[3]);
            assert.equal(scene.find('send:source'),undefined);
            assert.equal(scene.stateJson().ready,ready);
          }
          nativeChecked=true;
        }}).run();
        assert.equal(nativeChecked,true);
        // Keep the production reviewer: every main and source step, both
        // widths, all reachable tour stops, plus the independent 320px openings.
        const rows=await reviewStoryScenario(page,`${embed}/${id}.html`,scenario,claims);
        assert.deepEqual(rows.map(r=>[r.step,r.width]),[390,1180].flatMap(width=>scenario.trace.steps.map(s=>[s.step,width])));
        for(const row of rows.filter(r=>r.step===sourceStep))assert.ok(roles[id].every(role=>row.targets.includes(role)));
        stepWidths+=rows.length;authoredSteps+=2*scenario.trace.steps.length;
        // A claim bound to settings (token-bucket's cap note, drawn only where the wait passes five)
        // is an obligation of its own scenarios, as the production reviewer applies it.
        const applicable=claims.filter(c=>Object.entries(c.settings??{}).every(([k,v])=>scenario.values[k]===v));
        const frame=(await storyFrames(scenario.Scene,applicable)).get(sourceStep)!;
        const indices=new Set(frame.targets.filter(t=>roles[id].includes(t.name)).flatMap(t=>t.indices));
        const labels=frame.labels.filter(label=>label.indices.some(index=>indices.has(index)));
        assert.equal(labels.length,id==='token-bucket'?9:6,'exact caption-label inventory');
        const readable=new Set<number>();
        await page.setViewportSize({width:390,height:844});
        await page.goto(`${embed}/${id}.html?${new URLSearchParams({...scenario.values,step:sourceStep})}`);
        await page.waitForFunction(step=>(window as unknown as {raynerReviewStep?:string}).raynerReviewStep===step&&
          !document.querySelector('#content.loading')&&!document.querySelector('svg.leaving'),sourceStep);
        const visited=new Set<string>();
        for(let n=0;n<=frame.records.length;n++){
          const seen=await inspectStoryFrame(page,frame);
          assert.ok(seen.viewBox,'the served native SVG has a viewBox');
          if(visited.has(seen.viewBox))break;visited.add(seen.viewBox);
          for(const [i,label] of labels.entries()){
            const ink=label.indices.map(index=>seen.ink.find(p=>p.index===index)!);
            if(ink.every(p=>p.visible&&p.complete&&covered(p.box,[seen.viewport]))){
              const pixels=label.size*Math.min(...ink.map(p=>p.scale));
              assert.ok(pixels>=12-1e-6,`${id}/${JSON.stringify(scenario.values)}: ${label.text} reads at ${pixels}px`);
              readable.add(i);
            }
          }
          const next=page.locator('.view-controls > button').first();
          if(!await next.isVisible()||!await next.isEnabled())break;
          await next.click();await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
        }
        assert.equal(readable.size,labels.length,'every named source label has a complete readable tour stop');
        labelChecks+=readable.size;scenarios++;
      }
    }
  }finally{await page.close();}
  // Every step of every scenario at both widths, whatever each scene's step count.
  assert.equal(scenarios,5);assert.equal(stepWidths,authoredSteps);assert.equal(labelChecks,39);
});

test('both pen drawings retain every construction mark and its readable count through source tours', options, async () => {
  const {reviewSubjects} = await import('../../tools/lib/explain-review-scene.ts');
  const {storyFrames,reviewStoryScenario,inspectStoryFrame,covered} = await import('../../tools/lib/explain-story-review.ts');
  const project=await collectProject('scenes/explainers/pen-and-pencil',{write:false});
  assert.deepEqual(project.scenarios.map(v=>v.values),[{hand:'first'},{hand:'second'}]);
  assert.deepEqual((await reviewSubjects(project)).filter(c => c.step === 'marks'),[{step:'marks',targets:[
    {key:'construction:marks',paint:'stroke'},{key:'construction:tally'},
  ]}]);
  await buildExplainer(project,join(folder,'pen-and-pencil.html'));
  const claims=await reviewSubjects(project);
  const page=await browser.newPage();
  let layout:number[][]|undefined,scenarios=0,stepWidths=0,readableCounts=0;
  try{
    for(const scenario of project.scenarios){
      let strokes=0,wordBoxes=0;
      await new scenario.Scene({ skipUntil: Infinity, async frame(){},async stepEnd(scene,step){
        if(step.name!=='marks')return;
        const members=scene.familyMembers(),marks=members.filter(m=>m.key==='construction:marks'),
          tallies=members.filter(m=>m.key==='construction:tally');
        assert.equal(marks.length,1);assert.equal(tallies.length,1);
        assert.deepEqual(scene.stateJson().marks,{outlines:40,filled:13,words:8});
        assert.deepEqual(tallies[0]!.family().filter((m):m is Text=>m instanceof Text).map(m=>m.text),
          ['40 outlines · 13 filled shapes · 8 words']);
        // Each period has four plank sides, four event sides, a ring, string,
        // dot and two reserved word boxes. The final stroke traces the rail.
        const paths=marks[0]!.children;
        assert.equal(paths.length,53);
        const boxes=paths.map(m=>{
          assert.ok(m instanceof VMobject);assert.equal(m.subpaths.length,1);
          assert.equal(m.style.stroke,'#5b8fd0');assert.equal(m.style.strokeOpacity,0.85);
          assert.ok(m.style.strokeWidth>0);assert.equal(m.style.fill,'none');
          assert.equal(m.style.drawFraction??1,1);assert.ok(m.style.opacity>0.99);strokes++;return m.box()!;
        });
        const union=(bs:Box[]):Box=>[Math.min(...bs.map(b=>b[0])),Math.min(...bs.map(b=>b[1])),
          Math.max(...bs.map(b=>b[2])),Math.max(...bs.map(b=>b[3]))];
        const centers:number[]=[];
        for(let period=0;period<4;period++){
          const first=period*13;
          for(const [side,word] of [[0,11],[4,12]]){
            const outer=union(boxes.slice(first+side!,first+side!+4)),inner=boxes[first+word!]!;
            assert.ok(inner[0]>=outer[0]&&inner[1]>=outer[1]&&inner[2]<=outer[2]&&inner[3]<=outer[3]);
            wordBoxes++;
          }
          const ring=boxes[first+8]!,dot=boxes[first+10]!;
          assert.ok(dot[0]>ring[0]&&dot[1]>ring[1]&&dot[2]<ring[2]&&dot[3]<ring[3]);
          centers.push((ring[0]+ring[2])/2);
        }
        assert.ok(centers.slice(1).every((x,i)=>x>centers[i]!));
        const rail=boxes[52]!;
        for(let period=0;period<4;period++){
          const ring=boxes[period*13+8]!;
          assert.ok(rail[0]<=ring[2]&&rail[2]>=ring[0]&&rail[1]<=ring[3]&&rail[3]>=ring[1],
            'the rail meets each laid-out marker ring');
        }
        const points=paths.map(m=>Array.from((m as VMobject).subpaths[0]!));
        if(layout)assert.deepEqual(points,layout,'changing the hand keeps all laid-out marks fixed');else layout=points;
      }}).run();
      assert.equal(strokes,53);assert.equal(wordBoxes,8);
      const rows=await reviewStoryScenario(page,`${embed}/pen-and-pencil.html`,scenario,claims);
      assert.deepEqual(rows.map(r=>[r.step,r.width]),[390,1180].flatMap(width=>scenario.trace.steps.map(s=>[s.step,width])));
      for(const row of rows.filter(r=>r.step==='marks'))
        assert.ok(row.targets.includes('construction:marks')&&row.targets.includes('construction:tally'));
      stepWidths+=rows.length;
      const frame=(await storyFrames(scenario.Scene,claims)).get('marks')!,
        target=frame.targets.find(t=>t.name==='construction:marks')!,tally=frame.targets.find(t=>t.name==='construction:tally')!;
      assert.equal(target.indices.length,53,'all meaningful construction strokes must reach paint review');
      const labels=frame.labels.filter(l=>l.indices.some(i=>tally.indices.includes(i)));
      assert.equal(labels.length,1);
      await page.setViewportSize({width:390,height:844});
      await page.goto(`${embed}/pen-and-pencil.html?${new URLSearchParams({...scenario.values,step:'marks'})}`);
      await page.waitForFunction(()=>(window as unknown as {raynerReviewStep?:string}).raynerReviewStep==='marks'&&
        !document.querySelector('#content.loading')&&!document.querySelector('svg.leaving'));
      const visited=new Set<string>();let readable=false;
      for(let n=0;n<=frame.records.length;n++){
        const seen=await inspectStoryFrame(page,frame);assert.ok(seen.viewBox);
        if(visited.has(seen.viewBox))break;visited.add(seen.viewBox);
        const ink=labels[0]!.indices.map(i=>seen.ink.find(p=>p.index===i)!);
        if(ink.every(p=>p.visible&&p.complete&&covered(p.box,[seen.viewport]))){
          const pixels=labels[0]!.size*Math.min(...ink.map(p=>p.scale));
          assert.ok(pixels>=12-1e-6,`${scenario.values.hand}: construction count reads at ${pixels}px`);readable=true;
        }
        const next=page.locator('.view-controls > button').first();
        if(!await next.isVisible()||!await next.isEnabled())break;
        await next.click();await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
      }
      assert.equal(readable,true);readableCounts++;scenarios++;
    }
  }finally{await page.close();}
  assert.equal(scenarios,2);assert.equal(stepWidths,32);assert.equal(readableCounts,2);
});

// ---------------------------------------------------------------------------
// Issue #96, narrowed: the stage's size is a function of the scenario and the page's size, and on a
// narrow stage a step's close-up is a function of the scenario, the step and that size, not of the
// path that reached them. Only the inputs the burst property's counterexample
// implicated are generated (scenario switches, step picks and viewport resizes, with short gaps), so
// shrinking lands on the shortest path whose resting framing differs from a fresh link's.
type Resting = { size: [number, number]; view: string };
/** The stage once its size and painted view hold for several frames in a row. */
async function restingView(page: Page): Promise<Resting> {
  let last = '', same = 0;
  for (let i = 0; i < 200; i++) {
    const now = await page.evaluate(() => new Promise<string>((r) => requestAnimationFrame(() => {
      const stage = document.querySelector('.stage')!, box = stage.getBoundingClientRect();
      r(JSON.stringify({ size: [Math.round(box.width), Math.round(box.height)], view: stage.querySelector('svg:not(.leaving)')?.getAttribute('viewBox') ?? '' }));
    })));
    same = now === last ? same + 1 : 0;
    last = now;
    if (same >= 8) return JSON.parse(now) as Resting;
  }
  throw new Error(`the stage never held still: ${last}`);
}
test('player: the stage’s size, and on a narrow stage a step’s close-up, are what a fresh link opens with, whatever path reached them', options, async () => {
  const names = ['oauth-pkce', 'exgit', 'mr-cache', 'quotient-familial', 'token-bucket'];
  const sizes = [{ width: 1280, height: 720 }, { width: 390, height: 844 }, { width: 900, height: 700 }];
  const starts = names.flatMap((name) => projects.get(name)!.scenarios.flatMap((v) => v.trace.steps.map((step) => ({ name, values: v.values, step: step.step }))));
  const action = fc.oneof(
    fc.record({ kind: fc.constant('scenario' as const), setting: fc.nat(1), option: fc.nat(3) }),
    fc.record({ kind: fc.constant('step' as const), i: fc.nat(9) }),
    fc.record({ kind: fc.constant('resize' as const), size: fc.constantFrom(...sizes) }),
  );
  await fc.assert(
    // The path ends on a scenario or step: that framing is a step's opening, which a fresh link
    // defines. A resize after a step has settled keeps the reader's scale and pan (StageZoom), which
    // the player model's properties check.
    fc.asyncProperty(fc.constantFrom(...starts), fc.constantFrom(...sizes),
      fc.tuple(fc.array(fc.record({ action, gap: fc.constantFrom(0, 50, 300) }), { maxLength: 4 }), fc.record({ action: action.filter((a) => a.kind !== 'resize'), gap: fc.constantFrom(0, 50, 300) })).map(([path, last]) => [...path, last]),
      async (start, viewport, actions) => {
        const p = projects.get(start.name)!, ids = settingsOfProject(p).map((s) => s.id);
        await readerContext({ reducedMotion: 'reduce', viewport }, async (context) => {
          const { page, errors } = await counted(context, `${embed}/${start.name}.html?${scenarioQuery(p, start.values, start.step)}`);
          let size = viewport, before = '';
          for (const { action: a, gap } of actions) {
            before = page.url();
            if (a.kind === 'resize') { size = a.size; await page.setViewportSize(size); }
            else await page.evaluate(({ a, settings }) => {
              if (a.kind === 'scenario') {
                const s = settings[a.setting % Math.max(1, settings.length)];
                if (s) document.querySelector<HTMLInputElement>(`input[name="${s.id}"][value="${s.options[a.option % s.options.length]}"]`)?.click();
              } else document.querySelectorAll<HTMLButtonElement>('.steps button')[a.i]?.click();
            }, { a, settings: settingsOfProject(p).map((s) => ({ id: s.id, options: s.options.map((o) => o.value) })) });
            if (gap) await page.waitForTimeout(gap);
          }
          await stepReady(page, ids);
          await quiet(page);
          // Only a step that opened last has its opening framing: a press that changed nothing (the
          // scenario already chosen) leaves the earlier step, and a resize since then keeps its zoom.
          fc.pre(page.url() !== before);
          const reached = await restingView(page);
          const url = new URL(page.url()), values = Object.fromEntries(ids.map((id) => [id, url.searchParams.get(id)!])) as Settings;
          assert.deepEqual(errors, []);
          // A fresh link opened at the final size, in its own context: a page resized after it settles
          // keeps its zoom (StageZoom), so it would not be a fresh link at that size.
          await readerContext({ reducedMotion: 'reduce', viewport: size }, async (freshContext) => {
            const fresh = await counted(freshContext, `${embed}/${start.name}.html?${scenarioQuery(p, values, url.searchParams.get('step')!)}`);
            await stepReady(fresh.page, ids);
            await quiet(fresh.page);
            assert.deepEqual(fresh.errors, []);
            const opened = await restingView(fresh.page), where = `${url.search} at ${size.width} × ${size.height}`;
            assert.deepEqual(reached.size, opened.size, `stage size, ${where}`);
            // A narrow stage opens each step on its own close-up, so the framing is the step's. A wide
            // stage keeps the reader's zoom across steps and widths, as the player model checks.
            if (reached.size[0] < NARROW_PX) assert.equal(reached.view, opened.view, `close-up, ${where}`);
          });
        });
      }),
    // The shrunk counterexample it found (#96): from attacker=yes at “stolen”, switching to attacker=no
    // kept the smaller stage. The second example, a resize just before the switch, guards the oracle:
    // it failed only while the fresh link was resized after it settled. The third crosses NARROW_PX and
    // switches at once: the narrow redraw, aborted by the switch, rejected a promise no one held.
    params(12, { examples: [
      [{ name: 'mr-cache', values: { request: 'miss' }, step: 'request' }, sizes[0]!, [{ action: { kind: 'resize', size: sizes[1]! }, gap: 0 }, { action: { kind: 'scenario', setting: 0, option: 0 }, gap: 0 }]],
      [{ name: 'oauth-pkce', values: { attacker: 'yes' }, step: 'stolen' }, sizes[1]!, [{ action: { kind: 'resize', size: sizes[0]! }, gap: 0 }, { action: { kind: 'step', i: 1 }, gap: 0 }]],
      [{ name: 'oauth-pkce', values: { attacker: 'yes' }, step: 'stolen' }, sizes[0]!, [{ action: { kind: 'scenario', setting: 0, option: 1 }, gap: 0 }]],
      [{ name: 'oauth-pkce', values: { attacker: 'yes' }, step: 'stolen' }, sizes[0]!, [{ action: { kind: 'resize', size: sizes[1]! }, gap: 0 }, { action: { kind: 'scenario', setting: 0, option: 1 }, gap: 0 }]],
    ] as [typeof starts[number], typeof sizes[number], { action: { kind: 'scenario'; setting: number; option: number } | { kind: 'step'; i: number } | { kind: 'resize'; size: typeof sizes[number] }; gap: 0 | 50 | 300 }[]][] }),
  );
});
