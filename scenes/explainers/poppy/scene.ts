import { AnimationGroup } from '../../../src/index.ts';
import { setting, explain } from '../../../explain/index.ts';
import { POPPY_STAGE, beats, carry, flight, pass } from '../lib/poppy-kit.ts';
import { POPPY_EVENTS, STEPS, agentRequest, answer, next, start } from './model.ts';
import type { Scope, World } from './model.ts';
import { DOCUMENT_ROUTE, LANES, LANE_Y, REQUEST_TOKEN_SCALE, SEAL_AT, THIEF_FROM, documentToken, drawWorld, keyRoute, routeOf, sayWorld } from './picture.ts';
import type { Lane } from './picture.ts';

/** What lights up before a ticket or a key sets off: the lanes' lines and names. */
const LEAD = LANES.flatMap((name) => [`lane:${name}:line`, `lane:${name}:name`]);
/** What belongs to the last event, and goes before the next one moves: the ticket, the barrier, the answer, the step's object, the closed door. */
const FRESH = ['answer:', 'ticket', 'barrier', 'exhibit:', 'door:'];
/** A ticket travels as a compact token, under the lane names, and gives way to the full ticket where it lands. */
const TOKEN = { scale: REQUEST_TOKEN_SCALE };
/** The lane whose level run is at this height. */
const laneOf = (y: number): Lane => LANES.find((name) => Math.abs(LANE_Y[name] - y) < 0.01)!;

const APPROVALS: Record<string, readonly Scope[]> = { 'read-write': ['orders:read', 'orders:write'], 'read-only': ['orders:read'] };

// One errand, the jacket exchange of the specification's examples, as a machine: reading
// poppy.json, each request, sign-in and sign-out is an event of the model, the picture is a view of
// its state, and the last step is live. The story is the model's STEPS, replayed step by step.
//
// The motion is the explanation's, built with the series' kit (beats, flight, pass): poppy.json
// crosses from the Company to the agent before the lanes it lists are drawn; a request's lane lights,
// then its ticket is stamped at the agent's seal and travels the lane, and a refused one meets a
// barrier; the key comes to the agent from the Company's sign-in stop, where the User approved it,
// and goes back there at sign-out; a thief's ticket rises onto the lane from outside the agent's
// network. The answer appears only once the ticket has landed. Each is an authored transition, so
// a reader's own presses at the live step move as the story's do, and rayner check plays every one
// from every state.
export default explain({
  meta: {
    sources: [
      'https://personalagentprotocol.org/docs/1.0/spec',
      'https://www.rfc-editor.org/rfc/rfc6749',
      'https://www.rfc-editor.org/rfc/rfc9449',
    ],
    claims: [
      { says: 'signs each Session request', test: 'model.test.ts: every request the agent sends carries a Session header' },
      { says: 'never grants account access', test: 'model.test.ts: a Session header never grants account access' },
    ],
  },
  settings: [
    setting('approve', 'You approve', [['read-write', 'Read and write'], ['read-only', 'Read only']]),
  ],
  ...POPPY_STAGE,
  model: (options): World => start(APPROVALS[options.approve]!),
  // The last picture keeps the signed-out Session; the reader's own errand
  // starts before discovery, so every step of the promised protocol is available.
  liveStart: 'start',
  events: POPPY_EVENTS,
  labels: {
    discover: 'Read poppy.json', cart: 'Add to cart', browse: 'Browse the site', chat: 'Ask about sizes',
    exchange: 'Exchange the jacket', 'sign-in': 'Sign in', thief: 'Thief replays the token', 'sign-out': 'Sign out',
  },
  next,
  draw: drawWorld,
  describe: sayWorld,
  motion: ({ event, before, after }) => {
    // These objects explain one completed event. Even an unchanged word belongs to that
    // event, while the station and counter remain the reference for the next journey.
    const absent = ['exhibit:asked', 'exhibit:mark', 'exhibit:name', 'exhibit:gloss', 'answer:phrase', 'answer:meaning'];
    const present = ['agent:name', 'counter:sign'];
    if (event === 'discover' && !before.found)
      return [{ during: 'document', present, absent: [...absent, 'door:barrier', 'door:words'] }];
    if (after.last?.kind === 'request')
      return [{ during: 'ticket:flight', present: [...present, ...LANES.map(name => `lane:${name}:name`)], absent }];
    if (event === 'sign-in' || event === 'sign-out')
      return [{ during: event === 'sign-in' ? 'agent:key:flight' : 'agent:key:return', present, absent,
        clearText: ['counter:sign', ...LANES.map(name => `lane:${name}:name`)] }];
    return [];
  },
  runTime: ({ event }) => (event === 'sign-out' ? 2.1 : event === 'discover' ? 2.7 : event === 'exchange' || event === 'thief' ? 2.5 : 2.2),
  transition: (c, t, drawing) => {
    if (t.event === 'discover') {
      // The file crosses first, then the lanes it lists are drawn.
      return beats(c, () => {
        const lanes = LANES.map((name) => c.enter(`lane:${name}:line`, { create: true }, { runTime: 0.6 }));
        return [...pass(c, 'document', documentToken(drawing), DOCUMENT_ROUTE), new AnimationGroup(lanes)];
      }, { fresh: FRESH });
    }
    if (t.event === 'sign-in')
      return beats(c, flight(c, 'agent:key', keyRoute().slice(0, -1), { scale: 0.5 }), { lead: LEAD, fresh: FRESH });
    if (t.event === 'sign-out')
      return beats(c, () => carry(c, 'agent:key:return', 'agent:key', [...keyRoute()].reverse().slice(1), {
        token: c.from('agent:key').copy().scale(0.5), appear: 0.2, move: 0.9, leave: 0.25,
      }), { lead: LEAD, fresh: FRESH });
    // A thief's ticket starts under the map. The agent's ticket starts on the seal and follows its lane.
    const path = t.event === 'thief' ? [THIEF_FROM] : [SEAL_AT, ...routeOf(laneOf(c.to('ticket').center()[1]!)).slice(1, 3)];
    return beats(c, flight(c, 'ticket', path, TOKEN), { then: ['barrier'], lead: LEAD, fresh: FRESH });
  },
  narrative(say) {
    const scopes = this.state.approves.join(' and ');
    const wordsFor = (stops: Readonly<Record<string, World>>) => {
      const reply = (world: World) => {
        if (world.last?.kind !== 'request') throw new Error('Expected a request');
        return world.last.answer;
      };
      const challenge = reply(stops.challenge!), both = reply(stops.both!), thief = reply(stops.thief!);
      const made = both.status === 200;
      // These hypothetical requests never travel. Ask what each would read at the two stops.
      const signedOut = stops['sign-out']!;
      const beforeRead = answer(agentRequest(stops.both!, 'order')).status;
      const afterRead = answer(agentRequest(signedOut, 'order')).status;
      const retry = answer(agentRequest(signedOut, 'exchange'));
      return {
        errand: {
          title: 'Does signing out empty the cart?',
          line: 'One jacket is in the cart. The other is on a paid order.',
          caption:
            'Your new jacket is too small. You ask your AI agent to put a medium in the cart at example.com and arrange an exchange for the jacket you bought. Once it’s done, you’ll sign the agent out. Which jacket will the shop still let it see?\n\nFollow the two jackets through a shop using the 13 November 2026 draft of Poppy, the Personal Agent Protocol.',
        },
        discover: {
          title: 'Where does an agent start?',
          kind: 'detail' as const,
          line: 'One file lists the ways in.',
          caption:
            'At example.com/.well-known/poppy.json the shop publishes a directory for agents. It lists ways to call the shop’s software directly through an API, browse its website or talk to its AI. A separate lookup finds the sign-in service. The agent checks that the file names the domain that served it and that the sign-in service lists that domain too. Poppy calls the shop the Company.',
        },
        seal: {
          title: 'The medium goes into the cart',
          line: 'Can the agent now change your order?',
          caption: 'The agent adds the medium through the API without signing you in. How can the shop keep your cart apart from everyone else’s?\n\nThe agent signs a little record called a Session header. Think of it as a seal on the request. The signature identifies the agent. Inside are a User ID, your nickname at this shop, and a Session ID, the number of this visit. The shop files the cart under that number.',
        },
        lanes: {
          title: 'The jacket turns up on the website',
          kind: 'detail' as const,
          line: 'The website and the chat join the same Session.',
          caption:
            'Your agent opens the website in a browser. A one-time code lets the browser join the same Session. There’s the medium, already in the cart. The agent can even ask the shop’s AI about sizes in that Session. Each chat message says whether a person or an AI wrote it.\n\nSo the shop recognizes the visit wherever the agent goes. Is that enough to exchange the jacket?',
        },
        challenge: {
          title: 'The shop knows the agent and still refuses',
          line: `Exchange refused: ${challenge.status}, it needs ${challenge.needs}.`,
          caption: `The jacket you bought is on a paid order. Anyone can start a visit, so a Session header never grants account access. Under the draft the shop accepts the seal and must still reply ${challenge.status}. It asks for ${challenge.needs}, permission to change orders. Poppy calls a permission like this a scope.\n\n${this.answer}.`,
        },
        approve: {
          title: 'You choose what the agent can do',
          line: `You approve ${scopes}. Will the shop accept the exchange now?`,
          predict: { options: ['Accept', 'Refuse'], answer: made ? 'Accept' : 'Refuse' },
          caption: `On the shop’s own sign-in page you approve ${scopes}. Your password stays with the shop. The agent receives an access token, a key with one tooth for each permission you granted.\n\nThe agent now holds the key. The shop has yet to see it on a request in this Session.`,
        },
        both: {
          title: made ? 'The shop makes the exchange' : 'The agent can read the order but can’t change it',
          line: made ? `${both.status}: the exchange is made.` : `${both.status}: the key lacks ${both.needs}.`,
          predict: {
            prompt: 'After sign-out, which can the agent still see?',
            options: ['Cart', 'Order', 'Both', 'Neither'],
            answer: signedOut.cart ? (afterRead === 200 ? 'Both' : 'Cart') : (afterRead === 200 ? 'Order' : 'Neither'),
          },
          caption: `The agent tries the exchange again, this time with a fresh seal and the key. Presenting the key links this visit to your account. An order lookup would now succeed (${beforeRead}). ${
            made
              ? `The exchange succeeds too (${both.status}) because you granted orders:write.`
              : `The shop refuses the exchange (${both.status} ${both.error}). The key lacks ${both.needs}.`
          }\n\nThis example checks permissions. A shop may still need your approval of the exact terms.`,
        },
        thief: {
          title: 'The thief signs with the wrong seal',
          kind: 'detail' as const,
          line: `${thief.status} ${thief.error}: the key belongs to another seal.`,
          caption: `Suppose a thief copies the key. The shop issued it to agent.example, but the thief signs the request as a different agent. The shop spots the mismatch and replies ${thief.status} ${thief.error}. An exact copy of the whole signed request is a different risk. It may still work briefly at the original address.`,
        },
        'sign-out': {
          title: 'The medium is still in the cart',
          line: `Same cart. Read ${beforeRead} → ${afterRead}. Exchange ${both.status} → ${retry.status}.`,
          caption: `You sign the agent out. It signs fresh requests as before, but now it has no account key. Reading the order goes from ${beforeRead} to ${afterRead}. Another exchange gets ${retry.status}.\n\nThe shop can still find the medium. This shop keeps carts by Session, and the visit number hasn’t changed. You ended the agent’s permission to act on your account. You didn’t end its visit.`,
        },
      };
    };
    for (const { id, send } of STEPS) say(id, { send, words: stops => wordsFor(stops)[id] });
  },
});
