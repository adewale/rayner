import { Scene, keyed, Group, Transform, AnimationGroup, Succession, Cross } from '../../../src/index.ts';
import { rushInto } from '../../../extras/index.ts';
import type { Choreography, Transition, ExplainerMeta } from '../../../explain/index.ts';
import type { ScheduledAnimation } from '../../../src/index.ts';
import { stage, setting, settingsOf, answerOf, Machine, having } from '../../../explain/index.ts';
import { story, raceTimeline, raceTracks, raceWords, tickX, trackY } from './picture.ts';
import type { RaceStep, LatestSearchState } from './picture.ts';
import { TYPED, raceStart, raceNext, raceShowsStale, repeatSearch, RACE_EVENTS } from './model.ts';
import type { RaceState, RaceEvent } from './model.ts';
import { card, table, label } from '../../../explain/drawing.ts';
import { counted } from '../lib/format.ts';
import { checkedBy } from '../lib/claims.ts';

// The story (script.md): the race without a guard first, then the ticket as its fix. A starts first,
// B is the latest search. The two timelines that show the page are
// machines: each event is a search starting or its response landing, through the same handler
// createSearch runs, so `rayner check` explores every interleaving under each rule.
export default class LatestSearchExplainer extends Scene {
  override state: LatestSearchState = raceStart(false);

  static meta = {
    sources: [
      'https://github.com/adewale/rayner/blob/main/scenes/explainers/latest-search/model.ts',
      'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/then',
    ],
    // A ticket identifies a request even when its query text repeats.
    claims: [
      { says: 'shows only the published result', shown: true },
      ...checkedBy(
        'model.test.ts: tickets distinguish repeated query text',
        'publish only the latest',
        'publish it only if its ticket is still the latest',
        'makes every older ticket stale',
      ),
    ],
  } satisfies ExplainerMeta;
  static settings = [
    setting('order', 'First reply in the two-search race', [
      ['new-first', `“${TYPED.B}” answers first`],
      ['old-first', `“${TYPED.A}” answers first`],
    ], 'old-first'),
  ];
  override async construct() {
    const order = settingsOf(this, LatestSearchExplainer).order;
    const s = stage(this, { style: 'github-dark', headingSize: 0.6 });
    const { race, overwrite, middle, guard, events, writes } = await story(order, answerOf(this));
    const isRace = (st: object): st is RaceState => 'log' in st && 'guarded' in st;
    /** The race a machine plays, from the scene's state: a TypeError for a staged step's state. */
    const raceOf = (st: LatestSearchState): RaceState => having(st, 'log', 'guarded');

    // Checked on every frame by rayner check, and on every explored state and transition: under the
    // guard the page never shows a result that landed after a newer search started.
    this.addInvariant('the guarded page never shows a stale result', (scene) => {
      const st: object = scene.state;
      if (!isRace(st) || !st.guarded) return;
      return raceShowsStale(st) ? `after ${st.log.join(', ')}, the guarded page shows ${st.page}, which landed after a newer search started` : true;
    });

    const together = (anims: ScheduledAnimation[]) => new AnimationGroup(anims);
    /** A response leaves its search's dot, runs down the dashed line to each page, and is published or dropped there. */
    const land = (t: Transition<LatestSearchState, RaceEvent>, c: Choreography) => {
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
    const start = (t: Transition<LatestSearchState, RaceEvent>, c: Choreography) => {
      const query = t.event === 'start A' ? 'A' : 'B';
      const bar = c.to(`timeline-search:${query}:bar`);
      const grown = c.insert(`timeline-search:${query}:bar`, bar.copy().stretch(0.02, 0, { aboutPoint: [bar.box()![0], bar.center()[1]] }));
      return new Succession([
        c.enter(`timeline-search:${query}:label`, {}, { runTime: 0.3 }),
        together([new Transform(grown, bar, { runTime: 0.5 }), c.rest({ runTime: 0.5 })]),
      ]);
    };
    const rules = {
      events: RACE_EVENTS,
      next: (st: LatestSearchState, event: RaceEvent) => raceNext(raceOf(st), event),
    };
    /** Begin each timeline on an empty page, then play the same events under its rule. */
    const played = async ({ id, ...words }: RaceStep, guarded: boolean) => {
      await this.step(id, { ...words, kind: 'short' });
      await s.clear({ runTime: 0.18 });
      this.state = raceStart(guarded);
      const timeline = s.view((st, _shown, drawing) => raceTimeline(drawing, raceOf(st)));
      const machine = new Machine(this, {
        ...rules,
        views: [timeline],
        transition: t => (t.event.startsWith('start') ? start : land)(t, t.choreograph(timeline)),
        runTime: ({ event }) => (event.startsWith('start') ? 0.8 : 1.86),
      });
      s.opening(timeline);
      await s.enter(timeline, { runTime: 0.24, describe: () => raceWords(raceOf(this.state)) });
      await machine.sendSequence(events);
      // Check the path the reader actually saw against the independent promise run.
      if (JSON.stringify(raceOf(this.state).writes) !== JSON.stringify(guarded ? writes.on : writes.off))
        throw new Error('the race machine and the promise run disagree');
    };

    await s.steps([race], { kind: 'short' });
    await played(overwrite, false);
    await s.steps(middle, { kind: 'short' });
    await played(guard, true);

    const arrivals = await repeatSearch();
    const current = arrivals.find(r => r.ticket === arrivals.length)!;
    const stale = arrivals.find(r => r.byText !== r.byTicket);
    if (!stale) throw new Error('Repeat the latest query with different hit counts so the two checks visibly disagree');
    await s.steps([{
      id: 'repeat',
      title: `Two checks for the same query, “${current.query}”`,
      line: `Tickets arrive in order ${arrivals.map(r => r.ticket).join(', ')}. Can checking the query alone keep the freshest count?`,
      caption: `Read the queries in ticket order to see what you typed, then read down the table to see what came back. Ticket ${current.ticket} started last. ${arrivals.some(r => r.byTicket === null) ? 'A dash means nothing has been published. ' : ''}Ticket ${stale.ticket} also searched for “${current.query}”, so the text check shows its older count of ${stale.hits}. The ticket check ${stale.byTicket === null ? 'waits for the current reply' : `keeps the newer count of ${stale.byTicket}`}. The same words can name two different requests.`,
      state: { arrivals },
      draw: (st, s) => {
        const last = st.arrivals.at(-1)!;
        return new Group(
          table(s, ['Ticket', 'Query', 'Hits', 'By text', 'By ticket'],
            st.arrivals.map(r => ({ key: String(r.ticket), cells: [r.ticket, r.query, r.hits, r.byText ?? '—', r.byTicket ?? '—'] })),
            { key: 'replies', columns: { left: -7, right: 7 }, at: [0, 2], gap: Math.min(1.25, 4.1 / st.arrivals.length), size: 0.68 }),
          keyed(label(s, last.byText === last.byTicket
            ? `Both end on ${counted(last.byTicket!, 'hit')}. Earlier displays differed.`
            : `Text shows ${counted(last.byText!, 'hit')}. Tickets keep ${last.byTicket}.`,
            { at: [0, -3.1], size: 0.64 }), 'repeat-outcome'),
        );
      },
    }], { kind: 'short' });

    await this.step('page-only', {
      title: 'A blank page can hide a running search',
      line: `This view shows only the published result. Can you make A land without ever showing “${TYPED.A}”?`,
      caption: `Start A (“${TYPED.A}”), then land A. Undo that landing. Start B (“${TYPED.B}”) before landing A again. Both times you began with a blank page. What changed about the ticket that was current when A landed?`,
      kind: 'detail',
    });
    await s.clear();
    this.state = raceStart(true);
    const drawing = s.drawing;
    const page = s.view(st => {
      const result = raceOf(st).page;
      return card(drawing, [['Result', result ? TYPED[result] : 'Nothing published yet']],
        { title: 'Published page', at: 'full', width: 12, size: 0.65 });
    });
    const pageMachine = new Machine(this, {
      ...rules,
      observe: st => raceOf(st).page, views: [page],
    });
    await s.enter(page);
    s.opening(page);
    pageMachine.offer();
  }
}
