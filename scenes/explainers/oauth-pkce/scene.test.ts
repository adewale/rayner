import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadProject} from '../../../explain/testing.ts';
import OAuth from './scene.ts';
import {signInStart, signInNext, type SignInEvent} from './model.ts';
import {isRefusal} from '../../../explain/model.ts';
import {signInWords} from './picture.ts';
import {labelPaperPixels} from '../lib/oracle/diagram-paper-native.ts';

test('both PKCE secret derivation labels retain all captured papers, visible borders and unobscured words at desktop raster widths', async () => {
  const project = await loadProject(OAuth, import.meta.dirname);
  assert.deepEqual(project.scenarios.map(s => s.values.attacker), ['yes', 'no']);
  let cases = 0;
  for (const scenario of project.scenarios) await new scenario.Scene({skipUntil: Infinity, async frame() {}, async stepEnd(scene, step) {
    if (step.name !== 'secret') return;
    for (const [key, text] of [['edge-label:V->H#0', 'SHA-256'], ['edge-label:H->C#0', 'base64url']]) for (const width of [848, 1280]) {
      const seen = await labelPaperPixels(scene, key!, width);
      assert.equal(seen.text, text);
      assert.equal(seen.children, 3, 'both original captured shapes and their word remain; redundant synthetic paper is absent');
      assert.equal(seen.members.length, 3);
      for (const member of seen.members) assert.ok(member.changed > 0, `${key}/${width}/member${member.index} contributes actual native pixels`);
      assert.equal(seen.unobscured, true, 'the actual word equals its unobscured painted-last reference');
      cases++;
    }
  }}).run();
  assert.equal(cases, 8);
});

test('PKCE server note distinguishes an unused code after a wrong guess from a code already redeemed', () => {
  const walk = (...events: SignInEvent[]) => {
    let state = signInStart();
    for (const event of events) {
      const result = signInNext(state, event);
      assert.ok(!isRefusal(result));
      state = result;
    }
    return signInWords(state);
  };
  const start = ['AUTHORIZE_S256', 'INTERCEPT', 'REDIRECT'] as const;
  assert.doesNotMatch(walk('AUTHORIZE_S256'), /code (?:un)?used/);
  assert.match(walk(...start, 'APP_REDEEMS', 'CLIENT_REDEEMS'), /unused at arrival · hash mismatch.*code used now/);
  assert.match(walk(...start, 'CLIENT_REDEEMS', 'APP_REDEEMS'), /spent at arrival.*code used now/);
  assert.match(walk(...start, 'APP_REDEEMS'), /invalid_grant.*code unused/);
  assert.match(walk(...start, 'CLIENT_REDEEMS', 'APP_REDEEMS'), /invalid_grant.*code used/);
  assert.match(walk('AUTHORIZE', 'INTERCEPT', 'APP_REDEEMS'), /Access token.*code used/);
});
