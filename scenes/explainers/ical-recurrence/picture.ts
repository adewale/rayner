import { Group, Rectangle, Text, keyed } from '../../../src/index.ts';
import type { DrawContext } from '../../../explain/drawing.ts';
import { DTSTART, GUEST, GUEST_MEETING, MASTER, counts, expand, occurrences, parseRule, short } from './model.ts';
import type { Change, VEvent, Meeting, Week } from './model.ts';
import { counted } from '../lib/format.ts';

// How the explainer's lists and the copies picture look, drawn from the model's VEVENTs alone.

export const RULE_STARTS = occurrences(DTSTART, parseRule(MASTER.rrules[0]!));
export const week = (slot: string) => `Week ${RULE_STARTS.indexOf(slot) + 1}`;

/**
 * Alice's meeting list, one row per week of the rule: the start her calendar shows, with what makes
 * it differ from the rule.
 */
export function rows({ components, meetings }: StoredObject): [string, string][] {
  const bySlot = new Map(meetings.map((m) => [m.slot, m]));
  return RULE_STARTS.map((slot) => {
    const m = bySlot.get(slot);
    if (!m) return [week(slot), 'skipped, EXDATE'];
    const c = components.find((v) => v.recurrenceId === slot);
    const notes = [
      m.start !== slot && 'moved',
      c?.attendees.includes(GUEST) && 'with Bob',
      m.cancelled && 'cancelled',
    ].filter(Boolean);
    return [week(slot), [short(m.start), ...notes].join(', ')];
  });
}
/** Bob's meeting list: his calendar knows nothing of weeks, only the meetings his copy holds. */
export const guestRows = (meetings: readonly Meeting[]): [string, string][] =>
  meetings.map(({ start, cancelled }) => ['Stand-up', [short(start), ...(cancelled ? ['cancelled'] : [])].join(', ')]);

// ------------------------------------------------------------------ the copies picture
// The six slots belong to Alice's recurrence. Bob's one invitation still lines up with its original date.
/** One stored copy as the copies step records it: what it counts, its weeks of Alice's rule, and its VEVENTs. */
export function calendarObject(components: readonly VEvent[]) {
  return { components, stored: counts(components), meetings: expand(components) };
}
export type StoredObject = ReturnType<typeof calendarObject>;
export interface CopyState extends StoredObject { weeks: Week[] }
export interface CopiesState { change: Change; alice: CopyState; bob: CopyState & { sent: string[] } }
export const day = (t: string) => short(t).split(', ')[0]!.split(' ').slice(1).join(' ');
export const copiesPicture = ({ copies: { alice, bob } }: { copies: CopiesState }, s: DrawContext) => {
  const { ink, soft, bad, emphasis } = s.look;
  const label = (value: string, x: number, y: number, color = ink) =>
    new Text(value, { fontSize: 0.56, color }).moveTo([x, y]);
  const strip = (copy: CopyState, name: string, top: number) => {
    const cancelled = copy.meetings.filter(m => m.cancelled).length;
    const attending = counted(copy.meetings.length - cancelled, 'meeting');
    const summary = cancelled ? `${cancelled} cancelled · ${attending}` : attending;
    const row = new Group(label(`${name} · ${summary}`, 0, top));
    copy.weeks.forEach((w, i) => {
      const slot = RULE_STARTS[i]!;
      const date = copy.meetings.find(m => m.slot === slot)?.start ?? slot;
      const x = (i - (RULE_STARTS.length - 1) / 2) * 2.49, y = top - 1.3;
      const status = w === 'excluded' ? 'EXDATE' : w === 'cancelled' ? 'CANCEL' : w === 'moved' ? 'moved' : '';
      const color = w === 'cancelled' || w === 'excluded' ? bad : w === 'moved' || slot === GUEST_MEETING ? emphasis : ink;
      const cell = new Rectangle({
        width: slot === GUEST_MEETING ? 2.56 : 2.18, height: 1.46, cornerRadius: 0.08, fill: 'none',
        stroke: w === 'absent' ? s.look.rule : color, strokeWidth: slot === GUEST_MEETING ? 0.07 : 0.035,
      }).moveTo([x, y]);
      if (w === 'excluded' || w === 'absent') cell.style.dashArray = '0.12 0.08';
      const entry = new Group(cell);
      if (w !== 'absent') entry.add(label(day(date), x, y + (status ? 0.31 : 0), color));
      if (status) entry.add(label(status, x, y - 0.31, color));
      row.add(keyed(entry, `${name}:${slot}`));
    });
    return row;
  };
  // The invitation and its cancellation occupy one column. A blank week has no date or message.
  const weeks = new Group(strip(alice, 'Alice', 2.7), strip(bob, 'Bob', 0));
  const rule = alice.stored.rrules ? 'Weekly rule' : 'No rule';
  const messages = bob.sent.map(message => message === 'CANCEL' ? 'cancellation' : 'invitation');
  return new Group(
    keyed(weeks, 'copies-weeks'),
    keyed(label(`Alice   ${rule} · ${counted(alice.stored.overrides, 'override')}`, 0, -2.86, soft), 'copies-alice'),
    keyed(label(`Bob   ${messages.join(' → ')} · no rule`, 0, -3.68, soft), 'copies-bob'),
  );
};
