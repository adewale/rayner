import { Scene, FadeIn, Create, Transform, AnimationGroup, Succession, keyed } from '../../../src/index.ts';
import { rushFrom, thereAndBack } from '../../../extras/index.ts';
import type { View, ExplainerMeta } from '../../../explain/index.ts';
import type { ScheduledAnimation, VMobject } from '../../../src/index.ts';
import { stage, settingsOf, Machine } from '../../../explain/index.ts';
import { code } from '../../../explain/drawing.ts';
import type { CodeBlock } from '../../../explain/drawing.ts';
import { RATES, RATE_SETTING, TIMES } from './example.ts';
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

export default class TokenBucketExplainer extends Scene {
  override state = bucketStart(Number(settingsOf(this, TokenBucketExplainer).rate));

  static meta = {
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
  } satisfies ExplainerMeta;
  static settings = [RATE_SETTING];
  /** The state readout: a View of scene.state, checked against the trace at every step. */
  readout: View | null = null;

  override async construct() {
    const { rate } = this.state;
    const s = stage(this, { headingSize: 0.6, style: 'github-dark' });
    const colours = s.look;

    // ---- descriptions of the drawings, read at every step boundary from the state
    const chartSays = () => {
      const { calls } = this.state;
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
    const chipsSay = () => {
      const { calls, allowed, rejected } = this.state;
      return (
        'Requests R1 to R10 at their arrival times: ' +
        (calls.length
          ? `${allowed} answered 200${rejected.length ? `, ${listed(rejected)} 429` : ''}${calls.length < TIMES.length ? `, ${TIMES.length - calls.length} waiting` : ''}`
          : 'none answered yet')
      );
    };
    const gaugeSays = () => `The bucket, filled to ${fmt(this.state.tokens)} of ${CAPACITY} tokens`;

    // ---- request chips: one per call, filled in as each answer comes back (picture.ts).
    const { times, names } = drawArrivals(TIMES, colours);
    // ---- the chart: tokens over time, on the gauge's scale; the gauge: a bucket whose level is the balance.
    const { axes, need, needLabel } = drawAxes(TIMES.at(-1)!, CAPACITY, colours);
    const shell = drawShell(colours);
    const fill = (n: number) => drawLevel(n, CAPACITY, colours);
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
    const bucketLabel = drawBucketLabel(colours);

    const gauge = s.view(st => drawGauge(st, colours));
    const chart = s.view(st => drawChart(st, axes, TIMES.length - 1, colours));
    const chips = s.view(st => drawChips(st, TIMES.length, colours));
    // The balance card describes itself, its values as the readout writes them.
    const readout = s.view((state, _shown, drawing) => drawReadout(drawing, state));
    this.readout = readout;
    // The code panel is a view of the state: its bar is on the refill lines before any request,
    // then on the lines that answered the last one, spend or refuse.
    const litOf = (st: BucketState) => {
      const last = st.calls.at(-1);
      return !last ? { lines: REFILL, as: 'refill' } : last.ok ? { lines: SPEND, as: 'spend' } : { lines: REFUSE, as: 'refuse' };
    };
    const codeView = s.view((st, _shown, drawing) => {
        const panel = code(drawing, CODE, {
          at: [2.15, -2.25, 7.75, 1.55],
          title: `bucket.allow(now), rate = ${rate}`,
          size: 0.22,
          lit: litOf(st),
          key: 'code',
        });
        // The min(5, …) line keyed by what it is, not by its text as the key option keys it:
        // scene.review.json and the embed tests target it.
        keyed(panel.code.lines[1]!, 'balance:cap');
        return panel;
      });
    // ---------------------------------------- the machine: one request at a time
    // Each request is one call of allow() on the model, at the time the schedule gives it. The
    // client sends ten, so an eleventh is refused; every balance stays within 0 and the capacity.
    // Give the focus bar at least 0.3 s. A longer gap needs more screen time
    // so even the fastest climb remains visible before the line flattens.
    const refillSeconds = (before: BucketState, after: BucketState) =>
      Math.max(0.3, (after.lastRefill - before.lastRefill) * 0.075);
    const ANSWER_S = 0.6;
    const machine = new Machine(this, {
      events: ['request'],
      // The bucket would take a request at any time; this client sends ten. Past the schedule, another
      // request at the last request's time shows the model would go on, and the bound stops the story.
      next: (st) => bucketRequest(st, TIMES[st.calls.length] ?? TIMES.at(-1)!),
      bound: (st) => (st.calls.length >= TIMES.length ? `The client sends ${TIMES.length} requests` : undefined),
      views: [gauge, chart, chips, readout, codeView],
      runTime: ({ before, after }) => refillSeconds(before, after) + ANSWER_S,
      transition: (t) => {
        const { before, after } = t;
        const refillTime = refillSeconds(before, after);
        const g = t.choreograph(gauge),
          c = t.choreograph(chart),
          q = t.choreograph(chips),
          k = t.choreograph(codeView);
        const i = before.calls.length,
          call = after.calls[i]!,
          prev = before.calls.at(-1) ?? START,
          n = name(i);
        // Refill: one elapsed time drives the line's climb and the gauge from allow()'s own
        // formula, so the two agree at every frame, the corner where min(5, …) takes over included.
        const level = g.own('bucket:level');
        const rise = c.has(`balance:refill:${n}`, 'to') ? c.insert(`balance:refill:${n}`, c.to(`balance:refill:${n}`)) : null;
        const climbed = climb(prev, call, rate, CAPACITY);
        const balanceAt = (t: number) => (t >= call.at ? call.found : Math.min(CAPACITY, prev.after + (t - prev.at) * rate));
        const refill = g.follow(
          { from: prev.at, to: call.at, draw: (t) => (rise ? [fill(balanceAt(t)), climbTo(axes, climbed, t, s.look.emphasis)] : fill(balanceAt(t))) },
          { targets: [level, ...(rise ? [rise] : [])], runTime: refillTime },
        );
        // The answer. A 200 takes the top token out of the bucket to the request, as the level
        // and the line drop by one; a 429 finds no whole token there, and the request turns red.
        const top = levelY(call.found, CAPACITY);
        // A 200 is written on the request only as the token lands there (0.45 s in), never before
        // its cause arrives; a 429 has no token to wait for.
        const chipOut = q.leave(`request:${n}`, { runTime: call.ok ? 0.3 : ANSWER_S });
        const chipIn = q.enter(`request:${n}`, {}, { runTime: call.ok ? 0.15 : ANSWER_S });
        const answer: ScheduledAnimation[] = [
          ...(call.ok ? [c.enter(`balance:spend:${n}`, { create: true }, { runTime: ANSWER_S })] : []),
          c.enter(`balance:found:${n}`, {}, { runTime: ANSWER_S }),
          new Transform(level, g.to('bucket:level'), { runTime: ANSWER_S }),
          chipOut,
          ...(call.ok ? [] : [chipIn]),
          readout.sync({ match: 'index', runTime: ANSWER_S }),
        ];
        if (call.ok) {
          const token = g.insert('bucket:token', coin([SHELL_X, top - 0.14], colours));
          answer.push(
            new Succession([
              new Transform(token, coin([SHELL_X, top - 0.14], colours), { runTime: 0.18 }),
              // rushFrom: the token is sent off, leaving the bucket at full speed and easing into the request.
              new Transform(token, coin([chipX(i), CHIP_Y], colours), { runTime: 0.27, rateFunc: rushFrom }),
              new AnimationGroup([g.leave('bucket:token', { runTime: 0.15 }), chipIn]),
            ]),
          );
        } else {
          const ring = (opacity: number) => missingRing(opacity, call.found, CAPACITY, colours);
          const missing = g.insert('bucket:missing', ring(0));
          // thereAndBack: the request looks for a token where one would be and comes back empty: the empty ring
          // shows and goes in one there-and-back, and is gone by the end of the answer.
          answer.push(new Succession([new Transform(missing, ring(1), { runTime: 0.58, rateFunc: thereAndBack }), g.leave('bucket:missing', { runTime: 0.02 })]));
        }
        // The focus bar follows allow(): on the refill lines while the bucket refills, then on the
        // line that answered.
        const bar = k.own('code:bar');
        return new Succession([
          new AnimationGroup([refill, new Transform(bar, barAt(t.target(codeView) as CodeBlock, REFILL), { runTime: refillTime })]),
          new AnimationGroup([
            ...answer,
            new Transform(bar, k.to('code:bar'), { runTime: ANSWER_S }),
            g.rest({ runTime: ANSWER_S }),
            c.rest({ runTime: ANSWER_S }),
            q.rest({ runTime: ANSWER_S }),
            k.rest({ runTime: ANSWER_S }),
          ]),
        ]);
      },
    });

    // The same ten arrivals drive predictions and the three rows of the comparison.
    const requests = TIMES.map(() => 'request' as const);
    const runs = RATES.map(r => machine.preview(requests, bucketStart(r)).at(-1)!);
    const run = (r: number) => runs.find(st => st.rate === r)!;
    const { calls: plan, responses } = run(rate);

    // ------------------------------------------------------------- balance
    await this.step('balance', {
      title: 'Ten requests from one client, and a bucket of five tokens',
      line: 'Predict: R1–R6 arrive at the same instant. How many get 200?',
      // The model's answers to the burst: how many of R1–R6 it serves.
      predict: { options: ['4', '5', '6'], answer: String(plan.slice(0, 6).filter((c) => c.ok).length) },
      caption:
        'One client sends six requests at once. Should the server accept them all? Think of the bucket as a balance for that client. It starts full at five tokens. A request with at least one token available spends one and gets 200 (OK). Below the 1 token line the server refuses it immediately with 429 (Too Many Requests). A refusal spends nothing. Count the requests at time zero.',
    });
    await s.clear();
    s.keep(readout);
    await s.enter(shell, gauge, bucketLabel, { describe: gaugeSays });
    s.keep(axes, { describe: chartSays });
    await this.play(new Create(axes), { runTime: 2 });
    await s.enter(need, needLabel, { describe: chartSays });
    // The chart's balance line, dots and tags, drawn from the calls (none yet).
    this.add(chart);
    s.keep(chart, { describe: chartSays });
    s.keep(chips, ...times, ...names, { describe: chipsSay });
    await this.play(new FadeIn(chips, { runTime: 0.4 }), ...[...times, ...names].map((t) => new FadeIn(t)));
    await s.enter(codeView, { runTime: 0.4 });
    await this.play(new FadeIn(readout));

    // ---------------------------------------- burst, refill, later: the calls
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
    const sendThrough = (end: number) => machine.sendSequence(requests.slice(this.state.calls.length, end));

    await this.step('burst', {
      title: 'Answer: five 200s, then a 429',
      line: 'Predict: R7 arrives half a second later, at 0.5 s. 200 or 429?',
      caption: `R1 through R5 spend one token each. R6 arrives at the same instant and finds ${f(5)}, so it gets 429. A burst can spend only the tokens saved up, and only elapsed time adds more. No timer needs to tick. On arrival, multiply the seconds since the last spend by the refill rate, here ${perSecond(rate)}. Add that credit to the balance left then, up to five. Can half a second earn a whole token?`,
      predict: { options: ['200', '429'], answer: String(code7) },
    });
    await sendThrough(6);
    const empty = this.state;
    s.opening(chips.current.find('request:R5')!, chips.current.find('request:R6')!, names[4]!, names[5]!);

    await this.step('refill', {
      title: `Answer: ${code7}. R7 finds ${tokens(r7.found)} after half a second`,
      predict: {
        prompt: `R9 leaves ${tokens(r9.after)}. After ${wait} seconds at ${perSecond(rate)}, how many tokens will R10 find?`,
        options: [...new Set([r10.after, ...found, CAPACITY, uncapped])].sort((a, b) => a - b).map(String),
        answer: String(r10.found),
      },
      line: `R8 finds ${f(7)} at 1 s and spends one. R9 finds ${f(8)} at the same instant and gets ${responses[8]}.`,
      caption: `The dots show tokens before spending. The gauge shows the ${tokens(r9.after)} left after R9. Half a second after the burst, R7 finds ${tokens(r7.found)}, ${r7.ok ? 'enough for one request' : 'less than the one a request needs'}, so it gets ${code7}. That half second buys ${listed(halfSecond)}. ${verdict}`,
    });
    await sendThrough(9);
    // R7 and R6's tag, where the climb to R7 starts, are read together.
    s.opening(...['balance:refill:R7', 'balance:found:R7', 'balance:spend:R7', 'balance:found:R7:value', 'balance:tag:R6'].flatMap(k => chart.current.find(k) ?? []));

    // From the same empty bucket after R6, vary only the wait before another six arrive together.
    const burstAfter = (seconds: number) => Array.from({ length: 6 }, () => empty.lastRefill + seconds).reduce(bucketRequest, empty).allowed - empty.allowed;
    const retry = `Suppose six more requests arrive together after the first burst leaves the bucket empty. At ${perSecond(rate)}, the bucket admits ${burstAfter(1)} of six after 1 s and ${burstAfter(4)} of six after 4 s.`;
    const slow = machine.preview(requests, bucketStart(0.1)).at(-1)!;
    await this.step('later', {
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
    await sendThrough(TIMES.length);
    s.opening(shell, gauge, bucketLabel, axes, need, needLabel, chart, chips, ...times, ...names, readout, codeView);

    // --------------------------------------------------------------- trace
    // A slower refill cannot earn even one token between the burst and R10.
    await this.step('trace', {
      title: 'The same ten requests at 1, 2 and 4 tokens a second',
      line: `429s at 4 / s: ${listed(run(4).rejected)}; at 1 / s: ${listed(run(1).rejected)}.`,
      caption: `Circles mean 200, crosses 429. R6 is refused at every rate because the burst leaves no time to refill. R10 is accepted at every rate shown. After waiting ${wait} seconds, it finds at least ${Math.min(...found)} tokens. Now calculate 0.1 by hand. R7 already failed at 1 per second. R8 changes first, with just ${slow.calls[7]!.found} token at 1 s. Even R10 finds only ${slow.calls[9]!.found} at ${r10.at} s. A request needs a whole token.`,
    });
    // The curves explain refill in earlier steps. End on a large comparison of
    // their outcomes, so a phone reader sees all three rates together.
    await s.clear();
    const comparison = s.view(state => drawComparison(runs, state, colours), 'center');
    this.readout = comparison;
    await s.enter(comparison, {
      describe: () =>
        'Requests R1 to R10, left to right. ' +
        runs.map(({ rate, rejected }) => `${rate} / s: ${listed(rejected)} ${rejected.length > 1 ? 'get' : 'gets'} 429; all other requests get 200`).join('. ') +
        `. The ${rate} / s row is outlined.`,
    });
  }
}
