import { Circle, Group, Line, Polygon, Rectangle, VMobject, keyed } from '../../../src/index.ts';
import type { Vec } from '../../../src/index.ts';
import type { DrawContext } from '../../../explain/drawing.ts';
import { label } from '../../../explain/drawing.ts';
import { date, sundial, noon, observations, YEAR } from './model.ts';
import type { Observation, State } from './model.ts';

const ink = '#173654', sea = '#106775', amber = '#fba02d', coral = '#ad3c0b';
const box = (x: number, y: number, width: number, height: number, fill: string) =>
  new Rectangle({ width, height, fill, stroke: 'none' }).moveTo([x, y]);
const dot = (x: number, y: number, radius: number, fill: string, stroke = 'none', strokeWidth = 0.025) =>
  new Circle({ radius, fill, stroke, strokeWidth }).moveTo([x, y]);
const line = (a: Vec, b: Vec, stroke: string, strokeWidth = 0.028) => new Line(a, b, { stroke, strokeWidth });
const text = (c: DrawContext, words: string, at: Vec, color = ink) => label(c, words, { at, size: 0.56, color });
const camera = (p: Observation): Vec => [-3.45 + 4.72 * p.x, 0.12 + 4.72 * p.y];
const chart = (p: Observation): Vec => [3.38 + 0.143 * p.minutes, 0.12 + 0.084 * p.declination];

function trail(samples: Observation[], project: (p: Observation) => Vec, stroke: string, width: number) {
  const path = new VMobject({ stroke, strokeWidth: width, fill: 'none' });
  const [first, ...rest] = samples;
  path.startNewPath(project(first!));
  for (const p of rest) path.addLineTo(project(p));
  return path;
}

// The same roofline in every exposure. The pinhole camera uses equal
// scales in both directions, looking up towards the celestial equator.
export function sky(s: State, c: DrawContext, samples: Observation[], sun: Observation, level = false) {
  const g = new Group(), x = -3.45;
  const colors = ['#17487c','#1e548c','#276198','#336fa4','#437eb0','#548dba','#659cc3','#79abca',
    '#8fbad1','#a6c9d9','#bdd7de','#d3e1df','#e5e7dc','#f5e8d1','#ffe3b7','#ffd193'];
  colors.forEach((color, i) => g.add(box(x, 2.41 - (i + 0.5) * 0.37, 6.2, 0.377, color)));
  g.add(box(x, -3.09, 6.2, 0.85, ink));
  // Tree line and observatory, including the time ball on the mast.
  for (const side of [-1, 1]) {
    for (let j = 0; j < 8; j++) {
      const u = x + side * (0.5 + j * 0.33);
      g.add(dot(u, -2.78 + (j % 3) * 0.05, 0.29, '#315975'));
    }
    const u = x + 1.97 * side;
    g.add(box(u, -2.48, 0.8, 0.68, ink), dot(u, -2.18, 0.4, '#275674'),
      box(u, -2.18, 0.87, 0.07, ink), line([u, -2], [u, -1.62], ink, 0.045));
    for (const dx of [-0.21, 0, 0.21]) g.add(box(u + dx, -2.41, 0.073, 0.18, '#ffcf80'));
  }
  g.add(box(-4.61, -2.56, 1.17, 0.5, ink),
    new Polygon([[-5.27,-2.34],[-4.72,-2.04],[-3.99,-2.34]], { fill: ink, stroke:'none' }),
    box(-4.62,-2.03,0.28,0.35,ink), line([-4.62,-2],[-4.62,-1.34],ink,0.046),
    dot(-4.62,-1.58,0.105,'#c14129'));
  for (let i = 0; i < 4; i++) g.add(box(-4.96 + 0.24 * i, -2.51, 0.09, 0.16, '#ffcf80'));
  const [u, v] = camera(sun);
  g.add(trail(samples, camera, '#a45c22', 0.078), trail(samples, camera, '#fff0ac', 0.044));
  for (const p of samples) g.add(dot(...camera(p), 0.048, '#fff4c4'));
  if (level) g.add(keyed(line([x - 3, v], [x + 3, v], '#fff9da', 0.029), 'camera-level'));
  g.add(keyed(new Group(dot(u, v, 0.19, amber, '#fff9da', 0.038),
    keyed(dot(u, v, 0.12, '#fff9da'), 'sky-sun')), 'sun:camera'),
    text(c, 'Clock  12:00 GMT', [x, -3.07], '#ffffff'),
    keyed(text(c, date(s.day).padStart(6, '0'), [x, 2.84]), 'date'));
  return keyed(g.shift([0, -0.36]), 'camera');
}

export function dial(c: DrawContext, samples: Observation[], p: Observation, previous?: Observation, elapsed?: Observation[]) {
  const [u, v] = chart(p), x = 3.38;
  const g = new Group(box(x, -0.55, 6.34, 5.93, '#f0f5f5'));
  // One vertical line per ten minutes on a sundial. Zero is due south.
  for (const i of [-1, 0, 1]) {
    const col = x + 1.43 * i;
    g.add(line([col, -2.27], [col, 2.30], i ? '#c6d8d9' : '#577486', i ? 0.021 : 0.035));
  }
  g.add(line([0.46, 0.12], [6.3, 0.12], '#beced3', 0.022),
    // A moving horizontal guide cuts the finished loop twice at the same declination.
    keyed(line([0.46, v], [6.3, v], '#98b4b5', 0.027), 'height-guide'),
    line([x,v],[u,v],elapsed ? '#577486' : coral,0.055),
    keyed(trail(samples, chart, sea, 0.072), 'record'));
  if (elapsed) g.add(
    keyed(trail(elapsed, chart, coral, 0.14), 'drift-arc'),
    keyed(dot(...chart(elapsed[0]!), 0.21, '#f0f5f5', coral, 0.06), 'drift-start'));
  g.add(keyed(new Group(keyed(dot(u, v, 0.155, amber, coral, 0.05), 'clock-sun')), 'sun:clock'),
    text(c, 'East', [1.1,-3.05]), text(c,'South',[x,-3.05]), text(c,'West',[5.65,-3.05]),
    keyed(text(c, 'Sundial  ' + sundial(p.minutes), [x, 2.84], sea), 'reading'));
  if (previous) g.add(keyed(dot(...chart(previous), 0.18, 'none', coral, 0.05), 'previous-noon'));
  return keyed(g.shift([0, -0.36]), 'plot');
}

// Longitude on the celestial equator is right ascension. Recover its increment
// from the difference between mean and apparent noon, four minutes per degree.
export function strides(c: DrawContext, st: State) {
  const clock = 360 / YEAR, p = noon(st.day, st), x = -3.42;
  // One noon per point from 21 June to 6 August. Hold future samples at
  // the cursor, keeping the full year and its original chart scale fixed.
  const elapsed = Array.from({ length: 217 - 171 + 1 }, (_, i) => 171 + i < st.day ? noon(171 + i, st) : p);
  const g = new Group(dial(c, observations(st), p, undefined, elapsed),
    text(c, 'Clock  ' + clock.toFixed(3) + '° per day', [x, 2.52]));
  for (const [day, y] of [[80, 0.84], [171, -1.12]] as const) {
    const a = noon(day, st), delta = noon(day + 1, st).minutes - a.minutes;
    const row = keyed(new Group(), 'stride-' + day);
    const left = -5.88, scale = 1.11;
    row.add(text(c, date(day) + '   ' + (clock - delta / 4).toFixed(3) + '° east', [x, y + 0.99], sea));
    let prev: Vec | undefined;
    for (let i = 0; i <= 4; i++) {
      const b = noon(day + i, st), tick = left + i * clock * scale;
      const at: Vec = [tick - scale * (b.minutes - a.minutes) / 4, y + scale * (b.declination - a.declination) * 0.43 - 0.16];
      row.add(keyed(line([tick, y - 0.51], [tick, y + 0.54], '#a3bbc1', 0.042), 'tick-' + day + '-' + i));
      if (prev) row.add(line(prev, at, sea, 0.055));
      row.add(keyed(dot(...at, 0.107, amber, coral), 'day-' + day + '-' + i));
      prev = at;
    }
    g.add(row);
  }
  const june = elapsed[0]!.minutes;
  let total = june;
  for (let i = 1; i < elapsed.length; i++) total += elapsed[i]!.minutes - elapsed[i - 1]!.minutes;
  return g.add(text(c, 'First June step  ' + ((noon(172, st).minutes - june) * 60).toFixed(1) + ' s', [x,-2.23]),
    dot(x - 2.55, -2.94, 0.21, '#ffffff', coral, 0.06),
    text(c, '21 Jun   +' + june.toFixed(2) + ' min', [x + 0.25, -2.94]),
    dot(x - 2.55, -3.65, 0.155, amber, coral, 0.05),
    keyed(text(c, date(st.day).padStart(6, '0') + '   ' + (total >= 0 ? '+' : '') + total.toFixed(2) + ' min',
      [x + 0.25, -3.65], coral), 'drift-total'));
}
