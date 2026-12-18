import {launch} from '../../../tools/lib/browser.ts';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const base='https://offline.invalid/The-last-song';
const browser=await launch('Check both offline stories');
const errors=[];
try {
 for(const width of [1280,375]){
  const page=await browser.newPage({offline:true,viewport:{width,height:width===375?812:820},reducedMotion:width===375?'reduce':'no-preference'});
  page.on('pageerror',e=>{console.log('error',e.message); errors.push(e.message)});
  await page.route('**/*',route=>{const url=route.request().url();if(![base+'.html',base+'-essay.html'].includes(url.split('?')[0])){errors.push(url);return route.abort()} return route.fulfill({contentType:'text/html;charset=utf-8',body:readFileSync(resolve(process.argv[2]||'.',new URL(url).pathname.slice(1)))})});
  const snap=async name=>{if(process.env.SHOTS)await page.screenshot({path:'tmp-'+name+width+'.jpg',quality:72})};
  const ready=()=>page.waitForSelector('html[data-ready]',{timeout:4000});
  await page.goto(base+'.html');await ready();assert.equal(await page.locator('#reader').getAttribute('class'),'show');
  for(let i=0;i<20;i++) {
    const data=await page.evaluate(()=>[document.querySelector('section:not([hidden]) h1').textContent,document.documentElement.scrollWidth,document.documentElement.scrollHeight,document.querySelector('.stage .art').ariaLabel]);
    assert.equal(data[1],width);assert.ok(data[3]);
    if(data[2]>page.viewportSize().height)console.log('scroll',width,data[0],data[2]);
    if(i===18 || i===19){
      if(width===1280)await page.waitForTimeout(600);
      await snap('end'+i);
    }
    if(i===6 && width===1280)await page.waitForTimeout(610);
    await page.locator('#next').click();
  }
  assert.equal(await page.locator('#seek').inputValue(),'0');
  await page.clock.install();
  await page.locator('#play').click();
  await page.clock.fastForward(22000);
  assert.equal(await page.locator('#seek').inputValue(),'1');
  await page.locator('#play').click();
  await page.locator('#prev').click();
  await page.keyboard.press('ArrowRight');assert.equal(await page.locator('#seek').inputValue(),'1');
  await page.locator('#prev').click();
  await page.locator('#seek').focus();await page.keyboard.press('End');assert.ok(page.url().endsWith('#reservoir'));
  await page.reload();await ready();assert.equal(await page.locator('h1:visible').innerText(),'A fair draw at every ring');
  const ending=await page.locator('.quote').innerText();
  await page.locator('#mode').click();
  assert.ok(page.url().includes('?mode=essay#reservoir'));
  assert.equal(await page.locator('section:visible').count(),20);
  assert.equal(await page.locator('.quote').innerText(),ending);
  await page.locator('#mode').click();
  assert.equal(await page.locator('#seek').inputValue(),'19');
  await page.goto(base+'-essay.html');await ready();
  assert.equal(await page.locator('section:visible').count(),20);
  assert.equal(await page.locator('.quote').innerText(),ending);
  assert.equal(await page.locator('.essay .art svg:visible').count(),6);
  assert.equal((await page.evaluate(()=>document.documentElement.scrollWidth)),width);
  for (const fig of ['compare','callers']){
    const buttons=page.locator('#'+fig+' button');
    for(const b of await buttons.all()) {
      await b.click();
      assert.equal(await b.getAttribute('aria-pressed'),'true');
      assert.equal(await page.locator('#'+fig+' figcaption').innerText(),await b.getAttribute('data-note'));
    }
    if(width===1280)await page.waitForTimeout(1090);

    await buttons.first().click();
  }
  await page.goto(base+'.html?mode=essay#fair');await ready();
  await page.locator('#mode').click();
  assert.equal(await page.locator('#seek').inputValue(),'11');
  await page.goto(base+'-essay.html?mode=player#five');await ready();
  assert.equal(await page.locator('#seek').inputValue(),'13');
  await page.close();
  console.log(width,'passed');
 }
 assert.deepEqual(errors,[]);
} finally {await browser.close()}
