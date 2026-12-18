import assert from 'node:assert/strict';
import type { Trace } from '../../../explain/testing.ts';
import { assertStepState, assertSteps } from '../../../explain/testing.ts';
import { idsOf } from '../../../test/lib/steps.ts';
import {gitStory,currentFiles,moveMainToFeature} from './model.ts';

/** The model has native/exhaustive oracles in model.test.ts. This boundary
 * proves each authored setting puts those answers in its completed steps. */
export function check(trace:Trace,values:Record<string,string>) {
  // git-branches shows the label-only move (lost) only in the diverged history; in the linear one that move is the fast-forward.
  // The steps each check below reads, predictions included, in story order; other steps may come and go.
  assertSteps(trace,values.history==='diverged'?['question','lost','merge','countercase','empty']:['question','merge','countercase','empty']);
  for(const step of trace.steps) {
    // Which picture is showing is not part of the model.
    assert.equal((step.state ?? step.after).chapter,undefined,`git-branches/${step.step}: no chapter in the model`);
  }
  const advanced=values.history==='diverged',frames=gitStory(advanced);
  // The opening question shows the history just before the merge (the old main and predict steps);
  // the branch-basics steps start, branch, feature and switch were folded into its caption.
  for(const [i,name] of [[4,'question'],[5,'merge']] as const)
    assertStepState(trace,name,{advanced,frame:frames[i],files:currentFiles(frames[i]!)});
  assert.equal(idsOf(trace).includes('lost'),advanced,'the label-only move is shown only in the diverged history');
  if(advanced) {
    const moved=moveMainToFeature(frames[4]!);
    assertStepState(trace,'lost',{advanced,frame:moved,files:currentFiles(moved),lost:['C']});
  }
  const prediction = (name: string) => trace.steps.find(s => s.step === name)!.meta.predict?.answer;
  assert.equal(prediction('question'), advanced ? 'The Home edit' : 'No, nothing');
  assert.equal(prediction('merge'), advanced ? 'Move main to B' : 'Create M');
  const other=gitStory(!advanced).at(-1)!;
  assertStepState(trace,'countercase',{advanced:!advanced,frame:other,files:currentFiles(other)});
  for (const step of ['ancestry', 'policy']) assertStepState(trace, step, { frame: gitStory(true, null).at(-2)! });
  assert.equal(trace.steps.find(s=>s.step==='policy')!.meta.predict?.answer,'Refuse and stay at C');
  const empty=gitStory(true,null).at(-1)!;
  assertStepState(trace,'files',{files:[{colour:'green',title:null},{colour:'green',title:null}]});
  assertStepState(trace,'empty',{frame:empty,files:currentFiles(gitStory(false).at(-1)!)});
  assert.deepEqual(empty.commits.at(-1)!.parents,['C','B']);
  assert.equal(trace.steps.find(s=>s.step==='countercase')!.meta.predict?.answer,'Create M');
}
