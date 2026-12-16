import { AnimationGroup, Scene, Text, linear } from '../../../src/index.ts';
import { isRefusal, stage, Machine } from '../../../explain/index.ts';
import { view } from '../../../explain/view.ts';
import type { ExplainerMeta, Transition } from '../../../explain/index.ts';
import { clearRoute } from '../lib/clear-route.ts';
import { beats, flight, pass, seal } from '../lib/poppy-kit.ts';
import type { Beat } from '../lib/poppy-kit.ts';
import { REFUSAL_EVENTS, STORY, next, start, temptation } from './model.ts';
import type { RefusalEvent, World } from './model.ts';
import {
  DELEGATION_ROUTE, FIX_NAME, MCP_KEY_AT, PALETTE, RAIL,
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
// STORY two events at a time, and the last step is live: eight buttons, the seven troubles and the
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
    claims: [],
  } satisfies ExplainerMeta;
  override state: World = start();

  override async construct() {
    // The world after each event of the story, from the model, so the words say what it computed.
    const after = STORY.reduce<World[]>((worlds, event) => {
      const world = next(worlds.at(-1)!, event);
      if (isRefusal(world)) throw new Error(`the story's ${event} is refused: ${world.reason}`);
      return [...worlds, world];
    }, [start()]);
    /** The refusal of the story's trouble at `i` (an even index), and the world once the agent has answered it. */
    const pair = (i: number) => ({ refused: after[i + 1]!.last!.reply, answered: after[i + 2]!, tempting: temptation(after[i + 2]!)! });
    const expired = pair(0), scope = pair(2), seal_ = pair(4), ended = pair(6), version = pair(8), door = pair(10), pace = pair(12);

    this.shown = {};
    const s = stage(this, { palette: { ...PALETTE }, heading: false });
    const world = view(this, (w, sh, drawing) => drawWorld(w, sh, drawing), { drawing: s.drawing, place: false });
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
    const machine = new Machine<World, RefusalEvent>(this, {
      start: start(),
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
      transition: {
        expire: request, 'read-only': request, delegation: request, end: request, 'old-copy': request, 'too-fast': request, mcp: request,
        answer,
      },
    });

    await this.step('turned-back', {
      title: 'Turned back at the counter',
      line: 'Predict: what should your agent do next?',
      caption: `Your agent sends the jacket exchange from chapter 1, with its seal and its key. This morning the Company turns the ticket back with a slip: ${expired.refused.status} ${expired.refused.error}, about the key. The key expired overnight. The agent could send it again, start a new Session, or ask you to sign in. Which would you do? The slip already says.`,
    });
    await s.present({ add: world, describe: () => sayWorld(this.state, this.shown) });
    await this.play(machine.sendSequence(STORY.slice(0, 1)));

    await this.step('slip', {
      title: 'The slip says what to bring',
      line: 'invalid_token: refresh the key, send it again.',
      caption: `The agent trades its refresh token for a new access token, without asking you, and sends the same request: ${expired.answered.last!.again!.status}, the exchange is made. ${s.answer}. Had you disconnected the agent from your account, the refresh would fail, and the agent would carry on signed out.`,
    });
    await this.play(machine.sendSequence(STORY.slice(1, 2)));

    await this.step('scope', {
      title: 'A key cut for reading',
      line: `${scope.refused.status} names the scope; you approve it again.`,
      caption: `Suppose you had approved only orders:read. The slip says ${scope.refused.status} ${scope.refused.error}, naming ${scope.refused.needs}. A refresh gives no more than you approved, so the agent asks you to sign in again, for orders:read and orders:write together. A 401 with no code, sent with no key at all, is handled the same way, unless you signed out: then the agent waits for you to ask.`,
    });
    await this.play(machine.sendSequence(STORY.slice(2, 4)));

    await this.step('seal', {
      title: 'When the seal itself is wrong',
      line: `${seal_.refused.status} ${seal_.refused.error}: fix the cause. A new Session won’t.`,
      caption: `Now the number changes. The delegation that vouches for the agent’s signing key has expired, and the slip says ${seal_.refused.status} ${seal_.refused.error}, about the seal. A new Session would carry the same broken seal and be refused the same way. So the agent stops, gets a new delegation, signs again in the same Session, and sends. The cart is still there.`,
    });
    await this.play(machine.sendSequence(STORY.slice(4, 6)));

    await this.step('why-400', {
      title: 'Why a seal’s error is not a 401',
      line: 'A 401 would make OAuth code discard a good key.',
      caption: 'OAuth libraries read a 401 as “this token is bad” and throw the token away. Had the Company answered the expired delegation with 401, the agent’s library would have discarded a key that was fine, and the agent would have refreshed, or asked you to sign in, for nothing. Poppy sends Session errors as 400, so the key stays where it is.',
    });
    this.shown = { whatIf: true };
    await this.play(world.sync({ runTime: 0.8 }));

    await this.step('ended', {
      title: 'The Session is over',
      line: `${ended.refused.error}: a new Session, and one more try.`,
      caption: `The Company has ended the Session the cart was in. The slip says ${ended.refused.status} ${ended.refused.error}, so the agent starts a new Session and sends the exchange again, once. The cart stays behind with the old Session. Had the new Session been refused the same way, the agent would have stopped there: without that rule, agent and Company could pass the request back and forth for ever.`,
    });
    this.shown = {};
    await this.play(machine.sendSequence(STORY.slice(6, 8)));

    await this.step('version', {
      title: 'Same 400, a different move',
      line: `${version.refused.error}: read poppy.json again, then choose.`,
      caption: `Third 400, third remedy. The agent used an old copy of poppy.json and sent version 0.4, which the Company no longer serves. It fetches poppy.json again, uncached, chooses 1.0, and, since a Session keeps one version, starts a new Session and sends once more. The extensions a request declares work the same way: a 403 extension_required names the one missing. Read the code, not just the number.`,
    });
    await this.play(machine.sendSequence(STORY.slice(8, 10)));

    await this.step('one-door', {
      title: 'A key cut for one door',
      line: 'The MCP server takes only keys issued for it.',
      caption: `A Company can list two kinds of API: an OpenAPI service and an MCP server. Both take the seal and the key. This MCP server accepts only tokens issued for it, so the everyday key comes back ${door.refused.status} ${door.refused.error}, with a link to the server’s metadata. The agent refreshes for a token whose resource is the server’s URL, and uses that token there and nowhere else.`,
    });
    await this.play(machine.sendSequence(STORY.slice(10, 12)));

    await this.step('pace', {
      title: 'Slow down, then break it yourself',
      line: 'Break the errand, then predict how the agent answers.',
      caption: `Send too fast and the Company answers ${pace.refused.status} with Retry-After: ${pace.refused.retryAfter}. The key and the seal are fine, so the agent waits at least ${pace.refused.retryAfter} seconds and sends the same request. Now it is yours. Break the errand one of seven ways, say which remedy you expect, then press Agent answers. The rail shows the remedy, and why the tempting one, ${FIX_NAME[pace.tempting.fix]} here, would fail.`,
    });
    await this.play(machine.sendSequence(STORY.slice(12, 14)));
  }
}
