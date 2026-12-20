import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, writeFile, readFile, rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {collectProject, ROOT} from '../../tools/lib/explain-project.ts';
import {buildExplainer, buildLoader} from '../../tools/lib/explain-build.ts';
import {serve} from '../../tools/lib/explain-serve.ts';
import {launch} from '../../tools/lib/browser.ts';
import {embedSizeProblems} from '../../tools/lib/explain-embed-size.ts';

test('legacy responses do not override authored pictures or theme', {skip:!process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for response replay'}, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rayner-responses-'));
  let server: Awaited<ReturnType<typeof serve>> | undefined, browser: Awaited<ReturnType<typeof launch>> | undefined;
  try {
    await writeFile(join(dir,'scene.ts'), `import{Scene,Text,Group,keyed}from'rayner';import { Machine } from 'rayner/drawing';import { stage } from 'rayner/testing';
export default class Responses extends Scene{static meta={id:'responses'};state={ready:true};shown={guide:'keep'};async construct(){const s=stage(this,{heading:false,style:'blueprint'});await this.step('try',{title:'Send a request',caption:'The response is shown after each request.'});const v=await s.present({add:(st,_,sh)=>new Group(keyed(new Text(sh.result?.message??'Ready',{fontSize:.65}),'response')),runTime:0});s.keep(v,{describe:()=>this.shown.result?.message??'Ready'});const m=new Machine(this,{start:{ready:true},events:['ok','denied','clear'],next:st=>({...st}),result:({event})=>event==='clear'?undefined:{message:event==='ok'?'200 success':'403 denied'},views:[v],runTime:.2});await m.send('clear');}}`);
    const project = await collectProject(dir,{write:false});
    await buildExplainer(project,join(dir,'scene.html'));
    await buildLoader(join(dir,'loader.js'));
    server = await serve(dir,0,'scene.html');browser = await launch();
    const page = await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'}), fresh = await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
    const landed = async (p: typeof page,_log: string) => p.waitForFunction(()=>document.querySelector('[data-ready=true]')&&!document.querySelector('.stage[aria-busy],svg.leaving'));
    const picture = (p: typeof page)=>p.locator('.stage svg:not(.leaving)').evaluate(e=>e.outerHTML);
    await page.goto(server.url+'/scene.html?step=try');await page.waitForSelector('#content[data-ready=true]');await landed(page,'');
    const initial = await picture(page);
    const chrome=[];
    for(const theme of ['light','dark']){await fresh.goto(server.url+'/scene.html?step=try&theme='+theme);await fresh.waitForSelector('#content[data-ready=true]');await landed(fresh,'');assert.equal(await fresh.locator('.stage svg:not(.leaving)').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(18, 58, 99)');chrome.push(await fresh.locator('body').evaluate(e=>getComputedStyle(e).backgroundColor));}
    assert.notEqual(chrome[0],chrome[1],'chrome changes while the opaque stage retains its palette');
    for(const log of ['ok','ok,denied','clear']){
      await fresh.goto(server.url+'/scene.html?step=try&sent='+log);
      await landed(fresh,log);
      assert.equal(await picture(fresh),initial);
      assert.equal(await fresh.locator('[data-event]').count(),0);
    }
    assert.equal(await picture(page),initial);
    assert.match(await page.locator('#picture-summary').textContent()??'',/Ready/);
    execFileSync(process.execPath,[join(ROOT,'tools/explain.ts'),'build',dir,'--embed-sizes','--out',join(dir,'sized.html')],{encoding:'utf8'});
    assert.deepEqual(embedSizeProblems(JSON.parse(await readFile(join(dir,'sized.embed.json'),'utf8'))),[]);
    const receipt=JSON.parse(await readFile(join(dir,'sized.html.receipt.json'),'utf8'));
    assert.ok(receipt.components.embeddedFaceBytes>0 && receipt.components.embeddedFaceBytes<receipt.components.scriptBytes);
  } finally {await browser?.close();server?.close();await rm(dir,{recursive:true,force:true});}
});
