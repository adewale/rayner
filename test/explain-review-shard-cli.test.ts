// Driver dispatch proof with fake inspectors; actual rendered-subject owners remain in test/browser.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {ROOT} from '../tools/lib/explain-project.ts';

async function runFixture(poison = 'none', siblings = ['a', 'b']) {
  await mkdir(join(ROOT, 'out'), {recursive: true});
  const root = await mkdtemp(join(ROOT, 'out/scenario-shard-cli-'));
  try {
    const built = join(root, 'built'), calls = join(root, 'calls.jsonl'), hook = join(root, 'hooks.mjs');
    await mkdir(join(built, 'fixture'), {recursive: true});
    await writeFile(join(built, 'fixture/inputs.json'), JSON.stringify({source: 'fixed'}));
    const planned = siblings.map(when => ({scene: 'fixture', settings: {when, mode: 'source'}, steps: ['first', 'last'],
      narrowOpenings: ['first', 'last'].map(step => ({step, reviewed: false, reason: 'no-opening-subject'})),
      live: ['last'], liveStates: [{step: 'last', sent: ['first-press']}, {step: 'last', sent: ['second-press']}]}));
    const url = (file: string) => pathToFileURL(join(ROOT, file)).href;
    const log = `import{appendFileSync}from'node:fs';const log=value=>appendFileSync(${JSON.stringify(calls)},JSON.stringify(value)+String.fromCharCode(10));`;
    const modules: Record<string, string> = {
      [url('tools/lib/build-inputs.ts')]: `export const buildInputs=async()=>({hash:'build'}),importClosure=async()=>[];`,
      [url('tools/lib/explain-project.ts')]: `export const ROOT=${JSON.stringify(root)},sceneInputs=async()=>({source:'fixed'});
        export const collectProject=async()=>({Scene:{meta:{lang:'en',title:'Fixture'},settings:[{}]},scenarios:${JSON.stringify(planned)}.map(c=>({values:{mode:c.settings.mode,when:c.settings.when},trace:{steps:c.steps.map(step=>({step,meta:{}}))}}))});`,
      [url('tools/lib/browser.ts')]: `${log}import assert from'node:assert/strict';import{writeFileSync}from'node:fs';
        let serial=0,active=0;const poison=${JSON.stringify(poison)};
        export const launch=async()=>({async newPage(){assert.equal(active,0,'only one active owned context');const id=++serial;active=id;log({kind:'open',page:id});
          let mode,blocked,closed=false;const handlers=new Map();return{
            on(event,handler){handlers.set(event,handler);log({kind:'collector',page:id,event});},
            async route(pattern,handler){assert.equal(pattern,'**/*');blocked=handler;log({kind:'route',page:id});},
            url(){return 'http://127.0.0.1:1234/fixture.html?mode='+mode;},
            async visit(when,framed,kind,directory){assert.equal(active,id);assert.equal(closed,false);
              assert.deepEqual([...handlers.keys()].sort(),['console','crash','pageerror']);assert.equal(typeof blocked,'function');
              const next=when+':'+framed;mode??=next;assert.equal(mode,next,'one scenario and reader mode per owned context');
              log({kind,page:id,when,framed,directory});
              await blocked({request:()=>({url:()=> 'http://127.0.0.1:1234/fixture.html'}),continue:()=>log({kind:'allowed',page:id}),abort(){throw Error('same-origin request aborted')}});
              if(id===2&&kind==='story'){
                if(poison==='pageerror')handlers.get('pageerror')(new Error('framed page failure'));
                if(poison==='console')handlers.get('console')({type:()=> 'error',text:()=> 'framed console failure'});
                if(poison==='crash')handlers.get('crash')();
                if(poison==='external')await blocked({request:()=>({url:()=> 'https://outside.example/probe'}),abort:()=>log({kind:'blocked',page:id}),continue(){throw Error('external request permitted')}});
                if(poison==='throw')throw Error('framed inspector failure');
              }
            },
            async screenshot(options){assert.equal(active,id);assert.equal(closed,false);log({kind:'screenshot',page:id,path:options.path});writeFileSync(options.path,'fake screenshot');},
            async close(){assert.equal(closed,false,'close once');assert.equal(active,id);closed=true;active=0;log({kind:'close',page:id});}
          };},async close(){assert.equal(active,0,'owned page/context must close before browser');log({kind:'browser-close'});}}),
        chromiumUsed=()=>({name:'chromium',path:'fake',version:'test',source:'system'}),describeChromium=()=> 'fake browser for dispatch proof';`,
      [url('tools/lib/explain-serve.ts')]: `${log}export const serve=async()=>({url:'http://127.0.0.1:1234',close(){log({kind:'server-close'})}});`,
      [url('tools/lib/explain-reader-shell.ts')]: `export const readerChrome=()=>({});`,
      [url('scenes/explainers/catalog.ts')]: `export const EXPLAINERS=[{id:'fixture'}],PRODUCT={home:'https://example.org'};`,
      [url('tools/lib/explain-review-scene.ts')]: `export const reviewSubjects=async()=>[];`,
      [url('tools/repo/lib/explain-site-describe.ts')]: `export const checkBuilt=async()=>{};`,
      [url('tools/lib/explain-review-plan.ts')]: `export{reviewScope,reviewScenarios,reviewScenarioKey,validateReviewedScenarios}from${JSON.stringify(url('tools/lib/explain-review-plan.ts') + '?real')};
        export const readStoryPlan=async()=>({scenes:['fixture'],scenarios:${JSON.stringify(planned)},catalogHash:'catalog'}),reviewCodeHash=async()=> 'code';`,
      [url('tools/lib/explain-story-review.ts')]: `${log}export async function reviewStoryScenario(page,url,scenario,subjects,directory,shell,framed=false){
        await page.visit(scenario.values.when,framed,'story',directory);
        return(framed?[390]:[390,1180]).flatMap(width=>scenario.trace.steps.map(({step})=>({step,width,views:1,targets:['actual-subject-owner-is-separate'],
          ...(width===390?{openingAt320:{reviewed:false,reason:'no-opening-subject'}}:{})})));}`,
      [url('tools/lib/explain-live-review.ts')]: `${log}export const liveSubjects=async()=>${JSON.stringify(planned[0]!.liveStates)};
        export async function reviewLiveStates(page,url,scenario,subjects,directory,framed=false){await page.visit(scenario.values.when,framed,'live',directory);
          return(framed?[390]:[390,1180]).flatMap(width=>subjects.map(s=>({...s,width,views:1,targets:['actual-paint-owner-is-separate'],labels:0,minimumLabelPx1280:null,...(width===390?{changedLabelPx:null}:{})})));}`,
    };
    await writeFile(hook, `import{registerHooks}from'node:module';const modules=${JSON.stringify(modules)};registerHooks({load(url,context,next){return Object.hasOwn(modules,url)?{format:'module',shortCircuit:true,source:modules[url]}:next(url,context)}});`);
    const run = spawnSync(process.execPath, ['--import', pathToFileURL(hook).href, join(ROOT, 'tools/repo/explain-review.ts'), '--from', built, '--shard', '2/2'], {cwd: ROOT, encoding: 'utf8', timeout: 30000});
    const observed = (await readFile(calls, 'utf8')).trim().split('\n').map(line => JSON.parse(line) as Call);
    const receipt = await readFile(join(root, 'out/validation/browser-review-shard-2-of-2.json'), 'utf8').then(JSON.parse, () => undefined);
    const failure = await readFile(join(root, 'out/review/shard-2-of-2/failure.json'), 'utf8').then(JSON.parse, () => undefined);
    const screenshot = await readFile(join(root, 'out/review/shard-2-of-2/failure.png')).then(() => true, () => false);
    return {run, observed, receipt, failure, screenshot, root};
  } finally {await rm(root, {recursive: true, force: true});}
}
interface Call {kind: string; page?: number; when?: string; framed?: boolean; directory?: string; event?: string}

test('catalog review CLI retains selected sibling indexes and exact rows while isolating each mode and attaching every collector', async () => {
  const {run, observed, receipt, root} = await runFixture();
  assert.equal(run.status, 0, run.stderr);
  const reviews = observed.filter(call => call.kind === 'story' || call.kind === 'live');
  assert.equal(reviews.length, 4);
  assert.deepEqual(reviews.map(({kind, when, framed, page}) => ({kind, when, framed, page})), [
    {kind: 'story', when: 'b', framed: false, page: 1}, {kind: 'live', when: 'b', framed: false, page: 1},
    {kind: 'story', when: 'b', framed: true, page: 2}, {kind: 'live', when: 'b', framed: true, page: 2},
  ]);
  for (const call of reviews) assert.equal(call.directory, join(root, 'out/review/shard-2-of-2/story/fixture/1', ...(call.framed ? ['framed'] : [])));
  assert.deepEqual(observed.filter(call => ['open', 'close', 'browser-close', 'server-close'].includes(call.kind)), [
    {kind: 'open', page: 1}, {kind: 'close', page: 1}, {kind: 'open', page: 2}, {kind: 'close', page: 2}, {kind: 'browser-close'}, {kind: 'server-close'},
  ]);
  for (const page of [1, 2]) {
    assert.deepEqual(observed.filter(call => call.page === page && call.kind === 'collector').map(call => call.event).sort(), ['console', 'crash', 'pageerror']);
    assert.equal(observed.filter(call => call.page === page && call.kind === 'route').length, 1);
    assert.equal(observed.filter(call => call.page === page && call.kind === 'allowed').length, 2);
  }
  assert.equal(receipt.scenarios, 1); assert.equal(receipt.stepWidths, 4); assert.equal(receipt.framedStepWidths, 2);
  assert.equal(receipt.liveStateWidths, 4); assert.equal(receipt.framedLiveStateWidths, 2); assert.equal(receipt.collectionChecks, false);
  assert.deepEqual(receipt.results.map((c: {settings: object}) => c.settings), [{mode: 'source', when: 'b'}]);
});

test('catalog review CLI closes the preceding scenario before admitting the next case context', async () => {
  const {run, observed, receipt, root} = await runFixture('none', ['a', 'b', 'c', 'd']);
  assert.equal(run.status, 0, run.stderr);
  const reviews = observed.filter(call => call.kind === 'story' || call.kind === 'live');
  assert.equal(reviews.length, 8);
  assert.deepEqual(reviews.filter(call => call.kind === 'story').map(({when, framed, page}) => ({when, framed, page})), [
    {when: 'b', framed: false, page: 1}, {when: 'b', framed: true, page: 2}, {when: 'd', framed: false, page: 3}, {when: 'd', framed: true, page: 4},
  ]);
  for (const call of reviews) assert.equal(call.directory, join(root, 'out/review/shard-2-of-2/story/fixture', call.when === 'b' ? '1' : '3', ...(call.framed ? ['framed'] : [])));
  assert.equal(receipt.scenarios, 2); assert.equal(receipt.stepWidths, 8); assert.equal(receipt.framedStepWidths, 4);
  assert.equal(receipt.liveStateWidths, 8); assert.equal(receipt.framedLiveStateWidths, 4);
});

for (const poison of ['pageerror', 'console', 'external', 'crash', 'throw']) test(`catalog review CLI retains framed ${poison} diagnostics before deterministic context cleanup and writes no success receipt`, async () => {
  const {run, observed, receipt, failure, screenshot} = await runFixture(poison);
  assert.notEqual(run.status, 0);
  assert.equal(receipt, undefined);
  assert.equal(screenshot, true);
  assert.equal(failure.url, 'http://127.0.0.1:1234/fixture.html?mode=b:true');
  assert.match(failure.error, poison === 'external' ? /outside\.example/ : poison === 'crash' ? /review page crashed/ : new RegExp('framed '+(poison === 'throw' ? 'inspector' : poison === 'pageerror' ? 'page' : 'console')+' failure'));
  assert.deepEqual(observed.filter(call => ['open', 'close', 'screenshot', 'browser-close', 'server-close'].includes(call.kind)).map(({kind, page}) => ({kind, ...(page ? {page} : {})})), [
    {kind: 'open', page: 1}, {kind: 'close', page: 1}, {kind: 'open', page: 2}, {kind: 'screenshot', page: 2}, {kind: 'close', page: 2}, {kind: 'browser-close'}, {kind: 'server-close'},
  ]);
  if (poison === 'external') assert.equal(observed.filter(call => call.kind === 'blocked' && call.page === 2).length, 1);
});
