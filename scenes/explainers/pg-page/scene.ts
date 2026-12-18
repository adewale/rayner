import type { Card } from '../../../explain/drawing.ts';
import type { Mobject, Text } from '../../../src/index.ts';
import { FadeOut, Create } from '../../../src/index.ts';
import type { Box, Group } from '../../../src/index.ts';
import { explain, setting } from '../../../explain/index.ts';
import { studio, type View } from '../../../explain/testing.ts';
import { regionBox, mermaid, callout } from '../../../explain/drawing.ts';
import { having } from '../../../explain/model.ts';
import {
  BLCKSZ,
  COLUMNS,
  HEAP_DEFAULT_FILLFACTOR,
  LINE_POINTER,
  PAGE_HEADER,
  SWAP,
  TEXT_CHARS,
  TUPLE_HEADER,
  scenarioOf,
  percent,
} from './model.ts';
import type { Scenario, Column, Share } from './model.ts';
import { AT, CELL, COLORS, SIZE, SMALL, drawEmptyFree, drawFirstRow, drawKeyGroup, drawPage, drawPair, drawTupleGrid, gridWords, textual, tupleOf } from './picture.ts';
import type { TupleState } from './picture.ts';
import { field } from '../lib/field.ts';

// Sources, all at postgres/postgres tag REL_18_6; lines are quoted in lib/pg-page.ts and
// model.test.ts, which also freezes the measurements on Postgres 18.6.
const PG = 'https://github.com/postgres/postgres/blob/REL_18_6/src/';
const STYLE = 'pen-and-ink';

const SLICES: { key: keyof Share; name: string }[] = [
  { key: 'data', name: 'Row data' },
  { key: 'headers', name: 'Tuple headers' },
  { key: 'padding', name: 'Alignment padding' },
  { key: 'pointers', name: 'Line pointers' },
  { key: 'pageHeader', name: 'Page header' },
  { key: 'free', name: 'Free space' },
  { key: 'reserved', name: 'Fillfactor reserve' },
];
const CONFIG = {
  pie: { legendPosition: 'right', textPosition: 0.72 },
  themeVariables: {
    ...Object.fromEntries(SLICES.map((s, i) => [`pie${i + 1}`, COLORS[s.key]])),
    pieLegendTextSize: '17px',
    pieSectionTextSize: '15px',
    pieTitleTextSize: '18px',
    // Keep the exact 24-byte header and free-space data wedges visible beneath their decorative borders.
    pieStrokeWidth: '0.25px',
  },
};
const pieTitle = (c: { label: string }) => `One page of ${c.label} rows`;
/** The pie of a full page. A slice of 0 bytes is left out: Mermaid draws no zero slice, and mermaid.pie refuses one. */
const pie = (c: { label: string; share: Share }) =>
  mermaid.pie(
    SLICES.filter((s) => c.share[s.key] > 0).map((s) => ({ label: s.name, value: c.share[s.key] })),
    { title: pieTitle(c), showData: true, config: CONFIG },
  );

/** What the steps record, accumulated: the fields the views below draw from, each from the step that records it. */
interface PgState {
  column: Column;
  empty?: { lower: number; upper: number; free: number };
  pair?: { label: string; valueBytes: string }[];
  row?: { lpOff: number; lpLen: number; hoff: number; stored: number; perRow: number; lower: number; upper: number };
  tuple?: TupleState;
  tuples?: [TupleState, TupleState];
  full?: { rows: number; share: Share };
  why?: { used: number; free: number; lower: number; upper: number; heapFree: number; needs: number; unrounded: number };
  compare?: Record<string, { perRow: number; rows: number; pages: number }>;
  /** The other column the answer swaps to, and both columns' rows a page and bytes a row. */
  swap?: { from: Column; to: Column; rows: [number, number]; perRow: [number, number] };
}

const PIE_BOX: Box = [-7.55, -4.25, 1.75, 3.25];
const WIDE_PIE: Box = [-7.55, -4.25, 7.55, 3.0];
const RIGHT: Box = [1.95, -4.1, 7.55, 3.1];
// The first two steps draw the page on the left and the tuple on the right.
const ROW_RIGHT: Box = [-0.9, -4.1, 7.55, 3.1];

/** Where the tuple's grid sits: left, beside the other type's, from the answer step on. */
type PgShown = { grid?: 'left'; pie?: { marked: string[] } };

export default explain({
  meta: {
    sources: [
      PG + 'include/storage/bufpage.h#L158-L218',
      PG + 'include/storage/itemid.h#L25-L30',
      PG + 'include/access/htup_details.h#L150-L185',
      PG + 'include/access/htup_details.h#L615-L631',
      PG + 'backend/access/common/heaptuple.c#L1148-L1160',
      PG + 'backend/access/common/heaptuple.c#L219-L263',
      PG + 'backend/storage/page/bufpage.c#L300-L320',
      PG + 'backend/storage/page/bufpage.c#L900-L1040',
      PG + 'backend/access/heap/hio.c#L493-L553',
      PG + 'backend/access/heap/hio.c#L700-L710',
      'https://www.postgresql.org/docs/18/storage-page-layout.html',
      'https://www.postgresql.org/docs/18/pageinspect.html',
    ],
    // The sentences that reach beyond the rows on screen, and the tests that hold them.
    claims: [
      {
        says: 'every page starts with a 24-byte header',
        test: 'model.test.ts: the page header, line pointer and tuple header sizes',
      },
      {
        says: 'Postgres gives every tuple a multiple of 8 bytes',
        test: 'model.test.ts: stored in a multiple of MAXALIGN',
      },
    ],
  },
  settings: [
    setting('column', 'Column', [['int4', 'int4'], ['int8', 'int8 (bigint)'], ['int4-text', 'int4 + text']]),
  ],
  style: STYLE, headingSize: 0.6,
  model: (options): PgState => ({ column: options.column }),
  shown: {} as PgShown,
  narrative(say) {
    const answer = this.answer;
    const { column } = this.state;
    const cases = (Object.keys(COLUMNS) as Column[]).map(k => scenarioOf(k, HEAP_DEFAULT_FILLFACTOR));
    const scenario = (k: Column) => cases.find(x => x.column === k)!;
    const c = scenario(column),
      w = scenario(SWAP[column]),
      t = c.tuple;
    // The opening's pair, narrow integer first: int4 against int8, with or without the text after it.
    const [narrow, wide] = t.data < w.tuple.data ? [c, w] : [w, c];
    const isText = textual(column);
    const more = narrow.page.rows - wide.page.rows;
    say('page', {
      render: paintPage,
      title: 'Where did the 40,000 bytes go?',
      line: `Each integer shrinks by 4 bytes. Does that buy space for more rows?`,
      // The model's full pages: how many more narrow rows than wide ones, answered where the tuples are swapped.
      predict: { options: ['Same number', 'More rows'], answer: more > 0 ? 1 : 0, reveal: 'swap' },
      // bufpage.h:121-122 "pd_lower - offset to start of free space", "pd_upper - offset to end of free space";
      // bufpage.c:55-57 PageInit sets pd_lower = SizeOfPageHeaderData and pd_upper = pageSize - specialSize (0 for a table).
      caption: `You’re storing 10,000 rows in PostgreSQL. ${isText ? 'Each holds an integer and a short text field.' : 'Each holds one integer.'} The numbers fit in int4. Switching from int8 saves four bytes per value, nearly five pages in all.\n\nEach page holds ${BLCKSZ} bytes, and every page starts with a ${PAGE_HEADER}-byte header. How many rows fit in the remaining ${BLCKSZ - PAGE_HEADER} bytes?` });
    // ------------------------------------------------------------------ one row
    const valueWords = isText ? `${COLUMNS[column].attrs[0]!.len} bytes for the integer, then a length byte and ${TEXT_CHARS} ASCII characters` : `${t.data} bytes for the integer`;
    say('row', {
      render: paintRow,
      title: 'A page fills from both ends',
      line: `Predict: ${w.label} ${w.tuple.data > t.data ? 'adds' : 'saves'} ${Math.abs(w.tuple.data - t.data)} bytes of data. How many bytes will the page allocate for its tuple?`,
      predict: { options: [t.stored - 8, t.stored, t.stored + 8].map((n) => `${n} bytes`), answer: `${w.tuple.stored} bytes` },
      // heap_form_tuple (heaptuple.c:1151-1160); PageAddItemExtended (bufpage.c:310-316).
      caption: `PostgreSQL writes a ${LINE_POINTER}-byte pointer at the front of the page. It locates the row itself, called a tuple, at the back.\n\nThe tuple begins with a ${TUPLE_HEADER}-byte header and one byte of padding. Add ${valueWords}. That makes ${t.lpLen} bytes.\n\nRound up to a multiple of eight, then add the pointer. One row costs ${t.stored} + ${LINE_POINTER} = ${t.perRow} bytes.` });
    // ------------------------------------------------------------------ the answer: the two tuples side by side
    const same = more === 0;
    const swapWhy =
      column === 'int4'
        ? `With int4 the tuple measures ${t.lpLen} bytes, leaving ${t.stored - t.lpLen} bytes of padding. Widen it to int8 and the extra bytes go straight into that gap.`
        : column === 'int8'
          ? `Shrink int8 to int4 and the tuple measures ${w.tuple.lpLen} bytes. The page still gives it ${w.tuple.stored}. The four bytes you saved become padding.`
          : `The text and its length byte take ${TEXT_CHARS + 1} bytes. After int4 they start at byte ${narrow.tuple.hoff + 4} and end just before ${narrow.tuple.lpLen}. After int8 they start at ${wide.tuple.hoff + 8} and run past ${narrow.tuple.stored} to ${wide.tuple.lpLen} bytes in total. That costs another ${wide.tuple.stored - narrow.tuple.stored} bytes of space.`;
    say('swap', {
      render: paintSwap,
      title: same ? 'Four more bytes, no more space' : 'Four more bytes cost eight',
      line: same
        ? `${c.label === 'int4' ? 'int8 fills the int4 tuple’s padding' : 'The bytes int4 saves become padding'}; a page holds ${c.page.rows} rows of either.`
        : `${narrow.label}: ${narrow.page.rows} rows a page; ${wide.label}: ${wide.page.rows}.`,
      // heaptuple.c:219-263 (data offsets by typalign); bufpage.c:310-316 MAXALIGNs the item; pg_controldata on 18.6: alignment 8.
      caption: `${answer}. ${swapWhy}\n\nThe pointer costs ${LINE_POINTER} bytes. Each ${narrow.label} row costs ${narrow.tuple.perRow} bytes altogether${same ? `, exactly the cost of an ${wide.label} row.` : ` against ${wide.tuple.perRow} for ${wide.label}.`}` });
    // ------------------------------------------------------------------ a full page
    const sh = c.share,
      p = c.page,
      used = p.rows * t.perRow;
    say('full', {
      render: paintFull,
      title: 'What fits on one page?',
      line: `Tuple headers take ${percent(sh.headers)} of the page${sh.headers > sh.data ? ', more than the data' : ''}.`,
      predict: {
        prompt: `There are ${p.free} bytes left. How many can the next tuple use once it has a pointer?`,
        options: [p.free, p.heapFree, p.free + LINE_POINTER].map(n => `${n} bytes`),
        answer: `${p.heapFree} bytes`,
      },
      caption: `Keep inserting ${c.label} rows. Every time, the list of pointers grows from the front and the tuples grow from the back. After ${p.rows} rows, you’ve used ${used} bytes of the original ${BLCKSZ - PAGE_HEADER}. Only ${percent(sh.data)} of the whole page holds the data you supplied${isText ? ', including the text length bytes' : ''}.\n\nThere’s still a gap of ${p.free} bytes. Could we squeeze in one more row?` });
    // ------------------------------------------------------------------ why that many
    say('why', {
      render: paintWhy,
      title: `The last ${p.free} bytes`,
      line: `Free space less a ${LINE_POINTER}-byte pointer is ${p.heapFree} bytes, too few.`,
      // hio.c:520, 553, 703 and bufpage.c:906-921 (PageGetFreeSpace subtracts one ItemIdData).
      caption: `A new pointer would take ${LINE_POINTER} bytes from the gap, leaving ${p.heapFree}. ${t.lpLen <= p.heapFree ? `That’s exactly the measured length of our tuple. But its allocation has to reach ${t.stored} bytes. Row ${p.rows + 1} goes on the next page.` : `Even before rounding, the tuple needs ${t.lpLen} bytes. Row ${p.rows + 1} goes on the next page.`}\n\n${same ? `The page holds ${p.rows} rows of either type. Two int4 values would also fit the same allocation. A third takes the tuple to 36 bytes, rounded to 40, plus four for the pointer.` : `That small change in row size buys ${more} extra rows on every full page, ${narrow.page.rows} instead of ${wide.page.rows}.`}` });
    // ------------------------------------------------------------------ compare
    const i4 = scenario('int4'), i4t = scenario('int4-text'), i8t = scenario('int8-text');
    say('compare', {
      render: paintCompare,
      title: 'Count the pages after rounding',
      line: `Both integer rows take ${i4.tuple.perRow} bytes; with text, ${i4t.tuple.perRow} and ${i8t.tuple.perRow}.`,
      caption: `On this 64-bit PostgreSQL 18.6 build, 10,000 one-integer rows take ${i4.pagesFor10000} pages either way. Padding consumes the entire 40,000-byte saving.\n\nAppend ${TEXT_CHARS} ASCII characters and a length byte. The tuples now measure ${i4t.tuple.lpLen} and ${i8t.tuple.lpLen} bytes, rounded to ${i4t.tuple.stored} and ${i8t.tuple.stored}. Now int4 saves ${i8t.pagesFor10000 - i4t.pagesFor10000} pages, ${i4t.pagesFor10000} against ${i8t.pagesFor10000}.\n\nThese fresh heap pages have no null values or space reserved for updates. Lay out the whole row before estimating savings. Look for a change that crosses an alignment boundary.` });

    const { scene: canvas, stage: s } = studio(this);
    const colours = s.look;
    // ------------------------------------------------------------------ the question, on an empty page
    // The page's outline, header and size are the same in every scenario (picture.ts).
    const { outline, header, headerLabel, pageSize } = drawPage(colours);
    const pageWords = () =>
      `An 8192-byte page drawn top to bottom, not to scale: a ${PAGE_HEADER}-byte header` +
      (canvas.state.row
        ? `, a ${LINE_POINTER}-byte line pointer, ${canvas.state.row.upper - canvas.state.row.lower} bytes free, then a ${canvas.state.row.stored}-byte tuple at the end of the page.`
        : `, then ${field(canvas.state, 'empty').free} bytes free.`);
    const valueBytes = (x: Scenario) => COLUMNS[x.column].attrs.map(a => a.len).join(' + ');
    let freeLabel: View<Text, PgState, PgShown>;
    let calloutOf: (draw: (st: PgState) => Group) => Promise<View<Group, PgState, PgShown>>;
    let lowerAt: ([x, y]: readonly [number, number], value: (st: PgState) => number) => Promise<View<Group, PgState, PgShown>>;
    let upperAt: ([x, y]: readonly [number, number], value: (st: PgState) => number) => Promise<View<Group, PgState, PgShown>>;
    let emptyMarks: View<Group, PgState, PgShown>[];
    let question: View<Card, PgState, PgShown>;
    let GX: number;
    let GY: number;
    let LX: number;
    let RX: number;
    let TOP: number;
    let row: View<Group, PgState, PgShown>;
    let mine: View<Group, PgState, PgShown>;
    let keys: View<Group, PgState, PgShown>;
    let byte: (v: View, x: TupleState, i: number) => Mobject;
    let rowMarks: View<Group, PgState, PgShown>[];
    let hoffMark: View<Group, PgState, PgShown>;
    let source: string;

    async function paintPage() {
      canvas.state.empty = { lower: PAGE_HEADER, upper: BLCKSZ, free: BLCKSZ - PAGE_HEADER };
      // The two value sizes the question compares, narrow integer first.
      canvas.state.pair = [narrow, wide].map((x) => ({ label: x.label, valueBytes: valueBytes(x) }));
      // The free space the empty page records, said in it.
      [, , , freeLabel] = await s.action({ add: [outline, header, headerLabel,
        (state: PgState) => drawEmptyFree(field(state, 'empty').free, colours), pageSize], describe: pageWords });
      /** A callout drawn from the state, drawn in and kept. */
      calloutOf = async (draw: (st: PgState) => Group) => {
        const v = await s.action({ add: draw, runTime: 0 });
        await canvas.play(new Create(v, { runTime: 0.6, lagRatio: 0.15 }));
        return v;
      };
      // pd_lower and pd_upper, said where they point: the free space's top and bottom edges.
      lowerAt = ([x, y]: readonly [number, number], value: (st: PgState) => number) =>
        calloutOf((st) => callout(s.drawing, [x, y], `pd_lower ${value(st)}`, { side: 'below', gap: 0.35, size: SMALL }));
      upperAt = ([x, y]: readonly [number, number], value: (st: PgState) => number) =>
        calloutOf((st) => callout(s.drawing, [x, y], `pd_upper ${value(st)}`, { side: 'above', gap: 0.45, size: SMALL }));
      emptyMarks = [await lowerAt(AT.emptyLower, (st) => field(st, 'empty').lower), await upperAt(AT.emptyUpper, (st) => field(st, 'empty').upper)];
      question = await s.card(state => ({
        at: ROW_RIGHT, size: SIZE, title: 'Two ways to store the same rows',
        rows: [...field(state, 'pair').map(x => [`${x.label}, value bytes`, x.valueBytes] as const), ['Rows a page', '?']],
      }));
    }

    async function paintRow() {
      // The same page carries on: only the free-space label, the two offsets and the question give way.
      await canvas.play(...[freeLabel, ...emptyMarks, question].map((m) => new FadeOut(m, { runTime: 0.3 })));
      canvas.state.row = {
        lpOff: c.page.offsets[0]!,
        lpLen: t.lpLen,
        hoff: t.hoff,
        stored: t.stored,
        perRow: t.perRow,
        lower: PAGE_HEADER + LINE_POINTER,
        upper: c.page.offsets[0]!,
      };
      // The tuple byte by byte, which the grid and its colour key draw.
      canvas.state.tuple = tupleOf(c);
      // The first row on the page, from what the row step records; a tuple byte by byte, eight to a line,
      // and its colour key (picture.ts).
      GX = (ROW_RIGHT[0] + ROW_RIGHT[2] - 8 * CELL) / 2;
      GY = ROW_RIGHT[3] - 0.15;
      // The answer step moves this row's grid left, to make room for the other type's; where it sits is what is shown.
      LX = -5.9;
      RX = 1.7;
      TOP = 2.35;
      const rowAt = (shown: PgShown): [number, number] => (shown.grid === 'left' ? [LX, TOP] : [GX, GY]);
      row = await s.action({ add: (state) => drawFirstRow(field(state, 'row'), colours), describe: pageWords });
      const grids = await s.action({ add: [
        (state, _, shown) => drawTupleGrid(field(state, 'tuple'), ...rowAt(shown), colours),
        (state) => drawKeyGroup(field(state, 'tuple'), GX, GY, colours),
      ], describe: () => gridWords(field(canvas.state, 'tuple')) });
      [mine, keys] = grids;
      // pageinspect on Postgres 18.6 (heap_page_items and page_header of block 0 after one insert),
      // each value said where it points: the new free-space edges, the pointer's target and the data's start.
      byte = (v: View, x: TupleState, i: number) => v.current.family().find((m) => m.key === `pg-byte:${x.column}:${i}`)!;
      rowMarks = [
        await lowerAt(AT.rowLower, (st) => field(st, 'row').lower),
        await upperAt(AT.rowUpper(field(canvas.state, 'row').stored), (st) => field(st, 'row').upper),
      ];
      rowMarks.push(
        await calloutOf((state) => {
          const { row } = having(state, 'row');
          return callout(s.drawing, AT.link(row.stored), `lp_off ${row.lpOff}, lp_len ${row.lpLen}`, { side: 'right', gap: 0.3, size: SMALL });
        }),
      );
      // Under the byte where the data starts, in the row's grid.
      hoffMark = await calloutOf((state) => {
        const st = having(state, 'row', 'tuple');
        const start = byte(mine, st.tuple, st.row.hoff);
        return callout(s.drawing, start, `t_hoff ${st.row.hoff}: data starts here`, {
          side: 'below',
          gap: start.box()![1] - (GY - (st.tuple.stored / 8) * CELL) + 0.35,
          size: SMALL,
        });
      });
    }

    async function paintSwap() {
      // The page gives way; this row's grid moves left and the other type's grid appears beside it.
      await canvas.play(
        ...[outline, header, headerLabel, pageSize, row, keys, ...rowMarks, hoffMark].map((m) => new FadeOut(m, { runTime: 0.3 })),
      );
      canvas.state.swap = {
        from: column,
        to: w.column,
        rows: [c.page.rows, w.page.rows],
        perRow: [t.perRow, w.tuple.perRow],
      };
      // Both tuples byte by byte, this scenario's first, which the two grids and their keys draw.
      canvas.state.tuples = [field(canvas.state, 'tuple'), tupleOf(w)];
      await canvas.play(mine.animate.shift([LX - GX, TOP - GY]), { runTime: 0.6 });
      canvas.shown.grid = 'left';
      /** The titles and keys of both tuples, with the other type's grid on the right. */
      const pair = await s.action({ add: (state) => drawPair(field(state, 'tuples'), LX, RX, TOP, colours), describe: () => gridWords(field(canvas.state, 'tuples')[1]) });
      // Where the two differ: the bytes one type uses for its value and the other leaves as padding.
      const [ours, other] = field(canvas.state, 'tuples');
      // Compare through the longer allocation. With text, one tuple ends
      // exactly where the other needs another eight-byte grid row.
      const longer = ours.stored > other.stored ? ours : other;
      const first = longer.bytes.findIndex((_, i) => ours.bytes[i] !== other.bytes[i]);
      if (first >= 0) for (const [view, tuple] of [[mine, ours], [pair, other]] as const) {
        const target = byte(view, tuple, Math.min(first, tuple.stored - 1));
        const text = first === tuple.stored ? `ends at ${tuple.stored} bytes`
          : first === Math.min(ours.stored, other.stored) ? `${tuple.stored - first} more bytes`
          : tuple.bytes[first] === 'padding' ? 'padding here' : `${tuple.label}’s value here`;
        const note = callout(s.drawing, target, text, {
          side: 'below', gap: target.box()![1] - (TOP - (tuple.stored / 8) * CELL) + 0.3, size: SMALL,
        });
        await canvas.play(new Create(s.keep(note), { runTime: 0.6, lagRatio: 0.15 }));
      }
    }

    async function paintFull() {
      canvas.state.full = { rows: p.rows, share: sh };
      /** The full page's pie, from the share the full step records. */
      source = pie({ label: c.label, share: canvas.state.full.share });
      // The whole stage for the pie, so its narrow slices have room for their labels.
      await s.action({ draw: s.show({ source }, { box: WIDE_PIE }) });
    }

    async function paintWhy() {
      canvas.state.why = { used, free: p.free, lower: p.lower, upper: p.upper, heapFree: p.heapFree, needs: t.stored, unrounded: t.lpLen };
      const whyPie = await s.action({ draw: s.show({ source }, { box: PIE_BOX }) });
      // How the pie is shown, apart from its source: the slices it marks. That is `shown`, not the
      // model; its view draws them.
      canvas.shown.pie = { marked: [] };
      s.diagramView(whyPie, (_state, sh) => ({
        marks: Object.fromEntries(field(sh, 'pie').marked.map((id) => [id, { color: whyPie.emphasis, as: 'too small for another row' }])),
      }));
      await s.action({ shown: { ...canvas.shown, pie: { marked: ['slice:Free space'] } }, runTime: 0.45 });
      // The arithmetic, from the full page's row count, the row's cost and what the why step records.
      await s.card(state => {
        const { empty, full, row, why } = having(state, 'empty', 'full', 'row', 'why');
        return {
          at: RIGHT, size: SIZE, title: `Why ${full.rows} rows`,
          rows: [
            ['Free when empty', empty.free],
            [`${full.rows} rows x ${row.perRow} bytes`, why.used],
            ['Left', why.free],
            ['pd_lower, pd_upper', `${why.lower}, ${why.upper}`],
            ['Left less a pointer', why.heapFree],
            ['Next tuple, unrounded', why.unrounded],
            ['Next tuple, rounded up', why.needs],
          ],
        };
      });
    }

    async function paintCompare() {
      // The pie has gone, and the slice it marked with it.
      delete canvas.shown.pie;
      canvas.state.compare = Object.fromEntries(
        cases.map((x) => [x.column, { perRow: x.tuple.perRow, rows: x.page.rows, pages: x.pagesFor10000 }]),
      );
      // One row per column type, from what the compare step records; the scenario's own row is marked.
      await s.action({ draw: s.card(state => ({
        at: regionBox('full', { top: 2.6, bottom: -3.6 }), size: 0.42, title: '10 000 rows',
        lit: { row: COLUMNS[state.column].label, as: 'this scenario' },
        rows: cases.map(({ column, label }) => {
          const x = field(state, 'compare')[column]!;
          return [label, `${x.perRow} bytes a row, ${x.rows} a page, ${x.pages} pages`];
        }),
      })) });
    }
  },
});
