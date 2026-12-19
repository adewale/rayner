import test from 'node:test';
import assert from 'node:assert/strict';
import { describeExplainer, loadFonts, loadProject } from '../../../explain/testing.ts';
import LruMru from './scene.ts';

test('LRU and MRU stay over the same columns as the hit lists grow on both paths', async () => {
  const { scenarios } = await loadProject(LruMru, import.meta.dirname);
  assert.equal(scenarios.length, 2);
  for (const { Scene } of scenarios) {
    const positions: number[][] = [];
    await new Scene({ skipUntil: Infinity, async frame() {}, async stepEnd(scene) {
      positions.push([0, 1].flatMap(i => scene.find('cache:column:' + i)!.center()));
    } }).run();
    assert.equal(positions.length, 5);
    assert.ok(positions[0]![0]! < positions[0]![2]!);
    for (const row of positions) row.forEach((v, i) => assert.ok(Math.abs(v - positions[0]![i]!) < 1e-5));
  }
});

test('each path contrasts the other continuation and returns to its own cache for request nine', async () => {
  await loadFonts();
  const { scenarios } = await describeExplainer(LruMru, { drawings: false });
  assert.deepEqual(scenarios.map(s => s.values.next), ['loop', 'reuse']);
  for (const { steps, values } of scenarios) {
    const ninth = steps.find(s => s.step === 'verdict')!.predict!;
    assert.equal(ninth.reveal, 'next');
    assert.equal(ninth.options[ninth.answer], values.next === 'loop' ? 'B' : 'A');
    const question = steps.find(s => s.step === 'rest')!.predict!;
    const loop = values.next === 'loop';
    assert.ok(question.prompt!.includes(loop ? 'C D C D' : 'A B C D'));
    assert.equal(question.options[question.answer], loop ? 'LRU' : 'MRU');
    assert.equal(question.reveal, 'verdict');
    const verdict = steps.find(s => s.step === 'verdict')!;
    assert.equal(verdict.state.Requests, loop ? 'A B C D A B C D' : 'A B C D C D C D');
    assert.ok(verdict.line.includes(loop ? 'A B C D' : 'C D C D'));
    assert.match(verdict.caption, loop ? /C D C D.*LRU.*gets 4 hits.*MRU.*gets 0/ : /A B C D.*LRU.*gets 0 hits.*MRU.*gets 3 hits/);
    assert.match(steps.find(s => s.step === 'next')!.caption, loop ? /evicting D.*3 hits to 2/ : /evicting B.*4 hits to 3/);
  }
});
