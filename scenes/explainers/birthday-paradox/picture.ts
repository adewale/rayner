import { Group, Rectangle, keyed } from '../../../src/index.ts';
import type { DrawContext } from '../../../explain/drawing.ts';
import { TYPE, label, tile, stat } from '../../../explain/drawing.ts';
import { percent } from '../lib/format.ts';

const pct2 = (p: number) => percent(p, { digits: 2 });

/** The room as date cards, one per sampled day; the cards whose day is in `lit` are outlined. */
export function room(s: DrawContext, days: readonly number[], dates: readonly string[], lit: readonly number[], footer: string): Group {
  // A phone opening shows about 13.8 units across, so the widest row stays inside that.
  const big = days.length > 30,
    cols = 5,
    dx = 2.6,
    dy = big ? 0.8 : 1.05;
  const cards = new Group(
    ...days.map((day, i) =>
      tile(s, dates[i]!, {
        at: [((i % cols) - (cols - 1) / 2) * dx, 2.5 - Math.floor(i / cols) * dy],
        width: dx - 0.15,
        height: big ? 0.74 : 0.8,
        active: lit.includes(day),
        size: big ? 0.6 : 0.64,
        key: `person-${i}`,
      }),
    ),
  );
  keyed(cards, 'birthday-people');
  return new Group(cards, keyed(label(s, footer, { at: [0, big ? -3.85 : -3.6], size: 0.62 }), 'birthday-footer'));
}

/**
 * Every pair as one square of a triangle: row k is the (k + 1)th card, with one square for each card before it,
 * so a newcomer adds a row as long as the room already is. With `you`, only the first column: the first card's pairs.
 * `count` is the comparisons (with `you`) or pairs shown, `chance` their chance of a match, and `matched` the pairs
 * of cards, by index, whose dates are the same.
 */
export function pairGrid(
  s: DrawContext,
  { you, people: n, count, chance, matched: matchedPairs, footer, reserve = false, newcomer = false }:
    { you: boolean; people: number; count: number; chance: number; matched: readonly (readonly number[])[]; footer: string; reserve?: boolean; newcomer?: boolean },
): Group {
  const columns = reserve ? n : n - 1,
    cell = Math.min(0.32, 5.3 / columns),
    x0 = -(columns * cell) / 2,
    y0 = 2.25;
  const at = (row: number, col: number): [number, number] => [x0 + (col + 0.5) * cell, y0 - (row - 0.5) * cell];
  const square = (row: number, col: number, fill: string, opacity: number, size = 0.82) =>
    new Rectangle({ width: cell * size, height: cell * size, fill, fillOpacity: opacity, stroke: 'none' }).moveTo(at(row, col));
  const squares = new Group(), matched = keyed(new Group(), 'birthday-matched-pairs');
  const matches = new Set(matchedPairs.map(([i, j]) => `${j}/${i}`));
  // One painted square per pair: a red match replaces its ordinary square. Keep red
  // squares last, and inside the complete pair subject, rather than hiding its ink.
  for (let row = 1; row < n; row++) for (let col = 0; col < (you ? 1 : row); col++) {
    if (matches.has(`${row}/${col}`)) matched.add(square(row, col, s.look.bad, 1, 1.3));
    else squares.add(square(row, col, s.look.emphasis, newcomer && row === n - 1 ? 1 : 0.55));
  }
  squares.add(matched);
  keyed(squares, you ? 'birthday-you-lines' : 'birthday-pair-lines');
  // With `you`, the rest of the room's pairs, faint: the column is one part of the triangle the next step fills.
  const rest = new Group();
  if (you) for (let row = 2; row < n; row++) for (let col = 1; col < row; col++) rest.add(square(row, col, s.look.soft, 0.18));
  keyed(rest, 'birthday-other-pairs');
  const g = new Group(rest, squares);
  if (newcomer) {
    // In a surviving room every comparison excludes a different day.
    const blocked = keyed(new Group(), 'birthday-blocked');
    for (let i = 0; i < n - 1; i++)
      blocked.add(square(n, i, s.look.ink, 1).shift([0, -0.06]));
    g.add(blocked);
  }
  g.add(
    keyed(label(s, you ? 'You: card 1' : 'card 1', { at: [x0, y0 + 0.36], color: you ? s.look.bad : s.look.soft, size: TYPE.small }), 'birthday-you').moveTo([x0, y0 + 0.36], [-1, 0]),
    label(s, 'card 2', { at: [x0 - 0.15, at(1, 0)[1]], color: s.look.soft, size: TYPE.small }).moveTo([x0 - 0.15, at(1, 0)[1]], [1, 0]),
    label(s, `card ${n}`, { at: [x0 - 0.15, at(n - 1, 0)[1]], color: s.look.soft, size: TYPE.small }).moveTo([x0 - 0.15, at(n - 1, 0)[1]], [1, 0]),
    you ? stat(s, 'Comparisons', count, { at: [-4.9, 0.2], key: 'birthday-comparisons' }) : stat(s, 'Pairs', count, { at: [-4.9, 0.2], key: 'birthday-pairs' }),
    stat(s, newcomer ? 'All rooms' : 'Chance', percent(chance), { at: [4.9, 0.2], key: 'birthday-chance' }),
    keyed(label(s, footer, { at: [0, -3.75], size: 0.58 }), 'birthday-footer'),
  );
  return g;
}

/** The 365 days of the year as a grid of 20 a row: the dates already taken in red, the free ones pale. */
export function drawDays(s: DrawContext, people: number, occupied: number, allowed: number, noMatch: number): Group {
  const grid = new Group(
    ...Array.from({ length: 365 }, (_, i) =>
      new Rectangle({
        width: 0.55,
        height: 0.16,
        fill: i < occupied ? s.look.bad : s.look.emphasis,
        fillOpacity: i < occupied ? 1 : 0.35,
        stroke: 'none',
      }).moveTo([((i % 20) - 9.5) * 0.68, 1.8 - Math.floor(i / 20) * 0.265]),
    ),
    label(s, `364/365 × 363/365 × … × ${allowed}/365 ≈ ${pct2(noMatch)}`, { at: [0, 2.55], size: 0.6 }),
    label(s, `Person ${people}: ${occupied} dates taken, ${allowed} free`, { at: [0, -3.75], size: 0.66 }),
  );
  keyed(grid, 'birthday-days');
  return grid;
}

/** The pair shortcut's arithmetic, with the shortcut and the exact chance side by side. */
export function drawEstimate(s: DrawContext, pairs: number, shortcut: number, chance: number): Group {
  return new Group(
    label(s, 'One pair shares a birthday: 1 in 365', { at: [0, 2.2], size: 0.66 }),
    label(s, `All ${pairs} pairs miss: 364/365, ${pairs} times over`, { at: [0, 1.2], size: 0.66 }),
    label(s, `= ${pct2(1 - shortcut)} chance of no match`, { at: [0, 0.35], size: 0.66 }),
    stat(s, 'Pair shortcut', pct2(shortcut), { at: [-3.6, -1.7], key: 'birthday-shortcut' }),
    stat(s, 'Exact', pct2(chance), { at: [3.6, -1.7], key: 'birthday-exact' }),
    keyed(label(s, 'Two matches can force a third.', { at: [0, -3.6], color: s.look.soft, size: 0.62 }), 'birthday-footer'),
  );
}
