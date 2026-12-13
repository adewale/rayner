import { Scene, Text, Arrow, Dot, AnimationGroup, Succession, FadeIn } from '../../../src/index.ts';
import type { Choreography, DiagramPicture, Stage, View, ExplainerMeta } from '../../../explain/index.ts';
import type { ScheduledAnimation } from '../../../src/index.ts';
import { stage, setting, settingsOf, regionBox, Machine, having } from '../../../explain/index.ts';
import { card } from '../../../explain/drawing.ts';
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
export default class OAuthExplainer extends Scene {
  override state: OAuthState = signInStart();
  override shown: OAuthShown = {};

  static meta = {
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
  } satisfies ExplainerMeta;
  static settings = [setting('attacker', 'Replay the theft against PKCE', [['yes', 'Yes'], ['no', 'No']])];
  override async construct() {
    const attacker = settingsOf(this, OAuthExplainer).attacker === 'yes';
    const s = stage(this, { headingSize: 0.6, style: STYLE });
    const flow = numbered(pkceFlow(attacker));
    const authorize = flow.find(m => 'code_challenge' in m.carries)!;
    const challenge = authorize.carries.code_challenge!;
    const redirect = flow.find(m => m.to === 'C' && 'code' in m.carries)!;
    const present = (_state: OAuthState, shown: OAuthShown) => shown;
    const update = async (view: View, picture: DiagramPicture) => {
      this.shown = picture;
      await view.sync({ runTime: 0.45 });
    };

    // 1. The theft, before any fix: the code alone buys a token.
    await this.step('stolen', {
      title: 'Without PKCE, a stolen code can buy a token',
      line: 'Predict: the thief has the code and public request fields. What could stop it?',
      caption:
        'A mobile or desktop app often gets its authorization code back as a redirect to a custom URI scheme. Another app on the device can register the same scheme, and the operating system may hand it the redirect and its code (RFC 7636 §1). This public client has no client secret. The thief knows the ordinary token-request fields, such as the client ID and redirect URI, so presenting the stolen code gets it an access token in this unprotected exchange.',
    });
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
    s.opening(...thief.map((id) => theftView.current.find(id)!));
    this.state = { stolenAccepted: stolen.at(-1)!.text === 'Access token' };

    // 2. The fix: a secret the code is bound to, sent ahead only as its hash.
    await this.step('secret', {
      title: 'Answer: bind the code to a secret the real client keeps',
      line: 'The challenge is the base64url SHA-256 of the verifier.',
      caption:
        `Anyone could extract a fixed secret from a copy of the app. For each sign-in, the client generates a fresh random code_verifier. It sends the server a code_challenge computed by hashing the verifier with SHA-256 and encoding the result in base64url. The server stores that challenge. Redeeming the code also needs the verifier, which never passes through the redirect. This is PKCE (Proof Key for Code Exchange). The card uses RFC 7636’s example verifier.`,
    });
    await s.clear();
    const derive = await s.show(
      {
        source: 'graph LR\nV[code_verifier] -->|SHA-256| H[32-byte digest]\nH -->|base64url| C[code_challenge]',
      },
      { box: regionBox('full', { bottom: 0, top: 3.15 }) },
    );
    this.state = { verifier: VERIFIER, challenge };
    this.shown = {};
    const deriveView = s.diagramView(derive, present);
    const values = s.view((state, { lit }, drawing) => {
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
    });
    await s.enter(values, { runTime: 0.35, shift: [0, -0.08] });
    const hops: [string, string][] = [
      ['V', 'H'],
      ['H', 'C'],
    ];
    await derive.walk(hops);
    const trail = derive.trail(hops);
    await update(deriveView, { marks: trail });
    await update(deriveView, { marks: { ...trail, C: CHALLENGE } });
    this.shown.lit = 'code_challenge';
    await values.sync({ runTime: 0.4 });

    // The same messages supply both the arrows and the answer to the prediction.
    const attack = flow.filter(m => m.from === 'X' || m.to === 'X');
    const exchange = flow.filter(m => m.channel === 'tls' && (m.from === 'C' || m.to === 'C'));
    const reply = (attacker ? attack : exchange).at(-1)!;
    // Compare what each token request actually sent with what the authorization request bound.
    const redemption = (messages: typeof flow) => {
      const request = messages.find(m => 'code_verifier' in m.carries)!;
      const digest = pkceChallenge(request.carries.code_verifier!);
      const accepted = messages.at(-1)!.text === 'Access token';
      return { digest, accepted, comparison: `${prefix(digest)} ${digest === challenge ? '=' : '≠'}` };
    };

    await this.step('authorize', {
      title: 'The authorization request carries the challenge and S256',
      line: 'It goes through the browser, so treat the challenge as public.',
      caption:
        'The client sends the challenge and the S256 method in the authorization request, through the user’s browser. The challenge is public. The client keeps the verifier. The user then signs in and consents at the auth server.',
    });
    await s.clear();
    const seq = await s.show({ source: sequence(flow) }, { box: 'full', build: 'frame' });
    this.shown = {};
    const seqView = s.diagramView(seq, present);
    // Reveal the messages in order. Keep earlier colours and label only the latest reply.
    const reveal = async (messages: typeof flow, color: string, as: string, text: string) => {
      const ids = messages.map(m => m.id);
      const before = this.shown.marks;
      if (before) await update(seqView, {});
      await s.liveDiagram(seq, () => seq.reveal(ids));
      await update(seqView, {
        marks: { ...before, ...marked(ids, color, as) },
        notes: [{ id: ids.at(-1)!, text, side: 'below', color }],
      });
    };
    await reveal([authorize], CHALLENGE, 'carries the challenge', 'challenge + S256; verifier not sent');

    await this.step('code', {
      title: 'The redirect carries a short-lived code bound to the challenge',
      line: attacker
        ? 'Predict: the malicious app catches this code again. What happens when it redeems it?'
        : 'Predict: the client redeems this code with its original verifier. What will the server return?',
      predict: { options: ['Access token', 'invalid_grant'], answer: reply.text },
      caption: 'The server binds a short-lived code to the challenge. An app reading the redirect can see the code. Even knowing the public challenge leaves it one secret short. The verifier stayed with the client.',
    });
    await reveal([redirect], CODE, 'carries the code', 'code bound to the challenge');

    if (attacker) {
      await this.step('attack', {
        title: 'Answer: invalid_grant. The stolen code fails without the verifier',
        line: 'S256 of the guess differs from the challenge bound to the code.',
        caption:
          'The malicious app catches the redirect and its code as before, but the token request now needs a verifier. Lacking it, the app sends a guess. The server computes S256 of the guess, compares it with the challenge stored with the code, finds they differ and answers invalid_grant. The note shows six characters of each value. The server compares every character.',
      });
      const guess = redemption(attack);
      this.state.attackerChallenge = guess.digest;
      this.state.attackerAccepted = guess.accepted;
      await reveal(attack, s.look.bad, 'attack', `S256(guess) = ${guess.comparison} ${prefix(challenge)}`);
    }

    await this.step('exchange', {
      title: 'The real client redeems the code: S256 of its verifier matches',
      line: attacker
        ? 'The calculation that rejected the guess now finds equal values.'
        : 'The server hashes the verifier and compares it with the stored challenge.',
      caption:
        'The real client sends the code with the verifier it kept. The server computes S256 of the verifier, finds that it equals the challenge stored with the code, and returns an access token, provided its usual checks on the code and the client also pass.',
    });
    const client = redemption(exchange);
    this.state.accepted = client.accepted;
    await reveal(exchange, client.accepted ? s.look.good : s.look.bad, client.accepted ? 'accepted' : 'rejected',
      `S256(verifier) = ${client.comparison} bound challenge`);

    // The same sign-in redrawn by channel instead of by time: one lane another app can read, one it cannot.
    await this.step('channels', {
      title: 'The code crosses the browser; the verifier does not',
      line: 'Trace the verifier. Which lane does it use?',
      caption:
        'Follow the code through both lanes. Another app can read the challenge and the code on the browser and redirect route. The verifier goes only in the client’s own TLS request with the code. Finding a verifier whose S256 matches the challenge is infeasible. The protection depends on keeping the verifier secret. An attacker who can read the app’s memory gets both.',
    });
    const map = lanes(flow);
    this.state.lanes = map;
    this.state.readable = Object.keys(readable(flow));
    await s.clear();
    await s.enter(...channelMap(map, s.drawing), {
      runTime: 0.5,
      describe: `Two lanes between the client on the left and the auth server on the right. The red, dashed lane is the browser and the redirect, which another app can read: ${laneWords(map.browser)}. The green lane is the client’s own TLS connection to the token endpoint: ${laneWords(map.tls)}. Another app can read ${listed(this.state.readable)}, and not the code_verifier.`,
    });
    if (attacker) await this.anyOrder(s);
  }

  /**
   * The theft replayed as a machine (model.ts: signInNext): the client's request, the redirect to each app and each
   * app's token request, in any order the protocol allows. The run plays the malicious app's head start; rayner check
   * plays every order, and the invariant below holds in each.
   */
  async anyOrder(s: Stage) {
    await this.step('any-order', {
      title: 'Even redeemed first, the stolen code gets invalid_grant',
      line: 'The malicious app catches the redirect first and redeems before the client has the code.',
      caption:
        'Here the malicious app catches the redirect first and redeems at once. The server compares S256 of its guess with the stored challenge and answers invalid_grant; in this model the code stays unused, so the client’s request with the verifier still gets the token. With the challenge in the authorization request, in every order of these messages the malicious app never gets a token. Without it, whichever app redeems first gets the token: a code is used once.',
    });
    await s.clear();
    this.state = signInStart();
    // The sequence diagrams are gone: the machine plays under nothing shown.
    this.shown = {};
    /** The sign-in the machine plays: the state from here on. */
    const signIn = (st: OAuthState) => having(st, 'requested');
    const sheet = s.view((st, _shown, drawing) => signInPicture(signIn(st), drawing));
    s.keep(sheet, { describe: () => signInWords(signIn(this.state)) });
    // Checked on every frame, and through every transition from every state rayner check reaches: a code bound to a
    // challenge never gives the malicious app a token, in the model or in the picture.
    this.addInvariant('a code bound to a challenge gives the malicious app no token', (scene) => {
      if (!(scene instanceof OAuthExplainer)) return false;
      const st = scene.state;
      if (!('requested' in st) || typeof st.requested !== 'boolean') return false;
      const said = sheet.current.find('sign-in:label:app-answer')?.family().some((m) => m instanceof Text && m.text === 'Access token') ?? false;
      if (st.challenge !== null && (st.app.answer === 'Access token' || said)) return 'the malicious app holds a token for a code bound to a challenge';
      return true;
    });
    await this.play(new FadeIn(sheet, { runTime: 0.4 }));

    const travel = (c: Choreography, id: MessageId, color: string): ScheduledAnimation[] => {
      const message = c.travel(`sign-in:token:${id}`, new Dot({ radius: 0.1, color }), (c.to(`sign-in:msg:${id}`) as Arrow).line, { appear: 0.15, move: 0.7, leave: 0.2 });
      return [
        message.appear,
        new AnimationGroup([message.move, c.enter(`sign-in:msg:${id}`, { create: true }, { runTime: 0.7 })]),
        new AnimationGroup([message.leave, c.enter(`sign-in:label:${id}`, {}, { runTime: 0.3 })]),
      ];
    };
    const machine = new Machine<OAuthState, SignInEvent>(this, {
      events: SIGN_IN_EVENTS,
      // What the player's buttons say: who sends what.
      labels: {
        AUTHORIZE: 'Authorize, no challenge', AUTHORIZE_S256: 'Authorize with S256', REDIRECT: 'Redirect to the client',
        INTERCEPT: 'App intercepts the redirect', CLIENT_REDEEMS: 'Client redeems the code', APP_REDEEMS: 'App redeems the code',
      },
      next: (st, event) => signInNext(signIn(st), event),
      views: [sheet],
      // A token request travels there and its answer back (2.6 s); any other message travels once (1.4 s).
      runTime: ({ event }) => (event.endsWith('REDEEMS') ? 2.7 : 1.55),
      transition: t => {
        const after = signIn(t.after), c = t.choreograph(sheet);
        // Each message travels from its sender to its receiver as a dot in the colour of what it carries, drawing
        // its arrow; then its label comes in, and the notes under the parties follow.
        const moves = SENDS[t.event].flatMap((id) => travel(c, id, tokenColor(id, after, s.drawing)));
        return new Succession([...moves, c.rest({ runTime: 0.4 })]);
      },
    });
    await machine.sendSequence(['AUTHORIZE_S256', 'INTERCEPT', 'APP_REDEEMS', 'REDIRECT', 'CLIENT_REDEEMS']);
    // A phone opens on the malicious app's request and the server's refusal.
    s.opening(...['app-request', 'app-answer'].map((id) => sheet.current.find(`sign-in:label:${id}`)!));
  }
}
