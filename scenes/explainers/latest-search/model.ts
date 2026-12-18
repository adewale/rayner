import { refuse, isRefusal } from '../../../explain/model.ts';
import type { Refusal } from '../../../explain/model.ts';
// A controlled JavaScript promise run, not a network benchmark. Search A is
// started first; search B is the latest intent. We choose the completion order
// by resolving their promises explicitly, without sleeps or invented latency.
// Its limits: all requests succeed, the page starts empty (so "nothing yet" is not
// an application that keeps earlier results), and in the two drawn orders both have
// started before either lands (the race machine also explores A landing before
// B starts). There is no debounce, abort, retry, loading state, error UI or
// fallback: the ticket guard decides which response may publish, nothing more, and
// the ticket belongs to a request, not its query text.
export type Query = 'A' | 'B';
// Edit these two short searches together. A and B are request IDs, including in shared links.
export const TYPED: Record<Query, string> = { A: 'ca', B: 'cat' };
if (!TYPED.A.trim() || !TYPED.B.trim() || TYPED.A.trim() === TYPED.B.trim())
  throw new Error('Choose two different, non-empty queries for the race. The repeat step reuses the first one.');
export type CompletionOrder = 'new-first' | 'old-first';

export interface SearchSnapshot {
  event: string;
  active: Query;
  shown: Query | null;
  completed: Query[];
  writes: Query[];
}

/** The same ticket check that the scene displays in its code panel. */
export function createSearch<T = Query>(guarded: boolean, publish: (result: T) => void) {
  let latest = 0;
  return (job: Promise<T>) => {
    const ticket = ++latest;
    return job.then(result => {
      if (!guarded || ticket === latest) publish(result);
    });
  };
}

// Compact excerpt of createSearch for the picture; the test exercises the
// exported function with real, controlled promises rather than trusting text.
export const SEARCH_CODE = [
  'let latest = 0',
  'function search(job) {',
  '  const ticket = ++latest',
  '  return job.then(result => {',
  '    if (!guarded || ticket === latest)',
  '      publish(result)',
  '  })',
  '}',
];

/**
 * The race as a machine: its events are the searches starting and their responses landing, in any
 * order the page could see them. A starts before B, and a response
 * lands only after its search started, once. Each landing goes through the handler createSearch
 * runs: publish if there is no guard, or if the search's ticket is still the latest. `raceNext` is
 * pure, so exploring it reaches every interleaving; the test compares each with real promises.
 */
export const RACE_EVENTS = ['start A', 'start B', 'A lands', 'B lands'] as const;
export type RaceEvent = typeof RACE_EVENTS[number];
export interface RaceState {
  guarded: boolean;
  /** The counter a search takes its ticket from. */
  latest: number;
  tickets: { A: number | null; B: number | null };
  /** Every event so far, in order: the event at tick t is log[t]. */
  log: RaceEvent[];
  /** What the page shows: the result last published. */
  page: Query | null;
  /** Every result published, in order. */
  writes: Query[];
}
export function raceStart(guarded: boolean): RaceState {
  return { guarded, latest: 0, tickets: { A: null, B: null }, log: [], page: null, writes: [] };
}
/** The race after one event, or a refusal saying why it cannot happen yet (or again). Pure. */
export function raceNext(st: RaceState, event: RaceEvent): RaceState | Refusal {
  const [first, verb] = event.split(' ') as [string, string];
  if (first === 'start') {
    const query = verb as Query;
    if (st.tickets[query] !== null) return refuse(`search ${query} has started already, and each search starts once`);
    if (query === 'B' && st.tickets.A === null) return refuse(`“${TYPED.A}” is typed before “${TYPED.B}”, so search A starts first`);
    const ticket = st.latest + 1;
    return { ...st, latest: ticket, tickets: { ...st.tickets, [query]: ticket }, log: [...st.log, event] };
  }
  const query = first as Query, ticket = st.tickets[query];
  if (ticket === null) return refuse(`search ${query} has not started, so it has no response to land`);
  if (st.log.includes(event)) return refuse(`search ${query}’s response has landed already, and a response lands once`);
  // The handler createSearch runs when the job resolves.
  const publish = !st.guarded || ticket === st.latest;
  return { ...st, log: [...st.log, event], ...(publish ? { page: query, writes: [...st.writes, query] } : {}) };
}
/** The race the same events make under the other rule (or this one): what the other page would show. */
export function raceReplay(guarded: boolean, log: readonly RaceEvent[]): RaceState {
  return log.reduce<RaceState>((st, e) => {
    const next = raceNext(st, e);
    if (isRefusal(next)) throw new RangeError(`${e} cannot happen after ${st.log.join(', ') || 'nothing'}: ${next.reason}`);
    return next;
  }, raceStart(guarded));
}
/** Each started search's ticks: when it started, and when it landed (null while it runs). */
export function raceLifetimes(st: RaceState): { query: Query; start: number; land: number | null }[] {
  return (['A', 'B'] as const)
    .filter((query) => st.log.includes(`start ${query}`))
    .map((query) => {
      const land = st.log.indexOf(`${query} lands`);
      return { query, start: st.log.indexOf(`start ${query}`), land: land < 0 ? null : land };
    });
}
/**
 * What the page shows between events, as runSearch reports it, with `stale` on a span whose result
 * was published after a newer search had started: an older search replacing the latest intent.
 */
export function racePage(st: Pick<RaceState, 'guarded' | 'log'> & Partial<Pick<RaceState, 'writes'>>): (PageSpan & { stale: boolean })[] {
  const spans: (PageSpan & { stale: boolean })[] = [{ from: 0, to: null, shown: null, stale: false }];
  // Read the recorded publications. For the comparison without a guard every response publishes.
  // A later start cannot retroactively make an earlier publication stale.
  let latest: Query | undefined;
  for (const [tick, event] of st.log.entries()) {
    if (event.startsWith('start ')) {
      latest = event.at(-1) as Query;
      continue;
    }
    const query = event[0] as Query;
    const stale = query !== latest;
    if (st.writes ? !st.writes.includes(query) : st.guarded && stale) continue;
    spans.at(-1)!.to = tick;
    spans.push({ from: tick, to: null, shown: query, stale });
  }
  return spans;
}
/** Whether the page now shows a result published after a newer search started. */
export const raceShowsStale = (st: RaceState) => racePage(st).at(-1)!.stale;

/** One search's life on the run's event clock: the tick when it starts and the tick when its result lands. */
export interface Lifetime { query: Query; start: number; land: number }
/** What the page shows from one event's tick until the next change; `to` is null for the final display. */
export interface PageSpan { from: number; to: number | null; shown: Query | null }

function pending<T>(start: (job: Promise<T>) => Promise<void>) {
  let resolve!: (result: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { resolve, done: start(promise) };
}

// Tickets give start order. Move a row to change when its reply lands.
export const REPLIES = [
  { ticket: 3, query: TYPED.A, hits: 8 },
  { ticket: 2, query: TYPED.B, hits: 1 },
  { ticket: 1, query: TYPED.A, hits: 2 },
];

// The story can replay a fixed schedule synchronously. The fidelity checks run
// the same schedule through createSearch with real promises.
export function repeatedPages(order: CompletionOrder = 'new-first') {
  const replies = REPLIES.toSorted((a, b) => order === 'new-first' ? b.ticket - a.ticket : a.ticket - b.ticket);
  const latest = replies.find(r => r.ticket === replies.length)!;
  let byText: number | null = null, byTicket: number | null = null;
  return replies.map(reply => {
    if (reply.query === latest.query) byText = reply.hits;
    if (reply.ticket === latest.ticket) byTicket = reply.hits;
    return { ...reply, byText, byTicket };
  });
}

export function searchSchedule(order: CompletionOrder) {
  const done: [Query, Query] = order === 'new-first' ? ['B', 'A'] : ['A', 'B'];
  const events: RaceEvent[] = ['start A', 'start B', `${done[0]} lands`, `${done[1]} lands`];
  const snapshots = (guarded: boolean) => done.map((query, i): SearchSnapshot => {
    const { page, writes } = raceReplay(guarded, events.slice(0, 3 + i));
    return { event: `${query} completed`, active: 'B', shown: page, completed: done.slice(0, i + 1), writes };
  });
  const lifetimes = raceLifetimes(raceReplay(false, events)).map(({ query, start, land }) => {
    if (land === null) throw new Error('Both searches must finish in the selected schedule');
    return { query, start, land };
  });
  return { events, done, lifetimes, off: snapshots(false), on: snapshots(true) };
}

/** Compare a query-text check with the real ticket handler after each reply. */
export async function repeatSearch(replies: readonly (typeof REPLIES)[number][] = REPLIES) {
  let byText: number | null = null;
  const writes: number[] = [];
  const start = createSearch<number>(true, hits => writes.push(hits));
  const requests = replies.toSorted((a, b) => a.ticket - b.ticket);
  const jobs = requests.map(({ ticket }, i) => {
    if (ticket !== i + 1) throw new RangeError('Each request needs a distinct ticket numbered from 1');
    return pending(start);
  });
  const arrivals = [];
  for (const { ticket, query, hits } of replies) {
    const job = jobs[ticket - 1]!;
    job.resolve(hits);
    await job.done;
    if (query === requests.at(-1)!.query) byText = hits;
    arrivals.push({ ticket, query, hits, byText, byTicket: writes.at(-1) ?? null });
  }
  return arrivals;
}

/** Ticks count the run's events in order (each start, then each landing); they are not elapsed time. */
export async function runSearch(guarded: boolean, order: CompletionOrder): Promise<{ snapshots: SearchSnapshot[]; lifetimes: Lifetime[]; page: PageSpan[] }> {
  const writes: Query[] = [], completed: Query[] = [];
  const start = createSearch(guarded, result => writes.push(result));
  const jobs = (['A', 'B'] as const).map(query => ({ query, ...pending(start) }));
  const page: PageSpan[] = [{ from: 0, to: null, shown: null }];
  const snapshot = (event: string): SearchSnapshot => ({
    event, active: jobs.at(-1)!.query, shown: writes.at(-1) ?? null, completed: [...completed], writes: [...writes],
  });
  const snapshots = [snapshot('Both started: A then B')];
  for (const { query, resolve, done } of order === 'new-first' ? jobs.toReversed() : jobs) {
    resolve(query);
    await done;
    const tick = jobs.length + completed.length;
    completed.push(query);
    const reply = snapshot(`${query} completed`);
    snapshots.push(reply);
    // A dropped reply keeps the current span open.
    if (reply.shown !== page.at(-1)!.shown) {
      page.at(-1)!.to = tick;
      page.push({ from: tick, to: null, shown: reply.shown });
    }
  }
  const lifetimes = jobs.map(({ query }, start) => ({ query, start, land: jobs.length + completed.indexOf(query) }));
  return { snapshots, lifetimes, page };
}
