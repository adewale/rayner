import { Group, Text, smooth, keyed } from '../../../src/index.ts';
import { explain } from '../../../explain/index.ts';
import type { DrawContext } from '../../../explain/index.ts';
import { bars } from '../../../explain/drawing.ts';
import { FIRST, ROWS, binOf, boardStory, pileAfter, routes, routesTo } from './model.ts';
import type { BoardState, Turn } from './model.ts';
import { ball, binAxes, drawBell, drawBoard, drawCounts, drawLattice, drawPile, hops, routePath, sideWords } from './picture.ts';
import { percent } from '../lib/format.ts';
import { checkedBy } from '../lib/claims.ts';

export default explain({
  meta: {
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
  },
  style: 'github-light', headingSize: 0.6,
  model: (): BoardState => ({ rows: ROWS, dropped: 0, counts: Array<number>(ROWS + 1).fill(0), routes: [] }),
  narrative(say) {
    const m = boardStory(), { rows, most, counts: totals, total } = m;
    const all = routes(rows), rights = binOf(FIRST);
    if (rows !== 6 || FIRST.length !== rows || rights !== most || FIRST[0] === FIRST[1]) {
      throw new Error('Galton Board needs six rows and a middle-bin route with opposite first turns. Check ROWS and FIRST.');
    }
    const peak = totals[most]!, edgeCount = totals[0]!;
    const middleLabel = `Middle bin: ${peak}/${total}`;
    const empty = this.state;
    const pct = (x: number, digits = 1) => percent(x, { digits });

    const short = routesTo(3, 1);
    const small = { rows: 3, dropped: 0, counts: [0, 0, 0, 0], routes: short };
    const swapped = [FIRST[1]!, FIRST[0]!, ...FIRST.slice(2)];
    const dropTime = 0.42 * hops(FIRST).length;
    const single: BoardState = { ...empty, routes: [[...FIRST]] };
    const landed = { ...single, dropped: 1, counts: empty.counts.map((_, k) => k === rights ? 1 : 0) };
    const compare = { ...empty, routes: [[...FIRST], swapped] };
    const full: BoardState = { rows, dropped: total, counts: totals, routes: [] };
    // These shapes stay fixed for a run. Wait for the drawing context to supply their style.
    let axes: ReturnType<typeof binAxes> | undefined;
    let lattice: Group | undefined;
    const scale = (d: DrawContext) => axes ??= binAxes(d, rows);
    const paths = all.map(route => routePath(route));
    // One launch every 3% of a flight. Each arrival adds a chip, then its colour settles.
    const flight = 1.5, settle = 0.12;
    const landAt = all.map((_, i) => flight * (1 + i * 0.03));
    const bins = totals.map((_, bin) => landAt.filter((_, i) => binOf(all[i]!) === bin));
    const reveal = landAt.at(-1)! + settle;
    const pileTime = reveal + 0.4;
    const arrivals = (t: number): BoardState => {
      if (t === 1) return full;
      const elapsed = t * pileTime;
      const dropped = landAt.filter(time => time <= elapsed + 1e-9).length;
      return { ...empty, dropped, counts: pileAfter(rows, dropped), elapsed };
    };

    const toMiddle = all.filter(route => binOf(route) === most);
    const alternating = Array.from({ length: rows }, (_, i): Turn => i % 2 ? 'L' : 'R');
    const examples = { ...full, routes: [all[0]!, toMiddle.at(-1)!, toMiddle[0]!, alternating] };
    const estimate = m.edgeCurve > m.edgeExact ? 'More' : m.edgeCurve < m.edgeExact ? 'Less' : 'Exactly the same';
    const fit = { ...full, span: { lo: m.lo, hi: m.hi, middle: m.middle, exact: m.exact, curve: m.curve } };

    const trail = (d: DrawContext, route: Turn[]) => keyed(routePath(route, { stroke: d.look.soft, strokeWidth: 0.04 }), 'trail');
    const firstBall = (st: BoardState, d: DrawContext) => {
      const route = st.routes[0]!, rights = binOf(route);
      const firstHops = hops(route);
      // Each hop takes the same time, but the last fall is much longer.
      // Reveal the trail to the ball, measuring distance along the actual path.
      const lengths = firstHops.map(hop => hop.arcLength());
      const distance = lengths.reduce((sum, length) => sum + length);
      const fraction = (st.elapsed ?? dropTime) / dropTime;
      const hopsTaken = fraction * firstHops.length;
      const i = Math.min(Math.floor(hopsTaken), firstHops.length - 1);
      const traversed = lengths.slice(0, i).reduce((sum, length) => sum + length, 0) + (hopsTaken - i) * lengths[i]!;
      return new Group(drawBoard(d, st.rows),
        keyed(ball(d, firstHops[i]!.pointFromProportion(hopsTaken - i)), 'ball'),
        ...sideWords(d, [
          { text: 'This ball’s turns', soft: true },
          { text: route.join(' '), size: 0.8, bold: true, mono: true },
          { text: `${rights} right, ${st.rows - rights} left` },
        ]),
        trail(d, route).setStyle({ drawFraction: traversed / distance }),
      );
    };
    const prediction = (st: BoardState, d: DrawContext) => {
      const elapsed = st.elapsed ?? 3.4;
      const route = st.routes[0]!, swapped = st.routes[1]!;
      const arcs = drawLattice(d, st.rows);
      arcs.children.forEach((arc, i) => arc.setStyle({
        drawFraction: smooth(elapsed / 1.2 * (1 + 0.02 * (arcs.children.length - 1)) - i * 0.02),
      }));
      const other = keyed(routePath(swapped, { stroke: d.look.emphasis, strokeWidth: 0.055 }), 'swapped');
      other.style.drawFraction = Math.min(1, Math.max(0, (elapsed - 1.2) / 1.2));
      const asked = sideWords(d, [
        { text: route.join(' '), mono: true },
        { text: swapped.join(' '), mono: true, bold: true },
        { text: `Both have ${binOf(swapped)} rights.` },
        { text: `${2 ** st.rows} routes, one ball each.` },
        { text: 'Which bin fills highest?', bold: true },
      ]);
      return new Group(drawBoard(d, st.rows), trail(d, route), arcs, other, new Group(...asked).setOpacity(smooth(elapsed - 2.4)));
    };
    const pile = (st: BoardState, d: DrawContext) => drawPile(d, scale(d), st.counts, bins, st.elapsed, settle);
    const stream = (st: BoardState, d: DrawContext) => {
      const elapsed = st.elapsed ?? pileTime;
      const beads = paths.map((path, i) => {
        const progress = smooth(1 + (elapsed - landAt[i]!) / flight);
        return keyed(ball(d, path.pointFromProportion(progress), Math.sin(Math.PI * progress)), 'bead:' + i);
      });
      const unit = keyed(new Group(...sideWords(d, [
        { text: `of ${total} balls landed` }, { text: 'One ball per route' },
      ], 0.45)), 'landing-unit');
      const count = keyed(new Text(String(st.dropped).padStart(String(total).length, '0'), {
        fontSize: 1.6, color: d.look.ink, font: 'mono', shaping: d.shaping,
      }).moveTo([unit.center()[0], 1.5]), 'dropped');
      const readout = new Group(count, unit).setOpacity(smooth(elapsed / 0.35));
      const opacity = smooth((elapsed - reveal) / 0.4);
      return new Group(drawBoard(d, rows), (lattice ??= drawLattice(d, rows)).copy(), pile(st, d), readout,
        ...beads, drawCounts(d, rows, totals).setOpacity(opacity),
        ...sideWords(d, [{ text: middleLabel, bold: true }], -1.6).map(word => word.setOpacity(opacity)));
    };
    const comparison = (st: BoardState, d: DrawContext) => {
      const elapsed = st.elapsed ?? 2.6;
      const edge = st.routes[0]!, middle = st.routes.slice(1);
      const lines = st.routes.map((route, i) => {
        const path = routePath(route, { stroke: i ? d.look.emphasis : d.look.ink, strokeWidth: i ? 0.05 : 0.08 });
        path.style.drawFraction = smooth((elapsed - Math.max(0, i - 1) * 0.4) / 0.8);
        return keyed(path, i ? 'route:' + route.join('') : 'route:edge');
      });
      const listed = sideWords(d, [
        { text: `Left edge bin: ${edgeCount} route`, gap: 0.14 },
        { text: edge.join(''), size: 0.64, mono: true, gap: 0.5 },
        { text: middleLabel, gap: 0.14 },
        ...middle.map(route => ({ text: route.join(''), size: 0.64, mono: true, gap: 0.14 })),
        { text: `and ${peak - middle.length} more`, soft: true },
      ]);
      return new Group(drawBoard(d, rows), pile(full, d), drawCounts(d, rows, st.counts), ...lines, new Group(...listed).setOpacity(smooth(elapsed - 1.6)));
    };
    const bell = (st: BoardState, d: DrawContext) => {
      const elapsed = st.elapsed ?? 2.7;
      const { curve, area, brace, held } = drawBell(d, scale(d), m);
      const shares = sideWords(d, [
        { text: 'Counted in the bins', soft: true, gap: 0.14 },
        { text: pct(m.exact), size: 0.8, bold: true, gap: 0.55 },
        { text: 'Under the curve', soft: true, gap: 0.14 },
        { text: pct(m.curve), size: 0.8, bold: true },
      ]);
      curve.style.drawFraction = smooth(elapsed / 1.2);
      return new Group(drawBoard(d, rows), pile(full, d), drawCounts(d, rows, st.counts), curve,
        area.setOpacity(smooth((elapsed - 1.2) / 0.5)),
        new Group(brace, held, ...shares).setOpacity(smooth(elapsed - 1.7)));
    };

    say('three', {
      title: 'Three turns. Find every way to reach the second bin.',
      line: 'Trace a route with your finger. L means left and R means right.',
      caption: 'A ball turns left or right at each peg. Three left turns carry it to the edge. The next bin takes two left turns and one right. The path shown takes its right turn last. The bin records how many turns went right, but it forgets when they happened.',
      predict: { prompt: 'How many routes finish in that bin?', options: ['1', '2', '3', '4'], answer: String(short.length) },
      example: { ...small, routes: [short[0]!] },
      draw: (st, d) => new Group(drawBoard(d, st.rows), drawLattice(d, st.rows),
        keyed(routePath(st.routes[0]!, { stroke: d.look.emphasis, strokeWidth: 0.055 }), 'example'),
        ...sideWords(d, [{ text: st.routes[0]!.join(' '), mono: true }, { text: 'One right turn.' }, { text: 'Where else can it go?' }])),
      describe: () => 'LLR ends in the second of four bins. Faint arcs show the available turns.',
    });
    say('orders', {
      title: `${short.length} routes, one destination`,
      line: 'Move R one place earlier each time.',
      caption: 'LLR, LRL and RLL all reach the second bin. In LRL and RLL the paths meet again after two turns. Cover the top two rows. Can you still tell which of those two routes the ball took? Both finish with the same left turn, so the count at that bin must include both histories.',
      example: small,
      draw: (st, d) => new Group(drawBoard(d, st.rows),
        ...st.routes.map(route => keyed(routePath(route, { stroke: d.look.emphasis, strokeWidth: 0.055 }), route.join(''))),
        ...sideWords(d, st.routes.map(route => ({ text: route.join(' '), mono: true })))),
      describe: () => 'LLR, LRL and RLL all end in the second bin.',
    });
    say('drop', {
      title: 'One ball, six coin flips',
      line: 'At every peg the ball goes left or right.',
      predict: {
        prompt: `Swap the first two turns of ${FIRST.join('')}. Where does the ball land?`,
        options: ['Same bin', 'Different bin'],
        answer: binOf(swapped) === rights ? 'Same bin' : 'Different bin',
      },
      caption: `At each peg a ball is equally likely to turn left or right. Follow its six turns down to one of seven bins. This ball went right ${rights} times and left ${rows - rights} times. It landed in the middle.`,
      stateAt: t => t === 1 ? landed : { ...single, elapsed: t * dropTime }, runTime: dropTime, draw: firstBall,
      describe: st => st.dropped
        ? `${st.routes[0]!.join('')} ends in bin ${binOf(st.routes[0]!) + 1} of ${st.rows + 1}.`
        : `The ball is following ${st.routes[0]!.join('')}.`,
    });
    say('predict', {
      title: 'One ball down every route: which bin fills highest?',
      line: 'Predict: an edge bin, the middle bin, or all the same?',
      caption: `One left and one right cancel in either order. Each turn doubles the possible routes. Six turns give ${total}, each as likely as any other. The arcs show every hop a ball could make. Drop exactly one ball down each of the ${total} routes. Which bin fills highest?`,
      // The reader commits before the balls drop; the answer is the model's fullest bin.
      predict: {
        options: ['An edge bin', 'The middle bin', 'All bins the same'],
        answer: new Set(totals).size === 1 ? 'All bins the same' : most === rows / 2 ? 'The middle bin' : 'An edge bin',
      },
      stateAt: t => t === 1 ? compare : { ...compare, elapsed: t * 3.4 }, runTime: 3.4, draw: prediction,
      describe: st => (st.elapsed ?? Infinity) < 1.2
        ? `The arcs show the possible turns around ${st.routes[0]!.join('')}.`
        : `${st.routes[0]!.join('')} and ${st.routes[1]!.join('')} meet after two turns and end in bin ${binOf(st.routes[1]!) + 1} of ${st.rows + 1}.`,
    });
    say('pile', {
      title: `The middle bin gets ${peak} balls, each edge bin ${edgeCount}`,
      line: `${this.answer}.`,
      caption: `A random drop can repeat a route or miss one. Here we count routes exactly. One ball took each of the ${total} routes. ${peak} of those routes end in the middle bin while only ${edgeCount} ends in each edge bin. ${this.answer}, and since every route is equally likely, a ball is ${peak / edgeCount} times as likely to finish in the middle as at the far left.`,
      stateAt: arrivals, runTime: pileTime, draw: stream,
      describe: st => `${st.dropped} balls landed. Bins filled to ${st.counts.join(', ')} balls, left to right.`,
    });
    say('paths', {
      title: `One way to reach the edge, ${peak} ways to reach the middle`,
      line: 'Make another route to the middle. Can you do the same at the edge?',
      caption: `Swapping a left and a right changes a route but leaves its destination alone. The middle bin has ${peak} such routes. At the edge there is just one, six lefts. Changing any one of those turns gives six ways into the next bin. The growing pile in the middle starts with that freedom to change the order.`,
      stateAt: t => t === 1 ? examples : { ...examples, elapsed: t * 2.6 }, runTime: 2.6, draw: comparison,
      describe: st => (st.elapsed ?? Infinity) < 1.6
        ? 'The left edge route goes left at every peg. Trace the other routes to the middle.'
        : 'The one route to the left edge bin and three of the routes to the middle bin.',
    });
    say('bell', {
      title: 'A bell curve fits the pile',
      line: `Bins inside the brace: ${pct(m.exact)} counted, ${pct(m.curve)} under the curve.`,
      predict: {
        prompt: 'At the left edge, does the curve give more or less than the one route we counted?',
        options: ['More', 'Less', 'Exactly the same'],
        answer: estimate,
      },
      caption: `The smooth line is the normal curve, the bell curve, drawn with the pile’s own middle and spread. It was not used to make the pile; it is laid over it. The three bins inside the brace hold ${m.middle} of the ${total} balls, ${pct(m.exact)}. The shaded area under the curve across the same three bins is ${pct(m.curve)} of the curve’s whole area: the same share to within a quarter of a percentage point.`,
      stateAt: t => t === 1 ? fit : { ...fit, elapsed: t * 2.7 }, runTime: 2.7, draw: bell,
      describe: st => (st.elapsed ?? Infinity) < 1.7
        ? 'The normal curve follows the outline of the pile.'
        : `The brace spans ${st.span!.middle} of ${st.dropped} balls, ${pct(st.span!.exact)} counted and ${pct(st.span!.curve)} under the curve.`,
    });
    say('edges', {
      title: 'At the edges the curve drifts from the count',
      line: 'The board ends at its last bin; the curve runs on past it.',
      caption: `${estimate}. The curve is an approximation. One route in ${total} reaches the left edge bin, ${pct(m.edgeExact, 2)} of the balls; the curve gives that bin ${pct(m.edgeCurve, 2)}. The curve also keeps going past the last bin, putting ${pct(m.beyond, 2)} of its area on each side where the board has no bins at all. Use the curve for the middle of a pile like this, and count routes at its edges.`,
      example: { ...full, tails: { beyond: m.beyond, edgeCurve: m.edgeCurve, edgeExact: m.edgeExact } } satisfies BoardState,
      draw: (st, s) => {
        const t = st.tails, total = st.dropped;
        const rows = [
          { label: `Left edge bin: ${st.counts[0]} route in ${total}`, value: t.edgeExact * 100, display: pct(t.edgeExact, 2) },
          { label: 'Left edge bin, under the curve', value: t.edgeCurve * 100, display: pct(t.edgeCurve, 2) },
          { label: 'Past the last bin, under the curve', value: t.beyond * 100, display: pct(t.beyond, 2) },
        ];
        return new Group(bars(s, rows, 2, { at: [-3.2, 2.1], key: 'edges' }));
      },
    });
  },
});
