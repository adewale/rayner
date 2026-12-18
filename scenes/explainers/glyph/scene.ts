import { frames as readerFrames, ruler, pairLines, NAME, measure, measuredRows, advanceCells, letterRow, letterTargets } from './picture.ts';
import { Create, FadeIn, Transform, keyed } from '../../../src/index.ts';
import type { MatchSummary, FontName } from '../../../src/index.ts';
import { studio } from '../../../explain/testing.ts';
import { explain, setting } from '../../../explain/index.ts';
import { card, callout } from '../../../explain/drawing.ts';
import { listed } from '../lib/format.ts';
import { field } from '../lib/field.ts';

const SMALL = 0.6; // the smaller copy in the letterforms step
const STYLE = 'pen-and-ink';
// This explainer has no model of its own: every width and outline is the engine's, from the shaped runs of the
// bundled Inter and JetBrains Mono files, never estimated character widths. The phrase has fifteen characters
// but fourteen drawn glyphs, since the space has no outline. The shape-match result holds for this phrase and
// these font files, not for any two fonts; the matcher removes translation and uniform scale, not differences
// in the paths themselves.
/** The measuring model: each group's share of the difference, and later how many glyphs paired by shape. */
type GlyphState = {
  font: FontName;
  width: number;
  glyphs: number;
  gains: Record<string, number>;
  shapePairs?: { sameFont: number; otherFont: number };
};

export default explain({
  meta: {
    sources: ['https://github.com/ivarvong/lantern/blob/2c7bad5/src/text.ts'],
    claims: [
      {
        says: 'Inter gives each l and i only 0.218',
        test: 'model.test.ts: Inter gives l and i its narrowest advance',
      },
      {
        says: 'Only the H is wider in Inter',
        test: 'model.test.ts: only the H is wider than JetBrains Mono’s cell',
      },
      { says: 'Every glyph pairs with its 60% copy; with the other font, none do', shown: true as const },
    ],
  },
  settings: [setting('font', 'Embedded font', [['sans', NAME.sans], ['mono', NAME.mono]])],
  style: STYLE, headingSize: 0.6,
  model: (options): GlyphState | { font: FontName } => ({ font: options.font }),
  shown: {} as { lit?: string },
  narrative(say) {
    const font = this.state.font;
    const { ink, emphasis: hot, soft } = this.drawing.look;
    const runs = { sans: measure('sans'), mono: measure('mono') };
    const { sans, mono } = runs;
    const [widthFrame, shapeFrame] = readerFrames(font, runs);
    const { other } = widthFrame.example;
    const mine = runs[font], theirs = runs[other];
    const wideAt = sans.advances.indexOf(Math.max(...sans.advances));
    // Where the difference comes from, character by character: JetBrains Mono's advance minus Inter's.
    const gains = mono.advances.map((a, i) => a - sans.advances[i]!);
    const narrowest = Math.min(...sans.advances);
    const stems: number[] = [], narrow: number[] = [], wider: number[] = [], rest: number[] = [];
    for (const [i, gain] of gains.entries()) {
      if (Math.abs(sans.advances[i]! - narrowest) < 1e-6) stems.push(i);
      else if (gain > 0.2) narrow.push(i);
      else if (gain < 0) wider.push(i);
      else rest.push(i);
    }
    const sum = (is: number[]) => is.reduce((n, i) => n + gains[i]!, 0);
    const spoken = (c: string) => (c === ' ' ? 'space' : c === ',' ? 'comma' : c);
    const letters = (is: number[]) => is.map(i => spoken(sans.chars[i]!));
    const named = (is: number[]) => letters(is).join(', ');
    const stemNames = listed([...new Set(letters(stems))]);
    // 1. The puzzle: the same words at the same size, two widths.
    const candidates = ['l', ' ', 'H'];
    const savings = candidates.map(c => gains[sans.chars.indexOf(c)]!);
    const { id: widthId, ...width } = widthFrame;
    say(widthId, {
      ...width,
      kind: 'short',
      predict: {
        prompt: 'Replace one Mono advance with its Inter value. Which saves the most space?',
        options: ['One lowercase l', 'The space', 'The capital H'],
        answer: savings.indexOf(Math.max(...savings)),
      },
    });

    // 2. The answer: each glyph advances the pen by its own width, and each font sets those widths.
    const wide = Math.max(mine.width, theirs.width);
    const { measured, compare, advance } = measuredRows(font, other, wide, ink, soft);
    const total = advance.mono - advance.sans;
    say('measure', {
      render: paintMeasure,
      kind: 'short',
      title: `Where the saved room comes from`,
      line: `Boxed in both rows: Inter’s narrowest letters, ${named(stems)}, and its widest, ${sans.chars[wideAt]}.`,
      caption: `JetBrains Mono gives all ${mono.advances.length} characters ${mono.advances[0]!.toFixed(3)}, so its line is ${mono.advances.length} × ${mono.advances[0]!.toFixed(3)} = ${advance.mono.toFixed(2)}. Inter gives each ${stemNames} only ${narrowest.toFixed(3)}. Switching one l saves ${savings[0]!.toFixed(3)}, even more than switching the space (${savings[1]!.toFixed(3)}).\n\nCount the three l’s and the i. Those four letters save ${sum(stems).toFixed(2)} units. The comma, space and t save another ${sum(narrow).toFixed(2)}. Only the ${listed(letters(wider))} is wider in Inter, so it gives ${(-sum(wider)).toFixed(2)} back. Include the remaining letters and the net saving is ${total.toFixed(2)}.\n\nWidth is the sum of the glyphs’ advances, and each font sets its own.`,
    });

    const { id: shapeId, ...shape } = shapeFrame;
    say(shapeId, {
      ...shape, render: paintShape, kind: 'detail' });
    say('letterforms', {
      render: paintLetterforms,
      kind: 'detail',
      title: `Fifteen characters, ${measured.children.length} ink outlines`,
      line: `Every glyph pairs with its ${SMALL * 100}% copy; with the other font, none do.`,
      caption: `To compare shapes, Rayner centres each outline and scales it to a common size. Shrink the whole label to ${SMALL * 100}% and all ${measured.children.length} outlines still match their originals. Switch between these two fonts and none match exactly. You can still read the same words.\n\nNow type a second space in JetBrains Mono. You add ${mono.advances[0]!.toFixed(3)} units to the width and no outline at all. To decide whether the label fits, count the distance the pen travels. To compare what a reader sees, you need to know what the pen draws along the way.`,
    });

    const { scene: canvas, stage: s } = studio(this);
    const signed = (x: number) => `${x < 0 ? '−' : '+'}${Math.abs(x).toFixed(3)}`;
    const units = (f: FontName) => `${advance[f].toFixed(4)} units · ${NAME[f]}`;
    const mineRule = ruler(measured, mine.stops, units(font), hot);
    const theirRule = ruler(compare, theirs.stops, units(other), soft);
    let measuring: { font: FontName; width: number; glyphs: number; gains: { [k: string]: number; }; };

    async function paintMeasure() {
      await s.action({ draw: measured, runTime: 0.5 });
      // Reading order is words, then both ruler labels. Keep them together before their staggered entrances.
      s.keep(compare, mineRule, theirRule);
      const drawRule = { runTime: 0.9, lagRatio: 0 };
      await canvas.play(new Create(mineRule, drawRule));
      await canvas.play(new FadeIn(compare, { runTime: 0.5 }), new Create(theirRule, drawRule));
      // Inter's widest letter and all its narrowest ones, boxed by their advance cells in both rows.
      const cells = advanceCells(
        [
          [measured, mine, hot],
          [compare, theirs, soft],
        ],
        [wideAt, ...stems],
      );
      s.keep(cells, {
        describe: `Boxes around ${NAME.sans}’s widest letter, “${sans.chars[wideAt]}”, and its narrowest, ${stems.map((i) => `“${sans.chars[i]}”`).join(', ')}, in both rows`,
      });
      await canvas.play(new Create(cells, { runTime: 0.8, lagRatio: 0 }));
      // The opening's question answered: the difference, JetBrains Mono minus Inter, by groups of characters.
      const groups: [string, number[]][] = [
        [named(stems), stems],
        [named(narrow), narrow],
        [named(wider), wider],
        [`the other ${rest.length}`, rest],
      ];
      // The measuring model; the outline step's short picture has a model of its own, after which this one resumes.
      measuring = {
        font,
        width: advance[font],
        glyphs: measured.children.length,
        gains: Object.fromEntries(groups.map(([name, is]) => [name, +sum(is).toFixed(3)])),
      };
      // The card is a view: the gains by group are the model's (this.state), and the group it lights is
      // how the step shows them (this.shown).
      canvas.state = { ...measuring };
      canvas.shown.lit = named(stems);
      await s.action({ add: (st, drawing, sh) =>
        card(drawing, Object.entries(field(st, 'gains')).map(([name, gain]) => [name, signed(gain)]), {
          at: [-4.6, -4.25, 4.6, -1.3],
          title: `${NAME.mono} − ${NAME.sans}: +${total.toFixed(2)} units`,
          lit: sh.lit == null ? null : { row: sh.lit },
          key: 'gains',
        }), runTime: 0.35 });
    }

    async function paintShape() {
      // The close-up replaces the gains card, including its row highlight.
      delete canvas.shown.lit;

    }

    async function paintLetterforms() {
      const row = letterRow(font, wide, ink);
      await s.action({ draw: row, runTime: 0.5 });
      const blank = keyed(advanceCells([[row, mine, hot]], [mine.chars.indexOf(' ')]), 'space-advance');
      await s.action({ add: blank, describe: 'The outlined space advances the pen without drawing any ink' });
      const { smaller, across } = letterTargets(row, font, other, SMALL, wide, ink, hot);
      s.keep(smaller, across);
      // Each morph starts from a copy, so the original row stays to compare against.
      const first = row.copy(),
        second = row.copy();
      const index = new Map(first.children.map((g, i) => [g, i]));
      const toSmaller = new Transform(first, smaller, { match: 'shapes', runTime: 1.4 });
      await canvas.play(toSmaller);
      const sameFont = toSmaller.summary()!;
      const links = s.keep(
        pairLines(toSmaller.pairs, (g) => row.children[index.get(g)!]!, soft),
        {
          describe: `Lines join each of the ${sameFont.matched} ink outlines of the top row to its smaller copy; nothing joins the ${NAME[other]} row`,
        },
      );
      await canvas.play(new Create(links, { runTime: 0.6, lagRatio: 0 }));
      const toOther = new Transform(second, across, { match: 'shapes', runTime: 1.4 });
      await canvas.play(toOther);
      const otherFont = toOther.summary()!;
      const paired = (m: MatchSummary) => `${m.matched} of ${m.matched + m.morphed + m.removed} ink outlines pair`;
      // Each row says how many of its glyphs found a partner, at its right end.
      for (const [target, summary, color] of [[smaller, sameFont, soft], [across, otherFont, hot]] as const) {
        const note = callout(s.drawing, target, paired(summary), { side: 'right', gap: 0.35, color, size: 0.26 });
        await canvas.play(new Create(s.keep(note), { runTime: 0.6, lagRatio: 0.15 }));
      }
      canvas.state = { ...measuring, shapePairs: { sameFont: sameFont.matched, otherFont: otherFont.matched } };
    }
  },
});
