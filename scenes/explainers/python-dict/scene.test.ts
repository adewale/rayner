import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadProject, assertSteps } from '../../../explain/testing.ts';
import PythonDict from './scene.ts';

test('the story asks, breaks, repairs and misses; the hash and probe-path reference steps stay under details', async () => {
  const project = await loadProject(PythonDict, 'scenes/explainers/python-dict', {
    atRest(scene, step, settings) {
      if (step.name === 'missing') assert.ok(!scene.find('slot-to-entry'));
      if (step.name !== 'marker') return;
      const link = scene.find('slot-to-entry')!;
      const plum = settings.key === '16';
      assert.ok(Math.abs(link.children[0]!.center()[0] - scene.find(plum ? 'slot-6' : 'slot-1')!.center()[0]) < 0.001);
      assert.ok(Math.abs(link.children.at(-1)!.center()[1] - scene.find(`dict-entries:e${plum ? 2 : 1}:Value`)!.center()[1]) < 0.02);
    },
  });
  for (const scenario of project.scenarios) {
    assertSteps(scenario.trace, ['question', 'broken', 'marker', 'missing'], 'story');
    assertSteps(scenario.trace, ['hash', 'collision'], 'detail');
  }
});
