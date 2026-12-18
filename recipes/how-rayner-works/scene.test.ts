import test from 'node:test';
import assert from 'node:assert/strict';
import { renderFrame, type Scene } from 'rayner';
import { pictureWordsAt, traceScene } from 'rayner/testing';
import { squares } from './model.ts';
import Proof from './scene.ts';

test('the squares on the sides point outwards and cover the claimed areas without assuming c', () => {
  for (const [a, b, diagonal] of [[3, 4, 25], [2, 4, 20], [4, 4, 32], [12, 5, 169]] as const) {
    const shapes = squares({ a, b });
    assert.equal(shapes.length, 3);
    assert.deepEqual(shapes.map(p => p.slice(0, 2)), [
      [[0, 0], [a, 0]], [[a, 0], [0, b]], [[0, b], [0, 0]],
    ]);
    shapes.forEach((p, i) => {
      assert.equal(p.length, 4);
      const edges = p.map(([x, y], j) => [p[(j + 1) % 4]![0] - x, p[(j + 1) % 4]![1] - y] as const);
      edges.forEach(([x, y], j) => {
        const [u, v] = edges[(j + 1) % 4]!;
        assert.equal(Math.abs(x * u + y * v), 0);
        assert.equal(x * v - y * u, -[a * a, diagonal, b * b][i]!);
      });
    });
  }
});

test('the spoken proof follows the picture when only the focus changes', async () => {
  const trace = await traceScene(Proof);
  assert.deepEqual(trace.steps.map(s => s.step), ['triangle', 'square', 'frame', 'slide', 'pair', 'equal', 'result']);
  assert.deepEqual(trace.steps.map(s => s.after), [0, 0, 0, 1, 2, 2, 2].map(slide => ({ a: 3, b: 4, slide })));
  const words = trace.steps.map(s => pictureWordsAt(trace, s.step).full);
  assert.match(words[0]!, /opposite the right angle is c.*25 or 49/);
  assert.match(words[1]!, /acute angles.*flank the bottom corner/);
  assert.match(words[2]!, /same four triangles/);
  assert.match(words[3]!, /rectangle at bottom left/);
  assert.match(words[4]!, /Two gaps remain/);
  assert.doesNotMatch(words[4]!, /a² = 9/);
  assert.match(words[5]!, /a² = 9 at top left.*b² = 16 at bottom right/);
  assert.match(words[6]!, /Its area is 25/);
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
      if (slide <= 0 || at.shown.focus === 'answer') return;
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
  const equal = await renderFrame(Proof, trace.steps.find(s => s.step === 'equal')!.holdFrame!);
  assert.ok(center(equal, 'copy:a²')[1] > center(equal, 'copy:b²')[1]);
  const opening = await renderFrame(Proof, trace.steps[0]!.holdFrame!);
  for (const id of ['original:0', 'original:c', 'side:0', 'side:1', 'side:2']) {
    assert.deepEqual(center(scene, id), center(opening, id));
  }
});

test('both still frames show the same subtraction for every leg setting', async () => {
  const { withSettings } = await import('rayner/testing');
  for (const [leg, expected] of [['2', '36 − 16 = 20'], ['3', '49 − 24 = 25'], ['4', '64 − 32 = 32']] as const) {
    const Lesson = withSettings(Proof, { leg });
    const { steps } = await traceScene(Lesson);
    const equal = steps.find(step => step.step === 'equal')!;
    const scene = await renderFrame(Lesson, equal.holdFrame!);
    for (const side of ['original', 'copy']) {
      const subtraction = scene.find(side + ':subtract')!;
      assert.equal((subtraction as import('rayner').Text).text, expected);
      assert.ok(subtraction.bottom()[1] > scene.find(side + ':frame')!.top()[1]);
    }
    assert.equal(equal.meta.predict!.options[Number(equal.meta.predict!.answer)], 'The gaps match during the overlap');
  }
});
