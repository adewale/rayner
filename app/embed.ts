import { StateScope, wait } from './embed-scope.ts';
import { renderFrame } from '../src/index.ts';
import { traceRun, isHex, canonicalJson, STAGE_BOX } from '../src/internal.ts';
import type { Palette } from '../src/index.ts';
import { withSettings } from '../explain/testing.ts';
import { bindSnapshots, settingsProblem, stepQuery, PAGE_QUERY, pictureChange, pictureHtml, pictureSummary, stepWords, paletteOf, paperOf, offPath, liveBase, liveSteps, runLive, predictionsOf } from '../explain/internal.ts';
import type { Live, Prediction, LiveDraw, LivePlace, LiveRun, LogStart } from '../explain/internal.ts';
import type { SceneClass, SceneOptions, Sink } from '../src/index.ts';
import { StopScene } from '../src/internal.ts';
import { afterMoves, prepareInterval, resolveSettings } from '../explain/internal.ts';
import type { ExplainerClass, Settings, SnapshotStore } from '../explain/index.ts';
import { playerTrace, playerDerived } from './embed-trace.ts';
import type { PlayerStep, PlayerTrace } from './embed-trace.ts';
import { playerProperties } from './embed-style.ts';
import { STEP_TYPE, connectHost, reportHeight } from './embed-protocol.ts';
import { icon } from './embed-icons.ts';
import type { IconName } from './embed-icons.ts';
import { ReaderSink, ReaderView, StageZoom, stageSize } from './embed-zoom.ts';
import type { Zoom } from './embed-zoom.ts';
import { NARROW_PX, closeUps, layoutSink, narrowAspect, stageScale, stepLayouts } from './embed-closeup.ts';
import type { LayoutSink, StepLayout } from './embed-closeup.ts';
import { Lru } from './embed-lru.ts';
import type { WatchReading } from '../explain/internal.ts';
import { watchText, watchHeading, chromeFor, descriptionsLang } from './embed-strings.ts';
import { HOME, SHARE_META, SHARE_STEPS_META, shareable } from './embed-share.ts';
import { storyIndices, adjacentStep } from './embed-steps.ts';
import { SENT, acceptedLogEnd, eventLabel, decodeLog, encodeLog, exploreAndClose, outcomes } from './embed-live.ts';
import type { Exploration, ExploreAction } from './embed-live.ts';

/**
 * The default scenario as the build traced it: its settings, its trace as the player reads it
 * (`playerTrace`: formatted selected readouts and picture descriptions, no raw state, as every
 * scenario the page runs),
 * the stage's palette and paper when it ends, and each live step's machine by its place in
 * `machinesOf` (`liveSteps`).
 * The page shows it without running the scene first; another scenario runs once when it is chosen.
 */
export interface ShippedScenario {
  values: Settings;
  trace: PlayerTrace;
  palette?: Palette;
  paper?: string;
  live: [step: string, place: LivePlace][];
}
/** How many resting pictures the player keeps, steps and live states together, the most recent first. */
export const KEPT_PICTURES = 8;

/** `Scene`, with every run's sink also feeding `also` at each step's end. */
function feeding(Scene: SceneClass, also: LayoutSink): SceneClass {
  return class extends Scene {
    constructor(sink: Sink, opts?: SceneOptions) {
      super({
        // The run's own sink says which frames are drawn (a trace's, none).
        get skipUntil() { return sink.skipUntil; },
        frame: (scene, dt) => sink.frame(scene, dt),
        ...(sink.stepBegin ? { stepBegin: (scene, step) => sink.stepBegin!(scene, step) } : {}),
        async stepEnd(scene, step) {
          await sink.stepEnd?.(scene, step);
          await also.stepEnd(scene, step);
        },
      }, opts);
    }
  };
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
};
/** A button named for assistive technology; `text` shows a visible label beside the icon. */
function button(label: string, name: IconName, { text, className }: { text?: string; className?: string } = {}) {
  const b = el('button', undefined, className ?? (text ? 'button' : 'button icon'));
  b.type = 'button';
  b.setAttribute('aria-label', label);
  if (!text) b.title = label;
  b.append(icon(name));
  if (text) b.append(el('span', text));
  return b;
}
/** A control's key: in its tooltip after its name, and as aria-keyshortcuts; `shown` is how the tooltip writes it. */
function keyed(b: HTMLButtonElement, label: string, key: string, shown = key) {
  b.title = `${label} (${shown})`;
  b.setAttribute('aria-keyshortcuts', key);
}
function setIcon(b: HTMLButtonElement, label: string, name: IconName) {
  b.setAttribute('aria-label', label);
  b.title = label;
  b.querySelector('svg')!.replaceWith(icon(name));
}

/**
 * Mount the player on `root`. `audio` mounts the score's sound panel; `shipped` is the default
 * scenario as the build traced it. Rejects when the first scenario cannot be shown.
 */
export async function mountEmbed(root: HTMLElement, Source: ExplainerClass, snapshots: SnapshotStore,
  { audio, shipped }: { audio?: (stage: HTMLElement, frame: HTMLElement) => {set(value: unknown): void; stop(): void}; shipped?: ShippedScenario } = {}): Promise<void> {
  const params = new URLSearchParams(location.search);
  // In a frame the page draws nothing but the tile: no padding, no background (embed.css). The
  // built page's first script says so before the body is laid out; this keeps it so for a page
  // mounted some other way.
  if (window.parent !== window) document.documentElement.dataset.framed = '';
  document.documentElement.dataset.theme = ['light', 'dark'].includes(params.get(PAGE_QUERY.theme) ?? '')
    ? params.get(PAGE_QUERY.theme)!
    : 'auto';
  const Bound = bindSnapshots(Source, snapshots);
  // The page's own words in the scene's language; so are the generated descriptions, where
  // explain/words.ts has the language (else they are English and marked so).
  const lang = Source.meta?.lang ?? 'en',
    t = chromeFor(lang);
  let values: Settings,
    trace: PlayerTrace,
    wanted: Settings | undefined,
    selected = 0,
    // On a narrow stage, whether each step opens on its close-up; Whole picture turns it off, Close-up on.
    follow = true;
  type Base = { from: LogStart; state: object };
  /** A live step: the step, its machine, and where its log starts. */
  type LiveNow = { step: PlayerStep; live: Live; base: Base };
  /**
   * A scenario the player can show. `key` is its settings as JSON. `live`: the steps where the
   * reader can drive a machine, each with the machine's place in `machinesOf`; `bases`: each
   * one's machine and where its log starts, worked out once. `layouts`: the close-ups' layouts,
   * from the scenario's run, or worked out the first time a narrow stage needs them (`laid` once there).
   */
  type Entry = { key: string; Scene: ExplainerClass; trace: PlayerTrace; palette?: Palette; paper?: string;
    live: Map<string, LivePlace>; bases: Map<string, Promise<LiveNow | null>>;
    layouts?: Promise<Map<string, StepLayout>>; laid?: Map<string, StepLayout> };
  type SceneStateLike = Record<string, unknown>;
  type ScenarioHistory = {kind:'keep-step' | 'step'; name:string | undefined} | {kind:'first'};
  /** `failed`: the first scenario could not be shown, so there is none to show; a later failure keeps the scenario on show. */
  type ScenarioLoad = { kind: 'loading'; scope: StateScope } | { kind: 'ready'; entry: Entry } | { kind: 'failed'; error: unknown };
  let scenarioLoad: ScenarioLoad = { kind: 'loading', scope: new StateScope() };
  // Until the first scenario's first step is drawn, the stage still shows the build's poster, so the
  // reader's controls and keys wait, as they do while a scenario loads. A shipped scenario is ready
  // at once, so readiness alone would let an early click move away from the link's step.
  let started = false;
  /** Whether the reader's controls act now: the player has started and no scenario is loading. */
  const interactive = () => started && scenarioLoad.kind !== 'loading';
  const cache = new Map<string, Entry>();
  if (shipped) {
    const values = resolveSettings(Source, shipped.values), key = canonicalJson(values);
    cache.set(key, { key, Scene: withSettings(Bound, values), trace: shipped.trace, palette: shipped.palette, paper: shipped.paper, live: new Map(shipped.live), bases: new Map() });
  }
  /** Resting pictures, by scenario, step and the reader's events there: the SVG and what the scene then shows. */
  const pictures = new Lru<string, { nodes: Node[]; derived?: SceneStateLike; watched?: WatchReading[] }>(KEPT_PICTURES);
  // As JSON, so no step name or event can make two keys one.
  const pictureKey = (at: Entry, step: PlayerStep, log: readonly string[]) => JSON.stringify([at.key, step.step, log]);
  // The reader's exploration of the step on show: the events sent there (the log the URL's `sent`
  // holds), that step's machine, and the run held at their picture. Only `explored` changes it.
  let live: Exploration<LiveNow> = { kind: 'none' };
  // One validated endpoint, never the sequence of model states behind a growing log.
  let liveStateCache: { now: LiveNow; log: readonly string[]; state: object } | null = null;
  const explored = (action: ExploreAction<LiveNow>) => {
    live = exploreAndClose(live, action);
    if (action.kind !== 'held') liveStateCache = null;
  };
  const sentLog = (): readonly string[] => (live.kind === 'live' ? live.log : []);
  const currentStep = () => trace.steps[selected]!;
  const stepCount = () => trace.steps.length;

  // The card's header: the title, then the scenarios it can show, so the choice sits next to what
  // it changes. The built page's heading is the title, so the live page says what the static one did.
  const title = el('h1', root.querySelector('h1')?.textContent ?? Source.meta?.title ?? '');
  const head = el('header', undefined, 'head');
  head.append(title);
  const choices = new Map<string, HTMLInputElement[]>();
  for (const s of Source.settings ?? []) {
    const group = el('fieldset', undefined, 'scenario');
    group.append(el('legend', s.label));
    const segments = el('div', undefined, 'segments');
    const inputs = s.options.map((o) => {
      const label = el('label'),
        input = el('input');
      input.type = 'radio';
      input.name = s.id;
      input.value = o.value;
      input.addEventListener('change', () => {
        // Keep the current step by name, read when the new scenario actually arrives.
        if (input.checked) void load({ ...(wanted ?? values), [s.id]: o.value }, () => trace?.steps[selected]?.step, true);
      });
      label.append(input, el('span', o.label));
      segments.append(label);
      return input;
    });
    group.append(segments);
    head.append(group);
    choices.set(s.id, inputs);
  }

  // The player: the picture, what it says, and how to move on. Enlarge shows all three.
  const player = el('section', undefined, 'player');
  player.setAttribute('aria-label', t.player);
  const stage = el('div', undefined, 'stage');
  stage.setAttribute('role', 'img');
  stage.setAttribute('aria-label', title.textContent!);
  const poster = root.querySelector('svg');
  if (poster) stage.append(poster);
  stage.tabIndex = 0;
  // The step's heading as text on every width: where the reader is of how many, the step's
  // title and its line. On a narrow stage the heading the stage draws is too small to read,
  // and a close-up leaves it out.
  const lede = el('p', undefined, 'lede'),
    ledeKicker = el('span', undefined, 'kicker'),
    ledeTitle = el('strong'),
    ledeLine = el('span', undefined, 'line');
  lede.append(ledeKicker, ledeTitle, ledeLine);
  const replay = el('button', t.replayMotion, 'button motion-control');
  replay.type = 'button';
  replay.hidden = true;
  // Pause at a frame boundary. The first frame on resume re-anchors the wall clock.
  let pause: { wait: Promise<void>; resume: () => void } | undefined;
  const resume = () => { pause?.resume(); pause = undefined; };
  replay.addEventListener('click', () => {
    if (!started || scenarioLoad.kind !== 'ready') return;
    if (!isPlaying()) { revealStage(); void animate(true); return; }
    if (pause) resume();
    else {
      let release!: () => void;
      const wait = new Promise<void>(resolve => { release = resolve; });
      pause = { wait, resume: release };
    }
    replay.textContent = pause ? t.resumeMotion : t.pauseMotion;
  });
  const caption = el('p', undefined, 'caption');
  caption.setAttribute('aria-live', 'polite');
  // The resting picture in words, for readers who cannot see it or cannot read its labels:
  // a sentence or two as the stage's description, the full list under a disclosure. A
  // description must come from a hidden element, not a closed <details>, which computes empty.
  const summary = el('p'),
    described = el('details', undefined, 'described'),
    picture = el('div');
  summary.id = 'picture-summary';
  summary.hidden = true;
  const said = descriptionsLang(lang);
  if (said) summary.lang = picture.lang = said;
  described.append(el('summary', t.picture), picture);
  stage.setAttribute('aria-describedby', summary.id);
  // One stepper row straight under the picture: Prev and Next at the start, where the
  // reader's hand returns at every width, then the view tools behind a rule.
  const stepper = el('div', undefined, 'stepper');
  stepper.setAttribute('role', 'group');
  stepper.setAttribute('aria-label', t.controls);
  const prev = button(t.previous, 'previous'),
    next = button(t.nextLabel, 'next', { text: t.next, className: 'button primary' });
  next.append(next.querySelector('svg')!); // the arrow follows the word
  next.querySelector('span')!.dataset.other = t.startAgain; // reserves Start again's width (embed.css)
  const backToStory = button(t.backToStory, 'previous', {text: t.backToStory, className: 'button back'});
  backToStory.querySelector('span')!.dataset.short = t.backToStoryShort; // its visible word (embed.css)
  backToStory.title = t.backToStory; // the full words, as its name says them
  backToStory.hidden = true;
  let lastStory = 0;
  // At rest on the last step Next is Start again, and a scene with settings offers its next scenario
  // after it: the first setting's next option, keeping the others, from the first step.
  const firstSetting = Source.settings?.[0],
    tryScenario = el('button', undefined, 'button try');
  tryScenario.type = 'button';
  tryScenario.hidden = true;
  const nextOption = () => {
    const options = firstSetting!.options,
      i = options.findIndex((o) => o.value === values[firstSetting!.id]);
    return options[(i + 1) % options.length]!;
  };
  let face = 'next';
  /** Next's face: Next, or at the end Start again with Try beside it (labelled `tryLabel`). */
  function endControls(end: boolean, tryLabel = '') {
    if (face !== (end ? 'end' : 'next')) {
      face = end ? 'end' : 'next';
      next.setAttribute('aria-label', end ? t.startAgainLabel : t.nextLabel);
      // ArrowRight never starts again: at the end Next's tooltip is its name, with no key.
      if (end) {
        next.title = t.startAgainLabel;
        next.removeAttribute('aria-keyshortcuts');
      } else keyed(next, t.nextLabel, 'ArrowRight', '→');
      const word = next.querySelector('span')!;
      word.textContent = end ? t.startAgain : t.next;
      word.dataset.other = end ? t.next : t.startAgain;
      next.querySelector('svg')!.replaceWith(icon(end ? 'restart' : 'next'));
    }
    tryScenario.hidden = !end || !firstSetting;
    // On phones Try lives with the secondary tools after the explanation.
    stepper.classList.toggle('end', !tryScenario.hidden);
    if (tryScenario.textContent !== tryLabel) { tryScenario.textContent = tryLabel; tryScenario.title = tryLabel; }
  }
  /** At rest on the last step: the end of the explanation, not of a step still playing. */
  const atEnd = () => !!trace && !offset && !isPlaying() && adjacentStep(trace.steps, selected, 1) === selected;
  const tryLabel = () => (firstSetting ? t.tryScenario(nextOption().label) : '');
  const tools = el('div', undefined, 'tools');
  tools.setAttribute('role', 'group');
  tools.setAttribute('aria-label', t.viewTools);
  const zoomOut = button(t.zoomOut, 'zoomOut'),
    zoomIn = button(t.zoomIn, 'zoomIn'),
    wholePicture = button(t.wholePicture, 'fit'),
    copy = button(t.copy, 'link', { className: 'button icon share' }),
    enlarge = button(t.enlarge, 'enlarge');
  enlarge.setAttribute('aria-pressed', 'false');
  // Every control with a key says it, in its tooltip and to assistive technology. The arrows are
  // not mirrored on a right-to-left page: the root's handler does not mirror them.
  keyed(prev, t.previous, 'ArrowLeft', '←');
  keyed(next, t.nextLabel, 'ArrowRight', '→');
  keyed(zoomIn, t.zoomIn, '+');
  keyed(zoomOut, t.zoomOut, '-', '−');
  keyed(wholePicture, t.wholePicture, '0');
  // On a narrow stage, Whole picture shows the whole picture from then on; Close-up brings
  // back a close-up of each step.
  const closer = button(t.closeUp, 'closeUp');
  closer.hidden = true;
  tools.append(zoomOut, zoomIn, wholePicture, closer, copy, ...(document.fullscreenEnabled ? [enlarge] : []));
  // One navigation strip. Discrete stories have step buttons, timed ones have a slider.
  const bar = el('ol', undefined, 'step-bar');
  bar.setAttribute('aria-label', t.stepBar);
  const scrub = el('input', undefined, 'scrub');
  scrub.type = 'range';
  scrub.hidden = true;
  scrub.setAttribute('aria-label', t.scrub);
  stepper.append(prev, next, ...(firstSetting ? [tryScenario] : []), backToStory, bar, scrub, tools);
  const notice = el('p', undefined, 'notice');
  notice.setAttribute('role', 'status');
  // Keep navigation outside the picture so controls cannot cover its lettering.
  const frame = el('div', undefined, 'frame');
  // What the step changed of the state its author names for readers (meta.watch), under the
  // caption: plain text, read with the words. A scene that watches nothing has no such row.
  const watch = Source.meta?.watch,
    changes = watch ? el('p', undefined, 'changes') : undefined;
  if (changes) changes.hidden = true;
  /** Fill `row` with step `s`'s watched changes: the quiet label, then "Label: before → after" each. */
  const fillChanges = (row: HTMLElement, s: PlayerStep) => {
    const rows = s.watched ?? [], said = rows.map(c => watchText(t, c));
    row.hidden = !said.length;
    // Spaces between the items keep them apart for assistive technology; flex layout drops them.
    row.replaceChildren(...(said.length ? [el('span', watchHeading(t, rows)), ...said.flatMap((c) => [' ', el('span', c, 'change')])] : []));
  };
  // The scene's reader questions (meta.questions), asked after its last teaching step: each question
  // in view, its answer behind a disclosure, so the reader answers before looking.
  const questions = Source.meta?.questions?.length ? el('section', undefined, 'reader-questions') : undefined;
  if (questions) {
    const heading = el('h2', t.checkYourself);
    heading.id = 'check-yourself';
    questions.setAttribute('aria-labelledby', heading.id);
    const list = el('ol');
    for (const c of Source.meta!.questions!) {
      const item = el('li'), answer = el('details');
      answer.append(el('summary', t.showAnswer), el('p', c.answer));
      item.append(el('p', c.question, 'question'), answer);
      list.append(item);
    }
    questions.append(heading, el('p', t.questionsHint, 'hint'), list);
    questions.hidden = true;
  }
  // The step's words, under the controls, so a long caption never moves Next.
  const words = el('div', undefined, 'words');
  words.append(lede, caption, ...(changes ? [changes] : []), ...(questions ? [questions] : []), described);
  // Measure the tallest heading and title: the stage cap budgets them and the heading keeps their height.
  const ledeRuler = el('p', undefined, 'lede-ruler');
  ledeRuler.setAttribute('aria-hidden', 'true');
  // And the tallest caption, measured where the caption sits, so its rules and width apply: the
  // caption keeps that height, so nothing after it moves as captions change length.
  // Its own class, styled with .caption's text rules in embed.css, so `.caption` still names one element.
  const captionRuler = el('p', undefined, 'caption-ruler');
  captionRuler.setAttribute('aria-hidden', 'true');
  words.append(captionRuler);
  // The page's transcript holds every scenario; the player shows the current one, and its links move
  // the player. It is a closed row of the card, under the words (and the steps, on a narrow page).
  const transcript = root.querySelector<HTMLDetailsElement>('.transcript')!;
  transcript.open = false;
  const detailSteps = el('ol', undefined, 'steps supporting-steps');
  const detailDisclosure = el('details', undefined, 'supporting');
  detailDisclosure.append(el('summary', t.details), detailSteps);
  detailDisclosure.hidden = true;
  // The card's footer: who made it, at the start, and inside a frame (the loader's or any other)
  // a way out to this page, at the end. A footer inside a section is no landmark of its own.
  const foot = el('footer', undefined, 'foot'),
    mark = el('a', undefined, 'mark');
  mark.href = HOME;
  mark.target = '_blank';
  mark.rel = 'noopener';
  mark.setAttribute('aria-label', t.madeWith);
  mark.append(icon('mark'), 'Rayner');
  // One quiet, permanent line on how to move, between the mark and the way out: keys on a fine
  // pointer, taps on a coarse one. Nothing is stored, so it never needs dismissing. On a step with
  // more than one view on a narrow stage it says how Next view differs from Next instead
  // (drawOverview sets `touring`), and Next view names it as its description.
  let touring = false;
  const hint = el('span', undefined, 'hint'),
    coarse = matchMedia('(pointer: coarse)'),
    sayHint = () => {
      const text = touring ? t.viewHelp : trace && isDetail(selected) ? t.backToStory : coarse.matches ? t.hintTouch : t.hintKeys;
      if (hint.textContent !== text) hint.textContent = text;
      hint.classList.toggle('view-help', touring);
    };
  hint.id = 'view-help';
  sayHint();
  coarse.addEventListener('change', sayHint);
  foot.append(mark, hint);
  const wayOut = el('a', t.open, 'open');
  wayOut.target = '_blank';
  wayOut.rel = 'noopener';
  wayOut.append(icon('open'));
  if (window.parent !== window) foot.append(wayOut);
  // One card: its header (the title and the scenarios), the picture mounted under it, the stepper
  // row, the words, the rows that open under them, then the footer.
  player.append(head, frame, stepper, replay, words, notice, transcript, foot, summary, ledeRuler);
  // A frame the loader sizes to its content has no viewport height to fit: the card takes
  // the page's width, and the host page scrolls (embed.css, --player-reserve).
  const sizedToContent = window.parent !== window && params.has(PAGE_QUERY.parentOrigin);
  if (sizedToContent) {
    root.style.setProperty('--player-reserve', '0px');
    // The frame's height follows the content, so a narrow stage's height must not follow the frame's.
    root.style.setProperty('--stage-narrow-max', '100000px');
  }
  // The header's height depends on how the title wraps in the reader's fonts, so the stage's cap
  // takes the measured header rather than a guess: a title that wraps to two lines makes the stage
  // smaller, not the step heading fall off the screen. Written in the next frame, outside
  // ResizeObserver delivery, as reserve() is.
  // The header's height and the card's width depend on each other: a smaller cap narrows the card,
  // which can wrap the title again. Measure until the height holds (at most four passes), so the
  // stage has its final size before anything is drawn on it.
  const measureHead = () => {
    for (let pass = 0; pass < 4; pass++) {
      const height = `${Math.ceil(head.getBoundingClientRect().height)}px`;
      if (root.style.getPropertyValue('--head-h') === height) return;
      root.style.setProperty('--head-h', height);
    }
  };
  new ResizeObserver(() => requestAnimationFrame(measureHead)).observe(head);
  // A window resize changes the card's width first; measuring in the resize event, before layout is
  // observed, lets the stage change size once rather than twice.
  addEventListener('resize', measureHead);

  const steps = el('ol', undefined, 'steps');
  steps.setAttribute('aria-label', t.stepList);
  // The steps list is a rail: on a wide page a pane of the tile beside the card, under its
  // heading; on a narrow one a closed disclosure row in the card, under the words, where the step
  // bar already says where the reader is. One list, moved between the two, so it is in the page
  // at every width. The pane stretches to the tile's height; its body, not the pane, stays in view.
  const railBeside = el('aside', undefined, 'rail'),
    railBody = el('div', undefined, 'rail-body'),
    railHeading = el('h2', t.steps),
    railUnder = el('details', undefined, 'rail'),
    railSummary = el('summary');
  railHeading.id = 'rail-heading';
  railBeside.setAttribute('aria-labelledby', railHeading.id);
  railBody.append(railHeading);
  railBeside.append(railBody);
  railUnder.append(railSummary);
  // The tile: everything the page shows, on one surface inside one edge.
  const layout = el('div', undefined, 'layout tile');
  layout.append(player);
  // Secondary controls follow the explanation on phones; Next stays beside its step bar.
  const compactTools = matchMedia('(max-width:640px)');
  const placeTools = () => {
    const active = document.activeElement;
    const focused = active instanceof HTMLElement && (tools.contains(active) || active === tryScenario) ? active : undefined;
    if (compactTools.matches) {
      words.append(tools);
      if (firstSetting) tools.prepend(tryScenario);
    } else {
      stepper.append(tools);
      if (firstSetting) next.after(tryScenario);
    }
    focused?.focus({preventScroll:true});
  };
  compactTools.addEventListener('change', placeTools);
  placeTools();
  const wide = matchMedia('(min-width: 1100px)');
  const rootStyle = getComputedStyle(root);
  const floor = parseFloat(rootStyle.getPropertyValue('--player-floor')) || 0;
  const placeRail = () => {
    // A viewport query includes the scrollbar; the rail must fit the actual content box.
    const beside = wide.matches && (!floor || root.getBoundingClientRect().width - parseFloat(rootStyle.paddingLeft) - parseFloat(rootStyle.paddingRight) >= floor + 300);
    if (steps.parentElement === (beside ? railBody : railUnder)) return;
    const active = document.activeElement;
    const focused = active === railSummary
      ? detailSteps.querySelector<HTMLButtonElement>('[aria-current=step]') ?? steps.querySelector<HTMLButtonElement>('[aria-current=step]') ?? steps.querySelector<HTMLButtonElement>('button')
      : active instanceof HTMLElement && (steps.contains(active) || detailDisclosure.contains(active)) ? active : undefined;
    if (beside) {
      if (steps.parentElement !== railBody) railBody.append(steps, detailDisclosure);
      railUnder.remove();
      // Appended after the card, never by moving the card, which would end full screen.
      if (railBeside.parentElement !== layout) layout.append(railBeside);
    } else {
      if (steps.parentElement !== railUnder) railUnder.append(steps, detailDisclosure);
      railBeside.remove();
      if (railUnder.nextElementSibling !== transcript) transcript.before(railUnder);
      if (focused || detailSteps.querySelector('[aria-current=step]')) railUnder.open = true;
    }
    focused?.focus({preventScroll:true});
    keepInRail();
  };
  placeRail();
  transcript.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('section a'),
      step = a && new URLSearchParams(a.search).get(PAGE_QUERY.step);
    if (!step) return;
    e.preventDefault();
    if (started && scenarioLoad.kind === 'ready') void show(scenarioLoad.entry.trace.steps.findIndex((s) => s.step === step));
  });
  root.replaceChildren(layout);
  // Measured now, before the first step is shown, so the stage has its final size when the first
  // close-up is worked out; the observer above follows later changes.
  measureHead();

  // A map beside the picture while a narrow stage is zoomed:
  // where the view is, and where the step changed. Pressing it moves to the step's next
  // close-up, so the reader can see every change in turn without hunting for it.
  const overview = el('button', undefined, 'overview'),
    map = el('span', undefined, 'map'),
    view = el('span', undefined, 'view');
  overview.type = 'button';
  overview.hidden = true;
  overview.append(map);
  frame.append(stage);
  // Optional score audio (app/embed-audio.ts) puts its panel straight under the picture it plays,
  // so the score and its sound controls fit on a small phone together; the stepper row follows.
  const sound=audio?.(stage,frame);
  // Keep view navigation separate from step navigation: its own row, under the stepper row.
  const views = el('div', undefined, 'view-controls'),
    viewCount = el('span'),
    nextView = el('button', t.nextView, 'button');
  nextView.type = 'button';
  // How Next view differs from Next is said in the footer's hint (below), on the steps that have
  // more than one view: the footer is the card's last row, so its words can change from step to
  // step without moving anything, and the view row needs only its one line of controls.
  nextView.setAttribute('aria-describedby', 'view-help');
  viewCount.setAttribute('aria-live', 'polite');
  views.hidden = true;
  views.append(viewCount, nextView, overview);
  stepper.after(views);
  // A live step's controls (docs/MACHINES.md, "The player"): one button per event of the machine
  // the step last played, then Undo and Reset, and a polite line that says what each event did.
  // Beside the picture on wide pages, directly after its navigation on narrow pages, so the
  // reader can press an event and see its effect without first scrolling through the caption.
  const liveRow = el('div', undefined, 'live'),
    liveLede = el('p', undefined, 'live-lede'),
    liveEvents = el('div', undefined, 'live-events'),
    liveTools = el('div', undefined, 'live-tools'),
    undo = el('button', t.undo, 'button'),
    reset = el('button', t.reset, 'button'),
    liveSaid = el('p', undefined, 'live-said');
  liveRow.setAttribute('role', 'group');
  liveRow.setAttribute('aria-label', t.liveControls);
  liveLede.id = 'live-lede';
  liveRow.setAttribute('aria-describedby', liveLede.id);
  undo.type = reset.type = 'button';
  reset.setAttribute('aria-label', t.resetLabel);
  reset.title = t.resetLabel;
  liveSaid.setAttribute('role', 'status');
  liveSaid.setAttribute('aria-live', 'polite');
  liveTools.append(undo, reset);
  liveRow.append(liveLede, liveEvents, liveTools, liveSaid);
  liveRow.hidden = true;
  (changes ?? caption).after(liveRow);
  // A step's prediction (meta.predict, explain/script.ts): on the asking step one button per option,
  // so the reader commits before the answer, and on the revealing step what they chose and the
  // answer. The choice is kept for this page load, by scenario and step. Moving on never waits for
  // a choice. Where it sits is placeLive's: beside the picture on a wide page, at the top of the rail,
  // else under the caption (and its changes).
  const predictRow = el('section', undefined, 'predict'),
    predictReveal = el('div', undefined, 'predict-reveal'),
    predictAsk = el('div', undefined, 'predict-ask'),
    predictPrompt = el('p', undefined, 'predict-prompt'),
    predictOptions = el('div', undefined, 'predict-options'),
    predictSaid = el('p', undefined, 'predict-said');
  predictPrompt.id = 'predict-prompt';
  predictOptions.setAttribute('role', 'group');
  predictOptions.setAttribute('aria-labelledby', predictPrompt.id);
  predictSaid.setAttribute('role', 'status');
  predictReveal.setAttribute('role', 'status');
  predictAsk.append(predictPrompt, predictOptions, predictSaid);
  predictRow.append(predictReveal, predictAsk);
  predictRow.hidden = true;
  (changes ?? caption).after(predictRow);
  // On a wide page the steps list is a rail beside the picture (placeRail), and the live row joins
  // it, at its top: the reader presses an event and watches the picture change without scrolling,
  // which under the caption at 1280 × 800 put the buttons below the fold. On a narrow page the
  // events follow the picture's navigation; predictions still follow the caption's question.
  const placeLive = () => {
    const beside = steps.parentElement === railBody;
    if (liveRow.parentElement === (beside ? railBody : player) && predictRow.parentElement === (beside ? railBody : words)) return;
    const active = document.activeElement,
      focused = liveRow.contains(active) || predictRow.contains(active) ? (active as HTMLElement) : undefined;
    if (beside) railBody.prepend(predictRow, liveRow);
    else {
      views.after(liveRow);
      (changes ?? caption).after(predictRow);
    }
    focused?.focus({preventScroll:true});
  };
  placeLive();
  // One listener and one observer place both panes, the rail first: the live row follows it.
  const placePanes = () => {
    placeRail();
    placeLive();
  };
  wide.addEventListener('change', placePanes);
  if (floor) new ResizeObserver(() => requestAnimationFrame(placePanes)).observe(root);
  const narrow = () => stage.clientWidth > 0 && stage.clientWidth < NARROW_PX;
  // A narrow stage draws its pictures without the stage's heading (ReaderSink), so pictures
  // kept from the other width are stale when the stage crosses NARROW_PX (a phone turning):
  // drop them and redraw the resting picture in place. That is not a new step: no step event,
  // no host message, no history. A step playing finishes as drawn and rests anew.
  let drawnNarrow: boolean | undefined;
  function redrawIfNarrowChanged() {
    const now = narrow();
    if (stage.clientWidth <= 0 || now === drawnNarrow) return;
    const first = drawnNarrow === undefined;
    drawnNarrow = now;
    if (first) return;
    pictures.clear();
    if (scenarioLoad.kind === 'ready' && !isPlaying()) void redrawResting(scenarioLoad.entry, selected);
  }
  function redrawResting(at: Entry, index: number) {
    const step = at.trace.steps[index]!,
      scope = playback.scope,
      container = el('div');
    // In the scope it draws for: a step, scenario or playback change that aborts it mid-draw ends the
    // redraw quietly, rather than rejecting a promise no one holds (the sink refuses to draw once
    // aborted; issue #96's property found it with a resize across NARROW_PX and a scenario switch).
    return scope.run(function* () {
      yield* wait(restingPicture(at, step, live.kind === 'live' && live.now.step === step ? live.now : null, sentLog(), container, scope));
      // Superseded while drawing: a step, scenario or playback change owns the stage now.
      if (playback.scope !== scope || scenarioLoad.kind !== 'ready' || scenarioLoad.entry !== at || selected !== index) return;
      stage.replaceChildren(...container.childNodes);
      zoom.apply();
    });
  }
  const revealStage = () => {
    if (!narrow()) return;
    const box = stage.getBoundingClientRect();
    if (box.top < 0 || box.bottom > innerHeight) stage.scrollIntoView({block: 'nearest'});
  };
  let shownLayout: StepLayout | undefined,
    scenarioLayouts: Map<string, StepLayout> | undefined,
    tourSize = '',
    // The close-ups of the step on show, where it opened first; `stop` is the one last visited.
    tour: Zoom[] = [],
    scenarioTours = false,
    stop = 0;
  // What the narrow stage's height was last worked out for: the scenario's layouts and the stage's width.
  let aspectFor: { layouts: Map<string, StepLayout>; w: number } | undefined;
  function refreshTour() {
    // The scenario's narrow height first (embed.css), so its close-ups are planned at the height it
    // settles at: one height for the whole scenario, so stepping never moves the page.
    const width = stageSize(stage)[0];
    if (scenarioLayouts && width > 0 && (aspectFor?.layouts !== scenarioLayouts || aspectFor.w !== width)) {
      aspectFor = { layouts: scenarioLayouts, w: width };
      stage.style.setProperty('--stage-narrow-aspect', String(narrowAspect(scenarioLayouts.values(), width, zoom.max)));
    }
    const [w, h] = stageSize(stage), key = `${w} ${h}`;
    if (!scenarioLayouts || w <= 0 || h <= 0 || key === tourSize) return;
    const prior=tour[stop], [oldW,oldH]=tourSize.split(' ').map(Number);
    const at=(value:number,before:number,ratio:number)=>Math.abs(value-before)<.01||Math.abs(value-before*ratio)<.01;
    const framedOpening=window.parent!==window&&narrow()&&follow&&prior&&Math.abs(zoom.k-prior.k)<1e-6&&
      at(zoom.x,prior.x,w/oldW!)&&at(zoom.y,prior.y,h/oldH!);
    tourSize = key;
    tour = closeUps(shownLayout, w, h, zoom.max);
    stop = Math.min(stop, tour.length - 1);
    // Whether any step of this case tours: then a single-view step keeps the row's place.
    scenarioTours = [...scenarioLayouts.values()].some((layout) => layout === shownLayout ? tour.length > 1 : closeUps(layout, w, h, zoom.max).length > 1);
    // A raw iframe can start 150 px tall, then grow and lose its scrollbar. Reapply its
    // opening at the final geometry. Preserve standalone resizing and a reader's manual view.
    if (framedOpening && tour[stop]) zoom.to(tour[stop]!, false);
  }
  // An authored opening can be the whole frame while its later detail stops
  // zoom in. Whole picture opts out of that tour; manually zooming out from a
  // detail stop also returns to the whole frame until the tour is resumed.
  const showingWhole = () => zoom.k <= 1 && !(follow && tour[stop]?.k === 1);
  // The map's part spans for the step's layout at the stage's size: a zoom or a pan moves only the view.
  let spans: { layout: StepLayout | undefined; size: string } | undefined;
  function drawOverview() {
    // A stage that turns narrow (a window narrowed, a phone turned) tours the step: work out the
    // scenario's layouts if a wide stage never needed them.
    if (narrow() && !scenarioLayouts && scenarioLoad.kind === 'ready') adoptLayouts(scenarioLoad.entry);
    refreshTour();
    const [w, h] = stageSize(stage),
      on = narrow() && zoom.k > 1;
    stage.classList.toggle('narrow', narrow());
    player.classList.toggle('narrow', narrow());
    redrawIfNarrowChanged();
    const multiple = tour.length > 1;
    // A reserved row also keeps the next close-up's slot (embed.css), so Next view never slides.
    const reserved = narrow() && (multiple || scenarioTours);
    overview.hidden = !on || !multiple;
    // Next is above this row. A single-view step needs no controls; it keeps the row's place,
    // hidden, when another step of the scenario tours, so stepping between them moves nothing.
    const activeTour = narrow() && multiple;
    views.hidden = !reserved;
    views.style.visibility = activeTour ? '' : 'hidden';
    // A row kept in place for another step's tour still says how many views this step has, so the
    // reader sees a labelled row rather than an unexplained gap; its count is not announced there.
    viewCount.style.visibility = reserved && !activeTour ? 'visible' : '';
    viewCount.toggleAttribute('aria-hidden', reserved && !activeTour);
    if (touring !== activeTour) {
      touring = activeTour;
      sayHint();
    }
    nextView.disabled = tour.length < 2;
    const count = !multiple || !showingWhole() ? t.viewCount(stop + 1, Math.max(1, tour.length)) : t.wholePicture;
    if (viewCount.textContent !== count) viewCount.textContent = count;
    if (!on) return;
    overview.disabled = tour.length < 2;
    const label = t.nextCloseUp(((stop + 1) % Math.max(1, tour.length)) + 1, Math.max(1, tour.length));
    overview.setAttribute('aria-label', label);
    overview.title = label;
    const pc = (v: number) => `${(v * 100).toFixed(3)}%`;
    const place = (node: HTMLElement, left: number, top: number, width: number, height: number) =>
      Object.assign(node.style, { left: pc(left), top: pc(top), width: pc(width), height: pc(height) });
    place(view, -zoom.x / (zoom.k * w), -zoom.y / (zoom.k * h), 1 / zoom.k, 1 / zoom.k);
    const size = `${w} ${h}`;
    if (!spans || spans.layout !== shownLayout || spans.size !== size) {
      spans = { layout: shownLayout, size };
      const { s, ox, oy } = stageScale(w, h);
      const parts = (shownLayout?.parts ?? []).map((b) => {
        const part = el('span', undefined, 'part');
        place(part, (ox + (b[0] - STAGE_BOX[0]) * s) / w, (oy + (STAGE_BOX[3] - b[3]) * s) / h, ((b[2] - b[0]) * s) / w, ((b[3] - b[1]) * s) / h);
        return part;
      });
      map.replaceChildren(...parts, view);
    }
  }
  overview.onclick = nextView.onclick = () => {
    // The stage may have changed size since the close-ups were last worked out (the header settles
    // a frame after a resize), so work them out for the stage as it is now.
    refreshTour();
    if (tour.length < 2) return;
    revealStage();
    if (showingWhole()) { closer.click(); return; }
    stop = (stop + 1) % tour.length;
    zoom.to(tour[stop]!, true);
  };
  // The reader's zoom narrows the viewBox over the author's camera (app/embed-zoom.ts), so the
  // drawing stays crisp, the layout never moves, a camera move keeps playing under a zoom, and
  // Whole picture is the author's own frame. Close-ups are reader zooms over that frame too.
  const reader = new ReaderView(stage),
    readerView = (author: string) => reader.view(author);
  /**
   * A sink's options for a scenario: its paper as the SVG's background. A narrow stage is taller
   * than the picture, so the whole picture, and a close-up near its top or bottom edge, shows
   * past the frame; that margin should read as more paper, not as the engine's dark default.
   */
  const sinkOptions = (at: Entry, realtime: boolean) => ({
    realtime,
    ...(isHex(at.paper) ? { background: at.paper } : {}),
  });
  const zoom = new StageZoom(
    stage,
    () => {
      zoomOut.disabled = zoom.k <= 1;
      zoomIn.disabled = zoom.k >= zoom.max;
      // Unseen until zoomed, but it keeps its place, so a step that opens on a close-up
      // does not wrap the controls onto a second row and push the page down.
      wholePicture.style.visibility = zoom.k <= 1 ? 'hidden' : '';
      closer.hidden = follow || !narrow();
      drawOverview();
    },
    reader.paint,
  );
  for (const [control, factor] of [[zoomIn, 1.6], [zoomOut, 1 / 1.6]] as const) {
    control.onclick = () => { revealStage(); zoom.zoomAt(factor, undefined, undefined, true); };
  }
  /** The whole picture; on a narrow stage, for the steps that follow too. */
  const whole = (glide: boolean) => {
    if (narrow()) follow = false;
    zoom.reset(glide);
  };
  wholePicture.onclick = () => whole(true);
  closer.onclick = async () => {
    if (scenarioLoad.kind !== 'ready') return;
    const scope = playback.scope, at = scenarioLoad.entry;
    return scope.run(function* () {
      follow = true;
      const target = yield* wait(framing(currentStep(), scope, at));
      if (target) zoom.to(target, true);
      else zoom.apply();
      // The button that was pressed hides; focus moves to the stage it changed.
      stage.focus();
    });
  };
  reportHeight(root);

  /** This step and scenario as a URL, with the events the reader sent (`log`), written as `sent=push,pop` (commas and colons kept). */
  function urlFor(withoutParent = false, log = sentLog()): URL {
    const url = new URL(location.href);
    for (const [key, value] of Object.entries(values)) url.searchParams.set(key, value);
    url.searchParams.set(PAGE_QUERY.step, currentStep().step);
    url.searchParams.delete(SENT);
    url.searchParams.delete(PAGE_QUERY.frame);
    url.searchParams.delete(PAGE_QUERY.move);
    if (offset) url.searchParams.set(currentStep().meta.raynerMoveCount ? PAGE_QUERY.move : PAGE_QUERY.frame, String(offset));
    if (withoutParent) url.searchParams.delete(PAGE_QUERY.parentOrigin);
    if (log.length) url.search = `${url.search ? `${url.search}&` : '?'}${SENT}=${encodeLog(log)}`;
    return url;
  }
  function link(push: boolean, log = sentLog()) {
    const url = urlFor(false, log);
    if (!push && url.href === location.href && wayOut.href === urlFor(true).href) return;
    // Re-showing the step already in the address bar adds no history entry Back would have to skip.
    (push && url.href !== location.href ? history.pushState : history.replaceState).call(history, null, '', url);
    wayOut.href = urlFor(true).href;
  }
  const mainIndices = () => storyIndices(trace.steps);
  const firstMain = () => mainIndices()[0] ?? 0;
  const isDetail = (index: number) => offPath(trace.steps, index);
  // One clock across the main story. Omit caption holds and heading changes.
  // A still takes one move, or a second of track alongside timed steps.
  let offset = 0;
  function intervals(indices: number[]) {
    let end = 0;
    const still = indices.some(i => trace.steps[i]!.meta.timed) ? trace.fps : 1;
    const parts = indices.map((index, i) => {
      const step = trace.steps[index]!;
      const frames = step.meta.timed === true && typeof step.meta.motionFrames === 'number' ? step.meta.motionFrames : 0;
      const moves = typeof step.meta.raynerMoveCount === 'number' ? step.meta.raynerMoveCount : 0;
      const size = frames || moves;
      const start = i || !size ? end : -1;
      end = start + (size || (i ? still : 0));
      return { index, start, end, size, moves, first: (step.holdFrame ?? step.frame1) - frames };
    });
    return parts.some(p => p.size) && parts.at(-1)?.end ? parts : [];
  }
  let story: ReturnType<typeof intervals> = [], path = story;
  // A detail can have its own frames or moves. Keep them off the main clock.
  function select(index: number) {
    selected = index;
    const detail = isDetail(index);
    path = detail ? intervals([index]) : story;
    const max = String(path.at(-1)?.end ?? 0);
    if (scrub.max !== max) scrub.max = max;
  }
  function position(frame?: number) {
    const part = path.find(p => p.index === selected);
    if (!part) return;
    const value = frame === undefined ? offset || part.size : Math.max(0, Math.min(part.size, part.moves ? frame : frame - part.first));
    scrub.valueAsNumber = part.size ? part.start + value : part.end;
    const progress = part.size ? ' · ' + Math.round(100 * value / part.size) + '%' : '';
    scrub.setAttribute('aria-valuetext', part.moves && value < part.size ? t.moveOf(value, part.moves) : (offset ? t.betweenStops : stepWords(currentStep()).title) + progress);
  }
  // Native keyboard increments would otherwise get stuck inside a still
  // whenever the thumb snaps to its stop.
  scrub.onkeydown = e => {
    const part = path.find(p => p.index === selected);
    if (!part || part.size || !part.end || !['ArrowLeft', 'ArrowDown', 'PageDown'].includes(e.key)) return;
    e.preventDefault();
    void show(adjacentStep(trace.steps, selected, -1), false);
  };
  scrub.oninput = () => {
    if (!started || scenarioLoad.kind !== 'ready') return;
    const value = scrub.valueAsNumber;
    const part = path.find(p => value <= p.end);
    if (!part) return;
    if (!part.size && part.index === selected && !isPlaying()) { position(); return; }
    void show(part.index, false, [], value - part.start);
  };
  // Commit a drag once. Updating history at pointer frequency can cause
  // browsers to discard even the final address.
  scrub.onchange = () => { if (scenarioLoad.kind === 'ready') link(false); };
  function chrome() {
    const step = currentStep(),
      words = offset ? {
        title: typeof step.meta.raynerMoveCount === 'number' ? t.moveOf(offset, step.meta.raynerMoveCount) : t.betweenStops,
        line: '', caption: '',
      } : stepWords(step);
    replay.hidden = step.meta?.timed !== true || reduced();
    replay.textContent = isPlaying() ? pause ? t.resumeMotion : t.pauseMotion : offset ? t.resumeMotion : t.replayMotion;
    caption.textContent = words.caption;
    fillLede(ledeKicker, ledeTitle, ledeLine, selected, words);
    if (changes) fillChanges(changes, offset ? { ...step, watched: [] } : step);
    prev.disabled = adjacentStep(trace.steps, selected, -1) === selected;
    backToStory.hidden = !isDetail(selected);
    bar.hidden = isDetail(selected) || path.length > 0;
    scrub.hidden = !path.length;
    scrub.setAttribute('aria-label', isDetail(selected) ? `${t.details} · ${t.scrub}` : t.scrub);
    position(isPlaying() && !offset ? 0 : undefined);
    sayHint();
    if (isDetail(selected)) {
      detailDisclosure.open = true;
      if (railUnder.isConnected) railUnder.open = true;
    }
    else lastStory = selected;
    endControls(atEnd(), atEnd() ? tryLabel() : '');
    if (questions) questions.hidden = !!offset || selected !== mainIndices().at(-1);
    drawPredict();
    if (!offset) reached.add(step.step);
    nameSteps();
    // Done, current, to do, in the rail and on the step bar. Only the current segment is a Tab
    // stop, full at rest and empty as its step starts.
    for (const list of [steps, detailSteps, bar]) for (const b of list.querySelectorAll<HTMLButtonElement>('button')) {
      const i = Number(b.dataset.index);
      const state = i < selected ? 'done' : i === selected ? 'current' : 'todo';
      b.dataset.state = state;
      b.setAttribute('aria-current',state === 'current' ? 'step' : 'false');
      if(list===bar) {
        b.tabIndex=state === 'current' ? 0 : -1;
        if(state === 'current') b.style.setProperty('--progress',isPlaying() ? '0' : '1');
        else b.style.removeProperty('--progress');
      }
    }
    keepInRail();
    stage.setAttribute('aria-label', t.stageLabel(title.textContent!, words.title, words.line));
    // Busy while a step plays: the resting picture, and its description, are still to come.
    if (isPlaying()) stage.setAttribute('aria-busy', 'true');
    else stage.removeAttribute('aria-busy');
    describePicture(offset ? { ...step, derived: undefined } : step);
  }
  /** The reader's predictions this page load, by scenario and asking step: the option's index. */
  const predicted = new Map<string, number>(),
    predictionsFor = new WeakMap<PlayerTrace, Prediction[]>();
  const predictKey = (p: Prediction) => JSON.stringify([shownScenario, p.step]);
  /** The scenario's predictions that can work; check fails the rest, and the player leaves them out. */
  const predictions = () => {
    let found = predictionsFor.get(trace);
    if (!found) predictionsFor.set(trace, (found = predictionsOf(trace.steps).predictions));
    return found;
  };
  // Hold the two latest distinct visits to each reveal. The same named step may
  // ask several questions. Compare like with like, and only one changed setting.
  type Seen = { settings: Settings; answer: string; prompt: string; href: string };
  const seen = new Map<string, Seen[]>();
  function comparison(p: Prediction) {
    if (!choices.size) return;
    const key = JSON.stringify([p.step, p.reveal]);
    const now = { settings: values, answer: p.options[p.answer]!,
      prompt: p.prompt ?? stepWords(trace.steps[p.at]!).title, href: urlFor(false, []).href };
    const prior = seen.get(key)?.find(x => x.settings !== values && canonicalJson(x.settings) !== canonicalJson(values));
    seen.set(key, prior ? [now, prior] : [now]);
    if (!prior) return;
    const changed = Source.settings!.filter(s => prior.settings[s.id] !== values[s.id]);
    if (changed.length !== 1) return;
    const setting = changed[0]!;
    const option = setting.options.find(o => o.value === prior.settings[setting.id])!;
    return { href: prior.href, label: t.compareResult(setting.label, option.label,
      prior.prompt === now.prompt ? '' : prior.prompt, prior.answer) };
  }
  /** Text set only when it changes, so a status line is not announced again for the same words. */
  const say = (node: HTMLElement, text: string) => { if (node.textContent !== text) node.textContent = text; };
  /** The prediction row for the step on show: the answers it reveals, then the prediction it asks. */
  let predictAsked = '';
  function drawPredict() {
    const all = offset ? [] : predictions(),
      asks = all.find((p) => p.at === selected),
      reveals = all.filter((p) => p.revealAt === selected);
    predictRow.hidden = !asks && !reveals.length;
    const revealed = reveals.map((p) => {
      const chosen = predicted.get(predictKey(p)), choice = chosen === undefined ? undefined : p.options[chosen];
      return { p, previous: comparison(p), text: t.predictRevealed(choice, p.options[p.answer]!), outcome: chosen === undefined ? 'none' : chosen === p.answer ? 'right' : 'wrong' };
    });
    const said = JSON.stringify(revealed.map(({ p, text, previous }) => [p.prompt, text, previous]));
    if (said !== predictReveal.dataset.said) {
      predictReveal.dataset.said = said;
      predictReveal.replaceChildren(...revealed.map(({ p, text, outcome, previous }) => {
        const line = el('p');
        line.dataset.outcome = outcome;
        if (p.prompt) line.append(el('strong', p.prompt), ' ');
        line.append(el('span', text));
        if (previous) {
          const link = el('a', previous.label, 'compare-result');
          link.href = previous.href;
          line.append(link);
        }
        return line;
      }));
    }
    predictAsk.hidden = !asks;
    if (!asks) {
      predictAsked = '';
      predictOptions.replaceChildren();
      return;
    }
    const key = predictKey(asks), chosen = predicted.get(key);
    // Buttons are kept while the same prediction is on show, so focus stays on the one pressed.
    if (predictAsked !== key) {
      predictAsked = key;
      say(predictPrompt, asks.prompt ?? t.predictHeading);
      predictOptions.replaceChildren(...asks.options.map((option, i) => {
        const b = el('button', option, 'button option');
        b.type = 'button';
        b.dataset.option = String(i);
        b.addEventListener('click', () => {
          if (!interactive()) return;
          predicted.set(key, i);
          drawPredict();
          document.dispatchEvent(new CustomEvent('rayner:predict', { detail: { step: asks.step, choice: option, settings: values } }));
        });
        return b;
      }));
    }
    for (const b of predictOptions.querySelectorAll<HTMLButtonElement>('button')) b.setAttribute('aria-pressed', String(Number(b.dataset.option) === chosen));
    say(predictSaid, chosen === undefined ? t.predictHint : t.predictChosen(asks.options[chosen]!, asks.revealAt === adjacentStep(trace.steps, asks.at, 1)));
  }
  /** The resting picture in words: the step's, or what the scene shows after the reader's events (`derived`). */
  let describedDerived: unknown;
  function describePicture(step: PlayerStep, derived?: SceneStateLike) {
    const said = describedDerived = derived ?? step.derived;
    summary.textContent = pictureSummary(said);
    picture.innerHTML = pictureHtml(said);
    described.hidden = !picture.innerHTML;
  }
  // The steps the reader has reached, by name, across scenarios. The rail and the step bar name a
  // teaching step only once it is reached (or an earlier step's later one is), so a later title
  // such as "Answer: …" cannot give away a prediction; meta.player.outline names them all.
  const reached = new Set<string>(),
    outline = Source.meta?.player?.outline === true;
  function nameSteps() {
    let furthest = offset ? selected - 1 : selected;
    trace.steps.forEach((s, i) => { if (reached.has(s.step) && i > furthest) furthest = i; });
    const main = mainIndices();
    for (const b of steps.querySelectorAll<HTMLButtonElement>('button')) {
      const i = Number(b.dataset.index), shown = outline || i <= furthest;
      if (b.dataset.shown === String(shown)) continue;
      b.dataset.shown = String(shown);
      const words = stepWords(trace.steps[i]!), title = b.querySelector<HTMLElement>('.title')!, line = b.querySelector<HTMLElement>('.line');
      title.textContent = shown ? words.title : t.notYet(main.indexOf(i) + 1);
      b.classList.toggle('unseen', !shown);
      if (line) line.hidden = !shown;
    }
    main.forEach((i, ordinal) => {
      const b = bar.querySelector<HTMLButtonElement>(`button[data-index="${i}"]`);
      if (!b) return;
      const shown = outline || i <= furthest, label = stepWords(trace.steps[i]!).title;
      b.title = shown ? label : t.notYet(ordinal + 1);
      b.setAttribute('aria-label', shown ? t.stepOf(ordinal + 1, main.length, label) : t.stepOf(ordinal + 1, main.length));
    });
  }
  /** Beside the card, scroll the rail, never the page, so the current step is in view in it. */
  function keepInRail() {
    const item = steps.querySelector<HTMLElement>('[aria-current=step]');
    if (!item || !railBeside.isConnected || railBody.scrollHeight <= railBody.clientHeight) return;
    // A step's own controls at the rail's top (a live row, a prediction) stay in view before its name does:
    // scrolled to the current step, the last step's buttons would be out of sight.
    if ([liveRow, predictRow].some((row) => !row.hidden && row.parentElement === railBody)) {
      railBody.scrollTop = 0;
      return;
    }
    // The sticky rail body is the item's offset parent, so these are in its scrolled content.
    const top = item.offsetTop,
      bottom = top + item.offsetHeight;
    if (top < railBody.scrollTop) railBody.scrollTop = top;
    else if (bottom > railBody.scrollTop + railBody.clientHeight) railBody.scrollTop = bottom - railBody.clientHeight;
  }
  let shownScenario = '',
    reservedFor = '',
    measuredFor = '';
  /** The lede's words for step `i`: its number of the total, its title, then its line when it has one. */
  function fillLede(kicker: HTMLElement, strong: HTMLElement, span: HTMLElement, i: number, words: { title: string; line: string }) {
    const ordinal = mainIndices().indexOf(i);
    kicker.textContent = isDetail(i) ? t.details : t.stepOf(ordinal + 1, mainIndices().length);
    strong.textContent = words.title;
    span.textContent = words.line;
    span.hidden = !words.line;
  }
  // The tallest heading sets the stage cap and the heading's reserved height; the tallest caption the caption's.
  // Recheck when the cap changes the card width, which can wrap the heading again.
  function reserve() {
    // A re-measure starts from the layout a fresh link starts with, then settles from there as a fresh
    // link does. The header's and the tallest heading's heights cap the stage (embed.css), the cap sets
    // the card's width, and the width sets how they wrap, so settling from the layout before (another
    // scenario's, or another width's) can reach a different size that also holds (issue #96). From
    // the same start, the size is a function of the scenario and the page's size alone.
    // Only a new scenario or page size starts again; the passes that settle a layout (here, and when
    // the card's resize brings reserve back) continue from where the last one left it.
    // In a frame the loader sizes to its content, the frame's height follows the layout rather than
    // bounding it, so only its width is a cause; a height in the key would restart every re-measure.
    const cause = `${innerWidth} ${sizedToContent ? '' : innerHeight} ${shownScenario}`;
    if (scenarioLoad.kind === 'ready' && caption.clientWidth && cause !== measuredFor) {
      measuredFor = cause;
      for (const property of ['--head-h', '--lede-h', '--lede-title-h', '--caption-h', '--stepper-h']) root.style.removeProperty(property);
      measureHead();
    }
    for (let pass = 0; pass < 3; pass++) {
      if (!reserveOnce()) break;
      const width = lede.clientWidth;
      measureHead();
      if (lede.clientWidth === width) break;
    }
    // The heights written here cap a narrow stage (embed.css). The stage may have been fitted, and
    // its close-ups planned, at a size it held only while they were stale: a stage that turned
    // narrow under the heights measured at the wide width, then shrank back here within the same
    // frame, so its ResizeObserver never reports the size it settles at.
    zoom.refit();
  }
  function reserveOnce(): boolean {
    player.classList.toggle('narrow', narrow());
    if (scenarioLoad.kind !== 'ready' || !caption.clientWidth) return false;
    // Measured over both paths, so moving between the explanation and its details resizes nothing.
    const key = reserveKey();
    if (key === reservedFor) return false;
    reservedFor = key;
    ledeRuler.style.width = `${lede.clientWidth}px`;
    const kicker = el('span', undefined, 'kicker'),
      strong = el('strong'),
      span = el('span', undefined, 'line');
    ledeRuler.replaceChildren(kicker, strong, span);
    captionRuler.style.width = `${caption.clientWidth}px`;
    let tallest = 0,
      tallestTitle = 0,
      tallestCaption = 0;
    for (const [i, step] of trace.steps.entries()) {
      const shown = stepWords(step);
      fillLede(kicker, strong, span, i, shown);
      tallest = Math.max(tallest, ledeRuler.getBoundingClientRect().height);
      tallestTitle = Math.max(tallestTitle, strong.getBoundingClientRect().height);
      captionRuler.textContent = shown.caption;
      tallestCaption = Math.max(tallestCaption, captionRuler.getBoundingClientRect().height);
    }
    ledeRuler.replaceChildren();
    captionRuler.textContent = '';
    root.style.setProperty('--caption-h', `${tallestCaption}px`);
    // The stage cap budgets the tallest heading, and the heading keeps that height (embed.css),
    // its title the tallest title's, so stepping never moves the line or the caption.
    root.style.setProperty('--lede-h', `${tallest}px`);
    root.style.setProperty('--lede-title-h', `${tallestTitle}px`);
    reserveStepper(trace.steps);
    return true;
  }
  /** What the reserved heights were measured for: the caption's and heading's widths, and the scenario. */
  const reserveKey = () => `${caption.clientWidth} ${lede.clientWidth} ${shownScenario}`;
  /** The stepper row at its widest: Start again, Try beside it when it is in the row, and Back when
   *  the scenario has details. When the tools do not fit beside that, they take their own line on every
   *  step; the row keeps that scenario's height, so no step wraps it differently or moves what follows. */
  function reserveStepper(steps: PlayerStep[]) {
    const saved = { face, tryHidden: tryScenario.hidden, tryText: tryScenario.textContent, backHidden: backToStory.hidden };
    endControls(true, tryLabel());
    tryScenario.hidden = tryScenario.parentElement !== stepper || !firstSetting;
    backToStory.hidden = !steps.some((_, i) => isDetail(i));
    stepper.removeAttribute('data-stacked');
    root.style.setProperty('--stepper-h', '0px');
    const row = next.offsetTop;
    const wraps = [...stepper.children].some((c) => c instanceof HTMLElement && !c.hidden && c.offsetTop >= row + next.offsetHeight);
    stepper.toggleAttribute('data-stacked', wraps); // an attribute, so the row's class still names it alone
    const height = stepper.getBoundingClientRect().height;
    endControls(saved.face === 'end', saved.tryText ?? '');
    tryScenario.hidden = saved.tryHidden;
    backToStory.hidden = saved.backHidden;
    root.style.setProperty('--stepper-h', `${height}px`);
  }
  // Measuring the heading changes the observed layout. Write in the next
  // frame, outside ResizeObserver delivery (WebKit otherwise reports a loop).
  new ResizeObserver(() => requestAnimationFrame(reserve)).observe(player);
  /**
   * The close-up a step opens on: on a narrow stage while close-ups are on, the zoom that
   * frames what the step changed (app/embed-closeup.ts); otherwise null, and the zoom keeps
   * its place. A scenario the player ran has its layouts from that run; the shipped one works
   * them out the first time a narrow stage needs them. A wide stage has no tour, so it waits for
   * no layouts: it uses them when they are there, and turning narrow adopts them (drawOverview).
   */
  function framing(step: PlayerStep, scope: StateScope, at: Entry) {
    return scope.run(function* () {
      shownLayout = undefined;
      scenarioLayouts = undefined;
      tourSize = '';
      tour = [];
      scenarioTours = false;
      stop = 0;
      if (!at.laid && !narrow()) return null;
      const layouts = at.laid ?? (yield* wait(layoutsOf(at)));
      const layout = layouts.get(step.step);
      // A scenario or step shown while the layouts were worked out owns the overview now.
      scenarioLayouts = layouts;
      shownLayout = layout;
      refreshTour();
      return narrow() && follow ? tour[0]! : null;
    });
  }
  /** `at`'s close-up layouts: from its run, else one run of the scene to work them out, once. */
  const layoutsOf = (at: Entry) => (at.layouts ??= stepLayouts(at.Scene).then((layouts) => (at.laid = layouts)));
  /** Give the step on show its layout, now or once the scenario's layouts are worked out, unless the reader has moved on by then. */
  function adoptLayouts(at: Entry) {
    const adopt = (layouts: Map<string, StepLayout>) => {
      scenarioLayouts = layouts;
      shownLayout = layouts.get(currentStep().step);
      tourSize = '';
    };
    if (at.laid) return adopt(at.laid);
    const scope = playback.scope;
    void scope.run(function* () {
      const layouts = yield* wait(layoutsOf(at));
      if (scenarioLoad.kind !== 'ready' || scenarioLoad.entry !== at || scenarioLayouts) return;
      adopt(layouts);
      drawOverview();
    });
  }
  function* settle(step: PlayerStep, target: Zoom | null, at: Entry, scope: StateScope) {
    sound?.set(offset ? undefined : step.meta.audio);
    if (target) zoom.to(target);
    else zoom.apply();
    root.classList.remove('loading');
    yield* wait(Promise.resolve(document.dispatchEvent(new CustomEvent(STEP_TYPE, { detail: { step: step.step, settings: values } }))));
    toHost({ step: step.step, index: selected, total: stepCount(), settings: { ...values } });
    if (!offset && !drag?.active) primeNext(at);
  }
  /**
   * Show step `index` at rest. `log` is a link's events for the step's machine: the longest prefix
   * the machine takes is replayed onto the resting picture, and a notice says where the rest
   * stopped, as an unknown step falls back to the first. Any other show starts with no events.
   */
  async function show(index: number, push = true, log: readonly string[] = [], frame = 0) {
    if (scenarioLoad.kind !== 'ready') return;
    if (push) revealStage();
    const at=scenarioLoad.entry;
    const scope = new StateScope();
    leaveStep({ kind: 'resting', scope });
    return scope.run(function* () {
      select(Math.max(0, Math.min(stepCount() - 1, index)));
      const part = path.find(p => p.index === selected);
      const lastOffset = offset;
      offset = !log.length && part && Number.isInteger(frame) && frame > 0 && frame < part.size ? frame : 0;
      const sameInterval = !!(offset && !part?.moves && lastOffset && interval?.step === currentStep() && !push);
      if (sameInterval) position();
      else {
        explored({ kind: 'leave' });
        drawLive();
        chrome();
        reserve();
      }
      if (push || (!drag?.active && !scrub.matches(':active'))) link(push, log);
      const step = currentStep();
      const container = el('div');
      let now: LiveNow | null = null,
        kept: readonly string[] = [];
      // A link's events are checked against the machine before anything is drawn; with none, the
      // step's own picture is drawn while the machine's starting point is worked out.
      if (log.length) {
        now = yield* wait(liveAt(at, step));
        const accepted = now ? acceptedLogEnd(now.live.machine, now.base.state, log) : undefined;
        kept = accepted?.kept ?? [];
        // Live now, so the run that draws the kept events is held at their picture.
        if (now) {
          explored({ kind: 'link', now, log: kept });
          liveStateCache = { now, log: sentLog(), state: accepted!.state };
        }
        const problem = !now ? t.notLive : accepted!.stopped ? t.sentFallback(accepted!.stopped.event, reasonText(accepted!.stopped)) : '';
        if (problem) notice.textContent = [notice.textContent, problem].filter(Boolean).join(' ');
        if (kept.length !== log.length) link(false);
      }
      const [derived, target, found] = yield* wait(Promise.all([
        restingPicture(at, step, now, kept, container, scope),
        sameInterval ? null : framing(step, scope, at),
        log.length || offset ? Promise.resolve(now) : liveAt(at, step),
      ]));
      if (found && !log.length) explored({ kind: 'link', now: found, log: [] });
      drawLive();
      if (found) liveRow.dataset.drawn = encodeLog(kept);
      if (derived) {
        describePicture(step, derived);
        if (offset) caption.textContent = summary.textContent;
        if (offset) scrub.setAttribute('aria-valuetext', scrub.getAttribute('aria-valuetext') + ' · ' + summary.textContent);
      }
      if (changes && !offset) fillChanges(changes, { ...step, watched: pictures.get(pictureKey(at, step, kept))?.watched ?? step.watched });
      // Reduced motion: no animation, but the old picture fades out over the new one, so the change is still seen.
      // The poster belongs to the default step. Never lay it over a direct link.
      const old = started && !offset && !drag?.active && reduced() ? stage.querySelector('svg') : null;
      old?.classList.add('leaving');
      old?.addEventListener('animationend', () => old.remove());
      stage.replaceChildren(...container.childNodes, ...(old ? [old] : []));
      // On a phone the picture is shown whole while the reader explores.
      if (kept.length && narrow()) zoom.reset();
      if (sameInterval) { root.classList.remove('loading'); zoom.apply(); }
      else yield* settle(step, kept.length && narrow() ? null : target ?? null, at, scope);
    });
  }
  /**
   * The machine live at `step` and where its log starts, or null: a step with no machine, or one no
   * event moves. Worked out once per step, by running the scene to it: the machine is that run's.
   */
  function liveAt(at: Entry, step: PlayerStep): Promise<LiveNow | null> {
    const place = at.live.get(step.step);
    if (place === undefined) return Promise.resolve(null);
    let found = at.bases.get(step.step);
    if (!found) {
      found = liveBase(at.Scene, step.step, place).then(
        ({ machine, base }) => (base ? { step, live: { ...place, machine }, base } : null),
        (error: unknown) => {
          console.error(error);
          return null;
        },
      );
      at.bases.set(step.step, found);
    }
    return found;
  }
  let interval: { step: PlayerStep; sample: ReturnType<typeof prepareInterval> } | undefined;
  /**
   * `step`'s resting picture with `log` sent to its machine, drawn into `container` (the most recent
   * `KEPT_PICTURES` are kept, so Back and a repeated log draw nothing). With no log it is the step's own picture,
   * drawn as it always was; with one, the scene run to that picture and the log played on it, every
   * frame skipped. Resolves to what the scene then shows, for the picture's description.
   */
  function restingPicture(at: Entry, step: PlayerStep, now: LiveNow | null, log: readonly string[], container: HTMLElement, scope: StateScope): Promise<SceneStateLike | undefined> {
    if (offset) {
      const frame = offset;
      const sample = async () => {
        if (step.meta.raynerMoveCount) return afterMoves(at.Scene, step.step, frame);
        if (interval?.step !== step) interval = { step, sample: prepareInterval(at.Scene, step.step) };
        const draw = await interval.sample;
        scope.signal.throwIfAborted();
        return draw(frame);
      };
      return sample().then(async scene => {
        scope.signal.throwIfAborted();
        // The heading belongs to the destination. Even on a wide screen it
        // can give away a result that has not yet happened in this picture.
        await new ReaderSink(container, sinkOptions(at, false), readerView, scope.signal, () => true).frame(scene, 0);
        return playerDerived(scene.derivedJson());
      });
    }
    const key = pictureKey(at, step, log),
      kept = pictures.get(key);
    if (kept) {
      container.append(...clones(kept.nodes));
      return Promise.resolve(kept.derived);
    }
    const sink = new ReaderSink(container, sinkOptions(at, false), readerView, scope.signal, narrow);
    const drawn = log.length && now
      ? liveRun(at, now, log, { sink }, scope).then(run => ({ derived: playerDerived(run.derived), watched: run.watched }))
      : renderFrame(at.Scene, step.frame1, sink).then(() => ({} as { derived?: SceneStateLike; watched?: WatchReading[] }));
    return drawn.then(observed => {
      pictures.set(key, { nodes: clones(container.childNodes), ...observed });
      return observed.derived;
    });
  }
  /**
   * `log` at `now`'s step, drawn by `draw`. The exploration holds the run at the picture of the
   * reader's last log (runLive with `keep`), so a press that extends it by one event plays only
   * that event instead of running the scene to the step again. Any other log (Undo, Reset, a
   * link, a press while a press still plays) runs afresh, and the exploration holds that run in
   * its place, unless `scope` was aborted meanwhile: the reader has moved on, and a newer run may
   * be held already, so the stale one is closed instead.
   */
  function liveRun(at: Entry, now: LiveNow, log: readonly string[], draw: LiveDraw, scope: StateScope): Promise<LiveRun> {
    const s = live.kind === 'live' && live.now === now ? live.session : null;
    if (s && s.open && !s.busy && log.length === s.log.length + 1 && s.log.every((e, i) => e === log[i]))
      return s.send(log.at(-1)!, draw);
    return runLive(at.Scene, now.step.step, now.live, log, { ...draw, from: now.base.from, keep: true }).then((run) => {
      if (run.session) {
        if (scope.signal.aborted) run.session.close();
        else explored({ kind: 'held', now, session: run.session });
      }
      return run;
    });
  }
  /** Why an event is not sent: the story's bound, the model's reason, or that it is not possible here. */
  const reasonText = (o: { kind: string; reason: string | null }) =>
    o.kind === 'beyond' ? t.storyStops(o.reason!) : o.reason ?? t.notPossible;
  /** The state the reader's events have reached at `now`'s step. */
  const liveState = (now: LiveNow) => {
    const log = sentLog();
    if (!liveStateCache || liveStateCache.now !== now || liveStateCache.log !== log)
      liveStateCache = { now, log, state: acceptedLogEnd(now.live.machine, now.base.state, log).state };
    return liveStateCache.state;
  };
  /**
   * The live row for the step on show: one button per event, in the machine's order, each as
   * `outcome` says from the state reached. An event that goes somewhere is a plain button; one the
   * model refuses, or one past where the story stops, stays focusable (aria-disabled) and says why
   * in its description, on hover and on focus. Buttons are kept by event, so focus stays put.
   */
  function drawLive() {
    const now = live.kind === 'live' ? live.now : null;
    liveRow.hidden = !now;
    if (!now) {
      liveEvents.replaceChildren();
      liveSaid.textContent = '';
      delete liveRow.dataset.drawn;
      return;
    }
    liveLede.textContent = now.base.from === 'start' ? t.liveFromStart : t.liveFromRest;
    const kept = new Map([...liveEvents.querySelectorAll<HTMLButtonElement>('button')].map((b) => [b.dataset.event!, b] as const));
    const focused = document.activeElement;
    const controls = outcomes(now.live.machine, liveState(now)).map((o, i) => {
      let b = kept.get(o.event);
      if (!b) {
        b = el('button', undefined, 'button event');
        b.type = 'button';
        b.dataset.event = o.event;
        // The description belongs to the button but should not inherit its dimming.
        el('div', undefined, 'live-choice').append(b, el('span', undefined, 'reason'));
        const event = o.event;
        b.addEventListener('click', () => void sendEvent(event));
      }
      b.dataset.outcome = o.kind;
      const why = b.nextElementSibling!, reason = o.kind === 'next' ? '' : reasonText(o);
      why.id = `live-reason-${i}`;
      why.textContent = reason;
      b.textContent = o.label;
      b.setAttribute('aria-label', o.label);
      if (reason) {
        b.setAttribute('aria-disabled', 'true');
        b.setAttribute('aria-describedby', why.id);
      } else {
        b.removeAttribute('aria-disabled');
        b.removeAttribute('aria-describedby');
      }
      kept.delete(o.event);
      return b.parentElement!;
    });
    // Keep unchanged children attached: even reinserting the same button drops native focus.
    // Reconcile order only when needed, and restore focus if an actual move detached its button.
    for (const [i, control] of controls.entries())
      if (liveEvents.children[i] !== control) liveEvents.insertBefore(control, liveEvents.children[i] ?? null);
    for (const button of kept.values()) button.parentElement!.remove();
    if (focused instanceof HTMLButtonElement && liveEvents.contains(focused) && document.activeElement !== focused) focused.focus();
    keepInRail();
    // With nothing sent there is nothing to undo or reset; focus on them moves to the first event.
    const none = !sentLog().length;
    if (none && (document.activeElement === undo || document.activeElement === reset)) liveEvents.querySelector('button')?.focus();
    undo.disabled = reset.disabled = none;
  }
  /** Send `event` from the state the reader's events reached: refused, it only says why; otherwise it joins the log and plays. */
  async function sendEvent(event: string) {
    if (scenarioLoad.kind !== 'ready' || live.kind !== 'live') return;
    const now = live.now,
      machine = now.live.machine,
      o = machine.outcome(liveState(now), event), label = eventLabel(machine, event);
    if (!('next' in o)) {
      const reason = 'beyond' in o ? { kind: 'beyond', reason: o.beyond } : { kind: 'refused', reason: o.refused };
      liveSaid.textContent = t.refusedSaid(label, reasonText(reason));
      return;
    }
    changeLog({ kind: 'send', event }, o.next);
    return drawLog(now, !reduced(), label);
  }
  // Undo and Reset during an animated finish: the change drops the run still playing (explore),
  // drawLog() aborts the finish's scope, so its sink draws nothing more and its picture is not kept,
  // and the log's own picture is drawn at once.
  undo.onclick = () => {
    if (live.kind !== 'live' || !live.log.length) return;
    const now = live.now;
    changeLog({ kind: 'undo' });
    void drawLog(now, false, t.undo);
  };
  reset.onclick = () => {
    if (live.kind !== 'live' || !live.log.length) return;
    const now = live.now;
    changeLog({ kind: 'reset' });
    void drawLog(now, false);
  };
  /** The reader changed the log: a history entry for it, and the live row as it now stands. */
  function changeLog(action: ExploreAction<LiveNow>, state?: object) {
    explored(action);
    // sendEvent already validated this event against the current endpoint. Undo, Reset and links
    // invalidate the endpoint and replay their accepted prefix instead. Animation reuse is separate.
    if (state && live.kind === 'live') liveStateCache = { now: live.now, log: live.log, state };
    link(true);
    drawLive();
  }
  /**
   * Draw the picture the reader's log finishes on. Animated, the scene runs to the step's picture
   * with every earlier event skipped, and the last one plays in real time from the picture before
   * it, so a press during a play finishes that one at once and plays the next. Otherwise (reduced motion,
   * Undo, Reset) the end picture is drawn at once. Then the picture's words and the live line say
   * what happened: `what` (the event, or Undo) and the picture it finishes on; Reset says so.
   */
  function drawLog(now: LiveNow, animated: boolean, what?: string) {
    if (scenarioLoad.kind !== 'ready') return;
    const at = scenarioLoad.entry, step = now.step, log = [...sentLog()];
    const scope = new StateScope();
    leaveStep({ kind: 'resting', scope });
    stage.setAttribute('aria-busy', 'true');
    // On a phone the picture is shown whole while the reader explores.
    if (narrow() && zoom.k > 1) zoom.reset();
    return scope.run(function* () {
      const container = el('div');
      let derived: SceneStateLike | undefined;
      if (animated && log.length) {
        const sink = new ReaderSink(container, sinkOptions(at, true), readerView, scope.signal, narrow);
        const run = yield* wait(liveRun(at, now, log, {
          animate: sink,
          // A finish cut short (Undo, Reset, another press) never puts its picture on the stage.
          onStart: () => {
            if (scope.signal.aborted) return;
            stage.replaceChildren(...container.childNodes);
            zoom.apply();
          },
        }, scope));
        derived = playerDerived(run.derived);
        pictures.set(pictureKey(at, step, log), { nodes: clones(stage.querySelectorAll(':scope>svg')), derived, watched: run.watched });
      } else {
        derived = yield* wait(restingPicture(at, step, now, log, container, scope));
        const old = reduced() ? stage.querySelector('svg') : null;
        old?.classList.add('leaving');
        old?.addEventListener('animationend', () => old.remove());
        stage.replaceChildren(...container.childNodes, ...(old ? [old] : []));
        zoom.apply();
      }
      stage.removeAttribute('aria-busy');
      const before = describedDerived;
      describePicture(step, derived);
      if (changes) fillChanges(changes, { ...step, watched: pictures.get(pictureKey(at, step, log))?.watched ?? step.watched });
      // What the event changed of the picture, or the whole picture when no description changed.
      const change = pictureChange(describedDerived, before);
      liveSaid.textContent = what === undefined ? t.resetSaid : t.sentSaid(what, change ? `${change}.` : summary.textContent ?? '');
      liveRow.dataset.drawn = encodeLog(log);
      document.dispatchEvent(new CustomEvent('rayner:sent', { detail: { step: step.step, sent: log, settings: values } }));
      primeNext(at);
    });
  }
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Forward the way the author wrote it: play the step, then rest on its last frame. */
  async function advance() {
    if (scenarioLoad.kind !== 'ready') return;
    if (offset) return show(selected);
    const target = adjacentStep(trace.steps, selected, 1);
    if (target === selected) return;
    revealStage();
    // A source run cannot animate across omitted reference steps without flashing them.
    if (reduced() || target !== selected + 1) return show(target);
    offset = 0;
    select(target);
    explored({ kind: 'leave' });
    drawLive();
    link(true);
    await animate(true);
  }
  /**
   * The current segment's fill while its step plays: the share of the step's motion the scene
   * has played, written at most once per animation frame, and only while that step is still
   * the one playing (a rest, a jump or Next mid-motion writes its own value in chrome()).
   */
  function fill(index: number, value: number) {
    playback.scope.frame(() => {
      if (isPlaying() && index === selected) bar.querySelector<HTMLButtonElement>(`button[data-index="${index}"]`)?.style.setProperty('--progress', String(Math.round(Math.min(1, Math.max(0, Number.isFinite(value) ? value : 1)) * 1000) / 1000));
    });
  }
  const clones = (nodes: Iterable<Node>) => Array.from(nodes, n => n.cloneNode(true));
  type Go = { scope: StateScope; target: Zoom | null };
  type Run = { at: Entry; index: () => number; release: (go: Go | null) => void; follow: () => boolean; cancel: () => void; done: Promise<boolean> };
  type Playback =
    | { kind: 'resting' | 'cancelled'; scope: StateScope }
    | { kind: 'primed' | 'playing' | 'following'; scope: StateScope; run: Run };
  let playback: Playback = { kind: 'cancelled', scope: new StateScope() };
  const isPlaying = () => playback.kind === 'playing' || playback.kind === 'following';
  function leaveStep(next: Playback) {
    const previous = playback;
    previous.scope.abort();
    resume();
    if ('run' in previous && (!('run' in next) || previous.run !== next.run)) previous.run.cancel();
    sound?.stop();
    playback = next;
  }
  /**
   * Run the scene to a step's first frame and wait there. Released, it plays the step until
   * the hold, then runs on undrawn to the step's resting frame (the one a link to it shows)
   * and draws that; `done` says whether it got there. The step's frames are found by number:
   * the first drawn is `frame0`, the picture the step starts from, at dt 0, and every frame
   * before it is skipped.
   */
  function prepare(at: Entry, first: number, resumeFrame?: number): Run {
    let run!: Run;
    /** Where the run is headed: a step, its times, and a fresh drawing of it. */
    const aimAt = (index: number) => {
      const step = at.trace.steps[index]!,
        container = el('div'), scope = new StateScope(),
        sink = new ReaderSink(container, sinkOptions(at, true), readerView, scope.signal, narrow);
      return {
        index, scope, sink,
        frame0: index === first && resumeFrame !== undefined ? resumeFrame : step.frame0,
        // Stop when the picture stops: the reader sets the pace instead of waiting through the caption-reading hold.
        still: step.holdFrame ?? step.frame1,
        frame1: step.frame1,
        container,
        /** Frames drawn so far: the first is drawn at dt 0, as the picture the step starts from. */
        drawn: 0,
      };
    };
    let aim = aimAt(first), release!: Run['release'];
    const gate = () => new Promise<Go | null>(r => { release = r; });
    let ready = gate();
    let finish!: (rested: boolean) => void;
    const result = new Promise<boolean>(r => { finish = r; });
    const cancel = () => {
      aim.scope.abort(new StopScene());
      release(null);
      ready = Promise.resolve(null);
      finish(false);
    };
    const attach = (go: Go, resting = false) => {
      const attached = stage.contains(aim.sink.svg);
      if (resting || !attached) stage.replaceChildren(...aim.container.childNodes);
      zoom.apply();
      if (!attached && go.target) go.scope.frame(() => zoom.to(go.target!, true));
    };
    const runner = new at.Scene({
      // Frames before the step it is headed for are skipped, by the scene's own clock; follow() moves it on.
      get skipUntil(): number { return aim.frame0 / runner.fps; },
      async stepBegin() {
        aim.scope.signal.throwIfAborted();
        if (playback.kind === 'primed') await new Promise(r => setTimeout(r));
      },
      async frame(scene, dt) {
        aim.scope.signal.throwIfAborted();
        if (scene.frameCount < aim.frame0) return;
        if (dt === 0 && scene.mobjects.length === 0) return;
        const go = await ready;
        if (!go) throw new StopScene();
        return go.scope.run(function* () {
          if (scene.frameCount > aim.still) {
            if (scene.frameCount < aim.frame1) return;
            yield* wait(new ReaderSink(aim.container, sinkOptions(at, false), readerView, go.scope.signal, narrow).frame(scene, 0));
            attach(go, true);
            finish(true);
            throw new StopScene();
          }
          const held = pause;
          if (held) yield* wait(held.wait);
          yield* wait(aim.sink.frame(scene, aim.drawn++ && !held ? dt : 0));
          attach(go);
          playback = {kind:'playing', scope:go.scope, run};
          if (currentStep().meta.raynerMoveCount) {
            // Events are recorded at takeoff. The next move means the
            // previous one has landed. Resting chrome supplies the last one.
            const startedMoves = scene.currentStep?.evidence?.filter(e => e.kind === 'event').length ?? 0;
            position(Math.max(0, startedMoves - 1));
          } else position(scene.frameCount);
          fill(aim.index, (scene.frameCount - aim.frame0) / (aim.still - aim.frame0));
        });
      },
    });
    const done = runner.run().then(() => { finish(false); return result; });
    const follow = () => {
      if (playback.kind !== 'playing' || !stage.contains(aim.sink.svg) || aim.index + 1 >= at.trace.steps.length) return false;
      aim = aimAt(aim.index + 1);
      ready = gate();
      return true;
    };
    run = {
      at, index: () => aim.index,
      release: g => {
        if (g) {
          const scope = aim.scope;
          g.scope.signal.addEventListener('abort', () => scope.abort(new StopScene()), { once: true });
          if (g.scope.signal.aborted) scope.abort(new StopScene());
        }
        release(g);
      },
      follow, cancel, done,
    };
    return run;
  }

  /** Once the reader is on a step, run the scene to the next one, so Next starts at once. */
  function primeNext(at: Entry) {
    const index = adjacentStep(at.trace.steps, selected, 1), scope = playback.scope;
    if (index === selected || index >= at.trace.steps.length || reduced()) return;
    void scope.run(function* () {
      yield* wait(new Promise<void>(r => setTimeout(r)));
      const run = prepare(at, index);
      playback = { kind: 'primed', scope, run };
      run.done.catch(() => { }); // reported when used
    });
  }
  async function animate(force = false) {
    if (scenarioLoad.kind !== 'ready') return;
    if (isPlaying() && !force) return show(selected, false);
    if (reduced()) { notice.textContent = t.reducedMotion; return show(selected, false); }
    const at = scenarioLoad.entry, step = currentStep(), previous = playback;
    const available = 'run' in previous ? previous.run : undefined;
    const followed = available?.at === at && available.index() === selected - 1 && available.follow();
    const resumeFrame = offset ? path.find(p => p.index === selected)!.first + offset : undefined;
    const run = followed ? available! : previous.kind === 'primed' && available?.at === at && available.index() === selected ? available : prepare(at, selected, resumeFrame);
    const scope = new StateScope();
    leaveStep({ kind: followed ? 'following' : 'playing', scope, run });
    chrome();
    if (offset) { offset = 0; link(false); }
    return scope.run(function* () {
      const target = yield* wait(framing(step, scope, at));
      run.release({ scope, target: target ?? null });
      const rested = yield* wait(run.done);
      if (!rested) return show(selected, false);
      pictures.set(pictureKey(at, step, []), { nodes: clones(stage.querySelectorAll(':scope>svg')) });
      playback = { kind: 'resting', scope };
      chrome();
      const now = yield* wait(liveAt(at, step));
      if (now) explored({ kind: 'link', now, log: [] });
      drawLive();
      if (now) liveRow.dataset.drawn = '';
      yield* settle(step, null, at, scope);
    });
  }
  /**
   * A scenario's one run: its trace as the player reads it (`playerTrace`, the shape the shipped
   * scenario's has), the close-ups' layouts beside it (`layoutSink`), and from the
   * scene as the run leaves it, the stage's palette and paper and where its machines are live.
   */
  async function scenarioRun(key: string, Scene: ExplainerClass): Promise<Entry> {
    const { sink, layouts } = layoutSink();
    const { trace, scene } = await traceRun(feeding(Scene, sink));
    return { key, Scene, trace: playerTrace(trace, Source.meta?.watch, lang), palette: paletteOf(scene), paper: paperOf(scene), live: liveSteps(scene), bases: new Map(), layouts: Promise.resolve(layouts), laid: layouts };
  }
  /**
   * Show a scenario. Until its trace is ready the player keeps showing (and linking to) the
   * scenario it has, so navigation meanwhile stays consistent; a newer load supersedes this one.
   * `step` may be a function, captured before loading freezes child navigation. A scenario whose
   * run throws is not shown: the player keeps the scenario it had, says so, and moves on as before;
   * with none to keep, the load is `failed` and mountEmbed rejects.
   */
  async function load(request: Settings, step?: string | (() => string | undefined), push = false, log: readonly string[] = [], frame = 0, move = 0) {
    drag = undefined;
    if (scenarioLoad.kind === 'loading') scenarioLoad.scope.abort();
    const scope = new StateScope();
    const history: ScenarioHistory = typeof step === 'function' ? {kind:'keep-step',name:step()} :
      step ? {kind:'step',name:step} : {kind:'first'};
    scenarioLoad = { kind: 'loading', scope };
    leaveStep({ kind: 'cancelled', scope: playback.scope });
    return scope.run(function* () {
      root.classList.add('loading');
      let next: Settings,
        fallback = '';
      try {
        next = resolveSettings(Source, request);
      } catch (error) {
        next = resolveSettings(Source);
        fallback = t.fallback(settingsProblem(error));
      }
      wanted = next;
      for (const [id, inputs] of choices) for (const input of inputs) input.checked = input.value === next[id];
      const key = canonicalJson(next);
      let entry = cache.get(key);
      if (!entry) {
        try {
          entry = yield* wait(scenarioRun(key, withSettings(Bound, next)));
        } catch (error) {
          console.error(error);
          yield* keepShown(error);
          return;
        }
        cache.set(key, entry);
      }
      const name = history.kind === 'first' ? undefined : history.name;
      scenarioLoad = { kind: 'ready',entry };
      // Zoom keeps its place across steps, including Back and Forward within a scenario.
      const changed = !values || canonicalJson(values) !== key;
      values = next;
      wanted = undefined;
      trace = entry.trace;
      story = intervals(mainIndices());
      // Apply this scenario's validated cues, clearing any cue inherited from the previous scenario.
      for (const [property, value] of Object.entries(playerProperties(Source.meta?.player, entry.palette)))
        document.documentElement.style.setProperty(property, value);
      if (changed) {
        zoom.reset();
        lastStory = firstMain();
        detailDisclosure.open = false;
      }
      selected = name ? trace.steps.findIndex((s) => s.step === name) : firstMain();
      // A previous scenario's fallback must not describe the restored scenario; both of this one's show.
      const notices = fallback ? [fallback] : [];
      let events = name ? log : [];
      if (selected < 0) {
        selected = firstMain();
        notices.push(t.noStep(name!));
        events = [];
      }
      notice.textContent = notices.join(' ');
      // Each step's title and its line. The current step is marked by colour and a filled
      // number, not by weight, so no item changes size as the reader steps.
      const buttons = trace.steps.map((step, i) => {
        const li = el('li'), b = el('button'), words = stepWords(step);
        b.append(el('span', words.title, 'title'));
        if (words.line) b.append(el('span', words.line, 'line'));
        b.type = 'button'; b.dataset.step = step.step; b.dataset.index = String(i);
        b.addEventListener('click', () => void show(i)); li.append(b); return li;
      });
      steps.replaceChildren(...buttons.filter((_, i) => !isDetail(i)));
      detailSteps.replaceChildren(...buttons.filter((_, i) => isDetail(i)));
      detailDisclosure.hidden = !detailSteps.childElementCount;
      railSummary.textContent = t.allSteps(mainIndices().length);
      bar.style.setProperty('--segments', String(mainIndices().length)); // its least width (embed.css)
      bar.replaceChildren(...(story.length ? [] : mainIndices()).map((i, ordinal, all) => {
        const step = trace.steps[i]!, li = el('li'), b = el('button'), label = stepWords(step).title;
        b.type = 'button'; b.dataset.step = step.step; b.dataset.index = String(i); b.title = label;
        b.setAttribute('aria-label', t.stepOf(ordinal + 1, all.length, label));
        b.append(el('span', undefined, 'fill'));
        // Another segment jumps to its step; the current one rests a playing step immediately.
        b.addEventListener('click', () => void (i !== selected ? show(i) : isPlaying() && animate()));
        li.append(b); return li;
      }));
      const shown = stepQuery(values);
      for (const section of transcript.querySelectorAll<HTMLElement>('section')) section.hidden = section.dataset.scenario !== shown;
      shownScenario = shown;
      reserve();
      yield* wait(show(selected, push, events, name && !fallback && name === currentStep().step ? (currentStep().meta.raynerMoveCount ? move : frame) : 0));
    });
  }
  /** After a scenario failed to load: the scenario on show, its step and events redrawn at rest, else the `failed` load. */
  function* keepShown(error: unknown) {
    root.classList.remove('loading');
    wanted = undefined;
    const shown = values && cache.get(canonicalJson(values));
    if (!shown) {
      scenarioLoad = { kind: 'failed', error };
      return;
    }
    for (const [id, inputs] of choices) for (const input of inputs) input.checked = input.value === values[id];
    scenarioLoad = { kind: 'ready', entry: shown };
    notice.textContent = t.scenarioFailed;
    // The load cancelled any step playing: rest it, and the address says what is shown.
    yield* wait(show(selected, false, sentLog()));
  }
  for (const type of ['click', 'wheel', 'dblclick', 'pointerdown', 'pointermove']) root.addEventListener(type, event => {
    if (type === 'wheel' && !(event as WheelEvent).ctrlKey) return;
    if (!interactive() && (event.target as Element).closest('.stage,button')) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, {capture:true,passive:false});
  const previous = () => {
    if (scenarioLoad.kind !== 'ready') return;
    const target = adjacentStep(trace.steps, selected, -1);
    if (target !== selected) void show(target);
  };
  prev.onclick = previous;
  backToStory.onclick = () => void show(lastStory);
  // On the last step Next rests the step while it plays, and at rest starts again from step 1.
  next.onclick = () => {
    if (!offset && scenarioLoad.kind==='ready' && adjacentStep(trace.steps, selected, 1) === selected) void (isPlaying() ? animate() : show(firstMain()));
    else void advance();
  };
  tryScenario.onclick = () => {
    // The button goes once the new scenario shows its first step; Next keeps the focus.
    next.focus();
    void load({ ...values, [firstSetting!.id]: nextOption().value }, undefined, true);
  };
  // Keep native clicks and the roving Tab stop. Only capture after a
  // horizontal drag, so a tap still jumps and a vertical swipe can scroll.
  // Measure once: reaching the end can bring a scenario button into the row.
  let drag: { id: number; x: number; left: number; width: number; active: boolean } | undefined;
  bar.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0 || !interactive()) return;
    const { left, width } = bar.getBoundingClientRect();
    (e.target as Element).setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, left, width, active: false };
  };
  bar.onpointermove = e => {
    if (!drag || drag.id !== e.pointerId || !(e.buttons & 1) || !interactive()) return;
    if (!drag.active) {
      if (Math.abs(e.clientX - drag.x) < 4) return;
      bar.setPointerCapture(e.pointerId);
      drag.active = true;
    }
    const stops = mainIndices();
    const fraction = (e.clientX - drag.left) / drag.width;
    const at = Math.floor((getComputedStyle(bar).direction === 'rtl' ? 1 - fraction : fraction) * stops.length);
    const target = stops[Math.max(0, Math.min(stops.length - 1, at))]!;
    if (target !== selected || isPlaying()) void show(target, false);
  };
  const finishDrag = (e: PointerEvent) => {
    if (drag?.id !== e.pointerId) return;
    const moved = drag.active;
    drag = undefined;
    if (moved && scenarioLoad.kind === 'ready') {
      link(false);
      if (bar.contains(document.activeElement)) bar.querySelector<HTMLButtonElement>('[aria-current=step]')?.focus({ preventScroll: true });
    }
  };
  bar.onpointerup = bar.onpointercancel = finishDrag;
  bar.onlostpointercapture = e => { if (e.target === bar) finishDrag(e); };
  // Inside the step bar, arrows move a step and Home and End go to the ends; focus follows the
  // current segment (a roving Tab stop). The root's arrows skip buttons, so the bar has its own.
  bar.addEventListener('keydown', (e) => {
    if (!started || scenarioLoad.kind !== 'ready') return;
    const first = firstMain(), last = mainIndices().at(-1)!;
    const keys: Record<string, () => unknown> = {
      ArrowRight: () => last !== selected && show(adjacentStep(trace.steps, selected, 1)),
      ArrowLeft: previous,
      Home: () => selected !== first && show(first),
      End: () => selected !== last && show(last),
    };
    const action = keys[e.key];
    if (!action || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    void action();
    bar.querySelector<HTMLButtonElement>('[aria-current=step]')?.focus();
  });
  enlarge.onclick = async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else {
      await player.requestFullscreen();
      // Phones read a 16:9 stage best sideways; not every browser allows the lock.
      const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
      await orientation.lock?.('landscape').catch(() => {});
    }
  };
  document.addEventListener('fullscreenchange', () => {
    const on = document.fullscreenElement === player;
    setIcon(enlarge, on ? t.exitFullScreen : t.enlarge, on ? 'fit' : 'enlarge');
    enlarge.setAttribute('aria-pressed', String(on));
    zoom.apply();
  });
  // A page `site:export --origin` published names <origin><path>/<id>/ here: each step of the
  // default scenario with a path-safe name has a share page there, whose link preview is that step.
  const shared = document.querySelector<HTMLMetaElement>(`meta[name="${SHARE_META}"]`)?.content;
  const sharedSteps = document.querySelector<HTMLMetaElement>(`meta[name="${SHARE_STEPS_META}"]`)?.content.split(/\s+/);
  copy.onclick = async () => {
    if (scenarioLoad.kind !== 'ready') return;
    const url = urlFor(true);
    // A share page shows a step's own picture, so a link with the reader's events is the page's own.
    const step = currentStep().step,
      share = shared && !offset && !sentLog().length && shareable(step) && (!sharedSteps || sharedSteps.includes(step)) && canonicalJson(values) === canonicalJson(resolveSettings(Source)) ? shared + step : url.href;
    try {
      await navigator.clipboard.writeText(share);
      notice.textContent = t.copied;
    } catch {
      notice.textContent = share;
    }
  };
  const onKey = (e: KeyboardEvent) => {
    if (!started || scenarioLoad.kind !== 'ready') return;
    const tag = (e.target as HTMLElement).tagName;
    if (['SELECT', 'INPUT', 'TEXTAREA', 'BUTTON', 'A', 'SUMMARY'].includes(tag) || e.ctrlKey || e.metaKey) return;
    // Zoom keys act only on the focused stage, so they never take a key from the page; once
    // zoomed, the focused stage's arrows pan, a tenth of the stage at a time.
    const onStage = e.target === stage,
      pan = (dx: number, dy: number) => () => zoom.pan((dx * stageSize(stage)[0]) / 10, (dy * stageSize(stage)[1]) / 10);
    const keys: Record<string, () => void> =
      onStage && zoom.k > 1
        ? { ArrowLeft: pan(1, 0), ArrowRight: pan(-1, 0), ArrowUp: pan(0, 1), ArrowDown: pan(0, -1) }
        : {
            ArrowRight: () => void advance(),
            // Like the Previous button, which is disabled on the first step.
            ArrowLeft: previous,
          };
    if (onStage)
      Object.assign(keys, {
        '+': () => zoom.zoomAt(1.6),
        '=': () => zoom.zoomAt(1.6),
        '-': () => zoom.zoomAt(1 / 1.6),
        '0': () => whole(false),
      });
    const action = keys[e.key];
    if (!action) return;
    e.preventDefault();
    action();
  };
  root.addEventListener('keydown', onKey);
  // Before the reader clicks anything, keys go to the body, outside the tile: the arrows step from
  // the moment the page loads. In a frame the frame only receives keys once it has focus, so this
  // never takes a key from the host page.
  document.addEventListener('keydown', (e) => {
    if (e.target === document.body || e.target === document.documentElement) onKey(e);
  });
  // Focusable for the arrow keys once clicked, but not a Tab stop: its focus is not drawn.
  root.tabIndex = -1;
  const fromURL = () => {
    const q = new URLSearchParams(location.search);
    const request: Record<string, string> = {};
    for (const s of Source.settings ?? []) if (q.has(s.id)) request[s.id] = q.get(s.id)!;
    return { request, step: q.get(PAGE_QUERY.step) ?? undefined, sent: decodeLog(q.get(SENT)), frame: Number(q.get(PAGE_QUERY.frame)), move: Number(q.get(PAGE_QUERY.move)) };
  };
  // A host page drives the player through the loader (player-guidance G4): a step by name
  // and settings by id, validated as the URL's are (an undeclared id is ignored, as in a URL; an
  // unknown value falls back with the same notice). Given settings replace those of the scenario on
  // show; a request without a step keeps the step by name. It replaces the frame's history entry.
  const toHost = connectHost((request) => {
    const given: Record<string, string> = {};
    for (const s of Source.settings ?? []) if (request.settings && Object.hasOwn(request.settings, s.id)) given[s.id] = request.settings[s.id]!;
    void load({ ...(wanted ?? values), ...given }, request.step ?? (() => trace?.steps[selected]?.step), false);
  });
  window.addEventListener('popstate', () => {
    const q = fromURL();
    void load(q.request, q.step, false, q.sent, q.frame, q.move);
  });
  const q = fromURL();
  await load(q.request, q.step, false, q.sent, q.frame, q.move);
  started = true;
  // Read through its type: the loads above change it, which the narrowing from its first value does not see.
  const loaded = scenarioLoad as ScenarioLoad;
  if (loaded.kind === 'failed') throw loaded.error;
}
