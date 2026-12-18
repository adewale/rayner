import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Text, VMobject, toSvgString } from '../../../src/index.ts';
import { loadFonts, loadProject } from '../../../explain/testing.ts';
import { routeInkCheck } from '../lib/route-ink/fidelity.ts';
import Refusals from './scene.ts';
import { SEAL_AT, RAIL, FIX_NAME, drawWorld } from './picture.ts';
import type { World } from './model.ts';
import type { Box, Mobject, Scene } from '../../../src/index.ts';
import {renderAsync} from '@resvg/resvg-js';
import {drawContext} from '../../../explain/drawing.ts';
import {isRefusal} from '../../../explain/model.ts';
import {STORY,next,start} from './model.ts';
import {PALETTE,SPACE,STROKE,TONE} from '../lib/poppy-kit.ts';

await loadFonts();

/** Reject measured damage immediately. Incomplete source/travel witnesses are checked
 * at the end of the run; continuing a known-bad route only allocates more native rasters. */
function rejectInkLoss(check: ReturnType<typeof routeInkCheck>, label: string): void {
  check.assertUnobstructed(label);
}

test('the replacement keys clear the API and MCP lettering as they travel to their hooks', async () => {
  const project = await loadProject(Refusals, import.meta.dirname);
  const api = routeInkCheck(), mcp = routeInkCheck();
  const wrongApi = routeInkCheck(), wrongMcp = routeInkCheck();
  const endpoints = new Map<string, number[]>();
  const hooks = new Map<string, number[]>();
  const poisoned = new Map<string, number>();
  for (const scenario of project.scenarios) {
    await new scenario.Scene({
      async frame(scene) {
        const at = scene.currentStep?.path;
        if (at !== 'slip' && at !== 'one-door') return;
        const words = scene.familyMembers().filter((word): word is Text => word instanceof Text &&
          (word.key?.startsWith('lane:') && word.key.endsWith(':name') || word.key === 'agent:name' || word.key === 'agent:mcp-key:name'));
        const moverKey = at === 'slip' ? 'agent:key:flight' : 'agent:mcp-key:flight';
        await (at === 'slip' ? api : mcp).frame(scene, moverKey, words);
        rejectInkLoss(at === 'slip' ? api : mcp, at === 'slip' ? 'API key' : 'MCP key');
        const target = scene.familyMembers().find(m => m.key === moverKey.replace(':flight', '') && m.family().some(p =>
          p instanceof VMobject && p.hasPoints() && p.style.opacity > 0.5));
        if (target) hooks.set(moverKey, target.center());
        const mover = scene.familyMembers().find(m => m.key === moverKey && m.family().some(p =>
          p instanceof VMobject && p.hasPoints() && p.style.opacity > 0.5));
        if (!mover) return;
        endpoints.set(moverKey, mover.center());
        if ((poisoned.get(moverKey) ?? 0) < 2) {
          const name = words.find(m => m.text === (at === 'slip' ? 'API' : 'MCP'))!;
          const from = mover.center();
          mover.moveTo(name.center());
          await (at === 'slip' ? wrongApi : wrongMcp).frame(scene, moverKey, [name]);
          mover.moveTo(from);
          poisoned.set(moverKey, (poisoned.get(moverKey) ?? 0) + 1);
        }
      },
    }).run();
  }
  api.assertClear('API key', ['API', 'your agent']);
  mcp.assertClear('MCP key', ['API', 'MCP', 'your agent', 'for MCP']);
  for (const key of ['agent:key:flight', 'agent:mcp-key:flight']) {
    const end = endpoints.get(key)!, hook = hooks.get(key)!;
    assert.ok(end && hook && Math.hypot(end[0]! - hook[0]!, end[1]! - hook[1]!) < 1e-5, `${key} docks on its actual resting drawing`);
  }
  assert.deepEqual([...poisoned.values()], [2, 2]);
  assert.throws(() => wrongApi.assertClear('direct API key', ['API']), /hides \d+ painted text pixels/);
  assert.throws(() => wrongMcp.assertClear('inward MCP key', ['MCP']), /hides \d+ painted text pixels/);
});

test('tickets preserve station ink and lane signs; delegations preserve the station name up to docking', async () => {
  const project = await loadProject(Refusals, import.meta.dirname);
  assert.equal(project.scenarios.length, 1);
  const ticketStation = routeInkCheck(), ticketWords = routeInkCheck(), delegation = routeInkCheck(), seal = routeInkCheck();
  const poisonedStation = routeInkCheck(), poisonedName = routeInkCheck();
  const rows = new Map<string, Set<number>>(), trips = new Set<string>(), tickets = new Set<object>();
  const endpoints = new Map<string, number[]>();
  const wrongDelegation = routeInkCheck();
  let stationPoison = 0, namePoison = 0;
  let layoutPoison = false, missingRoadPoison = false, delegationPoison = 0;
  await new project.scenarios[0]!.Scene({async frame(scene) {
    const family = scene.familyMembers();
    const visible = (key: string) => family.filter(m => m.key === key && m.family().some(p =>
      p instanceof VMobject && p.hasPoints() && p.style.opacity * Math.max(p.style.fillOpacity, p.style.strokeOpacity) > 0.5));
    const signs = family.filter((m): m is Text => m instanceof Text && !!m.key?.startsWith('lane:') && m.key.endsWith(':name'));
    for (const sign of signs) if (visible(sign.key!).includes(sign)) {
      const values = rows.get(sign.key!) ?? new Set<number>();
      values.add(Math.round(sign.anchorPoint()[1] * 1e5) / 1e5);
      rows.set(sign.key!, values);
    }
    const station = family.find(m => m.key === 'agent:station'), name = family.find(m => m.key === 'agent:name');
    if (!station || !name) return; // The stage's entrance precedes admission of the world.
    await ticketStation.frame(scene, 'ticket:flight', [station]);
    await ticketWords.frame(scene, 'ticket:flight', [name, ...signs]);
    await delegation.frame(scene, 'delegation', [name]);
    await seal.frame(scene, 'fresh-seal', [name]);
    for (const [check, label] of [[ticketStation, 'ticket at the station'], [ticketWords, 'ticket beside the lane names'],
      [delegation, 'delegation'], [seal, 'new seal']] as const) rejectInkLoss(check, label);
    for (const key of ['delegation', 'fresh-seal']) {
      const mover = visible(key)[0];
      if (!mover) continue;
      endpoints.set(key, mover.center());
      if (key === 'delegation' && delegationPoison < 2) {
        const at = mover.center();
        mover.moveTo(name.center());
        await wrongDelegation.frame(scene, key, [name]);
        mover.moveTo(at);
        delegationPoison++;
      }
    }
    const flights = visible('ticket:flight');
    if (flights.length) {
      const trouble = (scene.state as World).last?.trouble;
      const lane = trouble === 'mcp' ? 'mcp-mcp' : 'api';
      // These are supporting subjects, not fresh results: both must already be present
      // throughout the request, including the first trip after changing layouts.
      assert.equal(visible(`lane:${lane}:line`).length, 1, `${lane}: the request lost its road`);
      assert.equal(visible(`lane:${lane}:name`).length, 1, `${lane}: the request lost its sign`);
      trips.add(`${scene.currentStep?.path}:${trouble}`);
      tickets.add(flights[0]!);
      if (!missingRoadPoison && lane === 'mcp-mcp') {
        const road = visible(`lane:${lane}:line`)[0]!;
        const members = road.family(), alpha = members.map(m => m.style.opacity);
        members.forEach(m => m.setStyle({opacity: 0}, false));
        assert.throws(() => assert.equal(visible(`lane:${lane}:line`).length, 1, 'the request lost its road'), /lost its road/);
        members.forEach((m, i) => m.setStyle({opacity: alpha[i]!}, false));
        missingRoadPoison = true;
      }
      if (scene.currentStep?.path === 'turned-back') {
        for (const [victim, control, count] of [[station, poisonedStation, stationPoison], [signs[0]!, poisonedName, namePoison]] as const) {
          if (count >= 2) continue;
          const mover = flights[0]!, at = mover.center();
          // Deliberately place the real painted ticket over each actual victim. Restoring
          // its centre is the inverse control; no stand-in rectangle supplies the defect.
          mover.moveTo(victim.center());
          await control.frame(scene, 'ticket:flight', [victim]);
          mover.moveTo(at);
          if (victim === station) stationPoison++; else namePoison++;
        }
      }
    }
    for (const invariant of scene.invariants.values()) {
      const result = invariant(scene);
      assert.notEqual(typeof result, 'string', String(result));
    }
    if (!layoutPoison && visible('lane:mcp-api:name').length) {
      const sign = visible('lane:mcp-api:name')[0]!, at = sign.center();
      sign.shift([0, -0.15]);
      assert.ok([...scene.invariants.values()].some(check => String(check(scene)).includes('slides between layouts')));
      sign.moveTo(at);
      for (const invariant of scene.invariants.values()) {
        const result = invariant(scene);
        assert.notEqual(typeof result, 'string', String(result));
      }
      layoutPoison = true;
    }
  }}).run();
  ticketStation.assertClear('ticket at the station', ['agent:station']);
  ticketWords.assertClear('ticket beside the lane names', ['your agent', 'API', 'MCP']);
  delegation.assertClear('delegation', ['your agent']);
  seal.assertClear('new seal', ['your agent']);
  assert.equal(stationPoison, 2);
  assert.equal(namePoison, 2);
  assert.equal(delegationPoison, 2);
  assert.throws(() => poisonedStation.assertClear('poisoned ticket', ['agent:station']), /hides \d+ painted drawing pixels/);
  assert.throws(() => poisonedName.assertClear('poisoned ticket', ['API']), /hides \d+ painted text pixels/);
  assert.throws(() => wrongDelegation.assertClear('lower delegation', ['your agent']), /hides \d+ painted text pixels/);
  for (const key of ['delegation', 'fresh-seal']) {
    const end = endpoints.get(key)!;
    assert.ok(end && Math.hypot(end[0]! - SEAL_AT[0], end[1]! - SEAL_AT[1]) < 1e-5, `${key} attaches to the seal`);
  }
  assert.ok(layoutPoison && missingRoadPoison, 'both layout and missing-road defects were exercised and restored');
  assert.deepEqual([...rows].map(([key, ys]) => [key, [...ys]]).sort(), [
    ['lane:api:name', [3]], ['lane:mcp-api:name', [3.92]], ['lane:mcp-mcp:name', [2.85]],
  ]);
  assert.equal(trips.size, 9, 'all authored ticket steps and trouble identities were witnessed');
  assert.equal(tickets.size, 14, 'all fourteen authored request journeys paint');
});


/** Drawable paths and their real stroke reach, without Text's advance rectangle. */
function railInkBounds(object: Mobject): Box {
  const boxes = object.family().flatMap(part => {
    if (!(part instanceof VMobject) || !part.hasPoints()) return [];
    const box = part.box()!, half = part.style.stroke === 'none' ? 0 : part.style.strokeWidth / 2;
    return [[box[0]-half,box[1]-half,box[2]+half,box[3]+half] as Box];
  });
  assert.ok(boxes.length);
  return [Math.min(...boxes.map(b=>b[0])),Math.min(...boxes.map(b=>b[1])),Math.max(...boxes.map(b=>b[2])),Math.max(...boxes.map(b=>b[3]))];
}
function railMask(scene: Scene, object: Mobject, width: number, oldHeight = false): string {
  const copy = object.copy(); if (oldHeight) copy.shift([0,-SPACE.xs]);
  for (const part of copy.family()) {
    if (!(part instanceof VMobject)) continue;
    part.setStyle({fill:part.style.fill==='none'?'none':'#ffffff',stroke:part.style.stroke==='none'?'none':'#ffffff',opacity:1},false);
  }
  return toSvgString({colors:scene.colors,frame:scene.frame,mobjects:[copy]}, {width,background:'#000000'});
}
function railAbsent(scene: Scene, object: Mobject, width: number): string {
  const family=object.family(),alpha=family.map(part=>part.style.opacity);
  try {family.forEach(part=>part.setStyle({opacity:0},false));return toSvgString(scene,{width});}
  finally {family.forEach((part,i)=>part.setStyle({opacity:alpha[i]!},false));}
}

test('the remedy rail keeps all six lit names and their native glyph ink above fixed underlines and within the outcome/frame corridor', async()=>{
  const project=await loadProject(Refusals,import.meta.dirname);
  assert.equal(project.scenarios.length,1);assert.equal(project.scenarios[0]!.trace.steps.length,10);
  const lit=new Set<string>(),oldIntersections=new Set<string>();let resting=0,pairs=0,nativePairs=0;
  await new project.scenarios[0]!.Scene({skipUntil:Infinity,async frame(){},async stepEnd(scene){
    resting++;const find=(key:string)=>{const matches=scene.familyMembers().filter(part=>part.key===key);assert.equal(matches.length,1,key);return matches[0]!;};
    const outcome=scene.familyMembers().find(part=>part.key==='outcome');
    if (scene.currentStep?.name === 'expired-delegation') {
      assert.equal(outcome, undefined);
      assert.equal(scene.familyMembers().some(m => m.key?.startsWith('rail:') && m.key.endsWith(':mark')), false);
    }
    for(const fix of RAIL){
      const object=find(`rail:${fix}`),name=find(`rail:${fix}:name`),word=railInkBounds(name),icon=railInkBounds(object);
      assert.equal((name as Text).text,FIX_NAME[fix]);
      assert.ok(word[1]>-4.5&&word[3]<4.5&&icon[1]>-4.5&&icon[3]<4.5,'all real rail ink stays inside the authored frame');
      if(outcome)assert.ok(Math.max(icon[3],word[3])<railInkBounds(outcome)[1],'the whole shifted row remains below the outcome');
      const strike=scene.familyMembers().find(part=>part.key===`rail:${fix}:strike`);
      if(strike&&outcome)assert.ok(railInkBounds(strike)[3]<railInkBounds(outcome)[1],'a tempting-remedy strike remains below the outcome');
      const mark=scene.familyMembers().find(part=>part.key===`rail:${fix}:mark`);if(!mark)continue;
      lit.add(fix);pairs++;const underline=railInkBounds(mark);
      assert.ok(Math.abs(mark.center()[1]+4.4)<1e-6,'the underline retains its original absolute height');
      assert.ok(Math.abs(mark.width()-name.width())<1e-6,'each underline retains the full name width');
      assert.ok(word[1]-underline[3]>=STROKE.hair,'drawable descenders clear the underline by at least one hair stroke');
      for(const width of[320,358,848,1280]){
        // Every mutation is restored and all immutable inputs are serialized before awaiting native work.
        const full=toSvgString(scene,{width}),withoutName=railAbsent(scene,name,width),withoutMark=railAbsent(scene,mark,width),glyph=railMask(scene,name,width),line=railMask(scene,mark,width),oldGlyph=railMask(scene,name,width,true);
        const [a,b,c,d,e,f]=await Promise.all([full,withoutName,withoutMark,glyph,line,oldGlyph].map(svg=>renderAsync(svg,{font:{loadSystemFonts:false}})));
        const actual=a!.pixels,absentName=b!.pixels,absentMark=c!.pixels,wordInk=d!.pixels,markInk=e!.pixels,oldInk=f!.pixels;
        assert.equal(actual.equals(absentName),false,'the actual lit word independently contributes');
        assert.equal(actual.equals(absentMark),false,'the actual underline independently contributes');
        let touching=0,oldTouching=0;
        for(let pixel=0;pixel<wordInk.length;pixel+=4){if(markInk[pixel]!>0&&wordInk[pixel]!>0)touching++;if(markInk[pixel]!>0&&oldInk[pixel]!>0)oldTouching++;}
        assert.equal(touching,0,`${fix}/${width}: no glyph antialias pixel meets its underline`);
        if(fix==='sign-in'||fix==='fix'){assert.ok(oldTouching>0,'the original label height reproduces descender intrusion');oldIntersections.add(fix);}
        nativePairs++;
      }
    }
  }}).run();
  assert.equal(resting,10);assert.equal(pairs,8);assert.equal(nativePairs,32);
  assert.deepEqual([...lit].sort(),[...RAIL].sort());assert.deepEqual([...oldIntersections].sort(),['fix','sign-in']);
});

test('the original MCP overlay hides both coincident round-bow highlights and removing only its square plate reveals them',async()=>{
  const {readFile}=await import('node:fs/promises'),source=await readFile(new URL('./fixtures/mcp-overlay-before.svg',import.meta.url),'utf8');
  const remove=(svg:string,ids:string[])=>ids.reduce((input,id)=>{const pattern=new RegExp(`<g id="${id}">[\\s\\S]*?</g>`);assert.equal([...input.matchAll(new RegExp(pattern.source,'g'))].length,1,`${id} exists exactly once`);return input.replace(pattern,'');},svg);
  for(const width of[848,1280]){
    const full=source.replace('width="848" height="477"',`width="${width}" height="${Math.round(width*9/16)}"`),noShines=remove(full,['old-round-shine-55','old-round-shine-59']),noPlate=remove(full,['old-square-plate']),withoutBoth=remove(noPlate,['old-round-shine-55','old-round-shine-59']);
    const [a,b,c,d]=await Promise.all([full,noShines,noPlate,withoutBoth].map(svg=>renderAsync(svg,{font:{loadSystemFonts:false}})));
    const actual=a!.pixels,hidden=b!.pixels,uncovered=c!.pixels,removed=d!.pixels;
    assert.equal(actual.equals(hidden),true,'both old highlight carriers together contribute zero native pixels');
    assert.equal(actual.equals(uncovered),false,'the old square plate is actual foreground ink');
    assert.equal(uncovered.equals(removed),false,'the round highlights paint when only their occluder is removed');
  }
});


test('actual MCP and later credential histories paint one square service key with every intended component visible',async()=>{
  let base:World=start();for(const event of STORY){const after=next(base,event);assert.ok(!isRefusal(after));base=after;}
  const mcp=next(base,'mcp'),oldCopy=next(base,'old-copy');assert.ok(!isRefusal(mcp)&&!isRefusal(oldCopy));
  const answered=next(oldCopy,'answer');assert.ok(!isRefusal(answered));let checked=0;
  for(const [name,state] of [['mcp',mcp],['old-copy,answer',answered]] as const){
    const scene=new (await import('../../../src/index.ts')).Scene({async frame(){}});scene.colors={...scene.colors,paper:PALETTE.paper};scene.add(drawWorld(state,drawContext({palette:PALETTE}),{}));
    const owners=name==='mcp'?['ticket','agent:mcp-key']:['agent:mcp-key'];
    for(const ownerKey of owners){
      const owner=scene.familyMembers().find(part=>part.key===ownerKey)!;assert.ok(owner);
      const baseColor=ownerKey==='ticket'?TONE.brassDeep:TONE.brass,light=ownerKey==='ticket'?TONE.brass:TONE.brassLight;
      const components=owner.family().filter((part):part is VMobject=>part instanceof VMobject&&part.hasPoints()&&(part.style.fill===baseColor||part.style.fill===light));
      assert.equal(components.length,3,`${name}/${ownerKey}: one square bow, one two-tooth blade, one blade highlight`);
      for(const width of[848,1280]){
        const full=toSvgString(scene,{width,background:PALETTE.paper}),absent=components.map(component=>railAbsent(scene,component,width));
        assert.equal(toSvgString(scene,{width}),full,'baseline and removals retain the identical actual paper and camera');
        const rendered=await Promise.all([full,...absent].map(svg=>renderAsync(svg,{font:{loadSystemFonts:false}}))),pixels=rendered.map(image=>image.pixels);
        for(const removed of pixels.slice(1))assert.equal(pixels[0]!.equals(removed),false,`${name}/${ownerKey}/${width}: each intended component paints inside the actual complete world`);
        checked++;
      }
    }
  }
  assert.equal(checked,6);
});

test('predictions distinguish an expired token from a missing token and a read-only grant', async () => {
  const project = await loadProject(Refusals, import.meta.dirname);
  assert.equal(project.scenarios.length, 1);
  const { steps } = project.scenarios[0]!.trace;
  assert.equal(steps.find(s => s.step === 'turned-back')!.meta.predict?.answer, 'Refresh');
  const trial = steps.find(s => s.step === 'slip')!.meta.predict!;
  assert.match(trial.prompt!, /without an access token/);
  assert.equal(trial.answer, 'orders:write');
  assert.match(steps.find(s => s.step === 'scope')!.meta.caption!, /401.*orders:write.*no error code.*invalid_token.*read-only.*orders:write.*403 insufficient_scope/);
});

test('saved stops preserve the cart through the repaired seal and lose it at the ended Session', async () => {
  const { scenarios } = await loadProject(Refusals, import.meta.dirname);
  const { steps } = scenarios[0]!.trace;
  assert.deepEqual(steps.map(({ step, after }) => [step, after.last?.fix, after.cart, after.mcpKey]), [
    ['turned-back', null, true, false], ['slip', 'refresh', true, false], ['scope', 'sign-in', true, false],
    ['expired-delegation', null, true, false], ['seal', 'fix', true, false], ['why-400', 'fix', true, false], ['ended', 'new-session', false, false],
    ['version', 'reread', false, false], ['one-door', 'refresh', false, true], ['pace', 'wait', false, true],
  ]);
  const pending = steps.find(s => s.step === 'expired-delegation')!;
  assert.equal(pending.meta.predict?.answer, 'Delegation and seal');
  assert.equal(pending.after.last?.reply.error, 'invalid_session');
  const example = steps.find(s => s.step === 'why-400')!;
  assert.deepEqual(example.after, example.before);
  assert.equal(example.shown?.whatIf, true);
});
