import assert from 'node:assert/strict';
import type { Trace } from '../../../explain/testing.ts';
import { assertStepState, pictureWordsAt } from '../../../explain/testing.ts';
import { ITEMS, ROTATED, find, run } from './model.ts';

/** Each authored scenario's steps against the program the explainer explains. */
export async function check(trace: Trace, values: Record<string, string>): Promise<void> {
  const items = values.credential === 'rotated' ? ROTATED : ITEMS;
  const ref = 'op://Personal/Cloud API/credential';
  const launched = run('desktop', { API_KEY: ref }, ['app'], items);
  assertStepState(trace, 'reader-boundary', { ref, value: launched.childEnv.API_KEY });
  const { found } = trace.steps.find(s => s.step === 'match')!.after as { found: ReturnType<typeof find> };
  assert.deepEqual(found.matches.map(m => [m.title, 'queries' in m && m.queries]), [['Cloud API', ['cloud api']]]);
  assert.deepEqual(found.suggestions?.map(s => [s.title, s.query]), [['Database', 'databse']]);
  assertStepState(trace, 'match', { found: find(['cloud api', 'databse'], items) });
  const listing = pictureWordsAt(trace, 'match').full.replace(/\s+/g, ' ');
  assert.ok(listing.includes('Cloud API match not close (focused)'), listing);
  assert.ok(listing.includes('Cloud Login no api not close'), listing);
  assert.equal(listing.split('(focused)').length - 1, 2, listing);
  assert.ok(listing.includes('Database no cloud, api close: suggested (focused)'), listing);
  assertStepState(trace, 'references', { leaked: 0 });
  assertStepState(trace, 'run', { argv: launched.argv, opEnv: launched.opEnv, childEnv: launched.childEnv });
}
