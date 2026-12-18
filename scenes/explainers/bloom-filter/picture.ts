import { Group, Rectangle, Text, lerpColor, keyed } from '../../../src/index.ts';
import type { DrawContext } from '../../../explain/drawing.ts';
import { label, table, stat, legend } from '../../../explain/drawing.ts';
import { locations } from './model.ts';
import type { Row, bloomStory, saturation } from './model.ts';
import { grouped, listed } from '../lib/format.ts';

/** Each taken name's colour: text on white at 4.5:1 or better, and a pale fill behind a bit it set. */
const OWNER: Record<string, string> = { cat: '#8250df', dog: '#9a6700', more: '#57606a', eel: '#0e7c7b', owl: '#0550ae' };
/** Each owner's fill in words, as the captions and the legend say it. */
const OWNER_NAME: Record<string, string> = { cat: 'purple', dog: 'brown', more: 'grey', eel: 'teal', owl: 'blue' };
const PAPER = '#ffffff';
const fillOf = (name: string) => lerpColor(PAPER, OWNER[name]!, 0.36);

/**
 * The taken names over the row, as a legend: each name after a swatch of the fill it gives a bit, with the bits
 * it set. The legend says each fill's colour too ("purple fill, cat (1, 6, 15)"), the word the captions use.
 * `stored`: the names in the filter; `full`: the full row, where the later names share one grey entry.
 */
export function takenLabel(s: DrawContext, size: number, full: boolean, stored: readonly string[], { positions = true, cleared = [] as readonly string[] } = {}): Group {
  const SIZE = 0.66;
  // The live row names who left and had their bits cleared; its names alone fit four in a row.
  const lead = new Text(stored.length ? (cleared.length ? `Taken (${listed(cleared)} cleared):` : 'Taken:') : 'Taken: cat, dog. Not yet in the filter', { fontSize: SIZE, color: s.look.ink });
  const entry = (owner: string, label: string) => ({ label, fill: fillOf(owner), stroke: OWNER[owner]!, name: OWNER_NAME[owner]! });
  const items = !stored.length
    ? []
    : full
      ? [entry('cat', 'cat'), entry('dog', 'dog'), entry('more', `${stored.length - 2} more`)]
      : stored.map((name) => entry(name, positions ? `${name} (${locations(name, size).join(', ')})` : name));
  const key = items.length ? legend(s, items, { size: SIZE, stack: 'row', gap: 0.36, key: 'bloom-key' }) : null;
  // The lead and the legend in one centred row over the bits.
  const gap = 0.36,
    width = lead.width() + (key ? gap + key.width() : 0);
  lead.moveTo([-width / 2, 2.7], [-1, 0]);
  key?.moveTo([-width / 2 + lead.width() + gap, 2.7], [-1, 0]);
  const g = new Group(lead, ...(key ? [key] : []));
  keyed(g, 'bloom-taken');
  return g;
}

/**
 * The row of bits, keyed 'bloom-bits'. 16 bits sit in two rows of 8 large boxes; 32 bits in two rows of 16
 * narrower ones, so both keep each position, in grey, above its box and leave room for the footer lines below.
 * Each bit shows its value large in the box, filled in the colour of each name that set it, side by side;
 * `active` bits are outlined in the emphasis colour, and `bad` ones (a lookup's 0) in red.
 */
export function drawBits(
  s: DrawContext,
  bits: readonly number[],
  owners: readonly (readonly string[])[],
  active: readonly number[],
  bad: (j: number) => boolean,
): Group {
  const size = bits.length;
  const perRow = size === 16 ? 8 : 16,
    pitch = size === 16 ? 1.8 : 0.94,
    W = size === 16 ? 1.6 : 0.84,
    H = size === 16 ? 1.0 : 0.86,
    rowY = [0.75, -1.45],
    positionGap = 0.47;
  const bitTile = (j: number, bit: number, x: number, y: number, setBy: readonly string[], { active = false, bad = false } = {}) => {
    const part = W / Math.max(1, setBy.length);
    const color = bad ? s.look.bad : active ? s.look.emphasis : s.look.soft;
    // Each part keyed within its bit, so the live row's keyed morph pairs a fill with its own name's
    // fill and the value with the value, however many names set the bit.
    const g = new Group(
      ...setBy.map((name, k) =>
        keyed(new Rectangle({ width: part, height: H, fill: fillOf(name), fillOpacity: 1, stroke: 'none' }).moveTo([
          x - W / 2 + part * (k + 0.5),
          y,
        ]), `bit-${j}:fill:${name}`),
      ),
      keyed(new Rectangle({ width: W, height: H, fill: 'none', stroke: color, strokeWidth: active || bad ? 0.055 : 0.025 }).moveTo([
        x,
        y,
      ]), `bit-${j}:box`),
      keyed(label(s, String(j), { at: [x, y + H / 2 + positionGap], color: s.look.soft, size: 0.66 }), `bit-${j}:position`),
      keyed(label(s, String(bit), { at: [x, y], color: bad ? s.look.bad : s.look.ink, size: size === 16 ? 0.9 : 0.74 }), `bit-${j}:value`),
    );
    keyed(g, `bit-${j}`);
    return g;
  };
  const grid = new Group(
    ...bits.map((bit, j) => {
      const x = ((j % perRow) - (perRow - 1) / 2) * pitch,
        y = rowY[Math.floor(j / perRow)]!;
      return bitTile(j, bit, x, y, owners[j] ?? [], { active: active.includes(j), bad: bad(j) });
    }),
  );
  keyed(grid, 'bloom-bits');
  return grid;
}

/** One lookup as the pipeline step records it. */
interface Lookup { word: string; maybe: boolean; stored: boolean }
/**
 * The pipeline step: two blocks on one left edge, the three lookups with their read count beside them, then the
 * sample. Each row is keyed by what it is about, a name or a row length: bloom-pipeline:wolf:Filter is wolf's
 * answer, and bloom-sample:bits-16:Pass the 16-bit row's count, wherever the row sits.
 */
export function drawPipeline(
  s: DrawContext,
  st: { queries: readonly Lookup[]; exactLookups: number; sampleSize: number; sizes: readonly { size: number; setBits: number; sampleFalsePositives: number }[] },
): Group {
  const lookups = {
      headers: ['Name', 'Filter', 'Database'],
      rows: st.queries.map((q) => ({ key: q.word, cells: [q.word, q.maybe ? 'maybe' : 'no', q.maybe ? (q.stored ? 'taken' : 'free') : 'skipped'] })),
    },
    sample = {
      headers: [`${grouped(st.sampleSize)} untaken`, 'Bits set', 'Pass'],
      rows: st.sizes.map((row) => ({ key: `bits-${row.size}`, cells: [`${row.size} bits`, `${row.setBits} of ${row.size}`, grouped(row.sampleFalsePositives)] })),
    };
  const TABLE = 0.7,
    COLUMN_GAP = 1.1,
    READS_GAP = 1.4;
  const reads = stat(s, 'Reads', `${st.exactLookups} of ${st.queries.length}`, { key: 'bloom-checks' }).scale(7 / 6);
  // The lookups and the read count beside them, centred together; the sample shares their left edge.
  const top = table(s, lookups.headers, lookups.rows, { columns: { left: 0, gap: COLUMN_GAP }, gap: 0.98, key: 'bloom-pipeline', size: TABLE, at: [0, 2.6] });
  // The read count sits level with the lookups' rows, centred on them.
  reads.moveTo([top.width() + READS_GAP, 0.64], [-1, 0]);
  const LEFT = -(top.width() + READS_GAP + reads.width()) / 2;
  top.shift([LEFT, 0]);
  reads.shift([LEFT, 0]);
  return new Group(
    top,
    reads,
    table(s, sample.headers, sample.rows, { columns: { left: LEFT, gap: COLUMN_GAP }, gap: 0.98, key: 'bloom-sample', size: TABLE, at: [0, -1.75] }),
  );
}

type Filter = Pick<Row, 'bits' | 'size' | 'owners'> & { stored: string[] };

/** Keep the row and its two readouts in the same place from the first insert through live checks. */
function filterPicture(s: DrawContext, grid: Group, legend: Group, query: string, answer: string) {
  return new Group(
    grid, legend,
    keyed(label(s, query, { at: [0, -2.85], color: s.look.soft, size: 0.66 }), 'bloom-query'),
    keyed(label(s, answer, { at: [0, -3.7], size: 0.66 }), 'bloom-answer'),
  );
}

const fillKey = 'Fill: who set the bit. The filter keeps only the 1';
const skip = 'a 0 bit: definitely not taken, skip the database';

export function drawInsertion({ size, bits, owners, stored }: Filter, s: DrawContext) {
  const word = stored.at(-1);
  return filterPicture(s, drawBits(s, bits, owners, word ? locations(word, size) : [], () => false),
    takenLabel(s, size, false, stored), 'Grey number above each box: its position', word ? fillKey : 'Three hashes per name; no names kept');
}

export function sources(owners: readonly string[][], locs: readonly number[]) {
  return locs.map(j => {
    const names = owners[j]!;
    return names.length ? `${j} from ${names.length > 1 ? 'both' : names[0]}` : `${j} still 0`;
  });
}

type Query = ReturnType<typeof bloomStory>['queries'][number];
export function drawLookup({ size, bits, owners, stored, query }: Filter & { query: Query }, s: DrawContext, detail?: 'predict' | 'plain') {
  const { word, locations, maybe } = query;
  // Highlight the positions before the reader commits, but reserve red zeros for the reveal.
  const grid = drawBits(s, bits, detail ? [] : owners, locations, j => detail !== 'predict' && !bits[j] && locations.includes(j));
  return filterPicture(s, grid, detail ? new Group(label(s, 'Stored bits without contributor colours', { at: [0, 2.7], size: 0.66 })) : takenLabel(s, size, false, stored),
    `Lookup ${word}: bits ${locations.join(', ')}`,
    detail === 'predict' ? `Maybe or definitely not for ${word}?` : maybe ? `maybe > database: ${query.stored ? 'taken' : 'not taken'}` : skip);
}

type Full = Filter & { trail: ReturnType<typeof saturation>['trail']; ruledOut: string };
export function drawFull({ size, bits, owners, stored, trail, ruledOut }: Full, s: DrawContext) {
  // Later names share the grey swatch.
  const fills = owners.map(names => [...new Set(names.map(n => n === 'cat' || n === 'dog' ? n : 'more'))]);
  const last = trail.length - 1;
  const milestones = [trail[0]!, trail[Math.round(last / 2)]!, trail[last]!];
  return filterPicture(s, drawBits(s, bits, fills, [], () => false), takenLabel(s, size, true, stored),
    `Set bits: ${milestones.map((t, k) => `${t.setBits} after ${t.taken}${k ? '' : ' names'}`).join(', ')}`,
    `Every lookup says maybe, ${ruledOut} included`);
}

/**
 * The live row: the bits with each name's fill, the names taken (and any cleared), and the last check, its bits
 * outlined, a 0 among them in red, and the filter's answer beside the truth: a maybe for an untaken name is a
 * false positive, and a "definitely not" for a taken one, which only clearing bits can cause, a false negative.
 */
function rowWords(row: Row) {
  const c = row.check;
  const query = c
    ? `${c.word}: ${c.locations.map(j => `${j}=${row.owners[j]!.join('+') || '0'}`).join(', ')}`
    : row.cleared.length
      ? `${listed(row.cleared)} left: bits ${row.cleared.flatMap((w) => locations(w, row.size)).join(', ')} set to 0`
      : 'Take a name, or check one';
  const answer = !c
    ? fillKey
    : c.maybe
      ? `maybe > database: ${c.taken ? 'taken' : 'not taken, a false positive'}`
      : c.taken
        ? `a 0 bit: definitely not, yet ${c.word} is taken`
        : skip;
  return { query, answer };
}

export function describeRow(row: Row) {
  const { query, answer } = rowWords(row);
  const set = row.owners.flatMap((names, bit) => names.length ? [`${bit} by ${listed(names)}`] : []);
  return `${query}. ${answer}. Set bits in this ${row.size}-bit row are ${set.join(', ')}. The rest are zero.`;
}

export function drawRow(s: DrawContext, row: Row): Group {
  const { query, answer } = rowWords(row);
  const c = row.check;
  const grid = drawBits(s, row.bits, row.owners, c?.locations ?? [], (j) => !!c && c.locations.includes(j) && !row.bits[j]);
  return filterPicture(s, grid, takenLabel(s, row.size, false, row.taken, { positions: false, cleared: row.cleared }), query, answer);
}
