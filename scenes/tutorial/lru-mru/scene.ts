import { explain, setting } from '../../../explain/index.ts';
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

export default explain({
  meta: {
    sources: [
      'https://en.wikipedia.org/w/index.php?title=Cache_replacement_policies&oldid=1376205644',
      'https://upload.wikimedia.org/wikipedia/commons/4/43/Mruexample.png',
    ],
  },
  settings: [setting('next', `After ${FIRST.join(' ')}, request`, [
    ['loop', `${NEXT.loop.join(' ')} again`], ['reuse', NEXT.reuse.join(' ')],
  ])],
  style: 'nord', headingSize: 0.54,
  model: () => comparison([], []),
  shown: { lit: null } as { lit: string | null },
  draw: ({ Requests, ...rows }, drawing, sh) => card(drawing, [
    ['Requests', Requests],
    ['Slots', FILL.length],
    ...Object.entries(rows).map(([label, values]) => [label, ...values] as const),
  ], { columns: ['LRU', 'MRU'], width: 13.2, size: 0.54, lit: sh.lit === null ? null : { row: sh.lit }, key: 'cache' }),
  narrative(say, options) {
    const next = options.next;
    const requests = [...FIRST, ...NEXT[next]];
    const lru = run('lru', FILL.length, requests), mru = run('mru', FILL.length, requests);
    const after = (n: number) => comparison(lru.slice(0, n), mru.slice(0, n));
    const full = lru[FILL.length - 1]!.cache;
    const lruOut = lru[FILL.length]!.evicted!, mruOut = mru[FILL.length]!.evicted!;
    const lruHits = hits(lru).length, mruHits = hits(mru).length;
    // Reuse exactly the same four requests and change only what comes next.
    const other = NEXT[next === 'loop' ? 'reuse' : 'loop'];
    const otherLru = hits(run('lru', FILL.length, other, lru.slice(0, FIRST.length))).length;
    const otherMru = hits(run('mru', FILL.length, other, mru.slice(0, FIRST.length))).length;
    // Only an item held by the trailing cache alone can narrow the gap in one request.
    const [behind, ahead] = lruHits < mruHits ? [lru, mru] : [mru, lru];
    const catchUp = behind.at(-1)!.cache.find(key => !ahead.at(-1)!.cache.includes(key))!;
    const lastLru = run('lru', FILL.length, [catchUp], lru), lastMru = run('mru', FILL.length, [catchUp], mru);
    const final = comparison(lastLru, lastMru);
    const lead = Math.abs(lruHits - mruHits), newLead = Math.abs(hits(lastLru).length - hits(lastMru).length);
    const lost = (ahead === lru ? lastLru : lastMru).at(-1)!.evicted!;
    say('full', {
      state: after(FILL.length),
      title: 'Four photos, three spaces', line: `${INCOMING} needs a slot. Which item will LRU drop?`,
      caption: `You’re writing a photo viewer. Each new photo takes a second to download. Keep it in a little store called a cache and you can show it again instantly. That’s a hit.\n\nYou’ve just shown A, B and C. Your three slots are full. The reader wants ${INCOMING}. Would you throw away the photo they saw first, or the one they just looked at?`,
      predict: { options: full, answer: lruOut },
    });
    say('evict', {
      state: after(FIRST.length), shown: { lit: 'Evicted' },
      title: `Which photo makes room for ${INCOMING}?`,
      line: `LRU drops ${lruOut}, the oldest; MRU drops ${mruOut}, the newest.`,
      caption: `Keep a list with the last photo viewed first. That gives ${full.join(', ')}. Even a hit moves a photo to the front.\n\nLRU means least recently used. LRU evicts the item used longest ago, ${lruOut}. MRU does the opposite. It removes the most recently used photo, ${mruOut}. Both download ${INCOMING}. So far the reader has waited four seconds either way. Then they ask for ${NEXT[next][0]}.`,
    });
    say('rest', {
      state: after(requests.length), shown: { lit: 'Hits' },
      predict: {
        prompt: `Keep the first four requests. Which policy would get more hits if the reader then asked for ${other.join(' ')}?`,
        options: ['LRU', 'MRU'], answer: otherLru > otherMru ? 'LRU' : 'MRU',
      },
      title: `LRU ${lruHits} hits, MRU ${mruHits}`,
      caption: next === 'loop'
        ? `The reader looks through A, B, C and D again. LRU fetches A and throws out B just in time to need it. Fetching B costs C. Fetching C costs D. So all eight requests miss. With MRU, A, B and D hit and only C misses.\n\nHow did D survive? After the hits on A and B the order is ${mru[5]!.cache.join(', ')}, newest first. When C arrives, MRU drops ${mru[6]!.evicted}.`
        : 'The reader compares the last two photos, C, D, C, D. LRU kept C when it loaded D, so all four repeats hit. MRU threw away C to make room for D. Fetching C costs D, and fetching D costs C. A and B stay in the cache while all four repeats miss.',
    });
    say('verdict', {
      shown: { lit: 'Newest first' },
      predict: {
        prompt: `After the eight requests on the card, ending in ${NEXT[next].join(' ')}, which request narrows the hit gap?`,
        options: FIRST, answer: catchUp,
      },
      title: 'The same first eviction, two different winners',
      line: `The card shows the run ending in ${NEXT[next].join(' ')}. Compare the newest-first lists.`,
      caption: next === 'loop'
        ? `In the loop on the card, MRU hits ${mruHits} times and LRU ${lruHits}. Keep the first four requests and change just the last four to ${other.join(' ')}. LRU kept both photos and gets ${otherLru} hits. MRU discards one to fetch the other and gets ${otherMru}.\n\nBack in the loop, which photo can only LRU show without another download?`
        : `On the card, the reader alternates C and D. LRU hits ${lruHits} times and MRU ${mruHits}. Keep the first four requests and change just the last four to ${other.join(' ')}. LRU evicts B to fetch A, then needs B. It gets ${otherLru} hits. MRU still holds A and B and gets ${otherMru} hits.\n\nBack on the card, which photo can only MRU show without another download?`,
    });
    say('next', {
      state: final, shown: { lit: 'Hits' },
      title: `Request ${catchUp} narrows the gap`,
      line: `Only ${lruHits < mruHits ? 'LRU' : 'MRU'} still held ${catchUp} after eight requests.`,
      caption: `Request ${catchUp} next. ${lruHits < mruHits ? 'LRU' : 'MRU'} can show it instantly. The leader has to download it, evicting ${lost}. The lead shrinks from ${lead} hits to ${newLead}.\n\nBoth policies know exactly what happened a moment ago. Neither knows what the reader will want next. To choose between them, try the requests your readers actually make. Remember that tracking each visit has a cost, too.`,
    });
  },
});
