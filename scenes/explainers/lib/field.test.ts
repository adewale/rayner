import { test } from 'node:test';
import assert from 'node:assert/strict';
import { field } from './field.ts';

test('a view requires the chosen field on this step, even when the state changes shape', () => {
  function read(state: { answer?: number | null } | { question: string }, key: 'answer' | 'question') {
    return field(state, key) satisfies number | string | null;
  }
  const zero: ReturnType<typeof read> = 0;
  const prompt: ReturnType<typeof read> = '?';
  assert.equal(read({ answer: 0 }, 'answer'), zero);
  assert.equal(read({ question: '?' }, 'question'), prompt);
  assert.equal(read({ answer: null }, 'answer'), null);
  assert.throws(() => read({ question: '?' }, 'answer'), /reads a state with answer/);
  assert.throws(() => read({ answer: undefined }, 'answer'), /reads a state with answer/);
  // @ts-expect-error A misspelt field belongs to no step.
  assert.throws(() => field({ answer: 5 }, 'anser'), /reads a state with anser/);
});
