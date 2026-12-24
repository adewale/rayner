import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cp, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { BLANK_FILES, DIAGRAM_STARTER_FILES, DIAGRAM_STARTER_SNAPSHOTS, MACHINE_STARTER_FILES, STARTER_FILES, packageImports } from '../tools/lib/explain-init.ts';
import { parseIntent } from '../explain/intent.ts';
import { collectProject, ROOT } from '../tools/lib/explain-project.ts';
import { DOCS, docBlocks } from '../tools/repo/lib/docs-code.ts';
import type { Picture } from '../explain/trace.ts';
import { assertStepState, assertSteps, pictureWordsAt, loadFonts, loadSnapshots, traceScene } from '../explain/testing.ts';
import { run } from '../scenes/tutorial/lru-mru/model.ts';
import { Code, Text, renderFrame, TransformDiff, type SceneClass } from '../src/index.ts';
import { bindSnapshots } from '../explain/internal.ts';
import { production } from '../scenes/explainers/lib/production.ts';
import { scriptReport } from '../explain/script.ts';
import { withoutNodeWarnings } from './lib/writing-guide.ts';
// The tutorials' own model tests (Wikipedia's worked LRU and MRU examples, every door event from every
// state, no Hanoi route shorter than 7 or 15 moves) run beside them: npm test runs scenes/*/*/*.test.ts,
// and rayner check runs each folder's model.test.ts.

const DIR = 'scenes/tutorial/lru-mru/';

test('`rayner init` writes the tutorial\'s finished explainer with package imports and its check catches a wrong rule', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'rayner-init-'));
  try {
    execFileSync(process.execPath, ['tools/explain.ts', 'init', join(folder, 'leap-year')], { stdio: 'pipe' });
    assert.deepEqual((await readdir(join(folder, 'leap-year'))).sort(), [...STARTER_FILES].sort());
    for (const file of STARTER_FILES) {
      const written = readFileSync(join(folder, 'leap-year', file), 'utf8');
      assert.equal(written, packageImports(readFileSync('scenes/tutorial/leap-year/' + file, 'utf8')), `${file} is the checked-in file with package imports`);
      assert.doesNotMatch(written, /\.\.\/\.\.\/\.\.\//, `${file} has no repository imports`);
    }
    assert.equal(checkFolder(join(folder, 'leap-year'), join(folder, 'checks')).status, 0);
    // The edit the tutorial asks for: the shortcut most people remember.
    const model = join(folder, 'leap-year/model.ts');
    const shortcut = readFileSync(model, 'utf8').replace('leap: by4 && (!by100 || by400)', 'leap: by4');
    assert.notEqual(shortcut, readFileSync(model, 'utf8'));
    await writeFile(model, shortcut);
    const broken = checkFolder(join(folder, 'leap-year'), join(folder, 'checks'));
    assert.equal(broken.status, 1);
    assert.match(broken.stderr, /the rule agrees with JavaScript’s calendar for every year from 1600 to 2400/);
    assert.match(broken.stderr, /1700/);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test('changing only the starter\'s years gives each its own story, with the answer JavaScript\'s calendar gives', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'rayner-input-'));
  try {
    const dir = join(folder, 'leap-year');
    execFileSync(process.execPath, ['tools/explain.ts', 'init', dir], { stdio: 'pipe' });
    const scene = join(dir, 'scene.ts');
    const source = readFileSync(scene, 'utf8');
    const listed = "['1900', '2000', '2024', '2023']";
    assert.ok(source.includes(listed));
    for (const years of [[1900, 2000, 2024, 2023], [2100], [1600, 1700, 1800], [2400, 2399, 2396], [1996, 1997, 1998, 1999, 2000]]) {
      await writeFile(scene, source.replace(listed, JSON.stringify(years.map(String))));
      const { scenarios, Scene } = await collectProject(scene, { capture: false });
      assert.deepEqual(scenarios.map(s => s.values.year), years.map(String));
      for (const [i, { trace }] of scenarios.entries()) {
        const year = years[i]!, real = new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1;
        const days = real ? '29 days' : '28 days', yes = (flag: boolean) => flag ? 'yes' : 'no';
        assertSteps(trace, ['four', 'century', 'answer']);
        assert.deepEqual(trace.steps[0]!.meta.predict, { options: ['29 days', '28 days'], answer: days });
        assertStepState(trace, 'four', { Year: year, 'Four divides it': yes(year % 4 === 0) });
        assertStepState(trace, 'answer', { Year: year, 'Four divides it': yes(year % 4 === 0), '100 divides it': yes(year % 100 === 0), '400 divides it': yes(year % 400 === 0), 'February has': days });
        assert.equal(trace.steps[2]!.meta.title, `February ${year} has ${days}`);
        assert.ok(trace.steps[2]!.meta.caption!.startsWith('A century year is a leap year only when 400 divides it. '));
        assert.deepEqual(scriptReport(Scene.meta, trace.steps).answer, { step: 'answer', at: 3 });
      }
    }
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test('`rayner init --diagram` writes the diagram starter with its captured diagram, and `rayner check` passes it as written', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'rayner-init-diagram-'));
  try {
    const dir = join(folder, 'breaker');
    execFileSync(process.execPath, ['tools/explain.ts', 'init', '--diagram', dir], { stdio: 'pipe' });
    assert.deepEqual((await readdir(dir)).sort(), [...DIAGRAM_STARTER_FILES, DIAGRAM_STARTER_SNAPSHOTS].sort());
    for (const file of DIAGRAM_STARTER_FILES) {
      const written = readFileSync(join(dir, file), 'utf8');
      assert.equal(written, packageImports(readFileSync('scenes/tutorial/breaker/' + file, 'utf8')), `${file} is the checked-in file with package imports`);
      assert.doesNotMatch(written, /\.\.\/\.\.\/\.\.\//, `${file} has no repository imports`);
    }
    // The captured diagram comes with it, so nothing needs the diagram add-on until the source changes.
    assert.deepEqual((await readdir(join(dir, DIAGRAM_STARTER_SNAPSHOTS))).sort(), (await readdir('scenes/tutorial/breaker/' + DIAGRAM_STARTER_SNAPSHOTS)).sort());
    assert.match(readFileSync(join(dir, 'scene.ts'), 'utf8'), /diagrams: \{ breaker: \{ source: SOURCE, /);
    const report = JSON.parse(execFileSync(process.execPath, ['tools/explain.ts', 'check', dir, '--json', '--out', join(folder, 'checks')], { encoding: 'utf8' }));
    assert.deepEqual(report.model, { file: join(dir, 'model.test.ts'), tests: 5, passed: 5 });
    assert.equal(report.scenarios.length, 2);
    // The picture is the declared diagram with the model's state marked, and says so in words.
    const { scenarios } = await collectProject(join(dir, 'scene.ts'), { capture: false });
    const said = (step: string) => pictureWordsAt(scenarios[0]!.trace, step).summary;
    assert.match(said('closed'), /^State diagram: 3 states, 5 transitions.* Marked: Closed/);
    assert.match(said('open'), /Marked: Open/);
    assert.match(said('trial'), /Marked: Half-open/);
    // A name that was not declared, and a part the diagram does not have, are refused by what there is.
    const scene = join(dir, 'scene.ts'), written = readFileSync(scene, 'utf8');
    for (const [from, to, message] of [
      ["drawing.diagram('breaker',", "drawing.diagram('braker',", /drawing\.diagram\(\): no diagram named "braker" is declared; this explanation declares "breaker"/],
      ['marks: [STATE[b.phase]]', "marks: ['Nowhere']", /the diagram has no part "Nowhere"; its parts are [^\n]*Closed/],
    ] as const) {
      assert.ok(written.includes(from));
      await writeFile(scene, written.replace(from, to));
      const refused = checkFolder(dir, join(folder, 'checks'));
      assert.equal(refused.status, 1, to);
      assert.match(refused.stderr, message);
    }
    await writeFile(scene, written);
    // One starter at a time.
    for (const other of ['--machine', '--blank']) {
      const both = spawnSync(process.execPath, ['tools/explain.ts', 'init', '--diagram', other, join(folder, 'both')], { encoding: 'utf8' });
      assert.equal(both.status, 1);
      assert.match(both.stderr, /takes one of --blank, --machine and --diagram/);
    }
    assert.deepEqual(await readdir(folder), ['breaker', 'checks']);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test('`rayner init --machine` writes the machine starter, and `rayner check` passes it as written', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'rayner-init-machine-'));
  try {
    const dir = join(folder, 'door');
    execFileSync(process.execPath, ['tools/explain.ts', 'init', '--machine', dir], { stdio: 'pipe' });
    assert.deepEqual((await readdir(dir)).sort(), [...MACHINE_STARTER_FILES].sort());
    for (const file of MACHINE_STARTER_FILES) {
      const written = readFileSync(join(dir, file), 'utf8');
      assert.equal(written, packageImports(readFileSync('scenes/tutorial/door/' + file, 'utf8')), `${file} is the checked-in file with package imports`);
      assert.doesNotMatch(written, /\.\.\/\.\.\/\.\.\//, `${file} has no repository imports`);
    }
    // What it starts from: a model that refuses with reasons, a view of the state, and a live experiment.
    assert.match(readFileSync(join(dir, 'model.ts'), 'utf8'), /refuse\('the door is locked, so unlock it first'\)/);
    const report = JSON.parse(execFileSync(process.execPath, ['tools/explain.ts', 'check', join(dir, 'scene.ts'), '--json', '--out', join(folder, 'checks')], { encoding: 'utf8' }));
    // check runs the model test beside the scene, which imports rayner: from a folder that installs
    // no Rayner, the Rayner running the check.
    assert.deepEqual(report.model, { file: join(dir, 'model.test.ts'), tests: 2, passed: 2 });
    const scenario = report.scenarios[0];
    assert.deepEqual(scenario.machines, [{ step: 'locked', events: ['open', 'close', 'lock', 'unlock'], states: 3, observations: 3, presentations: 3, transitions: 4,
      invariants: { scope: 'sampled-transitions', transitions: 4, checked: {}, held: {} } }]);
    assert.deepEqual(scenario.claims.scope, [], 'no sweeping sentence goes unbacked');
    // Change only what unlock does. The prediction and reveal follow it, while the
    // independent table still rejects an automatic opener.
    const model = join(dir, 'model.ts');
    await writeFile(model, readFileSync(model, 'utf8').replace("door === 'locked' ? { door: 'closed' }", "door === 'locked' ? { door: 'open' }"));
    const { scenarios } = await collectProject(join(dir, 'scene.ts'), { capture: false });
    const [question, , reveal] = scenarios[0]!.trace.steps;
    assert.equal(question!.meta.predict?.answer, 'Opens the door');
    assert.equal(reveal!.meta.title, 'Unlocking opens the door');
    const changed = checkFolder(dir, join(folder, 'changed'));
    assert.equal(changed.status, 1);
    assert.match(changed.stderr, /The model test fails .*an open door closes, a closed door locks or opens/);
    // An option for init alone.
    assert.throws(() => execFileSync(process.execPath, ['tools/explain.ts', 'check', join(dir, 'scene.ts'), '--machine'], { stdio: 'pipe' }), /--machine is not an option of rayner check; use it with rayner init/);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

/** `rayner check` on a folder, as a reader of its output sees it: the exit status and what it printed. */
const checkFolder = (dir: string, out: string) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, ['tools/explain.ts', 'check', join(dir, 'scene.ts'), '--json', '--out', out], { encoding: 'utf8' });
  return { status, stdout, stderr: withoutNodeWarnings(stderr) };
};
/** The labels of a script's intent header, in order. */
const labels = (script: string) => [...script.matchAll(/^- \*\*([^*:]+):\*\*/gm)].map((m) => m[1]);
const BLANK_HEADER = ['Reader', 'Answer', 'Checked against', 'Grounding', 'Leaves out'];
/** What `rayner check` lists to do on a fresh `rayner init --blank`, in order. */
const BLANK_TODO = [
  "script.md: fill in the intent header: write the # question, Reader, Answer and Leaves out in place of each TODO",
  'script.md: write Checked against and Grounding: the real system model.test.ts compares the model with, and how (live, recorded, read or none, then the system and its version)',
  'model.test.ts fails: the model agrees with the real system (TODO: replace this placeholder with the expected state from an independent source: a live reference implementation, published test vectors or a recorded run)',
  'scene.ts: step "start" still says TODO in its title and caption: draw the model\'s state and say what the picture shows',
];
/** The failure `rayner check` prints for these to-do items, numbered from 1. */
const todoOutput = (items: readonly string[]) =>
  ['rayner: This explainer still has placeholders, each marked TODO:. To do, in order:', ...items.map((item, i) => `${i + 1}. ${item}`)].join('\n') + '\n';

test('`rayner init --blank` writes an explainer to write: an unfilled intent header, a model stub, a failing oracle test and a one-step scene', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'rayner-init-blank-'));
  try {
    const dir = join(folder, 'mine');
    const said = execFileSync(process.execPath, ['tools/explain.ts', 'init', '--blank', dir], { encoding: 'utf8' });
    assert.match(said, /the script's intent header, its Checked against and Grounding lines, the model's oracle test, then the picture/);
    assert.deepEqual((await readdir(dir)).sort(), [...BLANK_FILES].sort());
    const read = (file: string) => readFileSync(join(dir, file), 'utf8');
    // Every labelled line of the header is there, and says what to write instead of saying it.
    const script = read('script.md');
    assert.deepEqual(labels(script), BLANK_HEADER);
    const intent = parseIntent(script)!;
    assert.match(intent.question, /^TODO: /);
    for (const label of BLANK_HEADER) assert.match(intent.fields[label]!, /^TODO: \S/, label);
    assert.deepEqual(intent.questions, [], 'a linear story needs no quiz');
    assert.equal(script.match(/TODO:/g)?.length, 6, 'heading, reader, claim, evidence, grounding and scope');
    // The oracle test fails, saying what to do; the scene imports the package and draws the model's state.
    assert.match(read('model.test.ts'), /assert\.fail\('TODO: replace this placeholder with the expected state from an independent source/);
    assert.match(read('scene.ts'), /^import \{ explain \} from 'rayner\/explain';\nimport \{ start \} from '\.\/model\.ts';/);
    assert.match(read('scene.ts'), /say\('start', \{\s*example: start\(\)/);
    assert.doesNotMatch(read('scene.ts'), /\bline:/, 'the starter needs only a title and caption');
    assert.match(read('scene.ts'), /caption: 'TODO: explain what changed and why/);
    // Keep the same test for a fixed result with no input export and then for a
    // live comparison whose input changes only in model.ts.
    const template = read('model.test.ts');
    const model = join(dir, 'model.ts');
    const expectState = (state: string) => writeFile(join(dir, 'model.test.ts'), template.replace(/assert\.fail\('TODO: .*'\)/, state));
    const run = () => spawnSync(process.execPath, [join(dir, 'model.test.ts')], { encoding: 'utf8' });
    await expectState('{ count: 0 }');
    assert.equal(run().status, 0);

    const guide = readFileSync('docs/WRITING.md', 'utf8');
    const example = guide.match(/<!-- try bytes -->\n```ts\n([\s\S]*?)```/)![1]!;
    await expectState(guide.match(/Use `(\{ input: model.input,[^`]+\})`/)![1]!);
    for (const [input, bytes] of [['é', 2], ['e', 1]] as const) {
      await writeFile(model, example.replace("'é'", JSON.stringify(input)));
      const fixed = run();
      assert.equal(fixed.status, 0, fixed.stdout + fixed.stderr);
      const { scenarios } = await collectProject(join(dir, 'scene.ts'), { capture: false });
      assertStepState(scenarios[0]!.trace, 'start', { input, bytes });
    }
    // The independent encoder must catch counting code units instead.
    await writeFile(model, example.replace('input.charCodeAt(0) < 128 ? 1 : 2', 'input.length'));
    const broken = run();
    assert.equal(broken.status, 1);
    assert.match(broken.stdout, /bytes: 1/);
    assert.match(broken.stdout, /bytes: 2/);
    // --question seeds the title.
    const asked = join(folder, 'asked');
    execFileSync(process.execPath, ['tools/explain.ts', 'init', '--blank', '--question', 'Why does [10, 9, 1].sort() give [1, 10, 9]?', asked], { stdio: 'pipe' });
    assert.match(readFileSync(join(asked, 'script.md'), 'utf8'), /^# Why does \[10, 9, 1\]\.sort\(\) give \[1, 10, 9\]\?\n\n- \*\*Reader:\*\* TODO: /);
    // Options of init --blank alone, and not with --machine; a refused option writes nothing.
    const refused = (args: string[], message: RegExp) => {
      const run = spawnSync(process.execPath, ['tools/explain.ts', ...args], { encoding: 'utf8' });
      assert.equal(run.status, 1, args.join(' '));
      assert.match(run.stderr, message);
    };
    refused(['init', '--blank', '--machine', join(folder, 'both')], /takes --blank or --machine, not both/);
    refused(['init', '--question', 'Why?', join(folder, 'tutorial')], /--question needs rayner init --blank/);
    refused(['init', '--blank', '--question', ' ', join(folder, 'empty')], /--question takes the reader's question as one line of text/);
    refused(['check', join(dir, 'scene.ts'), '--blank'], /--blank is not an option of rayner check; use it with rayner init/);
    assert.deepEqual((await readdir(folder)).sort(), ['asked', 'mine']);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test('`rayner check` fails a fresh blank explainer with what is left to write, in order, and passes it once every placeholder is filled with a real subject', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'rayner-init-blank-check-'));
  try {
    const dir = join(folder, 'sort-as-text'), out = join(folder, 'checks');
    execFileSync(process.execPath, ['tools/explain.ts', 'init', '--blank', dir], { stdio: 'pipe' });
    const blankScene = readFileSync(join(dir, 'scene.ts'), 'utf8');
    const blankScript = readFileSync(join(dir, 'script.md'), 'utf8'), blankTest = readFileSync(join(dir, 'model.test.ts'), 'utf8');
    // The fixture fills every placeholder: Array.prototype.sort with no compare function, its model
    // checked live against Node's own sort.
    const filled = (file: string) => packageImports(readFileSync(join('test/fixtures/blank-filled', file), 'utf8'));
    const fill = (file: string, text = filled(file)) => writeFile(join(dir, file), text);
    assert.deepEqual(labels(filled('script.md')), ['Reader', 'Answer', 'Changed condition', "Reader's own work", 'Checked against', 'Grounding', 'Leaves out']);
    assert.deepEqual(labels(blankScript), BLANK_HEADER);
    assert.equal(parseIntent(filled('script.md'))!.questions.length, 1, 'a finished script can add a check');

    let run = checkFolder(dir, out);
    assert.equal(run.status, 1);
    assert.equal(run.stderr, todoOutput(BLANK_TODO));
    // The header written, but not yet what the model is checked against: the evidence comes next.
    const line = (script: string, label: string) => script.split('\n').find((l) => l.startsWith(`- **${label}:**`))!;
    let script = filled('script.md');
    for (const label of ['Checked against', 'Grounding']) script = script.replace(line(script, label), line(blankScript, label));
    await fill('script.md', script);
    assert.equal(checkFolder(dir, out).stderr, todoOutput(BLANK_TODO.slice(1)));
    // Then the model's oracle test, then the picture.
    await fill('script.md');
    assert.equal(checkFolder(dir, out).stderr, todoOutput(BLANK_TODO.slice(2)));
    await fill('model.ts');
    await fill('model.test.ts');
    assert.equal(checkFolder(dir, out).stderr, todoOutput(BLANK_TODO.slice(3)));
    // A filled picture over the placeholder oracle test still fails, by the model test.
    await fill('scene.ts');
    await fill('model.test.ts', blankTest);
    run = checkFolder(dir, out);
    assert.equal(run.status, 1);
    assert.match(run.stderr, /^rayner: The model test fails \(.*model\.test\.ts\): the model agrees with the real system \(TODO: replace this placeholder with the expected state from an independent source/);
    // Every placeholder filled: check passes, with the oracle test run and the answer stated.
    await fill('model.test.ts');
    run = checkFolder(dir, out);
    assert.equal(run.status, 0, run.stderr);
    const report = JSON.parse(run.stdout);
    assert.deepEqual([report.model.tests, report.model.passed], [1, 1]);
    assert.deepEqual(report.scenarios[0].script.answer, { step: 'start', at: 1 });
    // Keep the generated drawing and replace only its two prompts. The new model
    // returns the input and sorted rows instead of the starter's count.
    const scene = blankScene.replace('TODO: what this picture shows', 'Ten sorts before nine')
      .replace(/caption: 'TODO: [^']+'/, "caption: 'With no compare function, sort() compares the elements as strings.'");
    await fill('scene.ts', scene);
    const revised = checkFolder(dir, out);
    assert.equal(revised.status, 0, revised.stderr);
    const checked = JSON.parse(revised.stdout);
    assert.equal(checked.model.passed, 1);
    assert.deepEqual(checked.scenarios[0].script.answer, { step: 'start', at: 1 });
    // Keep the evidence fields while omitting both the activity notes and the recap.
    const linear = filled('script.md').split('## Check yourself')[0]!.split('\n')
      .filter(line => !line.startsWith('- **') || BLANK_HEADER.includes(labels(line)[0]!)).join('\n');
    assert.deepEqual(labels(linear), BLANK_HEADER);
    await fill('script.md', linear);
    const noQuiz = checkFolder(dir, out);
    assert.equal(noQuiz.status, 0, noQuiz.stderr);
    assert.equal(JSON.parse(noQuiz.stdout).scenarios[0].script.questions, 0);
    // The starter is also usable without project metadata.
    await rm(join(dir, 'script.md'));
    const { scenarios } = await collectProject(join(dir, 'scene.ts'), { capture: false });
    assert.equal(scenarios.length, 1);
    const { trace } = scenarios[0]!;
    assertSteps(trace, ['start']);
    assertStepState(trace, 'start', { input: '[10, 9, 1]', sorted: '[1, 10, 9]' });
    assert.equal(trace.steps[0]!.meta.caption, 'With no compare function, sort() compares the elements as strings.');
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test('the tutorial prints the to-do list its own first command produces, and every command it prints runs', async () => {
  const doc = readFileSync('docs/TUTORIAL.md', 'utf8');
  const [, dir, question] = /^npx rayner init --blank (\S+) --question "([^"]+)"$/m.exec(doc)!;
  const printed = /<!-- check: blank leap-year -->\n```text\n([\s\S]*?)```/.exec(doc)![1];
  const folder = await mkdtemp(join(tmpdir(), 'rayner-init-blank-doc-'));
  try {
    execFileSync(process.execPath, ['tools/explain.ts', 'init', '--blank', join(folder, dir!), '--question', question!], { stdio: 'pipe' });
    assert.equal(checkFolder(join(folder, dir!), join(folder, 'checks')).stderr, printed);
    // Following the tutorial means replacing each of the four files with what it prints.
    for (const file of STARTER_FILES) await writeFile(join(folder, dir!, file), packageImports(readFileSync(`scenes/tutorial/leap-year/${file}`, 'utf8')));
    assert.equal(readFileSync(join(folder, dir!, 'script.md'), 'utf8').split('\n')[0], `# ${question}`);
    assert.equal(checkFolder(join(folder, dir!), join(folder, 'checks')).status, 0);
    // The edit of step 3 is printed as the line to write, and it is a line of the model.
    const edit = /^ {2}return \{ year, by4, by100, by400, leap: by4 \};$/m.exec(doc);
    assert.ok(edit, 'the tutorial prints the shortcut line');
    assert.ok(readFileSync('scenes/tutorial/leap-year/model.ts', 'utf8').includes('  return { year, by4, by100, by400, leap: by4 && (!by100 || by400) };'));
    // Every rayner command the tutorial prints is one the command line has.
    const { COMMANDS } = await import('../tools/lib/explain-cli.ts');
    for (const [, command] of doc.matchAll(/^npx rayner ([a-z-]+)/gm)) assert.ok(command! in COMMANDS, `rayner ${command}`);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test('the machine starter is live before the answer, from a state that refuses open with its reason and takes unlock', async () => {
  const project = await collectProject('scenes/tutorial/door/', { write: false });
  const [scenario] = project.scenarios;
  const live = scenario!.live!.get('locked')!;
  assert.deepEqual([...scenario!.live!.keys()], ['locked']);
  assert.deepEqual(live.machine.outcome({ door: 'locked' }, 'open'), { refused: 'the door is locked, so unlock it first' });
  assert.deepEqual(live.machine.outcome({ door: 'locked' }, 'unlock'), { next: { door: 'closed' } });
  assertStepState(scenario!.trace, 'locked', { door: 'locked' });
  // The answer promised at the opening must agree with the independently checked unlock above.
  assert.equal(scenario!.trace.steps.find(step => step.step === 'door')!.meta.predict?.answer, 'Leaves the door closed');
  assert.equal(scenario!.trace.steps.find(step => step.step === 'rule')!.meta.title, 'Unlocking leaves the door closed');
});

const SEQ = { loop: [...'ABCDABCD'], reuse: [...'ABCDCDCD'] };

test('each scenario shows the counts, evictions and cache contents the model gives', async () => {
  const project = await collectProject(DIR, { write: false });
  assert.deepEqual(project.scenarios.map((v) => v.values.next).sort(), ['loop', 'reuse']);
  for (const { values, trace, Scene } of project.scenarios) {
    const initial = { Requests: '', 'Newest first': ['', ''], Evicted: ['none', 'none'], Hits: ['0', '0'] };
    assert.deepEqual((await renderFrame(Scene, 0)).state, initial, 'required model fields exist before construct');
    assert.deepEqual(trace.steps[0]!.before, initial, 'the first typed before snapshot is complete');
    assertSteps(trace, ['full', 'evict', 'rest', 'verdict', 'next']);
    const requests = [...SEQ[values.next as keyof typeof SEQ], values.next === 'loop' ? 'B' : 'A'];
    for (const [step, n] of [['full', 3], ['evict', 4], ['rest', 8], ['verdict', 8], ['next', 9]] as const) {
      // One card, one column per policy: [LRU, MRU] in each row.
      const both = (cell: (r: ReturnType<typeof run>) => string) => (['lru', 'mru'] as const).map((p) => cell(run(p, 3, requests).slice(0, n)));
      const hits = (done: ReturnType<typeof run>) => done.filter((r) => r.hit).map((r) => r.key);
      const expected = {
        Requests: requests.slice(0, n).join(' '),
        'Newest first': both((done) => done.at(-1)!.cache.join(' ')),
        Evicted: both((done) => done.flatMap((r) => r.evicted ?? []).join(' ') || 'none'),
        Hits: both((done) => (hits(done).length ? `${hits(done).length}: ${hits(done).join(' ')}` : '0')),
      };
      assertStepState(trace, step, expected);
      // Read the card's own description, independently of the scene's copied model state.
      const picture = trace.steps.find((s) => s.step === step)!.derived?.picture as Picture | undefined;
      assert.ok(picture, `${values.next}.${step} has a resting picture`);
      assert.equal(picture.entries.length, 1, 'one comparison card');
      const entry = picture.entries[0]!;
      const shown = [...entry.items, ...Object.values(entry.marked ?? {}).flat()];
      const wanted = Object.entries({ ...expected, Slots: 3 }).flatMap(([label, value]) =>
        Array.isArray(value) ? value.map((cell, j) => `${label} (${['LRU', 'MRU'][j]}): ${cell}`) : [`${label}: ${value}`],
      );
      // Emphasis groups change the reading order, but every row/column binding must agree.
      assert.deepEqual(shown.sort(), wanted.sort(), `${values.next}.${step} card disagrees with the model`);
    }
  }
});

test('the hand-written captions say what the model does', async () => {
  const project = await collectProject(DIR, { write: false });
  const meta = (next: string, step: string) =>
    project.scenarios.find((v) => v.values.next === next)!.trace.steps.find((s) => s.step === step)!.meta as Record<string, string>;
  // Both scenarios: "both hold C, B, A"; on D, "LRU drops A ... MRU drops C".
  for (const next of ['loop', 'reuse'] as const) {
    const lru = run('lru', 3, SEQ[next]), mru = run('mru', 3, SEQ[next]);
    assert.deepEqual([lru[2]!.cache, mru[2]!.cache], [['C', 'B', 'A'], ['C', 'B', 'A']]);
    assert.deepEqual([lru[3]!.evicted, mru[3]!.evicted], ['A', 'C']);
    assert.match(meta(next, 'evict').line!, /LRU drops A, the oldest; MRU drops C, the newest/);
  }
  // Loop: each item LRU evicts is the next one the loop asks for; all eight miss.
  // MRU evicted C for D, so on the second pass A, B and D hit and only C misses.
  const loopLru = run('lru', 3, SEQ.loop), loopMru = run('mru', 3, SEQ.loop);
  loopLru.forEach((r, i) => r.evicted && assert.equal(r.evicted, 'ABCD'[(i + 1) % 4], `eviction at request ${i + 1}`));
  assert.ok(loopLru.every((r) => !r.hit));
  assert.deepEqual(loopMru.slice(4).map((r) => (r.hit ? r.key : `miss ${r.key}`)), ['A', 'B', 'miss C', 'D']);
  assert.match(meta('loop', 'rest').caption!, /all eight requests miss.*A, B and D hit and only C misses/);
  // Reuse: LRU still holds C and D after evicting A, so all four repeats hit. MRU evicts the item
  // requested just before, which is always the next one requested, so all four repeats miss.
  const reuseLru = run('lru', 3, SEQ.reuse), reuseMru = run('mru', 3, SEQ.reuse);
  assert.ok(['C', 'D'].every((k) => reuseLru[3]!.cache.includes(k)));
  assert.ok(reuseLru.slice(4).every((r) => r.hit));
  reuseMru.forEach((r, i) => {
    if (!r.evicted) return;
    assert.equal(r.evicted, SEQ.reuse[i - 1], `request ${i + 1} evicts the item requested just before`);
    if (i + 1 < SEQ.reuse.length) assert.equal(SEQ.reuse[i + 1], r.evicted, `which request ${i + 2} asks for`);
  });
  assert.ok(reuseMru.slice(4).every((r) => !r.hit));
  assert.match(meta('reuse', 'rest').caption!, /all four repeats hit.*all four repeats miss/);
  // The loop's ending: "Four items do not fit in three slots". With four slots the loop fits,
  // and both policies hit on every repeat, so the gap needs a loop larger than the cache.
  for (const policy of ['lru', 'mru'] as const) assert.equal(run(policy, 4, SEQ.loop).filter((r) => r.hit).length, 4);
  assert.match(meta('loop', 'verdict').caption!, /MRU hits 3 times and LRU 0/);
  assert.match(meta('reuse', 'verdict').caption!, /LRU hits 4 times and MRU 0/);
});

test('the tutorial and worked examples print their sources exactly as checked in, with package imports', () => {
  const printed = DOCS.flatMap((doc) => docBlocks(ROOT, doc).map((b) => ({ ...b, doc })));
  for (const file of STARTER_FILES) assert.ok(printed.some(b => b.doc === 'docs/TUTORIAL.md' && b.file === `leap-year/${file}`), `missing leap-year/${file}`);
  for (const file of STARTER_FILES) assert.ok(printed.some((b) => b.doc === 'docs/WORKED-EXAMPLES.md' && b.file === `lru-mru/${file}`), `docs/WORKED-EXAMPLES.md prints lru-mru/${file}`);
  for (const file of ['script.md', 'model.ts', 'scene.ts']) assert.ok(printed.some((b) => b.doc === 'docs/WORKED-EXAMPLES.md' && b.file === `hanoi/${file}`), `docs/WORKED-EXAMPLES.md prints hanoi/${file}`);
  for (const b of printed) assert.equal(b.shown, b.source, `${b.doc} prints ${b.file} as checked in; run node tools/repo/docs-code.ts --write`);
});


test('the three short starts and their suggested edits change the recorded answer, route and code', async () => {
  const doc = readFileSync('docs/WORKED-EXAMPLES.md', 'utf8');
  const snippets = new Map([...doc.matchAll(/<!-- try (\w+) -->\n```ts\n([\s\S]*?)```/g)].map(m => [m[1]!, m[2]!]));
  const folder = await mkdtemp(join(tmpdir(), 'rayner-starts-'));
  try {
    await cp('scenes/explainers/token-bucket/fixtures/token-bucket-xtime.json', join(folder, 'calls.json'));
    const run = async (name: string, edit?: [string, string]) => {
      const source = snippets.get(name);
      assert.ok(source, name);
      const file = join(folder, name + '.ts');
      if (edit) assert.ok(source.includes(edit[0]), `${name} has an editable ${edit[0]}`);
      await writeFile(file, edit ? source.replace(...edit) : source);
      const { scenarios } = await collectProject(file, { capture: false });
      return scenarios[0]!;
    };
    const { trace: calls } = await run('trace');
    assertSteps(calls, ['r6', 'r7', 'r8']);
    assertStepState(calls, 'r7', { Status: 429, 'Tokens left': 0.5 });
    assert.match(calls.steps[0]!.meta.caption as string, /refill rate of 1 per second.*0\.5 s\?/);
    assert.equal(calls.steps[1]!.meta.caption, 'Less than one token was available.');
    const twice = (await run('trace', ['const rate = 1', 'const rate = 2'])).trace;
    assertStepState(twice, 'r7', { Status: 200, 'Tokens left': 0 });
    assert.match(twice.steps[0]!.meta.caption as string, /refill rate of 2 per second.*0\.5 s\?/);
    assert.equal(twice.steps[1]!.meta.caption, 'Spent a token.');

    const shifted = (await run('trace', ['const first = 6', 'const first = 7'])).trace;
    assertSteps(shifted, ['r7', 'r8', 'r9']);
    assert.equal(shifted.steps[0]!.meta.title, 'Request 7 at 0.5 s');
    const last = (await run('trace', ['const first = 6', 'const first = 10'])).trace;
    assertSteps(last, ['r10']);
    assertStepState(last, 'r10', { Status: 200, 'Tokens left': 3 });
    assert.equal(last.steps[0]!.meta.caption, 'Spent a token.');
    assertStepState(shifted, 'r7', { Status: 429, 'Tokens left': 0.5 });

    for (const hit of [true, false]) {
      const { Scene, trace } = await run('route', hit ? undefined : ['const hit = true', 'const hit = false']);
      const path = ['Request', 'Handler', 'KV cache'];
      const next = hit ? 'Reply' : 'Database';
      assertSteps(trace, ['lookup', 'next']);
      assertStepState(trace, 'lookup', { path });
      assertStepState(trace, 'next', { path: [...path, next] });
      assert.equal(trace.steps[0]!.meta.predict?.answer, next);
      const frame = await renderFrame(Scene, trace.steps[1]!.frame1);
      assert.ok(frame.familyMembers().some(m => m instanceof Text && m.text === next));
      assert.ok(pictureWordsAt(trace, 'next').full.includes([...path, next].join(' → ')));
    }
    for (const [n, limit, oldResult, newResult, edit] of comparisons) {
      const { trace: diff, Scene } = await run('diff', edit && [...edit]);
      assertStepState(diff, 'before', { n, limit });
      assertStepState(diff, 'after', { n, limit: limit + 1 });
      await verifyComparison(Scene, diff, n, limit, oldResult, newResult, false);
    }
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

// The skill's story guide sends an agent to these same three examples with one edit each. Each edit must name
// code the example has, and each check must name the step the example's test reads.
test('the skill\'s short experiments name code and steps the worked examples have', () => {
  const doc = readFileSync('docs/WORKED-EXAMPLES.md', 'utf8');
  const snippets = new Map([...doc.matchAll(/<!-- try (\w+) -->\n```ts\n([\s\S]*?)```/g)].map(m => [m[1]!, m[2]!]));
  const skill = readFileSync('skills/rayner-explainers/STORY.md', 'utf8');
  const rows = [...skill.matchAll(/^\| \[[^\]]+\]\(\.\.\/\.\.\/docs\/WORKED-EXAMPLES\.md#([\w-]+)\) \| (.+?) \| (.+?) \|$/gm)];
  const tries: Record<string, string> = { 'recorded-trace': 'trace', 'cache-route': 'route', 'code-diff': 'diff' };
  assert.deepEqual(rows.map(r => r[1]).sort(), Object.keys(tries).sort());
  for (const [, anchor, change, check] of rows) {
    const source = snippets.get(tries[anchor!]!)!;
    for (const [, code] of change!.matchAll(/`([^`]+)`/g)) {
      const declared = /^const (\w+) = /.exec(code!)?.[1], name = declared ?? (/^[A-Za-z_]\w*$/.test(code!) && !['true', 'false'].includes(code!) ? code : undefined);
      if (name) assert.match(source, declared ? new RegExp(`const ${name} = `) : new RegExp(`\\b${name}\\b`), `${anchor}: the skill's edit names ${code}`);
    }
    // The recorded trace names its steps from the request number: `r${n}`.
    for (const [, step] of check!.matchAll(/`([^`]+)`/g)) assert.ok(source.includes(`'${step}'`) || (/^r\d+$/.test(step!) && source.includes('`r${')), `${anchor}: the skill checks step ${step}`);
  }
});

const comparisons = [
  [5, 5, false, true, undefined],
  [4, 5, true, true, ['const n = 5', 'const n = 4']],
  [5.5, 5, false, true, ['const n = 5', 'const n = 5.5']],
  [6, 5, false, false, ['const n = 5', 'const n = 6']],
  [5, 7, true, true, ['const limit = 5', 'const limit = 7']],
] as const;

async function verifyComparison(Scene: SceneClass, diff: Awaited<ReturnType<typeof traceScene>>,
  n: number, limit: number, oldResult: boolean, newResult: boolean, standalone: boolean) {
  const before = `n < ${limit}  // ${oldResult}`, after = `n < ${limit + 1}  // ${newResult}`;
  assert.ok(pictureWordsAt(diff, 'before').full.includes(before));
  assert.ok(pictureWordsAt(diff, 'after').full.includes(after));
  const frame = await renderFrame(Scene, diff.steps[1]!.frame1);
  const code = (standalone ? frame.mobjects : frame.familyMembers()).filter(m => m instanceof Code);
  assert.equal(code.length, 1);
  assert.deepEqual(code[0]!.lines.map(line => line.text), [`const n = ${n}`, after]);
  const initial = await renderFrame(Scene, diff.steps[0]!.frame1);
  const original = (standalone ? initial.mobjects : initial.familyMembers()).filter(m => m instanceof Code);
  assert.equal(original.length, 1);
  assert.deepEqual(original[0]!.lines.map(line => line.text), [`const n = ${n}`, before]);
  const [x, y] = original[0]!.lines[0]!.anchorPoint();
  const [u, v] = code[0]!.lines[0]!.anchorPoint();
  assert.ok(Math.hypot(u - x, v - y) < 1e-8, `unchanged input moved from ${x},${y} to ${u},${v}`);
}

// The public examples now use a flow and a code panel. Keep the original
// diagram walk and standalone code replacement as independent rendering checks.
test('a Mermaid walk records each hop and keeps the selected final link marked', async () => {
  await loadFonts();
  const snapshots = await loadSnapshots('scenes/explainers/mr-cache');
  for (const hit of [true, false]) {
    const Scene = bindSnapshots(production({
      style: 'hand-drawn',
      async *construct(s) {
        yield { id: 'lookup', title: 'Cache lookup', caption: 'Where does the request go?' };
        const d = await s.show({ source: `graph LR
Request[Request] --> H[Handler]
H --> KV[KV cache]
KV -->|miss| D1[(D1)]
KV -->|hit| Reply[Reply]
D1 --> Reply` });
        await d.walk([['Request', 'H'], ['H', 'KV']]);
        yield { id: 'next', title: 'The next hop', caption: 'Which link did the token take?' };
        const hop = [['KV', hit ? 'Reply' : 'D1']] as const;
        await d.walk(hop);
        s.diagramView(d, () => ({ marks: d.trail(hop) }));
      },
    }), snapshots);
    const route = await traceScene(Scene);
    const walks = route.steps.flatMap(s => s.evidence ?? []).filter(e => e.kind === 'diagram-walk');
    assert.deepEqual(walks.map(e => [e.from, e.to]), [['Request', 'H'], ['H', 'KV'], ['KV', hit ? 'Reply' : 'D1']]);
    // A mark added after the final frame can appear in the trace but never reach a reader.
    const frame = await renderFrame(Scene, route.steps.at(-1)!.frame1);
    const travelled = [hit ? 'KV cache → Reply: hit' : 'KV cache → D1: miss'];
    assert.partialDeepStrictEqual(frame.derivedJson().picture, { entries: [{ marked: { travelled } }] });
  }
});

test('TransformDiff records the edit and replaces one code block without moving its unchanged input', async () => {
  await loadFonts();
  for (const [n, limit, oldResult, newResult] of comparisons) {
    const Scene = production({
      async *construct() {
        const code = (bound: number) => new Code([
          `const n = ${n}`, `n < ${bound}  // ${n < bound}`,
        ], { fontSize: 0.6 });
        const before = code(limit), after = code(limit + 1).alignTo(before, [-1, 0]);
        yield { id: 'before', draw: before, title: 'Does the input pass?', caption: 'Would a higher limit help?' };
        yield { id: 'after', title: 'Raise the limit', caption: 'Which inputs now pass?' };
        await this.play(new TransformDiff(before, after));
      },
    });
    const diff = await traceScene(Scene);
    assert.ok(diff.steps[1]!.evidence?.some(e => e.kind === 'diff'));
    await verifyComparison(Scene, diff, n, limit, oldResult, newResult, true);
  }
});

test('Hanoi initialises frame zero from the bound disk setting', async () => {
  const project = await collectProject('scenes/tutorial/hanoi/', { write: false });
  assert.deepEqual(project.scenarios.map(s => s.values.disks), project.Scene.settings![0]!.options.map(o => o.value));
  for (const { values, Scene, trace } of project.scenarios) {
    const scene = await renderFrame(Scene, 0);
    assert.deepEqual(scene.stateJson(), trace.steps[0]!.before);
    assert.equal((scene.stateJson().pegs as number[][])[0]!.length, Number(values.disks));
  }
});
