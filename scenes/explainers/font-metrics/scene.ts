import { Text, keyed } from '../../../src/index.ts';
import { measure } from '../../../explain/testing.ts';
import { explain, setting } from '../../../explain/index.ts';
import { having } from '../../../explain/model.ts';
import { Diagram, drawContext, label } from '../../../explain/drawing.ts';
import { SAMPLE, GAP, SIZE, CUTS, phrase, drawLayout, drawAdvance, drawRulers, drawCuts } from './picture.ts';
import type { CutsState } from './picture.ts';

// This page tests one phrase, three EB Garamond cuts (Regular, Bold and Italic outlines, captured and
// bundled) and two diagram labels; it does not compare other fonts. The diagram deliberately compares
// natural EB Garamond measurements with recorded Inter estimates, so its stretch factors describe these two
// labels, not a general conversion between the fonts.
const WORDS = [['A', 'Ink'], ['B', 'Paper']] as const;
const STYLE = 'pen-and-ink';
const DIAGRAM = 'graph LR\n' + WORDS.map(([id, text]) => `${id}[${JSON.stringify(text)}]`).join(' --> ');

/** The cuts' advances, and each diagram word's stretch once the layout is measured. */
type FontState = CutsState & { stretch?: Record<string, number>; estimated?: Record<string, number> };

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
  headingSize: 0.6, style: STYLE,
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
      example: layout, draw: drawLayout,
      title: `Measure the wrong face and the marker lands ${(wrong - actual).toFixed(2)} units too far`,
      line: `Same phrase, size and ${GAP}-unit gap; only the measurement changes.`,
      caption: `You’re placing a dot just after the words “${SAMPLE}”. You ask for a gap of ${GAP} units. You get ${(wrong - actual + GAP).toFixed(2)}.\n\nThe lettering is EB Garamond. Its width is ${actual.toFixed(2)} units, but the layout reserved ${wrong.toFixed(2)}, the width in JetBrains Mono. The dot landed exactly where the layout put it. A quick repair suggests itself: move the dot left by ${(wrong - actual).toFixed(2)}.`,
      predict: {
        prompt: 'When the pen crosses a space, does the marker move farther right?',
        options: ['Yes', 'No'],
        answer: spaces.some(g => g.ax > 0) ? 0 : 1,
      },
    });
    say('advance', {
      example: advance,
      describe: (st: typeof advance) => `A tick under “${SAMPLE}” at each of its ${st.pen.starts.length - 1} pen positions, and dashed cells around its ${st.pen.spaces.length} spaces`,
      draw: drawAdvance,
      predict: {
        prompt: `Suppose the opening’s JetBrains Mono marker moves left by ${correction.toFixed(2)} units. If we then shorten the label to “Ink”, will that same correction work?`,
        options: ['Yes', 'Too far left', 'Too far right'],
        answer: inkError < correction ? 1 : inkError > correction ? 2 : 0,
      },
      title: 'A phrase’s width is the sum of its glyphs’ advances',
      line: `Ticks: where each glyph hands the pen to the next. Dashed: the ${advance.pen.spaces.length} spaces.`,
      caption: `A glyph is a shape the font draws. Its advance tells the pen how far to travel before starting the next glyph. Even the two spaces in “${SAMPLE}” move the pen along.\n\nAdd the ${advance.pen.starts.length} advances in Garamond and you get ${advance.advance.toFixed(2)} units. The dot belongs at ${(actual + GAP).toFixed(2)}, including the gap. Moving it left by ${correction.toFixed(2)} works beautifully. Then someone shortens the label to “Ink”.`,
    });
    say('rulers', {
      example: rulers,
      describe: (st: typeof rulers) => {
        const { drawn, measured, markers } = st.rulers;
        return `“${SAMPLE}” in Garamond, as in the opening’s upper row, with its filled marker ${markers.measured.toFixed(2)} units from the start. Under it, two rulers from the same start: Garamond’s ${drawn.length - 1} advances, ending at ${drawn.at(-1)!.toFixed(2)}, and JetBrains Mono’s, ending at ${measured.at(-1)!.toFixed(2)}; lines join matching pen stops and spread apart glyph by glyph. The heavier line joins the two stops just after Ink. A filled marker ${(markers.measured - measured.at(-1)!).toFixed(1)} past the Mono ruler’s end, a ring ${(markers.drawn - drawn.at(-1)!).toFixed(1)} past Garamond’s`;
      },
      draw: drawRulers,
      title: `The upper marker went ${GAP} past a JetBrains Mono ruler`,
      line: 'Upper ticks: Garamond’s advances, as drawn. Lower: JetBrains Mono’s, as measured.',
      caption: `Both pens start together. After just “Ink”, Mono is ${inkError.toFixed(2)} units ahead. Apply the old correction of ${correction.toFixed(2)} and the dot lands ${(correction - inkError).toFixed(2)} units too far left. It ends up inside the word.\n\nEvery Garamond glyph here advances less than Mono’s ${monoRun.glyphs[0]!.ax.toFixed(2)}, so the error grows with each step. The offset that repaired the long label included the errors for nine characters we just deleted.`,
    });
    // 4. Within one family, every cut is its own face. The rows are a view of the advances the state
    // records, and are described from them.
    const advances = Object.fromEntries(CUTS.map(cut => [cut, phrase(drawing, cut).advance()]));
    const extra = advances.Bold! - advances.Regular!;
    say('cuts', {
      state: { ...rulers, advances },
      draw: (st, ctx) => keyed(drawCuts(having(st, 'advances'), ctx), 'cuts'),
      opening: ['cuts'],
      describe: st => `The same words in three EB Garamond cuts: ${Object.entries(having(st, 'advances').advances)
        .map(([cut, advance]) => `${cut}, advance ${advance.toFixed(2)}`)
        .join('; ')}. Each cut was requested and captured from its own source font.`,
      title: 'Bold and italic are faces of their own, with their own advances',
      line: `Same text, size ${SIZE}: three cuts, three widths.`,
      caption: `You fix the layout to measure EB Garamond. Then the designer asks for Bold.\n\nRegular advances ${advances.Regular!.toFixed(2)} units. Bold advances ${advances.Bold!.toFixed(2)}. Leave the dot where it was and only ${(GAP - extra).toFixed(2)} units of the ${GAP} gap survive. Italic has its own width too, ${advances.Italic!.toFixed(2)}. Measure the face you draw: each face and cut gives the same text its own advances.`,
    });

    // 5. Compare each reserved width with the advance of the word in the drawn face.
    const spec = { source: DIAGRAM, style: STYLE };
    // Initialise the renderer with its default metrics before capturing the
    // requested face. Its one-time backend probes must not race the lesson.
    measure(this, async scene => {
      const interLayout = await Diagram.measure(scene, spec);
      const naturalLayout = await Diagram.measure(scene, { ...spec, lettering: 'natural' });
      return { interLayout, naturalLayout };
    }, ({ naturalLayout, interLayout }) => {
      const factors = (layout: Diagram) => Object.fromEntries(WORDS.map(([, text]) => {
        const run = layout.snapshot.parts.flatMap(p => p.shapes).find(sh => sh.textRun?.text === text)!.textRun!;
        const natural = new Text(text, { fontSize: run.size, shaping: drawing.shaping }).advance();
        return [text, (run.width ?? natural) / natural];
      }));
      const diagram = widths === 'natural' ? naturalLayout : interLayout;
      const stretch = factors(diagram), estimated = factors(interLayout);
      say('diagram', {
        state: { ...rulers, advances, stretch, estimated },
        draw: (st, ctx) => {
          const measured = having(st, 'stretch', 'estimated');
          const picture = diagram.picture({}, {
            notes: WORDS.map(([id, text]) => ({
              id, text: `stretched ×${measured.stretch[text]!.toFixed(3)}`,
              side: 'below', color: ctx.look.emphasis, size: 0.66,
            })),
          });
          if (widths === 'natural') for (const [id, text] of WORDS) {
            const note = picture.find(`note:${id}`)!;
            const estimate = label(reference, `Inter ×${measured.estimated[text]!.toFixed(3)}`, {
              mono: true, at: [note.center()[0], note.box()![1] - 0.55],
            });
            note.add(estimate);
          }
          return picture;
        },
        opening: [diagram.link(WORDS[0][0], WORDS[1][0]).id, ...WORDS.flatMap(([id]) => [id, `note:${id}`])],
        title:
          widths === 'natural'
            ? 'Measured in EB Garamond first, each box fits its word'
            : 'Laid out from Inter estimates, the Garamond words are stretched',
        line:
          widths === 'natural'
            ? 'Under each box: how far its word was stretched to fit. Here, not at all.'
            : 'Under each box: how far its word was stretched to fit the width Inter would need.',
        // The caption speaks of the figures its own picture shows: both rows of them when measured, the stretches alone from Inter.
        caption: `Could one scale factor convert one face’s widths into another’s? The layout reserves room for each label and the renderer fits its Garamond letters into that width.\n\n${widths === 'natural'
          ? `Measured in Garamond, both factors are ×${stretch.Ink!.toFixed(3)}. Below them, Inter estimates would give Ink ×${estimated.Ink!.toFixed(3)} and Paper ×${estimated.Paper!.toFixed(3)}.`
          : `Laid out from Inter estimates, Ink is stretched ×${stretch.Ink!.toFixed(3)} and Paper ×${stretch.Paper!.toFixed(3)}.`} Paper’s is larger than Ink’s, so no single scale corrects both.${widths === 'natural' ? '' : ' Set Diagram widths to Measured in EB Garamond and neither word is stretched.'} Measure the actual label at the size and cut you’ll draw.`,
        // The notes describe themselves. The Inter figures drawn under them, when the layout was measured, are said here.
        ...(widths === 'natural' ? { describe: (st: FontState | { phase: 'unmeasured' }) => {
          const { estimated } = having(st, 'estimated');
          return `Under each note, what Inter estimates would give: ${WORDS.map(([, text]) => `${text} ×${estimated[text]!.toFixed(3)}`).join(' and ')}`;
        } } : {}),
      });
    });
  },
});
