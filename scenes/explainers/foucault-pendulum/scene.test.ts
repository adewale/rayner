import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadProject } from '../../../explain/testing.ts';
import Story from './scene.ts';
import { check } from './fidelity.ts';

test('the chalk stays fixed as the bob gives way to a line and the globe appears for the latitude comparison', async () => {
  let seen = 0;
  const project = await loadProject(Story, import.meta.dirname, { atRest(scene, step, values) {
    seen++;
    const chalk = scene.find('chalk')!, x = chalk.center()[0], y = chalk.center()[1];
    assert.ok(Math.abs(x + 3.03) < 1e-5 && Math.abs(y + 0.52) < 1e-5);
    assert.ok(chalk.width() < 1e-5 && Math.abs(chalk.height() - 6.22) < 1e-5);
    assert.equal(!!scene.find('earth'), ['pole', 'latitude'].includes(step.name));
    const bob = ['chalk', 'swing'].includes(step.name);
    assert.equal(!!scene.find('bob'), bob);
    if (bob) return;
    const angle = (step.name === 'pole' ? 90 : Number(values.latitude) * 1.5) * Math.PI / 180;
    const line = scene.find('swing-line')!;
    assert.ok(Math.abs(line.width() - Math.abs(Math.sin(angle)) * 4.68) < 1e-5);
    assert.ok(Math.abs(line.height() - Math.cos(angle) * 4.68) < 1e-5);
  } });
  assert.equal(seen, 18);
  for (const { trace, values } of project.scenarios) check(trace, values);
});
