// rayner check's folder evidence (tools/lib/explain-evidence.ts): the model test it runs, the reader
// questions' answers it computes from the model, and the files the script's Checked against line names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, mkdir, rm, writeFile, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { checkedAgainstFiles, compareAnswers, namedPaths, runModelTest } from '../tools/lib/explain-evidence.ts';
import { intentMeta, parseIntent } from '../explain/intent.ts';
import { TEST_SCENES } from './lib/scene-inventory.ts';

async function folder(files: Record<string, string>): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'rayner-evidence-'));
  for (const [name, text] of Object.entries(files)) {
    await mkdir(join(dir, name, '..'), { recursive: true });
    await writeFile(join(dir, name), text);
  }
  return dir;
}

test('the model test beside the scene runs in a child process: its count, and each failing test by name and first lines', async () => {
  const dir = await folder({
    'model.test.ts': [
      "import { test, describe } from 'node:test';",
      "import assert from 'node:assert/strict';",
      "import { isRefusal } from 'rayner/model';",
      "test('holds', () => assert.equal(isRefusal({ refused: 'no' }), false));",
      "describe('a suite', () => { test('fails', () => assert.equal(1 + 1, 3)); test('also holds', () => {}); });",
      "test.skip('skipped', () => {});",
    ].join('\n'),
  });
  try {
    // From a folder with no Rayner installed, `rayner` is the Rayner running the check.
    const report = await runModelTest(join(dir, 'scene.ts'));
    assert.equal(report?.tests, 3);
    assert.equal(report?.passed, 2);
    assert.equal(report?.skipped, 1, 'the skipped test is counted apart');
    assert.equal(report?.failed.length, 1);
    assert.match(report!.failed[0]!, /^a suite > fails \(Expected values to be strictly equal: 2 !== 3\)$/);
    assert.equal(await runModelTest(join(tmpdir(), 'no-such-explainer', 'scene.ts')), undefined, 'no model test, no report');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a present model test must report a test result or an explicit skip or todo', async () => {
  const dir = await folder({ 'model.test.ts': "import { describe } from 'node:test'; describe('no cases', () => {});" });
  try {
    const run = () => runModelTest(join(dir, 'scene.ts'));
    const empty = await run();
    assert.equal(empty!.tests, 0);
    assert.equal(empty!.skipped, 0);
    assert.equal(empty!.failed.length, 1);
    assert.match(empty!.failed[0]!, /no test results.*node --test model\.test\.ts/);

    await writeFile(join(dir, 'model.test.ts'), "import test from 'node:test'; test.skip('optional'); test.todo('later');");
    const skipped = await run();
    assert.deepEqual([skipped!.tests, skipped!.passed, skipped!.skipped, skipped!.failed], [0, 0, 2, []]);

    await writeFile(join(dir, 'model.test.ts'), "import test from 'node:test'; import assert from 'node:assert/strict'; test('sum', () => assert.equal(1 + 1, 2));");
    const passed = await run();
    assert.deepEqual([passed!.tests, passed!.passed, passed!.skipped, passed!.failed], [1, 1, 0, []]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('model failures show both sides of a Node comparison, even after a shared prefix', async () => {
  const dir = await folder({
    'model.test.ts': [
      "import test from 'node:test';",
      "import assert from 'node:assert/strict';",
      "test('letter', () => assert.deepEqual({bytes:1}, {bytes:2}, 'UTF-8'));",
      "test('reorder', () => assert.deepEqual([1,9,10], [1,10,9]));",
      "test('nested', () => assert.deepEqual({x:[false]}, {x:[true]}));",
      "test('wrap', () => assert.deepEqual({x:'a\\nb'}, {x:'a\\nc'}));",
      "test('prefix', () => assert.deepEqual({x:'x'.repeat(700)+'A'}, {x:'x'.repeat(700)+'B'}));",
      "test('tail', () => assert.deepEqual(Array(40).fill(0), [...Array(39).fill(0), 42]));",
      "test('emoji', () => assert.deepEqual('🌿'.repeat(99)+'X', '🌿'.repeat(99)+'Y'));",
      "test('huge', () => assert.deepEqual('x'.repeat(20000)+'A', 'x'.repeat(20000)+'B'));",
      "test('hidden', () => assert.deepEqual({s:'x'.repeat(20000)+'A'}, {s:'x'.repeat(20000)+'B'}));",
      "test('ordinary', () => { throw new Error('reason\\n+ actual - expected\\n+ detail'); });",
    ].join('\n'),
  });
  try {
    const report = await runModelTest(join(dir, 'scene.ts'));
    assert.equal(report!.failed.length, 10);
    const [letter, reorder, nested, wrap, prefix, tail, emoji, huge, hidden, ordinary] = report!.failed;
    assert.equal(letter, 'letter (UTF-8 · actual { bytes: 1 } · expected { bytes: 2 })');
    assert.match(reorder!, /actual \[ 1, 9, 10 \] · expected \[ 1, 10, 9 \]/);
    assert.match(nested!, /actual .*false.*expected .*true/);
    assert.match(wrap!, /actual .*a\\nb.*expected .*a\\nc/);
    assert.ok(prefix!.length < 400);
    assert.match(prefix!, /actual …x+A.*expected …x+B.*node --test model\.test\.ts/);
    assert.match(tail!, /actual .*0.*expected .*42.*node --test model\.test\.ts/);
    assert.match(emoji!, /actual …🌿+X.*expected …🌿+Y.*node --test/u);
    for (const message of [huge!, hidden!]) {
      assert.ok(message.length < 400);
      assert.match(message, /node --test model\.test\.ts/);
      assert.doesNotMatch(message, /actual …x+.*expected …x+/);
    }
    assert.equal(ordinary, 'ordinary (reason + actual - expected + detail)');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a model test that cannot load fails the run, saying so', async () => {
  const dir = await folder({ 'model.test.ts': "import { nothing } from './missing.ts';\nnothing();\n" });
  try {
    const report = await runModelTest(join(dir, 'scene.ts'));
    assert.equal(report?.passed, 0);
    assert.equal(report?.failed.length, 1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('answers.ts holds the script’s answer and its reader questions’ answers, by number or by question, as the answer gate compares them', async () => {
  const meta = {
    answer: 'Seven moves',
    questions: [
      { question: 'How many for 4 disks?', answer: '15: the three-disk tower twice, and disk 4 once.' },
      { question: 'And for five?', answer: '31.' },
    ],
  };
  const scene = join(import.meta.dirname, 'scene.ts'); // a folder with answers.ts: this one has none
  assert.equal(await compareAnswers(scene, meta, async () => ({})), undefined);
  const dir = await folder({ 'answers.ts': '' });
  try {
    const at = join(dir, 'scene.ts');
    const n = 4;
    const right = await compareAnswers(at, meta, async () => ({
      answer: () => 'seven moves.',
      questions: { 1: () => ({ question: `How many for ${n} disks?`, answer: `${2 ** n - 1}: the three-disk tower twice, and disk ${n} once` }), 'And for five?': () => `${2 ** 5 - 1}` },
    }));
    assert.deepEqual(right?.problems, []);
    assert.equal(right?.compared, 3);
    const wrong = await compareAnswers(at, meta, async () => ({
      answer: () => 'Eight moves',
      questions: { 1: () => ({ question: 'How many for three disks?', answer: '15: the three-disk tower twice, and disk 4 once.' }), 2: () => '32', 3: () => 'none', 'And for six?': () => '63', },
    }));
    assert.deepEqual(wrong?.problems, [
      'The answer: script.md says "Seven moves", the model gives "Eight moves"',
      'Question 1: script.md says "How many for 4 disks?", the model gives "How many for three disks?"',
      'The answer to question 2 ("And for five?"): script.md says "31.", the model gives "32"',
      'answers.ts computes question 3, and the script asks 2',
      'answers.ts computes the answer to "And for six?", and the script asks no such question',
    ]);
    const empty = await compareAnswers(at, meta, async () => ({ answers: {} }));
    assert.deepEqual(empty?.problems, ['answers.ts exports neither answer nor questions']);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('backticked filenames and slash paths name local evidence; code expressions, URLs and packages do not', async () => {
  assert.deepEqual(
    namedPaths('XState in `fixtures/x.json` and `model.test.ts`; `rate.NewLimiter(r, 5).AllowN`, `req.ip`, `hd2ae`, `int(\'²\')`, `oracle/token-bucket/`, `gone.parquet`, `sample.custom-suffix`, `./LICENSE`, `.env`, `résumé.données`, `https://example.com/a.json` and `x@1.0`'),
    ['fixtures/x.json', 'model.test.ts', 'req.ip', 'oracle/token-bucket/', 'gone.parquet', 'sample.custom-suffix', './LICENSE', '.env', 'résumé.données'],
  );
  const dir = await folder({ 'model.test.ts': '', 'fixtures/x.json': '{}', 'oracle/run.py': '' });
  try {
    const at = join(dir, 'scene.ts');
    assert.deepEqual(await checkedAgainstFiles(at, 'Its vectors in `fixtures/x.json`, run by `oracle/run.py`, in `model.test.ts`; the folder `oracle/`.'), {
      files: ['fixtures/x.json', 'oracle/run.py', 'model.test.ts', 'oracle/'],
      problems: [],
    });
    const { problems } = (await checkedAgainstFiles(at, 'In `test/explain-x.test.ts`, `../lib/format.ts` and `/etc/hosts.txt`.'))!;
    assert.equal(problems.length, 3);
    assert.match(problems[0]!, /^`test\/explain-x\.test\.ts` is not in the explainer's folder/);
    assert.match(problems[1]!, /^`\.\.\/lib\/format\.ts` is outside the explainer's folder/);
    assert.match(problems[2]!, /^`\/etc\/hosts\.txt` is outside the explainer's folder/);
    assert.equal(await checkedAgainstFiles(at, undefined), undefined, 'no intent, nothing to hold');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('evidence resolves inside the canonical folder, including internal symlinks, and admits only files and folders', async () => {
  const root = await folder({ 'scene/scene.ts': '', 'scene/ordinary.parquet': 'rows', 'outside.json': '{}' });
  try {
    const dir = join(root, 'scene');
    await mkdir(join(dir, 'evidence'));
    await symlink('ordinary.parquet', join(dir, 'inside.parquet'));
    await symlink('../outside.json', join(dir, 'outside.json'));
    await symlink('evidence', join(dir, 'folder-link'));
    await symlink('missing.parquet', join(dir, 'broken.parquet'));
    await mkdir(join(root, 'peer', 'inner'), { recursive: true });
    await writeFile(join(root, 'peer', 'ordinary.parquet'), 'outside rows');
    await symlink('../peer/inner', join(dir, 'nested'));
    const report = (await checkedAgainstFiles(join(dir, 'scene.ts'), '`ordinary.parquet`, `inside.parquet`, `./folder-link`, `outside.json`, `gone.parquet`, `broken.parquet`, `../outside.json`'))!;
    assert.equal(report.files.length, 7);
    assert.equal(report.problems.length, 4);
    assert.match(report.problems[0]!, /^`outside.json` resolves outside/);
    assert.match(report.problems[1]!, /^`gone.parquet` is not in/);
    assert.match(report.problems[2]!, /^`broken.parquet` is not in/);
    assert.match(report.problems[3]!, /^`\.\.\/outside.json` is outside/);
    await symlink(dir, join(root, 'scene-alias'));
    assert.deepEqual((await checkedAgainstFiles(join(root, 'scene-alias', 'scene.ts'), '`inside.parquet`, `./folder-link`'))?.problems, []);
    assert.deepEqual((await checkedAgainstFiles(join(dir, 'scene.ts'), '`evidence/../ordinary.parquet`, `folder-link/../ordinary.parquet`, `evidence/`'))?.problems, []);
    const literal = (await checkedAgainstFiles(join(dir, 'scene.ts'), '`nested/../ordinary.parquet`, `missing/../ordinary.parquet`, `ordinary.parquet/`'))!;
    assert.equal(literal.problems.length, 3);
    assert.match(literal.problems[0]!, /^`nested\/\.\.\/ordinary.parquet` resolves outside/);
    assert.match(literal.problems[1]!, /^`missing\/\.\.\/ordinary.parquet` is not in/);
    assert.match(literal.problems[2]!, /^`ordinary.parquet\/` is not in/);
    if (process.platform !== 'win32') {
      execFileSync('mkfifo', [join(dir, 'stream.parquet')]);
      assert.match((await checkedAgainstFiles(join(dir, 'scene.ts'), '`stream.parquet`'))!.problems[0]!, /not a regular file or folder/);
    }
  } finally { await rm(root, { recursive: true, force: true }); }
});

const dirs = [...TEST_SCENES.map((e) => `scenes/explainers/${e.id}`), 'scenes/tutorial/breaker', 'scenes/tutorial/door', 'scenes/tutorial/hanoi', 'scenes/tutorial/leap-year', 'scenes/tutorial/lru-mru', 'scenes/tutorial/sort-as-text'];

test('every explainer’s Checked against line names its evidence by files in its own folder, each there', async () => {
  const named: string[] = [];
  for (const dir of dirs) {
    const file = join(dir, 'script.md');
    const { checkedAgainst } = intentMeta(parseIntent(readFileSync(file, 'utf8'), file)!);
    const report = await checkedAgainstFiles(join(dir, 'scene.ts'), checkedAgainst);
    assert.deepEqual(report?.problems, [], dir);
    assert.ok(report!.files.length > 0, `${dir}: Checked against names no file of the folder`);
    named.push(...report!.files.map((f) => `${dir}/${f}`));
  }
  assert.ok(named.length >= dirs.length, `${named.length} files named`);
});

test('catalogue and tutorials grade their evidence and name what was checked, with all four grades in the catalogue', () => {
  const grades: Record<string, string[]> = {};
  for (const dir of dirs) {
    const file = join(dir, 'script.md');
    const { checkedAgainst, grounding } = intentMeta(parseIntent(readFileSync(file, 'utf8'), file)!);
    assert.ok(grounding, `${file}: add - **Grounding:** live | recorded | read | none, then a colon and what was checked`);
    if (grounding.grade !== 'none') assert.ok(grounding.subject && grounding.subject.length <= 120, `${file}: a ${grounding.grade} grade names the system it checked, in at most 120 characters`);
    if (/^nothing external/i.test(checkedAgainst)) assert.equal(grounding.grade, 'none', `${file}: Checked against says nothing external was checked`);
    if (grounding.grade === 'none') assert.match(checkedAgainst, /nothing external/i, `${file}: a none grade's Checked against line says nothing external was checked`);
    if (dir.startsWith('scenes/explainers/')) (grades[grounding.grade] ??= []).push(dir);
  }
  assert.ok(grades.live?.length && grades.recorded?.length && grades.read?.length && grades.none?.length, JSON.stringify(grades));
});
