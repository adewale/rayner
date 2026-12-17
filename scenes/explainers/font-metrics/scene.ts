import { Text, keyed } from '../../../src/index.ts';
import { illustrate } from '../lib/production.ts';
import { explain, setting, having } from '../../../explain/index.ts';
import { drawContext, label } from '../../../explain/drawing.ts';
import { SAMPLE, GAP, SIZE, CUTS, phrase, drawLayout, drawAdvance, drawRulers, drawCuts } from './picture.ts';
import type { CutsState } from './picture.ts';

// This page tests one phrase, three EB Garamond cuts (Regular, Bold and Italic outlines, captured and
// bundled) and two diagram labels; it does not compare other fonts. The diagram deliberately compares
// natural EB Garamond measurements with recorded Inter estimates, so its stretch factors describe these two
// labels, not a general conversion between the fonts.
const WORDS = [['A', 'Ink'], ['B', 'Paper']] as const;
const DIAGRAM = 'graph LR\n' + WORDS.map(([id, text]) => `${id}[${JSON.stringify(text)}]`).join(' --> ');

/** The cuts' advances, and each diagram word's stretch once the layout is measured. */
type FontState = CutsState & { stretch?: Record<string, number> };

export default explain({
  meta: {
    sources: ['https://github.com/googlefonts/ebgaramond'],
    textContext: 'explicit' as const,
    lettering: { faces: { sans: 'eb-garamond' }, styles: ['bold', 'italic'] as const },
    // The opening's line speaks of its own two drawn rows: same words, size and gap, two measurements.
    claims: [
      { says: 'only the measurement changes', shown: true as const },
      {
        says: 'Every Garamond glyph here advances less than',
        test: 'scene.test.ts: every Garamond glyph in the phrase advances less than a JetBrains Mono cell',
      },
    ],
  },
  settings: [
    setting('widths', 'Diagram widths', [['natural', 'Measured in EB Garamond'], ['recorded', 'Inter estimates']]),
  ],
  headingSize: 0.6, style: 'pen-and-ink',
  model: (): FontState | { phase: 'unmeasured' } => ({ phase: 'unmeasured' }),
  narrative(say, options) {
    const widths = options.widths;
    const drawing = this.drawing;
    const regular = phrase(drawing);
    const run = regular.shapeRun(SAMPLE, SIZE);
    const spaces = run.glyphs.filter((g) => SAMPLE[g.cluster] === ' ');
    // Measure the reference in embedded JetBrains Mono, independently of the page's Garamond lettering.
    const reference = drawContext({ palette: drawing.palette });
    const mono = label(reference, SAMPLE, { mono: true, size: SIZE });
    const monoRun = mono.shapeRun(SAMPLE, SIZE);
    const stopsOf = (r: typeof run) => [...r.glyphs.map((g) => g.x), r.glyphs.at(-1)!.x + r.glyphs.at(-1)!.ax];
    // Each step's picture is drawn from the measurements its state records, and check redraws it from them.
    // 1. The failure: the marker goes where the measured width ends, and the wrong face is measured.
    const layout = { layout: { wrong: mono.advance(), actual: regular.advance() } };
    // 2. The answer: a phrase's width is the sum of its glyphs' advances, which belong to the face. The
    // lower row of the opening again, at its size: the ruler's total is the 4.41 the marker used. `pen`:
    // where each glyph starts, and each space's start and advance, which the ticks and dashed cells mark.
    const advance = {
      ...layout,
      advance: layout.layout.actual,
      pen: { starts: run.glyphs.map((g) => g.x), spaces: spaces.map((g) => ({ x: g.x, advance: g.ax })) },
    };
    // 3. The opening's upper row again, with both measurements under it, pen stop by pen stop: the marker's
    // position came from JetBrains Mono's advances, which belong to glyphs that were never drawn.
    const drawnStops = stopsOf(run),
      measuredStops = stopsOf(monoRun);
    const rulers = {
      ...advance,
      rulers: {
        drawn: drawnStops,
        measured: measuredStops,
        markers: { drawn: drawnStops.at(-1)! + GAP, measured: measuredStops.at(-1)! + GAP },
      },
    };
    const { wrong, actual } = layout.layout;
    const measuredEnd = rulers.rulers.measured.at(-1)!,
      drawnEnd = rulers.rulers.drawn.at(-1)!;
    const endOfInk = SAMPLE.indexOf(' ');
    const inkError = measuredStops[endOfInk]! - drawnStops[endOfInk]!;
    const correction = measuredEnd - drawnEnd;
    say('layout', {
      title: `Measure the wrong face and the marker lands ${(wrong - actual).toFixed(2)} units too far`,
      line: `Same phrase, size and ${GAP}-unit gap; only the measurement changes.`,
      caption: `Both rows draw “${SAMPLE}” in EB Garamond. Each marker should leave a gap of ${GAP} units. The upper marker sits ${(wrong - actual).toFixed(2)} units too far right because it used a width of ${wrong.toFixed(2)} measured in JetBrains Mono. Garamond needs ${actual.toFixed(2)}. Read the upper gap as two parts. The intended ${GAP} is still there, plus ${(wrong - actual).toFixed(2)} from measuring the wrong face.`,
      predict: {
        prompt: 'When the pen crosses a space, does the marker move farther right?',
        options: ['Yes', 'No'],
        answer: spaces.some(g => g.ax > 0) ? 0 : 1,
      },
    });
    say('advance', {
      predict: {
        prompt: `Move the opening’s JetBrains Mono marker left by ${correction.toFixed(2)} units. If we shorten the label to “Ink”, will that same correction work?`,
        options: ['Yes', 'Too far left', 'Too far right'],
        answer: inkError < correction ? 1 : inkError > correction ? 2 : 0,
      },
      title: 'A phrase’s width is the sum of its glyphs’ advances',
      line: `Ticks: where each glyph hands the pen to the next. Dashed: the ${advance.pen.spaces.length} spaces.`,
      caption: `Each glyph moves the pen on by its advance, and the next glyph starts where the pen stopped. The dashed cells are spaces. They move the pen and the marker without adding ink. The ${advance.pen.starts.length} advances total ${advance.advance.toFixed(2)} units. Add the ${GAP} gap to locate the lower marker in the opening. Measure the face you draw: each face and cut gives the same text its own advances.`,
    });
    say('rulers', {
      title: `The upper marker went ${GAP} past a JetBrains Mono ruler`,
      line: 'Upper ticks: Garamond’s advances, as drawn. Lower: JetBrains Mono’s, as measured.',
      caption: `At the end of “Ink” only part of the error has accumulated. The rulers differ by ${inkError.toFixed(2)} there. Shifting by ${correction.toFixed(2)} would overshoot by ${(correction - inkError).toFixed(2)}. Every Garamond glyph here advances less than Mono’s ${monoRun.glyphs[0]!.ax.toFixed(2)}, so the error grows as you add letters. At the full length that same shift takes the solid dot exactly to the ring.`,
    });
    // 4. Within one family, every cut is its own face. The rows are a view of the advances the state
    // records, and are described from them.
    const advances = Object.fromEntries(CUTS.map(cut => [cut, phrase(drawing, cut).advance()]));
    const extra = advances.Bold! - advances.Regular!;
    say('cuts', {
      title: 'Bold and italic are faces of their own, with their own advances',
      line: `Same text, size ${SIZE}: three cuts, three widths.`,
      caption: `Regular ends at the Garamond ruler’s ${advances.Regular!.toFixed(2)} units. Keep the ring ${GAP} beyond that point and change the text to Bold. What gap remains? Bold advances ${extra.toFixed(2)} units farther, leaving about ${(GAP - extra).toFixed(2)}. Even within one family, measure the cut you draw.`,
    });
    say('diagram', {
      title:
        widths === 'natural'
          ? 'Measured in EB Garamond first, each box fits its word'
          : 'Laid out from Inter estimates, the Garamond words are stretched',
      line:
        widths === 'natural'
          ? 'Under each box: how far its word was stretched to fit. Here, not at all.'
          : 'Under each box: how far its word was stretched to fit the width Inter would need.',
      caption: widths === 'natural' ? 'Rayner measures Ink and Paper in EB Garamond before the layout sizes their boxes. Both words keep their natural proportions, so both stretch factors are ×1.000. Inter estimates stretch Paper more than Ink. One correction cannot fix both words. Measuring each word in the typeface we actually draw avoids both errors.' : 'The layout used Inter estimates, then the renderer fitted the Garamond words to those recorded widths. Each factor is a word’s recorded width over its own Garamond advance, and Paper’s is larger than Ink’s, so no single scale turns Inter widths into Garamond ones. Divide both by the factor for Ink. Paper stays stretched. Switch to measured widths to see both return to ×1.000.',
    });

    illustrate(this, async function (s, at) {
      await at('layout', { example: layout, draw: drawLayout });
      await at('advance', {
        example: advance,
        describe: (st: typeof advance) => `A tick under “${SAMPLE}” at each of its ${st.pen.starts.length - 1} pen positions, and dashed cells around its ${st.pen.spaces.length} spaces`,
        draw: drawAdvance,
      });
      await at('rulers', {
        example: rulers,
        describe: (st: typeof rulers) => {
          const { drawn, measured, markers } = st.rulers;
          return `“${SAMPLE}” in Garamond, as in the opening’s upper row, with its filled marker ${markers.measured.toFixed(2)} units from the start. Under it, two rulers from the same start: Garamond’s ${drawn.length - 1} advances, ending at ${drawn.at(-1)!.toFixed(2)}, and JetBrains Mono’s, ending at ${measured.at(-1)!.toFixed(2)}; thin lines join matching pen stops and spread apart glyph by glyph. A filled marker ${(markers.measured - measured.at(-1)!).toFixed(1)} past the Mono ruler’s end, a ring ${(markers.drawn - drawn.at(-1)!).toFixed(1)} past Garamond’s`;
        },
        draw: drawRulers,
      });
      await at('cuts');
      this.state = { ...rulers, advances };
      await s.action({ draw: (st, ctx) => keyed(drawCuts(having(st, 'advances'), ctx), 'cuts'),
        describe: () =>
          `The same words in three EB Garamond cuts: ${Object.entries(having(this.state, 'advances').advances)
            .map(([cut, advance]) => `${cut}, advance ${advance.toFixed(2)}`)
            .join('; ')}. Each cut was requested and captured from its own source font.`,
      });
      s.opening('cuts');

      // 5. The same rule for a diagram: its boxes come from whichever widths the layout measured.
      await at('diagram');
      const d = await s.action({ draw: s.show(widths === 'natural' ? { source: DIAGRAM, lettering: 'natural' } : { source: DIAGRAM }) });
      // Each word's stretch, from the width the captured layout recorded for it, goes into the state,
      // and the notes say what the state holds: the diagram is shown by a view that draws a note under
      // each word from the stretch the state records (none until it is recorded).
      const dv = s.diagramView(d, (st) => {
        const stretch = having(st, 'advances').stretch ?? {};
        return {
          notes: WORDS.filter(([, text]) => text in stretch).map(([id, text]) => ({
            id,
            text: `stretched ×${stretch[text]!.toFixed(3)}`,
            side: 'below' as const,
            color: s.look.emphasis,
            size: 0.66,
          })),
        };
      });
      const shapes = d.snapshot.parts.flatMap(p => p.shapes);
      const stretch = Object.fromEntries(
        WORDS.map(([, text]) => {
          const run = shapes.find((sh) => sh.textRun?.text === text)!.textRun!;
          const natural = new Text(text, { fontSize: run.size, shaping: drawing.shaping }).advance();
          return [text, (run.width ?? natural) / natural];
        }),
      );
      await s.action({ state: { ...this.state, stretch }, runTime: 0.35 });
      const subjects = new Set([d.link(WORDS[0][0], WORDS[1][0]).id, ...WORDS.flatMap(([id]) => [id, `note:${id}`])]);
      s.opening(...dv.current.family().filter((m) => subjects.has(m.key ?? '')));
    });
  },
});
