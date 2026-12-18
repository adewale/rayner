import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Text } from '../../../src/index.ts';
import { loadProject } from '../../../explain/testing.ts';
import Story from './scene.ts';

test('the two writer paths keep owner counts constant and vary the protected resource', async () => {
  let checked = 0;
  const project = await loadProject(Story, import.meta.dirname, {
    atRest(scene, step) {
      if (step.name !== 'writers') return;
      for (const [row, payload] of [['bare', 'Cell'], ['locked', 'Mutex(Cell)']]) {
        const count = scene.find(`writers:${row}:Arc owners`);
        const resource = scene.find(`writers:${row}:Payload`);
        assert.ok(count instanceof Text && count.text === '2');
        assert.ok(resource instanceof Text && resource.text === payload);
      }
      assert.equal(step.meta.predict?.answer, 'Neither');
      checked++;
    },
  });
  assert.equal(checked, project.scenarios.length);
});
