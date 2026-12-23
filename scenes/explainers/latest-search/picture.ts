import { Group, Code, Rectangle, Line, Circle, Arrow, keyed, Transform, AnimationGroup, Succession, Cross } from '../../../src/index.ts';
import { rushInto } from '../../../extras/index.ts';
import { having } from '../../../explain/model.ts';
import type { Mobject, ScheduledAnimation } from '../../../src/index.ts';
import type { DrawContext, Choreography, Transition } from '../../../explain/drawing.ts';
import { TYPED, searchSchedule, raceLifetimes, racePage } from './model.ts';
import type { CompletionOrder, Lifetime, Query, PageSpan, RaceState, RaceEvent, SearchSnapshot } from './model.ts';
import { label, tile, emphasised } from '../../../explain/drawing.ts';
import type { StagedStep } from '../../../explain/index.ts';

const q = (query: Query | null) => (query ? `“${TYPED[query]}”` : 'nothing');
/** The guarded handler's check, as one line: the last line of the tickets step's code, set at the
 * same size, so it sits in the same place in every step that shows it. */
const CHECK = 'if (ticket === latest) publish(result)';
const CODE_SIZE = 0.58;

/**
 * The timeline's event clock: tick t sits at x(t); the last span runs on to the right edge. The run's four
 * events, two starts then two landings, sit evenly spaced in the order they happened, so a bar's length is
 * not a duration.
 */
const tickX = (t: number) => -3.2 + t * 2.4,
  RIGHT_EDGE = 6.8,
  ROW_LABEL_X = -7.1;
/** A search still running: its bar reaches this far past the last event. */
const RUNNING = 1.2;
/** Each search's row: A on top, B under it, whichever started. */
const ROW: Record<Query, number> = { A: 0, B: 1 };
export const barY = (query: Query) => 2.4 - ROW[query] * 1.2;
const TRACK_TOP = -0.75;
/** The page track for rule `i` (0: no guard; 1: guard on). */
export const trackY = (i: number) => TRACK_TOP - 0.95 - i * 1.25;
export { tickX };

/** One search's ticks; `land` is null while it runs. */
export interface Life { query: Query; start: number; land: number | null }
/** A page span, outlined in red when `stale`: published after a newer search started. */
export type Span = PageSpan & { stale: boolean };
export interface Track { name: string; page: readonly Span[]; key: string }

/**
 * Each search as a bar from the tick it starts to the tick its result lands (or, while it runs, a
 * little past the last event `now`), from the model's lifetimes; beneath them, one track per rule of
 * what the page shows between events, from the model's page spans. A dashed line drops from each
 * landing to the tracks, where the page changes or, under the guard, may not. Every part is keyed,
 * so a machine's transition can move each.
 */
export function timeline(s: DrawContext, lifetimes: readonly Life[], tracks: readonly Track[], now: number): Group {
  const rowLabel = (text: string, y: number, color = s.look.ink) => label(s, text, { color, size: 0.62 }).moveTo([ROW_LABEL_X, y], [-1, 0]);
  const parts: Mobject[] = [];
  for (const { query, start, land } of lifetimes) {
    const y = barY(query),
      color = query === 'B' ? s.look.emphasis : s.look.soft,
      a = tickX(start),
      b = land === null ? tickX(now) + RUNNING : tickX(land);
    parts.push(
      keyed(rowLabel(q(query), y), `timeline-search:${query}:label`),
      keyed(new Rectangle({ width: b - a, height: 0.6, fill: color, fillOpacity: 0.35, stroke: color, strokeWidth: 0.03 }).moveTo([(a + b) / 2, y]), `timeline-search:${query}:bar`),
    );
    if (land !== null) parts.push(keyed(new Circle({ radius: 0.18, fill: color, stroke: color }).moveTo([b, y]), `timeline-search:${query}:dot`));
  }
  const axisY = 0.1;
  parts.push(
    keyed(
      new Group(
        new Arrow([tickX(0), axisY], [RIGHT_EDGE, axisY], { stroke: s.look.soft, strokeWidth: 0.03, tipLength: 0.2, tipWidth: 0.16 }),
        label(s, 'events', { color: s.look.soft, size: 0.62 }).moveTo([RIGHT_EDGE, axisY - 0.4], [1, 0]),
      ),
      'timeline-axis',
    ),
  );
  // Share event numbers between the request bars, the page tracks and their spoken description.
  for (let tick = 0; tick <= now; tick++)
    parts.push(keyed(label(s, String(tick + 1), { at: [tickX(tick) - 0.3, axisY - 0.4], color: s.look.soft, size: 0.62 }), `event:${tick}`));
  const landings = lifetimes.flatMap((l) => (l.land === null ? [] : [l.land]));
  if (tracks.length) {
    for (const { query, land } of lifetimes) {
      if (land === null) continue;
      const x = tickX(land),
        d = new Line([x, barY(query) - 0.2], [x, trackY(tracks.length - 1) - 0.55], { stroke: s.look.soft, strokeWidth: 0.025 });
      d.style.dashArray = '0.12 0.1';
      parts.push(keyed(d, `timeline-drop:${query}`));
    }
    parts.push(keyed(rowLabel('Page shows', TRACK_TOP, s.look.soft), 'timeline-page-label'));
  }
  tracks.forEach(({ name, page, key }, i) => {
    const y = trackY(i);
    parts.push(keyed(rowLabel(name, y), `${key}:name`));
    page.forEach(({ from, to, shown, stale }, j) => {
      const a = tickX(from) + 0.04,
        b = (to === null ? RIGHT_EDGE : tickX(to)) - 0.04,
        // A landing inside the span changed nothing here; its dashed line crosses the span, so the words sit before it.
        inside = landings.filter((t) => t > from && (to === null || t < to)),
        end = inside.length ? tickX(Math.min(...inside)) - 0.04 : b;
      const text = label(s, shown ? q(shown) : 'nothing', { at: [(a + end) / 2, y], color: stale ? s.look.bad : shown ? s.look.ink : s.look.soft, size: 0.62 });
      if (shown && text.width() > end - a) throw new RangeError(`Use a shorter query for ${shown}. ${q(shown)} does not fit between replies.`);
      const span = new Group(
        new Rectangle({ width: b - a, height: 0.9, fill: s.look.paper, stroke: stale ? s.look.bad : s.look.soft, strokeWidth: stale ? 0.055 : 0.025 }).moveTo([(a + b) / 2, y]),
        text,
      );
      if (stale) emphasised(span, `${name}: stale ${shown}`);
      parts.push(keyed(span, `${key}:span:${j}`));
    });
  });
  return new Group(...parts);
}

/** The tracks a race shows: its own page, and under the guard the page the same events make without it. */
export function raceTracks(st: RaceState): Track[] {
  return st.guarded
    ? [
        { name: 'No guard', page: racePage({ guarded: false, log: st.log }), key: 'timeline-page-off' },
        { name: 'Guard on', page: racePage(st), key: 'timeline-page-on' },
      ]
    : [{ name: 'No guard', page: racePage(st), key: 'timeline-page-off' }];
}
/** The race's timeline, drawn from its state alone. */
export const raceTimeline = (s: DrawContext, st: RaceState) =>
  keyed(timeline(s, raceLifetimes(st), raceTracks(st), st.log.length - 1), 'reader-picture');
/** The timeline in words: each search's ticks, and what each page shows in turn. */
export function raceWords(st: RaceState): string {
  const lives = raceLifetimes(st);
  const searches = (['A', 'B'] as const).map((query) => {
    const l = lives.find((x) => x.query === query);
    return !l ? `${q(query)} is not typed yet` : l.land === null ? `${q(query)} started at event ${l.start + 1} and is still running` : `${q(query)} started at event ${l.start + 1} and landed at event ${l.land + 1}`;
  });
  const pages = raceTracks(st).map(({ name, page }) => `${name}: the page shows ${page.map(p =>
    `${q(p.shown)}${p.from ? ' from event ' + (p.from + 1) : ' initially'}${p.stale ? ' (outlined in red)' : ''}`).join(', then ')}`);
  return [...searches, ...pages].join('. ');
}

/** A step a machine plays: its words; its state and picture are the race's. */
type Illustration<T extends object> = Omit<StagedStep<T>, 'id'>;
interface RaceStep { title: string; line: string; caption: string; predict?: { options: string[]; answer: string } }
/** The opening race's state: the completion order and each search's lifetime. */
export type RaceIntro = { order: CompletionOrder; completion: Query[]; lifetimes: Lifetime[] };
/** The tickets step's state: each search's ticket, and the latest. */
export type Tickets = { tickets: Record<Query, number>; latest: number };
/** A decision's state: the result that lands, its ticket against the latest, and each rule's page after it. */
export type Decision = { query: Query; ticket: number; latest: number; accepted: boolean; off: SearchSnapshot; on: SearchSnapshot };
/** The scene's state at each step: a staged step's own, or the race a machine plays. */
export type LatestSearchState = RaceIntro | RaceState | Tickets | Decision;

/** The order setting as the reader sees it, so a caption names the other choice by its label. */
export const FIRST_REPLY = { setting: 'First reply', 'new-first': 'Newest search', 'old-first': 'Oldest search' } as const;

/**
 * The story: the race (staged), the unguarded race played by its machine, the ticket and the two
 * decisions (staged), and the guarded race played by its machine. `events` is the order the chosen
 * case plays: A starts, B starts, then the two landings in the completion order.
 */
export function story(order: CompletionOrder, answer: string): {
  race: Illustration<RaceIntro>; overwrite: RaceStep; numbering: Illustration<Tickets>;
  decisions: Illustration<Decision>[]; guard: RaceStep; events: RaceEvent[];
} {
  const { events, done, lifetimes, off, on } = searchSchedule(order);
  const final = off.at(-1)!, guarded = on.at(-1)!;
  const [first, last] = done;
  const [A, B] = lifetimes.map(life => life.start + 1);
  if (A === undefined || B === undefined) throw new Error('both searches must have started');
  const tickets = { A, B }, latest = B;
  // Pair the actual pages at each reply. A matching final page can hide a stale write.
  const replies = done.map((query, i): Decision => ({
    query, ticket: tickets[query], latest, off: off[i]!, on: on[i]!,
    accepted: on[i]!.writes.includes(query),
  }));
  const difference = replies.find(r => r.off.shown !== r.on.shown);
  if (!difference) throw new Error('The two rules must disagree on at least one reply');
  const staleWins = final.shown !== guarded.shown;
  const prediction = (reply: Decision) => ({ options: ['Published', 'Dropped'], answer: reply.accepted ? 'Published' : 'Dropped' });

  const decisions = replies.map((reply, i): Illustration<Decision> => {
    const { query, ticket, accepted, off: without, on: withGuard } = reply;
    const page = reply === difference
      ? `Without the guard you see ${q(without.shown)}. With it you see ${q(withGuard.shown)}${withGuard.shown ? '' : ' yet'}. Copy this step’s link to share the moment the pages differ.`
      : `Both rules now show ${q(without.shown)}.`;
    return {
      title: accepted
        ? `Ticket ${ticket} is current. Publish ${q(query)}.`
        : `Dropping ${q(query)} prevents a stale ${staleWins ? 'overwrite' : 'flash'}`,
      line:
        i === 0
          ? `Predict: ${q(last)} lands next with ticket ${tickets[last]}. Published or dropped?`
          : `Latest is still ${latest}: finishing a search does not change it.`,
      caption: `${q(query)} carries ticket ${ticket}. The latest search has ticket ${latest}. ${accepted ? 'They match, so the guard lets the result through.' : 'Those numbers differ, so the guard leaves the page alone.'} ${page}\n\n${i === 0 ? `One reply is still on the way. Finishing this search leaves the latest ticket at ${latest}.` : 'Both searches have finished. The ticket check let one result through.'}`,
      example: reply,
      // The next landing's fate under the guard, from its ticket; the next step answers it.
      ...(i === 0 ? { predict: prediction(replies[1]!) } : {}),
      draw: (st, s) =>
        new Group(
          tile(s, `${q(st.query)}: ticket ${st.ticket}`, { key: 'arrival', at: [-4, 2], width: 5.4, height: 1.2 }),
          tile(s, `latest = ${st.latest}`, { at: [4, 2], width: 5.4, height: 1.2 }),
          label(s, st.accepted ? '=' : '≠', { at: [0, 2], color: st.accepted ? s.look.good : s.look.bad, size: 1 }),
          keyed(label(s, st.accepted ? `Publish ${q(st.query)}` : `Drop ${q(st.query)}`, { at: [0, 0.5], color: st.accepted ? s.look.good : s.look.bad, size: 0.8 }), 'decision'),
          new Code([CHECK], { fontSize: CODE_SIZE, color: s.look.ink }).moveTo([0, -1.35]),
          // What each rule leaves on the page after this result, from the model's two runs.
          keyed(label(s, `No guard: ${q(st.off.shown)}. Guard on: ${q(st.on.shown)}.`, { at: [0, -3.05], size: 0.62 }), 'page-now'),
        ),
    };
  });

  return {
    events,
    race: {
      title: !staleWins ? 'Two final screens match. Did both pages stay current?' : `Type ${q('A')}, then ${q('B')}: two searches race`,
      line: `${q(first)} answers first and ${q(last)} last. ${staleWins ? 'Which result stays on screen?' : 'Which reply first separates the pages?'}`,
      caption: `You’re typing a search. The page starts looking as soon as you enter ${q('A')}. You change it to ${q('B')} while ${q('A')} is still running.\n\n${q(first)} answers first, then ${q(last)}. ${staleWins ? 'Each reply replaces whatever is on screen. As you reach for the first result, the list changes under your finger.' : 'Your colleague says the page showed results for the wrong search. The screenshot you took at the end looks fine. Could you both be right?\n\nPage 1 is unguarded and shows every reply. Page 2 is guarded and shows only the latest search’s reply.'}`,
      example: { order, completion: done, lifetimes },
      // When both final pages match, ask for the first difference instead.
      predict: { options: [q('A'), q('B')], answer: q(staleWins ? final.shown : difference.query) },
      draw: (st, s) =>
        new Group(
          ...timeline(s, st.lifetimes, [], 3).children,
          keyed(label(s, `The user wants ${q('B')}`, { at: [0, -1.65], color: s.look.emphasis, size: 0.75 }), 'timeline-wants'),
          ...(!staleWins ? [final, guarded].map((end, i) =>
            tile(s, `Page ${i + 1} · ${q(end.shown)}`, { key: `final-${i}`, at: [i ? 3.7 : -3.7, -3.15], width: 6.6, height: 1.1, size: 0.68 })) : []),
        ),
    },
    overwrite: {
      title: staleWins
        ? `The old reply replaces ${q('B')}`
        : `The ${q('A')} reply briefly separates the pages`,
      ...(staleWins ? { predict: { options: [q(first), q(last)], answer: q(difference.query) } } : {}),
      line: staleWins
        ? 'Which reply first makes this page differ from one that waits for the latest search?'
        : 'The outline marks a stale result. Would a final screenshot catch it?',
      caption: `The simplest handler displays replies as they arrive. Here it shows ${q(first)}, then ${q(last)}. When ${q('A')} appeared, you’d already typed ${q('B')}. ${staleWins ? 'The search box and results now disagree, and no reply is coming to fix it.' : 'The final reply repairs the page. A final screenshot would miss it.'}\n\n${answer}.`,
    },
    numbering: {
      title: 'Number each search and publish only the latest',
      line: `Predict: ${q(first)} lands first with ticket ${tickets[first]}. Published or dropped?`,
      caption: `The page already knows enough to turn away ${q(difference.query)}. Keep a counter. When a search starts, increase the counter and give that search a copy of the number. That’s its ticket.\n\n${q('A')} gets ${A}. ${q('B')} gets ${B}. Starting a newer request makes every older ticket stale. When a reply arrives, publish it only if its ticket is still the latest.`,
      example: { tickets, latest },
      predict: prediction(replies[0]!),
      draw: (st, s) =>
        new Group(
          tile(s, `${q('A')}: ticket ${st.tickets.A}`, { at: [-4, 2], width: 5.4, height: 1.2 }),
          tile(s, `${q('B')}: ticket ${st.tickets.B}`, { at: [4, 2], width: 5.4, height: 1.2, active: true }),
          label(s, `latest = ${st.latest}`, { at: [0, 0.5], color: s.look.emphasis, size: 0.8 }),
          new Code(['// when a search starts', 'const ticket = ++latest', '// when its result lands', CHECK], {
            fontSize: CODE_SIZE,
            color: s.look.ink,
          }).moveTo([0, -2.1]),
        ),
    },
    decisions,
    guard: {
      title: staleWins
        ? `With the guard the page ends on ${q(guarded.shown)}. Without it you see ${q(final.shown)}.`
        : `Both rules end on ${q(final.shown)}. One flashed ${q(difference.off.shown)}.`,
      line: staleWins
        ? `With ${q(difference.query)} answering first, would matching final pages prove the guard is unnecessary?`
        : `Look one reply earlier. Which page was blank?`,
      caption: `${staleWins ? `Set ${FIRST_REPLY.setting} to ${FIRST_REPLY['old-first']}. Then ${q('A')} finishes first. Both pages end on ${q('B')}, but the unguarded page briefly shows ${q('A')}.` : `Set ${FIRST_REPLY.setting} to ${FIRST_REPLY['new-first']}. Then ${q('A')} finishes last and overwrites ${q('B')} on the unguarded page. The mistake lasts.`}\n\nBoth searches can finish. The guard controls which one writes. Could you dispense with the counter and compare each reply’s search text with the search box?`,
    },
  };
}

type RaceMove = Pick<Transition<LatestSearchState, RaceEvent>, 'before' | 'after' | 'event'>;
export const raceOf = (st: LatestSearchState): RaceState => having(st, 'log', 'guarded');

const together = (anims: ScheduledAnimation[]) => new AnimationGroup(anims);
/** A response leaves its search's dot, runs down the dashed line to each page, and is published or dropped there. */
const land = (t: RaceMove, c: Choreography, s: DrawContext) => {
  const before = raceOf(t.before), after = raceOf(t.after);
  const query = t.event === 'A lands' ? 'A' : 'B';
  const x = tickX(after.log.length - 1);
  const was = raceTracks(before), now = raceTracks(after);
  // The search's bar reaches the landing and its dot appears; the line drops to the pages.
  const reach = together([c.morph(`timeline-search:${query}:bar`, { runTime: 0.4 }), c.enter(`timeline-search:${query}:dot`, {}, { runTime: 0.4 })]);
  const drop = c.enter(`timeline-drop:${query}`, { create: true }, { runTime: 0.35 });
  // One copy of the response per page, each arriving at its page's top edge.
  const dot = c.to(`timeline-search:${query}:dot`);
  const arrive: ScheduledAnimation[] = [], settle: ScheduledAnimation[] = [];
  now.forEach((track, i) => {
    const key = `response:${track.key}`;
    const response = c.insert(key, dot);
    const top = dot.copy().moveTo([x, trackY(i) + 0.45]);
    // rushInto: the response gathers speed down the line and hits the page's edge at full speed, where it is published or dropped.
    arrive.push(new Succession([new Transform(response, dot.copy(), { runTime: 0.01 }), new Transform(response, top, { runTime: 0.5, rateFunc: rushInto })]));
    const published = track.page.length > was[i]!.page.length;
    if (published) {
      // Published: the page's last span ends here, and the new span takes the response's place.
      const j = track.page.length - 1;
      settle.push(c.morph(`${track.key}:span:${j - 1}`, { runTime: 0.6 }), c.enter(`${track.key}:span:${j}`, {}, { runTime: 0.6 }), c.leave(key, { runTime: 0.6 }));
    } else {
      // Dropped: the guard crosses the response out at the page's edge, and the page stays as it was.
      const cross = c.insert(`dropped:${track.key}`, new Cross(top, { stroke: s.look.bad, strokeWidth: 0.05, scale: 1.4 }));
      settle.push(new Succession([new Transform(cross, new Cross(top, { stroke: s.look.bad, strokeWidth: 0.05, scale: 1.4 }), { runTime: 0.3 }), together([c.leave(key, { runTime: 0.3 }), c.leave(`dropped:${track.key}`, { runTime: 0.3 })])]));
    }
  });
  return new Succession([reach, drop, together(arrive), together([...settle, c.rest({ runTime: 0.6 })])]);
};
/** A search starts: its row appears and its bar grows from the keystroke; a running bar reaches on. */
const start = (t: RaceMove, c: Choreography) => {
  const query = t.event === 'start A' ? 'A' : 'B';
  const bar = c.to(`timeline-search:${query}:bar`);
  const grown = c.insert(`timeline-search:${query}:bar`, bar.copy().stretch(0.02, 0, { aboutPoint: [bar.box()![0], bar.center()[1]] }));
  return new Succession([
    c.enter(`timeline-search:${query}:label`, {}, { runTime: 0.3 }),
    together([new Transform(grown, bar, { runTime: 0.5 }), c.rest({ runTime: 0.5 })]),
  ]);
};

export function raceTransition(c: Choreography, move: RaceMove, drawing: DrawContext) {
  return move.event.startsWith('start') ? start(move, c) : land(move, c, drawing);
}
