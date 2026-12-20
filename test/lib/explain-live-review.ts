import { openReviewReader } from '../../tools/lib/review-reader.ts';
// Offline model probes, separate from the served story inventory. The model runs in Node.
// Playwright renders the resulting drawing with the same sink at the actual stage size.
// This test harness is never included in the player or counted as reader navigation.
import { build } from 'esbuild';
import { restingDrawing } from '../../app/embed-zoom.ts';
import { stepLayouts } from '../../app/embed-closeup.ts';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import type { Frame, Page } from 'playwright-core';
import { machinesOf, logStart, runLive, stepWords, stepQuery } from '../../explain/internal.ts';
import type { Scene, Sink } from '../../src/index.ts';
import { SENT, acceptedLog, outcomes } from '../../tools/lib/explain-event-log.ts';
import type { LogStart } from '../../explain/live.ts';
import { READ_PX } from '../../app/embed-closeup.ts';
import { MIN_PX, PHONE_VIEWPORT, REVIEW_VIEWPORTS, STAGE_PX } from '../../tools/lib/review-sizes.ts';
import { covered, inspectStoryFrame, storyFrame, storyMemory, verifyStoryTargets } from '../../tools/lib/explain-story-review.ts';
import type { StoryFrame, StoryMemory, StoryView } from '../../tools/lib/explain-story-review.ts';
import type { Project } from '../../tools/lib/explain-project.ts';
import { readableOpeningLabel } from '../../tools/lib/explain-review-plan.ts';
import { liveVisits } from '../../tools/lib/explain-live-plan.ts';
import type { LiveStateReview } from '../../tools/lib/explain-review-plan.ts';
export { liveVisits, liveReviewPlan } from '../../tools/lib/explain-live-plan.ts';

type Scenario = Project['scenarios'][number];

/** Off-path state, shortest probe history and evidence for its drawing. */
export interface LiveSubject {
  step: string;
  from: LogStart;
  sent: string[];
  frame: StoryFrame;
  outcomes: ReturnType<typeof outcomes>;
}

/**
 * Plan off-path model probes. Run to the authored step in Node, apply each test
 * sequence and compare the newly emphasised or changed artwork with the resting
 * picture. If the stage is unchanged, inspect the machine's views instead.
 */
export async function liveSubjects(scenario: Scenario): Promise<LiveSubject[]> {
  const subjects: LiveSubject[] = [];
  for (const [step, live] of scenario.live ?? []) {
    assert.ok(scenario.trace.steps.some((s) => s.step === step), `live step ${step} is not in the trace`);
    const resting = await runLive(scenario.Scene, step, live, []);
    const base = logStart(resting.machine, resting.rest);
    if (!base) continue;
    const shown = {...resting.shown};
    if (base.from === 'start' && resting.machine.spec.result) delete shown.result;
    for (const sent of liveVisits(resting.machine, base.state, shown)) {
      const name = `${step} after [${sent.join(', ')}]`;
      let memory: StoryMemory | undefined, frame: StoryFrame | undefined;
      const capture: Sink = {
        async frame(scene: Scene) {
          const views = machinesOf(scene)[live.index]!.spec.views;
          frame = (await storyFrame(scene, name, memory!, [], views.map((v) => ({ name: `view: ${v.key ?? 'machine'}`, objects: [v] })))).frame;
        },
      };
      await runLive(scenario.Scene, step, live, sent, { sink: capture, from: base.from, onRest: (scene) => (memory = storyMemory(scene)) });
      assert.ok(frame, `${name}: the run drew no picture`);
      const state = acceptedLog(live.machine, base.state, sent).states.at(-1)!;
      subjects.push({ step, from: base.from, sent, frame, outcomes: outcomes(live.machine, state) });
    }
  }
  return subjects;
}

/** Geometry-only context size, or the best actually painted required label size. Missing required labels retain a zero rather than disappearing. */
function labelPixels(labels: StoryFrame['labels'], views: StoryView[], required = false, alternatives: StoryFrame['alternatives'] = []): { text: string; px: number }[] {
  return labels.flatMap((label) => {
    const best = Math.max(0, ...views.map((v) => {
      const ink = label.indices.flatMap(index => {
        const carriers = required ? alternatives?.find(group => group.includes(index)) ?? [index] : [index];
        const paint = v.ink.find(p => carriers.includes(p.index) && p.visible && p.complete &&
          (!required || p.painted) && covered(p.box, [v.viewport]));
        return paint ? [paint] : [];
      });
      if (!ink.length || ink.length !== label.indices.length) return 0;
      return label.size * Math.min(...ink.map((p) => p.scale));
    }));
    return best > 0 || required ? [{ text: label.text, px: best }] : [];
  });
}


// Only static source is evaluated in the browser. Pass records as structured arguments.
let renderer: Promise<string> | undefined;
function probeRenderer() {
  return renderer ??= build({
    stdin: { resolveDir: import.meta.dirname, contents: `
      import { ReaderSink, ReaderView, stageSize } from '../../app/embed-zoom.ts';
      import { NARROW_PX, closeUps } from '../../app/embed-closeup.ts';
      export function paint({drawing, layout}) {
        const stage=document.querySelector('.stage');
        const view=new ReaderView(stage);
        const small=stage.clientWidth<NARROW_PX;
        const container=document.createElement('div');
        const sink=new ReaderSink(container,{realtime:false},box=>view.view(box),new AbortController().signal);
        sink.rest({...drawing,labels:new Map(drawing.labels)});
        stage.querySelector('svg').replaceWith(container.querySelector('svg'));
        const tour=small?closeUps(layout,...stageSize(stage)):[];
        document.dispatchEvent(new CustomEvent('rayner:step',{detail:{step:'probe'}}));
        return {length:tour.length, show:i=>view.paint(tour[i],false)};
      }` },
    bundle:true, format:'iife', globalName:'probe', write:false, minify:true,
  }).then(r => '(() => {'+r.outputFiles[0]!.text+';return probe.paint})()');
}

export async function reviewLiveStates(
  page: Page,
  url: string,
  scenario: Scenario,
  subjects: readonly LiveSubject[],
  directory?: string,
  framed = false,
): Promise<LiveStateReview[]> {
  let reader: Frame = page.mainFrame();
  const layouts = await stepLayouts(scenario.Scene);
  const results: LiveStateReview[] = [];
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const settle = () => reader.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
  for (const viewport of (framed ? [PHONE_VIEWPORT] : REVIEW_VIEWPORTS)) {
    await page.setViewportSize(viewport);
    for (const [n, subject] of subjects.entries()) {
      const name = `${subject.step} after [${subject.sent.join(', ')}]`, where = `${name} at ${viewport.width}px`;
      const link = `${url}?${stepQuery(scenario.values, subject.step)}`;
      reader = await openReviewReader(page, link, framed);
      await reader.waitForSelector('[data-ready=true]');
      await settle();
      assert.equal(await reader.evaluate(() => innerWidth), viewport.width, 'review must use the declared viewport');
      const step = scenario.trace.steps.find((s) => s.step === subject.step)!;
      assert.equal(await reader.locator('.caption').innerText(), stepWords(step).caption, `${where}: caption`);
      assert.equal(new URL(reader.url()).searchParams.has(SENT),false);
      assert.equal(await reader.locator('[data-event]').count(),0);
      assert.equal(await reader.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${where}: page overflows`);
      const live = scenario.live!.get(subject.step)!;
      const {scene} = await runLive(scenario.Scene,subject.step,live,subject.sent,{from:subject.from});
      const drawing = restingDrawing(scene);
      const paint = await reader.evaluateHandle(await probeRenderer());
      const tour = await paint.evaluateHandle((draw, args) => {
        if (typeof draw !== 'function') throw new Error('Invalid probe renderer');
        return draw(args) as { length: number; show(index: number): void };
      }, {
        drawing:{...drawing,labels:[...drawing.labels]}, layout:layouts.get(subject.step),
      });
      await settle();
      // Inspect context label geometry without adding narrative paint obligations.
      const frame = subject.frame,
        measured = { ...frame, measure: [...(frame.measure ?? []), ...frame.labels.flatMap(label => label.indices)] };
      const whole = await inspectStoryFrame(reader, measured), views = [whole];
      if (directory)
        await reader.locator('.stage').screenshot({ path: join(directory, `${encodeURIComponent(subject.step)}.live${n}.${viewport.width}.png`), animations: 'disabled' });
      const count = await tour.evaluate(t=>t.length);
      for (let i=0;i<count;i++) {
        await tour.evaluate((t,index)=>t.show(index),i);
        await settle();
        views.push(await inspectStoryFrame(reader,measured));
      }
      await tour.dispose();
      await paint.dispose();
      const verified = verifyStoryTargets(frame, views, name, viewport.width);
      assert.ok(verified.size, `${where}: nothing the events changed is painted in a reader view`);
      // The check's legibility rule, on the served page: each label in the whole picture, as at a 1280 px stage.
      const perStage = STAGE_PX / (whole.stage[2] - whole.stage[0]);
      const labels = labelPixels(frame.labels, [whole]).map((l) => ({ ...l, px: l.px * perStage }));
      const small = labels.filter((l) => l.px < MIN_PX - 1e-3);
      assert.deepEqual(small.map((l) => `“${l.text}” is ${l.px.toFixed(1)} px at a 1280 px stage`), [], `${where}: labels under ${MIN_PX} px`);
      const changed = new Set(frame.targets.flatMap((t) => t.indices)),
        changedLabels = labelPixels(frame.labels.filter((l) => l.indices.some((i) => changed.has(i))), views, true, frame.alternatives);
      // On a phone, what the probe changed must read at the phone's floor in the whole picture or a close-up.
      if (viewport.width === PHONE_VIEWPORT.width)
        assert.deepEqual(changedLabels.filter((l) => !readableOpeningLabel(l.px)).map((l) => `“${l.text}” is ${l.px.toFixed(1)} px at its best view`), [],
          `${where}: what the events changed reads under ${READ_PX} px on a phone`);
      results.push({
        step: subject.step, sent: subject.sent, width: viewport.width, views: views.length, targets: [...verified],
        labels: labels.length, minimumLabelPx1280: labels.length ? Math.min(...labels.map((l) => l.px)) : null,
        ...(viewport.width === PHONE_VIEWPORT.width ? { changedLabelPx: changedLabels.length ? Math.min(...changedLabels.map((l) => l.px)) : null } : {}),
      });
    }
  }
  return results;
}
