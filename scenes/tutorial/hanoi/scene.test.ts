import assert from 'node:assert/strict';
import test from 'node:test';
import { loadProject } from '../../../explain/testing.ts';
import Hanoi from './scene.ts';

test('the largest disk moves alone with the smaller tower parked on B in both routes', async () => {
  const { scenarios } = await loadProject(Hanoi, import.meta.dirname);
  assert.deepEqual(scenarios.map(s => s.values.disks), ['3', '4']);
  for (const { values, trace } of scenarios) {
    const n = Number(values.disks), smaller = n === 3 ? [2, 1] : [3, 2, 1];
    const half = n === 3 ? 3 : 7;
    const { steps } = trace;
    assert.deepEqual(steps.map(s => s.step), ['start', 'clear', 'largest', 'solved']);
    assert.deepEqual(steps.map(s => s.evidence?.filter(e => e.kind === 'event').length ?? 0), [0, half, 1, half]);
    assert.deepEqual(steps.map(s => s.after.pegs), [
      [[n, ...smaller], [], []], [[n], smaller, []], [[], smaller, [n]], [[], [], [n, ...smaller]],
    ]);
    assert.equal(steps[0]!.meta.predict?.answer, n === 3 ? '7' : '15');
  }
});
