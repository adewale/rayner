import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diagramFindings, loadProject, loadSnapshots, withIntent } from '../../../explain/testing.ts';
import type { ExplainerMeta } from '../../../explain/index.ts';
import type { View } from '../../../explain/testing.ts';
import { verifyMermaid, WARNING_SEVERITY } from 'agentic-mermaid/agent';
import MermaidExplainer, { BROKEN, BROKEN_REPORT } from './scene.ts';
import { readFileSync } from 'node:fs';

// The scene's metadata with its script's intent adopted, as the command adopts it.
const scriptMeta = withIntent(MermaidExplainer, readFileSync('scenes/explainers/agentic-mermaid/script.md', 'utf8'), 'scenes/explainers/agentic-mermaid/script.md').meta as ExplainerMeta;

const snapshots = Object.values(await loadSnapshots(import.meta.dirname));

test('the Mermaid explainer’s check answers are what the pinned verifier reports on each check’s diagram', () => {
  // The swapped labels and the right ones: both captured snapshots carry ok: true and no warnings.
  for (const text of ['A -->|yes| C[Database]', 'A{Cached} -->|yes| B[Reply]']) {
    const s = snapshots.find(s => s.spec.source.includes(text));
    assert.ok(s, text);
    assert.equal(s.findings.ok, true);
    assert.deepEqual(diagramFindings(s), []);
  }
  const report = (source: string) => {
    const r = verifyMermaid(source);
    return { ok: r.ok, warnings: (r.warnings ?? []).map((w) => `${w.code} ${(w as { edge?: string }).edge}`) };
  };
  const [undeclared, second, rectangle, single] = scriptMeta.questions!;
  // Sending both branches to Reply passes a hit-only test and still misses the lookup.
  assert.deepEqual(report('graph LR\nA{Cached} -->|yes| B[Reply]\nA -->|no| B'), { ok: true, warnings: [] });
  // Both edges labelled yes: the verifier does not compare what labels say (no longer a check question; the claim stands).
  assert.deepEqual(report('graph LR\nA{Cached} -->|yes| B[Reply]\nA -->|yes| C[Database]'), { ok: true, warnings: [] });
  // A node used only as an edge's target: Mermaid creates it as a rectangle labelled with its id.
  assert.deepEqual(report('graph LR\nA{Cached} -->|yes| B[Reply]\nA -->|no| D'), { ok: true, warnings: [] });
  const d = verifyMermaid('graph LR\nA{Cached} -->|yes| B[Reply]\nA -->|no| D').layout.nodes.find((n) => n.id === 'D');
  assert.deepEqual([d?.shape, d?.label], ['rectangle', 'D']);
  assert.match(undeclared!.answer, /^ok: true and no warnings\. Mermaid creates D where it is first used, as a rectangle labelled D/);
  // A third, unlabelled route out of Cached (no longer a check question; the claim stands).
  assert.deepEqual(report('graph LR\nA{Cached} -->|yes| B[Reply]\nA -->|no| C[Database]\nA --> D[Stale]'), {
    ok: true,
    warnings: ['DECISION_BRANCH_UNLABELED A->D#0'],
  });
  // A second edge between the same two nodes takes the next count: A->C#1.
  assert.deepEqual(report('graph LR\nA{Cached} -->|yes| B[Reply]\nA -->|no| C[Database]\nA --> C'), {
    ok: true,
    warnings: ['DECISION_BRANCH_UNLABELED A->C#1'],
  });
  assert.match(second!.answer, /^A->C#1\. .*One DECISION_BRANCH_UNLABELED warning, and ok stays true\.$/);
  assert.deepEqual(report('graph LR\nA[Cached] --> B[Reply]\nA --> C[Database]'), { ok: true, warnings: [] });
  assert.match(rectangle!.answer, /^No: ok: true with no warnings/);
  // A decision with one exit: its unlabelled exit is not flagged, since the warning needs two or more exits.
  assert.deepEqual(report('graph LR\nA{Cached} --> B[Reply]'), { ok: true, warnings: [] });
  assert.match(single!.answer, /^None: ok: true with no warnings\. The warning is for a decision with two or more exits/);
  // A bare graph header: Agentic Mermaid's renderer rejects it (no longer a check question, since what mermaid-js
  // accepts cannot be tested here; the claim about the pinned verifier stands).
  const headless = verifyMermaid('graph\nA{Cached} -->|yes| B[Reply]\nA -->|no| C[Database]');
  assert.equal(headless.ok, false);
  assert.deepEqual(headless.warnings.map((w) => [w.code, WARNING_SEVERITY[w.code]]), [['RENDER_FAILED', 'error']]);
});

test('the Mermaid explainer’s broken step shows what the pinned verifier reports for an edge with no end, in every scenario', () => {
  // These sources cannot be captured (capture refuses ok: false), so the step's report is written in the scene and held here.
  assert.deepEqual(Object.keys(BROKEN).sort(), ['complete', 'missing', 'swapped']);
  for (const [edit, source] of Object.entries(BROKEN)) {
    assert.match(source, /-->(\|(yes|no)\|)?$/, `${edit}: the last edge stops at its arrow`);
    const r = verifyMermaid(source);
    const got = {
      ok: r.ok,
      warnings: r.warnings.map((w) => ({
        code: w.code,
        severity: WARNING_SEVERITY[w.code],
        ...((w as { syntax?: string }).syntax ? { syntax: (w as { syntax?: string }).syntax } : {}),
      })),
      checks: { renderability: r.checks?.renderability, taskCorrectness: r.checks?.taskCorrectness },
    };
    assert.deepEqual(got, BROKEN_REPORT, edit);
  }
});

test('the two hit tests keep their own edges after either edit and refuse a swapped source on redraw', async () => {
  const project = await loadProject(MermaidExplainer, import.meta.dirname);
  const checked: string[] = [];
  for (const scenario of project.scenarios) await new scenario.Scene({
    skipUntil: Infinity, async frame() {},
    async stepEnd(scene, step) {
      if (step.name !== 'meaning') return;
      const views = scene.mobjects.filter((m): m is View => 'draw' in m && typeof m.draw === 'function');
      const sources = (scene as InstanceType<typeof MermaidExplainer>).state.sources;
      for (const slot of ['wrong', 'right'] as const) {
        const summary = scene.find('mermaid-report-' + slot)!;
        assert.equal(summary.children.length, 2, 'tool output and task tests have separate panels');
        const [tool, tests] = summary.children;
        assert.ok(tool!.box()![1] > tests!.box()![3]);
        assert.ok(tests!.box()![1] >= -4.5);
        const diagram = views.filter(v => v.current.find(slot + ':A'));
        assert.equal(diagram.length, 1);
        const edges = diagram[0]!.current.family().map(m => m.key).filter(k => k?.startsWith(slot + ':edge:'));
        assert.deepEqual(edges.sort(), [slot + ':edge:A->B#0', slot + ':edge:A->C#0']);
        const other = sources[slot === 'right' ? 'wrong' : 'right'];
        assert.throws(() => diagram[0]!.draw({ sources: { [slot]: other } }, scene.shown), /Unexpected source/);
      }
      checked.push(scenario.values.edit!);
    },
  }).run();
  assert.deepEqual(checked.sort(), ['complete', 'missing', 'swapped']);
});
