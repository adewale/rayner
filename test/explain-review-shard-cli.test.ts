// Driver dispatch proof with fake inspectors; actual rendered-subject owners remain in test/browser.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {ROOT} from '../tools/lib/explain-project.ts';

test('catalog review CLI reviews only the selected sibling case and retains its original source index', async () => {
  await mkdir(join(ROOT, 'out'), {recursive: true});
  const root = await mkdtemp(join(ROOT, 'out/scenario-shard-cli-'));
  try {
    const built = join(root, 'built'), calls = join(root, 'calls.jsonl'), hook = join(root, 'hooks.mjs');
    await mkdir(join(built, 'fixture'), {recursive: true});
    await writeFile(join(built, 'fixture/inputs.json'), JSON.stringify({source: 'fixed'}));
    const planned = ['a', 'b'].map(when => ({scene: 'fixture', settings: {when, mode: 'source'}, steps: ['first', 'last'],
      narrowOpenings: ['first', 'last'].map(step => ({step, reviewed: false, reason: 'no-opening-subject'})),
      live: ['last'], liveStates: [{step: 'last', sent: ['first-press']}, {step: 'last', sent: ['second-press']}]}));
    const url = (file: string) => pathToFileURL(join(ROOT, file)).href;
    const log = `import{appendFileSync}from'node:fs';const log=value=>appendFileSync(${JSON.stringify(calls)},JSON.stringify(value)+String.fromCharCode(10));`;
    const modules: Record<string, string> = {
      [url('tools/lib/build-inputs.ts')]: `export const buildInputs=async()=>({hash:'build'}),importClosure=async()=>[];`,
      [url('tools/lib/explain-project.ts')]: `export const ROOT=${JSON.stringify(root)},sceneInputs=async()=>({source:'fixed'});
        export const collectProject=async()=>({Scene:{meta:{lang:'en',title:'Fixture'},settings:[{}]},scenarios:${JSON.stringify(planned)}.map(c=>({values:{mode:c.settings.mode,when:c.settings.when},trace:{steps:c.steps.map(step=>({step,meta:{}}))}}))});`,
      [url('tools/lib/browser.ts')]: `export const launch=async()=>({newPage:async()=>({on(){},async route(){},url(){return'fixture'}}),async close(){}}),chromiumUsed=()=>({name:'chromium',path:'fake',version:'test',source:'system'}),describeChromium=()=> 'fake browser for dispatch proof';`,
      [url('tools/lib/explain-serve.ts')]: `export const serve=async()=>({url:'http://127.0.0.1:1234',close(){}});`,
      [url('tools/lib/explain-reader-shell.ts')]: `export const readerChrome=()=>({});`,
      [url('scenes/explainers/catalog.ts')]: `export const EXPLAINERS=[{id:'fixture'}],PRODUCT={home:'https://example.org'};`,
      [url('tools/lib/explain-review-scene.ts')]: `export const reviewSubjects=async()=>[];`,
      [url('tools/repo/lib/explain-site-describe.ts')]: `export const checkBuilt=async()=>{};`,
      [url('tools/lib/explain-review-plan.ts')]: `export{reviewScope,reviewScenarios,reviewScenarioKey,validateReviewedScenarios}from${JSON.stringify(url('tools/lib/explain-review-plan.ts') + '?real')};
        export const readStoryPlan=async()=>({scenes:['fixture'],scenarios:${JSON.stringify(planned)},catalogHash:'catalog'}),reviewCodeHash=async()=> 'code';`,
      [url('tools/lib/explain-story-review.ts')]: `${log}export async function reviewStoryScenario(page,url,scenario,subjects,directory,shell,framed=false){
        log({kind:'story',when:scenario.values.when,framed,directory});
        return(framed?[390]:[390,1180]).flatMap(width=>scenario.trace.steps.map(({step})=>({step,width,views:1,targets:['actual-subject-owner-is-separate'],
          ...(width===390?{openingAt320:{reviewed:false,reason:'no-opening-subject'}}:{})})));}`, 
      [url('tools/lib/explain-live-review.ts')]: `${log}export const liveSubjects=async()=>${JSON.stringify(planned[0]!.liveStates)};
        export async function reviewLiveStates(page,url,scenario,subjects,directory,framed=false){log({kind:'live',when:scenario.values.when,framed,directory});
          return(framed?[390]:[390,1180]).flatMap(width=>subjects.map(s=>({...s,width,views:1,targets:['actual-paint-owner-is-separate'],labels:0,minimumLabelPx1280:null,...(width===390?{changedLabelPx:null}:{})})));}`, 
    };
    await writeFile(hook, `import{registerHooks}from'node:module';const modules=${JSON.stringify(modules)};registerHooks({load(url,context,next){return Object.hasOwn(modules,url)?{format:'module',shortCircuit:true,source:modules[url]}:next(url,context)}});`);
    const run = spawnSync(process.execPath, ['--import', pathToFileURL(hook).href, join(ROOT, 'tools/repo/explain-review.ts'), '--from', built, '--shard', '2/2'], {cwd: ROOT, encoding: 'utf8', timeout: 30000});
    assert.equal(run.status, 0, run.stderr);
    const observed = (await readFile(calls, 'utf8')).trim().split('\n').map(line => JSON.parse(line) as {kind: string; when: string; framed: boolean; directory: string});
    assert.equal(observed.length, 4);
    assert.deepEqual(observed.map(({kind, when, framed}) => ({kind, when, framed})), [
      {kind: 'story', when: 'b', framed: false}, {kind: 'live', when: 'b', framed: false},
      {kind: 'story', when: 'b', framed: true}, {kind: 'live', when: 'b', framed: true},
    ]);
    for (const call of observed) assert.equal(call.directory, join(root, 'out/review/shard-2-of-2/story/fixture/1', ...(call.framed ? ['framed'] : [])));
    const receipt = JSON.parse(await readFile(join(root, 'out/validation/browser-review-shard-2-of-2.json'), 'utf8'));
    assert.equal(receipt.scenarios, 1); assert.equal(receipt.stepWidths, 4); assert.equal(receipt.framedStepWidths, 2);
    assert.equal(receipt.liveStateWidths, 4); assert.equal(receipt.framedLiveStateWidths, 2); assert.equal(receipt.collectionChecks, false);
    assert.deepEqual(receipt.results.map((c: {settings: object}) => c.settings), [{mode: 'source', when: 'b'}]);
  } finally {await rm(root, {recursive: true, force: true});}
});
