import assert from 'node:assert/strict';
import type { Trace } from '../../../explain/testing.ts';
import { smooth } from '../../../src/index.ts';
import { assertStepState } from '../../../explain/testing.ts';
import type { FidelityRun } from '../../../test/lib/fidelity.ts';

/** Each authored scenario's steps against the program the explainer explains. */
export async function check(trace: Trace, values: Record<string, string>, { walks }: FidelityRun): Promise<void> {
  assert.deepEqual(walks, [
    { step: 'clock', from: 'Clock', to: 'Browser', edge: 'edge:Clock->Browser#0' },
    { step: 'clock', from: 'Clock', to: 'Trace', edge: 'edge:Clock->Trace#0' },
    ...['Mobject', 'Animation', 'Sink'].map(to => ({ step: 'objects', from: 'Scene', to, edge: `rel:Scene->${to}#0` })),
  ]);
  // Independent expectation for the tiny scene: a 0.5 s fade (frames 1-15), then a 1 s move
  // (frames 16-45). Blending matches playback at every frame; the nudge moves once per
  // computed frame, so playback has made 15 nudges at t = 1 s and the seek has made one, and
  // only the fade's frames and the move's first frame match.
  const nudge = values.motion === 'nudge';
  assert.equal(trace.steps.find(s => s.step === 'played')!.meta.predict?.answer, nudge ? 1 : 0);
  assertStepState(trace, 'seek', {
    seek: {
      ...(trace.steps.find((s) => s.step === 'seek')!.state!.seek as object),
      motion: values.motion,
      match: !nudge,
      playedMoves: nudge ? 15 : 0,
      seekedMoves: nudge ? 1 : 0,
    },
  });
  assertStepState(trace, 'check', { check: { frames: 45, matched: { blend: 45, nudge: 16 } } });
  // The timeline plots the dot's x at every frame, played and seeked. Independently: still at
  // -6 through the fade; then played, blending eases from -6 to 6 by smooth((f - 15) / 30) and
  // the nudge adds 0.4 per frame; seeked, blending lands where playback is and the nudge has
  // made its one step, to -5.6, at every frame of the move.
  assert.equal(trace.steps.find(s => s.step === 'seek')!.meta.predict?.answer, '17');
  const x = (v: number) => +v.toFixed(3) + 0;
  const frames = Array.from({ length: 45 }, (_, i) => i + 1);
  assertStepState(trace, 'check', {
    matches: { blend: frames.map(() => true), nudge: frames.map(f => f <= 16) },
  });
  const blended = frames.map((f) => x(f <= 15 ? -6 : -6 + 12 * smooth((f - 15) / 30)));
  assertStepState(trace, 'timeline', {
    timeline: {
      frames: 45,
      moveStarts: 16,
      played: { blend: blended, nudge: frames.map((f) => x(f <= 15 ? -6 : -6 + 0.4 * (f - 15))) },
      seeked: { blend: blended, nudge: frames.map((f) => x(f <= 15 ? -6 : -5.6)) },
    },
  });
}
