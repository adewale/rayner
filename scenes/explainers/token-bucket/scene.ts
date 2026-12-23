import { Group, Transform, AnimationGroup, Succession, keyed } from '../../../src/index.ts';
import { rushFrom, thereAndBack } from '../../../extras/index.ts';
import type { ScheduledAnimation, VMobject } from '../../../src/index.ts';
import type { DrawContext, Choreography } from '../../../explain/drawing.ts';
import { explain } from '../../../explain/index.ts';
import { code } from '../../../explain/drawing.ts';
import { RATES, RATE_SETTING, TIMES, replay } from './example.ts';
import { CAPACITY, bucketStart, bucketRequest } from './model.ts';
import type { BucketState } from './model.ts';
import { counted, listed } from '../lib/format.ts';
import {
  CHIP_Y, SHELL_X, barAt, cappedAt, chipX, climb, climbTo, coin, drawArrivals, drawAxes, drawBurst, drawBucketLabel, drawChart, drawComparison,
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
  return !calls.at(-1)?.at
    ? `Six requests share a clock fixed at 0 s. Five intervals mark the bucket’s capacity${refused.length ? '. ' + listed(refused) + ' is under the one-token line and got 429' : ''}`
    : `A chart of the balance over time: it climbs at ${rate} a second between calls and drops one token for each 200. ` +
        `Dots mark what R1–${name(calls.length - 1)} found; ` +
        (refused.length
          ? `${listed(refused)} ${refused.length > 1 ? 'are' : 'is'} under the one-token line and got 429`
          : 'none is under the one-token line') +
        capped.map((c) => `. ${c}`).join('');
};
const chipsSay = ({ calls, allowed, rejected }: BucketState) => {
  const count = calls.at(-1)?.at ? TIMES.length : 6;
  return (
    (calls.at(-1)?.at ? 'The first six results are on the chart. R7 to R10 show their arrival times. Overall: ' : 'R1 to R6: ') +
    (calls.length
      ? `${allowed} answered 200${rejected.length ? `, ${listed(rejected)} 429` : ''}${calls.length < count ? `, ${count - calls.length} waiting` : ''}`
      : 'none answered yet')
  );
};

function describe(state: BucketState, shown: { compare: boolean }) {
  if (shown.compare) return 'Requests R1 to R10, left to right. ' +
    RATES.map(replay).map(({ rate, rejected }) => `${rate} / s: ${listed(rejected)} ${rejected.length > 1 ? 'get' : 'gets'} 429; all other requests get 200`).join('. ') +
    `. The ${state.rate} / s row is outlined.`;
  return `The bucket, filled to ${fmt(state.tokens)} of ${CAPACITY} tokens. ${chartSays(state)}. ${chipsSay(state)}.`;
}

// The calculation first matters when the clock advances. At rest, light
// the branch that gave the latest request its response.
function panelFor(state: BucketState, drawing: DrawContext) {
  const panel = code(drawing, CODE, {
    at: [2.15, -2.14, 7.75, 1.10],
    size: 0.23, fitHeight: true, lit: state.calls.at(-1)!.ok ? { lines: SPEND, as: 'spend' } : { lines: REFUSE, as: 'refuse' },
  });
  keyed(panel.panel, 'code:panel');
  keyed(panel.bar, 'code:bar');
  keyed(panel.code, 'code');
  keyed(panel.code.lines[1]!, 'balance:cap');
  return panel;
}

function draw(state: BucketState, drawing: DrawContext) {
  const colours = drawing.look;
  const burst = state.lastRefill === 0;
  const arrivals = burst ? TIMES.slice(0, 6) : TIMES.slice(6);
  const { axes, need, needLabel } = drawAxes(TIMES.at(-1)!, CAPACITY, colours);
  return keyed(new Group(
    drawShell(colours), drawGauge(state, colours), drawBucketLabel(colours, burst),
    ...(burst ? drawBurst(state, colours) : [
      new Group(
        keyed(new Group(axes, need, needLabel), 'balance:axes'),
        drawChart(state, axes, TIMES.length - 1, colours),
      ),
    ]),
    ...drawArrivals(state, arrivals, burst ? 0 : 6, colours),
    ...(burst ? [] : [panelFor(state, drawing)]), keyed(drawReadout(drawing, state), 'bucket:readout'),
  ), 'bucket:picture');
}

// Pause briefly on simultaneous arrivals without moving the bar back to refill.
// A longer gap needs more screen time so the climb is visible before the cap.
const refillSeconds = (before: BucketState, after: BucketState) =>
  after.lastRefill === before.lastRefill ? 0.08 : Math.max(0.65, (after.lastRefill - before.lastRefill) * 0.3);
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
  const chipOut = c.has(`request:${n}`, 'from') ? [c.leave(`request:${n}`, { runTime: call.ok ? 0.3 : ANSWER_S })] : [];
  const chipIn = c.enter(`request:${n}`, {}, { runTime: call.ok ? 0.15 : ANSWER_S });
  // The first elapsed interval opens the chart in the space vacated by the burst count.
  const clear = i === 6 ? ['burst:clock', 'burst:scale', 'bucket:readout'].map(key => c.leave(key, { runTime: 0.22 })) : [];
  const answer: ScheduledAnimation[] = [
    ...(call.at > 0 && call.ok ? [c.enter(`balance:spend:${n}`, { create: true }, { runTime: ANSWER_S })] : []),
    ...(call.at > 0 ? [c.enter(`balance:found:${n}`, {}, { runTime: ANSWER_S })] : []),
    new Transform(level, c.to('bucket:level'), { runTime: ANSWER_S }),
    ...chipOut,
    ...(call.ok ? [] : [chipIn]),
    ...(i === 6 ? [] : [c.morph('bucket:readout', { match: 'index', runTime: ANSWER_S })]),
  ];
  // R7 introduces the history and the later arrivals. Keep their labels clear
  // of the moving token, then reveal the new ledger alongside the answer.
  const finish = i === 6 ? [
    c.enter('bucket:readout', {}, { runTime: 0.15 }),
    c.enter('balance:found:R7:value', {}, { runTime: 0.15 }),
  ] : [];
  if (call.ok) {
    const token = c.insert('bucket:token', coin([SHELL_X, top - 0.14], colours));
    answer.push(
      new Succession([
        new Transform(token, coin([SHELL_X, top - 0.14], colours), { runTime: 0.18 }),
        // rushFrom: the token is sent off, leaving the bucket at full speed and easing into the request.
        new Transform(token, coin([chipX(i), CHIP_Y], colours), { runTime: 0.27, rateFunc: rushFrom }),
        new AnimationGroup([c.leave('bucket:token', { runTime: 0.15 }), chipIn, ...finish]),
      ]),
    );
  } else {
    answer.push(...finish);
    const ring = (opacity: number) => missingRing(opacity, call.found, CAPACITY, colours);
    const missing = c.insert('bucket:missing', ring(0));
    // thereAndBack: the request looks for a token where one would be and comes back empty: the empty ring
    // shows and goes in one there-and-back, and is gone by the end of the answer.
    answer.push(new Succession([new Transform(missing, ring(1), { runTime: 0.58, rateFunc: thereAndBack }), c.leave('bucket:missing', { runTime: 0.02 })]));
  }
  // The focus bar follows allow(): on the refill lines while the bucket refills, then on the
  // line that answered.
  const bar = call.at === 0 ? null : i === 6
    ? c.insert('code:bar', barAt(panelFor(after, drawing), REFILL))
    : c.own('code:bar');
  return new Succession([
    ...(clear.length ? [new AnimationGroup(clear)] : []),
    new AnimationGroup([refill,
      ...(i === 6 ? [c.rest({ runTime: 0.25 })] : []),
      ...(bar && call.at > prev.at ? [new Transform(bar, barAt(panelFor(after, drawing), REFILL), { runTime: refillTime })] : []),
    ]),
    new AnimationGroup([
      ...answer,
      ...(bar ? [new Transform(bar, c.to('code:bar'), { runTime: ANSWER_S })] : []),
      ...(i === 6 ? [] : [c.rest({ runTime: ANSWER_S })]),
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
  runTime: ({ before, after }) => refillSeconds(before, after) + ANSWER_S + (before.calls.length === 6 ? 0.22 : 0),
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

    const burstOpening = ['burst:clock', 'bucket:shell', 'bucket:level', 'bucket:readout',
      ...TIMES.slice(0, 6).flatMap((_, i) => [`request:${name(i)}`, `name:${name(i)}`])];
    say('balance', {
      opening: burstOpening,
      title: 'Six requests arrive together',
      line: 'Six panels need a token each. The bucket holds five.',
      // No time elapses during the burst. Only the initial tokens can be spent.
      predict: { options: ['4', '5', '6'], answer: String(Math.min(this.state.tokens, 6)) },
      caption: 'A client opens a dashboard after lunch. Six panels request data at once. You want them to load quickly, but what if a broken client keeps sending six more requests?\n\nThis client gets a bucket that can hold five tokens. It starts full. Each request needs one token. If there’s enough, your server spends one and replies 200 (OK). Otherwise it replies 429 (Too Many Requests) immediately and spends nothing.',
    });

    // The same ten arrivals drive predictions and the three rows of the comparison.
    const requests = TIMES.map(() => 'request' as const);
    const runs = RATES.map(replay);
    const run = (r: number) => runs.find(st => st.rate === r)!;
    const { calls: plan, responses } = run(rate);

    const f = (i: number) => fmt(plan[i]!.found);
    const tokens = (n: number) => counted(n, 'token', { digits: 1 });
    const r7 = plan[6]!,
      r8 = plan[7]!,
      r9 = plan[8]!,
      r10 = plan[9]!;
    const code7 = responses[6]!;
    // The long wait: what refill would add without the cap, and when the balance reaches five.
    const wait = r10.at - r9.at,
      uncapped = r9.after + wait * rate,
      fullAt = cappedAt(r9, r10, rate, CAPACITY);
    const found = runs.map(st => st.calls[9]!.found);
    // The rates at which the same wait would pass five, for the case where this one does not.
    const capped = runs.filter(st => cappedAt(st.calls[8]!, st.calls[9]!, st.rate, st.capacity) !== null).map(st => st.rate);

    say('burst', {
      send: requests.slice(0, 6), opening: burstOpening,
      title: 'The sixth panel gets a refusal',
      line: 'The sixth request spends nothing. The clock still reads zero.',
      caption: `The clock stays at 0 s as the bucket empties. R1 leaves four tokens, R2 three, and R5 spends the last. R6 finds zero and gets 429.\n\nA burst can spend only the tokens saved up, and only elapsed time adds more. Here the client earns ${perSecond(rate)}. On each arrival the server multiplies the seconds since the last spend by the rate, adds the balance left then and stops at five.`,
      predict: { options: ['200', '429'], answer: String(code7) },
    });

    say('refill', {
      send: requests.slice(6, 9),
      opening: ['bucket:shell', 'balance:found:R7', 'balance:found:R7:value'],
      title: 'Half a second later',
      predict: {
        prompt: `R9 leaves ${tokens(r9.after)}. After ${wait} seconds at ${perSecond(rate)}, how many tokens will R10 find?`,
        options: [...new Set([r10.after, ...found, CAPACITY, uncapped])].sort((a, b) => a - b).map(String),
        answer: String(r10.found),
      },
      line: `R8 finds ${f(7)} at 1 s and spends one. R9 finds ${f(8)} at the same instant and gets ${responses[8]}.`,
      caption: `The rising line shows tokens earned. Each dot marks what a request found. A drop spends one token.\n\nThe client retries. R7 finds ${tokens(r7.found)}. ${r7.ok ? `It gets 200 and leaves ${tokens(r7.after)}.` : 'It gets another 429. The refusal costs nothing, so the client keeps the half token.'}\n\nAt one second, R8 and R9 arrive together. ${r7.ok ? 'Another half second of refill brings' : 'The second half token brings'} the balance to ${tokens(r8.found)}. R8 spends one. R9 finds ${tokens(r9.found)}, gets ${responses[8]} and leaves ${tokens(r9.after)}.`,
    });

    const empty = TIMES.slice(0, 6).reduce(bucketRequest, bucketStart(rate));
    // From the same empty bucket after R6, vary only the wait before another six arrive together.
    const burstAfter = (seconds: number) => Array.from({ length: 6 }, () => empty.lastRefill + seconds).reduce(bucketRequest, empty).allowed - empty.allowed;
    const retry = `Suppose all six panels retry together from the empty bucket after R6. The server admits ${burstAfter(1)} of six after 1 s and ${burstAfter(4)} of six after 4 s.`;
    // The prediction compares this rate with another the setting offers: the slowest, or the next one up from there.
    const other = rate === RATES[0] ? RATES[1]! : RATES[0]!,
      there = run(other),
      changed = there.calls.findIndex((call, i) => call.ok !== plan[i]!.ok);
    say('later', {
      send: requests.slice(9), live: true,
      opening: ['bucket:shell', 'balance:found:R10'],
      predict: {
        prompt: `Keep the same arrivals. With ${RATE_SETTING.label} at ${RATE_SETTING.options.find(o => o.value === String(other))!.label}, which request is the first to get a different answer?`,
        options: ['R6', 'R7', 'R8', 'R10'],
        answer: name(changed),
      },
      title: fullAt !== null
        ? `R10 waits ${wait} s, but the bucket stops at ${r10.found} tokens`
        : `R10 waits ${wait} s and finds ${r10.found} tokens`,
      line: fullAt !== null
        ? 'The line runs flat along five: min(5, …) throws the rest away.'
        : r10.found === CAPACITY ? 'The line reaches five just as R10 arrives.' : `The line climbs to ${fmt(uncapped)}, under the cap of five.`,
      caption: fullAt !== null
        ? `The client goes quiet until ${r10.at} seconds. Starting with ${r9.after}, the ${wait} seconds of refill would bring the balance to ${uncapped}. But the bucket is full by ${fullAt} seconds. Waiting longer earns nothing. R10 spends one and leaves ${r10.after}.\n\n${retry}`
        : `The client goes quiet until ${r10.at} seconds. The ${wait} seconds of refill bring the balance from ${r9.after} to ${uncapped}. R10 spends one and leaves ${r10.after}.${capped.length ? ` At ${listed(capped.map(perSecond))} the same wait fills the bucket to five.` : ''}\n\n${retry}`,
    });

    // A slower refill cannot earn even one token between the burst and R10.
    // The curves explain refill in earlier steps. End on a large comparison of
    // their outcomes, so a phone reader sees all three rates together.
    say('trace', {
      shown: { compare: true },
      draw: (state, drawing) => keyed(new Group(
        keyed(drawComparison(runs, state, drawing.look), 'bucket:readout'),
      ), 'bucket:picture'),
      title: 'How would you let all six panels load?',
      line: `429s at 4 / s: ${listed(run(4).rejected)}; at 1 / s: ${listed(run(1).rejected)}.`,
      caption: `The rows show ${listed(RATES)} tokens a second. R6 is refused at every rate. Twice zero is still zero. A bucket of six would let all six panels through together.\n\nR10 is accepted at every rate shown. At ${perSecond(other)}, ${name(changed)} is the first answer to change, from ${responses[changed]} to ${there.responses[changed]}. It finds ${tokens(there.calls[changed]!.found)} there.\n\nCapacity controls the burst. Rate controls sustained use.`,
    });
  },
});
