import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {collectProject} from '../../tools/lib/explain-project.ts';
import {buildExplainer,buildLoader} from '../../tools/lib/explain-build.ts';
import {reviewSubjects} from '../../tools/lib/explain-review-scene.ts';
import {reviewStoryScenario} from '../../tools/lib/explain-story-review.ts';
import {serve} from '../../tools/lib/explain-serve.ts';
import {launch} from '../../tools/lib/browser.ts';

test('both Lantern motions retain every played, seek and downstream subject at390,1180 and framed390',
  {skip:!process.env.EXPLAIN_BROWSER&&'set EXPLAIN_BROWSER=1 for actual Lantern tick reader checks'},async()=>{
  const directory=await mkdtemp(join(tmpdir(),'rayner-lantern-ticks-')),browser=await launch();
  let server:Awaited<ReturnType<typeof serve>>|undefined;
  try{
    const project=await collectProject('scenes/explainers/lantern',{capture:false,write:false}),subjects=await reviewSubjects(project);
    assert.deepEqual(project.scenarios.map(scenario=>scenario.values.motion),['blend','nudge']);
    await buildExplainer(project,join(directory,'scene.html'));await buildLoader(join(directory,'loader.js'));server=await serve(directory,0,'scene.html');
    let standalone=0,framed=0;
    for(const scenario of project.scenarios){
      assert.ok(scenario.trace.steps.some(step=>step.step==='played'));assert.ok(scenario.trace.steps.some(step=>step.step==='seek'));assert.ok(scenario.trace.steps.some(step=>step.step==='check'));
      const page=await browser.newPage({reducedMotion:'reduce'});
      try{
        const rows=await reviewStoryScenario(page,server.url+'/scene.html',scenario,subjects),frames=await reviewStoryScenario(page,server.url+'/scene.html',scenario,subjects,undefined,undefined,true);
        assert.equal(rows.length,scenario.trace.steps.length*2);assert.equal(frames.length,scenario.trace.steps.length);
        for(const width of[390,1180])assert.deepEqual(rows.filter(row=>row.width===width).map(row=>row.step),scenario.trace.steps.map(step=>step.step));
        assert.deepEqual(frames.map(row=>[row.width,row.step]),scenario.trace.steps.map(step=>[390,step.step]));standalone+=rows.length;framed+=frames.length;
      }finally{await page.close();}
    }
    assert.equal(standalone,project.scenarios.reduce((sum,scenario)=>sum+scenario.trace.steps.length*2,0));assert.equal(framed,project.scenarios.reduce((sum,scenario)=>sum+scenario.trace.steps.length,0));
  }finally{server?.close();await browser.close();await rm(directory,{recursive:true,force:true});}
});
