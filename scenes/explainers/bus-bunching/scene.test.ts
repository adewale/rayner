import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadProject } from '../../../explain/testing.ts';
import Story from './scene.ts';
import { check } from './fidelity.ts';

test('the bus clocks share a baseline and fixed schedule ticks as the first queues acquire boarding times', async () => {
  let seen = 0;
  const project = await loadProject(Story, import.meta.dirname, { atRest(scene, step) {
    seen++;
    for (const id of ['A', 'B']) {
      const tick = scene.find('benchmark-' + id)!.center()[0];
      assert.ok(Math.abs(tick - 1.2) < 1e-5);
      const bar = scene.find('gap-' + id)!;
      assert.ok(Math.abs(bar.center()[0] - bar.width() / 2 + 3.9) < 1e-5);
      if (['delay', 'queues', 'boarding'].includes(step.name))
        assert.ok(Math.abs(bar.width() - (id === 'A' ? 360 : 240) * 0.017) < 1e-5);
      if (['queues', 'boarding'].includes(step.name))
        assert.equal(scene.find('queue-' + id)!.children.length, id === 'A' ? 24 : 16);
    }
  } });
  assert.equal(seen, 18);
  for (const { trace, values } of project.scenarios) check(trace, values);
});
