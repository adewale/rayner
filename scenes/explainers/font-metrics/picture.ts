// How the font-metrics explainer draws each step's measurements: the two placed rows, the advance ruler,
// the two rulers under the opening's upper row, and the three cuts. Each picture is drawn from what its
// step records, so `rayner check` can redraw it.
//
// Visual decisions: every phrase is at size 0.9, so the advance ruler repeats the opening's 4.41, and the
// ruler's ticks and space cells come from the same shaped run the Text draws, not a separate estimate.
// The advance step's dimension is drawn here, with the drawing context of its step.
import { Group, Circle, Line, Rectangle, Text, keyed } from '../../../src/index.ts';
import type { DrawContext } from '../../../explain/drawing.ts';
import { dimension, label } from '../../../explain/drawing.ts';

export const SAMPLE = 'Ink on paper';
/** The gap each marker asks for after the phrase, in stage units. */
export const GAP = 0.5;
/** Where the phrase starts, and the upper row's height, in the opening and rulers pictures. */
const START = -5.3,
  TOP = 1.4;

// Every cut, marker and ruler measures the very phrase it draws, at one size.
export const SIZE = 0.9;
const styles = { Regular: {}, Bold: { weight: 'bold' }, Italic: { italic: true } } as const;
export const CUTS = Object.keys(styles) as (keyof typeof styles)[];
export function phrase(drawing: DrawContext, cut: keyof typeof styles = 'Regular') {
  return new Text(SAMPLE, { fontSize: SIZE, color: drawing.look.ink, shaping: drawing.shaping, ...styles[cut] });
}

/** The opening: what the layout measured, in each face. */
export interface LayoutState { layout: { wrong: number; actual: number } }
/** The advance step: the phrase's width, each glyph's start and each space's start and advance. */
export interface AdvanceState extends LayoutState { advance: number; pen: { starts: number[]; spaces: { x: number; advance: number }[] } }
/** The rulers step: each face's pen stops and where each marker went. */
export interface RulersState extends AdvanceState { rulers: { drawn: number[]; measured: number[]; markers: { drawn: number; measured: number } } }
/** The cuts step: each cut's advance, by its name. */
export interface CutsState extends RulersState { advances: Record<string, number> }

/** Two rows of the phrase in EB Garamond, each with a marker GAP past the width measured in one face. */
export function drawLayout(st: LayoutState, drawing: DrawContext): Group {
  const emphasis = drawing.look.emphasis;
  const comparison = new Group();
  keyed(comparison, 'font-layout');
  const rows = [
    [`Measured as Mono: ${st.layout.wrong.toFixed(2)}`, st.layout.wrong],
    [`Measured as Garamond: ${st.layout.actual.toFixed(2)}`, st.layout.actual],
  ] as const;
  for (const [i, [name, width]] of rows.entries()) {
    const y = TOP - i * 3.0;
    comparison.add(
      phrase(drawing).moveTo([START, y], [-1, 0]),
      new Circle({ radius: 0.22, fill: emphasis, stroke: 'none' }).moveTo([START + width + GAP, y]),
      label(drawing, name, { size: 0.7, at: [START, y + 1.1], align: 'start' }),
    );
  }
  return comparison;
}

/** The phrase with a tick at each pen stop, a dashed cell around each space, and the ruler's total under it. */
export function drawAdvance(st: AdvanceState, drawing: DrawContext): Group {
  const emphasis = drawing.look.emphasis;
  const ruled = phrase(drawing).moveTo([0, 1.0]);
  const [x0, y0, , y1] = ruled.box()!;
  const ticks = new Group();
  for (const x of st.pen.starts.slice(1))
    ticks.add(new Line([x0 + x, y0 - 0.08], [x0 + x, y0 - 0.3], { stroke: emphasis, strokeWidth: 0.02 }));
  for (const g of st.pen.spaces) {
    const cell = new Rectangle({ width: g.advance, height: y1 - y0, fill: 'none', stroke: emphasis, strokeWidth: 0.02 }).moveTo([
      x0 + g.x + g.advance / 2,
      (y0 + y1) / 2,
    ]);
    cell.style.dashArray = '0.08 0.06';
    ticks.add(cell);
  }
  // The ruler's total under the phrase, from the width the state records.
  const total = dimension(drawing, [x0, y0 - 0.5], [x0 + st.advance, y0 - 0.5], `${st.advance.toFixed(2)} units`, { size: 0.7, offset: -0.4 });
  return new Group(ruled, ticks, total);
}

/** The opening's upper row with both faces' rulers under it, matching pen stops joined, and both markers. */
export function drawRulers(st: RulersState, drawing: DrawContext): Group {
  const { emphasis, soft } = drawing.look;
  const { drawn, measured, markers } = st.rulers;
  const upper = phrase(drawing).moveTo([START, TOP], [-1, 0]);
  const yDrawn = upper.box()![1] - 0.12,
    yMeasured = yDrawn - 2.2;
  const tick = (x: number, y: number) => new Line([START + x, y], [START + x, y - 0.3], { stroke: emphasis, strokeWidth: 0.025 });
  const drawnRuler = new Group(
    new Line([START, yDrawn], [START + drawn.at(-1)!, yDrawn], { stroke: emphasis, strokeWidth: 0.025 }),
    ...drawn.map((x) => tick(x, yDrawn)),
  );
  const measuredRuler = new Group(
    new Line([START, yMeasured], [START + measured.at(-1)!, yMeasured], { stroke: emphasis, strokeWidth: 0.025 }),
    ...measured.map((x) => tick(x, yMeasured + 0.3)),
  );
  const links = new Group(
    ...drawn.map(
      (x, i) => {
        const afterInk = i === SAMPLE.indexOf(' ');
        return new Line([START + x, yDrawn - 0.34], [START + measured[i]!, yMeasured + 0.34], {
          stroke: afterInk ? emphasis : soft, strokeWidth: afterInk ? 0.055 : 0.015,
        });
      },
    ),
  );
  keyed(drawnRuler, 'font-rulers-drawn');
  keyed(measuredRuler, 'font-rulers-measured');
  // Each marker sits its gap past its ruler's end, where the state records it.
  const marker = new Circle({ radius: 0.22, fill: emphasis, stroke: 'none' }).moveTo([START + markers.measured, TOP]);
  const ring = new Circle({ radius: 0.22, fill: 'none', stroke: emphasis, strokeWidth: 0.04 }).moveTo([START + markers.drawn, TOP]);
  // Each ruler's name and total to the right of the fan, level with its ruler.
  const nameX = START + measured.at(-1)! + 0.4;
  const names = new Group(
    label(drawing, `Garamond: ${drawn.at(-1)!.toFixed(2)}`, { size: 0.6, at: [nameX, yDrawn - 0.15], align: 'start' }),
    label(drawing, `JetBrains Mono: ${measured.at(-1)!.toFixed(2)}`, { size: 0.6, at: [nameX, yMeasured - 0.15], align: 'start' }),
  );
  // A dashed guide up from the Mono ruler's end to the words' row, the gap to the left of the filled marker.
  // The Garamond ruler ends under the last letter, so the ring needs none.
  const guides = new Line([START + measured.at(-1)!, yMeasured], [START + measured.at(-1)!, TOP], { stroke: soft, strokeWidth: 0.015 });
  guides.style.dashArray = '0.08 0.06';
  return new Group(upper, marker, drawnRuler, measuredRuler, links, guides, ring, names);
}

/** The three cuts in rows: each cut's name, the phrase in it, and its advance as the state records it. */
export function drawCuts(st: CutsState, drawing: DrawContext): Group {
  const g = new Group();
  for (const [index, cut] of CUTS.entries()) {
    const y = 2.0 - index * 2.0;
    g.add(
      label(drawing, cut, { size: 0.7, at: [-5.6, y] }),
      phrase(drawing, cut).moveTo([0, y]),
      label(drawing, st.advances[cut]!.toFixed(2), { size: 0.7, at: [5.2, y] }),
    );
  }
  return g;
}
