import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Text } from '../../../src/index.ts';
import { loadProject } from '../../../explain/testing.ts';
import Story from './scene.ts';

test('mode changes reuse the blob but change the tree and commit', async () => {
  let checked = 0;
  const project = await loadProject(Story, import.meta.dirname, {
    atRest(scene, step) {
      if (step.name !== 'mode') return;
      const read = (mode: number, col: string) => {
        const x = scene.find(`rename-ids:hello.txt${mode}:${col}`);
        assert.ok(x instanceof Text);
        return x.text;
      };
      assert.equal(read(100644, 'Blob'), read(100755, 'Blob'));
      for (const col of ['Mode', 'Tree', 'Commit']) assert.notEqual(read(100644, col), read(100755, col));
      checked++;
    },
  });
  assert.equal(checked, project.scenarios.length);
});
