import { test } from 'node:test';
import type { View as StateView } from '../../../explain/testing.ts';
import assert from 'node:assert/strict';
import { loadProject, assertViewFollowsState as viewFollowsState } from '../../../explain/testing.ts';
import { clientNext, socketReplay } from './model.ts';
import StateMachine from './scene.ts';
import {labelPaperPixels} from '../lib/oracle/diagram-paper-native.ts';

test('state-machine: its socket card shows the traced state at every step after the opening, in every scenario', async () => {
  const project = await loadProject(StateMachine, 'scenes/explainers/state-machine');
  for (const scenario of project.scenarios) {
    const opening = scenario.trace.steps[0]!.state as { lines: string[]; ask: number };
    assert.equal(opening.lines[opening.ask]!.trim(), 'ws.send("bye");', 'both predictions ask about the same message');
    const expected = scenario.values.when === 'connecting' ? ['ask', 'answer', 'open', 'send'] : ['ask', 'answer', 'closed'];
    assert.deepEqual(scenario.trace.steps.map((s) => s.step), expected);
    const checked = await viewFollowsState(scenario.Scene, (scene) => (scene as unknown as { readout?: StateView }).readout);
    assert.equal(checked, expected.length - 1, `${JSON.stringify(scenario.values)}: the card is checked at every step it is on`);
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
