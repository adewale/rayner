import { exploreModel } from '../../../explain/testing.ts';
import { test } from 'node:test';
import { isRefusal } from '../../../explain/index.ts';
import assert from 'node:assert/strict';
import { fc, params } from '../lib/pbt.ts';
import { exec, sessionOfShells, sessionNextShell, scriptBound, BASH_EVENTS, PIPELINE, FILE } from './model.ts';
import type { ShellSession, BashEvent } from './model.ts';

test('shell execution returns a new filesystem and never mutates its input', () => {
  const original = { fs: {}, steps: 0 };
  const next = exec(
    original,
    [
      ['echo', 'hello'],
      ['tr', 'a-z', 'A-Z'],
    ],
    'shout.txt',
  );
  assert.deepEqual(original, { fs: {}, steps: 0 });
  assert.equal(next.shell.fs['shout.txt'], 'HELLO\n');
  assert.equal(next.stdout, '');
  assert.equal(exec(original, [['cat', 'shout.txt']]).stdout, '');
  assert.equal(exec(next.shell, [['cat', 'shout.txt']]).stdout, 'HELLO\n');
});

test('property: exec leaves any shell it is given unchanged and puts a redirect’s write only in the shell it returns', () => {
  const name = fc.constantFrom('a.txt', 'b.txt', 'shout.txt');
  const stage = fc.oneof(
    fc.tuple(fc.constant('echo'), fc.string({ maxLength: 6 })),
    fc.constant(['tr', 'a-z', 'A-Z'] as const),
    fc.tuple(fc.constant('cat'), name),
  );
  fc.assert(fc.property(
    fc.dictionary(name, fc.string({ maxLength: 6 })),
    fc.nat(5),
    fc.array(stage, { minLength: 1, maxLength: 4 }),
    fc.option(name, { nil: undefined }),
    (files, steps, stages, redirect) => {
      const shell = { fs: { ...files }, steps },
        before = structuredClone(shell);
      const run = exec(shell, stages, redirect);
      assert.deepEqual(shell, before);
      if (redirect) {
        assert.equal(run.stdout, '');
        assert.ok(redirect in run.shell.fs);
      }
      for (const f of Object.keys(run.shell.fs)) if (f !== redirect) assert.equal(run.shell.fs[f], shell.fs[f]);
    },
  ), params(300));
});

/** The session after `e`, or undefined where the model refuses it. */
const after = (s: ShellSession, e: BashEvent): ShellSession | undefined => {
  const next = sessionNextShell(s, e);
  return isRefusal(next) ? undefined : next;
};

/** Every session the script's command lines reach from the empty shell, with the shortest events to each. */
function reachable(): { state: ShellSession; path: BashEvent[] }[] {
  return exploreModel({ start: sessionOfShells(), events: BASH_EVENTS, next: sessionNextShell, bound: scriptBound });
}

test('in every order of the script’s commands, s0 stays empty and only the kept shell’s cat prints HELLO', () => {
  const empty = { fs: {}, steps: 0 },
    written = exec(empty, PIPELINE, FILE).shell;
  const states = reachable();
  // s0 alone or with s1, times which of them cat has read: 2 + 4.
  assert.equal(states.length, 6);
  for (const { state, path } of states) {
    const where = path.join(' ') || 'start';
    // exec never changes the shell it is given: s0 is the empty shell in every state.
    assert.deepEqual(state.shells[0], empty, where);
    // The write's shell is the model's, and the caller keeps it as the newest.
    if (state.shells.length > 1) assert.deepEqual(state.shells[1], written, where);
    // cat on s0 prints nothing whenever it ran, before or after the write; cat on s1 prints what the write stored.
    if (state.cats[0] !== null) assert.equal(state.cats[0], '', where);
    if (state.cats[1] != null) assert.equal(state.cats[1], 'HELLO\n', where);
  }
  // Both orders of the write and a cat on the kept shell are reached, and they print different things.
  const run = (events: BashEvent[]) => events.reduce<ShellSession | undefined>((s, e) => s && after(s, e), sessionOfShells());
  assert.deepEqual(run(['CAT_NEWEST', 'RUN_PIPELINE'])!.cats, ['', null]);
  assert.deepEqual(run(['RUN_PIPELINE', 'CAT_NEWEST'])!.cats, [null, 'HELLO\n']);
  // cat on s0 is the same before and after the write: the same state either way.
  assert.deepEqual(run(['CAT_S0', 'RUN_PIPELINE']), run(['RUN_PIPELINE', 'CAT_S0']));
});

test('the guided ending still answers old cat links and a fresh session makes command order matter', () => {
  const afterEvents = (from: ShellSession, ...events: BashEvent[]) => events.reduce((state, event) => {
    assert.ok(BASH_EVENTS.includes(event));
    assert.equal(scriptBound(state, event), undefined);
    return after(state, event)!;
  }, from);
  const ending = afterEvents(sessionOfShells(), 'RUN_PIPELINE', 'CAT_NEWEST', 'CAT_S0');
  assert.deepEqual(afterEvents(ending, 'CAT_NEWEST', 'CAT_S0'), ending);
  assert.deepEqual(ending.cats, ['', 'HELLO\n']);
  const fresh = afterEvents(ending, 'FRESH');
  assert.deepEqual(fresh, sessionOfShells());
  assert.equal(after(fresh, 'FRESH'), undefined);
  assert.deepEqual(afterEvents(fresh, 'CAT_NEWEST', 'RUN_PIPELINE', 'CAT_NEWEST'), ending);
});

test('the session refuses what exec refuses: ls in every state; and the script writes shout.txt once', () => {
  for (const { state, path } of reachable()) {
    // The refusal says what exec says, in the reader's words.
    assert.equal(after(state, 'LS'), undefined, path.join(' '));
    assert.deepEqual({ ...sessionNextShell(state, 'LS') }, { reason: 'exec throws “Unknown model command: ls”, since the model runs only echo, tr and cat' }, path.join(' '));
    assert.throws(() => exec(state.shells.at(-1)!, [['ls']]), /Unknown model command/);
  }
  const once = after(sessionOfShells(), 'RUN_PIPELINE')!;
  // A second write is beyond the script, not refused by exec: exec would return a third shell.
  assert.equal(scriptBound(once, 'RUN_PIPELINE'), 'The script writes shout.txt once');
  assert.equal(after(once, 'RUN_PIPELINE')!.shells.length, 3);
  // A cat run again on the same shell prints the same and changes nothing.
  const read = after(once, 'CAT_NEWEST')!;
  assert.deepEqual(after(read, 'CAT_NEWEST'), read);
});
