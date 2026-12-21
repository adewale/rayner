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
import { build } from 'esbuild';
import type { Plugin } from 'esbuild';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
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
  /** The file name a page loads it by, beside the page: `rayner-runtime-<16 hex>.js`. */
  file: string;
  text: string;
  /** Subresource Integrity for the page's script tag. */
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
      `\nglobalThis[${JSON.stringify(RUNTIME_GLOBAL)}] = Object.freeze({ version: ${JSON.stringify(manifest.version)}, modules: Object.freeze({ ${modules.map((file, i) => `${JSON.stringify(file)}: live(m${i})`).join(', ')} }) });`;
    const result = await build({
      stdin: { contents: entry, resolveDir: ROOT, sourcefile: 'rayner-runtime.js', loader: 'js' },
      absWorkingDir: ROOT, bundle: true, format: 'iife', platform: 'browser', target: 'es2022', write: false, minify: true, metafile: true, logLevel: 'silent', plugins: plugins(),
    });
    const leaked = leakedBuildCode(Object.keys(result.metafile.inputs));
    if (leaked) throw new Error(`Build-time code leaked into the shared runtime: ${leaked}`);
    const text = result.outputFiles[0]!.text;
    const bytes = Buffer.from(text);
    return {
      file: `rayner-runtime-${createHash('sha256').update(bytes).digest('hex').slice(0, 16)}.js`,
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
      // Without the runtime (a page opened from disk, or the file not served) the reader keeps the
      // poster and caption, and the console says which file the player needed.
      const missing = `The shared runtime ${runtime.file} did not load: serve this page over HTTP with that file beside it`;
      b.onLoad({ filter: /.*/, namespace }, (args) => ({
        contents: `const runtime = globalThis[${JSON.stringify(RUNTIME_GLOBAL)}];\nif (!runtime) throw new Error(${JSON.stringify(missing)});\nmodule.exports = runtime.modules[${JSON.stringify(args.path)}];`,
        loader: 'js',
      }));
    },
  };
}
