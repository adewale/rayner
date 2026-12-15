import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { renderAsync } from '@resvg/resvg-js';
import { Scene, Rectangle, Text, keyed, toSvgString } from '../../src/index.ts';
import { mobjectId } from '../../src/mobject.ts';
import { callout, drawContext } from '../../explain/drawing.ts';
import { emphasises } from '../../explain/look.ts';
import { isFurniture } from '../../explain/internal.ts';
import { loadFonts } from '../../explain/testing.ts';
import { storyFrame, reviewStoryScenario } from '../../tools/lib/explain-story-review.ts';
import { collectProject } from '../../tools/lib/explain-project.ts';
import { buildExplainer } from '../../tools/lib/explain-build.ts';
import { serve } from '../../tools/lib/explain-serve.ts';
import { launch } from '../../tools/lib/browser.ts';

await loadFonts();
const drawing = drawContext({ palette: { paper: '#ffffff', ink: '#222222', accent: '#0969da', muted: '#656d76' } });
const previous = () => ({ emphasis: new Map(), paint: [] });
const fixture = () => {
  const scene = new Scene({ async frame() {} });
  const ground = new Rectangle({ width: 16, height: 9, fill: '#ffffff', stroke: 'none' });
  ground.role = 'backdrop';
  const note = callout(drawing, [0, 0], 'Data starts here', { key: 'note', size: 0.8 });
  scene.add(ground, note);
  const backing = note.children.find(part => part.key === 'note:backing')!;
  return { scene, note, backing };
};

test('annotation backing stays in paint and layout while generic changed-art subjects retain the leader, dot and complete words', async () => {
  const { scene, note, backing } = fixture();
  assert.equal(backing.role, 'backing');
  assert.equal(isFurniture(backing), false, 'backing has no stage backdrop/frame semantics');
  const copy = note.copy(), copied = copy.children.find(part => part.key === 'note:backing')!;
  assert.equal(copied.role, 'backing');
  assert.deepEqual(copy.box(), note.box());
  const { frame } = await storyFrame(scene, 'read', previous(), []);
  const backingIndex = frame.records.findIndex(record => record.id === mobjectId(backing));
  assert.ok(backingIndex >= 0, 'the full backing remains in rendered records');
  assert.ok(!frame.targets.some(target => target.indices.includes(backingIndex)), 'only fallback discovery omits the protective backing');
  assert.ok(frame.targets.some(target => target.name === 'changed: note:line'));
  assert.ok(frame.targets.some(target => target.name === 'changed: note:dot'));
  assert.ok(frame.targets.some(target => target.name === 'changed: Data starts here'));
  const plain = keyed(new Rectangle({ width: 2, height: 1, fill: '#ffffff', stroke: 'none' }).moveTo([-4, -2]), 'plain-paper');
  scene.add(plain);
  const ordinary = (await storyFrame(scene, 'read', previous(), [])).frame;
  assert.ok(ordinary.targets.some(target => target.name === 'changed: plain-paper'), 'color alone cannot exempt arbitrary artwork');
  for (const key of ['note:backing', 'note']) {
    const named = (await storyFrame(scene, 'read', previous(), [{ step: 'read', targets: [{ key }] }])).frame;
    assert.ok(named.targets.find(target => target.name === key)!.indices.includes(named.records.findIndex(record => record.id === mobjectId(backing))), 'an explicit backing or whole annotation keeps the backing obligation');
  }
  emphasises(scene, () => [[backing, 'selected paper']]);
  const selected = (await storyFrame(scene, 'read', previous(), [])).frame;
  assert.ok(selected.targets.find(target => target.name === 'emphasis: note:backing')!.indices.includes(backingIndex), 'helper intent remains mandatory');
});

test('native backing still occludes a word and arbitrary same-paper art contributes no pixels', async () => {
  const { scene, note, backing } = fixture();
  const hidden = new Text('SECRET', { fontSize: 0.5, color: '#ff0000' }).moveTo(backing.center());
  scene.remove(note).add(hidden, note);
  const snapshot = () => toSvgString(scene, { width: 1180, background: '#ffffff' });
  const baselineSVG = snapshot();
  hidden.setOpacity(0); const removedSVG = snapshot(); hidden.setOpacity(1);
  const native = async (svg: string) => { const result = await renderAsync(svg, { font: { loadSystemFonts: false } }); return result.pixels; };
  const baseline = await native(baselineSVG);
  assert.ok(baseline.equals(await native(removedSVG)), 'the backing remains an actual opaque foreground occluder');
  scene.remove(note).add(note); // preserve the authored order before the exposed control
  backing.setOpacity(0); const exposedSVG = snapshot(); backing.setOpacity(1);
  assert.ok(!baseline.equals(await native(exposedSVG)), 'the same hidden word contributes when its backing is absent');
  const plain = new Rectangle({ width: 2, height: 1, fill: '#ffffff', stroke: 'none' }).moveTo([-4, -2]);
  scene.add(plain);
  assert.ok(baseline.equals(await native(snapshot())), 'an arbitrary same-paper rectangle has zero contribution but is still a required fallback subject');
});

test('served backing discovery protects callout ink and keeps explicit paper, helper intent, plain paper and occluded words strict',
  { skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for served backing ownership checks' }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rayner-story-backing-'));
  const browser = await launch();
  let server: Awaited<ReturnType<typeof serve>> | undefined;
  try {
    await writeFile(join(dir, 'scene.ts'), `import{Scene,Rectangle,Text,keyed}from'rayner';import { stage } from 'rayner/explain';import { settingsOf } from 'rayner/testing';import{callout}from'rayner/drawing';import{emphasises}from'${new URL('../../explain/look.ts', import.meta.url).pathname}';
export default class Reading extends Scene{static meta={id:'backing',title:'The annotation explains the data'};
static settings=[{id:'mode',label:'Subject',default:'callout',options:['callout','rectangle','backing','whole','emphasis','occluder'].map(value=>({value,label:value}))}];
async construct(){const s=stage(this,{style:'github-light',heading:false}),mode=settingsOf(this).mode;await this.step('read',{caption:'The annotation locates the data.'});
const note=callout(s.drawing,[0,0],'Data starts here',{key:'note',size:.8}),backing=note.children.find(part=>part.role==='backing');
if(mode==='occluder')this.add(new Text('SECRET',{fontSize:.5,color:'#ff0000'}).moveTo(backing.center()));this.add(note);
if(mode==='rectangle')this.add(keyed(new Rectangle({width:2,height:1,fill:s.look.paper,stroke:'none'}).moveTo([-4,-2]),'plain-paper'));
if(['backing','whole','emphasis'].includes(mode)){note.children.find(part=>part.key==='note:text').moveTo([0,-2]);this.add(keyed(new Rectangle({width:backing.width()+.4,height:backing.height()+.4,fill:'#ddeeff',stroke:'none'}).moveTo(backing.center()),'paper-cover'));}
if(mode==='emphasis')emphasises(this,()=>[[backing,'selected paper']]);}}`);
    const project = await collectProject(dir, { write: false, capture: false });
    assert.equal(project.scenarios.length, 6);
    await buildExplainer(project, join(dir, 'scene.html'));
    server = await serve(dir, 0, 'scene.html');
    const url = server.url + '/scene.html';
    const declarations = (mode: string) => mode === 'backing' || mode === 'whole'
      ? [{ step: 'read', targets: [{ key: mode === 'backing' ? 'note:backing' : 'note' }] }]
      : mode === 'occluder' ? [{ step: 'read', targets: [{ text: 'SECRET' }] }] : [];
    const control = project.scenarios.find(scenario => scenario.values.mode === 'callout')!;
    const page = await browser.newPage();
    try {
      const rows = await reviewStoryScenario(page, url, control);
      assert.equal(rows.length, 2);
      assert.ok(rows.every(row => row.targets.includes('changed: note:line') && row.targets.includes('changed: Data starts here')));
    } finally { await page.close(); }
    for (const mode of ['rectangle', 'backing', 'whole', 'emphasis', 'occluder']) {
      const sample = project.scenarios.find(scenario => scenario.values.mode === mode)!;
      const page = await browser.newPage();
      try {
        await assert.rejects(reviewStoryScenario(page, url, sample, declarations(mode)), /missing or obscured paint/, `${mode}: the required subject still contributes pixels`);
      } finally { await page.close(); }
    }
    for (const part of ['line', 'text']) {
      const page = await browser.newPage();
      try {
        await page.addInitScript(part => document.addEventListener('rayner:step', () => {
          const paths = [...document.querySelectorAll('.stage svg:not(.leaving) path')] as SVGElement[];
          const target = part === 'line' ? paths.find(path => path.getAttribute('stroke-width') === '20')
            : paths.filter(path => path.getAttribute('fill') !== 'none').sort((a, b) => (b.getAttribute('d')?.length ?? 0) - (a.getAttribute('d')?.length ?? 0))[0];
          if (!target) throw new Error('missing callout poison target');
          const before = getComputedStyle(target).opacity;
          target.style.opacity = '0';
          (window as unknown as { backingPoison: string[] }).backingPoison = [before, getComputedStyle(target).opacity];
        }), part);
        await assert.rejects(reviewStoryScenario(page, url, control), /has hidden or clipped ink|missing or obscured paint/, `${part}: the generic callout remains protected`);
        assert.deepEqual(await page.evaluate(() => (window as unknown as { backingPoison: string[] }).backingPoison), ['1', '0'], 'CSSOM poison applied to visible callout ink');
      } finally { await page.close(); }
    }
  } finally { await browser.close(); server?.close(); await rm(dir, { recursive: true, force: true }); }
});
