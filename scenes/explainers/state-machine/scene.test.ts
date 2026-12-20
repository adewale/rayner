import { Text } from '../../../src/index.ts';
import { test } from 'node:test';
import type { View as StateView } from '../../../explain/testing.ts';
import assert from 'node:assert/strict';
import { loadProject, assertViewFollowsState as viewFollowsState } from '../../../explain/testing.ts';
import { clientNext, socketReplay } from './model.ts';
import StateMachine from './scene.ts';
import {labelPaperPixels} from '../lib/oracle/diagram-paper-native.ts';

test('state-machine: its socket card shows the traced state at every step that uses it, in every scenario', async () => {
  const project = await loadProject(StateMachine, 'scenes/explainers/state-machine');
  for (const scenario of project.scenarios) {
    const opening = scenario.trace.steps[0]!.state as { lines: string[]; ask: number };
    assert.equal(opening.lines[opening.ask]!.trim(), 'ws.send("bye");', 'both predictions ask about the same message');
    const expected = scenario.values.when === 'connecting' ? ['ask', 'answer', 'open', 'send', 'source', 'queued-source'] : ['ask', 'answer', 'closed', 'source'];
    assert.deepEqual(scenario.trace.steps.map((s) => s.step), expected);
    const checked = await viewFollowsState(scenario.Scene, (scene) => scene.find('socket:ready') ? (scene as unknown as { readout?: StateView }).readout : undefined);
    assert.equal(checked, expected.filter(id => id !== 'ask' && !id.endsWith('source')).length, `${JSON.stringify(scenario.values)}: the card is checked at every step it is on`);
  }
});

test('close() keeps its full gap below the authentic border, with captured paper and lettering painted at desktop raster widths', async () => {
  const project = await loadProject(StateMachine, import.meta.dirname);
  const closing = project.scenarios.find(scenario => scenario.values.when === 'closing');
  assert.ok(closing);
  let cases = 0;
  await new closing.Scene({skipUntil: Infinity, async frame() {}, async stepEnd(scene, step) {
    if (step.name !== 'answer') return;
    for (const width of [848, 1280]) {
      const seen = await labelPaperPixels(scene, 'edge-label:OPEN->CLOSING#0', width);
      assert.equal(seen.text, 'close()');
      assert.equal(seen.children, 4, 'the full synthetic gap is retained beside the two captured shapes and word');
      assert.equal(seen.members.length, 4);
      for (const member of seen.members) assert.ok(member.changed > 0, `${width}/member${member.index} contributes native pixels`);
      assert.equal(seen.unobscured, true);
      cases++;
    }
  }}).run();
  assert.equal(cases, 2);
});

test('an OPEN send queues before any evidence of receipt', () => {
  const queued = clientNext(socketReplay(['server accepts']), 'send()');
  assert.ok('branch' in queued);
  assert.deepEqual([queued.branch, queued.result, queued.delivered], ['queue', 'queues the message', 0]);
  assert.equal(socketReplay(['server accepts', 'send()']).delivered, 1);
});

test('the queued result is visible beside zero deliveries before the server count changes', async () => {
  const project = await loadProject(StateMachine, import.meta.dirname);
  const connecting = project.scenarios.find(scenario => scenario.values.when === 'connecting')!;
  const counts = new Set<string>();
  await new connecting.Scene({ async frame(scene) {
    if (scene.currentStep?.name !== 'send') return;
    // A replacement joins the picture at zero opacity before its predecessor leaves.
    const visible = (key: string) => scene.findAll(k => k === key).find(m => m.style.opacity === 1);
    const status = visible('socket:result'), count = visible('socket:delivered');
    if (status instanceof Text && status.text === 'queues the message' && count instanceof Text) counts.add(count.text);
  }}).run();
  assert.deepEqual([...counts], ['0 messages', '1 message']);
});

test('both programs keep the same four readings in place, with the source only in detail', async () => {
  const project = await loadProject(StateMachine, import.meta.dirname);
  let positions: number[][] | undefined;
  let checked = 0, details = 0;
  for (const { Scene } of project.scenarios) {
    await new Scene({ skipUntil: Infinity, async frame() {}, async stepEnd(scene, step) {
      if (step.name === 'ask') return;
      if (step.name.endsWith('source')) {
        assert.ok(scene.find('send:source'));
        assert.ok(!scene.find('socket:ready') && !scene.find('diagram'));
        details++;
        return;
      }
      assert.ok(!scene.find('send:source'));
      const anchors = ['ready', 'event', 'result', 'delivered'].map(field => {
        const text = scene.find('socket:' + field);
        assert.ok(text instanceof Text);
        return [...text.anchorPoint()];
      });
      const boundary = scene.find('socket:boundary')!.center()[1];
      assert.ok(scene.find('socket:result')!.box()![1] > boundary);
      assert.ok(scene.find('socket:delivered')!.box()![3] < boundary);
      positions ??= anchors;
      assert.deepEqual(anchors, positions, step.name);
      checked++;
    }}).run();
  }
  assert.equal(checked, 5);
  assert.equal(details, 3);
});
