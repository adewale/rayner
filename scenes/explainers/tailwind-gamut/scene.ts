import { frames as readerFrames, radar, sideLines, radarKey, CHROMA, SHARE, SIDE } from './picture.ts';
import type { Curve } from './picture.ts';
import { Scene, Group } from '../../../src/index.ts';
import type { Box } from '../../../src/index.ts';
import { stage, setting, settingsOf } from '../../../explain/index.ts';
import type { DiagramPicture, Side, ExplainerMeta } from '../../../explain/index.ts';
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

export default class TailwindGamutExplainer extends Scene {
  override state: GamutState = {};
  override shown: DiagramPicture = {};

  static meta = {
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
  } satisfies ExplainerMeta;
  static settings = [
    setting('shade', 'Shade', SHADES, '500'),
    setting('screen', 'Screen', [['srgb', 'sRGB'], ['p3', 'Display P3']]),
  ] as const;

  override async construct() {
    const { shade, screen } = settingsOf(this, TailwindGamutExplainer);
    const sum = summarize(shade), all = sum.rows;
    const s = stage(this, { style: STYLE, headingSize: 0.6 });
    const ink = s.look.ink;
    const n = sum.count,
      out = sum.outsideSrgb.length;
    const tw = `Tailwind ${shade}`;

    const column = async (texts: readonly string[], legend = curves) => {
      const { made } = sideLines(texts, SIDE[3], ink);
      await s.enter(...made);
      const key = radarKey(d, legend, ink);
      await s.enter(new Group(...key.mobs), { describe: key.describe });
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
      const words = d.snapshot.parts.map((p) => p.id)
        .filter((id) => id.startsWith('axis-label:') || id.startsWith('tick'))
        .map((id) => d.get(id).box())
        .filter((b): b is Box => !!b);
      const notes = this.shown.notes ?? [];
      const taken = [...words, ...notes.map(note => d.notePicture(note.id, note.text, note).box()!)];
      const id = `dot:tw:${i}`;
      const overlap = (a: Box, b: Box) =>
        Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) *
        Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
      const sides = [...across, ...along];
      const best = sides.map(side => {
        const box = d.notePicture(id, text, { side }).box()!;
        return { side, cost: taken.reduce((sum, b) => sum + overlap(box, b), 0) };
      }).reduce((a, b) => b.cost < a.cost ? b : a);
      await s.change({ shown: { ...this.shown, notes: [...notes, { id, text, side: best.side }] }, runTime: 0.35 });
    };

    // ------------------------------------------------------------------ the opening
    // theme.css l.10–320: 26 families of 11 shades, 286 lines, each oklch(L% C h); only black and white
    // (l.322–323) are hex. The 17 coloured families come first (l.10–212), then nine greys. Blog l.358–360: "We've upgraded the entire default
    // color palette from rgb to oklch, taking advantage of the wider gamut to make the colors more vivid in
    // places where we were previously limited by the sRGB color space."
    await readerFrames(s, sum, screen, { kind: 'short' });
    // Colours that round to the leader's share: the radar draws them at the same radius.
    const level = all.filter((r) => r.family !== sum.mostOfSrgb.family && r.ofSrgb === sum.mostOfSrgb.value).map((r) => r.family);

    // ------------------------------------------------------------------ srgb-edge
    const srgbCurve = { id: 'srgb', label: 'sRGB edge', values: all.map((r) => r.srgb) } satisfies Curve;
    const twCurve: Curve = { id: 'tw', label: tw, values: all.map((r) => r.C) };
    const gap = sum.hueGap;
    await this.step('srgb-edge', {
      title: 'An sRGB screen’s edge sits at a different chroma for each colour',
      line: 'The outline is the most chroma sRGB can show on each spoke.',
      caption: `Each spoke is one of Tailwind’s ${n} coloured families at shade ${shade}, labelled with its hue. The outline marks the most chroma an sRGB screen can show at that colour’s own lightness and hue, its sRGB edge. A single chroma cutoff would not work: the limit depends on lightness and hue together. The spokes are evenly spaced; the hues are not: ${gap.lo.from} to ${gap.lo.to} is ${gap.lo.value}°, ${gap.hi.from} to ${gap.hi.to} ${gap.hi.value}°.`,
    });
    await s.clear();
    let curves: Curve[] = [srgbCurve, twCurve], scale = CHROMA;
    const d = await s.show({ source: radar(all, curves, scale) }, { box: 'main', build: 'frame', runTime: 0.55 });
    await d.reveal(['curve:srgb']);
    await column(
      [
        'Distance from the centre: chroma, rings 0.05 apart.',
        `Each spoke keeps its own colour’s lightness and hue, so this is not one slice of the colour space.`,
        `The spokes are evenly spaced; the hue angles on them are not.`,
      ],
      [srgbCurve],
    );
    this.state.palette = all.map((r) => [r.family, r.L, r.C, r.h]);
    this.state.srgbEdge = srgbCurve.values;

    // ------------------------------------------------------------------ palette
    const stillLeads = sum.mostOfSrgb.family === sum.furthest.family;
    await this.step('palette', {
      title: `${out} of the ${n} ${shade} shades lie outside sRGB`,
      line: 'Keep the palette fixed. Change how you measure the overshoot.',
      predict: {
        prompt: `Will ${sum.furthest.family} still lead as a percentage of its own sRGB limit?`,
        options: ['Yes', 'No'],
        answer: stillLeads ? 'Yes' : 'No',
      },
      caption: `Most of these colours lie outside sRGB, so an sRGB screen shows them less vivid than written. Tailwind’s own chroma for each colour is drawn over the edge: ${out} of ${n} lie outside, and only ${listed(sum.insideSrgb)} fit. In raw chroma, ${sum.furthest.family}-${shade} overshoots most, by ${sum.furthest.value.toFixed(3)}. Each spoke has its own limit, so a smaller overshoot can take up a larger share.`,
    });
    await s.clearOverlays();
    await d.reveal(['curve:tw']);
    s.diagramView(d, (_st, shown) => shown);
    // Each comparison states the new curves once. The same IDs drive the edit and legend.
    const compare = async (next: Curve[]) => {
      await s.change({ shown: {}, runTime: 0.35 });
      await s.clearOverlays();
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
    this.state.outsideSrgb = sum.outsideSrgb;
    this.state.furthest = sum.furthest;

    // ------------------------------------------------------------------ share
    const edge100 = all.map(() => 100);
    const srgb100 = { ...srgbCurve, values: edge100 };
    const twOfSrgb = { ...twCurve, values: all.map((r) => r.ofSrgb) };
    const shareCurves = [srgb100, twOfSrgb];
    await this.step('share', {
      title: `${stillLeads ? 'Yes' : 'No'}. As a share of its edge, ${sum.mostOfSrgb.family}-${shade} reaches ${pct(sum.mostOfSrgb.value)}`,
      line: `The edge is now the 100 ring; ${sum.leastOfSrgb.family} has most room, at ${pct(sum.leastOfSrgb.value)}.`,
      caption: `Divide each colour’s chroma by its own sRGB limit. At 100% it just fits. The same ${out} colours cross that ring. Every colour past it shows an overshoot. ${sum.mostOfSrgb.family} goes furthest, to ${pct(sum.mostOfSrgb.value)}${
        stillLeads ? '' : `. Its smaller overshoot takes a larger share because its limit is lower than ${sum.furthest.family}’s`
      }.${level.length ? ` ${listed(level)} ${level.length === 1 ? 'is' : 'are'} level with it to one decimal.` : ''} ${sum.leastOfSrgb.family} has the most room, at ${pct(sum.leastOfSrgb.value)}. The centre is 50%, and the rings are 25 points apart.`,
    });
    await compare(shareCurves);
    await onDot(sum.mostOfSrgb.family, pct(sum.mostOfSrgb.value));
    await onDot(sum.leastOfSrgb.family, pct(sum.leastOfSrgb.value));
    await column(['Ring 100 is the sRGB edge.', 'Rings: 75, 100, 125 and 150% of the edge.']);
    this.state.ofSrgb = twOfSrgb.values;

    // ------------------------------------------------------------------ p3-edge
    const p3Curve = { id: 'p3', label: 'Display P3 edge', values: all.map((r) => r.p3OfSrgb) } satisfies Curve;
    const near = sum.nearestP3;
    const nearOnSrgb = twOfSrgb.values[all.findIndex(r => r.family === near.family)]!;
    await this.step('p3-edge', {
      title: `None of the ${n} lie outside Display P3`,
      line: `${near.family}-${shade} uses ${pct(nearOnSrgb)} of sRGB’s limit and ${pct(near.value)} of P3’s.`,
      caption: `Ring 100 still marks sRGB. The Display P3 edge lies beyond sRGB’s on every spoke, from ${pct(sum.p3OfSrgb.lo.value)} at ${sum.p3OfSrgb.lo.family} to ${pct(sum.p3OfSrgb.hi.value)} at ${sum.p3OfSrgb.hi.family}. All ${n} colours fit inside it. The closest is ${near.family}-${shade}, at ${pct(near.value)} of the P3 edge, ${near.spare.toFixed(3)} chroma short of it.`,
    });
    await compare([...shareCurves, p3Curve]);
    await onDot(near.family, pct(nearOnSrgb));
    await column(
      [
        `Outside P3: ${sum.outsideP3.length ? `${sum.outsideP3.length} of ${n}` : 'none'}.`,
        `${near.family}-${shade} reaches ${pct(near.value)} of the P3 edge, ${near.spare.toFixed(3)} chroma short of it.`,
      ],
    );
    this.state.outsideP3 = sum.outsideP3;
    this.state.nearestP3 = near;
    this.state.p3OfSrgb = p3Curve.values;

    // ------------------------------------------------------------------ screen
    if (screen === 'srgb') {
      // Overview.bs l.6014–6022: a colour outside the display's gamut must be converted to one inside;
      // l.6383–6466: the CSS gamut mapping algorithms aim at constant-lightness, constant-hue chroma
      // reduction in OKLCh and leave colours inside the gamut unchanged, and l.6423 lets implementations
      // choose binary search, EdgeSeeker or ray trace; l.6482–6609: the binary search returns the clipped
      // colour once clipping moves the colour tried by less than one JND (0.02, l.6518), so hue and
      // lightness move a little. The numbers here are binary search's, as color.js 0.7.1 also computes them.
      const mapped: Curve = { id: 'tw', label: `${tw} on sRGB`, values: all.map((r) => r.shownOfSrgb) };
      const lost = sum.lost;
      await this.step('srgb-screen', {
        title: `On an sRGB screen, the ${out} land on its edge`,
        line: `Chroma drops to the edge; ${lost.family}-${shade} loses most, ${lost.from.toFixed(3)} to ${lost.to.toFixed(3)}.`,
        caption: `The authored colours stayed fixed. In this model, binary search lowers chroma at fixed lightness and hue, then clips. Hue moves by up to ${sum.hueShift.value}°. These numbers describe the mapping, not a measurement of your screen. ${lost.family}-${shade} loses most chroma: ${lost.from.toFixed(3)} to ${lost.to.toFixed(3)}.`,
      });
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
      this.state.shown = all.map((r) => [r.family, r.shown, r.hueShift, r.shownOfSrgb]);
    } else {
      // Overview.bs l.6439–6440: the CSS gamut mapping algorithms "implement a relative colorimetric intent,
      // thus colors inside the destination gamut are unchanged".
      await this.step('p3-screen', {
        title: `On a Display P3 screen, all ${n} show as written`,
        line: `Ring 100 is now the P3 edge; sRGB’s falls to ${pct(sum.srgbOfP3.lo.value)}–${pct(sum.srgbOfP3.hi.value)} of it.`,
        caption: `Ring 100 marks Display P3. The dot for ${near.family} moves from ${pct(nearOnSrgb)} of sRGB to ${pct(near.value)} of P3 because the scale changes. All ${n} colours fit without changing any Tailwind value. This models the P3 gamut and cannot establish how your display is calibrated. The sRGB edge falls to ${pct(sum.srgbOfP3.lo.value)}–${pct(sum.srgbOfP3.hi.value)} of P3’s.`,
      });
      this.state.srgbOfP3 = all.map((r) => r.srgbOfP3);
      this.state.ofP3 = all.map((r) => r.ofP3);
      await compare([
        { ...srgbCurve, values: this.state.srgbOfP3 },
        { ...twCurve, values: this.state.ofP3 },
        { ...p3Curve, values: edge100 },
      ]);
      await onDot(near.family, pct(near.value));
      if (sum.leastOfP3.family !== near.family) await onDot(sum.leastOfP3.family, pct(sum.leastOfP3.value));
      await column(
        [
          'Ring 100 is now the Display P3 edge.',
          'Each spoke is now a percentage of the P3 edge at that colour’s lightness and hue.',
        ],
      );
    }
  }
}
