import { exploreModel } from '../../../explain/testing.ts';
import { test } from 'node:test';
import { isRefusal } from '../../../explain/model.ts';
import assert from 'node:assert/strict';
import { TYPED, createSearch, runSearch, repeatSearch, SEARCH_CODE, raceStart, raceNext, raceReplay, racePage, raceShowsStale, RACE_EVENTS } from './model.ts';
import type { Lifetime, Query, RaceEvent } from './model.ts';

/** The page after `events`, from createSearch and real promises resolved in that order. */
async function promiseRun(guarded: boolean, events: readonly RaceEvent[]) {
  const writes: Query[] = [];
  const start = createSearch(guarded, (result) => writes.push(result));
  const jobs: Partial<Record<Query, { resolve: (q: Query) => void; done: Promise<void> }>> = {};
  for (const event of events) {
    const [first, second] = event.split(' ') as [string, string];
    if (first === 'start') {
      let resolve!: (q: Query) => void;
      const job = new Promise<Query>((done) => { resolve = done; });
      jobs[second as Query] = { resolve, done: start(job) };
    } else {
      const job = jobs[first as Query]!;
      job.resolve(first as Query);
      await job.done;
    }
  }
  return { page: writes.at(-1) ?? null, writes };
}

test('tickets distinguish repeated query text and do not invent an error fallback', async () => {
  // Fixed independent reference even when the displayed replies change.
  assert.deepEqual(await repeatSearch([
    { ticket: 3, query: 'ca', hits: 8 },
    { ticket: 2, query: 'cat', hits: 1 },
    { ticket: 1, query: 'ca', hits: 2 },
  ]), [
    { ticket: 3, query: 'ca', hits: 8, byText: 8, byTicket: 8 },
    { ticket: 2, query: 'cat', hits: 1, byText: 8, byTicket: 8 },
    { ticket: 1, query: 'ca', hits: 2, byText: 2, byTicket: 8 },
  ]);
  const deferred = () => {
    let resolve!: (value: 'A' | 'B') => void;
    const promise = new Promise<'A' | 'B'>(done => { resolve = done; });
    return { promise, resolve };
  };
  const first = deferred(), second = deferred(), third = deferred();
  const writes: string[] = [];
  const start = createSearch(true, result => writes.push(result));
  const pending = [start(first.promise), start(second.promise), start(third.promise)];
  third.resolve('A'); await pending[2];
  assert.deepEqual(writes, ['A']);
  second.resolve('B'); await pending[1];
  first.resolve('A'); await pending[0];
  assert.deepEqual(writes, ['A'], 'the first A must not publish again after the third request');

  const old = deferred();
  const fallbackWrites: string[] = [];
  const withFailure = createSearch(true, result => fallbackWrites.push(result));
  const oldCompletion = withFailure(old.promise);
  await assert.rejects(withFailure(Promise.reject(new Error('newest failed'))), /newest failed/);
  old.resolve('A'); await oldCompletion;
  assert.deepEqual(fallbackWrites, [], 'an older success remains stale after the latest request fails');
});

test('blank, zero hits and stale writes stay distinct in every reply order', async () => {
  const a = { ticket: 1, query: 'x', hits: 0 }, b = { ticket: 2, query: 'xy', hits: 3 }, c = { ticket: 3, query: 'x', hits: 7 };
  for (const order of [[a,b,c], [a,c,b], [b,a,c], [b,c,a], [c,a,b], [c,b,a]]) {
    const rows = await repeatSearch(order);
    assert.deepEqual(rows.map(r => r.ticket), order.map(r => r.ticket));
    for (const [i, row] of rows.entries()) {
      const seen = order.slice(0, i + 1);
      assert.equal(row.byTicket, seen.includes(c) ? 7 : null);
      assert.equal(row.byText, seen.findLast(r => r !== b)?.hits ?? null);
    }
  }
  await assert.rejects(repeatSearch([a,a,c]), /distinct ticket/);
  await assert.rejects(repeatSearch([a,c]), /distinct ticket/);
});

test('controlled promises expose the stale overwrite and the latest-request guard in both completion orders', async () => {
  const cases = [
    { guard: false, order: 'new-first', first: 'B', final: 'A', writes: ['B', 'A'] },
    { guard: true, order: 'new-first', first: 'B', final: 'B', writes: ['B'] },
    { guard: false, order: 'old-first', first: 'A', final: 'B', writes: ['A', 'B'] },
    { guard: true, order: 'old-first', first: null, final: 'B', writes: ['B'] },
  ] as const;
  for (const c of cases) {
    const run = await runSearch(c.guard, c.order);
    assert.deepEqual(run.snapshots.map(s => s.shown), [null, c.first, c.final], JSON.stringify(c));
    assert.deepEqual(run.snapshots.at(-1)!.writes, c.writes, JSON.stringify(c));
    assert.deepEqual(run.snapshots.map(s => s.completed), [[], [c.order === 'new-first' ? 'B' : 'A'], c.order === 'new-first' ? ['B', 'A'] : ['A', 'B']]);
    assert.equal(run.snapshots[0]!.active, 'B');
  }
});

test('the timeline records overlapping lifetimes and what the page shows between events, in both orders', async () => {
  // Ticks count events in the run: A starts at 0, B at 1, then the two completions at 2 and 3.
  const cases = [
    { guard: false, order: 'new-first', land: { A: 3, B: 2 }, page: [{ from: 0, to: 2, shown: null }, { from: 2, to: 3, shown: 'B' }, { from: 3, to: null, shown: 'A' }] },
    { guard: true, order: 'new-first', land: { A: 3, B: 2 }, page: [{ from: 0, to: 2, shown: null }, { from: 2, to: null, shown: 'B' }] },
    { guard: false, order: 'old-first', land: { A: 2, B: 3 }, page: [{ from: 0, to: 2, shown: null }, { from: 2, to: 3, shown: 'A' }, { from: 3, to: null, shown: 'B' }] },
    { guard: true, order: 'old-first', land: { A: 2, B: 3 }, page: [{ from: 0, to: 3, shown: null }, { from: 3, to: null, shown: 'B' }] },
  ] as const;
  for (const c of cases) {
    const run = await runSearch(c.guard, c.order);
    assert.deepEqual(run.lifetimes, [{ query: 'A', start: 0, land: c.land.A }, { query: 'B', start: 1, land: c.land.B }], JSON.stringify(c));
    // The lifetimes overlap: each search starts before the other lands.
    const [a, b] = run.lifetimes;
    assert.ok(a!.start < b!.land && b!.start < a!.land);
    assert.deepEqual(run.page, c.page, JSON.stringify(c));
    // Each span after the first starts at a landing, and its value is the snapshot after that landing.
    for (const span of run.page.slice(1)) {
      const landed: Lifetime = run.lifetimes.find(l => l.land === span.from)!;
      assert.equal(run.snapshots[span.from - 1]!.completed.at(-1), landed.query);
      assert.equal(run.snapshots[span.from - 1]!.shown, span.shown);
    }
  }
});

test('the pictured ticket check and publish call match the executed handler', () => {
  const compact = (text: string) => text.replace(/\s+/g, '');
  const source = compact(createSearch.toString());
  const pictured = compact(SEARCH_CODE.join('\n'));
  for (const statement of ['let latest = 0', 'const ticket = ++latest', 'if (!guarded || ticket === latest)', 'publish(result)']) {
    assert.ok(source.includes(compact(statement)), `${statement} must execute`);
    assert.ok(pictured.includes(compact(statement)), `${statement} must appear on screen`);
  }
});

test('the race machines reach every interleaving, each as real promises run it; only the unguarded page can show a stale result', async () => {
  for (const guarded of [false, true]) {
    const routes = exploreModel({ start: raceStart(guarded), events: RACE_EVENTS, next: raceNext });
    const states = routes.map(({ state }) => state);
    assert.deepEqual(routes.find(r => raceShowsStale(r.state))?.path, guarded ? undefined : ['start A', 'start B', 'A lands']);
    assert.equal(states.length, 10, 'start, A started, then every order of B starting and the two landings');
    // A starts first, and every response lands after its search started, once.
    const complete = states.filter((st) => st.log.length === 4).map((st) => st.log.join(', ')).sort();
    assert.deepEqual(complete, ['start A, A lands, start B, B lands', 'start A, start B, A lands, B lands', 'start A, start B, B lands, A lands']);
    for (const st of states) {
      const run = await promiseRun(guarded, st.log);
      assert.deepEqual({ page: st.page, writes: st.writes }, run, `${guarded ? 'guarded' : 'unguarded'}: ${st.log.join(', ')}`);
    }
    const stale = states.filter(raceShowsStale).map((st) => st.log.join(', ')).sort();
    if (guarded) assert.deepEqual(stale, [], 'the guard never lets a response that landed after a newer search started onto the page');
    else
      // Without it, A's response is published after B started: over B's result, or while B is still running.
      assert.deepEqual(stale, ['start A, start B, A lands', 'start A, start B, B lands, A lands']);
    // Both rules end every race on the latest search when it lands last, and only the guard when it lands first.
    for (const st of states.filter((x) => x.log.length === 4)) assert.equal(st.page === 'B', guarded || st.log.at(-1) === 'B lands', st.log.join(', '));
  }
});

test('the race refuses what cannot happen yet, or again, and says why', () => {
  const why = (log: RaceEvent[], event: RaceEvent) => {
    const refused = raceNext(raceReplay(false, log), event);
    return isRefusal(refused) ? refused.reason : undefined;
  };
  const reason = `“${TYPED.A}” is typed before “${TYPED.B}”, so search A starts first`;
  assert.equal(why([], 'start B'), reason);
  assert.equal(why([], 'A lands'), 'search A has not started, so it has no response to land');
  assert.equal(why(['start A'], 'start A'), 'search A has started already, and each search starts once');
  assert.equal(why(['start A'], 'B lands'), 'search B has not started, so it has no response to land');
  assert.equal(why(['start A', 'A lands'], 'A lands'), 'search A’s response has landed already, and a response lands once');
  assert.equal(why(['start A'], 'start B'), undefined);
  assert.throws(() => raceReplay(true, ['start B']), { name: 'RangeError', message: `start B cannot happen after nothing: ${reason}` });
});

test('the guard cannot hide an actual stale write, and a later keystroke does not make an earlier write stale', () => {
  const guarded = raceReplay(true, ['start A', 'start B', 'B lands', 'A lands']);
  assert.deepEqual(racePage(guarded).map(p => p.shown), [null, 'B']);
  // Deliberate defect. If the page ran the correct rules again it would conceal the bad write.
  const broken = { ...guarded, writes: ['B', 'A'] as Query[], page: 'A' as const };
  assert.deepEqual(racePage(broken).at(-1), { from: 3, to: null, shown: 'A', stale: true });
  assert.ok(raceShowsStale(broken));
  assert.equal(raceShowsStale(raceReplay(true, ['start A', 'A lands', 'start B'])), false);
});

test('a stale flash can disappear before the last reply', async () => {
  const { repeatedPages } = await import('./model.ts');
  const pages = (order: 'old-first' | 'new-first') => repeatedPages(order).map(r => [r.byText, r.byTicket]);
  assert.deepEqual(pages('old-first'), [[2, null], [2, null], [8, 8]]);
  assert.deepEqual(pages('new-first'), [[8, 8], [8, 8], [2, 8]]);
});
