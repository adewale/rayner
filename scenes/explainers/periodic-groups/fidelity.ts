import assert from 'node:assert/strict';
import type { Trace } from '../../../explain/testing.ts';
import { assertStepState, assertSteps } from '../../../explain/testing.ts';
import {
  NIST_UP_TO, POSITIONS, atomicNumber, periodLength, configText, coreOf, counted, gaps, listed, membersOf, position, predicted, shorthand, symbolOf,
} from './model.ts';
import type { Symbol } from './model.ts';

const CHOSEN: Record<string, Symbol> = { na: 'Na', cl: 'Cl', fe: 'Fe', cu: 'Cu', he: 'He' };

/** Every scenario's step state equals the model's answers for its element. */
export function check(trace: Trace, values: Record<string, string>): void {
  const symbol = CHOSEN[values.element!]!;
  const z = atomicNumber(symbol), p = position(z), group = p.group!, core = coreOf(z);
  assertSteps(trace, ['gap', 'column', 'fill', 'stack', 'names'], 'story');
  assert.equal(trace.steps.find(s => s.step === 'column')!.meta.predict?.answer, 'Longer rows lower down');
  assert.equal(trace.steps.find(s => s.step === 'stack')!.meta.predict?.answer, 'Neon');
  // Width alone puts He over Be here. The chemical exception comes in the next step.
  const place = { Na: '1st', Cl: '31st', Fe: '22nd', Cu: '25th', He: '2nd' } as const;
  const answer = place[symbol as keyof typeof place];
  assert.equal(trace.steps.find(s => s.step === 'fill')!.meta.predict?.answer, answer);
  assert.ok(String(trace.steps.find(s => s.step === 'stack')!.meta.caption).includes(answer));
  if (symbol === 'Cu') {
    assert.equal(trace.steps.find(s => s.step === 'fill')!.meta.predict?.answer, '25th');
    assert.match(String(trace.steps.find(s => s.step === 'stack')!.meta.caption), /Au and Rg.*25th.*column 2 \+ 9 = 11/);
  }
  assertSteps(trace, ['blocks', 'family'], 'detail');
  assertStepState(trace, 'column', { element: symbol, z, group, members: membersOf(group).map((m) => m.z), gaps: gaps(group) });
  // The fill step runs the filling rule over all 118 cells; its note is the element's own runs.
  // Laid side by side, a new row at each run of 2, its rows are the periods: 2, 8, 8, 18, 18, 32, 32.
  assertStepState(trace, 'fill', {
    lit: 118, layout: 'rows', filling: configText(predicted(z)), runs: predicted(z).map((s) => s.electrons),
    rows: [1, 2, 3, 4, 5, 6, 7].map(periodLength),
  });
  // Every full run of the filling rule is 2, 6, 10 or 14 long, as the fill step says.
  assert.deepEqual([...new Set(predicted(118).map((s) => s.electrons))].sort((a, b) => a - b), [2, 6, 10, 14]);
  // The stack step stacks runs of one length into the table, every cell in its block colour, the
  // run widths measured but unnamed, with helium still over beryllium where its run puts it.
  assertStepState(trace, 'stack', { lit: 118, blocks: true, strip: 'runs', helium: 'over-be', slid: true });
  assertStepState(trace, 'names', { blocks: true, strip: 'named', helium: 'over-ne', ghost: true, capacity: { s: 2, p: 6, d: 10, f: 14 } });
  // The blocks step names the runs and shows the element's own cells; it carries the old count step's
  // answers. NIST lists 88 of its 108 elements as the filling rule predicts: the other 20 are the
  // exceptions the NIST-ground test finds.
  assertStepState(trace, 'blocks', {
    trail: z, strip: 'named', ruleMatches: 88, capacity: { s: 2, p: 6, d: 10, f: 14 }, block: p.block,
    core, coreSymbol: core ? symbolOf(core) : null, count: p.count, adjustment: p.adjustment,
    listed: shorthand(listed(z), z), listedCount: counted(listed(z), z), ghost: symbol === 'He',
  });
  assertStepState(trace, 'stack', { relatives: { Al: '3s² 3p¹', Ga: '4s² 4p¹' } });
  assert.match(String(trace.steps.find(s => s.step === 'fill')!.meta.caption), /3s² 3p⁶.*4s² 3d¹⁰ 4p⁶/);
  // The four opening symbols travel with their cells. Other labels return at names.
  const tableMatches = (step: string) =>
    (trace.steps.find((s) => s.step === step)!.evidence ?? []).filter((e) => e.kind === 'match' && e.view === 'periodic:table');
  const [stacked] = tableMatches('stack');
  assert.equal(POSITIONS.length, 118);
  assert.ok(stacked, 'the stack step records its table redraw');
  const kept = ['Mg', 'Al', 'Ca', 'Ga'].join('').length;
  assert.equal(stacked.matched, POSITIONS.length + kept, 'all 118 cells and the four opening labels keep their identity');
  assert.ok(Number(stacked.removed) >= POSITIONS.reduce((n, p) => n + [...p.symbol].length, 0) - kept, 'the other labels leave the schematic');
  // The landing column, s then d then p widths, is the group for all but helium, whose run says 2.
  const last = predicted(z).at(-1)!;
  const landed = last.l === 's' ? last.electrons : last.l === 'd' ? 2 + last.electrons : 12 + last.electrons;
  assertStepState(trace, 'stack', { landed });
  assertStepState(trace, 'blocks', { landed });
  assert.equal(landed, symbol === 'He' ? 2 : group);
  assertStepState(trace, 'family', {
    family: membersOf(group).map((m) => m.z > NIST_UP_TO
      ? { symbol: m.symbol, config: null, count: null }
      : { symbol: m.symbol, config: shorthand(listed(m.z), m.z), count: counted(listed(m.z), m.z) }),
  });
}
