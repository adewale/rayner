import { keyed } from '../../../src/index.ts';
import { explain, setting } from '../../../explain/index.ts';
import { type DrawContext } from '../../../explain/drawing.ts';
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
  narrative(say, options) {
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
    const rules = {
      events: KEYS, next: request, runTime,
      draw: [
        keyed((st: Comparison, drawing: DrawContext) => drawCache(drawing, 'lru', st.lru), 'cache:lru'),
        keyed((st: Comparison, drawing: DrawContext) => drawCache(drawing, 'mru', st.mru), 'cache:mru'),
        keyed((st: Comparison, drawing: DrawContext) => drawRequests(drawing, st), 'cache:stream'),
      ] as const,
      describe: (st: Comparison) => policies.map(p => `${p.toUpperCase()}: ${st[p].order.join(', ')}, ${st[p].hits} hits.`).join(' ')
        + ` Requests: ${st.history.join(', ')}.`,
    };
    say('full', {
      ...rules, send: full.history, live: false,
      title: 'Three slots and a fourth request',
      line: `${incoming} arrives next. Which item will each cache drop?`,
      caption: `You have room to keep three pages in memory. Readers open ${listed(full.history)}, in that order. Fetching each page takes a trip to storage. Open one again while it’s still in memory and you save the trip. That’s a hit.\n\nNow someone opens ${incoming}. You need a free slot. Would you give up A, which you read first, or C, which someone has just finished reading?`,
      predict: {
        options: [`LRU drops ${order.at(-1)}; MRU drops ${order[0]}`, `Both drop ${order.at(-1)}`, `Both drop ${order[0]}`],
        answer,
      },
    });
    say('evict', {
      ...rules, send: [incoming], live: true,
      // Every prefix of the reader's four requests, including the empty one.
      limit: 1 + 4 + 16 + 64 + 256,
      bound: st => st.history.length >= requests.length ? 'Reset to compare another four requests' : undefined,
      title: `${incoming} evicts opposite ends`, line: `${answer}.`,
      caption: `${this.answer}. So LRU keeps ${eviction.lru.order.join(', ')}. MRU keeps ${eviction.mru.order.join(', ')}. Each list starts with the most recently used page. A hit brings that page back to the front.\n\nThe score is still even. A return to A rewards MRU. A return to C rewards LRU. Suppose the next four requests are ${repeat.join(' ')}.`,
      predict: {
        prompt: `Who gets more hits over ${repeat.join(' ')}?`,
        options: ['LRU', 'MRU', 'Tie'],
        answer: winner,
      },
    });

    const hits = (p: Policy) => repeat.filter((_, i) => rest[i]![p].hit);
    const evictsNext = (p: Policy) => repeat.every((key, i) => states[SLOTS + i]![p].evicted === key);
    const loop = repeat.join(' ') === KEYS.join(' ');
    const items = [...new Set(repeat)];
    const explanation = loop && evictsNext('lru')
      ? `MRU kept ${repeat[0]}, so it wins the first hit. LRU has to fetch ${repeat[0]}, evicting ${rest[0]!.lru.evicted} just before it is needed. That pattern repeats through the loop. MRU hits on ${listed(hits('mru'))}.`
      : items.length === 2 && hits('lru').length === repeat.length && evictsNext('mru')
        ? `LRU kept ${repeat[0]} alongside ${incoming} and hits ${numberWord(repeat.length)} times. MRU fetches ${repeat[0]} and evicts ${rest[0]!.mru.evicted}. Fetching ${repeat[1]} then evicts ${rest[1]!.mru.evicted}. Each miss sets up the next one.`
        : `On ${repeat.join(' ')}, ${policies.map(p => `${p.toUpperCase()} hits on ${listed(hits(p)) || 'no requests'}`).join('. ')}.`;
    const limit = requests.length + 3;
    say('try', {
      opening: ['lru:counts', 'mru:counts', 'cache:requests'],
      ...rules, send: repeat, live: true,
      bound: st => st.history.length >= limit ? `This comparison stops after ${numberWord(limit)} requests; Undo or Reset to try another continuation` : undefined,
      title: winner === 'Tie' ? 'Both policies have the same number of hits'
        : loop ? `Repeating the loop favours ${winner}` : `Reusing ${listed(items)} favours ${winner}`,
      line: `${numberWord(requests.length, { capital: true })} requests: LRU ${lru.hits} hits, MRU ${mru.hits}.`,
      caption: `${explanation} LRU scores ${lru.hits}, MRU ${mru.hits}.\n\nAfter D, try A C A C instead. MRU hits first, then discards A to fetch C. It keeps discarding the next page needed. LRU wins 3–1.\n\nRecency describes the past. Savings depend on when discarded pages come back.`,
    });
  },
});
