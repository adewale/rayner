import assert from 'node:assert/strict';
import { offer } from '../../../scenes/explainers/reservoir-sampling/model.ts';
import { chances, onAir } from './model.ts';
import { story, comparison } from './render.mjs';

// Enumerate actual outcomes, giving every possible ticket sequence equal weight.
let paths = [{seen:0,slots:[]}];
for (let n=1;n<=7;n++) {
  paths = paths.flatMap(s=>Array.from({length:n},(_,i)=>offer(s,1,n,i+1)));
  const tally = Array(n).fill(0);
  for (const {slots} of paths) {
    assert.equal(slots.length,1);
    tally[slots[0]-1]++;
  }
  assert.deepEqual(tally,Array(n).fill(paths.length/n));
}
assert.deepEqual(chances(3,2),{keep:.5,newcomer:.5,eachEarlier:.25});
assert.deepEqual(chances(3),{keep:2/3,newcomer:1/3,eachEarlier:1/3});
for (let n=2;n<=1000;n++) {
  const {eachEarlier, newcomer}=chances(n);
  assert.ok(Math.abs(eachEarlier-1/n)<1e-15);
  assert.equal(newcomer,1/n);
}
for (const count of [1,2,3,4,6,16,17,18,999,1000])
  assert.deepEqual(onAir(count),{count,request:count<17?1:17});
assert.throws(()=>chances(1),RangeError);
assert.throws(()=>chances(3,0),RangeError);
assert.equal(story.length,20);
assert.equal(new Set(story.map(s=>s.id)).size,story.length);
for (const {id,frames,title,copy} of story) {
  assert.ok(title && copy && frames.length,id);
  for(const frame of frames)assert.doesNotMatch(frame,/NaN|Infinity|undefined/);
}
for (const [i,id] of ['unfair','thirds'].entries())
  assert.ok(story.find(s=>s.id===id).frames.at(-1)===comparison[i].frames.at(-1),id);
console.log('All ticket sequences through seven calls, odds through 1,000, illustrated result, 20 stops and both comparison pictures passed.');
// Follow each entrant across changing stopping points using the survival product.
for(const first of [1,2,17,999]) {
  let probability = 1/first;
  for(let n=first+1;n<=10001;n++){
    probability *= (1 - 1/n);
    assert.ok(Math.abs(probability-1/n)<1e-14);
    assert.ok(Math.abs(chances(n).eachEarlier-probability)<1e-14);
  }
}
assert.match(story.at(-1).copy,/After N calls, every caller has a 1\/N chance/);
