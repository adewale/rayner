import { Text, Arrow, Dot, AnimationGroup, Succession } from '../../../src/index.ts';
import type { Choreography, DiagramPicture } from '../../../explain/drawing.ts';
import type { ScheduledAnimation } from '../../../src/index.ts';
import { explain, setting } from '../../../explain/index.ts';
import { studio, type View } from '../../../explain/testing.ts';
import { regionBox, Machine, card } from '../../../explain/drawing.ts';
import { having } from '../../../explain/model.ts';
import { pkceChallenge, sha256 } from './model.ts';
import { pkceFlow, theftFlow, lanes, readable, signInStart, signInNext, SIGN_IN_EVENTS, VERIFIER, type Message, type SignIn, type SignInEvent } from './model.ts';
import { listed } from '../lib/format.ts';
import { CHALLENGE, CODE, NAMES, SENDS, channelMap, laneWords, signInPicture, signInWords, tokenColor, type MessageId } from './picture.ts';
import { checkedBy } from '../lib/claims.ts';
const STYLE = 'github-light';
const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
/** A value's first six characters, as the notes say it; the server compares all of them. */
// Six characters keep the attack's note, both prefixes side by side, within one phone close-up.
const prefix = (value: string) => `${value.slice(0, 6)}…`;
/** What the PKCE steps establish: the verifier and its challenge, what the attack and the exchange get, and the lanes. */
type PkceFacts = {
  verifier: string;
  challenge: string;
  attackerChallenge?: string;
  attackerAccepted?: boolean;
  accepted?: boolean;
  lanes?: ReturnType<typeof lanes>;
  readable?: string[];
};
/** Whether the stolen code got a token; then the PKCE facts; then the sign-in the last step's machine plays. */
type OAuthState = { stolenAccepted: boolean } | PkceFacts | SignIn;
// One diagram at a time. The challenge calculation also highlights a row on the values card.
type OAuthShown = DiagramPicture & { lit?: string };
/** These parts marked in one colour, said with one word. */
const marked = (ids: readonly string[], color: string, as: string) => Object.fromEntries(ids.map((id) => [id, { color, as }]));
/**
 * A sequence diagram drawn from the model's messages (model.ts); the server's messages are dashed replies. The
 * theft before PKCE calls the malicious app M, so its diagram is told apart from the PKCE flow's, where it is X.
 */
function sequence(messages: Message[]): string {
  const ids = [...new Set(messages.flatMap((m) => [m.from, m.to]))].sort((a, b) => 'CSMX'.indexOf(a) - 'CSMX'.indexOf(b));
  return [
    'sequenceDiagram',
    ...ids.map((id) => ` participant ${id} as ${NAMES[id]}`),
    ...messages.map((m) => ` ${m.from}${m.from === 'S' ? '-->>' : '->>'}${m.to}: ${m.text}`),
  ].join('\n');
}
/** Each message's part id in the drawn diagram: the messages between one pair are numbered in order. */
function numbered(messages: Message[]) {
  const seen = new Map<string, number>();
  return messages.map((m) => {
    const pair = `${m.from}->${m.to}`,
      n = seen.get(pair) ?? 0;
    seen.set(pair, n + 1);
    return { ...m, id: `message:${pair}#${n}` };
  });
}
export default explain({
  meta: {
    sources: ['https://www.rfc-editor.org/rfc/rfc7636', 'https://www.rfc-editor.org/rfc/rfc6749'],
    claims: [
      ...checkedBy(
        'model.test.ts: the verifier travels only in the client’s token request',
        'which never passes through the redirect',
        'The verifier stayed with the client',
        'goes only in the client’s own TLS request',
      ),
      {
        says: 'in every order of these messages the malicious app never gets a token',
        test: 'model.test.ts: in every order of the sign-in’s messages, only a request without a challenge lets the malicious app get a token',
      },
    ],
  },
  settings: [setting('attacker', 'Replay the theft against PKCE', [['yes', 'Yes'], ['no', 'No']])],
  headingSize: 0.6, style: STYLE,
  model: (): OAuthState => signInStart(),
  shown: {} as OAuthShown,
  narrative(say, options) {
    const attacker = options.attacker === 'yes';
    const flow = numbered(pkceFlow(attacker));
    const authorize = flow.find(m => 'code_challenge' in m.carries)!;
    const challenge = authorize.carries.code_challenge!;
    say('stolen', {
      render: paintStolen,
      title: 'The wrong app reaches the server first',
      line: 'The thief arrives first. What could the server check besides the code?',
      caption: `You sign in through a browser on your phone. Two apps can open the return link. This time the wrong one opens it.\n\nThe link carries an OAuth authorization code. The other app presents it first. The code is genuine and unused. The client ID and redirect address are public. In this exchange the server issues an access token. What could tie the code to the app that began your sign-in?` });
    say('secret', {
      render: paintSecret,
      title: 'Each sign-in gets its own secret',
      line: 'The challenge is the base64url SHA-256 of the verifier.',
      caption: `A password built into the app would be shared across installed copies. Instead the app makes a fresh, unpredictable string just for this sign-in. Call it the verifier.\n\nThe app then makes a second string that’s easy to check later. It hashes the verifier with SHA-256 and encodes the resulting bytes with base64url. The result is the challenge. OAuth calls this recipe S256.` });
    // The same messages supply both the arrows and the answer to the prediction.
    const attack = flow.filter(m => m.from === 'X' || m.to === 'X');
    const exchange = flow.filter(m => m.channel === 'tls' && (m.from === 'C' || m.to === 'C'));
    const reply = (attacker ? attack : exchange).at(-1)!;
    // Compare what each token request actually sent with what the authorization request bound.
    const redemption = (messages: typeof flow) => {
      const request = messages.find(m => 'code_verifier' in m.carries)!;
      const digest = pkceChallenge(request.carries.code_verifier!);
      const result = messages.at(-1)!.text;
      return { digest, result, accepted: result === 'Access token', comparison: `${prefix(digest)} ${digest === challenge ? '=' : '≠'}` };
    };
    say('authorize', {
      render: paintAuthorize,
      title: 'The authorization request carries the challenge and S256',
      line: 'It goes through the browser, so the challenge is public.',
      caption: `The app sends the challenge and the name of the recipe through the browser. The server can now check a proposed verifier by applying S256 and comparing the result with the challenge.\n\nThe challenge can be public. Working backwards from it to a matching verifier is infeasible when the app has chosen a strong random string.` });
    say('code', {
      render: paintCode,
      title: 'The redirect carries a short-lived code bound to the challenge',
      line: attacker
        ? 'Predict: the malicious app catches this code again. What happens when it redeems it?'
        : 'Predict: the client redeems this code with its original verifier. What will the server return?',
      predict: { options: ['Access token', 'invalid_grant'], answer: reply.text },
      caption: `After you approve the request, the server records the challenge beside a new authorization code. The browser gets the code to take back to the phone. The verifier stayed with the client.\n\n${attacker ? 'Suppose the wrong app gets the code again. It can present the code first. What can it supply as the verifier?' : 'Now the original app has both pieces. It can show the server that this code belongs to the sign-in it started.'}` });
    if (attacker) {
      const guess = redemption(attack);
      say('attack', {
        render: paintAttack,
        title: 'The thief is first again. The hashes differ.',
        line: `S256(guess) = ${guess.comparison} ${prefix(challenge)}. The code stays unused.`,
        caption: `The code is unused when the thief arrives. The proposed verifier produces a challenge beginning ${prefix(guess.digest)}. The stored challenge begins ${prefix(challenge)}. Even the first few characters disagree.\n\nThe server checks the full strings and returns invalid_grant. The code was still available. It was the guess that failed.` });
    }
    const client = redemption(exchange);
    say('exchange', {
      render: paintExchange,
      title: 'The original verifier reproduces the stored challenge',
      line: `S256(verifier) = ${client.comparison} ${prefix(challenge)}. The code is spent.`,
      caption: `${attacker ? 'In this model the failed attempt leaves the code unused. If the original app also receives the code, it can still redeem it. ' : ''}The client sends the code and original verifier directly to the server over an encrypted TLS connection. The challenge matches. The reply is “${client.result}”.\n\nSuppose that same request arrived twice. The second would fail. The verifier still matches, but the code has been spent.` });
    say('channels', {
      render: paintChannels,
      title: 'The verifier takes a private route',
      line: 'Trace the verifier. Which lane does it use?',
      caption: `This is Proof Key for Code Exchange, or PKCE. ${this.answer}. The verifier goes only in the client’s own TLS request.\n\nPKCE can’t deliver a lost link to the right app. And if the verifier leaks from the app too, the protection is gone. But while the verifier stays private, that separation is what protects this exchange if the return link goes astray.` });
    // After the story: the whole race on one picture, which the machine plays and rayner check explores in every order.
    if (attacker) say('any-order', {
      kind: 'detail',
      render: paintAnyOrder,
      title: 'The thief arrives first and is still refused',
      line: 'The note under invalid_grant says why: the code was unused and the hashes differ.',
      caption: `Here the whole race plays on one picture. The malicious app presents the code and a guess before the client does. The server refuses, and its note says why. The code was unused at arrival. The hashes differed. Then the client’s request succeeds.\n\nArriving first is not enough. With S256, in every order of these messages the malicious app never gets a token.` });

    const { scene: canvas, stage: s } = studio(this);
    const redirect = flow.find(m => m.to === 'C' && 'code' in m.carries)!;
    const present = (_state: OAuthState, shown: OAuthShown) => shown;
    const update = async (view: View, picture: DiagramPicture) => {
      await s.action({ shown: picture, runTime: 0.45 });
    };
    let reveal: (messages: typeof flow, color: string, as: string, text: string) => Promise<void>;

    async function paintStolen() {
      const stolen = numbered(theftFlow());
      const theft = await s.show({ source: sequence(stolen) }, { box: 'full', build: 'frame' });
      const thief = stolen.filter(m => m.from === 'M' || m.to === 'M').map(m => m.id);
      await theft.reveal(stolen.map(m => m.id).filter(id => !thief.includes(id)));
      await theft.reveal(thief);
      const theftView = s.diagramView(theft, present);
      await update(theftView, {
        marks: marked(thief, s.look.bad, 'theft'),
        notes: [{ id: thief.at(-1)!, text: 'a token for the wrong app', side: 'below', color: s.look.bad }],
      });
      // A phone opens on the theft, not on the sign-in above it.
      s.opening(...thief);
      canvas.state = { stolenAccepted: stolen.at(-1)!.text === 'Access token' };
    }

    async function paintSecret() {
      const derive = await s.action({ draw: s.show(
        {
          source: 'graph LR\nV[code_verifier] -->|SHA-256| H[32-byte digest]\nH -->|base64url| C[code_challenge]',
        },
        { box: regionBox('full', { bottom: 0, top: 3.15 }) },
      ) });
      canvas.state = { verifier: VERIFIER, challenge };
      canvas.shown = {};
      const deriveView = s.diagramView(derive, present);
      await s.action({ add: (state, drawing, { lit }) => {
        const { verifier, challenge } = having(state, 'verifier', 'challenge');
        return card(
          drawing,
          [
            ['code_verifier', verifier],
            ['SHA-256 (hex)', hex(sha256(verifier))],
            ['code_challenge', challenge],
          ],
          { at: regionBox('full', { bottom: -3.9, top: -0.4 }), size: 0.27, lit: lit ? { row: lit } : null, key: 'values' },
        );
      }, runTime: 0.35, shift: [0, -0.08] });
      const hops: [string, string][] = [
        ['V', 'H'],
        ['H', 'C'],
      ];
      await derive.walk(hops);
      const trail = derive.trail(hops);
      await update(deriveView, { marks: trail });
      await update(deriveView, { marks: { ...trail, C: CHALLENGE } });
      await s.action({ shown: { ...canvas.shown, lit: 'code_challenge' }, runTime: 0.4 });
      // Start with the input and the operation before inspecting the values below.
      s.opening('V', 'edge:V->H#0');
    }

    async function paintAuthorize() {
      const seq = await s.action({ draw: s.show({ source: sequence(flow) }, { box: 'full', build: 'frame' }) });
      canvas.shown = {};
      const seqView = s.diagramView(seq, present);
      // Reveal the messages in order. Keep earlier colours and label only the latest reply.
      reveal = async (messages: typeof flow, color: string, as: string, text: string) => {
        const ids = messages.map(m => m.id);
        const before = canvas.shown.marks;
        if (before) await update(seqView, {});
        await s.liveDiagram(seq, () => seq.reveal(ids));
        await update(seqView, {
          marks: { ...before, ...marked(ids, color, as) },
          notes: [{ id: ids.at(-1)!, text, side: 'below', color }],
        });
      };
      await reveal([authorize], CHALLENGE, 'carries the challenge', 'challenge + S256; verifier not sent');
    }

    async function paintCode() {
      await reveal([redirect], CODE, 'carries the code', 'code bound to the challenge');

    }

    function facts() {
      if (!('verifier' in canvas.state)) throw new Error('The exchange needs a verifier');
      return canvas.state;
    }

    async function paintAttack() {
        const guess = redemption(attack);
        facts().attackerChallenge = guess.digest;
        facts().attackerAccepted = guess.accepted;
        await reveal(attack, s.look.bad, 'attack', `S256(guess) = ${guess.comparison} ${prefix(challenge)}`);
    }

    async function paintExchange() {
      facts().accepted = client.accepted;
      await reveal(exchange, client.accepted ? s.look.good : s.look.bad, client.accepted ? 'accepted' : 'rejected',
        `S256(verifier) = ${client.comparison} bound challenge`);
    }

    async function paintChannels() {
      const map = lanes(flow);
      facts().lanes = map;
      const visible = Object.keys(readable(flow));
      facts().readable = visible;
      await s.action({ draw: channelMap(map, s.drawing),
        runTime: 0.5,
        describe: `Two lanes between the client on the left and the auth server on the right. The red, dashed lane is the browser and the redirect, which another app can read: ${laneWords(map.browser)}. The green lane is the client’s own TLS connection to the token endpoint: ${laneWords(map.tls)}. Another app can read ${listed(visible)}, and not the code_verifier.`,
      });

    }

    async function paintAnyOrder() {
      canvas.state = signInStart();
      // The sequence diagrams are gone: the machine plays under nothing shown.
      canvas.shown = {};
      /** The sign-in the machine plays: the state from here on. */
      const signIn = (st: OAuthState) => having(st, 'requested');
      // Checked on every frame, and through every transition from every state rayner check reaches: a code bound to a
      // challenge never gives the malicious app a token, in the model or in the picture.
      canvas.addInvariant('a code bound to a challenge gives the malicious app no token', (scene) => {
        if (scene !== canvas) return false;
        const st = canvas.state;
        if (!('requested' in st) || typeof st.requested !== 'boolean') return false;
        const said = scene.find('sign-in:label:app-answer')?.family().some((m) => m instanceof Text && m.text === 'Access token') ?? false;
        if (st.challenge !== null && (st.app.answer === 'Access token' || said)) return 'the malicious app holds a token for a code bound to a challenge';
        return true;
      });
      await s.action({ draw: (st, drawing) => signInPicture(signIn(st), drawing),
        describe: () => signInWords(signIn(canvas.state)), runTime: 0.4 });

      const travel = (c: Choreography, id: MessageId, color: string): ScheduledAnimation[] => {
        const message = c.travel(`sign-in:token:${id}`, new Dot({ radius: 0.1, color }), (c.to(`sign-in:msg:${id}`) as Arrow).line, { appear: 0.15, move: 0.7, leave: 0.2 });
        return [
          message.appear,
          new AnimationGroup([message.move, c.enter(`sign-in:msg:${id}`, { create: true }, { runTime: 0.7 })]),
          new AnimationGroup([message.leave, c.enter(`sign-in:label:${id}`, {}, { runTime: 0.3 })]),
        ];
      };
      const machine = new Machine<OAuthState, SignInEvent>(canvas, {
        events: SIGN_IN_EVENTS,
        // What the player's buttons say: who sends what.
        labels: {
          AUTHORIZE: 'Authorize, no challenge', AUTHORIZE_S256: 'Authorize with S256', REDIRECT: 'Redirect to the client',
          INTERCEPT: 'App intercepts the redirect', CLIENT_REDEEMS: 'Client redeems the code', APP_REDEEMS: 'App redeems the code',
        },
        next: (st, event) => signInNext(signIn(st), event),
        // A token request travels there and its answer back (2.6 s); any other message travels once (1.4 s).
        runTime: ({ event }) => (event.endsWith('REDEEMS') ? 2.7 : 1.55),
        transition: t => {
          const after = signIn(t.after), c = t.choreograph();
          // Each message travels from its sender to its receiver as a dot in the colour of what it carries, drawing
          // its arrow; then its label comes in, and the notes under the parties follow.
          const moves = SENDS[t.event].flatMap((id) => travel(c, id, tokenColor(id, after, s.drawing)));
          return new Succession([...moves, c.rest({ runTime: 0.4 })]);
        },
      });
      await machine.sendSequence(['AUTHORIZE_S256', 'INTERCEPT', 'APP_REDEEMS', 'REDIRECT', 'CLIENT_REDEEMS']);
      // A phone opens on the malicious app's request and the server's refusal.
      s.opening('sign-in:label:app-request', 'sign-in:label:app-answer');
    }
  },
});
