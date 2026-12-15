import { Scene, FadeIn, Text } from '../../../src/index.ts';
import type { Mobject } from '../../../src/index.ts';
import { setting, settingsOf, stage, Machine } from '../../../explain/index.ts';
import type { ExplainerMeta } from '../../../explain/index.ts';
import { dictStory, route, lookup, DICT_EVENTS, dictStart, dictNext } from './model.ts';
import type { DictState, DictEvent, DictPolicy } from './model.ts';
import { picture, stateView, visit } from './picture.ts';
import { listed } from '../lib/format.ts';
import { checkedBy } from '../lib/claims.ts';

/** A picture's words, in drawing order: what the stage says it shows. */
const words = (m: Mobject) => m.family().filter((t): t is Text => t instanceof Text).map((t) => t.text).filter(Boolean).join('. ');

export default class PythonDict extends Scene {
  override state: DictState = dictStart('incorrect-clear');

  static meta = {
    watch: [{source:'model',key:'policy',label:'Active deletion rule'}, {source:'local',key:'policy',label:'Rule in this example'}] as const,
    sources: [
      'https://github.com/python/cpython/blob/v3.12.14/Objects/dictobject.c',
      'https://github.com/python/cpython/blob/v3.12.14/Include/internal/pycore_dict.h',
      'https://just-taking-a-ride.com/inside_python_dict/',
    ],
    // "Never used" names a slot's state; the tests hold what the sentences say about it.
    claims: [
      ...checkedBy(
        'model.test.ts: a probe route reads each visited slot in turn',
        'never been used',
        'never-used slot',
        'reads never used, and stops',
      ),
      ...checkedBy(
        'model.test.ts: dictionary slots and deleted entries match captured CPython 3.12 storage',
        'key 24 was never stored',
        'whose key never matches',
        'keeps only',
      ),
    ],
  } satisfies ExplainerMeta;
  static settings = [setting('key', 'Look up key', [['8', '8: pear'], ['16', '16: plum']])];
  override async construct() {
    const key = Number(settingsOf(this, PythonDict).key),
      m = dictStory(key),
      sixteen = key === 16 ? m.before : lookup(m.original, 16),
      eight = key === 8 ? m.before : lookup(m.original, 8);
    const value = m.before.value!,
      entry = m.original.entries.findIndex((e) => e.key === key),
      home = m.original.indices.indexOf(entry);
    const onward = m.repaired.slots.slice(1);
    const missingRoute = route(m.correct, m.missing);
    const missingPasses = missingRoute.hops.slice(0, -1).map(({ slot, reads }) =>
      `${typeof reads === 'number' ? 'key ' : ''}${reads} at ${slot}`);
    const missingStop = missingRoute.hops.at(-1)!.slot;
    /** The first never-used slot that one of 24's arrows flies over, and the hop that flies over it, from the route. */
    const offRoute = missingRoute.passedOver[0],
      overHop = offRoute === undefined ? -1 : m.missing.slots.findIndex((b, i) => i > 0 && Math.min(b, m.missing.slots[i - 1]!) < offRoute && offRoute < Math.max(b, m.missing.slots[i - 1]!));

    const s = stage(this, { style: 'github-light', headingSize: 0.6 });
    await s.steps([
      {
        id: 'question',
        title: `Delete key 0. Can Python still find key ${key}?`,
        line: `Predict: if del d[0] just empties slot 0, what does d[${key}] give?`,
        caption: `You delete one key. Could another value disappear from view? Find ${value} in entry ${entry}. Slot ${home} points to it. A dash means a slot has never been used. Suppose deletion replaced slot 0 with a dash. Would d[${key}] still work?`,
        state: { dict: m.original, result: m.before, key, policy: 'prediction' },
        predict: { options: [value, 'KeyError'], answer: m.broken.found ? m.broken.value! : 'KeyError' },
        draw: ({ dict, result }, drawing) => picture(drawing, {
          dict,
          path: null,
          ask: `d[${result.key}]`,
          middle: `now: ${result.value}`,
          outcome: 'after del d[0]?',
          found: null,
          bad: [0],
          note: '– marks a slot that has never been used.',
        }),
      },
    ]);

    // Replay identical events under both policies. Keep the second machine for the missing-key lookup.
    const play = async (policy: DictPolicy) => {
      await s.clear({ runTime: 0.18 });
      this.state = dictStart(policy);
      const pictures = s.view((st, _shown, drawing) => picture(drawing, stateView(st)));
      const machine = new Machine(this, {
        events: DICT_EVENTS,
        next: dictNext,
        views: [pictures],
        runTime: ({ event }) => (event.startsWith('del ') ? 1 : 0.8),
      });
      s.keep(pictures, { describe: () => words(pictures.current) });
      s.opening(pictures);
      await this.play(new FadeIn(pictures, { runTime: 0.24 }));
      await machine.sendSequence(['del d[0]', `d[${key}]` as DictEvent]);
      return machine;
    };

    await this.step('broken', {
      title: `Empty slot 0, and d[${key}] can no longer find ${value}`,
      line: `The search for ${key} starts at slot 0, reads never used, and stops.`,
      caption: `Suppose deletion cleared slot 0. A dash means insertion would have stopped here. Why search farther? Yet inserting ${key} had to pass this occupied slot to store ${value} in entry ${entry}. An emptied slot would end the search early, so deletion leaves a marker that says keep looking.`,
    });
    await play('incorrect-clear');

    await this.step('marker', {
      title: 'CPython leaves D in slot 0, and the search goes on',
      line: 'Predict: key 24 was never stored and starts at slot 0. Where does its search stop, and why?',
      // The route's later slots and the never-used slot it flies over; the answer is where the model's search stops.
      predict: { options: [...new Set([...m.missing.slots.slice(1), ...(offRoute === undefined ? [] : [offRoute])])].sort((a, b) => a - b).map((i) => `slot ${i}`), answer: `slot ${missingStop}` },
      caption: `Compare slot 0 after deleting key 0. With either rule, entry 0 is empty and ${value} stays in entry ${entry}. A dash stops the search. CPython leaves D, a marker whose key never matches, so d[${key}] continues to ${onward.join(', then ')} and finds ${m.repaired.value}. For 24 start at 0. After each probe multiply the slot by 5, add 1 and take the remainder after division by 8. Which slot ends the search? Try d[24] to check.`,
    });
    const cpython = await play('CPython marker');
    cpython.offer();

    // The same dict answers the prediction: d[24] is one more event, so the route and the panel morph from d[key]'s.
    await this.step('missing', {
      title: `Answer: at slot ${missingStop}, the first never-used slot on its route`,
      line: 'D and taken slots send a search on; a never-used slot stops it.',
      caption: `Key 24’s search passes ${listed(missingPasses)}, and stops at slot ${missingStop}, which has never been used: 24 is not in the dict. ${
        offRoute === undefined
          ? ''
          : `Slot ${offRoute} has never been used either, but the arrow from ${m.missing.slots[overHop - 1]} to ${m.missing.slots[overHop]} skips it. `
      }Try del d[8], then d[16]. Can the search reach plum through two deletion markers? Where would a dash have stopped it?`,
    });
    await cpython.send('d[24]');
    cpython.offer();

    await s.steps([
      {
        id: 'hash',
        kind: 'detail',
        title: 'Why slot 0: all three keys start there',
        line: 'An eight-slot index keeps only the hash’s low three bits.',
        caption: `For these keys, Python uses the integer itself as its hash, so the hashes are ${m.starts.map((h) => h.hash).join(', ')}. With eight slots, Python keeps only the last three bits of the hash, and all three end in 000 in binary, so all three keys start at slot 0. Key 0 was stored first and took it.`,
        state: { dict: m.original, result: m.before, key, policy: 'CPython marker' },
        draw: ({ dict, result }, drawing) => picture(drawing, {
          dict,
          path: null,
          ask: `d[${result.key}]`,
          middle: '',
          outcome: '',
          found: null,
          bad: [],
          lit: [0],
          note: 'Start slot: the last three bits of the hash.',
          hashes: m.starts,
        }),
      },
      {
        id: 'collision',
        kind: 'detail',
        title: 'A taken slot sends the search on',
        line: `Key 16 passes taken slots ${listed(sixteen.slots.slice(0, -1).map(String))} to reach slot ${sixteen.slots.at(-1)}.`,
        caption: `When a key’s slot is taken, Python works out the next slot from the hash and tries again. Storing 8, it found slot 0 taken and used slot ${eight.slots.at(-1)}; storing 16, it found ${listed(sixteen.slots.slice(0, -1).map(String))} taken and used slot ${sixteen.slots.at(-1)}. A lookup retraces the same path, checking the key in each taken slot, until the key matches or it reads a never-used slot. That is why an emptied slot 0 stops the search for 8 and for 16.`,
        state: { dict: m.original, result: sixteen, key: sixteen.key, policy: 'CPython marker', route: route(m.original, sixteen) },
        draw: ({ dict, result }, drawing) => picture(drawing, {
          dict, path: result, ask: `d[${result.key}]`, middle: visit(result),
          outcome: result.value!,
          found: result.found,
          bad: [],
          note: `Key 16 visits ${result.slots.join(' > ')}; key 8 visits ${eight.slots.join(' > ')}.`,
        }),
      },
    ]);
  }
}
