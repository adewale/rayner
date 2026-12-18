// Pure rules. Importing this module never loads the animation engine or a player.
export interface Model<S extends object, E extends string> {
  /** The operations a reader can attempt. */
  readonly events: readonly E[];
  /**
   * The model's step: pure, from the model module, and it returns a new state, or a refusal when
   * the state refuses the event: `refuse(reason)`, the reason in the reader's words, or `undefined`
   * for a refusal with no reason (a reader's button for it is disabled and says why, and
   * exploration does not follow it). One function says what an event does and, where it is
   * refused, why, so the buttons, their reasons and the model cannot disagree.
   */
  readonly next: (state: S, event: E) => S | Refusal | undefined;
}

/** Marks a refusal however many copies of the library are loaded (a model module and a scene may reach different ones). */
const REFUSAL = Symbol.for('rayner.refusal');

/**
 * What a model's `next` returns where the state refuses an event, with the reason in the reader's
 * words: `refuse('the ring is empty, so there is nothing to pop')`. Made by `refuse`.
 */
class Refusal {
  /** Why the model refuses the event, in the reader's words: what the player says of its button. */
  declare readonly [REFUSAL]: true;
  readonly reason: string;
  constructor(reason: string) {
    if (!reason.trim()) throw new RangeError('refuse(): the reason must be words; return undefined from next for a refusal with no reason');
    Object.defineProperty(this, REFUSAL, { value: true });
    this.reason = reason;
    Object.freeze(this);
  }
}

/**
 * A model's refusal of an event, with its reason in the reader's words: return it from `next`
 * where the state refuses the event. The player says the reason on the event's disabled button,
 * and `outcome` gives it as `{ refused: reason }`.
 */
export function refuse(reason: string): Refusal { return new Refusal(reason); }

/** Whether a value `next` returned is a refusal: `refuse(reason)`, from this copy of the library or another. */
export function isRefusal(value: unknown): value is Refusal {
  return typeof value === 'object' && value !== null && (value as Record<symbol, unknown>)[REFUSAL] === true;
}

export type { Refusal };

/**
 * The members of a state type that hold every one of `K`, with those parts required: a union's
 * members without them are dropped, and optional parts become present. What `having` narrows to.
 */
export type Having<S, K extends PropertyKey> =
  S extends unknown ? ([K] extends [keyof S] ? S & { [P in K]-?: Exclude<S[P & keyof S], undefined> } : never) : never;

/**
 * `state` narrowed to the shape with a defined own field for each key, or a TypeError if any is missing.
 * Use this to draw one chapter of a scene whose state changes shape by chapter (a union of shapes),
 * or an optional part of the state or of what is shown. `rayner check` draws every view from other steps' states too,
 * and counts a draw that throws on a state of another shape as one that reads its state.
 *
 *   const longitude = having(state, 'longitude').longitude;
 */
export function having<S extends object, K extends string>(state: S, ...keys: readonly [K, ...K[]]): Having<S, K> {
  const missing = keys.filter((k) => !Object.hasOwn(state, k) || (state as Record<string, unknown>)[k] === undefined);
  if (missing.length)
    throw new TypeError(`having(): this draw reads a state with ${missing.join(', ')}; this one has ${Object.keys(state).join(', ') || 'nothing'}`);
  return state as Having<S, K>;
}
