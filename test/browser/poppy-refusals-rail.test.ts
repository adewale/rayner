import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {collectProject} from '../../tools/lib/explain-project.ts';
import {buildExplainer,buildLoader} from '../../tools/lib/explain-build.ts';
import {reviewSubjects} from '../../tools/lib/explain-review-scene.ts';
import {storyFrames,inspectStoryFrame,verifyStoryTargets,reviewStoryScenario,elementSlots} from '../../tools/lib/explain-story-review.ts';
import {serve} from '../../tools/lib/explain-serve.ts';
import {launch} from '../../tools/lib/browser.ts';
import {liveSubjects,reviewLiveStates} from '../../tools/lib/explain-live-review.ts';
import {REVIEW_VIEWPORTS} from '../../tools/lib/review-sizes.ts';
import {SPACE,TONE} from '../../scenes/explainers/lib/poppy-kit.ts';

test('Poppy refusal service keys and rail clear all ten resting steps and eight live histories at390,1180 and framed390; original Sign in and Re-sign heights lose glyph cores',
  {skip:!process.env.EXPLAIN_BROWSER&&'set EXPLAIN_BROWSER=1 for actual refusal rail reader checks'},async()=>{
  const directory=await mkdtemp(join(tmpdir(),'rayner-refusal-rail-')),browser=await launch();
  let server:Awaited<ReturnType<typeof serve>>|undefined;
  try{
    const project=await collectProject('scenes/explainers/poppy-refusals',{capture:false,write:false}),subjects=await reviewSubjects(project);
    assert.equal(project.scenarios.length,1);const scenario=project.scenarios[0]!;assert.equal(scenario.trace.steps.length,10);
    await buildExplainer(project,join(directory,'scene.html'));await buildLoader(join(directory,'loader.js'));server=await serve(directory,0,'scene.html');
    const page=await browser.newPage({reducedMotion:'reduce'}),url=server.url+'/scene.html';
    try{
      const standalone=await reviewStoryScenario(page,url,scenario,subjects),framed=await reviewStoryScenario(page,url,scenario,subjects,undefined,undefined,true);
      assert.equal(standalone.length,20);assert.equal(framed.length,10);
      const histories=await liveSubjects(scenario);
      assert.equal(histories.length,8);assert.ok(histories.some(history=>JSON.stringify(history.sent)==='["mcp"]'));assert.ok(histories.some(history=>JSON.stringify(history.sent)==='["old-copy","answer"]'));
      const live=await reviewLiveStates(page,url,scenario,histories),framedLive=await reviewLiveStates(page,url,scenario,histories,undefined,true);
      assert.equal(live.length,16);assert.equal(framedLive.length,8);
      assert.deepEqual(standalone.map(row=>[row.width,row.step]),REVIEW_VIEWPORTS.flatMap(viewport=>scenario.trace.steps.map(step=>[viewport.width,step.step])));
      assert.deepEqual(framed.map(row=>[row.width,row.step]),scenario.trace.steps.map(step=>[390,step.step]));
      const frames=await storyFrames(scenario.Scene,subjects);let inverses=0;
      for(const viewport of REVIEW_VIEWPORTS)for(const [step,key,text] of [['scope','rail:sign-in:name','Sign in'],['seal','rail:fix:name','Re-sign']]){
        await page.setViewportSize(viewport);await page.goto(url+'?step='+step);await page.waitForSelector('[data-ready=true]');await page.locator('.leaving').waitFor({state:'detached'});
        const settle=()=>page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));await settle();
        const frame=frames.get(step!)!,target=frame.targets.find(target=>target.name===`emphasis: ${key}`)!;
        assert.ok(target,'the original highlighted remedy name remains an obligation');
        const labels=frame.labels.filter(label=>label.text===text);assert.equal(labels.length,1);
        const slots=elementSlots(frame,await page.locator('.stage').evaluate(stage=>stage.clientWidth)),wordSlots=labels[0]!.indices.map(index=>slots[index]!);
        const markIndices=frame.records.flatMap((record,index)=>{
          if(record.attrs.fill!==TONE.ink)return[];const points=record.attrs.d?.match(/-?\d+/g)?.map(Number)??[],ys=points.filter((_,i)=>i%2===1);
          return ys.length&&Math.min(...ys)===4365&&Math.max(...ys)===4435?[index]:[];
        });
        assert.equal(markIndices.length,1,'the fixed source underline is uniquely bound by its actual painted height');
        const markSlot=slots[markIndices[0]!]!;
        const healthy=await inspectStoryFrame(page,frame);assert.ok(verifyStoryTargets(frame,[healthy],step!,viewport.width,[target]).has(target.name));
        await page.locator('.stage svg:not(.leaving)').evaluate((svg,{indices,amount})=>{
          const paths=[...svg.children].filter(element=>element.tagName.toLowerCase()!=='defs') as SVGElement[];
          for(const index of indices)paths[index]!.style.translate=`0 ${amount}px`;
        },{indices:wordSlots,amount:SPACE.xs*1000});
        const damaged=await inspectStoryFrame(page,frame);
        assert.ok(labels[0]!.indices.every(index=>damaged.ink.some(ink=>ink.index===index&&ink.visible&&ink.complete&&!ink.painted)),'original height loses actual glyph cores while complete geometry survives');
        assert.throws(()=>verifyStoryTargets(frame,[damaged],step!,viewport.width,[target]),/missing or obscured paint/);
        await page.locator('.stage svg:not(.leaving)').evaluate((svg,index)=>{([...svg.children].filter(element=>element.tagName.toLowerCase()!=='defs')[index] as SVGElement).style.visibility='hidden';},markSlot);
        assert.ok(verifyStoryTargets(frame,[await inspectStoryFrame(page,frame)],step!,viewport.width,[target]).has(target.name),'removing only the underline restores the old-height word');
        await page.locator('.stage svg:not(.leaving)').evaluate((svg,index)=>{([...svg.children].filter(element=>element.tagName.toLowerCase()!=='defs')[index] as SVGElement).style.visibility='';},markSlot);
        const underlineRestored=await inspectStoryFrame(page,frame);
        assert.throws(()=>verifyStoryTargets(frame,[underlineRestored],step!,viewport.width,[target]),/missing or obscured paint/);
        await page.locator('.stage svg:not(.leaving)').evaluate((svg,indices)=>{const paths=[...svg.children].filter(element=>element.tagName.toLowerCase()!=='defs') as SVGElement[];for(const index of indices)paths[index]!.style.translate='';},wordSlots);
        assert.ok(verifyStoryTargets(frame,[await inspectStoryFrame(page,frame)],step!,viewport.width,[target]).has(target.name),'restoring repaired height retains both the word and underline');
        inverses++;
      }
      assert.equal(inverses,4,'both old-height labels fail at both actual standalone review widths');
    }finally{await page.close();}
  }finally{server?.close();await browser.close();await rm(directory,{recursive:true,force:true});}
});
