import { Group, Line, Rectangle, Text, keyed } from '../../../src/index.ts';
import type { Box } from '../../../src/index.ts';
import { cssMap, edge, linearRgb, THEME_LINES } from './model.ts';
import type { Row, Summary, Space } from './model.ts';
import { label, mermaid, regionBox } from '../../../explain/drawing.ts';
import type { Diagram, DrawContext } from '../../../explain/drawing.ts';

/** The swatch preview rounds mapped RGB channels to eight bits. The limits use the unrounded colour. */
function painted(mapped: ReturnType<typeof cssMap>): string {
  const rgb = linearRgb(mapped.L, mapped.C, mapped.h, 'srgb').map((v) =>
    Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))),
  );
  return '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('');
}

/**
 * The opening: the shade's colour that goes furthest past sRGB, as written and as the CSS mapping to sRGB
 * leaves it. The comparison is the same whichever screen the reader picks; the screen decides the last step.
 */
export function frames(sum: Summary, screen: Space) {
  const { shade, rows } = sum;
  const most = rows.find((r) => r.family === sum.mostOfSrgb.family)!;
  const mapped = cssMap(most.L, most.C, most.h, 'srgb');
  const preview = painted(mapped);
  const written = /oklch\([^)]*\)/.exec(THEME_LINES[most.line]!)![0];
  const name = `${most.family}-${shade}`;
  const pair = rows.filter(r => r.family === 'lime' || r.family === 'cyan');
  const leader = pair.reduce((a, b) => a.ofSrgb > b.ofSrgb ? a : b);
  const chromaRows = { pair: pair.map(r => [r.family, r.C.toFixed(3), edge(r.L, r.h, 'srgb').toFixed(6)] as const) };
  const rulers = (st: typeof chromaRows, s: DrawContext, divided: boolean) => {
    const g = new Group();
    st.pair.forEach(([family, request, limit], i) => {
      const y = 1.65 - i * 2.75;
      const scale = divided ? 8 / Number(limit) : 35;
      const x = (value: string) => -4.25 + Number(value) * scale;
      const share = 100 * Number(request) / Number(limit);
      g.add(label(s, family, { at: [-5.63, y], size: 0.62 }),
        label(s, divided ? `${request} ÷ ${limit} ≈ ${share.toFixed(1)}%` : `Written ${request}    Limit ${limit}`,
          { at: [0, y + 0.83], size: 0.61 }),
        new Line([-4.25, y], [6.1, y], { stroke: s.look.soft, strokeWidth: 0.03 }),
        keyed(new Line([-4.25, y], [x(request), y], { stroke: s.look.emphasis, strokeWidth: 0.22 }), 'request-' + family),
        keyed(new Line([x(limit), y - 0.38], [x(limit), y + 0.38], { stroke: s.look.ink, strokeWidth: 0.07 }), 'limit-' + family));
    });
    return g.add(label(s, divided ? 'Each tick now means 100%' : 'Bar shows request · Tick marks limit', { at: [0, -3.15], size: 0.61 }));
  };
  const firstPicture = {
    kind: 'short' as const, id: 'two-colours',
    title: `Lime or cyan at shade ${shade}?`,
    line: 'Chroma measures distance from grey. Each colour has its own display limit.',
    caption: `You’re choosing between lime-${shade} and cyan-${shade} for a button. Can an ordinary sRGB screen show the colour you picked? Tailwind writes each colour as three OKLCH numbers. The first sets lightness, the last sets hue and the middle one sets chroma, the distance from grey.\n\nLime asks for more chroma. But at lime’s lightness and hue the screen can also supply more. Which colour uses more of its allowance?`,
    predict: {
      prompt: 'Which uses the larger share of its sRGB limit?',
      options: pair.map(r => r.family),
      answer: leader.family,
    },
    example: chromaRows,
    draw: (st: typeof chromaRows, s: DrawContext) => rulers(st, s, false),
  };
  const ratios = {
    kind: 'short' as const, id: 'ratios',
    title: `${leader.family[0]!.toUpperCase() + leader.family.slice(1)} uses more of its own limit`,
    line: 'Dividing each length by the limit on its row aligns the ticks.',
    caption: `Suppose you hold lightness and hue fixed and raise chroma until you reach the last colour sRGB can make. That’s the limit. The rulers now divide each request by its own limit.\n\n${chromaRows.pair.map(([family, request, limit], i) => `For ${family}, ${request} ÷ ${limit} gives about ${pair[i]!.ofSrgb.toFixed(1)}%.`).join(' ')} ${pair.every(r => r.outsideSrgb) ? 'Both exceed 100%. A screen limited to sRGB will have to substitute another colour for each.' : 'Both fit below 100%. Neither needs a substitute on sRGB.'}`,
    example: chromaRows,
    draw: (st: typeof chromaRows, s: DrawContext) => rulers(st, s, true),
  };
  // Both columns use the same gamut. Each limit belongs to its own lightness and hue.
  const coordinates = ({ L, C, h }: typeof mapped) => ({
    lightness: `${(100 * L).toFixed(1)}%`, hue: `${h.toFixed(1)}°`,
    chroma: C.toFixed(6), limit: edge(L, h, 'srgb').toFixed(6),
  });
  const original = coordinates(most), replacement = coordinates(mapped);
  const display = { shade, screen, colour: name, writtenAs: written, original, replacement, preview };
  const secondPicture = {
    kind: 'short' as const, id: 'reader-display',
    title: `Why the substitute for ${name} fits sRGB`,
    line: `The sRGB limit moves from ${original.limit} to ${replacement.limit} when lightness and hue change.`,
    caption: `Of the ${sum.count} colours at this shade, ${name} uses the largest share of its limit. Its ${written} lies outside the sRGB gamut, the colours sRGB can show. Hatching marks the unavailable colour.\n\nColor.js’s mapping to sRGB lowers chroma, then clips the RGB channels. That shifts lightness to ${replacement.lightness} and hue to ${replacement.hue}, which moves the limit from ${original.limit} to ${replacement.limit}. So a chroma of about ${mapped.C.toFixed(3)} fits. The swatch previews it as ${preview}.`,
    example: display,
    draw: (st: typeof display, s: DrawContext) => {
      const w = 5.2,
        h = 2.1,
        y = 0.75;
      const g = new Group();
      // As written: an empty, hatched swatch, since sRGB has no paint for it.
      const left = -3.7,
        right = 3.7;
      const outline = new Rectangle({ width: w, height: h, fill: 'none', stroke: s.look.ink, strokeWidth: 0.03 }).moveTo([left, y]);
      outline.style.dashArray = '0.14 0.1';
      g.add(outline);
      for (let x = -w / 2 + 0.35; x < w / 2 + h; x += 0.42) {
        // Hatching inside the empty swatch, clipped to its box by hand.
        const x0 = Math.max(-w / 2, x - h),
          x1 = Math.min(w / 2, x);
        if (x1 - x0 < 0.05) continue;
        g.add(
          new Line([left + x0, y - h / 2 + (x0 - (x - h))], [left + x1, y - h / 2 + (x1 - (x - h))], {
            stroke: s.look.soft,
            strokeWidth: 0.018,
            strokeOpacity: 0.6,
          }),
        );
      }
      g.add(
        new Rectangle({ width: w, height: h, fill: st.preview, stroke: s.look.soft, strokeWidth: 0.03 }).moveTo([right, y]),
        label(s, 'As written', { at: [left, y + h / 2 + 0.5], size: 0.66 }),
        label(s, 'Mapped to sRGB', { at: [right, y + h / 2 + 0.5], size: 0.66 }),
      );
      for (const [x, colour] of [[left, st.original], [right, st.replacement]] as const) {
        const lines = [`Lightness ${colour.lightness}`, `Hue ${colour.hue}`, `Chroma ${colour.chroma}`, `Limit ${colour.limit}`];
        lines.forEach((text, i) => g.add(label(s, text, {
          at: [x, y - h / 2 - 0.53 - i * 0.88], size: 0.62, color: i === 3 ? s.look.emphasis : s.look.ink,
        })));
      }
      return g;
    },
  };
  return [firstPicture, secondPicture, ratios] as const;
}

// ------------------------------------------------------------------ the radar and its side column
// Each spoke uses its own colour's lightness and hue; the equal angles between spokes are a family
// index, not a uniform hue scale. The share view (SHARE) measures each radius as a fraction of the display limit, not raw
// chroma. The theme's oklch lines are not listed on the page: the opening shows the chosen colour's line.
// Radar-beta with a ring label on each ring. A 290 px canvas (radius 89 px rather than 120) keeps the
// spoke and ring labels at least 14 px on a 1280 px stage when the chart fills the `main` region; the
// legend is drawn natively in the side column, at the reader's size.
const HEAD = mermaid.frontMatter({ radar: { tickLabels: true, width: 290, height: 290 } });
export interface Curve {
  id: 'srgb' | 'tw' | 'p3';
  label: string;
  values: readonly number[];
}
export interface Scale {
  min: number;
  max: number;
  ticks: number;
}
/** Absolute chroma, 0 at the centre, rings 0.05 apart. */
export const CHROMA: Scale = { min: 0, max: 0.35, ticks: 7 };
/** Chroma as a percentage of an edge: start at zero and leave the 100% line to the reference curve. */
export const SHARE: Scale = { min: 0, max: 160, ticks: 4 };
/** The radar's Mermaid source: one spoke per family, labelled with its hue, and a curve per edge or palette. */
export const radar = (all: readonly Row[], curves: readonly Curve[], scale: Scale) =>
  [
    HEAD,
    'radar-beta',
    `  axis ${all.map((r) => `${r.family}["${r.family} ${Math.round(r.h)}°"]`).join(', ')}`,
    ...curves.map((c) => `  curve ${c.id}["${c.label}"]{${c.values.join(', ')}}`),
    `  max ${scale.max}`,
    `  min ${scale.min}`,
    `  ticks ${scale.ticks}`,
    '  graticule polygon',
    '  showLegend false',
  ].join('\n');

// The radar fills `main`; the side column holds a card, a few lines and the key.
export const SIDE: Box = regionBox('side', { top: 3.05 });
export const SIZE = 0.24;
/** Hand-drawn's first three series colours, as a reader would name them. */
const COLOUR_NAME: Record<Curve['id'], string> = { srgb: 'dark grey', tw: 'blue', p3: 'lavender' };

/** Lines of text wrapped to the side column, from `top` down, and where they stop. */
export function sideLines(texts: readonly string[], top: number, ink: string, size = SIZE) {
  const made: Text[] = [];
  let y = top - size * 0.6;
  const width = SIDE[2] - SIDE[0] - 0.1;
  for (const text of texts) {
    let line = '';
    const flush = () => {
      made.push(new Text(line, { fontSize: size, color: ink, anchor: 'start' }).moveTo([SIDE[0], y], [-1, 0]));
      y -= size * 1.4;
      line = '';
    };
    for (const w of text.split(' ')) {
      const next = line ? `${line} ${w}` : w;
      if (line && new Text(next, { fontSize: size }).width() > width) flush();
      line = line ? `${line} ${w}` : w;
    }
    flush();
    y -= size * 0.5;
  }
  return { made, bottom: y };
}

/** The key: one swatch per curve shown, in the colour the radar drew that curve, at the foot of the side column. */
export function radarKey(d: Diagram, curves: readonly Curve[], ink: string) {
  const rowsOut: Group[] = [];
  curves.forEach((c, i) => {
    const fill =
      d
        .get(`curve:${c.id}`)
        .family()
        .map((m) => m.style.fill)
        .find((f) => f && f !== 'none') ?? ink;
    const y = SIDE[1] + 0.35 + (curves.length - 1 - i) * 0.42;
    const swatch = new Rectangle({
      width: 0.26,
      height: 0.26,
      fill,
      fillOpacity: 0.6,
      stroke: fill,
      strokeWidth: 0.02,
    }).moveTo([SIDE[0] + 0.13, y]);
    const label = new Text(c.label, { fontSize: SIZE, color: ink, anchor: 'start' }).moveTo(
      [SIDE[0] + 0.4, y],
      [-1, 0],
    );
    rowsOut.push(new Group(swatch, label));
  });
  return {
    mobs: rowsOut,
    describe: `Key: ${curves.map((c) => `${COLOUR_NAME[c.id]}, ${c.label}`).join('; ')}`,
  };
}
