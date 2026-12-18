import { Group, Rectangle, Text, type Mobject } from '../../../src/index.ts';
import type { DrawContext, Representation } from '../../../explain/drawing.ts';
import { saved, type Round, type sameRoll } from './model.ts';

const colors: Record<string, string> = { A: '#82dbcd', B: '#a4caff', C: '#ffbf76', D: '#f3aaca' };
const label = (value: string, x: number, y: number, color: string, fontSize = 0.59) =>
  new Text(value, { color, fontSize, weight: 'bold' }).moveTo([x, y]);

function card(value: string, x: number, y: number, width: number, height: number) {
  const result = new Group();
  [...value].forEach((letter, i) => {
    const w = width / value.length, at = x + (i - (value.length - 1) / 2) * w;
    result.add(new Rectangle({ width: w - 0.04, height, cornerRadius: 0.11, fill: colors[letter]!, stroke: 'none' }).moveTo([at, y]),
      label(letter, at, y, '#112536', Math.min(0.86, height * 0.73)));
  });
  return result;
}

export const recorder = {
  draw(s, { look: { ink, soft } }) {
    const x = -4.33, before = s.prior[s.row]!, value = saved(s);
    return {
      run: label('ONE RUN', x, 2.43, soft),
      incoming: label(`Call ${s.incoming}`, x, 1.48, ink, 0.7),
      prior: label(before ? `Held ${before}` : 'Empty', x, 0.47, ink),
      draw: label(before ? `Draw ${s.ticket} of ${s.outcomes[0]!.length}` : 'Keep A', x, -0.4, ink),
      recording: card(value, x, -1.75, value.length * 1.48, 1.35),
      'saved-label': label('Saved now', x, -3, soft),
    };
  },
  describe(s) {
    return `Call ${s.incoming}. Previously ${s.prior[s.row] || 'empty'}. Draw ${s.ticket} of ${s.outcomes[0]!.length}. Saved now: ${saved(s)}.`;
  },
} satisfies Representation<Round>;

export const possibilities = {
  draw(s, { look: { ink, soft } }) {
    const rows = s.outcomes.length, cols = s.outcomes[0]!.length;
    const x = (i: number) => 3.48 + (i - (cols - 1) / 2) * 1.68;
    const y = (i: number) => -0.69 - (i - (rows - 1) / 2) * 1.33;
    const grid: Record<string, Mobject> = {
      cases: label('ALL POSSIBLE DRAWS', 3.04, 2.43, soft),
      'row-title': label('Was', -1.05, 1.5, ink),
    };
    for (let j = 0; j < cols; j++) grid['ticket-' + j] = label(String(j + 1), x(j), 1.5, ink);
    s.outcomes.forEach((row, i) => {
      grid['was-' + i] = label(s.prior[i] || '–', -1.05, y(i), ink);
      row.forEach((value, j) => { grid[`outcome-${i}-${j}`] = card(value, x(j), y(i), 1.38, 0.98); });
    });
    grid.chosen = new Rectangle({ width: 1.53, height: 1.16, cornerRadius: 0.16,
      stroke: ink, strokeWidth: 0.055, fill: 'none' }).moveTo([x(s.ticket - 1), y(s.row)]);
    return grid;
  },
  describe(s) {
    return 'Equally likely cells by earlier recording, in draw order. ' +
      s.outcomes.map((row, i) => `${s.prior[i] || 'Empty'} gives ${row.join(', ')}.`).join(' ');
  },
} satisfies Representation<Round>;

export function chances(s: Round) {
  const cells = s.outcomes.flat();
  const wins = (caller: string) => `${cells.filter(c => c === caller).length} of ${cells.length}`;
  return { Saved: saved(s), A: wins('A'), B: wins('B'), C: wins('C') };
}

export function pairs(cells: readonly string[]) {
  const withA = (other: string) => cells.filter(c => c.includes('A') && c.includes(other)).length;
  return { 'Includes A': withA('A'), 'A with B': withA('B'), 'A with C': withA('C'), 'A with D': withA('D') };
}

// The lit tile follows one night. Only this request and the count need storing.
const dark = '#162635', cream = '#fff1ce', coral = '#ff9973';
const box = (x: number, y: number, width: number, height: number, fill: string, radius = 0.1) =>
  new Rectangle({ width, height, fill, stroke: 'none', cornerRadius: radius }).moveTo([x, y]);

function screen(s: Round, x: number) {
  const count = s.prior.filter(Boolean).length + 1;
  return {
    case: box(x, -0.14, 4.35, 4.84, coral, 0.35),
    glass: box(x, 0.19, 3.78, 3.54, dark, 0.2),
    count: label(count === 1 ? '1 request' : count + ' requests', x, 1.31, cream, 0.67),
    recording: card(saved(s), x, -0.31, 2.42, 1.92),
    grille: new Group(...Array.from({ length: 15 }, (_, i) => box(x + (i - 7) * 0.23, -2.05, 0.09, 0.4, dark, 0.04))),
  };
}

export const radio = {
  draw(s, { look: { ink, soft } }) {
    const midnight = s.incoming === 'D';
    return {
      ...screen(s, -3.4),
      clock: label(midnight ? '00:00' : '23:55', 2.64, 1.1, cream, 1.52),
      action: label(midnight ? 'NOW PLAYING' : 'FIRST REQUEST', 2.64, -0.42, soft),
      song: label('Song ' + saved(s), 2.64, -1.68, colors[saved(s)] ?? ink, 0.94),
    };
  },
  describe(s) {
    return s.incoming === 'D' ? 'Midnight. Four requests. Playing ' + saved(s) + '.' : '11:55 pm. One request so far. A is saved.';
  },
} satisfies Representation<Round>;

// A strip measures probability over repeated nights, never the contents of memory.
function shares(s: Round) {
  const earlier = [...s.prior].sort();
  const cells = s.outcomes.flat();
  const swaps = cells.filter(c => c === s.incoming).length;
  function share(id: string, count: number, total: number) {
    const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : a;
    const unit = gcd(count, total);
    const text = count === total ? '1' : (count / unit) + '/' + (total / unit);
    return { id, fraction: count / total, text };
  }
  return {
    Before: earlier.map(id => share(id, 1, earlier.length)),
    Decision: [share('Keep', cells.length - swaps, cells.length), share('Swap', swaps, cells.length)],
    After: [...earlier, s.incoming].map(id => share(id, cells.filter(c => c === id).length, cells.length)),
  };
}

export const odds = {
  draw(s, { look: { ink } }, shown) {
    const parts: Record<string, Mobject> = screen(s, -5.01);
    const tickets = s.outcomes[0]!.length;
    parts.tonight = label('TONIGHT', -5.01, 2.65, ink, 0.67);
    parts.draw = label('Draw ' + s.ticket + ' of ' + tickets, -5.01, -3.17, ink, 0.67);
    const rows = shares(s);
    for (const [i, name] of (['Before', 'Decision', 'After'] as const).entries()) {
      const y = 1.94 - 2.18 * i;
      if (name !== 'Decision') parts[name] = label(name + ' ' + s.incoming, 2.44, y + 0.72, ink, 0.67);
      let left = -2.56;
      for (const { id, fraction: p, text } of rows[name]) {
        const w = p * 10;
        const fill = colors[id] ?? (id === 'Keep' ? cream : coral);
        const key = name + '-' + id;
        let words = p === 1 ? id + ' only' : id + ' ' + text;
        if (name === 'Decision') {
          parts[key + '-action'] = label(id, left + w/2, y + 0.72, ink, 0.67);
          words = shown.tickets ? (id === 'Keep' ? '2 or 3' : '1') : text;
        }
        parts[key + '-bar'] = box(left + w/2, y - 0.22, w - 0.05, 1.04, fill);
        parts[key] = label(words, left + w/2, y - 0.22, dark, 0.67);
        left += w;
      }
    }
    return parts;
  },
  describe(s, shown) {
    const strips = Object.entries(shares(s)).map(([name, row]) =>
      name + ': ' + row.map(({ id, text }) => id + ' ' + text).join(', ') + '.');
    return 'Request ' + s.incoming + '. Tonight we saved ' + saved(s) + '. Draw ' + s.ticket + ' of ' + s.outcomes[0]!.length + '. ' + strips.join(' ') + (shown.tickets ? ' Swap on 1. Keep on 2 or 3.' : '');
  },
} satisfies Representation<Round, string, { tickets: boolean }>;

export function survival(s: Round, { look: { ink } }: DrawContext) {
  const old = s.prior.length, count = old + 1;
  const row = (x: number, title: string, example: string, rule: string) => new Group(
    label(title, x, 1.76, ink, 0.65), label(example, x, 0.12, colors.A!, 0.91), label(rule, x, -1.68, cream, 0.78));
  return {
    before: row(-5.05, 'Earlier pick', '1/' + old, '1/(N − 1)'),
    keep: row(0, 'Keep it', old + '/' + count, '(N − 1)/N'),
    after: row(5.05, 'Each chance', '1/' + count, '1/N'),
    times: new Group(label('×', -2.5, 0.12, ink, 0.67), label('×', -2.5, -1.68, ink, 0.67)),
    equals: new Group(label('=', 2.5, 0.12, ink, 0.67), label('=', 2.5, -1.68, ink, 0.67)),
  };
}

// The same first toss and die roll occupy the same position in each grid.
export function rollGrid(s: ReturnType<typeof sameRoll>, { look: { ink, soft } }: DrawContext) {
  const parts: Record<string, Mobject> = {
    prior: label('First pick', -5.76, 1.71, soft, 0.66),
  };
  for (const [index, rule] of (['coin', 'tickets'] as const).entries()) {
    const centre = -1.55 + index * 5.97;
    const x = (i: number) => centre + (i - 2.5) * 0.91;
    parts[rule + '-name'] = label(index ? 'Three tickets' : 'Second coin', centre, 2.67, ink, 0.7);
    const wins = s[rule].flat().filter(id => id === 'C').length;
    parts[rule + '-count'] = label(`C wins ${wins} of 12`, centre, -2.55, ink, 0.65);
    for (let i = 0; i < 6; i++) parts[rule + '-die-' + i] = label(String(i + 1), x(i), 1.71, ink, 0.66);
    s[rule].forEach((row, r) => {
      const y = 0.49 - 1.47 * r;
      if (!index) parts['prior-' + r] = label(s.prior[r]!, -5.76, y, ink, 0.83);
      row.forEach((id, i) => {
        parts[`${rule}-${r}-${i}`] = card(id, x(i), y, 0.87, 1.16);
      });
    });
    const changed = s.coin[0]!.findIndex((id, i) => id !== s.tickets[0]![i]);
    parts[rule + '-change'] = new Rectangle({ width: 0.92, height: 2.85, cornerRadius: 0.13,
      stroke: ink, strokeWidth: 0.05, fill: 'none' }).moveTo([x(changed), -0.245]);
  }
  return parts;
}
