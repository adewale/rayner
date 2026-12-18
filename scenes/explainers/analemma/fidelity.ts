import { assertSteps, assertStepState, type Trace } from '../../../explain/testing.ts';

export function check(trace: Trace) {
  const orbit = { tilt: 23.44, eccentricity: 0.0167 };
  const circle = { ...orbit, eccentricity: 0 };
  const days = { camera: 0, late: 41, high: 171, early: 306, year: 365 };
  assertSteps(trace, [...Object.keys(days), 'round', 'august', 'stride', 'may', 'still', 'oval', 'return']);
  for (const [id, day] of Object.entries(days)) assertStepState(trace, id, { ...orbit, day, through: day });
  assertStepState(trace, 'round', { ...circle, through: 365, day: 365 });
  assertStepState(trace, 'august', { ...circle, through: 365, day: 217 });
  assertStepState(trace, 'stride', { ...circle, through: 365, day: 217 });
  assertStepState(trace, 'may', { ...circle, through: 365, day: 126 });
  assertStepState(trace, 'still', { ...circle, tilt: 0, through: 365, day: 126 });
  assertStepState(trace, 'oval', { ...orbit, tilt: 0, through: 365, day: 126 });
  assertStepState(trace, 'return', { ...orbit, through: 365, day: 126 });
}
