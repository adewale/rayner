// Pure model/markup tests. No browser or timing claims.
import * as proof from './proof.ts';
import * as sunset from './sunset.ts';
import {sample,seek} from './player.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
const root = process.env.RESULTS || 'out/argument';
for (const [id,story] of Object.entries({proof,sunset})) {
  const still = readFileSync(root+'/studies/'+id+'-still.html','utf8');
  assert(!still.includes('<script'));
  assert.equal(story.narrative.length,4);
  const keys=new Set();
  const shape = html=>html.match(/<[a-z]+/g);
  const structure=shape(sample(story,0).html);
  assert.equal(structure.filter(el=>el==='<svg').length,2);
  for (let t=3000;t>=0;t--) {
    const frame = sample(story,t);
    keys.add(frame.key);
    assert.equal(seek(story,frame.key),t);
    assert.deepEqual(sample(story,seek(story,frame.key)),frame);
    assert.deepEqual(shape(frame.html),structure);
    assert.doesNotMatch(frame.html,/NaN|undefined|Infinity/);
    if(t%1000===0){
      assert(still.includes(frame.say));
      assert(still.includes(frame.html));
    }
  }
  assert.equal(keys.size,3001);
  console.log(id,keys.size,'unique positions round-trip and all four endpoint texts and pictures match');
}
assert.equal(sample(proof,0).html,sample(proof,1000).html);
assert.notEqual(sample(proof,0).say,sample(proof,1000).say);
assert.deepEqual(sample(proof,1500).state.tiles[2][0],[5,5.5]);
assert.equal(sample(proof,3000).state.uncovered,25);
assert.equal(sample(sunset,2000).html,sample(sunset,3000).html);
const aligned=sample(sunset,1000).state, half=sample(sunset,2000).state;
assert(Math.abs(aligned.horizontal)<1e-5 && aligned.height>aligned.radius);
assert(Math.abs(half.height)<1e-5 && half.horizontal>.325);
assert(Math.abs(half.utc-aligned.utc-134000)<1000);
const middle=sample(sunset,1500).state;
assert(0<middle.height && middle.height<aligned.height && middle.horizontal>0 && middle.horizontal<half.horizontal);
// Replace the two leg inputs in memory in both implementations. Leave the snapshots untouched.
async function revised(file) {
  const url = new URL(file,import.meta.url);
  const text=readFileSync(url,'utf8');
  assert.equal(text.split('a = 3, b = 4').length,2);
  const js=stripTypeScriptTypes(text.replace('a = 3, b = 4','a = 5, b = 12'))
    .replace(/from '([.][^']+)'/g,(_,path)=>"from '"+new URL(path,url).href+"'");
  return import('data:text/javascript,'+encodeURIComponent(js));
}
const changed = sample(await revised('./proof.ts'),3000);
assert.equal(changed.state.uncovered,169);
assert.match(changed.html,/viewBox="0 0 17 17"/);
assert.match(changed.html,/169 square units/);
const web=(await revised('../method/how-rayner-works.ts')).default;
assert.match(web,/169 m²/);
assert.match(web,/width="7" height="7"/);
assert.match(web,/<b>5 m<\/b>/);
console.log('5,12 revision reproduced stale 7-unit frame and 5 m ladder in frozen web version. Study has 17-unit frame and area 169.');
// Drop the pictures without changing the narrative. One state sample should feed both new views.
let calls=0;
const switched=sample({...sunset,model:t=>{calls++;return sunset.model(t)},
  representations:[s=>String(s.utc),s=>String(s.height)]},1500);
assert.equal(calls,1);
assert.equal(switched.html,String(middle.utc)+middle.height);
assert.equal(switched.say,sample(sunset,1500).say);
