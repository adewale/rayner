// Algorithm R. Keep only the count and up to k records. The caller supplies
// an independent uniform ticket in 1..seen for each arrival after the fill.
export type Sample<T> = { readonly seen: number; readonly slots: readonly T[] };

export function offer<T>(sample: Sample<T>, k: number, item: T, ticket: number): Sample<T> {
  const seen = sample.seen + 1;
  if (!Number.isSafeInteger(seen) || seen < 1) throw new RangeError('Invalid record count');
  if (!Number.isSafeInteger(k) || k < 1 || sample.slots.length !== Math.min(k, sample.seen))
    throw new RangeError('The sample must hold the first k records or all records seen so far');
  if (!Number.isSafeInteger(ticket) || ticket < 1 || ticket > seen)
    throw new RangeError('Use a ticket between 1 and the number seen');
  const slots = [...sample.slots];
  if (seen <= k) slots.push(item);
  else if (ticket <= k) slots[ticket - 1] = item;
  return { seen, slots };
}

// The lesson can afford to display every possible last draw. The recorder
// itself never stores this grid. Each row here has equal probability.
export type Round = {
  incoming: string;
  prior: string[];
  outcomes: string[][];
  row: number;
  ticket: number;
};

// Replay just the third call with two tickets. All earlier choices stay put.
export function tossInstead(third: Round, draw: number): Round {
  if (third.incoming !== 'C' || third.outcomes.length !== 2 || !(draw >= 0 && draw < 1))
    throw new RangeError('Use the third caller and a draw in [0, 1)');
  return { ...third, ticket: 1 + Math.floor(2 * draw), outcomes: third.outcomes.map(row => row.slice(0, 2)) };
}

export function rounds(k: 1 | 2, draws: readonly number[], seen = 4): Round[] {
  const history: Round[] = [];
  const calls = 'ABCD';
  if (seen < k || seen > calls.length || !Number.isInteger(seen))
    throw new RangeError('Choose a round in the four-call demonstration');
  let rows: Sample<string>[] = [{ seen: 0, slots: [] }];
  let row = 0;
  for (let i = 1; i <= seen; i++) {
    const incoming = calls[i - 1]!;
    const faces = i <= k ? 1 : i;
    const ticket = i <= k ? 1 : Math.floor(draws[i - 1]! * faces) + 1;
    if (!Number.isInteger(ticket) || ticket < 1 || ticket > faces) throw new RangeError('Each draw must be in [0, 1)');
    const choices = rows.map(before => Array.from({ length: faces }, (_, j) => offer(before, k, incoming, j + 1)));
    history.push({
      incoming, row, ticket,
      prior: rows.map(s => s.slots.join('')),
      outcomes: choices.map(cells => cells.map(s => s.slots.join(''))),
    });
    if (i === seen) break;
    // For one slot, collapse equally frequent copies of the same holder.
    const chosen = choices[row]![ticket - 1]!;
    rows = [...new Map(choices.flat().map(s => [s.slots.join(''), s])).values()];
    row = rows.findIndex(s => s.slots.join('') === chosen.slots.join(''));
  }
  return history;
}

export const saved = (s: Round) => s.outcomes[s.row]![s.ticket - 1]!;

// Two reproducible nights. Use the same random draw when replaying C under either rule.
export function broadcast(night: 'first' | 'second') {
  const draws = night === 'first' ? [0, 0.76, 0.42, 0.08] : [0, 0.1, 0.16, 0.9];
  const requests = rounds(1, draws);
  return {
    first: requests[0]!, second: requests[1]!, third: requests[2]!, fourth: requests[3]!,
    anotherCoin: tossInstead(requests[2]!, draws[2]!),
    twoSongs: rounds(2, draws).at(-1)!,
  };
}

// One die represents both choices at the third call. Each coin face gets
// three adjacent rolls, each ticket two. The first toss stays fixed per row.
export function sameRoll(coin: Round, tickets: Round) {
  if (coin.incoming !== 'C' || tickets.incoming !== 'C' || coin.prior.join('') !== tickets.prior.join('') ||
      coin.outcomes.some(row => row.length !== 2) || tickets.outcomes.some(row => row.length !== 3))
    throw new RangeError('Compare the second coin and three tickets after the same first toss');
  const outcomes = (s: Round) => s.outcomes.map(row =>
    Array.from({ length: 6 }, (_, i) => row[Math.floor(i * row.length / 6)]!));
  return { prior: tickets.prior, coin: outcomes(coin), tickets: outcomes(tickets) };
}
