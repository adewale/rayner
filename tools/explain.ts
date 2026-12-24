#!/usr/bin/env node
import { cp, mkdir, readFile, writeFile, rm, realpath } from 'node:fs/promises';
import { realpathSync, existsSync, watch } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { serve, watchedPage } from './lib/explain-serve.ts';
import { collectProject, defaultScenario, scenePath, sceneSlug } from './lib/explain-project.ts';
import { buildExplainer, buildLoader } from './lib/explain-build.ts';
import { BLANK_FILES, DIAGRAM_STARTER, DIAGRAM_STARTER_FILES, DIAGRAM_STARTER_SNAPSHOTS, MACHINE_STARTER, MACHINE_STARTER_FILES, STARTER, STARTER_FILES, blankStarter, packageImports } from './lib/explain-init.ts';
import { DIAGRAM_PACKAGES, installCommand, missingPackage } from './lib/addons.ts';
import { invocation } from './lib/explain-cli.ts';

// Authoring packages, grouped for installation error messages: the diagram add-on's optional peers,
// then the browser and PNG dependencies the package installs itself.
const GROUPS: readonly (readonly string[])[] = [DIAGRAM_PACKAGES, ['playwright-core'], ['@resvg/resvg-js']];
/** Command-owned output. Runtime warnings and third-party diagnostics are separate from these writers. */
interface CommandIO {
  stdout(text: string): void;
  stderr(text: string): void;
}
/** Invalidate explicit CLI destinations even when collecting their scene will fail. */
async function invalidateReviewOutput(out: string): Promise<void> {
  if (!out.endsWith('.html')) {
    await rm(resolve(out, 'review.json'), { force: true });
    return;
  }
  const artifact = resolve(out), marker = artifact + '.review.json';
  const previous = await readFile(marker, 'utf8').then(text => {
    try { return JSON.parse(text) as Record<string, unknown>; } catch { return undefined; }
  }, (error: NodeJS.ErrnoException) => { if (error.code !== 'ENOENT') throw error; return undefined; });
  // Once its contents are retained, this known success marker must be gone even if a remembered
  // report has become unreadable or changed type. Such a target is not ours to remove blindly.
  await rm(marker, { force: true });
  // A remembered report may only name this artifact and a direct default report. Canonical
  // parents prevent a modified sidecar from following an out/review child symlink elsewhere.
  if (previous?.artifact === artifact && typeof previous.reportFile === 'string') {
    const report = resolve(previous.reportFile), root = resolve('out/review');
    if (basename(report) === 'review.json' && dirname(dirname(report)) === root) {
      const [parent, canonicalRoot] = await Promise.all([realpath(dirname(report)).catch(() => undefined), realpath(root).catch(() => undefined)]);
      if (parent && canonicalRoot && dirname(parent) === canonicalRoot) {
        const recorded = await readFile(report, 'utf8').then(text => {
          try { return JSON.parse(text) as Record<string, unknown>; } catch { return undefined; }
        }, (error: NodeJS.ErrnoException) => { if (error.code !== 'ENOENT') throw error; return undefined; });
        if (recorded?.artifact === artifact && recorded.reportFile === report)
          await rm(report, { force: true });
      }
    }
  }
}

export async function main(args: string[], io: CommandIO): Promise<void> {
  const print = (text: string) => io.stdout(text + '\n');
  const warn = (text: string) => io.stderr(text + '\n');
  const request = invocation(args);
  if (request.command === 'help') {
    print(request.text);
    return;
  }
  if (request.command === 'version') {
    const { manifest } = await import('./lib/roots.ts');
    print(manifest.version);
    return;
  }
  const { command, input, step, flags } = request;
  if (command === 'init') {
    const dir = resolve(input);
    const blank = flags.blank ? blankStarter(flags.question) : undefined;
    await mkdir(dirname(dir), { recursive: true });
    await mkdir(dir, { recursive: false });
    if (blank) {
      for (const file of BLANK_FILES) await writeFile(join(dir, file), blank[file]);
      print(`Created ${join(dir, 'script.md')}, model.ts, model.test.ts and scene.ts beside it: an explainer to write, each part still to write marked TODO:. rayner check ${join(dir, 'scene.ts')} lists them in order: the script's intent header, its Checked against and Grounding lines, the model's oracle test, then the picture`);
      return;
    }
    const [from, files] = flags.machine ? [MACHINE_STARTER, MACHINE_STARTER_FILES] : flags.diagram ? [DIAGRAM_STARTER, DIAGRAM_STARTER_FILES] : [STARTER, STARTER_FILES];
    for (const file of files)
      await writeFile(join(dir, file), packageImports(await readFile(join(from, file), 'utf8')));
    if (flags.diagram) {
      await cp(join(from, DIAGRAM_STARTER_SNAPSHOTS), join(dir, DIAGRAM_STARTER_SNAPSHOTS), { recursive: true });
      print(`Created ${join(dir, 'scene.ts')}, an explainer whose picture is a Mermaid state diagram, with its model, the model's test, script.md and the captured diagram in scene.snapshots/. It passes rayner check as written. Changing the diagram's source needs the diagram add-on: rayner preview ${JSON.stringify(input)} says how to install it.`);
      return;
    }
    print(flags.machine
      ? `Created ${join(dir, 'script.md')}, the intent to write first, and ${join(dir, 'scene.ts')}, a machine explainer: its picture in picture.ts, its model in model.ts (next refuses with a reason), the model's test in model.test.ts, and the review's subjects in scene.review.json`
      : `Created ${dir}. Edit the inputs in model.ts and the steps in scene.ts. Run rayner preview ${JSON.stringify(input)} --watch.`);
    return;
  }
  // Subresource Integrity is on the tag that loads a shared runtime, so it needs one.
  if (flags.integrity && !flags['shared-runtime']) throw new Error('--integrity checks the bytes of a shared runtime: use it with --shared-runtime');
  const preparing = command === 'snapshots' || command === 'preview';
  const collection = { refresh: flags.refresh, write: preparing, capture: preparing, captureLettering: preparing };
  // Explicit destinations identify the previous success before authored code can fail to load.
  if (command === 'review' && flags.out) await invalidateReviewOutput(flags.out);
  // The scene's own types, before it runs: a wrong call reads better as a line than as its picture.
  if (command === 'check' || command === 'review') (await import('./lib/explain-types.ts')).assertTypes(await scenePath(input));
  const project = await collectProject(input, collection);
  const slug = sceneSlug(project);
  const parent = dirname(dirname(project.file));
  if (basename(parent) === 'explainers') {
    const catalog = await readFile(join(parent, 'catalog.ts'), 'utf8').catch(() => null);
    if (catalog && ![...catalog.matchAll(/\bid:\s*['"]([^'"]+)['"]/g)].some(m => m[1] === slug))
      warn(`Catalog warning: ${project.file} is under scenes/explainers but ${slug} is absent from catalog.ts. Add its entry, fidelity evidence, answer checks and generated reference, then run the complete catalog checks and review.`);
  }
  if (command === 'film') {
    const {filmProject} = await import('./lib/explain-film.ts');
    const directory = flags.out ?? resolve('out/films', slug);
    const report = await filmProject(project, directory);
    print(`Filmed ${report.films.length} sequences, ${report.frames} frames. Open ${resolve(directory, 'index.html')}`);
    return;
  }
  if (command === 'review') {
    const { reviewScene } = await import('./lib/explain-review-scene.ts');
    const artifact = flags.out?.endsWith('.html') ? resolve(flags.out) : undefined;
    const directory = artifact ? resolve('out/review', slug) : flags.out ?? resolve('out/review', slug);
    const runtime = flags['shared-runtime'] ? await (await import('./lib/shared-runtime.ts')).sharedRuntime() : undefined;
    const report = await reviewScene(project, directory, flags.subjects, artifact, (line) => warn(line), runtime, flags.integrity);
    if (flags.json) print(JSON.stringify(report, null, 2));
    const phone = report.results.flatMap(s => [...s.steps, ...s.framedSteps]).filter(s => s.width === 390);
    const maximumViews = Math.max(0, ...phone.map(s => s.views));
    const maximumOverlap = Math.max(0, ...phone.map(s => s.maximumTourOverlap));
    const minima = phone.flatMap(s => s.minimumLabelPxWholeStage === null ? [] : [s.minimumLabelPxWholeStage]);
    // Measured in the served page: on Whole picture where the phone offers it, else as each step opens.
    const where = [...new Set(phone.filter(s => s.minimumLabelPxWholeStage !== null).map(s => s.wholeStageMeasuredOn))];
    const smallest = minima.length ? `${Math.min(...minima).toFixed(1)} px (measured, ${where.length === 1 && where[0] === 'opening view' ? 'as each step opens; no step offers Whole picture' : where.length === 1 ? 'on Whole picture' : 'on Whole picture, or as a step opens where it offers none'})` : 'no labels';
    const clipped = phone.reduce((n, s) => n + s.partiallyVisibleLabels.reduce((m, v) => m + v.labels.length, 0), 0);
    const omitted=phone.reduce((n,s)=>n+s.omittedContextLabels.reduce((m,v)=>m+v.labels.length,0),0);
    warn(`Phone: smallest label on the whole picture ${smallest}; ${clipped} partly visible labels; ${omitted} context-label omissions across views; up to ${maximumViews} views per step; greatest tour-view overlap ${Math.round(maximumOverlap * 100)}%. Screenshots: ${resolve(directory)}`);
    (flags.json ? (text: string) => io.stderr(text + '\n') : print)(`Review passed: ${report.scenarios} scenarios, ${report.stepWidths} step/width checks and ${report.framedStepWidths} framed phone steps. Report: ${resolve(directory, 'review.json')}`);
    return;
  }
  if (command === 'snapshots') {
    print(
      JSON.stringify(
        {
          scene: slug,
          scenarios: project.scenarios.length,
          diagrams: Object.keys(project.store).length,
          replayedEdits: project.edits,
        },
        null,
        2,
      ),
    );
    return;
  }
  if (command === 'describe') {
    const { describeExplainer } = await import('../explain/testing.ts');
    const json = JSON.stringify(await describeExplainer(project.Scene, { snapshots: project.store }), null, 2) + '\n';
    if (flags.out) await writeFile(flags.out, json);
    else io.stdout(json);
    return;
  }
  if (command === 'check') {
    const { checkProject } = await import('./lib/explain-check.ts');
    const directory = flags.out ?? resolve('out/checks', slug);
    const report = await checkProject(project, directory);
    if (flags.json) print(JSON.stringify(report, null, 2));
    const scenarios = report.scenarios as {steps: number; script: {notes: string[]}; machines?: {states: number; sampled?: boolean; phoneWarnings?: string[]}[]; legibility: {minLabelPx1280: number | null; minLabelPx390: number | null; minLabelPx390WholeStage: number | null}}[];
    const notes = new Set(scenarios.flatMap(s => s.script.notes));
    for (const note of [...notes].slice(0, 5)) warn(`Editorial note: ${note}`);
    const warnings = scenarios.flatMap(s => (s.machines ?? []).flatMap(m => m.phoneWarnings ?? []));
    for (const warning of [...new Set(warnings)].slice(0, 5)) warn(`Phone warning: ${warning}`);
    const min = (key: keyof typeof scenarios[number]['legibility']) => {
      const sizes = scenarios.flatMap(s => typeof s.legibility[key] === 'number' ? [s.legibility[key]!] : []);
      return sizes.length ? Math.min(...sizes).toFixed(1) + ' px' : 'no labels';
    };
    const {stepLayouts, closeUps, narrowAspect} = await import('../app/embed-closeup.ts');
    let views = 1;
    for (const scenario of project.scenarios) {
      const layouts = await stepLayouts(scenario.Scene), height = 358 * narrowAspect(layouts.values(), 358);
      for (const layout of layouts.values()) views = Math.max(views, closeUps(layout, 358, height).length);
    }
    // A sum over explorations: each scenario's machines, once per step offering controls.
    const states = scenarios.reduce((n, s) => n + (s.machines ?? []).reduce((m, machine) => m + machine.states, 0), 0);
    const explorations = scenarios.reduce((n, s) => n + (s.machines ?? []).length, 0);
    const sampled = scenarios.some(s => s.machines?.some(machine => machine.sampled));
    const tests = (report.model as {passed?: number} | undefined)?.passed ?? 0;
    (flags.json ? (text: string) => io.stderr(text + '\n') : print)(`Check passed: ${scenarios.length} scenarios, ${scenarios.reduce((n,s) => n + s.steps,0)} steps, ${states} checked states${explorations > 1 ? ` over ${explorations} machine explorations` : ''}${sampled ? ' (bounded sample)' : ''}, ${tests} model tests, 0 problems, ${warnings.length} phone warnings. Labels: ${min('minLabelPx1280')} at 1280; phone estimate ${min('minLabelPx390')} in close-ups, ${min('minLabelPx390WholeStage')} if the whole frame were shown without them (review measures the page); up to ${views} views per step. Report: ${resolve(directory, 'report.json')}`);
    return;
  }
  /** The scenario every --scenario id=value chooses, other settings at their defaults. */
  function selectedScenario() {
    const values: Record<string, string> = Object.create(null);
    for (const assignment of flags.scenario ?? []) {
      const at = assignment.indexOf('=');
      values[assignment.slice(0, at)] = assignment.slice(at + 1);
    }
    return defaultScenario(project, values);
  }
  if (command === 'see') {
    const { see, readLink } = await import('./lib/explain-see.ts');
    const link = flags.link ? readLink(slug, flags.link) : undefined;
    print(await see(project, link ? defaultScenario(project, link.settings) : selectedScenario(), link?.step ?? step, flags.out, flags.json, link?.sent));
    return;
  }
  if (command === 'contact-sheet') {
    const { contactSheet } = await import('./lib/explain-shots.ts');
    print(
      await contactSheet(project, flags.out ?? resolve('out/contact-sheets', slug + '.png'), selectedScenario()),
    );
    return;
  }
  const out = flags.out ?? resolve('out/explainers', slug + '.html');
  if (flags.still) {
    if (flags['shared-runtime'] || flags['embed-sizes']) throw new Error('--still writes a page with no runtime and no player: use it without --shared-runtime and --embed-sizes');
    const { buildStillExplainer } = await import('./lib/explain-still.ts');
    const still = await buildStillExplainer(project, out);
    await buildLoader(join(dirname(resolve(out)), 'loader.js'));
    const { gzipBytes, components } = still.receipt as { gzipBytes: number; components: { pictures: number } };
    print(`Built still page ${out} (${Math.round(Buffer.byteLength(still.html) / 1024)} KiB, ${Math.round(gzipBytes / 1024)} KiB gzipped; ${project.scenarios.length} scenarios, ${components.pictures} pictures)`);
    return;
  }
  const runtime = flags['shared-runtime'] ? await (await import('./lib/shared-runtime.ts')).sharedRuntime() : undefined;
  const result = await buildExplainer(project, out, { runtime, integrity: flags.integrity });
  await buildLoader(join(dirname(resolve(out)), 'loader.js'));
  if (flags['embed-sizes']) {
    const {measureEmbed} = await import('./lib/explain-embed-size.ts');
    const {launch} = await import('./lib/browser.ts');
    const server = await serve(dirname(resolve(out)), 0, basename(out));
    let browser: Awaited<ReturnType<typeof launch>> | undefined;
    try {
      browser = await launch('rayner build --embed-sizes');
      await writeFile(resolve(out).replace(/\.html$/, '') + '.embed.json', JSON.stringify(await measureEmbed(browser, server.url, basename(out)), null, 2) + '\n');
    } finally { await browser?.close(); server.close(); }
  }
  print(
    `Built ${out} (${Math.round(Buffer.byteLength(result.html) / 1024)} KiB; ${project.scenarios.length} scenarios)` +
      (runtime ? `, loading ${join(dirname(out), runtime.file)} (${Math.round(runtime.bytes / 1024)} KiB, shared${flags.integrity ? '; with integrity, so serve it from a web server (HTTP or HTTPS), not from disk' : ''})` : ''),
  );
  if (command === 'preview') {
    const watched = flags.watch ? watchedPage(result) : undefined;
    const { url } = await serve(dirname(out), Number(flags.port ?? '5174'), basename(out), watched);
    print(
      `Preview ${url}/ (Ctrl-C to stop; ${watched ? 'reloads on save' : 'rerun after edits, or pass --watch'})`,
    );
    if (watched)
      watchAndRebuild(dirname(project.file), out, async () => {
        const next = await collectProject(input, collection);
        watched.update(await buildExplainer(next, out));
        return `Rebuilt ${slug}: ${next.scenarios.length} scenarios`;
      }, io);
  }
}
/**
 * `preview --watch`: rebuild the page when a source file beside the scene or its script.md changes,
 * and keep serving the last good build on error. One rebuild runs at a time; saves made while it
 * runs mark it dirty, and it runs once more when it ends, however many saves there were.
 */
export function watchAndRebuild(folder: string, out: string, rebuild: () => Promise<string>, io: CommandIO) {
  let rebuilding: 'idle' | 'building' | 'dirty' = 'idle',
    loop: Promise<void> = Promise.resolve(),
    timer: ReturnType<typeof setTimeout> | undefined;
  /** Start a rebuild, or mark the one running dirty; resolves when the page is current. */
  const run = (): Promise<void> => {
    if (rebuilding !== 'idle') {
      rebuilding = 'dirty';
      return loop;
    }
    loop = (async () => {
      do {
        rebuilding = 'building';
        try {
          io.stdout(await rebuild() + '\n');
        } catch (error) {
          io.stderr(`rayner: ${(error as Error).message} (still serving the last good build)\n`);
        }
      } while ((rebuilding as string) === 'dirty');
      rebuilding = 'idle';
    })();
    return loop;
  };
  const watcher = watch(folder, { recursive: true }, (_, name) => {
    // A scene can import recorded JSON. Preview also writes JSON on each build, even inside the watched folder.
    if (!name || /\.snapshots[\\/]/.test(name)) return;
    const data = name.endsWith('.json') && !/\.(snapshots|lettering|headers|receipt|embed|review)\.json$/.test(name);
    if (!data && !/\.(ts|mts|js|mjs)$/.test(name) && basename(name) !== 'script.md') return;
    if (resolve(folder, name) === resolve(out)) return;
    clearTimeout(timer);
    timer = setTimeout(run, 200);
  });
  return { watcher, run };
}
/** The oldest Node major release Rayner runs on (package.json's engines). */
const NODE_MAJOR = 24;
/** Why this Node cannot run Rayner, or undefined when it can. */
export function unsupportedNode(version: string): string | undefined {
  const major = Number(version.split('.')[0]);
  return major >= NODE_MAJOR ? undefined : `rayner: Node ${NODE_MAJOR} or newer is required; this is Node ${version}. Install Node ${NODE_MAJOR}+ (https://nodejs.org) and run the command again.`;
}
/** Run one invocation, returning its status without changing the host process. */
export async function run(args: string[], io: CommandIO, node = process.versions.node): Promise<0 | 1> {
  // Older releases start but fail later, in ways that do not name the cause.
  const unsupported = unsupportedNode(node);
  if (unsupported) {
    io.stderr(unsupported + '\n');
    return 1;
  }
  try {
    await main(args, io);
    return 0;
  } catch (error) {
    // Diagnose an incomplete authoring install with the pinned dependency versions.
    const missing = missingPackage(error);
    const group = missing && GROUPS.find((g) => g.includes(missing));
    const message = missing
      ? `rayner: this command needs ${missing}${group ? `. Install: ${installCommand(group)}` : ''}`
      : `rayner: ${error instanceof Error ? error.message : String(error)}`;
    io.stderr(message + '\n');
    return 1;
  }
}
if (
  process.argv[1] &&
  existsSync(process.argv[1]) &&
  import.meta.url === pathToFileURL(realpathSync(resolve(process.argv[1]))).href
)
  void run(process.argv.slice(2), {
    stdout: text => { process.stdout.write(text); },
    stderr: text => { process.stderr.write(text); },
  }).then(status => { process.exitCode = status; });
