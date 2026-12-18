import assert from 'node:assert/strict';
import type { Trace } from '../../../explain/testing.ts';
import { assertStepState } from '../../../explain/testing.ts';
import { recorded } from './oracle/rooms.ts';
import {birthdayStory,birthdayChance,pairCount} from './model.ts';

/** The model has native/exhaustive oracles in model.test.ts. This boundary
 * proves each authored setting puts those answers in its completed steps. */
export function check(trace:Trace,values:Record<string,string>) {
  for(const step of trace.steps) {
    // Which picture is showing is not part of the model.
    assert.equal((step.state ?? step.after).chapter,undefined,`birthday-paradox/${step.step}: no chapter in the model`);
  }
  const people = Number(values.people), m = birthdayStory(people);
  assert.equal(m.people, people, 'the model must use the selected room size');
  // The room the reader scans, then the same room with its repeated dates and the 1,000-room sample.
  assertStepState(trace,'room',{people:m.people,sample:m.sample.first,dates:m.dates});
  const {first:_,...sample}=m.sample;
  assertStepState(trace,'chance',{sample,chance:m.chance,shared:m.shared});
  // One marked person's comparisons (the old marked-person question) and every pair in the room.
  assertStepState(trace,'you',{others:m.people-1,one:birthdayChance(m.people,'one'),evenOthers:253});
  assertStepState(trace,'pairs',{pairs:m.people*(m.people-1)/2,others:m.people-1,chance:birthdayChance(m.people,'any'),even:23,evenPairs:253});
  assertStepState(trace, 'arrival', { people: people + 1, pairs: m.pairs + people, chance: birthdayChance(people + 1, 'any'), matchedPairs: [], free: 365 - people });
  assert.equal(trace.steps.find(s => s.step === 'exact')!.meta.predict?.answer, String(people));
  // The default room has 253 pairs. Naming that threshold early spoils the prediction.
  const ask = trace.steps.findIndex(s => s.step === 'you');
  const pairs = String(m.people * (m.people - 1) / 2);
  assert.equal(trace.steps[ask]!.meta.predict?.answer, pairs);
  for (const {meta} of trace.steps.slice(0, ask + 1)) {
    assert.doesNotMatch([meta.title, meta.line, meta.caption].join(' '), new RegExp(`\\b${pairs}\\b`));
  }
  assert.ok(trace.steps.find(s => s.step === 'pairs')!.meta.title!.includes(`${pairs} pairs`));
  // The red lines in the web are the room's own matches, the same people the chance step outlines.
  assertStepState(trace,'pairs',{matchedPairs:m.matchedPairs});
  assert.ok(trace.steps.findIndex(s=>s.step==='exact')<trace.steps.findIndex(s=>s.step==='estimate'),'the exact count comes before the shortcut that is measured against it');
  // The doubling the pairs caption quotes: five people make ten pairs, ten make 45. The growth step it replaced is gone.
  assertStepState(trace,'pairs',{doubling:[5,10].map(n=>({people:n,pairs:pairCount(n),chance:birthdayChance(n,'any')}))});
  assert.ok(!trace.steps.some(s=>s.step==='growth'));
  assertStepState(trace,'estimate',{pairs:m.pairs,shortcut:1-(364/365)**m.pairs,chance:m.chance});
  const exact = trace.steps.findIndex(s => s.step === 'exact');
  assert.equal(exact, trace.steps.findIndex(s => s.step === 'pairs') + 1);
  assert.notEqual(trace.steps[exact]!.meta.kind, 'detail');
  assert.equal(trace.steps[exact + 1]!.step, 'arrival');
  assertStepState(trace,'exact',{factors:m.factors,noMatch:m.noMatch,chance:m.chance,occupied:m.people-1});
  // Check the selected room, prediction and both percentages against independent fractions.
  const any = recorded(people, 'any'), one = recorded(people, 'one');
  assert.deepEqual(m.sample, any.sample);
  assert.ok(Math.abs(m.chance - any.chance) < 2e-14 && Math.abs(m.one - one.chance) < 2e-14);
  const band = any.chance < 0.2 ? 0 : any.chance < 0.4 ? 1 : any.chance < 0.6 ? 2 : 3;
  assert.equal(trace.steps.find(s => s.step === 'room')!.meta.predict?.answer, band);
  const caption = (name: string) => String(trace.steps.find(s => s.step === name)!.meta.caption);
  assert.ok(caption('chance').includes(`the exact chance is ${(100 * any.chance).toFixed(1)}%`));
  assert.ok(caption('you').includes(`shares your birthday is only ${(100 * one.chance).toFixed(1)}%`));
}
