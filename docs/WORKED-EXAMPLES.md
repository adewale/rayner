# Worked examples

After [your first explainer](TUTORIAL.md), use these when the reader needs to follow the same objects across steps or try their own moves. Run the preview commands from a checkout after `npm ci`. The examples below show the package imports you would use in your own project.

## Compare two policies

```sh
npm run rayner -- preview scenes/tutorial/lru-mru --watch
```

Which cache entry should you drop? Change only the last four requests to reverse the winner. Here the same two columns persist while a different row lights up. A [view](VIEWS.md) keeps those columns tied to the model.

### `script.md`

<!-- lru-mru/script.md -->
```md
# What is the difference between LRU and MRU?

- **Reader:** a developer choosing a replacement policy who assumes recently used data is always worth keeping.
- **Answer:** LRU evicts the item used longest ago
- **Changed condition:** the last four of eight requests through three slots. After A B C D, repeating A B C D gives LRU 0 hits and MRU 3; changing them to C D C D gives LRU 4 and MRU 0. The first four requests, and so the first eviction, are the same in both.
- **Reader's own work:** predict which item each policy evicts when D arrives; switch the requests between A B C D again and C D C D; answer the reader questions.
- **Checked against:** the worked LRU and MRU examples in Wikipedia's "Cache replacement policies", in `model.test.ts`; Chou and DeWitt (VLDB 1985) for when MRU suits a file scanned over and over.
- **Leaves out:** the cost of tracking recency, latency, and random access, where Chou and DeWitt report that the choice is immaterial; the hit counts are for eight requests through three slots.

## Check yourself

1. A full cache misses. Which item does each policy evict?
   LRU evicts the item used longest ago; MRU evicts the item used most recently.
2. Why does LRU miss every request when a loop is one item larger than the cache?
   Each miss evicts the oldest item, which is exactly the item the loop asks for next.
3. Which policy should manage a buffer for a file scanned over and over that does not fit in memory?
   MRU: it keeps most of the loop in the cache, while LRU evicts each item just before it is needed again.

## Why this explainer

The tempting shortcut is that keeping recent items is always right. A loop over more items than the cache holds is the request pattern that proves it wrong, and Chou and DeWitt make the same point for a file scanned repeatedly that does not fit in memory. So the explainer isolates the one decision where the policies differ, which item D evicts, before it shows what that decision costs over the whole sequence, and then changes only the last four requests so the same rule wins the other way. A trace table of eight requests would answer the question for a reader who already reads trace tables; the steps exist to separate the decision from its cost.

The ending is the limit: these are hit counts for one short sequence, not a claim about latency, bookkeeping or random access.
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
export function run(policy: Policy, size: number, requests: string[]): Request[] {
  let cache: string[] = [];
  return requests.map((key) => {
    const hit = cache.includes(key);
    let evicted: string | undefined;
    if (!hit && cache.length === size) evicted = policy === 'lru' ? cache.at(-1) : cache[0];
    cache = [key, ...cache.filter((k) => k !== key && k !== evicted)];
    return { key, hit, evicted, cache };
  });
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
```

### `scene.ts`

<!-- lru-mru/scene.ts -->
```ts
import { Scene } from 'rayner';
import { stage, settingsOf, view } from 'rayner/explain';
import type { ExplainerMeta } from 'rayner/explain';
import { card } from 'rayner/drawing';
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
  static settings = [{ id: 'next', label: 'After A B C D, request', default: 'loop', options: [{ value: 'loop', label: 'A B C D again' }, { value: 'reuse', label: 'C D C D' }] }] as const;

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
    // The card is a view: its values are the model's (this.state), and the row it lights is how the
    // step shows them (this.shown). Each step changes them, and the card is redrawn from both.
    const show = async (n: number, lit: string | null = null) => {
      this.state = shown(n);
      this.shown = { lit };
      await this.play(cache.sync());
    };

    await this.step('full', { title: 'Same items, same order', line: 'A, B and C missed and filled all three slots.', caption: 'Both caches have seen the same three requests, so both hold C, B, A from newest to oldest. The next request, D, misses in both and forces each policy to evict one item.' });
    this.state = shown(3);
    this.shown = { lit: null };
    const cache = view(this, (st, sh, drawing) => {
      return card(drawing, [
        ['Requests', st.Requests],
        ['Slots', SIZE],
        ['Newest first', ...st['Newest first']],
        ['Evicted', ...st.Evicted],
        ['Hits', ...st.Hits],
      ], { columns: ['LRU', 'MRU'], width: 6.8, size: 0.3, lit: sh.lit === null ? null : { row: sh.lit }, key: 'cache' });
    }, { drawing: s.drawing, place: false });
    await s.enter(cache, { runTime: 0.35 });

    const [lruOut, mruOut] = [trace.lru[3]!.evicted, trace.mru[3]!.evicted];
    await this.step('evict', { title: 'D evicts opposite ends', line: `LRU drops ${lruOut}, the oldest; MRU drops ${mruOut}, the newest.`, caption: `LRU evicts the item used longest ago, ${lruOut}. MRU evicts the item used most recently, ${mruOut}. Each then records D as its newest item.` });
    await show(4, 'Evicted');

    const lruHits = trace.lru.filter((r) => r.hit).length, mruHits = trace.mru.filter((r) => r.hit).length;
    await this.step('rest', {
      title: `LRU ${lruHits} hits, MRU ${mruHits}`,
      caption: next === 'loop'
        ? 'The loop asks for A, B, C and D again. LRU always evicts the item the loop needs next, so all eight requests miss. MRU evicted C to make room for D, so on the second pass A, B and D hit and only C misses.'
        : 'C and D now alternate. LRU still holds both after evicting A, so all four repeats hit. MRU evicts the item requested just before, which is always the next one requested, so all four repeats miss.',
    });
    await show(8, 'Evicted');

    await this.step('verdict', {
      title: next === 'loop' ? 'A loop favours MRU' : 'Reuse favours LRU',
      caption: next === 'loop'
        ? `On this loop MRU hits ${mruHits} times and LRU ${lruHits}. Four items do not fit in three slots, which is when Chou and DeWitt recommend MRU for a repeated scan; a file that fits should stay in memory. The counts leave out what tracking recency costs.`
        : `On this pattern LRU hits ${lruHits} times and MRU ${mruHits}, because the items just used are the next ones requested. The counts cover eight requests through three slots and leave out what tracking recency costs.`,
    });
    await show(8, 'Hits');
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

- `label` draws a line of words, centred on `at` unless `align` says its start or end, at `TYPE.small` unless given one of the kit's other sizes; anything smaller is refused, because a phone could not read it. Scenes draw words with it, not with the engine's `Text`.
- `tones(s)` names the stage's colours by role: `soft` for secondary words, `idle` for what is not in use, `ink` for what is.
- `tile` with `raised: true` draws a slot as a structure's body, in use when `active`. Given a `key`, it keys its two parts, the box and its label, and `addAll` adds them under their own keys. A slot is keyed by its item, so when C moves from newest to second, `view.sync()` slides it there instead of fading one C out and another in.
- `connector` draws a line through points, with rounded corners when there are any. It is a `Line`, so `rayner check` fails one that crosses a label.

In the scene, `view(this, (st, _shown, drawing) => new Group(drawSlots(drawing, 'LRU', st.lru, 1), drawSlots(drawing, 'MRU', st.mru, -1)), { drawing: s.drawing })` makes it a view of the state, and `check` redraws it from every step's state as it does the card. For motion that explains, such as a request travelling to the cache, `beats` and `flight` author a machine's transition in which changed words are replaced and a token flies its route ([transitions in beats](REFERENCE.md#transitions-in-beats)).

## Explore a puzzle

Try moving the disks yourself after the guided solution. This is [`scenes/tutorial/hanoi`](../scenes/tutorial/hanoi), a Tower of Hanoi with three disks, or four with the **Disks** setting. `rayner check` explores all 27 arrangements of three disks and all 81 of four, and [`test/explain-tutorial.test.ts`](https://github.com/adewale/rayner/blob/main/test/explain-tutorial.test.ts) fails if the files below differ from those in the repository.

![The explainer's four steps for three disks: the tower on peg A; disks 1 and 2 moved to B; disk 3 moved to C; the tower rebuilt on C after 7 moves.](https://raw.githubusercontent.com/adewale/rayner/main/docs/images/hanoi-steps.png)

The script's header is what the explainer must achieve. Rayner reads it: the question is the page's title, some step must state the answer, the player asks the reader questions (the script's `## Check yourself` list), and the page says what the model is checked against. Below the header is the author's own reasoning:

<!-- hanoi/script.md -->
```md
# How few moves can carry a tower to another peg?

- **Reader:** knows the rules of the puzzle, or can read them in one sentence, and has never asked why the answer is seven.
- **Answer:** the smaller tower moves twice and the largest disk once.
- **Changed condition:** four disks. The count becomes 15, and disk 1's first move flips from C to B, which shows the plan nesting inside itself.
- **Reader's own work:** predict the count first; at the end, carry the tower from the full stack on A and try to beat seven.
- **Checked against:** a search of every arrangement of three, four and five disks, in the model's own tests (`model.test.ts`); no outside system.
- **Leaves out:** more than three pegs, and towers of more than five disks, which rest on the pattern.

## Check yourself

1. Suppose the tower must end on B instead. Where must disks 1 and 2 be when disk 3 moves?
   On C: disk 3 needs B empty to land there, so the smaller tower waits on the other peg.
2. How few moves carry five disks, and where does disk 1 go first?
   31: the four-disk tower moves twice, 15 moves each time, and disk 5 once. Disk 1 goes first to C, as it does for three disks.

## Why this explainer

Most people meet the Tower of Hanoi as a puzzle about patience and learn the answer, seven, as a fact. The point of this explainer is that seven is not a fact to memorise: it falls out of one observation about the largest disk. It cannot move until everything above it is out of the way, and the only place to put "everything above it" is the spare peg. That is the same puzzle one size smaller, and once it is solved it has to be solved again to put the tower back. Three, one, three.

The four-disk setting is there to stop the reader treating that as a trick for three disks. Fifteen is seven, one, seven; and the first move flipping to B is the plan visibly nesting, which a reader who has only memorised moves cannot explain.

The live ending matters because a reader who believes seven is the minimum should be able to try to beat it and fail, with the rules refusing each illegal move and saying why.
```

The model is the rules: what a move does, and why the rules refuse one, in the words the reader will see. Its [test](scenes/tutorial/hanoi/model.test.ts) searches every arrangement, confirms that no route beats 7 moves for three disks, 15 for four or 31 for five, and checks that `solve()` takes that many:

<!-- hanoi/model.ts -->
```ts
import { refuse } from 'rayner/explain';
import type { Refusal } from 'rayner/explain';
// The Tower of Hanoi's constraints: three pegs, one disk moved at a time from the top of a peg,
// onto an empty peg or a larger disk. What it leaves out: more than three pegs; and the fewest-move
// counts are proved by searching every arrangement of three, four and five disks (model.test.ts),
// so larger towers rest on the pattern solve() follows, not on a search.

export type Move = 'A→B' | 'A→C' | 'B→A' | 'B→C' | 'C→A' | 'C→B';
export const MOVES: readonly Move[] = ['A→B', 'A→C', 'B→A', 'B→C', 'C→A', 'C→B'];
/** Each peg's disks, bottom first; disk 1 is the smallest. */
export type Tower = { pegs: number[][] };

/** `n` disks on peg A, the largest at the bottom. */
export const start = (n: number): Tower => ({ pegs: [Array.from({ length: n }, (_, i) => n - i), [], []] });

/** The tower after `move`, or the rule that refuses it. */
export function next({ pegs }: Tower, move: Move): Tower | Refusal {
  const [from, to] = ['ABC'.indexOf(move[0]!), 'ABC'.indexOf(move[2]!)];
  const disk = pegs[from]!.at(-1), under = pegs[to]!.at(-1);
  if (disk === undefined) return refuse(`peg ${move[0]} is empty`);
  if (under !== undefined && under < disk) return refuse(`disk ${disk} cannot sit on the smaller disk ${under}`);
  return { pegs: pegs.map((p, i) => (i === from ? p.slice(0, -1) : i === to ? [...p, disk] : p)) };
}

/** Carry the top `n` disks: the `n − 1` above go to the spare peg, disk `n` moves, then they follow it. */
export function solve(n: number, from = 'A', to = 'C', spare = 'B'): Move[] {
  if (n === 0) return [];
  return [...solve(n - 1, from, spare, to), `${from}→${to}` as Move, ...solve(n - 1, spare, to, from)];
}

/** Whether all `n` disks are on C, where the story ends. */
export const finished = (t: Tower, n: number) => t.pegs[2]!.length === n;
```

The scene is the explanation: each step's words, and which moves it plays. How one arrangement looks is in [`picture.ts`](scenes/tutorial/hanoi/picture.ts). The last step is live: once the tower is on C, the reader's own moves start again from A:

<!-- hanoi/scene.ts -->
```ts
import { Scene } from 'rayner';
import { stage, settingsOf, Machine, view } from 'rayner/explain';
import type { ExplainerMeta } from 'rayner/explain';
import { MOVES, finished, next, solve, start, type Move, type Tower } from './model.ts';
import { drawTower, sayTower } from './picture.ts';

export default class Hanoi extends Scene {
  static meta = { sources: ['https://en.wikipedia.org/wiki/Tower_of_Hanoi'] } satisfies ExplainerMeta;
  static settings = [{ id: 'disks', label: 'Disks', default: '3', options: [{ value: '3', label: '3' }, { value: '4', label: '4' }] }] as const;
  override state: Tower = start(Number(settingsOf(this, Hanoi).disks));

  override async construct() {
    const n = Number(settingsOf(this, Hanoi).disks), moves = solve(n), few = (moves.length - 1) / 2;
    const smaller = n === 3 ? 'disks 1 and 2' : `disks 1 to ${n - 1}`, first = moves[0]!.at(-1);
    const s = stage(this, { headingSize: 0.54 });
    const tower = view(this, (t, _shown, drawing) => drawTower(t, n, drawing.look), { drawing: s.drawing });
    // Once the tower is on C the story ends, so the reader's own moves start again from A.
    const machine = new Machine<Tower, Move>(this, { start: start(n), events: MOVES, next, views: [tower],
      end: (t) => (finished(t, n) ? 'the tower is on C' : undefined) });

    await this.step('start', { title: 'Carry the tower from A to C', line: 'Predict: how few moves can do it?',
      caption: `Move one disk at a time, from the top of a peg onto an empty peg or a larger disk. How few moves carry all ${n} disks from A to C? There is a way to know without trying them all.` });
    await s.enter(tower, { describe: () => sayTower(this.state) });
    s.opening(tower, { keep: true });

    await this.step('clear', { title: `Disk ${n} needs the others out of the way`, line: 'So the smaller tower moves twice and the largest disk once.',
      caption: `Disk ${n} cannot move while a disk sits on it, and it needs C empty to land there, because it is the largest disk. So ${smaller} first stack on B, the spare peg: the same puzzle one size smaller, solved in ${few} moves. They will have to come back on top afterwards.` });
    await this.play(machine.sendSequence(moves.slice(0, few)));

    await this.step('largest', { title: `Disk ${n} moves once`, line: `${few + 1} moves so far. Disk 1 went first to ${first}.`,
      caption: `Disk ${n} goes straight to the empty C, and will not need to move again. Look back at the first move: disk 1 went to ${first}. Each smaller tower inside the plan heads for the other peg from the tower around it, so with three disks disk 1 starts toward C, and with four toward B.` });
    await this.play(machine.sendSequence([moves[few]!]));

    await this.step('solved', { title: `Answer: ${moves.length} moves`, line: `${few} + 1 + ${few}: the smaller tower twice, the largest disk once.`,
      caption: `The smaller tower climbs back onto disk ${n}: ${few} more moves, ${moves.length} in all, and no route is shorter. Three disks take 7 moves and four take 15. Now carry it yourself: your moves start from the full tower on A, and a move the rules forbid is refused, with the reason.` });
    await this.play(machine.sendSequence(moves.slice(few + 1)));
  }
}
```

Preview the puzzle with `npm run rayner -- preview scenes/tutorial/hanoi --watch`.
