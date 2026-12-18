import { Group, Text, Line, Rectangle, BraceLabel, SurroundingRectangle, shaperFor, keyed } from '../../../src/index.ts';
import type { FontName, Mobject } from '../../../src/index.ts';
import { label } from '../../../explain/drawing.ts';
import type { StagedStep } from '../../../explain/index.ts';
const word = 'Hello, outlines',
  size = 0.9; // the size the fidelity test measures
export { word as WORD, size as SIZE };
export const NAME: Record<FontName, string> = { sans: 'Inter', mono: 'JetBrains Mono' };

/** The shaped run supplies the ruler ticks, including the space that has no ink. */
export function measure(font: FontName) {
  const { width, glyphs } = shaperFor(font)(word, size);
  return {
    width,
    stops: glyphs.map(g => g.x),
    advances: glyphs.map(g => g.ax),
    chars: glyphs.map(g => word[g.cluster]!),
  };
}
/** The Text box measures pen travel. Its only child's outline measures the ink of this l. */
function measureL(font: FontName) {
  const l = new Text('l', { font, fontSize: size });
  return { advance: l.advance(), ink: l.children[0]!.width() };
}

/** The opening question's state: the words' width in each font. */
type WidthState = { font: FontName; other: FontName; word: string; widths: number[] };
/** The same letter at the size of the original rows. */
type ShapeState = { font: FontName; other: FontName; l: Record<FontName, number>; ink: Record<FontName, number> };

/** The opening question, and the two l's that set up the shape-matching prediction. */
export function frames(font: FontName, runs = { sans: measure('sans'), mono: measure('mono') }): [StagedStep<WidthState>, StagedStep<ShapeState>] {
  const other: FontName = font === 'sans' ? 'mono' : 'sans';
  const widths = [runs[font].width, runs[other].width];
  const w = { sans: runs.sans.width, mono: runs.mono.width };
  const sans = measureL('sans'), mono = measureL('mono');
  return [
    {
      id: 'reader-width',
      title: `Will “${word}” fit?`,
      line: `Which letters make up the ${Math.abs(w.mono - w.sans).toFixed(2)}-unit difference?`,
      caption: `You have seven units of room for a label. Set “${word}” in ${NAME[font]} and it takes ${widths[0]!.toFixed(2)} units. Change just the font to ${NAME[other]} and it takes ${widths[1]!.toFixed(2)}. One fits. The other runs off the edge.\n\nBoth use size ${size}. To find the missing room, imagine watching the pen write the words. After drawing a shape, called a glyph, it moves over to start the next one. That distance is the advance. Even the blank space gets one.`,
      example: { font, other, word, widths },
      draw: (st, s) => {
        const g = new Group();
        [st.font, st.other].forEach((f, i) => {
          const y = 1.5 - i * 3,
            w = st.widths[i]!,
            text = new Text(st.word, { font: f, fontSize: size, color: s.look.ink }).moveTo([-6.5, y], [-1, 0]);
          keyed(text, `word:${f}`);
          g.add(
            text,
            label(s, NAME[f], { at: [-6.5, y + 1.1], size: 0.65 }).moveTo([-6.5, y + 1.1], [-1, 0]),
            new Line([-6.5, y - 0.8], [-6.5 + w, y - 0.8], { stroke: s.look.emphasis, strokeWidth: 0.05 }),
            label(s, w.toFixed(2), { at: [5.5, y - 0.8], size: 0.7 }).moveTo([5.5, y - 0.8], [1, 0]),
          );
        });
        return g;
      },
    },
    {
      id: 'reader-shape',
      title: `What fills the space for a lowercase l?`,
      line: 'Will shape matching pair any Inter glyph with a JetBrains Mono one?',
      caption: `In Inter, the pen advances ${sans.advance.toFixed(3)} units for the l. Its ink spans just ${sans.ink.toFixed(3)}. In JetBrains Mono the advance is ${mono.advance.toFixed(3)} and the ink spans ${mono.ink.toFixed(3)}.\n\nThe two fonts also disagree about what to draw. Mono’s l has a flag at the top and a foot at the bottom. Enlarge Inter’s plain stroke as much as you like. Where would the foot come from?`,
      example: { font, other, l: { sans: sans.advance, mono: mono.advance }, ink: { sans: sans.ink, mono: mono.ink } },
      draw: (st, s) => {
        const big = 3.4,
          g = new Group();
        [st.font, st.other].forEach((f, i) => {
          const x = i ? 3.6 : -3.6;
          const t = new Text('l', { font: f, fontSize: big, color: s.look.ink }).moveTo([x, 0.75]);
          keyed(t, `l:${f}`);
          const [x0, y0, x1, y1] = t.box()!;
          const [left, , right] = t.children[0]!.box()!;
          const bar = new Rectangle({ width: right - left, height: 0.11, fill: s.look.ink, stroke: 'none' });
          const cell = new Rectangle({
            width: x1 - x0,
            height: y1 - y0 + 0.3,
            fill: 'none',
            stroke: s.look.emphasis,
            strokeWidth: 0.03,
          }).moveTo([(x0 + x1) / 2, (y0 + y1) / 2]);
          cell.style.dashArray = '0.12 0.08';
          g.add(
            cell,
            t,
            keyed(bar.moveTo([(left + right) / 2, -1]), `ink:${f}`),
            label(s, NAME[f], { at: [x, -2.13], size: 0.62 }),
            label(s, `ink ${st.ink[f].toFixed(3)}`, { at: [x, -2.9], size: 0.6 }),
            label(s, `advance ${st.l[f].toFixed(3)}`, { at: [x, -3.66], color: s.look.emphasis, size: 0.6 }),
          );
        });
        return keyed(g, 'reader-picture');
      },
    },
  ];
}

/** A width ruler under a text: a tick at every glyph's pen position, and a brace labelled with the measured width. */
export function ruler(text: Text, stops: readonly number[], label: string, color: string, size = 0.24): Group {
  const [x0, y0] = text.box()!;
  const y = y0 - 0.12;
  const g = new Group();
  for (const x of stops.slice(1))
    g.add(new Line([x0 + x, y], [x0 + x, y - 0.14], { stroke: color, strokeWidth: 0.014 }));
  // The brace spans the text's advance box: the width the shaper measured.
  const brace = new BraceLabel(text, label, [0, -1], { fontSize: size, color, buff: 0.3, labelBuff: 0.1 });
  brace.brace.setStroke(color, 0.022);
  g.add(brace);
  return g;
}

/** Thin lines from each source glyph (as `ghost` shows it) to the glyph it was paired with. */
export function pairLines(pairs: Array<[Mobject, Mobject]>, ghostOf: (m: Mobject) => Mobject, color: string): Group {
  const g = new Group();
  for (const [a, b] of pairs) {
    const p = ghostOf(a).box()!,
      q = b.box()!;
    g.add(
      new Line([(p[0] + p[2]) / 2, p[1] - 0.1], [(q[0] + q[2]) / 2, q[3] + 0.1], { stroke: color, strokeWidth: 0.012 }),
    );
  }
  return g;
}

/** The phrase in both fonts from one left edge: the measured row, stroked in ink, over the other font's row. */
export function measuredRows(font: FontName, other: FontName, wide: number, ink: string, soft: string) {
  const row = (f: FontName) => new Text(word, { font: f, fontSize: size, color: f === font ? ink : soft });
  const rows = { sans: row('sans'), mono: row('mono') };
  // Read the actual rows before moving them. Translation can round their float32 advance boxes again.
  const advance = { sans: rows.sans.advance(), mono: rows.mono.advance() };
  const measured = rows[font].setStroke(ink, 0.012).moveTo([-wide / 2, 2.4], [-1, 0]);
  const compare = rows[other].moveTo([-wide / 2, 0.1], [-1, 0]);
  return { measured, compare, advance };
}

/** The glyphs at `at` boxed by their advance cells, in each row's colour. */
export function advanceCells(
  rows: ReadonlyArray<readonly [Text, { readonly stops: readonly number[]; readonly advances: readonly number[] }, string]>,
  at: readonly number[],
): Group {
  const cells = new Group();
  for (const [row, run, color] of rows) {
    const [x0, y0, , y1] = row.box()!;
    for (const i of at) {
      const x = x0 + run.stops[i]!;
      cells.add(
        new SurroundingRectangle([x, y0, x + run.advances[i]!, y1], {
          buff: 0.02,
          cornerRadius: 0.03,
          stroke: color,
          strokeWidth: 0.018,
        }),
      );
    }
  }
  return cells;
}

/** The phrase in `font`, the row the letterforms step morphs copies of. */
export const letterRow = (font: FontName, wide: number, ink: string) =>
  new Text(word, { font, fontSize: size, color: ink }).moveTo([-wide / 2, 2.35], [-1, 0]);

/** The row's two targets: a `small` copy centred under it, and the phrase in the other font below. */
export function letterTargets(row: Text, font: FontName, other: FontName, small: number, wide: number, ink: string, hot: string) {
  const [mx0, , mx1] = row.box()!;
  const smaller = new Text(word, { font, fontSize: size * small, color: ink }).moveTo([(mx0 + mx1) / 2, 0.55]);
  const across = new Text(word, { font: other, fontSize: size, color: hot }).moveTo([-wide / 2, -1.15], [-1, 0]);
  return { smaller, across };
}
