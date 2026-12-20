import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Text } from '../../../src/index.ts';
import { loadProject } from '../../../explain/testing.ts';
import Story from './scene.ts';
import { check } from './fidelity.ts';

test('halfway ticks and shot positions stay fixed while block labels add up to the displayed percentages', async () => {
  let seen = 0;
  const project = await loadProject(Story, import.meta.dirname, { atRest(scene, step, values) {
    seen++;
    const hidden = ['short', 'long'].includes(step.name);
    for (const id of ['A', 'B']) {
      const half = scene.find('half-' + id)!.center()[0];
      assert.ok(Math.abs(half) < 1e-5);
      let sum = 0;
      const near = step.name === 'equal' ? 5 : id === 'A' ? Number(values.mix) : 10 - Number(values.mix);
      for (let i = 0; i < 10; i++) {
        const block = scene.find('block-' + id + '-' + i)!;
        assert.ok(Math.abs(block.center()[0] - (i - 4.5) * 0.94) < 1e-5);
        const n = block.children.find(m => m instanceof Text);
        if (hidden) assert.equal(n, undefined);
        else {
          const made = Number(n!.text);
          assert.equal(made, (id === 'A' ? 3 : 2) + (i < near ? 6 : 0));
          sum += made;
        }
      }
      const total = scene.find('total-' + id);
      if (hidden) assert.ok(!total);
      else assert.ok(total instanceof Text && total.text === sum + '%');
    }
  } });
  assert.equal(seen, 12);
  for (const { trace, values } of project.scenarios) check(trace, values);
});
