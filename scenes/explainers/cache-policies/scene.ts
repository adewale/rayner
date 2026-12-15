import { Scene, keyed } from '../../../src/index.ts';
import { Machine, answerOf, setting, settingsOf, stage } from '../../../explain/index.ts';
import type { ExplainerMeta } from '../../../explain/index.ts';
import { initial, request, KEYS, REQUESTS, SLOTS } from './model.ts';
import type { Comparison, Policy } from './model.ts';
import { listed, numberWord } from '../lib/format.ts';
import { drawCache, drawRequests } from './picture.ts';

export default class CachePolicies extends Scene {
  static meta = { sources: ['https://en.wikipedia.org/wiki/Cache_replacement_policies', 'https://www.vldb.org/conf/1985/P127.PDF'] } satisfies ExplainerMeta;
  static settings = [setting('pattern', `After ${KEYS.join(' ')}`, [
    ['loop', `${REQUESTS.loop.slice(SLOTS + 1).join(' ')} again`],
    ['reuse', REQUESTS.reuse.slice(SLOTS + 1).join(' ')],
  ])];
  override state: Comparison = initial();

  override async construct() {
    const s = stage(this, { style: 'github-light', headingSize: 0.55 });
    const pattern = settingsOf(this, CachePolicies).pattern;
    const requests = REQUESTS[pattern], incoming = requests[SLOTS]!;
    // One run gives both predictions and every picture before the reader takes control.
    const states: Comparison[] = [];
    for (const key of requests) states.push(request(states.at(-1) ?? this.state, key));
    const fill = states.slice(0, SLOTS), eviction = states[SLOTS]!, rest = states.slice(SLOTS + 1);
    const repeat = requests.slice(SLOTS + 1);
    const { lru, mru } = states.at(-1)!;
    const winner = lru.hits === mru.hits ? 'Tie' : lru.hits > mru.hits ? 'LRU' : 'MRU';
    const answer = eviction.lru.evicted === eviction.mru.evicted
      ? `Both drop ${eviction.lru.evicted}` : `LRU drops ${eviction.lru.evicted}; MRU drops ${eviction.mru.evicted}`;
    const policies = ['lru', 'mru'] as const;
    const views = [
      ...policies.map(p => keyed(s.view((st, _shown, drawing) => drawCache(drawing, p, st[p])), `cache:${p}`)),
      keyed(s.view((st, _shown, drawing) => drawRequests(drawing, st)), 'cache:stream'),
    ];
    const runTime = 0.3;
    const full = fill.at(-1)!, order = full.lru.order;
    await this.step('full', {
      title: 'Same requests, two independent caches',
      line: `${incoming} arrives next. Which item will each cache drop?`,
      caption: `${listed(full.history)} filled both caches. The newest item sits on the left. A hit moves the requested item to the front. A miss needs a slot. When full, LRU drops the least recently used item and MRU drops the most recent. Which end will each clear for ${incoming}?`,
      predict: {
        options: [`LRU drops ${order.at(-1)}; MRU drops ${order[0]}`, `Both drop ${order.at(-1)}`, `Both drop ${order[0]}`],
        answer,
      },
    });
    await s.enter(...views, {
      describe: () => policies.map(p => `${p.toUpperCase()}: ${this.state[p].order.join(', ')}, ${this.state[p].hits} hits.`).join(' ')
        + ` Requests: ${this.state.history.join(', ')}.`,
    });
    for (const state of fill) await s.change({ state, runTime });
    await this.step('evict', {
      title: `${incoming} evicts opposite ends`, line: `${answer}.`,
      caption: `${answerOf(this)}. Both caches still have ${eviction.lru.hits} hits. Compare the slots with the two Evicted labels. Each missing key survives in the other cache. Which single request puts LRU ahead? Undo it and find one that puts MRU ahead.`,
      predict: {
        prompt: `Who gets more hits over ${repeat.join(' ')}?`,
        options: ['LRU', 'MRU', 'Tie'],
        answer: winner,
      },
    });
    await s.change({ state: eviction, runTime });

    new Machine(this, {
      events: KEYS, next: request, runTime,
      // Check every prefix of the reader's four requests, including the empty one.
      limit: 1 + 4 + 16 + 64 + 256,
      bound: st => st.history.length >= requests.length ? 'Reset to compare another four requests' : undefined,
    }).offer();

    const hits = (p: Policy) => repeat.filter((_, i) => rest[i]![p].hit);
    const evictsNext = (p: Policy) => repeat.every((key, i) => states[SLOTS + i]![p].evicted === key);
    const loop = repeat.join(' ') === KEYS.join(' ');
    const items = [...new Set(repeat)];
    const explanation = loop && evictsNext('lru')
      ? `LRU dropped ${eviction.lru.evicted} to admit ${incoming}. On the second ${repeat.join(' ')}, LRU keeps evicting the item it needs next. MRU hits on ${listed(hits('mru'))}.`
      : items.length === 2 && hits('lru').length === repeat.length && evictsNext('mru')
        ? `${incoming} displaced ${eviction.mru.evicted} in MRU. On ${repeat.join(' ')}, LRU keeps both items and hits ${numberWord(repeat.length)} times. MRU evicts the one it needs next and misses each time.`
        : `On ${repeat.join(' ')}, ${policies.map(p => `${p.toUpperCase()} hits on ${listed(hits(p)) || 'no requests'}`).join('. ')}.`;
    const limit = requests.length + 3;
    await this.step('try', {
      title: winner === 'Tie' ? 'Both policies have the same number of hits'
        : loop ? `Repeating the loop favours ${winner}` : `Reusing ${listed(items)} favours ${winner}`,
      line: `${numberWord(requests.length, { capital: true })} requests: LRU ${lru.hits} hits, MRU ${mru.hits}.`,
      caption: `${explanation} Choose ${listed(KEYS, { or: true })} for the ${requests.length === 8 ? 'ninth' : 'next'} request, then choose two more. Use Undo or Reset to compare another sequence.`,
    });
    for (const state of rest) await s.change({ state, runTime });
    // Offer again after the guided run. Undo and Reset return to this comparison.
    new Machine(this, {
      events: KEYS, next: request, runTime,
      bound: st => st.history.length >= limit ? `This comparison stops after ${numberWord(limit)} requests; Undo or Reset to try another continuation` : undefined,
    }).offer();
  }
}
