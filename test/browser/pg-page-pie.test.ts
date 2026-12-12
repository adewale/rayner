import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {Project} from '../../tools/lib/explain-project.ts';
import type {StoryFrame} from '../../tools/lib/explain-story-review.ts';
import {collectProject} from '../../tools/lib/explain-project.ts';
import {buildExplainer,buildLoader} from '../../tools/lib/explain-build.ts';
import {reviewSubjects} from '../../tools/lib/explain-review-scene.ts';
import {storyFrames,inspectStoryFrame,verifyStoryTargets} from '../../tools/lib/explain-story-review.ts';
import {openReviewReader} from '../../tools/lib/review-reader.ts';
import {serve} from '../../tools/lib/explain-serve.ts';
import {launch} from '../../tools/lib/browser.ts';
import {REVIEW_VIEWPORTS,PHONE_VIEWPORT} from '../../tools/lib/review-sizes.ts';
import {COLORS} from '../../scenes/explainers/pg-page/picture.ts';

test('PG full and marked why pies retain every actual subject and both tiny wedge records at390,1180 and framed390',
  {skip:!process.env.EXPLAIN_BROWSER&&'set EXPLAIN_BROWSER=1 for actual PG pie reader checks'},async()=>{
  const directory=await mkdtemp(join(tmpdir(),'rayner-pg-pie-')),browser=await launch();
  let server:Awaited<ReturnType<typeof serve>>|undefined;
  try{
    const project=await collectProject('scenes/explainers/pg-page',{capture:false,write:false}),declared=await reviewSubjects(project);
    assert.deepEqual(project.scenarios.map(s=>s.values.column),['int4','int8','int4-text']);
    const cases:{scenario:Project['scenarios'][number];step:string;frame:StoryFrame;wedges:number[]}[]=[];
    for(const scenario of project.scenarios){
      const applicable=declared.filter(c=>Object.entries(c.settings??{}).every(([k,v])=>scenario.values[k]===v)),frames=await storyFrames(scenario.Scene,applicable);
      for(const step of ['full','why']){
        const frame=frames.get(step)!;
        const lettering=new Set(frame.labels.flatMap(l=>l.indices)),art=(i:number)=>!frame.chrome.includes(i)&&!lettering.has(i);
        const pageHeader=frame.records.findIndex((r,i)=>art(i)&&r.attrs.fill===COLORS.pageHeader);
        const free=step==='full'?frame.records.findIndex((r,i)=>art(i)&&r.attrs.fill===COLORS.free):frame.targets.find(t=>t.name==='emphasis: slice:Free space')!.indices.find(i=>art(i)&&frame.records[i]!.attrs.fill!=='none')!;
        assert.ok(pageHeader>=0&&free>=0);assert.notEqual(pageHeader,free);
        if(step==='full')for(const index of [pageHeader,free])assert.equal(frame.records[index]!.attrs.stroke,'none','full-page object is the bare data fill');
        else assert.notEqual(frame.records[free]!.attrs.stroke,'none','why compares the marked wedge including its intentional outline');
        cases.push({scenario,step,frame,wedges:[pageHeader,free]});
      }
    }
    assert.equal(cases.length,6);
    await buildExplainer(project,join(directory,'scene.html'));await buildLoader(join(directory,'loader.js'));server=await serve(directory,0,'scene.html');
    let standalone=0,framed=0;
    for(const inFrame of [false,true])for(const viewport of inFrame?[PHONE_VIEWPORT]:REVIEW_VIEWPORTS){
      const page=await browser.newPage({viewport,reducedMotion:'reduce'});
      try{for(const item of cases){
        const query=new URLSearchParams({...item.scenario.values,step:item.step}),reader=await openReviewReader(page,server.url+'/scene.html?'+query,inFrame);
        await reader.waitForSelector('[data-ready=true]');await reader.locator('.leaving').waitFor({state:'detached'});await reader.waitForFunction(()=>!document.querySelector('#content.loading'));
        const settle=()=>reader.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));await settle();
        assert.equal(await reader.evaluate(()=>innerWidth),viewport.width);
        const frame:StoryFrame={...item.frame,targets:[...item.frame.targets,...item.wedges.map((index,i)=>({name:i?'Free-space wedge record':'Page-header wedge record',indices:[index],opening:false}))]},views=[await inspectStoryFrame(reader,frame)],seen=new Set([views[0]!.viewBox]),next=reader.locator('.view-controls > button').first();
        if(await next.isVisible()&&await next.isEnabled())for(let n=0;n<=frame.records.length;n++){
          await next.click();await settle();const view=await inspectStoryFrame(reader,frame);if(seen.has(view.viewBox))break;
          seen.add(view.viewBox);views.push(view);assert.ok(n<frame.records.length,'the real reader tour terminates');
        }
        const verified=verifyStoryTargets(frame,views,item.step,viewport.width);
        assert.deepEqual([...verified],[...new Set(frame.targets.map(t=>t.name))],`${item.scenario.values.column}/${item.step}/${viewport.width}/${inFrame}: every original and wedge subject is painted`);
        if(inFrame)framed++;else standalone++;
      }}finally{await page.close();}
    }
    assert.equal(standalone,12);assert.equal(framed,6);
  }finally{server?.close();await browser.close();await rm(directory,{recursive:true,force:true});}
});
