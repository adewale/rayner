import type { Scale } from './picture.ts';
import type { Diagram, DiagramPicture, Side } from '../../../explain/drawing.ts';
import { frames as readerFrames, radar, sideLines, radarKey, CHROMA, SHARE, SIDE } from './picture.ts';
import type { Curve } from './picture.ts';
import { Group } from '../../../src/index.ts';
import type { Box } from '../../../src/index.ts';
import { explain, setting } from '../../../explain/index.ts';
import { studio } from '../../../explain/testing.ts';
import { SHADES, summarize } from './model.ts';
import type { Row } from './model.ts';
import { listed, percent } from '../lib/format.ts';

// Sources. Every number on screen comes from model.ts, which cites the lines it uses.
const THEME =
  'https://github.com/tailwindlabs/tailwindcss/blob/c2b24dd15fed1c59dd521bd86082f520c9f5ad0d/packages/tailwindcss/theme.css';
const BLOG =
  'https://github.com/tailwindlabs/tailwindcss.com/blob/7f92c2213315c195dae583d68752da4042da3ade/src/blog/tailwindcss-v4/index.mdx';
const CSS4 = 'https://github.com/w3c/csswg-drafts/blob/e1bd39185acd650512f82e1eeb7b94da21b686c7/css-color-4/';

const STYLE = 'hand-drawn';

const pct = (v: number) => percent(v, { of: 100 });

type Summary = ReturnType<typeof summarize>;
/** What each step measures of the palette, from the step that measures it. */
type GamutState = {
  palette?: (string | number)[][];
  srgbEdge?: Row['srgb'][];
  outsideSrgb?: Summary['outsideSrgb'];
  furthest?: Summary['furthest'];
  ofSrgb?: Row['ofSrgb'][];
  outsideP3?: Summary['outsideP3'];
  nearestP3?: Summary['nearestP3'];
  p3OfSrgb?: Row['p3OfSrgb'][];
  shown?: (string | number)[][];
  ofP3?: Row['ofP3'][];
  srgbOfP3?: Row['srgbOfP3'][];
};

export default explain({
  meta: {
    sources: [
      THEME + '#L10-L323',
      BLOG + '#L356-L366',
      CSS4 + 'conversions.js',
      CSS4 + 'Overview.bs#L5998-L6230',
      CSS4 + 'Overview.bs#L6383-L6609',
      'https://www.npmjs.com/package/colorjs.io/v/0.7.1',
    ],
    // Sentences about everything one radar draws.
    claims: [
      { says: 'lie outside, and only', shown: true as const },
      { says: 'every colour past it shows', shown: true as const },
      { says: 'lies beyond sRGB’s on every spoke', shown: true as const },
    ],
  },
  settings: [
    setting('shade', 'Shade', SHADES, '500'),
    setting('screen', 'Screen', [['srgb', 'sRGB'], ['p3', 'Display P3']]),
  ] as const,
  style: STYLE, headingSize: 0.6,
  model: (): GamutState => ({}),
  shown: {} as DiagramPicture,
  narrative(say, options) {
    const { shade, screen } = options;
    const sum = summarize(shade), all = sum.rows;
    const n = sum.count,
      out = sum.outsideSrgb.length;
    const tw = `Tailwind ${shade}`;
    const [firstPicture, secondPicture, ratios] = readerFrames(sum, screen);
    const { id: firstId, ...firstDetail } = firstPicture;
    const { id: secondId, ...secondDetail } = secondPicture;
    say(firstId, firstDetail);
    const { id, ...ratiosDetail } = ratios;
    say(id, ratiosDetail);
    say(secondId, secondDetail);
    // Colours that round to the leader's share: the radar draws them at the same radius.
    const level = all.filter((r) => r.family !== sum.mostOfSrgb.family && r.ofSrgb === sum.mostOfSrgb.value).map((r) => r.family);
    const twCurve: Curve = { id: 'tw', label: tw, values: all.map((r) => r.C) };
    const gap = sum.hueGap;
    say('srgb-edge', {
      render: paintSrgbEdge,
      title: 'An sRGB screen’s edge sits at a different chroma for each colour',
      line: 'The outline is the most chroma sRGB can show on each spoke.',
      caption: `Try the same test for the other families. Give each colour its own ruler, with grey at the centre. Each dot marks the last chroma sRGB can supply at that colour’s lightness and hue. Lime’s dot sits farther out than cyan’s. The dots form a useful checklist, but the joins can mislead. These evenly spaced spokes represent hue gaps ranging from ${gap.lo.value}° to ${gap.hi.value}°. You can’t read off the limit between two spokes.` });
    // ------------------------------------------------------------------ palette
    const stillLeads = sum.mostOfSrgb.family === sum.furthest.family;
    say('palette', {
      render: paintPalette,
      title: `${out} of the ${n} ${shade} shades lie outside sRGB`,
      line: 'Keep the palette fixed. Change how you measure the overshoot.',
      predict: {
        prompt: `Will ${sum.furthest.family} still lead as a percentage of its own sRGB limit?`,
        options: ['Yes', 'No'],
        answer: stillLeads ? 'Yes' : 'No',
      },
      caption: `Most of these colours lie outside sRGB, so an sRGB screen shows them less vivid than written. At shade ${shade}, ${out} of ${n} lie outside, and only ${listed(sum.insideSrgb)} fit. Subtract each limit from its request and ${sum.furthest.family}-${shade} overshoots by the most, ${sum.furthest.value.toFixed(3)} chroma. Does that colour also use the largest percentage of its limit?` });
    const twOfSrgb = { ...twCurve, values: all.map((r) => r.ofSrgb) };
    say('share', {
      render: paintShare,
      title: `${stillLeads ? 'Yes' : 'No'}. As a share of its edge, ${sum.mostOfSrgb.family}-${shade} reaches ${pct(sum.mostOfSrgb.value)}`,
      line: `The edge is now the 100% line; ${sum.leastOfSrgb.family} has most room, at ${pct(sum.leastOfSrgb.value)}.`,
      caption: `Rescale each spoke by dividing the written chroma by its own sRGB limit. Every limit lands at 100%. The same ${out} colours cross that ring. Every colour past it shows a ratio above one. The largest share goes to ${sum.mostOfSrgb.family} at ${pct(sum.mostOfSrgb.value)}${
        stillLeads ? '' : `. Its smaller overshoot takes a larger share because its limit is lower than ${sum.furthest.family}’s`
      }.${level.length ? ` Rounding to one decimal puts ${listed(level)} level with it.` : ''} The centre is zero. The 100% line sits halfway between the 80% and 120% rings.` });
    const near = sum.nearestP3;
    const nearOnSrgb = twOfSrgb.values[all.findIndex(r => r.family === near.family)]!;
    say('p3-edge', {
      render: paintP3Edge,
      title: `None of the ${n} lie outside Display P3`,
      line: `${near.family}-${shade} uses ${pct(nearOnSrgb)} of sRGB’s limit and ${pct(near.value)} of P3’s.`,
      caption: `Keep the stylesheet exactly as it is and change the target display. Display P3 can make a wider range of colours. Its edge lies beyond sRGB’s on every spoke, from ${pct(sum.p3OfSrgb.lo.value)} of the sRGB limit at ${sum.p3OfSrgb.lo.family} to ${pct(sum.p3OfSrgb.hi.value)} at ${sum.p3OfSrgb.hi.family}. Even ${near.family}-${shade}, the closest to the new limit, has ${near.spare.toFixed(3)} chroma to spare.` });
    const lost = sum.lost;
    if (screen === 'srgb') {
      const pair = all.filter(r => r.family === 'lime' || r.family === 'cyan');
      const result = pair.map(r => r.outsideSrgb
        ? `${r.family} drops from ${r.C.toFixed(3)} to ${r.shown.toFixed(3)}`
        : `${r.family} stays at ${r.C.toFixed(3)}`).join(' and ');
      say('srgb-screen', {
        render: paintSrgbScreen,
        title: `On an sRGB screen, the ${out} land on its edge`,
        line: `Chroma drops to the edge; ${lost.family}-${shade} loses most, ${lost.from.toFixed(3)} to ${lost.to.toFixed(3)}.`,
        caption: `Back at the button, ${result}. This CSS method reduces chroma, then clips the RGB channels to the display’s range. Clipping shifts hue by up to ${sum.hueShift.value}° here. The largest loss is for ${lost.family}-${shade}, from ${lost.from.toFixed(3)} to ${lost.to.toFixed(3)}.\n\nCheck a colour against the display you’re targeting. If it falls outside, check the replacement too. A swatch on a wider screen can hide that second decision.` });
    }
    if (!(screen === 'srgb')) {
      say('p3-screen', {
        render: paintP3Screen,
        title: `On a Display P3 screen, all ${n} show as written`,
        line: `The 100% line is now the P3 edge; sRGB’s falls to ${pct(sum.srgbOfP3.lo.value)}–${pct(sum.srgbOfP3.hi.value)} of it.`,
        caption: `Back at the button, both lime and cyan fit as written. Even ${near.family}-${shade} goes from ${pct(nearOnSrgb)} of its sRGB limit to ${pct(near.value)} of its P3 limit. The denominator changed. The colour didn’t.\n\nAll ${n} colours fit this P3 model. That tells you the display’s range is sufficient. How closely a particular screen renders them also depends on its calibration.` });
    }

    const { scene: canvas, stage: s } = studio(this);
    const ink = s.look.ink;

    const column = async (texts: readonly string[], legend = curves) => {
      const { made } = sideLines(texts, SIDE[3], ink);
      await s.action({ add: made });
      const key = radarKey(d, legend, ink);
      await s.action({ add: new Group(...key.mobs), describe: key.describe });
    };

    // Prefer notes across the spoke. Measure the actual note, including the frame clamp.
    const onDot = async (family: string, text: string) => {
      const i = all.findIndex((r) => r.family === family);
      const dot = d.get(`dot:tw:${i}`).box()!,
        ring = d.get('ring:0').box()!;
      const dx = (dot[0] + dot[2]) / 2 - (ring[0] + ring[2]) / 2,
        dy = (dot[1] + dot[3]) / 2 - (ring[1] + ring[3]) / 2;
      const across: Side[] =
        Math.abs(dx) > Math.abs(dy)
          ? dy >= 0
            ? ['above', 'below']
            : ['below', 'above']
          : dx >= 0
            ? ['right', 'left']
            : ['left', 'right'];
      const along: Side[] =
        Math.abs(dx) > Math.abs(dy)
          ? dx >= 0
            ? ['left', 'right']
            : ['right', 'left']
          : dy >= 0
            ? ['below', 'above']
            : ['above', 'below'];
      const labelsAndDots = d.snapshot.parts.map((p) => p.id)
        .filter((id) => id.startsWith('axis-label:') || id.startsWith('tick') || id.startsWith('dot:'))
        .map((id) => d.get(id).box())
        .filter((b): b is Box => !!b);
      const notes = canvas.shown.notes ?? [];
      const taken = [...labelsAndDots, ...notes.map(note => d.notePicture(note.id, note.text, note).box()!)];
      const id = `dot:tw:${i}`;
      const overlap = (a: Box, b: Box) =>
        Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) *
        Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
      const sides = [...across, ...along];
      const best = sides.map(side => {
        const box = d.notePicture(id, text, { side }).box()!;
        return { side, cost: taken.reduce((sum, b) => sum + overlap(box, b), 0) };
      }).reduce((a, b) => b.cost < a.cost ? b : a);
      await s.action({ shown: { ...canvas.shown, notes: [...notes, { id, text, side: best.side }] }, runTime: 0.35 });
    };
    const srgbCurve = { id: 'srgb', label: 'sRGB edge', values: all.map((r) => r.srgb) } satisfies Curve;
    let curves: Curve[] = [srgbCurve, twCurve];
    let scale: Scale = CHROMA;
    let d: Diagram;
    let compare: (next: Curve[]) => Promise<void>;
    let edge100: number[];
    let srgb100: { values: number[]; id: "srgb"; label: string; };
    let shareCurves: { values: number[]; id: "srgb" | "tw" | "p3"; label: string; }[];
    let p3Curve: { id: "p3"; label: string; values: number[]; };

    async function paintSrgbEdge() {
      d = await s.action({ draw: s.show({ source: radar(all, curves, scale) }, { box: 'main', build: 'frame', runTime: 0.55 }) });
      await d.reveal(['curve:srgb']);
      await column(
        [
          'Distance from the centre: chroma, rings 0.05 apart.',
          `Each spoke keeps its own colour’s lightness and hue, so this is not one slice of the colour space.`,
          `The spokes are evenly spaced; the hue angles on them are not.`,
        ],
        [srgbCurve],
      );
      canvas.state.palette = all.map((r) => [r.family, r.L, r.C, r.h]);
      canvas.state.srgbEdge = srgbCurve.values;
    }

    async function paintPalette() {
      await s.action({ draw: d });
      await d.reveal(['curve:tw']);
      s.diagramView(d, (_st, shown) => shown);
      // Each comparison states the new curves once. The same IDs drive the edit and legend.
      compare = async (next: Curve[]) => {
        await s.action({ shown: {}, runTime: 0.35 });
        await s.action({ draw: d });
        const ops: Record<string, unknown>[] = [];
        if (scale !== SHARE) ops.push({ kind: 'set_config', ...SHARE });
        for (const curve of next) {
          const { id, label, values } = curve;
          const previous = curves.find(c => c.id === id);
          if (!previous) ops.push({ kind: 'add_curve', id, label, values });
          else {
            if (previous.values !== values) ops.push({ kind: 'set_curve_values', id, values });
            if (previous.label !== label) ops.push({ kind: 'set_curve_label', id, label });
          }
        }
        await s.liveDiagram(d, () => d.morph({ source: radar(all, next, SHARE) }, { ops }));
        scale = SHARE;
        curves = next;
      };
      await onDot(sum.furthest.family, `+${sum.furthest.value.toFixed(3)}`);
      await column([`Inside sRGB: ${listed(sum.insideSrgb)}.`]);
      canvas.state.outsideSrgb = sum.outsideSrgb;
      canvas.state.furthest = sum.furthest;

      // ------------------------------------------------------------------ share
      edge100 = all.map(() => 100);
      srgb100 = { ...srgbCurve, values: edge100 };
      shareCurves = [srgb100, twOfSrgb];
    }

    async function paintShare() {
      await compare(shareCurves);
      await onDot(sum.mostOfSrgb.family, pct(sum.mostOfSrgb.value));
      await onDot(sum.leastOfSrgb.family, pct(sum.leastOfSrgb.value));
      await column(['The 100% line is the sRGB edge.', 'Grid: 40, 80, 120 and 160% of the edge.']);
      canvas.state.ofSrgb = twOfSrgb.values;

      // ------------------------------------------------------------------ p3-edge
      p3Curve = { id: 'p3', label: 'Display P3 edge', values: all.map((r) => r.p3OfSrgb) } satisfies Curve;
    }

    async function paintP3Edge() {
      await compare([...shareCurves, p3Curve]);
      await onDot(near.family, pct(nearOnSrgb));
      await column(
        [
          `Outside P3: ${sum.outsideP3.length ? `${sum.outsideP3.length} of ${n}` : 'none'}.`,
          `${near.family}-${shade} reaches ${pct(near.value)} of the P3 edge, ${near.spare.toFixed(3)} chroma short of it.`,
        ],
      );
      canvas.state.outsideP3 = sum.outsideP3;
      canvas.state.nearestP3 = near;
      canvas.state.p3OfSrgb = p3Curve.values;
    }

    async function paintSrgbScreen() {
        // Overview.bs l.6014–6022: a colour outside the display's gamut must be converted to one inside;
        // l.6383–6466: the CSS gamut mapping algorithms aim at constant-lightness, constant-hue chroma
        // reduction in OKLCh and leave colours inside the gamut unchanged, and l.6423 lets implementations
        // choose binary search, EdgeSeeker or ray trace; l.6482–6609: the binary search returns the clipped
        // colour once clipping moves the colour tried by less than one JND (0.02, l.6518), so hue and
        // lightness move a little. The numbers here are binary search's, as color.js 0.7.1 also computes them.
        const mapped: Curve = { id: 'tw', label: `${tw} on sRGB`, values: all.map((r) => r.shownOfSrgb) };

        await compare([srgb100, mapped, p3Curve]);
        await onDot(lost.family, `−${lost.value.toFixed(3)}`);
        await column(
          [
            `${out} of ${n} lowered; hue moves up to ${sum.hueShift.value}°.`,
            `${lost.family}-${shade}: chroma ${lost.from.toFixed(3)} to ${lost.to.toFixed(3)}.`,
            'Each lowered colour is measured against the edge at its new lightness and hue.',
            'CSS Color 4 also allows two other methods, EdgeSeeker and ray trace; these numbers are binary search’s.',
          ],
        );
        canvas.state.shown = all.map((r) => [r.family, r.shown, r.hueShift, r.shownOfSrgb]);
    }

    async function paintP3Screen() {
        canvas.state.srgbOfP3 = all.map((r) => r.srgbOfP3);
        canvas.state.ofP3 = all.map((r) => r.ofP3);
        await compare([
          { ...srgbCurve, values: canvas.state.srgbOfP3 },
          { ...twCurve, values: canvas.state.ofP3 },
          { ...p3Curve, values: edge100 },
        ]);
        await onDot(near.family, pct(near.value));
        if (sum.leastOfP3.family !== near.family) await onDot(sum.leastOfP3.family, pct(sum.leastOfP3.value));
        await column(
          [
            'The 100% line is now the Display P3 edge.',
            'Each spoke is now a percentage of the P3 edge at that colour’s lightness and hue.',
          ],
        );
    }
  },
});
