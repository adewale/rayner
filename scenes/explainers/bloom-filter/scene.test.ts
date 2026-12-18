import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadProject } from '../../../explain/testing.ts';
import BloomFilter from './scene.ts';
import { Text } from '../../../src/index.ts';

test("Bloom asks for the filter verdict before revealing it and keys each table answer by name or row length", async () => {
  const { bloomStory } = await import('./model.ts');
  const seen: string[] = [];
  let cells = 0;
  let before: string[] = [];
  const probes: string[][] = [];
  const project = await loadProject(BloomFilter, import.meta.dirname, {
    atRest(scene, step, values) {
      if (['predict','false-positive','signup'].includes(step.name)) {
        assert.ok(!scene.familyMembers().some(m => m.key?.includes(':fill:')));
        const bits = Array.from({ length: Number(values.bits) }, (_, i) => {
          const value = scene.find(`bit-${i}:value`);
          assert.ok(value instanceof Text);
          return value.text;
        });
        if (step.name === 'false-positive') before = bits;
        if (step.name === 'signup') {
          assert.deepEqual(bits.flatMap((bit, i) => bit === before[i] ? [] : [i]), values.bits === '16' ? [] : [23]);
          const verdict = scene.find('bloom-answer');
          assert.ok(verdict instanceof Text && verdict.text === 'maybe > database: taken');
        }
      }
      if (step.name === 'predict' || step.name === 'false-positive') {
        const words = scene.familyMembers().find(p => p.key === 'bloom-answer');
        assert.ok(words instanceof Text);
        probes.push([values.bits!, step.name, words.text]);
      }
      if (step.name !== 'pipeline') return;
      seen.push(values.bits!);
      const m = bloomStory(Number(values.bits) as 16 | 32), other = bloomStory(m.size === 16 ? 32 : 16);
      const text = (key: string) => {
        const part = scene.familyMembers().find((p) => p.key === key);
        assert.ok(part instanceof Text, `${values.bits}: no text keyed ${key}`);
        cells++;
        return part.text;
      };
      for (const q of m.queries) {
        assert.equal(text(`bloom-pipeline:${q.word}:Name`), q.word);
        assert.equal(text(`bloom-pipeline:${q.word}:Filter`), q.maybe ? 'maybe' : 'no');
        assert.equal(text(`bloom-pipeline:${q.word}:Database`), q.maybe ? (q.stored ? 'taken' : 'free') : 'skipped');
      }
      for (const row of [m, other]) assert.equal(text(`bloom-sample:bits-${row.size}:Pass`), row.sampleFalsePositives.toLocaleString('en-US'));
    },
  });
  assert.equal(project.scenarios.length, 2);
  assert.deepEqual(seen, project.scenarios.map(s => s.values.bits), 'the pipeline step ran in each scenario');
  // Three lookups of three cells and two sample counts, in each of two scenarios.
  assert.equal(cells, 22);
  assert.deepEqual(probes, [
    ['16', 'predict', 'Maybe or definitely not for wolf?'],
    ['16', 'false-positive', 'maybe > database: not taken'],
    ['32', 'predict', 'Maybe or definitely not for wolf?'],
    ['32', 'false-positive', 'a 0 bit: definitely not taken, skip the database'],
  ]);
});
