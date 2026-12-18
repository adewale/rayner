import assert from 'node:assert/strict';
import type { TraceOf } from '../../../explain/testing.ts';
import { having } from '../../../explain/model.ts';
import { assertStepState, pictureWordsAt } from '../../../explain/testing.ts';
import { TYPED, REPLIES, repeatSearch, runSearch, raceLifetimes, racePage, raceReplay } from './model.ts';
import type { RaceState } from './model.ts';
import type { Decision } from './picture.ts';
import type LatestSearchExplainer from './scene.ts';

/** Each authored scenario's steps against the program the explainer explains. */
export async function check(trace: TraceOf<typeof LatestSearchExplainer>, values: Record<string, string>): Promise<void> {
  // Independent expectation for the two controlled completions: when B
  // finishes first the unguarded old A overwrites it; when A finishes
  // first the guarded page stays empty until the latest B arrives.
  const newFirst = values.order === 'new-first', first = newFirst ? 'B' : 'A';
  const a = `“${TYPED.A}”`, b = `“${TYPED.B}”`;
  const start = trace.steps[0]!.meta;
  assert.deepEqual(start.predict?.options, [a, b]);
  assert.equal(start.predict?.answer, a);
  assert.ok(start.line?.includes(`${newFirst ? b : a} answers first and ${newFirst ? a : b} last`));
  assert.ok(start.caption?.includes(`to ${b} while ${a} is still running`));
  if (newFirst) assert.equal(trace.steps.find(s => s.step === 'overwrite')!.meta.predict?.answer, a);
  const page = trace.steps.find(s => s.step === 'page-only')!.meta;
  assert.ok(page.line?.includes(a) && page.caption?.includes(`A (${a})`) && page.caption.includes(`B (${b})`));
  const after = (step: string) => trace.steps.find(s => s.step === step)!.after;
  // A decision's state (its ticket against the latest), and a race machine's.
  const reading = (step: string) => having(trace.steps.find(s => s.step === step)!.state!, 'query', 'ticket') as Decision;
  const race = (step: string) => having(after(step), 'log', 'guarded');
  for (const [id, query] of [['reader-first', first], ['reader-ticket', newFirst ? 'A' : 'B']] as const) {
    const r = reading(id);
    assert.equal(r.query, query);
    assert.equal(r.ticket, query === 'A' ? 1 : 2);
    assert.equal(r.latest, 2);
    assert.equal(r.accepted, query === 'B');
    const prediction = trace.steps.find(s => s.step === (id === 'reader-first' ? 'tickets' : 'reader-first'))!.meta.predict;
    assert.equal(prediction?.answer, query === 'B' ? 'Published' : 'Dropped');
    assert.ok(trace.steps.find(s => s.step === id)!.meta.caption?.includes(`${query === 'A' ? a : b} carries ticket ${r.ticket}`));
  }
  const differing = trace.steps.find(s => s.step === (newFirst ? 'reader-ticket' : 'reader-first'))!;
  const witness = reading(differing.step);
  assert.equal(witness.off.shown, 'A');
  assert.equal(witness.on.shown, newFirst ? 'B' : null);
  assert.match(String(differing.meta.title), newFirst ? /stale overwrite/ : /stale flash/);
  assert.match(String(differing.meta.caption), /Copy this step’s link/);
  assert.ok(differing.meta.caption?.includes(`Without the guard you see ${a}. With it you see ${newFirst ? b : 'nothing yet'}.`));
  // Derive each cell independently from the replies seen so far, without calling the handler.
  const latest = REPLIES.find(r => r.ticket === REPLIES.length)!;
  const replies = REPLIES.toSorted((a, b) => newFirst ? b.ticket - a.ticket : a.ticket - b.ticket);
  const arrivals = replies.map((reply, i) => {
    const seen = replies.slice(0, i + 1);
    return { ...reply, byText: seen.findLast(r => r.query === latest.query)?.hits ?? null,
      byTicket: seen.includes(latest) ? latest.hits : null };
  });
  assertStepState(trace, 'repeat', { arrivals });
  assert.deepEqual(arrivals, await repeatSearch(replies), 'both display histories match real promise replies');
  const repeated = pictureWordsAt(trace, 'repeat').full;
  const cells = arrivals.flatMap(r => [r.ticket, r.query, r.hits, r.byText ?? '—', r.byTicket ?? '—']);
  assert.ok(repeated.includes(`Ticket. Query. Hits. By text. By ticket. ${cells.join('. ')}.`), repeated);
  const last = arrivals.at(-1)!;
  assert.ok(repeated.includes(last.byText === last.byTicket
    ? `Both end on ${latest.hits} hit${latest.hits === 1 ? '' : 's'}. Earlier displays differed.`
    : `Text shows ${last.byText} hit${last.byText === 1 ? '' : 's'}. Tickets keep ${latest.hits}.`), repeated);
  const before = reading('reader-first');
  assert.equal(before.off.shown, first);
  assert.equal(before.on.shown, newFirst ? 'B' : null);
  // The overwrite and last steps are the race machines' states: the unguarded race, then the guarded one,
  // after the same events (A starts, B starts, then the landings in the completion order).
  const off = race('overwrite'), on = race('reader-guard');
  assert.equal(off.guarded, false);assert.equal(on.guarded, true);
  for (const st of [off, on]) {
    const run = await runSearch(st.guarded, newFirst ? 'new-first' : 'old-first');
    assert.deepEqual(st.writes, run.snapshots.at(-1)!.writes, 'machine publications match real promise writes');
    assert.deepEqual([reading('reader-first'), reading('reader-ticket')].map(r => st.guarded ? r.on : r.off), run.snapshots.slice(1));
  }
  assert.deepEqual(off.log, ['start A', 'start B', `${first} lands`, `${newFirst ? 'A' : 'B'} lands`]);
  assert.deepEqual(on.log, off.log);
  assert.equal(off.page, newFirst ? 'A' : 'B');
  assert.equal(start.predict?.answer, newFirst ? a : (before.off.shown !== before.on.shown ? a : b));assert.equal(on.page, 'B');
  assert.deepEqual(off.writes, newFirst ? ['B','A'] : ['A','B']);
  assert.deepEqual(on.writes, ['B']);
  // The timeline: A starts at tick 0 and B at 1; both run until the landings at 2 and 3. The page tracks change
  // only where a landing publishes: the unguarded page shows each arrival, the guarded one only B's.
  const lifetimes = [{ query: 'A', start: 0, land: newFirst ? 3 : 2 }, { query: 'B', start: 1, land: newFirst ? 2 : 3 }];
  const offPage = [{ from: 0, to: 2, shown: null }, { from: 2, to: 3, shown: first }, { from: 3, to: null, shown: newFirst ? 'A' : 'B' }];
  const onPage = newFirst ? [{ from: 0, to: 2, shown: null }, { from: 2, to: null, shown: 'B' }] : [{ from: 0, to: 3, shown: null }, { from: 3, to: null, shown: 'B' }];
  assertStepState(trace, 'race', { order: values.order, completion: [first, newFirst ? 'A' : 'B'], lifetimes });
  // The timelines drawn from those states: the same bars, and a page track per rule, the unguarded one outlined
  // in red where A was published after B started (in both orders), the guarded one never.
  const spans = (st: RaceState) => racePage(st).map(({ stale: _, ...span }) => span);
  assert.deepEqual(raceLifetimes(off), lifetimes);
  assert.deepEqual(spans(off), offPage);
  assert.deepEqual(raceLifetimes(on), lifetimes);
  assert.deepEqual(spans(raceReplay(false, on.log)), offPage);
  assert.deepEqual(spans(on), onPage);
  assert.deepEqual(racePage(off).filter(p => p.stale).map(p => p.shown), ['A']);
  assert.ok(!racePage(on).some(p => p.stale));
}
