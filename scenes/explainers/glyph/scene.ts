import { frames as readerFrames, ruler, pairLines, NAME, measure, measuredRows, advanceCells, letterRow, letterTargets } from './picture.ts';
import { Scene, Create, FadeIn, Transform } from '../../../src/index.ts';
import type { MatchSummary, FontName } from '../../../src/index.ts';
import { stage, setting, settingsOf } from '../../../explain/index.ts';
import type { ExplainerMeta } from '../../../explain/index.ts';
import { card, callout } from '../../../explain/drawing.ts';
import { listed, numberWord } from '../lib/format.ts';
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

export default class GlyphExplainer extends Scene {
  override state: GlyphState | { font: FontName } = { font: settingsOf(this, GlyphExplainer).font };
  override shown: { lit?: string } = {};

  static meta = {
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
  } satisfies ExplainerMeta;
  static settings = [setting('font', 'Embedded font', [['sans', NAME.sans], ['mono', NAME.mono]])];
  override async construct() {
    const font = this.state.font,
      s = stage(this, { style: STYLE, headingSize: 0.6 }),
      ink = s.look.ink,
      hot = s.look.emphasis,
      soft = s.look.soft;
    const runs = { sans: measure('sans'), mono: measure('mono') };
    const { sans, mono } = runs;
    const [widthFrame, shapeFrame] = readerFrames(font, runs);
    const { other } = widthFrame.state;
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
    const signed = (x: number) => `${x < 0 ? '−' : '+'}${Math.abs(x).toFixed(3)}`;

    // 1. The puzzle: the same words at the same size, two widths.
    await s.steps([{
      ...widthFrame,
      predict: {
        prompt: 'Which changes the line width more when we switch fonts?',
        options: [`The ${numberWord(stems.length)} ${stemNames} letters together`, `The capital ${sans.chars[wideAt]}`],
        answer: Math.abs(sum(stems)) > Math.abs(gains[wideAt]!) ? 0 : 1,
      },
    }], { kind: 'short' });

    // 2. The answer: each glyph advances the pen by its own width, and each font sets those widths.
    const wide = Math.max(mine.width, theirs.width);
    const { measured, compare, advance } = measuredRows(font, other, wide, ink, soft);
    const total = advance.mono - advance.sans;
    await this.step('measure', {
      title: 'Each glyph moves the pen on by its own advance',
      line: `Boxed in both rows: Inter’s narrowest letters, ${named(stems)}, and its widest, ${sans.chars[wideAt]}.`,
      caption: `Width is the sum of the glyphs’ advances, and each font sets its own; the gap between two ticks is one advance. JetBrains Mono gives all ${mono.advances.length} characters ${mono.advances[0]!.toFixed(3)}, so its line is ${mono.advances.length} × ${mono.advances[0]!.toFixed(3)} = ${advance.mono.toFixed(2)}. Inter gives each ${stemNames} only ${narrowest.toFixed(3)}: those ${stems.length} letters supply ${sum(stems).toFixed(2)} of the ${total.toFixed(2)}-unit difference, and the ${listed(letters(narrow))} ${sum(narrow).toFixed(2)}${narrow.some((i) => sans.chars[i] === ' ') ? ', the space without drawing any ink' : ''}. Only the ${listed(letters(wider))} is wider in Inter, giving back ${Math.abs(sum(wider)).toFixed(2)}.`,
    });
    await s.clear();
    const units = (f: FontName) => `${advance[f].toFixed(4)} units · ${NAME[f]}`;
    const mineRule = ruler(measured, mine.stops, units(font), hot);
    const theirRule = ruler(compare, theirs.stops, units(other), soft);
    await s.enter(measured, { runTime: 0.5 });
    // Reading order is words, then both ruler labels. Keep them together before their staggered entrances.
    s.keep(compare, mineRule, theirRule);
    const drawRule = { runTime: 0.9, lagRatio: 0 };
    await this.play(new Create(mineRule, drawRule));
    await this.play(new FadeIn(compare, { runTime: 0.5 }), new Create(theirRule, drawRule));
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
    await this.play(new Create(cells, { runTime: 0.8, lagRatio: 0 }));
    // The opening's question answered: the difference, JetBrains Mono minus Inter, by groups of characters.
    const groups: [string, number[]][] = [
      [named(stems), stems],
      [named(narrow), narrow],
      [named(wider), wider],
      [`the other ${rest.length}`, rest],
    ];
    // The measuring model; the outline step's short picture has a model of its own, after which this one resumes.
    const measuring = {
      font,
      width: advance[font],
      glyphs: measured.children.length,
      gains: Object.fromEntries(groups.map(([name, is]) => [name, +sum(is).toFixed(3)])),
    };
    // The card is a view: the gains by group are the model's (this.state), and the group it lights is
    // how the step shows them (this.shown).
    this.state = { ...measuring };
    this.shown.lit = named(stems);
    await s.enter(s.view((st, sh, drawing) =>
      card(drawing, Object.entries(field(st, 'gains')).map(([name, gain]) => [name, signed(gain)]), {
        at: [-4.6, -4.25, 4.6, -1.3],
        title: `${NAME.mono} − ${NAME.sans}: +${total.toFixed(2)} units`,
        lit: sh.lit == null ? null : { row: sh.lit },
        key: 'gains',
      })), { runTime: 0.35 });

    // 3. The same letter, two outlines: the prediction.
    await s.steps([shapeFrame], { kind: 'short' });

    // 4. The answer to it: no glyph pairs across the fonts.
    await this.step('letterforms', {
      title: `Answer: across the two fonts, none of the ${measured.children.length} glyphs pair`,
      line: `Every glyph pairs with its ${SMALL * 100}% copy; with the other font, none do.`,
      caption: `Rayner’s own shape matcher compares outlines after removing position and size. The ${SMALL * 100}% copy keeps those paths, so all ${measured.children.length} of its glyphs pair with the originals; the space has no outline to pair. In this phrase the other font changes the paths: none pairs across the fonts. A character name identifies a letter, not a particular outline.`,
    });
    await s.clear();
    // The card has gone, and the row it lit with it.
    delete this.shown.lit;
    const row = letterRow(font, wide, ink);
    await s.enter(row, { runTime: 0.5 });
    const { smaller, across } = letterTargets(row, font, other, SMALL, wide, ink, hot);
    s.keep(smaller, across);
    // Each morph starts from a copy, so the original row stays to compare against.
    const first = row.copy(),
      second = row.copy();
    const index = new Map(first.children.map((g, i) => [g, i]));
    const toSmaller = new Transform(first, smaller, { match: 'shapes', runTime: 1.4 });
    await this.play(toSmaller);
    const sameFont = toSmaller.summary()!;
    const links = s.keep(
      pairLines(toSmaller.pairs, (g) => row.children[index.get(g)!]!, soft),
      {
        describe: `Lines join each of the ${sameFont.matched} glyphs of the top row to its smaller copy; nothing joins the ${NAME[other]} row`,
      },
    );
    await this.play(new Create(links, { runTime: 0.6, lagRatio: 0 }));
    const toOther = new Transform(second, across, { match: 'shapes', runTime: 1.4 });
    await this.play(toOther);
    const otherFont = toOther.summary()!;
    const paired = (m: MatchSummary) => `${m.matched} of ${m.matched + m.morphed + m.removed} paired`;
    // Each row says how many of its glyphs found a partner, at its right end.
    for (const [target, summary, color] of [[smaller, sameFont, soft], [across, otherFont, hot]] as const) {
      const note = callout(s.drawing, target, paired(summary), { side: 'right', gap: 0.35, color, size: 0.26 });
      await this.play(new Create(s.keep(note), { runTime: 0.6, lagRatio: 0.15 }));
    }
    this.state = { ...measuring, shapePairs: { sameFont: sameFont.matched, otherFont: otherFont.matched } };
  }
}
