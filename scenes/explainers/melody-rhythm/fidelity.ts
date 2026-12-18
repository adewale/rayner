import assert from 'node:assert/strict';
import type { Trace } from '../../../explain/testing.ts';
import { assertStepState, pictureWordsAt } from '../../../explain/testing.ts';
import {boundaryClips, musicStory} from './model.ts';
import type {Timing} from './model.ts';

/** The model has native/exhaustive oracles in model.test.ts. This boundary
 * proves each authored setting puts those answers in its completed steps. */
export function check(trace:Trace,values:Record<string,string>) {
  for(const step of trace.steps) {
    // Which picture is showing is not part of the model.
    assert.equal((step.state ?? step.after).chapter,undefined,`melody-rhythm/${step.step}: no chapter in the model`);
  }
  // One tempo, 96 BPM: the tempo setting changed no conclusion and is gone.
  assert.equal(values.tempo,undefined);
  const m=musicStory(values.timing as Timing,96);
  assert.equal(trace.steps.find(s=>s.step==='pulse')!.meta.predict?.answer,
    values.timing==='straight'?'E':'No new note');
  assert.equal(trace.steps.find(s=>s.step==='bar')!.meta.predict?.answer,
    values.timing==='straight'?'Yes':'No');
  const shifted = values.timing === 'syncopated';
  const G = shifted ? 4.5 : 4, E = shifted ? 5.5 : 5;
  assert.ok(pictureWordsAt(trace, 'bar').full.includes(`B, counting eight beats: C on 1, D on 2, E on 3, G on ${G}, E on ${E}`));
  assert.ok(pictureWordsAt(trace, 'rhythm').full.includes(`B, counting eight beats: C on 1, C on 2, C on 3, C on ${G}, C on ${E}`));
  for(const step of trace.steps) {
    if (step.step === 'edit') {
      const clips = boundaryClips(96);
      assertStepState(trace, 'edit', { clips, bpm: 96 });
      assert.deepEqual(step.meta.audio, { clips });
      assert.deepEqual(clips[1]!.notes, musicStory('syncopated',96).clips[1]!.notes);
      assert.deepEqual(clips[0]!.notes.map(n => n.at), [0,1,2,3.5,4,5,6,7]);
      continue;
    }
    const clips=step.step==='rhythm'?m.flat:m.clips;
    assertStepState(trace,step.step,{clips,bpm:m.bpm,beatMs:m.beatMs,timing:m.timing,movedStarts:m.movedStarts,movedDurations:m.movedDurations,
      crossing:clips[1]!.notes.filter(n=>n.at<4&&n.at+n.duration>4)});
    assert.deepEqual(step.meta.audio,{clips},'played notes and drawn notes must use the same score');
  }
  
}
