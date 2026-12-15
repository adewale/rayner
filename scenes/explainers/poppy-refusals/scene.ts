import { AnimationGroup, Scene, Text, linear } from '../../../src/index.ts';
import { answerOf, stage, Machine } from '../../../explain/index.ts';
import type { ExplainerMeta, Transition } from '../../../explain/index.ts';
import { clearRoute } from '../lib/clear-route.ts';
import { POPPY_STAGE, storyPlayer, beats, flight, pass, seal } from '../lib/poppy-kit.ts';
import type { Beat } from '../lib/poppy-kit.ts';
import { REFUSAL_EVENTS, STEPS, healthy, next, respond, start, TEMPTING } from './model.ts';
import type { RefusalEvent, Trouble, World } from './model.ts';
import {
  DELEGATION_ROUTE, FIX_NAME, MCP_KEY_AT, RAIL,
  delegationToken, documentPorts, launchAt, documentToken, drawWorld, keyRoute, laneOfWorld, paceClock, sayWorld,
} from './picture.ts';
import type { Shown } from './picture.ts';

/** What lights up before a ticket or a key sets off: the lanes' lines and names. */
const LANE_PARTS = ['api', 'mcp-api', 'mcp-mcp'].flatMap((name) => [`lane:${name}:line`, `lane:${name}:name`, `lane:${name}:plate`, `lane:${name}:stop`]);
/** The remedy rail's objects and names, which light (or dim) before anything travels. */
const RAIL_PARTS = RAIL.flatMap((fix) => [`rail:${fix}`, `rail:${fix}:name`]);
/** The rail's marks of the last answer, which go before a new request sets off. */
const RAIL_MARKS = RAIL.flatMap((fix) => [`rail:${fix}:mark`, `rail:${fix}:strike`]);

// The errand of chapter 1, broken seven ways, as a machine. A trouble sends the jacket exchange (or
// the MCP sizing call) and the Company refuses it with a slip; "Agent answers" applies the one
// remedy section 7's error table names, and sends the request again. The story replays the model's
// STEPS in order, and the last step is live: eight buttons, the seven troubles and the
// agent's answer.
//
// The motion is the explanation's, built with the kit (beats, flight, pass). A request's lane
// lights, its ticket is stamped at the agent's seal and travels the lane; a refused one meets a
// barrier and the slip appears only once it has landed. An answer lights its remedy on the rail
// first, then the remedy's product comes from where it really comes from (a key from the Company's
// sign-in stop, a delegation from the agent's own systems, a fresh poppy.json from the counter, a
// fresh seal pressed at the agent), and then the same request sets off again and docks.
export default class Refusals extends Scene {
  override shown: Shown = {};

  static meta = {
    sources: [
      'https://personalagentprotocol.org/docs/1.0/spec',
      'https://www.rfc-editor.org/rfc/rfc6750',
      'https://www.rfc-editor.org/rfc/rfc8707',
      'https://www.rfc-editor.org/rfc/rfc9728',
      'https://www.rfc-editor.org/rfc/rfc6585',
    ],
    claims: [
      { says: 'the cart stays', test: 'model.test.ts: 5.5: a new Session leaves the old Session’s cart behind' },
    ],
  } satisfies ExplainerMeta;
  override state: World = start();

  override async construct() {
    this.shown = {};
    const s = stage(this, POPPY_STAGE);
    const world = s.view(drawWorld);
    const fresh = ['slip', 'ticket', 'barrier', 'outcome', 'panel', ...RAIL_MARKS];

    // Changing the number of roads is a layout replacement. The ticket may travel; the
    // road signs stay on one of the authored rows even while the two layouts cross-fade.
    this.addInvariant('lane signs cross-fade at their authored rows', (scene) => {
      const rows: Record<string, number> = { 'lane:api:name': 3, 'lane:mcp-api:name': 3.92, 'lane:mcp-mcp:name': 2.85 };
      let seen = false;
      for (const part of scene.familyMembers()) {
        if (!(part instanceof Text) || !part.key?.startsWith('lane:') || !part.key.endsWith(':name')) continue;
        if (!part.family().some(m => m.style.opacity * m.style.fillOpacity > 0.05)) continue;
        const y = rows[part.key];
        if (y === undefined || Math.abs(part.anchorPoint()[1] - y) > 1e-4)
          return `lane sign ${part.key} slides between layouts`;
        seen = true;
      }
      return seen;
    });

    /** A request sets off: its lane lights, the ticket leaves the agent's seal along the lane, and a refused one meets the barrier. */
    const request = (t: Transition<World, RefusalEvent>) => {
      const c = t.choreograph(world), { y, mcpShown } = laneOfWorld(t.after);
      // When the MCP lane comes or goes, the lanes are re-laid: cross-fade them rather than slide them.
      const relaid = mcpShown !== laneOfWorld(t.before).mcpShown;
      const relay = (): Beat[] => relaid ? [new AnimationGroup([
        ...c.keys('from').filter((k) => k.startsWith('lane:') && !c.has(k, 'to')).map((k) => c.leave(k, { runTime: 0.35 })),
        ...c.keys('to').filter((k) => k.startsWith('lane:') && !c.has(k, 'from')).map((k) => c.enter(k, {}, { runTime: 0.35 })),
      ])] : [];
      const go = flight(c, 'ticket', [launchAt(y)]);
      return beats(c, () => [...relay(), ...go()], { fresh, then: ['barrier'], lead: [...LANE_PARTS, ...RAIL_PARTS] });
    };
    /** The agent answers: the remedy lights on the rail, its product travels from where it comes from, then the request goes again and docks. */
    const answer = (t: Transition<World, RefusalEvent>) => {
      const c = t.choreograph(world), last = t.after.last!, { route, y } = laneOfWorld(t.after);
      const sendAgain = flight(c, 'ticket', [launchAt(y)], { move: 0.8 });
      const apiKey = () => flight(c, 'agent:key', keyRoute(y, c.to('lane:api:name'), c.to('agent:key')).slice(0, -1), { move: 0.9 })();
      const product = (): Beat[] => {
        switch (last.fix) {
          case 'refresh': {
            if (last.trouble !== 'mcp') return apiKey();
            const key = c.to('agent:mcp-key');
            const clearX = c.to('lane:mcp-mcp:name').box()![2] + key.width() / 2 + 0.08;
            return flight(c, 'agent:mcp-key', [[route.at(-1)![0], y], [clearX, y], [clearX, MCP_KEY_AT[1]]], { move: 0.9 })();
          }
          case 'sign-in':
            return apiKey();
          case 'fix':
            return pass(c, 'delegation', delegationToken(s.drawing), DELEGATION_ROUTE, { move: 0.7 });
          case 'new-session':
            return pass(c, 'fresh-seal', seal(s.drawing, { r: 0.42 }), DELEGATION_ROUTE, { move: 0.7 });
          case 'reread': {
            const document = documentToken(s.drawing).scale(0.75), ports = documentPorts(y);
            const labels = ['agent:name', 'lane:api:name', 'lane:mcp-api:name', 'lane:mcp-mcp:name', 'agent:mcp-key:name']
              .filter(key => c.has(key, 'from')).map(key => c.from(key));
            return pass(c, 'document', document, clearRoute(ports[0], ports[1], document, labels, this.frame.box()!), { move: 0.8 });
          }
          case 'wait':
            // Time passes: the Company's clock empties, one number followed from full to none, before the agent sends again.
            return [c.follow({ from: 1, to: 0, draw: (v: number) => [paceClock(s.drawing, v)] }, { targets: ['slip:clock'], runTime: 1.4, rateFunc: linear })];
          default:
            return [];
        }
      };
      return beats(c, () => [...product(), ...sendAgain()], { fresh: ['ticket', 'barrier', 'outcome', 'panel', 'slip:leader', 'slip:ring'], lead: RAIL_PARTS });
    };
    const machine = new Machine(this, {
      events: REFUSAL_EVENTS,
      labels: {
        expire: 'Token expires', 'read-only': 'Approve read only', delegation: 'Delegation expires', end: 'Session ends',
        'old-copy': 'Old poppy.json', 'too-fast': 'Send too fast', mcp: 'Ask the MCP server', answer: 'Agent answers',
      },
      next,
      views: [world],
      motion: ({event, before, after}) => {
        const lane = laneOfWorld(after).mcpShown ? 'mcp-mcp' : 'api';
        const context = [`lane:${lane}:line`, `lane:${lane}:name`, 'agent:station', 'agent:name'];
        const rules = [{view: world, during: 'ticket:flight', present: context, clearText: [`lane:${lane}:name`, 'agent:name']}];
        if (event !== 'answer') return rules;
        switch (after.last?.fix) {
          case 'refresh': case 'sign-in':
            rules.push({view: world, during: after.last.trouble === 'mcp' ? 'agent:mcp-key:flight' : 'agent:key:flight',
              present: [...context, ...(after.last.trouble === 'mcp' && before.mcpKey ? ['agent:mcp-key:name'] : [])],
              clearText: [`lane:${lane}:name`, 'agent:name']});
            break;
          case 'fix': rules.push({view: world, during: 'delegation', present: ['agent:station', 'agent:name'], clearText: ['agent:name']}); break;
          case 'new-session': rules.push({view: world, during: 'fresh-seal', present: ['agent:station', 'agent:name'], clearText: ['agent:name']}); break;
        }
        return rules;
      },
      runTime: ({ event }) => event === 'answer' ? 3.4 : 2.85,
      transition: (t) => t.event === 'answer' ? answer(t) : request(t),
    });
    const { after, play } = storyPlayer(machine, STEPS);
    const answered = (trouble: Trouble) => {
      const result = after.find(w => w.last?.trouble === trouble && w.last.fix);
      const last = result?.last;
      if (!result || !last?.fix || !last.again) throw new Error(`The story needs an answer to ${trouble}`);
      return { cart: result.cart, reply: last.reply, fix: last.fix, again: last.again };
    };
    const expired = answered('expire');

    await this.step('turned-back', {
      title: 'The shop refuses your jacket exchange',
      line: 'Keep what still works. Which repair would you try first?',
      caption: `Your AI agent asks the shop to exchange a jacket. Poppy, the Personal Agent Protocol, separates two proofs. A signed seal identifies the agent and the Session that holds your cart. An access token is the key to your account. The key expired overnight. The seal is good and the agent still holds a valid refresh token. Before looking at the error number, decide what you can save.`,
      predict: {
        options: [FIX_NAME.refresh, FIX_NAME['sign-in'], FIX_NAME['new-session']],
        answer: FIX_NAME[expired.fix],
      },
    });
    await s.enter(world, { describe: () => sayWorld(this.state, this.shown) });
    await play();

    const bare = healthy('exchange', { token: false });
    const noToken = respond(bare.request, bare.company);
    await this.step('slip', {
      title: 'Replace the key, keep the Session',
      line: `${expired.reply.status} ${expired.reply.error} lets this agent refresh.`,
      predict: {
        prompt: 'Try the same exchange without an access token. Which permission will the shop request?',
        options: ['orders:read', 'orders:write'], answer: noToken.needs!,
      },
      caption: `A refresh token lets the agent get a new key for permissions you already approved. The agent retries in the same Session. The cart stays put and the shop answers ${expired.again.status}. ${answerOf(this)}. If you had disconnected the agent, the refresh would fail and the agent would continue signed out.`,
    });
    await play();

    const scope = answered('read-only').reply;
    await this.step('scope', {
      title: 'What if you approved reading alone?',
      line: `${scope.status} asks for ${scope.needs}.`,
      caption: `Without a token, the shop answers ${noToken.status} and asks for ${noToken.needs}. This ${noToken.status} has no error code. The expired token got ${expired.reply.error}. Now send a valid read-only token. The shop still needs ${scope.needs} and answers ${scope.status} ${scope.error}. Refreshing cannot add permission you withheld. To keep reading and start writing, the agent must ask you for both orders:read and orders:write.`,
    });
    await play();

    const delegation = answered('delegation'), ended = answered('end');
    await this.step('seal', {
      title: 'First 400. An expired delegation',
      line: `${delegation.reply.error} → ${delegation.again.status}. Cart ${delegation.cart ? 'kept' : 'lost'}.`,
      caption: 'A delegation is the agent’s signed promise that a temporary key can sign requests for it. That promise expired. Changing the Session ID would leave the signature problem untouched. The agent renews the delegation and signs again in the same Session, keeping the cart.',
    });
    await play();

    await this.step('why-400', {
      title: 'What would a 401 cost?',
      line: 'This OAuth library would discard a good token.',
      predict: {
        prompt: `Another 400, now ${ended.reply.error}. The seal is valid. Which repair works?`,
        options: [FIX_NAME.fix, FIX_NAME.refresh, FIX_NAME['new-session']],
        answer: FIX_NAME[ended.fix],
      },
      caption: 'In our example the library treats 401 as a bad access token. Here the agent can keep the token and repair the signature. If the Session itself has ended, would signing again recover its cart?',
    });
    await s.change({ shown: { whatIf: true }, runTime: 0.8 });

    await this.step('ended', {
      title: 'Second 400. An ended Session',
      line: `${ended.reply.error} → ${ended.again.status}. Cart ${ended.cart ? 'kept' : 'lost'}.`,
      caption: 'Both retries succeed. Repairing a signature keeps the cart. Here the seal is fine, but the old Session ended, taking its cart with it. The agent starts another Session and tries once more. A second session_ended stops the retry, so the two sides cannot loop forever.',
    });
    this.shown = {};
    await play();

    await this.step('version', {
      title: 'Third 400. An old copy of poppy.json',
      line: `${answered('old-copy').reply.error} means check the advertised versions.`,
      caption: 'The agent sent version 0.4. It fetches poppy.json uncached and chooses 1.0. A Session keeps its version, so this change requires a new Session. Three 400s, three different first moves.',
    });
    await play();

    const door = answered('mcp').reply;
    await this.step('one-door', {
      title: 'The right key for one service',
      line: 'An invalid token can still work elsewhere.',
      caption: `The shop’s sizing tool runs on a separate service, an MCP server. The token for the orders API has the right permission but the wrong destination. The server replies ${door.status} ${door.error} with a link to its metadata. Your approval covers both services, so the agent requests a token for this URL and keeps the old one for the orders API.`,
    });
    await play();

    const pace = answered('too-fast').reply;
    await this.step('pace', {
      title: 'When the right move is to wait',
      line: 'Try each 400 from the start. Can you keep the cart?',
      caption: `The shop answers ${pace.status}. Retry-After tells the agent to wait at least ${pace.retryAfter} seconds. Now break the exchange yourself. Predict the remedy, then press Agent answers. The rail explains why an alternative such as ${FIX_NAME[TEMPTING['too-fast']]} fails here.`,
    });
    await play();
  }
}
