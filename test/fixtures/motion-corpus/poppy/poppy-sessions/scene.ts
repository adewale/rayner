import { AnimationGroup, Scene } from '../../../src/index.ts';
import type { Vec } from '../../../src/index.ts';
import { isRefusal, stage, Machine } from '../../../explain/index.ts';
import { view } from '../../../explain/view.ts';
import { settingsOf } from '../../../explain/testing.ts';
import type { ExplainerMeta, Setting, Transition } from '../../../explain/index.ts';
import { beats, flight } from '../lib/poppy-kit.ts';
import type { Beat } from '../lib/poppy-kit.ts';
import { OTHER_USER, STORY, TAMPERS, next, start } from './model.ts';
import type { SealWorld, Tamper, Verdict } from './model.ts';
import { ALL_SHOWN, PALETTE, SOURCE, TICKET_PORT, drawWorld, punchOrder, sayWorld, sourceOf } from './picture.ts';
import type { Shown } from './picture.ts';

// What is inside the seal: the chain of vouching behind a Session header, and the claims inside
// it, each of which stops one copy. A machine of tampers: the reader holds the agent's genuine
// request and changes one thing at a time, and the Company checks it in the draft's order.
//
// The motion is the explanation's: a ticket comes from where it really comes from (pressed by the
// agent's die, raised from below as a copy, sent down from another Company), and then the Company
// punches it check by check, in the order 5.2 and 5.3 give: down the chain, then down the claims,
// until one check breaks. The answer appears only after the punching. Each tamper is an authored
// transition, so the reader's own presses move as the story's do.
export default class Sessions extends Scene {
  static meta = {
    watch: [{source:'model',key:'sent',label:'Request sent'}, {source:'shown',key:'links',label:'Links on the ticket'}] as const,
    sources: [
      'https://personalagentprotocol.org/docs/1.0/spec',
      'https://www.rfc-editor.org/rfc/rfc9449',
      'https://www.rfc-editor.org/rfc/rfc7800',
    ],
    claims: [
      { says: 'never touches a request', test: 'model.test.ts: a header signed directly by a published key' },
      { says: 'every User ID its own delegated key', test: 'model.test.ts: one delegated key per User ID' },
    ],
  } satisfies ExplainerMeta;
  static settings = [
    {
      id: 'company',
      label: 'The Company remembers',
      default: 'remembers',
      options: [
        { value: 'remembers', label: 'jtis and keys (optional)' },
        { value: 'required', label: 'nothing optional' },
      ],
    },
  ] as const satisfies readonly Setting[];
  override state: SealWorld = start(settingsOf(this, Sessions).company);
  override shown: Shown = { links: 0 };

  override async construct() {
    const policy = settingsOf(this, Sessions).company, remembers = policy === 'remembers';
    // The world after each tamper of the story, from the model, so the words say what it computed.
    const after = STORY.reduce<SealWorld[]>((worlds, t) => {
      const world = next(worlds.at(-1)!, t);
      if (isRefusal(world)) throw new Error(`the story's ${t} is refused: ${world.reason}`);
      return [...worlds, world];
    }, [start(policy)]);
    const verdict = (t: Tamper): Verdict => after[STORY.indexOf(t) + 1]!.last!.verdict;
    const sent = verdict('send'), url = verdict('url'), replay = verdict('replay'), leaked = verdict('other-user');

    const s = stage(this, { palette: { ...PALETTE }, heading: false });
    const world = view(this, (w, shown, drawing) => drawWorld(w, shown, drawing), { drawing: s.drawing, place: false });
    // The wax meets the stamp's foot. The rest of the stamp is a protected graphic:
    // a sheet may rise from below or come level from the side, never through its body.
    this.addInvariant('the ticket enters below the stamp body', (scene) => {
      const ticket = scene.familyMembers().find(part => part.key === 'ticket:flight');
      if (!ticket) return;
      const box = ticket.box();
      return box && box[0] < TICKET_PORT.right && box[2] > TICKET_PORT.left &&
        box[0] < scene.frame.box()![2] && box[2] > scene.frame.box()![0] && box[3] > TICKET_PORT.ceiling + 1e-6
        ? 'the ticket approaches above its wax docking port, through the stamp body' : true;
    });

    /**
     * A tamper. If the seal was pressed by another hand than last time, that hand moves first: the
     * published key travels down to the wax, or back up to its place in the chain, and another
     * party's chain takes its colours. Then the ticket comes from its source, the validator stamps
     * when it arrived, and the Company punches it check by check, in the draft's order; the answer
     * shows only after the last punch.
     */
    const check = (t: Transition<SealWorld, Tamper>) => {
      const c = t.choreograph(world), from = SOURCE[sourceOf(t.event)];
      /** A part's trip from where another part rests, the other leaving as the trip begins, so the thing is never in two places. */
      const trip = (k: string, fromKey: string, also: string[] = []): Beat[] => {
        const [appear, ...rest] = flight(c, k, [c.from(fromKey).center() as Vec], { appear: 0.25, move: 0.35, leave: 0.2 })();
        return [new AnimationGroup([appear!, c.leave(fromKey, { runTime: 0.25 }), ...also.filter((x) => c.has(x, 'from')).map((x) => c.leave(x, { runTime: 0.25 }))]), ...rest];
      };
      const hand = (): Beat[] => {
        const come = (keys: string[]): Beat[] => {
          const here = keys.filter((k) => c.has(k, 'to') && !c.has(k, 'from')).map((k) => c.enter(k, {}, { runTime: 0.25 }));
          return here.length ? [new AnimationGroup(here)] : [];
        };
        const clocks = c.keys('to').filter((k) => k.startsWith('chain:clock:'));
        // The published key goes down to the wax; the stamp and the pass it would have needed are gone, and their empty places show.
        if (c.has('chain:ring:on-wax', 'to') && c.has('chain:ring', 'from'))
          return [...trip('chain:ring:on-wax', 'chain:ring', ['chain:stamp', 'chain:cert', ...c.keys('from').filter((k) => k.startsWith('chain:clock:'))]), ...come(['chain:ring:slot', 'chain:cert:slot'])];
        // It goes back up to its place, and the pass and the stamp hang in the chain again.
        if (c.has('chain:ring', 'to') && c.has('chain:ring:on-wax', 'from'))
          return [...trip('chain:ring', 'chain:ring:on-wax', ['chain:ring:slot', 'chain:cert:slot']), ...come(['chain:cert', 'chain:stamp', ...clocks])];
        return [];
      };
      return beats(c, () => {
        // The ticket is brought in first, so what is punched and stamped on it is drawn over it.
        const moved = [...hand(), ...flight(c, 'ticket', [from], { appear: 0.25, move: 0.45, leave: 0.2 })()];
        const arrived = c.has('ticket:arrived', 'to') ? [c.enter('ticket:arrived', {}, { runTime: 0.2 })] : [];
        // Each punch fades in over 0.25 s, the next starting 0.075 s after it: one after another, in the draft's order.
        const punches = punchOrder().filter((k) => c.has(k, 'to')).map((k) => c.enter(k, {}, { runTime: 0.25 }));
        return [...moved, ...arrived, ...(punches.length ? [new AnimationGroup(punches, { lagRatio: 0.3 })] : [])];
      }, { fresh: ['verdict:', 'ticket', 'hole', 'tear', 'link'], lead: ['chain:'] });
    };
    const machine = new Machine<SealWorld, Tamper>(this, {
      start: start(policy),
      events: TAMPERS,
      labels: {
        send: 'Send the exchange', replay: 'Copy it 10 s later', url: 'Copy it to another URL', aud: 'Replay from shoes.example',
        thief: 'Thief seals the token', published: 'Seal with the published key', expired: 'Leaked key at 07:00', 'other-user': 'Leaked key for another User',
      },
      next,
      views: [world],
      motion: ({event, before}) => {
        if (this.shown.links < 3) return [];
        if (event !== 'published' && before.last?.tamper === 'published') return [
          {view: world, during: 'chain:ring:flight', absent: ['chain:ring:on-wax']},
          {view: world, during: 'ticket:flight', present: ['chain:ring', 'chain:stamp', 'chain:cert']},
        ];
        if (event !== 'published') return [];
        if (before.last?.tamper === 'published') return [
          {view: world, during: 'ticket:flight', present: ['chain:ring:on-wax']},
        ];
        return [
          {view: world, during: 'chain:ring:on-wax:flight', absent: ['chain:ring']},
          {view: world, during: 'ticket:flight', present: ['chain:ring:on-wax'], absent: ['chain:ring']},
        ];
      },
      // Each transition's own length, so the machine plays it at its authored pace: the words and the old
      // ticket go (0.25 s), the ticket travels (0.9 s), the validator stamps it (0.2 s), eleven punches
      // (1.0 s), then the answer (0.45 s); the published key's trip to or from the wax adds its own time.
      runTime: ({ before, after }) => {
        const toWax = after.last?.tamper === 'published' && before.last?.tamper !== 'published';
        const fromWax = before.last?.tamper === 'published' && after.last?.tamper !== 'published';
        return 2.85 + (toWax || fromWax ? 1.05 : 0);
      },
      transition: Object.fromEntries(TAMPERS.map((t) => [t, check])),
    });

    await this.step('stranger', {
      title: 'A seal from a stranger',
      line: 'Predict: why should the shop believe this seal?',
      caption:
        'Your agent sends example.com the jacket exchange, sealed as in chapter 1. The shop has never met this agent and shares no secret with it. Still it must learn which agent sent this and which User it is for, without learning who that User is. Each line on the ticket is a claim the seal makes. What would make a copy of this seal useless to anyone else?',
    });
    await s.present({ add: world, describe: () => sayWorld(this.state, this.shown) });

    await this.step('address', {
      title: 'The sender’s name is an address',
      line: 'iss is a URL that returns the agent’s keys.',
      caption:
        'Inside the seal, a claim called iss names the agent as a URL, https://agent.example/agent.json, and the shop fetches it. The document there must give that same URL as its client_id, and it lists the agent’s published keys on the same domain. Anyone can claim to be agent.example. Only agent.example decides which keys hang at that address.',
    });
    this.shown = { links: 1 };
    await world.sync();

    await this.step('delegation', {
      title: 'The published key never touches a request',
      line: 'It signs a short pass; the pass’s key seals.',
      caption: `${s.answer}. The published key signs a delegation: a pass lasting at most 24 hours, this one until 06:00, naming a delegated key and nothing about you or the shop. That key presses a fresh seal for each request. So the key all shops trust records nowhere which shops you use. Two signatures and an address: three links.`,
    });
    this.shown = ALL_SHOWN;
    await world.sync();

    await this.step('send', {
      title: 'Punched in order',
      line: remembers ? `All ${sent.passed.length} checks hold, two of them optional.` : `All ${sent.passed.length} required checks hold.`,
      caption: `The shop walks the chain from iss down to the seal, then the claims: typed as a Session JWT, addressed to this shop, for this method and URL, signed a second ago, covering the token it carries. ${
        remembers ? 'Then two optional checks: a jti it has not seen, and a key that has signed for no other User.' : 'This shop skips the two optional checks, so the once and who rows stay unpunched.'
      } ${sent.answer.status}. Some agents also sign for the network edge with Web Bot Auth; that replaces none of this.`,
    });
    await this.play(machine.sendSequence(STORY.slice(0, 1)));

    await this.step('moved', {
      title: 'Copied to another address',
      line: 'Another URL, or another shop: refused.',
      caption: `A thief copies the whole request, seal and token, to read the order instead: the seal says POST /exchanges, so ${url.answer.status} ${url.answer.error}. Next, shoes.example. Its own poppy.json named example.com’s cart URL, which nobody checks, so the agent signed for that URL with aud shoes.example. Replayed here, every signature is genuine, and aud refuses it. Look at who: you are usr_m4Tz9P there, under another key.`,
    });
    await this.play(machine.sendSequence(STORY.slice(1, 3)));

    await this.step('signer', {
      title: 'The wrong hand on the seal',
      line: 'Another agent’s seal, or the published key: refused.',
      caption:
        'A thief copies your access token and seals it with its own valid chain. The chain holds, as thief.example’s, but the token was issued to agent.example, so the token check refuses it. Then an agent seals with its published key directly. There is no delegation, so it is refused: a shop that took it would let the published key sign things that name you and a shop.',
    });
    await this.play(machine.sendSequence(STORY.slice(3, 5)));

    await this.step('clock', {
      title: 'Copies go stale',
      line: remembers ? 'The quick copy is refused by jti, an optional check.' : `Without the optional jti check, the quick copy gets ${replay.answer.status}.`,
      caption: remembers
        ? 'Ten seconds later an exact copy arrives. This shop remembers jtis, an optional check, so it refuses the copy; a shop that does not would answer 200 inside the 60-second window. Two minutes later, iat refuses a copy anywhere. At 07:00 a thief signs a fresh request with your leaked key, and the delegation that expired at 06:00 refuses it.'
        : `Ten seconds later an exact copy arrives, and this shop answers ${replay.answer.status}: it skips the optional jti check, and inside the 60-second window an exact copy can repeat the same request. Two minutes later, iat refuses a copy anywhere. At 07:00 a thief signs a fresh request with your leaked key, and the delegation that expired at 06:00 refuses it.`,
    });
    await this.play(machine.sendSequence(STORY.slice(5, 7)));

    await this.step('one-user', {
      title: 'One key, one User',
      line: 'Now tamper yourself: each refusal names its check.',
      caption: remembers
        ? 'The agent gives every User ID its own delegated key, so a leaked key exposes one User at one shop. A thief signs with your key for another User; this shop remembers, an optional check, that the key signed for usr_Q7c1vK, and refuses. Press the tampers and predict each check. The details show the leaked key used first, and an exact copy arriving too late.'
        : `The agent gives every User ID its own delegated key, so a leaked key exposes one User at one shop. A thief signs with your key for another User. This shop skips the optional check, so it accepts the header as that User, signed out: ${leaked.answer.status}, naming ${leaked.answer.needs}. No account opens. Press the tampers and predict each check. The detail compares an exact copy's signing and arrival times.`,
    });
    await this.play(machine.sendSequence(STORY.slice(7, 8)));

    // A detail, where the shop remembers: the other history, in which the leaked key is used before
    // the agent sends. The picture is the model's state after those two tampers, from the start.
    if (remembers) {
      const first = ['other-user', 'send'].reduce<SealWorld>((w, t) => {
        const n = next(w, t as Tamper);
        if (isRefusal(n)) throw new Error(`the detail's ${t} is refused: ${n.reason}`);
        return n;
      }, start(policy));
      await this.step('first-use', {
        title: 'If the leaked key comes first',
        line: 'The shop refuses your own request.',
        kind: 'detail',
        caption: `Suppose the thief uses your leaked key for another User before your agent sends the exchange. This shop accepts that header as the other User, signed out, and notes, an optional check, that the key signed for ${OTHER_USER}. Then your agent's genuine exchange arrives under the same key and is refused: ${first.last!.verdict.answer.reason}. The shop cannot tell which use came first.`,
      });
      this.state = first;
      this.shown = { links: 3, take: 2 };
      await world.sync();
    }

    // The minute-old limit is independent of optional replay memory and the
    // delegation's lifetime. Keep the eight tamper controls, and show this other
    // history as a separately keyed detail, as with the leaked key used first.
    const late = ['send', 'late'].reduce<SealWorld>((w, event) => {
      const n = next(w, event as Tamper);
      if (isRefusal(n)) throw new Error(`the late-copy detail's ${event} is refused: ${n.reason}`);
      return n;
    }, start(policy));
    await this.step('late-copy', {
      title: 'An exact copy, two minutes later',
      line: 'Compare when it was signed with when it arrived.',
      kind: 'detail',
      caption: `The same sealed exchange arrives two minutes after it was signed. The delegation still lasts until 06:00, and every signature holds, but the when row tears at iat: ${late.last!.verdict.answer.reason}. Both kinds of Company refuse it with ${late.last!.verdict.answer.status} ${late.last!.verdict.answer.error}, before the optional jti check. A fresh delegation alone would not make this old header fresh.`,
    });
    this.state = late;
    this.shown = { links: 3, take: 3 };
    await world.sync();
  }
}
