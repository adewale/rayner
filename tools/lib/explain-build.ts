import { build, transform } from 'esbuild';
import { browserFonts } from './explain-browser-fonts.ts';
import { showsDiagrams, withoutDiagramCode } from './explain-diagram-code.ts';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { firstVisitSize, pageSize } from './page-budget.ts';
import { fromSharedRuntime, leakedBuildCode, RUNTIME_HEADERS, runtimeGuard, writeRuntime } from './shared-runtime.ts';
import type { SharedRuntime } from './shared-runtime.ts';
import { packPageSnapshots } from './page-snapshots.ts';
import { sceneEntry, shippedStore } from './scene-entry.ts';
import { renderFrame } from '../../src/index.ts';
import { chromeFor } from '../../app/embed-strings.ts';
import { htmlEscape, stepWords, stepAudio, groundingDetails, groundingSentence } from '../../explain/internal.ts';
import type { Grounding } from '../../explain/internal.ts';
import { RTL_SCRIPTS, SnapshotSink } from '../../src/internal.ts';
import { ROOT, engineAlias, defaultScenario, hash, scriptEscape, sceneSlug, baseReceipt } from './explain-project.ts';
import type { Project } from './explain-project.ts';
import { letteringReport, useProjectLettering } from './explain-lettering.ts';
import { letteringLicences } from './lettering-validation.ts';
import { playerCss } from '../../app/embed-style.ts';

/**
 * A page whose lettering asks for a right-to-left script sets the direction of
 * each title and caption from its own first letter (UAX #9
 * P2-P3), so an Arabic or Hebrew caption reads and aligns right to left while
 * the player's controls stay as they are. Every other page's style is as it was.
 */
const RTL_CSS = '\nh1,.caption,.caption-ruler,.lede,.lede *,.changes span,.sources p,.steps button span,.steps .line{unicode-bidi:plaintext;text-align:start}\n';
const rightToLeftPage = (project: Project) =>
  !!project.outlineLettering?.request.scripts?.some((script) => RTL_SCRIPTS.includes(script));

/**
 * Build a project's page. By default it is one portable file that carries its runtime. With
 * `runtime`, the page loads that shared runtime from a file beside it (written there too) and
 * carries only its scene code, data and poster; it then works wherever that file is beside it.
 * With `integrity` as well, the tag carries the runtime's Subresource Integrity: the browser refuses
 * a runtime whose bytes differ, and, as browsers refuse SRI on file:// scripts, the page works only
 * from a web server (HTTP or HTTPS), not opened from disk.
 */
export async function buildExplainer(
  project: Project,
  out: string,
  options: { runtime?: SharedRuntime; integrity?: boolean } = {},
): Promise<{ html: string; receipt: Record<string, unknown> }> {
  const { runtime } = options;
  if (options.integrity && !runtime) throw new Error('integrity applies to a page that loads a shared runtime: build it with the shared runtime too');
  const integrity = runtime && options.integrity ? runtime.integrity : undefined;
  const v = defaultScenario(project),
    first = v.trace.steps[0]!;
  // The page's own words follow the scene's language, and so do the picture descriptions where
  // explain/words.ts has words for it; elsewhere they are English, marked lang="en".
  const title = project.Scene.meta?.title ?? sceneSlug(project),
    lang = project.Scene.meta?.lang ?? 'en',
    t = chromeFor(lang);
  await useProjectLettering(project);
  let withAudio=false;
  // Validate every step, including clips after the first sound-bearing step.
  for(const scenario of project.scenarios) for(const step of scenario.trace.steps)
    if(stepAudio(step.meta.audio)) withAudio=true;
  const sink = new SnapshotSink();
  await renderFrame(v.Scene, first.frame1, sink);
  // A page that asked for lettering puts its faces in place before the player shapes anything.
  // Every other page's entry is as it was: it never imports src/lettering.ts.
  const snapshots = shippedStore(project.store);
  const rawSnapshots = JSON.stringify(snapshots);
  const rawCompressed = gzipSync(rawSnapshots, {level: 9});
  const packedCompressed = gzipSync(JSON.stringify(packPageSnapshots(snapshots)), {level: 9});
  const compressed = (packedCompressed.length < rawCompressed.length ? packedCompressed : rawCompressed).toString('base64');
  const zipped = compressed.length + 512 < rawSnapshots.length;
  const payload = zipped ? `await inflateSnapshots(${JSON.stringify(compressed)})` : rawSnapshots;
  const snapshotImport = zipped ? `import{inflateSnapshots}from ${JSON.stringify(join(ROOT, 'app/embed-snapshots.ts'))};` : '';
  const soundImport=withAudio ? `import{mountAudio}from ${JSON.stringify(join(ROOT,'app/embed-audio.ts'))};` : '';
  // The script's intent reaches the bundled scene as it reached the one the build ran.
  const entry = await sceneEntry(project, { target: 'page', snapshots: payload, imports: soundImport + snapshotImport, audio: withAudio, failed: t.failed });
  const bundled = await build({
    stdin: { contents: entry, resolveDir: ROOT, sourcefile: 'explainer-entry.ts', loader: 'ts' },
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    write: false,
    minify: true,
    metafile: true,
    plugins: [
      // With a shared runtime, every library module it holds is the runtime's copy.
      ...(runtime ? [fromSharedRuntime(runtime)] : []),
      {
        name: 'author-scene',
        setup(b) {
          b.onResolve({ filter: /^virtual:author$/ }, () => ({ path: 'author', namespace: 'author' }));
          b.onLoad({ filter: /.*/, namespace: 'author' }, () => ({
            contents: `export { ${project.exportName === 'default' ? 'default' : project.exportName + ' as default'} } from ${JSON.stringify(project.file)};`,
            resolveDir: dirname(project.file),
            loader: 'ts',
          }));
        },
      },
      // The embedded faces as SFNT, and the shaper without its Brotli decoder: the faces a page
      // decodes of its own (lettering cuts and subsets) are SFNT too (sceneEntry).
      browserFonts(),
      // The shared runtime holds the diagram code and the optional lettering for every page.
      ...(runtime || showsDiagrams(project) ? [] : [withoutDiagramCode()]),
      engineAlias(false, !!runtime || !!project.outlineLettering),
    ],
    logLevel: 'silent',
  });
  if (leakedBuildCode(Object.keys(bundled.metafile!.inputs)))
    throw new Error('Build-time diagram renderer leaked into browser artifact');
  // With a shared runtime, a guard between its tag and the page's script shows the failure message
  // when the runtime is not beside the page.
  const guard = runtime ? scriptEscape(runtimeGuard(runtime, t.failed)) : '';
  // Framed (player-tile T4), the page draws only the tile. This runs before the body is
  // laid out, so a frame never shows the padded page first; the CSP pins it by its own hash.
  const framedJs = "if(parent!==window)document.documentElement.dataset.framed=''";
  // The page's style, minified as its script is.
  const js = scriptEscape(bundled.outputFiles[0]!.text),
    css = await minifyCss((await readFile(join(ROOT, 'app/embed.css'), 'utf8')) + (rightToLeftPage(project) ? RTL_CSS : '') +
      (withAudio ? '\n'+await readFile(join(ROOT,'app/embed-audio.css'),'utf8') : '') + playerCss(project.Scene.meta?.player, v.palette));
  const sources = sourcesHtml(project, lang, t.checkedAgainst);
  const licenses = await licenceNotices(project);
  const sri = (value: string) => "'sha256-" + createHash('sha256').update(value).digest('base64') + "'";
  const policy = `default-src 'none'; script-src ${runtime ? `'self' ${sri(guard)} ` : ''}${sri(framedJs)} ${sri(js)}; style-src ${sri(css)}; img-src data:; connect-src 'none'; font-src 'none'; base-uri 'none'; object-src 'none'; frame-ancestors *`;
  const html = `<!doctype html>\n<html lang="${htmlEscape(lang)}"><head><meta charset="utf-8">${policyMeta(policy)}<meta name="viewport" content="width=device-width,initial-scale=1"><title>${htmlEscape(title)}</title><meta name="generator" content="Rayner"><style>${css}</style></head><body><script>${framedJs}</script><main id="content"><div class="layout tile"><section class="player"><h1>${htmlEscape(title)}</h1><div class="stage poster">${sink.svg}</div><p class="caption">${htmlEscape(stepWords(first).caption)}</p>${sources ? `<details class="sources"><summary>${htmlEscape(t.sources)}</summary>${sources}</details>` : ''}</section></div></main><template id="licenses"><pre>${htmlEscape(licenses)}</pre></template>${runtime ? `<script src="${runtime.file}"${integrity ? ` integrity="${integrity}"` : ''}></script><script>${guard}</script>` : ''}<script>${js}</script></body></html>\n`;
  const receipt = {
    ...baseReceipt(project),
    title,
    artifactHash: hash(html),
    scenarios: project.scenarios.map((v) => ({
      settings: v.values,
      steps: v.trace.steps.length,
      duration: v.trace.duration,
    })),
    ...pageSize(html),
    // A shared runtime's page is fetched with that file the first time: together they keep the page budget.
    ...(runtime ? { runtime: { file: runtime.file, id: runtime.id, ...(integrity ? { integrity } : {}), ...firstVisitSize(html, runtime), headers: RUNTIME_HEADERS } } : {}),
    components: {
      scriptBytes: Buffer.byteLength(js), styleBytes: Buffer.byteLength(css), posterBytes: Buffer.byteLength(sink.svg),
      // esbuild's attributed bytes in the minified script, already included in scriptBytes.
      embeddedFaceBytes: Object.values(bundled.metafile!.outputs).flatMap(output => Object.entries(output.inputs))
        .filter(([name]) => name.endsWith('vendor/font-data-sfnt.json')).reduce((n, [, input]) => n + input.bytesInOutput, 0),
    },
    headers: { 'Content-Security-Policy': policy, 'Cache-Control': 'public, max-age=0, must-revalidate' },
    // Only a page that asked for lettering says what it weighs; every other receipt is as it was.
    ...(project.lettering ? { lettering: letteringReport(project.lettering) } : {}),
  };
  out = resolve(out);
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, html);
  if (runtime) await writeRuntime(dirname(out), runtime);
  await writeFile(out + '.receipt.json', JSON.stringify(receipt, null, 2) + '\n');
  // Sidecar deployment recipe: static hosts must apply these as response headers.
  await writeFile(out + '.headers.json', JSON.stringify(receipt.headers, null, 2) + '\n');
  return { html, receipt };
}
/**
 * How the model was checked, then the scene's sources: a short receipt, with the script's full
 * Checked against line (its file names as code) behind a disclosure, then the source links.
 */
export function sourcesHtml(project: Project, lang: string, ungraded: (what: string) => string): string {
  const checked = groundingHtml(project.Scene.meta?.checkedAgainst, project.Scene.meta?.grounding, lang, ungraded);
  const links = (project.Scene.meta?.sources ?? [])
    .map((url) => `<li><a href="${htmlEscape(url)}" target="_blank" rel="noopener">${htmlEscape(url)}</a></li>`)
    .join('');
  return checked + (links ? `<ul>${links}</ul>` : '');
}
/** The licence notices a page carries: Rayner's, its faces' and the shaper's, and any requested face's. */
export async function licenceNotices(project: Project): Promise<string> {
  const notices = await Promise.all(
    ['LICENSE', 'vendor/licenses/Inter-OFL.txt', 'vendor/licenses/JetBrainsMono-OFL.txt', 'vendor/licenses/Noto-OFL.txt', 'vendor/licenses/glyph-MIT.txt'].map((file) =>
      readFile(join(ROOT, file), 'utf8'),
    ),
  );
  // A requested face's notice joins the block unless the block already holds that text.
  return notices.join('\n\n') + (project.outlineLettering
    ? letteringLicences(project.outlineLettering).filter((notice) => !notices.includes(notice)).map((notice) => '\n\n' + notice).join('')
    : '');
}
/**
 * The page's own copy of its Content-Security-Policy, so a host that cannot set headers, and a page
 * opened from disk, still run under it. A <meta> policy cannot carry frame-ancestors (browsers ignore
 * it there and say so), so that directive stays in the header alone.
 */
export function policyMeta(policy: string): string {
  return `<meta http-equiv="Content-Security-Policy" content="${htmlEscape(metaPolicy(policy))}">`;
}
/** The directives of a header policy that a <meta> policy can carry. */
export const metaPolicy = (policy: string) => policy.split(/;\s*/).filter((directive) => !directive.startsWith('frame-ancestors')).join('; ');
/**
 * The page's receipt for how its model was checked, first under Sources: the grade's one sentence
 * (explain/grounding.ts), then the script's Checked against line behind a disclosure, with each
 * backticked name as code. Without a Grounding line the sentence is `ungraded`'s, given the line.
 */
export function groundingHtml(checkedAgainst: string | undefined, grounding: Grounding | undefined, lang: string, ungraded: (what: string) => string): string {
  if (!checkedAgainst && !grounding) return '';
  const code = (text: string) => text.split(/`([^`]+)`/).map((part, i) => (i % 2 ? `<code>${htmlEscape(part)}</code>` : htmlEscape(part))).join('');
  const sentence = grounding ? htmlEscape(groundingSentence(grounding, lang)) : code(ungraded(checkedAgainst!));
  const details = grounding && checkedAgainst
    ? `<details class="grounding-details"><summary>${htmlEscape(groundingDetails(lang))}</summary><p>${code(checkedAgainst)}</p></details>`
    : '';
  return `<p class="grounding"${grounding ? ` data-grade="${grounding.grade}"` : ''}>${sentence}</p>${details}`;
}
/** CSS as the page ships it: esbuild's minifier, with no trailing newline. */
export const minifyCss = async (css: string) => (await transform(css, { loader: 'css', minify: true })).code.trimEnd();
export async function buildLoader(out: string): Promise<void> {
  const result = await build({
    entryPoints: [join(ROOT, 'app/loader.ts')],
    bundle: true,
    format: 'iife',
    globalName: 'RaynerEmbed',
    platform: 'browser',
    target: 'es2022',
    write: false,
    minify: true,
    // The loader ships with the command and reaches the library's words by relative paths.
    plugins: [engineAlias()],
  });
  await mkdir(dirname(resolve(out)), { recursive: true });
  await writeFile(out, result.outputFiles[0]!.text);
}
