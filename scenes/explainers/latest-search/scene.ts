import { explain, setting } from '../../../explain/index.ts';
import type { DrawContext } from '../../../explain/drawing.ts';
import { story, raceOf, raceTimeline, raceTransition, raceWords, FIRST_REPLY } from './picture.ts';
import type { LatestSearchState } from './picture.ts';
import { TYPED, raceStart, raceNext, raceShowsStale, repeatedPages, RACE_EVENTS } from './model.ts';
import type { RaceState, RaceEvent } from './model.ts';
import { table, label } from '../../../explain/drawing.ts';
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
    setting('order', FIRST_REPLY.setting, [
      ['new-first', FIRST_REPLY['new-first']],
      ['old-first', FIRST_REPLY['old-first']],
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


    const arrivals = repeatedPages(order);
    const current = arrivals.find(r => r.ticket === arrivals.length)!;
    const stale = arrivals.find(r => r.byText !== r.byTicket);
    if (!stale) throw new Error('Repeat the latest query with different hit counts so the two checks visibly disagree');
    say('reader-guard', {
      ...guard, ...timeline, start: raceStart(true), kind: 'short',
      predict: {
        prompt: `Start 1 “${TYPED.A}”, 2 “${TYPED.B}”, 3 “${TYPED.A}”. Replies land ${arrivals.map(r => r.ticket).join(', ')}. When do text and ticket checks first disagree?`,
        options: ['First reply', 'Second reply', 'Third reply', 'Never'],
        answer: arrivals.indexOf(stale),
      },
    });
    const arrivalOrder = { arrivals };
    say('repeat', {
      title: `Two checks for the same query, “${current.query}”`,
      line: `Tickets arrive in order ${arrivals.map(r => r.ticket).join(', ')}. Can checking the query alone keep the freshest count?`,
      caption: `Type “${current.query}”, then “${TYPED.B}”, then backspace to “${current.query}”. You’ve made three requests. Imagine the results changed in between. The first search found ${stale.hits} hits. The third found ${current.hits}.\n\nThe replies arrive in order ${arrivals.map(r => r.ticket).join(', ')}. Ticket ${stale.ticket} matches the text in the box, so a text check displays ${stale.hits}. A ticket check ${stale.byTicket === null ? 'waits for the third search' : `keeps the newer count of ${stale.byTicket}`}. The same words can belong to different requests.`,
      example: arrivalOrder,
      draw: (st: typeof arrivalOrder, s: DrawContext) => {
        const last = st.arrivals.at(-1)!;
        return {
          replies: table(s, ['Ticket', 'Query', 'Hits', 'By text', 'By ticket'],
            st.arrivals.map(r => ({ key: String(r.ticket), cells: [r.ticket, r.query, r.hits, r.byText ?? '—', r.byTicket ?? '—'] })),
            { key: 'replies', columns: { left: -7, right: 7 }, at: [0, 2], gap: Math.min(1.25, 4.1 / st.arrivals.length), size: 0.68 }),
          'repeat-outcome': label(s, last.byText === last.byTicket
            ? `Both end on ${counted(last.byTicket!, 'hit')}. Earlier displays differed.`
            : `Text shows ${counted(last.byText!, 'hit')}. Tickets keep ${last.byTicket}.`,
            { at: [0, -3.1], size: 0.64 }),
        };
      }, kind: 'short',
    });

    say('page-only', {
      title: 'The same reply can be current or stale',
      line: `This view shows only the published result. Which start order lets A land without showing “${TYPED.A}”?`,
      caption: `If A (“${TYPED.A}”) finishes before B (“${TYPED.B}”) starts, A can publish. Start B a moment earlier and the very same reply must be dropped.\n\nThe ticket check belongs just before the write. It can prevent a late update. It can’t cancel work already under way or erase a result published before you changed your mind. To test it, check the page after each reply.`,
      kind: 'detail', ...rules, start: raceStart(true), live: true,
      // Keep the expected page independent of its displayed wording.
      observe: (st: LatestSearchState) => raceOf(st).page,
      draw: st => {
        const result = raceOf(st).page;
        return { Result: result ? TYPED[result] : 'Nothing published yet' };
      },
    });
  },
});
