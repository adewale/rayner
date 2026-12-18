import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadProject } from '../../../explain/testing.ts';
import { Text } from '../../../src/index.ts';
import type { Vec } from '../../../src/index.ts';
import GitBranches from './scene.ts';

test('git-branches: existing commits stay fixed as labels move and a merge adds M', async () => {
  const positions = new Map<string, Vec>();
  const seen: string[] = [];
  await loadProject(GitBranches, import.meta.dirname, {
    atRest(scene, { name }, { history }) {
      if (name === 'files') return;
      const graph = scene.find('git-history');
      assert.ok(graph);
      const ids = graph.family().filter((m): m is Text => m instanceof Text && /^[ABCM]$/.test(m.text));
      seen.push(`${history}/${name}: ${ids.map(m => m.text).sort().join('')}`);
      for (const label of ids) {
        if (!positions.has(label.text)) positions.set(label.text, label.center());
        assert.deepEqual(label.center(), positions.get(label.text), `${name}: ${label.text} moved`);
      }
    },
  });
  assert.deepEqual(seen, [
    'diverged/question: ABC', 'diverged/lost: ABC', 'diverged/merge: ABCM', 'diverged/countercase: AB', 'diverged/ancestry: ABC', 'diverged/policy: ABC', 'diverged/empty: ABCM',
    'linear/question: AB', 'linear/merge: AB', 'linear/countercase: ABCM', 'linear/ancestry: ABC', 'linear/policy: ABC', 'linear/empty: ABCM',
  ]);
});
