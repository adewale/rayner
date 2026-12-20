import assert from 'node:assert/strict';
import { pictureWordsAt, assertStepState } from '../../../explain/testing.ts';
import type { Trace } from '../../../explain/testing.ts';

/**
 * Each authored scenario's steps against an independent expectation of Node's WebSocket (model.test.ts
 * runs the real one): a send() on a new socket throws, the server's accept opens it, a send() in OPEN
 * reaches the server, and after close() a send() returns without sending.
 */
export async function check(trace: Trace, values: Record<string, string>): Promise<void> {
  const connecting = values.when === 'connecting';
  assert.equal(trace.steps.find(s => s.step === 'ask')!.meta.predict?.answer, connecting ? 'It throws an error' : 'It returns, sends nothing');
  assertStepState(trace, 'answer', { travelled: connecting ? [] : [['CONNECTING', 'OPEN'], ['OPEN', 'CLOSING']] });
  if (connecting) {
    assert.equal(trace.steps.find(s => s.step === 'open')!.meta.predict?.answer, '1');
    assertStepState(trace, 'answer', { ready: 'CONNECTING', event: 'send()', result: 'throws InvalidStateError', branch: 'throw', delivered: 0 });
    assertStepState(trace, 'open', { ready: 'OPEN', event: 'server accepts', result: 'fires open', branch: null, delivered: 0 });
    assertStepState(trace, 'send', { ready: 'OPEN', event: 'send()', result: 'queues the message', branch: 'queue', delivered: 1 });
  } else {
    assertStepState(trace, 'answer', { ready: 'CLOSING', event: 'send()', result: 'returns, sends nothing', branch: 'return', delivered: 1 });
    assertStepState(trace, 'closed', { ready: 'CLOSED', event: 'server answers close()', result: 'fires close', branch: null, delivered: 1 });
  }
  // Each send shows only its own branch from the source verified in model.test.ts.
  assert.doesNotMatch(pictureWordsAt(trace, 'answer').full, /isConnecting\(|isClosing\(|#sendQueue/);
  const shown = pictureWordsAt(trace, 'source').full;
  if (connecting) {
    assert.match(shown, /isConnecting\(/);
    assert.match(shown, /throw new DOMException\(/);
    assert.match(shown, /"InvalidStateError"\);/);
    assert.doesNotMatch(shown, /isClosing\(|#sendQueue/);
    const queued = pictureWordsAt(trace, 'queued-source').full;
    assert.match(queued, /this\.#sendQueue\.add\(/);
    assert.doesNotMatch(queued, /throw new DOMException|isClosing\(/);
  } else {
    assert.match(shown, /\|\| isClosing\(/);
    assert.match(shown, /return;/);
    assert.doesNotMatch(shown, /throw new DOMException|#sendQueue/);
  }
}
