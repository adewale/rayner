import assert from 'node:assert/strict';
import { pictureWordsAt, assertStepState } from '../../../explain/testing.ts';
import type { Trace } from '../../../explain/testing.ts';
import { Repo, AUTHOR } from './model.ts';

/** Each authored scenario's steps against the program the explainer explains. */
export async function check(trace: Trace, values: Record<string, string>): Promise<void> {
  const repo = new Repo(),
    hello = repo.blob('hello\n'),
    t1 = repo.tree([['100644', 'hello.txt', hello]]),
    c1 = repo.commit({ tree: t1, author: AUTHOR, message: 'first\n' }),
    nextBlob = repo.blob(values.change === 'add' ? 'world\n' : 'hello again\n'),
    t2 = repo.tree(
      values.change === 'add'
        ? [
            ['100644', 'hello.txt', hello],
            ['100644', 'world.txt', nextBlob],
          ]
        : [['100644', 'hello.txt', nextBlob]],
    ),
    c2 = repo.commit({ tree: t2, parents: [c1], author: AUTHOR, message: 'second\n' });
  const renamed = repo.tree([['100644', 'greeting.txt', hello]]);
  const commit = repo.commit({ tree: renamed, parents: [c1], author: AUTHOR, message: 'second\n' });
  assertStepState(trace, 'rename', { rows: [
    { file: 'hello.txt', mode: '100644', blob: hello, tree: t1, commit: c1 },
    { file: 'greeting.txt', mode: '100644', blob: hello, tree: renamed, commit },
  ] });
  const chmod = repo.tree([['100755', 'hello.txt', hello]]);
  assertStepState(trace, 'mode', { rows: [
    { file: 'hello.txt', mode: '100644', blob: hello, tree: t1, commit: c1 },
    { file: 'hello.txt', mode: '100755', blob: hello, tree: chmod, commit: repo.commit({ tree: chmod, parents: [c1], author: AUTHOR, message: 'second\n' }) },
  ] });
  // The browser checks that the entire panel is visible. Read back the highlighted
  // entry and both hex ids independently, including all digits after each short name.
  const tree = pictureWordsAt(trace, 'tree').full;
  assert.ok(tree.includes('100644 hello.txt\\0 (focused)'));
  const blobId = /blob ([a-f0-9]{7}) \(focused\); 4:\s*([a-f0-9]{33}) \(focused\)/.exec(tree);
  const treeId = /sha1 ([a-f0-9]{7}); 6:\s*([a-f0-9]{33})\./.exec(tree);
  assert.equal(blobId?.slice(1).join(''), hello);
  assert.equal(treeId?.slice(1).join(''), t1);
  assertStepState(trace, 'head', {
    hello,
    t1,
    c1,
    nextBlob,
    t2,
    c2,
    head: c2,
  });
  // The redraw of commit one's row kept every shape it had: this evidence holds it.
  const stepOf = (step: string) => trace.steps.find((s) => s.step === step)!;
  const evidence = (step: string, kind: string) => (stepOf(step).evidence ?? []).filter((e) => e.kind === kind);
  const add = values.change === 'add';
  assert.equal(stepOf('commit').meta.predict?.answer, add ? 'Yes' : 'No');
  const change = stepOf('change');
  const head = stepOf('head');
  assert.deepEqual([change.after.head, head.after.head], [c1, c2]);
  assert.deepEqual(head.after.rows, change.after.rows);
  const move = `${c1.slice(0, 7)} → ${c2.slice(0, 7)}`;
  assert.ok(head.meta.line?.includes(move));
  assert.ok(pictureWordsAt(trace, 'head').full.includes(move));
  const rowsShown = change.after.rows as { shared: string | null; commits: { entries: { file: string; blob: string }[] }[] };
  assert.equal(rowsShown.shared, add ? 'hello.txt' : null);
  const helloEntry = ['hello.txt', hello];
  assert.deepEqual(rowsShown.commits.map(row => row.entries.map(e => [e.file, e.blob])),
    [[helloEntry], add ? [helloEntry, ['world.txt', nextBlob]] : [['hello.txt', nextBlob]]]);
  assert.ok(String(change.meta.caption).includes(hello.slice(0, 7)));
  if (!add) assert.ok(String(change.meta.caption).includes(nextBlob.slice(0, 7)));
  const [grown] = evidence('change', 'match');
  assert.ok(grown && grown.removed === 0 && grown.morphed === 0 && (grown.added as number) > 0);
  // The change step no longer prints the kept and grown shape counts (the evidence above still
  // holds the redraw to keeping commit one's row whole); its picture names both commits' rows.
  const rows = pictureWordsAt(trace, 'change').full;
  for (const [label, commit, tree] of [['commit one', c1, t1], ['commit two', c2, t2]] as const)
    assert.ok(rows.includes(`${label}: commit ${commit.slice(0, 7)} names tree ${tree.slice(0, 7)}`), `${label}\n${rows}`);
}
