// The still page: every scenario's resting pictures drawn at build time, the words describe gives
// for each step, and no engine, in a fraction of the player page's bytes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collectProject, ROOT } from '../tools/lib/explain-project.ts';
import { buildExplainer, metaPolicy } from '../tools/lib/explain-build.ts';
import { buildStillExplainer } from '../tools/lib/explain-still.ts';
import { describeExplainer } from '../explain/testing.ts';
import type { StillData } from '../app/still.ts';

test('a still page carries each step\'s picture and words, shares repeated pictures, loads nothing, and is far smaller than the player page', async () => {
  const out = await mkdtemp(join(tmpdir(), 'rayner-still-'));
  try {
    const project = await collectProject(join(ROOT, 'scenes/tutorial/leap-year/scene.ts'), { write: false });
    const player = await buildExplainer(project, join(out, 'player.html'));
    const still = await buildStillExplainer(project, join(out, 'still.html'));
    const { html, receipt } = still;
    const size = receipt as { kind: string; gzipBytes: number; components: { pictures: number; scriptBytes: number } };
    assert.equal(size.kind, 'still');
    assert.ok(size.gzipBytes * 3 < (player.receipt as { gzipBytes: number }).gzipBytes, `still ${size.gzipBytes} gzip bytes, player ${(player.receipt as { gzipBytes: number }).gzipBytes}`);
    assert.ok(size.components.scriptBytes < 8_000, `${size.components.scriptBytes} script bytes`);
    // No engine, no faces, nothing fetched.
    assert.ok(!/<script[^>]* src=/.test(html) && !html.includes('font-data'), 'the page loads nothing');
    const data = JSON.parse(/<script type="application\/json" id="still-data">(.*?)<\/script>/s.exec(html)![1]!) as StillData;
    const described = await describeExplainer(project.Scene, { snapshots: project.store });
    assert.equal(data.scenarios.length, project.scenarios.length);
    assert.deepEqual(data.settings.map((s) => s.id), described.settings.map((s) => s.id));
    for (const [i, scenario] of described.scenarios.entries()) {
      assert.deepEqual(data.scenarios[i]!.values, scenario.values);
      assert.deepEqual(data.scenarios[i]!.steps.map((s) => [s.step, s.title, s.caption, s.picture]), scenario.steps.map((s) => [s.step, s.title, s.caption, s.picture]));
    }
    // One template per distinct picture, and each is used.
    const templates = [...html.matchAll(/<template data-picture="(\d+)">(.*?)<\/template>/gs)].map((m) => m[2]!);
    assert.equal(templates.length, size.components.pictures);
    assert.equal(new Set(templates).size, templates.length);
    const used = new Set(data.scenarios.flatMap((s) => s.steps.map((step) => step.svg)));
    assert.deepEqual([...used].sort((a, b) => a - b), templates.map((_, i) => i));
    assert.ok(templates.length <= data.scenarios.reduce((n, s) => n + s.steps.length, 0));
    // Without JavaScript: the first picture, its caption and the sources; the controls wait for the script.
    assert.ok(html.includes(`<figure class="stage" role="img" aria-label="`) && html.includes(templates[data.scenarios[0]!.steps[0]!.svg]!));
    assert.match(html, /<nav class="controls" data-interactive hidden>/);
    // The page's policy is its header recipe's, in a <meta> tag too.
    const policy = (receipt.headers as Record<string, string>)['Content-Security-Policy']!;
    assert.equal(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(html)?.[1]?.replaceAll('&#39;', "'"), metaPolicy(policy));
    assert.deepEqual(JSON.parse(await readFile(join(out, 'still.html.headers.json'), 'utf8')), receipt.headers);
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});
