// The shared runtime: the engine, helpers, player and embedded faces that every page
// otherwise carries, built once as one content-addressed script. A page built with it
// (`rayner build --shared-runtime`, and the collection build) loads that file before its
// own inline script and keeps only its scene code, data and poster. Pages built from one
// Rayner version name the same file, so a browser fetches it once for a whole site.
//
// The runtime exposes every engine module it bundles on one global, by its path in the
// package ('src/index.ts'); the page's bundle answers each import of such a module with
// that object, so a page and its runtime share one copy of every class and every piece of
// module state. A library module the runtime does not hold stays in the page, its only copy.
//
// The runtime declares its id, the hash its file is named by, and the page checks it: a page
// runs only beside the runtime it was built with. By default there is no Subresource Integrity,
// because a browser refuses SRI on a file:// script, and the page and its runtime opened from a
// folder on disk start as a portable page does. A page built with `integrity` carries SRI as
// well: the browser then refuses a runtime whose bytes differ, and the page works only from a web
// server (HTTP or HTTPS), not opened from disk.
import { build } from 'esbuild';
import type { Plugin } from 'esbuild';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { browserFonts } from './explain-browser-fonts.ts';
import { engineAlias } from './explain-project.ts';
import { entryPoints } from './entry-points.ts';
import { relativePosix } from './hash.ts';
import { ROOT, manifest } from './roots.ts';

/** Whether a file name is a shared runtime's. */
export const isRuntimeFile = (name: string) => /^rayner-runtime-[0-9a-f]{16}\.js$/.test(name);

/** How a host serves the runtime: its name changes with its bytes, so it can be cached for good. */
export const RUNTIME_HEADERS = { 'Cache-Control': 'public, max-age=31536000, immutable' } as const;

/** The global the runtime sets and the page reads: one per document, so a fixed name. */
export const RUNTIME_GLOBAL = '__raynerRuntime';

export interface SharedRuntime {
  /** The file name a page loads it by, beside the page: `rayner-runtime-<id>.js`. */
  file: string;
  /** 16 hex digits of the SHA-256 of its text before the id was written in: the runtime declares it, and the page checks it. */
  id: string;
  text: string;
  /** Subresource Integrity for its bytes, for a page built with `integrity` (served by a web server, HTTP or HTTPS, not opened from disk). */
  integrity: string;
  bytes: number;
  gzipBytes: number;
  /** The package paths of the modules it exposes ('src/index.ts'). */
  modules: ReadonlySet<string>;
}

/** Library modules a page may import: under these folders of the package. */
const LIBRARY = /^(?:src|explain|extras|app)\/.+\.(?:ts|js)$/;

/** The roots the runtime is built from: every public entry point, the internal ones the page entry uses, and the player. */
function roots(): string[] {
  return [
    ...[...entryPoints().values()].map((module) => module + '.ts'),
    'src/internal.ts', 'explain/internal.ts',
    'app/embed.ts', 'app/embed-audio.ts', 'app/embed-snapshots.ts',
  ];
}

const plugins = () => [browserFonts(), engineAlias(false, true)];

/** Build-time code that must never reach a reader's browser. */
export function leakedBuildCode(inputs: readonly string[]): string | undefined {
  return inputs.find((p) => p.includes('node_modules/agentic-mermaid') || p.includes('integrations/agentic-mermaid/') || p.includes('vendor/glyph-math.js') || p.includes('tools/lettering'));
}

/** Where the runtime's id goes, written in once its text is known: as long as the id, so the text keeps its length. */
const ID_PLACEHOLDER = 'r'.repeat(16);

/** The runtime this page was built with, or undefined: a page reads only that runtime. */
const runtimeCheck = (runtime: SharedRuntime) =>
  `globalThis[${JSON.stringify(RUNTIME_GLOBAL)}]?.id === ${JSON.stringify(runtime.id)} ? globalThis[${JSON.stringify(RUNTIME_GLOBAL)}] : undefined`;

/**
 * The inline script a page runs between its runtime's tag and its own script. Without its runtime
 * (the file not served beside it, or another one there), the reader sees the page's failure
 * message under the poster, as when a portable page fails to start, and the console names the file.
 */
export function runtimeGuard(runtime: SharedRuntime, failed: string): string {
  return `if(!(${runtimeCheck(runtime)})){console.error(${JSON.stringify(missingMessage(runtime))});const p=document.createElement('p');p.setAttribute('role','alert');p.textContent=${JSON.stringify(failed)};document.getElementById('content').append(p)}`;
}
const missingMessage = (runtime: SharedRuntime) => `The shared runtime ${runtime.file} did not load: put that file beside this page`;

/**
 * Write the runtime beside a page, with its header recipe (`<file>.headers.json`, as each page has
 * one), and remove any other runtime in that folder that no page there loads any more.
 */
export async function writeRuntime(dir: string, runtime: SharedRuntime): Promise<void> {
  await writeFile(join(dir, runtime.file), runtime.text);
  await writeFile(join(dir, runtime.file + '.headers.json'), JSON.stringify(RUNTIME_HEADERS, null, 2) + '\n');
  const names = await readdir(dir);
  const others = names.filter((name) => isRuntimeFile(name) && name !== runtime.file);
  if (!others.length) return;
  const pages = await Promise.all(names.filter((name) => name.endsWith('.html')).map((name) => readFile(join(dir, name), 'utf8').catch(() => '')));
  for (const other of others)
    if (!pages.some((html) => html.includes(`<script src="${other}"`)))
      for (const name of [other, other + '.headers.json']) await rm(join(dir, name), { force: true });
}

let built: Promise<SharedRuntime> | undefined;
/** The runtime for this checkout or installed package, built once per process. */
export function sharedRuntime(): Promise<SharedRuntime> {
  return built ??= (async () => {
    // First, which library modules the roots reach.
    const graph = await build({
      stdin: { contents: roots().map((file, i) => `export * as r${i} from ${JSON.stringify(join(ROOT, file))};`).join('\n'), resolveDir: ROOT, sourcefile: 'runtime-roots.ts', loader: 'ts' },
      absWorkingDir: ROOT, bundle: true, format: 'esm', platform: 'browser', target: 'es2022', write: false, metafile: true, logLevel: 'silent', plugins: plugins(),
    });
    const modules = Object.keys(graph.metafile.inputs).filter((p) => LIBRARY.test(p)).sort();
    // Then the runtime: each module's namespace, behind getters so its bindings stay live, with
    // __esModule so a page's default imports read the module's own default export.
    const entry = modules.map((file, i) => `import * as m${i} from ${JSON.stringify(join(ROOT, file))};`).join('\n') +
      `\nconst live = (ns) => { const o = { __esModule: true }; for (const k of Object.keys(ns)) Object.defineProperty(o, k, { get: () => ns[k], enumerable: true }); return Object.freeze(o); };` +
      `\nglobalThis[${JSON.stringify(RUNTIME_GLOBAL)}] = Object.freeze({ id: ${JSON.stringify(ID_PLACEHOLDER)}, version: ${JSON.stringify(manifest.version)}, modules: Object.freeze({ ${modules.map((file, i) => `${JSON.stringify(file)}: live(m${i})`).join(', ')} }) });`;
    const result = await build({
      stdin: { contents: entry, resolveDir: ROOT, sourcefile: 'rayner-runtime.js', loader: 'js' },
      absWorkingDir: ROOT, bundle: true, format: 'iife', platform: 'browser', target: 'es2022', write: false, minify: true, metafile: true, logLevel: 'silent', plugins: plugins(),
    });
    const leaked = leakedBuildCode(Object.keys(result.metafile.inputs));
    if (leaked) throw new Error(`Build-time code leaked into the shared runtime: ${leaked}`);
    const bundled = result.outputFiles[0]!.text;
    if (bundled.split(ID_PLACEHOLDER).length !== 2) throw new Error('The shared runtime must hold its id placeholder exactly once');
    const id = createHash('sha256').update(bundled).digest('hex').slice(0, 16);
    const text = bundled.replace(ID_PLACEHOLDER, id);
    const bytes = Buffer.from(text);
    return {
      file: `rayner-runtime-${id}.js`,
      id,
      text,
      integrity: 'sha384-' + createHash('sha384').update(bytes).digest('base64'),
      bytes: bytes.byteLength,
      gzipBytes: gzipSync(bytes).byteLength,
      modules: new Set(modules),
    };
  })();
}

/**
 * The page-build plugin that answers each import of a module the runtime holds with the runtime's
 * copy. Registered before the others: it resolves each import as they would, and a module the
 * runtime holds becomes a CommonJS stand-in in its own namespace (outside the package, so its
 * `"type": "module"` does not make the stand-in an ES module), whose own imports are never followed.
 */
export function fromSharedRuntime(runtime: SharedRuntime): Plugin {
  const namespace = 'rayner-shared-runtime';
  return {
    name: 'shared-runtime',
    setup(b) {
      b.onResolve({ filter: /.*/ }, async (args) => {
        if (args.pluginData === namespace || args.namespace === namespace) return undefined;
        const resolved = await b.resolve(args.path, { kind: args.kind, importer: args.importer, namespace: args.namespace, resolveDir: args.resolveDir, pluginData: namespace });
        if (resolved.errors.length || resolved.external || resolved.namespace !== 'file') return resolved.errors.length ? undefined : resolved;
        const module = relativePosix(ROOT, resolved.path);
        return runtime.modules.has(module) ? { path: module, namespace } : resolved;
      });
      // Without its runtime the page's script stops here; the guard before it (runtimeGuard)
      // has already shown the reader the failure message.
      b.onLoad({ filter: /.*/, namespace }, (args) => ({
        contents: `const runtime = ${runtimeCheck(runtime)};\nif (!runtime) throw new Error(${JSON.stringify(missingMessage(runtime))});\nmodule.exports = runtime.modules[${JSON.stringify(args.path)}];`,
        loader: 'js',
      }));
    },
  };
}
