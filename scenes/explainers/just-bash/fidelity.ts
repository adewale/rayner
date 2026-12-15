import assert from 'node:assert/strict';
import type { Trace } from '../../../explain/testing.ts';
import { assertStepState, pictureWordsAt } from '../../../explain/testing.ts';
import { exec } from './model.ts';

/** Each authored scenario's steps against the program the explainer explains. */
export async function check(trace: Trace, values: Record<string, string>): Promise<void> {
  const original = { fs: {}, steps: 0 },
    run = exec(
      original,
      [
        ['echo', 'hello'],
        ['tr', 'a-z', 'A-Z'],
      ],
      'shout.txt',
    ),
    cat = exec(run.shell, [['cat', 'shout.txt']]);
  assertStepState(trace, 'reduce', { oldShell: original, newShell: { fs: {}, steps: 2 }, stdout: 'HELLO\n' });
  assertStepState(trace, 'redirect', { oldShell: original, newShell: run.shell, stdout: '' });
  assertStepState(trace, 'cat', { oldShell: original, newShell: run.shell, cat: cat.stdout });
  // The guided calls finish on both shells. The returned shell, never s0, owns the output.
  assertStepState(trace, 'lesson', { shells: [original, run.shell], cats: ['', cat.stdout] });
  const words = pictureWordsAt(trace, 'lesson').full;
  assert.match(words, /cat shout.txt on s0 prints nothing/);
  assert.match(words, /cat shout.txt on s1 prints HELLO/);
}
