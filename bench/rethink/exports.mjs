// Run from the repository root with Node 24. No dist/ files or build needed.
import { globSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import ts from 'typescript';
import { EXPLAINERS } from '../../scenes/explainers/catalog.ts';
import { entryPoints } from '../../tools/lib/entry-points.ts';

const entries = new Map(), rows = new Map();
for (const [pkg, path] of entryPoints()) {
  const file = path + '.ts';
  entries.set(file, pkg);
  entries.set(pkg, pkg);
  for (const name of Object.keys(await import('../../' + file)).sort())
    rows.set(pkg + '.' + name, new Map());
}

const parsed = new Map(), liveFiles = new Set();
function imports(file) {
  if (parsed.has(file)) return parsed.get(file);
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const edges = [], names = new Set(), namespaces = new Map();
  function edge(spec, bindings) {
    const path = spec.startsWith('.') ? join(dirname(file), spec) : spec;
    const pkg = entries.get(path);
    if (!pkg) {
      if (spec.startsWith('.') && path.endsWith('.ts')) edges.push(path);
      return;
    }
    if (!bindings) return;
    if (ts.isNamespaceImport(bindings) || ts.isIdentifier(bindings)) {
      namespaces.set((bindings.name ?? bindings).text, pkg);
      return;
    }
    if (ts.isPropertyAccessExpression(bindings)) names.add(pkg + '.' + bindings.name.text);
    else for (const el of bindings.elements) if (!el.isTypeOnly)
      names.add(pkg + '.' + (el.propertyName ?? el.name).text);
  }
  function visit(n) {
    if (ts.isImportDeclaration(n) && source.text.slice(n.getFullStart(), n.getStart()).includes('@ts-expect-error')) return;
    if (ts.isImportDeclaration(n) && !n.importClause?.isTypeOnly)
      edge(n.moduleSpecifier.text, n.importClause?.namedBindings);
    if (ts.isExportDeclaration(n) && !n.isTypeOnly && n.moduleSpecifier)
      edge(n.moduleSpecifier.text, n.exportClause);
    if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && ts.isStringLiteral(n.arguments[0])) {
      let outer = n.parent;
      while (ts.isAwaitExpression(outer) || ts.isParenthesizedExpression(outer)) outer = outer.parent;
      edge(n.arguments[0].text, ts.isVariableDeclaration(outer) ? outer.name : ts.isPropertyAccessExpression(outer) ? outer : null);
    }
    if (ts.isPropertyAccessExpression(n) && ts.isIdentifier(n.expression) && namespaces.has(n.expression.text))
      names.add(namespaces.get(n.expression.text) + '.' + n.name.text);
    ts.forEachChild(n, visit);
  }
  visit(source);
  parsed.set(file, { edges, names });
  return { edges, names };
}

function count(group, files, within) {
  const pending = new Set(files);
  for (const file of pending) {
    const { edges, names } = imports(file);
    for (const name of names) {
      const row = rows.get(name);
      if (!row) throw Error('Unknown binding ' + name + ' in ' + file);
      if (!row.has(group)) row.set(group, new Set());
      row.get(group).add(within ? files[0].split('/').at(-2) : file);
    }
    if (within) {
      liveFiles.add(file);
      for (const edge of edges) if (edge.startsWith(within)) pending.add(edge);
    }
  }
}

const lessons = new Set();
for (const { group, id } of EXPLAINERS) {
  const dir = 'scenes/explainers/' + id;
  lessons.add(dir);
  count(group, [dir + '/scene.ts'], 'scenes/');
}
for (const file of globSync('scenes/tutorial/*/scene.ts')) {
  lessons.add(dirname(file));
  count('tutorial', [file], 'scenes/');
}
count('recipe', globSync('recipes/**/*.ts').filter(f => !f.endsWith('.test.ts')));
count('player', globSync('app/*.ts'));
count('command', ['tools/explain.ts', ...globSync('tools/lib/**/*.ts')]);
count('integration', globSync('integrations/**/*.ts'));
count('engine', globSync('{src,explain,extras}/*.ts'));
count('evidence', globSync('{recipes,scenes}/**/*.ts').filter(f =>
  (lessons.has(f.split('/').slice(0, 3).join('/')) || f.startsWith('recipes/')) &&
  /\.test\.ts$|\/fidelity\.ts$|\/oracle\//.test(f)));
count('tests', globSync(['test/*.test.ts', 'test/browser/*.ts', 'test/lib/**/*.ts', 'scenes/explainers/lib/**/*.ts'])
  .filter(f => !liveFiles.has(f) && !f.endsWith('/production.ts')));
count('consumer', globSync('test/consumer/**/*.ts'));

const groups = ['topic', 'toolchain', 'tutorial', 'recipe', 'player', 'command', 'integration', 'engine', 'evidence', 'tests', 'consumer'];
const sum = (row, keys) => keys.reduce((n, k) => n + (row.get(k)?.size ?? 0), 0);
console.log(rows.size, 'runtime exports across', entryPoints().size, 'entries');
for (const [i, key] of groups.entries()) {
  const keys = groups.slice(0, i + 1);
  const used = [...rows].filter(([, row]) => sum(row, keys));
  const extra = used.filter(([, row]) => !sum(row, keys.slice(0, i)));
  console.log(key, [...rows.values()].filter(row => row.has(key)).length, 'cumulative', used.length,
    'added', extra.length, extra.map(([name]) => name.split('.').at(-1)).join(' '));
}
const readers = groups.slice(0, 3);
for (const n of [1, 2, 3, 5, 10, lessons.size / 2, lessons.size]) {
  const frequent = [...rows].filter(([, row]) => sum(row, readers) >= n);
  console.log('at least', n, 'lesson(s)', frequent.length, n >= lessons.size / 2 ? frequent.map(([name]) => name).join(' ') : '');
}
for (const [pkg] of entryPoints()) {
  const entry = [...rows].filter(([name]) => name.startsWith(pkg + '.'));
  console.log(pkg, entry.length, 'exports,', entry.filter(([, row]) => sum(row, readers)).length, 'in lessons');
}
console.log(['entry.name', ...groups, 'lesson ids for 1-3 users'].join('\t'));
for (const [name, row] of rows) {
  const ids = readers.flatMap(k => [...(row.get(k) ?? [])]);
  console.log([name, ...groups.map(k => row.get(k)?.size ?? 0), ids.length <= 3 ? ids.join(', ') : ''].join('\t'));
}
