// Rebuild the Rayner side from source, using only the checked-in diagram inputs.
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { EXPLAINERS } from '../../scenes/explainers/catalog.ts';
import { collectProject } from '../../tools/lib/explain-project.ts';
import { buildExplainer } from '../../tools/lib/explain-build.ts';

const out = resolve(process.argv[2] ?? 'out/three/gallery');
await mkdir(out, { recursive: true });
const tutorials = await readdir('scenes/tutorial');
const lessons = [
  ...EXPLAINERS.map(({id}) => [id, 'scenes/explainers/' + id] as const),
  ...tutorials.map(id => [id, 'scenes/tutorial/' + id] as const),
  ['pythagoras', 'recipes/how-rayner-works'] as const,
];
const files = await readdir(import.meta.dirname);
assert.deepEqual(files.filter(f => f.endsWith('.mjs') && !['run.mjs', 'check.mjs'].includes(f)).sort(),
  lessons.map(([id]) => id + '.mjs').sort(), 'a pair for each published lesson, tutorial and proof');
const inventory = [];
for (const [id, dir] of lessons) {
  try {
    const project = await collectProject(dir, {capture:false});
    const {html} = await buildExplainer(project, join(out, id + '.html'));
    const scenarios = project.scenarios.map(({values, trace}) => ({
      settings: values,
      steps: trace.steps.map(t => t.step),
      details: trace.steps.filter(t => t.meta.kind === 'detail').map(t => t.step),
    }));
    console.log(id, scenarios.length, scenarios.reduce((sum,s) => sum + s.steps.length, 0));
    inventory.push({id, dir, bytes:Buffer.byteLength(html), scenarios});
  } catch (e) {
    console.error(id, e);
    process.exitCode = 1;
  }
}
assert.equal(inventory.length, lessons.length);
await writeFile(join(out, 'inventory.json'), JSON.stringify(inventory, null, 2));
