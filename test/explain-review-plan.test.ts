import { buildInputs } from '../tools/lib/build-inputs.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, readFile, rm, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { Scene } from '../src/index.ts';
import { Machine } from '../explain/drawing.ts';
import { describeExplainer } from '../explain/testing.ts';
import { fc, params } from './lib/pbt.ts';
import { reviewScope, reviewScenarios, reviewScenarioKey, mergeStoryReviews, reviewCodeHash, readStoryPlan } from '../tools/lib/explain-review-plan.ts';
import type { PlannedScenario, ReviewReceipt } from '../tools/lib/explain-review-plan.ts';
import { LIVE_MIN_PX } from '../tools/lib/explain-review-plan.ts';
import { MIN_PX } from '../tools/lib/explain-check.ts';

test('story shard arguments accept complete integer scopes and reject malformed selections', () => {
  assert.deepEqual(reviewScope([]), { part: 1, total: 1 });
  fc.assert(
    fc.property(fc.integer({ min: 1, max: 100 }), fc.nat(100), (total, n) => {
      const part = (n % total) + 1;
      assert.deepEqual(reviewScope(['--shard', `${part}/${total}`]), { part, total });
    }),
    params(100),
  );
  for (const arg of ['0/3', '4/3', '1/0', '-1/3', '1.5/3', '1/3x', '1/9007199254740992', '1/3/4', ' 1/3'])
    assert.throws(() => reviewScope(['--shard', arg]), /usage|invalid/);
  assert.throws(() => reviewScope(['--unknown', '1/3']), /usage/);
  assert.throws(() => reviewScope(['--shard', '1/3', 'extra']), /usage/);
});
const narrowObligations = (steps: string[]) => steps.map(step => ({step, reviewed: true as const, targets: ['visible subject'], labels: ['Subject label']}));
const requiredLive = (steps: string[]) => steps.flatMap(step => [['push'], ['pop'], ['push', 'push']].map(sent => ({step, sent})));
function receipts(expected: PlannedScenario[], total: number): ReviewReceipt[] {
  const parts: ReviewReceipt[] = Array.from({ length: total }, (_, i) => ({
    scope: { part: i + 1, total },
    collectionChecks: i === 0,
    catalogHash: 'catalog',
    reviewCodeHash: 'code',
    scenarios: 0,
    stepWidths: 0,
    results: [],
    consoleErrors: [],
    runtimeConnections: [],
  }));
  for (const p of parts) for (const c of reviewScenarios(expected, p.scope)) {
    p.results.push({
      scene: c.scene,
      settings: c.settings,
      steps: [390, 1180].flatMap((width) =>
        c.steps.map((step) => ({ step, width, views: 1, targets: ['visible subject'],
          ...(width === 390 ? {openingAt320: {reviewed: true as const, width: 320 as const, height: 568 as const,
            targets: ['visible subject'], labels: ['Subject label'], minimumLabelPx: 14}} : {}),
        })),
      ),
      ...(c.live ? { live: [390, 1180].flatMap((width) => c.liveStates!.map(({step, sent}) => ({
        step, sent, width, views: 1, targets: ['emphasis: slot'], labels: 3, minimumLabelPx1280: 16,
        ...(width === 390 ? { changedLabelPx: 12 } : {}),
      }))) } : {}),
    });
  }
  for (const p of parts) for (const c of p.results) {
    c.framedSteps = c.steps.filter(s => s.width === 390).map(s => structuredClone(s));
    c.framedLive = c.live?.filter(s => s.width === 390).map(s => structuredClone(s));
  }
  for (const p of parts) {
    p.framedStepWidths = p.results.reduce((n, c) => n + (c.framedSteps?.length ?? 0), 0);
    p.framedLiveStateWidths = p.results.reduce((n, c) => n + (c.framedLive?.length ?? 0), 0);
    p.scenarios = p.results.length;
    p.stepWidths = p.results.reduce((n, c) => n + c.steps.length, 0);
    p.liveStateWidths = p.results.reduce((n, c) => n + (c.live?.length ?? 0), 0);
  }
  return parts;
}
test('opening receipts use the same single-precision font tolerance as the painted SVG check', () => {
  const expected: PlannedScenario[] = [{ scene: 'roundtrip', settings: {}, steps: ['begin'], narrowOpenings: narrowObligations(['begin']) }];
  const parts = receipts(expected, 1);
  const opening = parts[0]!.results[0]!.steps[0]!.openingAt320;
  assert.ok(opening?.reviewed);
  // The browser's SVG transform can put a planned 12px label a few millionths below 12.
  for (const pixels of [12, 11.9999987]) {
    opening.minimumLabelPx = pixels;
    assert.doesNotThrow(() => mergeStoryReviews(parts, expected, 'catalog', 'code'));
  }
  for (const pixels of [11.99998, 11.9, NaN, Infinity]) {
    opening.minimumLabelPx = pixels;
    assert.throws(() => mergeStoryReviews(parts, expected, 'catalog', 'code'), /labels must reach 12px/);
  }
});
test('merging story shards preserves every scenario, final step and width across generated inventories', () => {
  fc.assert(
    fc.property(
      fc.array(fc.integer({ min: 1, max: 8 }), { minLength: 5, maxLength: 20 }),
      fc.integer({ min: 1, max: 8 }),
      (counts, total) => {
        const expected = counts.map((n, i) => {
          const steps = Array.from({ length: n }, (_, j) => `step-${j}`);
          return {scene: `scene-${i}`, settings: {case: String(i)}, steps, narrowOpenings: narrowObligations(steps)};
        });
        const merged = mergeStoryReviews(receipts(expected, total).reverse(), expected, 'catalog', 'code');
        assert.deepEqual(
          merged.results.map((c) => [c.scene, c.settings]),
          expected.map((c) => [c.scene, c.settings]),
        );
        assert.equal(merged.scenarios, counts.length);
        assert.equal(merged.stepWidths, 2 * counts.reduce((a, b) => a + b, 0));
      },
    ),
    params(300),
  );
});
test('a passing story result requires all matching shards with complete nonempty subject inventories', () => {
  const expected = Array.from({ length: 6 }, (_, i) => ({
    scene: `scene-${i}`,
    settings: { case: String(i) },
    steps: ['first', 'final'],
    narrowOpenings: narrowObligations(['first', 'final']),
  }));
  const empty = [{ scene: 'empty', settings: {}, steps: [], narrowOpenings: [] }];
  assert.throws(() => mergeStoryReviews(receipts(empty, 1), empty, 'catalog', 'code'), /at least one step/);
  const good = receipts(expected, 3);
  assert.equal(mergeStoryReviews(good, expected, 'catalog', 'code').stepWidths, 24);
  const defects: Record<string, (p: ReviewReceipt[]) => void> = {
    'missing shared checks': p => { p[0]!.collectionChecks = false; },
    'duplicate shared checks': p => { p[1]!.collectionChecks = true; },
    'missing shard': (p) => {
      p.pop();
    },
    'duplicate shard': (p) => {
      p[1] = p[0]!;
    },
    'missing scenario': (p) => {
      p[0]!.results.pop();
    },
    'duplicate scenario': (p) => {
      p[0]!.results[1] = p[0]!.results[0]!;
    },
    'missing final step': (p) => {
      p[0]!.results[0]!.steps.pop();
    },
    'missing desktop': (p) => {
      p[0]!.results[0]!.steps[2]!.width = 390;
    },
    'no subject': (p) => {
      p[0]!.results[0]!.steps[0]!.targets = [];
    },
    'missing narrow opening': (p) => {
      delete p[0]!.results[0]!.steps[0]!.openingAt320;
    },
    'narrow subject absent': (p) => {
      p[0]!.results[0]!.steps[0]!.openingAt320 = {reviewed: true, width: 320, height: 568, targets: [], labels: ['Subject label'], minimumLabelPx: 14};
    },
    'narrow labels too small': (p) => {
      p[0]!.results[0]!.steps[0]!.openingAt320 = {reviewed: true, width: 320, height: 568, targets: ['visible subject'], labels: ['Subject label'], minimumLabelPx: 11.9};
    },
    'false missing-claim exclusion': (p) => {
      p[0]!.results[0]!.steps[0]!.openingAt320 = {reviewed: false, reason: 'no-opening-subject'};
    },
    'false detail exclusion': (p) => {
      p[0]!.results[0]!.steps[0]!.openingAt320 = {reviewed: false, reason: 'detail-step'};
    },
    'null narrow font minimum': (p) => {
      p[0]!.results[0]!.steps[0]!.openingAt320 = {reviewed: true, width: 320, height: 568, targets: ['visible subject'], labels: ['Subject label'], minimumLabelPx: null};
    },
    'missing narrow label': (p) => {
      p[0]!.results[0]!.steps[0]!.openingAt320 = {reviewed: true, width: 320, height: 568, targets: ['visible subject'], labels: [], minimumLabelPx: 14};
    },
    'missing narrow font minimum': (p) => {
      p[0]!.results[0]!.steps[0]!.openingAt320 = {reviewed: true, width: 320, height: 568, targets: ['visible subject'], labels: ['Subject label']} as never;
    },
    'duplicate narrow receipt': (p) => {
      p[0]!.results[0]!.steps[2]!.openingAt320 = {reviewed: false, reason: 'detail-step'};
    },
    'invalid narrow exclusion': (p) => {
      p[0]!.results[0]!.steps[0]!.openingAt320 = {reviewed: false, reason: 'unknown'} as never;
    },
    'stale catalog': (p) => {
      p[0]!.catalogHash = 'old';
    },
    'stale reviewer': (p) => {
      p[0]!.reviewCodeHash = 'old';
    },
    'console error': (p) => {
      p[0]!.consoleErrors.push('broken');
    },
    'external connection': (p) => {
      p[0]!.runtimeConnections.push('remote');
    },
  };
  for (const [name, defect] of Object.entries(defects)) {
    const parts = structuredClone(good);
    defect(parts);
    assert.throws(() => mergeStoryReviews(parts, expected, 'catalog', 'code'), {code:'ERR_ASSERTION'}, name);
  }
});

test('story receipts expire when caption claims, served runtime or review dependencies change', async () => {
  const root = await mkdtemp(join(tmpdir(), 'rayner-review-fingerprint-'));
  try {
    for (const directory of ['src', 'explain', 'integrations', 'app', 'tools', 'vendor'])
      await mkdir(join(root, directory), {recursive: true});
    const runtimeFiles = [
      'app/embed-style.ts', 'app/embed.css', 'app/embed.ts',
      'explain/stage.ts', 'explain/settings.ts',
      'tools/lib/explain-build.ts', 'tools/lib/explain-project.ts',
    ];
    for (const file of [
      'package.json', 'LICENSE', ...runtimeFiles,
      'tools/repo/explain-review.ts', 'tools/repo/explain-review-merge.ts',
      'tools/lib/explain-story-review.ts', 'tools/lib/explain-raster.ts', 'tools/lib/explain-review-scene.ts',
      'tools/lib/explain-review-plan.ts', 'tools/lib/explain-serve.ts', 'tools/lib/explain-reader-shell.ts', 'tools/lib/explain-check.ts',
      'tools/lib/explain-live-review.ts', 'tools/lib/explain-live-plan.ts', 'tools/lib/explain-picture-inventory.ts', 'tools/lib/review-reader.ts', 'tools/lib/explain-embed-size.ts',
      'tools/lib/explain-motion-rules.ts', 'tools/lib/explain-film.ts',
    ]) {
      await mkdir(dirname(join(root, file)), {recursive: true});
      await copyFile(new URL('../' + file, import.meta.url), join(root, file));
    }
    const withoutClaims = await reviewCodeHash(root);
    const subjectsFile = join(root, 'scenes/explainers/example/scene.review.json');
    const original = JSON.stringify({version: 2, subjects: [{step: 'first', targets: [{text: 'Visible subject'}]}]});
    await mkdir(dirname(subjectsFile), {recursive: true});
    await writeFile(subjectsFile, original);
    const current = await reviewCodeHash(root);
    assert.notEqual(current, withoutClaims, 'adding companion expectations must invalidate previous review');
    const expected = Array.from({length: 3}, (_, i) => ({scene: `scene-${i}`, settings: {}, steps: ['first', 'final'], narrowOpenings: narrowObligations(['first', 'final'])}));
    const old = receipts(expected, 3);
    for (const part of old) part.reviewCodeHash = current;
    const merge = async () => mergeStoryReviews(old, expected, 'catalog', await reviewCodeHash(root));
    assert.equal((await merge()).scenarios, 3, 'unchanged claims and implementation retain valid receipts');
    await writeFile(subjectsFile, original.replace('Visible subject', 'A newly required subject'));
    await assert.rejects(merge(), /stale review implementation/, 'an edited expectation cannot reuse an old passing receipt');
    await writeFile(subjectsFile, original);
    assert.equal(await reviewCodeHash(root), current);
    const added = join(root, 'scenes/explainers/second/scene.review.json');
    await mkdir(dirname(added), {recursive: true});
    await writeFile(added, original);
    await assert.rejects(merge(), /stale review implementation/, 'identical bytes at a new companion path also add expectations');
    await unlink(added);
    assert.equal(await reviewCodeHash(root), current);
    await unlink(subjectsFile);
    await assert.rejects(merge(), /stale review implementation/, 'deleted expectations cannot reuse old receipts');
    await writeFile(subjectsFile, original);
    await mkdir(join(root, 'docs'));
    await writeFile(join(root, 'docs/notes.md'), 'Unrelated documentation changes.');
    assert.equal(await reviewCodeHash(root), current, 'unrelated prose does not invalidate paint review');
    for (const file of runtimeFiles) {
      const path = join(root, file), bytes = await readFile(path);
      await writeFile(path, Buffer.concat([bytes, Buffer.from('\n/* changed served artifact */\n')]));
      await assert.rejects(merge(), /stale review implementation/, `${file} cannot reuse prior served receipts`);
      await writeFile(path, bytes);
      assert.equal(await reviewCodeHash(root), current, `${file}: restoring the inputs restores the fingerprint`);
    }
    const newHelper = join(root, 'app/new-player-helper.ts');
    await writeFile(newHelper, 'export const changedPlayer = true;\n');
    await assert.rejects(merge(), /stale review implementation/, 'new player helpers join the fingerprint automatically');
    await unlink(newHelper);
    assert.equal(await reviewCodeHash(root), current);
    const renderingHash = (await buildInputs(root)).hash;
    const reviewer = join(root, 'tools/lib/explain-story-review.ts'), reviewerBytes = await readFile(reviewer);
    await writeFile(reviewer, Buffer.concat([reviewerBytes, Buffer.from('\n// changed reviewer only\n')]));
    assert.equal((await buildInputs(root)).hash, renderingHash, 'reviewer changes reuse unchanged built pages');
    await assert.rejects(merge(), /stale review implementation/, 'reviewer changes still require new review');
    await writeFile(reviewer, reviewerBytes);
    const liveReviewer = join(root, 'tools/lib/explain-live-review.ts'), liveBytes = await readFile(liveReviewer);
    await writeFile(liveReviewer, Buffer.concat([liveBytes, Buffer.from('\n// changed live-state review\n')]));
    await assert.rejects(merge(), /stale review implementation/, 'the live-state reviewer is part of the fingerprint');
    await writeFile(liveReviewer, liveBytes);
    const loader = join(root, 'tools/lib/explain-review-scene.ts');
    const loaderBytes = await readFile(loader);
    await writeFile(loader, Buffer.concat([loaderBytes, Buffer.from('\n// changed claim loading\n')]));
    await assert.rejects(merge(), /stale review implementation/, 'the claim loader remains part of the fingerprint');
    await writeFile(loader, loaderBytes);
    const raster = join(root, 'tools/lib/explain-raster.ts');
    const rasterBytes = await readFile(raster);
    await writeFile(raster, Buffer.concat([rasterBytes, Buffer.from('\n// changed native rasterization\n')]));
    await assert.rejects(merge(), /stale review implementation/, 'native composite evidence depends on the rasterizer');
    await writeFile(raster, rasterBytes);
    for (const file of ['tools/lib/explain-motion-rules.ts', 'tools/lib/explain-film.ts']) {
      const path = join(root, file), bytes = await readFile(path);
      await writeFile(path, Buffer.concat([bytes, Buffer.from('\nthrow new Error("changed transitive verifier");\n')]));
      assert.equal((await buildInputs(root)).hash, renderingHash, `${file}: page identity stays fixed`);
      await assert.rejects(merge(), /stale review implementation/, `${file}: transitive verification changes expire a receipt`);
      await writeFile(path, bytes);
    }
    assert.equal((await merge()).scenarios, 3);
  } finally { await rm(root, {recursive: true, force: true}); }
});

test('the built catalog supplies exact narrow-opening obligations; receipts cannot invent exclusions or omit wordless results', async () => {
  const root = await mkdtemp(join(tmpdir(), 'rayner-narrow-plan-'));
  try {
    await mkdir(join(root, 'example'));
    const narrowOpenings = [
      {step: 'picture', reviewed: true as const, targets: ['shape'], labels: []},
      {step: 'details', reviewed: false as const, reason: 'detail-step' as const},
    ];
    const scene = {id: 'example', scenarios: [{}], liveReviews: [{settings: {}, states: []}], narrowOpenings: [{settings: {}, steps: narrowOpenings}]};
    const writeCatalog = (s: unknown) => writeFile(join(root, 'evidence.json'), JSON.stringify({version: 2, checked: true, totals: {explainers: 1, scenarios: 1, diagrams: 0, styles: 0, families: 0}, scenes: [{diagrams: 0, styles: [], families: [], ...(s as object)}]}));
    await writeFile(join(root, 'example/describe.json'), JSON.stringify({scenarios: [{values: {}, steps: [{step: 'picture'}, {step: 'details'}]}]}));
    await writeCatalog(scene);
    await assert.rejects(readStoryPlan(root, ['fixture', 'missing']), /complete source scene inventory/);
    const plan = await readStoryPlan(root);
    assert.deepEqual(plan.scenarios, [{scene: 'example', settings: {}, steps: ['picture', 'details'], narrowOpenings}]);
    const parts = receipts(plan.scenarios, 1);
    const rows = parts[0]!.results[0]!.steps;
    rows[0]!.openingAt320 = {reviewed: true, width: 320, height: 568, targets: ['shape'], labels: [], minimumLabelPx: null};
    rows[1]!.openingAt320 = {reviewed: false, reason: 'detail-step'};
    assert.equal(mergeStoryReviews(parts, plan.scenarios, 'catalog', 'code').scenarios, 1);
    rows[1]!.openingAt320 = {reviewed: false, reason: 'no-opening-subject'};
    assert.throws(() => mergeStoryReviews(parts, plan.scenarios, 'catalog', 'code'), /exclusion changed/);
    const broken = structuredClone(scene);
    broken.narrowOpenings[0]!.steps.pop();
    await writeCatalog(broken);
    await assert.rejects(readStoryPlan(root), /exact narrow-opening step inventory/);
    const {liveReviews: removedLive, ...noLiveInventory} = scene;
    await writeCatalog(noLiveInventory);
    await assert.rejects(readStoryPlan(root), /rebuild catalog with an exact live-state inventory/);
    const {narrowOpenings: removed, ...oldCatalog} = scene;
    await writeCatalog(oldCatalog);
    await assert.rejects(readStoryPlan(root), /without a narrow-opening inventory/);
  } finally { await rm(root, {recursive: true, force: true}); }
});

test('scenario sharding preserves every complete case once, source order and deterministic balanced ownership', () => {
  const item = fc.record({count: fc.integer({min: 1, max: 10}), live: fc.boolean(), logs: fc.integer({min: 0, max: 9})});
  fc.assert(fc.property(fc.array(fc.array(item, {minLength: 1, maxLength: 5}), {minLength: 3, maxLength: 16}), fc.integer({min: 1, max: 8}), (scenes, total) => {
    const scenarios: PlannedScenario[] = scenes.flatMap((counts, i) => counts.map(({count, live, logs}, j) => {
      const steps = Array.from({length: count}, (_, k) => `step-${k}`);
      return {scene: `scene-${i}`, settings: {case: String(j), language: 'en'}, steps, narrowOpenings: narrowObligations(steps),
        ...(live ? {live: [steps[0]!], liveStates: Array.from({length: logs}, (_, n) => ({step: steps[0]!, sent: [`event-${n}`]}))} : {})};
    }));
    const before = structuredClone(scenarios);
    const parts = Array.from({length: total}, (_, i) => reviewScenarios(scenarios, {part: i + 1, total}));
    assert.equal(parts.flat().length, scenarios.length);
    assert.deepEqual(new Set(parts.flat()), new Set(scenarios));
    for (const scenario of scenarios) assert.equal(parts.filter(part => part.includes(scenario)).length, 1);
    for (const part of parts) assert.deepEqual(part, scenarios.filter(c => part.includes(c)), 'each owner keeps catalog order');
    const reordered = [...scenarios].reverse().map(c => ({...c, settings: {language: 'en', case: c.settings.case!}}));
    for (let i = 0; i < total; i++) assert.deepEqual(
      reviewScenarios(reordered, {part: i + 1, total}).map(reviewScenarioKey).sort(),
      parts[i]!.map(reviewScenarioKey).sort(), 'ownership ignores catalog and settings insertion order');
    assert.deepEqual(scenarios, before);
    const cost = (items: PlannedScenario[]) => items.reduce((sum, c) => sum + c.steps.length * 3 + (c.live?.length ?? 0) * 12, 0);
    const loads = parts.map(cost), heaviest = Math.max(...scenarios.map(c => cost([c])));
    assert.ok(Math.max(...loads) - Math.min(...loads) <= heaviest);
  }), params(100));
  const scenarios = ['a', 'b', 'c', 'a'].map((scene, i) => ({scene, settings: {case: String(i)}, steps: ['first'], narrowOpenings: narrowObligations(['first'])}));
  assert.deepEqual(reviewScenarios(scenarios, {part: 1, total: 2}), [scenarios[0], scenarios[1]]);
  assert.deepEqual(reviewScenarios(scenarios, {part: 2, total: 2}), [scenarios[2], scenarios[3]]);
  assert.equal(reviewScenarioKey({scene: 's', settings: {z: 'last', A: 'first', a: 'second'}}), '["s",[["A","first"],["a","second"],["z","last"]]]');
  assert.throws(() => reviewScenarios([scenarios[0]!, {...scenarios[0]!}], {part: 1, total: 2}), /duplicate planned scenario/);
  assert.throws(() => reviewScenarios([{...scenarios[0]!, settings: {when: 'b', mode: 'source'}},
    {...scenarios[0]!, settings: {mode: 'source', when: 'b'}}], {part: 1, total: 2}), /duplicate planned scenario/);
  const siblings = Array.from({length: 6}, (_, i) => ({scene: 'heavy', settings: {case: String(i)}, steps: ['first', 'last'], narrowOpenings: narrowObligations(['first', 'last'])}));
  assert.deepEqual(Array.from({length: 6}, (_, i) => reviewScenarios(siblings, {part: i + 1, total: 6}).length), [1, 1, 1, 1, 1, 1]);
});

test('scenario shard merge rejects moved, missing and duplicated sibling cases even with repaired counts', () => {
  const expected: PlannedScenario[] = Array.from({length: 6}, (_, i) => ({scene: 'one-scene', settings: {case: String(i)},
    steps: ['first', 'final'], narrowOpenings: narrowObligations(['first', 'final']), live: ['final'], liveStates: requiredLive(['final'])}));
  const good = receipts(expected, 3);
  assert.equal(mergeStoryReviews(good, expected, 'catalog', 'code').scenarios, 6);
  for (const defect of ['moved', 'missing', 'duplicate'] as const) {
    const parts = structuredClone(good), first = parts[0]!, second = parts[1]!;
    if (defect === 'moved') second.results.push(first.results.shift()!);
    if (defect === 'missing') first.results.pop();
    if (defect === 'duplicate') second.results[0] = structuredClone(first.results[0]!);
    for (const part of parts) {
      part.scenarios = part.results.length; part.stepWidths = part.results.reduce((n, c) => n + c.steps.length, 0);
      part.framedStepWidths = part.results.reduce((n, c) => n + c.framedSteps!.length, 0);
      part.liveStateWidths = part.results.reduce((n, c) => n + c.live!.length, 0);
      part.framedLiveStateWidths = part.results.reduce((n, c) => n + c.framedLive!.length, 0);
    }
    assert.throws(() => mergeStoryReviews(parts, expected, 'catalog', 'code'), /exact scenario inventory/, defect);
  }
});

test('the six-shard campaign retains every scenario and both widths, rejecting missing, duplicate and stale parts', () => {
  const expected: PlannedScenario[] = Array.from({length: 18}, (_, i) => [0, 1, 2].map(c => ({
    scene: `scene-${i}`, settings: {case: String(c)}, steps: ['first', 'final'], narrowOpenings: narrowObligations(['first', 'final']),
  }))).flat();
  const parts = receipts(expected, 6);
  assert.equal(parts.length, 6);
  assert.ok(parts.every(part => part.results.length > 0));
  const merged = mergeStoryReviews(parts, expected, 'catalog', 'code');
  assert.equal(merged.scenarios, 54); assert.equal(merged.stepWidths, 216);
  assert.throws(() => mergeStoryReviews(parts.slice(0, 5), expected, 'catalog', 'code'), /missing story shards/);
  assert.throws(() => mergeStoryReviews([...parts.slice(0, 5), parts[0]!], expected, 'catalog', 'code'), /exact shard inventory/);
  const stale = structuredClone(parts); stale[5]!.catalogHash = 'old';
  assert.throws(() => mergeStoryReviews(stale, expected, 'catalog', 'code'), /stale catalog artifact/);
  const cut = structuredClone(parts); cut[5]!.results[0]!.steps.pop(); cut[5]!.stepWidths--;
  assert.throws(() => mergeStoryReviews(cut, expected, 'catalog', 'code'));
});

test('live states: the built description names the live steps; a receipt must visit each at both widths, with legible labels, and what a press changed legible on a phone', async () => {
  assert.equal(LIVE_MIN_PX, MIN_PX, 'the live-state floor is the check\'s');
  const expected = Array.from({ length: 4 }, (_, i) => ({
    scene: `scene-${i}`, settings: {}, steps: ['first', 'final'], narrowOpenings: narrowObligations(['first', 'final']),
    ...(i % 2 ? { live: ['final'], liveStates: requiredLive(['final']) } : {}),
  }));
  const good = receipts(expected, 2);
  assert.equal(mergeStoryReviews(good, expected, 'catalog', 'code').liveStateWidths, 12);
  const defects: Record<string, (p: ReviewReceipt[]) => void> = {
    'no live review': (p) => { for (const part of p) for (const c of part.results) delete c.live; },
    'same log omitted at both widths and in the frame': p => {
      for (const part of p) for (const c of part.results) {
        c.live = c.live?.filter(s => s.sent.length !== 2);
        c.framedLive = c.framedLive?.filter(s => s.sent.length !== 2);
      }
      for (const part of p) part.framedLiveStateWidths = part.results.reduce((n, c) => n + (c.framedLive?.length ?? 0), 0);
    },
    'a desktop state missing': (p) => { const c = p.flatMap((part) => part.results).find((r) => r.live)!; c.live = c.live!.filter((s) => !(s.width === 1180 && s.sent.length === 2)); },
    'live states where none is live': (p) => { const c = p.flatMap((part) => part.results).find((r) => !r.live)!; c.live = [{ step: 'final', sent: ['push'], width: 390, views: 1, targets: ['x'], labels: 0, minimumLabelPx1280: null }]; },
    'another step': (p) => { const c = p.flatMap((part) => part.results).find((r) => r.live)!; for (const s of c.live!) s.step = 'first'; },
    'a tiny label': (p) => { p.flatMap((part) => part.results).find((r) => r.live)!.live![4]!.minimumLabelPx1280 = 13.5; },
    'what a press changed unreadable on a phone': (p) => { p.flatMap((part) => part.results).find((r) => r.live)!.live![0]!.changedLabelPx = 6.7; },
    'no subject shown': (p) => { p.flatMap((part) => part.results).find((r) => r.live)!.live![0]!.targets = []; },
    'the resting picture as a live state': (p) => { for (const s of p.flatMap((part) => part.results).find((r) => r.live)!.live!) if (s.sent.length === 2) s.sent = []; },
    'a duplicate state': (p) => { for (const s of p.flatMap((part) => part.results).find((r) => r.live)!.live!) if (s.sent.length === 2) s.sent = ['push']; },
  };
  for (const [name, defect] of Object.entries(defects)) {
    const parts = structuredClone(good);
    defect(parts);
    for (const part of parts) part.liveStateWidths = part.results.reduce((n, c) => n + (c.live?.length ?? 0), 0);
    assert.throws(() => mergeStoryReviews(parts, expected, 'catalog', 'code'), { code: 'ERR_ASSERTION' }, name);
  }
  const miscounted = structuredClone(good);
  miscounted[0]!.liveStateWidths! += 1;
  assert.throws(() => mergeStoryReviews(miscounted, expected, 'catalog', 'code'), /live-state count/);

  // Earlier schema-1 descriptions recorded only the last played step for each machine.
  const root = await mkdtemp(join(tmpdir(), 'rayner-live-plan-'));
  try {
    await mkdir(join(root, 'example'));
    const narrowOpenings = [{ step: 'picture', reviewed: false as const, reason: 'no-opening-subject' as const }, { step: 'press', reviewed: false as const, reason: 'no-opening-subject' as const }];
    await writeFile(join(root, 'evidence.json'), JSON.stringify({ version: 2, checked: true, totals: { explainers: 1, scenarios: 2, diagrams: 0, styles: 0, families: 0 },
      scenes: [{ id: 'example', diagrams: 0, styles: [], families: [], scenarios: [{ v: 'a' }, { v: 'b' }], liveReviews: [{settings: {v: 'a'}, states: [{step: 'press', sent: ['UP']}]}, {settings: {v: 'b'}, states: []}], narrowOpenings: [{ settings: { v: 'a' }, steps: narrowOpenings }, { settings: { v: 'b' }, steps: narrowOpenings }] }] }));
    await writeFile(join(root, 'example/describe.json'), JSON.stringify({ scenarios: [
      { values: { v: 'a' }, steps: [{ step: 'picture' }, { step: 'press' }], machines: [{ events: ['UP'], step: 'press' }, { events: ['DOWN'], step: 'press' }] },
      { values: { v: 'b' }, steps: [{ step: 'picture' }, { step: 'press' }], machines: [{ events: ['UP'] }] },
    ] }));
    const plan = await readStoryPlan(root);
    assert.deepEqual(plan.scenarios.map((c) => c.live), [['press'], undefined]);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('shard receipts require framed phone steps and the same sampled live states', () => {
  const expected: PlannedScenario[] = [{ scene: 'live', settings: {}, steps: ['press'], live: ['press'], liveStates: requiredLive(['press']), narrowOpenings: narrowObligations(['press']) }];
  for (const field of ['framedSteps', 'framedLive'] as const) {
    const parts = receipts(expected, 1);
    parts[0]!.results[0]![field] = [];
    if (field === 'framedSteps') parts[0]!.framedStepWidths = 0;
    else parts[0]!.framedLiveStateWidths = 0;
    assert.throws(() => mergeStoryReviews(parts, expected, 'catalog', 'code'), /framed/);
  }
});

test('an exact empty live walk needs no fabricated state rows, and an absent obligation requires a rebuild', () => {
  const expected: PlannedScenario[] = [{scene: 'terminal', settings: {}, steps: ['offer'], live: ['offer'], liveStates: [], narrowOpenings: narrowObligations(['offer'])}];
  const parts = receipts(expected, 1);
  assert.deepEqual(parts[0]!.results[0]!.live, []);
  assert.equal(mergeStoryReviews(parts, expected, 'catalog', 'code').liveStateWidths, 0);
  const missing = structuredClone(expected); delete missing[0]!.liveStates;
  assert.throws(() => mergeStoryReviews(parts, missing, 'catalog', 'code'), /missing exact planned live-state inventory/);
});

test('the story plan reviews every offered or inferred step where a reader can send an event', async () => {
  class Switches extends Scene {
    override state = { on: false };
    override async construct() {
      const spec = { start: { on: true }, events: ['ON'] as const, views: [], next: (s: { on: boolean }) => s.on ? undefined : { on: true } };
      const offered = new Machine(this, spec);
      await this.step('first');
      offered.offer();
      await this.step('second');
      offered.offer();
      await this.step('guided');
      // At the end of this step the reader can send ON from the guided machine's start.
      await new Machine(this, { ...spec, start: { on: false } }).send('ON');
      await this.step('finished');
      offered.offer();
      await this.step('terminal');
      new Machine(this, spec).offer();
    }
  }
  const description = await describeExplainer(Switches, { drawings: false });
  const root = await mkdtemp(join(tmpdir(), 'rayner-offer-plan-'));
  try {
    await mkdir(join(root, 'switches'));
    const steps = ['first', 'second', 'guided', 'finished', 'terminal'].map(step => ({ step, reviewed: false, reason: 'no-opening-subject' }));
    const scene = { id: 'switches', diagrams: 0, styles: [], families: [], scenarios: [{}], liveReviews: [{settings: {}, states: ['first', 'second', 'guided'].map(step => ({step, sent: ['ON']}))}], narrowOpenings: [{ settings: {}, steps }] };
    await writeFile(join(root, 'evidence.json'), JSON.stringify({ version: 2, checked: true, totals: { explainers: 1, scenarios: 1, diagrams: 0, styles: 0, families: 0 }, scenes: [scene] }));
    await writeFile(join(root, 'switches/describe.json'), JSON.stringify(description));
    const plan = await readStoryPlan(root);
    assert.deepEqual(plan.scenarios.map((s) => s.live), [['first', 'second', 'guided']]);
  } finally { await rm(root, { recursive: true, force: true }); }
});
