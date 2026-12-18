import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Line,Dot,Text,Rectangle,toSvgString} from '../../../src/index.ts';
import type {Mobject} from '../../../src/index.ts';
import {loadFonts,loadProject} from '../../../explain/testing.ts';
import {renderAsync} from '@resvg/resvg-js';
import Lantern from './scene.ts';
import type {TimelineState} from './picture.ts';
import {tiny,thumb,START,END} from './picture.ts';

const colors={ink:'#1f2328',emphasis:'#d9480f',soft:'#59636e'};
function absent(scene:Scene,object:Mobject,width:number){
  const family=object.family(),alpha=family.map(member=>member.style.opacity);
  try{family.forEach(member=>member.setStyle({opacity:0},false));return toSvgString(scene,{width});}
  finally{family.forEach((member,index)=>member.setStyle({opacity:alpha[index]!},false));}
}
test('all three tiny-scene ticks share a visible extent beyond the dot and ghost within the unchanged frame',()=>{
  const track=tiny(colors.ink,colors.emphasis,colors.soft).track(),ticks=track.family().filter((object):object is Line=>object instanceof Line&&object.height()>0);
  assert.equal(ticks.length,3);assert.deepEqual(ticks.map(tick=>tick.center()[0]),[START[0],0,END[0]]);
  for(const tick of ticks){const box=tick.box()!;assert.ok(Math.abs(tick.height()-1.8)<1e-6);assert.equal(tick.style.strokeWidth,.08);assert.ok(box[1]-.04>-4.5&&box[3]+.04<4.5);assert.ok(tick.height()/2>.55+(.04+.02)/(.4125),'the tips clear the largest thumbnail ghost ring');}
});
test('tiny demos and their actual thumbnail producer retain every tick and dot through endpoint, midpoint and ghost views',async()=>{
  await loadFonts();let checked=0;
  for(const thumbnail of[false,true])for(const dot of[-6,0,6,-5.6])for(const width of[320,848,1280]){
    const scene=new Scene({async frame(){}}),parts=tiny(colors.ink,colors.emphasis,colors.soft);
    if(thumbnail)scene.add(thumb(colors,{frame:{box:{center:[-1.5,1.5],width:6,height:3},dot},svg:'native fixture',chars:0},0,'frame',dot===-5.6?0:undefined));
    else scene.add(parts.track(),parts.box(6,3,[-1.5,1.5]),parts.dot(dot));
    const ticks=scene.familyMembers().filter((object):object is Line=>object instanceof Line&&object.height()>.5),dots=scene.familyMembers().filter((object):object is Dot=>object instanceof Dot);
    assert.equal(ticks.length,3);assert.equal(dots.length,1);
    const source=toSvgString(scene,{width}),removed=[...ticks,...dots].map(object=>absent(scene,object,width));
    const rasters=await Promise.all([source,...removed].map(svg=>renderAsync(svg,{font:{loadSystemFonts:false}}))),pixels=rasters.map(raster=>raster.pixels);
    assert.equal(pixels.length,5);for(const missing of pixels.slice(1))assert.equal(pixels[0]!.equals(missing),false,`${thumbnail}/${dot}/${width}: each tick and dot contributes independent native pixels`);checked++;
  }
  assert.equal(checked,24);
});
test('the original half-length.45 midpoint tick is genuinely hidden by the opaque dot and reappears when only that dot is removed',async()=>{
  for(const width of[848,1280]){
    const scene=new Scene({async frame(){}}),tick=new Line([0,-3-.45],[0,-3+.45],{stroke:colors.soft,strokeWidth:.08}),dot=tiny(colors.ink,colors.emphasis,colors.soft).dot(0);scene.add(tick,dot);
    const full=toSvgString(scene,{width}),noTick=absent(scene,tick,width),noDot=absent(scene,dot,width);
    tick.setStyle({opacity:0});const neither=toSvgString(scene,{width});tick.setStyle({opacity:1});
    const [a,b,c,d]=await Promise.all([full,noTick,noDot,neither].map(svg=>renderAsync(svg,{font:{loadSystemFonts:false}})));
    const visible=a!.pixels,removed=b!.pixels,uncovered=c!.pixels,empty=d!.pixels;
    assert.equal(visible.equals(removed),true);assert.equal(visible.equals(uncovered),false);assert.equal(uncovered.equals(empty),false);
  }
});
test('both motions regenerate their played/seek fingerprints and mark frame 17 as the first hollow nudge cell in the complete motion comparison',async()=>{
  let inspected = 0;
  const project = await loadProject(Lantern, import.meta.dirname, {
    atRest(scene, step) {
      if (step.name !== 'check') return;
      const row = scene.familyMembers().filter(m => m instanceof Rectangle && m.center()[1] < -1 && m.height() > 0.5);
      assert.equal(row.length, 45);
      row.sort((a, b) => a.center()[0] - b.center()[0]);
      const firstHollow = row.findIndex(m => (m.style.fillOpacity ?? 1) < 0.5);
      assert.equal(firstHollow, 16);
      const marker = scene.familyMembers().filter(m => m instanceof Text && m.text === '17');
      assert.equal(marker.length, 1);
      assert.ok(Math.abs(marker[0]!.center()[0] - row[firstHollow]!.center()[0]) < 1e-4);
      inspected++;
    },
  });
  assert.equal(inspected, 2);
  assert.deepEqual(project.scenarios.map(s=>s.values.motion),['blend','nudge']);
  for(const scenario of project.scenarios){
    const played=scenario.trace.steps.find(step=>step.step==='played')!.state as unknown as {played:{svg:string;chars:number}};
    const seek=scenario.trace.steps.find(step=>step.step==='seek')!.state as unknown as {seek:{played:string;seeked:string;match:boolean};stills:{played:{svg:string;chars:number};seeked:{svg:string;chars:number}}};
    assert.match(played.played.svg,/^[0-9a-f]{8}$/);assert.ok(played.played.chars>0);assert.equal(played.played.svg,seek.seek.played);assert.deepEqual(played.played,seek.stills.played);
    assert.equal(seek.seek.seeked,seek.stills.seeked.svg);assert.equal(seek.seek.match,scenario.values.motion==='blend');assert.equal(seek.seek.played===seek.seek.seeked,scenario.values.motion==='blend');
    const {timeline} = scenario.trace.steps.find(s => s.step === 'timeline')!.state as unknown as TimelineState;
    assert.deepEqual(timeline.played.blend, timeline.played.nudge);
    assert.deepEqual(timeline.seeked.blend.slice(15, 17), [-5.6, -5.2]);
    assert.deepEqual(timeline.seeked.nudge.slice(15, 17), [-5.6, -5.6]);
    const check=scenario.trace.steps.find(step=>step.step==='check')!.state as unknown as {check:{frames:number;matched:{blend:number;nudge:number}}};assert.deepEqual(check.check,{frames:45,matched:{blend:45,nudge:16}});
  }
});
