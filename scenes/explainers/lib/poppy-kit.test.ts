import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FadeIn,Scene,VMobject,toSvgString} from '../../../src/index.ts';
import { drawContext, Machine } from '../../../explain/drawing.ts';
import { refuse } from '../../../explain/model.ts';
import {key,ticket,PALETTE,together,storyStates} from './poppy-kit.ts';
import type {KeyOptions,TicketOptions} from './poppy-kit.ts';

const drawing=drawContext({palette:PALETTE});
test('ordinary key and ticket defaults equal the explicit round style across44 drawing vectors',()=>{
  const vectors:({kind:'key';options:KeyOptions}|{kind:'ticket';options:TicketOptions})[]=[{kind:'key',options:{}},{kind:'ticket',options:{}}];
  for(const teeth of[0,1,2,5])for(const facing of['left','right'] as const)for(const ghost of[false,true])for(const onPaper of[false,true])vectors.push({kind:'key',options:{at:[1.25,-.75],size:teeth===2?.52:1.2,teeth,facing,ghost,onPaper}});
  for(const keyTeeth of[null,0,1,2,5])for(const foreign of[false,true])vectors.push({kind:'ticket',options:{at:[-.8,.4],keyTeeth,foreign}});
  assert.equal(vectors.length,44);
  for(const vector of vectors){
    const ordinary=vector.kind==='key'?key(drawing,vector.options):ticket(drawing,vector.options),explicit=vector.kind==='key'?key(drawing,{...vector.options,bow:'round'}):ticket(drawing,{...vector.options,keyBow:'round'});
    const scene=new Scene({async frame(){}});assert.equal(toSvgString({colors:scene.colors,frame:scene.frame,mobjects:[ordinary]}),toSvgString({colors:scene.colors,frame:scene.frame,mobjects:[explicit]}));
  }
});
test('a square service key has one square bow with the original round bore, one true two-tooth blade and its light edge',()=>{
  const ordinary=key(drawing,{teeth:2}),square=key(drawing,{teeth:2,bow:'square'});
  assert.equal(ordinary.children.length,4);assert.equal(square.children.length,3);
  const components=square.children.map(part=>toSvgString({colors:new Scene({async frame(){}}).colors,frame:new Scene({async frame(){}}).frame,mobjects:[part]}));
  assert.equal(components[1],toSvgString({colors:new Scene({async frame(){}}).colors,frame:new Scene({async frame(){}}).frame,mobjects:[ordinary.children[1]!]}),'both true teeth and the blade are unchanged');
  assert.equal(components[2],toSvgString({colors:new Scene({async frame(){}}).colors,frame:new Scene({async frame(){}}).frame,mobjects:[ordinary.children[2]!]}),'the blade highlight remains visible instead of an obscured round-bow arc');
  const bow=square.children[0] as VMobject,round=ordinary.children[0] as VMobject;
  assert.deepEqual(bow.box(),[-1.06,-.4,-.26,.4].map(Math.fround));
  assert.equal(bow.style.fillRule,'evenodd');assert.equal(bow.subpaths.length,2);
  assert.deepEqual(bow.subpaths[1],round.subpaths[1],'the effective round bore is unchanged');
  const hole=bow.subpaths[1]!;for(let index=0;index<hole.length;index+=6)assert.ok(Math.abs(Math.hypot(hole[index]!+.66,hole[index+1]!)-.15)<1e-6,'every bore endpoint retains radius.15');
});

test('both service-key presentations retain the hole and independently visible bow, two-tooth blade and highlight',async()=>{
  const {renderAsync}=await import('@resvg/resvg-js');
  const cases=[];
  for(const onPaper of[false,true])for(const facing of['left','right'] as const)for(const width of[848,1280]){
    const size=onPaper?.988:.45,at:[number,number]=[1,-.2],picture=key(drawing,{at,size,teeth:2,bow:'square',onPaper,facing}),scene=new Scene({async frame(){}}),background=onPaper?'#f3efe6':'#13203b';scene.add(picture);
    const full=toSvgString(scene,{width,background}),removed=picture.children.map(component=>{
      const members=component.family(),alpha=members.map(member=>member.style.opacity);
      try{members.forEach(member=>member.setStyle({opacity:0},false));return toSvgString(scene,{width,background});}
      finally{members.forEach((member,index)=>member.setStyle({opacity:alpha[index]!},false));}
    });
    const results=await Promise.all([full,...removed].map(svg=>renderAsync(svg,{font:{loadSystemFonts:false}}))),pixels=results.map(result=>result.pixels);
    assert.equal(pixels.length,4);for(const absent of pixels.slice(1))assert.equal(pixels[0]!.equals(absent),false,'each intended service-key component contributes its own native pixels');
    const x=at[0]-(facing==='left'?1:-1)*.66*size,height=Math.round(width*9/16),pixel=(Math.floor((4.5-at[1])/9*height)*width+Math.floor((x+8)/16*width))*4;
    assert.deepEqual([...pixels[0]!.subarray(pixel,pixel+3)],[0,2,4].map(index=>parseInt(background.slice(1+index,3+index),16)),'the round bore exposes the actual paper beneath it');
    cases.push([onPaper,facing,width]);
  }
  assert.equal(cases.length,8);
});

test('storyStates records only the events supplied, stopping at the first refused operation', () => {
  const start = { count: 0 };
  const add = ({ count }: typeof start, event: 'add' | 'stop') =>
    event === 'add' ? { count: count + 1 } : refuse('closed');
  assert.deepEqual(storyStates(start, [], add), [start]);
  assert.deepEqual(storyStates(start, ['add', 'add'], add), [{count: 0}, {count: 1}, {count: 2}]);
  assert.throws(() => storyStates(start, ['add', 'stop', 'add'], add), /stop is refused: closed/);
  assert.throws(() => storyStates(start, ['stop'], () => undefined), /stop is refused$/);
});

// Preserve the old grouped playback regression as a test of Machine.preview and sendSequence.
/**
 * Each step plays one event or a group such as a 403 followed by a retry.
 * Lookahead includes every event, even the intermediate answers within one step.
 */
function storyPlayer<S extends object, E extends string>(machine: Machine<S, E>, steps: readonly (E | readonly E[])[]) {
  const groups = steps.map(step => typeof step === 'string' ? [step] : [...step]);
  if (groups.some(group => group.length === 0)) throw new RangeError('a story step needs an event');
  const after = machine.preview(groups.flat());
  let played = 0;
  async function play() {
    if (arguments.length) throw new RangeError('Group events in the story and call play() without a count');
    const group = groups[played];
    if (!group) throw new RangeError('No steps left in the story');
    await machine.sendSequence(group);
    played++;
  }
  return { after, play };
}

test('storyPlayer keeps repeated events in order and rejects a playback count without consuming a step', async () => {
  const scene = new (class extends Scene { override state = { log: '' }; })({ async frame() {} });
  const machine = new Machine(scene, {
    start: scene.state, views: [], events: ['a', 'b'],
    next: (state, event) => ({ log: state.log + event }),
  });
  const { after, play } = storyPlayer(machine, ['a', ['a', 'b']]);
  assert.deepEqual(after.map(state => state.log), ['', 'a', 'aa', 'aab']);
  await play();
  assert.equal(scene.state.log, 'a');
  // @ts-expect-error Counts at the point of playback would restate the story.
  await assert.rejects(play(3), /without a count/);
  assert.equal(scene.state.log, 'a');
  await play();
  assert.equal(scene.state.log, 'aab');
  await assert.rejects(play(), /No steps left/);
});

test('parallel flights align phases, preserve their order and let longer flights finish', () => {
  assert.deepEqual(together([]), []);
  assert.deepEqual(together([[], []]), []);
  const [a, b, c] = [new VMobject(), new VMobject(), new VMobject()] as const;
  const phases = together([
    [new FadeIn(a, {runTime: 0.3}), new FadeIn(b, {runTime: 0.7})],
    [],
    [new FadeIn(c, {runTime: 0.5})],
  ]);
  assert.equal(phases.length, 2);
  assert.deepEqual(phases.map(phase => phase.runTime), [0.5, 0.7]);
  assert.deepEqual(phases.map(phase => phase.targets().length), [2, 1]);
  assert.equal(phases[0]!.targets()[0], a);
  assert.equal(phases[0]!.targets()[1], c);
  assert.equal(phases[1]!.targets()[0], b);
});

test('grouped lookahead and playback use the same JSON, stop at story bounds and reject refusals', async () => {
  const scene = new (class extends Scene {
    override state: { count: number; extra?: string } = { count: 0 };
  })({ async frame() {} });
  const machine = new Machine(scene, {
    views: [], events: ['add', 'stop'],
    next: (state, event) => event === 'stop' ? refuse('closed') :
      { count: state.count + ('extra' in state ? 10 : 1), extra: undefined },
    bound: state => state.count >= 3 ? 'only three' : undefined,
  });
  assert.throws(() => storyPlayer(machine, [['add'], []]), /a story step needs an event/);
  const pair: ('add' | 'stop')[] = ['add', 'add'];
  const { after, play } = storyPlayer(machine, [pair, 'add']);
  pair[1] = 'stop';
  assert.deepEqual(after, [{count: 0}, {count: 1}, {count: 2}, {count: 3}]);
  assert.deepEqual(scene.state, {count: 0});
  assert.throws(() => storyPlayer(machine, [['add', 'stop']]), /closed/);
  assert.throws(() => storyPlayer(machine, [['add', 'add'], 'add', 'add']), /only three/);
  await play();
  assert.deepEqual(scene.state, after[2]);
  await play();
  assert.deepEqual(scene.state, after[3]);
});
