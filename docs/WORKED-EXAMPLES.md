# Worked examples

After [your first explainer](TUTORIAL.md), try a recording, diagram or diff. For a complete project, [compare two policies](#compare-two-policies) or [explore a puzzle](#explore-a-puzzle).

## From one input to a picture

In a checkout after `npm ci`, save **one** example as `try/scene.ts` in a new folder. Run `npm run rayner -- preview try --watch`. Save an edit to `scene.ts` to revisit the same step. To inspect one stop in the terminal, use its link, for example `npm run --silent rayner -- see try --link '?step=r7'` for the recorded trace. These small experiments omit the [script and independent tests](TUTORIAL.md) of a finished explanation.

Already ran `init --blank`? Keep `model.ts`, `model.test.ts` and `script.md`.
For a function or recording, give `state` named text, number or boolean fields
from the model. For a diagram or diff, use the complete `scene.ts` example,
including its imports and stage setup, then connect it to your model.
Test the model independently and include the script’s Answer in the step that reveals it.

### Recorded trace

<details>
<summary>Why does request 7 fail when the bucket has tokens?</summary>

Copy [the recording](https://github.com/adewale/rayner/blob/main/scenes/explainers/token-bucket/fixtures/token-bucket-xtime.json) from `scenes/explainers/token-bucket/fixtures/token-bucket-xtime.json` to `try/calls.json`.

<!-- try trace -->
```ts
import { Scene } from 'rayner';
import { stage } from 'rayner/explain';
import log from './calls.json' with { type: 'json' };

export default class Burst extends Scene {
  override async construct() {
    const rate = 1;
    const first = 6;
    const calls = log.runs[rate].slice(first - 1, first + 2);
    await stage(this).steps(calls.map(({ at, status, tokens }, i) => ({
      id: `r${first + i}`, title: `Request ${first + i} at ${at} s`,
      state: { Status: status, 'Tokens left': tokens },
      caption: i === 0 && calls[1]
        ? `With a refill rate of ${rate} per second, will the next request pass after ${calls[1].at - at} s?`
        : status === 200 ? 'Spent a token.' : 'Less than one token was available.',
    })));
  }
}
```

For a checked explanation, put the recording and its selection in `model.ts`. Check the balances against the elapsed time and the refill rate.

Request 7 has only half a token. Change `const rate = 1` to `const rate = 2`. At twice the refill rate the same request spends a whole token. To start one request later, change `first` to 7. Start at 10 and only the final request remains. There is no next request to predict. The titles and links follow the request numbers. The balances are **after** each attempt. The [Go recorder](https://github.com/adewale/rayner/tree/main/scenes/explainers/token-bucket/oracle) maps the limiter’s decision to 200 or 429. No HTTP server was involved.

</details>

### Mermaid route

<details>
<summary>Which link lets a request avoid the database?</summary>

The first preview uses [Chromium](REFERENCE.md#finding-chromium) to capture the diagram.

<!-- try route -->
```ts
import { Scene } from 'rayner';
import { stage } from 'rayner/explain';

export default class Lookup extends Scene {
  override async construct() {
    const s = stage(this, { style: 'hand-drawn' });
    await this.step('lookup', {
      title: 'What happens at the cache?',
      caption: 'Which link would let a request skip the database?',
    });
    const d = await s.show({ source: `graph LR
Request[Request] --> H[Handler]
H --> KV[KV cache]
KV -->|miss| D1[(D1)]
KV -->|hit| Reply[Reply]
D1 --> Reply` });
    await d.walk([['Request', 'H'], ['H', 'KV']]);
    await this.step('next', {
      title: 'Follow the next hop',
      caption: 'A cache hit goes straight to Reply. A miss goes to D1 first. Which link did the token take?',
    });
    const hop = [['KV', 'Reply']] as const;
    await d.walk(hop);
    s.diagramView(d, () => ({ marks: d.trail(hop) }));
  }
}
```

In a checked explanation, take the path from the model and test which store the request actually reads. Pass the same path segment to `walk` and `trail`.

In `const hop`, change only `Reply` to `D1`. Keep the list around the pair.

```ts
const hop = [['KV', 'D1']] as const;
```

Preview captures the diagram. If you’re working entirely in the terminal, run `npm run rayner -- snapshots try` once before `see`. Changing the hop reuses the same diagram.

Replay the same step with `npm run --silent rayner -- see try --link '?step=next'`. Look for `Travelled: KV cache → D1: miss`. The trail keeps that link marked after the token disappears. The diagram alone cannot establish which path a real request took. [Diagram capture](REFERENCE.md#diagrams)

</details>

### Code diff

<details>
<summary>Who benefits when the limit rises by one?</summary>

<!-- try diff -->
```ts
import { Scene, Code, TransformDiff } from 'rayner';
import { stage } from 'rayner/explain';

export default class Limit extends Scene {
  override async construct() {
    const n = 5;
    const limit = 5;
    const code = (bound: number) => new Code([
      `const n = ${n}`, `n < ${bound}  // ${n < bound}`,
    ], { fontSize: 0.6 });
    const s = stage(this), before = code(limit), after = code(limit + 1).alignTo(before, [-1, 0]);
    await this.step('before', {
      title: 'Does the input pass?',
      caption: 'Would raising the limit by one change the answer?',
    });
    await s.enter(before);
    await this.step('after', {
      title: 'Raise the limit by one',
      caption: 'Which inputs now pass? Try one just below the old limit and one just below the new limit.',
    });
    await this.play(new TransformDiff(before, after));
  }
}
```

In a checked explanation, put the comparison in `model.ts` and test the values below, at and above the old limit. When the diff replaces a plain code block entered with `s.enter`, the stage reads the new lines automatically.

At 5 the result flips from false to true. Set `n` to 4. Both rules accept it. At 6 both reject it. Does that mean only 5 changes? Try 5.5. Every number from 5 up to, but excluding, 6 now passes. Change `limit` to 7 and predict where that interval moves.

To compare the two results in a terminal, run `npm run --silent rayner -- see try --link '?step=before'` and repeat with `?step=after`. Append `--json` to compare the lines in `step.derived.picture.entries[0].items`.

The comments come from evaluating each comparison. `TransformDiff` animates the edit. Aligning the left edges keeps the unchanged first line still as `false` becomes `true`.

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
- **Reader's own work:** Predict which item each policy evicts for D. Switch the last four requests. Then predict what MRU would drop if B were requested again just before D. Choose a ninth request that narrows the gap.
- **Checked against:** the four-slot eviction sequences in Wikipedia’s worked examples, tested in `model.test.ts`. The three-slot hit counts come from this model.
- **Grounding:** read: Wikipedia’s “Cache replacement policies” (revision 1376205644) and Chou and DeWitt on repeated scans (VLDB 1985)
- **Leaves out:** the cost of tracking recency, latency, and random access, where Chou and DeWitt report that the choice is immaterial; the comparison covers eight requests through three slots and one follow-up request.

## Check yourself

1. A full cache misses. Which item does each policy evict?
   LRU evicts the item used longest ago; MRU evicts the item used most recently.
2. Why does LRU miss all four requests on the second pass through A B C D?
   Each miss evicts the oldest item, which is exactly the item the loop asks for next.
3. Which policy should manage a buffer for a file scanned over and over that does not fit in memory?
   MRU keeps some items across passes, while LRU evicts each item before it is needed again. Try this with three slots and four items.
4. Immediately repeat the ninth request. Does the gap shrink again?
   No. Both caches now hold that item. Each gets one hit, so the difference stays the same.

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

test("MRU matches Wikipedia's example: E replaces D, then D replaces C", () => {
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
```

### `scene.ts`

<!-- lru-mru/scene.ts -->
```ts
import { Scene } from 'rayner';
import { stage, setting, settingsOf } from 'rayner/explain';
import type { ExplainerMeta } from 'rayner/explain';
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
```

### Drawing a picture of your own

The card is a ready-made picture. When the picture should look like the thing itself, draw it by hand with the [drawing kit](REFERENCE.md#drawing-kit), `rayner/drawing`, the same module the card comes from. A picture module like this one draws one policy's cache as a row of slots, newest first:

<!-- kit example, run by test/drawing.test.ts -->
```ts
import type { DrawContext } from 'rayner/drawing';
import { MARGIN, SPACE, TYPE, addAll, connector, keyedParts, label, tile, tones } from 'rayner/drawing';

/** One policy's cache, newest first: a box per slot, keyed by its item, the newest in use. */
export function drawSlots(s: DrawContext, policy: string, cache: readonly string[], y: number) {
  const parts = keyedParts(), t = tones(s);
  parts.add(label(s, policy, { at: [MARGIN.left, y], color: t.soft, bold: true, align: 'start' }), `${policy}:name`);
  cache.forEach((item, i) =>
    addAll(parts, tile(s, item, { at: [-3 + i * (1.6 + SPACE.m), y], width: 1.6, raised: true, size: TYPE.small, key: `${policy}:${item}`, active: i === 0 })));
  parts.add(connector(s, [[-3.9, y - 0.6], [1.9, y - 0.6]]), `${policy}:shelf`);
  return parts.group();
}
```

- This drawing uses `label` for each line of text. By default it centres the line on `at` and uses `TYPE.small`. Set `align` to place the start or end there. Choose a larger kit size for emphasis. The kit rejects smaller sizes to keep the text legible on phones.
- `tones(s)` names the stage's colours by role: `soft` for secondary words, `idle` for what is not in use, `ink` for what is.
- `tile` with `raised: true` draws a slot as a structure's body, in use when `active`. Given a `key`, it keys its two parts, the box and its label, and `addAll` adds them under their own keys. A slot is keyed by its item, so when C moves from newest to second, `view.sync()` slides it there instead of fading one C out and another in.
- `connector` draws a line through points, with rounded corners when there are any. It is a `Line`, so `rayner check` fails one that crosses a label.

To draw these rows, give `steps` one drawing that calls `drawSlots` for each policy. Use the item as its key within a row. On a cache hit you can then follow the same item to the front. For a request travelling between the rows, see [transitions in beats](REFERENCE.md#transitions-in-beats).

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

Read the `send` lines first. The story asks for three things, to clear the biggest disk, move it and rebuild. The [model](../scenes/tutorial/hanoi/model.ts) supplies the moves. One [drawing](../scenes/tutorial/hanoi/picture.ts) shows each result, whether you or the story chose the move.

<!-- hanoi/scene.ts -->
```ts
import { Scene } from 'rayner';
import { setting, settingsOf, stage } from 'rayner/explain';
import { MOVES, finished, next, plan, start } from './model.ts';
import { drawTower, lift, sayTower } from './picture.ts';

export default class Hanoi extends Scene {
  static meta = { sources: ['https://en.wikipedia.org/wiki/Tower_of_Hanoi'] };
  static settings = [setting('disks', 'Disks', ['3', '4'], '3')];
  override state = start(Number(settingsOf(this, Hanoi).disks));

  override async construct() {
    const n = this.state.pegs[0]!.length;
    const [clear, largest, rebuild] = plan(n);
    const pegs = ['A', 'B', 'C'];
    const spare = pegs.find(peg => !largest.includes(peg))!;
    const half = clear.length, total = half + 1 + rebuild.length;
    const transfer = `${half} ${half === 1 ? 'move' : 'moves'}`;

    await stage(this, { headingSize: 0.54 }).steps([
      {
        id: 'start', title: 'Move the tower from A to C',
        caption: `Move one top disk at a time to an empty peg or onto a larger disk. For example, ${clear[0]} moves disk 1 off A. Could you put disk 2 on top of it?`,
        predict: { prompt: `Where must the smaller disks wait so disk ${n} can go straight to C?`, options: pegs, answer: spare },
      },
      {
        id: 'clear', title: 'Park the smaller tower on B', send: clear, live: true,
        caption: `A must be clear above disk ${n}. C must be empty to receive it. That leaves B. You can borrow C on the way. Can you leave disk 1 there? Try B→C, then A→C. Undo the first move and try A→C again. What made the difference?`,
      },
      {
        id: 'largest', title: `Disk ${n} goes to C`, send: [largest], live: true,
        caption: `Disk ${n} moves ${largest}. The tower on B stays intact. A is free, and C can take any smaller disk. Can you move that same tower from B to C in the ${transfer} it took to get it off A?`,
      },
      {
        id: 'solved', title: `${half} + 1 + ${half} = ${total} moves`, send: rebuild, live: true,
        caption: `The smaller tower moves twice and the largest disk once. Disk ${n} stays on C while the smaller disks rebuild above it. A to B and B to C are the same puzzle with different peg names. Each takes ${transfer}. Start again from A. Suppose B were the goal. Where would the smaller disks have to wait? Try getting them there.`,
      },
    ], {
      events: MOVES, next, end: t => finished(t, n) ? 'the tower is on C' : undefined,
      draw: drawTower, describe: sayTower, transition: lift, runTime: 1,
    });
  }
}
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
- **Leaves out:** extra pegs and other rules.

## Check yourself

1. Change the goal from C to B. Why would parking the smaller disks on B now be a mistake?
   They would block the largest disk. A must be clear above it and B must be empty, so the smaller tower must wait on C.

2. Disks 1 and 2 are on C. Disk 3 is on B. Where must both small disks go before disk 3 can move directly to C?
   On A. Disk 3 must be uncovered on B and C must be empty to receive it. Only A can hold the smaller disks.
3. If three disks take seven moves, how many do four need?
   Fifteen. Move the top three to B in seven moves, move disk 4 to C, then bring the three across in seven more.

## Why this explainer

Start with the bottom disk. The smaller disks have to form a tower on the spare peg before the bottom disk can move. After it lands, the smaller tower still has to travel to the goal. Taking the bottom disk on a detour adds a move and forces another transfer of the smaller tower.
```

The model gives each move its effect or a reason for refusing it. Its [test](../scenes/tutorial/hanoi/model.test.ts) searches every arrangement for two through six disks and compares the shortest routes with `solve()`. The [scene test](../scenes/tutorial/hanoi/scene.test.ts) searches again using a separate representation of the puzzle, then checks every move and the prediction at each size.

<!-- hanoi/model.ts -->
```ts
import { refuse } from 'rayner/explain';
// The Tower of Hanoi's constraints: three pegs, one disk moved at a time from the top of a peg,
// onto an empty peg or a larger disk. What it leaves out: more than three pegs; and the fewest-move
// counts are proved by searching every arrangement from two through six disks (model.test.ts),
// so larger towers rest on the pattern solve() follows, not on a search.

export const MOVES = ['A→B', 'A→C', 'B→A', 'B→C', 'C→A', 'C→B'] as const;
export type Move = typeof MOVES[number];
/** Each peg's disks, bottom first; disk 1 is the smallest. */
export type Tower = { pegs: number[][] };

/** `n` disks on peg A, the largest at the bottom. */
export const start = (n: number): Tower => ({ pegs: [Array.from({ length: n }, (_, i) => n - i), [], []] });

/** A move names its source and target pegs in order. */
export function endpoints({ pegs }: Tower, move: Move) {
  const peg = (name: string) => pegs['ABC'.indexOf(name)]!;
  return { from: peg(move[0]!), to: peg(move[2]!) };
}

/** The tower after `move`, or the rule that refuses it. */
export function next(tower: Tower, move: Move) {
  const copy = { pegs: tower.pegs.map(p => p.slice()) };
  const { from, to } = endpoints(copy, move);
  const disk = from.pop(), under = to.at(-1);
  if (disk === undefined) return refuse(`peg ${move[0]} is empty`);
  if (under !== undefined && under < disk) return refuse(`disk ${disk} cannot sit on the smaller disk ${under}`);
  to.push(disk);
  return copy;
}

/** Clear the largest disk, carry it, then bring the smaller tower back on top. */
export function plan(n: number, from = 'A', to = 'C', spare = 'B'): [Move[], Move, Move[]] {
  if (n < 1) throw new RangeError('A tower needs at least one disk');
  return [solve(n - 1, from, spare, to), `${from}→${to}` as Move, solve(n - 1, spare, to, from)];
}

/** All moves in order. With no smaller disks there is nothing to move. */
export function solve(n: number, from = 'A', to = 'C', spare = 'B'): Move[] {
  return n === 0 ? [] : plan(n, from, to, spare).flat();
}

/** Whether all `n` disks are on C, where the story ends. */
export const finished = (t: Tower, n: number) => t.pegs[2]!.length === n;
```

</details>

When editing this repository, run `node tools/repo/docs-code.ts --write` to refresh the printed source blocks.
