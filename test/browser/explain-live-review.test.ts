// Off-path probes render model states in a test harness. A step URL
// still opens the authored picture even when the probe would find a defect.
import { test } from 'node:test';
import { Machine } from '../../explain/drawing.ts';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { Scene } from '../../src/index.ts';
import { NullSink } from '../../src/timeline.ts';
import { collectProject, ROOT } from '../../tools/lib/explain-project.ts';
import { buildExplainer, buildLoader } from '../../tools/lib/explain-build.ts';
import { serve } from '../../tools/lib/explain-serve.ts';
import { launch } from '../../tools/lib/browser.ts';
import { liveSubjects, liveVisits, liveReviewPlan, reviewLiveStates } from '../lib/explain-live-review.ts';
import { LIVE_STATES } from '../../tools/lib/explain-review-plan.ts';
import {liveVisits as plannedVisits, liveReviewPlan as plannedReview, LIVE_STATES as PLANNED_STATES} from '../../tools/lib/explain-live-plan.ts';
import { reviewScene } from '../../tools/lib/explain-review-scene.ts';

/**
 * A lamp switched by a model probe at step `press`; with `defect`, a setting draws its word tiny when
 * bright, and another adds a note when bright, readable at a 1280 px stage but small and far from
 * the lamp, so the phone probe requires a legible view that is missing.
 */
const lamp = (defect: boolean) => `import{Scene,Text,Group,Rectangle,keyed}from'rayner';import { Machine } from 'rayner/drawing';
import { refuse } from 'rayner/model';import { stage, settingsOf } from 'rayner/testing';
const LEVELS=['off','dim','bright'];
export default class Lamp extends Scene{
  static meta={id:'lamp',title:'A lamp a reader can switch'};
  ${defect ? "static settings=[{id:'label',label:'Label',default:'kept',options:[{value:'kept',label:'Kept'},{value:'tiny',label:'Tiny when bright'},{value:'far',label:'A far note when bright'}]}];" : ''}
  state={level:0};
  async construct(){
    const s=stage(this),tiny=${defect ? "settingsOf(this).label==='tiny'" : 'false'},far=${defect ? "settingsOf(this).label==='far'" : 'false'};
    const picture=await s.present({add:(st)=>{
      const word=new Text('lamp '+LEVELS[st.level],{fontSize:tiny&&st.level===2?0.1:0.6});keyed(word,'lamp:word');
      const parts=[new Rectangle({width:4,height:1.2}),word];
      if(far&&st.level===2)parts.push(keyed(new Text('bright, its brightest',{fontSize:0.18}).moveTo([-5.6,-3.6]), 'lamp:note'));
      return keyed(new Group(...parts), 'lamp');
    },runTime:0});
    s.keep(picture,{describe:()=>picture.texts.join(' ')});

    const machine=new Machine(this,{start:{level:0},events:['UP','DOWN'],labels:{UP:'Brighter'},
      next:(st,e)=>e==='UP'?(st.level<2?{level:st.level+1}:refuse('It is as bright as it goes')):(st.level>0?{level:st.level-1}:refuse('It is off')),
      views:[picture],runTime:0.3});
    await this.step('intro',{caption:'A lamp, off.'});
    await this.wait(0.2);
    await this.step('press',{caption:'Press the switch: the lamp is dim.'});
    await this.play(machine.sendSequence(['UP']));
  }
}`;

const options = { skip: process.env.EXPLAIN_BROWSER ? false : 'set EXPLAIN_BROWSER=1 for served live-state review checks' };

test('the visited live states: every state one press away, then breadth first, then the farthest, at most LIVE_STATES', () => {
  const host = <S extends object>(state: S) => Object.assign(new Scene(new NullSink()), { state });
  // A counter from 0 to 9: one press away are 1 (UP) and nothing below 0; the farthest is 9.
  const counter = new Machine<{ n: number }, 'UP' | 'DOWN' | 'STAY'>(host({ n: 0 }), {
    start: { n: 0 }, events: ['UP', 'DOWN', 'STAY'], views: [],
    next: (s, e) => (e === 'UP' ? (s.n < 9 ? { n: s.n + 1 } : undefined) : e === 'DOWN' ? (s.n > 0 ? { n: s.n - 1 } : undefined) : s),
  });
  assert.equal(liveVisits, plannedVisits, 'the reviewer uses the exact producer sampling function');
  assert.equal(liveReviewPlan, plannedReview, 'the compatibility export retains the producer plan');
  assert.equal(LIVE_STATES, PLANNED_STATES, 'the shared sampling policy retains its value');
  const visits = liveVisits(counter as never, { n: 0 });
  assert.deepEqual(visits, [['UP'], ['UP', 'UP'], ['UP', 'UP', 'UP'], ['UP', 'UP', 'UP', 'UP'], ['UP', 'UP', 'UP', 'UP', 'UP'], Array(9).fill('UP')]);
  assert.equal(visits.length, LIVE_STATES);
  // From the middle, both neighbours are one press away; the start itself is never revisited.
  assert.deepEqual(liveVisits(counter as never, { n: 5 }).slice(0, 2), [['UP'], ['DOWN']]);
  // Every state one press away is visited, however many: ten events, ten neighbours.
  const fan = new Machine<{ at: string }, string>(host({ at: '' }), {
    start: { at: '' }, limit: 2, events: Array.from({ length: 10 }, (_, i) => `go ${i}`), views: [],
    next: (s, e) => (s.at ? undefined : { at: e }),
  });
  assert.equal(liveVisits(fan as never, { at: '' }).length, 10);
  // A machine whose every event returns to where it is has its first such event pressed once.
  const still = new Machine<{ k: number }, 'NO' | 'SAME'>(host({ k: 0 }), { start: { k: 0 }, events: ['NO', 'SAME'], views: [], next: (s, e) => (e === 'SAME' ? s : undefined) });
  assert.deepEqual(liveVisits(still as never, { k: 0 }), [['SAME']]);
  const terminal = new Machine(host({k: 0}), {start: {k: 0}, events: ['NO'], views: [], next: () => undefined});
  assert.deepEqual(liveVisits(terminal as never, {k: 0}), [], 'a machine with no accepted events has no fabricated visit');
  const replies = new Machine<{k: number}, 'RED' | 'BLUE' | 'CLEAR'>(host({k: 0}), {
    start: {k: 0}, events: ['RED', 'BLUE', 'CLEAR'], views: [], next: s => s,
    result: ({event}) => event === 'CLEAR' ? undefined : {color: event},
  });
  assert.deepEqual(liveVisits(replies as never, {k: 0}), [['RED'], ['BLUE'], ['CLEAR']], 'distinct immediate replies include clearing back to the opening');
});

test('tiny durable budgets retain every distinct first press and transient response before deeper sampling', () => {
  const host = Object.assign(new Scene(new NullSink()), {state: {at: 'ready'}});
  const machine = new Machine(host, {start: host.state, events: ['short', 'long', 'same', 'refused'], views: [], limit: 1,
    next: (s, e) => e === 'refused' ? undefined : {at: e === 'same' ? 'short' : e},
    result: ({event}) => ({reply: event}),
  });
  assert.deepEqual(liveVisits(machine as never, host.state), [['short'], ['long'], ['same']]);
  assert.equal(machine.explore().states.length, 1, 'the independent browser guarantee leaves Node exploration bounded');
  const distinct = new Machine(host, {start: host.state, events: ['short', 'long', 'same'], views: [], limit: 2,
    next: (_s, e) => ({at: e === 'same' ? 'short' : e}),
  });
  assert.deepEqual(liveVisits(distinct as never, host.state), [['short'], ['long']], 'equivalent pictures need one representative history');
});

for (const distinctState of [false, true])
test('model probes retain both transient responses without adding player states, distinct='+distinctState, options, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rayner-live-responses-'));
  const browser = await launch();
  let server: Awaited<ReturnType<typeof serve>> | undefined;
  try {
    await writeFile(join(dir, 'scene.ts'), `import{Scene,Group,Rectangle,keyed}from'rayner';import { Machine } from 'rayner/drawing';import { stage } from 'rayner/testing';
export default class Responses extends Scene{static meta={id:'responses'};state={ready:true};shown={result:{color:'#00ff00'}};
async construct(){const s=stage(this,{heading:false});const picture=await s.present({add:(_st,_,sh)=>new Group(keyed(new Rectangle({width:2,height:2,fill:sh.result?.color??'#00ff00',stroke:'none'}),'response')),runTime:0});
s.keep(picture,{describe:()=> 'response'});const machine=new Machine(this,{start:this.state,views:[picture],events:['red','blue'],limit:1,next:${distinctState ? "(_st,event)=>({ready:event==='red'})" : 'st=>({...st})'},runTime:.2,result:({event})=>({color:event==='red'?'#ff0000':'#0000ff'})});
await this.step('offer');machine.offer();await this.wait(.1);}}`);
    const project = await collectProject(dir, {write: false});
    await buildExplainer(project, join(dir, 'responses.html'));
    await buildLoader(join(dir, 'loader.js'));
    server = await serve(dir, 0, 'responses.html');
    const subjects = await liveSubjects(project.scenarios[0]!);
    assert.deepEqual(subjects.map(s => s.sent), [['red'], ['blue']]);
    assert.deepEqual(await liveReviewPlan(project.scenarios[0]!), [{step: 'offer', sent: ['red']}, {step: 'offer', sent: ['blue']}]);
    const page = await browser.newPage();
    await page.goto(server.url+'/responses.html?step=offer&sent=red');
    await page.waitForSelector('[data-ready=true]');
    assert.equal(await page.locator('[data-event]').count(),0);
    assert.equal(new URL(page.url()).searchParams.has('sent'),false);
  } finally { await browser.close(); server?.close(); await rm(dir, {recursive: true, force: true}); }
});

test('model probes catch unreadable labels without adding controls or changing the authored lamp', options, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rayner-live-review-'));
  const browser = await launch();
  let server: Awaited<ReturnType<typeof serve>> | undefined;
  try {
    await writeFile(join(dir, 'scene.ts'), lamp(true));
    const project = await collectProject(dir, { write: false });
    await buildExplainer(project, join(dir, 'lamp.html'));
    server = await serve(dir, 0, 'lamp.html');
    const page = await browser.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const [kept, tiny, far] = project.scenarios;
    // From dim, one press away are bright (Brighter) and off (DOWN): both are visited.
    const keptSubjects = await liveSubjects(kept!);
    assert.deepEqual(keptSubjects.map((s) => [s.step, s.sent]), [['press', ['UP']], ['press', ['DOWN']]]);
    assert.deepEqual(keptSubjects[0]!.outcomes, [
      {event: 'UP', label: 'Brighter', kind: 'refused', reason: 'It is as bright as it goes'},
      {event: 'DOWN', label: 'DOWN', kind: 'next'},
    ]);
    // The same UP probe reaches the same bright lamp in each drawing.
    const url = server.url + '/lamp.html';
    const probeBright = async (scenario: typeof project.scenarios[number]) => {
      const bright = (await liveSubjects(scenario)).filter(s => s.sent.length === 1 && s.sent[0] === 'UP');
      assert.equal(bright.length, 1);
      return reviewLiveStates(page, url, scenario, bright);
    };
    assert.deepEqual((await probeBright(kept!)).map(row => row.width), [390, 1180]);
    await assert.rejects(probeBright(tiny!), /press after \[UP\] at 390px: labels under 14 px/);
    await assert.rejects(probeBright(far!), /press after \[UP\] at 390px: what the events changed reads under 12 px on a phone/);
    for(const label of [kept!,tiny!,far!]){
      const stepUrl=url+'?'+new URLSearchParams({...label.values,step:'press'});
      await page.goto(stepUrl);await page.waitForSelector('[data-ready=true]');
      const ink=await page.locator('.stage svg').innerHTML();
      await page.goto(stepUrl+'&sent=UP');await page.waitForSelector('[data-ready=true]');
      assert.equal(await page.locator('.stage svg').innerHTML(),ink);
      assert.equal(await page.locator('[data-event]').count(),0);
    }
    assert.deepEqual(errors,[]);
  } finally {
    await browser.close();server?.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test('review records only authored lamp stops', options, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rayner-live-review-scene-'));
  try {
    await writeFile(join(dir, 'scene.ts'), lamp(false));
    const result = await reviewScene(await collectProject(dir, { write: false }), join(dir, 'review'));
    assert.equal(result.liveStateWidths,0);
    assert.equal(result.framedLiveStateWidths,0);
    assert.deepEqual(result.results[0]!.steps.filter(s=>s.step==='press').map(s=>s.width),[390,1180]);
    assert.equal(JSON.parse(await readFile(join(dir,'review/review.json'),'utf8')).liveStateWidths,0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('the machine starter passes authored playback review', options, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rayner-init-machine-review-'));
  try {
    execFileSync(process.execPath, ['tools/explain.ts', 'init', '--machine', join(dir, 'door')], { stdio: 'pipe' });
    const result = await reviewScene(await collectProject(join(dir, 'door'), { write: false }), join(dir, 'review'));
    assert.equal(result.liveStateWidths,0);
    assert.deepEqual(result.results[0]!.steps.filter(s=>s.step==='locked').map(s=>s.width),[390,1180]);
    assert.ok(result.results[0]!.framedSteps.some(s=>s.step==='rule'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('liveStart cannot rewind the authored picture', options, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rayner-live-start-'));
  const browser = await launch();
  let server: Awaited<ReturnType<typeof serve>> | undefined;
  try {
    const input = lamp(false);
    assert.ok(input.includes('views:[picture],runTime:0.3'));
    await writeFile(join(dir, 'scene.ts'), input.replace('views:[picture],runTime:0.3', "views:[picture],runTime:0.3,liveStart:'start'"));
    const project = await collectProject(dir, { write: false });
    await buildExplainer(project, join(dir, 'scene.html'));
    server = await serve(dir, 0, 'scene.html');
    const page=await browser.newPage();
    await page.goto(server.url+'/scene.html?step=press&sent=UP');
    await page.waitForSelector('[data-ready=true]');
    assert.equal(await page.locator('[data-event]').count(),0);
    assert.equal(new URL(page.url()).searchParams.has('sent'),false);
  } finally { await browser.close();server?.close();await rm(dir,{recursive:true,force:true}); }
});
test('statecharts authored pictures read whole on phones in both standalone and framed reviews', options, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'rayner-statecharts-phone-'));
  try {
    const project = await collectProject(join(ROOT, 'scenes/explainers/statecharts'), { write: false });
    const result = await reviewScene(project, directory);
    assert.equal(result.scenarios, 1);
    assert.equal(result.liveStateWidths,0);
    assert.equal(result.framedLiveStateWidths,0);
    const scenario = result.results[0]!;
    const liveSteps = [...scenario.steps.filter(s => s.width === 390), ...scenario.framedSteps]
      .filter(s => s.step === 'parent' || s.step === 'frother');
    assert.equal(liveSteps.length, 4);
    for (const step of liveSteps) {
      assert.equal(step.views, 1);
      assert.ok(step.minimumLabelPxWholeStage !== null && step.minimumLabelPxWholeStage >= 12);
      assert.deepEqual(step.partiallyVisibleLabels, []);
    }
    assert.deepEqual(scenario.framedLive,[]);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
