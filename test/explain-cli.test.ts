import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, readdir, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { build } from 'esbuild';
import { traceScene } from '../explain/testing.ts';
import { collectProject, defaultScenario, ROOT } from '../tools/lib/explain-project.ts';
import { TEST_SCENES } from './lib/scene-inventory.ts';
import { seeStep, seeText } from '../tools/lib/explain-see.ts';
import { describeExplainer } from '../explain/testing.ts';
import { describeScenario } from '../explain/describe.ts';
import type { ScenarioDescription } from '../explain/testing.ts';
import { assertCommandHelp, assertPinnedCommandInputs, captureCommand } from './lib/cli-contract.ts';
import { run, unsupportedNode, watchAndRebuild } from '../tools/explain.ts';

/** The error a child process failed with, or undefined when it succeeded. */
const failure = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    return error as { status: number; stderr: Buffer };
  }
};

const sourceCommand = captureCommand(run);
test('CLI gives command help and actionable usage errors before loading a scene', async () => {
  await assertCommandHelp(sourceCommand);
});
test('CLI consumes pinned assets without capture, rewrites or pruning', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'rayner-pinned-inputs-'));
  try { await assertPinnedCommandInputs(sourceCommand, folder); }
  finally { await rm(folder, { recursive: true, force: true }); }
});

test('CLI output and status belong to each invocation, including concurrent success and failure', async () => {
  const exitCode = process.exitCode;
  const [version, missing] = await Promise.all([sourceCommand(['version']), sourceCommand(['build'])]);
  assert.deepEqual(version, { status: 0, stdout: JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8')).version + '\n', stderr: '' });
  assert.equal(missing.status, 1);
  assert.equal(missing.stdout, '');
  assert.match(missing.stderr, /^rayner: rayner build needs a scene file or directory\nUsage:/);
  assert.equal(process.exitCode, exitCode, 'a command returns its status without changing its host');
});

// The gates `rayner check` runs, each with a seeded defect, are in explain-gates.test.ts.
test('a local explainer absent from its catalog warns before reporting individual checks as complete', async()=>{
  const dir=await mkdtemp(join(tmpdir(),'rayner-admission-'));
  try {
    const collection=join(dir,'scenes','explainers'), scene=join(collection,'uncatalogued');
    await mkdir(scene,{recursive:true});
    await writeFile(join(collection,'catalog.ts'), `export const entries=[{id:'another'}];`);
    await writeFile(join(scene,'scene.ts'), `import{Scene,Text}from'rayner';export default class Local extends Scene{async construct(){await this.step('one',{caption:'A visible label.'});this.add(new Text('Visible'));await this.wait(.1);}}`);
    const run=()=>spawnSync(process.execPath,[join(ROOT,'tools/explain.ts'),'describe',scene],{encoding:'utf8'});
    const missing=run();assert.equal(missing.status,0,missing.stderr);assert.match(missing.stderr,/Catalog warning: .*uncatalogued.*absent from catalog.ts/);
    await writeFile(join(collection,'catalog.ts'),`export const entries=[{id:'uncatalogued'}];`);
    const admitted=run();assert.equal(admitted.status,0,admitted.stderr);assert.doesNotMatch(admitted.stderr,/Catalog warning/);
  } finally {await rm(dir,{recursive:true,force:true});}
});
test('external source and compiled ESM scenes share the CLI engine; source hashes ignore checkout paths', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'rayner-command-'));
  try {
    const source = `import{Scene,Text,FadeIn}from'rayner';import{stage}from'rayner/testing';export default class Author extends Scene{static meta={id:'author',title:'External author'};async construct(){const s=stage(this);await this.step('one',{caption:'A real native scene.'});await this.play(new FadeIn(new Text('hello',{color:s.look.ink})));this.state.answer=42;}}`;
    const a = join(folder, 'a', 'scene.ts'),
      b = join(folder, 'b', 'scene.ts');
    await mkdir(join(folder, 'a'));
    await mkdir(join(folder, 'b'));
    await writeFile(a, source);
    await writeFile(b, source);
    const first = await collectProject(a, { write: false }),
      second = await collectProject(b, { write: false });
    assert.equal(first.sourceHash, second.sourceHash);
    const compiled = join(folder, 'compiled.js');
    await build({
      entryPoints: [a],
      bundle: false,
      format: 'esm',
      platform: 'neutral',
      outfile: compiled,
      logLevel: 'silent',
    });
    const loaded = await collectProject(compiled, { write: false });
    assert.deepEqual(await traceScene(loaded.Scene), await traceScene(first.Scene));
    const cli = join(ROOT, 'tools/explain.ts');
    const output = execFileSync(
      process.execPath,
      [cli, 'build', compiled, '--out', join(folder, 'page.html')],
      { encoding: 'utf8' },
    );
    assert.match(output, /Built/);
    const html = await readFile(join(folder, 'page.html'), 'utf8');
    assert.match(html, /External author/);
    // The notices every built page carries: the MIT licence (Lantern's and the fork's) and the fonts' OFL.
    assert.match(html, /Copyright \(c\) 2026 Ivar Vong/);
    assert.match(html, /SIL OPEN FONT LICENSE/);
    const refused = failure(() => execFileSync(process.execPath, [cli, 'not-a-command', a], { stdio: 'pipe' }));
    assert.equal(refused?.status, 1, 'an unknown command must exit 1');
    // Node 24.0 emits its type-stripping warning before the source CLI runs.
    // Require the CLI's own error line without assuming it owns all of stderr.
    assert.match(String(refused?.stderr), /^rayner: "not-a-command" is not a command/m);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test('`rayner --version` and `rayner version` print the version; the word as an option value does not', async () => {
  const { version } = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8'));
  for (const args of [['--version'], ['version']])
    assert.equal((await sourceCommand(args)).stdout.trim(), version, args.join(' '));
  const scene = join(ROOT, 'scenes/explainers/fork/scene.ts');
  for (const args of [['contact-sheet', scene, '--scenario', 'x=--version'], ['contact-sheet', scene, '--out', '--version']]) {
    const r = await sourceCommand(args);
    assert.notEqual(r.stdout.trim(), version, args.join(' '));
    assert.equal(r.status, 1, args.join(' '));
  }
});

test('`rayner describe` prints the explainer as JSON, every scenario and step', async () => {
  const result = await sourceCommand(['describe', join(ROOT, 'scenes/explainers/oauth-pkce/scene.ts')]);
  assert.equal(result.status, 0, result.stderr);
  const out = result.stdout;
  const d = JSON.parse(out) as { schema: number; id: string; scenarios: { values: Record<string, string>; steps: { step: string; drawing?: string }[] }[] };
  assert.equal(d.schema, 1);
  assert.equal(d.id, 'oauth-pkce');
  assert.deepEqual(d.scenarios.map((c) => c.values.attacker).sort(), ['no', 'yes']);
  assert.ok(d.scenarios.every((c) => c.steps.length && c.steps.every((s) => typeof s.drawing === 'string')));
});

test('`rayner see` prints a step: its resting picture as text, title, caption, picture and state changes', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'explain-see-'));
  try {
    // The ring buffer with its code walkthrough: ten steps, six of them on the main path.
    const scene = join(ROOT, 'scenes/explainers/ring-buffer-code/scene.ts'),
      svg = join(folder, 'result.svg');
    const result = await sourceCommand(['see', scene, 'result', '--out', svg]);
    assert.equal(result.status, 0, result.stderr);
    const out = result.stdout;
    assert.match(out, /^ring-buffer-code · step 5 of 10: result/m);
    assert.match(out, /^Path: main · teaching step 5 of 6$/m);
    assert.match(out, /^Title: \S/m);
    assert.match(out, /^Caption: \S/m);
    // What the step changed, from the trace: the model's ring after the last pushes.
    assert.match(out, /^Changed: .*tail: 0 → 2/m);
    // The drawing comes before the facts, and the heading is left out of it.
    assert.match(out.slice(0, out.indexOf('ring-buffer-code ·')), /[┌─│]/);
    assert.match(await readFile(svg, 'utf8'), /^<svg /);
    const missing = await sourceCommand(['see', scene, 'nope']);
    assert.equal(missing?.status, 1);
    assert.match(String(missing?.stderr), /the scene has no step "nope"; its steps are .*result/);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test('`rayner see` prints describeExplainer\'s words for the step, so the two cannot disagree', async () => {
  const project = await collectProject(join(ROOT, 'scenes/explainers/oauth-pkce'), { write: false });
  const d = await describeExplainer(project.Scene, { snapshots: project.store });
  // The scenario without the attacker, so the scenario name is printed from the description too.
  const v = project.scenarios.find((v) => v.values.attacker === 'no')!,
    c = d.scenarios.find((c) => c.values.attacker === 'no')!;
  for (const s of c.steps) assert.equal(await seeStep(project, v, s.step), seeText('oauth-pkce', c, s.step));
  // The text is the description's fields and nothing else: a made-up description prints as it says.
  const step = { step: 'a', kind: 'main' as const, title: 'One', line: '', caption: '', start: 0, end: 1, state: {}, changed: {}, picture: '' };
  const made: ScenarioDescription = {
    values: {},
    name: 'Size: 3',
    duration: 2,
    teaching: ['a', 'b'],
    steps: [
      step,
      { ...step, step: 'b', title: 'Two', line: 'A line.', caption: 'Cap.', state: { n: 1 }, changed: { n: { after: 1 }, gone: { before: 'x' } }, picture: 'A box.', drawing: 'DRAWN' },
    ],
  };
  assert.equal(seeText('x', made), 'DRAWN\n\nx · step 2 of 2: b · Size: 3\nPath: main · teaching step 2 of 2\nTitle: Two\nLine: A line.\nCaption: Cap.\nPicture: A box.\nChanged: n: — → 1; gone: "x" → —');
  assert.equal(seeText('x', made, 'a'), '\n\nx · step 1 of 2: a · Size: 3\nPath: main · teaching step 1 of 2\nTitle: One\nChanged: nothing in the step state');
  assert.throws(() => seeText('x', made, 'c'), /the scene has no step "c"/);
});

// `see` draws only the step it shows; its text must still be what the whole description gives.
test(
  '`rayner see` prints what the whole description gives: each scenario\'s last step, and the first step by name in other scenarios, for every explainer',
  { skip: !process.env.FULL && 'set FULL=1 (npm run test:full): it describes every scenario of every explainer' },
  async () => {
    for (const { id } of TEST_SCENES) {
      const project = await collectProject(join(ROOT, 'scenes/explainers', id), { write: false });
      for (const v of project.scenarios) {
        const c = await describeScenario(project.Scene, v.values, { snapshots: project.store });
        assert.equal(await seeStep(project, v), seeText(id, c), `${id} ${JSON.stringify(v.values)}: the last step`);
        // In a scenario other than the default, its first step, by name.
        const named = c.steps[0]!.step;
        if (v !== defaultScenario(project)) assert.equal(await seeStep(project, v, named), seeText(id, c, named), `${id} ${JSON.stringify(v.values)}: ${named}`);
      }
    }
  },
);

test('lettering errors name the rayner capture command', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'rayner-missing-lettering-'));
  try {
    const file = join(folder, 'scene.ts');
    await writeFile(file, `import{Scene}from'rayner';export default class L extends Scene{static meta={id:'missing',lettering:{scripts:['Arab']}};async construct(){await this.step('one');}}`);
    const result = await sourceCommand(['check', file]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /scene\.lettering\.json: it is missing or stale; run rayner snapshots /);
    assert.doesNotMatch(result.stderr, /run explain snapshots/);
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test('two diagram resolutions in flight start one builder of each kind, and close closes every one that started', async () => {
  const { diagramBuilders } = await import('../tools/lib/explain-project.ts');
  const builders = diagramBuilders<{ close(): Promise<void> }>();
  let started = 0, closed = 0, release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const start = async () => { started++; await gate; return { close: async () => { closed++; } }; };
  const both = Promise.all([builders.get(false, start), builders.get(false, start), builders.get(true, start), builders.get(true, start)]);
  release();
  const [a, b, c, d] = await both;
  assert.equal(started, 2, 'one start per kind, however many resolutions wait for it');
  assert.ok(a === b && c === d && a !== c);
  await builders.close();
  assert.equal(closed, 2);
  // A builder that failed to start is left to the resolution that asked for it; the others still close.
  const failing = diagramBuilders<{ close(): Promise<void> }>();
  await assert.rejects(failing.get(true, async () => { throw new Error('no browser'); }), /no browser/);
  await failing.get(false, start);
  await failing.close();
  assert.equal(closed, 3);
});

test('preview --watch follows JSON data but ignores generated pages, sidecars and snapshots', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'rayner-watch-json-'));
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let builds = 0;
  const watching = watchAndRebuild(folder, join(folder, 'page.json'), async () => {
    builds++;
    return 'Rebuilt';
  }, { stdout: () => {}, stderr: assert.fail });
  try {
    const save = (name: string) => watching.watcher.emit('change', 'change', name);
    for (const name of ['page.json', 'page.json.receipt.json', 'page.json.headers.json', 'page.embed.json',
      'scene.lettering.json', 'scene.review.json', 'scene.snapshots.json', join('scene.snapshots', 'index.json')]) save(name);
    t.mock.timers.tick(500);
    assert.equal(builds, 0);
    save('calls.json');
    t.mock.timers.tick(500);
    assert.equal(builds, 1);
  } finally {
    watching.watcher.close();
    await rm(folder, { recursive: true, force: true });
  }
});

test('preview --watch adopts script.md afresh on every rebuild: a changed line, a removed question and a removed intent header all show', async () => {
  // A folder named as a page id is (lower case), since the scene declares none.
  const folder = join(await mkdtemp(join(tmpdir(), 'rayner-watch-intent-')), 'watched');
  await mkdir(folder);
  const errors: string[] = [];
  const io = { stdout: (_text: string) => {}, stderr: (text: string) => { errors.push(text); } };
  // The scene's code never changes, so every rebuild loads the same module and the same class.
  await writeFile(join(folder, 'scene.ts'), `import{Scene,Text}from'rayner';import{stage}from'rayner/testing';export default class Watched extends Scene{static meta={sources:[{label:'own',url:'https://example.org'}]};async construct(){const s=stage(this);await this.step('one',{caption:'A label.'});await s.present({ add: new Text('hi',{fontSize:.4}), describe:'hi' });}}`);
  const script = (question: string, answer: string, check = '') => `# ${question}\n\n- **Answer:** ${answer}.\n- **Checked against:** a test.\n${check}`;
  await writeFile(join(folder, 'script.md'), script('Why?', 'because', '\n## Check yourself\n\n1. Really?\n   Yes.\n'));
  let seen: { meta: Record<string, unknown> | undefined; Scene: unknown }[] = [], built: (() => void) | undefined;
  const watching = watchAndRebuild(folder, join(folder, 'page.html'), async () => {
    const project = await collectProject(folder, { write: false });
    seen.push({ meta: { ...project.Scene.meta }, Scene: project.Scene });
    built?.();
    return 'Rebuilt';
  }, io);
  /** Save script.md and wait for the watcher's rebuild. */
  const save = async (text: string) => {
    const rebuilt = new Promise<void>((r) => (built = r));
    await writeFile(join(folder, 'script.md'), text);
    await Promise.race([rebuilt, new Promise((_, no) => setTimeout(() => no(new Error('script.md did not rebuild')), 10000))]);
    await watching.run();
    return seen.at(-1)!.meta!;
  };
  try {
    await watching.run();
    const own = { sources: [{ label: 'own', url: 'https://example.org' }], id: folder.split('/').at(-1) };
    assert.deepEqual(seen[0]!.meta, { ...own, title: 'Why?', answer: 'because', questions: [{ question: 'Really?', answer: 'Yes.' }], checkedAgainst: 'a test.' });
    // A changed answer and a removed question: the next rebuild has the new answer and no questions.
    assert.deepEqual(await save(script('Why not?', 'since')), { ...own, title: 'Why not?', answer: 'since', checkedAgainst: 'a test.' });
    // No intent header any more: what the last adoption put in goes, and the scene's own meta stays.
    assert.deepEqual(await save('# Notes\n\nJust prose for the author.\n'), own);
    // And back: adopted again.
    assert.equal((await save(script('Why?', 'because')))['title'], 'Why?');
    assert.equal(new Set(seen.map((s) => s.Scene)).size, 1, 'every rebuild used the same scene class');
    assert.deepEqual(errors, []);
  } finally {
    watching.watcher.close();
    await rm(join(folder, '..'), { recursive: true, force: true });
  }
});

test('preview --watch rebuilds at most once more for saves made during a rebuild, and on script.md', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'rayner-watch-'));
  const errors: string[] = [];
  const io = { stdout: (_text: string) => {}, stderr: (text: string) => { errors.push(text); } };
  let builds = 0, release!: () => void, built!: () => void;
  let gate = new Promise<void>((r) => (release = r));
  const watching = watchAndRebuild(folder, join(folder, 'page.html'), async () => {
    builds++;
    built?.();
    await gate;
    return 'Rebuilt';
  }, io);
  try {
    const first = watching.run();
    // Five saves while the first rebuild runs: one more rebuild, not five.
    for (let i = 0; i < 5; i++) void watching.run();
    release();
    await first;
    assert.equal(builds, 2);
    // An edit to the script rebuilds, as an edit to the scene does; the built page does not.
    gate = Promise.resolve();
    const rebuilt = new Promise<void>((r) => (built = r));
    await writeFile(join(folder, 'page.html'), 'output');
    await writeFile(join(folder, 'script.md'), '# Why?\n');
    await Promise.race([rebuilt, new Promise((_, no) => setTimeout(() => no(new Error('script.md did not rebuild')), 5000))]);
    assert.equal(builds, 3);
    assert.deepEqual(errors, []);
  } finally {
    watching.watcher.close();
    await rm(folder, { recursive: true, force: true });
  }
});

test('machine check offers explicit JSON and prints a concise verdict with its report path', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'rayner-summary-'));
  try {
    execFileSync(process.execPath, [join(ROOT, 'tools/explain.ts'), 'init', join(directory, 'scene'), '--machine'], { cwd: ROOT });
    const output = join(directory, 'checks');
    const result = spawnSync(process.execPath, [join(ROOT, 'tools/explain.ts'), 'check', join(directory, 'scene', 'scene.ts'), '--json', '--out', output], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const report = JSON.parse(result.stdout);
    const concise = spawnSync(process.execPath, [join(ROOT, 'tools/explain.ts'), 'check', join(directory, 'scene'), '--out', output], {cwd: ROOT, encoding: 'utf8'});
    assert.equal(concise.status, 0, concise.stderr);
    assert.match(concise.stdout, /^Check passed:/);
    assert.ok(concise.stdout.split('\n').length <= 3);
    assert.ok(concise.stdout.includes(output));
    assert.equal(report.scenarios.length, 1);
    assert.ok(report.scenarios[0].machines.length > 0);
    assert.equal('phoneWarnings' in report.scenarios[0].machines[0], false);
    assert.match(result.stderr, /Check passed: 1 scenarios, \d+ steps, \d+ checked states, \d+ model tests, 0 problems, 0 phone warnings/);
    assert.ok(result.stderr.includes(output));
    const picture = join(directory, 'scene', 'picture.ts');
    const original = await readFile(picture, 'utf8');
    assert.ok(original.includes('fontSize: 0.6'));
    await writeFile(picture, original.replace('fontSize: 0.6', 'fontSize: 0.5'));
    const warned = spawnSync(process.execPath, [join(ROOT, 'tools/explain.ts'), 'check', join(directory, 'scene', 'scene.ts'), '--json', '--out', output], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(warned.status, 0, warned.stderr);
    assert.ok(JSON.parse(warned.stdout).scenarios[0].machines[0].phoneWarnings.length > 0);
    assert.match(warned.stderr, /Phone warning: .*whole picture.*after a live event/);

  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('see replays a player link locally and keeps authored and reader state distinct in JSON and SVG', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rayner-step-'));
  const door = ['see', 'scenes/tutorial/door'];
  try {
    const path = join(dir, 'open.svg');
    const result = await sourceCommand([...door, '--link', 'https://example.invalid/door.html?step=locked&sent=unlock,open', '--json', '--out', path]);
    assert.equal(result.status, 0, result.stderr);
    const { step, live } = JSON.parse(result.stdout);
    assert.deepEqual(step.state, { door: 'locked' });
    assert.deepEqual(live.sent, ['unlock', 'open']);
    assert.deepEqual(live.state, { door: 'open' });
    assert.match(live.drawing, /\bopen\b/);
    assert.deepEqual(live.choices.map((x: { kind: string }) => x.kind), ['refused', 'next', 'refused', 'refused']);
    const printed = await sourceCommand([...door, '--link', '?step=locked&sent=unlock,open']);
    assert.ok(printed.stdout.includes(live.drawing));
    const other = join(dir, 'locked.svg');
    const initial = await sourceCommand([...door, '--link', 'https://example.invalid/projects/door/locked', '--json', '--out', other]);
    assert.deepEqual(JSON.parse(initial.stdout).step, step);
    assert.equal((await readFile(path)).equals(await readFile(other)), false);
    for (const [link, message] of [
      ['?step=locked&sent=unlock,unlock', /event 2 .*refused/],
      ['?step=locked&sent=other', /event 1 .*unknown/],
      ['?step=door&sent=close', /no reader events/],
      ['?step=locked&step=door', /duplicate/],
      ['https://example.invalid/else/locked', /expected a link for door/],
    ] as const) {
      const bad = await sourceCommand([...door, '--link', link, '--json']);
      assert.equal(bad.status, 1, link);
      assert.match(bad.stderr, message);
      assert.equal(bad.stdout, '');
    }
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('the same reader events reveal stale publication under only one rule, from the reset origin', async () => {
  for (const step of ['overwrite', 'reader-guard']) {
    const reply = await sourceCommand(['see', 'scenes/explainers/latest-search', '--link',
      '?order=old-first&step=' + step + '&sent=start+A,start+B,A+lands', '--json']);
    assert.equal(reply.status, 0, reply.stderr);
    const data = JSON.parse(reply.stdout);
    assert.equal(data.values.order, 'old-first');
    assert.equal(data.live.from, 'start');
    assert.deepEqual(data.live.state.log, ['start A', 'start B', 'A lands']);
    assert.equal(data.live.state.page, step === 'overwrite' ? 'A' : null);
  }
});

test('on a Node release older than 24, every command refuses at once and names the release it needs', async () => {
  assert.equal(unsupportedNode('24.0.0'), undefined);
  assert.equal(unsupportedNode('25.1.0'), undefined);
  const out: string[] = [], err: string[] = [];
  const io = { stdout: (t: string) => { out.push(t); }, stderr: (t: string) => { err.push(t); } };
  assert.equal(await run(['--version'], io, '22.12.0'), 1);
  assert.deepEqual(out, []);
  assert.equal(err.join(''), 'rayner: Node 24 or newer is required; this is Node 22.12.0. Install Node 24+ (https://nodejs.org) and run the command again.\n');
});

test('--integrity pins a shared runtime, so build and review refuse it without --shared-runtime and write nothing', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'rayner-integrity-cli-'));
  try {
    for (const command of ['build', 'review']) {
      const err: string[] = [];
      const io = { stdout: () => {}, stderr: (t: string) => { err.push(t); } };
      assert.equal(await run([command, 'scenes/tutorial/leap-year/scene.ts', '--integrity', '--out', join(folder, 'page.html')], io), 1, command);
      assert.match(err.join(''), /--integrity checks the bytes of a shared runtime: use it with --shared-runtime/, command);
    }
    const err: string[] = [];
    assert.equal(await run(['check', 'scenes/tutorial/leap-year/scene.ts', '--integrity'], { stdout: () => {}, stderr: (t: string) => { err.push(t); } }), 1);
    assert.match(err.join(''), /--integrity is not an option of rayner check; use it with rayner build or rayner review/);
    assert.deepEqual(await readdir(folder), []);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
