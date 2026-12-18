import { offer, type Sample } from '../../../scenes/explainers/reservoir-sampling/model.ts';

// A particular possible night, chosen for the story. The odds below are for fresh,
// independent uniform draws, not frequencies inferred from this one trace.
export function onAir(calls: number) {
  let pick: Sample<number> = { seen: 0, slots: [] };
  for (let n = 1; n <= calls; n++) {
    const ticket = n === 1 || n === 17 ? 1 : 2 + ((n * 73 + 41) % (n - 1));
    pick = offer(pick, 1, n, ticket);
  }
  return { count: pick.seen, request: pick.slots[0] };
}

// One winning ticket for the newcomer. The former winner already represents
// all earlier callers equally. A second coin at three is the counterfactual.
export function chances(calls: number, tickets = calls) {
  if (!Number.isSafeInteger(calls) || calls < 2 || !Number.isSafeInteger(tickets) || tickets < 2)
    throw new RangeError('Compare at least two requests and two possible draws');
  const newcomer = 1 / tickets;
  const keep = (tickets - 1) / tickets;
  return { newcomer, keep, eachEarlier: keep / (calls - 1) };
}
