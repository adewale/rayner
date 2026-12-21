// Browser smoke test, independent of the generator. All inputs are local files.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import * as L from '../../out/lantern-study/src/index.ts';

const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(process.argv[2] ?? resolve(here, '../../out/three/gallery'));
const ids = readdirSync(here).filter(f => f.endsWith('.mjs') && !['check.mjs', 'run.mjs'].includes(f)).map(f => f.slice(0, -4));
// build.ts asserts that the modules match the published lessons; the inventory it wrote must match them too (below).
const executablePath = process.env.CHROMIUM_EXECUTABLE_PATH || ['/usr/bin/chromium', '/usr/bin/google-chrome'].find(existsSync);
const browser = await chromium.launch({executablePath});
const failures = [];
const inventory = JSON.parse(readFileSync(resolve(dir, 'inventory.json'), 'utf8'));
assert.deepEqual(inventory.map(row => row.id).sort(), [...ids].sort());
let steps = 0, controls = 0, readers = 0, id;
try {
  const page = await browser.newPage({viewport: {width:1440, height:900}});
  page.setDefaultTimeout(5000);
  page.on('pageerror', e => failures.push([id, e.message]));
  await page.setContent(readFileSync(resolve(dir, 'index.html'), 'utf8'));
  assert.deepEqual(await page.locator('#study option').evaluateAll(items => items.map(o => o.value)), ids);

  for (id of ids) {
    if (process.env.VERBOSE) console.log(id);
    try {
      const mod = await import('./' + id + '.mjs');
      // This revision treats the last plain object as options. An animate
      // builder there would silently disappear, even among other animations.
      class CheckedScene extends mod.lantern(L) {
        play(...args) {
          assert.ok(!args.at(-1)?._isAnimateBuilder, 'supply explicit options after .animate');
          return super.play(...args);
        }
      }
      const scene = await new CheckedScene(new L.NullSink(), {fps:6}).run();
      assert.ok(scene.steps.length >= 2 && Object.keys(scene.state).length, 'missing steps or state');
      assert.equal(new Set(scene.steps.map(s => s.name)).size, scene.steps.length);
      await page.selectOption('#study', id);
      await page.waitForFunction(id => document.body.dataset.study === id, id);
      const stage = page.locator('#stage');
      let previous;
      for (const [i, step] of scene.steps.entries()) {
        if (i) await page.locator('#forward').evaluate(b => b.click());
        await page.waitForFunction(name => {
          const stage = document.querySelector('#stage');
          return stage.dataset.step === name && stage.dataset.status === 'ready' && stage.querySelector('svg path') !== null;
        }, step.name);
        assert.equal(await page.textContent('#caption'), step.meta.caption);
        const picture = await stage.evaluate(el => el.querySelector('svg').innerHTML);
        assert.ok(picture !== previous, 'unchanged SVG at ' + step.name);
        previous = picture;
        steps++;
      }
      await page.locator('#replay').evaluate(b => b.click());
      await page.waitForFunction(() => document.querySelector('#stage[data-status="playing"] svg path') !== null);
      await page.locator('#back').evaluate(b => b.click());
      const plain = page.frameLocator('#plain-frame');
      const body = plain.locator('body');
      await body.waitFor();
      const changed = await body.evaluate(async body => {
        const read = () => body.innerHTML + [...body.querySelectorAll('canvas')].map(c => c.toDataURL()).join('');
        const before = read();
        for (const item of body.querySelectorAll('select, input, button')) {
          if (item.disabled) continue;
          if (item.tagName === 'SELECT') {
            item.selectedIndex = (item.selectedIndex + 1) % item.options.length;
            item.dispatchEvent(new Event('change', {bubbles:true}));
          } else if (item.type === 'range') {
            item.value = item.value === item.max ? item.min : item.max;
            item.dispatchEvent(new Event('input', {bubbles:true}));
          } else item.click();
          await Promise.resolve();
          if (read() !== before) return true;
        }
        return false;
      });
      assert.ok(changed, 'no visible response to native controls');
      controls++;
    } catch(e) {
      console.error(id,e.message.slice(0,120));
      failures.push([id,e.message.slice(0,220)]);
    }
  }

  // Exercise the local bundle at phone width. Serve only the generated files
  // in memory so a network request cannot accidentally complete the page.
  const phone = await browser.newPage({viewport:{width:390, height:840}, reducedMotion:'reduce'});
  phone.setDefaultTimeout(10000);
  phone.on('pageerror', e => failures.push([id, e.message]));
  await phone.addInitScript(() => document.addEventListener('rayner:step', e => { window.ready = e.detail.step; }));
  await phone.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost' || !/^\/[\w-]+\.html$/.test(url.pathname)) {
      failures.push([id, url.href.slice(0,120)]);
      return route.abort();
    }
    return route.fulfill({path:resolve(dir, url.pathname.slice(1)), contentType:'text/html'});
  });
  for (const study of inventory) {
    id = study.id;
    try {
      await phone.goto('http://localhost/index.html#' + id);
      await phone.waitForFunction(expected => document.body.dataset.study === expected, id);
      await phone.selectOption('#view', 'rayner');
      const reader = phone.frameLocator('#reader');
      await reader.locator('.stepper .primary').waitFor();
      const frame = await (await phone.locator('#reader').elementHandle()).contentFrame();
      await frame.waitForFunction(() => window.ready);
      const first = await frame.evaluate(() => window.ready);
      await reader.locator('.stepper .primary').click();
      await frame.waitForFunction(before => window.ready && window.ready !== before, first);
      const next = await frame.evaluate(() => window.ready);
      assert.ok(study.scenarios.some(({steps, details}) => {
        const path = steps.filter(step => !details.includes(step));
        return path[0] === first && path[1] === next;
      }), JSON.stringify({first, next}));
      assert.ok((await reader.locator('.caption').innerText()).trim().length);
      assert.ok(await reader.locator('.stage svg path').count());
      readers++;
    } catch (e) {
      console.error(id, e.message.slice(0,120));
      failures.push([id, e.message.slice(0,220)]);
    }
  }
} finally {
  await browser.close();
}
console.log(ids.length + ' studies, ' + steps + ' Lantern step endpoints, ' + controls + ' responding HTML experiments, ' + readers + ' embedded Rayner first moves');
if (failures.length) {
  console.error(failures);
  process.exitCode = 1;
}
