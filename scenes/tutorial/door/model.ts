import { refuse } from '../../../explain/model.ts';
import type { Refusal } from '../../../explain/model.ts';

// A door that can be opened, closed, locked and unlocked: the model a machine drives. It is pure
// and draws nothing, so its test can check every state and every refusal.

export type Door = 'open' | 'closed' | 'locked';
/** Every event, in the order the player shows its buttons. */
export const DOOR_EVENTS = ['open', 'close', 'lock', 'unlock'] as const;
export type DoorEvent = typeof DOOR_EVENTS[number];
export type DoorState = { door: Door };

/** Where the door starts: locked. */
export const doorStart = (): DoorState => ({ door: 'locked' });

/**
 * The door after `event`, or the model's refusal with its reason, written to follow the event's
 * name ("open: the door is locked, so unlock it first").
 */
export function doorNext(state: DoorState, event: DoorEvent): DoorState | Refusal {
  const { door } = state;
  switch (event) {
    case 'open':
      if (door === 'locked') return refuse('the door is locked, so unlock it first');
      return door === 'closed' ? { door: 'open' } : refuse('the door is open already');
    case 'close':
      return door === 'open' ? { door: 'closed' } : refuse(`the door is ${door === 'locked' ? 'closed and locked' : 'closed'} already`);
    case 'lock':
      if (door === 'open') return refuse('an open door cannot lock, so close it first');
      return door === 'closed' ? { door: 'locked' } : refuse('the door is locked already');
    case 'unlock':
      return door === 'locked' ? { door: 'closed' } : refuse(`the door is ${door}, not locked`);
  }
}
