import test from 'node:test';
import assert from 'node:assert/strict';
import { renderFrame, type Scene } from 'rayner';
import { pictureWordsAt, traceScene } from 'rayner/testing';
import Proof from './scene.ts';

test('the proof describes each arrangement and reveals the two areas after the slides', async () => {
  const trace = await traceScene(Proof);
  assert.deepEqual(trace.steps.map(s => s.step), ['triangle', 'square', 'slide', 'pair', 'equal']);
  assert.deepEqual(trace.steps.map(s => s.after), [0, 0, 1, 2, 2].map((slide, i) =>
    ({ a: 3, b: 4, copies: i ? 4 : 1, slide })));
  const words = trace.steps.map(s => pictureWordsAt(trace, s.step).full);
  assert.match(words[0]!, /opposite the right angle is c/);
  assert.match(words[1]!, /same four triangles/);
  assert.match(words[2]!, /rectangle at bottom left/);
  assert.match(words[3]!, /a² = 9 at top left.*b² = 16 at bottom right/);
  assert.equal(words[3], words[4]);
});

function center(scene: Scene, key: string) {
  const found = scene.familyMembers().filter(m => m.key === key);
  assert.equal(found.length, 1, key);
  return found[0]!.center();
}

test('through both slides the reference, frames and first triangle stay still and the other three only translate', async () => {
  const trace = await traceScene(Proof);
  const first = trace.steps.find(s => s.step === 'slide')!;
  const before = await renderFrame(Proof, first.frame0 - 1);
  const start = (key: string) => center(before, key);
  const unit = (start('copy:2')[0] - start('copy:0')[0]) / 4;
  assert.ok(unit > 0);
  const sampled = new Set<number>();
  const scene = new Proof({
    async frame(at) {
      assert.ok(at instanceof Proof);
      const { slide } = at.state;
      if (slide <= 0) return;
      for (const key of ['original:frame', 'original:0', 'original:1', 'original:2', 'original:3', 'original:c²', 'copy:frame', 'copy:0'])
        assert.deepEqual(center(at, key), start(key), key);
      const moved = (key: string, dx: number, dy: number) => {
        const [x, y] = center(at, key), [u, v] = start(key);
        assert.ok(Math.abs(x - u - dx * unit) < 1e-6 && Math.abs(y - v - dy * unit) < 1e-6, key);
      };
      const t = Math.min(1, slide), s = Math.max(0, slide - 1);
      moved('copy:2', -4 * t, -3 * t);
      moved('copy:1', 0, 4 * s);
      moved('copy:3', 3 * s, 0);
      if (slide % 1) sampled.add(Math.floor(slide));
    },
  });
  await scene.run();
  assert.deepEqual([...sampled], [0, 1]);
  assert.ok(center(scene, 'copy:a²')[1] > center(scene, 'copy:b²')[1]);
});
