import { clearRoute } from '../lib/clear-route.ts';
import { AnimationGroup, Group, Rectangle, Text } from '../../../src/index.ts';
import type { Vec } from '../../../src/index.ts';
import { setting, explain } from '../../../explain/index.ts';
import type { DrawContext, Transition } from '../../../explain/drawing.ts';
import { POPPY_STAGE, storyStates, together, TONE, beats, carry, codeSlip, cookie, flight, pass } from '../lib/poppy-kit.ts';
import { ATTACK_CODE, JOIN_EVENTS, PHISH_CODE, bound, end, next, start, stepsOf, websiteAllows } from './model.ts';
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
const codeOf = (t: Pick<Transition<World, JoinEvent>, 'event' | 'after'>) => {
  const last = t.after.last;
  if (!last || !('code' in last)) throw new Error(`${t.event} left no code`);
  return shortCode(last.code);
};

export default explain({
  meta: {
    sources: [
      'https://personalagentprotocol.org/docs/1.0/spec',
      'https://www.rfc-editor.org/rfc/rfc9700',
      'https://www.rfc-editor.org/rfc/rfc6265',
    ],
    claims: [
      { says: 'never its key', test: 'model.test.ts: a page fetched with the agent’s own client carries the Session header' },
      { says: 'works only with the cookie', test: 'model.test.ts: in no reachable state does a wrong browser join' },
      { says: 'never touches the browser’s road', test: 'model.test.ts: the access token never passes through the browser' },
      { says: 'Only this browser held the cookie half', test: 'model.test.ts: an authorized code submitted from a browser without its cookie fails' },
      { says: 'only the agent could stamp', test: 'model.test.ts: in no reachable state does a wrong browser join' },
      { says: 'Only the agent can stamp the code', test: 'model.test.ts: the Company checks the Session header (5.3), the scope, then the code' },
      { says: 'the browser never sees the key', test: 'model.test.ts: the access token never passes through the browser' },
      { says: 'Your agent refuses to stamp a code from a message', test: 'model.test.ts: the agent authorizes only a code its own browser loaded' },
    ],
  },
  settings: [
    setting('signin', 'Your agent is', [
      ['signed-in', 'Signed in'],
      ['signed-out', 'Signed out'],
      ['no-scope', 'Signed in, no browser scope'],
    ]),
  ],
  ...POPPY_STAGE,
  model: (options): World => start(SIGN_INS[options.signin]!),
  shown: { ...SHOWN_START } as Shown & { logins?: boolean },
  draw: drawWorld, describe: (w, shown) => shown.logins ? sayLogins() : sayWorld(w, shown),
  events: JOIN_EVENTS,
  labels: {
    fetch: 'Fetch a help page', load: 'Open the join page', authorize: 'Authorize the code', submit: 'Submit the form',
    browse: 'Browse /orders', forge: 'Attacker: forged form', phish: 'Attacker: code by message',
  },
  next,
  bound,
  end,
  motion: (t, shown) => {
    if (t.before.last?.event === 'phish') {
      const nextTrip = t.event === 'forge' ? 'forged' : t.event === 'fetch' ? 'ticket:flight' : t.event === 'browse' ? 'request' : undefined;
      if (nextTrip) return [{during: nextTrip, absent: ['message', 'message:note']}];
    }
    // A read duplicates information; the page remains available while the agent reads it.
    if (t.event === 'authorize') return [{during: 'read', present: ['page:stub']}];
    // A submitted form consumes its page stub. Cookies are information copies and have their
    // own lifetime: the attacker's cookie stays readable while its request is sent.
    if (t.event === 'submit') return [{during: 'carried', absent: ['page:stub']}];
    if (t.event === 'phish') return [{during: 'carried:half', present: ['evil:half']}];
    if (t.event !== 'load') return [];
    const record = `row:${codeOf(t)}`;
    const emptyRack = !t.before.company.codes.some(r => ('attacker' in shown && shown.attacker) || (r.code !== ATTACK_CODE && r.code !== PHISH_CODE));
    return [...(emptyRack ? ['request'] : []), 'page:stub:flight', 'shelf:join:flight'].map(during => ({
      during, ...(during !== 'request' ? {present: [`${record}:stub`, `${record}:ring`]} : {}),
      absent: emptyRack ? ['rack:none'] : [],
    }));
  },
  runTime: ({ event }) => ({ fetch: 2.2, load: 4.15, authorize: 3.5, submit: 3.35, browse: 1.75, forge: 2.8, phish: 3.35 })[event],
  transition: (c, t, drawing) => {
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
        const read = codeSlip(drawing, { code: shortCode(t.after.page ?? '') });
        const labels = [c.from('browser'), c.from('page:stub'), c.from('agent:name')].flatMap(part => part.family().filter((m): m is Text => m instanceof Text));
        const from = readingPort(c.from('browser'), c.from('page:stub'), c.from('agent:name'), read);
        const reading = clearRoute(from, SEAL_AT, read, labels, [-8, -4.5, 8, 4.5]);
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
        return beats(c, () => pass(c, 'request', browserRequest(drawing, true), [ROAD_B_FROM, COUNTER_B], { appear: 0.2, move: 0.55, leave: 0.25 }), { fresh: FRESH, lead: BROWSER_ROAD });
      }
      // The attacker's stamped stub comes from its own browser, into yours, and is handed in at the counter alone:
      // then the Company's stub shows the empty outline where the cookie half should be, and a barrier.
      case 'forge': {
        const id = shortCode(ATTACK_CODE);
        const token = codeSlip(drawing, { code: id });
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
  narrative(say) {
    const { signIn } = this.state;
    const steps = stepsOf(signIn);
    const after = storyStates(this.state, steps.flat(), next);
    say('fetch', { send: [steps[0]],
      title: 'Two browsers know the code. Which joins?',
      line: 'The agent’s own page fetch carries its seal, never its key.',
      caption: 'Your agent can read the shop’s exchange instructions, but looking up your order is another matter. When the agent fetches a page itself, its signature identifies the visit, called a Session. It must leave out its account key, the access token. The page comes back signed out.\n\nThe 13 November 2026 draft of Poppy, the Personal Agent Protocol, lets the agent bring a browser into that visit. What if someone copies the code meant for that browser?',
    });

    const browsed = after.find(state => state.last?.event === 'browse')?.last;
    if (browsed?.event !== 'browse') throw new Error('the story has no browse');
    const signedIn = browsed.visit.via === 'session';

    say('load', { send: [steps[1]],
      title: 'A ticket torn in two',
      line: 'The page shows the code. The browser keeps the cookie.',
      caption: 'The agent opens the shop’s join page in its browser. The page shows a one-time code. In the same response the shop sets a short-lived join cookie in that browser. Page scripts can’t read it.\n\nCopy the code into another browser and the two screens could look identical. The original browser still has something the copy lacks.',
    });

    // Give both browsers the same unspent code. The first trial is the story's own submission.
    const joined = after.find(state => state.last?.event === 'submit')?.last;
    if (joined?.event !== 'submit' || joined.answer.status !== 303) throw new Error('the original browser did not join');
    const stamped = after.find(({ last }) => last?.event === 'authorize' && last.code === joined.code && last.answer.status === 204);
    if (!stamped) throw new Error('the joined code has no successful authorization');
    const other = joined.fresh;
    if (!other) throw new Error('the comparison needs a fresh browser on its first attempt');
    const code = shortCode(joined.code);
    const lacking = stamped.dropped;
    say('authorize', { send: typeof steps[2] === 'string' ? [steps[2]] : steps[2],
      title: 'Only the agent can stamp the code',
      line: lacking ? '403 with the key. The retry stamps the code for the Session alone.' : signIn === 'signed in' ? 'The browser never sees the key.' : 'The agent sends its seal alone.',
      predict: {
        prompt: `Two independent trials start with unused stamped code ${code}. Which browser joins?`,
        options: ['Original only', 'Fresh browser only', 'Both'], answer: other.status === 303 ? 'Both' : 'Original only',
      },
      caption: 'The agent reads the code from the page it opened. In a separate signed request it asks the shop to authorize that code for this Session. Think of the authorization as a stamp. The key can travel on that separate request. It never touches the browser’s road.\n\n' + (lacking
        ? 'The key lacks poppy:browser-sign-in. The shop refuses it (403 insufficient_scope). The agent retries the same code without the key and gets a stamp for the Session alone.'
        : signedIn ? 'The key includes poppy:browser-sign-in. The shop stamps the code for this Session and your account.'
          : 'The agent sends no key, so the shop stamps the code for the Session alone.'),
    });

    say('submit', { send: [steps[3]],
      title: 'Two different first attempts',
      line: `Same unused code. Original ${joined.answer.status}, fresh ${other.status}.`,
      caption: `${this.answer}.\n\nThe original browser joins with ${code} (${joined.answer.status}). Only this browser held the cookie half, and only the agent could stamp the code. The shop accepts the pair and issues a Session cookie. Start again with ${code} unused. A fresh browser gets ${other.status} because ${other.status === 400 ? other.failed.join(" and ") : "it joined"}.\n\nWhy start again? Even a failed submission spends the code. If the fresh browser goes first, the original browser loses its chance too.`,
      predict: {
        prompt: 'Can the original browser now see the account’s orders?',
        options: ['Yes', 'No'], answer: websiteAllows(browsed.visit, 'orders:read', 'applies scopes').allowed ? 'Yes' : 'No',
      },
    });

    say('browse', { send: [steps[4]],
      title: signedIn ? 'The browser joins your account' : 'The browser joins signed out',
      line: 'Both joins return 303. Which one allows access to orders?',
      caption: (signedIn
        ? 'A 303 tells us the browser joined. Here the stamp also covers signing in to account A and reading orders. The browser started with no login and can now see the jacket on your order.'
        : 'A 303 tells us the browser joined. Here the stamp covers the visit alone. The browser started with no login, so the jacket on your order stays hidden. Signing in through the agent needs poppy:browser-sign-in.') +
        '\n\nThere’s a catch on sites that can’t enforce individual permissions. Browser sign-in gives full website access there. The shop must disclose that at approval and set web.unscoped.',
    });

    say('logins', {
      shown: { attacker: false, logins: true }, draw: (_, drawing) => drawLogins(drawing),
      title: 'What if the browser was already signed in?',
      kind: 'detail',
      line: 'Watch what happens to the older login.',
      caption: 'Suppose the browser was already logged in to account B. Joining without a key leaves that login alone. Joining with a key for A replaces B with A. When the Session’s account access ends, the browser signs out. It won’t quietly go back to B.',
    });
    // The map fades out whole, then the table fades in whole: no part shrinks, since the two pictures share nothing.

    const forged = after.find(w => w.last?.event === 'forge')?.last;
    const phished = after.find(w => w.last?.event === 'phish')?.last;
    if (forged?.event !== 'forge' || phished?.event !== 'phish') throw new Error('the story needs both join attempts');
    say('forge', { send: [steps[5]],
      shown: { attacker: true }, draw: drawWorld,
      title: 'A stamped code without its cookie',
      line: `${shortCode(forged.code)} has a stamp but no matching cookie. Result ${forged.answer.status}.`,
      caption: `Suppose someone wants your browser to join their Session. They get a code of their own stamped, ${shortCode(forged.code)}, and make your browser submit it from a form on another site. The browser sends no join cookie on that cross-site submission. The shop refuses (${forged.answer.status}).`,
    });
    // And back: the table fades out, and the map, with the attacker's browser now on it, fades in.

    say('phish', { send: [steps[6]],
      title: 'A cookie without a stamp',
      line: `${shortCode(phished.code)} has a cookie but no stamp. Result ${phished.answer.status}.`,
      caption: `Now they want their browser in your Session. They open the join page, keep the cookie and send your agent a message saying “Here’s your code, ${shortCode(phished.code)}.” Your agent refuses to stamp a code from a message. It must read the code in its own browser. The attacker’s submission fails (${phished.answer.status}).`
        + '\n\nThe cookie ties the code to one browser. The stamp ties it to a Session. That second tie depends on the agent checking where the code came from.',
    });
  },
});
