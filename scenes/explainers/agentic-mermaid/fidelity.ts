import assert from 'node:assert/strict';
import { pictureWordsAt, assertStepState } from '../../../explain/testing.ts';
import type { TraceOf } from '../../../explain/testing.ts';
import { having } from '../../../explain/model.ts';
import type MermaidExplainer from './scene.ts';
import type { FidelityRun } from '../../../test/lib/fidelity.ts';

/** Each authored scenario's steps against the program the explainer explains. */
export async function check(trace: TraceOf<typeof MermaidExplainer>, values: Record<string, string>, { walks }: FidelityRun): Promise<void> {
  const { report } = having(trace.steps.find((s) => s.step === 'verify')!.after, 'report');
  assert.partialDeepStrictEqual(trace.steps.find(s => s.step === 'source')!.meta.predict, {
    answer: !report.ok ? 'Reject' : report.warnings.length ? 'Accept with warnings' : 'Accept',
  });
  const test = trace.steps.find(s => s.step === 'verify')!.meta.predict!;
  assert.equal(test.reveal, 'meaning');
  assert.equal(test.options[Number(test.answer)], 'Hit → Reply, miss → Database');
  const warnings = ['A->B#0', 'A->C#0'].map(edge => ({ code: 'DECISION_BRANCH_UNLABELED', edge, part: 'edge:' + edge }));
  const clean = { ok: true, warnings: [], taskCorrectness: 'not-checked' };
  assert.deepEqual(report, values.edit === 'missing' ? { ...clean, warnings } : clean);

  // Verify the walks independently of the reports. A correct report paired with the wrong route is still wrong.
  const wrong = { from: 'A', to: 'C', edge: 'edge:A->C#0' };
  const right = { from: 'A', to: 'B', edge: 'edge:A->B#0' };
  assert.deepEqual(walks, [
    ...(values.edit === 'missing' ? [] : [{ step: 'verify', ...(values.edit === 'swapped' ? wrong : right) }]),
    { step: 'meaning', ...wrong }, { step: 'meaning', ...right },
    { step: 'meaning', ...right }, { step: 'meaning', ...wrong },
  ]);
  assertStepState(trace, 'meaning', {
    comparison: {
      wrong: { report: clean, hit: { ...wrong, node: 'Database' }, miss: { ...right, node: 'Reply' } },
      right: { report: clean, hit: { ...right, node: 'Reply' }, miss: { ...wrong, node: 'Database' } },
    },
  });
  {
    const shown = pictureWordsAt(trace, 'meaning').full.replace(/\s+/g, ' ');
    assert.equal(shown.split('1: Tool report; 2: ok: true warnings: 0').length - 1, 2, shown);
    assert.ok(shown.includes('1: Our cache tests; 2: Hit → Database: fail; 3: Miss → Reply: fail'), shown);
    assert.ok(shown.includes('1: Our cache tests; 2: Hit → Reply: pass; 3: Miss → Database: pass'), shown);
  }
  // The default scenario deletes the swapped labels to show what the verifier does flag.
  if (values.edit === 'swapped') assertStepState(trace, 'flagged', { report: { ...clean, warnings } });
  if (values.edit === 'missing') assertStepState(trace, 'repair', { report: clean });
  // Every scenario shows an error turning ok false: the edge to Database cut off at its arrow.
  assertStepState(trace, 'broken', {
    broken: {
      source: {
        swapped: 'graph LR\nA{Cached} -->|no| B[Reply]\nA -->|yes|',
        missing: 'graph LR\nA{Cached} --> B[Reply]\nA -->',
        complete: 'graph LR\nA{Cached} -->|yes| B[Reply]\nA -->|no|',
      }[values.edit!],
      ok: false,
      warnings: [
        { code: 'RENDER_FAILED', severity: 'error' },
        { code: 'UNSUPPORTED_SYNTAX', severity: 'warning', syntax: 'flowchart_dangling_edge' },
      ],
      checks: { renderability: 'failed', taskCorrectness: 'not-checked' },
    },
  });
  assertStepState(trace, 'history', { report: clean });
}
