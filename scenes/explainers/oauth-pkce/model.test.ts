import { exploreModel } from '../../../explain/testing.ts';
import { test } from 'node:test';
import { isRefusal } from '../../../explain/model.ts';
import assert from 'node:assert/strict';
import { fc, params } from '../lib/pbt.ts';
import { createHash } from 'node:crypto';
import { answerFor, sha256, pkceChallenge, redeem, theftFlow, pkceFlow, lanes, readable, signInStart, signInNext, SIGN_IN_EVENTS, VERIFIER, GUESS } from './model.ts';
import type { SignIn, SignInEvent } from './model.ts';

test('SHA-256 and PKCE agree with independent crypto and the RFC 7636 vector', () => {
  const checkHash = (input: string) => {
    const expected = createHash('sha256').update(input).digest();
    assert.deepEqual(Buffer.from(sha256(input)), expected);
    assert.equal(pkceChallenge(input), expected.toString('base64url'));
  };
  // Independent UTF-8 hashing at SHA's one/two-block padding boundaries, with
  // NUL, non-BMP characters and lone surrogates handled by TextEncoder/Node.
  for (const size of [0, 1, 55, 56, 63, 64, 65, 119, 120, 127, 128]) checkHash('x'.repeat(size));
  for (const text of ['\0', 'é中文😀', '\ud800', '\udfff']) checkHash(text);
  const utf16 = fc.array(fc.integer({ min: 0, max: 0xffff }), { maxLength: 192 })
    .map((units) => String.fromCharCode(...units));
  fc.assert(fc.property(utf16, checkHash), params(300));
  assert.equal(
    pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'),
    'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
  );
});

/** The sign-in after `e`, or undefined where the protocol refuses it. */
const after = (state: SignIn, e: SignInEvent): SignIn | undefined => {
  const next = signInNext(state, e);
  return isRefusal(next) ? undefined : next;
};

// RFC 7636 appendix B: this verifier's S256 challenge.
const CHALLENGE = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM';

/** Every complete order of the sign-in's events the protocol allows, from the start, with the state each reaches. */
function everyOrder(): { events: SignInEvent[]; state: SignIn }[] {
  const out: { events: SignInEvent[]; state: SignIn }[] = [];
  const walk = (state: SignIn, events: SignInEvent[]) => {
    const next = SIGN_IN_EVENTS.flatMap((e) => { const s = after(state, e); return s ? [[e, s] as const] : []; });
    if (!next.length) out.push({ events, state });
    for (const [e, s] of next) walk(s, [...events, e]);
  };
  walk(signInStart(), []);
  return out;
}

test('the token endpoint: without a bound challenge the code alone is redeemed; with one, only a verifier whose S256 matches', () => {
  assert.equal(VERIFIER, 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk');
  assert.equal(createHash('sha256').update(VERIFIER).digest('base64url'), CHALLENGE);
  // RFC 6749 §4.1.3: a public client's code needs no client secret.
  assert.equal(redeem(undefined, undefined), 'Access token');
  // RFC 7636 §4.6: equal values continue; unequal values are invalid_grant.
  assert.equal(redeem(CHALLENGE, VERIFIER), 'Access token');
  assert.equal(redeem(CHALLENGE, GUESS), 'invalid_grant');
  for (const other of ['', VERIFIER.slice(1), VERIFIER + 'x', CHALLENGE])
    assert.equal(redeem(CHALLENGE, other), 'invalid_grant', other);
  // §4.5 makes code_verifier required; this model does not answer for a request without one.
  assert.throws(() => redeem(CHALLENGE, undefined), /not modelled/);
});

test('the verifier travels only in the client’s token request, never through the browser or a redirect', () => {
  for (const attacker of [false, true]) {
    const flow = pkceFlow(attacker);
    const withVerifier = flow.filter((m) => Object.values(m.carries).includes(VERIFIER));
    assert.deepEqual(
      withVerifier.map((m) => [m.from, m.to, m.channel]),
      [['C', 'S', 'tls']],
      `attacker ${attacker}`,
    );
    // RFC 7636 §4.3–4.5: the authorization request carries the challenge and its method; the redirect, the code.
    const front = flow.filter((m) => m.channel === 'browser');
    assert.deepEqual(front.map((m) => Object.keys(m.carries)), [
      ['code_challenge', 'code_challenge_method'],
      ['code'],
      ...(attacker ? [['code']] : []),
    ]);
    assert.equal(front[0]!.carries.code_challenge, CHALLENGE);
    assert.ok(front.every((m) => !('code_verifier' in m.carries)));
    // The server's answers are the endpoint's: the real verifier gets a token, the thief's guess does not.
    const answers = flow.filter((m) => m.from === 'S' && m.channel === 'tls').map((m) => [m.to, m.text]);
    assert.deepEqual(answers, [...(attacker ? [['X', 'invalid_grant']] : []), ['C', 'Access token']]);
  }
});

test('without PKCE the intercepted code is redeemed by the app that caught it', () => {
  const flow = theftFlow();
  assert.deepEqual(flow.at(-1), { from: 'S', to: 'M', text: 'Access token', channel: 'tls', carries: {} });
  assert.ok(flow.every((m) => !('code_challenge' in m.carries) && !('code_verifier' in m.carries)));
});

test('the channel map: another app reads the challenge and the code, and no value it reads redeems the code', () => {
  for (const attacker of [false, true]) {
    const flow = pkceFlow(attacker), map = lanes(flow);
    // The client's own messages, by channel and in order: the challenge and the code cross the browser lane,
    // the code and the verifier the TLS lane, whether or not a malicious app also caught the redirect.
    assert.deepEqual(map.browser.map((m) => [m.from, m.to, m.carries]), [
      ['C', 'S', ['code_challenge', 'code_challenge_method']],
      ['S', 'C', ['code']],
    ], `attacker ${attacker}`);
    assert.deepEqual(map.tls.map((m) => [m.from, m.to, m.carries, m.text]), [
      ['C', 'S', ['code', 'code_verifier'], 'Token request: code + code_verifier'],
      ['S', 'C', [], 'Access token'],
    ], `attacker ${attacker}`);
    // What an app that reads the browser lane holds: the challenge, its method and the code, never the verifier.
    const held = readable(flow);
    assert.deepEqual(Object.keys(held), ['code_challenge', 'code_challenge_method', 'code']);
    assert.equal(held.code_challenge, CHALLENGE);
    assert.ok(!Object.values(held).includes(VERIFIER));
    // Presented as the verifier, none of those values redeems the code bound to the challenge.
    for (const value of Object.values(held)) assert.equal(redeem(CHALLENGE, value), 'invalid_grant', value);
  }
  // Before PKCE the same lane holds the code, and the code alone was enough.
  assert.deepEqual(Object.keys(readable(theftFlow())), ['code']);
});

test('in every order of the sign-in’s messages, only a request without a challenge lets the malicious app get a token', () => {
  const orders = everyOrder();
  // Two requests, then the two deliveries and two token requests in any order the code allows: six orders each.
  assert.equal(orders.length, 12);
  for (const { events, state } of orders) {
    assert.equal(events.length, 5, events.join(' '));
    if (state.challenge !== null) {
      // Bound to the challenge: the guess is refused in every order, and the client, with its verifier, is not.
      assert.equal(state.challenge, CHALLENGE);
      assert.equal(state.app.answer, 'invalid_grant', events.join(' '));
      assert.equal(state.client.answer, 'Access token', events.join(' '));
    } else {
      // No challenge: whichever app redeems first gets the token, and the code, used once, is refused to the other.
      const first = events.find((e) => e === 'CLIENT_REDEEMS' || e === 'APP_REDEEMS') === 'APP_REDEEMS' ? 'app' : 'client';
      assert.equal(state[first].answer, 'Access token', events.join(' '));
      assert.equal(state[first === 'app' ? 'client' : 'app'].answer, 'invalid_grant', events.join(' '));
    }
  }
  assert.ok(orders.some(({ state }) => state.challenge === null && state.app.answer === 'Access token'), 'without a challenge the theft can work');
  // Every state on the way, not only the ends: with the challenge stored, the app never holds a token.
  const seen = exploreModel({ start: signInStart(), events: SIGN_IN_EVENTS, next: signInNext });
  assert.equal(seen.length, 21);
  assert.ok(seen.every(({ state: s }) => s.challenge === null || s.app.answer !== 'Access token'));
});

test('the sign-in refuses what the protocol refuses, and agrees with the flows the diagrams draw', () => {
  const run = (events: SignInEvent[]) => events.reduce<SignIn | undefined>((s, e) => s && after(s, e), signInStart());
  /** Why the last of `events` is refused, after the ones before it. */
  const why = (events: SignInEvent[]) => {
    const refused = signInNext(run(events.slice(0, -1))!, events.at(-1)!);
    return isRefusal(refused) ? refused.reason : undefined;
  };
  // Nothing is delivered or redeemed before the request; one request per sign-in; one delivery and one answer per app.
  // Each refusal says which rule, in the reader's words.
  for (const e of ['REDIRECT', 'INTERCEPT'] as const) assert.equal(why([e]), 'there is no code to redirect yet: the client has not sent its authorization request', e);
  assert.equal(why(['CLIENT_REDEEMS']), 'the client has no code to redeem: no redirect has brought it one');
  assert.equal(why(['APP_REDEEMS']), 'the malicious app has no code to redeem: no redirect has brought it one');
  assert.equal(why(['AUTHORIZE_S256', 'AUTHORIZE']), 'the client has sent its authorization request already, and a sign-in sends one');
  assert.equal(why(['AUTHORIZE_S256', 'REDIRECT', 'REDIRECT']), 'the redirect has brought the code to the client already');
  assert.equal(why(['AUTHORIZE_S256', 'INTERCEPT', 'INTERCEPT']), 'the malicious app has caught the redirect already');
  assert.equal(why(['AUTHORIZE_S256', 'INTERCEPT', 'CLIENT_REDEEMS']), 'the client has no code to redeem: no redirect has brought it one', 'the client cannot redeem a code it has not received');
  assert.equal(why(['AUTHORIZE_S256', 'INTERCEPT', 'APP_REDEEMS', 'APP_REDEEMS']), 'the malicious app has redeemed the code already, and the server answered invalid_grant');
  // pkceFlow's order and theftFlow's order give the answers those flows draw.
  const pkce = run(['AUTHORIZE_S256', 'REDIRECT', 'INTERCEPT', 'APP_REDEEMS', 'CLIENT_REDEEMS'])!;
  const answers = pkceFlow(true).filter((m) => m.from === 'S' && m.channel === 'tls').map((m) => m.text);
  assert.deepEqual([pkce.app.answer, pkce.client.answer], answers);
  assert.equal(run(['AUTHORIZE', 'REDIRECT', 'INTERCEPT', 'APP_REDEEMS'])!.app.answer, theftFlow().at(-1)!.text);
});

test('a second matching verifier fails because the code has already been spent', () => {
  const ready = after(after(signInStart(), 'AUTHORIZE_S256')!, 'REDIRECT')!;
  const issued = after(ready, 'CLIENT_REDEEMS')!;
  assert.equal(issued.client.answer, 'Access token');
  assert.equal(issued.challenge, ready.challenge);
  assert.equal(answerFor(issued, 'client'), 'invalid_grant');
});
