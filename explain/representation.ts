import { AnimationGroup, type Animation, type Mobject } from '../src/index.ts';
import { ViewSync, type View } from './view.ts';
import type { Transition } from './machine.ts';
import type { Choreography } from './choreograph.ts';
import type { DrawContext } from './draw-context.ts';

/** Refine the path between two pictures. The model has already chosen the destination. */
export interface AnimationPolicy<S, E extends string> {
  transition: (parts: Choreography, change: { event: E; before: S; after: S }, drawing: DrawContext) => Animation | AnimationGroup;
}

type Facts = Readonly<Record<string, string | number | boolean>>;
/** A second level of names compares cases by the same facts, regardless of field order. */
export type Reading = Mobject | Facts | Readonly<Record<string, Facts>> | Readonly<Record<string, Mobject>>;

/** A reusable drawing. One instance identifies one picture throughout the narrative. */
export interface Representation<S, E extends string = string, Sh = object> {
  draw: (state: S, drawing: DrawContext, shown: Sh) => Reading;
  describe?: (state: S, shown: Sh) => string;
  /** Used for discrete model events. Without it, keyed parts move to their new positions. */
  animation?: AnimationPolicy<S, E>;
}

/** @internal Bind to this stop's views. Later selections cannot redirect a replay. */
export function composeMotion<S extends object, Sh extends object>(
  views: readonly View<Mobject, S, Sh>[],
  policies: readonly (AnimationPolicy<S, string> | undefined)[],
  drawing: DrawContext,
) {
  if (!policies.some(Boolean)) return undefined;
  return (action: Transition<S, string>, seconds?: number) => {
    const { event, before, after } = action;
    const moves = views.map((view, i) => {
      const policy = policies[i];
      if (policy) return policy.transition(action.choreograph(view), { event, before, after }, drawing);
      return new ViewSync(view, { runTime: seconds, match: { by: 'key', text: 'whole' } });
    });
    return moves.length === 1 ? moves[0]! : new AnimationGroup(moves);
  };
}
