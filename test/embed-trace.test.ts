// The trace as the player reads it: one shape for the default scenario the build ships and for
// every scenario the page runs, keeping only the watched state.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collectProject } from '../tools/lib/explain-project.ts';
import { bareRuntime } from '../tools/lib/explain-check.ts';
import { shippedScenario } from '../tools/lib/scene-entry.ts';
import { playerTrace, type PlayerStep } from '../app/embed-trace.ts';
import type { Trace } from '../src/trace.ts';

const folder = await mkdtemp(join(tmpdir(), 'rayner-player-trace-'));
after(() => rm(folder, { recursive: true, force: true }));

/** A scene that watches one key, keeps another it does not watch, and records evidence; two scenarios. */
async function watchingProject() {
  const dir = join(folder, 'watching');
  await mkdir(dir);
  await writeFile(join(dir, 'scene.ts'), `import{Scene,Text}from'rayner';import { stage } from 'rayner/explain';import { settingsOf } from 'rayner/testing';
export default class Watching extends Scene{static meta={watch:[{source:'model',key:'count',label:'Count'}]};
static settings=[{id:'size',label:'Size',default:'small',options:[{value:'small',label:'Small'},{value:'large',label:'Large'}]}];
async construct(){const s=stage(this);const size=settingsOf(this).size;this.state.count=0;this.state.points=[[0,0],[1,1]];
await this.step('one',{caption:'A label.'});this.state.count=1;this.record('note',{size});
await s.present({ add: new Text(size,{fontSize:.4}), describe:'the size' });await this.wait(1);
await this.step('two',{caption:'Another.'});this.state.count=size==='large'?3:2;await this.wait(1);}}`);
  return collectProject(dir, { write: false });
}

const PLAYER_KEYS = new Set(['step', 't0', 'frame0', 't1', 'frame1', 'hold', 'holdFrame', 'meta', 'derived', 'watched']);

test('the shipped scenario and a scenario the page runs give the player one trace shape: watched state only, no evidence', async () => {
  const project = await watchingProject();
  assert.equal(project.scenarios.length, 2);
  const watch = project.Scene.meta?.watch;
  const run = await bareRuntime(project);
  for (const v of project.scenarios) {
    const full = v.trace as Trace;
    assert.ok(full.steps.some((s) => s.evidence?.length), 'the build\'s trace has evidence to leave out');
    assert.ok(full.steps.some((s) => Object.hasOwn(s.after, 'points')), 'and state the scene does not watch');
    const shipped = shippedScenario(project, v).trace;
    // The page's own run of the scenario (its entry, in the bare runtime), as the player prunes it.
    const page = playerTrace((await run(v.values)).trace as Trace, watch);
    assert.deepEqual(JSON.parse(JSON.stringify(page)), JSON.parse(JSON.stringify(shipped)), JSON.stringify(v.values));
    for (const step of shipped.steps) {
      assert.deepEqual(Object.keys(step).filter((k) => !PLAYER_KEYS.has(k)), [], `${step.step}: only the player's keys`);
      assert.ok(!Object.hasOwn(step, 'before') && !Object.hasOwn(step, 'after'));
      assert.ok((step.watched ?? []).every(row => row.label === 'Count'));
    }
    assert.deepEqual(shipped.steps.map((s) => (s.watched ?? [])), [[{ kind: 'change', label: 'Count', before: '0', after: '1' }], [{ kind: 'change', label: 'Count', before: '1', after: v.values.size === 'large' ? '3' : '2' }]]);
  }
});

test('a scene that watches nothing gives the player no state at all', () => {
  const trace: Trace = { fps: 30, duration: 1, frames: 30, steps: [{ step: 'a', t0: 0, frame0: 0, t1: 1, frame1: 30, meta: {}, before: { x: 1 }, after: { x: 2 }, evidence: [{ kind: 'k' }] }] };
  assert.deepEqual(playerTrace(trace, undefined), { fps: 30, duration: 1, frames: 30, steps: [{ step: 'a', t0: 0, frame0: 0, t1: 1, frame1: 30, meta: {} }] });
});

test('the player cannot read a step\'s state except through its watched changes', () => {
  const step = playerTrace({ fps: 30, duration: 0, frames: 0, steps: [{ step: 'a', t0: 0, frame0: 0, t1: 0, frame1: 0, meta: {}, before: { x: 1 }, after: { x: 1 } }] }, [{source:'model',key:'x',label:'X'}]).steps[0]! satisfies PlayerStep;
  // @ts-expect-error raw model boundaries never enter the player payload
  void step.before;
  assert.deepEqual(step.watched, []);
});

test('the player watches persistent model values across staged specimens without inventing removals', () => {
  const base = { t0: 0, frame0: 0, t1: 1, frame1: 30, meta: {}, before: { model: 7 }, after: { model: 7 } };
  const trace: Trace = { fps: 30, duration: 3, frames: 90, steps: [
    { ...base, step: 'one', state: { model: 100, count: 1, points: [[0, 0]] } },
    { ...base, step: 'two', state: { count: 2, points: [[1, 1]] } },
    { ...base, step: 'model', after: { model: 8 } },
  ] };
  const watch = [{ source: 'model', key: "count", label: 'Count' }, { source: 'model', key: "model", label: 'Model' }] as const, player = playerTrace(trace, watch);
  assert.equal(player.steps.length, 3);
  assert.deepEqual(player.steps.map((s) => (s.watched ?? [])), [
    [],
    [],
    [{ kind: 'change', label: 'Model', before: '7', after: '8' }],
  ]);
  for (const step of player.steps) {
    assert.ok(!('state' in step));
    assert.ok(!('before' in step) && !('after' in step));
  }
});
