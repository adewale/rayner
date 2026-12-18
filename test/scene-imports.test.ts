// The collection uses public entry points. Outside tests, only custom artwork
// and the fixture harness use rayner/testing. All imports use relative paths.
//
// One style, relative paths: in the checkout they resolve to the same source for tsc, for Node
// running a test that imports a scene, and for the bundler. The package names ('rayner',
// 'rayner/explain', ...) resolve through the package's self-reference to dist/, a second, built
// copy of the engine; the bundler aliases them back, but Node and tsc do not. The package names are
// what an outside author writes, and pack:smoke, test/consumer and recipes/ write them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve, dirname } from 'node:path';
import ts from 'typescript';

const ROOT = resolve(import.meta.dirname, '..');

/** The entry points, from package.json "exports": each subpath's types file, as the source it is built from. */
function entryPoints(): Map<string, string> {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { exports: Record<string, { types: string }> };
  const out = new Map<string, string>();
  for (const [subpath, target] of Object.entries(pkg.exports)) {
    const source = target.types.replace(/^\.\/dist\//, '').replace(/\.d\.ts$/, '.ts');
    out.set(source, subpath === '.' ? 'rayner' : `rayner/${subpath.slice(2)}`);
  }
  return out;
}
const ENTRY = entryPoints();
// Match the specific import so a valid one cannot excuse a second, broader one.
const fixture = 'scenes/explainers/lib/production.ts';
const harness = new Set(['stage', 'settingsOf', 'EngineFixture']);
const artwork = new Set(['studio', 'measure', 'View']);
function specialistImport(path: string, source: string, pos: number): boolean {
  const allowed = path === fixture ? harness : /^scenes\/explainers\/[^/]+\/scene\.ts$/.test(path) ? artwork : undefined;
  if (!allowed) return false;
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest);
  return file.statements.some(s => {
    if (!ts.isImportDeclaration(s) || s.moduleSpecifier.getStart(file) !== pos || s.importClause?.name) return false;
    const names = s.importClause?.namedBindings;
    return !!names && ts.isNamedImports(names) && names.elements.length > 0 &&
      names.elements.every(n => allowed.has((n.propertyName ?? n.name).text));
  });
}

/**
 * Files that are not scenes and import the player's own modules on purpose. Each says why.
 * catalog.ts lists the collection for the site and the player, and takes the site's home URL
 * from the player so the two cannot disagree.
 */
const EXEMPT: Record<string, readonly string[]> = {
  'scenes/explainers/catalog.ts': ['app/embed-share.ts'],
};

/**
 * A folder's own tests are written like its scene, so an outside author can write them too: a test
 * (model.test.ts, scene.test.ts) imports the folder's files, the collection's and the entry points,
 * and may also use rayner/testing, which is for an author's tests. A folder's fidelity check
 * (fidelity.ts) is this repository's own: test/explain-fidelity.test.ts runs it on the project the
 * command collects, so the rule does not hold it.
 */
const isTest = (file: string) => file.endsWith('.test.ts');
const isRepositoryTest = (file: string) => /(^|\/)fidelity\.ts$/.test(file);

/** Every import a file makes that breaks the rule, as `file: specifier (why)`. */
function violations(file: string, source: string): string[] {
  const out: string[] = [];
  if (isRepositoryTest(file)) return out;
  const { importedFiles } = ts.preProcessFile(source, true, true);
  for (const { fileName: spec, pos } of importedFiles) {
    if (isTest(file) && (spec === 'rayner/testing' || relative(ROOT, resolve(ROOT, dirname(file), spec)) === 'explain/testing.ts')) continue;
    if (spec === 'rayner/testing') {
      out.push(`${file}: ${spec} (author tooling, for tests and tools: a scene is written with rayner, rayner/model, rayner/explain, rayner/drawing, rayner/geo and rayner/extras)`);
      continue;
    }
    if (spec === 'rayner' || spec.startsWith('rayner/')) {
      const path = [...ENTRY].find(([, name]) => name === spec)?.[0];
      out.push(`${file}: ${spec} (use the relative path${path ? ` to ${path}` : ''}, as the rest of the collection does)`);
      continue;
    }
    if (!spec.startsWith('.')) continue; // node: built-ins and other packages
    const target = relative(ROOT, resolve(ROOT, dirname(file), spec));
    if (target.startsWith('scenes/')) continue; // the collection's own files
    if (target === 'explain/testing.ts') {
      if (specialistImport(file, source, pos)) continue;
      out.push(`${file}: ${spec} (${target} is ${ENTRY.get(target)}, author tooling for tests and tools, not scene vocabulary)`);
      continue;
    }
    if (ENTRY.has(target)) continue;
    if (EXEMPT[file]?.includes(target)) continue;
    out.push(`${file}: ${spec} (${target} is not a public entry point: ${[...ENTRY.keys()].join(', ')})`);
  }
  return out;
}

function sceneFiles(dir = join(ROOT, 'scenes')): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sceneFiles(join(dir, e.name)) : /\.(m?[jt]s|tsx)$/.test(e.name) ? [relative(ROOT, join(dir, e.name))] : [],
  );
}

test('the entry points are the documented package exports', () => {
  assert.deepEqual(
    [...ENTRY].sort(),
    [
      ['explain/drawing.ts', 'rayner/drawing'], ['explain/geo.ts', 'rayner/geo'], ['explain/index.ts', 'rayner/explain'],
      ['explain/model.ts', 'rayner/model'], ['explain/testing.ts', 'rayner/testing'], ['extras/index.ts', 'rayner/extras'], ['src/index.ts', 'rayner'],
    ],
  );
});

test('every file under scenes/ imports the library only through its public entry points, by relative path', () => {
  const files = sceneFiles();
  assert.ok(files.length > 50, `found only ${files.length} files under scenes/`);
  const found = files.flatMap((f) => violations(f, readFileSync(join(ROOT, f), 'utf8')));
  assert.deepEqual(found, []);
});

test('the rule rejects an internal module, a package name and a dynamic import, and allows the entry points', () => {
  const file = 'scenes/explainers/example/scene.ts';
  const seeded = [
    "import { emphasises } from '../../../explain/look.ts';",
    "import type { Card } from '../../../explain/panels.ts';",
    "export { lerpColor } from '../../../src/color.ts';",
    "const words = await import('../../../explain/words.ts');",
    "import { Scene } from 'rayner';",
    "import { HOME } from '../../../app/embed-share.ts';",
    "import { traceScene } from '../../../explain/testing.ts';",
    "import { describeExplainer } from 'rayner/testing';",
  ].join('\n');
  const found = violations(file, seeded);
  assert.equal(found.length, 8, found.join('\n'));
  assert.ok(found.some((v) => v.includes('(explain/testing.ts is rayner/testing, author tooling')), 'the testing entry point by path');
  assert.ok(found.some((v) => v.includes(': rayner/testing (author tooling')), 'the testing entry point by name');
  for (const target of ['explain/look.ts', 'explain/panels.ts', 'src/color.ts', 'explain/words.ts', 'app/embed-share.ts'])
    assert.ok(found.some((v) => v.includes(`(${target} is not a public entry point`)), target);
  assert.ok(found.some((v) => v.includes(': rayner (use the relative path to src/index.ts')));
  const allowed = [
    "import { Scene } from '../../../src/index.ts';",
    "import { explain } from '../../../explain/index.ts';",
    "import { refuse } from '../../../explain/model.ts';",
    "import { Diagram } from '../../../explain/drawing.ts';",
    "import { table } from '../../../explain/drawing.ts';",
    "import type { LetteringRequest } from '../../../src/index.ts';",
    "import { renderFrame } from '../../../src/index.ts';",
    "import { GrowFromEdge } from '../../../extras/index.ts';",
    "import { model } from '../lib/model.ts';",
    "import { readFile } from 'node:fs/promises';",
  ].join('\n');
  assert.deepEqual(violations(file, allowed), []);
});

test('a folder’s tests may use rayner/testing and nothing else a scene may not; its fidelity check is the repository’s own', () => {
  const imports = [
    "import { traceScene } from '../../../explain/testing.ts';",
    "import { idsOf } from '../../../test/lib/steps.ts';",
    "import { collectProject } from '../../../tools/lib/explain-project.ts';",
    "import { emphasises } from '../../../explain/look.ts';",
  ].join('\n');
  for (const test of ['model.test.ts', 'scene.test.ts']) {
    const found = violations(`scenes/explainers/example/${test}`, imports);
    assert.equal(found.length, 3, found.join('\n'));
    for (const target of ['test/lib/steps.ts', 'tools/lib/explain-project.ts', 'explain/look.ts'])
      assert.ok(found.some((v) => v.includes(`(${target} is not a public entry point`)), target);
  }
  assert.equal(violations('scenes/explainers/example/answers.ts', imports).length, 4, 'answers.ts is not a test');
  assert.deepEqual(violations('scenes/explainers/example/fidelity.ts', imports), []);
});

test('custom artwork and regression fixtures each use only their part of the public test harness', () => {
  const scene = 'scenes/explainers/x/scene.ts';
  const paint = "import { studio, measure, type View } from '../../../explain/testing.ts';";
  const setup = "import { stage, settingsOf, type EngineFixture } from '../../../explain/testing.ts';";
  assert.deepEqual(violations(scene, paint), []);
  assert.deepEqual(violations(fixture, setup), []);
  assert.equal(violations(scene, setup).length, 1);
  assert.equal(violations(fixture, paint).length, 1);
  assert.equal(violations('scenes/explainers/x/model.ts', paint).length, 1);
  for (const forbidden of [
    "import { studio } from '../../../explain/collection.ts';",
    "import { stage } from '../../../explain/stage.ts';",
    "import { measure, loadProject as read } from '../../../explain/testing.ts';",
    "import * as testing from '../../../explain/testing.ts';",
    "export * from '../../../explain/testing.ts';",
    "const testing = await import('../../../explain/testing.ts');",
  ]) {
    assert.equal(violations(scene, paint + '\n' + forbidden).length, 1, forbidden);
    assert.equal(violations(fixture, setup + '\n' + forbidden).length, 1, forbidden);
  }
});
