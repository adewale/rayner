import { settingsOf, type Settings, type Setting, type ExplainerMeta } from './settings.ts';
import { Scene, StopScene, type EndedStep, type SceneClass, type SceneInputs } from '../src/scene.ts';
import { Mobject, VMobject, Group, Rectangle, Circle, Text, FadeIn, FadeOut, Transform, keyed } from '../src/index.ts';
import { linear } from '../src/rate.ts';
import { StateTween, tweenState, modelViews, turnAction, view, View, syncPictures, type SyncOptions } from './view.ts';
import { sampleAnimation, Animation, AnimationGroup, Succession } from '../src/animation.ts';
import { stateTarget } from './state.ts';
import { Machine, type MachineSpec, type MotionRule, type Transition } from './machine.ts';
import { guidedOnly } from './machine-offers.ts';
import { composeMotion, type Representation, type Reading } from './representation.ts';
import type { Choreography } from './choreograph.ts';
import { observation } from './observation.ts';
import { cloneJson } from '../src/json.ts';
import type { Vec, Box, FadeOptions, SceneColors } from '../src/index.ts';
import { setDrawn, keepOnTop, setStepState } from '../src/scene.ts';
import { center, contains, overlaps, pad, unionBoxes } from '../src/box.ts';
import { atHome } from '../src/svg.ts';
import { FRAME, STAGE_BOX, zoomOf } from '../src/units.ts';
import { isDetail, teaching } from './script.ts';
import type { StepKind, StepPrediction } from './script.ts';
import type { StepAudio } from './audio.ts';
import { tool, Sketch, oneStrokeEach } from './annotate.ts';
import type { ToolKind } from './annotate.ts';
import { Diagram } from './diagrams.ts';
import { action } from './action.ts';
import type { Action } from './action.ts';
import { onCodeReplacement, type BeatPlan } from '../src/animation.ts';
import type { ShowOptions, DiagramPicture } from './diagrams.ts';
import { Card, wrappedFields } from './panels.ts';
import type { CodeBlock, CardRow, CardOptions, CodeBlockOptions } from './panels.ts';
import { card, code } from './drawing.ts';
import { diagramKey, resolverOf } from './diagram-snapshot.ts';
import type { DiagramSpec, DiagramSnapshot } from './diagram-snapshot.ts';
import type { Palette } from '../src/color.ts';
import { palette } from './palettes.ts';
import { soft, emphasises, emphasis, bad, regionBox, opening, partsSeen, REGIONS, checkPalette, checkSize } from './look.ts';
import type { Region, Look, StageRegion } from './look.ts';
import { picture, shownNames } from './trace.ts';
import { wordsOf, langOf } from './words.ts';
import type { Description } from './trace.ts';
import { physicalAt } from './layout-direction.ts';
import type { LayoutDirection } from './layout-direction.ts';
import { drawContext, type DrawContext } from './draw-context.ts';
import { installedTextContext } from '../src/text-context.ts';

export interface StageOptions {
  /** Default card field order and the meaning of logical start/end regions. */
  direction?: LayoutDirection;
  /** An Agentic Mermaid style: the stage's palette and the style of every diagram that names none. */
  style?: string;
  /** Colours for a stage that differ from its style's (or that has no diagrams). */
  palette?: Palette;
  /**
   * What the heading shows. By default it follows each step's `title`, so the
   * stage itself (poster, still) says which idea is on screen.
   * A string fixes it; `false` leaves the whole frame to the scene.
   */
  heading?: 'step' | string | false;
  /** The heading's font size; at the default 0.36 it is under 12 px on a 390 px phone, at 0.5 about 12. */
  headingSize?: number;
  /** Number each step's heading (a circled 1, 2, 3 before the title). On by default when the heading follows the steps. */
  numbered?: boolean;
}
/**
 * What kept native objects show, in words, for the description: a sentence, or a
 * function for a drawing that changes. Without it, their visible text is listed.
 */
export type Describe = { describe?: string | (() => string) };

/**
 * One step of a stepped explanation: its words, the state it records, and its picture as a
 * function of that state. `rayner check` redraws every step from the state its trace recorded,
 * after the run, and fails a step whose picture differs: a `draw` that reads anything another
 * step changes, rather than its own state, cannot pass.
 */
export interface StagedStep<S extends object = Record<string, unknown>, R extends Reading = Mobject> {
  id: string;
  title: string;
  line?: string;
  caption: string;
  /** The step's local input (JSON), drawn here and recorded in StepRecord.state. */
  example: S;
  /** The step's picture, from its specimen and a detached snapshot of the drawing context. */
  draw: (state: S, context: DrawContext) => R;
  audio?: StepAudio;
  /** Which path this step is on, when not the list's (see StagedStepsOptions). */
  kind?: StepKind;
  /** A prediction the reader commits to on this step, answered by a later one (`StepMeta`'s `predict`). */
  predict?: StepPrediction;
  /** Keys of the parts the step is about, when that is less than the whole picture: a phone opens on them. */
  opening?: readonly string[];
  /**
   * What the picture shows, in words, from the step's state: for a picture whose meaning is its
   * geometry rather than its labels. Without it the picture is described by its text. Either way,
   * a part that describes itself (a card, a code panel, a note, a dimension line) is described by
   * its own words as well.
   */
  describe?: (state: S) => string;
}
type StepInput<S extends object> = Omit<StagedStep<S, Reading>, 'example'> & { state: S; live?: never };
/** A step can omit its drawing when all the state fields fit a labelled card. */
type CardStep<S extends object> = Omit<StepInput<S>, 'draw'> & { draw?: never };
type Interval<S> = { stateAt: (t: number) => S; runTime?: number; state?: never };
type Timed<S extends object> = Omit<StepInput<S>, 'state'> & Interval<S>;
type Illustrated<T, Model> = (StepOf<T> & { stateAt?: never; runTime?: never }) | ([T] extends [Model & object] ? Timed<T> : never);
type StepOf<S> = S extends object
  ? StepInput<S> | (S extends Record<keyof S, string | number | boolean> ? CardStep<S> : never)
  : never;

/** The keys are the labels. Keep all the values in the checked view and its text description. */
function stateCard(state: object, context: DrawContext, layout?: { width: number; top: number }, minimumWidth?: number) {
  const rows = Object.entries(state);
  if (!rows.length || rows.some(([label, value]) =>
    !label.trim() || !['string', 'number', 'boolean'].includes(typeof value) || !String(value).trim()))
    throw new TypeError('s.present(): give the card named, non-empty text, number or boolean fields, or supply draw(state, context)');
  const width = CONTENT[2] - CONTENT[0];
  let panel = new Card(context, rows, { size: 0.64, width: layout && layout.width < width ? layout.width : undefined, minimumWidth });
  if (panel.panel.width() > width) {
    const wrapped = wrappedFields(context, panel, width, CONTENT[3] - CONTENT[1]);
    const top = wrapped.panel.box()![3];
    wrapped.picture.shift([0, (layout?.top ?? Math.min(top, CONTENT[3])) - top]);
    return wrapped;
  }
  if (layout && layout.width >= width) panel = card(context, rows, { size: 0.64, width: layout.width });
  if (layout) panel.shift([0, layout.top - panel.panel.box()![3]]);
  keyed(panel.panel, 'state:panel');
  for (const [name, label] of panel.labels) {
    keyed(label, 'label:' + name);
    keyed(panel.values.get(name)!, 'value:' + name);
  }
  return { panel: panel.panel, picture: panel };
}

/** Options for `stage.present`: `kind` puts every step on that path (default 'main'). */
interface StagedStepsOptions { kind?: StepKind }
// Steps inherit their drawings until the narrative selects others. Inputs come from
// recorded states or from running the model. An event cannot also supply its result.
type Story = Pick<StepInput<object>, 'id' | 'title' | 'line' | 'caption' | 'audio' | 'kind' | 'predict'>;
// Field names carry identity. A reading is either plain facts or positioned parts.
// Never use insertion order to guess which entity a changed value belongs to.
type ReadingLayout = { box?: Box };
const automaticCards = new WeakMap<Mobject, ReadingLayout>();

// Place only the entering reading. Save its own edges once, never a reference
// to the neighbours: replay, seeking and live redraws must agree after a cut.
function placeReading(view: View, others: readonly Mobject[]) {
  const picture = view.current;
  const layout = automaticCards.get(picture);
  if (!layout || layout.box) return;
  const [x, y, right, top] = picture.box()!;
  const w = right - x, h = top - y;
  const occupied = others.flatMap(other => {
    const box = other === view ? null : other.box();
    return box ? [pad(box, 0.3)] : [];
  });
  let best = Infinity;
  // A nearest free position either keeps a coordinate or rests against a neighbour.
  const xs = [x, ...occupied.flatMap(b => [b[2], b[0] - w])];
  const ys = [y, ...occupied.flatMap(b => [b[1] - h, b[3]])];
  for (const left of xs) for (const bottom of ys) {
    const distance = (left - x) ** 2 + (bottom - y) ** 2;
    if (distance >= best) continue;
    const box: Box = [left, bottom, left + w, bottom + h];
    const inside = pad(box, -1e-5);
    if (!contains(CONTENT, box, 1e-5) || occupied.some(b => overlaps(b, inside))) continue;
    best = distance;
    layout.box = box;
  }
  layout.box ??= picture.box()!;
  picture.shift([layout.box[0] - x, layout.box[3] - top]);
}

function comparison(entries: [string, unknown][], context: DrawContext, minimumWidth?: number) {
  const cases = entries.map(([name, facts]) => {
    if (!name.trim() || !facts || typeof facts !== 'object' || Array.isArray(facts) ||
        ![null, Object.prototype].includes(Object.getPrototypeOf(facts)))
      throw new TypeError('draw(): each comparison needs named cases of plain facts');
    const fields = new Map(Object.entries(facts));
    for (const [label, value] of fields) {
      if (!label.trim() || !['number', 'boolean', 'string'].includes(typeof value) ||
          !String(value).trim() || (typeof value === 'number' && !Number.isFinite(value)))
        throw new TypeError('draw(): expected named finite measurements, booleans or text in ' + name);
    }
    return { name, fields };
  });
  const labels = [...cases[0]!.fields.keys()];
  if (cases.length < 2 || !labels.length || cases.some(c => c.fields.size !== labels.length || labels.some(k => !c.fields.has(k))))
    throw new TypeError('draw(): compare two or more cases with the same named facts');
  const rows: CardRow[] = labels.map(k => [k, cases[0]!.fields.get(k), ...cases.slice(1).map(c => c.fields.get(k))]);
  const panel = new Card(context, rows, { columns: cases.map(c => c.name), size: 0.6, namedCells: true, minimumWidth });
  if (panel.width() > CONTENT[2] - CONTENT[0])
    throw new RangeError('draw(): comparison too wide, shorten labels or select fewer cases');
  return panel;
}

function pictureOf(reading: Reading, context: DrawContext, layout: ReadingLayout = {}): Mobject {
  if (reading instanceof Mobject) return reading;
  if (!reading || typeof reading !== 'object' || Array.isArray(reading) ||
      ![null, Object.prototype].includes(Object.getPrototypeOf(reading)))
    throw new TypeError('draw(): return a picture or a record of named facts or parts');
  const entries = Object.entries(reading);
  if (!entries.some(([, value]) => value instanceof Mobject)) {
    if (entries.some(([, value]) => typeof value === 'number' && !Number.isFinite(value)))
      throw new TypeError('draw(): expected finite measurements');
    const isComparison = entries.some(([, value]) => typeof value === 'object' && value !== null);
    const box = layout.box;
    // Leave some room for changing digits. Keep wider initial readings wide,
    // discounting float32 box rounding so a fresh draw uses the same metrics.
    const region = isComparison ? REGIONS.left : REGIONS.side;
    const minimum = Math.max(region[2] - region[0], box ? box[2] - box[0] - 1e-6 : 0);
    const picture = isComparison
      ? comparison(entries, context, minimum) : stateCard(Object.fromEntries(entries), context, undefined, minimum).picture;
    if (picture.height() > CONTENT[3] - CONTENT[1])
      throw new RangeError('draw(): too many facts to fit, select fewer rows or supply a drawing');
    // Keep the first label's corner when a field arrives or a value grows.
    // Move it only as far as necessary to keep the new card inside the stage.
    const [left, , right, top] = picture.box()!;
    const dx = box ? context.direction === 'rtl' ? box[2] - right : box[0] - left : 0;
    picture.shift([Math.max(CONTENT[0] - left, Math.min(dx, CONTENT[2] - right)),
      Math.max(CONTENT[1] + picture.height(), Math.min(box?.[3] ?? top, CONTENT[3])) - top]);
    automaticCards.set(picture, layout);
    return picture;
  }
  // Validate the whole forest before changing keys or reparenting anything.
  const seen = new Set<Mobject>();
  const parts = entries.map(([name, part]) => {
    if (!name.trim() || !(part instanceof Mobject) || part.parent || (part.key !== undefined && part.key !== name))
      throw new TypeError('draw(): each named part needs one distinct picture with a matching identity');
    if (seen.has(part)) throw new TypeError('draw(): a part belongs to two pictures');
    seen.add(part);
    return { name, part };
  });
  return new Group(...parts.map(({ name, part }) => keyed(part, name)));
}
type Drawn<M> = M extends Mobject ? M : Mobject;
type Draw<S, Sh, M extends Reading = Reading> = (state: S, context: DrawContext, shown: Sh) => M;
type WithinStep = {
  id?: never; title?: never; caption?: never; line?: never; predict?: never;
  example?: never; stateAt?: never; events?: never; next?: never; send?: never;
};
type Timing = Pick<SyncOptions, 'runTime' | 'match' | 'staged'>;
type Reveal<Part> = { add: Part | readonly Part[]; state?: never; change?: never; shown?: never; draw?: never } & Describe & FadeOptions;
type SelectionOf<Part> = WithinStep & Describe & FadeOptions & {
  draw: Part | readonly Part[] | Action<unknown> | Diagram;
  add?: never; change?: never; state?: never; shown?: never;
};
type Update<S, Sh> = Timing & { add?: never; draw?: never } & (
  | { state: S; shown?: Sh; change?: never }
  | { change: Partial<S>; shown?: Sh; state?: never }
  | { shown: Sh; state?: never; change?: never }
);
type Moment<S, Sh, Part = Draw<S, Sh>> = Story & Timing & {
  describe?: string | ((state: S, shown: Sh) => string); events?: never; next?: never;
  opening?: readonly string[]; shown?: Sh; stateAt?: never; example?: never; send?: never; live?: never;
} & ({ state?: S; change?: never } | { change: Partial<S>; state?: never }) & (
  | { draw?: Part | readonly Part[]; add?: never }
  | { add: Part | readonly Part[]; draw?: never }
);

type Visual<S, Sh, E extends string = string> = Draw<S, Sh> | Representation<S, NoInfer<E>, Sh>;
type Picture<S extends object, Sh extends object, D = Visual<S, Sh>> = StagedStepsOptions & {
  draw: D | readonly [D, ...D[]];
  describe?: (state: S, shown: Sh) => string;
};
function variation<S extends object>(state: S, id: string, change: unknown, duration?: number) {
  const from = cloneJson(state, 's.present()', 'state');
  const patch = cloneJson(change, 's.present()', 'change');
  const keys = Object.keys(patch);
  if (!keys.length || keys.length !== Object.keys(change as object).length)
    throw new TypeError(`s.present(): ${id} needs a nonempty change with defined values`);
  for (const key of keys) {
    if (!Object.hasOwn(from, key)) throw new TypeError(`s.present(): ${id} cannot change absent field ${key}`);
    if (duration !== undefined && (typeof from[key] !== 'number' || typeof patch[key] !== 'number'))
      throw new TypeError(`s.present(): ${id} needs numbers to animate ${key}`);
  }
  const to = { ...from, ...patch };
  if (duration === undefined) return { state: to as S };
  return { stateAt: (t: number) => {
    if (t === 0 || t === 1) return (t === 0 ? from : to) as S;
    const result = { ...from };
    for (const key of keys) result[key] = (1 - t) * (from[key] as number) + t * (to[key] as number);
    return result as S;
  } };
}
type Shared<D> = Story & { draw?: D | readonly [D, ...D[]]; opening?: readonly string[]; describe?: never };
// Only an existing field can vary. A duration asks for a linear sweep.
type Vary<S> = { state?: never; stateAt?: never } & (
  | { change: Partial<S>; runTime?: never }
  | { change: { [K in keyof S]?: S[K] extends number ? S[K] : never }; runTime: number }
);
type Recorded<S, Sh> = Shared<Visual<S, Sh>> & { shown?: Sh; send?: never; live?: never } & (
  | Vary<S>
  | { state?: S; stateAt?: never; runTime?: never; change?: never }
  /** Physical time runs linearly from 0 to 1. The last sample is the resting state. */
  | (Interval<S> & { change?: never })
);
type Guided<E, Sh, D> = Shared<D> & {
  send?: readonly E[]; state?: never; shown?: Sh; change?: never;
  /**
   * Have `check` and developer probes try the machine's other events from this step. The page offers
   * readers no event controls: they follow the authored steps. Mark every such step, or omit for the
   * last move.
   */
  live?: boolean; stateAt?: never; runTime?: never;
};
type Rules<S extends object, E extends string> = Pick<MachineSpec<S, E>, 'events' | 'next' | 'end' | 'runTime' | 'labels' | 'bound' | 'liveStart' | 'limit' | 'observe'> & {
  /** Begin a fresh run here. Otherwise continue from the scene's current state. */
  start?: S;
};
type Stops<Id extends string, S> = { readonly [K in Id]: Readonly<S> };
type GuidedDraw<S, Sh, Id extends string> = (state: S, context: DrawContext, shown: Sh, stops: Stops<Id, S>) => Reading;
type Move<Id extends string, E, Sh, D> = Omit<Guided<E, Sh, D>, keyof Story> & { id: Id } & { [K in Exclude<keyof Story, 'id'>]?: never };
type GuidedOptions<S extends object, Sh extends object, E extends string, D = Draw<S, Sh>> =
  Picture<S, Sh, D> & Rules<S, E> & (Motion<S, E, D> | { transition?: never; motion?: never });
type Words = Omit<Story, 'id'>;
type GuidedVisual<S, Sh, E extends string, Id extends string> =
  GuidedDraw<S, Sh, Id> | Representation<S, NoInfer<E>, Sh>;
type Told<S, E extends string, Id extends string, Sh> =
  | (Guided<E, Sh, GuidedVisual<S, Sh, E, NoInfer<Id>>> & { id: Id; words?: never })
  | (Move<Id, E, Sh, GuidedVisual<S, Sh, E, NoInfer<Id>>> & {
      words: (stops: Stops<NoInfer<Id>, S>) => Words;
    });
type WithStops<S extends object, Sh extends object, E extends string, Id extends string> =
  GuidedOptions<S, Sh, E, GuidedVisual<S, Sh, E, Id>>;
type Change<S, E> = Pick<Transition<S, E>, 'event' | 'before' | 'after'>;
type Motion<S, E, D> = {
  draw: D;
  transition?: (picture: Choreography, change: Change<S, E>, drawing: DrawContext) => Animation | AnimationGroup;
  /** Keyed evidence during a trip in this drawing. Rayner supplies the view. */
  motion?: (change: Change<S, E>, shown: Readonly<object>) => readonly Omit<MotionRule, 'view'>[];
};

// A reveal needn't blink out an unchanged construction line. Only identical
// paint at identical coordinates can stay without a key. Never pair glyphs
// independently of their words. An explicit match still has its own policy.
function stationary(part: Mobject, root: Mobject) {
  if (!(part instanceof VMobject)) return;
  for (let p: Mobject | null = part; p; p = p.parent) {
    if (p instanceof Text) return;
    if (p === root) break;
  }
  return JSON.stringify([part.constructor.name, part.subpaths, part.closed, part.style]);
}

/** A picture's text and each part's box, rounded: what a redraw must reproduce. */
export function pictureFingerprint(m: Mobject): string {
  const round = (v: number) => Math.round(v * 1000) / 1000;
  return JSON.stringify(m.family().map((x) => [x.constructor.name, x instanceof Text ? x.text : null, x.box()?.map(round) ?? null]));
}

/**
 * Part of the stage's heading: its title (role `'heading'`), or its number, line or band
 * (`'chrome'`), or inside one of them. Everything that leaves the heading out of a picture
 * (the checks, the phone close-ups, the text drawing agents read) asks here, so a part
 * added to the heading is left out everywhere at once.
 */
export function isHeading(m: Mobject): boolean {
  for (let x: Mobject | null = m; x; x = x.parent) if (x.role === 'heading' || x.role === 'chrome') return true;
  return false;
}
/**
 * What `draw` returns, with the heading (isHeading) off the stage while it runs: the stage's
 * top-level list is put back as it was once `draw` returns, or once the promise it returns settles.
 * The checks, the player's close-ups and the text drawing agents read draw a step's picture without
 * the heading that names the step this way. The scene must not change its list meanwhile: a sink
 * draws while the scene waits for it.
 */
export function withoutHeading<T>(scene: Scene, draw: () => T): T {
  const all = scene.mobjects;
  setDrawn(scene, all.filter((m) => !isHeading(m)));
  const back = () => { setDrawn(scene, all); };
  let drawn: T;
  try { drawn = draw(); } catch (e) { back(); throw e; }
  if (drawn instanceof Promise) return drawn.finally(back) as T;
  back();
  return drawn;
}
/**
 * Stage furniture: the backdrop, or part of the heading (isHeading), or inside one of them; with
 * `frame`, a diagram's frame (role `'frame'`) too. It frames every step and says nothing about
 * where to look, so the close-ups, the review and the layout checks leave it out.
 */
export function isFurniture(m: Mobject, { frame = false }: { frame?: boolean } = {}): boolean {
  for (let x: Mobject | null = m; x; x = x.parent) if (x.role === 'backdrop' || (frame && x.role === 'frame')) return true;
  return isHeading(m);
}
/** The stage's backdrop (role `'backdrop'`), or undefined for a scene drawn without a stage. */
export const backdropOf = (scene: Pick<Scene, 'mobjects'>): Mobject | undefined => scene.mobjects.find((m) => m.role === 'backdrop');
/**
 * The colour of the stage's paper (its look's `paper`, the backdrop's fill) as `scene` has it, or
 * undefined for a scene drawn without a stage. Player palette cues are opt-in through `meta.player`.
 */
export const paperOf = (scene: Pick<Scene, 'mobjects'>): string | undefined => backdropOf(scene)?.style.fill;
const stagePalettes = new WeakMap<Scene, () => Palette>();

// The trace retains each step's frozen metadata by identity. Only the running
// player needs this hint. An author can still add motion after the reveal.
const exampleReveals = new WeakMap<object, number>();
export function isStillExample(step: Pick<EndedStep, 'meta' | 'holdFrame' | 'frame1'>): boolean {
  return exampleReveals.get(step.meta) === (step.holdFrame ?? step.frame1);
}

// A private seek run stops after the step's setup, including any cut to a
// different starting state. Reuse that placement for arbitrary frame order.
type Seek = { step: string; sample?: (frame: number) => Scene };
const seeking = new WeakMap<Scene, Seek>();
/** @internal One prepared interval. No history of model states or rendered pictures. */
export async function prepareInterval(Source: SceneClass, step: string) {
  const scene = new Source({ skipUntil: Infinity, async frame() {} });
  const request: Seek = { step };
  seeking.set(scene, request);
  await scene.run();
  if (!request.sample) throw new Error('prepareInterval(): No timed step ' + step);
  return request.sample;
}

// A guided stop can contain several real changes. Replay its prefix using
// the same machine, never an interpolated state or a second list of moves.
const prefixes = new WeakMap<Scene, { step: string; count: number }>();
/** @internal Draw a completed move inside an authored step. */
export async function afterMoves(Source: SceneClass, step: string, count: number) {
  const scene = new Source({ skipUntil: Infinity, async frame() {} });
  prefixes.set(scene, { step, count });
  await scene.run();
  if (prefixes.has(scene)) throw new Error('afterMoves(): No such move in ' + step);
  return scene;
}

/** The scenes that have a stage: stage() runs once per scene. */
const staged = new WeakSet<Scene>();
/** The stage's final palette, including a palette adopted from a diagram. */
export const paletteOf = (scene: Scene): Palette | undefined => stagePalettes.get(scene)?.();
const isOptions = (v: unknown): v is object => !!v && !(v instanceof Mobject);
/** The colours engine defaults take on a stage with this palette: its look's paper, ink, soft, emphasis and bad. */
export const sceneColors = (p: Palette): SceneColors => ({ paper: p.paper, ink: p.ink, soft: soft(p), emphasis: emphasis(p), bad: bad(p) });
const HEADING_Y = 3.8;
/** With a line under it, the heading moves up to make room. */
const HEADING_Y_WITH_LINE = 3.98;
/** A step's `line`: one line under the heading, in the soft colour. */
const LINE_SIZE = 0.3;
/** The widest the heading and its line may be, in scene units. */
const CHROME_WIDTH = 14.6;
/** Where content goes when the camera focuses on it: the stage below the heading and its line. */
const CONTENT: Readonly<Box> = REGIONS.full;

/**
 * The stage on `scene`: its palette, heading, regions, diagrams and panels, and the helpers that
 * enter, keep and clear what it shows. Typed from the scene (`SceneInputs<S, Sh>`), so the draws it takes
 * (`diagramView`'s) read the scene's model and shown types.
 */
export function stage<S extends object, Sh extends object>(scene: SceneInputs<S, Sh>, options: StageOptions = {}) {
  // A second stage would add a second backdrop, heading and step listeners over the first.
  if (staged.has(scene)) throw new Error('stage(): the scene has a stage already; call stage(this) once and keep what it returns');
  // The options are checked, and the backdrop and first heading made, before the stage touches the
  // scene: a stage() that throws here leaves it as it was, without a stage and free to have one.
  // From `staged.add` on, the scene has its stage.
  const direction = options.direction ?? 'ltr';
  if (options.palette) checkPalette('stage()', options.palette);
  checkSize('stage()', 'headingSize', options.headingSize);
  // Without a style or palette, the stage adopts the first diagram's palette, and only the first's.
  let adopt = !options.palette && !options.style;
  const shaping = scene.textShaping ?? installedTextContext();
  // Diagrams the explanation declared, by name: measured once where they will sit, then drawn whole
  // by any picture (drawing.diagram). They never go on stage themselves, so each picture owns its keys.
  const declared = new Map<string, Diagram>();
  const drawDeclared: DrawContext['diagram'] = (name, picture = {}) => {
    const d = declared.get(name);
    if (!d) throw new RangeError(`drawing.diagram(): no diagram named ${JSON.stringify(name)} is declared; ${declared.size ? `this explanation declares ${[...declared.keys()].map((n) => JSON.stringify(n)).join(', ')}` : `name its Mermaid source in explain({ diagrams: { ${JSON.stringify(name)}: source } })`}`);
    const marks = Array.isArray(picture.marks)
      ? Object.fromEntries((picture.marks as readonly string[]).map((id) => [id, d.emphasis]))
      : picture.marks as DiagramPicture['marks'];
    return d.picture(marks, { notes: picture.notes, dim: picture.dim, prefix: picture.prefix });
  };
  const contextFor = (colors: Palette) => drawContext({ palette: colors, direction, lang: langOf(scene), shaping, diagram: drawDeclared });
  let drawing = contextFor(options.palette ?? palette(options.style ?? 'nord'));
  let colors = drawing.palette;
  const mode = options.heading ?? 'step';
  const backdrop = new Rectangle({ width: FRAME.w, height: FRAME.h, fill: colors.paper, stroke: 'none' });
  backdrop.role = 'backdrop';
  const numbered = options.numbered ?? mode === 'step';
  const headingSize = options.headingSize ?? 0.36;
  /**
   * The heading, at home (camera at rest): the title, a circled step number before it when
   * numbered, and the step's line under it. The number and line have the role `'chrome'`: like the
   * heading they belong to the stage, not the picture a step leaves.
   */
  const makeChrome = (text: string, line: string, number: number | null, step: string) => {
    const t = new Text(text, { fontSize: headingSize, color: colors.ink, weight: 'bold', shaping: drawing.shaping });
    t.role = 'heading';
    const y = line ? HEADING_Y_WITH_LINE : HEADING_Y;
    const parts: Mobject[] = [];
    let badge: Group | null = null;
    if (number != null && text) {
      const r = headingSize * 0.62;
      const digit = new Text(String(number), { fontSize: headingSize * 0.72, color: emphasis(colors), weight: 'bold', shaping: drawing.shaping });
      badge = new Group(
        new Circle({ radius: r, stroke: emphasis(colors), strokeWidth: headingSize * 0.06, fill: 'none' }),
        digit,
      );
      badge.role = 'chrome';
    }
    const badgeW = badge ? headingSize * 1.24 + headingSize * 0.5 : 0;
    if (t.width() + badgeW > CHROME_WIDTH) t.setWidth(CHROME_WIDTH - badgeW);
    t.moveTo([badgeW / 2, y]);
    if (badge) {
      badge.moveTo([t.box()![0] - headingSize * 0.5 - headingSize * 0.62, y]);
      (badge.children[1] as Text).moveTo(badge.children[0]!.center());
      parts.push(badge);
    }
    if (line) {
      const l = new Text(line, { fontSize: LINE_SIZE, color: soft(colors), shaping: drawing.shaping });
      if (l.width() > CHROME_WIDTH)
        throw new Error(
          `this.step(): the line of step ${JSON.stringify(step)} is ${l.width().toFixed(1)} units wide, longer than one line under the heading (${CHROME_WIDTH}); shorten it`,
        );
      l.moveTo([0, t.box()![1] - 0.08 - l.height() / 2]);
      l.role = 'chrome';
      parts.push(l);
    }
    return { heading: t, chrome: parts };
  };
  const first = makeChrome(typeof mode === 'string' && mode !== 'step' ? mode : '', '', null, '');
  staged.add(scene);
  // Each caption owns its opening; a previous step's subjects must not leak, unless opening(..., { keep: true })
  // named them for every step that follows.
  let kept: (Mobject | string)[] = [];
  let keptZoom: number | undefined;
  /** What each view diagramView made draws: diagramView again with another draw replaces it. */
  const viewDraws = new WeakMap<View<Mobject, S, Sh>, { draw: (state: S, shown: Sh) => DiagramPicture }>();
  scene.onStep(() => opening(scene, ...kept, {zoom: keptZoom}));
  const physical = <T extends Vec | Box | StageRegion | undefined>(at: T): Exclude<T, 'start' | 'end'> | Region =>
    physicalAt(at, direction) as Exclude<T, 'start' | 'end'> | Region;
  stagePalettes.set(scene, () => ({ ...colors }));
  // Engine defaults (a Text with no colour, an Axes, a SurroundingRectangle) take the stage's palette.
  scene.colors = sceneColors(colors);
  scene.add(backdrop);
  let heading = first.heading;
  let chrome: Mobject[] = [];
  /**
   * A paper band behind the heading. Invisible at home, where content keeps below the heading;
   * while the camera is away, zoomed content passes under it instead of through the title.
   */
  const band = new Rectangle({ width: FRAME.w, height: STAGE_BOX[3] - CONTENT[3], fill: colors.paper, stroke: 'none' }).moveTo([
    0,
    (STAGE_BOX[3] + CONTENT[3]) / 2,
  ]);
  band.style.opacity = 0;
  band.role = 'chrome';
  scene.add(band, heading);
  /** Each heading part's home placement; the camera maps it to the screen while it is away. */
  const home = new Map<Mobject, Mobject>([
    [heading, heading.copy()],
    [band, band.copy()],
  ]);
  /** The heading, its band, number and line draw last, over anything added after them. */
  keepOnTop(scene, band);
  let unkeepHeading = keepOnTop(scene, heading);
  /** A camera map from home to the world: world = shift + k × home. */
  type CameraMap = { k: number; shift: Vec };
  const HOME: CameraMap = { k: 1, shift: [0, 0] };
  /** The box the stage last moved the camera to, with its map computed exactly from that box. */
  let aimed: { box: Box; map: CameraMap } | null = null;
  /**
   * The camera's map now, from the box `scene.frame` shows, so a camera the scene moved itself (a
   * Transform of `this.frame`) is followed too. Where the frame is the box the stage moved it to, the
   * map is the one computed from that box, free of the frame's float32 rounding.
   */
  const camera = (): CameraMap => {
    const b = scene.frame.box() ?? [...STAGE_BOX] as Box;
    if (aimed && b.every((v, i) => Math.abs(v - aimed!.box[i]!) < 1e-4)) return aimed.map;
    if (atHome(b)) return HOME;
    return { k: 1 / zoomOf(b), shift: center(b) };
  };
  const pinned = (m: Mobject, v: CameraMap) => {
    const at = home.get(m)!.copy();
    at.scale(v.k, { aboutPoint: [0, 0] });
    for (const x of at.family()) if (x.style.strokeWidth) x.style.strokeWidth *= v.k;
    return at.shift(v.shift);
  };
  /** Kept objects, each with what describes it (several kept together share one). */
  let overlays = new Map<Mobject, (() => string) | undefined>();
  // Plain code speaks through its visible lines. An author's description belongs to the
  // object it was written for, and an explicit registration of the target wins.
  function withReplacement(kept: typeof overlays, before: Mobject, after: Mobject) {
    if (kept.has(after)) return kept;
    // Keep the replacement next to its source, even if other panels entered later.
    const ordered = new Map<Mobject, (() => string) | undefined>();
    for (const [m, describe] of kept) {
      ordered.set(m, describe);
      if (m === before) ordered.set(after, undefined);
    }
    return ordered;
  }
  const diffFrames = onCodeReplacement(scene, (before, after) => {
    if (overlays.has(before) && !overlays.get(before)) overlays = withReplacement(overlays, before, after);
  });
  const diagrams = new Set<Diagram>();

  async function setHeading(text: string, line: string, number: number | null, step: string): Promise<void> {
    const next = makeChrome(text, line, number, step);
    const was = [heading.text, ...chrome.map((c) => (c as { text?: string }).text ?? '')].join('|'),
      now = [next.heading.text, ...next.chrome.map((c) => (c as { text?: string }).text ?? '')].join('|');
    if (was === now && chrome.length === next.chrome.length) return;
    // Away from home, the new heading arrives where the camera shows the old one.
    const view = camera();
    for (const m of [next.heading, ...next.chrome]) {
      home.set(m, m.copy());
      if (view.k === 1 && !view.shift[0] && !view.shift[1]) continue;
      m.scale(view.k, { aboutPoint: [0, 0] });
      for (const x of m.family()) if (x.style.strokeWidth) x.style.strokeWidth *= view.k;
      m.shift(view.shift);
    }
    const anims = [];
    if (heading.text) anims.push(new FadeOut(heading, { runTime: 0.3 }));
    else scene.remove(heading);
    for (const c of chrome) anims.push(new FadeOut(c, { runTime: 0.3 }));
    if (text) anims.push(new FadeIn(next.heading, { runTime: 0.3 }));
    for (const c of next.chrome) anims.push(new FadeIn(c, { runTime: 0.3 }));
    for (const m of [heading, ...chrome]) home.delete(m);
    heading = next.heading;
    chrome = next.chrome;
    // The old heading stays on top until it has faded out: something added in the same play draws under it, as under the new one.
    const unkeepOld = unkeepHeading;
    unkeepHeading = keepOnTop(scene, heading, ...chrome);
    if (!text) scene.add(heading);
    try {
      if (anims.length) await scene.play(...anims);
    } finally {
      unkeepOld();
    }
  }
  // Follow step titles (and lines) without asking authors to repeat them.
  if (mode === 'step')
    scene.onStep((s) =>
      setHeading(
        typeof s.meta.title === 'string' ? s.meta.title : '',
        typeof s.meta.line === 'string' ? s.meta.line.trim() : '',
        // The step's own number: teaching steps so far, itself included (the scene has pushed it).
        numbered && !isDetail(s) ? teaching(scene.steps).length : null,
        s.name,
      ),
    );
  /**
   * What a sighted reader sees: diagrams, then each kept object's parts that describe themselves
   * (cards, code, notes, dimension lines, wherever they sit, a view's current picture included) and
   * its `describe`, then other kept text.
   */
  function look(): Description[] {
    const w = wordsOf(scene);
    const present = new Set(scene.familyMembers());
    let hasCard = false;
    for (const part of present) if (automaticCards.has(part)) {
      if (hasCard) throw new TypeError('draw(): combine named facts into a single record or position the pictures yourself');
      hasCard = true;
    }
    const seen: Description[] = [];
    for (const d of diagrams) if (d.described()) seen.push(d.describe());
    const told = new Set<() => string>();
    const labels: string[] = [];
    let blank = 0;
    // At a diff endpoint describe the same panels in the same order as after cleanup.
    let visible = overlays;
    for (const m of scene.mobjects) {
      const target = diffFrames.get(m);
      if (target && overlays.has(m) && !overlays.get(m) && !overlays.get(target)) {
        visible = withReplacement(visible, m, target);
        present.delete(m);
        present.add(target);
      }
    }
    for (const [m, describe] of visible) {
      if (!present.has(m)) continue;
      // A part that describes itself says so whatever else describes the object; `describe` speaks for the rest.
      const parts = partsSeen(m, (t) => !!t.text.trim() && (t.style.opacity ?? 1) >= 0.5);
      seen.push(...parts.seen);
      if (describe) {
        if (!told.has(describe)) seen.push({ what: describe(), parts: [] });
        told.add(describe);
      } else {
        labels.push(...parts.words);
        if (!parts.words.length && !parts.seen.length) blank++;
      }
    }
    if (labels.length) seen.push({ what: w.count(labels.length, w.label), parts: labels.map((name) => ({ name })) });
    if (blank)
      seen.push({
        what: '',
        parts: [],
        blank: [`${blank} kept drawing${blank > 1 ? 's' : ''} with no text: give s.keep or s.present a describe`],
      });
    return seen;
  }
  // Each step's derived observations record its resting picture and what changed since the step began.
  let before = new Set<string>();
  scene.onStep(() => {
    before = shownNames(look());
  });
  scene.addJson(() => ({ picture: picture(look(), before, langOf(scene)) }));
  const keepAll = (mobs: Mobject[], { describe }: Describe) => {
    const say = typeof describe === 'string' ? () => describe : describe;
    for (const m of mobs) overlays.set(m, say);
  };
  /** The camera box that shows `target` in the content area below the heading. */
  function viewFor(target: Mobject | readonly Mobject[] | Box, margin: number): Box {
    let b: Box | null;
    if (Array.isArray(target) && typeof target[0] === 'number') b = target as Box;
    else {
      const mobs = (Array.isArray(target) ? target : [target]) as Mobject[];
      b = unionBoxes(mobs.map((m) => m.box()));
      if (!b) throw new Error('s.focus(): nothing to look at; give mobjects that are drawn, a box, or \'all\'');
    }
    const w = b[2] - b[0] + 2 * margin,
      h = b[3] - b[1] + 2 * margin;
    const z = Math.max(
      1,
      Math.min((CONTENT[2] - CONTENT[0]) / Math.max(w, 1e-6), (CONTENT[3] - CONTENT[1]) / Math.max(h, 1e-6)),
    );
    const cc = center(CONTENT),
      tc = center(b);
    const hw = FRAME.w / 2 / z,
      hh = FRAME.h / 2 / z;
    // Put the target's centre where the content area's centre is on screen, then keep the view on the stage.
    const cx = Math.min(STAGE_BOX[2] - hw, Math.max(STAGE_BOX[0] + hw, tc[0] - cc[0] / z)),
      cy = Math.min(STAGE_BOX[3] - hh, Math.max(STAGE_BOX[1] + hh, tc[1] - cc[1] / z));
    return [cx - hw, cy - hh, cx + hw, cy + hh];
  }
  /**
   * The animations that move the camera to `box`, with the heading's parts moving in step so
   * they stay put on screen: the camera's map from home is linear in the box, so both
   * interpolate together exactly.
   */
  function cameraTo(box: Box, runTime: number): Animation[] {
    const k = 1 / zoomOf(box),
      next = { k, shift: center(box) };
    const anims: Animation[] = [new Transform(scene.frame, scene.frame.copy().fit(box, { margin: 0 }), { runTime })];
    for (const m of [heading, ...chrome]) if (home.has(m)) anims.push(new Transform(m, pinned(m, next), { runTime }));
    const away = Math.abs(k - 1) > 1e-9 || Math.abs(next.shift[0]) > 1e-9 || Math.abs(next.shift[1]) > 1e-9;
    const banded = pinned(band, next);
    banded.style.opacity = away ? 0.94 : 0;
    anims.push(new Transform(band, banded, { runTime }));
    aimed = { box: [...box] as Box, map: next };
    return anims;
  }
  /** An action of the stage's (see Action): it is decided now and plays when awaited or composed. */
  const act = <T>(name: string, make: () => BeatPlan<T>, more?: { ready?: Promise<unknown>; late?: boolean }) =>
    action<T>(scene, name, make, more);
  /** Keep `panel` and fade it in over `fade.runTime`. */
  function enterPanel<T extends Mobject>(panel: T, fade: FadeOptions & { runTime: number }): BeatPlan<T> {
    return {
      value: panel,
      start: () => overlays.set(panel, undefined),
      beats: [{ runTime: fade.runTime, play: () => [new FadeIn(panel, fade)] }],
    };
  }

  /** Hand the stage to a live diagram. With an edit, restore the same stage view and draw afterwards. */
  function liveDiagram(d: Diagram, edit: () => PromiseLike<unknown>): Promise<void>;
  function liveDiagram(d: Diagram): void;
  function liveDiagram(d: Diagram, edit?: () => PromiseLike<unknown>) {
    if (typeof edit !== 'function') { d.showLive(); return; }
    return editDiagram(d, edit);
  }
  async function editDiagram(d: Diagram, edit: () => PromiseLike<unknown>) {
    const p = d.presentation;
    const entry = p.kind === 'viewed' && p.view instanceof View && viewDraws.get(p.view);
    if (!entry) throw new Error('s.liveDiagram(): an edit needs a view made by this stage with s.diagramView()');
    d.showLive();
    const live = d.presentation;
    const restore = () => {
      // A hide, clear or explicit handoff has already ended this edit's ownership.
      if (d.presentation === live) api.diagramView(d, entry.draw);
    };
    try {
      await edit();
    } catch (error) {
      try { restore(); } catch (redraw) {
        throw new AggregateError([error, redraw], 's.liveDiagram(): the edit and redraw both failed', { cause: error });
      }
      throw error;
    }
    restore();
  }

  // A projected panel has one identity for its lifetime, even as its content and emphasis change.
  type DrawPanel<Options> = (state: S, shown: Sh) => Options;
  const panelPrefix = 'stage:panel:';
  let panelNumber = 0;
  // Actions are built before they play. Reserve keys now so two simultaneous entries
  // see each other, then release the reservation with the corresponding overlay.
  const panelKeys = new Map<Mobject, string>();
  function forgetOverlay(m: Mobject) {
    overlays.delete(m);
    panelKeys.delete(m);
  }
  function panelEntry<K extends 'lines' | 'rows', T, O extends { key?: string }, P extends Mobject>(
    call: string, field: K, build: (ctx: DrawContext, items: readonly T[], options: O) => P,
    input: readonly T[] | DrawPanel<O & Record<K, readonly T[]>>, opts: O,
    fade: FadeOptions & { runTime: number },
  ) {
    return act<P | View<P, S, Sh>>(call, () => {
      const make = (ctx: DrawContext, items: readonly T[], options: O) =>
        build(ctx, items, { ...options, api: call });
      if (typeof input !== 'function') {
        const panel = make(drawing, input, opts);
        const address = panel.key?.match(/^stage:panel:[1-9]\d*(?=:|$)/)?.[0];
        if (address) {
          for (const [other, key] of panelKeys)
            if (other instanceof View && key === address)
              throw new Error(`${call}: ${address} is in use by a projected panel. Choose a distinct key or clear that panel first`);
          panelKeys.set(panel, address);
        }
        return enterPanel(panel, fade);
      }
      if (Object.keys(opts).length) throw new TypeError(`${call}: return options with ${field} inside the drawing function`);
      let defaultKey: string;
      const occupied = new Set(panelKeys.values());
      do defaultKey = panelPrefix + ++panelNumber; while (occupied.has(defaultKey));
      const panel = view(scene, (state, shown, ctx) => {
        const picture = input(state, shown);
        if (!picture || !Object.hasOwn(picture, field) || !Array.isArray(picture[field]))
          throw new TypeError(`${call}: the drawing function must return an object with a ${field} array`);
        if (picture.key?.startsWith(panelPrefix))
          throw new TypeError(`${call}: ${panelPrefix} is reserved for automatic panel keys. Omit key or choose a different prefix`);
        return make(ctx, picture[field], { ...picture, key: picture.key ?? defaultKey });
      }, { drawing, place: false });
      panelKeys.set(panel, defaultKey);
      return enterPanel(panel, fade);
    });
  }
  type CardDraw = DrawPanel<CardOptions & { rows: readonly CardRow[] }>;
  function showCard(draw: CardDraw): Action<View<Card, S, Sh>>;
  function showCard(rows: readonly CardRow[], opts?: CardOptions): Action<Card>;
  function showCard(input: CardDraw | readonly CardRow[], opts: CardOptions = {}) {
    return panelEntry('s.card()', 'rows', card, input, opts, { runTime: 0.35, shift: [0, -0.08] });
  }
  type CodeDraw = DrawPanel<CodeBlockOptions & { lines: readonly string[] }>;
  function showCode(draw: CodeDraw): Action<View<CodeBlock, S, Sh>>;
  function showCode(lines: readonly string[], opts?: CodeBlockOptions): Action<CodeBlock>;
  function showCode(input: CodeDraw | readonly string[], opts: CodeBlockOptions = {}) {
    return panelEntry('s.code()', 'lines', code, input, opts, { runTime: 0.4 });
  }

  // Close the previous step before touching its state, including on the first
  // step after a custom scene. A caption alone should never cause a redraw.
  const begin = (step: Story & { runTime?: number }, kind: StepKind) => scene.step(step.id, {
    title: step.title, line: step.line, caption: step.caption,
    ...('stateAt' in step && typeof step.stateAt === 'function' ? { timed: true, motionFrames: Math.max(1, Math.round((step.runTime ?? 1) * scene.fps)) } : {}),
    ...('send' in step && Array.isArray(step.send) && step.send.length > 1 ? { raynerMoveCount: step.send.length } : {}),
    ...(step.audio ? { audio: step.audio } : {}), ...(kind !== 'main' ? { kind } : {}), ...(step.predict ? { predict: step.predict } : {}),
  });

  // A timed change writes each sampled drawing into the picture on screen (become), which keeps every
  // keyed part and so refuses a drawing whose keyed parts differ. Say that of the step, in its terms.
  const sampledRefusal = (id: string, error: unknown): unknown => {
    const lost = error instanceof TypeError ? /^m\.become\(\): .* the part keyed ("(?:[^"\\]|\\.)*") would be lost/.exec(error.message) : null;
    return lost ? new TypeError(`s.present(): ${id} gives its change a duration, so its pictures are redrawn at every sampled state, and at one of them the drawing has ` +
      `different keyed parts: the part keyed ${lost[1]} would be lost. Keep the same parts through the change and change only what they show, ` +
      'or make the change without runTime, so the step morphs from one picture to the other', { cause: error }) : error;
  };

  // Playback and scrubbing sample the same model whether the drawing is shared or local.
  async function animate(id: string, pictures: View<Mobject, S, Sh>[], stateAt: (t: number) => S, runTime = 1) {
    const request = seeking.get(scene);
    if (request?.step === id) {
      const tween = new StateTween(scene, pictures, stateAt, { runTime, rateFunc: linear }, 's.present()');
      request.sample = frame => {
        try { sampleAnimation(tween, Math.min(1, frame / scene.fps / runTime)); }
        catch (error) { throw sampledRefusal(id, error); }
        return scene;
      };
      throw new StopScene();
    }
    try { await tweenState(scene, stateAt, { views: pictures, runTime, rateFunc: linear }); }
    catch (error) { throw sampledRefusal(id, error); }
  }

  // A group selector such as "sun:" follows all its distinct marks,
  // even after a redraw replaces the objects. Exact keys still take precedence.
  let subjects: readonly string[] = [];
  scene.onStep(() => { subjects = []; });
  emphasises(scene, () => subjects.length ? scene.familyMembers().flatMap(m => {
    const subject = subjects.find(key => m.key?.startsWith(key));
    return subject ? [[m, subject] as const] : [];
  }) : []);

  // Framing belongs to the story beat, whether the picture is local, shared or live.
  const frame = (pictures: readonly Mobject[], keys?: readonly string[]) => {
    if (!keys) return api.opening(...pictures);
    const parts = pictures.flatMap(p => p.family());
    subjects = keys.filter(key => key.endsWith(':') && !parts.some(m => m.key === key));
    for (const key of subjects) {
      if (!parts.some(m => m.key?.startsWith(key))) throw new Error(`s.present(): no part matches ${key}`);
    }
    api.opening(...parts.filter(m => m.key !== undefined &&
      (keys.includes(m.key) || subjects.some(key => m.key!.startsWith(key)))));
  };

  let lastRun: ReturnType<typeof Machine.guided<S, string>> | undefined;

  type Entry = Mobject | Draw<S, Sh>;
  type Drawing = Draw<S, Sh> | GuidedDraw<S, Sh, string>;
  type Selection = Moment<S, Sh, Entry>;
  const active = new Map<Entry, Mobject>();
  // Bind once per performance so revisiting an object retains its picture.
  // A class can use private fields, and two instances can share a prototype.
  type Art = Representation<S, string, Sh>;
  const bound = new WeakMap<Art, Drawing>(), owners = new WeakMap<Drawing, Art>();
  function isRepresentation(value: unknown): value is Art {
    return !!value && typeof value === 'object' && 'draw' in value && typeof value.draw === 'function' && !(value instanceof Mobject);
  }
  function bind(value: Drawing | Art): Drawing {
    if (!isRepresentation(value)) return value;
    if (value.describe !== undefined && typeof value.describe !== 'function')
      throw new TypeError('representation: describe must be a function');
    if (value.animation !== undefined && typeof value.animation?.transition !== 'function')
      throw new TypeError('representation: animation needs a transition');
    if (!bound.has(value)) {
      const draw = value.draw.bind(value);
      bound.set(value, draw);
      owners.set(draw, value);
    }
    return bound.get(value)!;
  }
  // The same selection drives ordinary updates, timed samples and the handoff
  // to a machine. A static annotation has no model input to advance.
  function activeDrawings() {
    const selection = new Map<Draw<S, Sh>, View<Mobject, S, Sh>>();
    for (const [draw, picture] of active)
      if (typeof draw === 'function' && picture instanceof View && scene.mobjects.includes(picture))
        selection.set(draw, picture);
    return selection;
  }
  let description: Picture<S, Sh>['describe'];
  function update(input: Update<S, Sh>): Action {
    const { match = { by: 'key', text: 'whole', fallback: stationary }, staged } = input;
    const state = Object.hasOwn(input, 'state') ? cloneJson(input.state, 's.present()', 'state') as S : undefined;
    const shown = Object.hasOwn(input, 'shown') ? cloneJson(input.shown, 's.present()', 'shown') as Sh : undefined;
    const patch = input.change === undefined ? undefined : cloneJson(input.change, 's.present()', 'change');
    if (patch && Object.keys(patch).length !== Object.keys(input.change!).length)
      throw new TypeError('s.present(): change needs defined values');
    if (patch && state) throw new TypeError('s.present(): supply state or change, never both');
    if (!state && !shown && !patch) throw new TypeError('s.present(): give state, change or shown');
    const automatic = input.runTime === undefined && input.match === undefined && staged === undefined;
    // A change of presentation can replace a whole reading. Reserve both
    // halves of its fade when there are words on screen. At playback a
    // highlight alone will still settle early, without redrawing in advance.
    function defaultSeconds() {
      if (!automatic) return 1;
      if (state || patch) return 0.6;
      return modelViews(scene).some(v => v.texts.some(text => text.trim())) ? 1 : 0.4;
    }
    const { runTime = defaultSeconds() } = input;
    return turnAction(scene, 's.present()', runTime, () => {
      const views = modelViews(scene);
      if (!views.length) throw new RangeError('s.present(): enter a model picture before changing it');
      // Commit both inputs before the first drawing runs. An omitted input
      // keeps its identity, even after earlier members of a Succession.
      const commit = new class extends Animation {
        protected override doBegin() {
          if (state) scene.state = state;
          if (patch) scene.state = variation(scene.state, 'change', patch).state!;
          if (shown) scene.shown = shown;
          super.doBegin();
        }
      }(stateTarget(scene), { runTime: 0 });
      return new Succession([commit, syncPictures(views, { runTime, match, staged }, automatic)]);
    }, [stateTarget(scene)]);
  }
  function named<M extends Mobject>(picture: View<M, S, Sh>, draw?: Drawing) {
    return draw && 'key' in draw && typeof draw.key === 'string' ? keyed(picture, draw.key) : picture;
  }
  function pictureForDraw(draw: Draw<S, Sh>, source: Drawing = draw) {
    const layout: ReadingLayout = {};
    const picture = view(scene, (state, shown, ctx) => pictureOf(draw(state, ctx, shown), ctx, layout), { drawing, place: false });
    return named(picture, source);
  }
  // Keep the binding across a cut so an existing Machine still owns the
  // drawing when the narrative returns to it. Rebuild from today's inputs.
  let bindings = new WeakMap<Draw<S, Sh>, View<Mobject, S, Sh>>();
  const presented = new WeakSet<Mobject>();
  function pictureFor(entry: Entry) {
    if (typeof entry === 'function') {
      const bound = bindings.get(entry);
      if (bound) return bound.rebuild();
      const picture = pictureForDraw(entry);
      bindings.set(entry, picture);
      return picture;
    }
    if (entry instanceof View && presented.has(entry) && entry.belongsTo(scene) && !scene.mobjects.includes(entry)) entry.rebuild();
    return entry;
  }

  // A reveal can be scheduled before an earlier move has played. Bind its
  // drawings at playback so they read that move's result and current palette.
  function reveal({ add, describe, ...fade }: Reveal<Entry>): Action<unknown> {
    const entries: Entry[] = typeof add === 'function' || add instanceof Mobject ? [add] : [...add];
    if (new Set(entries).size !== entries.length) throw new TypeError('s.present(): repeated drawing');
    return act('s.present()', () => {
      let mobs: Mobject[];
      return {
        get value() {
          if (add instanceof Mobject) return;
          if (!mobs) throw new Error('s.present(): await the drawing before using its handle');
          return typeof add === 'function' ? mobs[0] : mobs;
        },
        start: () => {
          if (entries.some(e => typeof e === 'function' && active.has(e) && scene.mobjects.includes(active.get(e)!)))
            throw new TypeError('s.present(): drawing already shown. Use draw to retain it');
          if (entries.some(e => typeof e === 'function')) description = undefined;
          mobs = entries.map(pictureFor);
          for (const mob of mobs) if (mob instanceof View && automaticCards.has(mob.current))
            placeReading(mob, [...active.values(), ...mobs]);
          entries.forEach((e, i) => active.set(e, mobs[i]!));
          for (const m of mobs) presented.add(m);
          keepAll(mobs, { describe });
          if (fade.runTime === 0) scene.add(...mobs);
        },
        beats: entries.length && fade.runTime !== 0 ? [{ runTime: fade.runTime ?? 1, play: () => mobs.map(m => new FadeIn(m, fade)) }] : [],
      };
    });
  }

  type Select = {
    /** Select pictures by identity. A retained drawing keeps its place and reads the new model. */
    <M extends Mobject>(step: Selection & { draw: Draw<S, Sh, M> }): Promise<View<M, S, Sh>>;
    (step: Selection & { draw: Draw<S, Sh> }): Promise<View<Mobject, S, Sh>>;
    <Y>(step: Selection | (InputStep<S, Sh> & Y & Checked<Y>)): Promise<void>;
    /** Build a replacement diagram or panel after closing the previous step. */
    <T>(step: Selection & { draw?: never; add?: never }, picture: () => Action<T>): Promise<T>;
  }
  const present = dispatch as Select & typeof inline & Lists<S, Sh, Promise<void>>;
  // Keep each group lazy. A later group reads the state left by its predecessor.
  const steps: Lists<S, Sh, Section> = (list: readonly (Story | Move<string, string, Sh, unknown>)[], input: StagedStepsOptions = {}) =>
    () => sequence(list, input);

  // Read the selection at the moment of playback. The author can cross from a
  // recorded state to continuous time and then hand those pictures to the reader.
  async function advance(cue: Story) {
    if (('events' in cue || 'next' in cue) && ('state' in cue || 'change' in cue || 'stateAt' in cue || 'example' in cue))
      throw new TypeError(`narrative: remove the supplied state from ${cue.id} because a move gets its state from the model`);
    if ('add' in cue || 'match' in cue || 'staged' in cue)
      throw new TypeError(`narrative: use a separate reveal or transition inside ${cue.id}`);
    if ('example' in cue) return sequence([cue], {});
    const { draw, describe, ...row } = cue as Story & { draw?: Picture<S, Sh>['draw']; describe?: string | Picture<S, Sh>['describe'] };
    const [first, ...rest] = activeDrawings().keys();
    const selected = draw ?? (first && (rest.length ? [first, ...rest] as const : first));
    if (!selected) throw new TypeError(`narrative: select a drawing for ${row.id} first`);
    const picture: Picture<S, Sh> = { draw: selected,
      describe: typeof describe === 'string' ? () => describe : describe ?? (draw ? undefined : description) };
    if (!('events' in row) && !('next' in row)) {
      await sequence([row], picture);
      if (typeof draw === 'function') return active.get(draw);
      return;
    }
    const { id, title, line, caption, kind, audio, predict, opening, send, live, shown, ...rules } =
      row as Story & { events: unknown; opening?: readonly string[]; send?: readonly string[]; live?: boolean; shown?: Sh };
    const move = { id, title, line, caption, kind, audio, predict, opening, send, live, shown };
    return sequence([move], { ...rules, ...picture }, 'single');
  }

  function dispatch(list: readonly (Story | Move<string, string, Sh, unknown>)[] | Selection | Reveal<Entry> | Update<S, Sh>,
    input: StagedStepsOptions | (() => Action<unknown>) = {}): Promise<unknown> | Action<unknown> {
    if ('id' in list) {
      if (('draw' in list && (Array.isArray(list.draw) ? list.draw : [list.draw]).some(isRepresentation)) ||
          'example' in list || 'stateAt' in list || 'events' in list || 'next' in list ||
          ('change' in list && list.runTime !== undefined && !('staged' in list || 'match' in list || 'add' in list) && typeof input !== 'function'))
        return advance(list);
      return select(list, typeof input === 'function' ? input : undefined);
    }
    if ('title' in list || 'caption' in list || 'line' in list || 'predict' in list)
      throw new TypeError('s.present(): give a named step an id');
    if (!Array.isArray(list)) return inline(list as WithinStep & (Reveal<Entry> | Update<S, Sh>));
    if (typeof input === 'function') throw new TypeError('s.present(): expected list options');
    return sequence(list, input);
  }

  /** Continue the current step without adding a new stop or caption. */
  function inline<M extends Mobject>(moment: WithinStep & Reveal<Entry> & { add: Draw<S, Sh, M> }): Action<View<M, S, Sh>>;
  function inline(moment: WithinStep & Reveal<Entry> & { add: Draw<S, Sh> }): Action<View<Mobject, S, Sh>>;
  function inline<const T extends readonly Entry[]>(moment: WithinStep & Reveal<Entry> & { add: T }): Action<{
    [K in keyof T]: T[K] extends Draw<S, Sh, infer M> ? View<Drawn<M>, S, Sh> : T[K]
  }>;
  function inline(moment: WithinStep & (Reveal<Entry> | Update<S, Sh>)): Action;
  function inline<T>(moment: SelectionOf<Entry> & { draw: Action<T> }): Promise<T>;
  function inline<M extends Mobject>(moment: SelectionOf<Entry> & { draw: Draw<S, Sh, M> }): Promise<View<M, S, Sh>>;
  function inline(moment: SelectionOf<Entry> & { draw: Draw<S, Sh> }): Promise<View<Mobject, S, Sh>>;
  function inline<const T extends readonly Entry[]>(moment: SelectionOf<Entry> & { draw: T }): Promise<{
    [K in keyof T]: T[K] extends Draw<S, Sh, infer M> ? View<Drawn<M>, S, Sh> : T[K]
  }>;
  function inline(moment: SelectionOf<Entry> | (WithinStep & (Reveal<Entry> | Update<S, Sh>))): Promise<unknown> | Action<unknown>;
  function inline(list: WithinStep & (Reveal<Entry> | Update<S, Sh>) | SelectionOf<Entry>): Action<unknown> | Promise<unknown> {
    if (list.draw !== undefined && !('add' in list || 'change' in list || 'state' in list || 'shown' in list))
      return select(list);
    if ('add' in list && list.add !== undefined) {
      if ('shown' in list || 'state' in list || 'change' in list || 'draw' in list)
        throw new TypeError('s.present(): give a reveal its own moment after a change');
      return reveal(list);
    }
    if ('state' in list || 'shown' in list || 'change' in list) {
      if ('draw' in list) throw new TypeError('s.present(): select drawings in a named step');
      return update(list);
    }
    throw new TypeError('s.present(): expected a step, a list, a drawing, a change, state or shown');
  }

  async function select(step: Selection | SelectionOf<Entry>, build?: () => Action<unknown>) {
    if ('send' in step || 'live' in step)
      throw new TypeError('s.present(): supply events and next for a reader move');
    const { id, draw, add, describe: wordsFor, runTime } = step;
    const describe = typeof wordsFor === 'function' ? () => wordsFor(scene.state, scene.shown) : wordsFor;
    const { opening, state: snapshot, change, shown, match, staged } = step as Selection;
    if ((draw !== undefined && add !== undefined) || (build && (draw !== undefined || add !== undefined)))
      throw new TypeError('s.present(): Choose one drawing for ' + id);
    if (snapshot !== undefined && change !== undefined) throw new TypeError('s.present(): Choose state or change for ' + id);
    if (draw instanceof Diagram) {
      const subject = draw.presentation.kind === 'viewed' ? draw.presentation.view : draw.root;
      if (!diagrams.has(draw) || !scene.mobjects.includes(subject))
        throw new Error('draw: the selected diagram is not on this stage');
      await clearExcept(new Set([subject]), 0.3);
      return draw;
    }
    if (draw && typeof draw === 'object' && 'then' in draw) {
      await clearExcept(new Set());
      return await draw;
    }
    const entries = draw === undefined ? undefined : draw instanceof Mobject || typeof draw === 'function' ? [draw] : draw;
    if (entries && new Set(entries).size !== entries.length) throw new TypeError('s.present(): Repeated drawing in ' + id);
    if (id !== undefined) {
      const { id, draw, add, describe, opening, state, change, shown, runTime, match, staged, ...words } = step;
      await scene.step(id, words);
    }
    const state = snapshot === undefined ? (change === undefined ? undefined : variation(scene.state, id!, change).state)
      : cloneJson(snapshot, 's.present()', 'state') as S;
    const retained = new Set<Mobject>();
    const previous = active.size;
    if (entries || build) {
      for (const entry of entries ?? []) {
        const old = active.get(entry);
        if (old && scene.mobjects.includes(old)) retained.add(old);
      }
      await clearExcept(retained);
    }
    if (state !== undefined || shown !== undefined) {
      if (modelViews(scene).length) {
        const inputs = state === undefined ? { shown: shown! } : shown === undefined ? { state } : { state, shown };
        await update({ ...inputs, runTime, match, staged });
      } else {
        if (state !== undefined) scene.state = state;
        if (shown !== undefined) scene.shown = cloneJson(shown, 's.present()', 'shown') as Sh;
      }
    }
    const built = build ? await build() : undefined;
    if (entries) {
      const added = entries.filter(e => !active.has(e));
      if (added.length) {
        if (step.id === undefined) {
          const { draw, describe: _, ...options } = step;
          await reveal({ ...options, describe, add: added });
        } else await reveal({ add: added, describe, runTime });
      }
      // A group description belongs to the whole selection. Discard it when a
      // subject leaves. Keep it on a revisit unless the author supplies new words.
      if (retained.size && (describe !== undefined || added.length || retained.size !== previous)) keepAll(entries.map(e => active.get(e)!), { describe });
    }
    if (add !== undefined) await reveal({ add, describe, runTime });
    if (entries && (describe !== undefined || retained.size !== previous || entries.length !== retained.size))
      description = typeof describe === 'string' ? () => describe : describe;
    if (opening) frame(scene.mobjects, opening);
    if (id === undefined && entries && Array.isArray(draw)) return entries.map(e => active.get(e));
    return typeof draw === 'function' ? active.get(draw) : built;
  }

  async function sequence(list: readonly (Story | Move<string, string, Sh, unknown>)[], input: StagedStepsOptions, scope: 'single' | 'list' = 'list') {
    let selected = input;
    // A separate example never advances the model. Moving its drawing has no effect on history.
    const local = list.some(step => 'example' in step);
    if (local) {
      const options = input;
      if ('events' in options || 'next' in options) throw new TypeError('s.present(): An example cannot supply a model move');
      const shared = options as Partial<Picture<S, Sh>>;
      const draw = shared.draw;
      if (draw && typeof draw !== 'function') throw new TypeError('s.present(): An example needs a single drawing');
      list = list.map(step => {
        if (!('example' in step)) {
          if ('stateAt' in step && !draw) return step;
          throw new TypeError('s.present(): Keep examples separate from model snapshots');
        }
        if ('state' in step || 'change' in step || 'stateAt' in step || 'send' in step || 'shown' in step || (draw && 'draw' in step))
          throw new TypeError('s.present(): Supply an example by itself, with at most one drawing');
        const { example, ...rest } = step;
        const claim = rest as Story;
        if ('draw' in rest && isRepresentation(rest.draw)) {
          const art = rest.draw;
          const describe = 'describe' in rest ? rest.describe : art.describe && ((state: S) => art.describe!(state, scene.shown));
          return { ...claim, state: example, draw: (state: S, context: DrawContext) => art.draw(state, context, scene.shown), describe };
        }
        return { ...claim, state: example, ...(draw && { draw, describe: shared.describe }) };
      });
      selected = { kind: options.kind };
    }
    const options = selected;
    const { kind: listKind = 'main' } = options;
    const inline = list.some(step => 'words' in step);
    if (inline && 'words' in options) throw new TypeError('s.present(): supply words on steps or on the list, once');
    if ((inline || 'words' in options) && !('events' in options)) throw new TypeError('s.present(): words needs model moves');
    for (const step of list) {
      if ('change' in step) {
        if (!('draw' in options) || 'events' in options || 'state' in step || 'stateAt' in step ||
            ('runTime' in step && (typeof step.runTime !== 'number' || !Number.isFinite(step.runTime) || step.runTime <= 0)))
          throw new TypeError(`s.present(): ${step.id} needs change with shared drawings, no state, stateAt or events, and a positive duration if timed`);
      } else if ('stateAt' in step || 'runTime' in step) {
        if ((!('draw' in options) && !('draw' in step && typeof step.draw === 'function')) ||
            'events' in options || 'send' in step || 'state' in step ||
            !('stateAt' in step) || typeof step.stateAt !== 'function' ||
            ('runTime' in step && step.runTime !== undefined &&
              (typeof step.runTime !== 'number' || !Number.isFinite(step.runTime) || step.runTime <= 0)))
          throw new TypeError(`s.present(): ${step.id} needs stateAt(t) with a drawing, no state or events, and a positive finite runTime`);
      }
      if ('send' in step && !('events' in options))
        throw new TypeError(`s.present(): ${step.id} needs a model with events and next to send moves`);
      if ('live' in step && step.live !== undefined && (typeof step.live !== 'boolean' || !('events' in options)))
        throw new TypeError(`s.present(): ${step.id} needs live: true and a model with events and next to offer reader controls`);
    }
    if ('draw' in options || 'events' in options || 'next' in options) {
      const spec = options as Picture<S, Sh> | GuidedOptions<S, Sh, string>;
      const live = 'events' in spec;
      // Only planned lists bind drawings to a fourth argument (the forecast).
      // An individual reader step keeps the ordinary model bindings.
      const scoped = live && scope === 'list';
      if (live !== ('next' in spec) || (live && typeof spec.next !== 'function'))
        throw new TypeError('s.present(): supply a drawing and either recorded states or both events and next');
      if (live && spec.motion !== undefined && typeof spec.motion !== 'function')
        throw new TypeError('s.present(): motion must be a function of the event and its states');
      let sequence = list as readonly (Recorded<S, Sh> | Guided<string, Sh, Drawing | Art>)[];
      function selection(id: string, draw: Drawing | Art | readonly (Drawing | Art)[]) {
        const chosen: Drawing[] = Array.from(Array.isArray(draw) ? draw : [draw], bind);
        if (live && spec.transition && chosen.some(f => owners.get(f)?.animation))
          throw new TypeError('explain(): Choose one transition for a drawing, on the representation or on the story');
        if (!chosen.length || chosen.some(f => typeof f !== 'function'))
          throw new TypeError('s.present(): supply a drawing or a nonempty list of drawings in ' + id);
        if (live && (spec.motion || spec.transition) && Array.isArray(draw))
          throw new TypeError('s.present(): a custom transition needs a single drawing');
        if (new Set(chosen).size !== chosen.length) throw new TypeError('s.present(): Repeated drawing in ' + id);
        return chosen as readonly Drawing[];
      }
      let selectedDrawings = selection('draw', spec.draw);
      let stops: Stops<string, S> = {};
      const selections = sequence.map(step => {
        if (step.draw !== undefined) selectedDrawings = selection(step.id, step.draw);
        if ('describe' in step ||
            (live ? 'state' in step || (step.send !== undefined && !Array.isArray(step.send)) : 'send' in step))
          throw new TypeError(`s.present(): ${step.id} needs ${live ? 'moves from the model, without a state' : 'a recorded state'}`);
        return selectedDrawings;
      });
      let prepared: typeof lastRun;
      if (live) {
        const together = 'words' in options;
        if (together && typeof options.words !== 'function')
          throw new TypeError('s.present(): words needs model moves and a function of their results');
        const plan = (list as readonly Told<S, string, string, Sh>[]).map(step => {
          const { id, send, live, opening } = step;
          if ((together || 'words' in step) && ('title' in step || 'caption' in step || 'predict' in step || 'kind' in step || 'line' in step || 'audio' in step))
            throw new TypeError('s.present(): with words, supply the step text only in words');
          if ('words' in step && typeof step.words !== 'function')
            throw new TypeError(`s.present(): words for ${id} needs a function of the results`);
          return { id, send, live, opening, step };
        });
        const ids = plan.map(step => step.id);
        if (new Set(ids).size !== ids.length) throw new Error('s.present(): each step needs a different id');
        const run = Machine.guided({ ...spec, start: spec.start ?? scene.state }, plan.map(step => step.send ?? []), lastRun);
        prepared = lastRun = run;
        stops = Object.freeze(Object.fromEntries(ids.map((id, i) => [id, run.after[i]!])));
        const words = together && typeof options.words === 'function' ? options.words(stops) : undefined;
        sequence = plan.map(({ id, send, live, opening, step }, i) => {
          if (!together && !step.words) return { ...step, send: send && run.moves[i] };
          const text: Words = step.words ? step.words(stops) : words && Object.hasOwn(words, id) && words[id];
          if (!text || typeof text !== 'object') throw new Error(`s.present(): missing words for ${id}`);
          if ('send' in text || 'state' in text || 'live' in text || 'stateAt' in text || 'shown' in text)
            throw new TypeError(`s.present(): words for ${id} cannot change the model or its moves`);
          const { title, line, caption, predict, audio, kind } = text;
          return { id, title, line, caption, predict, audio, kind, live, opening, draw: step.draw, shown: step.shown, send: send && run.moves[i] };
        });
      }
      const visible = new Map<Drawing, View<Mobject, S, Sh>>();
      let machine: Machine<S, string> | undefined;
      for (const [index, item] of sequence.entries()) {
        const step = 'change' in item ? { ...item, ...variation(scene.state, item.id, item.change, item.runTime) } : item;
        await begin(step, step.kind ?? listKind);
        const first = !visible.size;
        const chosen = selections[index]!;
        const previous = first ? activeDrawings() : undefined;
        const continuing = previous && scoped && spec.start === undefined && step.shown === undefined &&
          chosen.length === previous.size && [...previous.keys()].every((draw, i) => draw === chosen[i]);
        if (continuing) {
          // Rebind to the new forecast without a frame between bindings.
          await clearExcept(new Set(previous.values()), 0.18);
          for (const [draw, picture] of previous) {
            scene.remove(picture);
            forgetOverlay(picture);
            active.delete(draw);
          }
        } else if (first || step.draw !== undefined) {
          if (previous && !scoped) for (const [draw, picture] of previous) visible.set(draw, picture);
          for (const f of visible.keys()) if (!chosen.includes(f)) visible.delete(f);
          await clearExcept(new Set(visible.values()), 0.18);
        }
        // Retire old drawings before changing the inputs. A drawing that first
        // appears here only needs to understand this part of the story.
        const state = step.stateAt ? cloneJson(step.stateAt(0), 's.present()', 'stateAt(0)') as S
          : step.state !== undefined ? cloneJson(step.state, 's.present()', 'state') as S
          : first && live && spec.start !== undefined ? cloneJson(spec.start, 's.present()', 'start') as S : scene.state;
        const shown = step.shown === undefined ? scene.shown : cloneJson(step.shown, 's.present()', 'shown') as Sh;
        if (!visible.size) {
          scene.state = state;
          scene.shown = shown;
        } else if (JSON.stringify(state) !== JSON.stringify(scene.state) || JSON.stringify(shown) !== JSON.stringify(scene.shown)) {
          await update(state === scene.state ? { shown } : { state, shown });
        }
        const added = chosen.filter(f => !visible.has(f));
        if (added.length) {
          // A forecast is scoped to this run. Ordinary drawings use their
          // original binding even when a narrative moves into a timed step.
          const entries = scoped ? added.map(f => pictureForDraw((state, ctx, shown) => f(state, ctx, shown, stops), f))
            : added as readonly Draw<S, Sh>[];
          await reveal({ add: entries, runTime: continuing ? 0 : 0.35 });
          added.forEach((f, i) => visible.set(f, active.get(entries[i]!) as View<Mobject, S, Sh>));
        }
        const pictures = chosen.map(f => visible.get(f)!);
        if (first || step.draw !== undefined) {
          const { describe } = spec;
          if (describe) keepAll(pictures, { describe: () => describe(scene.state, scene.shown) });
          else chosen.forEach((draw, i) => {
            const owner = owners.get(draw);
            overlays.set(pictures[i]!, owner?.describe && (() => owner.describe!(scene.state, scene.shown)));
          });
          if (live) {
            const { events, next, labels, end, bound, limit, observe, liveStart, runTime, transition, motion } = spec;
            const animate = transition
              ? (t: Transition<S, string>) => transition(t.choreograph(), t, api.drawing)
              : composeMotion(pictures, chosen.map(f => owners.get(f)?.animation), api.drawing);
            if (machine) prepared!.reframe(machine, pictures, animate);
            else {
              machine = new Machine(scene, { events, next, labels, end, bound, limit, observe, liveStart, runTime, views: pictures,
                motion: motion && (t => motion(t, scene.shown).map(rule => ({ ...rule, view: visible.values().next().value! }))),
                transition: animate });
              prepared?.attach(machine);
            }
          }
        }
        if (step.stateAt) {
          frame(pictures, step.opening);
          await animate(step.id, pictures, step.stateAt, step.runTime);
        }
        if (machine && step.send !== undefined) {
          const prefix = prefixes.get(scene);
          const count = prefix?.step === step.id && Number.isInteger(prefix.count) && prefix.count > 0 && prefix.count < step.send.length
            ? prefix.count : undefined;
          await machine.sendSequence(count ? step.send.slice(0, count) : step.send);
          if (count) {
            prefixes.delete(scene);
            throw new StopScene();
          }
        }
        if (step.live) machine!.offer();
        if (step.live === false) guidedOnly.set(machine!, scene.currentStep!.path);
        frame(pictures, step.opening);
      }
      description = scoped ? undefined : spec.describe;
      // A reader can still try the model if the story leaves every move to them.
      if (machine && machine.lastPlayedIn === null && !sequence.some(step => step.live !== undefined)) machine.offer();
      return;
    }
    description = undefined;
    const steps = list as readonly (StepOf<object> | Timed<S>)[];
    const independent = local && !('draw' in input);
    let previous: View | undefined;
    let end = 0, layout: { width: number; top: number } | undefined;
    for (const [i, step] of steps.entries()) {
      const kind = step.kind ?? listKind;
      const timed = 'stateAt' in step;
      // A generator can present the interval and its landing in separate calls.
      const followsInterval = scene.currentStep?.meta.timed === true;
      const begun = await begin(step, kind);
      const specimen = (part: StepOf<object> | Timed<S>) => cloneJson(part.state, 's.present()', 'state', ` (step ${JSON.stringify(part.id)})`);
      const state = timed ? cloneJson(step.stateAt(0), 's.present()', 'stateAt(0)') : specimen(step);
      // Reserve the dimensions of a run of cards, never the future labels or values.
      // Appending the answer below the input should leave both edges of the input still.
      if (i >= end) {
        // Only join adjacent drawings through a timed interval. Cards keep their own layout.
        if (!(timed || followsInterval) || !step.draw || !steps[i - 1]?.draw) previous = undefined;
        layout = undefined;
        end = i;
        while (end < steps.length && steps[end]!.draw === undefined && (steps[end]!.kind ?? listKind) === kind) end++;
        if (end > i + 1) {
          const panels = steps.slice(i, end).map(part => stateCard(specimen(part), api.drawing).panel);
          layout = { width: Math.max(...panels.map(p => p.width())), top: Math.max(...panels.map(p => p.box()![3])) };
        }
      }
      if (!previous) await clearExcept(new Set(), 0.18);
      const advances = timed || !local;
      if (advances) scene.state = state as S;
      else setStepState(begun, state);
      const context = api.drawing, size = layout;
      const picture = new View<Mobject, S, Sh>(scene, (st) => {
        const drawn = step.draw === undefined ? stateCard(st, context, size).picture : pictureOf(step.draw(st, context), context);
        if (kind === 'short') keyed(drawn, 'reader-picture');
        return drawn;
      }, { place: false, drawing: context }, advances ? undefined : state as S);
      named(picture, step.draw);
      const drawing = picture.current;
      if (previous && (timed || followsInterval)) {
        // A change of subject is a cut. Never interpolate unrelated drawings by index.
        // A named drawing is its own subject, even when it contains familiar parts
        // (for example, the same cities on two different map projections).
        const subjects = (root: Mobject) => root.key ? [root.key] : root.children.flatMap(part => part.key ? [part.key] : []);
        const keys = new Set(subjects(previous.current));
        if (!subjects(drawing).some(key => keys.has(key))) {
          await clearExcept(new Set(), 0.18);
          previous = undefined;
        }
      }
      // What the step is about, when that is less than the whole drawing: a phone opens on it.
      if (!timed) frame([drawing], step.opening);
      // Describe the drawn labels (or the step's own words for its picture), not the state object or the
      // authored caption; a part that describes itself is described by itself, so its text is not repeated.
      const words = () => partsSeen(picture.current).words.filter(Boolean).join('. ');
      const describe = advances ? () => step.describe?.(scene.state) ?? words() : step.describe?.(state) ?? words();
      if (previous) {
        await scene.play(new Transform(previous, picture, { match: { by: 'key', text: 'whole' }, runTime: 0.42 }));
        overlays.delete(previous);
        scene.remove(previous);
        api.keep(picture, { describe });
        scene.add(picture);
      } else {
        await reveal({ add: picture, runTime: kind === 'short' ? 0.25 : 0.24, describe });
        if (independent && step.draw && !timed && !followsInterval) exampleReveals.set(begun.meta, scene.frameCount);
      }
      if (timed) {
        await animate(step.id, [picture], step.stateAt, step.runTime);
        frame([picture.current], step.opening);
      }
      previous = picture;
    }
  }

  function clearExcept(selection: ReadonlySet<Mobject> | 'reset', runTime = 0.4): Action {
    const retain = selection === 'reset' ? new Set<Mobject>() : selection;
    return act('s.clear()', () => {
      const gone = scene.mobjects.filter((m) => !retain.has(m) && m !== backdrop && m !== heading && m !== band && !chrome.includes(m));
      const away = !retain.size && !atHome(scene.frame.box()!);
      const shown = [...diagrams], kept = [...overlays.keys()].filter(m => !retain.has(m));
      return {
        value: undefined,
        beats: gone.length || away ? [{
          runTime,
          play: () => {
            const anims: Animation[] = gone.map((m) => new FadeOut(m, { runTime }));
            if (away) anims.push(...cameraTo([...STAGE_BOX], runTime));
            return anims;
          },
        }] : [],
        end: () => {
          for (const d of shown) {
            const visible = d.presentation.kind === 'viewed' ? d.presentation.view : d.root;
            if (!retain.has(visible)) d.forget();
          }
          for (const g of kept) forgetOverlay(g);
          for (const [key, part] of active) if (!retain.has(part)) active.delete(key);
          // An explicit reset ends the bindings too. A narrative cut can revisit them.
          if (selection === 'reset') {
            bindings = new WeakMap();
            description = undefined;
          }
        },
      };
    });
  }

  const api = {
    scene,
    /** The answer from the script, available when a caption needs it. */
    get answer(): string {
      const answer = (scene.constructor as { meta?: ExplainerMeta }).meta?.answer;
      if (typeof answer !== 'string' || !answer.trim())
        throw new Error(`s.answer: ${scene.constructor.name} has no answer; write it in script.md's intent header (- **Answer:** …), or in meta.answer`);
      return answer;
    },
    /** Share a pure reading of JSON data across pictures and descriptions.
     * Only changes to the fields read by the last calculation invalidate it. */
    observe<A = S, T = unknown>(read: (input: A) => T): (input: A) => T {
      return observation(scene, read);
    },
    /** The stage's current detached drawing context. An adopted palette creates a new snapshot. */
    get drawing(): DrawContext { return drawing; },
    get heading() {
      return heading;
    },
    /**
     * The colours to draw with, each reading on the stage's paper: paper, ink, soft, emphasis,
     * good, bad, raised, rule and muted (see Look). The stage's helpers colour from the same look.
     */
    get look(): Look {
      return drawing.look;
    },
    /**
     * Draw a diagram and build it in. It reads the diagram's layout first, so the diagram (its
     * `value`) and how long it takes are known once it begins: play it in play() or await it.
     */
    show(spec: DiagramSpec, opts: Omit<ShowOptions, 'box'> & { box?: Box | StageRegion } = {}): Action<Diagram> {
      if (options.style && spec.style == null) spec = { ...spec, style: options.style };
      let snapshot: DiagramSnapshot | null = null;
      const reading = (async () => {
        snapshot = await resolverOf(scene, 's.show()').diagram(spec);
      })();
      return act('s.show()', () => {
        const read = snapshot!;
        if (adopt) {
          adopt = false;
          drawing = contextFor(read.palette);
          colors = drawing.palette;
          scene.colors = sceneColors(colors);
          backdrop.setFill(colors.paper);
          heading.setFill(colors.ink);
          band.setFill(colors.paper);
          home.get(band)!.setFill(colors.paper);
          // The number and line take the adopted palette too, here and in their home copies.
          for (const c of chrome)
            for (const m of [c, home.get(c)!])
              if (m instanceof Group) {
                m.children[0]!.setStroke(emphasis(colors));
                m.children[1]!.setFill(emphasis(colors));
              } else m.setFill(soft(colors));
        }
        const diagram = new Diagram(scene, spec, read, { ...opts, box: physical(opts.box) });
        diagrams.add(diagram);
        return diagram.buildPlan(opts.build, opts.runTime);
      }, { ready: reading, late: true });
    },
    /**
     * explain({ diagrams }): measure each declared source once, in the region it will be drawn in
     * (`box`, by default the whole stage under the heading), for `drawing.diagram(name)`. A
     * source that names no style takes the stage's, so the diagram and the stage share one paper.
     */
    async declareDiagrams(specs: Readonly<Record<string, string | DeclaredDiagram>>): Promise<void> {
      for (const [name, value] of Object.entries(specs)) {
        const { box, ...given } = typeof value === 'string' ? { source: value } : value;
        if (typeof given.source !== 'string' || !given.source.trim()) throw new TypeError(`explain(): the diagram ${JSON.stringify(name)} needs its Mermaid source, as a string or { source, style?, box? }`);
        const style = given.style ?? options.style ?? (options.palette ? undefined : 'nord');
        declared.set(name, await Diagram.measure(scene, style == null ? given : { ...given, style }, { box: physical(box) }));
      }
    },
    /**
     * Resolve a finite set of sources before drawing. The returned synchronous function makes a
     * fresh, complete picture for a declared source, suitable for draw: state => draw(sourceOf(state)).
     */
    async prepareDiagrams(specs: readonly DiagramSpec[], opts: { box?: Box | StageRegion } = {}):
      Promise<(spec: DiagramSpec, picture?: DiagramPicture) => Group> {
      const withStyle = (spec: DiagramSpec): DiagramSpec =>
        options.style && spec.style == null ? { ...spec, style: options.style } : spec;
      const prepared = new Map<string, Diagram>();
      for (const input of specs) {
        const spec = withStyle(input);
        const key = diagramKey(spec);
        if (prepared.has(key)) continue;
        prepared.set(key, await Diagram.measure(scene, spec, { box: physical(opts.box) }));
      }
      return (spec, picture = {}) => {
        const d = prepared.get(diagramKey(withStyle(spec)));
        if (!d) throw new RangeError('s.prepareDiagrams(): source was not declared; include every source the model can draw');
        return d.picture(picture.marks, { notes: picture.notes, dim: picture.dim, prefix: picture.prefix });
      };
    },
    /**
     * Show diagram `d` by a view: `draw(state, shown)` gives what it marks, its notes and what stays
     * undimmed, as `d.picture` takes them, usually from `shown` (how the model is shown), and the view
     * takes the live diagram's place. Use `s.present({ shown })` to change the marks.
     * `rayner check` redraws the view at every step. A walk
     * runs over the view as it is. A morph, a reveal or an enlargement refuses a diagram a view shows: hand
     * the stage back with `liveDiagram(d)` first, then call this again to show the diagram by its view once
     * more. Called again while its view shows `d`, or after `liveDiagram(d)`, it gives that view, redrawn
     * with the new draw; after `d.hide()` or `s.clear()` it makes a new one.
     */
    diagramView(d: Diagram, draw: (state: S, shown: Sh) => DiagramPicture = () => ({})): View<Mobject, S, Sh> {
      const p = d.presentation;
      // Shown by a view this stage made, or live in that view's place since s.liveDiagram: that view
      // takes the new draw and draws the diagram as it is now (after a morph, say).
      const own = p.kind === 'viewed' ? p.view : p.kind === 'live' ? p.replaced : null;
      const was = own instanceof View ? (own as View<Mobject, S, Sh>) : null;
      const drawing = was && viewDraws.get(was);
      if (was && drawing) {
        drawing.draw = draw;
        was.rebuild();
        scene.add(was);
        if (p.kind !== 'viewed') d.showBy(was);
        return was;
      }
      if (p.kind === 'viewed') throw new Error("s.diagramView(): the diagram is shown by a view of the scene's own; call s.liveDiagram(d) first");
      const entry = { draw };
      const v = new View<Mobject, S, Sh>(scene, (st, sh) => {
        const pic = entry.draw(st, sh);
        return d.picture(pic.marks ?? {}, { notes: pic.notes ?? [], dim: pic.dim ?? null, ...(pic.prefix ? { prefix: pic.prefix } : {}) });
      }, { place: false });
      viewDraws.set(v, entry);
      scene.add(v);
      // The stage describes the diagram through the view that shows it, as it describes a live one;
      // like a live diagram, the view is not an overlay, so clearOverlays leaves it.
      d.showBy(v);
      return v;
    },
    liveDiagram,
    /**
     * The stage's direction: where the logical regions `'start'` and `'end'` fall, and the field
     * order of the cards the kit's `card` builds on it.
     */
    get direction(): LayoutDirection {
      return direction;
    },
    /** Enter a card. A projection returns rows and options together and follows later changes. */
    card: showCard,
    /** Keep these subjects together in the reader's opening when they fit legibly.
     * Other artwork remains available in the close-up tour. Call after step().
     * With `{ keep: true }` last, they are the opening of this step and of every later one, until
     * another kept opening replaces them (none clears them); a step's own opening still wins for
     * that step. For a picture that stays on stage while the steps change it, such as a machine's view. */
    opening(...args: (Mobject | string)[] | [...(Mobject | string)[], { keep?: boolean; zoom?: number }]) {
      const last = args.at(-1);
      const options = typeof last === 'object' && !(last instanceof Mobject) ? last : undefined;
      const { keep, zoom } = options ?? {};
      const subjects = (options ? args.slice(0, -1) : args) as (Mobject | string)[];
      if (keep) { kept = [...subjects]; keptZoom = zoom; }
      opening(scene, ...subjects, {zoom});
    },
    /** Enter code. A projection returns lines and options together and follows later changes. */
    code: showCode,
    /** A plain line of supporting text in the stage's secondary colour. */
    note(text: string, { at = [0, -3.9], size = 0.24 }: { at?: Vec; size?: number } = {}): Action<Text> {
      return act('s.note()', () => {
        const t = new Text(text, { fontSize: size, color: soft(colors), shaping: drawing.shaping }).moveTo(at);
        if (t.width() > 15) t.setWidth(15);
        return enterPanel(t, { runTime: 0.3 });
      });
    },
    /**
     * Track native objects so `clearOverlays` and `clear` remove them with the rest; returns
     * the first. A last `{ describe }` says in words what they show together.
     */
    keep<T extends Mobject>(first: T, ...rest: Mobject[] | [...Mobject[], Describe]): T {
      const options = isOptions(rest.at(-1)) ? (rest.pop() as Describe) : {};
      keepAll([first, ...(rest as Mobject[])], options);
      return first;
    },
    /** Fade out cards, code and kept objects, in one play. */
    clearOverlays(): Action {
      return act('s.clearOverlays()', () => {
        const present = new Set(scene.familyMembers());
        const kept = [...overlays.keys()];
        const shown = kept.filter((g) => present.has(g));
        return {
          value: undefined,
          beats: shown.length ? [{ runTime: 0.3, play: () => shown.map((g) => new FadeOut(g, { runTime: 0.3 })) }] : [],
          end: () => { for (const g of kept) forgetOverlay(g); },
        };
      });
    },
    /**
     * Fade everything but the backdrop and heading in one play: a clean slate for the
     * next idea. A camera moved by `focus` glides home in the same play.
     */
    clear({ runTime = 0.4 } = {}): Action {
      return clearExcept('reset', runTime);
    },
    /**
     * Move the camera so `target` (mobjects or a box) fills the stage below the heading, with
     * `margin` around it, or back home with `'all'`. The heading, its number and its line stay
     * where they are on screen, at their size; everything else is seen closer. The camera never
     * zooms out past the stage, and never shows beyond its edges. `exact: true` takes `target`, a
     * 16:9 box, as the camera's view as it is. To move other things in the same play, play them
     * together: `this.play(s.focus(box), new FadeIn(m, { runTime: 0.9 }))`.
     */
    focus(
      target: Mobject | readonly Mobject[] | Box | 'all',
      {
        margin = 0.4,
        runTime = 0.9,
        exact = false,
      }: { margin?: number; runTime?: number; exact?: boolean } = {},
    ): Action {
      return act('s.focus()', () => {
        const box = target === 'all' ? [...STAGE_BOX] as Box : exact ? (target as Box) : viewFor(target, margin);
        return { value: undefined, beats: [{ runTime, play: () => cameraTo(box, runTime) }] };
      });
    },
    /**
     * Move a kept object to a new place in one glide: a point, or a box or region it is scaled
     * down to fit (never up). The idea carried on from the step before, rather than cleared.
     */
    carry(m: Mobject, destination: Vec | Box | StageRegion, { runTime = 0.8 } = {}): Action {
      return act('s.carry()', () => {
        const to = physical(destination);
        const target = m.copy();
        if (typeof to === 'string' || to.length === 4) {
          const b = typeof to === 'string' ? regionBox(to) : (to as Box);
          const k = Math.min(
            1,
            (b[2] - b[0]) / Math.max(1e-6, target.width()),
            (b[3] - b[1]) / Math.max(1e-6, target.height()),
          );
          target.scale(k).moveTo(center(b));
        } else target.moveTo(to as Vec);
        return { value: undefined, beats: [{ runTime, play: () => [new Transform(m, target, { runTime })] }] };
      });
    },
    /**
     * Draw `m` stroke by stroke at an even speed, with a pen or pencil riding the tip (or none),
     * and keep it. `m` must not be on stage yet. A path of several strokes is split into one path
     * per stroke first; the result is what was drawn and kept. `describe` says what it shows.
     */
    sketch(
      m: Mobject,
      {
        tool: kind = 'pen',
        color,
        runTime = 1.5,
        describe,
      }: { tool?: ToolKind | false; color?: string; runTime?: number } & Describe = {},
    ): Action<Mobject> {
      return act('s.sketch()', () => {
        // One path per stroke, so the tool can follow each in turn.
        const strokes = oneStrokeEach(m);
        const t = kind
          ? tool(kind, { ink: colors.ink, body: color ?? (kind === 'pen' ? soft(colors) : emphasis(colors)) })
          : null;
        if (t) {
          // The tool is sized to the stage, as the camera shows it.
          const { k } = camera();
          t.scale(k, { aboutPoint: [0, 0] });
          for (const x of t.family()) if (x.style.strokeWidth) x.style.strokeWidth *= k;
        }
        return {
          value: strokes,
          start: () => keepAll([strokes], { describe }),
          beats: [{ runTime, play: () => [new Sketch(strokes, t, { runTime })], after: () => { if (t) scene.remove(t); } }],
        };
      });
    },
    steps, action: inline, present,

  };
  return api;
}
/** The stage that presents a scene with model S and presentation Sh. */
export type Stage<S extends object = any, Sh extends object = any> = ReturnType<typeof stage<S, Sh>>;

// A still illustration can be extracted or shared without ever advancing the model.
type Still<T extends object> = StagedStep<T, Reading> & { state?: never; live?: never };
type Example<T> = T extends object
  ? Still<T> | (T extends Record<keyof T, string | number | boolean | undefined> ? Omit<Still<T>, 'draw'> & { draw?: never } : never)
  : never;
type Illustration<T, S> = (Example<T> & { stateAt?: never; runTime?: never }) | ([T] extends [S & object] ? Timed<T> : never);
type Section = () => Promise<void>;
interface Lists<S extends object, Sh extends object, Result> {
  /** Read named outcomes alongside the moves they explain. */
  <const E extends string, const Id extends string = string>(list: readonly Told<S, NoInfer<E>, Id, Sh>[], options: WithStops<S, Sh, E, NoInfer<Id>>): Result;
  /** For an existing list of moves, supply all the words together. */
  <const E extends string, const Id extends string>(list: readonly Move<Id, NoInfer<E>, Sh, GuidedDraw<S, Sh, NoInfer<Id>>>[], options: WithStops<S, Sh, E, NoInfer<Id>> & {
    words: (stops: Stops<NoInfer<Id>, S>) => { [K in NoInfer<Id>]: Words };
  }): Result;
  (list: readonly Recorded<S, Sh>[], options: Picture<S, Sh> & { events?: never; next?: never }): Result;
  <T extends object>(list: readonly (Story & { example: T; opening?: readonly string[] })[], options: StagedStepsOptions & {
    draw: (example: T, context: DrawContext) => Reading; describe?: (example: T) => string;
  }): Result;
  <T extends readonly object[] | []>(list: { readonly [K in keyof T]: Illustration<T[K], S> }, options?: StagedStepsOptions & { draw?: never; events?: never; next?: never }): Result;
  /** A snapshot advances the model even if the drawing is supplied inline. */
  <T extends readonly object[] | []>(list: { readonly [K in keyof T]: Illustrated<T[K], S> & (T[K] extends S ? unknown : never) }, options?: StagedStepsOptions & { draw?: never; events?: never; next?: never }): Result;
}
type Local = Story & {
  example: object; draw?: object; describe?: object; opening?: readonly string[];
  events?: never; next?: never; send?: never; stateAt?: never; change?: never; state?: never; shown?: never; live?: never;
};
// Different stops may offer different events. Contextualize each handler here
// and check it against its own event list once the generator has been inferred.
type Controls<S extends object, Sh extends object> = Omit<Rules<S, string>, 'next'> & {
  next(state: S, event: string): ReturnType<Rules<S, string>['next']>;
  send?: readonly string[];
  stateAt?: never;
} & (Partial<Picture<S, Sh>> & { transition?: never; motion?: never } | Motion<S, string, Draw<S, Sh>> & Picture<S, Sh>);
type InputStep<S extends object, Sh extends object> =
  | Local
  | (Story & { opening?: readonly string[]; example?: never; state?: never; change?: never; add?: never; live?: never } & (
    | (Interval<S> & Partial<Picture<S, Sh>> & { shown?: Sh; events?: never; next?: never; send?: never })
    | Controls<S, Sh>
  ));
// The generator can yield unrelated illustrations. Check each against its own
// input, independently of the model and the other steps in the same story.
type Checked<Y> =
  Y extends { example: infer T extends object } ? (Y extends Example<T> ? Y : never) :
  Y extends { events: readonly (infer E)[] } ? (Y extends { send?: readonly E[]; next: (state: never, event: E) => unknown } ? Y : never) :
  Y;
type Named<S extends object, Sh extends object, Part> = InputStep<S, Sh> | Moment<S, Sh, Part>;
type Cue<S extends object, Sh extends object, Part = Mobject | Draw<S, Sh>> =
  | Named<S, Sh, Part>
  | SelectionOf<Part>
  | (WithinStep & (Reveal<Part> | Update<S, Sh>))
  | Section;
// Type for the repository's low-level rendering fixtures. A yielded command
// is checked against its local illustration or event vocabulary.
export type EngineFixture<S extends object, Sh extends object, D extends readonly Setting[], Y> =
  (this: SceneInputs<S, Sh>, s: Stage<S, Sh>, settings: Settings<D>) =>
    Promise<void> | Section | (AsyncGenerator<Cue<S, Sh>, void, void> & AsyncGenerator<Y & Checked<Y>, void, void>);

// These are instructions to the compiler. The callback cannot reach a Scene,
// a stage, a drawing handle or a clock. Each call names one addressable moment.
type Detail<T> = T extends unknown ? Omit<T, 'id'> & { id?: never } : never;
type Say<T> = (id: string, detail: Detail<T>) => void;
type Speak<S extends object, Sh extends object> = {
  <T extends S>(id: string, detail: Detail<Timed<T>>): void;
  <T extends object>(id: string, detail: Detail<Still<T>>): void;
  <T extends Record<keyof T, string | number | boolean | undefined>>(id: string, detail: Detail<Omit<Still<T>, 'draw'>> & { draw?: never }): void;
  (id: string, detail: Detail<Story> & { render: Paint }): void;
  <T extends object>(id: string, detail: Detail<Still<T>> & { render: Paint }): void;
  (id: string, detail: Detail<Story & Partial<Picture<S, Sh>> & { shown?: Sh; opening?: readonly string[] } &
    (Interval<S> | Vary<S> | (Timing & { state: S; change?: never; stateAt?: never }) | { state?: S; change?: never; stateAt?: never; runTime?: never })>): void;
  <const E extends string>(id: string, detail: Detail<Story & Rules<S,E> &
    (Partial<Picture<S, Sh, Visual<S, Sh, E>>> & { transition?: never; motion?: never } | Motion<S, E, Draw<S, Sh>> & Picture<S, Sh>) &
    { live?: boolean; send?: readonly NoInfer<E>[]; opening?: readonly string[]; state?: never; change?: never; stateAt?: never }>): void;
  <T extends object>(id: string, detail: Detail<Omit<Still<T>, 'draw'>> & { draw: Representation<T, never> }): void;
};
type Author<S extends object, Sh extends object, D extends readonly Setting[], Tell> = {
  narrative(this: { readonly state: Readonly<S>; readonly shown: Readonly<Sh>; readonly answer: string; readonly drawing: DrawContext;
    observe: Stage<S,Sh>['observe']; addInvariant: Scene['addInvariant'] }, say: Tell, settings: Settings<D>): undefined;
};
/** A diagram an explanation declares by name: its Mermaid source, with an optional style and the region it is drawn in. */
export type DeclaredDiagram = DiagramSpec & { box?: Box | StageRegion };
type Setup<D extends readonly Setting[], S extends object, Sh extends object> = Omit<StageOptions, 'direction'> & {
    /**
     * Mermaid diagrams by name, each its source or `{ source, style?, box? }`. A drawing shows one
     * with `drawing.diagram(name, { marks, notes, dim })`. `rayner snapshots` or `preview` captures
     * them with the diagram add-on; every other command draws from the captured files.
     */
    diagrams?: Readonly<Record<string, string | DeclaredDiagram>>;
    direction?: LayoutDirection | ((settings: Settings<D>) => LayoutDirection);
    settings?: D;
    meta?: ExplainerMeta;
    model?: (settings: Settings<D>) => S;
    shown?: Sh;
  };
type Performance<D extends readonly Setting[], S extends object, Sh extends object> = SceneClass<SceneInputs<S, Sh>> & Pick<typeof Scene, 'captionWpm'> & { settings: D; meta: ExplainerMeta & Record<string, unknown> };

// The specialist hook can paint within a single stop. Keep navigation, the
// authoritative model and the ability to write steps out of its interface.
type Paint = (tools: { drawing: DrawContext; play: Scene['play']; keep: Stage['keep'] }) => Promise<void>;
type Studio<S extends object, Sh extends object> = {
  scene: SceneInputs<S, Sh>;
  stage: Omit<Stage<S, Sh>, 'present'>;
};
const studios = new WeakMap<object, unknown>();
export function studio<S extends object, Sh extends object>(context: { state: Readonly<S>; shown: Readonly<Sh> }): Studio<S, Sh> {
  const tools = studios.get(context);
  if (!tools) throw new Error('studio(): Expected a narrative context');
  return tools as Studio<S, Sh>;
}
const measurements = new WeakMap<object, (scene: Scene) => Promise<void>>();

// Some subjects need real engine measurements before they can make a claim.
// Only the measurement is async. The narrative runs synchronously on its result.
export function measure<T>(context: object, read: (scene: Scene) => Promise<T>, tell: (value: T) => undefined) {
  if (measurements.has(context)) throw new Error('measure(): Already measuring this narrative');
  measurements.set(context, async scene => {
    if (tell(await read(scene)) !== undefined) throw new TypeError('measure(): Measured narrative must run synchronously');
  });
}
/** Direct one performance. Rayner records the argument before it prepares any motion. */
export function explain<const D extends readonly Setting[] = [], S extends object = object, Sh extends object = object, const E extends string = string>(
  spec: Setup<D, S, Sh> & WithStops<S, Sh, E, string> & Author<S, Sh, D, Say<Told<S, NoInfer<E>, string, Sh>>>,
): Performance<D, S, Sh>;
export function explain<const D extends readonly Setting[] = [], S extends object = object, Sh extends object = object>(
  spec: Setup<D, S, Sh> & Picture<S, Sh> & Author<S, Sh, D, Say<Recorded<S, Sh>>> & { events?: never; next?: never },
): Performance<D, S, Sh>;
export function explain<const D extends readonly Setting[] = [], S extends object = object, Sh extends object = object>(
  spec: Setup<D, S, Sh> & Author<S, Sh, D, Speak<S, Sh>> & { draw?: never; events?: never; next?: never },
): Performance<D, S, Sh>;
export function explain<const D extends readonly Setting[] = [], S extends object = object, Sh extends object = object, const E extends string = string>(
  spec: Setup<D, S, Sh> &
    (WithStops<S, Sh, E, string> & Author<S, Sh, D, Say<Told<S, NoInfer<E>, string, Sh>>>
    | Picture<S, Sh> & Author<S, Sh, D, Say<Recorded<S, Sh>>> & { events?: never; next?: never }
    | Author<S, Sh, D, Speak<S, Sh>> & { draw?: never; events?: never; next?: never }),
): Performance<D, S, Sh> {
  if (typeof spec.narrative !== 'function') throw new TypeError('explain(): write narrative(say) { say(id, details) }');
  return class Explanation extends Scene {
    static settings = (spec.settings ?? []) as D;
    static meta = { ...spec.meta };
    override state = cloneJson(spec.model ? spec.model(settingsOf(this, Explanation)) : {}, 'explain()', 'model') as S;
    override shown = cloneJson(spec.shown ?? {}, 'explain()', 'shown') as Sh;
    override async construct() {
      const settings = settingsOf(this, Explanation);
      const direction = typeof spec.direction === 'function' ? spec.direction(settings) : spec.direction;
      const story = stage<S, Sh>(this, { ...spec, direction });
      if (spec.diagrams) await story.declareDiagrams(spec.diagrams);
      const rows: (Story & { render?: Paint })[] = [];
      const ids = new Set<string>();
      let open = true;
      function say(id: string, detail: object) {
        if (!open) throw new Error('narrative: say must be called during the narrative');
        if (typeof id !== 'string' || !id.trim() || ids.has(id))
          throw new TypeError('narrative: expected a unique, nonempty step id, got ' + String(id));
        if (!detail || typeof detail !== 'object' || Array.isArray(detail))
          throw new TypeError('narrative: expected details for ' + id);
        for (const key of ['id', 'add', 'play', 'clear', 'picture', ...('state' in detail ? [] : ['match', 'staged'])])
          if (key in detail) throw new TypeError('narrative: unexpected ' + key + ' in ' + id);
        if ('render' in detail) {
          if (typeof detail.render !== 'function' || spec.draw !== undefined || spec.events !== undefined)
            throw new TypeError('narrative: render needs a local observation and a function in ' + id);
          for (const key of Object.keys(detail))
            if (!['title', 'caption', 'line', 'kind', 'audio', 'predict', 'render'].includes(key) &&
                !('example' in detail && ['example', 'draw', 'describe', 'opening'].includes(key)))
              throw new TypeError('narrative: unexpected ' + key + ' alongside custom artwork in ' + id);
        }
        ids.add(id);
        // A loop may reuse a mutable model or an accumulating list of moves.
        // Capture that input now, retaining the identity of drawing functions.
        const row: Record<string, unknown> = { ...detail, id };
        for (const key of ['example', 'state', 'change', 'shown', 'start', 'predict', 'audio', 'labels', 'send', 'events', 'opening']) {
          if (row[key] !== undefined) row[key] = cloneJson({ value: row[key] }, 'narrative', id).value;
        }
        if (Array.isArray(row.draw)) row.draw = row.draw.slice();
        rows.push(row as Story);
      }
      const inputs = {
        state: cloneJson(this.state, 'narrative', 'state') as S,
        shown: cloneJson(this.shown, 'narrative', 'shown') as Sh,
        drawing: story.drawing,
        get answer() { return story.answer; },
        observe: story.observe, addInvariant: this.addInvariant.bind(this),
      };
      try {
        studios.set(inputs, { scene: this, stage: story });
        const result = spec.narrative.call(inputs, say, settings);
        if (result !== undefined) throw new TypeError('narrative: call say(id, details) synchronously instead of returning steps');
        const prepare = measurements.get(inputs);
        if (prepare) await prepare(this);
      } finally { open = false; studios.delete(inputs); }
      if (!rows.length) throw new TypeError('narrative: say what the reader should notice at least once');
      if (spec.events !== undefined) return story.present<E, string>(rows as Told<S,E,string,Sh>[], spec);
      if (spec.draw !== undefined) return story.present(rows as Recorded<S,Sh>[], spec);
      // Consecutive examples share the card layout. Mixed chapters can select
      // new drawings or hand control to the reader at an existing drawing.
      if (rows.every(row => !row.render && ('example' in row || ('stateAt' in row && 'draw' in row && typeof row.draw === 'function'))))
        return story.present(rows as StagedStep[]);
      for (const { render, ...claim } of rows) {
        await story.present(claim as Moment<S,Sh>);
        if (render) {
          const result = await render({ drawing: story.drawing, play: this.play.bind(this), keep: story.keep });
          if (result !== undefined) throw new TypeError('explain(): Artwork cannot return narrative details for ' + claim.id);
        }
      }
    }
  };
}
