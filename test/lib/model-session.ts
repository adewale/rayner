// Exercise held model runs and transitions independently of the reader.
import type { LiveSession, Live, LivePlace } from '../../explain/live.ts';

/** Keep a reference to each live site, never the machine or its scene. */
export function livePlaces(live: ReadonlyMap<string, Live>): Map<string, LivePlace> {
  return new Map([...live].map(([step, { machine, ...place }]) => [step, place]));
}

export type Exploration<N> = { kind: 'none' } | { kind: 'live'; now: N; log: readonly string[]; session: LiveSession | null };
/**
 * What changes the exploration: the reader sends an event, takes the last one back (`undo`), takes
 * them all back (`reset`), a step opens live with a log (`link`, a link's kept events or none),
 * a run is held at the log's picture of the step it ran to (`held`, with that step's `now`), or the
 * reader leaves the step (`leave`: another step, Next, another scenario).
 */
export type ExploreAction<N> =
  | { kind: 'send'; event: string }
  | { kind: 'undo' }
  | { kind: 'reset' }
  | { kind: 'link'; now: N; log: readonly string[] }
  | { kind: 'held'; now: N; session: LiveSession }
  | { kind: 'leave' };

const sameLog = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((e, i) => e === b[i]);

/**
 * The exploration after `action`. A held run stays only while it can play the reader's next event:
 * a send keeps it when it is idle at the log before the event, and every other change drops it
 * (Undo and Reset go back past its picture; a send while it still plays, an animated finish cut
 * short, starts a fresh run). A run held for another step than the one live (`now`, compared by
 * identity), or for a log other than the one on show, is not taken.
 * Sending, Undo and Reset when nothing is live, and Undo and Reset with nothing sent, change nothing.
 */
export function explore<N>(live: Exploration<N>, action: ExploreAction<N>): Exploration<N> {
  switch (action.kind) {
    case 'leave':
      return { kind: 'none' };
    case 'link':
      return { kind: 'live', now: action.now, log: [...action.log], session: null };
  }
  if (live.kind === 'none') return live;
  switch (action.kind) {
    case 'send': {
      const s = live.session,
        keep = s && s.open && !s.busy && sameLog(s.log, live.log) ? s : null;
      return { ...live, log: [...live.log, action.event], session: keep };
    }
    case 'undo':
      return live.log.length ? { ...live, log: live.log.slice(0, -1), session: null } : live;
    case 'reset':
      return live.log.length ? { ...live, log: [], session: null } : live;
    case 'held':
      return action.now === live.now && action.session.open && sameLog(action.session.log, live.log) ? { ...live, session: action.session } : live;
  }
}

/**
 * `explore`, then close every held run the result does not hold: the one held before, and one
 * handed in that was not taken. Each closed run's scene, paused in the step with its mobjects and
 * its suspended `construct`, can then be collected.
 */
export function exploreAndClose<N>(live: Exploration<N>, action: ExploreAction<N>): Exploration<N> {
  const next = explore(live, action),
    kept = next.kind === 'live' ? next.session : null;
  for (const s of [live.kind === 'live' ? live.session : null, action.kind === 'held' ? action.session : null])
    if (s && s !== kept) s.close();
  return next;
}
