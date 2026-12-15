import { AnimationGroup, Scene } from '../../../src/index.ts';
import { answerOf, setting, settingsOf, stage, Machine } from '../../../explain/index.ts';
import type { ExplainerMeta } from '../../../explain/index.ts';
import { POPPY_STAGE, beats, carry, flight, pass, storyPlayer } from '../lib/poppy-kit.ts';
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
export default class Poppy extends Scene {
  static meta = {
    sources: [
      'https://personalagentprotocol.org/docs/1.0/spec',
      'https://www.rfc-editor.org/rfc/rfc6749',
      'https://www.rfc-editor.org/rfc/rfc9449',
    ],
    claims: [
      { says: 'signs each Session request', test: 'model.test.ts: every request the agent sends carries a Session header' },
      { says: 'never grants account access', test: 'model.test.ts: a Session header never grants account access' },
    ],
  } satisfies ExplainerMeta;
  static settings = [
    setting('approve', 'You approve', [['read-write', 'Read and write'], ['read-only', 'Read only']]),
  ];
  override state: World = start(APPROVALS[settingsOf(this, Poppy).approve]!);

  override async construct() {
    const scopes = this.state.approves.join(' and ');
    // No heading on the stage: the picture takes the stage's full height, so its words read on a
    // phone; the page prints each step's title and line under the picture.
    const s = stage(this, POPPY_STAGE);
    const world = s.view(drawWorld);

    const machine = new Machine(this, {
      // The last picture keeps the signed-out Session; the reader's own errand
      // starts before discovery, so every step of the promised protocol is available.
      liveStart: 'start',
      events: POPPY_EVENTS,
      labels: {
        discover: 'Read poppy.json', cart: 'Add to cart', browse: 'Browse the site', chat: 'Ask about sizes',
        exchange: 'Exchange the jacket', 'sign-in': 'Sign in', thief: 'Thief replays the token', 'sign-out': 'Sign out',
      },
      next,
      views: [world],
      motion: ({event, before, after}) => {
        // These objects explain one completed event. Even an unchanged word belongs to that
        // event, while the station and counter remain the reference for the next journey.
        const absent = ['exhibit:asked', 'exhibit:mark', 'exhibit:name', 'exhibit:gloss', 'answer:phrase', 'answer:meaning'];
        const present = ['agent:name', 'counter:sign'];
        if (event === 'discover' && !before.found)
          return [{view: world, during: 'document', present, absent: [...absent, 'door:barrier', 'door:words']}];
        if (after.last?.kind === 'request')
          return [{view: world, during: 'ticket:flight', present: [...present, ...LANES.map(name => `lane:${name}:name`)], absent}];
        if (event === 'sign-in' || event === 'sign-out')
          return [{view: world, during: event === 'sign-in' ? 'agent:key:flight' : 'agent:key:return', present, absent,
            clearText: ['counter:sign', ...LANES.map(name => `lane:${name}:name`)]}];
        return [];
      },
      runTime: ({ event }) => (event === 'sign-out' ? 2.1 : event === 'discover' ? 2.7 : event === 'exchange' || event === 'thief' ? 2.5 : 2.2),
      transition: (t) => {
        const c = t.choreograph(world);
        if (t.event === 'discover') {
          // The file crosses first, then the lanes it lists are drawn.
          return beats(c, () => {
            const lanes = LANES.map((name) => c.enter(`lane:${name}:line`, { create: true }, { runTime: 0.6 }));
            return [...pass(c, 'document', documentToken(s.drawing), DOCUMENT_ROUTE), new AnimationGroup(lanes)];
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
    });
    const { after, play } = storyPlayer(machine, STEPS);
    const requests = after.flatMap(({ last }) => last?.kind === 'request' ? [last] : []);
    const challenge = requests.find(r => r.op === 'exchange' && !r.token)!.answer;
    const both = requests.find(r => r.op === 'exchange' && r.token)!.answer;
    const thief = requests.find(r => r.by === 'thief')!.answer;

    await this.step('errand', {
      title: 'Does signing out empty the cart?',
      line: 'Follow one jacket, one agent and one cart.',
      caption:
        'Your agent puts a medium in the cart at example.com and asks to exchange your jacket. Then you sign out. Will the shop remember the medium? Will it let the same agent change your order? Watch what the shop learns at each step of Poppy, the Personal Agent Protocol.',
    });
    await s.enter(world, { describe: () => sayWorld(this.state) });

    await this.step('discover', {
      title: 'First, the shop says how to reach it',
      kind: 'detail',
      line: 'One file lists the ways in.',
      caption:
        'The agent fetches example.com/.well-known/poppy.json. The file names three ways to work with the shop, called the Company in Poppy. The agent can call its APIs, use its website or chat with its AI. A separate lookup finds the sign-in service, the fourth lane. The agent checks that the file names the domain that served it and that the sign-in service lists that domain too.',
    });
    await play();

    await this.step('seal', {
      title: 'The medium goes into the cart',
      line: 'Can the agent now change your order?',
      caption: `The shop checks the agent’s signature on the Session header, drawn as a seal. The Session ID lets it find this cart again. The User ID is your nickname here. So far the agent has supplied no account credentials. ${answerOf(this)}.`,
    });
    await play();

    await this.step('lanes', {
      title: 'One Session, three lanes',
      kind: 'detail',
      line: 'The website and the chat join the same Session.',
      caption:
        'A fresh seal identifies the same agent on each lane. The agent’s browser joins the Session with a one-time code, so the website sees the same visitor and the same cart. In the chat, the Company’s own agent answers a question about sizes, and each message says whether a person or an AI wrote it. Look at what the Company knows: the Session has not changed.',
    });
    await play();

    await this.step('challenge', {
      title: 'A seal is not a key',
      line: `Exchange refused: ${challenge.status}, it needs ${challenge.needs}.`,
      caption: `Adding to a cart needed no account. Exchanging the jacket changes an existing order. The shop accepts the seal but replies ${challenge.status}, asking for ${challenge.needs}. That permission is called a scope. A Session header never grants account access. Who can grant it?`,
    });
    await play();

    await this.step('approve', {
      title: 'You hand over a key, not your password',
      line: `You approve ${scopes}. Will the shop accept the exchange now?`,
      predict: { options: ['Accept', 'Refuse'], answer: both.status === 200 ? 'Accept' : 'Refuse' },
      caption: `On the shop’s own page you approve ${scopes}. The shop issues an access token, drawn as a key with one tooth per granted scope. The agent gets this key without learning your password. Look at the shop’s record. The cart is still there and the account still says “not linked”. The shop links it to your account when the agent presents the key.`,
    });
    await play();

    const made = both.status === 200;
    const signedIn = after.find(w => w.last?.kind === 'request' && w.last.op === 'exchange' && w.last.token)!;
    const signedOut = after.at(-1)!;
    const read = (world: World) => answer(agentRequest(world, 'order')).status;
    await this.step('both', {
      title: made ? 'Seal and key together' : 'A key cut for reading cannot exchange',
      line: made ? `${both.status}: the exchange is made.` : `${both.status}: the key lacks ${both.needs}.`,
      predict: {
        prompt: 'After sign-out, which can the agent still see?',
        options: ['Cart', 'Order', 'Both', 'Neither'],
        answer: signedOut.cart ? (read(signedOut) === 200 ? 'Both' : 'Cart') : (read(signedOut) === 200 ? 'Order' : 'Neither'),
      },
      caption: `The same exchange got ${challenge.status} with a seal alone. Presenting the key links the Session to your account. Reading the order would get ${read(signedIn)}. ${
        made
          ? 'Write permission covers this change. This shop models the scope check and leaves approval of exact terms open.'
          : `Reading an order gives no permission to change it. Even for another item on that order the agent would need ${both.needs}. This shop leaves approval of exact terms open.`
      }`,
    });
    await play();

    await this.step('thief', {
      title: 'A stolen key will not turn',
      kind: 'detail',
      line: `${thief.status} ${thief.error}: the key belongs to another seal.`,
      caption: `Suppose a thief copies the key. It has to send it under a seal of its own, and the Company sees a key issued to agent.example arriving under another agent’s seal: ${thief.status} ${thief.error}. What the Company knows does not change. A whole request copied in transit could be replayed to the same address for a short time, which is why the agent signs a fresh seal for each request.`,
    });
    await play();

    const retry = answer(agentRequest(signedOut, 'exchange'));
    await this.step('sign-out', {
      title: 'Take the key back, keep the Session',
      line: `Same cart. Read ${read(signedIn)} → ${read(signedOut)}. Exchange ${both.status} → ${retry.status}.`,
      caption: `The key is gone. The shop still recognises the seal and keeps the medium in this Session’s cart. A fresh exchange request would get ${retry.status}, just as it did before approval. Change “You approve”. Which of the four results changes?`,
    });
    await play();
  }
}
