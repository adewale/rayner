import { AnimationGroup } from '../../../src/index.ts';
import type { Vec } from '../../../src/index.ts';
import { setting, explain } from '../../../explain/index.ts';
import type { Choreography, Transition } from '../../../explain/index.ts';
import { POPPY_STAGE, beats, flight, storyStates } from '../lib/poppy-kit.ts';
import type { Beat } from '../lib/poppy-kit.ts';
import { OTHER_USER, STEPS, TAMPERS, WINDOW, next, receive, renewedExchange, start } from './model.ts';
import type { SealWorld, Tamper } from './model.ts';
import { ALL_SHOWN, SOURCE, TICKET_PORT, drawWorld, punchOrder, sayWorld, sourceOf } from './picture.ts';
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
export default explain({
  meta: {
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
  },
  settings: [
    setting('company', 'The Company remembers', [
      ['remembers', 'jtis and keys (optional)'],
      ['required', 'nothing optional'],
    ]),
  ],
  ...POPPY_STAGE,
  model: (options): SealWorld => start(options.company),
  shown: { links: 0 } as Shown,
  narrative(say) {
    const { policy } = this.state, remembers = policy === 'remembers';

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
    type Change = Pick<Transition<SealWorld, Tamper>, 'before' | 'event' | 'after'>;
    const check = (c: Choreography, t: Change) => {
      const from = SOURCE[sourceOf(t.event)];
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

    const controls = {
      draw: drawWorld, describe: sayWorld, live: false,

      events: TAMPERS,
      labels: {
        send: 'Send the exchange', replay: 'Copy it 10 s later', url: 'Copy it to another URL', aud: 'Replay from shoes.example',
        thief: 'Thief seals the token', published: 'Seal with the published key', expired: 'Leaked key at 07:00', 'other-user': 'Leaked key for another User',
      },
      next,
      motion: ({event, before}: Change, shown: Readonly<object>) => {
        if (!('links' in shown) || shown.links !== 3) return [];
        if (event !== 'published' && before.last?.tamper === 'published') return [
          {during: 'chain:ring:flight', absent: ['chain:ring:on-wax']},
          {during: 'ticket:flight', present: ['chain:ring', 'chain:stamp', 'chain:cert']},
        ];
        if (event !== 'published') return [];
        if (before.last?.tamper === 'published') return [
          {during: 'ticket:flight', present: ['chain:ring:on-wax']},
        ];
        return [
          {during: 'chain:ring:on-wax:flight', absent: ['chain:ring']},
          {during: 'ticket:flight', present: ['chain:ring:on-wax'], absent: ['chain:ring']},
        ];
      },
      // Each transition's own length, so the machine plays it at its authored pace: the words and the old
      // ticket go (0.25 s), the ticket travels (0.9 s), the validator stamps it (0.2 s), eleven punches
      // (1.0 s), then the answer (0.45 s); the published key's trip to or from the wax adds its own time.
      runTime: ({ before, after }: Change) => {
        const toWax = after.last?.tamper === 'published' && before.last?.tamper !== 'published';
        const fromWax = before.last?.tamper === 'published' && after.last?.tamper !== 'published';
        return 2.85 + (toWax || fromWax ? 1.05 : 0);
      },
      transition: check,
    };

    const after = storyStates(this.state, STEPS.flat(), next);
    say('stranger', {
      draw: drawWorld, describe: sayWorld,
      title: 'One signed request, two clocks',
      line: 'Signed at 00:13:20. The signing key lasts until 06:00.',
      caption:
        'Your agent signs a jacket exchange. The seal is the signed Session header in Poppy, the Personal Agent Protocol. The same signed exchange arrives again at 00:15:20. The signing key can still be valid even when the message it signed has grown old.',
    });

    const attempt = (tamper: Tamper) => after.find(w => w.last?.tamper === tamper)!;
    const sent = attempt('send').last!.verdict, url = attempt('url').last!.verdict;
    const replay = attempt('replay').last!.verdict, leaked = attempt('other-user').last!.verdict;
    const expired = attempt('expired');
    // Each alternate history starts at the stranger's ticket. Its answer supplies the
    // caption and its fresh ticket key keeps the two histories apart even on a seek.
    const alternate = (tamper: 'other-user' | 'late') => {
      const [events, take] = tamper === 'late'
        ? [['send', tamper], 3] as const
        : [[tamper, 'send'], 2] as const;
      const history = storyStates(this.state, events, next).at(-1)!;
      return {
        verdict: history.last!.verdict,
        state: history, shown: { ...ALL_SHOWN, take },
      };
    };

    const late = alternate('late'), lateVerdict = late.verdict;
    const lateResult = lateVerdict.failed === 'time'
      ? `The shop rejects its signing time (iat) with ${lateVerdict.answer.status} even though the delegation lasts until 06:00.`
      : lateVerdict.failed
        ? `The shop returns ${lateVerdict.answer.status} because ${lateVerdict.answer.reason}.`
        : `The shop accepts the copy with ${lateVerdict.answer.status}. It is inside the time window and this shop skips the request ID check.`;
    const quickResult = replay.failed === 'replay'
      ? 'the shop recognises the request ID (jti) and refuses the copy.'
      : replay.failed ? `the shop refuses the copy because ${replay.answer.reason}.`
        : `the shop skips the jti check and answers ${replay.answer.status}.`;

    say('address', {
      shown: { links: 1 },
      title: 'The sender’s name is an address',
      kind: 'detail',
      line: 'The iss URL leads to the agent’s public keys.',
      caption:
        'The iss field gives the agent’s address, https://agent.example/agent.json. The shop fetches that document, checks that its client_id matches the address and finds the agent’s public keys on the same domain. Anyone can use a public key to check a signature. Creating the signature requires the matching private key.',
    });

    say('delegation', {
      shown: ALL_SHOWN,
      title: 'The published key never touches a request',
      line: `The shop allows ${WINDOW} seconds for a signed request.`,
      predict: {
        prompt: 'At 00:15:20, which check stops the copy first?',
        options: ['Key expiry', 'Request age', 'Neither'],
        answer: lateVerdict.failed === 'time' ? 'Request age' : lateVerdict.failed === 'delegation' ? 'Key expiry' : 'Neither',
      },
      caption: `${this.answer}. The agent uses its long-term private key to sign a pass called a delegation. It names a temporary key and expires within 24 hours, here at 06:00. The agent signs each request with that temporary key. The shop checks the pass first and the request second. The pass itself names neither you nor the shop.`,
    });

    say('send', { ...controls, send: [STEPS[0]],
      title: 'The original arrives in time',
      line: remembers ? `All ${sent.passed.length} checks hold, two of them optional.` : `All ${sent.passed.length} required checks hold.`,
      caption: `The original gets ${sent.answer.status}. Compare a copy arriving at 00:15:20. The request is 120 seconds old. ${lateResult} Inspect “An exact copy, two minutes later” to see the checks on the ticket. ${
        remembers ? 'For a fresh request this shop also remembers its ID (jti) and which User the key signed for.' : 'This shop skips the two optional checks, so the once and who rows stay unpunched.'
      }`,
    });

    say('moved', { ...controls, send: STEPS[1],
      title: 'Copied to another address',
      kind: 'detail',
      line: 'Another URL, or another shop: refused.',
      caption: `A thief copies the whole request, seal and token, to read the order instead: the seal says POST /exchanges, so ${url.answer.status} ${url.answer.error}. Next, shoes.example. Its own poppy.json named example.com’s cart URL, which nobody checks, so the agent signed for that URL with aud shoes.example. Replayed here, every signature is genuine, and aud refuses it. Look at who: you are usr_m4Tz9P there, under another key.`,
    });

    say('signer', { ...controls, send: STEPS[2],
      title: 'Can a fresh copy still fail?',
      line: 'What if the original request arrives again ten seconds after signing?',
      predict: { options: ['Accepted', 'Refused'], answer: replay.answer.status === 200 ? 'Accepted' : 'Refused' },
      caption:
        'A thief’s key fails the token check. The ticket here shows a different failure. The agent signed directly with its published key, so the delegation is missing. An exact copy of the original has a valid delegation. What could give that copy away after just ten seconds?',
    });

    const fresh = renewedExchange();
    const checked = receive(fresh.request, fresh.now, policy, expired.memory);
    say('clock', { ...controls, send: STEPS[3],
      title: 'Age and reuse are separate checks',
      line: `Quick copy ${replay.answer.status}. Fresh request with expired delegation ${expired.last!.verdict.answer.status}.`,
      caption: `After ten seconds ${quickResult} At 07:00 a thief signs a new request with the leaked key. The timestamp is fresh. The pictured request gets ${expired.last!.verdict.answer.status} because the delegation expired at 06:00. Must the Session ID change? Assume the Session is still open. Imagine a different request signed with newly delegated key ${fresh.request.session.signedBy}, keeping ID ${fresh.request.session.sid}. The header ${checked.failed ? 'fails' : 'passes'}. Without a token the exchange gets ${checked.answer.status}.`,
    });

    say('one-user', { ...controls, send: [STEPS[4]], live: true,
      title: 'One key, one User',
      line: 'Change the memory setting. Which copy changes verdict?',
      caption: remembers
        ? 'The agent gives every User ID its own delegated key, so a leaked key exposes one User at one shop. A thief signs with your key for another User; this shop remembers, an optional check, that the key signed for usr_Q7c1vK, and refuses. Press the tampers and predict each check. The details show the leaked key used first, and an exact copy arriving after two minutes.'
        : `The agent gives every User ID its own delegated key, so a leaked key exposes one User at one shop. A thief signs with your key for another User. This shop skips the optional check, so it accepts the header as that User, signed out: ${leaked.answer.status}, naming ${leaked.answer.needs}. No account opens. Press the tampers and predict each check. The detail compares an exact copy's signing and arrival times.`,
    });

    // A detail, where the shop remembers: the other history, in which the leaked key is used before
    // the agent sends. The picture is the model's state after those two tampers, from the start.
    if (remembers) {
      const first = alternate('other-user');
      say('first-use', {
        state: first.state, shown: first.shown,
        title: 'If the leaked key comes first',
        line: 'The shop refuses your own request.',
        kind: 'detail',
        caption: `Now the copy arrives first, under another User. This shop accepts that header as the other User, signed out, and notes, an optional check, that the key signed for ${OTHER_USER}. Then your agent's genuine exchange arrives under the same key and is refused: ${first.verdict.answer.reason}. The shop knows which request arrived first. It cannot tell which signer was legitimate.`,
      });
    }

    // The minute-old limit is independent of optional replay memory and the
    // delegation's lifetime. Keep the eight tamper controls, and show this other
    // history as a separately keyed detail, as with the leaked key used first.
    say('late-copy', {
      state: late.state, shown: late.shown,
      title: 'An exact copy, two minutes later',
      line: lateVerdict.failed === 'time' ? 'The delegation is valid. The request is too old.' : lateResult,
      kind: 'detail',
      caption: `After ten seconds ${quickResult} Try the same copy after two minutes. ${lateResult}` +
        (lateVerdict.failed === 'time'
          ? ` The when row tears at iat because ${lateVerdict.answer.reason}. Both shops reject the old timestamp before reaching the optional jti check.`
          : ' Change the memory setting and compare the two replies.'),
    });
  },
});
