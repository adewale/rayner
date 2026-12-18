import type { CodeBlock } from '../../../explain/drawing.ts';
import type { Group } from '../../../src/index.ts';
import {
  frames as readerFrames, SEEDS, anatomy, pathed, CONSTRUCTION, SHARPEN, MARGIN, grow, union, constructionMarks, chartObjects,
  plateLetters, drawScenery, drawTints, drawInked, drawWords, drawFirstScenery, drawSharedBoxes, freehandChart,
  freeDrawing, tallyLine, ringBand, markerMarks, ringInkLine, railTrial, panelHeads,
} from './picture.ts';
import type { Strokes } from './picture.ts';
import { Create, FadeOut, AnimationGroup, keyed } from '../../../src/index.ts';
import type { Mobject } from '../../../src/index.ts';
import { explain, setting } from '../../../explain/index.ts';
import { studio, measure } from '../../../explain/testing.ts';
import { Diagram, code, dimension, callout } from '../../../explain/drawing.ts';
import type { DiagramPicture } from '../../../explain/drawing.ts';
import {
  WORLD,
  TITLE,
  HAND,
  rng,
  timelineFacts,
  hand,
  pressures,
  deviation,
  inside,
  boundsOf,
  scenery,
} from './model.ts';
import type { Pt, Box } from './model.ts';
import { checkedBy } from '../lib/claims.ts';

const STYLE = 'pen-and-ink';
const FOCUS = 1; // Midnight
/** The chart's share of the stage: the lower half, and a little more for the layout's own margin. */
const CHART_BOX: Box = [-7.55, -4.25, 7.55, 0.5];

const fmt = (n: number, d = 3) => n.toFixed(d);

/** What each step finds out about the drawing, from the step that measures it. */
type PenState = {
  periods?: number;
  marks?: { outlines: number; filled: number; words: number };
  hand?: { stray: number };
  scene?: { layers: string[]; trespass: number };
  plate?: { objects: number; stray: number; letters: number; sharpenings: number };
  freehand?: { singleMisses: number; singleOffsets: number[]; misses: number; words: number; maxOff: number };
};

export default explain({
  meta: {
    sources: [
      'https://pele-art-diagrams.vercel.app/',
      'https://github.com/rheos/secondunit-videos/blob/main/references/pele-diagrams/README.md',
      'https://pele.run',
      'https://paulbourke.net/dataformats/hershey/',
      'https://github.com/rough-stuff/rough/wiki',
    ],
    // Sentences about every line, box or stroke: the test that holds each, or "shown" where the sentence
    // speaks only of the drawing on screen in its own step. The hand is the explainer's own model.
    claims: [
      { says: 'every line setting off from where the previous one stopped', shown: true as const },
      {
        says: 'so every error is carried into every later corner',
        test: 'model.test.ts: with error, each corner carries the ones before',
      },
      {
        says: 'leaves every box where the layout put it',
        test: 'model.test.ts: traced on its laid-out marks, a drawing with any seed leaves every box where the layout put it',
      },
      { says: 'Agentic Mermaid fixes every box first', shown: true as const },
      { says: 'Every box, marker and label has its place before any ink', shown: true as const },
      { says: 'it places every period box, marker and event box', shown: true as const },
      ...checkedBy(
        'scene.test.ts: both drawings trace the same marks',
        'they are the same in both drawings',
        'every plank, tag and word lands in the dashed boxes the first drawing used',
      ),
      {
        says: 'every error rode along into the lines after it',
        test: 'model.test.ts: with error, each corner carries the ones before',
      },
    ],
  },
  settings: [
    setting('hand', 'Draw the plate', [['first', 'First drawing'], ['second', 'Second drawing']], 'second'),
  ],
  style: STYLE, headingSize: 0.6,
  model: (): PenState => ({}),
  shown: {} as DiagramPicture,
  narrative(say, options) {
    const which = options.hand,
      seed = SEEDS[which];
    const facts = timelineFacts(WORLD);
    // The layout, read back as marks before the first step: the opening already draws on it.
    measure(this, scene => Diagram.measure(scene, { source: WORLD, style: STYLE }, { box: CHART_BOX }), plan => {
      const parts = facts.map((_, i) => anatomy(plan, i));
      const railMob = plan.get('rail').family().find(pathed)!;
      const rail = railMob.box()! as Box;
      const chart = union([...parts.flatMap((p) => [p.period.box, p.event.box]), rail]);
      const focus = parts[FOCUS]!;
      // ---- Everything the plate needs, worked out from the marks before anything is drawn.
      const outlineCount = parts.reduce((n, p) => n + p.outlines, 0),
        filledCount = parts.reduce((n, p) => n + p.filled, 1),
        wordCount = parts.reduce((n, p) => n + p.words, 0);
      // The paper the chart and the title own; the scenery is cut away there.
      const titleBox: Box = [-2.9, 2.6, 1.7, 3.05];
      const owned = [grow(chart, MARGIN), grow(titleBox, MARGIN)];
      // Each hand follows the same layout. Its pen draws the ring, chart, pressures, then scenery in order.
      const drawPlate = (seed: number) => {
        const pen = rng(seed);
        const ringInk = hand(focus.ring, HAND, pen);
        const { chartPen, chartPencil, twistsFrom } = chartObjects(parts, focus, rail, rng(seed + 1));
        const chartInk = chartPen.map((line) => hand(line, HAND, pen));
        const layers = scenery([-7.55, chart[3] - 0.3, 7.55, 3.15], owned, rng(seed + 2));
        const pressure = pressures(layers.reduce((n, layer) => n + layer.pen.length, chartInk.length), pen);
        const ink = layers.map((layer) => layer.pen.map((line) => hand(line, HAND, pen)));
        return { ringInk, chartPen, chartPencil, twistsFrom, chartInk, layers, pressure, ink };
      };
      const { ringInk, chartPen, chartPencil, twistsFrom, chartInk, layers, pressure, ink: sceneInk } = drawPlate(seed);
      const ringStray = deviation(ringInk, focus.ring);
      const chartStray = Math.max(ringStray, ...chartInk.map((ink, i) => deviation(ink, chartPen[i]!)));
      // ---- The free hand, which the opening shows and the ending sets above the traced chart (picture.ts).
      const { meant, holders, drifted, freeInk } = freehandChart(parts, rail, seed);
      const outside = (poly: readonly Pt[], label: Box) => {
        const b = boundsOf([poly]);
        return !(inside([label[0], label[1]], b) && inside([label[2], label[3]], b));
      };
      const railOnly = freehandChart(parts, rail, seed, true).drifted;
      // After a reset, exact moves starting on a layout mark coincide with the layout.
      const resetAt = holders[FOCUS * 2]!.line;
      const reset = railOnly.map((path, line) => line < resetAt ? path : meant[line]!);
      const offsets = holders.map(({ line }) => {
        const [x, y] = meant[line]![0]!, [u, v] = railOnly[line]![0]!;
        return Number(fmt(Math.hypot(u - x, v - y)));
      });
      const escaped = holders.filter(({ line, label }) => outside(railOnly[line]!, label)).length;
      const misses = holders.filter(({ line, label }) => outside(drifted[line]!, label));
      const wordCountFree = holders.length;
      say('text', {
        render: paintText,
        title: `The lamp-keeper’s wandering labels`,
        line: 'How many words cross a box edge? Count the outlined words.',
        caption: `A lamp-keeper lights the lamp at Dusk, trims the wick at Midnight, rings the fog bell in the Small hours and puts the lamp out at Dawn. You want to draw the night’s work as a timeline, with a handwritten tag for each event.\n\nOn the first attempt ${misses.length} of the ${wordCountFree} labels stick out of their boxes. The lettering is exactly where you put it. The boxes wandered. The hand drew the long horizontal rail first, then the boxes, every line setting off from where the previous one stopped.` });
      const [firstPicture, secondPicture] = readerFrames(seed);
      const { id: firstId, ...firstDetail } = firstPicture;
      const { id: secondId, ...secondDetail } = secondPicture;
      say(firstId, firstDetail);
      say(secondId, secondDetail);
      say('layout', {
        render: paintLayout,
        kind: 'detail',
        title: 'For the real timeline, Agentic Mermaid fixes every box first',
        line: 'Every box, marker and label has its place before any ink.',
        caption: `Take “Wick trimmed”. How wide should its tag be? Agentic Mermaid measures the words in Inter to size the boxes. Then it places every period box, marker and event box. We can now give the hand a list of positions to trace. Even before the pen touches the paper, we know where Midnight belongs.` });
      say('marks', {
        render: paintMarks,
        title: `Take the words away`,
        line: 'Blue pencil: the route the chart’s ink follows.',
        caption: `Midnight still has a place. Its marker is a ring on the timeline. A string leads to the empty tag for “Wick trimmed”. The layout reserves ${wordCount} boxes for text. They are the same in both drawings.\n\nEach time the pen lifts, it can go straight to the next mark. That gives us room to be less careful between marks.` });
      say('hand', {
        render: paintHand,
        predict: {
          prompt: 'Only the rail ends off target. Chain exact moves from there. How far does Dawn shift compared with Dusk?',
          options: ['Less', 'The same distance', 'More'],
          answer: 1 + Math.sign(offsets.at(-1)! - offsets[0]!),
        },
        title: `A trembling pen goes round the ring`,
        line: 'Pale blue band: the ring as laid out. Dark line: the spring hand’s ink.',
        caption: `Imagine a point travelling round Midnight’s ring with a slight tremor. A spring pulls the pen towards that point. The pen lags behind and wobbles, straying up to ${fmt(ringStray)} units from the ring and ${fmt(chartStray)} across the chart.\n\nThe pen might finish the ring a little to one side. Its next stroke begins at a fresh mark. The error ends where the pen lifts.` });
      say('plate', {
        render: paintPlate,
        kind: 'detail',
        title:
          which === 'first'
            ? 'The chart is drawn on its marks, and the words last'
            : 'Laid over the first drawing, the second fills the same boxes',
        line:
          which === 'first'
            ? `Objects, then words; no ink strays over ${fmt(chartStray)} from its mark.`
            : 'Grey: the first drawing’s sea and gulls. Dashed red: the shared boxes.',
        caption: which === 'first' ? `The planks, hanging tags and rope follow the fixed marks; the words fit the boxes those marks define. The drawing seed also places sea strokes and gulls, which can move without changing the chart’s geometry. This visual treatment follows the credited pele-art-diagrams examples. Which of these marks would a second drawing move?` : `The sea strokes and gulls move with the seed, and the ink wobbles differently. The construction stays fixed, so every plank, tag and word lands in the dashed boxes the first drawing used. The decorative strokes can change without deciding where a label belongs. The planks, tags and rope follow the credited pele-art-diagrams examples.` });
      say('freehand', {
        render: paintFreehand,
        title: `One mistake at the end of the rail`,
        line: 'Dashes mark the layout. The solid outlines show where the pen lands.',
        caption: `On our first attempt every error rode along into the lines after it. Let’s give the pen perfect accuracy after one mistake. It misses the end of the rail by ${fmt(offsets[0]!)} units.\n\nBegin the remaining moves from there. Dusk and Dawn both shift by ${fmt(offsets[0]!)} units. Their spacing is perfect. The margins absorb the shift. ${escaped === 0 ? "All the labels still fit." : `${escaped} of ${wordCountFree} labels stick out.`} Now restart at Midnight’s mark. Dusk still shifts, but Midnight and every later box land where planned.\n\nThis is a simulation of a hand. The useful part is how it starts a new stroke. Give each stroke its own starting mark and you can change the hand without moving Midnight.` });

      const { scene: canvas, stage: s } = studio(this);
      const drop = (...mobs: Mobject[]) => canvas.play(...mobs.map((m) => new FadeOut(m, { runTime: 0.3 })));
      const construction = constructionMarks(parts, rail);
      const dots = parts.map((p) => p.dot);

      // Words last: Hershey letters fitted into each label's box, and the plate's title in the sky.
      const letters = plateLetters(parts, titleBox);
      const letterCount = letters.reduce((n, l) => n + l.length, 0);

      // The scenery takes the first pencils and pressures, the chart the rest.
      const strokes: Strokes = { pencil: 0, pressure: 0 };
      const sceneGroups = drawScenery(layers, sceneInk, pressure, strokes);
      const scenePoints = [...sceneInk.flat(2), ...layers.flatMap((l) => l.pencil.flat())];
      const trespass = scenePoints.filter((p) => owned.some((b) => inside(p, grow(b, -MARGIN)))).length;

      // The chart in pencil and ink, then the words.
      const tints = drawTints(chartPencil, strokes);
      const inked = drawInked(chartInk, dots, pressure, strokes, twistsFrom);
      const wordGroup = drawWords(letters);
      const sharpenings = Math.floor(strokes.pencil / SHARPEN);
      const objects = parts.length * 3 + 1;
      // The second drawing is laid over the first's: the first's scenery in grey, and the boxes both were drawn in.
      // Only the sea's pencil strokes and the gulls are placed by chance; the hills, rock and lighthouse are fixed.
      const firstScenery = which === 'first' ? null : drawFirstScenery(drawPlate(SEEDS.first));
      const sharedBoxes = drawSharedBoxes(parts);
      // How far each laid-out corner of a box ended up, and which words poke out of the box drawn round them.
      const maxOff = Math.max(
        ...holders.map(({ line }) =>
          Math.max(...meant[line]!.map((q, i) => Math.hypot(drifted[line]![i]![0] - q[0], drifted[line]![i]![1] - q[1]))),
        ),
      );
      if (holders.some(({ line, label }) => outside(meant[line]!, label)))
        throw new Error('Every laid-out word must sit inside its laid-out box; the first and last steps say so');
      const chartWords = letters.slice(0, -1);
      let corner: CodeBlock;
      let d: Diagram;
      let width: Group;
      let traced: Mobject;
      let tally: Group;

      async function paintText() {
        const source = code(s.drawing, WORLD.split('\n'), { at: [-7.55, 1.2, -2.95, 2.75], size: 0.3 });
        const opening = freeDrawing(freeInk, chartWords, misses, chart, -1.5);
        const tally0 = tallyLine(misses.length, wordCountFree, s.look.ink);
        await s.action({ draw: [source, opening, tally0],
          describe: `The timeline’s four lines of text, and below them the timeline drawn by a hand that sets off each line from where the last stopped: its boxes, rings and strings wander from left to right, and ${misses.length} of the ${wordCountFree} words, outlined in red, stick out of their boxes.`,
        });
        s.opening(opening);
        canvas.state.periods = facts.length;
      }

      async function paintLayout() {
        // The timeline's text stays in view in a corner while the layout it became arrives.
        corner = code(s.drawing, WORLD.split('\n'), { at: [-7.55, 1.5, -2.95, 2.75], size: 0.3 });
        await s.action({ draw: corner });
        d = await s.show({ source: WORLD }, { box: CHART_BOX });
        s.diagramView(d, (_, shown) => shown);
        await s.action({ shown: { ...canvas.shown, marks: { [`period:period-${FOCUS}`]: { color: d.emphasis, as: 'measured' } } }, runTime: 0.45 });
        const [ex0, ey0, ex1] = focus.event.box;
        width = s.keep(dimension(s.drawing, [ex0, ey0], [ex1, ey0], `${fmt(ex1 - ex0, 2)} units`, { offset: -0.3 }));
        await canvas.play(new Create(width, { runTime: 0.6, lagRatio: 0.1 }));
      }

      async function paintMarks() {
        await drop(width);
        // The mark goes first, then the diagram fades; hide fades the view that shows it.
        await s.action({ shown: {}, runTime: 0.3 });
        await d.hide();
        traced = await s.sketch(construction, {
          tool: 'pencil',
          color: CONSTRUCTION,
          runTime: 3,
          describe: `The timeline’s layout traced in thin blue construction pencil: ${facts.length} period boxes, ${facts.length} event boxes, their markers and strings, the rail and an empty box where each word will go`,
        });
        keyed(traced, 'construction:marks');
        const count = keyed(callout(s.drawing, parts[2]!.period.box, `${outlineCount} outlines · ${filledCount} filled shapes · ${wordCount} words`, { side: 'above', gap: 0.45 }), 'construction:tally');
        // The tally stands on blank paper: keep its leader, dot and words without another paper rectangle.
        count.remove(...count.children.filter(child => child.role === 'backing'));
        tally = s.keep(count);
        await canvas.play(new Create(tally, { runTime: 0.6, lagRatio: 0.15 }));
        s.opening(traced, tally);
        canvas.state.marks = { outlines: outlineCount, filled: filledCount, words: wordCount };
      }

      async function paintHand() {
        await drop(corner, tally);
        // Midnight's marker stays in blue; the rest of the construction is set aside so no line crosses the heading.
        // The ring as a pale band several ink widths wide, so the blue still shows either side of the ink.
        const ring = ringBand(focus);
        await s.action({ add: [ring, markerMarks(focus)],
          runTime: 0.2,
          describe: 'Midnight’s marker in blue construction pencil: its ring as a pale band, the dot inside and the string below',
        });
        await canvas.play(traced.animate.setOpacity(0), { runTime: 0.3 });
        await s.focus(ring, { margin: 0.55 });
        await s.sketch(ringInkLine(ringInk), {
          tool: 'pen',
          runTime: 2,
          describe: 'Close on the Midnight marker: the pen’s ink lying on the blue ring it follows',
        });
        canvas.state.hand = { stray: Number(fmt(ringStray)) };
      }

      async function paintPlate() {
        await s.focus('all');
        await canvas.play(traced.animate.setOpacity(1), { runTime: 0.3 });
        s.keep(sceneGroups[0]!, ...sceneGroups.slice(1), {
          describe:
            'Around the blue construction lines, a world drawn far to near: hatched hills on the left, a sea of short blue strokes, a rock and a striped lighthouse on the right with a yellow beam, and three gulls; the paper the chart and the title own is left bare',
        });
        await canvas.play(
          new AnimationGroup(
            sceneGroups.map((g) => new Create(g, { runTime: 2.2, lagRatio: 0.03 })),
            { lagRatio: 0.55 },
          ),
        );
        s.keep(tints, {
          describe: `Light pencil tints on the chart: ochre on the ${facts.length} period planks, blue on the ${facts.length} event tags, every word’s box left clear`,
        });
        await canvas.play(new Create(tints, { runTime: 1.2, lagRatio: 0.02 }));
        await s.sketch(inked, {
          tool: 'pen',
          runTime: 3.2,
          describe: `The timeline drawn as objects in warm-black ink over its blue construction: ${facts.length} periods as planks, ${facts.length} events as tags on strings, marker rings and a rope rail`,
        });
        await s.sketch(wordGroup, {
          tool: 'pen',
          runTime: 2.4,
          describe: `Every word of the chart in Hershey single-stroke letters, and the title “${TITLE}” in the sky`,
        });
        if (firstScenery) {
          await s.sketch(firstScenery, {
            tool: false,
            runTime: 1,
            describe: 'The first drawing’s sea strokes and gulls laid over this one in grey, in other places than this drawing’s',
          });
          await s.sketch(sharedBoxes, {
            tool: false,
            runTime: 0.8,
            describe: `Dashed red outlines on the ${facts.length * 2} laid-out period and event boxes, the same for both drawings; every plank and tag sits on them`,
          });
          s.opening(firstScenery, sharedBoxes);
        }
        s.opening(tints, inked, wordGroup, ...sceneGroups);
        canvas.state.scene = { layers: layers.map((l) => l.name), trespass };
        canvas.state.plate = { objects, stray: Number(fmt(chartStray)), letters: letterCount, sharpenings };

      }

      async function paintFreehand() {
        const freePanel = keyed(railTrial(meant, railOnly, chartWords, chart, 1.15), 'rail-chain');
        const tracedPanel = keyed(railTrial(meant, reset, chartWords, chart, -2.6), 'rail-reset');
        const heads = panelHeads(s.look.ink);
        await s.action({ draw: [heads, freePanel, tracedPanel], describe: `Dashed marks under two plain outlines. Above, the rail shifts every box by ${fmt(offsets[0]!)} units. Below, only Dusk inherits the shift. The remaining outlines follow the marks from Midnight onward.` });
        s.opening(freePanel, tracedPanel);
        canvas.state.freehand = { singleMisses: escaped, singleOffsets: offsets, misses: misses.length, words: wordCountFree, maxOff: Number(fmt(maxOff)) };
      }
    });
  },
});
