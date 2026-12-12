import type { Trace } from '../../../explain/testing.ts';
import { assertStepState } from '../../../explain/testing.ts';
import { ITEMS, ROTATED, find, run } from './model.ts';

/** Each authored scenario's steps against the program the explainer explains. */
export async function check(trace: Trace, values: Record<string, string>): Promise<void> {
  const items = values.credential === 'rotated' ? ROTATED : ITEMS;
  const ref = 'op://Personal/Cloud API/credential';
  const launched = run('desktop', { API_KEY: ref }, ['app'], items);
  assertStepState(trace, 'reader-boundary', { ref, value: launched.childEnv.API_KEY });
  assertStepState(trace, 'match', { matches: { 'cloud api': ['Cloud API'], databse: [] } });
  assertStepState(trace, 'match', { found: find(['cloud api', 'databse'], items) });
  assertStepState(trace, 'references', { leaked: 0 });
  assertStepState(trace, 'run', { argv: launched.argv, childEnv: launched.childEnv });
}
