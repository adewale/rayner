import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fc, params } from './lib/pbt.ts';
import { storyIndices, adjacentStep, playsNext } from '../app/embed-steps.ts';
import { playerTrace } from '../app/embed-trace.ts';
import { Scene, Text, FadeIn } from '../src/index.ts';
import { stage, traceScene } from '../explain/testing.ts';

test('the reading path skips optional notes; direct note navigation retains them in source order', () => {
  fc.assert(
    fc.property(fc.array(fc.boolean(), { minLength: 1, maxLength: 30 }), (flags) => {
      const steps = flags.map((detail) => ({ meta: { kind: detail ? 'detail' : 'main' } }));
      const expected = flags.flatMap((d, i) => (d ? [] : [i]));
      assert.deepEqual(storyIndices(steps), expected.length ? expected : flags.map((_, i) => i));
      for (let i = 0; i < steps.length; i++)
        for (const d of [-1, 1] as const) {
          const candidates = flags.flatMap((detail, j) => (!detail && (d === 1 ? j > i : j < i) ? [j] : []));
          const want = flags[i]
            ? Math.max(0, Math.min(flags.length - 1, i + d))
            : ((d === 1 ? candidates[0] : candidates.at(-1)) ?? i);
          assert.equal(adjacentStep(steps, i, d), want);
        }
    }),
    params(),
  );
});

test('Next cuts independent pictures and keeps intervals, their landings and authored motion', async () => {
  class Pictures extends Scene {
    override state = { n: 0 };
    override async construct() {
      const s = stage(this);
      const draw = ({ n }: { n: number }) => new Text(String(n));
      const example = (n: number) => ({ id: 'picture-' + n, title: 'Count', caption: 'Look at the number.', example: { n } });
      await s.present([
        { ...example(0), draw }, { ...example(1), draw },
        { id: 'grow', title: 'Grow', caption: 'Count to two.', stateAt: (t: number) => ({ n: 1 + t }), draw },
        { ...example(2), draw }, { ...example(3), draw },
      ]);
      await s.present([example(4)], { draw });
      await s.present([{ ...example(5), draw }]);
      await this.play(new FadeIn(new Text('Five')));
    }
  }
  const { steps } = playerTrace(await traceScene(Pictures), undefined);
  const plays = (from: number) => playsNext(steps, from, adjacentStep(steps, from, 1));
  assert.deepEqual(steps.map((s, i) => [s.step, plays(i)]), [
    ['picture-0', false], ['picture-1', true], ['grow', true], ['picture-2', false],
    ['picture-3', true], ['picture-4', true], ['picture-5', false],
  ]);
});

test('Next skips caption holds and omitted references but plays moves from a linked detail', () => {
  const steps = [
    { meta: {}, frame0: 0, holdFrame: 0, frame1: 45 },
    { meta: {}, frame0: 45, holdFrame: 45, frame1: 90 },
    { meta: { kind: 'detail' }, frame0: 90, holdFrame: 91, frame1: 120 },
    { meta: { raynerMoveCount: 2 }, frame0: 120, frame1: 170 },
  ] as const;
  assert.deepEqual(steps.map((_, i) => playsNext(steps, i, adjacentStep(steps, i, 1))), [false, false, true, false]);
});
