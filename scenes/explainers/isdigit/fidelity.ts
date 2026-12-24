import assert from 'node:assert/strict';
import type { Trace } from '../../../explain/testing.ts';
import { assertStepState, pictureWordsAt } from '../../../explain/testing.ts';
import {
  CHARS,
  LINEUP,
  PREDICATES,
  COUNTS,
  fields,
  flags,
  numericType,
  predicates,
  intOf,
  guarded,
  accepts,
} from './model.ts';
import type { CharId, Predicate } from './model.ts';

/** Every scenario's step state equals the model's answers for its character and its check. */
export function check(trace: Trace, values: Record<string, string>): void {
  const c = CHARS[values.char as CharId],
    guard = values.guard as Predicate;
  // The lineup step merged into outcome, which places the eight characters among the sets by numeric type.
  assertStepState(trace, 'outcome', {
    lineup: LINEUP.map((k) => ({ char: CHARS[k].char, type: numericType(CHARS[k]) })),
  });
  assert.ok(!trace.steps.some((s) => s.step === 'lineup'));
  assertStepState(trace, 'ucd', { fields: fields(c), numericType: numericType(c) });
  // The flags step is gone; the ucd step, which now says which field each check reads, holds the flags and answers.
  assertStepState(trace, 'ucd', { flags: flags(c), predicates: predicates(c) });
  assert.ok(!trace.steps.some((s) => s.step === 'flags'));
  // The sets step merged into outcome, which now draws the nested sets with their counts.
  assertStepState(trace, 'outcome', { counts: COUNTS });
  assertStepState(trace, 'guard', { guard: { predicate: guard, passes: predicates(c)[guard] } });
  if (values.char === 'super' && guard === 'isdigit') {
    assertStepState(trace, 'guard', { control: { char: '2', passes: true } });
    assert.equal(trace.steps.find((s) => s.step === 'guard')!.meta.predict?.answer, 'ASCII 2 only');
    assert.match(String(trace.steps.find((s) => s.step === 'int')!.meta.title), /int\('2'\) returns 2\. int\('²'\) raises ValueError/);
  }
  const passes = predicates(c)[guard];
  assertStepState(trace, 'int', { guard: { predicate: guard, passes }, int: intOf(c) });
  const readout = pictureWordsAt(trace, 'int').full;
  assert.ok(readout.includes(`${guard}() ${passes ? 'True' : 'False'}`), readout);
  assert.equal(readout.includes('Direct call'), !passes, readout);
  assertStepState(trace, 'outcome', { outcome: guarded(c, guard).outcome });
  assertStepState(trace, 'match', { accepts: Object.fromEntries(PREDICATES.map((k) => [k, accepts(k)])) });
  // The selected guard is the marked row. Counts come from the frozen Unicode 17 scan.
  const extra = { isdecimal: '0', isdigit: '128', isnumeric: '1,253' };
  const match = pictureWordsAt(trace, 'match').full;
  assert.ok(match.includes(`${guard}() (Guard alone accepts): ${extra[guard]} (this scenario’s check)`), match);
  assert.ok(match.includes(`${guard}() (int() alone accepts): 0`), match);
  assert.ok(match.includes('int("-7") = -7'), match);
}
