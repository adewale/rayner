// Measure what author code still references after removing unused helpers.
// Run at the repo root with node bench/rethink/surface.mjs. No emitted files.
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { globSync } from 'node:fs';
import { dirname, join } from 'node:path';
import ts from 'typescript';
import { EXPLAINERS } from '../../scenes/explainers/catalog.ts';
import { entryPoints } from '../../tools/lib/entry-points.ts';

const entries = entryPoints();
const files = new Map(Array.from(entries, ([pkg, file]) => [join(process.cwd(), file + '.ts'), pkg]));
const moduleBoundary = {
  name: 'author-imports',
  setup(build) {
    build.onResolve({ filter: /\.ts$/ }, ({ path, importer }) => {
      const pkg = files.get(join(dirname(importer), path));
      if (pkg) return { path: pkg, external: true };
    });
  },
};
const stories = [
  ...EXPLAINERS.map(({ id }) => 'scenes/explainers/' + id + '/scene.ts'),
  ...globSync('scenes/tutorial/*/scene.ts').sort(),
];
const prototype = 'bench/rethink/next-request/scene.ts';
const { outputFiles } = await build({
  entryPoints: [...stories, prototype], bundle: true, format: 'esm', treeShaking: true,
  write: false, platform: 'node', outdir: 'memory', outbase: '.', plugins: [moduleBoundary],
});
const usage = new Map();
for (const file of outputFiles) {
  const path = file.path.slice(join(process.cwd(), 'memory').length + 1).replace(/\.js$/, '.ts');
  const names = new Set();
  function visit(n) {
    if (ts.isImportDeclaration(n)) {
      const pkg = n.moduleSpecifier.text;
      const bindings = n.importClause?.namedBindings;
      if (!entries.has(pkg) || !bindings || !ts.isNamedImports(bindings))
        throw Error('Inspect this import by hand: ' + n.getText());
      for (const binding of bindings.elements) names.add(pkg + '.' + (binding.propertyName ?? binding.name).text);
    }
    if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword)
      throw Error('Inspect dynamic import in ' + path);
    ts.forEachChild(n, visit);
  }
  visit(ts.createSourceFile(path, file.text, ts.ScriptTarget.Latest, true));
  usage.set(path, [...names].sort());
}
if (stories.length !== usage.size - 1 || !usage.has(prototype)) throw Error('Missing output');
const bySize = stories.sort((a, b) => usage.get(a).length - usage.get(b).length);
const union = new Set();
for (const file of bySize) {
  const needed = usage.get(file);
  for (const name of needed) union.add(name);
  console.log([file.split('/').at(-2), needed.length, union.size, ...needed].join('\t'));
}
console.log('Study outside the catalog', usage.get(prototype));
// Link the actual emitted imports against a restricted interface. This checks
// static necessity for this source, not the educational value of each feature.
async function link(names) {
  const byPackage = new Map([...entries.keys()].map(pkg => [pkg, []]));
  for (const id of names) byPackage.get(id.split('.')[0]).push(id.split('.')[1]);
  return build({
    entryPoints: stories.map(path => 'lesson:' + path), bundle: true, format: 'esm', write: false, outdir: 'memory', outbase: '.',
    logLevel: 'silent', plugins: [{
      name: 'restricted',
      setup(b) {
        b.onResolve({ filter: /^lesson:/ }, ({ path }) => ({ path: path.slice(7), namespace: 'lesson' }));
        b.onLoad({ filter: /.*/, namespace: 'lesson' }, ({ path }) => ({
          contents: outputFiles.find(file => file.path.endsWith('/' + path.replace(/\.ts$/, '.js'))).text,
        }));
        b.onResolve({ filter: /^rayner/ }, ({ path }) => ({ path, namespace: 'surface' }));
        b.onLoad({ filter: /.*/, namespace: 'surface' }, ({ path }) => ({
          contents: byPackage.get(path).map(name => 'export const ' + name + ' = 1;').join('\n'),
        }));
      },
    }],
  });
}
await link(union);
const smaller = new Set(union);
smaller.delete('rayner/model.refuse');
await assert.rejects(link(smaller), /No matching export.*refuse/);
console.log('Linked', stories.length, 'lesson modules with', union.size, 'runtime bindings, failed without refuse as expected');
