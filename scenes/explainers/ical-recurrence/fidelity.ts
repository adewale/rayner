import assert from 'node:assert/strict';
import type { Trace } from '../../../explain/testing.ts';
import { assertStepState, pictureWordsAt } from '../../../explain/testing.ts';
import { GUEST_MEETING, INVITED, MOVED_FROM, SERIES, SERVER_CASES, copyOf, counts, expand, guestCopy, organiserCopy, schema, validate, weeks } from './model.ts';
import type { Change, Copy } from './model.ts';

/** Every scenario's step state equals the model's stored copies, meetings and refusals for that change and copy. */
export function check(trace: Trace, values: Record<string, string>): void {
  const change = values.change as Change,
    copy = values.copy as Copy;
  assert.ok(['none', 'move', 'skip'].includes(change), `unknown change ${change}`);
  assert.ok(['organiser', 'guest'].includes(copy), `unknown copy ${copy}`);
  const expected = (components: Parameters<typeof expand>[0]) => ({
    stored: counts(components), meetings: expand(components), components,
  });
  assertStepState(trace, 'series', { series: expected(SERIES) });
  assertStepState(trace, 'invite', { invite: expected(INVITED) });
  const invite = pictureWordsAt(trace, 'invite').full;
  assert.ok(invite.includes(`RECURRENCE-ID:${GUEST_MEETING}`), invite);
  assert.ok(invite.includes('Week 3: Mon 16 Nov, 09:00, with Bob'), invite);
  const after = organiserCopy(change);
  assertStepState(trace, 'change', { change: { change, ...expected(after) } });
  const changed = pictureWordsAt(trace, 'change').full;
  const week = change === 'move' ? 'Week 2: Tue 10 Nov, 14:00, moved (moved)'
    : change === 'skip' ? 'Week 3: skipped, EXDATE (skipped)' : 'Week 3: Mon 16 Nov, 09:00, with Bob';
  assert.ok(changed.includes(week), changed);
  assert.equal(trace.steps.find(s => s.step === 'change')!.meta.predict?.answer,
    change === 'skip' ? 'Cancelled meeting' : 'Meeting');
  if (change === 'skip') {
    assert.ok(changed.includes(`EXDATE:${GUEST_MEETING}`), changed);
    assert.ok(!changed.includes(`RECURRENCE-ID:${GUEST_MEETING}`), changed);
  }
  if (change === 'move') assert.ok(changed.includes(`RECURRENCE-ID:${MOVED_FROM}`), changed);

  // The copies view: Alice's and Bob's stored objects side by side, by the weeks of Alice's rule. A staged step drawn
  // from this state alone, so it also holds the edit and each copy's VEVENTs, which the columns list and the strips date.
  const bob = guestCopy(change);
  assertStepState(trace, 'copies', {
    copies: {
      alice: { ...expected(after), weeks: weeks(after).map((w) => w.week) },
      bob: { ...expected(bob.copy), weeks: weeks(bob.copy).map((w) => w.week), sent: bob.messages.map((m) => m.method) },
      change,
    },
  });
  assertStepState(trace, 'schema', { schema: { relations: schema('rfc') } });
  const mine = copyOf(change, copy);
  // The copy's VEVENTs too: Bob's copy is a staged step whose stored object is drawn from them.
  assertStepState(trace, 'copy', { copy: { copy, ...expected(mine) } });
  if (copy === 'guest') {
    const cancellation = bob.messages.find(m => m.method === 'CANCEL')?.components[0] ?? null;
    assertStepState(trace, 'copy', { messages: bob.messages.map(m => m.method), cancellation });
    if (change === 'skip') {
      const words = pictureWordsAt(trace, 'copy').full;
      assert.ok(words.includes('RECURRENCE-ID: absent'), words);
      assert.ok(words.includes('DTSTART: Mon 2 Nov, 09:00'), words);
      assert.ok(words.includes(`RECURRENCE-ID:${GUEST_MEETING}`), words);
      assert.ok(words.includes('STATUS:CANCELLED'), words);
    }
  }
  assertStepState(trace, 'server', {
    server: {
      relations: schema('sabre'),
      refused: Object.fromEntries((['two masters', 'two RRULEs', 'override only'] as const).map((k) => [k, validate(SERVER_CASES[k]).map((r) => r.message)])),
    },
  });

  // The headings say the model's counts.
  const title = (step: string) => String(trace.steps.find((s) => s.step === step)!.meta.title);
  if (copy === 'organiser') assert.match(title('copy'), new RegExp(`^Alice’s copy: ${['', 'one', 'two', 'three'][counts(mine).vevents]} VEVENT`), title('copy'));
  if (change === 'skip') assert.match(title('change'), new RegExp(`${['', '', '', '', '', 'five', 'six'][expand(after).length]} meetings remain`), title('change'));
}
