import test from 'node:test';
import assert from 'node:assert/strict';
import { describeExplainer, loadFonts } from '../../../explain/testing.ts';
import LruMru from './scene.ts';

test('both paths ask about A B C B D and reveal that MRU drops B after the hit, then ask for a ninth request to narrow the gap', async () => {
  await loadFonts();
  const { scenarios } = await describeExplainer(LruMru, { drawings: false });
  assert.deepEqual(scenarios.map(s => s.values.next), ['loop', 'reuse']);
  for (const { steps, values } of scenarios) {
    const ninth = steps.find(s => s.step === 'verdict')!.predict!;
    assert.equal(ninth.reveal, 'next');
    assert.equal(ninth.options[ninth.answer], values.next === 'loop' ? 'B' : 'A');
    const question = steps.find(s => s.step === 'rest')!.predict!;
    assert.match(question.prompt!, /A B C B D.*MRU.*D/);
    assert.equal(question.options[question.answer], 'B');
    assert.equal(question.reveal, 'verdict');
    assert.match(steps.find(s => s.step === 'verdict')!.line, /A B C B D.*B C A.*MRU now drops B\b/);
  }
});
