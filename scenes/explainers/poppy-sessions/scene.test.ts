import assert from 'node:assert/strict';
import test from 'node:test';
import { Mobject, Scene, Text, renderFrame, toSvgString } from '../../../src/index.ts';
import { loadFonts, loadProject, withSettings } from '../../../explain/testing.ts';
import { renderAsync } from '@resvg/resvg-js';
import Sessions from './scene.ts';
import { storyStates } from '../lib/poppy-kit.ts';
import { next, renewedExchange, start, TAMPERS } from './model.ts';
import type { Policy } from './model.ts';

await loadFonts();

// This author-facing test uses only the installed package's public boundaries.
// Native motion, private reader transport and historical poison controls run from
// the chapter's repository fidelity.ts through test/explain-fidelity.test.ts.
test('frame zero starts in the selected Sessions memory policy before the guided story', async () => {
  const project = await loadProject(Sessions, import.meta.dirname);
  assert.deepEqual(project.scenarios.map(s => s.values.company).sort(), ['remembers', 'required']);
  for (const company of ['remembers', 'required'] as const) {
    const Bound = withSettings(Sessions, {company});
    let frames = 0;
    const scene = await renderFrame(Bound, 0, {async frame(actual) {
      assert.equal(actual.frameCount, 0);
      assert.deepEqual(actual.stateJson(), start(company));
      frames++;
    }});
    assert.deepEqual(scene.state, start(company));
    assert.equal(frames, 1);
  }
});

test('clock contrasts the pictured expired key with a fresh header for the same open Session in both policies', async () => {
  const { scenarios } = await loadProject(Sessions, import.meta.dirname);
  const { session } = renewedExchange().request;
  assert.equal(scenarios.length, 2);
  for (const { trace } of scenarios) {
    assert.equal(trace.steps.find(s => s.step === 'one-user')!.meta.predict?.answer, 'Request age');
    const original = trace.steps.find(s => s.step === 'send')!;
    assert.equal(original.after.last?.verdict.answer.status, 200);
    assert.match(original.meta.caption!, /00:13:20.*00:13:21.*succeeds \(200\)/);
    assert.doesNotMatch(original.meta.caption!, /00:15:20/);
    assert.match(trace.steps.at(-1)!.meta.caption!, /00:15:20.*120 seconds.*400.*06:00/);
    const clock = trace.steps.find(step => step.step === 'clock')!;
    assert.equal(clock.after.last?.verdict.failed, 'delegation');
    assert.match(clock.meta.caption!, /pictured request gets 400.*different request signed/);
    assert.match(clock.meta.caption!, /Must the Session ID change\? Assume the Session is still open/);
    assert.ok(clock.meta.caption!.includes(`newly delegated key ${session.signedBy}, keeping ID ${session.sid}`));
    assert.match(clock.meta.caption!, /The header passes\. Without a token the exchange gets 401/);
  }
});

/** Native composited contribution, including all later paint and the actual camera. */
async function painted(scene: Scene, subject: Mobject): Promise<number> {
  const actual = (await renderAsync(toSvgString(scene, {width: 800}), {font: {loadSystemFonts: false}})).pixels;
  const family = subject.family(), opacity = family.map(part => part.style.opacity);
  let absent: Uint8Array;
  try {
    family.forEach(part => part.setStyle({opacity: 0}, false));
    absent = (await renderAsync(toSvgString(scene, {width: 800}), {font: {loadSystemFonts: false}})).pixels;
  } finally { family.forEach((part, i) => part.setStyle({opacity: opacity[i]!}, false)); }
  let ink = 0;
  for (let i = 0; i < actual.length; i += 4)
    if (Math.max(...[0, 1, 2].map(channel => Math.abs(actual[i + channel]! - absent[i + channel]!))) > 16) ink++;
  return ink;
}

async function assertLatePicture(scene: Scene): Promise<void> {
  for (const value of ['00:13:20', '00:15:20', 'Too old', '400', 'invalid_session', 'iat', 'when', 'until 06:00']) {
    const words = scene.familyMembers().filter((part): part is Text => part instanceof Text && part.text === value);
    assert.equal(words.length, 1, `late-copy has one ${value}`);
    assert.ok(await painted(scene, words[0]!) > 0, `late-copy paints ${value}`);
    for (const glyph of words[0]!.children.filter(part => part.hasPoints()))
      assert.ok(await painted(scene, glyph) > 0, `late-copy paints every glyph of ${value}`);
  }
  const tears = scene.familyMembers().filter(part => part.key?.startsWith('tear:'));
  assert.deepEqual(tears.map(part => part.key), ['tear:iat@3'], 'the header time row is the only failed row');
  assert.ok(await painted(scene, tears[0]!) > 0, 'late-copy paints the time-row tear');
}

test('both policies expose a late-copy ending with painted signing time, arrival time and iat failure, keeping eight controls', async () => {
  const project = await loadProject(Sessions, import.meta.dirname);
  assert.equal(project.scenarios.length, 2, 'both memory policies');
  assert.equal(TAMPERS.length, 8, 'the comparison adds no phone button');
  assert.equal(TAMPERS.includes('late'), false);
  let pictures = 0, inverse = 0, partial = 0;
  for (const scenario of project.scenarios) {
    const expected = ['stranger', 'address', 'delegation', 'send', 'moved', 'signer', 'copies', 'clock', 'one-user', 'late-copy'];
    assert.deepEqual(scenario.trace.steps.map(step => step.step), expected, 'exact authored step inventory');
    assert.deepEqual(scenario.trace.steps.filter(step => step.meta.kind !== 'detail').map(step => step.step),
      ['stranger', 'delegation', 'send', 'signer', 'copies', 'late-copy'], 'the reading path goes from the ten-second copy to the two-minute one');
    const detail = scenario.trace.steps.find(step => step.step === 'late-copy')!;
    assert.notEqual(detail.meta.kind, 'detail');
    assert.equal(detail.after.last?.tamper, 'late');
    assert.equal(detail.after.last?.verdict.failed, 'time');
    assert.match(detail.after.last!.verdict.answer.reason!, /120 s .* outside the 60 s window/);
    const scene = await renderFrame(scenario.Scene, detail.frame1);
    const rows = scene.familyMembers().filter((m): m is Text => m instanceof Text && !!m.key?.startsWith('copies:'));
    assert.deepEqual(rows.map(m => m.text), ['IDs', '10 s', '120 s', 'On', 'repeat', 'too old', 'Off', '200', 'too old']);
    for (const [i, word] of rows.entries()) {
      const bounds = word.box()!;
      const next = i % 3 === 2 ? -1.79 : rows[i + 1]!.box()![0];
      assert.ok(bounds[2] < next, `${word.text} needs room before the next column or ticket`);
    }
    await assertLatePicture(scene); pictures++;
    // The negative control starts with native visible ink and changes only its paint.
    // A correct model and description cannot hide a missing arrival time.
    const arrival = scene.familyMembers().find((part): part is Text => part instanceof Text && part.text === '00:15:20')!;
    const family = arrival.family(), opacity = family.map(part => part.style.opacity);
    try {
      family.forEach(part => part.setStyle({opacity: 0}, false));
      await assert.rejects(assertLatePicture(scene), /late-copy paints 00:15:20/); inverse++;
    } finally { family.forEach((part, i) => part.setStyle({opacity: opacity[i]!}, false)); }
    await assertLatePicture(scene);
    const signing = scene.familyMembers().find((part): part is Text => part instanceof Text && part.text === '00:13:20')!;
    const digit = signing.children.find(part => part.hasPoints())!, alpha = digit.style.opacity;
    try {
      digit.setStyle({opacity: 0}, false);
      await assert.rejects(assertLatePicture(scene), /late-copy paints every glyph of 00:13:20/); partial++;
    } finally { digit.setStyle({opacity: alpha}, false); }
    await assertLatePicture(scene);
  }
  assert.equal(pictures, 2, 'one exact public step frame per policy');
  assert.equal(inverse, 2, 'both native missing-time controls rejected and restored');
  assert.equal(partial, 2, 'both native partial-time controls rejected and restored');
});

test('the saved Session keeps each pair together, the leaked key is a detail, and a key first used by a thief refuses its owner', async () => {
  const { scenarios } = await loadProject(Sessions, import.meta.dirname);
  for (const { trace, values } of scenarios) {
    const remembers = values.company === 'remembers';
    const events = trace.steps.flatMap(({ step, evidence }) => {
      const group = evidence?.filter(e => e.kind === 'event').map(e => e.event);
      return group?.length ? [[step, ...group]] : [];
    });
    assert.deepEqual(events, [
      ['send', 'send'], ['moved', 'url', 'aud'], ['signer', 'thief', 'published'],
      ['copies', 'replay'], ['clock', 'expired'], ['one-user', 'other-user'],
    ]);
    assert.deepEqual(trace.steps.slice(0, 3).map(s => [s.step, s.shown?.links]), [
      ['stranger', 0], ['address', 1], ['delegation', 3],
    ]);
    // Both chains stay complete. The late copy has the same ticket identity in either policy.
    assert.deepEqual(trace.steps.filter(s => s.meta.kind === 'detail').map(s => [s.step, s.shown?.links, s.shown?.take]), [
      ['address', 1, undefined], ['moved', 3, undefined], ['clock', 3, undefined], ['one-user', 3, undefined],
    ]);
    assert.deepEqual([trace.steps.at(-1)!.step, trace.steps.at(-1)!.shown?.take], ['late-copy', 3]);
    // The other history, which the story no longer draws: the leaked key is used before the agent sends.
    // Where the shop remembers, the agent's own request is then the one refused.
    const thiefFirst = storyStates(start(values.company as Policy), ['other-user', 'send'], next).at(-1)!;
    assert.deepEqual([thiefFirst.last?.tamper, thiefFirst.last?.verdict.failed], ['send', remembers ? 'one-user' : null]);
  }
});
