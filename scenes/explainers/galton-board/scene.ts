import { Scene, Group, Text, Create, FadeIn, FadeOut, Succession, LaggedStart, MoveAlongPath, smooth, linear, keyed } from '../../../src/index.ts';
import { PulseAlongPath } from '../../../extras/index.ts';
import type { Mobject } from '../../../src/index.ts';
import { stage, answerOf, tweenState } from '../../../explain/index.ts';
import type { ExplainerMeta } from '../../../explain/index.ts';
import { bars } from '../../../explain/drawing.ts';
import { FIRST, ROWS, binOf, boardStory, pileAfter, routes, routesTo } from './model.ts';
import type { BoardState, Turn } from './model.ts';
import { ball, binAxes, drawBell, drawBoard, drawCounts, drawLattice, drawPile, hops, routePath, sideWords } from './picture.ts';
import { percent } from '../lib/format.ts';
import { checkedBy } from '../lib/claims.ts';

export default class GaltonBoard extends Scene {
  override state: BoardState = { rows: ROWS, dropped: 0, counts: Array<number>(ROWS + 1).fill(0), routes: [] };

  static meta = {
    sources: [
      'https://galton.org/books/natural-inheritance/pdf/galton-nat-inh-1up-clean.pdf',
      'https://docs.python.org/3.12/library/math.html#math.comb',
      'https://docs.python.org/3.12/library/statistics.html#normaldist-objects',
    ],
    claims: [
      ...checkedBy(
        'model.test.ts: every route is listed once',
        'At every peg the ball goes left or right',
        'One ball down every route',
        'Find every way to reach the second bin',
      ),
      ...checkedBy(
        'model.test.ts: at fair pegs a bin’s chance is its share of the routes',
        'each as likely as any other',
        'every route is equally likely',
      ),
      { says: 'only 1 ends in each edge bin', test: 'model.test.ts: more routes lead to the middle bins than to the edges' },
      { says: 'The arcs show every hop a ball could make', shown: true as const },
      { says: 'Drop exactly one ball down each of the 64 routes', test: 'model.test.ts: every route is listed once' },
    ],
  } satisfies ExplainerMeta;

  override async construct() {
    const s = stage(this, { style: 'github-light', headingSize: 0.6 });
    const m = boardStory(), { rows, most, counts: totals, total } = m;
    const all = routes(rows), rights = binOf(FIRST);
    if (rows !== 6 || FIRST.length !== rows || rights !== most || FIRST[0] === FIRST[1]) {
      throw new Error('Galton Board needs six rows and a middle-bin route with opposite first turns. Check ROWS and FIRST.');
    }
    const peak = totals[most]!, edgeCount = totals[0]!;
    const middleLabel = `Middle bin: ${peak}/${total}`;
    const ink = s.look.ink, accent = s.look.emphasis;
    const empty = this.state;
    const pct = (x: number, digits = 1) => percent(x, { digits });
    const fadeOut = (...mobs: Mobject[]) => mobs.map((x) => new FadeOut(x, { runTime: 0.3 }));

    const short = routesTo(3, 1);
    await this.step('three', {
      title: 'Three turns. Find every way to reach the second bin.',
      line: 'Trace a route with your finger. L means left and R means right.',
      caption: 'At each peg you can turn either way. The second bin from the left takes one right and two lefts. Try LLR. How many different places can you put the R?',
      predict: { prompt: 'How many routes finish in that bin?', options: ['1', '2', '3', '4'], answer: String(short.length) },
    });
    this.state = { rows: 3, dropped: 0, counts: [0, 0, 0, 0], routes: [short[0]!] };
    await s.enter(drawBoard(s.drawing, 3), drawLattice(s.drawing, 3),
      keyed(routePath(short[0]!, { stroke: accent, strokeWidth: 0.055 }), 'example'),
      ...sideWords(s.drawing, [{ text: 'L L R', mono: true }, { text: 'One right turn.' }, { text: 'Where else can it go?' }]),
      { describe: 'LLR ends in the second of four bins. Faint arcs show the available turns.' });

    await this.step('orders', {
      title: `${short.length} routes, one destination`,
      line: 'Move R one place earlier each time.',
      caption: 'Look at LRL and RLL. The paths meet again after two turns. From there the ball has the same choices. Try the same swap when we double the depth of the board.',
    });
    this.state = { ...this.state, routes: short };
    await s.clear();
    await s.enter(drawBoard(s.drawing, 3),
      ...short.map(route => keyed(routePath(route, { stroke: accent, strokeWidth: 0.055 }), route.join(''))),
      ...sideWords(s.drawing, short.map(route => ({ text: route.join(' '), mono: true }))),
      { describe: 'LLR, LRL and RLL all end in the second bin.' });

    // 1. One ball: a hop for every turn of its route, each hop its own arc.
    const swapped = [FIRST[1]!, FIRST[0]!, ...FIRST.slice(2)];
    await this.step('drop', {
      title: 'One ball, six coin flips',
      line: 'At every peg the ball goes left or right.',
      predict: {
        prompt: `Swap the first two turns of ${FIRST.join('')}. Where does the ball land?`,
        options: ['Same bin', 'Different bin'],
        answer: binOf(swapped) === rights ? 'Same bin' : 'Different bin',
      },
      caption: `At each peg a ball is equally likely to turn left or right. Follow its six turns down to one of seven bins. This ball went right ${rights} times and left ${rows - rights} times. It landed in the middle.`,
    });
    this.state = { rows, dropped: 1, counts: empty.counts.map((_, k) => (k === rights ? 1 : 0)), routes: [[...FIRST]] };
    await s.clear();
    const board = drawBoard(s.drawing, rows);
    const first = keyed(ball(s.drawing), 'ball');
    const said = sideWords(s.drawing, [
      { text: 'This ball’s turns', soft: true },
      { text: FIRST.join(' '), size: 0.8, bold: true, mono: true },
      { text: `${rights} right, ${rows - rights} left` },
    ]);
    await s.enter(board, { describe: `A triangle of pegs, ${rows} rows deep, over ${rows + 1} bins` });
    await s.enter(first, ...said, { describe: () => `A ball that turns ${FIRST.map((t) => (t === 'R' ? 'right' : 'left')).join(', ')} and rests in the middle bin, its route drawn behind it` });
    // The ball hops along one arc per turn; its route is drawn behind it as it goes, so the route stays to be read.
    const firstHops = hops(FIRST), trail = keyed(routePath(FIRST, { stroke: s.look.soft, strokeWidth: 0.04 }), 'trail');
    s.keep(trail, { describe: 'The route the ball took' });
    const drop = new Succession(firstHops.map(hop => new MoveAlongPath(first, hop, { runTime: 0.42, rateFunc: linear })));
    await this.play(drop, new Create(trail, { runTime: drop.runTime, rateFunc: linear }));

    // 2. The question: every route there is, one ball each.
    await this.step('predict', {
      title: 'One ball down every route: which bin fills highest?',
      line: 'Predict: an edge bin, the middle bin, or all the same?',
      caption: `One left and one right cancel in either order. Each turn doubles the possible routes. Six turns give ${total}, each as likely as any other. The arcs show every hop a ball could make. Drop exactly one ball down each of the ${total} routes. Which bin fills highest?`,
      // The reader commits before the balls drop; the answer is the model's fullest bin.
      predict: {
        options: ['An edge bin', 'The middle bin', 'All bins the same'],
        answer: new Set(totals).size === 1 ? 'All bins the same' : most === rows / 2 ? 'The middle bin' : 'An edge bin',
      },
    });
    this.state = { ...empty, routes: [[...FIRST], swapped] };
    const lattice = drawLattice(s.drawing, rows);
    const secondTrail = keyed(routePath(swapped, { stroke: accent, strokeWidth: 0.055 }), 'swapped');
    const asked = sideWords(s.drawing, [
      { text: FIRST.join(' '), mono: true },
      { text: swapped.join(' '), mono: true, bold: true },
      { text: `Both have ${binOf(swapped)} rights.` },
      { text: `${total} routes, one ball each.` },
      { text: 'Which bin fills highest?', bold: true },
    ]);
    await this.play(...fadeOut(first, ...said));
    s.keep(lattice, { describe: 'An arc for every hop a ball could make: two from each peg' });
    await this.play(new Create(lattice, { runTime: 1.2, lagRatio: 0.02 }));
    s.keep(secondTrail, { describe: `${FIRST.join('')} and ${swapped.join('')} meet after two turns and end in the middle bin` });
    await this.play(new Create(secondTrail, { runTime: 1.2, rateFunc: linear }));
    await s.enter(...asked);

    // 3. The pile: a token down each route, the bins growing from their floor, the count running up.
    await this.step('pile', {
      title: `The middle bin gets ${peak} balls, each edge bin ${edgeCount}`,
      line: `${answerOf(this)}.`,
      caption: `A random drop can repeat a route or miss one. Here we count routes exactly. One ball took each of the ${total} routes. ${peak} of those routes end in the middle bin while only ${edgeCount} ends in each edge bin. ${answerOf(this)}, and since every route is equally likely, a ball is ${peak / edgeCount} times as likely to finish in the middle as at the far left.`,
    });
    const full: BoardState = { rows, dropped: total, counts: totals, routes: [] };
    this.state = empty;
    await this.play(...fadeOut(trail, secondTrail, ...asked));
    const axes = binAxes(s.drawing, rows);
    const count = s.view(st => keyed(new Text(String(st.dropped).padStart(String(total).length, '0'), {
      fontSize: 1.6, color: ink, anchor: 'start', shaping: this.textShaping,
    }).moveTo([0.75, 1.5], [-1, 0]), 'dropped'));
    const flight = 1.5, lagRatio = 0.03, settle = 0.12;
    const landAt = all.map((_, i) => flight * (1 + i * lagRatio));
    const bins = totals.map((_, bin) => landAt.filter((_, i) => binOf(all[i]!) === bin));
    const pile = s.view(st => drawPile(s.drawing, axes, st.counts, bins, st.elapsed, settle));
    const counted = sideWords(s.drawing, [{ text: 'balls landed,' }, { text: 'one down every route' }], 0.45);
    await s.enter(count, pile, ...counted, { describe: () =>
      `${this.state.dropped} balls landed. Bins filled to ${this.state.counts.join(', ')} balls, left to right` });
    // Route i lands one flight after it starts. Count that same prefix of routes in every bin.
    const stream = new LaggedStart(all.map(route => new PulseAlongPath(ball(s.drawing), routePath(route),
      { runTime: flight, rateFunc: smooth })), { lagRatio });
    const runTime = stream.runTime + settle;
    await this.play(stream, tweenState(this, t => {
      if (t === 1) return full;
      const elapsed = t * runTime;
      const dropped = landAt.filter(time => time <= elapsed + 1e-9).length;
      return { rows, dropped, counts: pileAfter(rows, dropped), routes: [], elapsed };
    }, { views: [count, pile], runTime, rateFunc: linear }));
    const counts = drawCounts(s.drawing, rows, totals);
    const probability = sideWords(s.drawing, [{ text: middleLabel, bold: true }], -1.6);
    await s.enter(counts, ...probability, { runTime: 0.4 });

    // 4. Why: a bin is a number of rights, and a route is one order for them.
    const edge = all[0]!;
    // Show the same turns in three orders. The board's route list provides both extremes.
    const toMiddle = all.filter(route => binOf(route) === most);
    const alternating = Array.from({ length: rows }, (_, i): Turn => i % 2 ? 'L' : 'R');
    const examples = [toMiddle.at(-1)!, toMiddle[0]!, alternating];
    await this.step('paths', {
      title: `One way to reach the edge, ${peak} ways to reach the middle`,
      line: 'Make another route to the middle. Can you do the same at the edge?',
      caption: `Pick a middle route and swap a left and a right. With three rights it remains one of ${peak} routes to the middle bin. Now start with six lefts. Change one turn to a right. How many routes reach the next bin? Six, one for each choice.`,
    });
    this.state = { ...full, routes: [edge, ...examples] };
    await this.play(...fadeOut(count, ...counted, ...probability, lattice));
    const drawn = (route: Turn[], key: string, stroke: string, strokeWidth: number) => keyed(routePath(route, { stroke, strokeWidth }), key);
    const edgeRoute = drawn(edge, 'route:edge', ink, 0.08);
    const middleRoutes = examples.map((route) => drawn(route, `route:${route.join('')}`, accent, 0.05));
    const listed = sideWords(s.drawing, [
      { text: `Left edge bin: ${edgeCount} route`, gap: 0.14 },
      { text: edge.join(''), size: 0.64, mono: true, gap: 0.5 },
      { text: middleLabel, gap: 0.14 },
      ...examples.map((route) => ({ text: route.join(''), size: 0.64, mono: true, gap: 0.14 })),
      { text: `and ${peak - examples.length} more`, soft: true },
    ]);
    s.keep(edgeRoute, ...middleRoutes, { describe: `The one route to the left edge bin, down the left side, and three of the ${peak} routes to the middle bin` });
    await this.play(new Create(edgeRoute, { runTime: 0.8 }), new LaggedStart(middleRoutes.map((r) => new Create(r, { runTime: 0.8 })), { lagRatio: 0.5 }));
    await s.enter(...listed);

    // 5. The bell curve, laid over the pile: its area over three bins against the balls counted there.
    const estimate = m.edgeCurve > m.edgeExact ? 'More' : m.edgeCurve < m.edgeExact ? 'Less' : 'Exactly the same';
    await this.step('bell', {
      title: 'A bell curve fits the pile',
      line: `Bins inside the brace: ${pct(m.exact)} counted, ${pct(m.curve)} under the curve.`,
      predict: {
        prompt: 'At the left edge, does the curve give more or less than the one route we counted?',
        options: ['More', 'Less', 'Exactly the same'],
        answer: estimate,
      },
      caption: `The smooth line is the normal curve, the bell curve, drawn with the pile’s own middle and spread. It was not used to make the pile; it is laid over it. The three bins inside the brace hold ${m.middle} of the ${total} balls, ${pct(m.exact)}. The shaded area under the curve across the same three bins is ${pct(m.curve)} of the curve’s whole area: the same share to within a quarter of a percentage point.`,
    });
    this.state = { ...full, span: { lo: m.lo, hi: m.hi, middle: m.middle, exact: m.exact, curve: m.curve } };
    await this.play(...fadeOut(edgeRoute, ...middleRoutes, ...listed));
    const { curve, area, brace, held } = drawBell(s.drawing, axes, m);
    const shares = sideWords(s.drawing, [
      { text: 'Counted in the bins', soft: true, gap: 0.14 },
      { text: pct(m.exact), size: 0.8, bold: true, gap: 0.55 },
      { text: 'Under the curve', soft: true, gap: 0.14 },
      { text: pct(m.curve), size: 0.8, bold: true },
    ]);
    s.keep(curve, area, { describe: `A bell curve over the pile, shaded across the three middle bins` });
    await this.play(new Create(curve, { runTime: 1.2 }));
    await this.play(new FadeIn(area, { runTime: 0.5 }));
    await s.enter(brace, held, ...shares, { describe: `A brace under the three middle bins: ${m.middle} of ${total} balls, ${pct(m.exact)} counted and ${pct(m.curve)} under the curve` });

    // 6. Where the curve stops being right: the edge bin, and the bins the board does not have.
    await s.steps([
      {
        id: 'edges',
        title: 'At the edges the curve drifts from the count',
        line: 'The board ends at its last bin; the curve runs on past it.',
        caption: `${estimate}. The curve is an approximation. One route in ${total} reaches the left edge bin, ${pct(m.edgeExact, 2)} of the balls; the curve gives that bin ${pct(m.edgeCurve, 2)}. The curve also keeps going past the last bin, putting ${pct(m.beyond, 2)} of its area on each side where the board has no bins at all. Use the curve for the middle of a pile like this, and count routes at its edges.`,
        state: { ...full, tails: { beyond: m.beyond, edgeCurve: m.edgeCurve, edgeExact: m.edgeExact } } satisfies BoardState,
        draw: (st, s) => {
          const t = st.tails, total = st.dropped;
          const rows = [
            { label: `Left edge bin: ${st.counts[0]} route in ${total}`, value: t.edgeExact * 100, display: pct(t.edgeExact, 2) },
            { label: 'Left edge bin, under the curve', value: t.edgeCurve * 100, display: pct(t.edgeCurve, 2) },
            { label: 'Past the last bin, under the curve', value: t.beyond * 100, display: pct(t.beyond, 2) },
          ];
          return new Group(bars(s, rows, 2, { at: [-3.2, 2.1], key: 'edges' }));
        },
      },
    ]);
  }
}
