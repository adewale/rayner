// Machines: a model driven by events, as a schedule. Each event is a SetState to the state
// the model computes, then a staged keyed sync of each view drawn from that state, or an authored
// transition that ends on those pictures. A machine is therefore an ordinary Succession: it seeks, traces
// and records like any other play, and the same `next` and views a reader would drive
// can be explored state by state by `rayner check`. See docs/MACHINES.md.

import { Animation, AnimationGroup, MadeAtTurn, Succession } from '../src/animation.ts';
import type { Match } from '../src/animation.ts';
import { SetState, stateTarget } from './state.ts';
import { canonicalJson, cloneJson, deepFreeze } from '../src/json.ts';
import type { JsonValue } from '../src/json.ts';
import { identifierRule, isIdentifier } from './settings.ts';
import { Group } from '../src/mobject.ts';
import { linear } from '../src/rate.ts';
import type { Scene, SceneInputs } from '../src/scene.ts';
import { modelViews, turnAction, ViewSync } from './view.ts';
import type { View } from './view.ts';
import type { Action } from './action.ts';
import type { Mobject } from '../src/mobject.ts';
import { choreograph } from './choreograph.ts';
import type { Choreography } from './choreograph.ts';
import type { SceneState } from '../src/scene.ts';
import type { ScheduledAnimation } from '../src/animation.ts';
import { offerMachine } from './machine-offers.ts';

/** Which keyed parts of a view must draw, or must be gone, during a named travel's move beat. */
export interface MotionRule {
  view: View;
  /** The exact travelling key passed to c.travel or pass; flight uses `<target>:flight`. */
  during: string;
  /** Each key identifies one subject in the source picture, destination picture, or both. */
  present?: readonly string[];
  absent?: readonly string[];
  /** Exact reading surfaces which this traveller must leave clear throughout its move.
   * Unlike present, this protects glyph ink from partial obstruction. Name contextual
   * text, not a label on the traveller's genuine source/destination attachment. */
  clearText?: readonly string[];
}

/** @internal A check attaches to the actual movement animation as the author constructs the trip. */
type RegisterTrip = (view: View, key: string, move: Animation) => void;
/** @internal Called at the start of each accepted, inspected event that declares motion. */
export type ObserveMotion = (machine: object, event: string, rules: readonly MotionRule[], views: readonly View[], target: (v: View) => Mobject) => RegisterTrip;

/** @internal Scene-local, scoped registration keeps the native checker out of the browser/player. */
export const motionObservers = new WeakMap<Scene, ObserveMotion>();

type EventTransition<S extends object, E extends string> = (t: Transition<S, E>, seconds?: number) => Animation | AnimationGroup;

interface MachineInput<S extends object, E extends string> {
  /** Pure observation the picture must distinguish; it must return a JSON value, which is checked when it runs (typed `unknown` so a value of an interface type is accepted). Omitted means the full model. Never changes exploration identity or which events are checked. */
  observe?: (state: Readonly<S>) => unknown;
  /** Exploration starts from a snapshot of scene.state at construction unless given another origin. */
  start?: S;
  /** Every event the machine accepts, in order: what a reader's buttons would be. */
  events: readonly E[];
  /** How the player's button names an event, where the event's own name would not read well (default: the event). */
  labels?: Partial<Record<E, string>>;
  /**
   * The model's step: pure, from the model module, and it returns a new state, or a refusal when
   * the state refuses the event: `refuse(reason)`, the reason in the reader's words, or `undefined`
   * for a refusal with no reason (a reader's button for it is disabled and says why, and
   * exploration does not follow it). One function says what an event does and, where it is
   * refused, why, so the buttons, their reasons and the model cannot disagree.
   */
  next: (state: S, event: E) => S | Refusal | undefined;
  /** A transient response, kept as shown.result for views and traces, outside durable state identity.
   * Called only for accepted events. Return undefined to clear the previous response. */
  result?: (t: { event: E; before: S; after: S }) => SceneState | undefined;
  /**
   * Where the explainer's story stops though the model would go on: the reason, in the reader's
   * words, when `event` from `state` is beyond the story (the client sends ten requests), else
   * undefined. Exploration does not follow it, and the player says the story ends there, not that
   * the model refuses. A bound only bounds: `rayner check` fails one on an event the model refuses
   * anyway, which is a refusal.
   */
  bound?: (state: S, event: E) => string | undefined;
  /**
   * Where the story ends: the reason, in the reader's words, when `state` is a finished one (the
   * tower is on C), else undefined. From a finished state every event the model would take is
   * beyond the story, with this reason, and every event it refuses stays a refusal with its own;
   * so a live step that ends finished starts the reader's events from `start`. It is `bound` for
   * the common case, without restating the model's refusals.
   */
  end?: (state: S) => string | undefined;
  /**
   * Authored motion for an event, built when its turn comes from the states before and after it
   * and the pictures it must end on, and played over the machine's `runTime`. When it ends, the
   * views take the pictures of `after`; `rayner check` plays every reachable transition and fails
   * one that does not end on them, or breaks an invariant on the way.
   */
  transition?: EventTransition<S, E> | MachineSpec<S, E>['transition'];
  /** Keyed context that must be present or absent during an actual travel beat. Evaluated by rayner check at the event's turn. */
  motion?: (t: Pick<Transition<S, E>, 'event' | 'before' | 'after' | 'target'>) => readonly (Omit<MotionRule, 'view'> & { view?: View | string })[];
  /** Defaults to the model pictures on screen when the machine is made. Pass an
   * explicit list for a subset, a machine made before entry, or a model-only run. */
  views?: readonly View<Mobject, S>[];
  /**
   * How the views morph when an event has no authored transition (default
   * `{ by: 'key', text: 'whole' }`: keyed parts keep their identity, and a keyed Text whose words
   * change is replaced, not morphed glyph by glyph). The morph is staged: parts that go fade out
   * over the first half, parts that come fade in over the second, and parts both pictures have
   * morph throughout, so a word and the word replacing it never overlap.
   */
  match?: Match;
  /** Each event's morph or transition, in seconds (default 0.6), or a function of the event and the states either side. */
  runTime?: number | ((t: { event: E; before: S; after: S }) => number);
  /** A positive finite integer: the most states explored per origin (default 256); a larger machine is sampled breadth first up to it. */
  limit?: number;
  /** Start reader events from the model's start even when the authored resting state can still move. */
  liveStart?: 'start';
}

/** The event-indexed form. A shared rule passed to the constructor becomes a map here. */
export interface MachineSpec<S extends object, E extends string> extends MachineInput<S, E> {
  start: S;
  views: readonly View<Mobject, S>[];
  transition?: Partial<Record<E, EventTransition<S, E>>>;
}

/**
 * What an authored transition is built from: the event, the states either side, and for each of
 * the machine's views, by the view itself, the picture it must end on (`target`) and a
 * choreography from its current picture to that one (`choreograph`). End each view on its target
 * and taking the pictures of the state moves nothing.
 */
export interface Transition<S, E> {
  event: E;
  before: S;
  after: S;
  /** The transient response of this accepted event, when the model supplies result(). */
  result?: SceneState;
  /** Destination picture. Omit for one drawing or name a drawing or one of its parts by key. */
  target(view?: View | string): Mobject;
  /** Animate the selected drawing's parts from the current state to the destination. */
  choreograph(view?: View | string): Choreography;
}

/** What one event does from a state: the next state, a refusal by the model (with its reason, if given), or the story's bound. */
export type Outcome<S> = { next: S } | { refused: string | null } | { beyond: string };

/** Marks a refusal however many copies of the library are loaded (a model module and a scene may reach different ones). */
const REFUSAL = Symbol.for('rayner.refusal');

/**
 * What a model's `next` returns where the state refuses an event, with the reason in the reader's
 * words: `refuse('the ring is empty, so there is nothing to pop')`. Made by `refuse`.
 */
export class Refusal {
  /** Why the model refuses the event, in the reader's words: what the player says of its button. */
  readonly reason: string;
  constructor(reason: string) {
    if (!reason.trim()) throw new RangeError('refuse(): the reason must be words; return undefined from next for a refusal with no reason');
    this.reason = reason;
    Object.defineProperty(this, REFUSAL, { value: true });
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

/**
 * A machine's spec as it keeps it: its defaults filled in, frozen, its lists and records its own
 * frozen copies, and its `start` a fresh copy at every read, so nothing changes the model after the
 * machine's identity and exploration are computed from it.
 */
type MachineModel<S extends object, E extends string> = Readonly<Required<Pick<MachineSpec<S, E>, 'match' | 'runTime' | 'limit'>> & MachineSpec<S, E>>;

// Exploration uses the same rules with or without a scene. A view or an observation
// can hide distinctions that change the next event, so only full model states identify visits.
type Rules<S extends object, E extends string> = Pick<MachineSpec<S, E>, 'start' | 'events' | 'next' | 'bound' | 'end' | 'limit'>;
const DEFAULT_LIMIT = 256;

function validateModel<S extends object, E extends string>(spec: Pick<Rules<S, E>, 'events' | 'limit'>, api: string) {
  if (!Array.isArray(spec.events) || !spec.events.length) throw new RangeError(`${api}: it needs at least one event`);
  for (const event of spec.events)
    if (!isIdentifier('event', event)) throw new RangeError(`${api}: ${JSON.stringify(event)} is not an event name; an event is ${identifierRule('event')}`);
  if (new Set(spec.events).size !== spec.events.length) throw new Error(`${api}: an event is listed twice; list each event once`);
  if (spec.limit !== undefined && (!Number.isInteger(spec.limit) || spec.limit <= 0))
    throw new RangeError(`${api}: limit must be a positive finite integer`);
}

// Both prediction and playback use array index order, independent of custom iteration
// or map methods. Capture the entire list before any rule or timing callback runs.
function sequenceEvents<E extends string>(events: readonly E[], api: string): E[] {
  if (!Array.isArray(events)) throw new TypeError(`${api}: expected a dense array of event names`);
  const snapshot: E[] = [];
  for (let i = 0, n = events.length; i < n; i++) {
    const event: E | undefined = Object.hasOwn(events, i) ? events[i] : undefined;
    if (typeof event !== 'string') throw new TypeError(`${api}: expected a dense array of event names, missing or invalid entry at index ${i}`);
    snapshot.push(event);
  }
  return snapshot;
}

function modelOf<S extends object, E extends string>(spec: Rules<S, E>, state: S, event: E) {
  const next = spec.next(state, event);
  return next === undefined ? { refused: null } : isRefusal(next) ? { refused: next.reason } : { next };
}

function outcomeOf<S extends object, E extends string>(spec: Rules<S, E>, state: S, event: E, api: string): Outcome<S> {
  if (!spec.events.includes(event)) throw new RangeError(`${api}: this machine takes ${spec.events.join(', ')}, not ${String(event)}`);
  const beyond = spec.bound?.(state, event);
  if (beyond !== undefined) return { beyond };
  const model = modelOf(spec, state, event);
  if (!('next' in model)) return model;
  const ended = spec.end?.(state);
  if (ended !== undefined) return { beyond: ended };
  // The next rule, a link and a drawing must see the same JSON fields as playback.
  return { next: cloneJson(model.next, api, `next(state, ${JSON.stringify(event)})`) as S };
}

function walk<S extends object, E extends string>(spec: Rules<S, E>, from: S, api: string, snapshot = (state: S) => state) {
  const start = snapshot(cloneJson(from, api, 'start') as S);
  const states = [{ state: start, path: [] as E[] }];
  const seen = new Set([canonicalJson(start)]);
  for (const { state, path } of states) {
    for (const event of spec.events) {
      const result = outcomeOf(spec, state, event, api);
      if (!('next' in result)) continue;
      const next = snapshot(result.next);
      const key = canonicalJson(next);
      if (seen.has(key)) continue;
      if (states.length === (spec.limit ?? DEFAULT_LIMIT)) return { states, complete: false };
      seen.add(key);
      states.push({ state: next, path: [...path, event] });
    }
  }
  return { states, complete: true };
}

/**
 * Every reachable model state with a shortest event path, in declaration order for ties.
 * For tests, silently losing a counterexample at the search limit would be a false pass.
 * The player and its reports may sample, but this operation requires a complete walk.
 */
export function exploreModel<S extends object, E extends string>(spec: Rules<S, E>): { state: S; path: E[] }[] {
  validateModel(spec, 'exploreModel()');
  const { states, complete } = walk({ ...spec, events: [...spec.events] }, spec.start, 'exploreModel()', deepFreeze);
  if (!complete) throw new RangeError(`exploreModel(): more than ${states.length} states reachable, raise limit or bound the model`);
  return states;
}

function accepted<S extends object, E extends string>(rules: Rules<S, E>, event: E, state: S, api: string): S {
  const o = outcomeOf(rules, state, event, api);
  if ('beyond' in o) throw new RangeError(`${api}: ${String(event)} is beyond the story in ${JSON.stringify(state)}: ${o.beyond}`);
  if ('refused' in o) throw new RangeError(`${api}: ${String(event)} is refused in ${JSON.stringify(state)}${o.refused ? `: ${o.refused}` : ''}`);
  return o.next;
}

// Only the pure model result can be reused. Motion, presentation, observation and
// independent exploration still run against the actual scene at their usual times.
function forecast<S extends object, E extends string>(rules: Rules<S, E>, start: S,
  moves: readonly E[][], api: string) {
  const states: [S, ...S[]] = [start], after: S[] = [];
  const results = new Map<string, S>();
  for (const group of moves) {
    for (const event of group) {
      const before = states.at(-1)!;
      const key = JSON.stringify([before, event]);
      const next = results.get(key) ?? accepted(rules, event, cloneJson(before, api, 'state') as S, api);
      results.set(key, next);
      states.push(next);
    }
    after.push(states.at(-1)!);
  }
  return { states, after, results };
}

interface GuidedRun<S extends object, E extends string> {
  readonly after: readonly S[];
  readonly moves: readonly (readonly E[])[];
  matches(rules: Rules<S, E>, inputs: string): boolean;
  attach(machine: Machine<S, E>): void;
  reframe(machine: Machine<S, E>, pictures: readonly View<Mobject, S>[], transition?: EventTransition<S, E>): void;
}

/** A model driven by events on one scene, typed by the scene's model type `S`. */
export class Machine<S extends object, E extends string> {
  private readonly scene: SceneInputs<S>;
  /** The spec the machine was made with, its defaults filled in. Frozen; its `start` is a fresh copy at every read. */
  get spec(): MachineModel<S, E> { return this.#spec; }
  #spec: MachineModel<S, E>;
  readonly #initialPictures: MachineModel<S, E>['views'];
  /** What the scene showed (`scene.shown`, as JSON) when the machine last played; exploration redraws under it. */
  private shownWhenPlayed: string | null = null;
  /** The step this machine last played in; exploration checks it on that step's stage. */
  private playedInStep: string | null = null;

  constructor(scene: SceneInputs<S>, spec: MachineInput<S, E>) {
    // The spec's shape is its type's to check; what a type cannot say is checked here.
    // A scene may read its events from its data (a statechart's arrows), as a list whose type does not carry its length.
    if (spec.motion !== undefined && typeof spec.motion !== 'function') throw new TypeError('new Machine(): motion must be a function of the event and its states');
    if (spec.liveStart !== undefined && spec.liveStart !== 'start') throw new RangeError("new Machine(): liveStart must be 'start' when supplied");
    validateModel(spec, 'new Machine()');
    for (const [event, label] of Object.entries<string | undefined>(spec.labels ?? {}))
      if (!label?.trim()) throw new RangeError(`new Machine(): the label of ${JSON.stringify(event)} must be words`);
    if (spec.observe !== undefined && typeof spec.observe !== 'function') throw new TypeError('new Machine(): observe must be a pure function');
    // A structurally compatible View may belong to a different scene; its sync would read that
    // scene while this machine updates this one. Reject the mismatch before registering it.
    const views = spec.views === undefined ? modelViews(scene) : spec.views;
    if (!views.length && spec.views === undefined)
      throw new RangeError('new Machine(): enter the model pictures first, or pass views explicitly (use [] for a model without pictures)');
    if (views.some((view) => !view.belongsTo(scene)))
      throw new RangeError('new Machine(): every view must belong to this scene; present the drawing on the same stage');
    this.scene = scene;
    this.#spec = frozenSpec(spec, scene, views);
    this.#initialPictures = this.spec.views;
    machinesOf(scene).push(this as unknown as Machine<object, string>);
  }

  /** Make this machine available to the reader at the current step. */
  offer(): void { offerMachine(this.scene, this); }

  /**
   * @internal What the scene showed when this machine last played (`scene.shown`), or null before it played.
   * A guided tour may change presentation between events. A machine with result() also replaces
   * shown.result. Exploration and the live player retain the other presentation fields.
   */
  get playedUnder(): SceneState | null { return this.shownWhenPlayed === null ? null : JSON.parse(this.shownWhenPlayed) as SceneState; }

  /**
   * @internal The step (its path) this machine last played in, or null before it played. Exploration runs
   * the scene again to that step's resting picture and checks every reachable state there, on the
   * stage the reader saw the machine on, not on whatever the run ends with.
   */
  get lastPlayedIn(): string | null { return this.playedInStep; }

  /**
   * @internal What identifies this machine across runs of its scene, beside its place in
   * `machinesOf(scene)`: its events, its start and its initial pictures' keys, as canonical JSON. Two
   * machines with the same events in another order, or another start, are different machines.
   */
  get identity(): string {
    return canonicalJson({
      events: this.spec.events,
      start: this.spec.start,
      views: this.#initialPictures.map((v) => v.key ?? null),
      ...(this.spec.liveStart ? { liveStart: this.spec.liveStart } : {}),
    });
  }

  /**
   * @internal What `event` does from `state`: the next state; or, refused by the model, its reason (what
   * `refuse` was given, or null for `undefined`); or beyond the story, the bound's reason, or `end`'s
   * where the state is finished and the model would take the event. The bound is asked first, so
   * `next` is never asked for a state the story does not reach.
   */
  outcome(state: S, event: E, api = 'machine.send()'): Outcome<S> {
    return outcomeOf(this.spec, state, event, api);
  }

  /** @internal What the model alone says of `event` from `state`, the story's bound aside: the next state, or a refusal and its reason. */
  model(state: S, event: E): { next: S } | { refused: string | null } {
    return modelOf(this.spec, state, event);
  }

  /** @internal The state after `event` from `state`, or undefined when the model refuses it or it is beyond the story. */
  after(state: S, event: E): S | undefined {
    const o = this.outcome(state, event);
    return 'next' in o ? o.next : undefined;
  }

  /**
   * @internal The transition for `event` from `before` to `after`, with each view's target placed where it
   * will finish now (when the transition is built: its turn in a play, or exploration).
   */
  transitionFor(event: E, before: S, after: S): Transition<S, E> {
    const { views } = this.spec, placed = new Map<View, Mobject>();
    // Resolve against the machine's pictures, never a similarly named annotation
    // elsewhere on the stage. A part may appear or disappear during this move.
    const resolve = (subject?: View | string): View => {
      if (typeof subject === 'string') {
        const matches = views.filter(v => v.key === subject || v.current.find(subject) || target(v).find(subject));
        if (matches.length !== 1) throw new RangeError(`machine.send(): expected one picture containing ${subject}, found ${matches.length}`);
        return matches[0]!;
      }
      if (subject) return subject;
      if (views.length !== 1) throw new Error('machine.send(): choose a picture when there is more than one');
      return views[0]!;
    };
    const target = (subject?: View | string): Mobject => {
      const view = resolve(subject);
      if (!views.includes(view)) throw new RangeError(`machine.send(): the transition for ${String(event)} asked for a view this machine does not have; list it in views`);
      if (!placed.has(view)) placed.set(view, view.placed(after));
      return placed.get(view)!;
    };
    // present() adopted this event's response before the views began moving.
    const result = this.spec.result ? this.scene.shownJson().result as SceneState | undefined : undefined;
    const observe = motionObservers.get(this.scene);
    const register = observe && this.spec.motion
      ? observe(this, event, this.spec.motion({event, before, after, target}).map(rule => ({ ...rule, view: resolve(rule.view) })), views, target)
      : undefined;
    return {
      event, before, after, ...(result === undefined ? {} : {result}), target,
      choreograph: subject => {
        const view = resolve(subject);
        return choreograph(view.current, target(view), register && ((key, move) => register(view, key, move)));
      },
    };
  }

  /** @internal Adopt an accepted event's transient result; exploration uses the same presentation path. */
  present(event: E, before: S, after: S): void {
    if (!this.spec.result) return;
    const {result: _previous, ...shown} = this.scene.shownJson();
    const result = this.spec.result({event, before, after});
    this.scene.shown = result === undefined ? shown : {...shown, result: cloneJson(result, 'machine.result()', 'result')};
  }

  /**
   * One event from `from` (default: the scene's state now), as an action (see Action): await it,
   * or hand it to play(), a Succession or a group. The model's next state is adopted and recorded
   * as `{ kind: 'event', event }`, then the views morph to it, or the event's authored transition
   * plays and the views finish on it. It is built for `from`, so it refuses to play from any other
   * state, and a refused event is refused here, before anything plays.
   */
  send(event: E, from: S = this.scene.state): Action {
    const { play } = this.schedule(event, from);
    return turnAction(this.scene, 'machine.send()', play.runTime, () => play, [stateTarget(this.scene)]);
  }

  // Keep at most one forecast per machine. Comparing a different starting
  // state must not displace the run that the reader will actually see.
  #forecast?: ReadonlyMap<string, S>;

  /** The starting model and the model after each event, without changing the scene or creating actions.
   * Playback can reuse a preview from the current state. The returned states are independent copies. */
  preview(events: readonly E[], from: S = this.scene.state): [S, ...S[]] {
    const api = 'machine.preview()';
    const sequence = sequenceEvents(events, api);
    const start = cloneJson(from, api, 'from') as S;
    const { states, results } = forecast(this.spec, start, [sequence], api);
    if (sequence.length && JSON.stringify(start) === JSON.stringify(this.scene.state)) this.#forecast = results;
    return states.map(state => cloneJson(state, api, 'state') as S) as [S, ...S[]];
  }

  /** @internal Prepare only the model. Build each animation at its turn with the actual pictures. */
  static guided<S extends object, E extends string>(rules: Rules<S, E>, groups: readonly (readonly E[])[],
    previous?: GuidedRun<S, E>): GuidedRun<S, E> {
    const api = 's.present()';
    validateModel(rules, api);
    const moves = groups.map(group => sequenceEvents(group, api));
    const start = cloneJson(rules.start, api, 'start') as S;
    // A second telling can use different names, pictures and timing. Reuse only
    // the last run on this stage and only for identical pure rules and inputs.
    const inputs = JSON.stringify([start, rules.events, moves]);
    if (previous?.matches(rules, inputs)) return previous;
    const { next, bound, end } = rules;
    const { after, results } = forecast(rules, start, moves, api);
    return {
      moves,
      matches: (model, key) => key === inputs && model.next === next && model.bound === bound && model.end === end,
      after: after.map(state => deepFreeze(state)),
      reframe(machine, pictures, transition) {
        // Keep the prepared moves, original start and frozen snapshots for
        // earlier stops. Only the current pictures participate in the next move.
        machine.#spec = frozenSpec({ ...machine.spec, transition }, machine.scene, pictures);
      },
      attach(machine) {
        const spec = machine.spec;
        if (!this.matches(spec, JSON.stringify([spec.start, spec.events, moves])))
          throw new Error('s.present(): the model changed while preparing the story');
        machine.#forecast = results;
      },
    };
  }

  /** What one event plays from `from` (see send): its state change, then the views' morph or the transition and the views' finish. */
  private schedule(event: E, from: S) {
    const before = cloneJson(from, 'machine.send()', 'from') as S;
    const prepared = typeof event === 'string' ? this.#forecast?.get(JSON.stringify([before, event])) : undefined;
    const after = prepared === undefined ? accepted(this.spec, event, before, 'machine.send()')
      : cloneJson(prepared, 'machine.send()', 'after') as S;
    const { views } = this.spec;
    const transition = this.transitionPlay(event, before, after);
    const built = canonicalJson(before);
    const play = new Succession([
      new SetState(this.scene, (current) => {
        if (canonicalJson(current) !== built) throw new Error(`machine.send(): ${String(event)} was built for ${JSON.stringify(before)} but plays from ${JSON.stringify(current)}; send it when the state it plays from is the state now`);
        this.playedInStep = this.scene.currentStep?.path ?? null;
        this.present(event, before, after);
        this.shownWhenPlayed = JSON.stringify(this.scene.shown);
        return after;
      }, { event }),
      transition
        // The transition's motion, then the views take the pictures of `after`: a sync that moves
        // nothing when the transition ended where the model says (rayner check holds it to that).
        ? new Succession([transition, new TakePictures(this.scene, views)])
        // No authored motion: each view's keyed morph, staged, so what goes is gone before what comes appears.
        : this.defaultPlay(event, before, after),
    ]);
    return { play, after };
  }

  /**
   * @internal What `event` from `before` to `after` plays when it has no authored transition: each
   * view's keyed morph, staged, so what goes is gone before what comes appears, over the event's run
   * time. `rayner check` plays it to judge its motion, as it plays an authored one.
   */
  defaultPlay(event: E, before: S, after: S): AnimationGroup {
    const { views, match } = this.spec;
    const runTime = views.length ? this.runTimeOf(event, before, after) : 0;
    const syncs = views.map(v => new ViewSync(v, { match, runTime }));
    if (!this.spec.motion) return new AnimationGroup(syncs);
    // A declaration still needs a witness when an author removes the whole travel transition.
    const machine = this;
    return new class extends AnimationGroup {
      protected override doBegin(): void {
        if (motionObservers.has(machine.scene)) machine.transitionFor(event, before, after);
        super.doBegin();
      }
    }(syncs);
  }

  /** The run time of `event` from `before` to `after`: the spec's, or what its function gives. */
  private runTimeOf(event: E, before: S, after: S): number {
    return typeof this.spec.runTime === 'function' ? this.spec.runTime({ event, before, after }) : this.spec.runTime;
  }

  /**
   * @internal The authored transition for `event` from `before` to `after` as `send` plays it, without
   * the event's state change before it or the views taking the pictures after it: made from the pictures on screen
   * when its turn comes in a play, over the event's run time. Null when the event has no authored
   * transition. `rayner check` plays each one this way, in a play of the explored scene.
   */
  transitionPlay(event: E, before: S, after: S): ScheduledAnimation | null {
    const transitions = this.spec.transition;
    const authored = transitions && Object.hasOwn(transitions, event) ? transitions[event] : undefined;
    if (!authored) return null;
    const seconds = this.runTimeOf(event, before, after);
    return new WhenItsTurnComes(String(event), () => authored(this.transitionFor(event, before, after), seconds), this.spec.views, seconds);
  }

  /** Events in turn, each from where the last left the state (default start: the scene's state now), as one action. */
  sendSequence(events: readonly E[], from: S = this.scene.state): Action {
    const sequence = sequenceEvents(events, 'machine.sendSequence()');
    let at = from;
    const schedule = new Succession(sequence.map((e) => {
      const { play, after } = this.schedule(e, at);
      at = after;
      return play;
    }));
    return turnAction(this.scene, 'machine.sendSequence()', schedule.runTime, () => schedule, sequence.length ? [stateTarget(this.scene)] : []);
  }

  /**
   * @internal Every state reachable from `from` (default: the start), breadth first, with the shortest
   * events that reach it (so a state that fails a check is reported by its shortest way there),
   * up to `limit` states. States are compared as JSON, whatever the order of their keys.
   */
  reachable(from: S = this.spec.start): { state: S; path: E[] }[] {
    return this.explore(from).states;
  }

  /**
   * @internal A bounded breadth-first walk and whether it exhausted the graph from this origin.
   * Reaching the limit alone does not mean sampling: the admitted states may be the whole graph.
   * At the limit, inspect their outgoing edges until an unvisited state proves truncation.
   * Keep this result before combining origins; deduplicating states cannot establish completeness.
   */
  explore(from: S = this.spec.start): { states: { state: S; path: E[] }[]; complete: boolean } {
    return walk(this.spec, from, 'machine.explore()');
  }
}

/** @internal A detached, validated observation. It is never a machine-state identity. */
export function observedValue<S extends object, E extends string>(machine: Machine<S, E>, state: S, where?: string): JsonValue {
  const read = () => {
    const input = cloneJson(state, 'machine.observe()', 'model') as S;
    const before = canonicalJson(input);
    const value = machine.spec.observe ? machine.spec.observe(input) : input;
    if (canonicalJson(input) !== before) throw new TypeError('machine.observe(): the selector must not change the model');
    const copied = cloneJson({ value }, 'machine.observe()', 'observation');
    if (!Object.hasOwn(copied, 'value')) throw new TypeError('machine.observe(): the selector must return a JSON value');
    return copied.value!;
  };
  try {
    const value = read();
    if (machine.spec.observe && canonicalJson(value) !== canonicalJson(read())) throw new TypeError('machine.observe(): repeated observations of the same model must agree');
    return value;
  } catch (error) {
    if (!where) throw error;
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`machine.observe(): ${where}: ${detail.replace(/^machine\.observe\(\):\s*/, '')}`, { cause: error });
  }
}

// Copy the declared options, including getters on a structural KeyMatch.
function frozenMatch(match: Match = { by: 'key', text: 'whole' }): Match {
  if (typeof match !== 'object') return match;
  if (!match || match.by !== 'key') throw new TypeError("new Machine(): a match object must specify by: 'key'");
  const { text, unkeyed, fallback } = match;
  return Object.freeze({ by: 'key', ...(text !== undefined && { text }),
    ...(unkeyed !== undefined && { unkeyed }), ...(fallback !== undefined && { fallback }) });
}

/**
 * `spec` with its defaults, kept apart from the caller's object: a frozen copy whose events, views,
 * labels and transitions are frozen copies too, and whose `start` is copied at construction and again
 * at every read, so neither the caller nor a reader can change what the machine explores.
 */
function frozenSpec<S extends object, E extends string>(spec: MachineInput<S, E>, scene: SceneInputs<S>, views: MachineSpec<S, E>['views']): MachineModel<S, E> {
  const { transition, start: origin, match, runTime = 0.6, ...fields } = spec;
  const events = Object.freeze([...spec.events]);
  const transitions = typeof transition === 'function'
    ? Object.fromEntries(events.map(event => [event, transition])) as MachineSpec<S, E>['transition']
    : transition && { ...transition };
  const copy = (state: unknown): S => cloneJson(state, 'new Machine()', 'start') as S;
  const start = copy('start' in spec ? origin : scene.state);
  return Object.freeze({
    ...fields, runTime, limit: spec.limit ?? DEFAULT_LIMIT,
    match: frozenMatch(match),
    get start() { return copy(start); },
    events,
    views: Object.freeze([...views]),
    ...(spec.labels ? { labels: Object.freeze({ ...spec.labels }) } : {}),
    ...(transitions ? { transition: Object.freeze(transitions) } : {}),
  });
}

/**
 * The transition, made when its turn comes from the pictures on screen then: a transition in a
 * replay starts from the pictures the event before it finished on, which do not exist when the
 * replay is built. Before it begins it declares the views as what it writes. What it makes may
 * wait for what it reads (`s.show` of a diagram not laid out yet, `d.morph`): the play waits for
 * that before its next frame. It plays over `runTime`, with the made animation's own easing.
 */
class WhenItsTurnComes extends MadeAtTurn {
  readonly #make: () => Animation | AnimationGroup;
  constructor(event: string, make: () => Animation | AnimationGroup, declared: readonly Mobject[], runTime: number) {
    super(`machine.send(${JSON.stringify(event)})`, 'the transition', runTime, declared);
    this.#make = make;
  }
  protected override make(): ScheduledAnimation[] {
    return [this.#make()];
  }
  protected override slots(made: readonly ScheduledAnimation[]): Array<[number, number]> {
    const duration = Math.max(0, ...made.map(a => a.runTime));
    if (duration > this.runTime + 1e-8)
      throw new RangeError(`${this.call}: authored transition lasts ${duration.toFixed(3)} s but the event allows ${this.runTime.toFixed(3)} s; increase the machine runTime or shorten the transition instead of compressing its fades`);
    return super.slots(made);
  }
}

/**
 * The views take the pictures of the state reached, with no motion: an authored transition already
 * brought what is on screen there (rayner check holds it to that). Each keyed part takes its drawn
 * counterpart's data in place (a morphed Text gets its new string) and the parts go back into the
 * drawn picture's stacking order, so every part keeps its identity for the next event. A picture
 * whose parts do not line up by key (one unkeyed, or a key two siblings share) is swapped for the
 * drawn one instead. It lasts one of the scene's frames.
 */
class TakePictures extends Animation {
  views: readonly View[];
  scene: Scene;
  constructor(scene: Scene, views: readonly View[]) {
    super(views[0] ?? new Group(), { runTime: 1 / scene.fps, rateFunc: linear });
    this.scene = scene; this.views = views;
  }
  protected override doBegin(): void {}
  protected override doInterpolate(): void {}
  protected override doFinish(): void {
    for (const v of this.views) {
      const drawn = v.placed(this.scene.state), current = v.current;
      const byKey = new Map(current.children.map((c) => [c.key, c] as const));
      // Parts line up when every key names one part on each side: a key two siblings share names neither.
      const lines = byKey.size === current.children.length && new Set(drawn.children.map((d) => d.key)).size === drawn.children.length &&
        drawn.children.length === current.children.length && drawn.children.every((d) => d.key !== undefined && byKey.get(d.key)?.sameShapeAs(d));
      if (!lines) { v.rebuild(); continue; }
      // Kept parts in the drawn order, then the whole picture takes the drawing: the parts keep
      // their identities, and the root takes its own fields too (a card's lit row, a code
      // panel's focus, what it says it emphasises), not just its children's.
      current.add(...drawn.children.map((d) => byKey.get(d.key)!));
      current.invalidateBox();
      if (current.sameShapeAs(drawn)) current.become(drawn);
      else { for (const d of drawn.children) byKey.get(d.key)!.become(d); current.invalidateBox(); }
    }
  }

  override targets(): Mobject[] { return [...this.views]; }
}

const registry = new WeakMap<object, Machine<object, string>[]>();
/** The machines a scene made, in order: what `rayner check` explores after a run. */
export function machinesOf(scene: Scene): Machine<object, string>[] {
  let list = registry.get(scene);
  if (!list) registry.set(scene, (list = []));
  return list;
}
