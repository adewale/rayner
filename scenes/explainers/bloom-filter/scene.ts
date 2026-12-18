import type { DrawContext } from '../../../explain/drawing.ts';
import { setting, explain } from '../../../explain/index.ts';
import { bloomStory, locations, makeFilter, membership, owners, saturation, ROW_EVENTS, rowStart, rowNext } from './model.ts';
import type { Row } from './model.ts';
import { drawInsertion, drawLookup, drawFull, drawPipeline, drawRow, describeRow, sources } from './picture.ts';
import { counted, grouped, listed, numberWord, ordinal, percent } from '../lib/format.ts';
import { checkedBy } from '../lib/claims.ts';

// Two decimals under 1%, so a rate of a few in a thousand does not read 0.0%.
const pct = (x: number) => percent(x, { under1: { digits: 2 } });

const count = (n: number) => numberWord(n, { zero: 'none' });

export default explain({
  meta: {
    sources: [
      'https://doi.org/10.1145/362686.362692',
      'https://www.jasondavies.com/bloomfilter/',
      'https://github.com/lcn2/fnv/blob/4001d0d4f6d81b29a02bda592c7712c68434525a/test_fnv.c',
    ],
    // Sentences that reach past the three lookups on screen, and the test that holds each for any names and row length.
    claims: [
      ...checkedBy(
        'model.test.ts: insert-only filters never reject an inserted word',
        'the row itself stores only the 1s and keeps no trace of the name',
        'Its fill shows both names, but the row records only the 1',
      ),
      { says: 'A taken name always finds its bits set, so the filter never wrongly says “not taken”', test: 'model.test.ts: insert-only filters never reject an inserted word' },
      { says: 'could have been set by other names, so it can only say maybe', test: 'model.test.ts: concrete false positives still need storage' },
      { says: 'Only cat and dog are taken', shown: true as const },
      { says: 'An untaken name gets through only when all three of its bits are already set', test: 'model.test.ts: a name gets through only when all three of its bits are set' },
      { says: 'Even owl now needs a database read', test: 'model.test.ts: a full row says maybe to every name' },
      { says: 'Keep taking names and the row only fills', test: 'model.test.ts: the row only fills' },
      { says: 'From then on every name finds three 1s', test: 'model.test.ts: a full row says maybe to every name' },
    ],
  },
  settings: [setting('bits', 'Filter memory', [['16', '16 bits'], ['32', '32 bits']])],
  style: 'github-light', headingSize: 0.6,
  model: (options): Row => rowStart(Number(options.bits) as 16 | 32),
  narrative(say) {
    const { size } = this.state;
    const m = bloomStory(size),
      other = bloomStory(size === 16 ? 32 : 16),
      full = saturation(size),
      otherFull = saturation(other.size),
      [absent, present, probe] = m.queries,
      otherProbe = other.queries[2];
    const [s16, s32] = size === 16 ? [m, other] : [other, m];
    const cat = locations('cat', size),
      dog = locations('dog', size);
    const shared = dog.filter((i) => m.first[i] === 1);
    const empty = { size, bits: Array<number>(size).fill(0), stored: [], owners: owners([], size), query: null, exactLookups: 0 };
    const first = m.words.slice(0, 1);
    const inserted = { ...empty, bits: m.first, stored: first, owners: owners(first, size) };
    const both = { ...empty, bits: m.bits, stored: m.words, owners: m.owners };
    const reads = (n: number) => m.queries.slice(0, n).filter(q => q.maybe).length;
    const checked = { ...both, query: present, exactLookups: reads(2) };
    const probeState = { ...checked, query: probe };
    const { queries, exactLookups, setBits, passChance, sampleSize, sampleFalsePositives } = m;
    const sizes = [s16, s32].map(({ size, setBits, sampleFalsePositives }) => ({ size, setBits, sampleFalsePositives }));
    const { words, ...filled } = full;
    const zeros = probe.locations.filter(j => !m.bits[j]);
    const skipped = m.queries.filter((q) => !q.maybe).length,
      wasted = m.queries.filter((q) => q.maybe && !q.stored).length;

    say('question', {
      title: 'Is wolf taken?',
      line: `The database holds cat and dog. Our ${size}-bit shortcut starts empty.`,
      caption: `Someone types wolf into your sign-up form. You could ask the database whether the name is free. If most people try unused names, you’ll spend much of the day asking questions that come back empty.\n\nYou have room for ${size} bits beside the form. Can you use them to save a trip without ever offering someone else’s name?`,
      example: empty, draw: drawInsertion,
    });
    say('insert', {
      title: 'Start with cat',
      line: 'Three hash functions each turn the name into a position.',
      caption: `The database has two accounts, cat and dog. Start a Bloom filter with ${size} zeros. Hash cat three ways. Divide each result by ${size} and use the remainder as a position, counting from zero.\n\nFor cat that gives ${listed(cat)}. Set each of those bits to 1. Purple helps us follow cat, but the row itself stores only the 1s and keeps no trace of the name.`,
      example: inserted, draw: drawInsertion,
    });
    say('shared', {
      title: 'Now add dog',
      line: 'A set bit says some name set it, not which.',
      caption: `Dog’s three positions are ${listed(dog)}. ${shared.length ? `Bit ${listed(shared)} was already 1. Its fill shows both names, but the row records only the 1. Setting it again changes nothing.` : `They’re all fresh positions. Now there are ${m.setBits} identical 1s. Take away the colours and you can’t tell which three belong together.`}`,
      example: both, draw: drawInsertion,
    });
    say('absent', {
      title: 'One zero settles the question',
      line: `No database read: had ${absent.word} been taken, all three of its bits would be 1.`,
      caption: `Try ${absent.word}. Its three positions are ${listed(absent.locations)}. Bit ${absent.locations.find(j => !m.bits[j])} is still 0.\n\nIf we had added ${absent.word}, it would have set that bit. Adding other names could never turn it off again. We can tell the visitor that ${absent.word} is free without reading the database.`,
      example: { ...both, query: absent, exactLookups: reads(1) }, draw: drawLookup,
    });
    say('present', {
      title: 'What do three ones prove?',
      line: `The row stays fixed. ${absent.word} hit a zero, but ${present.word} needs a database read.`,
      caption: `Try ${present.word}. We get ${listed(present.locations)} again. All three are 1. A taken name always finds its bits set, so the filter never wrongly says “not taken”.\n\nCan we turn that reasoning around? Three 1s could have been set by other names, so it can only say maybe. We ask the database. Yes, ${present.word} is taken.`,
      example: checked, draw: drawLookup,
    });
    say('predict', {
      title: 'Back to wolf',
      line: `Predict: ${probe.word} hashes to ${listed(probe.locations)}. Maybe, or definitely not?`,
      caption: `Only cat and dog are taken. Wolf asks for ${listed(probe.locations)}. Without the colours, can the filter tell where those bits came from?`,
      // The reader commits before the next step answers; the answer is the model's lookup.
      predict: { options: ['Maybe', 'Definitely not'], answer: probe.maybe ? 'Maybe' : 'Definitely not' },
      example: probeState, draw: (st: typeof probeState, s: DrawContext) => drawLookup(st, s, 'predict'),
    });
    const falsePositive = { ...probeState, exactLookups };
    const signed = [...m.words, probe.word];
    const bits = makeFilter(signed, size);
    const signup = { ...probeState, exactLookups: exactLookups + 1, bits, stored: signed, owners: owners(signed, size),
      query: { ...probe, maybe: membership(bits, probe.word), stored: signed.includes(probe.word) } };
    say('false-positive', {
      predict: { prompt: 'If wolf signs up now, does any bit change?', options: ['Yes', 'No'], answer: zeros.length ? 'Yes' : 'No' },
      title: probe.maybe ? 'Maybe, even though wolf is free' : 'Definitely not taken',
      line: probe.maybe
        ? `Each of ${probe.word}’s three bits was set by another name.`
        : `With ${other.size} bits, ${probe.word} finds ${listed(otherProbe.locations)}, all set by cat and dog.`,
      caption: probe.maybe
        ? `We can reconstruct what happened from the two sign-ups. Wolf gets ${listed(sources(m.owners, probe.locations))}. Every bit it needs is already set. The database says wolf is free. This is a false positive, and it costs us one read.\n\nRebuild with ${other.size} bits. Wolf now asks for ${listed(otherProbe.locations)}. Bit ${listed(otherProbe.locations.filter(j => !other.bits[j]))} is still zero, so we can skip the read.`
        : `Bit ${listed(zeros)} is still zero. We can offer wolf right away. With only ${other.size} bits, wolf would ask for ${listed(otherProbe.locations)}. Cat and dog have already set all three. That false positive would cost us a database read.`,
      example: falsePositive, draw: (st: typeof falsePositive, s: DrawContext) => drawLookup(st, s, 'plain'),
    });
    say('signup', {
      title: zeros.length ? 'Wolf signs up' : 'Wolf signs up. The bits stay the same.',
      line: 'Check wolf again, immediately after signup.',
      caption: `Back at ${size} bits, the database now holds cat, dog and wolf. ${zeros.length ? `Adding wolf sets bit ${listed(zeros)}. The next visitor who asks for wolf gets a database check, and this time the name is taken.` : 'The sixteen bits are identical before and after signup. Both lookups need a database read, yet the answer changes from free to taken. No calculation on those bits alone could tell the two cases apart.'}`,
      example: signup, draw: (st: typeof signup, s: DrawContext) => drawLookup(st, s, 'plain'),
    });
    const queryCosts = { ...both, queries, exactLookups, setBits, passChance, sampleSize, sampleFalsePositives, sizes };
    say('pipeline', {
      predict: {
        prompt: `Wolf needs bits ${listed(probe.locations)}. ${zeros.length ? 'Still missing ' + listed(zeros) + '.' : 'All are set.'} Add eel at ${listed(locations('eel', size))}. What will wolf get?`,
        options: ['Maybe', 'Definitely not'],
        answer: probe.locations.every(i => m.bits[i] || locations('eel', size).includes(i)) ? 0 : 1,
        reveal: 'try',
      },
      title: `The filter skips ${counted(skipped, 'read', { words: true, zero: 'none' })} and wastes ${count(wasted)}`,
      line: `Over ${grouped(m.sampleSize)} untaken names, ${pct(s16.sampleFalsePositives / s16.sampleSize)} pass at 16 bits and ${pct(s32.sampleFalsePositives / s32.sampleSize)} at 32.`,
      caption: `Go back to just cat and dog. Of the three visitors asking about owl, cat and wolf, ${probe.maybe ? 'only owl saves us a read. Cat needs one and wolf costs an unnecessary one' : 'owl and wolf both save us a read. Only cat needs one'}.\n\nAn untaken name gets through only when all three of its bits are already set. We tried ${grouped(m.sampleSize)} untaken names. With 16 bits, ${s16.sampleFalsePositives} needed a read. With 32 bits, ${s32.sampleFalsePositives} did. Those counts depend on the names and the hashes.`,
      example: queryCosts, draw: (st: typeof queryCosts, s: DrawContext) => drawPipeline(s, st),
    });
    say('full', { kind: 'detail',
      title: 'When the last zero goes',
      line: `Keep taking names and the row only fills: ${absent.word}, ruled out earlier, now gets maybe too.`,
      caption: `In our sequence of sign-ups the ${ordinal(full.words.length)} name fills the last zero in the ${size}-bit row. From then on every name finds three 1s. Even ${absent.word} now needs a database read. The ${other.size}-bit row fills after ${otherFull.words.length} names in the same sequence.`,
      example: { ...empty, ...filled, stored: words, ruledOut: absent.word, exactLookups: full.lookups.filter(Boolean).length }, draw: drawFull,
    });

    say('try', { title: 'What if dog closes the account?', send: ['take eel'] as const,
      line: 'Clearing dog’s bits also clears shared positions.',
      caption: `Start again with cat and dog. Now eel signs up, setting ${listed(locations('eel', size))}. ${probe.maybe ? 'Wolf still gets a maybe.' : `That sets bit ${listed(zeros)}, the last one wolf needed.`}\n\nWhen dog leaves, why not clear its bits? Dog and eel both use bit 1. Clear it and the filter will say eel is free.\n\nThe shortcut is safe as long as every taken name has been added and its bits stay set.`, events: ROW_EVENTS, next: rowNext, draw: (state, context) => drawRow(context, state), describe: describeRow,
      labels: { 'take eel': 'Take eel', 'take owl': 'Take owl', 'check wolf': 'Check wolf', 'check owl': 'Check owl', 'check cat': 'Check cat', 'check eel': 'Check eel', 'clear dog': 'Clear dog’s bits' }
    });
  },
});
