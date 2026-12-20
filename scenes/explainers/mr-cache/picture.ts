import { Group, Text, Dot, Rectangle, Arrow, keyed } from '../../../src/index.ts';
import type { Box, Code } from '../../../src/index.ts';
import type { DrawContext } from '../../../explain/drawing.ts';
import { flow, label, table } from '../../../explain/drawing.ts';
import { AFTER_CODE, readCount, type Request } from './code.ts';
import { field } from '../lib/field.ts';
import { counted } from '../lib/format.ts';

export type CacheState = { beforeReads?: number; databaseReads?: string; request?: Request; reads?: number };

// Keep the request and the storage locations on the same columns in both rows.
// A hit ends before the database. The empty stretch below it is the saved trip.
function trip(s: DrawContext, request?: Request) {
  const key = request ? 'cache-flow' : 'reader-flow';
  const y = request ? -1.6 : 1.8;
  const stops: [string, number][] = [['Request', -6]];
  if (request) stops.push(['KV read', -2.75]);
  if (request !== 'hit') stops.push([request ? 'D1' : 'Database', 1.25]);
  if (request === 'miss') stops.push(['KV write', 3.85]);
  stops.push(['Reply', request === 'hit' ? -0.25 : 6.45]);
  const rail = keyed(new Group(), key);
  for (const [i, [name, x]] of stops.entries()) {
    const from = stops[i - 1];
    if (from) rail.add(new Arrow([from[1] + 0.18, y], [x - 0.18, y], {
      stroke: s.look.emphasis, strokeWidth: 0.045, tipLength: 0.18, tipWidth: 0.18,
    }));
    rail.add(keyed(new Dot({ radius: 0.11, color: s.look.ink }).moveTo([x, y]), key + ':' + name),
      label(s, name, { at: [x, y + 0.64], size: 0.68 }));
  }
  return rail;
}

function original(state: CacheState, s: DrawContext) {
  return new Group(
    trip(s),
    keyed(label(s, `Without KV: ${counted(field(state, 'beforeReads'), 'D1 read')} per request`, { at: [0, 0.65], size: 0.74 }), 'original-cost'),
  );
}

function cached(state: CacheState, s: DrawContext) {
  const request = field(state, 'request');
  return new Group(
    trip(s, request),
    keyed(label(s, `Cache ${request}: ${counted(field(state, 'reads'), 'D1 read')}`, {
      at: [0, -2.7], color: s.look.emphasis, size: 0.74,
    }), 'cache-cost'),
  );
}

export function* frames(which: Request, answer: string) {
  const reads = readCount(which);
  const lookups = [{ user: 'Ada', row: { name: 'Ada' } }, { user: 'Absent', row: null }].map(({ user, row }) => {
    const hit = JSON.parse(JSON.stringify(row));
    const first = readCount('miss'), second = readCount(hit ? 'hit' : 'miss');
    return { user, first, saved: hit ? 'object' : 'null', second, total: first + second };
  });
  const readCounts = { request: which, beforeReads: 1 };
  yield {
    kind: 'short' as const, id: 'reader-request',
    title: 'Does this request need the database?',
    line: 'Each refresh makes another trip to D1.',
    predict: { options: ['0', '1', '2'], answer: String(reads) },
    caption: `Ada opens her profile, then refreshes it. Without a cache the database (D1) fetches her row twice. Put a key-value store (KV) in front of D1. The first lookup finds an empty cache. By the second, a saved copy of Ada’s row is visible and fresh under user:7. Focus on the ${which === 'hit' ? 'second' : 'first'} lookup. Count database reads separately from cache operations.`,
    state: readCounts, draw: original,
  };
  yield {
    kind: 'short' as const, id: 'reader-outcome',
    title: which === 'hit' ? 'A hit skips the database' : 'A miss still reads the database',
    line: which === 'hit' ? 'The lower route ends before it reaches D1.' : 'The handler saves the row on its way back.',
    caption: `${answer}. The first lookup reads Ada’s row from D1 and saves it in KV under user:7 for 300 seconds. The second returns that saved row. Together they cost ${counted(readCount('miss') + readCount('hit'), 'database read', { words: true })} instead of two.`,
    predict: {
      prompt: 'D1 finds no user. KV saves null. How many D1 reads on the next lookup?',
      options: ['0', '1'], answer: String(lookups[1]!.second),
    },
    state: { ...readCounts, reads }, draw: [original, cached],
  };
  const cachedMiss = { lookups, guard: AFTER_CODE[3]!.trim() };
  yield {
    kind: 'short' as const, id: 'cached-null',
    title: 'A saved null sends the second lookup back to D1',
    line: 'Both entries are fresh. Which one passes the test?',
    caption: 'Now look up a user who doesn’t exist. The database answers null. Save that answer, then ask again. Ada’s object passes if (hit), but JSON null is falsy. The absent user costs another D1 read and another KV write.\n\nThe handler confuses “I checked and found nobody” with “I haven’t checked”. A saved object with a found flag would keep those answers distinct.',
    example: cachedMiss,
    draw: (st: typeof cachedMiss, s: DrawContext) => new Group(
      label(s, st.guard, { at: [0, 2.35], size: 0.78 }),
      table(s, ['User', 'First', 'KV', 'Second', 'Total'], st.lookups.map(r => ({
        key: r.user, cells: [r.user, r.first, r.saved, r.second, r.total],
      })), { key: 'lookups', columns: { left: -7, right: 7 }, at: [0, 0.85], gap: 1.1, size: 0.62 }),
      label(s, 'D1 reads per lookup and in total', { at: [0, -3], size: 0.62 }),
    ),
  };
}

/** Fit the edited file, then pin both versions under a single title. The
 * code, background and title stay separate so the diff replaces only code. */
export function panel(s: DrawContext, before: Code, after: Code, box: Box, title: string) {
  const left = (box[0] + box[2] - after.width() - 0.7) / 2;
  const top = Math.min(box[3], (box[1] + box[3] + after.height() + 1.02) / 2);
  const fit = (code: Code) => {
    const rect = new Rectangle({
      width: code.width() + 0.7, height: code.height() + 1.02, cornerRadius: 0.1,
      fill: s.look.raised, stroke: s.look.rule, strokeWidth: 0.016,
    }).moveTo([left, top], [-1, 1]);
    code.moveTo([left + 0.35, top - 0.72], [-1, 1]);
    return rect;
  };
  const label = new Text(title, { fontSize: 0.2, color: s.look.soft, anchor: 'start' })
    .moveTo([left + 0.3, top - 0.3], [-1, 0]);
  return { shown: fit(before), merged: fit(after), label };
}

/** In words, a code panel as a reader sees it: its title and every line. */
export const inWords = (title: string, code: Code) =>
  `Code “${title}”, ${code.lines.length} lines: ${code.lines.map((l, i) => `${i + 1}: ${l.text.trim()}`).join(' · ')}`;

/** Lines a..b of a code block, the block's full width. */
export function linesBox(code: Code, a: number, b: number): Box {
  const all = code.box()!,
    top = code.lines[a]!.box()!,
    bottom = code.lines[b]!.box()!;
  return [all[0], bottom[1], all[2], top[3]];
}

/** Keep a code outline's outer stroke a readable pixel from the neighbouring lines' ink. */
export function selection(code: Code, a: number, b = a) {
  const strokeWidth = 0.03, preferred = 0.06;
  const selected = linesBox(code, a, b);
  const ink = (line: number) => code.lines[line]!.family().flatMap(part => {
    const box = !part.children.length && part.hasPoints() ? part.box() : null;
    if (!box) return [];
    const half = part.style.stroke !== 'none' && part.style.strokeOpacity > 0 ? part.style.strokeWidth / 2 : 0;
    return [[box[0] - half, box[1] - half, box[2] + half, box[3] + half] as Box];
  });
  // At the twelve-pixel reading size, reserve a pixel of paper and both
  // rounded SVG endpoints; this is not a claim about an arbitrary reader zoom.
  const clearance = Math.min(...code.lines.slice(a, b + 1).map(line => line.textSize())) / 12 + 0.002;
  const room = [
    ...(a > 0 ? ink(a - 1).map(box => box[1] - selected[3]) : []),
    ...(b + 1 < code.lines.length ? ink(b + 1).map(box => selected[1] - box[3]) : []),
  ];
  const buff = Math.min(preferred, ...room.map(gap => gap - strokeWidth / 2 - clearance));
  const selectedInk = code.lines.slice(a, b + 1).flatMap((_line, i) => ink(a + i));
  const minimum = Math.max(0, ...selectedInk.flatMap(box => [
    selected[0] - box[0], selected[1] - box[1], box[2] - selected[2], box[3] - selected[3],
  ]).map(gap => gap + strokeWidth / 2 + clearance));
  if (!(buff >= minimum)) throw new Error('The code outline needs more space between its lines');
  return {
    box: selected,
    style: { cornerRadius: 0.06, strokeWidth, buff },
    lines: a === b ? `Line ${a + 1}` : `Lines ${a + 1} to ${b + 1}`,
  };
}

/** A tinted bar behind line i of a code block, as wide as its panel. */
export function lineBar(code: Code, rect: Rectangle, i: number, color: string): Rectangle {
  const lines = code.lines,
    pitch = Math.abs(lines[1]!.anchorPoint()[1] - lines[0]!.anchorPoint()[1]);
  return new Rectangle({
    width: rect.width() - 0.14,
    height: pitch,
    cornerRadius: 0.05,
    fill: color,
    fillOpacity: 0.2,
    stroke: 'none',
  }).moveTo([rect.center()[0], lines[i]!.anchorPoint()[1]]);
}

/** A close-up of the same return used by the lookup example and the diff. */
export function decision(s: DrawContext) {
  return new Group(
    keyed(label(s, AFTER_CODE[3]!.trim(), { at: [0, -0.65], size: 0.8, color: s.look.emphasis }), 'cache:guard'),
    flow(s, ['Ada’s row', 'Reply'], { at: [0, -1.99], key: 'row-next' }),
    flow(s, ['null', 'D1'], { at: [0, -3.41], key: 'null-next' }),
  );
}

/**
 * The two request paths side by side, one row each, the followed one (`which`) outlined and bold: a hit
 * goes from KV to Reply with 0 D1 reads; a miss goes through D1 and caches the row for 300 seconds.
 */
export function drawRequestPaths(which: Request, { emphasis, ink, soft }: { emphasis: string; ink: string; soft: string }): Group {
  const result = new Group(
    keyed(new Text(AFTER_CODE[3]!.trim(), { fontSize: 0.7, font: 'mono', color: ink }).moveTo([0, 2.66]), 'cache:guard'),
  );
  for (const [kind, y] of [
    ['hit', 0.57],
    ['miss', -2.56],
  ] as const) {
    const selected = kind === which;
    const reads = readCount(kind);
    const color = selected ? emphasis : ink;
    const row = new Group(
      new Rectangle({
        width: 14.4,
        height: 2.9,
        cornerRadius: 0.12,
        stroke: selected ? color : soft,
        strokeWidth: selected ? 0.05 : 0.015,
      }).moveTo([0, y]),
    );
    row.add(new Text(kind, { fontSize: 0.75, color, weight: selected ? 'bold' : 'normal' }).moveTo([-6.0, y]));
    const node = (name: string, x: number, width: number) => {
      row.add(
        new Rectangle({ width, height: 1.0, cornerRadius: 0.1, stroke: color, strokeWidth: 0.025 }).moveTo([x, y]),
        new Text(name, { fontSize: 0.7, color }).moveTo([x, y]),
      );
    };
    node('KV', -3.3, 2.0);
    node('Reply', 4.95, 2.6);
    if (reads) {
      node('D1', -0.52, 1.45);
      node('KV put', 2.0, 2.38);
    }
    const arrow = (from: number, to: number) =>
      row.add(new Arrow([from, y], [to, y], { stroke: color, strokeWidth: 0.04, tipLength: 0.16, tipWidth: 0.16 }));
    if (!reads) arrow(-2.3, 3.65);
    else {
      arrow(-2.3, -1.245);
      arrow(0.205, 0.81);
      arrow(3.19, 3.65);
    }
    row.add(new Text(counted(reads, 'D1 read'), { fontSize: 0.7, color }).moveTo([reads ? -1.9 : 0.4, y - 0.95]));
    if (reads) row.add(new Text('300 s', { fontSize: 0.7, color }).moveTo([2.0, y - 0.95]));
    keyed(row, `result:${kind}`);
    result.add(row);
  }
  return result;
}
