// The dated motion audits left the source tree but stay in its history (docs/evidence/README.md), at
// the last commit of #115 that carried them, which main reaches through that pull request's merge.
// The tree keeps one Git object hash per bundle in docs/evidence/archive.json: these tests hold that
// commit to those hashes, the index to the manifest, and the archive's corrections to the repository.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
interface Unpushed { file: string; cites: string; note: string; repository: string[] }
interface Bundle { name: string; type: 'tree' | 'blob'; hash: string; title: string; unpushedCommits?: Unpushed[] }
const manifest = JSON.parse(readFileSync(join(ROOT, 'docs/evidence/archive.json'), 'utf8')) as {
  repository: string; commit: string; pullRequest: number; bundles: Bundle[];
};
const git = (...args: string[]) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const resolves = (rev: string) => { try { git('cat-file', '-e', rev); return true; } catch { return false; } };
const shallow = git('rev-parse', '--is-shallow-repository') === 'true';
const SHALLOW = shallow && 'a shallow clone does not hold the archive commit; CI checks out full history (fetch-depth: 0)';

type Git = (...args: string[]) => string;
/** Observed publication reachability, not proof that an object was never pushed anywhere.
 * Detached worktrees and reflogs may retain private objects. Origin refs and official release /
 * provenance tags name the published history known to this clone. Without origin refs, use main
 * and the tested ancestry as a local fallback rather than treating every retained object as public.
 */
function observedPublishedRefs(run: Git, revision: string): string[] {
  let commit: string;
  try { commit = run('rev-parse', '--verify', `${revision}^{commit}`); } catch { return []; }
  const prefixes = ['refs/remotes/origin', 'refs/tags'];
  const refs = run('for-each-ref', '--format=%(refname)', ...prefixes).split('\n').filter(Boolean);
  const official = (ref: string) => ref.startsWith('refs/remotes/origin/') || ref.startsWith('refs/tags/provenance/') ||
    /^refs\/tags\/v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(ref);
  const reached = run('for-each-ref', '--contains', commit, '--format=%(refname)', ...prefixes).split('\n').filter(official);
  if (!refs.some(ref => ref.startsWith('refs/remotes/origin/'))) {
    for (const ref of ['refs/heads/main', 'HEAD']) {
      try { run('merge-base', '--is-ancestor', commit, ref); reached.push(ref); } catch { /* not in this ancestry */ }
    }
  }
  return reached;
}
function assertNoPublishedReachability(run: Git, revision: string, where: string): void {
  assert.deepEqual(observedPublishedRefs(run, revision), [], `${revision} is reachable from known published refs or the no-remote ancestry fallback; review the correction on ${where}`);
}

test('the archive commit is in the history of this checkout, so no branch is needed to keep it', { skip: SHALLOW }, () => {
  assert.ok(resolves(`${manifest.commit}^{commit}`), `the archive commit ${manifest.commit} is not in this clone`);
  assert.doesNotThrow(() => git('merge-base', '--is-ancestor', manifest.commit, 'HEAD'), `${manifest.commit} is not an ancestor of HEAD; it must stay reachable from main`);
});

test('every entry archived from docs/evidence is recorded, each with its Git object hash at the archive commit', { skip: SHALLOW }, () => {
  const archived = git('ls-tree', manifest.commit, 'docs/evidence/').split('\n').map((line) => {
    const [meta, path] = line.split('\t') as [string, string];
    const [, type, hash] = meta.split(' ');
    return { name: path.replace('docs/evidence/', ''), type, hash };
  });
  // What was there and is no longer in the source tree is what the archive holds.
  const gone = archived.filter(({ name }) => !existsSync(join(ROOT, 'docs/evidence', name)));
  assert.deepEqual(gone, manifest.bundles.map(({ name, type, hash }) => ({ name, type, hash })));
});

test('archived bundles stay out of the source tree, and the index links each at the archive commit', () => {
  const index = readFileSync(join(ROOT, 'docs/evidence/README.md'), 'utf8');
  for (const { name } of manifest.bundles) {
    assert.ok(!existsSync(join(ROOT, 'docs/evidence', name)), `docs/evidence/${name} is archived in history; do not commit it to the source tree again`);
    assert.ok(index.includes(`(https://github.com/${manifest.repository}/tree/${manifest.commit}/docs/evidence/${name})`), `docs/evidence/README.md does not link ${name} at ${manifest.commit}`);
  }
});

test('each correction names a real archived citation absent from known published history, and repository commits that exist', { skip: SHALLOW }, () => {
  const index = readFileSync(join(ROOT, 'docs/evidence/README.md'), 'utf8');
  for (const bundle of manifest.bundles)
    for (const n of bundle.unpushedCommits ?? []) {
      const where = `${bundle.name}/${n.file}`;
      assert.ok(git('show', `${manifest.commit}:docs/evidence/${where}`).includes(n.cites), `${where} does not cite ${n.cites}`);
      assertNoPublishedReachability(git, n.cites, where);
      for (const sha of n.repository) assert.ok(resolves(`${sha}^{commit}`), `${where}: the note names ${sha}, which is not a commit here`);
      assert.ok(index.includes(`\`${where}\` cites \`${n.cites.slice(0, 8)}\``), `docs/evidence/README.md does not carry the note on ${where}`);
    }
});

test('archive corrections distinguish retained private objects from remote, release-tag, provenance-tag and fallback ancestry reachability', () => {
  const folder = mkdtempSync(join(tmpdir(), 'rayner-archive-git-'));
  const run: Git = (...args) => execFileSync('git', ['-c', 'user.name=Archive fixture', '-c', 'user.email=archive@example.invalid', '-c', 'commit.gpgSign=false', '-c', 'tag.gpgSign=false', ...args], { cwd: folder, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  try {
    run('init', '--initial-branch=main');
    run('commit', '--allow-empty', '-m', 'published base');
    const base = run('rev-parse', 'HEAD');
    run('switch', '-c', 'private');
    run('commit', '--allow-empty', '-m', 'retained private object');
    const privateCommit = run('rev-parse', 'HEAD');
    run('commit', '--allow-empty', '-m', 'descendant used by publication controls');
    const privateTip = run('rev-parse', 'HEAD');
    run('switch', 'main');
    run('branch', '-D', 'private');
    assert.doesNotThrow(() => run('cat-file', '-e', `${privateCommit}^{commit}`), 'the private object is really retained');
    assertNoPublishedReachability(run, privateCommit, 'private fixture');
    const missing = 'f'.repeat(40);
    assert.throws(() => run('cat-file', '-e', `${missing}^{commit}`));
    assertNoPublishedReachability(run, missing, 'missing fixture');

    run('update-ref', 'refs/remotes/origin/main', privateTip);
    assert.throws(() => assertNoPublishedReachability(run, privateCommit, 'remote fixture'), /known published refs/);
    run('update-ref', 'refs/remotes/origin/main', base);
    run('switch', '--detach', privateCommit);
    assertNoPublishedReachability(run, privateCommit, 'private tested ancestry with origin present');
    run('switch', 'main');
    run('update-ref', '-d', 'refs/remotes/origin/main');

    run('tag', '-a', 'v1.0.0', privateTip, '-m', 'official release fixture');
    assert.throws(() => assertNoPublishedReachability(run, privateCommit, 'release fixture'), /known published refs/);
    run('tag', '-d', 'v1.0.0');
    run('tag', 'provenance/fixture', privateTip);
    assert.throws(() => assertNoPublishedReachability(run, privateCommit, 'provenance fixture'), /known published refs/);
    run('tag', '-d', 'provenance/fixture');
    run('tag', 'private/fixture', privateCommit);
    assertNoPublishedReachability(run, privateCommit, 'private tag fixture');

    run('switch', '--detach', base);
    run('update-ref', 'refs/heads/main', privateTip);
    assert.throws(() => assertNoPublishedReachability(run, privateCommit, 'canonical main fallback'), /no-remote ancestry fallback/);
    run('update-ref', 'refs/heads/main', base);
    run('switch', '--detach', privateTip);
    assert.throws(() => assertNoPublishedReachability(run, privateCommit, 'tested ancestry fallback'), /no-remote ancestry fallback/);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});
