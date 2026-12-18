// Run from the repository root. All documents are supplied from local bytes.
// Only the default route is measured, including any optional detail stops.
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const dir = process.env.RESULTS || 'out/argument';
const [arm,...pick] = process.argv.slice(2);
const ids = Array.from({length:6},(_,i)=>readFileSync('bench/argument/briefs/'+i+'.txt','utf8').trim().split('\n').map(x=>x.split(' |')[0])).flat();
if (ids.length!==60 || new Set(ids).size!==60) throw Error('expected 60 distinct subjects');
if (!['plain','method','rayner'].includes(arm)) throw Error('choose plain, method or rayner');
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
const queue = pick.length?pick:ids;
mkdirSync(dir+'/read/'+arm,{recursive:true});
async function visit(id, width, body) {
  const errors=[], stops=[];
  const page=await browser.newPage({viewport:{width,height:width===390?844:800},reducedMotion:'reduce'});
  page.setDefaultTimeout(20000);
  const url='https://local.invalid/'+id+'.html';
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',route=>{
    if (route.request().url()===url) return route.fulfill({contentType:'text/html; charset=utf-8', body});
    errors.push('unexpected request '+route.request().url());return route.abort();
  });
  try {
    await page.addInitScript(()=>{document.addEventListener('rayner:step',ev=>window.lastStop=ev.detail)});
    await page.goto(url);
    const check=async (id)=> {
      const view=await page.evaluate(()=>{
        const el=q=>document.querySelector(q)?.textContent?.trim();
        return {overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth),
          caption:el('.caption'),summary:el('#picture-summary'),title:el('button[data-step][aria-current=step] .title'),
          ink:!!document.querySelector('.stage svg'),words:document.querySelector('.stage')?undefined:document.body.innerText.trim()};
      });
      if (view.overflow>1) errors.push(id+' horizontal overflow '+view.overflow);
      if(arm==='rayner'?!view.ink:!view.words)errors.push(id+' missing content');
      stops.push(width===390?{id,overflow:view.overflow}:{id,...view});
    };
    if(arm==='rayner'){
      await page.waitForFunction(()=>window.lastStop?.step && document.querySelector('[data-ready=true]'));
      const {steps,settings}=await page.evaluate(()=>({steps:[...document.querySelectorAll('button[data-step]')].filter(b=>b.querySelector('.title')).sort((a,b)=>a.dataset.index-b.dataset.index).map(b=>b.dataset.step),settings:window.lastStop.settings}));
      const receipt=JSON.parse(readFileSync(dir+'/rayner/'+id+'.html.receipt.json'));
      const expected=receipt.scenarios.find(s=>Object.keys({...settings,...s.settings}).every(k=>s.settings[k]===settings[k]));
      if(!expected||steps.length!==expected.steps||new Set(steps).size!==steps.length) throw Error('step inventory mismatch '+JSON.stringify({steps,settings,expected}));
      for(const step of steps){
        await page.evaluate(step=>{if(window.lastStop.step!==step)document.querySelector('button[data-step="'+CSS.escape(step)+'"]').click()},step);
        await page.waitForFunction(step=>window.lastStop?.step===step,step);
        await check(step);
      }
    }else await check('page');
  } catch(e){errors.push(String(e))}
  finally{await page.close()}
  return {width,errors,stops};
}
async function worker(){
  while(queue.length){
    const id=queue.shift();
    const file=(arm==='plain'?'bench/argument/plain':dir+'/'+arm)+'/'+id+'.html';
    const body=readFileSync(file);
    const result={id,arm,sha256:createHash('sha256').update(body).digest('hex'),bytes:body.length,browser:browser.version(),views:[]};
    for(const width of [1280,390])result.views.push(await visit(id,width,body));
    writeFileSync(dir+'/read/'+arm+'/'+id+'.json',JSON.stringify(result,null,2)+'\n');
    console.log(arm,id,result.views.map(v=>v.stops.length),result.views.flatMap(v=>v.errors));
  }
}
try {await Promise.all([worker(),worker(),worker()])}finally{await browser.close()}
