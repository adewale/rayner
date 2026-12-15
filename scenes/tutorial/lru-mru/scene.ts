import { Scene } from '../../../src/index.ts';
import { stage, setting, settingsOf } from '../../../explain/index.ts';
import type { ExplainerMeta } from '../../../explain/index.ts';
import { card } from '../../../explain/drawing.ts';
import { run, type Request } from './model.ts';

const FILL = [...'ABC'], INCOMING = 'D';
const FIRST = [...FILL, INCOMING];
const NEXT = { loop: FIRST, reuse: [...'CDCD'] };

const hits = (done: Request[]) => done.filter(r => r.hit).map(r => r.key);

/** One row per question about the two runs. The empty runs also supply the initial state. */
function comparison(lru: Request[], mru: Request[]) {
  const both = (cell: (done: Request[]) => string): [string, string] => [cell(lru), cell(mru)];
  return {
    Requests: lru.map(r => r.key).join(' '),
    'Newest first': both(done => done.at(-1)?.cache.join(' ') ?? ''),
    Evicted: both(done => done.flatMap(r => r.evicted ?? []).join(' ') || 'none'),
    Hits: both(done => {
      const keys = hits(done);
      return keys.length ? `${keys.length}: ${keys.join(' ')}` : '0';
    }),
  };
}

export default class LruMru extends Scene {
  static meta = {
    sources: [
      'https://en.wikipedia.org/w/index.php?title=Cache_replacement_policies&oldid=1376205644',
      'https://www.vldb.org/conf/1985/P127.PDF',
    ],
  } satisfies ExplainerMeta;
  static settings = [setting('next', `After ${FIRST.join(' ')}, request`, [
    ['loop', `${NEXT.loop.join(' ')} again`], ['reuse', NEXT.reuse.join(' ')],
  ])];

  override state = comparison([], []);
  override shown: { lit: string | null } = { lit: null };

  override async construct() {
    const s = stage(this, { style: 'nord', headingSize: 0.54 });
    const next = settingsOf(this, LruMru).next;
    const requests = [...FIRST, ...NEXT[next]];
    const lru = run('lru', FILL.length, requests), mru = run('mru', FILL.length, requests);
    const after = (n: number) => comparison(lru.slice(0, n), mru.slice(0, n));
    const full = lru[FILL.length - 1]!.cache;
    const lruOut = lru[FILL.length]!.evicted!, mruOut = mru[FILL.length]!.evicted!;
    const lruHits = hits(lru).length, mruHits = hits(mru).length;
    // Insert one hit before the same eviction. The question and its reveal share this run.
    const again = 'B', alternate = [...FILL, again, INCOMING];
    const replay = run('mru', FILL.length, alternate.slice(FILL.length), mru.slice(0, FILL.length));
    const changed = replay.at(-2)!, victim = replay.at(-1)!.evicted!;
    if (!changed.hit || victim === mruOut) throw new Error('Choose a hit that changes the MRU victim');
    // Only an item held by the trailing cache alone can narrow the gap in one request.
    const [behind, ahead] = lruHits < mruHits ? [lru, mru] : [mru, lru];
    const catchUp = behind.at(-1)!.cache.find(key => !ahead.at(-1)!.cache.includes(key))!;
    const lastLru = run('lru', FILL.length, [catchUp], lru), lastMru = run('mru', FILL.length, [catchUp], mru);
    const final = comparison(lastLru, lastMru);
    const lost = (ahead === lru ? lastLru : lastMru).at(-1)!.evicted!;
    await s.steps([
      {
        id: 'full', state: after(FILL.length),
        title: 'Same items, same order', line: `${INCOMING} needs a slot. Which item will LRU drop?`,
        caption: `Both caches are full. Read ${full.join(', ')} from newest to oldest. A request for an item already here is a hit. ${INCOMING} is a miss, so one item must go. LRU drops the least recently used item. MRU drops the most recently used.`,
        predict: { options: full, answer: lruOut },
      },
      {
        id: 'evict', state: after(FIRST.length), shown: { lit: 'Evicted' },
        title: `${INCOMING} evicts opposite ends`,
        line: `LRU drops ${lruOut}, the oldest; MRU drops ${mruOut}, the newest.`,
        caption: `Both columns put ${INCOMING} first. LRU evicts the item used longest ago, ${lruOut}. MRU evicts the most recent one, ${mruOut}. Find ${NEXT[next][0]} in the two columns. Which cache can serve that next request without an eviction?`,
      },
      {
        id: 'rest', state: after(requests.length), shown: { lit: 'Hits' },
        predict: {
          prompt: `Try ${alternate.join(' ')} instead. The second ${again} is a hit. Which item does MRU drop for ${INCOMING}?`,
          options: replay[FILL.length - 1]!.cache,
          answer: victim,
        },
        title: `LRU ${lruHits} hits, MRU ${mruHits}`,
        caption: next === 'loop'
          ? 'The loop asks for A, B, C and D again. LRU dropped A for D. Getting A back costs B, the next request. The pattern repeats and all eight requests miss. MRU dropped C, so A, B and D hit and only C misses on the second pass.'
          : 'C and D now alternate. LRU still holds both after evicting A, so all four repeats hit. MRU dropped C for D. Putting C back costs D, then putting D back costs C, so all four repeats miss.',
      },
      {
        id: 'verdict', shown: { lit: 'Newest first' },
        predict: {
          prompt: 'After the eight requests on the card, which single request would narrow the hit gap?',
          options: FIRST, answer: catchUp,
        },
        line: `Imagine ${alternate.join(' ')} instead. The hit gives ${changed.cache.join(' ')}. MRU now drops ${victim}.`,
        title: next === 'loop' ? 'A loop favours MRU' : 'Reuse favours LRU',
        caption: next === 'loop'
          ? `On the card’s original loop MRU hits ${mruHits} times and LRU ${lruHits}. Four items do not fit in three slots, which is when Chou and DeWitt recommend MRU for a repeated scan; a file that fits should stay in memory. The counts leave out what tracking recency costs.`
          : `On the card’s original pattern LRU hits ${lruHits} times and MRU ${mruHits}, because the items just used are the next ones requested. The counts cover eight requests through three slots and leave out what tracking recency costs.`,
      },
      {
        id: 'next', state: final, shown: { lit: 'Hits' },
        title: `Request ${catchUp} narrows the gap`,
        line: `Only ${lruHits < mruHits ? 'LRU' : 'MRU'} still held ${catchUp} after eight requests.`,
        caption: `Both columns now start with ${catchUp}. The trailing cache gets a hit. The leader misses and evicts ${lost}. The lead falls from ${Math.abs(lruHits - mruHits)} to ${Math.abs(lruHits - mruHits) - 1}. Imagine requesting ${catchUp} again. Would that close the gap any further? Check both columns before counting another hit.`,
      },
    ], {
      draw: ({ Requests, ...rows }, drawing, sh) => card(drawing, [
        ['Requests', Requests],
        ['Slots', FILL.length],
        ...Object.entries(rows).map(([label, values]) => [label, ...values] as const),
      ], { columns: ['LRU', 'MRU'], width: 6.8, size: 0.3, lit: sh.lit === null ? null : { row: sh.lit }, key: 'cache' }),
    });
  }
}
