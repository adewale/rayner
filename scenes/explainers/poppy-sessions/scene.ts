import { AnimationGroup } from '../../../src/index.ts';
import type { Vec } from '../../../src/index.ts';
import { setting, explain } from '../../../explain/index.ts';
import type { Choreography, Transition } from '../../../explain/drawing.ts';
import { POPPY_STAGE, beats, flight, storyStates } from '../lib/poppy-kit.ts';
import type { Beat } from '../lib/poppy-kit.ts';
import { OTHER_USER, STEPS, TAMPERS, TIME, WINDOW, attempt as requestAt, clock, next, receive, renewedExchange, start } from './model.ts';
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
      { says: 'Even your agent would fail if it signed with its long-term key and skipped the delegation', test: 'model.test.ts: a header signed directly by a published key' },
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
    const sentAt = clock(TIME.signed), expiresAt = clock(TIME.expires).slice(0, 5);
    const originalAt = clock(requestAt('send').now), lateAt = clock(requestAt('late').now);
    const age = requestAt('late').now - TIME.signed;
    say('stranger', {
      draw: drawWorld, describe: sayWorld,
      title: 'One signed request, two clocks',
      line: `Signed at ${sentAt}. The delegation lasts until ${expiresAt}.`,
      caption:
        `You asked for one jacket exchange. At ${sentAt} your agent signs the request. Two minutes later the shop receives an exact copy. The signature on the copy is just as good as the original. What could stop the shop from acting twice?\n\nIn the 13 November 2026 draft of Poppy, the Personal Agent Protocol, each request carries a signed record of the visit, called a Session header. There’s more to checking that seal than checking the signature.`,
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
      ? `The shop rejects its signing time (iat) with ${lateVerdict.answer.status} even though the delegation lasts until ${expiresAt}.`
      : lateVerdict.failed
        ? `The shop returns ${lateVerdict.answer.status} because ${lateVerdict.answer.reason}.`
        : `The shop accepts the copy with ${lateVerdict.answer.status}. It is inside the time window and this shop skips the request ID check.`;
    const quickResult = replay.failed === 'replay'
      ? 'the shop recognizes the request ID (jti) and refuses the copy.'
      : replay.failed ? `the shop refuses the copy because ${replay.answer.reason}.`
        : `the shop skips the jti check and answers ${replay.answer.status}.`;

    say('address', {
      shown: { links: 1 },
      title: 'The sender’s name is an address',
      kind: 'detail',
      line: 'The iss URL leads to the agent’s public keys.',
      caption:
        'The seal names its signer in a field called iss. It reads https://agent.example/agent.json. Anyone could write that address down.\n\nThe shop fetches the document, checks that its client_id matches the address and finds the public keys on the same domain. Anyone can check a signature with a public key. Creating it takes the matching private key.',
    });

    say('delegation', {
      shown: ALL_SHOWN,
      title: 'Two signatures to check',
      line: `The shop allows ${WINDOW} seconds for a signed request.`,
      caption: `Your agent signs a pass, called a delegation, with its long-term key. The shop checks that pass, then checks the request against the temporary key the pass names.\n\n${this.answer}.\n\nThe pass expires at ${expiresAt}. The shop gives each request just ${WINDOW} seconds from signing.`,
    });

    say('send', { ...controls, send: [STEPS[0]],
      title: 'The original arrives one second after signing',
      line: remembers ? `All ${sent.passed.length} checks hold, two of them optional.` : `All ${sent.passed.length} required checks hold.`,
      caption: `Signed at ${sentAt} and received at ${originalAt}, the original request is within the ${WINDOW}-second window. Its delegation is valid and it carries permission to change the order. The exchange succeeds (${sent.answer.status}).\n\nWhat could stop a second exchange while the signature is still fresh? ${
        remembers ? 'This shop also records the request ID (jti) and which User the signing key served.' : 'This shop skips two optional checks. It keeps no record of request IDs (jti) or which User a signing key served.'
      }`,
    });

    say('moved', { ...controls, send: STEPS[1],
      title: 'Could the copy work somewhere else?',
      kind: 'detail',
      line: 'Another URL, or another shop: refused.',
      caption: `The agent signed both the HTTP method and the destination, POST /exchanges. Move that seal to the order lookup and the shop replies ${url.answer.status} ${url.answer.error}.\n\nNow suppose shoes.example advertises the real shop’s cart address as its own. The address matches, but the request still names shoes.example as its intended audience (aud). The shop rejects a request addressed to another company.`,
    });

    say('signer', { ...controls, send: STEPS[2],
      title: 'What if someone signs again?',
      line: 'What if the original request arrives again ten seconds after signing?',
      predict: { options: ['Accepted', 'Refused'], answer: replay.answer.status === 200 ? 'Accepted' : 'Refused' },
      caption:
        'A thief copies the access token that grants permission to change the order. The thief can make a perfectly good signature with its own key, but the shop issued that token to your agent. Even your agent would fail if it signed with its long-term key and skipped the delegation.\n\nAn exact copy avoids both problems. It still has the right signature, the pass and the token. It also has the original request ID.',
    });

    const fresh = renewedExchange();
    const checked = receive(fresh.request, fresh.now, policy, expired.memory);
    say('copies', { ...controls, send: [STEPS[3][0]],
      title: 'Ten seconds later',
      line: `Ten seconds later this shop answers ${replay.answer.status}. What changes at two minutes?`,
      caption: `After ten seconds ${quickResult} ${remembers ? "A shop that skipped this optional check would accept the same copy with 200." : "A shop that kept a record of the first ID would refuse the repeat, even with a fresh timestamp."}\n\nThat leaves a different worry. What if someone steals the temporary signing key itself and can put a fresh time and a new ID on a request of their own?`,
    });

    say('clock', { ...controls, send: [STEPS[3][1]],
      title: 'A fresh request with an expired delegation',
      line: `The key expired at 06:00. A new timestamp still gets ${expired.last!.verdict.answer.status}.`,
      caption: `At 07:00 a thief signs a fresh request with the leaked temporary key. The pictured request gets ${expired.last!.verdict.answer.status} because the delegation ended at 06:00. Must the Session ID change? Assume the Session is still open. Imagine a different request signed with newly delegated key ${fresh.request.session.signedBy}, keeping ID ${fresh.request.session.sid}. The header ${checked.failed ? "fails" : "passes"}. Without a token the exchange gets ${checked.answer.status}.\n\nA fresh signature can identify the agent on the same visit. Account permission is a separate question.`,
    });

    say('one-user', { ...controls, send: [STEPS[4]], live: true,
      title: 'Before the pass expires',
      line: 'The thief chose a new request ID. Does the shop remember the User?',
      predict: {
        prompt: `Back to the original request. At ${lateAt}, which check stops an exact copy first?`,
        options: ['Key expiry', 'Request age', 'Neither'],
        answer: lateVerdict.failed === 'time' ? 'Request age' : lateVerdict.failed === 'delegation' ? 'Key expiry' : 'Neither',
      },
      caption: remembers
        ? `Go back to when the leaked key still worked. The agent gives every User ID its own delegated key. A thief uses yours to sign for a different User. The request ID is new, so a list of past requests wouldn’t help.\n\nThis shop also recorded the first User ID it saw with this key, usr_Q7c1vK. The change gives the thief away (${leaked.answer.status}).`
        : `Go back to when the leaked key still worked. The agent gives every User ID its own delegated key. A thief uses yours to sign for a different User. The pass names the key and says nothing about the User.\n\nThis shop kept no record of the previous User, so the header passes. The thief still lacks account permission. The exchange gets ${leaked.answer.status}, asking for ${leaked.answer.needs}.`,
    });

    // A detail, where the shop remembers: the other history, in which the leaked key is used before
    // the agent sends. The picture is the model's state after those two tampers, from the start.
    if (remembers) {
      const first = alternate('other-user');
      say('first-use', {
        state: first.state, shown: first.shown,
        title: 'What if the thief signs first?',
        line: 'The shop refuses your own request.',
        kind: 'detail',
        caption: `The shop records ${OTHER_USER} against the key. When your agent’s genuine exchange arrives, the shop refuses it because ${first.verdict.answer.reason}. The record can reveal a change of User. It can’t tell the shop which signer was legitimate.`,
      });
    }

    // The minute-old limit is independent of optional replay memory and the
    // delegation's lifetime. Keep the eight tamper controls, and show this other
    // history on a separately keyed ticket at the end of the main reading.
    say('late-copy', {
      state: late.state, shown: late.shown,
      title: 'Two minutes later, both shops reject the copy',
      line: lateVerdict.failed === 'time' ? 'The delegation is valid. The request is too old.' : lateResult,
      caption: `Return to the original exchange. The copy arrives at ${lateAt}. The request is ${age} seconds old. ${lateResult} After just ten seconds ${quickResult}` +
        (lateVerdict.failed === 'time'
          ? `\n\nBoth shops check age before checking the ID. With ID checks off, a copy at 60 seconds passes and one at 61 fails. Remembering IDs closes the gap while a copy is still fresh.`
          : ' Change the memory setting and compare the two replies.'),
    });
  },
});
