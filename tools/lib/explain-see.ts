// One step's resting picture without a browser, for a person or an agent reading a terminal:
// the picture as text, then the step's title, caption, what the picture shows in words, and what
// the step changed in scene.state. Lantern's `npm run see`, for one scenario. Every word comes from
// describeExplainer's description of the scenario, so `see` and `describe` cannot disagree.
import { acceptedLogEnd, decodeLog, outcomes } from '../../app/embed-live.ts';
import { canonicalJson } from '../../src/internal.ts';
import { withoutHeading, describeScenario, liveBase, runLive, PAGE_QUERY, restingDrawing } from '../../explain/internal.ts';
import type { ScenarioDescription } from '../../explain/testing.ts';
import { writeFile } from 'node:fs/promises';
import { renderFrame, toSvgString } from '../../src/index.ts';
import type { Sink } from '../../src/index.ts';
import type { Project } from './explain-project.ts';

type Scenario = Project['scenarios'][number];

const value = (v: unknown) => (v === undefined ? '—' : JSON.stringify(v));

/** The text `rayner see` prints for `step` of a described scenario (by name; the last step when omitted). */
function selected(c: ScenarioDescription, step?: string) {
  const s = step == null ? c.steps.at(-1) : c.steps.find((x) => x.step === step);
  if (!s) throw new RangeError(`the scene has no step ${JSON.stringify(step)}; its steps are ${c.steps.map(x => x.step).join(', ')}`);
  return s;
}

export function seeText(id: string, c: ScenarioDescription, step?: string): string {
  const s = selected(c, step);
  const changed = Object.entries(s.changed).map(([k, { before, after }]) => `${k}: ${value(before)} → ${value(after)}`);
  const teaching = c.teaching.indexOf(s.step);
  return [
    s.drawing ?? '',
    '',
    `${id} · step ${c.steps.indexOf(s) + 1} of ${c.steps.length}: ${s.step}${c.name ? ` · ${c.name}` : ''}`,
    `Path: ${s.kind} · ${teaching < 0 ? 'outside the teaching path' : `teaching step ${teaching + 1} of ${c.teaching.length}`}`,
    `Title: ${s.title}`,
    ...(s.line ? [`Line: ${s.line}`] : []),
    ...(s.caption ? [`Caption: ${s.caption}`] : []),
    ...(s.picture ? [`Picture: ${s.picture}`] : []),
    ...(s.events ? [`Events: ${s.events.join(', ')}`] : []),
    ...(s.predict ? [`Prediction: ${s.predict.prompt ? `${s.predict.prompt} ` : ''}${s.predict.options.join(' / ')}; answer: ${s.predict.options[s.predict.answer]}; revealed at ${s.predict.reveal}`] : []),
    ...(s.reveals ? [`Reveals predictions from: ${s.reveals.join(', ')}`] : []),
    changed.length ? `Changed: ${changed.join('; ')}` : 'Changed: nothing in the step state',
    // What the whole scenario holds on every frame and lets events drive, so a reader of one step knows what is checked.
    ...(c.invariants ? [`Invariants checked on every frame: ${c.invariants.join('; ')}`] : []),
    ...(c.machines ?? []).flatMap((x) => [
      `Machine events: ${x.events.join(', ')} (${x.states} states from start, ${x.complete ? 'complete' : 'sampled'})`,
      ...(x.offers ?? [x]).flatMap(({ step, live }) => live
        ? [`Live at ${step}, from ${live.from}: ${live.states} states, ${live.complete ? 'complete' : 'sampled'}`] : []),
    ]),
    ...(c.predictionProblems ?? []).map((problem) => `Prediction problem: ${problem}`),
  ].join('\n');
}

/**
 * The text for `step` of the scenario. The scenario is described with only that step drawn:
 * `see` shows one step, and drawing every step cost it up to a second on the longer explainers.
 */
export async function seeStep(project: Project, v: Scenario, step?: string): Promise<string> {
  return see(project, v, step);
}

/** The step's resting picture as SVG, at the frame the description draws it, heading left out as `check` draws it. */
export async function stepSvg(v: Scenario, step?: string): Promise<string> {
  const s = step == null ? v.trace.steps.at(-1)! : v.trace.steps.find((x) => x.step === step)!;
  const sink: Sink = { async frame() {} };
  const scene = await renderFrame(v.Scene, s.frame1, sink);
  return withoutHeading(scene, () => toSvgString(scene));
}

/** Only local code runs. Read the same query as the player, or a published /id/step link. */
export function readLink(id: string, link: string) {
  const url = link.startsWith('?') ? new URL(link, 'https://local.invalid/') : new URL(link);
  if (!['http:', 'https:', 'file:'].includes(url.protocol)) throw new Error('expected a player link or query');
  const q = url.searchParams, parts = url.pathname.split('/').filter(Boolean);
  const page = parts.at(-1)?.replace(/\.html$/, '');
  const share = parts.at(-2) === id && !q.has(PAGE_QUERY.step);
  if (!share && page && page !== id && page !== 'index')
    throw new Error(`expected a link for ${id}, or supply just its ?step=… query`);
  for (const key of q.keys()) if (q.getAll(key).length > 1) throw new Error(`duplicate link field ${key}`);
  const step = share ? page : q.get(PAGE_QUERY.step);
  if (!step) throw new Error('the link must identify a step');
  const sent = decodeLog(q.get(PAGE_QUERY.sent));
  for (const name of Object.values(PAGE_QUERY)) q.delete(name);
  return { step, sent, settings: Object.fromEntries(q) };
}

/** Refuse a broken log rather than reporting a valid prefix as the requested moment. */
async function replay(v: Scenario, step: string, sent: string[]) {
  const place = v.live?.get(step);
  const origin = place && await liveBase(v.Scene, step, place);
  if (!place || !origin?.base) throw new Error(`no reader events at step "${step}"`);
  const { base, machine } = origin;
  const { state, stopped, kept } = acceptedLogEnd(machine, base.state, sent);
  if (stopped) throw new Error(`event ${kept.length + 1} "${stopped.event}" ${stopped.kind}: ${stopped.reason ?? 'unavailable'}`);
  const run = await runLive(v.Scene, step, place, sent, { from: base.from });
  if (canonicalJson(run.scene.stateJson()) !== canonicalJson(state)) throw new Error('reader replay disagrees with the model');
  return { scene: run.scene, live: { from: base.from, sent, state, shown: run.shown, derived: run.derived,
    watched: run.watched, choices: outcomes(run.machine, state), drawing: restingDrawing(run.scene) } };
}

/** Separate the authored step and the reader's experiment. SVG always shows the requested moment. */
export async function see(project: Project, v: Scenario, step?: string, svgOut?: string, json = false, sent: string[] = []): Promise<string> {
  const id = project.Scene.meta?.id ?? 'scene', drawings = step ?? v.trace.steps.at(-1)!.step;
  const c = await describeScenario(project.Scene, v.values, { snapshots: project.store, drawings });
  const authored = selected(c, step);
  const run = sent.length ? await replay(v, authored.step, sent) : undefined;
  if (svgOut) await writeFile(svgOut, run ? withoutHeading(run.scene, () => toSvgString(run.scene)) : await stepSvg(v, step));
  const live = run?.live;
  if (json) return JSON.stringify({ id, values: c.values, step: authored, live }, null, 2);
  const text = live ? [live.drawing, [id, authored.step, c.name].filter(Boolean).join(' · '), `Sent: ${sent.join(' → ')}`,
    `State: ${JSON.stringify(live.state)}`, ...live.choices.map(o => `${o.label}: ${o.kind === 'next' ? 'available' : o.reason ?? o.kind}`)].join('\n')
    : seeText(id, c, step);
  return svgOut ? `${text}\nWrote ${svgOut}` : text;
}
