# Worked examples

After [your first explainer](TUTORIAL.md), try a recording, diagram or diff. For a complete project, [compare two policies](#compare-two-policies) or [explore a puzzle](#explore-a-puzzle).

## From one input to a picture

In a checkout after `npm ci`, save **one** example as `try/scene.ts` in a new folder. Run `npm run rayner -- preview try --watch`. Save an edit to `scene.ts` to revisit the same step. To inspect one stop in the terminal, use its link, for example `npm run --silent rayner -- see try --link '?step=r7'` for the recorded trace. These small experiments omit the [script and independent tests](TUTORIAL.md) of a finished explanation.

Already ran `init --blank`? Keep `model.ts`, `model.test.ts` and `script.md`.
For a function or recording, give `example` named text, number or boolean fields
from the model. For a diagram or diff, use the complete `scene.ts` example,
including its imports, then connect it to your model.
Test the model independently and include the script’s Answer in the step that reveals it.

### Recorded trace

<details>
<summary>Why does request 7 fail when the bucket has tokens?</summary>

Copy [the recording](https://github.com/adewale/rayner/blob/main/scenes/explainers/token-bucket/fixtures/token-bucket-xtime.json) from `scenes/explainers/token-bucket/fixtures/token-bucket-xtime.json` to `try/calls.json`.

<!-- try trace -->
```ts
import { explain } from 'rayner/explain';
import log from './calls.json' with { type: 'json' };

const rate = 1;
const first = 6;
const calls = log.runs[rate].slice(first - 1, first + 2);

export default explain({
  narrative(say) {
    for (const [i, { at, status, tokens }] of calls.entries()) {
      say(`r${first + i}`, {
        title: `Request ${first + i} at ${at} s`,
        example: { Status: status, 'Tokens left': tokens },
        caption: i === 0 && calls[1]
          ? `With a refill rate of ${rate} per second, will the next request pass after ${calls[1].at - at} s?`
          : status === 200 ? 'Spent a token.' : 'Less than one token was available.',
      });
    }
  },
});
```

For a checked explanation, put the recording and its selection in `model.ts`. Check the balances against the elapsed time and the refill rate.

Request 7 has only half a token. Change `const rate = 1` to `const rate = 2`. At twice the refill rate the same request spends a whole token. To start one request later, change `first` to 7. Start at 10 and only the final request remains. There is no next request to predict. The titles and links follow the request numbers. The balances are **after** each attempt. The [Go recorder](https://github.com/adewale/rayner/tree/main/scenes/explainers/token-bucket/oracle) maps the limiter’s decision to 200 or 429. No HTTP server was involved.

</details>

### Cache route

<details>
<summary>Which link lets a request avoid the database?</summary>

A cache hit can return a reply immediately. A miss adds a trip to the database. Draw the path up to the cache, then reveal the next hop.

<!-- try route -->
```ts
import { explain } from 'rayner/explain';
import { flow } from 'rayner/drawing';

const hit = true;
const destination = hit ? 'Reply' : 'Database';
const path = ['Request', 'Handler', 'KV cache'];

export default explain({
  model: () => ({ path }),
  draw: (state, s) => flow(s, state.path, { key: 'request', at: [0, 0] }),
  describe: state => state.path.join(' → '),
  narrative(say) {
    say('lookup', {
      title: 'What happens at the cache?',
      caption: 'Which link would let a request skip the database?',
      predict: { options: ['Reply', 'Database'], answer: destination },
    });
    say('next', {
      title: 'Follow the next hop',
      change: { path: [...path, destination] },
      caption: hit
        ? 'A hit means the cache already holds the value. The handler can reply immediately.'
        : 'On a miss the handler has to fetch the value from the database before it can reply.',
    });
  },
});
```

Change `const hit = true` to `const hit = false`. Replay the same step with `npm run --silent rayner -- see try --link '?step=next'`. Look at the last box and the caption. Both follow the changed input.

For a checked explanation, take the path from the model and test which store the request actually reads.

</details>

### Code diff

<details>
<summary>Who benefits when the limit rises by one?</summary>

<!-- try diff -->
```ts
import { explain } from 'rayner/explain';
import { code } from 'rayner/drawing';

const n = 5;
const limit = 5;

export default explain({
  model: () => ({ n, limit }),
  draw: ({ n, limit }, s) => code(s, [
    `const n = ${n}`, `n < ${limit}  // ${n < limit}`,
  ], { key: 'test', width: 8, size: 0.6 }),
  narrative(say) {
    say('before', {
      title: 'Does the input pass?',
      caption: 'Would raising the limit by one change the answer?',
    });
    say('after', {
      title: 'Raise the limit by one',
      change: { limit: limit + 1 },
      caption: 'Which inputs now pass? Try one just below the old limit and one just below the new limit.',
    });
  },
});
```

In a checked explanation, put the comparison in `model.ts` and test values below, at and above the old limit.

At 5 the result flips from false to true. Set `n` to 4. Both rules accept it. At 6 both reject it. Does that mean only 5 changes? Try 5.5. Every number from 5 up to, but excluding, 6 now passes. Change `limit` to 7 and predict where that interval moves.

To compare the two results in a terminal, run `npm run --silent rayner -- see try --link '?step=before'` and repeat with `?step=after`. Append `--json` to compare the lines in `step.derived.picture.entries[0].items`.

The comments come from evaluating each comparison. Giving the panel a key lets Rayner match the lines. A fixed width keeps the first line still as `false` becomes `true`.

</details>

## Compare two policies

```sh
npm run rayner -- preview scenes/tutorial/lru-mru --watch
```

Which cache entry should you drop? Change only the last four requests to reverse the winner. Then predict what a second request for B would change just before D arrives. Here the same two columns persist while a different row lights up. A single drawing follows the model. On the verdict step, change only the highlighted row with `shown`. Both caches still contain the same items they held one step earlier.

### `script.md`

<!-- lru-mru/script.md -->
```md
# What is the difference between LRU and MRU?

- **Reader:** a developer choosing a replacement policy who assumes recently used data is always worth keeping.
- **Answer:** LRU evicts the item used longest ago
- **Changed condition:** the last four of eight requests through three slots. After A B C D, repeating A B C D gives LRU 0 hits and MRU 3; changing them to C D C D gives LRU 4 and MRU 0. The first four requests, and so the first eviction, are the same in both.
- **Reader's own work:** Predict which item each policy evicts for D. Predict which policy wins when you change only the last four requests. Switch the sequence to check. Choose a ninth request that narrows the gap.
- **Checked against:** the four-slot eviction sequences in Wikipedia’s worked examples, tested in `model.test.ts`. The three-slot hit counts come from this model.
- **Grounding:** read: Wikipedia “Cache replacement policies” (1376205644) and its MRU diagram with the C hit omitted in the prose
- **Leaves out:** the cost of tracking recency, latency, and random access. The comparison covers eight requests through three slots and one follow-up request.

## Check yourself

1. A full cache misses. Which item does each policy evict?
   LRU evicts the item used longest ago; MRU evicts the item used most recently.
2. Why does LRU miss all four requests on the second pass through A B C D?
   Each miss evicts the oldest item, which is exactly the item the loop asks for next.
3. Which policy should manage a buffer for a file scanned over and over that does not fit in memory?
   MRU keeps some items across passes, while LRU evicts each item before it is needed again. Try this with three slots and four items.
4. Immediately repeat the ninth request. Does the gap shrink again?
   No. Both caches now hold that item. Each gets one hit, so the difference stays the same.
5. Four MRU slots receive A B C D E D. A diagram shows the final D evicting C. Which hit is missing from this list, and where?
   Insert C between E and D. Without it, D evicts E, the newest item. The C hit moves C to the front, so D evicts C instead.

6. Insert a second B before D in A B C D. Which photo does MRU drop now?
   The hit on B makes the order B, C, A. MRU now drops B, even though C was downloaded most recently.

## Why this explainer

The first miss costs a different item under each policy. The next requests determine which loss hurts. A ninth request lets you use the contents of the two caches to change the score.
```

### `model.ts`

<!-- lru-mru/model.ts -->
```ts
export type Policy = 'lru' | 'mru';

export interface Request {
  key: string;
  hit: boolean;
  /** The item this request pushed out, if the cache was full and the key missed. */
  evicted?: string;
  /** What the cache holds after this request, most recently used first. */
  cache: string[];
}

/** Send each request to a cache that holds `size` items and replaces them by `policy`. */
export function run(policy: Policy, size: number, requests: string[], previous: readonly Request[] = []): Request[] {
  let cache = previous.at(-1)?.cache ?? [];
  const added = requests.map((key) => {
    const hit = cache.includes(key);
    let evicted: string | undefined;
    if (!hit && cache.length === size) evicted = policy === 'lru' ? cache.at(-1) : cache[0];
    cache = [key, ...cache.filter((k) => k !== key && k !== evicted)];
    return { key, hit, evicted, cache };
  });
  return [...previous, ...added];
}
```

### `model.test.ts`

<!-- lru-mru/model.test.ts -->
```ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { run, type Policy } from './model.ts';

const evictions = (policy: Policy, requests: string) =>
  run(policy, 4, [...requests]).map((r) => r.evicted ?? '-').join(' ');

test("LRU matches Wikipedia's example: E replaces A, then F replaces B", () => {
  assert.equal(evictions('lru', 'ABCDEDF'), '- - - - A - B');
});

test("MRU matches Wikipedia's diagram: E replaces D, then D replaces C", () => {
  assert.equal(evictions('mru', 'ABCDECDB'), '- - - - D - C -');
});

test('a hit on B before D changes the MRU victim from C to B', () => {
  const replay = run('mru', 3, [...'ABCBD']);
  assert.equal(run('mru', 3, [...'ABCD'])[3]!.evicted, 'C');
  assert.equal(replay[3]!.hit, true);
  assert.deepEqual(replay[3]!.cache, ['B', 'C', 'A']);
  assert.equal(replay[4]!.evicted, 'B');
});

test('comparing two continuations does not change the shared prefix or repeat its requests', () => {
  const prefix = run('mru', 3, [...'ABC']);
  const direct = run('mru', 3, ['D'], prefix);
  const hit = run('mru', 3, ['B', 'D'], prefix);
  assert.equal(direct.at(-1)!.evicted, 'C');
  assert.equal(hit.at(-1)!.evicted, 'B');
  assert.deepEqual(prefix.at(-1)!.cache, ['C', 'B', 'A']);
  assert.equal(direct[2], prefix[2]);
  assert.equal(hit[2], prefix[2]);
  assert.deepEqual(hit, run('mru', 3, [...'ABCBD']));
});

test('only a hit on C between E and D yields the diagram’s second eviction', () => {
  assert.equal(evictions('mru', 'ABCDED'), '- - - - D E');
  const hits = [...'ABCE'].filter(key => evictions('mru', 'ABCDE' + key + 'D') === '- - - - D - C');
  assert.deepEqual(hits, ['C']);
});
```

### `scene.ts`

<!-- lru-mru/scene.ts -->
```ts
import { explain, setting } from 'rayner/explain';
import { card } from 'rayner/drawing';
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
```

### Drawing a picture of your own

The card is a ready-made picture. When the picture should look like the thing itself, draw it by hand with the [drawing kit](REFERENCE.md#drawing-kit), `rayner/drawing`, the same module the card comes from. A picture module like this one draws one policy's cache as a row of slots, newest first:

<!-- kit example, run by test/drawing.test.ts -->
```ts
import type { DrawContext } from 'rayner/drawing';
import { MARGIN, SPACE, TYPE, connector, keyedParts, label, tile } from 'rayner/drawing';

/** One policy's cache, newest first: a box per slot, keyed by its item, the newest in use. */
export function drawSlots(s: DrawContext, policy: string, cache: readonly string[], y: number) {
  const parts = keyedParts();
  parts.add(label(s, policy, { at: [MARGIN.left, y], color: s.look.soft, bold: true, align: 'start' }), `${policy}:name`);
  cache.forEach((item, i) =>
    parts.add(tile(s, item, { at: [-3 + i * (1.6 + SPACE.m), y], width: 1.6, raised: true, size: TYPE.small, key: `${policy}:${item}`, active: i === 0 }).children));
  parts.add(connector(s, [[-3.9, y - 0.6], [1.9, y - 0.6]]), `${policy}:shelf`);
  return parts.group();
}
```

- This drawing uses `label` for each line of text. By default it centres the line on `at` and uses `TYPE.small`. Set `align` to place the start or end there. Choose a larger kit size for emphasis. The kit rejects smaller sizes to keep the text legible on phones.
- Read colours from `s.look`. Use `soft` for secondary words, `muted` for idle lines and `ink` for active ones.
- `tile` with `raised: true` draws a slot as a structure's body, in use when `active`. Given a `key`, it keys its two parts, the box and its label, and `parts.add(tile(...).children)` keeps those keys. A slot is keyed by its item, so when C moves from newest to second, Rayner slides it there instead of fading one C out and another in.
- `connector` draws a line through points, with rounded corners when there are any. It is a `Line`, so `rayner check` fails one that crosses a label.

To draw these rows, give `explain` one drawing that calls `drawSlots` for each policy. Use the item as its key within a row. On a cache hit you can then follow the same item to the front. For a request travelling between the rows, see [transitions in beats](REFERENCE.md#transitions-in-beats).

## Explore a puzzle

Run `npm run rayner -- preview scenes/tutorial/hanoi --watch`. Move all three disks from A to C. You can take only the top disk from a peg. It can land on an empty peg or a larger disk.

**Focus on disk 3.** Its two smaller neighbours block it. Where can they wait if disk 3 goes directly to C?

1. A must be clear above disk 3 and C must be empty. That leaves B. Getting the small tower there takes three moves. Move 1 to C, 2 to B, then 1 to B.
2. Move disk 3 to C. Every remaining disk fits on top of it.
3. The puzzle on B is familiar. Move the small tower once more, using A as the spare. Three moves, one move, three moves.

At `?disks=3&step=clear`, try B→C. Disk 1 now blocks disk 3. Try A→C, undo B→C and try A→C again. The same move works once the landing is empty.

At `?disks=3&step=largest`, disk 3 has just landed. Try finishing from there. Where can the smallest disk go to clear a path for disk 2? Move it from B to A and copy the link. Open the link again to see the same unfinished puzzle.

Try it yourself from A. Then select **4**. The seven moves you just learned can now move the top three disks out of the way. How many more moves do you need?

### The story in code

Read the `send` lines first. The story asks for three things, to clear the biggest disk, move it and rebuild. The [model](../scenes/tutorial/hanoi/model.ts) judges individual moves on any number of pegs. The [strategy](../scenes/tutorial/hanoi/strategy.ts) chooses a sequence for three pegs. The [pegs](../scenes/tutorial/hanoi/picture.ts) show what can move. The [map](../scenes/tutorial/hanoi/map.ts) shows why the smaller puzzle appears twice. Each dot stands for a whole board. The bottom edge leads from the full tower on A to the full tower on C. Follow the marker across that edge. One thick link joins two copies of the smaller puzzle. Try B→C at the first end of that link and the marker leaves the crossing.

Read the titles and captions as a single argument. Each `line` underneath a title gives the exact moves for that part of the argument. The [strip](../scenes/tutorial/hanoi/rhythm.ts) shows the order of moving disks. Read the heights on either side of the tallest bar. The same pattern repeats even though the pegs exchange roles. All three pictures read the same board. On a detour the map still follows you and the strip hides its cursor until you rejoin the route. [Why this map works and where it breaks down](https://github.com/adewale/rayner/blob/main/docs/evidence/hanoi.md).

<!-- hanoi/scene.ts -->
```ts
import { setting, explain } from 'rayner/explain';
import { rules, start } from './model.ts';
import { plan } from './strategy.ts';
import { rhythm } from './rhythm.ts';
import { tower, target } from './picture.ts';
import { map } from './map.ts';

export default explain({
  meta: { sources: ['https://en.wikipedia.org/wiki/Tower_of_Hanoi', 'https://arxiv.org/abs/math/0310109', 'https://courses.csail.mit.edu/6.042/spring18/mcs.pdf'] },
  settings: [setting('disks', 'Disks', ['3', '4'], '3')],
  headingSize: 0.54,
  model: options => start(Number(options.disks)),
  ...rules(3), end: ({ pegs: [a, b] }) => !a!.length && !b!.length ? 'the tower is on C' : undefined,
  draw: [tower, target], runTime: 1,

  narrative(say) {
    const n = this.state.pegs[0]!.length;
    const [clear, largest, rebuild] = plan(n);
    const [from, goal] = largest.split('→');
    const pegs = ['A', 'B', 'C'];
    const spare = pegs.find(peg => peg !== from && peg !== goal)!;

    say('start', {
      title: `Move the tower from ${from} to ${goal}`,
      caption: `There are three pegs. All ${n} disks start on ${from}, smallest on top. You can move one top disk at a time, onto an empty peg or onto a larger disk. How few moves will get the whole tower to ${goal}?\n\nDisk 1 can go either way. Before you choose, think about the disk at the bottom. What would have to be true for disk ${n} to go straight to ${goal}?`,
      predict: { prompt: `Where must the smaller disks wait so disk ${n} can go straight to ${goal}?`, options: pegs, answer: spare },
    });

    say('clear', {
      draw: [tower, map],
      title: `The smaller tower must wait on ${spare}`,
      caption: `Disk ${n} must be uncovered and ${goal} must be empty. Even disk 1 would block the landing. That leaves ${spare} for the entire smaller tower.\n\nWe’ve solved a smaller puzzle to get here. We could use all three pegs because every smaller disk fits on disk ${n}. On the map, each dot represents a board and each line one legal move. The ring marks our board.`,
      send: clear, line: clear.join('   '), live: true,
    });

    say('largest', {
      title: `Disk ${n} crosses the bridge`,
      caption: `Group the boards by where disk ${n} sits. Each group is a copy of the smaller puzzle. Only one line connects the ${from} and ${goal} groups directly. Its ends are the two boards with the smaller tower on ${spare} and disk ${n} on ${from} or ${goal}.\n\nMove disk ${n} to ${goal}. The smaller tower hasn’t moved. Solve its puzzle again, from ${spare} to ${goal}, using ${from} as the spare.`,
      send: [largest], line: largest, live: true,
    });

    say('solved', {
      draw: [tower, map, rhythm],
      title: `${clear.length} + 1 + ${rebuild.length} = ${clear.length + 1 + rebuild.length} moves`,
      caption: `Each bar records one move. The smaller tower moves twice and the largest disk once. Even a detour requires a complete smaller tower on another peg before disk ${n} first moves. After its last move, we still need to bring that tower to ${goal}.\n\nOne disk takes one move. Each extra disk doubles the minimum and adds one crossing. A fourth peg would let the smaller disks split up, breaking that argument.`,
      send: rebuild, line: rebuild.join('   '), live: true,
    });
  },
});
```

<details>
<summary>How the puzzle works and how to check the solution</summary>

The question and three practice problems come from the script. The final question tests the same idea on a larger tower.

<!-- hanoi/script.md -->
```md
# How do you solve the Tower of Hanoi?

- **Reader:** has never played the puzzle.
- **Answer:** the smaller tower moves twice and the largest disk once.
- **Changed condition:** add a disk. The whole old puzzle now has to be solved twice, once on each side of the new largest disk’s move.
- **Reader's own work:** choose where the smaller disks must wait, block and unblock the largest move, finish from its landing, then solve from A.
- **Checked against:** nothing external. In `model.test.ts`, a search of every arrangement from two through six disks checks the shortest solution for each size.
- **Grounding:** none
- **Leaves out:** the tutorial uses three pegs. The rules support more. With four, smaller disks can split between two spare pegs and the three-peg argument no longer applies.

## Check yourself

1. Change the goal from C to B. Why would parking the smaller disks on B now be a mistake?
   They would block the largest disk. A must be clear above it and B must be empty, so the smaller tower must wait on C.

2. Disks 1 and 2 are on C. Disk 3 is on B. Where must both small disks go before disk 3 can move directly to C?
   On A. Disk 3 must be uncovered on B and C must be empty to receive it. Only A can hold the smaller disks.
3. If three disks take seven moves, how many do four need?
   Fifteen. Move the top three to B in seven moves, move disk 4 to C, then bring the three across in seven more.
4. Cover the map. Disk 3 goes from A to B and then B to C with no other moves of disk 3. Could nine moves in all suffice? Where must the small disks wait at each crossing?
   Eleven moves are necessary. For the first crossing the small tower must go from A to C. For the second it must go from C to A. Then it must go from A to C again. Each trip takes at least three moves. Add two crossings.

## Why this explainer

Start with the bottom disk. The smaller disks have to form a tower on the spare peg before the bottom disk can move. After it lands, the smaller tower still has to travel to the goal. Taking the bottom disk on a detour adds a move and forces another transfer of the smaller tower.
```

The model gives each move its effect or a reason for refusing it. Its [test](../scenes/tutorial/hanoi/model.test.ts) searches every arrangement for two through six disks and compares the shortest routes with `solve()`. The [scene test](../scenes/tutorial/hanoi/scene.test.ts) searches again using a separate representation of the puzzle, then checks every move and the prediction at each size.

<!-- hanoi/model.ts -->
```ts
import { refuse, type Model } from 'rayner/model';

/** Each peg lists its disks from bottom to top. Disk 1 is the smallest. */
export type Tower = { pegs: number[][] };
export type Move = `${string}→${string}`;

export function pegNames(count: number): string[] {
  if (!Number.isSafeInteger(count) || count < 1) throw new RangeError('Supply a positive number of pegs');
  return Array.from({ length: count }, (_, i) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i] ?? `P${i + 1}`);
}

export function start(disks: number, pegs = 3): Tower {
  if (!Number.isSafeInteger(disks) || disks < 0) throw new RangeError('Supply a nonnegative number of disks');
  const stack = Array.from({ length: disks }, (_, i) => disks - i);
  return { pegs: pegNames(pegs).map((_, i) => i === 0 ? stack : []) };
}

export function rules(count: number) {
  const names = pegNames(count);
  const events = names.flatMap(a => names.filter(b => a !== b).map(b => `${a}→${b}` as const));
  return { events, next } satisfies Model<Tower, Move>;
}

/** The two constraints are local. The number of other pegs is irrelevant. */
export function next(tower: Tower, move: Move) {
  const names = pegNames(tower.pegs.length);
  const [a, b, extra] = move.split('→');
  const from = names.indexOf(a!), to = names.indexOf(b!);
  if (extra !== undefined || from < 0 || to < 0 || from === to) return refuse('choose two different pegs on the board');
  const disk = tower.pegs[from]!.at(-1), under = tower.pegs[to]!.at(-1);
  if (disk === undefined) return refuse(`peg ${a} is empty`);
  if (under !== undefined && under < disk) return refuse(`disk ${disk} cannot sit on the smaller disk ${under}`);
  const pegs = tower.pegs.map(stack => stack.slice());
  pegs[from]!.pop();
  pegs[to]!.push(disk);
  return { pegs };
}
```

</details>

When editing this repository, run `node tools/repo/docs-code.ts --write` to refresh the printed source blocks.
