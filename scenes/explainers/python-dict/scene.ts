import type { DrawContext } from '../../../explain/drawing.ts';
import { keyed } from '../../../src/index.ts';
import { setting, explain } from '../../../explain/index.ts';
import { EMPTY, DELETED, dictStory, route, lookup, DICT_EVENTS, dictStart, dictNext } from './model.ts';
import type { DictState, DictEvent } from './model.ts';
import { picture, stateView, visit } from './picture.ts';
import { listed } from '../lib/format.ts';
import { checkedBy } from '../lib/claims.ts';

export default explain({
  meta: {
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
  },
  settings: [setting('key', 'Look up key', [['8', '8: pear'], ['16', '16: plum']])],
  style: 'github-light', headingSize: 0.6,
  model: (): DictState => dictStart('incorrect-clear'),
  narrative(say, options) {
    const key = Number(options.key),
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

    const originalLookup = { dict: m.original, result: m.before, key, policy: 'prediction' };
    say('question', {
      title: `Can deleting apple hide ${value}?`,
      line: `Predict: if del d[0] just empties slot 0, what does d[${key}] give?`,
      caption: `Your Python dictionary has three entries. Key 0 gives apple, 8 gives pear and 16 gives plum. After del d[0], you expect d[${key}] to keep giving ${value}. Why should removing one fruit affect another?\n\nCPython 3.12 keeps an eight-slot index for this dictionary. Each occupied slot holds the number of an entry. All three keys try slot 0 first. Apple got there first, so pear took slot 1 and plum took slot 6.`,
      example: originalLookup,
      predict: { options: [value, 'KeyError'], answer: m.broken.found ? m.broken.value! : 'KeyError' },
      draw: ({ dict, result }: typeof originalLookup, drawing: DrawContext) => picture(drawing, {
        dict,
        path: null,
        ask: `d[${result.key}]`,
        middle: `now: ${result.value}`,
        outcome: 'after del d[0]?',
        found: null,
        bad: [0],
        note: '– marks a slot that has never been used.',
      }),
    });

    // Replay identical events under both policies, then continue on the marked table.
    const replay = ['del d[0]', `d[${key}]` as DictEvent] as const;
    const rules = {
      events: DICT_EVENTS, next: dictNext,
      runTime: ({ event }: {event: DictEvent}) => event.startsWith('del ') ? 1 : 0.8,
      draw: (st: DictState, drawing: DrawContext) => keyed(picture(drawing, stateView(st)), 'dictionary'),
      describe: (st: DictState) => {
        const { ask, middle, outcome, note } = stateView(st);
        const entries = st.dict.entries.map(({ key, value }, i) => `Entry ${i} ${key === null ? 'empty' : key + ' ' + value}`);
        const slots = st.dict.indices.map(n => n === DELETED ? 'D' : n === EMPTY ? 'unused' : n);
        return [`Slots 0 to 7 point to entries ${slots.join(', ')}`, ...entries, ask, middle, outcome, note].join('. ');
      },
    };
    say('broken', {
      ...rules, send: replay, live: true,
      title: 'The fruit is still there',
      line: `The search for ${key} starts at slot 0, reads never used, and stops.`,
      caption: `Suppose deletion leaves slot 0 looking as if it had never been used. Now ask for key ${key}.\n\nA lookup starts where insertion started. If slot 0 had always been empty, key ${key} would have gone there when you inserted it. There would be no reason to look any further. So the lookup reports KeyError without reaching slot ${home}. Entry ${entry} still holds ${value}.`,
    });

    say('marker', {
      ...rules, start: dictStart('CPython marker'), send: replay, live: true,
      title: 'Two ways to leave a slot empty',
      line: 'Predict: key 24 was never stored and starts at slot 0. Where does its search stop, and why?',
      // The route's later slots and the never-used slot it flies over; the answer is where the model's search stops.
      predict: { options: [...new Set([...m.missing.slots.slice(1), ...(offRoute === undefined ? [] : [offRoute])])].sort((a, b) => a - b).map((i) => `slot ${i}`), answer: `slot ${missingStop}` },
      caption: `An emptied slot would end the search early, so deletion leaves a marker that says keep looking. We’ll write D for this marker, whose key never matches.\n\nThe search for ${key} passes D and tries slot ${onward.join(', then slot ')}. Slot ${home} points to entry ${entry}, where key ${key} gives ${m.repaired.value}.\n\nTry 24 next. Start at 0. At each step multiply the slot by five, add one and take the remainder after dividing by eight.`,
    });

    // The same dict answers the prediction: d[24] is one more event, so the route and the panel morph from d[key]'s.
    say('missing', {
      ...rules, send: ['d[24]'], live: true,
      title: 'How do we ever stop looking?',
      line: 'Skip D and other keys. Stop at a match or a never-used slot.',
      caption: `Key 24 passes ${listed(missingPasses)}. Slot ${missingStop} has never been used, so 24 is absent. ${offRoute === undefined ? '' : `Slot ${offRoute} is unused too. It tells us nothing because the route jumps from ${m.missing.slots[overHop - 1]} to ${m.missing.slots[overHop]}.`}\n\nSuppose you delete 8 as well. Key 16 then passes two markers and still finds ${sixteen.value} at slot ${sixteen.slots.at(-1)}. The difference between deleted and never used makes both answers possible.`,
    });

    const startSlot = { ...originalLookup, policy: 'CPython marker' };
    say('hash', {
      kind: 'detail',
      title: 'Why all three keys try slot 0',
      line: 'An eight-slot index keeps only the hash’s low three bits.',
      caption: `A hash is the number Python uses to choose where to look. For our three stored keys the hashes are the integers themselves, ${m.starts.map(h => h.hash).join(', ')}. To choose the first of eight slots, Python keeps only the last three bits of each hash. All three end in 000 in binary.`,
      example: startSlot,
      draw: ({ dict, result }: typeof startSlot, drawing: DrawContext) => picture(drawing, {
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
    });
    const nextProbe = { dict: m.original, result: sixteen, key: sixteen.key, policy: 'CPython marker', route: route(m.original, sixteen) };
    say('collision', {
      kind: 'detail',
      title: 'What deletion has to preserve',
      line: `Key 16 passes taken slots ${listed(sixteen.slots.slice(0, -1).map(String))} to reach slot ${sixteen.slots.at(-1)}.`,
      caption: `When two keys want the same slot, the hash helps determine which slots to try next. Key 8 found 0 taken and used ${eight.slots.at(-1)}. Key 16 found ${listed(sixteen.slots.slice(0, -1).map(String))} taken and used ${sixteen.slots.at(-1)}.\n\nLarger hashes can produce different routes. What matters on any route is that lookup can retrace insertion. The apple can disappear. The evidence that another key had to pass it must survive.`,
      example: nextProbe,
      draw: ({ dict, result }: typeof nextProbe, drawing: DrawContext) => picture(drawing, {
        dict, path: result, ask: `d[${result.key}]`, middle: visit(result),
        outcome: result.value!,
        found: result.found,
        bad: [],
        note: `Key 16 visits ${result.slots.join(' > ')}; key 8 visits ${eight.slots.join(' > ')}.`,
      }),
    });
  },
});
