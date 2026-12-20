// Developer probes and recorded event logs. Neither reader presentation replays these logs.

import { cloneJson } from '../../src/internal.ts';
import type { Machine } from '../../explain/drawing.ts';
import { PAGE_QUERY } from '../../explain/internal.ts';

type AnyMachine = Machine<object, string>;

/** The URL key that holds the reader's events, beside `step` (explain/page-query.ts). */
export const SENT = PAGE_QUERY.sent;

/** What one event does from a state, for a button: its kind and the reason the reader is told. */
export type EventOutcome = { event: string; label: string; kind: 'next' } | { event: string; label: string; kind: 'refused' | 'beyond'; reason: string | null };

/** An event's button label: the machine's label for it, else the event itself. */
export function eventLabel(machine: AnyMachine, event: string): string {
  const labels = machine.spec.labels;
  return labels && Object.hasOwn(labels, event) ? labels[event] ?? event : event;
}

/** Every event of `machine` from `state`, in the machine's order, as its buttons show it. */
export function outcomes(machine: AnyMachine, state: object): EventOutcome[] {
  return machine.spec.events.map((event) => {
    const o = machine.outcome(state, event), label = eventLabel(machine, event);
    return 'next' in o ? { event, label, kind: 'next' as const }
      : 'beyond' in o ? { event, label, kind: 'beyond' as const, reason: o.beyond }
        : { event, label, kind: 'refused' as const, reason: o.refused };
  });
}

/**
 * The longest prefix of `log` the machine accepts from `start`, the state after each kept event,
 * and the first event it stops at, if any: an event the machine does not have, one it refuses,
 * or one beyond the story. A link's log is checked here before anything is drawn.
 */
export function acceptedLog(machine: AnyMachine, start: object, log: readonly string[]): {
  kept: string[];
  states: object[];
  stopped?: LogStop;
} {
  const states: object[] = [], { kept, stopped } = walkLog(machine, start, log, state => states.push(state));
  return { kept, states, ...(stopped ? { stopped } : {}) };
}

type LogStop = { event: string; kind: 'unknown' | 'refused' | 'beyond'; reason: string | null };
/** As acceptedLog, retaining only the final state when the reader needs no intermediate states. */
export function acceptedLogEnd(machine: AnyMachine, start: object, log: readonly string[]): { kept: string[]; state: object; stopped?: LogStop } {
  return walkLog(machine, start, log);
}
function walkLog(machine: AnyMachine, start: object, log: readonly string[], visit?: (state: object) => void): { kept: string[]; state: object; stopped?: LogStop } {
  const kept: string[] = [];
  let state: object = cloneJson(start, 'acceptedLog()', 'start');
  visit?.(state);
  for (const event of log) {
    if (!machine.spec.events.includes(event)) return { kept, state, stopped: { event, kind: 'unknown', reason: null } };
    const o = machine.outcome(state, event);
    if ('beyond' in o) return { kept, state, stopped: { event, kind: 'beyond', reason: o.beyond } };
    if ('refused' in o) return { kept, state, stopped: { event, kind: 'refused', reason: o.refused } };
    kept.push(event);
    state = o.next;
    visit?.(state);
  }
  return { kept, state };
}

/** A log as the URL writes it: events joined by commas, each escaped, with spaces as `+` and colons kept. */
export function encodeLog(log: readonly string[]): string {
  return log.map((e) => encodeURIComponent(e).replaceAll('%20', '+').replaceAll('%3A', ':')).join(',');
}
/** The log a URL's (already decoded) `sent` value holds; empty for none. */
export function decodeLog(value: string | null): string[] {
  return value ? value.split(',') : [];
}
