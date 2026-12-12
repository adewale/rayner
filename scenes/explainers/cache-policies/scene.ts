import { Scene, keyed } from '../../../src/index.ts';
import { Machine, answerOf, setting, settingsOf, stage } from '../../../explain/index.ts';
import type { ExplainerMeta } from '../../../explain/index.ts';
import { initial, request, run, KEYS, REQUESTS } from './model.ts';
import type { Comparison, Key } from './model.ts';
import { drawCache, drawRequests } from './picture.ts';

export default class CachePolicies extends Scene {
  static meta = { sources: ['https://en.wikipedia.org/wiki/Cache_replacement_policies', 'https://www.vldb.org/conf/1985/P127.PDF'] } satisfies ExplainerMeta;
  static settings = [setting('pattern', 'After A B C D', [['loop', 'A B C D again'], ['reuse', 'C D C D']])];
  override state: Comparison = initial();

  override async construct() {
    const s = stage(this, { style: 'github-light', headingSize: 0.55 });
    const pattern = settingsOf(this, CachePolicies).pattern, repeat = REQUESTS[pattern].slice(KEYS.length);
    const fourth = run(KEYS), { lru, mru } = repeat.reduce(request, fourth);
    const answer = fourth.lru.evicted === fourth.mru.evicted
      ? `Both drop ${fourth.lru.evicted}` : `LRU drops ${fourth.lru.evicted}; MRU drops ${fourth.mru.evicted}`;
    const views = [
      ...(['lru', 'mru'] as const).map(p => keyed(s.view((st, _shown, drawing) => drawCache(drawing, p, st[p])), `cache:${p}`)),
      keyed(s.view((st, _shown, drawing) => drawRequests(drawing, st)), 'cache:stream'),
    ];
    const runTime = 0.3;
    const send = async (events: readonly Key[]) => {
      for (const key of events) {
        this.state = request(this.state, key);
        await this.play(...views.map(v => v.sync({ runTime })));
      }
    };
    await this.step('full', { title: 'Same requests, two independent caches', line: 'D arrives next. Which item will each cache drop?', caption: 'A, B and C filled both caches. Read them newest first. LRU drops the least recently used item, MRU the most recent. Find each victim before D arrives.', predict: { options: ['LRU drops A; MRU drops C', 'Both drop A', 'Both drop C'], answer } });
    await s.enter(...views, { describe: () => `LRU: ${this.state.lru.order.join(', ')}, ${this.state.lru.hits} hits. MRU: ${this.state.mru.order.join(', ')}, ${this.state.mru.hits} hits. Requests: ${this.state.history.join(', ')}.` });
    await send(KEYS.slice(0, -1));
    await this.step('evict', {
      title: 'D evicts opposite ends', line: `${answer}.`,
      caption: `${answerOf(this)}. Trace the next request, ${repeat[0]}, in both caches. Which still holds it? Now look one request further.`,
      predict: {
        prompt: `Who gets more hits over ${repeat.join(' ')}?`,
        options: ['LRU', 'MRU', 'Tie'],
        answer: lru.hits === mru.hits ? 'Tie' : lru.hits > mru.hits ? 'LRU' : 'MRU',
      },
    });
    await send(KEYS.slice(-1));
    const explanation = pattern === 'loop'
      ? 'On the second A B C D, LRU keeps evicting the item it needs next. MRU hits on A, B and D.'
      : 'On C D C D, LRU keeps both items and hits four times. MRU evicts the one it needs next and misses each time.';
    await this.step('try', {
      title: pattern === 'loop' ? 'Repeating the loop favours MRU' : 'Reusing C and D favours LRU',
      line: `Eight requests: LRU ${lru.hits} hits, MRU ${mru.hits}.`,
      caption: `${explanation} Choose A, B, C or D for the ninth request, then choose two more. Use Undo or Reset to compare another sequence.`,
    });
    await send(repeat);
    new Machine(this, {
      start: this.state, events: KEYS, next: request, views, runTime,
      bound: st => st.history.length >= 11 ? 'This comparison stops after eleven requests; Undo or Reset to try another continuation' : undefined,
    }).offer();
  }
}
