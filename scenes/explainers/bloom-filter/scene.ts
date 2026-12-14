import { Scene } from '../../../src/index.ts';
import { setting, settingsOf, stage, Machine } from '../../../explain/index.ts';
import type { ExplainerMeta } from '../../../explain/index.ts';
import { bloomStory, locations, owners, saturation, ROW_EVENTS, rowStart, rowNext } from './model.ts';
import type { Row } from './model.ts';
import { drawInsertion, drawLookup, drawFull, drawPipeline, drawRow, sources } from './picture.ts';
import { counted, grouped, listed, numberWord, ordinal, percent } from '../lib/format.ts';
import { checkedBy } from '../lib/claims.ts';

// Two decimals under 1%, so a rate of a few in a thousand does not read 0.0%.
const pct = (x: number) => percent(x, { under1: { digits: 2 } });

const count = (n: number) => numberWord(n, { zero: 'none' });

export default class BloomFilter extends Scene {
  override state: Row = rowStart(Number(settingsOf(this, BloomFilter).bits) as 16 | 32);

  static meta = {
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
        'its fill shows both names, but the row records only the 1',
      ),
      { says: 'other names may have set every one of them, so the filter can only say maybe', test: 'model.test.ts: concrete false positives still need storage' },
      { says: 'A taken name always finds its bits set, so the filter never wrongly says “not taken”', test: 'model.test.ts: insert-only filters never reject an inserted word' },
      { says: 'could have been set by other names, so it can only say maybe', test: 'model.test.ts: concrete false positives still need storage' },
      { says: 'Only cat and dog are taken', shown: true as const },
      { says: 'An untaken name gets through only when all three of its bits are already set', test: 'model.test.ts: a name gets through only when all three of its bits are set' },
      { says: 'bits are 1: always maybe', test: 'model.test.ts: a full row says maybe to every name' },
      { says: 'Keep taking names and the row only fills', test: 'model.test.ts: the row only fills' },
      { says: 'From then on every name finds three 1s', test: 'model.test.ts: a full row says maybe to every name' },
    ],
  } satisfies ExplainerMeta;
  static settings = [setting('bits', 'Filter memory', [['16', '16 bits'], ['32', '32 bits']])];
  override async construct() {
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
    const probeState = { ...both, query: probe };
    const { queries, exactLookups, setBits, passChance, sampleSize, sampleFalsePositives } = m;
    const sizes = [s16, s32].map(({ size, setBits, sampleFalsePositives }) => ({ size, setBits, sampleFalsePositives }));
    const { words, ...filled } = full;
    const zeros = probe.locations.filter(j => !m.bits[j]);
    const skipped = m.queries.filter((q) => !q.maybe).length,
      wasted = m.queries.filter((q) => q.maybe && !q.stored).length;
    const s = stage(this, { style: 'github-light', headingSize: 0.6 });
    await s.steps([
      {
        id: 'question',
        title: 'Is this name taken? Can we skip the database?',
        line: `cat and dog are taken. ${size} bits in memory will try to answer first.`,
        caption: `You type a username. If it’s free, could we tell without reading the database? Start with ${size} empty bits. Watch which names change them.`,
        state: empty, draw: drawInsertion,
      },
      {
        id: 'insert',
        title: `Taking cat sets bits ${listed(cat)}`,
        line: 'Three hash functions each turn the name into a position.',
        caption: `Each hash gives a number. Divide it by ${size} and use the remainder as a position, counting from zero. Set those bits to 1. Purple helps us follow cat, but the row itself stores only the 1s and keeps no trace of the name. Change the row size. Which positions change?`,
        state: inserted, draw: drawInsertion,
      },
      {
        id: 'shared',
        title: shared.length
          ? `dog sets ${listed(dog)}. Bit ${listed(shared)} was already set by cat`
          : `dog sets ${listed(dog)}, none of them cat’s`,
        line: 'A set bit says some name set it, not which.',
        caption: shared.length
          ? `dog’s bits ${listed(dog)} take its brown fill. Bit ${listed(shared)} was already 1 from cat, so it stays 1; its fill shows both names, but the row records only the 1. When a name finds all its bits set, other names may have set every one of them, so the filter can only say maybe.`
          : `dog’s bits ${listed(dog)} take its brown fill, and none of them was already set by cat. The fills tell the names apart for us; the row itself holds ${m.setBits} identical 1s, and nothing in it says which name set bit ${dog[0]} or bit ${cat[0]}. When a name finds all its bits set, other names may have set every one of them, so the filter can only say maybe.`,
        state: both, draw: drawInsertion,
      },
      {
        id: 'absent',
        title: `${absent.word} finds a 0: definitely not taken`,
        line: `No database read: had ${absent.word} been taken, all three of its bits would be 1.`,
        caption: `Looking up ${absent.word} uses the same hashes as insertion. If the name had been inserted, its three bits would be set. It finds a 0, so it cannot have been inserted and the database read is skipped. This is an insert-only Bloom filter: taking names sets bits, and nothing clears them.`,
        state: { ...both, query: absent }, draw: drawLookup,
      },
      {
        id: 'present',
        title: `${present.word} finds three 1s: maybe, so ask the database`,
        line: 'Maybe hands the question to the database.',
        caption: `${present.word}’s bits ${listed(present.locations)} are all set. A taken name always finds its bits set, so the filter never wrongly says “not taken”. But three 1s could have been set by other names, so it can only say maybe and passes the check on; the database confirms ${present.word} is taken.`,
        state: { ...both, query: present }, draw: drawLookup,
      },
      {
        id: 'predict',
        title: `${probe.word} is not taken. What does the filter say?`,
        line: `Predict: ${probe.word} hashes to ${listed(probe.locations)}. Maybe, or definitely not?`,
        caption: `Only cat and dog are taken. Find bits ${listed(probe.locations)} in the row. Does one of them rule out ${probe.word}? Predict the verdict, then switch to ${other.size} bits and try the same name.`,
        // The reader commits before the next step answers; the answer is the model's lookup.
        predict: { options: ['Maybe', 'Definitely not'], answer: probe.maybe ? 'Maybe' : 'Definitely not' },
        state: probeState, draw: (st, s) => drawLookup(st, s, 'predict'),
      },
      {
        id: 'false-positive',
        title: probe.maybe
          ? `Maybe: cat and dog set all of ${probe.word}’s bits`
          : `Definitely not: bit ${listed(zeros)} is still 0`,
        line: probe.maybe
          ? `Each of ${probe.word}’s three bits was set by another name.`
          : `With ${other.size} bits, ${probe.word} finds ${listed(otherProbe.locations)}, all set by cat and dog.`,
        caption: probe.maybe
          ? `Read the fills: bit ${listed(sources(m.owners, probe.locations))}. The filter sees three 1s with no names attached, so it says maybe; the database is asked and answers not taken. That wasted read is a false positive: a maybe for a name that is not taken. With ${other.size} bits, ${probe.word} lands on ${listed(otherProbe.locations)}, and bit ${listed(otherProbe.locations.filter((j) => other.bits[j] === 0))} is still 0.`
          : `With ${size} bits, ${probe.word} lands on ${listed(probe.locations)}: bit ${listed(sources(m.owners, probe.locations))}. No name set bit ${listed(zeros)}, so ${probe.word} is definitely free and the database is not asked. ${m.setBits} of these ${size} bits are set, against ${other.setBits} of ${other.size} in the shorter row, so an untaken name is more likely to land on a 0 here.`,
        state: probeState, draw: (st, s) => drawLookup(st, s, 'sources'),
      },
      {
        id: 'pipeline',
        predict: {
          prompt: `Wolf needs bits ${listed(probe.locations)}. ${zeros.length ? 'Still missing ' + listed(zeros) + '.' : 'All are set.'} Add eel at ${listed(locations('eel', size))}. What will wolf get?`,
          options: ['Maybe', 'Definitely not'],
          answer: probe.locations.every(i => m.bits[i] || locations('eel', size).includes(i)) ? 0 : 1,
          reveal: 'try',
        },
        title: `The filter skips ${counted(skipped, 'read', { words: true, zero: 'none' })} and wastes ${count(wasted)}`,
        line: `Over ${grouped(m.sampleSize)} untaken names, ${pct(s16.sampleFalsePositives / s16.sampleSize)} pass at 16 bits and ${pct(s32.sampleFalsePositives / s32.sampleSize)} at 32.`,
        caption: `The upper table follows each lookup: a 0 skips the database; maybe sends the question on. An untaken name gets through only when all three of its bits are already set. A longer row leaves more empty positions, making that harder. The lower table tries both rows on the same ${grouped(m.sampleSize)} untaken names: fewer pass the larger row, so fewer reads are wasted. These are measured results for this sample and these hashes.`,
        state: { ...both, queries, exactLookups, setBits, passChance, sampleSize, sampleFalsePositives, sizes }, draw: (st, s) => drawPipeline(s, st),
      },
      {
        id: 'full', kind: 'detail',
        title: `After ${full.words.length} names, all ${size} bits are 1: always maybe`,
        line: `Keep taking names and the row only fills: ${absent.word}, ruled out earlier, now gets maybe too.`,
        caption: `Each name taken can fill more of the remaining zeros, and the ${ordinal(full.words.length)} name fills the last. From then on every name finds three 1s: the filter says maybe and sends every check to the database, saving no reads. The zeros were its only evidence. With these names the ${size}-bit row fills after ${full.words.length} and the ${other.size}-bit row after ${otherFull.words.length}; how long more memory helps depends on where the names’ bits land.`,
        state: { ...empty, ...filled, stored: words, ruledOut: absent.word }, draw: drawFull,
      },
    ]);

    // The reader's own row: cat and dog taken again, and buttons that take eel or owl, check wolf, owl
    // or cat, and clear dog's bits as dog leaves. Every event is the model's (rowNext), and check draws
    // every row the buttons reach. The step takes eel, so the reader starts from a row with three names.
    await this.step('try', {
      title: 'Can you fool the filter twice?',
      line: 'Check cat and eel. Clear dog’s bits, then check both again. Which name disappears?',
      caption: `Taking eel sets bits ${listed(locations('eel', size))}. ${probe.maybe ? 'The filter already let wolf through. Does eel share any of its bits?' : `Did eel fill the gap at bit ${listed(zeros)}?`} Check wolf. Check cat and eel before and after clearing dog’s bits. Look at bit 1. Repeat at ${other.size} bits. Which mistake would cost a database read, and which might promise a name to two people?`,
    });
    await s.clear({ runTime: 0.18 });
    const row = s.view((st, _shown, drawing) => drawRow(drawing, st));
    const machine = new Machine(this, {
      events: ROW_EVENTS,
      labels: { 'take eel': 'Take eel', 'take owl': 'Take owl', 'check wolf': 'Check wolf', 'check owl': 'Check owl', 'check cat': 'Check cat', 'check eel': 'Check eel', 'clear dog': 'Clear dog’s bits' },
      next: rowNext,
      views: [row],
    });
    s.opening(row);
    await s.enter(row, { runTime: 0.24, describe: () => row.texts.filter(Boolean).join('. ') });
    await machine.send('take eel');
  }
}
