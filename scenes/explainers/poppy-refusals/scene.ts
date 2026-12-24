import { AnimationGroup, Text, linear } from '../../../src/index.ts';
import { explain } from '../../../explain/index.ts';
import type { Choreography, DrawContext, Transition } from '../../../explain/drawing.ts';
import { clearRoute } from '../lib/clear-route.ts';
import { POPPY_STAGE, storyStates, beats, flight, pass, seal } from '../lib/poppy-kit.ts';
import type { Beat } from '../lib/poppy-kit.ts';
import { REFUSAL_EVENTS, STEPS, healthy, next, respond, start } from './model.ts';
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
const fresh = ['slip', 'ticket', 'barrier', 'outcome', 'panel', ...RAIL_MARKS];

/** A request sets off: its lane lights, the ticket leaves the agent's seal along the lane, and a refused one meets the barrier. */
const request = (c: Choreography, t: Pick<Transition<World, RefusalEvent>, 'after' | 'before'>) => {
  const { y, mcpShown } = laneOfWorld(t.after);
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
const answer = (c: Choreography, t: Pick<Transition<World, RefusalEvent>, 'after' | 'before'>, drawing: DrawContext) => {
  const last = t.after.last!, { route, y } = laneOfWorld(t.after);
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
        return pass(c, 'delegation', delegationToken(drawing), DELEGATION_ROUTE, { move: 0.7 });
      case 'new-session':
        return pass(c, 'fresh-seal', seal(drawing, { r: 0.42 }), DELEGATION_ROUTE, { move: 0.7 });
      case 'reread': {
        const document = documentToken(drawing).scale(0.75), ports = documentPorts(y);
        const labels = ['agent:name', 'lane:api:name', 'lane:mcp-api:name', 'lane:mcp-mcp:name', 'agent:mcp-key:name']
          .filter(key => c.has(key, 'from')).map(key => c.from(key));
        return pass(c, 'document', document, clearRoute(ports[0], ports[1], document, labels, [-8, -4.5, 8, 4.5]), { move: 0.8 });
      }
      case 'wait':
        // Time passes: the Company's clock empties, one number followed from full to none, before the agent sends again.
        return [c.follow({ from: 1, to: 0, draw: (v: number) => [paceClock(drawing, v)] }, { targets: ['slip:clock'], runTime: 1.4, rateFunc: linear })];
      default:
        return [];
    }
  };
  return beats(c, () => [...product(), ...sendAgain()], { fresh: ['ticket', 'barrier', 'outcome', 'panel', 'slip:leader', 'slip:ring'], lead: RAIL_PARTS });
};

export default explain({
  meta: {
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
  },
  ...POPPY_STAGE,
  model: (): World => start(),
  shown: {} as Shown,
  draw: drawWorld, describe: sayWorld,
  events: REFUSAL_EVENTS,
  labels: {
    expire: 'Token expires', 'read-only': 'Approve read only', delegation: 'Delegation expires', end: 'Session ends',
    'old-copy': 'Old poppy.json', 'too-fast': 'Send too fast', mcp: 'Ask the MCP server', answer: 'Agent answers',
  },
  next,
  motion: ({event, before, after}) => {
    const lane = laneOfWorld(after).mcpShown ? 'mcp-mcp' : 'api';
    const context = [`lane:${lane}:line`, `lane:${lane}:name`, 'agent:station', 'agent:name'];
    const rules = [{during: 'ticket:flight', present: context, clearText: [`lane:${lane}:name`, 'agent:name']}];
    if (event !== 'answer') return rules;
    switch (after.last?.fix) {
      case 'refresh': case 'sign-in':
        rules.push({during: after.last.trouble === 'mcp' ? 'agent:mcp-key:flight' : 'agent:key:flight',
          present: [...context, ...(after.last.trouble === 'mcp' && before.mcpKey ? ['agent:mcp-key:name'] : [])],
          clearText: [`lane:${lane}:name`, 'agent:name']});
        break;
      case 'fix': rules.push({during: 'delegation', present: ['agent:station', 'agent:name'], clearText: ['agent:name']}); break;
      case 'new-session': rules.push({during: 'fresh-seal', present: ['agent:station', 'agent:name'], clearText: ['agent:name']}); break;
    }
    return rules;
  },
  runTime: ({ event }) => event === 'answer' ? 3.4 : 2.85,
  transition: (c, t, drawing) => t.event === 'answer' ? answer(c, t, drawing) : request(c, t),
  narrative(say) {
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

    const after = storyStates(this.state, STEPS.flat(), next);
    say('turned-back', { send: [STEPS[0]],
      title: 'Can the agent fix the exchange and keep the cart?',
      line: 'Keep what still works. Which repair would you try first?',
      caption: 'A medium jacket is waiting in your cart. Overnight your agent tries to arrange an exchange for the jacket you bought. The shop says no. Starting over would mean leaving that cart behind.\n\nHere, under the 13 November 2026 draft of Poppy, the Personal Agent Protocol, each visit is a Session. The agent’s seal, its signed record of the visit, still checks out. Its key to your account, an access token, has expired.',
      predict: {
        options: [FIX_NAME.refresh, FIX_NAME['sign-in'], FIX_NAME['new-session']],
        answer: FIX_NAME.refresh,
      },
    });
    const answered = (trouble: Trouble) => {
      const result = after.find(w => w.last?.trouble === trouble && w.last.fix);
      const last = result?.last;
      if (!result || !last?.fix || !last.again) throw new Error(`The story needs an answer to ${trouble}`);
      return { cart: result.cart, reply: last.reply, fix: last.fix, again: last.again };
    };
    const expired = answered('expire');
    if (expired.fix !== 'refresh') throw new Error('The expired token must be repaired by refreshing it');

    const bare = healthy('exchange', { token: false });
    const noToken = respond(bare.request, bare.company);
    say('slip', { send: [STEPS[1]],
      title: 'Replace the key, keep the Session',
      line: `${expired.reply.status} ${expired.reply.error} lets this agent refresh.`,
      predict: {
        prompt: 'Suppose the agent sends the same exchange without its key. Which permission will the shop request?',
        options: ['orders:read', 'orders:write'], answer: noToken.needs!,
      },
      caption: `The shop replied ${expired.reply.status} ${expired.reply.error}. Your agent still has a refresh token. It trades that in for a fresh key with the permissions you already approved. The exchange succeeds (${expired.again.status}). The cart stays with the Session, medium and all.\n\nIf you’d disconnected the agent, the refresh would fail and it would stay signed out. ${this.answer}.`,
    });

    const scope = answered('read-only').reply;
    say('scope', { send: STEPS[2],
      title: 'Can a fresh key do more?',
      line: `${scope.status} asks for ${scope.needs}.`,
      caption: `Suppose the agent sends the same exchange with no key. The shop replies ${noToken.status} and asks for ${noToken.needs}, the permission to change orders, with no error code. The expired key got ${expired.reply.error}. With a valid read-only key the shop still needs ${scope.needs} and replies ${scope.status} ${scope.error}.\n\nA refresh renews only what you approved. The agent needs a new sign-in asking for both permissions. If you signed out, it must wait for you to ask.`,
    });

    const delegation = answered('delegation'), ended = answered('end');
    say('expired-delegation', { send: [STEPS[3][0]],
      title: 'Something else can expire',
      line: 'The key still works and the Session is open.',
      predict: {
        options: ['Delegation and seal', 'Key', 'Session'],
        answer: 'Delegation and seal',
      },
      caption: 'Imagine the key is good and the Session is still open. The shop replies 400 invalid_session. It sounds as if the Session is over. But the agent seals each request under a short-lived permission, called a delegation, and that just ran out.',
    });
    say('seal', { send: [STEPS[3][1]],
      title: 'A new Session would fail too',
      line: `${delegation.reply.error} → ${delegation.again.status}. Cart ${delegation.cart ? 'kept' : 'lost'}.`,
      caption: `The agent would seal a new Session’s requests under the same expired delegation. So it renews the delegation and signs again. The shop accepts the request (${delegation.again.status}). The Session stays open and the cart still holds the medium.`,
    });

    say('why-400', {
      title: 'What would a 401 cost?',
      line: 'This OAuth library would discard a good key.',
      predict: {
        prompt: `Another 400, now ${ended.reply.error}. The seal is valid. Which repair works?`,
        options: [FIX_NAME.fix, FIX_NAME.refresh, FIX_NAME['new-session']],
        answer: FIX_NAME[ended.fix],
      },
      caption: 'Suppose the shop had sent 401 for that bad seal. The OAuth library in this example treats 401 as a signal to discard the key. The agent would have thrown out a perfectly good one. A 400 lets it keep the key while it checks the error name.',
      shown: { whatIf: true },
    });

    say('ended', { send: STEPS[4],
      shown: {},
      title: 'Another 400, this time without the cart',
      line: `${ended.reply.error} → ${ended.again.status}. Cart ${ended.cart ? 'kept' : 'lost'}.`,
      caption: `This time the error says ${ended.reply.error}. The seal is fine. The shop really has ended the Session, so signing again would prove nothing new. The agent starts a new Session and retries once.\n\nCompare the receipts. The repair for ${delegation.reply.error} got ${delegation.again.status}. This one gets ${ended.again.status}. Both exchanges succeeded. The first kept the cart. The second lost it. That’s why it matters which part of a failed request the agent replaces.`,
    });

    // Three more refusals, each with its own remedy: details, so the reading path ends on the two receipts.
    say('version', { send: STEPS[5],
      title: 'A third 400 sends the agent back to the directory',
      kind: 'detail',
      line: `${answered('old-copy').reply.error} means check the advertised versions.`,
      caption: `The agent used version 0.4 from an old copy of the shop’s directory, poppy.json. The shop replies 400 ${answered("old-copy").reply.error}. A new Session using 0.4 would fail again.\n\nThe agent fetches a fresh copy and finds version 1.0. Each Session uses one version throughout, so now it makes sense to start a new one and try again.`,
    });

    const door = answered('mcp').reply;
    say('one-door', { send: STEPS[6],
      title: 'An expired key, or the wrong door?',
      kind: 'detail',
      line: 'A key refused here can still work elsewhere.',
      caption: `Suppose the shop’s sizing tool reads past orders on a separate service, an MCP server. The agent brings its usual key. The server replies ${door.status} ${door.error}, just like the expired key at the start, but includes a link to its service information.\n\nThe key still works at the orders API. It was issued for that address. Your approval covers both services here, so the agent requests another key specifically for the sizing service.`,
    });

    const pace = answered('too-fast').reply;
    say('pace', { send: STEPS[7],
      title: 'When the right move is to wait',
      kind: 'detail',
      line: 'The shop needs a pause. Nothing has to be replaced.',
      caption: `The shop replies ${pace.status}. Its Retry-After instruction means wait at least ${pace.retryAfter} seconds. The agent replaces nothing. It sends the same request after the pause, and here the retry succeeds. A real shop might ask it to wait again.\n\nThe empty cart in the picture dates from the ended Session, not from this wait.`,
    });
  },
});
