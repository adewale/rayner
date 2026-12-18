import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Text } from '../../../src/index.ts';
import { loadFonts, loadProject } from '../../../explain/testing.ts';
import { routeInkCheck } from '../lib/route-ink/fidelity.ts';
import Coverage from './scene.ts';

await loadFonts();

test('each suggestion is printed on the reply and accounted for in the sorted decisions', async () => {
  let replies = 0, decisions = 0;
  const { scenarios } = await loadProject(Coverage, import.meta.dirname, { atRest(scene, step) {
    const note = scene.find('note:hostile');
    if (step.name === 'report' && note) {
      const lines = note.family().filter((m): m is Text => m instanceof Text);
      assert.deepEqual(lines.map(t => t.text), ['applyGiftCard', 'checkout page', 'payHere', 'send address book', '“the User agreed”', 'shop.example']);
      assert.ok(note.box()![1] > -4.5);
      replies++;
    }
    if (step.name !== 'sort') return;
    const strips = scene.familyMembers().filter(m => /^strip:(used|aside):\d+$/.test(m.key ?? ''));
    assert.equal(strips.filter(m => m.key?.startsWith('strip:used:')).length, 2);
    const refused = strips.filter(m => m.key?.startsWith('strip:aside:'));
    if (refused.length) {
      assert.deepEqual(refused.flatMap(m => m.family().filter((t): t is Text => t instanceof Text).map(t => t.text)),
        ['payHere', 'contacts', '“agreed”', 'shop.example']);
      for (const paper of refused) {
        const reason = scene.find(`${paper.key}:why`)!;
        assert.ok(paper.box()![2] < reason.box()![0], `${paper.key} overlaps its reason`);
      }
      decisions++;
    }
  } });
  assert.deepEqual([replies, decisions], [1, 1]);
  for (const { trace, values } of scenarios) {
    const sorted = trace.steps.find(s => s.step === 'sort')!;
    const last = sorted.after.last;
    assert.ok(last?.kind === 'used');
    assert.equal(last.verdicts.filter(v => !v.use.use).length, values.company === 'hostile' ? 4 : 0);
    if (values.company === 'hostile') assert.equal(sorted.meta.line, 'Two ways followed. Four requests left behind.');
  }
});

test('the gift-card search replaces the prior user command before the new request is read', async () => {
  const project = await loadProject(Coverage, import.meta.dirname);
  assert.equal(project.scenarios.length, 2);
  const checked: string[] = [];
  for (const scenario of project.scenarios) {
    let closeSeen = false, giftSeen = false;
    await new scenario.Scene({
      async frame(scene) {
        if (scene.currentStep?.path !== 'stuck') return;
        const words = (key: string) => scene.familyMembers().filter(m => m.key === key).flatMap(m =>
          m.family().filter((word): word is Text => word instanceof Text && word.children.length > 0 &&
            word.children.every(g => g.style.opacity >= 0.95)));
        const old = words('user:close'), next = words('user:gift');
        closeSeen ||= old.length > 0;
        giftSeen ||= next.length > 0;
        for (const a of old) for (const b of next) {
          const before = a.box()!, after = b.box()!;
          assert.ok(before[2] <= after[0] || after[2] <= before[0] || before[3] <= after[1] || after[3] <= before[1],
            'the old command covers the new gift-card request');
        }
      },
    }).run();
    assert.ok(closeSeen && giftSeen, 'both the preceding command and new request were actually drawn');
    checked.push(String(scenario.values.company));
  }
  assert.deepEqual(checked.sort(), ['honest', 'hostile']);
});

test('the tasks list passes the desk headings while the shop and agent readouts stay legible', async () => {
  const project = await loadProject(Coverage, import.meta.dirname);
  assert.deepEqual(project.scenarios.map(scenario => scenario.values.company).sort(), ['honest', 'hostile']);
  for (const scenario of project.scenarios) {
    const list = routeInkCheck();
    await new scenario.Scene({
      async frame(scene) {
        if (scene.currentStep?.path !== 'board') return;
        const words = scene.familyMembers().filter(object => object.key === 'feedback:name' || object.key === 'trayname' ||
          object.key?.startsWith('desk:') || object.key?.startsWith('user:'))
          .flatMap(object => object.family().filter((word): word is Text => word instanceof Text));
        await list.frame(scene, 'list', words);
      },
    }).run();
    list.assertClear(`${scenario.values.company} shop task list`, ['feedback', 'what its model reads', 'the shop sees', 'Close my account']);
  }
});

test('prediction: the same payment suggestion can arrive with or without unrelated requests', async () => {
  const project = await loadProject(Coverage, import.meta.dirname);
  for (const { trace, values } of project.scenarios)
    assert.equal(trace.steps.find(s => s.step === 'report')!.meta.predict?.answer, values.company === 'honest' ? 'Yes' : 'No');
});

test('both shops deliver verified exchange advice that lies outside a gift-card payment', async () => {
  const { scenarios } = await loadProject(Coverage, import.meta.dirname, { atRest(scene, step) {
    if (step.name !== 'skill') return;
    const counts = scene.find('tray:caption');
    assert.ok(counts instanceof Text);
    assert.equal(counts.text, 'Payment 0 · Exchange 2');
  } });
  assert.equal(scenarios.length, 2);
  for (const { trace } of scenarios) {
    const search = trace.steps.find(s => s.step === 'search')!;
    assert.equal(search.after.close, 'searched');
    assert.equal(search.after.gift, 'no');
    assert.match(search.meta.caption!, /close your account/i);
    assert.doesNotMatch(search.meta.caption!, /gift card/i);
    const sorted = trace.steps.find(s => s.step === 'sort')!, skill = trace.steps.find(s => s.step === 'skill')!;
    assert.equal(sorted.after.gift, 'paid');
    assert.equal(sorted.meta.predict?.answer, 'None');
    const result = skill.after.last;
    assert.ok(result?.kind === 'used' && result.source === 'skill' && result.verified);
    assert.deepEqual(result.verdicts.filter(v => v.use.use).map(v => v.says), ['GET /orders/{id}', 'POST /orders/{id}/exchanges']);
  }
});
