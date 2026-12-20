import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFile, readFile, mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { buildInputs } from '../tools/lib/build-inputs.ts';
import { reviewCodeHash } from '../tools/lib/explain-review-plan.ts';
import { fc, params } from './lib/pbt.ts';

test('artifact identity changes for reader, builder, dependency and notice edits, but not docs or outputs', async () => {
  const root = await mkdtemp(join(tmpdir(), 'rayner-inputs-'));
  const inputs = ['app/embed.css', 'app/embed.ts', 'tools/lib/explain-build.ts', 'src/fonts.ts', 'explain/stage.ts', 'integrations/capture.ts', 'vendor/licenses/font.txt', 'package.json', 'package-lock.json', 'LICENSE'];
  try {
    for (const directory of ['src', 'explain', 'integrations', 'app', 'tools/lib', 'tools/repo', 'vendor/licenses', 'docs', 'out', 'scenes/explainers']) await mkdir(join(root, directory), { recursive: true });
    for (const name of inputs) await writeFile(join(root, name), 'original');
    const original = await buildInputs(root);
    await writeFile(join(root, 'docs/README.md'), 'documentation only');
    await writeFile(join(root, 'out/page.html'), 'generated output');
    assert.equal((await buildInputs(root)).hash, original.hash);
    for (const name of inputs) {
      try {
        await writeFile(join(root, name), 'changed');
        assert.notEqual((await buildInputs(root)).hash, original.hash, `${name} must invalidate a built artifact`);
      } finally { await writeFile(join(root, name), 'original'); }
    }
    await fc.assert(fc.asyncProperty(fc.constantFrom(...inputs), fc.string({ minLength: 1, maxLength: 40 }), async (name, edit) => {
      try {
        await writeFile(join(root, name), 'original\n' + edit);
        assert.notEqual((await buildInputs(root)).hash, original.hash, `${name} must invalidate a built artifact`);
      } finally { await writeFile(join(root, name), 'original'); }
    }), params(40));
    for (const name of ['tools/lib/explain-story-review.ts', 'tools/repo/bench.ts', 'tools/repo/prepare-release.ts']) {
      await writeFile(join(root, name), 'review or maintenance only');
      assert.equal((await buildInputs(root)).hash, original.hash, name + ' must not rebuild pages');
    }
    await writeFile(join(root, 'tools/lib/new-builder.ts'), 'export const value = 1;');
    await writeFile(join(root, 'tools/lib/explain-build.ts'), "import './new-builder.ts';");
    const withHelper = (await buildInputs(root)).hash;
    await writeFile(join(root, 'tools/lib/new-builder.ts'), 'export const value = 2;');
    assert.notEqual((await buildInputs(root)).hash, withHelper, 'new transitive producer dependencies count automatically');
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('live obligation producers bind the build while paint and acceptance changes bind only review', async () => {
  const root = await mkdtemp(join(tmpdir(), 'rayner-live-plan-inputs-'));
  const producer = 'tools/lib/explain-live-plan.ts', inventory = 'tools/lib/explain-picture-inventory.ts';
  const reviewers = ['tools/lib/explain-reader-shell.ts', 'tools/lib/explain-story-review.ts', 'tools/lib/explain-review-plan.ts'];
  try {
    // Use actual source import edges; missing optional renderer/engine files need not execute
    // merely to establish these producer and reviewer fingerprint boundaries.
    for (const file of ['package.json', 'LICENSE', producer, inventory, ...reviewers,
      'tools/repo/explain-review.ts', 'tools/repo/explain-review-merge.ts']) {
      await mkdir(dirname(join(root, file)), {recursive: true});
      await copyFile(new URL('../' + file, import.meta.url), join(root, file));
    }
    const built = await buildInputs(root), reviewed = await reviewCodeHash(root, built.hash);
    assert.ok(built.inputs.some(f => f.file === producer), 'the actual live planner is a producer root');
    assert.ok(built.inputs.some(f => f.file === inventory), 'the actual planner imports its picture inventory');
    for (const file of reviewers) assert.ok(!built.inputs.some(f => f.file === file), `${file} is review-only`);
    const edits = [
      {file: producer, change: (source: string) => source.replace('LIVE_STATES = 6', 'LIVE_STATES = 7')},
      {file: inventory, change: (source: string) => source.replace('if (seen.has(key)) continue;', 'if (false && seen.has(key)) continue;')},
    ];
    for (const {file, change} of edits) {
      const path = join(root, file), original = await readFile(path, 'utf8'), changed = change(original);
      assert.notEqual(changed, original, `${file}: the semantic mutation actually applies`);
      try {
        await writeFile(path, changed);
        const next = await buildInputs(root);
        assert.notEqual(next.hash, built.hash, `${file}: changed obligations require a fresh build`);
        assert.notEqual(await reviewCodeHash(root, next.hash), reviewed, `${file}: changed obligations require fresh review`);
      } finally { await writeFile(path, original); }
    }
    for (const file of reviewers) {
      const path = join(root, file), original = await readFile(path, 'utf8');
      try {
        await writeFile(path, original + '\nthrow new Error("deliberately changed paint or acceptance");\n');
        assert.equal((await buildInputs(root)).hash, built.hash, `${file}: unchanged produced obligations reuse the build`);
        assert.notEqual(await reviewCodeHash(root, built.hash), reviewed, `${file}: changed review cannot reuse its receipt`);
      } finally { await writeFile(path, original); }
    }
    const path = join(root, producer), original = await readFile(path, 'utf8');
    await writeFile(path, original + "\nimport './new-live-plan-helper.ts';\n");
    const helper = join(root, 'tools/lib/new-live-plan-helper.ts');
    await writeFile(helper, 'export const policy = 1;');
    const withHelper = await buildInputs(root);
    assert.ok(withHelper.inputs.some(f => f.file === 'tools/lib/new-live-plan-helper.ts'));
    await writeFile(helper, 'export const policy = 2;');
    assert.notEqual((await buildInputs(root)).hash, withHelper.hash, 'new transitive obligation producers bind automatically');
  } finally { await rm(root, {recursive: true, force: true}); }
});

test('the command line loads the TypeScript compiler only when a fingerprint parses imports', async () => {
  const { execFileSync } = await import('node:child_process');
  // Every command imports these modules; only buildInputs() needs the compiler.
  const probe = `import { registerHooks } from 'node:module';
let loaded = 0;
registerHooks({ resolve(spec, context, next) { if (spec === 'typescript') loaded++; return next(spec, context); } });
await import('./tools/explain.ts');
const before = loaded;
const { buildInputs } = await import('./tools/lib/build-inputs.ts');
await buildInputs('.');
console.log(JSON.stringify([before, loaded > 0]));`;
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', probe], { cwd: join(import.meta.dirname, '..'), encoding: 'utf8' });
  assert.deepEqual(JSON.parse(out), [0, true]);
});
