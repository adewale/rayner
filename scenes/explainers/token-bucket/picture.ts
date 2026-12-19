import { Axes, Circle, Cross, Group, Line, Rectangle, Text, keyed } from '../../../src/index.ts';
import type { Mobject, Vec } from '../../../src/index.ts';
import type { DrawContext, Look, CodeBlock } from '../../../explain/drawing.ts';
import { keyedParts, card } from '../../../explain/drawing.ts';
import type { BucketCall as Call, BucketState } from './model.ts';

/** The stage's colours the pictures are drawn in. */
export type Ink = Pick<Look, 'ink' | 'soft' | 'muted' | 'paper' | 'emphasis' | 'good' | 'bad'>;

export const fmt = (n: number) => n.toFixed(1);
export const name = (i: number) => 'R' + (i + 1);
/** Before the first call, the bucket is full at time 0. */
export const startOf = (capacity: number) => ({ at: 0, after: capacity });

/**
 * The balance between the previous call and this one, as allow() would
 * compute it at each moment: what the last call left plus
 * (now − lastRefill) × rate, capped at `capacity`. Straight, with a corner where the
 * cap is reached; it ends at what this call found.
 */
export function climb(prev: { at: number; after: number }, call: Call, rate: number, capacity: number): [number, number][] {
  const points: [number, number][] = [[prev.at, prev.after]];
  const full = cappedAt(prev, call, rate, capacity);
  if (full !== null) points.push([full, capacity]);
  points.push([call.at, call.found]);
  return points;
}
/** When a climb from `prev` to `call` reached the capacity, where min(capacity, …) took over; null when it stayed under. */
export const cappedAt = (prev: { at: number; after: number }, call: Call, rate: number, capacity: number) =>
  prev.after + (call.at - prev.at) * rate > capacity + 1e-9 ? prev.at + (capacity - prev.after) / rate : null;
/** Drop repeated points; a line needs two distinct ones. */
export const distinct = (points: [number, number][]) =>
  points.filter((p, i) => i === 0 || p[0] !== points[i - 1]![0] || p[1] !== points[i - 1]![1]);
/** A stretch of the balance line on the chart's axes; null when it has fewer than two distinct points. */
export const balanceLine = (axes: Axes, points: [number, number][], color: string, width = 0.045) => {
  const p = distinct(points);
  return p.length < 2 ? null : axes.lineGraph(p, { color, strokeWidth: width });
};

// ---- request chips: one per call, filled in as each answer comes back. The answer is all a
// chip holds, large enough to read on a phone in the whole picture, since a reader's press can
// change any of the ten; each request's name and arrival time are written around its box.
const PITCH = 1.46;
export const CHIP_Y = 2.3;
export const chipX = (i: number) => (i - 4.5) * PITCH;

/** Request `i`'s box: dashed and empty while it waits, then its answer in the good or bad colour. */
export function drawRequest(i: number, result: boolean | null, { ink, soft, muted, paper, good, bad }: Ink): Group {
  const color = result == null ? muted : result ? good : bad;
  const box = new Rectangle({
    width: 1.3,
    height: 0.95,
    cornerRadius: 0.1,
    fill: result == null ? paper : color,
    fillOpacity: result == null ? 1 : 0.22,
    stroke: color,
    strokeWidth: result == null ? 0.02 : 0.035,
    ...(result == null ? { dashArray: '0.08 0.06' } : {}),
  });
  const answer = new Text(result == null ? '…' : result ? '200' : '429', {
    fontSize: 0.58,
    font: 'mono',
    weight: 'bold',
    color: result == null ? soft : ink,
  }).moveTo([0, 0]);
  const request = new Group(box, answer).moveTo([chipX(i), CHIP_Y]);
  keyed(request, `request:${name(i)}`);
  return request;
}
/** Each request's arrival time above its box and its name below. */
export function drawArrivals(times: readonly number[], { soft }: Pick<Ink, 'soft'>) {
  const arrivals = times.map((t, i) => new Text('t = ' + t, { fontSize: 0.2, color: soft }).moveTo([chipX(i), CHIP_Y + 0.72]));
  arrivals.forEach((time, i) => { keyed(time, `arrival:${name(i)}`); });
  const names = times.map((_, i) => keyed(new Text(name(i), { fontSize: i < 6 ? 0.55 : 0.2, color: soft }).moveTo([chipX(i), CHIP_Y - (i < 6 ? 0.87 : 0.66)]), `name:${name(i)}`));
  return { times: arrivals, names };
}

/**
 * Each call's climb, its drop when it spent a token, its dot, and the tags on the calls the captions name,
 * on the chart's axes; `last` is the index of the schedule's last request, whose cap note the captions name.
 */
export function drawChart(st: BucketState, axes: Axes, last: number, { emphasis, good, bad }: Ink): Group {
  const { rate, capacity } = st;
  const pic = keyedParts(), add = (m: Mobject | null, key: string) => { if (m) pic.add(m, key); };
  const notes: Mobject[] = [];
  st.calls.forEach((call, i) => {
    const prev = st.calls[i - 1] ?? startOf(capacity);
    add(balanceLine(axes, climb(prev, call, rate, capacity), emphasis), `balance:refill:${name(i)}`);
    add(call.ok ? balanceLine(axes, [[call.at, call.found], [call.at, call.after]], emphasis) : null, `balance:spend:${name(i)}`);
    const dot = axes.dot(call.at, call.found, { radius: 0.085, color: call.ok ? good : bad });
    add(dot, `balance:found:${name(i)}`);
    // Refused calls are named by their dot; R7, the predicted call, also shows what it found.
    if (i === 6) {
      const label = new Text(`${name(i)}: ${fmt(call.found)}`, { fontSize: 0.22, color: call.ok ? good : bad });
      const [x, y] = dot.center(), left = axes.c2p(prev.at, 0)[0];
      // A refusal leaves the rising line unbroken. When the axis compresses,
      // tuck the value by the left axis so the line clears the last digit.
      if (!call.ok && label.width() > x - left) label.moveTo([left + 0.1, y + 0.32], [-1, 0]);
      else label.moveTo([x, y + 0.32], [0, 0]);
      add(label, 'balance:found:R7:value');
    } else if (!call.ok)
      // Refused: above and to the left, since the line climbs away to the right.
      add(new Text(name(i), { fontSize: 0.2, color: bad }).moveTo([dot.center()[0] - 0.12, dot.center()[1] + 0.28], [1, 0]), `balance:tag:${name(i)}`);
    // The flat run along five is the refill min(5, …) threw away; say so where it is.
    const full = cappedAt(prev, call, rate, capacity);
    if (full != null) {
      const [x, y] = axes.c2p((full + call.at) / 2, capacity);
      const note = new Text('full: min(5, …)', { fontSize: 0.2, color: emphasis }).moveTo([x, y + 0.24]);
      keyed(note, i === last ? 'balance:cap:note' : `balance:cap:note:${name(i)}`);
      notes.push(note);
    }
  });
  return new Group(...pic.group().children, ...notes);
}

/**
 * The closing comparison: a row per refill rate, a circle for each 200 and a cross for each 429, request
 * numbers along the top, and this scenario's row outlined. Large, so a phone reader sees all three rates together.
 */
export function drawComparison(rows: readonly BucketState[], chosen: BucketState, { ink, emphasis, good, bad }: Ink): Group {
  const picture = new Group();
  const first = -3.7,
    pitch = 1.12;
  for (let i = 0; i < chosen.calls.length; i++)
    picture.add(new Text(String(i + 1), { fontSize: 0.7, color: ink }).moveTo([first + i * pitch, 2.5]));
  for (const [row, run] of rows.entries()) {
    const { rate: r, responses } = run.rate === chosen.rate ? chosen : run;
    const y = 1.05 - row * 1.65;
    picture.add(new Text(`${r} / s`, { fontSize: 0.7, color: ink }).moveTo([-6.25, y]));
    if (r === chosen.rate)
      picture.add(
        new Rectangle({
          width: 14.4,
          height: 1.3,
          cornerRadius: 0.12,
          stroke: emphasis,
          strokeWidth: 0.05,
        }).moveTo([0, y]),
      );
    for (const [i, response] of responses.entries()) {
      const circle = new Circle({
        radius: 0.24,
        stroke: response === 200 ? good : bad,
        strokeWidth: 0.06,
      }).moveTo([first + i * pitch, y]);
      const mark = response === 200 ? circle : new Cross(circle, { stroke: bad, strokeWidth: 0.06 });
      keyed(mark, `result:${r}:R${i + 1}:${response}`);
      picture.add(mark);
    }
  }
  picture.add(new Text('Request', { fontSize: 0.7, color: ink }).moveTo([-6.0, 2.5]));
  picture.add(new Text('Circle: 200     Cross: 429', { fontSize: 0.7, color: ink }).moveTo([0, -3.8]));
  return picture;
}

// ---- the chart and the gauge share one scale: the chart's y axis has the gauge's, so the
// bucket's level always stands where the chart's line ends.
const Y0 = -3.87,
  Y5 = 0.57;
/** The gauge's centre line and width. */
export const SHELL_X = -6.75;
const SHELL_W = 1.1;

/** The chart's axes, tokens 0 to `capacity` against time 0 to `end`, and the dashed one-token line with its label. */
export function drawAxes(end: number, capacity: number, { soft, muted }: Pick<Ink, 'soft' | 'muted'>) {
  const axes = new Axes({
    xRange: [0, end, 1],
    yRange: [0, capacity, 1],
    width: 7.2,
    height: Y5 - Y0,
    axisStyle: { stroke: muted, labelColor: soft, labelFontSize: 0.2, includeNumbers: true },
    xLabel: 's',
    yLabel: 'tokens',
    axisLabelFontSize: 0.2,
  });
  axes.shift([-5.6 - axes.c2p(0, 0)[0], Y0 - axes.c2p(0, 0)[1]]);
  const need = axes.horizontalLine(1, {
    stroke: soft,
    strokeWidth: 0.02,
    dashArray: '0.1 0.08',
    to: end - 0.6,
  });
  const needLabel = new Text('1 token', { fontSize: 0.2, color: soft }).moveTo(
    [axes.c2p(end - 0.55, 1)[0], axes.c2p(end - 0.55, 1)[1] + 0.17],
    [-1, 0],
  );
  return { axes, need, needLabel };
}

/** Share one timestamp across the burst. The five intervals stay put as the fill drops. */
export function drawBurst(state: BucketState, { ink, emphasis, soft, paper }: Ink) {
  const clock = new Text(`t = ${state.lastRefill} s`, { fontSize: 0.56, font: 'mono', color: emphasis })
    .moveTo([3.85, CHIP_Y + 0.15]);
  const marks = new Group();
  for (let i = 1; i < state.capacity; i++) {
    const y = levelY(i, state.capacity);
    marks.add(new Line([SHELL_X - 0.47, y], [SHELL_X + 0.47, y], { stroke: paper, strokeWidth: 0.05 }));
    marks.add(new Line([SHELL_X + 0.55, y], [SHELL_X + 0.96, y], {
      stroke: i === 1 ? emphasis : soft, strokeWidth: 0.035, ...(i === 1 ? { dashArray: '0.08 0.05' } : {}),
    }));
  }
  marks.add(new Text('1 token', { fontSize: 0.55, color: ink }).moveTo([SHELL_X + 1.1, levelY(1, state.capacity)], [-1, 0]));
  return [keyed(clock, 'burst:clock'), keyed(marks, 'burst:scale')];
}

/** The bucket's outline. */
export function drawShell({ muted, paper }: Pick<Ink, 'muted' | 'paper'>) {
  const shell = new Rectangle({
    width: SHELL_W,
    height: Y5 - Y0 + 0.16,
    stroke: muted,
    strokeWidth: 0.03,
    fill: paper,
  }).moveTo([SHELL_X, (Y0 + Y5) / 2]);
  keyed(shell, 'bucket:shell');
  return shell;
}
/** The exact balance: an empty bucket is a stroked zero baseline, with no filled area. */
export function drawLevel(n: number, capacity: number, { emphasis }: Pick<Ink, 'emphasis'>) {
  const level = new Rectangle({
    width: SHELL_W - 0.16,
    height: ((Y5 - Y0) * n) / capacity,
    // Keep both paint hues stable during positive ↔ zero morphs; only the baseline's width changes.
    stroke: emphasis,
    strokeWidth: n === 0 ? 0.03 : 0,
    fill: emphasis,
  }).moveTo([SHELL_X, Y0], [0, -1]);
  keyed(level, 'bucket:level');
  return level;
}
/** The balance in the bucket. */
export const drawGauge = (st: BucketState, colours: Pick<Ink, 'emphasis'>) => new Group(drawLevel(st.tokens, st.capacity, colours));
/** The height of `n` tokens in the bucket. */
export const levelY = (n: number, capacity: number) => Y0 + ((Y5 - Y0) * n) / capacity;
/** The word under the bucket. */
export const drawBucketLabel = ({ soft }: Pick<Ink, 'soft'>, burst: boolean) =>
  keyed(new Text('bucket', { fontSize: burst ? 0.55 : 0.2, color: soft }).moveTo(burst ? [SHELL_X + 2, Y5 - 0.14] : [SHELL_X, Y0 - 0.33]), 'bucket:label');

/** A climb drawn up to time t: the share of the line's length at or before t, as Create reveals a stroke. */
export function climbTo(axes: Axes, points: [number, number][], t: number, color: string) {
  const path = balanceLine(axes, points, color)!;
  const ps = distinct(points),
    ws = ps.map(([x, y]) => axes.c2p(x, y));
  let total = 0,
    upTo = 0;
  for (let i = 1; i < ps.length; i++) {
    const len = Math.hypot(ws[i]![0] - ws[i - 1]![0], ws[i]![1] - ws[i - 1]![1]),
      [t0, t1] = [ps[i - 1]![0], ps[i]![0]];
    total += len;
    upTo += t >= t1 ? len : t > t0 ? (len * (t - t0)) / (t1 - t0) : 0;
  }
  const share = total > 0 ? upTo / total : 1;
  if (share < 1) path.style.drawFraction = share;
  path.style.opacity = share > 0 ? 1 : 0;
  return path;
}

/** Every request's chip, answered or still waiting. */
export const drawChips = (st: BucketState, count: number, colours: Ink) =>
  new Group(...Array.from({ length: count }, (_, i) => drawRequest(i, st.calls[i]?.ok ?? null, colours)));

/**
 * The bucket's balance on a card without a panel under the code,
 * its balance row keyed so a phone can find it.
 */
export function drawReadout(s: DrawContext, state: BucketState) {
  const balance = card(
    s,
    [
      ['Tokens left', String(state.tokens)],
      ['Last refill (s)', String(state.lastRefill)],
      ['Accepted', String(state.allowed)],
      ['Rejected', state.rejected.join(', ') || 'none'],
    ],
    state.lastRefill === 0
      ? { title: 'Bucket balance', size: 0.54, width: 6, at: [-1.6, -4.45, 4.4, 0.73], align: 'top', panel: false }
      : { title: 'Bucket balance', size: 0.22, width: 2.8, at: [4.98, -4.45, 7.78, -2.3], align: 'top', panel: false },
  );
  // scene.review.json and the embed tests target the balance row by these keys.
  keyed(balance.labels.get('Tokens left')!, 'balance:label');
  keyed(balance.values.get('Tokens left')!, 'balance:value');
  const ledger = new Group();
  if (state.calls.length >= 7) {
    const rows = [['', 'Found', 'Spent', 'Left'], ...state.calls.slice(6, 9).map((call, i) =>
      [name(i + 6), String(call.found), String(Number(call.ok)), String(call.after)])];
    rows.forEach((row, i) => row.forEach((word, j) => {
      if (!word) return;
      const text = new Text(word, { fontSize: 0.23, color: i ? s.look.ink : s.look.soft });
      ledger.add(keyed(text.moveTo([[2.25, 2.95, 3.74, 4.47][j]!, -2.68 - i * 0.43]), `ledger:${i}:${j}`));
    }));
  }
  return new Group(balance, ledger);
}

/** The lit bar's place on lines a..b, as a code panel's `lit` draws it, for use inside a Succession. */
export function barAt(code: CodeBlock, [a, b]: readonly [number, number]) {
  const lines = code.code.lines,
    pitch = Math.abs(lines[1]!.anchorPoint()[1] - lines[0]!.anchorPoint()[1]),
    top = lines[a]!.anchorPoint()[1] + pitch / 2,
    bottom = lines[b]!.anchorPoint()[1] - pitch / 2;
  return new Rectangle({
    width: code.panel.width() - 0.14,
    height: top - bottom,
    cornerRadius: 0.05,
    stroke: 'none',
  })
    .setStyle({ ...code.bar.style })
    .moveTo([code.panel.center()[0], (top + bottom) / 2]);
}

/** The token a 200 takes out of the bucket. */
export const coin = (at: Vec, { emphasis }: Pick<Ink, 'emphasis'>) => new Circle({ radius: 0.13, fill: emphasis, fillOpacity: 1, stroke: 'none' }).moveTo(at);
/** The empty, dashed ring where a 429 looks for a token, over a balance of `found`. */
export const missingRing = (opacity: number, found: number, capacity: number, { bad }: Pick<Ink, 'bad'>) =>
  new Circle({ radius: 0.13, fill: 'none', stroke: bad, strokeWidth: 0.035, dashArray: '0.06 0.05', opacity }).moveTo([SHELL_X, levelY(Math.max(found, 0), capacity) + 0.18]);
