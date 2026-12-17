import { explain, setting } from '../../../explain/index.ts';
import type { DrawContext } from '../../../explain/index.ts';
import { Group, keyed } from '../../../src/index.ts';
import { story, raceOf, raceTimeline, raceTransition, raceWords } from './picture.ts';
import type { LatestSearchState } from './picture.ts';
import { TYPED, raceStart, raceNext, raceShowsStale, repeatedPages, RACE_EVENTS } from './model.ts';
import type { RaceState, RaceEvent } from './model.ts';
import { card, table, label } from '../../../explain/drawing.ts';
import { counted } from '../lib/format.ts';
import { checkedBy } from '../lib/claims.ts';

// The story (script.md): the race without a guard first, then the ticket as its fix. A starts first,
// B is the latest search. The two timelines that show the page are
// machines: each event is a search starting or its response landing, checked against createSearch
// in the tests. Then `rayner check` explores every interleaving under each rule.
export default explain({
  meta: {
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
  },
  settings: [
    setting('order', 'First reply in the two-search race', [
      ['new-first', `“${TYPED.B}” answers first`],
      ['old-first', `“${TYPED.A}” answers first`],
    ], 'old-first'),
  ],
  style: 'github-dark', headingSize: 0.6,
  model: (): LatestSearchState => raceStart(false),
  narrative(say, { order }) {
    const { race, overwrite, numbering, decisions, guard, events } = story(order, this.answer);
    const isRace = (st: object): st is RaceState => 'log' in st && 'guarded' in st;
    // Checked on every frame by rayner check, and on every explored state and transition: under the
    // guard the page never shows a result that landed after a newer search started.
    this.addInvariant('the guarded page never shows a stale result', (scene) => {
      const st: object = scene.state;
      if (!isRace(st) || !st.guarded) return;
      return raceShowsStale(st) ? `after ${st.log.join(', ')}, the guarded page shows ${st.page}, which landed after a newer search started` : true;
    });

    const rules = {
      events: RACE_EVENTS,
      next: (st: LatestSearchState, event: RaceEvent) => raceNext(raceOf(st), event),
    };
    // Play the same events twice. Only the publication rule changes.
    const timeline = {
      ...rules, send: events, opening: ['reader-picture'],
      draw: (st: LatestSearchState, drawing: DrawContext) => raceTimeline(drawing, raceOf(st)),
      describe: (st: LatestSearchState) => raceWords(raceOf(st)),
      transition: raceTransition,
      runTime: ({ event }: { event: RaceEvent }) => event.startsWith('start') ? 0.8 : 1.86,
    };

    say('race', { ...race, kind: 'short' });
    say('overwrite', { ...overwrite, ...timeline, start: raceStart(false), kind: 'short' });
    say('tickets', { ...numbering, kind: 'short' });
    say('reader-first', { ...decisions[0]!, kind: 'short' });
    say('reader-ticket', { ...decisions[1]!, kind: 'short' });
    say('reader-guard', { ...guard, ...timeline, start: raceStart(true), kind: 'short' });

    const arrivals = repeatedPages();
    const current = arrivals.find(r => r.ticket === arrivals.length)!;
    const stale = arrivals.find(r => r.byText !== r.byTicket);
    if (!stale) throw new Error('Repeat the latest query with different hit counts so the two checks visibly disagree');
    const arrivalOrder = { arrivals };
    say('repeat', {
      title: `Two checks for the same query, “${current.query}”`,
      line: `Tickets arrive in order ${arrivals.map(r => r.ticket).join(', ')}. Can checking the query alone keep the freshest count?`,
      caption: `The tickets record typing order. The rows record arrival order. Ticket ${current.ticket} started last. ${arrivals.some(r => r.byTicket === null) ? 'A dash means nothing has been published. ' : ''}Ticket ${stale.ticket} also searched for “${current.query}”, so the text check shows its older count of ${stale.hits}. The ticket check ${stale.byTicket === null ? 'waits for the current reply' : `keeps the newer count of ${stale.byTicket}`}. Cover the Ticket column. Which of the two “${current.query}” replies could you identify as newer from the query alone?`,
      example: arrivalOrder,
      draw: (st: typeof arrivalOrder, s: DrawContext) => {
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
      }, kind: 'short',
    });

    say('page-only', {
      title: 'A blank page can hide a running search',
      line: `This view shows only the published result. Can you make A land without ever showing “${TYPED.A}”?`,
      caption: `A reply can be accurate and already out of date. If A (“${TYPED.A}”) lands before B (“${TYPED.B}”) starts, A owns the current ticket. Start B before A lands and that same reply now carries an older ticket. The guard checks the ticket just before publishing.`,
      kind: 'detail', ...rules, start: raceStart(true), live: true,
      observe: (st: LatestSearchState) => raceOf(st).page, opening: ['page'],
      draw: (st, drawing) => {
        const result = raceOf(st).page;
        return keyed(card(drawing, [['Result', result ? TYPED[result] : 'Nothing published yet']],
          { title: 'Published page', at: 'full', width: 12, size: 0.65 }), 'page');
      },
    });
  },
});
