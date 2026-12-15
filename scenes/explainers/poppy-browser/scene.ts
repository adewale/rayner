import { clearRoute } from '../lib/clear-route.ts';
import { AnimationGroup, Group, Rectangle, Scene, Text } from '../../../src/index.ts';
import type { Vec } from '../../../src/index.ts';
import { answerOf, setting, settingsOf, stage, Machine } from '../../../explain/index.ts';
import type { ExplainerMeta, DrawContext, Transition } from '../../../explain/index.ts';
import { POPPY_STAGE, storyPlayer, together, TONE, beats, carry, codeSlip, cookie, flight, pass } from '../lib/poppy-kit.ts';
import { ATTACK_CODE, JOIN_EVENTS, PHISH_CODE, bound, end, newBrowser, next, start, stepsOf, submit, websiteAllows } from './model.ts';
import type { JoinEvent, SignIn, World } from './model.ts';
import {
  ATTACK_Y, COUNTER_X, EVIL_HALF_AT, EVIL_OUT, EVIL_SIDE_X, JOIN_AT, MESSAGE_AT, MESSAGE_FROM, PAGE_AT, ROAD_A_FROM, ROAD_B, ROAD_B_FROM, SEAL_AT, SESSION_AT, SHOWN_START, SIDE_X, WIN_RIGHT,
  drawLogins, drawWorld, readingPort, sayLogins, sayWorld, shortCode,
} from './picture.ts';
import type { Shown } from './picture.ts';

const SIGN_INS: Record<string, SignIn> = { 'signed-in': 'signed in', 'signed-out': 'signed out', 'no-scope': 'signed in without the browser scope' };
/** What lights before the agent's ticket sets off: its road. */
const AGENT_ROAD = ['lane:agent:line', 'lane:agent:name', 'lane:agent:plate', 'lane:agent:stop'];
const BROWSER_ROAD = ['road:browser', 'road:browser:stop'];
const COUNTER_B: Vec = [COUNTER_X, ROAD_B];
/** Where the submitted code and its cookie half end their trip: side by side at the counter, the half's tear against the stub's. */
const MEET_HALF: Vec = [COUNTER_X - 0.45, ROAD_B];
const MEET_STUB: Vec = [MEET_HALF[0] - 0.425 - 1.15, ROAD_B];

/** A request from the browser: a plain slip of paper, with no seal, since a browser cannot carry the agent's header; with its cookie, when it sends one. */
const browserRequest = (s?: DrawContext, withCookie = false) => new Group(
  new Rectangle({ width: 0.9, height: 0.52, fill: TONE.paper, stroke: 'none', cornerRadius: 0.06 }),
  new Rectangle({ width: 0.55, height: 0.07, fill: TONE.paperLine, stroke: 'none', cornerRadius: 0.03 }).moveTo([-0.05, 0.08]),
  new Rectangle({ width: 0.35, height: 0.07, fill: TONE.paperLine, stroke: 'none', cornerRadius: 0.03 }).moveTo([-0.15, -0.1]),
  ...(withCookie && s ? [cookie(s, { at: [0.62, 0], r: 0.24 })] : []),
);
/** Event output retires at the next event. The empty rack belongs to issuance. */
const FRESH = ['answer:', 'ticket', 'barrier', 'message'];
const ISSUE_FRESH = [...FRESH, 'rack:none'];

// The agent's browser joining the Session, as a machine: each step of section 6 and each of the
// attacker's tries is an event of the model; the picture is a view of its state; the last step is
// live and its story ends, so the reader starts again from the beginning.
//
// The motion is the explanation's. The agent's requests grow from its seal and travel its own road
// along the top. The browser's requests are plain slips with no seal, on the browser's short road.
// At the join page the code comes back into the page and the cookie half down onto the shelf; the
// agent reads the code along its dotted line before it sends it; the stamp is pressed on the
// Company's stub only after the agent's ticket lands; at the form, the stub and its half travel
// together and the half seats against the Company's stub; the Session's cookie comes back to the
// shelf. The attacker's stub comes from its own browser through yours; its cookie half comes from its
// own shelf; its message stops beside your agent and goes no further.
export default class PoppyBrowser extends Scene {
  static meta = {
    sources: [
      'https://personalagentprotocol.org/docs/1.0/spec',
      'https://www.rfc-editor.org/rfc/rfc9700',
      'https://www.rfc-editor.org/rfc/rfc6265',
    ],
    claims: [
      { says: 'never its key', test: 'model.test.ts: a page fetched with the agent’s own client carries the Session header' },
      { says: 'works only with the cookie', test: 'model.test.ts: in no reachable state does a wrong browser join' },
      { says: 'never touches the browser’s road', test: 'model.test.ts: the access token never passes through the browser' },
      { says: 'Only this browser held that half', test: 'model.test.ts: an authorized code submitted from a browser without its cookie fails' },
      { says: 'only the agent could stamp', test: 'model.test.ts: in no reachable state does a wrong browser join' },
      { says: 'Only the agent can stamp the code', test: 'model.test.ts: the Company checks the Session header (5.3), the scope, then the code' },
      { says: 'the browser never sees the key', test: 'model.test.ts: the access token never passes through the browser' },
      { says: 'Your agent refuses to stamp a code from a message', test: 'model.test.ts: the agent authorizes only a code its own browser loaded' },
    ],
  } satisfies ExplainerMeta;
  static settings = [
    setting('signin', 'Your agent is', [
      ['signed-in', 'Signed in'],
      ['signed-out', 'Signed out'],
      ['no-scope', 'Signed in, no browser scope'],
    ]),
  ];
  override state: World = start(SIGN_INS[settingsOf(this, PoppyBrowser).signin]!);
  override shown: Shown = { ...SHOWN_START };

  override async construct() {
    const { signIn } = this.state;
    const s = stage(this, POPPY_STAGE);
    const world = s.view(drawWorld);

    const codeOf = (t: Pick<Transition<World, JoinEvent>, 'event' | 'after'>) => {
      const last = t.after.last;
      if (!last || !('code' in last)) throw new Error(`${t.event} left no code`);
      return shortCode(last.code);
    };

    const machine = new Machine(this, {
      events: JOIN_EVENTS,
      labels: {
        fetch: 'Fetch a help page', load: 'Open the join page', authorize: 'Authorize the code', submit: 'Submit the form',
        browse: 'Browse /orders', forge: 'Attacker: forged form', phish: 'Attacker: code by message',
      },
      next,
      bound,
      end,
      views: [world],
      motion: t => {
        if (t.before.last?.event === 'phish') {
          const nextTrip = t.event === 'forge' ? 'forged' : t.event === 'fetch' ? 'ticket:flight' : t.event === 'browse' ? 'request' : undefined;
          if (nextTrip) return [{view: world, during: nextTrip, absent: ['message', 'message:note']}];
        }
        // A read duplicates information; the page remains available while the agent reads it.
        if (t.event === 'authorize') return [{view: world, during: 'read', present: ['page:stub']}];
        // A submitted form consumes its page stub. Cookies are information copies and have their
        // own lifetime: the attacker's cookie stays readable while its request is sent.
        if (t.event === 'submit') return [{view: world, during: 'carried', absent: ['page:stub']}];
        if (t.event === 'phish') return [{view: world, during: 'carried:half', present: ['evil:half']}];
        if (t.event !== 'load') return [];
        const record = `row:${codeOf(t)}`;
        const emptyRack = !!world.current.find('rack:none');
        return [...(emptyRack ? ['request'] : []), 'page:stub:flight', 'shelf:join:flight'].map(during => ({
          view: world, during, ...(during !== 'request' ? {present: [`${record}:stub`, `${record}:ring`]} : {}),
          absent: emptyRack ? ['rack:none'] : [],
        }));
      },
      runTime: ({ event }) => ({ fetch: 2.2, load: 4.15, authorize: 3.5, submit: 3.35, browse: 1.75, forge: 2.8, phish: 3.35 })[event],
      transition: t => {
        const c = t.choreograph(world);
        switch (t.event) {
          // The agent's own fetch: a ticket with its seal, and no key, on its own road.
          case 'fetch': {
            return beats(c, flight(c, 'ticket', [SEAL_AT, ROAD_A_FROM]), { fresh: FRESH, lead: AGENT_ROAD });
          }
          // The browser asks for the join page; the code comes back into the page, then the cookie half down onto the shelf.
          case 'load': {
            const id = codeOf(t);
            // Make room in the rack before the new record occupies its slot.
            return beats(c, () => [
              ...pass(c, 'request', browserRequest(), [ROAD_B_FROM, COUNTER_B], { appear: 0.2, move: 0.45, leave: 0.25 }),
              // The Company keeps its record of the new code before handing out the two halves.
              new AnimationGroup([c.enter(`row:${id}:stub`, {}, { runTime: 0.3 }), c.enter(`row:${id}:ring`, {}, { runTime: 0.3 })]),
              ...flight(c, 'page:stub', [[COUNTER_X - 1.2, ROAD_B], PAGE_AT], { appear: 0.2, move: 0.6, leave: 0.25 })(),
              ...flight(c, 'shelf:join', [MEET_HALF, [SIDE_X, ROAD_B], [SIDE_X, JOIN_AT[1]], JOIN_AT], { appear: 0.2, move: 0.7, leave: 0.25 })(),
              // A failed form's error page goes before the new code comes into the page, not under it.
            ], { fresh: [...ISSUE_FRESH, 'page:error'], lead: [...BROWSER_ROAD, 'row:'] });
          }
          // The agent reads the code from its own page along its dotted line, then sends it on its own road; the stamp is
          // pressed on the Company's stub only once the ticket lands, and covers the ring.
          case 'authorize': {
            const id = codeOf(t);
            const read = codeSlip(s.drawing, { code: shortCode(t.after.page ?? '') });
            const labels = [c.from('browser'), c.from('page:stub'), c.from('agent:name')].flatMap(part => part.family().filter((m): m is Text => m instanceof Text));
            const from = readingPort(c.from('browser'), c.from('page:stub'), c.from('agent:name'), read);
            const reading = clearRoute(from, SEAL_AT, read, labels, this.frame.box()!);
            return beats(c, () => [
              ...pass(c, 'read', read, reading, { appear: 0.2, move: 0.75, leave: 0.2 }),
              ...flight(c, 'ticket', [SEAL_AT, ROAD_A_FROM], { appear: 0.2, move: 0.9, leave: 0.2 })(),
            ], { fresh: FRESH, lead: AGENT_ROAD, then: ['barrier', `row:${id}:stamp`, `row:${id}:key`] });
          }
          // The code leaves the page and its cookie half the shelf, in place; both travel the browser's road and are handed
          // in at the counter. Then the Company's stub shows what came: the half seated against its tear, or a barrier.
          // On a join, the Session's cookie comes back along the same road to the shelf.
          case 'submit': {
            const id = codeOf(t);
            const joined = t.after.last?.event === 'submit' && t.after.last.answer.status === 303;
            return beats(c, () => {
              const stubTrip = carry(c, 'carried', 'page:stub', [PAGE_AT, MEET_STUB], { appear: 0.2, move: 0.8, leave: 0.25 });
              const halfTrip = pass(c, 'carried:half', c.from('shelf:join').copy(), [JOIN_AT, [SIDE_X, JOIN_AT[1]], [SIDE_X, ROAD_B], MEET_HALF], { appear: 0.2, move: 0.8, leave: 0.25 });
              const away = c.has('shelf:join', 'to') ? [] : [c.leave('shelf:join', {runTime: 0.2})];
              const seat = c.has(`row:${id}:half`, 'to') ? [new AnimationGroup([c.enter(`row:${id}:half`, {}, { runTime: 0.3 })])] : [];
              const back = joined ? flight(c, 'shelf:session', [MEET_HALF, [SIDE_X, ROAD_B], [SIDE_X, SESSION_AT[1]], SESSION_AT], { appear: 0.2, move: 0.6, leave: 0.25 })() : [];
              return [new AnimationGroup([...away, stubTrip[0]!, halfTrip[0]!]), ...together([stubTrip.slice(1), halfTrip.slice(1)]), ...seat, ...back];
            }, { fresh: FRESH, lead: BROWSER_ROAD, then: [`row:${id}:gap`, `row:${id}:barrier`] });
          }
          // The browser opens a page: a slip with its cookie goes to the counter; the page changes once the answer is back.
          case 'browse': {
            return beats(c, () => pass(c, 'request', browserRequest(s.drawing, true), [ROAD_B_FROM, COUNTER_B], { appear: 0.2, move: 0.55, leave: 0.25 }), { fresh: FRESH, lead: BROWSER_ROAD });
          }
          // The attacker's stamped stub comes from its own browser, into yours, and is handed in at the counter alone:
          // then the Company's stub shows the empty outline where the cookie half should be, and a barrier.
          case 'forge': {
            const id = shortCode(ATTACK_CODE);
            const token = codeSlip(s.drawing, { code: id });
            // A refused form stops before the painted stop. Reserve the complete slip footprint,
            // not just its centre; an earlier crossing of the road remains part of the itinerary.
            const forgedStop: Vec = [c.to('road:browser:stop').box()![0] - token.width() / 2 - 0.12, ROAD_B];
            return beats(c, () => pass(c, 'forged', token, [EVIL_OUT, [EVIL_SIDE_X, 0.95], [WIN_RIGHT - 0.6, 0.95], ROAD_B_FROM, forgedStop], { appear: 0.25, move: 1.3, leave: 0.2 }),
              { fresh: FRESH, lead: BROWSER_ROAD, then: [`row:${id}:gap`, `row:${id}:barrier`] });
          }
          // A message brings the attacker's code to your agent along the bottom of the stage and stops beside it, declined.
          // Then the attacker's own browser sends its cookie half up to the counter: the Company's stub shows it seated, unstamped.
          case 'phish': {
            const id = shortCode(PHISH_CODE);
            return beats(c, () => [
              ...flight(c, 'message', [MESSAGE_FROM, [MESSAGE_AT[0], MESSAGE_FROM[1]]], { appear: 0.2, move: 0.8, leave: 0.25 })(),
              ...pass(c, 'carried:half', c.from('evil:half').copy(), [EVIL_HALF_AT, [EVIL_SIDE_X, EVIL_HALF_AT[1]], [EVIL_SIDE_X, ATTACK_Y], [COUNTER_X + 0.35, ATTACK_Y]], { appear: 0.2, move: 0.7, leave: 0.2 }),
            ], { fresh: FRESH, then: [`row:${id}:half`, `row:${id}:gap`, `row:${id}:barrier`] });
          }
        }
      },
    });
    const { after, play } = storyPlayer(machine, stepsOf(signIn));
    const browsed = after.find(state => state.last?.event === 'browse')?.last;
    if (browsed?.event !== 'browse') throw new Error('the story has no browse');
    const signedIn = browsed.visit.via === 'session';

    await this.step('fetch', {
      title: 'Two browsers know the code. Which joins?',
      line: 'The agent’s own page fetch carries its seal, never its key.',
      caption: 'Your agent can fetch a size guide, but its browser needs the cart. Imagine copying the join code into a fresh browser. Could that browser pick up the cart too? In Poppy, the Personal Agent Protocol, the seal identifies the agent and Session. A separate key grants account permissions.',
    });
    await s.enter(world, { describe: () => sayWorld(this.state, this.shown) });
    await play();

    await this.step('load', {
      title: 'A ticket torn in two',
      line: 'The page shows the code. The browser keeps the cookie.',
      caption: 'The original browser opens the join page at example.com. The agent can read a one-time code on the page. A second piece, a short-lived cookie, goes into browser storage where page scripts cannot read it. Copy the visible code into a fresh browser. Which piece stayed behind?',
    });
    await play();

    // Give both browsers the same unspent code. The first trial is the story's own submission.
    const joined = after.find(state => state.last?.event === 'submit')?.last;
    if (joined?.event !== 'submit' || joined.answer.status !== 303) throw new Error('the original browser did not join');
    const stamped = after.find(({ last }) => last?.event === 'authorize' && last.code === joined.code && last.answer.status === 204);
    if (!stamped) throw new Error('the joined code has no successful authorization');
    const other = submit(stamped.company, newBrowser('fresh browser'), joined.code).answer;
    const code = shortCode(joined.code);
    const lacking = stamped.dropped;
    await this.step('authorize', {
      title: 'Only the agent can stamp the code',
      line: lacking ? '403 with the key. The retry stamps the code for the Session alone.' : signIn === 'signed in' ? 'The browser never sees the key.' : 'The agent sends its seal alone.',
      predict: {
        prompt: `Two independent trials start with unused stamped code ${code}. Which browser joins?`,
        options: ['Original only', 'Fresh browser only', 'Both'], answer: other.status === 303 ? 'Both' : 'Original only',
      },
      caption: 'The agent reads the code from its own browser. It asks the shop to authorize that code in a separate signed request. The key can travel on that request. It never touches the browser’s road. ' + (lacking
        ? 'The shop refuses the key because the browser scope is missing. The agent tries again without the key. The shop stamps the code for the Session alone.'
        : signedIn ? 'The key includes poppy:browser-sign-in. The shop stamps the code for this Session and your account.'
          : 'The shop stamps the code for the Session alone.'),
    });
    await play();

    await this.step('submit', {
      title: 'The halves meet in one browser',
      line: `Same unused code. Original ${joined.answer.status}, fresh ${other.status}.`,
      caption: `${answerOf(this)}. The original browser joins with ${code} (${joined.answer.status}). Only this browser held that half, and only the agent could stamp the code. Start again with ${code} unused. A fresh browser gets ${other.status} because ${other.status === 400 ? other.failed.join(' and ') : 'it joined'}. Each submission spends the code. The original browser had no earlier login.`,
      predict: {
        prompt: 'Can the original browser now see the account’s orders?',
        options: ['Yes', 'No'], answer: websiteAllows(browsed.visit, 'orders:read', 'applies scopes').allowed ? 'Yes' : 'No',
      },
    });
    await play();

    await this.step('browse', {
      title: signedIn ? 'The browser joins your account' : 'The browser joins signed out',
      line: 'Change the sign-in setting. Does the join result change too?',
      caption: (signedIn
        ? 'Here the cookie links the browser to account A within its approved scopes.'
        : 'The shop recognises the Session but sees no account. Signing in the browser requires poppy:browser-sign-in.') +
        ' On a site that cannot enforce scopes, this permission gives full website access. The shop must disclose that at approval and set web.unscoped.',
    });
    await play();

    await this.step('logins', {
      title: 'What if the browser was already signed in?',
      kind: 'detail',
      line: 'Watch what happens to the older login.',
      caption: 'Joining without a key leaves an independent login alone. Joining with a key replaces it. When that Session’s account access ends, the browser signs out. The earlier login stays gone.',
    });
    // The map fades out whole, then the table fades in whole: no part shrinks, since the two pictures share nothing.
    await s.clear({ runTime: 0.6 });
    await s.enter(drawLogins(s.drawing), { describe: sayLogins(), runTime: 0.7 });

    const forged = after.find(w => w.last?.event === 'forge')?.last;
    const phished = after.find(w => w.last?.event === 'phish')?.last;
    if (forged?.event !== 'forge' || phished?.event !== 'phish') throw new Error('the story needs both join attempts');
    await this.step('forge', {
      title: 'A stamped code without its cookie',
      line: `${shortCode(forged.code)} has a stamp but no matching cookie. Result ${forged.answer.status}.`,
      caption: `A form from another site submits a different stamped code, ${shortCode(forged.code)}. The join cookie stays behind. Without that matching cookie, the shop refuses the join.`,
    });
    // And back: the table fades out, and the map, with the attacker's browser now on it, fades in.
    await s.clear({ runTime: 0.6 });
    this.shown = { attacker: true };
    world.rebuild();
    await s.enter(world, { describe: () => sayWorld(this.state, this.shown), runTime: 0.7 });
    await play();

    await this.step('phish', {
      title: 'A cookie without a stamp',
      line: `${shortCode(phished.code)} has a cookie but no stamp. Result ${phished.answer.status}.`,
      caption: 'The forged form lacked the cookie. Here the attacker’s browser has its own cookie. Your agent refuses to stamp a code from a message. That leaves the other half missing. '
        + 'Open the join page, authorize the code' + (lacking ? ' twice' : '') + ' and submit the form. Now try the attacks in either order.',
    });
    await play();
  }
}
