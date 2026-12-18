import { assertSteps, assertStepState, type Trace } from '../../../explain/testing.ts';

// Independent pencil-and-paper counts in ticket order. In each row the
// first k cells replace one slot and all remaining cells keep the old sample.
export function check(trace: Trace, values: Record<string, string>) {
  const second = values.tape === 'second';
  assertSteps(trace, ['phone', 'two', 'coin', 'third', 'draw', 'tickets', 'replay', 'fourth', 'midnight', 'rule', 'compare', 'flips', 'pairs', 'together']);
  assertStepState(trace, 'phone', { incoming: 'A', prior: [''], outcomes: [['A']], row: 0, ticket: 1 });
  assertStepState(trace, 'two', { incoming: 'B', prior: ['A'], outcomes: [['B','A']], row: 0, ticket: second ? 1 : 2 });
  const beforeC = { incoming: 'C', prior: ['B','A'], row: second ? 0 : 1 };
  for (const step of ['coin','flips']) assertStepState(trace, step, { ...beforeC, outcomes: [['C','B'],['C','A']], ticket: 1 });
  for (const step of ['third','draw','compare','tickets','replay']) assertStepState(trace, step, { ...beforeC, outcomes: [['C','B','B'],['C','A','A']], ticket: second ? 1 : 2 });
  const last = { incoming: 'D', ticket: second ? 4 : 1 };
  for (const step of ['fourth','rule','midnight']) assertStepState(trace, step, { ...last, prior: ['C','B','A'], row: second ? 0 : 2,
    outcomes: [['D','C','C','C'],['D','B','B','B'],['D','A','A','A']] });
  for (const step of ['pairs', 'together']) assertStepState(trace, step, { ...last, prior: ['CB','AC','AB'], row: second ? 0 : 1,
    outcomes: [['DB','CD','CB','CB'],['DC','AD','AC','AC'],['DB','AD','AB','AB']] });
}
