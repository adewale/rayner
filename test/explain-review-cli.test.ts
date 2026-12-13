// The public CLI owns early collection failures, before reviewScene receives a Project.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from '../tools/lib/explain-project.ts';

const source = `import{Scene,Text}from'rayner';export default class Example extends Scene{static meta={id:'cli-review',title:'CLI review'};async construct(){await this.step('one',{caption:'A visible answer.'});this.add(new Text('Answer'));await this.wait(.1);}}`;
const cli = (cwd: string, ...args: string[]) => spawnSync(process.execPath, [join(ROOT, 'tools/explain.ts'), ...args], { cwd, encoding: 'utf8', timeout: 120000 });
const absent = (file: string) => assert.rejects(readFile(file), { code: 'ENOENT' });

test('review CLI invalidates explicit markers before syntax and model failures and preserves the reviewed page', {
  skip: !process.env.EXPLAIN_BROWSER && 'set EXPLAIN_BROWSER=1 for public CLI review and Chromium', timeout: 180000,
}, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rayner-review-cli-'));
  try {
    const file = join(dir, 'scene.ts'), output = join(dir, 'review'), marker = join(output, 'review.json');
    await writeFile(file, source);
    const passed = cli(dir, 'review', file, '--out', output);
    assert.equal(passed.status, 0, passed.stderr);
    const receipt = await readFile(marker), page = await readFile(join(output, 'scene.html'));
    await writeFile(file, 'export default class { syntax !!!');
    const syntax = cli(dir, 'review', file, '--out', output);
    assert.equal(syntax.status, 1, syntax.stderr);
    assert.match(syntax.stderr, /Expected|Unexpected|syntax/i);
    await absent(marker);
    assert.deepEqual(await readFile(join(output, 'scene.html')), page);

    // Restore the actual historical receipt, then fail a later gate on the same valid scene.
    await writeFile(file, source);
    await writeFile(marker, receipt);
    await writeFile(join(dir, 'model.test.ts'), `import{test}from'node:test';import assert from'node:assert/strict';test('deliberate model failure',()=>assert.fail('model inverse control'));`);
    const model = cli(dir, 'review', file, '--out', output);
    assert.equal(model.status, 1, model.stderr);
    assert.match(model.stderr, /deliberate model failure|model inverse control/);
    await absent(marker);
    assert.deepEqual(await readFile(join(output, 'scene.html')), page);
    await rm(join(dir, 'model.test.ts'));

    const published = join(dir, 'public', 'answer.html'), adjacent = published + '.review.json';
    const fileReview = cli(dir, 'review', file, '--out', published);
    assert.equal(fileReview.status, 0, fileReview.stderr);
    const known = JSON.parse(await readFile(adjacent, 'utf8'));
    assert.equal(known.artifact, published);
    assert.equal(known.reportFile, join(dir, 'out/review/cli-review/review.json'));
    assert.deepEqual(JSON.parse(await readFile(known.reportFile, 'utf8')), known);
    const publishedPage = await readFile(published);
    await writeFile(file, 'export default class { syntax !!!');
    assert.equal(cli(dir, 'review', file, '--out', published).status, 1);
    await absent(adjacent);
    await absent(known.reportFile);
    assert.deepEqual(await readFile(published), publishedPage);

    await writeFile(file, source);
    const inferred = cli(dir, 'review', file);
    assert.equal(inferred.status, 0, inferred.stderr);
    const lastSuccess = await readFile(known.reportFile);
    await writeFile(file, 'export default class { syntax !!!');
    assert.equal(cli(dir, 'review', file).status, 1);
    assert.deepEqual(await readFile(known.reportFile), lastSuccess, 'without an explicit destination the metadata id is unknown until collection; this is last-success evidence');
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('review CLI clears sidecars while preserving untrusted or unreadable remembered targets', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rayner-review-marker-'));
  try {
    const file = join(dir, 'scene.ts'), artifact = join(dir, 'answer.html'), external = join(dir, 'external');
    await writeFile(file, 'export default class { syntax !!!');
    await writeFile(artifact, 'historical reviewed page');
    await mkdir(join(dir, 'out/review'), { recursive: true });
    await mkdir(external);
    await writeFile(join(external, 'review.json'), 'unrelated report');
    await symlink(external, join(dir, 'out/review/forged'));
    await writeFile(artifact + '.review.json', JSON.stringify({ artifact, reportFile: join(dir, 'out/review/forged/review.json') }));
    assert.equal(cli(dir, 'review', file, '--out', artifact).status, 1);
    await absent(artifact + '.review.json');
    const unreadable = join(dir, 'out/review/retained/review.json');
    await mkdir(unreadable, { recursive: true });
    await writeFile(join(unreadable, 'keep.txt'), 'unrelated directory contents');
    await writeFile(artifact + '.review.json', JSON.stringify({ artifact, reportFile: unreadable }));
    const changedType = cli(dir, 'review', file, '--out', artifact);
    assert.equal(changedType.status, 1, changedType.stderr);
    assert.match(changedType.stderr, /EISDIR|illegal operation on a directory/i);
    await absent(artifact + '.review.json');
    assert.equal(await readFile(join(unreadable, 'keep.txt'), 'utf8'), 'unrelated directory contents');
    await writeFile(artifact + '.review.json', JSON.stringify({ artifact, sourceHash: 'legacy sidecar without reportFile' }));
    assert.equal(cli(dir, 'review', file, '--out', artifact).status, 1);
    await absent(artifact + '.review.json');
    assert.equal(await readFile(join(unreadable, 'keep.txt'), 'utf8'), 'unrelated directory contents');
    assert.equal(await readFile(artifact, 'utf8'), 'historical reviewed page');
    assert.equal(await readFile(join(external, 'review.json'), 'utf8'), 'unrelated report');
    const unrelated = join(dir, 'out/review/unrelated/review.json');
    await mkdir(join(unrelated, '..'));
    const unrelatedText = JSON.stringify({ artifact: join(dir, 'other.html'), reportFile: unrelated });
    await writeFile(unrelated, unrelatedText);
    await writeFile(artifact + '.review.json', JSON.stringify({ artifact, reportFile: unrelated }));
    assert.equal(cli(dir, 'review', file, '--out', artifact).status, 1);
    await absent(artifact + '.review.json');
    assert.equal(await readFile(unrelated, 'utf8'), unrelatedText, 'even an in-root remembered report must bind this artifact');
    await writeFile(artifact + '.review.json', 'malformed JSON');
    assert.equal(cli(dir, 'review', file, '--out', artifact).status, 1);
    await absent(artifact + '.review.json');
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('review CLI invalidates known success before loading unavailable browser dependencies', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rayner-review-install-'));
  try {
    const file = join(dir, 'scene.ts'), output = join(dir, 'review');
    await writeFile(file, source);
    await mkdir(output);
    await writeFile(join(output, 'review.json'), 'historical success marker');
    await writeFile(join(output, 'scene.html'), 'historical page');
    const hook = `export async function resolve(s,c,next){if(s==='playwright-core')throw Object.assign(new Error("Cannot find package 'playwright-core'"),{code:'ERR_MODULE_NOT_FOUND'});return next(s,c)}`;
    const register = `import{register}from'node:module';register(${JSON.stringify('data:text/javascript,' + encodeURIComponent(hook))});`;
    const result = spawnSync(process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(register), join(ROOT, 'tools/explain.ts'), 'review', file, '--out', output], { cwd: dir, encoding: 'utf8', timeout: 30000 });
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /needs playwright-core/);
    await absent(join(output, 'review.json'));
    assert.equal(await readFile(join(output, 'scene.html'), 'utf8'), 'historical page');
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('check CLI accepts ordinary evidence and internal aliases but rejects sibling symlinks and absent arbitrary suffixes', { timeout: 120000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rayner-evidence-cli-'));
  try {
    const scene = join(dir, 'machine');
    const initialized = cli(dir, 'init', '--machine', scene);
    assert.equal(initialized.status, 0, initialized.stderr);
    const scriptFile = join(scene, 'script.md'), script = await readFile(scriptFile, 'utf8');
    const cite = async (names: string[]) => {
      const paths = names.map(name => '`' + name + '`').join(', ');
      await writeFile(scriptFile, script.replace(/(\*\*Checked against:\*\*[^\n]*)/, '$1 Additional local evidence: ' + paths + '.'));
    };
    await writeFile(join(scene, 'ordinary.parquet'), 'independent local rows');
    await writeFile(join(dir, 'external.parquet'), 'sibling rows');
    await symlink('ordinary.parquet', join(scene, 'inside.parquet'));
    await symlink('../external.parquet', join(scene, 'outside.parquet'));
    await mkdir(join(dir, 'peer/inner'), { recursive: true });
    await writeFile(join(dir, 'peer/ordinary.parquet'), 'sibling rows');
    await symlink('../peer/inner', join(scene, 'nested'));
    await mkdir(join(scene, 'evidence'));
    await symlink('evidence', join(scene, 'folder-link'));
    // Check one real project with multiple citations, without rebuilding it for each alias.
    const accepted = ['ordinary.parquet', 'inside.parquet', 'evidence/../ordinary.parquet', 'folder-link/../ordinary.parquet', 'evidence/'];
    await cite(accepted);
    const checked = cli(dir, 'check', scene, '--out', join(dir, 'checks'), '--json');
    assert.equal(checked.status, 0, checked.stderr);
    const report = JSON.parse(checked.stdout);
    assert.ok(Array.isArray(report.checkedAgainst));
    for (const name of accepted) assert.ok(report.checkedAgainst.includes(name), name);
    assert.equal(report.model.passed, 2);

    const reject = async (expected: Record<string, string>) => {
      await cite(Object.keys(expected));
      const failed = cli(dir, 'check', scene, '--out', join(dir, 'checks'));
      assert.equal(failed.status, 1, failed.stderr);
      for (const [path, reason] of Object.entries(expected)) {
        assert.ok(failed.stderr.includes('`' + path + '` ' + reason + " the explainer's folder"), failed.stderr);
      }
    };
    // Each failure class must be sufficient alone. A mixed list must pair every path with its own reason.
    await reject({ 'outside.parquet': 'resolves outside' });
    await reject({ 'missing.unlisted-suffix': 'is not in' });
    await reject({
      'gone.parquet': 'is not in',
      'nested/../ordinary.parquet': 'resolves outside',
      'missing/../ordinary.parquet': 'is not in',
      'ordinary.parquet/': 'is not in',
    });
  } finally { await rm(dir, { recursive: true, force: true }); }
});
