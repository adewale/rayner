import { Group, Transform, AnimationGroup, Succession, keyed } from '../../../src/index.ts';
import { rushFrom, thereAndBack } from '../../../extras/index.ts';
import type { ScheduledAnimation, VMobject } from '../../../src/index.ts';
import type { DrawContext, Choreography } from '../../../explain/index.ts';
import { explain } from '../../../explain/index.ts';
import { code } from '../../../explain/drawing.ts';
import { RATES, RATE_SETTING, TIMES, replay } from './example.ts';
import { CAPACITY, bucketStart, bucketRequest } from './model.ts';
import type { BucketState } from './model.ts';
import { counted, listed } from '../lib/format.ts';
import {
  CHIP_Y, SHELL_X, barAt, cappedAt, chipX, climb, climbTo, coin, drawArrivals, drawAxes, drawBucketLabel, drawChart, drawChips, drawComparison,
  drawGauge, drawLevel, drawReadout, drawShell, fmt, levelY, missingRing, name, startOf,
} from './picture.ts';

const CODE = [
  'function allow(now) {',
  '  tokens = min(5,',
  '    saved + (now - lastSpend) * rate)',
  '  if (tokens < 1) return 429',
  '  saved = tokens - 1',
  '  lastSpend = now',
  '  return 200',
  '}',
];
/** Code lines, by what they do: refill, refuse, spend. */
const REFILL = [1, 2] as const,
  REFUSE = [3, 3] as const,
  SPEND = [4, 6] as const;
const perSecond = (r: number) => `${r} token${r > 1 ? 's' : ''} a second`;

const START = startOf(CAPACITY);

const chartSays = ({ calls, rate }: BucketState) => {
  const refused = calls.flatMap((c, i) => (c.ok ? [] : [`${name(i)} at ${fmt(c.found)}`]));
  const capped = calls.flatMap((c, i) => {
    const full = cappedAt(calls[i - 1] ?? START, c, rate, CAPACITY);
    return full == null ? [] : [`The line reaches five at ${full} s and runs flat until ${name(i)} arrives at ${c.at} s`];
  });
  return !calls.length
    ? `A chart of tokens, 0 to ${CAPACITY}, against time, 0 to ${TIMES.at(-1)} s, with a dashed line at the one token a request needs`
    : `A chart of the balance over time: it climbs at ${rate} a second between calls and drops one token for each 200. ` +
        `Dots mark what R1–${name(calls.length - 1)} found; ` +
        (refused.length
          ? `${listed(refused)} ${refused.length > 1 ? 'are' : 'is'} under the one-token line and got 429`
          : 'none is under the one-token line') +
        capped.map((c) => `. ${c}`).join('');
};
const chipsSay = ({ calls, allowed, rejected }: BucketState) => {
  return (
    'Requests R1 to R10 at their arrival times: ' +
    (calls.length
      ? `${allowed} answered 200${rejected.length ? `, ${listed(rejected)} 429` : ''}${calls.length < TIMES.length ? `, ${TIMES.length - calls.length} waiting` : ''}`
      : 'none answered yet')
  );
};

function describe(state: BucketState, shown: { compare: boolean }) {
  if (shown.compare) return 'Requests R1 to R10, left to right. ' +
    RATES.map(replay).map(({ rate, rejected }) => `${rate} / s: ${listed(rejected)} ${rejected.length > 1 ? 'get' : 'gets'} 429; all other requests get 200`).join('. ') +
    `. The ${state.rate} / s row is outlined.`;
  return `The bucket, filled to ${fmt(state.tokens)} of ${CAPACITY} tokens. ${chartSays(state)}. ${chipsSay(state)}.`;
}

// The code panel is a view of the state: its bar is on the refill lines before any request,
// then on the lines that answered the last one, spend or refuse.
const litOf = (st: BucketState) => {
  const last = st.calls.at(-1);
  return !last ? { lines: REFILL, as: 'refill' } : last.ok ? { lines: SPEND, as: 'spend' } : { lines: REFUSE, as: 'refuse' };
};

function panelFor(state: BucketState, drawing: DrawContext) {
  const panel = code(drawing, CODE, {
    at: [2.15, -2.25, 7.75, 1.55], title: `bucket.allow(now), rate = ${state.rate}`,
    size: 0.22, lit: litOf(state),
  });
  keyed(panel.bar, 'code:bar');
  keyed(panel.code, 'code');
  keyed(panel.code.lines[1]!, 'balance:cap');
  return panel;
}

function draw(state: BucketState, drawing: DrawContext) {
  const colours = drawing.look;
  const { times, names } = drawArrivals(TIMES, colours);
  const { axes, need, needLabel } = drawAxes(TIMES.at(-1)!, CAPACITY, colours);
  return keyed(new Group(
    drawShell(colours), drawGauge(state, colours), drawBucketLabel(colours),
    axes, need, needLabel, drawChart(state, axes, TIMES.length - 1, colours),
    drawChips(state, TIMES.length, colours), ...times, ...names,
    panelFor(state, drawing), keyed(drawReadout(drawing, state), 'bucket:readout'),
  ), 'bucket:picture');
}

// Give the focus bar at least 0.3 s. A longer gap needs more screen time
// so even the fastest climb remains visible before the line flattens.
const refillSeconds = (before: BucketState, after: BucketState) =>
  Math.max(0.3, (after.lastRefill - before.lastRefill) * 0.075);
const ANSWER_S = 0.6;

function transition(c: Choreography, { before, after }: { before: BucketState; after: BucketState }, drawing: DrawContext) {
  const { rate } = before, colours = drawing.look;
  const refillTime = refillSeconds(before, after);
  const { axes } = drawAxes(TIMES.at(-1)!, CAPACITY, colours);
  const fill = (n: number) => drawLevel(n, CAPACITY, colours);
  const i = before.calls.length,
    call = after.calls[i]!,
    prev = before.calls.at(-1) ?? START,
    n = name(i);
  // Refill: one elapsed time drives the line's climb and the gauge from allow()'s own
  // formula, so the two agree at every frame, the corner where min(5, …) takes over included.
  const level = c.own('bucket:level');
  const rise = c.has(`balance:refill:${n}`, 'to') ? c.insert(`balance:refill:${n}`, c.to(`balance:refill:${n}`)) : null;
  const climbed = climb(prev, call, rate, CAPACITY);
  const balanceAt = (t: number) => (t >= call.at ? call.found : Math.min(CAPACITY, prev.after + (t - prev.at) * rate));
  const refill = c.follow(
    { from: prev.at, to: call.at, draw: (t) => (rise ? [fill(balanceAt(t)), climbTo(axes, climbed, t, colours.emphasis)] : fill(balanceAt(t))) },
    { targets: [level, ...(rise ? [rise] : [])], runTime: refillTime },
  );
  // The answer. A 200 takes the top token out of the bucket to the request, as the level
  // and the line drop by one; a 429 finds no whole token there, and the request turns red.
  const top = levelY(call.found, CAPACITY);
  // A 200 is written on the request only as the token lands there (0.45 s in), never before
  // its cause arrives; a 429 has no token to wait for.
  const chipOut = c.leave(`request:${n}`, { runTime: call.ok ? 0.3 : ANSWER_S });
  const chipIn = c.enter(`request:${n}`, {}, { runTime: call.ok ? 0.15 : ANSWER_S });
  const answer: ScheduledAnimation[] = [
    ...(call.ok ? [c.enter(`balance:spend:${n}`, { create: true }, { runTime: ANSWER_S })] : []),
    c.enter(`balance:found:${n}`, {}, { runTime: ANSWER_S }),
    new Transform(level, c.to('bucket:level'), { runTime: ANSWER_S }),
    chipOut,
    ...(call.ok ? [] : [chipIn]),
    c.morph('bucket:readout', { match: 'index', runTime: ANSWER_S }),
  ];
  if (call.ok) {
    const token = c.insert('bucket:token', coin([SHELL_X, top - 0.14], colours));
    answer.push(
      new Succession([
        new Transform(token, coin([SHELL_X, top - 0.14], colours), { runTime: 0.18 }),
        // rushFrom: the token is sent off, leaving the bucket at full speed and easing into the request.
        new Transform(token, coin([chipX(i), CHIP_Y], colours), { runTime: 0.27, rateFunc: rushFrom }),
        new AnimationGroup([c.leave('bucket:token', { runTime: 0.15 }), chipIn]),
      ]),
    );
  } else {
    const ring = (opacity: number) => missingRing(opacity, call.found, CAPACITY, colours);
    const missing = c.insert('bucket:missing', ring(0));
    // thereAndBack: the request looks for a token where one would be and comes back empty: the empty ring
    // shows and goes in one there-and-back, and is gone by the end of the answer.
    answer.push(new Succession([new Transform(missing, ring(1), { runTime: 0.58, rateFunc: thereAndBack }), c.leave('bucket:missing', { runTime: 0.02 })]));
  }
  // The focus bar follows allow(): on the refill lines while the bucket refills, then on the
  // line that answered.
  const bar = c.own('code:bar');
  return new Succession([
    new AnimationGroup([refill, new Transform(bar, barAt(panelFor(after, drawing), REFILL), { runTime: refillTime })]),
    new AnimationGroup([
      ...answer,
      new Transform(bar, c.to('code:bar'), { runTime: ANSWER_S }),
      c.rest({ runTime: ANSWER_S }),
    ]),
  ]);
}

export default explain({
  meta: {
    sources: [
      'https://github.com/ivarvong/lantern/blob/2c7bad5/scenes/token-bucket.ts',
      // The oracle: oracle/ runs the five-second reference schedule through rate.Limiter.
      'https://pkg.go.dev/golang.org/x/time@v0.15.0/rate',
      'https://www.rfc-editor.org/rfc/rfc6585#section-4',
    ],
    // The readout's own words, which the captions use too.
    watch: [{ source: 'model', key: "tokens", label: 'Tokens left' }, { source: 'model', key: "allowed", label: 'Accepted' }, { source: 'model', key: "rejected", label: 'Rejected' }] as const,
    claims: [
      { says: 'A burst can spend only the tokens saved up, and only elapsed time adds more', test: 'model.test.ts: a burst can spend only the tokens saved up' },
      { says: 'R6 is refused at every rate', test: 'model.test.ts: R6 is refused at every refill rate' },
      { says: 'R10 is accepted at every rate', test: 'model.test.ts: R10 is accepted at the three offered rates and refused below the first-token threshold' },
    ],
  },
  settings: [RATE_SETTING],
  headingSize: 0.6, style: 'github-dark',
  model: (options) => bucketStart(Number(options.rate)),
  shown: { compare: false },
  draw, describe, transition,
  events: ['request'],
  next: st => bucketRequest(st, TIMES[st.calls.length] ?? TIMES.at(-1)!),
  bound: st => st.calls.length >= TIMES.length ? `The client sends ${TIMES.length} requests` : undefined,
  runTime: ({ before, after }) => refillSeconds(before, after) + ANSWER_S,
  narrative(say) {
    const { rate } = this.state;
    // The claim the shared scale makes, checked on every frame by rayner check: wherever the balance
    // line has got to, refilling or spending, the bucket's level stands at the same height. The line's
    // tip is the drawn end furthest along in time; at equal times, the one drawn last.
    this.addInvariant('the bucket stands where the balance line ends', (scene) => {
      const gauge = scene.find('bucket:level');
      if (!gauge || gauge.style.opacity <= 0) return;
      let tip: [number, number] | null = null;
      for (const m of scene.findAll((k) => k.startsWith('balance:refill:') || k.startsWith('balance:spend:'))) {
        const shown = m.style.drawFraction ?? 1;
        if (m.style.opacity <= 0 || shown <= 0) continue;
        const p = (m as VMobject).pointFromProportion(shown);
        if (!tip || p[0] >= tip[0] - 1e-6) tip = [p[0], p[1]];
      }
      if (!tip) return;
      const top = gauge.box()![3];
      // The exact zero baseline and the line's endpoint agree within geometry rounding.
      return Math.abs(top - tip[1]) <= 0.002 || `the bucket's top is at ${top.toFixed(3)}, the line ends at ${tip[1].toFixed(3)}`;
    });

    say('balance', {
      title: 'Six requests arrive together',
      line: 'Predict: R1–R6 arrive at the same instant. How many get 200?',
      // No time elapses during the burst. Only the initial tokens can be spent.
      predict: { options: ['4', '5', '6'], answer: String(Math.min(this.state.tokens, 6)) },
      caption:
        'A client has been quiet long enough to fill its bucket. Six requests arrive before the clock advances. It starts full at five tokens. A request with at least one token available spends one and gets 200 (OK). Below the 1 token line the server refuses it immediately with 429 (Too Many Requests). A refusal spends nothing. The balance must cover the entire burst.',
    });

    // The same ten arrivals drive predictions and the three rows of the comparison.
    const requests = TIMES.map(() => 'request' as const);
    const runs = RATES.map(replay);
    const run = (r: number) => runs.find(st => st.rate === r)!;
    const { calls: plan, responses } = run(rate);

    const f = (i: number) => fmt(plan[i]!.found);
    const tokens = (n: number) => counted(n, 'token', { digits: 1 });
    const r7 = plan[6]!,
      r9 = plan[8]!,
      r10 = plan[9]!;
    const code7 = responses[6]!;
    const halfSecond = runs.map(st => `${tokens(st.calls[6]!.found)} at ${st.rate} a second (${st.responses[6]})`);
    // Which of R7–R9 found under one token, with the balance each one found.
    const low = [6, 7, 8].filter((i) => !plan[i]!.ok),
      lowNames = low.map((i) => `${name(i)} (${f(i)})`).join(' and ');
    const verdict = !low.length
      ? 'All three dots stay at or above the 1 token line, so all three get 200.'
      : `${lowNames} ${low.length > 1 ? 'are' : 'is'} under the 1 token line, so ${low.length > 1 ? 'they get' : 'it gets'} 429.`;
    // The long wait: what refill would add without the cap, and when the balance reaches five.
    const wait = r10.at - r9.at,
      uncapped = r9.after + wait * rate,
      fullAt = cappedAt(r9, r10, rate, CAPACITY);
    const found = runs.map(st => st.calls[9]!.found);
    // The rates at which the same wait would pass five, for the case where this one does not.
    const capped = runs.filter(st => cappedAt(st.calls[8]!, st.calls[9]!, st.rate, st.capacity) !== null).map(st => st.rate);

    say('burst', {
      send: requests.slice(0, 6), opening: ['request:R5', 'request:R6', 'name:R5', 'name:R6'],
      title: 'Five requests empty the bucket',
      line: 'Predict: R7 arrives half a second later, at 0.5 s. 200 or 429?',
      caption: `R1 through R5 spend one token each. R6 arrives at the same instant and finds ${f(5)}, so it gets 429. A burst can spend only the tokens saved up, and only elapsed time adds more. No timer needs to tick. On arrival, multiply the seconds since the last spend by the refill rate, here ${perSecond(rate)}. Add that credit to the balance left then, up to five. Can half a second earn a whole token?`,
      predict: { options: ['200', '429'], answer: String(code7) },
    });

    say('refill', {
      send: requests.slice(6, 9),
      opening: ['balance:refill:R7', 'balance:found:R7', 'balance:spend:R7', 'balance:found:R7:value', 'balance:tag:R6'],
      title: `R7 gets ${code7}. It finds ${tokens(r7.found)} after half a second`,
      predict: {
        prompt: `R9 leaves ${tokens(r9.after)}. After ${wait} seconds at ${perSecond(rate)}, how many tokens will R10 find?`,
        options: [...new Set([r10.after, ...found, CAPACITY, uncapped])].sort((a, b) => a - b).map(String),
        answer: String(r10.found),
      },
      line: `R8 finds ${f(7)} at 1 s and spends one. R9 finds ${f(8)} at the same instant and gets ${responses[8]}.`,
      caption: `Dots show each arrival’s balance. In half a second R7 earns ${listed(halfSecond)}. ${r7.ok ? 'Here R7 spends one.' : 'A refusal leaves its credit for R8.'} R9 gets exactly what R8 leaves because no time passes between them. ${verdict} The gauge shows ${tokens(r9.after)} after R9.`,
    });

    const empty = TIMES.slice(0, 6).reduce(bucketRequest, bucketStart(rate));
    // From the same empty bucket after R6, vary only the wait before another six arrive together.
    const burstAfter = (seconds: number) => Array.from({ length: 6 }, () => empty.lastRefill + seconds).reduce(bucketRequest, empty).allowed - empty.allowed;
    const retry = `Suppose six more requests arrive together after the first burst leaves the bucket empty. At ${perSecond(rate)}, the bucket admits ${burstAfter(1)} of six after 1 s and ${burstAfter(4)} of six after 4 s.`;
    const slow = replay(0.1);
    say('later', {
      send: requests.slice(9), live: true,
      predict: {
        prompt: 'Keep the same arrivals. At 0.1 token per second, which request first changes from 200 to 429 compared with 1 per second?',
        options: ['R6', 'R7', 'R8', 'R10'],
        answer: name(slow.calls.findIndex((call, i) => !call.ok && run(1).calls[i]!.ok)),
      },
      title: fullAt !== null
        ? `R10 waits ${wait} s, but the bucket stops at ${r10.found} tokens`
        : `R10 waits ${wait} s and finds ${r10.found} tokens`,
      line: fullAt !== null
        ? 'The line runs flat along five: min(5, …) throws the rest away.'
        : r10.found === CAPACITY ? 'The line reaches five just as R10 arrives.' : `The line climbs to ${fmt(uncapped)}, under the cap of five.`,
      caption: fullAt !== null
        ? `R9 left ${r9.after}. The ${wait} s wait would bring the balance to ${uncapped}, but it hits the cap of five at ${fullAt} s and the line runs flat. R10 spends one and leaves ${r10.after}. ${retry}`
        : `R9 left ${r9.after}. The ${wait} s wait brings the balance to ${uncapped}. R10 spends one and leaves ${r10.after}.${capped.length ? ` At ${listed(capped.map(perSecond))} the same wait fills the bucket to five.` : ''} ${retry}`,
    });

    // A slower refill cannot earn even one token between the burst and R10.
    // The curves explain refill in earlier steps. End on a large comparison of
    // their outcomes, so a phone reader sees all three rates together.
    say('trace', {
      shown: { compare: true },
      draw: (state, drawing) => keyed(new Group(
        keyed(drawComparison(runs, state, drawing.look), 'bucket:readout'),
      ), 'bucket:picture'),
      title: 'The same ten requests at 1, 2 and 4 tokens a second',
      line: `429s at 4 / s: ${listed(run(4).rejected)}; at 1 / s: ${listed(run(1).rejected)}.`,
      caption: `Circles mean 200, crosses 429. R6 is refused at every rate because the burst leaves no time to refill. R10 is accepted at every rate shown. After waiting ${wait} seconds, it finds at least ${Math.min(...found)} tokens. A slower refill changes that last result. R7 already failed at 1 per second. R8 changes first, with just ${slow.calls[7]!.found} token at 1 s. Even R10 finds only ${slow.calls[9]!.found} at ${r10.at} s. A request needs a whole token.`,
    });
  },
});
