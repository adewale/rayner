// Build-time live event obligations. This module has no browser inspection or receipt acceptance.
import type { Machine } from '../../explain/index.ts';
import { logStart, runLive } from '../../explain/internal.ts';
import { canonicalJson } from '../../src/internal.ts';
import type { Project } from './explain-project.ts';
import { firstPressPictures, pictureInventory, picturePath } from './explain-picture-inventory.ts';

type AnyMachine = Machine<object, string>;
type Scenario = Project['scenarios'][number];

/** The deeper browser sample, including its farthest picture; every first press is required regardless. */
export const LIVE_STATES = 6;

/**
 * The events each visited live state is reached by, from where the reader's events start: every
 * distinct picture one press away (durable state and transient result, regardless of limit); then, breadth first, the
 * states further on, until LIVE_STATES less one; and last the farthest state exploration reaches,
 * by its shortest events. A state the same as the start is not visited again, except that a
 * machine whose every event returns to the start (just-bash's lesson) has its first event pressed once.
 *
 * Why: the pictures one press away are the ones every reader who touches the buttons sees, and
 * there are few (two to five here); breadth first keeps each further state's link the shortest
 * that reaches it, so a failure names the fewest events; and the farthest state is where a story's
 * machine ends up (a full ring, the tenth request, every response landed), the picture most
 * likely to crowd. `rayner check` has drawn its bounded exploration in Node; this is the served
 * page's evidence for a sample of the same walk, at the two widths readers use. These visits do
 * not establish completeness when that walk was truncated.
 */
export function liveVisits(machine: AnyMachine, start: object, shown: Record<string, unknown> = {}): string[][] {
  const root = {state: start, shown}, immediate = firstPressPictures(machine, root);
  const chosen = immediate.map(picture => ({key: canonicalJson([picture.state, picture.shown]), path: [picture.event]}));
  const inventory = pictureInventory(machine, [root]);
  const reached = inventory.origins.map(origin => ({key: canonicalJson([origin.state, origin.shown]), path: picturePath(origin)})).filter(r => r.path.length);
  for (const r of reached) {
    if (chosen.length >= LIVE_STATES - 1) break;
    if (!chosen.some(c => c.key === r.key)) chosen.push(r);
  }
  const far = reached.at(-1);
  if (far && !chosen.some(c => c.key === far.key)) chosen.push(far);
  return chosen.map(r => [...r.path]);
}

/** Exact build-time event logs required independently of the browser's receipt rows. */
export async function liveReviewPlan(scenario: Scenario): Promise<{step: string; sent: string[]}[]> {
  const planned: {step: string; sent: string[]}[] = [];
  for (const [step, live] of scenario.live ?? []) {
    const resting = await runLive(scenario.Scene, step, live, []);
    const base = logStart(resting.machine, resting.rest);
    if (!base) continue;
    const shown = {...resting.shown};
    if (base.from === 'start' && resting.machine.spec.result) delete shown.result;
    for (const sent of liveVisits(resting.machine, base.state, shown)) planned.push({step, sent});
  }
  return planned;
}

