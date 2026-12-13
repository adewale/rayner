import { Scene } from '../../../src/index.ts';
import { stage, setting, settingsOf } from '../../../explain/index.ts';
import type { ExplainerMeta } from '../../../explain/index.ts';
import { card } from '../../../explain/drawing.ts';
import { run, type Policy } from './model.ts';

const SIZE = 3;
const NEXT = { loop: 'ABCD', reuse: 'CDCD' };

/** What the card shows after some requests: the requests so far, and each policy's cache, evictions and hits. */
type CardState = { Requests: string; 'Newest first': [string, string]; Evicted: [string, string]; Hits: [string, string] };

export default class LruMru extends Scene {
  static meta = {
    sources: [
      'https://en.wikipedia.org/w/index.php?title=Cache_replacement_policies&oldid=1376205644',
      'https://www.vldb.org/conf/1985/P127.PDF',
    ],
  } satisfies ExplainerMeta;
  static settings = [setting('next', 'After A B C D, request', [['loop', 'A B C D again'], ['reuse', 'C D C D']])];

  override state: CardState = { Requests: '', 'Newest first': ['', ''], Evicted: ['none', 'none'], Hits: ['0', '0'] };
  override shown: { lit: string | null } = { lit: null };

  override async construct() {
    const s = stage(this, { style: 'nord', headingSize: 0.54 });
    const next = settingsOf(this, LruMru).next;
    const requests = [...('ABCD' + NEXT[next])];
    const trace = { lru: run('lru', SIZE, requests), mru: run('mru', SIZE, requests) };

    // What the card shows after the first n requests, read from the model's trace.
    const shown = (n: number): CardState => {
      const column = (policy: Policy) => {
        const done = trace[policy].slice(0, n), hits = done.filter((r) => r.hit).map((r) => r.key);
        return [done.at(-1)!.cache.join(' '), done.flatMap((r) => r.evicted ?? []).join(' ') || 'none', hits.length ? `${hits.length}: ${hits.join(' ')}` : '0'];
      };
      const [lru, mru] = [column('lru'), column('mru')];
      const pair = (i: number): [string, string] => [lru[i]!, mru[i]!];
      return { Requests: requests.slice(0, n).join(' '), 'Newest first': pair(0), Evicted: pair(1), Hits: pair(2) };
    };
    const show = async (n: number, lit: 'Evicted' | 'Hits') => {
      this.state = shown(n);
      this.shown = { lit };
      await cache.sync();
    };

    const [lruOut, mruOut] = [trace.lru[3]!.evicted, trace.mru[3]!.evicted];
    await this.step('full', {
      title: 'Same items, same order', line: 'D needs a slot. Which item will LRU drop?',
      caption: 'Both caches hold C, B, A from newest to oldest. D is missing. LRU keeps recent items, while MRU makes room by dropping the most recent one.',
      predict: { options: trace.lru[2]!.cache, answer: lruOut! },
    });
    this.state = shown(3);
    const cache = s.view((st, sh, drawing) => {
      return card(drawing, [
        ['Requests', st.Requests],
        ['Slots', SIZE],
        ['Newest first', ...st['Newest first']],
        ['Evicted', ...st.Evicted],
        ['Hits', ...st.Hits],
      ], { columns: ['LRU', 'MRU'], width: 6.8, size: 0.3, lit: sh.lit === null ? null : { row: sh.lit }, key: 'cache' });
    });
    await s.enter(cache, { runTime: 0.35 });

    await this.step('evict', { title: 'D evicts opposite ends', line: `LRU drops ${lruOut}, the oldest; MRU drops ${mruOut}, the newest.`, caption: `LRU evicts the item used longest ago, ${lruOut}. MRU evicts the most recent one, ${mruOut}. Now request ${requests[4]}. Which cache still holds it?` });
    await show(4, 'Evicted');

    const lruHits = trace.lru.filter((r) => r.hit).length, mruHits = trace.mru.filter((r) => r.hit).length;
    const replay = run('mru', SIZE, [...'ABCBD']);
    await this.step('rest', {
      predict: {
        prompt: 'Try A B C B D instead. The second B is a hit. Which item does MRU drop for D?',
        options: trace.mru[2]!.cache,
        answer: replay[4]!.evicted!,
      },
      title: `LRU ${lruHits} hits, MRU ${mruHits}`,
      caption: next === 'loop'
        ? 'The loop asks for A, B, C and D again. LRU dropped A for D. Getting A back costs B, the next request. The pattern repeats and all eight requests miss. MRU dropped C, so A, B and D hit and only C misses on the second pass.'
        : 'C and D now alternate. LRU still holds both after evicting A, so all four repeats hit. MRU dropped C for D. Putting C back costs D, then putting D back costs C, so all four repeats miss.',
    });
    await show(8, 'Evicted');

    await this.step('verdict', {
      line: `In A B C B D, the hit changes the order to ${replay[3]!.cache.join(' ')}. MRU now drops ${replay[4]!.evicted}.`,
      title: next === 'loop' ? 'A loop favours MRU' : 'Reuse favours LRU',
      caption: next === 'loop'
        ? `On the card’s original loop MRU hits ${mruHits} times and LRU ${lruHits}. Four items do not fit in three slots, which is when Chou and DeWitt recommend MRU for a repeated scan; a file that fits should stay in memory. The counts leave out what tracking recency costs.`
        : `On the card’s original pattern LRU hits ${lruHits} times and MRU ${mruHits}, because the items just used are the next ones requested. The counts cover eight requests through three slots and leave out what tracking recency costs.`,
    });
    await show(8, 'Hits');
  }
}
