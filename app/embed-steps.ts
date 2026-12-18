import { isDetail, isStillExample, teachingIndices } from '../explain/internal.ts';
import type { TeachingStep } from '../explain/internal.ts';
import type { PlayerStep } from './embed-trace.ts';

/** Reference steps remain linkable and reviewable, outside the short reading path (explain/script.ts teachingIndices). */
export const storyIndices = teachingIndices;
export function adjacentStep(
  steps: readonly TeachingStep[],
  from: number,
  direction: 1 | -1,
): number {
  if (steps[from] && isDetail(steps[from])) return Math.max(0, Math.min(steps.length - 1, from + direction));
  const main = storyIndices(steps);
  return (direction === 1 ? main.find((i) => i > from) : main.findLast((i) => i < from)) ?? from;
}

/** Play only an adjacent transition. Moves and custom animation also have pre-hold frames. */
export function playsNext(
  steps: readonly Pick<PlayerStep, 'frame0' | 'holdFrame' | 'frame1' | 'meta'>[],
  from: number,
  to: number,
): boolean {
  const step = steps[to];
  return to === from + 1 && !!step && (step.holdFrame ?? step.frame1) > step.frame0 && !isStillExample(step);
}
