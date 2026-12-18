import assert from 'node:assert/strict';
import test from 'node:test';
import { loadProject } from '../../../explain/testing.ts';
import { renderFrame, Text } from '../../../src/index.ts';
import Door from './scene.ts';

test('unlock leaves the panel still, and the two pushes have visibly different results', async () => {
  const { scenarios: [lesson] } = await loadProject(Door, import.meta.dirname);
  const at = (step: string) => renderFrame(lesson!.Scene, lesson!.trace.steps.find(s => s.step === step)!.holdFrame!);
  const before = await at('locked'), after = await at('rule');
  assert.ok(before.find('door:bolt'));
  assert.equal(after.find('door:bolt')?.style.opacity ?? 0, 0);
  assert.deepEqual(before.find('door:panel')!.box(), after.find('door:panel')!.box());
  const words = (key: string) => {
    const label = after.find(key);
    assert.ok(label instanceof Text);
    return label.text;
  };
  assert.deepEqual(['first:outcome', 'first:door:word', 'door:word', 'second:outcome', 'second:door:word'].map(words),
    ['Refused', 'locked', 'closed', 'Accepted', 'open']);
  assert.ok(after.find('first:door:bolt'));
  assert.ok(after.find('first:door:panel')!.width() > after.find('second:door:panel')!.width());
});
