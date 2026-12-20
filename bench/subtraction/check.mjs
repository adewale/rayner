// Run after build.mjs. Use the project's existing browser installation.
import assert from 'node:assert/strict';
import {launch} from '../../tools/lib/browser.ts';

const examples=['hanoi','henge','how-rayner-works','reservoir-sampling','state-machine'];
const counts=[4,3,3,5,3];
const browser=await launch();
try {
  for(const [i,id] of examples.entries()){
    const {story}=await import('./'+id+'.mjs');
    const stops=[];
    story((title,text,draw,seconds)=>stops.push({title,text,draw,seconds}));
    assert.equal(stops.length,counts[i]);
    for(const {draw,seconds} of stops){
      if(seconds)assert.notEqual(draw(0),draw(1));
      for(const t of [0,.25,.5,.75,1])assert.doesNotMatch(draw(t),/NaN|undefined|Infinity/);
    }
    const last=stops.at(-1).draw(1);
    if(id==='hanoi')assert.match(last,/C from bottom: 3, 2, 1/);
    if(id==='reservoir-sampling'){
      const matrix=stops[3].draw(1);
      for(const name of ['Ada','Ben','Cy','Dee'])assert.equal(matrix.split('>'+name+'<').length-1,6);
    }
    if(id==='state-machine')assert.match(last,/CLOSING.*received 1/);
    if(id==='how-rayner-works')assert.equal(last.match(/<polygon/g).length,8);
    if(id==='henge')assert.match(last,/25 May.*16 Jul/);
    const url=new URL('../../out/subtraction/editions/'+id+'.html',import.meta.url);
    for(const width of [320,960]){
      const page=await browser.newPage({viewport:{width,height:700},offline:true,reducedMotion:'reduce'});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
      await page.goto(url.href);
      const read=()=>page.locator('figure').innerHTML();
      for(const [n,s] of stops.entries()){
        if(n)await page.keyboard.press('ArrowRight');
        const end=await read();
        assert.ok(end.length>100);
        assert.equal(await page.locator('h1').innerText(),s.title);
        assert.ok(await page.locator('svg').getAttribute('aria-label'));
        assert.equal(new URL(page.url()).searchParams.get('step'),String(n+1));
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await page.reload();
        assert.equal(await read(),end);
        if(n){
          await page.keyboard.press('ArrowLeft');
          await page.locator('button').last().click();
          assert.equal(await read(),end);
        }
      }
      await page.locator('button').last().click();
      assert.equal(await page.locator('h1').innerText(),stops[0].title);
      if(stops[1].seconds){
        await page.emulateMedia({reducedMotion:'no-preference'});
        await page.keyboard.press('ArrowRight');
        const start=await read();
        await page.waitForFunction(initial=>document.querySelector('figure').innerHTML!==initial,start);
        await page.keyboard.press('ArrowLeft');
        const back=await read();
        await page.waitForTimeout(100);
        assert.equal(await read(),back);
      }
      assert.deepEqual(errors,[]);
      console.log('OK',id,width,stops.length);
      await page.close();
    }
  }
} finally { await browser.close(); }
