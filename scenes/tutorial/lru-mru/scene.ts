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
    await this.step('full', {
      title: 'Same items, same order', line: `${INCOMING} needs a slot. Which item will LRU drop?`,
      caption: `Both caches hold ${full.join(', ')} from newest to oldest. ${INCOMING} is missing. LRU keeps recent items, while MRU makes room by dropping the most recent one.`,
      predict: { options: full, answer: lruOut },
    });
    this.state = after(FILL.length);
    const cache = s.view(({ Requests, ...rows }, sh, drawing) =>
      card(drawing, [
        ['Requests', Requests],
        ['Slots', FILL.length],
        ...Object.entries(rows).map(([label, values]) => [label, ...values] as const),
      ], { columns: ['LRU', 'MRU'], width: 6.8, size: 0.3, lit: sh.lit === null ? null : { row: sh.lit }, key: 'cache' }));
    await s.enter(cache, { runTime: 0.35 });

    await this.step('evict', {
      title: `${INCOMING} evicts opposite ends`,
      line: `LRU drops ${lruOut}, the oldest; MRU drops ${mruOut}, the newest.`,
      caption: `LRU evicts the item used longest ago, ${lruOut}. MRU evicts the most recent one, ${mruOut}. Now request ${NEXT[next][0]}. Which cache still holds it?`,
    });
    this.state = after(FIRST.length);
    this.shown.lit = 'Evicted';
    await cache.sync();

    const lruHits = hits(lru).length, mruHits = hits(mru).length;
    // Insert one hit before the same eviction. The question and its reveal share this run.
    const again = 'B', alternate = [...FILL, again, INCOMING];
    const replay = run('mru', FILL.length, alternate);
    const changed = replay.at(-2)!, victim = replay.at(-1)!.evicted!;
    if (!changed.hit || victim === mruOut) throw new Error('Choose a hit that changes the MRU victim');
    await this.step('rest', {
      predict: {
        prompt: `Try ${alternate.join(' ')} instead. The second ${again} is a hit. Which item does MRU drop for ${INCOMING}?`,
        options: replay[FILL.length - 1]!.cache,
        answer: victim,
      },
      title: `LRU ${lruHits} hits, MRU ${mruHits}`,
      caption: next === 'loop'
        ? 'The loop asks for A, B, C and D again. LRU dropped A for D. Getting A back costs B, the next request. The pattern repeats and all eight requests miss. MRU dropped C, so A, B and D hit and only C misses on the second pass.'
        : 'C and D now alternate. LRU still holds both after evicting A, so all four repeats hit. MRU dropped C for D. Putting C back costs D, then putting D back costs C, so all four repeats miss.',
    });
    this.state = after(requests.length);
    await cache.sync();

    await this.step('verdict', {
      line: `In ${alternate.join(' ')}, the hit changes the order to ${changed.cache.join(' ')}. MRU now drops ${victim}.`,
      title: next === 'loop' ? 'A loop favours MRU' : 'Reuse favours LRU',
      caption: next === 'loop'
        ? `On the card’s original loop MRU hits ${mruHits} times and LRU ${lruHits}. Four items do not fit in three slots, which is when Chou and DeWitt recommend MRU for a repeated scan; a file that fits should stay in memory. The counts leave out what tracking recency costs.`
        : `On the card’s original pattern LRU hits ${lruHits} times and MRU ${mruHits}, because the items just used are the next ones requested. The counts cover eight requests through three slots and leave out what tracking recency costs.`,
    });
    this.shown.lit = 'Hits';
    await cache.sync();
  }
}
