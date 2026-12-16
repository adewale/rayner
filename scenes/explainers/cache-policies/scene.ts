import { keyed } from '../../../src/index.ts';
import { Machine, setting, explain, type DrawContext } from '../../../explain/index.ts';
import { initial, request, KEYS, REQUESTS, SLOTS } from './model.ts';
import type { Comparison, Policy } from './model.ts';
import { listed, numberWord } from '../lib/format.ts';
import { drawCache, drawRequests } from './picture.ts';

export default explain({
  meta: { sources: ['https://en.wikipedia.org/wiki/Cache_replacement_policies', 'https://www.vldb.org/conf/1985/P127.PDF'] },
  settings: [setting('pattern', `After ${KEYS.join(' ')}`, [
    ['loop', `${REQUESTS.loop.slice(SLOTS + 1).join(' ')} again`],
    ['reuse', REQUESTS.reuse.slice(SLOTS + 1).join(' ')],
  ])],
  style: 'github-light', headingSize: 0.55,
  model: (): Comparison => initial(),
  async narrative(s, options) {
    const pattern = options.pattern;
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
    const runTime = 0.3;
    const full = fill.at(-1)!, order = full.lru.order;
    await s.present({ id: 'full',
      title: 'Same requests, two independent caches',
      line: `${incoming} arrives next. Which item will each cache drop?`,
      caption: `${listed(full.history)} filled both caches. The leftmost item was used most recently. Each hit brings an item back to that end. Now ${incoming} needs a slot. Both caches have the same contents and the same history. Their first disagreement will be over which end to sacrifice.`,
      predict: {
        options: [`LRU drops ${order.at(-1)}; MRU drops ${order[0]}`, `Both drop ${order.at(-1)}`, `Both drop ${order[0]}`],
        answer,
      },
    });
    const pictures = await s.present({ add: [
      (st: Comparison, drawing: DrawContext) => drawCache(drawing, 'lru', st.lru),
      (st: Comparison, drawing: DrawContext) => drawCache(drawing, 'mru', st.mru),
      (st: Comparison, drawing: DrawContext) => drawRequests(drawing, st),
    ],
      describe: () => policies.map(p => `${p.toUpperCase()}: ${this.state[p].order.join(', ')}, ${this.state[p].hits} hits.`).join(' ')
        + ` Requests: ${this.state.history.join(', ')}.`,
    });
    pictures.forEach((picture, i) => keyed(picture, 'cache:' + [...policies, 'stream'][i]));
    for (const state of fill) await s.present({ state, runTime });
    await s.present({ id: 'evict',
      title: `${incoming} evicts opposite ends`, line: `${answer}.`,
      caption: `${s.answer}. Both caches still have ${eviction.lru.hits} hits. The cost comes later. Each missing key survived in the other cache, so the next request can reward either decision.`,
      predict: {
        prompt: `Who gets more hits over ${repeat.join(' ')}?`,
        options: ['LRU', 'MRU', 'Tie'],
        answer: winner,
      },
      state: eviction, runTime,
    });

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
    await s.present({ id: 'try',
      title: winner === 'Tie' ? 'Both policies have the same number of hits'
        : loop ? `Repeating the loop favours ${winner}` : `Reusing ${listed(items)} favours ${winner}`,
      line: `${numberWord(requests.length, { capital: true })} requests: LRU ${lru.hits} hits, MRU ${mru.hits}.`,
      caption: `${explanation} The two policies read the same past differently. Reuse of a recent key favours keeping it. A return to the older key can reverse the advantage.`,
    });
    for (const state of rest) await s.present({ state, runTime });
    // Offer again after the guided run. Undo and Reset return to this comparison.
    new Machine(this, {
      events: KEYS, next: request, runTime,
      bound: st => st.history.length >= limit ? `This comparison stops after ${numberWord(limit)} requests; Undo or Reset to try another continuation` : undefined,
    }).offer();
  },
});
