// The three-way study pairs each published lesson with a Lantern scene and a plain HTML experiment.
// Its gallery build is slow and needs the historical Lantern engine, so it does not run here; this
// test checks the inventory that build asserts first, and the counts its README states, so a lesson
// added to or retired from the catalog fails here rather than at the next manual gallery build.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EXPLAINERS } from '../scenes/explainers/catalog.ts';
import { ROOT } from '../tools/lib/explain-project.ts';

const here = join(ROOT, 'bench/three-ways');
const lessons = [...EXPLAINERS.map(({ id }) => id), ...readdirSync(join(ROOT, 'scenes/tutorial')), 'pythagoras'].sort();
const modules = readdirSync(here).filter((f) => f.endsWith('.mjs') && !['run.mjs', 'check.mjs'].includes(f)).map((f) => f.slice(0, -4)).sort();

test('the three-way study has one module for each published lesson, tutorial and proof, and none for a retired one', () => {
  assert.deepEqual({ missing: lessons.filter((id) => !modules.includes(id)), retired: modules.filter((id) => !lessons.includes(id)) }, { missing: [], retired: [] });
});

test('the three-way README states the number of studies the inventory holds', () => {
  const readme = readFileSync(join(here, 'README.md'), 'utf8');
  const counts = [...readme.matchAll(/\b(\d+) (?:case modules|Rayner pages|Rayner narratives)\b/g)].map((m) => Number(m[1]));
  assert.ok(counts.length >= 3, readme);
  for (const n of counts) assert.equal(n, lessons.length, `the README says ${n}; the inventory holds ${lessons.length}`);
});
