import type { ExplainerClass } from '../explain/index.ts';
import { afterMoves, prepareInterval } from '../explain/internal.ts';
import type { PlayerStep } from './embed-trace.ts';

/** The same intermediate states in either reading, with one sampler per continuous interval. */
export function sampler(Scene: ExplainerClass, step: PlayerStep) {
  let interval: ReturnType<typeof prepareInterval> | undefined;
  return async (offset: number) => {
    if (step.meta.raynerMoveCount) return afterMoves(Scene, step.step, offset);
    interval ??= prepareInterval(Scene, step.step);
    return (await interval)(offset);
  };
}
